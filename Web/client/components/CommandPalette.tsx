"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { detectMarket } from "@openterminal/shared";
import { apiGet, type SearchResult } from "../lib/api";
import { useTerminal } from "../store/terminal";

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

  // Partition into primary (enabled markets) vs on-demand global/crypto matches
  const primaryResults = results.filter((r) => {
    const m = r.market ?? detectMarket(r.symbol, r.exchange);
    if (m === "in") return true;
    return enabledMarkets[m];
  });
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
      className="fixed inset-0 bg-black/75 z-50 flex items-start justify-center pt-16 px-3"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-[600px] bg-[var(--panel)] border border-[var(--amber-dim)]"
        onClick={(e) => e.stopPropagation()}
      >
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
          placeholder="Search NSE/BSE stocks (e.g. Reliance, TCS, HDFC) or any global ticker…  (Shift+Enter = +Watchlist)"
          className="w-full !border-0 !border-b !border-[var(--border)] px-3 py-2 text-[13px]"
        />
        <div className="max-h-96 overflow-auto">
          {primaryResults.map((r, i) => (
            <div
              key={r.symbol + i}
              onClick={() => pick(r)}
              className={`px-3 py-1.5 flex gap-3 cursor-pointer ${
                i === selected ? "bg-[#1f1a10] text-[var(--amber)]" : "hover:bg-[#161616]"
              }`}
            >
              <span className="w-28 font-bold truncate">{r.symbol}</span>
              <span className="flex-1 truncate">{r.name}</span>
              <span className="dim">{r.exchange}</span>
              <span className="dim w-14 text-right">{r.type}</span>
            </div>
          ))}

          {onDemandResults.length > 0 && (
            <>
              <div className="px-3 py-1 text-[10px] uppercase tracking-wider dim bg-[var(--panel-2)] border-y border-[var(--border)]">
                Global / Crypto (On Demand — currently hidden from navigation)
              </div>
              {onDemandResults.map((r, idx) => {
                const i = primaryResults.length + idx;
                const m = r.market ?? detectMarket(r.symbol, r.exchange);
                return (
                  <div
                    key={r.symbol + i}
                    onClick={() => pick(r)}
                    className={`px-3 py-1.5 flex gap-2 items-center cursor-pointer ${
                      i === selected ? "bg-[#1f1a10] text-[var(--amber)]" : "hover:bg-[#161616]"
                    }`}
                  >
                    <span className="w-24 font-bold truncate">{r.symbol}</span>
                    <span className="flex-1 truncate">{r.name}</span>
                    <span className="dim text-[10px]">{r.exchange}</span>
                    {m !== "in" && (
                      <button
                        className="term-btn text-[9px] py-0 px-1.5"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMarket(m, true);
                          pick(r);
                        }}
                      >
                        + ENABLE {m.toUpperCase()}
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {query && ordered.length === 0 && (
            <div className="px-3 py-3 dim">No results for “{query}”</div>
          )}
        </div>
      </div>
    </div>
  );
}
