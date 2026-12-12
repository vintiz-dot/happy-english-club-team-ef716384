// Mic map: who sits at which Lark mic (1-8; four until 8 Dec 2026). Pure; imports nothing.
// A seat row means "this child is at mic N from `at`"; the latest row per child
// at or before a moment wins. No row = unknown seat (the engine searches the class).

export const MICS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
/**
 * The mics a teacher picks from (owner, 9 Dec 2026: "i only have 5 mics not 8"): the 4 Lark transmitters and the
 * students' mic as mic 5. Mics 6-8 stay valid in the data (a spare students' mic) and show only where already used.
 */
export const SHOWN_MICS = [1, 2, 3, 4, 5] as const;
/** The mics to show: 1-5, plus any higher mic that is already in use. */
export function shownMics(inUse: Iterable<number | null | undefined> = []): Mic[] {
  const extra = new Set<number>();
  for (const m of inUse) if (isMic(m) && m > SHOWN_MICS.length) extra.add(m);
  return [...SHOWN_MICS, ...[...extra].sort((a, b) => a - b)] as Mic[];
}
export type Mic = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export interface SeatRow { student_id: string; mic: number; at: string }
export type Seating = Record<string, Mic | null>;

export const isMic = (n: unknown): n is Mic => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 8;

/** Where each child sits at `atMs` (default: the latest rows). Children without a row are absent from the result. */
export function seatsAt(rows: SeatRow[] | null | undefined, atMs: number = Number.POSITIVE_INFINITY): Record<string, Mic> {
  const best = new Map<string, { t: number; i: number; mic: Mic }>();
  (rows ?? []).forEach((r, i) => {
    const t = Date.parse(r.at);
    if (!isMic(r.mic) || !Number.isFinite(t) || t > atMs) return;
    const cur = best.get(r.student_id);
    if (!cur || t > cur.t || (t === cur.t && i > cur.i)) best.set(r.student_id, { t, i, mic: r.mic });
  });
  return Object.fromEntries([...best].map(([id, v]) => [id, v.mic]));
}

/** The starting board: each child's seat in the class's previous lesson, if they were there and are here now. */
export function prefill(childIds: string[], previousRows: SeatRow[] | null | undefined): Seating {
  const prev = seatsAt(previousRows);
  return Object.fromEntries(childIds.map((id) => [id, prev[id] ?? null]));
}

/** Children grouped by mic; `unseated` holds those with no mic. */
export function byMic(childIds: string[], seating: Seating): { mics: Record<Mic, string[]>; unseated: string[] } {
  const mics = Object.fromEntries(MICS.map((m) => [m, [] as string[]])) as Record<Mic, string[]>;
  const unseated: string[] = [];
  for (const id of childIds) { const m = seating[id]; if (m) mics[m].push(id); else unseated.push(id); }
  return { mics, unseated };
}

/** Rows to insert when the teacher confirms: one per seated child. */
export function confirmRows(sessionId: string, seating: Seating): { session_id: string; student_id: string; mic: Mic }[] {
  return Object.entries(seating).filter(([, m]) => !!m).map(([student_id, m]) => ({ session_id: sessionId, student_id, mic: m as Mic }));
}

export const MAX_PER_MIC = 2;

/** Number of seated children currently assigned to each mic. */
export function micCounts(seating: Seating): Record<Mic, number> {
  const counts = Object.fromEntries(MICS.map((m) => [m, 0])) as Record<Mic, number>;
  for (const m of Object.values(seating)) {
    if (isMic(m)) counts[m] += 1;
  }
  return counts;
}

/** True when `mic` already has MAX_PER_MIC seated children (excluding `excludeChildId` if given). */
export function micFull(seating: Seating, mic: Mic, excludeChildId?: string): boolean {
  let n = 0;
  for (const [id, m] of Object.entries(seating)) {
    if (m === mic && id !== excludeChildId) n += 1;
  }
  return n >= MAX_PER_MIC;
}

/** Returns a clear error message if applying `rows` to `current` would put more than MAX_PER_MIC children on any touched mic. */
export function micCapacityError(current: Seating, rows: { student_id: string; mic: Mic }[]): string | null {
  const next: Seating = { ...current };
  const touched = new Set<Mic>();
  for (const r of rows) {
    next[r.student_id] = r.mic;
    touched.add(r.mic);
  }
  const counts = micCounts(next);
  for (const m of touched) {
    if (counts[m] > MAX_PER_MIC) {
      return `Mic ${m} already has ${MAX_PER_MIC} children (maximum ${MAX_PER_MIC} per mic).`;
    }
  }
  return null;
}

/**
 * Tap on a mic for a child: tapping the child's own mic again clears the seat.
 * Tapping a full mic (MAX_PER_MIC other children already seated there) is a no-op.
 */
export function setSeat(seating: Seating, childId: string, mic: Mic): Seating {
  if (seating[childId] === mic) return { ...seating, [childId]: null };
  if (micFull(seating, mic, childId)) return seating;
  return { ...seating, [childId]: mic };
}
