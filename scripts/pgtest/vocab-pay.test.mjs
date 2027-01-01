// Points for a saved or practised word are decided and written in one step (20270102053000_vocab_pay.sql): 30 a word,
// 200 practice points a Hanoi day, the service role only. PGlite has one connection, so two answers at the same
// moment cannot be tried here: the test only sees that the lock is taken before the reading.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const MIG = readFileSync(process.argv[2], "utf8");
let pass = 0, fail = 0;
const eq = (n, got, want) => { const c = JSON.stringify(got) === JSON.stringify(want); console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${c ? "" : ` :: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); c ? pass++ : fail++; };
const db = new PGlite();
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE TABLE public.point_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL, class_id uuid NOT NULL,
    points integer NOT NULL, type text NOT NULL, date date NOT NULL, created_by uuid, notes text);
  GRANT ALL ON public.point_transactions TO service_role;`);
await db.exec(MIG); await db.exec(MIG);
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const RUBY = U(1), LEO = U(2), CLASS = U(3), USER = U(4);
const pay = async (kid, word, kind, role = "service_role") => {
  await db.exec(`SET ROLE ${role}`);
  try { return (await db.query(`SELECT public.vocab_pay($1, $2, $3, $4, $5) n`, [kid, CLASS, USER, word, kind])).rows[0].n; }
  catch (e) { return e.code; } finally { await db.exec("RESET ROLE"); }
};
eq("a first save 10, then right answers up to 30 for the word", [await pay(RUBY, "cat", "save"), await pay(RUBY, "cat", "practice"), await pay(RUBY, "cat", "practice"), await pay(RUBY, "cat", "save")], [10, 20, 0, 0]);
eq("the rows are as they were: type, words, class, account, Hanoi day", (await db.query(`SELECT points, type, notes, class_id = '${CLASS}' c, created_by = '${USER}' u, date = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date d FROM public.point_transactions ORDER BY points`)).rows,
  [{ points: 10, type: "vocabulary_quiz", notes: "vocab save: cat", c: true, u: true, d: true }, { points: 20, type: "vocabulary_quiz", notes: "vocab practice: cat", c: true, u: true, d: true }]);
eq("no save: 20, then the last 10", [await pay(LEO, "dog", "practice"), await pay(LEO, "dog", "practice"), await pay(LEO, "dog", "practice")], [20, 10, 0]);
const odd = `rock, paper, "don't" (x)%_`;
eq("a word with a comma, quotes and an apostrophe is its own word", [await pay(RUBY, odd, "practice"), await pay(RUBY, odd, "practice"), await pay(RUBY, odd, "practice"), await pay(RUBY, "rock", "practice")], [20, 10, 0, 20]);
let got = 20 + 30 + 20; const given = [];
for (let i = 0; i < 9; i++) { const n = await pay(RUBY, `word${i}`, "practice"); given.push(n); got += n; }
eq("200 practice points a day, the last answer paid in part or not at all", [got, given], [200, [20, 20, 20, 20, 20, 20, 10, 0, 0]]);
eq("a save is not held by the day's practice limit", await pay(RUBY, "sun", "save"), 10);
eq("another child has their own day", await pay(LEO, "word8", "practice"), 20);
await db.exec(`UPDATE public.point_transactions SET date = date - 1 WHERE student_id = '${RUBY}'`);
eq("a new day starts again, the word's own 30 does not", [await pay(RUBY, "moon", "practice"), await pay(RUBY, "cat", "practice")], [20, 0]);
eq("signed-in and signed-out callers are refused", [await pay(LEO, "x", "save", "authenticated"), await pay(LEO, "x", "save", "anon")], ["42501", "42501"]);
eq("a wrong kind, no word, no class: refused", [await pay(LEO, "x", "gift"), await pay(LEO, " ", "save"), await pay(null, "x", "save")], ["22023", "22023", "22023"]);
eq("the lock on the child comes before the first reading", MIG.indexOf("pg_advisory_xact_lock(") > 0 && MIG.indexOf("pg_advisory_xact_lock(") < MIG.indexOf("SELECT COALESCE(sum(points)"), true);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
