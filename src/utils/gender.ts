import type { VoterGender } from '../types';

const FEMALE_PREFIXES = [
  'মোছাঃ', 'মোছা:', 'মোছা.', 'মোছা',
  'মোসাঃ', 'মোসা:', 'মোসা.', 'মোসা',
  'মোসাম্মৎ', 'মোসাম্মাত', 'মোসাম্মত', 'মোছাম্মৎ',
  'শ্রীমতী', 'শ্রীমতি',
];

const FEMALE_TITLES_AND_TOKENS = new Set([
  'বেগম', 'খাতুন', 'খাতূন', 'আক্তার', 'আকতার', 'আখতার', 'সুলতানা',
  'পারভীন', 'পারভিন', 'বানু', 'বিবি', 'নেছা', 'নেসা', 'নেহার',
  'রানী', 'রানি', 'বালা', 'দেবী', 'মাতা',
]);

const FEMALE_GIVEN_NAMES = new Set([
  'ফাতেমা', 'ফাতিমা', 'আয়েশা', 'আয়েশা', 'সালমা', 'আমেনা', 'জরিনা', 'মরিয়ম', 'মরিয়ম',
  'সুফিয়া', 'সুফিয়া', 'কুলসুম', 'জমিলা', 'নুরজাহান', 'নূরজাহান', 'রাবেয়া', 'রাবেয়া',
  'খাদিজা', 'তানিয়া', 'তানিয়া', 'মারিয়া', 'মারিয়া', 'সুমি', 'শাহানাজ', 'শাহনাজ',
  'আনোয়ারা', 'মনোয়ারা', 'লাইলা', 'তাহমিনা', 'হাসনা', 'সুচিত্ৰা', 'সুচিত্রা', 'সন্ধ্যা',
  'মমতা', 'নাজনীন', 'নাজমিন', 'শিরীন', 'শিরিন', 'তাসলিমা', 'রোকসানা', 'রুকসানা',
  'জাহানারা', 'ফরিদা', 'রোকেয়া', 'রোকেয়া', 'রুবিনা', 'শাহিনুর', 'রেহানা', 'হাসিনা',
  'সাকিনা', 'সখিনা', 'নাজমা', 'রুমানা', 'সাবিনা', 'সাবিকুন', 'শারমিন', 'নাসরিন',
  'হালিমা', 'বিলকিস', 'বিলকিছ', 'অর্পিতা', 'সুপর্ণা', 'ঝর্ণা', 'লিপি', 'স্বপ্না',
  'রীতা', 'রিতা', 'মিতা', 'গীতা', 'সীমা', 'শিউলী', 'পপি', 'পলি', 'ইতি',
  'মায়া', 'মায়া', 'মায়মুনা', 'মায়মুনা', 'আকলিমা', 'শিল্পী', 'শিমু', 'রিমা', 'রুমি',
  'মাহিয়া', 'মাহিয়া', 'নুসরাত', 'সামিয়া', 'সামিয়া', 'ফারজানা', 'মুন্নী', 'মুন্নি',
  'শিখা', 'প্রিয়া', 'প্রিয়া', 'মিতু', 'ববি', 'রুহি', 'শোভা', 'সোনিয়া', 'সোনিয়া',
  'আলেয়া', 'আলেয়া', 'জোবেদা', 'জুলেখা', 'কমলা', 'মাজেদা', 'মায়েরা',
]);

const FEMALE_PROFESSIONS = new Set([
  'গৃহিণী', 'গৃহিনী', 'গৃহহী', 'গৃহীনি', 'গৃহীনী', 'ছাত্রী', 'শিক্ষিকা', 'দাত্রী', 'সেবিকা',
]);

const MALE_PREFIXES = [
  'মোঃ', 'মো:', 'মো.', 'মো',
  'মোহাম্মদ', 'মুহাম্মদ', 'মুহাঃ',
  'শ্রী', 'বাবু',
];

const MALE_TITLES_AND_TOKENS = new Set([
  'মিয়া', 'মিঞা', 'উদ্দিন', 'উদ্দীন', 'হোসেন', 'হুসাইন', 'হোছাইন',
  'আহমেদ', 'আহমদ', 'আহম্মদ', 'আলী', 'আলি', 'খান', 'চৌধুরী', 'সরকার',
  'মোল্লা', 'হাওলাদার', 'ব্যাপারী', 'শিকদার', 'সিকদার', 'তালুকদার',
  'ভূঁইয়া', 'ভুইয়া', 'পাটোয়ারী', 'মজুমদার', 'কবির', 'হাসান',
]);

const MALE_GIVEN_NAMES = new Set([
  'আব্দুর', 'আবদুর', 'আব্দুল', 'আবদুল', 'আব্দুস', 'আবদুস', 'আব্দুল্লাহ', 'আবদুল্লাহ',
  'আবুল', 'আবু', 'করিম', 'রহিম', 'রফিক', 'রফিকুল', 'শফিক', 'শফিকুল', 'কামাল', 'জামাল',
  'জাহাঙ্গীর', 'আলমগীর', 'দেলোয়ার', 'মিজানুর', 'হাবিবুর', 'আসাদুজ্জামান', 'আসাদ',
  'তারেক', 'ইমরান', 'সোহেল', 'রুবেল', 'শাকিল', 'সুমন', 'বিমল', 'প্রদীপ', 'খোকন',
  'বাবুল', 'মানিক', 'আনোয়ার', 'নজরুল', 'শামসুল', 'মকবুল', 'জসিম', 'খলিলুর',
  'আজিজুল', 'ইসমাইল', 'কালাম', 'হারুন', 'মফিজ', 'জালাল', 'বেলাল', 'হেলাল',
  'শহিদুল', 'নুরুল', 'নূরুল', 'সাইফুল', 'মেহেদী', 'তৌহিদুল', 'মাহফুজুর', 'ফারুক',
  'মনিরুজ্জামান', 'আশরাফুল', 'তন্ময়', 'সজিব', 'সজীব', 'রাজু', 'রিপন', 'লিটন',
]);

const MALE_PROFESSIONS = new Set([
  'কৃষক', 'চালক', 'দিনমজুর', 'দিন মজুর', 'ইমাম', 'মুয়াজ্জিন', 'মিস্ত্রি', 'দিন-মজুর',
]);

function normalizeBengaliWords(text: string): string[] {
  return String(text || '')
    .normalize('NFC')
    .replace(/[.,;:!?'"()（）\-_/।\\#*+]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function detectFemaleFromText(name = '', spouse = '', profession = ''): boolean {
  const normName = String(name || '').normalize('NFC').trim();
  for (const pfx of FEMALE_PREFIXES) {
    if (normName.startsWith(pfx)) return true;
  }

  const nameWords = normalizeBengaliWords(normName);
  for (const w of nameWords) {
    if (FEMALE_TITLES_AND_TOKENS.has(w) || FEMALE_GIVEN_NAMES.has(w)) return true;
  }

  const normProf = String(profession || '').normalize('NFC').trim();
  if (normProf && FEMALE_PROFESSIONS.has(normProf)) return true;

  const normSpouse = String(spouse || '').normalize('NFC').trim();
  if (normSpouse && normSpouse !== '—') {
    // If spouse starts with মোঃ / মোহাম্মদ or has male markers, this person is female (wife)
    if (normSpouse.startsWith('স্বামী') || normSpouse.includes('স্বামী:')) return true;
    for (const pfx of MALE_PREFIXES) {
      if (normSpouse.startsWith(pfx)) return true;
    }
  }

  return false;
}

function detectMaleFromText(name = '', spouse = '', profession = ''): boolean {
  const normName = String(name || '').normalize('NFC').trim();
  for (const pfx of MALE_PREFIXES) {
    if (normName.startsWith(pfx)) return true;
  }

  const nameWords = normalizeBengaliWords(normName);
  for (const w of nameWords) {
    if (MALE_TITLES_AND_TOKENS.has(w) || MALE_GIVEN_NAMES.has(w)) return true;
  }

  const normProf = String(profession || '').normalize('NFC').trim();
  if (normProf && MALE_PROFESSIONS.has(normProf)) return true;

  const normSpouse = String(spouse || '').normalize('NFC').trim();
  if (normSpouse && (normSpouse.startsWith('স্ত্রী') || normSpouse.includes('স্ত্রী:'))) {
    return true;
  }

  return false;
}

/**
 * Accurately resolves a voter's real gender.
 * Handles Bengali text, English labels, abbreviations, and smart context inference
 * (preventing female voters from being falsely labeled as Male when files lack a gender column).
 */
export function resolveVoterGender(voter: {
  gender?: unknown;
  name?: string;
  spouse?: string;
  profession?: string;
}): VoterGender {
  const rawStr = String(voter?.gender ?? '').toLowerCase().trim();

  // 1. Explicit Hijra / Third Gender
  if (
    rawStr === 'hijra' ||
    rawStr === 'h' ||
    rawStr.includes('হিজ') ||
    rawStr.includes('তৃতীয়') ||
    rawStr.includes('তৃতীয়')
  ) {
    return 'Hijra';
  }

  // 2. Explicit Female indicators
  if (
    rawStr === 'female' ||
    rawStr === 'f' ||
    rawStr === '2' ||
    rawStr.includes('মহিলা') ||
    rawStr.includes('নারী') ||
    rawStr.includes('স্ত্রী') ||
    rawStr.includes('মেয়ে') ||
    rawStr.includes('মেয়ে')
  ) {
    return 'Female';
  }

  // 3. Check name/spouse/profession context
  const name = voter?.name || '';
  const spouse = voter?.spouse || '';
  const profession = voter?.profession || '';

  const isFemaleByName = detectFemaleFromText(name, spouse, profession);
  const isMaleByName = detectMaleFromText(name, spouse, profession);

  // If name clearly has female markers (e.g. মোছাঃ, বেগম, খাতুন, আক্তার, গৃহিণী),
  // override any accidental "Male" default from files that lacked a gender column
  if (isFemaleByName && !isMaleByName) {
    return 'Female';
  }

  // 4. Explicit Male indicators
  if (
    rawStr === 'male' ||
    rawStr === 'm' ||
    rawStr === '1' ||
    rawStr.includes('পুরুষ')
  ) {
    return 'Male';
  }

  if (isMaleByName) {
    return 'Male';
  }

  return isFemaleByName ? 'Female' : 'Male';
}

export function formatGenderBn(
  input: VoterGender | string | { gender?: unknown; name?: string; spouse?: string; profession?: string }
): string {
  if (typeof input === 'object' && input !== null) {
    const res = resolveVoterGender(input);
    if (res === 'Female') return 'মহিলা';
    if (res === 'Hijra') return 'হিজড়া';
    return 'পুরুষ';
  }
  const resolved = typeof input === 'string' && input ? resolveVoterGender({ gender: input }) : input;
  if (resolved === 'Female') return 'মহিলা';
  if (resolved === 'Hijra') return 'হিজড়া';
  return 'পুরুষ';
}

export function isSameGender(
  voter: { gender?: unknown; name?: string; spouse?: string; profession?: string },
  filterGender: string
): boolean {
  if (!filterGender) return true;
  const target = resolveVoterGender({ gender: filterGender });
  const actual = resolveVoterGender(voter);
  return actual === target;
}
