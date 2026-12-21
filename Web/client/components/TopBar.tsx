"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { getNSEMarketState, formatDisplaySymbol } from "@openterminal/shared";
import { apiGet, type IntegrityStatus } from "../lib/api";
import { useTerminal } from "../store/terminal";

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

  const [marketsMenuOpen, setMarketsMenuOpen] = useState(false);
  const [integrityOpen, setIntegrityOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMarketsMenuOpen(false);
        setIntegrityOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const nse = getNSEMarketState();
  const activeLabels = [
    "IN",
    ...(enabledMarkets.us ? ["US"] : []),
    ...(enabledMarkets.eu ? ["EU"] : []),
    ...(enabledMarkets.crypto ? ["CRYPTO"] : []),
  ];

  const statusPillStyle = nse.open
    ? "bg-[var(--up-soft)] border-[var(--up)]/25 text-[var(--up)]"
    : nse.preOpen
    ? "bg-[var(--amber-soft)] border-[var(--amber)]/30 text-[var(--amber)]"
    : "bg-[var(--panel-2)] border-[var(--border)] text-[var(--text-secondary)]";

  const statusDotColor = nse.open ? "bg-[var(--up)]" : nse.preOpen ? "bg-[var(--amber)]" : "bg-[var(--text-dim)]";

  const integrityVerified = integrity?.status === "verified";
  const integrityDegraded = integrity?.status === "degraded";

  return (
    <header
      ref={menuRef}
      className="relative flex items-center gap-3 px-4 h-14 bg-[var(--panel)] border-b border-[var(--border)] shrink-0 z-30"
    >
      {/* Left: Brand & Live NSE Status Pill */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <img
            src="/icon-192.png"
            alt="Market Grid"
            className="w-7 h-7 rounded-lg shrink-0 border border-[var(--amber)]/30 shadow-sm"
          />
          <span className="text-[15px] font-bold tracking-tight text-[var(--text)]">
            Market Grid
          </span>
        </div>

        <div className={`hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-full border text-[11px] font-mono ${statusPillStyle}`}>
          <span className="relative flex h-2 w-2">
            {nse.open && (
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${statusDotColor} opacity-75`} />
            )}
            <span className={`relative inline-flex rounded-full h-2 w-2 ${statusDotColor}`} />
          </span>
          <span className="font-semibold tracking-wide">{nse.label}</span>
          <span className="opacity-40">·</span>
          <span>IST <ClockText tz="Asia/Kolkata" /></span>
        </div>

        {enabledMarkets.us && (
          <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[var(--text-dim)] font-mono">
            NY <span className="text-[var(--text-secondary)]"><ClockText tz="America/New_York" /></span>
          </span>
        )}
        {enabledMarkets.eu && (
          <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[var(--text-dim)] font-mono">
            LDN <span className="text-[var(--text-secondary)]"><ClockText tz="Europe/London" /></span>
          </span>
        )}
      </div>

      {/* Center: Spacious Command Search Bar */}
      <div className="flex-1 max-w-lg mx-auto px-2">
        <button
          onClick={() => setCommandOpen(true)}
          className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--border-bright)] transition-all text-left group cursor-pointer"
        >
          <svg
            className="w-4 h-4 text-[var(--text-dim)] group-hover:text-[var(--amber)] transition-colors shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.25 5.25a7.5 7.5 0 0011.4 11.4z" />
          </svg>
          <span className="px-1.5 py-0.5 rounded bg-[var(--panel-2)] text-[var(--amber)] font-mono font-semibold text-[11px] shrink-0">
            {formatDisplaySymbol(activeSymbol)}
          </span>
          <span className="text-[12px] text-[var(--text-dim)] truncate flex-1">
            Search NSE/BSE stocks, Nifty, Crypto…
          </span>
          <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--panel-2)] border border-[var(--border)] text-[10px] font-mono text-[var(--text-secondary)] shrink-0">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Markets Popover, Data Verified Badge, AI Status & Customize CTA */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Markets Selector */}
        <div className="relative">
          <button
            className={`term-btn ${marketsMenuOpen ? "active" : ""}`}
            onClick={() => {
              setMarketsMenuOpen((v) => !v);
              setIntegrityOpen(false);
            }}
          >
            <span className="text-[var(--text-dim)] hidden lg:inline">Markets:</span>
            <span className="font-mono text-[var(--amber)] font-semibold">{activeLabels.join(" · ")}</span>
            <svg className="w-3.5 h-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {marketsMenuOpen && (
            <div className="absolute right-0 top-10 w-72 rounded-xl glass-surface z-50 p-3.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[12px] font-bold text-[var(--text)]">Visible Markets</span>
                <span className="text-[10px] font-mono text-[var(--amber)] uppercase">India First</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mb-3 leading-relaxed">
                India (NSE/BSE) is always primary. Toggle global desks whenever you need them.
              </p>
              <div className="space-y-1">
                <div className="flex items-center justify-between py-2 px-2.5 rounded-lg bg-[var(--panel-2)]/70">
                  <span className="text-[12px] font-medium text-[var(--text)]">India (NSE / BSE)</span>
                  <span className="pill-up text-[10px]">PRIMARY</span>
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
                    className="flex items-center justify-between py-2 px-2.5 rounded-lg cursor-pointer hover:bg-[var(--panel-2)] transition-colors"
                  >
                    <span className="text-[12px] text-[var(--text-secondary)]">{label}</span>
                    <input
                      type="checkbox"
                      className="accent-[#F5B041] w-4 h-4 rounded cursor-pointer"
                      checked={enabledMarkets[key]}
                      onChange={() => toggleMarket(key)}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Data Authenticity Badge */}
        <div className="relative hidden lg:block">
          <button
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-mono transition-all cursor-pointer ${
              integrityOpen
                ? "border-[var(--amber)]/50 bg-[var(--amber-soft)] text-[var(--amber)]"
                : "border-[var(--border)] bg-[var(--panel-2)] text-[var(--text-secondary)] hover:border-[var(--border-bright)]"
            }`}
            onClick={() => {
              setIntegrityOpen((v) => !v);
              setMarketsMenuOpen(false);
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
            <span>
              {integrityVerified ? "Data Verified" : integrityDegraded ? "Data Check" : "Verifying"}
            </span>
          </button>

          {integrityOpen && integrity && (
            <div className="absolute right-0 top-10 w-[400px] rounded-xl glass-surface z-50 p-4">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[12px] font-bold text-[var(--text)]">
                  Indian Data Authenticity Audit
                </span>
                <span className="text-[10px] font-mono text-[var(--text-dim)]">{integrity.checkedAtIST}</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mb-3 leading-relaxed">
                {integrity.disclaimer}
              </p>
              <div className="rounded-lg overflow-hidden border border-[var(--border)] mb-2.5">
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
              <div className="text-[10px] text-[var(--text-dim)]">
                Mode: <span className="text-[var(--text)] font-mono">{integrity.providerMode.toUpperCase()}</span> ·{" "}
                {integrity.bhavcopy.note}
              </div>
            </div>
          )}
        </div>

        {/* AI Engine Indicator */}
        {status?.ai && (
          <span
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accent-blue-soft)] text-[var(--accent-blue)] text-[10.5px] font-mono font-semibold"
            title="AI Assistant connected"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-blue)]" />
            AI Ready
          </span>
        )}

        {/* Customize Desk Primary CTA */}
        <button
          className="term-btn-primary shrink-0"
          onClick={() => setOnboardingOpen(true)}
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
          <span className="hidden sm:inline">Customize Desk</span>
        </button>
      </div>
    </header>
  );
}
