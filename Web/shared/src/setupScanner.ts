/**
 * Market Grid Quant Engine — Setup Radar / Pattern Scanner (`trader-scanner`).
 * Scores stocks for Opening-Range / Range Breakouts, Oversold Bounces, and Momentum Surges.
 */

export type SetupTag = "BREAKOUT" | "OVERSOLD" | "MOMENTUM" | "PULLBACK";

export type ScannedSetup = {
  symbol: string;
  name: string;
  sector?: string | null;
  price: number;
  changePercent: number;
  volume?: number | null;
  rvol?: number | null;
  tag: SetupTag;
  bias: "BULLISH" | "BEARISH";
  score: number; // 0..100
  summary: string;
};

export type ScannerQuoteInput = {
  symbol: string;
  name?: string | null;
  sector?: string | null;
  price: number | null;
  changePercent: number | null;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  volume?: number | null;
  avgVolume?: number | null;
  week52High?: number | null;
  week52Low?: number | null;
};

export function scanTradeSetups(quotes: ScannerQuoteInput[]): ScannedSetup[] {
  const setups: ScannedSetup[] = [];

  for (const q of quotes) {
    if (q.price == null || q.changePercent == null || !isFinite(q.price)) continue;
    const chg = q.changePercent;
    const rvol =
      q.volume && q.avgVolume && q.avgVolume > 0 ? q.volume / q.avgVolume : null;
    const nearDayHigh =
      q.high && q.low && q.high > q.low ? (q.price - q.low) / (q.high - q.low) : 0.5;
    const near52High =
      q.week52High && q.week52High > 0 ? q.price / q.week52High : null;

    let tag: SetupTag | null = null;
    let bias: "BULLISH" | "BEARISH" = chg >= 0 ? "BULLISH" : "BEARISH";
    let score = 50;
    let summary = "";

    if (chg >= 1.5 && nearDayHigh >= 0.72) {
      tag = "BREAKOUT";
      bias = "BULLISH";
      score = Math.min(98, Math.round(68 + chg * 4 + (rvol ? Math.min(15, rvol * 6) : 5)));
      summary = `Strong breakout near session high${rvol ? ` (${rvol.toFixed(1)}× avg vol)` : ""}`;
    } else if (chg <= -2.0 && nearDayHigh <= 0.35) {
      tag = "OVERSOLD";
      bias = "BEARISH";
      score = Math.min(95, Math.round(62 + Math.abs(chg) * 4));
      summary = `Sharp dip (${chg.toFixed(2)}%) — watch for oversold reversal or breakdown`;
    } else if (chg >= 0.8 && (near52High === null || near52High >= 0.9)) {
      tag = "MOMENTUM";
      bias = "BULLISH";
      score = Math.min(92, Math.round(60 + chg * 5));
      summary = `Steady upward trend near upper range (+${chg.toFixed(2)}%)`;
    } else if (chg <= -0.8 && chg > -2.0) {
      tag = "PULLBACK";
      bias = "BULLISH";
      score = Math.min(84, Math.round(56 + Math.abs(chg) * 6));
      summary = `Controlled pullback (${chg.toFixed(2)}%) — watch support levels`;
    }

    if (tag) {
      setups.push({
        symbol: q.symbol,
        name: q.name ?? q.symbol,
        sector: q.sector,
        price: q.price,
        changePercent: chg,
        volume: q.volume,
        rvol,
        tag,
        bias,
        score,
        summary,
      });
    }
  }

  return setups.sort((a, b) => b.score - a.score);
}
