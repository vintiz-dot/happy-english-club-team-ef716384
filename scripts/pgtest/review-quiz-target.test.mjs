// Run with: node scripts/pgtest/review-quiz-target.test.mjs   (Node 22.6+ strips the TypeScript types itself)
//
// Owner, 10 Dec 2026: a teacher signed in on the school computer opened a family's Zalo report link (/r/<token>),
// pressed "Review quiz" and landed on a child's homework page saying "Choose a child at the top of the page".
// src/lib/reviewQuizTarget.ts decides where that button goes; a SOURCE check keeps LessonReports and the homework page
// using it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { reviewQuizTarget } from "../../src/lib/reviewQuizTarget.ts";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); pass++; } catch (e) { console.log(`  FAIL  ${name} :: ${e.message}`); fail++; } };
const TOKEN = "0123456789abcdef0123456789abcdef";

t("signed-in reports (no link): the homework, whoever reads", () => {
  for (const role of ["student", "family", "teacher", "admin", null]) assert.equal(reviewQuizTarget(null, true, role), "homework");
});
t("parent link, teacher or admin signed in: never the child's homework page", () => {
  assert.equal(reviewQuizTarget(TOKEN, true, "teacher"), "staff");
  assert.equal(reviewQuizTarget(TOKEN, true, "admin"), "staff");
});
t("parent link, nobody signed in: sign in as the child", () => {
  assert.equal(reviewQuizTarget(TOKEN, false, null), "signin");
});
t("parent link, child or family signed in: the homework", () => {
  assert.equal(reviewQuizTarget(TOKEN, true, "student"), "homework");
  assert.equal(reviewQuizTarget(TOKEN, true, "family"), "homework");
});
t("LessonReports draws the button through reviewQuizTarget", () => {
  const src = readFileSync(resolve(repo, "src/components/student/LessonReports.tsx"), "utf8");
  assert.match(src, /reviewQuizTarget\(linkToken/);
  // Two places name the homework page, both inside ReviewQuizLink: the link for a signed-in child or family, and the
  // page the one-tap sign-up lands on from a parent's link (10 Dec 2026).
  assert.equal((src.match(/\/student\/assignments\?homework=/g) || []).length, 2, "the homework page is named only inside ReviewQuizLink");
  const quiz = src.slice(src.indexOf("function ReviewQuizLink"), src.indexOf("function LessonReportCard"));
  assert.equal((quiz.match(/\/student\/assignments\?homework=/g) || []).length, 2, "both inside ReviewQuizLink");
  assert.match(quiz, /target === "signin" && linkSignIn/, "the sign-up is offered only when nobody is signed in");
});
t("the homework page tells staff whose page it is instead of 'Choose a child'", () => {
  const src = readFileSync(resolve(repo, "src/pages/StudentAssignments.tsx"), "utf8");
  assert.match(src, /role === "teacher" \|\| role === "admin"/);
  assert.match(src, /\/teacher\/assignments/);
});
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
