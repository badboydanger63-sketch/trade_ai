import React from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  ChevronDown,
  Mic,
  Radar,
  TrendingUp,
} from 'lucide-react';
import { DEFAULT_INSTRUMENTS } from '../data/instruments.ts';
import type { LanguageMode, MarketSnapshot } from '../types/trading.ts';
import { formatCompactNumber, formatPrice } from '../utils/format.ts';

interface MarketHeroCardProps {
  snapshot: MarketSnapshot;
  quotes: Record<string, { price: number; change24hPct: number }>;
  selectedSymbol: string;
  language: LanguageMode;
  aiLoading: boolean;
  onSelectSymbol: (symbol: string) => void;
  onOpenWatchlist: () => void;
  onRunAiAnalysis: () => void;
  onNavigateTab: (tab: 'screener' | 'strategist' | 'risk') => void;
}

const FEATURED_SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'SOLUSDT',
  'GC=F',
  'EURUSD=X',
  'NVDA',
  'AAPL',
];

export const MarketHeroCard: React.FC<MarketHeroCardProps> = ({
  snapshot,
  quotes,
  selectedSymbol,
  language,
  aiLoading,
  onSelectSymbol,
  onOpenWatchlist,
  onRunAiAnalysis,
  onNavigateTab,
}) => {
  const isUp = snapshot.change24hPct >= 0;
  const isUrdu = language === 'roman_urdu';

  // Compute live 24h range ratio (0..100%)
  const span = snapshot.high24h - snapshot.low24h;
  const rangePct =
    span > 0
      ? Math.max(0, Math.min(100, ((snapshot.price - snapshot.low24h) / span) * 100))
      : 50;

  // Build real inline SVG sparkline from the latest 36 candle closes
  const sparkCloses = snapshot.candles.slice(-36).map((c) => c.close);
  const sparkMin = Math.min(...sparkCloses);
  const sparkMax = Math.max(...sparkCloses);
  const sparkSpan = Math.max(sparkMax - sparkMin, snapshot.price * 0.0005);

  const svgW = 140;
  const svgH = 44;
  const sparkPoints = sparkCloses
    .map((val, idx) => {
      const x = sparkCloses.length > 1 ? (idx / (sparkCloses.length - 1)) * svgW : svgW / 2;
      const y = svgH - 4 - ((val - sparkMin) / sparkSpan) * (svgH - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    sparkCloses.length > 1
      ? `M 0,${svgH} L ${sparkPoints.replace(/ /g, ' L ')} L ${svgW},${svgH} Z`
      : '';

  const strokeColor = isUp ? '#10B981' : '#EF4444';
  const gradientId = `spark-grad-${snapshot.symbol.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className="space-y-3">
      {/* Horizontal Quick Asset Switcher Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {FEATURED_SYMBOLS.map((sym) => {
          const inst = DEFAULT_INSTRUMENTS.find((i) => i.symbol === sym);
          if (!inst) return null;
          const q = quotes[sym];
          const active = selectedSymbol === sym;
          const up = (q?.change24hPct ?? 0) >= 0;
          return (
            <button
              key={sym}
              type="button"
              onClick={() => onSelectSymbol(sym)}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-left shrink-0 transition-colors flex items-center gap-2.5 ${
                active
                  ? 'bg-blue-600/15 border-blue-500/60 text-slate-100'
                  : 'bg-[#0F1623] border-slate-800/90 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div>
                <div className="text-xs font-semibold leading-tight whitespace-nowrap">
                  {inst.displaySymbol}
                </div>
                <div className="text-[11px] font-mono text-slate-400 leading-tight mt-0.5 whitespace-nowrap">
                  {q ? formatPrice(q.price, sym) : inst.category}
                </div>
              </div>
              {q && (
                <span
                  className={`text-[11px] font-mono font-medium whitespace-nowrap ${
                    up ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {up ? '+' : ''}
                  {q.change24hPct.toFixed(1)}%
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenWatchlist}
          className="lg:hidden min-h-[44px] px-3 py-1.5 rounded-xl bg-[#0F1623] border border-slate-800 hover:border-slate-700 text-xs font-medium text-blue-400 inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          <span>All Pairs</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Primary Hero Instrument Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0F1623] border border-slate-800/90 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="capitalize">{snapshot.category}</span>
              <span aria-hidden="true">·</span>
              <span>{snapshot.source}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{snapshot.timeframe.toUpperCase()}</span>
            </div>

            <div className="flex items-baseline gap-2 flex-wrap">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-100 tracking-tight">
                {snapshot.displaySymbol}
              </h1>
              <span className="text-xs sm:text-sm text-slate-400">{snapshot.name}</span>
            </div>

            <div className="flex items-baseline gap-3 pt-0.5 font-mono">
              <span className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
                {formatPrice(snapshot.price, snapshot.symbol)}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 text-xs sm:text-sm font-semibold ${
                  isUp ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {isUp ? (
                  <ArrowUpRight className="w-4 h-4" />
                ) : (
                  <ArrowDownRight className="w-4 h-4" />
                )}
                {isUp ? '+' : ''}
                {snapshot.change24hPct.toFixed(2)}%
              </span>
            </div>
          </div>

          {/* Live Inline Sparkline */}
          <div className="flex flex-col items-end gap-1 shrink-0">
            <svg
              width={svgW}
              height={svgH}
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="overflow-visible"
              aria-label="Recent price trajectory"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
                </linearGradient>
              </defs>
              {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
              {sparkPoints && (
                <polyline
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sparkPoints}
                />
              )}
            </svg>
            <span className="text-[11px] font-mono text-slate-500">
              Vol {formatCompactNumber(snapshot.volume24h)}
            </span>
          </div>
        </div>

        {/* 24h Low-to-High Price Position Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>24h Low {formatPrice(snapshot.low24h, snapshot.symbol)}</span>
            <span className="text-slate-500">Day Range ({rangePct.toFixed(0)}%)</span>
            <span>24h High {formatPrice(snapshot.high24h, snapshot.symbol)}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden relative">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isUp ? 'bg-emerald-500/80' : 'bg-red-500/80'
              }`}
              style={{ width: `${Math.max(4, rangePct)}%` }}
            />
          </div>
        </div>

        {/* 4 Fast Action Shortcuts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <button
            type="button"
            onClick={onRunAiAnalysis}
            disabled={aiLoading}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{aiLoading ? (isUrdu ? 'Scan Ho Raha...' : 'Analyzing...') : (isUrdu ? 'AI Setup Lein' : 'AI Trade Setup')}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('strategist')}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#090D16] border border-slate-800 hover:border-slate-700 text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Mic className="w-3.5 h-3.5 text-blue-400" />
            <span>{isUrdu ? 'Voice & Screen' : 'Live Copilot'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('screener')}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#090D16] border border-slate-800 hover:border-slate-700 text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Radar className="w-3.5 h-3.5 text-amber-400" />
            <span>{isUrdu ? 'Top Signals' : 'Screener'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('risk')}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#090D16] border border-slate-800 hover:border-slate-700 text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Calculator className="w-3.5 h-3.5 text-emerald-400" />
            <span>{isUrdu ? 'Sim & Risk' : 'Paper & Risk'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
