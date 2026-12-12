// Suggested mic board. Pure; imports nothing (the mic-board-suggest test loads it on its own).
//
// Owner, 5 Dec 2026: children never sit in the same place two lessons running, so nothing from an EARLIER lesson
// is suggested (no last-lesson seats, no older seats, no older voice hints). The one suggestion left is from the
// SAME lesson: once its report exists, the engine's mics.map_suggestions say at which mic each child's confidently
// matched voice was mostly heard. That is shown on the after-class seating chart, marked as a guess, for the
// teacher to check and confirm. Before the report (in class) the board starts empty. Nothing here saves anything.

export type BoardMic = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type SeatSource = "voice";
export const MAX_PER_MIC = 2;

export interface SeatSuggestion {
  mic: BoardMic | null;
  source: SeatSource | null;
  /** Every suggestion is a guess the teacher checks. */
  guess: boolean;
  /** Plain words for the teacher, e.g. "Voice heard mostly at mic 3 in this lesson". */
  why: string;
}

const isMic = (n: unknown): n is BoardMic => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 8;
/** "mic3" / "3" / 3 -> 3; anything else (the room, the teacher) -> null. */
export function micNumber(v: unknown): BoardMic | null {
  if (isMic(v)) return v;
  const m = typeof v === "string" ? /^(?:mic)?\s*([1-4])$/i.exec(v.trim()) : null;
  return m ? (Number(m[1]) as BoardMic) : null;
}

/** The engine's strongest "heard mostly at mic M" per child, from this lesson's map_suggestions as stored. */
function voiceHints(raw: unknown): Map<string, { mic: BoardMic; seconds: number }> {
  const out = new Map<string, { mic: BoardMic; seconds: number }>();
  if (!Array.isArray(raw)) return out;
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const s = x as Record<string, unknown>;
    const id = typeof s.suggested === "string" ? s.suggested : null;
    const mic = micNumber(s.mic);
    const seconds = typeof s.seconds === "number" && Number.isFinite(s.seconds) ? s.seconds : null;
    if (!id || !mic || seconds === null) continue;
    const cur = out.get(id);
    if (!cur || seconds > cur.seconds) out.set(id, { mic, seconds });
  }
  return out;
}

/** The suggested board for this lesson's children, from THIS lesson's report hints only (null: no report yet). */
export function suggestBoard(childIds: string[], thisLessonHints: unknown): Record<string, SeatSuggestion> {
  const hints = voiceHints(thisLessonHints);
  const candidates = childIds
    .map((id, idx) => ({ id, idx, hint: hints.get(id) }))
    .filter((c): c is { id: string; idx: number; hint: { mic: BoardMic; seconds: number } } => !!c.hint)
    .sort((a, b) => b.hint.seconds - a.hint.seconds || a.idx - b.idx);

  const counts = new Map<BoardMic, number>();
  const assigned = new Map<string, { mic: BoardMic; seconds: number }>();
  for (const c of candidates) {
    const n = counts.get(c.hint.mic) ?? 0;
    if (n >= MAX_PER_MIC) continue;
    counts.set(c.hint.mic, n + 1);
    assigned.set(c.id, c.hint);
  }

  return Object.fromEntries(childIds.map((id) => {
    const h = assigned.get(id);
    return [id, h
      ? { mic: h.mic, source: "voice" as const, guess: true, why: `Voice heard mostly at mic ${h.mic} in this lesson` }
      : { mic: null, source: null, guess: false, why: "" }];
  }));
}

/** How many children have a voice guess, and how many have none, for the board's header. */
export function suggestionSummary(s: Record<string, SeatSuggestion>): { guesses: number; none: number } {
  const v = Object.values(s);
  return { guesses: v.filter((x) => x.guess).length, none: v.filter((x) => !x.mic).length };
}
