"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { detectMarket, formatDisplaySymbol } from "@openterminal/shared";
import { apiGet, type SearchResult } from "../lib/api";
import { useTerminal } from "../store/terminal";

const SPOT_CRYPTO_CATALOG: SearchResult[] = [
  { symbol: "BTC", name: "Bitcoin (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
  { symbol: "ETH", name: "Ethereum (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
  { symbol: "SOL", name: "Solana (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
  { symbol: "BNB", name: "BNB (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
  { symbol: "XRP", name: "XRP (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
  { symbol: "DOGE", name: "Dogecoin (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
  { symbol: "ADA", name: "Cardano (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
  { symbol: "AVAX", name: "Avalanche (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
  { symbol: "LINK", name: "Chainlink (24/7 Live 1s WS)", exchange: "CRYPTO", type: "SPOT", market: "crypto" },
];

export default function CommandPalette() {
  const open = useTerminal((s) => s.commandOpen);
  const setOpen = useTerminal((s) => s.setCommandOpen);
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const addToWatchlist = useTerminal((s) => s.addToWatchlist);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const toggleMarket = useTerminal((s) => s.toggleMarket);

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: results = [] } = useQuery({
    queryKey: ["search", query],
    queryFn: () => apiGet<SearchResult[]>(`/api/search?q=${encodeURIComponent(query)}&country=IN`),
    enabled: open && query.trim().length > 0,
    staleTime: 300_000,
  });

  const qNorm = query.trim().toLowerCase().replace(/(-usd|usdt|\/usd)$/i, "");
  const cryptoMatches =
    qNorm.length > 0
      ? SPOT_CRYPTO_CATALOG.filter(
          (c) => c.symbol.toLowerCase().includes(qNorm) || c.name.toLowerCase().includes(qNorm)
        )
      : [];

  const primaryResults = [
    ...cryptoMatches,
    ...results.filter((r) => {
      const m = r.market ?? detectMarket(r.symbol, r.exchange);
      if (m === "in") return true;
      return enabledMarkets[m];
    }),
  ];
  const onDemandResults = results.filter((r) => !primaryResults.includes(r));
  const ordered = [...primaryResults, ...onDemandResults];

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => setSelected(0), [ordered.length]);

  if (!open) return null;

  const pick = (r: SearchResult, watch = false) => {
    setActiveSymbol(r.symbol);
    if (watch) addToWatchlist(r.symbol);
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-start justify-center pt-20 px-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-[620px] rounded-2xl glass-surface overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border)] bg-[var(--bg)]/60">
          <svg
            className="w-4 h-4 text-[var(--amber)] shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.25 5.25a7.5 7.5 0 0011.4 11.4z" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "ArrowDown") setSelected((s) => Math.min(s + 1, ordered.length - 1));
              if (e.key === "ArrowUp") setSelected((s) => Math.max(s - 1, 0));
              if (e.key === "Enter" && ordered[selected]) pick(ordered[selected], e.shiftKey);
            }}
            placeholder="Search NSE/BSE stocks (Reliance, TCS, HDFC) or any global ticker…"
            className="w-full !bg-transparent !border-0 !p-0 !shadow-none text-[14px] text-[var(--text)] placeholder:text-[var(--text-dim)]"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--panel-2)] border border-[var(--border)] text-[10px] font-mono text-[var(--text-dim)]">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-96 overflow-auto p-1.5">
          {primaryResults.map((r, i) => {
            const initials = formatDisplaySymbol(r.symbol).slice(0, 2).toUpperCase();
            return (
              <div
                key={r.symbol + i}
                onClick={() => pick(r)}
                className={`px-3 py-2 rounded-xl flex items-center gap-3 cursor-pointer transition-colors ${
                  i === selected
                    ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                    : "hover:bg-[var(--panel-2)] text-[var(--text)]"
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-[var(--panel-2)] border border-[var(--border)] flex items-center justify-center font-mono text-[10px] font-bold text-[var(--amber)] shrink-0">
                  {initials}
                </span>
                <span className="w-28 font-mono font-semibold text-[12.5px] truncate">{r.symbol}</span>
                <span className="flex-1 text-[12.5px] text-[var(--text-secondary)] truncate">{r.name}</span>
                <span className="pill-neutral text-[10px]">{r.exchange}</span>
                <span className="text-[10px] font-mono text-[var(--text-dim)] w-12 text-right">{r.type}</span>
              </div>
            );
          })}

          {onDemandResults.length > 0 && (
            <>
              <div className="px-3 py-1.5 mt-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-dim)]">
                Global / Crypto (On Demand)
              </div>
              {onDemandResults.map((r, idx) => {
                const i = primaryResults.length + idx;
                const m = r.market ?? detectMarket(r.symbol, r.exchange);
                return (
                  <div
                    key={r.symbol + i}
                    onClick={() => pick(r)}
                    className={`px-3 py-2 rounded-xl flex gap-2.5 items-center cursor-pointer transition-colors ${
                      i === selected
                        ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                        : "hover:bg-[var(--panel-2)] text-[var(--text)]"
                    }`}
                  >
                    <span className="w-24 font-mono font-semibold text-[12.5px] truncate">{r.symbol}</span>
                    <span className="flex-1 text-[12.5px] text-[var(--text-secondary)] truncate">{r.name}</span>
                    <span className="text-[10px] font-mono text-[var(--text-dim)]">{r.exchange}</span>
                    {m !== "in" && (
                      <button
                        className="term-btn !py-0.5 !px-2 !text-[10px]"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMarket(m, true);
                          pick(r);
                        }}
                      >
                        + Enable {m.toUpperCase()}
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {!query && (
            <div className="px-4 py-6 text-center text-[12px] text-[var(--text-dim)]">
              Type a company name or ticker symbol to jump straight to its chart & quote.
            </div>
          )}

          {query && ordered.length === 0 && (
            <div className="px-4 py-6 text-center text-[12px] text-[var(--text-dim)]">
              No results found for “{query}”
            </div>
          )}
        </div>

        {/* Footer Shortcuts */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--border)] bg-[var(--bg)]/50 text-[10.5px] font-mono text-[var(--text-dim)]">
          <span>↑↓ Navigate · ↵ Open</span>
          <span>⇧↵ Open &amp; Add to Watchlist</span>
        </div>
      </div>
    </div>
  );
}
