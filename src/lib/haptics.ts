/**
 * Cross-platform light haptic feedback helper.
 *
 * Fires native UIKit impact/notification haptics when running inside the iOS
 * Capacitor shell (`HecPhoneMic.haptic`), falls back to the Web Vibration API
 * on mobile browsers that support it (Android Chrome), and does nothing on
 * desktop or whenever reduced motion / Motion Off is active.
 */

type HapticKind = "tap" | "success" | "error";

interface NativePhoneMicBridge {
  haptic?: (opts: { kind: HapticKind }) => Promise<void> | void;
}

function motionSuppressed(): boolean {
  if (typeof window === "undefined") return true;
  if (document.documentElement.getAttribute("data-hec-motion") === "off") return true;
  try {
    return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function triggerHaptic(kind: HapticKind): void {
  if (motionSuppressed()) return;
  try {
    const cap = (window as unknown as { Capacitor?: { Plugins?: { HecPhoneMic?: NativePhoneMicBridge } } }).Capacitor;
    const bridge = cap?.Plugins?.HecPhoneMic;
    if (bridge && typeof bridge.haptic === "function") {
      void bridge.haptic({ kind });
      return;
    }
  } catch {
    /* ignore bridge errors */
  }
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      if (kind === "tap") navigator.vibrate(8);
      else if (kind === "success") navigator.vibrate([10, 28, 12]);
      else if (kind === "error") navigator.vibrate([16, 36, 16]);
    }
  } catch {
    /* vibration blocked before user gesture or unsupported */
  }
}

export const haptics = {
  tap: () => triggerHaptic("tap"),
  success: () => triggerHaptic("success"),
  error: () => triggerHaptic("error"),
} as const;
