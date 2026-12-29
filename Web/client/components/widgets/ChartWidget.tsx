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
import { apiGet, fmt, fmtBig, type Candle, type Quote } from "../../lib/api";
import { sma, ema, vwap, rsi, macd, bollinger, type Point } from "../../lib/indicators";
import {
  atrSeries,
  cci,
  computeLevelOverlays,
  cvd,
  donchian,
  hma,
  ichimoku,
  keltner,
  mfi,
  obv,
  parabolicSar,
  stochRsi,
  supertrend,
  vwapBands,
} from "../../lib/proIndicators";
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

type IndicatorId =
  | "SMA20" | "SMA50" | "SMA200" | "EMA9" | "EMA20" | "EMA50" | "HMA20"
  | "SUPERTREND" | "PSAR" | "ICHIMOKU"
  | "BOLL" | "KELTNER" | "DONCHIAN" | "ATR"
  | "VWAP" | "VWAP_BANDS" | "OBV" | "MFI" | "CVD"
  | "RSI" | "STOCH_RSI" | "MACD" | "CCI"
  | "SR" | "FVG" | "PDH_PDL" | "PIVOTS" | "FIB";

const INDICATOR_CATALOG: Array<{ id: IndicatorId; label: string; category: string; desc: string; color: string }> = [
  { id: "SMA20", label: "SMA 20", category: "Moving Averages", desc: "20-bar Simple Moving Average", color: "#14B8A6" },
  { id: "SMA50", label: "SMA 50", category: "Moving Averages", desc: "50-bar Simple Moving Average", color: "#F59E0B" },
  { id: "SMA200", label: "SMA 200", category: "Moving Averages", desc: "200-bar Long-Term Trend MA", color: "#A78BFA" },
  { id: "EMA9", label: "EMA 9", category: "Moving Averages", desc: "Fast 9-bar Exponential MA", color: "#34D399" },
  { id: "EMA20", label: "EMA 20", category: "Moving Averages", desc: "20-bar Exponential MA", color: "#38BDF8" },
  { id: "EMA50", label: "EMA 50", category: "Moving Averages", desc: "50-bar Institutional Trend EMA", color: "#FB923C" },
  { id: "HMA20", label: "Hull MA 20", category: "Moving Averages", desc: "Low-lag Hull Moving Average", color: "#F472B6" },
  { id: "SUPERTREND", label: "SuperTrend", category: "Trend", desc: "ATR adaptive trend trailing stop", color: "#10B981" },
  { id: "PSAR", label: "Parabolic SAR", category: "Trend", desc: "Stop-and-reverse trend dots", color: "#FBBF24" },
  { id: "ICHIMOKU", label: "Ichimoku Cloud", category: "Trend", desc: "Tenkan, Kijun & Cloud spans", color: "#60A5FA" },
  { id: "BOLL", label: "Bollinger Bands", category: "Volatility", desc: "20-bar ±2σ volatility envelope", color: "#818CF8" },
  { id: "KELTNER", label: "Keltner Channels", category: "Volatility", desc: "EMA20 ± 1.5×ATR volatility channels", color: "#2DD4BF" },
  { id: "DONCHIAN", label: "Donchian Channels", category: "Volatility", desc: "20-bar breakout high/low bands", color: "#C084FC" },
  { id: "ATR", label: "ATR (14)", category: "Volatility", desc: "Average True Range volatility pane", color: "#F59E0B" },
  { id: "VWAP", label: "VWAP", category: "Volume", desc: "Volume Weighted Average Price", color: "#10B981" },
  { id: "VWAP_BANDS", label: "VWAP Bands (±1σ)", category: "Volume", desc: "VWAP with upper/lower std dev", color: "#22D3EE" },
  { id: "OBV", label: "OBV", category: "Volume", desc: "On-Balance Volume flow pane", color: "#38BDF8" },
  { id: "MFI", label: "MFI (14)", category: "Volume", desc: "Money Flow Index (volume RSI)", color: "#A78BFA" },
  { id: "CVD", label: "Volume Delta (CVD)", category: "Volume", desc: "Cumulative buy vs sell pressure", color: "#14B8A6" },
  { id: "RSI", label: "RSI (14)", category: "Oscillators", desc: "Relative Strength Index (30/70)", color: "#14B8A6" },
  { id: "STOCH_RSI", label: "Stochastic RSI", category: "Oscillators", desc: "Fast overbought/oversold momentum", color: "#F472B6" },
  { id: "MACD", label: "MACD", category: "Oscillators", desc: "MACD line, Signal & Histogram", color: "#38BDF8" },
  { id: "CCI", label: "CCI (20)", category: "Oscillators", desc: "Commodity Channel Index", color: "#FBBF24" },
  { id: "SR", label: "Auto S/R", category: "Smart Money & Levels", desc: "20-bar Support & Resistance lines", color: "#F59E0B" },
  { id: "PDH_PDL", label: "PDH / PDL (2-Line)", category: "Smart Money & Levels", desc: "Prev Day High & Low strategy lines", color: "#FB7185" },
  { id: "FVG", label: "Fair Value Gaps", category: "Smart Money & Levels", desc: "3-candle Smart Money FVG zones", color: "#22D3EE" },
  { id: "PIVOTS", label: "Pivot Points", category: "Smart Money & Levels", desc: "Classic Pivot P, R1, S1 levels", color: "#A78BFA" },
  { id: "FIB", label: "Auto Fibonacci", category: "Smart Money & Levels", desc: "0.382 / 0.5 / 0.618 retracements", color: "#FBBF24" },
];

const QUICK_CHIPS: IndicatorId[] = ["SMA20", "EMA50", "SUPERTREND", "VWAP", "SR", "PDH_PDL", "FVG", "RSI"];

type Range = (typeof RANGES)[number];
type ChartType = (typeof CHART_TYPES)[number];

const ts = (t: number) => t as UTCTimestamp;
const toMap = (pts: Point[]) => new Map(pts.map((p) => [p.time, p.value]));

const CRYPTO_WS_MAP: Record<string, string> = {
  BTC: "btcusdt", "BTC-USD": "btcusdt", BTCUSDT: "btcusdt",
  ETH: "ethusdt", "ETH-USD": "ethusdt", ETHUSDT: "ethusdt",
  SOL: "solusdt", "SOL-USD": "solusdt", SOLUSDT: "solusdt",
  BNB: "bnbusdt", "BNB-USD": "bnbusdt", XRP: "xrpusdt", "XRP-USD": "xrpusdt",
  DOGE: "dogeusdt", "DOGE-USD": "dogeusdt", ADA: "adausdt", "ADA-USD": "adausdt",
};

export default function ChartWidget({ widget }: { widget: WidgetInstance }) {
  const symbol = useWidgetSymbol(widget);
  const [range, setRange] = useState<Range>("6M");
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [active, setActive] = useState<Set<IndicatorId>>(new Set(["SMA20", "SR", "PDH_PDL"]));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [legend, setLegend] = useState<Candle | null>(null);
  const [isLight, setIsLight] = useState(false);
  const [liveStatus, setLiveStatus] = useState<"ws" | "poll" | "idle">("poll");
  const [liveTickPrice, setLiveTickPrice] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<any>(null);
  const lastCandleRef = useRef<Candle | null>(null);

  useEffect(() => {
    const syncTheme = () => setIsLight(document.documentElement.classList.contains("light"));
    syncTheme();
    window.addEventListener("mg-theme-change", syncTheme);
    return () => window.removeEventListener("mg-theme-change", syncTheme);
  }, []);

  const { data: candles, error } = useQuery({
    queryKey: ["history", symbol, range],
    queryFn: () => apiGet<Candle[]>(`/api/history/${encodeURIComponent(symbol)}?range=${range}`),
    refetchInterval: range === "1D" ? 8_000 : 30_000,
  });

  // Live 3-second quote sync so stocks & indices tick live on the chart
  const wsPair = CRYPTO_WS_MAP[symbol.toUpperCase()];
  const { data: liveQuote } = useQuery({
    queryKey: ["chart-live-quote", symbol],
    queryFn: async () => (await apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(symbol)}`))[0],
    refetchInterval: wsPair ? 15_000 : 3_000,
    enabled: Boolean(symbol),
  });

  // Direct Binance WebSocket for 1-second real-time crypto ticking (matching HeatCharting)
  useEffect(() => {
    if (!wsPair) {
      setLiveStatus("poll");
      return;
    }
    let closed = false;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`wss://stream.binance.com:9443/ws/${wsPair}@kline_1m`);
      ws.onopen = () => { if (!closed) setLiveStatus("ws"); };
      ws.onmessage = (ev) => {
        if (closed) return;
        try {
          const msg = JSON.parse(ev.data);
          const k = msg?.k;
          if (!k) return;
          const liveClose = Number(k.c);
          if (!isFinite(liveClose) || liveClose <= 0) return;
          setLiveTickPrice(liveClose);
          const last = lastCandleRef.current;
          const series = mainSeriesRef.current;
          if (last && series) {
            const updated: Candle = {
              ...last,
              close: liveClose,
              high: Math.max(last.high, liveClose),
              low: Math.min(last.low, liveClose),
              volume: last.volume + (Number(k.v) || 0) * 0.01,
            };
            lastCandleRef.current = updated;
            if (chartType === "line" || chartType === "area") {
              series.update({ time: ts(updated.time), value: updated.close });
            } else {
              series.update({
                time: ts(updated.time),
                open: updated.open,
                high: updated.high,
                low: updated.low,
                close: updated.close,
              });
            }
            setLegend(updated);
          }
        } catch {
          // ignore malformed tick
        }
      };
      ws.onerror = () => { if (!closed) setLiveStatus("poll"); };
    } catch {
      setLiveStatus("poll");
    }
    return () => {
      closed = true;
      try { ws?.close(); } catch { /* ignore */ }
    };
  }, [wsPair, chartType]);

  // Apply 3-second polled quote updates to the latest candle for NSE/BSE/US stocks
  useEffect(() => {
    if (wsPair || !liveQuote?.price || liveQuote.price <= 0) return;
    setLiveTickPrice(liveQuote.price);
    const last = lastCandleRef.current;
    const series = mainSeriesRef.current;
    if (!last || !series) return;
    const updated: Candle = {
      ...last,
      close: liveQuote.price,
      high: Math.max(last.high, liveQuote.price),
      low: Math.min(last.low, liveQuote.price),
    };
    lastCandleRef.current = updated;
    try {
      if (chartType === "line" || chartType === "area") {
        series.update({ time: ts(updated.time), value: updated.close });
      } else {
        series.update({
          time: ts(updated.time),
          open: updated.open,
          high: updated.high,
          low: updated.low,
          close: updated.close,
        });
      }
      setLegend(updated);
    } catch {
      // chart may be rebuilding
    }
  }, [liveQuote?.price, wsPair, chartType]);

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

  const levelOverlays = useMemo(() => {
    if (!candles || candles.length < 2) return null;
    if (!active.has("PDH_PDL") && !active.has("PIVOTS") && !active.has("FIB")) return null;
    return computeLevelOverlays(candles);
  }, [candles, active]);

  const indicatorData = useMemo(() => {
    if (!candles || candles.length === 0) return null;
    return {
      SMA20: active.has("SMA20") ? sma(candles, 20) : null,
      SMA50: active.has("SMA50") ? sma(candles, 50) : null,
      SMA200: active.has("SMA200") ? sma(candles, 200) : null,
      EMA9: active.has("EMA9") ? ema(candles, 9) : null,
      EMA20: active.has("EMA20") ? ema(candles, 20) : null,
      EMA50: active.has("EMA50") ? ema(candles, 50) : null,
      HMA20: active.has("HMA20") ? hma(candles, 20) : null,
      SUPERTREND: active.has("SUPERTREND") ? supertrend(candles, 10, 3) : null,
      PSAR: active.has("PSAR") ? parabolicSar(candles) : null,
      ICHIMOKU: active.has("ICHIMOKU") ? ichimoku(candles) : null,
      VWAP: active.has("VWAP") ? vwap(candles) : null,
      VWAP_BANDS: active.has("VWAP_BANDS") ? vwapBands(candles) : null,
      BOLL: active.has("BOLL") ? bollinger(candles) : null,
      KELTNER: active.has("KELTNER") ? keltner(candles) : null,
      DONCHIAN: active.has("DONCHIAN") ? donchian(candles) : null,
      RSI: active.has("RSI") ? rsi(candles) : null,
      STOCH_RSI: active.has("STOCH_RSI") ? stochRsi(candles) : null,
      MACD: active.has("MACD") ? macd(candles) : null,
      CCI: active.has("CCI") ? cci(candles) : null,
      ATR: active.has("ATR") ? atrSeries(candles) : null,
      OBV: active.has("OBV") ? obv(candles) : null,
      MFI: active.has("MFI") ? mfi(candles) : null,
      CVD: active.has("CVD") ? cvd(candles) : null,
    };
  }, [candles, active]);

  const indicatorMaps = useMemo(() => {
    const maps: Record<string, Map<number, number>> = {};
    if (!indicatorData) return maps;
    if (indicatorData.SMA20) maps.SMA20 = toMap(indicatorData.SMA20);
    if (indicatorData.SMA50) maps.SMA50 = toMap(indicatorData.SMA50);
    if (indicatorData.EMA50) maps.EMA50 = toMap(indicatorData.EMA50);
    if (indicatorData.VWAP) maps.VWAP = toMap(indicatorData.VWAP);
    if (indicatorData.RSI) maps.RSI = toMap(indicatorData.RSI);
    if (indicatorData.SUPERTREND) maps.SUPERTREND = toMap(indicatorData.SUPERTREND);
    return maps;
  }, [indicatorData]);

  const indicatorRows = useMemo(() => {
    if (!legend) return [];
    const t = legend.time;
    const rows: Array<{ label: string; value: string; color: string }> = [];
    for (const [key, label, color] of [
      ["SMA20", "SMA20", "#14B8A6"],
      ["EMA50", "EMA50", "#FB923C"],
      ["SUPERTREND", "SuperTrend", "#10B981"],
      ["VWAP", "VWAP", "#10B981"],
      ["RSI", "RSI", "#14B8A6"],
    ] as const) {
      const v = indicatorMaps[key]?.get(t);
      if (v !== undefined) rows.push({ label, value: fmt(v, key === "RSI" ? 1 : 2), color });
    }
    return rows;
  }, [legend, indicatorMaps]);

  useEffect(() => {
    if (candles && candles.length > 0) {
      const last = candles[candles.length - 1]!;
      lastCandleRef.current = last;
      setLegend(last);
    } else {
      lastCandleRef.current = null;
      setLegend(null);
    }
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

    let mainSeries: any = null;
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
    mainSeriesRef.current = mainSeries;

    // Horizontal Smart Money & Strategy Price Lines
    if (mainSeries && keyLevels) {
      if (active.has("SR")) {
        mainSeries.createPriceLine({ price: keyLevels.resistance, color: "rgba(239, 68, 68, 0.72)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "R1" });
        mainSeries.createPriceLine({ price: keyLevels.support, color: "rgba(16, 185, 129, 0.72)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "S1" });
      }
      if (active.has("FVG") && keyLevels.fvgZones.length > 0) {
        const latestFvg = keyLevels.fvgZones[keyLevels.fvgZones.length - 1]!;
        const fvgColor = latestFvg.type === "BULL" ? "rgba(20, 184, 166, 0.75)" : "rgba(245, 158, 11, 0.75)";
        mainSeries.createPriceLine({ price: latestFvg.top, color: fvgColor, lineWidth: 1, lineStyle: 3, axisLabelVisible: false, title: `FVG ${latestFvg.type === "BULL" ? "↑" : "↓"}` });
        mainSeries.createPriceLine({ price: latestFvg.bottom, color: fvgColor, lineWidth: 1, lineStyle: 3, axisLabelVisible: false, title: "" });
      }
    }
    if (mainSeries && levelOverlays) {
      if (active.has("PDH_PDL")) {
        mainSeries.createPriceLine({ price: levelOverlays.pdh, color: "rgba(251, 113, 133, 0.8)", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: "PDH" });
        mainSeries.createPriceLine({ price: levelOverlays.pdl, color: "rgba(52, 211, 153, 0.8)", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: "PDL" });
      }
      if (active.has("PIVOTS")) {
        mainSeries.createPriceLine({ price: levelOverlays.pivot, color: "rgba(167, 139, 250, 0.75)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "P" });
        mainSeries.createPriceLine({ price: levelOverlays.pivotR1, color: "rgba(167, 139, 250, 0.45)", lineWidth: 1, lineStyle: 3, axisLabelVisible: false, title: "PR1" });
        mainSeries.createPriceLine({ price: levelOverlays.pivotS1, color: "rgba(167, 139, 250, 0.45)", lineWidth: 1, lineStyle: 3, axisLabelVisible: false, title: "PS1" });
      }
      if (active.has("FIB")) {
        mainSeries.createPriceLine({ price: levelOverlays.fib382, color: "rgba(251, 191, 36, 0.55)", lineWidth: 1, lineStyle: 3, axisLabelVisible: false, title: "Fib 0.382" });
        mainSeries.createPriceLine({ price: levelOverlays.fib500, color: "rgba(251, 191, 36, 0.75)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "Fib 0.5" });
        mainSeries.createPriceLine({ price: levelOverlays.fib618, color: "rgba(251, 191, 36, 0.55)", lineWidth: 1, lineStyle: 3, axisLabelVisible: false, title: "Fib 0.618" });
      }
    }

    // Volume Histogram
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" } });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    vol.setData(
      candles.map((c) => ({
        time: ts(c.time),
        value: c.volume,
        color: c.close >= c.open ? "rgba(16, 185, 129, 0.24)" : "rgba(239, 68, 68, 0.24)",
      }))
    );

    const overlay = (points: Point[], color: string, lineWidth: 1 | 2 = 1) =>
      chart
        .addSeries(LineSeries, { color, lineWidth, priceLineVisible: false, lastValueVisible: false })
        .setData(points.map((p) => ({ time: ts(p.time), value: p.value })));

    if (indicatorData?.SMA20) overlay(indicatorData.SMA20, "#14B8A6");
    if (indicatorData?.SMA50) overlay(indicatorData.SMA50, "#F59E0B");
    if (indicatorData?.SMA200) overlay(indicatorData.SMA200, "#A78BFA");
    if (indicatorData?.EMA9) overlay(indicatorData.EMA9, "#34D399");
    if (indicatorData?.EMA20) overlay(indicatorData.EMA20, "#38BDF8");
    if (indicatorData?.EMA50) overlay(indicatorData.EMA50, "#FB923C", 2);
    if (indicatorData?.HMA20) overlay(indicatorData.HMA20, "#F472B6", 2);
    if (indicatorData?.VWAP) overlay(indicatorData.VWAP, "#10B981", 2);
    if (indicatorData?.VWAP_BANDS) {
      overlay(indicatorData.VWAP_BANDS.vwap, "#22D3EE", 2);
      overlay(indicatorData.VWAP_BANDS.upper, "rgba(34, 211, 238, 0.45)");
      overlay(indicatorData.VWAP_BANDS.lower, "rgba(34, 211, 238, 0.45)");
    }
    if (indicatorData?.SUPERTREND) {
      chart
        .addSeries(LineSeries, { color: "#10B981", lineWidth: 2, priceLineVisible: false, lastValueVisible: false })
        .setData(indicatorData.SUPERTREND.map((p) => ({ time: ts(p.time), value: p.value, color: p.dir === 1 ? upColor : downColor })));
    }
    if (indicatorData?.PSAR) overlay(indicatorData.PSAR, "#FBBF24");
    if (indicatorData?.ICHIMOKU) {
      overlay(indicatorData.ICHIMOKU.tenkan, "#38BDF8");
      overlay(indicatorData.ICHIMOKU.kijun, "#F43F5E");
      overlay(indicatorData.ICHIMOKU.spanA, "rgba(16, 185, 129, 0.5)");
      overlay(indicatorData.ICHIMOKU.spanB, "rgba(239, 68, 68, 0.5)");
    }
    if (indicatorData?.BOLL) {
      overlay(indicatorData.BOLL.upper, "rgba(129, 140, 248, 0.55)");
      overlay(indicatorData.BOLL.middle, "rgba(129, 140, 248, 0.85)");
      overlay(indicatorData.BOLL.lower, "rgba(129, 140, 248, 0.55)");
    }
    if (indicatorData?.KELTNER) {
      overlay(indicatorData.KELTNER.upper, "rgba(45, 212, 191, 0.55)");
      overlay(indicatorData.KELTNER.middle, "rgba(45, 212, 191, 0.85)");
      overlay(indicatorData.KELTNER.lower, "rgba(45, 212, 191, 0.55)");
    }
    if (indicatorData?.DONCHIAN) {
      overlay(indicatorData.DONCHIAN.upper, "rgba(192, 132, 252, 0.65)");
      overlay(indicatorData.DONCHIAN.middle, "rgba(192, 132, 252, 0.35)");
      overlay(indicatorData.DONCHIAN.lower, "rgba(192, 132, 252, 0.65)");
    }

    // Sub-pane Oscillators & Volume Flow
    let paneIdx = 1;
    if (indicatorData?.RSI) {
      chart.addSeries(LineSeries, { color: "#14B8A6", lineWidth: 1 }, paneIdx++).setData(
        indicatorData.RSI.map((p) => ({ time: ts(p.time), value: p.value }))
      );
    }
    if (indicatorData?.STOCH_RSI) {
      const p = paneIdx++;
      chart.addSeries(LineSeries, { color: "#F472B6", lineWidth: 1 }, p).setData(
        indicatorData.STOCH_RSI.k.map((x) => ({ time: ts(x.time), value: x.value }))
      );
      chart.addSeries(LineSeries, { color: "#38BDF8", lineWidth: 1 }, p).setData(
        indicatorData.STOCH_RSI.d.map((x) => ({ time: ts(x.time), value: x.value }))
      );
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
      chart.addSeries(LineSeries, { color: "#94A3B8", lineWidth: 1 }, pane).setData(
        m.signal.map((p) => ({ time: ts(p.time), value: p.value }))
      );
    }
    if (indicatorData?.CCI) {
      chart.addSeries(LineSeries, { color: "#FBBF24", lineWidth: 1 }, paneIdx++).setData(
        indicatorData.CCI.map((p) => ({ time: ts(p.time), value: p.value }))
      );
    }
    if (indicatorData?.ATR) {
      chart.addSeries(LineSeries, { color: "#F59E0B", lineWidth: 1 }, paneIdx++).setData(
        indicatorData.ATR.map((p) => ({ time: ts(p.time), value: p.value }))
      );
    }
    if (indicatorData?.OBV) {
      chart.addSeries(LineSeries, { color: "#38BDF8", lineWidth: 1 }, paneIdx++).setData(
        indicatorData.OBV.map((p) => ({ time: ts(p.time), value: p.value }))
      );
    }
    if (indicatorData?.MFI) {
      chart.addSeries(LineSeries, { color: "#A78BFA", lineWidth: 1 }, paneIdx++).setData(
        indicatorData.MFI.map((p) => ({ time: ts(p.time), value: p.value }))
      );
    }
    if (indicatorData?.CVD) {
      chart.addSeries(AreaSeries, {
        lineColor: "#14B8A6",
        lineWidth: 1,
        topColor: "rgba(20, 184, 166, 0.25)",
        bottomColor: "rgba(20, 184, 166, 0.0)",
      }, paneIdx++).setData(
        indicatorData.CVD.map((p) => ({ time: ts(p.time), value: p.value }))
      );
    }

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setLegend(lastCandleRef.current ?? candles[candles.length - 1] ?? null);
        return;
      }
      const hit = byTime.get(param.time as number);
      if (hit) setLegend(hit);
    });

    chart.timeScale().fitContent();
    return () => {
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
    };
  }, [candles, chartType, indicatorData, keyLevels, levelOverlays, active, range, byTime, isLight]);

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

  const resetZoom = () => chartRef.current?.timeScale().fitContent();

  const toggleIndicator = (ind: IndicatorId) =>
    setActive((prev) => {
      const next = new Set(prev);
      if (next.has(ind)) next.delete(ind);
      else next.add(ind);
      return next;
    });

  const filteredCatalog = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return INDICATOR_CATALOG;
    return INDICATOR_CATALOG.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.desc.toLowerCase().includes(q)
    );
  }, [pickerSearch]);

  const categories = useMemo(() => {
    const map = new Map<string, typeof INDICATOR_CATALOG>();
    for (const item of filteredCatalog) {
      const arr = map.get(item.category) ?? [];
      arr.push(item);
      map.set(item.category, arr);
    }
    return Array.from(map.entries());
  }, [filteredCatalog]);

  return (
    <div className="flex flex-col h-full">
      {/* Structured Modern Toolbar */}
      <div
        data-tour="chart-toolbar"
        className="relative flex items-center gap-2 px-3 py-2 border-b border-[var(--border)] bg-[var(--panel)]/60 flex-wrap shrink-0"
      >
        {/* Segmented Timeframe Control */}
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-2 py-1 rounded-md text-[11px] font-mono font-semibold transition-all cursor-pointer ${
                range === r ? "bg-[var(--amber)] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text)]"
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

        {/* All Indicators Picker Button (28 Built-in Indicators) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold transition-all cursor-pointer ${
              pickerOpen
                ? "bg-[var(--amber)] text-white border-[var(--amber)]"
                : "bg-[var(--panel-2)] border-[var(--border)] text-[var(--text)] hover:border-[var(--amber)]"
            }`}
          >
            <span>fx Indicators</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${pickerOpen ? "bg-white/20 text-white" : "bg-[var(--amber-soft)] text-[var(--amber)]"}`}>
              {active.size}/28
            </span>
          </button>

          {pickerOpen && (
            <div className="absolute left-0 top-9 w-[340px] max-h-[420px] rounded-2xl bg-[var(--panel)] border border-[var(--border-bright)] z-50 flex flex-col overflow-hidden shadow-2xl">
              <div className="p-2.5 border-b border-[var(--border)] flex items-center gap-2">
                <input
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search 28 indicators (SuperTrend, Ichimoku, CVD…)"
                  className="flex-1 !py-1 !px-2.5 !text-[11.5px]"
                />
                <button
                  onClick={() => setPickerOpen(false)}
                  className="px-2 py-1 rounded-md text-[11px] text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                >
                  Done
                </button>
              </div>
              <div className="flex-1 overflow-auto p-2 space-y-3">
                {categories.map(([cat, items]) => (
                  <div key={cat}>
                    <div className="px-2 mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                      {cat}
                    </div>
                    <div className="space-y-0.5">
                      {items.map((item) => {
                        const on = active.has(item.id);
                        return (
                          <button
                            key={item.id}
                            onClick={() => toggleIndicator(item.id)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                              on ? "bg-[var(--amber-soft)]" : "hover:bg-[var(--panel-2)]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text)]">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: item.color }} />
                                <span>{item.label}</span>
                              </div>
                              <div className="text-[10.5px] text-[var(--text-dim)] truncate">{item.desc}</div>
                            </div>
                            <span className={`text-[10px] font-mono font-bold ${on ? "text-[var(--amber)]" : "text-[var(--text-dim)]"}`}>
                              {on ? "ON" : "+"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Quick Indicator Chips + Live Stream Badge */}
        <div className="flex items-center gap-1 flex-wrap ml-auto">
          {QUICK_CHIPS.map((ind) => {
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
                {ind === "PDH_PDL" ? "PDH/PDL" : ind === "SUPERTREND" ? "SuperTrend" : ind}
              </button>
            );
          })}

          <span
            title={liveStatus === "ws" ? "Direct 1s Binance WebSocket Live Feed" : "Live 3-second real-time price sync"}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--up-soft)] text-[var(--up)] text-[10px] font-mono font-semibold"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--up)] animate-pulse" />
            {liveStatus === "ws" ? "LIVE WS" : "LIVE 3s"}
            {liveTickPrice ? ` · ${fmt(liveTickPrice)}` : ""}
          </span>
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
              <span className="text-[var(--text-dim)]">Vol <span className="text-[var(--accent-blue)]">{legend.volume < 1000 ? legend.volume.toFixed(2) : fmtBig(legend.volume)}</span></span>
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
