import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { MTFConfluenceResponse, Timeframe } from '../types/trading.ts';

interface MTFConfluenceBarProps {
  mtf: MTFConfluenceResponse | null;
  loading: boolean;
  activeTimeframe: Timeframe;
  onSelectTimeframe: (tf: Timeframe) => void;
  onRefresh: () => void;
}

export const MTFConfluenceBar: React.FC<MTFConfluenceBarProps> = ({
  mtf,
  loading,
  activeTimeframe,
  onSelectTimeframe,
  onRefresh,
}) => {
  return (
    <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-xs font-semibold text-slate-200">
            Multi-Timeframe Confluence
          </h2>
          {mtf && (
            <span
              className={`text-xs font-medium ${
                mtf.overallBias === 'Bullish'
                  ? 'text-emerald-400'
                  : mtf.overallBias === 'Bearish'
                    ? 'text-red-400'
                    : 'text-amber-400'
              }`}
            >
              · {mtf.overallBias} Alignment ({Math.max(mtf.bullishCount, mtf.bearishCount)}/{mtf.timeframes.length})
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title="Refresh multi-timeframe alignment"
          className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-200 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Scan TFs</span>
        </button>
      </div>

      {loading && !mtf ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 bg-slate-800/50 rounded-md" />
          ))}
        </div>
      ) : mtf ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {mtf.timeframes.map((tf) => {
            const isActive = tf.timeframe === activeTimeframe;
            const biasColor =
              tf.trendBias === 'Bullish'
                ? 'text-emerald-400'
                : tf.trendBias === 'Bearish'
                  ? 'text-red-400'
                  : 'text-amber-400';

            return (
              <button
                key={tf.timeframe}
                type="button"
                onClick={() => onSelectTimeframe(tf.timeframe)}
                className={`min-h-[48px] px-3 py-2 rounded-md border text-left transition-colors ${
                  isActive
                    ? 'bg-blue-600/12 border-blue-500/50'
                    : 'bg-[#090D16] border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-slate-100">
                    {tf.timeframe.toUpperCase()}
                  </span>
                  <span className={`text-[11px] font-semibold ${biasColor}`}>
                    {tf.trendBias}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>RSI {tf.rsi14 !== null ? tf.rsi14.toFixed(1) : '—'}</span>
                  <span>
                    {tf.macdBullish === null
                      ? 'MACD —'
                      : tf.macdBullish
                        ? 'MACD +'
                        : 'MACD -'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-slate-500">Multi-timeframe alignment unavailable for this ticker.</p>
      )}
    </div>
  );
};
