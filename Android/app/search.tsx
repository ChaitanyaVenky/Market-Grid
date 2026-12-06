import React, { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { TERMINAL_THEME, detectMarket, isCryptoSymbol, type SearchResult } from "../src/shared";
import { FONTS } from "../src/lib/fonts";
import { apiGet } from "../src/lib/api";
import { useMobileTerminal } from "../src/store/terminal";
import { TickerAvatar } from "../src/components/TerminalUI";

const C = TERMINAL_THEME.colors;

export default function SearchScreen() {
  const router = useRouter();
  const watchlist = useMobileTerminal((s) => s.watchlist);
  const selectedCrypto = useMobileTerminal((s) => s.selectedCrypto);
  const addToWatchlist = useMobileTerminal((s) => s.addToWatchlist);
  const removeFromWatchlist = useMobileTerminal((s) => s.removeFromWatchlist);
  const [query, setQuery] = useState("");

  const { data: results = [], isFetching } = useQuery({
    queryKey: ["search", query],
    queryFn: () => apiGet<SearchResult[]>(`/api/search?q=${encodeURIComponent(query)}&country=IN`),
    enabled: query.trim().length > 0,
    staleTime: 300_000,
  });

  const open = (symbol: string) => {
    router.replace({ pathname: "/symbol/[ticker]", params: { ticker: symbol } });
  };

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.topRow}>
        <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={20} color={C.text} />
        </Pressable>
        <Text style={styles.topTitle}>Search Markets</Text>
      </View>

      <View style={styles.inputBar}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={17} color={C.textDim} />
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={setQuery}
            placeholder="Search NSE/BSE, US, EU, indices, or crypto…"
            placeholderTextColor={C.textDim}
            autoFocus
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery("")}>
              <Ionicons name="close-circle" size={18} color={C.textDim} />
            </Pressable>
          )}
        </View>
      </View>

      {isFetching && <Text style={styles.hint}>Searching exchanges…</Text>}

      <FlatList
        data={results}
        keyExtractor={(item, i) => `${item.symbol}-${i}`}
        contentContainerStyle={{ padding: 14 }}
        renderItem={({ item }) => {
          const market = item.market ?? detectMarket(item.symbol, item.exchange);
          const saved =
            watchlist.includes(item.symbol) ||
            (isCryptoSymbol(item.symbol) && selectedCrypto.includes(item.symbol));

          return (
            <Pressable style={styles.card} onPress={() => open(item.symbol)}>
              <TickerAvatar
                symbol={item.symbol}
                accent={market === "in" ? C.up : market === "crypto" ? "#F7931A" : C.accentBlue}
              />
              <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                <Text style={styles.sym} numberOfLines={1}>
                  {item.symbol}
                </Text>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name} · {item.exchange}
                </Text>
              </View>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{market.toUpperCase()}</Text>
              </View>
              <Pressable
                style={[styles.watchBtn, saved && styles.watchBtnSaved]}
                onPress={(e) => {
                  e.stopPropagation();
                  if (saved) removeFromWatchlist(item.symbol);
                  else addToWatchlist(item.symbol);
                }}
                hitSlop={8}
              >
                <Ionicons
                  name={saved ? "bookmark" : "bookmark-outline"}
                  size={17}
                  color={saved ? C.amber : C.textSecondary}
                />
              </Pressable>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          query.trim().length > 0 && !isFetching ? (
            <Text style={styles.hint}>No matching instruments for “{query}”</Text>
          ) : (
            <Text style={styles.hint}>
              Tap any result to open its chart, or tap the bookmark icon to add any Indian stock, US
              stock, European equity, index, or crypto directly to your Watchlist.
            </Text>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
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
  topTitle: { fontFamily: FONTS.bold, color: C.text, fontSize: 17 },
  inputBar: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.amberDim,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: {
    flex: 1,
    color: C.text,
    fontFamily: FONTS.regular,
    fontSize: 14,
    padding: 0,
  },
  hint: { fontFamily: FONTS.regular, color: C.textDim, fontSize: 13, padding: 16, lineHeight: 20 },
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
  name: { fontFamily: FONTS.regular, color: C.textSecondary, fontSize: 11, marginTop: 2 },
  badge: {
    backgroundColor: C.panelElevated,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
    marginRight: 8,
  },
  badgeText: { fontFamily: FONTS.monoBold, color: C.textSecondary, fontSize: 9 },
  watchBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  watchBtnSaved: {
    borderColor: C.amber,
    backgroundColor: C.amberSoft,
  },
});
