import React, { useEffect, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import {
  POPULAR_CRYPTO_COINS,
  TERMINAL_THEME,
  fmt,
  fmtBig,
  fmtISTTime,
  formatDisplaySymbol,
  getNSEMarketState,
  symbolsParam,
  type MacroData,
  type Quote,
  type RecapData,
} from "../../src/shared";
import { FONTS } from "../../src/lib/fonts";
import { apiGet } from "../../src/lib/api";
import { useMobileTerminal } from "../../src/store/terminal";
import {
  Card,
  ChangePill,
  FlashText,
  IndexHeroCard,
  SectionHeader,
  SegmentControl,
  TermButton,
  TickerAvatar,
} from "../../src/components/TerminalUI";

const C = TERMINAL_THEME.colors;
type DeskTab = "in" | "us" | "eu" | "crypto";

export default function MarketsScreen() {
  const router = useRouter();
  const enabledMarkets = useMobileTerminal((s) => s.enabledMarkets);
  const selectedCrypto = useMobileTerminal((s) => s.selectedCrypto);
  const toggleCryptoCoin = useMobileTerminal((s) => s.toggleCryptoCoin);
  const addCryptoCoin = useMobileTerminal((s) => s.addCryptoCoin);

  const availableTabs: DeskTab[] = [
    ...(enabledMarkets.in ? (["in"] as const) : []),
    ...(enabledMarkets.us ? (["us"] as const) : []),
    ...(enabledMarkets.eu ? (["eu"] as const) : []),
    ...(enabledMarkets.crypto ? (["crypto"] as const) : []),
  ];
  const tabs: DeskTab[] = availableTabs.length > 0 ? availableTabs : ["in"];

  const [activeTab, setActiveTab] = useState<DeskTab>(tabs[0]);
  const [moversTab, setMoversTab] = useState<"gainers" | "losers">("gainers");
  const [editingCoins, setEditingCoins] = useState(false);
  const [coinDraft, setCoinDraft] = useState("");
  const [manualRefreshing, setManualRefreshing] = useState(false);

  useEffect(() => {
    if (!tabs.includes(activeTab)) setActiveTab(tabs[0]);
  }, [tabs.join(","), activeTab]);

  const nse = getNSEMarketState();
  const isEquityTab = activeTab !== "crypto";

  // Silent background polling (no spinner shown during background updates)
  const macroQ = useQuery({
    queryKey: ["macro", activeTab],
    queryFn: () => apiGet<MacroData>(`/api/macro?region=${activeTab}`),
    enabled: isEquityTab,
    refetchInterval: 15_000,
  });

  const recapMarket: "in" | "us" = activeTab === "us" ? "us" : "in";
  const recapQ = useQuery({
    queryKey: ["recap", recapMarket],
    queryFn: () => apiGet<RecapData>(`/api/recap?market=${recapMarket}`),
    enabled: activeTab === "in" || activeTab === "us",
    refetchInterval: 30_000,
  });

  const cryptoQuotesQ = useQuery({
    queryKey: ["crypto-selected", selectedCrypto.join(",")],
    queryFn: () => apiGet<Quote[]>(`/api/quotes?symbols=${symbolsParam(selectedCrypto)}`),
    enabled: enabledMarkets.crypto && selectedCrypto.length > 0,
    refetchInterval: 12_000,
  });

  const onManualRefresh = async () => {
    setManualRefreshing(true);
    try {
      await Promise.allSettled([
        isEquityTab ? macroQ.refetch() : Promise.resolve(),
        activeTab === "in" || activeTab === "us" ? recapQ.refetch() : Promise.resolve(),
        enabledMarkets.crypto ? cryptoQuotesQ.refetch() : Promise.resolve(),
      ]);
    } finally {
      setManualRefreshing(false);
    }
  };

  const openSymbol = (sym: string) =>
    router.push({ pathname: "/symbol/[ticker]", params: { ticker: sym } });

  const tabOptions = tabs.map((t) => ({
    key: t,
    label: t === "in" ? "India" : t === "us" ? "US" : t === "eu" ? "EU" : "Crypto",
  }));

  const handleAddCoin = () => {
    if (!coinDraft.trim()) return;
    addCryptoCoin(coinDraft);
    setCoinDraft("");
  };

  const moversList =
    moversTab === "gainers" ? recapQ.data?.gainers ?? [] : recapQ.data?.losers ?? [];

  const macroTiles: Array<{ label: string; value: string }> = [];
  if (macroQ.data?.policyRate !== null && macroQ.data?.policyRate !== undefined) {
    macroTiles.push({
      label: macroQ.data.policyRateLabel ?? "Policy Rate",
      value: `${fmt(macroQ.data.policyRate, 2)}%`,
    });
  }
  if (macroQ.data?.inflation !== null && macroQ.data?.inflation !== undefined) {
    macroTiles.push({
      label: macroQ.data.inflationLabel ?? "CPI Inflation",
      value: `${fmt(macroQ.data.inflation, 1)}%`,
    });
  }
  for (const y of macroQ.data?.yields ?? []) {
    if (y.value !== null && y.value !== undefined) {
      if (y.tenor === "Policy" && macroQ.data?.policyRate !== null) continue;
      macroTiles.push({ label: `${y.tenor} Yield`, value: `${fmt(y.value, 2)}%` });
    }
  }
  if (macroQ.data?.vix !== null && macroQ.data?.vix !== undefined && macroTiles.length % 2 === 1) {
    macroTiles.push({
      label: macroQ.data.vixLabel ?? "India VIX",
      value: fmt(macroQ.data.vix, 2),
    });
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.topBar}>
        <View style={styles.headerRow}>
          <View style={styles.brandGroup}>
            <Image source={require("../../assets/icon.png")} style={styles.emblemImg} />
            <View>
              <Text style={styles.brandName}>Market Grid</Text>
              <View style={styles.statusRow}>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: nse.open ? C.up : nse.preOpen ? C.amber : C.textDim },
                  ]}
                />
                <Text style={styles.statusText}>{nse.label} · IST</Text>
              </View>
            </View>
          </View>

          <View style={styles.iconActions}>
            <Pressable style={styles.iconCircle} onPress={() => router.push("/search")}>
              <Ionicons name="search" size={18} color={C.text} />
            </Pressable>
            <Pressable style={styles.iconCircle} onPress={() => router.push("/onboarding")}>
              <Ionicons name="options-outline" size={18} color={C.amber} />
            </Pressable>
          </View>
        </View>

        {tabs.length > 1 && (
          <View style={{ marginTop: 12 }}>
            <SegmentControl options={tabOptions} value={activeTab} onChange={setActiveTab} />
          </View>
        )}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={manualRefreshing}
            onRefresh={onManualRefresh}
            tintColor={C.amber}
          />
        }
      >
        {activeTab === "crypto" ? (
          <View>
            <SectionHeader
              title="Crypto Desk"
              subtitle={`Tracking ${selectedCrypto.length} selected assets · 24/7 Spot`}
              right={
                <TermButton
                  label={editingCoins ? "Done" : "Edit Coins"}
                  variant="ghost"
                  icon={editingCoins ? "checkmark" : "create-outline"}
                  onPress={() => setEditingCoins((v) => !v)}
                />
              }
            />

            {editingCoins && (
              <Card style={{ marginBottom: 14 }}>
                <View style={styles.chipWrap}>
                  {POPULAR_CRYPTO_COINS.map((c) => {
                    const active = selectedCrypto.includes(c.symbol);
                    return (
                      <Pressable
                        key={c.symbol}
                        onPress={() => toggleCryptoCoin(c.symbol)}
                        style={[styles.coinChip, active && styles.coinChipActive]}
                      >
                        <Text style={[styles.coinChipText, active && { color: C.amber }]}>
                          {c.symbol}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.coinInputRow}>
                  <TextInput
                    style={styles.coinInput}
                    value={coinDraft}
                    onChangeText={setCoinDraft}
                    placeholder="Add coin symbol (e.g. ARB, NEAR)…"
                    placeholderTextColor={C.textDim}
                    autoCapitalize="characters"
                    onSubmitEditing={handleAddCoin}
                  />
                  <TermButton label="Add" active onPress={handleAddCoin} />
                </View>
              </Card>
            )}

            <Card padded={false}>
              {selectedCrypto.map((coin, idx) => {
                const q = (cryptoQuotesQ.data ?? []).find((x) => x.symbol === coin);
                return (
                  <Pressable
                    key={coin}
                    style={[
                      styles.stockRow,
                      idx < selectedCrypto.length - 1 && styles.rowBorder,
                    ]}
                    onPress={() => openSymbol(coin)}
                  >
                    <TickerAvatar symbol={coin} accent="#F7931A" />
                    <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                      <Text style={styles.rowSym} numberOfLines={1}>
                        {coin}
                      </Text>
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {q?.name ?? `${coin} / USD`} · Vol {fmtBig(q?.volume)}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end", marginRight: 10 }}>
                      <FlashText value={q?.price} style={styles.rowPrice}>
                        {fmt(q?.price, q?.price && q.price < 1 ? 4 : 2, "USD")}
                      </FlashText>
                    </View>
                    <ChangePill value={q?.changePercent} compact />
                  </Pressable>
                );
              })}
            </Card>
          </View>
        ) : (
          <>
            <SectionHeader
              title={
                activeTab === "in"
                  ? "Indian Benchmarks"
                  : activeTab === "eu"
                  ? "European Indices"
                  : "US Indices"
              }
              subtitle={macroQ.data?.source}
              right={
                macroQ.data?.vix !== null && macroQ.data?.vix !== undefined ? (
                  <Pressable
                    style={styles.vixChip}
                    onPress={() => openSymbol(macroQ.data?.vixSymbol ?? "^INDIAVIX")}
                  >
                    <Text style={styles.vixChipText}>
                      {macroQ.data.vixLabel ?? "VIX"} {fmt(macroQ.data.vix, 2)}
                    </Text>
                  </Pressable>
                ) : null
              }
            />

            {macroQ.data?.indexes && macroQ.data.indexes.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 18 }}
              >
                {macroQ.data.indexes.map((idx) => (
                  <IndexHeroCard
                    key={idx.symbol}
                    label={idx.label}
                    price={idx.price}
                    changePercent={idx.changePercent}
                    currency={idx.symbol === "USDINR=X" ? "INR" : undefined}
                    onPress={() => openSymbol(idx.symbol)}
                  />
                ))}
              </ScrollView>
            ) : macroQ.error ? (
              <Card style={{ marginBottom: 18 }}>
                <Text style={styles.error}>
                  Unable to reach live market server. Pull down to retry.
                </Text>
              </Card>
            ) : null}

            {macroTiles.length > 0 && (
              <View style={{ marginBottom: 18 }}>
                <SectionHeader title="Macro Indicators" />
                <View style={styles.macroGrid}>
                  {macroTiles.map((t) => (
                    <Card key={t.label} style={styles.macroTile}>
                      <Text style={styles.macroLabel} numberOfLines={1}>
                        {t.label}
                      </Text>
                      <Text style={styles.macroVal}>{t.value}</Text>
                    </Card>
                  ))}
                </View>
              </View>
            )}

            {activeTab === "in" && enabledMarkets.crypto && selectedCrypto.length > 0 && (
              <View style={{ marginBottom: 18 }}>
                <SectionHeader
                  title="Followed Crypto"
                  right={
                    <TermButton
                      label="View All"
                      variant="ghost"
                      icon="chevron-forward"
                      onPress={() => setActiveTab("crypto")}
                    />
                  }
                />
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {selectedCrypto.map((coin) => {
                    const q = (cryptoQuotesQ.data ?? []).find((x) => x.symbol === coin);
                    return (
                      <IndexHeroCard
                        key={coin}
                        label={coin}
                        price={q?.price ?? null}
                        changePercent={q?.changePercent ?? null}
                        currency="USD"
                        onPress={() => openSymbol(coin)}
                      />
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {recapQ.data && (
              <>
                <View style={{ marginBottom: 18 }}>
                  <SectionHeader
                    title={recapMarket === "in" ? "Market Brief" : "US Market Brief"}
                    subtitle={`Updated ${fmtISTTime(recapQ.data.updatedAt)}`}
                  />
                  <Card>
                    <Text style={styles.summary}>{recapQ.data.summary}</Text>
                  </Card>
                </View>

                <View style={{ marginBottom: 18 }}>
                  <SectionHeader
                    title={recapMarket === "in" ? "Top NSE Movers" : "Top US Movers"}
                  />
                  <View style={{ marginBottom: 10 }}>
                    <SegmentControl
                      options={[
                        { key: "gainers", label: "Top Gainers" },
                        { key: "losers", label: "Top Losers" },
                      ]}
                      value={moversTab}
                      onChange={setMoversTab}
                    />
                  </View>
                  <Card padded={false}>
                    {moversList.map((r, idx) => (
                      <Pressable
                        key={r.symbol}
                        style={[
                          styles.stockRow,
                          idx < moversList.length - 1 && styles.rowBorder,
                        ]}
                        onPress={() => openSymbol(r.symbol)}
                      >
                        <TickerAvatar
                          symbol={r.symbol}
                          accent={moversTab === "gainers" ? C.up : C.down}
                        />
                        <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                          <Text style={styles.rowSym} numberOfLines={1}>
                            {formatDisplaySymbol(r.symbol)}
                          </Text>
                          <Text style={styles.rowSub} numberOfLines={1}>
                            {r.name} · {r.sector}
                          </Text>
                        </View>
                        <View style={{ alignItems: "flex-end", marginRight: 10 }}>
                          <Text style={styles.rowPrice}>
                            {fmt(r.price, 2, recapMarket === "in" ? "INR" : "USD")}
                          </Text>
                        </View>
                        <ChangePill value={r.changePercent} compact />
                      </Pressable>
                    ))}
                  </Card>
                </View>

                <View style={{ marginBottom: 18 }}>
                  <SectionHeader title="Sector Momentum" />
                  <Card padded={false}>
                    {recapQ.data.sectors.map((s, idx) => {
                      const pct = Math.min(100, Math.max(8, Math.abs(s.avgChangePercent) * 28));
                      const isUp = s.avgChangePercent >= 0;
                      return (
                        <View
                          key={s.sector}
                          style={[
                            styles.sectorRow,
                            idx < recapQ.data.sectors.length - 1 && styles.rowBorder,
                          ]}
                        >
                          <View style={{ flex: 1, minWidth: 0, marginRight: 12 }}>
                            <Text style={styles.sectorName} numberOfLines={1}>
                              {s.sector}
                            </Text>
                            <View style={styles.barTrack}>
                              <View
                                style={[
                                  styles.barFill,
                                  { width: `${pct}%`, backgroundColor: isUp ? C.up : C.down },
                                ]}
                              />
                            </View>
                          </View>
                          <ChangePill value={s.avgChangePercent} compact />
                        </View>
                      );
                    })}
                  </Card>
                </View>

                <View style={{ marginBottom: 10 }}>
                  <SectionHeader
                    title={recapMarket === "in" ? "India Market News" : "Market News"}
                  />
                  <Card padded={false}>
                    {recapQ.data.news.map((n, i) => (
                      <View
                        key={i}
                        style={[
                          styles.newsRow,
                          i < recapQ.data.news.length - 1 && styles.rowBorder,
                        ]}
                      >
                        <View style={styles.publisherRow}>
                          <Text style={styles.publisher} numberOfLines={1}>
                            {n.publisher}
                          </Text>
                          {n.publishedAt ? (
                            <Text style={styles.newsTime}>{fmtISTTime(n.publishedAt)}</Text>
                          ) : null}
                        </View>
                        <Text style={styles.newsTitle}>{n.title}</Text>
                      </View>
                    ))}
                  </Card>
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandGroup: { flexDirection: "row", alignItems: "center", gap: 10 },
  emblemImg: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.borderBright,
  },
  brandName: { fontFamily: FONTS.bold, color: C.text, fontSize: 17, letterSpacing: -0.3 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 1 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontFamily: FONTS.medium, color: C.textSecondary, fontSize: 10 },
  iconActions: { flexDirection: "row", gap: 8 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { padding: 14, paddingBottom: 32 },
  vixChip: {
    backgroundColor: C.amberSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  vixChipText: { fontFamily: FONTS.monoBold, color: C.amber, fontSize: 11 },
  macroGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  macroTile: { width: "48.5%", padding: 13 },
  macroLabel: { fontFamily: FONTS.medium, color: C.textSecondary, fontSize: 11 },
  macroVal: { fontFamily: FONTS.monoBold, color: C.text, fontSize: 17, marginTop: 4 },
  summary: { fontFamily: FONTS.regular, color: C.textSecondary, fontSize: 13, lineHeight: 20 },
  stockRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowBorder: { borderBottomWidth: 1, borderColor: C.rowDivider },
  rowSym: { fontFamily: FONTS.semibold, color: C.text, fontSize: 14 },
  rowSub: { fontFamily: FONTS.regular, color: C.textDim, fontSize: 11, marginTop: 2 },
  rowPrice: { fontFamily: FONTS.monoBold, color: C.text, fontSize: 13 },
  sectorRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sectorName: { fontFamily: FONTS.medium, color: C.text, fontSize: 13, marginBottom: 6 },
  barTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: C.panelElevated,
    overflow: "hidden",
  },
  barFill: { height: 4, borderRadius: 2 },
  newsRow: { paddingHorizontal: 14, paddingVertical: 12 },
  publisherRow: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginBottom: 4 },
  publisher: { fontFamily: FONTS.semibold, color: C.amber, fontSize: 10, textTransform: "uppercase", flex: 1 },
  newsTime: { fontFamily: FONTS.mono, color: C.textDim, fontSize: 10 },
  newsTitle: { fontFamily: FONTS.medium, color: C.text, fontSize: 13, lineHeight: 19 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  coinChip: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: C.panelElevated,
  },
  coinChipActive: { borderColor: C.amber, backgroundColor: C.amberSoft },
  coinChipText: { fontFamily: FONTS.monoBold, color: C.textSecondary, fontSize: 11 },
  coinInputRow: { flexDirection: "row", gap: 8, marginTop: 10, alignItems: "center" },
  coinInput: {
    flex: 1,
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    color: C.text,
    fontFamily: FONTS.regular,
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  error: { fontFamily: FONTS.regular, color: C.down, fontSize: 12 },
});
