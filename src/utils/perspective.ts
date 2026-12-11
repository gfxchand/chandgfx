import { Point2D, QuadCorners } from '../types/print';

export const DEFAULT_FULL_CORNERS: QuadCorners = [
  { x: 0.02, y: 0.02 },
  { x: 0.98, y: 0.02 },
  { x: 0.98, y: 0.98 },
  { x: 0.02, y: 0.98 },
];

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 * Used to compute the exact 3x3 projective homography matrix H mapping destination -> source.
 */
function solveLinearSystem8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-10) return null;

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes 3x3 homography matrix (flattened 9 numbers) mapping 4 points `from` -> 4 points `to`.
 */
export function computeHomography(
  from: [Point2D, Point2D, Point2D, Point2D],
  to: [Point2D, Point2D, Point2D, Point2D]
): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const x = from[i].x;
    const y = from[i].y;
    const u = to[i].x;
    const v = to[i].y;

    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);

    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const h = solveLinearSystem8(A, b);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyHomography(H: number[], x: number, y: number): Point2D {
  const denom = H[6] * x + H[7] * y + H[8];
  if (Math.abs(denom) < 1e-9) return { x: 0, y: 0 };
  return {
    x: (H[0] * x + H[1] * y + H[2]) / denom,
    y: (H[3] * x + H[4] * y + H[5]) / denom,
  };
}

/**
 * Orders 4 arbitrary corner points into [Top-Left, Top-Right, Bottom-Right, Bottom-Left].
 */
export function orderQuadCorners(pts: Point2D[]): QuadCorners {
  if (pts.length !== 4) return DEFAULT_FULL_CORNERS;
  const bySum = [...pts].sort((a, b) => a.x + a.y - (b.x + b.y));
  const tl = bySum[0];
  const br = bySum[3];
  const remaining = [bySum[1], bySum[2]].sort((a, b) => a.y - a.x - (b.y - b.x));
  const tr = remaining[0];
  const bl = remaining[1];
  return [tl, tr, br, bl];
}

/**
 * Checks whether a quad is well-formed (positive area and corners separated).
 */
export function isValidQuad(quad: QuadCorners): boolean {
  const area =
    0.5 *
    Math.abs(
      quad[0].x * quad[1].y -
        quad[1].x * quad[0].y +
        quad[1].x * quad[2].y -
        quad[2].x * quad[1].y +
        quad[2].x * quad[3].y -
        quad[3].x * quad[2].y +
        quad[3].x * quad[0].y -
        quad[0].x * quad[3].y
    );
  return area > 0.04;
}

/**
 * Warps a source HTMLImageElement or HTMLCanvasElement using 4 normalized source corners
 * into an output canvas of exact pixel dimensions (destW x destH) with bilinear interpolation.
 */
export function warpPerspectiveToCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  corners: QuadCorners,
  destW: number,
  destH: number
): HTMLCanvasElement {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(source, 0, 0, srcW, srcH);
  const srcData = sctx.getImageData(0, 0, srcW, srcH).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = destW;
  outCanvas.height = destH;
  const octx = outCanvas.getContext('2d')!;
  const outImg = octx.createImageData(destW, destH);
  const outData = outImg.data;

  const dstQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: destW - 1, y: 0 },
    { x: destW - 1, y: destH - 1 },
    { x: 0, y: destH - 1 },
  ];

  const srcQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: corners[0].x * (srcW - 1), y: corners[0].y * (srcH - 1) },
    { x: corners[1].x * (srcW - 1), y: corners[1].y * (srcH - 1) },
    { x: corners[2].x * (srcW - 1), y: corners[2].y * (srcH - 1) },
    { x: corners[3].x * (srcW - 1), y: corners[3].y * (srcH - 1) },
  ];

  // Inverse mapping: destination pixel -> source pixel
  const H = computeHomography(dstQuad, srcQuad);
  if (!H) {
    octx.drawImage(source, 0, 0, destW, destH);
    return outCanvas;
  }

  const h0 = H[0],
    h1 = H[1],
    h2 = H[2],
    h3 = H[3],
    h4 = H[4],
    h5 = H[5],
    h6 = H[6],
    h7 = H[7],
    h8 = H[8];

  for (let y = 0; y < destH; y++) {
    const yRowOff = y * destW;
    const hy1 = h1 * y + h2;
    const hy4 = h4 * y + h5;
    const hy7 = h7 * y + h8;

    for (let x = 0; x < destW; x++) {
      const denom = h6 * x + hy7;
      const sx = (h0 * x + hy1) / denom;
      const sy = (h3 * x + hy4) / denom;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const dstIdx = (yRowOff + x) * 4;

      if (x0 >= 0 && x0 < srcW - 1 && y0 >= 0 && y0 < srcH - 1) {
        const fx = sx - x0;
        const fy = sy - y0;
        const fx1 = 1 - fx;
        const fy1 = 1 - fy;

        const w00 = fx1 * fy1;
        const w10 = fx * fy1;
        const w01 = fx1 * fy;
        const w11 = fx * fy;

        const i00 = (y0 * srcW + x0) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + srcW * 4;
        const i11 = i01 + 4;

        outData[dstIdx] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
        outData[dstIdx + 1] =
          srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
        outData[dstIdx + 2] =
          srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
        outData[dstIdx + 3] = 255;
      } else {
        const cx = Math.max(0, Math.min(srcW - 1, Math.round(sx)));
        const cy = Math.max(0, Math.min(srcH - 1, Math.round(sy)));
        const i = (cy * srcW + cx) * 4;
        outData[dstIdx] = srcData[i];
        outData[dstIdx + 1] = srcData[i + 1];
        outData[dstIdx + 2] = srcData[i + 2];
        outData[dstIdx + 3] = 255;
      }
    }
  }

  octx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Automatic document/ID-card quadrilateral detector.
 * Downscales the image, computes background vs foreground contrast (sampling outer border)
 * plus Sobel edge gradients, finds the dominant central bright/card blob or high-gradient contour,
 * and extracts the 4 extreme corners of its convex boundary.
 */
export function detectCardQuadFromImage(source: HTMLImageElement | HTMLCanvasElement): QuadCorners {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!srcW || !srcH) return DEFAULT_FULL_CORNERS;

  const targetW = 240;
  const targetH = Math.max(60, Math.round((srcH / srcW) * targetW));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, targetW, targetH);
  const { data } = ctx.getImageData(0, 0, targetW, targetH);

  // Sample background color along the outer frame (2px rim)
  let bgR = 0,
    bgG = 0,
    bgB = 0,
    bgCount = 0;
  for (let x = 0; x < targetW; x++) {
    for (const y of [1, targetH - 2]) {
      const i = (y * targetW + x) * 4;
      bgR += data[i];
      bgG += data[i + 1];
      bgB += data[i + 2];
      bgCount++;
    }
  }
  for (let y = 0; y < targetH; y++) {
    for (const x of [1, targetW - 2]) {
      const i = (y * targetW + x) * 4;
      bgR += data[i];
      bgG += data[i + 1];
      bgB += data[i + 2];
      bgCount++;
    }
  }
  bgR /= bgCount;
  bgG /= bgCount;
  bgB /= bgCount;

  // Build foreground mask (cards are distinctly cooler/brighter than warm wood or dark desk mats)
  const mask = new Uint8Array(targetW * targetH);
  let fgCount = 0;
  const bgWarmth = bgR - bgB;
  const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

  for (let y = 4; y < targetH - 4; y++) {
    for (let x = 4; x < targetW - 4; x++) {
      const i = (y * targetW + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const warmth = r - b;

      // Reject warm wood grain highlights that share the desk's orange/brown tint
      const looksLikeWarmDesk = bgWarmth > 28 && warmth > 32 && lum < 235;
      if (!looksLikeWarmDesk && (dist > 62 || (lum > 180 && lum - bgLum > 42 && warmth < 24))) {
        mask[y * targetW + x] = 1;
        fgCount++;
      }
    }
  }

  const ratio = fgCount / (targetW * targetH);
  // If image is already tightly cropped (almost full frame foreground or almost empty), return gentle full inset
  if (ratio < 0.08 || ratio > 0.88) {
    return [
      { x: 0.01, y: 0.01 },
      { x: 0.99, y: 0.01 },
      { x: 0.99, y: 0.99 },
      { x: 0.01, y: 0.99 },
    ];
  }

  // Keep largest connected component near the center using BFS
  const visited = new Uint8Array(targetW * targetH);
  let bestComponent: number[] = [];
  const cx = targetW / 2;
  const cy = targetH / 2;

  for (let y = 6; y < targetH - 6; y += 2) {
    for (let x = 6; x < targetW - 6; x += 2) {
      const idx = y * targetW + x;
      if (mask[idx] === 1 && !visited[idx]) {
        const comp: number[] = [];
        const queue: number[] = [idx];
        visited[idx] = 1;
        let head = 0;
        let touchesCenter = false;

        while (head < queue.length) {
          const cur = queue[head++];
          comp.push(cur);
          const curX = cur % targetW;
          const curY = (cur - curX) / targetW;
          if (Math.abs(curX - cx) < targetW * 0.2 && Math.abs(curY - cy) < targetH * 0.2) {
            touchesCenter = true;
          }

          const neighbors = [cur - 1, cur + 1, cur - targetW, cur + targetW];
          for (const nb of neighbors) {
            if (nb >= 0 && nb < mask.length && mask[nb] === 1 && !visited[nb]) {
              visited[nb] = 1;
              queue.push(nb);
            }
          }
        }

        const score = comp.length * (touchesCenter ? 1.8 : 1);
        const bestScore = bestComponent.length * 1.2;
        if (score > bestScore && comp.length > targetW * targetH * 0.06) {
          bestComponent = comp;
        }
      }
    }
  }

  if (bestComponent.length < 100) {
    return DEFAULT_FULL_CORNERS;
  }

  // Extract the 4 extreme corners using min/max of (x+y) and (x-y), which cleanly detects rotated rectangles!
  let minSum = Infinity,
    maxSum = -Infinity,
    minDiff = Infinity,
    maxDiff = -Infinity;
  let tl: Point2D = { x: 0.1, y: 0.1 };
  let br: Point2D = { x: 0.9, y: 0.9 };
  let tr: Point2D = { x: 0.9, y: 0.1 };
  let bl: Point2D = { x: 0.1, y: 0.9 };

  for (const idx of bestComponent) {
    const x = idx % targetW;
    const y = (idx - x) / targetW;
    const sum = x + y;
    const diff = x - y;

    if (sum < minSum) {
      minSum = sum;
      tl = { x: x / targetW, y: y / targetH };
    }
    if (sum > maxSum) {
      maxSum = sum;
      br = { x: x / targetW, y: y / targetH };
    }
    if (diff > maxDiff) {
      maxDiff = diff;
      tr = { x: x / targetW, y: y / targetH };
    }
    if (diff < minDiff) {
      minDiff = diff;
      bl = { x: x / targetW, y: y / targetH };
    }
  }

  const candidate: QuadCorners = [tl, tr, br, bl];
  return isValidQuad(candidate) ? candidate : DEFAULT_FULL_CORNERS;
}
