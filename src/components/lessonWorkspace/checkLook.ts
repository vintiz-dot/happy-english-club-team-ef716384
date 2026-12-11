import type { CheckLevel, HealthLevel } from "@/lib/recordingHealth";

/** How a check's level looks, shared by the recording check (after the lesson) and "Before you start" (roll call). */
export const CHECK_TONE: Record<CheckLevel, "success" | "warn" | "danger" | "neutral"> = {
  ready: "success", warning: "warn", not_ready: "danger", unknown: "neutral",
};
export const CHECK_PANEL: Record<HealthLevel, string> = {
  ready: "border-hec-line bg-hec-surface text-hec-ink",
  warning: "border-hec-warn/40 bg-hec-warn-tint text-hec-warn",
  not_ready: "border-hec-danger/40 bg-hec-danger-tint text-hec-danger",
};
