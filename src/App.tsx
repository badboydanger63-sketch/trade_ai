import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Calculator,
  Compass,
  Image as ImageIcon,
  Mic,
  Radar,
  RefreshCw,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AIAnalysisPanel } from './components/AIAnalysisPanel.tsx';
import { AIStrategistTab } from './components/AIStrategistTab.tsx';
import { AppOpener, type OpenerDestination } from './components/AppOpener.tsx';
import { CandlestickChart } from './components/CandlestickChart.tsx';
import { ChartVisionTab } from './components/ChartVisionTab.tsx';
import { MarketHeroCard } from './components/MarketHeroCard.tsx';
import { MarketScreenerTab } from './components/MarketScreenerTab.tsx';
import { MarketSidebar } from './components/MarketSidebar.tsx';
import { MTFConfluenceBar } from './components/MTFConfluenceBar.tsx';
import { PaperTradingTab, type PaperOrderPrefill } from './components/PaperTradingTab.tsx';
import { PriceAlertsBar } from './components/PriceAlertsBar.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { RiskCalculatorTab, type RiskCalcPrefill } from './components/RiskCalculatorTab.tsx';
import { TradeJournalTab } from './components/TradeJournalTab.tsx';
import { TradingSessionsBar } from './components/TradingSessionsBar.tsx';
import type {
  AITradeSetup,
  JournalEntry,
  LanguageMode,
  MarketSnapshot,
  MTFConfluenceResponse,
  PaperTrade,
  PriceAlert,
  Timeframe,
} from './types/trading.ts';
import { formatPrice } from './utils/format.ts';

type ActiveTab = 'terminal' | 'screener' | 'vision' | 'risk' | 'strategist';

const JOURNAL_STORAGE_KEY = 'trademaster_journal_v1';
const LANG_STORAGE_KEY = 'trademaster_lang_v1';
const ALERTS_STORAGE_KEY = 'trademaster_alerts_v1';
const PAPER_TRADES_KEY = 'trademaster_paper_trades_v1';
const PAPER_CASH_KEY = 'trademaster_paper_cash_v1';

function playAlertChime() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.42);
  } catch {
    // Ignore audio context block if not user-initiated
  }
}

export default function App() {
  const prefersReduced = useReducedMotion();
  const [showOpener, setShowOpener] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('terminal');
  const [riskSubTab, setRiskSubTab] = useState<'calc' | 'paper' | 'journal'>('calc');
  const [mobileWatchlistOpen, setMobileWatchlistOpen] = useState(false);
  const [autoSync, setAutoSync] = useState(true);

  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSDT');
  const [timeframe, setTimeframe] = useState<Timeframe>('1h');
  const [language, setLanguage] = useState<LanguageMode>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'roman_urdu' ? 'roman_urdu' : 'en';
    } catch {
      return 'en';
    }
  });

  const [quotes, setQuotes] = useState<Record<string, { price: number; change24hPct: number }>>({});
  const [quotesLoading, setQuotesLoading] = useState(false);

  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const [marketError, setMarketError] = useState<string | null>(null);

  const [mtfData, setMtfData] = useState<MTFConfluenceResponse | null>(null);
  const [mtfLoading, setMtfLoading] = useState(false);

  const [aiSetup, setAiSetup] = useState<AITradeSetup | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [riskPrefill, setRiskPrefill] = useState<RiskCalcPrefill | null>(null);
  const [paperPrefill, setPaperPrefill] = useState<PaperOrderPrefill | null>(null);
  const [alertBanner, setAlertBanner] = useState<string | null>(null);

  const [alerts, setAlerts] = useState<PriceAlert[]>(() => {
    try {
      const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PriceAlert[]) : [];
    } catch {
      return [];
    }
  });

  const [paperCash, setPaperCash] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(PAPER_CASH_KEY);
      const n = raw ? Number(raw) : 10000;
      return Number.isFinite(n) ? n : 10000;
    } catch {
      return 10000;
    }
  });

  const [paperTrades, setPaperTrades] = useState<PaperTrade[]>(() => {
    try {
      const raw = localStorage.getItem(PAPER_TRADES_KEY);
      return raw ? (JSON.parse(raw) as PaperTrade[]) : [];
    } catch {
      return [];
    }
  });

  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() => {
    try {
      const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as JournalEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(journalEntries));
    } catch {
      // Ignore storage quota errors
    }
  }, [journalEntries]);

  useEffect(() => {
    try {
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alerts));
    } catch {
      // Ignore storage quota errors
    }
  }, [alerts]);

  useEffect(() => {
    try {
      localStorage.setItem(PAPER_TRADES_KEY, JSON.stringify(paperTrades));
      localStorage.setItem(PAPER_CASH_KEY, String(paperCash));
    } catch {
      // Ignore storage quota errors
    }
  }, [paperTrades, paperCash]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // Ignore storage quota errors
    }
  }, [language]);

  // Evaluate Price Alerts & Paper Trade TP/SL against live prices (StrictMode-pure)
  useEffect(() => {
    const getLive = (sym: string): number | undefined => {
      if (snapshot && snapshot.symbol === sym) return snapshot.price;
      return quotes[sym]?.price;
    };

    const newlyTriggeredIds = new Set<string>();
    let latestBanner: string | null = null;
    for (const al of alerts) {
      if (al.triggered) continue;
      const live = getLive(al.symbol);
      if (live === undefined) continue;
      const hit =
        (al.condition === 'above' && live >= al.targetPrice) ||
        (al.condition === 'below' && live <= al.targetPrice);
      if (hit) {
        newlyTriggeredIds.add(al.id);
        latestBanner = `Price Alert: ${al.displaySymbol} crossed ${al.condition} ${formatPrice(al.targetPrice, al.symbol)} (Live: ${formatPrice(live, al.symbol)})`;
      }
    }

    if (newlyTriggeredIds.size > 0) {
      playAlertChime();
      if (latestBanner) setAlertBanner(latestBanner);
      const nowIso = new Date().toISOString();
      setAlerts((prev) =>
        prev.map((al) =>
          newlyTriggeredIds.has(al.id) ? { ...al, triggered: true, triggeredAt: nowIso } : al,
        ),
      );
    }

    let cashDelta = 0;
    const tradeClosures = new Map<
      string,
      { exitPrice: number; pnl: number; reason: 'TP Hit' | 'SL Hit' }
    >();

    for (const t of paperTrades) {
      if (t.status !== 'OPEN') continue;
      const live = getLive(t.symbol);
      if (live === undefined) continue;

      let reason: 'TP Hit' | 'SL Hit' | null = null;
      if (t.direction === 'LONG') {
        if (t.takeProfit > 0 && live >= t.takeProfit) reason = 'TP Hit';
        else if (t.stopLoss > 0 && live <= t.stopLoss) reason = 'SL Hit';
      } else {
        if (t.takeProfit > 0 && live <= t.takeProfit) reason = 'TP Hit';
        else if (t.stopLoss > 0 && live >= t.stopLoss) reason = 'SL Hit';
      }
      if (!reason) continue;

      const pnl =
        (t.direction === 'LONG' ? live - t.entryPrice : t.entryPrice - live) * t.units;
      cashDelta += t.notionalUsd + pnl;
      tradeClosures.set(t.id, { exitPrice: live, pnl, reason });
    }

    if (tradeClosures.size > 0) {
      const closedIso = new Date().toISOString();
      setPaperTrades((prev) =>
        prev.map((t) => {
          const hit = tradeClosures.get(t.id);
          if (!hit || t.status !== 'OPEN') return t;
          return {
            ...t,
            status: 'CLOSED' as const,
            exitPrice: hit.exitPrice,
            realizedPnl: hit.pnl,
            closeReason: hit.reason,
            closedAt: closedIso,
          };
        }),
      );
      if (cashDelta !== 0) {
        setPaperCash((c) => Math.max(0, c + cashDelta));
      }
    }
  }, [snapshot, quotes, alerts, paperTrades]);

  const fetchQuotes = useCallback(async () => {
    setQuotesLoading(true);
    try {
      const res = await fetch('/api/market/quotes');
      if (res.ok) {
        const data = (await res.json()) as {
          quotes?: Record<string, { price: number; change24hPct: number }>;
        };
        if (data.quotes) setQuotes(data.quotes);
      }
    } catch {
      // Non-fatal background watchlist refresh
    } finally {
      setQuotesLoading(false);
    }
  }, []);

  const fetchMarketData = useCallback(async (sym: string, tf: Timeframe, silent = false) => {
    if (!silent) {
      setMarketLoading(true);
      setMarketError(null);
      setAiSetup(null);
      setAiError(null);
    }
    try {
      const res = await fetch(
        `/api/market/candles?symbol=${encodeURIComponent(sym)}&timeframe=${encodeURIComponent(tf)}`,
      );
      const data = (await res.json()) as MarketSnapshot & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Could not load market data for ${sym}`);
      }
      setSnapshot(data);
    } catch (err) {
      if (!silent) {
        setMarketError(err instanceof Error ? err.message : 'Market feed unavailable');
      }
    } finally {
      if (!silent) {
        setMarketLoading(false);
      }
    }
  }, []);

  const fetchMtfData = useCallback(async (sym: string) => {
    setMtfLoading(true);
    try {
      const res = await fetch(`/api/market/mtf?symbol=${encodeURIComponent(sym)}`);
      if (res.ok) {
        const data = (await res.json()) as MTFConfluenceResponse;
        setMtfData(data);
      } else {
        setMtfData(null);
      }
    } catch {
      setMtfData(null);
    } finally {
      setMtfLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQuotes();
    if (!autoSync) return;
    const timer = window.setInterval(fetchQuotes, 12000);
    return () => window.clearInterval(timer);
  }, [fetchQuotes, autoSync]);

  useEffect(() => {
    fetchMarketData(selectedSymbol, timeframe, false);
  }, [selectedSymbol, timeframe, fetchMarketData]);

  useEffect(() => {
    if (!autoSync) return;
    const timer = window.setInterval(() => {
      void fetchMarketData(selectedSymbol, timeframe, true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [autoSync, selectedSymbol, timeframe, fetchMarketData]);

  useEffect(() => {
    fetchMtfData(selectedSymbol);
  }, [selectedSymbol, fetchMtfData]);

  const runAiAnalysis = useCallback(
    async (focusNote = '') => {
      if (!snapshot) return;
      setAiLoading(true);
      setAiError(null);
      try {
        const res = await fetch('/api/ai/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            snapshot,
            language,
            focusNote,
          }),
        });
        const data = (await res.json()) as AITradeSetup & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'AI analysis failed');
        }
        setAiSetup(data);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'AI analysis error');
      } finally {
        setAiLoading(false);
      }
    },
    [snapshot, language],
  );

  const handleHeaderAnalyze = () => {
    if (activeTab !== 'terminal') {
      setActiveTab('terminal');
    }
    if (snapshot && !aiLoading) {
      runAiAnalysis('');
    }
  };

  const handleSendToRiskCalc = (setup: AITradeSetup) => {
    if (!snapshot) return;
    const midEntry = Number(((setup.entryLow + setup.entryHigh) / 2).toFixed(6));
    setRiskPrefill({
      symbol: snapshot.symbol,
      timeframe: snapshot.timeframe,
      direction: setup.bias === 'SHORT' ? 'SHORT' : 'LONG',
      entryPrice: midEntry,
      stopLoss: setup.stopLoss,
      takeProfit: setup.takeProfit2 || setup.takeProfit1,
    });
    setRiskSubTab('calc');
    setActiveTab('risk');
  };

  const handleSaveAiSetupToJournal = (setup: AITradeSetup) => {
    if (!snapshot) return;
    const midEntry = Number(((setup.entryLow + setup.entryHigh) / 2).toFixed(6));
    const entry: JournalEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      symbol: snapshot.displaySymbol,
      timeframe: snapshot.timeframe,
      direction: setup.bias === 'SHORT' ? 'SHORT' : 'LONG',
      entryPrice: midEntry,
      stopLoss: setup.stopLoss,
      takeProfit: setup.takeProfit2 || setup.takeProfit1,
      positionSize: 1,
      riskAmount: 100,
      status: 'Planned',
      notes: `${setup.marketStructure} · R:R ${setup.riskRewardRatio}`,
      createdAt: new Date().toISOString(),
    };
    setJournalEntries((prev) => [entry, ...prev]);
  };

  const handleSaveManualToJournal = (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => {
    const newEntry: JournalEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    setJournalEntries((prev) => [newEntry, ...prev]);
  };

  const handlePaperTradeSetup = (setup: AITradeSetup) => {
    if (!snapshot) return;
    const midEntry = Number(((setup.entryLow + setup.entryHigh) / 2).toFixed(6));
    setPaperPrefill({
      symbol: snapshot.symbol,
      displaySymbol: snapshot.displaySymbol,
      direction: setup.bias === 'SHORT' ? 'SHORT' : 'LONG',
      entryPrice: midEntry || snapshot.price,
      stopLoss: setup.stopLoss,
      takeProfit: setup.takeProfit2 || setup.takeProfit1,
    });
    setRiskSubTab('paper');
    setActiveTab('risk');
  };

  const handleOpenPaperTrade = (trade: Omit<PaperTrade, 'id' | 'status' | 'openedAt'>) => {
    if (trade.notionalUsd > paperCash) return;
    setPaperCash((c) => c - trade.notionalUsd);
    const created: PaperTrade = {
      ...trade,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'OPEN',
      openedAt: new Date().toISOString(),
    };
    setPaperTrades((prev) => [created, ...prev]);
  };

  const handleClosePaperTrade = (
    id: string,
    exitPrice: number,
    reason: 'Manual' | 'TP Hit' | 'SL Hit',
  ) => {
    const target = paperTrades.find((t) => t.id === id && t.status === 'OPEN');
    if (!target) return;
    const pnl =
      (target.direction === 'LONG' ? exitPrice - target.entryPrice : target.entryPrice - exitPrice) *
      target.units;
    const closedIso = new Date().toISOString();

    setPaperTrades((prev) =>
      prev.map((t) =>
        t.id === id && t.status === 'OPEN'
          ? {
              ...t,
              status: 'CLOSED',
              exitPrice,
              realizedPnl: pnl,
              closeReason: reason,
              closedAt: closedIso,
            }
          : t,
      ),
    );
    setPaperCash((c) => Math.max(0, c + target.notionalUsd + pnl));
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'terminal', label: 'Terminal', mobileLabel: 'Terminal', Icon: Activity },
    { id: 'screener', label: 'Screener', mobileLabel: 'Screener', Icon: Radar },
    { id: 'vision', label: 'Chart Vision', mobileLabel: 'Vision', Icon: ImageIcon },
    { id: 'risk', label: 'Risk & Sim', mobileLabel: 'Risk', Icon: Calculator },
    { id: 'strategist', label: 'Voice AI', mobileLabel: 'Voice AI', Icon: Mic },
  ];

  const handleOpenerLaunch = (dest: OpenerDestination) => {
    setActiveTab(dest);
    setShowOpener(false);
  };

  const rsiVal = snapshot?.indicators.latestRsi;
  const macdVal = snapshot?.indicators.latestMacd;
  const macdSig = snapshot?.indicators.latestMacdSignal;

  if (showOpener) {
    return (
      <AnimatePresence mode="wait">
        <AppOpener
          key="app-opener"
          language={language}
          quotes={quotes}
          onChangeLanguage={setLanguage}
          onLaunch={handleOpenerLaunch}
        />
      </AnimatePresence>
    );
  }

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col"
    >
      {/* Top Bar Contract: 3 Zones separated by gap-8 */}
      <header className="border-b border-slate-800/90 bg-[#0B101B]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('terminal')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            TradeMaster AI
          </button>

          {/* Zone 2: 5 concise single-line nav links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'border-blue-500 text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleHeaderAnalyze}
              disabled={aiLoading || (!snapshot && activeTab === 'terminal')}
              className="px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {aiLoading ? 'Analyzing...' : 'Analyze Market'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace (pb-20 on mobile to clear fixed bottom thumb nav) */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-6 space-y-4 sm:space-y-5">
        {/* Workspace Toolbar: Timeframe, Language Mode, Opener Replay & Install */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            {activeTab === 'terminal' ? (
              <div className="flex items-center gap-1 p-1 bg-[#0F1623] border border-slate-800 rounded-md">
                {(['15m', '1h', '4h', '1d'] as Timeframe[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      timeframe === tf
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tf.toUpperCase()}
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-sm font-semibold text-slate-200">
                {navItems.find((n) => n.id === activeTab)?.label}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#0F1623] border border-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  language === 'en'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('roman_urdu')}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  language === 'roman_urdu'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Roman Urdu
              </button>
            </div>

            {activeTab === 'terminal' && (
              <>
                <button
                  type="button"
                  onClick={() => setAutoSync((v) => !v)}
                  title="Toggle 10-second live market auto-refresh"
                  className={`min-h-[38px] px-2.5 py-1.5 inline-flex items-center gap-1.5 border rounded-md text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                    autoSync
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                      : 'bg-[#0F1623] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{autoSync ? 'Live 10s' : 'Paused'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    fetchMarketData(selectedSymbol, timeframe);
                    fetchMtfData(selectedSymbol);
                  }}
                  disabled={marketLoading}
                  title="Refresh market candles"
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center bg-[#0F1623] border border-slate-800 hover:border-slate-700 rounded-md text-slate-300 hover:text-white transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${marketLoading ? 'animate-spin' : ''}`} />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowOpener(true)}
              title="Open launch home"
              className="min-h-[38px] px-2.5 py-1.5 inline-flex items-center gap-1.5 bg-[#0F1623] border border-slate-800 hover:border-slate-700 rounded-md text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5 text-blue-400" />
              <span>Home</span>
            </button>

            <PWAInstallButton compact />
          </div>
        </div>

        {/* View Routing */}
        {activeTab === 'terminal' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Desktop Left Watchlist */}
            <div className="hidden lg:block lg:col-span-3 lg:sticky lg:top-4 lg:h-[calc(100vh-200px)] min-h-[380px]">
              <MarketSidebar
                selectedSymbol={selectedSymbol}
                quotes={quotes}
                quotesLoading={quotesLoading}
                onSelectSymbol={(sym) => setSelectedSymbol(sym)}
                onRefreshQuotes={fetchQuotes}
              />
            </div>

            {/* Right Main Chart & AI Analysis */}
            <div className="lg:col-span-9 space-y-4 sm:space-y-5 min-w-0">
              {marketError && (
                <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-4">
                  <p className="text-sm text-red-300">{marketError}</p>
                  <button
                    type="button"
                    onClick={() => fetchMarketData(selectedSymbol, timeframe)}
                    className="px-3 py-1.5 text-xs font-medium bg-red-500/20 hover:bg-red-500/30 text-red-200 rounded transition-colors whitespace-nowrap"
                  >
                    Retry Feed
                  </button>
                </div>
              )}

              {marketLoading && !snapshot && (
                <div className="space-y-4 animate-pulse">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-20 bg-[#0F1623] border border-slate-800 rounded-lg" />
                    ))}
                  </div>
                  <div className="h-[340px] sm:h-[460px] bg-[#0F1623] border border-slate-800 rounded-lg" />
                </div>
              )}

              {snapshot && (
                <>
                  {/* Dynamic Active Market Hero Card + Quick Asset Switcher */}
                  <MarketHeroCard
                    snapshot={snapshot}
                    quotes={quotes}
                    selectedSymbol={selectedSymbol}
                    language={language}
                    aiLoading={aiLoading}
                    onSelectSymbol={(sym) => setSelectedSymbol(sym)}
                    onOpenWatchlist={() => setMobileWatchlistOpen(true)}
                    onRunAiAnalysis={() => runAiAnalysis('')}
                    onNavigateTab={(tab) => {
                      if (tab === 'risk') setRiskSubTab('paper');
                      setActiveTab(tab);
                    }}
                  />

                  {/* Real-Time Market Sessions & Liquidity Window */}
                  <TradingSessionsBar category={snapshot.category} language={language} />

                  {/* 4-Column Quantitative Indicator Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-800/80 border border-slate-800/90 rounded-lg overflow-hidden">
                    <div className="bg-[#0F1623] p-3.5">
                      <div className="text-[11px] text-slate-400">EMA Trend Structure</div>
                      <div
                        className={`text-sm font-semibold mt-1 ${
                          snapshot.indicators.trendBias === 'Bullish'
                            ? 'text-emerald-400'
                            : snapshot.indicators.trendBias === 'Bearish'
                              ? 'text-red-400'
                              : 'text-amber-400'
                        }`}
                      >
                        {snapshot.indicators.trendBias}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        20 / 50 Cross
                      </div>
                    </div>

                    <div className="bg-[#0F1623] p-3.5">
                      <div className="text-[11px] text-slate-400">RSI (14) Momentum</div>
                      <div
                        className={`text-sm font-mono font-semibold mt-1 ${
                          rsiVal !== null && rsiVal !== undefined
                            ? rsiVal >= 70
                              ? 'text-red-400'
                              : rsiVal <= 30
                                ? 'text-emerald-400'
                                : 'text-slate-100'
                            : 'text-slate-400'
                        }`}
                      >
                        {rsiVal !== null && rsiVal !== undefined ? rsiVal.toFixed(2) : '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {rsiVal !== null && rsiVal !== undefined
                          ? rsiVal >= 70
                            ? 'Overbought Zone'
                            : rsiVal <= 30
                              ? 'Oversold Zone'
                              : 'Neutral Range'
                          : 'Insufficient bars'}
                      </div>
                    </div>

                    <div className="bg-[#0F1623] p-3.5">
                      <div className="text-[11px] text-slate-400">MACD (12, 26, 9)</div>
                      <div
                        className={`text-sm font-mono font-semibold mt-1 ${
                          macdVal !== null &&
                          macdSig !== null &&
                          macdVal !== undefined &&
                          macdSig !== undefined
                            ? macdVal >= macdSig
                              ? 'text-emerald-400'
                              : 'text-red-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {macdVal !== null && macdVal !== undefined ? macdVal.toFixed(4) : '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {macdVal !== null &&
                        macdSig !== null &&
                        macdVal !== undefined &&
                        macdSig !== undefined
                          ? macdVal >= macdSig
                            ? 'Above Signal'
                            : 'Below Signal'
                          : 'Calculating'}
                      </div>
                    </div>

                    <div className="bg-[#0F1623] p-3.5">
                      <div className="text-[11px] text-slate-400">ATR (14) Volatility</div>
                      <div className="text-sm font-mono font-semibold text-slate-100 mt-1">
                        {snapshot.indicators.atr14
                          ? formatPrice(snapshot.indicators.atr14, snapshot.symbol)
                          : '—'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        {snapshot.indicators.atr14 && snapshot.price > 0
                          ? `${((snapshot.indicators.atr14 / snapshot.price) * 100).toFixed(2)}% per bar`
                          : 'Range width'}
                      </div>
                    </div>
                  </div>

                  {/* Alert Trigger Notification Banner */}
                  {alertBanner && (
                    <div className="p-3.5 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-3 text-xs text-amber-200">
                      <span>{alertBanner}</span>
                      <button
                        type="button"
                        onClick={() => setAlertBanner(null)}
                        className="text-amber-300 hover:text-white p-1"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Interactive Candlestick Chart */}
                  <CandlestickChart snapshot={snapshot} aiSetup={aiSetup} alerts={alerts} />

                  {/* Price Alerts */}
                  <PriceAlertsBar
                    snapshot={snapshot}
                    alerts={alerts}
                    language={language}
                    onAddAlert={(a) =>
                      setAlerts((prev) => [
                        {
                          ...a,
                          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          triggered: false,
                          createdAt: new Date().toISOString(),
                        },
                        ...prev,
                      ])
                    }
                    onDeleteAlert={(id) =>
                      setAlerts((prev) => prev.filter((item) => item.id !== id))
                    }
                  />

                  {/* Multi-Timeframe Confluence Scanner */}
                  <MTFConfluenceBar
                    mtf={mtfData}
                    loading={mtfLoading}
                    activeTimeframe={timeframe}
                    onSelectTimeframe={(tf) => setTimeframe(tf)}
                    onRefresh={() => fetchMtfData(selectedSymbol)}
                  />

                  {/* AI Market Analysis Panel */}
                  <AIAnalysisPanel
                    snapshot={snapshot}
                    setup={aiSetup}
                    loading={aiLoading}
                    error={aiError}
                    language={language}
                    onRunAnalysis={runAiAnalysis}
                    onSendToRiskCalc={handleSendToRiskCalc}
                    onSaveToJournal={handleSaveAiSetupToJournal}
                    onPaperTrade={handlePaperTradeSetup}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'screener' && (
          <MarketScreenerTab
            language={language}
            onSelectInstrument={(sym, tf) => {
              setSelectedSymbol(sym);
              setTimeframe(tf);
              setActiveTab('terminal');
            }}
          />
        )}

        {activeTab === 'vision' && <ChartVisionTab language={language} />}

        {activeTab === 'risk' && (
          <div className="space-y-4">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0F1623] border border-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setRiskSubTab('calc')}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  riskSubTab === 'calc'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Position Calculator
              </button>
              <button
                type="button"
                onClick={() => setRiskSubTab('paper')}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  riskSubTab === 'paper'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Paper Trading ($10k)
              </button>
              <button
                type="button"
                onClick={() => setRiskSubTab('journal')}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  riskSubTab === 'journal'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Trade Journal ({journalEntries.length})
              </button>
            </div>

            {riskSubTab === 'calc' && (
              <RiskCalculatorTab
                prefill={riskPrefill}
                language={language}
                onSaveToJournal={(entry) => {
                  handleSaveManualToJournal(entry);
                }}
              />
            )}

            {riskSubTab === 'paper' && (
              <PaperTradingTab
                snapshot={snapshot}
                quotes={quotes}
                prefill={paperPrefill}
                trades={paperTrades}
                cashBalance={paperCash}
                language={language}
                onOpenTrade={handleOpenPaperTrade}
                onCloseTrade={handleClosePaperTrade}
                onResetAccount={() => {
                  setPaperCash(10000);
                  setPaperTrades([]);
                }}
              />
            )}

            {riskSubTab === 'journal' && (
              <TradeJournalTab
                entries={journalEntries}
                language={language}
                onUpdateStatus={(id, status) =>
                  setJournalEntries((prev) =>
                    prev.map((item) => (item.id === id ? { ...item, status } : item)),
                  )
                }
                onDeleteEntry={(id) =>
                  setJournalEntries((prev) => prev.filter((item) => item.id !== id))
                }
                onGoToRiskCalc={() => setRiskSubTab('calc')}
              />
            )}
          </div>
        )}

        {activeTab === 'strategist' && (
          <AIStrategistTab snapshot={snapshot} language={language} />
        )}
      </main>

      {/* Mobile Watchlist Bottom Sheet Drawer */}
      {mobileWatchlistOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-sm">
          <div className="bg-[#0F1623] border-t border-slate-800 rounded-t-2xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-slate-700" />
            </div>
            <div className="px-4 py-2 flex items-center justify-between border-b border-slate-800/80">
              <span className="text-sm font-semibold text-slate-100">Select Market Pair</span>
              <button
                type="button"
                onClick={() => setMobileWatchlistOpen(false)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <MarketSidebar
                selectedSymbol={selectedSymbol}
                quotes={quotes}
                quotesLoading={quotesLoading}
                onSelectSymbol={(sym) => {
                  setSelectedSymbol(sym);
                  setMobileWatchlistOpen(false);
                }}
                onRefreshQuotes={fetchQuotes}
              />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Thumb-Zone Navigation Bar (<= 10% viewport height) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0B101B]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-5 items-center">
        {navItems.map((item) => {
          const Icon = item.Icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                isActive ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </motion.div>
  );
}
