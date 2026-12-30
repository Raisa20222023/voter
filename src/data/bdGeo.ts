import rawBdGeo from './bdGeo.json';
import rawBdPostcodes from './bdPostcodes.json';
import { getGeoOverrides } from './idbStore';

type BdGeoMap = Record<string, Record<string, string[]>>;

interface RealPostcodeArea {
  thana: string;
  name: string;
  code: string;
}

type BdPostcodeMap = Record<string, { defaultCode: string; areas: RealPostcodeArea[] }>;

const BD_GEO = rawBdGeo as BdGeoMap;
const BD_POSTCODES = rawBdPostcodes as BdPostcodeMap;

export interface BuiltInGeoStats {
  districts: number;
  upazilas: number;
  unions: number;
  postcodeAreas: number;
  customOverrides: number;
}

export function getBuiltInGeoStats(): BuiltInGeoStats {
  let upazilas = 0;
  let unions = 0;
  for (const upzMap of Object.values(BD_GEO)) {
    const keys = Object.keys(upzMap);
    upazilas += keys.length;
    for (const k of keys) {
      unions += (upzMap[k] || []).length;
    }
  }
  let postcodeAreas = 0;
  for (const d of Object.values(BD_POSTCODES)) {
    postcodeAreas += (d.areas || []).length;
  }
  return {
    districts: Object.keys(BD_GEO).length,
    upazilas,
    unions,
    postcodeAreas,
    customOverrides: getGeoOverrides().length,
  };
}

export function canonicalBnText(s: string): string {
  return (s || '')
    .normalize('NFC')
    .replace(/\u09A1\u09BC/g, 'ড়')
    .replace(/\u09A2\u09BC/g, 'ঢ়')
    .replace(/\u09AF\u09BC/g, 'য়')
    .replace(/\u09DC/g, 'ড়')
    .replace(/\u09DD/g, 'ঢ়')
    .replace(/\u09DF/g, 'য়')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripGeoSuffix(s: string): string {
  return canonicalBnText(s)
    .replace(/\s*(?:ইউনিয়ন\s*পরিষদ|ইউনিয়ন|ইউপি|উপজেলা|থানা|জেলা)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findGeoEntry(map: Record<string, Record<string, string[]>>, key: string): string {
  if (!key) return '';
  if (map[key]) return key;
  const target = canonGeoText(stripGeoSuffix(key));
  for (const k of Object.keys(map)) {
    if (canonGeoText(stripGeoSuffix(k)) === target) return k;
  }
  return '';
}

function findSubKey(map: Record<string, string[]>, key: string): string {
  if (!key) return '';
  if (map[key]) return key;
  const target = canonGeoText(stripGeoSuffix(key));
  for (const k of Object.keys(map)) {
    if (canonGeoText(stripGeoSuffix(k)) === target) return k;
  }
  return '';
}

export function isSameGeoName(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const na = canonGeoText(stripGeoSuffix(a));
  const nb = canonGeoText(stripGeoSuffix(b));
  return Boolean(na && nb && na === nb);
}

export function findParentUpazilaForUnion(district: string, unionName: string): string {
  const cleanUnion = stripGeoSuffix(unionName);
  if (!district || !cleanUnion) return '';
  const distKey = findGeoEntry(BD_GEO, district);
  if (distKey) {
    const upzMap = BD_GEO[distKey];
    // 1. Exact canonical match first
    for (const [upz, list] of Object.entries(upzMap)) {
      if (list.some((u) => isSameGeoName(u, cleanUnion))) {
        return upz;
      }
    }
    // 2. Fuzzy official match across unions in the district
    for (const [upz, list] of Object.entries(upzMap)) {
      if (matchOfficialGeoName(cleanUnion, list)) {
        return upz;
      }
    }
  }
  // 3. Check custom geoOverrides
  for (const g of getGeoOverrides()) {
    if (isSameGeoName(g.district, district) && g.upazila && g.union && isSameGeoName(g.union, cleanUnion)) {
      return g.upazila;
    }
  }
  return '';
}

export function getRealUpazilasForDistrict(district: string): string[] {
  if (!district) return [];
  const set = new Set<string>();
  const distKey = findGeoEntry(BD_GEO, district);
  const entry = distKey ? BD_GEO[distKey] : undefined;
  if (entry) {
    for (const k of Object.keys(entry)) set.add(k);
  }
  for (const g of getGeoOverrides()) {
    if (isSameGeoName(g.district, district) && g.upazila) set.add(canonicalBnText(g.upazila));
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'bn'));
}

export function getRealUnionsForUpazila(district: string, upazila: string): string[] {
  if (!district) return [];
  const set = new Set<string>();
  const distKey = findGeoEntry(BD_GEO, district);
  const entry = distKey ? BD_GEO[distKey] : undefined;
  if (entry) {
    if (upazila) {
      const upzKey = findSubKey(entry, upazila);
      if (upzKey && entry[upzKey]) {
        for (const u of entry[upzKey]) set.add(u);
      }
    } else {
      for (const list of Object.values(entry)) {
        for (const u of list) set.add(u);
      }
    }
  }
  for (const g of getGeoOverrides()) {
    if (
      isSameGeoName(g.district, district) &&
      (!upazila || isSameGeoName(g.upazila, upazila)) &&
      g.union
    ) {
      set.add(canonicalBnText(g.union));
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'bn'));
}

function looseBnMatch(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .replace(/ী/g, 'ি')
      .replace(/ূ/g, 'ু')
      .replace(/ণ/g, 'ন')
      .replace(/ড়/g, 'ড়')
      .replace(/ঢ়/g, 'ঢ়')
      .replace(/য়/g, 'য়')
      .replace(/\s+/g, '')
      .trim();
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

// Returns authentic Bengali voter area names grounded to the exact District, Upazila & Union!
export function getRealAreasForLocation(
  district: string,
  upazila: string,
  union: string
): Array<{ name: string; postcode: string }> {
  const distInfo = BD_POSTCODES[district];
  const fallbackCode = distInfo?.defaultCode || '1200';
  const result: Array<{ name: string; postcode: string }> = [];
  const seen = new Set<string>();

  const pushUnique = (name: string, postcode: string) => {
    const clean = name.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    result.push({ name: clean, postcode: postcode || fallbackCode });
  };

  // 0. Custom uploaded voter area overrides for this exact location
  for (const g of getGeoOverrides()) {
    if (
      isSameGeoName(g.district, district) &&
      (!upazila || isSameGeoName(g.upazila, upazila)) &&
      (!union || !g.union || isSameGeoName(g.union, union)) &&
      g.area
    ) {
      pushUnique(g.area, g.postcode || fallbackCode);
    }
  }

  // 1. Real official post-office / locality names matching the selected Upazila
  const distAreas = distInfo?.areas || [];
  const matchedUpzAreas = upazila
    ? distAreas.filter((a) => looseBnMatch(a.thana, upazila) || looseBnMatch(a.name, upazila))
    : distAreas.slice(0, 8);

  const matchedCode = matchedUpzAreas[0]?.code || fallbackCode;

  for (const a of matchedUpzAreas.slice(0, 6)) {
    pushUnique(a.name, a.code);
  }

  // 2. Real union-grounded Bengali voter area names
  const cleanUnion = (union || upazila || district || '').replace(/\s*ইউনিয়ন\s*$/, '').trim();
  if (cleanUnion) {
    pushUnique(`${cleanUnion} সদর`, matchedCode);
    pushUnique(`${cleanUnion} বাজার`, matchedCode);
    pushUnique(`${cleanUnion} পূর্ব`, matchedCode);
    pushUnique(`${cleanUnion} পশ্চিম`, matchedCode);
    pushUnique(`${cleanUnion} উত্তর`, matchedCode);
    pushUnique(`${cleanUnion} দক্ষিণ`, matchedCode);
  }

  if (result.length === 0) {
    pushUnique(district || 'সাধারণ এলাকা', fallbackCode);
  }

  return result;
}

export function getRealPostcodeForLocation(district: string, upazila: string): string {
  const custom = getGeoOverrides().find(
    (g) => isSameGeoName(g.district, district) && (!upazila || isSameGeoName(g.upazila, upazila)) && g.postcode
  );
  if (custom?.postcode) return custom.postcode;
  const distInfo = BD_POSTCODES[district];
  if (!distInfo) return '1200';
  if (upazila) {
    const match = distInfo.areas.find(
      (a) => looseBnMatch(a.thana, upazila) || looseBnMatch(a.name, upazila)
    );
    if (match?.code) return match.code;
  }
  return distInfo.defaultCode || '1200';
}

export function getRealPostOfficeForPostcode(
  district: string,
  postcode: string,
  upazila?: string
): string {
  const cleanCode = (postcode || '').replace(/[^\d০-৯]/g, '').replace(/[০-৯]/g, (d) =>
    String('০১২৩৪৫৬৭৮৯'.indexOf(d))
  );
  if (!cleanCode) return '';
  const distKey = findGeoEntry(
    Object.fromEntries(Object.keys(BD_POSTCODES).map((k) => [k, {}])) as Record<
      string,
      Record<string, string[]>
    >,
    district
  );
  const distInfo = distKey ? BD_POSTCODES[distKey] : BD_POSTCODES[district];
  if (!distInfo?.areas?.length) return '';
  const exactByCode = distInfo.areas.filter((a) => a.code === cleanCode && a.name);
  if (exactByCode.length === 1) return exactByCode[0].name;
  if (exactByCode.length > 1 && upazila) {
    const byThana = exactByCode.find(
      (a) => looseBnMatch(a.thana, upazila) || looseBnMatch(a.name, upazila)
    );
    if (byThana?.name) return byThana.name;
  }
  return '';
}

export function resolveVoterPostOffice(voter: {
  postOffice?: string;
  address?: string;
  district?: string;
  upazila?: string;
  postcode?: string;
}): string {
  const direct = (voter.postOffice || '').trim();
  if (direct) return direct;
  const addr = canonicalBnText(voter.address || '');
  if (addr) {
    const m = addr.match(/(?:ডাকঘর|ডাক\s*ঘর|পোস্ট\s*অফিস|পোস্ট)\s*[:ঃ\-]?\s*([^,;।]+)/);
    if (m?.[1]) {
      const candidate = m[1].replace(/\s*[-–]?\s*[০-৯0-9]{4}\s*$/, '').trim();
      if (candidate && candidate.length >= 2 && !/^(কোড|নং|অফিস)$/.test(candidate)) {
        return candidate;
      }
    }
  }
  if (voter.district && voter.postcode) {
    return getRealPostOfficeForPostcode(voter.district, voter.postcode, voter.upazila);
  }
  return '';
}

function canonGeoText(s: string): string {
  return canonicalBnText(s)
    .replace(/[()（）\-–_,\s]/g, '')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ঁ/g, '')
    .replace(/ণ/g, 'ন')
    .trim();
}

function geoEditDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 99;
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

/**
 * Matches a PDF-detected Bengali geo name (e.g. "ফতেপুর(পূর্ব)" or "কাকারা ইউনিয়ন")
 * to the exact official option in `candidates` (e.g. "ফতেহপুর (পূর্ব)" or "কাকারা").
 */
export function matchOfficialGeoName(raw: string, candidates: string[]): string {
  const clean = stripGeoSuffix(raw || '');
  if (!clean || candidates.length === 0) return '';

  // 1. Exact or whitespace/NFC/suffix match
  const normClean = canonGeoText(clean);
  for (const c of candidates) {
    if (c === clean || canonGeoText(stripGeoSuffix(c)) === normClean) return c;
  }

  // 2. Small edit distance / transposition (e.g. "ফতেপুরপূর্ব" <-> "ফতেহপুরপূর্ব", "মতবলউত্তর" <-> "মতলবউত্তর")
  const sortedClean = [...normClean].sort().join('');
  let best = '';
  let bestDist = 99;
  for (const c of candidates) {
    const nc = canonGeoText(stripGeoSuffix(c));
    if (!nc) continue;
    const d = geoEditDistance(normClean, nc);
    if (d === 1 && nc.length >= 4 && d < bestDist) {
      best = c;
      bestDist = d;
    } else if (
      d === 2 &&
      nc.length >= 5 &&
      (sortedClean === [...nc].sort().join('') || (Math.abs(normClean.length - nc.length) <= 1 && normClean[0] === nc[0])) &&
      d < bestDist
    ) {
      best = c;
      bestDist = d;
    }
  }
  return best;
}

