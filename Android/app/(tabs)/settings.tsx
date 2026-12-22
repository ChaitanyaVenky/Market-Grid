import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { POPULAR_CRYPTO_COINS, TERMINAL_THEME } from "../../src/shared";
import { FONTS } from "../../src/lib/fonts";
import { useMobileTerminal } from "../../src/store/terminal";
import { Card, SectionHeader, SettingsRow } from "../../src/components/TerminalUI";
import {
  clearGoogleUser,
  getStoredGoogleUser,
  launchGoogleSignIn,
  pullWatchlistFromCloud,
  type MobileGoogleUser,
} from "../../src/lib/googleAuth";

const C = TERMINAL_THEME.colors;

export default function SettingsScreen() {
  const router = useRouter();
  const enabledMarkets = useMobileTerminal((s) => s.enabledMarkets);
  const selectedCrypto = useMobileTerminal((s) => s.selectedCrypto);
  const toggleMarket = useMobileTerminal((s) => s.toggleMarket);
  const toggleCryptoCoin = useMobileTerminal((s) => s.toggleCryptoCoin);
  const addCryptoCoin = useMobileTerminal((s) => s.addCryptoCoin);
  const resetDefaults = useMobileTerminal((s) => s.resetDefaults);

  const [coinDraft, setCoinDraft] = useState("");
  const [googleUser, setGoogleUser] = useState<MobileGoogleUser | null>(null);
  const [syncingCloud, setSyncingCloud] = useState(false);

  useEffect(() => {
    getStoredGoogleUser().then(setGoogleUser);
  }, []);

  const handleSyncNow = async () => {
    if (!googleUser) return;
    setSyncingCloud(true);
    try {
      const list = await pullWatchlistFromCloud(googleUser);
      if (list && list.length > 0) {
        useMobileTerminal.setState({ watchlist: list });
        Alert.alert("Synced", `Synced ${list.length} watchlist symbols from your Google account.`);
      } else {
        Alert.alert("Cloud Sync", "Your session token may have expired. Sign in again to refresh sync.");
      }
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleSignOut = async () => {
    await clearGoogleUser();
    setGoogleUser(null);
  };

  const activeList = [
    ...(enabledMarkets.in ? ["India"] : []),
    ...(enabledMarkets.us ? ["US"] : []),
    ...(enabledMarkets.eu ? ["Europe"] : []),
    ...(enabledMarkets.crypto ? [`Crypto (${selectedCrypto.length})`] : []),
  ];

  const handleAddCoin = () => {
    if (!coinDraft.trim()) return;
    addCryptoCoin(coinDraft);
    setCoinDraft("");
  };

  const confirmReset = () => {
    Alert.alert(
      "Reset Market Grid",
      "Reset your selected markets, coins, and watchlist back to defaults?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            resetDefaults();
            router.replace("/onboarding");
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Clean Brand Header Card */}
        <Card style={{ marginBottom: 16 }}>
          <View style={styles.profileRow}>
            <Image source={require("../../assets/icon.png")} style={styles.brandEmblemImg} />
            <View style={{ flex: 1 }}>
              <Text style={styles.profileTitle}>Market Grid</Text>
              <Text style={styles.profileSub}>
                Active: {activeList.join(" · ")}
              </Text>
            </View>
          </View>
        </Card>

        {/* Google Sign-In & Cloud Sync Card */}
        <SectionHeader
          title="Google Cloud Account"
          subtitle="Sync your watchlist & desk with marketgrid-one.vercel.app"
        />
        <Card padded={false} style={{ marginBottom: 22 }}>
          {googleUser ? (
            <>
              <SettingsRow
                icon="logo-google"
                iconColor={C.amber}
                title={googleUser.name || "Google Account"}
                subtitle={googleUser.email || "Cloud Sync Connected"}
                onPress={handleSyncNow}
                right={
                  <Text style={{ color: C.amber, fontFamily: FONTS.semibold, fontSize: 12 }}>
                    {syncingCloud ? "Syncing…" : "Sync"}
                  </Text>
                }
              />
              <SettingsRow
                icon="log-out-outline"
                iconColor={C.down}
                title="Sign Out"
                subtitle="Disconnect Google account from this device"
                onPress={handleSignOut}
                isLast
              />
            </>
          ) : (
            <SettingsRow
              icon="logo-google"
              iconColor={C.amber}
              title="Sign in with Google"
              subtitle="Sign in via browser to sync your saved Watchlist from Cloud Firestore"
              onPress={() => launchGoogleSignIn()}
              isLast
            />
          )}
        </Card>

        {/* Unified Markets Section (zero duplicate buttons) */}
        <SectionHeader
          title="Markets"
          subtitle="Choose which markets appear in your dashboard"
        />
        <Card padded={false} style={{ marginBottom: 22 }}>
          <SettingsRow
            icon="trending-up-outline"
            iconColor={C.up}
            title="Indian Stock Market"
            subtitle="NSE & BSE · Nifty 50 · Sensex"
            right={
              <Switch
                value={enabledMarkets.in}
                onValueChange={(v) => toggleMarket("in", v)}
                trackColor={{ false: C.border, true: C.amberDim }}
                thumbColor={enabledMarkets.in ? C.amber : C.textSecondary}
              />
            }
          />
          <SettingsRow
            icon="globe-outline"
            iconColor={C.accentBlue}
            title="US Equities"
            subtitle="NYSE & Nasdaq · S&P 500"
            right={
              <Switch
                value={enabledMarkets.us}
                onValueChange={(v) => toggleMarket("us", v)}
                trackColor={{ false: C.border, true: C.amberDim }}
                thumbColor={enabledMarkets.us ? C.amber : C.textSecondary}
              />
            }
          />
          <SettingsRow
            icon="business-outline"
            iconColor={C.accentPurple}
            title="European Markets"
            subtitle="LSE · Xetra · Euronext"
            right={
              <Switch
                value={enabledMarkets.eu}
                onValueChange={(v) => toggleMarket("eu", v)}
                trackColor={{ false: C.border, true: C.amberDim }}
                thumbColor={enabledMarkets.eu ? C.amber : C.textSecondary}
              />
            }
          />
          <SettingsRow
            icon="logo-bitcoin"
            iconColor="#F7931A"
            title="Cryptocurrency"
            subtitle={
              enabledMarkets.crypto
                ? `Following ${selectedCrypto.length} coins`
                : "Hidden"
            }
            isLast={!enabledMarkets.crypto}
            right={
              <Switch
                value={enabledMarkets.crypto}
                onValueChange={(v) => toggleMarket("crypto", v)}
                trackColor={{ false: C.border, true: C.amberDim }}
                thumbColor={enabledMarkets.crypto ? C.amber : C.textSecondary}
              />
            }
          />

          {enabledMarkets.crypto && (
            <View style={styles.cryptoDrawer}>
              <Text style={styles.cryptoDrawerLabel}>Followed Coins</Text>
              <View style={styles.chipWrap}>
                {POPULAR_CRYPTO_COINS.map((c) => {
                  const active = selectedCrypto.includes(c.symbol);
                  return (
                    <Pressable
                      key={c.symbol}
                      onPress={() => toggleCryptoCoin(c.symbol)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && { color: C.amber }]}>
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
                  placeholder="Add custom coin (e.g. ARB, NEAR)…"
                  placeholderTextColor={C.textDim}
                  autoCapitalize="characters"
                  onSubmitEditing={handleAddCoin}
                />
                <Pressable style={styles.addCoinBtn} onPress={handleAddCoin}>
                  <Ionicons name="add" size={18} color={C.amber} />
                </Pressable>
              </View>
            </View>
          )}
        </Card>

        {/* Clean General Actions */}
        <SectionHeader title="General" />
        <Card padded={false} style={{ marginBottom: 22 }}>
          <SettingsRow
            icon="sparkles-outline"
            iconColor={C.amber}
            title="Run Setup Wizard"
            subtitle="Re-pick markets, starter stocks & coins"
            onPress={() => router.push("/onboarding")}
          />
          <SettingsRow
            icon="refresh-outline"
            iconColor={C.down}
            title="Reset to Defaults"
            subtitle="Restore default Indian watchlist & settings"
            onPress={confirmReset}
            isLast
          />
        </Card>

        <Text style={styles.versionFoot}>Market Grid · v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    color: C.text,
    fontSize: 22,
    letterSpacing: -0.4,
  },
  scroll: { padding: 14, paddingBottom: 36 },
  profileRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  brandEmblemImg: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borderBright,
  },
  profileTitle: { fontFamily: FONTS.bold, color: C.text, fontSize: 18, letterSpacing: -0.3 },
  profileSub: { fontFamily: FONTS.regular, color: C.textSecondary, fontSize: 12, marginTop: 3 },
  cryptoDrawer: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderColor: C.rowDivider,
    backgroundColor: "#0B0F17",
  },
  cryptoDrawerLabel: {
    fontFamily: FONTS.semibold,
    color: C.textSecondary,
    fontSize: 11,
    marginBottom: 8,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: C.panelElevated,
  },
  chipActive: { borderColor: C.amber, backgroundColor: C.amberSoft },
  chipText: { fontFamily: FONTS.monoBold, color: C.textSecondary, fontSize: 11 },
  coinInputRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  coinInput: {
    flex: 1,
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    color: C.text,
    fontFamily: FONTS.regular,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addCoinBtn: {
    width: 40,
    backgroundColor: C.amberSoft,
    borderWidth: 1,
    borderColor: C.amberDim,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  versionFoot: {
    fontFamily: FONTS.regular,
    color: C.textDim,
    fontSize: 11,
    textAlign: "center",
    marginTop: 4,
  },
});
