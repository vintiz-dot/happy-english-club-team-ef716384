/**
 * Voice points assistant: the contract between its three parts (owner, 27 Nov 2026).
 *
 *   1. The listener in the browser (the wake phrase "HEC add / give / yes ..." heard
 *      on the device in any voice, or the talk key; see listenerApi.ts) records the
 *      command and posts it to
 *   2. the `voice-award` edge function, which asks Gemini what was said, checks
 *      the answer against today's register and returns a VoiceAwardParse. It
 *      WRITES NOTHING: the browser saves through `awardPoints` as the teacher
 *      (RLS is the boundary), after a 3-second cancel window.
 *   3. The board overlay plays every saved award: the class board slides over
 *      the current page, shows +/-N on the child's row, re-sorts, holds 5 s and
 *      leaves the page exactly as it was.
 *
 * Owner's rules: only children marked Present or Late in the lesson running now (a register nobody
 * has saved yet holds every enrolled child as Present; a point for a child marked Absent or Excused
 * waits for the register, 11 Dec 2026);
 * at most 500 points up or down per command; a sure command saves after a
 * 3-second cancel, an unsure one waits for "HEC yes" or a tap.
 *
 * Pure: no imports.
 */

export const VOICE_AWARD_MAX_POINTS = 500;
/** A command over this many points (up or down) always waits for the teacher's yes, however sure it was. */
export const VOICE_AWARD_ASK_OVER = 100;
export const VOICE_AWARD_CANCEL_MS = 3000;
export const VOICE_AWARD_HOLD_MS = 5000;
/** Prefix of point_transactions.notes for an award made by voice. */
export const VOICE_AWARD_NOTE_PREFIX = "Voice: ";

/** The skills a voice command may name: SKILL_CONFIG keys in src/lib/skillConfig.ts. */
export const VOICE_AWARD_SKILLS = [
  "speaking",
  "listening",
  "reading",
  "writing",
  "focus",
  "teamwork",
] as const;
export type VoiceAwardSkill = (typeof VOICE_AWARD_SKILLS)[number];

export type VoiceIntent =
  | "award" // add or take away points
  | "confirm" // "HEC yes": save the pending unsure award
  | "cancel" // "HEC cancel" / "HEC no": drop the pending award
  | "undo" // "HEC undo": remove the last saved voice award
  | "none"; // nothing usable was said

/** What the browser posts to `voice-award`. */
export interface VoiceAwardRequest {
  classId: string;
  /** The lesson running now (sessions.id). The function refuses without one. */
  sessionId: string;
  /** 16 kHz mono 16-bit PCM WAV, base64, at most ~8 s. */
  audioBase64: string;
  mime: "audio/wav";
  /**
   * The talk key or button started it (10 Dec 2026): the clip may hold no wake word, and the
   * listening service is told so. Absent: the clip begins with "HEC".
   */
  trigger?: "key" | "button";
}

export interface VoiceAwardParse {
  intent: VoiceIntent;
  /** A child marked Present/Late in that lesson, or null. Never anyone else. */
  studentId: string | null;
  studentName: string | null;
  /** Signed: negative takes points away. |points| <= VOICE_AWARD_MAX_POINTS. */
  points: number | null;
  /** One of VOICE_AWARD_SKILLS, or null when none was named. */
  skill: VoiceAwardSkill | null;
  /** The words as Gemini heard them, for the card and the note. */
  heard: string;
  /** "high" saves after the cancel window; "low" waits for "HEC yes" or a tap. */
  confidence: "high" | "low";
  /** Why the answer is low or refused, in a short plain sentence for the card. */
  reason: string | null;
  /**
   * The named child is marked Absent or Excused in that lesson (owner, 11 Dec 2026: "give at once,
   * hold absent children"). Nothing is saved now: the browser keeps the points and gives them when the
   * register marks the child Present or Late (waiting.ts).
   */
  waiting?: { mark: "Absent" | "Excused" };
}

/**
 * How the ask to the listening service went (11 Dec 2026), for the record of tries: numbers and
 * the names of settings, never sound or words.
 */
export interface VoiceAwardService {
  model: string;
  /** The thinking setting the model took: "low", "minimal", "budget 0" or "default". */
  level: string;
  /** How many times the service was asked for this one command (a slow or failed ask is asked again). */
  tries: number;
  /** How long the ask that answered took, in ms. */
  askMs: number;
  finish?: string;
  /** Tokens the model spent thinking before it answered. */
  thoughts?: number;
}

export type VoiceAwardResponse =
  | {
      ok: true;
      parse: VoiceAwardParse;
      ms: number;
      svc?: VoiceAwardService;
      /** Was the lesson's register saved when the command was said? For the record of tries. */
      register?: { saved: boolean };
    }
  | {
      ok: false;
      code:
        | "no_lesson" // the session is not running now / not this class
        | "no_attendance" // no child is on the lesson's register at all
        | "not_teacher" // the caller does not teach this class (and is not admin)
        | "bad_audio"
        | "model_failed"
        | "rate_limited";
      error: string;
      /**
       * model_failed only (11 Dec 2026): "timeout" (no answer in time), "http_503" and the like,
       * "cut_off" / "empty" (an answer with nothing usable in it), "no_key", "crashed".
       */
      why?: string;
      tries?: number;
      ms?: number;
      model?: string;
    };

/** A saved voice award, announced to the board overlay. */
export interface VoiceAwardApplied {
  classId: string;
  studentId: string;
  studentName: string;
  points: number;
  skill: VoiceAwardSkill | null;
  /** point_transactions.id of the saved row, for dedupe and undo. */
  transactionId: string | null;
}
