import React, { useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import type { JournalEntry, LanguageMode } from '../types/trading.ts';
import { formatPrice } from '../utils/format.ts';

interface TradeJournalTabProps {
  entries: JournalEntry[];
  language: LanguageMode;
  onUpdateStatus: (id: string, status: JournalEntry['status']) => void;
  onDeleteEntry: (id: string) => void;
  onGoToRiskCalc: () => void;
}

export const TradeJournalTab: React.FC<TradeJournalTabProps> = ({
  entries,
  language,
  onUpdateStatus,
  onDeleteEntry,
  onGoToRiskCalc,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | JournalEntry['status']>('ALL');

  const filtered = entries.filter((e) => statusFilter === 'ALL' || e.status === statusFilter);
  const closed = entries.filter((e) => e.status === 'Won' || e.status === 'Lost');
  const wonCount = closed.filter((e) => e.status === 'Won').length;
  const winRate = closed.length > 0 ? (wonCount / closed.length) * 100 : null;
  const activeRisk = entries
    .filter((e) => e.status === 'Active' || e.status === 'Planned')
    .reduce((sum, e) => sum + e.riskAmount, 0);

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    const headers = [
      'Date',
      'Symbol',
      'Timeframe',
      'Direction',
      'Entry',
      'StopLoss',
      'TakeProfit',
      'PositionSize',
      'RiskUSD',
      'Status',
      'Notes',
    ];
    const escapeCell = (val: unknown) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = entries.map((e) =>
      [
        e.createdAt,
        e.symbol,
        e.timeframe,
        e.direction,
        e.entryPrice,
        e.stopLoss,
        e.takeProfit,
        e.positionSize,
        e.riskAmount,
        e.status,
        e.notes,
      ]
        .map(escapeCell)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trademaster-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-800/80 border border-slate-800 rounded-lg overflow-hidden">
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Logged Setups</div>
          <div className="text-2xl font-mono font-bold text-slate-100 mt-1">{entries.length}</div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Win Rate (Closed)</div>
          <div className="text-2xl font-mono font-bold text-emerald-400 mt-1">
            {winRate !== null ? `${winRate.toFixed(1)}%` : '—'}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Active / Planned</div>
          <div className="text-2xl font-mono font-bold text-blue-400 mt-1">
            {entries.filter((e) => e.status === 'Active' || e.status === 'Planned').length}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-xs text-slate-400">Open Risk Exposure</div>
          <div className="text-2xl font-mono font-bold text-slate-100 mt-1">
            ${activeRisk.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(['ALL', 'Planned', 'Active', 'Won', 'Lost'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  statusFilter === tab
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#090D16] border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white text-xs font-medium rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            )}
            <button
              type="button"
              onClick={onGoToRiskCalc}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Trade Plan
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-300">
              {language === 'roman_urdu'
                ? 'Abhi koi trade plan save nahi hai. Market Terminal ya Risk Calculator se apna pehla trade setup save karein.'
                : 'No trade setups recorded in this view yet. Save a setup from the AI Market Analysis or Risk Calculator.'}
            </p>
            <button
              type="button"
              onClick={onGoToRiskCalc}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-md transition-colors"
            >
              Open Risk Calculator
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 text-[11px] font-medium text-slate-400 bg-[#0B101B]">
                    <th className="py-2.5 px-4">Pair / TF</th>
                    <th className="py-2.5 px-4">Side</th>
                    <th className="py-2.5 px-4 text-right">Entry</th>
                    <th className="py-2.5 px-4 text-right">Stop Loss</th>
                    <th className="py-2.5 px-4 text-right">Take Profit</th>
                    <th className="py-2.5 px-4 text-right">Size / Risk</th>
                    <th className="py-2.5 px-4">Notes</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-xs">
                  {filtered.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-100 whitespace-nowrap">
                        {entry.symbol}{' '}
                        <span className="text-slate-400 font-normal">· {entry.timeframe}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-mono font-semibold ${
                            entry.direction === 'LONG' ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {entry.direction}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-200">
                        {formatPrice(entry.entryPrice, entry.symbol)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-red-400">
                        {formatPrice(entry.stopLoss, entry.symbol)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-400">
                        {formatPrice(entry.takeProfit, entry.symbol)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-300 whitespace-nowrap">
                        {entry.positionSize} <span className="text-slate-500">(${entry.riskAmount})</span>
                      </td>
                      <td className="py-3 px-4 text-slate-400 max-w-[200px] truncate">{entry.notes}</td>
                      <td className="py-3 px-4">
                        <select
                          value={entry.status}
                          onChange={(e) =>
                            onUpdateStatus(entry.id, e.target.value as JournalEntry['status'])
                          }
                          className="bg-[#090D16] border border-slate-800 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                        >
                          <option value="Planned">Planned</option>
                          <option value="Active">Active</option>
                          <option value="Won">Won</option>
                          <option value="Lost">Lost</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          title="Delete trade entry"
                          className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout */}
            <div className="md:hidden divide-y divide-slate-800/70">
              {filtered.map((entry) => (
                <div key={entry.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-100">{entry.symbol}</span>
                      <span className="text-slate-400">· {entry.timeframe}</span>
                      <span
                        className={`font-mono font-semibold ${
                          entry.direction === 'LONG' ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {entry.direction}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={entry.status}
                        onChange={(e) =>
                          onUpdateStatus(entry.id, e.target.value as JournalEntry['status'])
                        }
                        className="min-h-[34px] bg-[#090D16] border border-slate-800 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                      >
                        <option value="Planned">Planned</option>
                        <option value="Active">Active</option>
                        <option value="Won">Won</option>
                        <option value="Lost">Lost</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        title="Delete trade entry"
                        className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono bg-[#090D16] border border-slate-800/80 rounded-md p-2.5">
                    <div>
                      <div className="text-slate-500">Entry</div>
                      <div className="text-slate-200 mt-0.5">
                        {formatPrice(entry.entryPrice, entry.symbol)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Stop Loss</div>
                      <div className="text-red-400 mt-0.5">
                        {formatPrice(entry.stopLoss, entry.symbol)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Target</div>
                      <div className="text-emerald-400 mt-0.5">
                        {formatPrice(entry.takeProfit, entry.symbol)}
                      </div>
                    </div>
                  </div>

                  {entry.notes && (
                    <div className="text-[11px] text-slate-400 truncate">
                      {entry.notes} · Risk ${entry.riskAmount}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
