import * as XLSX from 'xlsx';
import { BANGLADESH_DIRECTORY, type SeatInfo } from './areas';
import {
  canonicalBnText,
  findParentUpazilaForUnion,
  getRealAreasForLocation,
  getRealPostcodeForLocation,
  getRealUnionsForUpazila,
  getRealUpazilasForDistrict,
  isSameGeoName,
  matchOfficialGeoName,
  stripGeoSuffix,
} from './bdGeo';
import {
  getUploadedVotersForSeat,
  yieldToMainThread,
  type GeoOverrideEntry,
} from './idbStore';
import type { SearchFilters, SearchResultItem, SeatOptions, VoterGender, VoterRecord } from '../types';
import { extractBirthYear, matchTextQuery, resolveVoterGender, toEnDigits } from '../utils/bengali';
import {
  extractWardFromContext,
  extractWardFromFilename,
  extractWardFromHeaderText,
  normalizeHeaderKeywords,
  normalizeWardNumber,
} from '../utils/ecPostProcessor';

function normalizeWardKey(raw: string): string {
  const num = normalizeWardNumber(raw);
  if (num) return num;
  return toEnDigits(raw || '').trim();
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number) {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const MALE_FIRST = [
  'মোঃ আব্দুল রহিম', 'মোঃ করিম উদ্দিন', 'মোঃ জাহাঙ্গীর আলম', 'মোঃ রফিকুল ইসলাম',
  'মোঃ শহিদুল ইসলাম', 'মোঃ নুরুল ইসলাম', 'মোঃ কামাল হোসেন', 'মোঃ জামাল উদ্দিন',
  'মোঃ সোহেল রানা', 'মোঃ রুবেল মিয়া', 'মোঃ শাকিল আহমেদ', 'মোঃ ফারুক হোসেন',
  'মোঃ মনিরুজ্জামান', 'মোঃ সাইফুল ইসলাম', 'মোঃ তারেক রহমান', 'মোঃ ইমরান হোসেন',
  'মোঃ আলমগীর কবির', 'মোঃ হাসিবুল হাসান', 'মোঃ মেহেদী হাসান', 'মোঃ তৌহিদুল ইসলাম',
  'সুমন চন্দ্র দাস', 'বিমল রায়', 'প্রদীপ কুমার সরকার', 'মোঃ হাবিবুর রহমান',
  'মোঃ আসাদুজ্জামান', 'মোঃ মাহফুজুর রহমান', 'মোঃ দেলোয়ার হোসেন', 'মোঃ মিজানুর রহমান',
];

const FEMALE_FIRST = [
  'মোছাঃ ফাতেমা বেগম', 'মোছাঃ আয়েশা খাতুন', 'মোছাঃ নাসরিন আক্তার', 'মোছাঃ শারমিন সুলতানা',
  'মোছাঃ সালমা বেগম', 'মোছাঃ সুমি আক্তার', 'মোছাঃ রাবেয়া খাতুন', 'মোছাঃ খাদিজা বেগম',
  'মোছাঃ পারভীন আক্তার', 'মোছাঃ তানিয়া সুলতানা', 'মোছাঃ মারিয়া জাহান', 'মোছাঃ জাকিয়া সুলতানা',
  'মোছাঃ হালিমা খাতুন', 'মোছাঃ শিরিন আক্তার', 'মোছাঃ রেহানা পারভীন', 'মোছাঃ রুমানা আক্তার',
  'মোছাঃ সাবিনা ইয়াসমিন', 'মোছাঃ মনোয়ারা বেগম', 'মোছাঃ আনোয়ারা বেগম', 'অর্পিতা রানী দাস',
  'সুপর্ণা রায়', 'মোছাঃ তাহমিনা খাতুন', 'মোছাঃ লাইলা বেগম', 'মোছাঃ নাজমা আক্তার',
];

const FATHERS = [
  'মোঃ আব্দুর রহমান', 'মোঃ আব্দুল করিম', 'মোঃ ফজলুল হক', 'মোঃ সিরাজুল ইসলাম',
  'মোঃ মোজাম্মেল হক', 'মোঃ নজরুল ইসলাম', 'মোঃ শামসুল আলম', 'মোঃ আনোয়ার হোসেন',
  'মোঃ মকবুল হোসেন', 'মোঃ জসিম উদ্দিন', 'মোঃ খলিলুর রহমান', 'মোঃ আজিজুল হক',
  'মোঃ ইসমাইল হোসেন', 'মোঃ আবুল কালাম', 'মোঃ নুর মোহাম্মদ', 'মোঃ তৈয়ব আলী',
  'সুভাষ চন্দ্র দাস', 'রমেশ চন্দ্র রায়', 'মোঃ হারুন অর রশিদ', 'মোঃ মফিজ উদ্দিন',
];

const MOTHERS = [
  'মোছাঃ আমেনা বেগম', 'মোছাঃ রহিমা খাতুন', 'মোছাঃ জরিনা বেগম', 'মোছাঃ সালেহা খাতুন',
  'মোছাঃ মরিয়ম বেগম', 'মোছাঃ জাহানারা বেগম', 'মোছাঃ ফরিদা বেগম', 'মোছাঃ রোকেয়া খাতুন',
  'মোছাঃ সুফিয়া বেগম', 'মোছাঃ হাসনা হেনা', 'মোছাঃ কুলসুম বেগম', 'মোছাঃ জমিলা খাতুন',
  'মমতা রানী দাস', 'সন্ধ্যা রানী রায়', 'মোছাঃ নূরজাহান বেগম', 'মোছাঃ সখিনা বেগম',
];

const PROFESSIONS_MALE = ['কৃষক', 'ব্যবসা', 'চাকরি', 'ছাত্র', 'শিক্ষক', 'প্রবাসী', 'চালক', 'দিনমজুর'];
const PROFESSIONS_FEMALE = ['গৃহিণী', 'ছাত্রী', 'শিক্ষিকা', 'ব্যবসা', 'চাকরি', 'দর্জি'];

const CENTER_TYPES = [
  'সরকারি প্রাথমিক বিদ্যালয়',
  'উচ্চ বিদ্যালয়',
  'দাখিল মাদ্রাসা',
  'কমিউনিটি সেন্টার',
  'কলেজ ভবন',
];

const seatCache = new Map<string, VoterRecord[]>();
const scopeCache = new Map<string, VoterRecord[]>();
const optionsCache = new Map<string, SeatOptions>();

export function invalidateVoterCaches(): void {
  seatCache.clear();
  scopeCache.clear();
  optionsCache.clear();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getSeatById(seatId: string): SeatInfo | undefined {
  return BANGLADESH_DIRECTORY.seats.find((s) => s.id === seatId);
}

function buildHouseholdVoters(
  seat: SeatInfo,
  upazila: string,
  union: string,
  familyCount: number,
  seedSuffix: string
): VoterRecord[] {
  const seed = hashString(`${seat.id}_${upazila}_${union}_${seedSuffix}`);
  const rand = makeRng(seed);
  const locationAreas = getRealAreasForLocation(seat.district, upazila, union);
  const fallbackPostcode = getRealPostcodeForLocation(seat.district, upazila);
  const records: VoterRecord[] = [];
  let serial = 1;

  for (let f = 0; f < familyCount; f++) {
    const ward = String(1 + ((seed + f) % 9));
    const areaEntry = locationAreas[(seed + f) % locationAreas.length];
    const area = areaEntry?.name || union;
    const postcode = areaEntry?.postcode || fallbackPostcode;
    const centerName = `${area} ${CENTER_TYPES[(seed + f) % CENTER_TYPES.length]}`;
    const familyFather = FATHERS[(seed + f * 5) % FATHERS.length];
    const familyMother = MOTHERS[(seed + f * 7) % MOTHERS.length];
    const houseNo = 10 + Math.floor(rand() * 190);
    const address = `বাসা নং ${houseNo}, ${area}, ওয়ার্ড ${ward}, ${union}, ${upazila}, ${seat.district}`;
    const membersInFamily = 2 + (f % 3);

    for (let m = 0; m < membersInFamily; m++) {
      const isFemale = m === 0 ? rand() < 0.25 : m % 2 === 1;
      const isHijra = !isFemale && f === familyCount - 1 && m === membersInFamily - 1;
      const gender: VoterGender = isHijra ? 'Hijra' : isFemale ? 'Female' : 'Male';
      const namePool = isFemale ? FEMALE_FIRST : MALE_FIRST;
      const name = namePool[Math.floor(rand() * namePool.length)];
      const birthYear = m === 0 ? 1962 + Math.floor(rand() * 22) : 1986 + Math.floor(rand() * 20);
      const month = 1 + Math.floor(rand() * 12);
      const day = 1 + Math.floor(rand() * 28);
      const dob = `${pad2(day)}/${pad2(month)}/${birthYear}`;
      const voterNo = `${String(10 + ((seed + serial) % 89))}${String(
        1000000000 + Math.floor(rand() * 8999999999)
      ).slice(0, 10)}`;
      const profession = isFemale
        ? PROFESSIONS_FEMALE[Math.floor(rand() * PROFESSIONS_FEMALE.length)]
        : PROFESSIONS_MALE[Math.floor(rand() * PROFESSIONS_MALE.length)];

      records.push({
        id: `${seat.id}_${seedSuffix}_${serial}`,
        seatId: seat.id,
        serial,
        voterNo,
        name,
        father: m === 0 && isFemale ? FATHERS[Math.floor(rand() * FATHERS.length)] : familyFather,
        mother: familyMother,
        dob,
        gender,
        profession,
        address,
        area,
        ward,
        union,
        upazila,
        district: seat.district,
        division: seat.division,
        pollingCenter: centerName,
        postcode,
        booth: `বুথ নং ${1 + (Number(ward) % 4)}`,
      });
      serial++;
    }
  }
  return records;
}

export function getVotersForSeat(seatId: string, upazilaFilter?: string, unionFilter?: string): VoterRecord[] {
  const seat = getSeatById(seatId);
  if (!seat) return [];

  // Pull real uploaded voters from IndexedDB cache first
  const uploaded = getUploadedVotersForSeat(seatId, seat.district);

  if (upazilaFilter && unionFilter) {
    const matchedUploaded = uploaded.filter(
      (v) => isSameGeoName(v.upazila, upazilaFilter) && isSameGeoName(v.union, unionFilter)
    );
    if (matchedUploaded.length > 0) return matchedUploaded;

    // Also handle case where uploaded union matches even if stored upazila differed slightly
    const matchedByUnion = uploaded.filter((v) => isSameGeoName(v.union, unionFilter));
    if (matchedByUnion.length > 0) return matchedByUnion;

    const key = `${seatId}__${upazilaFilter}__${unionFilter}`;
    let scoped = scopeCache.get(key);
    if (!scoped) {
      scoped = buildHouseholdVoters(seat, upazilaFilter, unionFilter, 12, key.slice(-8));
      scopeCache.set(key, scoped);
    }
    return scoped;
  }

  if (unionFilter) {
    const matchedByUnion = uploaded.filter((v) => isSameGeoName(v.union, unionFilter));
    if (matchedByUnion.length > 0) return matchedByUnion;
  }

  if (upazilaFilter) {
    const matchedUploaded = uploaded.filter((v) => isSameGeoName(v.upazila, upazilaFilter));
    if (matchedUploaded.length > 0) return matchedUploaded;

    const key = `${seatId}__${upazilaFilter}`;
    let scoped = scopeCache.get(key);
    if (!scoped) {
      const realUnions = getRealUnionsForUpazila(seat.district, upazilaFilter);
      const chosenUnions = realUnions.length > 0 ? realUnions.slice(0, 6) : [`${upazilaFilter} সদর`];
      const list: VoterRecord[] = [];
      let serial = 1;
      for (const un of chosenUnions) {
        const sub = buildHouseholdVoters(seat, upazilaFilter, un, 4, `${upazilaFilter}_${un}`);
        for (const v of sub) {
          list.push({ ...v, serial: serial++ });
        }
      }
      scoped = list;
      scopeCache.set(key, scoped);
    }
    return scoped;
  }

  if (uploaded.length > 0) {
    return uploaded;
  }

  let generated = seatCache.get(seatId);
  if (!generated) {
    generated = generateSeatVoters(seat);
    seatCache.set(seatId, generated);
  }
  return generated;
}

function generateSeatVoters(seat: SeatInfo): VoterRecord[] {
  const realUpazilas = getRealUpazilasForDistrict(seat.district);
  const seed = hashString(seat.id + seat.label);
  const chosenUpazilas =
    realUpazilas.length > 0
      ? [
          realUpazilas[seed % realUpazilas.length],
          realUpazilas[(seed + 1) % realUpazilas.length],
        ]
      : [`${seat.district} সদর`];

  const uniqueUpz = [...new Set(chosenUpazilas)];
  const records: VoterRecord[] = [];
  let serial = 1;

  for (const upz of uniqueUpz) {
    const unions = getRealUnionsForUpazila(seat.district, upz);
    const chosenUnions = unions.length > 0 ? unions.slice(0, 3) : [`${upz} সদর`];
    for (const un of chosenUnions) {
      const sub = buildHouseholdVoters(seat, upz, un, 4, `${seat.id}_${upz}_${un}`);
      for (const v of sub) {
        records.push({ ...v, serial: serial++ });
      }
    }
  }

  return records;
}

export function getCascadingOptions(
  district: string,
  seatId: string,
  selectedUpazila: string,
  selectedUnion: string,
  selectedWard = ''
): SeatOptions {
  const cacheKey = `${district}|${seatId}|${selectedUpazila}|${selectedUnion}|${selectedWard}`;
  const cached = optionsCache.get(cacheKey);
  if (cached) return cached;

  const seat = seatId ? getSeatById(seatId) : undefined;
  const effectiveDistrict = district || seat?.district || '';
  const uploaded = seatId ? getUploadedVotersForSeat(seatId, effectiveDistrict) : [];

  const dedupeGeo = (items: string[]) => {
    // Collapse identical raw strings in O(N) BEFORE canonical normalization & comparison
    const uniqueRaw = new Set<string>();
    for (const raw of items) {
      if (raw) uniqueRaw.add(raw);
    }
    const out: string[] = [];
    for (const raw of uniqueRaw) {
      const clean = canonicalBnText(raw);
      if (!clean) continue;
      if (!out.some((existing) => isSameGeoName(existing, clean))) {
        out.push(clean);
      }
    }
    return out.sort((a, b) => a.localeCompare(b, 'bn'));
  };

  const realUpazilas = getRealUpazilasForDistrict(effectiveDistrict);
  const customUpazilaSet = new Set<string>();
  const customUnionSet = new Set<string>();
  for (const v of uploaded) {
    if (v.upazila) customUpazilaSet.add(v.upazila);
    if (v.union && (!selectedUpazila || isSameGeoName(v.upazila, selectedUpazila))) {
      customUnionSet.add(v.union);
    }
  }
  const upazilas = dedupeGeo([...realUpazilas, ...customUpazilaSet]);

  const realUnions = getRealUnionsForUpazila(effectiveDistrict, selectedUpazila);
  const unions = dedupeGeo([...realUnions, ...customUnionSet]);

  const pool = seatId ? getVotersForSeat(seatId, selectedUpazila, selectedUnion) : [];
  const wardSet = new Set<string>();
  const areaSet = new Set<string>();
  const targetWard = selectedWard ? normalizeWardKey(selectedWard) : '';
  for (const v of pool) {
    const wKey = v.ward ? normalizeWardKey(v.ward) : '';
    if (wKey) wardSet.add(wKey);
    if (v.area && (!targetWard || wKey === targetWard)) {
      areaSet.add(v.area);
    }
  }
  const wards = [...wardSet].sort((a, b) => Number(toEnDigits(a)) - Number(toEnDigits(b)));
  const areas = dedupeGeo([...areaSet]);

  const res: SeatOptions = { upazilas, unions, wards, areas };
  optionsCache.set(cacheKey, res);
  return res;
}

export function searchVoters(
  filters: SearchFilters
): {
  results: SearchResultItem[];
  total: number;
  isPartial: boolean;
  durationMs: number;
} {
  const t0 = performance.now();
  const seatId =
    filters.seatId ||
    BANGLADESH_DIRECTORY.seats.find((s) => s.district === filters.district)?.id ||
    '';
  const pool = seatId ? getVotersForSeat(seatId, filters.upazila, filters.union) : [];

  const exactList: SearchResultItem[] = [];
  const partialList: SearchResultItem[] = [];

  const hasTextCriteria = Boolean(
    filters.name.trim() ||
      filters.father.trim() ||
      filters.mother.trim() ||
      filters.dob.trim() ||
      filters.birthYear.trim() ||
      filters.voterNo.trim()
  );

  const targetWard = filters.ward ? normalizeWardKey(filters.ward) : '';
  const targetGender = filters.gender ? resolveVoterGender({ gender: filters.gender }) : '';
  for (const v of pool) {
    if (filters.union && !isSameGeoName(v.union, filters.union)) continue;
    if (filters.upazila && !filters.union && !isSameGeoName(v.upazila, filters.upazila)) continue;
    if (targetWard && normalizeWardKey(v.ward) !== targetWard) continue;
    if (filters.area && !isSameGeoName(v.area, filters.area)) continue;
    if (targetGender && resolveVoterGender(v) !== targetGender) continue;

    const matchedFields: string[] = [];
    const missedFields: string[] = [];

    if (filters.name.trim()) {
      if (matchTextQuery(v.name, filters.name)) matchedFields.push('নাম');
      else missedFields.push('নাম');
    }
    if (filters.father.trim()) {
      if (matchTextQuery(v.father, filters.father)) matchedFields.push('পিতা');
      else missedFields.push('পিতা');
    }
    if (filters.mother.trim()) {
      if (matchTextQuery(v.mother, filters.mother)) matchedFields.push('মাতা');
      else missedFields.push('মাতা');
    }
    if (filters.dob.trim()) {
      const qDob = toEnDigits(filters.dob).replace(/[-.]/g, '/').trim();
      const vDob = toEnDigits(v.dob).replace(/[-.]/g, '/').trim();
      if (vDob.includes(qDob)) matchedFields.push('জন্ম তারিখ');
      else missedFields.push('জন্ম তারিখ');
    }
    if (filters.birthYear.trim()) {
      const qY = toEnDigits(filters.birthYear).trim();
      if (extractBirthYear(v.dob) === qY) matchedFields.push('জন্ম সাল');
      else missedFields.push('জন্ম সাল');
    }
    if (filters.voterNo.trim()) {
      const qNo = toEnDigits(filters.voterNo).replace(/\s+/g, '');
      const vNo = toEnDigits(v.voterNo).replace(/\s+/g, '');
      if (vNo.includes(qNo)) matchedFields.push('ভোটার নং');
      else missedFields.push('ভোটার নং');
    }

    if (!hasTextCriteria || missedFields.length === 0) {
      exactList.push({
        voter: v,
        matchedFields,
        missedFields: [],
        partial: false,
        score: matchedFields.length * 10,
      });
    } else if (matchedFields.length > 0) {
      partialList.push({
        voter: v,
        matchedFields,
        missedFields,
        partial: true,
        score: matchedFields.length * 10 - missedFields.length,
      });
    }
  }

  exactList.sort((a, b) => a.voter.serial - b.voter.serial);
  partialList.sort((a, b) => b.score - a.score || a.voter.serial - b.voter.serial);

  const isPartial = exactList.length === 0 && partialList.length > 0;
  const combined = exactList.length > 0 ? exactList : partialList;

  return {
    results: combined,
    total: combined.length,
    isPartial,
    durationMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

/**
 * Non-blocking chunked search for large uploaded datasets so UI animations remain at 60fps.
 */
export async function searchVotersAsync(
  filters: SearchFilters,
  isCancelled?: () => boolean
): Promise<{
  results: SearchResultItem[];
  total: number;
  isPartial: boolean;
  durationMs: number;
  cancelled?: boolean;
}> {
  const t0 = performance.now();
  const seatId =
    filters.seatId ||
    BANGLADESH_DIRECTORY.seats.find((s) => s.district === filters.district)?.id ||
    '';
  const pool = seatId ? getVotersForSeat(seatId, filters.upazila, filters.union) : [];

  if (pool.length <= 1500) {
    return searchVoters(filters);
  }

  const exactList: SearchResultItem[] = [];
  const partialList: SearchResultItem[] = [];

  const qName = filters.name.trim();
  const qFather = filters.father.trim();
  const qMother = filters.mother.trim();
  const qDob = filters.dob.trim()
    ? toEnDigits(filters.dob).replace(/[-.]/g, '/').trim()
    : '';
  const qYear = filters.birthYear.trim() ? toEnDigits(filters.birthYear).trim() : '';
  const qVoterNo = filters.voterNo.trim()
    ? toEnDigits(filters.voterNo).replace(/\s+/g, '')
    : '';
  const qWard = filters.ward ? normalizeWardKey(filters.ward) : '';
  const targetGender = filters.gender ? resolveVoterGender({ gender: filters.gender }) : '';

  const hasTextCriteria = Boolean(qName || qFather || qMother || qDob || qYear || qVoterNo);
  const SLICE_SIZE = 2500;

  for (let i = 0; i < pool.length; i += SLICE_SIZE) {
    if (isCancelled?.()) {
      return { results: [], total: 0, isPartial: false, durationMs: 0, cancelled: true };
    }
    const end = Math.min(pool.length, i + SLICE_SIZE);
    for (let j = i; j < end; j++) {
      const v = pool[j];
      if (filters.union && !isSameGeoName(v.union, filters.union)) continue;
      if (filters.upazila && !filters.union && !isSameGeoName(v.upazila, filters.upazila)) continue;
      if (qWard && normalizeWardKey(v.ward) !== qWard) continue;
      if (filters.area && !isSameGeoName(v.area, filters.area)) continue;
      if (targetGender && resolveVoterGender(v) !== targetGender) continue;

      const matchedFields: string[] = [];
      const missedFields: string[] = [];

      if (qName) {
        if (matchTextQuery(v.name, qName)) matchedFields.push('নাম');
        else missedFields.push('নাম');
      }
      if (qFather) {
        if (matchTextQuery(v.father, qFather)) matchedFields.push('পিতা');
        else missedFields.push('পিতা');
      }
      if (qMother) {
        if (matchTextQuery(v.mother, qMother)) matchedFields.push('মাতা');
        else missedFields.push('মাতা');
      }
      if (qDob) {
        const vDob = toEnDigits(v.dob).replace(/[-.]/g, '/').trim();
        if (vDob.includes(qDob)) matchedFields.push('জন্ম তারিখ');
        else missedFields.push('জন্ম তারিখ');
      }
      if (qYear) {
        if (extractBirthYear(v.dob) === qYear) matchedFields.push('জন্ম সাল');
        else missedFields.push('জন্ম সাল');
      }
      if (qVoterNo) {
        const vNo = toEnDigits(v.voterNo).replace(/\s+/g, '');
        if (vNo.includes(qVoterNo)) matchedFields.push('ভোটার নং');
        else missedFields.push('ভোটার নং');
      }

      if (!hasTextCriteria || missedFields.length === 0) {
        exactList.push({
          voter: v,
          matchedFields,
          missedFields: [],
          partial: false,
          score: matchedFields.length * 10,
        });
      } else if (matchedFields.length > 0) {
        partialList.push({
          voter: v,
          matchedFields,
          missedFields,
          partial: true,
          score: matchedFields.length * 10 - missedFields.length,
        });
      }
    }
    if (end < pool.length) {
      await yieldToMainThread();
    }
  }

  if (isCancelled?.()) {
    return { results: [], total: 0, isPartial: false, durationMs: 0, cancelled: true };
  }

  exactList.sort((a, b) => a.voter.serial - b.voter.serial);
  partialList.sort((a, b) => b.score - a.score || a.voter.serial - b.voter.serial);

  const isPartial = exactList.length === 0 && partialList.length > 0;
  const combined = exactList.length > 0 ? exactList : partialList;

  return {
    results: combined,
    total: combined.length,
    isPartial,
    durationMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

export interface HouseMemberMatch {
  voter: VoterRecord;
  reason: string;
}

const GENERIC_PERSON_TOKENS = new Set([
  'md', 'mst', 'sk', 'mr', 'mrs', 'dr',
  'মো', 'মোঃ', 'মোছা', 'মোছাঃ', 'মোসা', 'মোসাঃ', 'মোহামমদ', 'মোহাম্মদ', 'মুহাম্মদ', 'মোসাম্মৎ', 'মোসাম্মাত',
  'মৃত', 'মরহুম', 'মরহুমা', 'হাজী', 'হাজি', 'আলহাজ্ব', 'আলহাজ', 'মাও', 'মাওলানা', 'মুফতি', 'হাফেজ', 'ক্বারী',
  'ডা', 'ডাক্তার', 'মাষ্টার', 'মাস্টার', 'ইঞ্জি', 'এডভোকেট', 'অ্যাডভোকেট', 'সাহেব', 'ওরফে', 'ডাক', 'নাম',
  'বেগম', 'খাতুন', 'বিবি', 'বানু', 'নেছা', 'নেসা', 'আক্তার', 'আকতার', 'আখতার', 'সুলতানা', 'পারভীন', 'পারভিন',
  'মিয়া', 'মিঞা', 'উদ্দিন', 'উদ্দীন', 'ইসলাম', 'হোসেন', 'হুসাইন', 'হোছাইন', 'আহমেদ', 'আহমদ', 'আহম্মদ',
  'আলী', 'আলি', 'আলম', 'রহমান', 'হক', 'খান', 'শেখ', 'চৌধুরী', 'সরকার', 'মন্ডল', 'তালুকদার', 'সিকদার',
  'শিকদার', 'মোল্লা', 'ব্যাপারী', 'হাওলাদার', 'মজুমদার', 'ভূঁইয়া', 'ভুইয়া', 'পাটোয়ারী', 'কবিরাজ', 'ফকির',
  'দাস', 'রায়', 'পাল', 'দে', 'সেন', 'বড়ুয়া', 'রানী', 'রানি', 'কুমার', 'চন্দ্র', 'নাথ', 'শীল',
]);

const WEAK_GIVEN_PREFIXES = new Set([
  'আব্দুল', 'আবদুল', 'আব্দুর', 'আবদুর', 'আব্দুস', 'আবদুস', 'আব্দুল্লাহ', 'আবদুল্লাহ',
  'আবুল', 'আবু', 'আঃ', 'আ', 'নুর', 'নূর', 'সৈয়দ', 'সৈয়দ', 'কাজী', 'কাজি', 'শাহ', 'গাজী', 'মীর',
]);

function normalizePersonKey(raw: string): string {
  return canonicalBnText(raw || '')
    .replace(/[（(]\s*(?:মৃত|মরহুম|মরহুমা)\s*[）)]/g, ' ')
    .replace(/^(?:মৃত|মরহুম|মরহুমা)\s+/g, '')
    .replace(/(?:^|\s)(?:মোঃ|মো:|মো\.|মোহাম্মদ|মুহাম্মদ)(?=\s|$)/g, ' md ')
    .replace(/(?:^|\s)(?:মোছাঃ|মোছা:|মোছা\.|মোসাঃ|মোসা:|মোসা\.|মোসাম্মৎ|মোসাম্মাত)(?=\s|$)/g, ' mst ')
    .replace(/[.,;:!?'"()（）\-_/।]+/g, ' ')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ণ/g, 'ন')
    .replace(/ষ|শ/g, 'স')
    .replace(/ঁ/g, '')
    .replace(/ঃ/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidPersonName(raw: string): boolean {
  const k = normalizePersonKey(raw);
  if (!k || k.length < 2) return false;
  if (/^[—\-_.?]+$/.test(k)) return false;
  if (/^(?:n\/?a|unknown|অজ্ঞাত|মৃত|নেই|নাই)$/i.test(k)) return false;
  return true;
}

function personEditDist(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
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

function extractPersonCoreTokens(raw: string): { all: string[]; core: string[]; weak: string[] } {
  // Keep nickname words inside parentheses or after ওরফে/ডাক নাম as normal tokens
  const norm = normalizePersonKey(raw);
  const all = norm.split(' ').filter((t) => t.length >= 2);
  const core: string[] = [];
  const weak: string[] = [];
  for (const t of all) {
    if (GENERIC_PERSON_TOKENS.has(t)) continue;
    if (WEAK_GIVEN_PREFIXES.has(t)) {
      weak.push(t);
    } else {
      core.push(t);
    }
  }
  return { all, core, weak };
}

function tokensCloseMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  // Prefix partial match (e.g. রফিক <-> রফিকুল, আমেন <-> আমেনা, শফিক <-> শফিকুল)
  if (minLen >= 3 && (a.startsWith(b) || b.startsWith(a)) && maxLen - minLen <= 4) {
    return true;
  }
  // Single-character vowel/spelling slip (e.g. ফাতেমা <-> ফাতিমা, হাচিনা <-> হাসিনা)
  if (minLen >= 4 && personEditDist(a, b) <= 1) {
    return true;
  }
  return false;
}

/**
 * Compares two parent names allowing nicknames, extra/missing titles, or minor spelling slips.
 * Returns score: 0 = no match, 10 = exact match, 6..9 = partial/nickname match.
 */
function matchPersonNameScore(a: string, b: string): number {
  if (!isValidPersonName(a) || !isValidPersonName(b)) return 0;
  const na = normalizePersonKey(a);
  const nb = normalizePersonKey(b);
  if (na === nb) return 10;

  const ta = extractPersonCoreTokens(a);
  const tb = extractPersonCoreTokens(b);

  // Check distinctive core-token overlap (prevents false match on common titles like বেগম/খাতুন/আব্দুল)
  if (ta.core.length > 0 && tb.core.length > 0) {
    let exactCoreHits = 0;
    let fuzzyCoreHits = 0;
    for (const ca of ta.core) {
      if (tb.core.some((cb) => cb === ca)) {
        exactCoreHits++;
      } else if (tb.core.some((cb) => tokensCloseMatch(ca, cb))) {
        fuzzyCoreHits++;
      }
    }
    if (exactCoreHits > 0) {
      const bothShareAllShort =
        exactCoreHits >= Math.min(ta.core.length, tb.core.length);
      return bothShareAllShort ? 9 : 8;
    }
    if (fuzzyCoreHits > 0) return 7;
    return 0;
  }

  // Fallback when a name only contains common title/surname tokens (e.g. "আব্দুল হক" or "রহমান মিয়া")
  const nonGenericA = ta.all.filter((t) => t !== 'md' && t !== 'mst');
  const nonGenericB = tb.all.filter((t) => t !== 'md' && t !== 'mst');
  const sharedCount = nonGenericA.filter((x) => nonGenericB.some((y) => tokensCloseMatch(x, y))).length;
  if (sharedCount >= 2) return 8;
  const shorter = na.length <= nb.length ? na : nb;
  const longer = na.length <= nb.length ? nb : na;
  if (shorter.length >= 6 && longer.includes(shorter)) return 7;
  return 0;
}

function isSamePersonName(a: string, b: string): boolean {
  return matchPersonNameScore(a, b) > 0;
}

function extractHouseIdentity(v: VoterRecord): { holdingKey: string; bariName: string; specificAddress: string } {
  const addr = canonicalBnText(toEnDigits(v.address || '')).replace(/বাড়ী/g, 'বাড়ি');
  if (!addr) return { holdingKey: '', bariName: '', specificAddress: '' };

  // 1. Holding / house / basha number (e.g., বাসা নং 42, বাড়ি নং 12, হোল্ডিং 105)
  const holdingMatch = addr.match(/(?:বাসা|বাড়ি|হোল্ডিং|house|holding)\s*(?:নং|নম্বর|no\.?|#)?\s*[:ঃ\-]?\s*([0-9]+(?:[\/\-][0-9a-zA-Z]+)?)/i);
  const holdingKey = holdingMatch?.[1] ? holdingMatch[1].trim().toLowerCase() : '';

  // 2. Named bari / gusti / house (e.g., মোল্লা বাড়ি, চৌধুরী বাড়ি, হাজী ভিলা)
  const bariMatch = addr.match(/(?:^|[,;\s])([^\s,;।]{2,20}(?:\s+[^\s,;।]{2,20})?\s+(?:বাড়ি|ভিলা|মঞ্জিল|নিবাস|ভবন|হাউজ|কটেজ))/);
  const bariNameRaw = bariMatch?.[1]
    ? bariMatch[1]
        .replace(/^(?:নং|নম্বর|বাসা|গ্রাম|পাড়া|পাড়া|রোড)\s+/g, '')
        .trim()
    : '';
  const bariName =
    bariNameRaw && !/^(?:নতুন|পুরাতন|বড়|ছোট|পাকা|কাঁচা)?\s*(?:বাড়ি|ভবন)$/.test(bariNameRaw)
      ? normalizePersonKey(bariNameRaw)
      : '';

  // 3. Specific full address excluding generic area/ward/union/upazila/district fallback
  const parts = addr
    .split(/[,;।]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p) => {
      if (/^ওয়ার্ড\s*\d+/.test(p)) return false;
      if (isSameGeoName(p, v.area)) return false;
      if (isSameGeoName(p, v.union)) return false;
      if (isSameGeoName(p, v.upazila)) return false;
      if (isSameGeoName(p, v.district)) return false;
      return true;
    });
  const remainder = parts.join(' ').replace(/\s+/g, ' ').trim();
  const specificAddress = remainder.length >= 6 ? normalizePersonKey(addr) : '';

  return { holdingKey, bariName, specificAddress };
}

/**
 * Immediate family match: matches BOTH father's AND mother's name,
 * supporting partial/nickname variations (e.g. "আব্দুল করিম (কালু)" <-> "আব্দুল করিম").
 */
export function findFamilyMembers(target: VoterRecord): HouseMemberMatch[] {
  if (!isValidPersonName(target.father) || !isValidPersonName(target.mother)) {
    return [];
  }
  const pool = getVotersForSeat(target.seatId, target.upazila, target.union);
  const matches: Array<HouseMemberMatch & { score: number }> = [];

  for (const v of pool) {
    if (v.id === target.id) continue;
    if (!isSameGeoName(v.union, target.union)) continue;
    const fScore = matchPersonNameScore(v.father, target.father);
    const mScore = matchPersonNameScore(v.mother, target.mother);
    if (fScore > 0 && mScore > 0) {
      const isExact = fScore === 10 && mScore === 10;
      matches.push({
        voter: v,
        reason: isExact ? 'হুবহু মিল' : 'আংশিক মিল',
        score: fScore + mScore,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score || a.voter.serial - b.voter.serial);
  return matches.map(({ voter, reason }) => ({ voter, reason }));
}

/**
 * Extended house / lineage (পুরো বাড়ি / গুষ্টি) match:
 * includes same house/holding/bari address, same parents (exact or partial),
 * same father/mother in same area/ward, or parent-child / spouse linkage within the same union.
 */
export function findHouseMembers(target: VoterRecord): HouseMemberMatch[] {
  const pool = getVotersForSeat(target.seatId, target.upazila, target.union);
  const tHouse = extractHouseIdentity(target);
  const tWard = toEnDigits(target.ward || '').trim();
  const results: Array<HouseMemberMatch & { priority: number }> = [];

  for (const v of pool) {
    if (v.id === target.id) continue;
    if (!isSameGeoName(v.union, target.union)) continue;

    const fScore = matchPersonNameScore(v.father, target.father);
    const mScore = matchPersonNameScore(v.mother, target.mother);
    const sameFather = fScore > 0;
    const sameMother = mScore > 0;
    const sameWardOrArea =
      (Boolean(tWard) && toEnDigits(v.ward || '').trim() === tWard) ||
      (Boolean(v.area) && Boolean(target.area) && isSameGeoName(v.area, target.area));

    if (sameFather && sameMother) {
      results.push({
        voter: v,
        reason: fScore === 10 && mScore === 10 ? 'মাতা-পিতা মিল' : 'মাতা-পিতা (আংশিক)',
        priority: 1,
      });
      continue;
    }

    const vHouse = extractHouseIdentity(v);
    const sameHolding =
      Boolean(tHouse.holdingKey) &&
      tHouse.holdingKey === vHouse.holdingKey &&
      sameWardOrArea;
    const sameBari =
      Boolean(tHouse.bariName) &&
      tHouse.bariName === vHouse.bariName &&
      sameWardOrArea;
    const sameSpecificAddr =
      Boolean(tHouse.specificAddress) &&
      tHouse.specificAddress === vHouse.specificAddress;

    if (sameHolding || sameBari || sameSpecificAddr) {
      results.push({ voter: v, reason: 'একই বাড়ি / ঠিকানা', priority: 2 });
      continue;
    }

    const isSpouseOrParentLink =
      sameWardOrArea &&
      ((target.spouse && isSamePersonName(v.name, target.spouse)) ||
        (v.spouse && isSamePersonName(v.spouse, target.name)) ||
        (isValidPersonName(target.name) && isSamePersonName(v.father, target.name)) ||
        (isValidPersonName(target.name) && isSamePersonName(v.mother, target.name)) ||
        (isValidPersonName(v.name) && isSamePersonName(target.father, v.name)) ||
        (isValidPersonName(v.name) && isSamePersonName(target.mother, v.name)));

    if (isSpouseOrParentLink) {
      results.push({ voter: v, reason: 'একই পরিবারের সম্পর্ক', priority: 3 });
      continue;
    }

    if (sameFather && sameWardOrArea) {
      results.push({ voter: v, reason: 'একই পিতা', priority: 4 });
      continue;
    }

    if (sameMother && sameWardOrArea) {
      results.push({ voter: v, reason: 'একই মাতা', priority: 5 });
    }
  }

  results.sort((a, b) => a.priority - b.priority || a.voter.serial - b.voter.serial);
  return results.map(({ voter, reason }) => ({ voter, reason }));
}

const TABLE_HEADER_HINT_RE =
  /(?:^|[\s._\-/()])(?:name|voter|serial|sl|father|mother|dob|address|ward|union|upazila|district|নাম|ভোটার|ক্রমিক|পিতা|মাতা|ঠিকানা|ওয়ার্ড|ইউনিয়ন|উপজেলা|জেলা)(?:$|[\s._\-/()])/i;

function extractSheetRowsAndWard(ws: XLSX.WorkSheet): {
  rows: Array<Record<string, unknown>>;
  bannerWard: string;
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  if (!Array.isArray(matrix) || matrix.length === 0) {
    return { rows: [], bannerWard: '' };
  }

  let headerRowIdx = 0;
  const maxProbe = Math.min(10, matrix.length);
  for (let r = 0; r < maxProbe; r++) {
    const cells = Array.isArray(matrix[r]) ? matrix[r] : [];
    const nonEmpty = cells.map((c) => canonicalBnText(String(c ?? ''))).filter(Boolean);
    if (nonEmpty.length < 2) continue;
    const hintHits = nonEmpty.filter((c) =>
      TABLE_HEADER_HINT_RE.test(normalizeHeaderKeywords(c))
    ).length;
    if (hintHits >= 2) {
      headerRowIdx = r;
      break;
    }
  }

  let bannerWard = '';
  if (headerRowIdx > 0) {
    const bannerText = matrix
      .slice(0, headerRowIdx)
      .map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? '')).join(' ') : ''))
      .join('\n');
    bannerWard =
      extractWardFromHeaderText(bannerText) || extractWardFromContext(bannerText) || '';
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
    range: headerRowIdx,
  });
  return { rows, bannerWard };
}

// Parse CSV, JSON, or Excel (.xlsx / .xls) into normalized VoterRecord array
export async function parseAnyVoterFile(
  file: File,
  defaults: {
    seat: SeatInfo;
    upazila?: string;
    union?: string;
    ward?: string;
    batchId: string;
  }
): Promise<VoterRecord[]> {
  const lower = file.name.toLowerCase();
  const fileWardFallback = defaults.ward ? '' : extractWardFromFilename(file.name);
  const allRecords: VoterRecord[] = [];
  let runningIdx = 0;

  const appendNormalizedRows = (
    rows: Array<Record<string, unknown>>,
    extraWardFallback = ''
  ) => {
    const rowDefaults = {
      ...defaults,
      fileName: file.name,
      fileWardFallback: extraWardFallback || fileWardFallback,
    };
    for (const row of rows) {
      if (!Object.values(row).some((v) => String(v ?? '').trim().length > 0)) continue;
      allRecords.push(normalizeImportedRow(row, runningIdx++, rowDefaults));
    }
  };

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    if (!wb.SheetNames || wb.SheetNames.length === 0) {
      throw new Error('Excel ফাইলে কোনো শিট পাওয়া যায়নি।');
    }
    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      if (!ws) continue;
      const { rows, bannerWard } = extractSheetRowsAndWard(ws);
      if (rows.length === 0) continue;
      const sheetNameWard = /^(?:sheet|table|page|data|list|voters?)\s*[-_#]?\s*\d+$/i.test(
        sheetName.trim()
      )
        ? ''
        : extractWardFromFilename(sheetName);
      appendNormalizedRows(rows, sheetNameWard || bannerWard || fileWardFallback);
    }
    return allRecords;
  }

  const text = (await file.text()).replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  if (lower.endsWith('.json') || text.startsWith('[')) {
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) throw new Error('JSON ফাইলে অ্যারে ([...]) ফরম্যাট থাকতে হবে।');
    appendNormalizedRows(parsed as Array<Record<string, unknown>>, fileWardFallback);
    return allRecords;
  }

  const wb = XLSX.read(text, { type: 'string' });
  const firstSheet = wb.SheetNames[0];
  if (firstSheet && wb.Sheets[firstSheet]) {
    const { rows, bannerWard } = extractSheetRowsAndWard(wb.Sheets[firstSheet]);
    appendNormalizedRows(rows, bannerWard || fileWardFallback);
  }
  return allRecords;
}

export async function parseGeoOverrideFile(file: File): Promise<GeoOverrideEntry[]> {
  const lower = file.name.toLowerCase();
  let rows: Array<Record<string, unknown>> = [];

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sheet = wb.SheetNames[0];
    if (!sheet) throw new Error('Excel ফাইলে কোনো শিট নেই।');
    rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheet], { defval: '' });
  } else {
    const text = (await file.text()).replace(/^\uFEFF/, '').trim();
    if (!text) return [];
    if (lower.endsWith('.json') || text.startsWith('[')) {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error('JSON অ্যারে ফরম্যাট প্রয়োজন।');
      rows = parsed;
    } else {
      const wb = XLSX.read(text, { type: 'string' });
      const sheet = wb.SheetNames[0];
      rows = sheet
        ? XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheet], { defval: '' })
        : [];
    }
  }

  const canonicalHeaderKey = (k: string) =>
    canonicalBnText(k)
      .replace(/[:ঃ]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const pick = (row: Record<string, unknown>, ...keys: string[]) => {
    const normalizedKeys = keys.map(canonicalHeaderKey);
    for (const [k, v] of Object.entries(row)) {
      const lk = canonicalHeaderKey(k);
      if (normalizedKeys.includes(lk) && String(v ?? '').trim()) {
        return canonicalBnText(String(v));
      }
    }
    return '';
  };

  return rows
    .map((row) => {
      const district = pick(row, 'district', 'জেলা');
      const rawUpz = pick(row, 'upazila', 'upazilla', 'thana', 'উপজেলা', 'থানা', 'উপজেলা/থানা');
      const rawUnion = pick(
        row,
        'union',
        'union_name',
        'union/ward',
        'union_ward',
        'up',
        'ইউনিয়ন',
        'ইউনিয়ন পরিষদ',
        'ইউনিয়ন/ওয়ার্ড',
        'ইউনিয়ন নাম',
        'ইউপি',
        'পৌরসভা'
      );
      const union = stripGeoSuffix(rawUnion);
      const upazila = rawUpz || (district && union ? findParentUpazilaForUnion(district, union) : '');
      return {
        district,
        upazila: stripGeoSuffix(upazila),
        union,
        area: pick(row, 'area', 'village', 'voter_area', 'গ্রাম', 'এলাকা', 'ভোটার এলাকা'),
        postcode: pick(row, 'postcode', 'post_code', 'পোস্টকোড', 'পোস্ট কোড'),
      };
    })
    .filter((e) => e.district && e.upazila);
}

function normalizeImportedRow(
  row: Record<string, unknown>,
  idx: number,
  defaults: {
    seat: SeatInfo;
    upazila?: string;
    union?: string;
    ward?: string;
    fileName?: string;
    fileWardFallback?: string;
    batchId: string;
  }
): VoterRecord {
  const canonicalKey = (k: string) =>
    normalizeHeaderKeywords(canonicalBnText(k))
      .replace(/[:ঃ]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const compactKey = (k: string) =>
    canonicalKey(k).replace(/[\s._\-/()（）[\]#]+/g, '');

  const lowerMap = new Map<string, string>();
  const compactMap = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    const str = canonicalBnText(String(v ?? ''));
    if (str) {
      lowerMap.set(canonicalKey(k), str);
      const ck = compactKey(k);
      if (ck && !compactMap.has(ck)) compactMap.set(ck, str);
    }
  }
  const get = (...keys: string[]): string => {
    for (const k of keys) {
      const val = lowerMap.get(canonicalKey(k));
      if (val) return val;
    }
    for (const k of keys) {
      const val = compactMap.get(compactKey(k));
      if (val) return val;
    }
    return '';
  };

  const gRaw = get(
    'gender',
    'sex',
    'লিঙ্গ',
    'লিঙ্গঃ',
    'পুরুষ/মহিলা',
    'নারী/পুরুষ',
    'লিঙ্গ (পুরুষ/মহিলা)',
    'm/f'
  );
  const rowName = get('name', 'voter_name', 'নাম', 'ভোটারের নাম');
  const rowSpouse = get('spouse', 'husband', 'wife', 'স্বামী', 'স্ত্রী', 'স্বামী/স্ত্রী');
  const rowProf = get('profession', 'occupation', 'পেশা');
  const gender: VoterGender = resolveVoterGender({
    gender: gRaw,
    name: rowName,
    spouse: rowSpouse,
    profession: rowProf,
  });

  const serialNum = Number(toEnDigits(get('serial', 'sl', 'sl_no', 'ক্রমিক', 'ক্রমিক নং'))) || idx + 1;
  const district = get('district', 'জেলা') || defaults.seat.district;
  const division = get('division', 'বিভাগ') || defaults.seat.division;

  const distUpazilas = getRealUpazilasForDistrict(district);
  const fileUpazilaRaw = get(
    'upazila',
    'upazilla',
    'thana',
    'upazila_thana',
    'upazila/thana',
    'ps',
    'উপজেলা',
    'থানা',
    'উপজেলা/থানা',
    'উপজেলার নাম'
  );
  const fileUnionRaw = get(
    'union',
    'union_name',
    'unionname',
    'union/ward',
    'union_ward',
    'ward_union',
    'up',
    'ইউনিয়ন',
    'ইউনিয়ন পরিষদ',
    'ইউনিয়ন/ওয়ার্ড',
    'ইউনিয়ন/পৌরসভা',
    'ইউনিয়ন নাম',
    'ইউনিয়নের নাম',
    'ইউপি',
    'পৌরসভা'
  );

  // Clean accidental "ইউনিয়ন ..." suffix glued into upazila cell
  let cleanedFileUpz = stripGeoSuffix(fileUpazilaRaw);
  let cleanedFileUnion = stripGeoSuffix(fileUnionRaw);
  const leakedSplit = canonicalBnText(fileUpazilaRaw).match(
    /^(.+?)\s+(?:ইউনিয়ন(?:\s*\/\s*(?:ওয়ার্ড|পৌরসভা)|\s*পরিষদ)?|ইউপি)\s*[:ঃ]?\s*(.*)$/
  );
  if (leakedSplit) {
    cleanedFileUpz = stripGeoSuffix(leakedSplit[1]);
    if (!cleanedFileUnion && leakedSplit[2]?.trim()) {
      cleanedFileUnion = stripGeoSuffix(leakedSplit[2].replace(/\s*(?:ওয়ার্ড|ডাকঘর|পোস্ট).*$/, ''));
    }
  }

  // Respect user's explicit dropdown selection first when provided
  let upazila = defaults.upazila ? canonicalBnText(defaults.upazila) : '';
  let union = defaults.union ? canonicalBnText(defaults.union) : '';

  if (!union && cleanedFileUnion) {
    union = cleanedFileUnion;
  }

  if (!upazila) {
    if (cleanedFileUpz) {
      const matchedOfficialUpz = matchOfficialGeoName(cleanedFileUpz, distUpazilas);
      if (matchedOfficialUpz) {
        upazila = matchedOfficialUpz;
      } else {
        // Rescue case: file's upazila column actually contains a union name!
        const parentFromUpzCol = findParentUpazilaForUnion(district, cleanedFileUpz);
        if (parentFromUpzCol && !union) {
          union = cleanedFileUpz;
          upazila = parentFromUpzCol;
        } else if (parentFromUpzCol && union && matchOfficialGeoName(union, distUpazilas)) {
          // Swapped columns (upazila <-> union)
          const swappedUpz = matchOfficialGeoName(union, distUpazilas);
          union = cleanedFileUpz;
          upazila = swappedUpz;
        } else {
          upazila = cleanedFileUpz;
        }
      }
    }
  }

  // Infer parent upazila from union when upazila is still missing or only equals district
  if ((!upazila || isSameGeoName(upazila, district)) && union) {
    const inferredUpz = findParentUpazilaForUnion(district, union);
    if (inferredUpz) {
      upazila = inferredUpz;
    }
  }

  if (!upazila) {
    upazila = defaults.seat.district;
  }

  // Snap union to the official BD_GEO name for this upazila (prevents duplicate/unmatched entries)
  if (union) {
    const unionsForUpz = getRealUnionsForUpazila(district, upazila);
    const officialUnion = matchOfficialGeoName(union, unionsForUpz);
    if (officialUnion) {
      union = officialUnion;
    }
  } else {
    union = `${upazila} সদর`;
  }

  const area = get('area', 'village', 'voter_area', 'গ্রাম', 'এলাকা', 'ভোটার এলাকা') || union;
  const rawAddr = get('address', 'ঠিকানা');
  let rawWardCell = get(
    'ward',
    'wardno',
    'ward_no',
    'ward no',
    'ward_number',
    'ward number',
    'wardnum',
    'ward_num',
    'wd',
    'wno',
    'w_no',
    'ওয়ার্ড',
    'ওয়ার্ড নং',
    'ওয়ার্ড নং.',
    'ওয়ার্ড নংঃ',
    'ওয়ার্ড নম্বর',
    'ওয়ার্ড নাম',
    'ওয়ার্ডের নাম',
    'ওয়ার্ড সংখ্যা',
    'ওয়ার্ড/নং'
  );
  if (!rawWardCell) {
    for (const [ck, val] of compactMap.entries()) {
      if (
        (ck.includes('ward') || ck.includes('ওয়ার্ড')) &&
        !ck.includes('union') &&
        !ck.includes('ইউনিয়ন') &&
        !ck.includes('পৌরসভা') &&
        !ck.includes('warder')
      ) {
        rawWardCell = val;
        break;
      }
    }
  }
  const resolvedWard =
    (defaults.ward ? normalizeWardKey(defaults.ward) : '') ||
    (rawWardCell ? extractWardFromContext(rawWardCell) || normalizeWardNumber(rawWardCell) : '') ||
    extractWardFromContext(rawAddr) ||
    extractWardFromContext(fileUnionRaw) ||
    extractWardFromContext(fileUpazilaRaw) ||
    defaults.fileWardFallback ||
    '1';
  const ward = resolvedWard;
  const addressVal =
    rawAddr || `${area}, ওয়ার্ড ${ward}, ${union}, ${upazila}, ${district}`;
  const rawPostOffice = get(
    'postoffice',
    'post_office',
    'post office',
    'po',
    'ডাকঘর',
    'ডাক ঘর',
    'পোস্ট অফিস',
    'পোস্টঅফিস'
  );
  const addrPostMatch = !rawPostOffice
    ? addressVal.match(/(?:ডাকঘর|ডাক\s*ঘর|পোস্ট\s*অফিস)\s*[:ঃ\-]?\s*([^,;।]+)/)
    : null;
  const postOffice =
    rawPostOffice ||
    (addrPostMatch?.[1]
      ? addrPostMatch[1].replace(/\s*[-–]?\s*[০-৯0-9]{4}\s*$/, '').trim()
      : '');

  return {
    id: `up_${defaults.batchId}_${idx}`,
    seatId: defaults.seat.id,
    serial: serialNum,
    voterNo:
      get('voterno', 'voter_no', 'nid', 'id', 'ভোটার নম্বর', 'ভোটার নং', 'এনআইডি') ||
      `UP${serialNum}`,
    name: get('name', 'voter_name', 'নাম', 'ভোটারের নাম') || 'অজ্ঞাত ভোটার',
    father: get('father', 'father_name', 'পিতা', 'পিতার নাম') || '—',
    mother: get('mother', 'mother_name', 'মাতা', 'মাতার নাম') || '—',
    spouse: get('spouse', 'husband', 'wife', 'স্বামী', 'স্ত্রী', 'স্বামী/স্ত্রী') || undefined,
    dob: get('dob', 'birth_date', 'birthdate', 'জন্ম তারিখ') || '01/01/1990',
    gender,
    profession: get('profession', 'occupation', 'পেশা') || '—',
    address: addressVal,
    area,
    ward,
    union,
    upazila,
    district,
    division,
    pollingCenter:
      get('pollingcenter', 'polling_center', 'center', 'ভোটকেন্দ্র') ||
      `${area} সরকারি প্রাথমিক বিদ্যালয়`,
    postOffice: postOffice || undefined,
    postcode:
      get('postcode', 'post_code', 'পোস্টকোড') ||
      getRealPostcodeForLocation(district, upazila),
    booth: get('booth', 'room', 'বুথ', 'কক্ষ') || '',
    isCustom: true,
  };
}
