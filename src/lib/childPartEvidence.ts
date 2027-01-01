/**
 * Each child's part of a lesson report, on the review page: where the words came from, said for the teacher.
 *
 * supabase/functions/_lib/child-highlights.ts writes each child's part from that child's own lines of the recording
 * and keeps what it used (`evidence`, staff only) and how the run went (`sources.children`). This file holds the
 * page's words and small decisions about them: nothing here writes a report, and nothing here reaches a family.
 *
 * Imports nothing: scripts/pgtest/child-highlights.test.mjs runs it.
 */

/** `draft.sources.children` as the draft function saved it, read for the page. */
export interface ChildrenMeta {
  /** When the parts were written (ISO), or null. */
  at: string | null;
  /** The recording's transcript: read, not there to read, or the read failed. */
  lines: "ok" | "none" | "failed";
  /** How the AI's read of the children's lines went: ok, partly, off, nothing_to_read, no_time, timeout, no_key, failed, error. */
  secondRead: string;
  /** Written by "Write the children's parts again" (the rest of the draft was kept). */
  refreshed: boolean;
  children: number; byModel: number; byRules: number; recordsOnly: number; nothing: number;
  /** Whether the lesson monitor vouched for the mics (the teacher's own mic worked as a reference); null when not said. */
  micsBelieved: boolean | null;
  /** Optional safe reason code when 0 children were named in this recording. */
  whyNone?: string;
  /** Optional unanswered voice questions count when 0 children were named. */
  unansweredVoices?: number;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Null for a draft built before the engine (no `sources.children`): the page then offers to write the parts. */
export function readChildrenMeta(sources: unknown): ChildrenMeta | null {
  const c = obj(obj(sources).children);
  if (!str(c.engine)) return null;
  const lines = c.lines === "ok" || c.lines === "failed" ? c.lines : "none";
  const whyNone = /^[a-z_]{1,40}$/.test(str(c.why_none)) ? str(c.why_none) : "";
  const out: ChildrenMeta = {
    at: str(c.at) || null, lines, secondRead: str(c.second_read) || "off", refreshed: c.refreshed === true,
    children: num(c.children), byModel: num(c.by_model), byRules: num(c.by_rules), recordsOnly: num(c.records_only), nothing: num(c.nothing),
    micsBelieved: typeof c.mics_believed === "boolean" ? c.mics_believed : null,
  };
  if (whyNone) {
    out.whyNone = whyNone;
    if (typeof c.unanswered_voices === "number" && Number.isFinite(c.unanswered_voices)) {
      out.unansweredVoices = Math.max(0, Math.trunc(c.unanswered_voices));
    }
  }
  return out;
}

// ------------------------------------------------------------------ the section's own lines (staff only)

/** Said in place of the summary for a draft built before the engine. */
export const OLD_PARTS_LINE = "These parts were written before the app read each child's own lines. Write the children's parts again to quote what each child said.";

/**
 * "Write the children's parts again" sends the lesson as `children_of` with no `session_id`, so that a copy of the
 * function from before that request refuses it and starts nothing (with a flag beside `session_id` it would have
 * rebuilt the whole draft). The site goes live minutes before the functions on every update, so this can be met.
 */
export const CHILD_PARTS_NOT_YET = "This part of the app is still being updated, so nothing was started. Try again in a few minutes.";
/** What the function answered, as the words to show: an older copy's refusal becomes CHILD_PARTS_NOT_YET. */
export function childPartsRefusal(said: string): string {
  return /session_id is required/i.test(said) ? CHILD_PARTS_NOT_YET : said;
}

/** How many parts quote the child's own words, in one or two sentences. */
export function partsSummary(m: ChildrenMeta): string {
  if (m.lines === "none") return "No recording transcript was read for this lesson, so each child's part comes from your taps and the child's written work.";
  if (m.lines === "failed") return "The children's lines could not be read this time, so each child's part comes from your taps and the child's written work. Write the children's parts again.";
  const own = m.byModel + m.byRules, without = m.recordsOnly + m.nothing;
  if (!own) return "No line of this recording is tied to a child yet, so no part quotes a child's own words. Each child says why below.";
  const first = `${own} ${plural(own, "child's part quotes", "children's parts quote")} their own words from the recording.`;
  return without ? `${first} ${without} ${plural(without, "has", "have")} no line of their own to quote: each says why below.` : first;
}

/** Why the AI did not write the parts (the app copied the clearest lines itself), or null when it did. */
export function readTrouble(m: ChildrenMeta): string | null {
  if (m.lines !== "ok") return null;
  const copied = "the app copied each child's clearest line itself";
  switch (m.secondRead) {
    case "ok": case "nothing_to_read": return null;
    case "timeout": case "no_time": return `The AI ran out of time, so ${copied}. Write the children's parts again to give it another go.`;
    case "partly": return "The AI wrote for only some of the children this time. For the others the app copied the clearest line itself. Write the children's parts again to give it another go.";
    case "no_key": return `The AI service is not set up, so ${copied}.`;
    case "off": return `The AI's read of each child's lines is switched off, so ${copied}.`;
    default: return `The AI could not write the children's parts this time, so ${copied}. Write the children's parts again to try once more.`;
  }
}

/** Said when the lesson monitor did not vouch for the mics: why words heard at a child's mic are mostly not quoted. */
export function micsLine(m: ChildrenMeta): string | null {
  return m.lines === "ok" && m.micsBelieved === false
    ? "In this recording the teacher's voice is on the children's mics too, so words heard at a child's mic are mostly not quoted. Voices you name and children you tap are."
    : null;
}

// ------------------------------------------------------------------ are the parts out of date?

/** What changed in the lesson's recording since, as the page read it (null: this person cannot read it). */
export interface PartsFreshness {
  /** When the lesson's newest transcript was made. */
  reportMadeAt: string | null;
  /** When each answered voice question was answered. */
  answeredAt: string[];
  /** Voice questions still waiting for an answer. */
  waiting: number;
  /** When the mic board was last changed. */
  boardAt: string | null;
  /** Why automatic child naming named nobody in this report (derived from the monitor report body, even on older drafts). */
  whyNone?: string | null;
}

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Derive why automatic child naming named nobody directly from a lesson_monitor_reports body (zero imports, pure). */
export function whyNobodyNamedFromBody(body: unknown, unansweredVoices = 0): string | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = obj(body);
  const mics = b.mics && typeof b.mics === "object" && !Array.isArray(b.mics) ? obj(b.mics) : null;
  const tracks = mics ? arr(mics.tracks).filter((t) => typeof t === "string" && /^mic[1-8]$/.test(t)) : [];
  if (!mics || tracks.length === 0) return "no_mics";
  const enrol = obj(mics.enrol);
  const mf = obj(enrol.mic_first);
  const mfLive = obj(mf.live);
  if (mfLive.on === false) return "silent_testing";
  const stated = str(mfLive.why_none) || str(enrol.why_none);
  if (stated && /^[a-z_]{1,40}$/.test(stated) && stated !== "no_clear_match") return stated;
  const rc = arr(enrol.roll_call).map(obj);
  const taps = num(enrol.turns);
  if (rc.length === 0 && taps <= 0) return "no_roll_call_or_taps";
  if (rc.length > 0 && rc.every((r) => r.outcome === "refused")) {
    const reasons = rc.map((r) => str(r.reason));
    if (reasons.includes("too_little_speech")) return "roll_call_too_short";
    if (reasons.some((x) => x === "no_mic_heard" || x === "no_audio")) return "roll_call_no_mic";
    if (reasons.some((x) => x === "not_one_voice" || x === "mic_unclear")) return "roll_call_mixed";
    return "roll_call_refused";
  }
  const mfTurns = obj(mf.turns);
  if (num(mfTurns.all) > 0 && num(mfTurns.bound) === 0) return "turns_not_bound";
  const shown = obj(mf.shown);
  const second = obj(mf.second);
  const anchored = Math.max(num(second.anchored), num(shown.anchored));
  const teacherAnchor = second.teacher_anchor === true || shown.teacher_anchor === true;
  if (Object.keys(mf).length > 0 && anchored + (teacherAnchor ? 1 : 0) <= 1) return "single_voice";
  if (unansweredVoices > 0) return "voices_waiting";
  return stated && /^[a-z_]{1,40}$/.test(stated) ? stated : "no_clear_match";
}

/**
 * Plain-English explanation + next-time reminder when 0 children were named in a lesson report.
 * Always explains WHY nobody was named and reminds the teacher when there has been no voice roll call.
 */
export function nobodyNamedWords(
  why: string | null | undefined,
  unansweredVoices = 0,
): { reason: string; reminder: string | null; needsRollCall: boolean } | null {
  if (!why) return null;
  const waitingLine = unansweredVoices > 0
    ? ` ${unansweredVoices} voice ${plural(unansweredVoices, "question is", "questions are")} also waiting under Who spoke: name ${plural(unansweredVoices, "it", "them")} there, then press Write the children's parts again.`
    : "";
  switch (why) {
    case "no_mics":
      return {
        reason: "Why nobody was named: no child microphone files were included in this report, so automatic child naming could not run.",
        reminder: "After each lesson, plug the children's Lark transmitters into the classroom laptop, tick them and press Upload.",
        needsRollCall: false,
      };
    case "no_roll_call_or_taps":
      return {
        reason: "Why nobody was named: this lesson had no voice roll call and no tapped speaking turns. Automatic child naming needs a voice roll call (or tapped turns) in the lesson to tie each microphone and voice to a child.",
        reminder: `Run Voice roll call at the start of each lesson — one child at a time on their own microphone for about 30 seconds of clear speech.${waitingLine}`,
        needsRollCall: true,
      };
    case "roll_call_too_short":
      return {
        reason: "Why nobody was named: the voice roll call turns in this lesson had too little clear speech to identify each child's voice reliably.",
        reminder: `At the start of the next lesson, let each child read and speak for about 30 seconds at their own microphone during Voice roll call.${waitingLine}`,
        needsRollCall: true,
      };
    case "roll_call_no_mic":
      return {
        reason: "Why nobody was named: the children's microphones did not pick up the voice roll call (transmitters were off, not recording yet, or too far away).",
        reminder: `Switch every child's transmitter on and press record before starting Voice roll call, with each child about a hand's width from their microphone.${waitingLine}`,
        needsRollCall: true,
      };
    case "roll_call_mixed":
      return {
        reason: "Why nobody was named: more than one voice or microphone was heard during the voice roll call turns, so no single child's voice could be isolated.",
        reminder: `During Voice roll call, let one child speak at a time at their own microphone while classmates and adults stay quiet.${waitingLine}`,
        needsRollCall: true,
      };
    case "roll_call_refused":
      return {
        reason: "Why nobody was named: none of this lesson's voice roll call turns had enough clean single-child speech to anchor a child's voice.",
        reminder: `At the start of the next lesson, let each child speak clearly for about 30 seconds alone at their own microphone during Voice roll call.${waitingLine}`,
        needsRollCall: true,
      };
    case "turns_not_bound":
      return {
        reason: "Why nobody was named: the tapped speaking turns in this lesson were too short or not clearly loudest on one child's microphone.",
        reminder: `Run Voice roll call at the start of the next lesson — one child at a time on their own microphone for about 30 seconds.${waitingLine}`,
        needsRollCall: true,
      };
    case "silent_testing":
      return {
        reason: "Why nobody was named automatically: automatic child naming is currently in silent testing mode, so no name is applied without your confirmation.",
        reminder: unansweredVoices > 0
          ? `Open Who spoke to answer the ${unansweredVoices} waiting voice ${plural(unansweredVoices, "question", "questions")}, then press Write the children's parts again.`
          : "Open Who spoke to check and name any voice groups for this lesson.",
        needsRollCall: false,
      };
    case "single_voice":
      return {
        reason: "Why nobody was named: only one voice anchor was heard in this lesson, so the app had no second voice to compare against safely.",
        reminder: `Check that the teacher's microphone is worn and sending sound, and run Voice roll call for each child (~30 seconds each).${waitingLine}`,
        needsRollCall: true,
      };
    case "voices_waiting":
      return {
        reason: "Why nobody was named: automatic naming was not certain enough to name a child on its own, and the voice questions for this lesson have not been answered yet.",
        reminder: unansweredVoices > 0
          ? `Open Who spoke to name the ${unansweredVoices} waiting voice ${plural(unansweredVoices, "question", "questions")}, then press Write the children's parts again.`
          : "Open Who spoke to name the waiting voice questions, then press Write the children's parts again.",
        needsRollCall: false,
      };
    case "no_clear_match":
    default:
      return {
        reason: "Why nobody was named: outside the roll call, no clip on a child's microphone matched one child's voice closely enough to name with certainty.",
        reminder: waitingLine ? waitingLine.trim() : null,
        needsRollCall: false,
      };
  }
}

const after = (a: string | null, b: string | null): boolean => {
  const x = a ? Date.parse(a) : NaN, y = b ? Date.parse(b) : NaN;
  return Number.isFinite(x) && Number.isFinite(y) && x > y;
};

/** What the parts do not know yet, one sentence each. Empty: they are up to date, or it cannot be told. */
export function staleReasons(writtenAt: string | null, f: PartsFreshness | null): string[] {
  if (!writtenAt || !f) return [];
  const out: string[] = [];
  if (after(f.reportMadeAt, writtenAt)) out.push("The recording was read again after these parts were written.");
  const named = f.answeredAt.filter((t) => after(t, writtenAt)).length;
  if (named) out.push(`You named ${named} ${plural(named, "voice", "voices")} after these parts were written.`);
  if (after(f.boardAt, writtenAt)) out.push("The mic board changed after these parts were written.");
  return out;
}

// ------------------------------------------------------------------ one child's block (staff only)

/** Who wrote the child's highlight, in a sentence. */
export function writtenBy(e: { by: string; level: string }): string {
  if (e.level === "absent") return "Marked absent or excused for this lesson, so no part was written.";
  if (e.by === "model") return "The AI wrote this from the lines below. The app copied each quote from the recording.";
  if (e.by === "rules") return "The app copied the clearest lines tied to this child. Add what was going on if you like.";
  if (e.by === "records") return "Typed by hand, or kept from the saved report.";
  if (e.by === "tap") return "Written from what you tapped for this child.";
  return "No part was written for this child.";
}

/** How a line is tied to the child. */
export function howWords(how: string): string {
  switch (how) {
    case "named": return "a voice you named";
    case "tapped": return "you tapped this child";
    case "mic": return "heard at this child's mic";
    case "teacher": return "a line that names this child";
    case "work": return "handed-in work";
    case "points": return "points given in the lesson";
    default: return "";
  }
}

/** A line's words as a quote would hold them: no loose punctuation at the ends. */
export const quoteText = (text: string): string => text.replace(/\s+/g, " ").trim().replace(/^[\s,;:.-]+/, "").replace(/[\s,;:.-]+$/, "");

/** Whether a line is already quoted in the highlight. */
export function lineAdded(highlight: string, text: string): boolean {
  const q = quoteText(text);
  return !!q && highlight.includes(q);
}

/**
 * The highlight with a line the teacher vouches for (one heard at the child's mic, which the app would not quote by
 * itself). The words are copied; the sentence around them is fixed. The Vietnamese gets its sentence when it is in
 * step with the English (both empty, or both written).
 */
export function addLine(part: { highlight: string; highlight_vi: string }, fullName: string, text: string): { highlight: string; highlight_vi: string } {
  const q = quoteText(text);
  const name = fullName.replace(/\s+/g, " ").trim();
  if (!q || !name || lineAdded(part.highlight, text)) return { highlight: part.highlight, highlight_vi: part.highlight_vi };
  const stop = /[!?…]$/.test(q) ? "" : ".";
  const en = part.highlight.trim(), vi = part.highlight_vi.trim();
  const join = (a: string, b: string) => (a ? `${/[.!?…”"]$/.test(a) ? a : `${a}.`} ${b}` : b);
  return {
    highlight: join(en, en ? `${name} also said: “${q}”${stop}` : `In this lesson ${name} said: “${q}”${stop}`),
    highlight_vi: !en || vi ? join(vi, vi ? `${name} cũng nói: “${q}”${stop}` : `Trong buổi học, ${name} đã nói: “${q}”${stop}`) : part.highlight_vi,
  };
}
