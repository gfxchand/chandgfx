import { ColorCorrectionSettings } from '../types/print';

export const DEFAULT_COLOR_CORRECTION: ColorCorrectionSettings = {
  autoEnhance: true,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  sharpness: 0,
  whitenBg: 0,
};

export type ColorPresetId = 'natural' | 'studio' | 'warm' | 'crisp-doc' | 'bw-scan';

export const COLOR_PRESETS: Record<ColorPresetId, Partial<ColorCorrectionSettings>> = {
  natural: {
    autoEnhance: false,
    brightness: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
    sharpness: 0,
    whitenBg: 0,
  },
  studio: {
    autoEnhance: true,
    brightness: 6,
    contrast: 10,
    saturation: 8,
    warmth: 4,
    sharpness: 25,
    whitenBg: 0,
  },
  warm: {
    autoEnhance: true,
    brightness: 5,
    contrast: 6,
    saturation: 10,
    warmth: 16,
    sharpness: 15,
    whitenBg: 0,
  },
  'crisp-doc': {
    autoEnhance: false,
    brightness: 8,
    contrast: 22,
    saturation: 0,
    warmth: 0,
    sharpness: 35,
    whitenBg: 65,
  },
  'bw-scan': {
    autoEnhance: false,
    brightness: 10,
    contrast: 30,
    saturation: -100,
    warmth: 0,
    sharpness: 40,
    whitenBg: 75,
  },
};

export function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Pure pixel-level color correction engine supporting:
 * - Auto-exposure & contrast balancing
 * - Brightness, Contrast, Saturation, Warmth (color temperature)
 * - Document/Card Background Whitening (lifts light shadowed paper cleanly to pure white)
 * - Optional Grayscale override
 * - Optional Unsharp Mask Sharpness
 */
export function applyColorCorrectionBuffer(params: {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  correction: ColorCorrectionSettings;
  forceGrayscale?: boolean;
  /** Optional foreground matte (0 = background, 1 = foreground) to blend solid bgColor */
  foregroundMask?: Float32Array | null;
  bgRgb?: [number, number, number] | null;
  /** If true and foregroundMask is present, sets alpha=0 on removed background instead of solid fill */
  transparentBg?: boolean;
}): void {
  const { data, width, height, correction, forceGrayscale, foregroundMask, bgRgb, transparentBg } =
    params;
  const pixelCount = width * height;
  if (pixelCount <= 0 || data.length < pixelCount * 4) return;

  // 1. Optional gentle auto-enhance luminance estimate from central subject region
  let autoBright = 0;
  let autoContrast = 1;
  let autoWarmR = 0;
  let autoWarmB = 0;

  if (correction.autoEnhance) {
    let lumSum = 0;
    let cnt = 0;
    const yStart = Math.floor(height * 0.18);
    const yEnd = Math.floor(height * 0.78);
    const xStart = Math.floor(width * 0.22);
    const xEnd = Math.floor(width * 0.78);
    const step = Math.max(1, Math.floor(Math.min(width, height) / 60));

    for (let y = yStart; y < yEnd; y += step) {
      for (let x = xStart; x < xEnd; x += step) {
        const i = (y * width + x) * 4;
        lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        cnt++;
      }
    }
    const avgLum = lumSum / Math.max(1, cnt);
    if (avgLum < 138) {
      autoBright = Math.min(22, (138 - avgLum) * 0.36);
    } else if (avgLum > 195) {
      autoBright = -Math.min(14, (avgLum - 195) * 0.28);
    }
    autoContrast = 1.06;
    autoWarmR = 3.5;
    autoWarmB = -2.5;
  }

  const brightOffset = correction.brightness * 1.45 + autoBright;
  const contrastFactor = Math.max(0.4, 1 + correction.contrast / 85) * autoContrast;
  const satFactor = forceGrayscale ? 0 : Math.max(0, 1 + correction.saturation / 100);
  const warmR = correction.warmth * 0.65 + autoWarmR;
  const warmG = correction.warmth * 0.18;
  const warmB = -correction.warmth * 0.55 + autoWarmB;
  const whitenStrength = Math.max(0, Math.min(100, correction.whitenBg || 0)) / 100;

  const hasMask = Boolean(foregroundMask && foregroundMask.length === pixelCount);

  for (let idx = 0; idx < pixelCount; idx++) {
    const p = idx * 4;
    let r = data[p];
    let g = data[p + 1];
    let b = data[p + 2];

    // Contrast + Brightness + Warmth
    r = (r - 128) * contrastFactor + 128 + brightOffset + warmR;
    g = (g - 128) * contrastFactor + 128 + brightOffset + warmG;
    b = (b - 128) * contrastFactor + 128 + brightOffset + warmB;

    // Saturation (or grayscale)
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (satFactor !== 1) {
      r = lum + (r - lum) * satFactor;
      g = lum + (g - lum) * satFactor;
      b = lum + (b - lum) * satFactor;
    }

    // Paper / Card Background Whitening (removes shadowed grey/yellowish cast on scanned pages/cards)
    if (whitenStrength > 0) {
      const curLum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxCh = Math.max(r, g, b);
      const minCh = Math.min(r, g, b);
      const chroma = maxCh - minCh;
      // Threshold drops from 215 down to 135 as whitenStrength rises from 0 to 1
      const thresh = 215 - whitenStrength * 80;
      if (curLum > thresh && chroma < 52) {
        const lift = Math.min(
          1,
          ((curLum - thresh) / Math.max(15, 255 - thresh)) * (2.0 + whitenStrength * 2.2)
        );
        r = r + (255 - r) * lift;
        g = g + (255 - g) * lift;
        b = b + (255 - b) * lift;
      }
    }

    let alpha = 255;
    if (hasMask && foregroundMask) {
      const fg = foregroundMask[idx];
      if (transparentBg) {
        alpha = clampByte(fg * 255);
      } else if (bgRgb) {
        r = r * fg + bgRgb[0] * (1 - fg);
        g = g * fg + bgRgb[1] * (1 - fg);
        b = b * fg + bgRgb[2] * (1 - fg);
      }
    }

    data[p] = clampByte(r);
    data[p + 1] = clampByte(g);
    data[p + 2] = clampByte(b);
    data[p + 3] = alpha;
  }

  // 2. Optional Unsharp Mask Sharpness (fast 3x3 cross kernel)
  const sharpAmount = Math.max(0, Math.min(100, correction.sharpness || 0)) / 100;
  if (sharpAmount > 0.02 && width >= 3 && height >= 3) {
    const srcCopy = new Uint8ClampedArray(data);
    const k = sharpAmount * 0.95;

    for (let y = 1; y < height - 1; y++) {
      const rowOff = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = (rowOff + x) * 4;
        const up = idx - width * 4;
        const dn = idx + width * 4;
        const lt = idx - 4;
        const rt = idx + 4;

        for (let ch = 0; ch < 3; ch++) {
          const center = srcCopy[idx + ch];
          const avg = (srcCopy[up + ch] + srcCopy[dn + ch] + srcCopy[lt + ch] + srcCopy[rt + ch]) * 0.25;
          data[idx + ch] = clampByte(center + (center - avg) * k);
        }
      }
    }
  }
}
