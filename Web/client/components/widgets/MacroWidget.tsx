"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getActiveRegions, type MarketRegion } from "@openterminal/shared";
import { apiGet, fmt, pctClass, type MacroData } from "../../lib/api";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";
import { useTerminal } from "../../store/terminal";
import Flash from "../Flash";

export default function MacroWidget() {
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const regions = getActiveRegions(enabledMarkets);

  const [region, setRegion] = useState<MarketRegion>("in");

  // Reset back to India if user disables the currently selected global region
  useEffect(() => {
    if (!regions.includes(region)) setRegion("in");
  }, [regions, region]);

  const { data, error } = useQuery({
    queryKey: ["macro", region],
    queryFn: () => apiGet<MacroData>(`/api/macro?region=${region}`),
    refetchInterval: 3_000,
  });

  return (
    <div>
      {regions.length > 1 && (
        <div className="flex gap-1 p-1 border-b border-[#161616]">
          {regions.map((r) => (
            <button
              key={r}
              className={`term-btn ${region === r ? "active" : ""}`}
              onClick={() => setRegion(r)}
            >
              {r === "in" ? "INDIA" : r.toUpperCase()}
            </button>
          ))}
        </div>
      )}
      {error ? (
        <div className="p-2 down">Error: {(error as Error).message}</div>
      ) : !data ? (
        <div className="p-2 dim">Loading macro data…</div>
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
    <div>
      <div className="px-2 py-1 dim text-[10px] uppercase flex justify-between flex-wrap gap-1">
        <span>{title}</span>
        <span className="flex gap-2">
          {data.vix !== null && (
            <span
              className="cursor-pointer"
              onClick={() => setActiveSymbol(data.vixSymbol ?? (region === "in" ? "^INDIAVIX" : "^VIX"))}
            >
              {data.vixLabel ?? "VIX"}{" "}
              <Flash value={data.vix} className="amber">
                {fmt(data.vix, 2)}
              </Flash>
            </span>
          )}
          {data.policyRate !== null && (
            <span>
              {data.policyRateLabel ?? "Rate"}{" "}
              <Flash value={data.policyRate} className="amber">
                {fmt(data.policyRate, 2)}%
              </Flash>
            </span>
          )}
          {data.inflation !== null && (
            <span>
              {data.inflationLabel ?? "CPI"}{" "}
              <Flash value={data.inflation} className="amber">
                {fmt(data.inflation, 1)}%
              </Flash>
            </span>
          )}
        </span>
      </div>

      {data.yields.length >= 2 && (
        <div className="h-24 px-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.yields} margin={{ top: 4, right: 12, bottom: 0, left: -22 }}>
              <XAxis dataKey="tenor" stroke="#808080" fontSize={9} />
              <YAxis stroke="#808080" fontSize={9} domain={["auto", "auto"]} />
              <Tooltip
                contentStyle={{ background: "#111", border: "1px solid #262626", fontSize: 10 }}
                labelStyle={{ color: "#808080" }}
              />
              <Line type="monotone" dataKey="value" stroke="#ff9900" strokeWidth={1.5} dot={{ r: 2 }} />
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
          {data.indexes.map((q) => (
            <tr key={q.symbol} onClick={() => setActiveSymbol(q.symbol)}>
              <td>{q.label}</td>
              <td>
                <Flash value={q.price}>{fmt(q.price, 2, q.symbol === "USDINR=X" ? "INR" : undefined)}</Flash>
              </td>
              <td className={pctClass(q.changePercent)}>
                <Flash value={q.changePercent}>{fmt(q.changePercent)}%</Flash>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.source && (
        <div className="px-2 py-1 dim text-[9px] text-right">Source: {data.source}</div>
      )}
    </div>
  );
}
