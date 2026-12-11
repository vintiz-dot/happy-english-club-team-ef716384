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
  const { data, error } = await db.from("arcade_sets").select("id, title, questions, updated_at").is("archived_at", null).order("updated_at", { ascending: false }).limit(200);
  if (error) raise(error);
  return ((data ?? []) as { id: string; title: string; questions: unknown; updated_at: string }[])
    .map((r) => ({ id: r.id, title: r.title, questions: parseQuestions(r.questions), updatedAt: r.updated_at }))
    .filter((s) => s.questions.length > 0);
}

/** Keep a set: a new one, or new questions and title for one of the teacher's own. */
export async function saveSet(set: { id?: string; title: string; questions: Question[] }): Promise<string> {
  const row = { title: set.title.trim().slice(0, 120), questions: set.questions };
  if (set.id) {
    const { error } = await db.from("arcade_sets").update(row).eq("id", set.id);
    if (error) raise(error);
    return set.id;
  }
  const { data, error } = await db.from("arcade_sets").insert(row).select("id").single();
  if (error) raise(error);
  return data.id as string;
}

export async function renameSet(id: string, title: string): Promise<void> {
  const { error } = await db.from("arcade_sets").update({ title: title.trim().slice(0, 120) }).eq("id", id);
  if (error) raise(error);
}

/** Take a set off the list. It is kept, not deleted, so a game already played still names it. */
export async function archiveSet(id: string): Promise<void> {
  const { error } = await db.from("arcade_sets").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) raise(error);
}

export interface Assignment { id: string; game: string; place: "class" | "home"; setId: string | null; dueOn: string | null; createdAt: string }

/** The games set for a class now. */
export async function listAssignments(classId: string): Promise<Assignment[]> {
  const { data, error } = await db.from("arcade_assignments").select("id, game, place, set_id, due_on, created_at").eq("class_id", classId).is("ended_at", null).order("created_at");
  if (error) raise(error);
  return ((data ?? []) as { id: string; game: string; place: "class" | "home"; set_id: string | null; due_on: string | null; created_at: string }[])
    .map((r) => ({ id: r.id, game: r.game, place: r.place, setId: r.set_id, dueOn: r.due_on, createdAt: r.created_at }));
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

export interface Assigned { classId: string; game: string; place: "class" | "home"; dueOn: string | null }

/** What a child's teachers have set for them. Children see only these. */
export async function assignedFor(studentId: string): Promise<Assigned[]> {
  const { data, error } = await db.rpc("arcade_assigned", { p_student: studentId });
  if (error) raise(error);
  return (Array.isArray(data) ? data : []).map((r: { class_id: string; game: string; place: "class" | "home"; due_on: string | null }) => ({ classId: r.class_id, game: r.game, place: r.place, dueOn: r.due_on }));
}
