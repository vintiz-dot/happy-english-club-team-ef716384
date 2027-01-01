/**
 * Pure words, gauges, and state logic for the Google Cloud Run, Firebase Realtime Database,
 * and Cloudflare R2 relief cards inside Admin > System > Control center.
 *
 * Zero React, zero DOM, zero network: plain everyday English matching src/lib/ops/controlCenter.ts.
 */
import { onOwnServer } from "../../../supabase/functions/_lib/app-host";
import type { Gauge, Level, StateWords } from "./controlCenter";

export type WorkerCapabilityKey =
  | "tts"
  | "r2_cache"
  | "ai_openai"
  | "ai_gemini"
  | "pdf"
  | "db_watchdog"
  | "firebase_rtdb";

export const WORKER_CAPABILITY_ORDER: WorkerCapabilityKey[] = [
  "tts",
  "r2_cache",
  "ai_openai",
  "ai_gemini",
  "pdf",
  "db_watchdog",
  "firebase_rtdb",
];

export const WORKER_CAPABILITY_LABELS: Record<WorkerCapabilityKey, string> = {
  tts: "Google Cloud Voices",
  r2_cache: "Audio file cache",
  ai_openai: "OpenAI jobs",
  ai_gemini: "Gemini AI jobs",
  pdf: "PDF maker",
  db_watchdog: "Nightly DB guard",
  firebase_rtdb: "Firebase live link",
};

export interface CloudRunHealth {
  configured: boolean;
  url: string | null;
  reachable: boolean;
  ms: number | null;
  checkedAt: string | null;
  service: string | null;
  capabilities: Record<WorkerCapabilityKey, boolean>;
  ttsProviders?: {
    primary: string;
    fallback: string | null;
    defaultVoice?: string;
    vietnameseVoice?: string;
  } | null;
  error: string | null;
}

export interface FirebaseLiveHealth {
  configured: boolean;
  url: string | null;
  reachable: boolean;
  ms: number | null;
  checkedAt: string | null;
  /** True when the database root blocks public reads (HTTP 401), as required by database.rules.json. */
  rootLocked: boolean | null;
  defensePulse: {
    updatedAt: string | null;
    eventType: string | null;
    focused: boolean | null;
  } | null;
  tvNow: {
    title: string | null;
    updatedAt: string | null;
  } | null;
  lastTestPing: {
    pingId: string | null;
    updatedAt: string | null;
  } | null;
  error: string | null;
}

export interface FilesWorkerHealth {
  reachable: boolean;
  ms: number | null;
  versionAt: string | null;
  error: string | null;
}

export interface WatchdogAnswer {
  ok: boolean;
  authOk?: boolean;
  swapMb?: number | null;
  decision?: { action?: string; reason?: string };
  error?: string;
}

export const CONSOLE_URLS = {
  cloudRun: "https://console.cloud.google.com/run/detail/asia-southeast1/hec-worker/revisions?project=hec-live-sync",
  scheduler: "https://console.cloud.google.com/cloudscheduler?project=hec-live-sync",
  cloudLogs: "https://console.cloud.google.com/logs/query?project=hec-live-sync",
  firebaseData: "https://console.firebase.google.com/project/hec-live-sync/database/hec-live-sync-default-rtdb/data",
  firebaseRules: "https://console.firebase.google.com/project/hec-live-sync/database/hec-live-sync-default-rtdb/rules",
  cloudflarePages: "https://dash.cloudflare.com/f677f0174394a2cc2bdd5db598551083/pages/view/happy-class-mate",
};

export interface ArchitecturePillar {
  key: string;
  name: string;
  provider: string;
  owns: string;
  cost: string;
}

export const architecturePillars = (own: boolean = onOwnServer()): ArchitecturePillar[] => [
  {
    key: "supabase",
    name: "Main database",
    provider: own ? "Our own server (Oracle Cloud)" : "Supabase (Singapore)",
    owns: "Students, classes, attendance, bills, grades, sign-in, and permissions.",
    cost: "Free plan",
  },
  {
    key: "oracle",
    name: "Lesson server",
    provider: own ? "The same machine (24 GB)" : "Oracle Cloud (24 GB)",
    owns: own ? "Class recordings, voice naming, lesson reports, and the backups." : "Class recordings, voice naming, lesson reports, and the live backup copy.",
    cost: "Free plan",
  },
  {
    key: "cloudrun",
    name: "Heavy worker",
    provider: "Google Cloud Run (Singapore)",
    owns: own ? "Game voice audio, AI tasks, and PDF documents." : "Game voice audio, AI tasks, PDF documents, and the outside 4:17 AM database guard.",
    cost: "Free tier (2M/mo)",
  },
  {
    key: "firebase",
    name: "Live updates & files",
    provider: "Firebase + Cloudflare R2",
    owns: "Instant updates for Live Monitor, Reception TV, and Class Boards, plus all audio and video files.",
    cost: "Free tier",
  },
];

export function countReadyCapabilities(caps: Record<WorkerCapabilityKey, boolean> | null | undefined): {
  ready: number;
  total: number;
  missing: string[];
} {
  const total = WORKER_CAPABILITY_ORDER.length;
  if (!caps) return { ready: 0, total, missing: WORKER_CAPABILITY_ORDER.map((k) => WORKER_CAPABILITY_LABELS[k]) };
  let ready = 0;
  const missing: string[] = [];
  for (const k of WORKER_CAPABILITY_ORDER) {
    if (caps[k]) ready++;
    else missing.push(WORKER_CAPABILITY_LABELS[k]);
  }
  return { ready, total, missing };
}

export function cloudRunState(health: CloudRunHealth | null | undefined): StateWords {
  if (!health) {
    return { level: "unknown", badge: "Checking", title: "Checking the Google worker", why: "" };
  }
  if (!health.configured) {
    return {
      level: "unknown",
      badge: "Not connected",
      title: "Google Cloud worker is not connected on this site",
      why: "Add VITE_CLOUD_RUN_WORKER_URL in Cloudflare Pages to send heavy voice, AI, and PDF jobs here.",
    };
  }
  if (!health.reachable) {
    return {
      level: "act",
      badge: "Not answering",
      title: "Google Cloud worker did not answer",
      why: health.error
        ? `Last error: ${health.error}. The app does the work itself while it is unreachable.`
        : "The app does the work itself while it is unreachable.",
    };
  }
  const { ready, total, missing } = countReadyCapabilities(health.capabilities);
  if (ready < total) {
    return {
      level: "watch",
      badge: `${ready}/${total} ready`,
      title: `${ready} of ${total} Google worker tools are active`,
      why: `Still missing keys for: ${missing.join(", ")}.`,
    };
  }
  return {
    level: "ok",
    badge: "Running",
    title: "All 7 Google worker tools are running",
    why: "Handling game voice audio, AI jobs and PDF creation.",
  };
}

export function cloudRunGauges(
  health: CloudRunHealth | null | undefined,
  files: FilesWorkerHealth | null | undefined,
): Gauge[] {
  const { ready, total } = countReadyCapabilities(health?.capabilities);
  const capLevel: Level = !health?.configured
    ? "unknown"
    : !health.reachable
      ? "act"
      : ready === total
        ? "ok"
        : "watch";

  const ms = health?.reachable ? health.ms : null;
  const speedLevel: Level = ms == null
    ? (health?.configured && !health.reachable ? "act" : "unknown")
    : ms > 2500
      ? "watch"
      : "ok";
  const speedVal = ms == null ? null : Math.min(1, Math.max(0.08, ms / 2500));

  const r2Ok = files?.reachable === true;
  const r2Level: Level = files == null ? "unknown" : r2Ok ? "ok" : "act";

  return [
    {
      key: "modules",
      label: "Worker tools",
      value: health?.configured && health.reachable ? ready / total : null,
      figure: health?.configured && health.reachable ? `${ready}/${total}` : "–",
      sub: ready === total && health?.reachable ? "all active" : `${total - ready} off`,
      level: capLevel,
    },
    {
      key: "speed",
      label: "Reply speed",
      value: speedVal,
      figure: ms == null ? "–" : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`,
      sub: ms == null ? "no answer" : ms < 800 ? "fast" : ms < 2500 ? "waking up" : "slow",
      level: speedLevel,
    },
    {
      key: "r2",
      label: "File store (R2)",
      value: files == null ? null : r2Ok ? 1 : 0.15,
      figure: files == null ? "–" : r2Ok ? "Live" : "Down",
      sub: files?.ms != null && r2Ok ? `${files.ms} ms` : r2Ok ? "Cloudflare R2" : "check worker",
      level: r2Level,
    },
  ];
}

export function firebaseLiveState(health: FirebaseLiveHealth | null | undefined): StateWords {
  if (!health) {
    return { level: "unknown", badge: "Checking", title: "Checking Firebase live updates", why: "" };
  }
  if (!health.configured) {
    return {
      level: "unknown",
      badge: "Not connected",
      title: "Firebase live layer is not connected on this site",
      why: "Screens are still refreshing through the main database. Add VITE_FIREBASE_DATABASE_URL in Cloudflare Pages to switch on.",
    };
  }
  if (!health.reachable) {
    return {
      level: "act",
      badge: "Not answering",
      title: "Firebase live database did not answer",
      why: health.error || "Check your Firebase Realtime Database status or security rules.",
    };
  }
  if (health.rootLocked === false) {
    return {
      level: "watch",
      badge: "Check rules",
      title: "Firebase is live, but root privacy rule looks open",
      why: "Republish firebase/database.rules.json in Firebase Console so browsers stay read-only on live channels only.",
    };
  }
  return {
    level: "ok",
    badge: "Live",
    title: "Firebase is carrying live classroom updates",
    why: "Defend My Level Live Monitor, Reception TV, and Class Boards stream here instead of asking the main database again and again.",
  };
}

export function firebaseLiveGauges(health: FirebaseLiveHealth | null | undefined): Gauge[] {
  const activeChannels = health?.configured && health.reachable ? 3 : 0;
  const ms = health?.reachable ? health.ms : null;
  const locked = health?.rootLocked;

  return [
    {
      key: "channels",
      label: "Live channels",
      value: health?.configured ? activeChannels / 3 : null,
      figure: health?.configured ? `${activeChannels}/3` : "–",
      sub: activeChannels === 3 ? "offloaded" : "on the main database",
      level: !health?.configured ? "unknown" : health.reachable ? "ok" : "act",
    },
    {
      key: "privacy",
      label: "Privacy lock",
      value: locked == null ? null : locked ? 1 : 0.25,
      figure: locked == null ? "–" : locked ? "Locked" : "Open",
      sub: locked ? "read-only rules" : locked === false ? "check rules" : "not checked",
      level: locked == null ? "unknown" : locked ? "ok" : "watch",
    },
    {
      key: "fb-speed",
      label: "Reply speed",
      value: ms == null ? null : Math.min(1, Math.max(0.08, ms / 1500)),
      figure: ms == null ? "–" : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`,
      sub: ms == null ? "no answer" : ms < 500 ? "instant" : "steady",
      level: ms == null ? (health?.configured && !health.reachable ? "act" : "unknown") : ms > 1500 ? "watch" : "ok",
    },
  ];
}

export function watchdogAnswerWords(ans: WatchdogAnswer): { level: Level; text: string } {
  if (!ans.ok) {
    return { level: "act", text: ans.error || "Could not reach the Google Cloud watchdog." };
  }
  const action = ans.decision?.action || "noop";
  const reason = ans.decision?.reason || "";
  const swapNote = typeof ans.swapMb === "number" ? ` Extra disk memory in use: ${ans.swapMb} MB.` : "";
  if (action === "restart") {
    return { level: "watch", text: `Database restart requested (${reason}).${swapNote}` };
  }
  if (action === "skip") {
    return { level: "ok", text: `Checked from outside: database is healthy, no restart needed (${reason}).${swapNote}` };
  }
  return {
    level: "ok",
    text: `Checked from outside: database sign-in is answering normally (nightly restart window is 3:30–5:30 AM Hanoi).${swapNote}`,
  };
}
