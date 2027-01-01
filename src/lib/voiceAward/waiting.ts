/**
 * Voice points that wait for the register (owner, 11 Dec 2026, on a card: "Give at once, hold absent
 * children"; from the outside review's "pending points queue").
 *
 * What is true of the register: every enrolled child has a mark for every lesson a month ahead, and
 * that mark is Present until somebody saves the register. So before the register is saved a voice
 * point is given at once, exactly as after it. The only children voice points could not name were the
 * ones marked Absent or Excused: a child who arrives late after the register was saved, or one with a
 * standing Excused mark who came anyway. A command for such a child used to end in "no child in this
 * lesson is called that".
 *
 * Now the listening service names that child and says `waiting` (the mark). Nothing is saved: a voice
 * point is proof the child was in the room, and the register says the child was not. The points are
 * kept ON THIS DEVICE (localStorage, per person) and:
 *   - given, by the same `awardPoints` call as any voice point, once the register marks the child
 *     Present or Late;
 *   - dropped when the register is saved AFTER the command with the child still away, when the
 *     teacher drops them, or after WAITING_MAX_AGE_MS.
 * Only a sure command waits. One that would need a "yes" is not kept: nothing may be given later that
 * the teacher never confirmed.
 *
 * Pure: imports only ./types and ./flow's words. VoiceAwardContext does the reads and the award.
 */
import { cardTitle } from "./flow";
import { VOICE_AWARD_MAX_POINTS, type VoiceAwardSkill } from "./types";

export type AwayMark = "Absent" | "Excused";

export interface WaitingAward {
  /** The try it came from (voice_point_tries.try_id), so "given" and "dropped" land on the same try. */
  id: string;
  /** When it was said (epoch ms). */
  at: number;
  trigger: string | null;
  classId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  points: number;
  skill: VoiceAwardSkill | null;
  heard: string;
  /** The child's mark when it was said. */
  mark: AwayMark;
  /**
   * The ids its rows are saved under (12 Dec 2026), made with the entry and kept with it: a save that
   * half-failed, or whose answer was lost, is sent again with the SAME ids and the server stores each
   * row once. It used to get new ids at every look, so such a save was given twice. An entry kept
   * before this has none: `withRowIds` makes them at its first give.
   */
  rowIds?: WaitingRowIds;
}

/** The point row's id and the skill row's id (used only for a skill that writes one). */
export interface WaitingRowIds {
  point: string;
  skill: string;
}

const hasRowIds = (v: unknown): v is WaitingRowIds =>
  !!v && typeof v === "object" && typeof (v as WaitingRowIds).point === "string" && !!(v as WaitingRowIds).point &&
  typeof (v as WaitingRowIds).skill === "string" && !!(v as WaitingRowIds).skill;

/** The entry with ids for its rows: its own when it has them, new ones (from `newId`) when it has none. */
export function withRowIds(w: WaitingAward, newId: () => string): WaitingAward & { rowIds: WaitingRowIds } {
  return hasRowIds(w.rowIds) ? (w as WaitingAward & { rowIds: WaitingRowIds }) : { ...w, rowIds: { point: newId(), skill: newId() } };
}

/** The child's row on the register, as read now. */
export interface RegisterMark {
  status: string;
  /** Who saved the mark; null for the mark every child starts with. */
  markedBy: string | null;
  /** When the mark was last saved (ISO): the register writes it for every child each time it is saved. */
  markedAt: string | null;
}

export const WAITING_STORE = (userId: string) => `hec-voice-waiting:${userId}`;
/** A register can be marked until 24 hours after its lesson ends; past this nothing is still waiting. */
export const WAITING_MAX_AGE_MS = 36 * 60 * 60 * 1000;
/** `at` is this device's clock and the register's time is the server's: nearer than this, which came first is not known. */
export const CLOCK_SLACK_MS = 2 * 60 * 1000;
export const WAITING_MAX = 30;
/** How often the register is read while something waits. */
export const WAITING_LOOK_MS = 20_000;

export type WaitingVerdict = { kind: "give" } | { kind: "wait" } | { kind: "drop"; why: "absent" | "too_old" };

/**
 * What to do with waiting points now. `mark` null: the child has no row on the register (any more);
 * keep waiting until it is too old.
 */
export function waitingVerdict(w: Pick<WaitingAward, "at">, mark: RegisterMark | null, now: number): WaitingVerdict {
  // The mark comes first (2 Jan 2027): a child now marked Present gets the points however long they waited.
  if (mark && (mark.status === "Present" || mark.status === "Late")) return { kind: "give" };
  if (now - w.at > WAITING_MAX_AGE_MS) return { kind: "drop", why: "too_old" };
  if (!mark) return { kind: "wait" };
  // Still away. Dropped only when somebody saved the register after the command was said: until
  // then the teacher has not yet said, knowing about these points, that the child was not there.
  const savedAt = mark.markedBy && mark.markedAt ? Date.parse(mark.markedAt) : NaN;
  if (Number.isFinite(savedAt) && savedAt > w.at + CLOCK_SLACK_MS) return { kind: "drop", why: "absent" };
  return { kind: "wait" };
}

export const markKey = (sessionId: string, studentId: string) => `${sessionId}:${studentId}`;

export interface SettleDeps {
  /** The list as stored now. */
  read(): WaitingAward[];
  /** The register's marks for these, by markKey; null when the register could not be read. */
  marks(list: WaitingAward[]): Promise<Map<string, RegisterMark> | null>;
  /** Save the points (takes it off the list itself, puts it back if the save fails). */
  give(id: string): Promise<void>;
  drop(id: string, why: "absent" | "too_old"): void;
  now(): number;
}

/**
 * One look at the register for everything that waits, oldest first. With the register unreadable nothing
 * is settled, not even "too old": the child may be marked Present by now. A give that throws does not stop the others.
 */
export async function settleWaiting(d: SettleDeps): Promise<{ given: number; dropped: number; waiting: number }> {
  const out = { given: 0, dropped: 0, waiting: 0 };
  const list = d.read();
  if (!list.length) return out;
  let marks: Map<string, RegisterMark> | null = null;
  try {
    marks = await d.marks(list);
  } catch {
    marks = null;
  }
  if (!marks) return { ...out, waiting: list.length };
  for (const w of list) {
    const v = waitingVerdict(w, marks ? marks.get(markKey(w.sessionId, w.studentId)) ?? null : null, d.now());
    if (v.kind === "give") {
      try {
        await d.give(w.id);
        out.given++;
      } catch {
        out.waiting++;
      }
    } else if (v.kind === "drop") {
      d.drop(w.id, v.why);
      out.dropped++;
    } else out.waiting++;
  }
  return out;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const isWaiting = (v: unknown): v is WaitingAward => {
  if (!v || typeof v !== "object") return false;
  const w = v as Record<string, unknown>;
  return (
    typeof w.id === "string" && !!w.id && typeof w.at === "number" && Number.isFinite(w.at) &&
    typeof w.classId === "string" && typeof w.sessionId === "string" && typeof w.studentId === "string" &&
    typeof w.studentName === "string" && typeof w.points === "number" && Number.isInteger(w.points) && w.points !== 0 &&
    Math.abs(w.points) <= VOICE_AWARD_MAX_POINTS && (w.mark === "Absent" || w.mark === "Excused")
  );
};

/** The points waiting on this device for this person, oldest first. Anything unreadable is nothing. */
export function readWaiting(userId: string | null, store?: Store | null): WaitingAward[] {
  if (!userId) return [];
  try {
    const s = store ?? localStorage;
    const raw = s.getItem(WAITING_STORE(userId));
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    // Ids that cannot be read are no ids (new ones are made at the give), never a reason to lose the points.
    return list.filter(isWaiting).map((w) => (w.rowIds === undefined || hasRowIds(w.rowIds) ? w : { ...w, rowIds: undefined })).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
}

export function writeWaiting(userId: string | null, list: WaitingAward[], store?: Store | null): void {
  if (!userId) return;
  try {
    const s = store ?? localStorage;
    if (!list.length) s.removeItem(WAITING_STORE(userId));
    else s.setItem(WAITING_STORE(userId), JSON.stringify(list.slice(-WAITING_MAX)));
  } catch {
    /* a private window: it waits until the page closes */
  }
}

/** The list with this one added. The same try twice is one entry. */
export function addWaiting(list: WaitingAward[], w: WaitingAward): WaitingAward[] {
  return [...list.filter((x) => x.id !== w.id), w].slice(-WAITING_MAX);
}

export const removeWaiting = (list: WaitingAward[], id: string): WaitingAward[] => list.filter((x) => x.id !== id);

const markWords = (mark: AwayMark) => (mark === "Excused" ? "excused" : "absent");

/** Said when the command is heard. */
export function waitingSentence(w: Pick<WaitingAward, "studentName" | "points" | "skill" | "mark">): string {
  const first = w.studentName.trim().split(/\s+/)[0] || w.studentName;
  return `${w.studentName} is marked ${markWords(w.mark)}, so ${cardTitle(w)} is waiting. Mark ${first} present or late on the register and it is given by itself.`;
}

/** Said when a sure answer was needed and the command was not sure. */
export function notKeptSentence(studentName: string, mark: AwayMark): string {
  return `${studentName} is marked ${markWords(mark)} and I was not sure I heard that right, so nothing was kept. Mark ${studentName.trim().split(/\s+/)[0] || studentName} present or late, then say it again.`;
}

export function givenSentence(w: Pick<WaitingAward, "studentName" | "points" | "skill">): string {
  return `The register now has ${w.studentName} in the lesson, so ${cardTitle(w)} is saved.`;
}

export function droppedSentence(w: Pick<WaitingAward, "studentName" | "points" | "skill">, why: "absent" | "too_old" | "tap"): string {
  if (why === "absent") return `Dropped ${cardTitle(w)}: the register was saved with ${w.studentName} not in the lesson.`;
  if (why === "too_old") return `Dropped ${cardTitle(w)}: the register never marked ${w.studentName} present.`;
  return `Dropped ${cardTitle(w)}.`;
}
