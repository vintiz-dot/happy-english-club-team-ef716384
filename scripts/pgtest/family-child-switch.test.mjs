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
// Aurelia C3 FAM: a child who has LEFT with a bill holding money is reachable on Tuition (R6 Major 2), and a held
// lesson nobody marked is never called "Present" on the statement (R6 Major 1, tuitionLessonMarks.ts, also pure).
// Aurelia C7 FAM (R10): what a has-left state says about money (leftMoneyView), and a SOURCE check that every family
// page that can say "No children are linked" decides with the one rule (emptyRosterState), so a fourth page cannot
// regress (R10 Major 1: the class reports said it to a family whose children had all left).
// Aurelia C8 FAM (R11): Homework and the Schedule draw the child the DEVICE remembers only when the list of children
// studying now holds him (rememberedChildShown; R11 Major 1: a family whose children had all left saw a departed child's
// pages under a bare title), and the Minors' shapes (one wording for a failed list, money first, no layout jump).
// Aurelia C9 FAM (R12): the More sheet's four pages (Journal, Videos, Class gallery, Resources) follow the same rule
// (childPageView; Minor 2), the family title names the child from the list the rule trusts (rosterChildName; Minor 3),
// and the has-left and choose-a-child states are the shared EmptyState with its icon (Minor 4).
// Aurelia C11 FAM (R14): a family login's Journal shows only the notes about the child shown and offers no write
// (Major 1: RENDERED here, the page's data parts stubbed, for a family login and a child's own); the More pages' last
// English-only lines, the emoji on the parent's Videos, Resources' empty state said once, the portrait's reports row.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CHILD_PARAM,
  addressesChild,
  ageInYears,
  answerIsFor,
  asksLeftChildren,
  childPageView,
  drawsOwnChildControl,
  drawsOwnRosterFailure,
  ROSTER_FAILURE_PATHS,
  emptyRosterState,
  leftBillsPath,
  leftChildMonth,
  leftChildrenWithBills,
  leftMoneyView,
  leftPartView,
  leftReadOf,
  owingFromCarry,
  monthFromAddress,
  monthsOffered,
  normalizeChildId,
  rememberedChildShown,
  resolveChild,
  rosterChildName,
  rosterChildren,
  rosterView,
  saysAllLeft,
  searchWithChild,
  soleLeftChild,
} from "../../src/components/family/childSelection.ts";
import { keepRememberedChild } from "../../src/lib/rememberedChild.ts";
import { lessonsToCheck, lineWord } from "../../src/components/family/tuitionLessonMarks.ts";
import { billShownInMonth } from "../../src/lib/finance/monthRoster.ts";
import { familyCopy } from "../../src/lib/copy/family.ts";
import { familyTuitionCopy } from "../../src/lib/copy/familyTuition.ts";
import { navCopy } from "../../src/lib/copy/navigation.ts";
import { fill, studentCopy } from "../../src/lib/copy/student.ts";
import { wallsCopy } from "../../src/lib/copy/studentWalls.ts";
import { VIDEO_GRADE_BANDS } from "../../src/lib/videoHomework.ts";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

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
  // C3 FAM (R6 Minor 6): a login whose role could not be read gets the family rule there, links included
  assert.equal(drawsOwnChildControl("/student/lesson-reports", null), true);
  assert.equal(drawsOwnChildControl("/student/lesson-reports", "teacher"), false);
  // every other page keeps it (Homework, Schedule, ...)
  assert.equal(drawsOwnChildControl("/student/assignments", "family"), false);
  assert.equal(drawsOwnChildControl("/", "family"), false);
});

check("C9 (R12-FAMILY Minor 1): a failed list is said once: the header steps aside where the page says it", () => {
  // Homework and the pages under /student/dashboard say it themselves (FamilyNoChildShown) while they show no child
  assert.equal(drawsOwnRosterFailure("/student/assignments", "family", false), true);
  assert.equal(drawsOwnRosterFailure("/student/assignments/", "family", false), true);
  assert.equal(drawsOwnRosterFailure("/student/dashboard", "family", false), true);
  // a login whose role could not be read gets the family rule, as the pages do (asksLeftChildren)
  assert.equal(drawsOwnRosterFailure("/student/assignments", null, false), true);
  // with a child shown the page says nothing about the list: the header keeps saying it
  assert.equal(drawsOwnRosterFailure("/student/assignments", "family", true), false);
  assert.equal(drawsOwnRosterFailure("/student/dashboard", "family", true), false);
  // a child's own login is told to choose, not that the list failed: the header keeps it
  assert.equal(drawsOwnRosterFailure("/student/assignments", "student", false), false);
  // the More sheet's four pages (C9 FAM, Minor 2) say it themselves too
  for (const p of ["/student/journal", "/student/videos", "/student/class-gallery", "/student/resources"]) {
    assert.equal(drawsOwnRosterFailure(p, "family", false), true, p);
    assert.equal(drawsOwnRosterFailure(p, "family", true), false, p);
  }
  // every other page keeps the header's
  assert.equal(drawsOwnRosterFailure("/", "family", false), false);
  assert.equal(drawsOwnRosterFailure("/student/lesson-reports", "family", false), false);
});

check("C9: every page listed in ROSTER_FAILURE_PATHS draws FamilyNoChildShown, so the failure is never said nowhere", () => {
  const pages = {
    "/student/assignments": "src/pages/StudentAssignments.tsx",
    "/student/dashboard": "src/pages/StudentDashboard.tsx",
    "/student/journal": "src/pages/StudentJournal.tsx",
    "/student/videos": "src/pages/StudentVideos.tsx",
    "/student/class-gallery": "src/pages/StudentClassGallery.tsx",
    "/student/resources": "src/pages/StudentResources.tsx",
  };
  for (const path of ROSTER_FAILURE_PATHS) {
    const file = pages[path];
    assert.ok(file, `${path}: name its page file here`);
    const src = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
    assert.match(src, /<FamilyNoChildShown\b/, `${file} draws FamilyNoChildShown`);
  }
  const sw = readFileSync(new URL("../../src/components/ProfileSwitcher.tsx", import.meta.url), "utf8");
  assert.match(sw, /!drawsOwnRosterFailure\(pathname, role, !!pageChild\)/, "the header asks the rule with the page's own child");
  assert.match(sw, /useRememberedChildShown\(\)/, "the header reads the page's child by the page's own rule");
});

check("ids are compared trimmed and lower case", () => {
  assert.equal(normalizeChildId("  ABC-1 "), "abc-1");
  assert.equal(normalizeChildId(""), null);
  assert.equal(normalizeChildId(undefined), null);
});

// ---- Aurelia C3 FAM (R6 Major 2): a child who has left, with a bill holding money, can be opened on Tuition
const LEFT = "00000000-0000-4000-8000-000000000003";
const leftReady = (...ids) => ({ status: "ready", ids });

check("a left child with a bill: a link naming it shows that child, flagged left (the roster itself is unchanged)", () => {
  assert.deepEqual(resolveChild({ linked: LEFT, selected: KHOI, roster: ready(KHOI, KHANG), left: leftReady(LEFT) }), { kind: "child", id: LEFT, linkIgnored: false, left: true });
  // the address's spelling does not matter; the read's id is returned
  assert.deepEqual(resolveChild({ linked: ` ${LEFT.toUpperCase()} `, selected: null, roster: ready(KHOI, KHANG), left: leftReady(LEFT) }), { kind: "child", id: LEFT, linkIgnored: false, left: true });
  // a one-child family too: the link wins over "the only child"
  assert.deepEqual(resolveChild({ linked: LEFT, selected: null, roster: ready(KHOI), left: leftReady(LEFT) }), { kind: "child", id: LEFT, linkIgnored: false, left: true });
  // no link: the left child is never chosen for the parent (the stored choice or the only child, as before)
  assert.deepEqual(resolveChild({ linked: null, selected: LEFT, roster: ready(KHOI, KHANG), left: leftReady(LEFT) }), { kind: "none", linkIgnored: false });
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: ready(KHOI, KHANG), left: leftReady(LEFT) }), { kind: "child", id: KHOI, linkIgnored: false });
});

check("a left child: another family's child is still never shown, and an unlisted link waits for the left read", () => {
  // another family's child is not in the left read either: ignored exactly as before
  assert.deepEqual(resolveChild({ linked: OTHER_FAMILY, selected: KHOI, roster: ready(KHOI, KHANG), left: leftReady(LEFT) }), { kind: "child", id: KHOI, linkIgnored: true });
  // the left read is still out: the page waits instead of showing one child and then another
  assert.deepEqual(resolveChild({ linked: LEFT, selected: KHOI, roster: ready(KHOI, KHANG), left: { status: "pending" } }), { kind: "waiting" });
  // ...but only for a link the roster does not list
  assert.deepEqual(resolveChild({ linked: KHANG, selected: KHOI, roster: ready(KHOI, KHANG), left: { status: "pending" } }), { kind: "child", id: KHANG, linkIgnored: false });
  assert.deepEqual(resolveChild({ linked: null, selected: KHOI, roster: ready(KHOI, KHANG), left: { status: "pending" } }), { kind: "child", id: KHOI, linkIgnored: false });
  // refused or failed: nothing added, the link ignored as before
  assert.deepEqual(resolveChild({ linked: LEFT, selected: KHOI, roster: ready(KHOI, KHANG), left: { status: "failed" } }), { kind: "child", id: KHOI, linkIgnored: true });
  // a failed roster names nobody new, whatever the left read says
  assert.deepEqual(resolveChild({ linked: LEFT, selected: KHOI, roster: { status: "failed", known: [KHOI, KHANG] }, left: leftReady(LEFT) }), { kind: "unconfirmed" });
  assert.deepEqual(resolveChild({ linked: LEFT, selected: KHOI, roster: { status: "pending" }, left: leftReady(LEFT) }), { kind: "waiting" });
  // the class reports pass no left read: the left child's link stays ignored there
  assert.deepEqual(resolveChild({ linked: LEFT, selected: KHOI, roster: ready(KHOI, KHANG) }), { kind: "child", id: KHOI, linkIgnored: true });
});

check("the months Tuition offers: the picker's twelve, and an older month the address named", () => {
  assert.deepEqual(monthsOffered("2026-11"), { first: "2025-12", last: "2026-11" });
  assert.deepEqual(monthsOffered("2026-11", "2026-10"), { first: "2025-12", last: "2026-11" });
  assert.deepEqual(monthsOffered("2026-11", "2025-03"), { first: "2025-03", last: "2026-11" });
  assert.deepEqual(monthsOffered("2027-01"), { first: "2026-02", last: "2027-01" });
  assert.equal(monthsOffered("2026-13"), null);
});

check("the left children listed: a bill holding a charge or a payment in an offered month (the one rule), named, not on the roster", () => {
  const months = { first: "2025-12", last: "2026-11" };
  const holdsMoney = (b) => billShownInMonth(b, new Set());
  const students = [
    { id: LEFT, full_name: "Lê Gia Huy" },
    { id: "00000000-0000-4000-8000-000000000004", full_name: "Lê Thu Hà" }, // only an empty bill
    { id: "00000000-0000-4000-8000-000000000005", full_name: "   " }, // no name on record: never listed
    { id: "00000000-0000-4000-8000-000000000006", full_name: "Lê Old" }, // money only before the offered months
    { id: KHOI, full_name: "Lê Minh Khôi" }, // on the roster already (should not happen; never listed twice)
  ];
  const bills = [
    { student_id: LEFT, month: "2026-09", total_amount: 2_100_000, base_amount: 2_100_000, recorded_payment: 0 },
    { student_id: LEFT, month: "2026-10", total_amount: 0, base_amount: 0, recorded_payment: 500_000 }, // a payment only
    { student_id: LEFT, month: "2026-11", total_amount: 0, base_amount: 0, recorded_payment: 0 }, // empty: not a reason
    { student_id: "00000000-0000-4000-8000-000000000004", month: "2026-10", total_amount: 0, base_amount: 0, recorded_payment: null },
    { student_id: "00000000-0000-4000-8000-000000000005", month: "2026-10", total_amount: 900_000, base_amount: 900_000, recorded_payment: 0 },
    { student_id: "00000000-0000-4000-8000-000000000006", month: "2025-06", total_amount: 900_000, base_amount: 900_000, recorded_payment: 0 },
    { student_id: KHOI, month: "2026-10", total_amount: 900_000, base_amount: 900_000, recorded_payment: 0 },
  ];
  assert.deepEqual(leftChildrenWithBills({ students, bills, rosterIds: [KHOI, KHANG], months, holdsMoney }), [
    // C4 FAM: the newest bill (November, empty) has no carry_out_debt in this fixture: it could not be checked
    { id: LEFT, full_name: "Lê Gia Huy", months: ["2026-10", "2026-09"], owing: "unknown" },
  ]);
  // nothing read (refused, or no left child): nothing listed
  assert.deepEqual(leftChildrenWithBills({ students: null, bills: null, rosterIds: [KHOI], months, holdsMoney }), []);
  assert.deepEqual(leftChildrenWithBills({ students, bills: [], rosterIds: [KHOI], months, holdsMoney }), []);
});

// ---- Aurelia C3 FAM (R6 Major 1): the statement's lesson words. The fixture is calculate-tuition's shape: `lessons`
// (session_id, date, class_id, held, state, mark, unmarked) and `sessionDetails` (date, status, class_id, unmarked).
const TODAY = "2026-11-20";
const lesson = (n, date, o = {}) => ({ session_id: `ses-${n}`, date, class_id: "cls-1", state: "billed", mark: "Present", held: true, ...o });
const line = (date, status = "Present", o = {}) => ({ date, status, class_id: "cls-1", ...o });
const LESSONS = [
  lesson(1, "2026-11-02"), // a teacher's Present
  lesson(2, "2026-11-04"), // the untouched seed (held: another child's mark made the lesson Held)
  lesson(3, "2026-11-09", { mark: "Late" }),
  lesson(4, "2026-11-11", { mark: null, unmarked: true }), // no row at all: the function's hole
  lesson(5, "2026-11-16"), // nobody's mark WITH a note (evidence): a mark, as the home counts it
  lesson(6, "2026-11-23", { held: false }), // still to come (the seed is there already)
  lesson(7, "2026-11-12", { state: "excused", mark: "Excused", price_vnd: 0 }),
];
const READY = { status: "ready", rows: [{ session_id: "ses-1", marked_by: "teacher" }, { session_id: "ses-2", marked_by: null }, { session_id: "ses-5", marked_by: null }], seeds: ["ses-2"] };
const word = (l, marks = READY, lessons = LESSONS) => lineWord(l, { lessons, today: TODAY, marks });

check("the lessons whose mark the page reads: billed, sent as Present, not a hole, not still to come", () => {
  assert.deepEqual(lessonsToCheck(LESSONS), ["ses-1", "ses-2", "ses-5"]);
  assert.deepEqual(lessonsToCheck(undefined), []);
  assert.deepEqual(lessonsToCheck([lesson(1, "2026-11-02"), lesson(1, "2026-11-02")]), ["ses-1"]);
});

check("a held lesson whose only row is the untouched seed reads No mark yet, never Present; a person's mark reads Present", () => {
  assert.deepEqual(word(line("2026-11-02")), { key: "present", unchecked: false });
  assert.deepEqual(word(line("2026-11-04")), { key: "noMark", unchecked: false });
  // the function's own hole
  assert.deepEqual(word(line("2026-11-11", "Present", { unmarked: true })), { key: "noMark", unchecked: false });
  // nobody's mark but not a seed (the database's filter did not find it: it carries a note): counted, as on the home
  assert.deepEqual(word(line("2026-11-16")), { key: "present", unchecked: false });
  // a person's other marks, as they are
  assert.deepEqual(word(line("2026-11-09", "Late")), { key: "late", unchecked: false });
  assert.deepEqual(word(line("2026-11-12", "Excused")), { key: "excused", unchecked: false });
  assert.deepEqual(word(line("2026-11-12", "Absent")), { key: "absent", unchecked: false });
  // still to come: Scheduled, whatever the seed says
  assert.deepEqual(word(line("2026-11-23")), { key: "scheduled", unchecked: false });
});

check("the marks could not be checked: Held (neutral) and flagged, never Present, never a guess", () => {
  for (const marks of [{ status: "failed" }, { status: "pending" }, { status: "none" }]) {
    assert.deepEqual(word(line("2026-11-02"), marks), { key: "held", unchecked: true });
    assert.deepEqual(word(line("2026-11-04"), marks), { key: "held", unchecked: true });
    // what does not need the read is unchanged
    assert.deepEqual(word(line("2026-11-23"), marks), { key: "scheduled", unchecked: false });
    assert.deepEqual(word(line("2026-11-11", "Present", { unmarked: true }), marks), { key: "noMark", unchecked: false });
  }
  // a row the family cannot see (RLS): that lesson cannot be checked
  const hidden = { status: "ready", rows: [{ session_id: "ses-2", marked_by: null }], seeds: ["ses-2"] };
  assert.deepEqual(word(line("2026-11-02"), hidden), { key: "held", unchecked: true });
  // an older answer without the lesson list: a past lesson cannot be checked, a later one is Scheduled
  assert.deepEqual(lineWord(line("2026-11-02"), { lessons: undefined, today: TODAY, marks: READY }), { key: "held", unchecked: true });
  assert.deepEqual(lineWord(line("2026-11-25"), { lessons: undefined, today: TODAY, marks: READY }), { key: "scheduled", unchecked: false });
  // a line the list does not hold
  assert.deepEqual(word(line("2026-11-03")), { key: "held", unchecked: true });
});

check("two lessons on one line (same day and class): Present only when both are marked", () => {
  const two = [lesson(1, "2026-11-02"), lesson(9, "2026-11-02")];
  const both = { status: "ready", rows: [{ session_id: "ses-1", marked_by: "t" }, { session_id: "ses-9", marked_by: "t" }], seeds: [] };
  const one = { status: "ready", rows: [{ session_id: "ses-1", marked_by: "t" }, { session_id: "ses-9", marked_by: null }], seeds: ["ses-9"] };
  const none = { status: "ready", rows: [{ session_id: "ses-1", marked_by: null }, { session_id: "ses-9", marked_by: null }], seeds: ["ses-1", "ses-9"] };
  assert.deepEqual(word(line("2026-11-02"), both, two), { key: "present", unchecked: false });
  assert.deepEqual(word(line("2026-11-02"), one, two), { key: "held", unchecked: false });
  assert.deepEqual(word(line("2026-11-02"), none, two), { key: "noMark", unchecked: false });
  // one of them still to come (not read): only the held one decides, and nothing is called unchecked
  const later = [lesson(1, "2026-11-02"), lesson(9, "2026-11-02", { held: false })];
  const firstMarked = { status: "ready", rows: [{ session_id: "ses-1", marked_by: "t" }], seeds: [] };
  assert.deepEqual(lessonsToCheck(later), ["ses-1"]);
  assert.deepEqual(word(line("2026-11-02"), firstMarked, later), { key: "present", unchecked: false });
  // a line without a class (an older answer's line) matches the day's lessons of any class
  assert.deepEqual(word({ date: "2026-11-04", status: "Present" }), { key: "noMark", unchecked: false });
});

// ---- Aurelia C4 FAM (R7 Major 2): a left child says whether anything is left to pay, from the newest bill's carry_out_debt.
check("a left child's row says still to pay / nothing left / could not be checked, owing children first", () => {
  const months = { first: "2025-12", last: "2026-11" };
  const holdsMoney = (b) => billShownInMonth(b, new Set());
  const A = "00000000-0000-4000-8000-0000000000a1";
  const B = "00000000-0000-4000-8000-0000000000b2";
  const C = "00000000-0000-4000-8000-0000000000c3";
  const students = [{ id: A, full_name: "An" }, { id: B, full_name: "Bình" }, { id: C, full_name: "Chi" }];
  const bill = (student_id, month, total, paid, carry) => ({ student_id, month, total_amount: total, base_amount: total, recorded_payment: paid, carry_out_debt: carry });
  const bills = [
    bill(A, "2026-08", 900_000, 900_000, 0), // paid
    bill(B, "2026-08", 900_000, 0, 900_000), // older bill alone would say owing...
    bill(B, "2026-09", 900_000, 900_000, 0), // ...the NEWEST bill is the balance: nothing left
    bill(C, "2026-10", 900_000, 100_000, 800_000),
  ];
  const out = leftChildrenWithBills({ students, bills, rosterIds: [KHOI], months, holdsMoney });
  assert.deepEqual(out.map((c) => [c.full_name, c.owing]), [["Chi", "owing"], ["An", "clear"], ["Bình", "clear"]]);
  // a column that could not be read is never "nothing to pay"
  assert.equal(owingFromCarry(null), "unknown");
  assert.equal(owingFromCarry(undefined), "unknown");
  assert.equal(owingFromCarry("abc"), "unknown");
  assert.equal(owingFromCarry(0), "clear");
  assert.equal(owingFromCarry(1), "owing");
  // no amount is carried on the row
  assert.ok(out.every((c) => !("amount" in c) && !("carry_out_debt" in c)));
});

check("a free place's lesson (state free, price 0) is read like any other, never 'could not be checked' (R7 Minor 2)", () => {
  const free = [lesson(1, "2026-11-02", { state: "free", price_vnd: 0 }), lesson(2, "2026-11-04", { state: "free", price_vnd: 0 })];
  assert.deepEqual(lessonsToCheck(free), ["ses-1", "ses-2"]);
  const marks = { status: "ready", rows: [{ session_id: "ses-1", marked_by: "t" }, { session_id: "ses-2", marked_by: null }], seeds: ["ses-2"] };
  assert.deepEqual(word(line("2026-11-02"), marks, free), { key: "present", unchecked: false });
  assert.deepEqual(word(line("2026-11-04"), marks, free), { key: "noMark", unchecked: false });
});

check("a family whose children have all left is never told 'no children are linked' (R8 Major 1)", () => {
  assert.equal(emptyRosterState({ left: { status: "ready", ids: ["a"] }, leftCount: 1 }), "allLeft");
  assert.equal(emptyRosterState({ left: { status: "ready", ids: [] }, leftCount: 0 }), "noChildren");
  // not asked (a child's own login, no family): nothing left to find
  assert.equal(emptyRosterState({ left: undefined, leftCount: 0 }), "noChildren");
  // while the left read is out, neither can be said; when it failed, "no children are linked" cannot be said either
  assert.equal(emptyRosterState({ left: { status: "pending" }, leftCount: 0 }), "pending");
  assert.equal(emptyRosterState({ left: { status: "failed" }, leftCount: 0 }), "unchecked");
});

check("a left child opens on its own newest month, not on the page's old month (R8 Minor 1)", () => {
  const huy = { months: ["2026-09", "2026-08"] };
  assert.equal(leftChildMonth(huy, null), "2026-09");
  assert.equal(leftChildMonth(huy, ""), "2026-09");
  // a month the address names stays
  assert.equal(leftChildMonth(huy, "2026-08"), "2026-08");
  // a current child (no left record) has no month of its own: the page's default applies
  assert.equal(leftChildMonth(null, null), null);
  assert.equal(leftChildMonth(null, "2026-10"), "2026-10");
});

check("the only child who has left is chosen on its own when the roster is empty", () => {
  const roster = { status: "ready", ids: [] };
  const left = { status: "ready", ids: ["kid-huy"] };
  assert.deepEqual(resolveChild({ linked: "kid-huy", selected: null, roster, left }), { kind: "child", id: "kid-huy", linkIgnored: false, left: true });
  // no address and no one to choose from: nothing is shown (the page says every child has left)
  assert.deepEqual(resolveChild({ linked: null, selected: null, roster, left }), { kind: "none", linkIgnored: false });
});

// ---- Aurelia C6 FAM (R9-FAMILY): the empty-roster decision is ONE rule for Tuition and the family home.
check("the home and Tuition ask the same logins about children who have left (asksLeftChildren)", () => {
  assert.equal(asksLeftChildren("family", false), true);
  assert.equal(asksLeftChildren("family", true), true);
  // a role that could not be read gets the family rule once the sign-in settled (R8 Minor 9), not while it settles
  assert.equal(asksLeftChildren(null, false), true);
  assert.equal(asksLeftChildren(undefined, false), true);
  assert.equal(asksLeftChildren(null, true), false);
  // a child's own login and staff: never
  assert.equal(asksLeftChildren("student", false), false);
  assert.equal(asksLeftChildren("admin", false), false);
  assert.equal(asksLeftChildren("teacher", false), false);
});

check("the left read's state is built the same way on both pages (leftReadOf)", () => {
  const base = { settling: false, asked: true, answered: false, failed: false, ids: [] };
  // the sign-in still settles the role: wait, never "nobody has left"
  assert.deepEqual(leftReadOf({ ...base, settling: true, answered: true, ids: ["kid-huy"] }), { status: "pending" });
  // not a family login: nobody to ask about
  assert.deepEqual(leftReadOf({ ...base, asked: false, failed: true }), { status: "ready", ids: [] });
  assert.deepEqual(leftReadOf({ ...base, answered: true, ids: ["kid-huy"] }), { status: "ready", ids: ["kid-huy"] });
  // an answer held on screen wins over a later failed re-read (the page keeps what it read)
  assert.deepEqual(leftReadOf({ ...base, answered: true, failed: true, ids: [] }), { status: "ready", ids: [] });
  assert.deepEqual(leftReadOf({ ...base, failed: true }), { status: "failed" });
  assert.deepEqual(leftReadOf(base), { status: "pending" });
});

check("children who have left with no bill in the months read: they have left, never 'no children are linked' (R9 Minor 1)", () => {
  const months = { first: "2025-12", last: "2026-11" };
  const holdsMoney = (b) => billShownInMonth(b, new Set());
  const huy = { id: "kid-huy", full_name: "Lê Gia Huy" };
  // the read returns Huy, but no bill of his holds money in the twelve months (he left over a year ago)
  const withBills = leftChildrenWithBills({ students: [huy], bills: [], rosterIds: [], months, holdsMoney });
  assert.deepEqual(withBills, []);
  const left = { status: "ready", ids: withBills.map((k) => k.id) };
  assert.equal(emptyRosterState({ left, leftCount: withBills.length, leftOnRecord: 1 }), "allLeftNoBills");
  // an empty bill (nothing charged, nothing paid) is not one that holds money either
  const empty = leftChildrenWithBills({ students: [huy], bills: [{ student_id: "kid-huy", month: "2026-10", total_amount: 0, base_amount: 0, recorded_payment: 0, carry_out_debt: 0 }], rosterIds: [], months, holdsMoney });
  assert.equal(emptyRosterState({ left: { status: "ready", ids: [] }, leftCount: empty.length, leftOnRecord: 1 }), "allLeftNoBills");
  // with a bill: the bills lead
  assert.equal(emptyRosterState({ left: { status: "ready", ids: ["kid-huy"] }, leftCount: 1, leftOnRecord: 1 }), "allLeft");
  // nobody on record at all: the office links the account
  assert.equal(emptyRosterState({ left: { status: "ready", ids: [] }, leftCount: 0, leftOnRecord: 0 }), "noChildren");
  // pending and failed reads say nothing about who is on record
  assert.equal(emptyRosterState({ left: { status: "pending" }, leftCount: 0, leftOnRecord: 3 }), "pending");
  assert.equal(emptyRosterState({ left: { status: "failed" }, leftCount: 0, leftOnRecord: 3 }), "unchecked");
});

check("the only child who has left opens directly; a named link or a current child stops it (soleLeftChild)", () => {
  const ready1 = { status: "ready", ids: ["kid-huy"] };
  assert.equal(soleLeftChild({ emptyRoster: true, left: ready1, linked: null, leftIds: ["kid-huy"] }), "kid-huy");
  assert.equal(soleLeftChild({ emptyRoster: true, left: ready1, linked: "  ", leftIds: ["kid-huy"] }), "kid-huy");
  // the address already names a child: it decides, not this rule
  assert.equal(soleLeftChild({ emptyRoster: true, left: ready1, linked: "kid-ha", leftIds: ["kid-huy"] }), null);
  // a child studies now: the page shows that child
  assert.equal(soleLeftChild({ emptyRoster: false, left: ready1, linked: null, leftIds: ["kid-huy"] }), null);
  // two children have left: the list, not a guess
  assert.equal(soleLeftChild({ emptyRoster: true, left: { status: "ready", ids: ["kid-huy", "kid-ha"] }, linked: null, leftIds: ["kid-huy", "kid-ha"] }), null);
  // the read is out or failed: nothing opens
  assert.equal(soleLeftChild({ emptyRoster: true, left: { status: "pending" }, linked: null, leftIds: ["kid-huy"] }), null);
  assert.equal(soleLeftChild({ emptyRoster: true, left: { status: "failed" }, linked: null, leftIds: ["kid-huy"] }), null);
  assert.equal(soleLeftChild({ emptyRoster: true, left: undefined, linked: null, leftIds: ["kid-huy"] }), null);
  // and resolveChild then shows him as a child who has left
  const id = soleLeftChild({ emptyRoster: true, left: ready1, linked: null, leftIds: ["kid-huy"] });
  assert.deepEqual(resolveChild({ linked: id, selected: null, roster: { status: "ready", ids: [] }, left: ready1 }), { kind: "child", id: "kid-huy", linkIgnored: false, left: true });
});

check("'the children on this account have left' is said above their bills, not over the one child on screen (saysAllLeft)", () => {
  const two = { status: "ready", ids: ["kid-huy", "kid-ha"] };
  assert.equal(saysAllLeft({ emptyRoster: true, left: two, leftIds: two.ids, shownLeftId: null }), true);
  // one of two shown: the other's bill is still listed below, so the line stays
  assert.equal(saysAllLeft({ emptyRoster: true, left: two, leftIds: two.ids, shownLeftId: "kid-huy" }), true);
  // the only one is on screen under "has left": not said twice
  assert.equal(saysAllLeft({ emptyRoster: true, left: { status: "ready", ids: ["kid-huy"] }, leftIds: ["kid-huy"], shownLeftId: "kid-huy" }), false);
  // a child studies now, nobody has left with a bill, or the read is not in: not said
  assert.equal(saysAllLeft({ emptyRoster: false, left: two, leftIds: two.ids, shownLeftId: null }), false);
  assert.equal(saysAllLeft({ emptyRoster: true, left: { status: "ready", ids: [] }, leftIds: [], shownLeftId: null }), false);
  assert.equal(saysAllLeft({ emptyRoster: true, left: { status: "failed" }, leftIds: [], shownLeftId: null }), false);
});

check("the part for children who have left: never a link to the child on screen alone, one failure note (leftPartView)", () => {
  const view = (o) => leftPartView({ leftIds: [], shownId: null, failedKnown: false, bodySaysUnchecked: false, ...o });
  assert.equal(view({ leftIds: ["kid-huy", "kid-ha"], shownId: "kid-khoi" }), "list");
  assert.equal(view({ leftIds: ["kid-huy", "kid-ha"], shownId: "kid-huy" }), "list");
  // R9 Minor 8: the only child listed is the one on screen: no self-link
  assert.equal(view({ leftIds: ["kid-huy"], shownId: "KID-HUY " }), "none");
  assert.equal(view({ leftIds: ["kid-huy"], shownId: "kid-khoi" }), "list");
  // R9 Minor 2: a failed read is said once: in the part, unless the page's body already says it could not check
  assert.equal(view({ failedKnown: true }), "failed");
  assert.equal(view({ failedKnown: true, bodySaysUnchecked: true }), "none");
  // a family not known to have a child who left hears nothing about a failed read
  assert.equal(view({ failedKnown: false }), "none");
});

check("the home sends an all-left family to their bills: one child's own bill, or the list (leftBillsPath)", () => {
  assert.equal(leftBillsPath(["kid-huy"]), "/tuition?student=kid-huy");
  assert.equal(leftBillsPath(["kid-huy", "kid-ha"]), "/tuition");
  assert.equal(leftBillsPath([]), "/tuition");
  // the parameter is the one Tuition reads
  assert.ok(leftBillsPath(["a b"]).startsWith(`/tuition?${CHILD_PARAM}=`) && leftBillsPath(["a b"]).endsWith("a%20b"));
  // Tuition opens that address on the child's own newest month (no month in it)
  const q = new URLSearchParams(leftBillsPath(["kid-huy"]).split("?")[1]);
  assert.equal(q.get("month"), null);
  assert.equal(leftChildMonth({ months: ["2026-10", "2026-09"] }, q.get("month")), "2026-10");
});

// ---- Aurelia C7 FAM (R10-FAMILY)

check("a has-left state says whether a bill is still to pay, from each child's newest carry, never an amount (leftMoneyView)", () => {
  const kid = (id, owing) => ({ id, owing });
  // one child still owes: said, and the way to the bills is the page's filled action
  assert.deepEqual(leftMoneyView([kid("huy", "owing")]), { state: "owing", owingIds: ["huy"], primary: true });
  // several: the ones still owing, in the order given (leftChildrenWithBills puts them first)
  assert.deepEqual(leftMoneyView([kid("huy", "owing"), kid("ha", "clear"), kid("minh", "unknown")]), { state: "owing", owingIds: ["huy"], primary: true });
  assert.deepEqual(leftMoneyView([kid("huy", "owing"), kid("ha", "owing")]).owingIds, ["huy", "ha"]);
  // every newest bill has nothing left to pay: said, and the link is quieter (nothing pushes a paid-up family)
  assert.deepEqual(leftMoneyView([kid("ha", "clear")]), { state: "clear", owingIds: [], primary: false });
  assert.deepEqual(leftMoneyView([kid("ha", "clear"), kid("lan", "clear")]), { state: "clear", owingIds: [], primary: false });
  // a carry that could not be read: nothing is said about money (never "nothing to pay"), the link stays the action
  assert.deepEqual(leftMoneyView([kid("minh", "unknown")]), { state: "unknown", owingIds: [], primary: true });
  assert.deepEqual(leftMoneyView([kid("ha", "clear"), kid("minh", "unknown")]), { state: "unknown", owingIds: [], primary: true });
  // nobody: nothing said
  assert.equal(leftMoneyView([]).state, "unknown");
  // end to end with the read's own rule: Huy's newest bill carries 1.1M -> owing; Hà's carries 0 -> clear
  const months = { first: "2025-12", last: "2026-11" };
  const holdsMoney = (b) => billShownInMonth(b, new Set());
  const kids = leftChildrenWithBills({
    students: [{ id: "huy", full_name: "Lê Gia Huy" }, { id: "ha", full_name: "Lê Thu Hà" }],
    bills: [
      { student_id: "huy", month: "2026-09", total_amount: 2100000, base_amount: 2100000, recorded_payment: 1000000, carry_out_debt: 1100000 },
      { student_id: "ha", month: "2026-06", total_amount: 2100000, base_amount: 2100000, recorded_payment: 2100000, carry_out_debt: 0 },
    ],
    rosterIds: [],
    months,
    holdsMoney,
  });
  assert.deepEqual(leftMoneyView(kids), { state: "owing", owingIds: ["huy"], primary: true });
});

// The source of the app, comments left out (a comment may quote the sentence it guards against).
const SRC = join(REPO, "src");
const sourceFiles = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
const code = (file) =>
  readFileSync(file, "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
const rel = (file) => relative(REPO, file).replace(/\\/g, "/");
const ALL = sourceFiles(SRC).map((file) => ({ file: rel(file), text: code(file) }));
const read = (path) => ALL.find((f) => f.file === path)?.text ?? assert.fail(`${path} is missing`);
const COPY_FILE = "src/lib/copy/family.ts";

check("'No children are linked' is drawn by ONE component, and only for the 'noChildren' state (R10 Major 1)", () => {
  const sentence = familyCopy["home.noChildren"];
  const drawers = ALL.filter(
    (f) =>
      f.file !== COPY_FILE &&
      (/home\.noChildren["'`]/.test(f.text) || f.text.includes(sentence.en) || f.text.includes(sentence.vi)),
  ).map((f) => f.file);
  // a page that wants the sentence uses NoChildrenLinked; it never draws the key or the words itself
  assert.deepEqual(drawers, ["src/components/family/AllLeftStates.tsx"], `drawn outside the shared component: ${drawers.join(", ")}`);
  const states = read("src/components/family/AllLeftStates.tsx");
  // the key sits inside NoChildrenLinked, and NobodyStudying draws that only for the "noChildren" state
  const own = states.slice(states.indexOf("export function NoChildrenLinked"), states.indexOf("export function NobodyStudying"));
  assert.ok(/home\.noChildren["']/.test(own), "NoChildrenLinked draws the sentence");
  assert.equal((states.match(/home\.noChildren["']/g) ?? []).length, 1, "the sentence is drawn in one place");
  const sw = states.slice(states.indexOf("export function NobodyStudying"));
  assert.equal((sw.match(/<NoChildrenLinked\b/g) ?? []).length, 1);
  const branch = sw.slice(sw.indexOf('case "noChildren":'), sw.indexOf("default:"));
  assert.ok(branch.includes("<NoChildrenLinked"), "NobodyStudying draws it only in the noChildren branch");
});

check("every family page that can say 'No children are linked' decides with the one rule first (emptyRosterState)", () => {
  // the hook every page but Tuition uses runs the rule (and the read Tuition reads)
  const hook = read("src/components/family/useEmptyRoster.ts");
  assert.ok(hook.includes("emptyRosterState(") && hook.includes("useLeftChildren(") && hook.includes("asksLeftChildren("));
  // whoever renders the sentence's component or the state switch reaches it through the rule
  for (const f of ALL) {
    if (f.file === "src/components/family/AllLeftStates.tsx") continue;
    if (/<NoChildrenLinked\b/.test(f.text)) {
      assert.ok(f.text.includes("emptyRosterState("), `${f.file} draws "No children are linked" without emptyRosterState`);
    }
    if (/<NobodyStudying\b/.test(f.text)) {
      assert.ok(f.text.includes("useEmptyRoster("), `${f.file} draws the empty-roster states without useEmptyRoster`);
    }
  }
  // the four bar pages and Tuition: each draws the shared states (never a sentence of its own)
  assert.ok(read("src/pages/FamilyDashboard.tsx").includes("<NobodyStudying"), "the home");
  assert.ok(read("src/pages/StudentLessonReports.tsx").includes("<NobodyStudying"), "the class reports");
  assert.ok(read("src/pages/StudentAssignments.tsx").includes("<FamilyNoChildShown"), "Homework");
  assert.ok(read("src/pages/StudentDashboard.tsx").includes("<FamilyNoChildShown"), "the Schedule");
  assert.ok(read("src/components/family/FamilyNoChildShown.tsx").includes("<NobodyStudying"));
  assert.ok(read("src/pages/Tuition.tsx").includes("<NoChildrenLinked"), "Tuition");
  // and the class reports no longer decide by the roster alone ("kids.length === 0" straight to the sentence)
  assert.ok(!/kids\.length === 0 \? \(\s*<EmptyState/.test(read("src/pages/StudentLessonReports.tsx")));
});

check("the family words these pages draw exist in the copy files (no key the copy lacks)", () => {
  const keyLike = /^[a-z]+(\.[A-Za-z_]+)+$/;
  // the shared components: every key-shaped string is a family (or navigation) key
  for (const path of ["src/components/family/AllLeftStates.tsx", "src/components/family/FamilyNoChildShown.tsx"]) {
    const text = read(path);
    const literals = [...text.matchAll(/"([^"\n]+)"/g)].map((m) => m[1]).filter((s) => keyLike.test(s));
    assert.ok(literals.length > 5, `${path}: found its keys`);
    for (const k of literals) assert.ok(k in familyCopy || k in navCopy, `${path}: "${k}" is not in family.ts or navigation.ts`);
  }
  // the pages: every FamilyBi key, biText key and familyCopy[...] key
  for (const path of ["src/pages/StudentLessonReports.tsx", "src/pages/FamilyDashboard.tsx", "src/pages/Tuition.tsx"]) {
    const text = read(path);
    const keys = [
      ...[...text.matchAll(/<FamilyBi\s+k="([^"]+)"/g)].map((m) => m[1]),
      ...[...text.matchAll(/biText\("([^"]+)"/g)].map((m) => m[1]),
      ...[...text.matchAll(/familyCopy\["([^"]+)"\]/g)].map((m) => m[1]),
    ];
    for (const k of keys) assert.ok(k in familyCopy, `${path}: "${k}" is not in family.ts`);
  }
  // Tuition's state words: every state has a family key
  for (const k of ["settled", "overpaid", "settled_later", "settled_in", "underpaid", "unpaid", "open"]) {
    assert.ok(`tuition.state.${k}` in familyTuitionCopy, k);
  }
});

check("the bill's state says the same thing in both languages: 'Part paid', never 'Underpaid' (R10 Minor 3)", () => {
  assert.equal(familyTuitionCopy["tuition.state.underpaid"].en, "Part paid");
  assert.equal(familyTuitionCopy["tuition.state.underpaid"].vi, "Đã thanh toán một phần");
  assert.equal(familyTuitionCopy["tuition.state.open"].en, "Nothing charged yet");
  // the family statement takes its English from the family copy, not the admin badge's words
  const tuition = read("src/pages/Tuition.tsx");
  assert.ok(!tuition.includes("getIvoryTuitionStatusBadge("), "Tuition draws the family's words");
  assert.ok(tuition.includes("familyStateWords("));
});

check("the home, Tuition and the shared hook read the school's month, not the device's (R10 Minor 4)", () => {
  assert.ok(read("src/components/family/useEmptyRoster.ts").includes("monthsOffered(monthKey())"));
  assert.ok(!read("src/pages/FamilyDashboard.tsx").includes('dayjs().format("YYYY-MM")'));
  const child = read("src/pages/Tuition.tsx");
  const fn = child.slice(child.indexOf("function ChildTuition"));
  assert.ok(fn.includes("const currentMonth = monthKey();"));
});

// ---- Aurelia C8 FAM (R11-FAMILY)

const HUY = "kid-left";

check("a remembered child is drawn on Homework / the Schedule only when the list of children studying now holds him (R11 Major 1)", () => {
  const shown = (o) => rememberedChildShown({ remembered: HUY, roster: ready(), family: true, settling: false, ...o });
  // every child has left: a COMPLETE list of nobody: none (the page says "has left"), never his pages
  assert.equal(shown({ roster: ready() }), "none");
  // another child studies now and the remembered one has left: none (the page chooses the one child, or asks)
  assert.equal(shown({ roster: ready(KHOI) }), "none");
  assert.equal(shown({ roster: ready(KHOI, KHANG) }), "none");
  // the list holds him: show (upper case or spaces in storage are the same child)
  assert.equal(shown({ roster: ready(KHOI, HUY) }), "show");
  assert.equal(shown({ remembered: ` ${KHOI.toUpperCase()} `, roster: ready(KHOI) }), "show");
  // the list still out: wait (the skeleton; no flash of a departed child's page before the answer)
  assert.equal(shown({ roster: { status: "pending" } }), "wait");
  // the list failed: only a child this login's last complete answer named (R5 Major 1); else none (the page says so)
  assert.equal(shown({ roster: { status: "failed", known: [HUY] } }), "show");
  assert.equal(shown({ roster: { status: "failed", known: [KHOI] } }), "none");
  assert.equal(shown({ roster: { status: "failed" } }), "none");
  // nothing remembered: none
  assert.equal(shown({ remembered: null }), "none");
  assert.equal(shown({ remembered: "  " }), "none");
});

check("the rule waits while the sign-in settles, and leaves a child's own login and staff as they were", () => {
  const base = { remembered: KHOI, family: false, settling: true };
  // whose login it is is not known yet: wait, unless the list already holds the child
  assert.equal(rememberedChildShown({ ...base, roster: { status: "pending" } }), "wait");
  assert.equal(rememberedChildShown({ ...base, roster: ready() }), "wait");
  assert.equal(rememberedChildShown({ ...base, roster: { status: "failed" } }), "wait");
  assert.equal(rememberedChildShown({ ...base, roster: ready(KHOI) }), "show");
  // settled and not a family login (the child's own, staff): the remembered child, whatever the list says
  for (const roster of [{ status: "pending" }, ready(), ready(KHANG), { status: "failed" }]) {
    assert.equal(rememberedChildShown({ remembered: KHOI, roster, family: false, settling: false }), "show");
  }
  // "family" is asksLeftChildren's: a login whose role could not be read gets the family rule, a child's does not
  assert.equal(asksLeftChildren(null, false), true);
  assert.equal(asksLeftChildren("student", false), false);
});

check("on a complete list the pages and the shell agree: drawn exactly when the shell keeps the child (rememberedChild.ts)", () => {
  for (const ids of [[], [KHOI], [KHOI, KHANG], [KHOI, HUY], [HUY]]) {
    for (const remembered of [HUY, KHOI]) {
      const kept = keepRememberedChild(remembered, { students: ids.map((id) => ({ id })), complete: true });
      const page = rememberedChildShown({ remembered, roster: ready(...ids), family: true, settling: false });
      assert.equal(page === "show", kept === remembered, `${remembered} in [${ids.join(", ")}]`);
    }
  }
});

check("Homework and the Schedule take their child through that rule, never straight from the stored choice (R11 Major 1)", () => {
  const hook = read("src/components/family/useRememberedChildShown.ts");
  assert.ok(hook.includes("rememberedChildShown(") && hook.includes("useFamilyRoster(") && hook.includes("asksLeftChildren("));
  for (const path of ["src/pages/StudentAssignments.tsx", "src/pages/StudentDashboard.tsx"]) {
    const text = read(path);
    assert.ok(text.includes("useRememberedChildShown()"), `${path} asks the rule`);
    assert.ok(!/const\s*\{[^}]*\bstudentId\b[^}]*\}\s*=\s*useStudentProfile\(\)/.test(text), `${path} reads the stored choice's id on its own`);
    assert.ok(/[!=]== "wait"/.test(text), `${path} draws its skeleton while the rule waits`);
  }
  // one child studying now: a remembered child the list does not hold counts as none chosen (that child is chosen)
  const nochild = read("src/components/family/FamilyNoChildShown.tsx");
  assert.ok(/if \(chosen\.current \|\| !onlyChild \|\| listed\) return;/.test(nochild));
});

check("a failed list of children is said in the header's words, with the page's own Try again (R11 Minor 2)", () => {
  const nochild = read("src/components/family/FamilyNoChildShown.tsx");
  const from = nochild.indexOf('family.roster.status === "failed"');
  const failed = nochild.slice(from, nochild.indexOf("<NobodyStudying", from));
  assert.ok(from > 0 && failed.includes("<ErrorState") && failed.includes('k="switcher.failed"') && failed.includes("onRetry={family.retry}"));
  assert.ok(!("noChild.rosterFailed" in familyCopy), "the second wording is gone");
  const body = familyCopy["noChild.rosterFailedBody"];
  assert.ok(!/at the top/i.test(body.en) && !/phía trên/.test(body.vi), "no pointer to a Try again the header may not draw");
});

check("a has-left state says money and where first, the page's rule last as a caption (R11 Minor 3)", () => {
  const states = read("src/components/family/AllLeftStates.tsx");
  const withBills = states.slice(states.indexOf("export function AllLeftWithBills"), states.indexOf("export function NoChildrenLinked"));
  const body = withBills.slice(withBills.indexOf("body={"), withBills.indexOf("action={"));
  const money = body.indexOf("moneyLine ?");
  const where = body.indexOf("home.oneLeftBodyMonth");
  const rule = body.indexOf("<OnlyStudying");
  assert.ok(money >= 0 && where > money && rule > where, "money, then where, then the page's rule");
  const noBills = states.slice(states.indexOf("export function AllLeftNoBills"), states.indexOf("export function AllLeftWithBills"));
  assert.ok(noBills.indexOf("left.noBillsBody") >= 0 && noBills.indexOf("left.noBillsBody") < noBills.indexOf("<OnlyStudying"));
  const only = states.slice(states.indexOf("function OnlyStudying"), states.indexOf("export function AllLeftNoBills"));
  assert.ok(only.includes('<p className="text-hec-caption">'), "the rule is a caption");
});

check("Class reports leaves its description out from the first render with nobody studying now (R11 Minor 4: no jump)", () => {
  assert.ok(/const quietState = empty\.state !== null;/.test(read("src/pages/StudentLessonReports.tsx")));
});

check("the preview can start a family screen with a child remembered on the device (&remember=)", () => {
  const main = readFileSync(join(REPO, "preview/visual-ux/main.tsx"), "utf8");
  assert.ok(main.includes('get("remember")') && main.includes('localStorage.setItem("selected_student_id", remember)'));
});

// ---- Aurelia C9 FAM (R12-FAMILY)

const MORE_PAGES = [
  { path: "src/pages/StudentJournal.tsx", page: "journal", nav: "family.journal", what: "page.what.journal" },
  { path: "src/pages/StudentVideos.tsx", page: "videos", nav: "family.videos", what: "page.what.videos" },
  { path: "src/pages/StudentClassGallery.tsx", page: "gallery", nav: "family.classGallery", what: "page.what.gallery" },
  { path: "src/pages/StudentResources.tsx", page: "resources", nav: "family.resources", what: "page.what.resources" },
];

check("a page about one child: its child, a wait, the parent's state, or its own words (childPageView, R12 Minor 2)", () => {
  const view = (o) => childPageView({ studentId: undefined, hydrated: true, settling: false, shown: "none", role: "family", ...o });
  // the rule gave a child: that child's page, for any login
  assert.equal(view({ studentId: KHOI, shown: "show" }), "child");
  assert.equal(view({ studentId: KHOI, shown: "show", role: "student" }), "child");
  // a family login with no child shown (every child has left, several to choose from, the list failed): the parent's
  // state (FamilyNoChildShown), never the child's "choose a profile"
  assert.equal(view({}), "family");
  // a login whose role could not be read once the sign-in settled: the family rule, as everywhere
  assert.equal(view({ role: null }), "family");
  assert.equal(view({ role: undefined }), "family");
  // a child's own login and staff with no child: the page's own words, as before
  assert.equal(view({ role: "student" }), "own");
  assert.equal(view({ role: "admin" }), "own");
  assert.equal(view({ role: "teacher" }), "own");
  // not known yet whose page it is: the skeleton, never a "choose" sentence or the parent's state that flashes
  assert.equal(view({ hydrated: false }), "wait");
  assert.equal(view({ settling: true, role: null }), "wait");
  assert.equal(view({ settling: true, role: "student" }), "wait");
  assert.equal(view({ shown: "wait" }), "wait");
  // a blank id is no child
  assert.equal(view({ studentId: "  " }), "family");
});

check("the More sheet's pages follow the bar's rule end to end: a departed child remembered is never their child (R12 Minor 2)", () => {
  // the hook's two steps, as useRememberedChildShown runs them, for a family whose remembered child has left
  const page = (roster, remembered = HUY) => {
    const shown = rememberedChildShown({ remembered, roster, family: true, settling: false });
    const studentId = shown === "show" ? remembered : undefined;
    return { studentId, view: childPageView({ studentId, hydrated: true, settling: false, shown, role: "family" }) };
  };
  // every child has left: the parent's state (has left, with the way to the bills), no child's page
  assert.deepEqual(page(ready()), { studentId: undefined, view: "family" });
  // two study now: the parent's state ("choose at the top"); one studies now: the parent's state picks him
  assert.deepEqual(page(ready(KHOI, KHANG)), { studentId: undefined, view: "family" });
  assert.deepEqual(page(ready(KHOI)), { studentId: undefined, view: "family" });
  // the list still out: the skeleton; the list failed and he was not in this login's last complete answer: the failure
  assert.deepEqual(page({ status: "pending" }), { studentId: undefined, view: "wait" });
  assert.deepEqual(page({ status: "failed", known: [KHOI] }), { studentId: undefined, view: "family" });
  // a child the list holds: his page
  assert.deepEqual(page(ready(KHOI), KHOI), { studentId: KHOI, view: "child" });
});

check("Journal, Videos, Class gallery and Resources take their child through the rule and draw the parent's state (R12 Minor 2)", () => {
  const hook = read("src/components/family/useRememberedChildShown.ts");
  assert.ok(hook.includes("childPageView(") && hook.includes("view };"), "the hook hands the pages their view");
  for (const { path, page } of MORE_PAGES) {
    const text = read(path);
    assert.ok(text.includes("useRememberedChildShown()"), `${path} asks the rule`);
    assert.ok(!/useStudentProfile\(\)/.test(text), `${path} reads the stored choice on its own`);
    assert.ok(text.includes(`<FamilyNoChildShown page="${page}" />`), `${path} draws the parent's state`);
    assert.ok(/view === "family"/.test(text), `${path} draws it for a family login with no child shown`);
    assert.ok(/view === "wait"|view === "own"/.test(text), `${path} never says "choose" before it is known whose page it is`);
  }
  // Resources: the linked_user_id lookup has no "studying now" test, so it never runs for a family login (the rule decides)
  const res = read("src/pages/StudentResources.tsx");
  const lookup = res.slice(res.indexOf('queryKey: ["resolve-student-id"'), res.indexOf("queryFn:", res.indexOf('queryKey: ["resolve-student-id"')));
  assert.ok(/enabled:[^\n]*!authLoading && !asksLeftChildren\(role, false\)/.test(lookup), "the lookup waits for the role and is off for a family");
  // the parent's state knows the four pages: their menu names as titles, what they show in a sentence
  const nochild = read("src/components/family/FamilyNoChildShown.tsx");
  const states = read("src/components/family/AllLeftStates.tsx");
  for (const { page, nav, what } of MORE_PAGES) {
    assert.ok(nochild.includes(`${page}: navCopy["${nav}"]`), `${page}: the menu's name`);
    assert.ok(nochild.includes(`${page}: "${what}"`) && states.includes(`${page}: "${what}"`), `${page}: what it shows`);
    assert.ok(nav in navCopy, nav);
    const entry = familyCopy[what];
    assert.ok(entry && entry.en && entry.vi && entry.draft === true, `${what}: English with a Vietnamese draft`);
  }
});

check("the family title names the child from the list the rule trusts, also when that list fails mid-visit (R12 Minor 3)", () => {
  const confirmed = [
    { id: KHOI, full_name: "Lê Minh Khôi", date_of_birth: null },
    { id: KHANG, full_name: "Lê Minh Khang", date_of_birth: null },
  ];
  // the list answered, then a later read of it failed (an incomplete answer replaces the complete one): the rule still
  // shows Khôi, named from this login's last complete answer, and so does the title
  for (const answer of [{ students: null, complete: false }, { students: [], complete: false }]) {
    const view = rosterView({ asked: true, answer, failed: false, confirmed });
    assert.equal(view.roster.status, "failed");
    assert.equal(rememberedChildShown({ remembered: KHOI, roster: view.roster, family: true, settling: false }), "show");
    assert.equal(rosterChildName(view.kids, KHOI), "Lê Minh Khôi");
  }
  // a live answer names its own children; upper case or spaces in storage are the same child
  const live = rosterView({ asked: true, answer: { students: [{ id: KHOI, full_name: " Lê Minh Khôi " }], complete: true }, failed: false });
  assert.equal(rosterChildName(live.kids, ` ${KHOI.toUpperCase()} `), "Lê Minh Khôi");
  // nobody named: no name (the page never guesses one), and the rule shows no child then either
  assert.equal(rosterChildName(live.kids, KHANG), null);
  assert.equal(rosterChildName([{ id: KHOI, full_name: "  " }], KHOI), null);
  assert.equal(rosterChildName(live.kids, null), null);
  // every time the rule shows a family's child, the list it trusts names him (so the title can)
  const views = [
    rosterView({ asked: true, answer: { students: confirmed, complete: true }, failed: false }),
    rosterView({ asked: true, answer: { students: null, complete: false }, failed: false, confirmed }),
    rosterView({ asked: true, answer: undefined, failed: true, confirmed: confirmed.slice(0, 1) }),
  ];
  for (const v of views) {
    for (const remembered of [KHOI, KHANG, HUY]) {
      if (rememberedChildShown({ remembered, roster: v.roster, family: true, settling: false }) === "show") {
        assert.ok(rosterChildName(v.kids, remembered), `${remembered} shown under a name`);
      }
    }
  }
  // useChildAudience reads that list (useFamilyRoster) through rosterChildName, not a lookup of its own
  const audience = read("src/components/student/familyAudience.ts");
  assert.ok(audience.includes("useFamilyRoster(") && audience.includes("rosterChildName(roster.kids, studentId)"));
  assert.ok(!audience.includes("loadMyStudents"), "no second lookup of the children");
});

check("the has-left and choose-a-child states are the shared EmptyState with its icon; no copy of it is left (R12 Minor 4)", () => {
  for (const f of ALL) assert.ok(!/\bStateFrame\b/.test(f.text), `${f.file} still holds the family's copy of EmptyState`);
  const states = read("src/components/family/AllLeftStates.tsx");
  assert.equal((states.match(/<EmptyState\s+as="h2"\s+icon=\{DoorOpen\}/g) ?? []).length, 2, "both has-left states: an open door");
  const nochild = read("src/components/family/FamilyNoChildShown.tsx");
  assert.ok(/<EmptyState\s+as="h2"\s+icon=\{User\}/.test(nochild), "choose at the top: a person");
  // the child's own page names no "what": no body, never the kind's default "When there is something to show ..."
  assert.ok(/\)\s*:\s*\(\s*false\s*\)/.test(nochild));
  // Tuition's month with no lessons says so with its icon, not the inbox
  const tuition = read("src/pages/Tuition.tsx");
  assert.ok(tuition.includes("icon={noBill ? CalendarX2 : Receipt}"));
});

check("the preview reaches the More pages, the failed list mid-visit and the shell's picker from the URL alone (R12)", () => {
  const screens = readFileSync(join(REPO, "preview/visual-ux/screens/c7fam.ts"), "utf8");
  for (const [id, path] of [["c7fam-journal", "/student/journal"], ["c7fam-videos", "/student/videos"], ["c7fam-gallery", "/student/class-gallery"], ["c7fam-resources", "/student/resources"]]) {
    assert.ok(screens.includes(`"${id}": { role: "family", path: "${path}"`), id);
  }
  assert.ok(screens.includes('r === "failnow"'), "&roster=failnow");
  const main = readFileSync(join(REPO, "preview/visual-ux/main.tsx"), "utf8");
  assert.ok(main.includes('get("picker") === "1"') && main.includes("{PICKER ? <Suspense fallback={null}><ProfilePicker /></Suspense> : null}"));
  assert.ok(main.includes('<Route path="/student/journal" element={<StudentJournal />} />'));
});

// ---- Aurelia C10 FAM (R13-FAMILY)

const CHILD_PAGE_KEYS = Object.keys(familyCopy).filter((k) => k.startsWith("childPage."));

check("a family login reads the child's pages in both languages, whatever the child's age; a child's login as before (R13 Minor 1)", () => {
  // the one place the language rule lives: the band's viBeneath (Bi, useCopy, BiText, LkText, readingLine all read it)
  const band = read("src/hooks/useAgeBand.tsx");
  assert.ok(/const viBeneath = band === "early" \|\| band === "young" \|\| viSwitch \|\| role === "family";/.test(band));
  // the child's own switch is left out for a family login (it would change nothing the parent can see)
  assert.ok(/const ageLocksLanguage = band === "early" \|\| band === "young" \|\| role === "family";/.test(read("src/components/student/band/LookChoice.tsx")));
});

check("the parent's words for the child's pages: English with a Vietnamese draft, never the child's 'your teacher' or 'My' (R13 Minor 1)", () => {
  assert.ok(CHILD_PAGE_KEYS.length >= 30, "the family's words for Homework and the four More pages");
  for (const k of CHILD_PAGE_KEYS) {
    const e = familyCopy[k];
    assert.ok(e.en && e.vi && e.draft === true, `${k}: English with a Vietnamese draft`);
    assert.ok(!/\byour (teachers?|classmates|homework|speaking|resources|class|first|latest)\b/i.test(e.en), `${k} speaks to the child: ${e.en}`);
    assert.ok(!/^My\b/.test(e.en) && !/\bYou\b/.test(e.en), `${k} is the child's voice: ${e.en}`);
    // the Vietnamese never asks the child to do something ("Con thử ... nhé")
    assert.ok(!/\bnhé\b/.test(e.vi) && !/^Con /.test(e.vi), `${k}: ${e.vi}`);
  }
  // a title names the child in both languages; its no-name twin is the menu's name for the page
  for (const page of ["journal", "videos", "res"]) {
    const t = familyCopy[`childPage.${page}.title`];
    assert.ok(t.en.includes("{name}") && t.vi.includes("{name}"), `childPage.${page}.title`);
    assert.equal(fill(t.en, { name: "Khôi" }).startsWith("Khôi's "), true);
  }
  assert.equal(familyCopy["childPage.journal.titleNoName"].en, navCopy["family.journal"].en);
  assert.equal(familyCopy["childPage.videos.titleNoName"].en, navCopy["family.videos"].en);
  assert.equal(familyCopy["childPage.res.titleNoName"].en, navCopy["family.resources"].en);
  // the child's own words are unchanged (only the family-login branch moved)
  assert.equal(studentCopy["hwl.empty.body"].en, "When your teacher sets homework, it appears here.");
  assert.equal(studentCopy["lk.journal.title"].en, "My journals");
  assert.equal(wallsCopy["videos.title"].en, "My videos");
});

check("Homework with a child shown speaks to the parent: the family branch only (R13 Minor 1)", () => {
  const view = read("src/components/student/homework/HomeworkView.tsx");
  assert.ok(view.includes("const forParent = audience.family;"));
  // the sentence under the title is left out while the list is empty (the empty state says it), for the parent only
  assert.ok(/description=\{isLoading \|\| isError \|\| \(forParent && assignments\.length === 0\) \? undefined : sentence\}/.test(view));
  for (const k of ["childPage.hw.emptyBody", "childPage.hw.waiting", "childPage.hw.doneBody", "childPage.hw.errorTitle", "childPage.hw.errorBody", "childPage.hw.loading", "childPage.hw.label"]) {
    assert.ok(view.includes(`"${k}"`), `${k} is drawn`);
  }
  // each family word replaces the child's only when forParent; the child's key stays for the child
  for (const k of ["hwl.empty.body", "hwl.done.body", "next.error", "hwl.error.body", "hwl.section.waiting"]) {
    assert.ok(view.includes(`"${k}"`), `${k} is still the child's`);
  }
  // the grown-up page for every band (the early page is a Grade 1 child's), the plain finish line, no card offer
  assert.ok(view.includes('if (band === "early" && !forParent) {'));
  assert.ok(view.includes('<FinishState band={forParent ? "junior" : band} />') && view.includes('!forParent && band === "junior" && dueCards > 0'));
  // the family title's Vietnamese in the sans, as under every family title
  assert.ok(/always\s+viClassName="font-sans"/.test(view));
  // a parent opens a homework to read it: "Open", never "Start"
  const card = read("src/components/student/homework/HomeworkCard.tsx");
  assert.ok(/forParent && looked\.cta === "hwl\.cta\.start" \? \{ \.\.\.looked, cta: "hwl\.cta\.open" as const \} : looked/.test(card));
  assert.equal((view.match(/forParent=\{forParent\}/g) ?? []).length, 5, "every list of cards (four) and the card in them");
});

check("the More sheet's pages with a child shown name him and speak to the parent (R13 Minor 1)", () => {
  const journal = read("src/components/student/StudentJournal.tsx");
  assert.ok(journal.includes("useChildAudience()") && journal.includes('"childPage.journal.title"') && journal.includes('"childPage.journal.subNamed"'));
  assert.ok(journal.includes('"lk.journal.title"'), "the child's own title stays the child's");
  const videos = read("src/pages/StudentVideos.tsx");
  assert.ok(videos.includes("useChildAudience()") && videos.includes('"childPage.videos.title"') && videos.includes('"childPage.videos.foot"'));
  assert.ok(videos.includes("<VideoProgressCard studentId={studentId} forParent={family} />") && videos.includes("forParent={family} />)"));
  const progress = read("src/components/video-homework/VideoProgressCard.tsx");
  assert.ok(progress.includes('"childPage.videos.journey"') && progress.includes('"childPage.videos.checkedMany"'));
  const wall = read("src/components/video-homework/ClassVideoWall.tsx");
  assert.ok(wall.includes("v.mine && !forParent ?"), "the child's own video under the child's name, never 'You'");
  const gallery = read("src/pages/StudentClassGallery.tsx");
  assert.ok(gallery.includes('kid && !family ? wallsCopy["classWall.title.kid"]'), "the class's 'Class gallery', never the young child's 'Our class wall'");
  assert.ok(gallery.includes('"childPage.gallery.sub"') && gallery.includes("forParent={family}"));
  assert.ok(read("src/components/student/ClassWorkGallery.tsx").includes('"childPage.gallery.emptyBody"'));
  const res = read("src/pages/StudentResources.tsx");
  for (const k of ["childPage.res.title", "childPage.res.emptyNoneTitle", "childPage.res.emptyNoneBody", "childPage.res.emptyNoMatch", "childPage.res.errorTitle"]) assert.ok(res.includes(`"${k}"`), k);
  // the page hooks stay above every early return (React #310): the audience is read before the family state returns
  for (const path of ["src/pages/StudentVideos.tsx", "src/pages/StudentClassGallery.tsx", "src/pages/StudentResources.tsx"]) {
    const text = read(path);
    assert.ok(text.indexOf("useChildAudience()") < text.indexOf('if (view === "family")'), `${path}: the hook before the early return`);
  }
  assert.ok(journal.indexOf("useChildAudience()") < journal.indexOf("if (isCreating || editingId)"));
});

check("Homework and the Schedule draw by the hook's view: one decision (childPageView) for all six pages (R13 Minor 5)", () => {
  const hw = read("src/pages/StudentAssignments.tsx");
  assert.ok(hw.includes("const { studentId, view } = useRememberedChildShown();"));
  assert.ok(hw.includes('view === "child" && studentId ?') && hw.includes('view === "wait" ?') && hw.includes('view === "family" ?'));
  const dash = read("src/pages/StudentDashboard.tsx");
  assert.ok(dash.includes("const { studentId, view } = useRememberedChildShown();"));
  assert.ok(dash.includes('view !== "wait" ?') && dash.includes('view === "family" ?') && dash.includes('view === "own" && role === "student"'));
  for (const text of [hw, dash]) {
    assert.ok(!text.includes("asksLeftChildren("), "no copy of the family rule");
    assert.ok(!/rememberedShown|shown ===|authLoading/.test(text), "no copy of the wait rule");
  }
  // and the view is the tested function's, for every login
  assert.ok(read("src/components/family/useRememberedChildShown.ts").includes("childPageView({ studentId, hydrated: isHydrated === true, settling, shown, role })"));
});

check("the gallery's Vietnamese says 'của' once (R13 Minor 5)", () => {
  const what = { what: familyCopy["page.what.gallery"].vi };
  for (const k of ["left.onlyStudying", "noChild.chooseTopBody"]) {
    const vi = fill(familyCopy[k].vi, what);
    assert.ok(!/của\s+\S+\s+của\b/.test(vi) && !/của lớp của/.test(vi), `${k}: ${vi}`);
    assert.equal((vi.match(/(^|\s)của(\s|$)/g) ?? []).length, 1, `${k}: ${vi}`);
  }
});

check("the portrait's homework box holds in dark: a card surface and a hairline, not the sunken well (R13 Minor 3)", () => {
  const portrait = read("src/components/family/portrait/ChildPortrait.tsx");
  const box = portrait.match(/<div data-portrait-practice="" className="max-w-prose rounded-r-hec-md[^"]*">/)?.[0] ?? "";
  assert.ok(box.includes("bg-hec-surface") && box.includes("border-hec-line") && box.includes("border-l-hec-brass"), box);
  assert.ok(!box.includes("bg-hec-sunken") && !box.includes("dark:"), box);
});

check("Tuition keeps the month and its year together in a title and sets its Vietnamese in the sans (R13 Minor 4)", () => {
  const tuition = read("src/pages/Tuition.tsx");
  assert.ok(tuition.includes('const monthTitle = monthLabel.replace(/ /g, "\\u00A0");'));
  for (const k of ["tuition.noBill.title", "tuition.none.title", "tuition.failed.title", "tuition.documents"]) {
    assert.ok(new RegExp(`k="${k.replace(/\./g, "\\.")}" vars=\\{\\{ month: monthTitle \\}\\} viVars=\\{viMonth\\} viClassName=\\{TITLE_VI\\}`).test(tuition), `${k}: the month whole, the Vietnamese in the sans`);
    // "tháng" and the month are one unit in the Vietnamese
    assert.ok(familyTuitionCopy[k].vi.includes("tháng\u00A0{month}"), k);
    const en = fill(familyTuitionCopy[k].en, { month: "December\u00A02026" });
    assert.ok(en.includes("December\u00A02026"));
  }
  assert.ok(tuition.includes('const TITLE_VI = "font-sans text-hec-small";'));
  const bi = read("src/components/family/tuition/TuitionCopy.tsx");
  assert.ok(bi.includes("const secondaryClass = enClassName ?? viClassName;") && bi.includes('className={cn("block text-hec-small font-normal text-hec-ink-soft", secondaryClass)}'));
});

check("the home's Homework row names and selects its child; the reports' code is fetched on demand (R13 section 5)", () => {
  const portrait = read("src/components/family/portrait/ChildPortrait.tsx");
  assert.ok(portrait.includes('note="links.homeworkNoteNamed"') && portrait.includes("onClick={() => onOpenHomework?.()}"));
  assert.ok(familyCopy["links.homeworkNoteNamed"].en.includes("{name}") && familyCopy["links.homeworkNoteNamed"].vi.includes("{name}"));
  const home = read("src/pages/FamilyDashboard.tsx");
  assert.ok(/onOpenHomework=\{\(\) => \{\s*if \(studentId !== kid\.id\) setStudentId\(kid\.id\);\s*\}\}/.test(home), "the app's one selection, as the tabs set it");
  // not on every visit: no fetch on mount, only on the intent (pointer, press, focus) and before the carry. C11 FAM:
  // the portrait's one effect only calls off a pending wait (R14 Minor 5); it fetches nothing.
  const effects = [...portrait.matchAll(/useEffect\(([\s\S]*?)\n  \);/g)].map((m) => m[1]);
  assert.equal(effects.length, 1, "one effect: the reports row's clean-up");
  assert.ok(!/loadReportsCode|import\(|supabase|fetch/.test(effects[0]), "nothing fetched when the portrait mounts");
  assert.equal((portrait.match(/import\("@\/pages\/StudentLessonReports"\)/g) ?? []).length, 1);
  assert.ok(portrait.includes("onPointerEnter={onIntent}") && portrait.includes("onPointerDown={onIntent}") && portrait.includes("onFocus={onIntent}"));
  assert.ok(portrait.includes("void loadReportsCode().then(go, go);") && portrait.includes("p.timer = window.setTimeout(go, REPORTS_WAIT_MS);"));
});

check("the two preview fixtures show what they are named for, or say they do not (R13 Minor 5)", () => {
  const screens = readFileSync(join(REPO, "preview/visual-ux/screens/c7fam.ts"), "utf8");
  // the homework answer per child: the departed child's quiz is always planted, and asking for it is an error
  assert.ok(screens.includes("get_student_homeworks: (args: any) => homeworkFor(args?.p_student_id ?? null, failNow)"));
  assert.ok(/if \(studentId === LEFT_CHILD_ID\) \{[\s\S]*?data-preview-error/.test(screens));
  assert.ok(!screens.includes("homeworkRpc:"), "no answer that ignores which child is asked");
  // &roster=failnow: the next page (the header mounts afresh), then a check of the frame
  assert.ok(screens.includes("window.setTimeout(openThePageAgain, 300);"));
  assert.ok(screens.includes('window.history.pushState({ usr: null, key: "c10fam-next-page", idx }, "", "/__preview-next-page");'));
  assert.ok(screens.includes('document.documentElement.setAttribute("data-preview-ready", "")') && screens.includes('"data-preview-error",'));
  // the home scrolled to the portrait's "To do at home" box, for its dark frame (R13 Minor 3)
  assert.ok(screens.includes('"c10fam-home": {') && screens.includes('if (param("at") === "practice") scrollToPractice();'));
  assert.ok(screens.includes('document.querySelector<HTMLElement>("[data-portrait-practice]")'));
  // main.tsx's `*` route sends an unknown address straight back to the screen's own
  const main = readFileSync(join(REPO, "preview/visual-ux/main.tsx"), "utf8");
  assert.ok(main.includes('<Route path="*" element={screen === "not-found" ? <NotFound /> : <Navigate to={path + window.location.search} replace />} />'));
});

// ---- Aurelia C11 FAM (R14-FAMILY) --------------------------------------------------------------------------------

/**
 * The journal page RENDERED (react-dom/server) for a family login and for a child's own login. Its data parts are
 * stubbed: who is signed in (useChildAudience), the band's language rule (useAgeBand), and the journal package's list,
 * editor and viewer (the list draws which journal it reads, for whom, whether for a parent and whether it may edit, and
 * the parent's empty state it was given). Everything else is the app's own code: PageHeader, the tabs, Button, FamilyBi,
 * the copy.
 */
async function renderJournal() {
  const requireFromRepo = createRequire(join(REPO, "package.json"));
  const { build } = requireFromRepo("esbuild");
  const STUBS = {
    "@/components/student/familyAudience": "export const useChildAudience = () => globalThis.__c11Audience;",
    "@/hooks/useAgeBand": 'export const useAgeBand = () => ({ viBeneath: !!(globalThis.__c11Audience && globalThis.__c11Audience.family), band: "junior" });',
    "@/components/journal/JournalList": `import { createElement } from "react";
      export function JournalList(p) {
        return createElement("section", { "data-list": p.type ?? "", "data-student": p.studentId ?? "", "data-parent": p.forParent ? "1" : "", "data-edit": p.onEdit ? "1" : "" },
          p.emptyTitle ?? null, p.emptyBody ?? null, p.emptyAction ?? null);
      }`,
    "@/components/journal/JournalEditor": 'export function JournalEditor() { return "EDITOR"; }',
    "@/components/journal/JournalViewer": "export function JournalViewer() { return null; }",
  };
  const out = await build({
    absWorkingDir: REPO,
    stdin: {
      contents: `
        import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { MemoryRouter } from "react-router-dom";
        import { StudentJournal } from "@/components/student/StudentJournal";
        export function render(audience, studentId) {
          globalThis.__c11Audience = audience;
          return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(StudentJournal, { studentId })));
        }`,
      resolveDir: REPO,
      loader: "tsx",
    },
    bundle: true, write: false, format: "cjs", platform: "node", packages: "external", logLevel: "silent", jsx: "automatic",
    define: { "import.meta.env": "{}" },
    plugins: [{ name: "c11-journal-stubs", setup(b) {
      b.onResolve({ filter: /^@\// }, (a) =>
        a.path in STUBS ? { path: a.path, namespace: "c11-stub" } : b.resolve(resolve(REPO, "src", a.path.slice(2)), { resolveDir: a.resolveDir, kind: "import-statement" }));
      b.onLoad({ filter: /.*/, namespace: "c11-stub" }, (a) => ({ contents: STUBS[a.path], loader: "js", resolveDir: REPO }));
    } }],
  });
  const dir = mkdtempSync(join(REPO, "node_modules", ".family-child-switch-journal-"));
  const file = join(dir, "journal.cjs");
  writeFileSync(file, out.outputFiles[0].contents);
  let mod;
  try {
    mod = requireFromRepo(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // react-dom/server says useLayoutEffect does nothing on the server (the router, the tabs): expected here, not a fault
  const quiet = console.error;
  console.error = (...a) => { if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) quiet(...a); };
  try {
    return {
      familyNamed: mod.render({ family: true, childName: "Khôi" }, "kid-khoi"),
      familyOther: mod.render({ family: true, childName: "Châu" }, "kid-chau"),
      familyNoName: mod.render({ family: true, childName: null }, "kid-khoi"),
      child: mod.render({ family: false, childName: null }, "kid-khoi"),
    };
  } finally {
    console.error = quiet;
  }
}
const journalHtml = await renderJournal();
/** the visible words left once every Vietnamese line with its English beneath is taken out, and every tag */
const unpaired = (html) =>
  html
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<span lang="vi"[^>]*>[^<]+<\/span><span[^>]*>[^<]+<\/span>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&amp;|&quot;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

check("a family login's journal is ONE list, the notes about the child shown, and offers no write (R14 Major 1, rendered)", () => {
  const html = journalHtml.familyNamed;
  // one list: the "student" journals of the child shown, read for a parent, nothing to edit
  const lists = [...html.matchAll(/<section data-list="([^"]*)" data-student="([^"]*)" data-parent="([^"]*)" data-edit="([^"]*)"/g)];
  assert.deepEqual(lists.map((m) => m.slice(1)), [["student", "kid-khoi", "1", ""]]);
  // no tabs (Personal was the parent's own notes, Class every class's), no button at all: no "+ Personal", no "Collaborate"
  assert.ok(!html.includes('role="tablist"') && !html.includes("<button"), "no tabs and no write");
  assert.ok(!html.includes("EDITOR"));
  for (const word of ["Personal", "Collaborate", "Class Journals", "Notes your child keeps", "About Me"]) assert.ok(!html.includes(word), word);
  // what the page shows, said, in both languages (Vietnamese first); the title names the child
  assert.ok(html.includes('<span lang="vi">Nhật ký của Khôi</span><span class="block text-hec-small font-normal text-hec-ink-soft font-sans">Khôi&#x27;s journal</span>'));
  assert.ok(html.includes('<span lang="vi">Những gì thầy cô viết về Khôi.</span><span class="block text-hec-small font-normal text-hec-ink-soft">What the teachers write about Khôi.</span>'));
  // the parent's empty state: what is not shown (never "none exists"), and where the teachers' word on each lesson is
  assert.ok(html.includes('<span lang="vi">Chưa có ghi chép nào về Khôi để hiển thị</span><span class="block text-hec-small font-normal text-hec-ink-soft font-sans">No notes to show about Khôi yet</span>'));
  assert.ok(html.includes('href="/student/lesson-reports?student=kid-khoi"'), "the class reports of THIS child");
  // every visible line is Vietnamese with its English beneath: nothing left once the pairs are taken out
  assert.equal(unpaired(html), "");
});

check("each child's journal page is that child's: another child, another list, another name (R14 Major 1)", () => {
  const html = journalHtml.familyOther;
  assert.ok(html.includes('data-list="student" data-student="kid-chau" data-parent="1"'));
  assert.ok(html.includes('<span lang="vi">Nhật ký của Châu</span><span') && html.includes('<span lang="vi">Chưa có ghi chép nào về Châu để hiển thị</span><span'));
  assert.ok(!html.includes("Khôi") && !html.includes("kid-khoi"));
  assert.ok(html.includes('href="/student/lesson-reports?student=kid-chau"'));
  assert.equal(unpaired(html), "");
  // the list has not named him yet: the menu's name and "your child", never an empty name
  const bare = journalHtml.familyNoName;
  assert.ok(bare.includes('<span lang="vi">Nhật ký</span><span') && bare.includes('<span lang="vi">Những gì thầy cô viết về con.</span><span'));
  assert.ok(bare.includes('<span lang="vi">Chưa có ghi chép nào về con để hiển thị</span><span') && !bare.includes("{name}"));
  assert.equal(unpaired(bare), "");
});

check("a child's own login keeps its journals: three tabs, '+ Personal' and 'Collaborate', its own words (R14 Major 1)", () => {
  const html = journalHtml.child;
  assert.ok(html.includes('role="tablist"') && html.includes('aria-label="Which journals"'));
  for (const word of ["My journals", "Personal", "About Me", "Class Journals", "Collaborate"]) assert.ok(html.includes(`<span>${word}</span>`), word);
  assert.equal((html.match(/<button[^>]*class="inline-flex/g) ?? []).length, 2, "the two writes");
  assert.ok(html.includes('data-list="personal" data-student="" data-parent="" data-edit="1"'), "the first tab, as before");
  assert.ok(!html.includes('lang="vi"') && !html.includes("What the teachers write"));
});

check("the journal page's source: the family branch returns before the editor; the list's parent branch writes nothing (R14 Major 1)", () => {
  const journal = read("src/components/student/StudentJournal.tsx");
  const familyBranch = journal.slice(journal.indexOf("if (family) {"), journal.indexOf("if (isCreating || editingId)"));
  assert.ok(familyBranch.length > 200 && journal.indexOf("if (family) {") < journal.indexOf("if (isCreating || editingId)"));
  assert.ok(!/setIsCreating|setEditingId|onEdit=|JournalEditor|UnderlineTabs/.test(familyBranch), "no write, no tabs for a family login");
  assert.equal((familyBranch.match(/<JournalList\b/g) ?? []).length, 1);
  assert.ok(/type="student"\s+studentId=\{studentId\}/.test(familyBranch) && familyBranch.includes("forParent"));
  const list = read("src/components/journal/JournalList.tsx");
  assert.ok(list.includes("{!forParent && onEdit && isOwner[entry.id] && ("), "no Edit for a parent");
  assert.ok(list.includes("{forParent ? null : isOwner[entry.id] ? ("), "no Delete or Leave for a parent");
  assert.ok(list.includes('if (!forParent) toast.error("Error loading entries"'), "the failure said once, in place");
  // the parent's states each carry their own sentence (else EmptyState adds its English default)
  assert.ok(list.includes('body={forParent ? <FamilyBi k="childPage.journal.noMatchBody"'), "the filtered state's sentence");
  assert.ok(list.includes("<EmptyState kind=\"none\" title={emptyTitle} body={emptyBody} action={emptyAction} compact />"));
  assert.ok(list.includes("longEn(entry.created_at)") && list.includes("longVi(entry.created_at)"), "the date in both forms");
  // every note names who wrote it (lead note, C11): a teacher's account, or the account signed in now. Only those two
  // can save a note about a child (RLS student_journal_insert: the owner, and a linked student or a teacher's role).
  assert.ok(list.includes('k={entry.owner_user_id === user?.id ? "childPage.journal.byThisAccount" : "childPage.journal.byTeacher"}'));
  const rls = readFileSync(join(REPO, "supabase/migrations/20251101045236_004626b2-c170-49ef-84f9-20b957389e14.sql"), "utf8");
  const insert = rls.slice(rls.indexOf('CREATE POLICY "student_journal_insert"'), rls.indexOf('CREATE POLICY "class_journal_insert"'));
  assert.ok(/owner_user_id = auth\.uid\(\)/.test(insert) && /linked_user_id = auth\.uid\(\)/.test(insert) && /has_role\(auth\.uid\(\), 'teacher'\)/.test(insert), "the rule the author line rests on");
  for (const k of ["childPage.journal.byTeacher", "childPage.journal.byThisAccount"]) assert.ok(familyCopy[k].en && familyCopy[k].vi && familyCopy[k].draft, k);
  // the parent's words: what the page shows, never what the old tabs claimed
  assert.ok(!("childPage.journal.aboutChild" in familyCopy));
  assert.ok(!/keeps/.test(familyCopy["childPage.journal.sub"].en) && familyCopy["childPage.journal.subNamed"].en.includes("teachers"));
  for (const k of ["childPage.journal.emptyTitle", "childPage.journal.emptyTitleNoName"]) assert.ok(familyCopy[k].en.includes("to show"), k);
});

check("the parent's Videos: grades, dates and counts in both languages, no emoji, loading and Try again (R14 Minors 1, 2, 7)", () => {
  const progress = read("src/components/video-homework/VideoProgressCard.tsx");
  // every grade the scores can give has the parent's words
  const keys = [...progress.matchAll(/^\s+"?([A-Za-z ]+)"?: "(childPage\.videos\.grade\.[A-Za-z]+)",$/gm)].map((m) => [m[1], m[2]]);
  for (const band of VIDEO_GRADE_BANDS) {
    const k = keys.find(([value]) => value === band.value)?.[1];
    assert.ok(k && familyCopy[k]?.vi, `${band.value}: a family grade with its Vietnamese`);
  }
  assert.ok(progress.includes("dayEn(s.date)") && progress.includes("dayVi(s.date)"), "the family's date form");
  assert.ok(progress.includes('"childPage.videos.inVideos"') && fill(familyCopy["childPage.videos.inVideos"].en, { n: 2 }) === "In 2 videos");
  // no emoji for a parent: each Emoji of the card is behind forParent
  assert.equal((progress.match(/<Emoji>/g) ?? []).length, 2);
  assert.equal((progress.match(/forParent \? null : <Emoji>/g) ?? []).length, 2);
  assert.ok(progress.includes("forParent ? <SkeletonCard") && progress.includes("if (isError && forParent)") && progress.includes("onRetry={() => void refetch()}"));
  const wall = read("src/components/video-homework/ClassVideoWall.tsx");
  assert.ok(wall.includes("{forParent ? null : <Emoji>🌟 </Emoji>}"));
  assert.ok(wall.includes('biText("childPage.videos.play", { name: v.student_name })') && wall.includes("dayEn(v.submitted_at)"));
  // the hearts are the owner's decision: untouched (still sent with the child's id)
  assert.ok(wall.includes('videoDb.rpc("toggle_video_heart", { p_video: id, p_student: studentId })'));
});

check("Resources for a parent says once that nothing is shared: no count of 0, no search, a title and one sentence (R14 Minor 3)", () => {
  const res = read("src/pages/StudentResources.tsx");
  assert.ok(res.includes("const parentNothing = family && resources.length === 0;"));
  assert.ok(/description=\{\s*parentNothing\s*\?\s*undefined/.test(res), "no '0 things to explore'");
  assert.ok(res.includes("hidden={parentNothing}"), "no search box that can find nothing");
  assert.ok(/title=\{<FamilyBi k="childPage\.res\.emptyNoneTitle"[^}]*\}\s*body=\{<FamilyBi k="childPage\.res\.emptyNoneBody"/.test(res), "a title and its sentence");
  assert.ok(!/[.!?] \S/.test(familyCopy["childPage.res.emptyNoneTitle"].en), "the title is one phrase, not a paragraph");
  assert.ok(!/[.!?] \S/.test(familyCopy["childPage.res.emptyNoMatch"].en));
  assert.ok(res.includes('retryLabel: biText("home.retry")'), "Try again in both languages");
});

check("the portrait's reports row: busy while it waits, at once when the code is here, the wait called off when the parent leaves (R14 Minor 5)", () => {
  const portrait = read("src/components/family/portrait/ChildPortrait.tsx");
  assert.ok(portrait.includes("busy={openingReports}") && portrait.includes("aria-busy={busy || undefined}"));
  assert.ok(portrait.includes('<RotateCw className="h-5 w-5 shrink-0 text-hec-ink-soft motion-safe:animate-spin" aria-hidden />'));
  assert.ok(/if \(reportsReady\) \{\s*carryNow\(\);\s*return;\s*\}/.test(portrait), "the code is here: carry at once");
  // the clean-up: the timer cleared and the wait cancelled when the address or the child changes, or the portrait goes
  assert.ok(/window\.clearTimeout\(p\.timer\);\s*pendingReports\.current = null;\s*\}\s*setOpeningReports\(false\);\s*\},\s*\[locationKey, child\.id\],/.test(portrait));
  assert.ok(portrait.includes("if (p.cancelled || pendingReports.current !== p) return;"), "a late answer never carries");
});

console.log(`PASS ${pass} cases: the address names the child, only this family's children, late answers never paint`);
