import React, { useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import {
  TERMINAL_THEME,
  fmt,
  fmtBig,
  formatDisplaySymbol,
  isIndianSymbol,
  symbolsParam,
  type Quote,
} from "../../src/shared";
import { FONTS } from "../../src/lib/fonts";
import { apiGet } from "../../src/lib/api";
import { useMobileTerminal } from "../../src/store/terminal";
import {
  ChangePill,
  FlashText,
  SegmentControl,
  TickerAvatar,
} from "../../src/components/TerminalUI";

const C = TERMINAL_THEME.colors;

export default function WatchlistScreen() {
  const router = useRouter();
  const watchlist = useMobileTerminal((s) => s.watchlist);
  const enabledMarkets = useMobileTerminal((s) => s.enabledMarkets);
  const selectedCrypto = useMobileTerminal((s) => s.selectedCrypto);
  const addToWatchlist = useMobileTerminal((s) => s.addToWatchlist);
  const removeFromWatchlist = useMobileTerminal((s) => s.removeFromWatchlist);
  const addCryptoCoin = useMobileTerminal((s) => s.addCryptoCoin);
  const toggleCryptoCoin = useMobileTerminal((s) => s.toggleCryptoCoin);

  const [input, setInput] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [viewMode, setViewMode] = useState<"equities" | "crypto">("equities");
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const activeSymbols =
    viewMode === "crypto" && enabledMarkets.crypto ? selectedCrypto : watchlist;

  const { data = [], refetch } = useQuery({
    queryKey: ["watchlist", viewMode, activeSymbols.join(",")],
    queryFn: () => apiGet<Quote[]>(`/api/quotes?symbols=${symbolsParam(activeSymbols)}`),
    enabled: activeSymbols.length > 0,
    refetchInterval: 12_000,
  });

  const onRefresh = async () => {
    setManualRefreshing(true);
    try {
      await refetch();
    } finally {
      setManualRefreshing(false);
    }
  };

  const handleAdd = () => {
    const raw = input.trim().toUpperCase();
    if (!raw) return;
    if (viewMode === "crypto") {
      addCryptoCoin(raw);
    } else {
      // Allow any ticker cleanly: exact US/EU/Index/Crypto symbols or bare NSE stock names
      const candidate =
        /^[A-Z0-9&-]+$/.test(raw) && !raw.includes(".") && enabledMarkets.in && !enabledMarkets.us
          ? `${raw}.NS`
          : raw;
      addToWatchlist(candidate);
    }
    setInput("");
    setShowAdd(false);
  };

  const confirmRemove = (sym: string) => {
    Alert.alert(
      "Remove from Watchlist",
      `Remove ${formatDisplaySymbol(sym)} from your ${
        viewMode === "crypto" ? "Crypto list" : "Watchlist"
      }?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            if (viewMode === "crypto") toggleCryptoCoin(sym);
            else removeFromWatchlist(sym);
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Watchlist</Text>
        <View style={styles.actions}>
          <Pressable
            style={[styles.iconCircle, showAdd && { borderColor: C.amber }]}
            onPress={() => setShowAdd((v) => !v)}
          >
            <Ionicons name={showAdd ? "close" : "add"} size={20} color={C.amber} />
          </Pressable>
          <Pressable style={styles.iconCircle} onPress={() => router.push("/search")}>
            <Ionicons name="search" size={18} color={C.text} />
          </Pressable>
        </View>
      </View>

      {enabledMarkets.crypto && (
        <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>
          <SegmentControl
            options={[
              { key: "equities", label: `Equities (${watchlist.length})` },
              { key: "crypto", label: `My Crypto (${selectedCrypto.length})` },
            ]}
            value={viewMode}
            onChange={setViewMode}
          />
        </View>
      )}

      {showAdd && (
        <View style={styles.addRow}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder={
              viewMode === "crypto"
                ? "Add coin symbol (e.g. SOL, XRP, LINK)…"
                : "Add ticker (e.g. TATAMOTORS, AAPL, ^NSEI, BTC)…"
            }
            placeholderTextColor={C.textDim}
            autoCapitalize="characters"
            autoFocus
            onSubmitEditing={handleAdd}
          />
          <Pressable style={styles.addBtn} onPress={handleAdd}>
            <Text style={styles.addBtnText}>Add</Text>
          </Pressable>
        </View>
      )}

      <FlatList
        data={activeSymbols}
        keyExtractor={(s) => s}
        contentContainerStyle={{ padding: 14 }}
        refreshControl={
          <RefreshControl
            refreshing={manualRefreshing}
            onRefresh={onRefresh}
            tintColor={C.amber}
          />
        }
        renderItem={({ item: sym }) => {
          const q = data.find((d) => d.symbol === sym);
          const ccy = q?.currency ?? (isIndianSymbol(sym) ? "INR" : "USD");
          const canDelete = viewMode === "equities" || selectedCrypto.length > 1;
          return (
            <Pressable
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.88 }]}
              onPress={() =>
                router.push({ pathname: "/symbol/[ticker]", params: { ticker: sym } })
              }
            >
              <TickerAvatar
                symbol={sym}
                accent={viewMode === "crypto" ? "#F7931A" : C.amber}
              />
              <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                <Text style={styles.sym} numberOfLines={1}>
                  {formatDisplaySymbol(sym)}
                </Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {q?.name ?? sym} · Vol {fmtBig(q?.volume)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", marginRight: 8 }}>
                <FlashText value={q?.price} style={styles.price}>
                  {fmt(q?.price, 2, ccy)}
                </FlashText>
                <View style={{ marginTop: 4 }}>
                  <ChangePill value={q?.changePercent} compact />
                </View>
              </View>
              {canDelete && (
                <Pressable
                  style={styles.delBtn}
                  onPress={() => confirmRemove(sym)}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={16} color={C.textDim} />
                </Pressable>
              )}
            </Pressable>
          );
        }}
      />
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
  headerTitle: { fontFamily: FONTS.bold, color: C.text, fontSize: 22, letterSpacing: -0.4 },
  actions: { flexDirection: "row", gap: 8 },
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
  addRow: { flexDirection: "row", paddingHorizontal: 14, paddingTop: 12, gap: 8 },
  input: {
    flex: 1,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.amberDim,
    borderRadius: 10,
    color: C.text,
    fontFamily: FONTS.regular,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  addBtn: {
    backgroundColor: C.amber,
    borderRadius: 10,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  addBtnText: { fontFamily: FONTS.bold, color: "#06080C", fontSize: 13 },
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
  delBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
});
