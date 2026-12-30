// TradingView's public scanner/search endpoints — used by tradingview.com's
// own screener widget and symbol search box. No API key. Requires a
// believable Referer/Origin or the edge returns 403.

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const HEADERS = {
  "User-Agent": UA,
  "Content-Type": "application/json",
  Referer: "https://www.tradingview.com/",
  Origin: "https://www.tradingview.com",
};

/** Map an exchange label to TradingView's exchange prefix. */
export function toTVExchange(exchange: string | null, symbol?: string): string {
  const sym = (symbol ?? "").toUpperCase();
  if (sym.endsWith(".NS")) return "NSE";
  if (sym.endsWith(".BO")) return "BSE";
  const e = (exchange ?? "").toUpperCase();
  if (e === "NSE" || e.includes("NSI") || e.includes("NATIONAL STOCK EXCHANGE OF INDIA")) return "NSE";
  if (e === "BSE" || e.includes("BOMBAY")) return "BSE";
  if (e.includes("NASDAQ")) return "NASDAQ";
  if (e === "NYSE") return "NYSE";
  if (e.includes("AMERICAN") || e === "PSE" || e.includes("ARCA") || e.includes("AMEX")) return "AMEX";
  return "NASDAQ";
}

export type Fundamentals = {
  open: number | null;
  pe: number | null;
  eps: number | null;
  dividendYield: number | null;
  beta: number | null;
  sharesOutstanding: number | null;
  marketCap?: number | null;
  price?: number | null;
};

const COLUMNS = [
  "open",
  "price_earnings_ttm",
  "earnings_per_share_basic_ttm",
  "dividends_yield_current",
  "beta_1_year",
  "total_shares_outstanding",
  "market_cap_basic",
  "close",
];

async function scanRegionFundamentals(
  region: "america" | "india",
  entries: Array<{ symbol: string; exchange: string | null }>
): Promise<Map<string, Fundamentals>> {
  const out = new Map<string, Fundamentals>();
  if (entries.length === 0) return out;

  const tickerToOriginal = new Map<string, string>();
  const tickers: string[] = [];
  for (const e of entries) {
    const tvEx = toTVExchange(e.exchange, e.symbol);
    const bare = e.symbol.replace(/\.(NS|BO)$/i, "");
    const tvTicker = `${tvEx}:${bare}`;
    tickers.push(tvTicker);
    tickerToOriginal.set(tvTicker, e.symbol);
  }

  const res = await fetch(`https://scanner.tradingview.com/${region}/scan`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({ symbols: { tickers }, columns: COLUMNS }),
  });
  if (!res.ok) throw new Error(`tradingview scan ${region} ${res.status}`);
  const json = await res.json();
  const rows: Array<{ s: string; d: (number | null)[] }> = json?.data ?? [];

  for (const row of rows) {
    const key = tickerToOriginal.get(row.s) ?? row.s.split(":")[1];
    const [open, pe, eps, divYield, beta, shares, marketCap, close] = row.d;
    out.set(key, {
      open: open ?? null,
      pe: pe ?? null,
      eps: eps ?? null,
      dividendYield: divYield !== null && divYield !== undefined ? divYield / 100 : null,
      beta: beta ?? null,
      sharesOutstanding: shares ?? null,
      marketCap: marketCap ?? null,
      price: close ?? null,
    });
  }
  return out;
}

/**
 * Batch-fetch fundamentals for US and Indian {symbol, exchange} pairs,
 * automatically splitting NSE/BSE tickers to TradingView's /india/scan endpoint.
 */
export async function scanFundamentals(
  entries: Array<{ symbol: string; exchange: string | null }>
): Promise<Map<string, Fundamentals>> {
  const out = new Map<string, Fundamentals>();
  if (entries.length === 0) return out;

  const indiaEntries = entries.filter(
    (e) =>
      e.symbol.endsWith(".NS") ||
      e.symbol.endsWith(".BO") ||
      ["NSE", "BSE", "NSI"].includes((e.exchange ?? "").toUpperCase())
  );
  const usEntries = entries.filter((e) => !indiaEntries.includes(e));

  const results = await Promise.allSettled([
    indiaEntries.length > 0 ? scanRegionFundamentals("india", indiaEntries) : Promise.resolve(new Map()),
    usEntries.length > 0 ? scanRegionFundamentals("america", usEntries) : Promise.resolve(new Map()),
  ]);

  for (const r of results) {
    if (r.status === "fulfilled") {
      for (const [k, v] of r.value) out.set(k, v);
    }
  }
  return out;
}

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

/** Live top-N-by-market-cap snapshot across NSE (India), one request. */
export async function indiaMarketScan(limit = 1500): Promise<MarketRow[]> {
  const res = await fetch("https://scanner.tradingview.com/india/scan", {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({
      columns: ["description", "close", "change", "market_cap_basic", "sector", "volume", "exchange"],
      filter: [
        { left: "type", operation: "equal", right: "stock" },
        { left: "typespecs", operation: "has", right: ["common"] },
        { left: "exchange", operation: "equal", right: "NSE" },
      ],
      sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
      range: [0, limit],
    }),
  });
  if (!res.ok) throw new Error(`tradingview scan india ${res.status}`);
  const json = await res.json();
  const rows: Array<{ s: string; d: any[] }> = json?.data ?? [];
  return rows
    .map((r) => {
      const [name, close, change, marketCap, sector, volume, exchange] = r.d;
      const bare = r.s.split(":")[1] ?? "";
      return {
        symbol: bare ? `${bare}.NS` : "",
        name: name ?? bare,
        price: close ?? null,
        changePercent: change ?? null,
        marketCap: marketCap ?? null,
        sector: sector || "Other",
        volume: volume ?? null,
        exchange: exchange ?? "NSE",
        country: "India",
        currency: "INR",
      };
    })
    .filter((r) => Boolean(r.symbol));
}

/** Live top-N-by-market-cap snapshot across every US exchange, one request. */
export async function marketScan(limit = 1500): Promise<MarketRow[]> {
  const res = await fetch("https://scanner.tradingview.com/america/scan", {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({
      columns: ["description", "close", "change", "market_cap_basic", "sector", "volume", "exchange"],
      filter: [
        { left: "type", operation: "equal", right: "stock" },
        { left: "typespecs", operation: "has", right: ["common"] },
      ],
      sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
      range: [0, limit],
    }),
  });
  if (!res.ok) throw new Error(`tradingview scan ${res.status}`);
  const json = await res.json();
  const rows: Array<{ s: string; d: any[] }> = json?.data ?? [];
  return rows
    .map((r) => {
      const [name, close, change, marketCap, sector, volume, exchange] = r.d;
      return {
        symbol: r.s.split(":")[1],
        name: name ?? r.s.split(":")[1],
        price: close ?? null,
        changePercent: change ?? null,
        marketCap: marketCap ?? null,
        sector: sector || "Other",
        volume: volume ?? null,
        exchange: exchange ?? "",
        currency: "USD",
      };
    })
    .filter((r) => r.symbol && r.exchange !== "OTC");
}

const EUROPE_MARKETS: Array<{ region: string; exchange: string; country: string }> = [
  { region: "uk", exchange: "LSE", country: "United Kingdom" },
  { region: "germany", exchange: "XETR", country: "Germany" },
  { region: "france", exchange: "EURONEXT", country: "France" },
  { region: "netherlands", exchange: "EURONEXT", country: "Netherlands" },
  { region: "switzerland", exchange: "SIX", country: "Switzerland" },
  { region: "italy", exchange: "MIL", country: "Italy" },
  { region: "spain", exchange: "BME", country: "Spain" },
  { region: "sweden", exchange: "OMXSTO", country: "Sweden" },
  { region: "belgium", exchange: "EURONEXT", country: "Belgium" },
];

async function scanOneEuropeMarket(
  m: { region: string; exchange: string; country: string },
  perMarketLimit: number
): Promise<MarketRow[]> {
  const res = await fetch(`https://scanner.tradingview.com/${m.region}/scan`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({
      columns: ["description", "close", "change", "market_cap_basic", "sector", "volume", "fundamental_currency_code"],
      filter: [
        { left: "type", operation: "equal", right: "stock" },
        { left: "typespecs", operation: "has", right: ["common"] },
        { left: "country", operation: "equal", right: m.country },
        { left: "exchange", operation: "equal", right: m.exchange },
      ],
      sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
      range: [0, perMarketLimit],
    }),
  });
  if (!res.ok) throw new Error(`tradingview scan ${m.region} ${res.status}`);
  const json = await res.json();
  const rows: Array<{ s: string; d: any[] }> = json?.data ?? [];
  return rows
    .map((r) => {
      const [name, close, change, marketCap, sector, volume, currency] = r.d;
      return {
        symbol: r.s.split(":")[1],
        name: name ?? r.s.split(":")[1],
        price: close ?? null,
        changePercent: change ?? null,
        marketCap: marketCap ?? null,
        sector: sector || "Other",
        volume: volume ?? null,
        exchange: m.exchange,
        country: m.country,
        currency: currency || undefined,
      };
    })
    .filter((r) => r.symbol);
}

export async function europeMarketScan(limit = 1500): Promise<MarketRow[]> {
  const perMarket = 300;
  const results = await Promise.allSettled(EUROPE_MARKETS.map((m) => scanOneEuropeMarket(m, perMarket)));
  const rows = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  return rows.sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0)).slice(0, limit);
}

export type EarningsInfo = {
  symbol: string;
  nextEarningsDate: number | null;
  lastEarningsDate: number | null;
  epsForecast: number | null;
};

const EARNINGS_COLUMNS = ["earnings_release_next_date", "earnings_release_date", "earnings_per_share_forecast_next_fq"];

export async function earningsCalendar(symbols: string[]): Promise<EarningsInfo[]> {
  const indiaSyms = symbols.filter((s) => s.endsWith(".NS") || s.endsWith(".BO"));
  const usSyms = symbols.filter((s) => !s.endsWith(".NS") && !s.endsWith(".BO"));
  const bySymbol = new Map<string, EarningsInfo>();

  const queries: Array<Promise<void>> = [];

  if (indiaSyms.length > 0) {
    queries.push(
      (async () => {
        const tickerMap = new Map<string, string>();
        const tickers = indiaSyms.map((s) => {
          const ex = s.endsWith(".BO") ? "BSE" : "NSE";
          const bare = s.replace(/\.(NS|BO)$/i, "");
          const tv = `${ex}:${bare}`;
          tickerMap.set(tv, s);
          return tv;
        });
        const res = await fetch("https://scanner.tradingview.com/india/scan", {
          method: "POST",
          headers: HEADERS,
          body: JSON.stringify({ symbols: { tickers }, columns: EARNINGS_COLUMNS }),
        });
        if (!res.ok) return;
        const json = await res.json();
        const rows: Array<{ s: string; d: (number | null)[] }> = json?.data ?? [];
        for (const row of rows) {
          const orig = tickerMap.get(row.s);
          if (!orig || bySymbol.has(orig)) continue;
          const [nextEarningsDate, lastEarningsDate, epsForecast] = row.d;
          bySymbol.set(orig, { symbol: orig, nextEarningsDate, lastEarningsDate, epsForecast });
        }
      })()
    );
  }

  if (usSyms.length > 0) {
    queries.push(
      (async () => {
        const exchanges = ["NASDAQ", "NYSE", "AMEX"];
        const tickers = usSyms.flatMap((s) => exchanges.map((ex) => `${ex}:${s}`));
        const res = await fetch("https://scanner.tradingview.com/america/scan", {
          method: "POST",
          headers: HEADERS,
          body: JSON.stringify({ symbols: { tickers }, columns: EARNINGS_COLUMNS }),
        });
        if (!res.ok) return;
        const json = await res.json();
        const rows: Array<{ s: string; d: (number | null)[] }> = json?.data ?? [];
        for (const row of rows) {
          const symbol = row.s.split(":")[1];
          if (bySymbol.has(symbol)) continue;
          const [nextEarningsDate, lastEarningsDate, epsForecast] = row.d;
          bySymbol.set(symbol, { symbol, nextEarningsDate, lastEarningsDate, epsForecast });
        }
      })()
    );
  }

  await Promise.allSettled(queries);
  return symbols.map(
    (s) => bySymbol.get(s) ?? { symbol: s, nextEarningsDate: null, lastEarningsDate: null, epsForecast: null }
  );
}

export type SearchResult = {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  market?: "in" | "us" | "eu" | "crypto";
};

const EXCHANGE_SUFFIX: Array<{ match: RegExp; suffix: string; market: "in" | "eu" | "us" }> = [
  { match: /^nse$/i, suffix: ".NS", market: "in" },
  { match: /^bse$/i, suffix: ".BO", market: "in" },
  { match: /^(mil|bit)$/i, suffix: ".MI", market: "eu" },
  { match: /euronext paris|^par$/i, suffix: ".PA", market: "eu" },
  { match: /euronext amsterdam|^ams$/i, suffix: ".AS", market: "eu" },
  { match: /euronext brussels|^bru$/i, suffix: ".BR", market: "eu" },
  { match: /euronext lisbon|^lis$/i, suffix: ".LS", market: "eu" },
  { match: /^(xetr|fra|ger|gettex)$/i, suffix: ".DE", market: "eu" },
  { match: /^(lse|lsin)$/i, suffix: ".L", market: "eu" },
  { match: /^(bme|mce)$/i, suffix: ".MC", market: "eu" },
  { match: /^(six|swx|ebs)$/i, suffix: ".SW", market: "eu" },
  { match: /^omxsto$/i, suffix: ".ST", market: "eu" },
  { match: /^omxcop$/i, suffix: ".CO", market: "eu" },
  { match: /^omxhex$/i, suffix: ".HE", market: "eu" },
  { match: /^oslo$/i, suffix: ".OL", market: "eu" },
  { match: /^(tsx|tsxv)$/i, suffix: ".TO", market: "us" },
  { match: /^asx$/i, suffix: ".AX", market: "us" },
  { match: /^hkex$/i, suffix: ".HK", market: "us" },
  { match: /^tse$/i, suffix: ".T", market: "us" },
];

function classifyExchange(exchange: string): { suffix: string; market: "in" | "eu" | "us" } {
  for (const entry of EXCHANGE_SUFFIX) {
    if (entry.match.test(exchange)) return { suffix: entry.suffix, market: entry.market };
  }
  return { suffix: "", market: "us" };
}

export async function search(query: string, preferredCountry = "IN"): Promise<SearchResult[]> {
  const url = `https://symbol-search.tradingview.com/symbol_search/v3/?text=${encodeURIComponent(
    query
  )}&hl=1&lang=en&search_type=undefined&domain=production&sort_by_country=${encodeURIComponent(preferredCountry)}`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`tradingview search ${res.status}`);
  const json = await res.json();
  const rows: any[] = json?.symbols ?? [];
  const strip = (s: string) => s.replace(/<\/?em>/g, "");

  const mapped: SearchResult[] = rows
    .filter((r) => ["stock", "fund", "dr", "index", "crypto"].includes(r.type))
    .slice(0, 20)
    .map((r) => {
      const exchange = r.exchange ?? "";
      const rawSym = strip(r.symbol);
      if (r.type === "crypto") {
        const cleanCrypto = rawSym.replace(/USDT$|USD$/i, "");
        return {
          symbol: cleanCrypto || rawSym,
          name: strip(r.description ?? rawSym),
          exchange: exchange || "CRYPTO",
          type: "crypto",
          market: "crypto",
        };
      }
      const { suffix, market } = classifyExchange(exchange);
      return {
        symbol: rawSym.includes(".") ? rawSym : rawSym + suffix,
        name: strip(r.description ?? rawSym),
        exchange,
        type: r.type ?? "",
        market,
      };
    });

  // Prioritize NSE/BSE listings first when India is preferred
  if (preferredCountry === "IN") {
    mapped.sort((a, b) => {
      const score = (m?: string) => (m === "in" ? 0 : m === "us" ? 1 : m === "eu" ? 2 : 3);
      return score(a.market) - score(b.market);
    });
  }

  return mapped.slice(0, 15);
}

const US_QUOTE_COLS = [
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

/**
 * Fast zero-key batched quote fetch for US equities & ETFs via TradingView America Scanner.
 * Avoids Yahoo 429 rate-limits on cloud/Vercel datacenter IPs and returns full OHLC + fundamentals in 1 POST.
 */
export async function usBatchQuotes(symbols: string[]) {
  const clean = symbols
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z0-9.-]{1,12}$/.test(s) && !s.endsWith(".NS") && !s.endsWith(".BO"));
  if (clean.length === 0) return [];

  const tickers: string[] = [];
  for (const sym of clean) {
    const tvSym = sym.replace("-", ".");
    tickers.push(`NASDAQ:${tvSym}`, `NYSE:${tvSym}`, `AMEX:${tvSym}`);
  }

  const res = await fetch("https://scanner.tradingview.com/america/scan", {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({
      symbols: { tickers },
      columns: US_QUOTE_COLS,
    }),
  });
  if (!res.ok) throw new Error(`tradingview usBatchQuotes ${res.status}`);
  const json = await res.json();
  const rows: Array<{ s: string; d: any[] }> = json?.data ?? [];

  const bySym = new Map<string, any>();
  for (const row of rows) {
    const rawSym = (row.s.split(":")[1] ?? "").toUpperCase();
    const match = clean.find((c) => c === rawSym || c.replace("-", ".") === rawSym);
    if (!match || bySym.has(match)) continue;
    const [
      desc,
      close,
      changeAbs,
      changePct,
      open,
      high,
      low,
      vol,
      avgVol,
      mcap,
      pe,
      eps,
      divYield,
      hi52,
      lo52,
      beta,
      shares,
      exch,
    ] = row.d;
    if (typeof close !== "number" || !isFinite(close)) continue;
    const prevClose = typeof changeAbs === "number" && isFinite(changeAbs) ? close - changeAbs : null;
    bySym.set(match, {
      symbol: match,
      name: typeof desc === "string" ? desc : match,
      price: close,
      change: typeof changeAbs === "number" ? changeAbs : null,
      changePercent: typeof changePct === "number" ? changePct : null,
      open: typeof open === "number" ? open : null,
      high: typeof high === "number" ? high : null,
      low: typeof low === "number" ? low : null,
      previousClose: prevClose,
      bid: null,
      ask: null,
      volume: typeof vol === "number" ? vol : null,
      avgVolume: typeof avgVol === "number" ? avgVol : null,
      marketCap: typeof mcap === "number" ? mcap : null,
      pe: typeof pe === "number" ? pe : null,
      eps: typeof eps === "number" ? eps : null,
      dividendYield: typeof divYield === "number" ? divYield / 100 : null,
      week52High: typeof hi52 === "number" ? hi52 : null,
      week52Low: typeof lo52 === "number" ? lo52 : null,
      beta: typeof beta === "number" ? beta : null,
      sharesOutstanding: typeof shares === "number" ? shares : null,
      currency: "USD",
      exchange: typeof exch === "string" ? exch : row.s.split(":")[0] ?? "NASDAQ",
      marketState: null,
      time: Math.floor(Date.now() / 1000),
      source: "tradingview",
    });
  }
  return [...bySym.values()];
}
