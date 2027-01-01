// Step 5 (HEC app check, 31 Dec 2026): Stop moved lessons disappearing.
//
// End-to-end verification against real PGlite + the real migrations (20261112091000_session_cancel_guard.sql and
// 20261231110000_preserve_moved_lessons.sql) + the real bundled `schedule-sessions` edge function:
//   1. Generate a future lesson from a class's weekly template via `schedule-sessions`.
//   2. Move the test lesson to a new time/day through `move_session_checked` (verifying `is_manual = true` and
//      `manual_reason` are stamped automatically by `aa_session_move_marks_manual`).
//   3. Run the 09:00 morning rebuild (`schedule-sessions`) TWICE.
//   4. Assert: 0 lessons deleted, 0 duplicate lessons recreated at the old slot, and EXACTLY ONE lesson exists for
//      that week — at the new time.
//   5. Also verify same-day time move (`is_manual = true`, `manual_reason = 'Moved from ...'`) survives two rebuilds
//      with 1 lesson at the new time, and backfill marks any pre-existing moved lesson `is_manual = true`.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIGS = process.argv.slice(2);
const findMig = (n) => MIGS.find((f) => f.includes(n));
const M_AUDIT = findMig("20261009130000_audit_every_admin_action");
const M_ATT_GUARD = findMig("20261027090000_cancelled_lesson_attendance_guard");
const M_EVID = findMig("20261112090000_session_held_evidence");
const M_GUARD = findMig("20261112091000_session_cancel_guard");
const M_PRESERVE = findMig("20261231110000_preserve_moved_lessons");
const M_FEEDS = findMig("20261212030000_calendar_feeds");
const M_CLOSED = findMig("20270102060000_closed_days");

if (!M_AUDIT || !M_ATT_GUARD || !M_EVID || !M_GUARD || !M_PRESERVE || !M_FEEDS || !M_CLOSED) {
  console.error("usage: moved-lesson-rebuild.test.mjs <audit> <att_guard> <evidence> <cancel_guard> <preserve_moved> <calendar_feeds> <closed_days>");
  process.exit(2);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + (typeof x === "string" ? x : JSON.stringify(x)) : ""}`); c ? pass++ : fail++; };

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.jwt_role', true), '') $f$;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TYPE public.session_status AS ENUM ('Scheduled','Held','Canceled');
  CREATE TABLE public.user_roles(user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE(user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role app_role)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    $$;
  CREATE TABLE public.teachers(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL DEFAULT 'Teacher',
    user_id uuid,
    is_active boolean NOT NULL DEFAULT true,
    deleted_at timestamptz
  );
  CREATE TABLE public.classes(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL DEFAULT 'Test Class',
    default_teacher_id uuid REFERENCES public.teachers(id),
    default_teacher_user uuid,
    schedule_template jsonb NOT NULL DEFAULT '{"weeklySlots":[]}'::jsonb,
    session_rate_vnd integer NOT NULL DEFAULT 500000,
    is_active boolean NOT NULL DEFAULT true
  );
  CREATE TABLE public.class_schedule_versions(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    effective_from date NOT NULL,
    effective_to date,
    weekly_slots jsonb NOT NULL DEFAULT '[]'::jsonb
  );
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = is_teacher_of_class.class_id AND c.default_teacher_user = is_teacher_of_class.user_id) $f$;
  CREATE TABLE public.sessions(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
    date date NOT NULL, start_time time NOT NULL, end_time time NOT NULL,
    status public.session_status NOT NULL DEFAULT 'Scheduled', teacher_id uuid,
    notes text, rate_override_vnd integer, is_manual boolean NOT NULL DEFAULT false, manual_reason text,
    canceled_reason text, canceled_by uuid, canceled_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
  );
  CREATE UNIQUE INDEX sessions_class_date_time_unique ON public.sessions (class_id, date, start_time) WHERE status <> 'Canceled';
  CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS
    $f$ BEGIN NEW.updated_at = now(); RETURN NEW; END $f$;
  CREATE TRIGGER update_sessions_updated_at BEFORE UPDATE ON public.sessions
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
  CREATE TABLE public.attendance(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    student_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'Present',
    marked_by uuid,
    marked_at timestamptz NOT NULL DEFAULT now(),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (session_id, student_id)
  );
  CREATE TABLE public.stars_sync_attendance_state(
    session_id uuid NOT NULL, student_id uuid NOT NULL, status text NOT NULL, event_id uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(session_id, student_id));
  CREATE TABLE public.stars_sync_held_flips(
    session_id uuid PRIMARY KEY, event_id uuid NOT NULL, flipped_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.stars_homework_map(stars_homework_ref text PRIMARY KEY, homework_id uuid NOT NULL UNIQUE);
  CREATE TABLE public.stars_sync_grade_state(
    homework_id uuid NOT NULL, student_id uuid NOT NULL, grade text NOT NULL, PRIMARY KEY(homework_id, student_id));
  CREATE TABLE public.session_participants(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    participant_type text NOT NULL DEFAULT 'teaching_assistant',
    teaching_assistant_id uuid,
    teacher_id uuid,
    attended boolean NOT NULL DEFAULT true,
    absence_note text,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid
  );
  CREATE TABLE public.enrollments(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL,
    student_id uuid NOT NULL,
    start_date date NOT NULL,
    end_date date,
    allowed_days integer[]
  );
  CREATE TABLE public.invoices(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL,
    month text NOT NULL,
    base_amount integer NOT NULL DEFAULT 0,
    discount_amount integer NOT NULL DEFAULT 0,
    total_amount integer NOT NULL DEFAULT 0,
    recorded_payment integer,
    status text NOT NULL DEFAULT 'issued',
    confirmation_status text,
    confirmed_at timestamptz,
    tuition_frozen boolean NOT NULL DEFAULT false,
    carry_in_credit integer,
    carry_in_debt integer,
    carry_out_credit integer,
    carry_out_debt integer,
    class_breakdown jsonb,
    UNIQUE(student_id, month)
  );
  CREATE TABLE public.point_transactions(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL,
    class_id uuid,
    session_id uuid,
    date date NOT NULL DEFAULT CURRENT_DATE,
    points integer NOT NULL DEFAULT 0,
    type text NOT NULL DEFAULT 'focus',
    notes text,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.class_transcripts(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, session_id uuid,
    uploaded_by uuid, transcript_date date NOT NULL DEFAULT CURRENT_DATE,
    status text NOT NULL DEFAULT 'processing', audio_storage_path text, audio_duration_seconds numeric,
    created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.homeworks(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, title text NOT NULL DEFAULT 'hw',
    due_date date, created_at timestamptz DEFAULT now(), created_by uuid);
  CREATE TABLE public.homework_submissions(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homework_id uuid, student_id uuid, grade text, graded_at timestamptz);
  CREATE TABLE public.class_recordings(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid, armed_session_id uuid, class_id uuid,
    teacher_user_id uuid, started_by uuid, stopped_by uuid,
    status text NOT NULL DEFAULT 'complete', purpose text NOT NULL DEFAULT 'lesson',
    imported_at timestamptz, started_at timestamptz, ended_at timestamptz, completed_at timestamptz,
    scheduled_start timestamptz, scheduled_end timestamptz, capture_closes_at timestamptz,
    audio_deleted_at timestamptz, deletion_requested_at timestamptz, deletion_requested_by uuid,
    stop_requested_at timestamptz, stop_request_reason text, stop_reason text, abandon_reason text,
    armed_at timestamptz, client_started_at timestamptz, client_ended_at timestamptz,
    late_after_ms bigint DEFAULT 600000, pre_start_ms bigint DEFAULT 0, min_bytes_per_sec integer DEFAULT 1500,
    evidence_min_fraction numeric DEFAULT 0.5, duration_ms bigint DEFAULT 0
  );
  CREATE TABLE public.class_recording_tracks(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id uuid REFERENCES public.class_recordings(id) ON DELETE CASCADE,
    track text NOT NULL,
    padded_ms bigint DEFAULT 0,
    UNIQUE (recording_id, track)
  );
  CREATE TABLE public.class_recording_chunks(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id uuid REFERENCES public.class_recordings(id) ON DELETE CASCADE,
    track text NOT NULL DEFAULT 'room',
    seq int NOT NULL DEFAULT 0,
    t_start_ms bigint NOT NULL DEFAULT 0,
    t_end_ms bigint NOT NULL DEFAULT 30000,
    byte_size int NOT NULL DEFAULT 10000,
    stored_size bigint DEFAULT 10000,
    below_floor boolean NOT NULL DEFAULT false,
    registered_at timestamptz DEFAULT now(),
    confirmed_at timestamptz
  );
  CREATE VIEW public.recorder_session_evidence AS
    SELECT r.session_id, r.armed_session_id, r.id AS recording_id, r.class_id, r.status, r.purpose,
           false AS was_completed, false AS recording_ran_evidence, true AS too_short,
           r.audio_deleted_at, false AS deleted_by_retention, r.deletion_requested_at, r.deletion_requested_by,
           r.stop_requested_at, r.stop_request_reason, r.stop_reason, r.stopped_by, r.abandon_reason, r.started_by,
           r.armed_at, r.started_at, r.ended_at, r.completed_at, r.client_started_at, r.client_ended_at,
           r.scheduled_start, r.scheduled_end, 0::bigint AS server_capture_ms, 0::bigint AS lesson_overlap_ms,
           0::bigint AS evidence_threshold_ms, r.late_after_ms, 0::bigint AS claimed_audio_ms,
           0::bigint AS late_audio_ms, 0::bigint AS stored_bytes, 0::bigint AS verified_audio_ms,
           0::bigint AS verified_lesson_ms, 0::integer AS tracks_with_audio,
           NULL::timestamptz AS first_chunk_registered_at, NULL::timestamptz AS last_chunk_registered_at,
           NULL::timestamptz AS first_chunk_confirmed_at, NULL::timestamptz AS last_chunk_confirmed_at,
           0::bigint AS below_floor_ms, r.pre_start_ms, 0::bigint AS padded_audio_ms
      FROM public.class_recordings r;
  CREATE TABLE public.audit_log(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    entity text NOT NULL,
    entity_id text,
    action text,
    operation text,
    actor_user_id uuid,
    diff jsonb,
    meta jsonb,
    occurred_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.payroll_periods(
    month text PRIMARY KEY, status text NOT NULL DEFAULT 'open', locked_at timestamptz, locked_by uuid);
  CREATE TABLE public.payroll_lines(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), month text NOT NULL, teacher_id uuid, assistant_id uuid);
  CREATE FUNCTION public.payroll_month_is_locked(p_month text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.payroll_periods WHERE month = substring(p_month from 1 for 7) AND status = 'locked') $f$;
  CREATE TABLE public.schedule_runner(id int PRIMARY KEY, token text NOT NULL);
  INSERT INTO public.schedule_runner VALUES (1, 'runner-secret-31dec');
  CREATE TABLE public.job_lock(job text NOT NULL, month text NOT NULL, started_at timestamptz, finished_at timestamptz, PRIMARY KEY (job, month));
  CREATE FUNCTION public.assert_job_lock(p_job text, p_month text) RETURNS boolean LANGUAGE sql AS $f$ SELECT true $f$;

  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
  GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;
`;

const db = new PGlite();
await db.exec(PRELUDE);
for (const f of [M_AUDIT, M_ATT_GUARD, M_EVID, M_GUARD, M_FEEDS, M_CLOSED]) {
  await db.exec(readFileSync(f, "utf8"));
}

const ADMIN = randomUUID();
const TEACHER_USER = randomUUID();
const TEACHER_ID = randomUUID();
const CLASS_ID = randomUUID();

await db.query(`INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin'), ($2, 'teacher')`, [ADMIN, TEACHER_USER]);
await db.query(`INSERT INTO public.teachers (id, full_name, user_id, is_active) VALUES ($1, 'Victor', $2, true)`, [TEACHER_ID, TEACHER_USER]);

// Pick a future month (2 months ahead of real Hanoi clock) with a single weekly slot on Tuesday 17:30-19:00
// and move ONE Tuesday lesson in that month to Wednesday 18:00-19:30.
const baseNow = new Date();
const targetDate = new Date(Date.UTC(baseNow.getUTCFullYear(), baseNow.getUTCMonth() + 2, 1));
const ym = `${targetDate.getUTCFullYear()}-${String(targetDate.getUTCMonth() + 1).padStart(2, "0")}`;

// Find the first Tuesday (dayOfWeek = 2) in that future month, and the following Wednesday
let firstTue = null;
for (let d = 1; d <= 14; d++) {
  const dt = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), d));
  if (dt.getUTCDay() === 2) {
    firstTue = `${ym}-${String(d).padStart(2, "0")}`;
    break;
  }
}
const wedDay = Number(firstTue.slice(-2)) + 1;
const movedWed = `${ym}-${String(wedDay).padStart(2, "0")}`;

await db.query(
  `INSERT INTO public.classes (id, name, default_teacher_id, default_teacher_user, schedule_template, is_active)
   VALUES ($1, 'Mars Move Test', $2, $3, $4::jsonb, true)`,
  [CLASS_ID, TEACHER_ID, TEACHER_USER, JSON.stringify({
    weeklySlots: [{ dayOfWeek: 2, startTime: "17:30", endTime: "19:00", teacherId: TEACHER_ID }],
  })],
);

async function asAdmin(sql, params = []) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true), set_config('test.jwt_role', 'authenticated', true)`, [ADMIN]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try {
    const res = await db.query(sql, params);
    await db.exec("COMMIT");
    return res;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}

// 1. Verify backfill: move a pre-migration lesson BEFORE installing M_PRESERVE -> is_manual is false -> install M_PRESERVE -> backfilled to true!
const preRes = await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id, status, is_manual)
   VALUES ($1, $2, '17:30', '19:00', $3, 'Scheduled', false) RETURNING id`,
  [CLASS_ID, firstTue, TEACHER_ID],
);
const preSid = preRes.rows[0].id;
const prePrev = (await asAdmin(`SELECT public.session_change_preview($1, 'move', $2::jsonb) p`, [
  preSid, JSON.stringify({ date: movedWed, start_time: "18:00:00", end_time: "19:30:00" }),
])).rows[0].p;
await asAdmin(
  `SELECT public.move_session_checked($1, $2::date, '18:00'::time, '19:30'::time, 'Pre-fix moved lesson for backfill check', $3, false, NULL, '{}'::jsonb)`,
  [preSid, movedWed, prePrev.token],
);
ok("before 20261231110000 migration, move_session_checked left is_manual = false (reproducing the bug)",
  (await db.query(`SELECT is_manual FROM public.sessions WHERE id = $1`, [preSid])).rows[0].is_manual === false);

// Install 20261231110000_preserve_moved_lessons.sql (twice for idempotency)
const preserveSql = readFileSync(M_PRESERVE, "utf8");
await db.exec(preserveSql);
await db.exec(preserveSql);

const afterBackfill = (await db.query(`SELECT is_manual, manual_reason FROM public.sessions WHERE id = $1`, [preSid])).rows[0];
ok("20261231110000 installs idempotently and backfills pre-existing moved lesson to is_manual = true",
  afterBackfill.is_manual === true && /Pre-fix moved lesson/.test(afterBackfill.manual_reason));

// Clean up preSid so we run the full morning-rebuild workflow from scratch via bundled schedule-sessions
const delPrev = (await asAdmin(`SELECT public.session_change_preview($1, 'delete', NULL) p`, [preSid])).rows[0].p;
await asAdmin(`SELECT public.cancel_session_checked($1, 'delete', 'Reset before clean rebuild test', $2, false, NULL, '{}'::jsonb)`, [preSid, delPrev.token]);

// Bundle the REAL supabase/functions/schedule-sessions/index.ts with PGlite-backed Supabase stand-in
function makePgliteSupabase() {
  const execQuery = async (table, state) => {
    const wheres = [];
    const params = [];
    const pushVal = (v) => { params.push(v); return `$${params.length}`; };
    for (const f of state.filters) {
      if (f.op === "eq") wheres.push(`"${f.col}" = ${pushVal(f.val)}`);
      else if (f.op === "neq") wheres.push(`"${f.col}" <> ${pushVal(f.val)}`);
      else if (f.op === "gte") wheres.push(`"${f.col}" >= ${pushVal(f.val)}`);
      else if (f.op === "lte") wheres.push(`"${f.col}" <= ${pushVal(f.val)}`);
      else if (f.op === "gt") wheres.push(`"${f.col}" > ${pushVal(f.val)}`);
      else if (f.op === "lt") wheres.push(`"${f.col}" < ${pushVal(f.val)}`);
      else if (f.op === "is") wheres.push(`"${f.col}" IS ${f.val === null ? "NULL" : "NOT NULL"}`);
      else if (f.op === "like") wheres.push(`"${f.col}" LIKE ${pushVal(f.val)}`);
      else if (f.op === "in") {
        if (!Array.isArray(f.val) || f.val.length === 0) return { data: [], error: null };
        const ph = f.val.map((x) => pushVal(x)).join(", ");
        wheres.push(`"${f.col}" IN (${ph})`);
      }
    }
    const whereSql = wheres.length ? ` WHERE ${wheres.join(" AND ")}` : "";
    try {
      if (state.kind === "insert") {
        const rowsIn = Array.isArray(state.payload) ? state.payload : [state.payload];
        const out = [];
        for (const r of rowsIn) {
          const cols = Object.keys(r);
          const vals = cols.map((c) => pushVal(r[c]));
          const q = `INSERT INTO public."${table}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${vals.join(",")}) RETURNING *`;
          const res = await db.query(q, params.splice(0, params.length));
          out.push(...res.rows);
        }
        return { data: state.single ? (out[0] ?? null) : out, error: null };
      }
      if (state.kind === "upsert") {
        const r = state.payload;
        const cols = Object.keys(r);
        const vals = cols.map((c) => pushVal(r[c]));
        const conflict = state.onConflict.split(",").map((c) => `"${c.trim()}"`).join(",");
        const sets = cols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(", ");
        await db.query(`INSERT INTO public."${table}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${vals.join(",")}) ON CONFLICT (${conflict}) DO UPDATE SET ${sets}`, params);
        return { data: null, error: null };
      }
      if (state.kind === "update") {
        const cols = Object.keys(state.payload);
        const setParams = [];
        const sets = cols.map((c) => { setParams.push(state.payload[c]); return `"${c}" = $${params.length + setParams.length}`; });
        const res = await db.query(`UPDATE public."${table}" SET ${sets.join(", ")}${whereSql} RETURNING *`, [...params, ...setParams]);
        return { data: res.rows, error: null };
      }
      if (state.kind === "delete") {
        const res = await db.query(`DELETE FROM public."${table}"${whereSql} RETURNING *`, params);
        return { data: res.rows, error: null };
      }
      // SELECT (handle simple join aliases used by generateTeacherReport)
      let sql = `SELECT * FROM public."${table}"${whereSql}`;
      if (state.limit) sql += ` LIMIT ${Number(state.limit)}`;
      const res = await db.query(sql, params);
      let rows = res.rows.map((r) => {
        const copy = { ...r };
        if (copy.date instanceof Date) copy.date = copy.date.toISOString().slice(0, 10);
        if (copy.effective_from instanceof Date) copy.effective_from = copy.effective_from.toISOString().slice(0, 10);
        if (copy.effective_to instanceof Date) copy.effective_to = copy.effective_to.toISOString().slice(0, 10);
        return copy;
      });
      if (table === "sessions" && state.cols && state.cols.includes("classes!inner")) {
        const clsMap = new Map((await db.query(`SELECT id, name FROM public.classes`)).rows.map((c) => [c.id, c]));
        const tchMap = new Map((await db.query(`SELECT id, full_name FROM public.teachers`)).rows.map((t) => [t.id, t]));
        rows = rows.map((r) => ({
          ...r,
          classes: { name: clsMap.get(r.class_id)?.name ?? "Class" },
          teachers: r.teacher_id ? { full_name: tchMap.get(r.teacher_id)?.full_name ?? "Teacher" } : null,
        }));
      }
      if (state.maybeSingle || state.single) return { data: rows[0] ?? null, error: null };
      return { data: rows, error: null };
    } catch (e) {
      return { data: null, error: { message: e.message, code: e.code } };
    }
  };

  return {
    from(table) {
      const state = { kind: "select", cols: "*", filters: [], limit: null, single: false, maybeSingle: false, payload: null, onConflict: "" };
      const chain = {
        select(cols = "*") { if (state.kind === "select") state.cols = cols; return chain; },
        insert(payload) { state.kind = "insert"; state.payload = payload; return chain; },
        upsert(payload, opts = {}) { state.kind = "upsert"; state.payload = payload; state.onConflict = opts.onConflict ?? ""; return chain; },
        update(payload) { state.kind = "update"; state.payload = payload; return chain; },
        delete() { state.kind = "delete"; return chain; },
        eq(col, val) { state.filters.push({ op: "eq", col, val }); return chain; },
        neq(col, val) { state.filters.push({ op: "neq", col, val }); return chain; },
        gte(col, val) { state.filters.push({ op: "gte", col, val }); return chain; },
        lte(col, val) { state.filters.push({ op: "lte", col, val }); return chain; },
        gt(col, val) { state.filters.push({ op: "gt", col, val }); return chain; },
        lt(col, val) { state.filters.push({ op: "lt", col, val }); return chain; },
        is(col, val) { state.filters.push({ op: "is", col, val }); return chain; },
        in(col, val) { state.filters.push({ op: "in", col, val }); return chain; },
        like(col, val) { state.filters.push({ op: "like", col, val }); return chain; },
        or() { return chain; },
        limit(n) { state.limit = n; return chain; },
        single() { state.single = true; return chain; },
        maybeSingle() { state.maybeSingle = true; return chain; },
        then(onFulfilled, onRejected) { return execQuery(table, state).then(onFulfilled, onRejected); },
      };
      return chain;
    },
    async rpc(fn, args = {}) {
      if (fn === "assert_job_lock") return { data: true, error: null };
      const res = await db.query(`SELECT public.${fn}($1, $2) r`, [args.p_job, args.p_month]);
      return { data: res.rows[0]?.r ?? null, error: null };
    },
    functions: {
      async invoke() { return { data: { ok: true }, error: null }; },
    },
  };
}

let handler = null;
globalThis.Deno = {
  env: { get: (k) => ({ SUPABASE_URL: "http://local.test", SUPABASE_SERVICE_ROLE_KEY: "svc-key" })[k] ?? "" },
  serve: (fn) => { handler = fn; },
};
globalThis.__makeSupabase = makePgliteSupabase;

const tmp = mkdtempSync(join(tmpdir(), "moved-rebuild-"));
const stubSupa = join(tmp, "supa.mjs");
const stubZod = join(tmp, "zod.mjs");
writeFileSync(stubSupa, `export const createClient = () => globalThis.__makeSupabase();`);
writeFileSync(stubZod, `
  const chain = () => { const c = { regex: () => c, uuid: () => c, optional: () => c }; return c; };
  export const z = {
    object: () => ({ parse: (v) => v ?? {}, safeParse: (v) => ({ success: true, data: v ?? {} }) }),
    string: chain,
    enum: () => chain(),
  };
`);

const bundled = await build({
  entryPoints: [resolve(repo, "supabase/functions/schedule-sessions/index.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "neutral",
  logLevel: "silent",
  plugins: [{
    name: "remote-stubs",
    setup(b) {
      b.onResolve({ filter: /^https:\/\/esm\.sh\/@supabase\/supabase-js/ }, () => ({ path: stubSupa }));
      b.onResolve({ filter: /^https:\/\/deno\.land\/x\/zod/ }, () => ({ path: stubZod }));
    },
  }],
});
const fnFile = join(tmp, "schedule-sessions.mjs");
writeFileSync(fnFile, bundled.outputFiles[0].text);
await import(pathToFileURL(fnFile).href);

async function runMorningRebuild() {
  const req = new Request("http://local.test/functions/v1/schedule-sessions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-schedule-runner-secret": "runner-secret-31dec",
    },
    body: JSON.stringify({ month: ym, classId: CLASS_ID }),
  });
  const res = await handler(req);
  return { status: res.status, body: await res.json() };
}

// Step A: Initial rebuild creates the month's Tuesday lessons
const initRun = await runMorningRebuild();
ok("initial schedule-sessions build succeeds and creates the month's Tuesday lessons",
  initRun.status === 200 && initRun.body.created >= 4, initRun.body);

const targetRow = (await db.query(
  `SELECT id, date::text AS date, start_time::text AS start_time, is_manual FROM public.sessions WHERE class_id = $1 AND date = $2`,
  [CLASS_ID, firstTue],
)).rows[0];
ok("target Tuesday lesson exists with is_manual = false", !!targetRow && targetRow.is_manual === false, targetRow);

const countBefore = (await db.query(`SELECT count(*)::int AS n FROM public.sessions WHERE class_id = $1`, [CLASS_ID])).rows[0].n;

// Step B: Move the Tuesday lesson to Wednesday 18:00-19:30 via move_session_checked
const mvPrev = (await asAdmin(`SELECT public.session_change_preview($1, 'move', $2::jsonb) p`, [
  targetRow.id, JSON.stringify({ date: movedWed, start_time: "18:00:00", end_time: "19:30:00" }),
])).rows[0].p;
await asAdmin(
  `SELECT public.move_session_checked($1, $2::date, '18:00'::time, '19:30'::time, 'Moved Tuesday class to Wednesday 18:00', $3, false, NULL, '{}'::jsonb)`,
  [targetRow.id, movedWed, mvPrev.token],
);

const afterMove = (await db.query(
  `SELECT id, date::text AS date, start_time::text AS start_time, end_time::text AS end_time, is_manual, manual_reason
     FROM public.sessions WHERE id = $1`,
  [targetRow.id],
)).rows[0];
ok("moving a lesson marks is_manual = true and records the move reason",
  afterMove.date === movedWed && afterMove.start_time === "18:00:00" && afterMove.is_manual === true && /Moved Tuesday class/.test(afterMove.manual_reason),
  afterMove);

// Step C: Run the 09:00 morning rebuild TWICE!
const rebuild1 = await runMorningRebuild();
const rebuild2 = await runMorningRebuild();

ok("morning rebuild #1 removes 0 lessons and creates 0 duplicates",
  rebuild1.status === 200 && rebuild1.body.removed === 0 && rebuild1.body.created === 0, rebuild1.body);
ok("morning rebuild #2 removes 0 lessons and creates 0 duplicates",
  rebuild2.status === 200 && rebuild2.body.removed === 0 && rebuild2.body.created === 0, rebuild2.body);

const weekLessons = (await db.query(
  `SELECT id, date::text AS date, start_time::text AS start_time, end_time::text AS end_time, is_manual
     FROM public.sessions
    WHERE class_id = $1 AND date BETWEEN $2::date AND $3::date
    ORDER BY date, start_time`,
  [CLASS_ID, firstTue, movedWed],
)).rows;
const countAfter = (await db.query(`SELECT count(*)::int AS n FROM public.sessions WHERE class_id = $1`, [CLASS_ID])).rows[0].n;

ok("after two morning rebuilds: total lessons in the month is unchanged and EXACTLY ONE lesson exists for that week, at the new time",
  countAfter === countBefore && weekLessons.length === 1 && weekLessons[0].id === targetRow.id
    && weekLessons[0].date === movedWed && weekLessons[0].start_time === "18:00:00" && weekLessons[0].is_manual === true,
  { countBefore, countAfter, weekLessons });

// ------------------------------------------------------------------------------------------------ closed days
// (20270102060000_closed_days.sql) A closed day gets no lesson; lessons already there stay until the admin cancels them;
// opening a day again brings nothing back by itself.
{
  const tue2 = `${ym}-${String(Number(firstTue.slice(-2)) + 7).padStart(2, "0")}`;
  const tue3 = `${ym}-${String(Number(firstTue.slice(-2)) + 14).padStart(2, "0")}`;
  const on = async (d) => (await db.query(`SELECT id, status::text AS status, start_time::text AS start FROM public.sessions WHERE class_id = $1 AND date = $2 ORDER BY created_at`, [CLASS_ID, d])).rows;
  const close = (d) => asAdmin(`SELECT public.closed_days_set($1, $1, 'Tết', 'Lunar New Year')`, [d]);
  const open = (d, again) => asAdmin(`SELECT public.closed_days_open($1, $1, $2)`, [d, again]);

  await db.query(`DELETE FROM public.sessions WHERE class_id = $1 AND date = $2`, [CLASS_ID, tue3]);
  await close(tue2); await close(tue3);
  const run = await runMorningRebuild();
  ok("no lesson is made on a closed day", run.status === 200 && run.body.created === 0 && (await on(tue3)).length === 0, run.body);
  ok("and the run says which it left out", run.body.closedSkipped?.length === 1 && run.body.closedSkipped[0].date === tue3, run.body.closedSkipped);
  const kept = await on(tue2);
  ok("a lesson already on a closed day is not removed", run.body.removed === 0 && kept.length === 1 && kept[0].status === "Scheduled", kept);

  const reason = `The school is closed: Lunar New Year (${tue2})`;
  const pv = (await asAdmin(`SELECT public.session_change_preview($1, 'cancel', NULL) p`, [kept[0].id])).rows[0].p;
  const done = (await asAdmin(`SELECT public.cancel_sessions_checked_bulk($1::jsonb, $2, $3, '{}'::jsonb) r`,
    [JSON.stringify([{ id: kept[0].id, token: pv.token }]), reason, randomUUID()])).rows[0].r;
  ok("the checked cancel takes the card's reason", (await on(tue2))[0].status === "Canceled", done);

  // The timetable moves to 18:00: without the closed day it would make a second lesson beside the cancelled one.
  await db.query(`UPDATE public.classes SET schedule_template = jsonb_set(schedule_template, '{weeklySlots,0,startTime}', '"18:00"') WHERE id = $1`, [CLASS_ID]);
  await runMorningRebuild();
  ok("a new class time makes no lesson on the closed day either", (await on(tue2)).length === 1 && (await on(tue3)).length === 0, await on(tue2));

  await open(tue2, false); await open(tue3, false);
  const quiet = await runMorningRebuild();
  ok("opening a day again brings no lesson back by itself", quiet.status === 200 && (await on(tue3)).length === 0 && (await on(tue2))[0].status === "Canceled", quiet.body);
  await close(tue3); await open(tue3, true);
  const again = await runMorningRebuild();
  ok("only when the admin says so are the left-out lessons made", again.body.created === 1 && (await on(tue3)).length === 1, again.body);

  await db.exec(`ALTER TABLE public.closed_days RENAME TO closed_days_gone`);
  const broken = await runMorningRebuild();
  ok("when the closed days cannot be read the run stops instead of guessing", broken.status >= 400 && !broken.body.success, broken);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
