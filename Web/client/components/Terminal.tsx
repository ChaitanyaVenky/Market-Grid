"use client";

import { useEffect } from "react";
import TopBar from "./TopBar";
import Sidebar from "./Sidebar";
import Workspace from "./Workspace";
import FocusWorkspace from "./FocusWorkspace";
import CommandPalette from "./CommandPalette";
import OnboardingModal from "./OnboardingModal";
import GuidedTour from "./GuidedTour";
import AlertMonitor from "./AlertMonitor";
import { GuestWarningBar, LoginPromptModal } from "./AuthGate";
import { useTerminal } from "../store/terminal";

export default function Terminal() {
  const setCommandOpen = useTerminal((s) => s.setCommandOpen);
  const addWidget = useTerminal((s) => s.addWidget);
  const enabledMarkets = useTerminal((s) => s.enabledMarkets);
  const viewMode = useTerminal((s) => s.viewMode);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(true);
        return;
      }
      if (e.altKey) {
        const map: Record<string, () => void> = {
          "1": () => addWidget("chart"),
          "2": () => addWidget("quote"),
          "3": () => addWidget("news"),
          "4": () => addWidget("screener"),
          "5": () => addWidget("heatmap"),
          ...(enabledMarkets.crypto ? { "6": () => addWidget("crypto") } : {}),
          "7": () => addWidget("options"),
          "8": () => addWidget("portfolio"),
          "9": () => addWidget("ai"),
        };
        const fn = map[e.key];
        if (fn) {
          e.preventDefault();
          fn();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setCommandOpen, addWidget, enabledMarkets.crypto]);

  return (
    <div className="flex flex-col h-screen w-full max-w-[100vw] overflow-hidden">
      <TopBar />
      <GuestWarningBar />
      <div className="flex flex-1 overflow-hidden">
        {viewMode === "focus" ? (
          <main className="flex-1 overflow-hidden">
            <FocusWorkspace />
          </main>
        ) : (
          <>
            <Sidebar />
            <main className="flex-1 overflow-auto">
              <Workspace />
            </main>
          </>
        )}
      </div>
      <CommandPalette />
      <OnboardingModal />
      <LoginPromptModal />
      <GuidedTour />
      <AlertMonitor />
    </div>
  );
}
