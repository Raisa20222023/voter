import rawBdGeo from '../data/bdGeo.json';
import rawBdPostcodes from '../data/bdPostcodes.json';
import { toEnDigits } from './bengali';

type BdGeoMap = Record<string, Record<string, string[]>>;
type BdPostcodeMap = Record<
  string,
  { defaultCode: string; areas: Array<{ thana: string; name: string; code: string }> }
>;

const BD_GEO = rawBdGeo as BdGeoMap;
const BD_POSTCODES = rawBdPostcodes as BdPostcodeMap;
const BD_DISTRICTS = Object.keys(BD_GEO);

export interface ParsedHeader {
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

export interface ParsedVoter {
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

export function emptyHeader(): ParsedHeader {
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

const DATE_RE = /(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/;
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

export function canonicalBn(s: string): string {
  return s
    .normalize('NFC')
    .replace(/\u09A1\u09BC/g, 'ড়')
    .replace(/\u09A2\u09BC/g, 'ঢ়')
    .replace(/\u09AF\u09BC/g, 'য়')
    .replace(/\u09DC/g, 'ড়')
    .replace(/\u09DD/g, 'ঢ়')
    .replace(/\u09DF/g, 'য়');
}

export function normalizeBnCompare(s: string): string {
  return canonicalBn(s)
    .replace(/[\s,।.\-–_()（）:ঃ|]/g, '')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ণ/g, 'ন')
    .replace(/ঁ/g, '')
    .trim();
}

export function normalizeWardNumber(raw: string): string {
  const ascii = toEnDigits(String(raw || '')).trim();
  if (!ascii) return '';
  const m = ascii.match(/([0-9]{1,2})/);
  if (!m) return '';
  const n = Number.parseInt(m[1], 10);
  if (!Number.isFinite(n) || n <= 0 || n > 99) return '';
  return String(n);
}

export function normalizeHeaderKeywords(raw: string): string {
  return canonicalBn(raw)
    .replace(/\r/g, '')
    .replace(/মিহলা/g, 'মহিলা')
    .replace(/উপেজলা|উপজলা/g, 'উপজেলা')
    .replace(/ইভিনয়ন|ইউিনয়ন|ইউনিয়ণ/g, 'ইউনিয়ন')
    .replace(
      /(?:ওর্[যয়]াড|ও[যয়]ার্ড[া-ৌ]?|ও[যয়]া[র]?[্]?[ডড়][া-ৌ\u09CD\u09B0]*|ও[যয়]ারড|ও[যয়]াডর্)/g,
      'ওয়ার্ড'
    )
    .replace(/নম্বার/g, 'নম্বর')
    .replace(/টণাদপুর|চঁ[ণন]?াদপুর|চাদপুর/g, 'চাঁদপুর')
    .replace(/এনোয়ত/g, 'এনায়েত')
    .replace(/(?:পা|পো)[$ঃ\s]*কাড|পোস্ট\s*কোড/g, 'পোস্ট কোড')
    .replace(/ভাটার\s*এলাকার/g, 'ভোটার এলাকার')
    .replace(/অ[ঃলঙু]{1,2}\s*[:ঃ]/g, 'অঞ্চল :')
    .replace(/[।|]?\s*জেলা\s*[:ঃ]|জলা\s*[:ঃ]/g, ' জেলা : ')
    .replace(/\s+/g, ' ')
    .trim();
}

const COMPOUND_UNION_WARD_LABEL_RE =
  /(?:ইউনিয়ন|সিটি\s*কর্পোরেশন|সিটি\s*কর্পো\.?|পৌরসভা|ক্যান্ট\.?\s*বোর্ড)(?:\s*\/\s*(?:ওয়ার্ড|ইউনিয়ন|পৌরসভা|সিটি[^:\n]{0,25}|ক্যান্ট[^:\n]{0,25}))+\s*(?:\([^)\n]{1,40}\))?\s*[:ঃ]?/g;

/**
 * Extracts ward number from EC voter-list header text while preventing
 * "ইউনিয়ন/ওয়ার্ড(/পৌরসভা) : ১নং ..." compound labels from hijacking the ward regex.
 */
export function extractWardFromHeaderText(rawText: string): string {
  const norm = toEnDigits(normalizeHeaderKeywords(rawText));
  // Neutralize compound labels like "ইউনিয়ন/ওয়ার্ড/পৌরসভা : ১নং কাকারা" so union's "১নং" never steals ward
  const cleaned = norm.replace(COMPOUND_UNION_WARD_LABEL_RE, 'ইউনিয়ন :');

  const patterns: RegExp[] = [
    /ওয়ার্ড\s*(?:নম্বর|নং)\.?\s*(?:\([^)\n]{1,65}[)\]]?)?\s*[:ঃ\-=.\s]*([0-9]{1,2})(?!\d)/,
    /ওয়ার্ড\s*(?:\([^)\n]{1,65}[)\]]?)?\s*(?:নম্বর|নং)\.?\s*[:ঃ\-=.\s]*([0-9]{1,2})(?!\d)/,
    /ওয়ার্ড\s*(?:\([^)\n]{1,65}[)\]]?)?\s*[:ঃ\-=]\s*([0-9]{1,2})(?!\d)/,
    /(?:^|[\s,।|(\[])([0-9]{1,2})\s*(?:নং|নম্বর)\.?\s*ওয়ার্ড(?=$|[\s,।|)\]])/,
    /ward\s*(?:no\.?|number|#)?\s*[:ঃ\-=.\s]*([0-9]{1,2})(?!\d)/i,
  ];

  for (const re of patterns) {
    const m = cleaned.match(re);
    if (m?.[1]) {
      const val = normalizeWardNumber(m[1]);
      if (val) return val;
    }
  }
  return '';
}

/**
 * Extracts explicit ward number from a voter address, union string, cell, or filename
 * (only matches when an explicit ward/wd keyword is adjacent to digits).
 */
export function extractWardFromContext(rawText: string): string {
  const norm = toEnDigits(normalizeHeaderKeywords(rawText));
  if (!norm) return '';

  const cleaned = norm.replace(COMPOUND_UNION_WARD_LABEL_RE, 'ইউনিয়ন :');

  const patterns: RegExp[] = [
    /(?:ওয়ার্ড|ward|wd)\s*(?:নং|নম্বর|নং\.|no\.?|number|#)?\s*(?:\([^)\n]{1,50}\))?\s*[:ঃ\-_=.\s(\[]*([0-9]{1,2})(?!\d)/i,
    /(?:^|[\s,।|_\-/(\[])([0-9]{1,2})\s*[-_.\s]*(?:নং|নম্বর|no\.?|nd|rd|th)?\s*[-_.\s]*(?:ওয়ার্ড|ward)(?=$|[\s,।|_\-.)\]])/i,
    /(?:^|[_\-\s/(\[])w[-_]?([0-9]{1,2})(?=$|[_\-\s.)\]])/i,
  ];

  for (const re of patterns) {
    const m = cleaned.match(re);
    if (m?.[1]) {
      const val = normalizeWardNumber(m[1]);
      if (val) return val;
    }
  }
  return '';
}

/**
 * Extracts ward number from an uploaded file or Excel sheet name, handling:
 * - explicit ward keywords: "ward_2.csv", "ওয়ার্ড(৩).xlsx", "W-4.csv", "২নং_ওয়ার্ড.csv"
 * - standalone or trailing ward numbers: "2.csv", "03.xlsx", "কাকারা-২.csv", "kakara_04_male.csv", "২নং.csv"
 * while avoiding confusion with years (2024/2025), 3+ digit codes, or district seats like "ঢাকা-১".
 */
export function extractWardFromFilename(fileName: string): string {
  const baseName = String(fileName || '')
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .trim();
  if (!baseName) return '';

  const explicit = extractWardFromContext(baseName);
  if (explicit) return explicit;

  let stripped = toEnDigits(normalizeHeaderKeywords(baseName))
    .replace(/\b(?:19|20)\d{2}\b/g, ' ')
    .replace(/[0-9]{3,}/g, ' ')
    .replace(/\b(?:sheet|table|page|part|file|copy|list|voters?|export)\s*[-_#()]?\s*[0-9]{1,3}\)?/gi, ' ')
    .replace(
      /[0-9]{1,2}\s*(?:নং|নম্বর|no\.?)?\s*(?:ইউনিয়ন|উপজেলা|থানা|আসন|সিট|পাতা|পেজ|page|part|কপি)/gi,
      ' '
    );

  for (const dName of BD_DISTRICTS) {
    const normD = toEnDigits(normalizeHeaderKeywords(dName));
    if (normD && stripped.includes(normD)) {
      const esc = normD.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      stripped = stripped.replace(new RegExp(`${esc}\\s*[-_]?\\s*[0-9]{1,2}(?!\\d)`, 'g'), ' ');
    }
  }

  const whole = stripped.match(/^\s*0*([1-9]|[12][0-9]|30)\s*(?:নং|নম্বর|no\.?)?\s*$/i);
  if (whole?.[1]) return String(Number.parseInt(whole[1], 10));

  const candidates: string[] = [];
  const tokenRe = /(?:^|[\s_\-/(\[])0*([1-9]|[12][0-9]|30)(?:\s*(?:নং|নম্বর|no\.?))?(?=$|[\s_\-.)\]])/gi;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(stripped)) !== null) {
    const val = normalizeWardNumber(match[1]);
    if (val) candidates.push(val);
  }
  return candidates.length > 0 ? candidates[candidates.length - 1] : '';
}

function bnConsonantSkeleton(s: string): string {
  return normalizeBnCompare(s).replace(/[\u09BE-\u09CC\u09D7\u09BC\u09CD]/g, '');
}

function charMultisetKey(s: string): string {
  return [...s].sort().join('');
}

function editDistance(a: string, b: string, maxLimit = 4): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxLimit) return 99;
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

export function matchClosePlaceName(segment: string, refs: string[], allowSkeleton = false): string {
  const trimmed = canonicalBn(segment.trim());
  if (!trimmed || trimmed.length < 3) return trimmed;
  if (/(?:বাড়ি|বাড়ী|বাসা|ভবন|মঞ্জিল|কটেজ|হাউজ)/.test(trimmed)) return trimmed;

  const segCompact = normalizeBnCompare(trimmed);
  const segSorted = charMultisetKey(segCompact);
  const segSkel = bnConsonantSkeleton(trimmed);
  const dirMatch = trimmed.match(/^(উঃ|দঃ|পূঃ|পঃ|উত্তর|দক্ষিণ|পূর্ব|পশ্চিম)\s+(.+)$/);

  let bestSkeletonMatch = '';
  let bestSkeletonDist = 99;

  for (const rawRef of refs) {
    const ref = canonicalBn(rawRef.trim());
    const refDisplay = ref.replace(/[()（）]/g, '').trim();
    if (!refDisplay || refDisplay.length < 3) continue;

    const refCompact = normalizeBnCompare(ref);
    if (segCompact === refCompact) return ref;

    const dist = editDistance(segCompact, refCompact, 3);
    if (refCompact.length >= 4 && dist === 1) return ref;
    if (refCompact.length >= 5 && dist === 2) {
      const sameChars = segSorted === charMultisetKey(refCompact);
      const closeSameStart =
        Math.abs(segCompact.length - refCompact.length) <= 1 && segCompact[0] === refCompact[0];
      if (sameChars || closeSameStart) return ref;
    }

    const segWords = trimmed.split(/\s+/);
    const refWords = refDisplay.split(/\s+/);
    if (segWords.length === refWords.length && segWords.length >= 2) {
      let allClose = true;
      let exactCount = 0;
      for (let i = 0; i < segWords.length; i++) {
        if (normalizeBnCompare(segWords[i]) === normalizeBnCompare(refWords[i])) {
          exactCount++;
          continue;
        }
        const wd = editDistance(normalizeBnCompare(segWords[i]), normalizeBnCompare(refWords[i]), 3);
        const sameWordChars =
          charMultisetKey(normalizeBnCompare(segWords[i])) ===
          charMultisetKey(normalizeBnCompare(refWords[i]));
        if (!(wd === 1 || (wd === 2 && sameWordChars && segWords[i].length >= 4))) {
          allClose = false;
          break;
        }
      }
      if (allClose && exactCount >= 1) return ref;
    }

    if (dirMatch) {
      const prefix = dirMatch[1];
      const rest = dirMatch[2].trim();
      const refStripped = refDisplay
        .replace(/^(?:উঃ|দঃ|পূঃ|পঃ|উত্তর|দক্ষিণ|পূর্ব|পশ্চিম)\s+/, '')
        .trim();
      if (rest.length >= 4 && refStripped.length >= 4) {
        const rd = editDistance(normalizeBnCompare(rest), normalizeBnCompare(refStripped), 3);
        if (
          rd === 1 ||
          (rd === 2 &&
            charMultisetKey(normalizeBnCompare(rest)) ===
              charMultisetKey(normalizeBnCompare(refStripped)))
        ) {
          return `${prefix} ${refStripped}`;
        }
      }
    }

    if (allowSkeleton && segSkel.length >= 4) {
      const refSkel = bnConsonantSkeleton(ref);
      const sd = editDistance(segSkel, refSkel, 2);
      if (sd <= 1 && sd < bestSkeletonDist && Math.abs(segSkel.length - refSkel.length) <= 1) {
        bestSkeletonDist = sd;
        bestSkeletonMatch = ref;
      }
    }
  }

  return bestSkeletonMatch || trimmed;
}

export function correctHeaderWithBdGeo(header: ParsedHeader): void {
  if (BD_DISTRICTS.length === 0) return;

  const stripSuffix = (s: string) =>
    canonicalBn(s)
      .replace(/\s*(?:ইউনিয়ন\s*পরিষদ|ইউনিয়ন|ইউপি|উপজেলা|থানা|জেলা)\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  // Rescue case where OCR/PDF merged "ইউনিয়ন/ওয়ার্ড : ..." into header.upazila
  if (header.upazila) {
    const normUpz = canonicalBn(header.upazila);
    const leakedSplit = normUpz.match(
      /^(.+?)\s+(?:ইউনিয়ন(?:\s*\/\s*(?:ওয়ার্ড|পৌরসভা|ক্যান্ট[^:ঃ]*)|\s*পরিষদ)?|ইউপি)\s*[:ঃ]?\s*(.*)$/
    );
    if (leakedSplit) {
      header.upazila = leakedSplit[1].trim();
      if (!header.union && leakedSplit[2]?.trim()) {
        header.union = leakedSplit[2]
          .replace(/\s*(?:ওয়ার্ড|ডাকঘর|পোস্ট).*$/, '')
          .trim();
      }
    }
  }

  if (header.district) {
    const matchedDist = matchClosePlaceName(stripSuffix(header.district), BD_DISTRICTS, true);
    if (matchedDist && BD_GEO[matchedDist]) {
      header.district = matchedDist;
    }
  }

  if (header.upazila) {
    const cleanedUpz = stripSuffix(header.upazila);
    const distKey = header.district && BD_GEO[header.district] ? header.district : '';
    const candidateUpazilas = distKey
      ? Object.keys(BD_GEO[distKey])
      : BD_DISTRICTS.flatMap((d) => Object.keys(BD_GEO[d] || {}));
    const matchedUpazila = matchClosePlaceName(cleanedUpz, candidateUpazilas, true);
    const isExactUpazila = candidateUpazilas.includes(matchedUpazila);

    if (isExactUpazila) {
      header.upazila = matchedUpazila;
      if (!header.district) {
        for (const d of BD_DISTRICTS) {
          if (BD_GEO[d]?.[matchedUpazila]) {
            header.district = d;
            break;
          }
        }
      }
    } else if (distKey) {
      // Check if upazila field actually holds a union name!
      const upzMap = BD_GEO[distKey];
      const allUnions = Object.values(upzMap).flat();
      const unionHit = matchClosePlaceName(cleanedUpz, allUnions, false);
      if (allUnions.includes(unionHit)) {
        const unionHitIfSwapped = header.union
          ? matchClosePlaceName(stripSuffix(header.union), candidateUpazilas, false)
          : '';
        if (candidateUpazilas.includes(unionHitIfSwapped)) {
          header.upazila = unionHitIfSwapped;
          header.union = unionHit;
        } else if (!header.union) {
          header.union = unionHit;
          for (const [uKey, uList] of Object.entries(upzMap)) {
            if (uList.includes(unionHit)) {
              header.upazila = uKey;
              break;
            }
          }
        }
      } else {
        header.upazila = cleanedUpz;
      }
    } else {
      header.upazila = cleanedUpz;
    }
  }

  if (header.union && header.district && BD_GEO[header.district]) {
    const cleanedUnion = stripSuffix(header.union);
    const upzMap = BD_GEO[header.district];
    const candidateUnions =
      header.upazila && upzMap[header.upazila]
        ? upzMap[header.upazila]
        : Object.values(upzMap).flat();
    if (candidateUnions.length > 0) {
      const matchedUnion = matchClosePlaceName(cleanedUnion, candidateUnions, true);
      header.union = matchedUnion || cleanedUnion;
      // Backfill parent upazila if missing or invalid
      if (!header.upazila || !upzMap[header.upazila]) {
        for (const [uKey, uList] of Object.entries(upzMap)) {
          if (uList.includes(header.union)) {
            header.upazila = uKey;
            break;
          }
        }
      }
    } else {
      header.union = cleanedUnion;
    }
  }

  // Fill missing postcode from built-in postcodes when possible
  if (!header.postcode && header.district && BD_POSTCODES[header.district]) {
    const pInfo = BD_POSTCODES[header.district];
    const hit = pInfo.areas.find(
      (a) =>
        (header.postOffice && normalizeBnCompare(a.name) === normalizeBnCompare(header.postOffice)) ||
        (header.upazila && normalizeBnCompare(a.thana) === normalizeBnCompare(header.upazila))
    );
    if (hit?.code) header.postcode = hit.code;
  }
}

export function cleanAddressField(
  rawAddress: string,
  header: ParsedHeader | undefined,
  personNames: string[]
): string {
  let addr = rawAddress.replace(/^ঠিকানা\s*[:ঃ]?\s*/, '').trim();
  if (!addr) return '';

  const cutMatch = addr.match(NON_ADDRESS_LABEL_CUT_RE);
  if (cutMatch && cutMatch.index !== undefined) {
    addr = addr.slice(0, cutMatch.index).trim();
  }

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

    const normSeg = normalizeBnCompare(seg);
    if (
      normPersonSet.has(normSeg) &&
      !/(?:বাড়ি|বাড়ী|বাসা|গ্রাম|পাড়া|পাড়া|রোড|রাস্তা|মহল্লা|উপজেলা|জেলা|থানা|পোস্ট|ডাকঘর)/.test(seg)
    ) {
      continue;
    }

    if (headerRefs.length > 0) {
      seg = matchClosePlaceName(seg, headerRefs, true);
    }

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

function fixCommonOcrSlips(text: string): string {
  return text
    .replace(/\bগ্বৃিহনী\b|\bগৃহহী\b|\bগৃহীনি\b|\bগৃহীনী\b|\bগৃিহনী\b/g, 'গৃহিণী')
    .replace(/(^|\s)বগম(?=$|\s|,)/g, '$1বেগম')
    .replace(/(^|\s)হোসন(?=$|\s|,)/g, '$1হোসেন')
    .replace(/(^|\s)মিহলা(?=$|\s|,)/g, '$1মহিলা')
    .replace(/উপজলা/g, 'উপজেলা')
    .replace(/ইউিনয়ন|ইভিনয়ন|ইউনিয়ণ/g, 'ইউনিয়ন')
    .replace(/বাড়[ীি]/g, 'বাড়ি')
    .replace(/চঁ[ণন]?াদপুর|টণাদপুর|চাদপুর/g, 'চাঁদপুর');
}

export function sanitizeVoterRecord(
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
  const name = fixCommonOcrSlips(raw.name.replace(/^নাম\s*[:ঃ]?\s*/, '').trim());
  if (!name) return null;

  let father = fixCommonOcrSlips(raw.father.replace(/^পিতা\s*[:ঃ]?\s*/, '').trim());
  let spouse = fixCommonOcrSlips(raw.spouse.replace(/^(?:স্বামী|স্ত্রী)\s*[:ঃ]?\s*/, '').trim());
  let mother = fixCommonOcrSlips(raw.mother.replace(/^মাতা\s*[:ঃ]?\s*/, '').trim());
  let profession = fixCommonOcrSlips(raw.profession.replace(/^পেশা\s*[:ঃ]?\s*/, '').trim());
  let dob = toEnDigits(raw.dob.replace(/^জন্ম\s*তারিখ\s*[:ঃ]?\s*/, ''))
    .replace(/[-.]/g, '/')
    .trim();
  let address = fixCommonOcrSlips(raw.address.replace(/^ঠিকানা\s*[:ঃ]?\s*/, '').trim());

  const dobMatchInOwn = dob.match(DATE_RE);
  if (dobMatchInOwn) {
    dob = `${dobMatchInOwn[1].padStart(2, '0')}/${dobMatchInOwn[2].padStart(2, '0')}/${dobMatchInOwn[3]}`;
  } else {
    const checkFields: Array<{ key: 'profession' | 'mother' | 'address'; val: string }> = [
      { key: 'profession', val: toEnDigits(profession) },
      { key: 'mother', val: toEnDigits(mother) },
      { key: 'address', val: toEnDigits(address) },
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

  if (profession && profession.includes('জন্ম')) {
    const parts = profession.split(/[,;]?\s*জন্ম\s*তারিখ\s*[:ঃ]?\s*/);
    profession = (parts[0] || '').trim();
    if (!dob && parts[1]) {
      const dm = toEnDigits(parts[1]).match(DATE_RE);
      if (dm) dob = `${dm[1].padStart(2, '0')}/${dm[2].padStart(2, '0')}/${dm[3]}`;
    }
  }

  if (profession === 'গৃহহী' || profession === 'গৃহীনি' || profession === 'গৃহীনী') {
    profession = 'গৃহিণী';
  }

  if (KNOWN_OCC_RE.test(mother) && !profession) {
    profession = mother;
    mother = '';
  }

  if (!father && spouse) {
    father = spouse;
  }

  address = cleanAddressField(address, header, [name, father, spouse, mother]);

  const serialDigits = toEnDigits(raw.serial).replace(/\D+/g, '');
  const voterNoDigits = toEnDigits(raw.voterNo).replace(/\D+/g, '');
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
