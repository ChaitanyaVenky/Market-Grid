"use client";

import { useQuery } from "@tanstack/react-query";
import { apiGet, fmt, type MacroData } from "../lib/api";
import { useTerminal, type WidgetType } from "../store/terminal";

type NavItem = {
  type: WidgetType;
  label: string;
  shortcut?: string;
  requires?: "us" | "crypto";
  icon: React.ReactNode;
};

const iconProps = {
  className: "w-[17px] h-[17px] shrink-0",
  fill: "none",
  viewBox: "0 0 24 24",
  stroke: "currentColor",
  strokeWidth: 1.8,
} as const;

const GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Quant Pro",
    items: [
      {
        type: "tradelab",
        label: "Trade Lab (10k)",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        ),
      },
      {
        type: "pilot",
        label: "Trade Pilot",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
        ),
      },
      {
        type: "radar",
        label: "Setup Radar",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        ),
      },
      {
        type: "alerts",
        label: "Price Alerts",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Workspace",
    items: [
      {
        type: "chart",
        label: "Chart",
        shortcut: "⌥1",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 8-8M17 7h4v4" />
          </svg>
        ),
      },
      {
        type: "quote",
        label: "Quote & Stats",
        shortcut: "⌥2",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        ),
      },
      {
        type: "watchlist",
        label: "Watchlist",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
          </svg>
        ),
      },
      {
        type: "screener",
        label: "NSE Screener",
        shortcut: "⌥4",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
        ),
      },
      {
        type: "heatmap",
        label: "Sector Heatmap",
        shortcut: "⌥5",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Research",
    items: [
      {
        type: "news",
        label: "India News",
        shortcut: "⌥3",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
          </svg>
        ),
      },
      {
        type: "macro",
        label: "Macro & Indices",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        ),
      },
      {
        type: "options",
        label: "F&O Options",
        shortcut: "⌥7",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        ),
      },
      {
        type: "crypto",
        label: "Crypto Desk",
        shortcut: "⌥6",
        requires: "crypto",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        ),
      },
      {
        type: "ai",
        label: "AI Assist",
        shortcut: "⌥9",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
        ),
      },
      {
        type: "insider",
        label: "US Insider",
        requires: "us",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Account",
    items: [
      {
        type: "portfolio",
        label: "Portfolio",
        shortcut: "⌥8",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
          </svg>
        ),
      },
      {
        type: "calendar",
        label: "Calendar",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        ),
      },
      {
        type: "recap",
        label: "Daily Recap",
        icon: (
          <svg {...iconProps}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
        ),
      },
    ],
  },
];

export default function Sidebar() {
  const addWidget = useTerminal((s) => s.addWidget);
  const resetWorkspace = useTerminal((s) => s.resetWorkspace);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const widgets = useTerminal((s) => s.widgets);
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);

  const { data: macro } = useQuery({
    queryKey: ["macro", "in"],
    queryFn: () => apiGet<MacroData>("/api/macro?region=in"),
    refetchInterval: 30_000,
  });

  const activeTypes = new Set(widgets.map((w) => w.type));
  const nifty = macro?.indexes.find((i) => i.symbol === "^NSEI");
  const sensex = macro?.indexes.find((i) => i.symbol === "^BSESN");

  return (
    <nav className="hidden md:flex w-56 bg-[var(--panel)] border-r border-[var(--border)] flex-col shrink-0 py-4 px-3 overflow-y-auto select-none">
      <div className="space-y-5 flex-1">
        {GROUPS.map((group) => {
          const visible = group.items.filter((item) => {
            if (item.requires === "crypto") return enabledMarkets.crypto;
            if (item.requires === "us") return enabledMarkets.us;
            return true;
          });
          if (visible.length === 0) return null;

          return (
            <div key={group.title}>
              <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {visible.map((item) => {
                  const isOpen = activeTypes.has(item.type);
                  return (
                    <button
                      key={item.type}
                      onClick={() => addWidget(item.type)}
                      title={`Add ${item.label} panel`}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] transition-all cursor-pointer group ${
                        isOpen
                          ? "bg-[var(--amber-soft)] text-[var(--amber)] font-semibold"
                          : "text-[var(--text-secondary)] hover:bg-[var(--panel-2)] hover:text-[var(--text)] font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <span className={isOpen ? "text-[var(--amber)]" : "text-[var(--text-dim)] group-hover:text-[var(--text)]"}>
                          {item.icon}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.shortcut && (
                        <span className="text-[10.5px] font-mono text-[var(--text-dim)] opacity-60 shrink-0">
                          {item.shortcut}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Nifty 50 & Sensex Quick-Glance Card */}
      {(nifty || sensex) && (
        <div className="mt-4 p-3 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] space-y-2.5">
          {nifty && (
            <button
              onClick={() => setActiveSymbol(nifty.symbol)}
              className="w-full text-left hover:opacity-85 transition-opacity cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--text-secondary)]">NIFTY 50</span>
                <span className={`font-mono font-semibold ${(nifty.changePercent ?? 0) >= 0 ? "up" : "down"}`}>
                  {(nifty.changePercent ?? 0) >= 0 ? "+" : ""}
                  {fmt(nifty.changePercent)}%
                </span>
              </div>
              <div className="font-mono font-bold text-[14px] text-[var(--text)] mt-0.5">
                {fmt(nifty.price, 2)}
              </div>
            </button>
          )}
          {nifty && sensex && <div className="h-px bg-[var(--border)]" />}
          {sensex && (
            <button
              onClick={() => setActiveSymbol(sensex.symbol)}
              className="w-full text-left hover:opacity-85 transition-opacity cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--text-secondary)]">SENSEX</span>
                <span className={`font-mono font-semibold ${(sensex.changePercent ?? 0) >= 0 ? "up" : "down"}`}>
                  {(sensex.changePercent ?? 0) >= 0 ? "+" : ""}
                  {fmt(sensex.changePercent)}%
                </span>
              </div>
              <div className="font-mono font-bold text-[14px] text-[var(--text)] mt-0.5">
                {fmt(sensex.price, 2)}
              </div>
            </button>
          )}
        </div>
      )}

      {/* Polished Native Apps Card */}
      <div className="mt-3 p-2.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
            Apps
          </span>
          <span className="px-1.5 py-0.5 rounded-md bg-[var(--amber-soft)] text-[var(--amber)] font-mono text-[9.5px] font-semibold">
            v3.1
          </span>
        </div>
        <div className="space-y-1.5">
          <a
            href="https://github.com/ChaitanyaVenky/Market-Grid/releases/download/v3.1.0/Market-Grid-Setup-3.1.0-win-x64.exe"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--panel)] border border-[var(--border)] hover:border-[var(--amber)] hover:shadow-sm transition-all group"
            title="Download Market Grid for Windows (x64 Installer)"
          >
            <span className="w-7 h-7 rounded-md bg-[#0078D4]/12 text-[#0EA5E9] flex items-center justify-center shrink-0">
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M3 5.548l7.354-1.003v7.107H3V5.548zm0 12.904l7.354 1.003v-7.018H3v6.015zm8.165 1.114L21 21v-8.563h-9.835v7.129zm0-15.132v7.218H21V3l-9.835 1.434z" />
              </svg>
            </span>
            <div className="flex-1 min-w-0 leading-tight">
              <div className="text-[12px] font-semibold text-[var(--text)] group-hover:text-[var(--amber)] transition-colors">
                Windows
              </div>
              <div className="text-[10px] text-[var(--text-dim)]">x64 Installer</div>
            </div>
            <svg
              className="w-3.5 h-3.5 text-[var(--text-dim)] group-hover:text-[var(--amber)] group-hover:translate-y-0.5 transition-all shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
          </a>

          <a
            href="https://github.com/ChaitanyaVenky/Market-Grid/releases/download/v3.1.0/Market-Grid-v3.1.0-android.apk"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--panel)] border border-[var(--border)] hover:border-[var(--amber)] hover:shadow-sm transition-all group"
            title="Download Market Grid for Android (APK)"
          >
            <span className="w-7 h-7 rounded-md bg-[var(--up-soft)] text-[var(--up)] flex items-center justify-center shrink-0">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85a.637.637 0 00-.83.22l-1.88 3.24a11.463 11.463 0 00-8.94 0L5.65 5.67a.643.643 0 00-.87-.2c-.28.18-.37.54-.22.83L6.4 9.48A10.78 10.78 0 001 18h22a10.78 10.78 0 00-5.4-8.52zM7 15.25a1.25 1.25 0 110-2.5 1.25 1.25 0 010 2.5zm10 0a1.25 1.25 0 110-2.5 1.25 1.25 0 010 2.5z" />
              </svg>
            </span>
            <div className="flex-1 min-w-0 leading-tight">
              <div className="text-[12px] font-semibold text-[var(--text)] group-hover:text-[var(--amber)] transition-colors">
                Android
              </div>
              <div className="text-[10px] text-[var(--text-dim)]">Direct APK</div>
            </div>
            <svg
              className="w-3.5 h-3.5 text-[var(--text-dim)] group-hover:text-[var(--amber)] group-hover:translate-y-0.5 transition-all shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
          </a>
        </div>
      </div>

      <div className="pt-3 mt-3 border-t border-[var(--border)]">
        <button
          onClick={resetWorkspace}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[12.5px] font-medium text-[var(--text-dim)] hover:text-[var(--down)] hover:bg-[var(--down-soft)] transition-all cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>Reset Layout</span>
        </button>
      </div>
    </nav>
  );
}
