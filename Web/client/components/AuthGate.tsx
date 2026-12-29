"use client";

import { useAuth } from "./AuthProvider";

/** Persistent red warning bar shown at the top whenever the user is browsing without signing in. */
export function GuestWarningBar() {
  const { user, loading, configured, signIn } = useAuth();

  if (!configured || loading || user) return null;

  return (
    <div className="flex items-center justify-between gap-3 px-5 py-2.5 bg-[var(--down-soft)] border-b border-[var(--down)]/40 text-[var(--text)] text-[12.5px] shrink-0 z-20">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-5 h-5 rounded-full bg-[var(--down)]/20 flex items-center justify-center shrink-0">
          <svg
            className="w-3.5 h-3.5 text-[var(--down)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.4}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.3h16.7a1 1 0 00.86-1.44l-7.5-13a1 1 0 00-1.72 0z"
            />
          </svg>
        </span>
        <span className="truncate">
          <strong className="font-semibold text-[var(--down)]">Guest Session:</strong> Watchlist &amp; portfolio changes are{" "}
          <strong className="font-semibold">cleared on reload</strong>. Sign in with Google to save your data permanently.
        </span>
      </div>
      <button
        onClick={signIn}
        className="px-3.5 py-1.5 rounded-lg bg-[var(--down)] hover:opacity-90 text-white font-semibold text-[12px] shrink-0 transition-opacity cursor-pointer"
      >
        Sign in with Google
      </button>
    </div>
  );
}

/** Enterprise-grade page-load welcome & Google Sign-In modal (crisp contrast in both Light and Dark mode). */
export function LoginPromptModal() {
  const { user, loading, configured, promptDismissed, dismissPrompt, signIn, error } = useAuth();

  if (!configured || loading || user || promptDismissed) return null;

  const features = [
    {
      title: "Live Market Feed Cadence",
      desc: "Crypto (BTC, ETH, SOL) streams every 1 second via live WebSocket (0s delay). NSE/BSE & US stocks auto-refresh every 3s from free public feeds (~15m exchange delay).",
    },
    {
      title: "1m–4h Intraday Charts + 5 Signature Themes",
      desc: "Mouse-wheel zoom, vertical price-axis stretch, custom EMA settings (Inputs/Style/Visibility), and native Chrome, Windows & Android intercept notifications.",
    },
    {
      title: "Daily Cloud Sync (Private & Isolated)",
      desc: "Sign in with Google to save your watchlist, alerts, and paper portfolio permanently across Web, Windows & Android.",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-[460px] bg-[var(--panel)] border border-[var(--border-bright)] rounded-2xl overflow-hidden shadow-2xl">
        {/* Top Brand Banner */}
        <div className="px-6 pt-5 pb-4 border-b border-[var(--border)] bg-[var(--panel-2)]">
          <div className="flex items-center gap-3.5">
            <img
              src="/icon-192.png"
              alt="Market Grid"
              className="w-12 h-12 rounded-xl border border-[var(--border-bright)] shadow-sm shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-[19px] font-bold text-[var(--text)] tracking-tight">
                  Market Grid
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-mono text-[10px] font-semibold">
                  v4.0
                </span>
              </div>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                India-First Market Terminal &amp; Quant Trading Desk
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* 3 Clean Feature Highlights */}
          <div className="space-y-3">
            {features.map((f) => (
              <div key={f.title} className="flex items-start gap-3">
                <span className="mt-0.5 w-5 h-5 rounded-full bg-[var(--up-soft)] text-[var(--up)] flex items-center justify-center shrink-0">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
                <div>
                  <div className="text-[13px] font-semibold text-[var(--text)]">{f.title}</div>
                  <div className="text-[12px] text-[var(--text-secondary)] leading-snug">{f.desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* High-Contrast Guest Warning Callout (Light + Dark safe) */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--down-soft)] border border-[var(--down)]/30">
            <svg
              className="w-4 h-4 text-[var(--down)] shrink-0 mt-0.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.3h16.7a1 1 0 00.86-1.44l-7.5-13a1 1 0 00-1.72 0z"
              />
            </svg>
            <p className="text-[12px] text-[var(--text)] leading-relaxed">
              <strong className="font-semibold text-[var(--down)]">Guest sessions are temporary:</strong> Without signing in, your watchlist and portfolio changes are automatically cleared whenever you reload or leave.
            </p>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-[var(--down-soft)] border border-[var(--down)]/30 text-[var(--down)] text-[12px] font-medium">
              {error}
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              onClick={signIn}
              className="w-full py-2.5 px-4 rounded-xl bg-[var(--amber)] hover:bg-[var(--amber-hover)] text-white font-semibold text-[13.5px] flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-sm"
            >
              <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                  <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
                  <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
              </span>
              <span>Continue with Google</span>
            </button>

            <button
              onClick={dismissPrompt}
              className="w-full py-2.5 px-4 rounded-xl bg-[var(--panel-2)] hover:bg-[var(--panel-hover)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] font-medium text-[13px] transition-all cursor-pointer"
            >
              Continue as Guest
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
