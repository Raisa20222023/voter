import type { VoterRecord } from '../types';

export interface UploadBatchMeta {
  id: string;
  fileName: string;
  uploadedAt: number;
  recordCount: number;
  seatId: string;
  seatLabel: string;
  district: string;
  upazila: string;
  union: string;
  wardSummary?: string;
  cloudSynced?: boolean;
  chunkCount?: number;
}

export interface GeoOverrideEntry {
  district: string;
  upazila: string;
  union?: string;
  area?: string;
  postcode?: string;
}

const DB_NAME = 'sm_voter_studio_db';
const DB_VERSION = 2;
const STORE_VOTERS = 'voters';
const STORE_BATCHES = 'batches';
const STORE_GEO = 'geoOverrides';
const STORE_SECURITY = 'securityMeta';

export type StoredVoterRecord = VoterRecord & { batchId?: string };

// Lightweight in-memory mirror hydrated from IndexedDB for instant <5ms search
const votersBySeat = new Map<string, StoredVoterRecord[]>();
let allBatches: UploadBatchMeta[] = [];
let geoOverrides: GeoOverrideEntry[] = [];
let hydrated = false;
let hydratePromise: Promise<void> | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_VOTERS)) {
        const vs = db.createObjectStore(STORE_VOTERS, { keyPath: 'id' });
        vs.createIndex('seatId', 'seatId', { unique: false });
        vs.createIndex('batchId', 'batchId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BATCHES)) {
        db.createObjectStore(STORE_BATCHES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_GEO)) {
        db.createObjectStore(STORE_GEO, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SECURITY)) {
        db.createObjectStore(STORE_SECURITY, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function addToSeatCache(records: StoredVoterRecord[]) {
  for (const r of records) {
    const list = votersBySeat.get(r.seatId) || [];
    list.push(r);
    votersBySeat.set(r.seatId, list);
  }
}

async function addToSeatCacheChunked(records: StoredVoterRecord[], chunkSize = 2500): Promise<void> {
  for (let i = 0; i < records.length; i += chunkSize) {
    addToSeatCache(records.slice(i, i + chunkSize));
    if (i + chunkSize < records.length) {
      await yieldToMainThread();
    }
  }
}

export async function hydrateIdbStore(): Promise<void> {
  if (hydrated) return;
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    try {
      const db = await openDb();
      const tx = db.transaction([STORE_BATCHES, STORE_VOTERS, STORE_GEO], 'readonly');

      const [batches, voters, geos] = await Promise.all([
        reqToPromise<UploadBatchMeta[]>(tx.objectStore(STORE_BATCHES).getAll()),
        reqToPromise<StoredVoterRecord[]>(tx.objectStore(STORE_VOTERS).getAll()),
        reqToPromise<Array<GeoOverrideEntry & { key: string }>>(tx.objectStore(STORE_GEO).getAll()),
      ]);
      db.close();

      allBatches = (batches || []).sort((a, b) => b.uploadedAt - a.uploadedAt);
      votersBySeat.clear();
      if (voters && voters.length > 0) {
        await addToSeatCacheChunked(voters, 2500);
      }
      geoOverrides = (geos || []).map(({ district, upazila, union, area, postcode }) => ({
        district,
        upazila,
        union,
        area,
        postcode,
      }));
    } catch {
      // ignore IndexedDB unavailability in restricted private contexts
    } finally {
      hydrated = true;
    }
  })();
  return hydratePromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getUploadedBatches(): UploadBatchMeta[] {
  return [...allBatches];
}

export function getTotalUploadedVotersCount(): number {
  let sum = 0;
  for (const list of votersBySeat.values()) sum += list.length;
  return sum;
}

export function getUploadedSeatIds(): string[] {
  const ids = new Set<string>();
  for (const [seatId, list] of votersBySeat.entries()) {
    if (seatId && list.length > 0) ids.add(seatId);
  }
  return [...ids];
}

export function getUploadedVotersForSeat(seatId: string, district?: string): StoredVoterRecord[] {
  const direct = votersBySeat.get(seatId) || [];
  if (!district) return direct;
  const fallback: StoredVoterRecord[] = [];
  for (const [key, list] of votersBySeat.entries()) {
    if (key === seatId) continue;
    for (const r of list) {
      if (!r.seatId && r.district === district) fallback.push(r);
    }
  }
  return fallback.length > 0 ? [...direct, ...fallback] : direct;
}

export function getGeoOverrides(): GeoOverrideEntry[] {
  return [...geoOverrides];
}

function removeFromSeatCacheByBatch(batchId: string) {
  for (const [seatId, list] of votersBySeat.entries()) {
    const filtered = list.filter((r) => r.batchId !== batchId);
    if (filtered.length > 0) votersBySeat.set(seatId, filtered);
    else votersBySeat.delete(seatId);
  }
}

export async function saveVoterBatch(
  meta: UploadBatchMeta,
  records: VoterRecord[]
): Promise<void> {
  const tagged: StoredVoterRecord[] = records.map((r, i) => ({
    ...r,
    id: r.id || `imp_${meta.id}_${i}`,
    batchId: meta.id,
    isCustom: true,
  }));

  const db = await openDb();
  try {
    // 1. Update batch metadata and clear previous voters for this batchId if any
    const prepTx = db.transaction([STORE_BATCHES, STORE_VOTERS], 'readwrite');
    prepTx.objectStore(STORE_BATCHES).put(meta);
    const prepVStore = prepTx.objectStore(STORE_VOTERS);
    const idx = prepVStore.index('batchId');
    const oldKeys = await reqToPromise<IDBValidKey[]>(idx.getAllKeys(meta.id));
    for (const k of oldKeys) prepVStore.delete(k);
    await txDone(prepTx);

    // 2. Write records in small non-blocking slices of 350 so animation frames never drop
    const IDB_SLICE = 350;
    for (let i = 0; i < tagged.length; i += IDB_SLICE) {
      const slice = tagged.slice(i, i + IDB_SLICE);
      const tx = db.transaction([STORE_VOTERS], 'readwrite');
      const vStore = tx.objectStore(STORE_VOTERS);
      for (const r of slice) {
        vStore.put(r);
      }
      await txDone(tx);
      if (i + IDB_SLICE < tagged.length) {
        await yieldToMainThread();
      }
    }
  } finally {
    db.close();
  }

  allBatches = [meta, ...allBatches.filter((b) => b.id !== meta.id)].sort(
    (a, b) => b.uploadedAt - a.uploadedAt
  );
  removeFromSeatCacheByBatch(meta.id);
  await addToSeatCacheChunked(tagged, 2500);
}

export async function markBatchCloudSynced(
  batchId: string,
  cloudSynced: boolean,
  chunkCount?: number
): Promise<void> {
  const existing = allBatches.find((b) => b.id === batchId);
  if (!existing) return;
  const updated: UploadBatchMeta = {
    ...existing,
    cloudSynced,
    ...(typeof chunkCount === 'number' ? { chunkCount } : {}),
  };
  try {
    const db = await openDb();
    const tx = db.transaction([STORE_BATCHES], 'readwrite');
    tx.objectStore(STORE_BATCHES).put(updated);
    await txDone(tx);
    db.close();
  } catch {
    // ignore
  }
  allBatches = allBatches.map((b) => (b.id === batchId ? updated : b));
}

export async function getBatchRecords(batchId: string): Promise<StoredVoterRecord[]> {
  try {
    const db = await openDb();
    const tx = db.transaction([STORE_VOTERS], 'readonly');
    const idx = tx.objectStore(STORE_VOTERS).index('batchId');
    const rows = await reqToPromise<StoredVoterRecord[]>(idx.getAll(batchId));
    db.close();
    if (Array.isArray(rows) && rows.length > 0) return rows;
  } catch {
    // fallback to memory mirror
  }
  const out: StoredVoterRecord[] = [];
  for (const list of votersBySeat.values()) {
    for (const r of list) {
      if (r.batchId === batchId) out.push(r);
    }
  }
  return out;
}

export async function deleteVoterBatch(batchId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_BATCHES, STORE_VOTERS], 'readwrite');
  tx.objectStore(STORE_BATCHES).delete(batchId);
  const vStore = tx.objectStore(STORE_VOTERS);
  const idx = vStore.index('batchId');
  const keys = await reqToPromise<IDBValidKey[]>(idx.getAllKeys(batchId));
  for (const k of keys) vStore.delete(k);
  await txDone(tx);
  db.close();

  allBatches = allBatches.filter((b) => b.id !== batchId);
  for (const [seatId, list] of votersBySeat.entries()) {
    const filtered = list.filter((r) => r.batchId !== batchId);
    if (filtered.length > 0) votersBySeat.set(seatId, filtered);
    else votersBySeat.delete(seatId);
  }
}

export async function saveGeoOverrides(entries: GeoOverrideEntry[]): Promise<number> {
  const cleaned = entries.filter((e) => e.district && e.upazila);
  if (cleaned.length === 0) return 0;

  const db = await openDb();
  const tx = db.transaction([STORE_GEO], 'readwrite');
  const gStore = tx.objectStore(STORE_GEO);
  for (const e of cleaned) {
    const key = `${e.district}|${e.upazila}|${e.union || ''}|${e.area || ''}`;
    gStore.put({ ...e, key });
  }
  await txDone(tx);
  db.close();

  const existingKeys = new Set(
    geoOverrides.map((e) => `${e.district}|${e.upazila}|${e.union || ''}|${e.area || ''}`)
  );
  for (const e of cleaned) {
    const key = `${e.district}|${e.upazila}|${e.union || ''}|${e.area || ''}`;
    if (!existingKeys.has(key)) {
      geoOverrides.push(e);
      existingKeys.add(key);
    }
  }
  return cleaned.length;
}

export async function clearAllUploadedData(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_BATCHES, STORE_VOTERS, STORE_GEO], 'readwrite');
  tx.objectStore(STORE_BATCHES).clear();
  tx.objectStore(STORE_VOTERS).clear();
  tx.objectStore(STORE_GEO).clear();
  await txDone(tx);
  db.close();

  allBatches = [];
  votersBySeat.clear();
  geoOverrides = [];
}

/**
 * Stream-safe, chunked full backup generator supporting massive datasets.
 * Automatically compresses to `.json.gz` when CompressionStream('gzip') is available.
 */
export async function exportFullBackupBlob(): Promise<{ blob: Blob; compressed: boolean }> {
  await hydrateIdbStore();
  const parts: string[] = [
    `{"version":1,"exportedAt":${JSON.stringify(new Date().toISOString())},"batches":${JSON.stringify(allBatches)},"geoOverrides":${JSON.stringify(geoOverrides)},"voters":[`,
  ];

  let first = true;
  let processed = 0;
  for (const list of votersBySeat.values()) {
    for (let i = 0; i < list.length; i += 1000) {
      const slice = list.slice(i, i + 1000);
      const serialized = slice.map((r) => JSON.stringify(r)).join(',');
      if (serialized) {
        parts.push(first ? serialized : `,${serialized}`);
        first = false;
      }
      processed += slice.length;
      if (processed % 4000 === 0) {
        await yieldToMainThread();
      }
    }
  }
  parts.push(']}');

  const jsonBlob = new Blob(parts, { type: 'application/json;charset=utf-8' });
  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressedStream = jsonBlob.stream().pipeThrough(new CompressionStream('gzip'));
      const gzBlob = await new Response(compressedStream).blob();
      return {
        blob: new Blob([gzBlob], { type: 'application/gzip' }),
        compressed: true,
      };
    } catch {
      // Fallback to plain JSON blob if gzip stream fails
    }
  }
  return { blob: jsonBlob, compressed: false };
}

export async function exportFullBackupJson(): Promise<Blob> {
  const res = await exportFullBackupBlob();
  return res.blob;
}

export async function restoreFullBackupInput(input: string | File | Blob): Promise<{
  batches: number;
  voters: number;
  geo: number;
}> {
  let rawJson: string;
  if (typeof input === 'string') {
    rawJson = input;
  } else {
    const headerBuf = await input.slice(0, 2).arrayBuffer();
    const headerBytes = new Uint8Array(headerBuf);
    const isGzip = headerBytes.length >= 2 && headerBytes[0] === 0x1f && headerBytes[1] === 0x8b;
    if (isGzip && typeof DecompressionStream !== 'undefined') {
      const decompressedStream = input.stream().pipeThrough(new DecompressionStream('gzip'));
      rawJson = await new Response(decompressedStream).text();
    } else {
      rawJson = await input.text();
    }
  }
  return restoreFullBackupJson(rawJson);
}

export async function restoreFullBackupJson(rawJson: string): Promise<{
  batches: number;
  voters: number;
  geo: number;
}> {
  const parsed = JSON.parse(rawJson);
  const batches: UploadBatchMeta[] = Array.isArray(parsed.batches) ? parsed.batches : [];
  const voters: StoredVoterRecord[] = Array.isArray(parsed.voters) ? parsed.voters : [];
  const geos: GeoOverrideEntry[] = Array.isArray(parsed.geoOverrides) ? parsed.geoOverrides : [];

  const db = await openDb();
  try {
    const metaTx = db.transaction([STORE_BATCHES, STORE_GEO], 'readwrite');
    const bStore = metaTx.objectStore(STORE_BATCHES);
    const gStore = metaTx.objectStore(STORE_GEO);
    for (const b of batches) bStore.put(b);
    for (const g of geos) {
      if (g.district && g.upazila) {
        gStore.put({ ...g, key: `${g.district}|${g.upazila}|${g.union || ''}|${g.area || ''}` });
      }
    }
    await txDone(metaTx);

    const IDB_SLICE = 450;
    for (let i = 0; i < voters.length; i += IDB_SLICE) {
      const slice = voters.slice(i, i + IDB_SLICE);
      const tx = db.transaction([STORE_VOTERS], 'readwrite');
      const vStore = tx.objectStore(STORE_VOTERS);
      for (const v of slice) vStore.put(v);
      await txDone(tx);
      if (i + IDB_SLICE < voters.length) {
        await yieldToMainThread();
      }
    }
  } finally {
    db.close();
  }

  hydrated = false;
  hydratePromise = null;
  await hydrateIdbStore();

  return { batches: batches.length, voters: voters.length, geo: geos.length };
}

export async function getSecurityMeta<T = unknown>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    const tx = db.transaction([STORE_SECURITY], 'readonly');
    const row = await reqToPromise<{ key: string; value: T } | undefined>(
      tx.objectStore(STORE_SECURITY).get(key)
    );
    db.close();
    return row ? row.value : null;
  } catch {
    return null;
  }
}

export async function setSecurityMeta<T = unknown>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction([STORE_SECURITY], 'readwrite');
    tx.objectStore(STORE_SECURITY).put({ key, value });
    await txDone(tx);
    db.close();
  } catch {
    // Ignore storage unavailability in restricted contexts
  }
}

export async function deleteSecurityMeta(key: string): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction([STORE_SECURITY], 'readwrite');
    tx.objectStore(STORE_SECURITY).delete(key);
    await txDone(tx);
    db.close();
  } catch {
    // Ignore storage unavailability
  }
}
