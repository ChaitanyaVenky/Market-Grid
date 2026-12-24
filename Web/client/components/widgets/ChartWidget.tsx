"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  HistogramSeries,
  AreaSeries,
  BarSeries,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { apiGet, fmt, fmtBig, type Candle } from "../../lib/api";
import { sma, ema, vwap, rsi, macd, bollinger, type Point } from "../../lib/indicators";
import { toHeikinAshi, analyzeKeyLevels } from "@openterminal/shared";
import { useWidgetSymbol, type WidgetInstance } from "../../store/terminal";

const RANGES = ["1D", "5D", "1M", "6M", "YTD", "1Y", "5Y", "MAX"] as const;
const CHART_TYPES = ["candles", "heikinAshi", "hollow", "bars", "line", "area"] as const;
const CHART_TYPE_LABELS: Record<(typeof CHART_TYPES)[number], string> = {
  candles: "Candles",
  heikinAshi: "Heikin Ashi",
  hollow: "Hollow",
  bars: "Bars",
  line: "Line",
  area: "Area",
};
const INDICATORS = ["SMA20", "SMA50", "SMA200", "EMA20", "VWAP", "BOLL", "SR", "FVG", "RSI", "MACD"] as const;

type Range = (typeof RANGES)[number];
type ChartType = (typeof CHART_TYPES)[number];
type Indicator = (typeof INDICATORS)[number];

const ts = (t: number) => t as UTCTimestamp;
const toMap = (pts: Point[]) => new Map(pts.map((p) => [p.time, p.value]));

const INDICATOR_COLOR: Record<string, string> = {
  SMA20: "#14B8A6",
  SMA50: "#F59E0B",
  SMA200: "#A78BFA",
  EMA20: "#38BDF8",
  VWAP: "#10B981",
  RSI: "#14B8A6",
  BOLL: "#818CF8",
  SR: "#F59E0B",
  FVG: "#22D3EE",
  MACD: "#14B8A6",
};

export default function ChartWidget({ widget }: { widget: WidgetInstance }) {
  const symbol = useWidgetSymbol(widget);
  const [range, setRange] = useState<Range>("6M");
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [active, setActive] = useState<Set<Indicator>>(new Set(["SMA20", "SR"]));
  const [legend, setLegend] = useState<Candle | null>(null);
  const [isLight, setIsLight] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const syncTheme = () => setIsLight(document.documentElement.classList.contains("light"));
    syncTheme();
    window.addEventListener("mg-theme-change", syncTheme);
    return () => window.removeEventListener("mg-theme-change", syncTheme);
  }, []);

  const { data: candles, error } = useQuery({
    queryKey: ["history", symbol, range],
    queryFn: () => apiGet<Candle[]>(`/api/history/${encodeURIComponent(symbol)}?range=${range}`),
    refetchInterval: range === "1D" ? 8_000 : 60_000,
  });

  const byTime = useMemo(() => {
    const m = new Map<number, Candle>();
    for (const c of candles ?? []) m.set(c.time, c);
    return m;
  }, [candles]);

  const keyLevels = useMemo(() => {
    if (!candles || candles.length < 5) return null;
    if (!active.has("SR") && !active.has("FVG")) return null;
    return analyzeKeyLevels(candles);
  }, [candles, active]);

  const indicatorData = useMemo(() => {
    if (!candles || candles.length === 0) return null;
    return {
      SMA20: active.has("SMA20") ? sma(candles, 20) : null,
      SMA50: active.has("SMA50") ? sma(candles, 50) : null,
      SMA200: active.has("SMA200") ? sma(candles, 200) : null,
      EMA20: active.has("EMA20") ? ema(candles, 20) : null,
      VWAP: active.has("VWAP") ? vwap(candles) : null,
      RSI: active.has("RSI") ? rsi(candles) : null,
      BOLL: active.has("BOLL") ? bollinger(candles) : null,
      MACD: active.has("MACD") ? macd(candles) : null,
    };
  }, [candles, active]);

  const indicatorMaps = useMemo(() => {
    const maps: Record<string, Map<number, number>> = {};
    if (!indicatorData) return maps;
    if (indicatorData.SMA20) maps.SMA20 = toMap(indicatorData.SMA20);
    if (indicatorData.SMA50) maps.SMA50 = toMap(indicatorData.SMA50);
    if (indicatorData.SMA200) maps.SMA200 = toMap(indicatorData.SMA200);
    if (indicatorData.EMA20) maps.EMA20 = toMap(indicatorData.EMA20);
    if (indicatorData.VWAP) maps.VWAP = toMap(indicatorData.VWAP);
    if (indicatorData.RSI) maps.RSI = toMap(indicatorData.RSI);
    if (indicatorData.BOLL) {
      maps.BOLL_U = toMap(indicatorData.BOLL.upper);
      maps.BOLL_M = toMap(indicatorData.BOLL.middle);
      maps.BOLL_L = toMap(indicatorData.BOLL.lower);
    }
    if (indicatorData.MACD) {
      maps.MACD_M = toMap(indicatorData.MACD.macd);
      maps.MACD_S = toMap(indicatorData.MACD.signal);
      maps.MACD_H = toMap(indicatorData.MACD.histogram);
    }
    return maps;
  }, [indicatorData]);

  const indicatorRows = useMemo(() => {
    if (!legend) return [];
    const t = legend.time;
    const get = (key: string) => indicatorMaps[key]?.get(t);
    const rows: Array<{ label: string; value: string; color: string }> = [];
    for (const key of ["SMA20", "SMA50", "SMA200", "EMA20", "VWAP"] as const) {
      const v = get(key);
      if (v !== undefined) rows.push({ label: key, value: fmt(v), color: INDICATOR_COLOR[key] });
    }
    const rsiV = get("RSI");
    if (rsiV !== undefined) rows.push({ label: "RSI", value: fmt(rsiV, 1), color: INDICATOR_COLOR.RSI });
    const bollM = get("BOLL_M");
    if (bollM !== undefined) {
      rows.push({
        label: "BOLL",
        value: `${fmt(get("BOLL_U"))} / ${fmt(bollM)} / ${fmt(get("BOLL_L"))}`,
        color: INDICATOR_COLOR.BOLL,
      });
    }
    const macdM = get("MACD_M");
    if (macdM !== undefined) {
      rows.push({
        label: "MACD",
        value: `${fmt(macdM, 2)} / ${fmt(get("MACD_S"), 2)} / ${fmt(get("MACD_H"), 2)}`,
        color: INDICATOR_COLOR.MACD,
      });
    }
    return rows;
  }, [legend, indicatorMaps]);

  useEffect(() => {
    setLegend(candles && candles.length > 0 ? candles[candles.length - 1] : null);
  }, [candles]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !candles || candles.length === 0) return;

    const chart = createChart(el, {
      layout: {
        background: { color: isLight ? "#FFFFFF" : "#0D111A" },
        textColor: isLight ? "#475569" : "#94A3B8",
        fontSize: 11,
        fontFamily: "JetBrains Mono, monospace",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: isLight ? "rgba(226, 232, 240, 0.85)" : "rgba(34, 41, 58, 0.55)" },
        horzLines: { color: isLight ? "rgba(226, 232, 240, 0.85)" : "rgba(34, 41, 58, 0.55)" },
      },
      crosshair: {
        mode: 0,
        vertLine: { color: "rgba(20, 184, 166, 0.45)", labelBackgroundColor: isLight ? "#0F172A" : "#171C2B" },
        horzLine: { color: "rgba(20, 184, 166, 0.45)", labelBackgroundColor: isLight ? "#0F172A" : "#171C2B" },
      },
      timeScale: { borderColor: isLight ? "#E2E8F0" : "#22293A", timeVisible: range === "1D" || range === "5D" },
      rightPriceScale: { borderColor: isLight ? "#E2E8F0" : "#22293A" },
      autoSize: true,
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true },
    });
    chartRef.current = chart;

    const upColor = isLight ? "#059669" : "#10B981";
    const downColor = isLight ? "#DC2626" : "#EF4444";

    const displayCandles = chartType === "heikinAshi" ? toHeikinAshi(candles) : candles;

    let mainSeries: ReturnType<typeof chart.addSeries> | null = null;

    if (chartType === "candles" || chartType === "heikinAshi" || chartType === "hollow") {
      const s = chart.addSeries(CandlestickSeries, {
        upColor: chartType === "hollow" ? "transparent" : upColor,
        downColor,
        borderUpColor: upColor,
        borderDownColor: downColor,
        wickUpColor: upColor,
        wickDownColor: downColor,
      });
      s.setData(displayCandles.map((c) => ({ time: ts(c.time), open: c.open, high: c.high, low: c.low, close: c.close })));
      mainSeries = s;
    } else if (chartType === "bars") {
      const s = chart.addSeries(BarSeries, { upColor, downColor });
      s.setData(candles.map((c) => ({ time: ts(c.time), open: c.open, high: c.high, low: c.low, close: c.close })));
      mainSeries = s;
    } else if (chartType === "line") {
      const s = chart.addSeries(LineSeries, { color: "#14B8A6", lineWidth: 2 });
      s.setData(candles.map((c) => ({ time: ts(c.time), value: c.close })));
      mainSeries = s;
    } else {
      const s = chart.addSeries(AreaSeries, {
        lineColor: "#14B8A6",
        lineWidth: 2,
        topColor: "rgba(20, 184, 166, 0.25)",
        bottomColor: "rgba(20, 184, 166, 0.0)",
      });
      s.setData(candles.map((c) => ({ time: ts(c.time), value: c.close })));
      mainSeries = s;
    }

    if (mainSeries && keyLevels) {
      if (active.has("SR")) {
        mainSeries.createPriceLine({
          price: keyLevels.resistance,
          color: "rgba(239, 68, 68, 0.72)",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: "R1",
        });
        mainSeries.createPriceLine({
          price: keyLevels.support,
          color: "rgba(16, 185, 129, 0.72)",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: "S1",
        });
      }
      if (active.has("FVG") && keyLevels.fvgZones.length > 0) {
        const latestFvg = keyLevels.fvgZones[keyLevels.fvgZones.length - 1];
        const fvgColor = latestFvg.type === "BULL" ? "rgba(20, 184, 166, 0.7)" : "rgba(245, 158, 11, 0.7)";
        mainSeries.createPriceLine({
          price: latestFvg.top,
          color: fvgColor,
          lineWidth: 1,
          lineStyle: 3,
          axisLabelVisible: false,
          title: `FVG ${latestFvg.type === "BULL" ? "↑" : "↓"}`,
        });
        mainSeries.createPriceLine({
          price: latestFvg.bottom,
          color: fvgColor,
          lineWidth: 1,
          lineStyle: 3,
          axisLabelVisible: false,
          title: "",
        });
      }
    }

    const vol = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" } });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    vol.setData(
      candles.map((c) => ({
        time: ts(c.time),
        value: c.volume,
        color: c.close >= c.open ? "rgba(16, 185, 129, 0.24)" : "rgba(239, 68, 68, 0.24)",
      }))
    );

    const overlay = (points: Point[], color: string) =>
      chart
        .addSeries(LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false })
        .setData(points.map((p) => ({ time: ts(p.time), value: p.value })));

    if (indicatorData?.SMA20) overlay(indicatorData.SMA20, INDICATOR_COLOR.SMA20);
    if (indicatorData?.SMA50) overlay(indicatorData.SMA50, INDICATOR_COLOR.SMA50);
    if (indicatorData?.SMA200) overlay(indicatorData.SMA200, INDICATOR_COLOR.SMA200);
    if (indicatorData?.EMA20) overlay(indicatorData.EMA20, INDICATOR_COLOR.EMA20);
    if (indicatorData?.VWAP) overlay(indicatorData.VWAP, INDICATOR_COLOR.VWAP);
    if (indicatorData?.BOLL) {
      overlay(indicatorData.BOLL.upper, "rgba(245, 176, 65, 0.45)");
      overlay(indicatorData.BOLL.middle, "rgba(245, 176, 65, 0.8)");
      overlay(indicatorData.BOLL.lower, "rgba(245, 176, 65, 0.45)");
    }

    let paneIdx = 1;
    if (indicatorData?.RSI) {
      const s = chart.addSeries(LineSeries, { color: INDICATOR_COLOR.RSI, lineWidth: 1 }, paneIdx++);
      s.setData(indicatorData.RSI.map((p) => ({ time: ts(p.time), value: p.value })));
    }
    if (indicatorData?.MACD) {
      const m = indicatorData.MACD;
      const pane = paneIdx++;
      chart.addSeries(HistogramSeries, { color: "#38BDF8" }, pane).setData(
        m.histogram.map((p) => ({
          time: ts(p.time),
          value: p.value,
          color: p.value >= 0 ? "rgba(16, 227, 160, 0.55)" : "rgba(255, 82, 102, 0.55)",
        }))
      );
      chart.addSeries(LineSeries, { color: "#F5B041", lineWidth: 1 }, pane).setData(
        m.macd.map((p) => ({ time: ts(p.time), value: p.value }))
      );
      chart.addSeries(LineSeries, { color: "#F8FAFC", lineWidth: 1 }, pane).setData(
        m.signal.map((p) => ({ time: ts(p.time), value: p.value }))
      );
    }

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setLegend(candles[candles.length - 1]);
        return;
      }
      const hit = byTime.get(param.time as number);
      if (hit) setLegend(hit);
    });

    chart.timeScale().fitContent();
    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, chartType, indicatorData, keyLevels, active, range, byTime, isLight]);

  const zoomChart = (factor: number) => {
    const tsApi = chartRef.current?.timeScale();
    if (!tsApi) return;
    const rangeObj = tsApi.getVisibleLogicalRange();
    if (!rangeObj) return;
    const span = rangeObj.to - rangeObj.from;
    const center = (rangeObj.from + rangeObj.to) / 2;
    const nextSpan = Math.max(10, span * factor);
    tsApi.setVisibleLogicalRange({ from: center - nextSpan / 2, to: center + nextSpan / 2 });
  };

  const resetZoom = () => {
    chartRef.current?.timeScale().fitContent();
  };

  const toggleIndicator = (ind: Indicator) =>
    setActive((prev) => {
      const next = new Set(prev);
      if (next.has(ind)) next.delete(ind);
      else next.add(ind);
      return next;
    });

  return (
    <div className="flex flex-col h-full">
      {/* Structured Modern Toolbar */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--border)] bg-[var(--panel)]/60 flex-wrap shrink-0">
        {/* Segmented Timeframe Control */}
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-2.5 py-1 rounded-md text-[11.5px] font-mono font-semibold transition-all cursor-pointer ${
                range === r
                  ? "bg-[var(--amber)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {/* Chart Type Selector */}
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
          {CHART_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setChartType(t)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                chartType === t
                  ? "bg-[var(--panel-2)] text-[var(--amber)] font-semibold"
                  : "text-[var(--text-dim)] hover:text-[var(--text)]"
              }`}
            >
              {CHART_TYPE_LABELS[t]}
            </button>
          ))}
        </div>

        {/* Indicator Chips */}
        <div className="flex items-center gap-1 flex-wrap ml-auto">
          {INDICATORS.map((ind) => {
            const isOn = active.has(ind);
            return (
              <button
                key={ind}
                onClick={() => toggleIndicator(ind)}
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-medium border transition-all cursor-pointer ${
                  isOn
                    ? "bg-[var(--accent-blue-soft)] border-[var(--accent-blue)]/40 text-[var(--accent-blue)]"
                    : "bg-transparent border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)] hover:border-[var(--border-bright)]"
                }`}
              >
                {ind}
              </button>
            );
          })}
        </div>
      </div>

      {error && <div className="p-3 down text-xs">Error: {(error as Error).message}</div>}

      <div className="relative flex-1 min-h-0 bg-[var(--chart-bg)]">
        {legend && (
          <div className="absolute top-2.5 left-2.5 z-10 flex flex-col gap-0.5 text-[11px] font-mono pointer-events-none bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--border)] px-2.5 py-1.5 rounded-xl max-w-[calc(100%-78px)]">
            <div className="flex gap-3 flex-wrap">
              <span className="text-[var(--text-dim)]">O <span className="text-[var(--text)]">{fmt(legend.open)}</span></span>
              <span className="text-[var(--text-dim)]">H <span className="up">{fmt(legend.high)}</span></span>
              <span className="text-[var(--text-dim)]">L <span className="down">{fmt(legend.low)}</span></span>
              <span className="text-[var(--text-dim)]">
                C <span className={legend.close >= legend.open ? "up font-semibold" : "down font-semibold"}>{fmt(legend.close)}</span>
              </span>
              <span className="text-[var(--text-dim)]">Vol <span className="text-[var(--accent-blue)]">{fmtBig(legend.volume)}</span></span>
            </div>
            {indicatorRows.length > 0 && (
              <div className="flex gap-3 flex-wrap text-[10.5px]">
                {indicatorRows.map((r) => (
                  <span key={r.label} className="text-[var(--text-dim)]">
                    {r.label} <span style={{ color: r.color }}>{r.value}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
        <div ref={containerRef} className="w-full h-full" />

        {/* Floating Zoom & Fit Pill */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--border)] shadow-sm">
          <button
            type="button"
            onClick={() => zoomChart(1.3)}
            title="Zoom out"
            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--panel-2)] text-sm font-mono cursor-pointer"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => zoomChart(0.75)}
            title="Zoom in"
            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--panel-2)] text-sm font-mono cursor-pointer"
          >
            +
          </button>
          <div className="w-px h-3.5 bg-[var(--border)] mx-0.5" />
          <button
            type="button"
            onClick={resetZoom}
            title="Fit all candles"
            className="px-2 h-6 rounded-full text-[10.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--amber)] hover:bg-[var(--panel-2)] transition-colors cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
