/**
 * chat Edge Function — the HEC assistant (9-Layer Production Agent Architecture).
 * ===============================================================================
 * A context-aware helper for parents, students, teachers and admins.
 *
 * 9-LAYER ARCHITECTURE & SECURITY MODEL — read this before touching anything:
 *
 *   1. READ-ONLY BY CONSTRUCTION. This function performs ZERO database
 *      writes. No insert/update/upsert/delete appears anywhere in it, and
 *      the only database functions it calls are the ones in READ_RPCS
 *      (school-tools.ts): all STABLE, so Postgres itself refuses to let
 *      them write. Saving history is a CLIENT action against own-row RLS
 *      tables that the model has no tool for and never sees.
 *
 *   2. THE SECURITY BOUNDARY IS POSTGRES RLS + ZERO-TRUST RBAC, NOT THE PROMPT.
 *      Every data tool runs on a client bound to the CALLER'S OWN JWT (anon key +
 *      forwarded Authorization header). Identity comes exclusively from the JWT,
 *      never from conversation claims or self-asserted tool arguments (`user_id`,
 *      `role` are hard-rejected by `_lib/chat-tool-bounds.ts`).
 *
 *   3. VERSIONED PROMPT & HYBRID RAG WITH CONFIDENCE GATING.
 *      Prompts live in `prompts/assistant.v1.yaml` (validated by `_lib/chat-context.ts`),
 *      and school handbook/governance retrieval runs through `_lib/chat-rag.ts`
 *      with default-deny role metadata filtering, BM25 + 128-dim semantic embeddings,
 *      reranking, inline citations, and `NO_VERIFIED_CONTEXT` abstention gating.
 *
 *   4. INBOUND / OUTBOUND SECURITY GUARDRAILS & DETERMINISTIC BUSINESS CAPS.
 *      `_lib/chat-guardrails.ts` strips zero-width/bidi/control obfuscation,
 *      wraps untrusted pasted payloads, escapes `</data>` breakouts in DB rows,
 *      locks down mutation proposals on direct/indirect prompt injection, and
 *      masks leaked secrets, UUIDs, and unauthorized cross-role PII on output.
 *      `_lib/chat-tool-bounds.ts` enforces strict schema validation, timeouts,
 *      hard VND caps, deterministic idempotency keys, and HITL review queues.
 *
 *   5. AUTH-SCOPED SEMANTIC CACHE, TIERED MODEL ROUTER & DISTRIBUTED TRACING.
 *      `_lib/chat-router-cache.ts` caches non-private read-only handbook FAQs
 *      scoped strictly by `(tenant_id, role, prompt_version, kb_version)` and
 *      routes between fast Claude Haiku and frontier Claude Opus (with mid-flight
 *      escalation and gpt-4o-mini emergency fallback). `_lib/chat-tracing.ts`
 *      emits structured `trace_id` observability logs per turn.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireSpender, SIGNED_IN_ROLES, type SpendGate } from "../_lib/ai-gate.ts";
import { safeParseJson } from "../_lib/text.ts";
import {
  ACTIVE_PROMPT_HASH,
  ACTIVE_PROMPT_VERSION,
  asDate,
  asMonth,
  buildSystemPrompt,
  closeByName,
  fitJson,
  isUuid,
  matchByName,
  monthBounds,
  nameFromEmail,
  readPage,
  schoolToday,
  shiftDate,
  weekdayOf,
  type AssistantRole,
  type PageRef,
  type PersonRef,
  type SchoolDay,
} from "../_lib/chat-context.ts";
import { draftPlan, PAYMENT_METHODS } from "../_lib/chat-plan.ts";
import { ACTIVE_KB_VERSION, searchKnowledgeBase } from "../_lib/chat-rag.ts";
import {
  BUSINESS_CAPS,
  ToolSchemaValidationError,
  ZeroTrustViolationError,
  assertToolRole,
  evaluateMoneyChangeBounds,
  evaluateProposalBounds,
  validateToolInput,
  withToolTimeout,
  type HitlReviewStatus,
} from "../_lib/chat-tool-bounds.ts";
import {
  maskOutboundText,
  sanitizeInboundText,
  sanitizeToolOutputForModel,
  scanForPromptInjection,
} from "../_lib/chat-guardrails.ts";
import {
  classifyAndRouteQuery,
  defaultSemanticCache,
  shouldEscalateMidFlight,
  type CacheScope,
} from "../_lib/chat-router-cache.ts";
import { TraceCollector } from "../_lib/chat-tracing.ts";
import {
  CHAT_CLAUDE_MODEL,
  ModelUnavailable,
  runClaude,
  runOpenAI,
  shortReason,
  type RunOptions,
  type RunResult,
} from "./model.ts";
import { CALLABLE_FUNCTIONS, schoolTools, type CallableFunction, type FunctionAnswer } from "./school-tools.ts";
import { changeTools, type CheckedProposal } from "./change-tools.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "x-trace-id",
};

const TURN_BUDGET_MS = 110_000;
const FUNCTION_TIMEOUT_MS = 40_000;
const MAX_HISTORY_MESSAGES = 30;
const MAX_MESSAGE_CHARS = 4_000;
const MAX_TOOL_RESULT_CHARS = 24_000;
const DAILY_MESSAGE_CAP = 80; // best-effort, per warm instance (no DB writes allowed)

const usage = new Map<string, { day: string; count: number }>();
function overDailyCap(userId: string): boolean {
  const day = new Date().toISOString().slice(0, 10);
  const u = usage.get(userId);
  if (!u || u.day !== day) {
    usage.set(userId, { day, count: 1 });
    return false;
  }
  u.count++;
  return u.count > DAILY_MESSAGE_CAP;
}

async function callAsCaller(
  name: CallableFunction,
  body: unknown,
  authorization: string,
  anonKey: string,
): Promise<FunctionAnswer> {
  if (!(CALLABLE_FUNCTIONS as readonly string[]).includes(name)) {
    throw new Error(`${name} is not a function the assistant may ask`);
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FUNCTION_TIMEOUT_MS);
  try {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/${name}`, {
      method: "POST",
      headers: { Authorization: authorization, apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: ctl.signal,
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw new Error(`${name} took too long to answer`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ── Tool registry ──────────────────────────────────────────────────────────

interface StaffRecord {
  kind: "teacher" | "teaching_assistant";
  id: string;
  name: string;
}

interface ToolContext {
  role: AssistantRole;
  userId: string;
  today: SchoolDay;
  staff: StaffRecord | null;
  ownStudentIds: string[];
  staffClasses: () => Promise<PersonRef[]>;
  staffStudentIds: () => Promise<Set<string>>;
  userTexts: string[];
  propose: (p: Proposal) => void;
  proposeChecked: (p: CheckedProposal) => void;
  callFunction: (name: CallableFunction, body: unknown) => Promise<FunctionAnswer>;
  onRagResult?: (res: ReturnType<typeof searchKnowledgeBase>) => void;
}

interface Proposal {
  proposal_id: string;
  idempotency_key?: string;
  hitl_review?: HitlReviewStatus;
  instruction: string;
  plan: Record<string, unknown>;
  summary: string[];
  warnings: string[];
}

interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  roles: string[];
  timeoutMs?: number;
  run: (userDb: any, args: any, ctx: ToolContext) => Promise<unknown>;
}

class Refusal extends Error {}

const clampLimit = (n: unknown, max: number, dflt: number) => {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), max) : dflt;
};

const one = (v: any) => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
const vnd = (v: unknown) => Math.round(Number(v) || 0);
const hhmm = (t: unknown) => (typeof t === "string" ? t.slice(0, 5) : null);
const toPerson = (s: any): PersonRef => ({ id: s.id, name: s.full_name });

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const stillEnrolled = (today: SchoolDay) => `end_date.is.null,end_date.gte.${today.date}`;

async function fetchStaffClasses(userDb: any, staff: StaffRecord, today: SchoolDay): Promise<PersonRef[]> {
  const from = shiftDate(today.date, -7);
  const to = shiftDate(today.date, 60);
  const byId = new Map<string, PersonRef>();
  const add = (c: any) => {
    if (c?.id && !byId.has(c.id)) byId.set(c.id, { id: c.id, name: c.name || "Class" });
  };

  if (staff.kind === "teacher") {
    const [rostered, covering] = await Promise.all([
      userDb.from("classes").select("id, name, default_teacher_id, schedule_template").eq("is_active", true).limit(500),
      userDb
        .from("sessions")
        .select("class_id, classes!inner(id, name, is_active)")
        .eq("teacher_id", staff.id)
        .neq("status", "Canceled")
        .eq("classes.is_active", true)
        .gte("date", from)
        .lte("date", to)
        .limit(1000),
    ]);
    if (rostered.error) throw new Error(rostered.error.message);
    if (covering.error) throw new Error(covering.error.message);
    for (const c of rostered.data ?? []) {
      const slots = c.schedule_template?.weeklySlots;
      const onSlot = Array.isArray(slots) && slots.some((s: any) => s?.teacherId === staff.id);
      if (c.default_teacher_id === staff.id || onSlot) add(c);
    }
    for (const s of covering.data ?? []) add(one(s.classes));
  } else {
    const { data, error } = await userDb
      .from("session_participants")
      .select("sessions!inner(class_id, date, status, classes!inner(id, name, is_active))")
      .eq("teaching_assistant_id", staff.id)
      .eq("participant_type", "teaching_assistant")
      .neq("sessions.status", "Canceled")
      .eq("sessions.classes.is_active", true)
      .gte("sessions.date", from)
      .lte("sessions.date", to)
      .limit(1000);
    if (error) throw new Error(error.message);
    for (const p of data ?? []) add(one(one(p.sessions)?.classes));
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

interface RosterEntry {
  id: string;
  name: string;
  active: boolean;
  classes: string[];
}

async function rosterOf(userDb: any, classIds: string[], today: SchoolDay): Promise<Map<string, RosterEntry>> {
  const byStudent = new Map<string, RosterEntry>();
  for (const ids of chunk(classIds, 100)) {
    const { data, error } = await userDb
      .from("enrollments")
      .select("student_id, classes(name), students(full_name, is_active)")
      .in("class_id", ids)
      .or(stillEnrolled(today))
      .limit(1000);
    if (error) throw new Error(error.message);
    for (const e of data ?? []) {
      const s = one(e.students);
      if (!s) continue;
      const entry = byStudent.get(e.student_id) ?? {
        id: e.student_id,
        name: s.full_name,
        active: s.is_active !== false,
        classes: [] as string[],
      };
      const cls = one(e.classes)?.name;
      if (cls && !entry.classes.includes(cls)) entry.classes.push(cls);
      byStudent.set(e.student_id, entry);
    }
  }
  return byStudent;
}

async function classesOf(userDb: any, studentIds: string[], today: SchoolDay): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const ids of chunk(studentIds, 100)) {
    const { data, error } = await userDb
      .from("enrollments")
      .select("student_id, classes(name)")
      .in("student_id", ids)
      .or(stillEnrolled(today))
      .limit(1000);
    if (error) throw new Error(error.message);
    for (const e of data ?? []) {
      const name = one(e.classes)?.name;
      if (!name) continue;
      const names = out.get(e.student_id) ?? [];
      if (!names.includes(name)) names.push(name);
      out.set(e.student_id, names);
    }
  }
  return out;
}

async function studentFor(args: any, ctx: ToolContext): Promise<string> {
  const sid = String(args?.student_id ?? "")
    .trim()
    .toLowerCase();
  if (!isUuid(sid)) throw new Refusal("No valid student_id was given — look the student up with find_students first.");
  if ((ctx.role === "family" || ctx.role === "student") && !ctx.ownStudentIds.includes(sid)) {
    throw new Refusal(
      ctx.role === "family"
        ? "That student is not one of this parent's children."
        : "That is not this student's own record.",
    );
  }
  if (ctx.role === "teacher" && !(await ctx.staffStudentIds()).has(sid)) {
    throw new Refusal("That student is not in any of this teacher's classes.");
  }
  return sid;
}

async function classFor(args: any, ctx: ToolContext): Promise<string> {
  const cid = String(args?.class_id ?? "")
    .trim()
    .toLowerCase();
  if (!isUuid(cid)) throw new Refusal("No valid class_id was given — look the class up with get_class_details first.");
  if (ctx.role === "teacher" && !(await ctx.staffClasses()).some((c) => c.id === cid)) {
    throw new Refusal("That class is not one of this teacher's classes.");
  }
  return cid;
}

const studentShape = (s: any) => ({
  id: s.id,
  name: s.full_name,
  active: s.is_active !== false,
  family: one(s.families)?.name ?? null,
  classes: null as string[] | null,
});

const TOOLS: ToolDef[] = [
  {
    name: "search_school_handbook",
    description:
      "Search Happy English Club's verified school handbook and role-scoped operational policies " +
      "(programmes, Common Core ELA & IELTS curriculum, standard 90-min and 120-min lesson fees, " +
      "sibling & referral discounts, excused absence billing rules, free Saturday Reading Club, " +
      "Summer Camp 2027, opening hours, address, phone/Zalo contact, Family Portal privacy, and " +
      "staff/admin governance). Uses hybrid lexical + semantic search with confidence gating: if " +
      "it returns NO_VERIFIED_CONTEXT, state clearly what cannot be verified and offer escalation " +
      "to the school office rather than guessing. Cite returned policy chunks inline as (source_id, section).",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: {
          type: "string",
          description: "the policy, programme, fee, club, camp, or school rule question to verify",
        },
        top_k: {
          type: "number",
          description: "max chunks to retrieve (1-5, default 3)",
        },
      },
      required: ["query"],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (_userDb, args, ctx) => {
      const topK = clampLimit(args.top_k, 5, 3);
      const res = searchKnowledgeBase(String(args.query ?? ""), {
        role: ctx.role,
        topK,
      });
      ctx.onRagResult?.(res);
      return {
        status: res.status,
        kb_version: res.kb_version,
        confidence_gated: res.confidence_gated,
        instruction: res.instruction,
        chunks: res.chunks.map((c) => ({
          chunk_id: c.id,
          source_id: c.source_id,
          section: c.section,
          citation: c.citation,
          updated_at: c.updated_at,
          rerank_score: c.rerank_score,
          content: c.content,
        })),
      };
    },
  },
  {
    name: "find_students",
    description:
      "Find students by name — or, with no name, list the students this user can see — with each " +
      "one's student_id (which the other tools need), current classes and family. Admins search the " +
      "whole school, teachers their own classes, parents their own children, a student only " +
      "themself. Names match without accents and in any order; an admin may also give the family's " +
      "name. When nothing matches as typed, close_matches lists names that differ by a small typing " +
      "slip. Call this first when asked about a student whose student_id you do not have yet.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "all or part of the student's name" },
        include_inactive: { type: "boolean", description: "admins: also search students who have left" },
      },
      required: [],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const wanted = String(args.name ?? "")
        .trim()
        .slice(0, 80);
      let pool: ReturnType<typeof studentShape>[];

      if (ctx.role === "admin") {
        let q = userDb
          .from("students")
          .select("id, full_name, is_active, families(name)")
          .order("full_name")
          .limit(1000);
        if (!args.include_inactive) q = q.eq("is_active", true);
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        pool = (data ?? []).map(studentShape);
      } else if (ctx.role === "teacher") {
        const roster = await rosterOf(
          userDb,
          (await ctx.staffClasses()).map((c) => c.id),
          ctx.today,
        );
        pool = [...roster.values()].map((s) => ({ ...s, family: null }));
      } else {
        if (!ctx.ownStudentIds.length)
          return { total: 0, students: [], note: "No students are linked to this account yet." };
        const { data, error } = await userDb
          .from("students")
          .select("id, full_name, is_active, families(name)")
          .in("id", ctx.ownStudentIds);
        if (error) throw new Error(error.message);
        pool = (data ?? []).map(studentShape);
      }

      let matches = matchByName(pool, wanted, (s) => s.name);
      const notes: string[] = [];
      let close: typeof pool = [];
      if (wanted && !matches.length) {
        const ofFamily =
          ctx.role === "admin"
            ? matchByName(
                pool.filter((s) => s.family),
                wanted,
                (s) => String(s.family),
              )
            : [];
        if (ofFamily.length) {
          matches = ofFamily;
          notes.push(`No student is called "${wanted}", but a family is: these are that family's children.`);
        } else {
          close = closeByName(pool, wanted, (s) => s.name);
        }
      }
      const shown = matches.slice(0, 25);
      const unclassed = [...shown, ...close].filter((s) => s.classes === null);
      if (unclassed.length) {
        const classes = await classesOf(
          userDb,
          unclassed.map((s) => s.id),
          ctx.today,
        );
        for (const s of unclassed) s.classes = classes.get(s.id) ?? [];
      }

      const where = {
        admin: "in the school",
        teacher: "in this teacher's classes",
        family: "among this parent's children",
        student: "on this account",
      }[ctx.role];
      if (matches.length > shown.length) {
        notes.push(
          `${matches.length} students match; showing the first ${shown.length}. Search by name to narrow it down.`,
        );
      }
      if (wanted && !matches.length) {
        notes.push(
          close.length
            ? `No student is called exactly "${wanted}" ${where}. close_matches lists the nearest names: if one ` +
                `is plainly who they meant, carry on with that student and say which name you used; otherwise ` +
                `ask which they meant.`
            : `No student matching "${wanted}" was found ${where}.` +
                (ctx.role === "admin" || ctx.role === "teacher"
                  ? " If it could be the name of a class, look it up with get_class_details."
                  : ""),
        );
      }
      const shape = (s: (typeof pool)[number]) => ({
        student_id: s.id,
        name: s.name,
        ...(s.active ? {} : { left_the_school: true }),
        classes: s.classes ?? [],
        ...(s.family ? { family: s.family } : {}),
      });
      return {
        total: matches.length,
        students: shown.map(shape),
        ...(close.length ? { close_matches: close.map(shape) } : {}),
        ...(notes.length ? { note: notes.join(" ") } : {}),
      };
    },
  },
  {
    name: "get_student_overview",
    description:
      "The learning snapshot for one student: points (this month and all time), classes, attendance " +
      "rate, word-bank " +
      "size, CEFR history, plus the AI journey summary/strengths/struggles WHEN one has been " +
      "generated. The main tool for 'how is X doing?' and 'tell me about myself'. The concrete " +
      "numbers are always present even if the AI summary is not.",
    parameters: {
      type: "object",
      properties: { student_id: { type: "string", description: "student_id from find_students" } },
      required: ["student_id"],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const sid = await studentFor(args, ctx);
      const since = shiftDate(ctx.today.date, -60);

      const [profile, points, cefr, student, vocab, attend, enr] = await Promise.all([
        userDb
          .from("student_learning_profiles")
          .select("summary, strengths, struggles, cefr_estimate, vocab_words, transcripts_analyzed, updated_at")
          .eq("student_id", sid)
          .maybeSingle(),
        userDb
          .from("student_points")
          .select(
            "total_points, vocabulary_quiz_points, homework_points, participation_points, reading_theory_points, month",
          )
          .eq("student_id", sid),
        userDb
          .from("cefr_assessments")
          .select("level, source, assessed_at")
          .eq("student_id", sid)
          .order("assessed_at", { ascending: false })
          .limit(5),
        userDb.from("students").select("full_name, date_of_birth").eq("id", sid).maybeSingle(),
        userDb.from("student_vocabulary_entries").select("id", { count: "exact", head: true }).eq("student_id", sid),
        userDb
          .from("attendance")
          .select("status, sessions!inner(date)")
          .eq("student_id", sid)
          .gte("sessions.date", since)
          .limit(200),
        userDb
          .from("enrollments")
          .select("class_id, classes(name)")
          .eq("student_id", sid)
          .or(stillEnrolled(ctx.today))
          .limit(10),
      ]);

      const rows: any[] = points.data ?? [];
      const sum = (k: string) => rows.reduce((t, r) => t + (Number(r[k]) || 0), 0);
      const monthPoints = rows
        .filter((r) => r.month === ctx.today.month)
        .reduce((t, r) => t + (Number(r.total_points) || 0), 0);
      const att: any[] = attend.data ?? [];
      const present = att.filter((a) => a.status === "Present").length;

      const issues = [
        profile.error && `profile: ${profile.error.message}`,
        points.error && `points: ${points.error.message}`,
        cefr.error && `cefr: ${cefr.error.message}`,
        vocab.error && `vocabulary: ${vocab.error.message}`,
        attend.error && `attendance: ${attend.error.message}`,
        enr.error && `classes: ${enr.error.message}`,
      ].filter(Boolean);

      return {
        student_name: student.data?.full_name ?? null,
        total_points: rows.length ? sum("total_points") : 0,
        total_points_covers: "every month and class since they joined",
        points_this_month: { month: ctx.today.month, points: monthPoints },
        points_breakdown: rows.length
          ? {
              vocabulary: sum("vocabulary_quiz_points"),
              homework: sum("homework_points"),
              participation: sum("participation_points"),
              reading_theory: sum("reading_theory_points"),
            }
          : null,
        classes: (enr.data ?? []).map((e: any) => one(e.classes)?.name).filter(Boolean),
        words_in_word_bank: vocab.count ?? 0,
        attendance_last_60_days: att.length
          ? { attended: present, recorded: att.length, rate_percent: Math.round((present / att.length) * 100) }
          : null,
        recent_cefr: cefr.data ?? [],
        ai_profile: profile.data ?? null,
        ai_profile_note: profile.data
          ? undefined
          : "No AI learning profile has been generated for this student yet — use the concrete numbers above and do not say you know nothing about them.",
        ...(issues.length ? { retrieval_problems: issues } : {}),
      };
    },
  },
  {
    name: "get_recent_lessons",
    description:
      "Recent lesson summaries (date, class, title, summary, materials, homework) for one class " +
      "(class_id) or for one student's classes (student_id). Parents and students may leave both out " +
      "to get their own; teachers may leave both out to get all their classes. These are the " +
      "student-safe overviews — use for 'what did they learn?', 'any homework?', 'summarise the last lesson'.",
    parameters: {
      type: "object",
      properties: {
        class_id: { type: "string" },
        student_id: { type: "string" },
        limit: { type: "number", description: "max lessons, default 5" },
      },
      required: [],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const limit = clampLimit(args.limit, 10, 5);
      let classIds: string[];
      if (args.class_id) {
        classIds = [await classFor(args, ctx)];
      } else if (args.student_id || ctx.role === "family" || ctx.role === "student") {
        const studentIds = args.student_id ? [await studentFor(args, ctx)] : ctx.ownStudentIds;
        if (!studentIds.length) return [];
        const { data: enr, error: e1 } = await userDb
          .from("enrollments")
          .select("class_id")
          .in("student_id", studentIds)
          .limit(20);
        if (e1) throw new Error(e1.message);
        classIds = [...new Set<string>((enr || []).map((r: any) => r.class_id))];
      } else if (ctx.role === "teacher") {
        classIds = (await ctx.staffClasses()).map((c) => c.id);
      } else {
        throw new Refusal("Pass a class_id (get_class_details) or a student_id (find_students).");
      }
      if (!classIds.length) return [];
      const { data, error } = await userDb
        .from("lesson_overviews")
        .select("lesson_date, title, summary, materials, homework, classes(name)")
        .in("class_id", classIds)
        .order("lesson_date", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return (data ?? []).map(({ classes, ...lesson }: any) => ({ ...lesson, class: one(classes)?.name ?? null }));
    },
  },
  {
    name: "get_attendance",
    description:
      "The register for one student: each lesson's date, class and mark (Present, Absent, Excused), " +
      "with counts. By default the last 30 days up to today; pass from and to (YYYY-MM-DD) for any " +
      "other dates, e.g. a whole month.",
    parameters: {
      type: "object",
      properties: {
        student_id: { type: "string" },
        days: { type: "number", description: "how many days back from today, default 30" },
        from: { type: "string", description: "first day, YYYY-MM-DD" },
        to: { type: "string", description: "last day, YYYY-MM-DD (default today)" },
      },
      required: ["student_id"],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const sid = await studentFor(args, ctx);
      const days = clampLimit(args.days, 400, 30);
      let to = asDate(args.to) ?? ctx.today.date;
      let since = asDate(args.from) ?? shiftDate(to, -days);
      if (to < since) [since, to] = [to, since];
      const { data, error } = await userDb
        .from("attendance")
        .select("status, sessions!inner(date, start_time, status, classes(name))")
        .eq("student_id", sid)
        .gte("sessions.date", since)
        .lte("sessions.date", to)
        .limit(400);
      if (error) throw new Error(error.message);
      const records = (data ?? [])
        .filter((r: any) => one(r.sessions)?.status !== "Canceled")
        .map((r: any) => ({
          date: one(r.sessions)?.date ?? null,
          class_name: one(one(r.sessions)?.classes)?.name ?? null,
          status: r.status,
        }))
        .sort((a: any, b: any) => String(b.date).localeCompare(String(a.date)));
      const attended = records.filter((r: any) => r.status === "Present").length;
      const byStatus: Record<string, number> = {};
      for (const r of records) {
        const k = String(r.status || "unmarked").toLowerCase();
        byStatus[k] = (byStatus[k] ?? 0) + 1;
      }
      return {
        from: since,
        to,
        days_covered: days,
        recorded: records.length,
        attended,
        by_status: byStatus,
        rate_percent: records.length ? Math.round((attended / records.length) * 100) : null,
        records,
      };
    },
  },
  {
    name: "get_schedule",
    description:
      "Upcoming (and optionally recent past) lessons for ONE student: date, start time and class " +
      "name. Use for 'when is my next class?', 'what time is my lesson?' and 'do I have class " +
      "tomorrow?'. For a whole day or the school's timetable use get_sessions instead.",
    parameters: {
      type: "object",
      properties: {
        student_id: { type: "string" },
        limit: { type: "number", description: "max sessions, default 5" },
        include_past: { type: "boolean", description: "also return the previous few sessions" },
      },
      required: ["student_id"],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const sid = await studentFor(args, ctx);
      const limit = clampLimit(args.limit, 20, 5);
      const today = ctx.today.date;

      const { data: enr, error: e1 } = await userDb
        .from("enrollments")
        .select("class_id")
        .eq("student_id", sid)
        .or(stillEnrolled(ctx.today))
        .limit(10);
      if (e1) throw new Error(e1.message);
      const classIds = [...new Set((enr || []).map((r: any) => r.class_id))].filter(Boolean);
      if (!classIds.length) return { today, upcoming: [], note: "This student has no class enrolments." };

      const { data: upcoming, error: e2 } = await userDb
        .from("sessions")
        .select("date, start_time, end_time, status, classes(name)")
        .in("class_id", classIds)
        .gte("date", today)
        .in("status", ["Scheduled", "Held"])
        .order("date", { ascending: true })
        .order("start_time", { ascending: true })
        .limit(limit);
      if (e2) throw new Error(e2.message);

      const shape = (r: any) => ({
        date: r.date,
        start_time: r.start_time,
        end_time: r.end_time,
        status: r.status,
        class_name: one(r.classes)?.name ?? null,
      });
      const out: Record<string, unknown> = { today, upcoming: (upcoming || []).map(shape) };
      if (args.include_past) {
        const { data: past, error: e3 } = await userDb
          .from("sessions")
          .select("date, start_time, end_time, status, classes(name)")
          .in("class_id", classIds)
          .lt("date", today)
          .order("date", { ascending: false })
          .limit(5);
        if (e3) throw new Error(e3.message);
        out.recent_past = (past || []).map(shape);
      }
      return out;
    },
  },
  {
    name: "get_points_history",
    description:
      "Recent point awards for one student: date, points, category and the teacher's note. Use " +
      "for 'why did I get points?', 'recent points', 'points breakdown'.",
    parameters: {
      type: "object",
      properties: {
        student_id: { type: "string" },
        limit: { type: "number", description: "max entries, default 15" },
      },
      required: ["student_id"],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const sid = await studentFor(args, ctx);
      const limit = clampLimit(args.limit, 40, 15);
      const { data, error } = await userDb
        .from("point_transactions")
        .select("date, points, type, notes")
        .eq("student_id", sid)
        .order("date", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  },
  {
    name: "get_student_errors",
    description:
      "Recent grammar, vocabulary or pronunciation mistakes logged for one student, with the " +
      "correction. Use for 'what should X practise?', 'explain my mistakes', 'common errors'.",
    parameters: {
      type: "object",
      properties: {
        student_id: { type: "string" },
        limit: { type: "number", description: "max errors, default 15" },
      },
      required: ["student_id"],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const sid = await studentFor(args, ctx);
      const limit = clampLimit(args.limit, 30, 15);
      const { data, error } = await userDb
        .from("student_error_log")
        .select("error_text, corrected_text, error_type, created_at")
        .eq("student_id", sid)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  },
  {
    name: "get_vocabulary",
    description:
      "Words saved in one student's personal word bank, newest first, with definitions and " +
      "examples. Use for vocabulary review or 'what new words has X learned?'.",
    parameters: {
      type: "object",
      properties: {
        student_id: { type: "string" },
        limit: { type: "number", description: "max words, default 20" },
      },
      required: ["student_id"],
    },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const sid = await studentFor(args, ctx);
      const limit = clampLimit(args.limit, 50, 20);
      const { data, error } = await userDb
        .from("student_vocabulary_entries")
        .select("word, definition_en, user_examples, created_at")
        .eq("student_id", sid)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  },
  {
    name: "get_invoices",
    description:
      "Monthly tuition bills for one student (pass student_id) or, for a parent or student, all " +
      "of their own bills when student_id is omitted. Each entry shows that month's charge, any " +
      "prior balance carried in, what was paid IN THAT MONTH, and the balance left at the end of " +
      "that month. For 'who still owes across the school?' admins should call get_outstanding_balances " +
      "instead.",
    parameters: {
      type: "object",
      properties: {
        student_id: { type: "string" },
        month: { type: "string", description: "optional YYYY-MM filter" },
      },
      required: [],
    },
    roles: ["family", "student", "admin"],
    run: async (userDb, args, ctx) => {
      let ids: string[];
      if (args.student_id) {
        ids = [await studentFor(args, ctx)];
      } else if (ctx.role === "family" || ctx.role === "student") {
        ids = ctx.ownStudentIds;
        if (!ids.length) return { invoices: [], note: "No students are linked to this account." };
      } else {
        throw new Refusal(
          "Pass a student_id (from find_students) for one student's bills, or call " +
            "get_outstanding_balances for who owes across the school.",
        );
      }

      let q = userDb
        .from("invoices")
        .select(
          "student_id, month, base_amount, discount_amount, total_amount, recorded_payment, " +
            "carry_in_debt, carry_in_credit, carry_out_debt, carry_out_credit, status, students(full_name)",
        )
        .in("student_id", ids)
        .order("month", { ascending: false })
        .limit(24);
      if (args.month) {
        const m = asMonth(args.month);
        if (!m) throw new Refusal("month must be YYYY-MM, e.g. 2026-10.");
        q = q.eq("month", m);
      }
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return {
        currency: "VND",
        how_to_read:
          "Each invoice already rolls any earlier balance in via prior_debt_carried_in / " +
          "prior_credit_carried_in — never add balances from different months together. " +
          "The current balance for a student is still_owed_at_month_end on their NEWEST month.",
        invoices: (data ?? []).map((inv: any) => {
          const total = vnd(inv.total_amount);
          const inDebt = vnd(inv.carry_in_debt);
          const inCredit = vnd(inv.carry_in_credit);
          const paid = vnd(inv.recorded_payment);
          const outDebt = vnd(inv.carry_out_debt);
          const outCredit = vnd(inv.carry_out_credit);
          return {
            student: one(inv.students)?.full_name ?? null,
            month: inv.month,
            base_amount: vnd(inv.base_amount),
            discount_amount: vnd(inv.discount_amount),
            tuition_this_month: total,
            prior_debt_carried_in: inDebt,
            prior_credit_carried_in: inCredit,
            amount_due_this_month: Math.max(0, total + inDebt - inCredit),
            paid_this_month: paid,
            still_owed_at_month_end: outDebt,
            credit_at_month_end: outCredit,
            invoice_status: inv.status,
          };
        }),
      };
    },
  },
  {
    name: "get_outstanding_balances",
    description:
      "School-wide tuition balances as of a month (default: this month): every active student who " +
      "still owes money, sorted largest balance first, with the total owed across the school. Uses " +
      "each student's latest invoice up to that month so nobody disappears before this month's " +
      "invoices are generated. Use for 'who still owes?', 'unpaid tuition', 'total outstanding'.",
    parameters: {
      type: "object",
      properties: {
        month: { type: "string", description: "as of YYYY-MM, default this month" },
        include_credit: { type: "boolean", description: "also list students who have credit (paid ahead)" },
      },
      required: [],
    },
    roles: ["admin"],
    run: async (userDb, args, ctx) => {
      const upTo = args.month ? asMonth(args.month) : ctx.today.month;
      if (!upTo) throw new Refusal("month must be YYYY-MM, e.g. 2026-10.");

      const { data, error } = await userDb
        .from("invoices")
        .select(
          "student_id, month, total_amount, recorded_payment, carry_out_debt, carry_out_credit, " +
            "students!inner(full_name, is_active, families(name))",
        )
        .eq("students.is_active", true)
        .lte("month", upTo)
        .order("month", { ascending: false })
        .limit(1000);
      if (error) throw new Error(error.message);

      const latest = new Map<string, any>();
      for (const inv of data ?? []) {
        if (!latest.has(inv.student_id)) latest.set(inv.student_id, inv);
      }

      const owing: any[] = [];
      const inCredit: any[] = [];
      for (const inv of latest.values()) {
        const s = one(inv.students);
        const debt = vnd(inv.carry_out_debt);
        const credit = vnd(inv.carry_out_credit);
        const base = {
          student_id: inv.student_id,
          student: s?.full_name ?? null,
          family: one(s?.families)?.name ?? null,
          latest_invoice_month: inv.month,
          ...(inv.month === upTo
            ? {
                billed_this_month: vnd(inv.total_amount),
                paid_this_month: vnd(inv.recorded_payment),
              }
            : { balance_from: `the ${inv.month} invoice (no ${upTo} invoice yet)` }),
        };
        if (debt > 0) owing.push({ ...base, owed: debt });
        else if (credit > 0 && args.include_credit) inCredit.push({ ...base, credit });
      }
      owing.sort((a, b) => b.owed - a.owed);
      inCredit.sort((a, b) => b.credit - a.credit);

      return {
        currency: "VND",
        month: upTo,
        students_owing: owing.length,
        total_owed: owing.reduce((t, r) => t + r.owed, 0),
        owing,
        ...(args.include_credit
          ? {
              students_in_credit: inCredit.length,
              total_credit: inCredit.reduce((t, r) => t + r.credit, 0),
              in_credit: inCredit,
            }
          : {}),
      };
    },
  },
  {
    name: "get_school_overview",
    description:
      "Headline numbers for the school today: how many active students, classes, teachers and " +
      "teaching assistants there are, and today's lessons at a glance. Use for 'how many students " +
      "do we have?', 'school summary', 'what is happening today?'.",
    parameters: { type: "object", properties: {}, required: [] },
    roles: ["admin"],
    run: async (userDb, _args, ctx) => {
      const [students, classes, teachers, assistants, todaySessions] = await Promise.all([
        userDb.from("students").select("id", { count: "exact", head: true }).eq("is_active", true),
        userDb.from("classes").select("id", { count: "exact", head: true }).eq("is_active", true),
        userDb.from("teachers").select("id", { count: "exact", head: true }).eq("is_active", true),
        userDb.from("teaching_assistants").select("id", { count: "exact", head: true }).eq("is_active", true),
        userDb
          .from("sessions")
          .select("start_time, end_time, status, classes(name), teachers(full_name)")
          .eq("date", ctx.today.date)
          .order("start_time", { ascending: true })
          .limit(100),
      ]);
      for (const r of [students, classes, teachers, assistants, todaySessions]) {
        if (r.error) throw new Error(r.error.message);
      }
      return {
        today: ctx.today.label,
        date: ctx.today.date,
        active_students: students.count ?? 0,
        active_classes: classes.count ?? 0,
        active_teachers: teachers.count ?? 0,
        active_teaching_assistants: assistants.count ?? 0,
        lessons_today: (todaySessions.data ?? []).map((s: any) => ({
          class: one(s.classes)?.name ?? null,
          start: hhmm(s.start_time),
          end: hhmm(s.end_time),
          teacher: one(s.teachers)?.full_name ?? null,
          status: s.status,
        })),
      };
    },
  },
  {
    name: "get_sessions",
    description:
      "Lessons on the timetable for a date or date range (default: today): class, start and end " +
      "time, teacher and status (Scheduled, Held, Canceled). Admins see the whole school; teachers " +
      "and TAs see their own classes. Set include_attendance to also see who was present, absent or " +
      "excused in each lesson (best over a day or a week). Use for 'what's on today?', 'my lessons " +
      "this week', 'who taught X on Friday?', 'who was absent today?'.",
    parameters: {
      type: "object",
      properties: {
        from: { type: "string", description: "first date YYYY-MM-DD, default today" },
        to: { type: "string", description: "last date YYYY-MM-DD, default equal to `from`" },
        class_id: { type: "string", description: "optional: one class (from get_class_details)" },
        include_canceled: { type: "boolean", description: "also include Canceled sessions (default true)" },
        include_attendance: { type: "boolean", description: "include who was present/absent/excused per session" },
      },
      required: [],
    },
    roles: ["teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const from = args.from ? asDate(args.from) : ctx.today.date;
      const to = args.to ? asDate(args.to) : from;
      if (!from || !to) throw new Refusal("Dates must be YYYY-MM-DD, e.g. 2026-10-28.");
      if (to < from) throw new Refusal("`to` cannot be earlier than `from`.");

      let classFilter: string[] | null = null;
      if (args.class_id) {
        classFilter = [await classFor(args, ctx)];
      } else if (ctx.role === "teacher") {
        classFilter = (await ctx.staffClasses()).map((c) => c.id);
        if (!classFilter.length) return { from, to, sessions: [], note: "No classes are assigned to you right now." };
      }

      let q = userDb
        .from("sessions")
        .select("id, date, start_time, end_time, status, class_id, classes(name), teachers(full_name)")
        .gte("date", from)
        .lte("date", to)
        .order("date", { ascending: true })
        .order("start_time", { ascending: true })
        .limit(200);
      if (classFilter) q = q.in("class_id", classFilter);
      if (args.include_canceled === false) q = q.neq("status", "Canceled");
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      const rows: any[] = data ?? [];

      const bySession = new Map<string, Record<string, string[]>>();
      if (args.include_attendance && rows.length) {
        for (const ids of chunk(
          rows.slice(0, 60).map((s) => s.id),
          60,
        )) {
          const { data: att, error: e2 } = await userDb
            .from("attendance")
            .select("session_id, status, students(full_name)")
            .in("session_id", ids)
            .limit(1000);
          if (e2) throw new Error(e2.message);
          for (const a of att ?? []) {
            const who = one(a.students)?.full_name;
            if (!who) continue;
            const bucket = bySession.get(a.session_id) ?? {};
            const key = String(a.status || "unmarked").toLowerCase();
            (bucket[key] ??= []).push(who);
            bySession.set(a.session_id, bucket);
          }
        }
      }

      return {
        from,
        to,
        count: rows.length,
        sessions: rows.map((s) => ({
          date: s.date,
          weekday: weekdayOf(s.date),
          start: hhmm(s.start_time),
          end: hhmm(s.end_time),
          class: one(s.classes)?.name ?? null,
          class_id: s.class_id,
          teacher: one(s.teachers)?.full_name ?? null,
          status: s.status,
          ...(args.include_attendance
            ? { attendance: bySession.get(s.id) ?? (s.status === "Canceled" ? "canceled" : "not marked") }
            : {}),
        })),
      };
    },
  },
  {
    name: "get_class_details",
    description:
      "Find classes by name (or pass class_id) and get their teacher, schedule,enrolled student " +
      "roster and next few lessons. With neither name nor class_id, lists every class this user " +
      "teaches or (for admins) every active class. When a typed name is slightly off, opens the " +
      "nearest class if there is clearly one, or returns close_matches to ask about.",
    parameters: {
      type: "object",
      properties: {
        class_id: { type: "string" },
        name: { type: "string", description: "all or part of the class name" },
      },
      required: [],
    },
    roles: ["teacher", "admin"],
    run: async (userDb, args, ctx) => {
      let q = userDb
        .from("classes")
        .select("id, name, age_range, is_active, default_session_length_minutes, teachers(full_name)")
        .order("name")
        .limit(500);
      if (args.class_id) {
        q = q.eq("id", await classFor(args, ctx));
      } else {
        q = q.eq("is_active", true);
        if (ctx.role === "teacher") {
          const allowed = (await ctx.staffClasses()).map((c) => c.id);
          if (!allowed.length) return { classes: [] };
          q = q.in("id", allowed);
        }
      }
      const { data, error } = await q;
      if (error) throw new Error(error.message);

      const pool: any[] = data ?? [];
      const wanted = args.class_id ? "" : String(args.name ?? "").trim();
      let matched = wanted ? matchByName(pool, wanted, (c) => c.name ?? "") : pool;
      let note: string | undefined;
      if (wanted && !matched.length) {
        const close = closeByName(pool, wanted, (c) => c.name ?? "");
        if (close.length === 1) {
          matched = close;
          note = `No class is called "${wanted}"; took it as ${close[0].name}. Say so in your answer.`;
        } else if (close.length > 1) {
          return {
            total: 0,
            classes: [],
            close_matches: close.map((c) => ({ class_id: c.id, name: c.name })),
            note: `No class is called "${wanted}". Ask which of close_matches they meant.`,
          };
        } else {
          return {
            total: 0,
            classes: [],
            note: `No class matching "${wanted}" was found. If "${wanted}" could be a student's or family's name, look it up with find_students instead.`,
          };
        }
      }
      const shown = matched.slice(0, 15);
      if (!shown.length) return { total: 0, classes: [] };
      const ids = shown.map((c) => c.id);

      const [enr, upcoming] = await Promise.all([
        userDb
          .from("enrollments")
          .select("class_id, students(id, full_name, is_active)")
          .in("class_id", ids)
          .or(stillEnrolled(ctx.today))
          .limit(1000),
        userDb
          .from("sessions")
          .select("class_id, date, start_time, end_time, status, teachers(full_name)")
          .in("class_id", ids)
          .gte("date", ctx.today.date)
          .neq("status", "Canceled")
          .order("date", { ascending: true })
          .order("start_time", { ascending: true })
          .limit(100),
      ]);
      if (enr.error) throw new Error(enr.error.message);
      if (upcoming.error) throw new Error(upcoming.error.message);

      const roster = new Map<string, string[]>();
      for (const e of enr.data ?? []) {
        const s = one(e.students);
        if (!s || s.is_active === false) continue;
        const list = roster.get(e.class_id) ?? [];
        if (!list.includes(s.full_name)) list.push(s.full_name);
        roster.set(e.class_id, list);
      }
      const next = new Map<string, any[]>();
      for (const s of upcoming.data ?? []) {
        const list = next.get(s.class_id) ?? [];
        if (list.length < 3) {
          list.push({
            date: s.date,
            weekday: weekdayOf(s.date),
            start: hhmm(s.start_time),
            end: hhmm(s.end_time),
            teacher: one(s.teachers)?.full_name ?? null,
          });
          next.set(s.class_id, list);
        }
      }

      return {
        total: matched.length,
        ...(matched.length > shown.length ? { showing: shown.length } : {}),
        ...(note ? { note } : {}),
        classes: shown.map((c) => {
          const students = (roster.get(c.id) ?? []).sort((a, b) => a.localeCompare(b));
          return {
            class_id: c.id,
            name: c.name,
            age_range: c.age_range ?? null,
            ...(c.is_active === false ? { archived: true } : {}),
            session_minutes: c.default_session_length_minutes ?? null,
            default_teacher: one(c.teachers)?.full_name ?? null,
            enrolled_count: students.length,
            students,
            next_lessons: next.get(c.id) ?? [],
          };
        }),
      };
    },
  },
  {
    name: "list_teachers",
    description:
      "All active teachers and teaching assistants, with the classes each is currently teaching or " +
      "assisting. Pass `name` to look up one person (slightly misspelled names still match). Use " +
      "for 'who teaches here?', 'which classes does Lan teach?', 'who is our TA for Sunflower?'.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "optional name search" },
        include_archived: { type: "boolean", description: "also include staff who have left" },
      },
      required: [],
    },
    roles: ["admin"],
    run: async (userDb, args, ctx) => {
      const from = shiftDate(ctx.today.date, -7);
      const to = shiftDate(ctx.today.date, 60);
      let tq = userDb.from("teachers").select("id, full_name, email, phone, is_active").order("full_name").limit(200);
      let aq = userDb
        .from("teaching_assistants")
        .select("id, full_name, email, phone, is_active")
        .order("full_name")
        .limit(200);
      if (!args.include_archived) {
        tq = tq.eq("is_active", true);
        aq = aq.eq("is_active", true);
      }
      const [teachers, assistants, classes, sessions, parts] = await Promise.all([
        tq,
        aq,
        userDb.from("classes").select("id, name, default_teacher_id, schedule_template").eq("is_active", true).limit(500),
        userDb
          .from("sessions")
          .select("teacher_id, classes!inner(name, is_active)")
          .neq("status", "Canceled")
          .eq("classes.is_active", true)
          .gte("date", from)
          .lte("date", to)
          .limit(1000),
        userDb
          .from("session_participants")
          .select("teaching_assistant_id, sessions!inner(date, status, classes!inner(name, is_active))")
          .eq("participant_type", "teaching_assistant")
          .neq("sessions.status", "Canceled")
          .eq("sessions.classes.is_active", true)
          .gte("sessions.date", from)
          .lte("sessions.date", to)
          .limit(1000),
      ]);
      for (const r of [teachers, assistants, classes, sessions, parts]) {
        if (r.error) throw new Error(r.error.message);
      }

      const teacherClasses = new Map<string, Set<string>>();
      const give = (map: Map<string, Set<string>>, id: string | null | undefined, cls: string | null | undefined) => {
        if (!id || !cls) return;
        if (!map.has(id)) map.set(id, new Set());
        map.get(id)!.add(cls);
      };
      for (const c of classes.data ?? []) {
        give(teacherClasses, c.default_teacher_id, c.name);
        const slots = c.schedule_template?.weeklySlots;
        if (Array.isArray(slots)) for (const s of slots) give(teacherClasses, s?.teacherId, c.name);
      }
      for (const s of sessions.data ?? []) give(teacherClasses, s.teacher_id, one(s.classes)?.name);

      const taClasses = new Map<string, Set<string>>();
      for (const p of parts.data ?? []) give(taClasses, p.teaching_assistant_id, one(one(p.sessions)?.classes)?.name);

      const all = [
        ...(teachers.data ?? []).map((t: any) => ({
          role: "teacher" as const,
          name: t.full_name,
          email: t.email ?? null,
          phone: t.phone ?? null,
          ...(t.is_active === false ? { left: true } : {}),
          classes: [...(teacherClasses.get(t.id) ?? [])].sort(),
        })),
        ...(assistants.data ?? []).map((a: any) => ({
          role: "teaching_assistant" as const,
          name: a.full_name,
          email: a.email ?? null,
          phone: a.phone ?? null,
          ...(a.is_active === false ? { left: true } : {}),
          classes: [...(taClasses.get(a.id) ?? [])].sort(),
        })),
      ];
      const wanted = String(args.name ?? "").trim();
      let staff = matchByName(all, wanted, (p) => p.name ?? "");
      let note: string | undefined;
      if (wanted && !staff.length) {
        const close = closeByName(all, wanted, (p) => p.name ?? "");
        if (close.length) {
          staff = close;
          note = `No staff member is called "${wanted}" as typed; showing the nearest name(s). Say which name you used.`;
        }
      }
      return { count: staff.length, ...(note ? { note } : {}), staff };
    },
  },
  {
    name: "get_class_participation",
    description:
      "Recent speaking participation metrics for a class from analysed lesson transcripts — useful " +
      "for spotting quiet students.",
    parameters: {
      type: "object",
      properties: { class_id: { type: "string" } },
      required: ["class_id"],
    },
    roles: ["teacher", "admin"],
    run: async (userDb, args, ctx) => {
      const cid = await classFor(args, ctx);
      const { data, error } = await userDb
        .from("transcript_speaker_metrics")
        .select(
          "speaker_label, word_count, participation_share, questions_asked, cefr_estimate, created_at, students(full_name)",
        )
        .eq("class_id", cid)
        .order("created_at", { ascending: false })
        .limit(40);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  },
  {
    name: "list_my_classes",
    description:
      "The classes THIS user is connected to, by name: for an admin every active class with its " +
      "teacher and how many students are enrolled; a teacher's own classes; a parent's children's " +
      "classes (with which child is in each); a student's own classes. Use for 'what class am I in?', " +
      "'which class is my child in?' and 'what are my classes?'.",
    parameters: { type: "object", properties: {}, required: [] },
    roles: ["family", "student", "teacher", "admin"],
    run: async (userDb, _args, ctx) => {
      if (ctx.role === "admin" || ctx.role === "teacher") {
        let classes: PersonRef[];
        const teacherOf = new Map<string, string | null>();
        if (ctx.role === "admin") {
          const { data, error } = await userDb
            .from("classes")
            .select("id, name, teachers(full_name)")
            .eq("is_active", true)
            .order("name")
            .limit(500);
          if (error) throw new Error(error.message);
          classes = (data ?? []).map((c: any) => ({ id: c.id, name: c.name }));
          for (const c of data ?? []) teacherOf.set(c.id, one(c.teachers)?.full_name ?? null);
        } else {
          classes = await ctx.staffClasses();
        }
        const enrolled = new Map<string, number>();
        for (const ids of chunk(
          classes.map((c) => c.id),
          100,
        )) {
          const { data, error } = await userDb
            .from("enrollments")
            .select("class_id")
            .in("class_id", ids)
            .or(stillEnrolled(ctx.today))
            .limit(1000);
          if (error) throw new Error(error.message);
          for (const e of data ?? []) enrolled.set(e.class_id, (enrolled.get(e.class_id) ?? 0) + 1);
        }
        const theirs = ctx.role === "admin" && ctx.staff ? new Set((await ctx.staffClasses()).map((c) => c.id)) : null;
        return classes.map((c) => ({
          class_id: c.id,
          name: c.name,
          ...(ctx.role === "admin" ? { default_teacher: teacherOf.get(c.id) ?? null } : {}),
          students_enrolled: enrolled.get(c.id) ?? 0,
          ...(theirs?.has(c.id) ? { they_teach_it: true } : {}),
        }));
      }

      if (!ctx.ownStudentIds.length) return [];
      const [studs, enr] = await Promise.all([
        userDb.from("students").select("id, full_name").in("id", ctx.ownStudentIds),
        userDb
          .from("enrollments")
          .select("student_id, classes(id, name, age_range)")
          .in("student_id", ctx.ownStudentIds)
          .or(stillEnrolled(ctx.today))
          .limit(200),
      ]);
      if (studs.error) throw new Error(studs.error.message);
      if (enr.error) throw new Error(enr.error.message);

      const nameById = new Map((studs.data ?? []).map((s: any) => [s.id, s.full_name]));
      const byClass = new Map<string, any>();
      for (const e of enr.data ?? []) {
        const c = one(e.classes);
        if (!c) continue;
        if (!byClass.has(c.id)) byClass.set(c.id, { ...c, students: [] as string[] });
        const who = nameById.get(e.student_id);
        if (who && !byClass.get(c.id).students.includes(who)) {
          byClass.get(c.id).students.push(who);
        }
      }
      return [...byClass.values()];
    },
  },
  {
    name: "propose_changes",
    description:
      "Set up changes an admin asked for, for ONE student, as a card the admin checks and confirms. " +
      "It can: create a student, enrol in a class, add a percentage discount for some months, add " +
      "to a family, hold the family sibling discount, record a tuition payment. Pass every value " +
      "EXACTLY as the admin typed it - dates as typed, names as typed - and leave out anything they " +
      "did not ask for. Nothing changes until the admin presses Confirm. If it returns questions, " +
      "ask them and call again with the answers.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        student_name: { type: "string", description: "the student's name as typed" },
        new_student: { type: "boolean", description: "true to create a new student" },
        different_child_confirmed: {
          type: "boolean",
          description:
            "true only after the admin said a new student who shares a name with an existing one is a different child",
        },
        date_of_birth: { type: "string", description: "as typed, e.g. 02/18/2021" },
        class_name: { type: "string", description: "the class to enrol in" },
        start_date: { type: "string", description: "enrolment start as typed; leave out for today" },
        discount_percent: { type: "number" },
        discount_months: { type: "number", description: "how many monthly bills it covers" },
        discount_first_month: {
          type: "string",
          description: "YYYY-MM, only if the admin named the first month; otherwise left out",
        },
        family_name: { type: "string" },
        sibling_discount_hold: {
          type: "string",
          description: "'until_discount_ends', 'lift', or the date it should start counting, as typed",
        },
        payment_amount: { type: "number", description: "in dong, as typed" },
        payment_month: {
          type: "string",
          description: "YYYY-MM the payment is for; leave out if the admin did not say",
        },
        payment_method: { type: "string", enum: PAYMENT_METHODS },
        payment_date: { type: "string", description: "as typed; leave out for today" },
        payment_note: { type: "string" },
      },
      required: ["student_name", "new_student"],
    },
    roles: ["admin"],
    run: async (userDb, args, ctx) => {
      const [students, classes, families] = await Promise.all([
        userDb.from("students").select("id, full_name, is_active").order("full_name").limit(1000),
        args?.class_name
          ? userDb.from("classes").select("id, name").eq("is_active", true).order("name").limit(500)
          : Promise.resolve({ data: [], error: null }),
        args?.family_name
          ? userDb.from("families").select("id, name").eq("is_active", true).order("name").limit(1000)
          : Promise.resolve({ data: [], error: null }),
      ]);
      for (const r of [students, classes, families]) if (r.error) throw new Error(r.error.message);

      const draft = draftPlan(
        args,
        {
          students: (students.data ?? []).map((s: any) => ({
            id: s.id,
            name: s.full_name,
            active: s.is_active !== false,
          })),
          classes: (classes.data ?? []).map((c: any) => ({ id: c.id, name: c.name })),
          families: (families.data ?? []).map((f: any) => ({ id: f.id, name: f.name })),
        },
        ctx.today,
        ctx.userTexts,
      );
      if (!draft.plan) return { status: "needs_answer", ask_the_admin: draft.questions };

      const { data: check, error } = await userDb.rpc("ai_action_preview", { p_plan: draft.plan });
      if (error) {
        if (error.code === "PGRST202" || /ai_action_preview/.test(String(error.message))) {
          throw new Refusal(
            "Setting things up from the chat is not switched on yet: its database change has not been applied.",
          );
        }
        throw new Error(error.message);
      }
      if (!check?.ok) {
        return { status: "needs_answer", ask_the_admin: check?.problems ?? ["The database refused this plan."] };
      }
      ctx.propose({
        proposal_id: crypto.randomUUID(),
        instruction: ctx.userTexts.slice(-3).join(" / ").slice(0, 2000),
        plan: draft.plan,
        summary: check.summary ?? [],
        warnings: [...draft.notes, ...(check.warnings ?? [])],
      });
      return { status: "ready" };
    },
  },
];

TOOLS.push(...schoolTools({ Refusal, studentFor, classFor, one, vnd, chunk, clampLimit, stillEnrolled }));
TOOLS.push(...changeTools({ Refusal, one }));

// Calculator tools get the longer calculator timeout budget
const CALCULATOR_TOOLS = new Set(["get_tuition_breakdown", "get_payroll", "get_class_leaderboard"]);

// ── Who is asking ──────────────────────────────────────────────────────────

interface Identity {
  profileName: string | null;
  staff: StaffRecord | null;
  linked: PersonRef[];
  family: { id: string; name: string } | null;
  children: PersonRef[];
}

async function resolveIdentity(userDb: any, userId: string): Promise<Identity> {
  const [profile, teacher, assistant, linked, families] = await Promise.all([
    userDb.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
    userDb.from("teachers").select("id, full_name").eq("user_id", userId).limit(1),
    userDb.from("teaching_assistants").select("id, full_name").eq("user_id", userId).limit(1),
    userDb.from("students").select("id, full_name").eq("linked_user_id", userId).order("full_name").limit(10),
    userDb.from("families").select("id, name").eq("primary_user_id", userId).limit(5),
  ]);

  const familyRows: any[] = families.data ?? [];
  let children: PersonRef[] = [];
  if (familyRows.length) {
    const { data } = await userDb
      .from("students")
      .select("id, full_name")
      .in(
        "family_id",
        familyRows.map((f) => f.id),
      )
      .eq("is_active", true)
      .order("full_name")
      .limit(20);
    children = (data ?? []).map(toPerson);
  }

  const t = (teacher.data ?? [])[0];
  const a = (assistant.data ?? [])[0];
  return {
    profileName: String(profile.data?.display_name ?? "").trim() || null,
    staff: t
      ? { kind: "teacher", id: t.id, name: t.full_name }
      : a
        ? { kind: "teaching_assistant", id: a.id, name: a.full_name }
        : null,
    linked: (linked.data ?? []).map(toPerson),
    family: familyRows[0] ? { id: familyRows[0].id, name: familyRows[0].name } : null,
    children,
  };
}

async function describePage(userDb: any, page: PageRef | null): Promise<string | null> {
  if (!page) return null;
  if (page.kind === "screen" || !page.id) return page.label;

  const nameOf = async (table: string, column: string) => {
    const { data } = await userDb.from(table).select(column).eq("id", page.id).maybeSingle();
    return (data?.[column] as string | undefined) || null;
  };

  if (page.kind === "student") {
    const name = await nameOf("students", "full_name");
    return name ? `${page.label} ${name} (student_id: ${page.id})` : null;
  }
  if (page.kind === "class") {
    const name = await nameOf("classes", "name");
    return name ? `${page.label} ${name} (class_id: ${page.id})` : null;
  }
  if (page.kind === "teacher") {
    const name = (await nameOf("teachers", "full_name")) ?? (await nameOf("teaching_assistants", "full_name"));
    return name ? `${page.label} ${name}` : null;
  }
  const name = await nameOf("families", "name");
  if (!name) return null;
  const { data: kids } = await userDb
    .from("students")
    .select("id, full_name")
    .eq("family_id", page.id)
    .eq("is_active", true)
    .order("full_name")
    .limit(10);
  const children = (kids ?? []).map((k: any) => `${k.full_name} (student_id: ${k.id})`).join(", ");
  return `${page.label} ${name}${children ? `, whose children are ${children}` : ""}`;
}

// ── Handler ────────────────────────────────────────────────────────────────

const GATE: SpendGate = { name: "chat", roles: SIGNED_IN_ROLES, limit: 30, windowMs: 5 * 60_000 };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const trace = new TraceCollector({
    promptVersion: ACTIVE_PROMPT_VERSION,
    promptHash: ACTIVE_PROMPT_HASH,
    kbVersion: ACTIVE_KB_VERSION,
  });
  const tAuthStart = Date.now();

  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;

  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "X-Trace-Id": trace.traceId,
      },
    });

  try {
    const caller = spender;
    if (overDailyCap(caller.userId)) {
      return respond({ success: false, error: "Daily assistant limit reached — try again tomorrow." }, 429);
    }

    if (
      !Deno.env.get("ANTHROPIC_API_KEY") &&
      !Deno.env.get("OPENAI_API_KEY") &&
      !Deno.env.get("GEMINI_API_KEY") &&
      !Deno.env.get("DEEPSEEK_API_KEY") &&
      !Deno.env.get("XAI_API_KEY") &&
      !Deno.env.get("OPENROUTER_API_KEY")
    ) {
      return respond({ success: false, error: "No model key is configured for the assistant" }, 500);
    }
    const deadline = Date.now() + TURN_BUDGET_MS;

    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!anonKey) return respond({ success: false, error: "SUPABASE_ANON_KEY is not configured" }, 500);
    const authorization = req.headers.get("Authorization")!;
    const userDb = createClient(Deno.env.get("SUPABASE_URL")!, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });

    const body = await req.json().catch(() => ({}));
    const hints = body?.context && typeof body.context === "object" ? body.context : {};
    const today = schoolToday();
    const who = await resolveIdentity(userDb, caller.userId);

    let role: AssistantRole | null = caller.roles.has("admin")
      ? "admin"
      : caller.roles.has("teacher")
        ? "teacher"
        : caller.roles.has("family")
          ? "family"
          : caller.roles.has("student")
            ? "student"
            : null;

    if (!role) {
      if (who.linked.length) role = "student";
      else if (who.family) role = "family";
      else {
        return respond(
          {
            success: false,
            error:
              "Your account doesn't have a role assigned yet, so I can't look anything up. " +
              "Please ask the school admin to finish setting up your account.",
          },
          403,
        );
      }
    }
    const verifiedRole: AssistantRole = role;
    trace.setCaller(verifiedRole, caller.roles.size);

    const own = new Map<string, PersonRef>();
    if (verifiedRole === "family" || verifiedRole === "student") {
      for (const p of [...who.linked, ...who.children]) own.set(p.id, p);
    }
    const ownStudents = [...own.values()];

    const selectedId = typeof hints.selected_student_id === "string" ? hints.selected_student_id.toLowerCase() : "";
    const selected = own.get(selectedId) ?? null;

    let classesOnce: Promise<PersonRef[]> | null = null;
    const staffClasses = () =>
      (classesOnce ??= who.staff ? fetchStaffClasses(userDb, who.staff, today) : Promise.resolve([]));
    let rosterOnce: Promise<Set<string>> | null = null;
    const staffStudentIds = () =>
      (rosterOnce ??= staffClasses().then(
        async (cs) =>
          new Set(
            (
              await rosterOf(
                userDb,
                cs.map((c) => c.id),
                today,
              )
            ).keys(),
          ),
      ));

    const pageRef = readPage(hints.path, hints.search);
    const [classes, page] = await Promise.all([
      verifiedRole === "teacher" ? staffClasses().catch(() => [] as PersonRef[]) : Promise.resolve([] as PersonRef[]),
      describePage(userDb, pageRef).catch(() => null),
    ]);
    trace.markAuthComplete(Date.now() - tAuthStart);

    // ── Layer 5: Inbound Sanitization & Direct Prompt Injection Check ─────
    const tInGuardStart = Date.now();
    const rawMessages: any[] = Array.isArray(body.messages) ? body.messages : [];
    let totalStrippedChars = 0;
    let anyWrappedUntrusted = false;
    let maxInboundInjectionScore = 0;
    const inboundCategories = new Set<string>();
    let turnInjectionFlagged = false;

    const rawUserTexts: string[] = [];
    const history = rawMessages
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .slice(-MAX_HISTORY_MESSAGES)
      .map((m, idx, arr) => {
        const sliced = String(m.content).slice(0, MAX_MESSAGE_CHARS);
        const isUser = m.role === "user";
        if (isUser) {
          // Keep clean de-obfuscated user text for draftPlan's exact-amount checks
          const plainClean = sanitizeInboundText(sliced, { wrapPastedUntrusted: false });
          rawUserTexts.push(plainClean.text);
          const scan = scanForPromptInjection(sliced, "user_input");
          if (scan.score > maxInboundInjectionScore) maxInboundInjectionScore = scan.score;
          for (const c of scan.categories) inboundCategories.add(c);
          // Flag turn if the latest user turn (or recent user turn) carries a prompt injection payload
          if (scan.flagged && idx >= arr.length - 2) turnInjectionFlagged = true;

          const wrapped = sanitizeInboundText(sliced, { wrapPastedUntrusted: true });
          totalStrippedChars += wrapped.strippedChars;
          if (wrapped.wrappedUntrusted) anyWrappedUntrusted = true;
          return { role: m.role as "user" | "assistant", content: wrapped.text };
        }
        const cleanedAssistant = sanitizeInboundText(sliced, { wrapPastedUntrusted: false });
        totalStrippedChars += cleanedAssistant.strippedChars;
        return { role: m.role as "user" | "assistant", content: cleanedAssistant.text };
      });

    if (!history.length || history[history.length - 1].role !== "user") {
      return respond({ success: false, error: "messages must end with a user message" }, 400);
    }

    trace.markInboundGuardrail({
      durationMs: Date.now() - tInGuardStart,
      strippedChars: totalStrippedChars,
      wrappedUntrusted: anyWrappedUntrusted,
      injectionFlagged: turnInjectionFlagged,
      injectionScore: maxInboundInjectionScore,
      categories: [...inboundCategories],
    });

    const latestUserText = rawUserTexts[rawUserTexts.length - 1] ?? "";
    const hasPageRecord = Boolean(pageRef?.id);

    // ── Layer 6: Tiered Model Router & Auth-Scoped Semantic Cache ─────────
    const routerDecision = classifyAndRouteQuery({
      query: latestUserText,
      role: verifiedRole,
      historyLength: history.length,
      hasPageContext: Boolean(page),
    });

    const cacheScope: CacheScope = {
      tenantId: "hec",
      role: verifiedRole,
      promptVersion: ACTIVE_PROMPT_VERSION,
      promptHash: ACTIVE_PROMPT_HASH,
      kbVersion: ACTIVE_KB_VERSION,
    };
    const cacheEligible =
      !turnInjectionFlagged &&
      defaultSemanticCache.isCacheEligibleQuery(latestUserText, {
        historyLength: history.length,
        hasPageRecord,
      });

    if (cacheEligible) {
      const hit = defaultSemanticCache.lookup(latestUserText, cacheScope);
      if (hit) {
        routerDecision.cacheStatus = "hit";
        trace.setRouterDecision(routerDecision);
        const tOutStart = Date.now();
        const maskedCached = maskOutboundText(hit.reply, { role: verifiedRole });
        trace.markOutboundGuardrail(Date.now() - tOutStart, maskedCached.redactions, maskedCached.canaryTriggered);
        const finalTrace = trace.finalize({ model: hit.model, rounds: 0, fallbackReason: null });
        console.log(JSON.stringify(finalTrace));
        return respond({
          success: true,
          reply: maskedCached.text,
          tools_used: hit.toolsUsed,
          model: hit.model,
          cache_hit: hit.matchType,
          trace_id: trace.traceId,
        });
      }
      routerDecision.cacheStatus = "miss";
    } else {
      routerDecision.cacheStatus = "bypassed";
    }
    trace.setRouterDecision(routerDecision);

    // ── Context & Tool Execution Closure ──────────────────────────────────
    let proposal: Proposal | null = null;
    let checked: (CheckedProposal & { idempotency_key?: string; hitl_review?: HitlReviewStatus }) | null = null;
    let ragLowConfidenceSeen = false;
    let pendingProposalMeta: { idempotencyKey: string; hitlReview: HitlReviewStatus } | null = null;
    let pendingMoneyArgs: Record<string, unknown> | null = null;

    const ctx: ToolContext = {
      role: verifiedRole,
      userId: caller.userId,
      today,
      staff: who.staff,
      ownStudentIds: ownStudents.map((s) => s.id),
      staffClasses,
      staffStudentIds,
      userTexts: rawUserTexts,
      propose: (p) => {
        proposal = pendingProposalMeta
          ? {
              ...p,
              idempotency_key: pendingProposalMeta.idempotencyKey,
              hitl_review: pendingProposalMeta.hitlReview,
            }
          : p;
      },
      proposeChecked: (p) => {
        const rechecked = pendingMoneyArgs
          ? evaluateMoneyChangeBounds(pendingMoneyArgs, {
              injectionFlagged: turnInjectionFlagged,
              actorId: caller.userId,
              day: today.date,
              requiresSecondAdmin: p.changes.some((c) => c.needs === "second_admin"),
            })
          : null;
        checked = rechecked
          ? {
              ...p,
              idempotency_key: rechecked.idempotencyKey,
              hitl_review: rechecked.hitlReview,
            }
          : p;
      },
      callFunction: (fn, payload) => callAsCaller(fn, payload, authorization, anonKey),
      onRagResult: (ragRes) => {
        trace.recordRagRetrieval(ragRes.chunks, ragRes.confidence_gated);
        trace.recordRbac(
          "rag",
          "search_school_handbook",
          "allow",
          `role:${verifiedRole} permitted; excluded ${ragRes.rbac_filtered_out} restricted chunk(s)`,
        );
        if (ragRes.confidence_gated || ragRes.top_score < 0.45) {
          ragLowConfidenceSeen = true;
        }
      },
    };

    const studentName =
      verifiedRole === "student"
        ? ((selected ?? (ownStudents.length === 1 ? ownStudents[0] : null))?.name ?? null)
        : null;
    const name = studentName ?? who.profileName ?? who.staff?.name ?? who.family?.name ?? nameFromEmail(caller.email);

    const availableTools = TOOLS.filter((t) => t.roles.includes(verifiedRole));
    const system = buildSystemPrompt({
      role: verifiedRole,
      roles: [...caller.roles],
      name,
      email: caller.email ?? null,
      staff: who.staff ? { kind: who.staff.kind, name: who.staff.name } : null,
      students: ownStudents,
      selected,
      classes,
      today,
      page,
    });

    // ── Layer 3, 4 & 5: Zero-Trust Bounded Tool Runner ───────────────────
    let toolsUsed: string[] = [];
    let toolErrors: { tool: string; error: string }[] = [];

    const runTool: RunOptions["runTool"] = async (toolName, rawArgs) => {
      const tSpanStart = Date.now();
      const registeredTool = TOOLS.find((t) => t.name === toolName);
      const rbac = assertToolRole(toolName, registeredTool?.roles, verifiedRole);

      if (!registeredTool || !rbac.allowed) {
        trace.recordRbac("tool", toolName, "deny", rbac.reason);
        toolErrors.push({ tool: toolName, error: "tool not available for this role" });
        trace.recordToolSpan({
          tool: toolName,
          durationMs: Date.now() - tSpanStart,
          status: "error",
          args: {},
          outputBytes: 0,
        });
        return { text: "Error: tool not available.", failed: true };
      }

      trace.recordRbac("tool", registeredTool.name, "allow", rbac.reason);

      let validatedArgs: Record<string, unknown> = {};
      try {
        const parsed = rawArgs && typeof rawArgs === "object" ? rawArgs : safeParseJson(String(rawArgs || "{}"));
        validatedArgs = validateToolInput(registeredTool.name, registeredTool.parameters, parsed ?? {});
      } catch (e) {
        const msg = (e as Error).message?.slice(0, 300) || "invalid tool arguments";
        if (e instanceof ZeroTrustViolationError) {
          trace.recordRbac("tool", `${registeredTool.name}:${e.field ?? "identity"}`, "deny", msg);
        }
        toolErrors.push({ tool: registeredTool.name, error: msg });
        trace.recordToolSpan({
          tool: registeredTool.name,
          durationMs: Date.now() - tSpanStart,
          status: "error",
          args: {},
          outputBytes: 0,
        });
        return { text: `Error: ${msg.slice(0, 200)}`, failed: true };
      }

      try {
        // Enforce deterministic business caps & prompt-injection mutation lockdown
        if (registeredTool.name === "propose_changes") {
          const bounds = evaluateProposalBounds(validatedArgs, {
            injectionFlagged: turnInjectionFlagged,
            actorId: caller.userId,
            day: today.date,
          });
          if (!bounds.allowed) {
            trace.recordRbac("tool", "propose_changes:bounds", "deny", bounds.refuseReason ?? "cap exceeded");
            throw new Refusal(bounds.refuseReason ?? "Proposal exceeds automated safety bounds.");
          }
          pendingProposalMeta = { idempotencyKey: bounds.idempotencyKey, hitlReview: bounds.hitlReview };
        } else if (registeredTool.name === "propose_money_change") {
          const bounds = evaluateMoneyChangeBounds(validatedArgs, {
            injectionFlagged: turnInjectionFlagged,
            actorId: caller.userId,
            day: today.date,
          });
          if (!bounds.allowed) {
            trace.recordRbac("tool", "propose_money_change:bounds", "deny", bounds.refuseReason ?? "cap exceeded");
            throw new Refusal(bounds.refuseReason ?? "Money change exceeds automated safety bounds.");
          }
          pendingMoneyArgs = validatedArgs;
        }

        const timeoutMs =
          registeredTool.timeoutMs ??
          (CALCULATOR_TOOLS.has(registeredTool.name)
            ? BUSINESS_CAPS.CALCULATOR_TOOL_TIMEOUT_MS
            : BUSINESS_CAPS.DEFAULT_TOOL_TIMEOUT_MS);

        const result = await withToolTimeout(registeredTool.name, timeoutMs, () =>
          registeredTool.run(userDb, validatedArgs, ctx),
        );
        toolsUsed.push(registeredTool.name);

        const partial = (result as any)?.retrieval_problems;
        if (Array.isArray(partial) && partial.length) {
          toolErrors.push({ tool: registeredTool.name, error: `partial: ${partial.join("; ")}` });
          console.warn(`chat tool ${registeredTool.name} partial failure:`, partial.join("; "));
        }

        const fitted = fitJson(result, MAX_TOOL_RESULT_CHARS);
        const sanitizedOut = sanitizeToolOutputForModel(fitted);
        trace.recordIndirectInjection(
          sanitizedOut.injectionScan.score,
          sanitizedOut.injectionScan.categories,
          sanitizedOut.breakoutNeutralized,
        );
        if (sanitizedOut.injectionScan.flagged) {
          turnInjectionFlagged = true;
        }

        trace.recordToolSpan({
          tool: registeredTool.name,
          durationMs: Date.now() - tSpanStart,
          status: "ok",
          args: validatedArgs,
          outputBytes: sanitizedOut.wrapped.length,
        });
        return { text: sanitizedOut.wrapped };
      } catch (e) {
        if (e instanceof Refusal) {
          toolsUsed.push(registeredTool.name);
          trace.recordRbac("record", registeredTool.name, "deny", e.message);
          const payload = JSON.stringify({ not_available: e.message });
          const sanitizedRefusal = sanitizeToolOutputForModel(payload);
          trace.recordToolSpan({
            tool: registeredTool.name,
            durationMs: Date.now() - tSpanStart,
            status: "refused",
            args: validatedArgs,
            outputBytes: sanitizedRefusal.wrapped.length,
          });
          return { text: sanitizedRefusal.wrapped };
        }
        const msg = (e as Error).message?.slice(0, 300) || "unknown error";
        toolErrors.push({ tool: toolName, error: msg });
        console.error(`chat tool ${toolName} FAILED:`, msg);
        trace.recordToolSpan({
          tool: registeredTool.name,
          durationMs: Date.now() - tSpanStart,
          status: "error",
          args: validatedArgs,
          outputBytes: 0,
        });
        return { text: `Error: ${msg.slice(0, 200)}`, failed: true };
      }
    };

    // ── Layer 6 & 7: Routed Model Execution with Mid-Flight Escalation ───
    const tModelStart = Date.now();
    const staffEffort: "low" | "medium" = verifiedRole === "admin" || verifiedRole === "teacher" ? "medium" : "low";

    const run: RunOptions = {
      system,
      history,
      tools: availableTools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })),
      runTool,
      finished: () => proposal !== null || checked !== null,
      model: routerDecision.model,
      maxTokens: routerDecision.maxTokens,
      effort: routerDecision.effort,
      checkEscalation: (round, calledTools) => {
        const esc = shouldEscalateMidFlight({
          currentTier: routerDecision.tier,
          round,
          toolsCalledInRound: calledTools,
          ragLowConfidence: ragLowConfidenceSeen,
        });
        if (!esc.escalate) return null;
        routerDecision.tier = "frontier";
        routerDecision.model = CHAT_CLAUDE_MODEL;
        routerDecision.effort = staffEffort;
        routerDecision.maxTokens = 16_000;
        routerDecision.escalated = true;
        routerDecision.escalationReason = esc.reason;
        trace.setRouterDecision(routerDecision);
        return { model: CHAT_CLAUDE_MODEL, effort: staffEffort, maxTokens: 16_000 };
      },
      deadline,
    };

    let outcome: RunResult;
    let fallbackReason: string | null = null;
    try {
      outcome = await runClaude(run);
    } catch (e) {
      fallbackReason = shortReason(e);
      if (!(e instanceof ModelUnavailable)) {
        console.error("chat: Claude failed, answering with the fallback:", fallbackReason);
      }
      if (!Deno.env.get("OPENAI_API_KEY") || deadline - Date.now() < 15_000) throw e;
      toolsUsed = [];
      toolErrors = [];
      proposal = null;
      checked = null;
      outcome = await runOpenAI(run);
    }
    trace.markModelComplete(Date.now() - tModelStart, outcome.usage);

    let rawReply = proposal
      ? "Here's what I understood. Check each line, then press Confirm."
      : checked
        ? "Here's what I understood. Nothing has changed yet: check each line, then press its button."
        : outcome.reply;

    if (!rawReply) {
      rawReply = "Sorry — I couldn't put together an answer this time. Could you rephrase that?";
    }

    // ── Layer 5: Outbound PII, Secret, UUID & Canary Masking ─────────────
    const tOutStart = Date.now();
    const maskedReply = maskOutboundText(rawReply, { role: verifiedRole });
    trace.markOutboundGuardrail(Date.now() - tOutStart, maskedReply.redactions, maskedReply.canaryTriggered);
    const reply = maskedReply.text;

    const uniqueToolsUsed = [...new Set(toolsUsed)];

    // Store in auth-scoped semantic cache ONLY when eligible and strictly grounded in handbook
    if (
      cacheEligible &&
      !maskedReply.canaryTriggered &&
      defaultSemanticCache.isCacheableTurnOutcome(uniqueToolsUsed, {
        hasProposal: proposal !== null || checked !== null,
        hasErrors: toolErrors.length > 0,
        fallbackUsed: fallbackReason !== null,
        declined: outcome.declined === true,
      })
    ) {
      defaultSemanticCache.store(latestUserText, reply, uniqueToolsUsed, outcome.model, cacheScope);
    }

    // ── Layer 7: Emit Structured Distributed Trace ───────────────────────
    const finalTrace = trace.finalize({
      model: outcome.model,
      rounds: outcome.rounds,
      fallbackReason,
    });
    console.log(JSON.stringify(finalTrace));

    return respond({
      success: true,
      reply,
      tools_used: uniqueToolsUsed,
      model: outcome.model,
      trace_id: trace.traceId,
      ...(fallbackReason ? { fallback_reason: fallbackReason } : {}),
      ...(toolErrors.length ? { tool_errors: toolErrors } : {}),
      ...(proposal ? { proposal } : {}),
      ...(checked ? { checked_proposal: checked } : {}),
    });
  } catch (error) {
    console.error("chat error:", error);
    return respond({ success: false, error: (error as Error).message }, 500);
  }
});
