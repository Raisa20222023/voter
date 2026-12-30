import { toEnDigits } from './bengali';
import {
  canonicalBn,
  cleanAddressField,
  correctHeaderWithBdGeo,
  emptyHeader,
  extractWardFromHeaderText,
  type ParsedHeader,
  type ParsedVoter,
} from './ecPostProcessor';

export type FastParsedHeader = ParsedHeader;
export type FastParsedVoter = ParsedVoter;

export interface FastPageResult {
  header: FastParsedHeader;
  voters: FastParsedVoter[];
}

interface PositionedToken {
  str: string;
  x: number;
  y: number;
  width: number;
}

/**
 * Checks whether extracted PDF text is clean Unicode Bengali (not broken legacy Bijoy/ANSI fonts).
 */
export function isCleanUnicodeEcText(rawText: string): boolean {
  if (!rawText || rawText.length < 40) return false;
  // Detect common broken-CMap mojibake characters from Google Docs / legacy Nikosh/Sutonny PDFs
  const mojibakeCount = (rawText.match(/[ïðîûüãñç]/g) || []).length;
  if (mojibakeCount >= 3) return false;

  const hasVoterLabel = rawText.includes('ভোটার নং') || rawText.includes('ভোটার নম্বর');
  const hasName = rawText.includes('নাম:');
  const hasParent = rawText.includes('পিতা:') || rawText.includes('স্বামী:');
  const hasMother = rawText.includes('মাতা:');
  const bnChars = (rawText.match(/[\u0980-\u09FF]/g) || []).length;
  return hasVoterLabel && hasName && hasParent && hasMother && bnChars > 40;
}

function cleanVal(v: string): string {
  return v.replace(/^[\s:ঃ\-]+/, '').replace(/\s+/g, ' ').trim();
}

function extractHeaderFromText(rawTopText: string): FastParsedHeader {
  const topText = canonicalBn(rawTopText);
  const hdr: FastParsedHeader = emptyHeader();
  if (topText.includes('মহিলা')) hdr.gender = 'Female';
  else if (topText.includes('হিজড়া')) hdr.gender = 'Hijra';
  else if (topText.includes('পুরুষ')) hdr.gender = 'Male';

  const pick = (re: RegExp) => {
    const m = topText.match(re);
    return m?.[1] ? cleanVal(m[1]) : '';
  };

  hdr.region = pick(/অঞ্চল\s*[:ঃ]\s*([^\n]+?)(?=\s*জেলা\s*[:ঃ]|$)/);
  hdr.district = pick(/জেলা\s*[:ঃ]\s*([^\n]+?)(?=\s*উপজেলা|\s*থানা|$)/);
  hdr.upazila = pick(
    /উপজেলা\s*(?:\/\s*থানা)?\s*[:ঃ]\s*([^\n]+?)(?=\s*সিটি|\s*পৌরসভা|\s*ইউনিয়ন|\s*ইউপি|\s*ওয়ার্ড|$)/
  );
  hdr.union = pick(
    /(?:ইউনিয়ন(?:\s*\/\s*(?:ওয়ার্ড|পৌরসভা|ক্যান্ট[^:ঃ]*)|\s*পরিষদ)?|ইউপি)\s*[:ঃ]\s*([^\n]+?)(?=\s*ওয়ার্ড|\s*ডাকঘর|\s*পোস্ট|$)/
  );
  hdr.ward = extractWardFromHeaderText(topText);
  if (!hdr.ward) {
    for (const line of topText.split(/\n+/)) {
      const w = extractWardFromHeaderText(line);
      if (w) {
        hdr.ward = w;
        break;
      }
    }
  }
  hdr.postOffice = pick(/ডাকঘর\s*[:ঃ]\s*([^\n]+?)(?=\s*পোস্ট\s*কোড|$)/);
  hdr.postcode = toEnDigits(pick(/পোস্ট\s*কোড\s*[:ঃ]\s*([০-৯0-9]+)/)).replace(/\D+/g, '');
  hdr.voterAreaName = pick(
    /ভোটার\s*এলাকার\s*নাম\s*[:ঃ]\s*([^\n]+?)(?=\s*ভোটার\s*এলাকার\s*নম্বর|\s*ভোটার\s*এলাকার\s*নং|$)/
  );
  hdr.voterAreaCode = toEnDigits(
    pick(/ভোটার\s*এলাকার\s*(?:নম্বর|নং)\s*[:ঃ]\s*([০-৯0-9]+)/)
  ).replace(/\D+/g, '');
  correctHeaderWithBdGeo(hdr);
  return hdr;
}

function parseSingleVoterBlock(blockText: string, header: FastParsedHeader): FastParsedVoter | null {
  const normalized = blockText.replace(/\r/g, '');
  const serialMatch = normalized.match(/([০-৯0-9]{1,5})\s*[.\-।]\s*নাম\s*[:ঃ]/);
  const nameMatch = normalized.match(/নাম\s*[:ঃ]\s*([^\n]+?)(?=\s*ভোটার\s*নং|\s*ভোটার\s*নম্বর|\n|$)/);
  if (!nameMatch) return null;

  const voterNoMatch = normalized.match(/ভোটার\s*(?:নং|নম্বর)\s*[:ঃ]?\s*([০-৯0-9\s]{6,20})/);
  const fatherMatch = normalized.match(
    /পিতা\s*[:ঃ]\s*([^\n]+?)(?=\s*মাতা\s*[:ঃ]|\s*স্বামী\s*[:ঃ]|\s*স্ত্রী\s*[:ঃ]|\n|$)/
  );
  const spouseMatch = normalized.match(
    /(?:স্বামী|স্ত্রী)\s*[:ঃ]\s*([^\n]+?)(?=\s*মাতা\s*[:ঃ]|\s*পিতা\s*[:ঃ]|\s*পেশা\s*[:ঃ]|\n|$)/
  );
  const motherMatch = normalized.match(
    /মাতা\s*[:ঃ]\s*([^\n]+?)(?=\s*পেশা\s*[:ঃ]|\s*জন্ম\s*তারিখ|\n|$)/
  );
  const profMatch = normalized.match(
    /পেশা\s*[:ঃ]\s*([^,\n]+?)(?=\s*[,;]?\s*জন্ম\s*তারিখ|\n|$)/
  );
  const dobMatch = normalized.match(
    /জন্ম\s*তারিখ\s*[:ঃ]\s*([০-৯0-9]{1,2}\s*[\/\-.\s]\s*[০-৯0-9]{1,2}\s*[\/\-.\s]\s*[০-৯0-9]{4})/
  );
  const addrMatch = normalized.match(/ঠিকানা\s*[:ঃ]\s*([\s\S]+)$/);

  const serialDigits = serialMatch ? toEnDigits(serialMatch[1]).replace(/\D+/g, '') : '';
  const voterNoDigits = voterNoMatch ? toEnDigits(voterNoMatch[1]).replace(/\D+/g, '') : '';
  const dobClean = dobMatch ? toEnDigits(dobMatch[1]).replace(/\s+/g, '').replace(/[-.]/g, '/') : '';

  const cancelWord = /মৃত/.test(normalized)
    ? 'মৃত'
    : /স্থানান্তরিত/.test(normalized)
    ? 'স্থানান্তরিত'
    : /কর্তন/.test(normalized)
    ? 'কর্তন'
    : '';

  const nameVal = cleanVal(nameMatch[1]);
  const fatherVal = fatherMatch ? cleanVal(fatherMatch[1]) : spouseMatch ? cleanVal(spouseMatch[1]) : '';
  const spouseVal = spouseMatch ? cleanVal(spouseMatch[1]) : '';
  const motherVal = motherMatch ? cleanVal(motherMatch[1]) : '';
  const addrVal = addrMatch
    ? cleanAddressField(addrMatch[1], header, [nameVal, fatherVal, spouseVal, motherVal])
    : '';

  return {
    serial: serialDigits ? Number(serialDigits) : 0,
    name: nameVal,
    voterNo: voterNoDigits,
    father: fatherVal,
    spouse: spouseVal,
    mother: motherVal,
    profession: profMatch ? cleanVal(profMatch[1]) : '',
    dob: dobClean,
    address: addrVal,
    cancelled: cancelWord.length > 0,
    cancelReason: cancelWord,
  };
}

/**
 * Instant zero-API parser for clean Unicode EC Bangladesh 3-column voter list PDF pages.
 * Returns null if the page text is scanned or uses broken legacy fonts.
 */
export function tryFastParseUnicodeEcPage(
  items: Array<{ str?: string; transform?: number[]; width?: number }>,
  pageWidth: number
): FastPageResult | null {
  const tokens: PositionedToken[] = [];
  for (const item of items) {
    const str = String(item.str || '');
    if (!str.trim()) continue;
    const tr = item.transform || [1, 0, 0, 1, 0, 0];
    tokens.push({
      str,
      x: tr[4] || 0,
      y: tr[5] || 0,
      width: item.width || 0,
    });
  }

  const fullRaw = tokens.map((t) => t.str).join(' ');
  if (!isCleanUnicodeEcText(fullRaw)) return null;

  // Anchor on actual voter "নাম:" labels (excluding header's "এলাকার নাম:") so header numbers like "১নং/০২." never cut off the header
  const nameAnchors = tokens
    .filter(
      (t) =>
        (/নাম\s*[:ঃ]/.test(t.str) && !/এলাকার\s*নাম|পিতার\s*নাম|মাতার\s*নাম/.test(t.str)) ||
        /^[০-৯0-9]{1,5}\s*[.\-।]\s*নাম/.test(t.str.trim())
    )
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const serialAnchors =
    nameAnchors.length > 0
      ? nameAnchors
      : tokens
          .filter((t) => /^[০-৯0-9]{1,5}\s*[.\-।]$/.test(t.str.trim()))
          .sort((a, b) => b.y - a.y || a.x - b.x);

  const firstVoterY = serialAnchors.length > 0 ? serialAnchors[0].y + 2 : 0;
  const headerTokens = tokens
    .filter((t) => t.y > firstVoterY)
    .sort((a, b) => b.y - a.y || a.x - b.x);

  // Bucket header tokens into horizontal Y-lines so left/right columns never interleave
  const headerLines: Array<{ y: number; items: PositionedToken[] }> = [];
  for (const tk of headerTokens) {
    const lastLine = headerLines[headerLines.length - 1];
    if (lastLine && Math.abs(lastLine.y - tk.y) < 5) {
      lastLine.items.push(tk);
    } else {
      headerLines.push({ y: tk.y, items: [tk] });
    }
  }
  const orderedHeaderText = headerLines
    .map((ln) =>
      ln.items
        .sort((a, b) => a.x - b.x)
        .map((t) => t.str)
        .join(' ')
    )
    .join('\n');

  const header = extractHeaderFromText(orderedHeaderText);
  if (!header.ward) {
    const midX = pageWidth * 0.5;
    const leftText = headerLines
      .map((ln) =>
        ln.items
          .filter((t) => t.x < midX)
          .sort((a, b) => a.x - b.x)
          .map((t) => t.str)
          .join(' ')
      )
      .join('\n');
    const rightText = headerLines
      .map((ln) =>
        ln.items
          .filter((t) => t.x >= midX)
          .sort((a, b) => a.x - b.x)
          .map((t) => t.str)
          .join(' ')
      )
      .join('\n');
    header.ward =
      extractWardFromHeaderText(leftText) || extractWardFromHeaderText(rightText) || '';
  }

  const colWidth = pageWidth / 3;
  const bodyTokens = tokens.filter((t) => t.y <= firstVoterY);

  const voters: FastParsedVoter[] = [];
  for (let col = 0; col < 3; col++) {
    const colStart = col * colWidth - 10;
    const colEnd = (col + 1) * colWidth + 10;
    const colTokens = bodyTokens
      .filter((t) => t.x >= colStart && t.x < colEnd)
      .sort((a, b) => b.y - a.y || a.x - b.x);

    const lines: Array<{ y: number; text: string }> = [];
    for (const tk of colTokens) {
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - tk.y) < 4) {
        last.text += ' ' + tk.str;
      } else {
        lines.push({ y: tk.y, text: tk.str });
      }
    }

    let currentBlock: string[] = [];
    for (const ln of lines) {
      const startsNewVoter =
        /^[০-৯0-9]{1,5}\s*[.\-।]\s*নাম\s*[:ঃ]/.test(ln.text.trim()) ||
        (currentBlock.length > 2 &&
          /নাম\s*[:ঃ]/.test(ln.text) &&
          !/পিতার\s*নাম|মাতার\s*নাম|এলাকার\s*নাম/.test(ln.text));

      if (startsNewVoter && currentBlock.length > 0) {
        const parsed = parseSingleVoterBlock(currentBlock.join('\n'), header);
        if (parsed) voters.push(parsed);
        currentBlock = [ln.text];
      } else {
        currentBlock.push(ln.text);
      }
    }
    if (currentBlock.length > 0) {
      const parsed = parseSingleVoterBlock(currentBlock.join('\n'), header);
      if (parsed) voters.push(parsed);
    }
  }

  if (voters.length < 1) return null;
  voters.sort((a, b) => a.serial - b.serial);
  return { header, voters };
}
