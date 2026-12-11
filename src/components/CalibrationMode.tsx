import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Printer, RotateCcw } from 'lucide-react';
import { CopyDict } from '../i18n/translations';
import { computeCalibrationScale, PRINT_DPI } from '../utils/printMath';
import { renderCalibrationSheetCanvas } from '../utils/sheetRenderer';
import { downloadSheetsAsPdf, printSheetsExactMm } from '../utils/pdfTools';

interface CalibrationModeProps {
  measuredMm: number;
  onChangeMeasuredMm: (mm: number) => void;
  registerPrintHandler: (fn: (() => void) | null) => void;
  t: CopyDict;
}

export const CalibrationMode: React.FC<CalibrationModeProps> = ({
  measuredMm,
  onChangeMeasuredMm,
  registerPrintHandler,
  t,
}) => {
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);

  const scaleFactor = useMemo(() => computeCalibrationScale(measuredMm), [measuredMm]);

  useEffect(() => {
    const rendered = renderCalibrationSheetCanvas({
      calibrationScale: scaleFactor,
      dpi: 130,
    });
    setPreviewDataUrl(rendered.canvas.toDataURL('image/png'));
  }, [scaleFactor]);

  const handlePrint = useCallback(() => {
    const full = renderCalibrationSheetCanvas({
      calibrationScale: scaleFactor,
      dpi: PRINT_DPI,
    });
    printSheetsExactMm([
      {
        dataUrl: full.canvas.toDataURL('image/jpeg', 0.98),
        widthMm: full.widthMm,
        heightMm: full.heightMm,
      },
    ]);
  }, [scaleFactor]);

  const handleDownloadPdf = useCallback(() => {
    const full = renderCalibrationSheetCanvas({
      calibrationScale: scaleFactor,
      dpi: PRINT_DPI,
    });
    downloadSheetsAsPdf(
      [
        {
          dataUrl: full.canvas.toDataURL('image/jpeg', 0.98),
          widthMm: full.widthMm,
          heightMm: full.heightMm,
        },
      ],
      'OneClick-Calibration-100mm-A4.pdf'
    );
  }, [scaleFactor]);

  useEffect(() => {
    registerPrintHandler(handlePrint);
    return () => registerPrintHandler(null);
  }, [handlePrint, registerPrintHandler]);

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[400px_1fr]">
      <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h1 className="text-lg font-bold text-slate-900">{t.calTitle}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{t.calDesc}</p>
        </div>

        <ol className="space-y-2.5 text-xs leading-relaxed text-slate-700">
          <li>{t.calStep1}</li>
          <li>{t.calStep2}</li>
          <li>{t.calStep3}</li>
        </ol>

        <hr className="border-slate-200" />

        <div className="space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            <span>{t.calMeasuredLabel}</span>
            <input
              type="number"
              min={91}
              max={110}
              step={0.5}
              value={measuredMm}
              onChange={(e) => onChangeMeasuredMm(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base font-semibold text-slate-900"
            />
          </label>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <span className="font-medium text-slate-600">{t.calScaleFactor}</span>
            <span className="font-mono text-sm font-bold text-blue-800" data-testid="calibration-scale-readout">
              {(scaleFactor * 100).toFixed(2)}%
            </span>
          </div>

          {measuredMm !== 100 && (
            <button
              type="button"
              onClick={() => onChangeMeasuredMm(100)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.calReset}
            </button>
          )}
        </div>

        <div className="space-y-2 pt-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
          >
            <Printer className="h-4 w-4" />
            {t.calPrintTest}
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            {t.calDownloadTest}
          </button>
        </div>
      </aside>

      <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900">100 mm Ruler · 35×45 mm · 85.6×54 mm</h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              A4 (210.0×297.0 mm) · {t.dpiLabel}
            </p>
          </div>
        </div>

        <div className="desk-mat flex min-h-[460px] flex-1 flex-col items-center justify-center p-6 lg:min-h-[640px]">
          {previewDataUrl && (
            <div className="flex flex-col items-center">
              <div className="overflow-hidden border border-slate-300 bg-white shadow-lg">
                <img
                  src={previewDataUrl}
                  alt={t.calTitle}
                  data-testid="calibration-preview-sheet"
                  className="block max-h-[68vh] max-w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="mt-3 text-center text-xs text-slate-600">{t.actualSizeNote}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
