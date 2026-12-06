import React, { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  POPULAR_CRYPTO_COINS,
  POPULAR_INDIA_STOCKS,
  POPULAR_US_STOCKS,
  TERMINAL_THEME,
  formatDisplaySymbol,
  type EnabledMarkets,
} from "../src/shared";
import { FONTS } from "../src/lib/fonts";
import { useMobileTerminal } from "../src/store/terminal";

const C = TERMINAL_THEME.colors;

const MARKET_CARDS: Array<{
  key: keyof EnabledMarkets;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  title: string;
  subtitle: string;
  badge?: string;
}> = [
  {
    key: "in",
    icon: "trending-up",
    color: C.up,
    title: "Indian Stock Market",
    subtitle: "NSE & BSE · Nifty 50 · Sensex · Bank Nifty · ₹ INR",
    badge: "RECOMMENDED",
  },
  {
    key: "us",
    icon: "globe-outline",
    color: C.accentBlue,
    title: "US Equities",
    subtitle: "NYSE & Nasdaq · S&P 500 · Dow Jones · $ USD",
  },
  {
    key: "eu",
    icon: "business-outline",
    color: C.accentPurple,
    title: "European Markets",
    subtitle: "LSE · Xetra · Euronext · ECB Macro · € EUR",
  },
  {
    key: "crypto",
    icon: "logo-bitcoin",
    color: "#F7931A",
    title: "Cryptocurrency",
    subtitle: "24/7 Live Spot · Pick the exact coins you track",
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const storeMarkets = useMobileTerminal((s) => s.enabledMarkets);
  const storeCrypto = useMobileTerminal((s) => s.selectedCrypto);
  const storeWatchlist = useMobileTerminal((s) => s.watchlist);
  const completeOnboarding = useMobileTerminal((s) => s.completeOnboarding);

  const [step, setStep] = useState<1 | 2>(1);
  const [markets, setMarkets] = useState<EnabledMarkets>({ ...storeMarkets });
  const [coins, setCoins] = useState<string[]>(
    storeCrypto.length > 0 ? [...storeCrypto] : ["BTC", "ETH", "SOL"]
  );
  const [customCoin, setCustomCoin] = useState("");
  const [stocks, setStocks] = useState<string[]>(
    storeWatchlist.length > 0
      ? [...storeWatchlist]
      : ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS"]
  );

  const toggleMarket = (key: keyof EnabledMarkets) => {
    setMarkets((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.in && !next.us && !next.eu && !next.crypto) return prev;
      return next;
    });
  };

  const toggleCoin = (sym: string) => {
    setCoins((prev) =>
      prev.includes(sym)
        ? prev.length > 1
          ? prev.filter((c) => c !== sym)
          : prev
        : [...prev, sym]
    );
  };

  const addCustomCoin = () => {
    const clean = customCoin.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!clean) return;
    if (!coins.includes(clean)) setCoins((prev) => [...prev, clean]);
    setCustomCoin("");
  };

  const toggleStock = (sym: string) => {
    setStocks((prev) =>
      prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym]
    );
  };

  const finish = () => {
    const finalWatchlist = stocks.filter((sym) => {
      if (sym.endsWith(".NS") || sym.endsWith(".BO")) return markets.in;
      return markets.us || markets.eu || !markets.in;
    });

    const fallbackWatchlist =
      finalWatchlist.length > 0
        ? finalWatchlist
        : markets.in
        ? ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS"]
        : markets.us
        ? ["NVDA", "AAPL", "MSFT", "SPY"]
        : coins;

    completeOnboarding({
      enabledMarkets: markets,
      selectedCrypto: coins,
      watchlist: fallbackWatchlist,
    });
    router.replace("/(tabs)");
  };

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      {/* Brand & Step Progress */}
      <View style={styles.topHeader}>
        <View style={styles.brandRow}>
          <Image source={require("../assets/icon.png")} style={styles.emblemImg} />
          <Text style={styles.brandText}>Market Grid</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressSeg, styles.progressActive]} />
          <View style={[styles.progressSeg, step === 2 && styles.progressActive]} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {step === 1 ? (
          <>
            <Text style={styles.eyebrow}>STEP 1 OF 2</Text>
            <Text style={styles.heroTitle}>Select your markets</Text>
            <Text style={styles.heroDesc}>
              Tailor your workspace to the exchanges you actually trade. Everything else stays
              hidden until you turn it on.
            </Text>

            <View style={{ marginTop: 22 }}>
              {MARKET_CARDS.map((card) => {
                const active = markets[card.key];
                return (
                  <Pressable
                    key={card.key}
                    onPress={() => toggleMarket(card.key)}
                    style={({ pressed }) => [
                      styles.marketCard,
                      active && styles.marketCardActive,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <View
                      style={[
                        styles.marketIcon,
                        { backgroundColor: active ? `${card.color}24` : C.panelElevated },
                      ]}
                    >
                      <Ionicons
                        name={card.icon}
                        size={20}
                        color={active ? card.color : C.textSecondary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={styles.cardTitle}>{card.title}</Text>
                        {card.badge && (
                          <View style={styles.primaryTag}>
                            <Text style={styles.primaryTagText}>{card.badge}</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.cardSub}>{card.subtitle}</Text>
                    </View>
                    <Ionicons
                      name={active ? "checkmark-circle" : "ellipse-outline"}
                      size={24}
                      color={active ? C.amber : C.borderBright}
                    />
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.eyebrow}>STEP 2 OF 2</Text>
            <Text style={styles.heroTitle}>Personalize your feed</Text>
            <Text style={styles.heroDesc}>
              Pick the exact instruments and cryptocurrencies you want on your home dashboard.
            </Text>

            {markets.crypto && (
              <View style={styles.sectionBox}>
                <View style={styles.sectionHeadRow}>
                  <Ionicons name="logo-bitcoin" size={16} color="#F7931A" />
                  <Text style={styles.sectionLabel}>Cryptocurrencies to Follow</Text>
                  <Text style={styles.countTag}>{coins.length} selected</Text>
                </View>

                <View style={styles.chipWrap}>
                  {POPULAR_CRYPTO_COINS.map((c) => {
                    const sel = coins.includes(c.symbol);
                    return (
                      <Pressable
                        key={c.symbol}
                        onPress={() => toggleCoin(c.symbol)}
                        style={[styles.chip, sel && styles.chipActive]}
                      >
                        <Text style={[styles.chipSym, sel && { color: C.amber }]}>{c.symbol}</Text>
                        <Text style={styles.chipName}>{c.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.customRow}>
                  <TextInput
                    style={styles.customInput}
                    value={customCoin}
                    onChangeText={setCustomCoin}
                    placeholder="Add custom coin (e.g. ARB, NEAR, UNI)…"
                    placeholderTextColor={C.textDim}
                    autoCapitalize="characters"
                    onSubmitEditing={addCustomCoin}
                  />
                  <Pressable style={styles.customAddBtn} onPress={addCustomCoin}>
                    <Ionicons name="add" size={18} color={C.amber} />
                  </Pressable>
                </View>
              </View>
            )}

            {markets.in && (
              <View style={styles.sectionBox}>
                <View style={styles.sectionHeadRow}>
                  <Ionicons name="trending-up" size={16} color={C.up} />
                  <Text style={styles.sectionLabel}>Indian Equities (NSE)</Text>
                </View>
                <View style={styles.chipWrap}>
                  {POPULAR_INDIA_STOCKS.map((s) => {
                    const sel = stocks.includes(s.symbol);
                    return (
                      <Pressable
                        key={s.symbol}
                        onPress={() => toggleStock(s.symbol)}
                        style={[styles.chip, sel && styles.chipActive]}
                      >
                        <Text style={[styles.chipSym, sel && { color: C.amber }]}>
                          {formatDisplaySymbol(s.symbol)}
                        </Text>
                        <Text style={styles.chipName}>{s.sector}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {markets.us && (
              <View style={styles.sectionBox}>
                <View style={styles.sectionHeadRow}>
                  <Ionicons name="globe-outline" size={16} color={C.accentBlue} />
                  <Text style={styles.sectionLabel}>US Equities</Text>
                </View>
                <View style={styles.chipWrap}>
                  {POPULAR_US_STOCKS.map((s) => {
                    const sel = stocks.includes(s.symbol);
                    return (
                      <Pressable
                        key={s.symbol}
                        onPress={() => toggleStock(s.symbol)}
                        style={[styles.chip, sel && styles.chipActive]}
                      >
                        <Text style={[styles.chipSym, sel && { color: C.amber }]}>{s.symbol}</Text>
                        <Text style={styles.chipName}>{s.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {step === 2 && (
          <Pressable style={styles.backBtn} onPress={() => setStep(1)}>
            <Ionicons name="arrow-back" size={18} color={C.textSecondary} />
          </Pressable>
        )}
        <Pressable
          style={({ pressed }) => [styles.ctaBtn, { flex: 1 }, pressed && { opacity: 0.9 }]}
          onPress={() => (step === 1 ? setStep(2) : finish())}
        >
          <Text style={styles.ctaText}>
            {step === 1 ? "Continue" : "Open My Dashboard"}
          </Text>
          <Ionicons name="arrow-forward" size={17} color="#06080C" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  topHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  emblemImg: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.borderBright,
  },
  brandText: { fontFamily: FONTS.bold, color: C.text, fontSize: 16, letterSpacing: -0.3 },
  progressTrack: { flexDirection: "row", gap: 6 },
  progressSeg: { width: 28, height: 4, borderRadius: 2, backgroundColor: C.border },
  progressActive: { backgroundColor: C.amber },
  scroll: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 32 },
  eyebrow: { fontFamily: FONTS.monoBold, color: C.amber, fontSize: 11, letterSpacing: 1, marginBottom: 6 },
  heroTitle: { fontFamily: FONTS.bold, color: C.text, fontSize: 28, letterSpacing: -0.6, marginBottom: 8 },
  heroDesc: { fontFamily: FONTS.regular, color: C.textSecondary, fontSize: 14, lineHeight: 21 },
  marketCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    gap: 13,
  },
  marketCardActive: { borderColor: C.amber, backgroundColor: "#131924" },
  marketIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontFamily: FONTS.semibold, color: C.text, fontSize: 15 },
  cardSub: { fontFamily: FONTS.regular, color: C.textSecondary, fontSize: 12, marginTop: 3 },
  primaryTag: { backgroundColor: C.upSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  primaryTagText: { fontFamily: FONTS.monoBold, color: C.up, fontSize: 9 },
  sectionBox: {
    marginTop: 18,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    padding: 15,
  },
  sectionHeadRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  sectionLabel: { fontFamily: FONTS.semibold, color: C.text, fontSize: 14, flex: 1 },
  countTag: { fontFamily: FONTS.mono, color: C.amber, fontSize: 11 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipActive: { borderColor: C.amber, backgroundColor: C.amberSoft },
  chipSym: { fontFamily: FONTS.monoBold, color: C.text, fontSize: 12 },
  chipName: { fontFamily: FONTS.regular, color: C.textDim, fontSize: 10, marginTop: 2 },
  customRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  customInput: {
    flex: 1,
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    color: C.text,
    fontFamily: FONTS.regular,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  customAddBtn: {
    width: 44,
    backgroundColor: C.amberSoft,
    borderWidth: 1,
    borderColor: C.amberDim,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
  },
  backBtn: {
    width: 48,
    borderWidth: 1,
    borderColor: C.borderBright,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.amber,
    borderRadius: 12,
    paddingVertical: 14,
  },
  ctaText: { fontFamily: FONTS.bold, color: "#06080C", fontSize: 15 },
});
