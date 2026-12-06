export type MarketRegion = "in" | "us" | "eu";

export type EnabledMarkets = {
  in: boolean;
  us: boolean;
  eu: boolean;
  crypto: boolean;
};

export type CryptoAsset = {
  id?: string;
  symbol: string;
  name: string;
  price: number | null;
  changePercent24h?: number | null;
  change24h?: number | null;
  marketCap?: number | null;
  volume24h?: number | null;
  sparkline?: number[];
};

export type FeedType = "live" | "delayed" | "eod";

export type Quote = {
  symbol: string;
  name: string | null;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  previousClose: number | null;
  bid: number | null;
  ask: number | null;
  volume: number | null;
  avgVolume: number | null;
  marketCap: number | null;
  pe: number | null;
  eps: number | null;
  dividendYield: number | null;
  week52High: number | null;
  week52Low: number | null;
  beta: number | null;
  sharesOutstanding: number | null;
  currency: string | null;
  exchange: string | null;
  marketState: string | null;
  time?: number | null;
  source: string;
  feedType?: FeedType;
  verified?: boolean;
  exchangeTime?: string | null;
  sector?: string;
  label?: string;
};

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type MarketRow = {
  symbol: string;
  name: string;
  price: number | null;
  changePercent: number | null;
  volume: number | null;
  marketCap: number | null;
  sector: string;
  exchange: string;
  country?: string;
  currency?: string;
};

export type MacroData = {
  region?: MarketRegion;
  yields: Array<{ tenor: string; value: number | null }>;
  vix: number | null;
  vixSymbol?: string;
  vixLabel?: string;
  indexes: Array<{
    symbol: string;
    label: string;
    price: number | null;
    changePercent: number | null;
    currency?: string | null;
  }>;
  policyRate: number | null;
  policyRateLabel?: string | null;
  inflation: number | null;
  inflationLabel?: string | null;
  source?: string;
};

export type RecapData = {
  market: MarketRegion;
  summary: string;
  updatedAt: string;
  indexes: Array<{
    symbol: string;
    label: string;
    price: number | null;
    changePercent: number | null;
    currency?: string | null;
  }>;
  vix: number | null;
  vixSymbol?: string;
  vixLabel?: string;
  gainers: MarketRow[];
  losers: MarketRow[];
  sectors: Array<{ sector: string; avgChangePercent: number }>;
  news: NewsItem[];
};

export type NewsItem = {
  title: string;
  link: string;
  publisher: string;
  publishedAt: string | null;
  symbol?: string | null;
};

export type SearchResult = {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  market?: "in" | "us" | "eu" | "crypto";
};

export type IntegrityCheckItem = {
  symbol: string;
  primarySource: string;
  primaryPrice: number | null;
  secondarySource: string;
  secondaryPrice: number | null;
  driftPercent: number | null;
  status: "verified" | "degraded" | "unavailable";
};

export type IntegrityStatus = {
  status: "verified" | "degraded" | "unavailable";
  providerMode: string;
  checkedAt: string;
  checkedAtIST: string;
  disclaimer: string;
  checks: IntegrityCheckItem[];
  bhavcopy: {
    supported: boolean;
    lastTradeDate: string | null;
    note: string;
  };
};

export type OptionContract = {
  strike: number | null;
  lastPrice: number | null;
  bid: number | null;
  ask: number | null;
  change: number | null;
  percentChange: number | null;
  volume: number | null;
  openInterest: number | null;
  impliedVolatility?: number | null;
  inTheMoney: boolean;
};

export type OptionChainData = {
  symbol: string;
  underlyingPrice: number | null;
  expirationDates: string[];
  selectedDate: string | null;
  pcr?: number | null;
  currency?: string;
  source?: string;
  calls: OptionContract[];
  puts: OptionContract[];
};
