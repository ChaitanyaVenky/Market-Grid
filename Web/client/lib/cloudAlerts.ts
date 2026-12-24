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
};

const GUEST_ALERTS_KEY = "marketgrid_guest_alerts_v1";

export async function listUserAlerts(uid: string): Promise<PriceAlert[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const ref = collection(db, "users", uid, "alerts");
  const snap = await getDocs(query(ref, orderBy("createdAt", "desc")));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      symbol: String(data.symbol ?? ""),
      condition: data.condition === "BELOW" ? "BELOW" : "ABOVE",
      targetPrice: Number(data.targetPrice ?? 0),
      currency: String(data.currency ?? "INR"),
      note: typeof data.note === "string" ? data.note : undefined,
      active: Boolean(data.active),
      triggeredAt: typeof data.triggeredAt === "number" ? data.triggeredAt : null,
      createdAt: typeof data.createdAt === "number" ? data.createdAt : undefined,
    };
  });
}

export async function addUserAlert(
  uid: string,
  alert: Omit<PriceAlert, "id">
): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore not initialized");
  const ref = collection(db, "users", uid, "alerts");
  const docRef = await addDoc(ref, {
    symbol: alert.symbol,
    condition: alert.condition,
    targetPrice: alert.targetPrice,
    currency: alert.currency,
    note: alert.note ?? "",
    active: true,
    triggeredAt: null,
    createdAt: Date.now(),
  });
  return docRef.id;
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
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestAlerts(alerts: PriceAlert[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(GUEST_ALERTS_KEY, JSON.stringify(alerts));
}

export function clearGuestAlerts(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(GUEST_ALERTS_KEY);
}
