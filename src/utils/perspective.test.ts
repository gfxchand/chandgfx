import test from 'node:test';
import assert from 'node:assert/strict';
import { applyHomography, computeHomography, isValidQuad, orderQuadCorners } from './perspective';
import { Point2D, QuadCorners } from '../types/print';

test('computeHomography maps destination rectangle corners exactly onto tilted source quadrilateral', () => {
  const dst: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: 1000, y: 0 },
    { x: 1000, y: 630 },
    { x: 0, y: 630 },
  ];
  const src: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 180, y: 210 },
    { x: 890, y: 140 },
    { x: 960, y: 580 },
    { x: 130, y: 650 },
  ];

  const H = computeHomography(dst, src);
  assert.ok(H !== null, 'Homography matrix should be solved');

  for (let i = 0; i < 4; i++) {
    const mapped = applyHomography(H!, dst[i].x, dst[i].y);
    assert.ok(Math.abs(mapped.x - src[i].x) < 1e-4, `Corner ${i} x mismatch`);
    assert.ok(Math.abs(mapped.y - src[i].y) < 1e-4, `Corner ${i} y mismatch`);
  }
});

test('orderQuadCorners sorts arbitrary corners into TL, TR, BR, BL', () => {
  const shuffled: Point2D[] = [
    { x: 0.9, y: 0.85 }, // BR
    { x: 0.1, y: 0.15 }, // TL
    { x: 0.12, y: 0.88 }, // BL
    { x: 0.88, y: 0.12 }, // TR
  ];
  const ordered = orderQuadCorners(shuffled);
  assert.deepEqual(ordered[0], { x: 0.1, y: 0.15 });
  assert.deepEqual(ordered[1], { x: 0.88, y: 0.12 });
  assert.deepEqual(ordered[2], { x: 0.9, y: 0.85 });
  assert.deepEqual(ordered[3], { x: 0.12, y: 0.88 });
});

test('isValidQuad accepts normal card quad and rejects collapsed zero-area quad', () => {
  const valid: QuadCorners = [
    { x: 0.1, y: 0.1 },
    { x: 0.9, y: 0.1 },
    { x: 0.9, y: 0.9 },
    { x: 0.1, y: 0.9 },
  ];
  const collapsed: QuadCorners = [
    { x: 0.5, y: 0.5 },
    { x: 0.51, y: 0.5 },
    { x: 0.51, y: 0.51 },
    { x: 0.5, y: 0.51 },
  ];
  assert.equal(isValidQuad(valid), true);
  assert.equal(isValidQuad(collapsed), false);
});
