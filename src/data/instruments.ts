import type { MarketInstrument } from '../types/trading.ts';

export const DEFAULT_INSTRUMENTS: MarketInstrument[] = [
  { symbol: 'BTCUSDT', displaySymbol: 'BTC/USDT', name: 'Bitcoin', category: 'crypto' },
  { symbol: 'ETHUSDT', displaySymbol: 'ETH/USDT', name: 'Ethereum', category: 'crypto' },
  { symbol: 'SOLUSDT', displaySymbol: 'SOL/USDT', name: 'Solana', category: 'crypto' },
  { symbol: 'BNBUSDT', displaySymbol: 'BNB/USDT', name: 'BNB', category: 'crypto' },
  { symbol: 'XRPUSDT', displaySymbol: 'XRP/USDT', name: 'XRP', category: 'crypto' },
  { symbol: 'GC=F', displaySymbol: 'XAU/USD', name: 'Gold Futures', category: 'commodities' },
  { symbol: 'CL=F', displaySymbol: 'WTI/USD', name: 'Crude Oil', category: 'commodities' },
  { symbol: 'EURUSD=X', displaySymbol: 'EUR/USD', name: 'Euro / US Dollar', category: 'forex' },
  { symbol: 'GBPUSD=X', displaySymbol: 'GBP/USD', name: 'British Pound / USD', category: 'forex' },
  { symbol: 'USDJPY=X', displaySymbol: 'USD/JPY', name: 'US Dollar / Japanese Yen', category: 'forex' },
  { symbol: 'NVDA', displaySymbol: 'NVDA', name: 'NVIDIA Corp.', category: 'stocks' },
  { symbol: 'AAPL', displaySymbol: 'AAPL', name: 'Apple Inc.', category: 'stocks' },
  { symbol: 'TSLA', displaySymbol: 'TSLA', name: 'Tesla Inc.', category: 'stocks' },
  { symbol: 'SPY', displaySymbol: 'SPY', name: 'S&P 500 ETF', category: 'stocks' },
];
