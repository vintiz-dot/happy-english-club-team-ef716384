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
   * A save from this device was REFUSED by the server (C10 TCH, R13 N2): sending the same marks again gets the same
   * answer, so the row opens the register, where the server's own next step is said; it does not promise a retry.
   */
  open: "Open the register",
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
 * Whether a failed save was the server's DECISION, not a fault (C10 TCH, R13 N2): it answered with a 4xx status other
 * than 401 (the sign-in ran out: signing in again and sending can work), 408 (timed out) and 429 (too many at once).
 * mark-attendance answers 400 / 403 / 404 / 409 with its reason and, where there is one, the way forward ("Please ask an
 * administrator…", the proof lock, a cancelled lesson, an old billed lesson's Past Attendance). Sending the same marks
 * again gets the same answer, so the register does not offer Try again as the thing to do. `status` is the HTTP status
 * of the function's answer (supabase-js keeps the Response on `error.context`); anything else (no answer at all, a 5xx,
 * a check made in the browser) is not a refusal.
 */
export function refusedByServer(status: unknown): boolean {
  if (typeof status !== "number" || !Number.isInteger(status)) return false;
  return status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
}

/**
 * The Save bar's sentence after a refusal (R13 N2), in place of "Your marks are still here. Try again sends them again.":
 * the server's own words come right under it, in the alert, before Try again.
 */
export const REFUSED_SENTENCE = "The server did not take these marks. They are still here; why is below.";

/**
 * The same sentence when marks of this register were put back from this device as the sheet opened (C11 TCH, R14 N5):
 * their count is said INSIDE it, before "why is below", so the pointer is the sentence's last words and lands on the
 * alert under it. Said after it ("…why is below. 2 marks were kept on this device from earlier."), "below" pointed at
 * the count. The figure is held to its words by a no-break space. `kept` 0 (or less): REFUSED_SENTENCE as it was.
 */
export function refusedSentence(kept = 0): string {
  if (!(kept > 0)) return REFUSED_SENTENCE;
  const which = kept === 1 ? "one of them" : `${kept}\u00a0of them`;
  return `The server did not take these marks. They are still here, ${which} kept on this device from earlier; why is below.`;
}

/**
 * "2 marks were kept on this device from earlier.": said after any other footer sentence when marks were put back from
 * this device as the sheet opened. A no-break space holds the figure to "marks" (R14 N5: "again. 2" / "marks were kept…"
 * at 375, "below. 2" / "marks were" at 768).
 */
export function keptFromEarlier(n: number): string {
  return n === 1 ? "One mark was kept on this device from earlier." : `${n}\u00a0marks were kept on this device from earlier.`;
}

/**
 * The register's failure line under Try again: "At 14:32 the server said: …" only for the server's own words,
 * else "At 14:32 the save did not go through: …" (the rows' words for the same failure). A message's own full stop
 * is not doubled.
 *
 * `connectionSaid` (C9 TCH, R12 N5): the note above the register's list already says the connection is down. A save
 * that got no answer then reads "At 14:32 the save did not go through." and leaves the cause to that note, so a dropped
 * connection is said once, not in amber at the top and again in red at the foot. Any other cause (the server's words,
 * a refusal the app words) is still said here: it is not what the note says.
 */
export function failureLine(
  failure: { at: number; message: string; fromServer?: boolean },
  hm: (ms: number) => string,
  o: { connectionSaid?: boolean } = {},
): string {
  const message = failure.message.replace(/[.\s]+$/, "");
  if (o.connectionSaid && !failure.fromServer && message === NO_ANSWER_SENTENCE) {
    return `At ${hm(failure.at)} the save did not go through.`;
  }
  return failure.fromServer
    ? `At ${hm(failure.at)} the server said: ${message}.`
    : `At ${hm(failure.at)} the save did not go through: ${message}.`;
}

/**
 * "Discard changes" asks first, naming how many marks go (C9 TCH, R12 N6): it removes the only copy of marks nobody
 * has saved, the one kept on this device included, and nothing brings them back. `n` is the Save bar's count (marks on
 * screen that are not the stored ones). "Keep my changes" is the dialog's first focus and what Escape does.
 */
export function discardQuestion(n: number): { title: string; body: string; discard: string; keep: string } {
  const one = n === 1;
  return {
    title: one ? "Discard your change?" : `Discard your ${n} changes?`,
    body: one
      ? "The mark you changed goes back to the one the register holds, and the copy kept on this device is removed. This cannot be undone."
      : `The ${n} marks you changed go back to the ones the register holds, and the copy kept on this device is removed. This cannot be undone.`,
    discard: one ? "Discard 1 change" : `Discard ${n} changes`,
    keep: "Keep my changes",
  };
}

/**
 * A read that got no answer at all (R11 N1). supabase-js turns a request that never completed into an error with no
 * code and the browser's own words: "TypeError: Failed to fetch" (Chrome), "NetworkError when attempting to fetch
 * resource" (Firefox), "Load failed" (Safari); a function call into a `FunctionsFetchError`. Anything with a code is an
 * answer (a refusal, a missing column), not a dropped connection, and is never said to be one.
 */
export function readGotNoAnswer(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; message?: unknown; name?: unknown };
  if (e.name === "FunctionsFetchError") return true;
  if (typeof e.code === "string" && e.code.trim() !== "") return false;
  return typeof e.message === "string" && /failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(e.message);
}

/**
 * The one note above the register's list when the register could not be read again while the rows it read before are
 * still on screen (R11 N1). A classroom Wi-Fi with no internet fails the save AND the read after it; the list, the marks,
 * the search and the Save bar stay, and this says, once, what happened, that the marks are kept, and which button sends
 * them, by the label that button shows (`button`: "Try again" after a failed save, else "Save the register"; the sheet
 * keeps that resting label while a retry is on its way, so the sentence does not change under the teacher; null names
 * no button).
 *  - `noAnswer`: the read got no answer at all (readGotNoAnswer): said as the connection.
 *  - `changed`: marks on screen that are not the stored ones (kept on this device until the server takes them).
 *  - `toSend`: there is something for the button to send (changed marks, or a save that did not go through).
 */
export function rereadFailedNote(o: { noAnswer: boolean; changed: number; toSend: boolean; button: string | null }): string {
  const what = o.noAnswer
    ? "The connection is down: the register could not be read again."
    : "The register could not be read again.";
  if (!o.toSend) return `${what} The marks shown are the ones it held when it was last read.`;
  const kept = o.changed > 0
    ? `Your ${o.changed === 1 ? "changed mark is" : `${o.changed} changed marks are`} kept on this device.`
    : "Your marks are still here.";
  if (!o.button) return `${what} ${kept}`;
  return o.noAnswer
    ? `${what} ${kept} Once the connection is back, ${o.button} sends them.`
    : `${what} ${kept} ${o.button} sends them.`;
}

/**
 * The register's read failed and there are no rows at all to show (a first read; R11 N1): the full-sheet error. When
 * marks of this register are kept on this device (`kept`, the kept copy's count, for the person signed in) it says so,
 * with this device's failed save first (`failedLine`, failureLine's sentence) when there was one: they come back on the
 * list once a read succeeds. "Try again" is the error's own button, which reads the register.
 */
export function firstReadFailedText(o: { noAnswer: boolean; kept: number; failedLine: string | null }): { title: string; body: string } {
  const title = "The register could not be loaded";
  const connection = o.noAnswer ? `${NO_ANSWER_SENTENCE}. ` : "";
  if (o.kept <= 0) return { title, body: `${connection}Nothing was changed. Try again before marking.` };
  const kept = `Your ${o.kept === 1 ? "changed mark is" : `${o.kept} changed marks are`} kept on this device.`;
  return {
    title,
    body: `${o.failedLine ? `${o.failedLine} ` : connection}${kept} Try again reads the register; your marks come back on it, ready to send.`,
  };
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
    // R13 N2: a save the server refused is not offered as something to try again; the row opens the register, where
    // the server's next step is said.
    const refused = outcome.refused === true;
    const reason = outcome.message.replace(/[.\s]+$/, "");
    return {
      kind: "failed",
      word: REGISTER_WORDS.failed,
      sentence: refused
        ? `The server did not take the save at ${hm(outcome.at)}: ${reason}. Your marks are kept on this device.`
        : `The save at ${hm(outcome.at)} did not go through: ${reason}. Your marks are kept on this device.`,
      tone: "danger",
      action: refused ? REGISTER_ACTIONS.open : REGISTER_ACTIONS.retry,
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
