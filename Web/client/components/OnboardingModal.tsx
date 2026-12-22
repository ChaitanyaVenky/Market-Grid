"use client";

import { useState } from "react";
import {
  POPULAR_CRYPTO_COINS,
  POPULAR_INDIA_STOCKS,
  POPULAR_US_STOCKS,
  formatDisplaySymbol,
  type EnabledMarkets,
} from "@openterminal/shared";
import { useTerminal } from "../store/terminal";
import { useAuth } from "./AuthProvider";

const CARDS: Array<{
  key: keyof EnabledMarkets;
  badge: string;
  title: string;
  desc: string;
}> = [
  { key: "in", badge: "IN", title: "Indian Stock Market", desc: "NSE & BSE · Nifty 50 · Sensex · ₹ INR" },
  { key: "us", badge: "US", title: "US Equities", desc: "NYSE & Nasdaq · S&P 500 · $ USD" },
  { key: "eu", badge: "EU", title: "European Markets", desc: "LSE · Xetra · Euronext · € EUR" },
  { key: "crypto", badge: "₿", title: "Cryptocurrency", desc: "24/7 Spot · Choose the exact coins you follow" },
];

export default function OnboardingModal() {
  const onboardingDone = useTerminal((s) => s.onboardingDone);
  const onboardingOpen = useTerminal((s) => s.onboardingOpen);
  const setOnboardingOpen = useTerminal((s) => s.setOnboardingOpen);
  const storeMarkets = useTerminal((s) => s.enabledMarkets);
  const storeCrypto = useTerminal((s) => s.selectedCrypto);
  const storeWatchlist = useTerminal((s) => s.watchlist);
  const completeOnboarding = useTerminal((s) => s.completeOnboarding);

  const { user, configured, promptDismissed } = useAuth();
  const visible = (!onboardingDone || onboardingOpen) && (!configured || Boolean(user) || promptDismissed);

  const [step, setStep] = useState<1 | 2>(1);
  const [markets, setMarkets] = useState<EnabledMarkets>({ ...storeMarkets });
  const [coins, setCoins] = useState<string[]>(storeCrypto.length > 0 ? [...storeCrypto] : ["BTC", "ETH", "SOL"]);
  const [customCoin, setCustomCoin] = useState("");
  const [stocks, setStocks] = useState<string[]>([...storeWatchlist]);

  if (!visible) return null;

  const toggleMarket = (key: keyof EnabledMarkets) => {
    setMarkets((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.in && !next.us && !next.eu && !next.crypto) return prev;
      return next;
    });
  };

  const toggleCoin = (sym: string) => {
    setCoins((prev) =>
      prev.includes(sym) ? (prev.length > 1 ? prev.filter((x) => x !== sym) : prev) : [...prev, sym]
    );
  };

  const addCoin = () => {
    const clean = customCoin.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!clean) return;
    if (!coins.includes(clean)) setCoins((prev) => [...prev, clean]);
    setCustomCoin("");
  };

  const toggleStock = (sym: string) => {
    setStocks((prev) => (prev.includes(sym) ? prev.filter((x) => x !== sym) : [...prev, sym]));
  };

  const finish = () => {
    const filtered = stocks.filter((sym) => {
      if (sym.endsWith(".NS") || sym.endsWith(".BO")) return markets.in;
      return markets.us || markets.eu || !markets.in;
    });
    completeOnboarding({
      enabledMarkets: markets,
      selectedCrypto: coins,
      watchlist: filtered.length > 0 ? filtered : markets.in ? ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS"] : ["NVDA", "AAPL", "MSFT"],
    });
    setStep(1);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-xl glass-surface rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 bg-[var(--panel-2)]/80 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <img src="/icon-192.png" alt="Market Grid" className="w-6 h-6 rounded-md border border-[var(--amber)]/30" />
            <span className="font-bold tracking-tight text-sm text-[var(--text)]">Market Grid</span>
            <span className="px-2 py-0.5 text-[10px] rounded-full bg-[var(--amber-soft)] amber font-mono font-semibold">
              PRO DESK
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="dim text-[11px] font-mono">STEP {step} OF 2</span>
            {onboardingDone && (
              <button className="dim hover:text-[var(--text)] text-xs p-1 cursor-pointer" onClick={() => setOnboardingOpen(false)}>
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="p-5 max-h-[70vh] overflow-auto">
          {step === 1 ? (
            <>
              <h2 className="text-lg font-bold mb-1">Build Your Market Desk</h2>
              <p className="dim text-xs mb-4">
                Select only the markets you want to track. Unselected markets stay hidden so your
                workspace remains focused and clean.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CARDS.map((card) => {
                  const active = markets[card.key];
                  return (
                    <button
                      key={card.key}
                      onClick={() => toggleMarket(card.key)}
                      className={`text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                        active
                          ? "border-[var(--amber)] bg-[rgba(245,166,35,0.1)]"
                          : "border-[var(--border)] bg-[var(--panel-2)] hover:border-[#334155]"
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                          active ? "bg-[var(--amber)] text-white" : "bg-[var(--panel)] text-[var(--text-dim)]"
                        }`}
                      >
                        {card.badge}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-xs flex items-center gap-1.5">
                          {card.title}
                          {card.key === "in" && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-[rgba(0,208,156,0.15)] up">
                              INDIA FIRST
                            </span>
                          )}
                        </div>
                        <div className="dim text-[11px] mt-0.5">{card.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-bold mb-1">Personalize Your Feed</h2>
              <p className="dim text-xs mb-4">
                Choose your starter instruments and exact cryptocurrencies to follow on your dashboard.
              </p>

              {markets.crypto && (
                <div className="mb-4 p-3.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
                  <div className="amber text-[10px] font-bold uppercase tracking-wider mb-1">
                    Which Cryptocurrencies Do You Follow? ({coins.length} selected)
                  </div>
                  <div className="flex flex-wrap gap-1.5 my-2.5">
                    {POPULAR_CRYPTO_COINS.map((c) => {
                      const active = coins.includes(c.symbol);
                      return (
                        <button
                          key={c.symbol}
                          onClick={() => toggleCoin(c.symbol)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
                            active
                              ? "border-[var(--amber)] bg-[rgba(245,166,35,0.16)] amber"
                              : "border-[var(--border)] bg-[var(--panel)] dim"
                          }`}
                        >
                          {c.symbol}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <input
                      className="flex-1"
                      value={customCoin}
                      onChange={(e) => setCustomCoin(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && addCoin()}
                      placeholder="Add custom coin (e.g. ARB, NEAR, UNI)…"
                    />
                    <button className="term-btn active" onClick={addCoin}>
                      + Add Coin
                    </button>
                  </div>
                </div>
              )}

              {markets.in && (
                <div className="mb-4 p-3.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
                  <div className="amber text-[10px] font-bold uppercase tracking-wider mb-2">
                    Indian Blue Chips (NSE)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_INDIA_STOCKS.map((s) => {
                      const active = stocks.includes(s.symbol);
                      return (
                        <button
                          key={s.symbol}
                          onClick={() => toggleStock(s.symbol)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                            active
                              ? "border-[var(--amber)] bg-[rgba(245,166,35,0.16)] amber"
                              : "border-[var(--border)] bg-[var(--panel)] dim"
                          }`}
                        >
                          {formatDisplaySymbol(s.symbol)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {markets.us && (
                <div className="p-3.5 rounded-xl bg-[var(--panel-2)] border border-[var(--border)]">
                  <div className="amber text-[10px] font-bold uppercase tracking-wider mb-2">
                    US Equities
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_US_STOCKS.map((s) => {
                      const active = stocks.includes(s.symbol);
                      return (
                        <button
                          key={s.symbol}
                          onClick={() => toggleStock(s.symbol)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                            active
                              ? "border-[var(--amber)] bg-[rgba(245,166,35,0.16)] amber"
                              : "border-[var(--border)] bg-[var(--panel)] dim"
                          }`}
                        >
                          {s.symbol}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[var(--panel-2)] border-t border-[var(--border)]">
          {step === 2 ? (
            <button className="term-btn" onClick={() => setStep(1)}>
              ← Back
            </button>
          ) : (
            <span className="dim text-[11px]">You can change this anytime from the top bar.</span>
          )}
          <button
            onClick={() => (step === 1 ? setStep(2) : finish())}
            className="px-5 py-2 rounded-lg bg-[var(--amber)] hover:bg-[var(--amber-hover)] text-white font-semibold text-xs tracking-wide cursor-pointer transition-colors"
          >
            {step === 1 ? "Next: Personalize Feed →" : "Launch My Terminal →"}
          </button>
        </div>
      </div>
    </div>
  );
}
