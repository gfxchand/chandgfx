import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  AppMode,
  DocSettings,
  IdCardSettings,
  PassportSettings,
  PersistedAppSettings,
} from './types/print';
import { translations } from './i18n/translations';
import { loadSettings, saveSettings } from './utils/storage';
import { ModeHome } from './components/ModeHome';
import { PassportMode } from './components/PassportMode';
import { IdCardMode } from './components/IdCardMode';
import { DocumentMode } from './components/DocumentMode';
import { CalibrationMode } from './components/CalibrationMode';

export default function App() {
  const [mode, setMode] = useState<AppMode>('home');
  const [settings, setSettings] = useState<PersistedAppSettings>(() => loadSettings());
  const [clearCounter, setClearCounter] = useState(0);
  const [clearNotice, setClearNotice] = useState(false);

  const printHandlerRef = useRef<(() => void) | null>(null);
  const pasteHandlerRef = useRef<((file: File) => void) | null>(null);

  const t = translations[settings.lang];

  // Persist operator preferences only (never customer files or PDF passwords)
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const registerPrintHandler = useCallback((fn: (() => void) | null) => {
    printHandlerRef.current = fn;
  }, []);

  const registerPasteHandler = useCallback((fn: ((file: File) => void) | null) => {
    pasteHandlerRef.current = fn;
  }, []);

  const handleNextCustomer = useCallback(() => {
    // Clear print stage DOM and increment counter so active workspace wipes all customer buffers
    const stage = document.getElementById('oneclick-print-stage');
    if (stage) stage.innerHTML = '';
    setClearCounter((c) => c + 1);
    setClearNotice(true);
  }, []);

  useEffect(() => {
    if (!clearNotice) return;
    const timer = window.setTimeout(() => setClearNotice(false), 2400);
    return () => window.clearTimeout(timer);
  }, [clearNotice]);

  // Global keyboard shortcuts: Ctrl+P (Print), Esc (Clear / Next Customer), Ctrl+V (Paste image)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        if (printHandlerRef.current) {
          e.preventDefault();
          printHandlerRef.current();
        }
        return;
      }

      if (e.key === 'Escape') {
        // Only trigger Next Customer wipe if no modal dialog is currently open
        const openDialog = document.querySelector('[role="dialog"]');
        if (!openDialog && mode !== 'home') {
          e.preventDefault();
          handleNextCustomer();
        }
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            if (pasteHandlerRef.current) {
              pasteHandlerRef.current(file);
            } else {
              // If user pastes on home screen, open Passport mode automatically
              setMode('passport');
              window.setTimeout(() => pasteHandlerRef.current?.(file), 60);
            }
          }
          break;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [mode, handleNextCustomer]);

  const updatePassport = useCallback((patch: Partial<PassportSettings>) => {
    setSettings((prev) => ({ ...prev, passport: { ...prev.passport, ...patch } }));
  }, []);

  const updateIdCard = useCallback((patch: Partial<IdCardSettings>) => {
    setSettings((prev) => ({ ...prev, idcard: { ...prev.idcard, ...patch } }));
  }, []);

  const updateDocument = useCallback((patch: Partial<DocSettings>) => {
    setSettings((prev) => ({ ...prev, document: { ...prev.document, ...patch } }));
  }, []);

  const updateCalibration = useCallback((measuredMm: number) => {
    setSettings((prev) => ({ ...prev, calibration: { measuredMm } }));
  }, []);

  const toggleLanguage = () => {
    setSettings((prev) => ({ ...prev, lang: prev.lang === 'en' ? 'hi' : 'en' }));
  };

  const navItems: Array<{ id: AppMode; label: string }> = [
    { id: 'passport', label: t.navPassport },
    { id: 'idcard', label: t.navIdCard },
    { id: 'document', label: t.navDocument },
    { id: 'calibration', label: t.navCalibration },
  ];

  return (
    <>
      <div id="oneclick-app-shell" className="min-h-screen bg-slate-50 text-slate-900">
        {/* Strict 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
            {/* Zone 1: Single-line Brand Wordmark */}
            <button
              type="button"
              onClick={() => setMode('home')}
              className="text-lg font-bold tracking-tight text-slate-900 transition-colors hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              {t.brand}
            </button>

            {/* Zone 2: Clean Single-Line Navigation Links + Language Switch */}
            <nav
              aria-label="Primary"
              className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex"
            >
              {navItems.map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-blue-700 font-semibold text-blue-700'
                        : 'border-transparent hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={toggleLanguage}
                className="border-b-2 border-transparent py-1 font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                {t.langToggle}
              </button>
            </nav>

            {/* Zone 3: Single Primary Utility Action — Next Customer Wipe */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleLanguage}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap md:hidden"
              >
                {t.langToggle}
              </button>
              <button
                type="button"
                onClick={handleNextCustomer}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:border-red-300 hover:bg-red-100 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t.nextCustomer}
              </button>
            </div>
          </div>

          {/* Compact mobile mode bar (only visible on < md screens, keeps total sticky header well under 15% height) */}
          <nav
            aria-label="Mobile Navigation"
            className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-3 py-1.5 md:hidden"
          >
            {navItems.map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Non-blocking customer-cleared confirmation */}
        {clearNotice && (
          <div
            role="status"
            aria-live="polite"
            className="fixed right-5 bottom-5 z-40 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 shadow-md"
          >
            {t.customerCleared}
          </div>
        )}

        {/* Active Workspace */}
        {mode === 'home' && <ModeHome onSelectMode={setMode} t={t} />}

        {mode === 'passport' && (
          <PassportMode
            settings={settings.passport}
            onUpdateSettings={updatePassport}
            calibrationMeasuredMm={settings.calibration.measuredMm}
            clearCounter={clearCounter}
            registerPrintHandler={registerPrintHandler}
            registerPasteHandler={registerPasteHandler}
            t={t}
          />
        )}

        {mode === 'idcard' && (
          <IdCardMode
            settings={settings.idcard}
            onUpdateSettings={updateIdCard}
            calibrationMeasuredMm={settings.calibration.measuredMm}
            clearCounter={clearCounter}
            registerPrintHandler={registerPrintHandler}
            registerPasteHandler={registerPasteHandler}
            t={t}
          />
        )}

        {mode === 'document' && (
          <DocumentMode
            settings={settings.document}
            onUpdateSettings={updateDocument}
            calibrationMeasuredMm={settings.calibration.measuredMm}
            clearCounter={clearCounter}
            registerPrintHandler={registerPrintHandler}
            registerPasteHandler={registerPasteHandler}
            t={t}
          />
        )}

        {mode === 'calibration' && (
          <CalibrationMode
            measuredMm={settings.calibration.measuredMm}
            onChangeMeasuredMm={updateCalibration}
            registerPrintHandler={registerPrintHandler}
            t={t}
          />
        )}
      </div>

      {/* Exact-mm print container, hidden on screen and shown exclusively in @media print */}
      <div id="oneclick-print-stage" aria-hidden="true" />
    </>
  );
}
