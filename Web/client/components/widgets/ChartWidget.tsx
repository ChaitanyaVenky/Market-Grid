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
  PriceScaleMode,
  LineStyle,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { apiGet, fmt, fmtBig, type Candle, type Quote } from "../../lib/api";
import { vwap, macd, type Point } from "../../lib/indicators";
import {
  atrSeries,
  cci,
  computeConfigurableBollinger,
  computeConfigurableMa,
  computeConfigurableRsi,
  computeLevelOverlays,
  cvd,
  DEFAULT_TF_VISIBILITY,
  donchian,
  hexWithOpacity,
  ichimoku,
  isVisibleOnInterval,
  keltner,
  mfi,
  obv,
  parabolicSar,
  stochRsi,
  supertrend,
  vwapBands,
  type IndicatorConfig,
  type LinePattern,
} from "../../lib/proIndicators";
import { toHeikinAshi, analyzeKeyLevels, formatDisplaySymbol, getNSEMarketState, isIndianSymbol } from "@openterminal/shared";
import { useTerminal, useWidgetSymbol, type WidgetInstance } from "../../store/terminal";
import IndicatorSettingsModal from "./IndicatorSettingsModal";
import ChartProOverlay, { computeVolumeProfile, type ProDrawing } from "./ChartProOverlay";

const PINNED_INTERVALS = ["1m", "5m", "15m", "30m", "1h", "4h", "1D", "1W"] as const;
const SUB_MINUTE_IDS = new Set(["1s", "5s", "15s", "30s"]);
const ALL_INTERVAL_GROUPS: Array<{ label: string; cryptoOnly?: boolean; items: Array<{ id: string; name: string }> }> = [
  {
    label: "Seconds (Crypto Live)",
    cryptoOnly: true,
    items: [
      { id: "1s", name: "1 second" },
      { id: "5s", name: "5 seconds" },
      { id: "15s", name: "15 seconds" },
      { id: "30s", name: "30 seconds" },
    ],
  },
  {
    label: "Minutes",
    items: [
      { id: "1m", name: "1 minute" },
      { id: "2m", name: "2 minutes" },
      { id: "3m", name: "3 minutes" },
      { id: "5m", name: "5 minutes" },
      { id: "10m", name: "10 minutes" },
      { id: "15m", name: "15 minutes" },
      { id: "30m", name: "30 minutes" },
      { id: "45m", name: "45 minutes" },
    ],
  },
  {
    label: "Hours",
    items: [
      { id: "1h", name: "1 hour" },
      { id: "2h", name: "2 hours" },
      { id: "4h", name: "4 hours" },
      { id: "6h", name: "6 hours" },
      { id: "12h", name: "12 hours" },
    ],
  },
  {
    label: "Days & Weeks",
    items: [
      { id: "1D", name: "1 day" },
      { id: "3D", name: "3 days" },
      { id: "1W", name: "1 week" },
      { id: "1M", name: "1 month" },
    ],
  },
];

const RANGE_PRESETS: Array<{ label: string; range: string; defaultInterval: string }> = [
  { label: "1D", range: "1D", defaultInterval: "5m" },
  { label: "5D", range: "5D", defaultInterval: "15m" },
  { label: "1M", range: "1M", defaultInterval: "1h" },
  { label: "3M", range: "3M", defaultInterval: "4h" },
  { label: "6M", range: "6M", defaultInterval: "1D" },
  { label: "YTD", range: "YTD", defaultInterval: "1D" },
  { label: "1Y", range: "1Y", defaultInterval: "1D" },
  { label: "5Y", range: "5Y", defaultInterval: "1W" },
  { label: "ALL", range: "ALL", defaultInterval: "1M" },
];

const CHART_TYPES = ["candles", "heikinAshi", "hollow", "bars", "line", "area"] as const;
const CHART_TYPE_LABELS: Record<(typeof CHART_TYPES)[number], string> = {
  candles: "Candles",
  heikinAshi: "Heikin Ashi",
  hollow: "Hollow",
  bars: "Bars",
  line: "Line",
  area: "Area",
};

type ChartType = (typeof CHART_TYPES)[number];

type CatalogItem = {
  id: string;
  baseType: string;
  label: string;
  category: string;
  desc: string;
  color: string;
  defaultLength: number;
};

const INDICATOR_CATALOG: CatalogItem[] = [
  { id: "EMA20", baseType: "EMA", label: "EMA (Configurable)", category: "Moving Averages", desc: "Exponential MA — click ⚙ for length/source/style", color: "#38BDF8", defaultLength: 20 },
  { id: "EMA9", baseType: "EMA", label: "EMA 9", category: "Moving Averages", desc: "Fast 9-bar Scalping EMA", color: "#34D399", defaultLength: 9 },
  { id: "EMA50", baseType: "EMA", label: "EMA 50", category: "Moving Averages", desc: "50-bar Institutional Trend EMA", color: "#FB923C", defaultLength: 50 },
  { id: "EMA200", baseType: "EMA", label: "EMA 200", category: "Moving Averages", desc: "200-bar Major Trend Baseline EMA", color: "#E879F9", defaultLength: 200 },
  { id: "SMA20", baseType: "SMA", label: "SMA 20", category: "Moving Averages", desc: "20-bar Simple Moving Average", color: "#14B8A6", defaultLength: 20 },
  { id: "SMA50", baseType: "SMA", label: "SMA 50", category: "Moving Averages", desc: "50-bar Simple Moving Average", color: "#F59E0B", defaultLength: 50 },
  { id: "SMA200", baseType: "SMA", label: "SMA 200", category: "Moving Averages", desc: "200-bar Long-Term Trend SMA", color: "#A78BFA", defaultLength: 200 },
  { id: "HMA20", baseType: "HMA", label: "Hull MA 20", category: "Moving Averages", desc: "Low-lag Hull Moving Average", color: "#F472B6", defaultLength: 20 },
  { id: "SUPERTREND", baseType: "SUPERTREND", label: "SuperTrend", category: "Trend", desc: "ATR adaptive trend trailing stop", color: "#10B981", defaultLength: 10 },
  { id: "PSAR", baseType: "PSAR", label: "Parabolic SAR", category: "Trend", desc: "Stop-and-reverse trend dots", color: "#FBBF24", defaultLength: 14 },
  { id: "ICHIMOKU", baseType: "ICHIMOKU", label: "Ichimoku Cloud", category: "Trend", desc: "Tenkan, Kijun & Cloud spans", color: "#60A5FA", defaultLength: 9 },
  { id: "BOLL", baseType: "BOLL", label: "Bollinger Bands", category: "Volatility", desc: "Configurable ±StdDev envelope", color: "#818CF8", defaultLength: 20 },
  { id: "KELTNER", baseType: "KELTNER", label: "Keltner Channels", category: "Volatility", desc: "EMA ± 1.5×ATR volatility channels", color: "#2DD4BF", defaultLength: 20 },
  { id: "DONCHIAN", baseType: "DONCHIAN", label: "Donchian Channels", category: "Volatility", desc: "20-bar breakout high/low bands", color: "#C084FC", defaultLength: 20 },
  { id: "ATR", baseType: "ATR", label: "ATR (14)", category: "Volatility", desc: "Average True Range volatility pane", color: "#F59E0B", defaultLength: 14 },
  { id: "VWAP", baseType: "VWAP", label: "VWAP", category: "Volume", desc: "Volume Weighted Average Price", color: "#10B981", defaultLength: 14 },
  { id: "VWAP_BANDS", baseType: "VWAP_BANDS", label: "VWAP Bands (±1σ)", category: "Volume", desc: "VWAP with upper/lower std dev", color: "#22D3EE", defaultLength: 14 },
  { id: "OBV", baseType: "OBV", label: "OBV", category: "Volume", desc: "On-Balance Volume flow pane", color: "#38BDF8", defaultLength: 14 },
  { id: "MFI", baseType: "MFI", label: "MFI (14)", category: "Volume", desc: "Money Flow Index (volume RSI)", color: "#A78BFA", defaultLength: 14 },
  { id: "CVD", baseType: "CVD", label: "Volume Delta (CVD)", category: "Volume", desc: "Cumulative buy vs sell pressure", color: "#14B8A6", defaultLength: 14 },
  { id: "RSI", baseType: "RSI", label: "RSI", category: "Oscillators", desc: "Relative Strength Index (configurable)", color: "#14B8A6", defaultLength: 14 },
  { id: "STOCH_RSI", baseType: "STOCH_RSI", label: "Stochastic RSI", category: "Oscillators", desc: "Fast overbought/oversold momentum", color: "#F472B6", defaultLength: 14 },
  { id: "MACD", baseType: "MACD", label: "MACD", category: "Oscillators", desc: "MACD line, Signal & Histogram", color: "#38BDF8", defaultLength: 12 },
  { id: "CCI", baseType: "CCI", label: "CCI (20)", category: "Oscillators", desc: "Commodity Channel Index", color: "#FBBF24", defaultLength: 20 },
  { id: "SR", baseType: "SR", label: "Auto S/R", category: "Smart Money & Levels", desc: "20-bar Support & Resistance lines", color: "#F59E0B", defaultLength: 20 },
  { id: "PDH_PDL", baseType: "PDH_PDL", label: "PDH / PDL (2-Line)", category: "Smart Money & Levels", desc: "Prev Day High & Low strategy lines", color: "#FB7185", defaultLength: 1 },
  { id: "FVG", baseType: "FVG", label: "Fair Value Gaps", category: "Smart Money & Levels", desc: "3-candle Smart Money FVG zones", color: "#22D3EE", defaultLength: 3 },
  { id: "PIVOTS", baseType: "PIVOTS", label: "Pivot Points", category: "Smart Money & Levels", desc: "Classic Pivot P, R1, S1 levels", color: "#A78BFA", defaultLength: 1 },
  { id: "FIB", baseType: "FIB", label: "Auto Fibonacci", category: "Smart Money & Levels", desc: "0.382 / 0.5 / 0.618 retracements", color: "#FBBF24", defaultLength: 60 },
];

const QUICK_CHIPS = ["EMA20", "EMA50", "SUPERTREND", "VWAP", "SR", "PDH_PDL", "FVG", "RSI"] as const;

function makeDefaultConfig(id: string): IndicatorConfig {
  const item = INDICATOR_CATALOG.find((x) => x.id === id) ?? {
    id,
    baseType: id.startsWith("EMA") ? "EMA" : "SMA",
    color: "#38BDF8",
    defaultLength: Number(id.replace(/\D+/g, "")) || 20,
  };
  return {
    instanceId: id,
    baseType: item.baseType,
    visible: true,
    length: item.defaultLength,
    source: "close",
    smoothing: "None",
    smoothingLength: 14,
    stdDev: 2,
    basisMa: "SMA",
    mult: 3,
    upperBand: 70,
    lowerBand: 30,
    color: item.color,
    lineWidth: item.baseType === "EMA" || item.baseType === "VWAP" || item.baseType === "SUPERTREND" ? 2 : 1,
    lineStyle: "solid",
    opacity: 100,
    showPriceLine: false,
    showLastValue: false,
    precision: "auto",
    offset: 0,
    showInLegend: true,
    tfVisibility: { ...DEFAULT_TF_VISIBILITY },
  };
}

function toLwLineStyle(pat: LinePattern): LineStyle {
  if (pat === "dashed") return LineStyle.Dashed;
  if (pat === "dotted") return LineStyle.Dotted;
  return LineStyle.Solid;
}

const ts = (t: number) => t as UTCTimestamp;
const toMap = (pts: Point[]) => new Map(pts.map((p) => [p.time, p.value]));

const CRYPTO_WS_MAP: Record<string, string> = {
  BTC: "btcusdt", "BTC-USD": "btcusdt", BTCUSDT: "btcusdt",
  ETH: "ethusdt", "ETH-USD": "ethusdt", ETHUSDT: "ethusdt",
  SOL: "solusdt", "SOL-USD": "solusdt", SOLUSDT: "solusdt",
  BNB: "bnbusdt", "BNB-USD": "bnbusdt", XRP: "xrpusdt", "XRP-USD": "xrpusdt",
  DOGE: "dogeusdt", "DOGE-USD": "dogeusdt", ADA: "adausdt", "ADA-USD": "adausdt",
  AVAX: "avaxusdt", "AVAX-USD": "avaxusdt", LINK: "linkusdt", "LINK-USD": "linkusdt",
};

const INTERVAL_SECONDS: Record<string, number> = {
  "1s": 1,
  "5s": 5,
  "15s": 15,
  "30s": 30,
  "1m": 60,
  "2m": 120,
  "3m": 180,
  "5m": 300,
  "10m": 600,
  "15m": 900,
  "30m": 1800,
  "45m": 2700,
  "1h": 3600,
  "2h": 7200,
  "4h": 14400,
  "6h": 21600,
  "12h": 43200,
  "1D": 86400,
  "3D": 259200,
  "1W": 604800,
  "1M": 2592000,
};

const CONFIG_STORAGE_KEY = "marketgrid_indicator_configs_v4";

type DrawnHLine = { id: string; price: number; label: string };
type MeasureBox = { p1: number; p2: number } | null;

export default function ChartWidget({ widget }: { widget: WidgetInstance }) {
  const symbol = useWidgetSymbol(widget);
  const setRightDrawer = useTerminal((s) => s.setRightDrawer);
  const viewMode = useTerminal((s) => s.viewMode);
  const addWidget = useTerminal((s) => s.addWidget);

  const [interval, setIntervalState] = useState<string>("5m");
  const [range, setRange] = useState<string>("1D");
  const [intervalsMenuOpen, setIntervalsMenuOpen] = useState(false);
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [active, setActive] = useState<Set<string>>(new Set(["EMA20", "SR", "PDH_PDL"]));
  const [configs, setConfigs] = useState<Record<string, IndicatorConfig>>({});
  const [editingId, setEditingId] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [legend, setLegend] = useState<Candle | null>(null);
  const [themeVersion, setThemeVersion] = useState(0);
  const [liveStatus, setLiveStatus] = useState<"ws" | "poll">("poll");
  const [liveTickPrice, setLiveTickPrice] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<string>("");

  useEffect(() => {
    setLiveTickPrice(null);
    setLegend(null);
  }, [symbol]);

  // Interactive scale & pan states
  const [autoScale, setAutoScale] = useState(true);
  const [scaleMode, setScaleMode] = useState<"normal" | "percent" | "log">("normal");
  const [priceMarginFactor, setPriceMarginFactor] = useState(0.08);
  const [isScrolledBack, setIsScrolledBack] = useState(false);

  // Left Drawing Mini-Rail & Pro Overlay state
  const [drawTool, setDrawTool] = useState<"cursor" | "hline" | "trendline" | "fib" | "rr" | "measure">("cursor");
  const [magnetSnap, setMagnetSnap] = useState<boolean>(true);
  const [drawnHLines, setDrawnHLines] = useState<DrawnHLine[]>([]);
  const [proDrawings, setProDrawings] = useState<ProDrawing[]>([]);
  const [draftAnchor, setDraftAnchor] = useState<{ time: number; price: number } | null>(null);
  const [hoverPoint, setHoverPoint] = useState<{ time: number; price: number } | null>(null);
  const [measureAnchor, setMeasureAnchor] = useState<number | null>(null);
  const [measureBox, setMeasureBox] = useState<MeasureBox>(null);
  const [showVolumeProfile, setShowVolumeProfile] = useState<boolean>(true);
  const [viewTick, setViewTick] = useState<number>(0);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [visibleSliceIdx, setVisibleSliceIdx] = useState<{ from: number; to: number } | null>(null);

  // Historical Candle-by-Candle Bar Replay state
  const [replayIdx, setReplayIdx] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState<boolean>(false);
  const [replaySpeed, setReplaySpeed] = useState<1 | 3 | 6>(3);

  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<any>(null);
  const lastCandleRef = useRef<Candle | null>(null);
  const crosshairPriceRef = useRef<number | null>(null);
  const crosshairTimeRef = useRef<number | null>(null);

  // Hydrate persisted indicator settings (so user's custom EMA lengths/colors survive reloads & mode switches!)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.active && Array.isArray(parsed.active)) setActive(new Set(parsed.active));
        if (parsed?.configs && typeof parsed.configs === "object") setConfigs(parsed.configs);
      }
    } catch {
      // ignore
    }
  }, []);

  const persistIndicatorState = (nextActive: Set<string>, nextConfigs: Record<string, IndicatorConfig>) => {
    try {
      localStorage.setItem(
        CONFIG_STORAGE_KEY,
        JSON.stringify({ active: Array.from(nextActive), configs: nextConfigs })
      );
    } catch {
      // ignore
    }
  };

  const getCfg = (id: string): IndicatorConfig => configs[id] ?? makeDefaultConfig(id);

  useEffect(() => {
    const syncTheme = () => setThemeVersion((v) => v + 1);
    window.addEventListener("mg-theme-change", syncTheme);
    return () => window.removeEventListener("mg-theme-change", syncTheme);
  }, []);

  // Bar-close live countdown timer (ticks every second!)
  useEffect(() => {
    const sec = INTERVAL_SECONDS[interval] ?? 300;
    if (sec >= 86400 || sec <= 1) {
      setCountdown("");
      return;
    }
    const update = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = sec - (nowSec % sec);
      const hrs = Math.floor(rem / 3600);
      const mins = Math.floor((rem % 3600) / 60);
      const secs = rem % 60;
      setCountdown(
        hrs > 0
          ? `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
          : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      );
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [interval]);

  const isIntraday = !["1D", "3D", "1W", "1M"].includes(interval);
  const wsPair = CRYPTO_WS_MAP[symbol.toUpperCase()];

  // Prevent non-crypto symbols from remaining stuck on Crypto-only sub-minute intervals
  useEffect(() => {
    if (!wsPair && SUB_MINUTE_IDS.has(interval)) {
      setIntervalState("1m");
      setRange("1D");
    }
    setReplayIdx(null);
    setReplayPlaying(false);
  }, [symbol, wsPair]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: rawCandles, error } = useQuery({
    queryKey: ["history", symbol, range, interval],
    queryFn: () =>
      apiGet<Candle[]>(
        `/api/history/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`
      ),
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey?.[1] === symbol ? prev : undefined),
    refetchInterval: SUB_MINUTE_IDS.has(interval) || interval === "1m" ? 6_000 : isIntraday ? 12_000 : 30_000,
  });

  const candles = useMemo(() => {
    if (!rawCandles) return undefined;
    if (replayIdx !== null) {
      return rawCandles.slice(0, Math.max(10, Math.min(rawCandles.length, replayIdx + 1)));
    }
    return rawCandles;
  }, [rawCandles, replayIdx]);

  // Bar Replay playback timer
  useEffect(() => {
    if (replayIdx === null || !replayPlaying || !rawCandles || rawCandles.length === 0) return;
    const ms = replaySpeed === 6 ? 180 : replaySpeed === 3 ? 380 : 850;
    const t = setInterval(() => {
      setReplayIdx((prev) => {
        if (prev === null) return null;
        if (prev >= rawCandles.length - 1) {
          setReplayPlaying(false);
          return rawCandles.length - 1;
        }
        return prev + 1;
      });
    }, ms);
    return () => clearInterval(t);
  }, [replayIdx, replayPlaying, replaySpeed, rawCandles]);

  // Track chart container dimensions & Ctrl+Z / Esc shortcuts
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => setCanvasDims({ w: el.clientWidth, h: el.clientHeight });
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawTool("cursor");
        setDraftAnchor(null);
        setMeasureAnchor(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        setProDrawings((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const { data: liveQuote } = useQuery({
    queryKey: ["chart-live-quote", symbol],
    queryFn: async () => (await apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(symbol)}`))[0],
    refetchInterval: wsPair ? 15_000 : 3_000,
    enabled: Boolean(symbol),
  });

  // Direct Binance WebSocket matched to active interval (1s, 1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 1d)
  useEffect(() => {
    if (!wsPair) {
      setLiveStatus("poll");
      return;
    }
    const wsIvMap: Record<string, string> = {
      "1s": "1s", "1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m",
      "30m": "30m", "1h": "1h", "2h": "2h", "4h": "4h", "1D": "1d", "1W": "1w", "1M": "1M",
    };
    const streamIv = wsIvMap[interval] ?? "1m";
    let closed = false;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`wss://stream.binance.com:9443/ws/${wsPair}@kline_${streamIv}`);
      ws.onopen = () => { if (!closed) setLiveStatus("ws"); };
      ws.onmessage = (ev) => {
        if (closed) return;
        try {
          const msg = JSON.parse(ev.data);
          const k = msg?.k;
          if (!k) return;
          const liveClose = Number(k.c);
          const barTime = Math.floor(Number(k.t) / 1000);
          if (!isFinite(liveClose) || liveClose <= 0) return;
          setLiveTickPrice(liveClose);
          const last = lastCandleRef.current;
          const series = mainSeriesRef.current;
          if (last && series) {
            const isNewBar = barTime > last.time;
            const updated: Candle = isNewBar
              ? {
                  time: barTime,
                  open: Number(k.o) || liveClose,
                  high: Number(k.h) || liveClose,
                  low: Number(k.l) || liveClose,
                  close: liveClose,
                  volume: Number(k.v) || 0,
                }
              : {
                  ...last,
                  close: liveClose,
                  high: Math.max(last.high, Number(k.h) || liveClose),
                  low: Math.min(last.low, Number(k.l) || liveClose),
                  volume: Number(k.v) || last.volume,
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
          // ignore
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
  }, [wsPair, chartType, interval]);

  // Live 3-second polled quote updates for NSE/BSE & US stocks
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
      // chart rebuilding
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

  // Compute all active configurable indicators
  const computedIndicators = useMemo(() => {
    if (!candles || candles.length === 0) return [];
    const results: Array<{
      id: string;
      cfg: IndicatorConfig;
      label: string;
      pane: "main" | "sub";
      lines?: Array<{ pts: Point[]; color: string; width: 1 | 2 | 3 | 4; style: LinePattern }>;
      coloredLine?: Array<Point & { dir: 1 | -1 }>;
      histogram?: Array<{ time: number; value: number; color: string }>;
      area?: { pts: Point[]; color: string };
      refBands?: number[];
      lastVal?: number;
      map?: Map<number, number>;
    }> = [];

    for (const id of active) {
      const cfg = configs[id] ?? makeDefaultConfig(id);
      if (["SR", "FVG", "PDH_PDL", "PIVOTS", "FIB"].includes(cfg.baseType)) continue;
      if (!isVisibleOnInterval(cfg.tfVisibility, interval)) continue;

      const drawCol = hexWithOpacity(cfg.color, cfg.opacity);

      if (cfg.baseType === "EMA" || cfg.baseType === "SMA" || cfg.baseType === "HMA") {
        const pts = computeConfigurableMa(candles, {
          mode: cfg.baseType as "EMA" | "SMA" | "HMA",
          length: cfg.length,
          source: cfg.source,
          smoothing: cfg.smoothing,
          smoothingLength: cfg.smoothingLength,
          offset: cfg.offset,
        });
        results.push({
          id,
          cfg,
          label: `${cfg.baseType} ${cfg.length}${cfg.source !== "close" ? ` (${cfg.source})` : ""}`,
          pane: "main",
          lines: [{ pts, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle }],
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      } else if (cfg.baseType === "SUPERTREND") {
        const pts = supertrend(candles, cfg.length, cfg.mult ?? 3);
        results.push({
          id,
          cfg,
          label: `SuperTrend (${cfg.length}, ${cfg.mult ?? 3})`,
          pane: "main",
          coloredLine: pts,
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      } else if (cfg.baseType === "PSAR") {
        const pts = parabolicSar(candles);
        results.push({
          id,
          cfg,
          label: "Parabolic SAR",
          pane: "main",
          lines: [{ pts, color: drawCol, width: cfg.lineWidth, style: "dotted" }],
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      } else if (cfg.baseType === "ICHIMOKU") {
        const ic = ichimoku(candles);
        results.push({
          id,
          cfg,
          label: "Ichimoku Cloud",
          pane: "main",
          lines: [
            { pts: ic.tenkan, color: "#38BDF8", width: 1, style: "solid" },
            { pts: ic.kijun, color: "#F43F5E", width: 1, style: "solid" },
            { pts: ic.spanA, color: "rgba(16, 185, 129, 0.55)", width: 1, style: "dashed" },
            { pts: ic.spanB, color: "rgba(239, 68, 68, 0.55)", width: 1, style: "dashed" },
          ],
          lastVal: ic.tenkan[ic.tenkan.length - 1]?.value,
          map: toMap(ic.tenkan),
        });
      } else if (cfg.baseType === "VWAP") {
        const pts = vwap(candles);
        results.push({
          id,
          cfg,
          label: "VWAP",
          pane: "main",
          lines: [{ pts, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle }],
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      } else if (cfg.baseType === "VWAP_BANDS") {
        const vb = vwapBands(candles);
        results.push({
          id,
          cfg,
          label: "VWAP ±1σ",
          pane: "main",
          lines: [
            { pts: vb.vwap, color: drawCol, width: 2, style: cfg.lineStyle },
            { pts: vb.upper, color: hexWithOpacity(cfg.color, 48), width: 1, style: "dashed" },
            { pts: vb.lower, color: hexWithOpacity(cfg.color, 48), width: 1, style: "dashed" },
          ],
          lastVal: vb.vwap[vb.vwap.length - 1]?.value,
          map: toMap(vb.vwap),
        });
      } else if (cfg.baseType === "BOLL") {
        const b = computeConfigurableBollinger(candles, {
          length: cfg.length,
          stdDev: cfg.stdDev ?? 2,
          source: cfg.source,
          basisMa: cfg.basisMa ?? "SMA",
          offset: cfg.offset,
        });
        results.push({
          id,
          cfg,
          label: `BB (${cfg.length}, ${cfg.stdDev ?? 2})`,
          pane: "main",
          lines: [
            { pts: b.middle, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle },
            { pts: b.upper, color: hexWithOpacity(cfg.color, 58), width: 1, style: "dashed" },
            { pts: b.lower, color: hexWithOpacity(cfg.color, 58), width: 1, style: "dashed" },
          ],
          lastVal: b.middle[b.middle.length - 1]?.value,
          map: toMap(b.middle),
        });
      } else if (cfg.baseType === "KELTNER") {
        const k = keltner(candles, cfg.length, cfg.mult ?? 1.5);
        results.push({
          id,
          cfg,
          label: `Keltner (${cfg.length})`,
          pane: "main",
          lines: [
            { pts: k.middle, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle },
            { pts: k.upper, color: hexWithOpacity(cfg.color, 55), width: 1, style: "dashed" },
            { pts: k.lower, color: hexWithOpacity(cfg.color, 55), width: 1, style: "dashed" },
          ],
          lastVal: k.middle[k.middle.length - 1]?.value,
          map: toMap(k.middle),
        });
      } else if (cfg.baseType === "DONCHIAN") {
        const d = donchian(candles, cfg.length);
        results.push({
          id,
          cfg,
          label: `Donchian (${cfg.length})`,
          pane: "main",
          lines: [
            { pts: d.upper, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle },
            { pts: d.middle, color: hexWithOpacity(cfg.color, 38), width: 1, style: "dotted" },
            { pts: d.lower, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle },
          ],
          lastVal: d.middle[d.middle.length - 1]?.value,
          map: toMap(d.middle),
        });
      } else if (cfg.baseType === "RSI") {
        const r = computeConfigurableRsi(candles, {
          length: cfg.length,
          source: cfg.source,
          smoothing: cfg.smoothing,
          smoothingLength: cfg.smoothingLength,
        });
        const lines: Array<{ pts: Point[]; color: string; width: 1 | 2 | 3 | 4; style: LinePattern }> = [
          { pts: r.rsi, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle },
        ];
        if (r.smoothed) lines.push({ pts: r.smoothed, color: "#F59E0B", width: 1, style: "solid" });
        results.push({
          id,
          cfg,
          label: `RSI (${cfg.length})`,
          pane: "sub",
          lines,
          refBands: [cfg.upperBand ?? 70, cfg.lowerBand ?? 30],
          lastVal: r.rsi[r.rsi.length - 1]?.value,
          map: toMap(r.rsi),
        });
      } else if (cfg.baseType === "STOCH_RSI") {
        const sr = stochRsi(candles, cfg.length);
        results.push({
          id,
          cfg,
          label: `Stoch RSI (${cfg.length})`,
          pane: "sub",
          lines: [
            { pts: sr.k, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle },
            { pts: sr.d, color: "#38BDF8", width: 1, style: "solid" },
          ],
          lastVal: sr.k[sr.k.length - 1]?.value,
          map: toMap(sr.k),
        });
      } else if (cfg.baseType === "MACD") {
        const m = macd(candles);
        results.push({
          id,
          cfg,
          label: "MACD (12, 26, 9)",
          pane: "sub",
          histogram: m.histogram.map((p) => ({
            time: p.time,
            value: p.value,
            color: p.value >= 0 ? "rgba(16, 227, 160, 0.55)" : "rgba(255, 82, 102, 0.55)",
          })),
          lines: [
            { pts: m.macd, color: "#F5B041", width: 1, style: "solid" },
            { pts: m.signal, color: "#94A3B8", width: 1, style: "solid" },
          ],
          lastVal: m.macd[m.macd.length - 1]?.value,
          map: toMap(m.macd),
        });
      } else if (cfg.baseType === "CCI") {
        const pts = cci(candles, cfg.length);
        results.push({
          id,
          cfg,
          label: `CCI (${cfg.length})`,
          pane: "sub",
          lines: [{ pts, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle }],
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      } else if (cfg.baseType === "ATR") {
        const pts = atrSeries(candles, cfg.length);
        results.push({
          id,
          cfg,
          label: `ATR (${cfg.length})`,
          pane: "sub",
          lines: [{ pts, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle }],
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      } else if (cfg.baseType === "OBV") {
        const pts = obv(candles);
        results.push({
          id,
          cfg,
          label: "OBV",
          pane: "sub",
          lines: [{ pts, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle }],
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      } else if (cfg.baseType === "MFI") {
        const pts = mfi(candles, cfg.length);
        results.push({
          id,
          cfg,
          label: `MFI (${cfg.length})`,
          pane: "sub",
          lines: [{ pts, color: drawCol, width: cfg.lineWidth, style: cfg.lineStyle }],
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      } else if (cfg.baseType === "CVD") {
        const pts = cvd(candles);
        results.push({
          id,
          cfg,
          label: "Volume Delta (CVD)",
          pane: "sub",
          area: { pts, color: drawCol },
          lastVal: pts[pts.length - 1]?.value,
          map: toMap(pts),
        });
      }
    }
    return results;
  }, [candles, active, configs, interval]);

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

  // Build & sync Lightweight Charts instance
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !candles || candles.length === 0) return;

    const css = getComputedStyle(document.documentElement);
    const chartBg = css.getPropertyValue("--chart-bg").trim() || "#0D111A";
    const chartGrid = css.getPropertyValue("--chart-grid").trim() || "rgba(34, 41, 58, 0.55)";
    const textCol = css.getPropertyValue("--text-secondary").trim() || "#94A3B8";
    const borderCol = css.getPropertyValue("--border").trim() || "#22293A";
    const panelCol = css.getPropertyValue("--panel-2").trim() || "#171C2B";
    const accentCol = css.getPropertyValue("--amber").trim() || "#14B8A6";
    const upColor = css.getPropertyValue("--up").trim() || "#10B981";
    const downColor = css.getPropertyValue("--down").trim() || "#EF4444";

    const chart = createChart(el, {
      layout: {
        background: { color: chartBg },
        textColor: textCol,
        fontSize: 11,
        fontFamily: "JetBrains Mono, monospace",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: chartGrid },
        horzLines: { color: chartGrid },
      },
      crosshair: {
        mode: 0,
        vertLine: { color: hexWithOpacity(accentCol, 50), labelBackgroundColor: panelCol },
        horzLine: { color: hexWithOpacity(accentCol, 50), labelBackgroundColor: panelCol },
      },
      timeScale: {
        borderColor: borderCol,
        timeVisible: isIntraday,
        secondsVisible: SUB_MINUTE_IDS.has(interval),
        rightOffset: 6,
      },
      rightPriceScale: {
        borderColor: borderCol,
        autoScale: true,
        mode:
          scaleMode === "percent"
            ? PriceScaleMode.Percentage
            : scaleMode === "log"
            ? PriceScaleMode.Logarithmic
            : PriceScaleMode.Normal,
      },
      autoSize: true,
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: { time: true, price: true },
        axisDoubleClickReset: { time: true, price: true },
      },
    });
    chartRef.current = chart;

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
      const s = chart.addSeries(LineSeries, { color: accentCol, lineWidth: 2 });
      s.setData(candles.map((c) => ({ time: ts(c.time), value: c.close })));
      mainSeries = s;
    } else {
      const s = chart.addSeries(AreaSeries, {
        lineColor: accentCol,
        lineWidth: 2,
        topColor: hexWithOpacity(accentCol, 28),
        bottomColor: hexWithOpacity(accentCol, 2),
      });
      s.setData(candles.map((c) => ({ time: ts(c.time), value: c.close })));
      mainSeries = s;
    }
    mainSeriesRef.current = mainSeries;

    // Horizontal Smart Money & User-Drawn Lines
    if (mainSeries && keyLevels) {
      if (active.has("SR")) {
        mainSeries.createPriceLine({ price: keyLevels.resistance, color: "rgba(239, 68, 68, 0.75)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "R1" });
        mainSeries.createPriceLine({ price: keyLevels.support, color: "rgba(16, 185, 129, 0.75)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "S1" });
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
        mainSeries.createPriceLine({ price: levelOverlays.pdh, color: "rgba(251, 113, 133, 0.85)", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: "PDH" });
        mainSeries.createPriceLine({ price: levelOverlays.pdl, color: "rgba(52, 211, 153, 0.85)", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: "PDL" });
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
    if (mainSeries && drawnHLines.length > 0) {
      for (const hl of drawnHLines) {
        mainSeries.createPriceLine({
          price: hl.price,
          color: "#F59E0B",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: hl.label,
        });
      }
    }

    // Volume Histogram (no right-scale price pill so it never overlaps price-axis ticks)
    const vol = chart.addSeries(HistogramSeries, {
      priceScaleId: "vol",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    vol.setData(
      candles.map((c) => ({
        time: ts(c.time),
        value: c.volume,
        color: c.close >= c.open ? "rgba(16, 185, 129, 0.24)" : "rgba(239, 68, 68, 0.24)",
      }))
    );

    // Render all active configurable indicators
    let paneIdx = 1;
    for (const item of computedIndicators) {
      if (!item.cfg.visible) continue;
      if (item.pane === "main") {
        if (item.coloredLine) {
          chart
            .addSeries(LineSeries, {
              color: item.cfg.color,
              lineWidth: item.cfg.lineWidth,
              lineStyle: toLwLineStyle(item.cfg.lineStyle),
              priceLineVisible: item.cfg.showPriceLine,
              lastValueVisible: item.cfg.showLastValue,
            })
            .setData(
              item.coloredLine.map((p) => ({
                time: ts(p.time),
                value: p.value,
                color: p.dir === 1 ? upColor : downColor,
              }))
            );
        }
        if (item.lines) {
          item.lines.forEach((ln, idx) => {
            chart
              .addSeries(LineSeries, {
                color: ln.color,
                lineWidth: ln.width,
                lineStyle: toLwLineStyle(ln.style),
                priceLineVisible: idx === 0 ? item.cfg.showPriceLine : false,
                lastValueVisible: idx === 0 ? item.cfg.showLastValue : false,
              })
              .setData(ln.pts.map((p) => ({ time: ts(p.time), value: p.value })));
          });
        }
      } else {
        const targetPane = paneIdx++;
        if (item.histogram) {
          chart.addSeries(HistogramSeries, { color: "#38BDF8" }, targetPane).setData(
            item.histogram.map((p) => ({ time: ts(p.time), value: p.value, color: p.color }))
          );
        }
        if (item.area) {
          chart
            .addSeries(
              AreaSeries,
              {
                lineColor: item.area.color,
                lineWidth: item.cfg.lineWidth,
                topColor: hexWithOpacity(item.cfg.color, 25),
                bottomColor: hexWithOpacity(item.cfg.color, 2),
              },
              targetPane
            )
            .setData(item.area.pts.map((p) => ({ time: ts(p.time), value: p.value })));
        }
        if (item.lines) {
          item.lines.forEach((ln, idx) => {
            const s = chart.addSeries(
              LineSeries,
              {
                color: ln.color,
                lineWidth: ln.width,
                lineStyle: toLwLineStyle(ln.style),
                lastValueVisible: idx === 0 ? item.cfg.showLastValue : false,
                priceLineVisible: false,
              },
              targetPane
            );
            s.setData(ln.pts.map((p) => ({ time: ts(p.time), value: p.value })));
            if (idx === 0 && item.refBands) {
              for (const lvl of item.refBands) {
                s.createPriceLine({
                  price: lvl,
                  color: "rgba(148, 163, 184, 0.4)",
                  lineWidth: 1,
                  lineStyle: LineStyle.Dashed,
                  axisLabelVisible: true,
                  title: "",
                });
              }
            }
          });
        }
      }
    }

    chart.subscribeCrosshairMove((param) => {
      if (param.point && mainSeries) {
        const p = mainSeries.coordinateToPrice(param.point.y);
        if (p !== null && isFinite(p)) {
          crosshairPriceRef.current = p;
          const tVal = (param.time as number | undefined) ?? candles[candles.length - 1]?.time ?? null;
          if (tVal !== null) {
            crosshairTimeRef.current = tVal;
            setHoverPoint({ time: tVal, price: p });
          }
        }
      }
      if (!param.time) {
        setLegend(lastCandleRef.current ?? candles[candles.length - 1] ?? null);
        return;
      }
      const hit = byTime.get(param.time as number);
      if (hit) setLegend(hit);
    });

    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r) return;
      setIsScrolledBack(r.to < candles.length - 4);
      const from = Math.max(0, Math.floor(r.from));
      const to = Math.min(candles.length, Math.ceil(r.to) + 1);
      setVisibleSliceIdx({ from, to });
      setViewTick((v) => v + 1);
    });

    chart.timeScale().fitContent();
    setViewTick((v) => v + 1);
    return () => {
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
    };
  }, [candles, chartType, computedIndicators, keyLevels, levelOverlays, active, interval, byTime, themeVersion, scaleMode, drawnHLines, isIntraday]);

  // Apply dynamic vertical price margin stretch when scrolling mouse wheel over the right price axis
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.priceScale("right").applyOptions({
      autoScale,
      scaleMargins: {
        top: Math.max(0.02, Math.min(0.42, priceMarginFactor)),
        bottom: Math.max(0.06, Math.min(0.42, priceMarginFactor + 0.04)),
      },
    });
    setViewTick((v) => v + 1);
  }, [autoScale, priceMarginFactor]);

  // Mouse-wheel on Right Price Scale stretches/compresses vertical price limits smoothly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      const rect = el.getBoundingClientRect();
      const overRightAxis = ev.clientX >= rect.right - 78;
      if (!overRightAxis) return;
      ev.preventDefault();
      ev.stopPropagation();
      setAutoScale(false);
      setPriceMarginFactor((prev) => {
        const delta = ev.deltaY > 0 ? 0.03 : -0.03;
        return Math.max(0.02, Math.min(0.42, prev + delta));
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => el.removeEventListener("wheel", onWheel, { capture: true } as EventListenerOptions);
  }, []);

  const visibleVolumeBuckets = useMemo(() => {
    if (!showVolumeProfile || !candles || candles.length < 3) return [];
    const slice = visibleSliceIdx
      ? candles.slice(visibleSliceIdx.from, Math.max(visibleSliceIdx.from + 3, visibleSliceIdx.to))
      : candles;
    return computeVolumeProfile(slice.length >= 3 ? slice : candles, 22);
  }, [showVolumeProfile, candles, visibleSliceIdx]);

  const snapPrice = (rawPrice: number, timeVal: number | null): number => {
    if (!magnetSnap || timeVal === null) return rawPrice;
    const bar = byTime.get(timeVal);
    if (!bar) return rawPrice;
    const candidates = [bar.open, bar.high, bar.low, bar.close];
    let best = rawPrice;
    let bestDist = Infinity;
    for (const c of candidates) {
      const d = Math.abs(c - rawPrice);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return bestDist / Math.max(1e-6, bar.close) < 0.015 ? best : rawPrice;
  };

  const handleCanvasClick = () => {
    const rawPrice = crosshairPriceRef.current;
    if (!rawPrice || !isFinite(rawPrice)) return;
    const fallbackTime = candles?.[candles.length - 1]?.time ?? Math.floor(Date.now() / 1000);
    const clickTime = crosshairTimeRef.current ?? fallbackTime;
    const price = snapPrice(rawPrice, crosshairTimeRef.current);

    if (drawTool === "hline") {
      setDrawnHLines((prev) => [
        ...prev,
        { id: `hl-${Date.now()}`, price: Number(price.toFixed(2)), label: `Level ${fmt(price)}` },
      ]);
      setDrawTool("cursor");
    } else if (["trendline", "fib", "rr", "measure"].includes(drawTool)) {
      if (!draftAnchor) {
        setDraftAnchor({ time: clickTime, price });
        if (drawTool === "measure") setMeasureAnchor(price);
      } else {
        const id = `drw-${Date.now()}`;
        if (drawTool === "trendline") {
          setProDrawings((prev) => [
            ...prev,
            { id, kind: "trendline", t1: draftAnchor.time, p1: draftAnchor.price, t2: clickTime, p2: price },
          ]);
        } else if (drawTool === "fib") {
          setProDrawings((prev) => [
            ...prev,
            { id, kind: "fib", t1: draftAnchor.time, p1: draftAnchor.price, t2: clickTime, p2: price },
          ]);
        } else if (drawTool === "rr") {
          const diff = price - draftAnchor.price;
          setProDrawings((prev) => [
            ...prev,
            {
              id,
              kind: "rr",
              t1: draftAnchor.time,
              entry: draftAnchor.price,
              t2: clickTime,
              target: price,
              stop: draftAnchor.price - diff * 0.5,
            },
          ]);
        } else if (drawTool === "measure") {
          setMeasureBox({ p1: draftAnchor.price, p2: price });
          setProDrawings((prev) => [
            ...prev.filter((x) => x.kind !== "measure"),
            { id, kind: "measure", t1: draftAnchor.time, p1: draftAnchor.price, t2: clickTime, p2: price },
          ]);
          setMeasureAnchor(null);
        }
        setDraftAnchor(null);
        setDrawTool("cursor");
      }
    }
  };

  const downloadChartSnapshot = () => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      const shot = chart.takeScreenshot();
      const out = document.createElement("canvas");
      out.width = shot.width;
      out.height = shot.height + 36;
      const ctx = out.getContext("2d");
      if (!ctx) return;
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--panel").trim() || "#0E121B";
      const fg = getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#F1F5F9";
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.fillStyle = fg;
      ctx.font = "bold 13px Inter, sans-serif";
      ctx.fillText(
        `Market Grid · ${formatDisplaySymbol(symbol)} (${interval}) · ${new Date().toLocaleString()}`,
        14,
        23
      );
      ctx.drawImage(shot, 0, 36);
      const a = document.createElement("a");
      a.href = out.toDataURL("image/png");
      a.download = `${formatDisplaySymbol(symbol)}-${interval}-marketgrid.png`;
      a.click();
    } catch {
      // ignore
    }
  };

  const exportCsvData = () => {
    if (!candles || candles.length === 0) return;
    const header = "timestamp,iso_time,open,high,low,close,volume";
    const lines = candles.map((c) =>
      [c.time, new Date(c.time * 1000).toISOString(), c.open, c.high, c.low, c.close, c.volume].join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${formatDisplaySymbol(symbol)}-${interval}-ohlcv.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const zoomChart = (factor: number) => {
    const tsApi = chartRef.current?.timeScale();
    if (!tsApi) return;
    const rangeObj = tsApi.getVisibleLogicalRange();
    if (!rangeObj) return;
    const span = rangeObj.to - rangeObj.from;
    const center = (rangeObj.from + rangeObj.to) / 2;
    const nextSpan = Math.max(6, span * factor);
    tsApi.setVisibleLogicalRange({ from: center - nextSpan / 2, to: center + nextSpan / 2 });
  };

  const resetZoom = () => {
    setAutoScale(true);
    setPriceMarginFactor(0.08);
    chartRef.current?.timeScale().fitContent();
  };

  const scrollToRealtime = () => {
    setIsScrolledBack(false);
    chartRef.current?.timeScale().scrollToRealTime();
  };

  const toggleIndicator = (id: string) => {
    setActive((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      persistIndicatorState(next, configs);
      return next;
    });
  };

  const updateIndicatorConfig = (id: string, nextCfg: IndicatorConfig) => {
    setConfigs((prev) => {
      const next = { ...prev, [id]: nextCfg };
      persistIndicatorState(active, next);
      return next;
    });
  };

  const addCustomEmaInstance = (
    defaultLength = 50,
    saveCurrent?: { id: string; cfg: IndicatorConfig }
  ) => {
    const newId = `EMA_CUSTOM_${Date.now().toString().slice(-4)}`;
    const colors = ["#38BDF8", "#F59E0B", "#A855F7", "#F43F5E", "#34D399", "#FACC15"];
    const nextCfg: IndicatorConfig = {
      ...makeDefaultConfig("EMA20"),
      instanceId: newId,
      baseType: "EMA",
      length: defaultLength,
      color: colors[active.size % colors.length]!,
    };
    const nextConfigs: Record<string, IndicatorConfig> = {
      ...configs,
      ...(saveCurrent ? { [saveCurrent.id]: saveCurrent.cfg } : {}),
      [newId]: nextCfg,
    };
    const nextActive = new Set(active);
    nextActive.add(newId);
    setConfigs(nextConfigs);
    setActive(nextActive);
    persistIndicatorState(nextActive, nextConfigs);
    setEditingId(newId);
  };

  const triggerAlertForIndicator = (cfg: IndicatorConfig) => {
    if (viewMode === "focus") {
      setRightDrawer("alerts");
    } else {
      addWidget("alerts");
    }
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("mg-prefill-alert", {
          detail: {
            ruleType:
              cfg.baseType === "EMA"
                ? "EMA_CROSS"
                : cfg.baseType === "VWAP"
                ? "VWAP_CROSS"
                : cfg.baseType === "SUPERTREND"
                ? "SUPERTREND_CROSS"
                : cfg.baseType === "BOLL"
                ? "BOLL_TOUCH"
                : cfg.baseType === "RSI"
                ? "RSI_OVERBOUGHT"
                : "CROSS_PRICE",
            emaLength: cfg.length,
            interval,
            note: `${cfg.baseType} ${cfg.length} intercept on ${interval}`,
          },
        })
      );
    }, 80);
  };

  const triggerAlertAtPrice = (price: number, label: string) => {
    if (viewMode === "focus") setRightDrawer("alerts");
    else addWidget("alerts");
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("mg-prefill-alert", {
          detail: { ruleType: "CROSS_PRICE", targetPrice: price, interval, note: label },
        })
      );
    }, 80);
  };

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
    const map = new Map<string, CatalogItem[]>();
    for (const item of filteredCatalog) {
      const arr = map.get(item.category) ?? [];
      arr.push(item);
      map.set(item.category, arr);
    }
    return Array.from(map.entries());
  }, [filteredCatalog]);

  const editingConfig = editingId ? getCfg(editingId) : null;
  const editingTitle = editingConfig
    ? INDICATOR_CATALOG.find((x) => x.id === editingId)?.label ?? `${editingConfig.baseType} ${editingConfig.length}`
    : "";

  return (
    <div className="flex flex-col h-full select-none">
      {/* Top Pro Chart Toolbar: Intraday Intervals + Chart Types + Indicators + Live Countdown */}
      <div
        data-tour="chart-toolbar"
        className="relative flex items-center gap-1.5 px-3 py-1.5 border-b border-[var(--border)] bg-[var(--panel)]/80 flex-wrap shrink-0"
      >
        {/* Pinned Quick Intervals (1m, 5m, 15m, 30m, 1h, 4h, 1D, 1W) + Full Intervals Dropdown */}
        <div className="relative inline-flex items-center p-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
          {PINNED_INTERVALS.map((iv) => (
            <button
              key={iv}
              type="button"
              onClick={() => {
                setIntervalState(iv);
                if (iv === "1m" || iv === "5m") setRange("1D");
                else if (iv === "15m" || iv === "30m") setRange("5D");
                else if (iv === "1h") setRange("1M");
                else if (iv === "4h") setRange("3M");
                else if (iv === "1D") setRange("1Y");
                else if (iv === "1W") setRange("5Y");
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-mono font-semibold transition-all cursor-pointer ${
                interval === iv
                  ? "bg-[var(--amber)] text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              {iv}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIntervalsMenuOpen((v) => !v)}
            title="All intervals (1s, 1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 1D, 1W, 1M)"
            className={`px-1.5 py-1 rounded-md text-[10.5px] font-mono cursor-pointer ${
              !PINNED_INTERVALS.includes(interval as any)
                ? "bg-[var(--amber)] text-white font-bold"
                : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            {!PINNED_INTERVALS.includes(interval as any) ? `${interval} ▾` : "▾"}
          </button>

          {intervalsMenuOpen && (
            <div className="absolute left-0 top-9 w-68 rounded-2xl bg-[var(--panel)] border border-[var(--border-bright)] shadow-2xl z-50 p-2.5 space-y-2">
              {ALL_INTERVAL_GROUPS.map((grp) => {
                const disabledGroup = Boolean(grp.cryptoOnly && !wsPair);
                return (
                  <div key={grp.label}>
                    <div className="px-2 py-0.5 flex items-center justify-between text-[9.5px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                      <span>{grp.label}</span>
                      {disabledGroup && <span className="text-[9px] font-mono opacity-75">BTC/ETH/SOL only</span>}
                    </div>
                    <div className="grid grid-cols-2 gap-1 mt-0.5">
                      {grp.items.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          disabled={disabledGroup}
                          onClick={() => {
                            if (disabledGroup) return;
                            setIntervalState(it.id);
                            setIntervalsMenuOpen(false);
                          }}
                          className={`px-2 py-1 rounded-lg text-left text-[11.5px] font-mono whitespace-nowrap ${
                            disabledGroup
                              ? "opacity-35 cursor-not-allowed text-[var(--text-dim)]"
                              : interval === it.id
                              ? "bg-[var(--amber)] text-white font-bold cursor-pointer"
                              : "hover:bg-[var(--panel-2)] text-[var(--text)] cursor-pointer"
                          }`}
                        >
                          {it.name}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Chart Type Selector */}
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
          {CHART_TYPES.map((t) => (
            <button
              key={t}
              type="button"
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

        {/* All Indicators Picker Button + Custom EMA Launcher */}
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
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                pickerOpen ? "bg-white/20 text-white" : "bg-[var(--amber-soft)] text-[var(--amber)]"
              }`}
            >
              {active.size}
            </span>
          </button>

          {pickerOpen && (
            <div className="absolute left-0 top-9 w-[360px] max-h-[440px] rounded-2xl bg-[var(--panel)] border border-[var(--border-bright)] z-50 flex flex-col overflow-hidden shadow-2xl">
              <div className="p-2.5 border-b border-[var(--border)] flex items-center gap-2">
                <input
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search 29 indicators (EMA, SuperTrend, CVD…)"
                  className="flex-1 !py-1 !px-2.5 !text-[11.5px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPickerOpen(false);
                    addCustomEmaInstance(21);
                  }}
                  className="px-2 py-1 rounded-lg bg-[var(--amber-soft)] text-[var(--amber)] text-[10.5px] font-semibold hover:bg-[var(--amber)] hover:text-white cursor-pointer shrink-0"
                  title="Add a custom EMA with full settings"
                >
                  + Custom EMA
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="px-1.5 py-1 rounded-md text-[11px] text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                >
                  ✕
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
                          <div
                            key={item.id}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg transition-colors ${
                              on ? "bg-[var(--amber-soft)]" : "hover:bg-[var(--panel-2)]"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleIndicator(item.id)}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text)]">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: item.color }} />
                                <span>{item.label}</span>
                              </div>
                              <div className="text-[10.5px] text-[var(--text-dim)] truncate">{item.desc}</div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              {!["SR", "FVG", "PDH_PDL", "PIVOTS", "FIB"].includes(item.baseType) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!on) toggleIndicator(item.id);
                                    setPickerOpen(false);
                                    setEditingId(item.id);
                                  }}
                                  title={`Configure ${item.label} settings`}
                                  className="p-1 rounded hover:bg-[var(--panel)] text-[var(--text-secondary)] hover:text-[var(--amber)] cursor-pointer text-[11px]"
                                >
                                  ⚙
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleIndicator(item.id)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer ${
                                  on ? "text-[var(--amber)]" : "text-[var(--text-dim)]"
                                }`}
                              >
                                {on ? "ON" : "+"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Quick Indicator Chips + Volume Profile + Bar Replay + Snapshot/CSV + Live Stream Badge */}
        <div className="flex items-center gap-1 flex-wrap ml-auto">
          <button
            type="button"
            onClick={() => setShowVolumeProfile((v) => !v)}
            title="Toggle Visible-Range Volume Profile (VRVP) & Point of Control (POC) right-side histogram"
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold border transition-all cursor-pointer ${
              showVolumeProfile
                ? "bg-[var(--amber-soft)] border-[var(--amber)]/50 text-[var(--amber)]"
                : "bg-transparent border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            VP
          </button>

          <button
            type="button"
            onClick={() => {
              if (replayIdx !== null) {
                setReplayIdx(null);
                setReplayPlaying(false);
              } else if (rawCandles && rawCandles.length > 15) {
                setReplayIdx(Math.max(12, rawCandles.length - 40));
                setReplayPlaying(false);
              }
            }}
            title="Historical Candle-by-Candle Bar Replay (practice setups without lookahead)"
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold border transition-all cursor-pointer ${
              replayIdx !== null
                ? "bg-[var(--amber)] border-[var(--amber)] text-white"
                : "bg-transparent border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            ⏪ Replay
          </button>

          <button
            type="button"
            onClick={downloadChartSnapshot}
            title="Download high-DPI PNG chart snapshot"
            className="px-2 py-0.5 rounded-full text-[10.5px] font-mono border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--amber)] hover:border-[var(--amber)]/45 cursor-pointer"
          >
            📷
          </button>

          <button
            type="button"
            onClick={exportCsvData}
            title="Export visible OHLCV candle dataset to CSV"
            className="px-2 py-0.5 rounded-full text-[10.5px] font-mono border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--amber)] hover:border-[var(--amber)]/45 cursor-pointer"
          >
            CSV
          </button>

          {QUICK_CHIPS.map((ind) => {
            const isOn = active.has(ind);
            const cfg = configs[ind];
            const label =
              ind === "EMA20"
                ? `EMA ${cfg?.length ?? 20}`
                : ind === "EMA50"
                ? `EMA ${cfg?.length ?? 50}`
                : ind === "PDH_PDL"
                ? "PDH/PDL"
                : ind === "SUPERTREND"
                ? "SuperTrend"
                : ind;
            return (
              <div key={ind} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => toggleIndicator(ind)}
                  onDoubleClick={() => {
                    if (!["SR", "PDH_PDL", "FVG"].includes(ind)) setEditingId(ind);
                  }}
                  title={isOn && !["SR", "PDH_PDL", "FVG"].includes(ind) ? "Click to toggle · Double-click or click ⚙ for settings" : "Click to toggle"}
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-medium border transition-all cursor-pointer ${
                    isOn
                      ? "bg-[var(--amber-soft)] border-[var(--amber)]/45 text-[var(--amber)]"
                      : "bg-transparent border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)] hover:border-[var(--border-bright)]"
                  }`}
                >
                  {label}
                </button>
                {isOn && (ind === "EMA20" || ind === "EMA50") && (
                  <button
                    type="button"
                    onClick={() => setEditingId(ind)}
                    title={`Open ${label} Settings`}
                    className="ml-0.5 px-1 py-0.5 rounded text-[10px] text-[var(--text-dim)] hover:text-[var(--amber)] cursor-pointer"
                  >
                    ⚙
                  </button>
                )}
              </div>
            );
          })}

          {(() => {
            const nseClosed = isIndianSymbol(symbol) && !getNSEMarketState().open;
            if (nseClosed && liveStatus !== "ws") {
              return (
                <span
                  title="NSE session closed — showing latest closing/delayed session quote"
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--panel-2)] border border-[var(--border)] text-[var(--text-secondary)] text-[10px] font-mono font-semibold"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-dim)]" />
                  <span>NSE EOD</span>
                  {liveTickPrice ? <span>· {fmt(liveTickPrice)}</span> : null}
                </span>
              );
            }
            return (
              <span
                title={
                  liveStatus === "ws"
                    ? "Direct 1s Binance WebSocket Live Feed + Bar Close Countdown"
                    : "Live 3-second real-time price sync + Bar Close Countdown"
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--up-soft)] text-[var(--up)] text-[10px] font-mono font-semibold"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--up)] animate-pulse" />
                <span>{liveStatus === "ws" ? "LIVE WS" : "LIVE 3s"}</span>
                {liveTickPrice ? <span>· {fmt(liveTickPrice)}</span> : null}
                {countdown ? <span className="text-[var(--amber)]">· ⏱ {countdown}</span> : null}
              </span>
            );
          })()}
        </div>
      </div>

      {error && <div className="p-3 down text-xs">Error: {(error as Error).message}</div>}

      {/* Main Chart Canvas Stage */}
      <div className="relative flex-1 min-h-0 bg-[var(--chart-bg)]" onClick={handleCanvasClick}>
        {/* Left Floating Pro Drawing & Markup Rail */}
        <div
          className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1 p-1 rounded-xl bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--border)] shadow-lg"
          onClick={(e) => e.stopPropagation()}
        >
          {(
            [
              ["cursor", "✥", "Crosshair Cursor (Esc)"],
              ["hline", "─", "Horizontal Price / Alert Line"],
              ["trendline", "╱", "Trendline (click 2 points)"],
              ["fib", "Fib", "Fibonacci Retracement (0% – 100%)"],
              ["rr", "R:R", "Long / Short Risk-Reward Position Box"],
              ["measure", "📏", "Shaded Price Range % Ruler"],
            ] as const
          ).map(([toolId, icon, tip]) => (
            <button
              key={toolId}
              type="button"
              onClick={() => {
                setDraftAnchor(null);
                setMeasureAnchor(null);
                setDrawTool(drawTool === toolId ? "cursor" : toolId);
              }}
              title={tip}
              className={`w-7 h-7 rounded-lg flex items-center justify-center text-[10.5px] font-mono font-semibold cursor-pointer ${
                drawTool === toolId
                  ? "bg-[var(--amber)] text-white"
                  : "text-[var(--text-secondary)] hover:bg-[var(--panel-2)]"
              }`}
            >
              {icon}
            </button>
          ))}
          <div className="h-px bg-[var(--border)] mx-1 my-0.5" />
          <button
            type="button"
            onClick={() => setMagnetSnap((v) => !v)}
            title={`OHLC Magnet Snap (${magnetSnap ? "ON" : "OFF"})`}
            className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] cursor-pointer ${
              magnetSnap
                ? "bg-[var(--amber-soft)] text-[var(--amber)] border border-[var(--amber)]/40"
                : "text-[var(--text-dim)] hover:bg-[var(--panel-2)]"
            }`}
          >
            🧲
          </button>
          {proDrawings.length > 0 && (
            <button
              type="button"
              onClick={() => setProDrawings((p) => p.slice(0, -1))}
              title="Undo last drawing (Ctrl+Z)"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] text-[var(--text-secondary)] hover:bg-[var(--panel-2)] cursor-pointer"
            >
              ↩
            </button>
          )}
          {(drawnHLines.length > 0 || proDrawings.length > 0 || measureBox) && (
            <button
              type="button"
              onClick={() => {
                setDrawnHLines([]);
                setProDrawings([]);
                setDraftAnchor(null);
                setMeasureBox(null);
                setMeasureAnchor(null);
              }}
              title="Clear all chart drawings"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] text-[var(--down)] hover:bg-[var(--down-soft)] cursor-pointer"
            >
              🗑
            </button>
          )}
        </div>

        {/* Interactive OHLCV + Configurable Indicator Legend (with 👁 / ⚙ / 🔔 / ✕) */}
        {legend && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2.5 left-12 z-20 flex flex-col gap-1 text-[11px] font-mono bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--border)] px-2.5 py-1.5 rounded-xl max-w-[calc(100%-110px)]"
          >
            <div className="flex gap-2.5 flex-wrap items-center">
              <span className="font-sans font-bold text-[var(--text)]">
                {formatDisplaySymbol(symbol)} · <span className="text-[var(--amber)] font-mono">{interval}</span>
              </span>
              <span className="text-[var(--text-dim)]">O <span className="text-[var(--text)]">{fmt(legend.open)}</span></span>
              <span className="text-[var(--text-dim)]">H <span className="up">{fmt(legend.high)}</span></span>
              <span className="text-[var(--text-dim)]">L <span className="down">{fmt(legend.low)}</span></span>
              <span className="text-[var(--text-dim)]">
                C <span className={legend.close >= legend.open ? "up font-semibold" : "down font-semibold"}>{fmt(legend.close)}</span>
              </span>
              <span className="text-[var(--text-dim)]">
                Vol <span className="text-[var(--accent-blue)]">{legend.volume < 1000 ? legend.volume.toFixed(2) : fmtBig(legend.volume)}</span>
              </span>
            </div>

            {/* Active Configurable Indicators with 1-click Settings Gear & Alert Bell */}
            {computedIndicators.filter((i) => i.cfg.showInLegend).length > 0 && (
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px]">
                {computedIndicators
                  .filter((i) => i.cfg.showInLegend)
                  .map((item) => {
                    const valAtBar = item.map?.get(legend.time) ?? item.lastVal;
                    const decimals = item.cfg.precision === "auto" ? 2 : item.cfg.precision;
                    return (
                      <div
                        key={item.id}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--panel-2)]/80 border border-[var(--border)] ${
                          !item.cfg.visible ? "opacity-45" : ""
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: item.cfg.color }} />
                        <span className="text-[var(--text-secondary)]">{item.label}</span>
                        {valAtBar !== undefined && (
                          <span className="font-bold text-[var(--text)]">
                            {fmt(valAtBar, decimals)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateIndicatorConfig(item.id, { ...item.cfg, visible: !item.cfg.visible })
                          }
                          title={item.cfg.visible ? "Hide plot" : "Show plot"}
                          className="ml-0.5 text-[10px] text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                        >
                          {item.cfg.visible ? "👁" : "🚫"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(item.id)}
                          title={`Configure ${item.label} (Length, Source, Color, Line Style, Offset)`}
                          className="text-[10.5px] text-[var(--text-dim)] hover:text-[var(--amber)] cursor-pointer"
                        >
                          ⚙
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerAlertForIndicator(item.cfg)}
                          title={`Notify when price intercepts ${item.label}`}
                          className="text-[10px] text-[var(--text-dim)] hover:text-[var(--up)] cursor-pointer"
                        >
                          🔔
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleIndicator(item.id)}
                          title={`Remove ${item.label}`}
                          className="text-[10px] text-[var(--text-dim)] hover:text-[var(--down)] cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Drawn Lines & Markup Tool Instructions */}
            {(drawnHLines.length > 0 || proDrawings.length > 0 || measureBox || drawTool !== "cursor") && (
              <div className="flex flex-wrap gap-2 items-center pt-0.5 text-[10.5px]">
                {drawTool !== "cursor" && (
                  <span className="text-[var(--amber)] font-sans font-semibold">
                    {drawTool === "hline"
                      ? "Click chart to place horizontal level line…"
                      : !draftAnchor
                      ? `${drawTool.toUpperCase()}: click start point on chart…`
                      : `${drawTool.toUpperCase()} start ${fmt(draftAnchor.price)} — click end point…`}
                  </span>
                )}
                {measureBox && (
                  <span className="px-2 py-0.5 rounded bg-[var(--amber-soft)] text-[var(--amber)] font-semibold">
                    Δ {fmt(measureBox.p2 - measureBox.p1)} ({(((measureBox.p2 - measureBox.p1) / measureBox.p1) * 100).toFixed(2)}%)
                  </span>
                )}
                {drawnHLines.map((hl) => (
                  <span
                    key={hl.id}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--panel-2)] border border-[var(--amber)]/40 text-[var(--amber)]"
                  >
                    <span>─ {fmt(hl.price)}</span>
                    <button
                      type="button"
                      onClick={() => triggerAlertAtPrice(hl.price, `Drawn line @ ${fmt(hl.price)}`)}
                      title="Create notification when price touches this line"
                      className="hover:text-[var(--up)] cursor-pointer"
                    >
                      🔔
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawnHLines((p) => p.filter((x) => x.id !== hl.id))}
                      className="hover:text-[var(--down)] cursor-pointer"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div ref={containerRef} className="w-full h-full" />

        {/* Right-Side Volume Profile + POC + Pro SVG Drawings + Bar Replay Deck */}
        <ChartProOverlay
          chart={chartRef.current}
          mainSeries={mainSeriesRef.current}
          containerWidth={canvasDims.w}
          containerHeight={canvasDims.h}
          showVolumeProfile={showVolumeProfile}
          volumeBuckets={visibleVolumeBuckets}
          drawings={proDrawings}
          draftAnchor={draftAnchor}
          hoverPoint={hoverPoint}
          activeTool={drawTool}
          viewTick={viewTick}
          replayActive={replayIdx !== null}
          replayPlaying={replayPlaying}
          replaySpeed={replaySpeed}
          replayIdx={replayIdx ?? 0}
          totalCandles={rawCandles?.length ?? 0}
          onReplayTogglePlay={() => setReplayPlaying((v) => !v)}
          onReplayStep={(delta) =>
            setReplayIdx((prev) => {
              if (prev === null || !rawCandles) return prev;
              return Math.max(10, Math.min(rawCandles.length - 1, prev + delta));
            })
          }
          onReplaySpeedChange={(spd) => setReplaySpeed(spd)}
          onReplayExit={() => {
            setReplayIdx(null);
            setReplayPlaying(false);
          }}
        />

        {/* Scroll-to-Realtime Floating Button (appears when panned left into history) */}
        {isScrolledBack && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              scrollToRealtime();
            }}
            title="Jump back to live real-time candle"
            className="absolute bottom-9 right-24 z-20 px-2.5 py-1 rounded-full bg-[var(--amber)] text-white font-mono text-[11px] font-bold shadow-lg hover:opacity-95 cursor-pointer flex items-center gap-1"
          >
            <span>Live</span>
            <span>»</span>
          </button>
        )}

        {/* Floating Zoom & Fit Pill */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--border)] shadow-sm"
        >
          <button
            type="button"
            onClick={() => zoomChart(1.3)}
            title="Zoom out (or scroll mouse wheel down)"
            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--panel-2)] text-sm font-mono cursor-pointer"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => zoomChart(0.75)}
            title="Zoom in (or scroll mouse wheel up)"
            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--panel-2)] text-sm font-mono cursor-pointer"
          >
            +
          </button>
          <div className="w-px h-3.5 bg-[var(--border)] mx-0.5" />
          <button
            type="button"
            onClick={resetZoom}
            title="Fit all candles & reset price limits"
            className="px-2 h-6 rounded-full text-[10.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--amber)] hover:bg-[var(--panel-2)] transition-colors cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Bottom Chart Footer: Visible Range Presets + Scale Mode Toggles (Auto / % / Log) */}
      <div className="flex items-center justify-between gap-2 px-3 py-1 border-t border-[var(--border)] bg-[var(--panel)]/80 text-[11px] font-mono shrink-0">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {RANGE_PRESETS.map((rp) => (
            <button
              key={rp.label}
              type="button"
              onClick={() => {
                setRange(rp.range);
                setIntervalState(rp.defaultInterval);
              }}
              className={`px-2 py-0.5 rounded text-[10.5px] font-semibold transition-colors cursor-pointer ${
                range === rp.range
                  ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                  : "text-[var(--text-dim)] hover:text-[var(--text)]"
              }`}
            >
              {rp.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setScaleMode((m) => (m === "percent" ? "normal" : "percent"))}
            title="Toggle Percentage Price Scale (%)"
            className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold cursor-pointer ${
              scaleMode === "percent"
                ? "bg-[var(--amber)] text-white"
                : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            %
          </button>
          <button
            type="button"
            onClick={() => setScaleMode((m) => (m === "log" ? "normal" : "log"))}
            title="Toggle Logarithmic Price Scale"
            className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold cursor-pointer ${
              scaleMode === "log"
                ? "bg-[var(--amber)] text-white"
                : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            log
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoScale((v) => !v);
              setPriceMarginFactor(0.08);
            }}
            title="Auto-fit vertical price limits (scroll wheel on right price axis to stretch manually)"
            className={`px-2 py-0.5 rounded text-[10.5px] font-semibold cursor-pointer ${
              autoScale
                ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            auto
          </button>
        </div>
      </div>

      {/* Full 3-Tab Indicator Settings Modal (Inputs · Style · Visibility) */}
      {editingId && editingConfig && (
        <IndicatorSettingsModal
          config={editingConfig}
          title={editingTitle}
          onSave={(next) => updateIndicatorConfig(editingId, next)}
          onReset={() => {
            updateIndicatorConfig(editingId, makeDefaultConfig(editingId));
            setEditingId(null);
          }}
          onAddDuplicateEma={(len, currentDraft) =>
            addCustomEmaInstance(len, { id: editingId, cfg: currentDraft })
          }
          onCreateAlert={(cfg) => {
            setEditingId(null);
            triggerAlertForIndicator(cfg);
          }}
          onClose={() => setEditingId(null)}
        />
      )}
    </div>
  );
}
