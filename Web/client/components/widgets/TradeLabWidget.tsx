"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  analyzeKeyLevels,
  buildTradePlan,
  formatDisplaySymbol,
  isCryptoSymbol,
  isIndianSymbol,
  runTimeMachine,
  runTwoLineBacktest,
  suggestBracket,
  type TimeMachineResult,
} from "@openterminal/shared";
import { apiGet, apiPost, fmt, type Candle } from "../../lib/api";
import { useTerminal } from "../../store/terminal";
import { useAuth } from "../AuthProvider";
import {
  addUserTransaction,
  listGuestTransactions,
  saveGuestTransactions,
} from "../../lib/cloudPortfolio";
import {
  addUserAlert,
  listGuestAlerts,
  saveGuestAlerts,
} from "../../lib/cloudAlerts";

function FanChartSvg({ result }: { result: TimeMachineResult }) {
  const allPts = [
    result.entry,
    result.target,
    result.stop,
    ...result.sampledPaths.flatMap((p) => p.points),
  ];
  const minP = Math.min(...allPts);
  const maxP = Math.max(...allPts);
  const span = Math.max(0.001, maxP - minP);
  const pad = span * 0.08;
  const lo = minP - pad;
  const hi = maxP + pad;

  const W = 340;
  const H = 136;
  const xOf = (step: number) => 12 + (step / Math.max(1, result.horizonBars)) * (W - 24);
  const yOf = (price: number) => H - 10 - ((price - lo) / (hi - lo)) * (H - 20);

  const yTarget = yOf(result.target);
  const yStop = yOf(result.stop);
  const yEntry = yOf(result.entry);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-36 rounded-xl bg-[var(--chart-bg)] border border-[var(--border)]">
      {/* Target line */}
      <line x1={8} x2={W - 8} y1={yTarget} y2={yTarget} stroke="#10B981" strokeDasharray="3 3" strokeWidth={1.1} opacity={0.85} />
      {/* Entry line */}
      <line x1={8} x2={W - 8} y1={yEntry} y2={yEntry} stroke="#94A3B8" strokeDasharray="2 3" strokeWidth={0.9} opacity={0.45} />
      {/* Stop line */}
      <line x1={8} x2={W - 8} y1={yStop} y2={yStop} stroke="#EF4444" strokeDasharray="3 3" strokeWidth={1.1} opacity={0.85} />

      {/* Sampled Monte Carlo trajectories */}
      {result.sampledPaths.map((p, idx) => {
        const d = p.points
          .map((pt, step) => `${step === 0 ? "M" : "L"}${xOf(step).toFixed(1)},${yOf(pt).toFixed(1)}`)
          .join(" ");
        const color =
          p.outcome === "target" ? "#10B981" : p.outcome === "stop" ? "#EF4444" : "#64748B";
        return (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={1.2}
            opacity={p.outcome === "open" ? 0.32 : 0.68}
          />
        );
      })}

      {/* Entry anchor dot */}
      <circle cx={xOf(0)} cy={yEntry} r={3.5} fill="#14B8A6" stroke="#FFFFFF" strokeWidth={1.2} />
    </svg>
  );
}

export default function TradeLabWidget() {
  const activeSymbol = useTerminal((s) => s.activeSymbol);
  const { user, configured: firebaseConfigured } = useAuth();
  const isCloudMode = process.env.NEXT_PUBLIC_CLOUD_MODE === "1" || firebaseConfigured;
  const qc = useQueryClient();

  const isIndia = isIndianSymbol(activeSymbol);
  const isCrypto = isCryptoSymbol(activeSymbol);
  const ccy = isIndia ? "INR" : "USD";
  const unitLabel = isCrypto ? "units" : "shares";

  const { data: candles = [], isLoading } = useQuery({
    queryKey: ["history", activeSymbol, "6M"],
    queryFn: () => apiGet<Candle[]>(`/api/history/${encodeURIComponent(activeSymbol)}?range=6M`),
    staleTime: 60_000,
  });

  const [side, setSide] = useState<"LONG" | "SHORT">("LONG");
  const [entry, setEntry] = useState<string>("");
  const [stop, setStop] = useState<string>("");
  const [target, setTarget] = useState<string>("");
  const [capital, setCapital] = useState<string>(isIndia ? "100000" : "10000");
  const [maxRiskPct, setMaxRiskPct] = useState<string>("1");
  const [horizonBars, setHorizonBars] = useState<number>(20);
  const [labMode, setLabMode] = useState<"timemachine" | "twoline">("timemachine");
  const [twoLineRR, setTwoLineRR] = useState<number>(3);
  const [frictionBps, setFrictionBps] = useState<number>(15);
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);
  const [stagedSuccess, setStagedSuccess] = useState<string | null>(null);
  const [alertsSuccess, setAlertsSuccess] = useState<string | null>(null);

  // Auto-populate smart ATR-based bracket whenever symbol, candles, or side change
  useEffect(() => {
    if (candles.length === 0) return;
    const br = suggestBracket(candles, side);
    setEntry(String(br.entry));
    setStop(String(br.stop));
    setTarget(String(br.target));
    setConfirmOpen(false);
    setStagedSuccess(null);
    setAlertsSuccess(null);
  }, [activeSymbol, candles.length, side]); // eslint-disable-line react-hooks/exhaustive-deps

  const keyLevels = useMemo(() => (candles.length >= 5 ? analyzeKeyLevels(candles) : null), [candles]);
  const lastClose = candles.length > 0 ? candles[candles.length - 1]!.close : 0;
  const entryTriggered = keyLevels
    ? side === "LONG"
      ? lastClose >= keyLevels.orbHigh
      : lastClose <= keyLevels.orbLow
    : false;
  const flatByLabel = isCrypto
    ? "24/7 Market (No Close)"
    : isIndia
    ? "15:15 IST (NSE Close 15:30)"
    : "15:45 ET (US Close 16:00)";

  const numEntry = Number(entry) || 0;
  const numStop = Number(stop) || 0;
  const numTarget = Number(target) || 0;
  const numCapital = Number(capital) || 0;
  const numMaxRisk = Number(maxRiskPct) || 1;

  const plan = useMemo(() => {
    if (numEntry <= 0 || numStop <= 0 || numTarget <= 0) return null;
    return buildTradePlan({
      side,
      entry: numEntry,
      stop: numStop,
      target: numTarget,
      capital: numCapital,
      maxRiskPct: numMaxRisk,
    });
  }, [side, numEntry, numStop, numTarget, numCapital, numMaxRisk]);

  const twoLineResult = useMemo(() => {
    if (candles.length < 10) return null;
    return runTwoLineBacktest({
      bars: candles,
      rrRatio: twoLineRR,
      frictionBps,
      maxDailyStops: 2,
    });
  }, [candles, twoLineRR, frictionBps]);

  const sim = useMemo(() => {
    if (candles.length < 5 || numEntry <= 0 || numStop <= 0 || numTarget <= 0) return null;
    return runTimeMachine({
      bars: candles,
      entry: numEntry,
      target: numTarget,
      stop: numStop,
      side,
      shares: Math.max(1, plan?.recommendedShares ?? 1),
      horizonBars,
      simulations: 10_000,
    });
  }, [candles, numEntry, numStop, numTarget, side, plan?.recommendedShares, horizonBars]);

  const stagePaperTrade = useMutation({
    mutationFn: async () => {
      if (!plan || plan.recommendedShares < 1) throw new Error("Adjust capital/stop so share quantity ≥ 1.");
      const payload = {
        symbol: activeSymbol,
        side: (side === "LONG" ? "BUY" : "SELL") as "BUY" | "SELL",
        quantity: plan.recommendedShares,
        price: numEntry,
        currency: ccy,
        executed_at: new Date().toISOString(),
      };
      if (user) {
        await addUserTransaction(user.uid, payload);
        qc.invalidateQueries({ queryKey: ["cloud-txs", user.uid] });
      } else if (isCloudMode) {
        const existing = listGuestTransactions();
        saveGuestTransactions([{ id: `g-${Date.now()}`, ...payload }, ...existing]);
      } else {
        const pfs = await apiGet<Array<{ id: number }>>("/api/portfolios");
        if (pfs[0]) {
          await apiPost(`/api/portfolios/${pfs[0].id}/transactions`, payload);
          qc.invalidateQueries({ queryKey: ["positions", pfs[0].id] });
        }
      }
      return payload;
    },
    onSuccess: (tx) => {
      setConfirmOpen(false);
      setStagedSuccess(`Paper ${tx.side} logged: ${tx.quantity} × ${formatDisplaySymbol(tx.symbol)} @ ${fmt(tx.price, 2, ccy)}`);
    },
  });

  const setBracketAlerts = useMutation({
    mutationFn: async () => {
      if (numStop <= 0 || numTarget <= 0) throw new Error("Enter valid Stop and Target prices first.");
      const stopCond: "ABOVE" | "BELOW" = side === "LONG" ? "BELOW" : "ABOVE";
      const targetCond: "ABOVE" | "BELOW" = side === "LONG" ? "ABOVE" : "BELOW";
      if (user) {
        await addUserAlert(user.uid, {
          symbol: activeSymbol,
          condition: targetCond,
          targetPrice: numTarget,
          currency: ccy,
          note: `${side} Take-Profit Target`,
          active: true,
        });
        await addUserAlert(user.uid, {
          symbol: activeSymbol,
          condition: stopCond,
          targetPrice: numStop,
          currency: ccy,
          note: `${side} Stop-Loss`,
          active: true,
        });
        qc.invalidateQueries({ queryKey: ["cloud-alerts", user.uid] });
      } else {
        const cur = listGuestAlerts();
        saveGuestAlerts([
          {
            id: `g-al-t-${Date.now()}`,
            symbol: activeSymbol,
            condition: targetCond,
            targetPrice: numTarget,
            currency: ccy,
            note: `${side} Take-Profit Target`,
            active: true,
            createdAt: Date.now(),
          },
          {
            id: `g-al-s-${Date.now() + 1}`,
            symbol: activeSymbol,
            condition: stopCond,
            targetPrice: numStop,
            currency: ccy,
            note: `${side} Stop-Loss`,
            active: true,
            createdAt: Date.now(),
          },
          ...cur,
        ]);
      }
    },
    onSuccess: () => {
      setAlertsSuccess(`Alerts armed: Target ${fmt(numTarget, 2, ccy)} & Stop ${fmt(numStop, 2, ccy)}`);
    },
  });

  if (isLoading) {
    return <div className="p-4 text-xs text-[var(--text-dim)]">Loading historical bars for Time Machine…</div>;
  }

  return (
    <div className="p-3.5 pb-10 space-y-3.5 text-[12.5px]">
      {/* Header & Side Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-display font-bold text-[14px] text-[var(--text)]">
            {formatDisplaySymbol(activeSymbol)} · Trade Lab
          </div>
          <div className="text-[11px] text-[var(--text-dim)]">
            10,000-replay Monte Carlo + Risk &amp; Budget Sizer
          </div>
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-[var(--panel-2)] border border-[var(--border)]">
          {(["LONG", "SHORT"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSide(s)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-all ${
                side === s
                  ? s === "LONG"
                    ? "bg-[var(--up)] text-white"
                    : "bg-[var(--down)] text-white"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Entry Signal Watcher & Exit Flat-By Strip */}
      {keyLevels && (
        <div className="p-2.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--text)]">Entry Rule Watcher (ORB)</span>
            <span className={entryTriggered ? "pill-up text-[10px]" : "px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-mono text-[10px] font-bold"}>
              {entryTriggered ? "TRIGGERED" : "WAITING"}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>
              Rule: {side === "LONG" ? `Close ≥ ${fmt(keyLevels.orbHigh, 2, ccy)}` : `Close ≤ ${fmt(keyLevels.orbLow, 2, ccy)}`}
            </span>
            <span className="font-mono text-[10.5px] text-[var(--text-dim)]">
              {isCrypto ? "24/7 Live" : `Flat by ${flatByLabel.split(" ")[0]} ${flatByLabel.split(" ")[1]}`}
            </span>
          </div>
        </div>
      )}

      {/* Bracket & Budget Inputs */}
      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase text-[var(--text-dim)]">Entry</span>
          <input className="w-full font-mono text-right" value={entry} onChange={(e) => setEntry(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase text-[var(--up)]">Target</span>
          <input className="w-full font-mono text-right" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase text-[var(--down)]">Stop Loss</span>
          <input className="w-full font-mono text-right" value={stop} onChange={(e) => setStop(e.target.value)} />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase text-[var(--text-dim)]">Capital ({ccy})</span>
          <input className="w-full font-mono text-right" value={capital} onChange={(e) => setCapital(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase text-[var(--text-dim)]">Max Risk %</span>
          <input className="w-full font-mono text-right" value={maxRiskPct} onChange={(e) => setMaxRiskPct(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-[10.5px] font-semibold uppercase text-[var(--text-dim)]">Horizon (Bars)</span>
          <select
            className="w-full font-mono"
            value={horizonBars}
            onChange={(e) => setHorizonBars(Number(e.target.value))}
          >
            <option value={10}>10 bars</option>
            <option value={20}>20 bars</option>
            <option value={40}>40 bars</option>
          </select>
        </label>
      </div>

      {/* Mode Switcher: 10k Time Machine vs Two-Line PDH/PDL Strategy Backtester */}
      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
        <button
          onClick={() => setLabMode("timemachine")}
          className={`py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-all ${
            labMode === "timemachine" ? "bg-[var(--amber)] text-white" : "text-[var(--text-secondary)]"
          }`}
        >
          10k Time Machine
        </button>
        <button
          onClick={() => setLabMode("twoline")}
          className={`py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-all ${
            labMode === "twoline" ? "bg-[var(--amber)] text-white" : "text-[var(--text-secondary)]"
          }`}
        >
          2-Line PDH/PDL Backtest
        </button>
      </div>

      {/* Two-Line PDH/PDL Reversal Backtester (with Spread/Slippage Friction Audit) */}
      {labMode === "twoline" && twoLineResult && (
        <div className="space-y-2.5 p-3 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
          <div className="flex items-center justify-between">
            <span className="font-display font-semibold text-[12px] text-[var(--text)]">
              Two-Line PDH/PDL Reversal Audit
            </span>
            <span className="font-mono text-[10.5px] text-[var(--amber)]">
              {twoLineResult.totalTrades} trades
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-dim)] leading-relaxed">
            Tests breaking Previous Day High ({fmt(twoLineResult.pdh, 2, ccy)}) / Low ({fmt(twoLineResult.pdl, 2, ccy)}) + reversal candle with real spread &amp; slippage friction.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase text-[var(--text-dim)]">Target R:R</span>
              <select
                className="w-full font-mono text-[11.5px]"
                value={twoLineRR}
                onChange={(e) => setTwoLineRR(Number(e.target.value))}
              >
                <option value={2}>1 : 2</option>
                <option value={3}>1 : 3</option>
                <option value={5}>1 : 5</option>
                <option value={10}>1 : 10</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase text-[var(--text-dim)]">Friction (bps)</span>
              <input
                type="number"
                className="w-full font-mono text-right text-[11.5px]"
                value={frictionBps}
                onChange={(e) => setFrictionBps(Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 p-2 rounded-lg bg-[var(--panel)] border border-[var(--border)] text-center">
            <div>
              <div className="text-[10px] text-[var(--text-dim)]">Zero-Cost Gross</div>
              <div className={`font-mono font-bold text-[13px] ${twoLineResult.grossTotalR >= 0 ? "up" : "down"}`}>
                {twoLineResult.grossWinRatePct.toFixed(1)}% · {twoLineResult.grossTotalR >= 0 ? "+" : ""}
                {twoLineResult.grossTotalR.toFixed(1)}R
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--text-dim)]">After Friction Net</div>
              <div className={`font-mono font-bold text-[13px] ${twoLineResult.netTotalR >= 0 ? "up" : "down"}`}>
                {twoLineResult.netWinRatePct.toFixed(1)}% · {twoLineResult.netTotalR >= 0 ? "+" : ""}
                {twoLineResult.netTotalR.toFixed(1)}R
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[var(--text-secondary)] flex justify-between">
            <span>Avg Stop Width: <strong className="font-mono text-[var(--text)]">{twoLineResult.avgStopPct.toFixed(2)}%</strong></span>
            <span>Friction / Stop: <strong className="font-mono text-[var(--amber)]">{twoLineResult.frictionShareOfStopPct.toFixed(1)}%</strong></span>
          </div>
        </div>
      )}

      {/* Time Machine 10,000-Replay Visual & Odds */}
      {labMode === "timemachine" && sim && (
        <div className="space-y-2.5 p-3 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
          <div className="flex items-center justify-between">
            <span className="font-display font-semibold text-[12px] text-[var(--text)]">
              Time Machine · 10,000 Replays
            </span>
            <span className="font-mono text-[11px] text-[var(--amber)] font-semibold">
              {sim.riskReward.toFixed(2)}R · Vol {sim.dailyVolatilityPct.toFixed(2)}%
            </span>
          </div>

          <FanChartSvg result={sim} />

          {/* Probability Bars */}
          <div className="space-y-1.5 text-[11.5px]">
            <div className="flex items-center gap-2">
              <span className="w-24 text-[var(--text-secondary)]">Target first</span>
              <div className="flex-1 h-2 rounded-full bg-[var(--panel)] overflow-hidden">
                <div className="h-full bg-[var(--up)] rounded-full" style={{ width: `${Math.min(100, sim.targetHitPct)}%` }} />
              </div>
              <span className="w-12 text-right font-mono font-semibold up">{sim.targetHitPct.toFixed(1)}%</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 text-[var(--text-secondary)]">Stop first</span>
              <div className="flex-1 h-2 rounded-full bg-[var(--panel)] overflow-hidden">
                <div className="h-full bg-[var(--down)] rounded-full" style={{ width: `${Math.min(100, sim.stopHitPct)}%` }} />
              </div>
              <span className="w-12 text-right font-mono font-semibold down">{sim.stopHitPct.toFixed(1)}%</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 text-[var(--text-secondary)]">Open at close</span>
              <div className="flex-1 h-2 rounded-full bg-[var(--panel)] overflow-hidden">
                <div className="h-full bg-[var(--text-dim)] rounded-full" style={{ width: `${Math.min(100, sim.openAtClosePct)}%` }} />
              </div>
              <span className="w-12 text-right font-mono text-[var(--text-secondary)]">{sim.openAtClosePct.toFixed(1)}%</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border)]">
            <div>
              <div className="text-[10.5px] text-[var(--text-dim)]">Expected Value (EV)</div>
              <div className={`font-mono font-bold text-[13.5px] ${sim.expectedValueTotal >= 0 ? "up" : "down"}`}>
                {sim.expectedValueTotal >= 0 ? "+" : ""}
                {fmt(sim.expectedValueTotal, 2, ccy)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10.5px] text-[var(--text-dim)]">Est. Win Rate</div>
              <div className="font-mono font-bold text-[13.5px] text-[var(--text)]">
                {sim.winRatePct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Position Sizer & Risk Guardrails */}
      {plan && (
        <div className="p-3 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-display font-semibold text-[12px] text-[var(--text)]">
              Position Size &amp; Risk Check
            </span>
            <span className={plan.approved ? "pill-up text-[10.5px]" : "pill-down text-[10.5px]"}>
              {plan.approved ? "Risk Approved" : "Review Risk"}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center p-2 rounded-lg bg-[var(--panel)] border border-[var(--border)]">
            <div>
              <div className="text-[10px] text-[var(--text-dim)]">Qty</div>
              <div className="font-mono font-bold text-[13.5px] text-[var(--amber)]">{plan.recommendedShares}</div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--text-dim)]">Max Loss</div>
              <div className="font-mono font-bold text-[13px] down">{fmt(plan.maxLossAmount, 0, ccy)}</div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--text-dim)]">Target Gain</div>
              <div className="font-mono font-bold text-[13px] up">+{fmt(plan.potentialProfit, 0, ccy)}</div>
            </div>
          </div>

          <div className="space-y-1">
            {plan.checks.map((c) => (
              <div key={c.label} className="flex items-center justify-between text-[11.5px]">
                <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className={c.passed ? "up font-bold" : "down font-bold"}>{c.passed ? "✓" : "✕"}</span>
                  {c.label}
                </span>
                <span className="font-mono text-[11px] text-[var(--text)]">{c.detail}</span>
              </div>
            ))}
          </div>

          {stagedSuccess && (
            <div className="p-2 rounded-lg bg-[var(--up-soft)] text-[var(--up)] text-[11.5px] font-semibold">
              {stagedSuccess}
            </div>
          )}
          {alertsSuccess && (
            <div className="p-2 rounded-lg bg-[var(--amber-soft)] text-[var(--amber)] text-[11.5px] font-semibold">
              {alertsSuccess}
            </div>
          )}
          {stagePaperTrade.error && (
            <div className="p-2 rounded-lg bg-[var(--down-soft)] text-[var(--down)] text-[11.5px]">
              {(stagePaperTrade.error as Error).message}
            </div>
          )}

          {confirmOpen ? (
            <div className="p-2.5 rounded-xl bg-[var(--panel)] border border-[var(--amber)]/50 space-y-2">
              <div className="text-[11.5px] font-semibold text-[var(--text)]">
                Confirm Paper {side === "LONG" ? "BUY" : "SELL"} Order
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Paper {side === "LONG" ? "BUY" : "SELL"} <strong>{plan.recommendedShares} {unitLabel}</strong> of{" "}
                <strong>{formatDisplaySymbol(activeSymbol)}</strong> at <strong>{fmt(numEntry, 2, ccy)}</strong>{" "}
                (Stop {fmt(numStop, 2, ccy)}, Target {fmt(numTarget, 2, ccy)}, Max Loss {fmt(plan.maxLossAmount, 0, ccy)}).
                Nothing executes without your explicit yes.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => stagePaperTrade.mutate()}
                  disabled={stagePaperTrade.isPending}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-[var(--up)] text-white font-semibold text-[11.5px] cursor-pointer disabled:opacity-50"
                >
                  {stagePaperTrade.isPending ? "Logging…" : "Yes, Log Paper Order"}
                </button>
                <button
                  onClick={() => setConfirmOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--panel-2)] border border-[var(--border)] text-[var(--text-secondary)] text-[11.5px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setConfirmOpen(true)}
                disabled={plan.recommendedShares < 1}
                className="py-2 px-3 rounded-xl bg-[var(--amber)] hover:bg-[var(--amber-hover)] text-white font-semibold text-[12px] transition-colors cursor-pointer disabled:opacity-50"
              >
                Paper {side === "LONG" ? "BUY" : "SELL"} ({plan.recommendedShares} sh)
              </button>
              <button
                onClick={() => setBracketAlerts.mutate()}
                disabled={setBracketAlerts.isPending}
                className="py-2 px-3 rounded-xl bg-[var(--panel)] border border-[var(--border)] hover:border-[var(--amber)] text-[var(--text)] font-semibold text-[12px] transition-colors cursor-pointer disabled:opacity-50"
              >
                Arm Stop/Target Alerts
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
