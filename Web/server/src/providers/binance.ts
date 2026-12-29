import type { CryptoRow } from "./coingecko.js";
import type { Quote, Candle } from "./yahoo.js";

const BINANCE_BASE = "https://data-api.binance.vision";

const NAMES: Record<string, string> = {
  BTCUSDT: "Bitcoin", ETHUSDT: "Ethereum", SOLUSDT: "Solana", BNBUSDT: "BNB",
  XRPUSDT: "XRP", ADAUSDT: "Cardano", DOGEUSDT: "Dogecoin", AVAXUSDT: "Avalanche",
  DOTUSDT: "Polkadot", LINKUSDT: "Chainlink", LTCUSDT: "Litecoin", MATICUSDT: "Polygon",
};

/** Plain tickers (BTC, ETH, ...) this app treats as crypto for routing quotes/history. */
export const CRYPTO_SYMBOLS = new Set(Object.keys(NAMES).map((s) => s.replace("USDT", "")));

/** Normalize BTC, BTC-USD, BTC/USD, BTCUSDT -> BTC if recognized crypto, else null. */
export function extractCryptoBase(symbol: string): string | null {
  const s = symbol.trim().toUpperCase();
  if (CRYPTO_SYMBOLS.has(s)) return s;
  const cleaned = s.replace(/(-USD|\/USD|USDT|USD)$/i, "");
  return CRYPTO_SYMBOLS.has(cleaned) ? cleaned : null;
}

/** Fallback crypto board built from Binance public 24hr tickers (no key required). */
export async function markets(): Promise<CryptoRow[]> {
  const symbols = Object.keys(NAMES);
  const url =
    `${BINANCE_BASE}/api/v3/ticker/24hr?symbols=` + encodeURIComponent(JSON.stringify(symbols));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`binance ${res.status}`);
  const rows: any[] = await res.json();
  return rows
    .map((r) => ({
      id: r.symbol,
      symbol: r.symbol.replace("USDT", ""),
      name: NAMES[r.symbol] ?? r.symbol,
      price: +r.lastPrice,
      changePercent24h: +r.priceChangePercent,
      marketCap: null,
      volume24h: +r.quoteVolume,
      rank: null,
      sparkline: [],
    }))
    .sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0));
}

export async function orderBook(symbol: string, limit = 20): Promise<{ bids: [string, string][]; asks: [string, string][] }> {
  const base = extractCryptoBase(symbol) ?? symbol.toUpperCase();
  const pair = encodeURIComponent(base + "USDT");
  const res = await fetch(`${BINANCE_BASE}/api/v3/depth?symbol=${pair}&limit=${limit}`);
  if (!res.ok) throw new Error(`binance ${res.status}`);
  const d = await res.json();
  return { bids: d.bids ?? [], asks: d.asks ?? [] };
}

/** Single-symbol quote so crypto tickers can flow through the same /api/quotes path as stocks. */
export async function quote(symbol: string): Promise<Quote> {
  const base = extractCryptoBase(symbol) ?? symbol.toUpperCase();
  const pair = base + "USDT";
  const res = await fetch(`${BINANCE_BASE}/api/v3/ticker/24hr?symbol=${encodeURIComponent(pair)}`);
  if (!res.ok) throw new Error(`binance ticker ${res.status}`);
  const d = await res.json();
  return {
    symbol: symbol.toUpperCase(),
    name: NAMES[pair] ?? symbol.toUpperCase(),
    price: +d.lastPrice,
    change: +d.priceChange,
    changePercent: +d.priceChangePercent,
    open: +d.openPrice,
    high: +d.highPrice,
    low: +d.lowPrice,
    previousClose: +d.prevClosePrice,
    bid: +d.bidPrice || null,
    ask: +d.askPrice || null,
    volume: +d.volume,
    avgVolume: null,
    marketCap: null,
    pe: null,
    eps: null,
    dividendYield: null,
    week52High: null,
    week52Low: null,
    beta: null,
    sharesOutstanding: null,
    currency: "USD",
    exchange: "Binance",
    marketState: "Open",
    time: null,
    source: "binance",
  };
}

const RANGE_TO_KLINE: Record<string, { interval: string; limit: number }> = {
  "1D": { interval: "5m", limit: 288 },
  "5D": { interval: "15m", limit: 480 },
  "1M": { interval: "1h", limit: 720 },
  "3M": { interval: "2h", limit: 1000 },
  "6M": { interval: "4h", limit: 1000 },
  YTD: { interval: "1d", limit: 400 },
  "1Y": { interval: "1d", limit: 365 },
  "5Y": { interval: "1w", limit: 260 },
  MAX: { interval: "1M", limit: 200 },
  ALL: { interval: "1M", limit: 200 },
};

const EXPLICIT_INTERVAL_MAP: Record<string, { interval: string; limit: number }> = {
  "1s": { interval: "1s", limit: 600 },
  "1m": { interval: "1m", limit: 750 },
  "3m": { interval: "3m", limit: 750 },
  "5m": { interval: "5m", limit: 750 },
  "15m": { interval: "15m", limit: 750 },
  "30m": { interval: "30m", limit: 750 },
  "1h": { interval: "1h", limit: 750 },
  "2h": { interval: "2h", limit: 750 },
  "4h": { interval: "4h", limit: 750 },
  "1d": { interval: "1d", limit: 750 },
  "1D": { interval: "1d", limit: 750 },
  "1w": { interval: "1w", limit: 400 },
  "1W": { interval: "1w", limit: 400 },
  "1wk": { interval: "1w", limit: 400 },
  "1M": { interval: "1M", limit: 240 },
  "1mo": { interval: "1M", limit: 240 },
};

export async function history(symbol: string, rangeKey: string, explicitInterval?: string): Promise<Candle[]> {
  const spec =
    (explicitInterval && EXPLICIT_INTERVAL_MAP[explicitInterval]) ||
    RANGE_TO_KLINE[rangeKey] ||
    RANGE_TO_KLINE["6M"];
  const { interval, limit } = spec;
  const base = extractCryptoBase(symbol) ?? symbol.toUpperCase();
  const pair = base + "USDT";
  const res = await fetch(
    `${BINANCE_BASE}/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=${interval}&limit=${limit}`
  );
  if (!res.ok) throw new Error(`binance klines ${res.status}`);
  const rows: any[] = await res.json();
  return rows.map((r) => ({
    time: Math.round(r[0] / 1000),
    open: +r[1],
    high: +r[2],
    low: +r[3],
    close: +r[4],
    volume: +r[5],
  }));
}
