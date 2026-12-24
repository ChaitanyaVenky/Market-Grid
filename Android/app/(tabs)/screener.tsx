import React, { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import {
  TERMINAL_THEME,
  fmt,
  fmtBig,
  formatDisplaySymbol,
  getActiveRegions,
  scanTradeSetups,
  type MarketRegion,
  type MarketRow,
  type SetupTag,
} from "../../src/shared";
import { FONTS } from "../../src/lib/fonts";
import { apiGet } from "../../src/lib/api";
import { useMobileTerminal } from "../../src/store/terminal";
import {
  Card,
  ChangePill,
  SegmentControl,
  TermButton,
  TickerAvatar,
} from "../../src/components/TerminalUI";

const C = TERMINAL_THEME.colors;

export default function ScreenerScreen() {
  const router = useRouter();
  const enabledMarkets = useMobileTerminal((s) => s.enabledMarkets);
  const regions = getActiveRegions(enabledMarkets);

  const [mode, setMode] = useState<"screener" | "radar">("screener");
  const [setupFilter, setSetupFilter] = useState<"ALL" | SetupTag>("ALL");
  const [market, setMarket] = useState<MarketRegion>(regions[0]);
  const [sector, setSector] = useState("");
  const [changeMin, setChangeMin] = useState("");
  const [mcapMin, setMcapMin] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState<"marketCap" | "changePercent" | "volume">("marketCap");
  const [manualRefreshing, setManualRefreshing] = useState(false);

  useEffect(() => {
    if (!regions.includes(market)) setMarket(regions[0]);
  }, [regions.join(","), market]);

  const { data: sectors = [] } = useQuery({
    queryKey: ["sectors", market],
    queryFn: () => apiGet<string[]>(`/api/sectors?market=${market}`),
    staleTime: 600_000,
  });

  const params = new URLSearchParams();
  params.set("market", market);
  if (sector) params.set("sector", sector);
  if (changeMin) params.set("changeMin", changeMin);
  if (mcapMin) {
    const mult = market === "in" ? 1e7 : 1e9;
    params.set("marketCapMin", String(Number(mcapMin) * mult));
  }
  params.set("sort", sort);
  params.set("dir", "desc");

  const { data = [], refetch } = useQuery({
    queryKey: ["screener", params.toString()],
    queryFn: () => apiGet<MarketRow[]>(`/api/screener?${params}`),
    refetchInterval: 30_000,
  });

  const onRefresh = async () => {
    setManualRefreshing(true);
    try {
      await refetch();
    } finally {
      setManualRefreshing(false);
    }
  };

  const ccy = market === "in" ? "INR" : market === "eu" ? "EUR" : "USD";
  const activeFilterCount = (changeMin ? 1 : 0) + (mcapMin ? 1 : 0);

  const radarSetups = useMemo(() => {
    if (mode !== "radar") return [];
    const all = scanTradeSetups(data);
    return setupFilter === "ALL" ? all : all.filter((s) => s.tag === setupFilter);
  }, [mode, data, setupFilter]);

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.header}>
        <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {market === "in" ? "NSE Screener" : `${market.toUpperCase()} Screener`}
          </Text>
          <Text style={styles.headerSub}>{data.length} matching equities</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <TermButton
            label={sort === "marketCap" ? "MCap" : sort === "changePercent" ? "Chg%" : "Vol"}
            icon="swap-vertical"
            active
            onPress={() =>
              setSort((s) =>
                s === "marketCap" ? "changePercent" : s === "changePercent" ? "volume" : "marketCap"
              )
            }
          />
          <Pressable
            style={[
              styles.iconCircle,
              (showFilters || activeFilterCount > 0) && { borderColor: C.amber },
            ]}
            onPress={() => setShowFilters((v) => !v)}
          >
            <Ionicons
              name="options-outline"
              size={18}
              color={showFilters || activeFilterCount > 0 ? C.amber : C.text}
            />
          </Pressable>
        </View>
      </View>

      <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>
        <SegmentControl
          options={[
            { key: "screener", label: "Screener" },
            { key: "radar", label: "Setup Radar" },
          ]}
          value={mode}
          onChange={setMode}
        />
      </View>

      {regions.length > 1 && (
        <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>
          <SegmentControl
            options={regions.map((r) => ({
              key: r,
              label: r === "in" ? "India" : r.toUpperCase(),
            }))}
            value={market}
            onChange={(r) => {
              setMarket(r);
              setSector("");
            }}
          />
        </View>
      )}

      {showFilters && (
        <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>
          <Card>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.filterLabel}>Min Change %</Text>
                <TextInput
                  style={styles.input}
                  value={changeMin}
                  onChangeText={setChangeMin}
                  placeholder="e.g. 2"
                  placeholderTextColor={C.textDim}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1.3 }}>
                <Text style={styles.filterLabel}>
                  {market === "in" ? "Min MCap (₹ Cr)" : "Min MCap ($B)"}
                </Text>
                <TextInput
                  style={styles.input}
                  value={mcapMin}
                  onChangeText={setMcapMin}
                  placeholder={market === "in" ? "e.g. 10000" : "e.g. 10"}
                  placeholderTextColor={C.textDim}
                  keyboardType="numeric"
                />
              </View>
            </View>
          </Card>
        </View>
      )}

      {mode === "radar" ? (
        <>
          <View style={styles.sectorBarWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 14, gap: 8, alignItems: "center" }}
            >
              {(["ALL", "BREAKOUT", "MOMENTUM", "OVERSOLD", "PULLBACK"] as const).map((tag) => (
                <TermButton
                  key={tag}
                  label={tag}
                  active={setupFilter === tag}
                  onPress={() => setSetupFilter(tag)}
                />
              ))}
            </ScrollView>
          </View>
          <FlatList
            data={radarSetups}
            keyExtractor={(item) => item.symbol}
            contentContainerStyle={{ padding: 14 }}
            refreshControl={
              <RefreshControl refreshing={manualRefreshing} onRefresh={onRefresh} tintColor={C.amber} />
            }
            ListEmptyComponent={
              <Text style={[styles.sub, { textAlign: "center", marginTop: 24 }]}>
                No {setupFilter} setups found right now. Try switching to ALL or another market.
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.88 }]}
                onPress={() =>
                  router.push({ pathname: "/symbol/[ticker]", params: { ticker: item.symbol } })
                }
              >
                <TickerAvatar symbol={item.symbol} accent={item.changePercent >= 0 ? C.up : C.down} />
                <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={styles.sym} numberOfLines={1}>
                      {formatDisplaySymbol(item.symbol)}
                    </Text>
                    <View style={styles.tagBadge}>
                      <Text style={styles.tagText}>{item.tag}</Text>
                    </View>
                  </View>
                  <Text style={styles.sub} numberOfLines={1}>
                    {item.summary} · Score {item.score}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", marginRight: 10 }}>
                  <Text style={styles.price}>{fmt(item.price, 2, ccy)}</Text>
                </View>
                <ChangePill value={item.changePercent} compact />
              </Pressable>
            )}
          />
        </>
      ) : (
        <>
          <View style={styles.sectorBarWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 14, gap: 8, alignItems: "center" }}
            >
              <TermButton label="All Sectors" active={sector === ""} onPress={() => setSector("")} />
              {sectors.slice(0, 14).map((s) => (
                <TermButton key={s} label={s} active={sector === s} onPress={() => setSector(s)} />
              ))}
            </ScrollView>
          </View>

          <FlatList
            data={data}
            keyExtractor={(item) => item.symbol}
            contentContainerStyle={{ padding: 14 }}
            refreshControl={
              <RefreshControl
                refreshing={manualRefreshing}
                onRefresh={onRefresh}
                tintColor={C.amber}
              />
            }
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.88 }]}
                onPress={() =>
                  router.push({ pathname: "/symbol/[ticker]", params: { ticker: item.symbol } })
                }
              >
                <TickerAvatar
                  symbol={item.symbol}
                  accent={(item.changePercent ?? 0) >= 0 ? C.up : C.down}
                />
                <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                  <Text style={styles.sym} numberOfLines={1}>
                    {formatDisplaySymbol(item.symbol)}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {item.name} · {item.sector}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", marginRight: 10 }}>
                  <Text style={styles.price}>{fmt(item.price, 2, item.currency ?? ccy)}</Text>
                  <Text style={styles.sub}>{fmtBig(item.marketCap, item.currency ?? ccy)}</Text>
                </View>
                <ChangePill value={item.changePercent} compact />
              </Pressable>
            )}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  headerTitle: { fontFamily: FONTS.bold, color: C.text, fontSize: 21, letterSpacing: -0.4 },
  headerSub: { fontFamily: FONTS.regular, color: C.textDim, fontSize: 11, marginTop: 1 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  filterLabel: { fontFamily: FONTS.medium, color: C.textSecondary, fontSize: 11, marginBottom: 4 },
  input: {
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    color: C.text,
    fontFamily: FONTS.mono,
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sectorBarWrap: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 9,
  },
  sym: { fontFamily: FONTS.semibold, color: C.text, fontSize: 14 },
  price: { fontFamily: FONTS.monoBold, color: C.text, fontSize: 13 },
  sub: { fontFamily: FONTS.regular, color: C.textDim, fontSize: 11, marginTop: 2 },
  tagBadge: {
    backgroundColor: C.amberSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagText: { fontFamily: FONTS.monoBold, color: C.amber, fontSize: 9 },
});
