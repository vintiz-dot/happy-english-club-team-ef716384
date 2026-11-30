// Run with: node scripts/pgtest/family-child-switch.test.mjs   (Node 22.6+ strips the TypeScript types itself)
//
// Aurelia C1 FAM: which child a family page shows when its address names one (?student=<id>), and the late-answer
// guard. src/components/family/childSelection.ts is pure (imports nothing), so it runs here as it is.
//   - a child of this login's roster named in the address wins (Back, refresh, a shared link);
//   - another family's child is never shown: the selected child (or the only child) instead, and the link is flagged;
//   - nothing is shown before the roster answers; a failed roster shows a child only when the page can name it from
//     this login's last complete answer, never unnamed figures (C2 FAM, R5 Major 1); reports and Tuition share the rule;
//   - an answer for another child or month never paints; a month from the address is a real month, not later than
//     the picker allows; the age that tells siblings apart.
import assert from "node:assert/strict";
import {
  CHILD_PARAM,
  addressesChild,
  ageInYears,
  answerIsFor,
  drawsOwnChildControl,
  monthFromAddress,
  normalizeChildId,
  resolveChild,
  rosterChildren,
  rosterView,
  searchWithChild,
} from "../../src/components/family/childSelection.ts";

let pass = 0;
const check = (name, fn) => {
  fn();
  pass += 1;
  console.log(`  PASS  ${name}`);
};

const KHOI = "00000000-0000-4000-8000-000000000001";
const KHANG = "00000000-0000-4000-8000-000000000002";
const OTHER_FAMILY = "00000000-0000-4000-8000-000000000099";
const ready = (...ids) => ({ status: "ready", ids });

check("the parameter is the one the class reports already use", () => {
  assert.equal(CHILD_PARAM, "student");
});

check("a roster child named in the address wins over the stored choice (Back, a shared link)", () => {
  assert.deepEqual(resolveChild({ linked: KHANG, selected: KHOI, roster: ready(KHOI, KHANG) }), { kind: "child", id: KHANG, linkIgnored: false });
  // upper case or spaces in a pasted link still name the same child, and the roster's own spelling is returned
  assert.deepEqual(resolveChild({ linked: ` ${KHANG.toUpperCase()} `, selected: KHOI, roster: ready(KHOI, KHANG) }), { kind: "child", id: KHANG, linkIgnored: false });
});

check("no address: the stored choice, when it is this login's child", () => {
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: ready(KHOI, KHANG) }), { kind: "child", id: KHOI, linkIgnored: false });
  assert.deepEqual(resolveChild({ linked: "", selected: KHANG, roster: ready(KHOI, KHANG) }), { kind: "child", id: KHANG, linkIgnored: false });
});

check("another family's child in the address is never shown: the selected child instead, link flagged", () => {
  assert.deepEqual(resolveChild({ linked: OTHER_FAMILY, selected: KHOI, roster: ready(KHOI, KHANG) }), { kind: "child", id: KHOI, linkIgnored: true });
  // and with nothing selected in a two-child family: no child at all, never the linked one
  assert.deepEqual(resolveChild({ linked: OTHER_FAMILY, selected: null, roster: ready(KHOI, KHANG) }), { kind: "none", linkIgnored: true });
});

check("a stored choice from another family (a shared phone) is not trusted", () => {
  assert.deepEqual(resolveChild({ linked: null, selected: OTHER_FAMILY, roster: ready(KHOI, KHANG) }), { kind: "none", linkIgnored: false });
});

check("a family with one child: that child, whatever was stored or linked", () => {
  assert.deepEqual(resolveChild({ linked: null, selected: undefined, roster: ready(KHOI) }), { kind: "child", id: KHOI, linkIgnored: false });
  assert.deepEqual(resolveChild({ linked: null, selected: OTHER_FAMILY, roster: ready(KHOI) }), { kind: "child", id: KHOI, linkIgnored: false });
  assert.deepEqual(resolveChild({ linked: OTHER_FAMILY, selected: undefined, roster: ready(KHOI) }), { kind: "child", id: KHOI, linkIgnored: true });
});

check("no children on the account: none", () => {
  assert.deepEqual(resolveChild({ linked: null, selected: null, roster: ready() }), { kind: "none", linkIgnored: false });
});

check("before the roster answers nothing is shown, not even the stored choice", () => {
  assert.deepEqual(resolveChild({ linked: KHANG, selected: KHOI, roster: { status: "pending" } }), { kind: "waiting" });
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: { status: "pending" } }), { kind: "waiting" });
});

// Aurelia C2 FAM (R5 Major 1): a child's money or reports are never shown with no child named on the screen. A failed
// roster read leaves the page nobody to name unless it still holds this login's last complete answer (`known`).
check("a failed roster and no earlier answer: no child at all, whatever was stored or linked (never unnamed figures)", () => {
  const failed = { status: "failed" };
  // the stored choice may be yesterday's other child on a shared phone: without a name it is not shown
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: failed }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: KHOI, selected: KHOI, roster: failed }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: KHANG, selected: KHOI, roster: failed }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: OTHER_FAMILY, selected: null, roster: failed }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: null, selected: null, roster: failed }), { kind: "unconfirmed" });
  // an empty or blank earlier answer names nobody either
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: { status: "failed", known: [] } }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: { status: "failed", known: ["  "] } }), { kind: "unconfirmed" });
});

check("a failed roster with this login's last answer held: the child it names, flagged so the page says the list failed", () => {
  const failed = { status: "failed", known: [KHOI, KHANG] };
  const named = (id) => ({ kind: "child", id, linkIgnored: false, rosterFailed: true });
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: failed }), named(KHOI));
  assert.deepEqual(resolveChild({ linked: KHOI, selected: KHOI, roster: failed }), named(KHOI));
  // the address names the other child that answer listed: that child (Back after a switch still works)
  assert.deepEqual(resolveChild({ linked: ` ${KHANG.toUpperCase()}`, selected: KHOI, roster: failed }), named(KHANG));
  // a link that answer does not list: another family's child or one added since; nobody can tell, so nothing
  assert.deepEqual(resolveChild({ linked: OTHER_FAMILY, selected: KHOI, roster: failed }), { kind: "unconfirmed" });
  // a stored choice that answer does not list, with two children: nothing (the choice needs the list)
  assert.deepEqual(resolveChild({ linked: null, selected: OTHER_FAMILY, roster: failed }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: null, selected: null, roster: failed }), { kind: "unconfirmed" });
  // one child in that answer: that child
  assert.deepEqual(resolveChild({ linked: null, selected: null, roster: { status: "failed", known: [KHOI] } }), named(KHOI));
  assert.deepEqual(resolveChild({ linked: null, selected: OTHER_FAMILY, roster: { status: "failed", known: [KHOI] } }), named(KHOI));
});

// What the pages hand resolveChild, from the shell's read (useFamilyRoster). The names that anchor the page come from
// the live answer, or, when the read failed, from this login's last complete answer that the page still holds.
check("the roster as the pages read it: a live answer, a failed one with or without an earlier answer, pending", () => {
  const khoi = { id: KHOI, full_name: "Lê Minh Khôi", date_of_birth: "2016-04-12" };
  const khang = { id: KHANG, full_name: "Lê Minh Khang", date_of_birth: null };
  // not asked yet (signed out, or the stored choice not read): pending, nothing named
  assert.deepEqual(rosterView({ asked: false, answer: { students: [khoi], complete: true }, failed: false }), { roster: { status: "pending" }, kids: [], live: false });
  // a complete answer: ready, its children, live (sibling links may be drawn)
  assert.deepEqual(rosterView({ asked: true, answer: { students: [khoi, khang], complete: true }, failed: false }), {
    roster: { status: "ready", ids: [KHOI, KHANG] },
    kids: [khoi, khang],
    live: true,
  });
  // an incomplete answer (a request errored) and nothing held: failed, nobody named
  assert.deepEqual(rosterView({ asked: true, answer: { students: [], complete: false }, failed: false }), { roster: { status: "failed", known: [] }, kids: [], live: false });
  // a thrown read with nothing held: the same
  assert.deepEqual(rosterView({ asked: true, answer: undefined, failed: true }), { roster: { status: "failed", known: [] }, kids: [], live: false });
  // the rows of an incomplete answer are never trusted, even when they name a child
  assert.deepEqual(rosterView({ asked: true, answer: { students: [khoi], complete: false }, failed: false }).kids, []);
  // failed, with this login's last complete answer held: those children name the page, not live (no sibling links)
  const held = rosterView({ asked: true, answer: { students: null, complete: false }, failed: false, confirmed: [khoi, { id: KHANG, full_name: "  ", date_of_birth: null }] });
  assert.deepEqual(held, { roster: { status: "failed", known: [KHOI] }, kids: [khoi], live: false });
  // a thrown refetch that kept the earlier complete answer in place is still that answer
  assert.deepEqual(rosterView({ asked: true, answer: { students: [khoi], complete: true }, failed: true }).roster, { status: "ready", ids: [KHOI] });
  // still loading
  assert.deepEqual(rosterView({ asked: true, answer: undefined, failed: false }), { roster: { status: "pending" }, kids: [], live: false });
  // end to end: the stored child named from the held answer; a held answer that cannot name it: nothing
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: held.roster }), { kind: "child", id: KHOI, linkIgnored: false, rosterFailed: true });
  assert.deepEqual(resolveChild({ linked: KHANG, selected: KHOI, roster: held.roster }), { kind: "unconfirmed" });
});

check("roster rows: ids as text, names as given, a missing date of birth as null, rows with no id dropped", () => {
  assert.deepEqual(rosterChildren([{ id: 7, full_name: "An", date_of_birth: undefined }, { id: "", full_name: "x" }, null]), [{ id: "7", full_name: "An", date_of_birth: null }]);
  assert.deepEqual(rosterChildren(null), []);
});

check("a roster that answered never carries the failed flag", () => {
  const r = resolveChild({ linked: KHANG, selected: KHOI, roster: ready(KHOI, KHANG) });
  assert.equal("rosterFailed" in r, false);
});

// Aurelia C2 FAM (R5 Minor 2): the class reports decide by the same rule as Tuition, so the same link answers the same
// way on both pages. The reports page feeds resolveChild exactly what Tuition does (address, selection, roster).
check("the reports page and Tuition: one rule, so the same inputs give the same child on both", () => {
  const cases = [
    { linked: KHANG, selected: KHOI, roster: ready(KHOI, KHANG) },
    { linked: OTHER_FAMILY, selected: KHOI, roster: ready(KHOI, KHANG) },
    { linked: KHOI, selected: KHOI, roster: { status: "pending" } },
    { linked: KHANG, selected: KHOI, roster: { status: "failed" } },
    { linked: null, selected: KHOI, roster: { status: "failed", known: [KHOI, KHANG] } },
  ];
  const want = [
    { kind: "child", id: KHANG, linkIgnored: false },
    { kind: "child", id: KHOI, linkIgnored: true },
    // the address equals the stored choice and the roster has not answered: still nothing (reports used to render)
    { kind: "waiting" },
    { kind: "unconfirmed" },
    { kind: "child", id: KHOI, linkIgnored: false, rosterFailed: true },
  ];
  cases.forEach((c, i) => assert.deepEqual(resolveChild(c), want[i]));
});

check("a switch rewrites only the child, every other parameter kept; no rewrite when it already names the child", () => {
  assert.equal(searchWithChild("?month=2026-10&student=" + KHOI, KHANG), `month=2026-10&student=${KHANG}`);
  assert.equal(searchWithChild("", KHOI), `student=${KHOI}`);
  assert.equal(searchWithChild(new URLSearchParams({ student: KHOI, from: "portrait" }), KHANG), `student=${KHANG}&from=portrait`);
  assert.equal(searchWithChild(`?student=${KHOI.toUpperCase()}`, KHOI), null);
});

check("the late-answer guard: only the answer for the child and month on screen paints", () => {
  const forKhoi = { studentId: KHOI, month: "2026-11", totalAmount: 2_100_000 };
  assert.equal(answerIsFor(forKhoi, KHOI, "2026-11"), true);
  // the first child's slow answer arriving after the switch to the second
  assert.equal(answerIsFor(forKhoi, KHANG, "2026-11"), false);
  // an answer for the month before the picker moved
  assert.equal(answerIsFor(forKhoi, KHOI, "2026-10"), false);
  assert.equal(answerIsFor(undefined, KHOI, "2026-11"), false);
  assert.equal(answerIsFor(forKhoi, undefined, "2026-11"), false);
});

check("a month from the address: a real month, not after the picker's last", () => {
  assert.equal(monthFromAddress("2026-10", "2026-11"), "2026-10");
  assert.equal(monthFromAddress("2026-11", "2026-11"), "2026-11");
  assert.equal(monthFromAddress("2026-12", "2026-11"), null);
  assert.equal(monthFromAddress("2026-13", "2026-11"), null);
  assert.equal(monthFromAddress("2026-1", "2026-11"), null);
  assert.equal(monthFromAddress(null, "2026-11"), null);
});

check("the age that tells two siblings apart (the date of birth itself is never shown)", () => {
  assert.equal(ageInYears("2016-04-12", "2026-11-30"), 10);
  assert.equal(ageInYears("2016-12-01", "2026-11-30"), 9);
  assert.equal(ageInYears("2016-11-30", "2026-11-30"), 10);
  assert.equal(ageInYears(null, "2026-11-30"), null);
  assert.equal(ageInYears("not a date", "2026-11-30"), null);
  assert.equal(ageInYears("2030-01-01", "2026-11-30"), null);
});

check("a switch rewrites ?student= only on the pages where it names the child on screen", () => {
  assert.equal(addressesChild("/tuition"), true);
  assert.equal(addressesChild("/tuition/"), true);
  assert.equal(addressesChild("/student/lesson-reports"), true);
  assert.equal(addressesChild("/student/assignments"), false);
  assert.equal(addressesChild("/family/dashboard"), false);
  assert.equal(addressesChild("/students/abc"), false);
  assert.equal(addressesChild("/"), false);
});

check("one child control per page: the header switcher steps aside where the page draws its own", () => {
  // the home's tabs
  assert.equal(drawsOwnChildControl("/family/dashboard", "family"), true);
  assert.equal(drawsOwnChildControl("/family/dashboard/", "family"), true);
  // Tuition's sibling links (a family, or a shared login with the student role)
  assert.equal(drawsOwnChildControl("/tuition", "family"), true);
  assert.equal(drawsOwnChildControl("/tuition", "student"), true);
  assert.equal(drawsOwnChildControl("/tuition", "admin"), false);
  // the class reports draw links for a family login only; a child's own login keeps the header switcher
  assert.equal(drawsOwnChildControl("/student/lesson-reports", "family"), true);
  assert.equal(drawsOwnChildControl("/student/lesson-reports", "student"), false);
  // every other page keeps it (Homework, Schedule, ...)
  assert.equal(drawsOwnChildControl("/student/assignments", "family"), false);
  assert.equal(drawsOwnChildControl("/", "family"), false);
});

check("ids are compared trimmed and lower case", () => {
  assert.equal(normalizeChildId("  ABC-1 "), "abc-1");
  assert.equal(normalizeChildId(""), null);
  assert.equal(normalizeChildId(undefined), null);
});

console.log(`PASS ${pass} cases: the address names the child, only this family's children, late answers never paint`);
