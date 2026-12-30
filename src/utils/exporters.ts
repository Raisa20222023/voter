import JSZip from 'jszip';
import type { SlipProfile, VoterRecord } from '../types';
import {
  preloadSlipAssets,
  renderA4EightSlipPageCanvas,
  renderVoterSlipCanvas,
} from './slipRenderer';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function sanitizeFileName(raw: string): string {
  return (raw || 'slip').replace(/[^\w\u0980-\u09FF-]+/g, '_').slice(0, 40);
}

export async function downloadSlipPng(voter: VoterRecord, profile: SlipProfile): Promise<void> {
  const canvas = document.createElement('canvas');
  await renderVoterSlipCanvas(canvas, voter, profile);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG_FAILED');
  triggerDownload(blob, `voter_slip_${voter.serial}_${sanitizeFileName(voter.name)}.png`);
}

// Pure client-side multi-page PDF writer embedding JPEG images (landscape A4 or slip ratio)
function buildPdfFromJpegs(
  pages: Array<{ bytes: Uint8Array; imgW: number; imgH: number }>,
  pageWidthPt = 595.28, // A4 portrait width
  pageHeightPt = 362.0 // default slip aspect ratio matching 920:560
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0 placeholder
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    cursor += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const pageCount = pages.length;
  // Obj 1: Catalog
  // Obj 2: Pages
  // For each page i (0..N-1):
  //   pageObj = 3 + i * 3
  //   imgObj  = 4 + i * 3
  //   contObj = 5 + i * 3

  const startObj = (id: number) => {
    offsets[id] = cursor;
    pushStr(`${id} 0 obj\n`);
  };

  startObj(1);
  pushStr(`<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);

  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  startObj(2);
  pushStr(`<< /Type /Pages /Count ${pageCount} /Kids [ ${kids} ] >>\nendobj\n`);

  pages.forEach((p, i) => {
    const pageObj = 3 + i * 3;
    const imgObj = 4 + i * 3;
    const contObj = 5 + i * 3;

    startObj(pageObj);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(
        2
      )}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contObj} 0 R >>\nendobj\n`
    );

    startObj(imgObj);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${p.imgW} /Height ${p.imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`
    );
    pushBytes(p.bytes);
    pushStr('\nendstream\nendobj\n');

    const streamStr = `q\n${pageWidthPt.toFixed(2)} 0 0 ${pageHeightPt.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    startObj(contObj);
    pushStr(`<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`);
  });

  const xrefOffset = cursor;
  const totalObjs = 2 + pageCount * 3 + 1;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < totalObjs; i++) {
    pushStr(`${String(offsets[i] || 0).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(
    chunks.map((c) => new Uint8Array(c)),
    { type: 'application/pdf' }
  );
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

export async function downloadSlipsPdf(
  voters: VoterRecord[],
  profile: SlipProfile,
  fileName?: string
): Promise<void> {
  const canvas = document.createElement('canvas');
  const pages: Array<{ bytes: Uint8Array; imgW: number; imgH: number }> = [];

  for (const voter of voters) {
    await renderVoterSlipCanvas(canvas, voter, profile);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.92);
    pages.push({
      bytes: dataUrlToUint8Array(jpegUrl),
      imgW: canvas.width,
      imgH: canvas.height,
    });
  }

  const pdfBlob = buildPdfFromJpegs(pages, 595.28, 362.0);
  const name =
    fileName ||
    (voters.length === 1
      ? `voter_slip_${voters[0].serial}_${sanitizeFileName(voters[0].name)}.pdf`
      : `voter_slips_${voters.length}.pdf`);
  triggerDownload(pdfBlob, name);
}

export interface BulkA4PdfOptions {
  /** Called after each A4 page finishes rendering */
  onProgress?: (donePages: number, totalPages: number) => void;
  /** Allows cancelling long union/ward exports cleanly */
  signal?: AbortSignal;
  /** Optional max A4 pages per PDF file (e.g. 60 pages = 480 voters per file). 0/undefined = single PDF */
  pagesPerPart?: number;
}

/**
 * Exports a multi-page A4 Portrait PDF packing 8 voter slips per page (2×4 grid).
 * Supports progress reporting, cancellation, adaptive compression, and optional part splitting
 * so entire unions or wards download reliably even on mobile devices.
 */
export async function downloadA4EightSlipsPdf(
  voters: VoterRecord[],
  profile: SlipProfile,
  fileName?: string,
  options?: BulkA4PdfOptions
): Promise<{ parts: number; pages: number }> {
  if (voters.length === 0) return { parts: 0, pages: 0 };

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading failures
    }
  }

  const totalPages = Math.ceil(voters.length / 8);
  const pagesPerPart =
    options?.pagesPerPart && options.pagesPerPart > 0 ? options.pagesPerPart : totalPages;
  const totalParts = Math.ceil(totalPages / pagesPerPart);

  // Adaptive resolution/quality keeps single PDFs crisp while keeping huge unions fast & compact
  const scale = totalPages > 120 ? 0.78 : totalPages > 40 ? 0.88 : 1.0;
  const jpegQuality = totalPages > 120 ? 0.78 : totalPages > 40 ? 0.84 : 0.91;

  const assets = await preloadSlipAssets(profile);
  const canvas = document.createElement('canvas');

  const baseName = (
    fileName ||
    (voters.length === 1
      ? `voter_slip_A4_${voters[0].serial}_${sanitizeFileName(voters[0].name)}.pdf`
      : `voter_slips_A4_8up_${voters.length}.pdf`)
  ).replace(/\.pdf$/i, '');

  let donePages = 0;

  for (let partIdx = 0; partIdx < totalParts; partIdx++) {
    const startPage = partIdx * pagesPerPart;
    const endPage = Math.min(totalPages, startPage + pagesPerPart);
    const pages: Array<{ bytes: Uint8Array; imgW: number; imgH: number }> = [];

    for (let p = startPage; p < endPage; p++) {
      if (options?.signal?.aborted) {
        throw new DOMException('ABORTED', 'AbortError');
      }

      const slice = voters.slice(p * 8, (p + 1) * 8);
      await renderA4EightSlipPageCanvas(canvas, slice, profile, {
        scale,
        assets,
        skipFontWait: true,
      });

      const jpegUrl = canvas.toDataURL('image/jpeg', jpegQuality);
      pages.push({
        bytes: dataUrlToUint8Array(jpegUrl),
        imgW: canvas.width,
        imgH: canvas.height,
      });

      donePages += 1;
      options?.onProgress?.(donePages, totalPages);

      // Yield to event loop so progress bar updates smoothly and cancel button stays responsive
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    const pdfBlob = buildPdfFromJpegs(pages, 595.28, 841.89); // Standard A4 Portrait
    const partName =
      totalParts > 1 ? `${baseName}_part${partIdx + 1}of${totalParts}.pdf` : `${baseName}.pdf`;
    triggerDownload(pdfBlob, partName);

    if (partIdx < totalParts - 1) {
      // Tiny delay between sequential downloads so browsers don't block multi-file triggers
      await new Promise<void>((resolve) => setTimeout(resolve, 350));
    }
  }

  return { parts: totalParts, pages: totalPages };
}

export async function downloadSlipsZip(
  voters: VoterRecord[],
  profile: SlipProfile,
  fileName?: string
): Promise<void> {
  const zip = new JSZip();
  const canvas = document.createElement('canvas');

  for (const voter of voters) {
    await renderVoterSlipCanvas(canvas, voter, profile);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (blob) {
      zip.file(`slip_${voter.serial}_${sanitizeFileName(voter.name)}.png`, blob);
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, fileName || `voter_slips_${voters.length}.zip`);
}
