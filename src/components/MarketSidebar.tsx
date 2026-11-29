import React, { useState } from 'react';
import { Search, RefreshCw } from 'lucide-react';
import { DEFAULT_INSTRUMENTS } from '../data/instruments.ts';
import type { AssetCategory, MarketInstrument } from '../types/trading.ts';
import { formatPrice } from '../utils/format.ts';

interface MarketSidebarProps {
  selectedSymbol: string;
  quotes: Record<string, { price: number; change24hPct: number }>;
  quotesLoading: boolean;
  onSelectSymbol: (symbol: string) => void;
  onRefreshQuotes: () => void;
}

export const MarketSidebar: React.FC<MarketSidebarProps> = ({
  selectedSymbol,
  quotes,
  quotesLoading,
  onSelectSymbol,
  onRefreshQuotes,
}) => {
  const [filter, setFilter] = useState<'all' | AssetCategory>('all');
  const [query, setQuery] = useState('');

  const filtered = DEFAULT_INSTRUMENTS.filter((item) => {
    const matchesCat = filter === 'all' || item.category === filter;
    const q = query.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.symbol.toLowerCase().includes(q) ||
      item.displaySymbol.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleaned) return;
    const match = DEFAULT_INSTRUMENTS.find(
      (i) => i.symbol === cleaned || i.displaySymbol.replace('/', '') === cleaned,
    );
    onSelectSymbol(match ? match.symbol : cleaned);
  };

  const categories: Array<{ id: 'all' | AssetCategory; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'crypto', label: 'Crypto' },
    { id: 'commodities', label: 'Gold/Oil' },
    { id: 'forex', label: 'Forex' },
    { id: 'stocks', label: 'Stocks' },
  ];

  return (
    <aside className="bg-[#0F1623] border border-slate-800/90 rounded-lg flex flex-col overflow-hidden h-full">
      <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">Market Watchlist</h2>
        <button
          type="button"
          onClick={onRefreshQuotes}
          disabled={quotesLoading}
          title="Refresh live watchlist quotes"
          className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${quotesLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Search / Custom Ticker */}
      <form onSubmit={handleCustomSubmit} className="p-3 border-b border-slate-800/80 space-y-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or enter ticker (e.g. BTCUSDT, MSFT)"
            className="w-full bg-[#090D16] border border-slate-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                filter === cat.id
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </form>

      {/* Instrument List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
        {filtered.map((item: MarketInstrument) => {
          const quote = quotes[item.symbol];
          const isSelected = selectedSymbol === item.symbol;
          const pct = quote?.change24hPct ?? 0;
          const isPos = pct >= 0;

          return (
            <button
              key={item.symbol}
              type="button"
              onClick={() => onSelectSymbol(item.symbol)}
              className={`w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                isSelected
                  ? 'bg-blue-600/12 text-slate-100'
                  : 'hover:bg-slate-800/40 text-slate-300'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100 truncate">
                  {item.displaySymbol}
                </div>
                <div className="text-[11px] text-slate-400 truncate">{item.name}</div>
              </div>

              <div className="text-right font-mono shrink-0">
                <div className="text-xs font-medium text-slate-100">
                  {quote ? formatPrice(quote.price, item.symbol) : '—'}
                </div>
                <div
                  className={`text-[11px] ${
                    !quote
                      ? 'text-slate-500'
                      : isPos
                        ? 'text-emerald-400'
                        : 'text-red-400'
                  }`}
                >
                  {quote ? `${isPos ? '+' : ''}${pct.toFixed(2)}%` : '—'}
                </div>
              </div>
            </button>
          );
        })}

        {query.trim() && !filtered.some((f) => f.symbol === query.trim().toUpperCase()) && (
          <button
            type="button"
            onClick={() => onSelectSymbol(query.trim().toUpperCase())}
            className="w-full px-4 py-3 text-left text-xs text-blue-400 hover:bg-slate-800/40 transition-colors"
          >
            Load custom ticker &ldquo;{query.trim().toUpperCase()}&rdquo;
          </button>
        )}
      </div>
    </aside>
  );
};
