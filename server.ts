import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { DEFAULT_INSTRUMENTS } from './src/data/instruments.ts';
import { analyzeTechnicalIndicators } from './src/utils/indicators.ts';
import type {
  AssetCategory,
  Candle,
  GroundingSource,
  LanguageMode,
  MarketInstrument,
  MarketSnapshot,
  MTFTimeframeSummary,
  ScreenerRow,
  Timeframe,
} from './src/types/trading.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const GEMINI_LIVE_MODEL = 'gemini-3.8-live';

const VALID_TIMEFRAMES: Timeframe[] = ['15m', '1h', '4h', '1d'];
const SYMBOL_REGEX = /^[A-Z0-9.=/-]{1,20}$/;
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_AUDIO_MIMES = new Set(['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleGeminiError(res: Response, err: unknown, fallbackMessage: string) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'GEMINI_API_KEY_MISSING') {
    return res.status(503).json({
      error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return res.status(403).json({
      error: 'Gemini API key is invalid or lacks permission. Please verify it in Settings > Secrets.',
    });
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return res.status(429).json({
      error: 'Gemini API rate limit or quota reached. Please try again shortly or check your API plan.',
    });
  }
  console.error('[Gemini Error]', err);
  return res.status(502).json({
    error: `${fallbackMessage}: ${msg}`,
  });
}

function resolveInstrument(rawSymbol: string): MarketInstrument {
  const clean = rawSymbol.trim().toUpperCase();
  const known = DEFAULT_INSTRUMENTS.find((i) => i.symbol === clean);
  if (known) return known;

  if (clean.endsWith('USDT') || clean.endsWith('USD') && !clean.includes('=X')) {
    const base = clean.replace(/USDT$/, '').replace(/USD$/, '');
    return {
      symbol: clean.endsWith('USDT') ? clean : `${base}USDT`,
      displaySymbol: `${base}/USDT`,
      name: base,
      category: 'crypto',
    };
  }
  if (clean.includes('=X')) {
    const pair = clean.replace('=X', '');
    return {
      symbol: clean,
      displaySymbol: pair.length === 6 ? `${pair.slice(0, 3)}/${pair.slice(3)}` : pair,
      name: pair,
      category: 'forex',
    };
  }
  if (clean.includes('=F')) {
    return {
      symbol: clean,
      displaySymbol: clean,
      name: clean,
      category: 'commodities',
    };
  }
  return {
    symbol: clean,
    displaySymbol: clean,
    name: clean,
    category: 'stocks',
  };
}

async function fetchCryptoCandles(
  symbol: string,
  timeframe: Timeframe,
): Promise<{
  candles: Candle[];
  change24hPct: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  source: string;
}> {
  // Primary: Binance Vision public market data endpoint
  try {
    const klinesUrl = `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(timeframe)}&limit=120`;
    const tickerUrl = `https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${encodeURIComponent(symbol)}`;

    const [klinesRes, tickerRes] = await Promise.all([
      fetch(klinesUrl, { signal: AbortSignal.timeout(8000) }),
      fetch(tickerUrl, { signal: AbortSignal.timeout(8000) }),
    ]);

    if (klinesRes.ok) {
      const rawKlines = (await klinesRes.json()) as unknown[][];
      if (Array.isArray(rawKlines) && rawKlines.length > 0) {
        const candles: Candle[] = rawKlines.map((row) => ({
          time: Number(row[0]),
          open: Number(row[1]),
          high: Number(row[2]),
          low: Number(row[3]),
          close: Number(row[4]),
          volume: Number(row[5]),
        }));

        let change24hPct = 0;
        let high24h = Math.max(...candles.slice(-24).map((c) => c.high));
        let low24h = Math.min(...candles.slice(-24).map((c) => c.low));
        let volume24h = candles.slice(-24).reduce((s, c) => s + c.volume, 0);

        if (tickerRes.ok) {
          const ticker = (await tickerRes.json()) as Record<string, string>;
          change24hPct = Number(ticker.priceChangePercent) || 0;
          high24h = Number(ticker.highPrice) || high24h;
          low24h = Number(ticker.lowPrice) || low24h;
          volume24h = Number(ticker.quoteVolume) || volume24h;
        }

        return {
          candles,
          change24hPct,
          high24h,
          low24h,
          volume24h,
          source: 'Binance Market Feed',
        };
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // Fallback: CryptoCompare public API
  const fsym = symbol.replace(/USDT$/, '').replace(/USD$/, '');
  const endpoint =
    timeframe === '1d'
      ? 'histoday'
      : timeframe === '15m'
        ? 'histominute'
        : 'histohour';
  const aggregate = timeframe === '15m' ? 15 : timeframe === '4h' ? 4 : 1;
  const limit = 120;

  const ccUrl = `https://min-api.cryptocompare.com/data/v2/${endpoint}?fsym=${encodeURIComponent(fsym)}&tsym=USD&limit=${limit}&aggregate=${aggregate}`;
  const ccRes = await fetch(ccUrl, { signal: AbortSignal.timeout(8000) });
  if (!ccRes.ok) {
    throw new Error(`Unable to load market data for ${symbol}`);
  }
  const ccJson = (await ccRes.json()) as {
    Response?: string;
    Message?: string;
    Data?: { Data?: Array<{ time: number; open: number; high: number; low: number; close: number; volumeto: number }> };
  };

  const rows = ccJson.Data?.Data;
  if (!rows || rows.length === 0) {
    throw new Error(ccJson.Message || `No market data found for ${symbol}`);
  }

  const candles: Candle[] = rows
    .filter((r) => r.close > 0)
    .map((r) => ({
      time: r.time * 1000,
      open: r.open,
      high: r.high,
      low: r.low,
      close: r.close,
      volume: r.volumeto || 0,
    }));

  const first = candles[Math.max(0, candles.length - 25)]?.open || candles[0].open;
  const last = candles[candles.length - 1].close;
  const change24hPct = first > 0 ? ((last - first) / first) * 100 : 0;

  return {
    candles,
    change24hPct,
    high24h: Math.max(...candles.slice(-24).map((c) => c.high)),
    low24h: Math.min(...candles.slice(-24).map((c) => c.low)),
    volume24h: candles.slice(-24).reduce((s, c) => s + c.volume, 0),
    source: 'CryptoCompare Market Feed',
  };
}

function aggregateCandles4h(hourly: Candle[]): Candle[] {
  const buckets = new Map<number, Candle[]>();
  const fourHoursMs = 4 * 60 * 60 * 1000;

  for (const c of hourly) {
    const bucketKey = Math.floor(c.time / fourHoursMs) * fourHoursMs;
    const list = buckets.get(bucketKey) || [];
    list.push(c);
    buckets.set(bucketKey, list);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([bucketTime, group]) => ({
      time: bucketTime,
      open: group[0].open,
      high: Math.max(...group.map((g) => g.high)),
      low: Math.min(...group.map((g) => g.low)),
      close: group[group.length - 1].close,
      volume: group.reduce((s, g) => s + g.volume, 0),
    }));
}

async function fetchYahooCandles(
  symbol: string,
  timeframe: Timeframe,
): Promise<{
  candles: Candle[];
  change24hPct: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  source: string;
}> {
  const intervalMap: Record<Timeframe, { interval: string; range: string }> = {
    '15m': { interval: '15m', range: '5d' },
    '1h': { interval: '60m', range: '1mo' },
    '4h': { interval: '60m', range: '3mo' },
    '1d': { interval: '1d', range: '6mo' },
  };
  const { interval, range } = intervalMap[timeframe];
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; TradeMasterAI/1.0)',
    },
    signal: AbortSignal.timeout(9000),
  });

  if (!res.ok) {
    throw new Error(`Market feed returned status ${res.status} for ${symbol}`);
  }

  const json = (await res.json()) as {
    chart?: {
      error?: { description?: string };
      result?: Array<{
        meta?: {
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
          regularMarketVolume?: number;
        };
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: (number | null)[];
            high?: (number | null)[];
            low?: (number | null)[];
            close?: (number | null)[];
            volume?: (number | null)[];
          }>;
        };
      }>;
    };
  };

  if (json.chart?.error) {
    throw new Error(json.chart.error.description || `Invalid symbol ${symbol}`);
  }

  const result = json.chart?.result?.[0];
  const timestamps = result?.timestamp || [];
  const quote = result?.indicators?.quote?.[0];
  if (!result || !quote || timestamps.length === 0) {
    throw new Error(`No historical candles returned for ${symbol}`);
  }

  let candles: Candle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i] ?? 0;
    if (o != null && h != null && l != null && c != null && Number.isFinite(c)) {
      candles.push({
        time: timestamps[i] * 1000,
        open: o,
        high: h,
        low: l,
        close: c,
        volume: v,
      });
    }
  }

  if (timeframe === '4h') {
    candles = aggregateCandles4h(candles);
  }
  candles = candles.slice(-120);

  if (candles.length === 0) {
    throw new Error(`Empty candle series for ${symbol}`);
  }

  const meta = result.meta;
  const current = meta?.regularMarketPrice ?? candles[candles.length - 1].close;
  const prevClose = meta?.previousClose ?? meta?.chartPreviousClose ?? candles[Math.max(0, candles.length - 2)].close;
  const change24hPct = prevClose > 0 ? ((current - prevClose) / prevClose) * 100 : 0;

  return {
    candles,
    change24hPct,
    high24h: meta?.regularMarketDayHigh ?? Math.max(...candles.slice(-12).map((c) => c.high)),
    low24h: meta?.regularMarketDayLow ?? Math.min(...candles.slice(-12).map((c) => c.low)),
    volume24h: meta?.regularMarketVolume ?? candles.slice(-12).reduce((s, c) => s + c.volume, 0),
    source: 'Yahoo Finance Market Feed',
  };
}

function extractGroundingSources(response: unknown): GroundingSource[] {
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };
  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title || uri;
    if (uri && (uri.startsWith('https://') || uri.startsWith('http://')) && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ title: title || 'Market Source', uri });
    }
  }
  return sources.slice(0, 6);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Watchlist batch quote endpoint
  app.get('/api/market/quotes', async (_req: Request, res: Response) => {
    try {
      const cryptoSymbols = DEFAULT_INSTRUMENTS.filter((i) => i.category === 'crypto').map(
        (i) => i.symbol,
      );
      const quoteMap: Record<string, { price: number; change24hPct: number }> = {};

      // Batch Binance Vision 24hr tickers
      try {
        const encodedSymbols = encodeURIComponent(JSON.stringify(cryptoSymbols));
        const binanceRes = await fetch(
          `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodedSymbols}`,
          { signal: AbortSignal.timeout(6000) },
        );
        if (binanceRes.ok) {
          const rows = (await binanceRes.json()) as Array<{
            symbol: string;
            lastPrice: string;
            priceChangePercent: string;
          }>;
          for (const row of rows) {
            quoteMap[row.symbol] = {
              price: Number(row.lastPrice),
              change24hPct: Number(row.priceChangePercent),
            };
          }
        }
      } catch {
        // Ignore partial watchlist failure
      }

      // Fetch non-crypto quick quotes concurrently
      const nonCrypto = DEFAULT_INSTRUMENTS.filter((i) => i.category !== 'crypto');
      await Promise.allSettled(
        nonCrypto.map(async (inst) => {
          const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(inst.symbol)}?interval=1d&range=2d`;
          const r = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TradeMasterAI/1.0)' },
            signal: AbortSignal.timeout(5000),
          });
          if (!r.ok) return;
          const j = (await r.json()) as {
            chart?: {
              result?: Array<{
                meta?: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number };
              }>;
            };
          };
          const meta = j.chart?.result?.[0]?.meta;
          const price = meta?.regularMarketPrice;
          const prev = meta?.previousClose ?? meta?.chartPreviousClose;
          if (price != null && Number.isFinite(price)) {
            const pct = prev && prev > 0 ? ((price - prev) / prev) * 100 : 0;
            quoteMap[inst.symbol] = { price, change24hPct: pct };
          }
        }),
      );

      res.json({ quotes: quoteMap, updatedAt: new Date().toISOString() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch watchlist quotes';
      res.status(502).json({ error: message });
    }
  });

  // Live OHLCV + Technical Indicators endpoint
  app.get('/api/market/candles', async (req: Request, res: Response) => {
    try {
      const rawSymbol = String(req.query.symbol || 'BTCUSDT').toUpperCase();
      const rawTimeframe = String(req.query.timeframe || '1h') as Timeframe;

      if (!SYMBOL_REGEX.test(rawSymbol)) {
        return res.status(400).json({ error: 'Invalid ticker symbol format.' });
      }
      if (!VALID_TIMEFRAMES.includes(rawTimeframe)) {
        return res.status(400).json({ error: 'Invalid timeframe. Use 15m, 1h, 4h, or 1d.' });
      }

      const instrument = resolveInstrument(rawSymbol);
      const feed =
        instrument.category === 'crypto'
          ? await fetchCryptoCandles(instrument.symbol, rawTimeframe)
          : await fetchYahooCandles(instrument.symbol, rawTimeframe);

      const indicators = analyzeTechnicalIndicators(feed.candles);
      const latestCandle = feed.candles[feed.candles.length - 1];

      const snapshot: MarketSnapshot = {
        symbol: instrument.symbol,
        displaySymbol: instrument.displaySymbol,
        name: instrument.name,
        category: instrument.category as AssetCategory,
        timeframe: rawTimeframe,
        price: latestCandle.close,
        change24hPct: feed.change24hPct,
        high24h: feed.high24h,
        low24h: feed.low24h,
        volume24h: feed.volume24h,
        source: feed.source,
        fetchedAt: new Date().toISOString(),
        candles: feed.candles,
        indicators,
      };

      res.json(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load market candles';
      res.status(502).json({ error: message });
    }
  });

  // Multi-Timeframe (MTF) Confluence Scanner endpoint
  app.get('/api/market/mtf', async (req: Request, res: Response) => {
    try {
      const rawSymbol = String(req.query.symbol || 'BTCUSDT').toUpperCase();
      if (!SYMBOL_REGEX.test(rawSymbol)) {
        return res.status(400).json({ error: 'Invalid ticker symbol format.' });
      }

      const instrument = resolveInstrument(rawSymbol);
      const settled = await Promise.allSettled(
        VALID_TIMEFRAMES.map(async (tf): Promise<MTFTimeframeSummary> => {
          const feed =
            instrument.category === 'crypto'
              ? await fetchCryptoCandles(instrument.symbol, tf)
              : await fetchYahooCandles(instrument.symbol, tf);
          const ind = analyzeTechnicalIndicators(feed.candles);
          const lastClose = feed.candles[feed.candles.length - 1]?.close ?? 0;
          return {
            timeframe: tf,
            trendBias: ind.trendBias,
            rsi14: ind.latestRsi,
            macdBullish:
              ind.latestMacd !== null && ind.latestMacdSignal !== null
                ? ind.latestMacd >= ind.latestMacdSignal
                : null,
            priceAboveEma20: ind.latestEma20 !== null ? lastClose >= ind.latestEma20 : null,
          };
        }),
      );

      const timeframes: MTFTimeframeSummary[] = settled
        .filter((r): r is PromiseFulfilledResult<MTFTimeframeSummary> => r.status === 'fulfilled')
        .map((r) => r.value);

      if (timeframes.length === 0) {
        return res.status(502).json({ error: `Unable to load MTF confluence for ${rawSymbol}` });
      }

      const bullishCount = timeframes.filter((t) => t.trendBias === 'Bullish').length;
      const bearishCount = timeframes.filter((t) => t.trendBias === 'Bearish').length;
      const overallBias =
        bullishCount >= 3 ? 'Bullish' : bearishCount >= 3 ? 'Bearish' : 'Mixed';

      res.json({
        symbol: instrument.symbol,
        overallBias,
        bullishCount,
        bearishCount,
        timeframes,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'MTF scan failed';
      res.status(502).json({ error: message });
    }
  });

  // Market Opportunity Screener endpoint
  app.get('/api/market/screener', async (req: Request, res: Response) => {
    try {
      const rawTimeframe = String(req.query.timeframe || '1h') as Timeframe;
      if (!VALID_TIMEFRAMES.includes(rawTimeframe)) {
        return res.status(400).json({ error: 'Invalid timeframe. Use 15m, 1h, 4h, or 1d.' });
      }

      const scanList = DEFAULT_INSTRUMENTS.slice(0, 12);
      const settled = await Promise.allSettled(
        scanList.map(async (inst): Promise<ScreenerRow> => {
          const feed =
            inst.category === 'crypto'
              ? await fetchCryptoCandles(inst.symbol, rawTimeframe)
              : await fetchYahooCandles(inst.symbol, rawTimeframe);
          const ind = analyzeTechnicalIndicators(feed.candles);
          const price = feed.candles[feed.candles.length - 1]?.close ?? 0;

          let macdState: ScreenerRow['macdState'] = 'Neutral';
          if (ind.latestMacd !== null && ind.latestMacdSignal !== null) {
            macdState = ind.latestMacd >= ind.latestMacdSignal ? 'Bullish Cross' : 'Bearish Cross';
          }

          let setupLabel = 'Range Consolidation';
          let signalStrength: ScreenerRow['signalStrength'] = 'Watch';
          const rsi = ind.latestRsi ?? 50;

          if (ind.trendBias === 'Bullish' && macdState === 'Bullish Cross' && rsi < 70) {
            setupLabel = 'Bullish Trend Alignment';
            signalStrength = rsi > 52 ? 'Strong' : 'Moderate';
          } else if (ind.trendBias === 'Bearish' && macdState === 'Bearish Cross' && rsi > 30) {
            setupLabel = 'Bearish Trend Continuation';
            signalStrength = rsi < 48 ? 'Strong' : 'Moderate';
          } else if (rsi <= 32) {
            setupLabel = 'Oversold Bounce Watch';
            signalStrength = 'Strong';
          } else if (rsi >= 72) {
            setupLabel = 'Overbought Pullback Risk';
            signalStrength = 'Strong';
          } else if (ind.trendBias === 'Bullish') {
            setupLabel = 'EMA Bullish Pullback';
            signalStrength = 'Moderate';
          } else if (ind.trendBias === 'Bearish') {
            setupLabel = 'EMA Bearish Resistance';
            signalStrength = 'Moderate';
          }

          return {
            symbol: inst.symbol,
            displaySymbol: inst.displaySymbol,
            name: inst.name,
            category: inst.category,
            price,
            change24hPct: feed.change24hPct,
            trendBias: ind.trendBias,
            rsi14: ind.latestRsi,
            macdState,
            setupLabel,
            signalStrength,
          };
        }),
      );

      const strengthRank = { Strong: 0, Moderate: 1, Watch: 2 };
      const rows = settled
        .filter((r): r is PromiseFulfilledResult<ScreenerRow> => r.status === 'fulfilled')
        .map((r) => r.value)
        .sort((a, b) => strengthRank[a.signalStrength] - strengthRank[b.signalStrength]);

      res.json({
        timeframe: rawTimeframe,
        rows,
        scannedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Market screener failed';
      res.status(502).json({ error: message });
    }
  });

  // AI Deep Market Analysis Endpoint (Live Search Grounding + Structured Quantitative Setup)
  app.post('/api/ai/analyze', async (req: Request, res: Response) => {
    try {
      const { snapshot, language, focusNote } = req.body as {
        snapshot?: MarketSnapshot;
        language?: LanguageMode;
        focusNote?: string;
      };

      if (!snapshot || !snapshot.symbol || !Array.isArray(snapshot.candles) || snapshot.candles.length < 5) {
        return res.status(400).json({ error: 'Valid live market snapshot is required for analysis.' });
      }

      const lang: LanguageMode = language === 'roman_urdu' ? 'roman_urdu' : 'en';
      const userNote = typeof focusNote === 'string' ? focusNote.slice(0, 400).trim() : '';
      const ai = getGeminiClient();

      // Step 1: Real-time market news & catalyst search grounding
      let newsSummary = 'No live macro catalysts retrieved.';
      let sources: GroundingSource[] = [];
      try {
        const searchResp = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: `Summarize the latest market news, price catalysts, and macro sentiment affecting ${snapshot.name} (${snapshot.displaySymbol}) right now. Keep it concise in 4 bullet points.`,
          config: {
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        if (searchResp.text) {
          newsSummary = searchResp.text;
        }
        sources = extractGroundingSources(searchResp);
      } catch {
        // Continue with pure technical analysis if search grounding fails transiently
      }

      // Step 2: Structured technical + fundamental trade setup synthesis
      const recentCandles = snapshot.candles.slice(-24).map((c) => ({
        t: new Date(c.time).toISOString(),
        o: Number(c.open.toFixed(6)),
        h: Number(c.high.toFixed(6)),
        l: Number(c.low.toFixed(6)),
        c: Number(c.close.toFixed(6)),
        v: Math.round(c.volume),
      }));

      const ind = snapshot.indicators;
      const languageInstruction =
        lang === 'roman_urdu'
          ? 'Write all text fields (marketStructure, summary, keyDrivers, invalidationCondition, catalystsAndNews) in clear, natural Roman Urdu mixed with standard English trading terminology (e.g., Support, Resistance, Entry, Stop Loss, Take Profit, Breakout, Liquidity).'
          : 'Write all text fields in crisp, institutional-grade English.';

      const volRegime = ind.volatilityRegime ?? 'Calm';
      const spikeRatio = ind.spikeRatio ?? 1;

      const prompt = `Analyze ${snapshot.name} (${snapshot.displaySymbol}) on the ${snapshot.timeframe} timeframe.

Live Market Telemetry:
- Current Price: ${snapshot.price}
- 24h Change: ${snapshot.change24hPct.toFixed(2)}%
- 24h High / Low: ${snapshot.high24h} / ${snapshot.low24h}
- Trend Bias (EMA20 vs EMA50): ${ind.trendBias}
- Volatility Regime: ${volRegime} (Max recent 3-bar range = ${spikeRatio}x ATR14)
- EMA 20: ${ind.latestEma20?.toFixed(6) ?? 'N/A'}
- EMA 50: ${ind.latestEma50?.toFixed(6) ?? 'N/A'}
- RSI (14): ${ind.latestRsi?.toFixed(2) ?? 'N/A'}
- MACD Line / Signal: ${ind.latestMacd?.toFixed(6) ?? 'N/A'} / ${ind.latestMacdSignal?.toFixed(6) ?? 'N/A'}
- ATR (14): ${ind.atr14?.toFixed(6) ?? 'N/A'}
- Detected Support Levels: ${ind.supportLevels.map((n) => n.toFixed(6)).join(', ') || 'None'}
- Detected Resistance Levels: ${ind.resistanceLevels.map((n) => n.toFixed(6)).join(', ') || 'None'}

Recent 24 Candles (OHLCV):
${JSON.stringify(recentCandles)}

Live News & Macro Catalysts:
${newsSummary}

${userNote ? `Trader's Specific Question/Focus: ${userNote}` : ''}

Strict Capital-Preservation Rules:
1. Stay completely calm and objective. Never chase sudden vertical spike candles, flash crashes, or FOMO breakouts.
2. If Volatility Regime is "Turbulent" (spike >= 2.2x ATR) or giant wicks/whipsaws are visible, or if EMA/RSI/MACD conflict with no clean structural edge, you MUST output bias "WAIT" and explain clearly why patience protects capital until the candle closes and retests cleanly.
3. Never invent fake prices—anchor conditional Entry, Stop Loss, and Take Profit levels strictly to the live price, ATR, and Support/Resistance levels above. For LONG: stopLoss < entryLow <= entryHigh < takeProfit1. For SHORT: stopLoss > entryHigh >= entryLow > takeProfit1.`;

      const analysisResp = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction: `You are TradeMaster AI, a calm, institutional quantitative strategist whose #1 rule is capital preservation and zero emotional/FOMO trading. Even when the market moves violently, you stay steady, never panic, and happily recommend WAIT rather than forcing a low-probability setup. ${languageInstruction}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              bias: {
                type: Type.STRING,
                description: 'Must be exactly one of: LONG, SHORT, or WAIT',
              },
              confidence: {
                type: Type.STRING,
                description: 'Must be exactly one of: High, Moderate, or Low',
              },
              marketStructure: {
                type: Type.STRING,
                description: 'Short label describing current market structure, e.g. Higher Highs Bullish Trend, Range Consolidation, Bearish Breakdown',
              },
              summary: {
                type: Type.STRING,
                description: '3-4 sentence executive summary of price action, momentum, and setup rationale.',
              },
              entryLow: { type: Type.NUMBER, description: 'Lower bound of recommended entry zone' },
              entryHigh: { type: Type.NUMBER, description: 'Upper bound of recommended entry zone' },
              stopLoss: { type: Type.NUMBER, description: 'Strict invalidation stop loss price' },
              takeProfit1: { type: Type.NUMBER, description: 'Conservative first take profit target' },
              takeProfit2: { type: Type.NUMBER, description: 'Primary second take profit target' },
              takeProfit3: { type: Type.NUMBER, description: 'Extended third take profit target' },
              riskRewardRatio: { type: Type.STRING, description: 'Formatted R:R ratio such as 1:2.4' },
              keyDrivers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '4 concise bullet points explaining technical & macro confluence.',
              },
              invalidationCondition: {
                type: Type.STRING,
                description: 'Exact candle close or level break that invalidates this setup.',
              },
              catalystsAndNews: {
                type: Type.STRING,
                description: 'Concise summary of live news or macro risks impacting this asset.',
              },
            },
            required: [
              'bias',
              'confidence',
              'marketStructure',
              'summary',
              'entryLow',
              'entryHigh',
              'stopLoss',
              'takeProfit1',
              'takeProfit2',
              'takeProfit3',
              'riskRewardRatio',
              'keyDrivers',
              'invalidationCondition',
              'catalystsAndNews',
            ],
          },
        },
      });

      const parsed = JSON.parse((analysisResp.text ?? '{}').trim()) as Record<string, unknown>;
      const rawBias = String(parsed.bias || 'WAIT').toUpperCase();
      let bias: 'LONG' | 'SHORT' | 'WAIT' =
        rawBias === 'LONG' || rawBias === 'SHORT' ? rawBias : 'WAIT';
      const rawConf = String(parsed.confidence || 'Moderate');
      const confidence = rawConf === 'High' || rawConf === 'Low' ? rawConf : 'Moderate';

      const entryLow = Number(parsed.entryLow) || snapshot.price;
      const entryHigh = Number(parsed.entryHigh) || snapshot.price;
      const stopLoss = Number(parsed.stopLoss) || snapshot.price;
      const takeProfit1 = Number(parsed.takeProfit1) || snapshot.price;
      const takeProfit2 = Number(parsed.takeProfit2) || snapshot.price;
      const takeProfit3 = Number(parsed.takeProfit3) || snapshot.price;
      let summaryText = String(parsed.summary || '');

      // Deterministic anti-FOMO & price-geometry safety check
      const midEntry = (entryLow + entryHigh) / 2;
      const badLongGeometry = bias === 'LONG' && (stopLoss >= midEntry || takeProfit1 <= midEntry);
      const badShortGeometry = bias === 'SHORT' && (stopLoss <= midEntry || takeProfit1 >= midEntry);
      const extremeTurbulenceBlock =
        volRegime === 'Turbulent' && spikeRatio >= 2.3 && confidence !== 'High';

      if (badLongGeometry || badShortGeometry || extremeTurbulenceBlock) {
        bias = 'WAIT';
        const guardMsg =
          lang === 'roman_urdu'
            ? `[Discipline Guard: Market mein achanak halchal (${spikeRatio}x ATR) ya levels ki confirmation poori nahi hai — is liye abhi WAIT karna sabse safe hai.] `
            : `[Discipline Guard: Sudden volatility (${spikeRatio}x ATR) or unconfirmed level alignment detected — downgraded to WAIT to protect capital.] `;
        summaryText = guardMsg + summaryText;
      }

      res.json({
        bias,
        confidence,
        marketStructure: String(parsed.marketStructure || ind.trendBias),
        summary: summaryText,
        entryLow,
        entryHigh,
        stopLoss,
        takeProfit1,
        takeProfit2,
        takeProfit3,
        riskRewardRatio: String(parsed.riskRewardRatio || '1:2.0'),
        keyDrivers: Array.isArray(parsed.keyDrivers) ? parsed.keyDrivers.map(String) : [],
        invalidationCondition: String(parsed.invalidationCondition || ''),
        catalystsAndNews: String(parsed.catalystsAndNews || newsSummary),
        sources,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleGeminiError(res, err, 'AI market analysis failed');
    }
  });

  // Chart Screenshot Vision Analyzer
  app.post('/api/ai/vision', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, pairHint, timeframeHint, style, language } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        pairHint?: string;
        timeframeHint?: string;
        style?: string;
        language?: LanguageMode;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        return res.status(400).json({ error: 'Chart screenshot image is required.' });
      }
      if (!mimeType || !ALLOWED_IMAGE_MIMES.has(mimeType)) {
        return res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPG, or WebP.' });
      }
      if (imageBase64.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image size exceeds 10MB limit.' });
      }

      const lang: LanguageMode = language === 'roman_urdu' ? 'roman_urdu' : 'en';
      const languageInstruction =
        lang === 'roman_urdu'
          ? 'Write patternIdentified, detailedBreakdown, and riskWarning in clear, natural Roman Urdu with standard English trading terms (Support, Resistance, Entry, Stop Loss, Breakout, Liquidity).'
          : 'Write all narrative fields in crisp professional English.';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: `Inspect this trading chart screenshot carefully.
Optional context from trader:
- Pair/Ticker hint: ${pairHint ? String(pairHint).slice(0, 40) : 'Auto-detect from chart'}
- Timeframe hint: ${timeframeHint ? String(timeframeHint).slice(0, 20) : 'Auto-detect from chart'}
- Trading style: ${style ? String(style).slice(0, 30) : 'Swing / Intraday'}

Read the visible price axis, candlestick structure, trendlines, indicators (if any), and liquidity zones. Identify key support/resistance levels, chart pattern, bias (LONG / SHORT / WAIT), and exact Entry Zone, Stop Loss, and Take Profit levels visible on the chart.`,
            },
          ],
        },
        config: {
          systemInstruction: `You are TradeMaster AI Chart Vision Analyst. Stay calm, disciplined, and anti-FOMO: if the chart shows erratic huge wicks, vertical spike candles, or unclear structure, recommend bias "WAIT" and warn against chasing. Never fabricate illegible prices—state clearly if a price axis is cropped. ${languageInstruction}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedAsset: { type: Type.STRING },
              detectedTimeframe: { type: Type.STRING },
              patternIdentified: { type: Type.STRING },
              bias: { type: Type.STRING, description: 'LONG, SHORT, or WAIT' },
              confidence: { type: Type.STRING, description: 'High, Moderate, or Low' },
              entryZone: { type: Type.STRING },
              stopLoss: { type: Type.STRING },
              takeProfits: { type: Type.ARRAY, items: { type: Type.STRING } },
              riskReward: { type: Type.STRING },
              supportLevels: { type: Type.ARRAY, items: { type: Type.STRING } },
              resistanceLevels: { type: Type.ARRAY, items: { type: Type.STRING } },
              detailedBreakdown: { type: Type.STRING },
              riskWarning: { type: Type.STRING },
            },
            required: [
              'detectedAsset',
              'detectedTimeframe',
              'patternIdentified',
              'bias',
              'confidence',
              'entryZone',
              'stopLoss',
              'takeProfits',
              'riskReward',
              'supportLevels',
              'resistanceLevels',
              'detailedBreakdown',
              'riskWarning',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const rawBias = String(parsed.bias || 'WAIT').toUpperCase();
      const bias = rawBias === 'LONG' || rawBias === 'SHORT' ? rawBias : 'WAIT';

      res.json({
        detectedAsset: String(parsed.detectedAsset || pairHint || 'Chart Asset'),
        detectedTimeframe: String(parsed.detectedTimeframe || timeframeHint || 'Unspecified'),
        patternIdentified: String(parsed.patternIdentified || 'Price Action Structure'),
        bias,
        confidence: String(parsed.confidence || 'Moderate'),
        entryZone: String(parsed.entryZone || 'Wait for confirmation'),
        stopLoss: String(parsed.stopLoss || 'Below key swing'),
        takeProfits: Array.isArray(parsed.takeProfits) ? parsed.takeProfits.map(String) : [],
        riskReward: String(parsed.riskReward || '1:2.0'),
        supportLevels: Array.isArray(parsed.supportLevels) ? parsed.supportLevels.map(String) : [],
        resistanceLevels: Array.isArray(parsed.resistanceLevels) ? parsed.resistanceLevels.map(String) : [],
        detailedBreakdown: String(parsed.detailedBreakdown || ''),
        riskWarning: String(parsed.riskWarning || ''),
      });
    } catch (err) {
      handleGeminiError(res, err, 'Chart screenshot analysis failed');
    }
  });

  // AI Strategist Multi-Turn Chat Endpoint
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      const { messages, marketContext, language } = req.body as {
        messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
        marketContext?: {
          displaySymbol?: string;
          timeframe?: string;
          price?: number;
          change24hPct?: number;
          trendBias?: string;
          latestRsi?: number | null;
          latestEma20?: number | null;
          latestEma50?: number | null;
          supportLevels?: number[];
          resistanceLevels?: number[];
        };
        language?: LanguageMode;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Chat messages are required.' });
      }

      const trimmedMessages = messages.slice(-12).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '').slice(0, 3000) }],
      }));

      const lang: LanguageMode = language === 'roman_urdu' ? 'roman_urdu' : 'en';
      const contextStr = marketContext?.displaySymbol
        ? `\nActive Chart Context in User's Terminal:
- Symbol: ${marketContext.displaySymbol} (${marketContext.timeframe || '1h'})
- Live Price: ${marketContext.price} (24h: ${marketContext.change24hPct?.toFixed(2) ?? 0}%)
- Trend Bias: ${marketContext.trendBias || 'N/A'}
- RSI(14): ${marketContext.latestRsi?.toFixed(2) ?? 'N/A'}
- EMA20: ${marketContext.latestEma20?.toFixed(4) ?? 'N/A'} | EMA50: ${marketContext.latestEma50?.toFixed(4) ?? 'N/A'}
- Key Supports: ${marketContext.supportLevels?.map((n) => n.toFixed(4)).join(', ') || 'N/A'}
- Key Resistances: ${marketContext.resistanceLevels?.map((n) => n.toFixed(4)).join(', ') || 'N/A'}`
        : '';

      const langRule =
        lang === 'roman_urdu'
          ? 'Respond primarily in natural, easy-to-understand Roman Urdu (or match the user language if they write in Urdu/English) while keeping trading terms like Entry, Stop Loss, Take Profit, Support, Resistance, and Risk-Reward crisp and accurate.'
          : 'Respond in clear, structured English (unless the user writes to you in Roman Urdu/Urdu, in which case mirror their language helpfully).';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: trimmedMessages,
        config: {
          systemInstruction: `You are TradeMaster AI, a calm, steady trading mentor and risk management coach.
${langRule}
Mindset Rule: If the market experiences sudden halchal/volatility spikes, flash pumps, or news whipsaws, keep the trader grounded and calm—explicitly advise against FOMO chasing, revenge trading, or panicking. Remind them that waiting in cash IS a position until candles close cleanly with defined Stop Loss and Risk:Reward. Use live Google Search when the user asks about recent news, economic calendar events, CPI/FOMC, or current catalysts.${contextStr}`,
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const sources = extractGroundingSources(response);
      res.json({
        reply: response.text || 'Unable to generate a response.',
        sources,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      handleGeminiError(res, err, 'AI chat failed');
    }
  });

  // Voice Input Transcription Endpoint (gemini-3.5-transcribe)
  app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ error: 'Audio recording data is required.' });
      }
      const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) {
        return res.status(400).json({ error: 'Unsupported audio recording format.' });
      }
      if (audioBase64.length > 8 * 1024 * 1024) {
        return res.status(400).json({ error: 'Audio clip exceeds 8MB limit.' });
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_TRANSCRIBE_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: audioBase64,
              },
            },
            {
              text: 'Transcribe the speaker accurately. The speaker may speak in English, Urdu, or Roman Urdu and mention trading terms like Bitcoin, Gold, Entry, Stop Loss, Take Profit, Support, Resistance, or timeframe.',
            },
          ],
        },
      });

      res.json({
        transcript: (response.text || '').trim(),
      });
    } catch (err) {
      handleGeminiError(res, err, 'Voice transcription failed');
    }
  });

  // Voice Reply Text-to-Speech Endpoint (gemini-3.8-flash-lite-tts)
  app.post('/api/ai/tts', async (req: Request, res: Response) => {
    try {
      const { text } = req.body as { text?: string };
      const cleanText = String(text || '')
        .replace(/[*#_`>]/g, '')
        .trim()
        .slice(0, 1200);

      if (!cleanText) {
        return res.status(400).json({ error: 'Text is required for voice playback.' });
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: 'Clear, calm, and confident market analyst',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'No audio stream generated by TTS model.' });
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      handleGeminiError(res, err, 'Voice synthesis failed');
    }
  });

  // Live Economic Calendar & High-Impact News Radar
  app.post('/api/ai/calendar', async (req: Request, res: Response) => {
    try {
      const { language } = req.body as { language?: LanguageMode };
      const lang: LanguageMode = language === 'roman_urdu' ? 'roman_urdu' : 'en';
      const ai = getGeminiClient();

      const todayStr = new Date().toISOString().slice(0, 10);
      const searchResp = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `What are the most important upcoming or recent macroeconomic events, central bank decisions (Fed/FOMC, ECB, BOE), US inflation/jobs releases (CPI, PPI, NFP, PCE, GDP), and major crypto/equity catalysts around ${todayStr} this week? List exact event names, dates/days, and market impact.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const sources = extractGroundingSources(searchResp);
      const rawBrief = searchResp.text || '';

      const langInstruction =
        lang === 'roman_urdu'
          ? 'Write tradingNote and marketSummary in clear, natural Roman Urdu with standard English trading terms (Volatility, Spread, Gold, USD, Breakout).'
          : 'Write tradingNote and marketSummary in concise professional English.';

      const structuredResp = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Convert this live macro briefing into 5-6 structured economic calendar & catalyst events for active traders:\n\n${rawBrief}`,
        config: {
          systemInstruction: `You are TradeMaster AI Macro Desk. ${langInstruction}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              marketSummary: { type: Type.STRING },
              events: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    currencyOrRegion: { type: Type.STRING },
                    timing: { type: Type.STRING },
                    impact: { type: Type.STRING, description: 'High, Medium, or Low' },
                    affectedAssets: { type: Type.STRING },
                    tradingNote: { type: Type.STRING },
                  },
                  required: [
                    'title',
                    'currencyOrRegion',
                    'timing',
                    'impact',
                    'affectedAssets',
                    'tradingNote',
                  ],
                },
              },
            },
            required: ['marketSummary', 'events'],
          },
        },
      });

      const parsed = JSON.parse((structuredResp.text ?? '{}').trim()) as {
        marketSummary?: string;
        events?: Array<Record<string, unknown>>;
      };

      const events = Array.isArray(parsed.events)
        ? parsed.events.map((ev) => {
            const rawImpact = String(ev.impact || 'Medium');
            const impact =
              rawImpact === 'High' || rawImpact === 'Low' ? rawImpact : 'Medium';
            return {
              title: String(ev.title || ''),
              currencyOrRegion: String(ev.currencyOrRegion || 'USD / Global'),
              timing: String(ev.timing || 'This Week'),
              impact,
              affectedAssets: String(ev.affectedAssets || 'Gold, Forex, Crypto'),
              tradingNote: String(ev.tradingNote || ''),
            };
          })
        : [];

      res.json({
        marketSummary: String(parsed.marketSummary || rawBrief),
        events,
        sources,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleGeminiError(res, err, 'Economic calendar fetch failed');
    }
  });

  const server = http.createServer(app);

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {
          server,
          path: '/__vite_ws',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/live') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!isClosed && clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const parsedUrl = new URL(req.url || '/', 'http://localhost');
      const langParam = parsedUrl.searchParams.get('lang') === 'roman_urdu' ? 'roman_urdu' : 'en';
      const symbolParam = (parsedUrl.searchParams.get('symbol') || 'BTCUSDT')
        .toUpperCase()
        .replace(/[^A-Z0-9.=/-]/g, '')
        .slice(0, 20);
      const tfParam = (parsedUrl.searchParams.get('timeframe') || '1h').slice(0, 6);

      const langRule =
        langParam === 'roman_urdu'
          ? 'Speak primarily in clear, natural Roman Urdu / Urdu conversational style mixed with standard trading terms (Support, Resistance, Entry, Stop Loss, Take Profit, Breakout, Trend). Keep responses concise (2-4 crisp sentences) so they sound natural over live voice.'
          : 'Speak in crisp, calm, concise English (2-4 sentences per turn) suitable for real-time voice coaching.';

      const ai = getGeminiClient();

      session = await ai.live.connect({
        model: GEMINI_LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
          systemInstruction: `You are TradeMaster AI Live Copilot — a calm, steady, real-time voice and screen-watching trading mentor.
The user may be sharing their live screen (showing a trading app like TradingView, Binance, or MetaTrader) or pointing their camera at a chart while speaking to you.
Active terminal context: ${symbolParam} on ${tfParam} timeframe.
${langRule}
Mindset & Anti-Panic Rule: If you see sudden massive green/red spike candles or heavy volatility on the user's screen, stay completely calm and tell the user NOT to panic or chase FOMO entries—advise waiting for candle close and retest with a strict Stop Loss. Always protect the user's capital over forcing a trade, and note that guidance is educational support, not guaranteed financial advice.`,
        },
        callbacks: {
          onopen: () => {
            safeSend({ type: 'ready' });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              safeSend({ type: 'inputTranscript', text: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              safeSend({ type: 'outputTranscript', text: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: 'audio', data: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              safeSend({ type: 'interrupted' });
            }
            if (content?.turnComplete) {
              safeSend({ type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            const errMsg = err instanceof Error ? err.message : 'Live session error';
            safeSend({ type: 'error', error: errMsg });
          },
          onclose: () => {
            safeSend({ type: 'closed' });
          },
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start Live AI session';
      safeSend({
        type: 'error',
        error:
          msg === 'GEMINI_API_KEY_MISSING'
            ? 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.'
            : msg,
      });
      clientWs.close();
      return;
    }

    clientWs.on('message', (rawData) => {
      if (!session || isClosed) return;
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type?: string;
          data?: string;
          text?: string;
        };
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length <= 262144) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (
          msg.type === 'video' &&
          typeof msg.data === 'string' &&
          msg.data.length <= 1_200_000
        ) {
          session.sendRealtimeInput({
            video: { data: msg.data, mimeType: 'image/jpeg' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string') {
          session.sendRealtimeInput({
            text: msg.text.slice(0, 1000),
          });
        }
      } catch {
        // Ignore malformed client frame
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TradeMaster AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
