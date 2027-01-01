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

/**
 * The version of the rules a try was made under, written on its "heard" row (`detail.v`). Raise it
 * when a change is meant to make tries succeed that failed before, so Admin > Fix it judges voice
 * points by the tries made since, not by the ones the change was made for.
 *   1  (no `v`) 10 Dec 2026, as launched.
 *   2  11 Dec 2026: the listening service is asked with a thinking setting its model takes, a slow or
 *      failed ask is asked again; the Talk button's own click is not the command; Talk says "no lesson"
 *      at once.
 *   3  1 Jan 2027: a command ends about 1 s after the teacher stops, also in a noisy room; the teacher's
 *      microphone is found under any of its Windows names; a name heard nearly right is offered; up to 500 points.
 */
export const TRY_RULES = 3;
/** When each version went out, for the sentence on Fix it. */
export const TRY_RULES_DATES: Record<number, string> = { 2: "11 Dec 2026", 3: "1 Jan 2027" };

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
  /**
   * Does it count as a command voice points should have saved? Not when no lesson was open for
   * points, when the talk key was pressed and nothing was said, or when it was a "yes" / "cancel"
   * to a card or an "undo" (the award's own try carries the outcome).
   */
  counts: boolean;
  /** The rules it was made under (TRY_RULES at the time; 1 when the row says nothing). */
  v: number;
  /* ---- for the class figures (11 Dec 2026); the rows say these only from that day on */
  /** A lesson was running when it was heard. null: the row does not say (made before 11 Dec 2026). */
  inLesson: boolean | null;
  /** The talk key was pressed while another window was in front (the laptop's app heard it): where. */
  where: string | null;
  /** Was the lesson's register saved when it was said? null: no answer came back, or the row does not say. */
  registerSaved: boolean | null;
  /**
   * Points for a child the register had as Absent or Excused: `waiting` for the register, `given`
   * once it had the child in the lesson, `dropped` (register saved with the child away, too old, or
   * the teacher's tap), `not_kept` (the command was not sure, so nothing waited). null: not such a try.
   */
  waited: "waiting" | "given" | "dropped" | "not_kept" | null;
  /**
   * It heard "HEC" and then there was no command in it, or it was not the teacher's voice: most
   * likely the room, not a command. Only for a spoken try; a press of the talk key is never one.
   */
  falseTrigger: boolean;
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
  no_attendance: "No child is on this lesson's register",
  not_teacher: "Not this class's teacher",
  bad_audio: "The clip could not be read",
  model_failed: "The listening service failed",
  rate_limited: "Too many commands in ten minutes",
  unreachable: "The listening service could not be reached",
};

const WAITING_WORDS = "The child is marked absent: the points wait for the register";
const NOT_KEPT_WORDS = "The child is marked absent and the command was not sure, so nothing was kept";

/** Not-sent reasons that are nobody's miss: nothing was there to save, or nothing was said. */
const NOT_A_MISS: ReadonlySet<string> = new Set(["no_lesson", "nothing_said"]);

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** Why the listening service failed, as far as the row says (`why` is there from version 2 on). */
function serviceFailure(detail: Record<string, unknown>): string {
  const why = text(detail.why);
  if (why === "timeout") return "The listening service was too slow";
  if (why === "no_key") return "The listening service is not set up";
  if (why === "cut_off" || why === "empty") return "The listening service gave no usable answer";
  return REFUSAL_WORDS.model_failed;
}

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
    let counts = true;
    // The first "saved" is the award; a later one may be "Learnt your voice a little better ...".
    const saved = has("saved"), undone = last("undone"), cancelled = last("cancelled"), notSent = has("not_sent");
    const answer = last("answer"), err = last("error"), ignored = last("ignored");
    const intent = answer ? text(answer.detail.intent) : "";
    const waitRow = list.find((r) => r.step === "ignored" && r.detail.waiting === true);
    const awayRow = list.find((r) => r.step === "ignored" && !!text(r.detail.away));
    let waited: TrySummary["waited"] = null;
    if (undone) { outcome = "undone"; why = text(undone.detail.text) || "Undone"; }
    else if (saved) { outcome = "saved"; why = text(saved.detail.text) || "Saved"; }
    else if (cancelled) {
      outcome = "cancelled";
      why = text(cancelled.detail.text) || "Cancelled";
      // Waiting points that were dropped: the child was not in the lesson, so nothing was missed.
      if (text(cancelled.detail.dropped)) { waited = "dropped"; counts = false; }
    }
    // The child was marked Absent or Excused (11 Dec 2026): the points wait for the register...
    else if (waitRow) { outcome = "open"; why = WAITING_WORDS; counts = false; waited = "waiting"; }
    // ...unless the command was not sure: then nothing was kept.
    else if (awayRow) { outcome = "not_understood"; why = NOT_KEPT_WORDS; waited = "not_kept"; }
    else if (notSent) {
      const reason = text(notSent.detail.reason);
      outcome = "dropped";
      why = NOT_SENT_WORDS[reason] ?? "Not sent";
      counts = !NOT_A_MISS.has(reason);
    }
    else if (answer && answer.detail.ok === false) {
      const code = text(answer.detail.code);
      outcome = "refused";
      why = code === "model_failed" ? serviceFailure(answer.detail) : REFUSAL_WORDS[code] ?? "Refused";
    }
    else if (answer && intent === "none") { outcome = "not_understood"; why = text(answer.detail.reason) || "No command was understood"; }
    else if (err) { outcome = "error"; why = text(err.detail.text) || "Something failed"; }
    else if (ignored) { outcome = "not_understood"; why = text(ignored.detail.text) || "Nothing was done"; }
    // "HEC yes" / "HEC cancel": the card it was said to carries the outcome, in its own try.
    else if (answer && (intent === "confirm" || intent === "cancel")) { outcome = "open"; why = intent === "confirm" ? "Said yes to a waiting card" : "Said cancel to a card"; counts = false; }
    else if (answer && intent === "undo") { outcome = "open"; why = "Said undo"; }
    else if (answer) { outcome = "open"; why = "Understood; the card was left waiting"; }
    else if (has("sent")) { outcome = "open"; why = "Sent; no answer was recorded"; }
    else { outcome = "open"; why = "Heard; nothing more was recorded"; }
    // "HEC undo" and a tap on Undo are not awards: the award they removed has its own try.
    if (intent === "undo" || (undone && !saved)) counts = false;
    if (saved && saved.detail.afterRegister === true && !undone) waited = "given";
    let v = 1;
    for (const r of list) if (typeof r.detail.v === "number" && r.detail.v > v) v = r.detail.v;
    const heard = has("heard");
    const spoken = trigger === "phrase" || trigger === "samples";
    const notSentWhy = notSent ? text(notSent.detail.reason) : "";
    const falseTrigger = spoken && !saved && !cancelled && !undone &&
      (notSentWhy === "not_teacher" || notSentWhy === "too_short" || (!!answer && answer.detail.ok === true && intent === "none"));
    const reg = list.find((r) => r.step === "answer" && typeof r.detail.registerSaved === "boolean");
    out.push({
      tryId: first.try_id,
      at: first.happened_at,
      userId: first.user_id ?? null,
      classId: withLesson.class_id,
      sessionId: withLesson.session_id,
      trigger,
      outcome,
      why,
      counts,
      v,
      inLesson: heard && typeof heard.detail.lessonNow === "boolean" ? heard.detail.lessonNow : null,
      where: list.map((r) => (r.step === "heard" ? text(r.detail.where) : "")).find(Boolean) ?? null,
      registerSaved: reg ? reg.detail.registerSaved === true : null,
      waited,
      falseTrigger,
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export interface TryCounts {
  /** Commands voice points should have saved (TrySummary.counts). */
  tries: number;
  saved: number;
  /** Tries made when no lesson was open for points: not a miss, but worth a sentence. */
  outside: number;
  /** Why the others were not saved, most frequent first. */
  reasons: { why: string; count: number }[];
}

export function countTries(list: TrySummary[]): TryCounts {
  const reasons = new Map<string, number>();
  let saved = 0, tries = 0, outside = 0;
  for (const t of list) {
    if (!t.counts) {
      if (/No lesson open/i.test(t.why)) outside++;
      continue;
    }
    tries++;
    if (t.outcome === "saved") saved++;
    else if (t.outcome !== "undone" && t.outcome !== "cancelled") reasons.set(t.why, (reasons.get(t.why) ?? 0) + 1);
  }
  return {
    tries,
    saved,
    outside,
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

// What to do says only what the person in the classroom can do. A slow or failing listening service
// is not the classroom's internet (10 Dec 2026: "check the internet connection" was shown for what
// was the service's own time limit); only "could not be reached" is.
const FIXES: [RegExp, string][] = [
  [/No child is on this lesson's register/i, "Check that the class has children enrolled for this lesson (Classes > the class > Students)."],
  [/marked absent and the command was not sure/i, "Mark the child present or late on the register, then say the command again."],
  [/did not sound like the teacher/i, "Wear the clip-on mic and choose it as the teacher microphone in the class recorder, or use the talk key."],
  [/could not be reached/i, "Check the internet connection in the classroom."],
  [/lesson is not open for points/i, "Commands work from 10 minutes before a lesson until the end of that day. Check the lesson is on the timetable."],
  [/service was too slow|service failed|no usable answer/i, "Nothing to do in the classroom: say the command again. The service is asked a second time by itself; if this stays the most frequent reason, it needs a look."],
  [/service is not set up/i, "The listening service has no key. It needs a look."],
  [/Two lessons at once/i, "Pick the class in Classroom tools > Voice points when two lessons run at once."],
  [/Too short to be a command/i, "After pressing Talk, say the whole command in one go: \"add 5 to Bella\"."],
  [/Still working on the command before/i, "Wait for the card of one command before saying the next."],
  [/No command was understood|Nothing was done|did not hear a points command|could not understand/i, "Start with HEC and add, give or take, then the points and the name: \"HEC add 5 to Bella\"."],
];

const OUTSIDE_FIX = "Commands work from 10 minutes before a lesson until the end of that day.";

export function triesWords(counts: TryCounts, days: number): TriesWords {
  const span = days === 1 ? "today" : `in the last ${days} days`;
  const outside = counts.outside
    ? ` ${counts.outside} more ${counts.outside === 1 ? "was" : "were"} tried when no lesson was open for points.`
    : "";
  if (!counts.tries) {
    if (counts.outside) {
      return {
        level: "info",
        title: "Voice commands were only tried outside lessons",
        why: `${counts.outside} ${counts.outside === 1 ? "try" : "tries"} ${span}, each when no lesson was open for points.`,
        fix: OUTSIDE_FIX,
      };
    }
    return {
      level: "info",
      title: "No voice command was tried",
      why: `Nobody said "HEC add ..." or pressed the talk key ${span}, or voice points is off on the classroom laptop.`,
      fix: "On the classroom laptop: Classroom tools > Voice points > switch it On (once).",
    };
  }
  const top = counts.reasons[0] ?? null;
  const share = `${counts.saved} of ${counts.tries} voice commands were saved ${span}`;
  const rate = counts.saved / counts.tries;
  // Under five tries only "nothing saved" is a verdict; from five on, four in five should save.
  if (counts.saved === 0 || (counts.tries >= 5 && rate < 0.8)) {
    const fix = top ? (FIXES.find(([re]) => re.test(top.why))?.[1] ?? null) : null;
    return {
      level: "act",
      title: counts.saved === 0 ? "Voice points saved nothing" : rate < 0.5 ? "Voice points misses most commands" : "Voice points misses some commands",
      why: `${share}.${top ? ` Most often: ${top.why.toLowerCase()} (${top.count}).` : ""}${outside}`,
      fix,
    };
  }
  return {
    level: "ok",
    title: "Voice points works",
    why: `${share}.${top ? ` Most frequent miss: ${top.why.toLowerCase()} (${top.count}).` : ""}${outside}`,
    fix: null,
  };
}

/**
 * The same line, judged by the tries made under the newest rules there are in the list (TRY_RULES at
 * most). Older tries are what the last change was made for: they stay in the list, and are named in
 * one sentence, but a fault that was fixed is not shown as a fault for seven more days.
 */
export function triesWordsSince(list: TrySummary[], days: number): TriesWords {
  const older = list.filter((t) => t.v < TRY_RULES);
  const current = list.filter((t) => t.v >= TRY_RULES);
  if (!older.length) return triesWords(countTries(current), days);
  const was = countTries(older);
  const date = TRY_RULES_DATES[TRY_RULES];
  const before = was.tries
    ? ` Before the update${date ? ` of ${date}` : ""}: ${was.saved} of ${was.tries} were saved${was.reasons[0] ? `, most often: ${was.reasons[0].why.toLowerCase()} (${was.reasons[0].count})` : ""}.`
    : "";
  if (!current.length) {
    return {
      level: "info",
      title: `No voice command was tried since the update${date ? ` of ${date}` : ""}`,
      why: `That update was made for the misses before it.${before}`,
      fix: "Try a few commands in the next lesson, then press Check again here.",
    };
  }
  const now = triesWords(countTries(current), days);
  return { ...now, why: `${now.why} Counted since the update${date ? ` of ${date}` : ""}.${before}` };
}

/* ------------------------------------------------------------------ the listening record */

/** What the "listening" rows say (the provider writes one when it starts and one every 15 minutes while it listens). */
export interface ListeningSum {
  /** Minutes it listened, from the beats. */
  mins: number;
  /** Seconds of speech its microphone heard in that time. */
  speechS: number;
  /** Wake phrases ("HEC add" ...) the device heard. */
  hits: number;
  /** Minutes it listened while a lesson was running and its microphone heard less than 5 s of speech per beat. */
  deafMins: number;
}

export function sumListening(rows: StoredTry[]): ListeningSum {
  const out: ListeningSum = { mins: 0, speechS: 0, hits: 0, deafMins: 0 };
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  for (const r of rows) {
    if (r.step !== "listening" || r.detail.beat !== true) continue;
    const mins = num(r.detail.mins);
    out.mins += mins;
    out.speechS += num(r.detail.speechS);
    out.hits += num(r.detail.hits);
    if (r.detail.lessonNow === true && r.detail.partial !== true && mins >= 5 && num(r.detail.speechS) < 5) out.deafMins += mins;
  }
  return out;
}

/** One sentence for Fix it, or null when there is no beat yet. */
export function listeningWords(sum: ListeningSum): string | null {
  if (!sum.mins) return null;
  const time = sum.mins >= 90 ? `${Math.round(sum.mins / 60)} hours` : `${sum.mins} minutes`;
  const heardSpeech = `${Math.round(sum.speechS / 60)} minutes of speech`;
  const said = sum.hits === 0 ? "never heard \"HEC add ...\" said" : `heard a spoken HEC command ${sum.hits} ${sum.hits === 1 ? "time" : "times"}`;
  const deaf = sum.deafMins >= 15 ? ` For ${sum.deafMins} of those minutes a lesson was running and its microphone heard almost nobody: if that laptop was in the lesson, check which microphone it uses.` : "";
  return `It listened for ${time}, heard ${heardSpeech} and ${said}.${deaf}`;
}

/* ------------------------------------------------------------------ the class figures */

/**
 * What the outside review of 11 Dec 2026 asked to be measured in real lessons, from the record alone:
 * how often a command works, how often the room sets it off, how often a point goes to the wrong
 * child, whether the talk key works from another window, and what happens before the register is
 * saved. Only tries whose rows say whether a lesson was running count (written from that day on).
 *
 * What the record cannot say: a "HEC" the laptop never heard leaves no row, so "said" counts the
 * commands it heard. And "wrong child" is read from what the teacher did next (took the points back
 * and gave the same points to another child within two minutes), which is a sign, not a proof.
 */
export interface ClassFigures {
  /** Tries whose rows say whether a lesson was running. */
  placed: number;
  /** Of those, made while a lesson was running. */
  inLesson: number;
  /** Minutes it listened while a lesson was running (from the beats). */
  lessonMins: number;
  /** Spoken "HEC ..." commands heard in lessons, without the likely false triggers. */
  said: { tries: number; saved: number };
  /** Talk key or Talk button in lessons; `otherWindow`: pressed while another window was in front. */
  key: { tries: number; saved: number; otherWindow: number; otherWindowSaved: number };
  /** In lessons: it heard "HEC" and found no command, or not the teacher's voice. */
  falseTriggers: number;
  /** In lessons: cancelled before it saved, or undone after. */
  takenBack: number;
  /** Of those: the same points were saved for another child within two minutes. */
  wrongChild: number;
  /** Commands answered while the lesson's register was not saved yet, and after it was. */
  beforeRegister: { tries: number; saved: number };
  afterRegister: { tries: number; saved: number };
  /** Points for a child marked away. */
  waiting: { now: number; given: number; dropped: number; notKept: number };
}

export const WRONG_CHILD_WINDOW_MS = 2 * 60_000;

/** "Bella +5 Speaking" -> the child and the points; null when the sentence is not an award's title. */
export function awardInTitle(why: string): { name: string; points: number } | null {
  const m = /^(?:Removed |Dropped )?(.+?) ([+\-\u2212]\d{1,3})(?=[ .:]|$)/.exec(why.trim());
  if (!m) return null;
  const points = Number(m[2].replace("\u2212", "-"));
  return Number.isInteger(points) && points !== 0 ? { name: m[1].trim(), points } : null;
}

export function classFigures(list: TrySummary[], rows: StoredTry[]): ClassFigures {
  const f: ClassFigures = {
    placed: 0,
    inLesson: 0,
    lessonMins: 0,
    said: { tries: 0, saved: 0 },
    key: { tries: 0, saved: 0, otherWindow: 0, otherWindowSaved: 0 },
    falseTriggers: 0,
    takenBack: 0,
    wrongChild: 0,
    beforeRegister: { tries: 0, saved: 0 },
    afterRegister: { tries: 0, saved: 0 },
    waiting: { now: 0, given: 0, dropped: 0, notKept: 0 },
  };
  for (const r of rows) {
    if (r.step === "listening" && r.detail.beat === true && r.detail.lessonNow === true && typeof r.detail.mins === "number") f.lessonMins += r.detail.mins;
  }
  const savedAwards = list
    .filter((t) => t.outcome === "saved")
    .map((t) => ({ t, a: awardInTitle(t.why), at: Date.parse(t.at) }))
    .filter((x) => x.a && Number.isFinite(x.at));
  for (const t of list) {
    if (t.waited === "waiting") f.waiting.now++;
    else if (t.waited === "given") f.waiting.given++;
    else if (t.waited === "dropped") f.waiting.dropped++;
    else if (t.waited === "not_kept") f.waiting.notKept++;
    if (t.registerSaved !== null && t.counts && !t.falseTrigger) {
      const side = t.registerSaved ? f.afterRegister : f.beforeRegister;
      side.tries++;
      if (t.outcome === "saved") side.saved++;
    }
    if (t.inLesson === null) continue;
    f.placed++;
    if (!t.inLesson) continue;
    f.inLesson++;
    const spoken = t.trigger === "phrase" || t.trigger === "samples";
    if (t.falseTrigger) f.falseTriggers++;
    else if (t.counts) {
      const savedNow = t.outcome === "saved";
      if (spoken) {
        f.said.tries++;
        if (savedNow) f.said.saved++;
      } else if (t.trigger === "key" || t.trigger === "button") {
        f.key.tries++;
        if (savedNow) f.key.saved++;
        if (t.where) {
          f.key.otherWindow++;
          if (savedNow) f.key.otherWindowSaved++;
        }
      }
    }
    // Taken back: a card cancelled before it saved, or an award undone (the row is on the undo's own try).
    if ((t.outcome === "cancelled" && t.waited !== "dropped") || t.outcome === "undone") {
      f.takenBack++;
      const a = awardInTitle(t.why);
      const at = Date.parse(t.at);
      if (a && Number.isFinite(at) && savedAwards.some((x) =>
        x.t.tryId !== t.tryId && x.t.userId === t.userId && x.t.sessionId === t.sessionId &&
        x.at > at && x.at - at <= WRONG_CHILD_WINDOW_MS && x.a!.points === a.points && x.a!.name !== a.name)) f.wrongChild++;
    }
  }
  return f;
}

const ofWords = (saved: number, tries: number) => `${saved} of ${tries} saved`;

/** The figures as plain sentences for Fix it. Empty when there is nothing to say yet. */
export function classFigureLines(f: ClassFigures): string[] {
  const out: string[] = [];
  const waitingAny = f.waiting.now + f.waiting.given + f.waiting.dropped + f.waiting.notKept > 0;
  if (!f.inLesson) {
    out.push(
      f.lessonMins >= 15
        ? `It listened through ${f.lessonMins} minutes of lessons and no command was made in them.`
        : "No command has been made during a lesson since these figures started (11 Dec 2026), so there is nothing to count yet.",
    );
  } else {
    out.push(
      f.said.tries
        ? `Said "HEC ...": ${ofWords(f.said.saved, f.said.tries)}. A HEC the laptop did not hear leaves no trace, so this counts the ones it heard.`
        : "Said \"HEC ...\": no spoken command was heard in a lesson.",
    );
    if (f.key.tries) {
      out.push(
        `Talk key or Talk button: ${ofWords(f.key.saved, f.key.tries)}.` +
          (f.key.otherWindow
            ? ` ${f.key.otherWindow} ${f.key.otherWindow === 1 ? "was" : "were"} pressed while another window was in front (${ofWords(f.key.otherWindowSaved, f.key.otherWindow)}).`
            : " None was pressed while another window was in front."),
      );
    } else out.push("Talk key or Talk button: not used in a lesson.");
    const every = f.falseTriggers && f.lessonMins >= 15 ? `, about one every ${Math.max(1, Math.round(f.lessonMins / f.falseTriggers))} minutes of lessons` : "";
    out.push(
      f.falseTriggers
        ? `The room set it off ${f.falseTriggers} ${f.falseTriggers === 1 ? "time" : "times"}${every} (it heard HEC, then no command or not the teacher's voice). None of these saved a point.`
        : "The room did not set it off.",
    );
    out.push(
      f.takenBack
        ? `Taken back by the teacher: ${f.takenBack}. ${f.wrongChild ? `${f.wrongChild} of them ${f.wrongChild === 1 ? "looks" : "look"} like the wrong child (the same points went to another child within two minutes).` : "None looks like the wrong child."}`
        : "No point was taken back, so none went to the wrong child that the teacher noticed.",
    );
  }
  if (f.beforeRegister.tries || f.afterRegister.tries) {
    out.push(
      `Before the register was saved: ${f.beforeRegister.tries ? ofWords(f.beforeRegister.saved, f.beforeRegister.tries) : "no command"}. After it was saved: ${f.afterRegister.tries ? ofWords(f.afterRegister.saved, f.afterRegister.tries) : "no command"}.`,
    );
  }
  if (waitingAny) {
    out.push(
      `Points for a child marked absent: ${f.waiting.now} waiting for the register, ${f.waiting.given} given once the child was marked present, ${f.waiting.dropped} dropped` +
        (f.waiting.notKept ? `, ${f.waiting.notKept} not kept because the command was not sure.` : "."),
    );
  }
  return out;
}
