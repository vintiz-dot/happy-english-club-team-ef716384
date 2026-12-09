// Class nicknames: supabase/migrations/20261210000000_student_nicknames.sql and
// supabase/functions/_lib/student-name.ts (owner, 9 Dec 2026: "use the students full names. allow teacher to
// add nicknames used in class ... doesn't replace the official admin created names").
//
// Holds:
//   - it installs, and a second time;
//   - a teacher of the child's class (enrolled now) reads, adds and removes; a teacher of another class, a
//     family, a child and anon see and change nothing; an admin may; nobody edits in place;
//   - one nickname once per child (any case); blank, padded or over-long refused; students.full_name untouched;
//   - an ended enrollment no longer lets that class's teacher in;
//   - student-name.ts: the model's {{NAME}} becomes the whole official name ("Cinamorol (Little Baby)", not
//     "Baby"); nicknames are cleaned; the work-feedback function no longer takes the last word of the name.
import { PGlite } from "@electric-sql/pglite";
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const MINE_FILE = process.argv.slice(2).find((f) => f.includes("student_nicknames"));
if (!MINE_FILE) { console.log("usage: student-nicknames.test.mjs <student_nicknames.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const refused = (n, msg) => ok(n, msg !== null, msg === null ? "it was allowed" : "");

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, teacher_user uuid);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    start_date date NOT NULL DEFAULT '2026-01-01', end_date date);
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = is_teacher_of_class.class_id AND c.teacher_user = is_teacher_of_class.user_id) $f$;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role), public.is_teacher_of_class(uuid, uuid) TO authenticated;
  GRANT SELECT ON public.students TO authenticated;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const T1 = "22222222-2222-2222-2222-222222222222";
const T2 = "33333333-3333-3333-3333-333333333333";
const FAM = "44444444-4444-4444-4444-444444444444";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'), ('${T1}','teacher'), ('${T2}','teacher'), ('${FAM}','family')`);
const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
}
const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const run = async (uid, s, p, role) => { try { return { rows: (await as(uid, () => db.query(s, p), role)).rows, err: null }; } catch (e) { return { rows: null, err: e.message }; } };

const [{ id: SUN }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Sun', $1) RETURNING id`, [T1]);
const [{ id: MOON }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Moon', $1) RETURNING id`, [T2]);
const [{ id: KID }] = await q(`INSERT INTO public.students (full_name) VALUES ('Cinamorol (Little Baby)') RETURNING id`);
const [{ id: OTHER }] = await q(`INSERT INTO public.students (full_name) VALUES ('Vũ Bảo Yến (Sushi)') RETURNING id`);
const [{ id: ENR }] = await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2) RETURNING id`, [KID, SUN]);
await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2)`, [OTHER, MOON]);

const add = (uid, sid, nick, role) => run(uid, `INSERT INTO public.student_nicknames (student_id, nickname, class_id, added_by) VALUES ($1, $2, $3, $4) RETURNING id`, [sid, nick, SUN, uid], role);

const a1 = await add(T1, KID, "Little Baby");
ok("the class's teacher adds a nickname", a1.err === null, a1.err ?? "");
refused("the same nickname again (other case) is refused", (await add(T1, KID, "little baby")).err);
refused("a blank nickname is refused", (await add(T1, KID, "")).err);
refused("a padded nickname is refused", (await add(T1, KID, " Baby ")).err);
refused("a nickname over 40 letters is refused", (await add(T1, KID, "x".repeat(41))).err);
refused("a teacher of another class cannot add", (await add(T2, KID, "Bee")).err);
refused("a family cannot add", (await add(FAM, KID, "Bee")).err);
refused("anon cannot add", (await run(null, `INSERT INTO public.student_nicknames (student_id, nickname) VALUES ($1, 'Bee')`, [KID], "anon")).err);
refused("added_by must be the caller", (await run(T1, `INSERT INTO public.student_nicknames (student_id, nickname, added_by) VALUES ($1, 'Bee', $2)`, [KID, ADMIN])).err);
ok("an admin adds", (await add(ADMIN, OTHER, "Sushi")).err === null);

const read = async (uid, role) => (await run(uid, `SELECT nickname FROM public.student_nicknames ORDER BY nickname`, [], role)).rows?.map((r) => r.nickname) ?? null;
ok("the teacher reads their child's nicknames only", JSON.stringify(await read(T1)) === JSON.stringify(["Little Baby"]), JSON.stringify(await read(T1)));
ok("the other teacher reads only theirs", JSON.stringify(await read(T2)) === JSON.stringify(["Sushi"]));
ok("an admin reads all", (await read(ADMIN))?.length === 2);
ok("a family reads none", JSON.stringify(await read(FAM)) === "[]");
ok("anon reads nothing", (await run(null, `SELECT * FROM public.student_nicknames`, [], "anon")).err !== null);

refused("nobody edits a nickname in place", (await run(T1, `UPDATE public.student_nicknames SET nickname = 'Bee'`, [])).err);
const del2 = await run(T2, `DELETE FROM public.student_nicknames WHERE student_id = $1 RETURNING id`, [KID]);
ok("a teacher of another class removes nothing", del2.err === null && del2.rows.length === 0);
ok("the official name is untouched", (await q(`SELECT full_name FROM public.students WHERE id = $1`, [KID]))[0].full_name === "Cinamorol (Little Baby)");

await q(`UPDATE public.enrollments SET end_date = CURRENT_DATE - 1 WHERE id = $1`, [ENR]);
ok("after the child leaves the class, its teacher reads none", JSON.stringify(await read(T1)) === "[]");
await q(`UPDATE public.enrollments SET end_date = NULL WHERE id = $1`, [ENR]);
const del1 = await run(T1, `DELETE FROM public.student_nicknames WHERE student_id = $1 RETURNING id`, [KID]);
ok("the class's teacher removes", del1.err === null && del1.rows.length === 1);

// ---- student-name.ts
const src = readFileSync(join(repo, "supabase/functions/_lib/student-name.ts"), "utf8");
ok("student-name.ts imports nothing", !/^\s*import\s/m.test(src));
const out = join(mkdtempSync(join(tmpdir(), "student-name-")), "n.mjs");
writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
const N = await import(pathToFileURL(out).href);
ok("{{NAME}} becomes the whole official name",
  N.withOfficialName("Great job, {{NAME}}! I love your drawing.", " Cinamorol  (Little Baby) ") === "Great job, Cinamorol (Little Baby)! I love your drawing.");
ok("drifted tokens too", N.withOfficialName("{NAME}, well done. [NAME] wrote food words.", "Gia Khoa (Den)") === "Gia Khoa (Den), well done. Gia Khoa (Den) wrote food words.");
ok("text without a token is unchanged", N.withOfficialName("Practise spelling banana.", "Anna") === "Practise spelling banana.");
ok("nicknames cleaned: trimmed, unique, not the official name",
  JSON.stringify(N.cleanNicknames([{ nickname: " Sushi " }, { nickname: "sushi" }, { nickname: "" }, "Yen", { nickname: "vũ bảo yến (sushi)" }], "Vũ Bảo Yến (Sushi)")) === JSON.stringify(["Sushi", "Yen"]));

const fb = readFileSync(join(repo, "supabase/functions/generate-work-feedback/index.ts"), "utf8");
ok("work feedback no longer takes the last word of the name", !/slice\(-1\)/.test(fb) && !/student_first_name/.test(fb));
ok("work feedback asks for the token and fills the official name", /NAME_TOKEN/.test(fb) && /withOfficialName\(/.test(fb));
const rep = readFileSync(join(repo, "supabase/functions/generate-student-report/index.ts"), "utf8");
ok("the progress report sends no first_name", !/first_name/.test(rep));
const sr = readFileSync(join(repo, "supabase/functions/_lib/student-report.ts"), "utf8");
ok("the progress report asks for the full official name", /full official name/.test(sr) && !/first name in English/.test(sr));

// ---- voice points: nicknames are matched
const vsrc = readFileSync(join(repo, "supabase/functions/_lib/voice-award-parse.ts"), "utf8");
const vout = join(mkdtempSync(join(tmpdir(), "student-name-v-")), "v.mjs");
writeFileSync(vout, (await transform(vsrc, { loader: "ts", format: "esm" })).code);
const V = await import(pathToFileURL(vout).href);
const entry = { id: "a", fullName: "Cinamorol (Little Baby)", nicknames: ["Bunny"] };
ok("a class nickname is one of the child's name forms", V.nameForms(entry).includes("bunny"));
ok("the roster the model reads lists it", /called in class: Bunny/.test(V.rosterLines([entry])));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
