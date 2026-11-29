import React from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Image as ImageIcon,
  Mic,
  Radar,
  ShieldCheck,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { LanguageMode } from '../types/trading.ts';
import { formatPrice } from '../utils/format.ts';

export type OpenerDestination = 'terminal' | 'screener' | 'vision' | 'strategist';

interface AppOpenerProps {
  language: LanguageMode;
  quotes: Record<string, { price: number; change24hPct: number }>;
  onChangeLanguage: (lang: LanguageMode) => void;
  onLaunch: (destination: OpenerDestination) => void;
}

const PREVIEW_TICKERS = [
  { symbol: 'BTCUSDT', label: 'BTC/USDT' },
  { symbol: 'GC=F', label: 'GOLD' },
  { symbol: 'EURUSD=X', label: 'EUR/USD' },
];

export const AppOpener: React.FC<AppOpenerProps> = ({
  language,
  quotes,
  onChangeLanguage,
  onLaunch,
}) => {
  const prefersReduced = useReducedMotion();
  const isUrdu = language === 'roman_urdu';

  const quickModules: Array<{
    id: OpenerDestination;
    title: string;
    subtitle: string;
    Icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
  }> = [
    {
      id: 'terminal',
      title: isUrdu ? 'Live Charts' : 'Live Charts',
      subtitle: isUrdu ? 'SMC, FVG & AI Setups' : 'SMC, FVG & AI Setups',
      Icon: Activity,
      accentClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      id: 'strategist',
      title: isUrdu ? 'Voice Copilot' : 'Voice Copilot',
      subtitle: isUrdu ? 'Live Audio + Screen' : 'Live Voice + Screen',
      Icon: Mic,
      accentClass: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    },
    {
      id: 'screener',
      title: isUrdu ? 'Market Scan' : 'Screener',
      subtitle: isUrdu ? '12 Pairs Auto Scan' : 'Top 12 Pair Signals',
      Icon: Radar,
      accentClass: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    },
    {
      id: 'vision',
      title: isUrdu ? 'Chart Vision' : 'Chart Vision',
      subtitle: isUrdu ? 'Screenshot AI Read' : 'Read Any Screenshot',
      Icon: ImageIcon,
      accentClass: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
    },
  ];

  return (
    <motion.div
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col justify-between relative overflow-hidden"
    >
      {/* Subtle top atmospheric light field */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[280px] rounded-full bg-blue-600/12 blur-3xl"
      />

      {/* Top Opener Bar: Brand & Language Mode */}
      <div className="relative z-10 max-w-2xl w-full mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-3">
        <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
          TradeMaster AI
        </span>

        <div className="flex items-center gap-1 p-1 bg-[#0F1623] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeLanguage('en')}
            className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              language === 'en'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => onChangeLanguage('roman_urdu')}
            className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              language === 'roman_urdu'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Roman Urdu
          </button>
        </div>
      </div>

      {/* Main Centered Hero Opener */}
      <div className="relative z-10 flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-4 flex flex-col justify-center gap-5">
        {/* Animated Candlestick & Trajectory Emblem */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, scale: 0.94, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto w-24 h-24 rounded-3xl bg-[#0F1623] border border-slate-800/90 shadow-[0_16px_40px_rgba(0,0,0,0.45)] flex items-center justify-center p-3"
        >
          <svg viewBox="0 0 120 120" className="w-full h-full overflow-visible" aria-hidden="true">
            <line x1="16" y1="92" x2="104" y2="92" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" />

            {/* Bearish Candle */}
            <motion.g
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08, duration: 0.28 }}
            >
              <line x1="32" y1="48" x2="32" y2="86" stroke="#EF4444" strokeWidth="3" strokeLinecap="round" />
              <rect x="25" y="57" width="14" height="20" rx="3" fill="#EF4444" />
            </motion.g>

            {/* Bullish Reversal Candle */}
            <motion.g
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.16, duration: 0.28 }}
            >
              <line x1="60" y1="34" x2="60" y2="82" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
              <rect x="53" y="44" width="14" height="28" rx="3" fill="#10B981" />
            </motion.g>

            {/* Breakout Cobalt Candle */}
            <motion.g
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24, duration: 0.28 }}
            >
              <line x1="88" y1="18" x2="88" y2="68" stroke="#3B82F6" strokeWidth="3" strokeLinecap="round" />
              <rect x="81" y="26" width="14" height="32" rx="3" fill="#2563EB" />
            </motion.g>

            {/* Animated Signal Path */}
            <motion.path
              d="M 22 84 L 50 64 L 68 70 L 96 22"
              fill="none"
              stroke="#60A5FA"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ delay: 0.22, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            />
            <motion.circle
              cx="96"
              cy="22"
              r="4.5"
              fill="#93C5FD"
              initial={prefersReduced ? false : { scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.65, duration: 0.2 }}
            />
          </svg>
        </motion.div>

        {/* Headline & Subcopy */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.3 }}
          className="text-center space-y-2"
        >
          <div className="text-xs font-medium text-blue-400">
            {isUrdu
              ? 'Crypto · Gold · Forex · Stocks'
              : 'Crypto · Gold · Forex · Equities'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-100 text-balance max-w-md mx-auto">
            {isUrdu
              ? 'Aapka AI Trading Desk, Har Move Par Ready'
              : 'Your AI Market Desk, Ready in Seconds'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            {isUrdu
              ? 'Live charts, Smart Money levels, live voice screen-copilot aur risk management aik jagah.'
              : 'Real-time candlesticks, Smart Money structure, live voice screen-watching, and disciplined risk tools.'}
          </p>
        </motion.div>

        {/* Live Market Pulse Strip */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.3 }}
          className="grid grid-cols-3 gap-2"
        >
          {PREVIEW_TICKERS.map((item) => {
            const q = quotes[item.symbol];
            const isPositive = (q?.change24hPct ?? 0) >= 0;
            return (
              <button
                key={item.symbol}
                type="button"
                onClick={() => onLaunch('terminal')}
                className="p-2.5 rounded-xl bg-[#0F1623] border border-slate-800/90 hover:border-slate-700 text-left transition-colors active:scale-[0.98]"
              >
                <div className="text-[11px] font-medium text-slate-400 truncate">
                  {item.label}
                </div>
                <div className="text-xs sm:text-sm font-mono font-semibold text-slate-100 mt-0.5 truncate">
                  {q ? formatPrice(q.price, item.symbol) : 'Loading...'}
                </div>
                <div
                  className={`text-[11px] font-mono font-medium inline-flex items-center gap-0.5 mt-0.5 ${
                    q
                      ? isPositive
                        ? 'text-emerald-400'
                        : 'text-red-400'
                      : 'text-slate-500'
                  }`}
                >
                  {q ? (
                    <>
                      {isPositive ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : (
                        <ArrowDownRight className="w-3 h-3" />
                      )}
                      {isPositive ? '+' : ''}
                      {q.change24hPct.toFixed(2)}%
                    </>
                  ) : (
                    'Live feed'
                  )}
                </div>
              </button>
            );
          })}
        </motion.div>

        {/* 4 Instant-Launch Module Cards */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.26, duration: 0.3 }}
          className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
        >
          {quickModules.map((mod) => {
            const Icon = mod.Icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onLaunch(mod.id)}
                className="min-h-[82px] p-3 rounded-2xl bg-[#0F1623] border border-slate-800/90 hover:border-blue-500/50 text-left flex flex-col justify-between gap-2 transition-all active:scale-[0.98]"
              >
                <div
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center ${mod.accentClass}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                    {mod.title}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                    {mod.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </motion.div>
      </div>

      {/* Bottom Primary Launch CTA */}
      <div className="relative z-10 max-w-2xl w-full mx-auto px-4 sm:px-6 pb-6 pt-2 space-y-2.5">
        <button
          type="button"
          onClick={() => onLaunch('terminal')}
          className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-950/50 active:scale-[0.98] transition-all"
        >
          <span>{isUrdu ? 'Trading Terminal Kholen' : 'Enter Live Terminal'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 text-center">
          <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>
            {isUrdu
              ? 'Educational market analytics · Risk management always first'
              : 'Educational market intelligence · Always trade with a stop loss'}
          </span>
        </div>
      </div>
    </motion.div>
  );
};
