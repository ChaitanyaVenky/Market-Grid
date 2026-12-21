"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { formatDisplaySymbol } from "@openterminal/shared";
import { apiGet, fmtISTTime, type NewsItem } from "../../lib/api";
import { isSafeHttpUrl } from "../../lib/links";
import { useTerminal, useWidgetSymbol, type WidgetInstance } from "../../store/terminal";

export default function NewsWidget({ widget }: { widget: WidgetInstance }) {
  const symbol = useWidgetSymbol(widget);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const [mode, setMode] = useState<"symbol" | "india" | "global">("india");

  const queryPath =
    mode === "symbol"
      ? `/api/news?symbol=${encodeURIComponent(symbol)}`
      : mode === "india"
      ? "/api/news?region=in"
      : "/api/news?region=us";

  const { data = [], isLoading } = useQuery({
    queryKey: ["news", mode, mode === "symbol" ? symbol : ""],
    queryFn: () => apiGet<NewsItem[]>(queryPath),
    refetchInterval: 30_000,
  });

  return (
    <div className="flex flex-col h-full">
      <div className="flex gap-1.5 p-2.5 border-b border-[var(--border)] bg-[var(--panel)]/50 shrink-0">
        <button className={`term-btn ${mode === "india" ? "active" : ""}`} onClick={() => setMode("india")}>
          India Markets
        </button>
        <button className={`term-btn ${mode === "symbol" ? "active" : ""}`} onClick={() => setMode("symbol")}>
          {formatDisplaySymbol(symbol)}
        </button>
        {(enabledMarkets.us || enabledMarkets.eu) && (
          <button className={`term-btn ${mode === "global" ? "active" : ""}`} onClick={() => setMode("global")}>
            Global
          </button>
        )}
      </div>

      <div className="flex-1 overflow-auto divide-y divide-[var(--row-divider)]">
        {isLoading && <div className="p-3.5 dim text-xs">Loading Indian market news…</div>}
        {data.map((n, i) => {
          const body = (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="font-mono font-semibold uppercase tracking-wider text-[var(--amber)] truncate">
                  {n.publisher}
                </span>
                {n.publishedAt && (
                  <span className="font-mono text-[var(--text-dim)] shrink-0">
                    {fmtISTTime(n.publishedAt)}
                  </span>
                )}
              </div>
              <div className="text-[12.5px] font-medium text-[var(--text)] leading-snug line-clamp-2 group-hover:text-[var(--amber)] transition-colors">
                {n.title}
              </div>
            </div>
          );
          const className = "block px-3.5 py-2.5 hover:bg-[var(--panel-2)] transition-colors group";
          return isSafeHttpUrl(n.link) ? (
            <a key={i} href={n.link} target="_blank" rel="noreferrer" className={className}>
              {body}
            </a>
          ) : (
            <div key={i} className={className}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
