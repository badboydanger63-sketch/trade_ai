import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, ExternalLink, RefreshCw } from 'lucide-react';
import type { EconomicEvent, GroundingSource, LanguageMode } from '../types/trading.ts';

interface EconomicCalendarPanelProps {
  language: LanguageMode;
}

export const EconomicCalendarPanel: React.FC<EconomicCalendarPanelProps> = ({ language }) => {
  const [marketSummary, setMarketSummary] = useState('');
  const [events, setEvents] = useState<EconomicEvent[]>([]);
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language }),
      });
      const data = (await res.json()) as {
        marketSummary?: string;
        events?: EconomicEvent[];
        sources?: GroundingSource[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load economic calendar');
      }
      setMarketSummary(data.marketSummary || '');
      setEvents(data.events || []);
      setSources(data.sources || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calendar fetch failed');
    } finally {
      setLoading(false);
    }
  }, [language]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  return (
    <div className="space-y-4">
      <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Economic Calendar &amp; High-Impact Catalysts
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {language === 'roman_urdu'
              ? 'CPI, FOMC, NFP aur central bank news events jin ki wajah se Gold, Forex aur Crypto mein tez volatility aati hai.'
              : 'Live macro schedule & catalysts retrieved via Google Search so you avoid surprise volatility spikes.'}
          </p>
        </div>

        <button
          type="button"
          onClick={loadCalendar}
          disabled={loading}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Scanning News...' : 'Refresh Calendar'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && events.length === 0 && (
        <div className="space-y-3 animate-pulse">
          <div className="h-20 bg-[#0F1623] border border-slate-800 rounded-lg" />
          <div className="h-24 bg-[#0F1623] border border-slate-800 rounded-lg" />
          <div className="h-24 bg-[#0F1623] border border-slate-800 rounded-lg" />
        </div>
      )}

      {marketSummary && (
        <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-4 text-sm text-slate-200 leading-relaxed">
          {marketSummary}
        </div>
      )}

      {events.length > 0 && (
        <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg divide-y divide-slate-800/70 overflow-hidden">
          {events.map((ev, idx) => (
            <div key={idx} className="p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <h3 className="text-sm font-semibold text-slate-100">{ev.title}</h3>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    ev.impact === 'High'
                      ? 'text-red-400'
                      : ev.impact === 'Medium'
                        ? 'text-amber-400'
                        : 'text-slate-400'
                  }`}
                >
                  {ev.impact} Impact
                </span>
              </div>

              <div className="text-xs text-slate-400">
                <span>{ev.currencyOrRegion}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono text-slate-300">{ev.timing}</span>
                <span aria-hidden="true"> · </span>
                <span>Affects: {ev.affectedAssets}</span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{ev.tradingNote}</p>
            </div>
          ))}
        </div>
      )}

      {sources.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-1">
          {sources.map((src, i) => (
            <a
              key={i}
              href={src.uri}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:underline max-w-[240px]"
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              <span className="truncate">{src.title}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
};
