import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Preload official Bangladesh districts & upazilas (64 districts, 497 upazilas)
// so OCR transpositions like "মতবল উত্তর" -> "মতলব উত্তর" self-heal automatically.
let BD_GEO: Record<string, Record<string, string[]>> = {};
let BD_DISTRICTS: string[] = [];
try {
  const geoPath = path.resolve(__dirname, 'src/data/bdGeo.json');
  if (fs.existsSync(geoPath)) {
    BD_GEO = JSON.parse(fs.readFileSync(geoPath, 'utf-8')) as Record<string, Record<string, string[]>>;
    BD_DISTRICTS = Object.keys(BD_GEO);
  }
} catch {
  BD_GEO = {};
  BD_DISTRICTS = [];
}

// Shift-proof labeled key:value output!
// Unlike positional pipe/CSV columns, a missing optional field (like spouse or profession)
// can NEVER shift Date of Birth, Address, or Mother into the wrong column.
// Still plain text — zero JSON Schema constrained-decoding latency!
const LABELED_FORMAT_RULES = `Use this EXACT labeled format for EVERY voter box (one field per line, start each voter card with "---"):
PAGE: <pageNumber>
H_GENDER: Male or Female or Hijra
H_REGION: <অঞ্চল>
H_DISTRICT: <জেলা>
H_UPAZILA: <উপজেলা/থানা>
H_UNION: <ইউনিয়ন/পৌরসভা>
H_WARD: <ওয়ার্ড নং in ASCII digits>
H_PO: <ডাকঘর>
H_PC: <পোস্ট কোড in ASCII digits>
H_AREA: <ভোটার এলাকার নাম>
H_CODE: <ভোটার এলাকার নং in ASCII digits>
---
S: <ক্রমিক নং in ASCII digits>
N: <নাম in exact Unicode Bengali>
ID: <ভোটার নং in ASCII digits only>
F: <পিতা in exact Unicode Bengali>
SP: <স্বামী/স্ত্রী ONLY if printed on card>
M: <মাতা in exact Unicode Bengali>
P: <পেশা in exact Unicode Bengali>
D: <জন্ম তারিখ as DD/MM/YYYY in ASCII digits>
A: <ঠিকানা in exact Unicode Bengali>
X: <কর্তন/মৃত/স্থানান্তরিত ONLY if a giant watermark stamp covers this box>

CRITICAL ACCURACY RULES:
1. Read ACTUAL visual Bengali shapes carefully, keeping EVERY vowel sign (া ি ী ু ূ ৃ ে ৈ ো ৌ ঁ ং ঃ ্) intact. Do NOT drop trailing vowel signs (e.g., keep "মিনু" not "মিন", "লাকী" not "লাকি", "গৃহিণী" not "গৃহহী", "চাঁদপুর" not "চাদপুর").
2. Carefully copy Father (পিতা -> F:) and Mother (মাতা -> M:) names EXACTLY as printed on the card. Do NOT swap or merge F:, M:, P:, D:, or A:.
3. Convert ALL Bengali digits carefully to ASCII 0-9: ০=0, ১=1, ২=2, ৩=3, ৪=4, ৫=5, ৬=6, ৭=7, ৮=8, ৯=9. Check each digit of voterNo (ID:) and birth date (D: DD/MM/YYYY) individually.
4. Put ONLY the birth date (DD/MM/YYYY) on D:. Put ONLY the occupation (e.g. গৃহিণী, কৃষক, ব্যবসা, চাকরি, ছাত্র) on P:. Put ONLY the printed ঠিকানা line on A: (house/বাড়ি, village/area, post/union, upazila, district) — NEVER put voter, father, mother, or spouse names into A:, and match upazila/district spelling carefully with H_UPAZILA and H_DISTRICT.
5. Omit optional lines (SP:, X:, H_*) if not visibly present on that page/box. NEVER guess or invent missing text.
6. Ignore giant background watermark letters (কর্তন, মৃত, স্থানান্তরিত) when reading name/father/mother/address — only write that word on X:.
7. Output EVERY single voter box across ALL 3 columns in strict reading order (left-to-right, top-to-bottom). No markdown, no code fences, no explanations.`;

interface ParsedHeader {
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

interface ParsedVoter {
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
}

interface PageResult {
  header: ParsedHeader;
  voters: ParsedVoter[];
}

function emptyHeader(): ParsedHeader {
  return {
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
}

function normalizeAsciiDigits(input: unknown): string {
  const bn = '০১২৩৪৫৬৭৮৯';
  return String(input ?? '').replace(/[০-৯]/g, (d) => String(bn.indexOf(d)));
}

const DATE_RE = /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\b/;
const KNOWN_OCC_RE =
  /^(গৃহিণী|গৃহিনী|কৃষক|ব্যবসা|ব্যবসায়ী|চাকরি|চাকুরী|ছাত্র|ছাত্রী|দিনমজুর|প্রবাসী|শিক্ষক|শিক্ষিকা|চালক|মিস্ত্রি|শ্রমিক|বেকার|অন্যান্য|মৎস্যজীবী|দর্জি|ইমাম|চিকিৎসক|ডাক্তার|আইনজীবী)$/;

const ADDRESS_MARKER_RE =
  /(?:,|বাড়ি|বাড়ী|বাসা|গ্রাম|রোড|রাস্তা|পাড়া|পাড়া|মহল্লা|উপজেলা|জেলা|থানা|পোস্ট|ডাকঘর|উঃ|দঃ|পূঃ|পঃ|মৌজা|ওয়ার্ড|ওয়ার্ড)/;
const WATERMARK_STRIP_RE = /(?:^|[\s,;।|])(?:কর্তন|মৃত|স্থানান্তরিত)(?=$|[\s,;।|])/g;
const WATERMARK_ONLY_RE = /^(?:কর্তন|মৃত|স্থানান্তরিত|বাদ)[\s,।.\-|]*$/;
const NON_ADDRESS_LABEL_CUT_RE =
  /(?:^|[\s,;।|])(?:নাম|ভোটার\s*(?:নং|নম্বর)|পিতা|মাতা|স্বামী|স্ত্রী|পেশা|জন্ম\s*তারিখ)\s*[:ঃ]/;
const HEADER_LINE_RE =
  /(?:অঞ্চল\s*[:ঃ]|জেলা\s*[:ঃ]|উপজেলা\s*\/\s*থানা|সিটি\s*কর্পোরেশন|পৌরসভা\s*[:ঃ]|ইউনিয়ন\s*\/\s*ওয়ার্ড|ওয়ার্ড\s*(?:নং|নম্বর)|ভোটার\s*এলাকার|চূড়ান্ত\s*ভোটার\s*তালিকা|প্রকাশের\s*তারিখ|ডাকঘর\s*[:ঃ]|পোস্ট\s*কোড\s*[:ঃ])/;

function normalizeBnCompare(s: string): string {
  return s
    .replace(/[\s,।.\-–_()（）:ঃ|]/g, '')
    .replace(/ড়া/g, 'ড়া')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/য়/g, 'য়')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ঁ/g, '')
    .trim();
}

function charMultisetKey(s: string): string {
  return [...s].sort().join('');
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 99;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}

function canonicalBn(s: string): string {
  return s
    .normalize('NFC')
    .replace(/\u09A1\u09BC/g, 'ড়')
    .replace(/\u09A2\u09BC/g, 'ঢ়')
    .replace(/\u09AF\u09BC/g, 'য়');
}

function matchClosePlaceName(segment: string, refs: string[]): string {
  const trimmed = canonicalBn(segment.trim());
  if (!trimmed || trimmed.length < 3) return trimmed;
  // Never rewrite segments that clearly describe a specific house/bari
  if (/(?:বাড়ি|বাড়ী|বাসা|ভবন|মঞ্জিল|কটেজ|হাউজ)/.test(trimmed)) return trimmed;

  const segCompact = trimmed.replace(/\s+/g, '');
  const segSorted = charMultisetKey(segCompact);

  // Also check if segment carries a short direction prefix (e.g. "উঃ ফেতপুর")
  const dirMatch = trimmed.match(/^(উঃ|দঃ|পূঃ|পঃ|উত্তর|দক্ষিণ|পূর্ব|পশ্চিম)\s+(.+)$/);

  for (const rawRef of refs) {
    const ref = canonicalBn(rawRef.replace(/[()（）]/g, '').trim());
    if (!ref || ref.length < 3) continue;
    if (trimmed === ref) return ref;

    const refCompact = ref.replace(/\s+/g, '');
    const dist = editDistance(segCompact, refCompact);
    if (refCompact.length >= 4 && dist === 1) {
      return ref;
    }
    if (refCompact.length >= 5 && dist === 2) {
      const sameChars = segSorted === charMultisetKey(refCompact);
      const closeSameStart =
        Math.abs(segCompact.length - refCompact.length) <= 1 &&
        segCompact[0] === refCompact[0];
      if (sameChars || closeSameStart) {
        return ref;
      }
    }

    // Handle multi-word upazila/district OCR typos like "মতবল উত্তর" -> "মতলব উত্তর"
    const segWords = trimmed.split(/\s+/);
    const refWords = ref.split(/\s+/);
    if (segWords.length === refWords.length && segWords.length >= 2) {
      let allClose = true;
      let exactCount = 0;
      for (let i = 0; i < segWords.length; i++) {
        if (segWords[i] === refWords[i]) {
          exactCount++;
          continue;
        }
        const wd = editDistance(segWords[i], refWords[i]);
        const sameWordChars = charMultisetKey(segWords[i]) === charMultisetKey(refWords[i]);
        if (!(wd === 1 || (wd === 2 && sameWordChars && segWords[i].length >= 4))) {
          allClose = false;
          break;
        }
      }
      if (allClose && exactCount >= 1) {
        return ref;
      }
    }

    // Handle abbreviated directional suffix like "উঃ ফেতপুর" against "ফতেপুর" or "উত্তর ফতেপুর"
    if (dirMatch) {
      const prefix = dirMatch[1];
      const rest = dirMatch[2].trim();
      const refStripped = ref.replace(/^(?:উঃ|দঃ|পূঃ|পঃ|উত্তর|দক্ষিণ|পূর্ব|পশ্চিম)\s+/, '').trim();
      if (rest.length >= 4 && refStripped.length >= 4) {
        const rd = editDistance(rest, refStripped);
        if (rd === 1 || (rd === 2 && charMultisetKey(rest) === charMultisetKey(refStripped))) {
          return `${prefix} ${refStripped}`;
        }
      }
    }
  }
  return trimmed;
}

function correctHeaderWithBdGeo(header: ParsedHeader): void {
  if (BD_DISTRICTS.length === 0) return;

  if (header.district) {
    const matchedDist = matchClosePlaceName(header.district, BD_DISTRICTS);
    if (matchedDist && BD_GEO[matchedDist]) {
      header.district = matchedDist;
    }
  }

  if (header.upazila) {
    const distKey = header.district && BD_GEO[header.district] ? header.district : '';
    const candidateUpazilas = distKey
      ? Object.keys(BD_GEO[distKey])
      : BD_DISTRICTS.flatMap((d) => Object.keys(BD_GEO[d] || {}));
    const matchedUpazila = matchClosePlaceName(header.upazila, candidateUpazilas);
    if (matchedUpazila) {
      header.upazila = matchedUpazila;
    }
  }
}

function isSafeAddressContinuation(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (WATERMARK_ONLY_RE.test(trimmed)) return false;
  if (NON_ADDRESS_LABEL_CUT_RE.test(trimmed)) return false;
  if (HEADER_LINE_RE.test(trimmed)) return false;
  // Next voter card starting with serial number like "০০১." or "04 -"
  if (/^[০-৯0-9]{1,5}\s*[.\-।]\s*\S/.test(trimmed)) return false;
  // Standalone voter number or birth date
  const ascii = normalizeAsciiDigits(trimmed);
  if (/^\d{10,17}$/.test(ascii.replace(/\s+/g, ''))) return false;
  if (/^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}$/.test(ascii)) return false;
  return true;
}

function cleanAddressField(
  rawAddress: string,
  header: ParsedHeader | undefined,
  personNames: string[]
): string {
  let addr = rawAddress.replace(/^ঠিকানা\s*[:ঃ]?\s*/, '').trim();
  if (!addr) return '';

  // Cut off anything accidentally appended from another labeled field
  const cutMatch = addr.match(NON_ADDRESS_LABEL_CUT_RE);
  if (cutMatch && cutMatch.index !== undefined) {
    addr = addr.slice(0, cutMatch.index).trim();
  }

  // Strip stray watermark words safely for Unicode Bengali
  addr = addr.replace(WATERMARK_STRIP_RE, ' ');
  addr = addr.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim();

  const headerRefs = header
    ? [
        ...new Set(
          [
            header.district,
            header.upazila,
            header.union,
            header.postOffice,
            header.voterAreaName,
          ].flatMap((raw) => {
            const full = (raw || '').trim();
            if (full.length < 3) return [];
            const base = full.replace(/\s*[（(][^）)]*[）)]\s*/g, ' ').replace(/\s+/g, ' ').trim();
            return base && base.length >= 3 && base !== full ? [base, full] : [full];
          })
        ),
      ]
    : [];

  const normHeaderRefs = new Set(headerRefs.map(normalizeBnCompare));
  const normPersonSet = new Set(
    personNames
      .map((n) => normalizeBnCompare(n))
      .filter((n) => n.length >= 3 && !normHeaderRefs.has(n))
  );

  const rawParts = addr.split(/[,،]+/);
  const cleanedParts: string[] = [];

  for (const part of rawParts) {
    let seg = part.replace(/^[\s,;।.\-–]+|[\s,;।.\-–]+$/g, '').replace(/\s+/g, ' ').trim();
    if (!seg) continue;
    if (WATERMARK_ONLY_RE.test(seg)) continue;
    if (HEADER_LINE_RE.test(seg) && !seg.includes('উপজেলা') && !seg.includes('জেলা')) continue;

    // Strip any accidental leading prefix matching a full person name inside a segment
    const normSeg = normalizeBnCompare(seg);
    if (
      normPersonSet.has(normSeg) &&
      !/(?:বাড়ি|বাড়ী|বাসা|গ্রাম|পাড়া|পাড়া|রোড|রাস্তা|মহল্লা|উপজেলা|জেলা|থানা|পোস্ট|ডাকঘর)/.test(seg)
    ) {
      continue;
    }

    if (headerRefs.length > 0) {
      seg = matchClosePlaceName(seg, headerRefs);
    }

    // Avoid consecutive duplicate segments (e.g., "চাঁদপুর, চাঁদপুর")
    if (
      cleanedParts.length > 0 &&
      normalizeBnCompare(cleanedParts[cleanedParts.length - 1]) === normalizeBnCompare(seg)
    ) {
      continue;
    }
    cleanedParts.push(seg);
  }

  return cleanedParts.join(', ').replace(/\s+/g, ' ').trim();
}

function sanitizeVoterRecord(
  raw: {
    serial: string;
    name: string;
    voterNo: string;
    father: string;
    spouse: string;
    mother: string;
    profession: string;
    dob: string;
    address: string;
    cancelReason: string;
  },
  fallbackSerial: number,
  header?: ParsedHeader
): ParsedVoter | null {
  const name = raw.name.replace(/^নাম\s*[:ঃ]?\s*/, '').trim();
  if (!name) return null;

  let father = raw.father.replace(/^পিতা\s*[:ঃ]?\s*/, '').trim();
  let spouse = raw.spouse.replace(/^(?:স্বামী|স্ত্রী)\s*[:ঃ]?\s*/, '').trim();
  let mother = raw.mother.replace(/^মাতা\s*[:ঃ]?\s*/, '').trim();
  let profession = raw.profession.replace(/^পেশা\s*[:ঃ]?\s*/, '').trim();
  let dob = normalizeAsciiDigits(raw.dob.replace(/^জন্ম\s*তারিখ\s*[:ঃ]?\s*/, '')).replace(/[-.]/g, '/').trim();
  let address = raw.address.replace(/^ঠিকানা\s*[:ঃ]?\s*/, '').trim();

  // Safety net: extract accidentally misplaced DD/MM/YYYY date from profession/mother/address
  const dobMatchInOwn = dob.match(DATE_RE);
  if (dobMatchInOwn) {
    dob = `${dobMatchInOwn[1].padStart(2, '0')}/${dobMatchInOwn[2].padStart(2, '0')}/${dobMatchInOwn[3]}`;
  } else {
    const checkFields: Array<{ key: 'profession' | 'mother' | 'address'; val: string }> = [
      { key: 'profession', val: normalizeAsciiDigits(profession) },
      { key: 'mother', val: normalizeAsciiDigits(mother) },
      { key: 'address', val: normalizeAsciiDigits(address) },
    ];
    for (const f of checkFields) {
      const m = f.val.match(DATE_RE);
      if (m) {
        dob = `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;
        const stripped = f.val.replace(DATE_RE, '').replace(/[,;]\s*$/, '').trim();
        if (f.key === 'profession') profession = stripped;
        else if (f.key === 'mother') mother = stripped;
        else address = stripped;
        break;
      }
    }
    // Only relocate non-date text from dob into address if it actually looks like an address
    if (dob && !DATE_RE.test(dob)) {
      if (KNOWN_OCC_RE.test(dob) && !profession) {
        profession = dob;
        dob = '';
      } else if (dob.length > 10 && !address && ADDRESS_MARKER_RE.test(dob)) {
        address = dob;
        dob = '';
      } else {
        dob = '';
      }
    }
  }

  // Safety net: if profession accidentally contains an occupation + birth date combined
  if (profession && profession.includes('জন্ম')) {
    const parts = profession.split(/[,;]?\s*জন্ম\s*তারিখ\s*[:ঃ]?\s*/);
    profession = (parts[0] || '').trim();
    if (!dob && parts[1]) {
      const dm = normalizeAsciiDigits(parts[1]).match(DATE_RE);
      if (dm) dob = `${dm[1].padStart(2, '0')}/${dm[2].padStart(2, '0')}/${dm[3]}`;
    }
  }

  // Fix common single-letter OCR slip on গৃহিণী
  if (profession === 'গৃহহী' || profession === 'গৃহীনি' || profession === 'গৃহীনী') {
    profession = 'গৃহিণী';
  }

  // If mother accidentally got an occupation and profession is blank
  if (KNOWN_OCC_RE.test(mother) && !profession) {
    profession = mother;
    mother = '';
  }

  // If father is blank but spouse exists, mirror spouse into father for searchability
  if (!father && spouse) {
    father = spouse;
  }

  // Clean stray names/watermarks/labels and correct minor OCR place-name typos using page header
  address = cleanAddressField(address, header, [name, father, spouse, mother]);

  const serialDigits = normalizeAsciiDigits(raw.serial).replace(/\D+/g, '');
  const voterNoDigits = normalizeAsciiDigits(raw.voterNo).replace(/\D+/g, '');
  const cancelReason = raw.cancelReason.trim();

  return {
    serial: serialDigits ? Number(serialDigits) : fallbackSerial,
    name,
    voterNo: voterNoDigits,
    father,
    spouse,
    mother,
    profession,
    dob,
    address,
    cancelled: cancelReason.length > 0,
    cancelReason,
  };
}

function parseLabeledOutput(rawText: string, pageNumbers: number[]): Map<number, PageResult> {
  const out = new Map<number, PageResult>();
  for (const p of pageNumbers) {
    out.set(p, { header: emptyHeader(), voters: [] });
  }

  let currentPage = pageNumbers[0];
  let currentVoter: {
    serial: string;
    name: string;
    voterNo: string;
    father: string;
    spouse: string;
    mother: string;
    profession: string;
    dob: string;
    address: string;
    cancelReason: string;
  } | null = null;
  let lastField: 'address' | 'name' | 'father' | 'mother' | null = null;

  const flushVoter = () => {
    if (!currentVoter) return;
    const bucket = out.get(currentPage);
    if (bucket) {
      const cleaned = sanitizeVoterRecord(currentVoter, bucket.voters.length + 1, bucket.header);
      if (cleaned) bucket.voters.push(cleaned);
    }
    currentVoter = null;
    lastField = null;
  };

  const emptyDraft = () => ({
    serial: '',
    name: '',
    voterNo: '',
    father: '',
    spouse: '',
    mother: '',
    profession: '',
    dob: '',
    address: '',
    cancelReason: '',
  });

  const lines = rawText
    .replace(/```[a-z]*\n?/gi, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (/^PAGE\s*:/i.test(line)) {
      flushVoter();
      const num = Number(normalizeAsciiDigits(line.slice(line.indexOf(':') + 1)).replace(/\D+/g, ''));
      if (num && out.has(num)) currentPage = num;
      continue;
    }

    if (line === '---' || /^-{3,}$/.test(line)) {
      flushVoter();
      currentVoter = emptyDraft();
      continue;
    }

    const bucket = out.get(currentPage);
    if (!bucket) continue;

    // Header lines
    const hMatch = line.match(/^H_(GENDER|REGION|DISTRICT|UPAZILA|UNION|WARD|PO|PC|AREA|CODE)\s*:\s*(.*)$/i);
    if (hMatch) {
      const key = hMatch[1].toUpperCase();
      const val = hMatch[2].trim();
      if (key === 'GENDER') bucket.header.gender = val;
      else if (key === 'REGION') bucket.header.region = val;
      else if (key === 'DISTRICT') bucket.header.district = val;
      else if (key === 'UPAZILA') bucket.header.upazila = val;
      else if (key === 'UNION') bucket.header.union = val;
      else if (key === 'WARD') bucket.header.ward = normalizeAsciiDigits(val).replace(/\D+/g, '');
      else if (key === 'PO') bucket.header.postOffice = val;
      else if (key === 'PC') bucket.header.postcode = normalizeAsciiDigits(val).replace(/\D+/g, '');
      else if (key === 'AREA') bucket.header.voterAreaName = val;
      else if (key === 'CODE') bucket.header.voterAreaCode = normalizeAsciiDigits(val).replace(/\D+/g, '');
      continue;
    }

    // Voter field lines
    const vMatch = line.match(/^(S|N|ID|F|SP|M|P|D|A|X)\s*:\s*(.*)$/i);
    if (vMatch) {
      const key = vMatch[1].toUpperCase();
      const val = vMatch[2].trim();
      if (!currentVoter) currentVoter = emptyDraft();

      // If a brand-new S: or N: appears when currentVoter already has a name, start a new voter card
      if ((key === 'S' || key === 'N') && currentVoter.name && key === 'N') {
        flushVoter();
        currentVoter = emptyDraft();
      } else if (key === 'S' && currentVoter.name) {
        flushVoter();
        currentVoter = emptyDraft();
      }

      if (key === 'S') currentVoter.serial = val;
      else if (key === 'N') {
        currentVoter.name = val;
        lastField = 'name';
      } else if (key === 'ID') {
        currentVoter.voterNo = val;
        lastField = null;
      } else if (key === 'F') {
        currentVoter.father = val;
        lastField = 'father';
      } else if (key === 'SP') {
        currentVoter.spouse = val;
        lastField = null;
      } else if (key === 'M') {
        currentVoter.mother = val;
        lastField = 'mother';
      } else if (key === 'P') {
        currentVoter.profession = val;
        lastField = null;
      } else if (key === 'D') {
        currentVoter.dob = val;
        lastField = null;
      } else if (key === 'A') {
        currentVoter.address = val;
        lastField = 'address';
      } else if (key === 'X') {
        currentVoter.cancelReason = val;
        lastField = null;
      }
      continue;
    }

    // Wrapped continuation line for address (EC addresses often wrap onto 2 lines)
    // Guard strictly so next voter names, labels, headers, or watermarks never leak into address
    if (currentVoter && lastField === 'address') {
      if (isSafeAddressContinuation(line)) {
        currentVoter.address = `${currentVoter.address} ${line}`.trim();
      } else {
        lastField = null;
      }
    }
  }

  flushVoter();
  // Final pass: correct header district/upazila against official BD geo data,
  // then clean every voter's address using the verified page header.
  for (const bucket of out.values()) {
    correctHeaderWithBdGeo(bucket.header);
    for (const v of bucket.voters) {
      v.address = cleanAddressField(v.address, bucket.header, [v.name, v.father, v.spouse, v.mother]);
    }
  }
  return out;
}

function parseErrorStatus(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const msgLower = raw.toLowerCase();

  if (
    msgLower.includes('api_key_invalid') ||
    msgLower.includes('api key not valid') ||
    msgLower.includes('permission_denied') ||
    msgLower.includes('403')
  ) {
    return {
      status: 403,
      message: 'API Key সঠিক নয় বা অনুমতি নেই। অনুগ্রহ করে Settings > Secrets প্যানেল চেক করুন।',
    };
  }
  if (msgLower.includes('resource_exhausted') || msgLower.includes('429') || msgLower.includes('quota')) {
    return {
      status: 429,
      message: 'API কোটা সীমা পূর্ণ হয়েছে। কয়েক সেকেন্ড পরে আবার চেষ্টা করুন।',
    };
  }
  if (msgLower.includes('not_found') || msgLower.includes('404')) {
    return {
      status: 404,
      message: 'মডেল পাওয়া যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    };
  }
  return {
    status: 500,
    message: `PDF পেজ বিশ্লেষণে সমস্যা হয়েছে: ${raw.slice(0, 180)}`,
  };
}

interface InputPageItem {
  pageNumber: number;
  imageBase64: string;
  mimeType: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}_TIMEOUT_${ms}MS`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function runModelOnce(
  model: 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen',
  items: InputPageItem[],
  timeoutMs: number
): Promise<Map<number, PageResult>> {
  const inputBlocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  for (const it of items) {
    inputBlocks.push({ type: 'text', text: `=== IMAGE FOR PAGE ${it.pageNumber} ===` });
    inputBlocks.push({ type: 'image', mime_type: it.mimeType, data: it.imageBase64 });
  }
  inputBlocks.push({
    type: 'text',
    text: `Extract every header field and EVERY voter card carefully in exact Unicode Bengali for pages: ${items
      .map((x) => x.pageNumber)
      .join(', ')}. Use the exact PAGE:/H_*/---/S:/N:/ID:/F:/SP:/M:/P:/D:/A:/X: format.`,
  });

  const interaction = await withTimeout(
    ai.interactions.create({
      model,
      system_instruction: LABELED_FORMAT_RULES,
      input: inputBlocks,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    }),
    timeoutMs,
    model
  );

  return parseLabeledOutput(
    interaction.output_text?.trim() || '',
    items.map((x) => x.pageNumber)
  );
}

async function callGeminiGroup(
  items: InputPageItem[],
  speedMode: 'fast' | 'accurate'
): Promise<{ map: Map<number, PageResult>; modelUsed: string; fallbackUsed: boolean }> {
  // In accurate mode: try gemini-4-hydrogen with a strict 18s timeout; if throttled/slow,
  // automatically fall back to reliable gemini-3.5-flash-lite (low) so conversion NEVER stalls.
  if (speedMode === 'accurate') {
    try {
      const map = await runModelOnce('gemini-4-hydrogen', items, 18000);
      return { map, modelUsed: 'gemini-4-hydrogen', fallbackUsed: false };
    } catch {
      const map = await runModelOnce('gemini-3.5-flash-lite', items, 22000);
      return { map, modelUsed: 'gemini-3.5-flash-lite', fallbackUsed: true };
    }
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const map = await runModelOnce('gemini-3.5-flash-lite', items, 22000);
      return { map, modelUsed: 'gemini-3.5-flash-lite', fallbackUsed: false };
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function sanitizeImageItem(raw: Record<string, unknown>, fallbackPage: number): InputPageItem | null {
  const b64 = typeof raw.imageBase64 === 'string' ? raw.imageBase64.trim() : '';
  if (!b64 || b64.length < 100) return null;
  const mimeType =
    typeof raw.mimeType === 'string' && /^image\/(jpeg|jpg|png|webp)$/i.test(raw.mimeType)
      ? raw.mimeType.toLowerCase().replace('image/jpg', 'image/jpeg')
      : 'image/jpeg';
  const pageNumber =
    typeof raw.pageNumber === 'number' && Number.isFinite(raw.pageNumber)
      ? Math.max(1, Math.round(raw.pageNumber))
      : fallbackPage;
  return {
    pageNumber,
    mimeType,
    imageBase64: b64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Server-side Admin Auth & Single-Device Access Key Store
// ─────────────────────────────────────────────────────────────────────────
const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'access-store.json');
const DEFAULT_CONTACT_NUMBER = '01660183306';
const DEFAULT_ADMIN_USER = 'admin';
// Precomputed scrypt hash for the user-specified admin password (overridable via ADMIN_PASSWORD env)
const DEFAULT_ADMIN_SCRYPT =
  '04007aaf2b1887bfdee61b6d98c9b71f:adcf0a83ce4092237bd743c071062a12bf9b2e14ecd7c2633d4ee9644cc0ba01bcd370dd86b3e5d09b994c13530e9a113c82eaa881c39b3c235dd3d551b2e9b5';
const ADMIN_SESSION_TTL_MS = 2 * 60 * 60 * 1000;

interface StoredAccessKey {
  code: string;
  durationLabel: string;
  durationMs: number | null;
  createdAt: number;
  revoked?: boolean;
  boundDeviceId?: string;
  activatedAt?: number;
  expiresAt?: number | null;
  offlineToken?: string;
}

interface OfflineKeyPair {
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
}

interface StoredSiteData {
  notice: { enabled: boolean; text: string };
  bkashNumber: string;
  nagadNumber: string;
  whatsappNumber: string;
  accessKeys: StoredAccessKey[];
  offlineKeyPair?: OfflineKeyPair;
}

function generateOfflineKeyPair(): OfflineKeyPair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  return {
    publicJwk: publicKey.export({ format: 'jwk' }) as JsonWebKey,
    privateJwk: privateKey.export({ format: 'jwk' }) as JsonWebKey,
  };
}

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function signOfflineToken(
  keyPair: OfflineKeyPair,
  payload: { c: string; d: string; m: number | null; l: string; i: number }
): string {
  const payloadB64 = toBase64Url(Buffer.from(JSON.stringify(payload), 'utf-8'));
  const privKey = crypto.createPrivateKey({
    key: keyPair.privateJwk as crypto.JsonWebKey,
    format: 'jwk',
  });
  const sig = crypto.sign('sha256', Buffer.from(payloadB64, 'utf-8'), {
    key: privKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `SMOFF.${payloadB64}.${toBase64Url(sig)}`;
}

function sanitizePublicAdminState(data: StoredSiteData) {
  return {
    notice: data.notice,
    bkashNumber: data.bkashNumber,
    nagadNumber: data.nagadNumber,
    whatsappNumber: data.whatsappNumber,
    accessKeys: data.accessKeys,
  };
}

function defaultStoreData(): StoredSiteData {
  return {
    notice: { enabled: false, text: '' },
    bkashNumber: DEFAULT_CONTACT_NUMBER,
    nagadNumber: DEFAULT_CONTACT_NUMBER,
    whatsappNumber: DEFAULT_CONTACT_NUMBER,
    accessKeys: [],
  };
}

function loadStore(): StoredSiteData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8')) as Partial<StoredSiteData>;
      return {
        notice: {
          enabled: Boolean(parsed.notice?.enabled),
          text: typeof parsed.notice?.text === 'string' ? parsed.notice.text : '',
        },
        bkashNumber:
          typeof parsed.bkashNumber === 'string' && parsed.bkashNumber.trim()
            ? parsed.bkashNumber.trim()
            : DEFAULT_CONTACT_NUMBER,
        nagadNumber:
          typeof parsed.nagadNumber === 'string' && parsed.nagadNumber.trim()
            ? parsed.nagadNumber.trim()
            : DEFAULT_CONTACT_NUMBER,
        whatsappNumber:
          typeof parsed.whatsappNumber === 'string' && parsed.whatsappNumber.trim()
            ? parsed.whatsappNumber.trim()
            : DEFAULT_CONTACT_NUMBER,
        accessKeys: Array.isArray(parsed.accessKeys) ? parsed.accessKeys : [],
        offlineKeyPair:
          parsed.offlineKeyPair &&
          parsed.offlineKeyPair.publicJwk &&
          parsed.offlineKeyPair.privateJwk
            ? parsed.offlineKeyPair
            : undefined,
      };
    }
  } catch {
    // Fallback to clean empty store if file is unreadable
  }
  return defaultStoreData();
}

function saveStore(data: StoredSiteData): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

let accessStore: StoredSiteData = loadStore();
if (!accessStore.offlineKeyPair) {
  accessStore = { ...accessStore, offlineKeyPair: generateOfflineKeyPair() };
  try {
    saveStore(accessStore);
  } catch {
    // Keep in-memory keypair if disk write fails
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Server-side Gzip Voter & Geo Catalog Store (Firebase-free, Zero Quota)
// ─────────────────────────────────────────────────────────────────────────
const VOTERS_DIR = path.join(DATA_DIR, 'voters');
const VOTER_BATCHES_DIR = path.join(VOTERS_DIR, 'batches');
const VOTER_CATALOG_PATH = path.join(VOTERS_DIR, 'catalog.json');
const GEO_OVERRIDES_GZ_PATH = path.join(VOTERS_DIR, 'geo-overrides.json.gz');

interface ServerBatchMeta {
  id: string;
  fileName: string;
  uploadedAt: number;
  recordCount: number;
  chunkCount?: number;
  seatId: string;
  seatLabel: string;
  district: string;
  upazila: string;
  union: string;
  wardSummary?: string;
}

interface ServerGeoEntry {
  district: string;
  upazila: string;
  union?: string;
  area?: string;
  postcode?: string;
}

interface ServerVoterCatalog {
  version: number;
  geoVersion: number;
  geoCount: number;
  batches: ServerBatchMeta[];
}

function sanitizeServerId(raw: string, fallback = 'batch'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 128);
  return cleaned || `${fallback}_${Date.now()}`;
}

function atomicWriteFileSync(targetPath: string, data: Buffer | string): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, data);
  fs.renameSync(tmpPath, targetPath);
}

function loadVoterCatalog(): ServerVoterCatalog {
  try {
    if (fs.existsSync(VOTER_CATALOG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VOTER_CATALOG_PATH, 'utf-8')) as Partial<ServerVoterCatalog>;
      return {
        version: typeof parsed.version === 'number' && parsed.version > 0 ? parsed.version : 1,
        geoVersion:
          typeof parsed.geoVersion === 'number' && parsed.geoVersion >= 0 ? parsed.geoVersion : 0,
        geoCount: typeof parsed.geoCount === 'number' && parsed.geoCount >= 0 ? parsed.geoCount : 0,
        batches: Array.isArray(parsed.batches) ? parsed.batches : [],
      };
    }
  } catch {
    // Fallback to clean empty catalog
  }
  return { version: 1, geoVersion: 0, geoCount: 0, batches: [] };
}

let voterCatalog: ServerVoterCatalog = loadVoterCatalog();

function saveVoterCatalog(next: ServerVoterCatalog): void {
  voterCatalog = next;
  atomicWriteFileSync(VOTER_CATALOG_PATH, JSON.stringify(next, null, 2));
}

function readGzipJson<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const rawGz = fs.readFileSync(filePath);
    const jsonBuf = zlib.gunzipSync(rawGz);
    return JSON.parse(jsonBuf.toString('utf-8')) as T;
  } catch {
    return null;
  }
}

function writeGzipJson(filePath: string, payload: unknown): void {
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(payload), 'utf-8'), { level: 6 });
  atomicWriteFileSync(filePath, gz);
}

function sendPrecompressedJson(req: express.Request, res: express.Response, gzBuffer: Buffer): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (acceptEnc.includes('gzip')) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.send(gzBuffer);
    return;
  }
  res.send(zlib.gunzipSync(gzBuffer));
}

function findLocalAccessKey(code: string): StoredAccessKey | undefined {
  const target = code.trim().toUpperCase();
  return accessStore.accessKeys.find((k) => k.code.toUpperCase() === target);
}

const adminSessions = new Map<string, number>();
const activeKeyStreams = new Map<string, Set<express.Response>>();

function broadcastKeyRevoked(code: string, reason: string): void {
  const key = code.trim().toUpperCase();
  const listeners = activeKeyStreams.get(key);
  if (!listeners || listeners.size === 0) return;
  const payload = `data: ${JSON.stringify({ type: 'revoked', reason })}\n\n`;
  for (const streamRes of listeners) {
    try {
      if (!streamRes.writableEnded) {
        streamRes.write(payload);
        streamRes.end();
      }
    } catch {
      // Ignore already-closed sockets
    }
  }
  activeKeyStreams.delete(key);
}

function verifyAdminCredentials(username: string, password: string): boolean {
  const expectedUser = (process.env.ADMIN_USERNAME || DEFAULT_ADMIN_USER).trim().toLowerCase();
  const givenUser = username.trim().toLowerCase();
  const userBuf = Buffer.from(givenUser, 'utf-8');
  const expUserBuf = Buffer.from(expectedUser, 'utf-8');
  const userMatch =
    userBuf.length === expUserBuf.length && crypto.timingSafeEqual(userBuf, expUserBuf);
  if (!userMatch) return false;

  const envPass = process.env.ADMIN_PASSWORD;
  if (envPass && envPass.length > 0) {
    const pBuf = Buffer.from(password, 'utf-8');
    const eBuf = Buffer.from(envPass, 'utf-8');
    return pBuf.length === eBuf.length && crypto.timingSafeEqual(pBuf, eBuf);
  }

  const [salt, storedHex] = DEFAULT_ADMIN_SCRYPT.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [tok, exp] of adminSessions.entries()) {
    if (exp <= now) adminSessions.delete(tok);
  }
}

function extractBearerToken(req: express.Request): string {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return '';
  return auth.slice(7).trim();
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  cleanupExpiredSessions();
  const token = extractBearerToken(req);
  const exp = token ? adminSessions.get(token) : undefined;
  if (!exp || exp <= Date.now()) {
    res.status(401).json({ error: 'অ্যাডমিন লগইন সেশন শেষ হয়েছে। আবার লগইন করুন।' });
    return;
  }
  next();
}

// Voter data is personal: only a logged-in admin or an active, device-bound access key may read it
function requireVoterAccess(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  cleanupExpiredSessions();
  const token = extractBearerToken(req);
  if (token && adminSessions.has(token)) {
    next();
    return;
  }
  const code = String(req.headers['x-access-code'] || '').trim();
  const deviceCode = String(req.headers['x-device-code'] || '').trim().toUpperCase();
  const keyRec = code ? findLocalAccessKey(code) : undefined;
  if (
    !keyRec ||
    keyRec.revoked ||
    !deviceCode ||
    keyRec.boundDeviceId?.toUpperCase() !== deviceCode ||
    (typeof keyRec.expiresAt === 'number' && Date.now() >= keyRec.expiresAt)
  ) {
    res.status(401).json({ error: 'ভোটার তথ্য দেখতে সক্রিয় এক্সেস কি প্রয়োজন।' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '120mb' }));

  const ocrDistDir = path.resolve(__dirname, 'dist/ocr');
  const ocrPublicDir = path.resolve(__dirname, 'public/ocr');
  const activeOcrDir = isProduction && fs.existsSync(ocrDistDir) ? ocrDistDir : ocrPublicDir;
  if (fs.existsSync(activeOcrDir)) {
    app.use(
      '/ocr',
      express.static(activeOcrDir, {
        maxAge: '30d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.js')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          } else if (filePath.endsWith('.wasm')) {
            res.setHeader('Content-Type', 'application/wasm');
          } else if (filePath.endsWith('.gz')) {
            res.setHeader('Content-Type', 'application/octet-stream');
          }
        },
      })
    );
  }

  // Lets the Android APK (native/android) open the site full screen without a browser address bar
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.smvoter',
          sha256_cert_fingerprints: [
            'BA:83:A1:31:95:F3:9C:92:D7:6B:D0:59:C8:26:33:1D:A7:08:15:4E:D3:0B:2A:E4:6E:FC:3F:AD:5F:11:16:76',
          ],
        },
      },
    ]);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Public site settings (NEVER exposes accessKeys or private signing key)
  app.get('/api/public/settings', (_req, res) => {
    res.json({
      notice: accessStore.notice,
      bkashNumber: accessStore.bkashNumber,
      nagadNumber: accessStore.nagadNumber,
      whatsappNumber: accessStore.whatsappNumber,
      offlinePublicKey: accessStore.offlineKeyPair?.publicJwk || null,
      offlinePublicKeys: accessStore.offlineKeyPair?.publicJwk ? [accessStore.offlineKeyPair.publicJwk] : [],
      serverTime: Date.now(),
    });
  });

  // Gzip-compressed Voter & Geo Catalog endpoints (admin or active access key only)
  app.get('/api/public/voter-catalog', requireVoterAccess, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(voterCatalog);
  });

  app.get('/api/public/voter-batches/:batchId', requireVoterAccess, (req, res) => {
    const safeId = sanitizeServerId(String(req.params.batchId || ''), '');
    if (!safeId) {
      res.status(400).json({ error: 'Invalid batch ID' });
      return;
    }
    const batchFile = path.join(VOTER_BATCHES_DIR, `${safeId}.json.gz`);
    if (!fs.existsSync(batchFile)) {
      res.status(404).json({ error: 'Batch not found' });
      return;
    }
    sendPrecompressedJson(req, res, fs.readFileSync(batchFile));
  });

  app.get('/api/public/geo-overrides', requireVoterAccess, (req, res) => {
    if (!fs.existsSync(GEO_OVERRIDES_GZ_PATH)) {
      res.json({ version: voterCatalog.geoVersion, entries: [] });
      return;
    }
    sendPrecompressedJson(req, res, fs.readFileSync(GEO_OVERRIDES_GZ_PATH));
  });

  // Single-device access key activation (requires internet/server reachability)
  app.post('/api/access/activate', (req, res) => {
    const body = req.body as { code?: unknown; deviceCode?: unknown };
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const deviceCode = typeof body.deviceCode === 'string' ? body.deviceCode.trim() : '';

    if (!code || code.length > 64) {
      res.status(400).json({ ok: false, error: 'অনুগ্রহ করে সঠিক এক্সেস কি লিখুন।' });
      return;
    }
    if (!deviceCode || deviceCode.length > 80) {
      res.status(400).json({ ok: false, error: 'ডিভাইস আইডি পাওয়া যায়নি।' });
      return;
    }

    const found = findLocalAccessKey(code);
    const keyRec = found && !found.revoked ? found : undefined;
    if (!keyRec) {
      res.status(404).json({ ok: false, error: 'এক্সেস কি সঠিক নয় অথবা বাতিল করা হয়েছে।' });
      return;
    }

    const now = Date.now();
    if (keyRec.boundDeviceId) {
      if (keyRec.boundDeviceId !== deviceCode) {
        res.status(403).json({
          ok: false,
          error:
            'এই এক্সেস কি-টি ইতিমধ্যে অন্য একটি ডিভাইসে ব্যবহৃত হয়েছে। একটি কি দিয়ে শুধুমাত্র একটি ডিভাইস বা ওয়েবসাইটেই প্রবেশ করা যাবে।',
        });
        return;
      }
      if (keyRec.expiresAt !== null && keyRec.expiresAt !== undefined && now >= keyRec.expiresAt) {
        res.status(403).json({
          ok: false,
          error: 'এই এক্সেস কি-টির মেয়াদ শেষ হয়ে গেছে। নতুন কি নিন।',
        });
        return;
      }
      if (!keyRec.activatedAt) {
        // First activation for a pre-bound offline/online key: start timer now
        keyRec.activatedAt = now;
        keyRec.expiresAt = keyRec.durationMs ? now + keyRec.durationMs : null;
        saveStore(accessStore);
      }
      res.json({
        ok: true,
        code: keyRec.code,
        durationLabel: keyRec.durationLabel,
        durationMs: keyRec.durationMs ?? null,
        activatedAt: keyRec.activatedAt || now,
        expiresAt: keyRec.expiresAt ?? null,
        serverTime: now,
      });
      return;
    }

    // First-time activation: bind permanently to this device & start duration countdown
    keyRec.boundDeviceId = deviceCode;
    keyRec.activatedAt = now;
    keyRec.expiresAt = keyRec.durationMs ? now + keyRec.durationMs : null;
    saveStore(accessStore);

    res.json({
      ok: true,
      code: keyRec.code,
      durationLabel: keyRec.durationLabel,
      durationMs: keyRec.durationMs ?? null,
      activatedAt: keyRec.activatedAt,
      expiresAt: keyRec.expiresAt,
      serverTime: now,
    });
  });

  // Periodic/startup verification for an active device key
  app.post('/api/access/verify', (req, res) => {
    const body = req.body as { code?: unknown; deviceCode?: unknown };
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const deviceCode = typeof body.deviceCode === 'string' ? body.deviceCode.trim() : '';

    if (!code || !deviceCode) {
      res.json({ valid: false, reason: 'missing' });
      return;
    }

    const keyRec = findLocalAccessKey(code);
    if (!keyRec) {
      res.json({ valid: false, reason: 'not_found' });
      return;
    }
    if (keyRec.revoked) {
      res.json({ valid: false, reason: 'revoked' });
      return;
    }
    if (!keyRec.boundDeviceId) {
      // Recovered from Firestore before device binding persisted back to cloud; bind now on verify
      keyRec.boundDeviceId = deviceCode;
      if (!keyRec.activatedAt) {
        const nowBind = Date.now();
        keyRec.activatedAt = nowBind;
        keyRec.expiresAt = keyRec.durationMs ? nowBind + keyRec.durationMs : null;
      }
      saveStore(accessStore);
    } else if (keyRec.boundDeviceId !== deviceCode) {
      res.json({ valid: false, reason: 'device_mismatch' });
      return;
    }
    const now = Date.now();
    if (keyRec.expiresAt !== null && keyRec.expiresAt !== undefined && now >= keyRec.expiresAt) {
      res.json({ valid: false, reason: 'expired' });
      return;
    }
    res.json({
      valid: true,
      expiresAt: keyRec.expiresAt ?? null,
      durationLabel: keyRec.durationLabel,
      durationMs: keyRec.durationMs ?? null,
      activatedAt: keyRec.activatedAt ?? null,
      serverTime: now,
    });
  });

  // Real-time SSE stream so deleting/revoking a key immediately restarts the connected device
  app.get('/api/access/events', async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase().slice(0, 64) : '';
    const deviceCode =
      typeof req.query.deviceCode === 'string' ? req.query.deviceCode.trim().toUpperCase().slice(0, 80) : '';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const sendAndClose = (reason: string) => {
      try {
        res.write(`data: ${JSON.stringify({ type: 'revoked', reason })}\n\n`);
        res.end();
      } catch {
        // ignore
      }
    };

    if (!code || !deviceCode) {
      sendAndClose('missing');
      return;
    }

    const keyRec = findLocalAccessKey(code);
    if (!keyRec) {
      sendAndClose('not_found');
      return;
    }
    if (keyRec.revoked) {
      sendAndClose('revoked');
      return;
    }
    if (!keyRec.boundDeviceId) {
      keyRec.boundDeviceId = deviceCode;
      if (!keyRec.activatedAt) {
        const nowBind = Date.now();
        keyRec.activatedAt = nowBind;
        keyRec.expiresAt = keyRec.durationMs ? nowBind + keyRec.durationMs : null;
      }
      saveStore(accessStore);
    } else if (keyRec.boundDeviceId.toUpperCase() !== deviceCode) {
      sendAndClose('device_mismatch');
      return;
    }
    if (keyRec.expiresAt !== null && keyRec.expiresAt !== undefined && Date.now() >= keyRec.expiresAt) {
      sendAndClose('expired');
      return;
    }

    let set = activeKeyStreams.get(code);
    if (!set) {
      set = new Set<express.Response>();
      activeKeyStreams.set(code, set);
    }
    set.add(res);

    res.write(`data: ${JSON.stringify({ type: 'ok', serverTime: Date.now() })}\n\n`);
    const heartbeat = setInterval(() => {
      try {
        if (!res.writableEnded) {
          res.write(': ping\n\n');
        }
      } catch {
        clearInterval(heartbeat);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      const bucket = activeKeyStreams.get(code);
      if (bucket) {
        bucket.delete(res);
        if (bucket.size === 0) activeKeyStreams.delete(code);
      }
    });
  });

  // Admin Login / Logout
  app.post('/api/admin/login', (req, res) => {
    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'ইউজারনেম ও পাসওয়ার্ড লিখুন।' });
      return;
    }
    if (!verifyAdminCredentials(username, password)) {
      res.status(401).json({ error: 'ভুল অ্যাডমিন নাম বা পাসওয়ার্ড।' });
      return;
    }
    cleanupExpiredSessions();
    const token = crypto.randomBytes(32).toString('hex');
    adminSessions.set(token, Date.now() + ADMIN_SESSION_TTL_MS);
    res.json({ ok: true, token });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ ok: true });
  });

  // Protected Admin Settings & Keys endpoints
  app.get('/api/admin/state', requireAdminAuth, (_req, res) => {
    res.json({
      ...sanitizePublicAdminState(accessStore),
      offlinePublicKey: accessStore.offlineKeyPair?.publicJwk || null,
    });
  });

  // Protected Admin Voter & Geo Server Storage (Gzip on disk, unlimited batches/records)
  app.post('/api/admin/voter-batches', requireAdminAuth, (req, res) => {
    const body = req.body as { meta?: Partial<ServerBatchMeta>; records?: unknown[] };
    const meta = body?.meta;
    const records = Array.isArray(body?.records) ? body.records : [];
    if (!meta || !meta.id || records.length === 0) {
      res.status(400).json({ error: 'ব্যাচ মেটাডাটা বা ভোটার তালিকা খালি।' });
      return;
    }

    const safeId = sanitizeServerId(meta.id, 'batch');
    const cleanMeta: ServerBatchMeta = {
      id: safeId,
      fileName: String(meta.fileName || 'voters.csv').slice(0, 240),
      uploadedAt: Math.round(Number(meta.uploadedAt) || Date.now()),
      recordCount: records.length,
      chunkCount: 1,
      seatId: String(meta.seatId || 'unknown').slice(0, 80),
      seatLabel: String(meta.seatLabel || meta.seatId || 'unknown').slice(0, 120),
      district: String(meta.district || 'অজানা').slice(0, 80),
      upazila: String(meta.upazila || '').slice(0, 120),
      union: String(meta.union || '').slice(0, 120),
      ...(meta.wardSummary ? { wardSummary: String(meta.wardSummary).slice(0, 80) } : {}),
    };

    try {
      const batchFile = path.join(VOTER_BATCHES_DIR, `${safeId}.json.gz`);
      writeGzipJson(batchFile, { meta: cleanMeta, records });

      const nextBatches = [
        cleanMeta,
        ...voterCatalog.batches.filter((b) => b.id !== safeId),
      ].sort((a, b) => b.uploadedAt - a.uploadedAt);

      saveVoterCatalog({
        ...voterCatalog,
        version: voterCatalog.version + 1,
        batches: nextBatches,
      });
      res.json({ ok: true, id: safeId, version: voterCatalog.version });
    } catch {
      res.status(500).json({ error: 'সার্ভারে ভোটার ব্যাচ সংরক্ষণ করা যায়নি।' });
    }
  });

  app.delete('/api/admin/voter-batches/:batchId', requireAdminAuth, (req, res) => {
    const safeId = sanitizeServerId(String(req.params.batchId || ''), '');
    if (!safeId) {
      res.status(400).json({ error: 'Invalid batch ID' });
      return;
    }
    try {
      const batchFile = path.join(VOTER_BATCHES_DIR, `${safeId}.json.gz`);
      if (fs.existsSync(batchFile)) fs.unlinkSync(batchFile);
      saveVoterCatalog({
        ...voterCatalog,
        version: voterCatalog.version + 1,
        batches: voterCatalog.batches.filter((b) => b.id !== safeId),
      });
      res.json({ ok: true, version: voterCatalog.version });
    } catch {
      res.status(500).json({ error: 'সার্ভার থেকে ব্যাচ মুছে ফেলা যায়নি।' });
    }
  });

  app.post('/api/admin/geo-overrides', requireAdminAuth, (req, res) => {
    const body = req.body as { entries?: ServerGeoEntry[] };
    const incoming = Array.isArray(body?.entries) ? body.entries : [];
    const cleaned = incoming
      .filter((e) => e && e.district && e.upazila)
      .map((e) => ({
        district: String(e.district).trim(),
        upazila: String(e.upazila).trim(),
        union: String(e.union || '').trim(),
        area: String(e.area || '').trim(),
        postcode: String(e.postcode || '').trim(),
      }));
    if (cleaned.length === 0) {
      res.json({ ok: true, count: voterCatalog.geoCount, geoVersion: voterCatalog.geoVersion });
      return;
    }

    try {
      const existingData = readGzipJson<{ version?: number; entries?: ServerGeoEntry[] }>(
        GEO_OVERRIDES_GZ_PATH
      );
      const map = new Map<string, ServerGeoEntry>();
      if (Array.isArray(existingData?.entries)) {
        for (const e of existingData.entries) {
          if (!e?.district || !e?.upazila) continue;
          map.set(`${e.district}|${e.upazila}|${e.union || ''}|${e.area || ''}`, e);
        }
      }
      let added = 0;
      for (const e of cleaned) {
        const key = `${e.district}|${e.upazila}|${e.union || ''}|${e.area || ''}`;
        if (!map.has(key)) added++;
        map.set(key, e);
      }
      const merged = [...map.values()];
      const nextGeoVer = added > 0 ? voterCatalog.geoVersion + 1 : Math.max(1, voterCatalog.geoVersion);
      writeGzipJson(GEO_OVERRIDES_GZ_PATH, { version: nextGeoVer, entries: merged });
      saveVoterCatalog({
        ...voterCatalog,
        geoVersion: nextGeoVer,
        geoCount: merged.length,
      });
      res.json({ ok: true, count: merged.length, geoVersion: nextGeoVer });
    } catch {
      res.status(500).json({ error: 'সার্ভারে এলাকা ডাটা সেভ করা যায়নি।' });
    }
  });

  app.delete('/api/admin/voter-data', requireAdminAuth, (_req, res) => {
    try {
      if (fs.existsSync(VOTER_BATCHES_DIR)) {
        for (const f of fs.readdirSync(VOTER_BATCHES_DIR)) {
          fs.unlinkSync(path.join(VOTER_BATCHES_DIR, f));
        }
      }
      if (fs.existsSync(GEO_OVERRIDES_GZ_PATH)) {
        fs.unlinkSync(GEO_OVERRIDES_GZ_PATH);
      }
      saveVoterCatalog({
        version: voterCatalog.version + 1,
        geoVersion: voterCatalog.geoVersion + 1,
        geoCount: 0,
        batches: [],
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'সার্ভারের সব ডাটা মুছে ফেলা যায়নি।' });
    }
  });

  // Merge cloud-recovered keys into server runtime store (e.g. after container restart)
  app.post('/api/admin/keys/import', requireAdminAuth, (req, res) => {
    const body = req.body as { keys?: unknown };
    const incoming = Array.isArray(body.keys) ? (body.keys as StoredAccessKey[]) : [];
    const byCode = new Map<string, StoredAccessKey>();
    for (const k of accessStore.accessKeys) {
      byCode.set(k.code.toUpperCase(), k);
    }
    for (const k of incoming) {
      if (!k || typeof k.code !== 'string') continue;
      const code = k.code.trim().toUpperCase();
      if (!code) continue;
      const local = byCode.get(code);
      if (!local) {
        byCode.set(code, { ...k, code });
      } else {
        // Keep whichever has active device binding or newer expiry
        byCode.set(code, {
          ...k,
          ...local,
          boundDeviceId: local.boundDeviceId || k.boundDeviceId,
          activatedAt: local.activatedAt || k.activatedAt,
          expiresAt: local.expiresAt ?? k.expiresAt,
          offlineToken: local.offlineToken || k.offlineToken,
          revoked: Boolean(local.revoked || k.revoked),
        });
      }
    }
    accessStore = {
      ...accessStore,
      accessKeys: [...byCode.values()].sort((a, b) => b.createdAt - a.createdAt),
    };
    saveStore(accessStore);
    res.json({ ok: true, accessKeys: accessStore.accessKeys });
  });

  app.put('/api/admin/settings', requireAdminAuth, (req, res) => {
    const body = req.body as {
      notice?: { enabled?: unknown; text?: unknown };
      bkashNumber?: unknown;
      nagadNumber?: unknown;
      whatsappNumber?: unknown;
    };
    const nextNotice = {
      enabled: Boolean(body.notice?.enabled),
      text: typeof body.notice?.text === 'string' ? body.notice.text.trim().slice(0, 400) : '',
    };
    const cleanPhone = (val: unknown, fallback: string) => {
      if (typeof val !== 'string') return fallback;
      const digits = val.replace(/[^\d+]/g, '').trim();
      return digits.length >= 6 && digits.length <= 16 ? digits : fallback;
    };

    accessStore = {
      ...accessStore,
      notice: nextNotice,
      bkashNumber: cleanPhone(body.bkashNumber, accessStore.bkashNumber),
      nagadNumber: cleanPhone(body.nagadNumber, accessStore.nagadNumber),
      whatsappNumber: cleanPhone(body.whatsappNumber, accessStore.whatsappNumber),
    };
    saveStore(accessStore);
    res.json(sanitizePublicAdminState(accessStore));
  });

  app.post('/api/admin/keys', requireAdminAuth, (req, res) => {
    const body = req.body as {
      code?: unknown;
      durationLabel?: unknown;
      durationMs?: unknown;
      targetDeviceId?: unknown;
    };
    const manual =
      typeof body.code === 'string'
        ? body.code
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9-]/g, '')
            .slice(0, 32)
        : '';
    const code =
      manual ||
      `SM-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;

    const durationLabel =
      typeof body.durationLabel === 'string' && body.durationLabel.trim()
        ? body.durationLabel.trim().slice(0, 40)
        : '১ দিন';
    const maxDurationMs = 10 * 365 * 24 * 60 * 60 * 1000;
    const durationMs =
      body.durationMs === null
        ? null
        : typeof body.durationMs === 'number' &&
          Number.isFinite(body.durationMs) &&
          body.durationMs >= 60 * 1000 &&
          body.durationMs <= maxDurationMs
        ? Math.round(body.durationMs)
        : 24 * 60 * 60 * 1000;

    const targetDeviceId =
      typeof body.targetDeviceId === 'string'
        ? body.targetDeviceId.trim().toUpperCase().slice(0, 80)
        : '';
    const createdAt = Date.now();
    const offlineToken =
      targetDeviceId && accessStore.offlineKeyPair
        ? signOfflineToken(accessStore.offlineKeyPair, {
            c: code,
            d: targetDeviceId,
            m: durationMs,
            l: durationLabel,
            i: createdAt,
          })
        : undefined;

    const newRec: StoredAccessKey = {
      code,
      durationLabel,
      durationMs,
      createdAt,
      ...(targetDeviceId ? { boundDeviceId: targetDeviceId, offlineToken } : {}),
    };
    const replaced = accessStore.accessKeys.some((k) => k.code.toUpperCase() === code);
    accessStore = {
      ...accessStore,
      accessKeys: [newRec, ...accessStore.accessKeys.filter((k) => k.code.toUpperCase() !== code)],
    };
    saveStore(accessStore);
    if (replaced) {
      broadcastKeyRevoked(code, 'replaced');
    }
    res.json({ ok: true, key: newRec, accessKeys: accessStore.accessKeys });
  });

  app.delete('/api/admin/keys/:code', requireAdminAuth, (req, res) => {
    const target = String(req.params.code || '').trim().toUpperCase();
    accessStore = {
      ...accessStore,
      accessKeys: accessStore.accessKeys.filter((k) => k.code.toUpperCase() !== target),
    };
    saveStore(accessStore);
    broadcastKeyRevoked(target, 'deleted');
    res.json({ ok: true, accessKeys: accessStore.accessKeys });
  });

  app.post('/api/parse-voter-pdf', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। অনুগ্রহ করে Settings > Secrets প্যানেল চেক করুন।',
      });
      return;
    }
    const item = sanitizeImageItem(req.body as Record<string, unknown>, 1);
    if (!item) {
      res.status(400).json({ error: 'সঠিক পেজ ইমেজ পাওয়া যায়নি।' });
      return;
    }
    const speedMode: 'fast' | 'accurate' =
      (req.body as { speedMode?: unknown })?.speedMode === 'accurate' ? 'accurate' : 'fast';

    try {
      const { map, fallbackUsed } = await callGeminiGroup([item], speedMode);
      const data = map.get(item.pageNumber) || { header: emptyHeader(), voters: [] };
      res.json({ ...data, fallbackUsed });
    } catch (err) {
      const { status, message } = parseErrorStatus(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/parse-voter-pdf-batch', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। অনুগ্রহ করে Settings > Secrets প্যানেল চেক করুন।',
      });
      return;
    }

    const body = req.body as {
      pages?: unknown;
      speedMode?: unknown;
      groupSize?: unknown;
    };
    const rawPages = Array.isArray(body.pages) ? body.pages : [];
    const items: InputPageItem[] = [];
    for (let i = 0; i < rawPages.length; i++) {
      const cleaned = sanitizeImageItem(rawPages[i] as Record<string, unknown>, i + 1);
      if (cleaned) items.push(cleaned);
    }
    if (items.length === 0) {
      res.status(400).json({ error: 'কোনো বৈধ পেজ ইমেজ পাওয়া যায়নি।' });
      return;
    }

    const speedMode: 'fast' | 'accurate' = body.speedMode === 'accurate' ? 'accurate' : 'fast';
    const groupSize =
      typeof body.groupSize === 'number' && body.groupSize >= 1 && body.groupSize <= 4
        ? Math.round(body.groupSize)
        : speedMode === 'fast'
        ? 2
        : 1;

    const groups: InputPageItem[][] = [];
    for (let i = 0; i < items.length; i += groupSize) {
      groups.push(items.slice(i, i + groupSize));
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let aborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        aborted = true;
      }
    });

    const emit = (payload: Record<string, unknown>) => {
      if (!aborted && !res.writableEnded) {
        res.write(JSON.stringify(payload) + '\n');
      }
    };

    const maxWorkers = Math.min(speedMode === 'fast' ? 6 : 2, groups.length);
    let nextGroupIdx = 0;

    const runGroupWorker = async () => {
      while (!aborted) {
        const myIdx = nextGroupIdx++;
        if (myIdx >= groups.length) break;
        const group = groups[myIdx];

        try {
          const { map, fallbackUsed } = await callGeminiGroup(group, speedMode);
          for (const it of group) {
            const pg = map.get(it.pageNumber) || { header: emptyHeader(), voters: [] };
            emit({
              pageNumber: it.pageNumber,
              ok: true,
              fallbackUsed,
              header: pg.header,
              voters: pg.voters,
            });
          }
        } catch (err) {
          const { message } = parseErrorStatus(err);
          for (const it of group) {
            emit({
              pageNumber: it.pageNumber,
              ok: false,
              error: message,
            });
          }
        }
      }
    };

    await Promise.all(Array.from({ length: maxWorkers }, () => runGroupWorker()));
    if (!aborted && !res.writableEnded) {
      res.end();
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });

    // Prevent Vite's injected client from opening a failing WS to :24678 when HMR is disabled,
    // while keeping updateStyle/removeStyle/createHotContext intact for CSS and React modules.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const mod = await vite.transformRequest('/@vite/client');
        if (!mod?.code) return next();
        const patched = mod.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in preview */ void 0;'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SM Voter Search server running on http://localhost:${PORT}`);
  });
}

void startServer();
