import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCalibrationScale,
  computeDocumentPagePlacement,
  computeFaceCropRect,
  computeIdCardSheetLayout,
  computePassportGrid,
  getPassportPhotoDimensionsMm,
  mmToPx,
  PAPER_SIZES_MM,
  pxToMm,
} from './printMath';

test('300 DPI millimetre to pixel conversions match exact print specs', () => {
  // 35 x 45 mm passport photo at 300 DPI
  assert.equal(mmToPx(35, 300), 413);
  assert.equal(mmToPx(45, 300), 531);

  // CR80 ID card: 85.6 x 54 mm at 300 DPI
  assert.equal(mmToPx(85.6, 300), 1011);
  assert.equal(mmToPx(54, 300), 638);

  // A4: 210 x 297 mm at 300 DPI
  assert.equal(mmToPx(210, 300), 2480);
  assert.equal(mmToPx(297, 300), 3508);

  // 4x6 inch: 152.4 x 101.6 mm at 300 DPI
  assert.equal(mmToPx(152.4, 300), 1800);
  assert.equal(mmToPx(101.6, 300), 1200);

  // Legal: 215.9 x 355.6 mm at 300 DPI
  assert.equal(mmToPx(215.9, 300), 2550);
  assert.equal(mmToPx(355.6, 300), 4200);

  // Round-trip accuracy within 0.1 mm
  assert.ok(Math.abs(pxToMm(mmToPx(100, 300), 300) - 100) < 0.1);
});

test('Passport 35x45mm fits exactly 8 photos on 4x6 and 30 photos on A4 within paper bounds', () => {
  const sheet4x6 = computePassportGrid({
    paper: '4x6',
    photoWidthMm: 35,
    photoHeightMm: 45,
    requestedCopies: 8,
  });
  assert.equal(sheet4x6.maxCopies, 8);
  assert.equal(sheet4x6.effectiveCopies, 8);
  assert.equal(sheet4x6.slots.length, 8);
  for (const s of sheet4x6.slots) {
    assert.ok(s.xMm >= 0 && s.xMm + s.widthMm <= sheet4x6.paperWidthMm + 0.01);
    assert.ok(s.yMm >= 0 && s.yMm + s.heightMm <= sheet4x6.paperHeightMm + 0.01);
    assert.equal(s.widthMm, 35);
    assert.equal(s.heightMm, 45);
  }

  const sheetA4 = computePassportGrid({
    paper: 'a4',
    photoWidthMm: 35,
    photoHeightMm: 45,
    requestedCopies: 30,
  });
  assert.equal(sheetA4.cols, 5);
  assert.equal(sheetA4.rows, 6);
  assert.equal(sheetA4.maxCopies, 30);
  assert.equal(sheetA4.slots.length, 30);
  for (const s of sheetA4.slots) {
    assert.ok(s.xMm >= 0 && s.xMm + s.widthMm <= PAPER_SIZES_MM.a4.widthMm + 0.01);
    assert.ok(s.yMm >= 0 && s.yMm + s.heightMm <= PAPER_SIZES_MM.a4.heightMm + 0.01);
  }
});

test('Passport 2x2 inch and stamp presets compute accurate dimensions and grids', () => {
  const us = getPassportPhotoDimensionsMm('2x2in', 0, 0);
  assert.equal(us.widthMm, 50.8);
  assert.equal(us.heightMm, 50.8);

  const stamp = getPassportPhotoDimensionsMm('stamp', 0, 0);
  assert.equal(stamp.widthMm, 20);
  assert.equal(stamp.heightMm, 25);

  const stampGrid4x6 = computePassportGrid({
    paper: '4x6',
    photoWidthMm: stamp.widthMm,
    photoHeightMm: stamp.heightMm,
    requestedCopies: 20,
  });
  assert.ok(stampGrid4x6.maxCopies >= 18);
});

test('Face-centered crop rect stays strictly inside image dimensions and centers on face', () => {
  const crop = computeFaceCropRect({
    imageWidth: 1000,
    imageHeight: 1333,
    targetAspect: 35 / 45,
    face: { x: 0.3, y: 0.2, width: 0.4, height: 0.32, source: 'mediapipe' },
  });
  assert.ok(crop.sx >= 0 && crop.sy >= 0);
  assert.ok(crop.sx + crop.sw <= 1000);
  assert.ok(crop.sy + crop.sh <= 1333);
  const aspectDiff = Math.abs(crop.sw / crop.sh - 35 / 45);
  assert.ok(aspectDiff < 0.02);
});

test('ID Card layout places exact 85.6x54mm cards side-by-side and stacked for multiple customers on A4', () => {
  const customers = [
    { id: 'c1', cardWidthMm: 85.6, cardHeightMm: 54, hasFront: true, hasBack: true },
    { id: 'c2', cardWidthMm: 85.6, cardHeightMm: 54, hasFront: true, hasBack: true },
    { id: 'c3', cardWidthMm: 85.6, cardHeightMm: 54, hasFront: true, hasBack: true },
    { id: 'c4', cardWidthMm: 85.6, cardHeightMm: 54, hasFront: true, hasBack: true },
  ];

  const sbs = computeIdCardSheetLayout({ customers, layout: 'side-by-side' });
  assert.equal(sbs.maxCustomersPerSheet, 4);
  assert.equal(sbs.placements.length, 8);
  for (const p of sbs.placements) {
    assert.equal(p.widthMm, 85.6);
    assert.equal(p.heightMm, 54);
    assert.ok(p.xMm >= 0 && p.xMm + p.widthMm <= 210);
    assert.ok(p.yMm >= 0 && p.yMm + p.heightMm <= 297);
  }

  const stacked = computeIdCardSheetLayout({ customers, layout: 'stacked' });
  assert.equal(stacked.maxCustomersPerSheet, 4);
  assert.equal(stacked.placements.length, 8);
});

test('Document page placement calculates Fit, Fill, and Actual size on A4 and Legal', () => {
  const fitA4 = computeDocumentPagePlacement({
    paper: 'a4',
    scaleMode: 'fit',
    margin: 'standard',
    sourceWidthPx: 2000,
    sourceHeightPx: 1000,
  });
  assert.equal(fitA4.paperWidthMm, 210);
  assert.equal(fitA4.destWidthMm, 190); // 210 - 2*10 margin
  assert.equal(fitA4.destHeightMm, 95);

  const fillLegal = computeDocumentPagePlacement({
    paper: 'legal',
    scaleMode: 'fill',
    margin: 'none',
    sourceWidthPx: 1000,
    sourceHeightPx: 1000,
  });
  assert.equal(fillLegal.paperWidthMm, 215.9);
  assert.equal(fillLegal.paperHeightMm, 355.6);
  assert.equal(fillLegal.destHeightMm, 355.6);
  assert.equal(fillLegal.destWidthMm, 355.6);

  const actualA4 = computeDocumentPagePlacement({
    paper: 'a4',
    scaleMode: 'actual',
    margin: 'none',
    sourceWidthPx: 1200,
    sourceHeightPx: 1200,
    nativeWidthMm: 100,
    nativeHeightMm: 120,
  });
  assert.equal(actualA4.destWidthMm, 100);
  assert.equal(actualA4.destHeightMm, 120);
});

test('Printer calibration scale compensates accurately and clamps extreme outliers', () => {
  assert.equal(computeCalibrationScale(100), 1);
  assert.ok(Math.abs(computeCalibrationScale(98) - 100 / 98) < 1e-6);
  assert.equal(computeCalibrationScale(50), 1.1);
  assert.equal(computeCalibrationScale(200), 0.9);
});
