import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BookmarkPlus,
  Calculator,
  ExternalLink,
  Minus,
  Sparkles,
} from 'lucide-react';
import type { AITradeSetup, LanguageMode, MarketSnapshot } from '../types/trading.ts';
import { formatPrice } from '../utils/format.ts';

interface AIAnalysisPanelProps {
  snapshot: MarketSnapshot;
  setup: AITradeSetup | null;
  loading: boolean;
  error: string | null;
  language: LanguageMode;
  onRunAnalysis: (focusNote: string) => void;
  onSendToRiskCalc: (setup: AITradeSetup) => void;
  onSaveToJournal: (setup: AITradeSetup) => void;
  onPaperTrade: (setup: AITradeSetup) => void;
}

export const AIAnalysisPanel: React.FC<AIAnalysisPanelProps> = ({
  snapshot,
  setup,
  loading,
  error,
  language,
  onRunAnalysis,
  onSendToRiskCalc,
  onSaveToJournal,
  onPaperTrade,
}) => {
  const [focusNote, setFocusNote] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = () => {
    if (!setup) return;
    onSaveToJournal(setup);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const biasStyles = (bias: AITradeSetup['bias']) => {
    if (bias === 'LONG') {
      return {
        text: 'text-emerald-400',
        bg: 'bg-emerald-500/10 border-emerald-500/30',
        Icon: ArrowUpRight,
        label: 'LONG BIAS (BUY)',
      };
    }
    if (bias === 'SHORT') {
      return {
        text: 'text-red-400',
        bg: 'bg-red-500/10 border-red-500/30',
        Icon: ArrowDownRight,
        label: 'SHORT BIAS (SELL)',
      };
    }
    return {
      text: 'text-amber-400',
      bg: 'bg-amber-500/10 border-amber-500/30',
      Icon: Minus,
      label: 'WAIT FOR CONFIRMATION',
    };
  };

  return (
    <section className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
      {/* Panel Header */}
      <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            AI Market Analysis &amp; Trade Setup
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {snapshot.displaySymbol} · {snapshot.timeframe.toUpperCase()} · Live Technicals &amp; News Grounding
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunAnalysis(focusNote);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={focusNote}
            onChange={(e) => setFocusNote(e.target.value)}
            placeholder={
              language === 'roman_urdu'
                ? 'Khas sawal (jaise: breakout ya pullback?)'
                : 'Optional focus (e.g. breakout levels, scalp setup)'
            }
            className="w-56 sm:w-64 bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading ? 'Analyzing Market...' : 'Run AI Analysis'}
          </button>
        </form>
      </div>

      {/* Error State */}
      {error && (
        <div className="m-5 p-4 rounded-md bg-red-500/10 border border-red-500/30 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !setup && (
        <div className="p-5 space-y-4 animate-pulse">
          <div className="h-10 bg-slate-800/60 rounded w-1/3" />
          <div className="h-20 bg-slate-800/50 rounded" />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-16 bg-slate-800/50 rounded" />
            ))}
          </div>
        </div>
      )}

      {/* Volatility & Anti-FOMO Discipline Banner */}
      {snapshot.indicators.volatilityRegime && snapshot.indicators.volatilityRegime !== 'Calm' && (
        <div
          className={`mx-5 mt-4 p-3.5 rounded-md border text-xs flex items-start gap-2.5 ${
            snapshot.indicators.volatilityRegime === 'Turbulent'
              ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
              : 'bg-blue-500/10 border-blue-500/30 text-blue-200'
          }`}
        >
          <span className="font-mono font-bold shrink-0">
            {snapshot.indicators.volatilityRegime === 'Turbulent' ? 'VOLATILITY GUARD' : 'ACTIVE MOVE'}
          </span>
          <span className="leading-relaxed">
            {language === 'roman_urdu' && snapshot.indicators.volatilityRegime === 'Turbulent'
              ? `Market mein achanak halchal hai (${snapshot.indicators.spikeRatio ?? ''}x ATR) — FOMO ya jaldi mein trade na lein, candle close aur retest ka sukoon se intezar karein.`
              : snapshot.indicators.turbulenceReason}
          </span>
        </div>
      )}

      {/* Empty State */}
      {!loading && !setup && !error && (
        <div className="p-8 text-center space-y-3">
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            {language === 'roman_urdu'
              ? `${snapshot.displaySymbol} ke live candles, EMA, RSI, MACD aur taza market news ki bunyad par mukammal Entry, Stop Loss aur Take Profit plan hasil karne ke liye "Run AI Analysis" dabayein.`
              : `Click "Run AI Analysis" to evaluate ${snapshot.displaySymbol} using live OHLCV candles, EMA 20/50, RSI(14), MACD, ATR volatility, and real-time market news.`}
          </p>
          <button
            type="button"
            onClick={() => onRunAnalysis(focusNote)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-md transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Analyze {snapshot.displaySymbol} Now
          </button>
        </div>
      )}

      {/* Populated Analysis Result */}
      {setup && (
        <div className="p-5 space-y-5">
          {/* Top Bias & Actions Row */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-3">
                {(() => {
                  const s = biasStyles(setup.bias);
                  const Icon = s.Icon;
                  return (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded border text-xs font-bold tracking-wide ${s.bg} ${s.text}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {s.label}
                    </span>
                  );
                })()}
                <span className="text-xs text-slate-400">
                  Confidence: <span className="text-slate-200 font-medium">{setup.confidence}</span>
                  {' · '}
                  Structure: <span className="text-slate-200 font-medium">{setup.marketStructure}</span>
                  {' · '}
                  R:R <span className="text-blue-400 font-mono font-semibold">{setup.riskRewardRatio}</span>
                </span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed max-w-4xl">
                {setup.summary}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onPaperTrade(setup)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Paper Trade
              </button>
              <button
                type="button"
                onClick={() => onSendToRiskCalc(setup)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Calculator className="w-3.5 h-3.5" />
                Send to Risk Calc
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                {savedNotice ? 'Saved to Journal' : 'Save to Journal'}
              </button>
            </div>
          </div>

          {/* Key Price Levels Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px bg-slate-800/80 border border-slate-800/90 rounded-md overflow-hidden">
            <div className="bg-[#0B101B] p-3.5">
              <div className="text-[11px] text-slate-400 mb-1">Entry Zone</div>
              <div className="text-sm font-mono font-semibold text-blue-400">
                {formatPrice(setup.entryLow, snapshot.symbol)} – {formatPrice(setup.entryHigh, snapshot.symbol)}
              </div>
            </div>
            <div className="bg-[#0B101B] p-3.5">
              <div className="text-[11px] text-slate-400 mb-1">Stop Loss (Invalidation)</div>
              <div className="text-sm font-mono font-semibold text-red-400">
                {formatPrice(setup.stopLoss, snapshot.symbol)}
              </div>
            </div>
            <div className="bg-[#0B101B] p-3.5">
              <div className="text-[11px] text-slate-400 mb-1">Take Profit 1</div>
              <div className="text-sm font-mono font-semibold text-emerald-400">
                {formatPrice(setup.takeProfit1, snapshot.symbol)}
              </div>
            </div>
            <div className="bg-[#0B101B] p-3.5">
              <div className="text-[11px] text-slate-400 mb-1">Take Profit 2</div>
              <div className="text-sm font-mono font-semibold text-emerald-400">
                {formatPrice(setup.takeProfit2, snapshot.symbol)}
              </div>
            </div>
            <div className="bg-[#0B101B] p-3.5 col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-400 mb-1">Take Profit 3</div>
              <div className="text-sm font-mono font-semibold text-emerald-400">
                {formatPrice(setup.takeProfit3, snapshot.symbol)}
              </div>
            </div>
          </div>

          {/* Confluence Drivers + News/Invalidation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-300">Technical &amp; Structural Confluence</h3>
              <ul className="space-y-2">
                {setup.keyDrivers.map((driver, idx) => (
                  <li key={idx} className="text-xs text-slate-300 leading-relaxed flex gap-2.5">
                    <span className="font-mono text-slate-500 shrink-0">0{idx + 1}.</span>
                    <span>{driver}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-1">Invalidation Rule</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{setup.invalidationCondition}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-1">Macro Catalysts &amp; News</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{setup.catalystsAndNews}</p>
              </div>
              {setup.sources.length > 0 && (
                <div className="pt-1">
                  <div className="text-[11px] text-slate-400 mb-1.5">Referenced Market Sources</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {setup.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 hover:underline truncate max-w-[240px]"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800/80 text-[11px] text-slate-500">
            Educational decision support only — not financial advice. Always verify spreads, liquidity, and use strict position sizing.
          </div>
        </div>
      )}
    </section>
  );
};
