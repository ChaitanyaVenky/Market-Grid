import { Router } from "express";
import { cached, cacheGet, cacheStore, staleGet } from "../cache.js";
import { withFallback } from "../providers/registry.js";
import * as india from "../providers/india.js";
import * as yahoo from "../providers/yahoo.js";
import * as stooq from "../providers/stooq.js";
import * as nasdaq from "../providers/nasdaq.js";
import * as fred from "../providers/fred.js";
import * as ecb from "../providers/ecb.js";
import * as tradingview from "../providers/tradingview.js";
import * as coingecko from "../providers/coingecko.js";
import * as binance from "../providers/binance.js";
import * as news from "../providers/news.js";
import * as econcalendar from "../providers/econcalendar.js";
import * as finra from "../providers/finra.js";
import * as secedgar from "../providers/secedgar.js";

export const marketRouter = Router();

const QUOTE_TTL = 10_000;
const HISTORY_TTL = 120_000;
const NEWS_TTL = 120_000;

function fail(req: any, res: any, err: unknown) {
  const detail = err instanceof Error ? err.message : String(err);
  console.error("[market]", req.path, detail);
  res.status(502).json({ error: "All data providers are temporarily unavailable. Try again shortly." });
}

function isVix(symbol: string): boolean {
  return symbol.toUpperCase() === "^VIX" || symbol.toUpperCase() === "VIX";
}

async function vixQuote(): Promise<yahoo.Quote> {
  const points = await fred.series("VIXCLS", 5);
  if (points.length === 0) throw new Error("fred: no VIX data");
  const last = points[points.length - 1];
  const prev = points.length > 1 ? points[points.length - 2] : null;
  const price = last.value;
  const previousClose = prev?.value ?? null;
  const change = previousClose !== null ? price - previousClose : null;
  const changePercent = previousClose ? (change! / previousClose) * 100 : null;
  return {
    symbol: "^VIX",
    name: "CBOE Volatility Index",
    price,
    change,
    changePercent,
    open: null,
    high: null,
    low: null,
    previousClose,
    bid: null,
    ask: null,
    volume: null,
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
    exchange: "CBOE",
    marketState: null,
    time: null,
    source: "fred",
  };
}

const VIX_RANGE_N: Record<string, number> = {
  "1D": 5,
  "5D": 5,
  "1M": 22,
  "6M": 130,
  YTD: 200,
  "1Y": 252,
  "5Y": 1260,
  MAX: 20_000,
};

async function vixHistory(rangeKey: string): Promise<yahoo.Candle[]> {
  const n = VIX_RANGE_N[rangeKey] ?? 130;
  const points = await fred.series("VIXCLS", n);
  return points.map((p) => {
    const time = Math.floor(new Date(p.date + "T00:00:00Z").getTime() / 1000);
    return { time, open: p.value, high: p.value, low: p.value, close: p.value, volume: 0 };
  });
}

// ---- quotes (per-symbol cache + smart India/Crypto/VIX/US routing) ----

const FALLBACK_PER_SYMBOL_CAP = 20;

async function getQuotes(symbols: string[]): Promise<yahoo.Quote[]> {
  const fresh = new Map<string, yahoo.Quote>();
  const missing: string[] = [];
  for (const sym of symbols) {
    const hit = cacheGet<yahoo.Quote>(`quote:${sym}`);
    if (hit) fresh.set(sym, hit);
    else missing.push(sym);
  }
  if (missing.length === 0) return symbols.map((s) => fresh.get(s)!).filter(Boolean);

  const fetched = new Map<string, yahoo.Quote>();
  let remaining = missing;

  // 1. Indian stocks & indices (.NS / .BO / ^NSEI / ^BSESN / ^INDIAVIX / USDINR=X)
  // Routed directly to India provider — never wastes calls on Nasdaq US API.
  const indiaSymbols = remaining.filter((s) => india.isIndianSymbol(s));
  if (indiaSymbols.length > 0) {
    try {
      const rows = await india.getIndiaQuotes(indiaSymbols);
      for (const q of rows) fetched.set(q.symbol.toUpperCase(), q);
    } catch {
      // handled per-symbol below if partial
    }
    remaining = remaining.filter((s) => !fetched.has(s) && !india.isIndianSymbol(s));
  }

  // 2. Crypto
  const cryptoSymbols = remaining.filter((s) => binance.CRYPTO_SYMBOLS.has(s));
  if (cryptoSymbols.length > 0) {
    const results = await Promise.allSettled(cryptoSymbols.map((s) => binance.quote(s)));
    results.forEach((r, i) => {
      if (r.status === "fulfilled") fetched.set(cryptoSymbols[i], r.value);
    });
    remaining = remaining.filter((s) => !fetched.has(s));
  }

  // 3. US VIX
  const vixSymbols = remaining.filter((s) => isVix(s));
  if (vixSymbols.length > 0) {
    const results = await Promise.allSettled(vixSymbols.map(() => vixQuote()));
    results.forEach((r, i) => {
      if (r.status === "fulfilled") fetched.set(vixSymbols[i], r.value);
    });
    remaining = remaining.filter((s) => !fetched.has(s));
  }

  // 4. US / Global Equities (TradingView Scanner -> Yahoo v8 Direct Chart -> Nasdaq -> Yahoo v7 -> Stooq)
  if (remaining.length > 0) {
    try {
      const tvRows = await tradingview.usBatchQuotes(remaining);
      for (const q of tvRows) fetched.set(q.symbol.toUpperCase(), q);
      remaining = remaining.filter((s) => !fetched.has(s));
    } catch {
      // fall through to Yahoo v8 direct chart
    }
  }

  if (remaining.length > 0) {
    const batch = remaining.slice(0, FALLBACK_PER_SYMBOL_CAP);
    const results = await Promise.allSettled(batch.map((s) => yahoo.quoteFromChart(s)));
    results.forEach((r, i) => {
      if (r.status === "fulfilled") fetched.set(batch[i], r.value);
    });
    remaining = remaining.filter((s) => !fetched.has(s));
  }

  if (remaining.length > 0) {
    const nasdaqResults = await Promise.allSettled(remaining.map((s) => nasdaq.quote(s)));
    nasdaqResults.forEach((r, i) => {
      if (r.status === "fulfilled") fetched.set(remaining[i], r.value);
    });
    remaining = remaining.filter((s) => !fetched.has(s));
  }

  if (remaining.length > 0) {
    try {
      const rows = await yahoo.quotes(remaining);
      for (const q of rows) fetched.set(q.symbol, q);
      remaining = remaining.filter((s) => !fetched.has(s));
    } catch {
      // fall through
    }
  }

  if (remaining.length > 0) {
    const batch = remaining.slice(0, FALLBACK_PER_SYMBOL_CAP);
    const results = await Promise.allSettled(batch.map((s) => stooq.quote(s)));
    results.forEach((r, i) => {
      if (r.status === "fulfilled") fetched.set(batch[i], r.value);
    });
  }

  // Fill US fundamentals gaps via TradingView
  const needsFundamentals = [...fetched.values()].filter(
    (q) => !india.isIndianSymbol(q.symbol) && q.exchange && q.pe === null
  );
  if (needsFundamentals.length > 0) {
    try {
      const fundamentals = await tradingview.scanFundamentals(
        needsFundamentals.map((q) => ({ symbol: q.symbol, exchange: q.exchange }))
      );
      for (const q of needsFundamentals) {
        const f = fundamentals.get(q.symbol);
        if (!f) continue;
        q.open = q.open ?? f.open;
        q.marketCap = q.marketCap ?? f.marketCap ?? null;
        q.pe = q.pe ?? f.pe;
        q.eps = q.eps ?? f.eps;
        q.dividendYield = q.dividendYield ?? f.dividendYield;
        q.beta = q.beta ?? f.beta;
        q.sharesOutstanding = q.sharesOutstanding ?? f.sharesOutstanding;
      }
    } catch {
      // best-effort enrichment
    }
  }

  for (const [sym, q] of fetched) cacheStore(`quote:${sym}`, q, QUOTE_TTL);

  const out: yahoo.Quote[] = [];
  for (const sym of symbols) {
    const q = fresh.get(sym) ?? fetched.get(sym) ?? staleGet<yahoo.Quote>(`quote:${sym}`);
    if (q) out.push(q);
  }
  return out;
}

marketRouter.get("/quotes", async (req, res) => {
  const symbols = String(req.query.symbols ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 150);
  if (symbols.length === 0) return res.status(400).json({ error: "symbols required" });
  try {
    const data = await getQuotes(symbols);
    if (data.length === 0) throw new Error("no quotes from any provider");
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

// ---- history / candles ----

function aggregateCandles(candles: yahoo.Candle[], bucketSec: number): yahoo.Candle[] {
  if (bucketSec <= 0 || candles.length === 0) return candles;
  const out: yahoo.Candle[] = [];
  let cur: yahoo.Candle | null = null;
  let curBucket = -1;
  for (const c of candles) {
    const b = Math.floor(c.time / bucketSec) * bucketSec;
    if (!cur || b !== curBucket) {
      if (cur) out.push(cur);
      curBucket = b;
      cur = { time: b, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume };
    } else {
      if (c.high > cur.high) cur.high = c.high;
      if (c.low < cur.low) cur.low = c.low;
      cur.close = c.close;
      cur.volume += c.volume;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function resolveYahooSpec(rangeKey: string, explicitInterval?: string): { range: string; interval: string; aggSec: number } {
  if (explicitInterval) {
    const iv = explicitInterval.trim();
    const specs: Record<string, { range: string; interval: string; aggSec: number }> = {
      "1s": { range: "1d", interval: "1m", aggSec: 0 },
      "1m": { range: "5d", interval: "1m", aggSec: 0 },
      "2m": { range: "1mo", interval: "2m", aggSec: 0 },
      "3m": { range: "5d", interval: "1m", aggSec: 180 },
      "5m": { range: "1mo", interval: "5m", aggSec: 0 },
      "10m": { range: "1mo", interval: "5m", aggSec: 600 },
      "15m": { range: "1mo", interval: "15m", aggSec: 0 },
      "30m": { range: "1mo", interval: "30m", aggSec: 0 },
      "45m": { range: "1mo", interval: "15m", aggSec: 2700 },
      "1h": { range: "3mo", interval: "60m", aggSec: 0 },
      "2h": { range: "6mo", interval: "60m", aggSec: 7200 },
      "4h": { range: "1y", interval: "60m", aggSec: 14400 },
      "6h": { range: "1y", interval: "60m", aggSec: 21600 },
      "12h": { range: "1y", interval: "60m", aggSec: 43200 },
      "1d": { range: "2y", interval: "1d", aggSec: 0 },
      "1D": { range: "2y", interval: "1d", aggSec: 0 },
      "3d": { range: "2y", interval: "1d", aggSec: 259200 },
      "3D": { range: "2y", interval: "1d", aggSec: 259200 },
      "1w": { range: "5y", interval: "1wk", aggSec: 0 },
      "1W": { range: "5y", interval: "1wk", aggSec: 0 },
      "1wk": { range: "5y", interval: "1wk", aggSec: 0 },
      "1M": { range: "max", interval: "1mo", aggSec: 0 },
      "1mo": { range: "max", interval: "1mo", aggSec: 0 },
    };
    if (specs[iv]) return specs[iv];
  }
  const yr = yahooRange(rangeKey);
  return { ...yr, aggSec: 0 };
}

marketRouter.get("/history/:symbol", async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  const rangeKey = String(req.query.range ?? "6M");
  const explicitInterval = typeof req.query.interval === "string" ? req.query.interval.trim() : undefined;
  const cryptoBase = binance.extractCryptoBase(symbol);
  const fastIntraday = explicitInterval && ["1s", "1m", "2m", "3m", "5m", "10m", "15m"].includes(explicitInterval);
  const ttl = fastIntraday ? 6_000 : HISTORY_TTL;
  const ySpec = resolveYahooSpec(rangeKey, explicitInterval);

  try {
    const data = await cached(`history:${symbol}:${rangeKey}:${explicitInterval ?? "auto"}`, ttl, async () => {
      if (india.isIndianSymbol(symbol)) {
        const raw = await india.getIndiaHistory(symbol, ySpec.range, ySpec.interval);
        return ySpec.aggSec > 0 ? aggregateCandles(raw, ySpec.aggSec) : raw;
      }
      if (cryptoBase) {
        return withFallback([
          ["binance", () => binance.history(cryptoBase, rangeKey, explicitInterval)],
          [
            "yahoo",
            async () => {
              const raw = await yahoo.history(`${cryptoBase}-USD`, ySpec.range, ySpec.interval);
              return ySpec.aggSec > 0 ? aggregateCandles(raw, ySpec.aggSec) : raw;
            },
          ],
        ]);
      }
      if (isVix(symbol)) return vixHistory(rangeKey);
      return withFallback([
        [
          "yahoo-direct",
          async () => {
            const raw = await india.getIndiaHistory(symbol, ySpec.range, ySpec.interval);
            return ySpec.aggSec > 0 ? aggregateCandles(raw, ySpec.aggSec) : raw;
          },
        ],
        ["nasdaq", () => nasdaq.history(symbol, rangeKey)],
        [
          "yahoo",
          async () => {
            const raw = await yahoo.history(symbol, ySpec.range, ySpec.interval);
            return ySpec.aggSec > 0 ? aggregateCandles(raw, ySpec.aggSec) : raw;
          },
        ],
        ["stooq", () => stooq.history(symbol)],
      ]);
    });
    if (!Array.isArray(data) || data.length === 0) throw new Error("empty history from all providers");
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

function yahooRange(rangeKey: string): { range: string; interval: string } {
  const map: Record<string, { range: string; interval: string }> = {
    "1D": { range: "1d", interval: "5m" },
    "5D": { range: "5d", interval: "15m" },
    "1M": { range: "1mo", interval: "1h" },
    "3M": { range: "3mo", interval: "1d" },
    "6M": { range: "6mo", interval: "1d" },
    YTD: { range: "ytd", interval: "1d" },
    "1Y": { range: "1y", interval: "1d" },
    "5Y": { range: "5y", interval: "1wk" },
    MAX: { range: "max", interval: "1mo" },
    ALL: { range: "max", interval: "1mo" },
  };
  return map[rangeKey] ?? map["6M"];
}

// ---- search (India-first, resolves US/EU/Crypto on demand) ----

marketRouter.get("/search", async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const country = String(req.query.country ?? "IN").toUpperCase();
  if (!q) return res.json([]);
  try {
    const data = await cached(`search:${country}:${q.toLowerCase()}`, 300_000, () =>
      withFallback([
        ["tradingview", () => tradingview.search(q, country)],
        ["yahoo", () => yahoo.search(q)],
      ])
    );
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

// ---- news (India-first by default) ----

marketRouter.get("/news", async (req, res) => {
  const symbol = req.query.symbol ? String(req.query.symbol).toUpperCase() : null;
  const region = String(req.query.region ?? "in").toLowerCase();
  try {
    const data = await cached(`news:${region}:${symbol ?? "top"}`, NEWS_TTL, async () => {
      if (symbol) {
        const isIn = india.isIndianSymbol(symbol);
        const clean = symbol.replace(/\.(NS|BO)$/i, "").replace(/^\^/, "");
        const lists = await Promise.allSettled(
          isIn
            ? [news.indiaTopNews(`${clean} share price NSE`), news.symbolNews(symbol)]
            : [news.symbolNews(symbol), news.topNews(symbol + " stock")]
        );
        const ok = lists.filter((r) => r.status === "fulfilled").map((r) => (r as any).value);
        if (ok.length === 0) throw new Error("all news sources failed");
        return news.dedupe(ok).slice(0, 40);
      }

      const lists = await Promise.allSettled(
        region === "in"
          ? [
              news.economicTimesMarkets(),
              news.livemintMarkets(),
              news.indiaTopNews("NSE BSE Nifty Sensex RBI market India"),
            ]
          : [news.topNews("stock market"), news.topNews("federal reserve economy")]
      );
      const ok = lists.filter((r) => r.status === "fulfilled").map((r) => (r as any).value);
      if (ok.length === 0) throw new Error("all news sources failed");
      return news.dedupe(ok).slice(0, 40);
    });
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

// ---- economic calendar ----

marketRouter.get("/econ-calendar", async (req, res) => {
  try {
    const data = await cached("econ-calendar", 900_000, () => econcalendar.weeklyEvents());
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

// ---- options (Indian NSE F&O + US Options) ----

marketRouter.get("/options/:symbol", async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  const expiry = req.query.expiry ? String(req.query.expiry) : undefined;
  if (binance.extractCryptoBase(symbol)) {
    return res.json({
      symbol,
      underlyingPrice: null,
      expirationDates: [],
      selectedDate: null,
      calls: [],
      puts: [],
      pcr: null,
      note: "F&O Option Chains apply to NSE/BSE & US equities (e.g. RELIANCE, NIFTY, AAPL). Spot Crypto trades 24/7.",
    });
  }
  try {
    const data = await cached(`options:${symbol}:${expiry ?? "front"}`, 60_000, () =>
      india.isIndianSymbol(symbol)
        ? india.getIndiaOptionChain(symbol)
        : withFallback([
            ["nasdaq", () => nasdaq.optionChain(symbol, expiry)],
            [
              "yahoo",
              async () => {
                const y = await yahoo.options(symbol);
                return {
                  symbol: y.symbol,
                  underlyingPrice: y.underlyingPrice,
                  expirationDates: y.expirationDates.map((d: number) => new Date(d * 1000).toISOString().slice(0, 10)),
                  selectedDate: y.selectedDate ? new Date(y.selectedDate * 1000).toISOString().slice(0, 10) : null,
                  calls: y.calls,
                  puts: y.puts,
                };
              },
            ],
          ])
    );
    res.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (india.isIndianSymbol(symbol)) {
      return res.status(503).json({ error: msg });
    }
    fail(req, res, err);
  }
});

// ---- crypto (on-demand) ----

marketRouter.get("/crypto", async (req, res) => {
  try {
    const data = await cached("crypto:markets", 5_000, () =>
      withFallback([
        ["coingecko", () => coingecko.markets(50)],
        ["binance", () => binance.markets()],
      ])
    );
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

marketRouter.get("/crypto/global", async (req, res) => {
  try {
    const data = await cached("crypto:global", 120_000, () =>
      withFallback([["coingecko", () => coingecko.globalStats()]])
    );
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

marketRouter.get("/crypto/orderbook/:symbol", async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  if (!binance.CRYPTO_SYMBOLS.has(symbol)) {
    return res.status(400).json({ error: "unsupported crypto symbol" });
  }
  try {
    const data = await cached(`orderbook:${symbol}`, 5_000, () =>
      withFallback([["binance", () => binance.orderBook(symbol)]])
    );
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

// ---- macro: India default, US & EU on-demand ----

const YIELD_SERIES: Array<{ id: string; tenor: string }> = [
  { id: "DGS3MO", tenor: "3M" },
  { id: "DGS5", tenor: "5Y" },
  { id: "DGS10", tenor: "10Y" },
  { id: "DGS30", tenor: "30Y" },
];

const INDEX_PROXIES: Record<string, string> = {
  SPY: "S&P 500 (SPY)",
  DIA: "Dow Jones (DIA)",
  QQQ: "Nasdaq 100 (QQQ)",
  IWM: "Russell 2000 (IWM)",
  GLD: "Gold (GLD)",
  USO: "WTI Crude (USO)",
  TLT: "20Y+ Treasury (TLT)",
  UUP: "Dollar Index (UUP)",
};

const EU_YIELD_SERIES: Array<{ flowRef: string; key: string; tenor: string }> = [
  { flowRef: "YC", key: "B.U2.EUR.4F.G_N_A.SV_C_YM.SR_3M", tenor: "3M" },
  { flowRef: "YC", key: "B.U2.EUR.4F.G_N_A.SV_C_YM.SR_5Y", tenor: "5Y" },
  { flowRef: "YC", key: "B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y", tenor: "10Y" },
  { flowRef: "YC", key: "B.U2.EUR.4F.G_N_A.SV_C_YM.SR_30Y", tenor: "30Y" },
];

const EU_POLICY_RATE = { flowRef: "FM", key: "D.U2.EUR.4F.KR.DFR.LEV" };
const EU_INFLATION = { flowRef: "ICP", key: "M.U2.N.000000.4.ANR" };

const EU_INDEX_PROXIES: Record<string, string> = {
  FEZ: "Euro Stoxx 50 (FEZ)",
  IEUR: "MSCI Europe (IEUR)",
  EWG: "Germany (EWG)",
  EWU: "UK (EWU)",
  EWQ: "France (EWQ)",
  EWI: "Italy (EWI)",
};

marketRouter.get("/macro", async (req, res) => {
  try {
    const region = String(req.query.region ?? "in").toLowerCase();

    if (region === "in") {
      const data = await india.getIndiaMacro(getQuotes);
      if (data.yields.length === 0 && data.indexes.length === 0) {
        throw new Error("no India macro data from any provider");
      }
      res.json(data);
      return;
    }

    if (region === "eu") {
      const [yieldResults, policyRate, inflation, quotes] = await Promise.all([
        Promise.allSettled(
          EU_YIELD_SERIES.map((s) => cached(`ecb:${s.key}`, 300_000, () => ecb.latest(s.flowRef, s.key)))
        ),
        cached(`ecb:${EU_POLICY_RATE.key}`, 300_000, () => ecb.latest(EU_POLICY_RATE.flowRef, EU_POLICY_RATE.key)).catch(
          () => null
        ),
        cached(`ecb:${EU_INFLATION.key}`, 300_000, () => ecb.latest(EU_INFLATION.flowRef, EU_INFLATION.key)).catch(
          () => null
        ),
        getQuotes(Object.keys(EU_INDEX_PROXIES)),
      ]);
      const yields = EU_YIELD_SERIES.map((s, i) => {
        const r = yieldResults[i];
        return { tenor: s.tenor, value: r.status === "fulfilled" ? r.value?.value ?? null : null };
      }).filter((y) => y.value !== null);

      const indexes = quotes.map((q) => ({
        symbol: q.symbol,
        label: EU_INDEX_PROXIES[q.symbol] ?? q.symbol,
        price: q.price,
        changePercent: q.changePercent,
        currency: q.currency ?? "USD",
      }));

      if (yields.length === 0 && indexes.length === 0) throw new Error("no EU macro data from any provider");
      res.json({
        region: "eu",
        yields,
        vix: null,
        indexes,
        policyRate: policyRate?.value ?? null,
        policyRateLabel: "ECB Depo",
        inflation: inflation?.value ?? null,
        inflationLabel: "HICP",
        source: "ECB + Nasdaq",
      });
      return;
    }

    const [yieldResults, vix, quotes] = await Promise.all([
      Promise.allSettled(YIELD_SERIES.map((s) => cached(`fred:${s.id}`, 300_000, () => fred.latest(s.id)))),
      cached("fred:VIXCLS", 300_000, () => fred.latest("VIXCLS")).catch(() => null),
      getQuotes(Object.keys(INDEX_PROXIES)),
    ]);
    const yields = YIELD_SERIES.map((s, i) => {
      const r = yieldResults[i];
      return { tenor: s.tenor, value: r.status === "fulfilled" ? r.value?.value ?? null : null };
    }).filter((y) => y.value !== null);

    const indexes = quotes.map((q) => ({
      symbol: q.symbol,
      label: INDEX_PROXIES[q.symbol] ?? q.symbol,
      price: q.price,
      changePercent: q.changePercent,
      currency: q.currency ?? "USD",
    }));

    if (yields.length === 0 && indexes.length === 0) throw new Error("no macro data from any provider");
    res.json({
      region: "us",
      yields,
      vix: vix?.value ?? null,
      vixSymbol: "^VIX",
      vixLabel: "VIX",
      indexes,
      policyRate: null,
      inflation: null,
      source: "FRED + Nasdaq",
    });
  } catch (err) {
    fail(req, res, err);
  }
});

// ---- heatmap + screener: India ("in") default, US & EU on-demand ----

export function marketParam(req: any): "in" | "us" | "eu" {
  const m = String(req.query.market ?? "in").toLowerCase();
  if (m === "us" || m === "eu" || m === "in") return m;
  return "in";
}

const EU_FX_SERIES: Record<string, { flowRef: string; key: string }> = {
  GBP: { flowRef: "EXR", key: "D.GBP.EUR.SP00.A" },
  SEK: { flowRef: "EXR", key: "D.SEK.EUR.SP00.A" },
  CHF: { flowRef: "EXR", key: "D.CHF.EUR.SP00.A" },
};

async function eurFxRates(): Promise<Record<string, number>> {
  const rates: Record<string, number> = { EUR: 1 };
  const entries = await Promise.all(
    Object.entries(EU_FX_SERIES).map(async ([ccy, s]) => {
      const point = await cached(`ecb:fx:${ccy}`, 3_600_000, () => ecb.latest(s.flowRef, s.key)).catch(() => null);
      return [ccy, point?.value ?? null] as const;
    })
  );
  for (const [ccy, rate] of entries) if (rate) rates[ccy] = rate;
  return rates;
}

async function marketRows(market: "in" | "us" | "eu"): Promise<tradingview.MarketRow[]> {
  if (market === "in") {
    return cached("marketscan:in", 5_000, () => tradingview.indiaMarketScan(1500));
  }
  if (market === "eu") {
    return cached("marketscan:eu", 5_000, async () => {
      const [rows, fx] = await Promise.all([tradingview.europeMarketScan(1500), eurFxRates()]);
      return rows.map((r) => {
        const rate = r.currency ? fx[r.currency] : undefined;
        return rate && r.marketCap ? { ...r, marketCap: r.marketCap / rate } : r;
      });
    });
  }
  return cached("marketscan:full", 3_000, () => tradingview.marketScan(1500));
}

marketRouter.get("/heatmap", async (req, res) => {
  try {
    const rows = await marketRows(marketParam(req));
    const top = rows.filter((r) => r.marketCap).slice(0, 150);
    res.json(top);
  } catch (err) {
    fail(req, res, err);
  }
});

marketRouter.get("/screener", async (req, res) => {
  try {
    let rows = await marketRows(marketParam(req));
    const num = (v: unknown) => (v === undefined ? undefined : Number(v));
    const f = {
      sector: req.query.sector ? String(req.query.sector) : undefined,
      marketCapMin: num(req.query.marketCapMin),
      changeMin: num(req.query.changeMin),
      changeMax: num(req.query.changeMax),
      volumeMin: num(req.query.volumeMin),
    };
    rows = rows.filter((r) => {
      if (f.sector && r.sector !== f.sector) return false;
      if (f.marketCapMin !== undefined && (r.marketCap ?? 0) < f.marketCapMin) return false;
      if (f.changeMin !== undefined && (r.changePercent ?? -Infinity) < f.changeMin) return false;
      if (f.changeMax !== undefined && (r.changePercent ?? Infinity) > f.changeMax) return false;
      if (f.volumeMin !== undefined && (r.volume ?? 0) < f.volumeMin) return false;
      return true;
    });
    const sortKey = String(req.query.sort ?? "marketCap") as keyof tradingview.MarketRow;
    const dir = req.query.dir === "asc" ? 1 : -1;
    rows = [...rows].sort((a, b) => {
      const av = (a[sortKey] as number | null) ?? -Infinity;
      const bv = (b[sortKey] as number | null) ?? -Infinity;
      return (av < bv ? -1 : av > bv ? 1 : 0) * dir;
    });
    res.json(rows.slice(0, 500));
  } catch (err) {
    fail(req, res, err);
  }
});

marketRouter.get("/sectors", async (req, res) => {
  try {
    const rows = await marketRows(marketParam(req));
    res.json([...new Set(rows.map((r) => r.sector))].sort());
  } catch {
    res.json([]);
  }
});

// ---- market recap (India default, US on-demand) ----

const RECAP_TTL = 15_000;

function pct(n: number | null | undefined): string {
  if (n === null || n === undefined) return "flat";
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function buildIndiaRecapSummary(d: {
  indexes: Array<{ symbol: string; label: string; changePercent: number | null }>;
  bestSector?: { sector: string; avgChangePercent: number };
  worstSector?: { sector: string; avgChangePercent: number };
  gainers: tradingview.MarketRow[];
  losers: tradingview.MarketRow[];
  vix: number | null;
}): string {
  const nifty = d.indexes.find((i) => i.symbol === "^NSEI");
  const sensex = d.indexes.find((i) => i.symbol === "^BSESN");
  const bankNifty = d.indexes.find((i) => i.symbol === "^NSEBANK");
  const chg = nifty?.changePercent ?? 0;
  const dir = chg > 0.15 ? "trading higher" : chg < -0.15 ? "trading lower" : "little changed";

  const parts: string[] = [];
  parts.push(
    `Indian equities are ${dir}, with the Nifty 50 ${pct(nifty?.changePercent)}, Sensex ${pct(sensex?.changePercent)} and Bank Nifty ${pct(bankNifty?.changePercent)}.`
  );
  if (d.bestSector && d.worstSector && d.bestSector.sector !== d.worstSector.sector) {
    parts.push(
      `${d.bestSector.sector} leads NSE sectors (${pct(d.bestSector.avgChangePercent)}), while ${d.worstSector.sector} lags (${pct(d.worstSector.avgChangePercent)}).`
    );
  }
  if (d.gainers[0] && d.losers[0]) {
    parts.push(
      `${d.gainers[0].name} leads NSE advancers (${pct(d.gainers[0].changePercent)}), while ${d.losers[0].name} is the top decliner (${pct(d.losers[0].changePercent)}).`
    );
  }
  if (d.vix !== null) {
    parts.push(`India VIX stands at ${d.vix.toFixed(2)}.`);
  }
  return parts.join(" ");
}

function buildUsRecapSummary(d: {
  indexes: Array<{ symbol: string; label: string; changePercent: number | null }>;
  bestSector?: { sector: string; avgChangePercent: number };
  worstSector?: { sector: string; avgChangePercent: number };
  gainers: tradingview.MarketRow[];
  losers: tradingview.MarketRow[];
  vix: number | null;
}): string {
  const spy = d.indexes.find((i) => i.symbol === "SPY");
  const qqq = d.indexes.find((i) => i.symbol === "QQQ");
  const dia = d.indexes.find((i) => i.symbol === "DIA");
  const spyChange = spy?.changePercent ?? 0;
  const dir = spyChange > 0.15 ? "trading higher" : spyChange < -0.15 ? "trading lower" : "little changed";

  const parts: string[] = [];
  parts.push(
    `US stocks are ${dir}, with the S&P 500 ${pct(spy?.changePercent)}, the Nasdaq 100 ${pct(qqq?.changePercent)} and the Dow ${pct(dia?.changePercent)}.`
  );
  if (d.bestSector && d.worstSector && d.bestSector.sector !== d.worstSector.sector) {
    parts.push(
      `${d.bestSector.sector} is leading sector performance (${pct(d.bestSector.avgChangePercent)}), while ${d.worstSector.sector} lags (${pct(d.worstSector.avgChangePercent)}).`
    );
  }
  if (d.gainers[0] && d.losers[0]) {
    parts.push(
      `${d.gainers[0].name} paces advancers (${pct(d.gainers[0].changePercent)}), while ${d.losers[0].name} declines (${pct(d.losers[0].changePercent)}).`
    );
  }
  if (d.vix !== null) {
    parts.push(`The VIX volatility index is at ${d.vix.toFixed(2)}.`);
  }
  return parts.join(" ");
}

marketRouter.get("/recap", async (req, res) => {
  const market = marketParam(req);
  try {
    if (market === "us") {
      const data = await cached("recap:us", RECAP_TTL, async () => {
        const [quotes, vix, rows, headlines] = await Promise.all([
          getQuotes(Object.keys(INDEX_PROXIES)),
          cached("fred:VIXCLS", 300_000, () => fred.latest("VIXCLS")).catch(() => null),
          marketRows("us"),
          cached("news:recap:us", NEWS_TTL, async () => {
            const lists = await Promise.allSettled([news.topNews("stock market"), news.topNews("federal reserve economy")]);
            const ok = lists.filter((r) => r.status === "fulfilled").map((r) => (r as any).value);
            return ok.length > 0 ? news.dedupe(ok) : [];
          }),
        ]);
        const indexes = quotes.map((q) => ({
          symbol: q.symbol,
          label: INDEX_PROXIES[q.symbol] ?? q.symbol,
          price: q.price,
          changePercent: q.changePercent,
          currency: q.currency ?? "USD",
        }));
        const ranked = rows.filter((r) => (r.marketCap ?? 0) > 2_000_000_000 && r.changePercent !== null);
        const gainers = [...ranked].sort((a, b) => (b.changePercent ?? 0) - (a.changePercent ?? 0)).slice(0, 5);
        const losers = [...ranked].sort((a, b) => (a.changePercent ?? 0) - (b.changePercent ?? 0)).slice(0, 5);
        const sectorMap = new Map<string, { sum: number; count: number }>();
        for (const r of rows) {
          if (r.changePercent === null || !r.sector) continue;
          const cur = sectorMap.get(r.sector) ?? { sum: 0, count: 0 };
          cur.sum += r.changePercent;
          cur.count += 1;
          sectorMap.set(r.sector, cur);
        }
        const sectors = [...sectorMap.entries()]
          .map(([sector, { sum, count }]) => ({ sector, avgChangePercent: sum / count }))
          .sort((a, b) => b.avgChangePercent - a.avgChangePercent);
        const summary = buildUsRecapSummary({
          indexes,
          bestSector: sectors[0],
          worstSector: sectors[sectors.length - 1],
          gainers,
          losers,
          vix: vix?.value ?? null,
        });
        return {
          market: "us" as const,
          summary,
          updatedAt: new Date().toISOString(),
          indexes,
          vix: vix?.value ?? null,
          vixSymbol: "^VIX",
          vixLabel: "VIX",
          gainers,
          losers,
          sectors: sectors.slice(0, 3).concat(sectors.length > 3 ? sectors.slice(-3) : []),
          news: headlines.slice(0, 6),
        };
      });
      res.json(data);
      return;
    }

    // Default: India Market Recap
    const data = await cached("recap:in", RECAP_TTL, async () => {
      const [quotes, vixQuotes, rows, headlines] = await Promise.all([
        getQuotes(Object.keys(india.INDIA_INDEX_PROXIES)),
        getQuotes(["^INDIAVIX"]).catch(() => []),
        marketRows("in"),
        cached("news:recap:in", NEWS_TTL, async () => {
          const lists = await Promise.allSettled([
            news.economicTimesMarkets(),
            news.livemintMarkets(),
            news.indiaTopNews("NSE BSE Nifty Sensex India"),
          ]);
          const ok = lists.filter((r) => r.status === "fulfilled").map((r) => (r as any).value);
          return ok.length > 0 ? news.dedupe(ok) : [];
        }),
      ]);

      const indexes = quotes.map((q) => ({
        symbol: q.symbol,
        label: india.INDIA_INDEX_PROXIES[q.symbol] ?? q.symbol,
        price: q.price,
        changePercent: q.changePercent,
        currency: q.currency ?? "INR",
      }));

      // Filter to liquid Indian mid/large caps (> ₹5,000 Cr = 5e10 INR)
      const ranked = rows.filter((r) => (r.marketCap ?? 0) > 5e10 && r.changePercent !== null);
      const gainers = [...ranked].sort((a, b) => (b.changePercent ?? 0) - (a.changePercent ?? 0)).slice(0, 5);
      const losers = [...ranked].sort((a, b) => (a.changePercent ?? 0) - (b.changePercent ?? 0)).slice(0, 5);

      const sectorMap = new Map<string, { sum: number; count: number }>();
      for (const r of rows) {
        if (r.changePercent === null || !r.sector) continue;
        const cur = sectorMap.get(r.sector) ?? { sum: 0, count: 0 };
        cur.sum += r.changePercent;
        cur.count += 1;
        sectorMap.set(r.sector, cur);
      }
      const sectors = [...sectorMap.entries()]
        .map(([sector, { sum, count }]) => ({ sector, avgChangePercent: sum / count }))
        .sort((a, b) => b.avgChangePercent - a.avgChangePercent);

      const vixVal = vixQuotes[0]?.price ?? null;
      const summary = buildIndiaRecapSummary({
        indexes,
        bestSector: sectors[0],
        worstSector: sectors[sectors.length - 1],
        gainers,
        losers,
        vix: vixVal,
      });

      return {
        market: "in" as const,
        summary,
        updatedAt: new Date().toISOString(),
        indexes,
        vix: vixVal,
        vixSymbol: "^INDIAVIX",
        vixLabel: "INDIA VIX",
        gainers,
        losers,
        sectors: sectors.slice(0, 3).concat(sectors.length > 3 ? sectors.slice(-3) : []),
        news: headlines.slice(0, 6),
      };
    });
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

// ---- earnings calendar ----

marketRouter.get("/calendar", async (req, res) => {
  const symbols = String(req.query.symbols ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 30);
  if (symbols.length === 0) return res.status(400).json({ error: "symbols required" });
  try {
    const data = await cached(`calendar:${symbols.join(",")}`, 3_600_000, () => tradingview.earningsCalendar(symbols));
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

marketRouter.get("/earnings-history/:symbol", async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  if (india.isIndianSymbol(symbol)) {
    return res.json([]);
  }
  try {
    const data = await cached(`earnings-history:${symbol}`, 3_600_000, async () => {
      try {
        const [surprises, candles] = await Promise.all([
          nasdaq.earningsSurprise(symbol),
          withFallback([
            ["nasdaq", () => nasdaq.history(symbol, "1Y")],
            ["yahoo", () => yahoo.history(symbol, yahooRange("1Y").range, yahooRange("1Y").interval)],
            ["stooq", () => stooq.history(symbol)],
          ]),
        ]);
        if (surprises.length > 0) {
          const sorted = [...candles].sort((a, b) => a.time - b.time);
          const closeOnOrAfter = (unixSeconds: number) => {
            for (let i = 0; i < sorted.length; i++) {
              if (sorted[i].time >= unixSeconds - 3 * 86_400) return i;
            }
            return -1;
          };
          return surprises.map((s) => {
            const idx = closeOnOrAfter(s.dateReported);
            const dayAfterChangePercent =
              idx >= 0 && idx + 1 < sorted.length
                ? ((sorted[idx + 1].close - sorted[idx].close) / sorted[idx].close) * 100
                : null;
            return { ...s, dayAfterChangePercent };
          });
        }
      } catch {
        // Fallback to official SEC EDGAR XBRL companyfacts
      }
      return secedgar.earningsFacts(symbol);
    });
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

marketRouter.get("/short-volume/:symbol", async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  if (india.isIndianSymbol(symbol)) return res.json(null);
  try {
    const day = await cached("finra-shortvol-day", 6 * 3_600_000, () => finra.latestDay());
    const row = day.get(symbol);
    if (!row) return res.json(null);
    res.json({ ...row, shortVolumePercent: (row.shortVolume / row.totalVolume) * 100 });
  } catch (err) {
    fail(req, res, err);
  }
});

marketRouter.get("/insider/:symbol", async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  if (india.isIndianSymbol(symbol)) return res.json([]);
  try {
    const data = await cached(`insider:${symbol}`, 3_600_000, () => secedgar.insiderTransactions(symbol));
    res.json(data);
  } catch (err) {
    fail(req, res, err);
  }
});

marketRouter.get("/congress", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  try {
    const all = await cached("us-congress-ptr-filings", 6 * 3_600_000, () =>
      secedgar.houseCongressFilings(120)
    );
    const filtered = q
      ? all.filter(
          (t) =>
            t.representative.toLowerCase().includes(q) ||
            t.stateDistrict.toLowerCase().includes(q) ||
            t.filingDate.toLowerCase().includes(q)
        )
      : all;
    res.json(filtered.slice(0, 60));
  } catch {
    res.json([]);
  }
});
