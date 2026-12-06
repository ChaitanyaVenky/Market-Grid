"use client";

import { useQuery } from "@tanstack/react-query";
import { isIndianSymbol } from "@openterminal/shared";
import { apiGet, fmt, fmtBig, pctClass, type Quote } from "../../lib/api";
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

  if (error) return <div className="p-2 down">Error: {(error as Error).message}</div>;
  if (!data) return <div className="p-2 dim">Loading {symbol}…</div>;

  const ccy = data.currency ?? (isIndia ? "INR" : "USD");

  const rows: Array<[string, string]> = [
    ["Open", fmt(data.open, 2, ccy)],
    ["High", fmt(data.high, 2, ccy)],
    ["Low", fmt(data.low, 2, ccy)],
    ["Prev Close", fmt(data.previousClose, 2, ccy)],
    ["Bid", fmt(data.bid, 2, ccy)],
    ["Ask", fmt(data.ask, 2, ccy)],
    ["Volume", fmtBig(data.volume)],
    ["Avg Vol 3M", fmtBig(data.avgVolume)],
    ...(shortVol ? ([["Short Vol %", fmt(shortVol.shortVolumePercent, 1) + "%"]] as Array<[string, string]>) : []),
    ["Mkt Cap", fmtBig(data.marketCap, ccy)],
    ["P/E (ttm)", fmt(data.pe)],
    ["EPS (ttm)", fmt(data.eps, 2, ccy)],
    ["Div Yield", data.dividendYield !== null ? fmt(data.dividendYield * 100) + "%" : "—"],
    ["52W High", fmt(data.week52High, 2, ccy)],
    ["52W Low", fmt(data.week52Low, 2, ccy)],
    ["Beta", fmt(data.beta)],
    ["Shares Out", fmtBig(data.sharesOutstanding)],
  ];

  return (
    <div className="p-2">
      <div className="flex items-baseline gap-3 mb-1 flex-wrap">
        <Flash value={data.price} className="text-xl font-bold">
          {fmt(data.price, 2, ccy)}
        </Flash>
        <Flash value={data.changePercent} className={`${pctClass(data.changePercent)} text-sm`}>
          {data.change !== null && data.change >= 0 ? "+" : ""}
          {fmt(data.change)} ({fmt(data.changePercent)}%)
        </Flash>
        <span className="ml-auto">
          <ProvenanceBadge quote={data} />
        </span>
      </div>
      <div className="dim text-[11px] mb-2 truncate">{data.name}</div>
      <div className="grid grid-cols-2 gap-x-4">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between border-b border-[#161616] py-0.5">
            <span className="dim">{label}</span>
            <span>{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
