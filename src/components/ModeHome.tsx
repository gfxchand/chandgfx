import React from 'react';
import { ArrowRight, Ruler, ShieldCheck, Keyboard } from 'lucide-react';
import { AppMode } from '../types/print';
import { CopyDict } from '../i18n/translations';

interface ModeHomeProps {
  onSelectMode: (mode: AppMode) => void;
  t: CopyDict;
}

export const ModeHome: React.FC<ModeHomeProps> = ({ onSelectMode, t }) => {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Crisp studio header */}
      <section className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
          {t.homeHeading}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          {t.homeSubheading}
        </p>
      </section>

      {/* 3 Large Mode Cards */}
      <section
        aria-label="Print Modes"
        className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3"
      >
        {/* Mode 1: Passport Photo */}
        <button
          type="button"
          onClick={() => onSelectMode('passport')}
          className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 text-left transition-all duration-150 hover:border-blue-600 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <div>
            {/* Crisp SVG Sheet Illustration: 4x6 with 8 passport slots */}
            <div className="mb-5 flex h-36 items-center justify-center rounded-lg border border-slate-100 bg-slate-50 p-4">
              <svg viewBox="0 0 180 118" className="h-full w-auto drop-shadow-xs" aria-hidden="true">
                <rect x="2" y="2" width="176" height="114" rx="3" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
                {[0, 1, 2, 3].map((col) =>
                  [0, 1].map((row) => {
                    const x = 14 + col * 40;
                    const y = 12 + row * 49;
                    return (
                      <g key={`${col}-${row}`}>
                        <rect
                          x={x}
                          y={y}
                          width="32"
                          height="42"
                          fill="#eff6ff"
                          stroke="#94a3b8"
                          strokeDasharray="2 2"
                          strokeWidth="0.9"
                        />
                        <circle cx={x + 16} cy={y + 15} r="6.5" fill="#1d4ed8" opacity="0.82" />
                        <path
                          d={`M${x + 6} ${y + 39} C${x + 6} ${y + 27} ${x + 26} ${y + 27} ${x + 26} ${y + 39} Z`}
                          fill="#1e3a8a"
                          opacity="0.72"
                        />
                      </g>
                    );
                  })
                )}
              </svg>
            </div>

            <h2 className="text-xl font-bold text-slate-900 group-hover:text-blue-700">
              {t.modePassportTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t.modePassportDesc}
            </p>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="font-mono text-xs text-slate-500">{t.modePassportMeta}</p>
            <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700">
              {t.openMode}
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
            </span>
          </div>
        </button>

        {/* Mode 2: ID Cards */}
        <button
          type="button"
          onClick={() => onSelectMode('idcard')}
          className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 text-left transition-all duration-150 hover:border-blue-600 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <div>
            {/* Crisp SVG Sheet Illustration: A4 with Front + Back CR80 ID cards */}
            <div className="mb-5 flex h-36 items-center justify-center rounded-lg border border-slate-100 bg-slate-50 p-4">
              <svg viewBox="0 0 180 118" className="h-full w-auto drop-shadow-xs" aria-hidden="true">
                <rect x="18" y="2" width="144" height="114" rx="3" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
                {/* Card Front */}
                <g transform="translate(27, 16)">
                  <rect width="58" height="37" rx="2.5" fill="#f8fafc" stroke="#64748b" strokeDasharray="2 2" strokeWidth="1" />
                  <rect x="0" y="0" width="58" height="7" rx="2" fill="#1d4ed8" opacity="0.85" />
                  <rect x="5" y="11" width="13" height="16" rx="1" fill="#cbd5e1" />
                  <rect x="22" y="12" width="28" height="3" rx="1" fill="#64748b" />
                  <rect x="22" y="18" width="21" height="2.5" rx="1" fill="#94a3b8" />
                  <rect x="12" y="30" width="34" height="3.5" rx="1" fill="#0f172a" opacity="0.8" />
                </g>
                {/* Card Back */}
                <g transform="translate(95, 16)">
                  <rect width="58" height="37" rx="2.5" fill="#f8fafc" stroke="#64748b" strokeDasharray="2 2" strokeWidth="1" />
                  <rect x="0" y="0" width="58" height="7" rx="2" fill="#0f766e" opacity="0.8" />
                  <rect x="5" y="12" width="28" height="2.5" rx="1" fill="#94a3b8" />
                  <rect x="5" y="17" width="24" height="2.5" rx="1" fill="#94a3b8" />
                  <rect x="5" y="22" width="20" height="2.5" rx="1" fill="#94a3b8" />
                  <rect x="38" y="11" width="15" height="15" rx="1" fill="#334155" opacity="0.75" />
                </g>
                {/* Second customer row */}
                <rect x="27" y="64" width="58" height="37" rx="2.5" fill="#ffffff" stroke="#cbd5e1" strokeDasharray="3 2" strokeWidth="1" />
                <rect x="95" y="64" width="58" height="37" rx="2.5" fill="#ffffff" stroke="#cbd5e1" strokeDasharray="3 2" strokeWidth="1" />
              </svg>
            </div>

            <h2 className="text-xl font-bold text-slate-900 group-hover:text-blue-700">
              {t.modeIdTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t.modeIdDesc}
            </p>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="font-mono text-xs text-slate-500">{t.modeIdMeta}</p>
            <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700">
              {t.openMode}
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
            </span>
          </div>
        </button>

        {/* Mode 3: Documents */}
        <button
          type="button"
          onClick={() => onSelectMode('document')}
          className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 text-left transition-all duration-150 hover:border-blue-600 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <div>
            {/* Crisp SVG Sheet Illustration: Multi-page A4 / Legal stack */}
            <div className="mb-5 flex h-36 items-center justify-center rounded-lg border border-slate-100 bg-slate-50 p-4">
              <svg viewBox="0 0 180 118" className="h-full w-auto drop-shadow-xs" aria-hidden="true">
                <rect x="52" y="10" width="84" height="104" rx="3" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.5" />
                <rect x="44" y="4" width="84" height="104" rx="3" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
                <rect x="56" y="18" width="42" height="5" rx="1.5" fill="#0f172a" opacity="0.8" />
                <rect x="56" y="29" width="60" height="3" rx="1" fill="#94a3b8" />
                <rect x="56" y="36" width="56" height="3" rx="1" fill="#94a3b8" />
                <rect x="56" y="43" width="60" height="3" rx="1" fill="#94a3b8" />
                <rect x="56" y="54" width="60" height="28" rx="2" fill="#eff6ff" stroke="#93c5fd" strokeWidth="1" />
                <rect x="56" y="89" width="44" height="3" rx="1" fill="#cbd5e1" />
                <rect x="56" y="95" width="32" height="3" rx="1" fill="#cbd5e1" />
              </svg>
            </div>

            <h2 className="text-xl font-bold text-slate-900 group-hover:text-blue-700">
              {t.modeDocTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {t.modeDocDesc}
            </p>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="font-mono text-xs text-slate-500">{t.modeDocMeta}</p>
            <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700">
              {t.openMode}
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
            </span>
          </div>
        </button>
      </section>

      {/* Compact Utility & Privacy Strip */}
      <section className="mt-8 flex flex-col justify-between gap-4 border-t border-slate-200 pt-6 sm:flex-row sm:items-center">
        <div className="space-y-1.5 text-xs text-slate-600">
          <div className="flex items-center gap-2 text-emerald-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            <span className="font-medium">{t.privacyLine}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-500">
            <Keyboard className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="font-mono">{t.shortcutsLine}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectMode('calibration')}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
        >
          <Ruler className="h-4 w-4 text-blue-700" />
          {t.openCalibration}
        </button>
      </section>
    </main>
  );
};
