/**
 * Market Grid — Obsidian Glass & Molten Gold Unified Design System (Web + Android).
 * Pairs Plus Jakarta Sans for readable UI headings with tabular JetBrains Mono
 * figures for live prices, percentage pills, tickers, and timestamps.
 */
export const TERMINAL_THEME = {
  colors: {
    bg: "#0A0D14",
    panel: "#111520",
    panelElevated: "#171C2B",
    panelGlass: "rgba(17, 21, 32, 0.90)",
    border: "#22293A",
    borderBright: "#33405C",
    rowDivider: "#1B2232",
    rowHover: "#1E2538",
    selectedBg: "rgba(20, 184, 166, 0.14)",
    amber: "#14B8A6",
    amberSoft: "rgba(20, 184, 166, 0.14)",
    amberDim: "#0F766E",
    up: "#10B981",
    upSoft: "rgba(16, 185, 129, 0.14)",
    down: "#EF4444",
    downSoft: "rgba(239, 68, 68, 0.14)",
    accentBlue: "#38BDF8",
    accentPurple: "#A78BFA",
    text: "#F8FAFC",
    textSecondary: "#94A3B8",
    textDim: "#64748B",
    flashWhite: "rgba(20, 184, 166, 0.24)",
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
    radius: 14,
    radiusSm: 8,
    radiusPill: 999,
  },
} as const;

export type TerminalTheme = typeof TERMINAL_THEME;
