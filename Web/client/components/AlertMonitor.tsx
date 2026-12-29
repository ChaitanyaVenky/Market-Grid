"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { formatDisplaySymbol } from "@openterminal/shared";
import { apiGet, type Candle, type Quote } from "../lib/api";
import { symbolsParam } from "../lib/symbol";
import {
  listGuestAlerts,
  listUserAlerts,
  saveGuestAlerts,
  triggerUserAlert,
  type PriceAlert,
} from "../lib/cloudAlerts";
import { dispatchCrossPlatformNotification, evaluateAlertIntercept } from "../lib/notifications";
import { useAuth } from "./AuthProvider";

type ToastItem = { id: string; title: string; body: string; time: number };

/**
 * Global background alert evaluator + floating live toast overlay.
 * Evaluates Price levels AND EMA / VWAP / SuperTrend / Bollinger / S&R / PDH-PDL / RSI intercepts
 * continuously even when the Alerts drawer is collapsed.
 */
export default function AlertMonitor() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [guestAlerts, setGuestAlerts] = useState<PriceAlert[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const barCooldownRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (!user) setGuestAlerts(listGuestAlerts());
    const onUpdate = () => {
      if (!user) setGuestAlerts(listGuestAlerts());
    };
    window.addEventListener("mg-alerts-updated", onUpdate);
    return () => window.removeEventListener("mg-alerts-updated", onUpdate);
  }, [user]);

  useEffect(() => {
    const onToast = (ev: Event) => {
      const item = (ev as CustomEvent).detail as ToastItem;
      if (!item) return;
      setToasts((prev) => [item, ...prev].slice(0, 4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 6500);
    };
    window.addEventListener("mg-alert-toast", onToast);
    return () => window.removeEventListener("mg-alert-toast", onToast);
  }, []);

  const { data: cloudAlerts = [] } = useQuery({
    queryKey: ["cloud-alerts", user?.uid],
    queryFn: () => listUserAlerts(user!.uid),
    enabled: Boolean(user),
    refetchInterval: 20_000,
  });

  const alerts = user ? cloudAlerts : guestAlerts;
  const activeAlerts = alerts.filter((a) => a.active);
  const uniqueSymbols = Array.from(new Set(activeAlerts.map((a) => a.symbol)));

  const { data: quotes = [] } = useQuery({
    queryKey: ["monitor-quotes", uniqueSymbols.join(",")],
    queryFn: () => apiGet<Quote[]>(`/api/quotes?symbols=${symbolsParam(uniqueSymbols)}`),
    enabled: uniqueSymbols.length > 0,
    refetchInterval: 6_000,
  });

  useEffect(() => {
    if (activeAlerts.length === 0 || quotes.length === 0) return;
    let cancelled = false;

    const checkAll = async () => {
      for (const a of activeAlerts) {
        if (cancelled) return;
        const q = quotes.find((x) => x.symbol === a.symbol);
        const rt = a.ruleType ?? a.condition;
        let candles: Candle[] = [];

        if (rt !== "ABOVE" && rt !== "BELOW") {
          const iv = a.interval ?? "5m";
          try {
            candles = await qc.fetchQuery({
              queryKey: ["history", a.symbol, "1M", iv],
              queryFn: () =>
                apiGet<Candle[]>(
                  `/api/history/${encodeURIComponent(a.symbol)}?range=1M&interval=${encodeURIComponent(iv)}`
                ),
              staleTime: 10_000,
            });
          } catch {
            candles = [];
          }
        }

        const res = evaluateAlertIntercept(
          {
            condition: rt,
            targetPrice: a.targetPrice,
            param1: a.param1,
            param2: a.param2,
          },
          candles,
          q?.price ?? null
        );

        if (!res.hit) continue;

        const barStamp = candles.length > 0 ? candles[candles.length - 1]!.time : Math.floor(Date.now() / 60_000);
        const lastFired = barCooldownRef.current.get(a.id);
        if (lastFired === barStamp) continue;
        barCooldownRef.current.set(a.id, barStamp);

        dispatchCrossPlatformNotification({
          title: `Market Grid Alert · ${formatDisplaySymbol(a.symbol)}`,
          body: a.note ? `${res.reason} — ${a.note}` : res.reason,
          tag: `mg-alert-${a.id}-${barStamp}`,
        });

        if (a.repeat !== "bar") {
          if (user) {
            await triggerUserAlert(user.uid, a.id);
            qc.invalidateQueries({ queryKey: ["cloud-alerts", user.uid] });
          } else {
            const next = alerts.map((x) =>
              x.id === a.id ? { ...x, active: false, triggeredAt: Date.now() } : x
            );
            saveGuestAlerts(next);
            setGuestAlerts(next);
          }
        }
      }
    };

    checkAll();
    return () => {
      cancelled = true;
    };
  }, [quotes]); // eslint-disable-line react-hooks/exhaustive-deps

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-16 right-4 z-[95] flex flex-col gap-2 w-80 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto p-3.5 rounded-2xl bg-[var(--panel)] border border-[var(--amber)] shadow-2xl flex items-start gap-3"
        >
          <span className="w-8 h-8 rounded-xl bg-[var(--amber-soft)] text-[var(--amber)] flex items-center justify-center font-bold shrink-0">
            🔔
          </span>
          <div className="flex-1 min-w-0">
            <div className="font-display font-bold text-[12.5px] text-[var(--text)] truncate">{t.title}</div>
            <div className="text-[11.5px] text-[var(--text-secondary)] leading-snug mt-0.5">{t.body}</div>
          </div>
          <button
            onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            className="text-[var(--text-dim)] hover:text-[var(--text)] text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
