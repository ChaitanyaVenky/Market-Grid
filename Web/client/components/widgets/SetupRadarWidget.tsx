"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  formatDisplaySymbol,
  isIndianSymbol,
  scanTradeSetups,
  type SetupTag,
} from "@openterminal/shared";
import { apiGet, fmt, type Quote } from "../../lib/api";
import { useTerminal } from "../../store/terminal";

const FILTERS: Array<"ALL" | SetupTag> = ["ALL", "BREAKOUT", "MOMENTUM", "OVERSOLD", "PULLBACK"];

export default function SetupRadarWidget() {
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const [market, setMarket] = useState<"in" | "us">("in");
  const [filter, setFilter] = useState<"ALL" | SetupTag>("ALL");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["screener-radar", market],
    queryFn: () => apiGet<Quote[]>(`/api/screener?market=${market}`),
    refetchInterval: 45_000,
  });

  const setups = useMemo(() => {
    const all = scanTradeSetups(rows);
    return filter === "ALL" ? all : all.filter((s) => s.tag === filter);
  }, [rows, filter]);

  return (
    <div className="flex flex-col h-full">
      <div className="p-2.5 border-b border-[var(--border)] space-y-2 bg-[var(--panel-2)]/50">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display font-semibold text-[12.5px] text-[var(--text)]">
            Setup Radar · {setups.length} active
          </span>
          {enabledMarkets.us && (
            <div className="inline-flex p-0.5 rounded-lg bg-[var(--panel)] border border-[var(--border)]">
              {(["in", "us"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMarket(m)}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                    market === m ? "bg-[var(--amber)] text-white" : "text-[var(--text-dim)]"
                  }`}
                >
                  {m === "in" ? "NSE" : "US"}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border cursor-pointer transition-colors ${
                filter === f
                  ? "bg-[var(--amber-soft)] border-[var(--amber)]/50 text-[var(--amber)]"
                  : "border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto divide-y divide-[var(--row-divider)] p-1.5">
        {isLoading && <div className="p-4 text-xs text-[var(--text-dim)]">Scanning charts for setups…</div>}
        {!isLoading && setups.length === 0 && (
          <div className="p-6 text-center text-xs text-[var(--text-dim)]">
            No matching setups right now. Try selecting “ALL”.
          </div>
        )}
        {setups.map((s) => {
          const ccy = isIndianSymbol(s.symbol) ? "INR" : "USD";
          const isUp = s.changePercent >= 0;
          return (
            <div
              key={s.symbol}
              onClick={() => setActiveSymbol(s.symbol)}
              className="p-2.5 rounded-xl hover:bg-[var(--panel-2)] cursor-pointer transition-colors space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-[12.5px] text-[var(--text)]">
                    {formatDisplaySymbol(s.symbol)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold ${
                      s.tag === "BREAKOUT" || s.tag === "MOMENTUM"
                        ? "bg-[var(--up-soft)] text-[var(--up)]"
                        : s.tag === "OVERSOLD"
                        ? "bg-[var(--down-soft)] text-[var(--down)]"
                        : "bg-[var(--amber-soft)] text-[var(--amber)]"
                    }`}
                  >
                    {s.tag}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold text-[var(--amber)]">
                  {s.score}/100
                </span>
              </div>
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-[var(--text-dim)] truncate pr-2">{s.summary}</span>
                <span className={isUp ? "pill-up text-[10.5px]" : "pill-down text-[10.5px]"}>
                  {fmt(s.price, 2, ccy)} ({isUp ? "+" : ""}
                  {s.changePercent.toFixed(2)}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
