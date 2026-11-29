import React, { useEffect, useMemo, useState } from 'react';
import { Monitor, Smartphone, Wifi } from 'lucide-react';
import App from '../App.tsx';
import { OfflineIndicator } from './OfflineIndicator.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

type PreviewMode = 'mobile' | 'desktop';

const PHONE_FRAME_WIDTH = 414;
const PHONE_FRAME_HEIGHT = 868;

export const MobilePreviewShell: React.FC = () => {
  const isEmbeddedAppView = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('view') === 'app';
  }, []);

  const isStandalone = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  }, []);

  const [isSmallScreen, setIsSmallScreen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [previewMode, setPreviewMode] = useState<PreviewMode>('mobile');
  const [frameScale, setFrameScale] = useState(1);

  useEffect(() => {
    const updateMetrics = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsSmallScreen(w < 768);

      // Reserve height for top preview bar (52px) and padding (32px)
      const availH = Math.max(420, h - 84);
      const availW = Math.max(320, w - 32);
      const scale = Math.min(1, availH / PHONE_FRAME_HEIGHT, availW / PHONE_FRAME_WIDTH);
      setFrameScale(Number(scale.toFixed(3)));
    };

    updateMetrics();
    window.addEventListener('resize', updateMetrics);
    return () => window.removeEventListener('resize', updateMetrics);
  }, []);

  // Direct full-bleed App rendering inside the phone iframe, standalone PWA, or real mobile screens
  if (isEmbeddedAppView || isStandalone || isSmallScreen) {
    return (
      <>
        <App />
        <OfflineIndicator />
      </>
    );
  }

  // Full Desktop Terminal Mode with discreet toggle back to Mobile Frame
  if (previewMode === 'desktop') {
    return (
      <div className="relative min-h-screen bg-[#090D16]">
        <App />
        <OfflineIndicator />
        <button
          type="button"
          onClick={() => setPreviewMode('mobile')}
          className="fixed bottom-4 right-4 z-50 min-h-[42px] px-3.5 py-2 rounded-lg bg-[#0F1623]/95 backdrop-blur-md border border-slate-700 hover:border-blue-500/60 text-xs font-medium text-slate-100 shadow-xl inline-flex items-center gap-2 transition-colors"
        >
          <Smartphone className="w-4 h-4 text-blue-400" />
          <span>Mobile App Preview</span>
        </button>
      </div>
    );
  }

  // Default Preview Mode: Realistic Mobile Phone Chassis hosting /?view=app
  return (
    <div className="h-screen w-screen overflow-hidden bg-[#060911] text-slate-100 flex flex-col">
      {/* Preview Studio Control Bar */}
      <div className="h-13 shrink-0 border-b border-slate-800/80 bg-[#0B101B] px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-display text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap">
            TradeMaster AI
          </span>
          <span className="hidden sm:inline text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-xs text-slate-400 font-mono truncate">
            Mobile App View (390×844)
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton compact />

          <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setPreviewMode('mobile')}
              className="min-h-[32px] px-2.5 py-1 text-xs font-medium rounded bg-slate-800 text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5 text-blue-400" />
              <span>Mobile App</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('desktop')}
              className="min-h-[32px] px-2.5 py-1 text-xs font-medium rounded text-slate-400 hover:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop View</span>
            </button>
          </div>
        </div>
      </div>

      {/* Centered Responsive Phone Hardware Frame */}
      <div className="flex-1 flex items-center justify-center p-3 overflow-hidden relative">
        <div
          style={{
            width: `${PHONE_FRAME_WIDTH}px`,
            height: `${PHONE_FRAME_HEIGHT}px`,
            transform: `scale(${frameScale})`,
            transformOrigin: 'center center',
          }}
          className="relative shrink-0 rounded-[48px] p-[12px] bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 shadow-[0_24px_80px_rgba(0,0,0,0.75)] ring-1 ring-slate-600/50"
        >
          {/* Side hardware buttons */}
          <div className="absolute -left-[3px] top-28 w-[3px] h-10 rounded-l bg-slate-600" />
          <div className="absolute -left-[3px] top-44 w-[3px] h-14 rounded-l bg-slate-600" />
          <div className="absolute -left-[3px] top-62 w-[3px] h-14 rounded-l bg-slate-600" />
          <div className="absolute -right-[3px] top-36 w-[3px] h-20 rounded-r bg-slate-600" />

          {/* Inner OLED Screen (390 x 844) */}
          <div className="w-full h-full rounded-[36px] overflow-hidden bg-[#090D16] flex flex-col border border-slate-950">
            {/* Realistic Phone Status Strip + Camera Notch (keeps app header unobstructed) */}
            <div className="h-8 shrink-0 bg-[#0B101B] px-6 flex items-center justify-between text-[11px] font-mono text-slate-300 select-none border-b border-slate-900/60">
              <span className="font-semibold">9:41</span>
              <div className="w-24 h-4 rounded-full bg-black border border-slate-800/80 flex items-center justify-end pr-2">
                <div className="w-2 h-2 rounded-full bg-slate-800 ring-1 ring-slate-700" />
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <Wifi className="w-3 h-3" />
                <div className="w-5 h-2.5 rounded-[3px] border border-slate-400/70 p-[1.5px] flex items-center">
                  <div className="w-full h-full bg-emerald-400 rounded-[1px]" />
                </div>
              </div>
            </div>

            {/* Live Mobile App Viewport */}
            <iframe
              src="/?view=app"
              title="TradeMaster AI Mobile App"
              allow="microphone; camera; display-capture; autoplay; clipboard-write"
              className="w-full flex-1 border-0 bg-[#090D16]"
            />

            {/* Home Gesture Indicator */}
            <div className="h-4 shrink-0 bg-[#0B101B] flex items-center justify-center border-t border-slate-900/50">
              <div className="w-28 h-1 rounded-full bg-slate-600/80" />
            </div>
          </div>
        </div>
      </div>

      <OfflineIndicator />
    </div>
  );
};
