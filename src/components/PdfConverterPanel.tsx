import { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Loader2,
  MapPin,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  WifiOff,
  Zap,
} from 'lucide-react';
import { BANGLADESH_DIRECTORY } from '../data/areas';
import {
  findParentUpazilaForUnion,
  getRealUnionsForUpazila,
  getRealUpazilasForDistrict,
  matchOfficialGeoName,
} from '../data/bdGeo';
import {
  saveGeoOverrides,
  saveVoterBatch,
  type GeoOverrideEntry,
  type UploadBatchMeta,
} from '../data/idbStore';
import {
  canWriteCloudAsAdmin,
  uploadGeoOverridesToCloud,
  uploadVoterBatchToCloud,
} from '../data/cloudStore';
import type { VoterGender, VoterRecord } from '../types';
import { resolveVoterGender, toBnDigits, toEnDigits } from '../utils/bengali';
import { tryFastParseUnicodeEcPage } from '../utils/ecPdfFastParser';
import {
  extractWardFromContext,
  extractWardFromFilename,
  normalizeWardNumber,
} from '../utils/ecPostProcessor';
import {
  ensureOfflineOcrReady,
  getOfflineOcrStatus,
  recognizeEcPageOffline,
  subscribeOfflineOcrStatus,
  type OfflineOcrStatus,
} from '../utils/offlineEcOcr';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export interface SavedLocationTarget {
  division: string;
  district: string;
  seatId: string;
  upazila: string;
  union: string;
}

interface ExtractedHeader {
  gender: string;
  region: string;
  district: string;
  upazila: string;
  union: string;
  ward: string;
  postOffice: string;
  postcode: string;
  voterAreaName: string;
  voterAreaCode: string;
}

interface ExtractedVoter {
  fileId: string;
  fileName: string;
  serial: number;
  name: string;
  voterNo: string;
  father: string;
  spouse: string;
  mother: string;
  profession: string;
  dob: string;
  address: string;
  cancelled: boolean;
  cancelReason: string;
  page: number;
  // Inherited header context for this file/page
  gender: VoterGender;
  district: string;
  upazila: string;
  union: string;
  ward: string;
  area: string;
  postOffice: string;
  postcode: string;
}

interface QueuedFileItem {
  id: string;
  kind: 'pdf' | 'image';
  file: File;
  name: string;
  pageCount: number;
  status: 'pending' | 'processing' | 'done' | 'error';
  donePages: number;
  failedPages: number[];
  voterCount: number;
  detectedHeader: ExtractedHeader;
}

interface PdfConverterPanelProps {
  defaultDistrict?: string;
  defaultSeatId?: string;
  defaultUpazila?: string;
  defaultUnion?: string;
  onSavedToApp: (target?: SavedLocationTarget) => void;
  onToast: (msg: string) => void;
}

const EMPTY_HEADER: ExtractedHeader = {
  gender: '',
  region: '',
  district: '',
  upazila: '',
  union: '',
  ward: '',
  postOffice: '',
  postcode: '',
  voterAreaName: '',
  voterAreaCode: '',
};

const ALL_DISTRICTS = BANGLADESH_DIRECTORY.districts
  .map((d) => d.name)
  .sort((a, b) => a.localeCompare(b, 'bn'));

function normalizeGender(raw: string): VoterGender {
  const lower = raw.toLowerCase();
  if (lower.includes('female') || raw.includes('মহিলা') || raw.includes('নারী')) return 'Female';
  if (lower.includes('hijra') || raw.includes('হিজ')) return 'Hijra';
  return 'Male';
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function mergeHeader(base: ExtractedHeader, patch?: Partial<ExtractedHeader>): ExtractedHeader {
  if (!patch) return base;
  return {
    gender: patch.gender || base.gender,
    region: patch.region || base.region,
    district: patch.district || base.district,
    upazila: patch.upazila || base.upazila,
    union: patch.union || base.union,
    ward: patch.ward || base.ward,
    postOffice: patch.postOffice || base.postOffice,
    postcode: patch.postcode || base.postcode,
    voterAreaName: patch.voterAreaName || base.voterAreaName,
    voterAreaCode: patch.voterAreaCode || base.voterAreaCode,
  };
}

function buildRowsFromFileMap(
  fileId: string,
  fileName: string,
  pageHeaders: Map<number, Partial<ExtractedHeader>>,
  pageVotersMap: Map<number, ExtractedVoter[]>,
  manualGender: '' | VoterGender,
  fallbackDefaults: { district: string; upazila: string; union: string }
): { rows: ExtractedVoter[]; carry: ExtractedHeader } {
  let carry: ExtractedHeader = { ...EMPTY_HEADER };
  const allHeaderKeys = [...pageHeaders.keys()].sort((a, b) => a - b);
  for (const k of allHeaderKeys) {
    carry = mergeHeader(carry, pageHeaders.get(k));
  }

  const fallbackGender: VoterGender = manualGender || normalizeGender(carry.gender || 'Male');
  const merged: ExtractedVoter[] = [];
  const sortedPages = [...pageVotersMap.keys()].sort((a, b) => a - b);
  let runningHeader: ExtractedHeader = { ...EMPTY_HEADER };

  const fileWardFallback = extractWardFromFilename(fileName);

  for (const pNum of sortedPages) {
    runningHeader = mergeHeader(runningHeader, pageHeaders.get(pNum));
    const pgGender: VoterGender =
      manualGender ||
      (runningHeader.gender ? normalizeGender(runningHeader.gender) : fallbackGender);
    const hdrWard = normalizeWardNumber(runningHeader.ward || carry.ward);

    for (const v of pageVotersMap.get(pNum) || []) {
      const resolvedWard =
        normalizeWardNumber(v.ward) ||
        hdrWard ||
        extractWardFromContext(v.address) ||
        fileWardFallback ||
        '1';
      const voterGender = resolveVoterGender({
        gender: manualGender || runningHeader.gender || carry.gender || v.gender,
        name: v.name,
        spouse: v.spouse,
        profession: v.profession,
      });
      merged.push({
        ...v,
        fileId,
        fileName,
        gender: voterGender,
        district: v.district || runningHeader.district || carry.district || fallbackDefaults.district || '',
        upazila: v.upazila || runningHeader.upazila || carry.upazila || fallbackDefaults.upazila || '',
        union: v.union || runningHeader.union || carry.union || fallbackDefaults.union || '',
        ward: resolvedWard,
        area:
          v.area ||
          runningHeader.voterAreaName ||
          carry.voterAreaName ||
          runningHeader.union ||
          carry.union ||
          fallbackDefaults.union ||
          '',
        postOffice: v.postOffice || runningHeader.postOffice || carry.postOffice || '',
        postcode:
          v.postcode ||
          toEnDigits(runningHeader.postcode || carry.postcode || '').replace(/\D+/g, ''),
      });
    }
  }

  merged.sort((a, b) => a.page - b.page || a.serial - b.serial);
  return { rows: merged, carry };
}

export function PdfConverterPanel({
  defaultDistrict,
  defaultSeatId,
  defaultUpazila,
  defaultUnion,
  onSavedToApp,
  onToast,
}: PdfConverterPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const addMoreInputRef = useRef<HTMLInputElement | null>(null);
  const stopFlagRef = useRef(false);
  const pdfDocsRef = useRef<Map<string, pdfjsLib.PDFDocumentProxy>>(new Map());
  const rowsByFileRef = useRef<Map<string, ExtractedVoter[]>>(new Map());
  const headersByFileRef = useRef<Map<string, Map<number, Partial<ExtractedHeader>>>>(new Map());
  const votersByFilePageRef = useRef<Map<string, Map<number, ExtractedVoter[]>>>(new Map());
  const userTouchedLocationRef = useRef<{
    district: boolean;
    seat: boolean;
    upazila: boolean;
    union: boolean;
  }>({ district: false, seat: false, upazila: false, union: false });

  const [queuedFiles, setQueuedFiles] = useState<QueuedFileItem[]>([]);
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState(1);
  const [skipCancelled, setSkipCancelled] = useState(false);
  const [speedMode, setSpeedMode] = useState<'fast' | 'accurate'>('fast');

  const [processing, setProcessing] = useState(false);
  const [currentFileLabel, setCurrentFileLabel] = useState('');
  const [currentFileIdx, setCurrentFileIdx] = useState(0);
  const [ocrBoxProgress, setOcrBoxProgress] = useState<{ done: number; total: number } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [donePagesTotal, setDonePagesTotal] = useState(0);
  const [plannedPagesTotal, setPlannedPagesTotal] = useState(0);
  const [instantPagesCount, setInstantPagesCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedSuccessMsg, setSavedSuccessMsg] = useState('');
  const [ocrStatus, setOcrStatus] = useState<OfflineOcrStatus>(() => getOfflineOcrStatus());

  useEffect(() => {
    const unsub = subscribeOfflineOcrStatus(setOcrStatus);
    void ensureOfflineOcrReady().catch(() => {
      // Status listener handles error reporting cleanly
    });
    return unsub;
  }, []);

  const [detectedHeader, setDetectedHeader] = useState<ExtractedHeader>(EMPTY_HEADER);
  const [rows, setRows] = useState<ExtractedVoter[]>([]);
  const [manualGender, setManualGender] = useState<'' | VoterGender>('');

  useEffect(() => {
    if (queuedFiles.length === 0) return;
    const fallbackDefaults = {
      district: saveDistrict || defaultDistrict || '',
      upazila: saveUpazila || defaultUpazila || '',
      union: saveUnion || defaultUnion || '',
    };
    for (const f of queuedFiles) {
      const pageHeaders = headersByFileRef.current.get(f.id);
      const pageVotersMap = votersByFilePageRef.current.get(f.id);
      if (pageHeaders && pageVotersMap) {
        const { rows: fileRows } = buildRowsFromFileMap(
          f.id,
          f.name,
          pageHeaders,
          pageVotersMap,
          manualGender,
          fallbackDefaults
        );
        rowsByFileRef.current.set(f.id, fileRows);
      }
    }
    rebuildAllRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualGender]);

  // Full cascading Save-to-App target: District -> Seat (আসন) -> Upazila (উপজেলা) -> Union (ইউনিয়ন)
  const initialSeat =
    BANGLADESH_DIRECTORY.seats.find((s) => s.id === defaultSeatId) ||
    BANGLADESH_DIRECTORY.seats.find((s) => s.district === defaultDistrict) ||
    BANGLADESH_DIRECTORY.seats[0];

  const [saveDistrict, setSaveDistrict] = useState(defaultDistrict || initialSeat?.district || '');
  const [saveSeatId, setSaveSeatId] = useState(defaultSeatId || initialSeat?.id || '');
  const [saveUpazila, setSaveUpazila] = useState(defaultUpazila || '');
  const [saveUnion, setSaveUnion] = useState(defaultUnion || '');
  const [saveWard, setSaveWard] = useState('');
  const [savingToApp, setSavingToApp] = useState(false);

  const singlePdfMode = queuedFiles.length === 1 && queuedFiles[0]?.kind === 'pdf';
  const totalQueuedPages = useMemo(
    () => queuedFiles.reduce((sum, f) => sum + f.pageCount, 0),
    [queuedFiles]
  );
  const totalFailedPages = useMemo(
    () => queuedFiles.reduce((sum, f) => sum + f.failedPages.length, 0),
    [queuedFiles]
  );

  const districtSeats = useMemo(() => {
    if (!saveDistrict) return BANGLADESH_DIRECTORY.seats;
    const exact = BANGLADESH_DIRECTORY.seats.filter((s) => s.district === saveDistrict);
    return exact.length > 0 ? exact : BANGLADESH_DIRECTORY.seats;
  }, [saveDistrict]);

  const effectiveSeat = useMemo(() => {
    const bySelected = districtSeats.find((s) => s.id === saveSeatId);
    if (bySelected) return bySelected;
    return districtSeats[0] || BANGLADESH_DIRECTORY.seats[0];
  }, [saveSeatId, districtSeats]);

  const officialUpazilas = useMemo(() => getRealUpazilasForDistrict(saveDistrict), [saveDistrict]);
  const upazilaOptions = useMemo(() => {
    const list = [...officialUpazilas];
    const det = detectedHeader.upazila?.trim();
    if (det && !matchOfficialGeoName(det, list) && !list.includes(det)) {
      list.unshift(det);
    }
    return list;
  }, [officialUpazilas, detectedHeader.upazila]);

  const officialUnions = useMemo(
    () => getRealUnionsForUpazila(saveDistrict, saveUpazila),
    [saveDistrict, saveUpazila]
  );
  const unionOptions = useMemo(() => {
    const list = [...officialUnions];
    const det = detectedHeader.union?.trim();
    if (det && !matchOfficialGeoName(det, list) && !list.includes(det)) {
      list.unshift(det);
    }
    return list;
  }, [officialUnions, detectedHeader.union]);

  const visibleRows = useMemo(
    () => (skipCancelled ? rows.filter((r) => !r.cancelled) : rows),
    [rows, skipCancelled]
  );
  const cancelledCount = useMemo(() => rows.filter((r) => r.cancelled).length, [rows]);
  const uniqueConvertedFileCount = useMemo(
    () => new Set(visibleRows.map((r) => r.fileId)).size,
    [visibleRows]
  );

  const syncTargetLocationFromHeader = (hdr: ExtractedHeader) => {
    let nextDist = saveDistrict;
    if (!userTouchedLocationRef.current.district && hdr.district) {
      const matchedDist = matchOfficialGeoName(hdr.district, ALL_DISTRICTS);
      if (matchedDist) {
        nextDist = matchedDist;
        setSaveDistrict(matchedDist);
      }
    }

    if (!userTouchedLocationRef.current.seat && nextDist) {
      const seatsInDist = BANGLADESH_DIRECTORY.seats.filter((s) => s.district === nextDist);
      const keepExisting = seatsInDist.find((s) => s.id === saveSeatId);
      if (!keepExisting && seatsInDist[0]) {
        setSaveSeatId(seatsInDist[0].id);
      }
    }

    let nextUpz = saveUpazila;
    if (!userTouchedLocationRef.current.upazila && nextDist && hdr.upazila) {
      const distUpzs = getRealUpazilasForDistrict(nextDist);
      const matchedUpz = matchOfficialGeoName(hdr.upazila, distUpzs) || hdr.upazila.trim();
      if (matchedUpz) {
        nextUpz = matchedUpz;
        setSaveUpazila(matchedUpz);
      }
    }

    if (!userTouchedLocationRef.current.union && nextDist && hdr.union) {
      const unions = getRealUnionsForUpazila(nextDist, nextUpz);
      const matchedUnion = matchOfficialGeoName(hdr.union, unions) || hdr.union.trim();
      if (matchedUnion) {
        setSaveUnion(matchedUnion);
        if (!userTouchedLocationRef.current.upazila && !nextUpz) {
          const inferredUpz = findParentUpazilaForUnion(nextDist, matchedUnion);
          if (inferredUpz) {
            nextUpz = inferredUpz;
            setSaveUpazila(inferredUpz);
          }
        }
      }
    }
  };

  const rebuildAllRows = (filesOrder?: QueuedFileItem[]) => {
    const order = filesOrder || queuedFiles;
    const all: ExtractedVoter[] = [];
    for (const f of order) {
      const list = rowsByFileRef.current.get(f.id) || [];
      all.push(...list);
    }
    setRows(all);
    return all.length;
  };

  const loadFilesIntoQueue = async (files: File[], append: boolean) => {
    if (files.length === 0) return;
    setErrorMsg('');
    setSavedSuccessMsg('');

    if (!append) {
      pdfDocsRef.current.clear();
      rowsByFileRef.current.clear();
      headersByFileRef.current.clear();
      votersByFilePageRef.current.clear();
      setRows([]);
      setDetectedHeader(EMPTY_HEADER);
      setSaveWard('');
      setDonePagesTotal(0);
      setPlannedPagesTotal(0);
      setInstantPagesCount(0);
      userTouchedLocationRef.current = {
        district: false,
        seat: false,
        upazila: false,
        union: false,
      };
    }

    const added: QueuedFileItem[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const lower = file.name.toLowerCase();
      const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
      const isImg = /^image\//.test(file.type) || /\.(png|jpe?g|webp)$/i.test(lower);
      if (!isPdf && !isImg) {
        errors.push(`${file.name}: সমর্থিত ফরম্যাট নয়`);
        continue;
      }

      const id = `f_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
      try {
        if (isPdf) {
          const buf = await file.arrayBuffer();
          const task = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
          const pdfDoc = await task.promise;
          pdfDocsRef.current.set(id, pdfDoc);
          added.push({
            id,
            kind: 'pdf',
            file,
            name: file.name,
            pageCount: pdfDoc.numPages,
            status: 'pending',
            donePages: 0,
            failedPages: [],
            voterCount: 0,
            detectedHeader: { ...EMPTY_HEADER },
          });
        } else {
          added.push({
            id,
            kind: 'image',
            file,
            name: file.name,
            pageCount: 1,
            status: 'pending',
            donePages: 0,
            failedPages: [],
            voterCount: 0,
            detectedHeader: { ...EMPTY_HEADER },
          });
        }
      } catch (err) {
        errors.push(
          `${file.name}: ${err instanceof Error ? err.message : 'খোলা যায়নি'}`
        );
      }
    }

    if (errors.length > 0) {
      setErrorMsg(errors.join(' | '));
    }

    if (added.length > 0) {
      setQueuedFiles((prev) => {
        const next = append ? [...prev, ...added] : added;
        if (next.length === 1 && next[0].kind === 'pdf') {
          setStartPage(1);
          setEndPage(next[0].pageCount);
        }
        return next;
      });
      const addedPages = added.reduce((s, x) => s + x.pageCount, 0);
      onToast(
        `${toBnDigits(added.length)}টি ফাইল লোড হয়েছে (মোট ${toBnDigits(addedPages)} পেজ)`
      );
    }
  };

  const handleFileInput = async (
    e: React.ChangeEvent<HTMLInputElement>,
    append: boolean
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    await loadFilesIntoQueue(files, append);
  };

  const handleRemoveQueuedFile = (id: string) => {
    if (processing) return;
    pdfDocsRef.current.delete(id);
    rowsByFileRef.current.delete(id);
    headersByFileRef.current.delete(id);
    votersByFilePageRef.current.delete(id);
    const next = queuedFiles.filter((f) => f.id !== id);
    setQueuedFiles(next);
    if (next.length === 1 && next[0].kind === 'pdf') {
      setStartPage(1);
      setEndPage(next[0].pageCount);
    }
    if (next.length === 0) {
      setDetectedHeader(EMPTY_HEADER);
    }
    rebuildAllRows(next);
    setSavedSuccessMsg('');
  };

  const handleClearQueue = () => {
    if (processing) return;
    pdfDocsRef.current.clear();
    rowsByFileRef.current.clear();
    headersByFileRef.current.clear();
    votersByFilePageRef.current.clear();
    setQueuedFiles([]);
    setRows([]);
    setDetectedHeader(EMPTY_HEADER);
    setSaveWard('');
    setErrorMsg('');
    setSavedSuccessMsg('');
    setDonePagesTotal(0);
    setPlannedPagesTotal(0);
    setInstantPagesCount(0);
  };

  const renderPageToCanvas = async (
    item: QueuedFileItem,
    pageNum: number,
    mode: 'fast' | 'accurate'
  ): Promise<HTMLCanvasElement> => {
    const targetWidth = mode === 'accurate' ? 1900 : 1350;
    if (item.kind === 'pdf') {
      const pdfDoc = pdfDocsRef.current.get(item.id);
      if (!pdfDoc) throw new Error(`PDF লোড পাওয়া যায়নি: ${item.name}`);
      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const targetScale = Math.min(2.4, Math.max(1.45, targetWidth / Math.max(baseViewport.width, 1)));
      const viewport = page.getViewport({ scale: targetScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      return canvas;
    }

    const objUrl = URL.createObjectURL(item.file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`ছবি খোলা যায়নি: ${item.name}`));
        el.src = objUrl;
      });
      const maxImgW = mode === 'accurate' ? 1900 : 1400;
      const scale =
        img.naturalWidth < 1100
          ? Math.min(2.0, 1350 / Math.max(1, img.naturalWidth))
          : img.naturalWidth > maxImgW
          ? maxImgW / img.naturalWidth
          : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  };

  const runConversionPlan = async (
    plan: Array<{ item: QueuedFileItem; pages: number[]; appendExisting: boolean }>
  ) => {
    if (plan.length === 0) return;
    stopFlagRef.current = false;
    setProcessing(true);
    setErrorMsg('');
    setSavedSuccessMsg('');
    setElapsedSec(0);
    setInstantPagesCount(0);
    setOcrBoxProgress(null);

    const grandTotalPages = plan.reduce((s, p) => s + p.pages.length, 0);
    setPlannedPagesTotal(grandTotalPages);
    setDonePagesTotal(0);

    const t0 = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.round((Date.now() - t0) / 100) / 10);
    }, 500);

    let grandDone = 0;
    let grandInstant = 0;
    let grandFailed = 0;
    const latestOrder = [...queuedFiles];

    const fallbackDefaults = {
      district: saveDistrict || defaultDistrict || '',
      upazila: saveUpazila || defaultUpazila || '',
      union: saveUnion || defaultUnion || '',
    };

    for (let fi = 0; fi < plan.length; fi++) {
      if (stopFlagRef.current) break;
      const { item, pages, appendExisting } = plan[fi];
      setCurrentFileIdx(fi + 1);
      setCurrentFileLabel(item.name);

      setQueuedFiles((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: 'processing', failedPages: [] } : q))
      );

      let pageHeaders = headersByFileRef.current.get(item.id);
      let pageVotersMap = votersByFilePageRef.current.get(item.id);
      if (!appendExisting || !pageHeaders || !pageVotersMap) {
        pageHeaders = new Map();
        pageVotersMap = new Map();
        headersByFileRef.current.set(item.id, pageHeaders);
        votersByFilePageRef.current.set(item.id, pageVotersMap);
      }

      const fileFailed: number[] = [];
      let fileDone = appendExisting ? pageVotersMap.size : 0;

      const applyFilePageData = (
        pageNum: number,
        hdr: Partial<ExtractedHeader>,
        pageVoters: Array<Record<string, unknown>>
      ) => {
        pageHeaders!.set(pageNum, hdr);
        const normalized: ExtractedVoter[] = pageVoters
          .filter((v) => String(v.name || '').trim().length > 0)
          .map((v, i) => ({
            fileId: item.id,
            fileName: item.name,
            serial: Number(v.serial) || i + 1,
            name: String(v.name || '').trim(),
            voterNo: toEnDigits(String(v.voterNo || '')).replace(/\D+/g, ''),
            father: String(v.father || '').trim(),
            spouse: String(v.spouse || '').trim(),
            mother: String(v.mother || '').trim(),
            profession: String(v.profession || '').trim(),
            dob: toEnDigits(String(v.dob || '')).replace(/[-.]/g, '/').trim(),
            address: String(v.address || '').trim(),
            cancelled: Boolean(v.cancelled),
            cancelReason: String(v.cancelReason || '').trim(),
            page: pageNum,
            gender: resolveVoterGender({
              gender: manualGender || (hdr.gender ? normalizeGender(hdr.gender) : 'Male'),
              name: String(v.name || ''),
              spouse: String(v.spouse || ''),
              profession: String(v.profession || ''),
            }),
            district: hdr.district || '',
            upazila: hdr.upazila || '',
            union: hdr.union || '',
            ward:
              normalizeWardNumber(hdr.ward || '') ||
              extractWardFromContext(String(v.address || '')) ||
              extractWardFromFilename(item.name),
            area: hdr.voterAreaName || hdr.union || '',
            postOffice: (hdr.postOffice || '').trim(),
            postcode: toEnDigits(hdr.postcode || '').replace(/\D+/g, ''),
          }));
        pageVotersMap!.set(pageNum, normalized);

        const { rows: fileRows, carry } = buildRowsFromFileMap(
          item.id,
          item.name,
          pageHeaders!,
          pageVotersMap!,
          manualGender,
          fallbackDefaults
        );
        rowsByFileRef.current.set(item.id, fileRows);
        rebuildAllRows(latestOrder);

        if (carry.district || carry.upazila || carry.union || carry.voterAreaName) {
          setDetectedHeader((prev) => mergeHeader(prev, carry));
          syncTargetLocationFromHeader(carry);
        }

        setQueuedFiles((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  voterCount: fileRows.length,
                  detectedHeader: carry,
                }
              : q
          )
        );
      };

      // Pass 1: Instant zero-cost Unicode text parse for clean PDF pages (100% offline)
      const ocrNeededPages: number[] = [];
      if (item.kind === 'pdf') {
        const pdfDoc = pdfDocsRef.current.get(item.id);
        for (const pageNum of pages) {
          if (stopFlagRef.current) break;
          if (pdfDoc) {
            try {
              const pdfPage = await pdfDoc.getPage(pageNum);
              const vp = pdfPage.getViewport({ scale: 1 });
              const textContent = await pdfPage.getTextContent();
              const fastRes = tryFastParseUnicodeEcPage(
                textContent.items as Array<{ str?: string; transform?: number[]; width?: number }>,
                vp.width
              );
              if (fastRes && fastRes.voters.length > 0) {
                applyFilePageData(
                  pageNum,
                  fastRes.header,
                  fastRes.voters as unknown as Array<Record<string, unknown>>
                );
                grandInstant++;
                fileDone++;
                grandDone++;
                setInstantPagesCount(grandInstant);
                setDonePagesTotal(grandDone);
                continue;
              }
            } catch {
              // Fall through to offline browser OCR
            }
          }
          ocrNeededPages.push(pageNum);
        }
      } else {
        ocrNeededPages.push(...pages);
      }

      // Pass 2: Pipelined 100% Offline Browser OCR (pre-render next page while workers crunch current page)
      if (ocrNeededPages.length > 0 && !stopFlagRef.current) {
        try {
          await ensureOfflineOcrReady();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'অফলাইন OCR ইঞ্জিন চালু করা যায়নি।';
          setErrorMsg(`${item.name}: ${msg}`);
          for (const p of ocrNeededPages) {
            fileFailed.push(p);
            grandDone++;
          }
          setDonePagesTotal(grandDone);
          ocrNeededPages.length = 0;
        }
      }

      let nextCanvasPromise: Promise<HTMLCanvasElement> | null =
        ocrNeededPages.length > 0 && !stopFlagRef.current
          ? renderPageToCanvas(item, ocrNeededPages[0], speedMode)
          : null;

      for (let oi = 0; oi < ocrNeededPages.length; oi++) {
        const pageNum = ocrNeededPages[oi];
        if (stopFlagRef.current) {
          if (nextCanvasPromise) {
            void nextCanvasPromise
              .then((c) => {
                c.width = 0;
                c.height = 0;
              })
              .catch(() => {});
          }
          break;
        }

        let canvas: HTMLCanvasElement | null = null;
        try {
          canvas = nextCanvasPromise
            ? await nextCanvasPromise
            : await renderPageToCanvas(item, pageNum, speedMode);

          // Pre-render the next page immediately in background while workers OCR current canvas
          nextCanvasPromise =
            oi + 1 < ocrNeededPages.length && !stopFlagRef.current
              ? renderPageToCanvas(item, ocrNeededPages[oi + 1], speedMode)
              : null;

          if (stopFlagRef.current) break;

          const ocrRes = await recognizeEcPageOffline(
            canvas,
            speedMode,
            () => stopFlagRef.current,
            (done, total) => setOcrBoxProgress({ done, total })
          );

          if (stopFlagRef.current) break;

          if (ocrRes.voters.length > 0) {
            applyFilePageData(
              pageNum,
              ocrRes.header,
              ocrRes.voters as unknown as Array<Record<string, unknown>>
            );
            fileDone++;
          } else {
            fileFailed.push(pageNum);
            setErrorMsg(
              `${item.name} · পেজ ${toBnDigits(pageNum)}: কোনো স্পষ্ট ভোটার কার্ড পাওয়া যায়নি। হাই-একুরেসি মোড চেষ্টা করুন।`
            );
          }
        } catch (err) {
          if (stopFlagRef.current) break;
          fileFailed.push(pageNum);
          const msg = err instanceof Error ? err.message : 'অফলাইন OCR ব্যর্থ হয়েছে।';
          setErrorMsg(`${item.name} · পেজ ${toBnDigits(pageNum)}: ${msg}`);
        } finally {
          if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
          setOcrBoxProgress(null);
        }
        grandDone++;
        setDonePagesTotal(grandDone);
      }

      const uniqueFailed = [...new Set(fileFailed)].sort((a, b) => a - b);
      grandFailed += uniqueFailed.length;
      const finalFileRows = rowsByFileRef.current.get(item.id) || [];

      setQueuedFiles((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: uniqueFailed.length === 0 ? 'done' : 'error',
                donePages: fileDone,
                failedPages: uniqueFailed,
                voterCount: finalFileRows.length,
              }
            : q
        )
      );
    }

    window.clearInterval(timer);

    const finalSec = Math.round((Date.now() - t0) / 100) / 10;
    const totalFound = rebuildAllRows(latestOrder);
    setElapsedSec(finalSec);
    setProcessing(false);
    setOcrBoxProgress(null);
    setCurrentFileLabel('');

    if (totalFound > 0 && grandFailed === 0) {
      onToast(
        `অফলাইনে ${toBnDigits(plan.length)}টি ফাইল থেকে ${toBnDigits(finalSec)} সেকেন্ডে মোট ${toBnDigits(totalFound)} জন ভোটার বের হয়েছে!`
      );
    } else if (totalFound > 0) {
      onToast(
        `${toBnDigits(totalFound)} জন ভোটার বের হয়েছে (${toBnDigits(grandFailed)} পেজ ব্যর্থ)`
      );
    }
  };

  const handleStart = () => {
    if (queuedFiles.length === 0) return;
    if (singlePdfMode) {
      const f = queuedFiles[0];
      const s = Math.max(1, Math.min(startPage, f.pageCount));
      const e = Math.max(s, Math.min(endPage, f.pageCount));
      const pages: number[] = [];
      for (let p = s; p <= e; p++) pages.push(p);
      void runConversionPlan([{ item: f, pages, appendExisting: false }]);
      return;
    }

    const plan = queuedFiles.map((item) => {
      const pages: number[] = [];
      for (let p = 1; p <= item.pageCount; p++) pages.push(p);
      return { item, pages, appendExisting: false };
    });
    void runConversionPlan(plan);
  };

  const handleRetryFailed = () => {
    const plan = queuedFiles
      .filter((f) => f.failedPages.length > 0)
      .map((item) => ({
        item,
        pages: [...item.failedPages],
        appendExisting: true,
      }));
    if (plan.length === 0) return;
    void runConversionPlan(plan);
  };

  const buildExportObjects = () =>
    visibleRows.map((r) => ({
      serial: r.serial,
      name: r.name,
      voterNo: r.voterNo,
      father: r.father,
      spouse: r.spouse,
      mother: r.mother,
      profession: r.profession,
      dob: r.dob,
      gender: manualGender || r.gender,
      address: r.address,
      status: r.cancelled ? r.cancelReason || 'কর্তন' : 'সক্রিয়',
      ward: saveWard || normalizeWardNumber(r.ward) || '1',
      area: r.area,
      union: saveUnion || r.union,
      upazila: saveUpazila || r.upazila,
      district: saveDistrict || r.district,
      postOffice: r.postOffice,
      postcode: r.postcode,
      sourceFile: r.fileName,
    }));

  const getExportBaseName = () => {
    if (queuedFiles.length === 1) {
      return queuedFiles[0].name.replace(/\.(pdf|png|jpe?g|webp)$/i, '') || 'voter_list';
    }
    return `voter_list_${queuedFiles.length}_files`;
  };

  const handleDownloadCsv = () => {
    const exportRows = buildExportObjects();
    if (exportRows.length === 0) return;
    const headers = Object.keys(exportRows[0]);
    const lines = [
      headers.join(','),
      ...exportRows.map((obj) =>
        headers.map((h) => escapeCsvCell(obj[h as keyof typeof obj])).join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${getExportBaseName()}_clean.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    onToast(`CSV ডাউনলোড হয়েছে (${toBnDigits(exportRows.length)} জন ভোটার)`);
  };

  const handleDownloadExcel = () => {
    const exportRows = buildExportObjects();
    if (exportRows.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Voters');
    XLSX.writeFile(wb, `${getExportBaseName()}_clean.xlsx`);
    onToast(`Excel ডাউনলোড হয়েছে (${toBnDigits(exportRows.length)} জন ভোটার)`);
  };

  const handleSaveDirectlyToApp = async () => {
    if (visibleRows.length === 0 || !effectiveSeat) return;
    setSavingToApp(true);
    setErrorMsg('');
    setSavedSuccessMsg('');

    try {
      const targetDistrict = effectiveSeat.district;
      const targetDivision = effectiveSeat.division;
      const distUpazilas = getRealUpazilasForDistrict(targetDistrict);

      // Group rows by source file so each uploaded PDF appears as its own manageable batch
      const grouped = new Map<string, { fileName: string; rows: ExtractedVoter[] }>();
      for (const r of visibleRows) {
        const entry = grouped.get(r.fileId) || { fileName: r.fileName, rows: [] };
        entry.rows.push(r);
        grouped.set(r.fileId, entry);
      }

      const geoEntries: GeoOverrideEntry[] = [];
      const geoSeen = new Set<string>();
      const pushGeo = (upazila: string, union: string, area: string, postcode: string) => {
        if (!targetDistrict || !upazila) return;
        const key = `${targetDistrict}|${upazila}|${union}|${area}`;
        if (geoSeen.has(key)) return;
        geoSeen.add(key);
        geoEntries.push({ district: targetDistrict, upazila, union, area, postcode });
      };

      let totalSaved = 0;
      let firstUpazila = saveUpazila;
      let firstUnion = saveUnion;
      const baseTs = Date.now();
      let batchIdx = 0;

      for (const [, group] of grouped.entries()) {
        const batchId = `pdf_${baseTs}_${batchIdx++}`;
        const records: VoterRecord[] = group.rows.map((r, i) => {
          // If user chose an explicit upazila/union, apply it directly; otherwise snap PDF header cleanly
          const inferredUpzFromUnion =
            saveUnion && !saveUpazila
              ? findParentUpazilaForUnion(targetDistrict, saveUnion)
              : r.union && !r.upazila
              ? findParentUpazilaForUnion(targetDistrict, r.union)
              : '';
          const matchedRowUpz =
            saveUpazila ||
            inferredUpzFromUnion ||
            matchOfficialGeoName(r.upazila, distUpazilas) ||
            r.upazila ||
            defaultUpazila ||
            `${targetDistrict} সদর`;

          const unionsForUpz = getRealUnionsForUpazila(targetDistrict, matchedRowUpz);
          const matchedRowUnion =
            saveUnion ||
            matchOfficialGeoName(r.union, unionsForUpz) ||
            r.union ||
            defaultUnion ||
            `${matchedRowUpz} সদর`;

          const areaVal = r.area || matchedRowUnion || targetDistrict;
          const wardVal = saveWard || normalizeWardNumber(r.ward) || '1';
          const postcodeVal = r.postcode || '';

          if (!firstUpazila) firstUpazila = matchedRowUpz;
          if (!firstUnion) firstUnion = matchedRowUnion;

          // Register custom/extra area, union, or upazila into geoOverrides so dropdowns stay in sync
          pushGeo(matchedRowUpz, matchedRowUnion, areaVal, postcodeVal);

          return {
            id: `${batchId}_${i}`,
            seatId: effectiveSeat.id,
            serial: r.serial || i + 1,
            voterNo: r.voterNo || `PDF${r.serial || i + 1}`,
            name: r.name,
            father: r.father || '—',
            mother: r.mother || '—',
            spouse: r.spouse || undefined,
            dob: r.dob || '01/01/1990',
            gender: resolveVoterGender({
              gender: manualGender || r.gender,
              name: r.name,
              spouse: r.spouse,
              profession: r.profession,
            }),
            profession: r.profession || '—',
            address:
              r.address ||
              `${areaVal}, ওয়ার্ড ${wardVal}, ${matchedRowUnion}, ${matchedRowUpz}, ${targetDistrict}`,
            area: areaVal,
            ward: wardVal,
            union: matchedRowUnion,
            upazila: matchedRowUpz,
            district: targetDistrict,
            division: targetDivision,
            pollingCenter: `${areaVal} সরকারি প্রাথমিক বিদ্যালয়`,
            postOffice: r.postOffice || undefined,
            postcode: postcodeVal,
            booth: '',
            isCustom: true,
          };
        });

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

        const meta: UploadBatchMeta = {
          id: batchId,
          fileName: group.fileName || 'pdf_converted_voters.pdf',
          uploadedAt: baseTs + batchIdx,
          recordCount: records.length,
          seatId: effectiveSeat.id,
          seatLabel: effectiveSeat.label,
          district: targetDistrict,
          upazila: saveUpazila || (uniqueUpzs.length === 1 ? uniqueUpzs[0] : 'একাধিক'),
          union: saveUnion || (uniqueUnions.length === 1 ? uniqueUnions[0] : 'একাধিক'),
          wardSummary: wardSummary || undefined,
        };

        await saveVoterBatch(meta, records);
        if (canWriteCloudAsAdmin()) {
          await uploadVoterBatchToCloud(meta, records);
        }
        totalSaved += records.length;
      }

      if (geoEntries.length > 0) {
        await saveGeoOverrides(geoEntries);
        if (canWriteCloudAsAdmin()) {
          await uploadGeoOverridesToCloud(geoEntries);
        }
      }

      const targetSummary = [
        effectiveSeat.label,
        saveUpazila || firstUpazila || 'অটো উপজেলা',
        saveUnion || firstUnion || 'অটো ইউনিয়ন',
      ].join(' → ');

      setSavedSuccessMsg(
        `${toBnDigits(grouped.size)}টি ফাইল (${toBnDigits(totalSaved)} জন) সেভ হয়েছে: ${targetSummary}`
      );

      onSavedToApp({
        division: targetDivision,
        district: targetDistrict,
        seatId: effectiveSeat.id,
        upazila: saveUpazila || firstUpazila || '',
        union: saveUnion || firstUnion || '',
      });
      onToast(
        `${effectiveSeat.label} (${saveUpazila || firstUpazila || 'অটো'} / ${saveUnion || firstUnion || 'অটো'})-এ ${toBnDigits(totalSaved)} জন ভোটার যুক্ত হয়েছে!`
      );
    } catch {
      setErrorMsg('অ্যাপে সেভ করা যায়নি।');
    } finally {
      setSavingToApp(false);
    }
  };

  const progressPct =
    plannedPagesTotal > 0 && processing
      ? Math.min(100, Math.round((donePagesTotal / plannedPagesTotal) * 100))
      : 0;

  return (
    <div className="space-y-3.5">
      {/* Intro & Offline Status Banner */}
      <div className="rounded-xl bg-[#f0fdf7] border border-[#bbf7d0] px-3.5 py-2.5 text-[12px] font-semibold text-[#065f46] space-y-1.5 leading-relaxed">
        <div>
          <strong>১০০% অফলাইন একাধিক PDF → CSV কনভার্টার:</strong> ইন্টারনেট বা MB ছাড়াই সরাসরি আপনার ডিভাইসে ভোটার তালিকার PDF ও ছবি কনভার্ট করুন। কনভার্ট শেষে <b>বাংলা CSV/Excel</b> ডাউনলোড করুন অথবা <b>আসন → উপজেলা → ইউনিয়ন</b> নির্বাচন করে সরাসরি অ্যাপে সেভ করুন।
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#bbf7d0]/70 text-[11px] font-extrabold">
          <span className="inline-flex items-center gap-1.5 text-[#047857]">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            {ocrStatus.phase === 'ready'
              ? 'অফলাইন বাংলা OCR প্রস্তুত — ইন্টারনেট / MB ছাড়াই চলবে'
              : ocrStatus.phase === 'error'
              ? `OCR লোড ত্রুটি: ${ocrStatus.message}`
              : `${ocrStatus.message} (${toBnDigits(ocrStatus.progress)}%)`}
          </span>
          {ocrStatus.phase === 'loading' && (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#059669]" />
          )}
          {ocrStatus.phase === 'ready' && (
            <span className="inline-flex items-center gap-1 text-[#059669]">
              <CheckCircle2 className="w-3.5 h-3.5" /> অফলাইন সিস্টেম সক্রিয়
            </span>
          )}
        </div>
      </div>

      {/* Multi-File Picker */}
      <div className="rounded-2xl border-2 border-dashed border-[#9fd4c1] bg-[#f7fbf9] p-4 text-center space-y-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
          multiple
          onChange={(e) => void handleFileInput(e, false)}
          className="hidden"
        />
        <input
          ref={addMoreInputRef}
          type="file"
          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
          multiple
          onChange={(e) => void handleFileInput(e, true)}
          className="hidden"
        />
        <div className="w-11 h-11 rounded-2xl bg-[#e6f5ef] text-[#0e7a5f] flex items-center justify-center mx-auto">
          <FileText className="w-6 h-6" />
        </div>
        <div>
          <p className="text-[13px] font-extrabold text-[#0b4a56]">
            {queuedFiles.length === 0
              ? 'একাধিক ভোটার তালিকার PDF বা ছবি নির্বাচন করুন'
              : queuedFiles.length === 1
              ? queuedFiles[0].name
              : `মোট ${toBnDigits(queuedFiles.length)}টি ফাইল নির্বাচিত`}
          </p>
          <p className="text-[11.5px] text-[#52796f] mt-0.5 tabular-nums">
            {queuedFiles.length > 0
              ? `মোট ${toBnDigits(totalQueuedPages)} পেজ প্রস্তুত · ${toBnDigits(queuedFiles.length)}টি ফাইল`
              : 'একসাথে একাধিক .pdf, .jpg, .png বা .webp ফাইল আপলোড করা যাবে'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0e7a5f] hover:bg-[#0b5563] text-white text-xs font-extrabold disabled:opacity-60 shadow-xs"
          >
            <Upload className="w-4 h-4" />
            {queuedFiles.length > 0 ? 'নতুন করে ফাইল বাছুন' : 'এক বা একাধিক PDF নির্বাচন করুন'}
          </button>
          {queuedFiles.length > 0 && (
            <button
              type="button"
              disabled={processing}
              onClick={() => addMoreInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#9fd4c1] text-[#0e7a5f] hover:bg-[#ecfdf5] text-xs font-extrabold disabled:opacity-60"
            >
              <FilePlus2 className="w-4 h-4" />
              আরও ফাইল যোগ করুন
            </button>
          )}
        </div>
      </div>

      {/* Multi-File Queue List */}
      {queuedFiles.length > 0 && (
        <div className="rounded-2xl border border-[#dce8e3] bg-white p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#0b4a56] tabular-nums">
              ফাইল কিউ ({toBnDigits(queuedFiles.length)}টি · মোট {toBnDigits(totalQueuedPages)} পেজ)
            </span>
            {!processing && (
              <button
                type="button"
                onClick={handleClearQueue}
                className="text-[11px] font-bold text-[#b91c1c] hover:underline"
              >
                সব সরান
              </button>
            )}
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {queuedFiles.map((f, idx) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-2.5 py-1.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-bold text-[#0f172a] truncate">
                    {toBnDigits(idx + 1)}. {f.name}
                  </div>
                  <div className="text-[10.5px] font-semibold text-[#64748b] tabular-nums flex flex-wrap items-center gap-x-2">
                    <span>{toBnDigits(f.pageCount)} পেজ</span>
                    {f.voterCount > 0 && (
                      <span className="text-[#059669] font-extrabold">
                        {toBnDigits(f.voterCount)} জন
                      </span>
                    )}
                    {f.failedPages.length > 0 && (
                      <span className="text-[#b91c1c] font-bold">
                        {toBnDigits(f.failedPages.length)} পেজ ব্যর্থ
                      </span>
                    )}
                    {f.status === 'processing' && (
                      <span className="text-[#1d4ed8] font-bold inline-flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" /> চলছে...
                      </span>
                    )}
                    {f.status === 'done' && (
                      <span className="text-[#059669] font-bold inline-flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> সম্পন্ন
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => handleRemoveQueuedFile(f.id)}
                  aria-label="ফাইল সরান"
                  className="p-1.5 rounded-lg text-[#b91c1c] hover:bg-[#fee2e2] disabled:opacity-40 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Range & Controls */}
      {queuedFiles.length > 0 && (
        <div className="rounded-2xl border border-[#dce8e3] bg-white p-3.5 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
            {singlePdfMode ? (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    শুরু পেজ
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={queuedFiles[0].pageCount}
                    value={startPage}
                    disabled={processing}
                    onChange={(e) => setStartPage(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] text-xs font-extrabold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    শেষ পেজ (মোট {toBnDigits(queuedFiles[0].pageCount)})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={queuedFiles[0].pageCount}
                    value={endPage}
                    disabled={processing}
                    onChange={(e) =>
                      setEndPage(
                        Math.max(1, Math.min(queuedFiles[0].pageCount, Number(e.target.value) || 1))
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] text-xs font-extrabold tabular-nums"
                  />
                </div>
              </>
            ) : (
              <div className="col-span-2 rounded-xl bg-[#f1f6f5] px-3 py-2 text-[11.5px] font-bold text-[#0b4a56] tabular-nums">
                সবগুলো ফাইল ({toBnDigits(queuedFiles.length)}টি · মোট {toBnDigits(totalQueuedPages)} পেজ) কনভার্ট হবে
              </div>
            )}
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                লিঙ্গ (ফাঁকা = অটো ডিটেক্ট)
              </label>
              <select
                value={manualGender}
                disabled={processing}
                onChange={(e) => setManualGender(e.target.value as '' | VoterGender)}
                className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
              >
                <option value="">অটো (প্রতিটি ফাইলের হেডার থেকে)</option>
                <option value="Male">পুরুষ</option>
                <option value="Female">মহিলা</option>
                <option value="Hijra">হিজড়া</option>
              </select>
            </div>
          </div>

          {/* Speed Mode Selector */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[#f1f6f5] p-1 rounded-xl">
            <button
              type="button"
              disabled={processing}
              onClick={() => setSpeedMode('fast')}
              className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-[11.5px] font-extrabold transition-all whitespace-nowrap ${
                speedMode === 'fast'
                  ? 'bg-[#0e7a5f] text-white shadow-xs'
                  : 'text-[#334e68] hover:bg-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              দ্রুত অফলাইন (কলাম স্ক্যান)
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => setSpeedMode('accurate')}
              className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-[11.5px] font-extrabold transition-all whitespace-nowrap ${
                speedMode === 'accurate'
                  ? 'bg-[#083f4a] text-white shadow-xs'
                  : 'text-[#334e68] hover:bg-white'
              }`}
            >
              হাই-একুরেসি (প্রতি কার্ড স্ক্যান)
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={skipCancelled}
                onChange={(e) => setSkipCancelled(e.target.checked)}
                className="w-4 h-4 accent-[#0e7a5f]"
              />
              কর্তন / মৃত ভোটার বাদ দিন
            </label>

            <div className="flex items-center gap-2">
              {processing ? (
                <button
                  type="button"
                  onClick={() => {
                    stopFlagRef.current = true;
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-extrabold"
                >
                  <Square className="w-3.5 h-3.5 fill-current" /> থামান
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStart}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0e7a5f] hover:bg-[#0b5563] text-white text-xs font-extrabold shadow-xs"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  অফলাইন কনভার্ট শুরু করুন (
                  {singlePdfMode
                    ? `${toBnDigits(Math.max(1, endPage - startPage + 1))} পেজ`
                    : `${toBnDigits(queuedFiles.length)}টি ফাইল · ${toBnDigits(totalQueuedPages)} পেজ`}
                  )
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          {processing && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11.5px] font-bold text-[#0b4a56]">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0e7a5f] shrink-0" />
                  {queuedFiles.length > 1 && (
                    <span className="shrink-0">
                      ফাইল {toBnDigits(currentFileIdx)}/{toBnDigits(queuedFiles.length)} ·
                    </span>
                  )}
                  <span className="shrink-0">
                    {toBnDigits(donePagesTotal)}/{toBnDigits(plannedPagesTotal)} পেজ
                  </span>
                  {instantPagesCount > 0 ? ` (${toBnDigits(instantPagesCount)} ইনস্ট্যান্ট)` : ''}
                  {ocrBoxProgress
                    ? ` · অংশ ${toBnDigits(ocrBoxProgress.done)}/${toBnDigits(ocrBoxProgress.total)}`
                    : ''}
                </span>
                <span className="tabular-nums shrink-0">
                  {toBnDigits(rows.length)} জন · {toBnDigits(elapsedSec)} সে.
                </span>
              </div>
              {currentFileLabel && (
                <div className="text-[11px] font-semibold text-[#52796f] truncate">
                  অফলাইন প্রসেসিং চলছে: {currentFileLabel}
                </div>
              )}
              <div className="w-full h-2 rounded-full bg-[#e2ece7] overflow-hidden">
                <div
                  className="h-full bg-[#0e7a5f] transition-all duration-300"
                  style={{ width: `${Math.max(6, progressPct)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Error / Retry */}
      {errorMsg && (
        <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#b91c1c]">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="break-words">{errorMsg}</span>
          </span>
          {totalFailedPages > 0 && !processing && (
            <button
              type="button"
              onClick={handleRetryFailed}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#b91c1c] text-white text-[11px] font-extrabold shrink-0"
            >
              <RefreshCw className="w-3 h-3" /> ব্যর্থ পেজ আবার চেষ্টা ({toBnDigits(totalFailedPages)})
            </button>
          )}
        </div>
      )}

      {/* Auto-detected Header Summary */}
      {(detectedHeader.district ||
        detectedHeader.upazila ||
        detectedHeader.union ||
        detectedHeader.voterAreaName) && (
        <div className="rounded-xl bg-[#eff6ff] border border-[#bfdbfe] px-3.5 py-2 text-[11.5px] font-bold text-[#1e3a8a] flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {detectedHeader.district && <span>জেলা: {detectedHeader.district}</span>}
          {detectedHeader.upazila && <span>উপজেলা: {detectedHeader.upazila}</span>}
          {detectedHeader.union && <span>ইউনিয়ন: {detectedHeader.union}</span>}
          {detectedHeader.ward && <span>ওয়ার্ড: {toBnDigits(detectedHeader.ward)}</span>}
          {detectedHeader.voterAreaName && <span>এলাকা: {detectedHeader.voterAreaName}</span>}
          {detectedHeader.postcode && <span>কোড: {toBnDigits(detectedHeader.postcode)}</span>}
        </div>
      )}

      {/* Extracted Results Actions, Save-to-App Cascading Location Picker & Preview */}
      {rows.length > 0 && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-[#cde3da] bg-[#f7fbf9] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#0b4a56] tabular-nums">
                পাওয়া গেছে: {toBnDigits(visibleRows.length)} জন ভোটার
                {uniqueConvertedFileCount > 1
                  ? ` (${toBnDigits(uniqueConvertedFileCount)}টি ফাইল)`
                  : ''}
                {cancelledCount > 0 && (
                  <span className="ml-1.5 text-[#b45309]">
                    ({toBnDigits(cancelledCount)} জন কর্তন/মৃত)
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={visibleRows.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0e7a5f] hover:bg-[#0b5563] text-white text-xs font-extrabold disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV ডাউনলোড
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExcel}
                  disabled={visibleRows.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#cbd5e1] text-[#065f46] text-xs font-extrabold hover:bg-[#ecfdf5] disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#059669]" />
                  Excel (.xlsx)
                </button>
              </div>
            </div>

            {/* Direct Save to App: Seat (আসন) + Upazila (উপজেলা) + Union (ইউনিয়ন) */}
            <div className="rounded-xl border border-[#bfdbfe] bg-[#f0f7ff] p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#1e3a8a]">
                <MapPin className="w-3.5 h-3.5 text-[#2563eb]" />
                সরাসরি অ্যাপে সেভ করুন (আসন → উপজেলা → ইউনিয়ন নির্বাচন করুন)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] font-bold text-[#334e68] mb-0.5">
                    জেলা
                  </label>
                  <select
                    value={saveDistrict}
                    onChange={(e) => {
                      const nextDist = e.target.value;
                      userTouchedLocationRef.current.district = true;
                      userTouchedLocationRef.current.seat = false;
                      userTouchedLocationRef.current.upazila = false;
                      userTouchedLocationRef.current.union = false;
                      setSaveDistrict(nextDist);
                      const seatsInDist = BANGLADESH_DIRECTORY.seats.filter(
                        (s) => s.district === nextDist
                      );
                      setSaveSeatId(seatsInDist[0]?.id || '');
                      setSaveUpazila('');
                      setSaveUnion('');
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                  >
                    <option value="">জেলা নির্বাচন করুন</option>
                    {ALL_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-[#334e68] mb-0.5">
                    আসন
                  </label>
                  <select
                    value={effectiveSeat?.id || ''}
                    onChange={(e) => {
                      userTouchedLocationRef.current.seat = true;
                      setSaveSeatId(e.target.value);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                  >
                    {districtSeats.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} ({s.district})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-bold text-[#334e68] mb-0.5">
                      উপজেলা
                    </label>
                    <select
                      value={saveUpazila}
                      disabled={!saveDistrict}
                      onChange={(e) => {
                        userTouchedLocationRef.current.upazila = true;
                        userTouchedLocationRef.current.union = false;
                        setSaveUpazila(e.target.value);
                        setSaveUnion('');
                      }}
                      className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold disabled:bg-[#f1f5f9]"
                    >
                      <option value="">PDF থেকে অটো উপজেলা</option>
                      {upazilaOptions.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-bold text-[#334e68] mb-0.5">
                      ইউনিয়ন
                    </label>
                    <select
                      value={saveUnion}
                      disabled={!saveDistrict}
                      onChange={(e) => {
                        const nextUnion = e.target.value;
                        userTouchedLocationRef.current.union = true;
                        setSaveUnion(nextUnion);
                        if (nextUnion && !saveUpazila && saveDistrict) {
                          const parentUpz = findParentUpazilaForUnion(saveDistrict, nextUnion);
                          if (parentUpz) {
                            userTouchedLocationRef.current.upazila = true;
                            setSaveUpazila(parentUpz);
                          }
                        }
                      }}
                      className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold disabled:bg-[#f1f5f9]"
                    >
                      <option value="">PDF থেকে অটো ইউনিয়ন</option>
                      {unionOptions.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-bold text-[#334e68] mb-0.5">
                      ওয়ার্ড (ঐচ্ছিক)
                    </label>
                    <select
                      value={saveWard}
                      onChange={(e) => setSaveWard(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-[#cbd5e1] bg-white text-xs font-bold"
                    >
                      <option value="">অটো (প্রতিটি ফাইল থেকে)</option>
                      {Array.from({ length: 30 }, (_, i) => String(i + 1)).map((w) => (
                        <option key={w} value={w}>
                          ওয়ার্ড {toBnDigits(w)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] font-semibold text-[#1e40af]">
                  সেভ হবে: <b>{effectiveSeat?.label}</b> →{' '}
                  <b>{saveUpazila || 'অটো উপজেলা'}</b> → <b>{saveUnion || 'অটো ইউনিয়ন'}</b> →{' '}
                  <b>{saveWard ? `ওয়ার্ড ${toBnDigits(saveWard)}` : 'অটো ওয়ার্ড'}</b>
                </span>
                <button
                  type="button"
                  onClick={() => void handleSaveDirectlyToApp()}
                  disabled={visibleRows.length === 0 || processing || savingToApp}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-extrabold disabled:opacity-50 whitespace-nowrap shadow-xs"
                >
                  {savingToApp ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Database className="w-3.5 h-3.5" />
                  )}
                  সরাসরি অ্যাপে সেভ করুন ({toBnDigits(uniqueConvertedFileCount)} ফাইল ·{' '}
                  {toBnDigits(visibleRows.length)} জন)
                </button>
              </div>

              {savedSuccessMsg && (
                <div className="rounded-lg bg-[#ecfdf5] border border-[#bbf7d0] px-2.5 py-1.5 text-[11.5px] font-extrabold text-[#065f46] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{savedSuccessMsg}</span>
                </div>
              )}
            </div>
          </div>

          {/* Clean Preview Table */}
          <div className="rounded-xl border border-[#dce8e3] overflow-x-auto max-h-60 overflow-y-auto bg-white">
            <table className="w-full text-left border-collapse text-[11.5px]">
              <thead className="sticky top-0 bg-[#f1f6f5] text-[#0b4a56] font-extrabold border-b border-[#dce8e3]">
                <tr>
                  <th className="px-2.5 py-2 whitespace-nowrap">#</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">ওয়ার্ড</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">নাম</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">ভোটার নং</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">পিতা / স্বামী</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">মাতা</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">পেশা</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">জন্ম তারিখ</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">ঠিকানা</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef3f1]">
                {visibleRows.slice(0, 60).map((r, idx) => (
                  <tr key={`${r.fileId}_${r.page}_${r.serial}_${idx}`} className={r.cancelled ? 'bg-[#fff7ed]' : ''}>
                    <td className="px-2.5 py-1.5 font-mono font-bold tabular-nums">{toBnDigits(r.serial)}</td>
                    <td className="px-2.5 py-1.5 font-mono font-bold tabular-nums text-[#0e7a5f] whitespace-nowrap">
                      {toBnDigits(saveWard || r.ward)}
                    </td>
                    <td className="px-2.5 py-1.5 font-bold text-[#0f172a] whitespace-nowrap">{r.name}</td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums whitespace-nowrap">{r.voterNo}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">{r.father || r.spouse}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">{r.mother}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">{r.profession}</td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums whitespace-nowrap">{r.dob}</td>
                    <td className="px-2.5 py-1.5 max-w-[180px] truncate" title={r.address}>{r.address}</td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap font-bold">
                      {r.cancelled ? (
                        <span className="text-[#c2410c]">{r.cancelReason || 'কর্তন'}</span>
                      ) : (
                        <span className="text-[#059669]">সক্রিয়</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleRows.length > 60 && (
              <div className="py-2 text-center text-[11px] font-bold text-[#64748b] bg-[#f8fafc] border-t border-[#e2e8f0]">
                আরও {toBnDigits(visibleRows.length - 60)} জন ভোটার ডাউনলোড বা সেভ ফাইলে অন্তর্ভুক্ত থাকবে।
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
