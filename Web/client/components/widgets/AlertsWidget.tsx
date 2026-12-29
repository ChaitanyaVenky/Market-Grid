"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatDisplaySymbol, isIndianSymbol } from "@openterminal/shared";
import { apiGet, fmt, type Quote } from "../../lib/api";
import { useTerminal } from "../../store/terminal";
import { useAuth } from "../AuthProvider";
import {
  addUserAlert,
  deleteUserAlert,
  formatAlertSummary,
  listGuestAlerts,
  listUserAlerts,
  saveGuestAlerts,
  type PriceAlert,
} from "../../lib/cloudAlerts";
import {
  dispatchCrossPlatformNotification,
  getBrowserNotificationPermission,
  loadNotificationPrefs,
  playAlertSound,
  requestBrowserNotificationPermission,
  saveNotificationPrefs,
  type AlertRuleType,
  type AlertSoundId,
  type NotificationPrefs,
} from "../../lib/notifications";

const RULE_OPTIONS: Array<{ value: AlertRuleType; label: string; group: string }> = [
  { value: "ABOVE", label: "Price Crosses Above Value", group: "Price Level" },
  { value: "BELOW", label: "Price Crosses Below Value", group: "Price Level" },
  { value: "CROSS_PRICE", label: "Price Touches / Crosses Level", group: "Price Level" },
  { value: "EMA_CROSS", label: "Price Intercepts EMA (Touch/Cross)", group: "EMA & Indicator Intercepts" },
  { value: "EMA_CROSS_ABOVE", label: "Price Crosses Above EMA", group: "EMA & Indicator Intercepts" },
  { value: "EMA_CROSS_BELOW", label: "Price Crosses Below EMA", group: "EMA & Indicator Intercepts" },
  { value: "EMA_PAIR_CROSS", label: "Fast EMA × Slow EMA Crossover", group: "EMA & Indicator Intercepts" },
  { value: "VWAP_CROSS", label: "Price Intercepts VWAP", group: "EMA & Indicator Intercepts" },
  { value: "SUPERTREND_CROSS", label: "SuperTrend Touch / Trend Flip", group: "EMA & Indicator Intercepts" },
  { value: "BOLL_TOUCH", label: "Bollinger Upper / Lower Band Touch", group: "Graph & Smart Money" },
  { value: "SR_TOUCH", label: "Auto Support (S1) / Resistance (R1) Touch", group: "Graph & Smart Money" },
  { value: "PDH_PDL_CROSS", label: "PDH / PDL (2-Line) Breakout", group: "Graph & Smart Money" },
  { value: "RSI_OVERBOUGHT", label: "RSI (14) ≥ Overbought Level", group: "Oscillators" },
  { value: "RSI_OVERSOLD", label: "RSI (14) ≤ Oversold Level", group: "Oscillators" },
];

export default function AlertsWidget() {
  const activeSymbol = useTerminal((s) => s.activeSymbol);
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const { user } = useAuth();
  const qc = useQueryClient();

  const [ruleType, setRuleType] = useState<AlertRuleType>("EMA_CROSS");
  const [targetPrice, setTargetPrice] = useState("");
  const [emaLen1, setEmaLen1] = useState("20");
  const [emaLen2, setEmaLen2] = useState("50");
  const [interval, setIntervalVal] = useState("5m");
  const [repeat, setRepeat] = useState<"once" | "bar">("once");
  const [note, setNote] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [perm, setPerm] = useState<"granted" | "denied" | "default" | "unsupported">("default");
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    browserEnabled: true,
    sound: "chime",
    volume: 0.7,
    inAppToast: true,
  });
  const [guestAlerts, setGuestAlerts] = useState<PriceAlert[]>([]);

  useEffect(() => {
    setPerm(getBrowserNotificationPermission());
    setPrefs(loadNotificationPrefs());
    if (!user) setGuestAlerts(listGuestAlerts());
    const syncGuest = () => {
      if (!user) setGuestAlerts(listGuestAlerts());
    };
    window.addEventListener("mg-alerts-updated", syncGuest);
    return () => window.removeEventListener("mg-alerts-updated", syncGuest);
  }, [user]);

  // Listen for 1-click "Alert on this EMA / Horizontal Line" events from the chart
  useEffect(() => {
    const onPrefill = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as {
        ruleType?: AlertRuleType;
        targetPrice?: number;
        emaLength?: number;
        interval?: string;
        note?: string;
      };
      if (!detail) return;
      if (detail.ruleType) setRuleType(detail.ruleType);
      if (detail.targetPrice) setTargetPrice(String(detail.targetPrice));
      if (detail.emaLength) setEmaLen1(String(detail.emaLength));
      if (detail.interval) setIntervalVal(detail.interval);
      if (detail.note) setNote(detail.note);
    };
    window.addEventListener("mg-prefill-alert", onPrefill);
    return () => window.removeEventListener("mg-prefill-alert", onPrefill);
  }, []);

  const { data: liveQuote } = useQuery({
    queryKey: ["alert-active-quote", activeSymbol],
    queryFn: async () => (await apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(activeSymbol)}`))[0],
    refetchInterval: 4_000,
    staleTime: 3_000,
  });

  const { data: cloudAlerts = [] } = useQuery({
    queryKey: ["cloud-alerts", user?.uid],
    queryFn: () => listUserAlerts(user!.uid),
    enabled: Boolean(user),
  });

  const alerts = user ? cloudAlerts : guestAlerts;
  const needsPriceInput = ruleType === "ABOVE" || ruleType === "BELOW" || ruleType === "CROSS_PRICE";
  const needsRsiInput = ruleType === "RSI_OVERBOUGHT" || ruleType === "RSI_OVERSOLD";
  const needsEma1 = ["EMA_CROSS", "EMA_CROSS_ABOVE", "EMA_CROSS_BELOW", "EMA_PAIR_CROSS"].includes(ruleType);
  const needsEma2 = ruleType === "EMA_PAIR_CROSS";

  const updatePrefs = (patch: Partial<NotificationPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveNotificationPrefs(next);
  };

  const handleEnablePermission = async () => {
    const res = await requestBrowserNotificationPermission();
    setPerm(res);
    if (res === "granted") {
      dispatchCrossPlatformNotification({
        title: "Market Grid Notifications Active",
        body: "You will now receive instant alerts for price levels & EMA/indicator intercepts.",
      });
    }
  };

  const createAlert = useMutation({
    mutationFn: async () => {
      if (perm === "default") {
        const res = await requestBrowserNotificationPermission();
        setPerm(res);
      }

      let numericTarget = Number(targetPrice || liveQuote?.price || 1);
      if (needsPriceInput) {
        numericTarget = Number(targetPrice);
        if (!isFinite(numericTarget) || numericTarget <= 0) {
          throw new Error("Enter a valid target price");
        }
      } else if (needsRsiInput) {
        numericTarget = Number(targetPrice) || (ruleType === "RSI_OVERBOUGHT" ? 70 : 30);
      } else if (needsEma1) {
        numericTarget = Math.max(1, Number(emaLen1) || 20);
      } else {
        numericTarget = Math.max(1, liveQuote?.price || 100);
      }

      const payload: Omit<PriceAlert, "id"> = {
        symbol: activeSymbol,
        condition: ruleType === "BELOW" || ruleType === "EMA_CROSS_BELOW" || ruleType === "RSI_OVERSOLD" ? "BELOW" : "ABOVE",
        targetPrice: numericTarget,
        currency: isIndianSymbol(activeSymbol) ? "INR" : "USD",
        note: note.trim(),
        active: true,
        triggeredAt: null,
        createdAt: Date.now(),
        ruleType,
        param1: needsEma1 ? Math.max(1, Number(emaLen1) || 20) : undefined,
        param2: needsEma2 ? Math.max(2, Number(emaLen2) || 50) : undefined,
        interval,
        repeat,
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
    <div className="flex flex-col h-full text-[12px]">
      {/* Notification Permission & Settings Banner */}
      <div className="px-3 py-2 border-b border-[var(--border)] bg-[var(--panel-2)]/80 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                perm === "granted" ? "bg-[var(--up)]" : perm === "denied" ? "bg-[var(--down)]" : "bg-[var(--amber)] animate-pulse"
              }`}
            />
            <span className="font-semibold text-[11.5px] text-[var(--text)] truncate">
              {perm === "granted"
                ? "OS / Browser Alerts Allowed"
                : perm === "denied"
                ? "Browser Blocked (In-App + Sound On)"
                : "Allow Browser / Desktop Notifications"}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {perm !== "granted" && perm !== "unsupported" && (
              <button
                type="button"
                onClick={handleEnablePermission}
                className="px-2 py-0.5 rounded-md bg-[var(--amber)] text-white font-semibold text-[10.5px] cursor-pointer"
              >
                Allow
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold cursor-pointer ${
                settingsOpen
                  ? "bg-[var(--amber-soft)] border-[var(--amber)] text-[var(--amber)]"
                  : "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              ⚙ Settings
            </button>
          </div>
        </div>

        {settingsOpen && (
          <div className="p-2.5 rounded-xl bg-[var(--panel)] border border-[var(--border)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--text-secondary)]">Alert Sound</span>
              <div className="flex items-center gap-1">
                <select
                  value={prefs.sound}
                  onChange={(e) => updatePrefs({ sound: e.target.value as AlertSoundId })}
                  className="!py-0.5 !px-2 !text-[11px]"
                >
                  <option value="chime">Chime</option>
                  <option value="beep">Classic Beep</option>
                  <option value="bell">Crystal Bell</option>
                  <option value="ping">Sonar Ping</option>
                  <option value="alarm">Urgent Alarm</option>
                  <option value="mute">Muted</option>
                </select>
                <button
                  type="button"
                  onClick={() => playAlertSound(prefs.sound, prefs.volume)}
                  className="px-2 py-0.5 rounded bg-[var(--panel-2)] border border-[var(--border)] text-[10.5px] cursor-pointer"
                  title="Preview sound"
                >
                  ▶
                </button>
              </div>
            </div>

            <label className="flex items-center justify-between text-[11px] cursor-pointer">
              <span className="text-[var(--text-secondary)]">Chrome / Windows OS Popup</span>
              <input
                type="checkbox"
                checked={prefs.browserEnabled}
                onChange={(e) => updatePrefs({ browserEnabled: e.target.checked })}
                className="accent-[var(--amber)]"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                dispatchCrossPlatformNotification({
                  title: `Test Alert · ${formatDisplaySymbol(activeSymbol)}`,
                  body: `Intercept notifications & audio chime are working properly!`,
                })
              }
              className="w-full py-1.5 rounded-lg bg-[var(--amber-soft)] text-[var(--amber)] font-semibold text-[11px] hover:bg-[var(--amber)] hover:text-white transition-colors cursor-pointer"
            >
              Send Test Notification
            </button>
          </div>
        )}
      </div>

      {/* Create Smart Intercept / Price Alert Form */}
      <form
        className="p-3 border-b border-[var(--border)] space-y-2 bg-[var(--panel-2)]/40"
        onSubmit={(e) => {
          e.preventDefault();
          createAlert.mutate();
        }}
      >
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-semibold text-[var(--text)]">
            Watch · <span className="font-mono text-[var(--amber)]">{formatDisplaySymbol(activeSymbol)}</span>
          </span>
          <span className="text-[10.5px] text-[var(--text-dim)]">
            {liveQuote?.price ? `Live ${fmt(liveQuote.price, 2)}` : user ? "Cloud Synced" : "Session"}
          </span>
        </div>

        <select
          value={ruleType}
          onChange={(e) => setRuleType(e.target.value as AlertRuleType)}
          className="w-full !text-[11.5px]"
        >
          {["Price Level", "EMA & Indicator Intercepts", "Graph & Smart Money", "Oscillators"].map((grp) => (
            <optgroup key={grp} label={grp}>
              {RULE_OPTIONS.filter((o) => o.group === grp).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        {needsPriceInput && (
          <div className="flex gap-2">
            <input
              className="flex-1 font-mono text-right"
              placeholder={liveQuote?.price ? `e.g. ${liveQuote.price.toFixed(2)}` : "Target price"}
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
            />
            {liveQuote?.price && (
              <button
                type="button"
                onClick={() => setTargetPrice(String(liveQuote.price))}
                className="px-2 rounded-lg bg-[var(--panel)] border border-[var(--border)] text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--amber)] cursor-pointer"
              >
                Use Live
              </button>
            )}
          </div>
        )}

        {needsRsiInput && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-secondary)]">RSI Threshold</span>
            <input
              type="number"
              className="w-24 font-mono text-right"
              value={targetPrice || (ruleType === "RSI_OVERBOUGHT" ? "70" : "30")}
              onChange={(e) => setTargetPrice(e.target.value)}
            />
          </div>
        )}

        {needsEma1 && (
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--text-dim)] uppercase font-semibold">
                {needsEma2 ? "Fast EMA Length" : "EMA Length"}
              </span>
              <input
                type="number"
                min={2}
                max={500}
                value={emaLen1}
                onChange={(e) => setEmaLen1(e.target.value)}
                className="w-full font-mono text-right"
              />
            </label>
            {needsEma2 ? (
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--text-dim)] uppercase font-semibold">Slow EMA Length</span>
                <input
                  type="number"
                  min={3}
                  max={500}
                  value={emaLen2}
                  onChange={(e) => setEmaLen2(e.target.value)}
                  className="w-full font-mono text-right"
                />
              </label>
            ) : (
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--text-dim)] uppercase font-semibold">Candle Interval</span>
                <select value={interval} onChange={(e) => setIntervalVal(e.target.value)} className="w-full font-mono">
                  {["1m", "5m", "15m", "30m", "1h", "4h", "1D"].map((tf) => (
                    <option key={tf} value={tf}>
                      {tf}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {!needsPriceInput && !needsEma1 && (
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--text-dim)] uppercase font-semibold">Candle Interval</span>
              <select value={interval} onChange={(e) => setIntervalVal(e.target.value)} className="w-full font-mono">
                {["1m", "5m", "15m", "30m", "1h", "4h", "1D"].map((tf) => (
                  <option key={tf} value={tf}>
                    {tf}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--text-dim)] uppercase font-semibold">Trigger Frequency</span>
              <select value={repeat} onChange={(e) => setRepeat(e.target.value as "once" | "bar")} className="w-full">
                <option value="once">Only Once</option>
                <option value="bar">Every Bar</option>
              </select>
            </label>
          </div>
        )}

        <div className="flex gap-2">
          <input
            className="flex-1"
            placeholder="Custom alert message (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="submit" className="term-btn-primary !px-3 shrink-0">
            + Create Alert
          </button>
        </div>
        {createAlert.error && <div className="text-[11px] down">{(createAlert.error as Error).message}</div>}
      </form>

      {/* Active & Triggered Alerts List */}
      <div className="flex-1 overflow-auto divide-y divide-[var(--row-divider)] p-1.5">
        {alerts.length === 0 ? (
          <div className="p-6 text-center text-[12px] text-[var(--text-dim)] leading-relaxed">
            No active alerts yet. Set a Price target, EMA intercept, SuperTrend flip, or S/R touch above to receive live notifications.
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
                  <span className="font-mono font-bold text-[12.5px] text-[var(--text)]">
                    {formatDisplaySymbol(a.symbol)}
                  </span>
                  <span className={a.active ? "pill-neutral text-[10px]" : "pill-up text-[10px]"}>
                    {a.active ? (a.repeat === "bar" ? "LIVE · BAR" : "WATCHING") : "TRIGGERED"}
                  </span>
                </div>
                <div className="font-mono text-[11.5px] text-[var(--amber)] mt-0.5 truncate">
                  {formatAlertSummary(a, fmt)}
                </div>
                {a.note ? <div className="text-[11px] text-[var(--text-dim)] truncate">{a.note}</div> : null}
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(a.id);
                }}
                className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--down)] hover:bg-[var(--down-soft)] cursor-pointer shrink-0"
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
