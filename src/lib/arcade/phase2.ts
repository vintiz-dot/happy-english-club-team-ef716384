/**
 * Phase 2 Classroom Game upgrades (docs/ENGINEERING_BACKLOG.md items 2.7–2.10):
 *   - 2.7 Simultaneous all-crews answering (signal, mini-board, act it out)
 *   - 2.8 Class "beat last week" goal & cooperative final round (replaces rule 17 catch-up doubles)
 *   - 2.9 Picture options read aloud for ages 4–6 (band 0) using verified real photos + studio TTS
 *   - 2.10 Seconds-per-question pacing telemetry (target: 15 minutes at 15–20 questions = 45–60s / Q)
 *
 * Pure module (no React / browser globals) so unit tests exercise every rule directly.
 */
import { PICTURES } from "@/lib/lessonDecks/pictures";
import { clean, type ItemResult, type PlayRecord } from "./record";

/* ----------------------------------------------------- 2.7 Simultaneous All-Crews */

export type SimultaneousMode = "off" | "signal" | "board" | "act";

export interface SimultaneousInfo {
  id: SimultaneousMode;
  label: string;
  short: string;
  cue: string;
}

export const SIMULTANEOUS_MODES: Record<SimultaneousMode, SimultaneousInfo> = {
  off: {
    id: "off",
    label: "One crew at a time",
    short: "Turns",
    cue: "",
  },
  signal: {
    id: "signal",
    label: "All crews: Signal",
    short: "All crews · Signal",
    cue: "Every crew gets ready — hold up your hand signal (A, B, C, D or thumbs) on 3!",
  },
  board: {
    id: "board",
    label: "All crews: Mini-board",
    short: "All crews · Boards",
    cue: "Every crew writes on a mini-board — hold all boards up at the same time!",
  },
  act: {
    id: "act",
    label: "All crews: Act it out",
    short: "All crews · Act",
    cue: "Every crew acts out the answer at the same time on 3!",
  },
};

export const SIMULTANEOUS_LIST: SimultaneousInfo[] = [
  SIMULTANEOUS_MODES.off,
  SIMULTANEOUS_MODES.signal,
  SIMULTANEOUS_MODES.board,
  SIMULTANEOUS_MODES.act,
];

/* ------------------------------------------- 2.8 Beat Last Week & Cooperative Final */

export interface ClassGoal {
  /** Prior recent first-try accuracy (0-1), or null when no prior game exists yet. */
  baselineRate: number | null;
  /** Target accuracy (0-1) for this class game. */
  targetRate: number;
  /** Concrete number of right answers the whole class aims for together. */
  targetRight: number;
  totalGates: number;
  headline: string;
}

const DAY_MS = 86_400_000;

/**
 * Compute a whole-class "Beat last week" goal from the class's recent plays.
 * Replaces catch-up double points with shared class progress (Rule 17 replacement).
 */
export function beatLastWeekGoal(history: readonly PlayRecord[], totalGates: number, now = new Date()): ClassGoal {
  const safeGates = Math.max(1, Math.round(totalGates));
  const sorted = history
    .slice()
    .filter((p) => Number.isFinite(Date.parse(p.playedAt)))
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt));

  // Prefer the most recent play(s) from the last 14 days (up to 25 non-skipped items).
  const cutoff = now.getTime() - 14 * DAY_MS;
  const recentItems = sorted
    .filter((p) => Date.parse(p.playedAt) >= cutoff)
    .flatMap((p) => p.items.filter((r) => !r.x))
    .slice(0, 25);

  const baselineRate = recentItems.length >= 4 ? recentItems.filter(clean).length / recentItems.length : null;
  // Beat last week by +5 percentage points, bounded inside a motivating 65%–90% zone.
  const targetRate =
    baselineRate == null
      ? 0.75
      : Math.max(0.65, Math.min(0.9, Math.round((baselineRate + 0.05) * 20) / 20));
  const targetRight = Math.max(1, Math.min(safeGates, Math.ceil(safeGates * targetRate)));
  const headline =
    baselineRate == null
      ? `Class goal: ${targetRight} of ${safeGates} right together`
      : `Beat last week (${Math.round(baselineRate * 100)}%): ${targetRight} of ${safeGates} right together`;

  return { baselineRate, targetRate, targetRight, totalGates: safeGates, headline };
}

/**
 * Cooperative final round: on the last 2 questions of a class game (6+ questions),
 * all crews pool their focus toward the shared class goal instead of catch-up doubling.
 */
export function isCooperativeFinalRound(askedSoFar: number, totalGates: number): boolean {
  if (totalGates < 6) return false;
  return askedSoFar >= Math.max(0, totalGates - 2);
}

/* ----------------------------------- 2.9 Picture Options Read Aloud (Ages 4–6) */

const LETTERS = ["A", "B", "C", "D"];

/** Build a clear, natural studio-TTS script that reads each choice aloud for ages 4–6. */
export function optionsReadAloudScript(options: readonly string[]): string {
  return options
    .slice(0, 4)
    .map((opt, idx) => `${LETTERS[idx]}, ${opt.replace(/[.?!]+$/, "").trim()}.`)
    .join(" ");
}

/**
 * Look up a verified real classroom photo (`/deck-photos/...`) for a short option label
 * (e.g. "It's a cat." -> "cat" -> "/deck-photos/cat.jpg"). Returns null if no verified photo exists.
 */
export function optionPhotoUrl(option: string): string | null {
  const cleaned = option
    .toLowerCase()
    .replace(/^(it'?s|this is|that is|there is|there are|they are)\s+/i, "")
    .replace(/^(a|an|the|some|my)\s+/i, "")
    .replace(/[^a-z0-9\s/-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  const direct = PICTURES[cleaned];
  if (direct) return `/deck-photos/${direct}`;
  // Try singular form for simple plurals (e.g. "cats" -> "cat")
  if (cleaned.endsWith("s") && cleaned.length > 3) {
    const singular = cleaned.slice(0, -1);
    if (PICTURES[singular]) return `/deck-photos/${PICTURES[singular]}`;
  }
  return null;
}

/* ------------------------------- 2.10 Seconds-Per-Question Pacing Telemetry */

export const PACING = {
  sessionMinutes: 15,
  minQuestions: 15,
  maxQuestions: 20,
  /** 15 min / 20 questions = 45 s */
  targetMinSec: 45,
  /** 15 min / 15 questions = 60 s */
  targetMaxSec: 60,
} as const;

export interface PacingSummary {
  avgSec: number;
  estimatedIn15Min: number;
  status: "fast" | "on_pace" | "slow";
  sample: number;
  line: string;
}

export function pacingSummary(items: readonly Pick<ItemResult, "sec" | "x">[]): PacingSummary | null {
  const timed = items
    .filter((r) => !r.x && typeof r.sec === "number" && Number.isFinite(r.sec) && r.sec > 0 && r.sec <= 300)
    .map((r) => r.sec as number);
  if (timed.length < 3) return null;
  const avgSec = Math.round((timed.reduce((a, b) => a + b, 0) / timed.length) * 10) / 10;
  const estimatedIn15Min = Math.max(1, Math.round((PACING.sessionMinutes * 60) / avgSec));
  const status: PacingSummary["status"] =
    avgSec < 38 ? "fast" : avgSec > PACING.targetMaxSec ? "slow" : "on_pace";
  const rounded = Math.round(avgSec);
  const advice =
    status === "on_pace"
      ? "right on the 15–20 question target."
      : status === "slow"
        ? "a little slow — tighten transitions or trim talk time to fit 15–20 questions."
        : "moving fast — pause a moment on the explanation card so answers sink in.";
  return {
    avgSec,
    estimatedIn15Min,
    status,
    sample: timed.length,
    line: `Average pace: ${rounded}s per question (~${estimatedIn15Min} questions in 15 min — ${advice})`,
  };
}

export function historyPacing(history: readonly PlayRecord[], last = 40): PacingSummary | null {
  const items = history
    .slice()
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt))
    .flatMap((p) => p.items.filter((r) => !r.x && typeof r.sec === "number"))
    .slice(0, last);
  return pacingSummary(items);
}
