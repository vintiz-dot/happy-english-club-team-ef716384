/**
 * lesson-report-draft Edge Function - the AI's first draft of a lesson report
 * (docs/LESSON_REPORTS.md, stage A).
 *
 * Input:  POST { session_id, redo? }, or POST { children_of, redo? }
 *         children_of (a lesson's id, sent WITHOUT session_id): keep the draft as it is and write only each child's
 *         part again, from the lesson's voices, taps and mics as they are now (the teacher names voices after the
 *         first draft is built). It is its own field, not a flag beside session_id, so that a copy of this function
 *         from before it refuses the request ("session_id is required") instead of rebuilding the whole draft.
 * Who:    a teacher of the class or an admin (lesson_report_claim decides,
 *         under a row lock: one run at a time, 6 a Hanoi day, an approved
 *         report only with redo). requireSpender first: a real session with
 *         a staff role, and a per-account limit.
 * Reads:  EVERYTHING AS THE CALLER, through their own JWT client - RLS is the
 *         boundary, and there is no service role here. So an admin builds
 *         without the lesson monitor transcript (only the lesson's own
 *         teacher can read it) and the draft's `sources` says so.
 *         The transcript, the lesson's photos (lesson-photos bucket), student
 *         work uploaded from the lesson's start to 30 minutes after its end
 *         (OCR text and a few images), attendance, points given in the lesson,
 *         homework set that day and recent results, target words, and the
 *         enrolled children (id + name, so the reply can name a student_id).
 * Writes: the draft, through lesson_report_finish with the claimed run number
 *         (or the run's failure). Staff only; nothing reaches a family until a
 *         teacher approves it on the review screen.
 *
 * Each child's part (owner, 11 Dec 2026: "it must contain real details from the class") is a second, smaller
 * read beside the draft's own (_lib/child-highlights.ts): the lines the database ties to each child, a model
 * that points at lines, and the app copying every quote. It can only add: when it is off (CHILD_HIGHLIGHTS=off),
 * fails or runs out of time, fixed rules copy the child's best line, and the draft is saved all the same.
 *
 * Runs in the background (EdgeRuntime.waitUntil) and answers
 * { status: "building", run }; the screen watches lesson_report_drafts.
 * Logs carry codes and counts only, never a child's name or the lesson's words.
 *
 * Keys: ANTHROPIC_API_KEY (CLAUDE_MODEL optional). HEC_FILES_URL optional. CHILD_HIGHLIGHTS optional
 * (careful, the default the owner chose 11 Dec 2026 | light = a cheaper model | off = fixed rules, no spending);
 * CLAUDE_CHILD_MODEL optional.
 */
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { askClaudeJson, ClaudeUnavailable } from "../_lib/claude-json.ts";
import { resolveTaskConfig } from "../_lib/llm-router.ts";
import { formatErrorMessage } from "../_lib/llm-model-guardian.ts";
import { requireSpender, STAFF_ROLES, type SpendGate } from "../_lib/ai-gate.ts";
import { DEFAULT_FILES_WORKER } from "../_lib/file-store.ts";
import { cleanNicknames, officialName } from "../_lib/student-name.ts";
import {
  applyChildParts, CHILD_ENGINE, CHILD_JSON_SCHEMA, CHILD_SYSTEM, checkChildren, childCallGroups, childCounts, childEvidence,
  childPrompt, whyNobodyNamedCode, type ChildEngineInput, type ChildPart, type ChildRecord, type OwnedLine,
} from "../_lib/child-highlights.ts";
import { cleanTaps } from "../_lib/child-part.ts";
import { gradeFraction, quizPlan, type QuizSignal } from "../_lib/quiz-level.ts";
import { PICTURE_WORDS } from "../_lib/picture-words.ts";
import {
  cleanDraft,
  DRAFT_JSON_SCHEMA,
  DRAFT_SYSTEM,
  joinedTranscriptText,
  joinLateStart,
  LATE_START_S,
  lateStartSeconds,
  lessonWindow,
  pickPastedTranscript,
  plannedLessons,
  earlierLessons,
  readPastedTranscript,
  readTranscript, cutTranscript, TRANSCRIPT_MAX_LINES,
  speakingEvidence,
  transcriptText,
  type DraftContext,
} from "../_lib/lesson-report-draft.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const GATE: SpendGate = { name: "lesson-report-draft", roles: STAFF_ROLES, limit: 12, windowMs: 60 * 60_000 };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PHOTOS = 12;
const MAX_WORK_IMAGES = 4;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_WORK_CHARS_EACH = 1200;
const MAX_WORK_CHARS_TOTAL = 24000;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function draftEffort(): "low" | "medium" | "high" {
  const v = (Deno.env.get("DRAFT_EFFORT") || "low").trim().toLowerCase();
  return v === "medium" || v === "high" ? v : "low";
}

function toBase64(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function imageBlock(blob: Blob | null, fallbackType: string | null) {
  if (!blob || blob.size === 0 || blob.size > MAX_IMAGE_BYTES) return null;
  const type = (blob.type || fallbackType || "").toLowerCase().replace("image/jpg", "image/jpeg");
  if (!IMAGE_TYPES.has(type)) return null;
  return { type: "image", source: { type: "base64", media_type: type, data: toBase64(new Uint8Array(await blob.arrayBuffer())) } };
}

/**
 * A student-work file, read as the caller: the hec-files Worker signs only
 * what the database lets this caller read (student-work lives in R2); a file
 * not copied there yet is still in Supabase Storage.
 */
async function readWorkFile(asCaller: SupabaseClient, token: string, path: string): Promise<Blob | null> {
  try {
    const base = Deno.env.get("HEC_FILES_URL") || DEFAULT_FILES_WORKER;
    const r = await fetch(`${base}/v1/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ op: "read", bucket: "student-work", paths: [path] }),
    });
    const j = await r.json().catch(() => ({}));
    const url = r.ok ? j?.urls?.[path] : null;
    if (url) {
      const f = await fetch(url);
      if (f.ok) return await f.blob();
    }
  } catch { /* fall through to Supabase */ }
  const { data } = await asCaller.storage.from("student-work").download(path);
  return data ?? null;
}

// ------------------------------------------------------------------ each child's own part (_lib/child-highlights.ts)

/** The function has about 150 s in all (measured: drafts took up to 146 s). The second read gives up here, counted from the request's start. */
const CHILD_DEADLINE_MS = 132_000;
const CHILD_LIGHT_MODEL = "claude-sonnet-5-5";
/** Children per model call (childCallGroups): a few at a time, side by side, so no call is still writing at the deadline. */
const CHILD_CALL_SIZE = 4;
type ChildMode = "careful" | "light" | "off";
function childMode(): ChildMode {
  const v = (Deno.env.get("CHILD_HIGHLIGHTS") || "careful").trim().toLowerCase();
  return v === "off" || v === "light" ? v : "careful";
}
interface ChildOut { parts: ChildPart[]; records: ChildRecord[]; meta: Record<string, unknown>; usage: { input_tokens: number; output_tokens: number; model: string; calls: number } | null }

/** The lines the database ties to a child (lesson_highlights_child_lines), read whole: PostgREST answers 1000 rows at a time. */
async function ownedLines(asCaller: SupabaseClient, sid: string): Promise<OwnedLine[]> {
  const out: OwnedLine[] = [];
  for (let page = 0; page < 8; page++) {
    const { data, error } = await asCaller.rpc("lesson_highlights_child_lines", { p_session: sid }).range(page * 1000, page * 1000 + 999);
    if (error) throw new Error("child lines");
    for (const r of data ?? []) out.push({ student_id: String(r.student_id), t_ms: Number(r.t_start_ms), text: String(r.text ?? ""), how: String(r.how ?? "") });
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/**
 * The children with what the staff tapped for them, the class's earlier taps and last lesson's focus. Never throws: a
 * read that fails (or a database that has no taps yet) leaves the part as it is without them.
 */
async function withTaps(a: { asCaller: SupabaseClient; sid: string; children: ChildRecord[]; classId: string; lesson: { date: string }; lastReportId: string | null }): Promise<ChildRecord[]> {
  try {
    // The class's last lessons before this one, whether or not anyone was tapped in them: a gap ends "in a row".
    const before = await a.asCaller.from("sessions").select("id, date").eq("class_id", a.classId).neq("status", "Canceled")
      .lt("date", a.lesson.date).order("date", { ascending: false }).limit(8);
    const earlier = ((before.error ? [] : before.data ?? []) as any[]).map((r) => ({ id: String(r.id), date: String(r.date) }))
      .filter((r) => r.date < a.lesson.date && r.id !== a.sid).sort((x, y) => y.date.localeCompare(x.date));
    const ids = [a.sid, ...earlier.map((e) => e.id)];
    const [taps, last] = await Promise.all([
      a.asCaller.from("lesson_child_taps").select("session_id, student_id, position, chip, target").in("session_id", ids).order("position"),
      a.lastReportId ? a.asCaller.from("lesson_report_students").select("student_id, part").eq("report_id", a.lastReportId)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const rows = (taps.error ? [] : taps.data ?? []) as any[];
    const of = (sid: string, kid: string) => cleanTaps(rows.filter((r) => r.session_id === sid && r.student_id === kid).sort((x, y) => x.position - y.position));
    const focus = new Map(((last as any).error ? [] : (last as any).data ?? []).map((r: any) => [String(r.student_id), r.part ?? {}]));
    return a.children.map((c) => {
      const f = focus.get(c.student_id) as any;
      return { ...c, last_focus: String(f?.focus_next ?? "").slice(0, 400), last_focus_vi: String(f?.focus_next_vi ?? "").slice(0, 400),
        taps: of(a.sid, c.student_id), history: earlier.map((e) => ({ date: e.date, taps: of(e.id, c.student_id) })) };
    });
  } catch { return a.children; }
}

/**
 * Each child's part from the lesson's own lines. Never throws: whatever cannot be read or written leaves the fixed
 * rules, and the reason goes into the draft's sources (codes and counts only).
 */
async function childParts(a: {
  asCaller: SupabaseClient; reader: SupabaseClient; sid: string; body: unknown; reportId: string | null;
  children: ChildRecord[]; targets: string[]; lesson: ChildEngineInput["lesson"]; lastReportId: string | null; classId: string;
  onGroups?: (groups: Record<string, string>) => void;
}, startedAt: number): Promise<ChildOut> {
  const at = new Date().toISOString();
  const input: ChildEngineInput = { body: a.body, owned: [], groups: {}, children: await withTaps(a), targets: a.targets, lesson: a.lesson, unanswered_voices: 0 };
  let lines = a.body && a.reportId ? "ok" : "none";
  if (lines === "ok") {
    try {
      const [owned, groups, seats] = await Promise.all([
        ownedLines(a.asCaller, a.sid),
        a.reader.from("lesson_monitor_voice_groups").select("group_key, answer").eq("report_id", a.reportId),
        a.asCaller.from("lesson_mic_seats").select("student_id, mic, at").eq("session_id", a.sid).order("at"),
      ]);
      input.owned = owned;
      // Unanswered or unreadable voice questions only make the engine more careful: nothing is tied to a child by them.
      for (const g of groups.error ? [] : groups.data ?? []) {
        if (g.answer) input.groups[String(g.group_key)] = String(g.answer); else input.unanswered_voices++;
      }
      const mic = new Map<string, number>();
      for (const s of (seats as any).error ? [] : (seats as any).data ?? []) mic.set(String(s.student_id), Number(s.mic));
      input.children = input.children.map((c) => ({ ...c, mic: mic.get(c.student_id) ?? null }));
    } catch {
      lines = "failed";
      input.body = null;
    }
  }
  a.onGroups?.(input.groups);
  const ev = childEvidence(input);
  const childCfg = await resolveTaskConfig("lesson-report-draft:children", {
    provider: "anthropic",
    modelId: Deno.env.get("CLAUDE_CHILD_MODEL") || "claude-opus-5-5",
    mode: "balanced",
  });
  const mode: ChildMode = childCfg.hasOverride && childCfg.mode === "off"
    ? "off"
    : childMode();
  const groups = childCallGroups(ev, CHILD_CALL_SIZE);
  let raw: unknown = null;
  const spent = { input_tokens: 0, output_tokens: 0, model: "", calls: 0 };
  let secondRead = mode === "off" ? "off" : groups.length ? "ok" : "nothing_to_read";
  const left = CHILD_DEADLINE_MS - (Date.now() - startedAt);
  if (secondRead === "ok" && left < 20_000) secondRead = "no_time";
  let callsOk = 0;
  if (secondRead === "ok") {
    let timer: number | undefined;
    // One deadline for every call: a call still writing then is left behind, and its children get the fixed rules.
    const late = new Promise<null>((res) => { timer = setTimeout(() => res(null), left); });
    const model = Deno.env.get("CLAUDE_CHILD_MODEL") || (mode === "light" ? CHILD_LIGHT_MODEL : undefined);
    const results = await Promise.all(groups.map((g) => Promise.race([
      askClaudeJson<unknown>({
        system: CHILD_SYSTEM,
        content: [{ type: "text", text: childPrompt(ev, g) }, { type: "text", text: "Write each child's part now, as the schema says." }],
        schema: CHILD_JSON_SCHEMA,
        maxTokens: 16000,
        effort: "medium",
        model,
        task: "lesson-report-draft:children",
      }).then((r) => ({ r }), (e: unknown) => ({ e })),
      late,
    ])));
    clearTimeout(timer);
    const children: unknown[] = [];
    let failure = "";
    for (const out of results) {
      if (out === null) { failure ||= "timeout"; continue; }
      if ("e" in out) {
        failure = out.e instanceof ClaudeUnavailable ? "no_key" : failure === "no_key" ? failure : "failed";
        console.error("lesson-report-draft: child read failed", out.e instanceof ClaudeUnavailable ? "no_key" : String((out.e as any)?.status ?? (out.e as any)?.name ?? "error"));
        continue;
      }
      callsOk++;
      const list = (out.r.data as any)?.children;
      if (Array.isArray(list)) children.push(...list);
      spent.input_tokens += out.r.usage.input_tokens;
      spent.output_tokens += out.r.usage.output_tokens;
      spent.model = out.r.model;
      spent.calls = callsOk;
    }
    if (callsOk) raw = { children };
    if (failure) secondRead = callsOk ? "partly" : failure;
  }
  // What the calls that answered cost. A call left behind at the deadline is billed too, but its count never arrives.
  const usage: ChildOut["usage"] = callsOk ? spent : null;
  const parts = checkChildren(raw, ev);
  const counts = childCounts(ev, parts);
  const whyNone = lines === "ok" && counts.by_model + counts.by_rules === 0
    ? whyNobodyNamedCode(input.body, input.unanswered_voices)
    : null;
  return {
    parts, usage, records: input.children,
    meta: {
      engine: CHILD_ENGINE, at, mode, lines, second_read: secondRead, ...(usage ? { model: usage.model } : {}),
      ...(groups.length && mode !== "off" ? { calls: groups.length, calls_ok: callsOk } : {}), ...counts,
      ...(whyNone ? { why_none: whyNone, unanswered_voices: input.unanswered_voices } : {}),
    },
  };
}

const addDaysIso = (d: string, n: number) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10);
const hanoiDate = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * `keep`: the draft already saved, for children_of: everything is read as for a whole draft (so the children's
 * parts stand on the same records), but only the children's parts are written, into that draft.
 */
async function build(asCaller: SupabaseClient, token: string, session: any, isAdminOnly: boolean, fromMonitor = false,
  startedAt = Date.now(), keep: Record<string, unknown> | null = null) {
  const sid = session.id as string, cls = session.class_id as string, date = session.date as string;
  const win = lessonWindow(date, String(session.start_time), String(session.end_time));
  const since = new Date(new Date(`${date}T00:00:00+07:00`).getTime() - 30 * 86400_000).toISOString();

  const [enr, att, pts, photos, works, hws, targets, monitor, plan, earlier, participants] = await Promise.all([
    asCaller.from("enrollments").select("student_id, start_date, end_date, students!inner(id, full_name)")
      .eq("class_id", cls).lte("start_date", date).or(`end_date.is.null,end_date.gte.${date}`),
    asCaller.from("attendance").select("student_id, status").eq("session_id", sid),
    asCaller.from("point_transactions").select("student_id, points, type, notes").eq("session_id", sid),
    asCaller.from("lesson_report_photos").select("id, storage_path, kind, caption, created_at").eq("session_id", sid).order("created_at"),
    asCaller.from("student_work").select("id, student_id, ocr_text, storage_path, mime_type, created_at, workflow")
      .eq("class_id", cls).gte("created_at", win.from).lte("created_at", win.to).order("created_at").limit(40),
    asCaller.from("homeworks").select("id, title, body, due_date, created_at, submission_type")
      .eq("class_id", cls).gte("created_at", since).order("created_at", { ascending: false }).limit(20),
    asCaller.from("lesson_monitor_targets").select("words, structures").eq("session_id", sid).maybeSingle(),
    asCaller.from("lesson_monitor_reports").select("id, body, recording_id").eq("session_id", sid).order("made_at", { ascending: false }).limit(1),
    // What the course book planned for this lesson (20261121150000). Optional: a
    // database without that migration, or a lesson nobody planned, builds as before.
    asCaller.from("session_lesson_plans").select("position, curriculum_lessons(*)").eq("session_id", sid).order("position"),
    // The class's earlier approved reports, for the quiz's spaced recall (earlierLessons). Optional.
    asCaller.from("lesson_reports").select("id, review_homework_id, staff_part, sessions!inner(date)")
      .eq("class_id", cls).not("approved_at", "is", null).lt("sessions.date", date)
      .order("approved_at", { ascending: false }).limit(10),
    // Optional: whether an unmiked teaching assistant was assigned to this session.
    asCaller.from("session_participants").select("participant_type").eq("session_id", sid),
  ]);
  for (const [name, r] of Object.entries({ enr, att, pts, photos, works, hws })) {
    if ((r as any).error) throw new Error(`could not read ${name}`);
  }

  const children = new Map<string, string>();
  for (const e of enr.data ?? []) children.set(e.student_id, (e as any).students?.full_name ?? "");
  const enrolled = new Set(children.keys());
  // Class nicknames (20261210030000): how the transcript may call a child. Matching only; the report names
  // every child by the official name. Optional: before that migration, or if the read fails, none.
  const nicknames = new Map<string, string[]>();
  if (enrolled.size) {
    const nk = await asCaller.from("student_nicknames").select("student_id, nickname").in("student_id", [...enrolled]);
    if (!nk.error) {
      for (const id of enrolled) {
        const list = cleanNicknames((nk.data ?? []).filter((r: any) => r.student_id === id), children.get(id));
        if (list.length) nicknames.set(id, list);
      }
    }
  }

  const attendance = new Map<string, string>();
  for (const a of att.data ?? []) if (enrolled.has(a.student_id)) attendance.set(a.student_id, a.status);
  const points = new Map<string, number>();
  const pointNotes: { student_id: string; points: number; type: string; note: string }[] = [];
  for (const p of pts.data ?? []) {
    if (!enrolled.has(p.student_id)) continue;
    points.set(p.student_id, (points.get(p.student_id) ?? 0) + (Number(p.points) || 0));
    pointNotes.push({ student_id: p.student_id, points: p.points, type: p.type, note: String(p.notes ?? "").slice(0, 120) });
  }

  const ownWork = (works.data ?? []).filter((w: any) => w.student_id && enrolled.has(w.student_id));
  const workOwner = new Map<string, string>(ownWork.map((w: any) => [w.id, w.student_id]));
  const workText = new Map<string, string>();
  let workCharsLeft = MAX_WORK_CHARS_TOTAL;
  for (const w of ownWork) {
    const raw = String(w.ocr_text ?? "");
    const take = Math.max(0, Math.min(MAX_WORK_CHARS_EACH, workCharsLeft));
    const slice = raw.slice(0, take);
    workCharsLeft -= slice.length;
    workText.set(w.id, slice);
  }

  const hwAll = hws.data ?? [];
  const setToday = hwAll.filter((h: any) => hanoiDate(h.created_at) === date && h.submission_type !== "quiz");
  const recentIds = hwAll.filter((h: any) => hanoiDate(h.created_at) < date).slice(0, 6).map((h: any) => h.id);
  let results: unknown[] = [];
  if (recentIds.length) {
    const { data } = await asCaller.from("homework_submissions").select("homework_id, student_id, status, grade")
      .in("homework_id", recentIds);
    const byHw = new Map<string, { submitted: number; grades: string[] }>();
    for (const s of data ?? []) {
      if (!enrolled.has(s.student_id)) continue;
      const b = byHw.get(s.homework_id) ?? { submitted: 0, grades: [] };
      b.submitted++;
      if (s.grade) b.grades.push(String(s.grade).slice(0, 20));
      byHw.set(s.homework_id, b);
    }
    results = hwAll.filter((h: any) => recentIds.includes(h.id)).map((h: any) => ({
      title: h.title, due_date: h.due_date, submitted: byHw.get(h.id)?.submitted ?? 0, of: enrolled.size,
      grades: byHw.get(h.id)?.grades ?? [],
    }));
  }

  // The transcript: only the lesson's own teacher can read it (RLS). Anyone
  // else builds without it, and the draft says why.
  let monitorBody = monitor.error ? null : monitor.data?.[0]?.body ?? null;
  let monitorRecording: string | null = monitor.error ? null : monitor.data?.[0]?.recording_id ?? null;
  let monitorId: string | null = monitor.error ? null : monitor.data?.[0]?.id ?? null;
  let monitorReader: SupabaseClient = asCaller;
  // Owner's ruling, 22 Nov 2026: the class report is drafted the moment the school laptop hands a transcript over,
  // with no teacher present. The laptop signs in as an admin, who cannot read the transcript through RLS, so for
  // this one call (an admin, asking for a lesson that HAS a monitor report) the transcript is read with the
  // service key, for this lesson only. Nothing else about the caller's reach changes.
  if (!monitorBody && isAdminOnly && fromMonitor) {
    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: viaService } = await svc.from("lesson_monitor_reports").select("id, body, recording_id").eq("session_id", sid)
      .order("made_at", { ascending: false }).limit(1);
    monitorBody = viaService?.[0]?.body ?? null;
    monitorRecording = viaService?.[0]?.recording_id ?? null;
    monitorId = viaService?.[0]?.id ?? null;
    monitorReader = svc;
  }
  const monitorCut = monitorBody ? cutTranscript(readTranscript(monitorBody, Infinity)) : null;
  const monitorLines = monitorCut?.lines ?? null;
  let cutSaid = monitorCut?.said ?? null;
  let lines = monitorLines;
  // Owner, 30 Nov 2026 (Mars): the class recorder started late and the start of the lesson was recorded on a phone
  // and uploaded under Record & transcripts, filed under this lesson: that part goes in front of the recorder's.
  let joined: { before: number; lateBy: number } | null = null;
  let lateOwn: ReturnType<typeof readPastedTranscript> | null = null;
  if (monitorLines?.length && monitorRecording) {
    try {
      const { data: rec } = await monitorReader.from("class_recordings").select("started_at, pre_start_ms, scheduled_start")
        .eq("id", monitorRecording).maybeSingle();
      const lateBy = lateStartSeconds(rec);
      if (lateBy >= LATE_START_S) {
        const cols = "id, session_id, transcript_date, status, raw_text, analysis";
        const [{ data: byId }, { data: byChoice }, { data: tch }] = await Promise.all([
          asCaller.from("class_transcripts").select(cols).eq("class_id", cls).eq("session_id", sid),
          asCaller.from("class_transcripts").select(cols).eq("class_id", cls).eq("analysis->session_match->>session_id", sid),
          session.teacher_id ? asCaller.from("teachers").select("full_name").eq("id", session.teacher_id).maybeSingle() : Promise.resolve({ data: null }),
        ]);
        // 0 lessons that day: only a transcript a PERSON filed under this lesson, never the same-day guess.
        const hit = pickPastedTranscript([...(byId ?? []), ...(byChoice ?? [])], sid, date, 0);
        const ownCut = cutTranscript(hit ? readPastedTranscript(hit.raw_text, [(tch as any)?.full_name ?? ""].filter(Boolean), Infinity) : []);
        const own = ownCut.lines;
        if (own.length) {
          lateOwn = own;
          const j = joinLateStart(own, monitorLines);
          lines = j.lines;
          joined = { before: j.before, lateBy };
          cutSaid = cutSaid ?? ownCut.said;
        }
      }
    } catch { /* a recording or transcript that cannot be read leaves the recorder's part alone */ }
  }
  // Owner, 25 Nov 2026: no monitor transcript, but the teacher pasted one for this lesson (Record & transcripts):
  // it is read as the caller (RLS) into the same lines, so the draft consumes it exactly as it does the monitor's.
  let pasted = false;
  if (!lines || !lines.length) {
    try {
      const [{ data: rows }, { data: sameDay }, { data: tch }] = await Promise.all([
        asCaller.from("class_transcripts").select("id, session_id, transcript_date, status, raw_text, analysis")
          .eq("class_id", cls).gte("transcript_date", addDaysIso(date, -1)).lte("transcript_date", addDaysIso(date, 6)),
        asCaller.from("sessions").select("id").eq("class_id", cls).eq("date", date).neq("status", "Canceled"),
        session.teacher_id ? asCaller.from("teachers").select("full_name").eq("id", session.teacher_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const hit = pickPastedTranscript(rows ?? [], sid, date, (sameDay ?? []).length);
      if (hit) {
        const own = cutTranscript(readPastedTranscript(hit.raw_text, [(tch as any)?.full_name ?? ""].filter(Boolean), Infinity));
        if (own.lines.length) { lines = own.lines; pasted = true; cutSaid = own.said; }
      }
    } catch { /* a transcript table that cannot be read leaves the draft as it was */ }
  }
  const transcript = lines && lines.length ? lines : null;
  const howRead = transcript ? (pasted ? "Pasted transcript (the teacher's own text; may have errors)."
      : joined ? `The class recorder started about ${Math.round(joined.lateBy / 60)} minutes late: the start of the lesson is from a recording uploaded under Record & transcripts.` : null)
    : monitor.error || (!monitorBody && isAdminOnly)
      ? "Not read: only the lesson's own teacher can read the lesson monitor transcript."
      : "No lesson monitor transcript for this lesson.";
  const transcriptNote = [howRead, transcript ? cutSaid : null].filter(Boolean).join(" ") || null;

  // Grading the end of the lesson needs the monitor's own lines (who was tapped, how sure the machine was) and its
  // coverage: a pasted transcript has neither, so it never gets a speaking grade. Only the recorder's own lines are
  // graded, on its own clock, when an uploaded part was put in front of them.
  const speaking = monitorBody && !pasted && monitorLines?.length ? speakingEvidence(monitorBody, monitorLines, enrolled, attendance) : null;

  const planned = plan.error ? null : plannedLessons((plan.data ?? []).map((p: any) => p.curriculum_lessons));
  const earlierRows = (earlier.error ? [] : earlier.data ?? [])
    .map((r: any) => ({ id: r.id as string, hw: r.review_homework_id as string | null, date: String(r.sessions?.date ?? ""), gaps: r.staff_part?.gaps }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const hasTa = !participants.error && (participants.data ?? []).some((p: any) => p?.participant_type === "teaching_assistant");
  const hasClassMeta = Boolean(session.classes?.curriculum || session.classes?.age_range);
  const basePlan = quizPlan({ curriculum: session.classes?.curriculum, age_range: session.classes?.age_range }, planned?.[0]?.book ?? null, []);

  // Each child's own part: started here, so its model call runs beside the photos and the draft's own call.
  let resolveGroups!: (g: Record<string, string>) => void;
  const groupsReady = new Promise<Record<string, string>>((r) => { resolveGroups = r; });
  const childJob = childParts({
    asCaller, reader: monitorReader, sid, body: monitorBody && !pasted ? monitorBody : null, reportId: monitorId,
    onGroups: resolveGroups,
    children: [...children].map(([id, name]) => ({
      student_id: id, name: officialName(name), nicknames: nicknames.get(id) ?? [], attendance: attendance.get(id) ?? "unknown",
      points: points.get(id) ?? 0,
      awards: pointNotes.filter((p) => p.student_id === id).map((p) => ({ points: Number(p.points) || 0, note: p.note })),
      work: ownWork.filter((w: any) => w.student_id === id).map((w: any) => ({ work_id: String(w.id), text: workText.get(w.id) ?? "" })).filter((w) => w.text.trim()),
      mic: null, last_focus: "",
    })),
    targets: [...new Set([
      ...(targets.data ? [...(targets.data.words ?? []), ...(targets.data.structures ?? [])] : []),
      ...(planned ?? []).flatMap((l) => [...l.vocabulary, ...l.words_in_context]),
    ].map((w) => String(w ?? "").trim()).filter(Boolean))].slice(0, 60),
    lesson: {
      class_name: String(session.classes?.name ?? ""), date,
      plan: (planned ?? []).map((l) => [`${l.book}, ${l.unit}, ${l.lesson}`, l.big_question, l.grammar ? `grammar: ${l.grammar}` : "", ...l.objectives.slice(0, 3)].filter(Boolean).join("; ")),
      ...(hasClassMeta ? {
        band: basePlan.band,
        age_range: String(session.classes?.age_range ?? "").trim() || undefined,
        beginner: basePlan.level <= 1,
      } : {}),
      ...(hasTa ? { has_ta: true } : {}),
    },
    lastReportId: earlierRows[0]?.id ?? null, classId: cls,
  }, startedAt).catch((): ChildOut => {
    // Nothing in the children's part may stop the draft: it is saved as it is, and its sources say so.
    console.error("lesson-report-draft: child parts failed", "engine_error");
    return { parts: [], records: [], usage: null, meta: { engine: CHILD_ENGINE, at: new Date().toISOString(), mode: childMode(), lines: "failed", second_read: "error" } };
  });
  if (keep) {
    const kids = await childJob;
    // The register and the points are the records' as they are now, as in a whole draft.
    const records = (id: string) => {
      const att = attendance.get(id);
      return { points: points.get(id) ?? 0, attendance: att && ["Present", "Late", "Absent", "Excused"].includes(att) ? att : "unknown" };
    };
    const students = (keep.students as unknown[]).map((v) => {
      const st = v && typeof v === "object" ? v as Record<string, unknown> : {};
      const id = String(st.student_id ?? "");
      return enrolled.has(id) ? { ...st, ...records(id) } : st;
    });
    // A child of the class the saved draft does not hold (enrolled since) gets a part, as a whole draft would give.
    const held = new Set(students.map((st) => String(st.student_id ?? "")));
    for (const id of enrolled) {
      if (held.has(id)) continue;
      students.push({ student_id: id, highlight: "", highlight_vi: "", focus_next: "", focus_next_vi: "",
        work_ids: ownWork.filter((w: any) => w.student_id === id).map((w: any) => String(w.id)), ...records(id), name_moments: [] });
    }
    return { body: applyChildParts({ ...keep, students }, kids.parts, { ...kids.meta, refreshed: true }, kids.records), model: null, usage: null, children: kids };
  }

  const photoMap = new Map<string, { kind: string; caption: string | null }>();
  const content: unknown[] = [];
  for (const p of (photos.data ?? []).slice(0, MAX_PHOTOS)) {
    photoMap.set(p.id, { kind: p.kind, caption: p.caption });
    const { data: blob } = await asCaller.storage.from("lesson-photos").download(p.storage_path);
    const img = await imageBlock(blob ?? null, "image/jpeg");
    if (!img) continue;
    content.push({ type: "text", text: `Photo ${p.id} (${p.kind}${p.caption ? `: ${String(p.caption).slice(0, 200)}` : ""})` }, img);
  }
  let workImages = 0;
  for (const w of ownWork) {
    if (workImages >= MAX_WORK_IMAGES) break;
    if (!w.storage_path || !String(w.mime_type ?? "").startsWith("image/")) continue;
    const img = await imageBlock(await readWorkFile(asCaller, token, w.storage_path), w.mime_type);
    if (!img) continue;
    workImages++;
    content.push({ type: "text", text: `Work ${w.id} by student ${w.student_id}` }, img);
  }

  // How hard the quiz is (owner, 10 Dec 2026): the class's book and ages, then how its last three quizzes went
  // (the teacher's "too easy / about right / too hard", else the children's online scores). quiz-level.ts decides.
  const signals: QuizSignal[] = [];
  const withQuiz = earlierRows.filter((r) => r.hw).slice(0, 3);
  if (withQuiz.length) {
    try {
      const [subs, feels] = await Promise.all([
        asCaller.from("homework_submissions").select("homework_id, student_id, grade").in("homework_id", withQuiz.map((r) => r.hw!)),
        // 20261210230000_quiz_level.sql; before it, or if it cannot be read, the teacher's word is simply absent.
        asCaller.from("lesson_quiz_feels").select("report_id, feel").in("report_id", withQuiz.map((r) => r.id)),
      ]);
      for (const r of withQuiz) {
        const own = (subs.error ? [] : subs.data ?? []).filter((x: any) => x.homework_id === r.hw && enrolled.has(x.student_id))
          .map((x: any) => gradeFraction(x.grade)).filter((x): x is number => x !== null);
        const feel = (feels.error ? [] : feels.data ?? []).find((x: any) => x.report_id === r.id)?.feel;
        signals.push({ date: r.date, teacher: typeof feel === "number" ? feel : null,
          online: own.length ? { n: own.length, pct: own.reduce((a, b) => a + b, 0) / own.length } : null });
      }
    } catch { /* no signals: the level is the book's */ }
  }
  const qPlan = quizPlan({ curriculum: session.classes?.curriculum, age_range: session.classes?.age_range }, planned?.[0]?.book ?? null, signals);

  const ctx: DraftContext = {
    enrolled, workOwner, photos: photoMap, attendance, points,
    homework: setToday.map((h: any) => ({ homework_id: h.id, title: String(h.title ?? ""), due_date: h.due_date ?? null })),
    transcript, transcriptNote, workCount: ownWork.length, speaking, quizPlan: qPlan,
    // Children who cannot read yet, and a first-sentences class's riddles, choose pictures: only words with a real photo.
    pictureWords: qPlan.floor || qPlan.bridge ? PICTURE_WORDS : null,
  };

  const evidence = {
    lesson: { class: session.classes?.name ?? "", date, start: session.start_time, end: session.end_time, status: session.status },
    children: [...children].map(([id, name]) => ({ student_id: id, name, ...(nicknames.has(id) ? { called_in_class: nicknames.get(id) } : {}), attendance: attendance.get(id) ?? "unknown", points: points.get(id) ?? 0 })),
    points_given: pointNotes,
    work: ownWork.map((w: any) => ({ work_id: w.id, student_id: w.student_id, at: w.created_at, kind: w.workflow, text: workText.get(w.id) })),
    homework_set_today: setToday.map((h: any) => ({ title: h.title, due_date: h.due_date, body: String(h.body ?? "").replace(/<[^>]+>/g, " ").slice(0, 600) })),
    recent_homework_results: results,
    target_words: targets.data ? { words: targets.data.words ?? [], structures: targets.data.structures ?? [] } : null,
    planned_lessons: planned,
    earlier_lessons: earlier.error ? null : earlierLessons(earlierRows.map((r) => ({ date: r.date, gaps: r.gaps }))),
    quiz_level: {
      level: qPlan.level, of: 8, band: qPlan.band, questions: qPlan.questions, warm: qPlan.warm, choice_max: qPlan.choice_max,
      fix: qPlan.fix, stretch: qPlan.stretch, order_min_words: qPlan.order_min_words,
      write_sentences: qPlan.write_sentences, write_words: qPlan.write_words, why: qPlan.why,
      ...(qPlan.floor ? { floor: qPlan.floor } : {}),
      ...(qPlan.bridge ? { bridge: qPlan.bridge } : {}),
    },
    ...(qPlan.floor || qPlan.bridge ? { quiz_pictures: PICTURE_WORDS } : {}),
    photos: [...photoMap].map(([id, p]) => ({ photo_id: id, kind: p.kind, caption: p.caption })),
    speaking_end: speaking && speaking.children.length ? { from_s: speaking.from_s, to_s: speaking.to_s, children: speaking.children } : null,
  };
  const groupAnswers = await groupsReady;
  if (monitorBody && !pasted && Object.keys(groupAnswers).length) {
    const labeled = readTranscript(monitorBody, TRANSCRIPT_MAX_LINES, groupAnswers);
    if (lateOwn) {
      const j = joinLateStart(lateOwn, labeled);
      lines = j.lines;
      joined = { before: j.before, lateBy: joined!.lateBy };
    } else {
      lines = labeled;
    }
  }
  const activeTranscript = lines && lines.length ? lines : null;
  const transcriptForPrompt = !activeTranscript ? `(none - ${transcriptNote})`
    : joined ? joinedTranscriptText(activeTranscript, joined.before, joined.lateBy) : transcriptText(activeTranscript);
  const intro = `${cutSaid && activeTranscript ? `NOTE: ${cutSaid} Do not write that the lesson ended there.\n\n` : ""}EVIDENCE (JSON):\n${JSON.stringify(evidence)}\n\nTRANSCRIPT:\n${transcriptForPrompt}`;

  const draftTimeoutMs = Math.max(15_000, CHILD_DEADLINE_MS - (Date.now() - startedAt));
  const reply = await askClaudeJson<unknown>({
    system: DRAFT_SYSTEM,
    content: [{ type: "text", text: intro }, ...content, { type: "text", text: "Write the draft lesson report now, as the schema says." }],
    schema: DRAFT_JSON_SCHEMA,
    // Too big for structured outputs' grammar (the API refused it, 21 Nov 2026); cleanDraft checks every field.
    strict: false,
    maxTokens: 20000,
    effort: draftEffort(),
    task: "lesson-report-draft",
    timeoutMs: draftTimeoutMs,
  });
  const kids = await childJob;
  return { body: applyChildParts(cleanDraft(reply.data, ctx, workText), kids.parts, kids.meta, kids.records), model: reply.model, usage: reply.usage, children: kids };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const startedAt = Date.now();
  let input: { session_id?: string; redo?: boolean; from_monitor?: boolean; children_of?: string };
  try { input = await req.json(); } catch { return json({ error: "Body must be JSON" }, 400); }
  // "Write the children's parts again" names its lesson as `children_of` and sends no `session_id`. The site goes live
  // minutes before the functions do on every merge, and a function deploy can fail: a copy of this function that does
  // not know the request must refuse it, not take it for a whole rebuild. So the two never come together.
  const childrenOnly = input?.children_of != null;
  if (childrenOnly && input?.session_id != null) return json({ error: "Send children_of without session_id" }, 400);
  const sessionId = String((childrenOnly ? input?.children_of : input?.session_id) ?? "");
  if (!UUID_RE.test(sessionId)) return json({ error: childrenOnly ? "children_of must be a lesson's id" : "session_id is required" }, 400);

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const asCaller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });

  const { data: session, error: sErr } = await asCaller.from("sessions")
    .select("id, class_id, date, start_time, end_time, status, teacher_id, classes(name, curriculum, age_range)").eq("id", sessionId).maybeSingle();
  if (sErr) return json({ error: "The lesson could not be read" }, 503);
  if (!session) return json({ error: "Not found" }, 404);

  const claimArgs = input?.from_monitor === true
    ? { p_session: sessionId, p_redo: input?.redo === true, p_auto: true }
    : { p_session: sessionId, p_redo: input?.redo === true };
  const { data: run, error: claimErr } = await asCaller.rpc("lesson_report_claim", claimArgs);
  if (claimErr) {
    if (claimErr.code === "42501") return json({ error: "Only a teacher of this class or an admin can build its lesson report" }, 403);
    if (claimErr.code === "P0001") return json({ error: claimErr.message }, 409);
    console.error("lesson-report-draft: claim failed", claimErr.code);
    return json({ error: "The draft could not be started" }, 503);
  }

  // Not the lesson's teacher (an admin, say): the transcript will not be readable.
  const { data: own } = await asCaller.from("teachers").select("id").eq("user_id", spender.userId).eq("id", session.teacher_id ?? "").maybeSingle();
  const isAdminOnly = !own && spender.roles.has("admin");

  const job = (async () => {
    try {
      // children_of: the draft as it is saved (the claim keeps it) with the children's parts written again. With
      // no draft to keep there is nothing to refresh, and the whole draft is built.
      let keep: Record<string, unknown> | null = null;
      let before: any = null;
      if (childrenOnly) {
        const { data: row } = await asCaller.from("lesson_report_drafts").select("body, usage").eq("session_id", sessionId).maybeSingle();
        if (row?.body && typeof row.body === "object" && Array.isArray((row.body as any).students)) { keep = row.body as Record<string, unknown>; before = row.usage; }
      }
      const out = await build(asCaller, token, session, isAdminOnly, input?.from_monitor === true, startedAt, keep);
      // What the run cost: the draft's own call, and the children's second read beside it (kept apart).
      const kidsUsage = out.children.usage ? { children: out.children.usage } : {};
      const usage = keep ? { ...(before && typeof before === "object" ? before : {}), ...kidsUsage } : { ...out.usage, ...kidsUsage };
      const { data: saved, error } = await asCaller.rpc("lesson_report_finish", {
        p_session: sessionId, p_run: run, p_body: out.body, p_model: out.model, p_usage: usage, p_error: null,
      });
      const body = out.body as any;
      if (error || saved !== true) console.error("lesson-report-draft: save refused", error?.code ?? "stale_run");
      else console.log("lesson-report-draft: saved", JSON.stringify({ run, children_only: !!keep, students: body.students?.length ?? 0, quiz: body.quiz?.questions?.length ?? 0, level: body.quiz?.level?.level ?? null, left_out: body.quiz?.level?.left_out?.length ?? 0, children: out.children.meta }));
    } catch (e) {
      const message = e instanceof ClaudeUnavailable ? "The AI service is not set up"
        : e instanceof Error ? formatErrorMessage(e, 900) : "The draft could not be built";
      console.error("lesson-report-draft: failed", e instanceof ClaudeUnavailable ? "no_key" : "build_error");
      await asCaller.rpc("lesson_report_finish", { p_session: sessionId, p_run: run, p_body: null, p_error: message });
    }
  })();
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(job);
  else await job;
  return json({ status: "building", run }, 202);
});
