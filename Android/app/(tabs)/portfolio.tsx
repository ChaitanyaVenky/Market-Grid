import React, { useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import {
  TERMINAL_THEME,
  fmt,
  formatDisplaySymbol,
  isIndianSymbol,
  symbolsParam,
  type Quote,
} from "../../src/shared";
import { FONTS } from "../../src/lib/fonts";
import { apiDelete, apiGet, apiPost, apiPut } from "../../src/lib/api";
import {
  Card,
  SegmentControl,
  TermButton,
  TickerAvatar,
  pctColor,
} from "../../src/components/TerminalUI";

const C = TERMINAL_THEME.colors;

type Portfolio = { id: number; name: string };
type Position = { symbol: string; quantity: number; avgCost: number; realizedPnl: number; currency?: string };
type Tx = {
  id: number;
  symbol: string;
  side: "BUY" | "SELL";
  quantity: number;
  price: number;
  currency?: string;
  executed_at: string;
};

export default function PortfolioScreen() {
  const router = useRouter();
  const qc = useQueryClient();

  const [view, setView] = useState<"holdings" | "transactions">("holdings");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<number | null>(null);
  const [symbol, setSymbol] = useState("");
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const portfoliosQ = useQuery({
    queryKey: ["portfolios"],
    queryFn: () => apiGet<Portfolio[]>("/api/portfolios"),
  });
  const pid = portfoliosQ.data?.[0]?.id;

  const positionsQ = useQuery({
    queryKey: ["positions", pid],
    queryFn: () => apiGet<Position[]>(`/api/portfolios/${pid}/positions`),
    enabled: !!pid,
  });

  const txsQ = useQuery({
    queryKey: ["transactions", pid],
    queryFn: () => apiGet<Tx[]>(`/api/portfolios/${pid}/transactions`),
    enabled: !!pid,
  });

  const positions = positionsQ.data ?? [];
  const txs = txsQ.data ?? [];
  const syms = positions.map((p) => p.symbol);

  const quotesQ = useQuery({
    queryKey: ["pf-quotes", syms.join(",")],
    queryFn: () => apiGet<Quote[]>(`/api/quotes?symbols=${symbolsParam(syms)}`),
    enabled: syms.length > 0,
    refetchInterval: 20_000,
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["positions", pid] });
    qc.invalidateQueries({ queryKey: ["transactions", pid] });
  };

  const resetForm = () => {
    setEditingTxId(null);
    setSymbol("");
    setSide("BUY");
    setQty("");
    setPrice("");
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (t: Tx) => {
    setEditingTxId(t.id);
    setSymbol(t.symbol);
    setSide(t.side);
    setQty(String(t.quantity));
    setPrice(String(t.price));
    setModalOpen(true);
  };

  const saveTx = useMutation({
    mutationFn: () => {
      const raw = symbol.trim().toUpperCase();
      const normalized = /^[A-Z0-9&-]+$/.test(raw) && !raw.includes(".") ? `${raw}.NS` : raw;
      const body = {
        symbol: normalized,
        side,
        quantity: Number(qty),
        price: Number(price),
        currency: isIndianSymbol(normalized) ? "INR" : "USD",
        executed_at: new Date().toISOString(),
      };
      if (editingTxId !== null) {
        return apiPut(`/api/portfolios/${pid}/transactions/${editingTxId}`, body);
      }
      return apiPost(`/api/portfolios/${pid}/transactions`, body);
    },
    onSuccess: () => {
      invalidateAll();
      resetForm();
      setModalOpen(false);
    },
  });

  const removePosition = useMutation({
    mutationFn: (sym: string) =>
      apiDelete(`/api/portfolios/${pid}/positions/${encodeURIComponent(sym)}`),
    onSuccess: invalidateAll,
  });

  const removeTx = useMutation({
    mutationFn: (txId: number) =>
      apiDelete(`/api/portfolios/${pid}/transactions/${txId}`),
    onSuccess: invalidateAll,
  });

  const confirmRemovePosition = (sym: string) => {
    Alert.alert(
      "Remove Stock",
      `Remove ${formatDisplaySymbol(sym)} and all its logged trades from your portfolio?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => removePosition.mutate(sym),
        },
      ]
    );
  };

  const confirmRemoveTx = (t: Tx) => {
    Alert.alert(
      "Delete Transaction",
      `Delete ${t.side} ${fmt(t.quantity, 2)} ${formatDisplaySymbol(t.symbol)} @ ${fmt(
        t.price,
        2,
        t.currency ?? "INR"
      )}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => removeTx.mutate(t.id),
        },
      ]
    );
  };

  const onRefresh = async () => {
    setManualRefreshing(true);
    try {
      await Promise.allSettled([positionsQ.refetch(), txsQ.refetch(), quotesQ.refetch()]);
    } finally {
      setManualRefreshing(false);
    }
  };

  const quotes = quotesQ.data ?? [];
  const totals = positions.reduce(
    (acc, p) => {
      const q = quotes.find((x) => x.symbol === p.symbol);
      const mv = (q?.price ?? p.avgCost) * p.quantity;
      acc.mv += mv;
      acc.cost += p.avgCost * p.quantity;
      acc.realized += p.realizedPnl;
      return acc;
    },
    { mv: 0, cost: 0, realized: 0 }
  );
  const unrealized = totals.mv - totals.cost;
  const unrealizedPct = totals.cost > 0 ? (unrealized / totals.cost) * 100 : 0;

  const headerBlock = (
    <>
      <Card style={{ marginBottom: 16 }}>
        <Text style={styles.heroEyebrow}>TOTAL PORTFOLIO VALUE</Text>
        <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
          {fmt(totals.mv, 2, "INR")}
        </Text>

        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Invested Capital</Text>
          <Text style={styles.metricVal}>{fmt(totals.cost, 2, "INR")}</Text>
        </View>
        <View style={styles.metricRow}>
          <Text style={styles.metricLabel}>Unrealized P&L</Text>
          <Text style={[styles.metricVal, { color: pctColor(unrealized) }]}>
            {unrealized >= 0 ? "+" : ""}
            {fmt(unrealized, 2, "INR")} ({fmt(unrealizedPct, 1)}%)
          </Text>
        </View>
        <View style={[styles.metricRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
          <Text style={styles.metricLabel}>Realized P&L</Text>
          <Text style={[styles.metricVal, { color: pctColor(totals.realized) }]}>
            {totals.realized >= 0 ? "+" : ""}
            {fmt(totals.realized, 2, "INR")}
          </Text>
        </View>
      </Card>

      <View style={{ marginBottom: 14 }}>
        <SegmentControl
          options={[
            { key: "holdings", label: `Holdings (${positions.length})` },
            { key: "transactions", label: `Transactions (${txs.length})` },
          ]}
          value={view}
          onChange={setView}
        />
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Portfolio</Text>
        <TermButton label="Log Trade" icon="add" active onPress={openCreateModal} />
      </View>

      {view === "holdings" ? (
        <FlatList
          data={positions}
          keyExtractor={(p) => p.symbol}
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
              onRefresh={onRefresh}
              tintColor={C.amber}
            />
          }
          ListHeaderComponent={headerBlock}
          ListEmptyComponent={
            <Card>
              <View style={{ alignItems: "center", paddingVertical: 20 }}>
                <Ionicons name="pie-chart-outline" size={34} color={C.textDim} />
                <Text style={styles.emptyTitle}>No holdings recorded yet</Text>
                <Text style={styles.emptySub}>
                  Tap “Log Trade” above to add your NSE, BSE, US, or Crypto positions.
                </Text>
              </View>
            </Card>
          }
          renderItem={({ item: p }) => {
            const q = quotes.find((x) => x.symbol === p.symbol);
            const ccy = p.currency ?? (isIndianSymbol(p.symbol) ? "INR" : "USD");
            const last = q?.price ?? null;
            const upnl = last !== null ? (last - p.avgCost) * p.quantity : null;
            return (
              <Pressable
                style={styles.posCard}
                onPress={() =>
                  router.push({ pathname: "/symbol/[ticker]", params: { ticker: p.symbol } })
                }
              >
                <TickerAvatar symbol={p.symbol} accent={pctColor(upnl)} />
                <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                  <Text style={styles.sym} numberOfLines={1}>
                    {formatDisplaySymbol(p.symbol)}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {fmt(p.quantity, 2)} qty · Avg {fmt(p.avgCost, 2, ccy)}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", marginRight: 10 }}>
                  <Text style={styles.price}>{fmt(last, 2, ccy)}</Text>
                  <Text style={[styles.upnl, { color: pctColor(upnl) }]}>
                    {upnl !== null && upnl >= 0 ? "+" : ""}
                    {fmt(upnl, 2, ccy)}
                  </Text>
                </View>
                <Pressable
                  style={styles.actionIconBtn}
                  onPress={() => confirmRemovePosition(p.symbol)}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={16} color={C.down} />
                </Pressable>
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          data={txs}
          keyExtractor={(t) => String(t.id)}
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
              onRefresh={onRefresh}
              tintColor={C.amber}
            />
          }
          ListHeaderComponent={headerBlock}
          ListEmptyComponent={
            <Card>
              <View style={{ alignItems: "center", paddingVertical: 20 }}>
                <Ionicons name="receipt-outline" size={32} color={C.textDim} />
                <Text style={styles.emptyTitle}>No transactions yet</Text>
                <Text style={styles.emptySub}>
                  Logged Buy and Sell orders will appear here for editing or deletion.
                </Text>
              </View>
            </Card>
          }
          renderItem={({ item: t }) => {
            const ccy = t.currency ?? (isIndianSymbol(t.symbol) ? "INR" : "USD");
            const isBuy = t.side === "BUY";
            return (
              <View style={styles.posCard}>
                <View
                  style={[
                    styles.sideBadge,
                    { backgroundColor: isBuy ? C.upSoft : C.downSoft },
                  ]}
                >
                  <Text style={[styles.sideText, { color: isBuy ? C.up : C.down }]}>
                    {t.side}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                  <Text style={styles.sym} numberOfLines={1}>
                    {formatDisplaySymbol(t.symbol)}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {fmt(t.quantity, 2)} @ {fmt(t.price, 2, ccy)} ·{" "}
                    {new Date(t.executed_at).toLocaleDateString("en-IN")}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Pressable
                    style={styles.actionIconBtn}
                    onPress={() => openEditModal(t)}
                    hitSlop={6}
                  >
                    <Ionicons name="create-outline" size={16} color={C.amber} />
                  </Pressable>
                  <Pressable
                    style={styles.actionIconBtn}
                    onPress={() => confirmRemoveTx(t)}
                    hitSlop={6}
                  >
                    <Ionicons name="trash-outline" size={16} color={C.down} />
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Clean Native Bottom-Sheet Modal for Create & Update Trade */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalBackdrop}
        >
          <Pressable style={{ flex: 1 }} onPress={() => setModalOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {editingTxId !== null ? "Edit Trade" : "Log Trade"}
              </Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={C.textSecondary} />
              </Pressable>
            </View>

            <View style={{ marginBottom: 14 }}>
              <SegmentControl
                options={[
                  { key: "BUY", label: "Buy Order" },
                  { key: "SELL", label: "Sell Order" },
                ]}
                value={side}
                onChange={setSide}
              />
            </View>

            <Text style={styles.fieldLabel}>Stock / Asset Ticker</Text>
            <TextInput
              style={styles.input}
              value={symbol}
              onChangeText={setSymbol}
              placeholder="e.g. RELIANCE, TCS, INFY, BTC"
              placeholderTextColor={C.textDim}
              autoCapitalize="characters"
            />

            <View style={{ flexDirection: "row", gap: 12, marginTop: 12, marginBottom: 18 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Quantity</Text>
                <TextInput
                  style={styles.input}
                  value={qty}
                  onChangeText={setQty}
                  placeholder="10"
                  placeholderTextColor={C.textDim}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Execution Price</Text>
                <TextInput
                  style={styles.input}
                  value={price}
                  onChangeText={setPrice}
                  placeholder="1340.50"
                  placeholderTextColor={C.textDim}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <TermButton
              label={
                saveTx.isPending
                  ? "Saving…"
                  : editingTxId !== null
                  ? "Update Transaction"
                  : `Save ${side} Transaction`
              }
              variant="primary"
              icon="checkmark-circle-outline"
              onPress={() => {
                if (pid && symbol.trim() && Number(qty) > 0 && Number(price) >= 0) {
                  saveTx.mutate();
                }
              }}
            />

            {saveTx.error && <Text style={styles.err}>{(saveTx.error as Error).message}</Text>}
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  heroEyebrow: { fontFamily: FONTS.semibold, color: C.textDim, fontSize: 10, letterSpacing: 1 },
  heroValue: { fontFamily: FONTS.monoBold, color: C.text, fontSize: 28, marginTop: 4, marginBottom: 12 },
  metricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
    borderTopWidth: 1,
    borderColor: C.rowDivider,
  },
  metricLabel: { fontFamily: FONTS.regular, color: C.textSecondary, fontSize: 12 },
  metricVal: { fontFamily: FONTS.monoBold, color: C.text, fontSize: 13 },
  emptyTitle: { fontFamily: FONTS.semibold, color: C.text, fontSize: 14, marginTop: 10 },
  emptySub: {
    fontFamily: FONTS.regular,
    color: C.textDim,
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
    lineHeight: 18,
  },
  posCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 12,
    marginBottom: 9,
  },
  sym: { fontFamily: FONTS.semibold, color: C.text, fontSize: 14 },
  sub: { fontFamily: FONTS.regular, color: C.textDim, fontSize: 11, marginTop: 2 },
  price: { fontFamily: FONTS.monoBold, color: C.text, fontSize: 13 },
  upnl: { fontFamily: FONTS.monoBold, fontSize: 11, marginTop: 2 },
  sideBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 11,
    minWidth: 46,
    alignItems: "center",
  },
  sideText: { fontFamily: FONTS.monoBold, fontSize: 11 },
  actionIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: C.panel,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: C.borderBright,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.borderBright,
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  sheetTitle: { fontFamily: FONTS.bold, color: C.text, fontSize: 18 },
  fieldLabel: { fontFamily: FONTS.medium, color: C.textSecondary, fontSize: 12, marginBottom: 6 },
  input: {
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 11,
    color: C.text,
    fontFamily: FONTS.regular,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  err: { fontFamily: FONTS.regular, color: C.down, fontSize: 12, marginTop: 10 },
});
