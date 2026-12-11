import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  FileText,
  FlipHorizontal2,
  ImageDown,
  ImagePlus,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  RotateCw,
  UserCheck,
} from 'lucide-react';
import {
  ColorCorrectionSettings,
  FaceBox,
  PassportBgPreset,
  PassportBorderStyle,
  PassportPaperId,
  PassportSettings,
  PassportSizePresetId,
} from '../types/print';
import { CopyDict } from '../i18n/translations';
import {
  computeCalibrationScale,
  computePassportGrid,
  getPassportPhotoDimensionsMm,
  PRINT_DPI,
} from '../utils/printMath';
import { computeForegroundMask, detectPrimaryFace } from '../utils/visionEngine';
import {
  renderPassportBaseCropCanvas,
  renderPassportSheetCanvas,
  renderSinglePassportPhoto,
} from '../utils/sheetRenderer';
import {
  downloadSheetsAsPdf,
  PdfPasswordRequiredError,
  printSheetsExactMm,
  RenderedPdfPage,
  renderPdfPages,
} from '../utils/pdfTools';
import { WebcamModal } from './WebcamModal';
import { ColorCorrectionPanel } from './ColorCorrectionPanel';

const DEMO_PORTRAIT_URL = '/src/assets/images/demo_passport_portrait_1796893970098.jpg';

interface PassportModeProps {
  settings: PassportSettings;
  onUpdateSettings: (patch: Partial<PassportSettings>) => void;
  calibrationMeasuredMm: number;
  clearCounter: number;
  registerPrintHandler: (fn: (() => void) | null) => void;
  registerPasteHandler: (fn: ((file: File) => void) | null) => void;
  t: CopyDict;
}

export const PassportMode: React.FC<PassportModeProps> = ({
  settings,
  onUpdateSettings,
  calibrationMeasuredMm,
  clearCounter,
  registerPrintHandler,
  registerPasteHandler,
  t,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [face, setFace] = useState<FaceBox | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [maskCache, setMaskCache] = useState<{ key: string; mask: Float32Array } | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerDate, setCustomerDate] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [webcamOpen, setWebcamOpen] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // PDF upload support inside Passport Photo mode (including password-protected PDFs & page picker)
  const [pdfPages, setPdfPages] = useState<RenderedPdfPage[]>([]);
  const [selectedPdfPageIdx, setSelectedPdfPageIdx] = useState(0);
  const [pendingPdfBuffer, setPendingPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [pdfError, setPdfError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const calibrationScale = useMemo(
    () => computeCalibrationScale(calibrationMeasuredMm),
    [calibrationMeasuredMm]
  );

  const photoDims = useMemo(
    () =>
      getPassportPhotoDimensionsMm(
        settings.sizePreset,
        settings.customWidthMm,
        settings.customHeightMm
      ),
    [settings.sizePreset, settings.customWidthMm, settings.customHeightMm]
  );

  const gridLayout = useMemo(
    () =>
      computePassportGrid({
        paper: settings.paper,
        photoWidthMm: photoDims.widthMm,
        photoHeightMm: photoDims.heightMm,
        requestedCopies: settings.copies,
        calibrationScale,
      }),
    [settings.paper, photoDims, settings.copies, calibrationScale]
  );

  // Wipe all customer data cleanly when "Clear / Next Customer" is pressed
  useEffect(() => {
    if (clearCounter === 0) return;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setSourceUrl(null);
    setSourceImg(null);
    setFace(null);
    setMaskCache(null);
    setCustomerName('');
    setCustomerDate('');
    setPreviewDataUrl(null);
    setPdfPages([]);
    setSelectedPdfPageIdx(0);
    setPendingPdfBuffer(null);
    setPdfPassword('');
    setPdfError(null);
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  }, [clearCounter]);

  const loadImageSource = useCallback(async (url: string, isObjectUrl: boolean) => {
    if (objectUrlRef.current && objectUrlRef.current !== url) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (isObjectUrl) objectUrlRef.current = url;

    setDetecting(true);
    setSourceUrl(url);
    setMaskCache(null);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      setSourceImg(img);
      try {
        const detectedFace = await detectPrimaryFace(img);
        setFace(detectedFace);
      } finally {
        setDetecting(false);
      }
    };
    img.onerror = () => {
      setDetecting(false);
    };
    img.src = url;
  }, []);

  const processPdfBuffer = useCallback(
    async (buffer: ArrayBuffer, password?: string) => {
      setDetecting(true);
      setPdfError(null);
      try {
        const pages = await renderPdfPages({ data: buffer, password, maxPages: 6, dpi: 220 });
        setPdfPages(pages);
        setSelectedPdfPageIdx(0);
        setPendingPdfBuffer(null);
        setPdfPassword('');
        if (pages.length > 0) {
          await loadImageSource(pages[0].dataUrl, false);
        } else {
          setDetecting(false);
        }
      } catch (err) {
        setDetecting(false);
        if (err instanceof PdfPasswordRequiredError) {
          setPendingPdfBuffer(buffer);
          if (err.incorrectPassword) setPdfError(t.wrongPassword);
        } else {
          setPdfError('Could not read this PDF file. Please try another PDF or photo.');
        }
      }
    },
    [loadImageSource, t.wrongPassword]
  );

  const handleFile = useCallback(
    (file: File) => {
      if (file.type === 'application/pdf') {
        void file.arrayBuffer().then((buf) => processPdfBuffer(buf));
        return;
      }
      if (!file.type.startsWith('image/')) return;
      setPdfPages([]);
      setPendingPdfBuffer(null);
      setPdfError(null);
      const url = URL.createObjectURL(file);
      void loadImageSource(url, true);
    },
    [loadImageSource, processPdfBuffer]
  );

  useEffect(() => {
    registerPasteHandler(handleFile);
    return () => registerPasteHandler(null);
  }, [handleFile, registerPasteHandler]);

  // Compute cropped foreground mask for preview DPI (150 DPI for fast real-time tuning)
  const previewDpi = 150;
  const maskKey = useMemo(() => {
    if (!sourceUrl || !sourceImg) return '';
    return [
      sourceUrl,
      photoDims.widthMm,
      photoDims.heightMm,
      settings.showNameDate,
      settings.zoom.toFixed(2),
      settings.offsetX.toFixed(2),
      settings.offsetY.toFixed(2),
      settings.tiltDeg,
      settings.rotationDeg,
      settings.flipHorizontal,
      settings.bgSensitivity,
      settings.bgFeather,
      face ? `${face.x.toFixed(2)}_${face.y.toFixed(2)}` : 'none',
    ].join('|');
  }, [
    sourceUrl,
    sourceImg,
    photoDims,
    settings.showNameDate,
    settings.zoom,
    settings.offsetX,
    settings.offsetY,
    settings.tiltDeg,
    settings.rotationDeg,
    settings.flipHorizontal,
    settings.bgSensitivity,
    settings.bgFeather,
    face,
  ]);

  useEffect(() => {
    if (!sourceImg || !maskKey || settings.bgPreset === 'original') return;
    if (maskCache?.key === maskKey) return;

    let cancelled = false;
    const runSegmentation = async () => {
      const { canvas: baseCrop } = renderPassportBaseCropCanvas({
        sourceImage: sourceImg,
        face,
        settings,
        dpi: previewDpi,
      });

      const mask = await computeForegroundMask(baseCrop, {
        sensitivity: settings.bgSensitivity,
        feather: settings.bgFeather,
      });
      if (!cancelled) {
        setMaskCache({ key: maskKey, mask });
      }
    };

    void runSegmentation();
    return () => {
      cancelled = true;
    };
  }, [sourceImg, maskKey, settings, face, maskCache?.key]);

  // Live Sheet Preview Render
  useEffect(() => {
    if (!sourceImg) {
      setPreviewDataUrl(null);
      return;
    }

    const activeMask =
      settings.bgPreset !== 'original' && maskCache?.key === maskKey ? maskCache.mask : null;

    const single = renderSinglePassportPhoto({
      sourceImage: sourceImg,
      face,
      settings,
      foregroundMask: activeMask,
      customerName,
      customerDate,
      dpi: previewDpi,
    });

    const sheet = renderPassportSheetCanvas({
      singlePhotoCanvas: single,
      settings,
      calibrationScale,
      dpi: previewDpi,
    });

    setPreviewDataUrl(sheet.canvas.toDataURL('image/jpeg', 0.9));
  }, [sourceImg, face, settings, maskCache, maskKey, customerName, customerDate, calibrationScale]);

  const buildFull300DpiSingle = useCallback(
    async (allowTransparentOutput: boolean) => {
      if (!sourceImg) return null;
      let fullMask: Float32Array | null = null;
      if (settings.bgPreset !== 'original') {
        const { canvas: baseCrop } = renderPassportBaseCropCanvas({
          sourceImage: sourceImg,
          face,
          settings,
          dpi: PRINT_DPI,
        });
        fullMask = await computeForegroundMask(baseCrop, {
          sensitivity: settings.bgSensitivity,
          feather: settings.bgFeather,
        });
      }

      return renderSinglePassportPhoto({
        sourceImage: sourceImg,
        face,
        settings,
        foregroundMask: fullMask,
        customerName,
        customerDate,
        dpi: PRINT_DPI,
        allowTransparentOutput,
      });
    },
    [sourceImg, settings, face, customerName, customerDate]
  );

  const buildFull300DpiSheet = useCallback(async () => {
    const single = await buildFull300DpiSingle(false);
    if (!single) return null;
    const sheet = renderPassportSheetCanvas({
      singlePhotoCanvas: single,
      settings,
      calibrationScale,
      dpi: PRINT_DPI,
    });

    return {
      dataUrl: sheet.canvas.toDataURL('image/jpeg', 0.97),
      widthMm: sheet.widthMm,
      heightMm: sheet.heightMm,
    };
  }, [buildFull300DpiSingle, settings, calibrationScale]);

  const handlePrint = useCallback(async () => {
    if (!sourceImg || isExporting) return;
    setIsExporting(true);
    try {
      const sheet = await buildFull300DpiSheet();
      if (sheet) printSheetsExactMm([sheet]);
    } finally {
      setIsExporting(false);
    }
  }, [sourceImg, isExporting, buildFull300DpiSheet]);

  const handleDownloadPdf = useCallback(async () => {
    if (!sourceImg || isExporting) return;
    setIsExporting(true);
    try {
      const sheet = await buildFull300DpiSheet();
      if (sheet) {
        downloadSheetsAsPdf(
          [sheet],
          `OneClick-Passport-${settings.paper}-${gridLayout.effectiveCopies}x.pdf`
        );
      }
    } finally {
      setIsExporting(false);
    }
  }, [sourceImg, isExporting, buildFull300DpiSheet, settings.paper, gridLayout.effectiveCopies]);

  const handleDownloadCutoutPng = useCallback(async () => {
    if (!sourceImg || isExporting) return;
    setIsExporting(true);
    try {
      const single = await buildFull300DpiSingle(true);
      if (single) {
        const link = document.createElement('a');
        link.href = single.toDataURL('image/png');
        link.download = `OneClick-Photo-${photoDims.widthMm}x${photoDims.heightMm}mm.png`;
        link.click();
      }
    } finally {
      setIsExporting(false);
    }
  }, [sourceImg, isExporting, buildFull300DpiSingle, photoDims.widthMm, photoDims.heightMm]);

  useEffect(() => {
    registerPrintHandler(sourceImg ? () => void handlePrint() : null);
    return () => registerPrintHandler(null);
  }, [sourceImg, handlePrint, registerPrintHandler]);

  const handlePaperChange = (paper: PassportPaperId) => {
    const nextGrid = computePassportGrid({
      paper,
      photoWidthMm: photoDims.widthMm,
      photoHeightMm: photoDims.heightMm,
      requestedCopies: paper === '4x6' ? 8 : 30,
      calibrationScale,
    });
    onUpdateSettings({ paper, copies: nextGrid.maxCopies });
  };

  const updateColor = (patch: Partial<ColorCorrectionSettings>) => {
    onUpdateSettings({ color: { ...settings.color, ...patch } });
  };

  const quickCopyOptions = useMemo(() => {
    const max = gridLayout.maxCopies;
    const base = settings.paper === '4x6' ? [4, 6, 8, 12, 16, 20] : [8, 12, 16, 20, 24, 30];
    const filtered = base.filter((n) => n <= max);
    if (!filtered.includes(max)) filtered.push(max);
    return Array.from(new Set(filtered)).sort((a, b) => a - b);
  }, [gridLayout.maxCopies, settings.paper]);

  const setTodayDate = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    setCustomerDate(`${dd}/${mm}/${yyyy}`);
  };

  const sizeOptions: Array<{ id: PassportSizePresetId; label: string }> = [
    { id: '35x45', label: t.size35x45 },
    { id: '2x2in', label: t.size2x2 },
    { id: 'stamp', label: t.sizeStamp },
    { id: 'custom', label: t.sizeCustom },
  ];

  const bgOptions: Array<{ id: PassportBgPreset; label: string; swatch?: string; checkered?: boolean }> = [
    { id: 'original', label: t.bgOriginal },
    { id: 'white', label: t.bgWhite, swatch: '#FFFFFF' },
    { id: 'blue', label: t.bgBlue, swatch: '#1D6FE2' },
    { id: 'lightblue', label: t.bgLightBlue, swatch: '#D6ECFF' },
    { id: 'red', label: t.bgRed, swatch: '#C81E2B' },
    { id: 'transparent', label: t.bgTransparent, checkered: true },
    { id: 'custom', label: t.bgCustom, swatch: settings.customBgColor },
  ];

  const borderOptions: Array<{ id: PassportBorderStyle; label: string }> = [
    { id: 'none', label: t.borderNone },
    { id: 'thin-grey', label: t.borderGrey },
    { id: 'thin-black', label: t.borderBlack },
  ];

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[420px_1fr]">
      {/* Left Control Rail */}
      <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        {/* Upload Photo, PDF, Webcam or Sample */}
        <div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
            className={`rounded-lg border-2 border-dashed p-4 text-center transition-colors ${
              dragOver
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <p className="text-sm font-semibold text-slate-800">{t.dropOrPaste}</p>
            <p className="mt-1 text-xs text-slate-500">{t.dropHint}</p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {t.uploadPhotoBtn}
              </button>
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" />
                {t.uploadPdfBtn}
              </button>
              <button
                type="button"
                onClick={() => setWebcamOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Camera className="h-3.5 w-3.5" />
                {t.useWebcam}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPdfPages([]);
                  void loadImageSource(DEMO_PORTRAIT_URL, false);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
              >
                {t.trySample}
              </button>
            </div>
          </div>

          {/* Password-Protected PDF Inline Prompt */}
          {pendingPdfBuffer && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pdfPassword.trim()) return;
                void processPdfBuffer(pendingPdfBuffer, pdfPassword);
              }}
              className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <Lock className="h-3.5 w-3.5" />
                {t.pdfPasswordTitle}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="password"
                  value={pdfPassword}
                  onChange={(e) => setPdfPassword(e.target.value)}
                  placeholder={t.pdfPasswordPlaceholder}
                  autoComplete="off"
                  className="flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
                >
                  {t.unlockPdf}
                </button>
              </div>
              {pdfError && <p className="mt-1.5 text-xs font-medium text-red-700">{pdfError}</p>}
            </form>
          )}
          {!pendingPdfBuffer && pdfError && (
            <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {pdfError}
            </p>
          )}

          {/* Multi-page PDF selector when user uploads a PDF into Passport mode */}
          {pdfPages.length > 1 && (
            <div className="mt-2.5 flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">{t.pdfPageSelect}:</span>
              <div className="flex flex-wrap gap-1">
                {pdfPages.map((pg, idx) => (
                  <button
                    key={pg.pageNumber}
                    type="button"
                    onClick={() => {
                      setSelectedPdfPageIdx(idx);
                      void loadImageSource(pg.dataUrl, false);
                    }}
                    className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold ${
                      selectedPdfPageIdx === idx
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {pg.pageNumber}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(detecting || face) && (
            <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600">
              {detecting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                  <span>{t.detectingFace}</span>
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                  <span>{face?.source === 'mediapipe' ? t.faceDetected : t.faceFallback}</span>
                </>
              )}
            </div>
          )}
        </div>

        <hr className="border-slate-200" />

        {/* 1. Background Removal & Cutout Tuning */}
        <div>
          <span className="block text-xs font-semibold text-slate-800">{t.bgRemovalTitle}</span>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {bgOptions.map((opt) => {
              const active = settings.bgPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ bgPreset: opt.id })}
                  className={`flex flex-col items-center gap-1 rounded-lg border px-1.5 py-2 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-blue-700 bg-blue-50/70 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {opt.checkered ? (
                    <span
                      className="h-4 w-4 rounded-full border border-slate-300"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                        backgroundSize: '8px 8px',
                        backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
                      }}
                    />
                  ) : opt.swatch ? (
                    <span
                      className="h-4 w-4 rounded-full border border-slate-300"
                      style={{ backgroundColor: opt.swatch }}
                    />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-dashed border-slate-400 bg-slate-100" />
                  )}
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {settings.bgPreset === 'custom' && (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="color"
                aria-label={t.bgCustom}
                value={settings.customBgColor}
                onChange={(e) => onUpdateSettings({ customBgColor: e.target.value })}
                className="h-8 w-12 cursor-pointer rounded border border-slate-300"
              />
              <span className="font-mono text-xs text-slate-600">{settings.customBgColor}</span>
            </div>
          )}

          {settings.bgPreset !== 'original' && (
            <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
              <label className="block text-[11px] text-slate-600">
                <div className="flex justify-between">
                  <span>{t.bgSensitivity}</span>
                  <span className="font-mono">{settings.bgSensitivity}</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={92}
                  value={settings.bgSensitivity}
                  onChange={(e) => onUpdateSettings({ bgSensitivity: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-700"
                />
              </label>
              <label className="block text-[11px] text-slate-600">
                <div className="flex justify-between">
                  <span>{t.bgFeather}</span>
                  <span className="font-mono">{settings.bgFeather}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={1}
                  value={settings.bgFeather}
                  onChange={(e) => onUpdateSettings({ bgFeather: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-700"
                />
              </label>
            </div>
          )}
        </div>

        <hr className="border-slate-200" />

        {/* 2. Full Color Correction Suite */}
        <ColorCorrectionPanel
          value={settings.color}
          onChange={updateColor}
          t={t}
          compactPresets={['natural', 'studio', 'warm', 'bw-scan']}
        />

        <hr className="border-slate-200" />

        {/* 3. Photo Size & Border */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">{t.photoSize}</label>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
              {sizeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ sizePreset: opt.id })}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.sizePreset === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {settings.sizePreset === 'custom' && (
              <div className="mt-2.5 grid grid-cols-2 gap-3">
                <label className="block text-xs text-slate-600">
                  <span>{t.widthMm}</span>
                  <input
                    type="number"
                    min={15}
                    max={100}
                    step={0.5}
                    value={settings.customWidthMm}
                    onChange={(e) => onUpdateSettings({ customWidthMm: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs text-slate-600">
                  <span>{t.heightMm}</span>
                  <input
                    type="number"
                    min={15}
                    max={120}
                    step={0.5}
                    value={settings.customHeightMm}
                    onChange={(e) => onUpdateSettings({ customHeightMm: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm text-slate-900"
                  />
                </label>
              </div>
            )}
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700">{t.photoBorder}</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
              {borderOptions.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onUpdateSettings({ borderStyle: b.id })}
                  className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.borderStyle === b.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* 4. Paper & Copies */}
        <div>
          <span className="block text-xs font-semibold text-slate-700">{t.paperLayout}</span>
          <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => handlePaperChange('4x6')}
              className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                settings.paper === '4x6'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.paper4x6}
            </button>
            <button
              type="button"
              onClick={() => handlePaperChange('a4')}
              className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                settings.paper === 'a4'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.paperA4}
            </button>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="passport-copies-range" className="font-medium text-slate-700">
                {t.copies}
              </label>
              <span className="font-mono font-semibold text-slate-900">
                {gridLayout.effectiveCopies} / {gridLayout.maxCopies}
              </span>
            </div>
            <input
              id="passport-copies-range"
              type="range"
              min={1}
              max={gridLayout.maxCopies}
              value={Math.min(settings.copies, gridLayout.maxCopies)}
              onChange={(e) => onUpdateSettings({ copies: Number(e.target.value) })}
              className="mt-1.5 w-full accent-blue-700"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {quickCopyOptions.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onUpdateSettings({ copies: n })}
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                    gridLayout.effectiveCopies === n
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={settings.cutGuides}
              onChange={(e) => onUpdateSettings({ cutGuides: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 accent-blue-700"
            />
            {t.cutGuides}
          </label>
        </div>

        <hr className="border-slate-200" />

        {/* 5. Name & Date Strip */}
        <div>
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={settings.showNameDate}
              onChange={(e) => onUpdateSettings({ showNameDate: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 accent-blue-700"
            />
            {t.nameDateStrip}
          </label>

          {settings.showNameDate && (
            <div className="mt-2.5 space-y-2.5">
              <label className="block text-xs text-slate-600">
                <span>{t.customerName}</span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. RAHUL KUMAR"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                />
              </label>
              <div className="flex items-end gap-2">
                <label className="block flex-1 text-xs text-slate-600">
                  <span>{t.dateLabel}</span>
                  <input
                    type="text"
                    value={customerDate}
                    onChange={(e) => setCustomerDate(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900"
                  />
                </label>
                <button
                  type="button"
                  onClick={setTodayDate}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  {t.todayBtn}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 6. Customize Framing, Straighten Tilt, Rotate & Flip */}
        {sourceImg && (
          <>
            <hr className="border-slate-200" />
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">{t.fineTuneCrop}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      zoom: 1,
                      offsetX: 0,
                      offsetY: 0,
                      tiltDeg: 0,
                      rotationDeg: 0,
                      flipHorizontal: false,
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  {t.resetCrop}
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      rotationDeg: (((settings.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270),
                    })
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {t.rotate90}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ flipHorizontal: !settings.flipHorizontal })}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    settings.flipHorizontal
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  {t.flipHorizontal}
                </button>
              </div>

              <label className="block text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>{t.zoom}</span>
                  <span className="font-mono">{Math.round(settings.zoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.6}
                  step={0.02}
                  value={settings.zoom}
                  onChange={(e) => onUpdateSettings({ zoom: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-700"
                />
              </label>

              <label className="block text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>{t.horizontalPos}</span>
                  <span className="font-mono">{Math.round(settings.offsetX * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={-0.25}
                  max={0.25}
                  step={0.01}
                  value={settings.offsetX}
                  onChange={(e) => onUpdateSettings({ offsetX: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-700"
                />
              </label>

              <label className="block text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>{t.verticalPos}</span>
                  <span className="font-mono">{Math.round(settings.offsetY * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={-0.22}
                  max={0.22}
                  step={0.01}
                  value={settings.offsetY}
                  onChange={(e) => onUpdateSettings({ offsetY: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-700"
                />
              </label>

              <label className="block text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>{t.tiltStraighten}</span>
                  <span className="font-mono">{settings.tiltDeg}°</span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={settings.tiltDeg}
                  onChange={(e) => onUpdateSettings({ tiltDeg: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-700"
                />
              </label>
            </div>
          </>
        )}
      </aside>

      {/* Right Live Print Sheet Preview Stage */}
      <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:sticky lg:top-[76px] lg:h-[calc(100vh-96px)] lg:self-start">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h1 className="text-base font-bold text-slate-900">{t.modePassportTitle}</h1>
            <p className="mt-0.5 font-mono text-xs text-slate-500" data-testid="passport-sheet-meta">
              {photoDims.widthMm}×{photoDims.heightMm} mm · {gridLayout.effectiveCopies} photos ·{' '}
              {gridLayout.paperWidthMm.toFixed(1)}×{gridLayout.paperHeightMm.toFixed(1)} mm · {t.dpiLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCutoutPng}
              disabled={!sourceImg || isExporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <ImageDown className="h-4 w-4" />
              {t.downloadPngBtn}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!sourceImg || isExporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              {t.downloadPdfBtn}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!sourceImg || isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              {t.printBtn}
            </button>
          </div>
        </div>

        <div className="desk-mat flex min-h-[460px] flex-1 flex-col items-center justify-center overflow-auto p-6">
          {previewDataUrl ? (
            <div className="flex flex-col items-center">
              <div className="overflow-hidden border border-slate-300 bg-white shadow-lg">
                <img
                  src={previewDataUrl}
                  alt={t.sheetReady}
                  data-testid="passport-preview-sheet"
                  className="block max-h-[68vh] max-w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="mt-3 text-center text-xs text-slate-600">{t.actualSizeNote}</p>
            </div>
          ) : (
            <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
              <p className="text-base font-semibold text-slate-900">{t.dropOrPaste}</p>
              <p className="mt-1.5 text-sm text-slate-500">{t.modePassportDesc}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  <ImagePlus className="h-4 w-4" />
                  {t.uploadPhotoBtn}
                </button>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <FileText className="h-4 w-4" />
                  {t.uploadPdfBtn}
                </button>
                <button
                  type="button"
                  onClick={() => void loadImageSource(DEMO_PORTRAIT_URL, false)}
                  className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                >
                  {t.trySample}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <WebcamModal
        open={webcamOpen}
        onClose={() => setWebcamOpen(false)}
        onCapture={(dataUrl) => {
          setPdfPages([]);
          void loadImageSource(dataUrl, false);
        }}
        t={t}
        guideShape="portrait"
      />
    </div>
  );
};
