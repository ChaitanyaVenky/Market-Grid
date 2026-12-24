"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  normalizeSymbol,
  DEFAULT_CRYPTO_COINS,
  DEFAULT_ENABLED_MARKETS,
  DEFAULT_INDIA_SYMBOL,
  DEFAULT_INDIA_WATCHLIST,
  type EnabledMarkets,
} from "@openterminal/shared";

export type WidgetType =
  | "quote"
  | "chart"
  | "watchlist"
  | "news"
  | "heatmap"
  | "screener"
  | "crypto"
  | "macro"
  | "options"
  | "portfolio"
  | "ai"
  | "calendar"
  | "insider"
  | "tv"
  | "recap"
  | "tradelab"
  | "pilot"
  | "alerts"
  | "radar";

export type ViewMode = "focus" | "grid";
export type RightDrawerTab = "tradelab" | "watchlist" | "pilot" | "radar" | "alerts" | "news" | "guide";
export type BottomDrawerTab = "portfolio" | "screener" | "options" | "heatmap" | "insider" | "crypto" | "recap";

export type WidgetInstance = {
  id: string;
  type: WidgetType;
  symbol?: string;
  linked: boolean;
};

export type LayoutItem = { i: string; x: number; y: number; w: number; h: number };

type TerminalState = {
  onboardingDone: boolean;
  onboardingOpen: boolean;
  viewMode: ViewMode;
  rightDrawer: RightDrawerTab | null;
  bottomDrawer: BottomDrawerTab | null;
  activeSymbol: string;
  enabledMarkets: EnabledMarkets;
  selectedCrypto: string[];
  widgets: WidgetInstance[];
  layout: LayoutItem[];
  watchlist: string[];
  commandOpen: boolean;
  setViewMode: (mode: ViewMode) => void;
  setRightDrawer: (tab: RightDrawerTab | null) => void;
  setBottomDrawer: (tab: BottomDrawerTab | null) => void;
  setActiveSymbol: (s: string) => void;
  setCommandOpen: (open: boolean) => void;
  setOnboardingOpen: (open: boolean) => void;
  toggleMarket: (market: "in" | "us" | "eu" | "crypto", value?: boolean) => void;
  toggleCryptoCoin: (coin: string) => void;
  addCryptoCoin: (coin: string) => void;
  completeOnboarding: (payload: {
    enabledMarkets: EnabledMarkets;
    selectedCrypto: string[];
    watchlist: string[];
  }) => void;
  addWidget: (type: WidgetType, symbol?: string) => void;
  removeWidget: (id: string) => void;
  setWidgetSymbol: (id: string, symbol: string) => void;
  toggleLinked: (id: string) => void;
  setLayout: (layout: LayoutItem[]) => void;
  addToWatchlist: (s: string) => void;
  removeFromWatchlist: (s: string) => void;
  resetWorkspace: () => void;
};

const DEFAULT_WIDGETS: WidgetInstance[] = [
  { id: "w-chart", type: "chart", linked: true },
  { id: "w-quote", type: "quote", linked: true },
  { id: "w-watchlist", type: "watchlist", linked: false },
  { id: "w-news", type: "news", linked: true },
  { id: "w-macro", type: "macro", linked: false },
];

const DEFAULT_LAYOUT: LayoutItem[] = [
  { i: "w-chart", x: 0, y: 0, w: 7, h: 12 },
  { i: "w-quote", x: 7, y: 0, w: 5, h: 6 },
  { i: "w-watchlist", x: 7, y: 6, w: 5, h: 6 },
  { i: "w-news", x: 0, y: 12, w: 7, h: 7 },
  { i: "w-macro", x: 7, y: 12, w: 5, h: 7 },
];

const SIZE_BY_TYPE: Record<WidgetType, { w: number; h: number }> = {
  quote: { w: 5, h: 6 },
  chart: { w: 7, h: 12 },
  watchlist: { w: 4, h: 7 },
  news: { w: 5, h: 8 },
  heatmap: { w: 7, h: 10 },
  screener: { w: 12, h: 9 },
  crypto: { w: 6, h: 9 },
  macro: { w: 5, h: 7 },
  options: { w: 12, h: 9 },
  portfolio: { w: 7, h: 8 },
  ai: { w: 5, h: 10 },
  calendar: { w: 12, h: 11 },
  insider: { w: 7, h: 9 },
  tv: { w: 6, h: 11 },
  recap: { w: 5, h: 12 },
  tradelab: { w: 5, h: 12 },
  pilot: { w: 5, h: 11 },
  alerts: { w: 4, h: 8 },
  radar: { w: 5, h: 9 },
};

export const useTerminal = create<TerminalState>()(
  persist(
    (set) => ({
      onboardingDone: false,
      onboardingOpen: false,
      viewMode: "focus",
      rightDrawer: "tradelab",
      bottomDrawer: null,
      activeSymbol: DEFAULT_INDIA_SYMBOL,
      enabledMarkets: DEFAULT_ENABLED_MARKETS,
      selectedCrypto: DEFAULT_CRYPTO_COINS,
      widgets: DEFAULT_WIDGETS,
      layout: DEFAULT_LAYOUT,
      watchlist: DEFAULT_INDIA_WATCHLIST,
      commandOpen: false,
      setViewMode: (viewMode) => set({ viewMode }),
      setRightDrawer: (rightDrawer) => set({ rightDrawer }),
      setBottomDrawer: (bottomDrawer) => set({ bottomDrawer }),
      setActiveSymbol: (s) => {
        const sym = normalizeSymbol(s);
        if (sym) set({ activeSymbol: sym });
      },
      setCommandOpen: (open) => set({ commandOpen: open }),
      setOnboardingOpen: (open) => set({ onboardingOpen: open }),
      toggleMarket: (market, value) =>
        set((st) => {
          const next = {
            ...st.enabledMarkets,
            [market]: value ?? !st.enabledMarkets[market],
          };
          if (!next.in && !next.us && !next.eu && !next.crypto) next.in = true;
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
        set((st) => {
          const hasCryptoWidget = st.widgets.some((w) => w.type === "crypto");
          let nextWidgets = st.widgets;
          let nextLayout = st.layout;
          if (enabledMarkets.crypto && !hasCryptoWidget) {
            const id = "w-crypto";
            const maxY = st.layout.reduce((m, l) => Math.max(m, l.y + l.h), 0);
            nextWidgets = [...st.widgets, { id, type: "crypto", linked: false }];
            nextLayout = [...st.layout, { i: id, x: 0, y: maxY, w: 6, h: 9 }];
          } else if (!enabledMarkets.crypto && hasCryptoWidget) {
            const ids = new Set(st.widgets.filter((w) => w.type === "crypto").map((w) => w.id));
            nextWidgets = st.widgets.filter((w) => !ids.has(w.id));
            nextLayout = st.layout.filter((l) => !ids.has(l.i));
          }
          return {
            onboardingDone: true,
            onboardingOpen: false,
            enabledMarkets,
            selectedCrypto: selectedCrypto.length > 0 ? selectedCrypto : DEFAULT_CRYPTO_COINS,
            watchlist: watchlist.length > 0 ? watchlist : DEFAULT_INDIA_WATCHLIST,
            activeSymbol: watchlist[0] ?? (enabledMarkets.in ? DEFAULT_INDIA_SYMBOL : "AAPL"),
            widgets: nextWidgets,
            layout: nextLayout,
          };
        }),
      addWidget: (type, symbol) =>
        set((st) => {
          const id = `w-${type}-${Date.now()}`;
          const size = SIZE_BY_TYPE[type];
          const maxY = st.layout.reduce((m, l) => Math.max(m, l.y + l.h), 0);
          return {
            widgets: [...st.widgets, { id, type, symbol, linked: !symbol }],
            layout: [...st.layout, { i: id, x: 0, y: maxY, ...size }],
          };
        }),
      removeWidget: (id) =>
        set((st) => ({
          widgets: st.widgets.filter((w) => w.id !== id),
          layout: st.layout.filter((l) => l.i !== id),
        })),
      setWidgetSymbol: (id, symbol) => {
        const sym = normalizeSymbol(symbol);
        if (!sym) return;
        set((st) => ({
          widgets: st.widgets.map((w) => (w.id === id ? { ...w, symbol: sym, linked: false } : w)),
        }));
      },
      toggleLinked: (id) =>
        set((st) => ({
          widgets: st.widgets.map((w) => (w.id === id ? { ...w, linked: !w.linked } : w)),
        })),
      setLayout: (layout) => set({ layout }),
      addToWatchlist: (s) => {
        const sym = normalizeSymbol(s);
        if (!sym) return;
        set((st) => ({
          watchlist: st.watchlist.includes(sym) ? st.watchlist : [...st.watchlist, sym],
        }));
      },
      removeFromWatchlist: (s) => set((st) => ({ watchlist: st.watchlist.filter((x) => x !== s) })),
      resetWorkspace: () =>
        set({
          activeSymbol: DEFAULT_INDIA_SYMBOL,
          watchlist: DEFAULT_INDIA_WATCHLIST,
          widgets: DEFAULT_WIDGETS,
          layout: DEFAULT_LAYOUT,
          onboardingDone: false,
          onboardingOpen: true,
        }),
    }),
    {
      name: "openterminal-india-workspace",
      version: 4,
      migrate: (persisted: unknown) => {
        if (!persisted || typeof persisted !== "object") return {};
        const p = persisted as Record<string, unknown>;
        return {
          ...p,
          viewMode: p.viewMode === "grid" ? "grid" : "focus",
        };
      },
      partialize: (st) => ({
        onboardingDone: st.onboardingDone,
        viewMode: st.viewMode,
        activeSymbol: st.activeSymbol,
        enabledMarkets: st.enabledMarkets,
        selectedCrypto: st.selectedCrypto,
        widgets: st.widgets,
        layout: st.layout,
        watchlist: st.watchlist,
      }),
    }
  )
);

export function useWidgetSymbol(widget: WidgetInstance): string {
  const active = useTerminal((s) => s.activeSymbol);
  return widget.linked ? active : widget.symbol ?? active;
}
