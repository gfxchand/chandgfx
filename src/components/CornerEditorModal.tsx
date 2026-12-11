import React, { useEffect, useRef, useState } from 'react';
import { RotateCw, Scan, Maximize2, X, Check } from 'lucide-react';
import { CardSideData, QuadCorners } from '../types/print';
import { CopyDict } from '../i18n/translations';
import { DEFAULT_FULL_CORNERS, detectCardQuadFromImage } from '../utils/perspective';

interface CornerEditorModalProps {
  open: boolean;
  sideLabel: string;
  sideData: CardSideData | null;
  sourceImage: HTMLImageElement | null;
  onClose: () => void;
  onApply: (corners: QuadCorners, rotationDeg: 0 | 90 | 180 | 270) => void;
  t: CopyDict;
}

const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'];

export const CornerEditorModal: React.FC<CornerEditorModalProps> = ({
  open,
  sideLabel,
  sideData,
  sourceImage,
  onClose,
  onApply,
  t,
}) => {
  const [corners, setCorners] = useState<QuadCorners>(DEFAULT_FULL_CORNERS);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && sideData) {
      setCorners(sideData.corners.map((p) => ({ ...p })) as QuadCorners);
      setRotation(sideData.rotationDeg);
      setDraggingIdx(null);
    }
  }, [open, sideData]);

  if (!open || !sideData) return null;

  const updatePointFromClient = (idx: number, clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const next = prev.map((p, i) => (i === idx ? { x: nx, y: ny } : p)) as QuadCorners;
      return next;
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (draggingIdx === null) return;
    e.preventDefault();
    updatePointFromClient(draggingIdx, e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    setDraggingIdx(null);
  };

  const handleAutoDetect = () => {
    if (!sourceImage) return;
    const detected = detectCardQuadFromImage(sourceImage);
    setCorners(detected);
  };

  const handleReset = () => {
    setCorners([
      { x: 0.01, y: 0.01 },
      { x: 0.99, y: 0.01 },
      { x: 0.99, y: 0.99 },
      { x: 0.01, y: 0.99 },
    ]);
  };

  const handleRotate = () => {
    setRotation((prev) => (((prev + 90) % 360) as 0 | 90 | 180 | 270));
  };

  const polygonPoints = corners.map((c) => `${(c.x * 100).toFixed(2)},${(c.y * 100).toFixed(2)}`).join(' ');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${t.adjustCorners} - ${sideLabel}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              {t.adjustCorners} · {sideLabel}
            </h2>
            <span className="font-mono text-xs text-slate-500">
              {rotation}°
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <button
            type="button"
            onClick={handleAutoDetect}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
          >
            <Scan className="h-3.5 w-3.5 text-blue-700" />
            {t.autoDetectEdges}
          </button>
          <button
            type="button"
            onClick={handleRotate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
          >
            <RotateCw className="h-3.5 w-3.5 text-slate-600" />
            {t.rotate90}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
          >
            <Maximize2 className="h-3.5 w-3.5 text-slate-600" />
            {t.resetCorners}
          </button>
        </div>

        {/* Interactive Image + 4 Draggable Handles */}
        <div
          className="flex flex-1 items-center justify-center overflow-auto bg-slate-900 p-4 select-none"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <div
            ref={stageRef}
            className="relative inline-block max-h-[60vh] max-w-full touch-none"
            data-testid="corner-editor-stage"
          >
            <img
              src={sideData.imageUrl}
              alt={sideLabel}
              draggable={false}
              className="block max-h-[60vh] max-w-full object-contain"
              referrerPolicy="no-referrer"
            />

            {/* Quad Overlay */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <polygon
                points={polygonPoints}
                fill="rgba(29, 78, 216, 0.14)"
                stroke="#3B82F6"
                strokeWidth="0.65"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* Draggable corner buttons */}
            {corners.map((pt, idx) => (
              <button
                key={CORNER_LABELS[idx]}
                type="button"
                aria-label={`Corner ${CORNER_LABELS[idx]}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
                  setDraggingIdx(idx);
                }}
                style={{
                  left: `${pt.x * 100}%`,
                  top: `${pt.y * 100}%`,
                }}
                className="absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border-2 border-white bg-blue-700 font-mono text-[10px] font-bold text-white shadow-md transition-transform hover:scale-110 active:cursor-grabbing"
              >
                {CORNER_LABELS[idx]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(corners, rotation);
              onClose();
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
          >
            <Check className="h-4 w-4" />
            {t.applyCrop}
          </button>
        </div>
      </div>
    </div>
  );
};
