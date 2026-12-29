import React, { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import {
  TERMINAL_THEME,
  analyzeKeyLevels,
  buildTradePlan,
  currencyPrefix,
  fmt,
  fmtBig,
  fmtISTTime,
  formatDisplaySymbol,
  isIndianSymbol,
  runTimeMachine,
  runTwoLineBacktest,
  suggestBracket,
  type Candle,
  type NewsItem,
  type OptionChainData,
  type Quote,
} from "../../src/shared";
import { FONTS } from "../../src/lib/fonts";
import { apiGet, apiPost } from "../../src/lib/api";
import { useMobileTerminal } from "../../src/store/terminal";
import { CandleChart } from "../../src/components/CandleChart";
import {
  Card,
  ChangePill,
  FlashText,
  ProvenanceBadge,
  SectionHeader,
  SegmentControl,
  TermButton,
} from "../../src/components/TerminalUI";

const C = TERMINAL_THEME.colors;
const RANGES = ["1D", "5D", "1M", "6M", "1Y", "5Y"] as const;

export default function SymbolScreen() {
  const router = useRouter();
  const { ticker } = useLocalSearchParams<{ ticker: string }>();
  const symbol = decodeURIComponent(ticker ?? "RELIANCE.NS").toUpperCase();
  const isIndia = isIndianSymbol(symbol);

  const watchlist = useMobileTerminal((s) => s.watchlist);
  const selectedCrypto = useMobileTerminal((s) => s.selectedCrypto);
  const addToWatchlist = useMobileTerminal((s) => s.addToWatchlist);
  const removeFromWatchlist = useMobileTerminal((s) => s.removeFromWatchlist);
  const priceAlerts = useMobileTerminal((s) => s.priceAlerts);
  const addPriceAlert = useMobileTerminal((s) => s.addPriceAlert);
  const removePriceAlert = useMobileTerminal((s) => s.removePriceAlert);
  const inWatchlist = watchlist.includes(symbol) || selectedCrypto.includes(symbol);
  const qc = useQueryClient();

  const [range, setRange] = useState<(typeof RANGES)[number]>("6M");
  const [sma20, setSma20] = useState(true);
  const [ema50, setEma50] = useState(false);
  const [vwapOn, setVwapOn] = useState(false);
  const [tab, setTab] = useState<"overview" | "tradelab" | "pilot" | "news" | "options">("overview");
  const [direction, setDirection] = useState<"LONG" | "SHORT">("LONG");
  const [alertCond, setAlertCond] = useState<"ABOVE" | "BELOW">("ABOVE");
  const [alertPrice, setAlertPrice] = useState("");

  const quoteQ = useQuery({
    queryKey: ["quote", symbol],
    queryFn: async () => (await apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(symbol)}`))[0],
    refetchInterval: 10_000,
  });

  const histQ = useQuery({
    queryKey: ["history", symbol, range],
    queryFn: () => apiGet<Candle[]>(`/api/history/${encodeURIComponent(symbol)}?range=${range}`),
  });

  const newsQ = useQuery({
    queryKey: ["news", symbol],
    queryFn: () => apiGet<NewsItem[]>(`/api/news?symbol=${encodeURIComponent(symbol)}`),
    enabled: tab === "news",
  });

  const optQ = useQuery({
    queryKey: ["options", symbol],
    queryFn: () => apiGet<OptionChainData>(`/api/options/${encodeURIComponent(symbol)}`),
    enabled: tab === "options",
    retry: false,
  });

  const portfoliosQ = useQuery({
    queryKey: ["portfolios"],
    queryFn: () => apiGet<Array<{ id: number; name: string }>>("/api/portfolios"),
    enabled: tab === "tradelab",
  });

  const congressQ = useQuery({
    queryKey: ["congress"],
    queryFn: () =>
      apiGet<Array<{ docId: string; filingDate: string; representative: string; stateDistrict: string; filingType: string }>>(
        `/api/congress`
      ),
    enabled: tab === "pilot",
    staleTime: 3_600_000,
  });

  const logPaperTrade = useMutation({
    mutationFn: async (payload: { side: "BUY" | "SELL"; quantity: number; price: number }) => {
      const pid = portfoliosQ.data?.[0]?.id ?? 1;
      return apiPost(`/api/portfolios/${pid}/transactions`, {
        symbol,
        side: payload.side,
        quantity: payload.quantity,
        price: payload.price,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["positions"] });
      qc.invalidateQueries({ queryKey: ["transactions"] });
      Alert.alert("Paper Trade Logged", `Saved to your Market Grid Portfolio.`);
    },
    onError: (err) => {
      Alert.alert("Could Not Log Trade", (err as Error).message);
    },
  });

  const symbolAlerts = useMemo(
    () => priceAlerts.filter((a) => a.symbol === symbol),
    [priceAlerts, symbol]
  );

  const q = quoteQ.data;
  const ccy = q?.currency ?? (isIndia ? "INR" : "USD");

  const quantAnalysis = useMemo(() => {
    const candles = histQ.data;
    if (!candles || candles.length < 15) return null;
    const levels = analyzeKeyLevels(candles);
    const bracket = suggestBracket(candles, direction);
    const plan = buildTradePlan({
      side: direction,
      entry: bracket.entry,
      stop: bracket.stop,
      target: bracket.target,
      capital: isIndia ? 100000 : 10000,
      maxRiskPct: 2,
    });
    const sim = runTimeMachine({
      bars: candles,
      entry: bracket.entry,
      stop: bracket.stop,
      target: bracket.target,
      side: direction,
      horizonBars: 20,
      simulations: 10000,
    });
    const twoLine = runTwoLineBacktest({
      bars: candles,
      rrRatio: 3,
      frictionBps: 15,
      maxDailyStops: 2,
    });
    return { levels, bracket, plan, sim, twoLine };
  }, [histQ.data, direction, isIndia]);

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.navBar}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={20} color={C.text} />
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          {formatDisplaySymbol(symbol)}
        </Text>
        <TermButton
          label={inWatchlist ? "Saved" : "Watch"}
          icon={inWatchlist ? "bookmark" : "bookmark-outline"}
          active={inWatchlist}
          onPress={() => (inWatchlist ? removeFromWatchlist(symbol) : addToWatchlist(symbol))}
        />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={styles.priceBlock}>
          <Text style={styles.name} numberOfLines={1}>
            {q?.name ?? symbol}
          </Text>
          <View style={styles.priceRow}>
            <FlashText value={q?.price} style={styles.bigPrice}>
              {fmt(q?.price, 2, ccy)}
            </FlashText>
            <ChangePill value={q?.changePercent} />
          </View>
          {q && (
            <View style={{ marginTop: 10, alignSelf: "flex-start" }}>
              <ProvenanceBadge quote={q} />
            </View>
          )}
        </View>

        <View style={styles.ctrlBarWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 14, gap: 8, alignItems: "center" }}
          >
            {RANGES.map((r) => (
              <TermButton key={r} label={r} active={range === r} onPress={() => setRange(r)} />
            ))}
          </ScrollView>
        </View>

        <View style={styles.indicatorRow}>
          <TermButton label="SMA 20" active={sma20} onPress={() => setSma20((v) => !v)} />
          <TermButton label="EMA 50" active={ema50} onPress={() => setEma50((v) => !v)} />
          <TermButton label="VWAP" active={vwapOn} onPress={() => setVwapOn((v) => !v)} />
        </View>

        {histQ.data && histQ.data.length > 0 ? (
          <CandleChart
            candles={histQ.data}
            showSma20={sma20}
            showEma50={ema50}
            showVwap={vwapOn}
            currencySymbol={currencyPrefix(ccy) || "₹"}
          />
        ) : (
          <View style={styles.chartPlaceholder}>
            <Text style={styles.dim}>
              {histQ.error ? "Chart data temporarily unavailable" : "Loading chart…"}
            </Text>
          </View>
        )}

        <View style={{ padding: 14 }}>
          <View style={{ marginBottom: 14 }}>
            <SegmentControl
              options={[
                { key: "overview", label: "Overview" },
                { key: "tradelab", label: "Trade Lab" },
                { key: "pilot", label: "Pilot" },
                { key: "news", label: "News" },
                { key: "options", label: "F&O" },
              ]}
              value={tab}
              onChange={setTab}
            />
          </View>

          {tab === "tradelab" && (
            <>
              <SectionHeader title="Trade Lab · 10,000-Replay Time Machine" />
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
                <TermButton
                  label="Long (Buy)"
                  active={direction === "LONG"}
                  onPress={() => setDirection("LONG")}
                />
                <TermButton
                  label="Short (Sell)"
                  active={direction === "SHORT"}
                  onPress={() => setDirection("SHORT")}
                />
              </View>
              {quantAnalysis ? (
                <View style={{ gap: 12 }}>
                  {/* Entry Signal Watcher & Flat-By Exit Time */}
                  <Card>
                    <View style={styles.simHeader}>
                      <Text style={styles.simTitle}>Entry Rule Watcher (ORB)</Text>
                      <Text
                        style={[
                          styles.simBadge,
                          {
                            color:
                              (direction === "LONG"
                                ? (histQ.data?.[histQ.data.length - 1]?.close ?? 0) >= quantAnalysis.levels.orbHigh
                                : (histQ.data?.[histQ.data.length - 1]?.close ?? 0) <= quantAnalysis.levels.orbLow)
                                ? C.up
                                : C.amber,
                          },
                        ]}
                      >
                        {(direction === "LONG"
                          ? (histQ.data?.[histQ.data.length - 1]?.close ?? 0) >= quantAnalysis.levels.orbHigh
                          : (histQ.data?.[histQ.data.length - 1]?.close ?? 0) <= quantAnalysis.levels.orbLow)
                          ? "TRIGGERED"
                          : "WAITING"}
                      </Text>
                    </View>
                    <View style={styles.oddsLegend}>
                      <Text style={styles.dim}>
                        {direction === "LONG"
                          ? `Rule: Close ≥ ${fmt(quantAnalysis.levels.orbHigh, 2, ccy)}`
                          : `Rule: Close ≤ ${fmt(quantAnalysis.levels.orbLow, 2, ccy)}`}
                      </Text>
                      <Text style={styles.dim}>
                        Flat by {isIndia ? "15:15 IST" : "15:45 ET"}
                      </Text>
                    </View>
                  </Card>

                  <Card>
                    <View style={styles.simHeader}>
                      <Text style={styles.simTitle}>10,000-Path Outcome Odds (20 Bars)</Text>
                      <Text
                        style={[
                          styles.simBadge,
                          {
                            color:
                              quantAnalysis.levels.bias === "BULLISH"
                                ? C.up
                                : quantAnalysis.levels.bias === "BEARISH"
                                ? C.down
                                : C.amber,
                          },
                        ]}
                      >
                        {quantAnalysis.levels.bias}
                      </Text>
                    </View>
                    <View style={styles.oddsBar}>
                      <View
                        style={{
                          flex: Math.max(quantAnalysis.sim.targetHitPct, 1),
                          backgroundColor: C.up,
                        }}
                      />
                      <View
                        style={{
                          flex: Math.max(quantAnalysis.sim.openAtClosePct, 1),
                          backgroundColor: C.border,
                        }}
                      />
                      <View
                        style={{
                          flex: Math.max(quantAnalysis.sim.stopHitPct, 1),
                          backgroundColor: C.down,
                        }}
                      />
                    </View>
                    <View style={styles.oddsLegend}>
                      <Text style={[styles.statVal, { color: C.up }]}>
                        Target {quantAnalysis.sim.targetHitPct.toFixed(1)}%
                      </Text>
                      <Text style={styles.dim}>
                        Open {quantAnalysis.sim.openAtClosePct.toFixed(1)}%
                      </Text>
                      <Text style={[styles.statVal, { color: C.down }]}>
                        Stop {quantAnalysis.sim.stopHitPct.toFixed(1)}%
                      </Text>
                    </View>
                  </Card>

                  {/* Two-Line PDH/PDL Strategy Backtest with Friction */}
                  <Card>
                    <View style={styles.simHeader}>
                      <Text style={styles.simTitle}>2-Line PDH/PDL Backtest (1:3 · 15bps)</Text>
                      <Text style={[styles.simBadge, { color: C.amber }]}>
                        {quantAnalysis.twoLine.totalTrades} trades
                      </Text>
                    </View>
                    <View style={styles.oddsLegend}>
                      <Text style={styles.dim}>
                        Gross: {quantAnalysis.twoLine.grossWinRatePct.toFixed(1)}% ({quantAnalysis.twoLine.grossTotalR >= 0 ? "+" : ""}{quantAnalysis.twoLine.grossTotalR.toFixed(1)}R)
                      </Text>
                      <Text style={[styles.statVal, { color: quantAnalysis.twoLine.netTotalR >= 0 ? C.up : C.down }]}>
                        Net: {quantAnalysis.twoLine.netTotalR >= 0 ? "+" : ""}{quantAnalysis.twoLine.netTotalR.toFixed(1)}R
                      </Text>
                    </View>
                  </Card>

                  <Card padded={false}>
                    {(
                      [
                        ["Suggested Entry", fmt(quantAnalysis.bracket.entry, 2, ccy)],
                        ["ATR Target", fmt(quantAnalysis.bracket.target, 2, ccy)],
                        ["ATR Stop-Loss", fmt(quantAnalysis.bracket.stop, 2, ccy)],
                        ["Risk : Reward", `1 : ${quantAnalysis.plan.riskReward.toFixed(2)}`],
                        ["Safe Position Qty", `${quantAnalysis.plan.recommendedShares} shares`],
                        ["Max Risk (2%)", fmt(quantAnalysis.plan.maxLossAmount, 0, ccy)],
                        ["Support S1", fmt(quantAnalysis.levels.support, 2, ccy)],
                        ["Resistance R1", fmt(quantAnalysis.levels.resistance, 2, ccy)],
                        ["Median Forecast", fmt(quantAnalysis.sim.medianFinalPrice, 2, ccy)],
                      ] as const
                    ).map(([label, val], i, arr) => (
                      <View
                        key={label}
                        style={[styles.statRow, i < arr.length - 1 && styles.rowBorder]}
                      >
                        <Text style={styles.statLabel}>{label}</Text>
                        <Text style={styles.statVal}>{val}</Text>
                      </View>
                    ))}
                  </Card>

                  {/* PASS / BLOCK Risk Guardrail Checklist */}
                  <Card padded={false}>
                    <View style={[styles.statRow, styles.rowBorder, { alignItems: "center" }]}>
                      <Text style={styles.simTitle}>Risk Guardrail Check</Text>
                      <Text
                        style={[
                          styles.simBadge,
                          { color: quantAnalysis.plan.approved ? C.up : C.down },
                        ]}
                      >
                        {quantAnalysis.plan.approved ? "PASS · APPROVED" : "BLOCKED"}
                      </Text>
                    </View>
                    {quantAnalysis.plan.checks.map((ck, i, arr) => (
                      <View
                        key={ck.label}
                        style={[styles.statRow, i < arr.length - 1 && styles.rowBorder, { alignItems: "center" }]}
                      >
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Text style={styles.statLabel}>{ck.label}</Text>
                          <Text style={styles.dim}>{ck.detail}</Text>
                        </View>
                        <Text style={[styles.simBadge, { color: ck.passed ? C.up : C.down }]}>
                          {ck.passed ? "PASS" : "BLOCK"}
                        </Text>
                      </View>
                    ))}
                  </Card>

                  {/* 1-Click Paper Trade with Confirmation */}
                  <Pressable
                    style={[
                      styles.paperBtn,
                      {
                        backgroundColor: quantAnalysis.plan.approved ? C.amber : C.panelElevated,
                        opacity: logPaperTrade.isPending ? 0.6 : 1,
                      },
                    ]}
                    disabled={logPaperTrade.isPending || quantAnalysis.plan.recommendedShares < 1}
                    onPress={() => {
                      const side = direction === "LONG" ? "BUY" : "SELL";
                      const qty = quantAnalysis.plan.recommendedShares;
                      const px = quantAnalysis.bracket.entry;
                      Alert.alert(
                        `Confirm Paper ${side}`,
                        `Log paper ${side} of ${qty} shares of ${formatDisplaySymbol(symbol)} at ${fmt(px, 2, ccy)}?\n\nStop: ${fmt(quantAnalysis.bracket.stop, 2, ccy)} · Target: ${fmt(quantAnalysis.bracket.target, 2, ccy)}`,
                        [
                          { text: "Cancel", style: "cancel" },
                          {
                            text: `Log Paper ${side}`,
                            onPress: () => logPaperTrade.mutate({ side, quantity: qty, price: px }),
                          },
                        ]
                      );
                    }}
                  >
                    <Text style={styles.paperBtnText}>
                      {logPaperTrade.isPending
                        ? "Logging Paper Trade…"
                        : `Log Paper ${direction === "LONG" ? "BUY" : "SELL"} (${quantAnalysis.plan.recommendedShares} sh)`}
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[styles.paperBtn, { backgroundColor: C.panel, borderWidth: 1, borderColor: C.border }]}
                    onPress={() => {
                      addPriceAlert({
                        symbol,
                        condition: direction === "LONG" ? "ABOVE" : "BELOW",
                        targetPrice: quantAnalysis.bracket.target,
                        note: "Take-Profit Target",
                      });
                      addPriceAlert({
                        symbol,
                        condition: direction === "LONG" ? "BELOW" : "ABOVE",
                        targetPrice: quantAnalysis.bracket.stop,
                        note: "Stop-Loss",
                      });
                      Alert.alert(
                        "Stop & Target Alerts Armed",
                        `Target ${fmt(quantAnalysis.bracket.target, 2, ccy)} and Stop ${fmt(quantAnalysis.bracket.stop, 2, ccy)} added.`
                      );
                    }}
                  >
                    <Text style={[styles.paperBtnText, { color: C.amber }]}>
                      Arm Stop & Target Price Alerts
                    </Text>
                  </Pressable>

                  {/* Price Alerts for this ticker */}
                  <SectionHeader title="Price Alerts" />
                  <Card>
                    <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
                      <TermButton
                        label="Above"
                        active={alertCond === "ABOVE"}
                        onPress={() => setAlertCond("ABOVE")}
                      />
                      <TermButton
                        label="Below"
                        active={alertCond === "BELOW"}
                        onPress={() => setAlertCond("BELOW")}
                      />
                      <TextInput
                        style={styles.alertInput}
                        value={alertPrice}
                        onChangeText={setAlertPrice}
                        placeholder={q?.price ? q.price.toFixed(2) : "Target"}
                        placeholderTextColor={C.textDim}
                        keyboardType="numeric"
                      />
                      <TermButton
                        label="Add"
                        active
                        onPress={() => {
                          const p = Number(alertPrice || q?.price || 0);
                          if (!Number.isFinite(p) || p <= 0) return;
                          addPriceAlert({ symbol, condition: alertCond, targetPrice: p });
                          setAlertPrice("");
                        }}
                      />
                    </View>
                    {symbolAlerts.length === 0 ? (
                      <Text style={styles.dim}>No active price alerts for {formatDisplaySymbol(symbol)}.</Text>
                    ) : (
                      symbolAlerts.map((a) => {
                        const live = q?.price ?? 0;
                        const hit =
                          live > 0 &&
                          ((a.condition === "ABOVE" && live >= a.targetPrice) ||
                            (a.condition === "BELOW" && live <= a.targetPrice));
                        return (
                          <View key={a.id} style={[styles.statRow, styles.rowBorder, { paddingHorizontal: 0, alignItems: "center" }]}>
                            <Text style={styles.statVal}>
                              {a.condition} {fmt(a.targetPrice, 2, ccy)}
                            </Text>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                              <Text style={[styles.simBadge, { color: hit ? C.up : C.textDim }]}>
                                {hit ? "TRIGGERED" : "WATCHING"}
                              </Text>
                              <Pressable onPress={() => removePriceAlert(a.id)} hitSlop={8}>
                                <Ionicons name="trash-outline" size={16} color={C.down} />
                              </Pressable>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </Card>
                </View>
              ) : (
                <Card>
                  <Text style={styles.dim}>
                    Need at least 15 candles to run 10,000-replay simulation. Try switching range to 6M or 1Y.
                  </Text>
                </Card>
              )}
            </>
          )}

          {tab === "pilot" && (
            <View style={{ gap: 12 }}>
              <SectionHeader title="Trade Pilot & Earnings Analyst" />
              <Card>
                <Text style={styles.simTitle}>Plain-English Chart Brief</Text>
                <Text style={[styles.newsTitle, { marginTop: 6, color: C.textSecondary }]}>
                  {quantAnalysis
                    ? `${formatDisplaySymbol(symbol)} shows a ${quantAnalysis.levels.bias} trend bias with 20-bar support at ${fmt(quantAnalysis.levels.support, 2, ccy)} and resistance at ${fmt(quantAnalysis.levels.resistance, 2, ccy)}. ATR(14) is ${fmt(quantAnalysis.levels.atr14, 2, ccy)}. Across 10,000 simulated sessions, a 2R ${direction} setup hits Target first ${quantAnalysis.sim.targetHitPct.toFixed(1)}% of the time vs Stop ${quantAnalysis.sim.stopHitPct.toFixed(1)}%.`
                    : "Loading candle history to build your plain-English chart brief…"}
                </Text>
              </Card>

              {q && (
                <Card>
                  <Text style={styles.simTitle}>Earnings & Fundamentals Summary</Text>
                  <Text style={[styles.newsTitle, { marginTop: 6, color: C.textSecondary }]}>
                    {`P/E (TTM): ${fmt(q.pe)} · EPS: ${fmt(q.eps, 2, ccy)} · Market Cap: ${fmtBig(q.marketCap, ccy)} · Beta: ${fmt(q.beta)} · 52W Range: ${fmt(q.week52Low, 2, ccy)} – ${fmt(q.week52High, 2, ccy)}.`}
                  </Text>
                </Card>
              )}

              {quantAnalysis && quantAnalysis.levels.fvgZones.length > 0 && (
                <Card>
                  <Text style={styles.simTitle}>Detected Fair Value Gaps (FVG)</Text>
                  {quantAnalysis.levels.fvgZones.map((z, idx) => (
                    <View key={idx} style={[styles.statRow, { paddingHorizontal: 0, paddingVertical: 6 }]}>
                      <Text style={[styles.simBadge, { color: z.type === "BULL" ? C.up : C.down }]}>
                        {z.type} FVG
                      </Text>
                      <Text style={styles.statVal}>
                        {fmt(z.bottom, 2, ccy)} – {fmt(z.top, 2, ccy)}
                      </Text>
                    </View>
                  ))}
                </Card>
              )}

              <Card>
                <Text style={styles.simTitle}>US Congress Official PTR Filings</Text>
                {congressQ.isLoading ? (
                  <Text style={[styles.dim, { marginTop: 6 }]}>Checking official US House Clerk disclosures…</Text>
                ) : (congressQ.data ?? []).length > 0 ? (
                  (congressQ.data ?? []).slice(0, 8).map((c) => (
                    <View key={c.docId} style={[styles.statRow, styles.rowBorder, { paddingHorizontal: 0 }]}>
                      <Text style={styles.statLabel} numberOfLines={1}>
                        {c.representative} {c.stateDistrict ? `(${c.stateDistrict})` : ""}
                      </Text>
                      <Text style={styles.statVal}>{c.filingDate}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={[styles.dim, { marginTop: 6 }]}>
                    Official US House Clerk disclosures are temporarily unavailable.
                  </Text>
                )}
              </Card>
            </View>
          )}

          {tab === "overview" && q && (
            <>
              <SectionHeader title="Fundamentals & Session Stats" />
              <Card padded={false}>
                {(
                  [
                    ["Open", fmt(q.open, 2, ccy)],
                    ["Day High", fmt(q.high, 2, ccy)],
                    ["Day Low", fmt(q.low, 2, ccy)],
                    ["Prev Close", fmt(q.previousClose, 2, ccy)],
                    ["Volume", fmtBig(q.volume)],
                    ["Market Cap", fmtBig(q.marketCap, ccy)],
                    ["P/E (TTM)", fmt(q.pe)],
                    ["EPS (TTM)", fmt(q.eps, 2, ccy)],
                    ["Dividend Yield", q.dividendYield !== null ? `${fmt(q.dividendYield * 100)}%` : "—"],
                    ["52W High", fmt(q.week52High, 2, ccy)],
                    ["52W Low", fmt(q.week52Low, 2, ccy)],
                    ["Beta", fmt(q.beta)],
                  ] as const
                ).map(([label, val], i, arr) => (
                  <View
                    key={label}
                    style={[styles.statRow, i < arr.length - 1 && styles.rowBorder]}
                  >
                    <Text style={styles.statLabel}>{label}</Text>
                    <Text style={styles.statVal}>{val}</Text>
                  </View>
                ))}
              </Card>
            </>
          )}

          {tab === "news" && (
            <>
              <SectionHeader title={`${formatDisplaySymbol(symbol)} Headlines`} />
              <Card padded={false}>
                {newsQ.isLoading && <Text style={[styles.dim, { padding: 14 }]}>Loading headlines…</Text>}
                {(newsQ.data ?? []).map((n, i, arr) => (
                  <View
                    key={i}
                    style={[styles.newsItem, i < arr.length - 1 && styles.rowBorder]}
                  >
                    <Text style={styles.publisher}>
                      {n.publisher} {n.publishedAt ? `· ${fmtISTTime(n.publishedAt)}` : ""}
                    </Text>
                    <Text style={styles.newsTitle}>{n.title}</Text>
                  </View>
                ))}
              </Card>
            </>
          )}

          {tab === "options" && (
            <>
              <SectionHeader title="F&O / Option Chain" />
              <Card>
                {optQ.error ? (
                  <Text style={styles.dim}>{(optQ.error as Error).message}</Text>
                ) : optQ.isLoading ? (
                  <Text style={styles.dim}>Loading option chain…</Text>
                ) : optQ.data ? (
                  <>
                    <Text style={[styles.dim, { marginBottom: 8 }]}>
                      Expiry: {optQ.data.selectedDate ?? "—"} · PCR:{" "}
                      {optQ.data.pcr !== null && optQ.data.pcr !== undefined ? optQ.data.pcr : "—"}
                    </Text>
                    {optQ.data.calls.slice(0, 12).map((c, i) => (
                      <View key={i} style={[styles.statRow, styles.rowBorder]}>
                        <Text style={styles.statVal}>CE {fmt(c.strike, 0, ccy)}</Text>
                        <Text style={styles.dim}>LTP {fmt(c.lastPrice, 2, ccy)}</Text>
                        <Text style={styles.dim}>OI {fmtBig(c.openInterest)}</Text>
                      </View>
                    ))}
                  </>
                ) : null}
              </Card>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: C.border,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  navTitle: {
    flex: 1,
    fontFamily: FONTS.bold,
    color: C.text,
    fontSize: 17,
  },
  priceBlock: {
    padding: 16,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  name: { fontFamily: FONTS.medium, color: C.textSecondary, fontSize: 13, marginBottom: 4 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  bigPrice: { fontFamily: FONTS.monoBold, fontSize: 28, color: C.text },
  ctrlBarWrap: {
    paddingVertical: 10,
    backgroundColor: C.panel,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  indicatorRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: C.panel,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  chartPlaceholder: {
    height: 220,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.panel,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  statRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowBorder: { borderBottomWidth: 1, borderColor: C.rowDivider },
  statLabel: { fontFamily: FONTS.regular, color: C.textSecondary, fontSize: 12 },
  statVal: { fontFamily: FONTS.monoBold, color: C.text, fontSize: 12 },
  newsItem: { paddingHorizontal: 14, paddingVertical: 12 },
  publisher: { fontFamily: FONTS.semibold, color: C.amber, fontSize: 10, marginBottom: 4 },
  newsTitle: { fontFamily: FONTS.medium, color: C.text, fontSize: 13, lineHeight: 19 },
  dim: { fontFamily: FONTS.regular, color: C.textDim, fontSize: 12 },
  simHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  simTitle: { fontFamily: FONTS.semibold, color: C.text, fontSize: 12 },
  simBadge: { fontFamily: FONTS.monoBold, fontSize: 11 },
  oddsBar: { flexDirection: "row", height: 10, borderRadius: 6, overflow: "hidden", marginBottom: 8 },
  oddsLegend: { flexDirection: "row", justifyContent: "space-between" },
  paperBtn: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  paperBtnText: { fontFamily: FONTS.bold, color: "#FFFFFF", fontSize: 13 },
  alertInput: {
    flex: 1,
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    color: C.text,
    fontFamily: FONTS.mono,
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
