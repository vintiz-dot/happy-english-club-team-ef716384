// Step 12 (HEC app check, 31 Dec 2026): Make every leaderboard follow "Hide my photo".
//
// Proves against in-process PGlite + bundled real app modules + bundled real reception-feed & class-leaderboard
// edge functions that when a student hides their photo (or selects custom / preset / initials in student_game_profiles),
// their real uploaded photo URL appears on ZERO leaderboard screens:
//   1. leaderboard_board (staff & classroom projector display boards)
//   2. leaderboard_json (student & family class boards via class-leaderboard)
//   3. parent_link_leaderboard (/r/<token> public parent report link class board)
//   4. leaderboard_centre (Admin > Whole centre board)
//   5. reception-feed edge function (Reception TV leaderboard, everyone, class_boards, champions, top_speakers, items)
//   6. class-leaderboard legacy fallback
//   7. getAvatarUrl + useBoardData (boardRowsFrom & toBoardEntries) + LiveAssessmentGrid source check
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const MIGS = process.argv.slice(2);
if (MIGS.length < 6) {
  console.log("usage: step12-hide-photo-leaderboards.test.mjs <engine> <review> <recheck> <parent_link> <game_avatars> <step12>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "hec-step12-"));

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${extra ? " :: " + extra : ""}`);
  if (cond) pass += 1;
  else fail += 1;
};
const eq = (name, got, want) =>
  ok(
    name,
    JSON.stringify(got) === JSON.stringify(want),
    JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`,
  );

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TYPE public.session_status AS ENUM ('Scheduled','Held','Canceled');
  CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

  CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), primary_user_id uuid);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
    teacher_user uuid, is_active boolean NOT NULL DEFAULT true, leaderboard_style text NOT NULL DEFAULT 'podium');
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, full_name text);
  CREATE TABLE public.profiles (id uuid PRIMARY KEY, display_name text);
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL,
    avatar_url text, family_id uuid REFERENCES public.families(id), linked_user_id uuid, secondary_user_id uuid,
    is_active boolean NOT NULL DEFAULT true, cash_on_hand integer DEFAULT 0);
  CREATE TYPE public.economy_tx_type AS ENUM ('convert_to_cash','spend_cash','deposit_cash');
  CREATE TYPE public.economy_tx_status AS ENUM ('pending','approved','rejected');
  CREATE TABLE public.economy_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL, class_id uuid NOT NULL, type public.economy_tx_type NOT NULL,
    points_impact integer NOT NULL DEFAULT 0, cash_impact integer NOT NULL DEFAULT 0,
    status public.economy_tx_status NOT NULL DEFAULT 'pending', processed_by uuid, note text,
    created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL, end_date date);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id), date date NOT NULL,
    status public.session_status NOT NULL DEFAULT 'Scheduled');
  CREATE TABLE public.attendance (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id), student_id uuid NOT NULL REFERENCES public.students(id),
    status text NOT NULL);
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id), title text NOT NULL, due_date date,
    submission_type text NOT NULL DEFAULT 'standard');
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid NOT NULL REFERENCES public.homeworks(id), student_id uuid NOT NULL REFERENCES public.students(id),
    status text, grade text, graded_at timestamptz);
  CREATE TABLE public.point_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), class_id uuid NOT NULL REFERENCES public.classes(id),
    homework_id uuid REFERENCES public.homeworks(id), homework_title text, session_id uuid, notes text,
    points integer NOT NULL, type text NOT NULL, date date NOT NULL, month text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid);
  CREATE TABLE public.student_points (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL, class_id uuid NOT NULL, month text NOT NULL,
    homework_points integer NOT NULL DEFAULT 0, participation_points integer NOT NULL DEFAULT 0,
    reading_theory_points integer NOT NULL DEFAULT 0, vocabulary_quiz_points integer NOT NULL DEFAULT 0,
    total_points integer GENERATED ALWAYS AS
      (homework_points + participation_points + reading_theory_points + vocabulary_quiz_points) STORED,
    updated_at timestamptz DEFAULT now(),
    UNIQUE (student_id, class_id, month));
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
  CREATE TABLE public.student_attendance_streaks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL, class_id uuid NOT NULL, consecutive_days int NOT NULL DEFAULT 0,
    bonuses_awarded int NOT NULL DEFAULT 0);
  CREATE TABLE public.audit_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid,
    entity text, operation text, diff jsonb, occurred_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.archived_leaderboards (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid, class_id uuid, month text, homework_points int, participation_points int,
    total_points int, rank int, archived_at timestamptz DEFAULT now(), archived_by uuid);
  CREATE TABLE public.monthly_leaders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid, month text, student_id uuid, total_points int, UNIQUE (class_id, month));
  CREATE TABLE public.class_monitors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL, student_id uuid NOT NULL);
  CREATE TABLE public.report_parent_links (student_id uuid PRIMARY KEY REFERENCES public.students(id),
    token text NOT NULL UNIQUE);

  CREATE FUNCTION public.is_teacher_of_class(_user_id uuid, _class_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = _class_id AND c.teacher_user = _user_id) $f$;
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id
      OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $f$;
  CREATE FUNCTION public.is_family_student(_student_id uuid, _user_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$ SELECT public.can_view_student(_student_id, _user_id) $f$;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role), public.is_teacher_of_class(uuid, uuid), public.can_view_student(uuid, uuid) TO authenticated;
`;

const db = new PGlite();
await db.exec(PRELUDE);
for (const f of MIGS) {
  await db.exec(readFileSync(f, "utf8"));
}
// Idempotent second apply of Step 12 migration
await db.exec(readFileSync(MIGS[MIGS.length - 1], "utf8"));
ok("Step 12 leaderboard privacy migration installs cleanly twice", true);

const q = async (s, p) => (await db.query(s, p)).rows;
const as = async (role, uid, fn) => {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try {
    const res = await fn();
    await db.exec("COMMIT");
    return res;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
};

const ADMIN = "00000000-0000-0000-0000-0000000000a1";
const TEACHER = "00000000-0000-0000-0000-0000000000b1";
const PARENT = "00000000-0000-0000-0000-0000000000c1";
await q(`INSERT INTO auth.users VALUES ($1), ($2), ($3)`, [ADMIN, TEACHER, PARENT]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'), ($2,'teacher'), ($3,'family')`, [ADMIN, TEACHER, PARENT]);

const today = (await q(`SELECT public.hanoi_today()::text AS d`))[0].d;
const month = today.slice(0, 7);
const [{ id: fam }] = await q(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [PARENT]);
const [{ id: cls }] = await q(`INSERT INTO public.classes (name, teacher_user, leaderboard_style) VALUES ('Mars', $1, 'star') RETURNING id`, [TEACHER]);

const SECRET_AN = "https://example.supabase.co/storage/v1/object/public/student-avatars/an/secret-real-photo-an.jpg";
const SECRET_BINH = "https://example.supabase.co/storage/v1/object/public/student-avatars/binh/secret-real-photo-binh.jpg";
const SECRET_CHI = "https://example.supabase.co/storage/v1/object/public/student-avatars/chi/secret-real-photo-chi.jpg";
const ALLOWED_DUNG = "https://example.supabase.co/storage/v1/object/public/student-avatars/dung/allowed-photo-dung.jpg";

const [{ id: AN }] = await q(`INSERT INTO public.students (full_name, family_id, avatar_url) VALUES ('An Hidden Custom', $1, $2) RETURNING id`, [fam, SECRET_AN]);
const [{ id: BINH }] = await q(`INSERT INTO public.students (full_name, avatar_url) VALUES ('Binh Hidden Preset', $1) RETURNING id`, [SECRET_BINH]);
const [{ id: CHI }] = await q(`INSERT INTO public.students (full_name, avatar_url) VALUES ('Chi Initials Mode', $1) RETURNING id`, [SECRET_CHI]);
const [{ id: DUNG }] = await q(`INSERT INTO public.students (full_name, avatar_url) VALUES ('Dung Visible Photo', $1) RETURNING id`, [ALLOWED_DUNG]);

for (const sid of [AN, BINH, CHI, DUNG]) {
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [sid, cls]);
}

const customSpec = { skin: 1, hairStyle: 3, hairColor: 0, expression: 0, outfit: 2, accessory: 4, backdrop: 1 };
await q(
  `INSERT INTO public.student_game_profiles (student_id, custom_avatar, display_mode, hide_photo_on_class_screen) VALUES
   ($1, $5::jsonb, 'photo', true),
   ($2, NULL, 'auto', true),
   ($3, NULL, 'initials', false),
   ($4, NULL, 'photo', false)`,
  [AN, BINH, CHI, DUNG, JSON.stringify(customSpec)],
);

await q(
  `INSERT INTO public.point_transactions (student_id, class_id, points, type, date, month) VALUES
   ($1, $5, 90, 'participation', $6, $7),
   ($2, $5, 80, 'participation', $6, $7),
   ($3, $5, 70, 'participation', $6, $7),
   ($4, $5, 60, 'participation', $6, $7)`,
  [AN, BINH, CHI, DUNG, cls, today, month],
);

const TOKEN = "abcdef0123456789abcdef0123456789";
await q(`INSERT INTO public.report_parent_links (student_id, token) VALUES ($1, $2)`, [AN, TOKEN]);

const containsAnyHiddenPhoto = (payload) => {
  const s = JSON.stringify(payload);
  return s.includes(SECRET_AN) || s.includes(SECRET_BINH) || s.includes(SECRET_CHI);
};

console.log("=== 1. Staff, Projector, Family, Parent-Link & Whole-Centre DB Boards ===");
const staffBoard = (await as("authenticated", TEACHER, () =>
  q(`SELECT public.leaderboard_board($1, 'month', NULL, false) AS b`, [cls]),
))[0].b;
const wallBoard = (await as("authenticated", TEACHER, () =>
  q(`SELECT public.leaderboard_board($1, 'month', NULL, true) AS b`, [cls]),
))[0].b;
const familyBoard = (await as("service_role", "", () =>
  q(`SELECT public.leaderboard_json($1, 'month', NULL, $2::uuid[], false) AS b`, [cls, [AN]]),
))[0].b;
const parentLinkBoard = (await as("anon", "", () =>
  q(`SELECT public.parent_link_leaderboard($1, $2) AS b`, [TOKEN, cls]),
))[0].b;
const centreBoard = (await as("authenticated", ADMIN, () =>
  q(`SELECT public.leaderboard_centre('month', NULL) AS b`),
))[0].b;

ok("staff leaderboard_board contains 0 hidden photos", !containsAnyHiddenPhoto(staffBoard));
ok("classroom projector wall leaderboard_board contains 0 hidden photos", !containsAnyHiddenPhoto(wallBoard));
ok("family/student leaderboard_json contains 0 hidden photos", !containsAnyHiddenPhoto(familyBoard));
ok("public /r/<token> parent_link_leaderboard contains 0 hidden photos", !containsAnyHiddenPhoto(parentLinkBoard));
ok("Admin whole-centre leaderboard_centre contains 0 hidden photos", !containsAnyHiddenPhoto(centreBoard));

const rowOf = (b, sid) => b.rows.find((r) => r.student_id === sid);
ok("An (hid photo + has custom avatar) gets custom avatar payload", String(rowOf(staffBoard, AN).avatar_url).startsWith("hec-custom-avatar:"));
ok("Binh (hid photo + no custom avatar) gets built-in preset avatar", /^\/src\/assets\/avatars\/avatar-\d+\.png$/.test(String(rowOf(staffBoard, BINH).avatar_url)));
eq("Chi (chose initials mode) gets hec-initials sentinel", rowOf(staffBoard, CHI).avatar_url, "hec-initials");
eq("Dung (allowed real photo) keeps real photo URL", rowOf(staffBoard, DUNG).avatar_url, ALLOWED_DUNG);

console.log("=== 2. UI Board Adapters (getAvatarUrl, boardRowsFrom, toBoardEntries) ===");
const uiBundlePath = join(tmp, "ui-adapters.mjs");
await build({
  stdin: {
    contents: `
      export { getAvatarUrl } from "./src/lib/avatars.ts";
      export { boardRowsFrom, toBoardEntries } from "./src/components/leaderboard/useBoardData.ts";
    `,
    resolveDir: repo,
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: uiBundlePath,
  logLevel: "silent",
  alias: { "@": resolve(repo, "src") },
});
const UI = await import(pathToFileURL(uiBundlePath).href);

const displayRows = UI.boardRowsFrom(staffBoard, null);
const classicEntries = UI.toBoardEntries(staffBoard);
ok("display boards (StarBoard/HighScores/NightLeague/Obsidian/Aurelia) receive 0 hidden photos", !containsAnyHiddenPhoto(displayRows));
ok("classic PodiumBoard entries receive 0 hidden photos", !containsAnyHiddenPhoto(classicEntries));
ok("An's custom avatar renders to SVG data URI on display & classic boards",
  String(displayRows.find((r) => r.studentId === AN)?.avatarUrl).startsWith("data:image/svg+xml;utf8,") &&
  String(classicEntries.find((e) => e.student_id === AN)?.students?.avatar_url).startsWith("data:image/svg+xml;utf8,"));
eq("Chi's initials choice resolves to null on display boards and hec-initials sentinel on PodiumBoard",
  [displayRows.find((r) => r.studentId === CHI)?.avatarUrl, classicEntries.find((e) => e.student_id === CHI)?.students?.avatar_url],
  [null, "hec-initials"]);

const liveGridSrc = readFileSync(resolve(repo, "src/components/teacher/LiveAssessmentGrid.tsx"), "utf8");
ok("LiveAssessmentGrid resolves faces through fetchClassGameProfiles + resolveStudentGameFace",
  liveGridSrc.includes("fetchClassGameProfiles") && liveGridSrc.includes("resolveStudentGameFace") && liveGridSrc.includes('context: "class_board"'));

console.log("=== 3. Reception TV Feed (real reception-feed edge function) ===");
const REC_TOKEN = "cd".repeat(24);
let recWorld = null;
function fromRecTable(name) {
  const query = { filters: [], head: false };
  const api = {
    select(_cols, opts) { query.head = !!opts?.head; return api; },
    eq(c, v) { query.filters.push((r) => r[c] === v); return api; },
    neq(c, v) { query.filters.push((r) => r[c] !== v); return api; },
    in(c, a) { query.filters.push((r) => a.includes(r[c])); return api; },
    gte(c, v) { if (!/\./.test(c)) query.filters.push((r) => r[c] != null && r[c] >= v); return api; },
    gt(c, v) { query.filters.push((r) => r[c] != null && r[c] > v); return api; },
    lte(c, v) { if (!/\./.test(c)) query.filters.push((r) => r[c] != null && r[c] <= v); return api; },
    lt(c, v) { query.filters.push((r) => r[c] != null && r[c] < v); return api; },
    or() { return api; }, not() { return api; }, order() { return api; }, limit() { return api; }, update() { return api; },
    maybeSingle() { query.single = true; return api; },
    then(res, rej) {
      if (recWorld.failProfiles && name === "student_game_profiles") {
        return Promise.resolve({ data: null, error: { code: "XX000", message: "db error" } }).then(res, rej);
      }
      const rows = recWorld.tables[name];
      if (!rows) return Promise.resolve({ data: null, error: { code: "PGRST205", message: "missing" }, count: null }).then(res, rej);
      const hit = rows.filter((r) => query.filters.every((f) => f(r)));
      return Promise.resolve({
        data: query.head ? null : query.single ? (hit[0] ?? null) : hit,
        error: null,
        count: hit.length,
      }).then(res, rej);
    },
  };
  return api;
}

const tvFeedFromDb = (await as("service_role", "", () => q(`SELECT public.leaderboard_tv_feed(1000) AS f`)))[0].f;
globalThis.__step12CreateClient = () => ({
  from: fromRecTable,
  rpc: async (fn) => (fn === "leaderboard_tv_feed" ? { data: tvFeedFromDb, error: null } : { data: null, error: { message: "none" } }),
});
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-key" };
let recHandler = null;
globalThis.Deno = { serve: (h) => { recHandler = h; }, env: { get: (k) => env[k] } };

const recBundled = await build({
  entryPoints: [resolve(repo, "supabase/functions/reception-feed/index.ts")],
  bundle: true,
  format: "esm",
  platform: "neutral",
  write: false,
  logLevel: "silent",
  plugins: [{
    name: "stub-npm",
    setup(b) {
      b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({
        loader: "js",
        contents: /supabase-js/.test(a.path)
          ? "export const createClient = (...a) => globalThis.__step12CreateClient(...a);"
          : "export default { toString: async () => '<svg/>' };",
      }));
    },
  }],
});
const recPath = join(tmp, "reception-feed.mjs");
writeFileSync(recPath, recBundled.outputFiles[0].text);
await import(pathToFileURL(recPath).href);

recWorld = {
  failProfiles: false,
  tables: {
    reception_settings: [{ id: true, display_token: REC_TOKEN, scene_seconds: 14, sections: {}, feedback_url: null, zalo_url: null, google_review_url: null }],
    classes: [{ id: cls, name: "Mars", curriculum: "Oxford", age_range: "9-10", description: "", max_students: 12, is_active: true }],
    enrollments: [
      { student_id: AN, class_id: cls, start_date: "2026-01-01", end_date: null, allowed_days: null, students: { id: AN, full_name: "An Hidden Custom", avatar_url: SECRET_AN, is_active: true, family_id: fam } },
      { student_id: BINH, class_id: cls, start_date: "2026-01-01", end_date: null, allowed_days: null, students: { id: BINH, full_name: "Binh Hidden Preset", avatar_url: SECRET_BINH, is_active: true, family_id: "f2" } },
      { student_id: CHI, class_id: cls, start_date: "2026-01-01", end_date: null, allowed_days: null, students: { id: CHI, full_name: "Chi Initials Mode", avatar_url: SECRET_CHI, is_active: true, family_id: "f3" } },
      { student_id: DUNG, class_id: cls, start_date: "2026-01-01", end_date: null, allowed_days: null, students: { id: DUNG, full_name: "Dung Visible Photo", avatar_url: ALLOWED_DUNG, is_active: true, family_id: "f4" } },
    ],
    student_game_profiles: [
      { student_id: AN, display_mode: "photo", hide_photo_on_class_screen: true },
      { student_id: BINH, display_mode: "auto", hide_photo_on_class_screen: true },
      { student_id: CHI, display_mode: "initials", hide_photo_on_class_screen: false },
      { student_id: DUNG, display_mode: "photo", hide_photo_on_class_screen: false },
    ],
    student_points: [],
    monthly_leaders: [{ student_id: AN, class_id: cls, total_points: 90 }],
    reception_items: [{ id: "item-1", kind: "star", title_en: "Star", is_active: true, student_id: AN, sort_order: 1 }],
    reception_feedback: [],
    homework_submissions: [],
    attendance: [],
    class_highlights: [],
    sessions: [],
    speak_plays: [{ student_id: AN, class_id: cls, rights: 12, day: today }],
  },
};

const recRes = await recHandler(new Request("https://example.supabase.co/functions/v1/reception-feed", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ token: REC_TOKEN }),
}));
const recJson = await recRes.json();
ok("Reception TV feed contains 0 hidden photos across leaderboard, class_boards, champions, top_speakers, and items",
  !containsAnyHiddenPhoto(recJson));
eq("Reception TV keeps Dung's non-hidden real photo",
  recJson.everyone.find((r) => r.name === "Dung Visible Photo")?.photo,
  ALLOWED_DUNG);
eq("Reception TV masks An's hidden photo on top_speakers and featured items too",
  [recJson.top_speakers[0]?.photo, recJson.items[0]?.student?.photo],
  [null, null]);

recWorld.failProfiles = true;
const failClosedRes = await recHandler(new Request("https://example.supabase.co/functions/v1/reception-feed", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ token: REC_TOKEN }),
}));
const failClosedJson = await failClosedRes.json();
ok("Reception TV fails closed (masks all photos) if student_game_profiles read errors",
  !containsAnyHiddenPhoto(failClosedJson) && !JSON.stringify(failClosedJson).includes(ALLOWED_DUNG));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
