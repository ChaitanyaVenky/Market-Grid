/**
 * Sovereign Obsidian & Molten Gold — Unified Terminal Theme (Web + Android).
 * Combines clean modern sans-serif UI typography with crisp tabular monospace
 * figures for prices, % pills, tickers, and live timestamps.
 */
export const TERMINAL_THEME = {
  colors: {
    bg: "#06080C",
    panel: "#0E131B",
    panelElevated: "#141B26",
    panelGlass: "#111824",
    border: "#1F293A",
    borderBright: "#2D3B52",
    rowDivider: "#161E2B",
    rowHover: "#182232",
    selectedBg: "#241D10",
    amber: "#F5A623",
    amberSoft: "rgba(245, 166, 35, 0.16)",
    amberDim: "#B87A14",
    up: "#00D09C",
    upSoft: "rgba(0, 208, 156, 0.14)",
    down: "#FF4D5E",
    downSoft: "rgba(255, 77, 94, 0.14)",
    accentBlue: "#38BDF8",
    accentPurple: "#A78BFA",
    text: "#F3F5F8",
    textSecondary: "#94A3B8",
    textDim: "#64748B",
    flashWhite: "rgba(245, 166, 35, 0.28)",
  },
  typography: {
    sansWeb: '"Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    monoWeb: '"JetBrains Mono", "SF Mono", "Menlo", "Consolas", monospace',
    sansAndroid: "sans-serif",
    sansMediumAndroid: "sans-serif-medium",
    monoAndroid: "monospace",
    sansIOS: "System",
    monoIOS: "Menlo",
  },
  layout: {
    borderWidth: 1,
    radius: 12,
    radiusSm: 8,
    radiusPill: 999,
  },
} as const;

export type TerminalTheme = typeof TERMINAL_THEME;
