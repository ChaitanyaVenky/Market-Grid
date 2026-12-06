import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider, keepPreviousData } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import { TERMINAL_THEME, symbolsParam } from "../src/shared";
import { FONTS } from "../src/lib/fonts";
import { apiGet } from "../src/lib/api";
import { useMobileTerminal } from "../src/store/terminal";

const C = TERMINAL_THEME.colors;

function BackgroundPreloader({ qc }: { qc: QueryClient }) {
  const watchlist = useMobileTerminal((s) => s.watchlist);
  const selectedCrypto = useMobileTerminal((s) => s.selectedCrypto);

  useEffect(() => {
    // Silently warm core queries in background on app start so screens show instant data without loaders
    qc.prefetchQuery({ queryKey: ["macro", "in"], queryFn: () => apiGet("/api/macro?region=in") });
    qc.prefetchQuery({ queryKey: ["recap", "in"], queryFn: () => apiGet("/api/recap?market=in") });
    qc.prefetchQuery({
      queryKey: ["screener", "market=in&sort=marketCap&dir=desc"],
      queryFn: () => apiGet("/api/screener?market=in&sort=marketCap&dir=desc"),
    });
    if (watchlist.length > 0) {
      qc.prefetchQuery({
        queryKey: ["watchlist", "equities", watchlist.join(",")],
        queryFn: () => apiGet(`/api/quotes?symbols=${symbolsParam(watchlist)}`),
      });
    }
    if (selectedCrypto.length > 0) {
      qc.prefetchQuery({
        queryKey: ["crypto-selected", selectedCrypto.join(",")],
        queryFn: () => apiGet(`/api/quotes?symbols=${symbolsParam(selectedCrypto)}`),
      });
    }
  }, [qc, watchlist.join(","), selectedCrypto.join(",")]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 15_000,
            gcTime: 10 * 60_000,
            placeholderData: keepPreviousData,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator color={C.amber} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={qc}>
        <BackgroundPreloader qc={qc} />
        <StatusBar style="light" backgroundColor={C.bg} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.bg },
            headerShadowVisible: false,
            headerTintColor: C.amber,
            headerTitleStyle: {
              fontFamily: FONTS.semibold,
              fontSize: 16,
              color: C.text,
            },
            contentStyle: { backgroundColor: C.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen
            name="search"
            options={{
              headerShown: false,
              presentation: "modal",
            }}
          />
          <Stack.Screen
            name="symbol/[ticker]"
            options={{
              headerShown: false,
            }}
          />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
