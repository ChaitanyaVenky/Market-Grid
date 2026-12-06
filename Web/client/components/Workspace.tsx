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
        className="ml-2 w-24 !border-0 !border-b !border-[var(--amber-dim)] bg-transparent text-[var(--text)] px-0 py-0 text-[12px] leading-none"
      />
    );
  }

  return (
    <span
      className="ml-2 text-[var(--text)] cursor-pointer hover:text-[var(--amber)]"
      title="Click to set this widget's ticker"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={() => setEditing(true)}
    >
      {formatDisplaySymbol(shown)}
    </span>
  );
}

const TITLES: Record<string, string> = {
  quote: "Quote",
  chart: "Chart",
  watchlist: "India Watchlist",
  news: "Market News",
  heatmap: "Sector Heatmap",
  screener: "Stock Screener",
  crypto: "Crypto",
  macro: "Macro / Indexes",
  options: "F&O / Options Chain",
  portfolio: "Portfolio",
  ai: "AI Assistant",
  calendar: "Calendar",
  insider: "US Insider",
  tv: "Live TV",
  recap: "Daily Recap",
};

const MOBILE_TABS: Array<{ id: WidgetType; label: string }> = [
  { id: "macro", label: "MARKETS" },
  { id: "watchlist", label: "WATCH" },
  { id: "chart", label: "CHART" },
  { id: "screener", label: "SCREENER" },
  { id: "portfolio", label: "PORTFOLIO" },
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

  const symbolAware = new Set(["quote", "chart", "news", "options", "insider"]);

  // Responsive mobile-web experience matching the Android app's 5-tab layout
  if (isMobile) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex-1 overflow-auto p-1 space-y-2">
          {mobileTab === "chart" ? (
            <>
              <div className="terminal-panel h-80">
                <div className="panel-title">
                  <span>CHART · {formatDisplaySymbol(activeSymbol)}</span>
                </div>
                <div className="flex-1 min-h-0">
                  <ChartWidget widget={{ id: "m-chart", type: "chart", linked: true }} />
                </div>
              </div>
              <div className="terminal-panel">
                <div className="panel-title">
                  <span>QUOTE · {formatDisplaySymbol(activeSymbol)}</span>
                </div>
                <QuoteWidget widget={{ id: "m-quote", type: "quote", linked: true }} />
              </div>
              <div className="terminal-panel">
                <div className="panel-title">
                  <span>NEWS · {formatDisplaySymbol(activeSymbol)}</span>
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

        <nav className="flex border-t border-[var(--border)] bg-[var(--panel-2)] shrink-0">
          {MOBILE_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setMobileTab(t.id)}
              className={`flex-1 py-2.5 text-[10px] font-bold tracking-wider ${
                mobileTab === t.id ? "amber border-t-2 border-[var(--amber)]" : "dim"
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
    <Grid
      className="layout"
      layout={layout}
      cols={12}
      rowHeight={30}
      margin={[4, 4]}
      draggableHandle=".panel-title"
      onLayoutChange={(l) => setLayout(l.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })))}
    >
      {widgets.map((w) => (
        <div key={w.id}>
          <div className="terminal-panel">
            <div className="panel-title">
              <span>
                {TITLES[w.type]}
                {symbolAware.has(w.type) && <SymbolTag widget={w} activeSymbol={activeSymbol} />}
              </span>
              <span className="flex gap-2 items-center">
                {symbolAware.has(w.type) && (
                  <button
                    title={w.linked ? "Linked to active symbol (click to unlink)" : "Unlinked (click to link)"}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => toggleLinked(w.id)}
                    className={w.linked ? "text-[var(--amber)]" : "dim"}
                  >
                    ⛓
                  </button>
                )}
                <button
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => removeWidget(w.id)}
                  className="dim hover:text-[var(--down)]"
                >
                  ✕
                </button>
              </span>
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
  );
}
