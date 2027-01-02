/**
 * The arcade's reads and writes (tables arcade_sets, arcade_assignments, arcade_plays; migration
 * 20261211130000_arcade_games.sql). Row-level security decides who may do what: a teacher keeps their own
 * question sets, staff of a class assign its games and read its plays, and a child's page learns only which
 * games its teacher has set (the arcade_assigned function).
 *
 * `notReady` tells the page the tables are not in this database yet, so it can still play the sample sets and
 * say plainly that saving starts with the next update, instead of showing an error.
 */
import { supabase } from "@/integrations/supabase/client";
import { parseCustomConfig } from "./customTemplate";
import { itemsOf, type PlayRecord } from "./record";
import { parseQuestions } from "./sheet";
import type { GameAnswers, Question, QuestionSet } from "./types";

// The arcade_* tables and functions are newer than the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export class NotReady extends Error {
  constructor() { super("Saving starts with the next update of the app."); this.name = "NotReady"; }
}
const missing = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "PGRST205" || e.code === "42P01" || e.code === "PGRST202" || /could not find the (table|function)|does not exist/i.test(e.message ?? ""));
const raise = (e: { code?: string; message?: string }): never => { throw missing(e) ? new NotReady() : new Error(e.message || "The database refused this."); };
export const notReady = (e: unknown) => e instanceof NotReady;

export type ClockChoice = "auto" | "off" | "relaxed" | "fast";

export async function listSets(): Promise<QuestionSet[]> {
  // select("*") so custom_config is read whenever present and silently omitted before migration applies.
  const { data, error } = await db.from("arcade_sets").select("*").is("archived_at", null).order("updated_at", { ascending: false }).limit(200);
  if (error) raise(error);
  return ((data ?? []) as { id: string; title: string; questions: unknown; custom_config?: unknown; updated_at: string }[])
    .map((r) => ({
      id: r.id,
      title: r.title,
      questions: parseQuestions(r.questions),
      custom: (parseCustomConfig(r.custom_config) as unknown as Record<string, unknown> | null) ?? undefined,
      updatedAt: r.updated_at,
    }))
    .filter((s) => s.questions.length > 0);
}

const NOT_SAVED = "Nothing was saved: this set was deleted, or it belongs to another teacher. Save it as a new set.";

/** Keep a set: a new one, or new questions, title and optional full game customization. */
export async function saveSet(set: { id?: string; title: string; questions: Question[]; custom?: Record<string, unknown> | null }): Promise<string> {
  const baseRow = { title: set.title.trim().slice(0, 120), questions: set.questions };
  const fullRow = set.custom !== undefined ? { ...baseRow, custom_config: set.custom } : baseRow;
  const isMissingCol = (e: { code?: string; message?: string } | null) =>
    !!e && (e.code === "PGRST204" || /custom_config/i.test(e.message ?? ""));

  if (set.id) {
    let { data: kept, error } = await db.from("arcade_sets").update(fullRow).eq("id", set.id).select("id");
    if (error && isMissingCol(error)) {
      ({ data: kept, error } = await db.from("arcade_sets").update(baseRow).eq("id", set.id).select("id"));
    }
    if (error) raise(error);
    // an update that reaches no row is not an error to the database, but nothing was saved
    if (!kept?.length) throw new Error(NOT_SAVED);
    return set.id;
  }
  let { data, error } = await db.from("arcade_sets").insert(fullRow).select("id").single();
  if (error && isMissingCol(error)) {
    ({ data, error } = await db.from("arcade_sets").insert(baseRow).select("id").single());
  }
  if (error) raise(error);
  return data.id as string;
}

export async function renameSet(id: string, title: string): Promise<void> {
  const { data, error } = await db.from("arcade_sets").update({ title: title.trim().slice(0, 120) }).eq("id", id).select("id");
  if (error) raise(error);
  if (!data?.length) throw new Error(NOT_SAVED);
}

/** Take a set off the list. It is kept, not deleted, so a game already played still names it. */
export async function archiveSet(id: string): Promise<void> {
  const { error } = await db.from("arcade_sets").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) raise(error);
}

export interface Assignment { id: string; game: string; place: "class" | "home"; setId: string | null; dueOn: string | null; createdAt: string; answers: GameAnswers; shift: number }

/** The games set for a class now. */
export async function listAssignments(classId: string): Promise<Assignment[]> {
  const { data, error } = await db.from("arcade_assignments").select("id, game, place, set_id, due_on, created_at, answers, shift").eq("class_id", classId).is("ended_at", null).order("created_at");
  if (error) raise(error);
  return ((data ?? []) as { id: string; game: string; place: "class" | "home"; set_id: string | null; due_on: string | null; created_at: string; answers: GameAnswers | null; shift: number | null }[])
    .map((r) => ({ id: r.id, game: r.game, place: r.place, setId: r.set_id, dueOn: r.due_on, createdAt: r.created_at, answers: r.answers ?? "question", shift: r.shift ?? 0 }));
}

export async function assign(a: { classId: string; game: string; place: "class" | "home"; setId?: string | null; dueOn?: string | null; shift?: number; answers?: GameAnswers; clock?: ClockChoice }): Promise<void> {
  const { error } = await db.from("arcade_assignments").insert({
    class_id: a.classId, game: a.game, place: a.place, set_id: a.setId ?? null, due_on: a.dueOn || null,
    shift: a.shift ?? 0, answers: a.answers ?? "question", clock: a.clock ?? "auto",
  });
  // one open assignment a class, game and place: set twice is set once
  if (error && error.code !== "23505") raise(error);
}

export async function setDue(id: string, dueOn: string | null): Promise<void> {
  const { error } = await db.from("arcade_assignments").update({ due_on: dueOn || null }).eq("id", id);
  if (error) raise(error);
}

/** Take a game away from a class. The row is kept with the time it ended. */
export async function unassign(id: string): Promise<void> {
  const { error } = await db.from("arcade_assignments").update({ ended_at: new Date().toISOString() }).eq("id", id);
  if (error) raise(error);
}

export interface Play { id: string; game: string; setTitle: string; seconds: number; playedAt: string; asked: number; right: number; crews: { name: string; gems: number }[] }

export async function savePlay(p: { classId: string; game: string; setId: string | null; setTitle: string; seconds: number; summary: unknown }): Promise<void> {
  const { error } = await db.from("arcade_plays").insert({
    class_id: p.classId, game: p.game, set_id: p.setId, set_title: p.setTitle.slice(0, 120),
    seconds: Math.max(0, Math.min(14400, Math.round(p.seconds))), summary: p.summary ?? {},
  });
  if (error) raise(error);
}

export async function recentPlays(classId: string): Promise<Play[]> {
  const { data, error } = await db.from("arcade_plays").select("id, game, set_title, seconds, played_at, summary").eq("class_id", classId).order("played_at", { ascending: false }).limit(8);
  if (error) raise(error);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return ((data ?? []) as { id: string; game: string; set_title: string; seconds: number; played_at: string; summary: Record<string, unknown> | null }[]).map((r) => {
    const crews = Array.isArray(r.summary?.crews) ? (r.summary!.crews as { name?: unknown; gems?: unknown }[]) : [];
    return {
      id: r.id, game: r.game, setTitle: r.set_title, seconds: r.seconds, playedAt: r.played_at, asked: num(r.summary?.asked), right: num(r.summary?.right),
      crews: crews.map((c) => ({ name: typeof c?.name === "string" ? c.name : "Crew", gems: num(c?.gems) })),
    };
  });
}

/**
 * The class's games of the last four weeks with each answer kept (summary.items, record.ts): what brings missed
 * questions back and what the teacher's own view of each child reads. Staff of the class only (row-level security).
 */
export async function playHistory(classId: string, days = 28): Promise<PlayRecord[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await db.from("arcade_plays").select("set_id, played_at, summary").eq("class_id", classId).gte("played_at", since).order("played_at", { ascending: false }).limit(80);
  if (error) raise(error);
  return ((data ?? []) as { set_id: string | null; played_at: string; summary: unknown }[]).map((r) => ({ playedAt: r.played_at, setId: r.set_id, items: itemsOf(r.summary) }));
}

/** Question sets by id, as far as this teacher may read them (their own, or ones set for their classes). */
export async function setsByIds(ids: string[]): Promise<QuestionSet[]> {
  const want = [...new Set(ids.filter((id) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)))].slice(0, 100);
  if (!want.length) return [];
  const { data, error } = await db.from("arcade_sets").select("id, title, questions, updated_at").in("id", want);
  if (error) raise(error);
  return ((data ?? []) as { id: string; title: string; questions: unknown; updated_at: string }[]).map((r) => ({ id: r.id, title: r.title, questions: parseQuestions(r.questions), updatedAt: r.updated_at }));
}

export interface Assigned {
  classId: string; game: string; place: "class" | "home"; dueOn: string | null;
  /** the assignment itself, its question set's name, and how often this child has played it (after the update that brings missions) */
  id: string | null; title: string | null; done: number;
}

/** What a child's teachers have set for them. Children see only these. */
export async function assignedFor(studentId: string): Promise<Assigned[]> {
  const { data, error } = await db.rpc("arcade_assigned", { p_student: studentId });
  if (error) raise(error);
  return (Array.isArray(data) ? data : []).map((r: { class_id: string; game: string; place: "class" | "home"; due_on: string | null; id?: string; title?: string | null; done?: number }) => ({
    classId: r.class_id, game: r.game, place: r.place, dueOn: r.due_on, id: r.id ?? null, title: r.title ?? null, done: Number(r.done) || 0,
  }));
}

// ------------------------------------------------------------------ missions: an arcade game on a question set, at home
// (migration 20261211140000_arcade_missions.sql; the database decides who may play and holds what a game can bring)

export interface Mission {
  id: string; classId: string; game: string; title: string; questions: Question[];
  shift: -1 | 0 | 1; answers: GameAnswers; clock: ClockChoice; dueOn: string | null;
  /** games this child has kept of this mission */
  plays: number;
  /** gems the whole class has brought home on it */
  classGems: number;
  /** seconds of listening left today for this child at home (shared with the older home games) */
  micLeft: number;
}

/** A mission's questions, when the child presses Play. Refused unless the teacher set it for the child's class. */
export async function openMission(studentId: string, assignmentId: string): Promise<Mission> {
  const { data, error } = await db.rpc("arcade_mission", { p_student: studentId, p_assignment: assignmentId });
  if (error) raise(error);
  const r = (data ?? {}) as Record<string, unknown>;
  const shift = Number(r.shift);
  return {
    id: String(r.id ?? assignmentId), classId: String(r.class_id ?? ""), game: String(r.game ?? ""), title: String(r.title ?? "Questions"),
    questions: parseQuestions(r.questions), shift: shift === -1 || shift === 1 ? shift : 0,
    answers: r.answers === "say" || r.answers === "quiet" ? r.answers : "question",
    clock: r.clock === "off" || r.clock === "relaxed" || r.clock === "fast" ? r.clock : "auto",
    dueOn: typeof r.due_on === "string" ? r.due_on : null, plays: Number(r.plays) || 0, classGems: Number(r.class_gems) || 0, micLeft: Number(r.mic_left) || 0,
  };
}

export interface MissionKept { first: boolean; plays: number; gems: number; classGems: number }

/** Keep one finished game of a mission. */
export async function finishMission(g: { studentId: string; assignmentId: string; seconds: number; micSeconds: number; asked: number; right: number; gems: number }): Promise<MissionKept> {
  const whole = (n: number) => Math.max(0, Math.round(Number.isFinite(n) ? n : 0));
  const { data, error } = await db.rpc("arcade_mission_finish", {
    p_student: g.studentId, p_assignment: g.assignmentId, p_seconds: whole(g.seconds), p_mic_seconds: whole(g.micSeconds),
    p_asked: whole(g.asked), p_right: whole(g.right), p_gems: whole(g.gems),
  });
  if (error) raise(error);
  const r = (data ?? {}) as Record<string, unknown>;
  return { first: r.first === true, plays: Number(r.plays) || 0, gems: Number(r.gems) || 0, classGems: Number(r.class_gems) || 0 };
}

export interface MissionPlayed { assignmentId: string; studentId: string; asked: number; right: number; gems: number; playedAt: string }

/** The teacher's page: the mission games a class's children have kept (who has played, never a ranking). */
export async function missionPlays(classId: string): Promise<MissionPlayed[]> {
  const { data, error } = await db.from("arcade_mission_plays").select("assignment_id, student_id, asked, rights, gems, played_at").eq("class_id", classId).order("played_at", { ascending: false }).limit(1000);
  if (error) raise(error);
  return ((data ?? []) as { assignment_id: string; student_id: string; asked: number; rights: number; gems: number; played_at: string }[])
    .map((r) => ({ assignmentId: r.assignment_id, studentId: r.student_id, asked: r.asked, right: r.rights, gems: r.gems, playedAt: r.played_at }));
}
