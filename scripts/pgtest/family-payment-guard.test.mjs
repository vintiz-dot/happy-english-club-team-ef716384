// The family payment "look first" guard (Project Aurelia C3, R6 Major 2 and QA-ENGINEERING-3).
//
// smart-family-payment takes no retry key, so a press that got no answer may
// have been recorded, and pressing Record again is a SECOND payment: the family
// is credited twice. C2 held such a family in Batch Payment only; Record a
// family payment (the header's primary) kept its Record button live. And the
// function answers 400 not only for its refusals but also when its own database
// call failed in transport, possibly after the payment committed, with
// " Nothing was recorded." appended: that sentence is not proof.
//
// Both dialogs now read one module, src/lib/familyPaymentGuard.ts, which this
// suite drives as it is (pure: no imports). Both dialogs are read too, to prove
// they use it and that what they send is unchanged.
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
  ok("the function still appends 'Nothing was recorded.' to a database error (why a 400 alone is no proof)",
    /throw new Error\(`\$\{recordError\.message \|\| 'The payment could not be recorded'\}\$\{[^`]*' Nothing was recorded\.'\}`\)/.test(fn));
  ok("the function still answers every caught error with 400", /JSON\.stringify\(\{ error: error\.message \}\),\s*\{ status: 400/.test(fn));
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
  /if \(heldNow\) \{[^}]*return; \}/.test(single.slice(single.indexOf("const handleSubmit"), single.indexOf('functions.invoke("smart-family-payment"'))));
ok("Record a family payment: the button says why it is off", /aria-describedby=\{heldNow \? "smart-family-held-reason"/.test(single) && /id="smart-family-held-reason"/.test(single));
ok("Record a family payment: an unclear answer is never a red toast", !/toast\.error\(error\.message/.test(single) && /toast\.warning\(outcome === "already"/.test(single));
ok("Record a family payment: holds the family and month after an unclear answer", /if \(holdsAfter\(outcome\)\) setHolds\(\(prev\) => holdFamily\(prev, selectedFamilyId, sentFor\)\)/.test(single));
ok("Batch Payment: Record is off while a held family is to be sent", /disabled=\{loadingDebts \|\| grandTotalPayment <= 0 \|\| waitingToBeChecked\.length > 0\}/.test(batch));
ok("Batch Payment: holds after an unclear answer", /holdsAfter\(r\.outcome\)/.test(batch));

console.log("\n9. What is sent is unchanged (the guard is a `disabled`, never a change to the call)");
const FIELDS = ["amount", "familyId", "leftoverHandling", "memo", "method", "month", "occurredAt"];
const fieldsIn = (text) => [...new Set([...text.matchAll(/^\s*(familyId|amount|method|occurredAt|memo|month|leftoverHandling)\b/gm)].map((m) => m[1]))].sort();
const singlePayload = single.slice(single.indexOf("const payload = {"), single.indexOf('functions.invoke("smart-family-payment"'));
eq("Record a family payment sends the same seven fields", fieldsIn(singlePayload), FIELDS);
const batchAt = batch.indexOf('functions.invoke("smart-family-payment"');
eq("Batch Payment sends the same seven fields", fieldsIn(batch.slice(batchAt, batch.indexOf("},", batch.indexOf("leftoverHandling", batchAt)))), FIELDS);
ok("Record a family payment still sends `body: payload`", /functions\.invoke\("smart-family-payment", \{ body: payload \}\)/.test(single));
ok("neither dialog sends a retry key the function does not take", !/idempotencyKey/.test(single) && !/idempotencyKey/.test(batch));
ok("Record a family payment still confirms the month first", /if \(!tuitionMonth\.confirmed\)/.test(single));
ok("Batch Payment still confirms the month first", /if \(!tuitionMonth\.confirmed\)/.test(batch));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
