"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { formatDisplaySymbol, getActiveRegions, type MarketRegion } from "@openterminal/shared";
import { apiGet, fmt, fmtBig, pctClass } from "../../lib/api";
import { useTerminal } from "../../store/terminal";
import Flash from "../Flash";

type Row = {
  symbol: string;
  name: string;
  price: number | null;
  changePercent: number | null;
  volume: number | null;
  marketCap: number | null;
  sector: string;
  currency?: string;
};

export default function ScreenerWidget() {
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const regions = getActiveRegions(enabledMarkets);

  const [market, setMarket] = useState<MarketRegion>("in");
  const [sector, setSector] = useState("");
  const [changeMin, setChangeMin] = useState("");
  const [marketCapInput, setMarketCapInput] = useState("");
  const [volumeMinM, setVolumeMinM] = useState("");
  const [sort, setSort] = useState("marketCap");
  const [dir, setDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    if (!regions.includes(market)) setMarket("in");
  }, [regions, market]);

  const { data: sectors = [] } = useQuery({
    queryKey: ["sectors", market],
    queryFn: () => apiGet<string[]>(`/api/sectors?market=${market}`),
    staleTime: 600_000,
  });

  const params = new URLSearchParams();
  params.set("market", market);
  if (sector) params.set("sector", sector);
  if (changeMin) params.set("changeMin", changeMin);
  if (marketCapInput) {
    // India input is in ₹ Crore (1 Cr = 1e7 INR); US/EU in Billion (1e9)
    const mult = market === "in" ? 1e7 : 1e9;
    params.set("marketCapMin", String(Number(marketCapInput) * mult));
  }
  if (volumeMinM) params.set("volumeMin", String(Number(volumeMinM) * 1e6));
  params.set("sort", sort);
  params.set("dir", dir);

  const { data = [], isLoading, error } = useQuery({
    queryKey: ["screener", params.toString()],
    queryFn: () => apiGet<Row[]>(`/api/screener?${params}`),
    refetchInterval: 20_000,
  });

  const ccy = market === "in" ? "INR" : market === "eu" ? "EUR" : "USD";

  const th = (key: string, label: string) => (
    <th
      onClick={() => {
        if (sort === key) setDir(dir === "asc" ? "desc" : "asc");
        else setSort(key);
      }}
      className={sort === key ? "!text-[var(--amber)]" : ""}
    >
      {label} {sort === key ? (dir === "desc" ? "▼" : "▲") : ""}
    </th>
  );

  return (
    <div>
      <div className="flex gap-2 p-2 flex-wrap items-center border-b border-[var(--border)]">
        {regions.length > 1 && (
          <div className="flex gap-1">
            {regions.map((m) => (
              <button
                key={m}
                className={`term-btn ${market === m ? "active" : ""}`}
                onClick={() => {
                  setMarket(m);
                  setSector("");
                }}
              >
                {m === "in" ? "NSE INDIA" : m.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <select value={sector} onChange={(e) => setSector(e.target.value)}>
          <option value="">All sectors</option>
          {sectors.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          className="w-20"
          placeholder="Chg% min"
          value={changeMin}
          onChange={(e) => setChangeMin(e.target.value)}
        />
        <input
          className="w-28"
          placeholder={market === "in" ? "MCap min (₹ Cr)" : "MCap min ($B)"}
          value={marketCapInput}
          onChange={(e) => setMarketCapInput(e.target.value)}
        />
        <input
          className="w-24"
          placeholder="Vol min (M)"
          value={volumeMinM}
          onChange={(e) => setVolumeMinM(e.target.value)}
        />
        <span className="dim ml-auto">{isLoading ? "…" : `${data.length} results`}</span>
      </div>
      {error && <div className="p-2 down">Error: {(error as Error).message}</div>}
      <table className="data-table">
        <thead>
          <tr>
            {th("symbol", "Sym")}
            <th>Name</th>
            <th>Sector</th>
            {th("price", "Last")}
            {th("changePercent", "Chg%")}
            {th("volume", "Vol")}
            {th("marketCap", "MCap")}
          </tr>
        </thead>
        <tbody>
          {data.map((q) => (
            <tr key={q.symbol} onClick={() => setActiveSymbol(q.symbol)}>
              <td className="font-bold">{formatDisplaySymbol(q.symbol)}</td>
              <td className="!text-left max-w-44 truncate">{q.name}</td>
              <td className="!text-left dim">{q.sector}</td>
              <td>
                <Flash value={q.price}>{fmt(q.price, 2, q.currency ?? ccy)}</Flash>
              </td>
              <td className={pctClass(q.changePercent)}>
                <Flash value={q.changePercent}>{fmt(q.changePercent)}%</Flash>
              </td>
              <td>{fmtBig(q.volume)}</td>
              <td>{fmtBig(q.marketCap, q.currency ?? ccy)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
