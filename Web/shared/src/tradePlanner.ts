/**
 * Market Grid Quant Engine — Trade Planner (Entry, Exit, Budget Sizer, Risk Guardrails & Heikin Ashi).
 * Inspired by Jakeschincariol/day-trader-skill (MIT License).
 */

import type { OhlcBar } from "./timeMachine.js";

export type KeyLevels = {
  atr14: number;
  support: number;
  resistance: number;
  orbHigh: number;
  orbLow: number;
  bias: "BULLISH" | "BEARISH" | "NEUTRAL";
  fvgZones: Array<{ type: "BULL" | "BEAR"; top: number; bottom: number; time: number }>;
};

export type TradePlan = {
  side: "LONG" | "SHORT";
  entry: number;
  stop: number;
  target: number;
  riskPerShare: number;
  rewardPerShare: number;
  riskReward: number;
  recommendedShares: number;
  positionValue: number;
  maxLossAmount: number;
  potentialProfit: number;
  positionPctOfCapital: number;
  checks: Array<{ label: string; passed: boolean; detail: string }>;
  approved: boolean;
};

/** Compute Average True Range (ATR-14). */
export function computeAtr(bars: OhlcBar[], period = 14): number {
  if (bars.length < 2) return bars[0] ? Math.max(0.01, bars[0].high - bars[0].low) : 0;
  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const c = bars[i]!;
    const prevClose = bars[i - 1]!.close;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
    trs.push(tr);
  }
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
}

/** Detect key support/resistance, recent opening range, trend bias, and Fair Value Gaps (FVG). */
export function analyzeKeyLevels(bars: OhlcBar[]): KeyLevels {
  if (bars.length === 0) {
    return {
      atr14: 0,
      support: 0,
      resistance: 0,
      orbHigh: 0,
      orbLow: 0,
      bias: "NEUTRAL",
      fvgZones: [],
    };
  }

  const atr14 = computeAtr(bars, 14);
  const recent = bars.slice(-20);
  const support = Math.min(...recent.map((b) => b.low));
  const resistance = Math.max(...recent.map((b) => b.high));

  // Opening range from the first 3 bars of the most recent session slice
  const orbSlice = bars.slice(-Math.min(bars.length, 12), -Math.min(bars.length, 9));
  const orbSource = orbSlice.length > 0 ? orbSlice : recent.slice(0, 3);
  const orbHigh = Math.max(...orbSource.map((b) => b.high));
  const orbLow = Math.min(...orbSource.map((b) => b.low));

  const last = bars[bars.length - 1]!;
  const sma20 = recent.reduce((a, b) => a + b.close, 0) / recent.length;
  const bias: "BULLISH" | "BEARISH" | "NEUTRAL" =
    last.close > sma20 * 1.004 ? "BULLISH" : last.close < sma20 * 0.996 ? "BEARISH" : "NEUTRAL";

  // Detect 3-candle Fair Value Gaps (FVG) in the last 30 bars
  const fvgZones: KeyLevels["fvgZones"] = [];
  const start = Math.max(2, bars.length - 30);
  for (let i = start; i < bars.length; i++) {
    const b0 = bars[i - 2]!;
    const b2 = bars[i]!;
    if (b2.low > b0.high) {
      fvgZones.push({ type: "BULL", bottom: b0.high, top: b2.low, time: b2.time });
    } else if (b2.high < b0.low) {
      fvgZones.push({ type: "BEAR", top: b0.low, bottom: b2.high, time: b2.time });
    }
  }

  return {
    atr14,
    support,
    resistance,
    orbHigh,
    orbLow,
    bias,
    fvgZones: fvgZones.slice(-4),
  };
}

/** Suggest default Entry, Stop-Loss, and 2R Take-Profit from recent candles. */
export function suggestBracket(bars: OhlcBar[], side: "LONG" | "SHORT" = "LONG") {
  const last = bars[bars.length - 1];
  const entry = last ? last.close : 0;
  const atr = Math.max(entry * 0.012, computeAtr(bars, 14));
  const stopDist = atr * 1.25;
  const targetDist = atr * 2.5;
  const stop = side === "LONG" ? Math.max(0.01, entry - stopDist) : entry + stopDist;
  const target = side === "LONG" ? entry + targetDist : Math.max(0.01, entry - targetDist);
  return {
    entry: Number(entry.toFixed(2)),
    stop: Number(stop.toFixed(2)),
    target: Number(target.toFixed(2)),
  };
}

/** Build a full Budget-Sized & Risk-Checked Trade Plan (`trader-budget` + `trader-risk`). */
export function buildTradePlan(params: {
  side: "LONG" | "SHORT";
  entry: number;
  stop: number;
  target: number;
  capital: number;
  maxRiskPct: number;
  maxPositionPct?: number;
}): TradePlan {
  const { side, entry, stop, target, capital, maxRiskPct, maxPositionPct = 25 } = params;
  const riskPerShare = side === "LONG" ? entry - stop : stop - entry;
  const rewardPerShare = side === "LONG" ? target - entry : entry - target;
  const riskReward = riskPerShare > 0 ? rewardPerShare / riskPerShare : 0;

  const maxRiskBudget = Math.max(0, (capital * maxRiskPct) / 100);
  const rawShares = riskPerShare > 0 ? Math.floor(maxRiskBudget / riskPerShare) : 0;
  const maxSharesByCap = entry > 0 ? Math.floor((capital * (maxPositionPct / 100)) / entry) : 0;
  const recommendedShares = Math.max(0, Math.min(rawShares, maxSharesByCap > 0 ? maxSharesByCap : rawShares));

  const positionValue = recommendedShares * entry;
  const maxLossAmount = recommendedShares * Math.max(0, riskPerShare);
  const potentialProfit = recommendedShares * Math.max(0, rewardPerShare);
  const positionPctOfCapital = capital > 0 ? (positionValue / capital) * 100 : 0;

  const checks = [
    {
      label: "Stop-Loss Direction",
      passed: riskPerShare > 0,
      detail:
        riskPerShare > 0
          ? `Valid (${riskPerShare.toFixed(2)}/sh risk)`
          : side === "LONG"
          ? "Stop must be below Entry for LONG"
          : "Stop must be above Entry for SHORT",
    },
    {
      label: "Risk / Reward ≥ 1.5R",
      passed: riskReward >= 1.5,
      detail: `${riskReward.toFixed(2)}R (${riskReward >= 1.5 ? "Healthy" : "Below 1.5R"})`,
    },
    {
      label: `Risk ≤ ${maxRiskPct}% of Capital`,
      passed: maxLossAmount <= maxRiskBudget + 0.01 && maxRiskPct <= 3,
      detail: `Max loss ${maxLossAmount.toFixed(0)} (${capital > 0 ? ((maxLossAmount / capital) * 100).toFixed(2) : "0"}%)`,
    },
    {
      label: `Position Size ≤ ${maxPositionPct}%`,
      passed: positionPctOfCapital <= maxPositionPct + 0.5 && recommendedShares >= 1,
      detail: `${recommendedShares} sh (${positionPctOfCapital.toFixed(1)}% of capital)`,
    },
  ];

  return {
    side,
    entry,
    stop,
    target,
    riskPerShare: Math.max(0, riskPerShare),
    rewardPerShare: Math.max(0, rewardPerShare),
    riskReward,
    recommendedShares,
    positionValue,
    maxLossAmount,
    potentialProfit,
    positionPctOfCapital,
    checks,
    approved: checks.every((c) => c.passed),
  };
}

/** Transform standard OHLC candles into Heikin Ashi candles for smoother trend visualization. */
export function toHeikinAshi<T extends OhlcBar>(bars: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]!;
    const haClose = (b.open + b.high + b.low + b.close) / 4;
    const prev = out[i - 1];
    const haOpen = prev ? (prev.open + prev.close) / 2 : (b.open + b.close) / 2;
    const haHigh = Math.max(b.high, haOpen, haClose);
    const haLow = Math.min(b.low, haOpen, haClose);
    out.push({ ...b, open: haOpen, high: haHigh, low: haLow, close: haClose });
  }
  return out;
}
