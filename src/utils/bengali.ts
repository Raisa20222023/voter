import type { VoterGender, VoterRecord } from '../types';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function toEnDigits(input: string | number): string {
  return String(input ?? '').replace(/[০-৯]/g, (d) => {
    const idx = BN_DIGITS.indexOf(d);
    return idx >= 0 ? String(idx) : d;
  });
}

export function toBnDigits(input: string | number): string {
  return String(input ?? '').replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

import { formatGenderBn, isSameGender, resolveVoterGender } from './gender';
export { formatGenderBn, isSameGender, resolveVoterGender };

export function calculateAge(dob: string): number | null {
  if (!dob) return null;
  const clean = toEnDigits(dob).trim();
  const match = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) {
    const iso = clean.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (!iso) return null;
    const year = Number(iso[1]);
    const month = Number(iso[2]) - 1;
    const day = Number(iso[3]);
    return computeAgeFromDate(year, month, day);
  }
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  return computeAgeFromDate(year, month, day);
}

function computeAgeFromDate(year: number, month: number, day: number): number | null {
  if (year < 1900 || year > new Date().getFullYear()) return null;
  const now = new Date();
  let age = now.getFullYear() - year;
  const m = now.getMonth() - month;
  if (m < 0 || (m === 0 && now.getDate() < day)) age--;
  return age >= 0 && age <= 130 ? age : null;
}

export function extractBirthYear(dob: string): string {
  const clean = toEnDigits(dob);
  const m = clean.match(/(\d{4})/);
  return m ? m[1] : '';
}

export function formatVoterCopyText(voter: VoterRecord): string {
  const age = calculateAge(voter.dob);
  const lines = [
    `নাম: ${voter.name}`,
    `ক্রমিক নং: ${toBnDigits(voter.serial)}`,
    `ভোটার নম্বর: ${voter.voterNo}`,
    `পিতা: ${voter.father}`,
    `মাতা: ${voter.mother}`,
  ];
  if (voter.spouse) lines.push(`স্বামী/স্ত্রী: ${voter.spouse}`);
  lines.push(`জন্ম তারিখ: ${voter.dob}${age !== null ? ` (বয়স ${toBnDigits(age)} বছর)` : ''}`);
  lines.push(`লিঙ্গ: ${formatGenderBn(voter)}`);
  lines.push(`পেশা: ${voter.profession}`);
  lines.push(`ঠিকানা: ${voter.address}`);
  lines.push(
    `এলাকা: ${voter.area}, ওয়ার্ড ${toBnDigits(voter.ward)}, ${voter.union}, ${voter.upazila}, ${voter.district}`
  );
  lines.push(`ভোটকেন্দ্র: ${voter.pollingCenter}`);
  lines.push(`পোস্টকোড: ${voter.postcode}`);
  return lines.join('\n');
}

export function formatRemainingTimeBn(expiresAt: number | null, nowMs: number = Date.now()): string {
  if (!expiresAt) return 'লাইফটাইম (সীমাহীন)';
  const diff = expiresAt - nowMs;
  if (diff <= 0) return 'মেয়াদ শেষ';
  const totalMin = Math.floor(diff / 60000);
  const totalHrs = Math.floor(totalMin / 60);
  const days = Math.floor(totalHrs / 24);
  if (days > 0) return `${toBnDigits(days)} দিন ${toBnDigits(totalHrs % 24)} ঘণ্টা বাকি`;
  if (totalHrs > 0) return `${toBnDigits(totalHrs)} ঘণ্টা ${toBnDigits(totalMin % 60)} মিনিট বাকি`;
  return `${toBnDigits(Math.max(1, totalMin))} মিনিট বাকি`;
}

export function formatCountdownBn(remainingMs: number | null): string {
  if (remainingMs === null) return 'সীমাহীন';
  const clamped = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(clamped / 86400);
  const hrs = Math.floor((clamped % 86400) / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const hh = toBnDigits(String(hrs).padStart(2, '0'));
  const mm = toBnDigits(String(mins).padStart(2, '0'));
  const ss = toBnDigits(String(secs).padStart(2, '0'));
  if (days > 0) {
    return `${toBnDigits(days)} দিন ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

// Common Bengali <-> Banglish phonetic normalization for smooth searching
const BANGLISH_MAP: Array<[RegExp, string]> = [
  [/\b(mohammad|muhammad|mohammed|md)\b/gi, 'md'],
  [/\b(begum|begom)\b/gi, 'begam'],
  [/\b(akhter|akter|akhtar)\b/gi, 'akter'],
  [/\b(rahman|rohman)\b/gi, 'rahman'],
  [/\b(hossain|hosen|husain|husen)\b/gi, 'hosen'],
  [/\b(uddin|udin)\b/gi, 'udin'],
  [/\bislam\b/gi, 'islam'],
  [/\b(miah|mia|miya)\b/gi, 'mia'],
  [/\b(khatun|khatoon)\b/gi, 'khatun'],
  [/\b(ahmed|ahmad|ahammed)\b/gi, 'ahmed'],
  [/\b(karim|korim)\b/gi, 'karim'],
  [/\b(rahim|rohim)\b/gi, 'rahim'],
  [/\b(fatema|fatima)\b/gi, 'fatema'],
  [/\b(ayesha|aisha|aysha)\b/gi, 'ayesha'],
  [/\b(nasrin|nasreen)\b/gi, 'nasrin'],
  [/\b(sharmin|sarmin)\b/gi, 'sharmin'],
  [/\b(sumi|shumi)\b/gi, 'sumi'],
  [/\b(rashed|rased)\b/gi, 'rashed'],
  [/\b(hasan|hassan)\b/gi, 'hasan'],
  [/\b(kamal|komol)\b/gi, 'kamal'],
  [/\b(jamal|jomol)\b/gi, 'jamal'],
  [/\b(faruk|faruq|farooq)\b/gi, 'faruk'],
  [/\b(sohel|shohel)\b/gi, 'sohel'],
  [/\b(shakil|sakil)\b/gi, 'shakil'],
  [/\b(sheikh|seikh|sk)\b/gi, 'sekh'],
  [/\b(chowdhury|choudhury)\b/gi, 'choudhury'],
  [/\b(sarkar|shorkar|sarker)\b/gi, 'sarkar'],
  [/\b(mondal|mondol)\b/gi, 'mondal'],
  [/\b(das|dash)\b/gi, 'das'],
  [/\b(roy|ray)\b/gi, 'roy'],
  [/\b(parvin|parveen)\b/gi, 'parvin'],
  [/\b(alam|alom)\b/gi, 'alam'],
  [/\b(mollah|molla)\b/gi, 'molla'],
  [/\b(talukder|talukdar)\b/gi, 'talukdar'],
  [/\b(shikder|sikder|sikdar)\b/gi, 'sikder'],
];

const BN_TO_LATIN: Record<string, string> = {
  অ: 'a', আ: 'a', ই: 'i', ঈ: 'i', উ: 'u', ঊ: 'u', ঋ: 'ri', এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou',
  'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  ক: 'k', খ: 'k', গ: 'g', ঘ: 'g', ঙ: 'n',
  চ: 'c', ছ: 'c', জ: 'j', ঝ: 'j', ঞ: 'n',
  ট: 't', ঠ: 't', ড: 'd', ঢ: 'd', ণ: 'n',
  ত: 't', থ: 't', দ: 'd', ধ: 'd', ন: 'n',
  প: 'p', ফ: 'p', ব: 'b', ভ: 'b', ম: 'm',
  য: 'j', র: 'r', ল: 'l', শ: 's', ষ: 's', স: 's', হ: 'h',
  '\u09DC': 'r', '\u09DD': 'r', '\u09DF': 'y',
  ৎ: 't', 'ং': 'n', 'ঃ': 'h', 'ঁ': '', '্': '',
};

function unifyBnNuktaPrecomposed(s: string): string {
  return s
    .normalize('NFC')
    .replace(/\u09A1\u09BC/g, '\u09DC')
    .replace(/\u09A2\u09BC/g, '\u09DD')
    .replace(/\u09AF\u09BC/g, '\u09DF');
}

export function normalizeForSearch(raw: string): string {
  let s = unifyBnNuktaPrecomposed(toEnDigits(raw || '')).trim().toLowerCase();
  if (!s) return '';
  s = s.replace(/(?:^|\s)(?:মোঃ|মো:|মো\.|মোহাম্মদ|মুহাম্মদ)(?=\s|$)/g, ' md ');
  s = s.replace(/(?:^|\s)(?:মোছাঃ|মোছা:|মোছা\.|মোসাঃ|মোসা:|মোসা\.|মোসাম্মৎ|মোসাম্মাত)(?=\s|$)/g, ' mst ');
  s = s.replace(/[.,;:!?'"()\-_/।]+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

function normalizeBnLoose(raw: string): string {
  return normalizeForSearch(raw)
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ণ/g, 'ন')
    .replace(/ষ|শ/g, 'স')
    .replace(/ঁ/g, '')
    .replace(/ঃ/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function toPhoneticKey(raw: string): string {
  let s = normalizeForSearch(raw);
  if (!s) return '';
  // Pre-normalize Banglish word spellings before consonant folding
  for (const [re, rep] of BANGLISH_MAP) {
    s = s.replace(re, rep);
  }
  s = s.replace(/sh|ch|kh|gh|th|dh|ph|bh|jh|ng/g, (m) => {
    const map: Record<string, string> = {
      sh: 's', ch: 'c', kh: 'k', gh: 'g', th: 't', dh: 'd', ph: 'p', bh: 'b', jh: 'j', ng: 'n',
    };
    return map[m] ?? m;
  });
  // Convert Bengali (with precomposed ড়/ঢ়/য়) and English characters into unified phonetic skeleton
  let out = '';
  for (const ch of s) {
    if (ch in BN_TO_LATIN) {
      out += BN_TO_LATIN[ch];
    } else if (/[a-z0-9 ]/.test(ch)) {
      if (ch === 'f') out += 'p';
      else if (ch === 'v') out += 'b';
      else if (ch === 'z') out += 'j';
      else if (ch === 'q') out += 'k';
      else out += ch;
    }
  }
  out = out
    .replace(/aa/g, 'a')
    .replace(/ee|ei/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ay|ai/g, 'i')
    .replace(/oy/g, 'oi')
    .replace(/\s+/g, ' ')
    .trim();
  return out;
}

export function matchTextQuery(target: string, query: string): boolean {
  const nq = normalizeForSearch(query);
  if (!nq) return true;
  const nt = normalizeForSearch(target);
  if (!nt) return false;
  if (nt.includes(nq)) return true;

  // Loose Bengali spelling match (handles ী/ি, ূ/ু, ণ/ন, শ/ষ/স, ড়/ড়, য়/য়, honorifics)
  const lq = normalizeBnLoose(query);
  const lt = normalizeBnLoose(target);
  if (lq && lt && lt.includes(lq)) return true;

  const hasLatin = /[a-z]/i.test(nq);
  if (!hasLatin) {
    // Multi-word Bengali query: every token must match somewhere in target
    const bnTokens = lq.split(' ').filter(Boolean);
    if (bnTokens.length > 1 && bnTokens.every((tk) => lt.includes(tk))) return true;
    // Slight spelling/OCR tolerance for Bengali queries: check prefix match per word token only
    const ltTokens = lt.split(' ').filter(Boolean);
    if (
      bnTokens.length > 0 &&
      bnTokens.every((qt) =>
        ltTokens.some((tt) => tt.includes(qt)) ||
        (qt.length >= 3 &&
          ltTokens.some((tt) => {
            const pqTok = toPhoneticKey(qt);
            const ptTok = toPhoneticKey(tt);
            if (!pqTok || !ptTok) return false;
            return ptTok.startsWith(pqTok) || ptTok.includes(pqTok);
          }))
      )
    ) {
      return true;
    }
    return false;
  }

  // Banglish / Latin / mixed query matching
  const pq = toPhoneticKey(query);
  const pt = toPhoneticKey(target);
  if (!pq || !pt) return false;
  if (pt.includes(pq)) return true;

  const qTokens = pq.split(' ').filter(Boolean);
  const tTokens = pt.split(' ').filter(Boolean);

  // Strip only inherent Bengali vowels (a/o) so i/u/e stay distinct (rahim <-> rhim, farid <-> prid)
  const stripAO = (x: string) => x.replace(/[ao]/g, '').replace(/(.)\1+/g, '$1');
  const stripAllV = (x: string) => x.replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');

  const matchesSingleToken = (qt: string): boolean => {
    for (const tt of tTokens) {
      if (tt.includes(qt)) return true;
      const aoQ = stripAO(qt);
      const aoT = stripAO(tt);
      if (aoQ.length >= 2 && aoT.startsWith(aoQ)) return true;
      if (aoQ.length >= 3 && aoT.includes(aoQ)) return true;
      const cQ = stripAllV(qt);
      const cT = stripAllV(tt);
      if (cQ.length >= 3 && cT.startsWith(cQ)) return true;
    }
    return false;
  };

  if (qTokens.length > 0 && qTokens.every(matchesSingleToken)) return true;

  return false;
}
