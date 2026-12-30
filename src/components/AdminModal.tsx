import { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Bell,
  Cloud,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FolderUp,
  KeyRound,
  MapPin,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BANGLADESH_DIRECTORY } from '../data/areas';
import {
  findParentUpazilaForUnion,
  getBuiltInGeoStats,
  getRealUnionsForUpazila,
  getRealUpazilasForDistrict,
} from '../data/bdGeo';
import {
  clearAllUploadedData,
  deleteVoterBatch,
  exportFullBackupBlob,
  getTotalUploadedVotersCount,
  getUploadedBatches,
  restoreFullBackupInput,
  saveGeoOverrides,
  saveVoterBatch,
  type GeoOverrideEntry,
  type UploadBatchMeta,
} from '../data/idbStore';
import {
  canWriteCloudAsAdmin,
  clearAllCloudVoterData,
  deleteVoterBatchFromCloud,
  setCloudAdminToken,
  syncLocalAdminDataToCloud,
  uploadGeoOverridesToCloud,
  uploadVoterBatchToCloud,
} from '../data/cloudStore';
import {
  invalidateVoterCaches,
  parseAnyVoterFile,
  parseGeoOverrideFile,
} from '../data/voterDatabase';
import { PdfConverterPanel, type SavedLocationTarget } from './PdfConverterPanel';
import type { AccessKeyRecord, SiteSettings } from '../types';
import { formatRemainingTimeBn, toBnDigits } from '../utils/bengali';

export type AdminTab = 'pdf' | 'upload' | 'keys' | 'notice';

interface AdminModalProps {
  initialTab?: AdminTab;
  adminToken: string;
  settings: SiteSettings;
  defaultDivision?: string;
  defaultDistrict?: string;
  defaultSeatId?: string;
  defaultUpazila?: string;
  defaultUnion?: string;
  onSaveSettings: (next: SiteSettings) => void;
  onDataChanged: (target?: SavedLocationTarget) => void;
  dataVersion: number;
  onSessionExpired: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const DURATIONS: Array<{ label: string; ms: number | null }> = [
  { label: '১ মিনিট', ms: 60 * 1000 },
  { label: '৫ মিনিট', ms: 5 * 60 * 1000 },
  { label: '১৫ মিনিট', ms: 15 * 60 * 1000 },
  { label: '৩০ মিনিট', ms: 30 * 60 * 1000 },
  { label: '১ ঘণ্টা', ms: 60 * 60 * 1000 },
  { label: '৬ ঘণ্টা', ms: 6 * 60 * 60 * 1000 },
  { label: '১ দিন', ms: 24 * 60 * 60 * 1000 },
  { label: '২ দিন', ms: 2 * 24 * 60 * 60 * 1000 },
  { label: '৩ দিন', ms: 3 * 24 * 60 * 60 * 1000 },
  { label: '৭ দিন', ms: 7 * 24 * 60 * 60 * 1000 },
  { label: '৩০ দিন', ms: 30 * 24 * 60 * 60 * 1000 },
  { label: '৯০ দিন', ms: 90 * 24 * 60 * 60 * 1000 },
  { label: '১ বছর', ms: 365 * 24 * 60 * 60 * 1000 },
  { label: 'লাইফটাইম', ms: null },
  { label: 'কাস্টম সময়', ms: -1 },
];

export function AdminModal({
  initialTab = 'upload',
  adminToken,
  settings,
  defaultDivision,
  defaultDistrict,
  defaultSeatId,
  defaultUpazila,
  defaultUnion,
  onSaveSettings,
  onDataChanged,
  dataVersion,
  onSessionExpired,
  onClose,
  onToast,
}: AdminModalProps) {
  const [tab, setTab] = useState<AdminTab>(initialTab);

  // Notice & payment state
  const [noticeEnabled, setNoticeEnabled] = useState(settings.notice.enabled);
  const [noticeText, setNoticeText] = useState(settings.notice.text);
  const [bkash, setBkash] = useState(settings.bkashNumber);
  const [nagad, setNagad] = useState(settings.nagadNumber);
  const [whatsapp, setWhatsapp] = useState(settings.whatsappNumber);
  const [newKeyDurationIdx, setNewKeyDurationIdx] = useState(6);
  const [customDurValue, setCustomDurValue] = useState('10');
  const [customDurUnit, setCustomDurUnit] = useState<'min' | 'hour' | 'day'>('min');
  const [targetDeviceId, setTargetDeviceId] = useState('');
  const [customKeyCode, setCustomKeyCode] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [noticeBusy, setNoticeBusy] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);

  // Bind active Admin Bearer token to server sync store while admin session is active
  useEffect(() => {
    setCloudAdminToken(adminToken);
    return () => setCloudAdminToken('');
  }, [adminToken]);

  // Load authoritative server state (keys + settings) on modal open
  useEffect(() => {
    let active = true;
    const loadServerState = async () => {
      try {
        const res = await fetch('/api/admin/state', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.status === 401) {
          if (active) onSessionExpired();
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as SiteSettings;
        if (!active) return;
        const cleanedSettings: SiteSettings = {
          notice: data.notice,
          bkashNumber: data.bkashNumber,
          nagadNumber: data.nagadNumber,
          whatsappNumber: data.whatsappNumber,
          accessKeys: data.accessKeys || [],
        };
        onSaveSettings(cleanedSettings);
        setNoticeEnabled(Boolean(data.notice?.enabled));
        setNoticeText(data.notice?.text || '');
        setBkash(data.bkashNumber);
        setNagad(data.nagadNumber);
        setWhatsapp(data.whatsappNumber);
      } catch {
        // Keep current state when server is briefly unreachable
      }
    };
    void loadServerState();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken]);

  // Upload manager state
  const initialSeat =
    BANGLADESH_DIRECTORY.seats.find((s) => s.id === defaultSeatId) ||
    BANGLADESH_DIRECTORY.seats.find((s) => s.district === defaultDistrict) ||
    BANGLADESH_DIRECTORY.seats.find((s) => s.district === 'ঢাকা') ||
    BANGLADESH_DIRECTORY.seats[0];

  const [upDivision, setUpDivision] = useState(defaultDivision || initialSeat?.division || '');
  const [upDistrict, setUpDistrict] = useState(defaultDistrict || initialSeat?.district || '');
  const [upSeatId, setUpSeatId] = useState(defaultSeatId || initialSeat?.id || '');
  const [upUpazila, setUpUpazila] = useState(defaultUpazila || '');
  const [upUnion, setUpUnion] = useState(defaultUnion || '');
  const [upWard, setUpWard] = useState('');
  const [busyMsg, setBusyMsg] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [batches, setBatches] = useState<UploadBatchMeta[]>(() => getUploadedBatches());
  // Batches downloaded after admin login show up without reopening the panel
  useEffect(() => {
    setBatches(getUploadedBatches());
  }, [dataVersion]);
  const [totalUploaded, setTotalUploaded] = useState(() => getTotalUploadedVotersCount());
  const [geoStats, setGeoStats] = useState(() => getBuiltInGeoStats());

  const voterFilesRef = useRef<HTMLInputElement | null>(null);
  const geoFileRef = useRef<HTMLInputElement | null>(null);
  const backupRestoreRef = useRef<HTMLInputElement | null>(null);

  const districts = useMemo(() => {
    const list = upDivision
      ? BANGLADESH_DIRECTORY.districts.filter((d) => d.division === upDivision)
      : BANGLADESH_DIRECTORY.districts;
    return list.map((d) => d.name).sort((a, b) => a.localeCompare(b, 'bn'));
  }, [upDivision]);

  const seats = useMemo(() => {
    if (!upDistrict) return [];
    return BANGLADESH_DIRECTORY.seats.filter((s) => s.district === upDistrict);
  }, [upDistrict]);

  const upazilas = useMemo(() => getRealUpazilasForDistrict(upDistrict), [upDistrict]);
  const unions = useMemo(
    () => getRealUnionsForUpazila(upDistrict, upUpazila),
    [upDistrict, upUpazila]
  );

  const refreshUploadState = (target?: SavedLocationTarget) => {
    invalidateVoterCaches();
    setBatches(getUploadedBatches());
    setTotalUploaded(getTotalUploadedVotersCount());
    setGeoStats(getBuiltInGeoStats());
    onDataChanged(target);
  };

  const handleVoterFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadError('');
    const targetSeat = BANGLADESH_DIRECTORY.seats.find((s) => s.id === upSeatId) || seats[0];
    if (!targetSeat) {
      setUploadError('অনুগ্রহ করে প্রথমে জেলা ও আসন নির্বাচন করুন।');
      e.target.value = '';
      return;
    }

    let totalRowsAdded = 0;
    let firstDetectedUpz = upUpazila;
    let firstDetectedUnion = upUnion;
    const effectiveUpazila =
      upUpazila || (upUnion && targetSeat.district ? findParentUpazilaForUnion(targetSeat.district, upUnion) : '');
    const geoEntries: GeoOverrideEntry[] = [];
    const geoSeen = new Set<string>();

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setBusyMsg(`প্রসেস হচ্ছে (${toBnDigits(i + 1)}/${toBnDigits(files.length)}): ${file.name}`);
        const batchId = `b_${Date.now()}_${i}`;
        const records = await parseAnyVoterFile(file, {
          seat: targetSeat,
          upazila: effectiveUpazila || undefined,
          union: upUnion || undefined,
          ward: upWard || undefined,
          batchId,
        });
        if (records.length === 0) continue;

        const uniqueUpzs = [...new Set(records.map((x) => x.upazila).filter(Boolean))];
        const uniqueUnions = [...new Set(records.map((x) => x.union).filter(Boolean))];
        const uniqueWards = [...new Set(records.map((x) => x.ward).filter(Boolean))].sort(
          (a, b) => Number(a) - Number(b)
        );
        const wardSummary =
          uniqueWards.length === 0
            ? ''
            : uniqueWards.length <= 3
            ? `ওয়ার্ড ${uniqueWards.map((w) => toBnDigits(w)).join(', ')}`
            : `${toBnDigits(uniqueWards.length)}টি ওয়ার্ড (${toBnDigits(uniqueWards[0])}–${toBnDigits(
                uniqueWards[uniqueWards.length - 1]
              )})`;
        if (!firstDetectedUpz && uniqueUpzs.length > 0) firstDetectedUpz = uniqueUpzs[0];
        if (!firstDetectedUnion && uniqueUnions.length > 0) firstDetectedUnion = uniqueUnions[0];

        for (const r of records) {
          if (!r.district || !r.upazila) continue;
          const gKey = `${r.district}|${r.upazila}|${r.union}|${r.area}`;
          if (geoSeen.has(gKey)) continue;
          geoSeen.add(gKey);
          geoEntries.push({
            district: r.district,
            upazila: r.upazila,
            union: r.union,
            area: r.area,
            postcode: r.postcode,
          });
        }

        const meta: UploadBatchMeta = {
          id: batchId,
          fileName: file.name,
          uploadedAt: Date.now(),
          recordCount: records.length,
          seatId: targetSeat.id,
          seatLabel: targetSeat.label,
          district: targetSeat.district,
          upazila: effectiveUpazila || (uniqueUpzs.length === 1 ? uniqueUpzs[0] : 'একাধিক'),
          union: upUnion || (uniqueUnions.length === 1 ? uniqueUnions[0] : 'একাধিক'),
          wardSummary: wardSummary || undefined,
        };
        await saveVoterBatch(meta, records);
        if (canWriteCloudAsAdmin()) {
          setBusyMsg(`সার্ভারে কম্প্রেসড সেভ হচ্ছে (${toBnDigits(i + 1)}/${toBnDigits(files.length)}): ${file.name}`);
          await uploadVoterBatchToCloud(meta, records);
        }
        totalRowsAdded += records.length;
      }
      if (geoEntries.length > 0) {
        await saveGeoOverrides(geoEntries);
        if (canWriteCloudAsAdmin()) {
          await uploadGeoOverridesToCloud(geoEntries);
        }
      }
      refreshUploadState(
        totalRowsAdded > 0
          ? {
              division: targetSeat.division,
              district: targetSeat.district,
              seatId: targetSeat.id,
              upazila: effectiveUpazila || firstDetectedUpz || '',
              union: upUnion || firstDetectedUnion || '',
            }
          : undefined
      );
      if (totalRowsAdded > 0) {
        onToast(
          `${toBnDigits(files.length)}টি ফাইল (${toBnDigits(totalRowsAdded)} জন) সার্ভার ও ডিভাইসে স্থায়ীভাবে সেভ হয়েছে!`
        );
      } else {
        setUploadError('ফাইলগুলোতে কোনো বৈধ ভোটার সারি পাওয়া যায়নি।');
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'ফাইল আপলোড করা যায়নি।');
    } finally {
      setBusyMsg('');
      e.target.value = '';
    }
  };

  const handleGeoOverrideUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setBusyMsg(`এলাকার তালিকা পড়া হচ্ছে: ${file.name}`);
    try {
      const entries = await parseGeoOverrideFile(file);
      if (entries.length === 0) {
        setUploadError('ফাইলে district এবং upazila কলামসহ বৈধ সারি পাওয়া যায়নি।');
        return;
      }
      const saved = await saveGeoOverrides(entries);
      let serverSynced = false;
      if (canWriteCloudAsAdmin()) {
        const res = await uploadGeoOverridesToCloud(entries);
        serverSynced = res.synced;
      }
      refreshUploadState();
      onToast(
        serverSynced
          ? `${toBnDigits(saved)}টি নতুন উপজেলা/ইউনিয়ন/এলাকা সার্ভারে যুক্ত হয়েছে!`
          : `${toBnDigits(saved)}টি নতুন উপজেলা/ইউনিয়ন/এলাকা যুক্ত হয়েছে!`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'এলাকা ফাইল পড়া যায়নি।');
    } finally {
      setBusyMsg('');
      e.target.value = '';
    }
  };

  const handleDownloadVoterTemplateXlsx = () => {
    const rows = [
      {
        serial: 1,
        name: 'মোঃ আব্দুল করিম',
        father: 'মোঃ রহিম উদ্দিন',
        mother: 'মোছাঃ আমেনা বেগম',
        dob: '12/05/1988',
        gender: 'Male',
        voterNo: '1988269123456',
        profession: 'ব্যবসা',
        ward: 3,
        area: upUnion ? `${upUnion} বাজার` : 'ধামরাই',
        union: upUnion || 'ধামরাই',
        upazila: upUpazila || 'ধামরাই',
        district: upDistrict || 'ঢাকা',
        pollingCenter: 'সরকারি প্রাথমিক বিদ্যালয়',
        postcode: '1350',
        booth: 'বুথ নং ১',
      },
      {
        serial: 2,
        name: 'মোছাঃ ফাতেমা বেগম',
        father: 'মোঃ আব্দুল করিম',
        mother: 'মোছাঃ সালেহা খাতুন',
        dob: '20/08/1992',
        gender: 'Female',
        voterNo: '1992269987654',
        profession: 'গৃহিণী',
        ward: 3,
        area: upUnion ? `${upUnion} বাজার` : 'ধামরাই',
        union: upUnion || 'ধামরাই',
        upazila: upUpazila || 'ধামরাই',
        district: upDistrict || 'ঢাকা',
        pollingCenter: 'সরকারি প্রাথমিক বিদ্যালয়',
        postcode: '1350',
        booth: 'বুথ নং ২',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Voters');
    XLSX.writeFile(wb, 'voter_list_template.xlsx');
    onToast('নমুনা Excel টেমপ্লেট ডাউনলোড হয়েছে');
  };

  const handleDownloadGeoTemplateCsv = () => {
    const csv = [
      'district,upazila,union,area,postcode',
      'কক্সবাজার,চকরিয়া,কাকারা,মাঝের ফাঁড়ি,4740',
      'কক্সবাজার,চকরিয়া,কাকারা,এস এম চর,4740',
      'ঢাকা,ধামরাই,সুয়াপুর,সুয়াপুর বাজার,1350',
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'area_geo_template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('এলাকা/গ্রাম CSV টেমপ্লেট ডাউনলোড হয়েছে');
  };

  const handleExportBackup = async () => {
    setBusyMsg('কম্প্রেসড ব্যাকআপ তৈরি হচ্ছে...');
    try {
      const { blob, compressed } = await exportFullBackupBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      a.download = compressed
        ? `sm_voter_backup_${dateStr}.json.gz`
        : `sm_voter_backup_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      onToast(compressed ? 'কম্প্রেসড ব্যাকআপ (.json.gz) ডাউনলোড হয়েছে' : 'সম্পূর্ণ ব্যাকআপ JSON ডাউনলোড হয়েছে');
    } catch {
      onToast('ব্যাকআপ তৈরি করা যায়নি।');
    } finally {
      setBusyMsg('');
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyMsg('ব্যাকআপ রিস্টোর হচ্ছে...');
    setUploadError('');
    try {
      const res = await restoreFullBackupInput(file);
      if (canWriteCloudAsAdmin()) {
        setBusyMsg('ব্যাকআপ সার্ভারে সিঙ্ক হচ্ছে...');
        await syncLocalAdminDataToCloud();
      }
      refreshUploadState();
      onToast(
        `রিস্টোর সম্পন্ন: ${toBnDigits(res.voters)} ভোটার, ${toBnDigits(res.batches)} ফাইল!`
      );
    } catch {
      setUploadError('সঠিক ব্যাকআপ JSON / GZ ফাইল নয়।');
    } finally {
      setBusyMsg('');
      e.target.value = '';
    }
  };

  const handleDeleteBatch = async (id: string) => {
    const target = batches.find((b) => b.id === id);
    await deleteVoterBatch(id);
    if (canWriteCloudAsAdmin()) {
      await deleteVoterBatchFromCloud(id, target?.chunkCount).catch(() => {});
    }
    refreshUploadState();
    onToast('আপলোডকৃত ফাইল মুছে ফেলা হয়েছে');
  };

  const handleClearAll = async () => {
    await clearAllUploadedData();
    if (canWriteCloudAsAdmin()) {
      await clearAllCloudVoterData().catch(() => {});
    }
    refreshUploadState();
    onToast('সব আপলোডকৃত ডেটা মুছে ফেলা হয়েছে');
  };

  const handleSyncUnsyncedNow = async () => {
    if (!canWriteCloudAsAdmin()) return;
    setCloudBusy(true);
    setUploadError('');
    try {
      const res = await syncLocalAdminDataToCloud();
      refreshUploadState();
      onToast(
        `${toBnDigits(res.uploadedBatches)}টি ফাইল সার্ভারে সফলভাবে সিঙ্ক হয়েছে!`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'সার্ভারে পাঠানো যায়নি।');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSaveGeneral = async () => {
    setNoticeBusy(true);
    setAdminError('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          notice: { enabled: noticeEnabled, text: noticeText.trim() },
          bkashNumber: bkash.trim() || settings.bkashNumber,
          nagadNumber: nagad.trim() || settings.nagadNumber,
          whatsappNumber: whatsapp.trim() || settings.whatsappNumber,
        }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = (await res.json()) as SiteSettings & { error?: string };
      if (!res.ok) {
        setAdminError(data.error || 'সেটিংস সেভ করা যায়নি।');
        return;
      }
      onSaveSettings(data);
      onToast('অ্যাডমিন সেটিংস ও নোটিশ সংরক্ষণ হয়েছে');
    } catch {
      setAdminError('সার্ভারের সাথে সংযোগ পাওয়া যায়নি।');
    } finally {
      setNoticeBusy(false);
    }
  };

  const handleCreateKey = async () => {
    const selected = DURATIONS[newKeyDurationIdx] || DURATIONS[6];
    let durationLabel = selected.label;
    let durationMs: number | null = selected.ms;

    if (selected.ms === -1) {
      const amount = Math.max(1, Math.round(Number(customDurValue) || 0));
      if (!Number.isFinite(amount) || amount < 1) {
        setAdminError('সঠিক সময় (কমপক্ষে ১) লিখুন।');
        return;
      }
      if (customDurUnit === 'min') {
        durationMs = amount * 60 * 1000;
        durationLabel = `${toBnDigits(amount)} মিনিট`;
      } else if (customDurUnit === 'hour') {
        durationMs = amount * 60 * 60 * 1000;
        durationLabel = `${toBnDigits(amount)} ঘণ্টা`;
      } else {
        durationMs = amount * 24 * 60 * 60 * 1000;
        durationLabel = `${toBnDigits(amount)} দিন`;
      }
    }

    const manual = customKeyCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const cleanTargetDevice = targetDeviceId.trim().toUpperCase();
    setKeyBusy(true);
    setAdminError('');
    try {
      const res = await fetch('/api/admin/keys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          code: manual || undefined,
          durationLabel,
          durationMs,
          targetDeviceId: cleanTargetDevice || undefined,
        }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        key?: AccessKeyRecord;
        accessKeys?: AccessKeyRecord[];
        error?: string;
      };
      if (!res.ok || !data.key || !Array.isArray(data.accessKeys)) {
        setAdminError(data.error || 'নতুন কি তৈরি করা যায়নি।');
        return;
      }
      onSaveSettings({
        ...settings,
        accessKeys: data.accessKeys,
      });
      setCustomKeyCode('');
      setTargetDeviceId('');
      onToast(
        data.key.offlineToken
          ? `অফলাইন+অনলাইন কি তৈরি হয়েছে (${data.key.code}) — কপি করে পাঠান`
          : `নতুন কি সার্ভারে সেভ হয়েছে: ${data.key.code}`
      );
    } catch {
      setAdminError('সার্ভারের সাথে সংযোগ পাওয়া যায়নি।');
    } finally {
      setKeyBusy(false);
    }
  };

  const handleDeleteKey = async (code: string) => {
    setAdminError('');
    try {
      const res = await fetch(`/api/admin/keys/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = (await res.json()) as { accessKeys?: AccessKeyRecord[]; error?: string };
      if (!res.ok || !Array.isArray(data.accessKeys)) {
        setAdminError(data.error || 'এক্সেস কি মুছে ফেলা যায়নি।');
        return;
      }
      onSaveSettings({
        ...settings,
        accessKeys: data.accessKeys,
      });
      onToast('এক্সেস কি মুছে ফেলা হয়েছে');
    } catch {
      setAdminError('সার্ভারের সাথে সংযোগ পাওয়া যায়নি।');
    }
  };

  const handleCopyKey = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      onToast(`${code} কপি হয়েছে`);
    } catch {
      onToast(code);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="অ্যাডমিন কমান্ড সেন্টার"
      onClick={onClose}
      className="fixed inset-0 z-[85] flex items-center justify-center bg-[#061f25]/65 backdrop-blur-xs p-2.5 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sm-modal-pop w-full max-w-[680px] my-auto rounded-[24px] bg-white shadow-[0_24px_64px_rgba(6,44,52,0.45)] border border-[#dce8e3] overflow-hidden"
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-2 px-5 py-4 text-white"
          style={{ background: 'linear-gradient(135deg, #0b3b44, #0f172a)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-5 h-5 text-[#fde047] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-[17px] font-extrabold leading-tight truncate">
                অ্যাডমিন কমান্ড সেন্টার ও ফাইল আপলোড
              </h2>
              <p className="text-[11.5px] text-white/75 truncate">
                Firebase-মুক্ত নিজস্ব Gzip সার্ভার স্টোরেজ + আনলিমিটেড লোকাল IndexedDB · কোনো কোটা সীমা নেই
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Server Sync Status Strip */}
        <div className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs bg-[#ecfdf5] border-[#bbf7d0] text-[#065f46]">
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className="w-4 h-4 text-[#059669] shrink-0" />
            <span className="font-bold truncate">
              নিজস্ব Gzip সার্ভার স্টোরেজ চালু — Firebase অফ করা হয়েছে (কোনো দৈনিক কোটা বা লিমিট নেই)
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {batches.some((b) => !b.cloudSynced) && (
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleSyncUnsyncedNow()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-extrabold disabled:opacity-60"
              >
                <Upload className="w-3 h-3" />
                {cloudBusy ? 'পাঠানো হচ্ছে...' : 'লোকাল ফাইল সার্ভারে পাঠান'}
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-3 sm:px-4 pt-3 pb-2 bg-[#f1f6f5] border-b border-[#dce8e3] overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('pdf')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
              tab === 'pdf'
                ? 'bg-[#083f4a] text-white shadow-xs'
                : 'bg-white text-[#334e68] hover:bg-[#e6f3ee]'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            PDF → CSV
          </button>
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
              tab === 'upload'
                ? 'bg-[#0e7a5f] text-white shadow-xs'
                : 'bg-white text-[#334e68] hover:bg-[#e6f3ee]'
            }`}
          >
            <FolderUp className="w-3.5 h-3.5 shrink-0" />
            ফাইল আপলোড
          </button>
          <button
            type="button"
            onClick={() => setTab('keys')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
              tab === 'keys'
                ? 'bg-[#4f46e5] text-white shadow-xs'
                : 'bg-white text-[#334e68] hover:bg-[#eef2ff]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            কি ({toBnDigits(settings.accessKeys.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('notice')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
              tab === 'notice'
                ? 'bg-[#d97706] text-white shadow-xs'
                : 'bg-white text-[#334e68] hover:bg-[#fffbeb]'
            }`}
          >
            <Bell className="w-3.5 h-3.5 shrink-0" />
            নোটিশ ও নম্বর
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[72vh] overflow-y-auto">
          {tab === 'pdf' && (
            <PdfConverterPanel
              defaultDistrict={upDistrict || defaultDistrict}
              defaultSeatId={upSeatId || defaultSeatId}
              defaultUpazila={upUpazila}
              defaultUnion={upUnion}
              onSavedToApp={(target) => {
                refreshUploadState(target);
              }}
              onToast={onToast}
            />
          )}

          {tab === 'upload' && (
            <>
              {/* Live Built-in Coverage Banner */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-xl bg-[#ecfdf5] border border-[#bbf7d0] px-3 py-2 text-center">
                  <div className="text-[16px] font-extrabold text-[#065f46] tabular-nums">
                    {toBnDigits(geoStats.districts)}টি
                  </div>
                  <div className="text-[11px] font-bold text-[#047857]">জেলা (বিল্ট-ইন)</div>
                </div>
                <div className="rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-3 py-2 text-center">
                  <div className="text-[16px] font-extrabold text-[#1e3a8a] tabular-nums">
                    {toBnDigits(geoStats.upazilas)}টি
                  </div>
                  <div className="text-[11px] font-bold text-[#1d4ed8]">আসল উপজেলা</div>
                </div>
                <div className="rounded-xl bg-[#f5f3ff] border border-[#ddd6fe] px-3 py-2 text-center">
                  <div className="text-[16px] font-extrabold text-[#4c1d95] tabular-nums">
                    {toBnDigits(geoStats.unions)}টি
                  </div>
                  <div className="text-[11px] font-bold text-[#6d28d9]">আসল ইউনিয়ন</div>
                </div>
                <div className="rounded-xl bg-[#fff7ed] border border-[#fed7aa] px-3 py-2 text-center">
                  <div className="text-[16px] font-extrabold text-[#9a3412] tabular-nums">
                    {toBnDigits(totalUploaded)} জন
                  </div>
                  <div className="text-[11px] font-bold text-[#c2410c]">আপলোডকৃত ভোটার</div>
                </div>
              </div>

              <div className="rounded-xl bg-[#f4f8fb] border border-[#d6e4f2] px-3.5 py-2.5 text-[12px] font-semibold text-[#1e3a5f] leading-relaxed">
                <strong>কীভাবে কাজ করে:</strong> ৬৪টি জেলা, ৪৯৭টি উপজেলা ও ৪,৫৪১টি ইউনিয়ন <b>ইতিমধ্যেই অ্যাপে স্থায়ীভাবে যুক্ত আছে</b> — এগুলো আলাদা করে আপলোড করতে হবে না। নিচ থেকে যেকোনো <b>আসন / উপজেলা / ইউনিয়ন</b> বেছে আপনার আসল ভোটার ফাইল (<b>.xlsx, .xls, .csv বা .json</b>) একসাথে একাধিক ফাইল হিসেবে আপলোড করুন।
              </div>

              {/* Target Location Selector + Multi-File Voter Upload */}
              <div className="rounded-2xl border border-[#cde3da] bg-[#f7fbf9] p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#0b4a56]">
                  <Database className="w-4 h-4 text-[#0e7a5f]" />
                  ১. আসল ভোটার তালিকা আপলোড (Excel / CSV / JSON)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={upDivision}
                    onChange={(e) => {
                      setUpDivision(e.target.value);
                      setUpDistrict('');
                      setUpSeatId('');
                      setUpUpazila('');
                      setUpUnion('');
                      setUpWard('');
                    }}
                    className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                  >
                    <option value="">সব বিভাগ</option>
                    {BANGLADESH_DIRECTORY.divisions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>

                  <select
                    value={upDistrict}
                    onChange={(e) => {
                      const d = e.target.value;
                      setUpDistrict(d);
                      const matchedSeats = BANGLADESH_DIRECTORY.seats.filter(
                        (s) => s.district === d
                      );
                      setUpSeatId(matchedSeats[0]?.id || '');
                      setUpUpazila('');
                      setUpUnion('');
                      setUpWard('');
                    }}
                    className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                  >
                    <option value="">জেলা নির্বাচন করুন</option>
                    {districts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>

                  {seats.length > 0 && (
                    <select
                      value={upSeatId}
                      onChange={(e) => setUpSeatId(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                    >
                      {seats.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={upUpazila}
                    onChange={(e) => {
                      setUpUpazila(e.target.value);
                      setUpUnion('');
                    }}
                    disabled={!upDistrict}
                    className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold disabled:bg-[#f1f5f9]"
                  >
                    <option value="">উপজেলা (ঐচ্ছিক — ফাইলে থাকলে অটো)</option>
                    {upazilas.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>

                  <select
                    value={upUnion}
                    onChange={(e) => {
                      const nextUnion = e.target.value;
                      setUpUnion(nextUnion);
                      if (nextUnion && !upUpazila && upDistrict) {
                        const parentUpz = findParentUpazilaForUnion(upDistrict, nextUnion);
                        if (parentUpz) setUpUpazila(parentUpz);
                      }
                    }}
                    disabled={!upDistrict}
                    className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold disabled:bg-[#f1f5f9]"
                  >
                    <option value="">ইউনিয়ন (ঐচ্ছিক — ফাইলে থাকলে অটো)</option>
                    {unions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>

                  <select
                    value={upWard}
                    onChange={(e) => setUpWard(e.target.value)}
                    disabled={!upDistrict}
                    className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold disabled:bg-[#f1f5f9]"
                  >
                    <option value="">ওয়ার্ড (ঐচ্ছিক — ফাইলে থাকলে অটো)</option>
                    {Array.from({ length: 30 }, (_, i) => String(i + 1)).map((w) => (
                      <option key={w} value={w}>
                        ওয়ার্ড {toBnDigits(w)}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  ref={voterFilesRef}
                  type="file"
                  multiple
                  accept=".csv,.json,.xlsx,.xls"
                  onChange={(e) => void handleVoterFilesUpload(e)}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyMsg)}
                    onClick={() => voterFilesRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0e7a5f] hover:bg-[#0b5563] text-white text-xs font-extrabold disabled:opacity-60 shadow-xs"
                  >
                    <Upload className="w-4 h-4" />
                    একাধিক ফাইল আপলোড করুন (.xlsx / .csv / .json)
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadVoterTemplateXlsx}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white border border-[#cbd5e1] text-[#0b4a56] text-xs font-bold hover:bg-[#f1f5f9]"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
                    নমুনা Excel
                  </button>
                </div>
              </div>

              {/* Custom Geo / Village / Area Override Upload */}
              <div className="rounded-2xl border border-[#ddd6fe] bg-[#f8f5ff] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#4c1d95]">
                    <MapPin className="w-4 h-4 text-[#7c3aed]" />
                    ২. অতিরিক্ত গ্রাম / ভোটার এলাকা / পোস্টকোড আপলোড
                  </span>
                  {geoStats.customOverrides > 0 && (
                    <span className="text-[11px] font-extrabold text-[#6d28d9] tabular-nums">
                      +{toBnDigits(geoStats.customOverrides)}টি যুক্ত
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-[#5b21b6] leading-snug">
                  কোনো ইউনিয়নের নিজস্ব গ্রাম বা ভোটার এলাকার তালিকা (<code>district, upazila, union, area, postcode</code>) আপলোড করলে তা স্বয়ংক্রিয়ভাবে ড্রপডাউনে যুক্ত হবে।
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={geoFileRef}
                    type="file"
                    accept=".csv,.json,.xlsx,.xls"
                    onChange={(e) => void handleGeoOverrideUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={Boolean(busyMsg)}
                    onClick={() => geoFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-extrabold disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" /> এলাকা ফাইল আপলোড
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadGeoTemplateCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#ddd6fe] text-[#4c1d95] text-xs font-bold hover:bg-[#ede9fe]"
                  >
                    <Download className="w-3.5 h-3.5" /> নমুনা CSV
                  </button>
                </div>
              </div>

              {busyMsg && (
                <div className="rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-3 py-2 text-xs font-bold text-[#1d4ed8]">
                  {busyMsg}
                </div>
              )}
              {uploadError && (
                <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3 py-2 text-xs font-bold text-[#b91c1c]">
                  {uploadError}
                </div>
              )}

              {/* Backup / Restore Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportBackup()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1e293b] hover:bg-[#0f172a] text-white text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> ব্যাকআপ (GZ/JSON)
                  </button>
                  <input
                    ref={backupRestoreRef}
                    type="file"
                    accept=".json,.gz,.json.gz,application/json,application/gzip"
                    onChange={(e) => void handleRestoreBackup(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => backupRestoreRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#cbd5e1] text-[#1e293b] text-xs font-bold hover:bg-[#f1f5f9]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> রিস্টোর
                  </button>
                </div>

                {(batches.length > 0 || geoStats.customOverrides > 0) && (
                  <button
                    type="button"
                    onClick={() => void handleClearAll()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-xs font-bold hover:bg-[#fee2e2]"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> সব মুছুন
                  </button>
                )}
              </div>

              {/* Uploaded Batches Table */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#334e68]">
                  আপলোডকৃত ফাইল তালিকা ({toBnDigits(batches.length)}টি)
                </div>
                {batches.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#cbd5e1] py-6 px-4 text-center text-xs font-semibold text-[#64748b]">
                    এখনো কোনো আসল ভোটার ফাইল আপলোড করা হয়নি।
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {batches.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#e2e8f0] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#0f172a] truncate">
                            {b.fileName}
                          </div>
                          <div className="text-[11px] font-semibold text-[#64748b] truncate tabular-nums">
                            {b.seatLabel} · {b.upazila} · {b.union}
                            {b.wardSummary ? (
                              <>
                                {' '}·{' '}
                                <span className="text-[#4f46e5] font-extrabold">
                                  {b.wardSummary}
                                </span>
                              </>
                            ) : null}{' '}
                            ·{' '}
                            <span className="text-[#059669] font-extrabold">
                              {toBnDigits(b.recordCount)} জন
                            </span>{' '}
                            ·{' '}
                            <span
                              className={
                                b.cloudSynced
                                  ? 'text-[#0284c7] font-bold'
                                  : 'text-[#d97706] font-bold'
                              }
                            >
                              {b.cloudSynced ? 'সার্ভার সেভড' : 'শুধু লোকাল'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBatch(b.id)}
                          aria-label="ফাইল মুছুন"
                          className="p-1.5 rounded-lg bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'keys' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] p-3.5 space-y-2.5">
                <span className="block text-xs font-extrabold text-[#0f172a]">
                  নতুন সিঙ্গেল-ডিভাইস এক্সেস কি তৈরি করুন (অফলাইন + অনলাইন)
                </span>
                <p className="text-[11px] font-semibold text-[#475569] leading-snug">
                  একটি কি শুধুমাত্র <b>একটি ডিভাইসে</b> চলবে। মেয়াদ শেষ হলে <b>অফলাইন অবস্থায়ও</b> অটো লগআউট ও রিস্টার্ট হবে। নির্দিষ্ট ডিভাইস আইডি দিলে ইন্টারনেট ছাড়াই চালু করার <b>অফলাইন কি</b> তৈরি হবে।
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={newKeyDurationIdx}
                    onChange={(e) => setNewKeyDurationIdx(Number(e.target.value))}
                    className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                  >
                    {DURATIONS.map((d, i) => (
                      <option key={d.label} value={i}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={customKeyCode}
                    onChange={(e) => setCustomKeyCode(e.target.value.toUpperCase())}
                    placeholder="কাস্টম কোড (ফাঁকা = অটো)"
                    className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white font-mono text-xs font-bold uppercase"
                  />
                </div>
                {DURATIONS[newKeyDurationIdx]?.ms === -1 && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={customDurValue}
                      onChange={(e) => setCustomDurValue(e.target.value)}
                      placeholder="সময় সংখ্যা"
                      className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                    />
                    <select
                      value={customDurUnit}
                      onChange={(e) =>
                        setCustomDurUnit(e.target.value as 'min' | 'hour' | 'day')
                      }
                      className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                    >
                      <option value="min">মিনিট</option>
                      <option value="hour">ঘণ্টা</option>
                      <option value="day">দিন</option>
                    </select>
                  </div>
                )}
                <div>
                  <input
                    type="text"
                    value={targetDeviceId}
                    onChange={(e) => setTargetDeviceId(e.target.value.toUpperCase())}
                    placeholder="ডিভাইস আইডি (অফলাইন কির জন্য ঐচ্ছিক, যেমন: SM-XXXXXX-1234)"
                    className="w-full px-3 py-2 rounded-xl border border-[#cbd5e1] bg-white font-mono text-[11.5px] font-bold uppercase"
                  />
                </div>
                <button
                  type="button"
                  disabled={keyBusy}
                  onClick={() => void handleCreateKey()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#4f46e5] hover:bg-[#4338ca] text-white text-xs font-extrabold disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  {keyBusy ? 'তৈরি হচ্ছে...' : 'নতুন কি তৈরি করুন'}
                </button>
              </div>

              {adminError && (
                <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3 py-2 text-xs font-bold text-[#b91c1c]">
                  {adminError}
                </div>
              )}

              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {settings.accessKeys.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#cbd5e1] py-6 px-4 text-center text-xs font-semibold text-[#64748b]">
                    এখনো কোনো এক্সেস কি তৈরি করা হয়নি। উপর থেকে নতুন কি তৈরি করুন।
                  </div>
                ) : (
                  settings.accessKeys.map((k) => {
                    const isExpired =
                      k.expiresAt !== null && k.expiresAt !== undefined && Date.now() >= k.expiresAt;
                    const isBound = Boolean(k.boundDeviceId);
                    const hasOffline = Boolean(k.offlineToken);
                    const copyVal = k.offlineToken || k.code;
                    return (
                      <div
                        key={k.code}
                        className="flex items-center justify-between gap-2 bg-white rounded-xl border border-[#e2e8f0] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-xs font-extrabold text-[#0b4a56] truncate">
                              {k.code}
                            </span>
                            {hasOffline && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-[#e0e7ff] text-[#3730a3]">
                                অফলাইন+অনলাইন
                              </span>
                            )}
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                                isExpired
                                  ? 'bg-[#fee2e2] text-[#b91c1c]'
                                  : isBound && k.activatedAt
                                  ? 'bg-[#fef3c7] text-[#92400e]'
                                  : isBound
                                  ? 'bg-[#dbeafe] text-[#1d4ed8]'
                                  : 'bg-[#dcfce7] text-[#15803d]'
                              }`}
                            >
                              {isExpired
                                ? 'মেয়াদ শেষ'
                                : isBound && k.activatedAt
                                ? 'ব্যবহৃত'
                                : isBound
                                ? 'ডিভাইস লকড'
                                : 'অব্যবহৃত'}
                            </span>
                          </div>
                          <div className="text-[10.5px] font-semibold text-[#64748b] truncate">
                            {k.durationLabel}
                            {isBound && k.boundDeviceId ? ` · ${k.boundDeviceId}` : ''}
                            {isBound && !isExpired && k.expiresAt
                              ? ` · ${formatRemainingTimeBn(k.expiresAt)}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleCopyKey(copyVal)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#ecfdf5] text-[#059669] hover:bg-[#d1fae5] text-[10.5px] font-extrabold"
                            aria-label="কি কপি"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            {hasOffline ? 'অফলাইন কি' : ''}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteKey(k.code)}
                            className="p-1.5 rounded-lg bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2]"
                            aria-label="কি মুছুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'notice' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#fffbeb] border border-[#fde68a] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#92400e]">
                    <Bell className="w-4 h-4" />
                    লাইভ নোটিশ / অফার বার্তা
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#78350f] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noticeEnabled}
                      onChange={(e) => setNoticeEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#d97706]"
                    />
                    {noticeEnabled ? 'চালু আছে' : 'বন্ধ আছে'}
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  placeholder="যেমন: সকল এলাকার ভোটার তালিকা এখন আপডেটেড! এক্সেস কি নিতে WhatsApp-এ যোগাযোগ করুন।"
                  className="w-full px-3 py-2 rounded-xl border border-[#fcd34d] bg-white text-xs font-semibold text-[#1e293b] focus:outline-none focus:border-[#d97706]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    বিকাশ নম্বর
                  </label>
                  <input
                    type="text"
                    value={bkash}
                    onChange={(e) => setBkash(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] font-mono text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    নগদ নম্বর
                  </label>
                  <input
                    type="text"
                    value={nagad}
                    onChange={(e) => setNagad(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] font-mono text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    WhatsApp নম্বর
                  </label>
                  <input
                    type="text"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] font-mono text-xs font-bold"
                  />
                </div>
              </div>

              {adminError && (
                <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3 py-2 text-xs font-bold text-[#b91c1c]">
                  {adminError}
                </div>
              )}

              <button
                type="button"
                disabled={noticeBusy}
                onClick={() => void handleSaveGeneral()}
                className="w-full py-2.5 rounded-xl bg-[#0e7a5f] hover:bg-[#0b5563] text-white text-xs font-extrabold transition-colors disabled:opacity-60"
              >
                {noticeBusy ? 'সেভ হচ্ছে...' : 'নোটিশ ও নম্বর সেভ করুন'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
