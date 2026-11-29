import React, { useEffect, useRef, useState } from 'react';
import { Upload, Sparkles, Image as ImageIcon, X } from 'lucide-react';
import type { ChartVisionAnalysis, LanguageMode } from '../types/trading.ts';

interface ChartVisionTabProps {
  language: LanguageMode;
}

export const ChartVisionTab: React.FC<ChartVisionTabProps> = ({ language }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/png');
  const [pairHint, setPairHint] = useState('');
  const [timeframeHint, setTimeframeHint] = useState('');
  const [style, setStyle] = useState<'Scalping' | 'Intraday' | 'Swing'>('Intraday');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ChartVisionAnalysis | null>(null);

  const loadFile = (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPG, or WebP screenshot.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Image size must be under 8MB.');
      return;
    }

    setError(null);
    setResult(null);
    setMimeType(file.type);

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        setImageBase64(dataUrl.slice(commaIdx + 1));
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) loadFile(blob);
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageBase64) {
      setError('Please upload or paste a chart screenshot first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          pairHint,
          timeframeHint,
          style,
          language,
        }),
      });
      const data = (await res.json()) as ChartVisionAnalysis & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to analyze chart screenshot');
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chart analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const clearImage = () => {
    setPreviewUrl(null);
    setImageBase64(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Upload & Context Form */}
      <div className="lg:col-span-5 bg-[#0F1623] border border-slate-800/90 rounded-lg p-5 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Chart Screenshot Analyzer</h2>
          <p className="text-xs text-slate-400 mt-1">
            {language === 'roman_urdu'
              ? 'TradingView, Binance ya MetaTrader ka chart screenshot upload ya paste (Ctrl+V) karein. AI price action, patterns aur Entry/SL/TP nikal kar dega.'
              : 'Upload or paste (Ctrl+V) any TradingView, Binance, or MetaTrader screenshot for instant AI technical structure & trade level extraction.'}
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) loadFile(f);
          }}
          className="hidden"
        />

        {!previewUrl ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) loadFile(f);
            }}
            className="border border-dashed border-slate-700 hover:border-blue-500/70 bg-[#090D16] rounded-lg p-8 text-center cursor-pointer transition-colors"
          >
            <Upload className="w-7 h-7 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-200">
              Drop chart screenshot here or click to browse
            </p>
            <p className="text-xs text-slate-500 mt-1">PNG, JPG, WebP up to 8MB · Supports Ctrl+V paste</p>
          </div>
        ) : (
          <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-[#090D16]">
            <img
              src={previewUrl}
              alt="Uploaded trading chart screenshot"
              className="w-full max-h-72 object-contain"
            />
            <button
              type="button"
              onClick={clearImage}
              title="Remove screenshot"
              className="absolute top-2.5 right-2.5 p-1.5 rounded-md bg-slate-900/90 border border-slate-700 text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleAnalyze} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Pair / Ticker (Optional)</label>
              <input
                type="text"
                value={pairHint}
                onChange={(e) => setPairHint(e.target.value)}
                placeholder="e.g. XAU/USD, BTC"
                className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Timeframe (Optional)</label>
              <input
                type="text"
                value={timeframeHint}
                onChange={(e) => setTimeframeHint(e.target.value)}
                placeholder="e.g. 15m, 4H, 1D"
                className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Trading Style</label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#090D16] border border-slate-800 rounded-md">
              {(['Scalping', 'Intraday', 'Swing'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStyle(s)}
                  className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    style === s ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !imageBase64}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold rounded-md transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? 'Reading Chart Structure...' : 'Analyze Chart Screenshot'}
          </button>
        </form>
      </div>

      {/* Right: Vision Output */}
      <div className="lg:col-span-7 bg-[#0F1623] border border-slate-800/90 rounded-lg p-5 min-h-[420px]">
        {!result && !loading && (
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center px-6">
            <ImageIcon className="w-8 h-8 text-slate-600 mb-3" />
            <h3 className="text-sm font-semibold text-slate-200">No Chart Analyzed Yet</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              {language === 'roman_urdu'
                ? 'Left side par apna chart screenshot upload karein aur AI say pattern, support/resistance, aur trade setup hasil karein.'
                : 'Upload a screenshot on the left to extract visible candlestick patterns, liquidity zones, and risk-managed trade parameters.'}
            </p>
          </div>
        )}

        {loading && (
          <div className="space-y-4 animate-pulse">
            <div className="h-8 bg-slate-800/60 rounded w-1/2" />
            <div className="grid grid-cols-3 gap-3">
              <div className="h-20 bg-slate-800/50 rounded" />
              <div className="h-20 bg-slate-800/50 rounded" />
              <div className="h-20 bg-slate-800/50 rounded" />
            </div>
            <div className="h-36 bg-slate-800/50 rounded" />
          </div>
        )}

        {result && !loading && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
              <div>
                <h3 className="text-base font-semibold text-slate-100">
                  {result.detectedAsset} · {result.detectedTimeframe}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pattern: <span className="text-slate-200">{result.patternIdentified}</span>
                  {' · '}
                  Confidence: <span className="text-slate-200">{result.confidence}</span>
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded border text-xs font-bold ${
                  result.bias === 'LONG'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : result.bias === 'SHORT'
                      ? 'bg-red-500/10 border-red-500/30 text-red-400'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                }`}
              >
                {result.bias} · R:R {result.riskReward}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-800/80 border border-slate-800 rounded-md overflow-hidden">
              <div className="bg-[#0B101B] p-3.5">
                <div className="text-[11px] text-slate-400 mb-1">Entry Zone</div>
                <div className="text-sm font-mono font-semibold text-blue-400">{result.entryZone}</div>
              </div>
              <div className="bg-[#0B101B] p-3.5">
                <div className="text-[11px] text-slate-400 mb-1">Stop Loss</div>
                <div className="text-sm font-mono font-semibold text-red-400">{result.stopLoss}</div>
              </div>
              <div className="bg-[#0B101B] p-3.5">
                <div className="text-[11px] text-slate-400 mb-1">Take Profits</div>
                <div className="text-sm font-mono font-semibold text-emerald-400">
                  {result.takeProfits.join(' / ') || '—'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-md bg-[#0B101B] border border-slate-800/80">
                <div className="text-xs font-semibold text-emerald-400 mb-1.5">Support Levels</div>
                <div className="text-xs font-mono text-slate-200 space-y-1">
                  {result.supportLevels.map((lvl, idx) => (
                    <div key={idx}>{lvl}</div>
                  ))}
                </div>
              </div>
              <div className="p-3.5 rounded-md bg-[#0B101B] border border-slate-800/80">
                <div className="text-xs font-semibold text-red-400 mb-1.5">Resistance Levels</div>
                <div className="text-xs font-mono text-slate-200 space-y-1">
                  {result.resistanceLevels.map((lvl, idx) => (
                    <div key={idx}>{lvl}</div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-300">Technical Breakdown</h4>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                {result.detailedBreakdown}
              </p>
            </div>

            <div className="p-3.5 rounded-md bg-amber-500/5 border border-amber-500/20 text-xs text-amber-200/90 leading-relaxed">
              <strong className="font-semibold">Risk Note:</strong> {result.riskWarning}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
