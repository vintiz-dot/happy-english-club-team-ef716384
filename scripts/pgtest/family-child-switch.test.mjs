// Run with: node scripts/pgtest/family-child-switch.test.mjs   (Node 22.6+ strips the TypeScript types itself)
//
// Aurelia C1 FAM: which child a family page shows when its address names one (?student=<id>), and the late-answer
// guard. src/components/family/childSelection.ts is pure (imports nothing), so it runs here as it is.
//   - a child of this login's roster named in the address wins (Back, refresh, a shared link);
//   - another family's child is never shown: the selected child (or the only child) instead, and the link is flagged;
//   - nothing is shown before the roster answers; a failed roster keeps the selected child only when the address does
//     not name another;
//   - an answer for another child or month never paints; a month from the address is a real month, not later than
//     the picker allows; the age that tells siblings apart.
import assert from "node:assert/strict";
import {
  CHILD_PARAM,
  addressesChild,
  ageInYears,
  answerIsFor,
  monthFromAddress,
  normalizeChildId,
  resolveChild,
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

check("a failed roster: the selected child as before, unless the address names another (then: cannot tell)", () => {
  const failed = { status: "failed" };
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: failed }), { kind: "child", id: KHOI, linkIgnored: false });
  assert.deepEqual(resolveChild({ linked: KHOI, selected: KHOI, roster: failed }), { kind: "child", id: KHOI, linkIgnored: false });
  assert.deepEqual(resolveChild({ linked: KHANG, selected: KHOI, roster: failed }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: OTHER_FAMILY, selected: null, roster: failed }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: null, selected: null, roster: failed }), { kind: "none", linkIgnored: false });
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

check("ids are compared trimmed and lower case", () => {
  assert.equal(normalizeChildId("  ABC-1 "), "abc-1");
  assert.equal(normalizeChildId(""), null);
  assert.equal(normalizeChildId(undefined), null);
});

console.log(`PASS ${pass} cases: the address names the child, only this family's children, late answers never paint`);
