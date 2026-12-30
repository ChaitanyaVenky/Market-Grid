"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { getNSEMarketState, formatDisplaySymbol } from "@openterminal/shared";
import { apiGet, type IntegrityStatus } from "../lib/api";
import { useTerminal } from "../store/terminal";
import { useAuth } from "./AuthProvider";

type Status = {
  ok: boolean;
  defaultMarket: string;
  indiaProviderMode: string;
  providers: Array<{ name: string; ok: number; failed: number; lastLatencyMs: number | null }>;
  ai: boolean;
};

function ClockText({ tz }: { tz: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return <span>--:--</span>;
  return (
    <span className="font-mono tabular-nums">
      {now.toLocaleTimeString("en-GB", { timeZone: tz, hour12: false, hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

export default function TopBar() {
  const setCommandOpen = useTerminal((s) => s.setCommandOpen);
  const activeSymbol = useTerminal((s) => s.activeSymbol);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const toggleMarket = useTerminal((s) => s.toggleMarket);
  const setOnboardingOpen = useTerminal((s) => s.setOnboardingOpen);
  const viewMode = useTerminal((s) => s.viewMode);
  const setViewMode = useTerminal((s) => s.setViewMode);
  const rightDrawer = useTerminal((s) => s.rightDrawer);
  const setRightDrawer = useTerminal((s) => s.setRightDrawer);
  const addWidget = useTerminal((s) => s.addWidget);
  const { user, loading: authLoading, syncing, configured: authConfigured, signIn, signOut, error: authError } = useAuth();

  const [marketsMenuOpen, setMarketsMenuOpen] = useState(false);
  const [integrityOpen, setIntegrityOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [theme, setTheme] = useState<"obsidian" | "midnight" | "nordic" | "cyber" | "light">("obsidian");
  const menuRef = useRef<HTMLDivElement>(null);

  const THEMES: Array<{
    id: "obsidian" | "midnight" | "nordic" | "cyber" | "light";
    name: string;
    sub: string;
    bg: string;
    accent: string;
  }> = [
    { id: "obsidian", name: "Obsidian Mint", sub: "Signature Carbon + Mint-Teal", bg: "#07090e", accent: "#14b8a6" },
    { id: "midnight", name: "Midnight Terminal", sub: "OLED Pitch-Black + Amber-Gold", bg: "#030407", accent: "#f59e0b" },
    { id: "nordic", name: "Nordic Slate", sub: "Deep Navy Desk + Sky-Cyan", bg: "#0a101d", accent: "#38bdf8" },
    { id: "cyber", name: "Cyber Violet", sub: "Quant Amethyst + Electric Neon", bg: "#090712", accent: "#a855f7" },
    { id: "light", name: "Sunlit Ivory", sub: "Crisp Executive Light Mode", bg: "#f4f6fa", accent: "#0f766e" },
  ];

  useEffect(() => {
    const cls = document.documentElement.classList;
    if (cls.contains("light")) setTheme("light");
    else if (cls.contains("midnight")) setTheme("midnight");
    else if (cls.contains("nordic")) setTheme("nordic");
    else if (cls.contains("cyber")) setTheme("cyber");
    else setTheme("obsidian");
  }, []);

  const applyTheme = (next: "obsidian" | "midnight" | "nordic" | "cyber" | "light") => {
    setTheme(next);
    const all = ["dark", "obsidian", "midnight", "nordic", "cyber", "light"];
    all.forEach((c) => document.documentElement.classList.remove(c));
    document.documentElement.classList.add(next);
    try {
      localStorage.setItem("mg-theme", next);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent("mg-theme-change", { detail: next }));
  };

  const { data: status } = useQuery({
    queryKey: ["status"],
    queryFn: () => apiGet<Status>("/api/status"),
    refetchInterval: 30_000,
  });

  const { data: integrity } = useQuery({
    queryKey: ["integrity"],
    queryFn: () => apiGet<IntegrityStatus>("/api/status/integrity"),
    refetchInterval: 120_000,
  });

  const closeAllMenus = () => {
    setMarketsMenuOpen(false);
    setIntegrityOpen(false);
    setAccountOpen(false);
    setAppsOpen(false);
    setThemeMenuOpen(false);
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeAllMenus();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAllMenus();
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const nse = getNSEMarketState();
  const activeLabels = [
    "IN",
    ...(enabledMarkets.us ? ["US"] : []),
    ...(enabledMarkets.eu ? ["EU"] : []),
    ...(enabledMarkets.crypto ? ["CRYPTO"] : []),
  ];
  const compactMarketLabel =
    activeLabels.length <= 2 ? activeLabels.join(" · ") : `IN +${activeLabels.length - 1}`;

  const statusPillStyle = nse.open
    ? "bg-[var(--up-soft)] text-[var(--up)]"
    : nse.preOpen
    ? "bg-[var(--amber-soft)] text-[var(--amber)]"
    : "bg-[var(--panel-2)] border border-[var(--border)] text-[var(--text-secondary)]";

  const statusDotColor = nse.open ? "bg-[var(--up)]" : nse.preOpen ? "bg-[var(--amber)]" : "bg-[var(--text-dim)]";
  const integrityVerified = integrity?.status === "verified";
  const integrityDegraded = integrity?.status === "degraded";

  return (
    <header
      ref={menuRef}
      className="relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 h-[56px] w-full max-w-full bg-[var(--panel)] border-b border-[var(--border)] shrink-0 z-30"
    >
      {/* Left: Clean Brand & Calm Live Status Pill */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <img
            src="/icon-192.png"
            alt="Market Grid"
            className="w-7 h-7 rounded-lg shrink-0 border border-[var(--border)]"
          />
          <span className="hidden sm:inline font-display text-[15px] font-bold tracking-tight text-[var(--text)] whitespace-nowrap">
            Market Grid
          </span>
        </div>

        <div className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap ${statusPillStyle}`}>
          <span className="relative flex h-2 w-2">
            {nse.open && (
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${statusDotColor} opacity-75`} />
            )}
            <span className={`relative inline-flex rounded-full h-2 w-2 ${statusDotColor}`} />
          </span>
          <span>{nse.label}</span>
          <span className="opacity-35">·</span>
          <span className="font-mono text-[10.5px]">
            <ClockText tz="Asia/Kolkata" /> IST
          </span>
        </div>
      </div>

      {/* Center: Spacious Modern Command Search Bar */}
      <div data-tour="search-bar" className="flex-1 min-w-[92px] sm:min-w-[140px] max-w-xs mx-auto px-0.5 sm:px-1">
        <button
          onClick={() => {
            closeAllMenus();
            setCommandOpen(true);
          }}
          className="w-full min-w-0 flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] hover:border-[var(--border-bright)] transition-all text-left group cursor-pointer overflow-hidden"
        >
          <svg
            className="w-3.5 h-3.5 text-[var(--text-dim)] group-hover:text-[var(--amber)] transition-colors shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.25 5.25a7.5 7.5 0 0011.4 11.4z" />
          </svg>
          <span className="px-1.5 py-0.5 rounded-md bg-[var(--amber-soft)] text-[var(--amber)] font-mono font-semibold text-[11px] shrink-0">
            {formatDisplaySymbol(activeSymbol)}
          </span>
          <span className="hidden sm:inline text-[12px] text-[var(--text-dim)] truncate flex-1 min-w-0">
            Search NSE, US, BTC…
          </span>
          <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--panel)] border border-[var(--border)] text-[10.5px] font-mono text-[var(--text-dim)] shrink-0">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Focus/Grid Toggle, Trade CTA, Theme, Markets, Data Audit, Download & Account */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Focus Chart vs Multi-Panel Grid Mode Toggle */}
        <div
          data-tour="view-toggle"
          className="hidden md:inline-flex items-center p-0.5 rounded-lg bg-[var(--panel-2)] border border-[var(--border)]"
          title="Switch between Focus Chart workspace and Multi-Panel Grid workspace"
        >
          <button
            onClick={() => setViewMode("focus")}
            className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-all cursor-pointer ${
              viewMode === "focus"
                ? "bg-[var(--amber)] text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            Focus
          </button>
          <button
            onClick={() => setViewMode("grid")}
            className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-all cursor-pointer ${
              viewMode === "grid"
                ? "bg-[var(--amber)] text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            Grid
          </button>
        </div>

        {/* Trade Lab Quick CTA */}
        <button
          onClick={() => {
            if (viewMode === "focus") {
              setRightDrawer(rightDrawer === "tradelab" ? null : "tradelab");
            } else {
              addWidget("tradelab");
            }
          }}
          title="Open Trade Lab & 10,000-Replay Time Machine"
          className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--amber-soft)] border border-[var(--amber)]/35 text-[var(--amber)] hover:bg-[var(--amber)] hover:text-white text-[11.5px] font-semibold transition-all cursor-pointer whitespace-nowrap"
        >
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          <span className="hidden xl:inline">Trade Lab</span>
        </button>

        {/* Interactive Guide / Tour Button */}
        <button
          onClick={(e) => {
            e.currentTarget.blur();
            closeAllMenus();
            window.dispatchEvent(new CustomEvent("mg-open-tour"));
          }}
          title="Launch interactive feature walkthrough"
          className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--panel-2)] border border-[var(--border)] hover:border-[var(--amber)] text-[var(--text-secondary)] hover:text-[var(--amber)] text-[12px] font-semibold transition-all cursor-pointer"
        >
          <span>? Guide</span>
        </button>

        {/* Alerts & Intercepts Quick Launcher */}
        <button
          onClick={() => {
            closeAllMenus();
            if (viewMode === "focus") {
              setRightDrawer(rightDrawer === "alerts" ? null : "alerts");
            } else {
              addWidget("alerts");
            }
          }}
          title="Open Smart Price & EMA Intercept Notifications"
          className={`p-2 rounded-lg border transition-all cursor-pointer ${
            viewMode === "focus" && rightDrawer === "alerts"
              ? "bg-[var(--amber-soft)] border-[var(--amber)] text-[var(--amber)]"
              : "bg-[var(--panel-2)] border-[var(--border)] hover:border-[var(--border-bright)] text-[var(--text-secondary)] hover:text-[var(--text)]"
          }`}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
        </button>

        {/* 5-Theme Studio Picker */}
        <div className="relative">
          <button
            onClick={() => {
              setThemeMenuOpen((v) => !v);
              setMarketsMenuOpen(false);
              setIntegrityOpen(false);
              setAppsOpen(false);
              setAccountOpen(false);
            }}
            title="Switch UI Theme (5 Signature Themes)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-semibold transition-all cursor-pointer ${
              themeMenuOpen
                ? "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]"
                : "bg-[var(--panel-2)] border-[var(--border)] hover:border-[var(--border-bright)] text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            <span
              className="w-3 h-3 rounded-full border border-white/30 shrink-0"
              style={{ background: THEMES.find((t) => t.id === theme)?.accent ?? "#14b8a6" }}
            />
            <span className="hidden 2xl:inline">{THEMES.find((t) => t.id === theme)?.name.split(" ")[0]}</span>
          </button>

          {themeMenuOpen && (
            <div className="absolute right-0 top-11 w-72 rounded-2xl bg-[var(--panel)] border border-[var(--border-bright)] shadow-2xl z-50 p-3 space-y-1.5">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="font-display text-[13px] font-bold text-[var(--text)]">Theme Studio</span>
                <span className="text-[10px] font-mono text-[var(--amber)] font-semibold">5 THEMES</span>
              </div>
              {THEMES.map((t) => {
                const activeT = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      applyTheme(t.id);
                      setThemeMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 p-2 rounded-xl border text-left transition-all cursor-pointer ${
                      activeT
                        ? "bg-[var(--amber-soft)] border-[var(--amber)]"
                        : "bg-[var(--panel-2)]/60 border-transparent hover:border-[var(--border)]"
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg border border-white/20 flex items-center justify-center shrink-0"
                      style={{ background: t.bg }}
                    >
                      <span className="w-3 h-3 rounded-full" style={{ background: t.accent }} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-semibold text-[var(--text)]">{t.name}</div>
                      <div className="text-[10.5px] text-[var(--text-dim)] truncate">{t.sub}</div>
                    </div>
                    {activeT && <span className="text-[var(--amber)] font-bold text-xs">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Markets Selector */}
        <div className="relative hidden sm:block">
          <button
            className={`term-btn ${marketsMenuOpen ? "active" : ""}`}
            onClick={() => {
              const next = !marketsMenuOpen;
              closeAllMenus();
              setMarketsMenuOpen(next);
            }}
          >
            <span className="font-mono font-semibold text-[var(--text)]">{compactMarketLabel}</span>
            <svg className="w-3.5 h-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {marketsMenuOpen && (
            <div className="absolute right-0 top-11 w-72 rounded-2xl glass-surface z-50 p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="font-display text-[13px] font-bold text-[var(--text)]">Visible Markets</span>
                <span className="text-[10.5px] font-mono text-[var(--amber)] font-semibold">INDIA FIRST</span>
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] mb-3 leading-relaxed">
                India (NSE/BSE) is primary. Enable global desks whenever you want to track them.
              </p>
              <div className="space-y-1">
                <div className="flex items-center justify-between py-2 px-3 rounded-xl bg-[var(--panel-2)]">
                  <span className="text-[12.5px] font-medium text-[var(--text)]">India (NSE / BSE)</span>
                  <span className="pill-up text-[10px]">Primary</span>
                </div>
                {(
                  [
                    ["us", "US Equities (NYSE / Nasdaq)"],
                    ["eu", "European Markets (EU)"],
                    ["crypto", "Cryptocurrency (24/7)"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between py-2 px-3 rounded-xl cursor-pointer hover:bg-[var(--panel-2)] transition-colors"
                  >
                    <span className="text-[12.5px] text-[var(--text-secondary)]">{label}</span>
                    <input
                      type="checkbox"
                      className="accent-[#3B82F6] w-4 h-4 rounded cursor-pointer"
                      checked={enabledMarkets[key]}
                      onChange={() => toggleMarket(key)}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Data Verified Chip */}
        <div className="relative hidden 2xl:block">
          <button
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12px] font-medium transition-all cursor-pointer ${
              integrityOpen
                ? "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]"
                : "border-[var(--border)] bg-[var(--panel-2)] text-[var(--text-secondary)] hover:border-[var(--border-bright)]"
            }`}
            onClick={() => {
              const next = !integrityOpen;
              closeAllMenus();
              setIntegrityOpen(next);
            }}
            title="Inspect live cross-source Indian data authenticity checks"
          >
            <svg
              className={`w-3.5 h-3.5 ${
                integrityVerified ? "text-[var(--up)]" : integrityDegraded ? "text-[var(--amber)]" : "text-[var(--text-dim)]"
              }`}
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z" />
            </svg>
            <span>{integrityVerified ? "Verified" : integrityDegraded ? "Check" : "Live"}</span>
          </button>

          {integrityOpen && integrity && (
            <div className="absolute right-0 top-11 w-[400px] rounded-2xl glass-surface z-50 p-4">
              <div className="flex justify-between items-center mb-1.5">
                <span className="font-display text-[13px] font-bold text-[var(--text)]">
                  Indian Data Authenticity Audit
                </span>
                <span className="text-[11px] font-mono text-[var(--text-dim)]">{integrity.checkedAtIST}</span>
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] mb-3 leading-relaxed">
                {integrity.disclaimer}
              </p>
              <div className="rounded-xl overflow-hidden border border-[var(--border)] mb-2.5">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Symbol</th>
                      <th>Primary</th>
                      <th>TV India</th>
                      <th>Drift</th>
                    </tr>
                  </thead>
                  <tbody>
                    {integrity.checks.map((c) => (
                      <tr key={c.symbol}>
                        <td className="font-semibold text-[var(--text)]">{formatDisplaySymbol(c.symbol)}</td>
                        <td>{c.primaryPrice !== null ? `₹${c.primaryPrice.toFixed(2)}` : "—"}</td>
                        <td>{c.secondaryPrice !== null ? `₹${c.secondaryPrice.toFixed(2)}` : "—"}</td>
                        <td className={c.status === "verified" ? "up font-semibold" : "amber font-semibold"}>
                          {c.driftPercent !== null ? `${c.driftPercent.toFixed(2)}%` : c.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="text-[11px] text-[var(--text-dim)]">
                Mode: <span className="text-[var(--text)] font-mono">{integrity.providerMode.toUpperCase()}</span> ·{" "}
                {integrity.bhavcopy.note}
              </div>
            </div>
          )}
        </div>

        {/* AI Ready Pill */}
        {status?.ai && (
          <span className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] text-[11px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-blue)]" />
            AI
          </span>
        )}

        {/* Get Desktop & Mobile Apps Popover */}
        <div className="relative shrink-0">
          <button
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold transition-all cursor-pointer ${
              appsOpen
                ? "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]"
                : "border-[var(--border)] bg-[var(--panel-2)] text-[var(--text)] hover:border-[var(--amber)]/60 hover:bg-[var(--panel-hover)]"
            }`}
            onClick={() => {
              const next = !appsOpen;
              closeAllMenus();
              setAppsOpen(next);
            }}
            title="Download Market Grid for Windows (.exe) & Android (.apk)"
          >
            <svg className="w-3.5 h-3.5 text-[var(--amber)] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span className="hidden 2xl:inline">Download</span>
            <svg className={`w-3 h-3 opacity-60 transition-transform ${appsOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {appsOpen && (
            <div className="absolute right-0 top-11 w-[calc(100vw-24px)] max-w-80 rounded-2xl glass-surface z-50 p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="font-display text-[13.5px] font-bold text-[var(--text)]">
                  Download Market Grid
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-mono text-[10px] font-semibold">
                  v4.1.0
                </span>
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] mb-3 leading-relaxed">
                Install the standalone desktop or mobile app with Volume Profile, Bar Replay, Smart Intercept Alerts &amp; Cloud Sync.
              </p>

              <div className="space-y-2">
                <a
                  href="https://github.com/ChaitanyaVenky/Market-Grid/releases/download/v4.1.0/Market-Grid-Setup-4.1.0-win-x64.exe"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] hover:border-[var(--amber)] transition-all group"
                >
                  <span className="w-9 h-9 rounded-lg bg-[#0078D4]/15 text-[#38BDF8] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M3 5.548l7.354-1.003v7.107H3V5.548zm0 12.904l7.354 1.003v-7.018H3v6.015zm8.165 1.114L21 21v-8.563h-9.835v7.129zm0-15.132v7.218H21V3l-9.835 1.434z" />
                    </svg>
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12.5px] font-semibold text-[var(--text)] group-hover:text-[var(--amber)]">
                      Windows Desktop (.exe)
                    </div>
                    <div className="text-[11px] text-[var(--text-dim)]">Windows 10/11 x64 · v4.1.0</div>
                  </div>
                  <svg className="w-4 h-4 text-[var(--text-dim)] group-hover:text-[var(--amber)] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </a>

                <a
                  href="https://github.com/ChaitanyaVenky/Market-Grid/releases/download/v4.1.0/Market-Grid-v4.1.0-android.apk"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] hover:border-[var(--amber)] transition-all group"
                >
                  <span className="w-9 h-9 rounded-lg bg-[var(--up-soft)] text-[var(--up)] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85a.637.637 0 00-.83.22l-1.88 3.24a11.463 11.463 0 00-8.94 0L5.65 5.67a.643.643 0 00-.87-.2c-.28.18-.37.54-.22.83L6.4 9.48A10.78 10.78 0 001 18h22a10.78 10.78 0 00-5.4-8.52zM7 15.25a1.25 1.25 0 110-2.5 1.25 1.25 0 010 2.5zm10 0a1.25 1.25 0 110-2.5 1.25 1.25 0 010 2.5z" />
                    </svg>
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12.5px] font-semibold text-[var(--text)] group-hover:text-[var(--amber)]">
                      Android App (.apk)
                    </div>
                    <div className="text-[11px] text-[var(--text-dim)]">Native Android APK · v4.1.0</div>
                  </div>
                  <svg className="w-4 h-4 text-[var(--text-dim)] group-hover:text-[var(--amber)] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </a>
              </div>

              <a
                href="https://github.com/ChaitanyaVenky/Market-Grid/releases/latest"
                target="_blank"
                rel="noreferrer"
                className="block mt-3 pt-2.5 border-t border-[var(--border)] text-center text-[11.5px] font-medium text-[var(--amber)] hover:underline"
              >
                View all releases on GitHub →
              </a>
            </div>
          )}
        </div>

        {/* Customize Desk Button */}
        <button className="term-btn shrink-0 hidden md:inline-flex" onClick={() => { closeAllMenus(); setOnboardingOpen(true); }} title="Customize Markets & Watchlist">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
          <span className="hidden 2xl:inline">Customize</span>
        </button>

        {/* Google Sign-In / Synced Account Menu */}
        {authConfigured && (
          <div className="relative shrink-0">
            {user ? (
              <>
                <button
                  onClick={() => {
                    const next = !accountOpen;
                    closeAllMenus();
                    setAccountOpen(next);
                  }}
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-[var(--panel-2)] border border-[var(--border)] hover:border-[var(--amber)] transition-all cursor-pointer"
                  title={user.email ?? "Signed in with Google"}
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName ?? "User"}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-display font-bold text-xs flex items-center justify-center">
                      {(user.displayName ?? user.email ?? "U").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden md:inline text-[12.5px] font-semibold text-[var(--text)] max-w-[110px] truncate">
                    {user.displayName?.split(" ")[0] ?? "Account"}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full ${syncing ? "bg-[var(--amber)] animate-pulse" : "bg-[var(--up)]"}`}
                    title={syncing ? "Syncing to Cloud Firestore…" : "Cloud Sync Active"}
                  />
                </button>

                {accountOpen && (
                  <div className="absolute right-0 top-11 w-64 rounded-2xl glass-surface z-50 p-4">
                    <div className="flex items-center gap-3 pb-3 border-b border-[var(--border)]">
                      {user.photoURL ? (
                        <img
                          src={user.photoURL}
                          alt={user.displayName ?? "User"}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover"
                        />
                      ) : (
                        <span className="w-10 h-10 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-display font-bold text-sm flex items-center justify-center">
                          {(user.displayName ?? user.email ?? "U").slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="font-display text-[13.5px] font-bold text-[var(--text)] truncate">
                          {user.displayName ?? "Market Grid User"}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-dim)] truncate">{user.email}</div>
                      </div>
                    </div>
                    <div className="py-3 flex items-center justify-between text-[12px]">
                      <span className="text-[var(--text-secondary)]">Cloud Sync</span>
                      <span className="pill-up text-[10.5px]">{syncing ? "Syncing…" : "Synced"}</span>
                    </div>
                    <button
                      onClick={() => {
                        setAccountOpen(false);
                        signOut();
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[var(--down-soft)] text-[var(--down)] font-semibold text-[12.5px] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                onClick={signIn}
                disabled={authLoading}
                title={authError ?? "Sign in with Google to save your Portfolio & Watchlist"}
                className="term-btn-primary"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
                  <path fill="#ffffff" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#ffffff" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                  <path fill="#ffffff" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
                  <path fill="#ffffff" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
                <span>Sign in</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
