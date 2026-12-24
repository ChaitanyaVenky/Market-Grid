import { describe, it, expect } from "vitest";
import {
  runTimeMachine,
  buildTradePlan,
  analyzeKeyLevels,
  toHeikinAshi,
  scanTradeSetups,
  type OhlcBar,
} from "../../shared/src/index.js";

function makeBars(count = 40, start = 1000): OhlcBar[] {
  const bars: OhlcBar[] = [];
  let p = start;
  for (let i = 0; i < count; i++) {
    const open = p;
    const delta = (i % 3 === 0 ? -1 : 1) * (4 + (i % 5));
    const close = Math.max(10, open + delta);
    const high = Math.max(open, close) + 6;
    const low = Math.min(open, close) - 5;
    bars.push({ time: 1700000000 + i * 86400, open, high, low, close, volume: 1_000_000 + i * 10_000 });
    p = close;
  }
  return bars;
}

describe("Market Grid Quant Engine (Time Machine, Trade Planner, Setup Scanner)", () => {
  it("runs 10,000 Monte Carlo replays cleanly and probabilities sum to 100%", () => {
    const bars = makeBars(50, 1200);
    const entry = bars[bars.length - 1]!.close;
    const res = runTimeMachine({
      bars,
      entry,
      target: entry * 1.04,
      stop: entry * 0.98,
      shares: 10,
      simulations: 10_000,
    });
    expect(res.simulations).toBe(10_000);
    expect(res.targetHitPct + res.stopHitPct + res.openAtClosePct).toBeCloseTo(100, 1);
    expect(res.riskReward).toBeCloseTo(2, 1);
    expect(res.sampledPaths.length).toBeGreaterThan(10);
  });

  it("sizes positions and evaluates risk guardrails accurately", () => {
    const plan = buildTradePlan({
      side: "LONG",
      entry: 1000,
      stop: 980,
      target: 1050,
      capital: 100_000,
      maxRiskPct: 1,
    });
    expect(plan.riskPerShare).toBe(20);
    expect(plan.rewardPerShare).toBe(50);
    expect(plan.riskReward).toBe(2.5);
    expect(plan.recommendedShares).toBe(25); // capped by 25% max position size (₹25,000 / ₹1,000)
    expect(plan.approved).toBe(true);
  });

  it("analyzes key levels and transforms Heikin Ashi candles", () => {
    const bars = makeBars(30, 500);
    const levels = analyzeKeyLevels(bars);
    expect(levels.atr14).toBeGreaterThan(0);
    expect(levels.resistance).toBeGreaterThanOrEqual(levels.support);
    const ha = toHeikinAshi(bars);
    expect(ha.length).toBe(bars.length);
    expect(ha[0]!.high).toBeGreaterThanOrEqual(ha[0]!.low);
  });

  it("scans and ranks breakout & oversold setups", () => {
    const setups = scanTradeSetups([
      { symbol: "RELIANCE.NS", name: "Reliance", price: 1300, changePercent: 2.8, high: 1305, low: 1265, volume: 2_000_000, avgVolume: 1_000_000 },
      { symbol: "INFY.NS", name: "Infosys", price: 1400, changePercent: -2.9, high: 1445, low: 1395, volume: 1_500_000, avgVolume: 1_000_000 },
    ]);
    expect(setups.length).toBe(2);
    expect(setups.some((s) => s.tag === "BREAKOUT")).toBe(true);
    expect(setups.some((s) => s.tag === "OVERSOLD")).toBe(true);
  });
});
