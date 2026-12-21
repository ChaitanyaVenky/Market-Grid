"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { formatDisplaySymbol, isIndianSymbol } from "@openterminal/shared";
import { apiGet, fmt, fmtBig, type Quote } from "../../lib/api";
import { normalizeSymbol, symbolsParam } from "../../lib/symbol";
import { useTerminal } from "../../store/terminal";
import Flash from "../Flash";

export default function WatchlistWidget() {
  const watchlist = useTerminal((s) => s.watchlist);
  const activeSymbol = useTerminal((s) => s.activeSymbol);
  const addToWatchlist = useTerminal((s) => s.addToWatchlist);
  const removeFromWatchlist = useTerminal((s) => s.removeFromWatchlist);
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const [input, setInput] = useState("");
  const [invalid, setInvalid] = useState(false);

  const { data = [] } = useQuery({
    queryKey: ["watchlist", watchlist.join(",")],
    queryFn: () => apiGet<Quote[]>(`/api/quotes?symbols=${symbolsParam(watchlist)}`),
    enabled: watchlist.length > 0,
    refetchInterval: 2_000,
  });

  return (
    <div className="flex flex-col h-full">
      <form
        className="flex gap-2 p-2.5 border-b border-[var(--border)] bg-[var(--panel)]/50 shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim()) return;
          const raw = input.trim().toUpperCase();
          const candidate = /^[A-Z0-9&-]+$/.test(raw) && !raw.includes(".") ? `${raw}.NS` : raw;
          const sym = normalizeSymbol(candidate);
          if (!sym) {
            setInvalid(true);
            return;
          }
          addToWatchlist(sym);
          setInput("");
        }}
      >
        <input
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setInvalid(false);
          }}
          placeholder="Quick-add NSE ticker (e.g. TATAMOTORS)…"
          title={invalid ? "Not a valid ticker symbol" : undefined}
          aria-invalid={invalid}
          className={`flex-1 ${invalid ? "!border-[var(--down)]" : ""}`}
        />
        <button className="term-btn active shrink-0" type="submit">
          + Add
        </button>
      </form>

      <div className="flex-1 overflow-auto divide-y divide-[var(--row-divider)] px-1.5 py-1">
        {watchlist.map((sym) => {
          const q = data.find((d) => d.symbol === sym);
          const ccy = q?.currency ?? (isIndianSymbol(sym) ? "INR" : "USD");
          const display = formatDisplaySymbol(sym);
          const initials = display.slice(0, 2).toUpperCase();
          const isUp = (q?.changePercent ?? 0) >= 0;
          const isSelected = sym === activeSymbol;

          return (
            <div
              key={sym}
              onClick={() => setActiveSymbol(sym)}
              className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer transition-colors group ${
                isSelected ? "bg-[var(--amber-soft)]" : "hover:bg-[var(--panel-2)]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-[11px] font-bold shrink-0 border ${
                    isUp
                      ? "bg-[var(--up-soft)] border-[var(--up)]/30 text-[var(--up)]"
                      : "bg-[var(--down-soft)] border-[var(--down)]/30 text-[var(--down)]"
                  }`}
                >
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-[12.5px] text-[var(--text)] truncate" title={sym}>
                    {display}
                  </div>
                  <div className="text-[11px] text-[var(--text-dim)] truncate">
                    {q?.name ? q.name : `Vol ${fmtBig(q?.volume)}`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="text-right">
                  <div className="font-mono font-semibold text-[12.5px] text-[var(--text)]">
                    <Flash value={q?.price}>{fmt(q?.price, 2, ccy)}</Flash>
                  </div>
                  <div className="mt-0.5">
                    <Flash value={q?.changePercent} className={isUp ? "pill-up" : "pill-down"}>
                      {q?.changePercent !== null && q?.changePercent !== undefined
                        ? `${isUp ? "+" : ""}${fmt(q.changePercent)}%`
                        : "—"}
                    </Flash>
                  </div>
                </div>

                <button
                  title="Remove from watchlist"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFromWatchlist(sym);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-[var(--text-dim)] hover:text-[var(--down)] hover:bg-[var(--down-soft)] transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
