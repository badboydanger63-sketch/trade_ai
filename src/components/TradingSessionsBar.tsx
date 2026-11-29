import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import type { AssetCategory, LanguageMode } from '../types/trading.ts';

interface TradingSessionsBarProps {
  category: AssetCategory;
  language: LanguageMode;
}

interface SessionDef {
  id: string;
  name: string;
  openUtc: number;
  closeUtc: number;
}

// Standard UTC market session windows
const SESSIONS: SessionDef[] = [
  { id: 'sydney', name: 'Sydney', openUtc: 22, closeUtc: 7 },
  { id: 'tokyo', name: 'Tokyo', openUtc: 0, closeUtc: 9 },
  { id: 'london', name: 'London', openUtc: 8, closeUtc: 17 },
  { id: 'newyork', name: 'New York', openUtc: 13, closeUtc: 22 },
];

function isSessionOpen(hourUtc: number, openUtc: number, closeUtc: number): boolean {
  if (openUtc < closeUtc) {
    return hourUtc >= openUtc && hourUtc < closeUtc;
  }
  // Wraps midnight UTC (e.g. Sydney 22:00 - 07:00)
  return hourUtc >= openUtc || hourUtc < closeUtc;
}

function formatUtcWindow(openUtc: number, closeUtc: number): string {
  const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;
  return `${pad(openUtc)}–${pad(closeUtc)} UTC`;
}

export const TradingSessionsBar: React.FC<TradingSessionsBarProps> = ({
  category,
  language,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const utcHour = now.getUTCHours();
  const utcDay = now.getUTCDay(); // 0=Sun, 6=Sat
  const isWeekend = utcDay === 0 || utcDay === 6;
  const isUrdu = language === 'roman_urdu';

  const londonOpen = !isWeekend && isSessionOpen(utcHour, 8, 17);
  const nyOpen = !isWeekend && isSessionOpen(utcHour, 13, 22);
  const isOverlap = londonOpen && nyOpen;

  const utcTimeStr = now.toISOString().slice(11, 16) + ' UTC';

  let liquidityNote = '';
  if (category === 'crypto') {
    liquidityNote = isOverlap
      ? isUrdu
        ? 'London–NY Overlap · Tez volatility window'
        : 'London–NY Overlap · Peak institutional volume'
      : isUrdu
        ? 'Crypto 24/7 Open · Spreads normal'
        : 'Crypto 24/7 Open · Continuous liquidity';
  } else if (isWeekend) {
    liquidityNote = isUrdu
      ? 'Weekend Market Closed · Sirf Crypto live hai'
      : 'Traditional markets closed for weekend';
  } else if (isOverlap) {
    liquidityNote = isUrdu
      ? 'London–NY Overlap · Best Gold & Forex volume'
      : 'London–NY Overlap · Highest Forex & Gold liquidity';
  } else if (londonOpen || nyOpen) {
    liquidityNote = isUrdu
      ? 'Major session active · Normal spreads'
      : 'Major western session active';
  } else {
    liquidityNote = isUrdu
      ? 'Asian session · Range / lower volatility'
      : 'Asian session · Typically tighter ranges';
  }

  return (
    <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs">
        <Clock className="w-3.5 h-3.5 text-blue-400 shrink-0" />
        <span className="font-semibold text-slate-200">Market Sessions</span>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <span className="font-mono text-slate-400">{utcTimeStr}</span>
        <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
        <span
          className={`hidden sm:inline font-medium ${
            isOverlap ? 'text-emerald-400' : isWeekend && category !== 'crypto' ? 'text-amber-400' : 'text-slate-300'
          }`}
        >
          {liquidityNote}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-4 w-full sm:w-auto">
        {SESSIONS.map((s) => {
          const open = !isWeekend && isSessionOpen(utcHour, s.openUtc, s.closeUtc);
          return (
            <div
              key={s.id}
              title={formatUtcWindow(s.openUtc, s.closeUtc)}
              className="flex items-center justify-between sm:justify-start gap-1.5 text-[11px]"
            >
              <span className={open ? 'text-slate-100 font-medium' : 'text-slate-500'}>
                {s.name}
              </span>
              <span
                className={`font-mono font-semibold ${
                  open ? 'text-emerald-400' : 'text-slate-600'
                }`}
              >
                {open ? 'OPEN' : 'CLOSED'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
