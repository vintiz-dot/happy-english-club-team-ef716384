/**
 * The teacher's day in words: ONE set for a lesson's state and a register's state (C1 TCH-DAY, R4 Minor 5).
 * The teacher home, the attendance page, the register sheet and the classroom tools read these words through
 * `src/components/teacher/day/lessonState.ts`, which re-exports them; no screen writes its own.
 *
 * Staff only, English only (these pages carry no Vietnamese). Pure: imports nothing at run time (the one
 * import below is a type and is erased), so `scripts/pgtest/register-draft.test.mjs` reads it without a build.
 *
 * Two words never mean the same thing:
 *  - "not marked": nobody has saved this register; the lesson is not Held (the register sheet's "saved" rule);
 *  - "not saved": marks changed on THIS device that the server has not taken yet (kept, or a save that failed).
 */
import type { SaveOutcome } from "@/lib/registerDraft";

/** A lesson of today, as a badge (icon + word, never colour alone). */
export const LESSON_WORDS = {
  upcoming: "Upcoming",
  inProgress: "In progress",
  /** Finished and still not Held. The register sheet's badge says the same for an open register nobody saved. */
  unmarked: "Register not marked",
  /**
   * The lesson's stored status is Held. It says what is stored and no more: a teacher's Save holds the
   * lesson, but so can an admin or the Stars sync (R4 Major 1).
   */
  held: "Lesson held",
  cancelled: "Cancelled",
} as const;

/** The register's own state, wherever it is shown (a row, the home's Needs you, the sheet's Save bar). */
export const REGISTER_WORDS = {
  /** Open and nobody saved it: a sentence's part ("Finished at 17:00. Not marked."). */
  notMarked: "Not marked",
  saving: "Saving",
  /** A save taking longer than SLOW_SAVE_MS (registerDraft.ts). */
  slow: "Still saving",
  /** The last save from this device did not go through. */
  failed: "Not saved",
  /**
   * Under one child in the open register: the mark on screen is not the stored one yet (changed here, or kept on
   * this device from earlier). Not "Not saved", which is kept for a save that failed (C2 TCH, R5 Minor 5).
   */
  changed: "Changed",
  closed: "Register closed",
  noRegister: "No register",
} as const;

/** What a row or a button does with the register. */
export const REGISTER_ACTIONS = {
  mark: "Mark attendance",
  check: "Check marks",
  view: "View register",
  /** A save from this device failed: the register opens with the same marks, and Save sends them again. */
  retry: "Open and try again",
  /**
   * Marks kept on this device, not saved yet: the register opens with them. It opens the register, it does not
   * save, so it does not say "save" (C2 TCH, R5 Minor 3: was "Finish and save").
   */
  finish: "Finish marking",
} as const;

export function registerOpensAt(hm: string): string {
  return `Register opens at ${hm}`;
}

/** "3 changes not saved": marks changed on this device that the server has not taken. */
export function changesNotSaved(n: number): string {
  return `${n} change${n === 1 ? "" : "s"} not saved`;
}

/** "Saved at 14:32": only after the server answered this device's save. */
export function savedAt(hm: string): string {
  return `Saved at ${hm}`;
}

export const SLOW_SENTENCE =
  "This is taking longer than usual. Your marks stay on this device until the server answers; you can wait or close the register.";

/** A save that got no answer at all (the request never completed): the app's words, never "the server said". */
export const NO_ANSWER_SENTENCE = "No answer came back from the server. Check the connection";

/**
 * Why a register save did not go through, and whose words those are (R10 N4). `text` is the sentence the sheet has
 * (functionRefusalText's); `body` the function's answer as read (null when none came back, or it was not JSON);
 * `errorName` the client's error class. "The server said" belongs only to a sentence the function sent itself, shown
 * as sent (its `error` or `message`). A refusal the app words from a code (the proof lock, a closed month) is the
 * app's sentence; a request that got no answer at all says so, since the connection, not the office, is then the
 * thing to check.
 */
export function saveFailureOf(
  text: string,
  body: unknown,
  errorName?: string | null,
): { message: string; fromServer: boolean } {
  const b = body !== null && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const sentAsIs = (v: unknown) => typeof v === "string" && v.trim() !== "" && v === text;
  if (b && (sentAsIs(b.error) || sentAsIs(b.message))) return { message: text, fromServer: true };
  if (!b && errorName === "FunctionsFetchError") return { message: NO_ANSWER_SENTENCE, fromServer: false };
  return { message: text, fromServer: false };
}

/**
 * The register's failure line under Try again: "At 14:32 the server said: …" only for the server's own words,
 * else "At 14:32 the save did not go through: …" (the rows' words for the same failure). A message's own full stop
 * is not doubled.
 */
export function failureLine(
  failure: { at: number; message: string; fromServer?: boolean },
  hm: (ms: number) => string,
): string {
  const message = failure.message.replace(/[.\s]+$/, "");
  return failure.fromServer
    ? `At ${hm(failure.at)} the server said: ${message}.`
    : `At ${hm(failure.at)} the save did not go through: ${message}.`;
}

export type NoteTone = "neutral" | "warn" | "danger" | "success";
export type NoteKind = "saving" | "slow" | "failed" | "draft" | "saved";

/** What a row says about this device's work on a register, beside the lesson's own state. */
export interface RegisterNote {
  kind: NoteKind;
  /** The badge's word. */
  word: string;
  /** One plain sentence (may be empty). */
  sentence: string;
  tone: NoteTone;
  /** The row's action word when this note changes it (a failed save, marks kept), else null. */
  action: string | null;
}

/**
 * The note for one register, from what this tab knows: the last save's outcome (memory) and the marks kept
 * on this device (the draft's count). In this order: a save on its way (slow after `slowMs`), a save that
 * failed, marks kept and not saved, a save the server confirmed. Null when there is nothing to say.
 * `hm` turns an epoch-ms time into "14:32" on the school's clock. `canSave` false (the register has closed,
 * 24 hours after its lesson): kept marks can no longer be sent, so no "not saved" note asks for them.
 */
export function registerNote(
  outcome: SaveOutcome | null | undefined,
  draftCount: number,
  now: number,
  hm: (ms: number) => string,
  slowMs: number,
  canSave = true,
): RegisterNote | null {
  if (!canSave) draftCount = 0;
  if (outcome?.kind === "saving") {
    const slow = now - outcome.since >= slowMs;
    return slow
      ? { kind: "slow", word: REGISTER_WORDS.slow, sentence: SLOW_SENTENCE, tone: "neutral", action: null }
      : { kind: "saving", word: REGISTER_WORDS.saving, sentence: "", tone: "neutral", action: null };
  }
  if (outcome?.kind === "failed" && draftCount > 0) {
    return {
      kind: "failed",
      word: REGISTER_WORDS.failed,
      sentence: `The save at ${hm(outcome.at)} did not go through: ${outcome.message.replace(/[.\s]+$/, "")}. Your marks are kept on this device.`,
      tone: "danger",
      action: REGISTER_ACTIONS.retry,
    };
  }
  if (draftCount > 0) {
    return {
      kind: "draft",
      word: changesNotSaved(draftCount),
      sentence: "Kept on this device.",
      tone: "warn",
      action: REGISTER_ACTIONS.finish,
    };
  }
  if (outcome?.kind === "saved") {
    return {
      kind: "saved",
      word: savedAt(hm(outcome.at)),
      sentence: outcome.heldRefused ? "The marks were saved, but the lesson was not marked held." : "",
      tone: "success",
      action: null,
    };
  }
  return null;
}
