import React, { useState } from 'react';
import { Check, Copy, Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) return null;

  const appUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?view=app`
      : 'https://trademaster.app';

  const handleClick = async () => {
    if (canInstall) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard fallback not needed
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
          compact
            ? 'min-h-[34px] px-2.5 py-1 text-xs bg-[#0F1623] border-slate-700 text-slate-200 hover:border-blue-500/60 hover:text-white'
            : 'min-h-[38px] px-3 py-1.5 text-xs bg-[#0F1623] border-slate-700 text-slate-200 hover:border-blue-500/60 hover:text-white'
        }`}
      >
        <Download className="w-3.5 h-3.5 text-blue-400" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Install TradeMaster AI Mobile App"
        >
          <div className="w-full max-w-md bg-[#0F1623] border border-slate-800 rounded-xl shadow-2xl overflow-hidden text-left">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
                  <Smartphone className="w-4 h-4 text-blue-400" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Install TradeMaster AI on Phone
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Standalone Mobile App (PWA)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-400 hover:text-white rounded-md"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-300 leading-relaxed">
              {isIOS ? (
                <div className="space-y-3">
                  <p className="text-slate-200 font-medium">
                    iPhone / iPad Safari Steps:
                  </p>
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#090D16] border border-slate-800">
                    <Share className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                    <span>
                      1. Safari ke bottom bar mein <strong className="text-slate-100">Share</strong> icon tap karein.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#090D16] border border-slate-800">
                    <PlusSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      2. Niche scroll karke <strong className="text-slate-100">Add to Home Screen</strong> select karein aur <strong className="text-slate-100">Add</strong> dabayein.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-slate-200">
                    Apne mobile par isay real app ki tarah install karne ke liye:
                  </p>
                  <div className="p-3 rounded-lg bg-[#090D16] border border-slate-800 space-y-1.5">
                    <div className="font-semibold text-slate-100">Android (Chrome)</div>
                    <p className="text-slate-400">
                      App link mobile Chrome mein kholen, top-right <strong className="text-slate-200">⋮ Menu</strong> dabayein aur <strong className="text-slate-200">Install app / Add to Home screen</strong> select karein.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#090D16] border border-slate-800 space-y-1.5">
                    <div className="font-semibold text-slate-100">iPhone / iPad (Safari)</div>
                    <p className="text-slate-400">
                      Safari mein link kholen, <strong className="text-slate-200">Share</strong> icon tap karein aur <strong className="text-slate-200">Add to Home Screen</strong> dabayein.
                    </p>
                  </div>
                </div>
              )}

              <div className="pt-1">
                <div className="text-[11px] text-slate-400 mb-1.5">
                  Direct App URL (mobile browser mein open karne ke liye):
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={appUrl}
                    className="flex-1 min-w-0 px-3 py-2 text-[11px] font-mono bg-[#090D16] border border-slate-800 rounded-md text-slate-300 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
