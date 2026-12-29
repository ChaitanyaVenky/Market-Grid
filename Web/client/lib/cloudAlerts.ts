"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase";
import type { AlertRuleType } from "./notifications";

export type PriceAlert = {
  id: string;
  symbol: string;
  condition: "ABOVE" | "BELOW";
  targetPrice: number;
  currency: string;
  note?: string;
  active: boolean;
  triggeredAt?: number | null;
  createdAt?: number;
  // Decoded smart-intercept metadata (stored compactly inside `note` for 100% Firestore rules compatibility)
  ruleType?: AlertRuleType;
  param1?: number;
  param2?: number;
  interval?: string;
  repeat?: "once" | "bar";
};

const GUEST_ALERTS_KEY = "marketgrid_guest_alerts_v1";
const RULE_PREFIX_RE = /^\[R:([A-Z_]+):([0-9.]*):([0-9.]*):([a-zA-Z0-9]*):(once|bar)\]\s*/;

export function encodeAlertNote(meta: {
  ruleType?: AlertRuleType;
  param1?: number;
  param2?: number;
  interval?: string;
  repeat?: "once" | "bar";
  userNote?: string;
}): string {
  const cleanUser = (meta.userNote ?? "").trim();
  const rt = meta.ruleType ?? "ABOVE";
  if ((rt === "ABOVE" || rt === "BELOW") && (!meta.repeat || meta.repeat === "once") && !meta.param1) {
    return cleanUser.slice(0, 155);
  }
  const header = `[R:${rt}:${meta.param1 ?? ""}:${meta.param2 ?? ""}:${meta.interval ?? "5m"}:${meta.repeat ?? "once"}] `;
  return (header + cleanUser).slice(0, 158);
}

export function hydrateAlertMeta(raw: PriceAlert): PriceAlert {
  const noteStr = raw.note ?? "";
  const m = noteStr.match(RULE_PREFIX_RE);
  if (!m) {
    return {
      ...raw,
      ruleType: raw.ruleType ?? raw.condition,
      interval: raw.interval ?? "5m",
      repeat: raw.repeat ?? "once",
    };
  }
  return {
    ...raw,
    note: noteStr.slice(m[0].length),
    ruleType: (m[1] as AlertRuleType) || raw.condition,
    param1: m[2] ? Number(m[2]) : undefined,
    param2: m[3] ? Number(m[3]) : undefined,
    interval: m[4] || "5m",
    repeat: (m[5] as "once" | "bar") || "once",
  };
}

export function formatAlertSummary(a: PriceAlert, fmtFn: (n: number | null | undefined, d?: number, c?: string) => string): string {
  const rt = a.ruleType ?? a.condition;
  const tf = a.interval ? ` (${a.interval})` : "";
  switch (rt) {
    case "ABOVE": return `Crosses Above ${fmtFn(a.targetPrice, 2, a.currency)}`;
    case "BELOW": return `Crosses Below ${fmtFn(a.targetPrice, 2, a.currency)}`;
    case "CROSS_PRICE": return `Touches / Crosses ${fmtFn(a.targetPrice, 2, a.currency)}`;
    case "EMA_CROSS": return `Price × EMA ${a.param1 ?? 20} Intercept${tf}`;
    case "EMA_CROSS_ABOVE": return `Price Crosses Above EMA ${a.param1 ?? 20}${tf}`;
    case "EMA_CROSS_BELOW": return `Price Crosses Below EMA ${a.param1 ?? 20}${tf}`;
    case "EMA_PAIR_CROSS": return `EMA ${a.param1 ?? 9} × EMA ${a.param2 ?? 21} Crossover${tf}`;
    case "VWAP_CROSS": return `Price × VWAP Intercept${tf}`;
    case "SUPERTREND_CROSS": return `SuperTrend Touch / Flip${tf}`;
    case "BOLL_TOUCH": return `Bollinger Band Touch${tf}`;
    case "SR_TOUCH": return `Auto Support / Resistance Touch${tf}`;
    case "PDH_PDL_CROSS": return `PDH / PDL (2-Line) Break${tf}`;
    case "RSI_OVERBOUGHT": return `RSI(14) ≥ ${a.targetPrice < 100 ? a.targetPrice : 70}${tf}`;
    case "RSI_OVERSOLD": return `RSI(14) ≤ ${a.targetPrice < 100 ? a.targetPrice : 30}${tf}`;
    default: return `${a.condition} ${fmtFn(a.targetPrice, 2, a.currency)}`;
  }
}

export async function listUserAlerts(uid: string): Promise<PriceAlert[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const q = query(collection(db, "users", uid, "alerts"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return hydrateAlertMeta({
      id: d.id,
      symbol: String(data.symbol ?? ""),
      condition: data.condition === "BELOW" ? "BELOW" : "ABOVE",
      targetPrice: Number(data.targetPrice ?? 0),
      currency: String(data.currency ?? "INR"),
      note: typeof data.note === "string" ? data.note : "",
      active: Boolean(data.active ?? true),
      triggeredAt: typeof data.triggeredAt === "number" ? data.triggeredAt : null,
      createdAt: typeof data.createdAt === "number" ? data.createdAt : Date.now(),
    });
  });
}

export async function addUserAlert(uid: string, alert: Omit<PriceAlert, "id">): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore not configured");
  const encodedNote = encodeAlertNote({
    ruleType: alert.ruleType ?? alert.condition,
    param1: alert.param1,
    param2: alert.param2,
    interval: alert.interval,
    repeat: alert.repeat,
    userNote: alert.note,
  });
  const safeTarget = Number.isFinite(alert.targetPrice) && alert.targetPrice > 0 ? alert.targetPrice : 1;
  const ref = await addDoc(collection(db, "users", uid, "alerts"), {
    symbol: alert.symbol,
    condition: alert.condition === "BELOW" ? "BELOW" : "ABOVE",
    targetPrice: safeTarget,
    currency: alert.currency,
    note: encodedNote,
    active: alert.active,
    triggeredAt: alert.triggeredAt ?? null,
    createdAt: alert.createdAt ?? Date.now(),
  });
  return ref.id;
}

export async function triggerUserAlert(uid: string, alertId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await updateDoc(doc(db, "users", uid, "alerts", alertId), {
    active: false,
    triggeredAt: Date.now(),
  });
}

export async function deleteUserAlert(uid: string, alertId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await deleteDoc(doc(db, "users", uid, "alerts", alertId));
}

export function listGuestAlerts(): PriceAlert[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((x) => hydrateAlertMeta(x)) : [];
  } catch {
    return [];
  }
}

export function saveGuestAlerts(alerts: PriceAlert[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_ALERTS_KEY, JSON.stringify(alerts));
    window.dispatchEvent(new CustomEvent("mg-alerts-updated"));
  } catch {
    // ignore
  }
}

export function clearGuestAlerts() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(GUEST_ALERTS_KEY);
}
