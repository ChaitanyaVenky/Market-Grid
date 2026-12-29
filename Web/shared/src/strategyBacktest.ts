/**
 * Market Grid Quant Engine — Two-Line (PDH/PDL) Reversal Strategy Backtester & Friction Simulator.
 * Tests the Previous Day High / Previous Day Low reversal rule with configurable Risk:Reward
 * and realistic spread + slippage + brokerage friction so traders see honest net expectancy.
 */

import type { OhlcBar } from "./timeMachine.js";

export type TwoLineBacktestInput = {
  bars: OhlcBar[];
  rrRatio?: number;          // e.g. 2, 3, 5, 10
  frictionBps?: number;      // round-trip spread + slippage + brokerage in basis points (e.g. 15 = 0.15%)
  maxDailyStops?: number;    // default 2 (stop trading for the day after 2 stop-losses)
};

export type TwoLineTrade = {
  time: number;
  side: "LONG" | "SHORT";
  entry: number;
  stop: number;
  target: number;
  grossR: number;
  netR: number;
  outcome: "WIN" | "LOSS" | "OPEN";
};

export type TwoLineBacktestResult = {
  totalTrades: number;
  wins: number;
  losses: number;
  grossWinRatePct: number;
  netWinRatePct: number;
  grossTotalR: number;
  netTotalR: number;
  avgStopPct: number;
  frictionShareOfStopPct: number;
  pdh: number;
  pdl: number;
  recentTrades: TwoLineTrade[];
};

export function runTwoLineBacktest(input: TwoLineBacktestInput): TwoLineBacktestResult {
  const { bars, rrRatio = 3, frictionBps = 15, maxDailyStops = 2 } = input;
  if (bars.length < 10) {
    return {
      totalTrades: 0,
      wins: 0,
      losses: 0,
      grossWinRatePct: 0,
      netWinRatePct: 0,
      grossTotalR: 0,
      netTotalR: 0,
      avgStopPct: 0,
      frictionShareOfStopPct: 0,
      pdh: bars[bars.length - 1]?.high ?? 0,
      pdl: bars[bars.length - 1]?.low ?? 0,
      recentTrades: [],
    };
  }

  // Group bars by UTC calendar day (or rolling 10-bar window for daily candles)
  const isIntraday = bars.length > 2 && bars[bars.length - 1]!.time - bars[bars.length - 2]!.time < 43_200;
  const trades: TwoLineTrade[] = [];
  const frictionFrac = Math.max(0, frictionBps) / 10_000;

  let prevHigh = bars[0]!.high;
  let prevLow = bars[0]!.low;
  let currentDay = new Date(bars[0]!.time * 1000).toISOString().slice(0, 10);
  let dayHigh = bars[0]!.high;
  let dayLow = bars[0]!.low;
  let dailyStops = 0;

  for (let i = 2; i < bars.length - 2; i++) {
    const bar = bars[i]!;
    const dayKey = new Date(bar.time * 1000).toISOString().slice(0, 10);

    if (isIntraday && dayKey !== currentDay) {
      prevHigh = dayHigh;
      prevLow = dayLow;
      currentDay = dayKey;
      dayHigh = bar.high;
      dayLow = bar.low;
      dailyStops = 0;
    } else if (!isIntraday) {
      prevHigh = bars[i - 1]!.high;
      prevLow = bars[i - 1]!.low;
      dailyStops = 0;
    } else {
      if (bar.high > dayHigh) dayHigh = bar.high;
      if (bar.low < dayLow) dayLow = bar.low;
    }

    if (isIntraday && dailyStops >= maxDailyStops) continue;

    const next = bars[i + 1]!;
    // Short setup: breaks above PDH and prints a red reversal candle -> next bar breaks below setup low
    const shortSetup = bar.high > prevHigh && bar.close < bar.open && next.low < bar.low;
    // Long setup: breaks below PDL and prints a green reversal candle -> next bar breaks above setup high
    const longSetup = bar.low < prevLow && bar.close > bar.open && next.high > bar.high;

    if (!shortSetup && !longSetup) continue;

    const side: "LONG" | "SHORT" = shortSetup ? "SHORT" : "LONG";
    const entry = side === "SHORT" ? bar.low : bar.high;
    const stop = side === "SHORT" ? bar.high : bar.low;
    const risk = Math.abs(entry - stop);
    if (risk <= entry * 0.0005) continue; // ignore zero-range doji

    const target = side === "SHORT" ? entry - risk * rrRatio : entry + risk * rrRatio;
    const costInR = (entry * frictionFrac) / risk;

    let outcome: "WIN" | "LOSS" | "OPEN" = "OPEN";
    const maxLook = Math.min(bars.length - 1, i + 25);
    for (let j = i + 1; j <= maxLook; j++) {
      const f = bars[j]!;
      if (side === "SHORT") {
        if (f.high >= stop) { outcome = "LOSS"; break; }
        if (f.low <= target) { outcome = "WIN"; break; }
      } else {
        if (f.low <= stop) { outcome = "LOSS"; break; }
        if (f.high >= target) { outcome = "WIN"; break; }
      }
    }

    if (outcome === "OPEN") continue;
    const grossR = outcome === "WIN" ? rrRatio : -1;
    const netR = grossR - costInR;
    if (outcome === "LOSS") dailyStops++;

    trades.push({
      time: next.time,
      side,
      entry,
      stop,
      target,
      grossR,
      netR,
      outcome,
    });
  }

  const wins = trades.filter((t) => t.outcome === "WIN").length;
  const losses = trades.filter((t) => t.outcome === "LOSS").length;
  const netWins = trades.filter((t) => t.netR > 0).length;
  const grossTotalR = trades.reduce((a, t) => a + t.grossR, 0);
  const netTotalR = trades.reduce((a, t) => a + t.netR, 0);
  const avgStopPct =
    trades.length > 0
      ? (trades.reduce((a, t) => a + Math.abs(t.entry - t.stop) / t.entry, 0) / trades.length) * 100
      : 0;
  const frictionShareOfStopPct = avgStopPct > 0 ? ((frictionBps / 100) / avgStopPct) * 100 : 0;

  return {
    totalTrades: trades.length,
    wins,
    losses,
    grossWinRatePct: trades.length > 0 ? (wins / trades.length) * 100 : 0,
    netWinRatePct: trades.length > 0 ? (netWins / trades.length) * 100 : 0,
    grossTotalR,
    netTotalR,
    avgStopPct,
    frictionShareOfStopPct,
    pdh: prevHigh,
    pdl: prevLow,
    recentTrades: trades.slice(-8).reverse(),
  };
}
