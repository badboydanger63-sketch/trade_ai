export type AssetCategory = 'crypto' | 'forex' | 'commodities' | 'stocks';

export type Timeframe = '15m' | '1h' | '4h' | '1d';

export type LanguageMode = 'en' | 'roman_urdu';

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TechnicalIndicators {
  ema20: (number | null)[];
  ema50: (number | null)[];
  rsi14: (number | null)[];
  macdLine: (number | null)[];
  signalLine: (number | null)[];
  histogram: (number | null)[];
  atr14: number | null;
  supportLevels: number[];
  resistanceLevels: number[];
  latestRsi: number | null;
  latestMacd: number | null;
  latestMacdSignal: number | null;
  latestEma20: number | null;
  latestEma50: number | null;
  trendBias: 'Bullish' | 'Bearish' | 'Consolidating';
  volatilityRegime?: 'Calm' | 'Elevated' | 'Turbulent';
  spikeRatio?: number;
  turbulenceReason?: string;
  fairValueGaps?: FairValueGap[];
  structureEvents?: StructureEvent[];
}

export interface FairValueGap {
  type: 'bullish' | 'bearish';
  startIndex: number;
  top: number;
  bottom: number;
  mitigated: boolean;
}

export interface StructureEvent {
  type: 'BOS' | 'CHoCH';
  direction: 'bullish' | 'bearish';
  index: number;
  price: number;
}

export interface MarketSnapshot {
  symbol: string;
  displaySymbol: string;
  name: string;
  category: AssetCategory;
  timeframe: Timeframe;
  price: number;
  change24hPct: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  source: string;
  fetchedAt: string;
  candles: Candle[];
  indicators: TechnicalIndicators;
}

export interface MTFTimeframeSummary {
  timeframe: Timeframe;
  trendBias: 'Bullish' | 'Bearish' | 'Consolidating';
  rsi14: number | null;
  macdBullish: boolean | null;
  priceAboveEma20: boolean | null;
}

export interface MTFConfluenceResponse {
  symbol: string;
  overallBias: 'Bullish' | 'Bearish' | 'Mixed';
  bullishCount: number;
  bearishCount: number;
  timeframes: MTFTimeframeSummary[];
}

export interface ScreenerRow {
  symbol: string;
  displaySymbol: string;
  name: string;
  category: AssetCategory;
  price: number;
  change24hPct: number;
  trendBias: 'Bullish' | 'Bearish' | 'Consolidating';
  rsi14: number | null;
  macdState: 'Bullish Cross' | 'Bearish Cross' | 'Neutral';
  setupLabel: string;
  signalStrength: 'Strong' | 'Moderate' | 'Watch';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AITradeSetup {
  bias: 'LONG' | 'SHORT' | 'WAIT';
  confidence: 'High' | 'Moderate' | 'Low';
  marketStructure: string;
  summary: string;
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3: number;
  riskRewardRatio: string;
  keyDrivers: string[];
  invalidationCondition: string;
  catalystsAndNews: string;
  sources: GroundingSource[];
  generatedAt: string;
}

export interface ChartVisionAnalysis {
  detectedAsset: string;
  detectedTimeframe: string;
  patternIdentified: string;
  bias: 'LONG' | 'SHORT' | 'WAIT';
  confidence: 'High' | 'Moderate' | 'Low';
  entryZone: string;
  stopLoss: string;
  takeProfits: string[];
  riskReward: string;
  supportLevels: string[];
  resistanceLevels: string[];
  detailedBreakdown: string;
  riskWarning: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: GroundingSource[];
  audioBase64?: string;
  timestamp: string;
}

export interface JournalEntry {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  positionSize: number;
  riskAmount: number;
  status: 'Planned' | 'Active' | 'Won' | 'Lost';
  notes: string;
  createdAt: string;
}

export interface MarketInstrument {
  symbol: string;
  displaySymbol: string;
  name: string;
  category: AssetCategory;
}

export interface PaperTrade {
  id: string;
  symbol: string;
  displaySymbol: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  units: number;
  notionalUsd: number;
  status: 'OPEN' | 'CLOSED';
  exitPrice?: number;
  realizedPnl?: number;
  closeReason?: 'Manual' | 'TP Hit' | 'SL Hit';
  openedAt: string;
  closedAt?: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  displaySymbol: string;
  condition: 'above' | 'below';
  targetPrice: number;
  triggered: boolean;
  triggeredAt?: string;
  createdAt: string;
}

export interface EconomicEvent {
  title: string;
  currencyOrRegion: string;
  timing: string;
  impact: 'High' | 'Medium' | 'Low';
  affectedAssets: string;
  tradingNote: string;
}

