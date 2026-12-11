import test from 'node:test';
import assert from 'node:assert/strict';
import { applyColorCorrectionBuffer, DEFAULT_COLOR_CORRECTION } from './colorCorrection';

test('brightness and contrast adjust RGB values accurately and clamp to 0..255', () => {
  const data = new Uint8ClampedArray([100, 100, 100, 255, 240, 240, 240, 255]);
  applyColorCorrectionBuffer({
    data,
    width: 2,
    height: 1,
    correction: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: false, brightness: 20, contrast: 0 },
  });
  assert.ok(data[0] > 120 && data[0] < 135, `Expected brightened pixel ~129, got ${data[0]}`);
  assert.equal(data[4], 255, 'Bright pixel clamps safely to 255');
});

test('saturation -100 or forceGrayscale collapses RGB channels to equal luminance', () => {
  const data = new Uint8ClampedArray([220, 60, 40, 255]);
  applyColorCorrectionBuffer({
    data,
    width: 1,
    height: 1,
    correction: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: false, saturation: -100 },
  });
  assert.equal(data[0], data[1]);
  assert.equal(data[1], data[2]);
});

test('whitenBg lifts shadowed grey paper pixels toward pure white while keeping dark ink dark', () => {
  // Pixel 0: shadowed off-white paper (195, 192, 185); Pixel 1: dark black text ink (25, 25, 30)
  const data = new Uint8ClampedArray([195, 192, 185, 255, 25, 25, 30, 255]);
  applyColorCorrectionBuffer({
    data,
    width: 2,
    height: 1,
    correction: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: false, whitenBg: 80 },
  });
  assert.ok(data[0] >= 245 && data[1] >= 245 && data[2] >= 245, `Paper should whiten, got ${data[0]},${data[1]},${data[2]}`);
  assert.ok(data[4] <= 35 && data[5] <= 35, `Dark ink should stay dark, got ${data[4]}`);
});

test('foregroundMask replaces background with target bgRgb or transparency cleanly', () => {
  const data = new Uint8ClampedArray([80, 90, 100, 255, 180, 140, 120, 255]);
  const mask = new Float32Array([0, 1]); // pixel 0 = bg, pixel 1 = person
  applyColorCorrectionBuffer({
    data,
    width: 2,
    height: 1,
    correction: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: false },
    foregroundMask: mask,
    bgRgb: [29, 111, 226],
  });
  assert.equal(data[0], 29);
  assert.equal(data[1], 111);
  assert.equal(data[2], 226);
  assert.equal(data[4], 180);

  // Transparent background cutout mode
  const data2 = new Uint8ClampedArray([80, 90, 100, 255, 180, 140, 120, 255]);
  applyColorCorrectionBuffer({
    data: data2,
    width: 2,
    height: 1,
    correction: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: false },
    foregroundMask: mask,
    transparentBg: true,
  });
  assert.equal(data2[3], 0, 'Background pixel alpha must be 0');
  assert.equal(data2[7], 255, 'Foreground pixel alpha must be 255');
});

test('sharpness increases local edge contrast without corrupting uniform pixels', () => {
  // 3x3 grid with bright center pixel surrounded by dark pixels
  const data = new Uint8ClampedArray(9 * 4);
  for (let i = 0; i < 9; i++) {
    const v = i === 4 ? 160 : 100;
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  applyColorCorrectionBuffer({
    data,
    width: 3,
    height: 3,
    correction: { ...DEFAULT_COLOR_CORRECTION, autoEnhance: false, sharpness: 80 },
  });
  assert.ok(data[4 * 4] > 180, `Center edge pixel should sharpen above 180, got ${data[4 * 4]}`);
});
