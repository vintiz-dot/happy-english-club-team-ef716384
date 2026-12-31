// Adaptive Diagnostic Test for New Students (26 Dec 2026):
// Executes 20261226170000_adaptive_diagnostic_tests.sql against an in-process
// Postgres (PGlite) on top of the real Level Defence, CEFR Model Drafts, and
// Adaptive Question Bank migrations.
//
// Verifies:
//   1. Clean apply + idempotent re-apply;
//   2. Table & token constraints (prospective nullable student_id, 32-hex invite_token,
//      unique answer per test+item);
//   3. Strict S1 RLS isolation: anon, student, and family read ZERO diagnostic rows;
//      a teacher reads ONLY diagnostics for students/classes they teach (never unlinked
//      prospective walk-ins or another teacher's class); admin reads & manages all;
//   4. Model draft guard (`cefr_model_point_guard`): even `service_role` cannot insert
//      `source = 'diagnostic_test'` directly into `public.cefr_assessments`; it MUST
//      enter `public.cefr_assessment_drafts` and be published only through
//      `public.approve_cefr_draft`.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const MIGS = [
  "supabase/migrations/20260730100000_cefr_level_defense.sql",
  "supabase/migrations/20261117151000_cefr_model_drafts.sql",
  "supabase/migrations/20261205150000_defend_level_adaptive_bank.sql",
  "supabase/migrations/20261226170000_adaptive_diagnostic_tests.sql",
  "supabase/migrations/20261231112500_fix_placement_test_before_first_use.sql",
];

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${detail ? " :: " + detail : ""}`);
  if (cond) pass++;
  else fail++;
};

const ADMIN = "99999999-9999-9999-9999-999999999999";
const T_OWN = "11111111-1111-1111-1111-111111111111";
const T_OTHER = "22222222-2222-2222-2222-222222222222";
const KID_UID = "33333333-3333-3333-3333-333333333333";
const FAM_UID = "44444444-4444-4444-4444-444444444444";

const CLS_OWN = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const CLS_OTHER = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const STU_OWN = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const STU_OTHER = "dddddddd-dddd-dddd-dddd-dddddddddddd";

const PRELUDE = `
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');

  CREATE TABLE public.user_roles (
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    UNIQUE (user_id, role)
  );
  CREATE TABLE public.teachers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    user_id uuid
  );
  CREATE TABLE public.classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    teacher_uid uuid,
    curriculum text,
    age_range text,
    description text,
    max_students int,
    schedule_template jsonb,
    default_teacher_id uuid REFERENCES public.teachers(id),
    is_active boolean NOT NULL DEFAULT true
  );
  CREATE TABLE public.students (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    date_of_birth date,
    notes text,
    is_active boolean NOT NULL DEFAULT true,
    linked_user_id uuid,
    class_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.enrollments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    start_date date NOT NULL DEFAULT CURRENT_DATE,
    end_date date
  );
  CREATE TABLE public.student_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    published boolean NOT NULL DEFAULT false
  );
  ALTER TABLE public.student_reports ENABLE ROW LEVEL SECURITY;

  CREATE TABLE public.cefr_assessments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
    source text NOT NULL CONSTRAINT cefr_assessments_source_check
      CHECK (source IN ('ai_report', 'transcript', 'manual', 'vocab_analysis', 'exam')),
    source_id uuid,
    level text NOT NULL,
    level_score numeric NOT NULL,
    sub_scores jsonb,
    confidence numeric,
    evidence text,
    assessed_at date NOT NULL DEFAULT CURRENT_DATE,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE public.cefr_assessments ENABLE ROW LEVEL SECURITY;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.cefr_assessments TO authenticated;
  GRANT ALL ON public.cefr_assessments TO service_role;

  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
    SELECT NULLIF(current_setting('test.uid', true), '')::uuid
  $f$;
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $f$
    SELECT _user_id IS NOT NULL AND current_setting('test.role', true) = _role::text
  $f$;
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $f$
    SELECT current_setting('test.role', true) = 'teacher'
       AND EXISTS (SELECT 1 FROM public.classes c WHERE c.id = class_id AND c.teacher_uid = user_id)
  $f$;
  CREATE FUNCTION public.can_view_student_in_class(_student_id uuid, _user_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $f$
    SELECT current_setting('test.role', true) = 'teacher'
       AND EXISTS (
         SELECT 1 FROM public.students s
         JOIN public.classes c ON c.id = s.class_id
         WHERE s.id = _student_id AND c.teacher_uid = _user_id
       )
  $f$;
  CREATE FUNCTION public.staff_may_write_for(_class_id uuid, _student_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $f$
    SELECT public.is_teacher_of_class(auth.uid(), _class_id)
  $f$;

  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
  CREATE POLICY cefr_assessments_staff_delete ON public.cefr_assessments
    FOR DELETE TO authenticated
    USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR (class_id IS NOT NULL AND public.is_teacher_of_class(auth.uid(), class_id)));
`;

const db = new PGlite();
await db.exec(PRELUDE);
for (const f of MIGS) {
  await db.exec(readFileSync(f, "utf8"));
}
ok("applies migration stack cleanly", true);

{
  let againErr = null;
  try {
    await db.exec(readFileSync(MIGS[3], "utf8"));
    await db.exec(readFileSync(MIGS[4], "utf8"));
  } catch (e) {
    againErr = e.message;
  }
  ok("applies adaptive diagnostic & Step 11 placement fix migrations idempotently a second time", againErr === null, againErr ?? "");
}

await db.exec(`
  INSERT INTO public.classes (id, name, teacher_uid) VALUES
    ('${CLS_OWN}', 'Jupiter A2', '${T_OWN}'),
    ('${CLS_OTHER}', 'Saturn B1', '${T_OTHER}');
  INSERT INTO public.students (id, full_name, linked_user_id, class_id) VALUES
    ('${STU_OWN}', 'Minh Anh', '${KID_UID}', '${CLS_OWN}'),
    ('${STU_OTHER}', 'Gia Bảo', NULL, '${CLS_OTHER}');
  INSERT INTO public.defense_items
    (id, kind, skill, cefr_level, prompt, options, correct_index, difficulty, difficulty_prior, status, reviewed_by)
  VALUES
    ('77777777-7777-7777-7777-777777777777', 'mcq', 'grammar', 'A2', 'They ___ football yesterday.',
     '["play","played","playing","plays"]'::jsonb, 1, -1.4, -1.4, 'live', '${T_OWN}');
`);

async function asRole(uid, role, dbRole, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true), set_config('test.role', $2, true)`, [uid ?? "", role ?? ""]);
  await db.exec(`SET LOCAL ROLE ${dbRole}`);
  try {
    const out = await fn();
    await db.exec("COMMIT");
    return out;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}

const tryExec = async (sql) => {
  try {
    await db.exec(sql);
    return null;
  } catch (e) {
    return e.message;
  }
};

console.log("=== shape & token constraints ===");
const WALKIN_ID = "10000000-0000-0000-0000-000000000001";
const OWN_DIAG_ID = "10000000-0000-0000-0000-000000000002";
const OTHER_DIAG_ID = "10000000-0000-0000-0000-000000000003";

ok(
  "saves a prospective walk-in diagnostic with NULL student_id and 32-hex invite_token",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_tests (id, candidate_name, candidate_age, access_mode, invite_token, start_level)
    VALUES ('${WALKIN_ID}', 'Walk-in Child', 9, 'link', '0123456789abcdef0123456789abcdef', 'A1')
  `)) === null,
);
ok(
  "refuses malformed invite_token",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_tests (candidate_name, invite_token)
    VALUES ('Bad Token', 'not-a-32-char-hex-token')
  `)) !== null,
);
ok(
  "refuses duplicate invite_token",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_tests (candidate_name, invite_token)
    VALUES ('Dup Token', '0123456789abcdef0123456789abcdef')
  `)) !== null,
);
ok(
  "saves student-linked diagnostics across two classes",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_tests (id, student_id, class_id, candidate_name, access_mode, start_level, status)
    VALUES
      ('${OWN_DIAG_ID}', '${STU_OWN}', '${CLS_OWN}', 'Minh Anh', 'both', 'A2', 'graded'),
      ('${OTHER_DIAG_ID}', '${STU_OTHER}', '${CLS_OTHER}', 'Gia Bảo', 'portal', 'B1', 'invited')
  `)) === null,
);
ok(
  "records item response and blocks duplicate item in the same diagnostic test",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_item_responses (diagnostic_test_id, item_id, seq, scored, answer, correct)
    VALUES ('${WALKIN_ID}', '77777777-7777-7777-7777-777777777777', 1, true, 1, true)
  `)) === null &&
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_item_responses (diagnostic_test_id, item_id, seq, scored, answer, correct)
    VALUES ('${WALKIN_ID}', '77777777-7777-7777-7777-777777777777', 2, true, 0, false)
  `)) !== null,
);

console.log("=== RLS isolation ===");
const readIds = async (uid, role, dbRole = "authenticated") =>
  asRole(uid, role, dbRole, async () =>
    (await db.query(`SELECT id FROM public.cefr_diagnostic_tests ORDER BY id`)).rows.map((r) => r.id),
  );

let anonBlocked = false;
try {
  await readIds(null, "", "anon");
} catch {
  anonBlocked = true;
}
ok("anon has zero table access to cefr_diagnostic_tests", anonBlocked);
ok("signed-in student reads zero rows directly from cefr_diagnostic_tests", (await readIds(KID_UID, "student")).length === 0);
ok("signed-in family reads zero rows directly from cefr_diagnostic_tests", (await readIds(FAM_UID, "family")).length === 0);

const teacherRows = await readIds(T_OWN, "teacher");
ok(
  "teacher sees ONLY their own class/student diagnostic — never prospective walk-ins or another teacher's class",
  teacherRows.length === 1 && teacherRows[0] === OWN_DIAG_ID,
  JSON.stringify(teacherRows),
);

const adminRows = await readIds(ADMIN, "admin");
ok("admin sees all diagnostics including prospective walk-ins", adminRows.length === 3);

console.log("=== model draft guard & teacher approval ===");
let directServiceBlocked = false;
try {
  await asRole(null, "", "service_role", () =>
    db.exec(`
      INSERT INTO public.cefr_assessments (student_id, class_id, source, source_id, level, level_score)
      VALUES ('${STU_OWN}', '${CLS_OWN}', 'diagnostic_test', '${OWN_DIAG_ID}', 'A2', 2)
    `),
  );
} catch (e) {
  directServiceBlocked = String(e.message || "").includes("draft until a teacher approves");
}
ok("service_role is blocked by cefr_model_point_guard from writing diagnostic_test directly to cefr_assessments", directServiceBlocked);

const draftId = await asRole(null, "", "service_role", async () => {
  const res = await db.query(`
    INSERT INTO public.cefr_assessment_drafts
      (student_id, class_id, source, source_id, level, level_score, confidence, evidence)
    VALUES
      ('${STU_OWN}', '${CLS_OWN}', 'diagnostic_test', '${OWN_DIAG_ID}', 'A2', 2, 0.84, 'Adaptive diagnostic measured A2.')
    RETURNING id
  `);
  return res.rows[0].id;
});
ok("service_role inserts undecided diagnostic_test draft into cefr_assessment_drafts", !!draftId);

let wrongTeacherBlocked = false;
try {
  await asRole(T_OTHER, "teacher", "authenticated", () =>
    db.query(`SELECT public.approve_cefr_draft($1::uuid, 'A2')`, [draftId]),
  );
} catch {
  wrongTeacherBlocked = true;
}
ok("another class's teacher cannot approve the diagnostic draft", wrongTeacherBlocked);

await asRole(T_OWN, "teacher", "authenticated", () =>
  db.query(`SELECT public.approve_cefr_draft($1::uuid, 'A2+')`, [draftId]),
);
const published = (
  await db.query(`SELECT source, level, created_by FROM public.cefr_assessments WHERE id = $1::uuid`, [draftId])
).rows[0];
ok(
  "the student's teacher approves diagnostic_test draft onto cefr_assessments",
  published?.source === "diagnostic_test" && published?.level === "A2+" && published?.created_by === T_OWN,
);

console.log("=== Step 11 end-to-end: create, discard, relink, and approve a test child ===");
await db.query(
  `INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin'), ($2, 'teacher'), ($3, 'teacher') ON CONFLICT DO NOTHING`,
  [ADMIN, T_OWN, T_OTHER],
);

// 1. DB guard refuses marking a diagnostic approved without a matching published cefr_assessments row
let falseApproveBlocked = false;
try {
  await asRole(null, "", "service_role", () =>
    db.query(`UPDATE public.cefr_diagnostic_tests SET approved_level = 'B1', approved_at = now() WHERE id = $1`, [WALKIN_ID]),
  );
} catch (e) {
  falseApproveBlocked = /matching published CEFR assessment|linked student, draft, and approved level/.test(String(e.message));
}
ok("DB trigger blocks setting approved_level without a published cefr_assessments row (no false 'approved')", falseApproveBlocked);

// Bundle the real supabase/functions/cefr-diagnostic/index.ts against our PGlite DB
function makePgliteSupabase(forCallerUid = null, forCallerRole = null) {
  const runInRole = async (fn) => {
    if (!forCallerUid) return fn();
    return asRole(forCallerUid, forCallerRole, "authenticated", fn);
  };

  const execQuery = async (table, state) => {
    const wheres = [];
    const params = [];
    const pushVal = (v) => { params.push(v); return `$${params.length}`; };
    for (const f of state.filters) {
      if (f.op === "eq") wheres.push(`"${f.col}" = ${pushVal(f.val)}`);
      else if (f.op === "neq") wheres.push(`"${f.col}" <> ${pushVal(f.val)}`);
      else if (f.op === "is") wheres.push(`"${f.col}" IS ${f.val === null ? "NULL" : "NOT NULL"}`);
      else if (f.op === "not_is") wheres.push(`"${f.col}" IS ${f.val === null ? "NOT NULL" : "NULL"}`);
      else if (f.op === "ilike") wheres.push(`"${f.col}" ILIKE ${pushVal(f.val)}`);
      else if (f.op === "in") {
        if (!Array.isArray(f.val) || f.val.length === 0) return { data: [], error: null, count: 0 };
        wheres.push(`"${f.col}" IN (${f.val.map((x) => pushVal(x)).join(", ")})`);
      }
    }
    const whereSql = wheres.length ? ` WHERE ${wheres.join(" AND ")}` : "";
    const orderSql = state.orders.length
      ? ` ORDER BY ${state.orders.map((o) => `"${o.col}" ${o.asc ? "ASC" : "DESC"}`).join(", ")}`
      : "";
    const limitSql = state.limitN != null ? ` LIMIT ${Number(state.limitN)}` : "";

    return runInRole(async () => {
      try {
        if (state.kind === "insert") {
          const rowsIn = Array.isArray(state.payload) ? state.payload : [state.payload];
          const out = [];
          for (const r of rowsIn) {
            const cols = Object.keys(r).filter((k) => r[k] !== undefined);
            const vals = [];
            const ph = cols.map((c, idx) => { vals.push(r[c]); return `$${idx + 1}`; });
            const res = await db.query(
              `INSERT INTO public."${table}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${ph.join(",")}) RETURNING *`,
              vals,
            );
            out.push(...res.rows);
          }
          return { data: state.single || state.maybeSingle ? (out[0] ?? null) : out, error: null };
        }
        if (state.kind === "upsert") {
          const r = state.payload;
          const cols = Object.keys(r).filter((k) => r[k] !== undefined);
          const vals = [];
          const ph = cols.map((c, idx) => { vals.push(r[c]); return `$${idx + 1}`; });
          const conflict = state.onConflict.split(",").map((c) => `"${c.trim()}"`).join(",");
          const sets = cols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(", ");
          const res = await db.query(
            `INSERT INTO public."${table}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${ph.join(",")}) ON CONFLICT (${conflict}) DO UPDATE SET ${sets} RETURNING *`,
            vals,
          );
          return { data: state.single || state.maybeSingle ? (res.rows[0] ?? null) : res.rows, error: null };
        }
        if (state.kind === "update") {
          const cols = Object.keys(state.payload).filter((k) => state.payload[k] !== undefined);
          const setVals = [];
          const sets = cols.map((c) => { setVals.push(state.payload[c]); return `"${c}" = $${params.length + setVals.length}`; });
          const res = await db.query(
            `UPDATE public."${table}" SET ${sets.join(", ")}${whereSql} RETURNING *`,
            [...params, ...setVals],
          );
          return { data: state.single || state.maybeSingle ? (res.rows[0] ?? null) : res.rows, error: null };
        }
        if (state.kind === "delete") {
          const res = await db.query(`DELETE FROM public."${table}"${whereSql} RETURNING *`, params);
          return { data: res.rows, error: null };
        }
        // select (handle simple table selects; drop nested PostgREST join expressions gracefully)
        const res = await db.query(`SELECT * FROM public."${table}"${whereSql}${orderSql}${limitSql}`, params);
        if (state.head) return { data: null, count: res.rows.length, error: null };
        if (state.single) {
          if (!res.rows.length) return { data: null, error: { message: "No rows" } };
          return { data: res.rows[0], error: null };
        }
        if (state.maybeSingle) return { data: res.rows[0] ?? null, error: null };
        return { data: res.rows, count: res.rows.length, error: null };
      } catch (e) {
        return { data: null, error: { message: e.message, code: e.code } };
      }
    });
  };

  return {
    auth: {
      async getUser(token) {
        if (token === "tok-admin") return { data: { user: { id: ADMIN } }, error: null };
        if (token === "tok-teacher") return { data: { user: { id: T_OWN } }, error: null };
        return { data: { user: null }, error: { message: "bad token" } };
      },
    },
    async rpc(fnName, args = {}) {
      return runInRole(async () => {
        try {
          if (fnName === "approve_cefr_draft") {
            const res = await db.query(`SELECT public.approve_cefr_draft($1::uuid, $2::text) AS id`, [args.p_draft, args.p_level ?? null]);
            return { data: res.rows[0]?.id ?? null, error: null };
          }
          if (fnName === "discard_cefr_draft") {
            await db.query(`SELECT public.discard_cefr_draft($1::uuid)`, [args.p_draft]);
            return { data: null, error: null };
          }
          if (fnName === "is_teacher_of_class") {
            const res = await db.query(`SELECT public.is_teacher_of_class($1::uuid, $2::uuid) AS ok`, [args.user_id, args.class_id]);
            return { data: res.rows[0]?.ok === true, error: null };
          }
          if (fnName === "can_view_student_in_class") {
            const res = await db.query(`SELECT public.can_view_student_in_class($1::uuid, $2::uuid) AS ok`, [args._student_id ?? args.student_id, args._user_id ?? args.user_id]);
            return { data: res.rows[0]?.ok === true, error: null };
          }
          return { data: null, error: { message: `Unhandled rpc ${fnName}` } };
        } catch (e) {
          return { data: null, error: { message: e.message, code: e.code } };
        }
      });
    },
    from(table) {
      const state = { kind: "select", filters: [], orders: [], limitN: null, single: false, maybeSingle: false, head: false, payload: null, onConflict: "" };
      const b = {
        select(_cols, opts) { if (opts?.head) state.head = true; return b; },
        insert(payload) { state.kind = "insert"; state.payload = payload; return b; },
        update(payload) { state.kind = "update"; state.payload = payload; return b; },
        upsert(payload, opts) { state.kind = "upsert"; state.payload = payload; state.onConflict = opts?.onConflict || "id"; return b; },
        delete() { state.kind = "delete"; return b; },
        eq(col, val) { state.filters.push({ op: "eq", col, val }); return b; },
        neq(col, val) { state.filters.push({ op: "neq", col, val }); return b; },
        is(col, val) { state.filters.push({ op: "is", col, val }); return b; },
        not(col, op, val) { if (op === "is") state.filters.push({ op: "not_is", col, val }); return b; },
        ilike(col, val) { state.filters.push({ op: "ilike", col, val }); return b; },
        in(col, val) { state.filters.push({ op: "in", col, val }); return b; },
        order(col, opts) { state.orders.push({ col, asc: opts?.ascending !== false }); return b; },
        limit(n) { state.limitN = n; return b; },
        single() { state.single = true; return b; },
        maybeSingle() { state.maybeSingle = true; return b; },
        then(onFulfilled, onRejected) { return execQuery(table, state).then(onFulfilled, onRejected); },
      };
      return b;
    },
  };
}

let handler = null;
globalThis.Deno = {
  env: {
    get(k) {
      if (k === "SUPABASE_URL") return "http://local.test";
      if (k === "SUPABASE_SERVICE_ROLE_KEY") return "srv-key";
      if (k === "SUPABASE_ANON_KEY") return "anon-key";
      return undefined;
    },
  },
  serve(fn) { handler = fn; },
};
globalThis.__makeSb = (_url, key, opts) => {
  const auth = opts?.global?.headers?.Authorization || "";
  if (key === "anon-key" && auth.includes("tok-admin")) return makePgliteSupabase(ADMIN, "admin");
  if (key === "anon-key" && auth.includes("tok-teacher")) return makePgliteSupabase(T_OWN, "teacher");
  return makePgliteSupabase(null, null);
};

const tmp = mkdtempSync(join(tmpdir(), "step11-diag-"));
const built = await build({
  entryPoints: [resolve(repo, "supabase/functions/cefr-diagnostic/index.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "neutral",
  logLevel: "silent",
  plugins: [{
    name: "stub-https",
    setup(b) {
      b.onResolve({ filter: /^https:\/\/esm\.sh\/@supabase\/supabase-js/ }, () => ({ path: "sb", namespace: "stub" }));
      b.onLoad({ filter: /^sb$/, namespace: "stub" }, () => ({
        contents: `export const createClient = (...a) => globalThis.__makeSb(...a);`,
      }));
      b.onResolve({ filter: /firebase-rtdb\.ts$/ }, () => ({ path: "fb", namespace: "stub" }));
      b.onLoad({ filter: /^fb$/, namespace: "stub" }, () => ({
        contents: `export const pushFirebaseLive = async () => {};`,
      }));
    },
  }],
});
const fnFile = join(tmp, "cefr-diagnostic.mjs");
writeFileSync(fnFile, built.outputFiles[0].text);
await import(pathToFileURL(fnFile).href);

const callDiag = async (body, token = "tok-admin") => {
  const res = await handler(
    new Request("http://local.test/functions/v1/cefr-diagnostic", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, json: await res.json() };
};

// Prepare walk-in test as graded with measured A2 estimate
await db.query(
  `UPDATE public.cefr_diagnostic_tests
      SET candidate_name = 'Trần Bảo Ngọc',
          status = 'graded',
          result = '{"engine":"cat","mode":"diagnostic","receptive_level":"A2","level_estimate":"A2","interval":["A1","A2"],"items_scored":15,"writing_included":false,"writing_pending":false}'::jsonb
    WHERE id = $1`,
  [WALKIN_ID],
);

// Step A: CREATE test child (and call create_student twice + from a 2nd walk-in for the same child to verify NO duplicate student!)
const c1 = await callDiag({
  action: "staff_link_student",
  test_id: WALKIN_ID,
  create_student: { full_name: "Trần Bảo Ngọc", date_of_birth: "2016-05-10" },
});
ok("create_student creates and links test child cleanly", c1.status === 200 && !!c1.json.student_id, JSON.stringify(c1.json));
const testChildId = c1.json.student_id;

const c2 = await callDiag({
  action: "staff_link_student",
  test_id: WALKIN_ID,
  create_student: { full_name: "  trần   bảo ngọc ", date_of_birth: "2016-05-10" },
});
ok("second create_student retry on same diagnostic reuses existing student (no duplicate)", c2.status === 200 && c2.json.student_id === testChildId);

const WALKIN_DUP = "10000000-0000-0000-0000-000000000099";
await db.query(
  `INSERT INTO public.cefr_diagnostic_tests (id, candidate_name, access_mode, start_level, status)
   VALUES ($1, 'Trần Bảo Ngọc', 'link', 'A1', 'graded')`,
  [WALKIN_DUP],
);
const c3 = await callDiag({
  action: "staff_link_student",
  test_id: WALKIN_DUP,
  create_student: { full_name: "Trần Bảo Ngọc", date_of_birth: "2016-05-10" },
});
ok("second diagnostic for same child reuses existing student record instead of creating duplicate", c3.status === 200 && c3.json.student_id === testChildId && c3.json.reused_existing_student === true);

const ngocCount = (await db.query(`SELECT count(*)::int AS n FROM public.students WHERE lower(btrim(full_name)) = 'trần bảo ngọc'`)).rows[0].n;
ok("only ONE student record exists for the test child", ngocCount === 1, `count=${ngocCount}`);

// Step B: DISCARD draft on WALKIN_ID
const firstDraftId = c1.json.diagnostic?.draft_id;
ok("initial link created an undecided CEFR draft", !!firstDraftId && c1.json.diagnostic?.draft_status === "draft");

const d1 = await callDiag({ action: "staff_discard_draft", test_id: WALKIN_ID });
ok("staff_discard_draft discards the draft and clears draft_id / approved_level",
  d1.status === 200 && d1.json.diagnostic?.draft_id === null && d1.json.diagnostic?.approved_level === null);

// Step C: RELINK diagnostic to STU_OWN (creates draft on STU_OWN), then RELINK back to testChildId -> old draft on STU_OWN must be discarded!
const relinkTemp = await callDiag({ action: "staff_link_student", test_id: WALKIN_ID, student_id: STU_OWN });
const tempDraftId = relinkTemp.json.diagnostic?.draft_id;
ok("linking to temporary student created draft on temporary student", !!tempDraftId && relinkTemp.json.student_id === STU_OWN);

const relinkBack = await callDiag({ action: "staff_link_student", test_id: WALKIN_ID, student_id: testChildId });
ok("relinking back to test child creates a fresh draft on test child",
  relinkBack.status === 200 && relinkBack.json.student_id === testChildId && !!relinkBack.json.diagnostic?.draft_id && relinkBack.json.diagnostic.draft_id !== tempDraftId);

const oldTempDraftStatus = (await db.query(`SELECT status FROM public.cefr_assessment_drafts WHERE id = $1`, [tempDraftId])).rows[0]?.status;
ok("relinking automatically discarded the old student's draft (no old draft kept)", oldTempDraftStatus === "discarded", `status=${oldTempDraftStatus}`);

const openDraftsForWalkin = (await db.query(`SELECT count(*)::int AS n FROM public.cefr_assessment_drafts WHERE source = 'diagnostic_test' AND source_id = $1 AND status = 'draft'`, [WALKIN_ID])).rows[0].n;
ok("exactly 1 open draft exists for the relinked diagnostic", openDraftsForWalkin === 1, `open=${openDraftsForWalkin}`);

// Also verify unbanded writing submission cannot falsely approve
const WALKIN_UNBANDED = "10000000-0000-0000-0000-000000000098";
await db.query(
  `INSERT INTO public.cefr_diagnostic_tests (id, student_id, candidate_name, status, writing_responses, result)
   VALUES ($1, $2, 'Trần Bảo Ngọc', 'submitted', '[{"task_id":"w1","text":"My family"}]'::jsonb,
           '{"engine":"cat","receptive_level":"A2","level_estimate":"A2","writing_included":true,"writing_pending":true}'::jsonb)`,
  [WALKIN_UNBANDED, testChildId],
);
const prematureApprove = await callDiag({ action: "staff_approve_placement", test_id: WALKIN_UNBANDED, level: "A2" });
ok("unbanded writing submission refuses approval (no false 'approved')", prematureApprove.status === 400);

// Step D: APPROVE the test child's placement (after discard + relink!)
const app1 = await callDiag({ action: "staff_approve_placement", test_id: WALKIN_ID, level: "A2" });
ok("staff_approve_placement succeeds after discard + relink and marks A2 approved",
  app1.status === 200 && app1.json.diagnostic?.approved_level === "A2", JSON.stringify(app1.json));

// Re-approving with an updated level (A2+) replaces the published point cleanly rather than duplicating or silently skipping
const app2 = await callDiag({ action: "staff_approve_placement", test_id: WALKIN_ID, level: "A2+" });
ok("updating approved placement to A2+ updates both cefr_assessments and diagnostic",
  app2.status === 200 && app2.json.diagnostic?.approved_level === "A2+", JSON.stringify(app2.json));

const childPublished = (await db.query(`SELECT level, source FROM public.cefr_assessments WHERE student_id = $1`, [testChildId])).rows;
const finalStudentCount = (await db.query(`SELECT count(*)::int AS n FROM public.students WHERE lower(btrim(full_name)) = 'trần bảo ngọc'`)).rows[0].n;
const remainingOpenDrafts = (await db.query(`SELECT count(*)::int AS n FROM public.cefr_assessment_drafts WHERE source = 'diagnostic_test' AND source_id = $1 AND status = 'draft'`, [WALKIN_ID])).rows[0].n;

ok(
  "final state after create -> discard -> relink -> approve: ONE student, ONE published level (A2+), ZERO open stale drafts, NO false approved",
  finalStudentCount === 1 && childPublished.length === 1 && childPublished[0].level === "A2+" && remainingOpenDrafts === 0,
  JSON.stringify({ finalStudentCount, childPublished, remainingOpenDrafts }),
);

console.log(`adaptive-diagnostic-db: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
