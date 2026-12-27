"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  analyzeKeyLevels,
  formatDisplaySymbol,
  isIndianSymbol,
  runTimeMachine,
  suggestBracket,
} from "@openterminal/shared";
import { apiGet, fmt, type Candle, type Quote } from "../../lib/api";
import { useTerminal } from "../../store/terminal";

type PilotMsg = { role: "user" | "pilot"; text: string };

const PROMPTS = [
  "Brief me on this chart",
  "Key support, resistance & FVG",
  "Build a 2R trade plan",
  "Run 10,000-replay Time Machine odds",
  "Earnings & fundamentals report",
] as const;

export default function TradePilotWidget() {
  const activeSymbol = useTerminal((s) => s.activeSymbol);
  const displaySym = formatDisplaySymbol(activeSymbol);
  const ccy = isIndianSymbol(activeSymbol) ? "INR" : "USD";

  const { data: quote } = useQuery({
    queryKey: ["quote", activeSymbol],
    queryFn: async () => (await apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(activeSymbol)}`))[0],
    staleTime: 10_000,
  });

  const { data: candles = [] } = useQuery({
    queryKey: ["history", activeSymbol, "6M"],
    queryFn: () => apiGet<Candle[]>(`/api/history/${encodeURIComponent(activeSymbol)}?range=6M`),
    staleTime: 60_000,
  });

  const { data: earnings = [] } = useQuery({
    queryKey: ["earnings-history", activeSymbol],
    queryFn: () =>
      apiGet<Array<{ fiscalQuarterEnding: string; eps: number | null; surprisePercent: number | null; revenue?: number | null }>>(
        `/api/earnings-history/${encodeURIComponent(activeSymbol)}`
      ),
    enabled: !isIndianSymbol(activeSymbol),
    staleTime: 3_600_000,
    retry: false,
  });

  const [messages, setMessages] = useState<PilotMsg[]>([
    {
      role: "pilot",
      text: "I'm Trade Pilot. Pick any quick prompt below or ask about the active chart—I compute key levels, Fair Value Gaps, ATR stops, and 10,000-replay odds locally at $0 cost.",
    },
  ]);
  const [input, setInput] = useState("");
  const [useLocalGpu, setUseLocalGpu] = useState(false);
  const [ollamaModel, setOllamaModel] = useState("llama3.1");
  const [thinking, setThinking] = useState(false);

  const buildQuantReply = (question: string): string => {
    if (candles.length < 5) {
      return `Still loading historical candles for ${displaySym}. Try again in a moment.`;
    }
    const levels = analyzeKeyLevels(candles);
    const br = suggestBracket(candles, levels.bias === "BEARISH" ? "SHORT" : "LONG");
    const sim = runTimeMachine({
      bars: candles,
      entry: br.entry,
      target: br.target,
      stop: br.stop,
      side: levels.bias === "BEARISH" ? "SHORT" : "LONG",
      simulations: 10_000,
    });
    const q = question.toLowerCase();

    if (q.includes("earning") || q.includes("fundamental") || q.includes("analyst") || q.includes("report")) {
      const pos52 =
        quote?.price != null && quote?.week52Low != null && quote?.week52High != null && quote.week52High > quote.week52Low
          ? `${(((quote.price - quote.week52Low) / (quote.week52High - quote.week52Low)) * 100).toFixed(0)}% of 52W range`
          : "—";
      const qLines =
        earnings.length > 0
          ? "\n\nRecent SEC / Quarterly Filings:\n" +
            earnings
              .slice(0, 4)
              .map(
                (e) =>
                  `• ${e.fiscalQuarterEnding}: EPS ${e.eps != null ? `$${e.eps.toFixed(2)}` : "—"}${
                    e.surprisePercent != null ? ` (${e.surprisePercent >= 0 ? "+" : ""}${e.surprisePercent.toFixed(1)}% vs est)` : ""
                  }${e.revenue != null ? ` · Rev $${(e.revenue / 1e9).toFixed(2)}B` : ""}`
              )
              .join("\n")
          : "";
      return `${displaySym} Fundamentals & Earnings Report:\n• P/E (TTM): ${quote?.pe != null ? quote.pe.toFixed(2) : "—"} · EPS: ${quote?.eps != null ? fmt(quote.eps, 2, ccy) : "—"}\n• Market Cap: ${quote?.marketCap != null ? fmt(quote.marketCap / (ccy === "INR" ? 1e7 : 1e9), 1) + (ccy === "INR" ? " Cr" : "B") : "—"} · Beta: ${quote?.beta != null ? quote.beta.toFixed(2) : "—"}\n• Dividend Yield: ${quote?.dividendYield != null ? `${(quote.dividendYield * 100).toFixed(2)}%` : "—"}\n• 52-Week Position: ${pos52} (Low ${fmt(quote?.week52Low, 2, ccy)} – High ${fmt(quote?.week52High, 2, ccy)})\n• Recent Trend Bias: ${levels.bias} · Volatility: ${sim.dailyVolatilityPct.toFixed(2)}%${qLines}`;
    }

    if (q.includes("level") || q.includes("fvg") || q.includes("support")) {
      const fvgText =
        levels.fvgZones.length > 0
          ? levels.fvgZones
              .map((z) => `• ${z.type} FVG: ${fmt(z.bottom, 2, ccy)} – ${fmt(z.top, 2, ccy)}`)
              .join("\n")
          : "• No open 3-candle Fair Value Gaps detected in the last 30 bars.";
      return `${displaySym} Key Structure (${levels.bias}):\n• Support (20-bar): ${fmt(levels.support, 2, ccy)}\n• Resistance (20-bar): ${fmt(levels.resistance, 2, ccy)}\n• Opening Range: ${fmt(levels.orbLow, 2, ccy)} – ${fmt(levels.orbHigh, 2, ccy)}\n• ATR(14): ${fmt(levels.atr14, 2, ccy)}\n\nFair Value Gaps:\n${fvgText}`;
    }

    if (q.includes("plan") || q.includes("trade") || q.includes("entry")) {
      const side = levels.bias === "BEARISH" ? "SHORT" : "LONG";
      return `${displaySym} Suggested ${side} Plan (2R ATR Bracket):\n• Entry: ${fmt(br.entry, 2, ccy)}\n• Stop-Loss: ${fmt(br.stop, 2, ccy)} (1.25× ATR)\n• Target: ${fmt(br.target, 2, ccy)} (2.5× ATR)\n• Time Machine Odds (10,000 replays): Target ${sim.targetHitPct.toFixed(1)}% vs Stop ${sim.stopHitPct.toFixed(1)}%\n\nOpen the Trade Lab tab on the right rail to adjust your capital & log as a paper trade.`;
    }

    if (q.includes("replay") || q.includes("odds") || q.includes("time machine")) {
      return `${displaySym} Time Machine (10,000 Monte Carlo Replays):\n• Target First: ${sim.targetHitPct.toFixed(1)}%\n• Stop First: ${sim.stopHitPct.toFixed(1)}%\n• Still Open at Horizon: ${sim.openAtClosePct.toFixed(1)}%\n• Est. Win Rate: ${sim.winRatePct.toFixed(1)}% · R:R ${sim.riskReward.toFixed(2)}R\n• Median 20-bar Price: ${fmt(sim.medianFinalPrice, 2, ccy)} (P10: ${fmt(sim.p10Price, 2, ccy)} · P90: ${fmt(sim.p90Price, 2, ccy)})`;
    }

    const priceStr = quote?.price ? fmt(quote.price, 2, ccy) : fmt(br.entry, 2, ccy);
    const chgStr =
      quote?.changePercent != null
        ? `${quote.changePercent >= 0 ? "+" : ""}${quote.changePercent.toFixed(2)}%`
        : "—";
    return `${displaySym} Quick Brief:\n• Price: ${priceStr} (${chgStr}) · Trend Bias: ${levels.bias}\n• 20-Bar Range: ${fmt(levels.support, 2, ccy)} – ${fmt(levels.resistance, 2, ccy)}\n• Volatility: ${sim.dailyVolatilityPct.toFixed(2)}%/bar · ATR(14): ${fmt(levels.atr14, 2, ccy)}\n• 2R Setup Odds (10k replays): ${sim.targetHitPct.toFixed(1)}% Target / ${sim.stopHitPct.toFixed(1)}% Stop.`;
  };

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setThinking(true);

    const quantSummary = buildQuantReply(trimmed);

    if (useLocalGpu) {
      try {
        const res = await fetch("http://127.0.0.1:11434/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: ollamaModel,
            stream: false,
            prompt: `You are Market Grid Trade Pilot, a concise financial analyst. Never give SEBI-registered investment advice; keep it educational and crisp.\n\nContext for ${displaySym}:\n${quantSummary}\n\nUser question: ${trimmed}`,
          }),
        });
        if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
        const json = await res.json();
        setMessages((prev) => [
          ...prev,
          { role: "pilot", text: String(json.response || quantSummary) },
        ]);
        setThinking(false);
        return;
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            role: "pilot",
            text: `${quantSummary}\n\n(Local Ollama not reachable at 127.0.0.1:11434 — served instant built-in quant brief instead.)`,
          },
        ]);
        setThinking(false);
        return;
      }
    }

    setMessages((prev) => [...prev, { role: "pilot", text: quantSummary }]);
    setThinking(false);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Mode Bar (Built-in $0 Quant vs Optional Local GPU Ollama) */}
      <div className="px-3 py-2 border-b border-[var(--border)] bg-[var(--panel-2)] flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[var(--text)]">
          {displaySym} Co-Pilot
        </span>
        <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={useLocalGpu}
            onChange={(e) => setUseLocalGpu(e.target.checked)}
            className="accent-[#14B8A6]"
          />
          <span>Local GPU (Ollama)</span>
        </label>
      </div>

      {useLocalGpu && (
        <div className="px-3 py-1.5 border-b border-[var(--border)] flex items-center gap-2 text-[11px] bg-[var(--panel)]">
          <span className="text-[var(--text-dim)]">Model:</span>
          <input
            value={ollamaModel}
            onChange={(e) => setOllamaModel(e.target.value)}
            className="flex-1 !py-0.5 !px-2 text-[11px] font-mono"
            placeholder="llama3.1 / qwen2.5"
          />
        </div>
      )}

      {/* Quick Prompt Chips */}
      <div className="p-2.5 border-b border-[var(--border)] flex flex-wrap gap-1.5">
        {PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => ask(p)}
            className="px-2.5 py-1 rounded-full bg-[var(--panel-2)] border border-[var(--border)] hover:border-[var(--amber)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--amber)] transition-colors cursor-pointer"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Chat Stream */}
      <div className="flex-1 overflow-auto p-3 space-y-2.5">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`p-2.5 rounded-xl text-[12px] whitespace-pre-wrap leading-relaxed ${
              m.role === "user"
                ? "bg-[var(--amber-soft)] text-[var(--text)] ml-6 border border-[var(--amber)]/30"
                : "bg-[var(--panel-2)] text-[var(--text)] mr-3 border border-[var(--border)]"
            }`}
          >
            {m.text}
          </div>
        ))}
        {thinking && <div className="text-[11.5px] text-[var(--text-dim)] px-1">Analyzing {displaySym}…</div>}
      </div>

      {/* Prompt Input */}
      <form
        className="p-2.5 border-t border-[var(--border)] flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask about ${displaySym} levels, plan, or odds…`}
          className="flex-1"
        />
        <button type="submit" className="term-btn-primary !px-3">
          Send
        </button>
      </form>
    </div>
  );
}
