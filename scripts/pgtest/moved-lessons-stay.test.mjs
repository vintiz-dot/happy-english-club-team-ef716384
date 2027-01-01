// A lesson that was moved stays moved (12 Dec 2026).
//
//   node scripts/pgtest/moved-lessons-stay.test.mjs \
//     supabase/migrations/20261009130000_audit_every_admin_action.sql \
//     supabase/migrations/20261027090000_cancelled_lesson_attendance_guard.sql \
//     supabase/migrations/20261106090000_attendance_enrollment_guard.sql \
//     supabase/migrations/20261112090000_session_held_evidence.sql \
//     supabase/migrations/20261112091000_session_cancel_guard.sql \
//     supabase/migrations/20261106120000_invoice_tuition_freeze.sql \
//     supabase/migrations/20261114090000_d4_floors.sql \
//     supabase/migrations/20261114091000_d4_core_register.sql \
//     supabase/migrations/20261114093000_d4_lesson_pay_guard.sql \
//     supabase/migrations/20261212031000_moved_lessons_stay.sql
//
// The REAL guard migrations (D1, D2, D4 1a, 1b and 3A) on the D4 prelude, then the fix, which is always the
// LAST file. Every way a lesson's date or start time is written in SQL is driven as the app drives it:
//   * Move: session_change_preview + move_session_checked, as a signed-in admin;
//   * a new time on the same day: the admin's plain UPDATE (what manage-session does when the guard says the
//     change is not a move);
//   * the checked change of times: money_change_preview + money_change_checked ('session', 'retime').
// Before the fix none of them marks the lesson manual, which is why the morning rebuild deleted it. After it
// each one does, the slot the lesson left is remembered for the rebuild, the guards answer as before, and a
// lesson nobody moved is still an ordinary timetable lesson.
//
// The rebuild itself (the real schedule-sessions over these rows) is moved-lessons-rebuild.test.mjs.
// Lesson times are fixed times on days counted from today on the Hanoi clock, so no case depends on the hour
// the suite runs at.
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { D2_PRELUDE, D4_PEOPLE, sqlOf, harness } from './d4-prelude.mjs';

const files = process.argv.slice(2);
if (files.length < 10) {
  console.error('usage: moved-lessons-stay.test.mjs <audit> <cancel guard> <enrollment guard> <D1> <D2> <freeze> <1a> <1b> <3A> <20261212031000_moved_lessons_stay.sql>');
  process.exit(2);
}
const fixFile = files[files.length - 1];
const before = files.slice(0, -1);

let db = null;
const H = harness(() => db);
const { ok, section, as, tryIt, clock } = H;
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), { got, want });

db = new PGlite();
await db.exec(D2_PRELUDE);
await db.exec(D4_PEOPLE);
await db.exec(`SET TIME ZONE 'UTC'`);            // as on Supabase
for (const f of before) await db.exec(sqlOf(f));

const ADMIN = randomUUID();
const TEACHER_USER = randomUUID();
const TEACHER = randomUUID();
const REASON = 'The teacher is away that afternoon';
await db.query(`INSERT INTO public.user_roles VALUES ($1, 'admin'), ($2, 'teacher')`, [ADMIN, TEACHER_USER]);

const asAdmin = (sql, params) => as(ADMIN, 'authenticated', 'authenticated', sql, params);
const asService = (sql, params) => as(null, 'service_role', 'service_role', sql, params);
const day = async (n) => (await clock(n)).date;

/** A timetable lesson (is_manual false) in a class of its own, `days` from today, at a fixed time. */
async function lesson(days, { start = '17:30', end = '19:00', status = 'Scheduled', manual = null } = {}) {
  const classId = randomUUID();
  await db.query(`INSERT INTO public.classes(id, default_teacher_user) VALUES ($1, $2)`, [classId, TEACHER_USER]);
  const date = await day(days);
  const { rows } = await db.query(
    `INSERT INTO public.sessions(class_id, date, start_time, end_time, teacher_id, is_manual, manual_reason)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [classId, date, start, end, TEACHER, manual !== null, manual]);
  const id = rows[0].id;
  if (status === 'Held') {
    // The register is saved by the teacher, then the lesson is Held (owner lane: the fixture, not a case).
    await db.query(`INSERT INTO public.attendance(session_id, student_id, status, marked_by) VALUES ($1, $2, 'Present', $3)`,
      [id, randomUUID(), TEACHER_USER]);
    await db.query(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [id]);
  }
  return { id, classId, date, start: `${start}:00`, end: `${end}:00` };
}
const row = async (id) => (await db.query(
  `SELECT to_char(date, 'YYYY-MM-DD') AS date, start_time::text AS start, end_time::text AS "end", status::text AS status,
          is_manual, manual_reason, to_jsonb(s) AS j
     FROM public.sessions s WHERE id = $1`, [id])).rows[0];
/** What the rebuild reads of a lesson. */
const kept = async (id) => {
  const r = await row(id);
  return { status: r.status, is_manual: r.is_manual, manual_reason: r.manual_reason,
           moved_from_date: r.j.moved_from_date ?? null, moved_from_start_time: r.j.moved_from_start_time ?? null };
};

/** Move, as the app does it: preview for the token, then the checked call. */
async function move(id, date, start, end) {
  const p = (await asAdmin(`SELECT public.session_change_preview($1, 'move', $2::jsonb) r`,
    [id, JSON.stringify({ date, start_time: start, end_time: end })])).rows[0].r;
  return tryIt(async () => (await asAdmin(
    `SELECT public.move_session_checked($1, $2::date, $3::time, $4::time, $5, $6, true, $7) r`,
    [id, date, start, end, REASON, p.token, p.tier === 3 ? 'Correction: the lesson was entered on the wrong day' : null])).rows[0].r);
}
/** The checked change of a lesson's times ('session', 'retime'). */
async function retime(id, start, end) {
  const args = JSON.stringify({ session_id: id, start_time: start, end_time: end });
  const p = (await asAdmin(`SELECT public.money_change_preview('session', 'retime', $1::jsonb) r`, [args])).rows[0].r;
  const r = await tryIt(async () => (await asAdmin(
    `SELECT public.money_change_checked('session', 'retime', $1::jsonb, $2, $3, true, $4) r`,
    [args, REASON, p.token, p.tier === 3 ? 'Correction: the lesson ran at another time' : null])).rows[0].r);
  return { plan: p, ...r };
}
/** A new time on the same day as manage-session writes it when the guard calls it "not a move". */
const plainTime = (id, start, end) => tryIt(() => asAdmin(
  `UPDATE public.sessions SET start_time = $2, end_time = $3, updated_by = $4 WHERE id = $1 RETURNING id`, [id, start, end, ADMIN]));

// ------------------------------------------------------------ the fault
const old = {};
await section('before the fix', async () => {
  const a = await lesson(3);
  const to = await day(5);
  const r = await move(a.id, to, '17:30', '19:00');
  ok('before: Move works', r.ok?.action === 'move', r);
  eq('before: the moved lesson is not manual, so the morning rebuild deletes it (the fault)',
     { date: (await row(a.id)).date, is_manual: (await row(a.id)).is_manual }, { date: to, is_manual: false });
  old.moved = a.id;

  const b = await lesson(1);
  const u = await plainTime(b.id, '18:00', '19:30');
  ok('before: a new time on the same day is a plain update', u.ok?.rows?.length === 1, u);
  eq('before: that lesson is not manual either', (await row(b.id)).is_manual, false);
  old.retimed = b.id;

  const c = await lesson(-10);
  const t = await retime(c.id, '18:00', '19:30');
  ok('before: the checked change of times works on an old lesson', t.ok?.written === 1, t);
  eq('before: and leaves it not manual', (await row(c.id)).is_manual, false);
});

// -------------------------------------------------------------- the fix
await db.exec(sqlOf(fixFile));

await section('the file changes no row', async () => {
  eq('a lesson moved before today is as it was (not manual, no slot remembered)', await kept(old.moved),
     { status: 'Scheduled', is_manual: false, manual_reason: null, moved_from_date: null, moved_from_start_time: null });
  eq('so is the one given a new time', await kept(old.retimed),
     { status: 'Scheduled', is_manual: false, manual_reason: null, moved_from_date: null, moved_from_start_time: null });
});

await section('Move', async () => {
  const a = await lesson(3);
  const to = await day(5);
  const r = await move(a.id, to, '18:00', '19:30');
  ok('Move still goes through the guard and is recorded', r.ok?.action === 'move' && !!r.ok?.override_id, r);
  const after = await row(a.id);
  eq('the lesson is on its new day and time', { date: after.date, start: after.start, end: after.end },
     { date: to, start: '18:00:00', end: '19:30:00' });
  eq('it is manual now, with the reason Moved, and the slot it left is remembered', await kept(a.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: a.date, moved_from_start_time: a.start });
  eq('the audit row of the move is there, once',
     (await db.query(`SELECT count(*)::int n FROM public.session_cancel_overrides WHERE session_id = $1 AND action = 'move'`, [a.id])).rows[0].n, 1);

  // moved again: it still belongs to the slot it first left
  const again = await day(6);
  const r2 = await move(a.id, again, '18:00', '19:30');
  ok('it can be moved again', r2.ok?.action === 'move', r2);
  eq('a lesson moved twice still remembers the first slot', await kept(a.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: a.date, moved_from_start_time: a.start });

  // back to its slot: stays manual (the rebuild leaves it alone), the slot is still its own
  const r3 = await move(a.id, a.date, '17:30', '19:00');
  ok('it can be moved back to its slot', r3.ok?.action === 'move', r3);
  eq('moved back, it stays manual', await kept(a.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: a.date, moved_from_start_time: a.start });
});

await section('a new time on the same day', async () => {
  const b = await lesson(1);
  const u = await plainTime(b.id, '18:00', '19:30');
  ok('the plain update is accepted', u.ok?.rows?.length === 1, u);
  eq('the lesson is manual now and remembers its slot', await kept(b.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: b.date, moved_from_start_time: b.start });

  // today's lesson, written by the lesson's own teacher (RLS lets a teacher update their Scheduled lesson)
  const c = await lesson(2);
  const t = await tryIt(() => as(TEACHER_USER, 'authenticated', 'authenticated',
    `UPDATE public.sessions SET start_time = '16:00', end_time = '17:30' WHERE id = $1 RETURNING id`, [c.id]));
  ok('a teacher\'s new time for their own coming lesson is accepted', t.ok?.rows?.length === 1, t);
  eq('and is kept the same way', await kept(c.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: c.date, moved_from_start_time: c.start });
});

await section('the checked change of times', async () => {
  // a lesson that ended more than a week ago and is still Scheduled: a checked kind (reason, confirm)
  const c = await lesson(-10);
  const t = await retime(c.id, '18:00', '19:30');
  ok('retime of an old Scheduled lesson is a checked change', t.plan?.kind === 'retime' && t.ok?.written === 1, t);
  eq('it is manual afterwards and remembers its slot', await kept(c.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: c.date, moved_from_start_time: c.start });

  // a coming lesson through the same call: free (no kind), same result
  const d = await lesson(4);
  const t2 = await retime(d.id, '18:00', '19:30');
  ok('retime of a coming lesson is written', t2.ok?.written === 1, t2);
  eq('and marks it manual too', await kept(d.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: d.date, moved_from_start_time: d.start });

  // a Held lesson: the rebuild never deletes one, so it is not made manual; the slot it left is remembered
  const h = await lesson(-10, { status: 'Held' });
  const t3 = await retime(h.id, '18:00', '19:30');
  ok('retime of a Held lesson is a checked change', t3.plan?.kind === 'retime' && t3.ok?.written === 1, t3);
  eq('a Held lesson is not marked manual; its old slot is remembered', await kept(h.id),
     { status: 'Held', is_manual: false, manual_reason: null, moved_from_date: h.date, moved_from_start_time: h.start });
});

await section('what is not a move', async () => {
  const a = await lesson(2);
  eq('a lesson nobody touched is an ordinary timetable lesson', await kept(a.id),
     { status: 'Scheduled', is_manual: false, manual_reason: null, moved_from_date: null, moved_from_start_time: null });

  const u = await tryIt(() => asAdmin(`UPDATE public.sessions SET end_time = '19:30', notes = 'longer today' WHERE id = $1 RETURNING id`, [a.id]));
  ok('a new end time alone is accepted', u.ok?.rows?.length === 1, u);
  eq('and is not a move: the lesson keeps its slot and stays a timetable lesson', await kept(a.id),
     { status: 'Scheduled', is_manual: false, manual_reason: null, moved_from_date: null, moved_from_start_time: null });

  const other = randomUUID();
  const t = await tryIt(() => asAdmin(`UPDATE public.sessions SET teacher_id = $2 WHERE id = $1 RETURNING id`, [a.id, other]));
  ok('another teacher for a coming lesson is accepted', t.ok?.rows?.length === 1, t);
  eq('and does not touch is_manual here', (await kept(a.id)).is_manual, false);

  // the rebuild's "include held" correction: same start, new end, on a Held lesson of this week, as the service role
  const h = await lesson(-1, { status: 'Held' });
  const s = await tryIt(() => asService(
    `UPDATE public.sessions SET start_time = '17:30:00', end_time = '19:30:00', updated_by = NULL WHERE id = $1 RETURNING id`, [h.id]));
  ok('the rebuild\'s end-time correction of a Held lesson is accepted', s.ok?.rows?.length === 1, s);
  eq('and leaves the Held lesson as it was: not manual, nothing remembered', await kept(h.id),
     { status: 'Held', is_manual: false, manual_reason: null, moved_from_date: null, moved_from_start_time: null });

  // Scheduled -> Held on a started lesson with a saved register
  const y = await lesson(-1);
  await db.query(`INSERT INTO public.attendance(session_id, student_id, status, marked_by) VALUES ($1, $2, 'Present', $3)`,
    [y.id, randomUUID(), TEACHER_USER]);
  const hold = await tryIt(() => asAdmin(`UPDATE public.sessions SET status = 'Held' WHERE id = $1 RETURNING status`, [y.id]));
  eq('holding a lesson is accepted and is not a move', [hold.ok?.rows?.[0]?.status, (await kept(y.id)).is_manual], ['Held', false]);
});

await section('a reason already there, and writes the guard refuses', async () => {
  const m = await lesson(3, { manual: 'Extra lesson before the exam' });
  const to = await day(4);
  const r = await move(m.id, to, '17:30', '19:00');
  ok('a manual lesson can be moved', r.ok?.action === 'move', r);
  eq('its own reason is kept', await kept(m.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Extra lesson before the exam', moved_from_date: m.date, moved_from_start_time: m.start });

  // a signed-in person changing the date without Move: refused by D2, nothing written
  const a = await lesson(3);
  const raw = await tryIt(() => asAdmin(`UPDATE public.sessions SET date = $2 WHERE id = $1 RETURNING id`, [a.id, to]));
  eq('a date changed without Move is still refused (HC020)', raw.code, 'HC020');
  eq('and the lesson is untouched', await kept(a.id),
     { status: 'Scheduled', is_manual: false, manual_reason: null, moved_from_date: null, moved_from_start_time: null });

  // a Held lesson's times without the checked path: refused by the pay guard
  const h = await lesson(-10, { status: 'Held' });
  const rawH = await plainTime(h.id, '18:00', '19:30');
  eq('a Held lesson\'s times changed without the checked path are still refused (HC020)', rawH.code, 'HC020');
  eq('and it is untouched', await kept(h.id),
     { status: 'Held', is_manual: false, manual_reason: null, moved_from_date: null, moved_from_start_time: null });

  // automation moving a coming lesson with no evidence (D2's raw lane): allowed as before, and kept
  const s = await lesson(3);
  const auto = await tryIt(() => asService(`UPDATE public.sessions SET date = $2 WHERE id = $1 RETURNING id`, [s.id, to]));
  ok('automation may still move a coming lesson that has no evidence', auto.ok?.rows?.length === 1, auto);
  eq('that lesson is kept too', await kept(s.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: s.date, moved_from_start_time: s.start });
});

await section('the guards are as they were', async () => {
  const order = (await db.query(`
    SELECT t.tgname FROM pg_trigger t
     WHERE t.tgrelid = 'public.sessions'::regclass AND NOT t.tgisinternal
       AND (t.tgtype & 2) <> 0 AND (t.tgtype & 16) <> 0          -- BEFORE, UPDATE
     ORDER BY t.tgname COLLATE "C"`)).rows.map((r) => r.tgname);
  eq('this trigger fires after every guard (BEFORE UPDATE triggers in firing order)', order,
     ['update_sessions_updated_at', 'validate_session_status_trigger', 'zz0_session_evidence_keep',
      'zz2_session_pay_guard', 'zz_session_change_guard_upd', 'zzz_session_moved_stays']);
  const d2 = (await asAdmin(`SELECT public.session_cancel_guard_status() r`)).rows[0].r;
  const d4 = (await asAdmin(`SELECT public.d4_guard_status() r`)).rows[0].r;
  eq('the cancellation guard and the money guard both report ok', [d2.ok, d4.ok], [true, true]);
  const f = (await db.query(`
    SELECT p.prosecdef AS definer, p.proconfig::text AS config,
           has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated
      FROM pg_proc p WHERE p.oid = 'public.session_moved_stays()'::regprocedure`)).rows[0];
  eq('the trigger function runs as the writer, search_path public, and nobody may call it',
     f, { definer: false, config: '{search_path=public}', anon: false, authenticated: false });
});

await section('running the file twice', async () => {
  await db.exec(sqlOf(fixFile));
  const n = (await db.query(`SELECT count(*)::int n FROM pg_trigger WHERE tgrelid = 'public.sessions'::regclass AND tgname = 'zzz_session_moved_stays'`)).rows[0].n;
  eq('leaves one trigger', n, 1);
  const b = await lesson(1);
  await plainTime(b.id, '18:00', '19:30');
  eq('that still keeps a lesson given a new time', await kept(b.id),
     { status: 'Scheduled', is_manual: true, manual_reason: 'Moved', moved_from_date: b.date, moved_from_start_time: b.start });
});

await db.close();
const { pass, fail } = H.counts();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
