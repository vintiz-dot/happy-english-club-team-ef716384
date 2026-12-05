// Speaking journey screens' arithmetic (src/lib/speakingJourney.ts, 5 Dec 2026): periods, coverage and confidence,
// per-lesson averages that an absence cannot drag down, a robust trend, and the class view. Made-up data.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = await build({ entryPoints: [resolve(repo, "src/lib/speakingJourney.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "sj-view-")), "m.mjs");
writeFileSync(file, out.outputFiles[0].text);
const J = await import(pathToFileURL(file).href);
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---- periods
eq("1 week ends today, 7 days", J.periodRange("1w", "2026-12-05"), { from: "2026-11-29", to: "2026-12-05" });
eq("4 weeks", J.periodRange("4w", "2026-12-05"), { from: "2026-11-08", to: "2026-12-05" });
eq("2 months", J.periodRange("2m", "2026-12-05"), { from: "2026-10-06", to: "2026-12-05" });
eq("2 months from the 31st clamps to the shorter month", J.periodRange("2m", "2026-12-31"), { from: "2026-11-01", to: "2026-12-31" });
eq("custom as given", J.periodRange("custom", "2026-12-05", { from: "2026-09-01", to: "2026-10-15" }), { from: "2026-09-01", to: "2026-10-15" });
eq("custom backwards falls back to 4 weeks", J.periodRange("custom", "2026-12-05", { from: "2026-10-15", to: "2026-09-01" }), J.periodRange("4w", "2026-12-05"));
eq("custom with a bad date falls back", J.periodRange("custom", "2026-12-05", { from: "2026-02-30", to: "2026-03-01" }), J.periodRange("4w", "2026-12-05"));
eq("the period before has the same length", J.previousRange({ from: "2026-11-29", to: "2026-12-05" }), { from: "2026-11-22", to: "2026-11-28" });
eq("Hanoi's day turns at 17:00 UTC", [J.hanoiToday(new Date("2026-12-05T16:59:00Z")), J.hanoiToday(new Date("2026-12-05T17:00:00Z"))], ["2026-12-05", "2026-12-06"]);

// ---- one child
const row = (date, sec, o = {}) => ({
  report_id: `r-${date}`, student_id: o.sid ?? "bee", class_id: "venus", session_id: `s-${date}`, session_date: date,
  attended: o.attended ?? true, confirmed_s: String(sec), named_s: String(o.named ?? sec), tapped_s: String(o.tapped ?? 0),
  turns: o.turns ?? Math.round(sec / 3), words: o.words ?? Math.round(sec * 2), distinct_words: o.distinct ?? Math.round(sec),
  questions: o.q ?? 0, longest_turn_s: "4", other_lang_turns: o.vi ?? 0, likely_s: o.likely ?? "0", lesson_duration_s: "5400",
  lesson_child_s: String(o.child ?? 600), lesson_attributed_s: String(o.attr ?? 420), lesson_groups: 20, lesson_groups_answered: o.ans ?? 15,
});
const absent = { ...row("2026-11-20", 0, { attended: false }) };
const s = J.summarize([row("2026-11-10", 60, { q: 2 }), row("2026-11-13", 90, { vi: 3 }), absent, row("2026-11-24", 120), row("2026-11-27", 150)]);
eq("an absence (not heard) is not a lesson observed", [s.lessonsObserved, s.lessonsHeard], [4, 4]);
eq("talk time and the per-lesson average", [s.seconds, s.secondsPerLesson], [420, 105]);
eq("words per turn shown from 10 turns", J.one(s.wordsPerTurn), "6");
eq("English share from the turns", J.pct(s.englishShare), "98 %");
eq("coverage over the child's lessons, each lesson once", [J.pct(s.coverage.share), s.coverage.lessons], ["70 %", 4]);
eq("70 % over 4 lessons is high confidence", s.confidence, "high");
const t = J.trendOf(s);
eq("a steady rise reads as up, fitted by date (81 s over the period)", [t.direction, Math.round(t.change), t.lessons], ["up", 81, 4]);
ok("the trend sentence carries the numbers", J.trendSentence(t) === "Talk time a lesson rose by about 1 min 21 s from the first to the last of 4 lessons.", J.trendSentence(t));
const odd = J.summarize([row("2026-11-10", 60), row("2026-11-13", 62), row("2026-11-17", 900), row("2026-11-20", 61), row("2026-11-24", 63)]);
eq("one odd lesson cannot swing the trend (Theil-Sen)", J.trendOf(odd).direction, "steady");
eq("low coverage: no trend", J.trendOf(J.summarize([1, 2, 3, 4, 5].map((d) => row(`2026-11-0${d}`, d * 60, { attr: 30 })))), null);
eq("under 4 lessons: no trend", J.trendOf(J.summarize([row("2026-11-10", 60), row("2026-11-13", 90)])), null);
eq("confidence words", [J.confidenceOf(0.65, 4), J.confidenceOf(0.65, 3), J.confidenceOf(0.29, 9), J.confidenceOf(null, 2), J.confidenceOf(0.9, 0)],
  ["high", "medium", "low", "none", "none"]);
eq("few turns: no words per turn", J.summarize([row("2026-11-10", 9)]).wordsPerTurn, null);

// ---- comparison
const before = J.summarize([row("2026-10-10", 50), row("2026-10-13", 50)]);
eq("against the period before (both medium or better)", J.compare(s, before).direction, "up");
eq("a low period is never compared", J.compare(s, J.summarize([row("2026-10-10", 50, { attr: 10 })])), null);
eq("a small change is 'about the same'", J.compare(J.summarize([row("2026-11-10", 55), row("2026-11-12", 55)]), before).direction, "steady");

// ---- class
const cls = [
  ...["2026-11-24", "2026-11-27", "2026-12-01", "2026-12-04"].flatMap((d) => [
    row(d, 120, { sid: "bee" }), row(d, 30, { sid: "max" }), row(d, 0, { sid: "kim" }), row(d, 10, { sid: "tom" }), row(d, 5, { sid: "ana" }),
  ]),
  row("2026-11-10", 100, { sid: "bee" }),
];
const v = J.classView(cls, { from: "2026-11-22", to: "2026-12-05" });
eq("every child of the period", v.children.map((c) => c.studentId).sort(), ["ana", "bee", "kim", "max", "tom"]);
eq("coverage counts each lesson once, not once per child", [v.coverage.lessons, J.pct(v.coverage.share)], [4, "70 %"]);
eq("the most-heard quarter's share (2 of 5 children)", J.pct(v.topQuarterShare), "91 %");
ok("a child present in well-covered lessons with nothing tied is listed", v.children.find((c) => c.studentId === "kim").notHeardYet);
ok("a child heard is not", !v.children.find((c) => c.studentId === "ana").notHeardYet);
eq("the period before is read for each child", v.children.find((c) => c.studentId === "bee").before.seconds, 100);
eq("the class median a lesson", v.medianSecondsPerLesson, 10);

eq("talk time words", [J.talkTime(45), J.talkTime(125), J.talkTime(3720), J.talkTime(null)], ["45 s", "2 min 05 s", "1 h 02 min", "-"]);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
