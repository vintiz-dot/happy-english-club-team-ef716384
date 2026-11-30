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

export const homeworkDraftKey = (studentId: string, homeworkId: string) => `hec-hw-draft:v1:${studentId}:${homeworkId}`;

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
 * already holds (the child sent from another device since), in which case it is dropped.
 */
export function draftToRestore(draft: HomeworkDraft | null, submittedAt: string | null | undefined): HomeworkDraft | null {
  if (!draft) return null;
  const sent = submittedAt ? Date.parse(submittedAt) : NaN;
  if (Number.isFinite(sent) && draft.savedAt > 0 && draft.savedAt < sent) return null;
  return draft;
}

/**
 * The draft found when the form mounted (null: none), read once. A stale one (older than the saved hand-in) is
 * removed here.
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
  /** the text that was just handed in: not written back as a draft until the child changes it */
  const sentText = useRef<string | null>(null);
  const latest = useRef({ text, photoName, baseline, enabled });
  latest.current = { text, photoName, baseline, enabled };

  const flush = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const { text: t, photoName: p, baseline: b, enabled: on } = latest.current;
    if (!on) return;
    if (sentText.current !== null && t === sentText.current && !p) return;
    if (t === b && !p) {
      clearDraft(studentId, homeworkId);
      return;
    }
    writeDraft(studentId, homeworkId, { text: t, photoName: p });
  }, [studentId, homeworkId]);

  // the text: debounced
  useEffect(() => {
    if (!enabled) return;
    if (sentText.current !== null && text !== sentText.current) sentText.current = null;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, DRAFT_DEBOUNCE_MS);
  }, [text, enabled, flush]);

  // the photo's name: at once (a reload a moment after choosing it must still know about it)
  useEffect(() => {
    if (enabled) flush();
  }, [photoName, enabled, flush]);

  // closing the dialog inside the debounce keeps the last keystrokes
  useEffect(() => () => flush(), [flush]);

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    sentText.current = latest.current.text;
    clearDraft(studentId, homeworkId);
  }, [studentId, homeworkId]);

  return { clear };
}
