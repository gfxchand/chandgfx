import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Crop,
  Download,
  FileText,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Printer,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  CardSideData,
  ColorCorrectionSettings,
  IdCardPresetId,
  IdCardSettings,
  IdCustomerEntry,
  QuadCorners,
} from '../types/print';
import { CopyDict } from '../i18n/translations';
import {
  computeCalibrationScale,
  computeIdCardSheetLayout,
  ID_CARD_PRESETS,
  PRINT_DPI,
} from '../utils/printMath';
import { detectCardQuadFromImage } from '../utils/perspective';
import {
  autoCropIdCardsFromPdfPage,
  downloadSheetsAsPdf,
  PdfPasswordRequiredError,
  printSheetsExactMm,
  renderPdfPages,
} from '../utils/pdfTools';
import { renderIdCardSheetCanvas } from '../utils/sheetRenderer';
import { CornerEditorModal } from './CornerEditorModal';
import { WebcamModal } from './WebcamModal';
import { ColorCorrectionPanel } from './ColorCorrectionPanel';

const DEMO_TILTED_CARD_URL = '/src/assets/images/demo_id_card_photo_1796894574549.jpg';

interface IdCardModeProps {
  settings: IdCardSettings;
  onUpdateSettings: (patch: Partial<IdCardSettings>) => void;
  calibrationMeasuredMm: number;
  clearCounter: number;
  registerPrintHandler: (fn: (() => void) | null) => void;
  registerPasteHandler: (fn: ((file: File) => void) | null) => void;
  t: CopyDict;
}

function createCustomerEntry(
  index: number,
  preset: IdCardPresetId,
  customW: number,
  customH: number,
  maskAadhaar: boolean
): IdCustomerEntry {
  const dims =
    preset === 'custom'
      ? { widthMm: customW || 85.6, heightMm: customH || 54 }
      : ID_CARD_PRESETS[preset];
  return {
    id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    label: `${index}`,
    preset,
    cardWidthMm: dims.widthMm,
    cardHeightMm: dims.heightMm,
    front: null,
    back: null,
    maskAadhaar,
    maskYPercent: 0.78,
  };
}

function generateSampleBackCardDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = 1011;
  c.height = 638;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, c.width, 84);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 32px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SAMPLE ID CARD — BACK SIDE', 40, 54);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 26px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Address:', 46, 154);

  ctx.fillStyle = '#334155';
  ctx.font = '500 24px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('House No. 42, Shastri Nagar', 46, 198);
  ctx.fillText('Near Main Post Office, Sector 4', 46, 234);
  ctx.fillText('Jaipur, Rajasthan - 302016', 46, 270);

  const qx = 690,
    qy = 140,
    qs = 250;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 6;
  ctx.strokeRect(qx, qy, qs, qs);
  ctx.fillStyle = '#0F172A';
  for (let r = 0; r < 9; r++) {
    for (let col = 0; col < 9; col++) {
      if ((r * 7 + col * 13) % 3 === 0 || (r < 3 && col < 3) || (r < 3 && col > 5) || (r > 5 && col < 3)) {
        ctx.fillRect(qx + 14 + col * 25, qy + 14 + r * 25, 19, 19);
      }
    }
  }

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, 535);
  ctx.lineTo(970, 535);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('85.6 × 54.0 mm · CR80 TRUE SCALE DEMO', 46, 584);

  return c.toDataURL('image/png');
}

export const IdCardMode: React.FC<IdCardModeProps> = ({
  settings,
  onUpdateSettings,
  calibrationMeasuredMm,
  clearCounter,
  registerPrintHandler,
  registerPasteHandler,
  t,
}) => {
  const [customers, setCustomers] = useState<IdCustomerEntry[]>(() => [
    createCustomerEntry(
      1,
      settings.preset,
      settings.customWidthMm,
      settings.customHeightMm,
      settings.maskAadhaar
    ),
  ]);
  const [activeCustomerId, setActiveCustomerId] = useState<string>(() => customers[0].id);
  const [imageMap, setImageMap] = useState<Record<string, HTMLImageElement>>({});
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [editingSide, setEditingSide] = useState<{ customerId: string; side: 'front' | 'back' } | null>(null);
  const [webcamTarget, setWebcamTarget] = useState<'front' | 'back' | null>(null);

  // Password-protected PDF state (in-memory only)
  const [pendingPdf, setPendingPdf] = useState<{ buffer: ArrayBuffer; targetSide?: 'front' | 'back' } | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [pdfError, setPdfError] = useState<string | null>(null);

  const frontInputRef = useRef<HTMLInputElement | null>(null);
  const backInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === activeCustomerId) ?? customers[0],
    [customers, activeCustomerId]
  );

  const calibrationScale = useMemo(
    () => computeCalibrationScale(calibrationMeasuredMm),
    [calibrationMeasuredMm]
  );

  const sheetLayout = useMemo(
    () =>
      computeIdCardSheetLayout({
        customers: customers.map((c) => ({
          id: c.id,
          cardWidthMm: c.cardWidthMm,
          cardHeightMm: c.cardHeightMm,
          hasFront: Boolean(c.front),
          hasBack: Boolean(c.back),
        })),
        layout: settings.layout,
        calibrationScale,
      }),
    [customers, settings.layout, calibrationScale]
  );

  useEffect(() => {
    if (clearCounter === 0) return;
    objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    objectUrlsRef.current = [];
    const fresh = createCustomerEntry(
      1,
      settings.preset,
      settings.customWidthMm,
      settings.customHeightMm,
      settings.maskAadhaar
    );
    setCustomers([fresh]);
    setActiveCustomerId(fresh.id);
    setImageMap({});
    setPreviewDataUrl(null);
    setPendingPdf(null);
    setPdfPassword('');
    setPdfError(null);
    setEditingSide(null);
    if (frontInputRef.current) frontInputRef.current.value = '';
    if (backInputRef.current) backInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  }, [clearCounter, settings.preset, settings.customWidthMm, settings.customHeightMm, settings.maskAadhaar]);

  const attachSideImage = useCallback(
    (
      customerId: string,
      side: 'front' | 'back',
      url: string,
      autoDetect: boolean,
      isObjectUrl: boolean
    ) => {
      if (isObjectUrl) objectUrlsRef.current.push(url);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const sideId = `side_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const corners: QuadCorners = autoDetect
          ? detectCardQuadFromImage(img)
          : [
              { x: 0.01, y: 0.01 },
              { x: 0.99, y: 0.01 },
              { x: 0.99, y: 0.99 },
              { x: 0.01, y: 0.99 },
            ];

        const sideData: CardSideData = {
          id: sideId,
          imageUrl: url,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          corners,
          rotationDeg: 0,
        };

        setImageMap((prev) => ({ ...prev, [sideId]: img }));
        setCustomers((prev) =>
          prev.map((c) => (c.id === customerId ? { ...c, [side]: sideData } : c))
        );
      };
      img.src = url;
    },
    []
  );

  const processPdfBuffer = useCallback(
    async (buffer: ArrayBuffer, password?: string, targetSide?: 'front' | 'back') => {
      setIsProcessing(true);
      setPdfError(null);
      try {
        const pages = await renderPdfPages({
          data: buffer,
          password,
          maxPages: targetSide ? 1 : 2,
          dpi: 300,
        });
        if (targetSide && pages.length > 0) {
          attachSideImage(activeCustomer.id, targetSide, pages[0].dataUrl, true, false);
        } else if (pages.length >= 2) {
          // 2-page PDF scan: page 1 -> Front, page 2 -> Back (with edge auto-detection)
          attachSideImage(activeCustomer.id, 'front', pages[0].dataUrl, true, false);
          attachSideImage(activeCustomer.id, 'back', pages[1].dataUrl, true, false);
        } else if (pages.length === 1) {
          // Single-page e-Aadhaar / e-PAN PDF: auto-crop Front and Back regions
          const cropped = autoCropIdCardsFromPdfPage(pages[0].canvas, activeCustomer.preset);
          attachSideImage(activeCustomer.id, 'front', cropped.frontDataUrl, false, false);
          attachSideImage(activeCustomer.id, 'back', cropped.backDataUrl, false, false);
        }
        setPendingPdf(null);
        setPdfPassword('');
      } catch (err) {
        if (err instanceof PdfPasswordRequiredError) {
          setPendingPdf({ buffer, targetSide });
          if (err.incorrectPassword) setPdfError(t.wrongPassword);
        } else {
          setPdfError('Could not read this PDF file. Please try another PDF or upload images.');
        }
      } finally {
        setIsProcessing(false);
      }
    },
    [activeCustomer.id, activeCustomer.preset, attachSideImage, t.wrongPassword]
  );

  const handlePdfFile = useCallback(
    async (file: File, targetSide?: 'front' | 'back') => {
      const buf = await file.arrayBuffer();
      await processPdfBuffer(buf, undefined, targetSide);
    },
    [processPdfBuffer]
  );

  const handleImageFile = useCallback(
    (file: File, side: 'front' | 'back') => {
      if (file.type === 'application/pdf') {
        void handlePdfFile(file, side);
        return;
      }
      if (!file.type.startsWith('image/')) return;
      const url = URL.createObjectURL(file);
      attachSideImage(activeCustomer.id, side, url, true, true);
    },
    [activeCustomer.id, attachSideImage, handlePdfFile]
  );

  useEffect(() => {
    registerPasteHandler((file: File) => {
      const targetSide = !activeCustomer.front ? 'front' : !activeCustomer.back ? 'back' : 'front';
      handleImageFile(file, targetSide);
    });
    return () => registerPasteHandler(null);
  }, [activeCustomer.front, activeCustomer.back, handleImageFile, registerPasteHandler]);

  useEffect(() => {
    const hasAnyCard = customers.some((c) => c.front || c.back);
    if (!hasAnyCard) {
      setPreviewDataUrl(null);
      return;
    }

    const sheet = renderIdCardSheetCanvas({
      customers,
      imageMap,
      settings,
      calibrationScale,
      dpi: 130,
    });
    setPreviewDataUrl(sheet.canvas.toDataURL('image/jpeg', 0.92));
  }, [customers, imageMap, settings, calibrationScale]);

  const hasCards = customers.some((c) => c.front || c.back);

  const buildFull300DpiSheet = useCallback(() => {
    const sheet = renderIdCardSheetCanvas({
      customers,
      imageMap,
      settings,
      calibrationScale,
      dpi: PRINT_DPI,
    });
    return {
      dataUrl: sheet.canvas.toDataURL('image/jpeg', 0.97),
      widthMm: sheet.widthMm,
      heightMm: sheet.heightMm,
    };
  }, [customers, imageMap, settings, calibrationScale]);

  const handlePrint = useCallback(() => {
    if (!hasCards) return;
    const sheet = buildFull300DpiSheet();
    printSheetsExactMm([sheet]);
  }, [hasCards, buildFull300DpiSheet]);

  const handleDownloadPdf = useCallback(() => {
    if (!hasCards) return;
    const sheet = buildFull300DpiSheet();
    downloadSheetsAsPdf([sheet], `OneClick-IDCards-A4-${customers.length}cust.pdf`);
  }, [hasCards, buildFull300DpiSheet, customers.length]);

  useEffect(() => {
    registerPrintHandler(hasCards ? handlePrint : null);
    return () => registerPrintHandler(null);
  }, [hasCards, handlePrint, registerPrintHandler]);

  const handlePresetChange = (preset: IdCardPresetId) => {
    onUpdateSettings({ preset });
    const dims =
      preset === 'custom'
        ? { widthMm: settings.customWidthMm, heightMm: settings.customHeightMm }
        : ID_CARD_PRESETS[preset];
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === activeCustomer.id
          ? { ...c, preset, cardWidthMm: dims.widthMm, cardHeightMm: dims.heightMm }
          : c
      )
    );
  };

  const updateColor = (patch: Partial<ColorCorrectionSettings>) => {
    onUpdateSettings({ color: { ...settings.color, ...patch } });
  };

  const handleAddCustomer = () => {
    if (customers.length >= sheetLayout.maxCustomersPerSheet) return;
    const next = createCustomerEntry(
      customers.length + 1,
      settings.preset,
      settings.customWidthMm,
      settings.customHeightMm,
      settings.maskAadhaar
    );
    setCustomers((prev) => [...prev, next]);
    setActiveCustomerId(next.id);
  };

  const handleRemoveCustomer = (id: string) => {
    if (customers.length <= 1) return;
    setCustomers((prev) => {
      const remaining = prev.filter((c) => c.id !== id).map((c, i) => ({ ...c, label: `${i + 1}` }));
      if (activeCustomerId === id && remaining.length > 0) {
        setActiveCustomerId(remaining[0].id);
      }
      return remaining;
    });
  };

  const loadSampleTiltedCard = () => {
    attachSideImage(activeCustomer.id, 'front', DEMO_TILTED_CARD_URL, true, false);
    const backUrl = generateSampleBackCardDataUrl();
    attachSideImage(activeCustomer.id, 'back', backUrl, false, false);
  };

  const presetList: Array<{ id: IdCardPresetId; label: string }> = [
    { id: 'aadhaar', label: t.presetAadhaar },
    { id: 'pan', label: t.presetPan },
    { id: 'voter', label: t.presetVoter },
    { id: 'dl', label: t.presetDl },
    { id: 'ayushman', label: t.presetAyushman },
    { id: 'custom', label: t.presetCustom },
  ];

  const editingCustomer = editingSide
    ? customers.find((c) => c.id === editingSide.customerId) ?? null
    : null;
  const editingSideData =
    editingCustomer && editingSide ? editingCustomer[editingSide.side] : null;
  const editingImg = editingSideData ? imageMap[editingSideData.id] ?? null : null;

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[420px_1fr]">
      {/* Left Control Rail */}
      <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        {/* Multi-customer sheet slots */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">{t.sheetCustomers}</span>
            <span className="font-mono text-xs text-slate-500">
              {customers.length} / {sheetLayout.maxCustomersPerSheet}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {customers.map((c) => {
              const active = c.id === activeCustomer.id;
              return (
                <div
                  key={c.id}
                  className={`inline-flex items-center rounded-lg border text-xs font-semibold transition-colors ${
                    active
                      ? 'border-blue-700 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveCustomerId(c.id)}
                    className="px-3 py-1.5 whitespace-nowrap"
                  >
                    {t.customerSlot} {c.label}
                  </button>
                  {customers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomer(c.id)}
                      aria-label={`${t.removeCustomer} ${t.customerSlot} ${c.label}`}
                      className="border-l border-slate-200 px-1.5 py-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            {customers.length < sheetLayout.maxCustomersPerSheet && (
              <button
                type="button"
                onClick={handleAddCustomer}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-500 hover:bg-blue-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.addCustomerToSheet}
              </button>
            )}
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* Card Preset Selector */}
        <div>
          <span className="block text-xs font-semibold text-slate-700">{t.cardPreset}</span>
          <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
            {presetList.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetChange(p.id)}
                className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeCustomer.preset === p.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {activeCustomer.preset === 'custom' && (
            <div className="mt-2.5 grid grid-cols-2 gap-3">
              <label className="block text-xs text-slate-600">
                <span>{t.widthMm}</span>
                <input
                  type="number"
                  min={30}
                  max={180}
                  step={0.2}
                  value={activeCustomer.cardWidthMm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdateSettings({ customWidthMm: v });
                    setCustomers((prev) =>
                      prev.map((c) => (c.id === activeCustomer.id ? { ...c, cardWidthMm: v } : c))
                    );
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm"
                />
              </label>
              <label className="block text-xs text-slate-600">
                <span>{t.heightMm}</span>
                <input
                  type="number"
                  min={25}
                  max={140}
                  step={0.2}
                  value={activeCustomer.cardHeightMm}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdateSettings({ customHeightMm: v });
                    setCustomers((prev) =>
                      prev.map((c) => (c.id === activeCustomer.id ? { ...c, cardHeightMm: v } : c))
                    );
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm"
                />
              </label>
            </div>
          )}
        </div>

        {/* Upload Front / Back Photos OR PDFs */}
        <div className="space-y-3">
          <input
            ref={frontInputRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImageFile(f, 'front');
            }}
          />
          <input
            ref={backInputRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImageFile(f, 'back');
            }}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handlePdfFile(f);
            }}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              disabled={isProcessing}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              {isProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
              {t.uploadPdf}
            </button>
            <button
              type="button"
              onClick={loadSampleTiltedCard}
              className="inline-flex items-center justify-center rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
            >
              {t.trySampleCard}
            </button>
          </div>

          {pendingPdf && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pdfPassword.trim()) return;
                void processPdfBuffer(pendingPdf.buffer, pdfPassword, pendingPdf.targetSide);
              }}
              className="rounded-lg border border-amber-300 bg-amber-50 p-3.5"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Lock className="h-3.5 w-3.5" />
                {t.pdfPasswordTitle}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">{t.pdfPasswordHint}</p>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="password"
                  value={pdfPassword}
                  onChange={(e) => setPdfPassword(e.target.value)}
                  placeholder={t.pdfPasswordPlaceholder}
                  autoComplete="off"
                  className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                />
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
                >
                  {t.unlockPdf}
                </button>
              </div>
              {pdfError && <p className="mt-1.5 text-xs font-medium text-red-700">{pdfError}</p>}
            </form>
          )}
          {!pendingPdf && pdfError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {pdfError}
            </p>
          )}

          {/* Front & Back Drop Cards (accept both Photo and PDF) */}
          <div className="grid grid-cols-2 gap-3">
            {(['front', 'back'] as const).map((side) => {
              const sideData = activeCustomer[side];
              const label = side === 'front' ? t.frontSide : t.backSide;
              const inputRef = side === 'front' ? frontInputRef : backInputRef;
              return (
                <div
                  key={side}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) handleImageFile(f, side);
                  }}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
                >
                  <span className="text-xs font-semibold text-slate-700">{label}</span>

                  {sideData ? (
                    <div className="mt-2 space-y-2">
                      <div className="aspect-[85.6/54] w-full overflow-hidden rounded border border-slate-200 bg-white">
                        <img
                          src={sideData.imageUrl}
                          alt={label}
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingSide({ customerId: activeCustomer.id, side })}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Crop className="h-3 w-3 text-blue-700" />
                          {t.adjustCorners}
                        </button>
                        <button
                          type="button"
                          onClick={() => inputRef.current?.click()}
                          aria-label={`Replace ${label}`}
                          className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        className="flex aspect-[85.6/54] w-full flex-col items-center justify-center gap-1 rounded border border-dashed border-slate-300 bg-white text-[11px] font-medium text-slate-600 transition-colors hover:border-blue-500 hover:text-blue-700"
                      >
                        <ImagePlus className="h-4 w-4" />
                        <span>{t.uploadFile}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWebcamTarget(side)}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <Camera className="h-3 w-3" />
                        {t.useWebcam}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* Layout, Colour & Card Customization */}
        <div className="space-y-3.5">
          <div>
            <span className="block text-xs font-semibold text-slate-700">{t.paperLayout}</span>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ layout: 'side-by-side' })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  settings.layout === 'side-by-side'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.layoutSideBySide}
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ layout: 'stacked' })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  settings.layout === 'stacked'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.layoutStacked}
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700">{t.colorMode}</span>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ grayscale: false })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  !settings.grayscale
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.colorFull}
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ grayscale: true })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  settings.grayscale
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.colorBw}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={settings.roundedCorners}
                onChange={(e) => onUpdateSettings({ roundedCorners: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-blue-700"
              />
              {t.roundedCorners}
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={settings.cardBorder}
                onChange={(e) => onUpdateSettings({ cardBorder: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-blue-700"
              />
              {t.cardBorder}
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={settings.cutGuides}
                onChange={(e) => onUpdateSettings({ cutGuides: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-blue-700"
              />
              {t.cutGuides}
            </label>
          </div>

          {/* Optional Aadhaar Number Masking */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={activeCustomer.maskAadhaar}
                onChange={(e) => {
                  const checked = e.target.checked;
                  onUpdateSettings({ maskAadhaar: checked });
                  setCustomers((prev) =>
                    prev.map((c) => (c.id === activeCustomer.id ? { ...c, maskAadhaar: checked } : c))
                  );
                }}
                className="h-4 w-4 rounded border-slate-300 accent-blue-700"
              />
              <Shield className="h-3.5 w-3.5 text-blue-700" />
              {t.maskAadhaar}
            </label>
            {activeCustomer.maskAadhaar && (
              <label className="mt-2.5 block text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>{t.maskPosition}</span>
                  <span className="font-mono">{Math.round(activeCustomer.maskYPercent * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={0.92}
                  step={0.01}
                  value={activeCustomer.maskYPercent}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setCustomers((prev) =>
                      prev.map((c) => (c.id === activeCustomer.id ? { ...c, maskYPercent: v } : c))
                    );
                  }}
                  className="mt-1 w-full accent-blue-700"
                />
              </label>
            )}
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* Color Correction & Background Whitening for ID Scans */}
        <ColorCorrectionPanel
          value={settings.color}
          onChange={updateColor}
          t={t}
          showWhitenBg
          compactPresets={['natural', 'crisp-doc', 'studio', 'bw-scan']}
        />
      </aside>

      {/* Right Live A4 ID Sheet Preview Stage */}
      <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:sticky lg:top-[76px] lg:h-[calc(100vh-96px)] lg:self-start">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h1 className="text-base font-bold text-slate-900">{t.modeIdTitle}</h1>
            <p className="mt-0.5 font-mono text-xs text-slate-500" data-testid="idcard-sheet-meta">
              {activeCustomer.cardWidthMm}×{activeCustomer.cardHeightMm} mm · {customers.length}{' '}
              {t.customerSlot} · {sheetLayout.placements.length} cards · A4 (210×297 mm) · {t.dpiLabel}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!hasCards}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              {t.downloadPdfBtn}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!hasCards}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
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
                  data-testid="idcard-preview-sheet"
                  className="block max-h-[68vh] max-w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="mt-3 text-center text-xs text-slate-600">{t.actualSizeNote}</p>
            </div>
          ) : (
            <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
              <p className="text-base font-semibold text-slate-900">{t.modeIdTitle} · 85.6×54 mm</p>
              <p className="mt-1.5 text-sm text-slate-500">{t.modeIdDesc}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => frontInputRef.current?.click()}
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
                  onClick={loadSampleTiltedCard}
                  className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                >
                  {t.trySampleCard}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <CornerEditorModal
        open={Boolean(editingSide && editingSideData)}
        sideLabel={editingSide?.side === 'back' ? t.backSide : t.frontSide}
        sideData={editingSideData}
        sourceImage={editingImg}
        onClose={() => setEditingSide(null)}
        onApply={(corners, rotationDeg) => {
          if (!editingSide) return;
          setCustomers((prev) =>
            prev.map((c) => {
              if (c.id !== editingSide.customerId) return c;
              const existing = c[editingSide.side];
              if (!existing) return c;
              return {
                ...c,
                [editingSide.side]: { ...existing, corners, rotationDeg },
              };
            })
          );
        }}
        t={t}
      />

      <WebcamModal
        open={Boolean(webcamTarget)}
        onClose={() => setWebcamTarget(null)}
        onCapture={(dataUrl) => {
          if (webcamTarget) {
            attachSideImage(activeCustomer.id, webcamTarget, dataUrl, true, false);
          }
        }}
        t={t}
        guideShape="card"
      />
    </div>
  );
};
