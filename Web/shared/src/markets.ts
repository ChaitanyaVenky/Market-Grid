import type { EnabledMarkets, MarketRegion } from "./types.js";

export const DEFAULT_ENABLED_MARKETS: EnabledMarkets = {
  in: true,
  us: false,
  eu: false,
  crypto: false,
};

export const DEFAULT_INDIA_SYMBOL = "RELIANCE.NS";

export const DEFAULT_INDIA_WATCHLIST = [
  "RELIANCE.NS",
  "TCS.NS",
  "HDFCBANK.NS",
  "INFY.NS",
  "ICICIBANK.NS",
  "SBIN.NS",
  "BHARTIARTL.NS",
  "ITC.NS",
];

export const POPULAR_INDIA_STOCKS: Array<{ symbol: string; name: string; sector: string }> = [
  { symbol: "RELIANCE.NS", name: "Reliance Ind.", sector: "Energy" },
  { symbol: "TCS.NS", name: "TCS", sector: "IT" },
  { symbol: "HDFCBANK.NS", name: "HDFC Bank", sector: "Banking" },
  { symbol: "INFY.NS", name: "Infosys", sector: "IT" },
  { symbol: "ICICIBANK.NS", name: "ICICI Bank", sector: "Banking" },
  { symbol: "SBIN.NS", name: "SBI", sector: "PSU Bank" },
  { symbol: "BHARTIARTL.NS", name: "Bharti Airtel", sector: "Telecom" },
  { symbol: "ITC.NS", name: "ITC Ltd", sector: "FMCG" },
  { symbol: "TATAMOTORS.NS", name: "Tata Motors", sector: "Auto" },
  { symbol: "LT.NS", name: "L&T", sector: "Infra" },
  { symbol: "BAJFINANCE.NS", name: "Bajaj Finance", sector: "NBFC" },
  { symbol: "SUNPHARMA.NS", name: "Sun Pharma", sector: "Pharma" },
];

export const POPULAR_US_STOCKS: Array<{ symbol: string; name: string }> = [
  { symbol: "NVDA", name: "NVIDIA" },
  { symbol: "AAPL", name: "Apple" },
  { symbol: "MSFT", name: "Microsoft" },
  { symbol: "GOOGL", name: "Alphabet" },
  { symbol: "AMZN", name: "Amazon" },
  { symbol: "TSLA", name: "Tesla" },
  { symbol: "META", name: "Meta" },
  { symbol: "SPY", name: "S&P 500 ETF" },
];

export const POPULAR_CRYPTO_COINS: Array<{ symbol: string; name: string; tag: string }> = [
  { symbol: "BTC", name: "Bitcoin", tag: "Store of Value" },
  { symbol: "ETH", name: "Ethereum", tag: "Smart Contracts" },
  { symbol: "SOL", name: "Solana", tag: "Layer 1" },
  { symbol: "BNB", name: "BNB", tag: "Exchange" },
  { symbol: "XRP", name: "XRP", tag: "Payments" },
  { symbol: "DOGE", name: "Dogecoin", tag: "Meme" },
  { symbol: "ADA", name: "Cardano", tag: "Layer 1" },
  { symbol: "AVAX", name: "Avalanche", tag: "Layer 1" },
  { symbol: "LINK", name: "Chainlink", tag: "Oracle" },
  { symbol: "SUI", name: "Sui", tag: "Layer 1" },
  { symbol: "TON", name: "Toncoin", tag: "Ecosystem" },
  { symbol: "DOT", name: "Polkadot", tag: "Interop" },
  { symbol: "LTC", name: "Litecoin", tag: "Payments" },
  { symbol: "PEPE", name: "Pepe", tag: "Meme" },
  { symbol: "SHIB", name: "Shiba Inu", tag: "Meme" },
];

export const DEFAULT_CRYPTO_COINS = ["BTC", "ETH", "SOL"];

export const INDIAN_INDEX_SYMBOLS = new Set([
  "^NSEI",
  "^BSESN",
  "^NSEBANK",
  "^CNXIT",
  "^NSEMDCP50",
  "^INDIAVIX",
  "USDINR=X",
]);

export const KNOWN_CRYPTO_SYMBOLS = new Set([
  "BTC", "ETH", "SOL", "BNB", "XRP", "ADA", "DOGE", "AVAX", "DOT", "LINK",
  "MATIC", "POL", "SHIB", "LTC", "BCH", "UNI", "ATOM", "NEAR", "APT", "ARB",
  "OP", "SUI", "TON", "TRX", "XLM", "HBAR", "ICP", "FIL", "VET", "PEPE",
]);

const EU_SUFFIXES = [".L", ".DE", ".PA", ".AS", ".BR", ".LS", ".MI", ".MC", ".SW", ".ST", ".CO", ".HE", ".OL"];

export function isIndianSymbol(symbol: string): boolean {
  const s = symbol.trim().toUpperCase();
  return s.endsWith(".NS") || s.endsWith(".BO") || INDIAN_INDEX_SYMBOLS.has(s);
}

export function isCryptoSymbol(symbol: string): boolean {
  const s = symbol.trim().toUpperCase();
  return KNOWN_CRYPTO_SYMBOLS.has(s) || s.endsWith("-USD") || s.endsWith("USDT");
}

export function isEuropeanSymbol(symbol: string): boolean {
  const s = symbol.trim().toUpperCase();
  return EU_SUFFIXES.some((suf) => s.endsWith(suf));
}

export function detectMarket(symbol: string, exchange?: string): "in" | "us" | "eu" | "crypto" {
  const ex = (exchange ?? "").toUpperCase();
  if (isIndianSymbol(symbol) || ex === "NSE" || ex === "BSE" || ex.includes("INDIA")) return "in";
  if (isCryptoSymbol(symbol) || ex.includes("CRYPTO") || ex.includes("BINANCE")) return "crypto";
  if (isEuropeanSymbol(symbol) || ["LSE", "XETR", "EURONEXT", "SIX", "MIL", "BME", "OMXSTO"].includes(ex)) return "eu";
  return "us";
}

export function getActiveRegions(enabled: EnabledMarkets): MarketRegion[] {
  const regions: MarketRegion[] = [];
  if (enabled.in) regions.push("in");
  if (enabled.us) regions.push("us");
  if (enabled.eu) regions.push("eu");
  return regions.length > 0 ? regions : ["in"];
}

export function formatDisplaySymbol(symbol: string): string {
  const s = symbol.trim().toUpperCase();
  if (s === "^NSEI") return "NIFTY 50";
  if (s === "^BSESN") return "SENSEX";
  if (s === "^NSEBANK") return "BANKNIFTY";
  if (s === "^INDIAVIX") return "INDIA VIX";
  if (s === "^CNXIT") return "NIFTY IT";
  if (s === "USDINR=X") return "USD/INR";
  if (s.endsWith(".NS")) return s.slice(0, -3);
  if (s.endsWith(".BO")) return s.slice(0, -3);
  return s;
}

export function defaultCurrencyForSymbol(symbol: string): string {
  if (isIndianSymbol(symbol)) return "INR";
  if (isEuropeanSymbol(symbol)) return "EUR";
  return "USD";
}
