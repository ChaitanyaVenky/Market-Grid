"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import {
  getFirebaseAuth,
  getFirebaseDb,
  isFirebaseConfigured,
  signInWithGoogle,
  signOutUser,
  type User,
} from "../lib/firebase";
import { useTerminal } from "../store/terminal";
import { clearGuestTransactions } from "../lib/cloudPortfolio";
import { clearGuestAlerts } from "../lib/cloudAlerts";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  syncing: boolean;
  configured: boolean;
  promptDismissed: boolean;
  dismissPrompt: () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  error: string | null;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  syncing: false,
  configured: false,
  promptDismissed: true,
  dismissPrompt: () => {},
  signIn: async () => {},
  signOut: async () => {},
  error: null,
});

export function useAuth() {
  return useContext(AuthContext);
}

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(configured);
  const [syncing, setSyncing] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(!configured);
  const [error, setError] = useState<string | null>(null);
  const hydratingFromCloud = useRef(false);
  const clearedGuestOnLoad = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Subscribe to Firebase Auth state on page load
  useEffect(() => {
    if (!configured) {
      setLoading(false);
      setPromptDismissed(true);
      return;
    }
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      setPromptDismissed(true);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setLoading(false);
      setError(null);

      // If not signed in on page load, wipe any temporary guest data so unauthenticated data never persists
      if (!nextUser) {
        if (!clearedGuestOnLoad.current) {
          clearedGuestOnLoad.current = true;
          clearGuestTransactions();
          clearGuestAlerts();
          if (typeof window !== "undefined") {
            window.localStorage.removeItem("openterminal-india-workspace");
          }
          useTerminal.setState({ onboardingDone: true, onboardingOpen: false });
        }
        return;
      }

      // Signed-in user: dismiss login prompt and hydrate their personal saved workspace from Firestore
      setPromptDismissed(true);
      const db = getFirebaseDb();
      if (!db) return;

      setSyncing(true);
      try {
        const userRef = doc(db, "users", nextUser.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          const data = snap.data();
          hydratingFromCloud.current = true;
          useTerminal.setState((prev) => ({
            watchlist:
              Array.isArray(data.watchlist) && data.watchlist.length > 0
                ? data.watchlist
                : prev.watchlist,
            enabledMarkets:
              data.enabledMarkets && typeof data.enabledMarkets === "object"
                ? { ...prev.enabledMarkets, ...data.enabledMarkets }
                : prev.enabledMarkets,
            selectedCrypto:
              Array.isArray(data.selectedCrypto) && data.selectedCrypto.length > 0
                ? data.selectedCrypto
                : prev.selectedCrypto,
            activeSymbol:
              typeof data.activeSymbol === "string" && data.activeSymbol
                ? data.activeSymbol
                : prev.activeSymbol,
            onboardingDone:
              typeof data.onboardingDone === "boolean"
                ? data.onboardingDone
                : true,
          }));
          setTimeout(() => {
            hydratingFromCloud.current = false;
          }, 150);
        } else {
          // First login: seed cloud profile with current workspace preferences
          const st = useTerminal.getState();
          await setDoc(userRef, {
            email: nextUser.email ?? "",
            displayName: nextUser.displayName ?? "",
            photoURL: nextUser.photoURL ?? "",
            watchlist: st.watchlist.slice(0, 100),
            enabledMarkets: st.enabledMarkets,
            selectedCrypto: st.selectedCrypto.slice(0, 50),
            activeSymbol: st.activeSymbol,
            onboardingDone: true,
            updatedAt: Date.now(),
          });
        }
      } catch (err) {
        console.error("[AuthProvider] Firestore hydrate error:", err);
      } finally {
        setSyncing(false);
      }
    });

    return () => unsub();
  }, [configured]);

  // Auto-sync terminal preferences to Firestore whenever a signed-in user makes changes
  useEffect(() => {
    if (!user) return;
    const db = getFirebaseDb();
    if (!db) return;

    const unsub = useTerminal.subscribe((st, prev) => {
      if (hydratingFromCloud.current) return;
      const changed =
        st.watchlist !== prev.watchlist ||
        st.enabledMarkets !== prev.enabledMarkets ||
        st.selectedCrypto !== prev.selectedCrypto ||
        st.activeSymbol !== prev.activeSymbol ||
        st.onboardingDone !== prev.onboardingDone;

      if (!changed) return;

      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        try {
          setSyncing(true);
          await setDoc(
            doc(db, "users", user.uid),
            {
              email: user.email ?? "",
              displayName: user.displayName ?? "",
              photoURL: user.photoURL ?? "",
              watchlist: st.watchlist.slice(0, 100),
              enabledMarkets: st.enabledMarkets,
              selectedCrypto: st.selectedCrypto.slice(0, 50),
              activeSymbol: st.activeSymbol,
              onboardingDone: st.onboardingDone,
              updatedAt: Date.now(),
            },
            { merge: true }
          );
        } catch (err) {
          console.error("[AuthProvider] Firestore sync error:", err);
        } finally {
          setSyncing(false);
        }
      }, 750);
    });

    return () => {
      unsub();
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [user]);

  const signIn = async () => {
    setError(null);
    try {
      const signedIn = await signInWithGoogle();
      if (signedIn) setPromptDismissed(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google sign-in failed";
      if (!msg.includes("popup-closed-by-user")) {
        setError(msg);
      }
    }
  };

  const signOut = async () => {
    setError(null);
    await signOutUser();
    clearGuestTransactions();
    clearGuestAlerts();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("openterminal-india-workspace");
    }
    setPromptDismissed(false);
  };

  const dismissPrompt = () => setPromptDismissed(true);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        syncing,
        configured,
        promptDismissed,
        dismissPrompt,
        signIn,
        signOut,
        error,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
