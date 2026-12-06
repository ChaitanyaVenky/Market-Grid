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
    <div>
      <div className="flex gap-1 p-1 border-b border-[#161616]">
        <button className={`term-btn ${mode === "india" ? "active" : ""}`} onClick={() => setMode("india")}>
          INDIA MARKETS
        </button>
        <button className={`term-btn ${mode === "symbol" ? "active" : ""}`} onClick={() => setMode("symbol")}>
          {formatDisplaySymbol(symbol)}
        </button>
        {(enabledMarkets.us || enabledMarkets.eu) && (
          <button className={`term-btn ${mode === "global" ? "active" : ""}`} onClick={() => setMode("global")}>
            GLOBAL
          </button>
        )}
      </div>
      {isLoading && <div className="p-2 dim">Loading Indian market news…</div>}
      {data.map((n, i) => {
        const body = (
          <>
            <div className="truncate">{n.title}</div>
            <div className="dim text-[10px]">
              {n.publisher}
              {n.publishedAt ? " · " + fmtISTTime(n.publishedAt) : ""}
            </div>
          </>
        );
        const className = "block px-2 py-1 border-b border-[#161616] hover:bg-[#161616]";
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
  );
}
