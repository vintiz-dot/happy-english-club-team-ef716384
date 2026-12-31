// smart-family-payment: an admin records ONE family payment for ONE month,
// split over the family's children highest debt first (the waterfall), in ONE
// database transaction (public.record_family_payment, 20261121130000).
//
// A RESEND IS SAFE (KNOWN_ISSUES A35, 30 Nov 2026). The screen sends
// `idempotencyKey`, a uuid made once per payment and kept across a retry. It
// is the payments row id, as in record-payment, and record_family_payment
// refuses an id that exists (FP409), so one key puts money on the bills once.
// Around that, this function:
//   - answers a key that is already recorded with what was recorded the first
//     time (the same payment id, split and figures, kept as `answer` in the
//     payment's family_payment_completed audit row) and `repeat: true`, before
//     any balance is read again, writing nothing;
//   - refuses (409) the same key with another family, amount, month or method;
//   - refuses (409, `deleted`) a key whose payment was recorded and then
//     deleted: it is not recorded a second time under that key;
//   - looks the key up again when the database call fails, so a payment that
//     did commit (its answer lost, or a resend that crossed the first) is
//     answered as recorded;
//   - answers 503 `unknown` when the database call got no answer at all (no
//     SQLSTATE): it may have committed, and a retry with the same key is safe;
//   - puts `keyed: true` and `retryKey` on every answer to a keyed request, so
//     a screen knows the function it reached records a key once. A deploy from
//     before this change never says so, and the screens keep their hold then;
//   - answers `{ lookup: true, idempotencyKey }` with whether that key was
//     recorded, writing nothing. A deploy from before this change refuses that
//     request (no family, amount or month) and writes nothing either, so a
//     screen can ask it safely before it sends a payment again.
// A request without a key (a tab opened before this change) is recorded as
// before, under an id made here.
//
// A CHILD'S BALANCE THAT CANNOT BE READ IS REFUSED (Aurelia C5, R8-FINANCE
// Minor 8). calculate-tuition answering an error, throwing, or answering
// without a finite, non-negative carryOutDebt used to drop that child (or read
// them as owing 0), so the payment went on the other children: a split the
// screen never showed. Now the whole payment is refused with "The balance of N
// of the family's M children for YYYY-MM could not be read. Nothing was
// recorded." before anything is written; the screens read it as a refusal.
// Aurelia C6 (R9-FINANCE Minor 8): when calculate-tuition only asked to wait
// (429, its rate limit) and nothing else failed, the refusal is a wait instead:
// 429 with retryAfter (and Retry-After), "The balance of N of the family's M
// children for YYYY-MM is still being calculated. Nothing was recorded; try
// again in a minute." Batch Payment and the panel's Send again wait and send
// the same payment, same key; Record a family payment says it in amber and the
// admin presses Record again after the wait.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.75.0';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { checkRateLimit, getClientIP, rateLimitResponse } from '../_lib/rate-limit.ts';

const VOLUNTARY_REMOVED =
  'Voluntary contributions have been removed. Money paid beyond what the bills owe now goes on a bill as credit. '
  + 'Nothing was recorded: reload the page and post the payment again.';
// A screen opened before the owner's decision (OVERPAYMENT) told the admin
// the extra would be kept as unapplied cash, off every bill. It now goes on
// a bill as credit, so what that screen said is no longer what happens.
const UNAPPLIED_REPLACED =
  'Money paid beyond what the bills owe now shows as credit on the next bill; it is no longer kept as unapplied cash. '
  + 'Nothing was recorded: reload the page, check where the extra goes, and post the payment again.';

// The retry key's sentences (A35). None of them says "already recorded" except
// the mismatch, which the screens read as "already" and hold
// (src/lib/familyPaymentGuard.ts reads those words before the status).
const REPEAT =
  'Recorded once: this payment was sent again with the same key, and nothing more was recorded.';
const KEY_MISMATCH = (month: string) =>
  `A different payment was already recorded with this key (another family, amount, month or method). Nothing more was recorded: check Recorded payments for ${month}.`;
const KEY_DELETED =
  'The payment sent with this key was recorded and then deleted, so it is not recorded again under the same key. '
  + 'Nothing was recorded now. To record it, press Record again: it goes in as a new payment.';
const KEY_UNREADABLE =
  'This payment\'s key could not be looked up, so the payment was not sent on. Nothing was recorded by this request: '
  + 'retry it (the same payment with the same key is recorded once) or check Recorded payments.';
const NO_ANSWER =
  'The database did not answer, so this payment may or may not have been recorded. Do not enter it as a new payment: '
  + 'retry it (the same payment with the same key is recorded once) or check Recorded payments.';
// Aurelia C6 (R9-FINANCE Minor 8): calculate-tuition only asked to wait (429) for some children's
// balances. Refused before anything is written, answered 429 with retryAfter: Batch Payment and the
// panel's Send again wait and send the same payment again (Record a family payment says to press again);
// src/lib/familyPaymentGuard.ts KNOWN_REFUSALS lists the sentence.
const STILL_CALCULATING = (n: number, of: number, month: string) =>
  `The balance of ${n} of the family's ${of} children for ${month} is still being calculated. Nothing was recorded; try again in a minute.`;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/** The money fields a key is recorded with: a resend must carry the same ones. */
interface KeyedRequest {
  family_id: string;
  amount: number;
  month: string;
  method: string;
}

/** What a retry key was used for, read with the service client. */
type KeyRecord =
  | { state: 'none' }
  | { state: 'deleted' }
  | { state: 'unreadable'; detail: string }
  | {
    state: 'recorded';
    payment: { family_id: string | null; amount: number; method: string };
    request: KeyedRequest | null;
    answer: Record<string, unknown> | null;
  };

/**
 * The payments row the key names; the first answer and the request it was
 * recorded for, from that payment's family_payment_completed audit row
 * (written in the same transaction); or, with no row, whether delete-payment
 * removed one (payment_deletions keeps the id).
 */
// deno-lint-ignore no-explicit-any
async function readKey(supabase: any, key: string): Promise<KeyRecord> {
  const { data: payment, error } = await supabase
    .from('payments').select('id, family_id, amount, method').eq('id', key).maybeSingle();
  if (error) return { state: 'unreadable', detail: error.message ?? String(error) };
  if (!payment) {
    const { data: gone, error: goneError } = await supabase
      .from('payment_deletions').select('id').eq('payment_id', key).limit(1);
    if (goneError) return { state: 'unreadable', detail: goneError.message ?? String(goneError) };
    return (gone ?? []).length > 0 ? { state: 'deleted' } : { state: 'none' };
  }
  const { data: rows, error: auditError } = await supabase
    .from('audit_log').select('diff')
    .eq('entity', 'family_payment').eq('entity_id', key).eq('action', 'family_payment_completed')
    .limit(1);
  if (auditError) return { state: 'unreadable', detail: auditError.message ?? String(auditError) };
  const diff = rows?.[0]?.diff ?? null;
  const request = diff?.request && typeof diff.request === 'object' ? diff.request as KeyedRequest : null;
  const answer = diff?.answer && typeof diff.answer === 'object' ? diff.answer as Record<string, unknown> : null;
  return {
    state: 'recorded',
    payment: { family_id: payment.family_id ?? null, amount: Number(payment.amount), method: String(payment.method ?? '') },
    request,
    answer,
  };
}

/** Whether a recorded key was recorded for these money fields (the payments row and the request kept with it). */
function sameRequest(k: Extract<KeyRecord, { state: 'recorded' }>, want: KeyedRequest): boolean {
  return !!k.request
    && k.request.family_id === want.family_id && Number(k.request.amount) === want.amount
    && k.request.month === want.month && String(k.request.method ?? '').trim() === want.method
    && k.payment.family_id === want.family_id && k.payment.amount === want.amount
    && k.payment.method.trim() === want.method;
}

interface SiblingBalance {
  id: string;
  name: string;
  debt: number;
  credit: number;
  order: number;
}

interface AllocationResult {
  studentId: string;
  studentName: string;
  beforeDebt: number;
  applied: number;
  afterDebt: number;
  excessTransferred: number;
  creditOnBill: number; // beyond what the family owes, on this bill as credit
  allocationOrder: number;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // The screen's retry key, once the request is read; and the answer, once the
  // database has said yes (from then on nothing may answer an error).
  let key: string | null = null;
  let recorded: Record<string, unknown> | null = null;
  const respond = (body: Record<string, unknown>, status = 200, headers: Record<string, string> = {}) => new Response(
    JSON.stringify(key ? { ...body, keyed: true, retryKey: key } : body),
    { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', ...headers } },
  );

  try {
    // Rate limit by IP
    const clientIP = getClientIP(req);
    const ipLimit = checkRateLimit(clientIP, 10, 60000, 'ip');
    
    if (ipLimit.limited) {
      return rateLimitResponse(ipLimit.resetAt, corsHeaders);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('No authorization header');

    const { data: { user }, error: userError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (userError || !user) throw new Error('Unauthorized');

    // Rate limit by user
    const userLimit = checkRateLimit(user.id, 10, 60000, 'user');
    if (userLimit.limited) {
      return rateLimitResponse(userLimit.resetAt, corsHeaders);
    }

    // Check admin role. Every role row, not .single(): an admin who also
    // holds teacher or student has two rows and .single() errored, so a real
    // admin could not record a payment (audit F-11).
    const { data: roleRows } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id);

    if (!(roleRows || []).some((r: { role: string }) => r.role === 'admin')) {
      throw new Error('Unauthorized: Admin access required');
    }

    const SmartPaymentSchema = z.object({
      familyId: z.string().uuid(),
      amount: z.number().int().positive().max(500000000),
      method: z.string(),
      occurredAt: z.string().datetime(),
      memo: z.string().max(500).optional(),
      month: z.string().regex(/^\d{4}-\d{2}$/),
      // Money beyond what the family owes has one outcome: it goes on the
      // bill of the sibling listed first (highest debt) for the month, where
      // the carry makes it credit on their next bill (OVERPAYMENT, below).
      // Voluntary contributions were removed (D-23); 'unapplied_cash' is
      // what a screen opened before this change sends, and is refused when
      // there is money left over.
      leftoverHandling: z.enum(['credit_next_bill', 'unapplied_cash']).optional(),
      // The screen's retry key (A35): made once per payment, kept across a
      // retry, and the payments row id. Optional: a tab opened before it
      // existed sends none, and its payment gets an id made here.
      idempotencyKey: z.string().uuid().optional(),
    });
    // Was this key recorded? Writes nothing. A deploy from before A35 refuses
    // it as malformed (it has no family, amount or month).
    const LookupSchema = z.object({ lookup: z.literal(true), idempotencyKey: z.string().uuid() });

    const body = await req.json();
    if (body?.lookup === true) {
      key = LookupSchema.parse(body).idempotencyKey.toLowerCase();
      const k = await readKey(supabase, key);
      if (k.state === 'unreadable') {
        return respond({ error: `This payment's key could not be looked up (${k.detail}). Nothing was recorded by this check: try again.`, unknown: true }, 503);
      }
      return respond({ recorded: k.state === 'recorded', ...(k.state === 'deleted' ? { deleted: true } : {}) });
    }
    // A tab opened before the removal may still send the old option. Refuse
    // it, before anything is written (the audit row included), rather than
    // quietly treat the family's money as something else.
    if (body?.leftoverHandling === 'voluntary_contribution') {
      return new Response(
        JSON.stringify({ error: VOLUNTARY_REMOVED }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const {
      familyId,
      amount,
      method,
      occurredAt,
      memo,
      month,
      leftoverHandling,
      idempotencyKey,
    } = SmartPaymentSchema.parse(body);
    key = idempotencyKey ? idempotencyKey.toLowerCase() : null;
    const want: KeyedRequest = { family_id: familyId, amount, month, method: method.trim() };
    /** A recorded key: its first answer when it was recorded for these money fields, else a refusal. */
    const answerRecorded = (k: Extract<KeyRecord, { state: 'recorded' }>) => sameRequest(k, want)
      ? respond({ ...(k.answer ?? { parentPaymentId: key, totalPayment: k.payment.amount }), success: true, repeat: true, message: REPEAT })
      : respond({ error: KEY_MISMATCH(k.request?.month ?? month), keyMismatch: true }, 409);

    console.log('Processing smart family payment:', { familyId, amount, month, keyed: !!key });

    // A key already used: answered from what was recorded, before any balance
    // is read again (they have moved by this payment) and with nothing written.
    // A key that cannot be looked up is not sent on: the balances read next may
    // already hold this payment, and the split worked out from them would not
    // be the one recorded. (record_family_payment would refuse the id anyway.)
    if (key) {
      const k = await readKey(supabase, key);
      if (k.state === 'recorded') return answerRecorded(k);
      if (k.state === 'deleted') return respond({ error: KEY_DELETED, deleted: true }, 409);
      if (k.state === 'unreadable') {
        console.error('[smart-family-payment] key lookup before recording:', k.detail);
        return respond({ error: KEY_UNREADABLE, unknown: true }, 503);
      }
    }

    // Get family info
    const { data: family, error: familyError } = await supabase
      .from('families')
      .select('id, name')
      .eq('id', familyId)
      .single();

    if (familyError || !family) throw new Error('Family not found');

    // Step 1: Get all active siblings in family
    const { data: siblings, error: siblingsError } = await supabase
      .from('students')
      .select('id, full_name, family_id')
      .eq('family_id', familyId)
      .eq('is_active', true)
      .order('full_name');

    if (siblingsError) throw siblingsError;
    if (!siblings || siblings.length === 0) {
      throw new Error('No active students found in family');
    }

    console.log(`Found ${siblings.length} siblings in family`);

    // What each bill holds BEFORE the balances are read: a payment that goes in from here on changes it, and
    // record_family_payment then refuses this split (FP412, 20261231180000). No bill yet = 0.
    const { data: heldRows, error: heldError } = await supabase
      .from('invoices').select('student_id, recorded_payment').in('student_id', siblings.map((s) => s.id)).eq('month', month);
    if (heldError) throw new Error(`The family's bills for ${month} could not be read. Nothing was recorded.`);
    const heldBefore = new Map((heldRows ?? []).map((r) => [r.student_id, Number(r.recorded_payment || 0)]));

    // Step 2: Fetch live balances for each sibling
    const siblingBalances: SiblingBalance[] = [];

    // Parallel fetch for all siblings. A balance that could not be read (calculate-tuition
    // answered an error, threw, or answered without a finite, non-negative carryOutDebt) is
    // NOT a debt of 0 and the child is NOT left out: either would put the money on the other
    // children, a split the screen never showed. The payment is refused below, before anything
    // is written (Aurelia C5, R8-FINANCE Minor 8), the same rule the screens read balances by
    // (src/lib/familyBalanceRead.ts readBalanceAnswer).
    //
    // Aurelia C6 (R9-FINANCE Minor 8): calculate-tuition answering 429 (its rate limit, 30 reads a
    // minute) only asked to wait; nothing is wrong with the bill. Such a child is marked `wait`, and
    // a payment whose ONLY unread children are waits is refused 429 with retryAfter and its own
    // sentence (below); Batch Payment and Send again then wait and send the same payment, key included.
    const balancePromises = siblings.map(async (sibling): Promise<
      (SiblingBalance & { baseAmount: number; totalDiscount: number; totalAmount: number; discounts: any[] }) | { wait: number } | null
    > => {
      try {
        const { data: tuitionData, error: tuitionError } = await supabase.functions.invoke('calculate-tuition', {
          body: { studentId: sibling.id, month }
        });

        if (tuitionError) {
          // supabase-js keeps the Response on a function's error answer (FunctionsHttpError.context).
          const answer = (tuitionError as { context?: { status?: unknown; headers?: { get?: (name: string) => string | null } } }).context;
          if (answer?.status === 429) {
            const asked = Number(answer.headers?.get?.('Retry-After'));
            console.error(`calculate-tuition asked to wait for ${sibling.id}:`, asked);
            return { wait: Number.isFinite(asked) && asked > 0 ? Math.min(120, Math.ceil(asked)) : 30 };
          }
          console.error(`Error calculating tuition for ${sibling.id}:`, tuitionError);
          return null;
        }

        const debt = tuitionData?.carry?.carryOutDebt;
        if (typeof debt !== 'number' || !Number.isFinite(debt) || debt < 0) {
          console.error(`No balance figure for ${sibling.id}:`, tuitionData?.carry ?? null);
          return null;
        }
        const credit = tuitionData?.carry?.carryOutCredit ?? 0;

        return {
          id: sibling.id,
          name: sibling.full_name,
          debt,
          credit,
          order: 0,
          baseAmount: tuitionData?.baseAmount ?? 0,
          totalDiscount: tuitionData?.totalDiscount ?? 0,
          totalAmount: tuitionData?.totalAmount ?? 0,
          discounts: tuitionData?.discounts ?? [],
        } as SiblingBalance & { baseAmount: number; totalDiscount: number; totalAmount: number; discounts: any[] };
      } catch (e) {
        console.error(`Failed to get balance for ${sibling.id}:`, e);
        return null;
      }
    });

    const balanceResults = await Promise.all(balancePromises);
    // Refused before anything is written (no audit row, no payment): the split cannot be worked
    // out without every child's balance. The screens hold this sentence as a known refusal.
    const unread = balanceResults.filter((r) => r === null).length;
    if (unread > 0) {
      throw new Error(`The balance of ${unread} of the family's ${siblings.length} children for ${month} could not be read. Nothing was recorded.`);
    }
    // Only waits (C6): refused the same way, before anything is written, but as a wait (429 with
    // retryAfter), not as a broken bill. The key is not used, so the same payment sent after the
    // wait records it once. A real failure above wins over a wait: that sentence is the truer one.
    const waits = balanceResults.filter((r): r is { wait: number } => !!r && 'wait' in r);
    if (waits.length > 0) {
      const retryAfter = Math.max(...waits.map((w) => w.wait));
      return respond(
        { error: STILL_CALCULATING(waits.length, siblings.length, month), retryAfter },
        429,
        { 'Retry-After': String(retryAfter) },
      );
    }
    for (const result of balanceResults) {
      if (result && !('wait' in result)) siblingBalances.push(result);
    }

    // Step 3: Sort by debt descending (highest debt first)
    siblingBalances.sort((a, b) => b.debt - a.debt);
    siblingBalances.forEach((s, i) => s.order = i + 1);

    console.log('Sibling balances sorted by debt:', siblingBalances.map(s => ({ name: s.name, debt: s.debt })));

    // Step 4: Waterfall allocation, worked out in full before anything is
    // written. Each sibling, highest debt first, takes what they owe.
    const plan = siblingBalances.map((sibling) => ({ sibling, applied: 0, extra: 0 }));
    let toPlace = amount;
    for (const p of plan) {
      if (toPlace <= 0) break;
      p.applied = Math.min(p.sibling.debt, toPlace);
      toPlace -= p.applied;
    }

    // Money beyond what the family owes (OVERPAYMENT, owner's decision): it
    // goes on the bill of the sibling listed first (highest debt) - the
    // child unapplied cash used to go to - for the month, folded into that
    // sibling's allocation exactly as a Manual split amount above what is
    // owed is: one allocation row, one DR CASH/BANK / CR AR pair, one
    // compare-and-set on the bill. The carry turns it into credit on their
    // next bill. Refused, before anything is written, when the screen did
    // not say where it goes, or when it cannot be placed safely.
    const leftover = toPlace;
    if (leftover > 0) {
      if (leftoverHandling === 'unapplied_cash') {
        return respond({ error: UNAPPLIED_REPLACED }, 400);
      }
      if (leftoverHandling !== 'credit_next_bill') {
        throw new Error(`${leftover} is more than the family owes for ${month}, and the screen did not say where it goes. Nothing was recorded: reload the page and post the payment again.`);
      }
      // A sibling whose balance could not be worked out may owe some of it;
      // and with no balance at all there is no bill priced by
      // calculate-tuition to hold it.
      if (plan.length === 0 || plan.length < siblings.length) {
        throw new Error(`The balance of ${siblings.length - plan.length} of the family's ${siblings.length} children for ${month} could not be worked out, so the ${leftover} beyond what the family owes cannot be placed safely. Nothing was recorded: try again.`);
      }
      plan[0].extra = leftover;
    }

    // Worked out in full, then written in ONE database transaction
    // (record_family_payment, 20261121130000): the payments row, each
    // sibling's allocation, ledger pair and bill, and these audit rows - all
    // of it or none of it. It used to be a string of separate writes, so a
    // failure part-way left a payment row with no bill, or one sibling paid
    // and not the other (tuition audit phase 1b).
    const allocations: AllocationResult[] = [];
    const parentPaymentId = key ?? crypto.randomUUID();
    const audit: any[] = [{
      action: 'family_payment_initiated', entity: 'family_payment', entity_id: familyId,
      diff: { family_id: familyId, family_name: family.name, total_payment: amount, method, month },
    }];
    const toRecord: any[] = [];
    let remaining = amount;
    for (const { sibling, applied, extra } of plan) {
      if (remaining <= 0) break;
      const beforeDebt = sibling.debt;
      const afterDebt = beforeDebt - applied;
      // Passed on down the waterfall (the last sibling's excess is the leftover).
      const excessTransferred = remaining > beforeDebt ? remaining - beforeDebt : 0;
      // What goes on this sibling's bill: what they owe, plus the leftover
      // when they are listed first.
      const posted = applied + extra;
      if (posted > 0) {
        const sibData = sibling as any;
        toRecord.push({
          student_id: sibling.id,
          amount: posted,
          order: sibling.order,
          leg_memo: `Smart family payment (${sibling.order}/${siblingBalances.length})`
            + (extra > 0 ? `, including ${extra} beyond what the family owes, kept on the bill as credit` : ''),
          ar_memo: 'Smart family payment allocation',
          recorded_before: heldBefore.get(sibling.id) ?? 0,
          // Used only when the sibling has no bill for the month yet (the
          // calculator could not save one): the figures it worked out.
          new_bill: { base_amount: sibData.baseAmount ?? 0, discount_amount: sibData.totalDiscount ?? 0, total_amount: sibData.totalAmount ?? 0 },
        });
        audit.push({
          action: 'family_payment_allocation', entity: 'family_payment', entity_id: parentPaymentId,
          diff: {
            family_id: familyId, family_name: family.name, total_payment: amount, allocation_order: sibling.order,
            student: { id: sibling.id, name: sibling.name, before_debt: beforeDebt, applied, after_debt: afterDebt,
              // Beyond what the family owes, on this bill as credit.
              credit_on_bill: extra },
            excess_transferred: excessTransferred,
            remaining_to_allocate: remaining - applied,
          },
        });
        if (excessTransferred > 0 && sibling.order < siblingBalances.length) {
          const nextSibling = siblingBalances[sibling.order];
          audit.push({
            action: 'credit_transfer', entity: 'family_payment', entity_id: parentPaymentId,
            diff: { family_id: familyId, family_name: family.name,
              from_student: { id: sibling.id, name: sibling.name },
              to_student: { id: nextSibling?.id, name: nextSibling?.name },
              transfer_amount: excessTransferred },
          });
        }
        allocations.push({
          studentId: sibling.id, studentName: sibling.name, beforeDebt, applied, afterDebt,
          excessTransferred, creditOnBill: extra, allocationOrder: sibling.order,
        });
      }
      remaining -= applied;
    }
    const leftoverResult = leftover > 0
      ? { type: 'credit_next_bill', amount: leftover, studentId: plan[0].sibling.id, studentName: plan[0].sibling.name, month }
      : null;
    // The answer, worked out before the write: it is kept in the completed
    // audit row, in the same transaction, so a resend of this key gets it back
    // exactly (A35), with the money fields it was recorded for.
    const answer = {
      success: true,
      parentPaymentId,
      familyName: family.name,
      totalPayment: amount,
      totalAllocated: amount - remaining,
      allocations,
      leftover: leftoverResult,
    };
    audit.push({
      action: 'family_payment_completed', entity: 'family_payment', entity_id: parentPaymentId,
      diff: { family_id: familyId, family_name: family.name, total_payment: amount, total_allocated: amount - remaining,
        siblings_count: allocations.length,
        allocations: allocations.map((a) => ({ student_name: a.studentName, applied: a.applied })),
        leftover: leftoverResult,
        retry_key: key, request: want, answer },
    });

    let recordError: { code?: unknown; message?: string } | null = null;
    try {
      ({ error: recordError } = await supabase.rpc('record_family_payment', {
        p_payment_id: parentPaymentId,
        p_actor: user.id,
        p_family_id: familyId,
        p_primary_student_id: siblingBalances[0]?.id || siblings[0].id,
        p_amount: amount,
        p_method: method,
        p_occurred_at: occurredAt,
        p_memo: memo || `Smart family payment - ${siblingBalances.length} siblings`,
        p_month: month,
        p_key_prefix: 'smart-family',
        p_allocations: toRecord,
        p_audit: audit,
      }));
    } catch (e) {
      // Thrown, not answered: the same as a lost reply (below).
      recordError = { code: '', message: e instanceof Error ? e.message : String(e) };
    }
    if (recordError) {
      const code = typeof recordError.code === 'string' ? recordError.code : '';
      const message = recordError.message || 'The payment could not be recorded.';
      // Recorded after all: a resend of this key that crossed the first, or a
      // commit whose answer was lost. Answered as recorded, never as an error.
      if (key) {
        const k = await readKey(supabase, key);
        if (k.state === 'recorded') return answerRecorded(k);
      }
      if (code === 'FP409') return respond({ error: message, duplicate: true }, 409);
      if (code === '') {
        // No SQLSTATE: the database's answer never arrived. It may have committed.
        console.error('[smart-family-payment] no answer from the database:', message);
        return respond({ error: NO_ANSWER, unknown: true }, 503);
      }
      // The database answered with an error: its transaction was rolled back.
      console.error('[smart-family-payment] record_family_payment:', code, message);
      return respond({ error: `${message}${/Nothing (more )?was recorded/.test(message) ? '' : ' Nothing was recorded.'}` }, 400);
    }
    recorded = answer;

    // Recalculate each sibling's month, as every payment path does.
    for (const r of toRecord) {
      try {
        await supabase.functions.invoke('calculate-tuition', { body: { studentId: r.student_id, month } });
      } catch (e) {
        console.error('Failed to recalc tuition:', e);
      }
    }

    return respond(answer);
  } catch (error: any) {
    console.error('Error processing smart family payment:', error);
    // The payment is recorded: whatever failed after that is not the payment's answer.
    if (recorded) return respond(recorded);
    return respond({ error: error.message }, 400);
  }
});
