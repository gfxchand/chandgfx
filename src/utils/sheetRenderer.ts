import {
  CardSideData,
  DocPageItem,
  DocSettings,
  FaceBox,
  IdCardSettings,
  IdCustomerEntry,
  PassportBgPreset,
  PassportSettings,
} from '../types/print';
import {
  computeDocumentPagePlacement,
  computeFaceCropRect,
  computeIdCardSheetLayout,
  computePassportGrid,
  getDocMarginMm,
  getDocPaperDimensionsMm,
  getPassportPhotoDimensionsMm,
  mmToPx,
  PAPER_SIZES_MM,
  PRINT_DPI,
} from './printMath';
import { warpPerspectiveToCanvas } from './perspective';
import { applyColorCorrectionBuffer } from './colorCorrection';

export function resolvePassportBgHex(preset: PassportBgPreset, customColor: string): string | null {
  switch (preset) {
    case 'original':
    case 'transparent':
      return null;
    case 'white':
      return '#FFFFFF';
    case 'blue':
      return '#1D6FE2';
    case 'lightblue':
      return '#D6ECFF';
    case 'red':
      return '#C81E2B';
    case 'custom':
      return customColor || '#FFFFFF';
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Prepares the cropped/rotated/flipped/tilted base portrait canvas before segmentation & color correction.
 * Guarantees mask dimensions match the exact output photo dimensions!
 */
export function renderPassportBaseCropCanvas(params: {
  sourceImage: HTMLImageElement;
  face: FaceBox | null;
  settings: PassportSettings;
  dpi?: number;
}): { canvas: HTMLCanvasElement; outW: number; outH: number; photoH: number; stripH: number } {
  const dpi = params.dpi ?? PRINT_DPI;
  const { widthMm, heightMm } = getPassportPhotoDimensionsMm(
    params.settings.sizePreset,
    params.settings.customWidthMm,
    params.settings.customHeightMm
  );

  const outW = Math.max(60, mmToPx(widthMm, dpi));
  const outH = Math.max(60, mmToPx(heightMm, dpi));
  const stripH = params.settings.showNameDate ? Math.round(outH * 0.16) : 0;
  const photoH = outH - stripH;

  // Apply 90° rotation first if needed so crop math sees upright image
  let workingSource: HTMLImageElement | HTMLCanvasElement = params.sourceImage;
  let workingW = params.sourceImage.naturalWidth;
  let workingH = params.sourceImage.naturalHeight;

  if (params.settings.rotationDeg !== 0) {
    const is90 = params.settings.rotationDeg === 90 || params.settings.rotationDeg === 270;
    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = is90 ? workingH : workingW;
    rotCanvas.height = is90 ? workingW : workingH;
    const rctx = rotCanvas.getContext('2d')!;
    rctx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
    rctx.rotate((params.settings.rotationDeg * Math.PI) / 180);
    rctx.drawImage(params.sourceImage, -workingW / 2, -workingH / 2, workingW, workingH);
    workingSource = rotCanvas;
    workingW = rotCanvas.width;
    workingH = rotCanvas.height;
  }

  const crop = computeFaceCropRect({
    imageWidth: workingW,
    imageHeight: workingH,
    targetAspect: outW / Math.max(1, photoH),
    face: params.settings.rotationDeg === 0 ? params.face : null,
    zoom: params.settings.zoom,
    offsetX: params.settings.offsetX,
    offsetY: params.settings.offsetY,
  });

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = photoH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, photoH);

  ctx.save();
  ctx.translate(outW / 2, photoH / 2);
  if (params.settings.flipHorizontal) {
    ctx.scale(-1, 1);
  }
  if (params.settings.tiltDeg !== 0) {
    // Slight scale compensation so corners never reveal white triangles when straightening tilt
    const rad = (params.settings.tiltDeg * Math.PI) / 180;
    const scaleBoost = 1 + Math.abs(Math.sin(rad)) * 0.45;
    ctx.scale(scaleBoost, scaleBoost);
    ctx.rotate(rad);
  }
  ctx.drawImage(workingSource, crop.sx, crop.sy, crop.sw, crop.sh, -outW / 2, -photoH / 2, outW, photoH);
  ctx.restore();

  return { canvas, outW, outH, photoH, stripH };
}

/**
 * Renders a single processed passport photo canvas with:
 * 1. Face-centered crop + tilt/rotate/flip customization
 * 2. Background removal (solid studio color or transparent PNG)
 * 3. Full color correction (brightness, contrast, saturation, warmth, sharpness, auto-balance)
 * 4. Optional Name & Date strip + optional thin frame border
 */
export function renderSinglePassportPhoto(params: {
  sourceImage: HTMLImageElement;
  face: FaceBox | null;
  settings: PassportSettings;
  foregroundMask: Float32Array | null;
  customerName: string;
  customerDate: string;
  dpi?: number;
  allowTransparentOutput?: boolean;
}): HTMLCanvasElement {
  const dpi = params.dpi ?? PRINT_DPI;
  const { canvas: basePhoto, outW, outH, photoH, stripH } = renderPassportBaseCropCanvas({
    sourceImage: params.sourceImage,
    face: params.face,
    settings: params.settings,
    dpi,
  });

  const bctx = basePhoto.getContext('2d', { willReadFrequently: true })!;
  const imgData = bctx.getImageData(0, 0, outW, photoH);

  const isTransparent = params.settings.bgPreset === 'transparent';
  const bgHex = resolvePassportBgHex(params.settings.bgPreset, params.settings.customBgColor);
  const bgRgb = bgHex ? hexToRgb(bgHex) : isTransparent && !params.allowTransparentOutput ? ([255, 255, 255] as [number, number, number]) : null;

  applyColorCorrectionBuffer({
    data: imgData.data,
    width: outW,
    height: photoH,
    correction: params.settings.color,
    foregroundMask: params.settings.bgPreset !== 'original' ? params.foregroundMask : null,
    bgRgb,
    transparentBg: isTransparent && Boolean(params.allowTransparentOutput),
  });

  bctx.putImageData(imgData, 0, 0);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

  if (!(isTransparent && params.allowTransparentOutput)) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.drawImage(basePhoto, 0, 0, outW, photoH);

  // Optional Name & Date strip below photo
  if (params.settings.showNameDate && stripH > 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, photoH, outW, stripH);

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = Math.max(1, Math.round(dpi / 220));
    ctx.beginPath();
    ctx.moveTo(0, photoH + 0.5);
    ctx.lineTo(outW, photoH + 0.5);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const nameText = (params.customerName || '').trim().toUpperCase();
    const dateText = (params.customerDate || '').trim();

    if (nameText && dateText) {
      const nameSize = Math.max(9, Math.round(stripH * 0.36));
      const dateSize = Math.max(8, Math.round(stripH * 0.32));
      ctx.font = `700 ${nameSize}px "Plus Jakarta Sans", Arial, sans-serif`;
      ctx.fillText(nameText, outW / 2, photoH + stripH * 0.34, outW - 10);
      ctx.font = `600 ${dateSize}px "JetBrains Mono", monospace`;
      ctx.fillText(dateText, outW / 2, photoH + stripH * 0.74, outW - 10);
    } else {
      const singleText = nameText || dateText || 'NAME / DATE';
      const fontSize = Math.max(10, Math.round(stripH * 0.44));
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
      ctx.fillStyle = nameText || dateText ? '#0F172A' : '#94A3B8';
      ctx.fillText(singleText, outW / 2, photoH + stripH * 0.52, outW - 10);
    }
  }

  // Optional Photo Frame Border
  if (params.settings.borderStyle !== 'none') {
    const bw = Math.max(1, Math.round(dpi / 150));
    ctx.strokeStyle = params.settings.borderStyle === 'thin-black' ? '#0F172A' : '#94A3B8';
    ctx.lineWidth = bw;
    ctx.strokeRect(bw / 2, bw / 2, outW - bw, outH - bw);
  }

  return canvas;
}

export function renderPassportSheetCanvas(params: {
  singlePhotoCanvas: HTMLCanvasElement;
  settings: PassportSettings;
  calibrationScale: number;
  dpi?: number;
}): { canvas: HTMLCanvasElement; widthMm: number; heightMm: number; copies: number; maxCopies: number } {
  const dpi = params.dpi ?? PRINT_DPI;
  const { widthMm: photoW, heightMm: photoH } = getPassportPhotoDimensionsMm(
    params.settings.sizePreset,
    params.settings.customWidthMm,
    params.settings.customHeightMm
  );

  const layout = computePassportGrid({
    paper: params.settings.paper,
    photoWidthMm: photoW,
    photoHeightMm: photoH,
    requestedCopies: params.settings.copies,
    calibrationScale: params.calibrationScale,
  });

  const sheetW = mmToPx(layout.paperWidthMm, dpi);
  const sheetH = mmToPx(layout.paperHeightMm, dpi);
  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  for (const slot of layout.slots) {
    const x = mmToPx(slot.xMm, dpi);
    const y = mmToPx(slot.yMm, dpi);
    const w = mmToPx(slot.widthMm, dpi);
    const h = mmToPx(slot.heightMm, dpi);

    // If transparent BG selected, draw subtle checkerboard ONLY in low-DPI preview? No—on white paper it prints white!
    ctx.drawImage(params.singlePhotoCanvas, x, y, w, h);

    if (params.settings.cutGuides) {
      ctx.save();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = Math.max(1, Math.round(dpi / 240));
      ctx.setLineDash([Math.round(dpi / 45), Math.round(dpi / 55)]);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      const tick = Math.round(dpi * 0.055);
      ctx.setLineDash([]);
      ctx.strokeStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(x - tick, y);
      ctx.lineTo(x, y);
      ctx.moveTo(x, y - tick);
      ctx.lineTo(x, y);
      ctx.moveTo(x + w, y - tick);
      ctx.lineTo(x + w, y);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w + tick, y);
      ctx.moveTo(x + w, y + h);
      ctx.lineTo(x + w + tick, y + h);
      ctx.moveTo(x + w, y + h);
      ctx.lineTo(x + w, y + h + tick);
      ctx.moveTo(x - tick, y + h);
      ctx.lineTo(x, y + h);
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + h + tick);
      ctx.stroke();
      ctx.restore();
    }
  }

  return {
    canvas,
    widthMm: layout.paperWidthMm,
    heightMm: layout.paperHeightMm,
    copies: layout.effectiveCopies,
    maxCopies: layout.maxCopies,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function renderProcessedIdCardSide(params: {
  side: CardSideData;
  sourceImage: HTMLImageElement;
  cardWidthMm: number;
  cardHeightMm: number;
  settings: IdCardSettings;
  maskAadhaar: boolean;
  maskYPercent: number;
  dpi?: number;
}): HTMLCanvasElement {
  const dpi = params.dpi ?? PRINT_DPI;
  const targetW = mmToPx(params.cardWidthMm, dpi);
  const targetH = mmToPx(params.cardHeightMm, dpi);

  const isRot90 = params.side.rotationDeg === 90 || params.side.rotationDeg === 270;
  const warpW = isRot90 ? targetH : targetW;
  const warpH = isRot90 ? targetW : targetH;

  const warped = warpPerspectiveToCanvas(params.sourceImage, params.side.corners, warpW, warpH);

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);

  ctx.save();
  ctx.translate(targetW / 2, targetH / 2);
  ctx.rotate((params.side.rotationDeg * Math.PI) / 180);
  ctx.drawImage(warped, -warpW / 2, -warpH / 2, warpW, warpH);
  ctx.restore();

  // Apply full Color Correction, Background Whitening, and optional Grayscale
  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  applyColorCorrectionBuffer({
    data: imgData.data,
    width: targetW,
    height: targetH,
    correction: params.settings.color,
    forceGrayscale: params.settings.grayscale,
  });
  ctx.putImageData(imgData, 0, 0);

  // Optional UIDAI Aadhaar 8-digit masking
  if (params.maskAadhaar) {
    const maskY = Math.round(targetH * params.maskYPercent);
    const maskH = Math.round(targetH * 0.115);
    const maskX = Math.round(targetW * 0.25);
    const maskW = Math.round(targetW * 0.34);

    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(maskX, maskY - maskH / 2, maskW, maskH);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = Math.max(1, Math.round(dpi / 220));
    ctx.strokeRect(maskX, maskY - maskH / 2, maskW, maskH);

    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(maskH * 0.62)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('XXXX XXXX', maskX + maskW / 2, maskY + 1);
    ctx.restore();
  }

  return out;
}

export function renderIdCardSheetCanvas(params: {
  customers: IdCustomerEntry[];
  imageMap: Record<string, HTMLImageElement>;
  settings: IdCardSettings;
  calibrationScale: number;
  dpi?: number;
}): { canvas: HTMLCanvasElement; widthMm: number; heightMm: number; cardCount: number } {
  const dpi = params.dpi ?? PRINT_DPI;
  const layout = computeIdCardSheetLayout({
    customers: params.customers.map((c) => ({
      id: c.id,
      cardWidthMm: c.cardWidthMm,
      cardHeightMm: c.cardHeightMm,
      hasFront: Boolean(c.front),
      hasBack: Boolean(c.back),
    })),
    layout: params.settings.layout,
    calibrationScale: params.calibrationScale,
  });

  const sheetW = mmToPx(layout.paperWidthMm, dpi);
  const sheetH = mmToPx(layout.paperHeightMm, dpi);
  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  let cardCount = 0;
  const cornerRadiusPx = params.settings.roundedCorners ? mmToPx(2.8, dpi) : 0;

  for (const pl of layout.placements) {
    const cust = params.customers.find((c) => c.id === pl.customerId);
    if (!cust) continue;
    const sideData = pl.side === 'front' ? cust.front : cust.back;
    if (!sideData) continue;
    const img = params.imageMap[sideData.id];
    if (!img) continue;

    const cardCanvas = renderProcessedIdCardSide({
      side: sideData,
      sourceImage: img,
      cardWidthMm: cust.cardWidthMm,
      cardHeightMm: cust.cardHeightMm,
      settings: params.settings,
      maskAadhaar: cust.maskAadhaar && pl.side === 'front',
      maskYPercent: cust.maskYPercent,
      dpi,
    });

    const x = mmToPx(pl.xMm, dpi);
    const y = mmToPx(pl.yMm, dpi);
    const w = mmToPx(pl.widthMm, dpi);
    const h = mmToPx(pl.heightMm, dpi);

    ctx.save();
    if (cornerRadiusPx > 0) {
      drawRoundedRectPath(ctx, x, y, w, h, cornerRadiusPx);
      ctx.clip();
    }
    ctx.drawImage(cardCanvas, x, y, w, h);
    ctx.restore();
    cardCount++;

    if (params.settings.cardBorder) {
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1, Math.round(dpi / 220));
      if (cornerRadiusPx > 0) {
        drawRoundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, cornerRadiusPx);
        ctx.stroke();
      } else {
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }
      ctx.restore();
    }

    if (params.settings.cutGuides) {
      ctx.save();
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = Math.max(1, Math.round(dpi / 240));
      ctx.setLineDash([Math.round(dpi / 45), Math.round(dpi / 55)]);
      ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
      ctx.restore();
    }
  }

  return {
    canvas,
    widthMm: layout.paperWidthMm,
    heightMm: layout.paperHeightMm,
    cardCount,
  };
}

/**
 * Renders 1 document sheet (either 1 page or 2-Up side-by-side pair) with full customization:
 * A4/Legal/Letter/Custom mm, Portrait/Landscape, Fit/Fill/Actual/Custom %, color correction,
 * paper background whitening, optional top header text, and optional bottom page number.
 */
export function renderDocumentSheetCanvas(params: {
  sheetPages: DocPageItem[];
  sheetIndex: number;
  totalSheets: number;
  imageMap: Record<string, HTMLImageElement>;
  settings: DocSettings;
  calibrationScale: number;
  dpi?: number;
}): { canvas: HTMLCanvasElement; widthMm: number; heightMm: number } {
  const dpi = params.dpi ?? PRINT_DPI;
  const spec = getDocPaperDimensionsMm(
    params.settings.paper,
    params.settings.orientation,
    params.settings.customWidthMm,
    params.settings.customHeightMm
  );

  const sheetW = mmToPx(spec.widthMm, dpi);
  const sheetH = mmToPx(spec.heightMm, dpi);
  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const marginMm = getDocMarginMm(params.settings.margin);
  const headerReserveMm = params.settings.headerText.trim() ? 8 : 0;
  const footerReserveMm = params.settings.showPageNumbers ? 8 : 0;
  const usableX = marginMm;
  const usableY = marginMm + headerReserveMm;
  const usableW = Math.max(10, spec.widthMm - marginMm * 2);
  const usableH = Math.max(10, spec.heightMm - marginMm * 2 - headerReserveMm - footerReserveMm);

  const isTwoUp = params.settings.pagesPerSheet === 2;
  const gapMm = 6;

  params.sheetPages.slice(0, isTwoUp ? 2 : 1).forEach((page, slotIdx) => {
    const img = params.imageMap[page.id];
    if (!img) return;

    const isRot90 = page.rotationDeg === 90 || page.rotationDeg === 270;
    const effSrcW = isRot90 ? img.naturalHeight : img.naturalWidth;
    const effSrcH = isRot90 ? img.naturalWidth : img.naturalHeight;

    let slotBoxMm: { x: number; y: number; w: number; h: number };
    if (isTwoUp) {
      if (spec.widthMm >= spec.heightMm) {
        // Landscape 2-Up: left & right
        const cellW = (usableW - gapMm) / 2;
        slotBoxMm = { x: usableX + slotIdx * (cellW + gapMm), y: usableY, w: cellW, h: usableH };
      } else {
        // Portrait 2-Up: top & bottom
        const cellH = (usableH - gapMm) / 2;
        slotBoxMm = { x: usableX, y: usableY + slotIdx * (cellH + gapMm), w: usableW, h: cellH };
      }
    } else {
      slotBoxMm = { x: usableX, y: usableY, w: usableW, h: usableH };
    }

    const placement = computeDocumentPagePlacement({
      paper: params.settings.paper,
      orientation: params.settings.orientation,
      customWidthMm: params.settings.customWidthMm,
      customHeightMm: params.settings.customHeightMm,
      scaleMode: params.settings.scaleMode,
      customScalePercent: params.settings.customScalePercent,
      margin: params.settings.margin,
      sourceWidthPx: effSrcW,
      sourceHeightPx: effSrcH,
      nativeWidthMm: isRot90 ? page.nativeHeightMm : page.nativeWidthMm,
      nativeHeightMm: isRot90 ? page.nativeWidthMm : page.nativeHeightMm,
      calibrationScale: params.calibrationScale,
      slotBoxMm,
    });

    const destX = mmToPx(placement.destXMm, dpi);
    const destY = mmToPx(placement.destYMm, dpi);
    const destW = mmToPx(placement.destWidthMm, dpi);
    const destH = mmToPx(placement.destHeightMm, dpi);

    // Pre-render the page into a temp canvas to apply color correction & background whitening cleanly
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(10, destW);
    tmp.height = Math.max(10, destH);
    const tctx = tmp.getContext('2d', { willReadFrequently: true })!;
    tctx.fillStyle = '#FFFFFF';
    tctx.fillRect(0, 0, tmp.width, tmp.height);

    tctx.save();
    tctx.translate(tmp.width / 2, tmp.height / 2);
    if (page.flipHorizontal) tctx.scale(-1, 1);
    tctx.rotate((page.rotationDeg * Math.PI) / 180);
    if (isRot90) {
      tctx.drawImage(img, -tmp.height / 2, -tmp.width / 2, tmp.height, tmp.width);
    } else {
      tctx.drawImage(img, -tmp.width / 2, -tmp.height / 2, tmp.width, tmp.height);
    }
    tctx.restore();

    const pData = tctx.getImageData(0, 0, tmp.width, tmp.height);
    applyColorCorrectionBuffer({
      data: pData.data,
      width: tmp.width,
      height: tmp.height,
      correction: params.settings.color,
      forceGrayscale: params.settings.grayscale,
    });
    tctx.putImageData(pData, 0, 0);

    // Clip to slot box and composite
    ctx.save();
    ctx.beginPath();
    ctx.rect(mmToPx(slotBoxMm.x, dpi), mmToPx(slotBoxMm.y, dpi), mmToPx(slotBoxMm.w, dpi), mmToPx(slotBoxMm.h, dpi));
    ctx.clip();
    ctx.drawImage(tmp, destX, destY, destW, destH);
    ctx.restore();
  });

  // Optional Header Text
  const headerTxt = params.settings.headerText.trim();
  if (headerTxt) {
    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.font = `600 ${Math.round(dpi * 0.11)}px "Plus Jakarta Sans", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(headerTxt, sheetW / 2, mmToPx(marginMm + 3.5, dpi), sheetW - mmToPx(20, dpi));
    ctx.restore();
  }

  // Optional Bottom Page Number
  if (params.settings.showPageNumbers) {
    ctx.save();
    ctx.fillStyle = '#475569';
    ctx.font = `600 ${Math.round(dpi * 0.105)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `Page ${params.sheetIndex + 1} / ${params.totalSheets}`,
      sheetW / 2,
      sheetH - mmToPx(marginMm + 3.5, dpi)
    );
    ctx.restore();
  }

  return {
    canvas,
    widthMm: spec.widthMm,
    heightMm: spec.heightMm,
  };
}

/**
 * Renders the A4 Printer Calibration Sheet.
 */
export function renderCalibrationSheetCanvas(params: {
  calibrationScale: number;
  dpi?: number;
}): { canvas: HTMLCanvasElement; widthMm: number; heightMm: number } {
  const dpi = params.dpi ?? PRINT_DPI;
  const paper = PAPER_SIZES_MM.a4;
  const sheetW = mmToPx(paper.widthMm, dpi);
  const sheetH = mmToPx(paper.heightMm, dpi);
  const s = params.calibrationScale;

  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const px = (mm: number) => mmToPx(mm, dpi);
  const scaledPx = (mm: number) => mmToPx(mm * s, dpi);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = Math.max(1, Math.round(dpi / 200));
  ctx.strokeRect(px(10), px(10), sheetW - px(20), sheetH - px(20));

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 ${Math.round(dpi * 0.22)}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.fillText('OneClick Print — 100 mm Printer Calibration Sheet', px(20), px(24));

  ctx.fillStyle = '#475569';
  ctx.font = `500 ${Math.round(dpi * 0.11)}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.fillText(
    `Paper: A4 (210 × 297 mm) · Print at 100% / Actual Size (Margins: None) · Scale Factor: ${(s * 100).toFixed(2)}%`,
    px(20),
    px(31)
  );

  const hOriginX = px(20);
  const hOriginY = px(52);
  const hLenPx = scaledPx(100);

  ctx.strokeStyle = '#0F172A';
  ctx.fillStyle = '#0F172A';
  ctx.lineWidth = Math.max(2, Math.round(dpi / 150));
  ctx.beginPath();
  ctx.moveTo(hOriginX, hOriginY);
  ctx.lineTo(hOriginX + hLenPx, hOriginY);
  ctx.stroke();

  ctx.font = `600 ${Math.round(dpi * 0.095)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';

  for (let mm = 0; mm <= 100; mm++) {
    const x = hOriginX + scaledPx(mm);
    const isMajor = mm % 10 === 0;
    const isMed = mm % 5 === 0;
    const tickH = isMajor ? px(6) : isMed ? px(4) : px(2.2);
    ctx.lineWidth = isMajor ? Math.max(2, Math.round(dpi / 160)) : Math.max(1, Math.round(dpi / 260));
    ctx.beginPath();
    ctx.moveTo(x, hOriginY);
    ctx.lineTo(x, hOriginY - tickH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillText(`${mm}`, x, hOriginY - px(8));
    }
  }

  ctx.textAlign = 'left';
  ctx.font = `700 ${Math.round(dpi * 0.11)}px "JetBrains Mono", monospace`;
  ctx.fillText('← EXACT 100.0 mm HORIZONTAL TEST RULER →', hOriginX, hOriginY + px(7));

  const vOriginX = px(25);
  const vOriginY = px(82);
  const vLenPx = scaledPx(100);

  ctx.lineWidth = Math.max(2, Math.round(dpi / 150));
  ctx.beginPath();
  ctx.moveTo(vOriginX, vOriginY);
  ctx.lineTo(vOriginX, vOriginY + vLenPx);
  ctx.stroke();

  ctx.font = `600 ${Math.round(dpi * 0.09)}px "JetBrains Mono", monospace`;
  ctx.textBaseline = 'middle';
  for (let mm = 0; mm <= 100; mm++) {
    const y = vOriginY + scaledPx(mm);
    const isMajor = mm % 10 === 0;
    const isMed = mm % 5 === 0;
    const tickW = isMajor ? px(6) : isMed ? px(4) : px(2.2);
    ctx.lineWidth = isMajor ? Math.max(2, Math.round(dpi / 160)) : Math.max(1, Math.round(dpi / 260));
    ctx.beginPath();
    ctx.moveTo(vOriginX, y);
    ctx.lineTo(vOriginX + tickW, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillText(`${mm} mm`, vOriginX + px(8), y);
    }
  }

  const ppX = px(68);
  const ppY = px(82);
  const ppW = scaledPx(35);
  const ppH = scaledPx(45);

  ctx.strokeStyle = '#1D4ED8';
  ctx.lineWidth = Math.max(2, Math.round(dpi / 140));
  ctx.strokeRect(ppX, ppY, ppW, ppH);
  ctx.fillStyle = '#EFF6FF';
  ctx.fillRect(ppX + 2, ppY + 2, ppW - 4, ppH - 4);
  ctx.fillStyle = '#1E3A8A';
  ctx.textAlign = 'center';
  ctx.font = `700 ${Math.round(dpi * 0.11)}px "JetBrains Mono", monospace`;
  ctx.fillText('35 × 45 mm', ppX + ppW / 2, ppY + ppH / 2 - px(3));
  ctx.font = `500 ${Math.round(dpi * 0.085)}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.fillText('Passport Box', ppX + ppW / 2, ppY + ppH / 2 + px(4));

  const idX = px(68);
  const idY = px(140);
  const idW = scaledPx(85.6);
  const idH = scaledPx(54);

  ctx.strokeStyle = '#0F766E';
  ctx.lineWidth = Math.max(2, Math.round(dpi / 140));
  ctx.strokeRect(idX, idY, idW, idH);
  ctx.fillStyle = '#F0FDFA';
  ctx.fillRect(idX + 2, idY + 2, idW - 4, idH - 4);
  ctx.fillStyle = '#115E59';
  ctx.font = `700 ${Math.round(dpi * 0.12)}px "JetBrains Mono", monospace`;
  ctx.fillText('85.6 × 54.0 mm', idX + idW / 2, idY + idH / 2 - px(3));
  ctx.font = `500 ${Math.round(dpi * 0.09)}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.fillText('Aadhaar / PAN / Voter ID Card (CR80)', idX + idW / 2, idY + idH / 2 + px(5));

  return {
    canvas,
    widthMm: paper.widthMm,
    heightMm: paper.heightMm,
  };
}
