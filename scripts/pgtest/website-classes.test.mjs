// Website class list: the public site reads active classes, times, price, size and a seat COUNT with the anon key,
// and nothing else. Drives supabase/migrations/20261207200000_website_classes.sql against an in-process Postgres.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL);
  CREATE TABLE public.classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, session_rate_vnd integer NOT NULL DEFAULT 210000,
    schedule_template jsonb NOT NULL DEFAULT '{"weeklySlots": []}', is_active boolean NOT NULL DEFAULT true,
    age_range text, curriculum text, description text, max_students integer,
    visibility_settings jsonb DEFAULT '{"curriculum": true, "age_range": true, "description": true, "teacher_info": true}');
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES public.students(id),
    class_id uuid NOT NULL REFERENCES public.classes(id), start_date date NOT NULL DEFAULT current_date, end_date date);
  ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
`;
const sql = () => MIGS.map((f) => readFileSync(f, "utf8")).join("\n;\n");
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(sql());
ok("applies", true);
{
  let again = null;
  try { await db.exec(sql()); } catch (e) { again = e.message; }
  ok("and applies a second time unchanged", again === null, again ?? "");
}

await db.exec(`
  INSERT INTO public.classes (id, name, curriculum, age_range, max_students, session_rate_vnd, schedule_template, visibility_settings) VALUES
   ('11111111-1111-1111-1111-111111111111','Jupiter','Reach Higher, Level 3','8-10',12,210000,
     '{"weeklySlots":[{"dayOfWeek":4,"startTime":"19:30","endTime":"21:00","teacherId":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"},{"dayOfWeek":2,"startTime":"19:30","endTime":"21:00"}]}', DEFAULT),
   ('22222222-2222-2222-2222-222222222222','Sun Class','IELTS','14+',12,260000,'{"weeklySlots":[{"dayOfWeek":0,"startTime":"19:00","endTime":"21:00"}]}',
     '{"curriculum": false, "age_range": true}'),
   ('33333333-3333-3333-3333-333333333333','Hidden','x',NULL,12,210000,'{"weeklySlots":[]}','{"website": false}'),
   ('44444444-4444-4444-4444-444444444444','Venus',NULL,NULL,NULL,210000,'{}',DEFAULT);
  UPDATE public.classes SET is_active = true;
  INSERT INTO public.classes (name, is_active) VALUES ('Old class', false);
  INSERT INTO public.students (id, full_name) SELECT gen_random_uuid(), 'Child ' || g FROM generate_series(1, 5) g;
  INSERT INTO public.enrollments (student_id, class_id, end_date)
    SELECT id, '11111111-1111-1111-1111-111111111111', NULL FROM public.students LIMIT 3;
  INSERT INTO public.enrollments (student_id, class_id, end_date)
    SELECT id, '11111111-1111-1111-1111-111111111111', current_date - 1 FROM public.students ORDER BY id DESC LIMIT 1;
  INSERT INTO public.enrollments (student_id, class_id, start_date, end_date)
    SELECT id, '22222222-2222-2222-2222-222222222222', current_date + 10, current_date + 40 FROM public.students LIMIT 2;
`);

const asAnon = async (q) => {
  await db.exec("BEGIN; SET LOCAL ROLE anon");
  try { const r = (await db.query(q)).rows; await db.exec("COMMIT"); return r; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
};

const rows = await asAnon(`SELECT * FROM public.website_classes()`);
eq("anon gets the active, website-visible classes, by name", rows.map((r) => r.name), ["Jupiter", "Sun Class", "Venus"]);
const jup = rows.find((r) => r.name === "Jupiter");
eq("a seat is an enrolment that has not ended", jup.enrolled, 3);
eq("weekly times come sorted, without the teacher", jup.weekly_slots,
  [{ day: 2, end: "21:00", start: "19:30" }, { day: 4, end: "21:00", start: "19:30" }]);
eq("price, size, book and ages", [jup.session_rate_vnd, jup.max_students, jup.curriculum, jup.age_range], [210000, 12, "Reach Higher, Level 3", "8-10"]);
const sun = rows.find((r) => r.name === "Sun Class");
eq("an enrolment starting later still holds its seat", sun.enrolled, 2);
eq("a hidden book is not sent", sun.curriculum, null);
eq("a class with no times or size still lists, with empty times and no size", [rows.find((r) => r.name === "Venus").weekly_slots, rows.find((r) => r.name === "Venus").max_students], [[], null]);
eq("only the seven public columns come back", Object.keys(jup).sort(),
  ["age_range", "curriculum", "enrolled", "max_students", "name", "session_rate_vnd", "weekly_slots"]);

let direct = null;
try { await asAnon(`SELECT * FROM public.enrollments`); } catch (e) { direct = e.message; }
ok("anon still cannot read enrolments directly", direct !== null, direct ?? "it could");
direct = null;
try { await asAnon(`SELECT * FROM public.students`); } catch (e) { direct = e.message; }
ok("anon still cannot read students directly", direct !== null, direct ?? "it could");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
