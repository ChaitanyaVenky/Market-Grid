"use client";

import { useEffect, useRef, useState } from "react";
import GridLayout, { WidthProvider } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { normalizeSymbol, formatDisplaySymbol } from "@openterminal/shared";
import { useTerminal, type WidgetInstance, type WidgetType } from "../store/terminal";
import QuoteWidget from "./widgets/QuoteWidget";
import ChartWidget from "./widgets/ChartWidget";
import WatchlistWidget from "./widgets/WatchlistWidget";
import NewsWidget from "./widgets/NewsWidget";
import HeatmapWidget from "./widgets/HeatmapWidget";
import ScreenerWidget from "./widgets/ScreenerWidget";
import CryptoWidget from "./widgets/CryptoWidget";
import MacroWidget from "./widgets/MacroWidget";
import OptionsWidget from "./widgets/OptionsWidget";
import PortfolioWidget from "./widgets/PortfolioWidget";
import AiWidget from "./widgets/AiWidget";
import CalendarWidget from "./widgets/CalendarWidget";
import InsiderWidget from "./widgets/InsiderWidget";
import TvWidget from "./widgets/TvWidget";
import RecapWidget from "./widgets/RecapWidget";
import TradeLabWidget from "./widgets/TradeLabWidget";
import TradePilotWidget from "./widgets/TradePilotWidget";
import AlertsWidget from "./widgets/AlertsWidget";
import SetupRadarWidget from "./widgets/SetupRadarWidget";
import WidgetErrorBoundary from "./WidgetErrorBoundary";

const Grid = WidthProvider(GridLayout);

function WidgetBody({ widget }: { widget: WidgetInstance }) {
  switch (widget.type) {
    case "quote": return <QuoteWidget widget={widget} />;
    case "chart": return <ChartWidget widget={widget} />;
    case "watchlist": return <WatchlistWidget />;
    case "news": return <NewsWidget widget={widget} />;
    case "heatmap": return <HeatmapWidget />;
    case "screener": return <ScreenerWidget />;
    case "crypto": return <CryptoWidget />;
    case "macro": return <MacroWidget />;
    case "options": return <OptionsWidget widget={widget} />;
    case "portfolio": return <PortfolioWidget />;
    case "ai": return <AiWidget />;
    case "calendar": return <CalendarWidget />;
    case "insider": return <InsiderWidget widget={widget} />;
    case "tv": return <TvWidget />;
    case "recap": return <RecapWidget />;
    case "tradelab": return <TradeLabWidget />;
    case "pilot": return <TradePilotWidget />;
    case "alerts": return <AlertsWidget />;
    case "radar": return <SetupRadarWidget />;
  }
}

function SymbolTag({ widget, activeSymbol }: { widget: WidgetInstance; activeSymbol: string }) {
  const setWidgetSymbol = useTerminal((s) => s.setWidgetSymbol);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = widget.linked ? activeSymbol : widget.symbol ?? activeSymbol;

  useEffect(() => {
    if (!editing) return;
    setDraft(shown);
    requestAnimationFrame(() => inputRef.current?.select());
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value.toUpperCase())}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            const v = normalizeSymbol(draft);
            if (v) setWidgetSymbol(widget.id, v);
            setEditing(false);
          }
          if (e.key === "Escape") setEditing(false);
        }}
        onBlur={() => setEditing(false)}
        className="w-28 !py-0.5 !px-2 !text-[11px] font-mono bg-[var(--bg)] border border-[var(--amber)] rounded-md text-[var(--text)]"
      />
    );
  }

  return (
    <button
      type="button"
      className="px-2 py-0.5 rounded-full bg-[var(--panel-2)] border border-[var(--border)] text-[11px] font-mono font-semibold text-[var(--amber)] hover:border-[var(--amber)]/50 transition-colors cursor-pointer"
      title="Click to change this panel's ticker"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={() => setEditing(true)}
    >
      {formatDisplaySymbol(shown)}
    </button>
  );
}

const TITLES: Record<string, string> = {
  quote: "Quote & Key Stats",
  chart: "Interactive Chart",
  watchlist: "India Watchlist",
  news: "Market News",
  heatmap: "Sector Heatmap",
  screener: "Stock Screener",
  crypto: "Crypto Desk",
  macro: "Macro & Indexes",
  options: "F&O Options Chain",
  portfolio: "Portfolio",
  ai: "AI Assistant",
  calendar: "Market Calendar",
  insider: "US Insider Trades",
  tv: "Live TV",
  recap: "Daily Recap",
  tradelab: "Trade Lab · 10k Time Machine",
  pilot: "Trade Pilot Co-Pilot",
  alerts: "Price Alerts",
  radar: "Setup Radar Scanner",
};

const MOBILE_TABS: Array<{ id: WidgetType; label: string }> = [
  { id: "macro", label: "Markets" },
  { id: "watchlist", label: "Watch" },
  { id: "chart", label: "Chart" },
  { id: "screener", label: "Screener" },
  { id: "portfolio", label: "Portfolio" },
];

export default function Workspace() {
  const widgets = useTerminal((s) => s.widgets);
  const layout = useTerminal((s) => s.layout);
  const setLayout = useTerminal((s) => s.setLayout);
  const removeWidget = useTerminal((s) => s.removeWidget);
  const toggleLinked = useTerminal((s) => s.toggleLinked);
  const activeSymbol = useTerminal((s) => s.activeSymbol);

  const [isMobile, setIsMobile] = useState(false);
  const [mobileTab, setMobileTab] = useState<WidgetType>("macro");

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const symbolAware = new Set(["quote", "chart", "news", "options", "insider", "tradelab", "pilot", "alerts"]);

  // Responsive mobile-web experience matching the Android app's 5-tab layout
  if (isMobile) {
    return (
      <div className="flex flex-col h-full bg-[var(--bg)]">
        <div className="flex-1 overflow-auto p-3 space-y-3">
          {mobileTab === "chart" ? (
            <>
              <div className="terminal-panel h-80">
                <div className="panel-title">
                  <span className="flex items-center gap-2">
                    <span>Chart</span>
                    <span className="pill-neutral text-[var(--amber)]">{formatDisplaySymbol(activeSymbol)}</span>
                  </span>
                </div>
                <div className="flex-1 min-h-0">
                  <ChartWidget widget={{ id: "m-chart", type: "chart", linked: true }} />
                </div>
              </div>
              <div className="terminal-panel">
                <div className="panel-title">
                  <span className="flex items-center gap-2">
                    <span>Quote & Key Stats</span>
                    <span className="pill-neutral text-[var(--amber)]">{formatDisplaySymbol(activeSymbol)}</span>
                  </span>
                </div>
                <QuoteWidget widget={{ id: "m-quote", type: "quote", linked: true }} />
              </div>
              <div className="terminal-panel">
                <div className="panel-title">
                  <span>News · {formatDisplaySymbol(activeSymbol)}</span>
                </div>
                <NewsWidget widget={{ id: "m-news", type: "news", linked: true }} />
              </div>
            </>
          ) : (
            <div className="terminal-panel min-h-full">
              <div className="panel-title">
                <span>{TITLES[mobileTab]}</span>
              </div>
              <div className="flex-1 overflow-auto">
                <WidgetBody widget={{ id: `m-${mobileTab}`, type: mobileTab, linked: true }} />
              </div>
            </div>
          )}
        </div>

        <nav className="flex border-t border-[var(--border)] bg-[var(--panel)]/95 backdrop-blur-md px-2 py-1.5 gap-1 shrink-0">
          {MOBILE_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setMobileTab(t.id)}
              className={`flex-1 py-2 rounded-lg text-[11px] font-semibold transition-all ${
                mobileTab === t.id
                  ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                  : "text-[var(--text-dim)] hover:text-[var(--text)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    );
  }

  return (
    <div className="p-3 min-h-full bg-[var(--bg)]">
      <Grid
        className="layout"
        layout={layout}
        cols={12}
        rowHeight={34}
        margin={[16, 16]}
        containerPadding={[4, 4]}
        draggableHandle=".panel-title"
        onLayoutChange={(l) => setLayout(l.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })))}
      >
        {widgets.map((w) => (
          <div key={w.id}>
            <div className="terminal-panel">
              <div className="panel-title">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="truncate">{TITLES[w.type]}</span>
                  {symbolAware.has(w.type) && <SymbolTag widget={w} activeSymbol={activeSymbol} />}
                </div>
                <div className="flex gap-1 items-center shrink-0">
                  {symbolAware.has(w.type) && (
                    <button
                      title={w.linked ? "Linked to active ticker (click to unlink)" : "Unlinked (click to sync with active ticker)"}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={() => toggleLinked(w.id)}
                      className={`p-1 rounded-md transition-colors cursor-pointer ${
                        w.linked
                          ? "text-[var(--amber)] bg-[var(--amber-soft)]"
                          : "text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-[var(--panel-2)]"
                      }`}
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                      </svg>
                    </button>
                  )}
                  <button
                    title="Close panel"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => removeWidget(w.id)}
                    className="p-1 rounded-md text-[var(--text-dim)] hover:text-[var(--down)] hover:bg-[var(--down-soft)] transition-colors cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto min-h-0">
                <WidgetErrorBoundary name={TITLES[w.type]}>
                  <WidgetBody widget={w} />
                </WidgetErrorBoundary>
              </div>
            </div>
          </div>
        ))}
      </Grid>
    </div>
  );
}
