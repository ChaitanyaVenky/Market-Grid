import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  isCryptoSymbol,
  isIndianSymbol,
  type Candle,
  type MacroData,
  type MarketRegion,
  type MarketRow,
  type NewsItem,
  type Quote,
  type RecapData,
  type SearchResult,
} from "../shared";
import { handleLocalPortfolioRequest } from "./localPortfolio";

const UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const TV_HEADERS: Record<string, string> = {
  "User-Agent": UA,
  "Content-Type": "application/json",
  Accept: "application/json",
  Referer: "https://www.tradingview.com/",
  Origin: "https://www.tradingview.com",
};

const YF_HEADERS: Record<string, string> = {
  "User-Agent": UA,
  Accept: "application/json",
};

// ---- lightweight in-memory TTL + stale cache ----
type CacheEntry = { value: unknown; expiresAt: number };
const memCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = memCache.get(key);
  if (hit && hit.expiresAt > now) return hit.value as T;

  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;

  const p = loader()
    .then((val) => {
      memCache.set(key, { value: val, expiresAt: Date.now() + ttlMs });
      return val;
    })
    .catch((err) => {
      if (hit) return hit.value as T;
      throw err;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, p);
  return p;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 12_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ---- Indian & global index mappings ----
const TV_INDEX_MAP: Record<
  string,
  { tv: string; region: "india" | "america" | "forex" | "cfd" | "uk" | "germany" | "france"; name: string; exchange: string; currency: string }
> = {
  "^NSEI": { tv: "NSE:NIFTY", region: "india", name: "Nifty 50", exchange: "NSE", currency: "INR" },
  "^BSESN": { tv: "BSE:SENSEX", region: "india", name: "BSE Sensex", exchange: "BSE", currency: "INR" },
  "^NSEBANK": { tv: "NSE:BANKNIFTY", region: "india", name: "Bank Nifty", exchange: "NSE", currency: "INR" },
  "^CNXIT": { tv: "NSE:CNXIT", region: "india", name: "Nifty IT", exchange: "NSE", currency: "INR" },
  "^INDIAVIX": { tv: "NSE:INDIAVIX", region: "india", name: "India VIX", exchange: "NSE", currency: "INR" },
  "USDINR=X": { tv: "FX_IDC:USDINR", region: "forex", name: "USD / INR", exchange: "FX", currency: "INR" },
  "^GSPC": { tv: "SP:SPX", region: "america", name: "S&P 500", exchange: "SP", currency: "USD" },
  "^IXIC": { tv: "NASDAQ:IXIC", region: "america", name: "Nasdaq Composite", exchange: "NASDAQ", currency: "USD" },
  "^DJI": { tv: "DJ:DJI", region: "america", name: "Dow Jones", exchange: "DJ", currency: "USD" },
  "^VIX": { tv: "TVC:VIX", region: "cfd", name: "CBOE VIX", exchange: "CBOE", currency: "USD" },
  "^FTSE": { tv: "FTSE:UKX", region: "uk", name: "FTSE 100", exchange: "LSE", currency: "GBP" },
  "^GDAXI": { tv: "XETR:DAX", region: "germany", name: "DAX 40", exchange: "XETR", currency: "EUR" },
  "^FCHI": { tv: "EURONEXT:PX1", region: "france", name: "CAC 40", exchange: "EURONEXT", currency: "EUR" },
  "^STOXX50E": { tv: "TVC:SX5E", region: "cfd", name: "Euro Stoxx 50", exchange: "STOXX", currency: "EUR" },
};

const INDIA_INDEX_PROXIES: Record<string, string> = {
  "^NSEI": "Nifty 50",
  "^BSESN": "BSE Sensex",
  "^NSEBANK": "Bank Nifty",
  "^CNXIT": "Nifty IT",
  "USDINR=X": "USD / INR",
  "GOLDBEES.NS": "Gold ETF",
};

const US_INDEX_PROXIES: Record<string, string> = {
  "^GSPC": "S&P 500",
  "^IXIC": "Nasdaq",
  "^DJI": "Dow Jones",
};

const EU_INDEX_PROXIES: Record<string, string> = {
  "^FTSE": "FTSE 100",
  "^GDAXI": "DAX 40",
  "^FCHI": "CAC 40",
  "^STOXX50E": "Euro Stoxx 50",
};

const CRYPTO_NAMES: Record<string, string> = {
  BTC: "Bitcoin",
  ETH: "Ethereum",
  SOL: "Solana",
  BNB: "BNB",
  XRP: "XRP",
  ADA: "Cardano",
  DOGE: "Dogecoin",
  AVAX: "Avalanche",
  DOT: "Polkadot",
  LINK: "Chainlink",
  LTC: "Litecoin",
  MATIC: "Polygon",
  TON: "Toncoin",
  SHIB: "Shiba Inu",
  TRX: "TRON",
};

const TV_QUOTE_COLS = [
  "description",
  "close",
  "change_abs",
  "change",
  "open",
  "high",
  "low",
  "volume",
  "average_volume_90d_calc",
  "market_cap_basic",
  "price_earnings_ttm",
  "earnings_per_share_basic_ttm",
  "dividends_yield_current",
  "price_52_week_high",
  "price_52_week_low",
  "beta_1_year",
  "total_shares_outstanding",
  "exchange",
  "fundamental_currency_code",
];

function isNSEOpenNow(): boolean {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const wd = parts.find((p) => p.type === "weekday")?.value ?? "";
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    const mins = h * 60 + m;
    return !["Sat", "Sun"].includes(wd) && mins >= 555 && mins < 930;
  } catch {
    return false;
  }
}

function parseTvQuoteRow(
  orig: string,
  d: unknown[],
  fallbackCurrency: string,
  fallbackExchange: string,
  overrideName?: string
): Quote {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);
  const price = num(d[1]);
  const change = num(d[2]);
  const prev = price !== null && change !== null ? Number((price - change).toFixed(4)) : null;
  const isIn = isIndianSymbol(orig);

  return {
    symbol: orig,
    name: overrideName ?? str(d[0]) ?? orig,
    price,
    change,
    changePercent: num(d[3]),
    open: num(d[4]),
    high: num(d[5]),
    low: num(d[6]),
    previousClose: prev,
    bid: null,
    ask: null,
    volume: num(d[7]),
    avgVolume: num(d[8]),
    marketCap: num(d[9]),
    pe: num(d[10]),
    eps: num(d[11]),
    dividendYield: num(d[12]) !== null ? num(d[12])! / 100 : null,
    week52High: num(d[13]),
    week52Low: num(d[14]),
    beta: num(d[15]),
    sharesOutstanding: num(d[16]),
    currency: str(d[18]) ?? fallbackCurrency,
    exchange: str(d[17]) ?? fallbackExchange,
    marketState: isIn ? (isNSEOpenNow() ? "REGULAR" : "CLOSED") : "REGULAR",
    time: Math.floor(Date.now() / 1000),
    source: "tradingview",
    feedType: isIn ? (isNSEOpenNow() ? "delayed" : "eod") : "delayed",
  };
}

async function tvBatchQuotes(symbols: string[]): Promise<Map<string, Quote>> {
  const out = new Map<string, Quote>();
  const byRegion = new Map<string, Map<string, { orig: string; currency: string; exchange: string; name?: string }>>();

  const add = (region: string, tv: string, meta: { orig: string; currency: string; exchange: string; name?: string }) => {
    let m = byRegion.get(region);
    if (!m) {
      m = new Map();
      byRegion.set(region, m);
    }
    m.set(tv, meta);
  };

  for (const raw of symbols) {
    const sym = raw.toUpperCase();
    const idx = TV_INDEX_MAP[sym];
    if (idx) {
      add(idx.region, idx.tv, { orig: sym, currency: idx.currency, exchange: idx.exchange, name: idx.name });
    } else if (sym.endsWith(".NS")) {
      add("india", `NSE:${sym.slice(0, -3)}`, { orig: sym, currency: "INR", exchange: "NSE" });
    } else if (sym.endsWith(".BO")) {
      add("india", `BSE:${sym.slice(0, -3)}`, { orig: sym, currency: "INR", exchange: "BSE" });
    } else if (sym.endsWith(".L")) {
      add("uk", `LSE:${sym.slice(0, -2)}`, { orig: sym, currency: "GBP", exchange: "LSE" });
    } else if (sym.endsWith(".DE")) {
      add("germany", `XETR:${sym.slice(0, -3)}`, { orig: sym, currency: "EUR", exchange: "XETR" });
    } else if (sym.endsWith(".PA")) {
      add("france", `EURONEXT:${sym.slice(0, -3)}`, { orig: sym, currency: "EUR", exchange: "EURONEXT" });
    } else if (sym.endsWith(".AS")) {
      add("netherlands", `EURONEXT:${sym.slice(0, -3)}`, { orig: sym, currency: "EUR", exchange: "EURONEXT" });
    } else if (sym.endsWith(".SW")) {
      add("switzerland", `SIX:${sym.slice(0, -3)}`, { orig: sym, currency: "CHF", exchange: "SIX" });
    } else if (!sym.includes(".") && !sym.startsWith("^") && !isCryptoSymbol(sym)) {
      // US equities may be on NASDAQ, NYSE, or AMEX
      add("america", `NASDAQ:${sym}`, { orig: sym, currency: "USD", exchange: "NASDAQ" });
      add("america", `NYSE:${sym}`, { orig: sym, currency: "USD", exchange: "NYSE" });
      add("america", `AMEX:${sym}`, { orig: sym, currency: "USD", exchange: "AMEX" });
    }
  }

  await Promise.allSettled(
    [...byRegion.entries()].map(async ([region, tickerMap]) => {
      const res = await fetchWithTimeout(`https://scanner.tradingview.com/${region}/scan`, {
        method: "POST",
        headers: TV_HEADERS,
        body: JSON.stringify({
          symbols: { tickers: [...tickerMap.keys()] },
          columns: TV_QUOTE_COLS,
        }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: Array<{ s: string; d: unknown[] }> };
      for (const row of json.data ?? []) {
        const meta = tickerMap.get(row.s);
        if (!meta || out.has(meta.orig)) continue;
        const parsed = parseTvQuoteRow(meta.orig, row.d, meta.currency, meta.exchange, meta.name);
        if (parsed.price !== null) out.set(meta.orig, parsed);
      }
    })
  );

  return out;
}

async function yahooQuoteFromChart(symbol: string): Promise<Quote> {
  const endpoints = [
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, { headers: YF_HEADERS }, 9000);
      if (!res.ok) continue;
      const json = (await res.json()) as any;
      const meta = json?.chart?.result?.[0]?.meta;
      if (!meta || typeof meta.regularMarketPrice !== "number") continue;
      const price: number = meta.regularMarketPrice;
      const prev: number | null = typeof meta.chartPreviousClose === "number" ? meta.chartPreviousClose : meta.previousClose ?? null;
      const change = prev !== null ? Number((price - prev).toFixed(4)) : null;
      const changePercent = prev && change !== null ? Number(((change / prev) * 100).toFixed(4)) : null;
      return {
        symbol: symbol.toUpperCase(),
        name: TV_INDEX_MAP[symbol.toUpperCase()]?.name ?? meta.shortName ?? meta.longName ?? symbol,
        price,
        change,
        changePercent,
        open: typeof meta.regularMarketOpen === "number" ? meta.regularMarketOpen : null,
        high: typeof meta.regularMarketDayHigh === "number" ? meta.regularMarketDayHigh : null,
        low: typeof meta.regularMarketDayLow === "number" ? meta.regularMarketDayLow : null,
        previousClose: prev,
        bid: null,
        ask: null,
        volume: typeof meta.regularMarketVolume === "number" ? meta.regularMarketVolume : null,
        avgVolume: null,
        marketCap: null,
        pe: null,
        eps: null,
        dividendYield: null,
        week52High: typeof meta.fiftyTwoWeekHigh === "number" ? meta.fiftyTwoWeekHigh : null,
        week52Low: typeof meta.fiftyTwoWeekLow === "number" ? meta.fiftyTwoWeekLow : null,
        beta: null,
        sharesOutstanding: null,
        currency: meta.currency ?? (isIndianSymbol(symbol) ? "INR" : "USD"),
        exchange: meta.fullExchangeName ?? meta.exchangeName ?? (symbol.endsWith(".NS") ? "NSE" : "GLOBAL"),
        marketState: meta.marketState ?? null,
        time: typeof meta.regularMarketTime === "number" ? meta.regularMarketTime : null,
        source: "yahoo",
      };
    } catch {
      // try next
    }
  }
  throw new Error(`No quote found for ${symbol}`);
}

async function binanceQuotes(symbols: string[]): Promise<Map<string, Quote>> {
  const out = new Map<string, Quote>();
  if (symbols.length === 0) return out;

  const pairs = symbols.map((s) => `${s.toUpperCase().replace(/-USD$|USDT$/i, "")}USDT`);
  const origByPair = new Map<string, string>();
  symbols.forEach((s, i) => origByPair.set(pairs[i], s.toUpperCase()));

  try {
    const url =
      pairs.length === 1
        ? `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(pairs[0])}`
        : `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(pairs))}`;
    const res = await fetchWithTimeout(url, {}, 9000);
    if (res.ok) {
      const raw = await res.json();
      const rows: any[] = Array.isArray(raw) ? raw : [raw];
      for (const d of rows) {
        const sym = origByPair.get(d.symbol) ?? String(d.symbol).replace(/USDT$/, "");
        out.set(sym, {
          symbol: sym,
          name: CRYPTO_NAMES[sym] ?? sym,
          price: Number(d.lastPrice),
          change: Number(d.priceChange),
          changePercent: Number(d.priceChangePercent),
          open: Number(d.openPrice),
          high: Number(d.highPrice),
          low: Number(d.lowPrice),
          previousClose: Number(d.prevClosePrice),
          bid: Number(d.bidPrice) || null,
          ask: Number(d.askPrice) || null,
          volume: Number(d.volume),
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
          time: Math.floor(Date.now() / 1000),
          source: "binance",
          feedType: "live",
        });
      }
    }
  } catch {
    // Fallback per-symbol via Binance single ticker (in case one invalid symbol broke the batch)
    const results = await Promise.allSettled(
      pairs.map(async (pair, idx) => {
        const r = await fetchWithTimeout(
          `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(pair)}`,
          {},
          7000
        );
        if (!r.ok) throw new Error("binance single failed");
        const d: any = await r.json();
        const sym = symbols[idx].toUpperCase();
        out.set(sym, {
          symbol: sym,
          name: CRYPTO_NAMES[sym] ?? sym,
          price: Number(d.lastPrice),
          change: Number(d.priceChange),
          changePercent: Number(d.priceChangePercent),
          open: Number(d.openPrice),
          high: Number(d.highPrice),
          low: Number(d.lowPrice),
          previousClose: Number(d.prevClosePrice),
          bid: Number(d.bidPrice) || null,
          ask: Number(d.askPrice) || null,
          volume: Number(d.volume),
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
          time: Math.floor(Date.now() / 1000),
          source: "binance",
          feedType: "live",
        });
      })
    );
    void results;
  }

  return out;
}

async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const normalized = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (normalized.length === 0) return [];

  const fresh = new Map<string, Quote>();
  const missing: string[] = [];
  const now = Date.now();
  for (const s of normalized) {
    const hit = memCache.get(`q:${s}`);
    if (hit && hit.expiresAt > now) fresh.set(s, hit.value as Quote);
    else missing.push(s);
  }

  if (missing.length > 0) {
    const cryptoSyms = missing.filter((s) => isCryptoSymbol(s));
    const equitySyms = missing.filter((s) => !isCryptoSymbol(s));

    const [cryptoRes, tvRes] = await Promise.allSettled([
      binanceQuotes(cryptoSyms),
      tvBatchQuotes(equitySyms),
    ]);

    const fetched = new Map<string, Quote>();
    if (cryptoRes.status === "fulfilled") {
      for (const [k, v] of cryptoRes.value) fetched.set(k, v);
    }
    if (tvRes.status === "fulfilled") {
      for (const [k, v] of tvRes.value) fetched.set(k, v);
    }

    // Fallback Yahoo Chart for any remaining symbols (including exotic tickers or indices)
    const stillMissing = missing.filter((s) => !fetched.has(s)).slice(0, 12);
    if (stillMissing.length > 0) {
      const yfRes = await Promise.allSettled(
        stillMissing.map((s) => yahooQuoteFromChart(isCryptoSymbol(s) ? `${s}-USD` : s))
      );
      yfRes.forEach((r, idx) => {
        if (r.status === "fulfilled") {
          const orig = stillMissing[idx];
          fetched.set(orig, { ...r.value, symbol: orig });
        }
      });
    }

    for (const [k, v] of fetched) {
      memCache.set(`q:${k}`, { value: v, expiresAt: Date.now() + 12_000 });
      fresh.set(k, v);
    }
  }

  return normalized
    .map((s) => fresh.get(s) ?? (memCache.get(`q:${s}`)?.value as Quote | undefined))
    .filter((q): q is Quote => Boolean(q));
}

// ---- Historical OHLCV candles ----
const RANGE_MAP: Record<string, { yfRange: string; yfInterval: string; binanceInterval: string; binanceLimit: number }> = {
  "1D": { yfRange: "1d", yfInterval: "5m", binanceInterval: "5m", binanceLimit: 288 },
  "5D": { yfRange: "5d", yfInterval: "15m", binanceInterval: "15m", binanceLimit: 360 },
  "1M": { yfRange: "1mo", yfInterval: "1d", binanceInterval: "1h", binanceLimit: 480 },
  "6M": { yfRange: "6mo", yfInterval: "1d", binanceInterval: "4h", binanceLimit: 600 },
  YTD: { yfRange: "ytd", yfInterval: "1d", binanceInterval: "1d", binanceLimit: 365 },
  "1Y": { yfRange: "1y", yfInterval: "1d", binanceInterval: "1d", binanceLimit: 365 },
  "5Y": { yfRange: "5y", yfInterval: "1wk", binanceInterval: "1w", binanceLimit: 260 },
  MAX: { yfRange: "max", yfInterval: "1mo", binanceInterval: "1M", binanceLimit: 180 },
};

async function getHistory(symbol: string, rangeKey: string): Promise<Candle[]> {
  const sym = symbol.toUpperCase();
  const cfg = RANGE_MAP[rangeKey] ?? RANGE_MAP["6M"];
  const cacheKey = `hist:${sym}:${rangeKey}`;
  const storageKey = `mg-candles:${sym}:${rangeKey}`;

  return cached(cacheKey, 90_000, async () => {
    // 1. Crypto -> Binance Klines
    if (isCryptoSymbol(sym)) {
      const pair = `${sym.replace(/-USD$|USDT$/i, "")}USDT`;
      try {
        const res = await fetchWithTimeout(
          `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=${cfg.binanceInterval}&limit=${cfg.binanceLimit}`,
          {},
          10_000
        );
        if (res.ok) {
          const rows: any[] = await res.json();
          const candles: Candle[] = rows.map((r) => ({
            time: Math.round(Number(r[0]) / 1000),
            open: Number(r[1]),
            high: Number(r[2]),
            low: Number(r[3]),
            close: Number(r[4]),
            volume: Number(r[5]),
          }));
          if (candles.length > 0) {
            AsyncStorage.setItem(storageKey, JSON.stringify(candles)).catch(() => {});
            return candles;
          }
        }
      } catch {
        // fall through to Yahoo / cache
      }
    }

    // 2. Yahoo Finance Chart (query1 -> query2)
    const yfSym = isCryptoSymbol(sym) ? `${sym}-USD` : sym;
    const urls = [
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yfSym)}?range=${cfg.yfRange}&interval=${cfg.yfInterval}&includePrePost=false`,
      `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yfSym)}?range=${cfg.yfRange}&interval=${cfg.yfInterval}&includePrePost=false`,
    ];

    for (const url of urls) {
      try {
        const res = await fetchWithTimeout(url, { headers: YF_HEADERS }, 10_000);
        if (!res.ok) continue;
        const json: any = await res.json();
        const result = json?.chart?.result?.[0];
        const ts: number[] = result?.timestamp ?? [];
        const q = result?.indicators?.quote?.[0] ?? {};
        const candles: Candle[] = [];
        for (let i = 0; i < ts.length; i++) {
          const [o, h, l, c] = [q.open?.[i], q.high?.[i], q.low?.[i], q.close?.[i]];
          if (o == null || h == null || l == null || c == null) continue;
          candles.push({
            time: ts[i],
            open: Number(o),
            high: Number(h),
            low: Number(l),
            close: Number(c),
            volume: Number(q.volume?.[i] ?? 0),
          });
        }
        if (candles.length > 0) {
          AsyncStorage.setItem(storageKey, JSON.stringify(candles)).catch(() => {});
          return candles;
        }
      } catch {
        // try next endpoint
      }
    }

    // 3. Persistent device cache fallback
    try {
      const saved = await AsyncStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Candle[];
        if (parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }

    throw new Error(`No chart data available for ${sym}`);
  });
}

// ---- Market scans (Screener, Sectors, Recap) ----
async function scanMarket(market: MarketRegion): Promise<MarketRow[]> {
  return cached(`scan:${market}`, 60_000, async () => {
    if (market === "in") {
      const res = await fetchWithTimeout("https://scanner.tradingview.com/india/scan", {
        method: "POST",
        headers: TV_HEADERS,
        body: JSON.stringify({
          columns: ["description", "close", "change", "market_cap_basic", "sector", "volume", "exchange"],
          filter: [
            { left: "type", operation: "equal", right: "stock" },
            { left: "typespecs", operation: "has", right: ["common"] },
            { left: "exchange", operation: "equal", right: "NSE" },
          ],
          sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
          range: [0, 300],
        }),
      });
      if (!res.ok) throw new Error(`India scan failed (${res.status})`);
      const json: any = await res.json();
      return (json.data ?? [])
        .map((r: any) => {
          const [name, close, change, marketCap, sector, volume, exchange] = r.d;
          const bare = String(r.s ?? "").split(":")[1] ?? "";
          return {
            symbol: bare ? `${bare}.NS` : "",
            name: name ?? bare,
            price: typeof close === "number" ? close : null,
            changePercent: typeof change === "number" ? change : null,
            marketCap: typeof marketCap === "number" ? marketCap : null,
            sector: sector || "Other",
            volume: typeof volume === "number" ? volume : null,
            exchange: exchange ?? "NSE",
            country: "India",
            currency: "INR",
          } as MarketRow;
        })
        .filter((r: MarketRow) => Boolean(r.symbol));
    }

    if (market === "us") {
      const res = await fetchWithTimeout("https://scanner.tradingview.com/america/scan", {
        method: "POST",
        headers: TV_HEADERS,
        body: JSON.stringify({
          columns: ["description", "close", "change", "market_cap_basic", "sector", "volume", "exchange"],
          filter: [
            { left: "type", operation: "equal", right: "stock" },
            { left: "typespecs", operation: "has", right: ["common"] },
          ],
          sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
          range: [0, 300],
        }),
      });
      if (!res.ok) throw new Error(`US scan failed (${res.status})`);
      const json: any = await res.json();
      return (json.data ?? [])
        .map((r: any) => {
          const [name, close, change, marketCap, sector, volume, exchange] = r.d;
          const sym = String(r.s ?? "").split(":")[1] ?? "";
          return {
            symbol: sym,
            name: name ?? sym,
            price: typeof close === "number" ? close : null,
            changePercent: typeof change === "number" ? change : null,
            marketCap: typeof marketCap === "number" ? marketCap : null,
            sector: sector || "Other",
            volume: typeof volume === "number" ? volume : null,
            exchange: exchange ?? "NASDAQ",
            country: "United States",
            currency: "USD",
          } as MarketRow;
        })
        .filter((r: MarketRow) => Boolean(r.symbol) && r.exchange !== "OTC");
    }

    // Europe top markets
    const euConfigs = [
      { region: "uk", exchange: "LSE", suffix: ".L", currency: "GBP" },
      { region: "germany", exchange: "XETR", suffix: ".DE", currency: "EUR" },
      { region: "france", exchange: "EURONEXT", suffix: ".PA", currency: "EUR" },
      { region: "netherlands", exchange: "EURONEXT", suffix: ".AS", currency: "EUR" },
      { region: "switzerland", exchange: "SIX", suffix: ".SW", currency: "CHF" },
    ];
    const settled = await Promise.allSettled(
      euConfigs.map(async (m) => {
        const res = await fetchWithTimeout(`https://scanner.tradingview.com/${m.region}/scan`, {
          method: "POST",
          headers: TV_HEADERS,
          body: JSON.stringify({
            columns: ["description", "close", "change", "market_cap_basic", "sector", "volume", "fundamental_currency_code"],
            filter: [
              { left: "type", operation: "equal", right: "stock" },
              { left: "typespecs", operation: "has", right: ["common"] },
              { left: "exchange", operation: "equal", right: m.exchange },
            ],
            sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
            range: [0, 80],
          }),
        });
        if (!res.ok) return [] as MarketRow[];
        const json: any = await res.json();
        return (json.data ?? []).map((r: any) => {
          const [name, close, change, marketCap, sector, volume, curr] = r.d;
          const bare = String(r.s ?? "").split(":")[1] ?? "";
          return {
            symbol: bare ? `${bare}${m.suffix}` : "",
            name: name ?? bare,
            price: typeof close === "number" ? close : null,
            changePercent: typeof change === "number" ? change : null,
            marketCap: typeof marketCap === "number" ? marketCap : null,
            sector: sector || "Other",
            volume: typeof volume === "number" ? volume : null,
            exchange: m.exchange,
            currency: curr || m.currency,
          } as MarketRow;
        });
      })
    );

    return settled
      .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
      .filter((r) => Boolean(r.symbol))
      .sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0));
  });
}

// ---- Lightweight zero-dependency RSS news parser ----
function decodeEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();
}

async function fetchRss(url: string, fallbackPublisher: string, symbol: string | null): Promise<NewsItem[]> {
  const res = await fetchWithTimeout(url, { headers: { "User-Agent": UA } }, 9000);
  if (!res.ok) return [];
  const xml = await res.text();
  const items: NewsItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && items.length < 20) {
    const block = match[1];
    const titleM = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link>([\s\S]*?)<\/link>/i);
    const pubM = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const srcM = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
    const title = titleM ? decodeEntities(titleM[1]) : "";
    const link = linkM ? decodeEntities(linkM[1]) : "";
    if (!title || !link) continue;
    let publishedAt: string | null = null;
    if (pubM) {
      const dt = new Date(decodeEntities(pubM[1]));
      if (!Number.isNaN(dt.getTime())) publishedAt = dt.toISOString();
    }
    items.push({
      title,
      link,
      publisher: srcM ? decodeEntities(srcM[1]) : fallbackPublisher,
      publishedAt,
      symbol,
    });
  }
  return items;
}

function dedupeNews(lists: NewsItem[][]): NewsItem[] {
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const item of lists.flat()) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 72);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")).slice(0, 20);
}

async function getNews(symbol?: string, market: MarketRegion = "in"): Promise<NewsItem[]> {
  const key = `news:${symbol ?? ""}:${market}`;
  return cached(key, 120_000, async () => {
    if (symbol) {
      const sym = symbol.toUpperCase();
      if (isIndianSymbol(sym)) {
        const clean = sym.replace(/\.(NS|BO)$/i, "").replace(/^\^/, "");
        const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${clean} NSE stock`)}&hl=en-IN&gl=IN&ceid=IN:en`;
        return fetchRss(url, "Google News India", sym);
      }
      if (isCryptoSymbol(sym)) {
        const name = CRYPTO_NAMES[sym] ?? sym;
        const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${name} crypto`)}&hl=en-US&gl=US&ceid=US:en`;
        return fetchRss(url, "Crypto News", sym);
      }
      const yfUrl = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(sym)}&region=US&lang=en-US`;
      const items = await fetchRss(yfUrl, "Yahoo Finance", sym);
      if (items.length > 0) return items;
      const gnUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`${sym} stock`)}&hl=en-US&gl=US&ceid=US:en`;
      return fetchRss(gnUrl, "Google News", sym);
    }

    if (market === "in") {
      const res = await Promise.allSettled([
        fetchRss("https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms", "Economic Times", null),
        fetchRss("https://www.livemint.com/rss/markets", "Livemint", null),
        fetchRss(
          "https://news.google.com/rss/search?q=NSE+BSE+Sensex+Nifty+stock+market+India&hl=en-IN&gl=IN&ceid=IN:en",
          "Google News India",
          null
        ),
      ]);
      return dedupeNews(res.map((r) => (r.status === "fulfilled" ? r.value : [])));
    }

    const q = market === "eu" ? "European stock market FTSE DAX CAC" : "US stock market S&P 500 Nasdaq";
    return fetchRss(
      `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`,
      "Market News",
      null
    );
  });
}

// ---- Macro & Recap ----
async function getMacro(region: MarketRegion): Promise<MacroData> {
  return cached(`macro:${region}`, 30_000, async () => {
    if (region === "in") {
      const [quotes, vixQuotes] = await Promise.all([
        getQuotes(Object.keys(INDIA_INDEX_PROXIES)),
        getQuotes(["^INDIAVIX"]).catch(() => [] as Quote[]),
      ]);
      return {
        region: "in",
        yields: [
          { tenor: "RBI Repo", value: 6.25 },
          { tenor: "10Y G-Sec", value: 6.72 },
        ],
        vix: vixQuotes[0]?.price ?? null,
        vixSymbol: "^INDIAVIX",
        vixLabel: "INDIA VIX",
        indexes: quotes.map((q) => ({
          symbol: q.symbol,
          label: INDIA_INDEX_PROXIES[q.symbol] ?? q.name ?? q.symbol,
          price: q.price,
          changePercent: q.changePercent,
          currency: q.currency ?? "INR",
        })),
        policyRate: 6.25,
        policyRateLabel: "RBI Repo",
        inflation: 4.3,
        inflationLabel: "India CPI",
        source: "NSE/TradingView",
      };
    }

    if (region === "eu") {
      const quotes = await getQuotes(Object.keys(EU_INDEX_PROXIES));
      return {
        region: "eu",
        yields: [{ tenor: "ECB Rate", value: 2.75 }],
        vix: null,
        indexes: quotes.map((q) => ({
          symbol: q.symbol,
          label: EU_INDEX_PROXIES[q.symbol] ?? q.name ?? q.symbol,
          price: q.price,
          changePercent: q.changePercent,
          currency: q.currency ?? "EUR",
        })),
        policyRate: 2.75,
        policyRateLabel: "ECB Rate",
        inflation: 2.4,
        inflationLabel: "Euro CPI",
        source: "TradingView",
      };
    }

    const [quotes, vixQuotes] = await Promise.all([
      getQuotes(Object.keys(US_INDEX_PROXIES)),
      getQuotes(["^VIX"]).catch(() => [] as Quote[]),
    ]);
    return {
      region: "us",
      yields: [{ tenor: "Fed Funds", value: 4.33 }],
      vix: vixQuotes[0]?.price ?? null,
      vixSymbol: "^VIX",
      vixLabel: "CBOE VIX",
      indexes: quotes.map((q) => ({
        symbol: q.symbol,
        label: US_INDEX_PROXIES[q.symbol] ?? q.name ?? q.symbol,
        price: q.price,
        changePercent: q.changePercent,
        currency: q.currency ?? "USD",
      })),
      policyRate: 4.33,
      policyRateLabel: "Fed Funds",
      inflation: 2.8,
      inflationLabel: "US CPI",
      source: "TradingView",
    };
  });
}

async function getRecap(market: MarketRegion): Promise<RecapData> {
  return cached(`recap:${market}`, 45_000, async () => {
    const [macro, rows, news] = await Promise.all([
      getMacro(market),
      scanMarket(market).catch(() => [] as MarketRow[]),
      getNews(undefined, market).catch(() => [] as NewsItem[]),
    ]);

    const withChg = rows.filter((r) => typeof r.changePercent === "number" && r.price !== null);
    const gainers = [...withChg].sort((a, b) => (b.changePercent ?? 0) - (a.changePercent ?? 0)).slice(0, 8);
    const losers = [...withChg].sort((a, b) => (a.changePercent ?? 0) - (b.changePercent ?? 0)).slice(0, 8);

    const sectorBuckets = new Map<string, number[]>();
    for (const r of withChg) {
      const list = sectorBuckets.get(r.sector) ?? [];
      list.push(r.changePercent!);
      sectorBuckets.set(r.sector, list);
    }
    const sectors = [...sectorBuckets.entries()]
      .map(([sector, vals]) => ({
        sector,
        avgChangePercent: Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)),
      }))
      .sort((a, b) => b.avgChangePercent - a.avgChangePercent);

    const lead = macro.indexes[0];
    const leadDir =
      lead?.changePercent == null
        ? "steady"
        : lead.changePercent >= 0
        ? `up ${lead.changePercent.toFixed(2)}%`
        : `down ${Math.abs(lead.changePercent).toFixed(2)}%`;
    const topSec = sectors[0]?.sector;
    const summary = lead
      ? `${lead.label} is trading ${leadDir}${topSec ? `, with ${topSec} leading sector performance.` : "."}`
      : "Live regional market overview updated.";

    return {
      market,
      summary,
      updatedAt: new Date().toISOString(),
      indexes: macro.indexes,
      vix: macro.vix,
      vixSymbol: macro.vixSymbol,
      vixLabel: macro.vixLabel,
      gainers,
      losers,
      sectors,
      news: news.slice(0, 12),
    };
  });
}

// ---- Universal symbol search ----
const EXCHANGE_SUFFIX: Array<{ match: RegExp; suffix: string; market: "in" | "eu" | "us" }> = [
  { match: /^nse$/i, suffix: ".NS", market: "in" },
  { match: /^bse$/i, suffix: ".BO", market: "in" },
  { match: /^(lse|lsin)$/i, suffix: ".L", market: "eu" },
  { match: /^(xetr|fra|ger|gettex)$/i, suffix: ".DE", market: "eu" },
  { match: /euronext paris|^par$/i, suffix: ".PA", market: "eu" },
  { match: /euronext amsterdam|^ams$/i, suffix: ".AS", market: "eu" },
  { match: /^(six|swx|ebs)$/i, suffix: ".SW", market: "eu" },
  { match: /^(mil|bit)$/i, suffix: ".MI", market: "eu" },
  { match: /^(bme|mce)$/i, suffix: ".MC", market: "eu" },
];

async function searchSymbols(query: string, preferredCountry = "IN"): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  return cached(`search:${q.toLowerCase()}:${preferredCountry}`, 120_000, async () => {
    const out: SearchResult[] = [];

    // Instant local match for top crypto coins
    const upperQ = q.toUpperCase();
    for (const [sym, name] of Object.entries(CRYPTO_NAMES)) {
      if (sym.includes(upperQ) || name.toUpperCase().includes(upperQ)) {
        out.push({ symbol: sym, name, exchange: "Binance", type: "crypto", market: "crypto" });
      }
    }

    try {
      const url = `https://symbol-search.tradingview.com/symbol_search/v3/?text=${encodeURIComponent(
        q
      )}&hl=1&lang=en&search_type=undefined&domain=production&sort_by_country=${encodeURIComponent(preferredCountry)}`;
      const res = await fetchWithTimeout(url, { headers: TV_HEADERS }, 9000);
      if (res.ok) {
        const json: any = await res.json();
        const strip = (s: string) => String(s ?? "").replace(/<\/?em>/g, "");
        for (const r of (json.symbols ?? []).slice(0, 25)) {
          if (!["stock", "fund", "dr", "index", "crypto"].includes(r.type)) continue;
          const exchange = String(r.exchange ?? "");
          const rawSym = strip(r.symbol);
          if (r.type === "crypto") {
            const clean = rawSym.replace(/USDT$|USD$/i, "");
            if (clean && !out.some((x) => x.symbol === clean)) {
              out.push({ symbol: clean, name: strip(r.description || clean), exchange: exchange || "CRYPTO", type: "crypto", market: "crypto" });
            }
            continue;
          }
          const matched = EXCHANGE_SUFFIX.find((e) => e.match.test(exchange));
          const suffix = matched?.suffix ?? "";
          const market = matched?.market ?? "us";
          const symbol = rawSym.includes(".") ? rawSym : rawSym + suffix;
          if (!out.some((x) => x.symbol === symbol)) {
            out.push({ symbol, name: strip(r.description || rawSym), exchange, type: r.type, market });
          }
        }
      }
    } catch {
      // ignore if TV search temporarily fails
    }

    if (preferredCountry === "IN") {
      out.sort((a, b) => {
        const score = (m?: string) => (m === "in" ? 0 : m === "us" ? 1 : m === "eu" ? 2 : 3);
        return score(a.market) - score(b.market);
      });
    }

    return out.slice(0, 18);
  });
}

function parseQuery(queryStr: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!queryStr) return out;
  for (const part of queryStr.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    if (eq === -1) {
      out[decodeURIComponent(part)] = "";
    } else {
      const k = decodeURIComponent(part.slice(0, eq));
      const v = decodeURIComponent(part.slice(eq + 1).replace(/\+/g, " "));
      out[k] = v;
    }
  }
  return out;
}

// ---- Main standalone request router ----
export async function standaloneRequest<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  rawPath: string,
  body?: unknown
): Promise<T> {
  const [pathname, queryStr = ""] = rawPath.split("?");
  const params = parseQuery(queryStr);

  // Portfolio CRUD -> local on-device AsyncStorage
  if (pathname.startsWith("/api/portfolios")) {
    return (await handleLocalPortfolioRequest(method, pathname, body)) as T;
  }

  if (pathname === "/api/quotes") {
    const syms = (params["symbols"] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return (await getQuotes(syms)) as T;
  }

  const histMatch = pathname.match(/^\/api\/history\/(.+)$/);
  if (histMatch) {
    const sym = decodeURIComponent(histMatch[1]);
    const range = params["range"] ?? "6M";
    return (await getHistory(sym, range)) as T;
  }

  if (pathname === "/api/macro") {
    const region = (params["region"] ?? "in") as MarketRegion;
    return (await getMacro(region)) as T;
  }

  if (pathname === "/api/recap") {
    const market = (params["market"] ?? "in") as MarketRegion;
    return (await getRecap(market)) as T;
  }

  if (pathname === "/api/sectors") {
    const market = (params["market"] ?? "in") as MarketRegion;
    const rows = await scanMarket(market);
    const sectors = [...new Set(rows.map((r) => r.sector).filter(Boolean))].sort();
    return sectors as T;
  }

  if (pathname === "/api/screener") {
    const market = (params["market"] ?? "in") as MarketRegion;
    const sector = params["sector"] ?? "";
    const sort = params["sort"] ?? "marketCap";
    const dir = params["dir"] === "asc" ? 1 : -1;
    const limit = Math.min(Number(params["limit"] ?? 100) || 100, 300);

    let rows = await scanMarket(market);
    if (sector) rows = rows.filter((r) => r.sector === sector);
    rows = [...rows].sort((a, b) => {
      const av = (a as any)[sort] ?? -Infinity;
      const bv = (b as any)[sort] ?? -Infinity;
      return (av - bv) * dir;
    });
    return rows.slice(0, limit) as T;
  }

  if (pathname === "/api/search") {
    const q = params["q"] ?? "";
    const country = params["country"] ?? "IN";
    return (await searchSymbols(q, country)) as T;
  }

  if (pathname === "/api/news") {
    const symbol = params["symbol"] || undefined;
    const market = (params["market"] ?? "in") as MarketRegion;
    return (await getNews(symbol, market)) as T;
  }

  const optMatch = pathname.match(/^\/api\/options\/(.+)$/);
  if (optMatch) {
    throw new Error("Live F&O option chain is not available on public feeds.");
  }

  throw new Error(`Unknown standalone endpoint: ${pathname}`);
}
