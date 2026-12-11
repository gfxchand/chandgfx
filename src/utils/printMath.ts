import {
  DocMarginPreset,
  DocOrientation,
  DocPaperId,
  DocScaleMode,
  FaceBox,
  IdCardLayoutMode,
  IdCardPresetId,
  PassportPaperId,
  PassportSizePresetId,
} from '../types/print';

export const PRINT_DPI = 300;
export const MM_PER_INCH = 25.4;

export interface PaperDimensionsMm {
  widthMm: number;
  heightMm: number;
  label: string;
}

export const PAPER_SIZES_MM: Record<'a4' | 'legal' | 'letter' | '4x6-landscape' | '4x6-portrait', PaperDimensionsMm> = {
  a4: { widthMm: 210, heightMm: 297, label: 'A4 (210×297 mm)' },
  legal: { widthMm: 215.9, heightMm: 355.6, label: 'Legal (215.9×355.6 mm)' },
  letter: { widthMm: 215.9, heightMm: 279.4, label: 'Letter (215.9×279.4 mm)' },
  '4x6-landscape': { widthMm: 152.4, heightMm: 101.6, label: '4×6 inch (152.4×101.6 mm)' },
  '4x6-portrait': { widthMm: 101.6, heightMm: 152.4, label: '4×6 inch (101.6×152.4 mm)' },
};

export const PASSPORT_SIZE_PRESETS: Record<
  Exclude<PassportSizePresetId, 'custom'>,
  { widthMm: number; heightMm: number; label: string }
> = {
  '35x45': { widthMm: 35, heightMm: 45, label: '35×45 mm' },
  '2x2in': { widthMm: 50.8, heightMm: 50.8, label: '2×2 inch' },
  stamp: { widthMm: 20, heightMm: 25, label: '20×25 mm' },
};

export const ID_CARD_PRESETS: Record<
  IdCardPresetId,
  { widthMm: number; heightMm: number; defaultMaskAadhaar: boolean }
> = {
  aadhaar: { widthMm: 85.6, heightMm: 54, defaultMaskAadhaar: false },
  pan: { widthMm: 85.6, heightMm: 54, defaultMaskAadhaar: false },
  voter: { widthMm: 85.6, heightMm: 54, defaultMaskAadhaar: false },
  dl: { widthMm: 85.6, heightMm: 54, defaultMaskAadhaar: false },
  ayushman: { widthMm: 85.6, heightMm: 54, defaultMaskAadhaar: false },
  custom: { widthMm: 85.6, heightMm: 54, defaultMaskAadhaar: false },
};

export function mmToPx(mm: number, dpi: number = PRINT_DPI): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

export function pxToMm(px: number, dpi: number = PRINT_DPI): number {
  return (px / dpi) * MM_PER_INCH;
}

export function computeCalibrationScale(measuredMm: number): number {
  if (!Number.isFinite(measuredMm) || measuredMm <= 0) return 1;
  const raw = 100 / measuredMm;
  return Math.min(1.1, Math.max(0.9, raw));
}

export function getPassportPhotoDimensionsMm(
  preset: PassportSizePresetId,
  customWidthMm: number,
  customHeightMm: number
): { widthMm: number; heightMm: number } {
  if (preset === 'custom') {
    return {
      widthMm: Math.max(15, Math.min(100, Number(customWidthMm) || 35)),
      heightMm: Math.max(15, Math.min(120, Number(customHeightMm) || 45)),
    };
  }
  return {
    widthMm: PASSPORT_SIZE_PRESETS[preset].widthMm,
    heightMm: PASSPORT_SIZE_PRESETS[preset].heightMm,
  };
}

export interface SheetSlotMm {
  index: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface PassportSheetLayout {
  paperWidthMm: number;
  paperHeightMm: number;
  cols: number;
  rows: number;
  maxCopies: number;
  effectiveCopies: number;
  gapMm: number;
  photoWidthMm: number;
  photoHeightMm: number;
  slots: SheetSlotMm[];
}

export function computePassportGrid(params: {
  paper: PassportPaperId;
  photoWidthMm: number;
  photoHeightMm: number;
  requestedCopies: number;
  calibrationScale?: number;
}): PassportSheetLayout {
  const scale = params.calibrationScale ?? 1;
  const photoW = params.photoWidthMm * scale;
  const photoH = params.photoHeightMm * scale;
  const gapMm = 2.0;
  const minMarginMm = 2.5;

  const evaluatePaper = (paperW: number, paperH: number) => {
    const usableW = paperW - minMarginMm * 2;
    const usableH = paperH - minMarginMm * 2;
    const cols = Math.max(1, Math.floor((usableW + gapMm) / (photoW + gapMm)));
    const rows = Math.max(1, Math.floor((usableH + gapMm) / (photoH + gapMm)));
    return { paperW, paperH, cols, rows, capacity: cols * rows };
  };

  let chosen: { paperW: number; paperH: number; cols: number; rows: number; capacity: number };
  if (params.paper === '4x6') {
    const land = evaluatePaper(PAPER_SIZES_MM['4x6-landscape'].widthMm, PAPER_SIZES_MM['4x6-landscape'].heightMm);
    const port = evaluatePaper(PAPER_SIZES_MM['4x6-portrait'].widthMm, PAPER_SIZES_MM['4x6-portrait'].heightMm);
    chosen = land.capacity >= port.capacity ? land : port;
  } else {
    chosen = evaluatePaper(PAPER_SIZES_MM.a4.widthMm, PAPER_SIZES_MM.a4.heightMm);
  }

  const maxCopies = params.paper === 'a4' ? Math.min(chosen.capacity, 60) : chosen.capacity;
  const effectiveCopies = Math.max(1, Math.min(params.requestedCopies, maxCopies));

  const totalGridW = chosen.cols * photoW + (chosen.cols - 1) * gapMm;
  const totalGridH = chosen.rows * photoH + (chosen.rows - 1) * gapMm;
  const startX = (chosen.paperW - totalGridW) / 2;
  const startY = (chosen.paperH - totalGridH) / 2;

  const slots: SheetSlotMm[] = [];
  for (let i = 0; i < effectiveCopies; i++) {
    const col = i % chosen.cols;
    const row = Math.floor(i / chosen.cols);
    slots.push({
      index: i,
      xMm: startX + col * (photoW + gapMm),
      yMm: startY + row * (photoH + gapMm),
      widthMm: photoW,
      heightMm: photoH,
    });
  }

  return {
    paperWidthMm: chosen.paperW,
    paperHeightMm: chosen.paperH,
    cols: chosen.cols,
    rows: chosen.rows,
    maxCopies,
    effectiveCopies,
    gapMm,
    photoWidthMm: photoW,
    photoHeightMm: photoH,
    slots,
  };
}

export interface CropRectPx {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function computeFaceCropRect(params: {
  imageWidth: number;
  imageHeight: number;
  targetAspect: number;
  face: FaceBox | null;
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
}): CropRectPx {
  const { imageWidth, imageHeight, targetAspect, face } = params;
  const zoom = Math.max(0.75, Math.min(1.8, params.zoom ?? 1));
  const offsetX = Math.max(-0.3, Math.min(0.3, params.offsetX ?? 0));
  const offsetY = Math.max(-0.3, Math.min(0.3, params.offsetY ?? 0));

  let cropH: number;
  let cropW: number;
  let centerX: number;
  let centerY: number;

  if (face) {
    const faceH = face.height * imageHeight;
    const faceCenterX = (face.x + face.width / 2) * imageWidth;
    const faceCenterY = (face.y + face.height / 2) * imageHeight;

    cropH = faceH / 0.46 / zoom;
    cropW = cropH * targetAspect;

    if (cropW > imageWidth) {
      cropW = imageWidth;
      cropH = cropW / targetAspect;
    }
    if (cropH > imageHeight) {
      cropH = imageHeight;
      cropW = cropH * targetAspect;
    }

    centerX = faceCenterX + offsetX * cropW;
    centerY = faceCenterY + cropH * 0.08 + offsetY * cropH;
  } else {
    const imgAspect = imageWidth / imageHeight;
    if (imgAspect > targetAspect) {
      cropH = imageHeight / zoom;
      cropW = cropH * targetAspect;
    } else {
      cropW = imageWidth / zoom;
      cropH = cropW / targetAspect;
    }
    centerX = imageWidth / 2 + offsetX * cropW;
    centerY = imageHeight * 0.46 + offsetY * cropH;
  }

  let sx = centerX - cropW / 2;
  let sy = centerY - cropH / 2;

  sx = Math.max(0, Math.min(imageWidth - cropW, sx));
  sy = Math.max(0, Math.min(imageHeight - cropH, sy));

  return {
    sx: Math.round(sx),
    sy: Math.round(sy),
    sw: Math.max(1, Math.round(cropW)),
    sh: Math.max(1, Math.round(cropH)),
  };
}

export interface IdCardSlotPlacement {
  customerId: string;
  customerIndex: number;
  side: 'front' | 'back';
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface IdCardSheetLayout {
  paperWidthMm: number;
  paperHeightMm: number;
  maxCustomersPerSheet: number;
  placements: IdCardSlotPlacement[];
}

export function computeIdCardSheetLayout(params: {
  customers: Array<{
    id: string;
    cardWidthMm: number;
    cardHeightMm: number;
    hasFront: boolean;
    hasBack: boolean;
  }>;
  layout: IdCardLayoutMode;
  calibrationScale?: number;
}): IdCardSheetLayout {
  const paperW = PAPER_SIZES_MM.a4.widthMm;
  const paperH = PAPER_SIZES_MM.a4.heightMm;
  const scale = params.calibrationScale ?? 1;
  const gapX = 8;
  const gapY = 9;
  const topMargin = 14;
  const placements: IdCardSlotPlacement[] = [];

  if (params.layout === 'side-by-side') {
    const sampleH = (params.customers[0]?.cardHeightMm ?? 54) * scale;
    const maxCustomersPerSheet = Math.max(1, Math.floor((paperH - topMargin * 2 + gapY) / (sampleH + gapY)));

    let cursorY = topMargin;
    params.customers.slice(0, maxCustomersPerSheet).forEach((cust, idx) => {
      const cardW = cust.cardWidthMm * scale;
      const cardH = cust.cardHeightMm * scale;
      const rowTotalW = cardW * 2 + gapX;
      const startX = (paperW - rowTotalW) / 2;

      if (cursorY + cardH <= paperH - 6) {
        if (cust.hasFront) {
          placements.push({
            customerId: cust.id,
            customerIndex: idx,
            side: 'front',
            xMm: startX,
            yMm: cursorY,
            widthMm: cardW,
            heightMm: cardH,
          });
        }
        if (cust.hasBack) {
          placements.push({
            customerId: cust.id,
            customerIndex: idx,
            side: 'back',
            xMm: startX + cardW + gapX,
            yMm: cursorY,
            widthMm: cardW,
            heightMm: cardH,
          });
        }
        cursorY += cardH + gapY;
      }
    });

    return {
      paperWidthMm: paperW,
      paperHeightMm: paperH,
      maxCustomersPerSheet,
      placements,
    };
  }

  const sampleW = (params.customers[0]?.cardWidthMm ?? 85.6) * scale;
  const sampleH = (params.customers[0]?.cardHeightMm ?? 54) * scale;
  const pairGapY = 6;
  const pairBlockH = sampleH * 2 + pairGapY;
  const cols = sampleW * 2 + gapX <= paperW - 12 ? 2 : 1;
  const rows = Math.max(1, Math.floor((paperH - topMargin * 2 + 14) / (pairBlockH + 14)));
  const maxCustomersPerSheet = cols * rows;

  const totalBlockW = cols * sampleW + (cols - 1) * gapX;
  const startXBase = (paperW - totalBlockW) / 2;

  params.customers.slice(0, maxCustomersPerSheet).forEach((cust, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cardW = cust.cardWidthMm * scale;
    const cardH = cust.cardHeightMm * scale;
    const xMm = startXBase + col * (sampleW + gapX);
    const yTop = topMargin + row * (pairBlockH + 14);

    if (cust.hasFront) {
      placements.push({
        customerId: cust.id,
        customerIndex: idx,
        side: 'front',
        xMm,
        yMm: yTop,
        widthMm: cardW,
        heightMm: cardH,
      });
    }
    if (cust.hasBack) {
      placements.push({
        customerId: cust.id,
        customerIndex: idx,
        side: 'back',
        xMm,
        yMm: yTop + cardH + pairGapY,
        widthMm: cardW,
        heightMm: cardH,
      });
    }
  });

  return {
    paperWidthMm: paperW,
    paperHeightMm: paperH,
    maxCustomersPerSheet,
    placements,
  };
}

export function getDocMarginMm(margin: DocMarginPreset): number {
  if (margin === 'none') return 0;
  if (margin === 'narrow') return 5;
  return 10;
}

export function getDocPaperDimensionsMm(
  paper: DocPaperId,
  orientation: DocOrientation = 'portrait',
  customWidthMm: number = 210,
  customHeightMm: number = 297
): PaperDimensionsMm {
  let baseW: number;
  let baseH: number;
  let baseName: string;

  if (paper === 'custom') {
    baseW = Math.max(60, Math.min(450, Number(customWidthMm) || 210));
    baseH = Math.max(60, Math.min(600, Number(customHeightMm) || 297));
    baseName = 'Custom';
  } else {
    const spec = PAPER_SIZES_MM[paper];
    baseW = spec.widthMm;
    baseH = spec.heightMm;
    baseName = paper === 'a4' ? 'A4' : paper === 'legal' ? 'Legal' : 'Letter';
  }

  const widthMm = orientation === 'landscape' ? Math.max(baseW, baseH) : Math.min(baseW, baseH);
  const heightMm = orientation === 'landscape' ? Math.min(baseW, baseH) : Math.max(baseW, baseH);

  return {
    widthMm,
    heightMm,
    label: `${baseName} (${widthMm.toFixed(1)}×${heightMm.toFixed(1)} mm)`,
  };
}

export interface DocumentPlacementMm {
  paperWidthMm: number;
  paperHeightMm: number;
  destXMm: number;
  destYMm: number;
  destWidthMm: number;
  destHeightMm: number;
  clipMarginMm: number;
}

export function computeDocumentPagePlacement(params: {
  paper: DocPaperId;
  orientation?: DocOrientation;
  customWidthMm?: number;
  customHeightMm?: number;
  scaleMode: DocScaleMode;
  customScalePercent?: number;
  margin: DocMarginPreset;
  sourceWidthPx: number;
  sourceHeightPx: number;
  nativeWidthMm?: number;
  nativeHeightMm?: number;
  calibrationScale?: number;
  /** Optional bounding slot override for 2-Up side-by-side sheets */
  slotBoxMm?: { x: number; y: number; w: number; h: number };
}): DocumentPlacementMm {
  const spec = getDocPaperDimensionsMm(
    params.paper,
    params.orientation ?? 'portrait',
    params.customWidthMm,
    params.customHeightMm
  );
  const paperW = spec.widthMm;
  const paperH = spec.heightMm;
  const marginMm = getDocMarginMm(params.margin);

  const boxX = params.slotBoxMm ? params.slotBoxMm.x : marginMm;
  const boxY = params.slotBoxMm ? params.slotBoxMm.y : marginMm;
  const availW = Math.max(10, params.slotBoxMm ? params.slotBoxMm.w : paperW - marginMm * 2);
  const availH = Math.max(10, params.slotBoxMm ? params.slotBoxMm.h : paperH - marginMm * 2);
  const scale = params.calibrationScale ?? 1;

  const srcAspect = Math.max(0.01, params.sourceWidthPx / Math.max(1, params.sourceHeightPx));
  const availAspect = availW / availH;

  let destW = availW;
  let destH = availH;

  if (params.scaleMode === 'fit' || params.scaleMode === 'custom') {
    if (srcAspect > availAspect) {
      destW = availW;
      destH = availW / srcAspect;
    } else {
      destH = availH;
      destW = availH * srcAspect;
    }
    if (params.scaleMode === 'custom') {
      const pct = Math.max(25, Math.min(200, params.customScalePercent ?? 100)) / 100;
      destW *= pct;
      destH *= pct;
    }
  } else if (params.scaleMode === 'fill') {
    if (srcAspect > availAspect) {
      destH = availH;
      destW = availH * srcAspect;
    } else {
      destW = availW;
      destH = availW / srcAspect;
    }
  } else {
    const assumedDpi = params.sourceWidthPx >= 1200 ? PRINT_DPI : 150;
    const rawW = (params.nativeWidthMm ?? pxToMm(params.sourceWidthPx, assumedDpi)) * scale;
    const rawH = (params.nativeHeightMm ?? pxToMm(params.sourceHeightPx, assumedDpi)) * scale;
    destW = rawW;
    destH = rawH;
  }

  const destXMm = boxX + (availW - destW) / 2;
  const destYMm = boxY + (availH - destH) / 2;

  return {
    paperWidthMm: paperW,
    paperHeightMm: paperH,
    destXMm,
    destYMm,
    destWidthMm: destW,
    destHeightMm: destH,
    clipMarginMm: marginMm,
  };
}
