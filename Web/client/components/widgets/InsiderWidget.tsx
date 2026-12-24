"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { apiGet, fmt, fmtBig } from "../../lib/api";
import { useTerminal, useWidgetSymbol, type WidgetInstance } from "../../store/terminal";

type InsiderTransaction = {
  filingDate: string;
  transactionDate: string;
  ownerName: string;
  ownerTitle: string | null;
  isDirector: boolean;
  isOfficer: boolean;
  isTenPercentOwner: boolean;
  transactionCode: string;
  acquiredDisposed: "A" | "D" | null;
  shares: number | null;
  pricePerShare: number | null;
  value: number | null;
  sharesOwnedAfter: number | null;
};

type CongressTrade = {
  disclosureDate: string;
  transactionDate: string;
  representative: string;
  party: string;
  district: string;
  ticker: string;
  assetDescription: string;
  type: string;
  amount: string;
};

const CODE_LABEL: Record<string, string> = {
  P: "Open market buy",
  S: "Open market sale",
  A: "Grant/award",
  M: "Option exercise",
  G: "Gift",
  F: "Tax withholding",
  C: "Conversion",
  D: "Disposition to issuer",
};

export default function InsiderWidget({ widget }: { widget: WidgetInstance }) {
  const symbol = useWidgetSymbol(widget);
  const setActiveSymbol = useTerminal((s) => s.setActiveSymbol);
  const [tab, setTab] = useState<"sec" | "congress">("sec");

  const { data = [], isLoading, error } = useQuery({
    queryKey: ["insider", symbol],
    queryFn: () => apiGet<InsiderTransaction[]>(`/api/insider/${encodeURIComponent(symbol)}`),
    staleTime: 3_600_000,
    enabled: tab === "sec",
  });

  const { data: congress = [], isLoading: congressLoading } = useQuery({
    queryKey: ["congress"],
    queryFn: () => apiGet<CongressTrade[]>("/api/congress"),
    staleTime: 3_600_000,
    enabled: tab === "congress",
  });

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-1 p-2 border-b border-[var(--border)] shrink-0">
        <button
          onClick={() => setTab("sec")}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
            tab === "sec" ? "bg-[var(--amber-soft)] text-[var(--amber)]" : "text-[var(--text-dim)] hover:text-[var(--text)]"
          }`}
        >
          SEC Form 4 ({symbol})
        </button>
        <button
          onClick={() => setTab("congress")}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
            tab === "congress" ? "bg-[var(--amber-soft)] text-[var(--amber)]" : "text-[var(--text-dim)] hover:text-[var(--text)]"
          }`}
        >
          US Congress Filings
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        {tab === "sec" ? (
          error ? (
            <div className="p-2 down">Error: {(error as Error).message}</div>
          ) : isLoading ? (
            <div className="p-2 dim">Loading insider transactions for {symbol}…</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Insider</th>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Shares</th>
                  <th>Price</th>
                  <th>Value</th>
                  <th>Owned After</th>
                </tr>
              </thead>
              <tbody>
                {data.map((t, i) => (
                  <tr key={`${t.ownerName}-${t.transactionDate}-${i}`}>
                    <td className="!text-left dim whitespace-nowrap">{t.transactionDate}</td>
                    <td className="!text-left">{t.ownerName}</td>
                    <td className="!text-left dim truncate max-w-[140px]" title={t.ownerTitle ?? ""}>
                      {t.ownerTitle ?? (t.isDirector ? "Director" : t.isTenPercentOwner ? "10%+ Owner" : "—")}
                    </td>
                    <td className={t.acquiredDisposed === "A" ? "up" : t.acquiredDisposed === "D" ? "down" : "dim"}>
                      {CODE_LABEL[t.transactionCode] ?? t.transactionCode}
                    </td>
                    <td>{fmtBig(t.shares)}</td>
                    <td>{fmt(t.pricePerShare)}</td>
                    <td>{fmtBig(t.value)}</td>
                    <td className="dim">{fmtBig(t.sharesOwnedAfter)}</td>
                  </tr>
                ))}
                {data.length === 0 && (
                  <tr>
                    <td colSpan={8} className="dim p-3">
                      No recent SEC Form 4 transactions for {symbol}. Switch to US Congress Filings or select a US stock.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )
        ) : congressLoading ? (
          <div className="p-3 dim text-xs">Loading public US Congress STOCK Act filings…</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Ticker</th>
                <th>Representative</th>
                <th>Action</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {congress.map((c, i) => {
                const isBuy = c.type.toLowerCase().includes("purchase");
                return (
                  <tr
                    key={`${c.representative}-${c.ticker}-${i}`}
                    onClick={() => setActiveSymbol(c.ticker)}
                    className="cursor-pointer hover:bg-[var(--panel-2)]"
                  >
                    <td className="!text-left dim whitespace-nowrap">{c.transactionDate || c.disclosureDate}</td>
                    <td className="!text-left font-mono font-semibold text-[var(--amber)]">{c.ticker}</td>
                    <td className="!text-left truncate max-w-[180px]" title={c.representative}>
                      {c.representative} {c.district ? `(${c.district})` : ""}
                    </td>
                    <td className={isBuy ? "up font-semibold" : "down font-semibold"}>
                      {isBuy ? "Purchase" : c.type || "Sale"}
                    </td>
                    <td className="dim whitespace-nowrap">{c.amount}</td>
                  </tr>
                );
              })}
              {congress.length === 0 && (
                <tr>
                  <td colSpan={5} className="dim p-3">
                    Public US House disclosure mirror is currently quiet or rate-limited. Try again shortly.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
