import React, { useEffect, useRef, useState } from 'react';
import type { AITradeSetup, MarketSnapshot, PriceAlert } from '../types/trading.ts';
import { formatCandleTime, formatCompactNumber, formatPrice } from '../utils/format.ts';

interface CandlestickChartProps {
  snapshot: MarketSnapshot;
  aiSetup: AITradeSetup | null;
  alerts?: PriceAlert[];
}

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  snapshot,
  aiSetup,
  alerts = [],
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [showEma, setShowEma] = useState(true);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showSR, setShowSR] = useState(true);
  const [showSmc, setShowSmc] = useState(false);
  const [showAiLevels, setShowAiLevels] = useState(true);
  const [visibleBars, setVisibleBars] = useState<40 | 80 | 120>(80);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [size, setSize] = useState({ width: 800, height: 460 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        const nextHeight =
          rect.width < 540
            ? 340
            : Math.max(380, Math.min(500, Math.round(rect.width * 0.5)));
        setSize({ width: Math.floor(rect.width), height: nextHeight });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const allCandles = snapshot.candles;
  const sliceStart = Math.max(0, allCandles.length - visibleBars);
  const candles = allCandles.slice(sliceStart);
  const ema20Series = snapshot.indicators.ema20.slice(sliceStart);
  const ema50Series = snapshot.indicators.ema50.slice(sliceStart);
  const rsiSeries = snapshot.indicators.rsi14.slice(sliceStart);

  // Compute Bollinger Bands (20, 2) on full candle closes then slice
  const bbUpperAll: (number | null)[] = allCandles.map((_, idx) => {
    if (idx < 19) return null;
    const win = allCandles.slice(idx - 19, idx + 1).map((c) => c.close);
    const mean = win.reduce((s, v) => s + v, 0) / 20;
    const variance = win.reduce((s, v) => s + (v - mean) ** 2, 0) / 20;
    return mean + 2 * Math.sqrt(variance);
  });
  const bbLowerAll: (number | null)[] = allCandles.map((_, idx) => {
    if (idx < 19) return null;
    const win = allCandles.slice(idx - 19, idx + 1).map((c) => c.close);
    const mean = win.reduce((s, v) => s + v, 0) / 20;
    const variance = win.reduce((s, v) => s + (v - mean) ** 2, 0) / 20;
    return mean - 2 * Math.sqrt(variance);
  });
  const bbUpperSeries = bbUpperAll.slice(sliceStart);
  const bbLowerSeries = bbLowerAll.slice(sliceStart);

  const activeIdx = hoverIndex !== null && candles[hoverIndex] ? hoverIndex : candles.length - 1;
  const activeCandle = candles[activeIdx];
  const activeEma20 = ema20Series[activeIdx];
  const activeEma50 = ema50Series[activeIdx];
  const activeRsi = rsiSeries[activeIdx];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const width = size.width;
    const height = size.height;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const padLeft = 12;
    const padRight = 78;
    const padTop = 16;
    const padBottom = 26;
    const rsiGap = 14;
    const rsiHeight = 84;
    const chartWidth = Math.max(100, width - padLeft - padRight);
    const priceHeight = Math.max(180, height - padTop - padBottom - rsiHeight - rsiGap);
    const rsiTop = padTop + priceHeight + rsiGap;

    // Determine min/max prices including visible overlays
    let minPrice = Infinity;
    let maxPrice = -Infinity;
    let maxVol = 0;

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
      if (c.volume > maxVol) maxVol = c.volume;

      if (showEma) {
        const e20 = ema20Series[i];
        const e50 = ema50Series[i];
        if (e20 !== null) {
          minPrice = Math.min(minPrice, e20);
          maxPrice = Math.max(maxPrice, e20);
        }
        if (e50 !== null) {
          minPrice = Math.min(minPrice, e50);
          maxPrice = Math.max(maxPrice, e50);
        }
      }

      if (showBollinger) {
        const bu = bbUpperSeries[i];
        const bl = bbLowerSeries[i];
        if (bu !== null) maxPrice = Math.max(maxPrice, bu);
        if (bl !== null) minPrice = Math.min(minPrice, bl);
      }
    }

    if (showAiLevels && aiSetup && aiSetup.bias !== 'WAIT') {
      const levels = [aiSetup.entryLow, aiSetup.entryHigh, aiSetup.stopLoss, aiSetup.takeProfit1, aiSetup.takeProfit2];
      for (const lv of levels) {
        if (Number.isFinite(lv) && lv > 0 && Math.abs(lv - snapshot.price) / snapshot.price < 0.35) {
          minPrice = Math.min(minPrice, lv);
          maxPrice = Math.max(maxPrice, lv);
        }
      }
    }

    const range = Math.max(maxPrice - minPrice, snapshot.price * 0.002);
    minPrice -= range * 0.08;
    maxPrice += range * 0.08;

    const priceToY = (p: number) =>
      padTop + ((maxPrice - p) / (maxPrice - minPrice)) * priceHeight;
    const slotW = chartWidth / candles.length;
    const candleW = Math.max(2, Math.min(10, slotW * 0.66));
    const idxToX = (i: number) => padLeft + (i + 0.5) * slotW;

    // Grid lines (Price pane)
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.7)';
    ctx.lineWidth = 1;
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'left';

    const gridSteps = 5;
    for (let s = 0; s <= gridSteps; s++) {
      const p = minPrice + ((maxPrice - minPrice) * s) / gridSteps;
      const y = Math.round(priceToY(p)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + chartWidth, y);
      ctx.stroke();
      ctx.fillText(formatPrice(p, snapshot.symbol), padLeft + chartWidth + 6, y + 3.5);
    }

    // AI Entry Zone shading & levels
    if (showAiLevels && aiSetup) {
      const drawPriceLine = (price: number, color: string, label: string, dashed = true) => {
        if (!Number.isFinite(price) || price < minPrice || price > maxPrice) return;
        const y = Math.round(priceToY(price)) + 0.5;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        if (dashed) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + chartWidth, y);
        ctx.stroke();
        ctx.restore();

        // Right-edge tag
        ctx.fillStyle = color;
        ctx.fillRect(padLeft + chartWidth + 2, y - 8, padRight - 4, 16);
        ctx.fillStyle = '#090D16';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillText(label, padLeft + chartWidth + 5, y + 3.5);
      };

      const yLow = priceToY(aiSetup.entryLow);
      const yHigh = priceToY(aiSetup.entryHigh);
      const bandTop = Math.min(yLow, yHigh);
      const bandH = Math.max(4, Math.abs(yLow - yHigh));
      if (bandTop >= padTop && bandTop <= padTop + priceHeight) {
        ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
        ctx.fillRect(padLeft, bandTop, chartWidth, bandH);
      }

      drawPriceLine(aiSetup.takeProfit2, '#10B981', 'TP2', true);
      drawPriceLine(aiSetup.takeProfit1, '#10B981', 'TP1', true);
      drawPriceLine((aiSetup.entryLow + aiSetup.entryHigh) / 2, '#3B82F6', 'ENTRY', false);
      drawPriceLine(aiSetup.stopLoss, '#EF4444', 'SL', true);
    }

    // Support & Resistance levels
    if (showSR) {
      const drawSR = (levels: number[], color: string, prefix: string) => {
        levels.forEach((lvl, idx) => {
          if (lvl < minPrice || lvl > maxPrice) return;
          const y = Math.round(priceToY(lvl)) + 0.5;
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          ctx.moveTo(padLeft, y);
          ctx.lineTo(padLeft + chartWidth, y);
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = color;
          ctx.font = '10px "JetBrains Mono", monospace';
          ctx.fillText(`${prefix}${idx + 1}`, padLeft + 4, y - 4);
        });
      };
      drawSR(snapshot.indicators.supportLevels, 'rgba(16, 185, 129, 0.55)', 'S');
      drawSR(snapshot.indicators.resistanceLevels, 'rgba(239, 68, 68, 0.55)', 'R');
    }

    // Smart Money Concepts: Fair Value Gaps (FVG) & Break of Structure (BOS/CHoCH)
    if (showSmc) {
      const fvgs = snapshot.indicators.fairValueGaps || [];
      for (const fvg of fvgs) {
        if (fvg.top < minPrice || fvg.bottom > maxPrice) continue;
        const relStart = fvg.startIndex - sliceStart;
        if (relStart < -10) continue;
        const xStart = idxToX(Math.max(0, relStart));
        const yTop = Math.max(padTop, priceToY(fvg.top));
        const yBot = Math.min(padTop + priceHeight, priceToY(fvg.bottom));
        const rectH = Math.max(3, yBot - yTop);
        ctx.fillStyle =
          fvg.type === 'bullish' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)';
        ctx.fillRect(xStart, yTop, padLeft + chartWidth - xStart, rectH);
        ctx.fillStyle = fvg.type === 'bullish' ? '#34D399' : '#F87171';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText(fvg.type === 'bullish' ? 'FVG+' : 'FVG-', xStart + 4, yTop + 10);
      }

      const events = snapshot.indicators.structureEvents || [];
      for (const ev of events) {
        const relIdx = ev.index - sliceStart;
        if (relIdx < 0 || relIdx >= candles.length) continue;
        if (ev.price < minPrice || ev.price > maxPrice) continue;
        const y = Math.round(priceToY(ev.price)) + 0.5;
        const x = idxToX(relIdx);
        ctx.save();
        ctx.strokeStyle = ev.direction === 'bullish' ? '#34D399' : '#F87171';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(Math.max(padLeft, x - 45), y);
        ctx.lineTo(Math.min(padLeft + chartWidth, x + 25), y);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = ev.direction === 'bullish' ? '#34D399' : '#F87171';
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        ctx.fillText(ev.type, Math.max(padLeft + 4, x - 38), y - 3);
      }
    }

    // Active Price Alerts
    for (const al of alerts) {
      if (al.symbol !== snapshot.symbol || al.triggered) continue;
      if (al.targetPrice < minPrice || al.targetPrice > maxPrice) continue;
      const y = Math.round(priceToY(al.targetPrice)) + 0.5;
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + chartWidth, y);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#F59E0B';
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillText('ALERT', padLeft + 6, y - 4);
    }

    // Volume histogram in bottom 16% of price pane
    if (maxVol > 0) {
      const volMaxH = priceHeight * 0.16;
      for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        const x = idxToX(i) - candleW / 2;
        const h = (c.volume / maxVol) * volMaxH;
        const y = padTop + priceHeight - h;
        ctx.fillStyle = c.close >= c.open ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)';
        ctx.fillRect(x, y, candleW, h);
      }
    }

    // Candlesticks
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const cx = idxToX(i);
      const isBull = c.close >= c.open;
      const color = isBull ? '#10B981' : '#EF4444';

      const yHigh = priceToY(c.high);
      const yLow = priceToY(c.low);
      const yOpen = priceToY(c.open);
      const yClose = priceToY(c.close);

      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(cx) + 0.5, yHigh);
      ctx.lineTo(Math.round(cx) + 0.5, yLow);
      ctx.stroke();

      const bodyTop = Math.min(yOpen, yClose);
      const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
      ctx.fillStyle = color;
      ctx.fillRect(cx - candleW / 2, bodyTop, candleW, bodyH);
    }

    // Bollinger Bands (20, 2)
    if (showBollinger) {
      const drawBand = (series: (number | null)[]) => {
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < series.length; i++) {
          const val = series[i];
          if (val === null) continue;
          const x = idxToX(i);
          const y = priceToY(val);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
        ctx.restore();
      };
      drawBand(bbUpperSeries);
      drawBand(bbLowerSeries);
    }

    // EMA lines
    if (showEma) {
      const drawLine = (series: (number | null)[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < series.length; i++) {
          const val = series[i];
          if (val === null) continue;
          const x = idxToX(i);
          const y = priceToY(val);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      };
      drawLine(ema20Series, '#38BDF8');
      drawLine(ema50Series, '#F59E0B');
    }

    // Current price dashed line
    const lastPriceY = Math.round(priceToY(snapshot.price)) + 0.5;
    const isUp = snapshot.change24hPct >= 0;
    ctx.save();
    ctx.strokeStyle = isUp ? 'rgba(16, 185, 129, 0.75)' : 'rgba(239, 68, 68, 0.75)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(padLeft, lastPriceY);
    ctx.lineTo(padLeft + chartWidth, lastPriceY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = isUp ? '#10B981' : '#EF4444';
    ctx.fillRect(padLeft + chartWidth + 2, lastPriceY - 9, padRight - 4, 18);
    ctx.fillStyle = '#090D16';
    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.fillText(formatPrice(snapshot.price, snapshot.symbol), padLeft + chartWidth + 5, lastPriceY + 3.5);

    // RSI(14) Sub-pane
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padLeft, rsiTop, chartWidth, rsiHeight);

    const rsiToY = (r: number) => rsiTop + ((100 - r) / 100) * rsiHeight;
    [70, 50, 30].forEach((lvl) => {
      const ry = Math.round(rsiToY(lvl)) + 0.5;
      ctx.save();
      ctx.strokeStyle = lvl === 50 ? 'rgba(51, 65, 85, 0.45)' : 'rgba(148, 163, 184, 0.25)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, ry);
      ctx.lineTo(padLeft + chartWidth, ry);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#64748B';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillText(String(lvl), padLeft + chartWidth + 6, ry + 3);
    });

    // RSI 30-70 band shading
    ctx.fillStyle = 'rgba(139, 92, 246, 0.06)';
    ctx.fillRect(padLeft, rsiToY(70), chartWidth, rsiToY(30) - rsiToY(70));

    // RSI curve
    ctx.strokeStyle = '#A78BFA';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let rsiStarted = false;
    for (let i = 0; i < rsiSeries.length; i++) {
      const r = rsiSeries[i];
      if (r === null) continue;
      const x = idxToX(i);
      const y = rsiToY(r);
      if (!rsiStarted) {
        ctx.moveTo(x, y);
        rsiStarted = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('RSI(14)', padLeft + 6, rsiTop + 13);

    // X-axis time ticks
    ctx.fillStyle = '#64748B';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    const labelCount = Math.min(6, Math.max(3, Math.floor(chartWidth / 130)));
    for (let k = 0; k < labelCount; k++) {
      const idx = Math.min(candles.length - 1, Math.round((k * (candles.length - 1)) / (labelCount - 1)));
      const x = idxToX(idx);
      ctx.fillText(formatCandleTime(candles[idx].time, snapshot.timeframe), x, height - 8);
    }

    // Crosshair on hover/touch
    if (hoverIndex !== null && candles[hoverIndex]) {
      const hx = Math.round(idxToX(hoverIndex)) + 0.5;
      const hy = Math.round(priceToY(candles[hoverIndex].close)) + 0.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, padTop);
      ctx.lineTo(hx, rsiTop + rsiHeight);
      ctx.moveTo(padLeft, hy);
      ctx.lineTo(padLeft + chartWidth, hy);
      ctx.stroke();
      ctx.restore();
    }
  }, [
    candles,
    snapshot,
    aiSetup,
    alerts,
    showEma,
    showBollinger,
    showSR,
    showSmc,
    showAiLevels,
    hoverIndex,
    size,
    sliceStart,
    ema20Series,
    ema50Series,
    rsiSeries,
    bbUpperSeries,
    bbLowerSeries,
  ]);

  const updateCrosshairByClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const padLeft = 12;
    const padRight = 78;
    const chartWidth = Math.max(100, size.width - padLeft - padRight);
    const rel = (x - padLeft) / chartWidth;
    if (rel < 0 || rel > 1) {
      setHoverIndex(null);
      return;
    }
    const idx = Math.min(candles.length - 1, Math.max(0, Math.floor(rel * candles.length)));
    setHoverIndex(idx);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    updateCrosshairByClientX(e.clientX);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches[0]) {
      updateCrosshairByClientX(e.touches[0].clientX);
    }
  };

  return (
    <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
      {/* Chart Overlay Controls & Live OHLCV Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800/80 bg-[#0C121D]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-300">
          {activeCandle && (
            <>
              <span className="text-slate-400">
                {formatCandleTime(activeCandle.time, snapshot.timeframe)}
              </span>
              <span>
                O <span className="text-slate-100">{formatPrice(activeCandle.open, snapshot.symbol)}</span>
              </span>
              <span>
                H <span className="text-slate-100">{formatPrice(activeCandle.high, snapshot.symbol)}</span>
              </span>
              <span>
                L <span className="text-slate-100">{formatPrice(activeCandle.low, snapshot.symbol)}</span>
              </span>
              <span>
                C{' '}
                <span className={activeCandle.close >= activeCandle.open ? 'text-emerald-400' : 'text-red-400'}>
                  {formatPrice(activeCandle.close, snapshot.symbol)}
                </span>
              </span>
              <span className="hidden sm:inline text-slate-400">
                Vol <span className="text-slate-200">{formatCompactNumber(activeCandle.volume)}</span>
              </span>
            </>
          )}
          {showEma && (
            <>
              <span className="hidden md:inline text-sky-400">
                EMA20 {activeEma20 ? formatPrice(activeEma20, snapshot.symbol) : '—'}
              </span>
              <span className="hidden md:inline text-amber-400">
                EMA50 {activeEma50 ? formatPrice(activeEma50, snapshot.symbol) : '—'}
              </span>
            </>
          )}
          <span className="text-violet-400">
            RSI {activeRsi !== null && activeRsi !== undefined ? activeRsi.toFixed(1) : '—'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
          <div className="flex items-center gap-0.5 p-0.5 bg-[#090D16] border border-slate-800 rounded mr-1 shrink-0">
            {([40, 80, 120] as const).map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => {
                  setVisibleBars(count);
                  setHoverIndex(null);
                }}
                className={`px-2 py-0.5 text-[11px] font-mono rounded transition-colors whitespace-nowrap ${
                  visibleBars === count
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {count}B
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              showEma
                ? 'bg-slate-800 text-sky-300 border-slate-700'
                : 'bg-transparent text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            EMA 20/50
          </button>
          <button
            type="button"
            onClick={() => setShowBollinger((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              showBollinger
                ? 'bg-slate-800 text-slate-200 border-slate-700'
                : 'bg-transparent text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            BB 20
          </button>
          <button
            type="button"
            onClick={() => setShowSR((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              showSR
                ? 'bg-slate-800 text-emerald-300 border-slate-700'
                : 'bg-transparent text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            S/R
          </button>
          <button
            type="button"
            onClick={() => setShowSmc((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              showSmc
                ? 'bg-slate-800 text-amber-300 border-slate-700'
                : 'bg-transparent text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            SMC / FVG
          </button>
          {aiSetup && (
            <button
              type="button"
              onClick={() => setShowAiLevels((v) => !v)}
              className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                showAiLevels
                  ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                  : 'bg-transparent text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              AI Lines
            </button>
          )}
        </div>
      </div>

      {/* Canvas Container */}
      <div ref={containerRef} className="w-full relative select-none">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIndex(null)}
          onTouchStart={handleTouchMove}
          onTouchMove={handleTouchMove}
          onTouchEnd={() => setHoverIndex(null)}
          className="block w-full cursor-crosshair touch-pan-y"
        />
      </div>
    </div>
  );
};
