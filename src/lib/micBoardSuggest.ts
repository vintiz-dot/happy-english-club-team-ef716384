// Suggested mic board (5 Dec 2026): fill the board before class so the teacher only checks and confirms.
// Pure; imports nothing (the mic-board-suggest test loads it on its own).
//
// Where a child's suggested mic comes from, in this order:
//   1. "voice": in the latest earlier lesson the engine heard the child's confidently matched voice mostly at
//      another mic than the board said (the report's mics.map_suggestions). The board was probably wrong, so the
//      child probably sat there. A GUESS.
//   2. "last_lesson": the child's seat on the board of the class's latest earlier lesson that had a board.
//      Children keep their seats more often than not, but nobody checked that today.
//   3. "earlier": the child missed that lesson; their seat from the most recent lesson before it. A GUESS.
//   4. nothing: no seat known. The board leaves them without a mic (the engine then searches the whole class).
// Nothing here saves anything: the teacher's Confirm does. Every suggestion is shown with where it came from.

export type BoardMic = 1 | 2 | 3 | 4;
export type SeatSource = "voice" | "last_lesson" | "earlier";

/** One earlier lesson's board: its date (YYYY-MM-DD) and its seat rows. */
export interface PastBoard { sessionId: string; date: string; rows: { student_id: string; mic: number; at: string }[] }
/** One earlier lesson's engine hints: report.body.mics.map_suggestions, as stored. */
export interface PastVoiceHints { sessionId: string; date: string; hints: unknown }

export interface SeatSuggestion {
  mic: BoardMic | null;
  source: SeatSource | null;
  /** true for "voice" and "earlier": the teacher should look at these first. */
  guess: boolean;
  /** Plain words for the teacher, e.g. "Voice heard at mic 3 on 2 Dec (board said mic 2)". */
  why: string;
  /** The lesson the suggestion comes from. */
  fromDate: string | null;
}

const isMic = (n: unknown): n is BoardMic => n === 1 || n === 2 || n === 3 || n === 4;
/** "mic3" / "3" / 3 -> 3; anything else (the room, the teacher) -> null. */
export function micNumber(v: unknown): BoardMic | null {
  if (isMic(v)) return v;
  const m = typeof v === "string" ? /^(?:mic)?\s*([1-4])$/i.exec(v.trim()) : null;
  return m ? (Number(m[1]) as BoardMic) : null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-02" -> "2 Dec". */
export function shortDate(d: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]}` : d;
}

/** Each child's last seat on one board (latest row wins). */
function lastSeats(rows: PastBoard["rows"]): Map<string, BoardMic> {
  const best = new Map<string, { t: number; i: number; mic: BoardMic }>();
  rows.forEach((r, i) => {
    const t = Date.parse(r.at);
    if (!isMic(r.mic) || !Number.isFinite(t)) return;
    const cur = best.get(r.student_id);
    if (!cur || t > cur.t || (t === cur.t && i > cur.i)) best.set(r.student_id, { t, i, mic: r.mic });
  });
  return new Map([...best].map(([id, v]) => [id, v.mic]));
}

/** The engine's strongest "heard mostly at mic M" per child, from map_suggestions as stored. */
function voiceHints(raw: unknown): Map<string, { mic: BoardMic; seconds: number; boardMic: BoardMic | null }> {
  const out = new Map<string, { mic: BoardMic; seconds: number; boardMic: BoardMic | null }>();
  if (!Array.isArray(raw)) return out;
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const s = x as Record<string, unknown>;
    const id = typeof s.suggested === "string" ? s.suggested : null;
    const mic = micNumber(s.mic);
    const seconds = typeof s.seconds === "number" && Number.isFinite(s.seconds) ? s.seconds : null;
    if (!id || !mic || seconds === null) continue;
    const cur = out.get(id);
    if (!cur || seconds > cur.seconds) out.set(id, { mic, seconds, boardMic: micNumber(s.board_mic) });
  }
  return out;
}

const byDateDesc = <T extends { date: string }>(a: T, b: T) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/**
 * The suggested board for today's children. `boards` and `reports` are the class's EARLIER lessons (any order;
 * the caller leaves out today's lesson and later ones). A voice hint is used only when its lesson is the one
 * the child's seat came from or newer, so an old hint never overrides a newer board.
 */
export function suggestBoard(childIds: string[], boards: PastBoard[], reports: PastVoiceHints[] = []): Record<string, SeatSuggestion> {
  const sorted = [...boards].filter((b) => b.rows.length).sort(byDateDesc);
  const seatsBy = sorted.map((b) => ({ date: b.date, seats: lastSeats(b.rows) }));
  const latest = seatsBy[0] ?? null;
  const report = [...reports].sort(byDateDesc)[0] ?? null;
  const hints = report ? voiceHints(report.hints) : new Map();

  const out: Record<string, SeatSuggestion> = {};
  for (const id of childIds) {
    const seen = seatsBy.find((b) => b.seats.has(id)) ?? null;
    const seat = seen ? seen.seats.get(id)! : null;
    const hint = hints.get(id);
    if (hint && report && (!seen || report.date >= seen.date) && hint.mic !== (report.date === seen?.date ? seat : null)) {
      const board = hint.boardMic ?? (report.date === seen?.date ? seat : null);
      out[id] = {
        mic: hint.mic, source: "voice", guess: true, fromDate: report.date,
        why: `Voice heard mostly at mic ${hint.mic} on ${shortDate(report.date)}${board ? ` (board said mic ${board})` : " (no mic on the board)"}`,
      };
    } else if (seen && seat && seen === latest) {
      out[id] = { mic: seat, source: "last_lesson", guess: false, fromDate: seen.date, why: `Same as last lesson (${shortDate(seen.date)})` };
    } else if (seen && seat) {
      out[id] = { mic: seat, source: "earlier", guess: true, fromDate: seen.date, why: `Missed the last board; seat on ${shortDate(seen.date)}` };
    } else {
      out[id] = { mic: null, source: null, guess: false, fromDate: null, why: "No seat known yet" };
    }
  }
  return out;
}

/** "3 from last lesson, 2 guesses to check, 1 with no seat" for the board's header. */
export function suggestionSummary(s: Record<string, SeatSuggestion>): { same: number; guesses: number; none: number } {
  const v = Object.values(s);
  return { same: v.filter((x) => x.source === "last_lesson").length, guesses: v.filter((x) => x.guess).length, none: v.filter((x) => !x.mic).length };
}
