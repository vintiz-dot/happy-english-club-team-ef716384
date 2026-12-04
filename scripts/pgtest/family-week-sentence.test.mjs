// Run with: node scripts/pgtest/family-week-sentence.test.mjs
//
// Aurelia C10 FAM (R13-FAMILY section 5: "still no weekSentence test"): the family home's sentence about a child's
// week (src/components/family/weekSentence.ts, pure: no React, no data access, no clock) and the ONE rule that decides
// whether a count of lessons may be presented as the whole register (registerFraming). Every branch listed in the
// module's header is held here, in both languages: what the sentence says, that it names the child by the given name,
// that a register that may be short is never presented as complete (and says why: a class left, or a failed read),
// that Late counts as attended and Absent / Excused never do, that a failed register read says nothing about the week,
// and that a Vietnamese line never carries an English month or weekday name.
//
// C11 FAM (R14-FAMILY Minor 4): a date in the sentence is one unit: its parts are joined by a no-break space, so the
// home's band never breaks "on Wed / 2 Dec." again (familyDates.ts, every short form).
//
// The module imports the family copy and the date helpers through the app's "@/" alias, so it is bundled with esbuild
// (as the other family suites do) and run as it is; nothing is stubbed.
import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const bundle = await build({
  absWorkingDir: repo,
  stdin: {
    contents: `
      export { weekSentence, registerFraming, givenName, isAttended } from "@/components/family/weekSentence";
      export { dayEn, dayVi, longEn, shortEn } from "@/components/family/familyDates";
      export { familyCopy } from "@/lib/copy/family";
      export { fill } from "@/lib/copy/student";`,
    resolveDir: repo,
  },
  bundle: true, write: false, format: "cjs", platform: "node", packages: "external", logLevel: "silent",
  define: { "import.meta.env": "{}" },
  plugins: [{ name: "alias", setup(b) {
    b.onResolve({ filter: /^@\// }, ({ path, resolveDir }) => b.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind: "import-statement" }));
  } }],
});
const directory = mkdtempSync(join(repo, "node_modules", ".family-week-sentence-"));
const modulePath = join(directory, "week-sentence.cjs");
writeFileSync(modulePath, bundle.outputFiles[0].contents);
let mod;
try {
  mod = require(modulePath);
} finally {
  unlinkSync(modulePath);
  rmdirSync(directory);
}
const { weekSentence, registerFraming, givenName, isAttended, dayEn, dayVi, longEn, shortEn, familyCopy, fill } = mod;

let pass = 0;
const check = (name, fn) => {
  fn();
  pass += 1;
  console.log(`  PASS  ${name}`);
};

const NAME = "Lê Minh Khôi";
const GIVEN = "Khôi";
const MON = "2026-11-23";
const TUE = "2026-11-24";
const THU = "2026-11-26";
const SAT = "2026-11-28";
/** the copy entry's sentence with these values, English and Vietnamese (the Vietnamese date in numbers) */
const said = (k, en, vi = en) => ({ en: fill(familyCopy[k].en, en), vi: fill(familyCopy[k].vi, vi) });
const week = (o) => weekSentence({ fullName: NAME, marks: [], mayBeShort: false, noteDay: null, ...o });
const mark = (date, status) => ({ date, status });

check("the given name is the last word of a Vietnamese name (Lê Minh Khôi is Khôi), spaces ignored", () => {
  assert.equal(givenName("Lê Minh Khôi"), "Khôi");
  assert.equal(givenName("  Lê Bảo   Châu "), "Châu");
  assert.equal(givenName("Anna"), "Anna");
});

check("attended is Present or Late, never Absent or Excused", () => {
  assert.equal(isAttended("Present"), true);
  assert.equal(isAttended("Late"), true);
  assert.equal(isAttended("Absent"), false);
  assert.equal(isAttended("Excused"), false);
});

check("a failed register read says nothing about the week; with nothing else to say, no sentence at all", () => {
  assert.equal(week({ marks: null }), null);
  // even when the register may be short: there is no count, so no caveat either
  assert.equal(week({ marks: null, mayBeShort: true }), null);
  // a note this week is still said, with no caveat (there is no count beside it)
  const s = week({ marks: null, mayBeShort: true, noteDay: THU });
  assert.deepEqual(s.lines, [said("week.s.note", { day: dayEn(THU) }, { day: dayVi(THU) })]);
  assert.equal(s.caveat, null);
});

check("no lesson marked yet: said plainly, by the given name; 'shown' with the caveat when the register may be short", () => {
  assert.deepEqual(week({}), { lines: [said("week.s.empty", { name: GIVEN })], caveat: null });
  const short = week({ mayBeShort: true });
  assert.deepEqual(short.lines, [said("week.s.emptyShown", { name: GIVEN })]);
  assert.deepEqual(short.caveat, said("att.mayBeShortBand", { name: GIVEN }));
});

check("one lesson attended (Present or Late): the day in each language's form", () => {
  for (const status of ["Present", "Late"]) {
    assert.deepEqual(week({ marks: [mark(TUE, status)] }).lines, [
      said("week.s.one", { name: GIVEN, day: dayEn(TUE) }, { name: GIVEN, day: dayVi(TUE) }),
    ]);
  }
  const short = week({ marks: [mark(TUE, "Present")], mayBeShort: true });
  assert.deepEqual(short.lines, [said("week.s.shownOne", { name: GIVEN, day: dayEn(TUE) }, { name: GIVEN, day: dayVi(TUE) })]);
  assert.ok(short.caveat, "never presented as the whole register");
});

check("one lesson not attended: the register's own mark, in words, never a judgement", () => {
  const absent = week({ marks: [mark(TUE, "Absent")] });
  assert.deepEqual(absent.lines, [
    said(
      "week.s.oneMarked",
      { name: GIVEN, day: dayEn(TUE), mark: familyCopy["week.mark.Absent"].en },
      { name: GIVEN, day: dayVi(TUE), mark: familyCopy["week.mark.Absent"].vi },
    ),
  ]);
  const excused = week({ marks: [mark(TUE, "Excused")], mayBeShort: true });
  assert.deepEqual(excused.lines, [
    said(
      "week.s.shownOneMarked",
      { name: GIVEN, day: dayEn(TUE), mark: familyCopy["week.mark.Excused"].en },
      { name: GIVEN, day: dayVi(TUE), mark: familyCopy["week.mark.Excused"].vi },
    ),
  ]);
});

check("two or more lessons: both / all / none / some, counted from the marks (Late attended)", () => {
  assert.deepEqual(week({ marks: [mark(MON, "Present"), mark(THU, "Late")] }).lines, [said("week.s.both", { name: GIVEN })]);
  assert.deepEqual(week({ marks: [mark(MON, "Present"), mark(TUE, "Present"), mark(THU, "Late")] }).lines, [
    said("week.s.all", { name: GIVEN, n: 3 }),
  ]);
  assert.deepEqual(week({ marks: [mark(MON, "Absent"), mark(THU, "Excused")] }).lines, [said("week.s.none", { name: GIVEN, n: 2 })]);
  assert.deepEqual(week({ marks: [mark(THU, "Present"), mark(MON, "Absent"), mark(SAT, "Late")] }).lines, [
    said("week.s.some", { name: GIVEN, a: 2, n: 3 }),
  ]);
});

check("a register that may be short is never presented as complete: 'shown', with the caveat (R4 one rule)", () => {
  for (const marks of [[mark(MON, "Present"), mark(THU, "Present")], [mark(MON, "Absent"), mark(THU, "Absent")], [mark(MON, "Present"), mark(TUE, "Absent"), mark(THU, "Present")]]) {
    const s = week({ marks, mayBeShort: true });
    const a = marks.filter((m) => isAttended(m.status)).length;
    assert.deepEqual(s.lines, [said("week.s.shown", { name: GIVEN, a, n: marks.length })]);
    assert.deepEqual(s.caveat, said("att.mayBeShortBand", { name: GIVEN }));
    for (const line of s.lines) assert.ok(!/\b(both|all|none)\b/.test(line.en), "no word that claims the whole register");
  }
});

check("the caveat names a failed read as a failed read, not as a class the child left (round 5)", () => {
  const unread = week({ marks: [mark(MON, "Present"), mark(THU, "Present")], mayBeShort: true, shortCause: "unread" });
  assert.deepEqual(unread.caveat, said("att.mayBeShortUnread", { name: GIVEN }));
  const ended = week({ marks: [mark(MON, "Present"), mark(THU, "Present")], mayBeShort: true, shortCause: "ended" });
  assert.deepEqual(ended.caveat, said("att.mayBeShortBand", { name: GIVEN }));
  // unknown cause: the wording before round 5 ("ended")
  assert.deepEqual(week({ marks: [], mayBeShort: true }).caveat, said("att.mayBeShortBand", { name: GIVEN }));
});

check("registerFraming is the one rule: complete unless told otherwise; the list's caveat has no name in it", () => {
  for (const v of [false, null, undefined]) assert.deepEqual(registerFraming(v), { complete: true, caveat: null });
  assert.deepEqual(registerFraming(true), { complete: false, caveat: said("att.mayBeShort", {}) });
  assert.deepEqual(registerFraming(true, { where: "band", name: "Châu" }).caveat, said("att.mayBeShortBand", { name: "Châu" }));
  // no name given: the parent's own words for the child, never an empty name
  const nameless = registerFraming(true, { where: "band" }).caveat;
  assert.ok(!nameless.en.includes("{name}") && nameless.en.includes("your child"));
  assert.ok(!nameless.vi.includes("{name}"));
});

check("a note from this week follows the register's sentence, its day in each language's form", () => {
  const s = week({ marks: [mark(MON, "Present"), mark(THU, "Present")], noteDay: THU });
  assert.deepEqual(s.lines, [said("week.s.both", { name: GIVEN }), said("week.s.note", { day: dayEn(THU) }, { day: dayVi(THU) })]);
});

check("every line is filled in both languages, and a Vietnamese line never carries an English month or weekday", () => {
  const cases = [
    week({}), week({ mayBeShort: true }), week({ marks: [mark(SAT, "Present")] }), week({ marks: [mark(SAT, "Absent")] }),
    week({ marks: [mark(SAT, "Excused")], mayBeShort: true, shortCause: "unread" }),
    week({ marks: [mark(MON, "Late"), mark(SAT, "Present")], noteDay: SAT }),
    week({ marks: [mark(MON, "Absent"), mark(TUE, "Present"), mark(SAT, "Present")], mayBeShort: true }),
  ];
  const ENGLISH = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Mon|Tue|Wed|Thu|Fri|Sat|Sun)/;
  for (const s of cases) {
    for (const line of [...s.lines, ...(s.caveat ? [s.caveat] : [])]) {
      assert.ok(line.en && line.vi, "both languages");
      assert.ok(!/[{}]/.test(line.en) && !/[{}]/.test(line.vi), `unfilled: ${line.en} / ${line.vi}`);
      assert.ok(!ENGLISH.test(line.vi), `English date words in the Vietnamese: ${line.vi}`);
    }
  }
  assert.equal(dayVi(SAT), "T7\u00A028/11");
});

check("a date is one unit: no breakable space inside it, in either language, so a line never splits 'Wed / 2 Dec' (R14 Minor 4)", () => {
  const NBSP = "\u00A0";
  const days = [MON, TUE, THU, SAT, "2026-12-02", "2026-12-02T08:00:00+00:00", "2026-11-30T23:30:00Z"];
  for (const d of days) {
    for (const [name, f] of [["dayEn", dayEn], ["dayVi", dayVi], ["longEn", longEn], ["shortEn", shortEn]]) {
      const s = f(d);
      assert.ok(!/[ \t\u2009\u202F]/.test(s), `${name}(${d}) has a breakable space: ${JSON.stringify(s)}`);
      assert.ok(s.includes(NBSP), `${name}(${d}) joins its parts: ${JSON.stringify(s)}`);
    }
  }
  // the words are unchanged, only the space between them (Wed 2 Dec 2026 on the Hanoi clock)
  assert.equal(dayEn("2026-12-02").replace(/\u00A0/g, " "), "Wed 2 Dec");
  assert.equal(dayVi("2026-12-02").replace(/\u00A0/g, " "), "T4 02/12");
  assert.equal(longEn("2026-12-02").replace(/\u00A0/g, " "), "2 December 2026");
  assert.equal(shortEn("2026-12-02").replace(/\u00A0/g, " "), "2 Dec");
  // and in the sentence: the line can break before the date, never inside it
  const s = week({ marks: [mark("2026-12-02", "Present")] });
  assert.ok(s.lines[0].en.endsWith(`on Wed${NBSP}2${NBSP}Dec.`), s.lines[0].en);
  assert.ok(s.lines[0].vi.endsWith(`buổi T4${NBSP}02/12.`), s.lines[0].vi);
});

check("the full name never appears in a sentence (the given name does), and the child is the subject, not the reader", () => {
  const s = week({ marks: [mark(MON, "Present"), mark(TUE, "Absent"), mark(THU, "Present")] });
  for (const line of s.lines) {
    assert.ok(!line.en.includes(NAME) && line.en.includes(GIVEN));
    assert.ok(!/\byou\b/i.test(line.en), "the parent is told about the child; the sentence never addresses the child");
  }
});

console.log(`\nfamily week sentence: ${pass} passed`);
