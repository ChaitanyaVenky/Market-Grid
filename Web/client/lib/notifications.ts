"use client";

import { analyzeKeyLevels } from "@openterminal/shared";
import type { Candle } from "./api";
import { bollinger, ema, rsi, vwap } from "./indicators";
import { computeLevelOverlays, supertrend } from "./proIndicators";

export type AlertSoundId = "beep" | "chime" | "bell" | "ping" | "alarm" | "mute";

export type AlertRuleType =
  | "ABOVE"
  | "BELOW"
  | "CROSS_PRICE"
  | "EMA_CROSS"
  | "EMA_CROSS_ABOVE"
  | "EMA_CROSS_BELOW"
  | "EMA_PAIR_CROSS"
  | "VWAP_CROSS"
  | "SUPERTREND_CROSS"
  | "BOLL_TOUCH"
  | "SR_TOUCH"
  | "PDH_PDL_CROSS"
  | "RSI_OVERBOUGHT"
  | "RSI_OVERSOLD";

export type NotificationPrefs = {
  browserEnabled: boolean;
  sound: AlertSoundId;
  volume: number; // 0..1
  inAppToast: boolean;
};

const PREFS_KEY = "marketgrid_notification_prefs_v4";

export function loadNotificationPrefs(): NotificationPrefs {
  if (typeof window === "undefined") {
    return { browserEnabled: true, sound: "chime", volume: 0.7, inAppToast: true };
  }
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { browserEnabled: true, sound: "chime", volume: 0.7, inAppToast: true };
    return { browserEnabled: true, sound: "chime", volume: 0.7, inAppToast: true, ...JSON.parse(raw) };
  } catch {
    return { browserEnabled: true, sound: "chime", volume: 0.7, inAppToast: true };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

/** Synthesizes crisp trading alert tones via Web Audio API (zero external audio files needed). */
export function playAlertSound(sound: AlertSoundId = "chime", volume = 0.7) {
  if (typeof window === "undefined" || sound === "mute") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const vol = Math.max(0.05, Math.min(1, volume)) * 0.28;

    const tone = (freq: number, startOffset: number, dur: number, type: OscillatorType = "sine") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (sound === "beep") {
      tone(880, 0, 0.14, "square");
      tone(880, 0.18, 0.14, "square");
    } else if (sound === "chime") {
      tone(587.33, 0, 0.22, "sine");
      tone(880, 0.14, 0.34, "sine");
    } else if (sound === "bell") {
      tone(1046.5, 0, 0.45, "triangle");
      tone(1318.5, 0.08, 0.5, "sine");
    } else if (sound === "ping") {
      tone(1396.9, 0, 0.25, "sine");
    } else if (sound === "alarm") {
      tone(784, 0, 0.15, "sawtooth");
      tone(988, 0.17, 0.15, "sawtooth");
      tone(784, 0.34, 0.15, "sawtooth");
      tone(988, 0.51, 0.22, "sawtooth");
    }
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch {
    // ignore audio autoplay restriction
  }
}

export function getBrowserNotificationPermission(): "granted" | "denied" | "default" | "unsupported" {
  if (typeof window === "undefined") return "unsupported";
  const desk = (window as unknown as { marketGridDesktop?: { isDesktop?: boolean } }).marketGridDesktop;
  if (desk?.isDesktop) return "granted";
  if (!("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<"granted" | "denied" | "default" | "unsupported"> {
  if (typeof window === "undefined") return "unsupported";
  const desk = (window as unknown as { marketGridDesktop?: { isDesktop?: boolean } }).marketGridDesktop;
  if (desk?.isDesktop) return "granted";
  if (!("Notification" in window)) return "unsupported";
  try {
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return Notification.permission;
  }
}

/** Dispatches Chrome Web Notification, Windows Native Electron Toast, Web Audio Chime & In-App Toast. */
export function dispatchCrossPlatformNotification(payload: { title: string; body: string; tag?: string }) {
  if (typeof window === "undefined") return;
  const prefs = loadNotificationPrefs();

  if (prefs.sound !== "mute") {
    playAlertSound(prefs.sound, prefs.volume);
  }

  if (prefs.inAppToast) {
    window.dispatchEvent(
      new CustomEvent("mg-alert-toast", {
        detail: { id: `${Date.now()}-${Math.random()}`, title: payload.title, body: payload.body, time: Date.now() },
      })
    );
  }

  if (!prefs.browserEnabled) return;

  // 1. Windows Desktop (.exe) native Electron Notification IPC bridge
  const desk = (window as unknown as { marketGridDesktop?: { notify?: (t: string, b: string) => void } }).marketGridDesktop;
  if (desk?.notify) {
    desk.notify(payload.title, payload.body);
    return;
  }

  // 2. Chrome / Edge / Browser Notification API (also works in Electron renderer when permission approved)
  if ("Notification" in window && Notification.permission === "granted") {
    try {
      new Notification(payload.title, {
        body: payload.body,
        icon: "/icon-192.png",
        tag: payload.tag ?? `mg-${Date.now()}`,
      });
    } catch {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(payload.title, { body: payload.body, icon: "/icon-192.png" }))
          .catch(() => {});
      }
    }
  }
}

export type EvaluableAlert = {
  condition: string; // AlertRuleType
  targetPrice: number;
  param1?: number; // e.g. EMA length (20, 50)
  param2?: number; // e.g. Slow EMA length (50, 200)
};

/**
 * Evaluates price targets AND indicator/graph intercept points (EMA touch/cross,
 * EMA×EMA crossover, SuperTrend flip, VWAP cross, Bollinger touch, S/R touch, PDH/PDL, RSI).
 */
export function evaluateAlertIntercept(
  alert: EvaluableAlert,
  candles: Candle[],
  livePrice?: number | null
): { hit: boolean; reason: string; referenceValue: number | null } {
  if (!candles || candles.length < 3) {
    if (livePrice && (alert.condition === "ABOVE" || alert.condition === "BELOW")) {
      const hit = alert.condition === "ABOVE" ? livePrice >= alert.targetPrice : livePrice <= alert.targetPrice;
      return {
        hit,
        reason: hit ? `Price ${livePrice.toFixed(2)} crossed ${alert.condition.toLowerCase()} ${alert.targetPrice.toFixed(2)}` : "",
        referenceValue: alert.targetPrice,
      };
    }
    return { hit: false, reason: "", referenceValue: null };
  }

  const prevBar = candles[candles.length - 2]!;
  const lastBar = candles[candles.length - 1]!;
  const prevClose = prevBar.close;
  const currPrice = livePrice && livePrice > 0 ? livePrice : lastBar.close;
  const cond = alert.condition as AlertRuleType;

  // 1. Fixed Price Level conditions
  if (cond === "ABOVE") {
    const hit = currPrice >= alert.targetPrice;
    return { hit, reason: `Price (${currPrice.toFixed(2)}) reached/crossed above ${alert.targetPrice.toFixed(2)}`, referenceValue: alert.targetPrice };
  }
  if (cond === "BELOW") {
    const hit = currPrice <= alert.targetPrice;
    return { hit, reason: `Price (${currPrice.toFixed(2)}) reached/crossed below ${alert.targetPrice.toFixed(2)}`, referenceValue: alert.targetPrice };
  }
  if (cond === "CROSS_PRICE") {
    const crossedUp = prevClose < alert.targetPrice && currPrice >= alert.targetPrice;
    const crossedDn = prevClose > alert.targetPrice && currPrice <= alert.targetPrice;
    const touched = Math.abs(currPrice - alert.targetPrice) / Math.max(1e-9, alert.targetPrice) <= 0.0006;
    return {
      hit: crossedUp || crossedDn || touched,
      reason: `Price (${currPrice.toFixed(2)}) intercepted level ${alert.targetPrice.toFixed(2)}`,
      referenceValue: alert.targetPrice,
    };
  }

  // 2. Price × EMA Intercepts (Any custom EMA length!)
  if (cond === "EMA_CROSS" || cond === "EMA_CROSS_ABOVE" || cond === "EMA_CROSS_BELOW") {
    const len = Math.max(2, Math.round(alert.param1 || alert.targetPrice || 20));
    const series = ema(candles, len);
    if (series.length < 2) return { hit: false, reason: "", referenceValue: null };
    const prevEma = series[series.length - 2]!.value;
    const currEma = series[series.length - 1]!.value;
    const up = prevClose <= prevEma && currPrice >= currEma;
    const dn = prevClose >= prevEma && currPrice <= currEma;
    const touch = Math.abs(currPrice - currEma) / Math.max(1e-9, currEma) <= 0.0008;
    const hit =
      cond === "EMA_CROSS_ABOVE" ? up : cond === "EMA_CROSS_BELOW" ? dn : up || dn || touch;
    return {
      hit,
      reason: `Price (${currPrice.toFixed(2)}) intercepted EMA ${len} (${currEma.toFixed(2)})`,
      referenceValue: currEma,
    };
  }

  // 3. Fast EMA × Slow EMA Crossover (e.g. EMA 9 × EMA 21)
  if (cond === "EMA_PAIR_CROSS") {
    const fastLen = Math.max(2, Math.round(alert.param1 || 9));
    const slowLen = Math.max(fastLen + 1, Math.round(alert.param2 || alert.targetPrice || 21));
    const fast = ema(candles, fastLen);
    const slow = ema(candles, slowLen);
    if (fast.length < 2 || slow.length < 2) return { hit: false, reason: "", referenceValue: null };
    const fPrev = fast[fast.length - 2]!.value;
    const fCurr = fast[fast.length - 1]!.value;
    const sPrev = slow[slow.length - 2]!.value;
    const sCurr = slow[slow.length - 1]!.value;
    const bull = fPrev <= sPrev && fCurr > sCurr;
    const bear = fPrev >= sPrev && fCurr < sCurr;
    return {
      hit: bull || bear,
      reason: `EMA ${fastLen} (${fCurr.toFixed(2)}) crossed ${bull ? "above" : "below"} EMA ${slowLen} (${sCurr.toFixed(2)})`,
      referenceValue: sCurr,
    };
  }

  // 4. Price × VWAP Intercept
  if (cond === "VWAP_CROSS") {
    const v = vwap(candles);
    if (v.length < 2) return { hit: false, reason: "", referenceValue: null };
    const vPrev = v[v.length - 2]!.value;
    const vCurr = v[v.length - 1]!.value;
    const hit =
      (prevClose <= vPrev && currPrice >= vCurr) ||
      (prevClose >= vPrev && currPrice <= vCurr) ||
      Math.abs(currPrice - vCurr) / Math.max(1e-9, vCurr) <= 0.0007;
    return { hit, reason: `Price (${currPrice.toFixed(2)}) touched/crossed VWAP (${vCurr.toFixed(2)})`, referenceValue: vCurr };
  }

  // 5. SuperTrend Intercept / Flip
  if (cond === "SUPERTREND_CROSS") {
    const st = supertrend(candles, 10, 3);
    if (st.length < 2) return { hit: false, reason: "", referenceValue: null };
    const prevSt = st[st.length - 2]!;
    const currSt = st[st.length - 1]!;
    const flipped = prevSt.dir !== currSt.dir;
    const touched = Math.abs(currPrice - currSt.value) / Math.max(1e-9, currSt.value) <= 0.001;
    return {
      hit: flipped || touched,
      reason: flipped
        ? `SuperTrend flipped ${currSt.dir === 1 ? "BULLISH" : "BEARISH"} @ ${currSt.value.toFixed(2)}`
        : `Price touched SuperTrend (${currSt.value.toFixed(2)})`,
      referenceValue: currSt.value,
    };
  }

  // 6. Bollinger Upper/Lower Band Touch
  if (cond === "BOLL_TOUCH") {
    const b = bollinger(candles, 20, 2);
    if (b.upper.length === 0) return { hit: false, reason: "", referenceValue: null };
    const up = b.upper[b.upper.length - 1]!.value;
    const lo = b.lower[b.lower.length - 1]!.value;
    if (currPrice >= up) return { hit: true, reason: `Price (${currPrice.toFixed(2)}) touched Upper Bollinger Band (${up.toFixed(2)})`, referenceValue: up };
    if (currPrice <= lo) return { hit: true, reason: `Price (${currPrice.toFixed(2)}) touched Lower Bollinger Band (${lo.toFixed(2)})`, referenceValue: lo };
    return { hit: false, reason: "", referenceValue: up };
  }

  // 7. Auto Support / Resistance Touch
  if (cond === "SR_TOUCH") {
    const kl = analyzeKeyLevels(candles);
    const nearR = Math.abs(currPrice - kl.resistance) / Math.max(1e-9, kl.resistance) <= 0.0015 || currPrice >= kl.resistance;
    const nearS = Math.abs(currPrice - kl.support) / Math.max(1e-9, kl.support) <= 0.0015 || currPrice <= kl.support;
    if (nearR) return { hit: true, reason: `Price (${currPrice.toFixed(2)}) reached Resistance R1 (${kl.resistance.toFixed(2)})`, referenceValue: kl.resistance };
    if (nearS) return { hit: true, reason: `Price (${currPrice.toFixed(2)}) reached Support S1 (${kl.support.toFixed(2)})`, referenceValue: kl.support };
    return { hit: false, reason: "", referenceValue: kl.resistance };
  }

  // 8. PDH / PDL Two-Line Intercept
  if (cond === "PDH_PDL_CROSS") {
    const lv = computeLevelOverlays(candles);
    if (!lv) return { hit: false, reason: "", referenceValue: null };
    if (currPrice >= lv.pdh) return { hit: true, reason: `Price (${currPrice.toFixed(2)}) broke Previous Day High (${lv.pdh.toFixed(2)})`, referenceValue: lv.pdh };
    if (currPrice <= lv.pdl) return { hit: true, reason: `Price (${currPrice.toFixed(2)}) broke Previous Day Low (${lv.pdl.toFixed(2)})`, referenceValue: lv.pdl };
    return { hit: false, reason: "", referenceValue: lv.pdh };
  }

  // 9. RSI Overbought / Oversold
  if (cond === "RSI_OVERBOUGHT" || cond === "RSI_OVERSOLD") {
    const r = rsi(candles, 14);
    if (r.length === 0) return { hit: false, reason: "", referenceValue: null };
    const val = r[r.length - 1]!.value;
    const thresh = alert.targetPrice > 0 && alert.targetPrice < 100 ? alert.targetPrice : cond === "RSI_OVERBOUGHT" ? 70 : 30;
    const hit = cond === "RSI_OVERBOUGHT" ? val >= thresh : val <= thresh;
    return {
      hit,
      reason: `RSI(14) reached ${val.toFixed(1)} (${cond === "RSI_OVERBOUGHT" ? `≥ ${thresh}` : `≤ ${thresh}`})`,
      referenceValue: val,
    };
  }

  return { hit: false, reason: "", referenceValue: null };
}
