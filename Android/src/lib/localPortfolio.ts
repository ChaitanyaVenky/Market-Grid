import AsyncStorage from "@react-native-async-storage/async-storage";
import { isIndianSymbol, normalizeSymbol } from "../shared";

function detectCurrency(symbol: string): string {
  const s = symbol.toUpperCase();
  if (isIndianSymbol(s)) return "INR";
  if (s.endsWith(".L")) return "GBP";
  if (s.endsWith(".SW")) return "CHF";
  if (/\.(DE|PA|AS|MI|MC|BR|LS|HE)$/.test(s)) return "EUR";
  return "USD";
}

export type LocalPortfolio = {
  id: number;
  name: string;
  created_at: string;
};

export type LocalTx = {
  id: number;
  portfolio_id: number;
  symbol: string;
  side: "BUY" | "SELL";
  quantity: number;
  price: number;
  currency: string;
  executed_at: string;
};

export type LocalPosition = {
  symbol: string;
  quantity: number;
  avgCost: number;
  realizedPnl: number;
  currency: string;
};

type PortfolioStoreData = {
  nextPortfolioId: number;
  nextTxId: number;
  portfolios: LocalPortfolio[];
  transactions: LocalTx[];
};

const STORAGE_KEY = "market-grid-local-portfolio-v1";

function defaultData(): PortfolioStoreData {
  return {
    nextPortfolioId: 2,
    nextTxId: 1,
    portfolios: [
      {
        id: 1,
        name: "India Equity",
        created_at: new Date().toISOString(),
      },
    ],
    transactions: [],
  };
}

let memoryCache: PortfolioStoreData | null = null;

async function loadStore(): Promise<PortfolioStoreData> {
  if (memoryCache) return memoryCache;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PortfolioStoreData;
      if (Array.isArray(parsed.portfolios) && parsed.portfolios.length > 0) {
        memoryCache = parsed;
        return parsed;
      }
    }
  } catch {
    // fall back to fresh store
  }
  memoryCache = defaultData();
  await saveStore(memoryCache);
  return memoryCache;
}

async function saveStore(data: PortfolioStoreData): Promise<void> {
  memoryCache = data;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function computePositions(txs: LocalTx[]): LocalPosition[] {
  const ordered = [...txs].sort((a, b) => a.executed_at.localeCompare(b.executed_at) || a.id - b.id);
  const map = new Map<string, { qty: number; cost: number; realized: number; currency: string }>();

  for (const t of ordered) {
    const sym = t.symbol.toUpperCase();
    const cur = map.get(sym) ?? { qty: 0, cost: 0, realized: 0, currency: t.currency || detectCurrency(sym) };
    if (t.side === "BUY") {
      cur.cost += t.quantity * t.price;
      cur.qty += t.quantity;
    } else {
      const avg = cur.qty > 0 ? cur.cost / cur.qty : 0;
      const sold = Math.min(t.quantity, cur.qty);
      cur.realized += (t.price - avg) * sold;
      cur.qty -= sold;
      cur.cost = cur.qty * avg;
    }
    map.set(sym, cur);
  }

  const positions: LocalPosition[] = [];
  for (const [symbol, p] of map) {
    if (p.qty > 1e-8) {
      positions.push({
        symbol,
        quantity: Number(p.qty.toFixed(6)),
        avgCost: Number((p.cost / p.qty).toFixed(4)),
        realizedPnl: Number(p.realized.toFixed(2)),
        currency: p.currency,
      });
    }
  }
  return positions;
}

export async function handleLocalPortfolioRequest(
  method: "GET" | "POST" | "PUT" | "DELETE",
  pathname: string,
  body?: unknown
): Promise<unknown> {
  const store = await loadStore();

  // GET /api/portfolios
  if (method === "GET" && pathname === "/api/portfolios") {
    return store.portfolios;
  }

  // POST /api/portfolios
  if (method === "POST" && pathname === "/api/portfolios") {
    const payload = (body ?? {}) as { name?: string };
    const name = (payload.name ?? "").trim();
    if (!name) throw new Error("Portfolio name required");
    const pf: LocalPortfolio = {
      id: store.nextPortfolioId++,
      name,
      created_at: new Date().toISOString(),
    };
    store.portfolios.push(pf);
    await saveStore(store);
    return pf;
  }

  // /api/portfolios/:id/positions
  const posMatch = pathname.match(/^\/api\/portfolios\/(\d+)\/positions$/);
  if (method === "GET" && posMatch) {
    const pid = Number(posMatch[1]);
    const txs = store.transactions.filter((t) => t.portfolio_id === pid);
    return computePositions(txs);
  }

  // DELETE /api/portfolios/:id/positions/:symbol
  const delPosMatch = pathname.match(/^\/api\/portfolios\/(\d+)\/positions\/(.+)$/);
  if (method === "DELETE" && delPosMatch) {
    const pid = Number(delPosMatch[1]);
    const sym = decodeURIComponent(delPosMatch[2]).toUpperCase();
    store.transactions = store.transactions.filter(
      (t) => !(t.portfolio_id === pid && t.symbol.toUpperCase() === sym)
    );
    await saveStore(store);
    return { ok: true };
  }

  // /api/portfolios/:id/transactions
  const txMatch = pathname.match(/^\/api\/portfolios\/(\d+)\/transactions$/);
  if (txMatch) {
    const pid = Number(txMatch[1]);
    if (method === "GET") {
      return store.transactions
        .filter((t) => t.portfolio_id === pid)
        .sort((a, b) => b.executed_at.localeCompare(a.executed_at) || b.id - a.id);
    }
    if (method === "POST") {
      const payload = (body ?? {}) as {
        symbol?: string;
        side?: "BUY" | "SELL";
        quantity?: number;
        price?: number;
        currency?: string;
        executed_at?: string;
      };
      const sym = normalizeSymbol(payload.symbol ?? "");
      const quantity = Number(payload.quantity);
      const price = Number(payload.price);
      if (!sym) throw new Error("Valid ticker symbol is required");
      if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be greater than 0");
      if (!Number.isFinite(price) || price < 0) throw new Error("Price must be 0 or greater");

      const tx: LocalTx = {
        id: store.nextTxId++,
        portfolio_id: pid,
        symbol: sym,
        side: payload.side === "SELL" ? "SELL" : "BUY",
        quantity,
        price,
        currency: payload.currency || detectCurrency(sym),
        executed_at: payload.executed_at || new Date().toISOString(),
      };
      store.transactions.push(tx);
      await saveStore(store);
      return tx;
    }
  }

  // /api/portfolios/:id/transactions/:txId
  const txItemMatch = pathname.match(/^\/api\/portfolios\/(\d+)\/transactions\/(\d+)$/);
  if (txItemMatch) {
    const pid = Number(txItemMatch[1]);
    const txId = Number(txItemMatch[2]);
    const idx = store.transactions.findIndex((t) => t.portfolio_id === pid && t.id === txId);
    if (idx === -1) throw new Error("Transaction not found");

    if (method === "PUT") {
      const payload = (body ?? {}) as {
        symbol?: string;
        side?: "BUY" | "SELL";
        quantity?: number;
        price?: number;
        currency?: string;
        executed_at?: string;
      };
      const existing = store.transactions[idx];
      const sym = payload.symbol ? normalizeSymbol(payload.symbol) : existing.symbol;
      const quantity = payload.quantity !== undefined ? Number(payload.quantity) : existing.quantity;
      const price = payload.price !== undefined ? Number(payload.price) : existing.price;
      if (!sym) throw new Error("Valid ticker symbol is required");
      if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be greater than 0");
      if (!Number.isFinite(price) || price < 0) throw new Error("Price must be 0 or greater");

      const updated: LocalTx = {
        ...existing,
        symbol: sym,
        side: payload.side === "SELL" ? "SELL" : payload.side === "BUY" ? "BUY" : existing.side,
        quantity,
        price,
        currency: payload.currency || detectCurrency(sym),
        executed_at: payload.executed_at || existing.executed_at,
      };
      store.transactions[idx] = updated;
      await saveStore(store);
      return updated;
    }

    if (method === "DELETE") {
      store.transactions.splice(idx, 1);
      await saveStore(store);
      return { ok: true };
    }
  }

  throw new Error(`Unsupported portfolio endpoint: ${method} ${pathname}`);
}
