"use client";

import { useAuth } from "./AuthProvider";

/** Persistent red warning bar shown at the top whenever the user is browsing without signing in. */
export function GuestWarningBar() {
  const { user, loading, configured, signIn } = useAuth();

  if (!configured || loading || user) return null;

  return (
    <div className="flex items-center justify-between gap-3 px-5 py-2.5 bg-[#EF4444]/15 border-b border-[#EF4444]/40 text-[var(--text)] text-[12.5px] shrink-0 z-20">
      <div className="flex items-center gap-2.5 min-w-0">
        <svg
          className="w-4 h-4 text-[#EF4444] shrink-0"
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
        <span className="truncate">
          <strong className="font-semibold text-[#EF4444]">Not signed in:</strong> Your watchlist, desk settings, and portfolio changes will be{" "}
          <strong className="font-semibold">cleared when you reload or leave</strong>. Sign in with Google to save your data every day.
        </span>
      </div>
      <button
        onClick={signIn}
        className="px-3.5 py-1.5 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white font-semibold text-[12px] shrink-0 transition-colors cursor-pointer"
      >
        Sign in with Google
      </button>
    </div>
  );
}

/** Page-load modal asking unauthenticated visitors whether they want to sign in with Google or continue as a temporary guest. */
export function LoginPromptModal() {
  const { user, loading, configured, promptDismissed, dismissPrompt, signIn, error } = useAuth();

  if (!configured || loading || user || promptDismissed) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 pt-6 pb-4 text-center border-b border-[var(--border)] bg-[var(--panel-2)]/60">
          <img
            src="/icon-192.png"
            alt="Market Grid"
            className="w-12 h-12 rounded-xl mx-auto mb-3 border border-[var(--amber)]/40 shadow-md"
          />
          <h2 className="text-lg font-bold text-[var(--text)] tracking-tight">
            Welcome to Market Grid
          </h2>
          <p className="text-[12.5px] text-[var(--text-secondary)] mt-1 leading-relaxed">
            Sign in with your Google account to save your Watchlist, Portfolio trades, and Market Desk layout and access them every day.
          </p>
        </div>

        <div className="p-6 space-y-3.5">
          <div className="p-3 rounded-xl bg-[#FF5266]/10 border border-[#FF5266]/30 text-[11.5px] text-[#FFD6DC] leading-relaxed">
            <strong className="text-[#FF5266]">Guest Notice:</strong> If you continue without signing in, any portfolio trades or customizations you make will be automatically cleared when you reload or revisit the site.
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-[var(--down-soft)] text-[var(--down)] text-[11.5px]">
              {error}
            </div>
          )}

          <button
            onClick={signIn}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--amber)] hover:bg-[var(--amber-hover)] text-white font-semibold text-[13.5px] flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-sm"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="#ffffff" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#ffffff" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
              <path fill="#ffffff" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
              <path fill="#ffffff" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
            <span>Sign in with Google (Save My Data)</span>
          </button>

          <button
            onClick={dismissPrompt}
            className="w-full py-2 px-4 rounded-xl bg-[var(--panel-2)] hover:bg-[var(--panel-hover)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] font-semibold text-[12.5px] transition-all cursor-pointer"
          >
            Continue as Guest (Temporary Session)
          </button>
        </div>
      </div>
    </div>
  );
}
