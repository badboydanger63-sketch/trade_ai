import type {
  Candle,
  FairValueGap,
  StructureEvent,
  TechnicalIndicators,
} from '../types/trading.ts';

export function computeEMA(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return result;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let prevEma = sum / period;
  result[period - 1] = prevEma;

  const multiplier = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prevEma = (values[i] - prevEma) * multiplier + prevEma;
    result[i] = prevEma;
  }
  return result;
}

export function computeRSI(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  const calcRsi = (g: number, l: number) => {
    if (l === 0) return 100;
    const rs = g / l;
    return 100 - 100 / (1 + rs);
  };

  result[period] = calcRsi(avgGain, avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = calcRsi(avgGain, avgLoss);
  }

  return result;
}

export function computeMACD(
  closes: number[],
  fast = 12,
  slow = 26,
  signal = 9,
): {
  macdLine: (number | null)[];
  signalLine: (number | null)[];
  histogram: (number | null)[];
} {
  const emaFast = computeEMA(closes, fast);
  const emaSlow = computeEMA(closes, slow);

  const macdLine: (number | null)[] = closes.map((_, i) => {
    const f = emaFast[i];
    const s = emaSlow[i];
    return f !== null && s !== null ? f - s : null;
  });

  const validMacdValues: number[] = [];
  const validIndices: number[] = [];
  macdLine.forEach((v, idx) => {
    if (v !== null) {
      validMacdValues.push(v);
      validIndices.push(idx);
    }
  });

  const signalEma = computeEMA(validMacdValues, signal);
  const signalLine: (number | null)[] = new Array(closes.length).fill(null);
  const histogram: (number | null)[] = new Array(closes.length).fill(null);

  validIndices.forEach((origIdx, j) => {
    const sig = signalEma[j];
    const m = macdLine[origIdx];
    if (sig !== null && m !== null) {
      signalLine[origIdx] = sig;
      histogram[origIdx] = m - sig;
    }
  });

  return { macdLine, signalLine, histogram };
}

export function computeATR(candles: Candle[], period = 14): number | null {
  if (candles.length <= period) return null;
  const trueRanges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i];
    const prev = candles[i - 1];
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close),
    );
    trueRanges.push(tr);
  }

  let atr = trueRanges.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trueRanges.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
  }
  return atr;
}

export function computeSupportResistance(candles: Candle[]): {
  supportLevels: number[];
  resistanceLevels: number[];
} {
  if (candles.length < 10) return { supportLevels: [], resistanceLevels: [] };

  const currentPrice = candles[candles.length - 1].close;
  const swingHighs: number[] = [];
  const swingLows: number[] = [];

  for (let i = 2; i < candles.length - 2; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    if (
      h >= candles[i - 1].high &&
      h >= candles[i - 2].high &&
      h >= candles[i + 1].high &&
      h >= candles[i + 2].high
    ) {
      swingHighs.push(h);
    }
    if (
      l <= candles[i - 1].low &&
      l <= candles[i - 2].low &&
      l <= candles[i + 1].low &&
      l <= candles[i + 2].low
    ) {
      swingLows.push(l);
    }
  }

  const cluster = (levels: number[], tolerancePct = 0.004) => {
    const sorted = [...levels].sort((a, b) => a - b);
    const clusters: number[][] = [];
    for (const lvl of sorted) {
      const lastCluster = clusters[clusters.length - 1];
      if (lastCluster && Math.abs(lvl - lastCluster[0]) / Math.max(lvl, 1e-8) <= tolerancePct) {
        lastCluster.push(lvl);
      } else {
        clusters.push([lvl]);
      }
    }
    return clusters.map((c) => c.reduce((a, b) => a + b, 0) / c.length);
  };

  const supports = cluster(swingLows.filter((l) => l < currentPrice))
    .sort((a, b) => b - a)
    .slice(0, 3);
  const resistances = cluster(swingHighs.filter((h) => h > currentPrice))
    .sort((a, b) => a - b)
    .slice(0, 3);

  return {
    supportLevels: supports,
    resistanceLevels: resistances,
  };
}

export function computeFairValueGaps(candles: Candle[]): FairValueGap[] {
  const gaps: FairValueGap[] = [];
  if (candles.length < 5) return gaps;

  for (let i = 2; i < candles.length; i++) {
    const c0 = candles[i - 2];
    const c2 = candles[i];

    // Bullish FVG: gap between candle[i-2].high and candle[i].low
    if (c2.low > c0.high) {
      const top = c2.low;
      const bottom = c0.high;
      let mitigated = false;
      for (let j = i + 1; j < candles.length; j++) {
        if (candles[j].low <= bottom) {
          mitigated = true;
          break;
        }
      }
      if (!mitigated) {
        gaps.push({ type: 'bullish', startIndex: i - 2, top, bottom, mitigated: false });
      }
    }

    // Bearish FVG: gap between candle[i-2].low and candle[i].high
    if (c2.high < c0.low) {
      const top = c0.low;
      const bottom = c2.high;
      let mitigated = false;
      for (let j = i + 1; j < candles.length; j++) {
        if (candles[j].high >= top) {
          mitigated = true;
          break;
        }
      }
      if (!mitigated) {
        gaps.push({ type: 'bearish', startIndex: i - 2, top, bottom, mitigated: false });
      }
    }
  }

  return gaps.slice(-4);
}

export function computeStructureEvents(candles: Candle[]): StructureEvent[] {
  const events: StructureEvent[] = [];
  if (candles.length < 15) return events;

  let lastSwingHigh: { index: number; price: number } | null = null;
  let lastSwingLow: { index: number; price: number } | null = null;
  let currentTrend: 'bullish' | 'bearish' | null = null;

  for (let i = 3; i < candles.length - 2; i++) {
    const h = candles[i].high;
    const l = candles[i].low;

    if (
      h > candles[i - 1].high &&
      h > candles[i - 2].high &&
      h > candles[i + 1].high &&
      h > candles[i + 2].high
    ) {
      lastSwingHigh = { index: i, price: h };
    }
    if (
      l < candles[i - 1].low &&
      l < candles[i - 2].low &&
      l < candles[i + 1].low &&
      l < candles[i + 2].low
    ) {
      lastSwingLow = { index: i, price: l };
    }

    if (lastSwingHigh && candles[i].close > lastSwingHigh.price && i > lastSwingHigh.index) {
      const isChoch = currentTrend === 'bearish';
      events.push({
        type: isChoch ? 'CHoCH' : 'BOS',
        direction: 'bullish',
        index: i,
        price: lastSwingHigh.price,
      });
      currentTrend = 'bullish';
      lastSwingHigh = null;
    } else if (lastSwingLow && candles[i].close < lastSwingLow.price && i > lastSwingLow.index) {
      const isChoch = currentTrend === 'bullish';
      events.push({
        type: isChoch ? 'CHoCH' : 'BOS',
        direction: 'bearish',
        index: i,
        price: lastSwingLow.price,
      });
      currentTrend = 'bearish';
      lastSwingLow = null;
    }
  }

  return events.slice(-4);
}

export function analyzeTechnicalIndicators(candles: Candle[]): TechnicalIndicators {
  const closes = candles.map((c) => c.close);
  const ema20 = computeEMA(closes, 20);
  const ema50 = computeEMA(closes, 50);
  const rsi14 = computeRSI(closes, 14);
  const { macdLine, signalLine, histogram } = computeMACD(closes, 12, 26, 9);
  const atr14 = computeATR(candles, 14);
  const { supportLevels, resistanceLevels } = computeSupportResistance(candles);
  const fairValueGaps = computeFairValueGaps(candles);
  const structureEvents = computeStructureEvents(candles);

  const lastIdx = candles.length - 1;
  const latestClose = closes[lastIdx] ?? 0;
  const latestEma20 = ema20[lastIdx] ?? null;
  const latestEma50 = ema50[lastIdx] ?? null;
  const latestRsi = rsi14[lastIdx] ?? null;
  const latestMacd = macdLine[lastIdx] ?? null;
  const latestMacdSignal = signalLine[lastIdx] ?? null;

  let trendBias: 'Bullish' | 'Bearish' | 'Consolidating' = 'Consolidating';
  if (latestEma20 !== null && latestEma50 !== null) {
    if (latestClose > latestEma20 && latestEma20 > latestEma50) {
      trendBias = 'Bullish';
    } else if (latestClose < latestEma20 && latestEma20 < latestEma50) {
      trendBias = 'Bearish';
    }
  }

  // Quantitative sudden volatility / spike guard (Anti-FOMO regime detection)
  const latestCandle = candles[lastIdx];
  const recentWindow = candles.slice(-3);
  const latestRange = latestCandle ? latestCandle.high - latestCandle.low : 0;
  const maxRecentRange =
    recentWindow.length > 0 ? Math.max(...recentWindow.map((c) => c.high - c.low)) : 0;
  const spikeRatio =
    atr14 && atr14 > 0 ? Number((maxRecentRange / atr14).toFixed(2)) : 1;

  const latestBody = latestCandle ? Math.abs(latestCandle.close - latestCandle.open) : 0;
  const highWickDominance =
    latestRange > 0 && atr14 && latestRange >= atr14 * 1.5 && latestBody / latestRange < 0.32;

  let volatilityRegime: 'Calm' | 'Elevated' | 'Turbulent' = 'Calm';
  let turbulenceReason = 'Normal candle expansion — standard structure conditions.';

  if (spikeRatio >= 2.2 || highWickDominance) {
    volatilityRegime = 'Turbulent';
    turbulenceReason = highWickDominance
      ? `Wide stop-hunt wicks (${spikeRatio.toFixed(1)}x ATR) — wait for candle close & retest before entry.`
      : `Sudden price expansion (${spikeRatio.toFixed(1)}x normal ATR) — avoid FOMO entries until volatility settles.`;
  } else if (spikeRatio >= 1.45) {
    volatilityRegime = 'Elevated';
    turbulenceReason = `Active momentum (${spikeRatio.toFixed(1)}x ATR) — keep position sizing strict and confirm candle close.`;
  }

  return {
    ema20,
    ema50,
    rsi14,
    macdLine,
    signalLine,
    histogram,
    atr14,
    supportLevels,
    resistanceLevels,
    latestRsi,
    latestMacd,
    latestMacdSignal,
    latestEma20,
    latestEma50,
    trendBias,
    volatilityRegime,
    spikeRatio,
    turbulenceReason,
    fairValueGaps,
    structureEvents,
  };
}
