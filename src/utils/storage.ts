import { PersistedAppSettings } from '../types/print';
import { DEFAULT_COLOR_CORRECTION } from './colorCorrection';

const STORAGE_KEY = 'oneclick_print_settings_v2';

export const DEFAULT_SETTINGS: PersistedAppSettings = {
  lang: 'en',
  passport: {
    sizePreset: '35x45',
    customWidthMm: 35,
    customHeightMm: 45,
    paper: '4x6',
    copies: 8,
    cutGuides: true,
    bgPreset: 'white',
    customBgColor: '#E0F2FE',
    bgSensitivity: 58,
    bgFeather: 1,
    color: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: true },
    showNameDate: false,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    tiltDeg: 0,
    rotationDeg: 0,
    flipHorizontal: false,
    borderStyle: 'none',
  },
  idcard: {
    preset: 'aadhaar',
    customWidthMm: 85.6,
    customHeightMm: 54,
    layout: 'side-by-side',
    grayscale: false,
    cutGuides: true,
    roundedCorners: true,
    cardBorder: true,
    maskAadhaar: false,
    color: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: false },
  },
  document: {
    paper: 'a4',
    customWidthMm: 210,
    customHeightMm: 297,
    orientation: 'portrait',
    scaleMode: 'fit',
    customScalePercent: 100,
    margin: 'narrow',
    grayscale: false,
    pagesPerSheet: 1,
    showPageNumbers: false,
    headerText: '',
    color: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: false },
  },
  calibration: {
    measuredMm: 100,
  },
};

/**
 * Loads ONLY operator preferences (layout, paper, language, color defaults, calibration).
 * Customer images, names, and PDF passwords are NEVER stored in localStorage.
 */
export function loadSettings(): PersistedAppSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PersistedAppSettings>;
    return {
      lang: parsed.lang === 'hi' ? 'hi' : 'en',
      passport: {
        ...DEFAULT_SETTINGS.passport,
        ...(parsed.passport ?? {}),
        color: {
          ...DEFAULT_SETTINGS.passport.color,
          ...(parsed.passport?.color ?? {}),
        },
      },
      idcard: {
        ...DEFAULT_SETTINGS.idcard,
        ...(parsed.idcard ?? {}),
        color: {
          ...DEFAULT_SETTINGS.idcard.color,
          ...(parsed.idcard?.color ?? {}),
        },
      },
      document: {
        ...DEFAULT_SETTINGS.document,
        ...(parsed.document ?? {}),
        color: {
          ...DEFAULT_SETTINGS.document.color,
          ...(parsed.document?.color ?? {}),
        },
      },
      calibration: { ...DEFAULT_SETTINGS.calibration, ...(parsed.calibration ?? {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: PersistedAppSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}
