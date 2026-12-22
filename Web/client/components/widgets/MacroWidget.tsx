"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getActiveRegions, type MarketRegion } from "@openterminal/shared";
import { apiGet, fmt, type MacroData } from "../../lib/api";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";
import { useTerminal } from "../../store/terminal";
import Flash from "../Flash";

export default function MacroWidget() {
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const regions = getActiveRegions(enabledMarkets);

  const [region, setRegion] = useState<MarketRegion>("in");

  useEffect(() => {
    if (!regions.includes(region)) setRegion("in");
  }, [regions, region]);

  const { data, error } = useQuery({
    queryKey: ["macro", region],
    queryFn: () => apiGet<MacroData>(`/api/macro?region=${region}`),
    refetchInterval: 3_000,
  });

  return (
    <div className="flex flex-col h-full">
      {regions.length > 1 && (
        <div className="flex gap-1.5 p-2.5 border-b border-[var(--border)]">
          {regions.map((r) => (
            <button
              key={r}
              className={`term-btn ${region === r ? "active" : ""}`}
              onClick={() => setRegion(r)}
            >
              {r === "in" ? "India" : r.toUpperCase()}
            </button>
          ))}
        </div>
      )}
      {error ? (
        <div className="p-3.5 down text-xs">Error: {(error as Error).message}</div>
      ) : !data ? (
        <div className="p-3.5 dim text-xs">Loading macro data…</div>
      ) : (
        <MacroBody data={data} region={region} setActiveSymbol={setActiveSymbol} />
      )}
    </div>
  );
}

function MacroBody({
  data,
  region,
  setActiveSymbol,
}: {
  data: MacroData;
  region: MarketRegion;
  setActiveSymbol: (s: string) => void;
}) {
  const title =
    region === "in"
      ? "India Sovereign Rates & VIX"
      : region === "eu"
      ? "Euro Area AAA Yield Curve"
      : "US Treasury Yield Curve";

  return (
    <div className="flex-1 overflow-auto">
      <div className="px-3 py-2.5 flex items-center justify-between flex-wrap gap-2 border-b border-[var(--row-divider)]">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
          {title}
        </span>
        <div className="flex gap-1.5 flex-wrap">
          {data.vix !== null && (
            <button
              className="px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-mono text-[10.5px] font-semibold cursor-pointer hover:opacity-90"
              onClick={() => setActiveSymbol(data.vixSymbol ?? (region === "in" ? "^INDIAVIX" : "^VIX"))}
            >
              {data.vixLabel ?? "VIX"} <Flash value={data.vix}>{fmt(data.vix, 2)}</Flash>
            </button>
          )}
          {data.policyRate !== null && (
            <span className="pill-neutral">
              {data.policyRateLabel ?? "Rate"} <Flash value={data.policyRate} className="text-[var(--text)] ml-1">{fmt(data.policyRate, 2)}%</Flash>
            </span>
          )}
          {data.inflation !== null && (
            <span className="pill-neutral">
              {data.inflationLabel ?? "CPI"} <Flash value={data.inflation} className="text-[var(--text)] ml-1">{fmt(data.inflation, 1)}%</Flash>
            </span>
          )}
        </div>
      </div>

      {data.yields.length >= 2 && (
        <div className="h-28 px-2 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.yields} margin={{ top: 6, right: 12, bottom: 2, left: -20 }}>
              <XAxis dataKey="tenor" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke="#64748B" fontSize={10} domain={["auto", "auto"]} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  background: "#151D2E",
                  border: "1px solid #334155",
                  borderRadius: "10px",
                  fontSize: 11,
                  color: "#F8FAFC",
                }}
                labelStyle={{ color: "#94A3B8" }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#14B8A6"
                strokeWidth={2}
                dot={{ r: 3, fill: "#14B8A6", strokeWidth: 0 }}
                activeDot={{ r: 5, fill: "#10B981" }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <table className="data-table">
        <thead>
          <tr>
            <th>Index / Benchmark</th>
            <th>Last</th>
            <th>Chg%</th>
          </tr>
        </thead>
        <tbody>
          {data.indexes.map((q) => {
            const isUp = (q.changePercent ?? 0) >= 0;
            return (
              <tr key={q.symbol} onClick={() => setActiveSymbol(q.symbol)}>
                <td className="font-semibold text-[var(--text)]">{q.label}</td>
                <td className="font-semibold text-[var(--text)]">
                  <Flash value={q.price}>{fmt(q.price, 2, q.symbol === "USDINR=X" ? "INR" : undefined)}</Flash>
                </td>
                <td>
                  <Flash value={q.changePercent} className={isUp ? "pill-up" : "pill-down"}>
                    {q.changePercent !== null && q.changePercent !== undefined
                      ? `${isUp ? "+" : ""}${fmt(q.changePercent)}%`
                      : "—"}
                  </Flash>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {data.source && (
        <div className="px-3 py-1.5 text-[10px] font-mono text-[var(--text-dim)] text-right border-t border-[var(--row-divider)]">
          Source: {data.source}
        </div>
      )}
    </div>
  );
}
