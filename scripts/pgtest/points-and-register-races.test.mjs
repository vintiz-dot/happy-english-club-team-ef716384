// Two faults of the bug audit (2 Jan 2027).
//
// B5: two points for one child at the same moment; the month's total could miss one. recompute_student_points now takes
//     a lock for the child, class and month first. This database has one connection, so the race itself is not
//     run here: the test only sees that the lock is taken and held, and that the sums are as before. It was run by hand
//     on 2 Jan 2027 on a throwaway PostgreSQL 16, two connections each giving 5 points and committing 0.1 s later:
//     the total was right in 0 of 10 tries with the old function and in 10 of 10 with this one.
// B6: an attendance tap kept on a device while the server was away overwrote a mark made after it. Runs the real
//     mark-attendance function and the real outbox over a small made-up register.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [OLD, FIX] = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x !== "" ? ` :: ${JSON.stringify(x)}` : ""}`); c ? pass++ : fail++; };
if (!/student_points_one_at_a_time/.test(FIX ?? "")) { console.log("needs its two migrations\n0 passed, 1 failed"); process.exit(1); }

console.log("B5: the month's total, one save at a time");
{
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE TABLE public.point_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid, type text, points integer, date date,
      CONSTRAINT point_transactions_type_check CHECK (type <> ''));
    CREATE TABLE public.student_points (student_id uuid, class_id uuid, month text, homework_points integer, participation_points integer,
      reading_theory_points integer, vocabulary_quiz_points integer, updated_at timestamptz, UNIQUE (student_id, class_id, month));`);
  await db.exec(readFileSync(OLD, "utf8"));
  const S = "00000000-0000-4000-8000-000000000001", C = "00000000-0000-4000-8000-000000000002";
  const locks = async () => db.transaction(async (tx) => {
    await tx.query("SELECT public.recompute_student_points($1, $2, '2027-01')", [S, C]);
    return (await tx.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory'")).rows[0].n;
  });
  ok("before: no lock", (await locks()) === 0);
  await db.exec(readFileSync(FIX, "utf8"));
  ok("after: one lock, held until the save is done", (await locks()) === 1);
  await db.query(`INSERT INTO public.point_transactions (student_id, class_id, type, points, date) VALUES
    ($1,$2,'homework',10,'2027-01-02'),($1,$2,'participation',5,'2027-01-02'),($1,$2,'engagement',1,'2027-01-31'),($1,$2,'reading_theory',3,'2027-01-02'),
    ($1,$2,'vocabulary_quiz',2,'2027-01-02'),($1,$2,'participation',99,'2026-12-31')`, [S, C]);
  await db.query("SELECT public.recompute_student_points($1, $2, '2027-01')", [S, C]);
  const row = (await db.query("SELECT * FROM public.student_points WHERE month = '2027-01'")).rows[0];
  ok("the sums are as before", [row.homework_points, row.participation_points, row.reading_theory_points, row.vocabulary_quiz_points].join() === "10,6,3,2", row);
  const may = async (role) => (await db.query("SELECT has_function_privilege($1, 'public.recompute_student_points(uuid, uuid, text)', 'EXECUTE') AS y", [role])).rows[0].y;
  ok("nobody signed in may call it, the server may", !(await may("anon")) && !(await may("authenticated")) && (await may("service_role")));
  const body = (f) => /CREATE OR REPLACE FUNCTION public\.recompute_student_points[\s\S]*?END \$\$;/.exec(readFileSync(f, "utf8"))[0];
  ok("and nothing else in it changed", body(FIX).replace(/\n  -- One at a time[\s\S]*?p_month, 0\)\);\n/, "") === body(OLD));
  await db.close();
}

console.log("B6: a tap that comes in late");
const work = mkdtempSync(join(tmpdir(), "hec-late-tap-"));
const LESSON = "00000000-0000-4000-8000-000000000010", KID = "00000000-0000-4000-8000-000000000011", KID2 = "00000000-0000-4000-8000-000000000012";
const minutes = (n) => Date.UTC(2027, 0, 4, 10, 0) + n * 60_000; // 17:00 in Hanoi, plus n
let clock = minutes(0), person = "teacher-a";
const register = new Map();
globalThis.hecLate = {
  handler: null,
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: person } }, error: null }) },
    rpc: async (n) => ({ data: n === "is_teacher_of_class" ? true : [], error: null }),
    from(table) {
      let write = null;
      const answer = () => {
        if (table === "user_roles") return [{ role: "teacher" }];
        if (table === "sessions") return [{ id: LESSON, status: "Held", date: "2027-01-04", start_time: "17:00:00", end_time: "18:30:00", class_id: "c1" }];
        if (table === "attendance") { if (write) for (const r of write) register.set(r.student_id, r); return [...register.values()]; }
        return [];
      };
      const q = new Proxy({}, { get: (_t, k) => {
        if (k === "then") return (a, b) => Promise.resolve({ data: answer(), error: null }).then(a, b);
        if (k === "maybeSingle" || k === "single") return async () => ({ data: answer()[0] ?? null, error: null });
        return (...a) => { if (k === "upsert" && table === "attendance") write = a[0]; return q; };
      } });
      return q;
    },
  }),
};
globalThis.Deno = { env: { get: () => "x" }, serve: (h) => { globalThis.hecLate.handler = h; } };
const out = await build({
  entryPoints: [join(repo, "supabase/functions/mark-attendance/index.ts")], bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
  plugins: [{ name: "remote", setup(b) {
    b.onResolve({ filter: /^https:.*supabase-js/ }, () => ({ path: "client", namespace: "stub" }));
    b.onResolve({ filter: /^https:.*zod/ }, () => ({ path: require.resolve("zod") }));
    b.onResolve({ filter: /attendance-effects\.ts$/ }, () => ({ path: "effects", namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({ contents: path === "client" ? "export const createClient = globalThis.hecLate.createClient;" : "export const afterAttendanceMarked = async () => {};", loader: "js" }));
  } }],
});
writeFileSync(join(work, "fn.mjs"), out.outputFiles[0].text);
const realNow = Date.now;
Date.now = () => clock;
await import(pathToFileURL(join(work, "fn.mjs")).href);
const box = await build({ entryPoints: [join(repo, "src/lib/classroomOutbox.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
writeFileSync(join(work, "outbox.mjs"), box.outputFiles[0].text);
const O = await import(pathToFileURL(join(work, "outbox.mjs")).href);

let ip = 0;
const post = async (body) => {
  const r = await globalThis.hecLate.handler(new Request("http://x/", { method: "POST", headers: { Authorization: "Bearer t", "x-forwarded-for": `10.0.0.${++ip}` }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const device = (who, clockError = 0) => {
  const m = new Map();
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  const onItsClock = async (run) => { const was = Date.now; Date.now = () => clock + clockError; try { return await run(); } finally { Date.now = was; } };
  let online = true, n = 0;
  const deps = { insertIgnoringRepeats: async () => ({ ok: true }), markAttendance: async (body) => {
    if (!online) return { ok: false, status: 0, message: "" };
    person = who;
    const was = Date.now; Date.now = () => clock; // the server's clock is right
    try {
      const r = await post(body);
      return r.status === 200 ? { ok: true, data: r.body } : { ok: false, status: r.status, message: r.body.error };
    } finally { Date.now = was; }
  } };
  return {
    online: (on) => { online = on; },
    tap: (status, kid = KID) => onItsClock(() => O.sendOrKeep(storage, { kind: "attendance", id: `${who}-${++n}`, userId: who, classId: "c1", at: Date.now(), tries: 0, sessionId: LESSON, studentId: kid, status }, deps)),
    drain: () => onItsClock(() => O.drainOutbox(storage, who, deps)),
    left: () => O.readOutbox(storage, who),
  };
};
const mark = (kid = KID) => register.get(kid)?.status;

try {
  for (const [name, error] of [["its clock right", 0], ["its clock an hour slow", -3600_000], ["its clock an hour fast", 3600_000]]) {
    register.clear();
    const a = device("teacher-a", error), b = device("teacher-b");
    a.online(false); clock = minutes(30); await a.tap("Absent");
    clock = minutes(40); await b.tap("Present");
    a.online(true); clock = minutes(50); const r = await a.drain();
    ok(`offline Absent at 17:30, Present elsewhere at 17:40, back at 17:50 (${name}): Present stands`, mark() === "Present" && r.sent.length === 1 && a.left().length === 0, [mark(), r]);
  }
  register.clear();
  const a = device("teacher-a"), b = device("teacher-b");
  clock = minutes(30); await b.tap("Present");
  a.online(false); clock = minutes(40); await a.tap("Late");
  a.online(true); clock = minutes(50); await a.drain();
  ok("made after the other mark: it counts, as it always did", mark() === "Late");
  ok("... and the register says when it was made, not when it arrived", Math.abs(Date.parse(register.get(KID).marked_at) - minutes(40)) < 1000, register.get(KID));
  clock = minutes(55); await b.tap("Present");
  ok("a tap with the server there counts at once", mark() === "Present");

  register.clear(); a.online(false); b.online(false);
  clock = minutes(20); await a.tap("Absent"); clock = minutes(25); await b.tap("Present");
  a.online(true); b.online(true);
  clock = minutes(40); await b.drain(); clock = minutes(41); await a.drain();
  ok("two devices were away: the later tap stands whichever arrives first", mark() === "Present");

  register.clear(); register.set(KID, { student_id: KID, status: "Present", marked_by: null, marked_at: new Date(minutes(45)).toISOString() });
  a.online(false); clock = minutes(40); await a.tap("Absent"); a.online(true); clock = minutes(50); await a.drain();
  ok("a mark nobody made never beats a tap", mark() === "Absent");

  register.clear(); clock = minutes(30); await b.tap("Present"); clock = minutes(50);
  person = "teacher-a";
  let r = await post({ sessionId: LESSON, studentId: KID, status: "Late" });
  ok("no age sent (an older page): as before", r.status === 200 && r.body.count === 1 && mark() === "Late", r);
  r = await post({ sessionId: LESSON, studentId: KID, status: "Present", madeAgoMs: -3600_000 });
  ok("an age from the future counts as now", r.status === 200 && mark() === "Present" && Date.parse(register.get(KID).marked_at) === clock, r);
  r = await post({ sessionId: LESSON, batch: [{ studentId: KID, status: "Absent" }, { studentId: KID2, status: "Late" }], madeAgoMs: 600_000 });
  ok("several at once: only the newer one is left out, and the answer names it", r.body.count === 1 && r.body.newer?.join() === KID && mark() === "Present" && mark(KID2) === "Late", r);

  register.clear(); a.online(false); clock = minutes(0); await a.tap("Absent"); a.online(true); clock = minutes(37 * 60);
  const old = await a.drain();
  ok("a tap older than 36 hours is not sent, and the teacher is told", mark() === undefined && old.refused.length === 1 && /36 hours/.test(O.refusedWords(a.left()[0])), old);
} finally { Date.now = realNow; }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
