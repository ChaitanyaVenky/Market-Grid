import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DEFAULT_CRYPTO_COINS,
  DEFAULT_ENABLED_MARKETS,
  DEFAULT_INDIA_SYMBOL,
  DEFAULT_INDIA_WATCHLIST,
  isCryptoSymbol,
  normalizeSymbol,
  type EnabledMarkets,
} from "../shared";

type MobileTerminalState = {
  hydrated: boolean;
  onboardingDone: boolean;
  activeSymbol: string;
  watchlist: string[];
  enabledMarkets: EnabledMarkets;
  selectedCrypto: string[];
  apiBaseUrl: string;
  apiKey: string;
  setHydrated: () => void;
  setActiveSymbol: (s: string) => void;
  addToWatchlist: (s: string) => void;
  removeFromWatchlist: (s: string) => void;
  toggleMarket: (market: "in" | "us" | "eu" | "crypto", value?: boolean) => void;
  toggleCryptoCoin: (coin: string) => void;
  addCryptoCoin: (coin: string) => void;
  completeOnboarding: (payload: {
    enabledMarkets: EnabledMarkets;
    selectedCrypto: string[];
    watchlist: string[];
  }) => void;
  reopenOnboarding: () => void;
  setApiBaseUrl: (url: string) => void;
  setApiKey: (key: string) => void;
  resetDefaults: () => void;
};

const DEFAULT_API_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || "http://192.168.0.5:4000";

export const useMobileTerminal = create<MobileTerminalState>()(
  persist(
    (set) => ({
      hydrated: false,
      onboardingDone: false,
      activeSymbol: DEFAULT_INDIA_SYMBOL,
      watchlist: DEFAULT_INDIA_WATCHLIST,
      enabledMarkets: DEFAULT_ENABLED_MARKETS,
      selectedCrypto: DEFAULT_CRYPTO_COINS,
      apiBaseUrl: DEFAULT_API_URL,
      apiKey: process.env.EXPO_PUBLIC_API_KEY?.trim() || "",
      setHydrated: () => set({ hydrated: true }),
      setActiveSymbol: (s) => {
        const sym = normalizeSymbol(s);
        if (sym) set({ activeSymbol: sym });
      },
      addToWatchlist: (s) => {
        const sym = normalizeSymbol(s);
        if (!sym) return;
        set((st) => {
          if (isCryptoSymbol(sym)) {
            return {
              selectedCrypto: st.selectedCrypto.includes(sym)
                ? st.selectedCrypto
                : [...st.selectedCrypto, sym],
              watchlist: st.watchlist.includes(sym) ? st.watchlist : [...st.watchlist, sym],
            };
          }
          return {
            watchlist: st.watchlist.includes(sym) ? st.watchlist : [...st.watchlist, sym],
          };
        });
      },
      removeFromWatchlist: (s) =>
        set((st) => ({
          watchlist: st.watchlist.filter((x) => x !== s),
          selectedCrypto:
            isCryptoSymbol(s) && st.selectedCrypto.length > 1
              ? st.selectedCrypto.filter((x) => x !== s)
              : st.selectedCrypto,
        })),
      toggleMarket: (market, value) =>
        set((st) => {
          const next = {
            ...st.enabledMarkets,
            [market]: value ?? !st.enabledMarkets[market],
          };
          // Ensure at least one market remains selected
          if (!next.in && !next.us && !next.eu && !next.crypto) {
            next.in = true;
          }
          return { enabledMarkets: next };
        }),
      toggleCryptoCoin: (coin) => {
        const c = coin.trim().toUpperCase();
        if (!c) return;
        set((st) => {
          const exists = st.selectedCrypto.includes(c);
          if (exists && st.selectedCrypto.length <= 1) return st;
          return {
            selectedCrypto: exists
              ? st.selectedCrypto.filter((x) => x !== c)
              : [...st.selectedCrypto, c],
          };
        });
      },
      addCryptoCoin: (coin) => {
        const c = coin.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!c) return;
        set((st) => ({
          selectedCrypto: st.selectedCrypto.includes(c)
            ? st.selectedCrypto
            : [...st.selectedCrypto, c],
        }));
      },
      completeOnboarding: ({ enabledMarkets, selectedCrypto, watchlist }) =>
        set({
          onboardingDone: true,
          enabledMarkets,
          selectedCrypto: selectedCrypto.length > 0 ? selectedCrypto : DEFAULT_CRYPTO_COINS,
          watchlist: watchlist.length > 0 ? watchlist : DEFAULT_INDIA_WATCHLIST,
          activeSymbol: watchlist[0] ?? (enabledMarkets.in ? DEFAULT_INDIA_SYMBOL : "AAPL"),
        }),
      reopenOnboarding: () => set({ onboardingDone: false }),
      setApiBaseUrl: (url) => set({ apiBaseUrl: url.trim() || DEFAULT_API_URL }),
      setApiKey: (key) => set({ apiKey: key.trim() }),
      resetDefaults: () =>
        set({
          onboardingDone: false,
          activeSymbol: DEFAULT_INDIA_SYMBOL,
          watchlist: DEFAULT_INDIA_WATCHLIST,
          enabledMarkets: DEFAULT_ENABLED_MARKETS,
          selectedCrypto: DEFAULT_CRYPTO_COINS,
        }),
    }),
    {
      name: "marketgrid-android-v3",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (st) => ({
        onboardingDone: st.onboardingDone,
        activeSymbol: st.activeSymbol,
        watchlist: st.watchlist,
        enabledMarkets: st.enabledMarkets,
        selectedCrypto: st.selectedCrypto,
        apiBaseUrl: st.apiBaseUrl,
        apiKey: st.apiKey,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
    }
  )
);
