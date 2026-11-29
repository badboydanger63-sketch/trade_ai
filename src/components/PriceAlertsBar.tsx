import React, { useState } from 'react';
import { Bell, Trash2 } from 'lucide-react';
import type { LanguageMode, MarketSnapshot, PriceAlert } from '../types/trading.ts';
import { formatPrice } from '../utils/format.ts';

interface PriceAlertsBarProps {
  snapshot: MarketSnapshot;
  alerts: PriceAlert[];
  language: LanguageMode;
  onAddAlert: (alert: Omit<PriceAlert, 'id' | 'triggered' | 'createdAt'>) => void;
  onDeleteAlert: (id: string) => void;
}

export const PriceAlertsBar: React.FC<PriceAlertsBarProps> = ({
  snapshot,
  alerts,
  language,
  onAddAlert,
  onDeleteAlert,
}) => {
  const [targetPrice, setTargetPrice] = useState('');
  const [condition, setCondition] = useState<'above' | 'below'>('above');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(targetPrice);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    onAddAlert({
      symbol: snapshot.symbol,
      displaySymbol: snapshot.displaySymbol,
      condition,
      targetPrice: numeric,
    });
    setTargetPrice('');
  };

  const symbolAlerts = alerts.filter((a) => a.symbol === snapshot.symbol);

  return (
    <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="w-3.5 h-3.5 text-amber-400" />
          <h3 className="text-xs font-semibold text-slate-200">
            Price Alerts · {snapshot.displaySymbol}
          </h3>
        </div>
        <span className="text-[11px] text-slate-400">
          {language === 'roman_urdu'
            ? 'Target price hit hone par sound & screen alert milega'
            : 'Triggers sound chime & banner when live price crosses target'}
        </span>
      </div>

      <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
        <select
          value={condition}
          onChange={(e) => setCondition(e.target.value as 'above' | 'below')}
          className="min-h-[40px] bg-[#090D16] border border-slate-800 rounded-md px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
        >
          <option value="above">Crosses Above</option>
          <option value="below">Crosses Below</option>
        </select>

        <input
          type="number"
          step="any"
          min="0"
          value={targetPrice}
          onChange={(e) => setTargetPrice(e.target.value)}
          placeholder={`Target (now ${formatPrice(snapshot.price, snapshot.symbol)})`}
          className="flex-1 min-w-[160px] min-h-[40px] bg-[#090D16] border border-slate-800 rounded-md px-3 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
        />

        <button
          type="submit"
          disabled={!targetPrice || Number(targetPrice) <= 0}
          className="min-h-[40px] px-4 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
        >
          Set Alert
        </button>
      </form>

      {symbolAlerts.length > 0 && (
        <div className="divide-y divide-slate-800/70 border-t border-slate-800/70 pt-1">
          {symbolAlerts.map((a) => (
            <div
              key={a.id}
              className="py-2 flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`font-semibold ${
                    a.triggered ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {a.triggered ? 'Triggered' : 'Watching'}
                </span>
                <span className="text-slate-300">
                  {a.condition === 'above' ? 'Above' : 'Below'}{' '}
                  <span className="font-mono font-semibold text-slate-100">
                    {formatPrice(a.targetPrice, a.symbol)}
                  </span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => onDeleteAlert(a.id)}
                title="Remove alert"
                className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
