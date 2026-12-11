export type AppMode = 'home' | 'passport' | 'idcard' | 'document' | 'calibration';
export type Lang = 'en' | 'hi';

export interface ColorCorrectionSettings {
  autoEnhance: boolean;
  brightness: number; // -40 to +40
  contrast: number; // -40 to +45
  saturation: number; // -100 to +60
  warmth: number; // -30 to +30
  sharpness: number; // 0 to 100
  whitenBg: number; // 0 to 100 (removes grey/shadowed paper background)
}

export type PassportSizePresetId = '35x45' | '2x2in' | 'stamp' | 'custom';
export type PassportPaperId = '4x6' | 'a4';
export type PassportBgPreset = 'original' | 'white' | 'blue' | 'lightblue' | 'red' | 'transparent' | 'custom';
export type PassportBorderStyle = 'none' | 'thin-grey' | 'thin-black';

export interface PassportSettings {
  sizePreset: PassportSizePresetId;
  customWidthMm: number;
  customHeightMm: number;
  paper: PassportPaperId;
  copies: number;
  cutGuides: boolean;
  bgPreset: PassportBgPreset;
  customBgColor: string;
  bgSensitivity: number; // 25 to 95 (cutout tolerance)
  bgFeather: number; // 0 to 4 px edge softness
  color: ColorCorrectionSettings;
  showNameDate: boolean;
  zoom: number; // 0.8 to 1.6
  offsetX: number; // -0.25 to 0.25
  offsetY: number; // -0.25 to 0.25
  tiltDeg: number; // -15 to +15 fine straighten
  rotationDeg: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  borderStyle: PassportBorderStyle;
}

export type IdCardPresetId = 'aadhaar' | 'pan' | 'voter' | 'dl' | 'ayushman' | 'custom';
export type IdCardLayoutMode = 'side-by-side' | 'stacked';

export interface Point2D {
  x: number; // normalized 0..1 relative to image width
  y: number; // normalized 0..1 relative to image height
}

export type QuadCorners = [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL

export interface CardSideData {
  id: string;
  imageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  corners: QuadCorners;
  rotationDeg: 0 | 90 | 180 | 270;
}

export interface IdCustomerEntry {
  id: string;
  label: string;
  preset: IdCardPresetId;
  cardWidthMm: number;
  cardHeightMm: number;
  front: CardSideData | null;
  back: CardSideData | null;
  maskAadhaar: boolean;
  maskYPercent: number; // 0.50 to 0.92 vertical position of Aadhaar digits band
}

export interface IdCardSettings {
  preset: IdCardPresetId;
  customWidthMm: number;
  customHeightMm: number;
  layout: IdCardLayoutMode;
  grayscale: boolean;
  cutGuides: boolean;
  roundedCorners: boolean;
  cardBorder: boolean;
  maskAadhaar: boolean;
  color: ColorCorrectionSettings;
}

export type DocPaperId = 'a4' | 'legal' | 'letter' | 'custom';
export type DocOrientation = 'portrait' | 'landscape';
export type DocScaleMode = 'fit' | 'fill' | 'actual' | 'custom';
export type DocMarginPreset = 'none' | 'narrow' | 'standard';

export interface DocPageItem {
  id: string;
  sourceName: string;
  pageNumber?: number;
  totalPages?: number;
  imageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  nativeWidthMm?: number;
  nativeHeightMm?: number;
  rotationDeg: 0 | 90 | 180 | 270;
  flipHorizontal?: boolean;
}

export interface DocSettings {
  paper: DocPaperId;
  customWidthMm: number;
  customHeightMm: number;
  orientation: DocOrientation;
  scaleMode: DocScaleMode;
  customScalePercent: number; // 50 to 150
  margin: DocMarginPreset;
  grayscale: boolean;
  pagesPerSheet: 1 | 2;
  showPageNumbers: boolean;
  headerText: string;
  color: ColorCorrectionSettings;
}

export interface CalibrationSettings {
  /** Printer measured length in mm when printing a 100 mm test bar. Default 100. */
  measuredMm: number;
}

export interface PersistedAppSettings {
  lang: Lang;
  passport: PassportSettings;
  idcard: IdCardSettings;
  document: DocSettings;
  calibration: CalibrationSettings;
}

export interface FaceBox {
  x: number; // normalized 0..1
  y: number;
  width: number;
  height: number;
  source: 'mediapipe' | 'fallback';
}
