// The family payment "look first" guard (Project Aurelia C3, R6 Major 2 and QA-ENGINEERING-3).
//
// A press that got no answer may have been recorded, and pressing Record again
// is a SECOND payment: the family is credited twice. C2 held such a family in
// Batch Payment only; Record a family payment (the header's primary) kept its
// Record button live. And the function (before A35) answered 400 not only for
// its refusals but also when its own database call failed in transport,
// possibly after the payment committed, with " Nothing was recorded." appended:
// that sentence is not proof.
//
// Both dialogs now read one module, src/lib/familyPaymentGuard.ts, which this
// suite drives as it is (pure: no imports). Both dialogs are read too, to prove
// they use it and what they send.
//
// A35 (30 Nov 2026): every payment goes with a retry key made for it, which
// smart-family-payment records as the payment's id (the server side runs in
// family-payment-retry-key.test.mjs). While a dialog is open after a press with
// no answer, Retry asks the function whether it records a key once, and only
// then sends the same payment with the same key; the hold is lifted only when
// the answer settles the first press. Section 10 holds that.
//
// Run: node scripts/pgtest/family-payment-guard.test.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(resolve(repo, rel), "utf8").replace(/\r\n/g, "\n");

const guardSrc = read("src/lib/familyPaymentGuard.ts");
const tmp = resolve(tmpdir(), `familyPaymentGuard.${process.pid}.mjs`);
writeFileSync(tmp, (await transform(guardSrc, { loader: "ts", format: "esm" })).code);
const g = await import(pathToFileURL(tmp).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

/** A stand-in for sessionStorage; `refuse` makes every call throw, as blocked site data does. */
function fakeStorage(initial = {}, refuse = false) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem(k) { if (refuse) throw new Error("SecurityError"); return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { if (refuse) throw new Error("QuotaExceededError"); data.set(k, String(v)); },
    removeItem(k) { if (refuse) throw new Error("SecurityError"); data.delete(k); },
  };
}

const KEY = "hec.batch-family-payment.unconfirmed";
const FAM_A = "11111111-1111-4111-8111-111111111111";
const FAM_B = "22222222-2222-4222-8222-222222222222";
const A11 = `${FAM_A}:2026-11`;

console.log("\n1. The module is pure and keeps C2's storage key");
ok("imports nothing", !/^\s*import\s/m.test(guardSrc));
eq("the storage key is the one C2's Batch Payment guard used", g.FAMILY_PAYMENT_GUARD_STORE, KEY);
eq("a hold is per family and month", g.guardKey(FAM_A, "2026-11"), A11);
eq("no window (node): no storage, never a throw", g.sessionGuardStorage(), null);
eq("no window (node): the in-flight store is none too, never a throw (C4 lead: localStorage, else this tab)", g.inFlightStorage(), null);

console.log("\n2. Reading the holds");
eq("no storage: none held", [...g.readGuard(null)], []);
eq("nothing stored: none held", [...g.readGuard(fakeStorage())], []);
eq("unreadable JSON: none held", [...g.readGuard(fakeStorage({ [KEY]: "{not json" }))], []);
eq("an array: none held", [...g.readGuard(fakeStorage({ [KEY]: JSON.stringify(["x"]) }))], []);
eq("storage that throws: none held", [...g.readGuard(fakeStorage({ [KEY]: "{}" }, true))], []);
eq("a hold written by C2's Batch Payment (value = the family's name) is still held",
  [...g.readGuard(fakeStorage({ [KEY]: JSON.stringify({ [A11]: "Nguyễn family" }) }))], [A11]);
eq("a hold written now (value true) is held", [...g.readGuard(fakeStorage({ [KEY]: JSON.stringify({ [A11]: true }) }))], [A11]);
eq(
  "entries that are not family:YYYY-MM with a set value are dropped",
  [...g.readGuard(fakeStorage({ [KEY]: JSON.stringify({ [A11]: true, [`${FAM_B}:2026-11`]: 5, nocolon: true, [`${FAM_B}:2026-13`]: true, ":2026-11": true, [`${FAM_B}:2026-10`]: false }) }))],
  [A11],
);

console.log("\n3. Holding, checking and releasing");
const empty = new Set();
const one = g.holdFamily(empty, FAM_A, "2026-11");
ok("holdFamily returns a new Set and leaves the old one as it was", one !== empty && empty.size === 0 && one.size === 1);
ok("the held family and month is held", g.isHeld(one, FAM_A, "2026-11"));
ok("the same family for another month is not held", !g.isHeld(one, FAM_A, "2026-10"));
ok("another family for the same month is not held", !g.isHeld(one, FAM_B, "2026-11"));
ok("no family chosen: not held", !g.isHeld(one, "", "2026-11"));
ok("no family: nothing is held", g.holdFamily(empty, "", "2026-11").size === 0);
const three = g.holdFamily(g.holdFamily(one, FAM_B, "2026-11"), FAM_A, "2026-10");
const released = g.releaseMonth(three, "2026-11");
ok("opening Recorded for a month releases every family of that month", !g.isHeld(released, FAM_A, "2026-11") && !g.isHeld(released, FAM_B, "2026-11"));
ok("and no other month", g.isHeld(released, FAM_A, "2026-10") && released.size === 1);
ok("releaseMonth returns a new Set and leaves the old one as it was", released !== three && three.size === 3);
eq("the link opens Finance > Recorded for that month", g.recordedHref("2026-11"), "/admin?tab=finance&sub=recorded&month=2026-11");

console.log("\n4. Writing the holds (ids and months only, no name)");
{
  const s = fakeStorage();
  g.writeGuard(s, one);
  eq("held families are written under the key as true", JSON.parse(s.data.get(KEY)), { [A11]: true });
  ok("no family name is stored", !/family/i.test(s.data.get(KEY)));
  eq("and read back the same", [...g.readGuard(s)], [...one]);
  g.writeGuard(s, new Set());
  ok("none left: the key is removed", !s.data.has(KEY));
  let threw = false;
  try { g.writeGuard(fakeStorage({}, true), one); } catch { threw = true; }
  ok("storage that refuses never throws (this visit only)", !threw);
  g.writeGuard(null, one);
  ok("no storage: nothing to write, no throw", true);
}

console.log("\n5. One reading of smart-family-payment's error answers");
const cases = [
  // [name, answer, outcome]
  ["no answer (FunctionsFetchError, no status)", { status: null, message: "Failed to send a request to the Edge Function" }, "unknown"],
  ["the preview's refusal (409, 'Nothing was recorded')", { status: 409, message: "Made-up refusal: this family's bills changed since the dialog read them. Nothing was recorded." }, "refused"],
  ["the rate limit (429, before anything is read)", { status: 429, message: "Rate limit exceeded. Please try again later." }, "refused"],
  ["a gateway auth refusal (401, before the function runs)", { status: 401, message: "Invalid JWT" }, "refused"],
  // The QA-ENGINEERING-3 case: the RPC's transport failed, possibly after the commit, and the
  // function appended " Nothing was recorded." and answered 400.
  ["400: the function lost its database answer ('fetch failed' + appended sentence)", { status: 400, message: "TypeError: fetch failed Nothing was recorded." }, "unknown"],
  ["400: a connection reset with the appended sentence", { status: 400, message: "Connection reset by peer Nothing was recorded." }, "unknown"],
  ["400: the default when the error had no message", { status: 400, message: "The payment could not be recorded Nothing was recorded." }, "unknown"],
  ["400: a sibling read that failed in transport (no proof either way)", { status: 400, message: "fetch failed" }, "unknown"],
  ["400: sign-in (thrown before any write)", { status: 400, message: "Unauthorized" }, "refused"],
  ["400: not an admin (thrown before any write)", { status: 400, message: "Unauthorized: Admin access required" }, "refused"],
  ["400: no such family", { status: 400, message: "Family not found" }, "refused"],
  ["400: no active children", { status: 400, message: "No active students found in family" }, "refused"],
  ["400: voluntary contributions removed", { status: 400, message: "Voluntary contributions have been removed. Money paid beyond what the bills owe now goes on a bill as credit. Nothing was recorded: reload the page and post the payment again." }, "refused"],
  ["400: unapplied cash replaced", { status: 400, message: "Money paid beyond what the bills owe now shows as credit on the next bill; it is no longer kept as unapplied cash. Nothing was recorded: reload the page, check where the extra goes, and post the payment again." }, "refused"],
  ["400: leftover with no word where it goes", { status: 400, message: "100000 is more than the family owes for 2026-11, and the screen did not say where it goes. Nothing was recorded: reload the page and post the payment again." }, "refused"],
  ["400: a balance that could not be worked out", { status: 400, message: "The balance of 1 of the family's 2 children for 2026-11 could not be worked out, so the 100000 beyond what the family owes cannot be placed safely. Nothing was recorded: try again." }, "refused"],
  ["400: a zod validation answer", { status: 400, message: '[\n  {\n    "code": "too_small",\n    "minimum": 0,\n    "path": ["amount"],\n    "message": "Number must be greater than 0"\n  }\n]' }, "refused"],
  ["400: record_family_payment's admin check (rolled back)", { status: 400, message: "Only an admin can record a family payment. Nothing was recorded." }, "refused"],
  ["400: record_family_payment's shares check (rolled back)", { status: 400, message: "The children's shares add up to 900000, not the payment of 1000000. Nothing was recorded." }, "refused"],
  ["400: record_family_payment's no-bill check (rolled back)", { status: 400, message: "A child in this payment has no 2026-11 bill to put it on. Nothing was recorded: open their tuition for that month first." }, "refused"],
  ["400: record_family_payment's ledger accounts (rolled back)", { status: 400, message: "A child's ledger accounts could not be read. Nothing was recorded." }, "refused"],
  ["400: another payment for the family went in first (FP412, rolled back)", { status: 400, message: "Another payment for this family went in at the same moment, so what each child owes has changed. Nothing was recorded: reload, check it is not the same payment, and post it again if it is not." }, "refused"],
  ["400: the family's bills could not be read (before any write)", { status: 400, message: "The family's bills for 2026-11 could not be read. Nothing was recorded." }, "refused"],
  ["400: a known refusal with the transport words before it is not a known refusal", { status: 400, message: "fetch failed Only an admin can record a family payment. Nothing was recorded." }, "unknown"],
  ["already recorded (FP409 through the function's 400)", { status: 400, message: "This payment was already recorded. Nothing more was recorded: reload to see it." }, "already"],
  ["already recorded with no status", { message: "This payment was already recorded. Nothing more was recorded: reload to see it." }, "already"],
  ["a refusal sentence with no status (no Response, so nothing to prove it): refused only when known", { status: null, message: "Family not found" }, "refused"],
  ["an unknown sentence with no status", { status: null, message: "Something went wrong. Nothing was recorded." }, "unknown"],
  ["a 500 (the function may have written first)", { status: 500, message: "Edge Function returned a non-2xx status code" }, "unknown"],
  ["a gateway timeout (504)", { status: 504, message: "upstream request timeout" }, "unknown"],
  ["a 408 timeout said by a proxy", { status: 408, message: "Request Timeout" }, "unknown"],
  ["an empty answer", {}, "unknown"],
  ["a garbage status", { status: Number.NaN, message: "" }, "unknown"],
];
for (const [name, answer, want] of cases) eq(name, g.readFamilyPaymentError(answer), want);

console.log("\n6. Which outcomes hold the family");
eq("no answer holds", g.holdsAfter("unknown"), true);
eq("already recorded holds (a new press would be a second payment)", g.holdsAfter("already"), true);
eq("a refusal does not hold (nothing was recorded)", g.holdsAfter("refused"), false);
eq("recorded does not hold", g.holdsAfter("recorded"), false);
eq("status from a supabase-js error", g.statusOfFunctionError({ context: { status: 409 } }), 409);
eq("no context: no status", g.statusOfFunctionError({ message: "x" }), null);
eq("null error: no status", g.statusOfFunctionError(null), null);
ok("every outcome has its words", ["recorded", "refused", "already", "unknown"].every((o) => typeof g.FAMILY_PAYMENT_OUTCOME[o] === "string" && g.FAMILY_PAYMENT_OUTCOME[o].length > 0));
ok("the no-answer words never say it failed", !/fail/i.test(g.FAMILY_PAYMENT_OUTCOME.unknown) && /may have been recorded/.test(g.FAMILY_PAYMENT_OUTCOME.unknown));

console.log("\n7. The refusal list matches the function and the database function as they are");
{
  const fn = read("supabase/functions/smart-family-payment/index.ts");
  const rpc = read("supabase/migrations/20261231180000_payments_in_one_step.sql");
  ok("a database refusal with a SQLSTATE (rolled back) is answered 400 with 'Nothing was recorded.' appended",
    /return respond\(\{ error: `\$\{message\}\$\{\/Nothing \(more \)\?was recorded\/\.test\(message\) \? '' : ' Nothing was recorded\.'\}` \}, 400\)/.test(fn));
  ok("a database call with no answer at all (no SQLSTATE) is answered 503 unknown since A35, never 400",
    /if \(code === ''\) \{[\s\S]{0,200}return respond\(\{ error: NO_ANSWER, unknown: true \}, 503\)/.test(fn));
  ok("the function still answers every error caught before the database with 400", /return respond\(\{ error: error\.message \}, 400\)/.test(fn));
  ok("  except once the database said yes: then it answers the payment", /if \(recorded\) return respond\(recorded\);\s*return respond\(\{ error: error\.message \}, 400\)/.test(fn));
  const raised = [...rpc.matchAll(/RAISE EXCEPTION '([^']*(?:''[^']*)*)'/g)]
    .map((m) => m[1].replace(/''/g, "'"))
    .filter((s) => /Nothing (more )?was recorded/.test(s));
  ok("record_family_payment raises at least the twelve refusals read for the list", raised.length >= 12, String(raised.length));
  const unmatched = raised.filter((s) => {
    const sample = s.replace(/%/g, "2026-11");
    return g.readFamilyPaymentError({ status: 400, message: sample }) === "unknown";
  });
  eq("every record_family_payment refusal reads as refused or already", unmatched, []);

  // The function's own refusals, thrown before its one database call. A new one added there
  // without a line in KNOWN_REFUSALS reads as "unknown" (safe, but it holds the family for
  // nothing): this fails so the list is kept with the function.
  const sample = (tpl) => tpl.replace(/\$\{month\}/g, "2026-11").replace(/\$\{[^}]*\}/g, "1");
  const thrown = fn.split("\n")
    .filter((line) => /throw new Error\(/.test(line) && !/recordError/.test(line))
    .map((line) => (line.match(/throw new Error\((['`])((?:(?!\1).)*)\1\)/) ?? [])[2])
    .filter(Boolean)
    .map(sample);
  const constants = [...fn.matchAll(/^const (VOLUNTARY_REMOVED|UNAPPLIED_REPLACED) =\s*'([^']*)'\s*\+\s*'([^']*)';/gm)].map((m) => m[2] + m[3]);
  ok("the function's own refusals were found (thrown sentences and the two leftover constants)", thrown.length >= 6 && constants.length === 2, `${thrown.length} thrown, ${constants.length} constants`);
  const loose = [...thrown, ...constants].filter((s) => g.readFamilyPaymentError({ status: 400, message: s }) !== "refused");
  eq("every refusal the function throws before its database call reads as refused", loose, []);
}

console.log("\n8. Both dialogs use the one guard and the one reading");
const single = read("src/components/admin/SmartFamilyPaymentModal.tsx");
const batch = read("src/components/admin/BatchFamilyPaymentModal.tsx");
for (const [name, src] of [["Record a family payment", single], ["Batch Payment", batch]]) {
  ok(`${name} imports the guard`, /from "@\/lib\/familyPaymentGuard"/.test(src));
  ok(`${name} reads errors through readFamilyPaymentError`, /readFamilyPaymentError\(/.test(src));
  ok(`${name} no longer calls any 4xx or "Nothing was recorded" a refusal by itself`, !/status >= 400 && status < 500/.test(src) && !/\/Nothing \(more \)\?was recorded\/\.test/.test(src));
  ok(`${name} keeps no storage key or sessionStorage of its own`, !/sessionStorage\./.test(src) && !/hec\.batch-family-payment/.test(src));
  ok(`${name} re-reads the holds when it opens (the other dialog may have set one)`, /readGuard\(sessionGuardStorage\(\)\)/.test(src));
  ok(`${name} releases a month only from its Recorded link`, /releaseMonth\(/.test(src) && /recordedHref\(/.test(src));
}
ok("Record a family payment: Record is off while the chosen family and month is held",
  /const heldNow = [^\n]*isHeld\(holds, selectedFamilyId, formData\.month\)/.test(single)
  && /type="submit"\s+disabled=\{[^}]*heldNow[^}]*\}/.test(single));
ok("Record a family payment: a submit while held sends nothing (Enter in a field included)",
  /if \(heldNow\) \{[^}]*return; \}/.test(single.slice(single.indexOf("const handleSubmit"), single.indexOf("sendSmartFamilyPayment(payload)"))));
// C11 (changed on purpose, R14-FINANCE Major 1): a fall found at the press holds the family too, and then the balance box (not the
// held box) says why, so Record is described by that box first.
ok("Record a family payment: the button says why it is off",
  /aria-describedby=\{balanceFell \|\| balanceLook \? "smart-family-balance-moved" : heldNow \? "smart-family-held-reason"/.test(single)
    && /id="smart-family-held-reason"/.test(single) && /id="smart-family-balance-moved"/.test(single));
ok("Record a family payment: an unclear answer is never a red toast", !/toast\.error\(error\.message/.test(single) && /toast\.warning\(outcome === "already"/.test(single));
ok("Record a family payment: holds the family and month after an unclear answer", /if \(holdsAfter\(outcome\)\) setHolds\(\(prev\) => holdFamily\(prev, selectedFamilyId, sentFor\)\)/.test(single));
// C5 (changed on purpose): Record is also off while an earlier run still finishes in this tab.
ok("Batch Payment: Record is off while a held family is to be sent", /disabled=\{loadingDebts \|\| grandTotalPayment <= 0 \|\| waitingToBeChecked\.length > 0 \|\| earlierRunGoing\}/.test(batch));
// C5 (changed on purpose): the hold is written for each family as its answer comes, so a run cut short keeps it.
ok("Batch Payment: holds after an unclear answer, at once", /if \(holdsAfter\(outcome\)\) holdNow\(family\.familyId, runMonth\);/.test(batch));

console.log("\n9. What is sent: the same seven fields, and one retry key made for each payment (A35)");
const FIELDS = ["amount", "familyId", "idempotencyKey", "leftoverHandling", "memo", "method", "month", "occurredAt"];
const fieldsIn = (text) => [...new Set([...text.matchAll(/^\s*(familyId|amount|method|occurredAt|memo|month|leftoverHandling|idempotencyKey)\b/gm)].map((m) => m[1]))].sort();
const singlePayload = single.slice(single.indexOf("const payload = {"), single.indexOf("sent = payload;"));
eq("Record a family payment sends the seven fields and the key", fieldsIn(singlePayload), FIELDS);
// C9 (changed on purpose, R12-FINANCE Minor 1): Batch's body is made in newBody, once per family per run, so a payment the
// server asked to wait for can be sent again exactly as it went (the same body, the same key). Its type lists the same fields.
const batchBody = batch.slice(batch.indexOf("const body: BatchBody = {"), batch.indexOf("return body;"));
eq("Batch Payment sends the seven fields and the key", fieldsIn(batchBody), FIELDS);
eq("  and its BatchBody type is exactly those", fieldsIn(batch.slice(batch.indexOf("type BatchBody = {"), batch.indexOf("interface PlannedFamily"))), FIELDS);
ok("each payment's key is made for it at the press (newRetryKey), never taken from an earlier press",
  /idempotencyKey: newRetryKey\(\)/.test(singlePayload) && /idempotencyKey: newRetryKey\(\)/.test(batchBody)
    // C9: the one exception is the same payment sent again after the server asked to wait (its own body, kept as it went).
    && /const body: BatchBody = p\.body \?\? newBody\(family, amount\);/.test(batch));
for (const [name, src] of [["Record a family payment", single], ["Batch Payment", batch]]) {
  ok(`${name}: one call to the function, through one helper that keeps the sentence, the status and the body`,
    (src.match(/functions\.invoke\("smart-family-payment"/g) || []).length === 1 && /const sendSmartFamilyPayment = async/.test(src)
      && /body: await functionErrorBody\(error\)/.test(src) && /status: statusOfFunctionError\(error\)/.test(src));
}
ok("Record a family payment sends its payload through it", /sendSmartFamilyPayment\(payload\)/.test(single));
ok("Batch Payment sends each family's body through it", /sendSmartFamilyPayment\(body\)/.test(batch));
ok("Record a family payment still confirms the month first", /if \(!tuitionMonth\.confirmed\)/.test(single));
ok("Batch Payment still confirms the month first", /if \(!tuitionMonth\.confirmed\)/.test(batch));

console.log("\n10. The retry key (A35)");
{
  const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const k1 = g.newRetryKey(), k2 = g.newRetryKey();
  ok("newRetryKey makes a version 4 uuid, a new one each time", UUID4.test(k1) && UUID4.test(k2) && k1 !== k2, [k1, k2]);
  const desc = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  if (desc?.configurable) {
    const real = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", { value: { getRandomValues: (b) => real.getRandomValues(b) }, configurable: true });
    const k3 = g.newRetryKey();
    Object.defineProperty(globalThis, "crypto", desc);
    ok("  without randomUUID (an insecure page) it still makes one from getRandomValues", UUID4.test(k3) && k3 !== k1, k3);
  }

  const probe = g.retryKeyLookup(k1);
  eq("the lookup is the key and nothing else of the payment", probe, { lookup: true, idempotencyKey: k1 });
  ok("  no family, amount, method, date or month: a deploy from before the key refuses it as malformed and records nothing",
    !["familyId", "amount", "method", "occurredAt", "month"].some((f) => f in probe));

  const keyed = (o = {}) => ({ keyed: true, retryKey: k1, ...o });
  const oldZod = { error: '[\n  {\n    "code": "invalid_type",\n    "expected": "string",\n    "received": "undefined",\n    "path": ["familyId"],\n    "message": "Required"\n  }\n]' };
  eq("confirmsRetryKey: keyed and the same key", g.confirmsRetryKey(keyed(), k1), true);
  eq("  the key in capitals is the same key", g.confirmsRetryKey(keyed({ retryKey: k1.toUpperCase() }), k1), true);
  eq("  another key confirms nothing", g.confirmsRetryKey(keyed({ retryKey: k2 }), k1), false);
  eq("  `keyed` missing confirms nothing", g.confirmsRetryKey({ retryKey: k1 }, k1), false);
  eq("  an older deploy's refusal of the lookup confirms nothing", g.confirmsRetryKey(oldZod, k1), false);
  eq("  no answer confirms nothing", g.confirmsRetryKey(null, k1), false);
  eq("  a key that is not a uuid confirms nothing", g.confirmsRetryKey({ keyed: true, retryKey: "x" }, "x"), false);

  eq("afterLookup: no answer -> not-confirmed (nothing is sent, the hold stays)", g.afterLookup(null, k1), "not-confirmed");
  eq("  an older deploy's refusal -> not-confirmed", g.afterLookup(oldZod, k1), "not-confirmed");
  eq("  a 503 from the lookup (keyed, unknown) -> send (the function keys; the payment's own send answers)", g.afterLookup(keyed({ unknown: true }), k1), "send");
  eq("  keyed, not recorded -> send", g.afterLookup(keyed({ recorded: false }), k1), "send");
  eq("  keyed, recorded -> send (the send answers the first payment, nothing more)", g.afterLookup(keyed({ recorded: true }), k1), "send");
  eq("  keyed, recorded and deleted since -> deleted", g.afterLookup(keyed({ recorded: false, deleted: true }), k1), "deleted");

  const yes = keyed({ success: true, parentPaymentId: k1, allocations: [] });
  eq("afterResend: a yes under this key -> recorded", g.afterResend({ data: yes }, k1), "recorded");
  eq("  the repeat's yes (recorded by the first press) -> recorded", g.afterResend({ data: { ...yes, repeat: true } }, k1), "recorded");
  eq("  a yes that does not say keyed (an older deploy) -> unclear: it may be a second payment, the hold stays",
    g.afterResend({ data: { success: true, parentPaymentId: k1 } }, k1), "unclear");
  eq("  a yes under another payment id -> unclear", g.afterResend({ data: keyed({ success: true, parentPaymentId: k2 }) }, k1), "unclear");
  eq("  refused as recorded and then deleted -> deleted", g.afterResend({ errorBody: keyed({ deleted: true, error: "x" }) }, k1), "deleted");
  eq("  `deleted` without the key confirmed -> unclear", g.afterResend({ errorBody: { deleted: true } }, k1), "unclear");
  eq("  503 unknown -> unclear", g.afterResend({ errorBody: keyed({ unknown: true }) }, k1), "unclear");
  eq("  the key recorded with other money fields -> unclear", g.afterResend({ errorBody: keyed({ keyMismatch: true }) }, k1), "unclear");
  eq("  a refusal (it does not settle the first press) -> unclear", g.afterResend({ errorBody: keyed({ error: "Family not found" }) }, k1), "unclear");
  eq("  no answer -> unclear", g.afterResend({}, k1), "unclear");

  const both = g.holdFamily(g.holdFamily(new Set(), FAM_A, "2026-11"), FAM_B, "2026-11");
  const one = g.releaseFamily(both, FAM_A, "2026-11");
  ok("releaseFamily lifts that family and month only, and returns a new Set",
    !g.isHeld(one, FAM_A, "2026-11") && g.isHeld(one, FAM_B, "2026-11") && both.size === 2 && one !== both);

  const errorWith = (body, status = 409) => ({ message: "Edge Function returned a non-2xx status code", context: new Response(typeof body === "string" ? body : JSON.stringify(body), { status }) });
  const e1 = errorWith(keyed({ deleted: true, error: "gone" }));
  eq("functionErrorBody reads the answer's JSON", await g.functionErrorBody(e1), keyed({ deleted: true, error: "gone" }));
  ok("  from a clone: the body is still there to read", (await e1.context.json()).error === "gone");
  eq("  not JSON: null", await g.functionErrorBody(errorWith("<html>bad gateway</html>", 502)), null);
  eq("  no Response (no answer): null", await g.functionErrorBody(new Error("Failed to send a request to the Edge Function")), null);
  eq("  an array: null", await g.functionErrorBody(errorWith([1, 2])), null);

  ok("the words: every Retry sentence is there", typeof g.FAMILY_PAYMENT_RETRY.button("1.000.000 ₫") === "string" && typeof g.FAMILY_PAYMENT_RETRY.batchButton(2) === "string"
    && typeof g.FAMILY_PAYMENT_RETRY.notConfirmed("November 2026") === "string" && typeof g.FAMILY_PAYMENT_RETRY.stillUnclear("November 2026") === "string"
    && typeof g.FAMILY_PAYMENT_HOLD.retryHow("November 2026") === "string");
  ok("  not confirmed and still unclear never say it failed or was not recorded",
    ![g.FAMILY_PAYMENT_RETRY.notConfirmed("November 2026"), g.FAMILY_PAYMENT_RETRY.stillUnclear("November 2026")].some((t) => /fail|not recorded/i.test(t)));
}

console.log("\n10b. The dialogs retry only with the key, and lift a hold only when the answer settles it");
{
  const retry = single.slice(single.indexOf("const handleRetry = async"), single.indexOf("const resetForm = "));
  // C9 (changed on purpose, R12-FINANCE Minor 4): the lookup is paced (lookupWithPace: a 429 waits the server's time and asks
  // again), and a 429 that outlasts the waits is a wait (afterLookupAnswer), never "could not be confirmed". Neither sends.
  const lookupPace = single.slice(single.indexOf("const lookupWithPace = async"), single.indexOf("// The dialog's first focus"));
  ok("Record a family payment: Retry asks first (the lookup), and sends nothing when the function does not confirm the key",
    retry.indexOf("lookup = await lookupWithPace(key);") > 0
      && /return await sendSmartFamilyPayment\(retryKeyLookup\(key\)\);/.test(lookupPace)
      && /const step = afterLookupAnswer\(lookup, key, lookupStatus\);/.test(retry)
      && /if \(step === "wait"\) \{[\s\S]*?return;\s*\}/.test(retry)
      && /if \(step === "not-confirmed"\) \{[\s\S]*?return;\s*\}/.test(retry)
      && retry.indexOf('step === "wait"') < retry.indexOf("sendSmartFamilyPayment(attempt.body)")
      && retry.indexOf('step === "not-confirmed"') < retry.indexOf("sendSmartFamilyPayment(attempt.body)"));
  ok("  the lookup's pace: only a 429 waits, at most LOOKUP_MAX_WAITS times, the server's own time, and stops when the dialog goes",
    /if \(e\?\.status !== 429 \|\| waits >= LOOKUP_MAX_WAITS \|\| !openNow\.current\) throw e;/.test(lookupPace)
      && /const seconds = retryAfterSeconds\(429, e\?\.body \?\? null\) \?\? 30;/.test(lookupPace)
      && /const stopped = await waitUnlessStopped\(seconds \* 1000, \(\) => !openNow\.current\);/.test(lookupPace)
      && /const LOOKUP_MAX_WAITS = 3;/.test(single) && !/touchInFlight/.test(lookupPace));
  ok("  it sends the payment as it was sent, with its key (never the form as it is now)",
    /sendSmartFamilyPayment\(attempt\.body\)/.test(retry) && !/formData/.test(retry) && /const key = attempt\.body\.idempotencyKey;/.test(retry));
  ok("  the hold is lifted only after a recorded or deleted answer",
    (single.match(/releaseFamily\(/g) || []).length === 1 && (retry.match(/settle\(\);/g) || []).length === 2
      && /afterResend\(\{ data \}, key\) === "recorded"\) \{\s*settle\(\);/.test(retry)
      && /afterResend\(\{ errorBody: e\?\.body \}, key\) === "deleted"\) \{[\s\S]{0,200}settle\(\);/.test(retry));
  // C8 (changed on purpose, R11-FINANCE Major 2): with whether this browser kept it before the send, so a Retry can tell it was forgotten elsewhere.
  ok("  a press is kept for Retry only after no clear answer", /if \(outcome === "unknown" && sent\) setUnclear\(\{ familyId: selectedFamilyId, month: sentFor, body: sent, kept: keptAtSend \}\)/.test(single)
    && /keptAtSend = rememberInFlight\(inFlightStorage\(\), payload, formData\.memo\.trim\(\) \? "typed" : "none", Date\.now\(\), userId\) !== null;/.test(single));
  ok("  Retry shows only for the held press still in memory (same family and month)",
    /const canRetry = heldNow && !!unclear && unclear\.familyId === selectedFamilyId && unclear\.month === formData\.month;/.test(single)
      && /\{canRetry && unclear && \(/.test(single));
  ok("  closing the dialog forgets the press and its key (the hold stays)", /const handleClose = \(\) => \{[\s\S]{0,200}setUnclear\(null\);/.test(single));
  ok("  Record stays off while held, Retry or not", /type="submit"\s+disabled=\{[^}]*heldNow[^}]*\}/.test(single));

  const bRetry = batch.slice(batch.indexOf("const retryUnclear = async"), batch.indexOf("const handleClose = "));
  // C9 (changed on purpose, R12-FINANCE Minor 4): the lookup is paced like the payments (sendWithPace, no key: it sends no
  // payment), and a 429 that outlasts the waits is a wait, read with afterLookupAnswer; neither sends anything.
  ok("Batch Payment: Retry asks first (one lookup) and sends nothing when the function does not confirm the key",
    /lookup = await sendWithPace\(\(\) => sendSmartFamilyPayment\(retryKeyLookup\(firstKey\)\), pendingResults\[0\]\.familyName, \(\) => stop\.stopped, undefined, true\);/.test(bRetry)
      && /const lookedUp = afterLookupAnswer\(lookup, firstKey, lookupStatus\);/.test(bRetry)
      && /if \(lookedUp === "wait"\) \{[\s\S]*?return;\s*\}/.test(bRetry)
      && /if \(lookedUp === "not-confirmed"\) \{[\s\S]*?return;\s*\}/.test(bRetry)
      && bRetry.indexOf('"not-confirmed"') < bRetry.indexOf("sendSmartFamilyPayment(sent)")
      && bRetry.indexOf('lookedUp === "wait"') < bRetry.indexOf("sendSmartFamilyPayment(sent)"));
  // C4 (changed on purpose): the resend is paced on the payment limit (sendWithPace sends the same body again after a 429).
  // C5 (changed on purpose): the resend stops waiting when the dialog is closed or left.
  // C6 (changed on purpose, code review): the entry records the resend first (no "forget" for 10 minutes).
  // C7 (changed on purpose, R10 Minor 5): the key goes with it, so a resend after a 429 wait records itself too.
  // C8 (changed on purpose, R11-FINANCE Major 2): after the touch the store is read again; a payment forgotten in another tab is not sent.
  ok("  each family's payment goes as it was sent, with its own key", /const sent = unclearSent\.get\(r\.familyId\)!;\s*(?:\/\/[^\n]*\n\s*)*touchInFlight\(inFlightStorage\(\), sent\.idempotencyKey, Date\.now\(\)\);\s*(?:\/\/[^\n]*\n\s*)*if \(forgotten\(r\.familyId\)\) \{\s*goneIds\.push\(r\.familyId\);\s*continue;\s*\}\s*try \{\s*(?:\/\/[^\n]*\n\s*)*const data = await sendWithPace\(\(\) => sendSmartFamilyPayment\(sent\), r\.familyName, \(\) => stop\.stopped, sent\.idempotencyKey\);/.test(bRetry));
  ok("  Retry stops before the next family once the dialog is closed or left (C5)", /for \(const r of pendingResults\) \{\s*if \(stop\.stopped\) break;/.test(bRetry));
  ok("  a family's hold is lifted only after a recorded or deleted answer",
    (bRetry.match(/settled\.push\(r\.familyId\)/g) || []).length === 2
      && /afterResend\(\{ data \}, sent\.idempotencyKey\) === "recorded"\) \{[^}]*\}\);\s*settled\.push/.test(bRetry)
      && /afterResend\(\{ errorBody: e\?\.body \}, sent\.idempotencyKey\) === "deleted"\) \{[\s\S]{0,250}settled\.push/.test(bRetry)
      && (batch.match(/releaseFamily\(/g) || []).length === 1);
  ok("  a payment is kept for Retry only after no clear answer", /if \(outcome === "unknown" && sent\) newUnclear\.set\(family\.familyId, sent\)/.test(batch));
  ok("  reopening the dialog forgets the payments and their keys", /setUnclearSent\(new Map\(\)\);/.test(batch));
}

// ---------------------------------------------------------------------------------------------
// C4 (R7-FINANCE Major 3): a payment in flight is kept BEFORE it is sent, cleared only on a definite
// answer, and asked about with its own key when a dialog opens again; Send again uses the same key.
console.log("\n11. A payment in flight: the store (ids, month, amount, method, date, key and who sent it)");
const FLIGHT = "hec.family-payment.in-flight";
const K1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const K2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const K3 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
// Two admins at one browser (C5): made-up ids.
const ADMIN_A = "a0000000-0000-4000-8000-00000000000a";
const ADMIN_B = "b0000000-0000-4000-8000-00000000000b";
const T0 = 1_764_300_000_000;
const MIN = 60_000, DAY = 24 * 60 * MIN;
const bodyOf = (o = {}) => ({ familyId: FAM_A, amount: 1_000_000, method: "Bank Transfer", occurredAt: "2026-11-28T00:00:00.000Z", memo: "Nguyễn family, cash from Mrs Lan", month: "2026-11", leftoverHandling: undefined, idempotencyKey: K1, ...o });
{
  eq("its own storage key (a new one: never renamed)", g.FAMILY_PAYMENT_IN_FLIGHT_STORE, FLIGHT);
  ok("a different key from the holds", g.FAMILY_PAYMENT_IN_FLIGHT_STORE !== g.FAMILY_PAYMENT_GUARD_STORE);
  const e = g.inFlightEntry(bodyOf(), "typed", T0, ADMIN_A);
  eq("an entry keeps the money fields, the key and who sent it", e && [e.key, e.familyId, e.month, e.amount, e.method, e.occurredAt, e.memo, e.userId], [K1, FAM_A, "2026-11", 1_000_000, "Bank Transfer", "2026-11-28T00:00:00.000Z", "typed", ADMIN_A]);
  ok("  and never the memo's words", !JSON.stringify(e).includes("Mrs Lan") && !JSON.stringify(e).includes("Nguyễn"));
  eq("  leftover kept only as the one value the function takes", g.inFlightEntry(bodyOf({ leftoverHandling: "credit_next_bill" }), "none", 1, ADMIN_A)?.leftoverHandling, "credit_next_bill");
  eq("no key: nothing to keep", g.inFlightEntry(bodyOf({ idempotencyKey: "" }), "none", 1, ADMIN_A), null);
  eq("an amount that is not a whole positive number: nothing kept", g.inFlightEntry(bodyOf({ amount: 0 }), "none", 1, ADMIN_A), null);
  eq("a month that is not YYYY-MM: nothing kept", g.inFlightEntry(bodyOf({ month: "2026-13" }), "none", 1, ADMIN_A), null);
  eq("no one signed in to own it: nothing kept (C5)", [g.inFlightEntry(bodyOf(), "none", 1, null), g.inFlightEntry(bodyOf(), "none", 1, "")], [null, null]);
  const s = fakeStorage();
  g.writeInFlight(s, [e]);
  ok("written under its key, without the memo, with the owner", s.data.has(FLIGHT) && !s.data.get(FLIGHT).includes("Mrs Lan") && s.data.get(FLIGHT).includes(ADMIN_A));
  eq("and read back the same", g.readAllInFlight(s), [e]);
  eq("unreadable JSON reads as none", g.readAllInFlight(fakeStorage({ [FLIGHT]: "{oops" })), []);
  eq("an object (not a list) reads as none", g.readAllInFlight(fakeStorage({ [FLIGHT]: JSON.stringify({ a: 1 }) })), []);
  eq("a malformed entry is dropped, a good one kept", g.readAllInFlight(fakeStorage({ [FLIGHT]: JSON.stringify([e, { ...e, key: "x" }, { ...e, key: K2, amount: -5 }, { ...e, key: K2, memo: "Mrs Lan" }, { ...e, key: K3, userId: "" }]) })).map((x) => x.key), [K1]);
  eq("storage that throws reads as none", g.readAllInFlight(fakeStorage({}, true)), []);
  let threw = false;
  try { g.writeInFlight(fakeStorage({}, true), [e]); g.rememberInFlight(fakeStorage({}, true), bodyOf(), "none", 1, ADMIN_A); g.forgetInFlight(fakeStorage({}, true), K1); } catch { threw = true; }
  ok("storage that refuses never throws", !threw);
  g.writeInFlight(s, []);
  ok("none left: the key is removed", !s.data.has(FLIGHT));
  const two = g.markInFlight(g.markInFlight([], e), { ...e, key: K2, month: "2026-10" });
  ok("markInFlight adds; the same key replaces", two.length === 2 && g.markInFlight(two, { ...e, amount: 5 }).filter((x) => x.key === K1).length === 1);
  eq("clearInFlight drops one by key (any case)", g.clearInFlight(two, K1.toUpperCase()).map((x) => x.key), [K2]);
  ok("there is no month-wide forget any more (C5: an entry goes by its own key only)", g.releaseMonthInFlight === undefined && g.forgetMonthInFlight === undefined);
  eq("inFlightFor finds the family and month", g.inFlightFor(two, FAM_A, "2026-10").map((x) => x.key), [K2]);
  eq("settled by recorded, refused and already; not by no answer",
    ["recorded", "refused", "already", "unknown"].map((o) => g.settlesInFlight(o)), [true, true, true, false]);
  eq("Batch Payment's default memo is made in one place", g.batchDefaultMemo("Gia đình Phạm"), "Batch payment – Gia đình Phạm");
}

console.log("\n12. Hold written before the send, cleared on a definite answer (the order the dialogs use)");
{
  // The send looks at the storage at the moment it is called: the payment must already be there.
  const s = fakeStorage();
  let seenAtSend = null;
  const send = async (body) => { seenAtSend = g.readAllInFlight(s).map((x) => x.key); return { success: true, keyed: true, retryKey: body.idempotencyKey, parentPaymentId: body.idempotencyKey }; };
  const body = bodyOf();
  g.rememberInFlight(s, body, "typed", Date.now(), ADMIN_A);
  const answer = await send(body);
  eq("at the moment of the send the payment is already kept, with its key", seenAtSend, [K1]);
  if (g.afterResend({ data: answer }, K1) === "recorded") g.forgetInFlight(s, K1);
  eq("a recorded answer clears it", g.readAllInFlight(s), []);
  // No answer: it stays, with its key, for the next time a dialog opens.
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K2 }), "none", Date.now(), ADMIN_A);
  const outcome = g.readFamilyPaymentError({ status: null, message: "Failed to send a request to the Edge Function" });
  if (g.settlesInFlight(outcome)) g.forgetInFlight(s, K2);
  eq("no answer keeps it", g.readAllInFlight(s).map((x) => x.key), [K2]);
  const refused = g.readFamilyPaymentError({ status: 400, message: "Family not found" });
  if (g.settlesInFlight(refused)) g.forgetInFlight(s, K2);
  eq("a refusal that wrote nothing clears it", g.readAllInFlight(s), []);
}

console.log("\n13. Lookup, then Send again with the SAME key, when a dialog opens again");
{
  const keyed = (o) => ({ keyed: true, retryKey: K1, ...o });
  eq("recorded -> recorded (shown as recorded, nothing sent)", g.readPendingLookup(keyed({ recorded: true }), K1), "recorded");
  eq("not recorded -> not-recorded (Send again offered while young)", g.readPendingLookup(keyed({ recorded: false }), K1), "not-recorded");
  eq("recorded and deleted since -> deleted", g.readPendingLookup(keyed({ recorded: false, deleted: true }), K1), "deleted");
  eq("the function keys but could not say (503) -> unknown (Send again is still at most once for this payment)", g.readPendingLookup(keyed({ unknown: true, error: "x" }), K1), "unknown");
  eq("an older deploy's refusal -> not-confirmed (nothing sent, the hold stays)", g.readPendingLookup({ error: '[{"code":"invalid_type"}]' }, K1), "not-confirmed");
  eq("no answer -> not-confirmed", g.readPendingLookup(null, K1), "not-confirmed");
  eq("an answer for another key -> not-confirmed", g.readPendingLookup({ keyed: true, retryKey: K2, recorded: true }, K1), "not-confirmed");

  // The whole reopen: the entry is found, asked about, sent again as it was, with its own key.
  const s = fakeStorage();
  g.rememberInFlight(s, bodyOf({ leftoverHandling: "credit_next_bill" }), "typed", T0, ADMIN_A);
  const [found] = g.readInFlight(s, ADMIN_A, T0 + 5 * MIN);
  const lookupBody = g.retryKeyLookup(found.key);
  eq("the lookup carries the key and nothing of the payment", lookupBody, { lookup: true, idempotencyKey: K1 });
  const step = g.readPendingLookup(keyed({ recorded: false }), found.key);
  const again = g.resendBody(found, "");
  eq("Send again is the same payment with the same key (a typed memo is not kept: sent empty)",
    [step, again.idempotencyKey, again.familyId, again.amount, again.month, again.method, again.occurredAt, again.leftoverHandling, again.memo],
    ["not-recorded", K1, FAM_A, 1_000_000, "2026-11", "Bank Transfer", "2026-11-28T00:00:00.000Z", "credit_next_bill", ""]);
  ok("  the resend body carries no owner (the payload is the seven fields and the key)", !("userId" in again));
  const yes = { success: true, keyed: true, retryKey: K1, parentPaymentId: K1 };
  if (g.afterResend({ data: yes }, K1) === "recorded") g.forgetInFlight(s, K1);
  eq("its yes under that key clears it", g.readAllInFlight(s), []);
}

console.log("\n14. The dialogs and the shared panel do it in that order");
{
  const pend = read("src/components/admin/PendingFamilyPayments.tsx");
  const singleSubmit = single.slice(single.indexOf("const handleSubmit"), single.indexOf("const showRecorded"));
  ok("Record a family payment keeps the payment BEFORE it sends it",
    singleSubmit.indexOf("rememberInFlight(inFlightStorage(), payload") > 0
      && singleSubmit.indexOf("rememberInFlight(") < singleSubmit.indexOf("sendSmartFamilyPayment(payload)"));
  ok("  clears it after the yes, before anything else", /const data = await sendSmartFamilyPayment\(payload\);\s*\/\/[^\n]*\n\s*forgetInFlight\(inFlightStorage\(\), payload\.idempotencyKey\);\s*showRecorded\(data\);/.test(singleSubmit));
  ok("  clears it after a refusal or already recorded only", /if \(sent && settlesInFlight\(outcome\)\) forgetInFlight\(inFlightStorage\(\), sent\.idempotencyKey\);/.test(singleSubmit));
  const batchRun = batch.slice(batch.indexOf("const processAllPayments"), batch.indexOf("const retryUnclear"));
  ok("Batch Payment keeps each family's payment BEFORE it sends it",
    batchRun.indexOf("rememberInFlight(inFlightStorage(), body") > 0
      && batchRun.indexOf("rememberInFlight(") < batchRun.indexOf("sendSmartFamilyPayment(body)"));
  ok("  clears it after the yes", /sendSmartFamilyPayment\(body\), family\.familyName, \(\) => stop\.stopped, body\.idempotencyKey\);\s*\/\/[^\n]*\n\s*forgetInFlight\(inFlightStorage\(\), body\.idempotencyKey\);/.test(batchRun));
  ok("  clears it after a refusal or already recorded only", /if \(sent && settlesInFlight\(outcome\)\) forgetInFlight\(inFlightStorage\(\), sent\.idempotencyKey\);/.test(batchRun));
  ok("  waits on the payment service's 429 and sends the SAME body again (refused before anything is read)",
    /if \(e\?\.status !== 429 \|\| waits >= PAYMENT_MAX_WAITS\) throw e;/.test(batch) && /sendWithPace\(\(\) => sendSmartFamilyPayment\(body\)/.test(batchRun));
  for (const [name, src] of [["Record a family payment", single], ["Batch Payment", batch]]) {
    ok(`${name} asks about payments left in flight when it opens (the shared hook) and shows them`, /usePendingFamilyPayments\(\{\s*open,/.test(src) && /<PendingFamilyPaymentsPanel\s/.test(src));
    ok(`${name} asks before leaving while a payment is on its way`, /useLeaveGuard\(/.test(src));
    // C5 (changed on purpose, R8 Major 1): the Recorded link lifts this tab's holds only; it used to forget
    // every key of the month in every tab, one another tab was still sending included.
    ok(`${name}: the Recorded link forgets no payment in flight (an entry goes by its own key, or by "I have checked")`,
      !/forgetMonthInFlight|releaseMonthInFlight/.test(src));
    ok(`${name}: keeps each payment under the signed-in admin`, /const userId = user\?\.id \?\? null;/.test(src) && /rememberInFlight\(inFlightStorage\(\), [a-z]+, [^\n]*, Date\.now\(\), userId\)/.test(src));
    // C6 (changed on purpose, R9 Minor 4): every entry kept in this browser, another admin's included, and the kept runs.
    ok(`${name}: reads the store again just before sending (an entry another tab or admin kept since the dialog opened, a kept run)`,
      /familiesWithKeptPayments\(readShownInFlight\(inFlightStorage\(\), userId, Date\.now\(\)\)/.test(src)
        && /familiesHeldByRuns\(readBatchRuns\(inFlightStorage\(\), Date\.now\(\)\)/.test(src) && /pending\.reload\(\)/.test(src));
    ok(`${name}: Record stays off for a family and month with a payment in flight`, /pending\.pendingFor\(/.test(src));
  }
  const openEffect = pend.slice(pend.indexOf("// On open:"), pend.indexOf("const askAgain"));
  // C6 (changed on purpose): every entry kept in this browser (R9 Minor 4), read before the first paint (R9 Major 1).
  ok("the shared hook reads the payments kept in this browser when the dialog opens, before its first paint, and asks with each one's own key",
    /readShownInFlight\(inFlightStorage\(\), userId, at\)/.test(openEffect) && /retryKeyLookup\(entry\.key\)/.test(pend) && /\}, \[open, userId, ask, reloadTick\]\);/.test(pend)
      && /useLayoutEffect\(\(\) => \{\s*if \(!open\) return;/.test(openEffect));
  const sendAgain = pend.slice(pend.indexOf("const sendAgain = useCallback"), pend.indexOf("const pendingFor = useCallback"));
  ok("  Send again only after the lookup said not recorded or could not say",
    /if \(!item \|\| \(item\.state !== "not-recorded" && item\.state !== "unknown"\)\) return;/.test(sendAgain));
  ok("  Send again sends the entry as it was, with its OWN key (never a new one)",
    /send\(resendBody\(entry, memo\)/.test(sendAgain) && !/newRetryKey/.test(pend));
  // C7 (changed on purpose, R10 Minor 2): settle is told which answer it was, so a kept run hears "recorded".
  ok("  the entry and the hold go only after recorded or deleted",
    (sendAgain.match(/settle\(entry, "(recorded|deleted)"\);/g) || []).length === 2
      && /afterResend\(\{ data \}, entry\.key\) === "recorded"\) \{[\s\S]{0,120}settle\(entry, "recorded"\);/.test(sendAgain)
      && /afterResend\(\{ errorBody: e\?\.body \}, entry\.key\) === "deleted"\) \{[\s\S]{0,120}settle\(entry, "deleted"\);/.test(sendAgain));
  ok("  a 429 on a lookup or a Send again waits and asks again (never read as 'not confirmed')",
    /if \(e\?\.status !== 429 \|\| waits >= PENDING_MAX_WAITS \|\| token !== run\.current\) throw e;/.test(pend)
      && /paced\(\(\) => latest\.current\.send\(retryKeyLookup\(entry\.key\)\), entry\.key, token\)/.test(pend)
      && /paced\(\(\) => latest\.current\.send\(resendBody\(entry, memo\)/.test(pend));
  ok("  a second press on the same payment does nothing while one is on its way", /if \(busyKeys\.current\.has\(key\)\) return;/.test(sendAgain));
  ok("  Batch's default memo is made again only from a name that is known", /entry\.memo === "batch-default" && family \? batchDefaultMemo\(family\) : ""/.test(sendAgain));
  ok("Record a family payment drops the previous family's balances before reading the next", /const loadSiblingBalances = async \(\) => \{[\s\S]{0,400}setSiblings\(\[\]\);\s*setLoadingBalances\(true\);/.test(single));
  ok("Record a family payment cannot be closed while a Send again is on its way", /onClick=\{handleClose\} disabled=\{loading \|\| retrying \|\| pending\.sending\}/.test(single));
  ok("  a lookup settles only recorded and deleted", /const settled = \(s: ItemState\) => s === "recorded" \|\| s === "deleted";/.test(pend) && /if \(settled\(state\)\) settle\(entry, state\);/.test(pend));
  ok("  after a payment, the admin home's balances are read again", /"admin-balances-to-check"/.test(pend) && /invalidateAfterFamilyPayment\(queryClient\)/.test(single) && /invalidateAfterFamilyPayment\(queryClient\)/.test(batch));
}

// ---------------------------------------------------------------------------------------------
// C4 (R7-FINANCE Major 2): a balance read that failed is never a debt of 0.
console.log("\n15. Reading a child's balance (src/lib/familyBalanceRead.ts)");
{
  const brSrc = read("src/lib/familyBalanceRead.ts");
  ok("pure: imports nothing", !/^\s*import\s/m.test(brSrc));
  const tmp2 = resolve(tmpdir(), `familyBalanceRead.${process.pid}.mjs`);
  writeFileSync(tmp2, (await transform(brSrc, { loader: "ts", format: "esm" })).code);
  const b = await import(pathToFileURL(tmp2).href);
  const answer = (carry, extra = {}) => ({ data: { carry, baseAmount: 1_800_000, totalDiscount: 0, totalAmount: 1_800_000, discounts: [], ...extra }, error: null });
  eq("an answer with the figure is that figure", b.readBalanceAnswer(answer({ carryOutDebt: 500_000, carryOutCredit: 0 })).debt, 500_000);
  eq("a settled child (0 answered) is 0, read", [b.readBalanceAnswer(answer({ carryOutDebt: 0 })).ok, b.readBalanceAnswer(answer({ carryOutDebt: 0 })).debt], [true, 0]);
  eq("an { error } answer is a failed read, never 0", b.readBalanceAnswer({ data: null, error: { message: "Edge Function returned a non-2xx status code" } }), { ok: false, reason: "error", detail: "Edge Function returned a non-2xx status code" });
  eq("a 429 is 'limited'", b.readBalanceAnswer({ data: null, error: { message: "x" } }, 429).reason, "limited");
  eq("an answer without carry is 'missing', never 0", b.readBalanceAnswer({ data: { studentId: "s" }, error: null }).reason, "missing");
  eq("  a carry without carryOutDebt is 'missing'", b.readBalanceAnswer(answer({ carryOutCredit: 0 })).ok, false);
  eq("  a figure that is not a number is 'missing'", b.readBalanceAnswer(answer({ carryOutDebt: "500000" })).ok, false);
  eq("  a negative debt is 'missing'", b.readBalanceAnswer(answer({ carryOutDebt: -1 })).ok, false);
  eq("  no answer at all is 'missing'", b.readBalanceAnswer({ data: null, error: null }).ok, false);
  eq("a missing display figure is null, not 0", b.readBalanceAnswer({ data: { carry: { carryOutDebt: 1 } }, error: null }).baseAmount, null);
  eq("retryAfterSeconds: not a 429 -> null", b.retryAfterSeconds(500, { retryAfter: 5 }), null);
  eq("  the body's retryAfter", b.retryAfterSeconds(429, { retryAfter: 37 }), 37);
  eq("  the header when the body has none", b.retryAfterSeconds(429, null, "12"), 12);
  eq("  neither: 30 s", b.retryAfterSeconds(429, null, null), 30);
  eq("  held to 1-120 s", [b.retryAfterSeconds(429, { retryAfter: 0 }), b.retryAfterSeconds(429, { retryAfter: 999 })], [1, 120]);

  let running = 0, most = 0;
  const order = await b.mapBounded([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
    running++; most = Math.max(most, running);
    await new Promise((r) => setTimeout(r, 5 + (7 - n)));
    running--;
    if (n === 4) throw new Error("boom");
    return n * 10;
  }, (n) => -n);
  ok("mapBounded runs at most 3 at once", most <= 3 && most >= 2, String(most));
  eq("  keeps the order, and a throw is that item's own answer", order, [10, 20, 30, -4, 50, 60, 70]);
  eq("  nothing to do: nothing", await b.mapBounded([], 3, async () => 1, () => 0), []);
  eq("calculate-tuition's limit is respected: 3 at a time", b.BALANCE_READS_AT_ONCE, 3);

  // readWithPause with a clock that does not really wait.
  let now = 1_000_000;
  const clock = { now: () => now, sleep: async (ms) => { now += ms; } };
  const seen = [];
  const pause = b.newReadPause((u) => seen.push(u));
  const answers = [{ status: 429, retry: 40 }, { status: 200 }];
  let calls = 0;
  const r = await b.readWithPause(pause, async () => answers[calls++], async (a) => (a.status === 429 ? a.retry : null), clock);
  eq("a 429 waits as long as it asks, then tries again and keeps that answer", [calls, r.waited, r.answer.status, now], [2, 1, 200, 1_040_000]);
  eq("  the wait is shown (until), then cleared", seen, [1_040_000, 0]);
  calls = 0;
  const always = await b.readWithPause(b.newReadPause(), async () => { calls++; return { status: 429 }; }, async () => 1, clock, 2);
  eq("  every wait used: the last answer is returned (shown as could not be read), never dropped", [calls, always.waited, always.answer.status], [3, 2, 429]);
}

console.log("\n16. Both dialogs read balances through it: no failed read becomes 0");
for (const [name, src] of [["Record a family payment", single], ["Batch Payment", batch]]) {
  ok(`${name} no longer turns a missing figure into 0`, !/carryOutDebt \?\? 0/.test(src) && !/debt: 0 \}/.test(src));
  ok(`${name} reads each child through the shared reader`, /readChildBalances?\(/.test(src));
  ok(`${name} says a failed read in words`, /FAMILY_BALANCES\.notRead/.test(src));
  ok(`${name} says a failed family list in words, with Retry`, /FAMILY_BALANCES\.familiesFailedTitle/.test(src) && /onRetry=\{\(\) => void loadFamilies\(\)\}/.test(src));
}
ok("Record a family payment: no family total, Settle All, preview or Record while a balance is unread",
  /const totalFamilyDebt: number \| null = allRead \?/.test(single) && /disabled=\{totalFamilyDebt === null\}/.test(single)
    && /type="submit"\s+disabled=\{[^}]*!allRead[^}]*\}/.test(single));
ok("Batch Payment: a family is sent only when every child was read, and every one left out is listed with the reason",
  /const reason = f\.childrenFailed/.test(batch) && /else send\.push\(f\);/.test(batch) && /skippedList\(skipped,/.test(batch) && /skippedList\(skippedAtRun,/.test(batch));
ok("Batch Payment: the waiting is on screen while calculate-tuition asks to wait", /FAMILY_BALANCES\.waiting\(waitSeconds\)/.test(batch));
ok("readFamilyBalances: the one calculate-tuition read, a few at a time with the shared pause",
  /functions\.invoke\("calculate-tuition"/.test(read("src/components/admin/readFamilyBalances.ts")) && /BALANCE_READS_AT_ONCE/.test(read("src/components/admin/readFamilyBalances.ts")));

// ---------------------------------------------------------------------------------------------
// C5 (R8-FINANCE Major 1): a kept payment must never invite a second credit for the same money.
console.log("\n17. Owner: only the signed-in admin's payments in flight are read and shown");
{
  const s = fakeStorage();
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K1 }), "none", T0, ADMIN_A);
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K2 }), "none", T0, ADMIN_B);
  const at = T0 + 5 * MIN;
  eq("admin A reads A's payment only", g.readInFlight(s, ADMIN_A, at).map((x) => x.key), [K1]);
  eq("admin B reads B's payment only", g.readInFlight(s, ADMIN_B, at).map((x) => x.key), [K2]);
  eq("no one signed in (or signing in): none read", [g.readInFlight(s, null, at), g.readInFlight(s, "", at)], [[], []]);
  eq("both are still kept in the browser (B's write did not drop A's)", g.readAllInFlight(s).map((x) => x.key).sort(), [K1, K2]);
  // An entry written by the build before owners (04363938, no userId): shown, never young.
  const legacy = { key: K3, familyId: FAM_B, month: "2026-11", amount: 500_000, method: "Cash", occurredAt: "2026-11-28T00:00:00.000Z", memo: "none", sentAt: T0 };
  const s2 = fakeStorage({ [FLIGHT]: JSON.stringify([legacy]) });
  eq("an entry from before owners is read (aged form only) by whoever opens a dialog", [g.readInFlight(s2, ADMIN_A, at).map((x) => x.key), g.readInFlight(s2, ADMIN_B, at).map((x) => x.key)], [[K3], [K3]]);
  eq("  and is never young: no Send again, at any age", [g.isYoungInFlight(legacy, T0), g.isYoungInFlight(legacy, T0 + MIN)], [false, false]);
  eq("the families with kept payments for a month, for the pre-send check", g.familiesWithKeptPayments(g.readInFlight(s, ADMIN_A, at), [FAM_A, FAM_B], "2026-11"), [FAM_A]);
  eq("  another month: none", g.familiesWithKeptPayments(g.readInFlight(s, ADMIN_A, at), [FAM_A], "2026-10"), []);
}

console.log("\n18. The window: Send again only within 30 minutes of the send");
{
  const e = g.inFlightEntry(bodyOf(), "none", T0, ADMIN_A);
  eq("the window is 30 minutes", g.IN_FLIGHT_SEND_AGAIN_MS, 30 * MIN);
  eq("young at the send, at 10 minutes and at exactly 30", [g.isYoungInFlight(e, T0), g.isYoungInFlight(e, T0 + 10 * MIN), g.isYoungInFlight(e, T0 + 30 * MIN)], [true, true, true]);
  eq("aged one second after 30 minutes, and later", [g.isYoungInFlight(e, T0 + 30 * MIN + 1000), g.isYoungInFlight(e, T0 + 2 * DAY)], [false, false]);
  eq("a clock up to a minute behind the sender still reads it young; more is not trusted",
    [g.isYoungInFlight(e, T0 - 30_000), g.isYoungInFlight(e, T0 - 2 * MIN)], [true, false]);
  const pend = read("src/components/admin/PendingFamilyPayments.tsx");
  const sendAgain = pend.slice(pend.indexOf("const sendAgain = useCallback"), pend.indexOf("const pendingFor = useCallback"));
  ok("Send again checks the window at the press, before anything is sent",
    /if \(!isYoungInFlight\(item\.entry, Date\.now\(\)\)\) \{[\s\S]{0,160}return;\s*\}/.test(sendAgain)
      && sendAgain.indexOf("isYoungInFlight(") < sendAgain.indexOf("latest.current.send("));
  ok("the panel offers Send again only for a young entry", /const canSendAgain = young && \(it\.state === "not-recorded" \|\| it\.state === "unknown" \|\| it\.state === "sending"\);/.test(pend)
    && /\{canSendAgain && \(/.test(pend));
  // C6 (changed on purpose, R9 Minor 2): the server's own line first, then when it was sent, then what to do.
  ok("an aged entry says the server's answer first, then when it was sent (time and date), and points to Recorded for that family and month",
    /\? \[answer, FAMILY_PAYMENT_PENDING\.aged\(sentTimeAndDate\(entry\.sentAt\)\), FAMILY_PAYMENT_PENDING\.agedHow\(family, month\)\]/.test(pend));
  eq("  the words", [g.FAMILY_PAYMENT_PENDING.aged("16:42, 30 Nov 2026"), g.FAMILY_PAYMENT_PENDING.agedHow("Nguyễn family", "November 2026")],
    ["Sent at 16:42, 30 Nov 2026.", "It is too long ago to send again from here: the money may have been entered another way since. Check Recorded payments for Nguyễn family, November 2026. If it is there, or you have entered it, forget this one."]);
  ok("the clock moves on while an entry under 30 minutes is listed, so it turns aged (and forgettable at 10) without a reopen", /setInterval\(\(\) => setNow\(Date\.now\(\)\), 15_000\)/.test(pend));
}

console.log("\n19. Entries older than 3 days are dropped on read (and on the next write)");
{
  eq("the life is 3 days", g.IN_FLIGHT_MAX_AGE_MS, 3 * DAY);
  const s = fakeStorage();
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K1 }), "none", T0, ADMIN_A);
  eq("read at 3 days: still there (aged)", g.readInFlight(s, ADMIN_A, T0 + 3 * DAY).map((x) => x.key), [K1]);
  eq("read at 3 days and a second: dropped", g.readInFlight(s, ADMIN_A, T0 + 3 * DAY + 1000), []);
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K2, familyId: FAM_B }), "none", T0 + 3 * DAY + 1000, ADMIN_B);
  eq("the next write (by anyone) removes it from storage, and keeps the live one", g.readAllInFlight(s).map((x) => x.key), [K2]);
  g.forgetInFlight(s, "dddddddd-dddd-4ddd-8ddd-dddddddddddd", T0 + 10 * DAY);
  eq("a forget of another key also tidies what is past its life", g.readAllInFlight(s), []);
  ok("the hook reads with the clock (no entry past its life reaches the panel)", /readShownInFlight\(inFlightStorage\(\), userId, at\)/.test(read("src/components/admin/PendingFamilyPayments.tsx")));
  eq("  readShownInFlight drops what is past its life too", (() => {
    const s2 = fakeStorage();
    g.rememberInFlight(s2, bodyOf({ idempotencyKey: K1 }), "none", T0, ADMIN_B);
    return [g.readShownInFlight(s2, ADMIN_A, T0 + 3 * DAY).length, g.readShownInFlight(s2, ADMIN_A, T0 + 3 * DAY + 1000).length];
  })(), [1, 0]);
}

// C6 (R9-FINANCE Minor 4): the title said the opposite of what it asserted since the lead's f4bad720.
console.log("\n20. Sign-out keeps payments in flight (f4bad720): no forget on sign-out, and its two functions are gone");
{
  const s = fakeStorage();
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K1 }), "none", T0, ADMIN_A);
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K2, familyId: FAM_B }), "none", T0, ADMIN_B);
  eq("both admins' entries stay in the browser whoever signs in or out", g.readAllInFlight(s).map((x) => x.key), [K1, K2]);
  ok("the sign-out forget functions are removed (no caller since f4bad720)", g.forgetInFlightOf === undefined && g.forgetSignedOutPayments === undefined
    && !/forgetSignedOutPayments|forgetInFlightOf/.test(guardSrc));
  ok("  and no comment in the guard still says sign-out forgets entries", !/signing out forgets them|signOut -> forgetSignedOutPayments|signs? out[^.\n]*forget(s|ten) (them|its|the)/i.test(guardSrc));
  const auth = read("src/hooks/useAuth.tsx");
  ok("useAuth's signOut does NOT forget payments in flight (C5 lead review: forgetting lets the same admin credit twice)",
    !/forgetSignedOutPayments|forgetInFlightOf/.test(auth));
  ok("C5-FIN.md no longer tells the money gate that sign-out clears entries without the correction",
    /reversed by the lead in f4bad720/.test(read("docs/project-aurelia/status/C5-FIN.md")));
}

console.log("\n21. An entry is forgotten only by its own key, or by the person saying 'I have checked'");
{
  const s = fakeStorage();
  // Two payments for the same family and month (another tab), and one for another month.
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K1 }), "none", T0, ADMIN_A);
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K2 }), "none", T0, ADMIN_A);
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K3, month: "2026-10" }), "none", T0, ADMIN_A);
  g.forgetInFlight(s, K1, T0 + MIN);
  eq("K1 answered: only K1 goes; the other payment of the same family and month stays", g.readAllInFlight(s).map((x) => x.key).sort(), [K2, K3]);
  const pend = read("src/components/admin/PendingFamilyPayments.tsx");
  const forget = pend.slice(pend.indexOf("const forget = useCallback"), pend.indexOf("const sendAgain = useCallback"));
  // C6 (changed on purpose, code review): the sender's young entry is asked about again first (a lookup writes nothing).
  // C7 (changed on purpose, R10 Minor 2): between the two, a kept run's family sent with the same key hears a fresh "not recorded".
  ok("'I have checked: forget this' forgets that entry by its own key and lifts its family's hold, sending no payment",
    /forgetInFlight\(inFlightStorage\(\), item\.entry\.key\);\s*(?:\/\/[^\n]*\n\s*)*if \(fresh === "not-recorded"\) answerRunFamilyByKey\(inFlightStorage\(\), item\.entry\.key, "refused", Date\.now\(\)\);\s*latest\.current\.onSettled\(item\.entry\);/.test(forget)
      && !/resendBody|sendSmartFamilyPayment/.test(forget) && (forget.match(/send\(/g) || []).length === 1 && /send\(retryKeyLookup\(item\.entry\.key\)\)/.test(forget));
  // C8 (changed on purpose, R11-FINANCE Major 2): nor for one already forgotten in another tab ("gone").
  ok("  not while it is being asked about or sent", /if \(!item \|\| item\.state === "asking" \|\| item\.state === "sending" \|\| item\.state === "gone" \|\| busyKeys\.current\.has\(key\)\) return;/.test(forget));
  // C5 review: a young entry may still be on its way in another tab; forgetting it would let a second payment through.
  // C6 (changed on purpose, R9 Minor 1): one rule, mayForgetInFlight, for the button and the hook (section 29).
  ok("  offered only where mayForgetInFlight allows, and the hook refuses it otherwise, before anything is forgotten",
    /\{!busy && canForget && \(\s*<Button[\s\S]{0,200}onClick=\{\(\) => void pending\.forget\(entry\.key\)\}/.test(pend)
      // C8 (changed on purpose): never for a payment forgotten in another tab ("gone").
      && /const canForget = !busy && !done && !gone && pending\.mayForget\(it\);/.test(pend)
      && /if \(!mayForgetInFlight\(stored\(\), item\.state, userId, Date\.now\(\)\)\) \{/.test(forget)
      && /const stored = \(\) => readAllInFlight\(inFlightStorage\(\)\)\.find\(\(e\) => e\.key === item\.entry\.key\) \?\? item\.entry;/.test(forget)
      && forget.indexOf("mayForgetInFlight(") < forget.indexOf("forgetInFlight("));
  eq("  its words", g.FAMILY_PAYMENT_PENDING.forget, "I have checked: forget this");
  ok("the guard has no month-wide forget", !/export function (forgetMonthInFlight|releaseMonthInFlight)/.test(guardSrc));
  for (const [name, src] of [["Record a family payment", single], ["Batch Payment", batch]]) {
    const check = src.slice(src.indexOf(name === "Batch Payment" ? "const lookedAt = " : "const checkRecorded = "), src.indexOf(name === "Batch Payment" ? "const holdNow = " : "// Leaving the page"));
    ok(`${name}: the Recorded link lifts this tab's holds for the month and touches no payment in flight`,
      /releaseMonth\(prev, month\)/.test(check) && !/InFlight/.test(check));
  }
}

console.log("\n22. Words: no promise about the money the key cannot keep; Recorded comes first");
{
  const P = g.FAMILY_PAYMENT_PENDING;
  const all = Object.values(P).map((v) => (typeof v === "function" ? v("X", "Y", "Z", "W") : v)).join(" ");
  ok("no 'cannot be recorded twice' and no 'still safe' anywhere in the panel's words", !/cannot be recorded twice|still safe/i.test(all));
  ok("what Send again does is said truly: this exact payment at most once; one entered separately would not be detected",
    /this exact payment, which the server records at most once/.test(P.sendAgainTruth("November 2026")) && /would not be detected/.test(P.sendAgainTruth("November 2026"))
      && /check Recorded payments for November 2026 first/.test(P.sendAgainTruth("November 2026")));
  ok("no 'sent before this page was left' for a payment that may still be on its way in another tab", !/before this page was left/.test(all));
  const vi = Object.keys(g.FAMILY_PAYMENT_PENDING_VI).sort().join(",");
  eq("every sentence has its Vietnamese draft", vi, Object.keys(P).sort().join(","));
  const pend = read("src/components/admin/PendingFamilyPayments.tsx");
  ok("the Recorded link is the filled button, drawn first", /\{it\.state !== "sending" && \(\s*<Button asChild[^>]*>\s*<Link to=\{recordedHref\(entry\.month\)\}/.test(pend)
    && pend.indexOf("<Button asChild") < pend.indexOf("{canSendAgain && ("));
  ok("Send again is never the primary: an outline button", /\{canSendAgain && \(\s*<Button\s+type="button"\s+variant="outline"/.test(pend));
  ok("each item's state line is its own live region; the section around the buttons is not one (R8 Minor 7)",
    /<div id=\{pendingItemId\(entry\.key\)\} role="status"/.test(pend) && !/<section\s+role="status"/.test(pend));
  ok("the waits are announced at their start and end, not each second (both dialogs)",
    /useWaitAnnouncement\(waitSeconds > 0, FAMILY_BALANCES\.waitStarted, FAMILY_BALANCES\.waitEnded\)/.test(single) && /<p role="status" className="sr-only">\{waitSaid\}<\/p>/.test(single)
      && /<p aria-hidden="true"[^>]*>\{FAMILY_BALANCES\.waiting\(waitSeconds\)\}<\/p>/.test(single)
      && /useWaitAnnouncement\(waitSeconds > 0/.test(batch) && /payWaitSaid/.test(batch) && !/role="status"[^>]*>\{FAMILY_BALANCES\.(waiting|paymentWaiting)\(/.test(batch));
}

// ---------------------------------------------------------------------------------------------
// C5 (R8-FINANCE Major 2): an interrupted Batch must not record families twice.
console.log("\n23. Batch Payment: the run stops when its dialog goes, and one run at a time per tab");
{
  // runInOrder: stop asked after the second family -> the third is never started; the second finishes.
  const started = [], finished = [];
  let stop = false;
  const out = await g.runInOrder(["F1", "F2", "F3"], async (f) => {
    started.push(f);
    if (f === "F2") stop = true; // the dialog closes while F2 is on its way
    await new Promise((r) => setTimeout(r, 5));
    finished.push(f);
  }, () => stop);
  eq("closed while family 2 was on its way: family 2 finishes (its answer is its own), family 3 is never sent",
    [started, finished, out], [["F1", "F2"], ["F1", "F2"], { done: 2, stopped: true }]);
  eq("not stopped: every family, in order", await g.runInOrder([1, 2, 3], async () => {}, () => false), { done: 3, stopped: false });
  eq("stopped before the first: nothing sent", await g.runInOrder([1], async () => { throw new Error("sent"); }, () => true), { done: 0, stopped: true });

  // The run registry: one run per tab.
  const seen = [];
  const off = g.subscribeBatchRun(() => seen.push(g.currentBatchRun()?.done ?? null));
  ok("a run starts when none is going", g.startBatchRun("2026-11", [FAM_A, FAM_B]) === true && g.currentBatchRun()?.familyIds.length === 2);
  ok("  a second run does not start while it goes", g.startBatchRun("2026-11", [FAM_A]) === false && g.currentBatchRun()?.familyIds.length === 2);
  g.updateBatchRun({ done: 1 });
  g.updateBatchRun({ stopping: true });
  ok("  its progress and its stop are told to whoever listens (a dialog opened again)", g.currentBatchRun()?.done === 1 && g.currentBatchRun()?.stopping === true && seen.includes(1));
  g.endBatchRun();
  ok("  once ended, a new run may start", g.currentBatchRun() === null && g.startBatchRun("2026-12", [FAM_A]) === true);
  g.endBatchRun();
  off();

  // A 429 wait stops early when the dialog goes (nothing is sent by waiting).
  let calls = 0;
  const t0 = Date.now();
  const stoppedEarly = await g.waitUnlessStopped(10_000, () => ++calls > 2, 5);
  ok("a wait stops early once told to (a 10 s wait ended in well under a second)", stoppedEarly === true && Date.now() - t0 < 1000, String(Date.now() - t0));
  eq("  a wait that runs out says it was not stopped", await g.waitUnlessStopped(10, () => false, 5), false);

  // The dialog's wiring. C9 (changed on purpose, R12-FINANCE Minor 1): the run is runPayments, which Record
  // (processAllPayments) and "Send the waiting payments again" (sendWaitingAgain) both start.
  const run = batch.slice(batch.indexOf("const processAllPayments"), batch.indexOf("const retryUnclear"));
  // C6 (changed on purpose): every entry kept in this browser (another admin's too) and the kept runs hold a family.
  // C8 (changed on purpose, R11 Major 1): at the time of the press, so a run still going holds the families it has not reached.
  // C9 (changed on purpose, R12-FINANCE Minor 1): sent again from Results, this tab's holds are read at the press too.
  ok("the dialog reads the store again before a run and starts none while a family in it has a kept payment or a kept run sent it",
    /const kept = \[\.\.\.new Set\(\[\s*\.\.\.familiesWithKeptPayments\(readShownInFlight\(inFlightStorage\(\), userId, Date\.now\(\)\), ids, runMonth\),\s*\.\.\.familiesHeldByRuns\(readBatchRuns\(inFlightStorage\(\), Date\.now\(\)\), ids, runMonth, Date\.now\(\)\),\s*(?:\/\/[^\n]*\n\s*)*\.\.\.\(again \? ids\.filter\(\(id\) => isHeld\(readGuard\(sessionGuardStorage\(\)\), id, runMonth\)\) : \[\]\),\s*\]\)\];\s*if \(kept\.length > 0\) \{[\s\S]{0,500}return;\s*\}/.test(run)
      && run.indexOf("familiesWithKeptPayments(") < run.indexOf("sendSmartFamilyPayment(body)"));
  ok("  starts none while another run of this tab is going", /if \(!startBatchRun\(runMonth, ids, runId\)\) \{[\s\S]{0,120}return;\s*\}/.test(run)
    && run.indexOf("startBatchRun(") < run.indexOf("setProcessing(true)"));
  // C8 (changed on purpose, R11 Major 1): and whether its own page was paused past the point other tabs stop counting it as live.
  // C9 (changed on purpose, R12-FINANCE Minor 6): and whether its own record was cleared in another tab meanwhile.
  ok("  sends through runInOrder, asking the run's own stop flag before each family", /await runInOrder\(toProcess, async \(p\) => \{/.test(run) && /\}, \(\) => stop\.stopped \|\| runLapsed\(\) \|\| cleared\);/.test(run));
  // C6 (changed on purpose): the kept record of a run whose results are shown here goes first, in the same finally.
  // C8 (changed on purpose, R11 Major 1): a run stopped because its page was paused keeps its record too.
  // C9 (changed on purpose, R12-FINANCE Minor 6): a run whose record was cleared forgets nothing (there is nothing to forget).
  ok("  ends the run whatever happens (finally)",
    /\} finally \{\s*(?:\/\/[^\n]*\n\s*)*window\.clearInterval\(heartbeat\);\s*if \(ranToEnd && !stop\.stopped && !lapsed && !cleared\) forgetBatchRun\(runStore, runId, Date\.now\(\), true\);\s*else endKeptBatchRun\(runStore, runId, Date\.now\(\)\);\s*endBatchRun\(\);/.test(run));
  // C9 (changed on purpose): a run that stopped while a family's balance was read again (halted) stopped early too.
  ok("  a family not reached is listed as not sent, with the reason", /stoppedEarly = run\.stopped \|\| halted;\s*if \(stoppedEarly\) \{[\s\S]{0,1400}FAMILY_BATCH_RUN\.notReached/.test(run));
  ok("closing the dialog or unmounting it (Back, a route change) stops the run before the next family",
    /useEffect\(\(\) => \{\s*if \(!open\) stopOwnRun\(\);\s*\}, \[open\]\);/.test(batch) && /useEffect\(\(\) => \(\) => stopOwnRun\(\), \[\]\);/.test(batch)
      && /runStop\.current\.stopped = true;/.test(batch));
  ok("  one stop flag per run: opening the dialog again never un-stops a run told to stop", /const stop = \{ stopped: false \};\s*runStop\.current = stop;/.test(run) && !/runStop\.current\.stopped = false/.test(batch));
  ok("  a 429 wait stops too, and the 429 is that family's answer (nothing recorded)",
    /const stopped = await waitUnlessStopped\(seconds \* 1000, shouldStop\);\s*setPayWait\(null\);\s*if \(stopped\) throw e;/.test(batch));
  ok("a run still finishing in this tab is shown on the first steps and keeps Record off",
    /useSyncExternalStore\(subscribeBatchRun, currentBatchRun, currentBatchRun\)/.test(batch) && /const earlierRunGoing = !!tabRun && !processing;/.test(batch)
      && /FAMILY_BATCH_RUN\.earlierBody\(tabRun\.done, tabRun\.familyIds\.length, tabRun\.stopping\)/.test(batch));
  ok("families held or with a kept payment are listed by why: the row's link, or the panel at the top (R8 Minor 5)",
    /FAMILY_BATCH_RUN\.recordOffHeld\(heldNames, heldList\.length, monthLabel\)/.test(batch) && /FAMILY_BATCH_RUN\.recordOffPending\(pendingNames, pendingList\.length, monthLabel\)/.test(batch));
  ok("  singular and plural from the count, never from ' and ' in a name (C5 review)",
    !/names\.includes\(" and "\)/.test(read("src/lib/copy/finance.ts")));
  ok("a run stopped early shows no Seal (it is global, and families were left unsent; C5 review)",
    // C8 (changed on purpose, R11 Major 1): nor when a family was left out mid-run because something held it.
    // C9 (changed on purpose, R12-FINANCE Minor 1): judged on every line Results show, a run sent again from them included.
    /if \(!stoppedEarly && allLeftOut\.length === 0 && allResults\.length > 0 && allResults\.every\(r => r\.success\)\) showSeal\("Recorded"\);/.test(batch));
}

console.log("\n24. Batch's totals and footer: money never cut, no figure before the read");
{
  const results = batch.slice(batch.indexOf("{/* STEP 4: RESULTS */}"), batch.indexOf("{noAnswerCount > 0 && ("));
  ok("'Recorded in all' is on its own full-width row, the figure through Money (nowrap, never cut)",
    /<Money amount=\{totalProcessed\} className="text-hec-h3 font-semibold text-hec-ink" \/>/.test(results) && /justify-between[^"]*" data-batch-total/.test(results)
      && !/formatVND\(totalProcessed\)/.test(batch));
  // C9 (changed on purpose, R12-FINANCE Minor 1): a fourth, amber tile for the payments the server asked to wait for, only
  // when there is one (then two by two on a phone); the red "Not recorded" counts refusals only.
  // C10 (changed on purpose, R13-FINANCE Minor 2): a fifth tile for the families the run left out, only when there is one;
  // the wait tile carries its clock; the columns follow the count (3, 2 x 2 / 4, 2 / 5).
  ok("  the three counts are three tiles; a 0 is drawn in ink", /grid gap-2 sm:gap-3 \$\{tileCols\}/.test(results) && /tile\.count > 0 \? tile\.tone : "text-hec-ink"/.test(results)
    && /const tileCols = tileCount === 3 \? "grid-cols-3" : tileCount === 4 \? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-5";/.test(batch)
    && /\.\.\.\(waitCount > 0 \? \[\{ label: FAMILY_BATCH_RUN\.waitingTile, count: waitCount, tone: "text-hec-warn", icon: Clock \}\] : \[\]\)/.test(results)
    && /const refusedCount = results\.filter\(r => r\.outcome === "refused" && !r\.wait\)\.length;/.test(batch));
  const footer = batch.slice(batch.indexOf('{step === "configure" && (\n            <>'), batch.lastIndexOf('{step === "results" && ('));
  ok("the footer says Record with no figure while balances are read", /\{loadingDebts \? \(\s*FAMILY_BATCH_RUN\.recordReading/.test(footer));
  ok("  then how many families, how much and how many are left out", /FAMILY_BATCH_RUN\.recordFamilies\(toSend\.length\)\}\{" · "\}<Money amount=\{grandTotalPayment\} \/>/.test(footer) && /FAMILY_BATCH_RUN\.notSent\(skipped\.length\)/.test(footer));
  const sel = batch.slice(batch.indexOf("{/* Shared settings */}"), batch.indexOf("{/* STEP 2: CONFIGURE AMOUNTS */}"));
  ok("the month comes first and its confirmation directly under it, as in Record a family payment (R8 Minor 6)",
    sel.indexOf('id="batch-family-month"') > 0 && sel.indexOf('id="batch-family-month"') < sel.indexOf("{tuitionMonth.field}")
      && single.indexOf('id="smart-family-month"') < single.indexOf("{tuitionMonth.field}"));
  ok("Record a family payment's skeleton draws two rows (every family listed has two or more children)", /\{\[1, 2\]\.map\(\(i\) => \(/.test(single));
}

console.log("\n25. The server's refusal for a balance it could not read (R8 Minor 8) is a known refusal");
{
  const sentence = "The balance of 1 of the family's 2 children for 2026-11 could not be read. Nothing was recorded.";
  eq("read as refused (nothing was written), not as 'may have been recorded'", g.readFamilyPaymentError({ status: 400, message: sentence }), "refused");
  ok("  so it does not hold the family", !g.holdsAfter(g.readFamilyPaymentError({ status: 400, message: sentence })));
}

console.log("\n26. The preview seeds the store the dialogs read (R8 Major 3: C4 wrote sessionStorage, the code read localStorage)");
{
  const fixture = read("preview/visual-ux/screens/c4fin.ts");
  const seed = fixture.slice(fixture.indexOf("const store = "), fixture.indexOf("// A Batch Payment run from an earlier opening"));
  ok("the seed goes through inFlightStorage(), the hook's own store", /const store = typeof window === "undefined" \? null : inFlightStorage\(\);/.test(seed) && /writeInFlight\(store, \[entry\]\)/.test(seed));
  ok("  never through sessionStorage", !/sessionStorage/.test(seed));
  ok("  owned by the preview's admin (the hook reads only the signed-in admin's)", /userId: pendingMode === "other" \? "user-preview-other-admin" : ME\.userId/.test(seed));
  // C6 (changed on purpose): &ago=<minutes> sets any age (section 34).
  // C7 (changed on purpose, R10 Minor 6): the default is 5 minutes, the young case (under 10: no forget yet).
  // C8 (changed on purpose, R11 Minor 8): with a kept run (started 20 minutes ago) it defaults to 19 minutes ago.
  ok("  inside the window (5 minutes ago), except &pending=aged (3 hours), unless &ago says otherwise",
    /const minutesAgo = Number\.isFinite\(ago\) && ago >= 0 && ago <= 3 \* 24 \* 60 \? ago : pendingMode === "aged" \? 3 \* 60 : withRun \? 19 : 5;/.test(seed)
      && /const ago = agoParam \? Number\(agoParam\) : Number\.NaN;/.test(seed));
  ok("  and the store is emptied without &pending (unless &keep=1), so one capture does not leak into the next",
    /else if \(param\("keep"\) !== "1"\) \{[\s\S]{0,200}removeItem\(FAMILY_PAYMENT_IN_FLIGHT_STORE\)/.test(seed));
}

console.log("\n27. Every single-payment path reads the admin home's balances again (C5, R8-ADMIN H7)");
{
  const refresh = read("src/lib/paymentRefresh.ts");
  ok("one helper, the two keys", /export const ADMIN_HOME_PAYMENT_KEYS = \["admin-balances-to-check", "finance-overview"\] as const;/.test(refresh)
    && /for \(const key of ADMIN_HOME_PAYMENT_KEYS\) void queryClient\.invalidateQueries\(\{ queryKey: \[key\] \}\);/.test(refresh));
  for (const [file, calls] of [
    ["src/components/admin/RecordedPaymentManager.tsx", 2],   // edit and reverse
    ["src/components/admin/RecordPaymentDialog.tsx", 2],      // recorded, and an answer that may have recorded
    ["src/components/admin/QuickPayPanel.tsx", 1],
    ["src/components/admin/BatchPaymentDialog.tsx", 1],
    ["src/components/admin/FamilyPaymentModal.tsx", 1],
  ]) {
    const src = read(file);
    ok(`${file.split("/").pop()} calls it after the payment (${calls})`,
      (src.match(/invalidateAdminHomeAfterPayment\(queryClient\);/g) || []).length === calls && /from "@\/lib\/paymentRefresh"/.test(src));
  }
  ok("the family dialogs' own refresh still covers both keys", /"finance-overview", "admin-balances-to-check"/.test(read("src/components/admin/PendingFamilyPayments.tsx")));
}

// ---------------------------------------------------------------------------------------------
// C6 (R9-FINANCE): the safety panel seen and true.
const pendSrc = read("src/components/admin/PendingFamilyPayments.tsx");

console.log("\n28. Another admin's kept payment is shown and holds Record, never with Send again (R9 Minor 4)");
{
  const s = fakeStorage();
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K1 }), "none", T0, ADMIN_A);
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K2, familyId: FAM_B }), "none", T0, ADMIN_B);
  const at = T0 + 5 * MIN;
  eq("admin B is SHOWN A's payment as well as their own", g.readShownInFlight(s, ADMIN_B, at).map((x) => x.key).sort(), [K1, K2]);
  eq("  no one signed in: none", [g.readShownInFlight(s, null, at), g.readShownInFlight(s, "", at)], [[], []]);
  eq("  readInFlight (the sender's own) is unchanged: B reads B's only", g.readInFlight(s, ADMIN_B, at).map((x) => x.key), [K2]);
  const [a] = g.readAllInFlight(s);
  eq("whose: mine / other / ownerless", [g.whoseInFlight(a, ADMIN_A), g.whoseInFlight(a, ADMIN_B), g.whoseInFlight({ ...a, userId: undefined }, ADMIN_B), g.whoseInFlight(a, null)],
    ["mine", "other", "ownerless", "other"]);
  eq("A's payment holds Record for B at the pre-send check (same family and month)",
    g.familiesWithKeptPayments(g.readShownInFlight(s, ADMIN_B, at), [FAM_A], "2026-11"), [FAM_A]);
  ok("the hook reads every shown entry and offers Send again only to the sender",
    /const young = useCallback\(\(entry: InFlightPayment\) => whoseInFlight\(entry, userId\) === "mine" && isYoungInFlight\(entry, now\)/.test(pendSrc)
      && /if \(whoseInFlight\(item\.entry, userId\) !== "mine"\) return;/.test(pendSrc.slice(pendSrc.indexOf("const sendAgain = useCallback"), pendSrc.indexOf("const pendingFor = useCallback"))));
  ok("  another admin's entry says so, with the time only (no name is kept), and what to do",
    /aged && whose === "other"\s*\? \[answer, FAMILY_PAYMENT_PENDING\.sentByOther\(/.test(pendSrc)
      && g.FAMILY_PAYMENT_PENDING.sentByOther("14:52") === "Sent by another admin at 14:52."
      && /another admin sent a payment for it at 14:52/.test(g.FAMILY_PAYMENT_PENDING.holdsRecordOther("Nguyễn family", "November 2026", "14:52")));
  ok("  the hold sentence near Record says who sent it (holdOf -> pendingHoldSentence) in both dialogs",
    /pendingHoldSentence\(pendingHold, selectedFamilyName, formMonthLabel\)/.test(single) && /pendingHoldSentence\(hold, family\.familyName, monthLabel\)/.test(batch)
      && /case "sent-by-other": return FAMILY_PAYMENT_PENDING\.holdsRecordOther\(/.test(pendSrc));
}

console.log("\n29. A 'not recorded' need not hold Record for 30 minutes: forget once no send can be on its way (R9 Minor 1)");
{
  const e = g.inFlightEntry(bodyOf(), "none", T0, ADMIN_A);
  const other = { ...e, userId: ADMIN_B };
  const ownerless = { ...e, userId: undefined };
  eq("no send lives past 10 minutes", g.IN_FLIGHT_SETTLED_MS, 10 * MIN);
  const may = (entry, state, who, at) => g.mayForgetInFlight(entry, state, who, at);
  eq("the sender's young entry, 'not recorded': not at 9 minutes, yes at 10 (a corrected amount can then be recorded)",
    [may(e, "not-recorded", ADMIN_A, T0 + 9 * MIN), may(e, "not-recorded", ADMIN_A, T0 + 10 * MIN)], [false, true]);
  eq("  'could not say' or 'not confirmed' while young: no (Send again settles it, or wait until aged)",
    [may(e, "unknown", ADMIN_A, T0 + 20 * MIN), may(e, "not-confirmed", ADMIN_A, T0 + 20 * MIN)], [false, false]);
  eq("  aged (past 30 minutes): yes, whatever the lookup said", [may(e, "unknown", ADMIN_A, T0 + 31 * MIN), may(e, "not-confirmed", ADMIN_A, T0 + 31 * MIN)], [true, true]);
  eq("  never while being asked about or sent, never once settled",
    ["asking", "sending", "recorded", "deleted"].map((st) => may(e, st, ADMIN_A, T0 + 2 * DAY)), [false, false, false, false]);
  eq("another admin's entry and an ownerless one: from 10 minutes, not before",
    [may(other, "unknown", ADMIN_A, T0 + 9 * MIN), may(other, "unknown", ADMIN_A, T0 + 10 * MIN), may(ownerless, "not-confirmed", ADMIN_A, T0 + 9 * MIN), may(ownerless, "not-confirmed", ADMIN_A, T0 + 10 * MIN)],
    [false, true, false, true]);
  // C6 code review: a Send again or Retry in any tab restarts the 10 minutes.
  const resent = { ...e, lastSentAt: T0 + 25 * MIN };
  eq("a Send again at 25 minutes: no forget at 26 (it may be on its way), yes at 35", [may(resent, "not-recorded", ADMIN_A, T0 + 26 * MIN), may({ ...resent, userId: ADMIN_B }, "unknown", ADMIN_A, T0 + 26 * MIN), may({ ...resent, userId: ADMIN_B }, "unknown", ADMIN_A, T0 + 35 * MIN)], [false, false, true]);
  {
    const s = fakeStorage();
    g.rememberInFlight(s, bodyOf(), "none", T0, ADMIN_A);
    g.touchInFlight(s, K1.toUpperCase(), T0 + 25 * MIN);
    eq("touchInFlight records the resend on the stored entry (any case), and only there", [g.readAllInFlight(s)[0].lastSentAt, g.lastSendOf(g.readAllInFlight(s)[0])], [T0 + 25 * MIN, T0 + 25 * MIN]);
    g.touchInFlight(s, K2, T0 + 26 * MIN);
    eq("  another key: nothing written", g.readAllInFlight(s).map((x) => x.key), [K1]);
  }
  ok("every resend records itself first: Send again, Record a family payment's Retry, Batch's Retry",
    // C8 (changed on purpose, R11 Major 2): between the touch and the send, the store is read again (forgottenSinceSent).
    /touchInFlight\(inFlightStorage\(\), entry\.key, resentAt\);\s*(?:\/\/[^\n]*\n\s*)*if \(forgottenSinceSent\(inFlightStorage\(\), entry\.key, true\)\) \{[\s\S]{0,300}?return;\s*\}\s*patch\(key, \{ state: "sending", note: null, entry: \{ \.\.\.entry, lastSentAt: resentAt \} \}\);\s*try \{\s*(?:\/\/[^\n]*\n\s*)*const data = await paced\(\(\) => latest\.current\.send\(resendBody/.test(pendSrc)
      && /touchInFlight\(inFlightStorage\(\), key, Date\.now\(\)\);\s*(?:\/\/[^\n]*\n\s*)*if \(forgottenSinceSent\(inFlightStorage\(\), key, attempt\.kept\)\) \{ refuseForgotten\(\); return; \}\s*try \{\s*const data = await sendSmartFamilyPayment\(attempt\.body\);/.test(single)
      && /touchInFlight\(inFlightStorage\(\), sent\.idempotencyKey, Date\.now\(\)\);/.test(batch));
  // C7 (changed on purpose): one fresh lookup at the press, for the sender's young entry and for one a kept run awaits (R10 Minor 2).
  ok("the sender's young 'not recorded' is asked about again before it is forgotten (a stale answer is never enough)",
    /const ownYoung = whoseInFlight\(item\.entry, userId\) === "mine" && isYoungInFlight\(item\.entry, Date\.now\(\)\);[\s\S]{0,1600}send\(retryKeyLookup\(item\.entry\.key\)\)[\s\S]{0,700}const fresh: PendingLookup \| null = ownYoung \|\| runAwaits \? await askNow\(\) : null;[\s\S]{0,300}if \(ownYoung && fresh !== "not-recorded"\) return;\s*if \(!mayForgetInFlight\(stored\(\), fresh, userId, Date\.now\(\)\)\) \{/.test(pendSrc));
  ok("  no 'forget this one' before the button is there: 'it can be forgotten here from HH:MM'",
    /const forgetWords = canForget\s*\? FAMILY_PAYMENT_PENDING\.checkThenForget\(family, month\)\s*: FAMILY_PAYMENT_PENDING\.checkThenForgetFrom\(/.test(pendSrc)
      && /can be forgotten here from 14:52/.test(g.FAMILY_PAYMENT_PENDING.checkThenForgetFrom("X", "Y", "14:52")));
  ok("  after a forget, the toast says Record stays off when something else still holds the family",
    /toast\(stillHeld \? FAMILY_PAYMENT_PENDING\.forgottenStillHeld : FAMILY_PAYMENT_PENDING\.forgotten\)/.test(pendSrc));
  ok("the panel names the young case for what it is", g.FAMILY_PAYMENT_PENDING.forgetNotRecorded === "It was not recorded: forget it"
    && /\{young \? FAMILY_PAYMENT_PENDING\.forgetNotRecorded : FAMILY_PAYMENT_PENDING\.forget\}/.test(pendSrc));
  ok("Record's words are true by cause: 'until Recorded is checked' only for this tab's hold (the Recorded link lifts it)",
    /\? \(pendingHere \? FAMILY_PAYMENT_HOLD\.recordOffListed : FAMILY_PAYMENT_HOLD\.recordOffButton\)/.test(single)
      && g.FAMILY_PAYMENT_HOLD.recordOffListed === "Record is off: a payment for this family is listed above");
  const copy = read("src/lib/copy/finance.ts");
  const offPending = copy.slice(copy.indexOf("recordOffPending: (names"), copy.indexOf("recordOffRunGoing:"));
  ok("  Batch's sentence for a family listed at the top no longer says checking Recorded lifts it", !/check Recorded payments there/.test(offPending) && /listed at the top of this dialog/.test(offPending));
}

console.log("\n30. A Batch run whose results were not seen is kept, listed and holds its families (R8 Major 2 / R9 Minor 5)");
{
  const RUN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const RUN2 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const FAM_C = "33333333-3333-4333-8333-333333333333";
  const s = fakeStorage();
  const rec = g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_A, amount: 1_000_000 }, { familyId: FAM_B, amount: 500_000 }, { familyId: FAM_C, amount: 700_000 }], T0);
  eq("a new run's record: every family queued, with its amount, owned, no name", rec && [rec.userId, rec.month, rec.families.map((f) => f.state)], [ADMIN_A, "2026-11", ["queued", "queued", "queued"]]);
  eq("  no one signed in, a bad month or no family: nothing kept",
    [g.newBatchRunRecord(RUN, null, "2026-11", [{ familyId: FAM_A, amount: 1 }], T0), g.newBatchRunRecord(RUN, ADMIN_A, "2026-13", [{ familyId: FAM_A, amount: 1 }], T0), g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [], T0)], [null, null, null]);
  g.keepBatchRun(s, rec, T0);
  eq("kept under its own storage key", s.data.has(g.FAMILY_PAYMENT_BATCH_RUN_STORE) && g.FAMILY_PAYMENT_BATCH_RUN_STORE, "hec.family-payment.batch-runs");
  ok("  a different key from the in-flight entries and the holds", g.FAMILY_PAYMENT_BATCH_RUN_STORE !== g.FAMILY_PAYMENT_IN_FLIGHT_STORE && g.FAMILY_PAYMENT_BATCH_RUN_STORE !== g.FAMILY_PAYMENT_GUARD_STORE);
  g.markBatchRunFamily(s, RUN, FAM_A, "sending", T0);
  g.markBatchRunFamily(s, RUN, FAM_A, "recorded", T0);
  g.markBatchRunFamily(s, RUN, FAM_B, "sending", T0);
  // The tab closes here: FAM_B is on its way, FAM_C never sent.
  const [kept] = g.readBatchRuns(s, T0 + MIN);
  eq("each family's answer is written as it comes; a cut run keeps what it got", kept.families.map((f) => [f.familyId, f.state]), [[FAM_A, "recorded"], [FAM_B, "sending"], [FAM_C, "queued"]]);
  // C8 (CHANGED ON PURPOSE, R11-FINANCE Major 1): a family the run has not reached yet holds while the run is still going
  // (heard from within 2 minutes); once it is silent (the tab closed) or ended, a family it never sent holds nothing.
  eq("it holds the families it SENT (recorded, on its way), not one it never sent, once its tab is silent (3 minutes)", g.familiesHeldByRuns([kept], [FAM_A, FAM_B, FAM_C], "2026-11", T0 + 3 * MIN), [FAM_A, FAM_B]);
  eq("  while it is still going (heard from a minute ago), the family it has not reached holds too", g.familiesHeldByRuns([kept], [FAM_A, FAM_B, FAM_C], "2026-11", T0 + MIN), [FAM_A, FAM_B, FAM_C]);
  eq("  only for its month", g.familiesHeldByRuns([kept], [FAM_A], "2026-10", T0 + MIN), []);
  // C8 (CHANGED ON PURPOSE, R11-FINANCE Major 1; was `.map(g.runFamilyHolds)` with queued false): queued holds only while live.
  eq("  refused (nothing written) holds nothing; already and no answer hold; queued holds only while its run is live",
    [["queued", "sending", "recorded", "refused", "already", "unknown"].map((st) => g.runFamilyHolds(st, false)), ["queued", "sending", "recorded", "refused", "already", "unknown"].map((st) => g.runFamilyHolds(st, true))],
    [[false, true, true, false, true, true], [true, true, true, false, true, true]]);
  eq("  a second argument that is not exactly true (an array index) never makes queued hold", [g.runFamilyHolds("queued", 1), g.runFamilyHolds("queued"), g.runFamilyHolds("queued", "yes")], [false, false, false]);
  g.markBatchRunFamily(s, "ffffffff-ffff-4fff-8fff-ffffffffffff", FAM_C, "recorded", T0);
  eq("marking a run that is not kept (cleared meanwhile) writes nothing", g.readBatchRuns(s, T0).length, 1);
  g.keepBatchRun(s, g.newBatchRunRecord(RUN2, ADMIN_B, "2026-10", [{ familyId: FAM_C, amount: 1 }], T0), T0);
  // Three minutes on: neither run's tab has said it is still going (a run still going is never forgotten; see below).
  g.forgetBatchRunsOfMonth(s, "2026-11", T0 + 3 * MIN);
  eq("Recorded opened for a month: that month's runs count as looked at, others stay", g.readBatchRuns(s, T0).map((r) => r.runId), [RUN2]);
  g.forgetBatchRun(s, RUN2, T0 + 3 * MIN);
  ok("  forgetting the last one removes the key", !s.data.has(g.FAMILY_PAYMENT_BATCH_RUN_STORE));
  g.keepBatchRun(s, rec, T0);
  eq("a run older than 3 days is dropped on read", [g.readBatchRuns(s, T0 + 3 * DAY).length, g.readBatchRuns(s, T0 + 3 * DAY + 1000).length], [1, 0]);
  eq("unreadable, malformed or refused storage reads as none, never a throw",
    [g.readBatchRuns(fakeStorage({ [g.FAMILY_PAYMENT_BATCH_RUN_STORE]: "{x" }), T0), g.readBatchRuns(fakeStorage({ [g.FAMILY_PAYMENT_BATCH_RUN_STORE]: JSON.stringify([{ runId: "x" }]) }), T0), g.readBatchRuns(fakeStorage({}, true), T0)], [[], [], []]);
  let threw = false;
  try { g.keepBatchRun(fakeStorage({}, true), rec, T0); g.markBatchRunFamily(fakeStorage({}, true), RUN, FAM_A, "recorded", T0); g.forgetBatchRun(fakeStorage({}, true), RUN, T0); } catch { threw = true; }
  ok("  writes to refused storage never throw", !threw);
  ok("no name and no memo are kept", !/Nguy|memo/i.test(s.data.get(g.FAMILY_PAYMENT_BATCH_RUN_STORE) ?? ""));
  ok("the run in this tab knows its record (startBatchRun's runId)", g.startBatchRun("2026-11", [FAM_A], RUN) && g.currentBatchRun()?.runId === RUN);
  g.endBatchRun();

  // C6 code review: a run still going (in any tab) is never cleared, by "clear" or by the Recorded link.
  {
    const L = fakeStorage();
    g.keepBatchRun(L, g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_A, amount: 1 }], T0), T0);
    const live = () => g.readBatchRuns(L, T0 + 30_000)[0];
    ok("a new run is live (heard from at its start)", g.isLiveBatchRun(live(), T0 + 30_000) && g.BATCH_RUN_ALIVE_MS === 2 * MIN);
    eq("  'clear' and the Recorded link leave a live run alone", [g.forgetBatchRun(L, RUN, T0 + 30_000), (g.forgetBatchRunsOfMonth(L, "2026-11", T0 + 30_000), g.readBatchRuns(L, T0 + 30_000).length)], [false, 1]);
    g.touchBatchRun(L, RUN, T0 + 100_000);
    ok("  its tab's heartbeat keeps it live", g.isLiveBatchRun(g.readBatchRuns(L, T0)[0], T0 + 100_000 + 2 * MIN) && !g.isLiveBatchRun(g.readBatchRuns(L, T0)[0], T0 + 100_000 + 2 * MIN + 1000));
    eq("  silent for 2 minutes (a closed tab): no longer live, so it can be cleared", g.forgetBatchRun(L, RUN, T0 + 100_000 + 3 * MIN), true);
    g.keepBatchRun(L, g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_A, amount: 1 }], T0), T0);
    g.endKeptBatchRun(L, RUN, T0 + MIN);
    ok("  a run ended without its results shown is kept and not live", g.readBatchRuns(L, T0 + MIN).length === 1 && !g.isLiveBatchRun(g.readBatchRuns(L, T0 + MIN)[0], T0 + MIN));
    g.touchBatchRun(L, RUN, T0 + 2 * MIN);
    ok("  a heartbeat after the end does not make it live again", !g.isLiveBatchRun(g.readBatchRuns(L, T0 + 2 * MIN)[0], T0 + 2 * MIN));
    g.keepBatchRun(L, g.newBatchRunRecord(RUN2, ADMIN_A, "2026-11", [{ familyId: FAM_A, amount: 1 }], T0), T0);
    eq("  its own tab forgets it when the results are shown (evenIfLive)", [g.forgetBatchRun(L, RUN2, T0 + 1000, true), g.readBatchRuns(L, T0 + 1000).map((r) => r.runId)], [true, [RUN]]);
    ok("the panel offers no 'clear' for a run live in any tab, and says it is still going elsewhere",
      /const live = liveHere \|\| pending\.isLive\(run\);/.test(pendSrc) && /FAMILY_PAYMENT_LEFT_RUN\.liveElsewhere/.test(pendSrc));
  }

  // The dialog's wiring.
  const run = batch.slice(batch.indexOf("const processAllPayments"), batch.indexOf("const retryUnclear"));
  ok("Batch keeps the run BEFORE its first family is sent", run.indexOf("keepBatchRun(runStore, newBatchRunRecord(runId, userId, runMonth,") > 0
    && run.indexOf("keepBatchRun(") < run.indexOf("await runInOrder(") && run.indexOf("startBatchRun(") < run.indexOf("keepBatchRun("));
  ok("  marks each family on its way before its send, and its answer after",
    run.indexOf('markBatchRunFamily(runStore, runId, family.familyId, "sending"') < run.indexOf("sendSmartFamilyPayment(body)")
      // C8 (changed on purpose, R11 Major 1): each mark is also the run's beat (a paused page is found out there).
      && /forgetInFlight\(inFlightStorage\(\), body\.idempotencyKey\);\s*beat\(\);\s*markBatchRunFamily\(runStore, runId, family\.familyId, "recorded", Date\.now\(\)\);/.test(run)
      && /if \(sent\) \{\s*beat\(\);\s*markBatchRunFamily\(runStore, runId, family\.familyId, outcome, Date\.now\(\)\);\s*\}/.test(run));
  // C9 (changed on purpose, R12-FINANCE Minor 6): nor when its record was cleared in another tab (nothing left to forget).
  ok("  forgets it only when the results are shown in this dialog (never closed or left); else marks it ended, kept",
    /if \(ranToEnd && !stop\.stopped && !lapsed && !cleared\) forgetBatchRun\(runStore, runId, Date\.now\(\), true\);\s*else endKeptBatchRun\(runStore, runId, Date\.now\(\)\);/.test(run)
      && /ranToEnd = true;\s*\} finally \{/.test(run));
  ok("  says it is still going every 30 s while it runs, and stops saying so in the finally",
    // C8 (changed on purpose, R11 Major 1): and stops saying so once it lapsed (it sends nothing more).
    /const heartbeat = window\.setInterval\(\(\) => \{\s*beat\(\);\s*if \(!lapsed\) touchBatchRun\(runStore, runId, lastBeat\);\s*\}, 30_000\);/.test(run) && /window\.clearInterval\(heartbeat\);/.test(run));
  ok("the shared panel lists the kept runs, and both dialogs hold their families (pendingFor) and keep them out of a new run",
    /familiesHeldByRuns\(runs, \[familyId\], month, now\)\.length > 0/.test(pendSrc) && /<LeftRunSection/.test(pendSrc) // C8 (changed on purpose): at the panel's clock
      && /readBatchRuns\(inFlightStorage\(\), at\)/.test(pendSrc) && /subscribeBatchRun\(readRuns\)/.test(pendSrc) && /FAMILY_PAYMENT_BATCH_RUN_STORE\) readRuns\(\)/.test(pendSrc));
  ok("  the Recorded link counts as looked at for that month's runs (both dialogs), and 'I have checked: clear this list' clears one",
    /pending\.lookedAt\(month\);/.test(single) && /pending\.lookedAt\(month\);/.test(batch) && /forgetBatchRunsOfMonth\(inFlightStorage\(\), month, Date\.now\(\)\)/.test(pendSrc)
      && /onClick=\{\(\) => pending\.clearRun\(run\.runId\)\}/.test(pendSrc));
  ok("  this tab's run still going offers no 'clear' (its answers are still coming)", /\{!live && \(\s*<Button[^>]*onClick=\{\(\) => pending\.clearRun/.test(pendSrc));
  const L = g.FAMILY_PAYMENT_LEFT_RUN;
  ok("  each family's state in words; never 'failed'", ["queued", "sending", "recorded", "refused", "already", "unknown"].every((st) => typeof L.state[st] === "string") && !/fail/i.test(Object.values(L.state).join(" ")));
  eq("  every sentence has its Vietnamese draft", Object.keys(g.FAMILY_PAYMENT_LEFT_RUN_VI).sort().join(","), Object.keys(L).sort().join(","));
  ok("  another admin's run says so (no name)", /by another admin/.test(L.intro("November 2026", "14:52", true)) && !/another admin/.test(L.intro("November 2026", "14:52", false)));
}

console.log("\n31. The panel is seen when the dialog opens (R9 Major 1)");
{
  for (const [name, src] of [["Record a family payment", single], ["Batch Payment", batch]]) {
    ok(`${name}: the first focus is the dialog's own (onOpenAutoFocus), on the warning at the top or the title, never the month field`,
      /onOpenAutoFocus=\{warningFocus\.onOpenAutoFocus\}/.test(src) && /<DialogTitle ref=\{warningFocus\.titleRef\} tabIndex=\{-1\}/.test(src)
        && /const warningFocus = useDialogWarningFocus\(open\);/.test(src));
    ok(`${name}: the panel's heading is revealed when it appears (scrolled into view and focused)`, /revealRef=\{warningFocus\.reveal\}/.test(src));
  }
  ok("no scroll anchoring where the warnings are inserted above the fields",
    /className="[^"]*\[overflow-anchor:none\][^"]*"\s+onOpenAutoFocus/.test(single) && /\[&>\[data-radix-scroll-area-viewport\]\]:\[overflow-anchor:none\]/.test(batch));
  const focus = pendSrc.slice(pendSrc.indexOf("export function useDialogWarningFocus"), pendSrc.indexOf("export const REVEAL_HEADING_CLASS"));
  ok("onOpenAutoFocus: prevents Radix's first-field focus, takes the first warning heading, else the title, at the top",
    /event\.preventDefault\(\);/.test(focus) && /focusAtTop\(dialog\?\.querySelector<HTMLElement>\("\[data-reveal-heading\]"\) \?\? title\)/.test(focus));
  ok("  a later warning takes focus only when the person is not using a field (or another warning)",
    /if \(active instanceof HTMLElement && active !== el && active\.matches\(IN_USE\)\) return;/.test(focus)
      && /const IN_USE = '[^']*input[^']*textarea[^']*\[role="combobox"\][^']*\[data-reveal-heading\]'/.test(pendSrc));
  ok("  and only after the dialog's own first focus (Radix returns focus to the opener on close)", /if \(!el \|\| !opened\.current/.test(focus));
  ok("  scrolling to the top stops at the dialog (never the page behind it)", /const dialog = el\.closest\('\[role="dialog"\]'\);[\s\S]{0,200}if \(box === dialog\) break;/.test(pendSrc));
  ok("every warning heading can take focus and is found by the dialog", (pendSrc.match(/tabIndex=\{-1\}\s+data-reveal-heading=""/g) || []).length >= 1
    && /ref=\{revealRef\}\s+tabIndex=\{-1\}\s+data-reveal-heading=""/.test(pendSrc) && /ref=\{warningFocus\.reveal\}\s+tabIndex=\{-1\}\s+data-reveal-heading=""/.test(batch));
  ok("on a phone the payments come before the panel's general sentence", /<p className="order-last text-hec-ink-soft sm:order-none">\{FAMILY_PAYMENT_PENDING\.intro\}<\/p>/.test(pendSrc));
  // C7 (changed on purpose, R10 Minor 3): under the Family select, before the two month fields (it was still below the fold at 1280).
  ok("Record a family payment: the hold sentence sits straight under the Family select, before the month fields and the balances (not by the footer)",
    single.indexOf('id="smart-family-held-reason"') > single.indexOf('id="smart-family-family"') && single.indexOf('id="smart-family-held-reason"') < single.indexOf('id="smart-family-month"')
      && single.indexOf('id="smart-family-held-reason"') < single.indexOf("{tuitionMonth.field}") && single.indexOf('id="smart-family-held-reason"') < single.indexOf("{/* Each child's balance */}")
      && single.indexOf('id="smart-family-held-reason"') < single.indexOf("<DialogFooter"));
  ok("Batch Configure: a run still finishing is said beside the disabled Record too, and Record points to it",
    // C8 (changed on purpose, R11 Minor 4): a line under one "Record is off:" lead.
    /\{earlierRunGoing \? <li>\{FAMILY_BATCH_RUN\.recordOffRunGoing\}<\/li> : null\}/.test(batch) && /aria-describedby=\{recordOffSaid \? "batch-family-record-off" : undefined\}/.test(batch));
}

console.log("\n32. The server's answer is never replaced by 'not confirmed', and a settled panel is not amber (R9 Minors 2 and 3)");
{
  ok("the server's own line comes first in the aged, another admin's and ownerless forms",
    /const answer = it\.state === "not-recorded"\s*\? FAMILY_PAYMENT_PENDING\.notRecorded\s*: it\.state === "unknown"\s*\? FAMILY_PAYMENT_PENDING\.unknown\s*: FAMILY_PAYMENT_PENDING\.notConfirmedShort;/.test(pendSrc)
      && (pendSrc.match(/\? \[answer, /g) || []).length === 3);
  ok("  an ownerless entry is not told it is 'too long ago' (it may be minutes old)",
    /aged && whose === "ownerless"\s*(?:\/\/[^\n]*\n\s*)*\? \[answer, FAMILY_PAYMENT_PENDING\.aged\(sentTimeAndDate\(entry\.sentAt\)\), FAMILY_PAYMENT_PENDING\.ownerless\(WINDOW_WORDS\), forgetWords\]/.test(pendSrc));
  ok("  'not confirmed' is no longer in the aged words", !/not confirmed/.test(g.FAMILY_PAYMENT_PENDING.aged("x")));
  ok("every payment answered: titled 'Checked', in a neutral frame; amber only while something waits",
    /anyOpen \? "border-hec-warn\/30 bg-hec-warn-tint" : "border-hec-line bg-hec-sunken"/.test(pendSrc)
      && /\{anyOpen \? FAMILY_PAYMENT_PENDING\.title : FAMILY_PAYMENT_PENDING\.settledTitle\}/.test(pendSrc)
      && g.FAMILY_PAYMENT_PENDING.settledTitle === "Checked: payments sent before");
  ok("  the title no longer says 'you sent' (another admin's payment is listed too)", !/you sent/.test(g.FAMILY_PAYMENT_PENDING.title));
}

console.log("\n33. Batch's Results, holds and primaries (R9 Minors 6 and 9)");
{
  const copy = read("src/lib/copy/finance.ts");
  ok("Results never point at a Read again button that is not there",
    /setSkippedAtRun\(skipped\.map\(\(s\) => \(\{ \.\.\.s, reason: s\.resultReason \?\? s\.reason \}\)\)\)/.test(batch)
      && /skipUnreadAtResults: \(names: string\) =>\s*`the balance of \$\{names\} could not be read, so it was not sent\. Open Batch Payment again/.test(copy)
      && !/Read again/.test(copy.slice(copy.indexOf("skipUnreadAtResults:"), copy.indexOf("totalsUnavailable:"))));
  ok("holdNow builds the screen's holds from the ones it replaces (storage refused: no hold lost)",
    /setUnconfirmedState\(\(prev\) => holdFamily\(prev, familyId, month\)\);/.test(batch.slice(batch.indexOf("const holdNow = "), batch.indexOf("const [unclearSent"))));
  ok("one filled primary: the panel's Recorded link is an outline while the dialog's own primary is live",
    /variant=\{quiet \? "outline" : "default"\}/.test(pendSrc)
      && /quietLink=\{\(familyId, month\) => !!selectedFamilyId && \(familyId !== selectedFamilyId \|\| month !== formData\.month\)\}/.test(single)
      && /quietLink=\{\(\) => \(step === "select" \? selectedFamilyIds\.size > 0 : recordLive\)\}/.test(batch));
  ok("a refusal that only asked to wait (429) is amber in both dialogs, 'Not recorded yet'",
    g.isWaitAnswer(429) && !g.isWaitAnswer(400) && g.FAMILY_PAYMENT_WAIT === "Not recorded yet: the server asked to wait."
      // C9 (changed on purpose, R12-FINANCE Minor 1): Batch keeps `wait` in a name of its own (it also keeps the body for a resend).
      && /const wait = outcome === "refused" && isWaitAnswer\(status\);/.test(single) && /const wait = outcome === "refused" && isWaitAnswer\(status\);/.test(batch)
      // C10 (changed on purpose, R13-FINANCE Minor 5): Batch's waiting row says "Asked to wait." under the block that says the rest.
      && /\{r\.wait \? FAMILY_BATCH_RUN\.waitingRow : FAMILY_PAYMENT_OUTCOME\.refused\}/.test(batch));
  eq("the server's wait sentence is a known refusal (any status)",
    [400, null, 429].map((st) => g.readFamilyPaymentError({ status: st, message: "The balance of 1 of the family's 2 children for 2026-11 is still being calculated. Nothing was recorded; try again in a minute." })),
    ["refused", "refused", "refused"]);
}

console.log("\n34. Every state has an address (R9 Major 3): the preview seeds what the dialogs read");
{
  const fixture = read("preview/visual-ux/screens/c4fin.ts");
  ok("&ago=<minutes> sets how long ago the kept payment was sent (10+ shows 'It was not recorded: forget it')", /param\("ago"\)/.test(fixture));
  ok("&pending=other seeds another admin's payment, now shown", /userId: pendingMode === "other" \? "user-preview-other-admin" : ME\.userId/.test(fixture));
  ok("&leftrun=mine|other seeds a run whose results were not seen, through the guard's own writer", /param\("leftrun"\)/.test(fixture) && /keepBatchRun\(store,/.test(fixture));
  ok("  and the run store is emptied without it (unless &keep=1)", /removeItem\(FAMILY_PAYMENT_BATCH_RUN_STORE\)/.test(fixture));
}

// ---------------------------------------------------------------------------------------------
// C7 (R10-FINANCE): no Majors; the Minors, money-safety first.
const copyFin = read("src/lib/copy/finance.ts");

console.log("\n35. A payment cut mid-run is listed once, with the server's answer (R10 Minor 2)");
{
  const RUN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const FAM_C = "33333333-3333-4333-8333-333333333333";
  const s = fakeStorage();
  g.keepBatchRun(s, g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_A, amount: 1_000_000 }, { familyId: FAM_B, amount: 500_000 }, { familyId: FAM_C, amount: 700_000 }], T0), T0);
  g.markBatchRunFamily(s, RUN, FAM_A, "sending", T0, K1.toUpperCase());
  g.markBatchRunFamily(s, RUN, FAM_B, "sending", T0, K2);
  g.markBatchRunFamily(s, RUN, FAM_B, "unknown", T0 + 1000);
  g.markBatchRunFamily(s, RUN, FAM_C, "sending", T0, "not-a-key");
  const fams = () => g.readBatchRuns(s, T0 + MIN)[0].families;
  eq("the run's family keeps the key of the payment it sent (lower case), and a later mark keeps it",
    fams().map((f) => [f.familyId, f.state, f.key ?? null]), [[FAM_A, "sending", K1], [FAM_B, "unknown", K2], [FAM_C, "sending", null]]);
  ok("  a malformed key is left out and never drops the run (or its holds)", g.readBatchRuns(fakeStorage({ [g.FAMILY_PAYMENT_BATCH_RUN_STORE]: JSON.stringify([{
    runId: RUN, userId: ADMIN_A, month: "2026-11", startedAt: T0, families: [{ familyId: FAM_A, amount: 1, state: "sending", key: "x" }],
  }]) }), T0)[0]?.families[0]?.key === undefined && g.familiesHeldByRuns(g.readBatchRuns(fakeStorage({ [g.FAMILY_PAYMENT_BATCH_RUN_STORE]: JSON.stringify([{
    runId: RUN, userId: ADMIN_A, month: "2026-11", startedAt: T0, families: [{ familyId: FAM_A, amount: 1, state: "sending", key: "x" }],
  }]) }), T0), [FAM_A], "2026-11", T0).length === 1);
  ok("  a run kept before C7 (no key) still reads", g.readBatchRuns(fakeStorage({ [g.FAMILY_PAYMENT_BATCH_RUN_STORE]: JSON.stringify([{
    runId: RUN, userId: ADMIN_A, month: "2026-11", startedAt: T0, families: [{ familyId: FAM_A, amount: 1, state: "sending" }],
  }]) }), T0).length === 1);
  eq("runFamiliesAwaiting: the families sent with that key whose answer was not seen", [g.runFamiliesAwaiting(g.readBatchRuns(s, T0), K1).length, g.runFamiliesAwaiting(g.readBatchRuns(s, T0), K2).length, g.runFamiliesAwaiting(g.readBatchRuns(s, T0), K3).length], [1, 1, 0]);

  const aliveBefore = g.readBatchRuns(s, T0)[0].aliveAt;
  g.endKeptBatchRun(s, RUN, T0 + 2 * MIN);
  eq("a dialog's 'recorded' for K1 reaches the run's family", [g.answerRunFamilyByKey(s, K1, "recorded", T0 + 3 * MIN), fams().find((f) => f.familyId === FAM_A).state], [true, "recorded"]);
  ok("  without touching the run's heartbeat or its end (it is not the running tab)", g.readBatchRuns(s, T0)[0].aliveAt === aliveBefore && g.readBatchRuns(s, T0)[0].endedAt === T0 + 2 * MIN);
  eq("  it still holds Record (as every family a run recorded does) until Recorded is checked", g.familiesHeldByRuns(g.readBatchRuns(s, T0), [FAM_A], "2026-11", T0 + 3 * MIN), [FAM_A]);
  eq("  a later answer never overwrites one already there (recorded stays recorded)", [g.answerRunFamilyByKey(s, K1, "refused", T0 + 4 * MIN), fams().find((f) => f.familyId === FAM_A).state], [false, "recorded"]);
  eq("a forgotten 'not recorded' for K2 (no answer seen): the run's family says not recorded and holds nothing",
    [g.answerRunFamilyByKey(s, K2, "refused", T0 + 15 * MIN), fams().find((f) => f.familyId === FAM_B).state, g.familiesHeldByRuns(g.readBatchRuns(s, T0), [FAM_A, FAM_B, FAM_C], "2026-11", T0 + 15 * MIN)],
    [true, "refused", [FAM_A, FAM_C]]);
  eq("  another key, no run, refused storage: nothing, never a throw",
    [g.answerRunFamilyByKey(s, K3, "recorded", T0), g.answerRunFamilyByKey(fakeStorage(), K1, "recorded", T0), g.answerRunFamilyByKey(fakeStorage({}, true), K1, "recorded", T0), g.answerRunFamilyByKey(null, K1, "recorded", T0)],
    [false, false, false, false]);
  ok("  no name and no memo are kept with the key", !/Nguy|memo/i.test(s.data.get(g.FAMILY_PAYMENT_BATCH_RUN_STORE) ?? ""));

  const run = batch.slice(batch.indexOf("const processAllPayments"), batch.indexOf("const retryUnclear"));
  ok("Batch marks each family 'sending' WITH its payment's key, before the send",
    /markBatchRunFamily\(runStore, runId, family\.familyId, "sending", Date\.now\(\), body\.idempotencyKey\);/.test(run)
      && run.indexOf("body.idempotencyKey);\n") > 0 && run.indexOf('"sending", Date.now(), body.idempotencyKey') < run.indexOf("sendSmartFamilyPayment(body)"));
  const settleFn = pendSrc.slice(pendSrc.indexOf("const settle = useCallback"), pendSrc.indexOf("const touchSent = useCallback"));
  ok("the panel: a payment answered recorded (lookup or Send again) is written to the run that sent it",
    /if \(state === "recorded" && answerRunFamilyByKey\(inFlightStorage\(\), entry\.key, "recorded", Date\.now\(\)\)\) readRuns\(\);/.test(settleFn)
      && !/"deleted"/.test(settleFn.slice(settleFn.indexOf("forgetInFlight"))));
  const forgetFn = pendSrc.slice(pendSrc.indexOf("const forget = useCallback"), pendSrc.indexOf("const sendAgain = useCallback"));
  ok("  a forget writes 'not recorded' to the run only on the server's answer asked AT the press (never a stale one)",
    /const runAwaits = runFamiliesAwaiting\(readBatchRuns\(inFlightStorage\(\), Date\.now\(\)\), item\.entry\.key\)\.length > 0;/.test(forgetFn)
      && /const fresh: PendingLookup \| null = ownYoung \|\| runAwaits \? await askNow\(\) : null;/.test(forgetFn)
      && (forgetFn.match(/answerRunFamilyByKey\(/g) || []).length === 1 && /if \(fresh === "not-recorded"\) answerRunFamilyByKey\(/.test(forgetFn)
      && forgetFn.indexOf("if (!mayForgetInFlight(stored(), fresh, userId, Date.now()))") < forgetFn.indexOf("answerRunFamilyByKey("));
  ok("  and says whether something still holds the family from the runs as kept NOW", /familiesHeldByRuns\(userId \? readBatchRuns\(inFlightStorage\(\), Date\.now\(\)\) : runs,/.test(forgetFn));
  const left = pendSrc.slice(pendSrc.indexOf("function LeftRunSection"));
  ok("the run's line for a payment listed above points there instead of a second answer",
    /const listedKeys = new Set\(pending\.items\.map\(\(it\) => it\.entry\.key\)\);/.test(left)
      && /const listedAbove = !!f\.key && listedKeys\.has\(f\.key\);/.test(left)
      // C8 (changed on purpose, R11 Major 1): a run still going says "not sent yet" / "on its way now", not the cut run's words.
      // C9 (changed on purpose, R12-FINANCE Minor 6): a run that cannot be told to be going or not says so for the families it holds.
      && /const words = listedAbove\s*\? FAMILY_PAYMENT_LEFT_RUN\.listedAbove\s*: going && \(f\.state === "queued" \|\| f\.state === "sending"\)\s*\? FAMILY_PAYMENT_LEFT_RUN\.liveState\[f\.state\]\s*: unsureHere && \(f\.state === "queued" \|\| f\.state === "sending"\)\s*\? FAMILY_PAYMENT_LEFT_RUN\.unsureState\[f\.state\]\s*: FAMILY_PAYMENT_LEFT_RUN\.state\[f\.state\];/.test(left)
      && /\{words\}/.test(left));
  ok("  its words, with a Vietnamese draft, and 'refused' true of a forgotten 'not recorded' too",
    /listed with the payments above/.test(g.FAMILY_PAYMENT_LEFT_RUN.listedAbove) && typeof g.FAMILY_PAYMENT_LEFT_RUN_VI.listedAbove === "string"
      && g.FAMILY_PAYMENT_LEFT_RUN.state.refused === "Not recorded: nothing was written for it." && !/server refused/.test(g.FAMILY_PAYMENT_LEFT_RUN.state.refused));
}

console.log("\n36. 'Ten minutes from the last send' sees the sends after a 429 wait (R10 Minor 5)");
{
  const s = fakeStorage();
  g.rememberInFlight(s, bodyOf(), "none", T0, ADMIN_A);
  // A 429 at T0, a 1-minute wait, the same body and key sent again at T0 + 1 minute, recorded there first.
  g.touchInFlight(s, K1, T0 + MIN);
  const e = g.readAllInFlight(s)[0];
  eq("a paced resend restarts the 10 minutes: no forget at T0 + 10, yes at T0 + 11",
    [g.mayForgetInFlight(e, "not-recorded", ADMIN_A, T0 + 10 * MIN), g.mayForgetInFlight(e, "not-recorded", ADMIN_A, T0 + 11 * MIN)], [false, true]);
  const pace = batch.slice(batch.indexOf("const sendWithPace = async"), batch.indexOf("const [sharedSettings"));
  // C9 (changed on purpose, R12-FINANCE Minor 4): `asking` says the wait is a Retry's key lookup's (its own words; no key).
  ok("Batch's sendWithPace records every attempt after a wait on the payment's entry, before it is sent",
    /const sendWithPace = async \(call: \(\) => Promise<any>, familyName: string, shouldStop: \(\) => boolean = \(\) => false, key\?: string, asking = false\) => \{\s*for \(let waits = 0; ; waits\+\+\) \{\s*if \(waits > 0 && key\) touchInFlight\(inFlightStorage\(\), key, Date\.now\(\)\);\s*try \{\s*return await call\(\);/.test(pace));
  ok("  every family's first send and every Retry pass the key", (batch.match(/sendWithPace\([^\n]*, (body|sent)\.idempotencyKey\)/g) || []).length === 2);
  const paced = pendSrc.slice(pendSrc.indexOf("const paced = useCallback"), pendSrc.indexOf("/** One lookup with the key"));
  ok("the panel's paced: a Send again's attempt after a wait records itself first; a lookup records nothing",
    /resend = false\): Promise<T> => \{\s*for \(let waits = 0; ; waits\+\+\) \{\s*if \(resend && waits > 0\) touchSent\(key, Date\.now\(\)\);\s*try \{\s*return await call\(\);/.test(paced)
      && /paced\(\(\) => latest\.current\.send\(resendBody\(entry, memo\) as unknown as Record<string, unknown>\), key, token, true\)/.test(pendSrc)
      && /paced\(\(\) => latest\.current\.send\(retryKeyLookup\(entry\.key\)\), entry\.key, token\)/.test(pendSrc)
      && /paced\(\(\) => latest\.current\.send\(retryKeyLookup\(item\.entry\.key\)\), key, run\.current\)/.test(pendSrc));
  ok("  touchSent writes the store and moves the panel's own copy of the entry", /touchInFlight\(inFlightStorage\(\), key, at\);\s*setItems\(\(prev\) => prev\.map\(\(it\) => \(it\.entry\.key === key \? \{ \.\.\.it, entry: \{ \.\.\.it\.entry, lastSentAt: at \} \} : it\)\)\);/.test(pendSrc));
}

console.log("\n37. Why Record is off is beside Record (R10 Minor 3)");
{
  const scrollEnd = batch.indexOf("</ScrollArea>");
  const reason = batch.indexOf('id="batch-family-record-off"');
  const footer = batch.indexOf("<DialogFooter");
  ok("Batch Configure: the reason sits right above the footer, outside the scrolled list (in view at any list length)",
    reason > scrollEnd && reason < footer && (batch.match(/id="batch-family-record-off"/g) || []).length === 1
      && /\{recordOffSaid && \(\s*<div id="batch-family-record-off"[^>]*role="status"/.test(batch));
  ok("  Record says 'Record is off' with no figure while a hold or a run keeps it off",
    /\) : recordOffSaid \? \(\s*(?:\/\/[^\n]*\n\s*)*FAMILY_BATCH_RUN\.recordOff\s*\) : \(/.test(batch)
      && /recordOff: "Record is off",/.test(copyFin) && /recordOff: "Chưa thể ghi",/.test(copyFin));
  ok("  and still points to the reason", /aria-describedby=\{recordOffSaid \? "batch-family-record-off" : undefined\}/.test(batch));
}

console.log("\n38. The kept run says only what is known of it (R10 Minor 4)");
{
  const L = g.FAMILY_PAYMENT_LEFT_RUN;
  const ended = L.intro("November 2026", "14:52", false);
  const elsewhere = L.intro("November 2026", "14:52", false, "elsewhere");
  ok("an ended run (or one silent for 2 minutes) is never told it is still going in another tab", !/still going/.test(ended) && /closed or left before it showed/.test(ended));
  ok("  one heard from elsewhere lately says that tab may have closed in the last 2 minutes", /still going in another tab of this browser, or that tab was closed in the last 2 minutes/.test(elsewhere));
  ok("  this tab's own run keeps 'still going in this tab'", /still going in this tab/.test(L.liveHere) && !/still going/.test(L.intro("November 2026", "14:52", false, "here")));
  ok("  liveElsewhere no longer repeats 'still going in another tab'", !/another tab/.test(L.liveElsewhere));
  ok("  every form has its Vietnamese draft", typeof g.FAMILY_PAYMENT_LEFT_RUN_VI.intro("Tháng 11 năm 2026", "14:52", false, "elsewhere") === "string"
    && g.FAMILY_PAYMENT_LEFT_RUN_VI.intro("x", "y", false, "elsewhere") !== g.FAMILY_PAYMENT_LEFT_RUN_VI.intro("x", "y", false));
  // C9 (changed on purpose, R12-FINANCE Minor 6): "unsure" when its heartbeat is dated too far ahead to tell.
  ok("the panel passes the run's life", /const life: KeptRunLife = liveHere \? "here" : live \? "elsewhere" : unsure \? "unsure" : "ended";/.test(pendSrc)
    // C10 (changed on purpose, R13-FINANCE Minor 6): with when an unsure run's unsent families are let go.
    && /FAMILY_PAYMENT_LEFT_RUN\.intro\(month, at, byOther, life, over\)/.test(pendSrc));
}

console.log("\n39. Words in the front desk's voice (R10 Minor 7)");
{
  eq("monthsInWords: a function sentence's YYYY-MM in words; a full date left alone",
    [g.monthsInWords("The balance of 1 of the family's 2 children for 2026-11 is still being calculated."), g.monthsInWords("paid on 2026-11-28"), g.monthsInWords(null), g.monthsInWords("2026-13 and 12026-11")],
    ["The balance of 1 of the family's 2 children for November 2026 is still being calculated.", "paid on 2026-11-28", "", "2026-13 and 12026-11"]);
  const raw = "The balance of 1 of the family's 2 children for 2026-11 could not be read. Nothing was recorded.";
  eq("  display only: the sentence is read as the function sent it (its refusal is still known)", [g.readFamilyPaymentError({ status: 400, message: raw }), g.isKnownRefusal(raw)], ["refused", true]);
  ok("both dialogs and the panel show function sentences through it, never raw",
    // C9 (changed on purpose, R12-FINANCE Minor 1): a wait's sentence goes through waitSentence (the limiter's raw sentence
    // in front-desk words; any other through monthsInWords), in both dialogs.
    !/\{submitError\.message\}/.test(single) && (single.match(/monthsInWords\(submitError\.message\)/g) || []).length === 3
      && (single.match(/waitSentence\(submitError\.message\)/g) || []).length === 1 && /toast\.warning\(`\$\{FAMILY_PAYMENT_WAIT\} \$\{waitSentence\(message\)\}`\)/.test(single)
      && /toast\.error\(monthsInWords\(message\)\)/.test(single) && !/toast\.error\(message\)/.test(single)
      && !/\{r\.error\}/.test(batch) && (batch.match(/monthsInWords\(r\.error\)/g) || []).length === 2 && /r\.wait \? waitSentence\(r\.error\) : monthsInWords\(r\.error\)/.test(batch)
      && /\{monthsInWords\(it\.note\)\}/.test(pendSrc));
  ok("  and read it raw (readFamilyPaymentError gets the function's own sentence)", /readFamilyPaymentError\(\{ status, message \}\)/.test(single) && /readFamilyPaymentError\(\{ status, message \}\)/.test(batch));
  ok("the ownerless entry, in plain words", g.FAMILY_PAYMENT_PENDING.ownerless("30 minutes").startsWith("Sent from this browser before payments were kept per admin, so Send again is not offered.")
    && !/in flight/.test(g.FAMILY_PAYMENT_PENDING.ownerless("30 minutes")));
  const close = read("src/components/admin/CloseMonthDialog.tsx");
  // C11 (changed on purpose, R14-FINANCE Minor 7): the hint only when something is already closed, naming the tick as it reads.
  ok("the Close dialog: 'Left as they are unless you tick Re-close anyway below', only with something closed; the blocked Re-close option quiet, no warning sign",
    /hint=\{alreadyClosedCount > 0 \? "Left as they are unless you tick Re-close anyway below" : undefined\}/.test(close) && !/re-close is enabled/.test(close)
      && /\{closeBlocked \? null : <AlertTriangle/.test(close) && /closeBlocked \? "cursor-not-allowed text-hec-ink-soft" : "cursor-pointer text-hec-ink"/.test(close));
  ok("  'is not in the month's closing copy', never 'no row'", !/no row in/.test(copyFin) && !/has no row for/.test(copyFin) && /not in the month's closing copy/.test(copyFin));
}

console.log("\n40. Batch's amounts are echoed grouped (R10 Minor 8)");
{
  ok("each amount field has its grouped echo, from the same parse Record sends (amountIn), and points to it",
    /<p id=\{`batch-family-amount-echo-\$\{family\.familyId\}`\}[^>]*>\s*\{"= "\}<Money amount=\{amountIn\(familyAmounts, family\.familyId\)\} \/>/.test(batch)
      && /aria-describedby=\{amountStr\.trim\(\) !== "" \? `batch-family-amount-echo-\$\{family\.familyId\}` : undefined\}/.test(batch));
  // C9 (changed on purpose, R12-FINANCE Minor 1): the amount is planned at the press (and is the body's own when sent again).
  ok("  Record still sends amountIn (the echo moves nothing)", /await runPayments\(toSend\.map\(\(f\) => \(\{ info: f, amount: amountIn\(familyAmounts, f\.familyId\) \}\)\), sharedSettings\.month, false\);/.test(batch)
    && /const amount = p\.amount;/.test(batch) && /return info && body \? \[\{ info, amount: body\.amount, body \}\] : \[\];/.test(batch));
}

console.log("\n41. Every state R10 named has an address (R10 Minor 6)");
{
  const fixture = read("preview/visual-ux/screens/c4fin.ts");
  // C8 (changed on purpose, R11 Minor 8): 19 minutes with a kept run, so the payment is sent after the run began.
  ok("&pending defaults to 5 minutes ago: the young case (Send again, no forget yet)", /pendingMode === "aged" \? 3 \* 60 : withRun \? 19 : 5;/.test(fixture));
  ok("&leftrun with &pending: the kept payment is Phạm's, under the key the run kept for Phạm",
    /familyId: withRun \? "fam-c4-pham" : "fam-1"/.test(fixture) && /\{ familyId: "fam-c4-pham", amount: 1_000_000, state: "sending", key: PENDING_KEY \}/.test(fixture));
  ok("  &leftrun=going: a run heard from in another tab a minute ago", /leftRun === "going" \? \{ aliveAt: Date\.now\(\) - 60 \* 1000 \} : \{\}/.test(fixture));
  ok("&press=record presses Settle All then Record (the amber wait with &paylimit=1); &paylimit=hard answers 429 to every payment",
    /param\("press"\) === "record"/.test(fixture) && /payLimitMode === "hard"/.test(fixture));
  const pay = read("preview/visual-ux/screens/c1finpayrep.ts");
  ok("c1-teacher-payroll &earned=none sends this month's row without Amount Earned", /if \(param\("earned"\) === "none"\) delete own\.totalAmountActual;/.test(pay));
}

// ---------------------------------------------------------------------------------------------
// C8 (R11-FINANCE): two ways one family's payment could be recorded twice across two tabs of one browser.
const pendC8 = read("src/components/admin/PendingFamilyPayments.tsx");
const singleC8 = read("src/components/admin/SmartFamilyPaymentModal.tsx");
const batchC8 = read("src/components/admin/BatchFamilyPaymentModal.tsx");
const copyC8 = read("src/lib/copy/finance.ts");

console.log("\n42. A run still going holds every family it has not answered yet (R11 Major 1)");
{
  const RUN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const FAM_C = "33333333-3333-4333-8333-333333333333";
  const s = fakeStorage();
  // Tab A: a run for A, B and C; A recorded, B on its way, C not reached yet.
  g.keepBatchRun(s, g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_A, amount: 1 }, { familyId: FAM_B, amount: 1 }, { familyId: FAM_C, amount: 1_300_000 }], T0), T0);
  g.markBatchRunFamily(s, RUN, FAM_A, "recorded", T0 + 20_000);
  g.markBatchRunFamily(s, RUN, FAM_B, "sending", T0 + 30_000, K1);
  const runs = () => g.readBatchRuns(s, T0);
  // Tab B reads the store (the press-time re-read of Record a family payment, and Batch's start check).
  eq("tab B, a minute later: C (not reached yet) holds Record, with A and B", g.familiesHeldByRuns(runs(), [FAM_A, FAM_B, FAM_C], "2026-11", T0 + 90_000), [FAM_A, FAM_B, FAM_C]);
  eq("  why, family by family: C and B 'going', A 'recorded'", [FAM_C, FAM_B, FAM_A].map((id) => g.runHoldOf(runs(), id, "2026-11", T0 + 90_000)), ["going", "going", "recorded"]);
  g.touchBatchRun(s, RUN, T0 + 4 * MIN);
  ok("  the run's heartbeat keeps C held for as long as it goes", g.familiesHeldByRuns(runs(), [FAM_C], "2026-11", T0 + 5 * MIN).length === 1);
  eq("  its tab closed (silent for over 2 minutes): C holds nothing, which is then true; B and A still do",
    g.familiesHeldByRuns(runs(), [FAM_A, FAM_B, FAM_C], "2026-11", T0 + 7 * MIN), [FAM_A, FAM_B]);
  eq("  and the words say so: C none, B 'sent' (no answer seen), A 'recorded'", [FAM_C, FAM_B, FAM_A].map((id) => g.runHoldOf(runs(), id, "2026-11", T0 + 7 * MIN)), [null, "sent", "recorded"]);
  g.keepBatchRun(s, g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_C, amount: 1 }], T0), T0);
  g.endKeptBatchRun(s, RUN, T0 + 10_000);
  eq("  a run that ended (dialog closed or left): its queued family holds nothing, even within 2 minutes", g.familiesHeldByRuns(runs(), [FAM_C], "2026-11", T0 + 20_000), []);
  ok("  runGoingNow: an ended run never goes, a fresh one does", !g.runGoingNow(runs()[0], T0 + 20_000)
    && g.runGoingNow({ ...runs()[0], endedAt: undefined, aliveAt: T0 }, T0 + MIN));
  // This tab's own run counts as going whatever its heartbeat says (a throttled timer in a hidden tab).
  g.keepBatchRun(s, g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_C, amount: 1 }], T0), T0);
  ok("this tab's own run (startBatchRun's runId) holds its queued families even when its heartbeat is old", g.startBatchRun("2026-11", [FAM_C], RUN)
    && g.familiesHeldByRuns(runs(), [FAM_C], "2026-11", T0 + 60 * MIN).length === 1);
  g.endBatchRun();
  eq("  once it has ended here, it is judged by its heartbeat again", g.familiesHeldByRuns(runs(), [FAM_C], "2026-11", T0 + 60 * MIN), []);

  // The two dialogs, at the press and on screen.
  ok("Record a family payment's press reads every kept run at the press, with the time (a live run's queued family holds)",
    /familiesHeldByRuns\(readBatchRuns\(inFlightStorage\(\), Date\.now\(\)\), \[selectedFamilyId\], formData\.month, Date\.now\(\)\)\.length > 0;/.test(singleC8));
  ok("  Batch's start check too", /familiesHeldByRuns\(readBatchRuns\(inFlightStorage\(\), Date\.now\(\)\), ids, runMonth, Date\.now\(\)\)/.test(batchC8));
  ok("  the panel's holds (Record off on screen) and its words use the same rule at its clock",
    /familiesHeldByRuns\(runs, \[familyId\], month, now\)\.length > 0/.test(pendC8) && /const byRun = runHoldOf\(runs, familyId, month, now\);/.test(pendC8)
      && /byRun === "going" \? \{ kind: "batch-run-going", at: "" \}/.test(pendC8) && /case "batch-run-going": return FAMILY_PAYMENT_PENDING\.holdsRecordRunGoing\(family, month\);/.test(pendC8));
  ok("  the panel's clock moves on while a run is live (it holds until the run is silent, not until a reopen)",
    // C9 (changed on purpose, R12-FINANCE Minor 6): and while a run's heartbeat is dated ahead (it turns live as the clock catches up).
    /\|\| runs\.some\(\(r\) => isLiveBatchRun\(r, now\) \|\| runBeatAhead\(r, now\)\);/.test(pendC8) && /const isLive = useCallback\(\(r: KeptBatchRun\) => runGoingNow\(r, now\), \[now\]\);/.test(pendC8));
  const L = g.FAMILY_PAYMENT_LEFT_RUN;
  ok("words by life: while it goes, 'not sent yet' and 'on its way now'; the cut-run words only once it has ended",
    L.liveState.queued === "Not sent yet: the run will send it unless it is stopped." && L.liveState.sending === "On its way now: its answer is added here."
      && /const going = live && \(f\.state === "sending" \|\| \(f\.state === "queued" && !\(liveHere && pending\.liveRunStopping\)\)\);/.test(pendC8));
  ok("  this tab's own run told to stop (its dialog closed) sends no family it has not reached: those take the ended words at once",
    /const liveRunStoppingNow = \(\) => currentBatchRun\(\)\?\.stopping === true;/.test(pendC8) && /liveRunStopping,/.test(pendC8));
  ok("  an ended run's queued family says the RUN recorded nothing for it (something else may have since), never 'nothing was recorded'",
    L.state.queued === "Not sent: the run stopped before this family. The run recorded nothing for it." && !/Nothing was recorded for it/.test(L.state.queued));
  ok("  the intro says every family holds while the run goes, only the sent ones once it has ended",
    /While it goes, every family in it holds Record/.test(L.intro("November 2026", "14:52", false, "elsewhere")) && /While it goes/.test(L.intro("November 2026", "14:52", false, "here"))
      && !/While it goes/.test(L.intro("November 2026", "14:52", false, "ended")) && /Each family it sent holds Record/.test(L.intro("November 2026", "14:52", false)));
  eq("  every new sentence has its Vietnamese draft", [Object.keys(g.FAMILY_PAYMENT_LEFT_RUN_VI.liveState).sort().join(","), typeof g.FAMILY_PAYMENT_PENDING_VI.holdsRecordRunGoing, typeof g.FAMILY_PAYMENT_PENDING_VI.holdsRecordRunRecorded],
    ["queued,sending", "function", "function"]);
  ok("  the held family's sentence names the live run truly", /still going in this browser has this family in it and no answer for it yet/.test(g.FAMILY_PAYMENT_PENDING.holdsRecordRunGoing("Gia đình Trần", "November 2026")));
}

console.log("\n43. Batch checks the holds before EACH family it sends, and stops when its page was paused (R11 Major 1)");
{
  const RUN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const OTHER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const FAM_C = "33333333-3333-4333-8333-333333333333";
  const km = g.keptMeanwhile;
  const entry = (familyId, sentAt = T0) => ({ ...g.inFlightEntry(bodyOf({ familyId }), "none", sentAt, ADMIN_B) });
  eq("keptMeanwhile: a payment kept in flight for the family and month (any admin) holds it; another family's does not",
    [km([entry(FAM_C)], [], RUN, FAM_C, "2026-11", T0 + MIN), km([entry(FAM_B)], [], RUN, FAM_C, "2026-11", T0 + MIN), km([entry(FAM_C)], [], RUN, FAM_C, "2026-10", T0 + MIN)], [true, false, false]);
  eq("  an expired entry (over 3 days) does not", km([entry(FAM_C, T0)], [], RUN, FAM_C, "2026-11", T0 + 3 * DAY + 1000), false);
  const own = { runId: RUN, userId: ADMIN_A, month: "2026-11", startedAt: T0, aliveAt: T0, families: [{ familyId: FAM_C, amount: 1, state: "queued" }] };
  const other = { ...own, runId: OTHER };
  eq("  another run still going that has the family holds it; the asking run's own record never does",
    [km([], [own, other], RUN, FAM_C, "2026-11", T0 + MIN), km([], [own], RUN, FAM_C, "2026-11", T0 + MIN)], [true, false]);
  eq("  an ended run's queued family does not; this tab's own hold does",
    [km([], [{ ...other, endedAt: T0 }], RUN, FAM_C, "2026-11", T0 + MIN), km([], [], RUN, FAM_C, "2026-11", T0 + MIN, g.holdFamily(new Set(), FAM_C, "2026-11"))], [false, true]);

  // The run, as the dialog runs it: tab B starts a payment for C while tab A's run is on B.
  const s = fakeStorage();
  const sent = [];
  const left = [];
  const out = await g.runInOrder([FAM_A, FAM_B, FAM_C], async (fam) => {
    if (km(g.readAllInFlight(s), g.readBatchRuns(s, T0), RUN, fam, "2026-11", T0 + MIN)) { left.push(fam); return; }
    g.rememberInFlight(s, bodyOf({ familyId: fam, idempotencyKey: fam === FAM_A ? K1 : K2 }), "batch-default", T0, ADMIN_A);
    sent.push(fam);
    if (fam === FAM_B) g.rememberInFlight(s, bodyOf({ familyId: FAM_C, idempotencyKey: K3 }), "none", T0 + 30_000, ADMIN_B); // tab B presses Record for C
    g.forgetInFlight(s, fam === FAM_A ? K1 : K2, T0); // tab A's own answers
  }, () => false);
  eq("tab B recorded C by hand while the run was on B: the run sends A and B, and leaves C out", [sent, left, out.done], [[FAM_A, FAM_B], [FAM_C], 3]);
  {
    // The left-out family's line in the run's record: "refused" (this run provably wrote nothing), so no other tab reads
    // it as about to be sent; what holds it is the other payment, listed in its own right.
    const s2 = fakeStorage();
    g.keepBatchRun(s2, g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_C, amount: 1 }], T0), T0);
    g.markBatchRunFamily(s2, RUN, FAM_C, "refused", T0 + MIN);
    eq("  its line says refused and holds nothing by itself, even while the run goes", [g.readBatchRuns(s2, T0)[0].families[0].state, g.familiesHeldByRuns(g.readBatchRuns(s2, T0), [FAM_C], "2026-11", T0 + MIN), g.runHoldOf(g.readBatchRuns(s2, T0), FAM_C, "2026-11", T0 + MIN)], ["refused", [], null]);
  }

  const run = batchC8.slice(batchC8.indexOf("const processAllPayments"), batchC8.indexOf("const retryUnclear"));
  // C9 (changed on purpose, R12-FINANCE Minors 1, 2, 6): the step is per planned family (`p`), and its stop also asks
  // whether the run's own record was cleared.
  const step = run.slice(run.indexOf("await runInOrder(toProcess"), run.indexOf("}, () => stop.stopped || runLapsed() || cleared);"));
  ok("the dialog asks keptMeanwhile at the start of EACH family, before the payment is kept or sent",
    step.length > 0
      && /if \(keptMeanwhile\(readAllInFlight\(inFlightStorage\(\)\), readBatchRuns\(runStore, checkedAt\), runId, family\.familyId, runMonth, checkedAt, readGuard\(sessionGuardStorage\(\)\)\)\) \{/.test(step)
      && step.indexOf("keptMeanwhile(") < step.indexOf("rememberInFlight(") && step.indexOf("keptMeanwhile(") < step.indexOf("sendSmartFamilyPayment(body)"));
  // C9 (changed on purpose, R12-FINANCE Minor 2): a family left out is listed with the results that need checking
  // (leftOut, its own rows with the Recorded link), no longer appended to the configured skips at the bottom.
  ok("  a family left out sends nothing and is listed with why (never in silence), and no Seal then",
    /const leaveOut = \(reason: string\) => \{\s*beat\(\);\s*markBatchRunFamily\(runStore, runId, family\.familyId, "refused", Date\.now\(\)\);\s*leftMid\.push\(\{ familyId: family\.familyId, familyName: family\.familyName, amount, reason \}\);\s*counted\(\);\s*\};/.test(step)
      && /leaveOut\(FAMILY_BATCH_RUN\.keptMidRunRow\);\s*return;/.test(step)
      && /const reached = new Set\(\[\.\.\.newResults\.map\(\(r\) => r\.familyId\), \.\.\.leftMid\.map\(\(s\) => s\.familyId\)\]\);/.test(run)
      && /const allLeftOut: LeftOutFamily\[\] = again \? \[\.\.\.leftOut, \.\.\.leftMid\] : leftMid;/.test(run) && /setLeftOut\(allLeftOut\);/.test(run)
      && /!stoppedEarly && allLeftOut\.length === 0 && /.test(batchC8) && !/skippedMid/.test(batchC8));
  ok("  its words", /^A payment for it was started elsewhere while this run went/.test(copyC8.match(/keptMidRunRow: "([^"]*)"/)?.[1] ?? "")
    && /keptMidRunRow: "Trong khi/.test(copyC8) && !/keptMidRun:/.test(copyC8));

  // A paused page.
  ok("runHeartbeatLapsed: 15 s short of the 2 minutes other tabs wait (never after them); a bad clock counts as lapsed",
    g.RUN_LAPSE_MS === g.BATCH_RUN_ALIVE_MS - 15_000 && !g.runHeartbeatLapsed(T0, T0 + g.RUN_LAPSE_MS) && g.runHeartbeatLapsed(T0, T0 + g.RUN_LAPSE_MS + 1)
      && g.runHeartbeatLapsed(Number.NaN, T0));
  ok("the run stops before its next family once lapsed, and stops saying it goes",
    /\}, \(\) => stop\.stopped \|\| runLapsed\(\) \|\| cleared\);/.test(run) && /beat\(\);\s*if \(!lapsed\) touchBatchRun\(runStore, runId, lastBeat\);/.test(run)
      && (step.match(/beat\(\);/g) || []).length === 4);
  // C9 (changed on purpose, R12-FINANCE Minors 2 and 6): the paused (and the cleared) ones are listed with the results that
  // need checking (another tab may have recorded them); one stopped by closing the dialog stays "not reached".
  ok("  keeps its record (ended) instead of forgetting it, and says why for the families not sent",
    /if \(ranToEnd && !stop\.stopped && !lapsed && !cleared\) forgetBatchRun/.test(run)
      && /const why = cleared \? FAMILY_BATCH_RUN\.clearedMidRunRow : lapsed && !stop\.stopped \? FAMILY_BATCH_RUN\.pausedMidRunRow : null;/.test(run)
      && /if \(why\) \{\s*leftMid\.push\(/.test(run)
      && /pausedMidRunRow: "Trang này/.test(copyC8));
}

console.log("\n44. A payment forgotten in another tab is never sent again from a stale one (R11 Major 2)");
{
  const s = fakeStorage();
  // Tab A sends; no answer; its dialog stays open with Retry.
  const keptA = g.rememberInFlight(s, bodyOf(), "none", T0, ADMIN_A) !== null;
  eq("still kept: the resend may go (any case of the key)", [g.isKeptInFlight(s, K1), g.isKeptInFlight(s, K1.toUpperCase()), g.forgottenSinceSent(s, K1, keptA)], [true, true, false]);
  // Tab B (another admin) checks Recorded 15 minutes later and forgets it; then records the family with a new amount.
  ok("  tab B may forget it once no send can be on its way", g.mayForgetInFlight(g.readAllInFlight(s)[0], "not-confirmed", ADMIN_B, T0 + 15 * MIN));
  g.forgetInFlight(s, K1, T0 + 15 * MIN);
  eq("tab A's Retry, after: refused (the key is no longer kept)", g.forgottenSinceSent(s, K1, keptA), true);
  eq("  a payment never kept (storage refused at the send) keeps today's behaviour: not refused here", g.forgottenSinceSent(s, K1, false), false);
  eq("  an empty key, refused storage, no storage: kept=false never refuses; kept=true refuses (nothing can be confirmed)",
    [g.isKeptInFlight(s, ""), g.isKeptInFlight(fakeStorage({}, true), K1), g.isKeptInFlight(null, K1), g.forgottenSinceSent(null, K1, false), g.forgottenSinceSent(null, K1, true)], [false, false, false, false, true]);
  // touchInFlight on a forgotten key writes nothing back.
  g.touchInFlight(s, K1, T0 + 16 * MIN);
  eq("  touching a forgotten key does not bring it back", g.readAllInFlight(s).length, 0);

  const sendAgain = pendC8.slice(pendC8.indexOf("const sendAgain = useCallback"), pendC8.indexOf("const pendingFor = useCallback"));
  // C9 (changed on purpose, R12-FINANCE Minor 5): the toast (no link under it) says to check Recorded once, for the month.
  ok("the panel's Send again: touch, then read the store; gone = nothing sent, the item 'gone', the sentence",
    /touchInFlight\(inFlightStorage\(\), entry\.key, resentAt\);\s*(?:\/\/[^\n]*\n\s*)*if \(forgottenSinceSent\(inFlightStorage\(\), entry\.key, true\)\) \{\s*busyKeys\.current\.delete\(key\);\s*patch\(key, \{ state: "gone", note: null \}\);\s*(?:\/\/[^\n]*\n\s*)*toast\.warning\(FAMILY_PAYMENT_PENDING\.forgottenElsewhereToast\(label\)\);\s*return;\s*\}/.test(sendAgain)
      && sendAgain.indexOf("forgottenSinceSent(") < sendAgain.indexOf("latest.current.send("));
  ok("  a 'gone' payment offers no Send again and no forget, only Recorded payments; it still holds Record",
    /const canForget = !busy && !done && !gone && pending\.mayForget\(it\);/.test(pendC8) && /\(item\.state === "gone" \? false : mayForgetInFlight\(/.test(pendC8)
      && /gone\s*\? \[FAMILY_PAYMENT_PENDING\.forgottenElsewhere\]/.test(pendC8)
      && /const settled = \(s: ItemState\) => s === "recorded" \|\| s === "deleted";/.test(pendC8));
  ok("  a forget in another tab marks it 'gone' on its own (a storage listener for the in-flight store), and a lookup about a key no longer kept too",
    /if \(event\.key === null \|\| event\.key === FAMILY_PAYMENT_IN_FLIGHT_STORE\) markGone\(\);/.test(pendC8)
      && /const state: ItemState = !settled\(answer\) && forgottenSinceSent\(inFlightStorage\(\), entry\.key, true\) \? "gone" : answer;/.test(pendC8));

  const retry = singleC8.slice(singleC8.indexOf("const handleRetry = async"), singleC8.indexOf("const resetForm = "));
  // C9 (changed on purpose, R12-FINANCE Minor 4): the lookup is lookupWithPace(key).
  ok("Record a family payment's Retry: refused before the lookup and again just before the send, when the payment was kept and is no longer",
    (retry.match(/if \(forgottenSinceSent\(inFlightStorage\(\), key, attempt\.kept\)\) \{ refuseForgotten\(\); return; \}/g) || []).length === 2
      && retry.indexOf("lookupWithPace(key)") > 0
      && retry.indexOf("forgottenSinceSent(") < retry.indexOf("lookupWithPace(key)")
      && retry.lastIndexOf("forgottenSinceSent(") < retry.indexOf("sendSmartFamilyPayment(attempt.body)"));
  // C9 (changed on purpose, R12-FINANCE Minor 5): marked `gone`, so the held box says it once with the link (no heldHow);
  // the toast, with no link, says to check Recorded once.
  ok("  the refusal: Retry goes, this tab's hold stays (no releaseHold, no forget), the sentence is said",
    /const refuseForgotten = \(\) => \{\s*setUnclear\(null\);\s*setSubmitError\(\{ message: FAMILY_PAYMENT_PENDING\.forgottenElsewhere, month: attempt\.month, outcome: "unknown", gone: true \}\);\s*toast\.warning\(FAMILY_PAYMENT_PENDING\.forgottenElsewhereToast\(label\)\);\s*\};/.test(retry));
  const bRetry = batchC8.slice(batchC8.indexOf("const retryUnclear = async"), batchC8.indexOf("const handleClose = "));
  ok("Batch's Retry: the forgotten ones are found before the lookup, and each again just before its own send",
    /const pendingResults = waiting\.filter\(\(r\) => \{\s*if \(!forgotten\(r\.familyId\)\) return true;/.test(bRetry)
      && /if \(forgotten\(r\.familyId\)\) \{\s*goneIds\.push\(r\.familyId\);\s*continue;\s*\}/.test(bRetry)
      && bRetry.indexOf("const pendingResults = waiting.filter") < bRetry.indexOf("retryKeyLookup(firstKey)"));
  ok("  kept-at-send is the run's own (rememberInFlight answered), apart from the body that is sent",
    /const keptAtSend = rememberInFlight\(inFlightStorage\(\), body, [^;]*\) !== null;\s*if \(keptAtSend\) keptSent\.add\(family\.familyId\);/.test(batchC8)
      // C9 (changed on purpose): the body is made in newBody (`const body: BatchBody = {`).
      && /unclearKept\.has\(familyId\)/.test(bRetry) && batchC8.indexOf("const body: BatchBody = {") > 0
      && !/kept:/.test(batchC8.slice(batchC8.indexOf("const body: BatchBody = {"), batchC8.indexOf("idempotencyKey: newRetryKey(),"))));
  // C9 (changed on purpose, R12-FINANCE Minor 5): the line is marked gone and says what happened once (with the Recorded
  // link under it); the toast, with no link, says to check Recorded once.
  ok("  a refused family's Retry goes and its hold stays (no releaseHolds for it), its line says why",
    /setResults\(\(prev\) => prev\.map\(\(r\) => \(ids\.includes\(r\.familyId\) \? \{ \.\.\.r, gone: true \} : r\)\)\);/.test(bRetry)
      && /toast\.warning\(FAMILY_PAYMENT_PENDING\.forgottenElsewhereToast\(label\)\);/.test(bRetry)
      && !/releaseHolds\(goneIds/.test(bRetry) && /dropGone\(goneIds\);/.test(bRetry));
  // C9 (R12-FINANCE Minor 5, CHANGED ON PURPOSE): the sentence says what happened only; the Recorded link under it is the
  // one "check Recorded" (it said "look in Recorded payments before sending it again" beside that link).
  ok("the sentence, and its Vietnamese draft",
    g.FAMILY_PAYMENT_PENDING.forgottenElsewhere === "Another tab checked and forgot this payment, so it was not sent again."
      && typeof g.FAMILY_PAYMENT_PENDING_VI.forgottenElsewhere === "string");
  ok("what is sent is unchanged: the same seven fields and the key, never 'kept'",
    !/kept:/.test(singleC8.slice(singleC8.indexOf("const payload = {"), singleC8.indexOf("idempotencyKey: newRetryKey(),"))));
}

console.log("\n45. One filled Recorded link per month; Batch's reasons by cause (R11 Minors 4 and 7)");
{
  ok("the panel: the first Recorded link drawn for a month is filled, every later one for it an outline",
    /const firstLinkOf = new Map<string, string>\(\);/.test(pendC8) && /firstOfMonth=\{firstLinkOf\.get\(it\.entry\.month\) === it\.entry\.key\}/.test(pendC8)
      && /firstOfMonth=\{firstLinkOf\.get\(run\.month\) === run\.runId\}/.test(pendC8)
      && (pendC8.match(/\|\| !firstOfMonth;/g) || []).length === 2);
  ok("Batch: one 'Record is off:' lead and one line per cause (the button says 'Record is off', the lines do not)",
    /<p className="font-medium text-hec-warn">\{FAMILY_BATCH_RUN\.recordOffLead\}<\/p>/.test(batchC8)
      && !/"Record is off: /.test(copyC8.slice(copyC8.indexOf("recordOffHeld:"), copyC8.indexOf("recordReading:"))));
  ok("  a family a run recorded is named apart: check Recorded (R11 Minor 7); one a live run has, apart too",
    /FAMILY_BATCH_RUN\.recordOffRecordedByRun\(recordedByRunNames, recordedByRunList\.length, monthLabel\)/.test(batchC8)
      && /FAMILY_BATCH_RUN\.recordOffRunElsewhere\(goingRunNames, goingRunList\.length, monthLabel\)/.test(batchC8)
      && /"was" : "were"\} recorded by the run listed at the top of this dialog: check Recorded payments for \$\{month\}/.test(copyC8));
  ok("  and the dialogs' held sentence for it", /recorded a payment for it, and its results were not seen\. Check Recorded payments for November 2026/.test(g.FAMILY_PAYMENT_PENDING.holdsRecordRunRecorded("X", "November 2026")));
  const close = read("src/components/admin/CloseMonthDialog.tsx");
  ok("the Close dialog: no bold 'to be saved' figure while closing is unavailable (R11 Minor 3)",
    /closeBlocked \? \(/.test(close) && /CLOSE_DIALOG_WORDS\.toBeSavedBlocked/.test(close));
}

console.log("\n46. Every state R11 could not see has an address of its own (R11 Minor 8)");
{
  const fixture = read("preview/visual-ux/screens/c4fin.ts");
  ok("&press=record alone: the Nguyễn family, the month confirmed and the first payment's 429 are implied",
    // C10 (changed on purpose): &balance=moved (with &open=family) picks Trần and confirms the month too.
    /const familyKey = param\("family"\) \?\? \(pressRecord \|\| param\("read"\) \? "nguyen" : balanceMovesHere \? "tran" : null\);/.test(fixture)
      && /if \(param\("confirm"\) === "1" \|\| pressRecord \|\| balanceMovesHere\) steps\.push\(\.\.\.confirmMonth\(m\)\);/.test(fixture)
      && /const payLimitMode = param\("paylimit"\) \?\? \(param\("press"\) === "record" && !answerNone \? "1" : null\);/.test(fixture));
  ok("  the family's name is in the field before anything else is pressed", /words\(el\) === familyWords \? el : null/.test(fixture));
  // C9 (changed on purpose): &balance=moved goes to Results too.
  ok("&open=batch with &paylimit=hard, &answer=none or &midrun=1 goes to Results; &echo=1 to Configure, the echo in view",
    /\?\? \(param\("paylimit"\) === "hard" \|\| param\("answer"\) === "none" \|\| param\("midrun"\) === "1" \|\| param\("balance"\) === "moved" \? "results" : param\("echo"\) === "1" \? "configure" : null\);/.test(fixture)
      && /scrollIntoView\(\{ block: "center" \}\)/.test(fixture));
  ok("&leftrun=going stays live (the other tab's heartbeat, heard as a storage event); &family=tran picks Gia đình Trần",
    /touchBatchRun\(store, LEFT_RUN_ID, Date\.now\(\)\);/.test(fixture) && /new StorageEvent\("storage", \{ key: FAMILY_PAYMENT_BATCH_RUN_STORE \}\)/.test(fixture)
      && /tran: "Gia đình Trần"/.test(fixture));
  ok("&forgotten=1: another tab forgets the payment (written without telling this tab) just before Send again or Retry is pressed",
    /const forgetInAnotherTab = \(el: HTMLElement\) => \{\s*writeInFlight\(inFlightStorage\(\), \[\]\);\s*el\.click\(\);\s*\};/.test(fixture));
  ok("&midrun=1: another tab's payment for Trần is kept while the run sends its first family", /familyId: "fam-c4-tran", month: MONTH_B, amount: 1_300_000/.test(fixture));
  ok("Batch's dialog says its step (data-step), for a capture that waits for Results", /data-step=\{step\}/.test(batchC8));
}

// ---------------------------------------------------------------------------------------------
// C9 (R12-FINANCE): no Majors; the Minors, money first.
const pendC9 = read("src/components/admin/PendingFamilyPayments.tsx");
const singleC9 = read("src/components/admin/SmartFamilyPaymentModal.tsx");
const batchC9 = read("src/components/admin/BatchFamilyPaymentModal.tsx");
const copyC9 = read("src/lib/copy/finance.ts");
const brC9Src = read("src/lib/familyBalanceRead.ts");
const tmpBrC9 = resolve(tmpdir(), `familyBalanceRead.c9.${process.pid}.mjs`);
writeFileSync(tmpBrC9, (await transform(brC9Src, { loader: "ts", format: "esm" })).code);
const br = await import(pathToFileURL(tmpBrC9).href);
const tmpCopyC9 = resolve(tmpdir(), `copyFinance.c9.${process.pid}.mjs`);
writeFileSync(tmpCopyC9, (await transform(copyC9, { loader: "ts", format: "esm" })).code);
const fc = await import(pathToFileURL(tmpCopyC9).href);

console.log("\n47. Batch reads each family's balance again just before sending it, and holds one whose balance moved (R12 Minor 7)");
{
  const ok1 = (debt, credit = 0) => ({ ok: true, debt, credit, baseAmount: null, totalDiscount: null, totalAmount: null, discounts: [] });
  const fail1 = { ok: false, reason: "error", detail: null };
  const A = "stu-a", B = "stu-b", C = "stu-c";
  const shown = [{ id: A, read: ok1(1_600_000) }, { id: B, read: ok1(1_000_000) }];
  const since = br.familyBalanceSince;
  ok("familyBalanceSince lives in the pure balance reader (imports nothing)", !/^\s*import\s/m.test(brC9Src) && typeof since === "function");
  eq("the same children, each with the same debt and credit (any order): same, the family goes as configured",
    since(shown, [{ id: B, read: ok1(1_000_000) }, { id: A, read: ok1(1_600_000) }]), { verdict: "same", was: 2_600_000, now: 2_600_000 });
  eq("another tab recorded 1.000.000 ₫ for it after Configure read it: changed (2.600.000 then, 1.600.000 now)",
    since(shown, [{ id: A, read: ok1(600_000) }, { id: B, read: ok1(1_000_000) }]), { verdict: "changed", was: 2_600_000, now: 1_600_000 });
  eq("  the family's total the same but a child's balance moved: changed", since(shown, [{ id: A, read: ok1(1_000_000) }, { id: B, read: ok1(1_600_000) }]).verdict, "changed");
  eq("  only a credit moved: changed", since(shown, [{ id: A, read: ok1(1_600_000, 200_000) }, { id: B, read: ok1(1_000_000) }]).verdict, "changed");
  eq("  a child more, or a child fewer: changed", [since(shown, [...shown, { id: C, read: ok1(0) }]).verdict, since(shown, [shown[0]]).verdict], ["changed", "changed"]);
  eq("  the children not read again, a balance failed or missing, nothing read: unread (nothing can be confirmed)",
    [since(shown, null), since(shown, [{ id: A, read: fail1 }, { id: B, read: ok1(1_000_000) }]).verdict, since(shown, [{ id: A, read: null }, { id: B, read: ok1(1_000_000) }]).verdict, since(shown, []).verdict],
    [{ verdict: "unread", was: 2_600_000, now: null }, "unread", "unread", "unread"]);
  eq("  Configure's own read not complete (such a family is never sent): unread", since([{ id: A, read: fail1 }], [{ id: A, read: ok1(1) }]).verdict, "unread");
  eq("  a child listed twice is never 'same'", since([...shown, shown[0]], [...shown, shown[0]]).verdict, "changed");

  // The run as the dialog runs it: tab B records 1.000.000 ₫ for Trần by hand AND sees "recorded" (no trace is left in this
  // browser) while tab A's run is on Phạm. Only Trần's balance, read again before its send, shows it.
  const balance = { pham: 1_000_000, tran: 2_600_000 };
  const shownOf = { pham: [{ id: "p", read: ok1(1_000_000) }], tran: [{ id: "t", read: ok1(2_600_000) }] };
  const sentRun = [], heldRun = [];
  await g.runInOrder(["pham", "tran"], async (fam) => {
    const fresh = [{ id: fam[0], read: ok1(balance[fam]) }];
    if (since(shownOf[fam], fresh).verdict !== "same") { heldRun.push(fam); return; }
    sentRun.push(fam);
    if (fam === "pham") balance.tran -= 1_000_000;
  }, () => false);
  eq("tab B's payment for Trần, recorded and answered while the run was on Phạm: the run sends Phạm and holds Trần (no stale 1.000.000 ₫ twice)",
    [sentRun, heldRun], [["pham"], ["tran"]]);

  const run = batchC9.slice(batchC9.indexOf("const runPayments = async"), batchC9.indexOf("const retryUnclear"));
  const step = run.slice(run.indexOf("await runInOrder(toProcess"), run.indexOf("}, () => stop.stopped || runLapsed() || cleared);"));
  const at = (s) => step.indexOf(s);
  ok("before EACH send: the balance read again, then the stop, the lapse and the run's own record, then the holds, then the balance, then the payment is kept and sent",
    at("const fresh = await readFamilyAgain(family.familyId, runMonth);") > 0
      && at("readFamilyAgain(") < at("if (stop.stopped || runLapsed())")
      && at("if (stop.stopped || runLapsed())") < at("runRecordGone(")
      && at("runRecordGone(") < at("keptMeanwhile(")
      && at("keptMeanwhile(") < at("familyBalanceSince(")
      && at("familyBalanceSince(") < at("rememberInFlight(")
      && at("rememberInFlight(") < at("sendSmartFamilyPayment(body)"));
  const between = step.slice(at("const fresh = await readFamilyAgain("), at('markBatchRunFamily(runStore, runId, family.familyId, "sending"'));
  ok("  nothing awaits between the read and the 'sending' mark but the read itself (C8's rule: no page frozen after the checks can send a family freed meanwhile)",
    between.length > 0 && (between.match(/\bawait\b/g) || []).length === 1);
  ok("  a family whose balance moved, or could not be read again, is left out with why: nothing sent, the amount never changed",
    /const since = familyBalanceSince\(family\.siblings, fresh\);\s*if \(since\.verdict !== "same"\) \{\s*leaveOut\(balanceChangeWords\(since\)\);\s*return;\s*\}/.test(step)
      && !/since\.now/.test(step) && !/fresh/.test(batchC9.slice(batchC9.indexOf("const newBody = "), batchC9.indexOf("// Process all payments"))));
  ok("  the read is the one Configure makes (its children, then calculate-tuition with the shared pause): no new call",
    /const children = await readChildren\(familyId\);\s*if \(!children\) return null;\s*const reads = await readChildBalances\(children\.map\(\(c\) => c\.id\), month, pauseRef\.current\);/.test(batchC9)
      && (batchC9.match(/functions\.invoke\(/g) || []).length === 1);
  ok("  its wait is shown and said while the run goes", /\{waitSeconds > 0 && \(\s*<p aria-hidden="true" className="max-w-prose text-center text-hec-small font-medium text-hec-warn">\{FAMILY_BALANCES\.waiting\(waitSeconds\)\}<\/p>/.test(batchC9)
    && /step === "configure" \|\| step === "processing" \? waitSaid : ""/.test(batchC9));
  const NB = String.fromCharCode(160);
  ok("its words: the figures then and now, never cut from ₫ (no-break space)",
    fc.FAMILY_BATCH_RUN.balanceChangedRow(`2.600.000${NB}₫`, `1.600.000${NB}₫`).startsWith(`Its balance changed after this list was read (2.600.000${NB}₫ then, 1.600.000${NB}₫ now), so this run sent nothing for it`));
  ok("  and what to do (open Batch again: it reads the balance as it is now); the moved and unread cases; Vietnamese drafts",
    /open Batch Payment again/.test(fc.FAMILY_BATCH_RUN.balanceChangedRow("a", "b")) && /open Batch Payment again/.test(fc.FAMILY_BATCH_RUN.balanceMovedRow)
      && /could not be read again/.test(fc.FAMILY_BATCH_RUN.balanceUnreadRow)
      && typeof fc.FAMILY_BATCH_RUN_VI.balanceChangedRow("a", "b") === "string" && typeof fc.FAMILY_BATCH_RUN_VI.balanceMovedRow === "string" && typeof fc.FAMILY_BATCH_RUN_VI.balanceUnreadRow === "string"
      && batchC9.includes('const nbspVND = (n: number) => formatVND(n).replace(" ", "\\u00A0");'));
  ok("  the running words say it", /Each family's balance is read again just before it is sent/.test(fc.FAMILY_BATCH_RUN.processing) && /được đọc lại ngay trước khi gửi/.test(fc.FAMILY_BATCH_RUN_VI.processing));
}

console.log("\n48. A run heartbeat dated too far ahead is not trusted, and still holds until someone checks (R12 Minor 6)");
{
  const RUN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const OTHER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const FAM_C = "33333333-3333-4333-8333-333333333333";
  const HOUR = 60 * MIN;
  const s = fakeStorage();
  // Written under a clock an hour ahead; the clock has since been put right, and the run's tab is gone.
  const r0 = { runId: RUN, userId: ADMIN_A, month: "2026-11", startedAt: T0 + HOUR - 5 * MIN, aliveAt: T0 + HOUR,
    families: [{ familyId: FAM_A, amount: 1, state: "recorded" }, { familyId: FAM_B, amount: 1, state: "sending", key: K1 }, { familyId: FAM_C, amount: 1, state: "queued" }] };
  g.keepBatchRun(s, r0, T0);
  const runs = () => g.readBatchRuns(s, T0);
  ok("the run is kept as written (a start dated ahead is not dropped)", runs().length === 1);
  eq("an hour ahead: not live, not going, 'ahead' (whether it is still going cannot be told)", [g.isLiveBatchRun(runs()[0], T0), g.runGoingNow(runs()[0], T0), g.runBeatAhead(runs()[0], T0)], [false, false, true]);
  eq("  every family it has not answered still holds Record, queued included (no hold is let go by the change)",
    g.familiesHeldByRuns(runs(), [FAM_A, FAM_B, FAM_C], "2026-11", T0), [FAM_A, FAM_B, FAM_C]);
  eq("  and says why: C 'unsure', B 'sent', A 'recorded'", [FAM_C, FAM_B, FAM_A].map((id) => g.runHoldOf(runs(), id, "2026-11", T0)), ["unsure", "sent", "recorded"]);
  eq("  another run's per-family check holds C too", g.keptMeanwhile([], runs(), OTHER, FAM_C, "2026-11", T0), true);
  eq("up to 2 minutes ahead (a clock nudged by seconds): live as before; past it: not",
    [g.isLiveBatchRun({ ...r0, aliveAt: T0 + 2 * MIN }, T0), g.runBeatAhead({ ...r0, aliveAt: T0 + 2 * MIN }, T0), g.isLiveBatchRun({ ...r0, aliveAt: T0 + 2 * MIN + 1 }, T0), g.runBeatAhead({ ...r0, aliveAt: T0 + 2 * MIN + 1 }, T0)],
    [true, false, false, true]);
  eq("  an ended run is never 'ahead': its queued family holds nothing", [g.runBeatAhead({ ...r0, endedAt: T0 }, T0), g.familiesHeldByRuns([{ ...r0, endedAt: T0 }], [FAM_C], "2026-11", T0)], [false, []]);
  eq("  as the clock catches up it reads live, then silent: C holds throughout until then", [T0 + 57 * MIN, T0 + 59 * MIN, T0 + 61 * MIN, T0 + 63 * MIN].map((t) => g.familiesHeldByRuns(runs(), [FAM_C], "2026-11", t).length), [1, 1, 1, 0]);
  // C9 (changed on purpose): before, a heartbeat an hour ahead read as live for the hour, so nothing could clear it.
  eq("'I have checked: clear this list' forgets it now (it is not live)", [g.forgetBatchRun(s, RUN, T0), g.readBatchRuns(s, T0).length], [true, 0]);
  g.keepBatchRun(s, r0, T0);
  g.forgetBatchRunsOfMonth(s, "2026-11", T0);
  eq("  so does the Recorded link for its month", g.readBatchRuns(s, T0).length, 0);
  // If it was in fact still going in a frozen tab: its record cleared elsewhere stops it before its next family.
  const s2 = fakeStorage();
  g.keepBatchRun(s2, g.newBatchRunRecord(RUN, ADMIN_A, "2026-11", [{ familyId: FAM_C, amount: 1 }], T0), T0);
  eq("runRecordGone: kept at the start and still there: no", g.runRecordGone(s2, RUN, true, T0), false);
  g.forgetBatchRun(s2, RUN, T0, true);
  eq("  cleared since: yes (it sends nothing more); never kept (storage refused at the start): no, as before; storage gone: yes",
    [g.runRecordGone(s2, RUN, true, T0), g.runRecordGone(s2, RUN, false, T0), g.runRecordGone(null, RUN, true, T0)], [true, false, true]);

  const L = g.FAMILY_PAYMENT_LEFT_RUN;
  const intro = L.intro("November 2026", "14:52", false, "unsure", "15:54");
  // C10 (changed on purpose, R13-FINANCE Minor 6): "Every family in it holds Record until Recorded ... is checked" was not
  // true: the families it has not sent are let go at its heartbeat + 2 minutes (above). The intro says when; the held
  // sentence no longer explains the clock a second time.
  ok("its words: whether it is going cannot be told; its families hold until Recorded is checked, the unsent ones until a time it names; Vietnamese drafts",
    /cannot be told/.test(intro) && /Its families hold Record until Recorded payments for November 2026 is checked; the ones it has not sent are let go at 15:54, when it is clearly over\./.test(intro)
      && !/Every family in it holds Record until/.test(intro) && /2 minutes after the time it last wrote/.test(L.intro("November 2026", "14:52", false, "unsure"))
      && !/still going in another tab/.test(intro) && /holds Record/.test(L.unsureState.queued)
      && typeof g.FAMILY_PAYMENT_LEFT_RUN_VI.unsureState.queued === "string" && /ồng hồ của máy tính này/.test(g.FAMILY_PAYMENT_LEFT_RUN_VI.intro("x", "y", false, "unsure", "15:54"))
      && /lúc 15:54/.test(g.FAMILY_PAYMENT_LEFT_RUN_VI.intro("x", "y", false, "unsure", "15:54"))
      && /may still send it/.test(g.FAMILY_PAYMENT_PENDING.holdsRecordRunUnsure("Gia đình Trần", "November 2026"))
      && !/clock/.test(g.FAMILY_PAYMENT_PENDING.holdsRecordRunUnsure("Gia đình Trần", "November 2026")) && typeof g.FAMILY_PAYMENT_PENDING_VI.holdsRecordRunUnsure === "function");
  ok("  the panel names that time: the heartbeat + BATCH_RUN_ALIVE_MS, only for an unsure run",
    /const over = unsure && typeof run\.aliveAt === "number" \? sentTime\(run\.aliveAt \+ BATCH_RUN_ALIVE_MS\) \?\? undefined : undefined;/.test(pendC9));
  ok("  the other lives' words are as they were", L.intro("November 2026", "14:52", false, "ended") === "Started at 14:52 for November 2026. The dialog was closed or left before it showed what each payment came to. Each family it sent holds Record until Recorded payments for November 2026 is checked.");
  ok("the panel: the 'unsure' life and its families' words, its clear offered (not live), the held sentence by kind, its clock moving on",
    /const unsure = !live && pending\.isUnsure\(run\);/.test(pendC9) && /\{!live && \(/.test(pendC9)
      && /const isUnsure = useCallback\(\(r: KeptBatchRun\) => !runGoingNow\(r, now\) && runBeatAhead\(r, now\), \[now\]\);/.test(pendC9)
      && /byRun === "unsure" \? \{ kind: "batch-run-unsure", at: "" \}/.test(pendC9) && /case "batch-run-unsure": return FAMILY_PAYMENT_PENDING\.holdsRecordRunUnsure\(family, month\);/.test(pendC9));
  ok("Batch: the run stops before its next family once its own record was cleared, read right before each send",
    /const runKeptAtStart = readBatchRuns\(runStore, startedAt\)\.some\(\(r\) => r\.runId === runId\);/.test(batchC9)
      && /if \(runRecordGone\(runStore, runId, runKeptAtStart, Date\.now\(\)\)\) \{ cleared = true; halted = true; return; \}/.test(batchC9)
      && /const why = cleared \? FAMILY_BATCH_RUN\.clearedMidRunRow/.test(batchC9) && typeof fc.FAMILY_BATCH_RUN_VI.clearedMidRunRow === "string");
}

console.log("\n49. A Retry's key lookup asked to wait is paced and reads as a wait, never 'could not be confirmed' (R12 Minor 4)");
{
  const keyed = (o = {}) => ({ keyed: true, retryKey: K1, ...o });
  const la = g.afterLookupAnswer;
  eq("afterLookupAnswer: a 429 (no key in its body) after every wait -> wait", la({ error: "Rate limit exceeded. Please try again later.", retryAfter: 20 }, K1, 429), "wait");
  eq("  no status, a 503, an older deploy's 400 -> not-confirmed, as before", [la(null, K1, null), la(null, K1, 503), la({ error: "[{\"code\":1}]" }, K1, 400)], ["not-confirmed", "not-confirmed", "not-confirmed"]);
  eq("  a body that confirms the key decides, whatever the status", [la(keyed({ recorded: false }), K1, 429), la(keyed({ deleted: true }), K1, 429), la(keyed(), K1, null)], ["send", "deleted", "send"]);
  const R = g.FAMILY_PAYMENT_RETRY;
  ok("its words: a wait with the server's time, nothing sent again; never 'could not be confirmed'; Vietnamese drafts",
    /asked to wait 20 s/.test(R.lookupWait(20)) && /Nothing was sent again/.test(R.lookupWait(20)) && !/could not be confirmed|not recorded|fail/i.test(R.lookupWait(20))
      && /Waiting 12 s before asking the server again/.test(R.lookupWaiting(12)) && typeof R.lookupWaitStarted === "string" && typeof R.lookupWaitEnded === "string"
      && typeof g.FAMILY_PAYMENT_RETRY_VI.lookupWait(20) === "string" && typeof g.FAMILY_PAYMENT_RETRY_VI.lookupWaiting(3) === "string");
  const bRetry = batchC9.slice(batchC9.indexOf("const retryUnclear = async"), batchC9.indexOf("const handleClose = "));
  ok("Batch's Retry: its stop flag set before the lookup (a closed dialog ends the wait, sending nothing), the wait amber with the server's time",
    bRetry.indexOf("runStop.current = stop;") > 0 && bRetry.indexOf("runStop.current = stop;") < bRetry.indexOf("retryKeyLookup(firstKey)")
      // C10 (changed on purpose, R13-FINANCE Minor 5): with until when (the note counts down to "You can retry now").
      && /const seconds = retryAfterSeconds\(429, lookup\) \?\? 30;\s*setRetryNote\(FAMILY_PAYMENT_RETRY\.lookupWait\(seconds\)\);\s*setRetryNoteUntil\(Date\.now\(\) \+ seconds \* 1000\);/.test(bRetry)
      && /payWait\.asking \? FAMILY_PAYMENT_RETRY\.lookupWaiting\(payWaitSeconds\)/.test(batchC9)
      && /payWaitAsking\.current \? FAMILY_PAYMENT_RETRY\.lookupWaitStarted/.test(batchC9));
  const sRetry = singleC9.slice(singleC9.indexOf("const handleRetry = async"), singleC9.indexOf("const resetForm = "));
  ok("Record a family payment's Retry: the same; the wait shown in the held box and said once",
    // C10 (changed on purpose, R13-FINANCE Minor 5): with until when (the held box counts down to "You can retry now").
    /const seconds = retryAfterSeconds\(429, lookup\) \?\? 30;\s*const words = FAMILY_PAYMENT_RETRY\.lookupWait\(seconds\);\s*setSubmitError\(\{ message: words, month: attempt\.month, outcome: "unknown", until: Date\.now\(\) \+ seconds \* 1000 \}\);\s*toast\.warning\(`\$\{words\} \$\{FAMILY_PAYMENT_RETRY\.retryIn\(seconds\)\}`\);\s*return;/.test(sRetry)
      && /FAMILY_PAYMENT_RETRY\.lookupWaiting\(lookupWaitSeconds\)/.test(singleC9) && /<p role="status" className="sr-only">\{lookupWaitSaid\}<\/p>/.test(singleC9));
  ok("  a wait keeps the hold, the key and Retry (no releaseHold, no forget, no setUnclear(null) on that path)",
    !/releaseHold|forgetInFlight|setUnclear\(null\)/.test(sRetry.slice(sRetry.indexOf('if (step === "wait")'), sRetry.indexOf('if (step === "not-confirmed")'))));
}

console.log("\n50. After a rate limit, Results say 'not recorded yet' in amber and can send the waiting again with the same keys (R12 Minor 1)");
{
  eq("waitSentence: the limiter's raw sentence becomes front-desk words", g.waitSentence("Rate limit exceeded. Please try again later."), "Too many payments in a minute: nothing was recorded for it.");
  eq("  no sentence: the same", g.waitSentence(""), g.FAMILY_PAYMENT_WAIT_WHY);
  eq("  calculate-tuition's own wait, passed on: the function's words, its month in words",
    g.waitSentence("The balance of 1 of the family's 2 children for 2026-11 is still being calculated. Nothing was recorded; try again in a minute."),
    "The balance of 1 of the family's 2 children for November 2026 is still being calculated. Nothing was recorded; try again in a minute.");
  ok("  a Vietnamese draft", typeof g.FAMILY_PAYMENT_WAIT_WHY_VI === "string");
  ok("Results count a wait as a wait (its own amber tile), never in the red 'Not recorded'",
    /const waitCount = results\.filter\(r => r\.outcome === "refused" && r\.wait === true\)\.length;/.test(batchC9) && /const refusedCount = results\.filter\(r => r\.outcome === "refused" && !r\.wait\)\.length;/.test(batchC9));
  ok("  the waiting block: what happened, why none can be recorded twice, when they can go (the countdown not said each second)",
    // C10 (changed on purpose, R13-FINANCE Minor 5): the reason from the rows (waitWhy).
    /\{FAMILY_BATCH_RUN\.waitingLead\(waitCount\)\}/.test(batchC9) && /\{FAMILY_BATCH_RUN\.waitingHow\(waitCount, waitWhy\)\}/.test(batchC9)
      && /<span aria-hidden="true">\s*\{waitResendSeconds > 0 \? FAMILY_BATCH_RUN\.waitingIn\(waitResendSeconds, resendableCount\)/.test(batchC9)
      && /step === "results" && resendableCount > 0 \? waitResendSaid : ""/.test(batchC9));
  ok("  each waiting row: amber, a clock, front-desk words", /r\.outcome === "refused" && r\.wait \? \(\s*(?:\/\/[^\n]*\n\s*)*<Clock/.test(batchC9) && /r\.wait \? waitSentence\(r\.error\) : monthsInWords\(r\.error\)/.test(batchC9));
  ok("the footer offers to send the waiting again (the primary; Done the second choice), once the server's own time is over",
    // C10 (changed on purpose, R13-FINANCE Minor 3): Done is the outline beside Retry too.
    /variant=\{retryableCount > 0 \|\| resendableCount > 0 \? "outline" : "default"\}/.test(batchC9)
      && /onClick=\{\(\) => void sendWaitingAgain\(\)\}\s*disabled=\{processing \|\| retrying \|\| waitResendSeconds > 0\}/.test(batchC9)
      && /\{FAMILY_BATCH_RUN\.sendWaitingAgain\(resendableCount\)\}/.test(batchC9));
  const againSrc = batchC9.slice(batchC9.indexOf("const sendWaitingAgain = async"), batchC9.indexOf("const runPayments = async"));
  ok("  it sends exactly the bodies that went (same keys, same amounts), as a new kept run through the same start, per-family and balance checks",
    /\.filter\(\(r\) => r\.wait && waitSent\.has\(r\.familyId\)\)/.test(againSrc) && /return info && body \? \[\{ info, amount: body\.amount, body \}\] : \[\];/.test(againSrc)
      && /await runPayments\(plan, resultsMonth, true\);/.test(againSrc) && /const body: BatchBody = p\.body \?\? newBody\(family, amount\);/.test(batchC9));
  ok("  a payment is kept for it only when it was sent and the server asked to wait (nothing written), with the server's time",
    /if \(wait && sent\) \{\s*newWaits\.set\(family\.familyId, sent\);\s*waitsUntil = Math\.max\(waitsUntil, Date\.now\(\) \+ \(retryAfterSeconds\(429, e\?\.body \?\? null\) \?\? 30\) \* 1000\);\s*\}/.test(batchC9));
  ok("  sent again, the answers take the waiting lines' place; every other line, Retry's payments and the first run's skips stay",
    /const allResults: ProcessingResult\[\] = again\s*\? results\.flatMap/.test(batchC9) && /setUnclearSent\(\(prev\) => new Map\(\[\.\.\.prev, \.\.\.newUnclear\]\)\);/.test(batchC9)
      && /if \(!again\) setSkippedAtRun\(/.test(batchC9) && /toast\.warning\(FAMILY_BATCH_RUN\.waitingKeptFound\(/.test(batchC9));
  // The keys, with the guard's own store: the 429 settled its entry (a refusal: nothing written), and the resend keeps it again
  // under the SAME key, so the server records it at most once.
  const s = fakeStorage();
  const first = bodyOf({ idempotencyKey: K2 });
  g.rememberInFlight(s, first, "batch-default", T0, ADMIN_A);
  eq("a 429 is a refusal that settles the entry (nothing was written)", [g.readFamilyPaymentError({ status: 429, message: "Rate limit exceeded. Please try again later." }), g.settlesInFlight("refused")], ["refused", true]);
  g.forgetInFlight(s, K2, T0);
  g.rememberInFlight(s, first, "batch-default", T0 + MIN, ADMIN_A);
  eq("  sent again: kept again under the same key", g.readAllInFlight(s).map((e) => e.key), [K2]);
  eq("its words, with Vietnamese drafts", [fc.FAMILY_BATCH_RUN.sendWaitingAgain(1), fc.FAMILY_BATCH_RUN.sendWaitingAgain(3), fc.FAMILY_BATCH_RUN.waitingTile, typeof fc.FAMILY_BATCH_RUN_VI.sendWaitingAgain(3), typeof fc.FAMILY_BATCH_RUN_VI.waitingLead(3)],
    // C10 (changed on purpose, R13-FINANCE Minor 2): the wait tile says "Asked to wait" (beside the red "Not recorded").
    ["Send the waiting payment again", "Send the 3 waiting payments again", "Asked to wait", "string", "string"]);
  ok("  'not recorded yet', never a failure", /not recorded yet: the server asked to wait\./.test(fc.FAMILY_BATCH_RUN.waitingLead(3)) && /none can be recorded twice/.test(fc.FAMILY_BATCH_RUN.waitingHow(3)));
}

console.log("\n51. A family left out mid-run is listed with the results that need checking, with the Recorded link (R12 Minors 2 and 3)");
{
  const rows = batchC9.slice(batchC9.indexOf("{/* Per-family results */}"), batchC9.indexOf("{skippedAtRun.length > 0 && skippedList(skippedAtRun"));
  ok("its own row in the results list, before the configured skips: amber, 'Not sent by this run', why, the Recorded link",
    /\{leftOut\.map\(\(s\) => \(/.test(rows) && /\{FAMILY_BATCH_RUN\.notSentByRun\}/.test(rows) && /\{s\.reason\}/.test(rows)
      && /<TextLink to=\{recordedHref\(resultsMonth\)\} onClick=\{\(\) => checkRecorded\(resultsMonth\)\} arrow>\s*\{FAMILY_PAYMENT_HOLD\.link\(resultsMonthLabel\)\}\s*<span className="sr-only"> \(\{s\.familyName\}\)<\/span>/.test(rows));
  ok("  the configured skips' box takes no mid-run left-out any more (its intro, 'left out of Record', is true again)",
    !/skippedMid/.test(batchC9) && !/setSkippedAtRun\(\(prev\) => \[\.\.\.prev, \.\.\.leftMid\]\)/.test(batchC9));
  ok("  its words: the lead and each reason, with Vietnamese drafts",
    fc.FAMILY_BATCH_RUN.notSentByRun === "Not sent by this run." && typeof fc.FAMILY_BATCH_RUN_VI.notSentByRun === "string"
      && ["keptMidRunRow", "pausedMidRunRow", "clearedMidRunRow"].every((k) => typeof fc.FAMILY_BATCH_RUN[k] === "string" && typeof fc.FAMILY_BATCH_RUN_VI[k] === "string")
      && !("keptMidRun" in fc.FAMILY_BATCH_RUN) && !("pausedMidRun" in fc.FAMILY_BATCH_RUN));
  eq("Results: one sentence says what the run came to", fc.FAMILY_BATCH_RUN.resultsSaid({ recorded: 2, waiting: 0, refused: 0, noAnswer: 0, already: 0, leftOut: 1 }), "Results: 2 recorded, 1 not sent by this run.");
  ok("  said when Results are shown, and focus goes to the dialog's title (Record, which had it, is gone)",
    /if \(step === "results"\) warningFocus\.titleRef\.current\?\.focus\(\{ preventScroll: true \}\);/.test(batchC9)
      && /FAMILY_BATCH_RUN\.resultsSaid\(\{ recorded: successCount, waiting: waitCount, refused: refusedCount, noAnswer: noAnswerCount, already: alreadyCount, leftOut: leftOut\.length \}\)/.test(batchC9));
}

console.log("\n52. A payment forgotten in another tab says so once (R12 Minor 5)");
{
  const P = g.FAMILY_PAYMENT_PENDING;
  const recordedMentions = (t) => (t.match(/Recorded/g) || []).length;
  ok("the sentence says what happened: no 'check Recorded' (the link under it says that), no promise of a send",
    recordedMentions(P.forgottenElsewhere) === 0 && !/sending it again|before sending/.test(P.forgottenElsewhere));
  eq("  the toast (no link under it) says to check Recorded once", recordedMentions(P.forgottenElsewhereToast("November 2026")), 1);
  ok("  the short lead above a link says no 'check Recorded'",
    g.FAMILY_PAYMENT_UNKNOWN_LEAD === "No answer: it may have been recorded." && recordedMentions(g.FAMILY_PAYMENT_UNKNOWN_LEAD) === 0 && typeof g.FAMILY_PAYMENT_UNKNOWN_LEAD_VI === "string"
      && typeof P.forgottenElsewhere === "string" && typeof g.FAMILY_PAYMENT_PENDING_VI.forgottenElsewhereToast("x") === "string");
  ok("Batch's row once gone: the short lead, the sentence, the link (one 'check Recorded', not three)",
    /r\.outcome === "already" \? FAMILY_PAYMENT_OUTCOME\.already : r\.gone \? FAMILY_PAYMENT_UNKNOWN_LEAD : FAMILY_PAYMENT_OUTCOME\.unknown/.test(batchC9)
      && /\{r\.gone \? \(\s*<p className="text-hec-caption text-hec-ink-soft" data-batch-gone="">\{FAMILY_PAYMENT_PENDING\.forgottenElsewhere\}<\/p>/.test(batchC9));
  ok("Record a family payment's held box once gone: the outcome, the sentence, the link (no 'cannot be sent again ... until you have checked Recorded')",
    /const goneHere = submitError\?\.gone === true && submitError\.month === formData\.month;/.test(singleC9) && /\{goneHere \? null : \(/.test(singleC9));
  ok("the panel's gone item: the sentence, then its Recorded link; every toast of it says check Recorded once",
    /gone\s*\? \[FAMILY_PAYMENT_PENDING\.forgottenElsewhere\]/.test(pendC9) && /toast\.warning\(FAMILY_PAYMENT_PENDING\.forgottenElsewhereToast\(label\)\);/.test(pendC9)
      && !/toast\.warning\(FAMILY_PAYMENT_PENDING\.forgottenElsewhere\)/.test(pendC9 + singleC9 + batchC9));
}

console.log("\n53. Every state C9 changed has an address of its own");
{
  const fixture = read("preview/visual-ux/screens/c4fin.ts");
  ok("&press=record: the amber wait box is scrolled into view once it shows (R12: three rounds without it)",
    /document\.querySelector<HTMLElement>\("\[data-family-wait\]"\)/.test(fixture) && /data-family-wait=""/.test(singleC9));
  ok("&balance=moved: another tab records 500.000 ₫ for Trần with the run's first payment; Batch goes to Results",
    // C10 (changed on purpose): the same 500.000 ₫ also before Record a family payment's press (&open=family).
    /if \(balanceMoves\) balanceMoved = true;/.test(fixture) && /\(balanceMoved \|\| movedBeforeRecord\) && studentId === "stu-c4-tran-a" \? 500_000 : 0/.test(fixture));
  ok("&lookuplimit=1: every key lookup answers 429; with &answer=none Retry is pressed (both dialogs)",
    /if \(lookupLimit\) return \{ httpError: \[429,/.test(fixture) && (fixture.match(/what: "Retry \(its lookup is asked to wait\)"/g) || []).length === 2);
  ok("&leftrun=ahead: the kept run's heartbeat an hour ahead", /leftRun === "ahead" \? \{ aliveAt: Date\.now\(\) \+ 60 \* 60 \* 1000 \}/.test(fixture) && /leftRun === "ahead";/.test(fixture));
  ok("the screens carry the hooks the captures wait for", /data-batch-waiting=""/.test(batchC9) && /data-batch-left-out=""/.test(batchC9) && /data-batch-send-waiting=""/.test(batchC9)
    && /unsureHere \? `unsure-\$\{f\.state\}`/.test(pendC9));
}

// ---------------------------------------------------------------------------------------------
// C10 (R13-FINANCE): Major 1 (Record a family payment's stale-balance double) and the Minors, money first.
const singleC10 = read("src/components/admin/SmartFamilyPaymentModal.tsx");
const batchC10 = read("src/components/admin/BatchFamilyPaymentModal.tsx");
const copyC10 = read("src/lib/copy/finance.ts");
const tmpCopyC10 = resolve(tmpdir(), `copyFinance.c10.${process.pid}.mjs`);
writeFileSync(tmpCopyC10, (await transform(copyC10, { loader: "ts", format: "esm" })).code);
const fc10 = await import(pathToFileURL(tmpCopyC10).href);

// <c10-record-check> (pure over the dialog's text, so it can also be run against an older copy of the file)
function recordReadsBalanceAgain(src) {
  const submit = src.slice(src.indexOf("const handleSubmit = async"), src.indexOf("const showRecorded = "));
  const from = submit.indexOf("const fresh = await readFamilyAgain(selectedFamilyId, formData.month);");
  const to = submit.indexOf("const data = await sendSmartFamilyPayment(payload);");
  const between = from >= 0 && to > from ? submit.slice(from, to) : "";
  const at = (s) => between.indexOf(s);
  const branch = between.slice(Math.max(0, at('if (since.verdict !== "same") {')), Math.max(0, at("const payload = {")));
  const payload = submit.slice(submit.indexOf("const payload = {"), submit.indexOf("sent = payload;"));
  const reader = src.slice(src.indexOf("const readFamilyAgain = async"), src.indexOf("// Every child's balance read (C4)"));
  return [
    ["the family's balance is read again in the press, before the payment is kept and sent",
      from > 0 && to > from && at("rememberInFlight(inFlightStorage(), payload") > 0],
    ["  exactly ONE await from that read to the send: the read itself (no page frozen after the checks can send a family freed meanwhile)",
      between.length > 0 && (between.match(/\bawait\b/g) || []).length === 1],
    ["  in C8's order: the read, then the stop, then the holds (this tab's, a payment kept in flight, a run), then the balance, then kept and sent",
      at("if (!openNow.current) return;") > 0
        && at("if (!openNow.current) return;") < at("pressedRun !== balanceRun.current || formNow.current !== pressedForm")
        && at("pressedRun !== balanceRun.current") < at("isHeld(readGuard(sessionGuardStorage()), selectedFamilyId, formData.month)")
        && at("isHeld(readGuard(") < at("familiesWithKeptPayments(readShownInFlight(") && at("familiesWithKeptPayments(") < at("familiesHeldByRuns(readBatchRuns(")
        && at("familiesHeldByRuns(") < at("const since = familyBalanceSince(shown, fresh);")
        && at("const since = familyBalanceSince(shown, fresh);") < at("const payload = {") && at("const payload = {") < at("rememberInFlight(")],
    ["  anything but 'same' sends nothing: it returns before the payload, and never touches the amount, the form or the payment",
      /^if \(since\.verdict !== "same"\) \{[^]*return;\s*\}\s*$/.test(branch.trim()) && !/setFormData|rememberInFlight|sendSmartFamilyPayment|payload/.test(branch)
        && /setSiblings\(sortSiblings\(fresh\)\)/.test(branch)
        // C11 (changed on purpose, R14-FINANCE Major 1): the box also keeps which way it moved, by how much, and the amount pressed.
        && /setBalanceCheck\(\{ familyId: selectedFamilyId, month: formData\.month, verdict: since\.verdict === "unread" \? "unread" : "changed", was: since\.was, now: since\.now, way: move\?\.way \?\? null, by: move\?\.by \?\? null, amount: paymentAmount \}\);/.test(branch)],
    ["  the read never reaches what is sent ('fresh' and 'since' are not in the payload)", payload.length > 0 && !/fresh|since/.test(payload)],
    ["  the read is the one the dialog already makes (its children, then calculate-tuition with the shared pause): no new call",
      /const \{ data, error \} = await supabase\s*\.from\("students"\)\s*\.select\("id, full_name"\)\s*\.eq\("family_id", familyId\)\s*\.eq\("is_active", true\)\s*\.order\("full_name"\);\s*if \(error \|\| !data\) return null;\s*const reads = await readChildBalances\(data\.map\(\(s\) => s\.id\), month, pauseRef\.current\);/.test(reader)
        && (src.match(/functions\.invoke\(/g) || []).length === 1],
    ["  what the press is for is taken at the press (the family and month's read number, the form, the balances shown)",
      /const pressedRun = balanceRun\.current;\s*const pressedForm = formData;\s*const shown = siblings;/.test(submit)],
    ["  one press at a time: a second press (Enter) while the balance is read sends nothing",
      submit.indexOf("if (pressing.current) return;") > 0 && submit.indexOf("if (pressing.current) return;") < submit.indexOf("if (!tuitionMonth.confirmed)")
        && submit.indexOf("pressing.current = true;") > 0 && submit.indexOf("pressing.current = true;") < from && /\} finally \{\s*setLoading\(false\);\s*setCheckingBalance\(false\);\s*pressing\.current = false;\s*\}/.test(submit)],
  ];
}
// </c10-record-check>

console.log("\n54. Record a family payment reads the family's balance again just before it sends, and sends nothing when it moved (R13 Major 1)");
{
  // The double R13 named: Trần owes 2.600.000 ₫; admin A chooses Trần and types the 1.000.000 ₫ slip; admin B records the same
  // slip elsewhere (another tab or desk) and sees "recorded"; A presses Record. The server refuses only an amount above what is
  // now owed, so without the read A's 1.000.000 ₫ went in a second time.
  const ok1 = (debt, credit = 0) => ({ ok: true, debt, credit, baseAmount: null, totalDiscount: null, totalAmount: null, discounts: [] });
  const server = { a: 1_600_000, b: 1_000_000 };
  const shownAtChoice = [{ id: "a", name: "Trần Đức Minh", read: ok1(1_600_000) }, { id: "b", name: "Trần Ngọc Hà", read: ok1(1_000_000) }];
  const sentSlips = [];
  // A press as the dialog makes it: the fresh read, then familyBalanceSince; the shown balances become the fresh ones when not same.
  // C11 (changed on purpose, R14-FINANCE Major 1): R14 found this check one press deep: the second press below sent A's slip, and
  // this case asserted it. Now a fall (familyBalanceMove) holds the family and month in the guard, as a press with no answer does,
  // and a held family sends nothing until Recorded payments is checked.
  let holds54 = new Set();
  const FAM54 = "fam-tran";
  const press = (shown) => {
    if (g.isHeld(holds54, FAM54, "2026-11")) return { sent: false, held: true, shownNow: shown };
    const fresh = [{ id: "a", name: "Trần Đức Minh", read: ok1(server.a) }, { id: "b", name: "Trần Ngọc Hà", read: ok1(server.b) }];
    const since = br.familyBalanceSince(shown, fresh);
    if (since.verdict !== "same") {
      if (br.familyBalanceMove(shown, fresh)?.way === "fell") holds54 = g.holdFamily(holds54, FAM54, "2026-11");
      return { sent: false, since, shownNow: fresh };
    }
    sentSlips.push(1_000_000);
    return { sent: true, since, shownNow: shown };
  };
  server.a -= 1_000_000; // B's slip, recorded and answered elsewhere: no trace in A's browser
  const first = press(shownAtChoice);
  eq("A's press after B recorded the same slip elsewhere: nothing is sent (2.600.000 ₫ then, 1.600.000 ₫ now)",
    [first.sent, first.since, sentSlips], [false, { verdict: "changed", was: 2_600_000, now: 1_600_000 }, []]);
  const second = press(first.shownNow);
  eq("  C11 (changed on purpose): a second press sends nothing either: the family and month are held until Recorded is checked",
    [second.sent, second.held, sentSlips], [false, true, []]);
  holds54 = g.releaseMonth(holds54, "2026-11"); // the box's Recorded link (checkRecorded), which also closes the dialog
  eq("  only the Recorded link lifts it (and it closes the dialog: a new press starts from a fresh choice)", g.isHeld(holds54, FAM54, "2026-11"), false);
  eq("  the same rule as Batch (familyBalanceSince): a balance that cannot be read again sends nothing either",
    br.familyBalanceSince(shownAtChoice, null).verdict, "unread");

  for (const [name, pass1] of recordReadsBalanceAgain(singleC10)) ok(name, pass1);
  // The same check over the dialog as it was (C9, d038e267): its press read nothing before the send.
  const asItWas = singleC10.replace(/const fresh = await readFamilyAgain\(selectedFamilyId, formData\.month\);[^]*?(?=const payload = \{)/, "");
  ok("  the check fails on a press that sends without reading the balance again (the dialog as it was)",
    recordReadsBalanceAgain(asItWas).slice(0, 4).every(([, p]) => !p));

  // C11 (changed on purpose, R14-FINANCE Major 1 and Minor 2): the box words by which way it moved; "Read the balances again" is
  // gone (it put a fresh read in place of the balances the next press compares against, so a fall it brought in was never seen).
  const box = singleC10.slice(singleC10.indexOf("{balanceHere && !loading && (() => {"), singleC10.indexOf("{/* Only asked to wait (429, C6 R9 Minor 8)"));
  ok("the dialog says what moved: then and now (never cut from ₫), what may have moved it, and the Recorded link",
    /data-family-balance-moved=""/.test(box) && /FAMILY_PAYMENT_BALANCE\.fell\(nbspVND\(balanceHere\.was \?\? 0\), nbspVND\(balanceHere\.now \?\? 0\), formMonthLabel\)/.test(box)
      && /FAMILY_PAYMENT_BALANCE\.rose\(nbspVND\(balanceHere\.was\), nbspVND\(balanceHere\.now\), nbspVND\(balanceHere\.amount\)\)/.test(box)
      && /<TextLink to=\{recordedHref\(formData\.month\)\} onClick=\{\(\) => checkRecorded\(formData\.month\)\} arrow>/.test(box)
      && !/loadSiblingBalances|FAMILY_PAYMENT_BALANCE\.readAgain/.test(box)
      && /role="alert"/.test(box) && /min-h-hec-target/.test(box)
      && singleC10.includes('const nbspVND = (n: number) => formatVND(n).replace(" ", "\\u00A0");'));
  ok("  only for the family and month it was found for; gone with a change of either, and with the dialog",
    /const balanceHere = balanceCheck && balanceCheck\.familyId === selectedFamilyId && balanceCheck\.month === formData\.month \? balanceCheck : null;/.test(singleC10)
      && /useEffect\(\(\) => \{\s*(?:\/\/[^\n]*\n\s*)*setBalanceCheck\(null\);\s*if \(selectedFamilyId\) \{/.test(singleC10)
      && /const handleClose = \(\) => \{\s*resetForm\(\);\s*setSubmitError\(null\);\s*setBalanceCheck\(null\);/.test(singleC10));
  ok("  Record says it reads the balance first ('Reading the balance again…'), then 'Recording...'",
    /\? \(checkingBalance \? FAMILY_PAYMENT_BALANCE\.checking : "Recording\.\.\."\)/.test(singleC10) && fc10.FAMILY_PAYMENT_BALANCE.checking === "Reading the balance again…");
  const NB = String.fromCharCode(160);
  // C11 (changed on purpose, R14-FINANCE Minor 2): the causes in one sentence; a fall's words (fell) replace C10's "changed".
  const words = fc10.FAMILY_PAYMENT_BALANCE.fell(`2.600.000${NB}₫`, `1.600.000${NB}₫`, "November 2026");
  ok("its words: then and now, 'may', the other causes, and what to do; one 'Recorded' (the link under it is the other); Vietnamese drafts",
    words.includes(`(2.600.000${NB}₫ then, 1.600.000${NB}₫ now)`) && /A payment recorded elsewhere, a lesson change or a discount change may have lowered it\./.test(words)
      && /do not record it again/.test(words) && (words.match(/Recorded/g) || []).length === 1
      && /lesson change or a discount change/.test(fc10.FAMILY_PAYMENT_BALANCE.rose("a", "b", "c")) && /could not be read again/.test(fc10.FAMILY_PAYMENT_BALANCE.unread)
      && /Check Recorded payments for November 2026/.test(fc10.FAMILY_PAYMENT_BALANCE.toastFell("Gia đình Trần", "November 2026"))
      && Object.keys(fc10.FAMILY_PAYMENT_BALANCE).every((k) => k in fc10.FAMILY_PAYMENT_BALANCE_VI)
      && typeof fc10.FAMILY_PAYMENT_BALANCE_VI.fell("a", "b", "c") === "string");
}

console.log("\n55. Every wait says when it ends: Record a family payment, both Retries (R13 Minor 5)");
{
  const W = g.FAMILY_PAYMENT_WAIT_WHEN;
  eq("Record's wait: counting down, then now; Vietnamese drafts", [W.recordIn(42), W.recordNow, typeof g.FAMILY_PAYMENT_WAIT_WHEN_VI.recordIn(42), typeof g.FAMILY_PAYMENT_WAIT_WHEN_VI.ended],
    ["You can record it again in 42 s.", "You can record it again now.", "string", "string"]);
  ok("  a 429 keeps the server's own time; the box counts down to it; Record (and Enter) waits for it; said once at its start and end",
    /setSubmitError\(\{ message, month: sentFor, outcome, wait, \.\.\.\(wait \? \{ until: Date\.now\(\) \+ \(retryAfterSeconds\(429, error\?\.body \?\? null\) \?\? 30\) \* 1000 \} : \{\}\) \}\);/.test(singleC10)
      && /const recordWaiting = submitError\?\.wait === true && waitAgainSeconds > 0;/.test(singleC10)
      // C11 (changed on purpose, R14-FINANCE Major 1): also off after a fall (held) and until a new balance is checked.
      && /disabled=\{loading \|\| siblings\.length === 0 \|\| !allRead \|\| paymentAmount <= 0 \|\| heldNow \|\| recordWaiting \|\| balanceFell \|\| balanceLook\}/.test(singleC10)
      && /if \(recordWaiting\) \{ toast\.warning\(FAMILY_PAYMENT_WAIT_WHEN\.recordIn\(waitAgainSeconds\)\); return; \}/.test(singleC10)
      && /<span aria-hidden="true">\{waitAgainSeconds > 0 \? FAMILY_PAYMENT_WAIT_WHEN\.recordIn\(waitAgainSeconds\) : FAMILY_PAYMENT_WAIT_WHEN\.recordNow\}<\/span>/.test(singleC10)
      && /<p role="status" className="sr-only">\{waitAgainSaid\}<\/p>/.test(singleC10));
  const R = g.FAMILY_PAYMENT_RETRY;
  ok("Retry's lookup asked to wait: no static 'Retry once the wait is over'; counting down to 'You can retry now'; Vietnamese drafts",
    !/once the wait is over/.test(R.lookupWait(20)) && R.retryIn(42) === "You can retry in 42 s." && R.retryNow === "You can retry now."
      && typeof g.FAMILY_PAYMENT_RETRY_VI.retryIn(3) === "string" && typeof g.FAMILY_PAYMENT_RETRY_VI.retryWaitStarted === "string");
  ok("  Record a family payment: the held box counts down (amber, not a grey caption); Retry waits for it",
    /\{waitAgainSeconds > 0 \? FAMILY_PAYMENT_RETRY\.retryIn\(waitAgainSeconds\) : FAMILY_PAYMENT_RETRY\.retryNow\}/.test(singleC10)
      && /disabled=\{retrying \|\| retryWaiting\}/.test(singleC10) && /if \(!unclear \|\| retrying \|\| loading \|\| retryWaiting\) return;/.test(singleC10)
      && /submitError\.until !== undefined \? "font-medium text-hec-warn" : "text-hec-caption text-hec-ink-soft"/.test(singleC10));
  ok("  Batch: the note counts down; Retry waits for it; said once at its start and end",
    /\{retryWaitSeconds > 0 \? FAMILY_PAYMENT_RETRY\.retryIn\(retryWaitSeconds\) : FAMILY_PAYMENT_RETRY\.retryNow\}/.test(batchC10)
      && /disabled=\{retrying \|\| retryWaitSeconds > 0\}/.test(batchC10) && /if \(waiting\.length === 0 \|\| retrying \|\| processing \|\| retryWaitSeconds > 0\) return;/.test(batchC10)
      && /useWaitAnnouncement\(retryWaitSeconds > 0, FAMILY_PAYMENT_RETRY\.retryWaitStarted, FAMILY_PAYMENT_RETRY\.retryNow\)/.test(batchC10)
      && (batchC10.match(/setRetryNoteUntil\(0\);/g) || []).length === 3);
  const calc = "The balance of 1 of the family's 2 children for 2026-11 is still being calculated. Nothing was recorded; try again in a minute.";
  eq("isLimitWait: the limiter's sentence (or none) is the limit; calculate-tuition's 'still being calculated' is not",
    [g.isLimitWait("Rate limit exceeded. Please try again later."), g.isLimitWait(""), g.isLimitWait(undefined), g.isLimitWait(calc)], [true, true, true, false]);
  const F = fc10.FAMILY_BATCH_RUN;
  ok("Batch's waiting block words its reason from the rows: the limit, a balance still being calculated, or both",
    /10 payments a minute/.test(F.waitingHow(3, "limit")) && !/10 payments/.test(F.waitingHow(3, "calculating")) && /still being calculated/.test(F.waitingHow(3, "calculating"))
      && /10 payments a minute, or a child's balance was still being calculated/.test(F.waitingHow(3, "both")) && /none can be recorded twice/.test(F.waitingHow(1, "calculating"))
      && /const waitWhy: "limit" \| "calculating" \| "both" = limitWaitCount === waitCount \? "limit" : limitWaitCount === 0 \? "calculating" : "both";/.test(batchC10));
  ok("  a waiting row says only 'Asked to wait.' beside its clock; the function's sentence only when it says more than the block",
    F.waitingRow === "Asked to wait." && /\{r\.wait && isLimitWait\(r\.error\) \? null : \(/.test(batchC10));
}

console.log("\n56. Batch's Results: every outcome has a tile, one filled primary, the no-answer block true, phone craft (R13 Minors 2, 3, 7, 8)");
{
  const F = fc10.FAMILY_BATCH_RUN;
  const results = batchC10.slice(batchC10.indexOf("{/* STEP 4: RESULTS */}"), batchC10.indexOf("{noAnswerCount > 0 && ("));
  ok("a tile for the families 'Not sent by this run', only when there is one (the tiles said '0 Not recorded' above such a family)",
    /\.\.\.\(leftOut\.length > 0 \? \[\{ label: FAMILY_BATCH_RUN\.notSentTile, count: leftOut\.length, tone: "text-hec-warn" \}\] : \[\]\)/.test(results)
      // C11 (changed on purpose, R14-FINANCE Minor 6): the tile is "Not sent" ("Not sent by this / run" broke); each row says the rest.
      && /const tileCount = 3 \+ \(waitCount > 0 \? 1 : 0\) \+ \(leftOut\.length > 0 \? 1 : 0\);/.test(batchC10) && F.notSentTile === "Not sent" && F.notSentByRun === "Not sent by this run.");
  ok("  the wait tile is 'Asked to wait' (not a softer 'Not recorded'); 'No answer' the strongest: its icon and a tinted card",
    F.waitingTile === "Asked to wait" && /\{ label: "No answer", count: noAnswerCount, tone: "text-hec-warn", icon: CircleHelp, strong: true \}/.test(results)
      && /tile\.strong && tile\.count > 0 \? "border-hec-warn\/40 bg-hec-warn-tint" : undefined/.test(results)
      && typeof fc10.FAMILY_BATCH_RUN_VI.notSentTile === "string" && typeof fc10.FAMILY_BATCH_RUN_VI.waitingRow === "string");
  // One filled primary: Retry (filled, in the body) when offered; else the resend; else Done.
  const filled = (retryable, resendable) => ({
    retry: retryable > 0, resend: resendable > 0 && !(retryable > 0), done: !(retryable > 0 || resendable > 0),
  });
  ok("Done is the outline whenever Retry or the resend is offered (one filled primary, never Done over unsettled payments)",
    /<Button variant=\{retryableCount > 0 \|\| resendableCount > 0 \? "outline" : "default"\} className="min-h-hec-target" onClick=\{handleClose\}/.test(batchC10)
      && /variant=\{retryableCount > 0 \? "outline" : "default"\}/.test(batchC10)
      && [[1, 0], [0, 1], [1, 1], [0, 0]].every(([a, b]) => Object.values(filled(a, b)).filter(Boolean).length === 1));
  const block = batchC10.slice(batchC10.indexOf("{noAnswerCount > 0 && ("), batchC10.indexOf("{/* A35: the payments with no answer are still in memory"));
  ok("the no-answer block: 'before sending them again' only while a Retry is offered; every one forgotten elsewhere says so, no send",
    /goneCount === noAnswerCount\s*\? FAMILY_BATCH_RUN\.noAnswerAllGone\(noAnswerCount, resultsMonthLabel\)\s*: retryableCount > 0\s*\? FAMILY_BATCH_RUN\.noAnswerRetry\(noAnswerCount, resultsMonthLabel\)\s*: FAMILY_BATCH_RUN\.noAnswerCheck\(noAnswerCount, resultsMonthLabel\)/.test(block)
      && /before sending them again/.test(F.noAnswerRetry(3, "November 2026")) && !/sending .*again|before sending/.test(F.noAnswerCheck(3, "November 2026"))
      && !/before sending/.test(F.noAnswerAllGone(3, "November 2026")) && /none was sent again/.test(F.noAnswerAllGone(3, "November 2026"))
      && /it was not sent again/.test(F.noAnswerAllGone(1, "November 2026")) && (F.noAnswerAllGone(3, "November 2026").match(/Recorded/g) || []).length === 1
      && F.noAnswerLead(3) === "3 payments got no answer and may have been recorded."
      && ["noAnswerLead", "noAnswerRetry", "noAnswerCheck", "noAnswerAllGone"].every((k) => typeof fc10.FAMILY_BATCH_RUN_VI[k] === "function"));
  ok("on a phone: the amount under the family's name (beside it, the reason was a 150-px column); short button labels",
    (batchC10.match(/<span className="block whitespace-nowrap text-hec-small font-medium text-hec-ink(?:-soft)? tabular-nums sm:hidden">\{formatVND\((?:r|s)\.amount\)\}<\/span>/g) || []).length === 2
      && (batchC10.match(/<span className="hidden shrink-0 whitespace-nowrap text-hec-small font-medium text-hec-ink(?:-soft)? tabular-nums sm:inline">\{formatVND\((?:r|s)\.amount\)\}<\/span>/g) || []).length === 2
      && /<span className="sm:hidden">\{FAMILY_BATCH_RUN\.sendWaitingAgainShort\(resendableCount\)\}<\/span>/.test(batchC10)
      && /<span className="sm:hidden">\{FAMILY_PAYMENT_RETRY\.batchButtonShort\(retryableCount\)\}<\/span>/.test(batchC10)
      && F.sendWaitingAgainShort(3) === "Send 3 again" && g.FAMILY_PAYMENT_RETRY.batchButtonShort(3) === "Retry 3 with no answer");
}

console.log("\n57. A balance that moved is not blamed on a payment alone (R13 Minor 4)");
{
  const F = fc10.FAMILY_BATCH_RUN;
  const NB = String.fromCharCode(160);
  // C11 (changed on purpose, R14-FINANCE Minor 2): the causes as one sentence ("..., or a lesson or discount change" was not one).
  ok("Batch's left-out rows: 'may', and the other causes (a lesson or discount change); never 'a payment may have been recorded' alone",
    /A payment recorded elsewhere, a lesson change or a discount change may have moved it\./.test(F.balanceChangedRow(`1.300.000${NB}₫`, `800.000${NB}₫`))
      && /A payment recorded elsewhere, a lesson change or a discount change may have moved them\./.test(F.balanceMovedRow)
      && !/: a payment may have been recorded for it elsewhere/.test(F.balanceChangedRow("a", "b") + F.balanceMovedRow)
      && /buổi học hoặc về giảm giá/.test(fc10.FAMILY_BATCH_RUN_VI.balanceChangedRow("a", "b")) && /buổi học hoặc về giảm giá/.test(fc10.FAMILY_BATCH_RUN_VI.balanceMovedRow));
}

console.log("\n58. Every state C10 changed has an address of its own");
{
  const fixture = read("preview/visual-ux/screens/c4fin.ts");
  ok("&open=family&balance=moved: Trần chosen and read, Settle All, another tab's 500.000 ₫, then Record: the box in view",
    // C11 (changed on purpose): &balance=exact and &balance=rose take the same path (R14-FINANCE Major 1's states).
    /const balanceMode = !pressRecord && \["moved", "exact", "rose"\]\.includes\(param\("balance"\) \?\? ""\) \? param\("balance"\) : null;\s*const balanceMovesHere = balanceMode !== null;/.test(fixture) && /balanceMovesHere \? "tran" : null/.test(fixture)
      && /run: \(el\) => \{ movedBeforeRecord = true; el\.click\(\); \}/.test(fixture)
      && /\(balanceMoved \|\| movedBeforeRecord\) && studentId === "stu-c4-tran-a" \? 500_000 : 0/.test(fixture)
      && /document\.querySelector<HTMLElement>\("\[data-family-balance-moved\]"\)/.test(fixture));
  const pay = read("preview/visual-ux/screens/c1finpayrep.ts");
  ok("admin payroll: a closed, a refused and a read-only month each from its address; &open=close / &open=reopen press the lock's buttons",
    /"c1-payroll-closed": PAYROLL_SCREEN\(localMonth\(1\)\),/.test(pay) && /"c1-payroll-refused": PAYROLL_SCREEN\(localMonth\(2\)\),/.test(pay)
      && /"c1-payroll-readonly": PAYROLL_SCREEN\(localMonth\(7\)\),/.test(pay)
      && /open === "close" \? \(t: string\) => \/\^Close \[A-Z\]\[a-z\]\+ \\d\{4\}…\$\/\.test\(t\)/.test(pay) && /build: \(\) => \{\s*pressPayrollFromAddress\(\);/.test(pay));
  ok("the screens carry the hooks the captures wait for", /data-family-wait-when=""/.test(singleC10) && /data-family-retry-when=""/.test(singleC10)
    && /data-batch-retry-when=""/.test(batchC10) && /data-batch-no-answer=""/.test(batchC10) && /data-batch-tiles=""/.test(batchC10));
}

// ---------------------------------------------------------------------------------------------
// C11 (R14-FINANCE): Major 1 (the balance check was one press deep) and the Minors, money first.
const singleC11 = read("src/components/admin/SmartFamilyPaymentModal.tsx");
const batchC11 = read("src/components/admin/BatchFamilyPaymentModal.tsx");

// <c11-record-hold-check> (pure over the dialog's text, so it can also be run against an older copy of the file)
function recordHoldsAfterMove(src) {
  const submit = src.slice(src.indexOf("const handleSubmit = async"), src.indexOf("const showRecorded = "));
  const branchAt = submit.indexOf('if (since.verdict !== "same") {');
  const branch = branchAt >= 0 ? submit.slice(branchAt, submit.indexOf("const payload = {")) : "";
  const before = submit.slice(0, Math.max(0, submit.indexOf("pressing.current = true;")));
  const footer = src.slice(src.indexOf("{!canRetry && ("), src.indexOf("</DialogFooter>"));
  const box = src.slice(src.indexOf("{balanceHere && !loading && (() => {"), src.indexOf("{/* Only asked to wait (429, C6 R9 Minor 8)"));
  return [
    ["a balance that FELL at the press holds the family and month in this tab's guard, exactly as a press with no answer does",
      /const move = familyBalanceMove\(shown, fresh\);/.test(branch)
        && /if \(move\?\.way === "fell"\) setHolds\(\(prev\) => holdFamily\(new Set\(\[\.\.\.prev, \.\.\.readGuard\(sessionGuardStorage\(\)\)\]\), selectedFamilyId, formData\.month\)\);/.test(branch)],
    ["  and Record stays off for it while the box is shown, whatever else lifts the guard's hold: only the box's Recorded link (which closes the dialog) ends it",
      /const balanceFell = balanceHere !== null && balanceHere\.way === "fell";/.test(src)
        && /type="submit"\s+disabled=\{[^}]*\bbalanceFell\b[^}]*\}/.test(footer)
        && /if \(balanceFell\) \{ toast\.warning\(FAMILY_PAYMENT_BALANCE\.toastFell\(selectedFamilyName, formMonthLabel\)\); return; \}/.test(before)
        && /: balanceFell\s*\? FAMILY_PAYMENT_HOLD\.recordOffButton/.test(footer)],
    ["a balance that ROSE, or children that changed: Record is off until the person says they have checked the new balance (a deliberate second press)",
      /const balanceLook = balanceHere !== null && balanceHere\.verdict === "changed" && balanceHere\.way !== "fell";/.test(src)
        && /type="submit"\s+disabled=\{[^}]*\bbalanceLook\b[^}]*\}/.test(footer)
        && /if \(balanceLook\) \{ toast\.warning\(FAMILY_PAYMENT_BALANCE\.lookFirst\); return; \}/.test(before)
        && /: balanceLook\s*\? FAMILY_PAYMENT_BALANCE\.recordOffLook/.test(footer)
        && /\{balanceLook \? \(\s*<Button type="button" variant="outline" size="sm" className="min-h-hec-target whitespace-normal text-center" onClick=\{\(\) => setBalanceCheck\(null\)\} data-family-balance-looked="">/.test(box)],
    ["  'I have checked the new balance' only turns Record back on: it changes no amount and sends nothing (its next press reads the balance again)",
      (box.match(/onClick=\{\(\) => setBalanceCheck\(null\)\}/g) || []).length === 1 && !/setFormData|sendSmartFamilyPayment|handleSubmit/.test(box)],
    ["a fall by exactly the amount pressed is said first: very likely already recorded",
      /const exact = fell && balanceHere\.by !== null && balanceHere\.amount > 0 && balanceHere\.by === balanceHere\.amount;/.test(box)
        && /\? \(exact \? FAMILY_PAYMENT_BALANCE\.exactTitle : FAMILY_PAYMENT_BALANCE\.fellTitle\)/.test(box)
        && /FAMILY_PAYMENT_BALANCE\.exact\(nbspVND\(balanceHere\.amount\), formMonthLabel\)/.test(box)],
    ["a balance that could not be read again keeps the balances shown at the press, so the next press compares against them",
      /if \(fresh && fresh\.length > 0 && \(since\.verdict === "changed" \|\| move\?\.way === "fell"\)\) setSiblings\(sortSiblings\(fresh\)\);/.test(branch)
        && !/loadSiblingBalances/.test(box)],
  ];
}
// </c11-record-hold-check>

console.log("\n59. After 'Nothing was sent: the balance changed', the next press cannot simply send it (R14 Major 1)");
{
  const ok1 = (debt, credit = 0) => ({ ok: true, debt, credit, baseAmount: null, totalDiscount: null, totalAmount: null, discounts: [] });
  const fail1 = { ok: false, reason: "error", detail: null };
  const move = br.familyBalanceMove;
  const shown = [{ id: "a", read: ok1(1_600_000) }, { id: "b", read: ok1(1_000_000) }];
  ok("familyBalanceMove lives in the pure balance reader (imports nothing)", typeof move === "function" && !/^\s*import\s/m.test(read("src/lib/familyBalanceRead.ts")));
  eq("R13's double: another tab recorded the same 1.000.000 ₫: fell, by 1.000.000 ₫ (exactly the slip)",
    move(shown, [{ id: "a", read: ok1(600_000) }, { id: "b", read: ok1(1_000_000) }]), { way: "fell", by: 1_000_000 });
  eq("  the fixture's 500.000 ₫ recorded elsewhere against a 1.300.000 ₫ press: fell by 500.000 ₫ (not exactly the amount)",
    move([{ id: "t1", read: ok1(900_000) }, { id: "t2", read: ok1(400_000) }], [{ id: "t1", read: ok1(400_000) }, { id: "t2", read: ok1(400_000) }]), { way: "fell", by: 500_000 });
  eq("  a payment made in advance (every debt 0, a credit grows by the payment): fell, by the payment (familyBalanceSince's 'was' and 'now' both 0)",
    move([{ id: "a", read: ok1(0) }, { id: "b", read: ok1(0) }], [{ id: "a", read: ok1(0, 1_000_000) }, { id: "b", read: ok1(0) }]), { way: "fell", by: 1_000_000 });
  eq("  a payment on one child while another's balance rose by as much (the family's total the same): fell, by 0",
    move(shown, [{ id: "a", read: ok1(600_000) }, { id: "b", read: ok1(2_000_000) }]), { way: "fell", by: 0 });
  eq("  one child's balance not read again, another's lower: fell (found child by child), by unknown",
    move(shown, [{ id: "a", read: ok1(600_000) }, { id: "b", read: fail1 }]), { way: "fell", by: null });
  eq("  a child who owed something no longer listed: fell", move(shown, [shown[0]]).way, "fell");
  eq("a lesson added (the family owes more, no child less): rose, by -300.000 ₫",
    move(shown, [{ id: "a", read: ok1(1_900_000) }, { id: "b", read: ok1(1_000_000) }]), { way: "rose", by: -300_000 });
  eq("  a child more with nothing owed: moved (the same in all)", move(shown, [...shown, { id: "c", read: ok1(0) }]), { way: "moved", by: 0 });
  eq("  nothing can be told: the children not read again, or nothing lower and a child not read again",
    [move(shown, null), move(shown, []), move(shown, [{ id: "a", read: ok1(1_900_000) }, { id: "b", read: fail1 }])], [null, null, null]);

  // The dialog's presses, modelled on its rule, against a server whose balance moves between them.
  const run = (start, change, amount) => {
    const server = Object.fromEntries(start.map((c) => [c.id, c.read.debt]));
    let shownNow = start, holds = new Set(), look = false;
    const sent = [];
    const press = () => {
      if (g.isHeld(holds, "fam", "2026-11")) return "held";
      if (look) return "look";
      const fresh = shownNow.map((c) => ({ id: c.id, read: ok1(server[c.id]) }));
      const since = br.familyBalanceSince(shownNow, fresh);
      if (since.verdict !== "same") {
        const m = move(shownNow, fresh);
        if (m?.way === "fell") holds = g.holdFamily(holds, "fam", "2026-11"); else look = true;
        shownNow = fresh;
        return m?.way === "fell" && m.by === amount ? "held, very likely already recorded" : m?.way ?? "unread";
      }
      sent.push(amount);
      return "sent";
    };
    change(server);
    const first = press();
    const second = press();
    look = false; // "I have checked the new balance"
    const afterLook = press();
    return { first, second, afterLook, sent };
  };
  const tran = [{ id: "t1", read: ok1(900_000) }, { id: "t2", read: ok1(400_000) }];
  eq("the debt fell by exactly the typed amount (R13's slip): held, with those words; the second press is held too; nothing sent",
    run(shown, (s) => { s.a -= 1_000_000; }, 1_000_000), { first: "held, very likely already recorded", second: "held", afterLook: "held", sent: [] });
  eq("  the debt fell by less than the amount (the fixture: 500.000 ₫ against 1.300.000 ₫): held; nothing sent",
    run(tran, (s) => { s.t1 -= 500_000; }, 1_300_000), { first: "fell", second: "held", afterLook: "held", sent: [] });
  eq("the debt rose: nothing sent; Record waits for 'I have checked the new balance', then a deliberate press goes against the new figures",
    run(tran, (s) => { s.t2 += 300_000; }, 1_300_000), { first: "rose", second: "look", afterLook: "sent", sent: [1_300_000] });
  eq("  the amount pressed is the amount sent: never changed for the person", run(tran, (s) => { s.t2 += 300_000; }, 1_000_000).sent, [1_000_000]);

  for (const [name, pass1] of recordHoldsAfterMove(singleC11)) ok(name, pass1);
  // The same check over C10's press (acb2f5a6): its branch held nothing and Record read nothing of it. Rebuilt from the file
  // as it is by putting C10's branch and footer back; the status file records the same check run on acb2f5a6's own file.
  const c10Branch = `if (since.verdict !== "same") {
        if (fresh && fresh.length > 0) setSiblings(sortSiblings(fresh));
        setBalanceCheck({ familyId: selectedFamilyId, month: formData.month, verdict: since.verdict === "unread" ? "unread" : "changed", was: since.was, now: since.now });
        toast.warning(since.verdict === "unread" ? FAMILY_PAYMENT_BALANCE.toastUnread : FAMILY_PAYMENT_BALANCE.toast(selectedFamilyName, formMonthLabel));
        return;
      }

      `;
  const asC10 = singleC11
    .replace(/if \(since\.verdict !== "same"\) \{[^]*?(?=const payload = \{)/, c10Branch)
    .replace(/ \|\| balanceFell \|\| balanceLook\}/, "}")
    .replace(/const balanceFell = [^\n]*\n/, "").replace(/const balanceLook = [^\n]*\n/, "");
  ok("  the check fails on C10's press (it held nothing after a fall, and Record was live at the next press)",
    recordHoldsAfterMove(asC10).slice(0, 3).every(([, p]) => !p));

  const B = fc10.FAMILY_PAYMENT_BALANCE;
  const NB = String.fromCharCode(160);
  const exact = B.exact(`1.000.000${NB}₫`, "November 2026");
  ok("the words: an exact fall says 'very likely already recorded' with the amount; a fall says Record is off until Recorded is checked",
    /fell by exactly this payment's amount \(1\.000\.000\u00A0₫\)/.test(exact) && /very likely already recorded/.test(exact) && /Record is off for November 2026/.test(exact)
      && /Record is off for November 2026 until you have checked Recorded payments/.test(B.fell("a", "b", "November 2026"))
      && /Record is off for November 2026/.test(B.fellChild("November 2026")) && /a credit grew/.test(B.fellChild("November 2026"))
      && B.creditNow(`500.000${NB}₫`) === `With the balance as it is now, 500.000${NB}₫ of this payment would become credit.`
      && /went up/.test(B.rose("a", "b", "c")) && /your amount, c, is as you typed it/.test(B.rose("a", "b", "c")) && /The balances above/.test(B.moved("c"))
      && B.looked === "I have checked the new balance" && B.recordOffLook === "Record is off until the new balance is checked"
      && Object.keys(B).every((k) => k in fc10.FAMILY_PAYMENT_BALANCE_VI));
  ok("  'the balances above' (the box sits under them), never 'below'", !/balances below/.test(JSON.stringify(Object.values(B).map((v) => (typeof v === "function" ? v("a", "b", "c") : v)))));
  ok("  the hold's words are true of both causes where the dialog cannot tell which made it (a reopened dialog, Batch Payment)",
    /an earlier press got no clear answer, or the family's balance fell/.test(B.heldEither("November 2026"))
      && /FAMILY_PAYMENT_BALANCE\.heldEither\(formMonthLabel\)/.test(singleC11) && /FAMILY_PAYMENT_BALANCE\.heldEither\(monthLabel\)/.test(batchC11)
      && /may already be recorded/.test(g.FAMILY_PAYMENT_HOLD.recordOff("Gia đình Trần", "November 2026")) && !/no clear answer/.test(g.FAMILY_PAYMENT_HOLD.recordOff("x", "y"))
      && /may already be recorded/.test(fc10.FAMILY_BATCH_RUN.recordOffHeld("Gia đình Trần", 1, "November 2026")));
  ok("  the fall's box is the one place (the held box under the Family select is not drawn beside it; the leftover box neither)",
    /\{heldNow && !loading && !balanceFell && \(/.test(singleC11) && /\{leftoverAmount > 0 && !balanceFell && \(/.test(singleC11));
}

console.log("\n60. No figure on a button that cannot be pressed; a wait's end said in its own words (R14 Minor 5, the accessibility nit)");
{
  const footer = singleC11.slice(singleC11.indexOf("{!canRetry && ("), singleC11.indexOf("</DialogFooter>"));
  ok("Record shows its amount only while it can send it: waiting, a balance not read, a hold or a moved balance each say 'off'",
    /: recordWaiting\s*\? FAMILY_PAYMENT_WAIT_WHEN\.button/.test(footer) && /: failedSiblings\.length > 0\s*\? FAMILY_BATCH_RUN\.recordOff/.test(footer)
      && /: paymentAmount > 0 && allRead \? `Record \$\{formatVND\(paymentAmount\)\}` : "Record payment"\}/.test(footer)
      && g.FAMILY_PAYMENT_WAIT_WHEN.button === "Record waits" && typeof g.FAMILY_PAYMENT_WAIT_WHEN_VI.button === "string");
  ok("closing the dialog during Record's wait no longer says Retry's 'You can retry now.' (the kind of wait is kept)",
    /const waitWasRecord = useRef\(false\);\s*if \(submitError\?\.until !== undefined\) waitWasRecord\.current = submitError\.wait === true;/.test(singleC11)
      && /waitWasRecord\.current \? FAMILY_PAYMENT_WAIT_WHEN\.ended : FAMILY_PAYMENT_RETRY\.retryNow/.test(singleC11));
  ok("'has it in it' said plainly", !/has it in it/.test(g.FAMILY_PAYMENT_PENDING.holdsRecordRunUnsure("Gia đình Trần", "November 2026")));
}

console.log("\n61. Every state C11 changed has an address, and the captures press what the screen really says (R14 Minor 3)");
{
  const fixture = read("preview/visual-ux/screens/c4fin.ts");
  ok("Batch's Retry is pressed by its hook, never by its words (the button holds 'Retry 3 with no answer' and the long label)",
    (fixture.match(/hooked\("\[data-batch-retry\]"\)/g) || []).length === 2
      && !/\^Retry the /.test(fixture.slice(fixture.indexOf('} else if (open === "batch")'), fixture.indexOf('} else if (open === "close")')))
      && /data-batch-retry=""/.test(batchC11) && /data-batch-send-waiting=""/.test(batchC11));
  // What the old matcher saw: the button's text is both spans, the phone label first.
  const batchRetryText = g.FAMILY_PAYMENT_RETRY.batchButtonShort(3) + g.FAMILY_PAYMENT_RETRY.batchButton(3);
  ok("  why: /^Retry the / never matched Batch's button (its text starts with the phone label), and still matches Record's own Retry",
    !/^Retry the /.test(batchRetryText) && /^Retry the /.test(g.FAMILY_PAYMENT_RETRY.button("1.000.000 ₫")));
  ok("the fixture's other matchers against the real labels: Record, Settle All, I have checked the new balance, Close without recording",
    /^Record \d/.test("Record 1.300.000 ₫") && singleC11.includes("`Record ${formatVND(paymentAmount)}`")
      && /\bSettle All\b/.test(singleC11) && /data-family-balance-looked=""/.test(singleC11) && /Close without recording/.test(singleC11)
      && /hooked\("\[data-family-balance-looked\]"\)/.test(fixture));
  ok("Record a family payment's moved states each from its address: fell (moved), exactly the amount (exact), rose (rose, looked), reopened (reopen)",
    /if \(balanceMode === "exact"\) steps\.push\(setValue\("#smart-family-amount", "500000"\)\);/.test(fixture)
      && /run: \(el\) => \{ roseBeforeRecord = true; el\.click\(\); \}/.test(fixture)
      && /\+ \(roseBeforeRecord && studentId === "stu-c4-tran-b" \? 300_000 : 0\)/.test(fixture)
      && /balanceMode === "rose" && param\("looked"\) === "1"/.test(fixture) && /balanceMode === "moved" && param\("reopen"\) === "1"/.test(fixture));
  ok("Batch: the left-out family in view (balance moved, mid-run), so their 390 frames differ; the no-answer block and the retry note in view",
    /\(param\("balance"\) === "moved" \|\| param\("midrun"\) === "1"\) && param\("paylimit"\) !== "hard"/.test(fixture)
      && /document\.querySelector<HTMLElement>\("\[data-batch-left-out\]"\)/.test(fixture) && /\[data-batch-retry-when\]/.test(fixture));
}

console.log("\n62. Payroll's close dialog fits at 1280, and Close for the month still running says so (R14 Minors 4, 7, 8)");
{
  const dialog = read("src/components/admin/payroll/ClosePayrollMonthDialog.tsx");
  const lock = read("src/components/admin/payroll/PayrollMonthLock.tsx");
  const tab = read("src/components/admin/tabs/PayrollTab.tsx");
  const prSrc = read("src/lib/copy/payrollReports.ts");
  const tmpPr = resolve(tmpdir(), `payrollReports.c11.${process.pid}.mjs`);
  writeFileSync(tmpPr, (await transform(prSrc, { loader: "ts", format: "esm" })).code);
  const pr = await import(pathToFileURL(tmpPr).href);
  const L = pr.PAYROLL_LOCK;
  ok("the dialog is wider from sm, its one column cannot outgrow it, and the footer wraps (the buttons were wider than the 400-px column)",
    /<AlertDialogContent className="grid-cols-\[minmax\(0,1fr\)\] sm:max-w-lg">/.test(dialog) && /<AlertDialogFooter className="sm:flex-wrap">/.test(dialog)
      && (dialog.match(/whitespace-normal text-center/g) || []).length === 2 && /\{PAYROLL_LOCK\.keepOpen\}/.test(dialog) && L.keepOpen === "Keep it open");
  ok("  'member' / 'members', never 'member(s)'; the amount kept whole",
    L.closing("6.600.000 ₫", 1).includes("1 member of staff") && L.closing("6.600.000 ₫", 3).includes("3 members of staff") && !/member\(s\)/.test(dialog)
      && dialog.includes('const keepWhole = (amount: string) => amount.replace(" ", "' + String.fromCharCode(92) + 'u00A0");'));
  ok("the month still running: said in the dialog with the lessons still scheduled and their amount, and the button reads 'early'",
    /\{notEnded && \(/.test(dialog) && /PAYROLL_LOCK\.closeButton\(monthLabel, notEnded\)/.test(dialog)
      && L.closeButton("December 2026", true) === "Close December 2026 early" && L.closeButton("November 2026", false) === "Close November 2026"
      && L.notEnded(2, "3.820.000 ₫", "January 2027") === "2 lessons are still scheduled (3.820.000 ₫) and not in this figure. Each one held after you close shows as a difference to carry into January 2027."
      && /carry into January 2027\.$/.test(L.notEnded(null, null, "January 2027")) && /carry into January 2027\.$/.test(L.notEnded(0, "0 ₫", "January 2027")));
  ok("  decided from Hanoi's month (monthKey) and payroll's own Scheduled and Projected; the close itself unchanged",
    /const notEnded = month >= currentMonth;/.test(lock) && /const currentMonth = monthKey\(\);/.test(lock)
      && /notEnded=\{notEnded\}/.test(lock) && /stillScheduled=\{stillScheduled \? \{ lessons: stillScheduled\.lessons, amountText: vnd\(stillScheduled\.amount\) \} : null\}/.test(lock)
      && /n \+ \(Number\.isFinite\(p\.scheduledSessions\) \? p\.scheduledSessions : 0\)/.test(tab) && /n \+ \(Number\.isFinite\(p\.projectedEarnings\) \? p\.projectedEarnings : 0\)/.test(tab)
      && /act\.mutateAsync\(\{ action: "close" \}\)/.test(lock) && /body: \{ month, action: vars\.action, reason: vars\.reason \}/.test(lock));
  ok("the words: no 'is paid in' before anything is carried; the current month named; an example placeholder; an en dash; sentence case",
    L.carryTo("January 2027") === "Carry it to pay the difference in January 2027." && !lock.includes("The difference is paid in{") && lock.includes("{PAYROLL_LOCK.keeps(label)}")
      && /for the current month \(December 2026\) and the five before it/.test(L.readOnly("May 2026", "December 2026"))
      && /for the current month \(December 2026\)/.test(pr.payrollActionsNote({ loading: false, failed: false, refetching: false, periodKnown: true, periodFailed: false, closed: false, anyEarned: true, outsideWindow: true, currentMonth: "December 2026" }))
      && /placeholder=\{PAYROLL_LOCK\.reopenExample\}/.test(lock) && L.reopenExample === "e.g. Closed the wrong month"
      && pr.PAYROLL_PERIOD.open === "Open – figures can still change" && pr.PAYROLL_PERIOD.closed("2 Nov 2026") === "Closed on 2 Nov 2026" && pr.PAYROLL_TOTALS.description("closed", "x") === ""
      && /label="Total earned \(held lessons\)"/.test(tab) && /label="Total projected \(held and scheduled\)"/.test(tab) && !/>\s*Add to Expenditures\s*</.test(tab)
      && /"Held Sessions", "Scheduled Sessions", "Earned", "Projected", "Total Projected"/.test(tab)
      && Object.keys(pr.PAYROLL_LOCK_VI).every((k) => k in L));
  ok("one eyebrow on the Money pages (Finance, Payroll, Reports), as the menu files them",
    /eyebrow="Money"/.test(tab) && /eyebrow="Money"/.test(read("src/components/admin/tabs/FinanceTab.tsx")) && /eyebrow="Money"/.test(read("src/components/admin/tabs/ReportsTab.tsx")));
}

console.log("\n63. A balance read that waited is read again, so the figures compared date from the same few seconds (R14 Minor 9)");
{
  let now = 5_000_000;
  const clock = { now: () => now, sleep: async (ms) => { now += ms; } };
  const pause = br.newReadPause();
  let calls = 0;
  await br.readWithPause(pause, async () => (calls++ === 0 ? { status: 429 } : { status: 200 }), async (a) => (a.status === 429 ? 40 : null), clock);
  await br.readWithPause(pause, async () => ({ status: 200 }), async () => null, clock);
  eq("the shared pause counts every wait a read through it was told to take (none for a read that did not wait)", pause.waits, 1);
  const reader = (src, open) => src.slice(src.indexOf("const readFamilyAgain = async"), src.indexOf(open));
  for (const [name, src, open, ids] of [
    ["Record a family payment", singleC11, "// Every child's balance read (C4)", "data.map((s) => s.id)"],
    ["Batch Payment", batchC11, "// Computed totals", "children.map((c) => c.id)"],
  ]) {
    const r = reader(src, open);
    ok(`${name}: the press's read notes the waits before it and, when any was taken, reads every child once more (and compares that)`,
      /const waitsBefore = pauseRef\.current\.waits \?\? 0;\s*try \{/.test(r)
        && r.includes(`const settled = (pauseRef.current.waits ?? 0) > waitsBefore ? await readChildBalances(${ids}, month, pauseRef.current) : reads;`)
        && /read: settled\[i\] \?\? null/.test(r) && !/read: reads\[i\]/.test(r));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
