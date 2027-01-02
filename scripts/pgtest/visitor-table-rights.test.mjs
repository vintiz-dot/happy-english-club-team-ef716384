// Visitor table list in schema public, scripts/own-server/rights.sql extension filter,
// missing-relation handling, migration cutoff split at 20270104010000, and signed-out queries and RPCs.
import { PGlite } from "@electric-sql/pglite";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const migDir = join(root, "supabase", "migrations");
const MIG_NAME = "20270104010000_visitor_table_rights.sql";
const CUTOFF_VERSION = "20270104010000";
const MIG = process.argv.slice(2).find((f) => f.endsWith(".sql"))
  ?? join(migDir, MIG_NAME);

let pass = 0;
let fail = 0;
const ok = (n, c, x = "") => {
  console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x ? " :: " + x : ""}`);
  if (c) pass++;
  else fail++;
};
const canon = (v) =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : x,
  );
const eq = (n, got, want) => {
  const g = canon(got);
  const w = canon(want);
  ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`);
};

const stripSqlComments = (sql) =>
  sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, " ");

const SQL_KEYWORDS = new Set([
  "if", "not", "exists", "only", "table", "view", "public", "temp", "temporary", "unlogged", "materialized",
  "or", "replace", "on", "to", "from", "all", "tables", "in", "schema", "sequence", "sequences", "function", "functions",
]);

function cleanPublicName(raw) {
  if (!raw) return null;
  const s = raw.replace(/"/g, "").trim();
  if (s.includes(".")) {
    const [sch, rel] = s.split(".");
    return sch.toLowerCase() === "public" ? rel.toLowerCase() : null;
  }
  return s.toLowerCase();
}

function parseRelationsFromSql(rawSql) {
  const sql = stripSqlComments(rawSql);
  const tables = new Set();
  const views = new Set();
  for (const m of sql.matchAll(/\bCREATE\s+(?:(TEMP|TEMPORARY|UNLOGGED)\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."]+)\s*(?:\(|PARTITION\s+OF|AS\b)/gi)) {
    if (m[1] && /temp/i.test(m[1])) continue;
    const name = cleanPublicName(m[2]);
    if (name && !SQL_KEYWORDS.has(name)) tables.add(name);
  }
  for (const m of sql.matchAll(/\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:(TEMP|TEMPORARY)\s+)?(?:MATERIALIZED\s+)?VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."]+)\s+(?:WITH\b|AS\b|\()/gi)) {
    if (m[1] && /temp/i.test(m[1])) continue;
    const name = cleanPublicName(m[2]);
    if (name && !SQL_KEYWORDS.has(name)) views.add(name);
  }
  for (const v of views) tables.delete(v);
  return { tables, views };
}

// Baseline tables present in types.ts that predate the migration files.
const PRE_MIGRATION_TABLES = [
  "attendance_restore_2026_07",
  "homework_submissions",
  "invoice_restore_2026_07",
];

function readTypesPublicRelations() {
  const typesSrc = readFileSync(join(root, "src", "integrations", "supabase", "types.ts"), "utf8");
  const publicIdx = typesSrc.indexOf("public: {");
  const afterPublic = typesSrc.slice(publicIdx);
  const tablesIdx = afterPublic.indexOf("Tables: {");
  const viewsIdx = afterPublic.indexOf("Views: {");
  const funcsIdx = afterPublic.indexOf("Functions: {");
  return {
    tables: [...afterPublic.slice(tablesIdx, viewsIdx).matchAll(/^\s{6}([a-zA-Z0-9_]+):\s*\{/gm)].map((m) => m[1]),
    views: [...afterPublic.slice(viewsIdx, funcsIdx).matchAll(/^\s{6}([a-zA-Z0-9_]+):\s*\{/gm)].map((m) => m[1]),
  };
}

const TYPES_RELATIONS = readTypesPublicRelations();

const REPO_MIGRATION_ENTRIES = readdirSync(migDir)
  .filter((f) => f.endsWith(".sql") && !f.includes("_visitor_table_rights.sql"))
  .sort()
  .map((file) => ({ file, sql: readFileSync(join(migDir, file), "utf8") }));

// Split public tables and views by migration file name at CUTOFF_VERSION (20270104010000):
// - migrations up to 20270104010000 must be named in 20270104010000_visitor_table_rights.sql;
// - migrations after 20270104010000 run after it and rely on default privileges (anon holds nothing).
function splitMigrationsByCutoff(entries) {
  const sorted = [...entries]
    .filter((e) => !e.file.includes("_visitor_table_rights.sql"))
    .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));

  const upToTables = new Set(PRE_MIGRATION_TABLES);
  const upToViews = new Set();
  const laterCreatedTables = new Set();
  const laterCreatedViews = new Set();
  const laterEntries = [];

  for (const entry of sorted) {
    const ver = entry.file.split("_")[0];
    const parsed = parseRelationsFromSql(entry.sql);
    if (ver <= CUTOFF_VERSION) {
      for (const t of parsed.tables) upToTables.add(t);
      for (const v of parsed.views) upToViews.add(v);
    } else {
      for (const t of parsed.tables) {
        if (!upToTables.has(t) && !upToViews.has(t)) laterCreatedTables.add(t);
      }
      for (const v of parsed.views) {
        if (!upToViews.has(v) && !upToTables.has(v)) laterCreatedViews.add(v);
      }
      laterEntries.push({
        file: entry.file,
        sql: entry.sql,
        newTables: [...parsed.tables].filter((t) => !upToTables.has(t) && !upToViews.has(t)),
        newViews: [...parsed.views].filter((v) => !upToViews.has(v) && !upToTables.has(v)),
      });
    }
  }

  // Include baseline types.ts relations unless they were introduced only in migrations after CUTOFF_VERSION.
  for (const v of TYPES_RELATIONS.views) {
    if (!laterCreatedViews.has(v)) upToViews.add(v);
  }
  for (const t of TYPES_RELATIONS.tables) {
    if (!laterCreatedTables.has(t) && !upToViews.has(t)) upToTables.add(t);
  }
  for (const v of upToViews) upToTables.delete(v);

  return {
    beforeTables: [...upToTables].sort(),
    beforeViews: [...upToViews].sort(),
    laterTables: [...laterCreatedTables].sort(),
    laterViews: [...laterCreatedViews].sort(),
    laterEntries,
  };
}

function parseMigrationStructure(rawSql) {
  const clean = stripSqlComments(rawSql);
  const doBlocks = [...clean.matchAll(/\bDO\s+(\$[A-Za-z0-9_]*\$)([\s\S]*?)\1\s*;/gi)];
  const body = doBlocks.length === 1 ? doBlocks[0][2] : "";
  const hasToRegclass = (body.match(/to_regclass\(\s*'public\.'\s*\|\|\s*quote_ident\(/gi) ?? []).length === 3;
  const hasRaiseNotice = (body.match(/\bRAISE\s+NOTICE\b/gi) ?? []).length === 3;

  const extractArray = (varName) => {
    const m = new RegExp(`\\b${varName}\\b[^;]*?:=\\s*ARRAY\\s*\\[([\\s\\S]*?)\\]\\s*;`, "i").exec(body);
    if (!m) return [];
    return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  };

  const insertOnly = extractArray("insert_only");
  const selectOnly = extractArray("select_only");
  const closedList = extractArray("closed_relations");
  const namedClosed = new Set(closedList);

  // Fallback for pre-DO-block SQL so pre-fix runs isolate which names are absent.
  if (doBlocks.length === 0) {
    for (const m of clean.matchAll(/REVOKE\s+SELECT,\s*INSERT,\s*UPDATE,\s*DELETE\s+ON\s+(?:TABLE\s+)?public\."?([a-zA-Z0-9_]+)"?\s+FROM\s+anon\s*;/gi)) {
      namedClosed.add(m[1].toLowerCase());
    }
  }

  return {
    singleDoBlock: doBlocks.length === 1,
    hasToRegclass,
    hasRaiseNotice,
    insertOnly,
    selectOnly,
    closedList,
    namedClosed,
  };
}

const INITIAL_SPLIT = splitMigrationsByCutoff(REPO_MIGRATION_ENTRIES);
const BEFORE_TABLES = INITIAL_SPLIT.beforeTables;
const BEFORE_VIEWS = INITIAL_SPLIT.beforeViews;

const VISITOR_INSERT_ONLY = ["reception_feedback", "website_signups"];
const VISITOR_SELECT_ONLY = ["site_announcements"];
const VISITOR_ALLOWED = new Set([...VISITOR_INSERT_ONLY, ...VISITOR_SELECT_ONLY]);
const FULL_REVOKE_TABLES = BEFORE_TABLES.filter((t) => !VISITOR_ALLOWED.has(t));
const PR_270_TABLES = ["closed_days", "lesson_changes", "lesson_notice_sends", "lesson_notice_settings"];

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];

await db.exec(`
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE service_role BYPASSRLS;

  CREATE SCHEMA IF NOT EXISTS extensions;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE SCHEMA IF NOT EXISTS realtime;

  CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
    $f$ SELECT COALESCE(NULLIF(current_setting('test.role_name', true), ''), current_user) $f$;

  CREATE TABLE storage.buckets (
    id text PRIMARY KEY,
    name text NOT NULL,
    public boolean NOT NULL DEFAULT false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  CREATE TABLE storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text REFERENCES storage.buckets(id),
    name text,
    owner uuid,
    created_at timestamptz DEFAULT now()
  );
  ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

  GRANT USAGE ON SCHEMA public, extensions, auth, storage TO anon, authenticated, service_role;

  -- Platform default privileges before 20270104010000_visitor_table_rights.sql.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;

  CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS
    $f$ BEGIN NEW.updated_at = now(); RETURN NEW; END $f$;

  CREATE TYPE public.app_role AS ENUM ('admin', 'teacher', 'family', 'student');
  CREATE TYPE public.session_status AS ENUM ('Scheduled', 'Held', 'Canceled');
  CREATE TYPE public.economy_tx_type AS ENUM ('convert_to_cash', 'spend_cash', 'deposit_cash');
  CREATE TYPE public.economy_tx_status AS ENUM ('pending', 'approved', 'rejected');

  CREATE TABLE public.user_roles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    UNIQUE (user_id, role)
  );
  ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;

  CREATE TABLE public.families (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL DEFAULT 'Family',
    phone text,
    email text,
    primary_user_id uuid,
    is_active boolean NOT NULL DEFAULT true,
    zalo_phone text,
    zalo_reports_off boolean NOT NULL DEFAULT false,
    updated_at timestamptz DEFAULT now()
  );
  CREATE TABLE public.teachers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid,
    full_name text NOT NULL DEFAULT 'Teacher',
    email text,
    phone text,
    is_active boolean NOT NULL DEFAULT true
  );
  CREATE TABLE public.teaching_assistants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid,
    full_name text NOT NULL DEFAULT 'Assistant',
    email text,
    phone text,
    is_active boolean NOT NULL DEFAULT true
  );
  CREATE TABLE public.profiles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name text,
    avatar_url text
  );
  CREATE TABLE public.students (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    family_id uuid REFERENCES public.families(id),
    full_name text NOT NULL,
    avatar_url text,
    is_active boolean NOT NULL DEFAULT true,
    linked_user_id uuid,
    secondary_user_id uuid,
    cash_on_hand integer NOT NULL DEFAULT 0,
    reception_video_opt_out boolean NOT NULL DEFAULT false
  );
  CREATE TABLE public.classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    default_teacher_id uuid REFERENCES public.teachers(id),
    teacher_user uuid,
    session_rate_vnd integer NOT NULL DEFAULT 210000,
    schedule_template jsonb NOT NULL DEFAULT '{"weeklySlots": []}',
    is_active boolean NOT NULL DEFAULT true,
    age_range text,
    curriculum text,
    description text,
    max_students integer,
    leaderboard_style text NOT NULL DEFAULT 'podium',
    visibility_settings jsonb DEFAULT '{"curriculum": true, "age_range": true, "description": true, "teacher_info": true}'
  );
  CREATE TABLE public.enrollments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL DEFAULT current_date,
    end_date date
  );
  CREATE TABLE public.sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    teacher_id uuid REFERENCES public.teachers(id),
    date date NOT NULL,
    start_time time NOT NULL DEFAULT '17:30',
    end_time time NOT NULL DEFAULT '19:00',
    status public.session_status NOT NULL DEFAULT 'Scheduled',
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
  );
  CREATE TABLE public.attendance (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id),
    student_id uuid NOT NULL REFERENCES public.students(id),
    status text NOT NULL DEFAULT 'Present'
  );
  CREATE TABLE public.economy_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    type public.economy_tx_type NOT NULL,
    points_impact integer NOT NULL DEFAULT 0,
    cash_impact integer NOT NULL DEFAULT 0,
    status public.economy_tx_status NOT NULL DEFAULT 'pending',
    processed_by uuid,
    note text,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
  );
  CREATE TABLE public.homeworks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    title text NOT NULL,
    body text,
    due_date date,
    created_by uuid,
    created_at timestamptz DEFAULT now(),
    submission_type text NOT NULL DEFAULT 'standard',
    video_max_seconds integer NOT NULL DEFAULT 300,
    student_ids uuid[]
  );
  CREATE FUNCTION public.homework_is_for(_student_ids uuid[], _student_id uuid) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT _student_ids IS NULL OR _student_id = ANY(_student_ids) $$;
  CREATE TABLE public.homework_submissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid REFERENCES public.homeworks(id),
    student_id uuid NOT NULL REFERENCES public.students(id),
    status text NOT NULL DEFAULT 'pending',
    grade text,
    submission_text text,
    teacher_feedback text,
    graded_at timestamptz,
    submitted_at timestamptz DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.point_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    homework_id uuid REFERENCES public.homeworks(id),
    homework_title text,
    session_id uuid,
    notes text,
    points integer NOT NULL,
    type text NOT NULL,
    date date NOT NULL,
    month text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid
  );
  CREATE TABLE public.student_points (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL,
    class_id uuid NOT NULL,
    month text NOT NULL,
    homework_points integer NOT NULL DEFAULT 0,
    participation_points integer NOT NULL DEFAULT 0,
    reading_theory_points integer NOT NULL DEFAULT 0,
    vocabulary_quiz_points integer NOT NULL DEFAULT 0,
    total_points integer GENERATED ALWAYS AS
      (homework_points + participation_points + reading_theory_points + vocabulary_quiz_points) STORED,
    updated_at timestamptz DEFAULT now(),
    UNIQUE (student_id, class_id, month)
  );
  CREATE TABLE public.lesson_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    class_part jsonb NOT NULL,
    staff_part jsonb NOT NULL DEFAULT '{}',
    photo_ids uuid[] NOT NULL DEFAULT '{}',
    review_homework_id uuid,
    approved_by uuid NOT NULL,
    approved_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.lesson_report_students (
    report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id),
    part jsonb NOT NULL,
    PRIMARY KEY (report_id, student_id)
  );
  CREATE TABLE public.lesson_report_photos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL,
    storage_path text NOT NULL
  );
  CREATE TABLE public.lesson_review_quizzes (
    homework_id uuid PRIMARY KEY REFERENCES public.homeworks(id) ON DELETE CASCADE,
    report_id uuid REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
    questions jsonb NOT NULL DEFAULT '[]',
    points integer NOT NULL DEFAULT 10,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.student_work (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid,
    storage_path text,
    is_teamwork boolean NOT NULL DEFAULT false,
    member_student_ids uuid[] NOT NULL DEFAULT '{}'
  );
  CREATE TABLE public.class_highlights (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id),
    storage_path text NOT NULL,
    title text,
    caption_vi text,
    caption_en text,
    student_ids uuid[] NOT NULL DEFAULT '{}',
    duration_seconds integer,
    status text NOT NULL DEFAULT 'pending',
    show_until date,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.lesson_monitor_child_consents (
    student_id uuid PRIMARY KEY REFERENCES public.students(id),
    status text NOT NULL CHECK (status IN ('granted', 'withdrawn'))
  );
  CREATE TABLE public.bank_info (
    id integer PRIMARY KEY DEFAULT 1,
    bank_name text,
    account_number text,
    account_name text
  );
  CREATE TABLE public.pause_windows (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    from_date date NOT NULL,
    to_date date NOT NULL
  );
  CREATE TABLE public.session_participants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id),
    participant_type text NOT NULL DEFAULT 'teacher',
    teacher_id uuid REFERENCES public.teachers(id),
    teaching_assistant_id uuid REFERENCES public.teaching_assistants(id),
    attended boolean NOT NULL DEFAULT true
  );
  CREATE TABLE public.class_teaching_assistants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    teaching_assistant_id uuid NOT NULL REFERENCES public.teaching_assistants(id)
  );
  CREATE TABLE public.student_attendance_streaks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL,
    class_id uuid NOT NULL,
    consecutive_days int NOT NULL DEFAULT 0,
    bonuses_awarded int NOT NULL DEFAULT 0
  );
  CREATE TABLE public.audit_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id uuid,
    entity text,
    operation text,
    diff jsonb,
    occurred_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.archived_leaderboards (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid,
    class_id uuid,
    month text,
    homework_points int,
    participation_points int,
    total_points int,
    rank int,
    archived_at timestamptz DEFAULT now(),
    archived_by uuid
  );
  CREATE TABLE public.monthly_leaders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid,
    month text,
    student_id uuid,
    total_points int,
    UNIQUE (class_id, month)
  );
  CREATE TABLE public.class_monitors (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL,
    student_id uuid NOT NULL
  );

  CREATE FUNCTION public.recompute_student_points(p_student uuid, p_class uuid, p_month text)
    RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
  DECLARE v_h int; v_p int; v_r int; v_v int;
  BEGIN
    SELECT COALESCE(SUM(CASE WHEN type='homework' THEN points ELSE 0 END),0),
           COALESCE(SUM(CASE WHEN type IN ('participation','adjustment','correction','early_submission') THEN points ELSE 0 END),0),
           COALESCE(SUM(CASE WHEN type='reading_theory' THEN points ELSE 0 END),0),
           COALESCE(SUM(CASE WHEN type='vocabulary_quiz' THEN points ELSE 0 END),0)
      INTO v_h, v_p, v_r, v_v FROM point_transactions
     WHERE student_id=p_student AND class_id=p_class AND to_char(date,'YYYY-MM')=p_month;
    INSERT INTO student_points (student_id,class_id,month,homework_points,participation_points,reading_theory_points,vocabulary_quiz_points)
    VALUES (p_student,p_class,p_month,v_h,v_p,v_r,v_v)
    ON CONFLICT (student_id,class_id,month) DO UPDATE SET homework_points=EXCLUDED.homework_points,
      participation_points=EXCLUDED.participation_points, reading_theory_points=EXCLUDED.reading_theory_points,
      vocabulary_quiz_points=EXCLUDED.vocabulary_quiz_points;
  END $f$;
  CREATE FUNCTION public.update_student_points_from_transaction() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
  BEGIN
    IF TG_OP IN ('UPDATE','DELETE') THEN PERFORM recompute_student_points(OLD.student_id, OLD.class_id, to_char(OLD.date,'YYYY-MM')); END IF;
    IF TG_OP IN ('INSERT','UPDATE') THEN PERFORM recompute_student_points(NEW.student_id, NEW.class_id, to_char(NEW.date,'YYYY-MM')); END IF;
    RETURN NULL;
  END $f$;
  CREATE TRIGGER trigger_update_points_from_transaction AFTER INSERT OR DELETE OR UPDATE ON public.point_transactions
    FOR EACH ROW EXECUTE FUNCTION public.update_student_points_from_transaction();

  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (
      SELECT 1 FROM public.students s
       WHERE s.id = student_id
         AND (s.linked_user_id = user_id
              OR s.secondary_user_id = user_id
              OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))
    ) $f$;
  CREATE FUNCTION public.is_family_student(_student_id uuid, _user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$ SELECT public.can_view_student(_student_id, _user_id) $f$;
  CREATE FUNCTION public.is_teacher_of_class(_user_id uuid, _class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$ SELECT false $f$;
  CREATE FUNCTION public._lesson_report_family_clean(p jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN p - 'gaps' - 'name_moments' - 'name_moments_accepted' - 'sources'
      - 'students' - 'quiz' - 'model' - 'usage' - 'staff_part' - 'evidence' ELSE NULL END $$;

  -- Column-level ACLs matching 20260711235255_c842cc29-545f-4682-a18b-3d560b26b26e.sql.
  REVOKE SELECT (email, phone) ON public.teachers FROM authenticated, anon;
  GRANT SELECT (email, phone) ON public.teachers TO service_role;
  REVOKE SELECT (email, phone) ON public.teaching_assistants FROM authenticated, anon;
  GRANT SELECT (email, phone) ON public.teaching_assistants TO service_role;
`);

// Apply the real visitor-facing feature migrations (including closed_days and parent_link_calendar from PR 270).
const VISITOR_MIGRATIONS = [
  "20251122083343_aecb5487-3603-425a-aec3-8405e6e3a2d1.sql",
  "20260210150027_9d569fcd-86a0-412e-bc6c-b1ade252a15f.sql",
  "20260312150647_ab396b50-3513-41c4-bd09-af8695c87a7d.sql",
  "20260712023825_7ddf10d6-c1de-406e-8ce7-e5a535388cfc.sql",
  "20261116090000_reception_display.sql",
  "20261117120000_leaderboard_engine.sql",
  "20261117130000_leaderboard_review_fixes.sql",
  "20261117140000_leaderboard_recheck_fixes.sql",
  "20261207180000_website_signups.sql",
  "20261208220000_website_signups_source.sql",
  "20261207200000_website_classes.sql",
  "20261209200000_zalo_lesson_reports.sql",
  "20261209230000_parent_push_alerts.sql",
  "20261210170000_parent_link_signup.sql",
  "20261210180000_zalo_bot_reports.sql",
  "20261210190000_zalo_bot_link.sql",
  "20261217004500_zalo_homework_notices.sql",
  "20261214020000_zalo_parent_reminders_and_broadcasts.sql",
  "20261231171000_zalo_one_class_first.sql",
  "20261212030000_calendar_feeds.sql",
  "20261221043000_parent_link_leaderboard.sql",
  "20261221050000_parent_report_flow_state.sql",
  "20270101020000_zalo_one_tap_connect.sql",
  "20270102050000_report_link_renewal.sql",
  "20270102060000_closed_days.sql",
  "20270102063000_report_calendar_link.sql",
];
for (const file of VISITOR_MIGRATIONS) {
  await db.exec(readFileSync(join(migDir, file), "utf8"));
}

// Create every remaining public table and view from migrations up to 20270104010000 with RLS enabled.
for (const tbl of BEFORE_TABLES) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS public."${tbl}" (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    ALTER TABLE public."${tbl}" ENABLE ROW LEVEL SECURITY;
  `);
}
for (const vw of BEFORE_VIEWS) {
  await db.exec(`
    CREATE OR REPLACE VIEW public."${vw}" WITH (security_invoker = true) AS
      SELECT id FROM public.classes WHERE false;
  `);
}
// Ensure closed_days also starts with anon SELECT so 20270104010000_visitor_table_rights.sql must revoke it
// (leaving authenticated and service_role untouched).
await db.exec(`GRANT SELECT ON public.closed_days TO anon;`);

// Seed made-up data (Ruby, Leo, Bobby, Daisy) for signed-out pages and hanoienglish.com.
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const FAMILY_ID = "22222222-2222-4222-8222-222222222222";
const CHILD_ID = "33333333-3333-4333-8333-333333333333";
const MATE_ID = "44444444-4444-4444-8444-444444444444";
const JUPITER_ID = "55555555-5555-4555-8555-555555555555";
const SUN_ID = "66666666-6666-4666-8666-666666666666";
const SESSION_ID = "77777777-7777-4777-8777-777777777777";
const REPORT_ID = "88888888-8888-4888-8888-888888888888";
const HW_ID = "99999999-9999-4999-8999-999999999999";
const CAL_TOKEN = "0123456789abcdef0123456789abcdef";

await db.exec(`
  INSERT INTO public.user_roles (user_id, role) VALUES ('${ADMIN_ID}', 'admin');
  INSERT INTO public.families (id, name, phone) VALUES ('${FAMILY_ID}', 'Ruby Family', '0900111222');
  INSERT INTO public.students (id, family_id, full_name, is_active) VALUES
    ('${CHILD_ID}', '${FAMILY_ID}', 'Ruby', true),
    ('${MATE_ID}', NULL, 'Leo', true);

  INSERT INTO public.classes (id, name, curriculum, age_range, max_students, session_rate_vnd, schedule_template, is_active) VALUES
    ('${JUPITER_ID}', 'Jupiter', 'Reach Higher 3', '8-10', 12, 210000,
      '{"weeklySlots":[{"dayOfWeek":2,"startTime":"19:30","endTime":"21:00"},{"dayOfWeek":4,"startTime":"19:30","endTime":"21:00"}]}', true),
    ('${SUN_ID}', 'Sun Class', 'IELTS', '14+', 12, 260000,
      '{"weeklySlots":[{"dayOfWeek":0,"startTime":"19:00","endTime":"21:00"}]}', true);

  INSERT INTO public.enrollments (student_id, class_id, start_date, end_date) VALUES
    ('${CHILD_ID}', '${JUPITER_ID}', current_date - 30, NULL),
    ('${MATE_ID}', '${JUPITER_ID}', current_date - 30, NULL),
    ('${MATE_ID}', '${SUN_ID}', current_date - 15, NULL);

  INSERT INTO public.sessions (id, class_id, date, start_time, end_time, status) VALUES
    ('${SESSION_ID}', '${JUPITER_ID}', current_date - 1, '19:30', '21:00', 'Held');
  INSERT INTO public.attendance (session_id, student_id, status) VALUES
    ('${SESSION_ID}', '${CHILD_ID}', 'Present'),
    ('${SESSION_ID}', '${MATE_ID}', 'Present');

  INSERT INTO public.homeworks (id, class_id, title, due_date) VALUES
    ('${HW_ID}', '${JUPITER_ID}', 'Unit 3 Practice', current_date + 3);

  INSERT INTO public.student_points (student_id, class_id, month, homework_points, participation_points) VALUES
    ('${CHILD_ID}', '${JUPITER_ID}', to_char(current_date, 'YYYY-MM'), 20, 15),
    ('${MATE_ID}', '${JUPITER_ID}', to_char(current_date, 'YYYY-MM'), 10, 20);

  INSERT INTO public.lesson_reports (id, session_id, class_id, class_part, staff_part, approved_by) VALUES
    ('${REPORT_ID}', '${SESSION_ID}', '${JUPITER_ID}',
      '{"headline_en":"Past tense story practice","headline_vi":"Luyện kể chuyện thì quá khứ"}'::jsonb,
      '{"internal_note":"staff only"}'::jsonb,
      '${ADMIN_ID}');
  INSERT INTO public.lesson_report_students (report_id, student_id, part) VALUES
    ('${REPORT_ID}', '${CHILD_ID}', '{"note_en":"Answered in full sentences.","note_vi":"Con trả lời trọn câu."}'::jsonb);

  INSERT INTO public.lesson_monitor_child_consents (student_id, status) VALUES ('${CHILD_ID}', 'granted');
  INSERT INTO public.class_highlights (class_id, session_id, storage_path, title, student_ids, duration_seconds, status) VALUES
    ('${JUPITER_ID}', '${SESSION_ID}', '${JUPITER_ID}/clip-1.mp4', 'Story retell', ARRAY['${CHILD_ID}']::uuid[], 18, 'approved');

  INSERT INTO public.site_announcements (title, body, placement, target_audience, is_active, priority, created_by) VALUES
    ('Public holiday schedule', 'Closed on New Year Day', 'before_login', 'everyone', true, 10, '${ADMIN_ID}'),
    ('Staff reminder', 'Submit registers before 22:00', 'after_login', 'teachers', true, 5, '${ADMIN_ID}');

  INSERT INTO public.calendar_feeds (token, kind, class_id, lang, created_by) VALUES
    ('${CAL_TOKEN}', 'class', '${JUPITER_ID}', 'vi', '${ADMIN_ID}');

  INSERT INTO public.zalo_bot_classes (class_id) VALUES ('${JUPITER_ID}') ON CONFLICT DO NOTHING;
  UPDATE public.zalo_bots
     SET token = '1234567890:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
         secret = 'ssssssssssssssssssssssssssssssssssssssss'
   WHERE id = 1;
`);

const REPORT_TOKEN = (await one(`SELECT public.report_parent_link_token($1) AS t`, [CHILD_ID])).t;

async function asRole(dbRole, uid, fn) {
  const nested = db.isInTransaction();
  await db.exec(nested ? "SAVEPOINT sp_as_role" : "BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true), set_config('test.role_name', $2, true)`, [uid ?? "", dbRole]);
  await db.exec(`SET LOCAL ROLE ${dbRole}`);
  try {
    const out = await fn();
    if (nested) {
      await db.exec("RESET ROLE");
      await db.query(`SELECT set_config('test.uid', '', true), set_config('test.role_name', '', true)`);
      await db.exec("RELEASE SAVEPOINT sp_as_role");
    } else {
      await db.exec("COMMIT");
    }
    return out;
  } catch (e) {
    if (nested) {
      await db.exec("ROLLBACK TO SAVEPOINT sp_as_role");
      await db.exec("RELEASE SAVEPOINT sp_as_role");
    } else {
      await db.exec("ROLLBACK");
    }
    throw e;
  }
}
const tryAsRole = async (dbRole, uid, fn) => {
  try {
    await asRole(dbRole, uid, fn);
    return null;
  } catch (e) {
    return e.message;
  }
};

const safeAsRole = async (dbRole, uid, fn) => {
  try {
    return await asRole(dbRole, uid, fn);
  } catch (e) {
    return { __error: e.message };
  }
};

// Snapshot signed-out visitor reads and RPCs (deterministic fields compared before vs after).
async function runVisitorReads(tag) {
  const endpoint = `https://fcm.googleapis.com/fcm/send/visitor-endpoint-${tag}`;
  const askSecret = tag === "before" ? "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" : "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

  const websiteClasses = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT * FROM public.website_classes() ORDER BY name`)).rows,
  );
  const announcements = await safeAsRole("anon", null, async () =>
    (await db.query(
      `SELECT title, body, placement, target_audience
         FROM public.site_announcements
        WHERE is_active = true
        ORDER BY priority DESC`,
    )).rows,
  );
  const summary = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_link_summary($1) AS j`, [REPORT_TOKEN])).rows[0].j,
  );
  const child = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT * FROM public.parent_link_child($1)`, [REPORT_TOKEN])).rows,
  );
  const reportState = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_link_report_state($1) AS j`, [REPORT_TOKEN])).rows[0].j,
  );
  const reports = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT * FROM public.lesson_reports_by_parent_link($1)`, [REPORT_TOKEN])).rows,
  );
  const clips = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT * FROM public.lesson_report_clips_by_link($1, $2::uuid[])`, [REPORT_TOKEN, [REPORT_ID]])).rows,
  );
  const linkClasses = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT * FROM public.parent_link_classes($1)`, [REPORT_TOKEN])).rows,
  );
  const linkBoard = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_link_leaderboard($1, $2, 'month', current_date, 'overall') AS j`, [REPORT_TOKEN, JUPITER_ID])).rows[0].j,
  );
  const childCalToken = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_link_calendar($1) AS t`, [REPORT_TOKEN])).rows[0].t,
  );
  const endpointOk = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_push_endpoint_ok($1) AS ok`, [endpoint])).rows[0].ok,
  );
  const pushSub = await safeAsRole("anon", null, async () =>
    (await db.query(
      `SELECT public.parent_push_subscribe($1, $2, 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', 'tBHItJI5svbpez7KI4CCXg', 'Phone') AS ok`,
      [REPORT_TOKEN, endpoint],
    )).rows[0].ok,
  );
  const seen = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_link_seen($1, $2) AS j`, [REPORT_TOKEN, endpoint])).rows[0].j,
  );
  const pushUnsub = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_push_unsubscribe($1, $2) AS ok`, [REPORT_TOKEN, endpoint])).rows[0].ok,
  );
  const zaloStatus = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT (public.parent_link_zalo($1)) - 'code' AS j`, [REPORT_TOKEN])).rows[0].j,
  );
  const zaloAsk = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_zalo_ask($1, $2) AS ok`, [REPORT_TOKEN, askSecret])).rows[0].ok,
  );
  const zaloFinishInvalid = await safeAsRole("anon", null, async () =>
    (await db.query(`SELECT public.parent_zalo_finish($1, 'cccccccccccccccccccccccccccccccc') AS j`, [askSecret])).rows[0].j,
  );
  const calFeed = await safeAsRole("service_role", null, async () => {
    const r = (await db.query(`SELECT public.calendar_feed_read($1, false) AS j`, [CAL_TOKEN])).rows[0].j;
    return { ok: r.ok, kind: r.kind, name: r.name, events: r.events?.length ?? 0 };
  });

  return {
    websiteClasses,
    announcements,
    summary: { ok: summary.ok, student_name: summary.student_name },
    child,
    reportState: {
      ok: reportState.ok,
      student_name: reportState.student_name,
      homework_count: reportState.homework_statuses?.length ?? 0,
    },
    reports,
    clips,
    linkClasses,
    linkBoardRows: (linkBoard?.rows ?? []).map((r) => ({ full_name: r.full_name, total: r.total, rank: r.rank })),
    childCalTokenValid: /^[0-9a-f]{32}$/.test(String(childCalToken ?? "")),
    endpointOk,
    pushSub,
    seenOk: seen?.ok,
    pushUnsub,
    zaloStatus: { ok: zaloStatus?.ok, bot_on: zaloStatus?.bot_on, linked: zaloStatus?.linked },
    zaloAsk,
    zaloFinishInvalid,
    calFeed,
  };
}

// Snapshot every privilege of a role across tables, views, columns, sequences, and functions in public.
async function snapshotRoleRights(roleName) {
  const rows = await q(
    `
    SELECT item FROM (
      SELECT 'table:' || c.relname || ':' || p AS item
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
       WHERE n.nspname = 'public' AND c.relkind IN ('r','v','m','p')
         AND has_table_privilege($1, c.oid, p)
      UNION ALL
      SELECT 'column:' || c.relname || '.' || a.attname || ':' || p AS item
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid
        CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) p
       WHERE n.nspname = 'public' AND c.relkind IN ('r','v','m','p')
         AND a.attnum > 0 AND NOT a.attisdropped
         AND has_column_privilege($1, c.oid, a.attnum, p)
      UNION ALL
      SELECT 'sequence:' || c.relname || ':' || p AS item
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN unnest(ARRAY['USAGE','SELECT','UPDATE']) p
       WHERE n.nspname = 'public' AND c.relkind = 'S'
         AND has_sequence_privilege($1, c.oid, p)
      UNION ALL
      SELECT 'function:' || p.oid::regprocedure::text || ':EXECUTE' AS item
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND has_function_privilege($1, p.oid, 'EXECUTE')
    ) all_rights
    ORDER BY item COLLATE "C"
    `,
    [roleName],
  );
  return rows.map((r) => r.item);
}

async function snapshotAllRoles() {
  return {
    anon: await snapshotRoleRights("anon"),
    authenticated: await snapshotRoleRights("authenticated"),
    service_role: await snapshotRoleRights("service_role"),
  };
}

console.log("=== Part A: scripts/own-server/rights.sql pg_depend classid filter ===");
{
  const rightsSql = readFileSync(join(root, "scripts", "own-server", "rights.sql"), "utf8");
  ok(
    "rights.sql filters pg_depend with d.classid = 'pg_proc'::regclass",
    /pg_depend\s+d\s+WHERE\s+d\.classid\s*=\s*'pg_proc'::regclass\s+AND\s+d\.objid\s*=\s*p\.oid\s+AND\s+d\.deptype\s*=\s*'e'/.test(rightsSql),
  );
  await db.exec(`SET search_path = public, extensions`);
  const beforeLines = (await q(rightsSql)).map((r) => r.line);
  const sampleFn = await one(
    `SELECT p.oid::int AS oid
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'website_classes'
      LIMIT 1`,
  );
  await q(
    `INSERT INTO pg_depend (classid, objid, objsubid, refclassid, refobjid, refobjsubid, deptype)
     VALUES ('pg_class'::regclass, $1::oid, 0, 'pg_extension'::regclass, 999999::oid, 0, 'e')`,
    [sampleFn.oid],
  );
  try {
    const afterLines = (await q(rightsSql)).map((r) => r.line);
    eq("a pg_depend row with the same objid and another classid leaves rights.sql unchanged", afterLines, beforeLines);
  } finally {
    await q(
      `DELETE FROM pg_depend
        WHERE classid = 'pg_class'::regclass AND objid = $1::oid AND refobjid = 999999::oid AND deptype = 'e'`,
      [sampleFn.oid],
    );
  }
}

// Capture pre-migration visitor outputs and authenticated / service_role rights snapshots.
const visitorBefore = await runVisitorReads("before");
const authRightsBefore = await snapshotRoleRights("authenticated");
const serviceRightsBefore = await snapshotRoleRights("service_role");

ok(
  "before: hanoienglish.com camp INSERT into website_signups succeeds as anon",
  (await tryAsRole("anon", null, () =>
    db.query(
      `INSERT INTO public.website_signups
         (kind, camp_year, parent_name, phone, email, contact_by, children, returning_family, message, lang, page)
       VALUES
         ('camp', 2027, 'Bobby Parent', '0975 111 222', 'bobby@example.com', 'zalo',
          '[{"name":"Bobby","grade":"3"}]', false, 'morning group', 'vi', '/summer-camp.html')`,
    ),
  )) === null,
);
ok(
  "before: reception QR feedback INSERT into reception_feedback succeeds as anon",
  (await tryAsRole("anon", null, () =>
    db.query(
      `INSERT INTO public.reception_feedback (name, relation, rating, message, may_show)
       VALUES ('Daisy Parent', 'parent', 5, 'Helpful lesson update', true)`,
    ),
  )) === null,
);

console.log(`=== Migration ${MIG_NAME} and Fix 1 (missing relations + idempotency) ===`);
const hasMigrationFile = existsSync(MIG);
ok(`migration file ${MIG_NAME} exists`, hasMigrationFile, hasMigrationFile ? "" : `missing ${MIG}`);
const migSql = hasMigrationFile ? readFileSync(MIG, "utf8") : "";
const parsedMig = parseMigrationStructure(migSql);

ok(
  "migration uses one DO block with to_regclass('public.' || quote_ident(name)) and RAISE NOTICE for full and partial lists",
  parsedMig.singleDoBlock &&
    parsedMig.hasToRegclass &&
    parsedMig.hasRaiseNotice &&
    canon([...parsedMig.insertOnly].sort()) === canon([...VISITOR_INSERT_ONLY].sort()) &&
    canon([...parsedMig.selectOnly].sort()) === canon([...VISITOR_SELECT_ONLY].sort()),
);

// Fix 1 test: drop two listed tables and one listed view before running the migration;
// it still runs, emits RAISE NOTICE naming the missing relations, closes all others, and running it twice changes nothing.
{
  const collectNotice = (arr) => (n) => {
    if (n?.severity === "NOTICE") arr.push(String(n.message ?? ""));
  };
  const hasNotPresentNotice = (arr, name) =>
    arr.some((msg) => msg.includes(name) && /not present/i.test(msg));

  const dropped = ["attendance_restore_2026_07", "invoice_restore_2026_07", "v_projected_base"];
  await db.exec("BEGIN");
  try {
    await db.exec(`
      DROP TABLE public.attendance_restore_2026_07, public.invoice_restore_2026_07;
      DROP VIEW public.v_projected_base;
    `);
    const notices1 = [];
    let missingRunErr = hasMigrationFile ? null : `missing ${MIG}`;
    if (hasMigrationFile) {
      await db.exec("SAVEPOINT sp_fix1_run1");
      try {
        await db.exec(migSql, { onNotice: collectNotice(notices1) });
        await db.exec("RELEASE SAVEPOINT sp_fix1_run1");
      } catch (e) {
        missingRunErr = e.message;
        await db.exec("ROLLBACK TO SAVEPOINT sp_fix1_run1");
        await db.exec("RELEASE SAVEPOINT sp_fix1_run1");
      }
    }
    ok(
      "Fix 1: migration runs cleanly when two listed tables and one view are dropped beforehand",
      missingRunErr === null,
      missingRunErr ?? "",
    );
    const noticedMissing = dropped.filter((name) => hasNotPresentNotice(notices1, name));
    eq("Fix 1: RAISE NOTICE names each missing table and view", noticedMissing, dropped);

    const remainingOpen = await q(
      `
      SELECT c.relname, p
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) p
       WHERE n.nspname = 'public'
         AND c.relkind IN ('r','v','m','p')
         AND c.relname <> ALL($1::text[])
         AND (has_table_privilege('anon', c.oid, p)
              OR (p IN ('SELECT','INSERT','UPDATE') AND has_any_column_privilege('anon', c.oid, p)))
       ORDER BY c.relname, p
      `,
      [[...VISITOR_ALLOWED]],
    );
    eq(
      "Fix 1: all other non-visitor tables and views are closed when two tables and one view are missing",
      remainingOpen,
      [],
    );

    const snapRun1 = await snapshotAllRoles();
    const notices2 = [];
    let secondMissingErr = hasMigrationFile ? null : `missing ${MIG}`;
    if (hasMigrationFile) {
      await db.exec("SAVEPOINT sp_fix1_run2");
      try {
        await db.exec(migSql, { onNotice: collectNotice(notices2) });
        await db.exec("RELEASE SAVEPOINT sp_fix1_run2");
      } catch (e) {
        secondMissingErr = e.message;
        await db.exec("ROLLBACK TO SAVEPOINT sp_fix1_run2");
        await db.exec("RELEASE SAVEPOINT sp_fix1_run2");
      }
    }
    const snapRun2 = await snapshotAllRoles();
    ok(
      "Fix 1: running the migration twice with missing relations changes nothing",
      secondMissingErr === null &&
        canon(snapRun2) === canon(snapRun1) &&
        dropped.every((name) => hasNotPresentNotice(notices2, name)),
      secondMissingErr ?? "privilege snapshot or notice changed on second run",
    );

    // Also check missing partial visitor tables (both insert_only and select_only) raise NOTICE and do not stop the update.
    await db.exec(`DROP TABLE public.reception_feedback, public.site_announcements CASCADE;`);
    const noticesPartial = [];
    let partialMissingErr = hasMigrationFile ? null : `missing ${MIG}`;
    if (hasMigrationFile) {
      await db.exec("SAVEPOINT sp_fix1_partial");
      try {
        await db.exec(migSql, { onNotice: collectNotice(noticesPartial) });
        await db.exec("RELEASE SAVEPOINT sp_fix1_partial");
      } catch (e) {
        partialMissingErr = e.message;
        await db.exec("ROLLBACK TO SAVEPOINT sp_fix1_partial");
        await db.exec("RELEASE SAVEPOINT sp_fix1_partial");
      }
    }
    ok(
      "Fix 1: a missing partial visitor table also raises NOTICE and does not stop the migration",
      partialMissingErr === null &&
        hasNotPresentNotice(noticesPartial, "reception_feedback") &&
        hasNotPresentNotice(noticesPartial, "site_announcements"),
      partialMissingErr ?? `notices=${JSON.stringify(noticesPartial)}`,
    );
  } finally {
    await db.exec("ROLLBACK");
  }
}

// Now apply the migration on the full schema and verify running it twice changes nothing.
{
  let firstErr = hasMigrationFile ? null : `missing ${MIG}`;
  let secondErr = hasMigrationFile ? null : `missing ${MIG}`;
  if (hasMigrationFile) {
    try { await db.exec(migSql); } catch (e) { firstErr = e.message; }
  }
  const afterFirst = await snapshotAllRoles();
  if (hasMigrationFile) {
    try { await db.exec(migSql); } catch (e) { secondErr = e.message; }
  }
  const afterSecond = await snapshotAllRoles();
  ok("migration applies cleanly on full schema", firstErr === null, firstErr ?? "");
  ok(
    "running the migration twice on full schema changes nothing",
    secondErr === null && canon(afterSecond) === canon(afterFirst),
    secondErr ?? "privilege snapshot changed on second run",
  );
}

console.log("=== Parts B & C: signed-out pages and hanoienglish.com draw the same before and after ===");
const visitorAfter = await runVisitorReads("after");
eq("hanoienglish.com website_classes() returns identical rows before and after", visitorAfter.websiteClasses, visitorBefore.websiteClasses);
eq("signed-out site_announcements query returns identical public rows before and after", visitorAfter.announcements, visitorBefore.announcements);
eq("/r/:token parent_link_summary identical before and after", visitorAfter.summary, visitorBefore.summary);
eq("/r/:token parent_link_child identical before and after", visitorAfter.child, visitorBefore.child);
eq("/r/:token parent_link_report_state identical before and after", visitorAfter.reportState, visitorBefore.reportState);
eq("/r/:token lesson_reports_by_parent_link identical before and after", visitorAfter.reports, visitorBefore.reports);
eq("/r/:token lesson_report_clips_by_link identical before and after", visitorAfter.clips, visitorBefore.clips);
eq("/r/:token parent_link_classes identical before and after", visitorAfter.linkClasses, visitorBefore.linkClasses);
eq("/r/:token parent_link_leaderboard identical before and after", visitorAfter.linkBoardRows, visitorBefore.linkBoardRows);
eq("/r/:token parent_link_calendar works identically before and after", visitorAfter.childCalTokenValid, visitorBefore.childCalTokenValid);
eq("/r/:token push & visit & Zalo RPCs identical before and after", {
  endpointOk: visitorAfter.endpointOk,
  pushSub: visitorAfter.pushSub,
  seenOk: visitorAfter.seenOk,
  pushUnsub: visitorAfter.pushUnsub,
  zaloStatus: visitorAfter.zaloStatus,
  zaloAsk: visitorAfter.zaloAsk,
  zaloFinishInvalid: visitorAfter.zaloFinishInvalid,
}, {
  endpointOk: visitorBefore.endpointOk,
  pushSub: visitorBefore.pushSub,
  seenOk: visitorBefore.seenOk,
  pushUnsub: visitorBefore.pushUnsub,
  zaloStatus: visitorBefore.zaloStatus,
  zaloAsk: visitorBefore.zaloAsk,
  zaloFinishInvalid: visitorBefore.zaloFinishInvalid,
});
eq("/cal/:token calendar_feed_read identical before and after", visitorAfter.calFeed, visitorBefore.calFeed);

ok(
  "after: hanoienglish.com camp INSERT into website_signups succeeds as anon",
  (await tryAsRole("anon", null, () =>
    db.query(
      `INSERT INTO public.website_signups
         (kind, camp_year, parent_name, phone, email, contact_by, children, returning_family, message, lang, page)
       VALUES
         ('camp', 2027, 'Leo Parent', '0975 333 444', 'leo@example.com', 'zalo',
          '[{"name":"Leo","grade":"4"}]', true, 'sibling', 'vi', '/summer-camp.html')`,
    ),
  )) === null,
);
ok(
  "after: hanoienglish.com trial enquiry INSERT into website_signups succeeds as anon",
  (await tryAsRole("anon", null, () =>
    db.query(
      `INSERT INTO public.website_signups (kind, parent_name, phone, program, children, lang, page)
       VALUES ('enquiry', 'Ruby Parent', '+84 912 555 666', 'Primary English', '[{"name":"Ruby","grade":"2"}]', 'en', '/index.html')`,
    ),
  )) === null,
);
ok(
  "after: /feedback INSERT into reception_feedback succeeds as anon",
  (await tryAsRole("anon", null, () =>
    db.query(
      `INSERT INTO public.reception_feedback (name, relation, rating, message, may_show)
       VALUES ('Bobby Parent', 'parent', 5, 'Friendly reception team', true)`,
    ),
  )) === null,
);

console.log("=== Part B.2 & Fix 2: anon refused on every revoked table and view up to 20270104010000 ===");
{
  const missingPr270 = PR_270_TABLES.filter((t) => !parsedMig.namedClosed.has(t));
  eq(
    "Fix 2: all four PR 270 tables (closed_days, lesson_changes, lesson_notice_sends, lesson_notice_settings) are named",
    missingPr270,
    [],
  );

  const missingNamed = [...FULL_REVOKE_TABLES, ...BEFORE_VIEWS].filter((rel) => !parsedMig.namedClosed.has(rel));
  eq(
    `every non-visitor table and view from migrations up to ${CUTOFF_VERSION} is named one by one`,
    missingNamed,
    [],
  );

  const stillGranted = await q(
    `
    SELECT c.relname, p
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) p
     WHERE n.nspname = 'public'
       AND c.relkind IN ('r','v','m','p')
       AND c.relname <> ALL($1::text[])
       AND (has_table_privilege('anon', c.oid, p)
            OR (p IN ('SELECT','INSERT','UPDATE') AND has_any_column_privilege('anon', c.oid, p)))
     ORDER BY c.relname, p
    `,
    [[...VISITOR_ALLOWED]],
  );
  eq("zero SELECT/INSERT/UPDATE/DELETE privileges remain for anon on non-visitor tables and views", stillGranted, []);

  const notPermissionDenied = [];
  for (const rel of [...FULL_REVOKE_TABLES, ...BEFORE_VIEWS]) {
    const err = await tryAsRole("anon", null, () => db.query(`SELECT 1 FROM public."${rel}" LIMIT 1`));
    if (!err || !/permission denied/i.test(err)) {
      notPermissionDenied.push(`${rel}: ${err ?? "allowed"}`);
    }
  }
  eq(
    `anon SELECT is refused with permission denied on every revoked table and view (${FULL_REVOKE_TABLES.length + BEFORE_VIEWS.length})`,
    notPermissionDenied,
    [],
  );

  // Explicit checks on the 3 visitor-used tables' disallowed operations.
  for (const tbl of VISITOR_INSERT_ONLY) {
    const privs = await one(
      `SELECT has_table_privilege('anon', $1, 'SELECT') AS s,
              has_table_privilege('anon', $1, 'INSERT') AS i,
              has_table_privilege('anon', $1, 'UPDATE') AS u,
              has_table_privilege('anon', $1, 'DELETE') AS d`,
      [`public.${tbl}`],
    );
    eq(`${tbl} keeps INSERT only for anon`, privs, { s: false, i: true, u: false, d: false });
    ok(
      `${tbl} refuses anon SELECT with permission denied`,
      /permission denied/i.test((await tryAsRole("anon", null, () => db.query(`SELECT 1 FROM public."${tbl}" LIMIT 1`))) ?? ""),
    );
    ok(
      `${tbl} refuses anon UPDATE with permission denied`,
      /permission denied/i.test((await tryAsRole("anon", null, () => db.query(`UPDATE public."${tbl}" SET created_at = now()`))) ?? ""),
    );
    ok(
      `${tbl} refuses anon DELETE with permission denied`,
      /permission denied/i.test((await tryAsRole("anon", null, () => db.query(`DELETE FROM public."${tbl}"`))) ?? ""),
    );
  }

  for (const tbl of VISITOR_SELECT_ONLY) {
    const privs = await one(
      `SELECT has_table_privilege('anon', $1, 'SELECT') AS s,
              has_table_privilege('anon', $1, 'INSERT') AS i,
              has_table_privilege('anon', $1, 'UPDATE') AS u,
              has_table_privilege('anon', $1, 'DELETE') AS d`,
      [`public.${tbl}`],
    );
    eq(`${tbl} keeps SELECT only for anon`, privs, { s: true, i: false, u: false, d: false });
    ok(
      `${tbl} refuses anon INSERT with permission denied`,
      /permission denied/i.test(
        (await tryAsRole("anon", null, () =>
          db.query(`INSERT INTO public."${tbl}" (title, created_by) VALUES ('x', '${ADMIN_ID}')`),
        )) ?? "",
      ),
    );
    ok(
      `${tbl} refuses anon UPDATE with permission denied`,
      /permission denied/i.test((await tryAsRole("anon", null, () => db.query(`UPDATE public."${tbl}" SET is_active = false`))) ?? ""),
    );
    ok(
      `${tbl} refuses anon DELETE with permission denied`,
      /permission denied/i.test((await tryAsRole("anon", null, () => db.query(`DELETE FROM public."${tbl}"`))) ?? ""),
    );
  }
}

console.log("=== Part B.2: authenticated and service_role rights unchanged ===");
{
  const authRightsAfter = await snapshotRoleRights("authenticated");
  const serviceRightsAfter = await snapshotRoleRights("service_role");
  const authOnlyBefore = authRightsBefore.filter((x) => !authRightsAfter.includes(x));
  const authOnlyAfter = authRightsAfter.filter((x) => !authRightsBefore.includes(x));
  const svcOnlyBefore = serviceRightsBefore.filter((x) => !serviceRightsAfter.includes(x));
  const svcOnlyAfter = serviceRightsAfter.filter((x) => !serviceRightsBefore.includes(x));
  eq("authenticated full privilege list is identical before and after", { lost: authOnlyBefore, gained: authOnlyAfter }, { lost: [], gained: [] });
  eq("service_role full privilege list is identical before and after", { lost: svcOnlyBefore, gained: svcOnlyAfter }, { lost: [], gained: [] });
}

console.log(`=== Part B.2 & Fix 3: default privileges and migrations after ${CUTOFF_VERSION} ===`);
async function auditMigrationSet(extraMigrations = []) {
  const split = splitMigrationsByCutoff([...REPO_MIGRATION_ENTRIES, ...extraMigrations]);
  const beforeFullRevoke = split.beforeTables.filter((t) => !VISITOR_ALLOWED.has(t));
  const missingNamed = [...beforeFullRevoke, ...split.beforeViews].filter((rel) => !parsedMig.namedClosed.has(rel));

  for (const entry of split.laterEntries) {
    await db.exec("SAVEPOINT sp_later_mig");
    try {
      await db.exec(entry.sql);
      await db.exec("RELEASE SAVEPOINT sp_later_mig");
    } catch {
      await db.exec("ROLLBACK TO SAVEPOINT sp_later_mig");
      await db.exec("RELEASE SAVEPOINT sp_later_mig");
      for (const tbl of entry.newTables) {
        await db.exec(`
          CREATE TABLE IF NOT EXISTS public."${tbl}" (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
          ALTER TABLE public."${tbl}" ENABLE ROW LEVEL SECURITY;
        `);
      }
      for (const vw of entry.newViews) {
        await db.exec(`
          CREATE OR REPLACE VIEW public."${vw}" WITH (security_invoker = true) AS
            SELECT id FROM public.classes WHERE false;
        `);
      }
      const cleanLater = stripSqlComments(entry.sql);
      for (const stmt of cleanLater.split(";")) {
        if (/^\s*(?:GRANT|REVOKE|ALTER\s+DEFAULT\s+PRIVILEGES)\b/i.test(stmt)) {
          try { await db.exec(stmt + ";"); } catch { /* unrelated object signature */ }
        }
      }
    }
  }

  const laterRelations = [...split.laterTables, ...split.laterViews].filter((r) => !VISITOR_ALLOWED.has(r));
  const openRows = laterRelations.length === 0
    ? []
    : await q(
      `
      SELECT DISTINCT c.relname
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
       WHERE n.nspname = 'public'
         AND c.relkind IN ('r','v','m','p')
         AND c.relname = ANY($1::text[])
         AND (has_table_privilege('anon', c.oid, p)
              OR (p IN ('SELECT','INSERT','UPDATE','REFERENCES') AND has_any_column_privilege('anon', c.oid, p)))
       ORDER BY c.relname
      `,
      [laterRelations],
    );
  const anonOpenTables = openRows.map((r) => r.relname);

  return {
    ok: missingNamed.length === 0 && anonOpenTables.length === 0,
    missingNamed,
    anonOpenTables,
  };
}

// 1. Audit any real migrations after 20270104010000 currently in supabase/migrations/.
{
  const realLater = await auditMigrationSet([]);
  eq(
    `any real migrations after ${CUTOFF_VERSION} leave anon with zero table privileges without being named`,
    realLater,
    { ok: true, missingNamed: [], anonOpenTables: [] },
  );
}

// 2. Default privileges directly on a new table and view created after the migration.
{
  await db.exec("BEGIN");
  try {
    await db.exec(`
      CREATE TABLE public.after_tidy_sample_table (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        note text
      );
      ALTER TABLE public.after_tidy_sample_table ENABLE ROW LEVEL SECURITY;
      CREATE VIEW public.after_tidy_sample_view WITH (security_invoker = true) AS
        SELECT id, note FROM public.after_tidy_sample_table;
    `);
    const newAnonPrivs = await q(
      `SELECT c, p
         FROM unnest(ARRAY['public.after_tidy_sample_table', 'public.after_tidy_sample_view']) c
         CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
        WHERE has_table_privilege('anon', c, p)
        ORDER BY c, p`,
    );
    eq("a new table and view created after the migration give anon zero privileges", newAnonPrivs, []);
    ok(
      "anon SELECT on the new table is refused with permission denied",
      /permission denied/i.test(
        (await tryAsRole("anon", null, () => db.query(`SELECT 1 FROM public.after_tidy_sample_table`))) ?? "",
      ),
    );
    const newAuthService = await one(
      `SELECT has_table_privilege('authenticated', 'public.after_tidy_sample_table', 'SELECT') AS auth_sel,
              has_table_privilege('service_role', 'public.after_tidy_sample_table', 'SELECT') AS svc_sel`,
    );
    eq("authenticated and service_role default privileges on new tables remain unchanged", newAuthService, {
      auth_sel: true,
      svc_sel: true,
    });
  } finally {
    await db.exec("ROLLBACK");
  }
}

// 3. Fix 3 test: a made-up later migration (> 20270104010000) with a new table passes without being named;
//    the same file with GRANT SELECT ... TO anon fails and names the table.
{
  const LATER_FILE = "20270105090000_sample_future_notes.sql";
  const LATER_TABLE = "sample_future_notes";
  const baseLaterSql = `
    CREATE TABLE public.${LATER_TABLE} (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      note text NOT NULL DEFAULT ''
    );
    ALTER TABLE public.${LATER_TABLE} ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.${LATER_TABLE} TO authenticated;
    GRANT ALL ON public.${LATER_TABLE} TO service_role;
  `;

  await db.exec("BEGIN");
  try {
    const cleanRes = await auditMigrationSet([{ file: LATER_FILE, sql: baseLaterSql }]);
    const anonSelErr = await tryAsRole("anon", null, () => db.query(`SELECT 1 FROM public.${LATER_TABLE}`));
    ok(
      "Fix 3: made-up later migration (> 20270104010000) with a new table passes without being named in the migration",
      !parsedMig.namedClosed.has(LATER_TABLE) &&
        cleanRes.ok &&
        /permission denied/i.test(anonSelErr ?? ""),
      `res=${canon(cleanRes)}, err=${anonSelErr}`,
    );
  } finally {
    await db.exec("ROLLBACK");
  }

  await db.exec("BEGIN");
  try {
    const openLaterSql = `${baseLaterSql}\nGRANT SELECT ON public.${LATER_TABLE} TO anon;\n`;
    const badRes = await auditMigrationSet([{ file: LATER_FILE, sql: openLaterSql }]);
    ok(
      "Fix 3: the same made-up later migration with GRANT SELECT ... TO anon fails and names the table",
      badRes.ok === false && canon(badRes.anonOpenTables) === canon([LATER_TABLE]),
      `got ${canon(badRes)}`,
    );
  } finally {
    await db.exec("ROLLBACK");
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
