import React, { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { TERMINAL_THEME } from "../src/shared";
import { pullWatchlistFromCloud, saveGoogleUser } from "../src/lib/googleAuth";
import { useMobileTerminal } from "../src/store/terminal";

const C = TERMINAL_THEME.colors;

/** Deep-link callback route (`marketgrid://auth`) invoked after Google Sign-In in the system browser. */
export default function AuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    uid?: string;
    email?: string;
    name?: string;
    photo?: string;
    idToken?: string;
  }>();

  useEffect(() => {
    (async () => {
      if (params.uid && params.idToken) {
        const user = {
          uid: String(params.uid),
          email: String(params.email ?? ""),
          name: String(params.name ?? ""),
          photo: String(params.photo ?? ""),
          idToken: String(params.idToken),
        };
        await saveGoogleUser(user);
        const cloudWatchlist = await pullWatchlistFromCloud(user);
        if (cloudWatchlist && cloudWatchlist.length > 0) {
          useMobileTerminal.setState({ watchlist: cloudWatchlist });
        }
      }
      router.replace("/(tabs)/settings");
    })();
  }, [params.uid, params.idToken, params.email, params.name, params.photo, router]);

  return (
    <View style={styles.root}>
      <ActivityIndicator size="large" color={C.amber} />
      <Text style={styles.text}>Signing you in &amp; syncing with Market Grid Cloud…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  text: {
    color: C.textSecondary,
    fontSize: 14,
    textAlign: "center",
  },
});
