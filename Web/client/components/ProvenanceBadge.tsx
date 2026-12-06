"use client";

import type { Quote } from "../lib/api";

export default function ProvenanceBadge({ quote }: { quote: Quote }) {
  const feedLabel =
    quote.feedType === "live"
      ? "LIVE"
      : quote.feedType === "eod"
      ? "EOD"
      : quote.feedType === "delayed"
      ? "15M DELAY"
      : "INDICATIVE";

  const dotClass =
    quote.feedType === "live"
      ? "up"
      : quote.feedType === "delayed"
      ? "amber"
      : "dim";

  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] border border-[var(--border)] bg-[var(--panel-2)] uppercase tracking-wider"
      title={`Source: ${quote.source} · Exchange: ${quote.exchange ?? "—"} · Time: ${
        quote.exchangeTime ?? "—"
      }. Indicative market data for informational use only.`}
    >
      <span className={dotClass}>●</span>
      <span>{quote.exchange ?? "MKT"}</span>
      <span className="dim">·</span>
      <span className={dotClass}>{feedLabel}</span>
      {quote.exchangeTime && (
        <>
          <span className="dim">·</span>
          <span className="dim">{quote.exchangeTime}</span>
        </>
      )}
    </span>
  );
}
