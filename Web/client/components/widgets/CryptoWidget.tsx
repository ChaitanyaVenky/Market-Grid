"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, fmt, fmtBig, pctClass } from "../../lib/api";
import Flash from "../Flash";
import { useTerminal } from "../../store/terminal";

type CryptoRow = {
  id: string;
  symbol: string;
  name: string;
  price: number | null;
  changePercent24h: number | null;
  marketCap: number | null;
  volume24h: number | null;
  rank: number | null;
  sparkline: number[];
};
type GlobalStats = { totalMarketCap: number; btcDominance: number; ethDominance: number };

function fmtPrice(p: number | null): string {
  if (p === null || !isFinite(p)) return "—";
  return p >= 1 ? fmt(p, 2, "USD") : `$${p.toPrecision(4)}`;
}

function Sparkline({ data }: { data: number[] }) {
  if (data.length < 2) return null;
  const w = 60;
  const h = 16;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data
    .map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / (max - min || 1)) * h}`)
    .join(" ");
  const upTrend = data[data.length - 1] >= data[0];
  return (
    <svg width={w} height={h}>
      <polyline points={pts} fill="none" stroke={upTrend ? "#00D09C" : "#FF4D5E"} strokeWidth={1.25} />
    </svg>
  );
}

export default function CryptoWidget() {
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const selectedCrypto = useTerminal((s) => s.selectedCrypto);
  const setOnboardingOpen = useTerminal((s) => s.setOnboardingOpen);
  const [filter, setFilter] = useState<"mine" | "all">("mine");

  const { data = [], error } = useQuery({
    queryKey: ["crypto"],
    queryFn: () => apiGet<CryptoRow[]>("/api/crypto"),
    refetchInterval: 5_000,
  });
  const { data: global } = useQuery({
    queryKey: ["crypto-global"],
    queryFn: () => apiGet<GlobalStats>("/api/crypto/global"),
    refetchInterval: 30_000,
  });

  if (error) return <div className="p-2 down">Error: {(error as Error).message}</div>;

  const selectedSet = new Set(selectedCrypto.map((s) => s.toUpperCase()));
  const rows =
    filter === "mine" && selectedSet.size > 0
      ? data.filter((c) => selectedSet.has(c.symbol.toUpperCase()))
      : data;

  return (
    <div>
      <div className="flex items-center gap-2 px-2 py-1.5 border-b border-[var(--border)] flex-wrap">
        <button className={`term-btn ${filter === "mine" ? "active" : ""}`} onClick={() => setFilter("mine")}>
          MY COINS ({selectedCrypto.length})
        </button>
        <button className={`term-btn ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>
          TOP 50
        </button>
        <button className="term-btn" onClick={() => setOnboardingOpen(true)}>
          EDIT COINS
        </button>
        {global && (
          <span className="dim ml-auto text-[10px]">
            MCap <span className="text-[var(--text)]">{fmtBig(global.totalMarketCap, "USD")}</span> · BTC.D{" "}
            <span className="amber">{fmt(global.btcDominance, 1)}%</span>
          </span>
        )}
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Asset</th>
            <th>Price</th>
            <th>24h%</th>
            <th>MCap</th>
            <th>Vol 24h</th>
            <th>7d</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} onClick={() => setActiveSymbol(c.symbol)}>
              <td className="dim">{c.rank ?? "—"}</td>
              <td className="!text-left">
                <span className="font-bold">{c.symbol}</span> <span className="dim">{c.name}</span>
              </td>
              <td>
                <Flash value={c.price}>{fmtPrice(c.price)}</Flash>
              </td>
              <td className={pctClass(c.changePercent24h)}>
                <Flash value={c.changePercent24h}>{fmt(c.changePercent24h)}%</Flash>
              </td>
              <td>{fmtBig(c.marketCap, "USD")}</td>
              <td>{fmtBig(c.volume24h, "USD")}</td>
              <td>
                <Sparkline data={c.sparkline.filter((_, i) => i % 4 === 0)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
