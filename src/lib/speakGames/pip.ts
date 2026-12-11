/**
 * Teach Pip, the browser's side (owner, 10 Dec 2026): the child teaches Pip, the mascot, an idea from their
 * lessons, and Pip keeps asking. The rules of the talk are on the server (supabase/functions/_lib/teach-pip.ts);
 * this file is the line to it, and a stand-in for the no-sign-in preview that asks a few plain questions of its
 * own so the screen can be seen without spending anything.
 *
 * A talk's result is the TEACHER's: the child sees "your teacher is reading it" until the teacher approves, then
 * the teacher's note and how many of the unit's ideas Pip learned from them. Nothing a model wrote about the
 * child is read here (pip_home gives none).
 */
import { supabase } from "@/integrations/supabase/client";
import type { Unit } from "@/lib/lessonDecks/types";
import type { SpeakItem } from "./bank";

export interface PipTopic { key: string; title: string; question: string; ideas: string[]; words: string[]; level: number }
export interface PipTurn { who: "pip" | "child"; said: string }

export interface PipTalkSummary {
  id: string; day: string; unitKey: string; unitTitle: string;
  status: "open" | "ended" | "reviewed";
  childTurns: number; ideas: number;
  /** ideas the teacher approved as explained; null until the teacher has read the talk */
  learned: number | null;
  /** the teacher's note; null until then */
  note: string | null;
}
export interface PipHome {
  enabled: boolean;
  turnsMax: number;
  points: number;
  /** today's talk for this child (one a day), when there is one */
  today: { id: string; status: "open" | "ended" | "reviewed"; unitKey: string; childTurns: number } | null;
  talks: PipTalkSummary[];
  /** per unit: the ideas (1-based) a teacher has approved as explained */
  taught: Record<string, number[]>;
}
export interface PipStart { talkId: string; unitTitle: string; turns: PipTurn[]; turnsLeft: number }
export interface PipReply { say: string; ended: boolean; points: number; turnsLeft: number }

export interface PipLine {
  /** false: the preview's stand-in (nothing saved, no model, no points) */
  saves: boolean;
  home(): Promise<PipHome>;
  start(topic: PipTopic): Promise<PipStart>;
  turn(talkId: string, said: string, seconds: number): Promise<PipReply>;
  stop(talkId: string, seconds: number): Promise<void>;
}

/** What Pip is asked to learn about: one unit's big question and the teacher's planned understandings. */
export function pipTopic(unit: Unit | null | undefined, level: number, bank: SpeakItem[] = []): PipTopic | null {
  if (!unit) return null;
  const ideas = (unit.generalizations ?? []).map((s) => s.trim()).filter((s) => s.length >= 8).slice(0, 6);
  if (ideas.length === 0) return null;
  const words: string[] = [];
  for (const b of bank) {
    if (b.unit !== unit.unit || b.kind !== "name" || !b.say || words.includes(b.say)) continue;
    words.push(b.say);
    if (words.length >= 12) break;
  }
  return { key: `${unit.curriculum}:${unit.level}:${unit.unit}`, title: unit.title, question: unit.bigQuestion ?? "", ideas, words, level };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : d);
const status = (v: unknown): "open" | "ended" | "reviewed" => (v === "open" || v === "reviewed" ? v : "ended");

export function parsePipHome(v: unknown): PipHome {
  const o = obj(v), lim = obj(o.limits), t = o.today ? obj(o.today) : null;
  const taught: Record<string, number[]> = {};
  for (const [k, ns] of Object.entries(obj(o.taught))) taught[k] = (Array.isArray(ns) ? ns : []).map((n) => num(n)).filter((n) => n >= 1);
  return {
    enabled: o.enabled === true,
    turnsMax: num(lim.turns, 10),
    points: num(lim.points, 10),
    today: t && typeof t.id === "string" ? { id: t.id, status: status(t.status), unitKey: String(t.unit_key ?? ""), childTurns: num(t.child_turns) } : null,
    talks: (Array.isArray(o.talks) ? o.talks : []).map((x) => {
      const r = obj(x);
      return {
        id: String(r.id ?? ""), day: String(r.day ?? ""), unitKey: String(r.unit_key ?? ""), unitTitle: String(r.unit_title ?? ""),
        status: status(r.status), childTurns: num(r.child_turns), ideas: num(r.ideas),
        learned: r.learned === null || r.learned === undefined ? null : num(r.learned),
        note: typeof r.note === "string" && r.note.trim() ? r.note : null,
      };
    }),
    taught,
  };
}

const turnsOf = (v: unknown): PipTurn[] =>
  (Array.isArray(v) ? v : []).map((x) => obj(x)).filter((r) => typeof r.said === "string")
    .map((r) => ({ who: r.who === "pip" ? "pip" as const : "child" as const, said: String(r.said) }));

/** An answer the function refused, with its own words (it writes them for a child to read). */
export class PipRefused extends Error {
  constructor(message: string, readonly doneToday = false, readonly off = false) { super(message); }
}

async function ask(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke("teach-pip", { body });
  if (error) {
    // The function's own JSON is in the error's response when it answered with a status.
    let said: Record<string, unknown> = {};
    try { said = obj(await (error as { context?: Response }).context?.json()); } catch { /* no body */ }
    throw new PipRefused(typeof said.error === "string" ? said.error : "Pip could not answer. Please try again.", said.done_today === true, said.off === true);
  }
  return obj(data);
}

// Not in the generated types until the migration is applied. The function is named inside db.rpc("...") so the
// money audit (scripts/pgtest/money-write-paths.test.mjs) sees it.
type Answer = { data: unknown; error: { message?: string } | null };
const db = supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<Answer> };

/** Pip for one child in one class, through the school's function and database. */
export function databasePip(studentId: string, classId: string): PipLine {
  return {
    saves: true,
    home: async () => {
      const { data, error } = await db.rpc("pip_home", { p_student: studentId, p_class: classId });
      if (error) throw new Error(error.message || "The request failed");
      return parsePipHome(data);
    },
    start: async (topic) => {
      const r = await ask({ action: "start", student_id: studentId, class_id: classId, topic });
      return { talkId: String(r.talk_id ?? ""), unitTitle: String(r.unit_title ?? topic.title), turns: turnsOf(r.turns), turnsLeft: num(r.turns_left, 10) };
    },
    turn: async (talkId, said, seconds) => {
      const r = await ask({ action: "turn", talk_id: talkId, said, seconds: Math.round(seconds) });
      return { say: String(r.say ?? ""), ended: r.ended === true, points: num(r.points), turnsLeft: num(r.turns_left) };
    },
    stop: async (talkId, seconds) => { await ask({ action: "stop", talk_id: talkId, seconds: Math.round(seconds) }); },
  };
}

const PREVIEW_ASKS = ["Why is that?", "Can you give me an example from your day?", "What if nobody did that?", "So what is the most important thing to remember?"];

/**
 * The preview's Pip: four plain questions in a fixed order and the same closing line, nothing saved. It shows the
 * screen and the rhythm of a talk; the real Pip answers what the child actually said.
 */
export function previewPip(): PipLine {
  let asked = 0;
  let done = false;
  return {
    saves: false,
    home: async () => ({ enabled: true, turnsMax: PREVIEW_ASKS.length + 1, points: 0, today: done ? { id: "preview", status: "ended", unitKey: "", childTurns: asked } : null, talks: [], taught: {} }),
    start: async (topic) => {
      asked = 0;
      done = false;
      const first = `Hi! I am Pip. Can you teach me? ${topic.question || `What is "${topic.title}" about?`}`;
      return { talkId: "preview", unitTitle: topic.title, turns: [{ who: "pip", said: first }], turnsLeft: PREVIEW_ASKS.length + 1 };
    },
    turn: async () => {
      if (asked >= PREVIEW_ASKS.length) {
        done = true;
        return { say: "Thank you for teaching me today! Your teacher will read our talk.", ended: true, points: 0, turnsLeft: 0 };
      }
      const say = PREVIEW_ASKS[asked++];
      return { say, ended: false, points: 0, turnsLeft: PREVIEW_ASKS.length + 1 - asked };
    },
    stop: async () => { done = false; },
  };
}

// ------------------------------------------------------------------ the teacher's side

export type IdeaState = "explained" | "partly" | "not_yet";
export interface PipDraft { ideas: { n: number; state: IdeaState; evidence: string }[]; summary: string; note: string; nextQuestion: string }
export interface PipQueueTalk {
  id: string; studentId: string; studentName: string; day: string; unitTitle: string; question: string; ideas: string[];
  status: "ended" | "reviewed"; unfinished: boolean; childTurns: number; seconds: number; concern: boolean;
  draft: PipDraft | null; covered: number[]; note: string | null; turns: PipTurn[];
}
export interface PipQueue {
  enabled: boolean;
  month: { talks: number; children: number; tokensIn: number; tokensOut: number };
  talks: PipQueueTalk[];
}

export function parseDraft(v: unknown): PipDraft | null {
  if (!v || typeof v !== "object") return null;
  const o = obj(v);
  return {
    ideas: (Array.isArray(o.ideas) ? o.ideas : []).map((x) => {
      const r = obj(x);
      const state: IdeaState = r.state === "explained" || r.state === "partly" ? r.state : "not_yet";
      return { n: num(r.n), state, evidence: String(r.evidence ?? "") };
    }),
    summary: String(o.summary ?? ""), note: String(o.note ?? ""), nextQuestion: String(o.next_question ?? ""),
  };
}

export function parsePipQueue(v: unknown): PipQueue {
  const o = obj(v), m = obj(o.month);
  return {
    enabled: o.enabled === true,
    month: { talks: num(m.talks), children: num(m.children), tokensIn: num(m.tokens_in), tokensOut: num(m.tokens_out) },
    talks: (Array.isArray(o.talks) ? o.talks : []).map((x) => {
      const r = obj(x);
      return {
        id: String(r.id ?? ""), studentId: String(r.student_id ?? ""), studentName: String(r.student_name ?? ""), day: String(r.day ?? ""),
        unitTitle: String(r.unit_title ?? ""), question: String(r.question ?? ""),
        ideas: (Array.isArray(r.ideas) ? r.ideas : []).map((s) => String(s)),
        status: r.status === "reviewed" ? "reviewed" as const : "ended" as const, unfinished: r.unfinished === true,
        childTurns: num(r.child_turns), seconds: num(r.seconds), concern: r.concern === true,
        draft: parseDraft(r.draft), covered: (Array.isArray(r.covered) ? r.covered : []).map((n) => num(n)),
        note: typeof r.note === "string" && r.note ? r.note : null, turns: turnsOf(r.turns),
      };
    }),
  };
}

/** Claude Opus 5.5's list price per million tokens (10 Dec 2026), for the page's "about this much" line. */
export const PIP_PRICE = { inPerMillion: 4, outPerMillion: 20 };
export const pipDollars = (tokensIn: number, tokensOut: number) =>
  (tokensIn * PIP_PRICE.inPerMillion + tokensOut * PIP_PRICE.outPerMillion) / 1_000_000;

export const pipStaff = {
  queue: async (classId: string): Promise<PipQueue> => {
    const { data, error } = await db.rpc("pip_queue", { p_class: classId });
    if (error) throw new Error(error.message || "The request failed");
    return parsePipQueue(data);
  },
  review: async (talkId: string, covered: number[], note: string): Promise<void> => {
    const { error } = await db.rpc("pip_review", { p_talk: talkId, p_covered: covered, p_note: note });
    if (error) throw new Error(error.message || "The request failed");
  },
  setEnabled: async (on: boolean): Promise<void> => {
    const { error } = await db.rpc("pip_set_enabled", { p_on: on });
    if (error) throw new Error(error.message || "The request failed");
  },
  draft: async (talkId: string): Promise<PipDraft | null> => parseDraft((await ask({ action: "draft", talk_id: talkId })).draft),
};
