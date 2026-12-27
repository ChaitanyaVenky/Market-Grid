"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { apiGet, fmt, fmtBig } from "../../lib/api";
import { useWidgetSymbol, type WidgetInstance } from "../../store/terminal";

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

type CongressFiling = {
  docId: string;
  year: number;
  filingDate: string;
  representative: string;
  stateDistrict: string;
  filingType: string;
  pdfUrl: string;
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
  const [tab, setTab] = useState<"congress" | "sec">("congress");
  const [query, setQuery] = useState("");

  const { data = [], isLoading, error } = useQuery({
    queryKey: ["insider", symbol],
    queryFn: () => apiGet<InsiderTransaction[]>(`/api/insider/${encodeURIComponent(symbol)}`),
    staleTime: 3_600_000,
    enabled: tab === "sec",
  });

  const { data: congress = [], isLoading: congressLoading } = useQuery({
    queryKey: ["congress", query],
    queryFn: () =>
      apiGet<CongressFiling[]>(
        query.trim() ? `/api/congress?q=${encodeURIComponent(query.trim())}` : "/api/congress"
      ),
    staleTime: 3_600_000,
    enabled: tab === "congress",
  });

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 p-2 border-b border-[var(--border)] shrink-0 flex-wrap">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setTab("congress")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
              tab === "congress"
                ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            US Congress Filings (Official PTR)
          </button>
          <button
            onClick={() => setTab("sec")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
              tab === "sec"
                ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            SEC Form 4 ({symbol})
          </button>
        </div>

        {tab === "congress" && (
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter rep or state (e.g. Pelosi, CA)…"
            className="!py-1 !px-2.5 !text-[11px] w-56"
          />
        )}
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
                      No recent SEC Form 4 transactions for {symbol}. Select a US stock (e.g. AAPL, NVDA) or view US Congress Filings.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )
        ) : congressLoading ? (
          <div className="p-3 dim text-xs">Loading official US House Clerk STOCK Act filings…</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Filed Date</th>
                <th>Representative</th>
                <th>District</th>
                <th>Filing</th>
                <th>Official PDF</th>
              </tr>
            </thead>
            <tbody>
              {congress.map((c) => (
                <tr key={`${c.year}-${c.docId}`}>
                  <td className="!text-left dim whitespace-nowrap">{c.filingDate}</td>
                  <td className="!text-left font-semibold text-[var(--text)]">{c.representative}</td>
                  <td className="!text-left font-mono text-[var(--amber)]">{c.stateDistrict || "—"}</td>
                  <td className="!text-left dim">{c.filingType}</td>
                  <td className="!text-right">
                    <a
                      href={c.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--amber)] hover:underline font-semibold text-[11px]"
                    >
                      View PTR PDF ↗
                    </a>
                  </td>
                </tr>
              ))}
              {congress.length === 0 && (
                <tr>
                  <td colSpan={5} className="dim p-3">
                    No matching US House Clerk PTR filings found. Try clearing your filter.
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
