/**
 * Voice points assistant: what to do with a command (owner, 27 Nov 2026).
 *
 * Pure: imports only ./types, so scripts/pgtest/voice-award-flow.test.mjs loads
 * it. VoiceAwardContext holds the clock, the timers and the writes; this file
 * only DECIDES. The rules:
 *   - a sure ("high") award shows a card and saves after VOICE_AWARD_CANCEL_MS
 *     unless cancelled; an unsure ("low") one waits for "HEC yes" or a tap;
 *   - "HEC cancel / no" or a tap drops the card; "HEC yes" saves a waiting card
 *     (or saves a counting-down one at once);
 *   - a NEW award command while a card is open REPLACES it (the teacher has
 *     changed their mind; nothing was saved, so nothing is lost);
 *   - "HEC undo" removes the last voice award THIS teacher saved in THIS lesson;
 *   - never more than VOICE_AWARD_MAX_POINTS up or down, never zero, never a
 *     child the register did not name;
 *   - an award for a child marked Absent or Excused is never shown or saved: it
 *     WAITS for the register (owner, 11 Dec 2026; waiting.ts).
 */
import {
  VOICE_AWARD_ASK_OVER,
  VOICE_AWARD_MAX_POINTS,
  VOICE_AWARD_NOTE_PREFIX,
  VOICE_AWARD_SKILLS,
  type VoiceAwardResponse,
  type VoiceAwardParse,
  type VoiceAwardSkill,
} from "./types";

export const SKILL_WORDS: Record<VoiceAwardSkill, string> = {
  speaking: "Speaking",
  listening: "Listening",
  reading: "Reading",
  writing: "Writing",
  focus: "Focus",
  teamwork: "Teamwork",
};

/** The word shown for an award with no skill named. */
export const NO_SKILL_LABEL = "Participation";

export const skillLabel = (skill: VoiceAwardSkill | null): string => (skill ? SKILL_WORDS[skill] : NO_SKILL_LABEL);

/** "+30", "-10" (a real minus sign). */
export function signed(points: number): string {
  return points > 0 ? `+${points}` : points < 0 ? `−${Math.abs(points)}` : "0";
}

/** The card's pending award. */
export interface PendingAward {
  studentId: string;
  studentName: string;
  points: number; // signed, non-zero, |points| <= max
  skill: VoiceAwardSkill | null;
  heard: string;
  /** The server was sure: save after the cancel window without a "yes". */
  sure: boolean;
  /** Why it is not sure (for the card). */
  reason: string | null;
}

/** "Potato +30 Writing" */
export const cardTitle = (a: Pick<PendingAward, "studentName" | "points" | "skill">): string =>
  `${a.studentName} ${signed(a.points)} ${skillLabel(a.skill)}`;

/**
 * The note saved with the points. The board overlay reads the skill by finding
 * a skill word right after VOICE_AWARD_NOTE_PREFIX, so the label comes first.
 * The words heard follow in quotes, unless they contain a skill word of their
 * own (it would be read as the skill), a quote or a line break.
 */
export function formatNote(skill: VoiceAwardSkill | null, heard: string): string {
  const head = `${VOICE_AWARD_NOTE_PREFIX}${skillLabel(skill)}`;
  const h = (heard ?? "").replace(/\s+/g, " ").trim();
  if (!h || h.includes('"')) return head;
  const lower = h.toLowerCase();
  if (VOICE_AWARD_SKILLS.some((s) => lower.includes(s))) return head;
  return `${head} - "${h.slice(0, 120)}"`;
}

export const UNDO_NOTE_WORD = "undo";

/** The note of the compensating row written when a delete is not allowed. */
export function formatUndoNote(original: Pick<PendingAward, "studentName" | "points" | "skill">): string {
  return `${VOICE_AWARD_NOTE_PREFIX}${UNDO_NOTE_WORD} ${signed(original.points)} ${skillLabel(original.skill)}`;
}

/** What a saved voice award remembers, for "HEC undo". */
export interface SavedAward {
  transactionId: string | null;
  /** Exact skill_assessments.id made on this device with the award, so undo needs no timestamp query. */
  skillRowId?: string | null;
  studentId: string;
  studentName: string;
  points: number;
  skill: VoiceAwardSkill | null;
  classId: string;
  sessionId: string;
  createdBy: string;
  savedAt: number;
  undone: boolean;
  /** created_at of the point_transactions row, to match the skill row made with it. */
  txCreatedAt?: string | null;
  /** The ids of its opposite, when undo had to write one: the same at every try, so it is stored once. */
  undoRowIds?: { point: string; skill: string };
}

export interface UndoContext {
  userId: string | null;
  /** The lesson running now, or null. */
  sessionId: string | null;
}

/** The newest award this teacher saved in this lesson that is not undone. */
export function lastUndoable(saved: SavedAward[], ctx: UndoContext): SavedAward | null {
  if (!ctx.userId || !ctx.sessionId) return null;
  for (let i = saved.length - 1; i >= 0; i--) {
    const s = saved[i];
    if (s.undone) continue;
    if (s.createdBy === ctx.userId && s.sessionId === ctx.sessionId) return s;
  }
  return null;
}

export function undoSentence(found: SavedAward | null): string {
  return found
    ? `Removed ${cardTitle(found)}.`
    : "Nothing to undo: I can only undo a voice award you saved in this lesson.";
}

/** How long a command waits for an answer (2 Jan 2027). A later answer gives no points: the class has moved on. */
export const ANSWER_WAIT_MS = 15_000;
export const TOO_SLOW_SENTENCE = "The listening service was too slow just now, so nothing was done. Please say it again.";
/** What is left of that wait for a second ask of the same command; never less than five seconds. */
export function answerWaitLeft(sentAt: number, now: number): number {
  return Math.max(5_000, Math.min(ANSWER_WAIT_MS, ANSWER_WAIT_MS - (now - sentAt)));
}

/** A plain sentence for every failure the function can answer. */
export function failureSentence(res: Extract<VoiceAwardResponse, { ok: false }>): string {
  switch (res.code) {
    case "no_lesson":
      return "This class has no lesson today that has started.";
    case "no_attendance":
      return "No child is on this lesson's register yet, so there is nobody to give points to.";
    case "not_teacher":
      return "You do not teach this class.";
    case "bad_audio":
      return "I could not use that recording. Please say it again.";
    case "model_failed":
      // Slow is not the same as broken, and neither is the teacher's fault (11 Dec 2026).
      if (res.why === "timeout") return TOO_SLOW_SENTENCE;
      if (res.why === "no_key") return "The listening service is not set up, so voice commands cannot work yet.";
      return "The listening service did not answer just now, so nothing was done. Please say it again.";
    case "rate_limited":
      return "Too many commands in a short time. Wait a moment, or use the buttons.";
    default:
      return res.error || "Something went wrong.";
  }
}

export type PendingState = { kind: "counting" | "waiting"; award: PendingAward } | null;

export type FlowAction =
  | { type: "show"; award: PendingAward }
  // The child is marked Absent or Excused: nothing is saved, the points wait for the register (waiting.ts).
  | { type: "wait"; award: PendingAward; mark: "Absent" | "Excused" }
  | { type: "save" } // save the pending card now
  | { type: "drop" }
  | { type: "undo" }
  | { type: "say"; message: string };

/** What to do with a parse, given the card that is open (if any). */
export function decide(parse: VoiceAwardParse, pending: PendingState): FlowAction {
  switch (parse.intent) {
    case "confirm":
      if (parse.confidence !== "high") return { type: "say", message: "I am not sure I heard yes. Say HEC yes again, or tap Confirm." };
      return pending ? { type: "save" } : { type: "say", message: "There is nothing waiting to confirm." };
    case "cancel":
      return pending ? { type: "drop" } : { type: "say", message: "There is nothing to cancel." };
    case "undo":
      if (parse.confidence !== "high") return { type: "say", message: "I am not sure I heard undo. Say HEC undo again, or tap Undo last." };
      // With a card open, undo means drop that card; it never reaches back to an older award.
      return pending ? { type: "drop" } : { type: "undo" };
    case "none":
      return { type: "say", message: parse.reason || (parse.heard ? `I did not find a command in "${parse.heard}".` : "I did not hear a command.") };
    case "award": {
      const pts = parse.points;
      if (!parse.studentId || !parse.studentName) {
        return { type: "say", message: parse.reason || "Which child? I could not match a name to a child in this lesson." };
      }
      if (pts === null || !Number.isFinite(pts) || !Number.isInteger(pts) || pts === 0) {
        return { type: "say", message: parse.reason || `I did not catch how many points for ${parse.studentName}.` };
      }
      if (Math.abs(pts) > VOICE_AWARD_MAX_POINTS) {
        return { type: "say", message: `${signed(pts)} is more than ${VOICE_AWARD_MAX_POINTS} points in one command. Nothing was changed.` };
      }
      // A big award is never saved by itself (owner, 1 Jan 2027: the limit went from 100 to 500).
      const big = Math.abs(pts) > VOICE_AWARD_ASK_OVER;
      const sure = parse.confidence === "high" && !big;
      const award: PendingAward = {
        studentId: parse.studentId,
        studentName: parse.studentName,
        points: pts,
        skill: parse.skill,
        heard: parse.heard,
        sure,
        reason: sure ? null : parse.reason || (big ? "That is a big award, so please confirm it." : "I am not sure I heard that right."),
      };
      // A child the register has as Absent or Excused: never a card, never a save. The open card (for
      // another child) stays as it is.
      if (parse.waiting && (parse.waiting.mark === "Absent" || parse.waiting.mark === "Excused")) {
        return { type: "wait", award, mark: parse.waiting.mark };
      }
      return { type: "show", award };
    }
    default:
      return { type: "say", message: "I did not understand that." };
  }
}

/**
 * Which awardPoints key and points to save with. A deduction cannot be a skill
 * score (skill_assessments.score is 0..100), so it is saved as a "correction";
 * a plain award with no skill is a "participation" transaction (no
 * skill_assessments row); a skill award is the skill.
 */
export function saveKey(a: Pick<PendingAward, "points" | "skill">): string {
  if (a.points < 0) return "correction";
  return a.skill ?? "participation";
}

/** The skill score saved beside the points: skill_assessments takes 0 to 100, whatever the award was. */
export const skillScoreFor = (points: number): number => Math.max(0, Math.min(100, points));

/** Whether a skill award also writes a skill_assessments row (so undo must remove it). */
export function writesSkillRow(a: Pick<PendingAward, "points" | "skill">): boolean {
  return a.points > 0 && !!a.skill;
}

/** A short line for the "last commands" list. */
export function commandLine(kind: "saved" | "undone" | "cancelled" | "ignored" | "error", text: string): string {
  const tag = kind === "saved" ? "Saved" : kind === "undone" ? "Undone" : kind === "cancelled" ? "Cancelled" : kind === "ignored" ? "Ignored" : "Problem";
  return `${tag}: ${text}`;
}
