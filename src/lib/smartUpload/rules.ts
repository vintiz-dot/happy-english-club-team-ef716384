/**
 * Smart Upload's decisions, pure (imports nothing; scripts/smartUpload.test.ts).
 *
 * Owner, 1 Dec 2026: "it should intuitively pick the class. If I pick a student and take a picture
 * why does it ask for the student's name again". And the AI draft "is failing": on 1 Dec every press
 * of "Draft a note" was followed by Approve about a second later, while the note was still being
 * written; the approval published no note and the draft was then refused for reviewed work (409).
 *
 *  - pickClass: which class the page starts on, and why (said under the picker, with a Change).
 *  - orderTiles: the roster tiles, today's Present / Late first.
 *  - cardChild: what a review card says about whose work it is. A child chosen at upload is the
 *    answer; the name read on the page is only a check, and a clear disagreement must be settled
 *    before Approve (a misfiled page reaches another family once approved).
 *  - approveBlock: why Approve is off, in words (no child; a note still being written).
 *  - autoDraftEligible / draftErrorText: the note the assistant drafts as a card comes into view.
 */

// ---------------------------------------------------------------- the class

export interface HeldClass { id: string; name: string }
export interface PickLesson { class_id: string; start_time: string; end_time: string; status: string }

export type ClassPickReason =
  | { kind: "link" }
  | { kind: "on_now"; start: string; end: string }
  | { kind: "earlier_today"; start: string }
  | { kind: "only_class" }
  | { kind: "last_used" };

export interface ClassPick { classId: string; reason: ClassPickReason }

const hhmm = (t: string | null | undefined) => String(t ?? "").slice(0, 5);
const cancelled = (status: string) => /^cancel/i.test(String(status ?? ""));

/**
 * The class to start on: a lesson link, else the teacher's lesson on now, else their last lesson
 * today that has ended, else their only class, else the class last used on this device. Only a
 * class the teacher holds (the picker's own list) is ever chosen. `now` is "HH:MM" in Hanoi.
 */
export function pickClass(input: {
  held: HeldClass[];
  linkClassId?: string | null;
  lessons?: PickLesson[];
  lastUsed?: string | null;
  now: string;
}): ClassPick | null {
  const held = new Set(input.held.map((c) => c.id));
  if (input.linkClassId && held.has(input.linkClassId)) return { classId: input.linkClassId, reason: { kind: "link" } };

  const now = hhmm(input.now);
  const lessons = (input.lessons ?? []).filter((l) => held.has(l.class_id) && !cancelled(l.status));
  const onNow = lessons
    .filter((l) => hhmm(l.start_time) <= now && now < hhmm(l.end_time))
    .sort((a, b) => hhmm(b.start_time).localeCompare(hhmm(a.start_time)))[0];
  if (onNow) {
    return { classId: onNow.class_id, reason: { kind: "on_now", start: hhmm(onNow.start_time), end: hhmm(onNow.end_time) } };
  }
  const ended = lessons
    .filter((l) => hhmm(l.end_time) <= now)
    .sort((a, b) => hhmm(b.end_time).localeCompare(hhmm(a.end_time)))[0];
  if (ended) return { classId: ended.class_id, reason: { kind: "earlier_today", start: hhmm(ended.start_time) } };

  if (input.held.length === 1) return { classId: input.held[0].id, reason: { kind: "only_class" } };
  if (input.lastUsed && held.has(input.lastUsed)) return { classId: input.lastUsed, reason: { kind: "last_used" } };
  return null;
}

/** The line under the class picker. Null for a link (the page's own lesson-link line says it). */
export function classReasonLine(reason: ClassPickReason | null, className: string): string | null {
  if (!reason) return null;
  switch (reason.kind) {
    case "on_now": return `Chosen for you: your lesson with ${className} is on now (${reason.start} to ${reason.end}).`;
    case "earlier_today": return `Chosen for you: your last lesson today was ${className} at ${reason.start}.`;
    case "only_class": return `Chosen for you: ${className} is your only class.`;
    case "last_used": return `Chosen for you: the class you used last on this device.`;
    default: return null;
  }
}

/** localStorage key for the last class used, per person (school devices are shared). Ids only. */
export const lastClassKey = (userId: string) => `hec-smart-upload-class:${userId}`;

// ---------------------------------------------------------------- the tiles

export interface TileChild { id: string; full_name: string; linked_user_id?: string | null }
export interface OrderedTile extends TileChild { present: boolean }

/**
 * Today's Present / Late children first (when the register is taken), then everyone else enrolled,
 * each group by name. With no register, everyone is "present" (nothing is dimmed).
 */
export function orderTiles(children: TileChild[], presentIds: string[] | null): OrderedTile[] {
  const here = presentIds && presentIds.length ? new Set(presentIds) : null;
  return children
    .map((c) => ({ ...c, present: here ? here.has(c.id) : true }))
    .sort((a, b) => (a.present === b.present ? a.full_name.localeCompare(b.full_name) : a.present ? -1 : 1));
}

// ---------------------------------------------------------------- whose work is it

export interface CardWork {
  id: string;
  status: string;
  workflow: string;
  is_teamwork?: boolean | null;
  student_id?: string | null;
  detected_student_name?: string | null;
  match_confidence?: number | null;
  storage_path?: string | null;
  teacher_notes?: string | null;
  ai_draft?: string | null;
}

export interface NamedChild { id: string; full_name: string }

/** The name read on the page counts as a reading at this confidence (ocr-student-work's own bar). */
export const PAGE_NAME_SURE = 0.6;
/** Below this, a guess is not offered at all. */
export const PAGE_NAME_HINT = 0.25;

export function foldName(s: string | null | undefined): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function childByName(name: string | null | undefined, children: NamedChild[]): NamedChild | null {
  const f = foldName(name);
  if (!f) return null;
  const hits = children.filter((c) => foldName(c.full_name) === f);
  return hits.length === 1 ? hits[0] : null;
}

export type CardChild =
  | { kind: "team" }
  /** No child yet. `suggestion`: the name read on the page, when it is exactly one child. */
  | { kind: "none"; suggestion: { id: string; name: string; pct: number } | null }
  /** Filed to a child. `pageAgrees`: the page's name was read and is the same child. */
  | { kind: "filed"; id: string; name: string | null; pageAgrees: boolean }
  /** Filed to one child, the page clearly names another: settle it before approving. */
  | { kind: "conflict"; id: string; name: string | null; pageName: string; pct: number; pageChild: NamedChild | null };

/**
 * `pickedHere`: the child the teacher chose on this card (that settles it); `children`: names for ids.
 */
export function cardChild(w: CardWork, pickedHere: string | null | undefined, children: NamedChild[]): CardChild {
  if (w.is_teamwork) return { kind: "team" };
  const filedId = pickedHere || w.student_id || null;
  const conf = Number(w.match_confidence ?? 0);
  const pct = Math.round(conf * 100);
  const read = w.detected_student_name ? String(w.detected_student_name) : null;

  if (!filedId) {
    const c = read && conf >= PAGE_NAME_HINT ? childByName(read, children) : null;
    return { kind: "none", suggestion: c ? { id: c.id, name: c.full_name, pct } : null };
  }
  const name = children.find((c) => c.id === filedId)?.full_name ?? null;
  if (pickedHere) return { kind: "filed", id: filedId, name, pageAgrees: false };
  if (read && conf >= PAGE_NAME_SURE && name) {
    if (foldName(read) === foldName(name)) return { kind: "filed", id: filedId, name, pageAgrees: true };
    return { kind: "conflict", id: filedId, name, pageName: read, pct, pageChild: childByName(read, children) };
  }
  return { kind: "filed", id: filedId, name, pageAgrees: false };
}

/** Why Approve is off for this card, in words; null when it can be pressed. */
export function approveBlock(child: CardChild, drafting: boolean, teamHasChild = true): string | null {
  if (child.kind === "team") return teamHasChild ? (drafting ? DRAFTING_BLOCK : null) : "This team work has no child on it, so Approve stays off: it would have no profile to go to.";
  if (child.kind === "none") return "Choose the child first. Approve stays off until you do, so the work cannot go to the wrong profile.";
  if (child.kind === "conflict") return "Say whose work this is first: the name on the page is a different child.";
  if (drafting) return DRAFTING_BLOCK;
  return null;
}

const DRAFTING_BLOCK = "The assistant is still writing the note. Approve waits so you can read it before the child does.";

// ---------------------------------------------------------------- the assistant's note

/**
 * Draft a note by itself when a card comes into view: one child's own work, a photo, a child on it,
 * nothing written yet, not tried before on this page. Team work is left to the button (a note
 * addressed to one member is wrong for the others).
 */
export function autoDraftEligible(w: CardWork, opts: { typed: boolean; tried: boolean }): boolean {
  return w.status === "needs_review"
    && w.workflow === "general"
    && !w.is_teamwork
    && !!w.storage_path
    && !!w.student_id
    && !w.ai_draft
    && !w.teacher_notes
    && !opts.typed
    && !opts.tried;
}

/** The plain line a card shows when a draft could not be written (never a toast). */
export function draftErrorText(status: number | null | undefined, detail: string | null | undefined): string {
  if (status === 429) return "The assistant has drafted many notes in the last few minutes. Try again in a few minutes, or write the note yourself.";
  if (status === 409) return "This work has already been approved or rejected, so no note was drafted.";
  if (status === 403) return "This work is in a class you do not teach, so the assistant cannot draft a note for it.";
  const d = String(detail ?? "").trim();
  return d ? `The assistant could not draft a note (${d}). Try again, or write it yourself.` : "The assistant could not draft a note. Try again, or write it yourself.";
}
