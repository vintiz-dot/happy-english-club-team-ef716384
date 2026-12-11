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
  return {
    at: str(c.at) || null, lines, secondRead: str(c.second_read) || "off", refreshed: c.refreshed === true,
    children: num(c.children), byModel: num(c.by_model), byRules: num(c.by_rules), recordsOnly: num(c.records_only), nothing: num(c.nothing),
    micsBelieved: typeof c.mics_believed === "boolean" ? c.mics_believed : null,
  };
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
  if (m.lines === "none") return "No recording transcript was read for this lesson, so each child's part comes from their records (points, work, attendance).";
  if (m.lines === "failed") return "The children's lines could not be read this time, so each child's part comes from their records. Write the children's parts again.";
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
  if (e.by === "records") return "From this child's records only (points, work, attendance).";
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
