/**
 * _lib/voice-award-ask.ts - how the `voice-award` function asks the listening service (11 Dec 2026).
 *
 * WHY. The record of tries (public.voice_point_tries) for 10 Dec 2026: of 9 clips sent, 2 came back
 * "the listening service failed" and 1 "I could not understand that", and every answer took 5 to 7
 * seconds. Three faults, all ours:
 *   1. The model was asked for thinking level "minimal". gemini-3.8-flash refuses that level (400), so
 *      every command was asked twice, the second time with no level at all: the model's default,
 *      "medium". Thinking that long made a 3-second clip take 3.5 to 5.5 s.
 *   2. The answer was capped at 300 tokens, and thinking counts toward the cap: a long think left no
 *      room for the answer, which came back cut off and read as "I could not understand that".
 *   3. One ask, cut off at 6 s, never asked again: an answer that would have come at 6.5 s was thrown away.
 *
 * WHAT THIS FILE DECIDES (the function does the fetches):
 *   - `thinkingLadder`: the thinking settings to try for a model, lightest first that the model takes.
 *     A 400 moves one step down for that ask; the step that worked is remembered by the function.
 *   - `askWithHedge`: ask; if no answer after `hedgeMs`, ask a second time beside the first and take
 *     whichever answers first; a failed ask is replaced at once; everything stops at `totalMs`.
 *   - `readAnswerJson`: the model's text as an object, or null when it is empty or cut off (a failed
 *     ask, to be asked again, not "nothing was said").
 *
 * Imports nothing. scripts/pgtest/voice-award-ask.test.mjs holds it.
 */

/** One `generationConfig.thinkingConfig`, or null to send none (the model's own default). */
export type ThinkingRung = Record<string, string | number> | null;

/**
 * Thinking settings to try, in order (Gemini API "thinking" page, read 11 Dec 2026):
 *   - 3.8 Flash and 4 Argon: low | medium (default) | high. "minimal" is an error.
 *   - 3.6 Flash, 3 Flash, 3.x Flash-Lite: "minimal" is allowed (and is Flash-Lite's default).
 *   - 2.5 Flash / Flash-Lite: no levels; thinkingBudget 0 switches thinking off.
 * A model this does not know starts at "low", which every level-taking model accepts.
 */
export function thinkingLadder(model: string): ThinkingRung[] {
  const m = String(model || "").toLowerCase();
  if (/gemini-2\.5-(flash|flash-lite)/.test(m)) return [{ thinkingBudget: 0 }, null];
  if (/gemini-2\.5/.test(m)) return [{ thinkingBudget: 128 }, null];
  if (/flash-lite|gemini-3\.6-flash|gemini-3-flash|gemini-3\.0-flash/.test(m)) {
    return [{ thinkingLevel: "minimal" }, { thinkingLevel: "low" }, null];
  }
  return [{ thinkingLevel: "low" }, { thinkingLevel: "minimal" }, null];
}

/** "low", "minimal", "budget 0" or "default": for the record of tries. */
export function rungName(r: ThinkingRung): string {
  if (!r) return "default";
  if (typeof r.thinkingLevel === "string") return r.thinkingLevel;
  if (typeof r.thinkingBudget === "number") return `budget ${r.thinkingBudget}`;
  return "default";
}

/** The model's text as a JSON object. null: empty, cut off or not an object. */
export function readAnswerJson(text: unknown): Record<string, unknown> | null {
  if (typeof text !== "string") return null;
  let t = text.trim();
  if (!t) return null;
  // Some models fence JSON even when told the mime type.
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  if (fenced) t = fenced[1].trim();
  try {
    const v = JSON.parse(t);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The second ask starts when the first has not answered after this long. */
export const HEDGE_MS = 3500;
/** One ask is given up after this long. */
export const ATTEMPT_MS = 8000;
/** The teacher is answered, one way or the other, within this long of the first ask. */
export const TOTAL_MS = 11000;
/** Never more asks than this for one command. */
export const MAX_TRIES = 3;
/** A failed ask is not replaced when less than this is left before `totalMs`. */
export const MIN_LEFT_MS = 1500;

export type AttemptResult<T> =
  | { ok: true; value: T }
  /** `fatal`: asking again would fail the same way (a refused key, a model that does not exist). */
  | { ok: false; why: string; fatal?: boolean };

export type AskOutcome<T> =
  | { ok: true; value: T; tries: number; winner: number; ms: number }
  | { ok: false; why: string; tries: number; ms: number };

export interface AskOptions {
  hedgeMs?: number;
  attemptMs?: number;
  totalMs?: number;
  maxTries?: number;
  minLeftMs?: number;
  now?(): number;
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(t: unknown): void;
}

/**
 * Runs `attempt` up to `maxTries` times and answers with the first that succeeds.
 *   - `attempt(n, signal)`: n counts from 1; `signal` aborts when another ask won, this one ran out
 *     of time, or everything did. It never needs to throw: a throw counts as a failed ask.
 *   - The second ask starts beside the first after `hedgeMs` of no answer (once: there is never a
 *     third beside two). A failed ask is replaced at once while time and tries are left.
 *   - Why it failed, when all did: the last failure, or "timeout" when time ran out with an ask
 *     still unanswered.
 */
export function askWithHedge<T>(
  attempt: (n: number, signal: AbortSignal) => Promise<AttemptResult<T>>,
  o: AskOptions = {},
): Promise<AskOutcome<T>> {
  const hedgeMs = o.hedgeMs ?? HEDGE_MS;
  const attemptMs = o.attemptMs ?? ATTEMPT_MS;
  const totalMs = o.totalMs ?? TOTAL_MS;
  const maxTries = Math.max(1, o.maxTries ?? MAX_TRIES);
  const minLeftMs = o.minLeftMs ?? MIN_LEFT_MS;
  const now = o.now ?? (() => Date.now());
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = o.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));

  return new Promise<AskOutcome<T>>((resolve) => {
    const t0 = now();
    let started = 0;
    let running = 0;
    let settled = false;
    let lastWhy = "";
    const live = new Map<number, { ctl: AbortController; timer: unknown }>();
    let hedgeTimer: unknown = null;
    let totalTimer: unknown = null;

    const finish = (out: AskOutcome<T>) => {
      if (settled) return;
      settled = true;
      if (hedgeTimer !== null) clearTimer(hedgeTimer);
      if (totalTimer !== null) clearTimer(totalTimer);
      for (const a of live.values()) {
        clearTimer(a.timer);
        try { a.ctl.abort(); } catch { /* already gone */ }
      }
      live.clear();
      resolve(out);
    };

    const start = () => {
      if (settled || started >= maxTries) return;
      const n = ++started;
      running++;
      const ctl = new AbortController();
      let timedOut = false;
      const timer = setTimer(() => {
        timedOut = true;
        try { ctl.abort(); } catch { /* already gone */ }
      }, attemptMs);
      live.set(n, { ctl, timer });
      let p: Promise<AttemptResult<T>>;
      try {
        p = attempt(n, ctl.signal);
      } catch (e) {
        p = Promise.reject(e);
      }
      p.then(
        (r) => r,
        (): AttemptResult<T> => ({ ok: false, why: timedOut ? "timeout" : "network" }),
      ).then((r) => {
        const mine = live.get(n);
        if (mine) { clearTimer(mine.timer); live.delete(n); }
        if (settled) return;
        running--;
        // "=== true" and "=== false" on purpose: the functions are type-checked
        // without strict null checks, where a bare "if (r.ok)" does not narrow.
        if (r.ok === true) {
          finish({ ok: true, value: r.value, tries: started, winner: n, ms: now() - t0 });
          return;
        }
        if (r.ok !== false) return;
        lastWhy = timedOut ? "timeout" : r.why || "failed";
        if (r.fatal) {
          finish({ ok: false, why: lastWhy, tries: started, ms: now() - t0 });
          return;
        }
        const left = totalMs - (now() - t0);
        if (started < maxTries && left >= minLeftMs) start();
        else if (running === 0) finish({ ok: false, why: lastWhy, tries: started, ms: now() - t0 });
      });
    };

    totalTimer = setTimer(() => finish({ ok: false, why: "timeout", tries: started, ms: now() - t0 }), totalMs);
    start();
    if (maxTries > 1 && hedgeMs < totalMs) {
      hedgeTimer = setTimer(() => {
        hedgeTimer = null;
        // Only beside ONE unanswered ask: a failed first ask was replaced already.
        if (!settled && started === 1 && running === 1) start();
      }, hedgeMs);
    }
  });
}
