"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatDisplaySymbol } from "@openterminal/shared";
import { apiGet, fmt, type MacroData, type Quote } from "../lib/api";
import {
  useTerminal,
  type BottomDrawerTab,
  type RightDrawerTab,
} from "../store/terminal";
import ChartWidget from "./widgets/ChartWidget";
import QuoteWidget from "./widgets/QuoteWidget";
import WatchlistWidget from "./widgets/WatchlistWidget";
import TradeLabWidget from "./widgets/TradeLabWidget";
import TradePilotWidget from "./widgets/TradePilotWidget";
import SetupRadarWidget from "./widgets/SetupRadarWidget";
import AlertsWidget from "./widgets/AlertsWidget";
import NewsWidget from "./widgets/NewsWidget";
import MacroWidget from "./widgets/MacroWidget";
import PortfolioWidget from "./widgets/PortfolioWidget";
import ScreenerWidget from "./widgets/ScreenerWidget";
import OptionsWidget from "./widgets/OptionsWidget";
import HeatmapWidget from "./widgets/HeatmapWidget";
import CryptoWidget from "./widgets/CryptoWidget";
import InsiderWidget from "./widgets/InsiderWidget";
import RecapWidget from "./widgets/RecapWidget";
import WidgetErrorBoundary from "./WidgetErrorBoundary";

type RailItem = {
  id: RightDrawerTab;
  label: string;
  badge?: string;
  icon: React.ReactNode;
};

const ic = {
  className: "w-[18px] h-[18px]",
  fill: "none",
  viewBox: "0 0 24 24",
  stroke: "currentColor",
  strokeWidth: 1.85,
} as const;

const RAIL_ITEMS: RailItem[] = [
  {
    id: "tradelab",
    label: "Trade Lab & Time Machine",
    badge: "10k",
    icon: (
      <svg {...ic}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
      </svg>
    ),
  },
  {
    id: "watchlist",
    label: "Watchlist & Key Stats",
    icon: (
      <svg {...ic}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
      </svg>
    ),
  },
  {
    id: "pilot",
    label: "Trade Pilot Co-Pilot",
    icon: (
      <svg {...ic}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
      </svg>
    ),
  },
  {
    id: "radar",
    label: "Setup Radar Scanner",
    icon: (
      <svg {...ic}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    id: "alerts",
    label: "Price Alerts",
    icon: (
      <svg {...ic}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
      </svg>
    ),
  },
  {
    id: "news",
    label: "News & Macro",
    icon: (
      <svg {...ic}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
      </svg>
    ),
  },
  {
    id: "guide",
    label: "Beginner Tools Guide",
    icon: (
      <svg {...ic}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
];

const DRAWER_TITLES: Record<RightDrawerTab, string> = {
  tradelab: "Trade Lab · 10k Time Machine",
  watchlist: "Watchlist & Quote Stats",
  pilot: "Trade Pilot · Quant Co-Pilot",
  radar: "Setup Radar · Live Scanner",
  alerts: "Price Alerts",
  news: "India News & Macro",
  guide: "Market Grid Tools Guide",
};

const BOTTOM_TABS: Array<{ id: BottomDrawerTab; label: string; requiresCrypto?: boolean }> = [
  { id: "portfolio", label: "Paper Trading & Portfolio" },
  { id: "screener", label: "NSE Screener" },
  { id: "options", label: "F&O Options" },
  { id: "heatmap", label: "Sector Heatmap" },
  { id: "insider", label: "Insider & Congress" },
  { id: "crypto", label: "Crypto Desk", requiresCrypto: true },
  { id: "recap", label: "Daily Recap" },
];

function ToolsGuidePanel({ onOpen }: { onOpen: (tab: RightDrawerTab) => void }) {
  const cards: Array<{ title: string; badge: string; desc: string; target?: RightDrawerTab }> = [
    {
      title: "10,000-Replay Time Machine",
      badge: "Probability",
      desc: "Simulates 10,000 possible future price paths from the stock's real recent candles to show the exact probability of hitting your Target before your Stop-Loss.",
      target: "tradelab",
    },
    {
      title: "Trade Planner & Risk Guardrail",
      badge: "Safety",
      desc: "Enter your budget and max risk (e.g. 2%). Market Grid automatically calculates safe share quantity, Risk:Reward ratio, and flags risky setups before you paper trade.",
      target: "tradelab",
    },
    {
      title: "Chart Overlays: S/R, FVG & Heikin Ashi",
      badge: "Chart",
      desc: "Toggle 'SR' for auto Support/Resistance lines, 'FVG' for Fair Value Gap zones, and switch to 'Heikin Ashi' candles to see smooth trend direction without noise.",
    },
    {
      title: "Trade Pilot Co-Pilot",
      badge: "Plain English",
      desc: "Ask simple questions about the current chart — no jargon. Runs 100% free locally, with optional Local GPU (Ollama) support if you run models on your PC.",
      target: "pilot",
    },
    {
      title: "Setup Radar Scanner",
      badge: "Discovery",
      desc: "Scans top Indian & US stocks for Breakout, Momentum, Oversold, and Pullback setups so you don't have to check charts one by one.",
      target: "radar",
    },
    {
      title: "Cloud Price Alerts",
      badge: "Alerts",
      desc: "Set Above or Below price triggers for any stock. Alerts sync with your Google account and fire browser notifications when hit.",
      target: "alerts",
    },
  ];

  return (
    <div className="p-3 space-y-2.5 text-[12px]">
      <div className="p-3 rounded-xl bg-[var(--amber-soft)] border border-[var(--amber)]/25">
        <div className="font-display font-bold text-[13px] text-[var(--text)]">
          New to Trading? Start Here
        </div>
        <p className="text-[11.5px] text-[var(--text-secondary)] mt-1 leading-relaxed">
          Every pro tool in Market Grid is built to be clear and risk-aware. Pick any tool below to jump right in.
        </p>
      </div>
      {cards.map((c) => (
        <div
          key={c.title}
          className="p-3 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--text)] text-[12.5px]">{c.title}</span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--panel)] border border-[var(--border)] text-[9.5px] font-mono text-[var(--amber)]">
              {c.badge}
            </span>
          </div>
          <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">{c.desc}</p>
          {c.target && (
            <button
              onClick={() => onOpen(c.target!)}
              className="mt-1 text-[11px] font-semibold text-[var(--amber)] hover:underline cursor-pointer"
            >
              Open Tool →
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export default function FocusWorkspace() {
  const activeSymbol = useTerminal((s) => s.activeSymbol);
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const rightDrawer = useTerminal((s) => s.rightDrawer);
  const setRightDrawer = useTerminal((s) => s.setRightDrawer);
  const bottomDrawer = useTerminal((s) => s.bottomDrawer);
  const setBottomDrawer = useTerminal((s) => s.setBottomDrawer);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);

  const [newsTab, setNewsTab] = useState<"news" | "macro">("news");
  const [isMobile, setIsMobile] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chart" | "tradelab" | "watchlist" | "radar" | "alerts" | "portfolio">("chart");

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!isMobile) return;
    if (rightDrawer === "alerts") setMobileTab("alerts");
    else if (rightDrawer === "tradelab") setMobileTab("tradelab");
    else if (rightDrawer === "watchlist") setMobileTab("watchlist");
    else if (rightDrawer === "radar") setMobileTab("radar");
  }, [isMobile, rightDrawer]);

  const { data: quote } = useQuery({
    queryKey: ["quote", activeSymbol],
    queryFn: async () => (await apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(activeSymbol)}`))[0],
    refetchInterval: 15_000,
  });

  const { data: macro } = useQuery({
    queryKey: ["macro", "in"],
    queryFn: () => apiGet<MacroData>("/api/macro?region=in"),
    refetchInterval: 30_000,
  });

  const nifty = macro?.indexes.find((i) => i.symbol === "^NSEI");
  const sensex = macro?.indexes.find((i) => i.symbol === "^BSESN");
  const currency = quote?.currency === "INR" ? "₹" : "$";
  const pct = quote?.changePercent ?? 0;
  const up = pct >= 0;

  if (isMobile) {
    return (
      <div className="flex flex-col h-full bg-[var(--bg)]">
        <div className="flex-1 overflow-auto p-2.5 space-y-2.5">
          {mobileTab === "chart" && (
            <div className="terminal-panel h-[420px]">
              <div className="panel-title">
                <span className="flex items-center gap-2">
                  <span>{formatDisplaySymbol(activeSymbol)}</span>
                  {quote?.price != null && (
                    <span className={`font-mono text-xs ${up ? "up" : "down"}`}>
                      {currency}{fmt(quote.price)} ({up ? "+" : ""}{fmt(pct)}%)
                    </span>
                  )}
                </span>
              </div>
              <div className="flex-1 min-h-0">
                <ChartWidget widget={{ id: "f-m-chart", type: "chart", linked: true }} />
              </div>
            </div>
          )}
          {mobileTab === "tradelab" && (
            <div className="terminal-panel min-h-full">
              <div className="panel-title"><span>Trade Lab · 10k Time Machine</span></div>
              <TradeLabWidget />
            </div>
          )}
          {mobileTab === "watchlist" && (
            <div className="terminal-panel min-h-full">
              <div className="panel-title"><span>Watchlist</span></div>
              <WatchlistWidget />
            </div>
          )}
          {mobileTab === "radar" && (
            <div className="terminal-panel min-h-full">
              <div className="panel-title"><span>Setup Radar</span></div>
              <SetupRadarWidget />
            </div>
          )}
          {mobileTab === "alerts" && (
            <div className="terminal-panel min-h-full">
              <div className="panel-title"><span>Price &amp; EMA Intercept Alerts</span></div>
              <AlertsWidget />
            </div>
          )}
          {mobileTab === "portfolio" && (
            <div className="terminal-panel min-h-full">
              <div className="panel-title"><span>Paper Trading & Portfolio</span></div>
              <PortfolioWidget />
            </div>
          )}
        </div>
        <nav className="flex border-t border-[var(--border)] bg-[var(--panel)] px-1.5 py-1.5 gap-1 shrink-0">
          {(
            [
              ["chart", "Chart"],
              ["tradelab", "Lab"],
              ["watchlist", "Watch"],
              ["radar", "Radar"],
              ["alerts", "Alerts"],
              ["portfolio", "Portfolio"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setMobileTab(id);
                if (id === "alerts") setRightDrawer("alerts");
                else if (rightDrawer === "alerts") setRightDrawer("tradelab");
              }}
              className={`flex-1 py-2 rounded-lg text-[10.5px] font-semibold cursor-pointer ${
                mobileTab === id ? "bg-[var(--amber-soft)] text-[var(--amber)]" : "text-[var(--text-dim)]"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[var(--bg)] overflow-hidden">
      {/* Upper Area: Full-Bleed Chart + Optional Slide-Out Drawer + Right Icon Rail */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Main Full-Bleed Chart Stage */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--chart-bg)]">
          {/* Compact Live Ticker Strip */}
          <div className="flex items-center justify-between gap-3 px-4 py-1.5 bg-[var(--panel)] border-b border-[var(--border)] shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-display font-bold text-[15px] text-[var(--text)] tracking-tight">
                {formatDisplaySymbol(activeSymbol)}
              </span>
              {quote?.name && (
                <span className="hidden lg:inline text-[12px] text-[var(--text-dim)] truncate max-w-[240px]">
                  {quote.name}
                </span>
              )}
              {quote?.price != null && (
                <div className="flex items-center gap-2 font-mono">
                  <span className="text-[15px] font-bold text-[var(--text)]">
                    {currency}{fmt(quote.price)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      up ? "bg-[var(--up-soft)] text-[var(--up)]" : "bg-[var(--down-soft)] text-[var(--down)]"
                    }`}
                  >
                    {up ? "+" : ""}
                    {fmt(quote.change)} ({up ? "+" : ""}
                    {fmt(pct)}%)
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 text-[11.5px]">
              {quote?.high != null && quote?.low != null && (
                <span className="hidden xl:inline font-mono text-[var(--text-dim)]">
                  H <span className="text-[var(--text)]">{fmt(quote.high)}</span> · L{" "}
                  <span className="text-[var(--text)]">{fmt(quote.low)}</span>
                </span>
              )}
              <button
                onClick={() => setRightDrawer(rightDrawer === "tradelab" ? null : "tradelab")}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                  rightDrawer === "tradelab"
                    ? "bg-[var(--amber)] text-white"
                    : "bg-[var(--amber-soft)] text-[var(--amber)] hover:opacity-90"
                }`}
              >
                10k Time Machine
              </button>
            </div>
          </div>

          {/* Interactive Chart Canvas */}
          <div className="flex-1 min-h-0">
            <WidgetErrorBoundary name="Focus Chart">
              <ChartWidget widget={{ id: "focus-chart", type: "chart", linked: true }} />
            </WidgetErrorBoundary>
          </div>
        </div>

        {/* Slide-Out Pro Tool Drawer */}
        {rightDrawer && (
          <aside className="w-[340px] xl:w-[376px] bg-[var(--panel)] border-l border-[var(--border)] flex flex-col shrink-0 min-h-0 overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border)] shrink-0">
              <span className="font-display font-bold text-[13px] text-[var(--text)] truncate">
                {DRAWER_TITLES[rightDrawer]}
              </span>
              <button
                onClick={() => setRightDrawer(null)}
                title="Collapse drawer"
                className="p-1 rounded-md text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-[var(--panel-2)] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0">
              <WidgetErrorBoundary name={DRAWER_TITLES[rightDrawer]}>
                {rightDrawer === "tradelab" && <TradeLabWidget />}
                {rightDrawer === "watchlist" && (
                  <div className="divide-y divide-[var(--border)]">
                    <div className="max-h-[52%] overflow-auto">
                      <WatchlistWidget />
                    </div>
                    <div>
                      <div className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)] bg-[var(--panel-2)]/60">
                        Key Stats · {formatDisplaySymbol(activeSymbol)}
                      </div>
                      <QuoteWidget widget={{ id: "focus-quote", type: "quote", linked: true }} />
                    </div>
                  </div>
                )}
                {rightDrawer === "pilot" && <TradePilotWidget />}
                {rightDrawer === "radar" && <SetupRadarWidget />}
                {rightDrawer === "alerts" && <AlertsWidget />}
                {rightDrawer === "news" && (
                  <div className="flex flex-col h-full">
                    <div className="flex gap-1 p-2 border-b border-[var(--border)]">
                      <button
                        onClick={() => setNewsTab("news")}
                        className={`flex-1 py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer ${
                          newsTab === "news" ? "bg-[var(--amber-soft)] text-[var(--amber)]" : "text-[var(--text-dim)]"
                        }`}
                      >
                        India News
                      </button>
                      <button
                        onClick={() => setNewsTab("macro")}
                        className={`flex-1 py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer ${
                          newsTab === "macro" ? "bg-[var(--amber-soft)] text-[var(--amber)]" : "text-[var(--text-dim)]"
                        }`}
                      >
                        Macro & Indices
                      </button>
                    </div>
                    <div className="flex-1 overflow-auto">
                      {newsTab === "news" ? (
                        <NewsWidget widget={{ id: "focus-news", type: "news", linked: true }} />
                      ) : (
                        <MacroWidget />
                      )}
                    </div>
                  </div>
                )}
                {rightDrawer === "guide" && <ToolsGuidePanel onOpen={(tab) => setRightDrawer(tab)} />}
              </WidgetErrorBoundary>
            </div>
          </aside>
        )}

        {/* Slim Right Icon Rail (52px) */}
        <nav className="w-[52px] bg-[var(--panel)] border-l border-[var(--border)] flex flex-col items-center py-2.5 gap-1.5 shrink-0 select-none">
          {RAIL_ITEMS.map((item) => {
            const isOpen = rightDrawer === item.id;
            return (
              <button
                key={item.id}
                data-tour={`rail-${item.id}`}
                onClick={() => setRightDrawer(isOpen ? null : item.id)}
                title={item.label}
                className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  isOpen
                    ? "bg-[var(--amber)] text-white shadow-sm"
                    : "text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-[var(--panel-2)]"
                }`}
              >
                {item.icon}
                {item.badge && !isOpen && (
                  <span className="absolute -top-1 -right-1 px-1 rounded bg-[var(--amber)] text-white text-[8px] font-mono font-bold leading-tight">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Expandable Bottom Drawer */}
      {bottomDrawer && (
        <div className="h-[280px] bg-[var(--panel)] border-t border-[var(--border)] flex flex-col shrink-0">
          <div className="flex items-center justify-between px-4 py-1.5 bg-[var(--panel-2)]/70 border-b border-[var(--border)] shrink-0">
            <span className="font-display font-bold text-[12px] text-[var(--text)]">
              {BOTTOM_TABS.find((t) => t.id === bottomDrawer)?.label}
            </span>
            <button
              onClick={() => setBottomDrawer(null)}
              className="text-[11px] text-[var(--text-dim)] hover:text-[var(--text)] px-2 py-0.5 rounded hover:bg-[var(--panel)] cursor-pointer"
            >
              Collapse ↓
            </button>
          </div>
          <div className="flex-1 overflow-auto min-h-0">
            <WidgetErrorBoundary name={bottomDrawer}>
              {bottomDrawer === "portfolio" && <PortfolioWidget />}
              {bottomDrawer === "screener" && <ScreenerWidget />}
              {bottomDrawer === "options" && (
                <OptionsWidget widget={{ id: "focus-options", type: "options", linked: true }} />
              )}
              {bottomDrawer === "heatmap" && <HeatmapWidget />}
              {bottomDrawer === "insider" && (
                <InsiderWidget widget={{ id: "focus-insider", type: "insider", linked: true }} />
              )}
              {bottomDrawer === "crypto" && <CryptoWidget />}
              {bottomDrawer === "recap" && <RecapWidget />}
            </WidgetErrorBoundary>
          </div>
        </div>
      )}

      {/* Compact Bottom Status & Drawer Bar (34px) */}
      <footer
        data-tour="bottom-bar"
        className="h-[34px] bg-[var(--panel)] border-t border-[var(--border)] px-3 flex items-center justify-between gap-2 shrink-0 select-none"
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {BOTTOM_TABS.filter((t) => !t.requiresCrypto || enabledMarkets.crypto).map((t) => {
            const active = bottomDrawer === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setBottomDrawer(active ? null : t.id)}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? "bg-[var(--amber-soft)] text-[var(--amber)] font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--panel-2)]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Live Nifty & Sensex Mini-Tickers */}
        <div className="hidden lg:flex items-center gap-3 text-[11px] font-mono shrink-0">
          {nifty && (
            <button
              onClick={() => setActiveSymbol(nifty.symbol)}
              className="flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
            >
              <span className="text-[var(--text-dim)]">NIFTY</span>
              <span className="text-[var(--text)] font-semibold">{fmt(nifty.price, 1)}</span>
              <span className={(nifty.changePercent ?? 0) >= 0 ? "up" : "down"}>
                {(nifty.changePercent ?? 0) >= 0 ? "+" : ""}
                {fmt(nifty.changePercent)}%
              </span>
            </button>
          )}
          {sensex && (
            <button
              onClick={() => setActiveSymbol(sensex.symbol)}
              className="flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
            >
              <span className="text-[var(--text-dim)]">SENSEX</span>
              <span className="text-[var(--text)] font-semibold">{fmt(sensex.price, 1)}</span>
              <span className={(sensex.changePercent ?? 0) >= 0 ? "up" : "down"}>
                {(sensex.changePercent ?? 0) >= 0 ? "+" : ""}
                {fmt(sensex.changePercent)}%
              </span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
