"use client";

import { useEffect, useState } from "react";
import { useTerminal } from "../store/terminal";
import { useAuth } from "./AuthProvider";

type TourStep = {
  id: string;
  selector?: string;
  title: string;
  whereToClick: string;
  whatYouGet: string;
  action?: () => void;
};

const TOUR_STORAGE_KEY = "marketgrid_tour_seen_v40";

export default function GuidedTour() {
  const { user, promptDismissed } = useAuth();
  const viewMode = useTerminal((s) => s.viewMode);
  const setViewMode = useTerminal((s) => s.setViewMode);
  const setRightDrawer = useTerminal((s) => s.setRightDrawer);
  const setBottomDrawer = useTerminal((s) => s.setBottomDrawer);

  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  const steps: TourStep[] = [
    {
      id: "welcome",
      title: "Welcome to Market Grid v4.0",
      whereToClick: "Follow this quick guide (reopen anytime via '? Guide' in the top bar).",
      whatYouGet:
        "New in v4.0: 1s/1m/5m/15m/30m/1h/4h intraday timeframes, mouse-wheel & price-axis stretch zoom, full 3-tab EMA/Indicator Settings, native Chrome/Windows/Android EMA-intercept notifications, and 5 signature UI themes!",
    },
    {
      id: "search",
      selector: '[data-tour="search-bar"]',
      title: "1. Instant Global Search (⌘K)",
      whereToClick: "Click the top search bar (or press Ctrl+K / ⌘K).",
      whatYouGet:
        "Switch instantly to any NSE/BSE stock (RELIANCE, TCS, NIFTY 50), US stock (AAPL, NVDA), or 24×7 Crypto (BTC-USD, ETH-USD with 1-second live WebSocket streaming).",
    },
    {
      id: "modes",
      selector: '[data-tour="view-toggle"]',
      title: "2. Focus Chart vs Multi-Panel Grid",
      whereToClick: "Click 'Focus' for a full-bleed chart workspace or 'Grid' for draggable multi-widget panels.",
      whatYouGet:
        "Focus mode maximizes your chart canvas with slide-out tool drawers; Grid mode lets you arrange multiple charts, watchlists, news, and screeners side by side.",
      action: () => setViewMode("focus"),
    },
    {
      id: "indicators",
      selector: '[data-tour="chart-toolbar"]',
      title: "3. 1m–4h Intraday Chart, Wheel Zoom & EMA Settings (⚙)",
      whereToClick: "Pick 1m, 5m, 15m, 30m, 1h, 4h on the toolbar, scroll mouse wheel on chart or right price axis, and click ⚙ on EMA in the legend.",
      whatYouGet:
        "Elongate down to every minute/second bar, stretch vertical price limits, add multiple custom EMAs (Inputs, Color, Line Pattern, Offset), or draw horizontal alert lines.",
    },
    {
      id: "tradelab",
      selector: '[data-tour="rail-tradelab"]',
      title: "4. Trade Lab · 10k Time Machine & 2-Line Backtest",
      whereToClick: "Click the top bar-chart icon on the Right Icon Rail (or 'Trade Lab' in the top bar).",
      whatYouGet:
        "Entry Rule Watcher (TRIGGERED/WAITING), 10,000-replay Monte Carlo odds, 2-Line PDH/PDL Strategy Backtester with spread/slippage friction, Budget Position Sizer, PASS/BLOCK Risk Check, Explicit Paper Order Confirmation, and 1-click Stop/Target Alerts.",
      action: () => {
        setViewMode("focus");
        setRightDrawer("tradelab");
      },
    },
    {
      id: "radar",
      selector: '[data-tour="rail-radar"]',
      title: "5. Setup Radar Scanner",
      whereToClick: "Click the clock/radar icon on the Right Icon Rail.",
      whatYouGet:
        "Automatically scans 500 NSE & US stocks for BREAKOUT, MOMENTUM, OVERSOLD, and PULLBACK setups with 0–100 scores. Click any result to open it on the chart.",
      action: () => {
        setViewMode("focus");
        setRightDrawer("radar");
      },
    },
    {
      id: "pilot",
      selector: '[data-tour="rail-pilot"]',
      title: "6. Trade Pilot & Earnings Analyst",
      whereToClick: "Click the lightbulb icon on the Right Icon Rail.",
      whatYouGet:
        "Get plain-English Chart Briefs, Key Levels & FVG zones, 2R Trade Plans, and live SEC EDGAR Quarterly Earnings & Fundamentals reports (plus optional Local GPU Ollama AI).",
      action: () => {
        setViewMode("focus");
        setRightDrawer("pilot");
      },
    },
    {
      id: "alerts",
      selector: '[data-tour="rail-alerts"]',
      title: "7. Smart EMA Intercept & Price Notifications",
      whereToClick: "Click the bell icon on the Right Icon Rail (or Top Bar) and click 'Allow' to enable OS notifications.",
      whatYouGet:
        "Get Chrome browser, Windows Desktop Toast, and Android notifications + audio chimes when price touches/crosses your custom EMA, VWAP, SuperTrend, Bollinger, S/R, PDH/PDL, or target price.",
      action: () => {
        setViewMode("focus");
        setRightDrawer("alerts");
      },
    },
    {
      id: "bottom",
      selector: '[data-tour="bottom-bar"]',
      title: "8. Bottom Desk: Paper Portfolio, Screener, F&O & Congress",
      whereToClick: "Click any tab on the bottom bar (Paper Trading, NSE Screener, F&O Options, Sector Heatmap, Insider & Congress).",
      whatYouGet:
        "Expands a full desk drawer for live P&L Paper Trading, NSE Screener, F&O Option Chains, Sector Heatmaps, and official US House Clerk Congress PTR & SEC Form 4 filings.",
      action: () => {
        setViewMode("focus");
        setRightDrawer("tradelab");
        setBottomDrawer("insider");
      },
    },
  ];

  // Auto-open once per device after login/guest gate is dismissed
  useEffect(() => {
    if (!user && !promptDismissed) return;
    try {
      if (localStorage.getItem(TOUR_STORAGE_KEY) === "1") return;
    } catch {
      // ignore
    }
    const t = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(t);
  }, [user, promptDismissed]);

  // Listen for manual reopen from TopBar "Guide" button
  useEffect(() => {
    const onOpen = () => {
      setStepIdx(0);
      setOpen(true);
    };
    window.addEventListener("mg-open-tour", onOpen);
    return () => window.removeEventListener("mg-open-tour", onOpen);
  }, []);

  const current = steps[stepIdx]!;

  useEffect(() => {
    if (!open) {
      setRect(null);
      return;
    }
    if (current.action) current.action();
    const updateRect = () => {
      if (!current.selector) {
        setRect(null);
        return;
      }
      const el = document.querySelector(current.selector) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top - 4, left: r.left - 4, width: r.width + 8, height: r.height + 8 });
    };
    const t = setTimeout(updateRect, 120);
    window.addEventListener("resize", updateRect);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", updateRect);
    };
  }, [open, stepIdx, viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const finish = () => {
    setOpen(false);
    setBottomDrawer(null);
    setRightDrawer("tradelab");
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-[100] pointer-events-none">
      {/* Subtle dim backdrop */}
      <div className="absolute inset-0 bg-black/45 pointer-events-auto" onClick={finish} />

      {/* Glowing Mint-Teal Spotlight Ring around the target control */}
      {rect && (
        <div
          className="absolute rounded-xl border-2 border-[#14B8A6] shadow-[0_0_0_4px_rgba(20,184,166,0.28),0_0_24px_rgba(20,184,166,0.45)] transition-all duration-200 pointer-events-none z-10"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}

      {/* Floating Tour Guide Card */}
      <div className="pointer-events-auto fixed bottom-12 left-1/2 -translate-x-1/2 z-20 w-[92vw] max-w-[460px] rounded-2xl bg-[var(--panel)] border border-[var(--amber)]/50 shadow-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-mono text-[10.5px] font-bold">
            INTERACTIVE GUIDE · {stepIdx + 1} / {steps.length}
          </span>
          <button
            onClick={finish}
            className="text-[11.5px] text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          >
            Skip Tour ✕
          </button>
        </div>

        <h3 className="font-display font-bold text-[16px] text-[var(--text)] leading-snug">
          {current.title}
        </h3>

        <div className="space-y-2 text-[12.5px]">
          <div className="p-2.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
            <div className="text-[10px] font-mono uppercase font-bold text-[var(--amber)] mb-0.5">
              Where to Click
            </div>
            <div className="text-[var(--text)] leading-relaxed">{current.whereToClick}</div>
          </div>

          <div className="p-2.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
            <div className="text-[10px] font-mono uppercase font-bold text-[var(--up)] mb-0.5">
              What You Get
            </div>
            <div className="text-[var(--text-secondary)] leading-relaxed">{current.whatYouGet}</div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            disabled={stepIdx === 0}
            className="px-3 py-1.5 rounded-lg bg-[var(--panel-2)] border border-[var(--border)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] disabled:opacity-40 cursor-pointer"
          >
            ← Back
          </button>

          <div className="flex gap-1">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === stepIdx ? "w-5 bg-[var(--amber)]" : "w-1.5 bg-[var(--border-bright)]"
                }`}
              />
            ))}
          </div>

          {stepIdx < steps.length - 1 ? (
            <button
              onClick={() => setStepIdx((i) => i + 1)}
              className="px-4 py-1.5 rounded-lg bg-[var(--amber)] hover:bg-[var(--amber-hover)] text-white text-[12px] font-semibold cursor-pointer"
            >
              Next →
            </button>
          ) : (
            <button
              onClick={finish}
              className="px-4 py-1.5 rounded-lg bg-[var(--up)] text-white text-[12px] font-semibold cursor-pointer"
            >
              Start Trading ✓
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
