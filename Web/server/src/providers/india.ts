import * as yahoo from "./yahoo.js";
import * as tradingview from "./tradingview.js";
import * as fred from "./fred.js";
import { cached } from "../cache.js";
import { db } from "../db.js";

export type IndiaProviderMode = "public" | "truedata" | "broker-oauth";

export function activeIndiaProviderMode(): IndiaProviderMode {
  const raw = (process.env.INDIA_DATA_PROVIDER ?? "public").toLowerCase();
  if (raw === "truedata" || raw === "broker-oauth") return raw;
  return "public";
}

export const INDIAN_INDEX_SYMBOLS = new Set([
  "^NSEI",
  "^BSESN",
  "^NSEBANK",
  "^CNXIT",
  "^NSEMDCP50",
  "^INDIAVIX",
  "USDINR=X",
]);

export function isIndianSymbol(symbol: string): boolean {
  const s = symbol.trim().toUpperCase();
  return s.endsWith(".NS") || s.endsWith(".BO") || INDIAN_INDEX_SYMBOLS.has(s);
}

export const INDIA_INDEX_PROXIES: Record<string, string> = {
  "^NSEI": "Nifty 50",
  "^BSESN": "BSE Sensex",
  "^NSEBANK": "Bank Nifty",
  "^CNXIT": "Nifty IT",
  "USDINR=X": "USD / INR",
  "GOLDBEES.NS": "Gold ETF (GOLDBEES)",
};

// TradingView symbols for Indian benchmark indices (zero Yahoo rate-limit exposure!)
const TV_INDIA_INDEX_MAP: Record<string, { tv: string; region: "india" | "forex"; name: string; exchange: string }> = {
  "^NSEI": { tv: "NSE:NIFTY", region: "india", name: "Nifty 50", exchange: "NSE" },
  "^BSESN": { tv: "BSE:SENSEX", region: "india", name: "BSE Sensex", exchange: "BSE" },
  "^NSEBANK": { tv: "NSE:BANKNIFTY", region: "india", name: "Bank Nifty", exchange: "NSE" },
  "^CNXIT": { tv: "NSE:CNXIT", region: "india", name: "Nifty IT", exchange: "NSE" },
  "^INDIAVIX": { tv: "NSE:INDIAVIX", region: "india", name: "India VIX", exchange: "NSE" },
  "USDINR=X": { tv: "FX_IDC:USDINR", region: "forex", name: "USD / INR", exchange: "FX" },
};

const TV_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "Content-Type": "application/json",
  Referer: "https://www.tradingview.com/",
  Origin: "https://www.tradingview.com",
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
];

export type IndiaQuote = yahoo.Quote & {
  feedType: "live" | "delayed" | "eod";
  verified?: boolean;
  exchangeTime?: string | null;
};

function isNSEOpenNow(): boolean {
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
}

function nowIST(): string {
  return (
    new Date().toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour12: false,
    }) + " IST"
  );
}

function decorateIndiaQuote(q: yahoo.Quote, mode: IndiaProviderMode): IndiaQuote {
  const nseOpen = isNSEOpenNow();
  const feedType: "live" | "delayed" | "eod" =
    mode === "public" ? (nseOpen ? "delayed" : "eod") : nseOpen ? "live" : "eod";
  const exchangeTime = q.time
    ? new Date(q.time * 1000).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour12: false,
      }) + " IST"
    : nowIST();
  return {
    ...q,
    currency: q.currency ?? "INR",
    exchange: q.symbol.endsWith(".BO") ? "BSE" : q.exchange ?? "NSE",
    source: mode === "public" ? q.source : mode,
    feedType,
    exchangeTime,
  };
}

/**
 * Primary fast batched quote fetch for Indian stocks & indices via TradingView
 * Scanner (zero Yahoo 429 rate-limits, returns full OHLC + fundamentals in 1 POST!).
 */
async function tvIndiaBatchQuotes(symbols: string[]): Promise<Map<string, yahoo.Quote>> {
  const out = new Map<string, yahoo.Quote>();
  const indiaMap = new Map<string, string>();
  const forexMap = new Map<string, string>();

  for (const sym of symbols) {
    const upper = sym.toUpperCase();
    const mapped = TV_INDIA_INDEX_MAP[upper];
    if (mapped) {
      if (mapped.region === "forex") forexMap.set(mapped.tv, upper);
      else indiaMap.set(mapped.tv, upper);
    } else if (upper.endsWith(".NS")) {
      indiaMap.set(`NSE:${upper.slice(0, -3)}`, upper);
    } else if (upper.endsWith(".BO")) {
      indiaMap.set(`BSE:${upper.slice(0, -3)}`, upper);
    }
  }

  const runScan = async (region: "india" | "forex", tickerMap: Map<string, string>) => {
    if (tickerMap.size === 0) return;
    const res = await fetch(`https://scanner.tradingview.com/${region}/scan`, {
      method: "POST",
      headers: TV_HEADERS,
      body: JSON.stringify({
        symbols: { tickers: [...tickerMap.keys()] },
        columns: TV_QUOTE_COLS,
      }),
    });
    if (!res.ok) throw new Error(`tradingview ${region} scan ${res.status}`);
    const json = await res.json();
    const rows: Array<{ s: string; d: any[] }> = json?.data ?? [];
    const ts = Math.floor(Date.now() / 1000);

    for (const row of rows) {
      const orig = tickerMap.get(row.s);
      if (!orig) continue;
      const [
        desc,
        close,
        chgAbs,
        chgPct,
        open,
        high,
        low,
        vol,
        avgVol,
        mcap,
        pe,
        eps,
        divYield,
        w52h,
        w52l,
        beta,
        shares,
        exch,
      ] = row.d;
      const price = typeof close === "number" && isFinite(close) ? close : null;
      const change = typeof chgAbs === "number" && isFinite(chgAbs) ? chgAbs : null;
      const prev = price !== null && change !== null ? Number((price - change).toFixed(2)) : null;
      const idxMeta = TV_INDIA_INDEX_MAP[orig];

      out.set(orig, {
        symbol: orig,
        name: idxMeta?.name ?? desc ?? orig,
        price,
        change,
        changePercent: typeof chgPct === "number" && isFinite(chgPct) ? chgPct : null,
        open: typeof open === "number" ? open : null,
        high: typeof high === "number" ? high : null,
        low: typeof low === "number" ? low : null,
        previousClose: prev,
        bid: null,
        ask: null,
        volume: typeof vol === "number" ? vol : null,
        avgVolume: typeof avgVol === "number" ? avgVol : null,
        marketCap: typeof mcap === "number" ? mcap : null,
        pe: typeof pe === "number" ? pe : null,
        eps: typeof eps === "number" ? eps : null,
        dividendYield: typeof divYield === "number" ? divYield / 100 : null,
        week52High: typeof w52h === "number" ? w52h : null,
        week52Low: typeof w52l === "number" ? w52l : null,
        beta: typeof beta === "number" ? beta : null,
        sharesOutstanding: typeof shares === "number" ? shares : null,
        currency: "INR",
        exchange: idxMeta?.exchange ?? exch ?? (orig.endsWith(".BO") ? "BSE" : "NSE"),
        marketState: isNSEOpenNow() ? "REGULAR" : "CLOSED",
        time: ts,
        source: "tradingview-nse",
      });
    }
  };

  await Promise.allSettled([runScan("india", indiaMap), runScan("forex", forexMap)]);
  return out;
}

/**
 * Fetch Indian equity & index quotes:
 * 1. Primary: TradingView India Scanner (single batched POST, zero Yahoo 429s)
 * 2. Fallback: Yahoo Finance (for any ticker missing from TV)
 */
export async function getIndiaQuotes(symbols: string[]): Promise<IndiaQuote[]> {
  if (symbols.length === 0) return [];
  const mode = activeIndiaProviderMode();
  const fetched = new Map<string, yahoo.Quote>();

  // 1. Primary TradingView India batch
  try {
    const tvMap = await tvIndiaBatchQuotes(symbols);
    for (const [k, v] of tvMap) fetched.set(k, v);
  } catch {
    // fall through to Yahoo
  }

  let remaining = symbols.filter((s) => !fetched.has(s.toUpperCase()));

  // 2. Fallback Yahoo Finance (only for symbols TV missed)
  if (remaining.length > 0) {
    try {
      const rows = await yahoo.quotes(remaining);
      for (const q of rows) fetched.set(q.symbol.toUpperCase(), q);
      remaining = remaining.filter((s) => !fetched.has(s.toUpperCase()));
    } catch {
      // fall through to chart meta
    }
  }

  if (remaining.length > 0) {
    const batch = remaining.slice(0, 10);
    const results = await Promise.allSettled(batch.map((s) => yahoo.quoteFromChart(s)));
    results.forEach((r, i) => {
      if (r.status === "fulfilled") fetched.set(batch[i].toUpperCase(), r.value);
    });
  }

  return symbols
    .map((s) => fetched.get(s.toUpperCase()))
    .filter((q): q is yahoo.Quote => Boolean(q))
    .map((q) => decorateIndiaQuote(q, mode));
}

/**
 * Independent Yahoo-only quote fetch used specifically by the Integrity
 * Verification Engine so cross-source auditing compares Yahoo vs TradingView.
 */
export async function getYahooIndiaSpotQuotes(symbols: string[]): Promise<Map<string, yahoo.Quote>> {
  const out = new Map<string, yahoo.Quote>();
  try {
    const rows = await yahoo.quotes(symbols);
    for (const q of rows) out.set(q.symbol.toUpperCase(), q);
  } catch {
    const results = await Promise.allSettled(symbols.map((s) => yahoo.quoteFromChart(s)));
    results.forEach((r, i) => {
      if (r.status === "fulfilled") out.set(symbols[i].toUpperCase(), r.value);
    });
  }
  return out;
}

/**
 * Fetch historical OHLCV candles for Indian symbols with multi-endpoint fallback
 * (Yahoo query1 -> Yahoo query2 -> persistent SQLite cache) so charts never break!
 */
export async function getIndiaHistory(
  symbol: string,
  range: string,
  interval: string
): Promise<yahoo.Candle[]> {
  const key = `in:${symbol.toUpperCase()}:${range}:${interval}`;
  const now = Date.now();

  // Serve fresh SQLite cache (< 10 minutes old) immediately
  const cachedRow = db
    .prepare("SELECT payload, updated_at FROM candle_cache WHERE cache_key = ?")
    .get(key) as { payload: string; updated_at: number } | undefined;

  if (cachedRow && now - cachedRow.updated_at < 10 * 60_000) {
    try {
      const parsed = JSON.parse(cachedRow.payload) as yahoo.Candle[];
      if (parsed.length > 0) return parsed;
    } catch {
      // ignore corrupt cache
    }
  }

  // Try direct fetch across Yahoo query1 and query2 endpoints
  const endpoints = [
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?range=${range}&interval=${interval}&includePrePost=false`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?range=${range}&interval=${interval}&includePrePost=false`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
      });
      if (!res.ok) continue;
      const json = await res.json();
      const result = json?.chart?.result?.[0];
      const ts: number[] = result?.timestamp ?? [];
      const q = result?.indicators?.quote?.[0] ?? {};
      const candles: yahoo.Candle[] = [];
      for (let i = 0; i < ts.length; i++) {
        const [o, h, l, c] = [q.open?.[i], q.high?.[i], q.low?.[i], q.close?.[i]];
        if (o == null || h == null || l == null || c == null) continue;
        candles.push({ time: ts[i], open: o, high: h, low: l, close: c, volume: q.volume?.[i] ?? 0 });
      }
      if (candles.length > 0) {
        db.prepare(
          "INSERT OR REPLACE INTO candle_cache (cache_key, payload, updated_at) VALUES (?, ?, ?)"
        ).run(key, JSON.stringify(candles), now);
        return candles;
      }
    } catch {
      // try next endpoint
    }
  }

  // Stale SQLite cache fallback if upstream is temporarily rate-limited
  if (cachedRow) {
    try {
      const parsed = JSON.parse(cachedRow.payload) as yahoo.Candle[];
      if (parsed.length > 0) return parsed;
    } catch {
      // ignore
    }
  }

  throw new Error(`No historical candle data available for ${symbol}`);
}

export async function getIndiaMacro(resolveQuotes: (syms: string[]) => Promise<yahoo.Quote[]>) {
  const [quotes, vixList, gsec10y, rbiRate, indiaCpi] = await Promise.all([
    resolveQuotes(Object.keys(INDIA_INDEX_PROXIES)),
    resolveQuotes(["^INDIAVIX"]).catch(() => []),
    cached("fred:INDIRLTLT01STM", 3_600_000, () => fred.latest("INDIRLTLT01STM")).catch(() => null),
    cached("fred:INTDSRINM193N", 3_600_000, () => fred.latest("INTDSRINM193N")).catch(() => null),
    cached("fred:INDCPIALLMINMEI", 3_600_000, () => fred.series("INDCPIALLMINMEI", 13)).catch(() => []),
  ]);

  let inflation: number | null = null;
  if (indiaCpi.length >= 13) {
    const latest = indiaCpi[indiaCpi.length - 1].value;
    const prevYear = indiaCpi[indiaCpi.length - 13].value;
    if (prevYear > 0) inflation = Number((((latest - prevYear) / prevYear) * 100).toFixed(2));
  }

  const yields: Array<{ tenor: string; value: number | null }> = [];
  if (rbiRate?.value !== null && rbiRate?.value !== undefined) {
    yields.push({ tenor: "Policy", value: Number(rbiRate.value.toFixed(2)) });
  }
  if (gsec10y?.value !== null && gsec10y?.value !== undefined) {
    yields.push({ tenor: "10Y G-Sec", value: Number(gsec10y.value.toFixed(2)) });
  }

  const indexes = quotes.map((q) => ({
    symbol: q.symbol,
    label: INDIA_INDEX_PROXIES[q.symbol] ?? q.symbol,
    price: q.price,
    changePercent: q.changePercent,
    currency: q.currency ?? "INR",
  }));

  const vix = vixList[0]?.price ?? null;

  return {
    region: "in" as const,
    yields,
    vix,
    vixSymbol: "^INDIAVIX",
    vixLabel: "INDIA VIX",
    indexes,
    policyRate: rbiRate?.value ?? null,
    policyRateLabel: "RBI Rate",
    inflation,
    inflationLabel: "India CPI",
    source: "NSE/TradingView + FRED/RBI",
  };
}

export async function getIndiaOptionChain(symbol: string) {
  const normalized = symbol.toUpperCase();
  try {
    const y = await yahoo.options(normalized);
    const totalPutOI = y.puts.reduce((acc: number, p: any) => acc + (p.openInterest ?? 0), 0);
    const totalCallOI = y.calls.reduce((acc: number, c: any) => acc + (c.openInterest ?? 0), 0);
    const pcr = totalCallOI > 0 ? Number((totalPutOI / totalCallOI).toFixed(2)) : null;

    return {
      symbol: normalized,
      underlyingPrice: y.underlyingPrice,
      expirationDates: y.expirationDates.map((d: number) => new Date(d * 1000).toISOString().slice(0, 10)),
      selectedDate: y.selectedDate ? new Date(y.selectedDate * 1000).toISOString().slice(0, 10) : null,
      pcr,
      currency: "INR",
      source: "yahoo-nse-fo",
      calls: y.calls,
      puts: y.puts,
    };
  } catch {
    throw new Error(
      `Live NSE F&O option chain for ${normalized} requires an authorized Indian F&O feed (configure INDIA_DATA_PROVIDER=truedata or broker-oauth).`
    );
  }
}
