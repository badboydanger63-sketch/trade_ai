import React, { useEffect, useState } from 'react';
import { BookmarkPlus, AlertTriangle } from 'lucide-react';
import type { JournalEntry, LanguageMode, Timeframe } from '../types/trading.ts';

export interface RiskCalcPrefill {
  symbol: string;
  timeframe: Timeframe;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
}

interface RiskCalculatorTabProps {
  prefill: RiskCalcPrefill | null;
  language: LanguageMode;
  onSaveToJournal: (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => void;
}

export const RiskCalculatorTab: React.FC<RiskCalculatorTabProps> = ({
  prefill,
  language,
  onSaveToJournal,
}) => {
  const [symbol, setSymbol] = useState(prefill?.symbol || 'BTCUSDT');
  const [timeframe, setTimeframe] = useState<Timeframe>(prefill?.timeframe || '1h');
  const [direction, setDirection] = useState<'LONG' | 'SHORT'>(prefill?.direction || 'LONG');
  const [accountBalance, setAccountBalance] = useState('10000');
  const [riskPct, setRiskPct] = useState('1.5');
  const [leverage, setLeverage] = useState('1');
  const [entryPrice, setEntryPrice] = useState(prefill ? String(prefill.entryPrice) : '95000');
  const [stopLoss, setStopLoss] = useState(prefill ? String(prefill.stopLoss) : '93500');
  const [takeProfit, setTakeProfit] = useState(prefill ? String(prefill.takeProfit) : '98500');
  const [notes, setNotes] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    if (!prefill) return;
    setSymbol(prefill.symbol);
    setTimeframe(prefill.timeframe);
    setDirection(prefill.direction);
    setEntryPrice(String(prefill.entryPrice));
    setStopLoss(String(prefill.stopLoss));
    setTakeProfit(String(prefill.takeProfit));
  }, [prefill]);

  const bal = Math.max(0, Number(accountBalance) || 0);
  const rPct = Math.max(0, Math.min(100, Number(riskPct) || 0));
  const lev = Math.max(1, Math.min(125, Number(leverage) || 1));
  const entry = Number(entryPrice) || 0;
  const sl = Number(stopLoss) || 0;
  const tp = Number(takeProfit) || 0;

  const riskAmount = (bal * rPct) / 100;
  const slDistance = Math.abs(entry - sl);
  const tpDistance = Math.abs(tp - entry);

  const validDirection =
    entry > 0 && sl > 0 && (direction === 'LONG' ? sl < entry : sl > entry);

  const positionUnits = validDirection && slDistance > 0 ? riskAmount / slDistance : 0;
  const positionNotional = positionUnits * entry;
  const requiredMargin = positionNotional / lev;
  const potentialProfit = positionUnits * tpDistance;
  const rrRatio = slDistance > 0 ? tpDistance / slDistance : 0;
  const slPct = entry > 0 ? (slDistance / entry) * 100 : 0;
  const tpPct = entry > 0 ? (tpDistance / entry) * 100 : 0;
  const exceedsBalance = requiredMargin > bal;

  const handleSave = () => {
    if (!validDirection || positionUnits <= 0) return;
    onSaveToJournal({
      symbol: symbol.trim().toUpperCase() || 'CUSTOM',
      timeframe,
      direction,
      entryPrice: entry,
      stopLoss: sl,
      takeProfit: tp,
      positionSize: Number(positionUnits.toFixed(4)),
      riskAmount: Number(riskAmount.toFixed(2)),
      status: 'Planned',
      notes: notes.trim() || `R:R 1:${rrRatio.toFixed(2)} · ${lev}x`,
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2500);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Input Form */}
      <div className="lg:col-span-6 bg-[#0F1623] border border-slate-800/90 rounded-lg p-5 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Position Size &amp; Risk Calculator</h2>
          <p className="text-xs text-slate-400 mt-1">
            {language === 'roman_urdu'
              ? 'Apna account balance aur risk percentage dalein — calculator batayega kitni quantity khareedni chahiye taake Stop Loss hit hone par nuksan control mein rahe.'
              : 'Calculate exact unit size, margin requirement, and Risk:Reward before entering any trade.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Ticker / Pair</label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Direction</label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
              {(['LONG', 'SHORT'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirection(dir)}
                  className={`py-1.5 text-xs font-semibold rounded transition-colors ${
                    direction === dir
                      ? dir === 'LONG'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-red-500/20 text-red-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Account Capital ($)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={accountBalance}
              onChange={(e) => setAccountBalance(e.target.value)}
              className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Risk per Trade (%)</label>
            <input
              type="number"
              min="0.1"
              max="100"
              step="0.1"
              value={riskPct}
              onChange={(e) => setRiskPct(e.target.value)}
              className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Leverage (1x = Spot)</label>
            <input
              type="number"
              min="1"
              max="125"
              step="1"
              value={leverage}
              onChange={(e) => setLeverage(e.target.value)}
              className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Entry Price</label>
            <input
              type="number"
              min="0"
              step="any"
              value={entryPrice}
              onChange={(e) => setEntryPrice(e.target.value)}
              className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs font-mono text-blue-300 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Stop Loss Price</label>
            <input
              type="number"
              min="0"
              step="any"
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
              className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs font-mono text-red-300 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Take Profit Price</label>
            <input
              type="number"
              min="0"
              step="any"
              value={takeProfit}
              onChange={(e) => setTakeProfit(e.target.value)}
              className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs font-mono text-emerald-300 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Trade Notes (Optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Setup reason, confluence, or trigger note..."
            className="w-full bg-[#090D16] border border-slate-800 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Results Output */}
      <div className="lg:col-span-6 bg-[#0F1623] border border-slate-800/90 rounded-lg p-5 space-y-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
          <h3 className="text-base font-semibold text-slate-100">Calculated Position Plan</h3>
          <span className="text-xs font-mono text-slate-400">
            {symbol.toUpperCase()} · {direction}
          </span>
        </div>

        {!validDirection && (
          <div className="p-3.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {direction === 'LONG'
                ? 'For a LONG trade, Stop Loss must be below Entry Price.'
                : 'For a SHORT trade, Stop Loss must be above Entry Price.'}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-px bg-slate-800/80 border border-slate-800 rounded-md overflow-hidden">
          <div className="bg-[#0B101B] p-4">
            <div className="text-[11px] text-slate-400 mb-1">Recommended Position Size</div>
            <div className="text-xl font-mono font-bold text-slate-100">
              {positionUnits.toLocaleString('en-US', { maximumFractionDigits: 4 })}{' '}
              <span className="text-xs font-normal text-slate-400">units</span>
            </div>
          </div>
          <div className="bg-[#0B101B] p-4">
            <div className="text-[11px] text-slate-400 mb-1">Max Dollar Risk ({rPct}%)</div>
            <div className="text-xl font-mono font-bold text-red-400">
              -${riskAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-[#0B101B] p-4">
            <div className="text-[11px] text-slate-400 mb-1">Position Notional Value</div>
            <div className="text-base font-mono font-semibold text-slate-100">
              ${positionNotional.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-[#0B101B] p-4">
            <div className="text-[11px] text-slate-400 mb-1">Required Margin ({lev}x)</div>
            <div
              className={`text-base font-mono font-semibold ${
                exceedsBalance ? 'text-amber-400' : 'text-slate-100'
              }`}
            >
              ${requiredMargin.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-[#0B101B] p-4">
            <div className="text-[11px] text-slate-400 mb-1">Target Profit</div>
            <div className="text-base font-mono font-semibold text-emerald-400">
              +${potentialProfit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="bg-[#0B101B] p-4">
            <div className="text-[11px] text-slate-400 mb-1">Risk : Reward Ratio</div>
            <div
              className={`text-base font-mono font-semibold ${
                rrRatio >= 2 ? 'text-emerald-400' : rrRatio >= 1.2 ? 'text-blue-400' : 'text-amber-400'
              }`}
            >
              1 : {rrRatio.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
          <span>SL Distance: {slPct.toFixed(2)}%</span>
          <span>TP Distance: {tpPct.toFixed(2)}%</span>
          <span>
            {rrRatio >= 2
              ? 'Strong R:R Quality'
              : rrRatio >= 1.5
                ? 'Acceptable R:R'
                : 'Low R:R — Consider tighter SL or wider TP'}
          </span>
        </div>

        {exceedsBalance && (
          <div className="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
            Required margin exceeds your account balance (${bal.toLocaleString()}). Increase leverage or reduce risk %.
          </div>
        )}

        <button
          type="button"
          disabled={!validDirection || positionUnits <= 0}
          onClick={handleSave}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold rounded-md transition-colors"
        >
          <BookmarkPlus className="w-4 h-4" />
          {savedFlag ? 'Saved to Trade Journal' : 'Save Plan to Trade Journal'}
        </button>
      </div>
    </div>
  );
};
