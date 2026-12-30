"use client";

import type { IChartApi, UTCTimestamp } from "lightweight-charts";
import { fmt, fmtBig, type Candle } from "../../lib/api";

export type ProDrawing =
  | { id: string; kind: "trendline"; t1: number; p1: number; t2: number; p2: number }
  | { id: string; kind: "fib"; t1: number; p1: number; t2: number; p2: number }
  | { id: string; kind: "rr"; t1: number; entry: number; t2: number; target: number; stop: number }
  | { id: string; kind: "measure"; t1: number; p1: number; t2: number; p2: number };

export type VolumeBucket = {
  priceMid: number;
  priceLow: number;
  priceHigh: number;
  buyVol: number;
  sellVol: number;
  totalVol: number;
  isPoc: boolean;
};

export function computeVolumeProfile(candles: Candle[], bins = 22): VolumeBucket[] {
  if (!candles || candles.length < 3) return [];
  let minP = Infinity;
  let maxP = -Infinity;
  for (const c of candles) {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
  }
  if (!isFinite(minP) || !isFinite(maxP) || maxP <= minP) return [];

  const step = (maxP - minP) / bins;
  const buckets: VolumeBucket[] = Array.from({ length: bins }, (_, idx) => {
    const priceLow = minP + idx * step;
    const priceHigh = priceLow + step;
    return {
      priceLow,
      priceHigh,
      priceMid: (priceLow + priceHigh) / 2,
      buyVol: 0,
      sellVol: 0,
      totalVol: 0,
      isPoc: false,
    };
  });

  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const idx = Math.max(0, Math.min(bins - 1, Math.floor((typical - minP) / step)));
    const vol = Math.max(0, c.volume || 0);
    const isBull = c.close >= c.open;
    const buyShare = isBull ? 0.65 : 0.35;
    buckets[idx]!.buyVol += vol * buyShare;
    buckets[idx]!.sellVol += vol * (1 - buyShare);
    buckets[idx]!.totalVol += vol;
  }

  let pocIdx = 0;
  let maxVol = -1;
  buckets.forEach((b, i) => {
    if (b.totalVol > maxVol) {
      maxVol = b.totalVol;
      pocIdx = i;
    }
  });
  if (maxVol > 0 && buckets[pocIdx]) {
    buckets[pocIdx]!.isPoc = true;
  }
  return buckets;
}

export default function ChartProOverlay({
  chart,
  mainSeries,
  containerWidth,
  containerHeight,
  showVolumeProfile,
  volumeBuckets,
  drawings,
  draftAnchor,
  hoverPoint,
  activeTool,
  viewTick,
  replayActive,
  replayPlaying,
  replaySpeed,
  replayIdx,
  totalCandles,
  onReplayTogglePlay,
  onReplayStep,
  onReplaySpeedChange,
  onReplayExit,
}: {
  chart: IChartApi | null;
  mainSeries: any;
  containerWidth: number;
  containerHeight: number;
  showVolumeProfile: boolean;
  volumeBuckets: VolumeBucket[];
  drawings: ProDrawing[];
  draftAnchor: { time: number; price: number } | null;
  hoverPoint: { time: number; price: number } | null;
  activeTool: string;
  viewTick: number;
  replayActive: boolean;
  replayPlaying: boolean;
  replaySpeed: 1 | 3 | 6;
  replayIdx: number;
  totalCandles: number;
  onReplayTogglePlay: () => void;
  onReplayStep: (delta: number) => void;
  onReplaySpeedChange: (spd: 1 | 3 | 6) => void;
  onReplayExit: () => void;
}) {
  // Reference viewTick so React re-computes coordinates whenever chart pans/zooms/stretches
  void viewTick;

  const priceToY = (p: number): number | null => {
    if (!mainSeries) return null;
    try {
      const y = mainSeries.priceToCoordinate(p);
      return typeof y === "number" && isFinite(y) ? y : null;
    } catch {
      return null;
    }
  };

  const timeToX = (t: number): number | null => {
    if (!chart) return null;
    try {
      const x = chart.timeScale().timeToCoordinate(t as UTCTimestamp);
      return typeof x === "number" && isFinite(x) ? x : null;
    } catch {
      return null;
    }
  };

  const maxBucketVol = Math.max(1, ...volumeBuckets.map((b) => b.totalVol));
  const rightAxisWidth = 72;
  const maxProfileBarPx = Math.min(135, Math.max(70, containerWidth * 0.16));

  // Build preview drawing while user is moving mouse after 1st click
  const previewDrawings: ProDrawing[] = [...drawings];
  if (draftAnchor && hoverPoint && ["trendline", "fib", "rr", "measure"].includes(activeTool)) {
    if (activeTool === "trendline") {
      previewDrawings.push({
        id: "__preview__",
        kind: "trendline",
        t1: draftAnchor.time,
        p1: draftAnchor.price,
        t2: hoverPoint.time,
        p2: hoverPoint.price,
      });
    } else if (activeTool === "fib") {
      previewDrawings.push({
        id: "__preview__",
        kind: "fib",
        t1: draftAnchor.time,
        p1: draftAnchor.price,
        t2: hoverPoint.time,
        p2: hoverPoint.price,
      });
    } else if (activeTool === "rr") {
      const diff = hoverPoint.price - draftAnchor.price;
      previewDrawings.push({
        id: "__preview__",
        kind: "rr",
        t1: draftAnchor.time,
        entry: draftAnchor.price,
        t2: hoverPoint.time,
        target: hoverPoint.price,
        stop: draftAnchor.price - diff * 0.5,
      });
    } else if (activeTool === "measure") {
      previewDrawings.push({
        id: "__preview__",
        kind: "measure",
        t1: draftAnchor.time,
        p1: draftAnchor.price,
        t2: hoverPoint.time,
        p2: hoverPoint.price,
      });
    }
  }

  return (
    <>
      {containerWidth > 0 && containerHeight > 0 && (
        <svg
          width={containerWidth}
          height={containerHeight}
          className="absolute inset-0 pointer-events-none z-10 overflow-hidden"
        >
          {/* 1. Right-Side Visible-Range Volume Profile (VRVP) + POC Line */}
          {showVolumeProfile &&
            volumeBuckets.map((b, idx) => {
              const yTop = priceToY(b.priceHigh);
              const yBot = priceToY(b.priceLow);
              const yMid = priceToY(b.priceMid);
              if (yTop === null || yBot === null || yMid === null) return null;
              const top = Math.min(yTop, yBot);
              const h = Math.max(2, Math.abs(yBot - yTop) - 1.5);
              if (top > containerHeight - 26 || top + h < 0) return null;
              const totalW = (b.totalVol / maxBucketVol) * maxProfileBarPx;
              const buyW = b.totalVol > 0 ? (b.buyVol / b.totalVol) * totalW : 0;
              const sellW = Math.max(0, totalW - buyW);
              const rightEdge = Math.max(80, containerWidth - rightAxisWidth);

              return (
                <g key={`vp-${idx}`}>
                  {b.isPoc && (
                    <>
                      <line
                        x1={46}
                        y1={yMid}
                        x2={rightEdge}
                        y2={yMid}
                        stroke="#F59E0B"
                        strokeWidth={1.3}
                        strokeDasharray="4 3"
                        opacity={0.85}
                      />
                      <rect
                        x={rightEdge - totalW - 44}
                        y={yMid - 8}
                        width={40}
                        height={15}
                        rx={4}
                        fill="rgba(245, 158, 11, 0.9)"
                      />
                      <text
                        x={rightEdge - totalW - 24}
                        y={yMid + 3}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={9}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="bold"
                      >
                        POC
                      </text>
                    </>
                  )}
                  {/* Sell portion */}
                  <rect
                    x={rightEdge - totalW}
                    y={top}
                    width={sellW}
                    height={h}
                    rx={1.5}
                    fill={b.isPoc ? "rgba(245, 158, 11, 0.48)" : "rgba(239, 68, 68, 0.30)"}
                  />
                  {/* Buy portion */}
                  <rect
                    x={rightEdge - buyW}
                    y={top}
                    width={buyW}
                    height={h}
                    rx={1.5}
                    fill={b.isPoc ? "rgba(245, 158, 11, 0.72)" : "rgba(16, 185, 129, 0.36)"}
                  />
                </g>
              );
            })}

          {/* 2. Pro Chart Markup Drawings (Trendlines, Fib Retracements, R:R Position Boxes, Shaded Ruler) */}
          {previewDrawings.map((d) => {
            if (d.kind === "trendline") {
              const x1 = timeToX(d.t1) ?? 90;
              const y1 = priceToY(d.p1);
              const x2 = timeToX(d.t2) ?? containerWidth - 110;
              const y2 = priceToY(d.p2);
              if (y1 === null || y2 === null) return null;
              return (
                <g key={d.id}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#38BDF8"
                    strokeWidth={2}
                    strokeDasharray={d.id === "__preview__" ? "4 3" : undefined}
                  />
                  <circle cx={x1} cy={y1} r={3.5} fill="#38BDF8" />
                  <circle cx={x2} cy={y2} r={3.5} fill="#38BDF8" />
                </g>
              );
            }

            if (d.kind === "fib") {
              const x1 = Math.min(timeToX(d.t1) ?? 90, timeToX(d.t2) ?? containerWidth - 120);
              const x2 = Math.max(
                x1 + 110,
                Math.max(timeToX(d.t1) ?? 90, timeToX(d.t2) ?? containerWidth - 120)
              );
              const levels: Array<{ r: number; col: string }> = [
                { r: 0, col: "#94A3B8" },
                { r: 0.382, col: "#38BDF8" },
                { r: 0.5, col: "#14B8A6" },
                { r: 0.618, col: "#F59E0B" },
                { r: 1, col: "#A855F7" },
              ];
              const yStart = priceToY(d.p1);
              const yEnd = priceToY(d.p2);
              if (yStart === null || yEnd === null) return null;
              return (
                <g key={d.id}>
                  <rect
                    x={x1}
                    y={Math.min(yStart, yEnd)}
                    width={Math.max(40, x2 - x1)}
                    height={Math.abs(yEnd - yStart)}
                    fill="rgba(20, 184, 166, 0.07)"
                  />
                  {levels.map((lv) => {
                    const price = d.p1 + (d.p2 - d.p1) * lv.r;
                    const y = priceToY(price);
                    if (y === null) return null;
                    return (
                      <g key={`${d.id}-${lv.r}`}>
                        <line
                          x1={x1}
                          y1={y}
                          x2={x2}
                          y2={y}
                          stroke={lv.col}
                          strokeWidth={1.2}
                          strokeDasharray="3 2"
                        />
                        <text
                          x={x1 + 4}
                          y={y - 3}
                          fill={lv.col}
                          fontSize={9.5}
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="600"
                        >
                          {(lv.r * 100).toFixed(1)}% ({fmt(price)})
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            }

            if (d.kind === "rr") {
              const rawX1 = timeToX(d.t1) ?? 110;
              const rawX2 = timeToX(d.t2) ?? rawX1 + 160;
              const x1 = Math.min(rawX1, rawX2);
              const w = Math.max(120, Math.abs(rawX2 - rawX1));
              const yEntry = priceToY(d.entry);
              const yTarget = priceToY(d.target);
              const yStop = priceToY(d.stop);
              if (yEntry === null || yTarget === null || yStop === null) return null;
              const risk = Math.abs(d.entry - d.stop) || 1e-6;
              const reward = Math.abs(d.target - d.entry);
              const rr = (reward / risk).toFixed(2);
              const isLong = d.target >= d.entry;
              return (
                <g key={d.id}>
                  {/* Target Profit Zone */}
                  <rect
                    x={x1}
                    y={Math.min(yEntry, yTarget)}
                    width={w}
                    height={Math.max(2, Math.abs(yTarget - yEntry))}
                    fill="rgba(16, 185, 129, 0.18)"
                    stroke="rgba(16, 185, 129, 0.65)"
                    strokeWidth={1}
                  />
                  {/* Stop Risk Zone */}
                  <rect
                    x={x1}
                    y={Math.min(yEntry, yStop)}
                    width={w}
                    height={Math.max(2, Math.abs(yStop - yEntry))}
                    fill="rgba(239, 68, 68, 0.18)"
                    stroke="rgba(239, 68, 68, 0.65)"
                    strokeWidth={1}
                  />
                  {/* Entry Line */}
                  <line x1={x1} y1={yEntry} x2={x1 + w} y2={yEntry} stroke="#F8FAFC" strokeWidth={1.5} />
                  <rect x={x1 + 6} y={yEntry - 9} width={116} height={17} rx={4} fill="rgba(15, 23, 42, 0.88)" />
                  <text
                    x={x1 + 64}
                    y={yEntry + 3}
                    textAnchor="middle"
                    fill="#34D399"
                    fontSize={9.5}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="bold"
                  >
                    {isLong ? "LONG" : "SHORT"} · {rr}R
                  </text>
                </g>
              );
            }

            if (d.kind === "measure") {
              const rawX1 = timeToX(d.t1) ?? containerWidth * 0.35;
              const rawX2 = timeToX(d.t2) ?? containerWidth * 0.65;
              const x1 = Math.min(rawX1, rawX2);
              const w = Math.max(130, Math.abs(rawX2 - rawX1));
              const y1 = priceToY(d.p1);
              const y2 = priceToY(d.p2);
              if (y1 === null || y2 === null) return null;
              const delta = d.p2 - d.p1;
              const pct = d.p1 !== 0 ? (delta / d.p1) * 100 : 0;
              const isUp = delta >= 0;
              const stroke = isUp ? "#10B981" : "#EF4444";
              const fill = isUp ? "rgba(16, 185, 129, 0.16)" : "rgba(239, 68, 68, 0.16)";
              const top = Math.min(y1, y2);
              const h = Math.max(4, Math.abs(y2 - y1));
              return (
                <g key={d.id}>
                  <rect
                    x={x1}
                    y={top}
                    width={w}
                    height={h}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={1.3}
                    strokeDasharray="4 3"
                  />
                  <rect
                    x={x1 + w / 2 - 74}
                    y={top + h / 2 - 11}
                    width={148}
                    height={22}
                    rx={6}
                    fill="rgba(15, 23, 42, 0.92)"
                    stroke={stroke}
                    strokeWidth={1}
                  />
                  <text
                    x={x1 + w / 2}
                    y={top + h / 2 + 3.5}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="bold"
                  >
                    {delta >= 0 ? "+" : ""}
                    {fmt(delta)} ({pct >= 0 ? "+" : ""}
                    {pct.toFixed(2)}%)
                  </text>
                </g>
              );
            }

            return null;
          })}
        </svg>
      )}

      {/* 3. Interactive Candle-by-Candle Bar Replay Deck */}
      {replayActive && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-3 right-24 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--panel)]/95 backdrop-blur-md border border-[var(--amber)] shadow-xl text-[11px] font-mono"
        >
          <span className="px-1.5 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-bold text-[10px]">
            REPLAY
          </span>
          <button
            type="button"
            onClick={() => onReplayStep(-10)}
            title="Rewind 10 bars"
            className="px-1.5 py-0.5 rounded hover:bg-[var(--panel-2)] text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
          >
            «10
          </button>
          <button
            type="button"
            onClick={onReplayTogglePlay}
            title="Play / Pause historical bar replay"
            className="px-2.5 py-0.5 rounded-full bg-[var(--amber)] text-white font-bold cursor-pointer"
          >
            {replayPlaying ? "⏸ Pause" : "▶ Play"}
          </button>
          <button
            type="button"
            onClick={() => onReplayStep(1)}
            title="Step forward 1 candle"
            className="px-2 py-0.5 rounded bg-[var(--panel-2)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--amber)] cursor-pointer"
          >
            +1 →
          </button>
          <div className="inline-flex items-center gap-0.5 px-1">
            {([1, 3, 6] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onReplaySpeedChange(spd)}
                className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                  replaySpeed === spd
                    ? "bg-[var(--amber-soft)] text-[var(--amber)] font-bold"
                    : "text-[var(--text-dim)] hover:text-[var(--text)]"
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
          <span className="text-[10px] text-[var(--text-dim)]">
            {replayIdx + 1}/{fmtBig(totalCandles)}
          </span>
          <button
            type="button"
            onClick={onReplayExit}
            title="Exit Bar Replay & return to live feed"
            className="ml-0.5 px-1.5 py-0.5 rounded text-[var(--down)] hover:bg-[var(--down-soft)] cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
}
