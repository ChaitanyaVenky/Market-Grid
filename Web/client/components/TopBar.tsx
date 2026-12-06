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

function Clock({ tz, label }: { tz: string; label: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  return (
    <span className="dim hidden sm:inline">
      {label}{" "}
      <span className="text-[var(--text)]">
        {now.toLocaleTimeString("en-GB", { timeZone: tz, hour12: false })}
      </span>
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

  const integrityColor =
    integrity?.status === "verified" ? "up" : integrity?.status === "degraded" ? "amber" : "dim";

  return (
    <header
      ref={menuRef}
      className="relative flex items-center gap-3 px-3 h-9 bg-[var(--panel-2)] border-b border-[var(--border)] text-[11px] shrink-0"
    >
      <img src="/icon-192.png" alt="Market Grid" className="w-5 h-5 rounded shrink-0 border border-[var(--border)]" />
      <span className="amber font-bold tracking-widest shrink-0">MARKET GRID</span>
      <span className="px-1 py-0.5 text-[9px] border border-[var(--amber-dim)] amber shrink-0">INDIA</span>

      <span className={`${nse.open ? "up" : nse.preOpen ? "amber" : "down"} shrink-0`}>
        ● {nse.label}
      </span>

      <Clock tz="Asia/Kolkata" label="IST" />
      {enabledMarkets.us && <Clock tz="America/New_York" label="NY" />}
      {enabledMarkets.eu && <Clock tz="Europe/London" label="LDN" />}

      <button
        className="term-btn flex-1 max-w-md text-left dim truncate"
        onClick={() => setCommandOpen(true)}
      >
        <span className="text-[var(--text)] font-bold">{formatDisplaySymbol(activeSymbol)}</span>
        {" — search NSE/BSE stocks… "}
        <span className="float-right hidden md:inline">⌘K</span>
      </button>

      {/* Markets visibility toggle popover (India always primary; US/EU/Crypto hidden unless enabled) */}
      <button
        className="term-btn active shrink-0"
        onClick={() => setOnboardingOpen(true)}
      >
        CUSTOMIZE DESK
      </button>
      <div className="relative ml-auto shrink-0">
        <button
          className={`term-btn ${marketsMenuOpen ? "active" : ""}`}
          onClick={() => {
            setMarketsMenuOpen((v) => !v);
            setIntegrityOpen(false);
          }}
        >
          MARKETS: <span className="amber">{activeLabels.join("·")}</span> ▾
        </button>

        {marketsMenuOpen && (
          <div className="absolute right-0 top-7 w-64 bg-[var(--panel)] border border-[var(--amber-dim)] z-50 p-2 shadow-lg">
            <div className="amber text-[10px] font-bold uppercase tracking-wider mb-1.5">
              Visible Markets
            </div>
            <div className="dim text-[10px] mb-2">
              India (NSE/BSE) is primary. Enable global markets only when you want them shown.
            </div>
            <label className="flex items-center justify-between py-1 border-b border-[#161616]">
              <span>India (NSE / BSE)</span>
              <span className="up text-[10px]">PRIMARY</span>
            </label>
            {(
              [
                ["us", "US Stocks (NYSE / Nasdaq)"],
                ["eu", "European Stocks (EU)"],
                ["crypto", "Cryptocurrency"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between py-1.5 border-b border-[#161616] cursor-pointer hover:bg-[#141414]"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={enabledMarkets[key]}
                  onChange={() => toggleMarket(key)}
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Data Authenticity / Cross-source Integrity badge */}
      <div className="relative shrink-0 hidden md:block">
        <button
          className={`term-btn ${integrityOpen ? "active" : ""}`}
          onClick={() => {
            setIntegrityOpen((v) => !v);
            setMarketsMenuOpen(false);
          }}
          title="Click to inspect live cross-source Indian data authenticity checks"
        >
          <span className={integrityColor}>●</span>{" "}
          {integrity?.status === "verified"
            ? "DATA VERIFIED"
            : integrity?.status === "degraded"
            ? "DATA CHECK"
            : "VERIFYING"}
        </button>

        {integrityOpen && integrity && (
          <div className="absolute right-0 top-7 w-96 bg-[var(--panel)] border border-[var(--amber-dim)] z-50 p-2.5 shadow-lg">
            <div className="flex justify-between items-center mb-1">
              <span className="amber text-[10px] font-bold uppercase">
                Indian Data Authenticity Audit
              </span>
              <span className="dim text-[10px]">{integrity.checkedAtIST}</span>
            </div>
            <div className="dim text-[10px] mb-2 leading-snug">{integrity.disclaimer}</div>
            <table className="data-table mb-2">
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
                    <td className="font-bold">{formatDisplaySymbol(c.symbol)}</td>
                    <td>{c.primaryPrice !== null ? `₹${c.primaryPrice.toFixed(2)}` : "—"}</td>
                    <td>{c.secondaryPrice !== null ? `₹${c.secondaryPrice.toFixed(2)}` : "—"}</td>
                    <td className={c.status === "verified" ? "up" : "amber"}>
                      {c.driftPercent !== null ? `${c.driftPercent.toFixed(2)}%` : c.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="dim text-[9px]">
              Mode: <span className="text-[var(--text)]">{integrity.providerMode.toUpperCase()}</span> ·{" "}
              {integrity.bhavcopy.note}
            </div>
          </div>
        )}
      </div>

      <span className={`${status?.ai ? "up" : "dim"} hidden lg:inline shrink-0`}>
        AI {status?.ai ? "●" : "○"}
      </span>
    </header>
  );
}
