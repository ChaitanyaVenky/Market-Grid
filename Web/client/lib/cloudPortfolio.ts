"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  writeBatch,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase";

export type CloudTx = {
  id: string;
  symbol: string;
  side: "BUY" | "SELL";
  quantity: number;
  price: number;
  currency: string;
  executed_at: string;
  createdAt?: number;
};

export type ComputedPosition = {
  symbol: string;
  quantity: number;
  avgCost: number;
  realizedPnl: number;
  currency: string;
};

const GUEST_STORAGE_KEY = "marketgrid_guest_txs_v1";

/** Computes weighted-average cost positions and realized P&L from chronological transactions. */
export function computePositions(txs: CloudTx[]): ComputedPosition[] {
  const chronological = [...txs].sort((a, b) => a.executed_at.localeCompare(b.executed_at));
  const map = new Map<
    string,
    { quantity: number; avgCost: number; realizedPnl: number; currency: string }
  >();

  for (const tx of chronological) {
    const prev = map.get(tx.symbol) ?? {
      quantity: 0,
      avgCost: 0,
      realizedPnl: 0,
      currency: tx.currency || "INR",
    };

    if (tx.side === "BUY") {
      const totalCost = prev.quantity * prev.avgCost + tx.quantity * tx.price;
      const newQty = prev.quantity + tx.quantity;
      prev.avgCost = newQty > 0 ? totalCost / newQty : 0;
      prev.quantity = newQty;
    } else {
      const soldQty = Math.min(tx.quantity, prev.quantity);
      prev.realizedPnl += (tx.price - prev.avgCost) * soldQty;
      prev.quantity = Math.max(0, prev.quantity - tx.quantity);
      if (prev.quantity === 0) prev.avgCost = 0;
    }
    prev.currency = tx.currency || prev.currency;
    map.set(tx.symbol, prev);
  }

  return Array.from(map.entries())
    .filter(([, p]) => p.quantity > 0 || Math.abs(p.realizedPnl) > 0.001)
    .map(([symbol, p]) => ({ symbol, ...p }));
}

// --- Firestore Per-User Storage ---

export async function listUserTransactions(uid: string): Promise<CloudTx[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const ref = collection(db, "users", uid, "transactions");
  const snap = await getDocs(query(ref, orderBy("executed_at", "desc")));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      symbol: String(data.symbol ?? ""),
      side: data.side === "SELL" ? "SELL" : "BUY",
      quantity: Number(data.quantity ?? 0),
      price: Number(data.price ?? 0),
      currency: String(data.currency ?? "INR"),
      executed_at: String(data.executed_at ?? new Date().toISOString()),
      createdAt: typeof data.createdAt === "number" ? data.createdAt : undefined,
    };
  });
}

export async function addUserTransaction(
  uid: string,
  tx: Omit<CloudTx, "id">
): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore not initialized");
  const ref = collection(db, "users", uid, "transactions");
  const created = await addDoc(ref, {
    symbol: tx.symbol,
    side: tx.side,
    quantity: tx.quantity,
    price: tx.price,
    currency: tx.currency,
    executed_at: tx.executed_at,
    createdAt: Date.now(),
  });
  return created.id;
}

export async function deleteUserTransaction(uid: string, txId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await deleteDoc(doc(db, "users", uid, "transactions", txId));
}

export async function deleteUserPosition(uid: string, symbol: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  const txs = await listUserTransactions(uid);
  const matching = txs.filter((t) => t.symbol === symbol);
  if (matching.length === 0) return;
  const batch = writeBatch(db);
  for (const t of matching) {
    batch.delete(doc(db, "users", uid, "transactions", t.id));
  }
  await batch.commit();
}

// --- Guest Browser LocalStorage Fallback (for cloud visitors before sign-in) ---

export function listGuestTransactions(): CloudTx[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestTransactions(txs: CloudTx[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(txs));
}

export function clearGuestTransactions(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(GUEST_STORAGE_KEY);
}
