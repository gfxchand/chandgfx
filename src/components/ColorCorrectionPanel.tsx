import React from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import { ColorCorrectionSettings } from '../types/print';
import { CopyDict } from '../i18n/translations';
import { COLOR_PRESETS, ColorPresetId, DEFAULT_COLOR_CORRECTION } from '../utils/colorCorrection';

interface ColorCorrectionPanelProps {
  value: ColorCorrectionSettings;
  onChange: (patch: Partial<ColorCorrectionSettings>) => void;
  t: CopyDict;
  showWhitenBg?: boolean;
  compactPresets?: ColorPresetId[];
}

export const ColorCorrectionPanel: React.FC<ColorCorrectionPanelProps> = ({
  value,
  onChange,
  t,
  showWhitenBg = false,
  compactPresets = ['natural', 'studio', 'warm', 'crisp-doc'],
}) => {
  const isModified =
    value.brightness !== 0 ||
    value.contrast !== 0 ||
    value.saturation !== 0 ||
    value.warmth !== 0 ||
    value.sharpness !== 0 ||
    value.whitenBg !== 0;

  const presetLabels: Record<ColorPresetId, string> = {
    natural: t.presetNatural,
    studio: t.presetStudio,
    warm: t.presetWarm,
    'crisp-doc': t.presetCrispDoc,
    'bw-scan': t.presetBwScan,
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-800">{t.colorCorrection}</span>
        {isModified && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_COLOR_CORRECTION, autoEnhance: value.autoEnhance })}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            {t.resetCrop}
          </button>
        )}
      </div>

      {/* Quick Color Presets */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2">
        {compactPresets.map((pid) => (
          <button
            key={pid}
            type="button"
            onClick={() => onChange(COLOR_PRESETS[pid])}
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap"
          >
            {presetLabels[pid]}
          </button>
        ))}
      </div>

      {/* Auto-Enhance toggle */}
      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
        <input
          type="checkbox"
          checked={value.autoEnhance}
          onChange={(e) => onChange({ autoEnhance: e.target.checked })}
          className="h-4 w-4 rounded border-slate-300 accent-blue-700"
        />
        <Sparkles className="h-3.5 w-3.5 text-blue-700" />
        {t.autoEnhance}
      </label>

      {/* Sliders */}
      <div className="grid grid-cols-1 gap-2">
        <label className="block text-xs text-slate-600">
          <div className="flex justify-between">
            <span>{t.brightness}</span>
            <span className="font-mono">{value.brightness > 0 ? `+${value.brightness}` : value.brightness}</span>
          </div>
          <input
            type="range"
            min={-40}
            max={40}
            value={value.brightness}
            onChange={(e) => onChange({ brightness: Number(e.target.value) })}
            className="mt-1 w-full accent-blue-700"
          />
        </label>

        <label className="block text-xs text-slate-600">
          <div className="flex justify-between">
            <span>{t.contrast}</span>
            <span className="font-mono">{value.contrast > 0 ? `+${value.contrast}` : value.contrast}</span>
          </div>
          <input
            type="range"
            min={-40}
            max={45}
            value={value.contrast}
            onChange={(e) => onChange({ contrast: Number(e.target.value) })}
            className="mt-1 w-full accent-blue-700"
          />
        </label>

        <label className="block text-xs text-slate-600">
          <div className="flex justify-between">
            <span>{t.saturation}</span>
            <span className="font-mono">{value.saturation > 0 ? `+${value.saturation}` : value.saturation}</span>
          </div>
          <input
            type="range"
            min={-100}
            max={60}
            value={value.saturation}
            onChange={(e) => onChange({ saturation: Number(e.target.value) })}
            className="mt-1 w-full accent-blue-700"
          />
        </label>

        <label className="block text-xs text-slate-600">
          <div className="flex justify-between">
            <span>{t.skinTone}</span>
            <span className="font-mono">{value.warmth > 0 ? `+${value.warmth}` : value.warmth}</span>
          </div>
          <input
            type="range"
            min={-30}
            max={30}
            value={value.warmth}
            onChange={(e) => onChange({ warmth: Number(e.target.value) })}
            className="mt-1 w-full accent-blue-700"
          />
        </label>

        <label className="block text-xs text-slate-600">
          <div className="flex justify-between">
            <span>{t.sharpness}</span>
            <span className="font-mono">{value.sharpness}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={value.sharpness}
            onChange={(e) => onChange({ sharpness: Number(e.target.value) })}
            className="mt-1 w-full accent-blue-700"
          />
        </label>

        {showWhitenBg && (
          <label className="block text-xs text-slate-600">
            <div className="flex justify-between">
              <span className="font-medium text-slate-700">{t.whitenBg}</span>
              <span className="font-mono">{value.whitenBg}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={value.whitenBg}
              onChange={(e) => onChange({ whitenBg: Number(e.target.value) })}
              className="mt-1 w-full accent-blue-700"
            />
          </label>
        )}
      </div>
    </div>
  );
};
