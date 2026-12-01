/**
 * The child's unsent homework answer, kept on this device (Aurelia C1 STU-HW): what they typed survives closing the
 * dialog, a reload, a failed upload or a failed save. It is cleared only after the server confirmed the hand-in.
 *
 *   key    hec-hw-draft:v1:<studentId>:<homeworkId>   (localStorage, per child and homework)
 *   value  { text, photoName, savedAt }               text = the editor's HTML; photoName = the NAME of a photo the
 *                                                      child had chosen and not yet sent (never the file: a file is
 *                                                      never stored), so the form can ask for it again
 *
 * localStorage can be missing or throw (blocked site data, some private windows, previews): every access is
 * guarded and the form then simply works without a draft. Nothing here is sent anywhere.
 *
 * C2 STU (30 Nov 2026, QA-ENGINEERING-2):
 *   - Once the server confirmed the hand-in (clear()), no later flush writes the sent answer back: closing the sheet
 *     while the early-bonus check still runs used to store the sent text WITH the sent photo's name, so reopening
 *     showed the form and asked for the photo again. A draft starts again only when the child changes the text or
 *     chooses another photo.
 *   - Drafts expire: one older than DRAFT_MAX_AGE_MS (14 days), or with no time on it, is dropped when it is read,
 *     and pruneDrafts() drops this child's drafts for homework that is no longer in their list (the homework page
 *     calls it after a successful read of the list).
 */
import { useCallback, useEffect, useRef, useState } from "react";

export interface HomeworkDraft {
  text: string;
  photoName: string | null;
  /** when it was last written, ms since 1970 (a draft older than the saved hand-in is stale) */
  savedAt: number;
}

/** Minimal storage shape, so a test (or a blocked browser) can stand in. */
export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DRAFT_DEBOUNCE_MS = 400;

/** A draft older than this is dropped when it is read (14 days). */
export const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

const DRAFT_PREFIX = "hec-hw-draft:v1:";

export const homeworkDraftKey = (studentId: string, homeworkId: string) => `${DRAFT_PREFIX}${studentId}:${homeworkId}`;

/** Is this draft past its age (or without a time, so its age cannot be told)? */
export function draftExpired(draft: HomeworkDraft, now: number = Date.now()): boolean {
  if (!(draft.savedAt > 0)) return true;
  return now - draft.savedAt > DRAFT_MAX_AGE_MS;
}

/** True when an answer has something in it (the editor gives "" when empty; old rows can be "<p></p>"). */
export function hasAnswerText(html: string | null | undefined): boolean {
  if (!html) return false;
  if (/<img\b/i.test(html)) return true;
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;|\u00a0/g, " ").trim().length > 0;
}

/** Reads a stored draft; anything malformed is no draft. */
export function parseDraft(raw: string | null): HomeworkDraft | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<HomeworkDraft> | null;
    if (!v || typeof v !== "object") return null;
    const text = typeof v.text === "string" ? v.text : "";
    const photoName = typeof v.photoName === "string" && v.photoName ? v.photoName : null;
    const savedAt = typeof v.savedAt === "number" && Number.isFinite(v.savedAt) ? v.savedAt : 0;
    if (!hasAnswerText(text) && !photoName) return null;
    return { text, photoName, savedAt };
  } catch {
    return null;
  }
}

function defaultStorage(): DraftStorage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readDraft(studentId: string, homeworkId: string, storage: DraftStorage | null = defaultStorage()): HomeworkDraft | null {
  if (!storage) return null;
  try {
    return parseDraft(storage.getItem(homeworkDraftKey(studentId, homeworkId)));
  } catch {
    return null;
  }
}

export function writeDraft(
  studentId: string,
  homeworkId: string,
  draft: { text: string; photoName: string | null },
  storage: DraftStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const key = homeworkDraftKey(studentId, homeworkId);
    if (!hasAnswerText(draft.text) && !draft.photoName) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify({ text: draft.text, photoName: draft.photoName, savedAt: Date.now() }));
  } catch {
    /* not kept on this device */
  }
}

export function clearDraft(studentId: string, homeworkId: string, storage: DraftStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(homeworkDraftKey(studentId, homeworkId));
  } catch {
    /* nothing to clear */
  }
}

/**
 * The draft that should fill the form when it opens: the stored one, unless it is older than the hand-in the server
 * already holds (the child sent from another device since), or past its age (DRAFT_MAX_AGE_MS): then it is dropped.
 */
export function draftToRestore(
  draft: HomeworkDraft | null,
  submittedAt: string | null | undefined,
  now: number = Date.now(),
): HomeworkDraft | null {
  if (!draft) return null;
  if (draftExpired(draft, now)) return null;
  const sent = submittedAt ? Date.parse(submittedAt) : NaN;
  if (Number.isFinite(sent) && draft.savedAt > 0 && draft.savedAt < sent) return null;
  return draft;
}

/** Storage that can also be walked (localStorage can). */
export interface DraftStorageList extends DraftStorage {
  readonly length: number;
  key(index: number): string | null;
}

/**
 * Drops this child's drafts for homework that is no longer in their list, and any of theirs past its age. Called
 * with the ids of a list that was READ SUCCESSFULLY (never after a failed read: that would look like "no homework").
 * Other children's drafts on the same device are left alone. Returns how many were dropped.
 */
export function pruneDrafts(
  studentId: string,
  homeworkIds: readonly string[],
  now: number = Date.now(),
  storage: DraftStorageList | null = defaultStorage() as DraftStorageList | null,
): number {
  if (!storage || !studentId) return 0;
  const prefix = `${DRAFT_PREFIX}${studentId}:`;
  const keep = new Set(homeworkIds.map(String));
  const drop: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const homeworkId = key.slice(prefix.length);
      if (!keep.has(homeworkId)) {
        drop.push(key);
        continue;
      }
      const draft = parseDraft(storage.getItem(key));
      if (!draft || draftExpired(draft, now)) drop.push(key);
    }
    // removed after the walk: removing during it moves the indexes
    for (const key of drop) storage.removeItem(key);
  } catch {
    /* storage blocked part way: what was not dropped is dropped on a later read */
  }
  return drop.length;
}

/**
 * The draft found when the form mounted (null: none), read once. A stale one (older than the saved hand-in, or past
 * its age) is removed here.
 */
export function useInitialDraft(studentId: string, homeworkId: string, submittedAt: string | null | undefined): HomeworkDraft | null {
  const [restored] = useState<HomeworkDraft | null>(() => {
    const stored = readDraft(studentId, homeworkId);
    const found = draftToRestore(stored, submittedAt);
    if (stored && !found) clearDraft(studentId, homeworkId);
    return found;
  });
  return restored;
}

/**
 * Keeps the form's text (debounced) and the chosen photo's name as the draft while the form is open (`enabled`).
 *   clear()    after the server confirmed the hand-in: removes the draft and stops writing the sent text back
 * `baseline` is what the server already holds (the saved answer): text equal to it with no photo is not a draft.
 */
export function useHomeworkDraft({
  studentId,
  homeworkId,
  text,
  photoName,
  baseline,
  enabled,
}: {
  studentId: string;
  homeworkId: string;
  text: string;
  photoName: string | null;
  baseline: string;
  enabled: boolean;
}) {
  const timer = useRef<number | null>(null);
  /**
   * What was just handed in (set by clear(), after the server answered): never written back as a draft, by any later
   * flush (the debounce, the photo's effect, or the close), until the child changes the text or chooses another photo.
   */
  const sent = useRef<{ text: string; photoName: string | null } | null>(null);
  const latest = useRef({ text, photoName, baseline, enabled });
  latest.current = { text, photoName, baseline, enabled };

  const flush = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const { text: t, photoName: p, baseline: b, enabled: on } = latest.current;
    if (!on) return;
    // the answer the server already holds (the sent text, with no photo or the sent photo): nothing to keep
    const done = sent.current;
    if (done && t === done.text && (!p || p === done.photoName)) return;
    if (t === b && !p) {
      clearDraft(studentId, homeworkId);
      return;
    }
    writeDraft(studentId, homeworkId, { text: t, photoName: p });
  }, [studentId, homeworkId]);

  // the text: debounced
  useEffect(() => {
    if (!enabled) return;
    if (sent.current && text !== sent.current.text) sent.current = null;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, DRAFT_DEBOUNCE_MS);
  }, [text, enabled, flush]);

  // the photo's name: at once (a reload a moment after choosing it must still know about it). Any photo chosen after
  // a hand-in starts a draft again, even one with the sent photo's name (every iPhone camera shot is "image.jpg"):
  // this runs only when the name CHANGES, and the sent photo stays on the form unchanged until the hand-in has been
  // answered (then it is taken off, to null, which does not start a draft).
  useEffect(() => {
    if (sent.current && photoName) sent.current = null;
    if (enabled) flush();
  }, [photoName, enabled, flush]);

  // closing the dialog inside the debounce keeps the last keystrokes
  useEffect(() => () => flush(), [flush]);

  // A reload, a closed tab or a phone putting the browser away inside the debounce keeps the last keystrokes too
  // (checkpoint 7 review, High: a second sentence typed and reloaded within 400 ms came back without it). The page's
  // last moments run pagehide / beforeunload / visibilitychange, and localStorage writes there are synchronous.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const now = () => {
      if (timer.current !== null) flush();
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") now();
    };
    window.addEventListener("pagehide", now);
    window.addEventListener("beforeunload", now);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", now);
      window.removeEventListener("beforeunload", now);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", hidden);
    };
  }, [flush]);

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    sent.current = { text: latest.current.text, photoName: latest.current.photoName };
    clearDraft(studentId, homeworkId);
  }, [studentId, homeworkId]);

  return { clear };
}
