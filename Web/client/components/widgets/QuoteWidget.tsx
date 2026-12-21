"use client";

import { useQuery } from "@tanstack/react-query";
import { isIndianSymbol } from "@openterminal/shared";
import { apiGet, fmt, fmtBig, type Quote } from "../../lib/api";
import { useWidgetSymbol, type WidgetInstance } from "../../store/terminal";
import Flash from "../Flash";
import ProvenanceBadge from "../ProvenanceBadge";

type ShortVolume = {
  date: string;
  shortVolume: number;
  shortExemptVolume: number;
  totalVolume: number;
  shortVolumePercent: number;
};

function RangeBar({
  label,
  low,
  high,
  current,
  ccy,
  gradient,
}: {
  label: string;
  low: number | null | undefined;
  high: number | null | undefined;
  current: number | null | undefined;
  ccy: string;
  gradient: string;
}) {
  if (low == null || high == null || current == null || high <= low) return null;
  const pct = Math.min(100, Math.max(0, ((current - low) / (high - low)) * 100));
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-[var(--text-dim)] font-medium">{label}</span>
        <span className="font-mono text-[var(--text-secondary)]">
          {fmt(low, 2, ccy)} — {fmt(high, 2, ccy)}
        </span>
      </div>
      <div className="relative h-1.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden">
        <div
          className={`absolute inset-y-0 left-0 rounded-full ${gradient}`}
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>
    </div>
  );
}

export default function QuoteWidget({ widget }: { widget: WidgetInstance }) {
  const symbol = useWidgetSymbol(widget);
  const isIndia = isIndianSymbol(symbol);

  const { data, error } = useQuery({
    queryKey: ["quote", symbol],
    queryFn: async () => (await apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(symbol)}`))[0],
    refetchInterval: 2_000,
  });

  const { data: shortVol } = useQuery({
    queryKey: ["short-volume", symbol],
    queryFn: () => apiGet<ShortVolume | null>(`/api/short-volume/${encodeURIComponent(symbol)}`),
    enabled: !isIndia,
    staleTime: 3_600_000,
  });

  if (error) return <div className="p-3.5 down text-xs">Error: {(error as Error).message}</div>;
  if (!data) {
    return (
      <div className="p-4 space-y-3 animate-pulse">
        <div className="h-7 w-36 bg-[var(--panel-2)] rounded-lg" />
        <div className="h-3 w-48 bg-[var(--panel-2)] rounded" />
        <div className="grid grid-cols-2 gap-2 pt-2">
          <div className="h-5 bg-[var(--panel-2)] rounded" />
          <div className="h-5 bg-[var(--panel-2)] rounded" />
        </div>
      </div>
    );
  }

  const ccy = data.currency ?? (isIndia ? "INR" : "USD");
  const isUp = (data.changePercent ?? 0) >= 0;

  const rows: Array<[string, string]> = [
    ["Open", fmt(data.open, 2, ccy)],
    ["Prev Close", fmt(data.previousClose, 2, ccy)],
    ["Bid", fmt(data.bid, 2, ccy)],
    ["Ask", fmt(data.ask, 2, ccy)],
    ["Volume", fmtBig(data.volume)],
    ["Avg Vol 3M", fmtBig(data.avgVolume)],
    ...(shortVol ? ([["Short Vol %", fmt(shortVol.shortVolumePercent, 1) + "%"]] as Array<[string, string]>) : []),
    ["Market Cap", fmtBig(data.marketCap, ccy)],
    ["P/E (TTM)", fmt(data.pe)],
    ["EPS (TTM)", fmt(data.eps, 2, ccy)],
    ["Div Yield", data.dividendYield !== null ? fmt(data.dividendYield * 100) + "%" : "—"],
    ["Beta", fmt(data.beta)],
    ["Shares Out", fmtBig(data.sharesOutstanding)],
  ];

  return (
    <div className="p-3.5 space-y-3.5">
      {/* Hero Price Row */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <Flash value={data.price} className="text-2xl font-bold font-mono tracking-tight text-[var(--text)]">
              {fmt(data.price, 2, ccy)}
            </Flash>
            <Flash value={data.changePercent} className={isUp ? "pill-up" : "pill-down"}>
              {data.change !== null && data.change >= 0 ? "+" : ""}
              {fmt(data.change)} ({isUp ? "+" : ""}
              {fmt(data.changePercent)}%)
            </Flash>
          </div>
          <div className="text-[12px] text-[var(--text-secondary)] mt-0.5 truncate max-w-xs">
            {data.name}
          </div>
        </div>
        <ProvenanceBadge quote={data} />
      </div>

      {/* Visual Range Bars */}
      <div className="space-y-2.5 p-2.5 rounded-xl bg-[var(--panel-2)]/55 border border-[var(--border)]">
        <RangeBar
          label="Day Range"
          low={data.low}
          high={data.high}
          current={data.price}
          ccy={ccy}
          gradient="bg-gradient-to-r from-[#FF5266] via-[#F5B041] to-[#10E3A0]"
        />
        <RangeBar
          label="52-Week Range"
          low={data.week52Low}
          high={data.week52High}
          current={data.price}
          ccy={ccy}
          gradient="bg-gradient-to-r from-[#38BDF8] via-[#F5B041] to-[#10E3A0]"
        />
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 gap-x-5 gap-y-1">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between items-center border-b border-[var(--row-divider)] py-1.5 text-[12px]"
          >
            <span className="text-[var(--text-dim)]">{label}</span>
            <span className="font-mono font-medium text-[var(--text)]">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
