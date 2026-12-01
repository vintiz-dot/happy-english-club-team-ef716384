/**
 * Teaching materials (Lesson decks & books): which class the page opens on, so a teacher lands on today's lesson
 * with no class to choose. Pure: imports nothing and reads no data (scripts/pgtest/materials-entry.test.mjs).
 *
 * The order, first one that holds:
 *   1. ?class= in the address, when it is one of the person's classes;
 *   2. the class with a lesson on now, else the next one today (cancelled lessons never count);
 *   3. the last class used on this device (an id only, never a name);
 *   4. the person's only class;
 *   5. none.
 */

export interface EntryLesson {
  class_id: string;
  /** HH:MM or HH:MM:SS. */
  start_time: string;
  end_time: string;
  status?: string | null;
}

export type EntryWhy = "address" | "now" | "next" | "last" | "only" | "none";

export interface EntryInput {
  /** `?class=` from the address (already cleaned), or null. */
  urlClassId: string | null;
  /** The classes the person may pick: a teacher's own, an admin's every active class. */
  classIds: string[];
  /** Today's lessons of the person (the teacher day's read). */
  lessons: EntryLesson[];
  /** Minutes since midnight on the school's clock. */
  nowMinutes: number;
  /** The last class used here, from localStorage. */
  lastClassId: string | null;
}

const minutes = (t: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export function pickMaterialsClass(input: EntryInput): { classId: string | null; why: EntryWhy } {
  const mine = new Set(input.classIds);
  if (input.urlClassId && mine.has(input.urlClassId)) return { classId: input.urlClassId, why: "address" };

  const today = input.lessons
    .filter((l) => mine.has(l.class_id) && (l.status ?? "").toLowerCase() !== "cancelled")
    .map((l) => ({ id: l.class_id, s: minutes(l.start_time), e: minutes(l.end_time) }))
    .filter((l): l is { id: string; s: number; e: number } => l.s !== null && l.e !== null)
    .sort((a, b) => a.s - b.s);
  const running = today.find((l) => l.s <= input.nowMinutes && input.nowMinutes < l.e);
  if (running) return { classId: running.id, why: "now" };
  const next = today.find((l) => l.s > input.nowMinutes);
  if (next) return { classId: next.id, why: "next" };

  if (input.lastClassId && mine.has(input.lastClassId)) return { classId: input.lastClassId, why: "last" };
  if (input.classIds.length === 1) return { classId: input.classIds[0], why: "only" };
  return { classId: null, why: "none" };
}

/** The views of the page. The old default "present" is the class book. */
export type MaterialsView = "decks" | "book" | "manage";

export function readMaterialsView(raw: string | null | undefined): MaterialsView {
  if (raw === "book" || raw === "present") return "book";
  if (raw === "manage") return "manage";
  return "decks";
}

export const LAST_CLASS_KEY = "hec.materials.lastClass";
