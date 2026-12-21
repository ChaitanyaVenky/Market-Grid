"use client";

import type { Quote } from "../lib/api";

export default function ProvenanceBadge({ quote }: { quote: Quote }) {
  const feedLabel =
    quote.feedType === "live"
      ? "Live"
      : quote.feedType === "eod"
      ? "Official Close"
      : quote.feedType === "delayed"
      ? "15m Delay"
      : "Indicative";

  const dotColor =
    quote.feedType === "live"
      ? "bg-[var(--up)]"
      : quote.feedType === "delayed"
      ? "bg-[var(--amber)]"
      : "bg-[var(--text-dim)]";

  const textColor =
    quote.feedType === "live"
      ? "text-[var(--up)]"
      : quote.feedType === "delayed"
      ? "text-[var(--amber)]"
      : "text-[var(--text-secondary)]";

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono border border-[var(--border)] bg-[var(--panel-2)]"
      title={`Source: ${quote.source} · Exchange: ${quote.exchange ?? "—"} · Time: ${
        quote.exchangeTime ?? "—"
      }. Indicative market data for informational use only.`}
    >
      <span className="relative flex h-1.5 w-1.5">
        {quote.feedType === "live" && (
          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${dotColor} opacity-75`} />
        )}
        <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${dotColor}`} />
      </span>
      <span className="text-[var(--text-secondary)] font-semibold">{quote.exchange ?? "MKT"}</span>
      <span className="text-[var(--border-bright)]">·</span>
      <span className={`${textColor} font-semibold`}>{feedLabel}</span>
      {quote.exchangeTime && (
        <>
          <span className="text-[var(--border-bright)]">·</span>
          <span className="text-[var(--text-dim)]">{quote.exchangeTime}</span>
        </>
      )}
    </span>
  );
}
