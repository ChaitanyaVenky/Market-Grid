"use client";

import { useState } from "react";
import { signInWithGoogle } from "../../lib/firebase";

export default function MobileAuthPage() {
  const [status, setStatus] = useState<"idle" | "signing-in" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setStatus("signing-in");
    setError(null);
    try {
      const user = await signInWithGoogle();
      if (!user) throw new Error("Sign-in cancelled");
      const idToken = await user.getIdToken(true);
      const params = new URLSearchParams({
        uid: user.uid,
        email: user.email ?? "",
        name: user.displayName ?? "",
        photo: user.photoURL ?? "",
        idToken,
      });
      const url = `marketgrid://auth?${params.toString()}`;
      setDeepLink(url);
      setStatus("done");
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Sign-In failed");
      setStatus("error");
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-[var(--panel)] border border-[var(--border)] rounded-2xl p-6 text-center space-y-4">
        <img
          src="/icon-192.png"
          alt="Market Grid"
          className="w-14 h-14 rounded-2xl mx-auto border border-[var(--border-bright)]"
        />
        <div>
          <h1 className="font-display text-xl font-bold">Market Grid Mobile Sign-In</h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            Sign in with your Google account to sync your Watchlist &amp; Portfolio with the Android app.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[var(--down-soft)] text-[var(--down)] text-xs">
            {error}
          </div>
        )}

        {status === "done" && deepLink ? (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[var(--up-soft)] text-[var(--up)] text-xs font-semibold">
              Signed in! Returning you to the Market Grid app…
            </div>
            <a
              href={deepLink}
              className="block w-full py-2.5 px-4 rounded-xl bg-[var(--amber)] text-white font-semibold text-sm"
            >
              Open Market Grid App
            </a>
          </div>
        ) : (
          <button
            onClick={handleGoogleSignIn}
            disabled={status === "signing-in"}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--amber)] hover:bg-[var(--amber-hover)] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
          >
            {status === "signing-in" ? "Signing in…" : "Continue with Google"}
          </button>
        )}
      </div>
    </div>
  );
}
