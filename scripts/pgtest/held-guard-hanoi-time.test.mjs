// A lesson cannot be marked Held before it has started (12 Dec 2026).
//
//   node scripts/pgtest/held-guard-hanoi-time.test.mjs \
//     supabase/migrations/20251016045745_755294d2-f62d-468d-b15c-a3ad25c73da8.sql \
//     supabase/migrations/20261212020100_held_guard_hanoi_time.sql
//
// The first file is the trigger as production has had it since Oct 2025: it read "now" 7 hours ahead on a
// database whose time zone is UTC, so a lesson could be set Held from about 6 h 55 min before its start. The
// second file is the fix. Both are the REAL files, run in that order, with the time zone set to UTC as on
// Supabase. Lesson times are built from now() on the Hanoi clock as a (date, time) pair, so a case that crosses
// midnight is still run.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, value, extra) => {
  console.log(`  ${value ? 'PASS' : 'FAIL'} ${name}${!value && extra !== undefined ? `  -- ${JSON.stringify(extra).slice(0, 600)}` : ''}`);
  value ? pass++ : fail++;
};
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), { got, want });

const [oldFile, fixFile] = process.argv.slice(2);
if (!oldFile || !fixFile) {
  console.error('usage: held-guard-hanoi-time.test.mjs <20251016045745_...sql> <20261212020100_held_guard_hanoi_time.sql>');
  process.exit(2);
}
const sqlOf = (f) => readFileSync(f, 'utf8');

// The columns the trigger and the old file's one-time clean-up read.
const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE TYPE public.session_status AS ENUM ('Scheduled','Held','Canceled');
  CREATE TABLE public.sessions(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    date date NOT NULL, start_time time NOT NULL, end_time time NOT NULL,
    status public.session_status NOT NULL DEFAULT 'Scheduled', notes text,
    updated_at timestamptz NOT NULL DEFAULT now());
`;

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`SET TIME ZONE 'UTC'`);
eq('the database clock is UTC, as on Supabase', (await db.query(`SHOW TimeZone`)).rows[0].TimeZone, 'UTC');
await db.exec(sqlOf(oldFile));

/** A lesson that starts `minutes` from now on the Hanoi clock (negative: it started that long ago). */
async function lesson(minutes, status = 'Scheduled') {
  const { rows } = await db.query(
    `INSERT INTO public.sessions(date, start_time, end_time, status)
     SELECT t::date, t::time, (t + interval '90 minutes')::time, $2::public.session_status
       FROM (SELECT date_trunc('second', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') + make_interval(mins => $1::int) AS t) q
     RETURNING id, status`, [minutes, status]);
  return rows[0];
}
const hold = async (id) =>
  (await db.query(`UPDATE public.sessions SET status = 'Held' WHERE id = $1 RETURNING status`, [id])).rows[0].status;
const statusOf = async (id) => (await db.query(`SELECT status FROM public.sessions WHERE id = $1`, [id])).rows[0].status;

// ------------------------------------------------------------ the fault
{
  const in3h = await lesson(180);
  eq('before: a lesson that starts in 3 hours can be set Held (the fault)', await hold(in3h.id), 'Held');
  const in6h30 = await lesson(390);
  eq('before: and one that starts in 6 h 30 min', await hold(in6h30.id), 'Held');
  const in8h = await lesson(480);
  eq('before: only from about 7 hours ahead is it turned back', await hold(in8h.id), 'Scheduled');
  // Kept for "the fix changes no row" below.
  globalThis.heldEarly = in3h.id;
}

// -------------------------------------------------------------- the fix
await db.exec(sqlOf(fixFile));
eq('the fix changes no row: a lesson already Held stays Held when the file runs', await statusOf(globalThis.heldEarly), 'Held');

{
  const in3h = await lesson(180);
  eq('a lesson that starts in 3 hours is turned back to Scheduled', await hold(in3h.id), 'Scheduled');
  const in6h30 = await lesson(390);
  eq('one that starts in 6 h 30 min too', await hold(in6h30.id), 'Scheduled');
  const tomorrow = await lesson(24 * 60);
  eq('one that starts tomorrow too', await hold(tomorrow.id), 'Scheduled');
  const in2m = await lesson(2);
  eq('one that starts in 2 minutes too', await hold(in2m.id), 'Scheduled');
  const ago4m = await lesson(-4);
  eq('one that started 4 minutes ago too: the rule is 5 minutes after the start, as before', await hold(ago4m.id), 'Scheduled');
  const ago6m = await lesson(-6);
  eq('a lesson that started 6 minutes ago is Held', await hold(ago6m.id), 'Held');
  const ago10m = await lesson(-10);
  eq('a lesson that started 10 minutes ago is Held', await hold(ago10m.id), 'Held');
  const yesterday = await lesson(-24 * 60);
  eq('a lesson of yesterday is Held', await hold(yesterday.id), 'Held');

  // INSERT goes through the same trigger.
  eq('a lesson inserted as Held for 3 hours from now is stored Scheduled', (await lesson(180, 'Held')).status, 'Scheduled');
  eq('a lesson inserted as Held for an hour ago is stored Held', (await lesson(-60, 'Held')).status, 'Held');

  // Everything else the function did: it only ever turns Held into Scheduled.
  const later = await lesson(180);
  eq('a Scheduled lesson is left alone',
     (await db.query(`UPDATE public.sessions SET notes = 'x' WHERE id = $1 RETURNING status`, [later.id])).rows[0].status, 'Scheduled');
  eq('a lesson can still be cancelled before it starts',
     (await db.query(`UPDATE public.sessions SET status = 'Canceled' WHERE id = $1 RETURNING status`, [later.id])).rows[0].status, 'Canceled');
  eq('a held lesson can still be put back to Scheduled',
     (await db.query(`UPDATE public.sessions SET status = 'Scheduled' WHERE id = $1 RETURNING status`, [ago10m.id])).rows[0].status, 'Scheduled');
}

// The answer does not depend on the connection's time zone.
for (const zone of ['Asia/Ho_Chi_Minh', 'America/New_York']) {
  await db.exec(`SET TIME ZONE '${zone}'`);
  const in3h = await lesson(180);
  const ago10m = await lesson(-10);
  eq(`with the connection on ${zone}: 3 hours ahead is turned back, 10 minutes ago is Held`,
     [await hold(in3h.id), await hold(ago10m.id)], ['Scheduled', 'Held']);
}
await db.exec(`SET TIME ZONE 'UTC'`);

// The trigger is the one the old file made, and the function keeps its settings.
{
  const t = (await db.query(`
    SELECT count(*)::int AS n, bool_and(t.tgenabled = 'O') AS enabled,
           bool_and(pg_get_triggerdef(t.oid) ~ 'BEFORE INSERT OR UPDATE ON public.sessions') AS shape
      FROM pg_trigger t
     WHERE t.tgrelid = 'public.sessions'::regclass AND t.tgname = 'validate_session_status_trigger'`)).rows[0];
  eq('the trigger is still there, once, enabled, before insert or update', t, { n: 1, enabled: true, shape: true });
  const f = (await db.query(`
    SELECT p.prosecdef AS definer, p.proconfig::text AS config,
           has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated
      FROM pg_proc p WHERE p.oid = 'public.validate_session_status_on_change()'::regprocedure`)).rows[0];
  eq('the function is still SECURITY DEFINER with search_path = public, and no signed-in person may call it',
     f, { definer: true, config: '{search_path=public}', anon: false, authenticated: false });
  const src = (await db.query(`SELECT prosrc FROM pg_proc WHERE oid = 'public.validate_session_status_on_change()'::regprocedure`)).rows[0].prosrc;
  ok('the wall-clock time is no longer read back as UTC', !/now\(\)\s+AT TIME ZONE/i.test(src), src);
}

// Running the file twice is safe.
await db.exec(sqlOf(fixFile));
{
  const in3h = await lesson(180);
  const ago10m = await lesson(-10);
  eq('after a second run of the file: the same answers', [await hold(in3h.id), await hold(ago10m.id)], ['Scheduled', 'Held']);
}

await db.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
