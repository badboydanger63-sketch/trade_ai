import React, { useEffect, useState } from 'react';
import { CheckSquare, RotateCcw, Square } from 'lucide-react';
import type { LanguageMode, MarketSnapshot, PaperTrade } from '../types/trading.ts';
import { formatPrice } from '../utils/format.ts';

export interface PaperOrderPrefill {
  symbol: string;
  displaySymbol: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
}

interface PaperTradingTabProps {
  snapshot: MarketSnapshot | null;
  quotes: Record<string, { price: number; change24hPct: number }>;
  prefill: PaperOrderPrefill | null;
  trades: PaperTrade[];
  cashBalance: number;
  language: LanguageMode;
  onOpenTrade: (trade: Omit<PaperTrade, 'id' | 'status' | 'openedAt'>) => void;
  onCloseTrade: (id: string, exitPrice: number, reason: 'Manual' | 'TP Hit' | 'SL Hit') => void;
  onResetAccount: () => void;
}

export const PaperTradingTab: React.FC<PaperTradingTabProps> = ({
  snapshot,
  quotes,
  prefill,
  trades,
  cashBalance,
  language,
  onOpenTrade,
  onCloseTrade,
  onResetAccount,
}) => {
  const [symbol, setSymbol] = useState(prefill?.symbol || snapshot?.symbol || 'BTCUSDT');
  const [displaySymbol, setDisplaySymbol] = useState(
    prefill?.displaySymbol || snapshot?.displaySymbol || 'BTC/USDT',
  );
  const [direction, setDirection] = useState<'LONG' | 'SHORT'>(prefill?.direction || 'LONG');
  const [orderUsd, setOrderUsd] = useState('1000');
  const [entryPrice, setEntryPrice] = useState(
    String(prefill?.entryPrice || snapshot?.price || ''),
  );
  const [stopLoss, setStopLoss] = useState(String(prefill?.stopLoss || ''));
  const [takeProfit, setTakeProfit] = useState(String(prefill?.takeProfit || ''));
  const [checklist, setChecklist] = useState({
    trend: false,
    stopLoss: false,
    rr: false,
    risk: false,
  });
  const [calmConfirmed, setCalmConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefill) {
      setSymbol(prefill.symbol);
      setDisplaySymbol(prefill.displaySymbol);
      setDirection(prefill.direction);
      setEntryPrice(String(prefill.entryPrice));
      setStopLoss(String(prefill.stopLoss));
      setTakeProfit(String(prefill.takeProfit));
      return;
    }
    if (snapshot) {
      setSymbol(snapshot.symbol);
      setDisplaySymbol(snapshot.displaySymbol);
      setEntryPrice(String(snapshot.price));
    }
  }, [prefill, snapshot?.symbol]);

  const getLivePrice = (sym: string, fallback: number): number => {
    if (snapshot && snapshot.symbol === sym) return snapshot.price;
    return quotes[sym]?.price ?? fallback;
  };

  const handleSyncLivePrice = () => {
    const live = getLivePrice(symbol, snapshot?.price || Number(entryPrice) || 0);
    if (live > 0) {
      setEntryPrice(String(live));
    }
  };

  const handleAutoAtrTargets = () => {
    const entry = Number(entryPrice) || getLivePrice(symbol, snapshot?.price || 0);
    if (!entry || entry <= 0) return;
    const atr =
      snapshot && snapshot.symbol === symbol && snapshot.indicators.atr14
        ? snapshot.indicators.atr14
        : entry * 0.012;
    const decimals = entry < 5 ? 5 : entry < 100 ? 3 : 2;
    const sl = direction === 'LONG' ? entry - atr * 1.5 : entry + atr * 1.5;
    const tp = direction === 'LONG' ? entry + atr * 3 : entry - atr * 3;
    setEntryPrice(String(Number(entry.toFixed(decimals))));
    setStopLoss(String(Number(Math.max(0.00001, sl).toFixed(decimals))));
    setTakeProfit(String(Number(Math.max(0.00001, tp).toFixed(decimals))));
  };

  const openTrades = trades.filter((t) => t.status === 'OPEN');
  const closedTrades = trades.filter((t) => t.status === 'CLOSED');

  const calcUnrealized = (t: PaperTrade): number => {
    const live = getLivePrice(t.symbol, t.entryPrice);
    const diff = t.direction === 'LONG' ? live - t.entryPrice : t.entryPrice - live;
    return diff * t.units;
  };

  const totalUnrealized = openTrades.reduce((sum, t) => sum + calcUnrealized(t), 0);
  const lockedMargin = openTrades.reduce((sum, t) => sum + t.notionalUsd, 0);
  const totalEquity = cashBalance + lockedMargin + totalUnrealized;
  const realizedPnl = closedTrades.reduce((sum, t) => sum + (t.realizedPnl ?? 0), 0);
  const wins = closedTrades.filter((t) => (t.realizedPnl ?? 0) > 0).length;
  const winRate = closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : null;

  const numEntry = Number(entryPrice) || 0;
  const numSl = Number(stopLoss) || 0;
  const numTp = Number(takeProfit) || 0;
  const numAlloc = Number(orderUsd) || 0;
  const slDist = numEntry > 0 && numSl > 0 ? Math.abs(numEntry - numSl) : 0;
  const tpDist = numEntry > 0 && numTp > 0 ? Math.abs(numTp - numEntry) : 0;
  const estUnits = numEntry > 0 && numAlloc > 0 ? numAlloc / numEntry : 0;
  const estRiskUsd = estUnits * slDist;
  const estRewardUsd = estUnits * tpDist;
  const estRr = slDist > 0 && tpDist > 0 ? tpDist / slDist : null;

  // Anti-Panic / Anti-Revenge Mindset Detection
  const recentClosed = closedTrades.slice(0, 2);
  const twoConsecutiveLosses =
    recentClosed.length === 2 && recentClosed.every((t) => (t.realizedPnl ?? 0) < 0);
  const isTurbulent = snapshot?.indicators.volatilityRegime === 'Turbulent';
  const missingStopLoss = numSl <= 0;
  const highRiskPct = totalEquity > 0 && estRiskUsd / totalEquity > 0.03;

  const disciplineWarnings: string[] = [];
  if (isTurbulent) {
    disciplineWarnings.push(
      language === 'roman_urdu'
        ? 'Market mein achanak halchal hai — FOMO mein jaldi trade na lagayein.'
        : 'Sudden volatility spike active — avoid chasing rapid candles.',
    );
  }
  if (twoConsecutiveLosses) {
    disciplineWarnings.push(
      language === 'roman_urdu'
        ? 'Pichli 2 trades loss mein close huin — revenge trading se bachein.'
        : '2 consecutive losses detected — pause and verify you are not revenge trading.',
    );
  }
  if (missingStopLoss) {
    disciplineWarnings.push(
      language === 'roman_urdu'
        ? 'Stop Loss khali hai — bina SL ke trade lena risk rules ke khilaf hai.'
        : 'No Stop Loss set — trading without invalidation exposes capital.',
    );
  } else if (highRiskPct) {
    disciplineWarnings.push(
      language === 'roman_urdu'
        ? 'Is trade ka risk account ke 3% se zyada hai — size kam karein.'
        : 'Estimated risk exceeds 3% of demo equity — consider reducing position size.',
    );
  }
  const requiresCalmConfirm = disciplineWarnings.length > 0;

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const alloc = Number(orderUsd);
    const live = getLivePrice(symbol, Number(entryPrice) || 0);
    const entry = Number(entryPrice) || live;
    const sl = Number(stopLoss) || 0;
    const tp = Number(takeProfit) || 0;

    if (!Number.isFinite(alloc) || alloc <= 0) {
      setError('Enter a valid virtual dollar allocation.');
      return;
    }
    if (alloc > cashBalance) {
      setError('Insufficient virtual cash balance for this order.');
      return;
    }
    if (!Number.isFinite(entry) || entry <= 0) {
      setError('Valid entry price is required.');
      return;
    }
    if (sl > 0 && ((direction === 'LONG' && sl >= entry) || (direction === 'SHORT' && sl <= entry))) {
      setError(
        direction === 'LONG'
          ? 'For LONG trades, Stop Loss must be below Entry Price.'
          : 'For SHORT trades, Stop Loss must be above Entry Price.',
      );
      return;
    }
    if (tp > 0 && ((direction === 'LONG' && tp <= entry) || (direction === 'SHORT' && tp >= entry))) {
      setError(
        direction === 'LONG'
          ? 'For LONG trades, Take Profit must be above Entry Price.'
          : 'For SHORT trades, Take Profit must be below Entry Price.',
      );
      return;
    }
    if (requiresCalmConfirm && !calmConfirmed) {
      setError(
        language === 'roman_urdu'
          ? 'Pehle neeche Mindset Check confirm karein taake ghalti ya panic trade na lage.'
          : 'Confirm the Mindset Discipline Check below before placing this order.',
      );
      return;
    }

    onOpenTrade({
      symbol,
      displaySymbol,
      direction,
      entryPrice: entry,
      stopLoss: sl,
      takeProfit: tp,
      units: alloc / entry,
      notionalUsd: alloc,
    });
    setChecklist({ trend: false, stopLoss: false, rr: false, risk: false });
    setCalmConfirmed(false);
  };

  const checklistItems: Array<{ key: keyof typeof checklist; label: string }> = [
    { key: 'trend', label: 'Trend & MTF structure verified' },
    { key: 'stopLoss', label: 'Hard Stop Loss level placed' },
    { key: 'rr', label: 'Risk:Reward at least 1:1.5' },
    { key: 'risk', label: 'Position size within risk plan' },
  ];

  return (
    <div className="space-y-5">
      {/* Virtual Account KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-slate-800/80 border border-slate-800 rounded-lg overflow-hidden">
        <div className="bg-[#0F1623] p-4">
          <div className="text-[11px] text-slate-400">Demo Equity</div>
          <div className="text-lg sm:text-xl font-mono font-bold text-slate-100 mt-1">
            ${totalEquity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-[11px] text-slate-400">Available Cash</div>
          <div className="text-lg sm:text-xl font-mono font-bold text-slate-200 mt-1">
            ${cashBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-[11px] text-slate-400">Unrealized P&amp;L</div>
          <div
            className={`text-lg sm:text-xl font-mono font-bold mt-1 ${
              totalUnrealized >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {totalUnrealized >= 0 ? '+' : ''}${totalUnrealized.toFixed(2)}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4">
          <div className="text-[11px] text-slate-400">Realized P&amp;L</div>
          <div
            className={`text-lg sm:text-xl font-mono font-bold mt-1 ${
              realizedPnl >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {realizedPnl >= 0 ? '+' : ''}${realizedPnl.toFixed(2)}
          </div>
        </div>
        <div className="bg-[#0F1623] p-4 col-span-2 lg:col-span-1 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-slate-400">Demo Win Rate</div>
            <div className="text-lg font-mono font-bold text-blue-400 mt-1">
              {winRate !== null ? `${winRate.toFixed(1)}%` : '—'}
            </div>
          </div>
          <button
            type="button"
            onClick={onResetAccount}
            title="Reset $10,000 Demo Account"
            className="min-h-[36px] px-2.5 py-1.5 text-xs text-slate-400 hover:text-white bg-[#090D16] border border-slate-800 rounded-md inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Order Form + Open Positions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSubmitOrder}
          className="lg:col-span-5 bg-[#0F1623] border border-slate-800/90 rounded-lg p-5 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Paper Trade Ticket ($10,000 Demo)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'roman_urdu'
                ? 'Asal paisa risk kiye baghair virtual balance se live market prices par trade practice karein.'
                : 'Simulate live market entries with automatic TP/SL monitoring against real-time prices.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Pair</label>
              <input
                type="text"
                value={displaySymbol}
                onChange={(e) => {
                  setDisplaySymbol(e.target.value);
                  setSymbol(e.target.value.replace('/', '').toUpperCase());
                }}
                className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-md px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Side</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
                {(['LONG', 'SHORT'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setDirection(dir)}
                    className={`min-h-[34px] text-xs font-semibold rounded transition-colors ${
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

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Order Size ($ USD)</label>
                <input
                  type="number"
                  step="any"
                  min="10"
                  value={orderUsd}
                  onChange={(e) => setOrderUsd(e.target.value)}
                  className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-md px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">Entry Price</label>
                  <button
                    type="button"
                    onClick={handleSyncLivePrice}
                    className="text-[11px] text-blue-400 hover:text-blue-300 font-medium"
                  >
                    Sync Live
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-md px-3 py-1.5 text-xs font-mono text-blue-300 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {[250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setOrderUsd(String(amt))}
                    className={`min-h-[30px] px-2.5 py-1 text-[11px] font-mono rounded border transition-colors ${
                      Number(orderUsd) === amt
                        ? 'bg-slate-800 border-slate-600 text-slate-100'
                        : 'bg-[#090D16] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOrderUsd(String(Math.max(10, Math.round(cashBalance * 0.1))))}
                  className="min-h-[30px] px-2.5 py-1 text-[11px] font-mono rounded border bg-[#090D16] border-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
                >
                  10% Cash
                </button>
              </div>

              <button
                type="button"
                onClick={handleAutoAtrTargets}
                className="min-h-[30px] px-2.5 py-1 text-[11px] font-medium rounded border border-blue-500/40 bg-blue-600/15 text-blue-300 hover:bg-blue-600/25 transition-colors whitespace-nowrap"
              >
                Auto ATR SL/TP (1:2)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Stop Loss</label>
              <input
                type="number"
                step="any"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                placeholder="Optional"
                className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-md px-3 py-1.5 text-xs font-mono text-red-300 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Take Profit</label>
              <input
                type="number"
                step="any"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                placeholder="Optional"
                className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-md px-3 py-1.5 text-xs font-mono text-emerald-300 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {estRr !== null && (
            <div className="px-3 py-2 rounded-md bg-[#090D16] border border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span className="text-red-400">Risk -${estRiskUsd.toFixed(2)}</span>
              <span className="text-emerald-400">Target +${estRewardUsd.toFixed(2)}</span>
              <span className={estRr >= 1.5 ? 'text-blue-400 font-semibold' : 'text-amber-400'}>
                R:R 1:{estRr.toFixed(2)}
              </span>
            </div>
          )}

          {/* Pre-Trade Discipline Checklist */}
          <div className="p-3 rounded-md bg-[#090D16] border border-slate-800/80 space-y-2">
            <div className="text-[11px] font-semibold text-slate-300">Pre-Trade Checklist</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {checklistItems.map((item) => {
                const checked = checklist[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setChecklist((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                    className="flex items-center gap-2 text-left text-[11px] text-slate-300 hover:text-white py-1"
                  >
                    {checked ? (
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {requiresCalmConfirm && (
            <div className="p-3 rounded-md bg-amber-500/10 border border-amber-500/35 space-y-2">
              <div className="text-[11px] font-semibold text-amber-300">
                Mindset &amp; Capital Guard
              </div>
              <ul className="space-y-1 text-[11px] text-amber-200/90">
                {disciplineWarnings.map((w, idx) => (
                  <li key={idx}>• {w}</li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => setCalmConfirmed((v) => !v)}
                className="flex items-center gap-2 text-left text-[11px] font-medium text-slate-100 pt-1"
              >
                {calmConfirmed ? (
                  <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span>
                  {language === 'roman_urdu'
                    ? 'Main pur-sukoon hoon, FOMO/panic mein nahi hoon aur risk plan ke mutabiq entry le raha hoon.'
                    : 'I am calm, not FOMO/revenge trading, and accept this exact risk.'}
                </span>
              </button>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            className={`w-full min-h-[44px] py-2.5 text-xs font-semibold rounded-md text-white transition-colors ${
              direction === 'LONG'
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-red-600 hover:bg-red-500'
            }`}
          >
            Place Virtual {direction} Order
          </button>
        </form>

        {/* Open & Closed Paper Trades */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                Open Demo Positions ({openTrades.length})
              </h3>
            </div>

            {openTrades.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No open paper positions. Place a demo order on the left or click &ldquo;Paper Trade&rdquo; on any AI setup.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70">
                {openTrades.map((t) => {
                  const live = getLivePrice(t.symbol, t.entryPrice);
                  const pnl = calcUnrealized(t);
                  const pnlPct = (pnl / Math.max(t.notionalUsd, 1)) * 100;
                  return (
                    <div
                      key={t.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-100">{t.displaySymbol}</span>
                          <span
                            className={`font-mono font-bold ${
                              t.direction === 'LONG' ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {t.direction}
                          </span>
                          <span className="font-mono text-slate-400">
                            ${t.notionalUsd.toFixed(0)}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Entry {formatPrice(t.entryPrice, t.symbol)} · Now{' '}
                          {formatPrice(live, t.symbol)}
                          {t.stopLoss > 0 ? ` · SL ${formatPrice(t.stopLoss, t.symbol)}` : ''}
                          {t.takeProfit > 0 ? ` · TP ${formatPrice(t.takeProfit, t.symbol)}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right font-mono">
                          <div
                            className={`text-sm font-bold ${
                              pnl >= 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                          </div>
                          <div
                            className={`text-[11px] ${
                              pnl >= 0 ? 'text-emerald-400/80' : 'text-red-400/80'
                            }`}
                          >
                            {pnlPct >= 0 ? '+' : ''}
                            {pnlPct.toFixed(2)}%
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onCloseTrade(t.id, live, 'Manual')}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors whitespace-nowrap"
                        >
                          Close Trade
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {closedTrades.length > 0 && (
            <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800/80">
                <h3 className="text-sm font-semibold text-slate-100">
                  Recent Closed Trades ({closedTrades.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-800/60 max-h-60 overflow-y-auto">
                {closedTrades.slice(0, 12).map((t) => {
                  const pnl = t.realizedPnl ?? 0;
                  return (
                    <div
                      key={t.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-200">{t.displaySymbol}</span>
                        <span className="text-slate-500 ml-2">
                          {t.direction} · {t.closeReason || 'Closed'}
                        </span>
                      </div>
                      <div
                        className={`font-mono font-semibold ${
                          pnl >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
