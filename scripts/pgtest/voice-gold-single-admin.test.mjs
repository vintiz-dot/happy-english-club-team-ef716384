// Upgrade and behaviour check for 20261216083500_voice_gold_single_admin.sql:
//   - installs over 20261211213000_voice_gold_set.sql, and a second time; helper stays revoked;
//   - an existing single-admin answer (and "several" ticks) immediately becomes final (how = 'single');
//   - existing agreed, third-look, and disputed rows keep their states; a disputed row can still be decided;
//   - a second admin cannot overwrite or duplicate an already-answered turn; the same admin can still edit theirs;
//   - voice_gold_next skips answered turns, orders newest lesson -> recording -> mic -> time, and returns `next`;
//   - voice_gold_progress reports `single`, `one = 0`, `for_me`, and `final`;
//   - voice_gold_export includes single-admin final turns; removing a child reopens their turns.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const BASE = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "20261211213000_voice_gold_set"].map(find);
const UPGRADE = find("20261216083500_voice_gold_single_admin");
if (BASE.some((f) => !f) || !UPGRADE) { console.log("missing migration arg"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "voice-roll-call.test.mjs"), "utf8");
const at = sibling.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const PRELUDE = sibling.slice(at, sibling.indexOf("\n`;", at));

const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
for (const f of BASE.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of BASE.slice(2)) await db.exec(readFileSync(f, "utf8"));

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN_A = U(1), ADMIN_B = U(2), ADMIN_C = U(3), TEACHER = U(4);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN_A, ADMIN_B, ADMIN_C, TEACHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'admin'),($3,'admin'),($4,'teacher')`, [ADMIN_A, ADMIN_B, ADMIN_C, TEACHER]);
const tMine = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [TEACHER])).id;
const CLS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Class A', $1) RETURNING id`, [tMine])).id;
const kid = async (name) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1,$2,'2026-01-01')`, [id, CLS]);
  await q(`INSERT INTO public.lesson_monitor_voiceprint_consents (student_id, status, note, recorded_by) VALUES ($1,'granted','form',$2)`, [id, ADMIN_A]);
  return id;
};
const K1 = await kid("Child One"), K2 = await kid("Child Two");
const raw = async (s, p) => { await db.exec(`SET session_replication_role = replica`); try { return await q(s, p); } finally { await db.exec(`SET session_replication_role = origin`); } };
const makeRec = async (day) => {
  const ses = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time) VALUES ($1,$2,$3,'16:15','17:45') RETURNING id`, [CLS, tMine, day])).id;
  const rec = (await raw(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id,
    session_date, scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec,
    clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
    VALUES ($1,$2,$2,$3, now() - interval '3 h', now() - interval '90 min', now() - interval '4 h', now() - interval '1 h', 'complete', 'opus-webm', 6000000,
    100, 5000, 600000, 0.5, $4, now() + interval '30 days', now() - interval '3 h', 0) RETURNING id`, [CLS, ses, day, TEACHER]))[0].id;
  await raw(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date, teacher_user_id, made_by, job_version, body)
    VALUES ($1,$2,$3,$4,$5,$6,'test',$7::jsonb)`, [rec, CLS, ses, day, TEACHER, ADMIN_A, JSON.stringify({ lesson: { offset_s: 0, duration_s: 5400 }, lines: [] })]);
  return rec;
};
const REC_NEW = await makeRec("2026-12-08");
const REC_OLD = await makeRec("2026-12-01");

async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const call = async (uid, f, args = [], role) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(", ");
  return (await as(uid, () => db.query(`SELECT public.${f}(${ph}) v`, args), role)).rows[0].v;
};
const tryCall = async (uid, f, args = [], role) => { try { await call(uid, f, args, role); return null; } catch (e) { return e.message; } };
const stateOf = async (t) => one(`SELECT state, kind, student_id, how, among FROM public.voice_gold__state($1)`, [t]);
const idOf = async (rec, a) => (await one(`SELECT id FROM public.voice_gold_turns WHERE recording_id = $1 AND a_s = $2`, [rec, a])).id;

// Seed prior two-admin data before applying upgrade.
await call(ADMIN_A, "voice_gold_add_turns", [JSON.stringify([
  { rec: REC_NEW, mic: "mic1", a: 100, e: 103, stratum: "one_child_mic" },
  { rec: REC_NEW, mic: "mic1", a: 200, e: 203, stratum: "one_child_mic" },
  { rec: REC_NEW, mic: "mic1", a: 300, e: 303, stratum: "short" },
  { rec: REC_NEW, mic: "mic1", a: 400, e: 403, stratum: "short" },
  { rec: REC_NEW, mic: "mic1", a: 500, e: 503, stratum: "shared_mic" },
  { rec: REC_NEW, mic: "mic2", a: 60, e: 63, stratum: "one_child_mic" },
  { rec: REC_NEW, mic: "mic1", a: 600, e: 603, stratum: "one_child_mic" },
  { rec: REC_NEW, mic: "mic1", a: 610, e: 613, stratum: "one_child_mic" },
  { rec: REC_OLD, mic: "mic1", a: 10, e: 13, stratum: "one_child_mic" },
])]);
const T100 = await idOf(REC_NEW, 100), T200 = await idOf(REC_NEW, 200), T300 = await idOf(REC_NEW, 300),
  T400 = await idOf(REC_NEW, 400), T500 = await idOf(REC_NEW, 500), T_M2 = await idOf(REC_NEW, 60),
  T600 = await idOf(REC_NEW, 600), T610 = await idOf(REC_NEW, 610), T_OLD = await idOf(REC_OLD, 10);

await call(ADMIN_A, "voice_gold_label", [T100, "child", K1, null]); // single before upgrade
await call(ADMIN_A, "voice_gold_label", [T200, "child", K1, null]);
await call(ADMIN_B, "voice_gold_label", [T200, "child", K1, null]); // agreed
await call(ADMIN_A, "voice_gold_label", [T300, "child", K1, null]);
await call(ADMIN_B, "voice_gold_label", [T300, "teacher", null, null]); // disputed
await call(ADMIN_A, "voice_gold_label", [T400, "child", K1, null]);
await call(ADMIN_B, "voice_gold_label", [T400, "teacher", null, null]);
await call(ADMIN_C, "voice_gold_decide", [T400, "teacher", null, null]); // third
await call(ADMIN_A, "voice_gold_label", [T500, "several", null, [K2, K2]]); // single several

eq("before upgrade, single answer is 'one'", (await stateOf(T100)).state, "one");

// Apply upgrade twice (idempotent).
await db.exec(readFileSync(UPGRADE, "utf8"));
let again = null;
try { await db.exec(readFileSync(UPGRADE, "utf8")); } catch (e) { again = e.message; }
ok("upgrade installs and is idempotent", again === null, again ?? "");

const ex = async (role, f) => (await one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`])).x;
eq("helper stays revoked", [await ex("authenticated", "voice_gold__state(uuid)"), await ex("anon", "voice_gold__state(uuid)")], [false, false]);
eq("replaced RPCs stay authenticated yes, anon no",
  await Promise.all(["voice_gold_next()", "voice_gold_label(uuid,text,uuid,uuid[])", "voice_gold_progress()"].map(async (f) => [await ex("authenticated", f), await ex("anon", f)])),
  [[true, false], [true, false], [true, false]]);
refused("teacher still refused", await tryCall(TEACHER, "voice_gold_next"), /Admins only/);

eq("existing single answer becomes final ('single')", await stateOf(T100), { state: "final", kind: "child", student_id: K1, how: "single", among: [] });
eq("existing single 'several' becomes final with deduped ticks", await stateOf(T500), { state: "final", kind: "several", student_id: null, how: "single", among: [K2] });
eq("existing agreed stays final ('agreed')", await stateOf(T200), { state: "final", kind: "child", student_id: K1, how: "agreed", among: [] });
eq("existing disputed stays disputed", (await stateOf(T300)).state, "disputed");
eq("existing third look stays final ('third')", await stateOf(T400), { state: "final", kind: "teacher", student_id: null, how: "third", among: [] });

// Edit / duplicate rules.
eq("same admin can change their single answer", await call(ADMIN_A, "voice_gold_label", [T100, "child", K2, null]), { ok: true });
eq("updated answer is reflected immediately", (await stateOf(T100)).student_id, K2);
refused("second admin cannot add answer to already-answered turn", await tryCall(ADMIN_B, "voice_gold_label", [T100, "teacher", null, null]), /already been answered/);
eq("change back to K1", await call(ADMIN_A, "voice_gold_label", [T100, "child", K1, null]), { ok: true });
eq("disputed legacy turn can still be decided by third admin", await call(ADMIN_C, "voice_gold_decide", [T300, "child", K1, null]), { ok: true });

// Sequential ordering: REC_NEW mic1 600 -> mic1 610 -> mic2 60 -> REC_OLD mic1 10; skips T100 for ADMIN_B too.
const n1 = await call(ADMIN_B, "voice_gold_next");
eq("next returns newest-lesson mic1 600 and prefetches mic1 610", [n1.turn.id, n1.next.id], [T600, T610]);
await call(ADMIN_B, "voice_gold_label", [T600, "teacher", null, null]);
eq("new answer is immediately final ('single')", await stateOf(T600), { state: "final", kind: "teacher", student_id: null, how: "single", among: [] });
const n2 = await call(ADMIN_A, "voice_gold_next");
eq("other admin skips T600 and sees T610 -> T_M2", [n2.turn.id, n2.next.id], [T610, T_M2]);
await call(ADMIN_A, "voice_gold_label", [T610, "not_speech", null, null]);
const n3 = await call(ADMIN_A, "voice_gold_next");
eq("moves to mic2 then older lesson", [n3.turn.id, n3.next.id], [T_M2, T_OLD]);
await call(ADMIN_A, "voice_gold_label", [T_M2, "unclear", null, null]);
const n4 = await call(ADMIN_A, "voice_gold_next");
eq("last turn has next = null", [n4.turn.id, n4.next], [T_OLD, null]);

const prog = await call(ADMIN_A, "voice_gold_progress");
eq("progress counts single, agreed, third, one=0, for_me=1",
  { final: prog.final, single: prog.single, agreed: prog.agreed, third: prog.third, disputed: prog.disputed, one: prog.one, none: prog.none, for_me: prog.for_me, final_one_voice: prog.final_one_voice },
  { final: 8, single: 5, agreed: 1, third: 2, disputed: 0, one: 0, none: 1, for_me: 1, final_one_voice: 5 });

const exported = (await as(ADMIN_A, () => db.query(`SELECT rec, a::float a, how FROM public.voice_gold_export()`))).rows;
eq("export includes all 8 final turns including single", exported.length, 8);
ok("export has T100 as single", exported.some((r) => r.rec === REC_NEW && r.a === 100 && r.how === "single"));

// Deleting K1 removes their single label and reopens T100.
await raw(`DELETE FROM public.enrollments WHERE student_id = $1`, [K1]);
await q(`DELETE FROM public.students WHERE id = $1`, [K1]);
eq("removed child's single-admin turn reopens to none", (await stateOf(T100)).state, "none");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
