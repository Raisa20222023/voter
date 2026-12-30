import { createWorker, PSM, type Worker } from 'tesseract.js';
import { toEnDigits } from './bengali';
import {
  correctHeaderWithBdGeo,
  emptyHeader,
  extractWardFromHeaderText,
  normalizeHeaderKeywords,
  sanitizeVoterRecord,
  type ParsedHeader,
  type ParsedVoter,
} from './ecPostProcessor';

export interface OfflineOcrPageResult {
  header: ParsedHeader;
  voters: ParsedVoter[];
}

export interface OfflineOcrStatus {
  phase: 'idle' | 'loading' | 'ready' | 'error';
  message: string;
  progress: number; // 0..100
}

const LOCAL_WORKER_OPTIONS = {
  workerPath: '/ocr/worker.min.js',
  corePath: '/ocr/core',
  langPath: '/ocr/lang',
  workerBlobURL: false,
  gzip: true,
  cacheMethod: 'write',
} as const;

let workerPoolPromise: Promise<Worker[]> | null = null;
let cachedWorkers: Worker[] = [];
let currentStatus: OfflineOcrStatus = {
  phase: 'idle',
  message: 'অফলাইন OCR ইঞ্জিন প্রস্তুত নয়',
  progress: 0,
};

const statusListeners = new Set<(st: OfflineOcrStatus) => void>();

function emitStatus(next: OfflineOcrStatus) {
  currentStatus = next;
  for (const cb of statusListeners) {
    try {
      cb(next);
    } catch {
      // ignore listener errors
    }
  }
}

export function getOfflineOcrStatus(): OfflineOcrStatus {
  return currentStatus;
}

export function subscribeOfflineOcrStatus(cb: (st: OfflineOcrStatus) => void): () => void {
  statusListeners.add(cb);
  cb(currentStatus);
  return () => {
    statusListeners.delete(cb);
  };
}

async function preCacheLocalOcrAssets() {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open('sm-ocr-offline-v1');
    const urls = [
      '/ocr/worker.min.js',
      '/ocr/lang/ben.traineddata.gz',
      '/ocr/core/tesseract-core-simd-lstm.wasm.js',
      '/ocr/core/tesseract-core-lstm.wasm.js',
    ];
    await Promise.all(
      urls.map(async (u) => {
        const hit = await cache.match(u);
        if (!hit) {
          const res = await fetch(u);
          if (res.ok) await cache.put(u, res);
        }
      })
    );
  } catch {
    // Cache Storage is best-effort only
  }
}

async function createConfiguredWorker(trackProgress: boolean): Promise<Worker> {
  const worker = await createWorker('ben', 1, {
    ...LOCAL_WORKER_OPTIONS,
    logger: trackProgress
      ? (m) => {
          if (typeof m.progress === 'number') {
            const pct = Math.min(98, Math.max(5, Math.round(m.progress * 100)));
            emitStatus({
              phase: 'loading',
              message: 'অফলাইন বাংলা OCR ইঞ্জিন লোড হচ্ছে...',
              progress: pct,
            });
          }
        }
      : () => {},
  });

  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    tessedit_do_invert: '0',
    preserve_interword_spaces: '1',
  });
  return worker;
}

export async function ensureOfflineOcrReady(): Promise<Worker[]> {
  if (cachedWorkers.length > 0) return cachedWorkers;
  if (workerPoolPromise) return workerPoolPromise;

  emitStatus({
    phase: 'loading',
    message: 'অফলাইন বাংলা OCR ইঞ্জিন লোড হচ্ছে...',
    progress: 10,
  });

  workerPoolPromise = (async () => {
    void preCacheLocalOcrAssets();
    // Initialize first worker first so ben.traineddata writes to IndexedDB cache cleanly
    const w1 = await createConfiguredWorker(true);
    const pool: Worker[] = [w1];

    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    const targetPoolSize = cores >= 6 ? 4 : cores >= 4 ? 3 : 2;

    if (targetPoolSize > 1) {
      const extraWorkers = await Promise.allSettled(
        Array.from({ length: targetPoolSize - 1 }, () => createConfiguredWorker(false))
      );
      for (const res of extraWorkers) {
        if (res.status === 'fulfilled') pool.push(res.value);
      }
    }

    cachedWorkers = pool;
    emitStatus({
      phase: 'ready',
      message: `অফলাইন OCR প্রস্তুত (${pool.length}x দ্রুত মোড)`,
      progress: 100,
    });
    return pool;
  })().catch((err) => {
    workerPoolPromise = null;
    const msg = err instanceof Error ? err.message : 'অফলাইন OCR লোড করা যায়নি।';
    emitStatus({
      phase: 'error',
      message: msg,
      progress: 0,
    });
    throw err;
  });

  return workerPoolPromise;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function clusterPositions(indices: number[], maxGap: number): number[] {
  if (indices.length === 0) return [];
  const centers: number[] = [];
  let start = indices[0];
  let prev = indices[0];
  for (let i = 1; i < indices.length; i++) {
    if (indices[i] - prev <= maxGap) {
      prev = indices[i];
    } else {
      centers.push(Math.round((start + prev) / 2));
      start = indices[i];
      prev = indices[i];
    }
  }
  centers.push(Math.round((start + prev) / 2));
  return centers;
}

function isRectEmpty(
  data: Uint8ClampedArray,
  imgW: number,
  rect: Rect
): boolean {
  const stepX = Math.max(1, Math.floor(rect.w / 140));
  const stepY = Math.max(1, Math.floor(rect.h / 140));
  let total = 0;
  let dark = 0;
  const xEnd = Math.min(imgW, Math.round(rect.x + rect.w));
  const yEnd = Math.round(rect.y + rect.h);
  for (let y = Math.max(0, Math.round(rect.y)); y < yEnd; y += stepY) {
    for (let x = Math.max(0, Math.round(rect.x)); x < xEnd; x += stepX) {
      const idx = (y * imgW + x) * 4;
      const lum = data[idx] + data[idx + 1] + data[idx + 2];
      total++;
      if (lum < 560) dark++;
    }
  }
  if (total === 0) return true;
  return dark / total < 0.0035;
}

interface SegmentedPageRegions {
  headerRect: Rect;
  cardRects: Rect[];
}

function segmentEcPageCanvas(
  canvas: HTMLCanvasElement,
  speedMode: 'fast' | 'accurate'
): SegmentedPageRegions {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    const colW = Math.floor(W / 3);
    const headerH = Math.floor(H * 0.17);
    return {
      headerRect: { x: 0, y: 0, w: W, h: headerH },
      cardRects: [0, 1, 2].map((c) => ({
        x: c * colW,
        y: headerH,
        w: colW,
        h: H - headerH,
      })),
    };
  }

  const imgData = ctx.getImageData(0, 0, W, H).data;

  // 1. Find bounding box of dark ink/borders
  let contentTop = H;
  let contentBottom = 0;
  let contentLeft = W;
  let contentRight = 0;
  const rowDarkAll = new Uint32Array(H);

  for (let y = 0; y < H; y += 2) {
    let rowCount = 0;
    for (let x = 0; x < W; x += 4) {
      const idx = (y * W + x) * 4;
      if (imgData[idx] < 150 && imgData[idx + 1] < 150 && imgData[idx + 2] < 150) {
        rowCount++;
        if (y < contentTop) contentTop = y;
        if (y > contentBottom) contentBottom = y;
        if (x < contentLeft) contentLeft = x;
        if (x > contentRight) contentRight = x;
      }
    }
    const scaled = rowCount * 4;
    rowDarkAll[y] = scaled;
    if (y + 1 < H) rowDarkAll[y + 1] = scaled;
  }

  if (contentBottom <= contentTop + 50 || contentRight <= contentLeft + 50) {
    contentTop = 0;
    contentBottom = H;
    contentLeft = 0;
    contentRight = W;
  }

  const cW = contentRight - contentLeft;
  const cH = contentBottom - contentTop;

  // 2. Detect crisp horizontal table borders (>= 52% of content width)
  const hLineCandidates: number[] = [];
  for (let y = contentTop; y <= contentBottom; y++) {
    if (rowDarkAll[y] >= cW * 0.52) {
      hLineCandidates.push(y);
    }
  }
  const hLines = clusterPositions(hLineCandidates, 5);

  // 3. Detect crisp vertical column borders inside lower 80% of content
  const vStart = Math.round(contentTop + cH * 0.14);
  const vSpan = Math.max(1, contentBottom - vStart);
  const colDark = new Uint32Array(W);
  for (let x = contentLeft; x <= contentRight; x += 2) {
    let cnt = 0;
    for (let y = vStart; y <= contentBottom; y += 4) {
      const idx = (y * W + x) * 4;
      if (imgData[idx] < 140 && imgData[idx + 1] < 140 && imgData[idx + 2] < 140) {
        cnt++;
      }
    }
    const scaled = cnt * 4;
    colDark[x] = scaled;
    if (x + 1 < W) colDark[x + 1] = scaled;
  }

  const vLineCandidates: number[] = [];
  for (let x = contentLeft; x <= contentRight; x++) {
    if (colDark[x] >= vSpan * 0.42) {
      vLineCandidates.push(x);
    }
  }
  const vLines = clusterPositions(vLineCandidates, 6);

  // Pick 3 columns using detected vertical dividers if there are 2 interior dividers near ~33% & ~67%
  let colBounds: Array<[number, number]> = [];
  const leftEdge = vLines.length >= 2 && vLines[0] < contentLeft + cW * 0.1 ? vLines[0] : contentLeft;
  const rightEdge =
    vLines.length >= 2 && vLines[vLines.length - 1] > contentRight - cW * 0.1
      ? vLines[vLines.length - 1]
      : contentRight;
  const gridW = rightEdge - leftEdge;

  const innerDiv1 = vLines.find(
    (x) => x > leftEdge + gridW * 0.24 && x < leftEdge + gridW * 0.42
  );
  const innerDiv2 = vLines.find(
    (x) => x > leftEdge + gridW * 0.58 && x < leftEdge + gridW * 0.76
  );

  if (innerDiv1 && innerDiv2 && innerDiv2 > innerDiv1 + gridW * 0.2) {
    colBounds = [
      [leftEdge + 4, innerDiv1 - 4],
      [innerDiv1 + 4, innerDiv2 - 4],
      [innerDiv2 + 4, rightEdge - 4],
    ];
  } else {
    const step = gridW / 3;
    colBounds = [
      [Math.round(leftEdge + 2), Math.round(leftEdge + step - 2)],
      [Math.round(leftEdge + step + 2), Math.round(leftEdge + step * 2 - 2)],
      [Math.round(leftEdge + step * 2 + 2), Math.round(rightEdge - 2)],
    ];
  }

  // 4. Separate header region from 3-column voter grid using horizontal borders
  // Prefer the lowest horizontal border in [0.14*cH, 0.29*cH] so a title underline at ~12% never truncates the metadata header
  const gridTopCandidates = hLines.filter(
    (y) => y > contentTop + cH * 0.14 && y < contentTop + cH * 0.29
  );
  const candidateGridTop =
    gridTopCandidates.length > 0 ? gridTopCandidates[gridTopCandidates.length - 1] : undefined;
  const gridTop = candidateGridTop ? candidateGridTop + 4 : Math.round(contentTop + cH * 0.19);
  const gridBottom =
    hLines.length > 0 && hLines[hLines.length - 1] > contentBottom - cH * 0.08
      ? hLines[hLines.length - 1] - 4
      : contentBottom;

  const headerTop = Math.max(0, contentTop - 6);
  const headerRect: Rect = {
    x: Math.max(0, leftEdge - 6),
    y: headerTop,
    w: Math.min(W, gridW + 12),
    h: Math.max(70, Math.min(H - headerTop, gridTop - headerTop + 10)),
  };

  // In accurate mode, split each column by horizontal card dividers if clear table rows exist
  const innerHLines = hLines.filter(
    (y) => y > gridTop + 45 && y < gridBottom - 45
  );
  const useBoxLevelSplit = speedMode === 'accurate' && innerHLines.length >= 2;

  const cardRects: Rect[] = [];

  if (useBoxLevelSplit) {
    const rowEdges = [gridTop, ...innerHLines, gridBottom];
    const rowBands: Array<[number, number]> = [];
    for (let i = 0; i < rowEdges.length - 1; i++) {
      const top = rowEdges[i] + 4;
      const bot = rowEdges[i + 1] - 4;
      if (bot - top >= 65) {
        rowBands.push([top, bot]);
      }
    }
    // Reading order: left-to-right, top-to-bottom per row (matches serials or column-wise cleanly)
    for (const [rTop, rBot] of rowBands) {
      for (const [cLeft, cRight] of colBounds) {
        const rect: Rect = {
          x: cLeft,
          y: rTop,
          w: Math.max(40, cRight - cLeft),
          h: Math.max(40, rBot - rTop),
        };
        if (!isRectEmpty(imgData, W, rect)) {
          cardRects.push(rect);
        }
      }
    }
  }

  // Fallback to clean 3-column vertical strips (also default in fast mode: only 4 OCR calls/page!)
  if (cardRects.length === 0) {
    for (const [cLeft, cRight] of colBounds) {
      const rect: Rect = {
        x: cLeft,
        y: gridTop,
        w: Math.max(40, cRight - cLeft),
        h: Math.max(80, gridBottom - gridTop),
      };
      if (!isRectEmpty(imgData, W, rect)) {
        cardRects.push(rect);
      }
    }
  }

  return { headerRect, cardRects };
}

function cropAndEnhanceToCanvas(
  src: HTMLCanvasElement,
  rect: Rect,
  enhanceContrast: boolean,
  isHeaderCrop = false
): HTMLCanvasElement {
  const pad = 16;
  // Upscale header crop nicely (helps Tesseract read isolated 1-2 digit ward numbers) or tiny card crops
  const scale = isHeaderCrop
    ? rect.w < 1600
      ? Math.min(1.65, 1650 / Math.max(1, rect.w))
      : 1.0
    : rect.w < 320
    ? Math.min(1.5, 400 / Math.max(1, rect.w))
    : 1.0;
  const drawW = Math.round(rect.w * scale);
  const drawH = Math.round(rect.h * scale);

  const out = document.createElement('canvas');
  out.width = drawW + pad * 2;
  out.height = drawH + pad * 2;
  const applyContrast = enhanceContrast || isHeaderCrop;
  const ctx = out.getContext('2d', { willReadFrequently: applyContrast });
  if (!ctx) return out;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  if (scale !== 1.0) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(src, rect.x, rect.y, rect.w, rect.h, pad, pad, drawW, drawH);

  if (applyContrast) {
    const img = ctx.getImageData(0, 0, out.width, out.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      let next: number;
      if (lum >= 212) {
        next = 255;
      } else if (lum <= 95) {
        next = 0;
      } else {
        next = Math.round(((lum - 95) / (212 - 95)) * 255);
      }
      d[i] = next;
      d[i + 1] = next;
      d[i + 2] = next;
    }
    ctx.putImageData(img, 0, 0);
  }
  return out;
}

function normalizeOcrHeaderText(raw: string): string {
  return normalizeHeaderKeywords(raw);
}

function parseEcOcrHeaderText(rawText: string): ParsedHeader {
  const txt = normalizeOcrHeaderText(rawText);
  const hdr = emptyHeader();

  if (/মহিলা|নারী/.test(txt)) hdr.gender = 'Female';
  else if (/হিজড়া/.test(txt)) hdr.gender = 'Hijra';
  else if (/পুরুষ/.test(txt)) hdr.gender = 'Male';

  const cleanField = (v: string) =>
    v.replace(/^[\s:ঃ\-।|]+|[\s:ঃ\-।|]+$/g, '').replace(/\s+/g, ' ').trim();

  const pick = (re: RegExp) => {
    const m = txt.match(re);
    return m?.[1] ? cleanField(m[1]) : '';
  };

  hdr.region = pick(/অঞ্চল\s*[:ঃ]\s*(.+?)(?=\s*জেলা\s*[:ঃ]|$)/);
  hdr.district = pick(/জেলা\s*[:ঃ]\s*(.+?)(?=\s*উপজেলা|\s*থানা|$)/);
  hdr.upazila = pick(
    /উপজেলা\s*(?:\/\s*থানা)?\s*[:ঃ]\s*(.+?)(?=\s*সিটি|\s*পৌরসভা|\s*ইউনিয়ন|\s*ইউপি|\s*ওয়ার্ড|$)/
  );
  hdr.union = pick(
    /(?:ইউনিয়ন(?:\s*\/\s*(?:ওয়ার্ড|পৌরসভা|ক্যান্ট[^:ঃ]*)|\s*পরিষদ)?|ইউপি)\s*[:ঃ]\s*(.+?)(?=\s*ওয়ার্ড|\s*ডাকঘর|\s*পোস্ট|$)/
  );
  hdr.ward = extractWardFromHeaderText(txt);
  if (!hdr.ward) {
    for (const line of rawText.split(/\r?\n+/)) {
      const w = extractWardFromHeaderText(line);
      if (w) {
        hdr.ward = w;
        break;
      }
    }
  }
  hdr.postOffice = pick(/ডাকঘর\s*[:ঃ]\s*(.+?)(?=\s*পোস্ট\s*কোড|$)/);
  hdr.postcode = toEnDigits(pick(/পোস্ট\s*কোড\s*[:ঃ]\s*([০-৯0-9]+)/)).replace(/\D+/g, '');
  hdr.voterAreaName = pick(
    /ভোটার\s*এলাকার\s*নাম\s*[:ঃ]\s*(.+?)(?=\s*ভোটার\s*এলাকার\s*(?:নম্বর|নং|নার)|$)/
  );
  hdr.voterAreaCode = toEnDigits(
    pick(/ভোটার\s*এলাকার\s*(?:নম্বর|নং|নার)\s*[:ঃ]\s*([০-৯0-9]+)/)
  ).replace(/\D+/g, '');

  correctHeaderWithBdGeo(hdr);
  return hdr;
}

function normalizeOcrVoterText(raw: string): string {
  let txt = raw.replace(/\r/g, '');
  // Standardize noisy OCR Bengali labels into canonical lines
  txt = txt
    .replace(/\[?(?:ভো|ভা|ভো|ভে|ফো)টার\s*(?:নং|নাং|নম্বর|নং\.?)\s*[:ঃ.\-]*/g, '\nভোটার নং: ')
    .replace(/([০-৯0-9]{1,5})\s*[.,\-।]?\s*(?:নাম|পাশ|ণাম)\s*[:ঃ.\-]*/g, '\n$1. নাম: ')
    .replace(/(^|\n|\s)[ণিফ]?(?:পিতা|িপতা|পতা)\s*[:ঃ.\-]+/g, '\nপিতা: ')
    .replace(/(^|\n|\s)(?:স্বামী|স্বাম[ীি]|স্ত্রী|স্তী)\s*[:ঃ.\-]+/g, '\nস্বামী: ')
    .replace(/(^|\n|\s)(?:মাতা|মাঁতা)\s*[:ঃ.\-]+/g, '\nমাতা: ')
    .replace(/(^|\n|\s)(?:পেশা|পুশা|পূশা|পশা|পেষা)\s*[:ঃ.\-]+/g, '\nপেশা: ')
    .replace(
      /(?:[,;]?\s*)(?:জন্ম\s*(?:তারিখ|তারখ|তিরখ|তারীখ)|জা\.?\s*তিরখ|র্ম্ম?\s*জাতিরু?খ|তারিখ|তারখ|তিরখ)\s*[:ঃ.\-]*/g,
      '\nজন্ম তারিখ: '
    )
    .replace(/(^|\n|\s)(?:নিঠকানা|িঠকানা|ঠকানা|ঠিকানা|ঠকুানা)\s*[:ঃ.\-]+/g, '\nঠিকানা: ');

  return txt;
}

function splitColumnTextIntoCardBlocks(normalizedText: string): string[] {
  const lines = normalizedText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const blocks: string[] = [];
  let cur: string[] = [];
  let seenBodyFieldInCur = false;

  for (const ln of lines) {
    const startsSerialName = /^[০-৯0-9]{1,5}\s*\.\s*নাম\s*:/.test(ln);
    const startsNameOnly =
      /^নাম\s*:/.test(ln) && !/পিতার\s*নাম|মাতার\s*নাম|এলাকার\s*নাম/.test(ln);
    const startsVoterNoAfterBody = /^ভোটার\s*নং\s*:/.test(ln) && seenBodyFieldInCur;
    const startsZeroPaddedSerialAfterAddress =
      seenBodyFieldInCur &&
      /^[০0]{1,2}[০-৯0-9]{2,3}\s*[.,।\-]?\s+\S/.test(ln) &&
      !/^ঠিকানা|^পিতা|^মাতা|^স্বামী|^পেশা|^জন্ম/.test(ln);

    if (
      (startsSerialName ||
        startsNameOnly ||
        startsVoterNoAfterBody ||
        startsZeroPaddedSerialAfterAddress) &&
      cur.length > 0
    ) {
      blocks.push(cur.join('\n'));
      cur = [ln];
      seenBodyFieldInCur = false;
    } else {
      cur.push(ln);
      if (/^(?:পিতা|মাতা|স্বামী|পেশা|জন্ম\s*তারিখ|ঠিকানা)\s*:/.test(ln)) {
        seenBodyFieldInCur = true;
      }
    }
  }
  if (cur.length > 0) blocks.push(cur.join('\n'));
  return blocks;
}

function parseSingleOcrCardBlock(
  blockText: string,
  fallbackSerial: number,
  header: ParsedHeader
): ParsedVoter | null {
  const lines = blockText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  let serial = '';
  let name = '';
  let voterNo = '';
  let father = '';
  let spouse = '';
  let mother = '';
  let profession = '';
  let dob = '';
  let address = '';
  let lastKey: 'name' | 'father' | 'mother' | 'address' | null = null;

  for (const ln of lines) {
    const sn = ln.match(/^([০-৯0-9]{1,5})\s*\.\s*নাম\s*:\s*(.*)$/);
    if (sn) {
      serial = sn[1];
      name = sn[2].trim();
      lastKey = 'name';
      continue;
    }
    if (/^নাম\s*:/.test(ln)) {
      name = ln.replace(/^নাম\s*:\s*/, '').trim();
      lastKey = 'name';
      continue;
    }
    if (/^ভোটার\s*নং\s*:/.test(ln)) {
      voterNo = ln.replace(/^ভোটার\s*নং\s*:\s*/, '').trim();
      lastKey = null;
      continue;
    }
    if (/^পিতা\s*:/.test(ln)) {
      father = ln.replace(/^পিতা\s*:\s*/, '').trim();
      lastKey = 'father';
      continue;
    }
    if (/^স্বামী\s*:/.test(ln)) {
      spouse = ln.replace(/^স্বামী\s*:\s*/, '').trim();
      lastKey = null;
      continue;
    }
    if (/^মাতা\s*:/.test(ln)) {
      mother = ln.replace(/^মাতা\s*:\s*/, '').trim();
      lastKey = 'mother';
      continue;
    }
    if (/^পেশা\s*:/.test(ln)) {
      profession = ln.replace(/^পেশা\s*:\s*/, '').trim();
      lastKey = null;
      continue;
    }
    if (/^জন্ম\s*তারিখ\s*:/.test(ln)) {
      dob = ln.replace(/^জন্ম\s*তারিখ\s*:\s*/, '').trim();
      lastKey = null;
      continue;
    }
    if (/^ঠিকানা\s*:/.test(ln)) {
      address = ln.replace(/^ঠিকানা\s*:\s*/, '').trim();
      lastKey = 'address';
      continue;
    }

    // Continuation lines (typically 2nd line of ঠিকানা)
    if (lastKey === 'address') {
      const ascii = toEnDigits(ln);
      if (!/^\d{10,17}$/.test(ascii.replace(/\s+/g, ''))) {
        address = `${address} ${ln}`.trim();
      }
    }
  }

  // Fallback if serial/name appeared on first line without explicit "নাম:" label
  if (!name && lines.length > 0 && voterNo) {
    const first = lines[0].replace(/^[০-৯0-9]{1,5}\s*[.,\-।]?\s*/, '').trim();
    if (first && !/^(?:ভোটার|পিতা|মাতা|ঠিকানা)/.test(first)) {
      name = first;
    }
  }

  if (!name) return null;

  const cancelWord = /মৃত/.test(blockText)
    ? 'মৃত'
    : /স্থানান্তরিত/.test(blockText)
    ? 'স্থানান্তরিত'
    : /কর্তন/.test(blockText)
    ? 'কর্তন'
    : '';

  return sanitizeVoterRecord(
    {
      serial,
      name,
      voterNo,
      father,
      spouse,
      mother,
      profession,
      dob,
      address,
      cancelReason: cancelWord,
    },
    fallbackSerial,
    header
  );
}

/**
 * Runs 100% offline browser OCR on a single rendered EC voter page canvas.
 * Runs Header + Columns/Cards simultaneously across all pool workers for maximum speed.
 */
export async function recognizeEcPageOffline(
  pageCanvas: HTMLCanvasElement,
  speedMode: 'fast' | 'accurate',
  shouldAbort: () => boolean,
  onProgress?: (doneUnits: number, totalUnits: number) => void
): Promise<OfflineOcrPageResult> {
  const pool = await ensureOfflineOcrReady();
  if (shouldAbort()) return { header: emptyHeader(), voters: [] };

  const { headerRect, cardRects } = segmentEcPageCanvas(pageCanvas, speedMode);
  const allRects: Rect[] = [headerRect, ...cardRects];
  const totalUnits = allRects.length;
  let doneUnits = 0;
  const enhanceContrast = speedMode === 'accurate';

  const rawTexts: string[] = new Array(totalUnits).fill('');
  let nextIdx = 0;

  const runWorker = async (worker: Worker) => {
    while (!shouldAbort()) {
      const idx = nextIdx++;
      if (idx >= totalUnits) break;
      const crop = cropAndEnhanceToCanvas(pageCanvas, allRects[idx], enhanceContrast, idx === 0);
      try {
        const res = await worker.recognize(crop);
        rawTexts[idx] = res.data.text || '';
      } finally {
        crop.width = 0;
        crop.height = 0;
      }
      doneUnits++;
      onProgress?.(doneUnits, totalUnits);
    }
  };

  await Promise.all(pool.map((w) => runWorker(w)));
  if (shouldAbort()) return { header: emptyHeader(), voters: [] };

  const header = parseEcOcrHeaderText(rawTexts[0] || '');
  const voters: ParsedVoter[] = [];

  for (let i = 1; i < rawTexts.length; i++) {
    const raw = rawTexts[i];
    if (!raw.trim()) continue;
    const normalized = normalizeOcrVoterText(raw);
    const blocks = splitColumnTextIntoCardBlocks(normalized);
    for (const blk of blocks) {
      const parsed = parseSingleOcrCardBlock(blk, voters.length + 1, header);
      if (parsed) voters.push(parsed);
    }
  }

  voters.sort((a, b) => a.serial - b.serial);
  return { header, voters };
}
