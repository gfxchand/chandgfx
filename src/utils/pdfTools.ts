import * as pdfjsLib from 'pdfjs-dist';
import { jsPDF } from 'jspdf';
import { IdCardPresetId } from '../types/print';

// Configure bundled worker URL so pdf.js runs 100% locally offline with zero CDN dependency
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface RenderedPdfPage {
  pageNumber: number;
  totalPages: number;
  canvas: HTMLCanvasElement;
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  nativeWidthMm: number;
  nativeHeightMm: number;
}

export class PdfPasswordRequiredError extends Error {
  public readonly incorrectPassword: boolean;
  constructor(incorrectPassword: boolean) {
    super(incorrectPassword ? 'Incorrect PDF password' : 'PDF password required');
    this.name = 'PdfPasswordRequiredError';
    this.incorrectPassword = incorrectPassword;
  }
}

/**
 * Loads a PDF from raw ArrayBuffer (with optional password in memory only) and renders requested pages at 300 DPI.
 */
export async function renderPdfPages(params: {
  data: ArrayBuffer;
  password?: string;
  maxPages?: number;
  dpi?: number;
}): Promise<RenderedPdfPage[]> {
  const dpi = params.dpi ?? 300;
  // Clone buffer because pdf.js transfers/detaches the ArrayBuffer to worker
  const cloned = params.data.slice(0);

  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  const task = pdfjsLib.getDocument({
    data: new Uint8Array(cloned),
    password: params.password || undefined,
  });
  try {
    pdfDoc = await task.promise;
  } catch (err: unknown) {
    const e = err as { name?: string; code?: number };
    if (e?.name === 'PasswordException') {
      const isIncorrect = e.code === 2; // PasswordResponses.INCORRECT_PASSWORD === 2
      throw new PdfPasswordRequiredError(isIncorrect);
    }
    throw err;
  }

  const totalPages = pdfDoc.numPages;
  const limit = params.maxPages ? Math.min(totalPages, params.maxPages) : totalPages;
  const pages: RenderedPdfPage[] = [];

  for (let p = 1; p <= limit; p++) {
    const page = await pdfDoc.getPage(p);
    // PDF points are 72 pt per inch
    const baseViewport = page.getViewport({ scale: 1 });
    const nativeWidthMm = (baseViewport.width / 72) * 25.4;
    const nativeHeightMm = (baseViewport.height / 72) * 25.4;

    const scale = dpi / 72;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;

    pages.push({
      pageNumber: p,
      totalPages,
      canvas,
      dataUrl: canvas.toDataURL('image/png'),
      widthPx: canvas.width,
      heightPx: canvas.height,
      nativeWidthMm,
      nativeHeightMm,
    });
  }

  await task.destroy();
  return pages;
}

/**
 * Standard Indian ID PDF cutout coordinates (normalized 0..1 on A4 page 1) for e-Aadhaar, e-PAN, etc.
 * Cuts front and back cards cleanly from the lower printable cut-line section of UIDAI e-Aadhaar / NSDL e-PAN PDFs.
 */
export function autoCropIdCardsFromPdfPage(
  pageCanvas: HTMLCanvasElement,
  preset: IdCardPresetId
): { frontDataUrl: string; backDataUrl: string; frontW: number; frontH: number; backW: number; backH: number } {
  const w = pageCanvas.width;
  const h = pageCanvas.height;

  // Standard UIDAI e-Aadhaar bottom cut-out region sits around y=0.69..0.90, left half = front, right half = back
  // e-PAN sits around y=0.68..0.89
  let frontRect = { x: 0.055, y: 0.69, w: 0.43, h: 0.205 };
  let backRect = { x: 0.515, y: 0.69, w: 0.43, h: 0.205 };

  if (preset === 'pan') {
    frontRect = { x: 0.06, y: 0.68, w: 0.42, h: 0.20 };
    backRect = { x: 0.52, y: 0.68, w: 0.42, h: 0.20 };
  } else if (preset === 'ayushman' || preset === 'voter' || preset === 'dl') {
    frontRect = { x: 0.06, y: 0.14, w: 0.42, h: 0.22 };
    backRect = { x: 0.52, y: 0.14, w: 0.42, h: 0.22 };
  }

  const extract = (r: { x: number; y: number; w: number; h: number }) => {
    const sx = Math.round(r.x * w);
    const sy = Math.round(r.y * h);
    const sw = Math.max(100, Math.round(r.w * w));
    const sh = Math.max(60, Math.round(r.h * h));
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const octx = out.getContext('2d')!;
    octx.drawImage(pageCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return { dataUrl: out.toDataURL('image/png'), width: sw, height: sh };
  };

  const front = extract(frontRect);
  const back = extract(backRect);

  return {
    frontDataUrl: front.dataUrl,
    backDataUrl: back.dataUrl,
    frontW: front.width,
    frontH: front.height,
    backW: back.width,
    backH: back.height,
  };
}

export interface PrintableSheetData {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
}

/**
 * Exports one or more 300 DPI rendered sheets into a single exact-millimetre PDF via jsPDF.
 */
export function downloadSheetsAsPdf(sheets: PrintableSheetData[], filename: string): void {
  if (sheets.length === 0) return;

  const first = sheets[0];
  const orientation = first.widthMm > first.heightMm ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: [first.widthMm, first.heightMm],
    compress: true,
  });

  sheets.forEach((sheet, idx) => {
    const sheetOrient = sheet.widthMm > sheet.heightMm ? 'landscape' : 'portrait';
    if (idx > 0) {
      doc.addPage([sheet.widthMm, sheet.heightMm], sheetOrient);
    }
    doc.addImage(sheet.dataUrl, 'JPEG', 0, 0, sheet.widthMm, sheet.heightMm, undefined, 'FAST');
  });

  doc.save(filename);
}

/**
 * Injects an exact `@page` CSS rule matching the active sheet's physical millimetre size,
 * mounts the 300 DPI sheets into `#oneclick-print-stage`, and triggers browser print.
 */
export function printSheetsExactMm(sheets: PrintableSheetData[]): void {
  if (sheets.length === 0) return;
  const stage = document.getElementById('oneclick-print-stage');
  if (!stage) return;

  const first = sheets[0];
  const styleId = 'oneclick-dynamic-page-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = `
    @page {
      size: ${first.widthMm}mm ${first.heightMm}mm;
      margin: 0mm;
    }
  `;

  stage.innerHTML = '';
  sheets.forEach((sheet) => {
    const pageDiv = document.createElement('div');
    pageDiv.className = 'print-sheet-page';
    pageDiv.style.width = `${sheet.widthMm}mm`;
    pageDiv.style.height = `${sheet.heightMm}mm`;

    const img = document.createElement('img');
    img.src = sheet.dataUrl;
    img.alt = 'Print sheet';
    pageDiv.appendChild(img);
    stage.appendChild(pageDiv);
  });

  window.setTimeout(() => {
    window.print();
  }, 80);
}
