import type { Candle } from "./api";
import { ema, rsi, sma, type Point } from "./indicators";

export type IndicatorSource = "close" | "open" | "high" | "low" | "hl2" | "hlc3" | "ohlc4" | "volume";
export type SmoothingType = "None" | "SMA" | "EMA" | "RMA" | "WMA";
export type LinePattern = "solid" | "dashed" | "dotted";

export type TimeframeVisibility = {
  seconds: boolean;
  minutes: boolean;
  hours: boolean;
  days: boolean;
  weeksMonths: boolean;
};

export type IndicatorConfig = {
  instanceId: string;
  baseType: string;
  visible: boolean;
  length: number;
  source: IndicatorSource;
  smoothing: SmoothingType;
  smoothingLength: number;
  stdDev?: number;
  basisMa?: "SMA" | "EMA" | "RMA" | "WMA";
  mult?: number;
  upperBand?: number;
  lowerBand?: number;
  color: string;
   secondaryColor?: string;
  lineWidth: 1 | 2 | 3 | 4;
  lineStyle: LinePattern;
  opacity: number; // 10..100
  showPriceLine: boolean;
  showLastValue: boolean;
  precision: "auto" | number;
  offset: number; // -50..50 bars
  showInLegend: boolean;
  tfVisibility: TimeframeVisibility;
};

export const DEFAULT_TF_VISIBILITY: TimeframeVisibility = {
  seconds: true,
  minutes: true,
  hours: true,
  days: true,
  weeksMonths: true,
};

export function isVisibleOnInterval(tf: TimeframeVisibility | undefined, interval: string): boolean {
  if (!tf) return true;
  if (interval.endsWith("s")) return tf.seconds;
  if (interval.endsWith("m")) return tf.minutes;
  if (interval.endsWith("h")) return tf.hours;
  if (interval === "1d" || interval === "1D") return tf.days;
  return tf.weeksMonths;
}

export function hexWithOpacity(hex: string, opacityPct: number): string {
  const pct = Math.max(5, Math.min(100, opacityPct));
  if (pct >= 99 || !hex.startsWith("#") || (hex.length !== 7 && hex.length !== 4)) return hex;
  let r = 20, g = 184, b = 166;
  if (hex.length === 7) {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  } else if (hex.length === 4) {
    r = parseInt(hex[1]! + hex[1]!, 16);
    g = parseInt(hex[2]! + hex[2]!, 16);
    b = parseInt(hex[3]! + hex[3]!, 16);
  }
  return `rgba(${r}, ${g}, ${b}, ${(pct / 100).toFixed(2)})`;
}

export function extractSource(c: Candle, src: IndicatorSource = "close"): number {
  switch (src) {
    case "open": return c.open;
    case "high": return c.high;
    case "low": return c.low;
    case "hl2": return (c.high + c.low) / 2;
    case "hlc3": return (c.high + c.low + c.close) / 3;
    case "ohlc4": return (c.open + c.high + c.low + c.close) / 4;
    case "volume": return c.volume || 0;
    default: return c.close;
  }
}

function calcMaArray(values: number[], length: number, mode: "SMA" | "EMA" | "RMA" | "WMA"): number[] {
  const p = Math.max(1, Math.round(length));
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length < p) return out;

  if (mode === "SMA") {
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i]!;
      if (i >= p) sum -= values[i - p]!;
      if (i >= p - 1) out[i] = sum / p;
    }
    return out;
  }

  if (mode === "WMA") {
    const denom = (p * (p + 1)) / 2;
    for (let i = p - 1; i < values.length; i++) {
      let sum = 0;
      for (let j = 0; j < p; j++) sum += values[i - j]! * (p - j);
      out[i] = sum / denom;
    }
    return out;
  }

  // EMA or RMA (Wilder's)
  const alpha = mode === "EMA" ? 2 / (p + 1) : 1 / p;
  let prev = 0;
  for (let i = 0; i < p; i++) prev += values[i]!;
  prev /= p;
  out[p - 1] = prev;
  for (let i = p; i < values.length; i++) {
    prev = values[i]! * alpha + prev * (1 - alpha);
    out[i] = prev;
  }
  return out;
}

export function applySmoothing(points: Point[], mode: SmoothingType, length: number): Point[] {
  if (mode === "None" || points.length < Math.max(2, length)) return points;
  const vals = points.map((p) => p.value);
  const smoothed = calcMaArray(vals, length, mode);
  const out: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    if (isFinite(smoothed[i]!)) out.push({ time: points[i]!.time, value: smoothed[i]! });
  }
  return out;
}

export function applyBarOffset(points: Point[], candles: Candle[], offsetBars: number): Point[] {
  const off = Math.round(offsetBars || 0);
  if (off === 0 || points.length === 0 || candles.length < 2) return points;
  const idxByTime = new Map<number, number>();
  candles.forEach((c, idx) => idxByTime.set(c.time, idx));
  const stepSec = Math.max(1, candles[candles.length - 1]!.time - candles[candles.length - 2]!.time);
  const out: Point[] = [];
  const usedTimes = new Set<number>();

  for (const pt of points) {
    const idx = idxByTime.get(pt.time);
    if (idx === undefined) continue;
    const targetIdx = idx + off;
    let t: number;
    if (targetIdx >= 0 && targetIdx < candles.length) {
      t = candles[targetIdx]!.time;
    } else if (targetIdx >= candles.length) {
      t = candles[candles.length - 1]!.time + (targetIdx - (candles.length - 1)) * stepSec;
    } else {
      t = candles[0]!.time + targetIdx * stepSec;
    }
    if (!usedTimes.has(t)) {
      usedTimes.add(t);
      out.push({ time: t, value: pt.value });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

/** Configurable Moving Average (EMA / SMA / HMA / RMA / WMA) with Source, Smoothing & Offset. */
export function computeConfigurableMa(
  candles: Candle[],
  opts: {
    mode: "EMA" | "SMA" | "HMA" | "RMA" | "WMA";
    length: number;
    source?: IndicatorSource;
    smoothing?: SmoothingType;
    smoothingLength?: number;
    offset?: number;
  }
): Point[] {
  if (candles.length === 0) return [];
  const src = opts.source ?? "close";
  const len = Math.max(1, Math.round(opts.length));

  let pts: Point[] = [];
  if (opts.mode === "HMA") {
    const customCandles = src === "close" ? candles : candles.map((c) => ({ ...c, close: extractSource(c, src) }));
    pts = hma(customCandles, len);
  } else {
    const vals = candles.map((c) => extractSource(c, src));
    const arr = calcMaArray(vals, len, opts.mode);
    for (let i = 0; i < candles.length; i++) {
      if (isFinite(arr[i]!)) pts.push({ time: candles[i]!.time, value: arr[i]! });
    }
  }
  if (opts.smoothing && opts.smoothing !== "None") {
    pts = applySmoothing(pts, opts.smoothing, opts.smoothingLength ?? 14);
  }
  if (opts.offset) {
    pts = applyBarOffset(pts, candles, opts.offset);
  }
  return pts;
}

/** Configurable RSI with custom Length, Source & Smoothing line. */
export function computeConfigurableRsi(
  candles: Candle[],
  opts: { length: number; source?: IndicatorSource; smoothing?: SmoothingType; smoothingLength?: number }
): { rsi: Point[]; smoothed: Point[] | null } {
  const src = opts.source ?? "close";
  const len = Math.max(2, Math.round(opts.length || 14));
  const custom = src === "close" ? candles : candles.map((c) => ({ ...c, close: extractSource(c, src) }));
  const r = rsi(custom, len);
  const smoothed =
    opts.smoothing && opts.smoothing !== "None"
      ? applySmoothing(r, opts.smoothing, opts.smoothingLength ?? 14)
      : null;
  return { rsi: r, smoothed };
}

/** Configurable Bollinger Bands (Length, StdDev, Source, Basis MA, Offset). */
export function computeConfigurableBollinger(
  candles: Candle[],
  opts: { length: number; stdDev: number; source?: IndicatorSource; basisMa?: "SMA" | "EMA" | "RMA" | "WMA"; offset?: number }
) {
  const len = Math.max(2, Math.round(opts.length || 20));
  const mult = opts.stdDev ?? 2;
  const src = opts.source ?? "close";
  const vals = candles.map((c) => extractSource(c, src));
  const basisArr = calcMaArray(vals, len, opts.basisMa ?? "SMA");
  const upper: Point[] = [];
  const middle: Point[] = [];
  const lower: Point[] = [];

  for (let i = len - 1; i < candles.length; i++) {
    const b = basisArr[i]!;
    if (!isFinite(b)) continue;
    let variance = 0;
    for (let j = i - len + 1; j <= i; j++) {
      const d = vals[j]! - b;
      variance += d * d;
    }
    const sd = Math.sqrt(variance / len);
    const t = candles[i]!.time;
    middle.push({ time: t, value: b });
    upper.push({ time: t, value: b + mult * sd });
    lower.push({ time: t, value: b - mult * sd });
  }
  const off = opts.offset ?? 0;
  return {
    upper: off ? applyBarOffset(upper, candles, off) : upper,
    middle: off ? applyBarOffset(middle, candles, off) : middle,
    lower: off ? applyBarOffset(lower, candles, off) : lower,
  };
}

/** Hull Moving Average (HMA) — ultra-low lag moving average. */
export function hma(candles: Candle[], period = 20): Point[] {
  if (candles.length < period) return [];
  const wma = (vals: number[], p: number): number[] => {
    const out: number[] = [];
    const denom = (p * (p + 1)) / 2;
    for (let i = 0; i < vals.length; i++) {
      if (i < p - 1) { out.push(NaN); continue; }
      let sum = 0;
      for (let j = 0; j < p; j++) sum += vals[i - j]! * (p - j);
      out.push(sum / denom);
    }
    return out;
  };
  const closes = candles.map((c) => c.close);
  const half = Math.max(2, Math.floor(period / 2));
  const sqrtP = Math.max(2, Math.round(Math.sqrt(period)));
  const wHalf = wma(closes, half);
  const wFull = wma(closes, period);
  const diff = closes.map((_, i) => (isFinite(wHalf[i]!) && isFinite(wFull[i]!) ? 2 * wHalf[i]! - wFull[i]! : NaN));
  const validStart = diff.findIndex((v) => isFinite(v));
  if (validStart < 0) return [];
  const cleanDiff = diff.slice(validStart);
  const h = wma(cleanDiff, sqrtP);
  const pts: Point[] = [];
  for (let i = 0; i < h.length; i++) {
    if (isFinite(h[i]!)) pts.push({ time: candles[validStart + i]!.time, value: h[i]! });
  }
  return pts;
}

/** ATR(14) series for volatility pane & channel overlays. */
export function atrSeries(candles: Candle[], period = 14): Point[] {
  if (candles.length < period + 1) return [];
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i]!;
    const p = candles[i - 1]!.close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - p), Math.abs(c.low - p)));
  }
  const out: Point[] = [];
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out.push({ time: candles[period]!.time, value: atr });
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]!) / period;
    out.push({ time: candles[i + 1]!.time, value: atr });
  }
  return out;
}

/** SuperTrend indicator (bullish/bearish adaptive trailing stop). */
export function supertrend(candles: Candle[], period = 10, mult = 3): Array<Point & { dir: 1 | -1 }> {
  const atrs = atrSeries(candles, period);
  if (atrs.length === 0) return [];
  const atrMap = new Map(atrs.map((p) => [p.time, p.value]));
  const out: Array<Point & { dir: 1 | -1 }> = [];
  let prevUpper = 0;
  let prevLower = 0;
  let dir: 1 | -1 = 1;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    const atr = atrMap.get(c.time);
    if (atr === undefined) continue;
    const hl2 = (c.high + c.low) / 2;
    let upper = hl2 + mult * atr;
    let lower = hl2 - mult * atr;
    const prevClose = i > 0 ? candles[i - 1]!.close : c.close;

    if (out.length > 0) {
      upper = upper < prevUpper || prevClose > prevUpper ? upper : prevUpper;
      lower = lower > prevLower || prevClose < prevLower ? lower : prevLower;
      if (dir === -1 && c.close > prevUpper) dir = 1;
      else if (dir === 1 && c.close < prevLower) dir = -1;
    }
    prevUpper = upper;
    prevLower = lower;
    out.push({ time: c.time, value: dir === 1 ? lower : upper, dir });
  }
  return out;
}

/** Parabolic SAR trend stop-and-reverse points. */
export function parabolicSar(candles: Candle[], step = 0.02, maxAf = 0.2): Point[] {
  if (candles.length < 3) return [];
  const out: Point[] = [];
  let bull = candles[1]!.close >= candles[0]!.close;
  let sar = bull ? candles[0]!.low : candles[0]!.high;
  let ep = bull ? candles[1]!.high : candles[1]!.low;
  let af = step;

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i]!;
    sar = sar + af * (ep - sar);
    if (bull) {
      if (c.low < sar) {
        bull = false;
        sar = ep;
        ep = c.low;
        af = step;
      } else if (c.high > ep) {
        ep = c.high;
        af = Math.min(maxAf, af + step);
      }
    } else {
      if (c.high > sar) {
        bull = true;
        sar = ep;
        ep = c.high;
        af = step;
      } else if (c.low < ep) {
        ep = c.low;
        af = Math.min(maxAf, af + step);
      }
    }
    out.push({ time: c.time, value: sar });
  }
  return out;
}

/** Ichimoku Cloud core lines (Tenkan-sen 9, Kijun-sen 26, Senkou Span A & B). */
export function ichimoku(candles: Candle[]) {
  const mid = (idx: number, len: number) => {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = Math.max(0, idx - len + 1); j <= idx; j++) {
      if (candles[j]!.high > hi) hi = candles[j]!.high;
      if (candles[j]!.low < lo) lo = candles[j]!.low;
    }
    return (hi + lo) / 2;
  };
  const tenkan: Point[] = [];
  const kijun: Point[] = [];
  const spanA: Point[] = [];
  const spanB: Point[] = [];
  for (let i = 0; i < candles.length; i++) {
    const t = candles[i]!.time;
    if (i >= 8) tenkan.push({ time: t, value: mid(i, 9) });
    if (i >= 25) {
      const k = mid(i, 26);
      kijun.push({ time: t, value: k });
      spanA.push({ time: t, value: (mid(i, 9) + k) / 2 });
    }
    if (i >= 51) spanB.push({ time: t, value: mid(i, 52) });
  }
  return { tenkan, kijun, spanA, spanB };
}

/** Keltner Channels (EMA20 ± 1.5×ATR14). */
export function keltner(candles: Candle[], period = 20, mult = 1.5) {
  const mid = ema(candles, period);
  const atrs = new Map(atrSeries(candles, 14).map((p) => [p.time, p.value]));
  const upper: Point[] = [];
  const lower: Point[] = [];
  for (const m of mid) {
    const a = atrs.get(m.time);
    if (a === undefined) continue;
    upper.push({ time: m.time, value: m.value + mult * a });
    lower.push({ time: m.time, value: m.value - mult * a });
  }
  return { upper, middle: mid, lower };
}

/** Donchian Channels (20-bar highest high / lowest low breakout bands). */
export function donchian(candles: Candle[], period = 20) {
  const upper: Point[] = [];
  const middle: Point[] = [];
  const lower: Point[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (candles[j]!.high > hi) hi = candles[j]!.high;
      if (candles[j]!.low < lo) lo = candles[j]!.low;
    }
    const t = candles[i]!.time;
    upper.push({ time: t, value: hi });
    lower.push({ time: t, value: lo });
    middle.push({ time: t, value: (hi + lo) / 2 });
  }
  return { upper, middle, lower };
}

/** VWAP with ±1σ Standard Deviation Bands. */
export function vwapBands(candles: Candle[]) {
  const vwapLine: Point[] = [];
  const upper: Point[] = [];
  const lower: Point[] = [];
  let cumPV = 0;
  let cumV = 0;
  let cumPV2 = 0;
  for (const c of candles) {
    const tp = (c.high + c.low + c.close) / 3;
    const v = Math.max(1, c.volume || 1);
    cumPV += tp * v;
    cumV += v;
    cumPV2 += tp * tp * v;
    const mean = cumPV / cumV;
    const variance = Math.max(0, cumPV2 / cumV - mean * mean);
    const sd = Math.sqrt(variance);
    vwapLine.push({ time: c.time, value: mean });
    upper.push({ time: c.time, value: mean + sd });
    lower.push({ time: c.time, value: mean - sd });
  }
  return { vwap: vwapLine, upper, lower };
}

/** Stochastic RSI (14) oscillator. */
export function stochRsi(candles: Candle[], period = 14) {
  const r = rsi(candles, period);
  if (r.length < period) return { k: [] as Point[], d: [] as Point[] };
  const rawK: Point[] = [];
  for (let i = period - 1; i < r.length; i++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (r[j]!.value < lo) lo = r[j]!.value;
      if (r[j]!.value > hi) hi = r[j]!.value;
    }
    const val = hi > lo ? ((r[i]!.value - lo) / (hi - lo)) * 100 : 50;
    rawK.push({ time: r[i]!.time, value: val });
  }
  const d: Point[] = [];
  for (let i = 2; i < rawK.length; i++) {
    d.push({
      time: rawK[i]!.time,
      value: (rawK[i]!.value + rawK[i - 1]!.value + rawK[i - 2]!.value) / 3,
    });
  }
  return { k: rawK, d };
}

/** Commodity Channel Index (CCI 20). */
export function cci(candles: Candle[], period = 20): Point[] {
  const tps = candles.map((c) => (c.high + c.low + c.close) / 3);
  const out: Point[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = tps.slice(i - period + 1, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const md = slice.reduce((a, b) => a + Math.abs(b - mean), 0) / period;
    out.push({ time: candles[i]!.time, value: md > 0 ? (tps[i]! - mean) / (0.015 * md) : 0 });
  }
  return out;
}

/** On-Balance Volume (OBV). */
export function obv(candles: Candle[]): Point[] {
  if (candles.length === 0) return [];
  const out: Point[] = [{ time: candles[0]!.time, value: 0 }];
  let acc = 0;
  for (let i = 1; i < candles.length; i++) {
    const v = candles[i]!.volume || 0;
    if (candles[i]!.close > candles[i - 1]!.close) acc += v;
    else if (candles[i]!.close < candles[i - 1]!.close) acc -= v;
    out.push({ time: candles[i]!.time, value: acc });
  }
  return out;
}

/** Money Flow Index (MFI 14 — volume-weighted RSI). */
export function mfi(candles: Candle[], period = 14): Point[] {
  if (candles.length <= period) return [];
  const pos: number[] = [];
  const neg: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const tp = (candles[i]!.high + candles[i]!.low + candles[i]!.close) / 3;
    const prevTp = (candles[i - 1]!.high + candles[i - 1]!.low + candles[i - 1]!.close) / 3;
    const mf = tp * (candles[i]!.volume || 1);
    pos.push(tp >= prevTp ? mf : 0);
    neg.push(tp < prevTp ? mf : 0);
  }
  const out: Point[] = [];
  for (let i = period - 1; i < pos.length; i++) {
    let pSum = 0;
    let nSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      pSum += pos[j]!;
      nSum += neg[j]!;
    }
    const ratio = nSum > 0 ? pSum / nSum : 100;
    out.push({ time: candles[i + 1]!.time, value: 100 - 100 / (1 + ratio) });
  }
  return out;
}

/** Cumulative Volume Delta (CVD — estimated aggressive buy vs sell pressure). */
export function cvd(candles: Candle[]): Point[] {
  let acc = 0;
  return candles.map((c) => {
    const range = Math.max(1e-9, c.high - c.low);
    const buyShare = (c.close - c.low) / range;
    const delta = (2 * buyShare - 1) * (c.volume || 0);
    acc += delta;
    return { time: c.time, value: acc };
  });
}

/** Previous Day High/Low (PDH/PDL), Classic Pivot Points, and Auto Fibonacci Retracement. */
export function computeLevelOverlays(candles: Candle[]) {
  if (candles.length < 2) return null;
  const prev = candles[candles.length - 2]!;
  const pdh = prev.high;
  const pdl = prev.low;
  const pdc = prev.close;
  const pivot = (pdh + pdl + pdc) / 3;
  const pivotR1 = 2 * pivot - pdl;
  const pivotS1 = 2 * pivot - pdh;

  const recent = candles.slice(-60);
  const swingHigh = Math.max(...recent.map((c) => c.high));
  const swingLow = Math.min(...recent.map((c) => c.low));
  const diff = swingHigh - swingLow;
  return {
    pdh,
    pdl,
    pivot,
    pivotR1,
    pivotS1,
    fib382: swingHigh - diff * 0.382,
    fib500: swingHigh - diff * 0.5,
    fib618: swingHigh - diff * 0.618,
  };
}

export { sma, ema };
