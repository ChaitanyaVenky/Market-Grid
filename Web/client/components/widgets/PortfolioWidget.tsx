"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatDisplaySymbol, isIndianSymbol } from "@openterminal/shared";
import { apiGet, apiPost, apiDelete, fmt, pctClass, type Quote } from "../../lib/api";
import { symbolsParam } from "../../lib/symbol";

type Portfolio = { id: number; name: string };
type Position = { symbol: string; quantity: number; avgCost: number; realizedPnl: number; currency?: string };
type Tx = {
  id: number;
  symbol: string;
  side: string;
  quantity: number;
  price: number;
  currency?: string;
  executed_at: string;
};

export default function PortfolioWidget() {
  const qc = useQueryClient();
  const [portfolioId, setPortfolioId] = useState<number | null>(null);
  const [showTx, setShowTx] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ symbol: "", side: "BUY", quantity: "", price: "" });

  const { data: portfolios = [] } = useQuery({
    queryKey: ["portfolios"],
    queryFn: () => apiGet<Portfolio[]>("/api/portfolios"),
  });
  const pid = portfolioId ?? portfolios[0]?.id;

  const { data: positions = [] } = useQuery({
    queryKey: ["positions", pid],
    queryFn: () => apiGet<Position[]>(`/api/portfolios/${pid}/positions`),
    enabled: !!pid,
  });

  const { data: txs = [] } = useQuery({
    queryKey: ["transactions", pid],
    queryFn: () => apiGet<Tx[]>(`/api/portfolios/${pid}/transactions`),
    enabled: !!pid && showTx,
  });

  const symbols = positions.map((p) => p.symbol);
  const { data: quotes = [] } = useQuery({
    queryKey: ["pf-quotes", symbols.join(",")],
    queryFn: () => apiGet<Quote[]>(`/api/quotes?symbols=${symbolsParam(symbols)}`),
    enabled: symbols.length > 0,
    refetchInterval: 30_000,
  });

  const addTx = useMutation({
    mutationFn: () => {
      const raw = form.symbol.trim().toUpperCase();
      const normalized = /^[A-Z0-9&-]+$/.test(raw) && !raw.includes(".") ? `${raw}.NS` : raw;
      return apiPost(`/api/portfolios/${pid}/transactions`, {
        symbol: normalized,
        side: form.side,
        quantity: Number(form.quantity),
        price: Number(form.price),
        currency: isIndianSymbol(normalized) ? "INR" : "USD",
        executed_at: new Date().toISOString(),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["positions", pid] });
      qc.invalidateQueries({ queryKey: ["transactions", pid] });
      setForm({ symbol: "", side: "BUY", quantity: "", price: "" });
      setShowForm(false);
    },
  });

  const totals = positions.reduce(
    (acc, p) => {
      const q = quotes.find((x) => x.symbol === p.symbol);
      const mv = (q?.price ?? p.avgCost) * p.quantity;
      acc.marketValue += mv;
      acc.cost += p.avgCost * p.quantity;
      acc.realized += p.realizedPnl;
      return acc;
    },
    { marketValue: 0, cost: 0, realized: 0 }
  );
  const unrealized = totals.marketValue - totals.cost;

  return (
    <div className="flex flex-col h-full">
      {/* Top Toolbar */}
      <div className="flex gap-2 p-3 items-center flex-wrap border-b border-[var(--border)]">
        <select value={pid ?? ""} onChange={(e) => setPortfolioId(Number(e.target.value))}>
          {portfolios.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)]">
          <button
            onClick={() => setShowTx(false)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
              !showTx ? "bg-[var(--panel-2)] text-[var(--amber)]" : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            Holdings
          </button>
          <button
            onClick={() => setShowTx(true)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
              showTx ? "bg-[var(--panel-2)] text-[var(--amber)]" : "text-[var(--text-dim)] hover:text-[var(--text)]"
            }`}
          >
            Transactions
          </button>
        </div>

        <button
          className="term-btn-primary ml-auto !py-1.5 !px-3 !text-[11.5px]"
          onClick={() => setShowForm((v) => !v)}
        >
          {showForm ? "Cancel" : "+ Log Trade"}
        </button>
      </div>

      {/* 3 Crisp KPI Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5 p-3 border-b border-[var(--border)] bg-[var(--bg)]/30">
        <div className="p-2.5 rounded-xl bg-[var(--panel-2)]/70 border border-[var(--border)]">
          <div className="text-[10.5px] text-[var(--text-dim)] font-medium">Total Value</div>
          <div className="font-mono font-bold text-[15px] text-[var(--text)] mt-0.5 truncate">
            {fmt(totals.marketValue, 2, "INR")}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-[var(--panel-2)]/70 border border-[var(--border)]">
          <div className="text-[10.5px] text-[var(--text-dim)] font-medium">Unrealized P&amp;L</div>
          <div className={`font-mono font-bold text-[15px] mt-0.5 truncate ${pctClass(unrealized)}`}>
            {unrealized >= 0 ? "+" : ""}
            {fmt(unrealized, 2, "INR")}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-[var(--panel-2)]/70 border border-[var(--border)]">
          <div className="text-[10.5px] text-[var(--text-dim)] font-medium">Realized P&amp;L</div>
          <div className={`font-mono font-bold text-[15px] mt-0.5 truncate ${pctClass(totals.realized)}`}>
            {totals.realized >= 0 ? "+" : ""}
            {fmt(totals.realized, 2, "INR")}
          </div>
        </div>
      </div>

      {/* Collapsible Log Trade Form */}
      {showForm && (
        <form
          className="flex gap-2 p-3 border-b border-[var(--border)] bg-[var(--panel-2)]/40 flex-wrap items-center"
          onSubmit={(e) => {
            e.preventDefault();
            if (form.symbol && form.quantity && form.price) addTx.mutate();
          }}
        >
          <input
            className="w-32 font-mono"
            placeholder="RELIANCE.NS"
            value={form.symbol}
            onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })}
          />
          <select value={form.side} onChange={(e) => setForm({ ...form, side: e.target.value })}>
            <option>BUY</option>
            <option>SELL</option>
          </select>
          <input
            className="w-20 font-mono text-right"
            placeholder="Qty"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
          />
          <input
            className="w-24 font-mono text-right"
            placeholder="Price (₹)"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
          />
          <button className="term-btn-primary !py-1.5" type="submit">
            Save Trade
          </button>
          {addTx.error && <span className="down text-xs">{(addTx.error as Error).message}</span>}
        </form>
      )}

      {/* Holdings / Transactions Table */}
      <div className="flex-1 overflow-auto">
        {!showTx ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Instrument</th>
                <th>Qty</th>
                <th>Avg Cost</th>
                <th>LTP</th>
                <th>Mkt Val</th>
                <th>Unrl P&amp;L</th>
                <th>Rlzd P&amp;L</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => {
                const q = quotes.find((x) => x.symbol === p.symbol);
                const ccy = p.currency ?? q?.currency ?? (isIndianSymbol(p.symbol) ? "INR" : "USD");
                const last = q?.price ?? null;
                const mv = last !== null ? last * p.quantity : null;
                const upnl = last !== null ? (last - p.avgCost) * p.quantity : null;
                return (
                  <tr key={p.symbol}>
                    <td className="font-mono font-semibold text-[var(--text)]">
                      {formatDisplaySymbol(p.symbol)}
                    </td>
                    <td className="text-[var(--text-secondary)]">{fmt(p.quantity, 2)}</td>
                    <td className="text-[var(--text-secondary)]">{fmt(p.avgCost, 2, ccy)}</td>
                    <td className="font-semibold text-[var(--text)]">{fmt(last, 2, ccy)}</td>
                    <td>{fmt(mv, 2, ccy)}</td>
                    <td className={`${pctClass(upnl)} font-semibold`}>
                      {upnl !== null && upnl >= 0 ? "+" : ""}
                      {fmt(upnl, 2, ccy)}
                    </td>
                    <td className={pctClass(p.realizedPnl)}>{fmt(p.realizedPnl, 2, ccy)}</td>
                    <td>
                      <button
                        title="Remove stock position"
                        className="p-1 rounded text-[var(--text-dim)] hover:text-[var(--down)] hover:bg-[var(--down-soft)] transition-colors cursor-pointer"
                        onClick={async () => {
                          await apiDelete(`/api/portfolios/${pid}/positions/${encodeURIComponent(p.symbol)}`);
                          qc.invalidateQueries({ queryKey: ["positions", pid] });
                          qc.invalidateQueries({ queryKey: ["transactions", pid] });
                        }}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Instrument</th>
                <th>Side</th>
                <th>Qty</th>
                <th>Price</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {txs.map((t) => {
                const ccy = t.currency ?? (isIndianSymbol(t.symbol) ? "INR" : "USD");
                return (
                  <tr key={t.id}>
                    <td className="!text-left text-[var(--text-dim)]">
                      {new Date(t.executed_at).toLocaleDateString("en-IN")}
                    </td>
                    <td className="font-mono font-semibold text-[var(--text)]">
                      {formatDisplaySymbol(t.symbol)}
                    </td>
                    <td>
                      <span className={t.side === "BUY" ? "pill-up" : "pill-down"}>{t.side}</span>
                    </td>
                    <td>{fmt(t.quantity, 2)}</td>
                    <td>{fmt(t.price, 2, ccy)}</td>
                    <td>
                      <button
                        className="p-1 rounded text-[var(--text-dim)] hover:text-[var(--down)] hover:bg-[var(--down-soft)] transition-colors cursor-pointer"
                        onClick={async () => {
                          await apiDelete(`/api/portfolios/${pid}/transactions/${t.id}`);
                          qc.invalidateQueries({ queryKey: ["positions", pid] });
                          qc.invalidateQueries({ queryKey: ["transactions", pid] });
                        }}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
