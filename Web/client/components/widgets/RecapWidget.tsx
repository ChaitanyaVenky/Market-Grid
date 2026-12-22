"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatDisplaySymbol } from "@openterminal/shared";
import { apiGet, fmt, fmtISTTime, pctClass, type RecapData } from "../../lib/api";
import { isSafeHttpUrl } from "../../lib/links";
import { useTerminal } from "../../store/terminal";
import Flash from "../Flash";

export default function RecapWidget() {
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const [market, setMarket] = useState<"in" | "us">("in");

  useEffect(() => {
    if (market === "us" && !enabledMarkets.us) setMarket("in");
  }, [market, enabledMarkets.us]);

  const { data, error } = useQuery({
    queryKey: ["recap", market],
    queryFn: () => apiGet<RecapData>(`/api/recap?market=${market}`),
    refetchInterval: 15_000,
  });

  if (error) return <div className="p-2 down">Error: {(error as Error).message}</div>;
  if (!data) return <div className="p-2 dim">Loading market recap…</div>;

  return (
    <div>
      <div className="px-2 py-1 flex justify-between items-center border-b border-[var(--border)]">
        <div className="flex gap-1 items-center">
          <span className="dim text-[10px] uppercase">
            {market === "in" ? "India Market Recap" : "US Market Recap"}
          </span>
          {enabledMarkets.us && (
            <>
              <button className={`term-btn text-[9px] ${market === "in" ? "active" : ""}`} onClick={() => setMarket("in")}>
                IN
              </button>
              <button className={`term-btn text-[9px] ${market === "us" ? "active" : ""}`} onClick={() => setMarket("us")}>
                US
              </button>
            </>
          )}
        </div>
        <span className="dim text-[9px]">{fmtISTTime(data.updatedAt)}</span>
      </div>

      <div className="px-2 py-2 text-[12px] leading-relaxed border-b border-[var(--border)]">{data.summary}</div>

      <table className="data-table">
        <thead>
          <tr>
            <th>Index</th>
            <th>Last</th>
            <th>Chg%</th>
          </tr>
        </thead>
        <tbody>
          {data.indexes.map((q) => (
            <tr key={q.symbol} onClick={() => setActiveSymbol(q.symbol)}>
              <td>{q.label}</td>
              <td>
                <Flash value={q.price}>{fmt(q.price)}</Flash>
              </td>
              <td className={pctClass(q.changePercent)}>
                <Flash value={q.changePercent}>{fmt(q.changePercent)}%</Flash>
              </td>
            </tr>
          ))}
          {data.vix !== null && (
            <tr className="cursor-pointer" onClick={() => setActiveSymbol(data.vixSymbol ?? "^INDIAVIX")}>
              <td>{data.vixLabel ?? "INDIA VIX"}</td>
              <td colSpan={2}>
                <Flash value={data.vix} className="amber">
                  {fmt(data.vix, 2)}
                </Flash>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-x-2 px-2 py-1">
        <div>
          <div className="dim text-[10px] uppercase mb-1">Top gainers</div>
          {data.gainers.map((r) => (
            <div
              key={r.symbol}
              className="flex justify-between cursor-pointer hover:bg-[var(--panel-2)]"
              onClick={() => setActiveSymbol(r.symbol)}
            >
              <span className="truncate mr-1">{formatDisplaySymbol(r.symbol)}</span>
              <span className={pctClass(r.changePercent)}>
                <Flash value={r.changePercent}>{fmt(r.changePercent)}%</Flash>
              </span>
            </div>
          ))}
        </div>
        <div>
          <div className="dim text-[10px] uppercase mb-1">Top losers</div>
          {data.losers.map((r) => (
            <div
              key={r.symbol}
              className="flex justify-between cursor-pointer hover:bg-[var(--panel-2)]"
              onClick={() => setActiveSymbol(r.symbol)}
            >
              <span className="truncate mr-1">{formatDisplaySymbol(r.symbol)}</span>
              <span className={pctClass(r.changePercent)}>
                <Flash value={r.changePercent}>{fmt(r.changePercent)}%</Flash>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="px-2 py-1 border-t border-[var(--border)]">
        <div className="dim text-[10px] uppercase mb-1">Sector performance</div>
        {data.sectors.map((s) => (
          <div key={s.sector} className="flex justify-between">
            <span className="truncate mr-1">{s.sector}</span>
            <span className={pctClass(s.avgChangePercent)}>{fmt(s.avgChangePercent)}%</span>
          </div>
        ))}
      </div>

      <div className="border-t border-[var(--border)]">
        <div className="dim text-[10px] uppercase px-2 pt-1">Headlines</div>
        {data.news.map((n, i) => {
          const body = (
            <>
              <div className="truncate">{n.title}</div>
              <div className="dim text-[10px]">{n.publisher}</div>
            </>
          );
          const className = "block px-2 py-1 border-b border-[var(--border)] hover:bg-[var(--panel-2)]";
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
