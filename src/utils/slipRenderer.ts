import { symbolImageUrl } from './symbols3d';
import type { SlipProfile, VoterRecord } from '../types';
import { formatGenderBn, toBnDigits } from './bengali';

export interface SlipTheme {
  id: SlipProfile['themeId'];
  label: string;
  primary: string;
  accent: string;
  lightBg: string;
  border: string;
}

export interface SlipSymbol {
  id: string;
  label: string;
}

export const SLIP_THEMES: SlipTheme[] = [
  { id: 'teal', label: 'টিল সবুজ', primary: '#0b4a56', accent: '#0f766e', lightBg: '#eff7f5', border: '#b8d7d0' },
  { id: 'emerald', label: 'গাঢ় সবুজ', primary: '#115e38', accent: '#15803d', lightBg: '#eff8f2', border: '#b7dfc5' },
  { id: 'slate', label: 'রয়েল স্লেট', primary: '#1e3a5f', accent: '#2563eb', lightBg: '#f0f5fb', border: '#c2d4ec' },
  { id: 'maroon', label: 'ম্যারুন', primary: '#6b1d2f', accent: '#9f1239', lightBg: '#faf2f4', border: '#e4c2ca' },
];

export const SLIP_SYMBOLS: SlipSymbol[] = [
  { id: 'book', label: 'বই' },
  { id: 'pen', label: 'কলম' },
  { id: 'glasses', label: 'চশমা' },
  { id: 'football', label: 'ফুটবল' },
  { id: 'mango', label: 'আম' },
  { id: 'clock', label: 'ঘড়ি' },
  { id: 'star', label: 'তারা' },
  { id: 'lotus', label: 'ফুল' },
  { id: 'lamp', label: 'প্রদীপ' },
  { id: 'cup', label: 'কাপ' },
];

export function getSlipTheme(themeId: SlipProfile['themeId']): SlipTheme {
  return SLIP_THEMES.find((t) => t.id === themeId) || SLIP_THEMES[0];
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${line} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      lines.push(line);
      line = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [line, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (ctx.measureText(clipped).width > maxWidth && clipped.length > 2) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped === rest ? rest : `${clipped}…`);
        return lines;
      }
    }
  }
  lines.push(line);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function readFileAsResizedDataUrl(file: File, maxDim = 480): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.readAsDataURL(file);
  });
  const img = await loadImage(raw);
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return raw;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png', 0.88);
}

export async function renderVoterSlipCanvas(
  canvas: HTMLCanvasElement,
  voter: VoterRecord,
  profile: SlipProfile
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading failures
    }
  }

  canvas.width = 1840;
  canvas.height = 1120;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(2, 2);

  const theme = getSlipTheme(profile.themeId);
  const fontBn = '"Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif';
  const fontMono = '"IBM Plex Mono", "Noto Sans Bengali", ui-monospace, monospace';

  // Background + outer border
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 0, 0, 920, 560, 20);
  ctx.fill();

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 3;
  roundRect(ctx, 10, 10, 900, 540, 14);
  ctx.stroke();

  // Header band
  ctx.fillStyle = theme.primary;
  roundRect(ctx, 10, 10, 900, 98, 12);
  ctx.fill();
  ctx.fillRect(10, 90, 900, 18);

  // Header title & subtitle
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 26px ${fontBn}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(profile.electionTitle || 'ভোটার তথ্য স্লিপ', 34, 48);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `500 16px ${fontBn}`;
  const locationLine = `${voter.union} · ওয়ার্ড ${toBnDigits(voter.ward)} · ${voter.upazila}, ${voter.district}`;
  ctx.fillText(locationLine, 34, 80);

  // Serial box in header
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, 738, 26, 148, 64, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = `500 13px ${fontBn}`;
  ctx.textAlign = 'center';
  ctx.fillText('ভোটার ক্রমিক নং', 812, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 26px ${fontMono}`;
  ctx.fillText(toBnDigits(voter.serial), 812, 74);
  ctx.textAlign = 'left';

  // Left main column width
  const hasSidebar = Boolean(
    profile.candidateName || profile.photoDataUrl || profile.symbolId || profile.customSymbolDataUrl
  );
  const colW = hasSidebar ? 560 : 852;

  // Voter name highlight block
  ctx.fillStyle = theme.lightBg;
  roundRect(ctx, 32, 132, colW, 64, 10);
  ctx.fill();
  ctx.fillStyle = theme.accent;
  ctx.font = `600 13px ${fontBn}`;
  ctx.fillText('ভোটারের নাম', 48, 153);
  ctx.fillStyle = '#112520';
  ctx.font = `700 25px ${fontBn}`;
  ctx.fillText(wrapText(ctx, voter.name, colW - 32, 1)[0], 48, 179);

  // Field rows
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'পিতার নাম', value: voter.father },
    { label: 'মাতার নাম', value: voter.mother },
  ];
  if (profile.showVoterNo) {
    rows.push({ label: 'ভোটার নম্বর', value: voter.voterNo, mono: true });
  }
  const personal: string[] = [];
  if (profile.showDob) personal.push(`জন্ম: ${voter.dob}`);
  personal.push(`লিঙ্গ: ${formatGenderBn(voter)}`);
  rows.push({ label: 'ব্যক্তিগত তথ্য', value: personal.join('  ·  ') });
  if (profile.showAddress) {
    rows.push({ label: 'ঠিকানা', value: voter.address });
  }

  let curY = 222;
  for (const row of rows) {
    ctx.fillStyle = '#536e67';
    ctx.font = `600 15px ${fontBn}`;
    ctx.fillText(`${row.label}:`, 40, curY);
    ctx.fillStyle = '#122923';
    ctx.font = row.mono ? `600 17px ${fontMono}` : `600 17px ${fontBn}`;
    const wrapped = wrapText(ctx, row.value, colW - 138, 2);
    wrapped.forEach((line, idx) => {
      ctx.fillText(line, 148, curY + idx * 24);
    });
    curY += wrapped.length > 1 ? 54 : 34;
    ctx.strokeStyle = '#e7efec';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40, curY - 14);
    ctx.lineTo(32 + colW - 8, curY - 14);
    ctx.stroke();
  }

  // Polling center box
  const center = profile.customCenter.trim() || voter.pollingCenter;
  const booth = profile.boothInfo.trim() || voter.booth || '';

  ctx.fillStyle = theme.lightBg;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.5;
  roundRect(ctx, 32, 408, colW, 82, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.primary;
  ctx.font = `700 14px ${fontBn}`;
  ctx.fillText('ভোটকেন্দ্রের নাম', 48, 432);
  ctx.fillStyle = '#0f241f';
  ctx.font = `600 17px ${fontBn}`;
  wrapText(ctx, center, colW - 155, 2).forEach((line, idx) => {
    ctx.fillText(line, 48, 457 + idx * 21);
  });

  ctx.textAlign = 'right';
  ctx.fillStyle = '#4e6962';
  ctx.font = `600 13px ${fontBn}`;
  ctx.fillText(`পোস্টকোড: ${toBnDigits(voter.postcode)}`, 32 + colW - 16, 432);
  if (booth) {
    ctx.fillStyle = theme.accent;
    ctx.font = `700 15px ${fontBn}`;
    ctx.fillText(booth, 32 + colW - 16, 460);
  }
  ctx.textAlign = 'left';

  // Right candidate / symbol panel
  if (hasSidebar) {
    ctx.fillStyle = '#fafdfc';
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    roundRect(ctx, 616, 132, 272, 358, 12);
    ctx.fill();
    ctx.stroke();

    if (profile.photoDataUrl) {
      try {
        const img = await loadImage(profile.photoDataUrl);
        ctx.save();
        roundRect(ctx, 696, 152, 112, 112, 56);
        ctx.clip();
        const cover = Math.max(112 / img.width, 112 / img.height);
        const dw = img.width * cover;
        const dh = img.height * cover;
        ctx.drawImage(img, 696 + (112 - dw) / 2, 152 + (112 - dh) / 2, dw, dh);
        ctx.restore();
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 3;
        roundRect(ctx, 696, 152, 112, 112, 56);
        ctx.stroke();
      } catch {
        // ignore broken photo
      }
    }

    const symY = profile.photoDataUrl ? 336 : 238;
    const symR = profile.photoDataUrl ? 46 : 58;
    ctx.fillStyle = theme.lightBg;
    ctx.beginPath();
    ctx.arc(752, symY, symR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    const isCustom = profile.symbolId === 'custom' && Boolean(profile.customSymbolDataUrl);
    try {
      const symImg = await loadImage(
        isCustom ? profile.customSymbolDataUrl : symbolImageUrl(profile.symbolId)
      );
      const box = isCustom ? (symR - 6) * 2 : symR * 1.6;
      ctx.save();
      ctx.beginPath();
      ctx.arc(752, symY, symR - 3, 0, Math.PI * 2);
      ctx.clip();
      const scale = Math.min(box / symImg.width, box / symImg.height);
      const dw = symImg.width * scale;
      const dh = symImg.height * scale;
      ctx.drawImage(symImg, 752 - dw / 2, symY - dh / 2, dw, dh);
      ctx.restore();
    } catch {
      // ignore broken symbol image
    }

    ctx.textAlign = 'center';
    if (profile.symbolLabel) {
      ctx.fillStyle = theme.accent;
      ctx.font = `700 15px ${fontBn}`;
      ctx.fillText(`প্রতীক: ${profile.symbolLabel}`, 752, symY + symR + 24);
    }
    if (profile.candidateName) {
      ctx.fillStyle = '#0f241f';
      ctx.font = `700 19px ${fontBn}`;
      const nameY = profile.photoDataUrl ? 434 : 352;
      wrapText(ctx, profile.candidateName, 240, 2).forEach((line, idx) => {
        ctx.fillText(line, 752, nameY + idx * 24);
      });
    }
    ctx.textAlign = 'left';
  }

  // Footer note
  ctx.fillStyle = '#536e67';
  ctx.font = `500 13px ${fontBn}`;
  ctx.textAlign = 'center';
  ctx.fillText('ভোটকেন্দ্রে যাওয়ার সময় এই স্লিপ ও জাতীয় পরিচয়পত্র সাথে রাখুন।', 460, 524);

  ctx.restore();
}

export interface PreloadedSlipAssets {
  photoImg: HTMLImageElement | null;
  symImg: HTMLImageElement | null;
}

export async function preloadSlipAssets(profile: SlipProfile): Promise<PreloadedSlipAssets> {
  let photoImg: HTMLImageElement | null = null;
  if (profile.photoDataUrl) {
    try {
      photoImg = await loadImage(profile.photoDataUrl);
    } catch {
      photoImg = null;
    }
  }
  let symImg: HTMLImageElement | null = null;
  try {
    symImg = await loadImage(
      profile.symbolId === 'custom' && profile.customSymbolDataUrl
        ? profile.customSymbolDataUrl
        : symbolImageUrl(profile.symbolId)
    );
  } catch {
    symImg = null;
  }
  return { photoImg, symImg };
}

/**
 * Renders up to 8 voter slips in a 2×4 grid onto a crisp A4 portrait canvas
 * (1654 × 2339 px ≈ 200 DPI at scale=1 for 210mm × 297mm) with dashed scissor-cut borders.
 */
export async function renderA4EightSlipPageCanvas(
  canvas: HTMLCanvasElement,
  voters: VoterRecord[],
  profile: SlipProfile,
  options?: {
    scale?: number;
    assets?: PreloadedSlipAssets;
    skipFontWait?: boolean;
  }
): Promise<void> {
  if (!options?.skipFontWait && typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading failures
    }
  }

  const pageW = 1654; // 210mm @ 200 DPI logical coordinates
  const pageH = 2339; // 297mm @ 200 DPI logical coordinates
  const scale = Math.max(0.5, Math.min(1.5, options?.scale ?? 1));
  const marginX = 39; // ~5mm
  const marginY = 39; // ~5mm
  const gapX = 24; // ~3mm
  const gapY = 20; // ~2.5mm

  const cellW = (pageW - marginX * 2 - gapX) / 2; // 776px (~98.5mm)
  const cellH = (pageH - marginY * 2 - gapY * 3) / 4; // ~550px (~69.9mm)

  const targetW = Math.round(pageW * scale);
  const targetH = Math.round(pageH * scale);
  if (canvas.width !== targetW) canvas.width = targetW;
  if (canvas.height !== targetH) canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pageW, pageH);

  const theme = getSlipTheme(profile.themeId);
  const fontBn = '"Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif';
  const fontMono = '"IBM Plex Mono", "Noto Sans Bengali", ui-monospace, monospace';
  const hasSidebar = Boolean(
    profile.candidateName || profile.photoDataUrl || profile.symbolId || profile.customSymbolDataUrl
  );

  // Reuse preloaded candidate photo / custom symbol when provided
  const assets = options?.assets ?? (await preloadSlipAssets(profile));
  const { photoImg, symImg } = assets;

  const slice = voters.slice(0, 8);
  for (let i = 0; i < slice.length; i++) {
    const voter = slice[i];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x0 = marginX + col * (cellW + gapX);
    const y0 = marginY + row * (cellH + gapY);

    ctx.save();
    ctx.translate(x0, y0);

    // Outer dashed scissor-cut border
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, 0, 0, cellW, cellH, 14);
    ctx.fill();
    ctx.save();
    ctx.setLineDash([9, 7]);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    roundRect(ctx, 1, 1, cellW - 2, cellH - 2, 14);
    ctx.stroke();
    ctx.restore();

    const pad = 12;
    const innerW = cellW - pad * 2;

    // Header band
    const hdrH = 84;
    ctx.fillStyle = theme.primary;
    roundRect(ctx, pad, pad, innerW, hdrH, 12);
    ctx.fill();

    // Serial badge
    const serW = 122;
    const serH = 62;
    const serX = pad + innerW - serW - 12;
    const serY = pad + 11;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, serX, serY, serW, serH, 10);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `600 14.5px ${fontBn}`;
    ctx.fillText('ক্রমিক নং', serX + serW / 2, serY + 19);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 28px ${fontMono}`;
    ctx.fillText(toBnDigits(voter.serial), serX + serW / 2, serY + 44);

    // Header title + location
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 24px ${fontBn}`;
    const hdrTextW = innerW - serW - 38;
    ctx.fillText(
      wrapText(ctx, profile.electionTitle || 'ভোটার তথ্য স্লিপ', hdrTextW, 1)[0],
      pad + 16,
      pad + 32
    );
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `500 16.5px ${fontBn}`;
    const locLine = `${voter.union} · ওয়ার্ড ${toBnDigits(voter.ward)}${
      voter.upazila ? ` · ${voter.upazila}` : ''
    }`;
    ctx.fillText(wrapText(ctx, locLine, hdrTextW, 1)[0], pad + 16, pad + 62);

    // Middle body geometry
    const bodyY = pad + hdrH + 10;
    const footerH = 26;
    const centerH = 84;
    const centerY = cellH - pad - footerH - centerH;
    const bodyH = centerY - bodyY - 10;

    const sideW = hasSidebar ? 166 : 0;
    const mainW = hasSidebar ? innerW - sideW - 12 : innerW;

    // Name highlight box
    const nameBoxH = 68;
    ctx.fillStyle = theme.lightBg;
    roundRect(ctx, pad, bodyY, mainW, nameBoxH, 10);
    ctx.fill();
    ctx.fillStyle = theme.accent;
    ctx.font = `700 14.5px ${fontBn}`;
    ctx.fillText('ভোটারের নাম', pad + 14, bodyY + 19);
    ctx.fillStyle = '#0f241f';
    ctx.font = `700 24.5px ${fontBn}`;
    ctx.fillText(wrapText(ctx, voter.name, mainW - 28, 1)[0], pad + 14, bodyY + 47);

    // Detail rows
    const infoRows: Array<{ label: string; value: string; mono?: boolean; maxLines?: number }> = [
      { label: 'পিতা', value: voter.father },
      { label: 'মাতা', value: voter.mother },
    ];
    if (profile.showVoterNo) {
      infoRows.push({ label: 'ভোটার নং', value: voter.voterNo, mono: true });
    }
    const personal = [
      profile.showDob ? `জন্ম: ${voter.dob}` : '',
      `লিঙ্গ: ${formatGenderBn(voter)}`,
    ]
      .filter(Boolean)
      .join(' · ');
    infoRows.push({ label: 'তথ্য', value: personal });
    if (profile.showAddress) {
      infoRows.push({ label: 'ঠিকানা', value: voter.address || voter.area, maxLines: 1 });
    }

    let curY = bodyY + nameBoxH + 24;
    const rowStep = Math.min(43, Math.max(32, (bodyH - nameBoxH - 6) / infoRows.length));
    for (const r of infoRows) {
      if (curY > centerY - 14) break;
      ctx.fillStyle = '#536e67';
      ctx.font = `700 17px ${fontBn}`;
      ctx.fillText(`${r.label}:`, pad + 8, curY);
      ctx.fillStyle = '#0f241f';
      ctx.font = r.mono ? `700 18px ${fontMono}` : `700 18px ${fontBn}`;
      const line = wrapText(ctx, r.value, mainW - 108, r.maxLines || 1)[0];
      ctx.fillText(line, pad + 98, curY);
      const divY = curY + rowStep * 0.45;
      if (divY < centerY - 10) {
        ctx.strokeStyle = '#e5eeea';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pad + 8, divY);
        ctx.lineTo(pad + mainW - 6, divY);
        ctx.stroke();
      }
      curY += rowStep;
    }

    // Optional right candidate / symbol sidebar
    if (hasSidebar) {
      const sx = pad + mainW + 12;
      ctx.fillStyle = '#fafdfc';
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.8;
      roundRect(ctx, sx, bodyY, sideW, bodyH, 10);
      ctx.fill();
      ctx.stroke();

      const cx = sx + sideW / 2;
      let sy = bodyY + 16;

      if (photoImg) {
        const pr = 42;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, sy + pr, pr, 0, Math.PI * 2);
        ctx.clip();
        const cover = Math.max((pr * 2) / photoImg.width, (pr * 2) / photoImg.height);
        const dw = photoImg.width * cover;
        const dh = photoImg.height * cover;
        ctx.drawImage(photoImg, cx - dw / 2, sy + pr - dh / 2, dw, dh);
        ctx.restore();
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, sy + pr, pr, 0, Math.PI * 2);
        ctx.stroke();
        sy += pr * 2 + 12;
      } else {
        sy += 24;
      }

      const symR = photoImg ? 34 : 44;
      ctx.fillStyle = theme.lightBg;
      ctx.beginPath();
      ctx.arc(cx, sy + symR, symR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (symImg) {
        const isCustom = profile.symbolId === 'custom' && Boolean(profile.customSymbolDataUrl);
        const box = isCustom ? (symR - 5) * 2 : symR * 1.6;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, sy + symR, symR - 2, 0, Math.PI * 2);
        ctx.clip();
        const scale = Math.min(box / symImg.width, box / symImg.height);
        const dw = symImg.width * scale;
        const dh = symImg.height * scale;
        ctx.drawImage(symImg, cx - dw / 2, sy + symR - dh / 2, dw, dh);
        ctx.restore();
      }
      sy += symR * 2 + 16;

      ctx.textAlign = 'center';
      if (profile.symbolLabel && sy < bodyY + bodyH - 14) {
        ctx.fillStyle = theme.accent;
        ctx.font = `700 15.5px ${fontBn}`;
        ctx.fillText(wrapText(ctx, profile.symbolLabel, sideW - 14, 1)[0], cx, sy);
        sy += 22;
      }
      if (profile.candidateName && sy < bodyY + bodyH - 8) {
        ctx.fillStyle = '#0f241f';
        ctx.font = `700 16px ${fontBn}`;
        wrapText(ctx, profile.candidateName, sideW - 14, 2).forEach((line, li) => {
          if (sy + li * 20 < bodyY + bodyH - 6) {
            ctx.fillText(line, cx, sy + li * 20);
          }
        });
      }
      ctx.textAlign = 'left';
    }

    // Polling center box
    const center = profile.customCenter.trim() || voter.pollingCenter;
    const booth = profile.boothInfo.trim() || voter.booth || '';
    ctx.fillStyle = theme.lightBg;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.6;
    roundRect(ctx, pad, centerY, innerW, centerH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.primary;
    ctx.font = `700 14.5px ${fontBn}`;
    ctx.fillText('ভোটকেন্দ্র', pad + 14, centerY + 20);
    ctx.fillStyle = '#0f241f';
    ctx.font = `700 18.5px ${fontBn}`;
    wrapText(ctx, center, innerW - 170, 2).forEach((line, li) => {
      ctx.fillText(line, pad + 14, centerY + 44 + li * 22);
    });

    ctx.textAlign = 'right';
    if (voter.postcode) {
      ctx.fillStyle = '#4e6962';
      ctx.font = `600 14.5px ${fontBn}`;
      ctx.fillText(`কোড: ${toBnDigits(voter.postcode)}`, pad + innerW - 14, centerY + 24);
    }
    if (booth) {
      ctx.fillStyle = theme.accent;
      ctx.font = `700 16px ${fontBn}`;
      ctx.fillText(booth, pad + innerW - 14, centerY + 52);
    }

    // Footer note
    ctx.textAlign = 'center';
    ctx.fillStyle = '#536e67';
    ctx.font = `600 13.5px ${fontBn}`;
    ctx.fillText(
      'ভোটকেন্দ্রে যাওয়ার সময় এই স্লিপ ও জাতীয় পরিচয়পত্র সাথে রাখুন।',
      cellW / 2,
      cellH - pad - 10
    );

    ctx.restore();
  }

  ctx.restore();
}
