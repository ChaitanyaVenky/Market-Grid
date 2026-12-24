"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatDisplaySymbol, isIndianSymbol } from "@openterminal/shared";
import { apiGet, fmt, type Quote } from "../../lib/api";
import { symbolsParam } from "../../lib/symbol";
import { useTerminal } from "../../store/terminal";
import { useAuth } from "../AuthProvider";
import {
  addUserAlert,
  deleteUserAlert,
  listGuestAlerts,
  listUserAlerts,
  saveGuestAlerts,
  triggerUserAlert,
  type PriceAlert,
} from "../../lib/cloudAlerts";

export default function AlertsWidget() {
  const activeSymbol = useTerminal((s) => s.activeSymbol);
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const { user } = useAuth();
  const qc = useQueryClient();

  const [condition, setCondition] = useState<"ABOVE" | "BELOW">("ABOVE");
  const [targetPrice, setTargetPrice] = useState("");
  const [note, setNote] = useState("");
  const [guestAlerts, setGuestAlerts] = useState<PriceAlert[]>([]);

  useEffect(() => {
    if (!user) setGuestAlerts(listGuestAlerts());
  }, [user]);

  const { data: cloudAlerts = [] } = useQuery({
    queryKey: ["cloud-alerts", user?.uid],
    queryFn: () => listUserAlerts(user!.uid),
    enabled: Boolean(user),
  });

  const alerts = user ? cloudAlerts : guestAlerts;
  const activeSymbols = Array.from(new Set(alerts.filter((a) => a.active).map((a) => a.symbol)));

  const { data: quotes = [] } = useQuery({
    queryKey: ["alert-quotes", activeSymbols.join(",")],
    queryFn: () => apiGet<Quote[]>(`/api/quotes?symbols=${symbolsParam(activeSymbols)}`),
    enabled: activeSymbols.length > 0,
    refetchInterval: 15_000,
  });

  // Live check for triggered alerts
  useEffect(() => {
    if (quotes.length === 0 || alerts.length === 0) return;
    for (const a of alerts) {
      if (!a.active) continue;
      const q = quotes.find((x) => x.symbol === a.symbol);
      if (!q?.price) continue;
      const hit =
        (a.condition === "ABOVE" && q.price >= a.targetPrice) ||
        (a.condition === "BELOW" && q.price <= a.targetPrice);
      if (hit) {
        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
          new Notification(`Market Grid Alert: ${formatDisplaySymbol(a.symbol)}`, {
            body: `Price ${fmt(q.price, 2, a.currency)} crossed ${a.condition} ${fmt(a.targetPrice, 2, a.currency)}`,
          });
        }
        if (user) {
          triggerUserAlert(user.uid, a.id).then(() =>
            qc.invalidateQueries({ queryKey: ["cloud-alerts", user.uid] })
          );
        } else {
          const next = alerts.map((x) =>
            x.id === a.id ? { ...x, active: false, triggeredAt: Date.now() } : x
          );
          saveGuestAlerts(next);
          setGuestAlerts(next);
        }
      }
    }
  }, [quotes, alerts, user, qc]);

  const createAlert = useMutation({
    mutationFn: async () => {
      const price = Number(targetPrice);
      if (!isFinite(price) || price <= 0) throw new Error("Enter a valid target price");
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
      }
      const payload: Omit<PriceAlert, "id"> = {
        symbol: activeSymbol,
        condition,
        targetPrice: price,
        currency: isIndianSymbol(activeSymbol) ? "INR" : "USD",
        note: note.trim(),
        active: true,
        triggeredAt: null,
        createdAt: Date.now(),
      };
      if (user) {
        await addUserAlert(user.uid, payload);
        qc.invalidateQueries({ queryKey: ["cloud-alerts", user.uid] });
      } else {
        const next = [{ id: `ga-${Date.now()}`, ...payload }, ...guestAlerts];
        saveGuestAlerts(next);
        setGuestAlerts(next);
      }
    },
    onSuccess: () => {
      setTargetPrice("");
      setNote("");
    },
  });

  const handleDelete = async (id: string) => {
    if (user) {
      await deleteUserAlert(user.uid, id);
      qc.invalidateQueries({ queryKey: ["cloud-alerts", user.uid] });
    } else {
      const next = guestAlerts.filter((a) => a.id !== id);
      saveGuestAlerts(next);
      setGuestAlerts(next);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <form
        className="p-3 border-b border-[var(--border)] space-y-2 bg-[var(--panel-2)]/50"
        onSubmit={(e) => {
          e.preventDefault();
          createAlert.mutate();
        }}
      >
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-semibold text-[var(--text)]">
            New Alert · <span className="font-mono text-[var(--amber)]">{formatDisplaySymbol(activeSymbol)}</span>
          </span>
          <span className="text-[10.5px] text-[var(--text-dim)]">{user ? "Cloud Synced" : "Session Only"}</span>
        </div>
        <div className="flex gap-2">
          <select value={condition} onChange={(e) => setCondition(e.target.value as "ABOVE" | "BELOW")}>
            <option value="ABOVE">Crosses Above</option>
            <option value="BELOW">Crosses Below</option>
          </select>
          <input
            className="flex-1 font-mono text-right"
            placeholder="Target price"
            value={targetPrice}
            onChange={(e) => setTargetPrice(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <input
            className="flex-1"
            placeholder="Optional note (e.g. Breakout entry)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="submit" className="term-btn-primary !px-3 shrink-0">
            + Alert
          </button>
        </div>
        {createAlert.error && (
          <div className="text-[11px] down">{(createAlert.error as Error).message}</div>
        )}
      </form>

      <div className="flex-1 overflow-auto divide-y divide-[var(--row-divider)] p-1.5">
        {alerts.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-[var(--text-dim)]">
            No price alerts yet. Add a target or stop alert above to get notified automatically.
          </div>
        ) : (
          alerts.map((a) => (
            <div
              key={a.id}
              onClick={() => setActiveSymbol(a.symbol)}
              className="flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-xl hover:bg-[var(--panel-2)] cursor-pointer transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-[12.5px] text-[var(--text)]">
                    {formatDisplaySymbol(a.symbol)}
                  </span>
                  <span className={a.active ? "pill-neutral text-[10px]" : "pill-up text-[10px]"}>
                    {a.active ? a.condition : "TRIGGERED"}
                  </span>
                </div>
                <div className="font-mono text-[12px] text-[var(--amber)] mt-0.5">
                  {fmt(a.targetPrice, 2, a.currency)}
                  {a.note ? <span className="font-sans text-[var(--text-dim)] ml-1.5">· {a.note}</span> : null}
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(a.id);
                }}
                className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--down)] hover:bg-[var(--down-soft)] cursor-pointer"
                title="Delete alert"
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
