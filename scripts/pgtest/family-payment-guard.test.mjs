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
  const rpc = read("supabase/migrations/20261121130000_record_family_payment.sql");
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
ok("Record a family payment: the button says why it is off", /aria-describedby=\{heldNow \? "smart-family-held-reason"/.test(single) && /id="smart-family-held-reason"/.test(single));
ok("Record a family payment: an unclear answer is never a red toast", !/toast\.error\(error\.message/.test(single) && /toast\.warning\(outcome === "already"/.test(single));
ok("Record a family payment: holds the family and month after an unclear answer", /if \(holdsAfter\(outcome\)\) setHolds\(\(prev\) => holdFamily\(prev, selectedFamilyId, sentFor\)\)/.test(single));
ok("Batch Payment: Record is off while a held family is to be sent", /disabled=\{loadingDebts \|\| grandTotalPayment <= 0 \|\| waitingToBeChecked\.length > 0\}/.test(batch));
ok("Batch Payment: holds after an unclear answer", /holdsAfter\(r\.outcome\)/.test(batch));

console.log("\n9. What is sent: the same seven fields, and one retry key made for each payment (A35)");
const FIELDS = ["amount", "familyId", "idempotencyKey", "leftoverHandling", "memo", "method", "month", "occurredAt"];
const fieldsIn = (text) => [...new Set([...text.matchAll(/^\s*(familyId|amount|method|occurredAt|memo|month|leftoverHandling|idempotencyKey)\b/gm)].map((m) => m[1]))].sort();
const singlePayload = single.slice(single.indexOf("const payload = {"), single.indexOf("sent = payload;"));
eq("Record a family payment sends the seven fields and the key", fieldsIn(singlePayload), FIELDS);
const batchBody = batch.slice(batch.indexOf("const body = {"), batch.indexOf("sent = body;"));
eq("Batch Payment sends the seven fields and the key", fieldsIn(batchBody), FIELDS);
ok("each payment's key is made for it at the press (newRetryKey), never taken from an earlier press",
  /idempotencyKey: newRetryKey\(\)/.test(singlePayload) && /idempotencyKey: newRetryKey\(\)/.test(batchBody));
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
  ok("Record a family payment: Retry asks first (the lookup), and sends nothing when the function does not confirm the key",
    retry.indexOf("sendSmartFamilyPayment(retryKeyLookup(key))") > 0
      && /if \(step === "not-confirmed"\) \{[\s\S]*?return;\s*\}/.test(retry)
      && retry.indexOf('step === "not-confirmed"') < retry.indexOf("sendSmartFamilyPayment(attempt.body)"));
  ok("  it sends the payment as it was sent, with its key (never the form as it is now)",
    /sendSmartFamilyPayment\(attempt\.body\)/.test(retry) && !/formData/.test(retry) && /const key = attempt\.body\.idempotencyKey;/.test(retry));
  ok("  the hold is lifted only after a recorded or deleted answer",
    (single.match(/releaseFamily\(/g) || []).length === 1 && (retry.match(/settle\(\);/g) || []).length === 2
      && /afterResend\(\{ data \}, key\) === "recorded"\) \{\s*settle\(\);/.test(retry)
      && /afterResend\(\{ errorBody: e\?\.body \}, key\) === "deleted"\) \{[\s\S]{0,200}settle\(\);/.test(retry));
  ok("  a press is kept for Retry only after no clear answer", /if \(outcome === "unknown" && sent\) setUnclear\(\{ familyId: selectedFamilyId, month: sentFor, body: sent \}\)/.test(single));
  ok("  Retry shows only for the held press still in memory (same family and month)",
    /const canRetry = heldNow && !!unclear && unclear\.familyId === selectedFamilyId && unclear\.month === formData\.month;/.test(single)
      && /\{canRetry && unclear && \(/.test(single));
  ok("  closing the dialog forgets the press and its key (the hold stays)", /const handleClose = \(\) => \{[\s\S]{0,200}setUnclear\(null\);/.test(single));
  ok("  Record stays off while held, Retry or not", /type="submit"\s+disabled=\{[^}]*heldNow[^}]*\}/.test(single));

  const bRetry = batch.slice(batch.indexOf("const retryUnclear = async"), batch.indexOf("const handleClose = "));
  ok("Batch Payment: Retry asks first (one lookup) and sends nothing when the function does not confirm the key",
    /lookup = await sendSmartFamilyPayment\(retryKeyLookup\(firstKey\)\)/.test(bRetry)
      && /if \(afterLookup\(lookup, firstKey\) === "not-confirmed"\) \{[\s\S]*?return;\s*\}/.test(bRetry)
      && bRetry.indexOf('"not-confirmed"') < bRetry.indexOf("sendSmartFamilyPayment(sent)"));
  // C4 (changed on purpose): the resend is paced on the payment limit (sendWithPace sends the same body again after a 429).
  ok("  each family's payment goes as it was sent, with its own key", /const sent = unclearSent\.get\(r\.familyId\)!;\s*try \{\s*(?:\/\/[^\n]*\n\s*)*const data = await sendWithPace\(\(\) => sendSmartFamilyPayment\(sent\), r\.familyName\);/.test(bRetry));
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
console.log("\n11. A payment in flight: the store (ids, month, amount, method, date and key only)");
const FLIGHT = "hec.family-payment.in-flight";
const K1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const K2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const bodyOf = (o = {}) => ({ familyId: FAM_A, amount: 1_000_000, method: "Bank Transfer", occurredAt: "2026-11-28T00:00:00.000Z", memo: "Nguyễn family, cash from Mrs Lan", month: "2026-11", leftoverHandling: undefined, idempotencyKey: K1, ...o });
{
  eq("its own storage key (a new one: never renamed)", g.FAMILY_PAYMENT_IN_FLIGHT_STORE, FLIGHT);
  ok("a different key from the holds", g.FAMILY_PAYMENT_IN_FLIGHT_STORE !== g.FAMILY_PAYMENT_GUARD_STORE);
  const e = g.inFlightEntry(bodyOf(), "typed", 1764300000000);
  eq("an entry keeps the money fields and the key", e && [e.key, e.familyId, e.month, e.amount, e.method, e.occurredAt, e.memo], [K1, FAM_A, "2026-11", 1_000_000, "Bank Transfer", "2026-11-28T00:00:00.000Z", "typed"]);
  ok("  and never the memo's words", !JSON.stringify(e).includes("Mrs Lan") && !JSON.stringify(e).includes("Nguyễn"));
  eq("  leftover kept only as the one value the function takes", g.inFlightEntry(bodyOf({ leftoverHandling: "credit_next_bill" }), "none", 1)?.leftoverHandling, "credit_next_bill");
  eq("no key: nothing to keep", g.inFlightEntry(bodyOf({ idempotencyKey: "" }), "none", 1), null);
  eq("an amount that is not a whole positive number: nothing kept", g.inFlightEntry(bodyOf({ amount: 0 }), "none", 1), null);
  eq("a month that is not YYYY-MM: nothing kept", g.inFlightEntry(bodyOf({ month: "2026-13" }), "none", 1), null);
  const s = fakeStorage();
  g.writeInFlight(s, [e]);
  ok("written under its key, without the memo", s.data.has(FLIGHT) && !s.data.get(FLIGHT).includes("Mrs Lan"));
  eq("and read back the same", g.readInFlight(s), [e]);
  eq("unreadable JSON reads as none", g.readInFlight(fakeStorage({ [FLIGHT]: "{oops" })), []);
  eq("an object (not a list) reads as none", g.readInFlight(fakeStorage({ [FLIGHT]: JSON.stringify({ a: 1 }) })), []);
  eq("a malformed entry is dropped, a good one kept", g.readInFlight(fakeStorage({ [FLIGHT]: JSON.stringify([e, { ...e, key: "x" }, { ...e, key: K2, amount: -5 }, { ...e, key: K2, memo: "Mrs Lan" }]) })).map((x) => x.key), [K1]);
  eq("storage that throws reads as none", g.readInFlight(fakeStorage({}, true)), []);
  let threw = false;
  try { g.writeInFlight(fakeStorage({}, true), [e]); g.rememberInFlight(fakeStorage({}, true), bodyOf(), "none", 1); g.forgetInFlight(fakeStorage({}, true), K1); } catch { threw = true; }
  ok("storage that refuses never throws", !threw);
  g.writeInFlight(s, []);
  ok("none left: the key is removed", !s.data.has(FLIGHT));
  const two = g.markInFlight(g.markInFlight([], e), { ...e, key: K2, month: "2026-10" });
  ok("markInFlight adds; the same key replaces", two.length === 2 && g.markInFlight(two, { ...e, amount: 5 }).filter((x) => x.key === K1).length === 1);
  eq("clearInFlight drops one by key (any case)", g.clearInFlight(two, K1.toUpperCase()).map((x) => x.key), [K2]);
  eq("releaseMonthInFlight drops a month (the Recorded link)", g.releaseMonthInFlight(two, "2026-11").map((x) => x.key), [K2]);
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
  const send = async (body) => { seenAtSend = g.readInFlight(s).map((x) => x.key); return { success: true, keyed: true, retryKey: body.idempotencyKey, parentPaymentId: body.idempotencyKey }; };
  const body = bodyOf();
  g.rememberInFlight(s, body, "typed", Date.now());
  const answer = await send(body);
  eq("at the moment of the send the payment is already kept, with its key", seenAtSend, [K1]);
  if (g.afterResend({ data: answer }, K1) === "recorded") g.forgetInFlight(s, K1);
  eq("a recorded answer clears it", g.readInFlight(s), []);
  // No answer: it stays, with its key, for the next time a dialog opens.
  g.rememberInFlight(s, bodyOf({ idempotencyKey: K2 }), "none", Date.now());
  const outcome = g.readFamilyPaymentError({ status: null, message: "Failed to send a request to the Edge Function" });
  if (g.settlesInFlight(outcome)) g.forgetInFlight(s, K2);
  eq("no answer keeps it", g.readInFlight(s).map((x) => x.key), [K2]);
  const refused = g.readFamilyPaymentError({ status: 400, message: "Family not found" });
  if (g.settlesInFlight(refused)) g.forgetInFlight(s, K2);
  eq("a refusal that wrote nothing clears it", g.readInFlight(s), []);
}

console.log("\n13. Lookup, then Send again with the SAME key, when a dialog opens again");
{
  const keyed = (o) => ({ keyed: true, retryKey: K1, ...o });
  eq("recorded -> recorded (shown as recorded, nothing sent)", g.readPendingLookup(keyed({ recorded: true }), K1), "recorded");
  eq("not recorded -> not-recorded (Send again offered)", g.readPendingLookup(keyed({ recorded: false }), K1), "not-recorded");
  eq("recorded and deleted since -> deleted", g.readPendingLookup(keyed({ recorded: false, deleted: true }), K1), "deleted");
  eq("the function keys but could not say (503) -> unknown (Send again is still at most once)", g.readPendingLookup(keyed({ unknown: true, error: "x" }), K1), "unknown");
  eq("an older deploy's refusal -> not-confirmed (nothing sent, the hold stays)", g.readPendingLookup({ error: '[{"code":"invalid_type"}]' }, K1), "not-confirmed");
  eq("no answer -> not-confirmed", g.readPendingLookup(null, K1), "not-confirmed");
  eq("an answer for another key -> not-confirmed", g.readPendingLookup({ keyed: true, retryKey: K2, recorded: true }, K1), "not-confirmed");

  // The whole reopen: the entry is found, asked about, sent again as it was, with its own key.
  const s = fakeStorage();
  g.rememberInFlight(s, bodyOf({ leftoverHandling: "credit_next_bill" }), "typed", 1);
  const [found] = g.readInFlight(s);
  const lookupBody = g.retryKeyLookup(found.key);
  eq("the lookup carries the key and nothing of the payment", lookupBody, { lookup: true, idempotencyKey: K1 });
  const step = g.readPendingLookup(keyed({ recorded: false }), found.key);
  const again = g.resendBody(found, "");
  eq("Send again is the same payment with the same key (a typed memo is not kept: sent empty)",
    [step, again.idempotencyKey, again.familyId, again.amount, again.month, again.method, again.occurredAt, again.leftoverHandling, again.memo],
    ["not-recorded", K1, FAM_A, 1_000_000, "2026-11", "Bank Transfer", "2026-11-28T00:00:00.000Z", "credit_next_bill", ""]);
  const yes = { success: true, keyed: true, retryKey: K1, parentPaymentId: K1 };
  if (g.afterResend({ data: yes }, K1) === "recorded") g.forgetInFlight(s, K1);
  eq("its yes under that key clears it", g.readInFlight(s), []);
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
  ok("  clears it after the yes", /sendSmartFamilyPayment\(body\), family\.familyName\);\s*\/\/[^\n]*\n\s*forgetInFlight\(inFlightStorage\(\), body\.idempotencyKey\);/.test(batchRun));
  ok("  clears it after a refusal or already recorded only", /if \(sent && settlesInFlight\(outcome\)\) forgetInFlight\(inFlightStorage\(\), sent\.idempotencyKey\);/.test(batchRun));
  ok("  waits on the payment service's 429 and sends the SAME body again (refused before anything is read)",
    /if \(e\?\.status !== 429 \|\| waits >= PAYMENT_MAX_WAITS\) throw e;/.test(batch) && /sendWithPace\(\(\) => sendSmartFamilyPayment\(body\)/.test(batchRun));
  for (const [name, src] of [["Record a family payment", single], ["Batch Payment", batch]]) {
    ok(`${name} asks about payments left in flight when it opens (the shared hook) and shows them`, /usePendingFamilyPayments\(\{\s*open,/.test(src) && /<PendingFamilyPaymentsPanel /.test(src));
    ok(`${name} asks before leaving while a payment is on its way`, /useLeaveGuard\(/.test(src));
    ok(`${name}: the Recorded link forgets the month's payments in flight too`, /forgetMonthInFlight\(inFlightStorage\(\), month\)/.test(src));
    ok(`${name}: Record stays off for a family and month with a payment in flight`, /pending\.pendingFor\(/.test(src));
  }
  const openEffect = pend.slice(pend.indexOf("// On open:"), pend.indexOf("const askAgain"));
  ok("the shared hook reads what is in flight when the dialog opens and asks with each one's own key", /readInFlight\(inFlightStorage\(\)\)/.test(openEffect) && /retryKeyLookup\(entry\.key\)/.test(pend));
  const sendAgain = pend.slice(pend.indexOf("const sendAgain = useCallback"), pend.indexOf("const pendingFor = useCallback"));
  ok("  Send again only after the lookup said not recorded or could not say",
    /if \(!item \|\| \(item\.state !== "not-recorded" && item\.state !== "unknown"\)\) return;/.test(sendAgain));
  ok("  Send again sends the entry as it was, with its OWN key (never a new one)",
    /send\(resendBody\(entry, memo\)/.test(sendAgain) && !/newRetryKey/.test(pend));
  ok("  the entry and the hold go only after recorded or deleted",
    (sendAgain.match(/settle\(entry\);/g) || []).length === 2
      && /afterResend\(\{ data \}, entry\.key\) === "recorded"\) \{[\s\S]{0,120}settle\(entry\);/.test(sendAgain)
      && /afterResend\(\{ errorBody: e\?\.body \}, entry\.key\) === "deleted"\) \{[\s\S]{0,120}settle\(entry\);/.test(sendAgain));
  ok("  a 429 on a lookup or a Send again waits and asks again (never read as 'not confirmed')",
    /if \(e\?\.status !== 429 \|\| waits >= PENDING_MAX_WAITS \|\| token !== run\.current\) throw e;/.test(pend)
      && /paced\(\(\) => latest\.current\.send\(retryKeyLookup\(entry\.key\)\), entry\.key, token\)/.test(pend)
      && /paced\(\(\) => latest\.current\.send\(resendBody\(entry, memo\)/.test(pend));
  ok("  a second press on the same payment does nothing while one is on its way", /if \(busyKeys\.current\.has\(key\)\) return;/.test(sendAgain));
  ok("  Batch's default memo is made again only from a name that is known", /entry\.memo === "batch-default" && family \? batchDefaultMemo\(family\) : ""/.test(sendAgain));
  ok("Record a family payment drops the previous family's balances before reading the next", /const loadSiblingBalances = async \(\) => \{[\s\S]{0,400}setSiblings\(\[\]\);\s*setLoadingBalances\(true\);/.test(single));
  ok("Record a family payment cannot be closed while a Send again is on its way", /onClick=\{handleClose\} disabled=\{loading \|\| retrying \|\| pending\.sending\}/.test(single));
  ok("  a lookup settles only recorded and deleted", /const settled = \(s: ItemState\) => s === "recorded" \|\| s === "deleted";/.test(pend) && /if \(settled\(state\)\) settle\(entry\);/.test(pend));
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

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
