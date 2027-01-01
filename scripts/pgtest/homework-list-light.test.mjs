// The homework list without the homeworks' text, and one homework's text when it is opened:
// 20270102030000_homework_list_light.sql beside the installed get_student_homeworks (20261122150000). Made-up people.
//   - apart from `body`, the same homeworks in the same order for an admin, the teacher, the child and the parent;
//   - another child, another family, somebody signed out: nothing from either new function;
//   - a homework the child may not see is refused; the text that opens is exactly the stored one, pictures included;
//   - the list stays small with 5 MB pictures in it, and its preview never holds a tag or a picture.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const mig = (f) => readFileSync(resolve(here, "../../supabase/migrations", f), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => ok(n, JSON.stringify(g) === JSON.stringify(w), JSON.stringify(g) === JSON.stringify(w) ? "" : `got ${JSON.stringify(g).slice(0, 300)}, want ${JSON.stringify(w).slice(0, 300)}`);

// The same stand-in tables as the hand-in's own test.
const sibling = readFileSync(resolve(here, "student-homework-journey.test.mjs"), "utf8");
const a0 = sibling.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const id = async (s, p) => (await q(s, p))[0].id;
await db.exec(sibling.slice(a0, sibling.indexOf("\n`;", a0)));
await db.exec(mig("20261116095000_homework_grade_staff_only.sql"));
await db.exec(mig("20261122150000_homework_for_present.sql"));
await db.exec(mig("20270102030000_homework_list_light.sql"));
await db.exec(mig("20270102030000_homework_list_light.sql"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.get_student_homeworks(uuid) TO authenticated`);

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [ADMIN, TEACHER, RUBY_LOGIN, PARENT, LEO_LOGIN, OTHER_PARENT, OTHER_TEACHER] = [1, 2, 3, 4, 5, 6, 7].map(U);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, TEACHER, RUBY_LOGIN, PARENT, LEO_LOGIN, OTHER_PARENT, OTHER_TEACHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin')`, [ADMIN]);
const teacher = await id(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [TEACHER]);
await q(`INSERT INTO public.teachers (user_id) VALUES ($1)`, [OTHER_TEACHER]);
const klass = (n) => id(`INSERT INTO public.classes (name, default_teacher_id) VALUES ($1,$2) RETURNING id`, [n, teacher]);
const COMET = await klass("Comet"), OLD = await klass("Old class"), ROCKET = await klass("Rocket");
await q(`INSERT INTO public.sessions (class_id, teacher_id) VALUES ($1,$2)`, [COMET, teacher]);
const fam = await id(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [PARENT]);
const fam2 = await id(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [OTHER_PARENT]);
const RUBY = await id(`INSERT INTO public.students (full_name, linked_user_id, family_id) VALUES ('Ruby',$1,$2) RETURNING id`, [RUBY_LOGIN, fam]);
const LEO = await id(`INSERT INTO public.students (full_name, linked_user_id, family_id) VALUES ('Leo',$1,$2) RETURNING id`, [LEO_LOGIN, fam2]);
await q(`INSERT INTO public.enrollments (student_id, class_id, end_date) VALUES ($1,$2,NULL),($1,$3,'2026-01-01'),($4,$5,NULL)`, [RUBY, COMET, OLD, LEO, ROCKET]);
const DAISY = await id(`INSERT INTO public.students (full_name) VALUES ('Daisy') RETURNING id`);
await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [DAISY, COMET]);
const hw = (c, title, body, days, who = null) => id(`INSERT INTO public.homeworks (class_id, title, body, due_date, created_at, student_ids) VALUES ($1,$2,$3,'2026-12-31', '2026-12-01'::timestamptz - $4 * interval '1 hour', $5) RETURNING id`, [c, title, body, days, who]);
// 40 homeworks, 9 with pictures pasted as text, one of 5 MB (random, as a picture is: it does not pack small)
const picture = (bytes) => `<p>Look &amp; write:</p><p><img src="data:image/png;base64,${Buffer.from(crypto.getRandomValues(new Uint8Array(65536))).toString("base64").repeat(Math.ceil(bytes / 87384)).slice(0, bytes)}"></p><p>Then say it.</p>`;
const BIG = picture(5 * 1024 * 1024);
const big = await hw(COMET, "Big picture", BIG, 0);
for (let i = 1; i < 9; i++) await hw(COMET, `Picture ${i}`, picture(300 * 1024), i);
for (let i = 9; i < 38; i++) await hw(COMET, `Read ${i}`, `<h3>Unit ${i}</h3><ul><li>Read &quot;the fox&quot;</li></ul>` + "<p>word </p>".repeat(60), i);
await hw(COMET, "No text", null, 38); await hw(COMET, "Empty text", "", 39);
const notRubys = await hw(COMET, "For others", "<p>secret</p>", 40, [DAISY]);
const leftClass = await hw(OLD, "A class she left", "<p>old</p>", 41);
const rocket = await hw(ROCKET, "Leo's class", "<p>leo</p>", 42);
await q(`INSERT INTO public.homework_files (homework_id, file_name, storage_key, size_bytes) VALUES ($1,'sheet.pdf','k1',10)`, [big]);
await q(`INSERT INTO public.homework_submissions (homework_id, student_id, submission_text, grade, graded_at) VALUES ($1,$2,'my answer','A',now())`, [big, RUBY]);

async function as(uid, sql, p, role = "authenticated") {
  await db.exec("BEGIN");
  try {
    await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]); await db.exec(`SET LOCAL ROLE ${role}`);
    return (await q(sql, p))[0].r;
  } catch (e) { return `refused: ${e.message}`; } finally { await db.exec("ROLLBACK"); }
}
const light = (uid, sid, role) => as(uid, `SELECT public.get_student_homework_list($1) AS r`, [sid], role);
const full = (uid, sid) => as(uid, `SELECT public.get_student_homeworks($1) AS r`, [sid]);
const body = (uid, sid, h, role) => as(uid, `SELECT public.get_homework_body($1,$2) AS r`, [sid, h], role);

console.log("=== the same homeworks, in the same order ===");
const strip = (r) => ({ homeworks: r.homeworks.map(({ body, has_body, body_preview, ...h }) => h), submissions: r.submissions });
for (const [who, uid] of [["an admin", ADMIN], ["the teacher", TEACHER], ["the child", RUBY_LOGIN], ["the parent", PARENT]]) {
  const o = await full(uid, RUBY), n = await light(uid, RUBY);
  eq(`${who}: all 40, and everything but the text is the same`, [n.homeworks.length, strip(n)], [40, strip(o)]);
  if (who !== "the child") continue;
  ok("whether there is a text is right for each", n.homeworks.every((h, i) => h.has_body === !!o.homeworks[i].body && !("body" in h)));
  const size = JSON.stringify(n).length;
  ok("the list is under 200 KB (the old one is over 7 MB)", size < 200 * 1024 && JSON.stringify(o).length > 7e6, `${size} and ${JSON.stringify(o).length}`);
  ok("no preview holds a tag or a picture, none is over 200", n.homeworks.every((h) => !/<|base64|&\w+;/.test(h.body_preview) && h.body_preview.length <= 200));
  eq("a preview reads as the text begins", [n.homeworks[0].body_preview, n.homeworks[9].body_preview.slice(0, 26)], ["Look & write:", 'Unit 9 Read "the fox" word']);
}

console.log("=== opening one ===");
for (const [who, uid] of [["admin", ADMIN], ["teacher", TEACHER], ["child", RUBY_LOGIN], ["parent", PARENT]]) {
  const r = await body(uid, RUBY, big);
  ok(`${who}: exactly the stored text, pictures included`, r.body === BIG && r.class_id === COMET && r.due_date === "2026-12-31");
}

console.log("=== nobody else ===");
for (const [who, uid, role] of [["another child", LEO_LOGIN], ["another family", OTHER_PARENT], ["a teacher of other classes", OTHER_TEACHER], ["signed in without an id", null], ["not signed in", null, "anon"]]) {
  eq(`${who}: no list, no text`, [await light(uid, RUBY, role), await body(uid, RUBY, big, role)].map((r) => /^refused: (Access denied|permission denied)/.test(r)), [true, true]);
}
eq("for the child herself: one set for others, one of a class she left, one of another class, one that is not there: refused",
  await Promise.all([]).then(async () => { const o = []; for (const h of [notRubys, leftClass, rocket, U(9)]) o.push(await body(RUBY_LOGIN, RUBY, h)); return o; }), Array(4).fill("refused: Access denied"));
eq("the two helpers are closed", await q(`SELECT proname, has_function_privilege('authenticated', oid, 'EXECUTE') AS a, has_function_privilege('anon', oid, 'EXECUTE') AS b FROM pg_proc WHERE proname IN ('homework__may_read','homework__preview') ORDER BY 1`),
  [{ proname: "homework__may_read", a: false, b: false }, { proname: "homework__preview", a: false, b: false }]);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
