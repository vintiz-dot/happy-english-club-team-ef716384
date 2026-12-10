/**
 * Voice points: the record of every try (owner, 10 Dec 2026).
 *
 * From 27 Nov to 10 Dec 2026 voice points saved no point, and nothing said why: every score and every
 * refusal stayed on the device. Now each step of each try (heard, not sent and why, sent, the answer,
 * saved...) becomes a row of public.voice_point_tries (migration 20261210120000), written in small
 * batches so a lesson costs a handful of requests. Never sound: numbers and the sentence on screen.
 *
 * Pure: imports only types. The provider hands in `send` (one insert of many rows) and the timers.
 * scripts/pgtest/voice-try-log.test.mjs holds it.
 */
import type { ClipTrigger } from "./listenerApi";

export const TRY_STEPS = ["listening", "heard", "not_sent", "sent", "answer", "saved", "cancelled", "undone", "ignored", "error"] as const;
export type TryStep = (typeof TRY_STEPS)[number];

export interface TryRow {
  try_id: string;
  step: TryStep;
  trigger: ClipTrigger | null;
  class_id: string | null;
  session_id: string | null;
  happened_at: string;
  detail: Record<string, unknown>;
}

/** Rows wait at most this long before they are sent. */
export const TRY_FLUSH_MS = 20_000;
/** After a step that ends a try, the wait is this short (the rest of its steps are in already). */
export const TRY_FLUSH_SOON_MS = 3_000;
/** Sent at once when this many wait. */
export const TRY_BATCH = 25;
/** Kept while the server does not answer; past this the oldest go. */
export const TRY_KEEP = 200;
/** The largest `detail` the table takes is 2000 bytes; text is cut well under it. */
export const TRY_TEXT_MAX = 300;

const ENDS: ReadonlySet<TryStep> = new Set<TryStep>(["not_sent", "saved", "cancelled", "undone", "ignored", "error"]);

/** A short id for one try: the time and a random tail (not a secret, only a key to group steps by). */
export function newTryId(now = Date.now(), rand = Math.random()): string {
  return `${now.toString(36)}-${Math.floor(rand * 0xfffff).toString(36)}`;
}

/** Numbers to three decimals, text cut, nothing nested deeper than one level, no empty values. */
export function tidyDetail(d: Record<string, unknown>): Record<string, unknown> {
  const one = (v: unknown): unknown => {
    if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : undefined;
    if (typeof v === "string") return v.length > TRY_TEXT_MAX ? `${v.slice(0, TRY_TEXT_MAX - 1)}…` : v;
    if (typeof v === "boolean") return v;
    return undefined;
  };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const inner: Record<string, unknown> = {};
      for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) {
        const t = one(v2);
        if (t !== undefined) inner[k2] = t;
      }
      if (Object.keys(inner).length) out[k] = inner;
    } else {
      const t = one(v);
      if (t !== undefined) out[k] = t;
    }
  }
  return out;
}

export interface TryLogOptions {
  /** One request for all rows. Resolves false (or rejects) when they were not saved: they are kept and tried again. */
  send(rows: TryRow[]): Promise<boolean>;
  now?(): number;
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(t: unknown): void;
}

export class TryLog {
  private rows: TryRow[] = [];
  private timer: unknown = null;
  private timerAt = Infinity;
  private sending = false;
  private stopped = false;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (t: unknown) => void;

  constructor(private readonly o: TryLogOptions) {
    this.now = o.now ?? (() => Date.now());
    this.setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = o.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  }

  get waiting(): number {
    return this.rows.length;
  }

  add(r: { tryId: string; step: TryStep; trigger?: ClipTrigger | null; classId?: string | null; sessionId?: string | null; detail?: Record<string, unknown> }): void {
    if (this.stopped) return;
    this.rows.push({
      try_id: r.tryId.slice(0, 40),
      step: r.step,
      trigger: r.trigger ?? null,
      class_id: r.classId ?? null,
      session_id: r.sessionId ?? null,
      happened_at: new Date(this.now()).toISOString(),
      detail: tidyDetail(r.detail ?? {}),
    });
    if (this.rows.length > TRY_KEEP) this.rows.splice(0, this.rows.length - TRY_KEEP);
    if (this.rows.length >= TRY_BATCH) void this.flush();
    else this.arm(ENDS.has(r.step) ? TRY_FLUSH_SOON_MS : TRY_FLUSH_MS);
  }

  private arm(ms: number): void {
    const at = this.now() + ms;
    if (this.timer !== null && at >= this.timerAt) return; // one already rings sooner
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timerAt = at;
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.timerAt = Infinity;
      void this.flush();
    }, ms);
  }

  /** Send what waits now (also called when the page is hidden). */
  async flush(): Promise<void> {
    if (this.sending || !this.rows.length) return;
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
      this.timerAt = Infinity;
    }
    this.sending = true;
    const batch = this.rows.splice(0, TRY_BATCH);
    let ok = false;
    try {
      ok = await this.o.send(batch);
    } catch {
      ok = false;
    }
    this.sending = false;
    if (!ok) {
      // Not saved (offline, the server asleep): back to the front, tried again with the next rows.
      this.rows = [...batch, ...this.rows].slice(-TRY_KEEP);
      if (!this.stopped) this.arm(TRY_FLUSH_MS * 3);
      return;
    }
    if (this.rows.length && !this.stopped) this.arm(this.rows.length >= TRY_BATCH ? 0 : TRY_FLUSH_SOON_MS);
  }

  /** Another person signed in, or the provider is gone: send what waits once and take no more. */
  stop(): void {
    void this.flush();
    this.stopped = true;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }
}

/* ------------------------------------------------- reading the record (Admin > Fix it, the tool card) */

export type TryOutcome = "saved" | "undone" | "cancelled" | "not_understood" | "refused" | "dropped" | "error" | "open";

export interface TrySummary {
  tryId: string;
  at: string;
  userId: string | null;
  classId: string | null;
  sessionId: string | null;
  trigger: ClipTrigger | null;
  outcome: TryOutcome;
  /** One plain sentence: what happened and, when it went wrong, why. */
  why: string;
}

export interface StoredTry extends TryRow {
  user_id?: string | null;
}

const NOT_SENT_WORDS: Record<string, string> = {
  too_short: "Too short to be a command",
  not_teacher: "Did not sound like the teacher",
  nothing_said: "Talk key pressed, nothing said",
  busy: "Still working on the command before",
  no_lesson: "No lesson open for points",
  choose_class: "Two lessons at once: no class picked",
  lesson_unknown: "Could not check which lesson is running",
};

const REFUSAL_WORDS: Record<string, string> = {
  no_lesson: "The lesson is not open for points",
  no_attendance: "The register was not taken yet",
  not_teacher: "Not this class's teacher",
  bad_audio: "The clip could not be read",
  model_failed: "The listening service failed",
  rate_limited: "Too many commands in ten minutes",
  unreachable: "The listening service could not be reached",
};

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** The steps of each try folded into one line, newest first. "listening" rows are not tries. */
export function summariseTries(rows: StoredTry[]): TrySummary[] {
  const by = new Map<string, StoredTry[]>();
  for (const r of rows) {
    if (r.step === "listening") continue;
    const key = `${r.user_id ?? ""}:${r.try_id}`;
    const list = by.get(key);
    if (list) list.push(r);
    else by.set(key, [r]);
  }
  const out: TrySummary[] = [];
  for (const list of by.values()) {
    list.sort((a, b) => a.happened_at.localeCompare(b.happened_at));
    const first = list[0];
    const has = (s: TryStep) => list.find((r) => r.step === s);
    const last = (s: TryStep) => [...list].reverse().find((r) => r.step === s);
    const trigger = list.find((r) => r.trigger)?.trigger ?? null;
    const withLesson = list.find((r) => r.session_id) ?? first;
    let outcome: TryOutcome = "open";
    let why = "";
    const saved = last("saved"), undone = last("undone"), cancelled = last("cancelled"), notSent = has("not_sent");
    const answer = last("answer"), err = last("error"), ignored = last("ignored");
    if (undone) { outcome = "undone"; why = text(undone.detail.text) || "Undone"; }
    else if (saved) { outcome = "saved"; why = text(saved.detail.text) || "Saved"; }
    else if (cancelled) { outcome = "cancelled"; why = text(cancelled.detail.text) || "Cancelled"; }
    else if (notSent) { outcome = "dropped"; why = NOT_SENT_WORDS[text(notSent.detail.reason)] ?? "Not sent"; }
    else if (answer && answer.detail.ok === false) { outcome = "refused"; why = REFUSAL_WORDS[text(answer.detail.code)] ?? "Refused"; }
    else if (answer && answer.detail.intent === "none") { outcome = "not_understood"; why = text(answer.detail.reason) || "No command was understood"; }
    else if (err) { outcome = "error"; why = text(err.detail.text) || "Something failed"; }
    else if (ignored) { outcome = "not_understood"; why = text(ignored.detail.text) || "Nothing was done"; }
    else if (answer) { outcome = "open"; why = "Understood; the card was left waiting"; }
    else if (has("sent")) { outcome = "open"; why = "Sent; no answer was recorded"; }
    else { outcome = "open"; why = "Heard; nothing more was recorded"; }
    out.push({
      tryId: first.try_id,
      at: first.happened_at,
      userId: first.user_id ?? null,
      classId: withLesson.class_id,
      sessionId: withLesson.session_id,
      trigger,
      outcome,
      why,
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export interface TryCounts {
  tries: number;
  saved: number;
  /** Why the others were not saved, most frequent first. */
  reasons: { why: string; count: number }[];
}

export function countTries(list: TrySummary[]): TryCounts {
  const reasons = new Map<string, number>();
  let saved = 0;
  for (const t of list) {
    if (t.outcome === "saved") saved++;
    else if (t.outcome !== "undone" && t.outcome !== "cancelled") reasons.set(t.why, (reasons.get(t.why) ?? 0) + 1);
  }
  return {
    tries: list.length,
    saved,
    reasons: [...reasons.entries()].map(([why, count]) => ({ why, count })).sort((a, b) => b.count - a.count),
  };
}

/** Admin > Fix it: the line about voice points, from the tries of the last days. */
export interface TriesWords {
  level: "ok" | "act" | "info";
  title: string;
  why: string;
  /** What to do, or null when nothing needs doing. */
  fix: string | null;
}

const FIXES: [RegExp, string][] = [
  [/register was not taken/i, "Take the register at the start of the lesson: voice points only knows children marked Present or Late."],
  [/No lesson open/i, "Commands work from 10 minutes before a lesson until the end of that day. Check the lesson is on the timetable."],
  [/did not sound like the teacher/i, "Wear the clip-on mic and choose it as the teacher microphone in the class recorder, or use the talk key."],
  [/could not be reached|service failed/i, "Check the internet connection in the classroom. If it happens every time, the listening service needs a look."],
  [/Two lessons at once/i, "Pick the class in Classroom tools > Voice points when two lessons run at once."],
  [/No command was understood|Nothing was done/i, "Start with HEC and add, give or take, then the points and the name: \"HEC add 5 to Bella\"."],
];

export function triesWords(counts: TryCounts, days: number): TriesWords {
  const span = days === 1 ? "today" : `in the last ${days} days`;
  if (!counts.tries) {
    return {
      level: "info",
      title: "No voice command was tried",
      why: `Nobody said "HEC add ..." or pressed the talk key ${span}, or voice points is off on the classroom laptop.`,
      fix: "On the classroom laptop: Classroom tools > Voice points > switch it On (once).",
    };
  }
  const top = counts.reasons[0] ?? null;
  const share = `${counts.saved} of ${counts.tries} voice commands were saved ${span}`;
  if (counts.saved === 0 || (counts.tries >= 5 && counts.saved / counts.tries < 0.5)) {
    const fix = top ? (FIXES.find(([re]) => re.test(top.why))?.[1] ?? null) : null;
    return {
      level: "act",
      title: counts.saved === 0 ? "Voice points saved nothing" : "Voice points misses most commands",
      why: `${share}.${top ? ` Most often: ${top.why.toLowerCase()} (${top.count}).` : ""}`,
      fix,
    };
  }
  return {
    level: "ok",
    title: "Voice points works",
    why: `${share}.${top ? ` Most frequent miss: ${top.why.toLowerCase()} (${top.count}).` : ""}`,
    fix: null,
  };
}
