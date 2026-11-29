import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { EconomicCalendarPanel } from './EconomicCalendarPanel.tsx';
import type { AssetCategory, LanguageMode, ScreenerRow, Timeframe } from '../types/trading.ts';
import { formatPrice } from '../utils/format.ts';

interface MarketScreenerTabProps {
  language: LanguageMode;
  onSelectInstrument: (symbol: string, timeframe: Timeframe) => void;
}

export const MarketScreenerTab: React.FC<MarketScreenerTabProps> = ({
  language,
  onSelectInstrument,
}) => {
  const [subView, setSubView] = useState<'screener' | 'calendar'>('screener');
  const [timeframe, setTimeframe] = useState<Timeframe>('1h');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AssetCategory>('all');
  const [rows, setRows] = useState<ScreenerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runScan = useCallback(async (tf: Timeframe) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/market/screener?timeframe=${encodeURIComponent(tf)}`);
      const data = (await res.json()) as { rows?: ScreenerRow[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to scan markets');
      }
      setRows(data.rows || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Screener scan failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runScan(timeframe);
  }, [timeframe, runScan]);

  const filtered = rows.filter(
    (r) => categoryFilter === 'all' || r.category === categoryFilter,
  );

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 p-1 bg-[#0F1623] border border-slate-800 rounded-md">
        <button
          type="button"
          onClick={() => setSubView('screener')}
          className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
            subView === 'screener'
              ? 'bg-slate-800 text-slate-100'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Opportunity Screener
        </button>
        <button
          type="button"
          onClick={() => setSubView('calendar')}
          className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
            subView === 'calendar'
              ? 'bg-slate-800 text-slate-100'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Economic Calendar &amp; News
        </button>
      </div>

      {subView === 'calendar' ? (
        <EconomicCalendarPanel language={language} />
      ) : (
        <>
          <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Market Opportunity Screener
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'roman_urdu'
                ? 'Live scan jo batata hai ke is waqt Crypto, Gold, Forex aur Stocks mein kis pair par sabse mazboot trend ya breakout setup ban raha hai.'
                : 'Live multi-asset technical scan ranking pairs by EMA alignment, MACD momentum, and RSI extremes.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
              {(['15m', '1h', '4h', '1d'] as Timeframe[]).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`min-h-[36px] px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors ${
                    timeframe === tf
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tf.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => runScan(timeframe)}
              disabled={loading}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded-md transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Rescan</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: 'All Markets' },
              { id: 'crypto', label: 'Crypto' },
              { id: 'commodities', label: 'Gold & Oil' },
              { id: 'forex', label: 'Forex' },
              { id: 'stocks', label: 'Stocks' },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat.id
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200 bg-[#090D16]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="space-y-2 animate-pulse">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-14 bg-[#0F1623] border border-slate-800 rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-[11px] font-medium text-slate-400 bg-[#0B101B]">
                  <th className="py-3 px-4">Asset</th>
                  <th className="py-3 px-4 text-right">Live Price</th>
                  <th className="py-3 px-4 text-right">24h Change</th>
                  <th className="py-3 px-4">EMA Trend</th>
                  <th className="py-3 px-4 text-right">RSI (14)</th>
                  <th className="py-3 px-4">MACD</th>
                  <th className="py-3 px-4">Detected Setup</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {filtered.map((row) => {
                  const isUp = row.change24hPct >= 0;
                  return (
                    <tr
                      key={row.symbol}
                      onClick={() => onSelectInstrument(row.symbol, timeframe)}
                      className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-100">{row.displaySymbol}</div>
                        <div className="text-[11px] text-slate-400">{row.name}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-100">
                        {formatPrice(row.price, row.symbol)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-medium ${
                          isUp ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {isUp ? '+' : ''}
                        {row.change24hPct.toFixed(2)}%
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            row.trendBias === 'Bullish'
                              ? 'text-emerald-400'
                              : row.trendBias === 'Bearish'
                                ? 'text-red-400'
                                : 'text-amber-400'
                          }`}
                        >
                          {row.trendBias}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-200">
                        {row.rsi14 !== null ? row.rsi14.toFixed(1) : '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-300">{row.macdState}</td>
                      <td className="py-3 px-4">
                        <span className="text-slate-100 font-medium">{row.setupLabel}</span>
                        <span className="text-slate-500"> · {row.signalStrength}</span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectInstrument(row.symbol, timeframe);
                          }}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded transition-colors whitespace-nowrap"
                        >
                          Open Chart
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Touch List Rows */}
          <div className="md:hidden divide-y divide-slate-800/70">
            {filtered.map((row) => {
              const isUp = row.change24hPct >= 0;
              return (
                <button
                  key={row.symbol}
                  type="button"
                  onClick={() => onSelectInstrument(row.symbol, timeframe)}
                  className="w-full p-4 text-left hover:bg-slate-800/40 active:bg-slate-800/60 transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-semibold text-slate-100">
                        {row.displaySymbol}
                      </span>
                      <span className="text-xs text-slate-400 ml-2">{row.name}</span>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-sm font-semibold text-slate-100">
                        {formatPrice(row.price, row.symbol)}
                      </div>
                      <div
                        className={`inline-flex items-center text-xs ${
                          isUp ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {isUp ? (
                          <ArrowUpRight className="w-3 h-3" />
                        ) : (
                          <ArrowDownRight className="w-3 h-3" />
                        )}
                        {isUp ? '+' : ''}
                        {row.change24hPct.toFixed(2)}%
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300">
                      <span
                        className={
                          row.trendBias === 'Bullish'
                            ? 'text-emerald-400 font-semibold'
                            : row.trendBias === 'Bearish'
                              ? 'text-red-400 font-semibold'
                              : 'text-amber-400 font-semibold'
                        }
                      >
                        {row.trendBias}
                      </span>
                      {' · '}
                      {row.setupLabel}
                    </span>
                    <span className="font-mono text-slate-400">
                      RSI {row.rsi14 !== null ? row.rsi14.toFixed(1) : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
