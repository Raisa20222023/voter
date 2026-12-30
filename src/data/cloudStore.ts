import type { VoterRecord } from '../types';
import {
  deleteSecurityMeta,
  deleteVoterBatch,
  getBatchRecords,
  getGeoOverrides,
  getSecurityMeta,
  getUploadedBatches,
  markBatchCloudSynced,
  saveGeoOverrides,
  saveVoterBatch,
  setSecurityMeta,
  yieldToMainThread,
  type GeoOverrideEntry,
  type UploadBatchMeta,
} from './idbStore';

export interface CloudSyncProgress {
  phase: 'checking' | 'downloading' | 'saving' | 'done';
  totalBatches: number;
  doneBatches: number;
  currentFileName: string;
  doneChunks: number;
  totalChunks: number;
  loadedVoters: number;
  percent: number;
}

export interface CloudBatchUploadResult {
  synced: boolean;
  chunkCount: number;
  quotaExceeded?: boolean;
}

export interface CloudGeoUploadResult {
  synced: boolean;
  uploadedDocs: number;
  quotaExceeded?: boolean;
}

export interface CloudLocalSyncResult {
  uploadedBatches: number;
  uploadedKeys: number;
  uploadedGeo: boolean;
  quotaExceeded?: boolean;
}

interface ServerCatalogResponse {
  version: number;
  geoVersion: number;
  geoCount: number;
  batches: Array<{
    id: string;
    fileName: string;
    uploadedAt: number;
    recordCount: number;
    chunkCount?: number;
    seatId: string;
    seatLabel?: string;
    district: string;
    upazila?: string;
    union?: string;
    wardSummary?: string;
  }>;
}

const META_SERVER_GEO_VER = 'server_geo_version_v1';
const META_SERVER_GEO_SIG = 'server_geo_sig_v1';

let activeAdminToken = '';

export function setCloudAdminToken(token: string): void {
  activeAdminToken = String(token || '').trim();
}

export function canWriteCloudAsAdmin(): boolean {
  return Boolean(activeAdminToken);
}

function computeGeoSignature(entries: GeoOverrideEntry[]): string {
  let hash = 2166136261;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const str = `${e.district}|${e.upazila}|${e.union || ''}|${e.area || ''}|${e.postcode || ''}`;
    for (let j = 0; j < str.length; j++) {
      hash ^= str.charCodeAt(j);
      hash = Math.imul(hash, 16777619);
    }
  }
  return `${entries.length}:${(hash >>> 0).toString(16)}`;
}

export async function uploadVoterBatchToCloud(
  meta: UploadBatchMeta,
  records: VoterRecord[]
): Promise<CloudBatchUploadResult> {
  if (!activeAdminToken || records.length === 0) {
    return { synced: false, chunkCount: 0 };
  }

  try {
    const resp = await fetch('/api/admin/voter-batches', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeAdminToken}`,
      },
      body: JSON.stringify({ meta, records }),
    });
    if (!resp.ok) {
      return { synced: false, chunkCount: 0 };
    }
    await markBatchCloudSynced(meta.id, true, 1);
    return { synced: true, chunkCount: 1 };
  } catch {
    return { synced: false, chunkCount: 0 };
  }
}

export async function deleteVoterBatchFromCloud(
  batchId: string,
  _knownChunkCount?: number
): Promise<boolean> {
  if (!activeAdminToken || !batchId) return false;
  try {
    const resp = await fetch(`/api/admin/voter-batches/${encodeURIComponent(batchId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${activeAdminToken}`,
      },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function uploadGeoOverridesToCloud(
  entries: GeoOverrideEntry[]
): Promise<CloudGeoUploadResult> {
  if (!activeAdminToken || entries.length === 0) {
    return { synced: false, uploadedDocs: 0 };
  }

  try {
    const resp = await fetch('/api/admin/geo-overrides', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeAdminToken}`,
      },
      body: JSON.stringify({ entries }),
    });
    if (!resp.ok) return { synced: false, uploadedDocs: 0 };
    const data = (await resp.json()) as { geoVersion?: number };
    if (typeof data.geoVersion === 'number') {
      await setSecurityMeta(META_SERVER_GEO_VER, data.geoVersion);
    }
    await setSecurityMeta(META_SERVER_GEO_SIG, computeGeoSignature(getGeoOverrides()));
    return { synced: true, uploadedDocs: 1 };
  } catch {
    return { synced: false, uploadedDocs: 0 };
  }
}

export async function clearAllCloudVoterData(): Promise<boolean> {
  if (!activeAdminToken) return false;
  try {
    const resp = await fetch('/api/admin/voter-data', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${activeAdminToken}`,
      },
    });
    await deleteSecurityMeta(META_SERVER_GEO_VER);
    await deleteSecurityMeta(META_SERVER_GEO_SIG);
    return resp.ok;
  } catch {
    return false;
  }
}

export async function syncVoterDataFromCloud(options?: {
  access?: { code: string; deviceCode: string };
  adminToken?: string;
  force?: boolean;
  onProgress?: (progress: CloudSyncProgress) => void;
  onBatchReady?: () => void;
}): Promise<{
  downloadedBatches: number;
  removedBatches: number;
  cloudBatchCount: number;
  geoAdded: number;
  quotaExceeded?: boolean;
}> {
  const report = (p: CloudSyncProgress) => {
    try {
      options?.onProgress?.(p);
    } catch {
      // ignore callback errors
    }
  };

  report({
    phase: 'checking',
    totalBatches: 0,
    doneBatches: 0,
    currentFileName: '',
    doneChunks: 0,
    totalChunks: 0,
    loadedVoters: 0,
    percent: 5,
  });

  const headers: Record<string, string> = {};
  if (options?.adminToken) headers.Authorization = `Bearer ${options.adminToken}`;
  if (options?.access) {
    headers['X-Access-Code'] = options.access.code;
    headers['X-Device-Code'] = options.access.deviceCode;
  }

  let catalog: ServerCatalogResponse | null = null;
  try {
    const resp = await fetch('/api/public/voter-catalog', { cache: 'no-store', headers });
    if (!resp.ok) {
      return { downloadedBatches: 0, removedBatches: 0, cloudBatchCount: 0, geoAdded: 0 };
    }
    catalog = (await resp.json()) as ServerCatalogResponse;
  } catch {
    return { downloadedBatches: 0, removedBatches: 0, cloudBatchCount: 0, geoAdded: 0 };
  }

  const serverBatches = Array.isArray(catalog?.batches) ? catalog.batches : [];
  const localBatches = getUploadedBatches();
  const localMap = new Map(localBatches.map((b) => [b.id, b]));
  const serverIdSet = new Set(serverBatches.map((b) => b.id));

  const pendingBatches = serverBatches.filter((sb) => {
    const existing = localMap.get(sb.id);
    return !(existing && existing.recordCount === sb.recordCount && existing.cloudSynced);
  });

  const totalPending = pendingBatches.length;
  let doneBatches = 0;
  let loadedVoters = 0;
  let downloadedBatches = 0;
  let removedBatches = 0;

  for (const sb of pendingBatches) {
    report({
      phase: 'downloading',
      totalBatches: totalPending,
      doneBatches,
      currentFileName: sb.fileName,
      doneChunks: doneBatches,
      totalChunks: totalPending,
      loadedVoters,
      percent:
        totalPending > 0 ? Math.min(92, Math.max(10, Math.round((doneBatches / totalPending) * 84) + 8)) : 20,
    });

    try {
      const resp = await fetch(`/api/public/voter-batches/${encodeURIComponent(sb.id)}`, {
        cache: 'no-store',
        headers,
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          meta?: Partial<UploadBatchMeta>;
          records?: VoterRecord[];
        };
        const records = Array.isArray(data?.records) ? data.records : [];
        if (records.length > 0) {
          loadedVoters += records.length;
          report({
            phase: 'saving',
            totalBatches: totalPending,
            doneBatches,
            currentFileName: sb.fileName,
            doneChunks: doneBatches + 1,
            totalChunks: totalPending,
            loadedVoters,
            percent:
              totalPending > 0
                ? Math.min(97, Math.max(15, Math.round(((doneBatches + 0.7) / totalPending) * 85) + 10))
                : 85,
          });

          const meta: UploadBatchMeta = {
            id: sb.id,
            fileName: sb.fileName,
            uploadedAt: sb.uploadedAt,
            recordCount: records.length,
            seatId: sb.seatId,
            seatLabel: sb.seatLabel || sb.seatId,
            district: sb.district,
            upazila: sb.upazila || '',
            union: sb.union || '',
            ...(sb.wardSummary ? { wardSummary: sb.wardSummary } : {}),
            cloudSynced: true,
            chunkCount: 1,
          };
          await saveVoterBatch(meta, records);
          downloadedBatches++;
          options?.onBatchReady?.();
        }
      }
    } catch {
      // Skip transient single-batch download error and preserve existing local data
    }

    doneBatches++;
    await yieldToMainThread();
  }

  for (const lb of localBatches) {
    if (lb.cloudSynced && !serverIdSet.has(lb.id)) {
      await deleteVoterBatch(lb.id);
      removedBatches++;
    }
  }

  let geoAdded = 0;
  const serverGeoVer = Number(catalog?.geoVersion) || 0;
  const localGeoVer = (await getSecurityMeta<number>(META_SERVER_GEO_VER)) || 0;
  const hasLocalGeos = getGeoOverrides().length > 0;
  if (serverGeoVer > 0 && (serverGeoVer !== localGeoVer || !hasLocalGeos)) {
    try {
      const geoResp = await fetch('/api/public/geo-overrides', { cache: 'no-store', headers });
      if (geoResp.ok) {
        const geoData = (await geoResp.json()) as {
          version?: number;
          entries?: GeoOverrideEntry[];
        };
        if (Array.isArray(geoData?.entries) && geoData.entries.length > 0) {
          geoAdded = await saveGeoOverrides(geoData.entries);
          await setSecurityMeta(META_SERVER_GEO_VER, geoData.version ?? serverGeoVer);
          await setSecurityMeta(META_SERVER_GEO_SIG, computeGeoSignature(getGeoOverrides()));
        }
      }
    } catch {
      // Ignore geo fetch failure when offline
    }
  }

  return {
    downloadedBatches,
    removedBatches,
    cloudBatchCount: serverBatches.length,
    geoAdded,
  };
}

export async function syncLocalAdminDataToCloud(): Promise<CloudLocalSyncResult> {
  if (!activeAdminToken) {
    return { uploadedBatches: 0, uploadedKeys: 0, uploadedGeo: false };
  }

  let uploadedBatches = 0;
  const batches = getUploadedBatches();
  for (const meta of batches) {
    if (meta.cloudSynced) continue;
    const records = await getBatchRecords(meta.id);
    if (records.length > 0) {
      const res = await uploadVoterBatchToCloud(meta, records);
      if (res.synced) uploadedBatches++;
    }
  }

  let uploadedGeo = false;
  const geos = getGeoOverrides();
  if (geos.length > 0) {
    const currentSig = computeGeoSignature(geos);
    const lastSig = await getSecurityMeta<string>(META_SERVER_GEO_SIG);
    if (lastSig !== currentSig) {
      const geoRes = await uploadGeoOverridesToCloud(geos);
      uploadedGeo = geoRes.synced;
    }
  }

  return {
    uploadedBatches,
    uploadedKeys: 0,
    uploadedGeo,
  };
}
