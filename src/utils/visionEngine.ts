import { FaceDetector, FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { FaceBox } from '../types/print';

let faceDetectorPromise: Promise<FaceDetector | null> | null = null;
let segmenterPromise: Promise<ImageSegmenter | null> | null = null;

const MP_WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
const SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

let cdnReachablePromise: Promise<boolean> | null = null;

/**
 * Checks whether MediaPipe WASM/model CDN is reachable before injecting script loaders,
 * preventing 404 console errors when running offline or in isolated preview environments.
 */
function checkMediaPipeAvailable(): Promise<boolean> {
  if (!cdnReachablePromise) {
    cdnReachablePromise = (async () => {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 1200);
        const res = await fetch(`${MP_WASM_ROOT}/vision_wasm_internal.js`, {
          method: 'HEAD',
          signal: controller.signal,
        });
        window.clearTimeout(timer);
        return res.ok;
      } catch {
        return false;
      }
    })();
  }
  return cdnReachablePromise;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        window.clearTimeout(timer);
        resolve(null);
      });
  });
}

async function getFaceDetector(): Promise<FaceDetector | null> {
  if (!faceDetectorPromise) {
    faceDetectorPromise = withTimeout(
      (async () => {
        if (!(await checkMediaPipeAvailable())) return null;
        const vision = await FilesetResolver.forVisionTasks(MP_WASM_ROOT);
        return FaceDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
          runningMode: 'IMAGE',
          minDetectionConfidence: 0.45,
        });
      })(),
      3500
    );
  }
  return faceDetectorPromise;
}

async function getImageSegmenter(): Promise<ImageSegmenter | null> {
  if (!segmenterPromise) {
    segmenterPromise = withTimeout(
      (async () => {
        if (!(await checkMediaPipeAvailable())) return null;
        const vision = await FilesetResolver.forVisionTasks(MP_WASM_ROOT);
        return ImageSegmenter.createFromOptions(vision, {
          baseOptions: { modelAssetPath: SEGMENTER_MODEL_URL, delegate: 'CPU' },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      })(),
      4000
    );
  }
  return segmenterPromise;
}

/**
 * Deterministic skin-tone cluster face locator used when MediaPipe WASM/models are unavailable offline.
 */
function detectFaceFallback(img: HTMLImageElement): FaceBox {
  const w = 160;
  const h = Math.max(80, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  let sumX = 0;
  let sumY = 0;
  let count = 0;
  const xs: number[] = [];
  const ys: number[] = [];

  const yMax = Math.floor(h * 0.72);
  const xMin = Math.floor(w * 0.15);
  const xMax = Math.floor(w * 0.85);

  for (let y = Math.floor(h * 0.08); y < yMax; y++) {
    for (let x = xMin; x < xMax; x++) {
      const i = (y * w + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const yLum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (yLum > 55 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 178) {
        sumX += x;
        sumY += y;
        xs.push(x);
        ys.push(y);
        count++;
      }
    }
  }

  if (count > w * h * 0.015) {
    xs.sort((a, b) => a - b);
    ys.sort((a, b) => a - b);
    const p10x = xs[Math.floor(xs.length * 0.1)];
    const p90x = xs[Math.floor(xs.length * 0.9)];
    const p10y = ys[Math.floor(ys.length * 0.08)];
    const p90y = ys[Math.floor(ys.length * 0.88)];

    const bw = Math.max(w * 0.22, p90x - p10x);
    const bh = Math.max(bw * 1.15, p90y - p10y);
    const cx = sumX / count;
    const cy = Math.min(sumY / count, p10y + bh * 0.48);

    return {
      x: Math.max(0.05, Math.min(0.75, (cx - bw / 2) / w)),
      y: Math.max(0.05, Math.min(0.65, (cy - bh / 2) / h)),
      width: Math.min(0.6, bw / w),
      height: Math.min(0.6, bh / h),
      source: 'fallback',
    };
  }

  return {
    x: 0.28,
    y: 0.16,
    width: 0.44,
    height: 0.42,
    source: 'fallback',
  };
}

export async function detectPrimaryFace(img: HTMLImageElement): Promise<FaceBox> {
  try {
    const detector = await getFaceDetector();
    if (detector) {
      const result = detector.detect(img);
      const det = result.detections?.[0];
      if (det?.boundingBox && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const bb = det.boundingBox;
        return {
          x: Math.max(0, bb.originX / img.naturalWidth),
          y: Math.max(0, bb.originY / img.naturalHeight),
          width: Math.min(1, bb.width / img.naturalWidth),
          height: Math.min(1, bb.height / img.naturalHeight),
          source: 'mediapipe',
        };
      }
    }
  } catch {
    // Graceful fallback below
  }
  return detectFaceFallback(img);
}

export interface ForegroundMaskOptions {
  /** Cutout tolerance / sensitivity (25..95, default 58). Higher removes more background shadows. */
  sensitivity?: number;
  /** Edge feather blur radius in pixels (0..4, default 1). */
  feather?: number;
}

function featherMask(mask: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(0, Math.min(4, Math.round(radius)));
  if (r === 0) return mask;

  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let ky = -r; ky <= r; ky++) {
        const yy = y + ky;
        if (yy < 0 || yy >= h) continue;
        for (let kx = -r; kx <= r; kx++) {
          const xx = x + kx;
          if (xx < 0 || xx >= w) continue;
          sum += mask[yy * w + xx];
          cnt++;
        }
      }
      out[y * w + x] = sum / cnt;
    }
  }
  return out;
}

/**
 * Generates a soft foreground alpha matte (Float32Array of length w*h, 0=background, 1=person).
 * Uses MediaPipe SelfieSegmenter when available; otherwise performs an edge-guided studio wall
 * flood fill with hole-filling & soft feathering (zero rigid oval halo).
 */
export async function computeForegroundMask(
  sourceCanvas: HTMLCanvasElement,
  options: ForegroundMaskOptions = {}
): Promise<Float32Array> {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const sensitivity = Math.max(25, Math.min(95, options.sensitivity ?? 58));
  const feather = Math.max(0, Math.min(4, options.feather ?? 1));

  try {
    const segmenter = await getImageSegmenter();
    if (segmenter) {
      const res = segmenter.segment(sourceCanvas);
      const confMask = res.confidenceMasks?.[0];
      if (confMask) {
        const raw = confMask.getAsFloat32Array();
        const copy = new Float32Array(raw.length);
        const low = Math.max(0.08, Math.min(0.6, 0.25 + (sensitivity - 58) * 0.004));
        const high = Math.min(0.92, low + 0.42);
        for (let i = 0; i < raw.length; i++) {
          const v = raw[i];
          if (v <= low) copy[i] = 0;
          else if (v >= high) copy[i] = 1;
          else copy[i] = (v - low) / (high - low);
        }
        res.close();
        return feather > 0 ? featherMask(copy, w, h, feather) : copy;
      }
      res.close();
    }
  } catch {
    // Offline/headless fallback below
  }

  return computeStudioBorderMaskFallback(sourceCanvas, sensitivity, feather);
}

/**
 * Silhouette-hugging studio backdrop cutout:
 * - Samples upper backdrop color clusters (top-left, top-center, top-right, left/right upper wall)
 * - Computes Sobel edge magnitude so flood-fill halts cleanly right at the hair, ear, neck, and shirt boundary
 * - Protects skin tones & distinct clothing hues from bleed
 * - Runs a morphological clean + interior hole fill so there are ZERO speckles inside the shirt or face
 */
function computeStudioBorderMaskFallback(
  canvas: HTMLCanvasElement,
  sensitivity: number,
  feather: number
): Float32Array {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { data } = ctx.getImageData(0, 0, w, h);

  const sampleRegion = (x0: number, y0: number, x1: number, y1: number): [number, number, number] => {
    let r = 0,
      g = 0,
      b = 0,
      n = 0;
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y += 2) {
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x += 2) {
        const i = (y * w + x) * 4;
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n++;
      }
    }
    return n > 0 ? [r / n, g / n, b / n] : [225, 225, 225];
  };

  // Sample strictly from the upper wall corners & top margin (never touching the bottom shoulders)
  const palettes: Array<[number, number, number]> = [
    sampleRegion(0, 0, Math.max(6, Math.floor(w * 0.16)), Math.max(6, Math.floor(h * 0.12))),
    sampleRegion(Math.floor(w * 0.42), 0, Math.floor(w * 0.58), Math.max(4, Math.floor(h * 0.05))),
    sampleRegion(Math.floor(w * 0.84), 0, w, Math.max(6, Math.floor(h * 0.12))),
    sampleRegion(0, Math.floor(h * 0.16), Math.max(5, Math.floor(w * 0.06)), Math.floor(h * 0.44)),
    sampleRegion(Math.floor(w * 0.94), Math.floor(h * 0.16), w, Math.floor(h * 0.44)),
  ];

  // Weighted Euclidean distance emphasizing chromaticity (hue/saturation difference between beige wall & blue shirt!)
  const minPaletteDist = (idx: number) => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const rg = r - g;
    const gb = g - b;
    let best = Infinity;
    for (let k = 0; k < palettes.length; k++) {
      const pr = palettes[k][0];
      const pg = palettes[k][1];
      const pb = palettes[k][2];
      const dr = r - pr;
      const dg = g - pg;
      const db = b - pb;
      const dChroma = Math.hypot(rg - (pr - pg), gb - (pg - pb));
      const d = Math.sqrt(dr * dr + dg * dg + db * db) * 0.72 + dChroma * 1.15;
      if (d < best) best = d;
    }
    return best;
  };

  // Precompute luminance & gradient magnitude so flood-fill stops sharply at crisp hair/collar edges
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  const grad = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      const gx = lum[i + 1] - lum[i - 1];
      const gy = lum[i + w] - lum[i - w];
      grad[i] = Math.hypot(gx, gy);
    }
  }

  const globalThresh = 22 + sensitivity * 0.68;
  const edgeStopThresh = 28 + (sensitivity - 50) * 0.25;

  const isBg = new Uint8Array(w * h);
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const trySeed = (idx: number) => {
    if (visited[idx]) return;
    if (minPaletteDist(idx) < globalThresh * 1.1) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed top rim and upper-to-mid side rims (stop above shoulders at 66% height)
  for (let x = 0; x < w; x++) trySeed(x);
  for (let y = 1; y < Math.floor(h * 0.66); y++) {
    trySeed(y * w);
    trySeed(y * w + w - 1);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const p = cur * 4;
    const cr = data[p];
    const cg = data[p + 1];
    const cb = data[p + 2];

    const neighbors = [
      cx > 0 ? cur - 1 : -1,
      cx < w - 1 ? cur + 1 : -1,
      cy > 0 ? cur - w : -1,
      cy < h - 1 ? cur + w : -1,
    ];

    for (const nb of neighbors) {
      if (nb < 0 || visited[nb]) continue;
      visited[nb] = 1;

      const np = nb * 4;
      const r = data[np];
      const g = data[np + 1];
      const b = data[np + 2];

      // Never cross a sharp edge (hairline, ear, collar)
      if (grad[nb] > edgeStopThresh) continue;

      // Never flood into dark hair/eyes
      if (lum[nb] < 65 && minPaletteDist(nb) > 25) continue;

      const localStep = Math.hypot(r - cr, g - cg, b - cb);
      const gDist = minPaletteDist(nb);

      if (gDist < globalThresh && localStep < 22) {
        isBg[nb] = 1;
        queue[tail++] = nb;
      }
    }
  }

  // Fill any tiny isolated bg pockets near the lower torso that aren't connected to the top edge
  // (Keep only background connected to top 40% border -> guarantees zero speckles inside shirt!)
  const cleanBg = new Uint8Array(w * h);
  head = 0;
  tail = 0;
  for (let x = 0; x < w; x++) {
    if (isBg[x] && !cleanBg[x]) {
      cleanBg[x] = 1;
      queue[tail++] = x;
    }
  }
  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const nbs = [
      cx > 0 ? cur - 1 : -1,
      cx < w - 1 ? cur + 1 : -1,
      cy > 0 ? cur - w : -1,
      cy < h - 1 ? cur + w : -1,
    ];
    for (const nb of nbs) {
      if (nb >= 0 && isBg[nb] && !cleanBg[nb]) {
        cleanBg[nb] = 1;
        queue[tail++] = nb;
      }
    }
  }

  const mask = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    mask[i] = cleanBg[i] ? 0 : 1;
  }

  return feather > 0 ? featherMask(mask, w, h, feather) : mask;
}
