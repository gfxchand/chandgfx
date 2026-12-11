import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  FlipHorizontal2,
  ImagePlus,
  Loader2,
  Lock,
  Printer,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  ColorCorrectionSettings,
  DocMarginPreset,
  DocOrientation,
  DocPageItem,
  DocPaperId,
  DocScaleMode,
  DocSettings,
} from '../types/print';
import { CopyDict } from '../i18n/translations';
import { computeCalibrationScale, getDocPaperDimensionsMm, PRINT_DPI } from '../utils/printMath';
import {
  downloadSheetsAsPdf,
  PdfPasswordRequiredError,
  printSheetsExactMm,
  renderPdfPages,
} from '../utils/pdfTools';
import { renderDocumentSheetCanvas } from '../utils/sheetRenderer';
import { ColorCorrectionPanel } from './ColorCorrectionPanel';
import { WebcamModal } from './WebcamModal';

interface DocumentModeProps {
  settings: DocSettings;
  onUpdateSettings: (patch: Partial<DocSettings>) => void;
  calibrationMeasuredMm: number;
  clearCounter: number;
  registerPrintHandler: (fn: (() => void) | null) => void;
  registerPasteHandler: (fn: ((file: File) => void) | null) => void;
  t: CopyDict;
}

function generateSampleDocPageDataUrl(pageNumber: number): string {
  const c = document.createElement('canvas');
  c.width = 1240;
  c.height = 1754;
  const ctx = c.getContext('2d')!;
  // Slight off-white paper tint so user can test "Remove Grey Paper / Whiten BG" visually!
  ctx.fillStyle = '#F3F2EC';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.strokeRect(56, 56, c.width - 112, c.height - 112);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 44px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(`APPLICATION RECEIPT — PAGE ${pageNumber}`, 96, 150);

  ctx.fillStyle = '#475569';
  ctx.font = '500 26px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Common Service Centre · Sample Multi-File Merged Print Document', 96, 200);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(96, 232);
  ctx.lineTo(c.width - 96, 232);
  ctx.stroke();

  const rows = [
    ['Reference Number', `OC-2026-00${pageNumber}84`],
    ['Paper Format', 'A4 / Legal / Letter / Custom mm'],
    ['Print Resolution', '300 DPI Exact Millimetre Output'],
    ['Background Cleanup', 'Try Clean Scan preset to whiten paper'],
    ['Applicant Status', 'Verified for Counter Printing'],
  ];

  rows.forEach(([k, v], idx) => {
    const y = 320 + idx * 82;
    ctx.fillStyle = '#64748B';
    ctx.font = '600 24px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(k, 96, y);
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 26px "JetBrains Mono", monospace';
    ctx.fillText(v, 470, y);
    ctx.strokeStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(96, y + 26);
    ctx.lineTo(c.width - 96, y + 26);
    ctx.stroke();
  });

  ctx.fillStyle = '#EFF6FF';
  ctx.fillRect(96, 780, c.width - 192, 340);
  ctx.strokeStyle = '#93C5FD';
  ctx.strokeRect(96, 780, c.width - 192, 340);
  ctx.fillStyle = '#1E3A8A';
  ctx.font = '700 32px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(`Merged Print Page #${pageNumber}`, 140, 860);
  ctx.font = '500 24px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('Customize paper size, 2-Up layout, headers, and background cleanup.', 140, 920);
  ctx.fillText('Upload both photos and PDFs together into one unified print job.', 140, 966);

  return c.toDataURL('image/png');
}

export const DocumentMode: React.FC<DocumentModeProps> = ({
  settings,
  onUpdateSettings,
  calibrationMeasuredMm,
  clearCounter,
  registerPrintHandler,
  registerPasteHandler,
  t,
}) => {
  const [pages, setPages] = useState<DocPageItem[]>([]);
  const [imageMap, setImageMap] = useState<Record<string, HTMLImageElement>>({});
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [webcamOpen, setWebcamOpen] = useState(false);

  const [pendingPdf, setPendingPdf] = useState<{ name: string; buffer: ArrayBuffer } | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [pdfError, setPdfError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const calibrationScale = useMemo(
    () => computeCalibrationScale(calibrationMeasuredMm),
    [calibrationMeasuredMm]
  );

  // Group pages into sheets (1 per sheet or 2-Up)
  const sheetGroups = useMemo(() => {
    const perSheet = settings.pagesPerSheet === 2 ? 2 : 1;
    const groups: DocPageItem[][] = [];
    for (let i = 0; i < pages.length; i += perSheet) {
      groups.push(pages.slice(i, i + perSheet));
    }
    return groups;
  }, [pages, settings.pagesPerSheet]);

  useEffect(() => {
    if (clearCounter === 0) return;
    objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    objectUrlsRef.current = [];
    setPages([]);
    setImageMap({});
    setSelectedSheetIndex(0);
    setPreviewDataUrl(null);
    setPendingPdf(null);
    setPdfPassword('');
    setPdfError(null);
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  }, [clearCounter]);

  const loadHtmlImage = (url: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });

  const appendPdfBuffer = useCallback(
    async (name: string, buffer: ArrayBuffer, password?: string) => {
      setIsLoadingFiles(true);
      setPdfError(null);
      try {
        const rendered = await renderPdfPages({ data: buffer, password, dpi: 220 });
        const newItems: DocPageItem[] = [];
        const newImgs: Record<string, HTMLImageElement> = {};

        for (const p of rendered) {
          const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const img = await loadHtmlImage(p.dataUrl);
          newImgs[id] = img;
          newItems.push({
            id,
            sourceName: name,
            pageNumber: p.pageNumber,
            totalPages: p.totalPages,
            imageUrl: p.dataUrl,
            naturalWidth: p.widthPx,
            naturalHeight: p.heightPx,
            nativeWidthMm: p.nativeWidthMm,
            nativeHeightMm: p.nativeHeightMm,
            rotationDeg: 0,
            flipHorizontal: false,
          });
        }

        setImageMap((prev) => ({ ...prev, ...newImgs }));
        setPages((prev) => [...prev, ...newItems]);
        setPendingPdf(null);
        setPdfPassword('');
      } catch (err) {
        if (err instanceof PdfPasswordRequiredError) {
          setPendingPdf({ name, buffer });
          if (err.incorrectPassword) setPdfError(t.wrongPassword);
        } else {
          setPdfError(`Could not open ${name}.`);
        }
      } finally {
        setIsLoadingFiles(false);
      }
    },
    [t.wrongPassword]
  );

  const appendDataUrlPage = useCallback(async (name: string, dataUrl: string, nativeW?: number, nativeH?: number) => {
    const img = await loadHtmlImage(dataUrl);
    const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setImageMap((prev) => ({ ...prev, [id]: img }));
    setPages((prev) => [
      ...prev,
      {
        id,
        sourceName: name,
        imageUrl: dataUrl,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        nativeWidthMm: nativeW,
        nativeHeightMm: nativeH,
        rotationDeg: 0,
        flipHorizontal: false,
      },
    ]);
  }, []);

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setIsLoadingFiles(true);
      setPdfError(null);

      try {
        for (const file of files) {
          if (file.type === 'application/pdf') {
            const buf = await file.arrayBuffer();
            await appendPdfBuffer(file.name, buf);
          } else if (file.type.startsWith('image/')) {
            const url = URL.createObjectURL(file);
            objectUrlsRef.current.push(url);
            await appendDataUrlPage(file.name, url);
          }
        }
      } finally {
        setIsLoadingFiles(false);
      }
    },
    [appendPdfBuffer, appendDataUrlPage]
  );

  useEffect(() => {
    registerPasteHandler((file: File) => {
      void handleFiles([file]);
    });
    return () => registerPasteHandler(null);
  }, [handleFiles, registerPasteHandler]);

  const handleAddSamplePage = async () => {
    const nextNum = pages.length + 1;
    const dataUrl = generateSampleDocPageDataUrl(nextNum);
    await appendDataUrlPage(`Sample-Document-${nextNum}.png`, dataUrl, 210, 297);
    const perSheet = settings.pagesPerSheet === 2 ? 2 : 1;
    setSelectedSheetIndex(Math.floor((nextNum - 1) / perSheet));
  };

  const safeSheetIdx = sheetGroups.length > 0 ? Math.min(selectedSheetIndex, sheetGroups.length - 1) : 0;
  const activeSheetPages = sheetGroups[safeSheetIdx] ?? [];

  useEffect(() => {
    if (activeSheetPages.length === 0) {
      setPreviewDataUrl(null);
      return;
    }
    const rendered = renderDocumentSheetCanvas({
      sheetPages: activeSheetPages,
      sheetIndex: safeSheetIdx,
      totalSheets: sheetGroups.length,
      imageMap,
      settings,
      calibrationScale,
      dpi: 120,
    });
    setPreviewDataUrl(rendered.canvas.toDataURL('image/jpeg', 0.9));
  }, [activeSheetPages, safeSheetIdx, sheetGroups.length, imageMap, settings, calibrationScale]);

  const buildAll300DpiSheets = useCallback(() => {
    return sheetGroups.map((group, idx) => {
      const rendered = renderDocumentSheetCanvas({
        sheetPages: group,
        sheetIndex: idx,
        totalSheets: sheetGroups.length,
        imageMap,
        settings,
        calibrationScale,
        dpi: PRINT_DPI,
      });
      return {
        dataUrl: rendered.canvas.toDataURL('image/jpeg', 0.95),
        widthMm: rendered.widthMm,
        heightMm: rendered.heightMm,
      };
    });
  }, [sheetGroups, imageMap, settings, calibrationScale]);

  const handlePrint = useCallback(() => {
    if (sheetGroups.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const sheets = buildAll300DpiSheets();
      printSheetsExactMm(sheets);
    } finally {
      setIsExporting(false);
    }
  }, [sheetGroups.length, isExporting, buildAll300DpiSheets]);

  const handleDownloadPdf = useCallback(() => {
    if (sheetGroups.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const sheets = buildAll300DpiSheets();
      downloadSheetsAsPdf(sheets, `OneClick-Document-${settings.paper}-${sheetGroups.length}sheets.pdf`);
    } finally {
      setIsExporting(false);
    }
  }, [sheetGroups.length, isExporting, buildAll300DpiSheets, settings.paper]);

  useEffect(() => {
    registerPrintHandler(sheetGroups.length > 0 ? handlePrint : null);
    return () => registerPrintHandler(null);
  }, [sheetGroups.length, handlePrint, registerPrintHandler]);

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
    const perSheet = settings.pagesPerSheet === 2 ? 2 : 1;
    setSelectedSheetIndex(Math.floor(target / perSheet));
  };

  const rotatePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, rotationDeg: (((p.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270) } : p
      )
    );
  };

  const flipPage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, flipHorizontal: !p.flipHorizontal } : p))
    );
  };

  const duplicatePage = (idx: number) => {
    const orig = pages[idx];
    if (!orig) return;
    const origImg = imageMap[orig.id];
    const newId = `doc_dup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (origImg) {
      setImageMap((prev) => ({ ...prev, [newId]: origImg }));
    }
    setPages((prev) => {
      const copy = [...prev];
      copy.splice(idx + 1, 0, { ...orig, id: newId });
      return copy;
    });
  };

  const removePage = (idx: number) => {
    setPages((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateColor = (patch: Partial<ColorCorrectionSettings>) => {
    onUpdateSettings({ color: { ...settings.color, ...patch } });
  };

  const paperSpec = getDocPaperDimensionsMm(
    settings.paper,
    settings.orientation,
    settings.customWidthMm,
    settings.customHeightMm
  );

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[420px_1fr]">
      {/* Left Controls & Page Queue */}
      <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        {/* Upload Photos, PDFs, Webcam or Sample */}
        <div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void handleFiles(e.target.files);
              e.target.value = '';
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
              if (e.dataTransfer.files) void handleFiles(e.dataTransfer.files);
            }}
            className={`rounded-lg border-2 border-dashed p-4 text-center transition-colors ${
              dragOver
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <p className="text-sm font-semibold text-slate-800">{t.addFiles}</p>
            <p className="mt-1 text-xs text-slate-500">JPG, PNG, WEBP, PDF · Ctrl+V</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={isLoadingFiles}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                {isLoadingFiles ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                {t.uploadPhotoBtn}
              </button>
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                disabled={isLoadingFiles}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" />
                {t.uploadPdfBtn}
              </button>
              <button
                type="button"
                onClick={() => setWebcamOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <Camera className="h-3.5 w-3.5" />
                {t.useWebcam}
              </button>
              <button
                type="button"
                onClick={() => void handleAddSamplePage()}
                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
              >
                {t.addSampleDoc}
              </button>
            </div>
          </div>

          {pendingPdf && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pdfPassword.trim()) return;
                void appendPdfBuffer(pendingPdf.name, pendingPdf.buffer, pdfPassword);
              }}
              className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Lock className="h-3.5 w-3.5" />
                {t.pdfPasswordTitle}: {pendingPdf.name}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="password"
                  value={pdfPassword}
                  onChange={(e) => setPdfPassword(e.target.value)}
                  placeholder={t.pdfPasswordPlaceholder}
                  autoComplete="off"
                  className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                >
                  {t.unlockPdf}
                </button>
              </div>
              {pdfError && <p className="mt-1.5 text-xs font-medium text-red-700">{pdfError}</p>}
            </form>
          )}
          {!pendingPdf && pdfError && (
            <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {pdfError}
            </p>
          )}
        </div>

        <hr className="border-slate-200" />

        {/* Paper Size, Orientation & N-Up Customization */}
        <div className="space-y-3.5">
          <div>
            <span className="block text-xs font-semibold text-slate-700">{t.docPaper}</span>
            <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'a4' as DocPaperId, label: 'A4' },
                  { id: 'legal' as DocPaperId, label: t.paperLegal },
                  { id: 'letter' as DocPaperId, label: t.paperLetter },
                  { id: 'custom' as DocPaperId, label: t.sizeCustom },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ paper: opt.id })}
                  className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.paper === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {settings.paper === 'custom' && (
              <div className="mt-2 grid grid-cols-2 gap-3">
                <label className="block text-xs text-slate-600">
                  <span>{t.widthMm}</span>
                  <input
                    type="number"
                    min={60}
                    max={450}
                    value={settings.customWidthMm}
                    onChange={(e) => onUpdateSettings({ customWidthMm: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm"
                  />
                </label>
                <label className="block text-xs text-slate-600">
                  <span>{t.heightMm}</span>
                  <input
                    type="number"
                    min={60}
                    max={600}
                    value={settings.customHeightMm}
                    onChange={(e) => onUpdateSettings({ customHeightMm: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-semibold text-slate-700">{t.orientation}</span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'portrait' as DocOrientation, label: t.portrait },
                    { id: 'landscape' as DocOrientation, label: t.landscape },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ orientation: opt.id })}
                    className={`rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      settings.orientation === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700">{t.pagesPerSheet}</span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ pagesPerSheet: 1 })}
                  className={`rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    settings.pagesPerSheet === 1
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.onePerSheet}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ pagesPerSheet: 2 })}
                  className={`rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    settings.pagesPerSheet === 2
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.twoPerSheet}
                </button>
              </div>
            </div>
          </div>

          {/* Scaling: Fit, Fill, Actual, Custom % */}
          <div>
            <span className="block text-xs font-semibold text-slate-700">{t.scaleMode}</span>
            <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'fit' as DocScaleMode, label: t.scaleFit },
                  { id: 'fill' as DocScaleMode, label: t.scaleFill },
                  { id: 'actual' as DocScaleMode, label: t.scaleActual },
                  { id: 'custom' as DocScaleMode, label: t.scaleCustom },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ scaleMode: opt.id })}
                  className={`rounded-md px-1.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.scaleMode === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {settings.scaleMode === 'custom' && (
              <label className="mt-2 block text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>{t.customScalePct}</span>
                  <span className="font-mono">{settings.customScalePercent}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={150}
                  step={5}
                  value={settings.customScalePercent}
                  onChange={(e) => onUpdateSettings({ customScalePercent: Number(e.target.value) })}
                  className="mt-1 w-full accent-blue-700"
                />
              </label>
            )}
          </div>

          {/* Margins */}
          <div>
            <span className="block text-xs font-semibold text-slate-700">{t.margins}</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'none' as DocMarginPreset, label: t.marginNone },
                  { id: 'narrow' as DocMarginPreset, label: t.marginNarrow },
                  { id: 'standard' as DocMarginPreset, label: t.marginStandard },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ margin: opt.id })}
                  className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    settings.margin === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Colour / B&W */}
          <div>
            <span className="block text-xs font-semibold text-slate-700">{t.colorMode}</span>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ grayscale: false })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  !settings.grayscale ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.colorFull}
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ grayscale: true })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  settings.grayscale ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.colorBw}
              </button>
            </div>
          </div>

          {/* Header & Page Numbers */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              <span>{t.headerTextLabel}</span>
              <input
                type="text"
                value={settings.headerText}
                onChange={(e) => onUpdateSettings({ headerText: e.target.value })}
                placeholder={t.headerTextPlaceholder}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={settings.showPageNumbers}
                onChange={(e) => onUpdateSettings({ showPageNumbers: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-blue-700"
              />
              {t.showPageNumbers}
            </label>
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* Document Color Correction & Grey Background Removal */}
        <ColorCorrectionPanel
          value={settings.color}
          onChange={updateColor}
          t={t}
          showWhitenBg
          compactPresets={['natural', 'crisp-doc', 'bw-scan', 'studio']}
        />

        <hr className="border-slate-200" />

        {/* Merged Pages List with per-page rotate, flip, duplicate, reorder, remove */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">{t.pagesInJob}</span>
            <span className="font-mono text-xs text-slate-500" data-testid="doc-page-count">
              {pages.length} ({sheetGroups.length} sheets)
            </span>
          </div>

          {pages.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">{t.emptyDocDesc}</p>
          ) : (
            <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {pages.map((p, idx) => {
                const perSheet = settings.pagesPerSheet === 2 ? 2 : 1;
                const sheetForPage = Math.floor(idx / perSheet);
                const selected = sheetForPage === safeSheetIdx;
                return (
                  <li
                    key={p.id}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-2 text-xs ${
                      selected
                        ? 'border-blue-600 bg-blue-50/60 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSheetIndex(sheetForPage)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      <span className="font-mono font-semibold text-slate-400">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate font-medium">
                        {p.sourceName}
                        {p.totalPages && p.totalPages > 1 ? ` (p.${p.pageNumber})` : ''}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => rotatePage(idx)}
                        aria-label={`${t.rotate90} page ${idx + 1}`}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => flipPage(idx)}
                        aria-label={`${t.flipHorizontal} page ${idx + 1}`}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                      >
                        <FlipHorizontal2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicatePage(idx)}
                        aria-label={`${t.duplicatePage} page ${idx + 1}`}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePage(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`${t.moveUp} page ${idx + 1}`}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePage(idx, 1)}
                        disabled={idx === pages.length - 1}
                        aria-label={`${t.moveDown} page ${idx + 1}`}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePage(idx)}
                        aria-label={`${t.removePage} page ${idx + 1}`}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Right Document Preview Stage */}
      <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:sticky lg:top-[76px] lg:h-[calc(100vh-96px)] lg:self-start">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h1 className="text-base font-bold text-slate-900">{t.modeDocTitle}</h1>
            <p className="mt-0.5 font-mono text-xs text-slate-500" data-testid="doc-sheet-meta">
              {paperSpec.label} · {settings.scaleMode.toUpperCase()} · {pages.length} pages ·{' '}
              {sheetGroups.length} sheets · {t.dpiLabel}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={sheetGroups.length === 0 || isExporting}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              {t.downloadPdfBtn}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={sheetGroups.length === 0 || isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              {t.printBtn}
            </button>
          </div>
        </div>

        <div className="desk-mat flex min-h-[460px] flex-1 flex-col items-center justify-center overflow-auto p-6">
          {previewDataUrl && activeSheetPages.length > 0 ? (
            <div className="flex flex-col items-center">
              <div className="overflow-hidden border border-slate-300 bg-white shadow-lg">
                <img
                  src={previewDataUrl}
                  alt={activeSheetPages[0].sourceName}
                  data-testid="doc-preview-sheet"
                  className="block max-h-[66vh] max-w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              {sheetGroups.length > 1 && (
                <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedSheetIndex((i) => Math.max(0, i - 1))}
                    disabled={safeSheetIdx === 0}
                    aria-label="Previous sheet"
                    className="rounded p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono text-xs font-semibold text-slate-700">
                    Sheet {safeSheetIdx + 1} / {sheetGroups.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedSheetIndex((i) => Math.min(sheetGroups.length - 1, i + 1))}
                    disabled={safeSheetIdx === sheetGroups.length - 1}
                    aria-label="Next sheet"
                    className="rounded p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
              <p className="mt-2.5 text-center text-xs text-slate-600">{t.actualSizeNote}</p>
            </div>
          ) : (
            <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
              <p className="text-base font-semibold text-slate-900">{t.emptyDocTitle}</p>
              <p className="mt-1.5 text-sm text-slate-500">{t.emptyDocDesc}</p>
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
                  onClick={() => void handleAddSamplePage()}
                  className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                >
                  {t.addSampleDoc}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <WebcamModal
        open={webcamOpen}
        onClose={() => setWebcamOpen(false)}
        onCapture={(dataUrl) => void appendDataUrlPage(`Camera-Scan-${pages.length + 1}.jpg`, dataUrl)}
        t={t}
        guideShape="card"
      />
    </div>
  );
};
