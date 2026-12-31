// A family payment sent twice is recorded once (KNOWN_ISSUES A35, 30 Nov 2026).
//
// smart-family-payment took no retry key: when an admin's screen lost the
// answer (a timeout, or a 400 after the payment may already have been saved)
// and the same payment was sent again, the family was credited twice. The
// screens now send `idempotencyKey`, made once per payment and kept across a
// retry; it is the payments row id, and record_family_payment refuses an id
// that exists.
//
// What runs here: the REAL smart-family-payment handler, bundled with esbuild
// (remote imports and the rate limiter stubbed), against a stand-in Supabase
// client whose tables are real PostgreSQL tables (pglite) and whose rpc runs
// the REAL record_family_payment (20261121130000) as service_role, after
// record_admin_payment (20261117121000) and the recorded_payment guard
// (20261121090000), in paste order. calculate-tuition is a stand-in that
// prices each child's debt from the bill as it stands, so a resend that worked
// the split out again would come out differently from the first.
//
// What this suite holds:
//   1. the same key twice: one payment, one ledger pair per child, one raise of
//      recorded_payment, and the second answer is the first one's;
//   2. the same key with another amount, family, month or method is refused,
//      nothing written, and the screens read it as "already" (they hold);
//   3. two different keys are two payments;
//   4. a request with no key (a tab opened before this change) records as before;
//   5. two sends of one key at the same moment: one payment;
//   6. a lost database answer: looked up by its key, answered as recorded when it
//      committed, 503 `unknown` when it did not; the retry then records it once;
//   7. a key whose payment was recorded and then deleted is not recorded again;
//   8. the lookup writes nothing, and the deploy before this change refuses it;
//   9. refusals keep their sentences, and a key lookup that cannot be read still
//      cannot record twice;
//  10. a child whose balance cannot be read: refused before anything is written (C5);
//  11. calculate-tuition only asked to wait (429): refused as a wait, 429 with
//      retryAfter and its own sentence, nothing written, the key unused (C6).
//
// Run: node scripts/pgtest/family-payment-retry-key.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { build, transform } from 'esbuild';
import { z } from 'zod';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
const mig = (n) => readFileSync(join(repo, 'supabase', 'migrations', n), 'utf8');

let pass = 0, fail = 0;
const ok = (name, value, extra) => {
  console.log(`  ${value ? 'PASS' : 'FAIL'} ${name}${!value && extra !== undefined ? `  -- ${JSON.stringify(extra).slice(0, 900)}` : ''}`);
  value ? pass++ : fail++;
};
// Compared with keys in order: jsonb (the audit row) does not keep the order they were written in.
const canon = (x) => (Array.isArray(x) ? x.map(canon) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k])])) : x);
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

// ------------------------------------------------------------- database
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = U(1), FAM = U(5), FAM2 = U(6), S1 = U(11), S2 = U(12), S3 = U(13), S4 = U(14);
const K1 = 'a1a1a1a1-0000-4000-8000-000000000001';
const K2 = 'a1a1a1a1-0000-4000-8000-000000000002';
const MONTH = '2026-11';

const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
  GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon, service_role;
  CREATE TYPE public.app_role AS ENUM ('admin', 'teacher', 'student', 'family');
  CREATE TYPE public.invoice_status AS ENUM ('draft', 'issued', 'partial', 'paid', 'credit');
  CREATE TYPE public.account_code AS ENUM ('AR', 'CASH', 'BANK', 'REVENUE', 'CREDIT');
  CREATE TABLE public.user_roles(user_id uuid NOT NULL, role public.app_role NOT NULL);
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
    AS $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE FUNCTION public.invoice_paid_label(rec bigint, payable bigint, base bigint, total bigint) RETURNS public.invoice_status
    LANGUAGE sql IMMUTABLE AS $f$ SELECT CASE WHEN rec >= payable AND (total > 0 OR base > 0 OR rec > 0) THEN 'paid'::public.invoice_status
                                             WHEN rec > 0 THEN 'partial'::public.invoice_status ELSE 'issued'::public.invoice_status END $f$;
  CREATE TABLE public.audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid, action text NOT NULL,
    entity text NOT NULL, entity_id text, diff jsonb, occurred_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.families(id uuid PRIMARY KEY, name text NOT NULL);
  CREATE TABLE public.students(id uuid PRIMARY KEY, full_name text NOT NULL, family_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES public.students(id),
    amount integer NOT NULL, method text NOT NULL, occurred_at timestamptz NOT NULL, memo text, created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(), family_id uuid, parent_payment_id uuid,
    source text NOT NULL DEFAULT 'receipt', month text);
  CREATE TABLE public.payment_allocations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parent_payment_id uuid NOT NULL REFERENCES public.payments(id),
    student_id uuid NOT NULL, allocated_amount integer NOT NULL, allocation_order integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid);
  CREATE TABLE public.payment_deletions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), payment_id uuid NOT NULL, snapshot jsonb NOT NULL,
    deleted_by uuid, deletion_reason text NOT NULL, deleted_at timestamptz DEFAULT now(), created_at timestamptz DEFAULT now());
  CREATE TABLE public.ledger_accounts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), code public.account_code NOT NULL, UNIQUE(student_id, code));
  CREATE TABLE public.ledger_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tx_id uuid NOT NULL, tx_key text UNIQUE,
    account_id uuid NOT NULL REFERENCES public.ledger_accounts(id), debit integer NOT NULL DEFAULT 0, credit integer NOT NULL DEFAULT 0,
    month text NOT NULL, memo text, occurred_at timestamptz NOT NULL DEFAULT now(), created_by uuid);
  CREATE TABLE public.invoices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES public.students(id),
    month text NOT NULL, base_amount integer NOT NULL DEFAULT 0, discount_amount integer NOT NULL DEFAULT 0,
    total_amount integer NOT NULL DEFAULT 0, recorded_payment integer NOT NULL DEFAULT 0, paid_amount integer NOT NULL DEFAULT 0,
    carry_in_debt integer NOT NULL DEFAULT 0, carry_in_credit integer NOT NULL DEFAULT 0,
    status public.invoice_status NOT NULL DEFAULT 'issued', updated_at timestamptz, updated_by uuid,
    UNIQUE(student_id, month));
  GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
  INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin');
  INSERT INTO public.families VALUES ('${FAM}', 'Test Family One'), ('${FAM2}', 'Test Family Two');
  INSERT INTO public.students VALUES ('${S1}', 'Test Child A', '${FAM}', true), ('${S2}', 'Test Child B', '${FAM}', true),
    ('${S3}', 'Test Child C', '${FAM2}', true), ('${S4}', 'Test Child D', '${FAM2}', true);
`);
for (const f of ['20261117121000_record_admin_payment.sql', '20261121090000_recorded_payment_guard.sql', '20261121130000_record_family_payment.sql',
  '20261208230000_bank_inflow.sql', '20261231180000_payments_in_one_step.sql']) {
  await db.exec(mig(f));
}

const reset = async () => {
  await db.exec(`SET session_replication_role = replica;
    DELETE FROM public.audit_log; DELETE FROM public.ledger_entries; DELETE FROM public.ledger_accounts;
    DELETE FROM public.payment_allocations; DELETE FROM public.payments; DELETE FROM public.payment_deletions; DELETE FROM public.invoices;
    SET session_replication_role = DEFAULT;
    INSERT INTO public.invoices(student_id, month, base_amount, total_amount) VALUES
      ('${S1}', '${MONTH}', 1000000, 1000000), ('${S2}', '${MONTH}', 600000, 600000),
      ('${S3}', '${MONTH}', 500000, 500000), ('${S4}', '${MONTH}', 500000, 500000),
      ('${S1}', '2026-10', 1000000, 1000000), ('${S2}', '2026-10', 600000, 600000);`);
  calcCalls = 0;
  rpcModes = [];
  failPlan = {};
  calcPlan = {};
};
const n = async (t, where = '') => (await db.query(`SELECT count(*)::int AS n FROM public.${t} ${where}`)).rows[0].n;
const state = async () => ({
  payments: await n('payments'),
  allocations: await n('payment_allocations'),
  legs: await n('ledger_entries'),
  audit: await n('audit_log'),
  bills: (await db.query(`SELECT student_id, month, recorded_payment, paid_amount, status::text AS status FROM public.invoices ORDER BY student_id, month`)).rows,
});
const recorded = async (s, m = MONTH) => (await db.query(`SELECT recorded_payment FROM public.invoices WHERE student_id = $1 AND month = $2`, [s, m])).rows[0]?.recorded_payment;
const keyedLegs = async (k) => (await db.query(`SELECT tx_key, debit FROM public.ledger_entries WHERE tx_key LIKE $1 ORDER BY tx_key`, [`smart-family-${k}-%`])).rows;

// ------------------------------------------------------ Supabase stand-in
let calcCalls = 0;
let rpcModes = [];     // per record_family_payment call, in order: 'normal' | 'lost-after-commit' | 'lost-before' | 'throw' | 'crossed'
let failPlan = {};     // table -> [fail?, fail?, ...]: its next reads, in order (true = answers with an error)
let calcPlan = {};     // student id -> 'error' | 'missing' | 'throw' | 'text': how calculate-tuition answers for that child (C5)

function query(table) {
  const where = [], params = [];
  let cols = '*', order = '', limit = '';
  const p = (v) => { params.push(v); return `$${params.length}`; };
  const run = async () => {
    if (failPlan[table]?.length && failPlan[table].shift()) return { data: null, error: { message: `synthetic ${table} read failure`, code: '' } };
    try {
      const sql = `SELECT ${cols} FROM public.${table}${where.length ? ` WHERE ${where.join(' AND ')}` : ''}${order}${limit}`;
      return { data: (await db.query(sql, params)).rows, error: null };
    } catch (e) {
      return { data: null, error: { message: e.message, code: e.code } };
    }
  };
  const q = {
    select(c = '*') { cols = c; return q; },
    eq(k, v) { where.push(`${k} = ${p(v)}`); return q; },
    in(k, v) { where.push(`${k} = ANY(${p(v)})`); return q; },
    order(k, o = {}) { order = ` ORDER BY ${k} ${o.ascending === false ? 'DESC' : 'ASC'}`; return q; },
    limit(x) { limit = ` LIMIT ${Number(x)}`; return q; },
    maybeSingle() { return run().then((r) => ({ data: r.data?.[0] ?? null, error: r.error })); },
    single() {
      return run().then((r) => (r.error ? r : r.data.length === 1 ? { data: r.data[0], error: null }
        : { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } }));
    },
    then(a, b) { return run().then(a, b); },
  };
  return q;
}

/** record_family_payment, run for real as service_role, answered as PostgREST would. */
async function rpc(name, a) {
  if (name !== 'record_family_payment') return { data: null, error: { code: 'PGRST202', message: `no rpc ${name}` } };
  const mode = rpcModes.shift() ?? 'normal';
  if (mode === 'lost-before') return { data: null, error: { code: '', message: 'TypeError: fetch failed' } };
  if (mode === 'throw') throw new TypeError('fetch failed');
  // Another send of the same payment committed first (between this one's key lookup and its write).
  if (mode === 'crossed') { rpcModes.unshift('normal'); await rpc(name, a); }
  let out;
  await db.exec('SET ROLE service_role');
  try {
    const r = await db.query(
      `SELECT public.record_family_payment($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb) AS r`,
      [a.p_payment_id, a.p_actor, a.p_family_id, a.p_primary_student_id, a.p_amount, a.p_method, a.p_occurred_at,
        a.p_memo, a.p_month, a.p_key_prefix, JSON.stringify(a.p_allocations), JSON.stringify(a.p_audit)]);
    out = { data: r.rows[0].r, error: null };
  } catch (e) {
    out = { data: null, error: { code: e.code, message: e.message } };
  } finally {
    await db.exec('RESET ROLE');
  }
  // The transaction committed; the reply never reached the function.
  if (mode === 'lost-after-commit') return { data: null, error: { code: '', message: 'TypeError: fetch failed' } };
  return out;
}

globalThis.__rkZod = z;
globalThis.__rkClient = () => ({
  auth: {
    getUser: async (token) => (token === 'admin-token'
      ? { data: { user: { id: ADMIN } }, error: null }
      : { data: { user: null }, error: { message: 'invalid JWT' } }),
  },
  from: (table) => query(table),
  rpc,
  functions: {
    // calculate-tuition: each child's debt as the bill stands now (it moves with every payment).
    invoke: async (fn, { body }) => {
      if (fn !== 'calculate-tuition') return { data: null, error: new Error(`no function ${fn}`) };
      calcCalls++;
      // C5 (R8-FINANCE Minor 8): a child's read that fails, answers without the figure, or throws.
      const mode = calcPlan[body.studentId];
      if (mode === 'error') return { data: null, error: new Error('Edge Function returned a non-2xx status code') };
      if (mode === 'missing') return { data: { studentId: body.studentId, error: 'no carry' }, error: null };
      if (mode === 'text') return { data: { carry: { carryOutDebt: '500000', carryOutCredit: 0 } }, error: null };
      // C6 (R9-FINANCE Minor 8): calculate-tuition's own rate limit, as supabase-js hands it over
      // (FunctionsHttpError with the Response on `context`): it only asks to wait.
      if (mode === 'wait' || mode === 'wait-no-header') {
        const headers = mode === 'wait' ? { 'Content-Type': 'application/json', 'Retry-After': '40' } : { 'Content-Type': 'application/json' };
        return { data: null, error: Object.assign(new Error('Edge Function returned a non-2xx status code'), {
          context: new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again later.', retryAfter: 40 }), { status: 429, headers }),
        }) };
      }
      if (mode === 'throw') throw new TypeError('fetch failed');
      const b = (await db.query(`SELECT * FROM public.invoices WHERE student_id = $1 AND month = $2`, [body.studentId, body.month])).rows[0];
      if (!b) return { data: { carry: { carryOutDebt: 0, carryOutCredit: 0 }, baseAmount: 0, totalDiscount: 0, totalAmount: 0 }, error: null };
      const owed = b.total_amount + b.carry_in_debt - b.carry_in_credit - b.recorded_payment;
      return { data: { carry: { carryOutDebt: Math.max(0, owed), carryOutCredit: Math.max(0, -owed) },
        baseAmount: b.base_amount, totalDiscount: b.discount_amount, totalAmount: b.total_amount, discounts: [] }, error: null };
    },
  },
});

// ------------------------------------------------------------ the bundles
const out = mkdtempSync(join(tmpdir(), 'family-pay-retry-key-'));
const handlers = {};
globalThis.Deno = { env: { get: () => 'synthetic-test-only' }, serve: (h) => { handlers.current = h; } };
async function load(name, entry) {
  const bundle = await build({
    entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', write: false,
    plugins: [{ name: 'test-boundaries', setup(b) {
      b.onResolve({ filter: /(^https?:\/\/|\/rate-limit\.ts$)/ }, (args) => ({ path: args.path, namespace: 'test' }));
      b.onLoad({ filter: /.*/, namespace: 'test' }, (args) => ({ loader: 'js', contents:
        args.path.includes('supabase-js') ? 'export const createClient = globalThis.__rkClient;'
        : args.path.includes('zod') ? 'export const z = globalThis.__rkZod;'
        : 'export const checkRateLimit = () => ({ limited: false }); export const getClientIP = () => "test"; export const rateLimitResponse = () => new Response("{}", { status: 429 });',
      }));
    } }],
  });
  const file = join(out, `${name}.mjs`);
  writeFileSync(file, bundle.outputFiles[0].text);
  await import(pathToFileURL(file).href);
  handlers[name] = handlers.current;
}
await load('smart-family-payment', resolve(repo, 'supabase', 'functions', 'smart-family-payment', 'index.ts'));

// The screens' one reading of an answer (src/lib/familyPaymentGuard.ts, pure).
const guardFile = join(out, 'familyPaymentGuard.mjs');
writeFileSync(guardFile, (await transform(readFileSync(resolve(repo, 'src', 'lib', 'familyPaymentGuard.ts'), 'utf8'), { loader: 'ts', format: 'esm' })).code);
const guard = await import(pathToFileURL(guardFile).href);
const reading = (r) => (r.status === 200 && r.body?.success ? 'recorded' : guard.readFamilyPaymentError({ status: r.status, message: r.body?.error }));

const quiet = { log: console.log, error: console.error };
const send = async (body, fn = 'smart-family-payment', token = 'admin-token') => {
  // The function logs every step; the suite prints its own lines.
  console.log = () => {}; console.error = () => {};
  let res;
  try {
    res = await handlers[fn](new Request('http://localhost/fn', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
    }));
  } finally {
    Object.assign(console, quiet);
  }
  return { status: res.status, body: await res.json() };
};
// Every sentence the function answers about a key reads as the screens must act on it.
{
  const fnSrc = readFileSync(resolve(repo, 'supabase', 'functions', 'smart-family-payment', 'index.ts'), 'utf8');
  const sentence = (name) => {
    const m = fnSrc.match(new RegExp(`const ${name} =\\s*((?:'(?:[^'\\\\]|\\\\.)*'\\s*\\+?\\s*)+);`));
    return m ? m[1].split(/'\s*\+\s*'/).join('').replace(/^'|'$/g, '').replace(/\\'/g, "'") : null;
  };
  const unreadable = sentence('KEY_UNREADABLE'), lost = sentence('NO_ANSWER'), gone = sentence('KEY_DELETED');
  ok('the key sentences were found in the function', !!unreadable && !!lost && !!gone, { unreadable, lost, gone });
  ok('  "could not be looked up" (503) reads as unknown, never as already recorded', guard.readFamilyPaymentError({ status: 503, message: unreadable }) === 'unknown');
  ok('  "the database did not answer" (503) reads as unknown', guard.readFamilyPaymentError({ status: 503, message: lost }) === 'unknown');
  ok('  "recorded and then deleted" (409) reads as refused, never as already recorded', guard.readFamilyPaymentError({ status: 409, message: gone }) === 'refused');
}
const pay = (o = {}) => ({
  familyId: FAM, amount: 1200000, method: 'Bank Transfer', occurredAt: '2026-11-20T03:00:00.000Z',
  memo: 'Family payment for two', month: MONTH, ...o,
});
/** An answer without what says how it was reached: the payment's own figures. */
const figures = (b) => {
  const { keyed, retryKey, repeat, message, ...rest } = b ?? {};
  return rest;
};

console.log('\n1. The same key twice: one payment, and the second answer is the first');
{
  await reset();
  const r1 = await send(pay({ idempotencyKey: K1 }));
  const after1 = await state();
  const calls1 = calcCalls;
  ok('the first send records (200), under the key as the payment id', r1.status === 200 && r1.body.success === true && r1.body.parentPaymentId === K1, r1);
  ok('  and says the function records a key once (keyed, retryKey)', r1.body.keyed === true && r1.body.retryKey === K1 && !r1.body.repeat, r1.body);
  ok('  highest debt first: 1,000,000 on Child A, 200,000 on Child B',
    same(r1.body.allocations?.map((a) => [a.studentId, a.applied]), [[S1, 1000000], [S2, 200000]]), r1.body.allocations);
  ok('  one payments row, two allocations, one ledger pair per child, bills raised once',
    after1.payments === 1 && after1.allocations === 2 && after1.legs === 4
      && (await recorded(S1)) === 1000000 && (await recorded(S2)) === 200000, after1);
  const done = (await db.query(`SELECT diff FROM public.audit_log WHERE action = 'family_payment_completed' AND entity_id = $1`, [K1])).rows[0]?.diff;
  ok('  the completed audit row keeps the key, the money fields and the answer (same transaction)',
    done?.retry_key === K1 && same(done?.request, { family_id: FAM, amount: 1200000, month: MONTH, method: 'Bank Transfer' })
      && same(done?.answer, figures(r1.body)), done);

  const r2 = await send(pay({ idempotencyKey: K1 }));
  const after2 = await state();
  ok('the same request again: 200, `repeat`, the same payment id', r2.status === 200 && r2.body.success === true && r2.body.repeat === true && r2.body.parentPaymentId === K1, r2);
  ok('  the same split and figures as the first answer (not worked out again from the moved balances)', same(figures(r2.body), figures(r1.body)), { first: figures(r1.body), second: figures(r2.body) });
  ok('  nothing written: no second payment, ledger pair or recorded_payment raise', same(after2, after1), { after1, after2 });
  ok('  and no balance read again (calculate-tuition not called)', calcCalls === calls1, { calls1, calcCalls });
  ok('  one ledger pair per child, keyed smart-family-<key>-<child>',
    same((await keyedLegs(K1)).map((l) => [l.tx_key, l.debit]), [[`smart-family-${K1}-${S1}`, 1000000], [`smart-family-${K1}-${S2}`, 200000]]), await keyedLegs(K1));
  ok('  the screens read it as recorded (no hold)', reading(r2) === 'recorded');

  const r3 = await send(pay({ idempotencyKey: K1.toUpperCase() }));
  ok('a third send, the key in capitals: still the first answer, nothing written',
    r3.status === 200 && r3.body.repeat === true && same(figures(r3.body), figures(r1.body)) && same(await state(), after1), r3.body);
}

console.log('\n2. The same key with other money fields is refused, nothing written');
{
  await reset();
  const r1 = await send(pay({ idempotencyKey: K1 }));
  const before = await state();
  for (const [what, o] of [
    ['another amount', { amount: 1200001 }],
    ['another family', { familyId: FAM2 }],
    ['another month', { month: '2026-10' }],
    ['another method', { method: 'Cash' }],
  ]) {
    const r = await send(pay({ idempotencyKey: K1, ...o }));
    ok(`${what}: 409, keyMismatch, nothing written`,
      r1.status === 200 && r.status === 409 && r.body.keyMismatch === true && r.body.retryKey === K1 && same(await state(), before), { r, after: await state() });
    ok(`  ${what}: the screens read it as "already" (and hold the family and month)`, reading(r) === 'already' && guard.holdsAfter(reading(r)), r.body.error);
  }
  const memo = await send(pay({ idempotencyKey: K1, memo: 'Another note', occurredAt: '2026-11-21T03:00:00.000Z' }));
  ok('another note or receipt date only (no money field): answered with the first payment, nothing written',
    memo.status === 200 && memo.body.repeat === true && memo.body.parentPaymentId === K1 && same(await state(), before), memo.body);
}

console.log('\n3. Two different keys are two payments');
{
  await reset();
  const a = await send(pay({ idempotencyKey: K1, amount: 300000 }));
  const b = await send(pay({ idempotencyKey: K2, amount: 300000 }));
  const s = await state();
  ok('both record (200, neither a repeat), each under its own key',
    a.status === 200 && b.status === 200 && !a.body.repeat && !b.body.repeat && a.body.parentPaymentId === K1 && b.body.parentPaymentId === K2, { a: a.body, b: b.body });
  ok('  two payments, two ledger pairs, Child A\'s bill raised twice (300,000 + 300,000)',
    s.payments === 2 && s.legs === 4 && (await recorded(S1)) === 600000 && (await recorded(S2)) === 0, s);
}

console.log('\n4. No key: a tab opened before this change records as before');
{
  await reset();
  const a = await send(pay({ amount: 300000 }));
  ok('recorded (200) under an id made by the function; the answer says nothing of keys',
    a.status === 200 && a.body.success === true && /^[0-9a-f-]{36}$/.test(a.body.parentPaymentId ?? '') && !('keyed' in a.body) && !('retryKey' in a.body), a.body);
  const b = await send(pay({ amount: 300000 }));
  ok('  sent again with no key it is a second payment: why the screens now send one',
    b.status === 200 && b.body.parentPaymentId !== a.body.parentPaymentId && (await n('payments')) === 2 && (await recorded(S1)) === 600000);
}

console.log('\n5. Two sends of one key at the same moment');
{
  await reset();
  const [a, b] = await Promise.all([send(pay({ idempotencyKey: K1 })), send(pay({ idempotencyKey: K1 }))]);
  const s = await state();
  ok('both answered 200 with the same payment and the same figures',
    a.status === 200 && b.status === 200 && a.body.parentPaymentId === K1 && b.body.parentPaymentId === K1 && same(figures(a.body), figures(b.body)), { a: a.body, b: b.body });
  ok('  exactly one of them is the repeat', [a, b].filter((r) => r.body.repeat === true).length === 1, [a.body.repeat, b.body.repeat]);
  ok('  one payment, one ledger pair per child, recorded_payment raised once',
    s.payments === 1 && s.legs === 4 && (await recorded(S1)) === 1000000 && (await recorded(S2)) === 200000, s);
}

console.log('\n6. A lost database answer');
{
  await reset();
  rpcModes = ['lost-after-commit'];
  const a = await send(pay({ idempotencyKey: K1 }));
  ok('it committed and the reply was lost: looked up by its key and answered as recorded (200)',
    a.status === 200 && a.body.success === true && a.body.parentPaymentId === K1 && (await n('payments')) === 1, a);
  const again = await send(pay({ idempotencyKey: K1 }));
  ok('  sent again: the same answer, nothing more written',
    again.status === 200 && again.body.repeat === true && same(figures(again.body), figures(a.body)) && (await n('payments')) === 1 && (await recorded(S1)) === 1000000);

  await reset();
  rpcModes = ['lost-before'];
  const b = await send(pay({ idempotencyKey: K1 }));
  ok('it never reached the database: 503 `unknown`, keyed, nothing written',
    b.status === 503 && b.body.unknown === true && b.body.keyed === true && b.body.retryKey === K1 && (await n('payments')) === 0, b);
  ok('  the screens read it as unknown (and hold)', reading(b) === 'unknown' && guard.holdsAfter('unknown'));
  const retry = await send(pay({ idempotencyKey: K1 }));
  ok('  the retry with the same key records it, once',
    retry.status === 200 && retry.body.success === true && !retry.body.repeat && (await n('payments')) === 1 && (await recorded(S1)) === 1000000, retry.body);

  await reset();
  rpcModes = ['throw'];
  const c = await send(pay({ idempotencyKey: K1 }));
  ok('the call threw (no answer at all): 503 `unknown`, nothing written', c.status === 503 && c.body.unknown === true && (await n('payments')) === 0, c);
}

console.log('\n7. A key whose payment was recorded and then deleted');
{
  await reset();
  await send(pay({ idempotencyKey: K1 }));
  // What delete-payment leaves: a payment_deletions row with the id, the payments row gone
  // (its ledger legs stay, with reversals beside them, which this does not need).
  await db.exec(`INSERT INTO public.payment_deletions(payment_id, snapshot, deletion_reason) VALUES ('${K1}', '{}'::jsonb, 'test');
    DELETE FROM public.payment_allocations WHERE parent_payment_id = '${K1}'; DELETE FROM public.payments WHERE id = '${K1}';`);
  const before = await state();
  const r = await send(pay({ idempotencyKey: K1 }));
  ok('sent again: 409 `deleted`, not recorded again under the key, nothing written',
    r.status === 409 && r.body.deleted === true && r.body.retryKey === K1 && same(await state(), before), { r, after: await state() });
  ok('  the screens read it as refused (nothing was recorded; a new press is a new payment)', reading(r) === 'refused', r.body.error);
  ok('  its sentence never says "already recorded"', !/already (been )?recorded/i.test(r.body.error ?? ''));
}

console.log('\n8. The lookup: was this key recorded? (writes nothing)');
{
  await reset();
  const before = await state();
  const none = await send({ lookup: true, idempotencyKey: K1 });
  ok('an unused key: 200, keyed, recorded false, nothing written',
    none.status === 200 && none.body.keyed === true && none.body.retryKey === K1 && none.body.recorded === false && !none.body.deleted && same(await state(), before), none);
  await send(pay({ idempotencyKey: K1 }));
  const yes = await send({ lookup: true, idempotencyKey: K1 });
  ok('a recorded key: recorded true', yes.status === 200 && yes.body.recorded === true && yes.body.keyed === true, yes.body);
  await db.exec(`INSERT INTO public.payment_deletions(payment_id, snapshot, deletion_reason) VALUES ('${K1}', '{}'::jsonb, 'test');
    DELETE FROM public.payment_allocations WHERE parent_payment_id = '${K1}'; DELETE FROM public.payments WHERE id = '${K1}';`);
  const gone = await send({ lookup: true, idempotencyKey: K1 });
  ok('a recorded then deleted key: recorded false, deleted', gone.status === 200 && gone.body.recorded === false && gone.body.deleted === true, gone.body);
  const bad = await send({ lookup: true, idempotencyKey: 'not-a-key' });
  ok('a lookup with no valid key: 400, and not keyed (it confirms nothing)', bad.status === 400 && !bad.body.keyed, bad);
  failPlan = { payments: [true] };
  const blind = await send({ lookup: true, idempotencyKey: K2 });
  ok('a lookup that cannot read: 503 `unknown`, keyed', blind.status === 503 && blind.body.unknown === true && blind.body.keyed === true, blind);
  const noToken = await send({ lookup: true, idempotencyKey: K1 }, 'smart-family-payment', 'bad-token');
  ok('a lookup without a signed-in admin is refused', noToken.status === 400 && /Unauthorized/.test(noToken.body.error ?? ''), noToken);

  // The deploy before this change, as it is on main, given the same lookup.
  let oldSource = null;
  try {
    oldSource = execFileSync('git', ['show', '0ea65ce49820a4d445c53967ef6c3b51a556488a:supabase/functions/smart-family-payment/index.ts'],
      { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { /* history not available here */ }
  if (oldSource) {
    const oldEntry = join(out, 'old-smart-family-payment.ts');
    writeFileSync(oldEntry, oldSource);
    await load('old', oldEntry);
    await reset();
    const old = await send({ lookup: true, idempotencyKey: K1 }, 'old');
    ok('the function before this change refuses the lookup (400), writes nothing, and confirms no key',
      old.status === 400 && !old.body.keyed && !old.body.retryKey && (await n('payments')) === 0 && (await n('audit_log')) === 0, old);
    ok('  the screens read that refusal as "not keyed", so they keep their hold', !guard.confirmsRetryKey(old.body, K1));
  } else {
    console.log('  SKIP the function before this change (commit 0ea65ce4 is not in this clone)');
  }
}

console.log('\n9. Refusals keep their sentences; a key lookup that cannot be read still cannot record twice');
{
  await reset();
  const nf = await send(pay({ idempotencyKey: K1, familyId: U(99) }));
  ok('no such family: 400 "Family not found", keyed, read as refused', nf.status === 400 && nf.body.error === 'Family not found' && nf.body.keyed === true && reading(nf) === 'refused', nf);
  const sql = await send(pay({ idempotencyKey: K1, method: 'x'.repeat(51) }));
  ok('record_family_payment refuses (SQLSTATE, rolled back): 400 with its own sentence, read as refused, nothing written',
    sql.status === 400 && /^The method is required \(at most 50 characters\)\. Nothing was recorded\.$/.test(sql.body.error ?? '') && reading(sql) === 'refused' && (await n('payments')) === 0, sql);

  await reset();
  const unread = { payments: [true] };   // the key lookup before recording cannot read
  failPlan = unread;
  const blind = await send(pay({ idempotencyKey: K1 }));
  ok('the key lookup before recording cannot read: 503 `unknown`, keyed, nothing written, no balance read',
    blind.status === 503 && blind.body.unknown === true && blind.body.keyed === true && (await n('payments')) === 0 && calcCalls === 0, blind);
  ok('  the screens read it as unknown (and hold); the retry then records it once',
    reading(blind) === 'unknown' && (await send(pay({ idempotencyKey: K1 }))).status === 200 && (await n('payments')) === 1 && (await recorded(S1)) === 1000000);

  await reset();
  rpcModes = ['crossed'];   // another send of the same key committed between this one's lookup and its write
  const crossed = await send(pay({ idempotencyKey: K1 }));
  const after = await state();
  ok('a send that crossed another of the same key: record_family_payment refused the id (FP409), the key was looked up again, the recorded answer, once',
    crossed.status === 200 && crossed.body.repeat === true && crossed.body.parentPaymentId === K1
      && after.payments === 1 && after.legs === 4 && (await recorded(S1)) === 1000000 && (await recorded(S2)) === 200000, { crossed, after });

  await reset();
  rpcModes = ['crossed'];
  failPlan = { payments: [false, true] };   // and the second lookup cannot read
  const blinder = await send(pay({ idempotencyKey: K1 }));
  ok('  the same, and the second lookup cannot read: 409 "already recorded" from the database, read as already (hold)',
    blinder.status === 409 && blinder.body.duplicate === true && reading(blinder) === 'already' && (await n('payments')) === 1 && (await recorded(S1)) === 1000000, blinder);
}

console.log('\n10. A child whose balance cannot be read: refused before anything is written (C5, R8-FINANCE Minor 8)');
{
  // Before: the child was dropped (`return null`) or read as owing 0 (`carryOutDebt ?? 0`), and the
  // payment went on the other children: a split the screen never showed.
  const SENTENCE = (n, of) => `The balance of ${n} of the family's ${of} children for ${MONTH} could not be read. Nothing was recorded.`;
  for (const [what, mode] of [
    ['calculate-tuition answered an error', 'error'],
    ['calculate-tuition answered without the figure', 'missing'],
    ['calculate-tuition answered the figure as text', 'text'],
    ['the call to calculate-tuition threw', 'throw'],
  ]) {
    await reset();
    calcPlan = { [S2]: mode };
    const before = await state();
    const r = await send(pay({ idempotencyKey: K1, amount: 1600000 }));
    ok(`${what} for one child: 400 with the fixed sentence, keyed`,
      r.status === 400 && r.body.error === SENTENCE(1, 2) && r.body.keyed === true && r.body.retryKey === K1, r);
    ok('  nothing written: no payment, no allocation, no ledger leg, no audit row, no bill raised', same(await state(), before), { before, after: await state() });
    ok('  the screens read it as refused (nothing recorded: no hold, the admin may read again and send)', reading(r) === 'refused' && !guard.holdsAfter(reading(r)));
    ok('  the key was not used: the same payment sent once the balance reads records it, once',
      (calcPlan = {}, (await send(pay({ idempotencyKey: K1, amount: 1600000 }))).status === 200) && (await n('payments')) === 1
        && (await recorded(S1)) === 1000000 && (await recorded(S2)) === 600000);
  }
  await reset();
  calcPlan = { [S1]: 'error', [S2]: 'missing' };
  const both = await send(pay({ idempotencyKey: K2, amount: 300000 }));
  ok('both children unread: "2 of the family\'s 2", nothing written', both.status === 400 && both.body.error === SENTENCE(2, 2) && (await n('payments')) === 0 && (await n('audit_log')) === 0, both);
  await reset();
  calcPlan = { [S2]: 'error' };
  const noKey = await send(pay({ amount: 300000 }));
  ok('a tab with no key (before A35) is refused the same way', noKey.status === 400 && noKey.body.error === SENTENCE(1, 2) && (await n('payments')) === 0, noKey);
  await reset();
  const fine = await send(pay({ idempotencyKey: K1 }));
  ok('every balance read (a settled child answers 0, read): recorded as before', fine.status === 200 && fine.body.success === true && (await n('payments')) === 1, fine.body);
}

console.log('\n11. calculate-tuition only asked to wait (its rate limit): a wait, not a broken bill (C6, R9-FINANCE Minor 8)');
{
  // Before: any calculate-tuition error, a 429 included, was "could not be read" (400, said in red),
  // as if a bill were broken. Now a payment whose only unread children were asked to wait is refused
  // 429 with retryAfter and its own sentence, before anything is written; the screens wait and send
  // the same payment, key included, again.
  const WAIT = (n, of) => `The balance of ${n} of the family's ${of} children for ${MONTH} is still being calculated. Nothing was recorded; try again in a minute.`;
  await reset();
  calcPlan = { [S2]: 'wait' };
  const before = await state();
  const r = await send(pay({ idempotencyKey: K1, amount: 1600000 }));
  ok('one child asked to wait: 429 with the wait sentence and retryAfter (from Retry-After), keyed',
    r.status === 429 && r.body.error === WAIT(1, 2) && r.body.retryAfter === 40 && r.body.keyed === true && r.body.retryKey === K1, r);
  ok('  nothing written: no payment, no allocation, no ledger leg, no audit row, no bill raised', same(await state(), before), { before, after: await state() });
  ok('  the screens read it as refused, and as a wait (amber, no hold); the sentence is a known refusal too',
    reading(r) === 'refused' && guard.isWaitAnswer(r.status) && !guard.holdsAfter(reading(r))
      && guard.readFamilyPaymentError({ status: 400, message: r.body.error }) === 'refused'
      && guard.readFamilyPaymentError({ status: null, message: r.body.error }) === 'refused');
  ok('  the key was not used: the same payment sent after the wait records it, once',
    (calcPlan = {}, (await send(pay({ idempotencyKey: K1, amount: 1600000 }))).status === 200) && (await n('payments')) === 1
      && (await recorded(S1)) === 1000000 && (await recorded(S2)) === 600000);
  await reset();
  calcPlan = { [S1]: 'wait', [S2]: 'wait-no-header' };
  const both = await send(pay({ idempotencyKey: K2, amount: 300000 }));
  ok('both children asked to wait (one with no Retry-After: 30 s): "2 of the family\'s 2", the longer wait, nothing written',
    both.status === 429 && both.body.error === WAIT(2, 2) && both.body.retryAfter === 40 && (await n('payments')) === 0 && (await n('audit_log')) === 0, both);
  await reset();
  calcPlan = { [S2]: 'wait-no-header' };
  const noHeader = await send(pay({ idempotencyKey: K2, amount: 300000 }));
  ok('  a wait with no Retry-After header is 30 s', noHeader.status === 429 && noHeader.body.retryAfter === 30, noHeader);
  await reset();
  calcPlan = { [S1]: 'wait', [S2]: 'error' };
  const mixed = await send(pay({ idempotencyKey: K1, amount: 300000 }));
  ok('a wait beside a real failure: the failure is said ("could not be read", 400), nothing written',
    mixed.status === 400 && mixed.body.error === `The balance of 1 of the family's 2 children for ${MONTH} could not be read. Nothing was recorded.`
      && (await n('payments')) === 0, mixed);
  await reset();
  calcPlan = { [S2]: 'wait' };
  const noKey = await send(pay({ amount: 300000 }));
  ok('a tab with no key (before A35) is answered the same wait, without key flags', noKey.status === 429 && noKey.body.error === WAIT(1, 2) && noKey.body.keyed === undefined && (await n('payments')) === 0, noKey);
  const fnSrc = readFileSync(resolve(repo, 'supabase', 'functions', 'smart-family-payment', 'index.ts'), 'utf8');
  ok('the wait is answered before the audit rows, the split and record_family_payment',
    fnSrc.indexOf('STILL_CALCULATING(waits.length') > 0 && fnSrc.indexOf('STILL_CALCULATING(waits.length') < fnSrc.indexOf("action: 'family_payment_initiated'")
      && fnSrc.indexOf('STILL_CALCULATING(waits.length') < fnSrc.indexOf("rpc('record_family_payment'"));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
