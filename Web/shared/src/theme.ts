/**
 * Market Grid — Obsidian Glass & Molten Gold Unified Design System (Web + Android).
 * Pairs Plus Jakarta Sans for readable UI headings with tabular JetBrains Mono
 * figures for live prices, percentage pills, tickers, and timestamps.
 */
export const TERMINAL_THEME = {
  colors: {
    bg: "#080B12",
    panel: "#101622",
    panelElevated: "#151D2E",
    panelGlass: "rgba(16, 22, 34, 0.85)",
    border: "#1E293B",
    borderBright: "#334155",
    rowDivider: "#172030",
    rowHover: "#1B253A",
    selectedBg: "rgba(245, 176, 65, 0.12)",
    amber: "#F5B041",
    amberSoft: "rgba(245, 176, 65, 0.14)",
    amberDim: "#C78A28",
    up: "#10E3A0",
    upSoft: "rgba(16, 227, 160, 0.14)",
    down: "#FF5266",
    downSoft: "rgba(255, 82, 102, 0.14)",
    accentBlue: "#38BDF8",
    accentPurple: "#A78BFA",
    text: "#F8FAFC",
    textSecondary: "#94A3B8",
    textDim: "#64748B",
    flashWhite: "rgba(245, 176, 65, 0.28)",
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
