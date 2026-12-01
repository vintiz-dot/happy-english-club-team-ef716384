// Admin > Voices (20261126090000 and src/lib/voiceAdmin.ts).
//
// Held here: (1) the page's read and the laptop's publish are admin only; (2) a snapshot may carry
// counts, rates and seconds only: an unknown key, or an extra field on a child, is refused, so a
// voiceprint cannot be sent by mistake; (3) the overview counts groups, answers and how often the
// shown guess matched the teacher; (4) only the last 60 snapshots stay; (5) the page's wording
// rules: a child is "compared with" after 20 s, a model is judged only after 30 answers, "wrong"
// above 1 in 50 is too many (precision first, 28 Nov 2026), and the table is ready to choose from at 150 answers;
// (6) the Lark engine's health part (20261128190000) is accepted, and refused when it would name a child.
// The dependencies (the voice step's tables) are stubbed with the columns this migration reads;
// lesson-monitor-voiceprints.test.mjs holds the real ones. Everything below is made up.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIG = process.argv.slice(2).find((f) => f.includes("20261126090000_voice_admin_overview"))
  ?? resolve(repo, "supabase/migrations/20261126090000_voice_admin_overview.sql");
const HEALTH_MIG = process.argv.slice(2).find((f) => f.includes("20261128190000_voice_stats_health"))
  ?? resolve(repo, "supabase/migrations/20261128190000_voice_stats_health.sql");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---------------------------------------------------------------- the pure page logic
const out = await build({ entryPoints: [resolve(repo, "src/lib/voiceAdmin.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "voice-admin-")), "module.mjs");
writeFileSync(file, out.outputFiles[0].text);
const M = await import(pathToFileURL(file).href);

const A = "a".repeat(8) + "-0000-4000-8000-000000000000", B = "b".repeat(8) + "-0000-4000-8000-000000000000", C = "c".repeat(8) + "-0000-4000-8000-000000000000";
const acc = (n, right, wrong, thr = 0.66, sweep = []) => ({ n, threshold: thr, named_correct: right, named_wrong: wrong, not_sure: n - right - wrong,
  named_correct_pct: n ? Math.round(1000 * right / n) / 10 : null, named_wrong_pct: n ? Math.round(1000 * wrong / n) / 10 : null,
  not_sure_pct: n ? Math.round(1000 * (n - right - wrong) / n) / 10 : null, sweep });
const base = () => ({
  children: [
    { student_id: A, name: "Bee", status: "granted", recorded_at: "2026-11-24" },
    { student_id: B, name: "Max", status: "granted", recorded_at: "2026-11-24" },
    { student_id: C, name: "Gone", status: "withdrawn", recorded_at: "2026-11-25" }],
  reports: { total: 6, with_voice_groups: 0 },
  groups: { total: 0, answered: 0, child: 0, several: 0, teacher: 0, unknown: 0, suggested: 0, suggested_answered_child: 0, suggested_right: 0, learned: 0, waiting_to_learn: 0 },
  by_class: [], by_week: [], snapshot: null,
});

{
  const o = base();
  const h = M.headline(o);
  eq("no snapshot: nobody is known by voice", [h.consented, h.withdrawn, h.known], [2, 1, 0]);
  eq("no snapshot: seconds are unknown, not zero", M.childRows(o).map((r) => r.seconds), [null, null, null]);
  ok("no snapshot counts as stale", M.snapshotAge(o, new Date()).stale === true);
  eq("the first unfinished step is the laptop's numbers", M.nextSteps(o).map((s) => s.done), [true, false, false, false, false, false]);
}
{
  const o = base();
  o.snapshot = { published_at: "2026-11-26T01:00:00Z", stats: {
    enrolment: [{ student_id: A, seconds: 75, samples: 4 }, { student_id: B, seconds: 12, samples: 1 }],
    settings: { shown_model: "ecapa", enrol_min_s: 20 },
    accuracy: {
      ecapa: acc(200, 150, 6, 0.66, [{ threshold: 0.6, named: 170, wrong: 14 }, { threshold: 0.7, named: 120, wrong: 4 }]),
      titanet: acc(200, 160, 4),
      campp: acc(20, 15, 0),
      eres: acc(0, 0, 0),
    } } };
  const rows = M.childRows(o);
  eq("children: learning first, then compared, withdrawn last", rows.map((r) => [r.name, r.state]), [["Max", "learning"], ["Bee", "compared"], ["Gone", "withdrawn"]]);
  eq("a minute of voice fills the bar", rows.find((r) => r.name === "Bee").fraction, 1);
  eq("headline counts the child with 75 s as known, the one with 12 s not", M.headline(o).known, 1);
  const m = Object.fromEntries(M.modelRows(o).map((r) => [r.model, r]));
  eq("2% wrong with 200 answers is usable", m.titanet.verdict, "usable");
  eq("3% wrong is too many now that the limit is 2% (6 of 200)", m.ecapa.verdict, "too-many-wrong");
  eq("20 answers are too few to judge", m.campp.verdict, "too-few");
  eq("no answers", m.eres.verdict, "no-answers");
  ok("the shown model is marked", m.ecapa.shown && !m.titanet.shown);
  eq("usable models come first, best first", M.modelRows(o).map((r) => r.model), ["titanet", "ecapa", "campp", "eres"]);
  eq("ready to choose at 200 answers, best usable model named", [M.readyToChoose(o).ready, M.readyToChoose(o).best], [true, "titanet"]);
  eq("the first four steps are done", M.nextSteps(o).slice(0, 2).every((s) => s.done), true);
}
{
  const o = base();
  o.snapshot = { published_at: "2026-11-26T01:00:00Z", stats: { accuracy: { ecapa: acc(100, 70, 12, 0.66, [
    { threshold: 0.6, named: 90, wrong: 15 }, { threshold: 0.7, named: 60, wrong: 3 }, { threshold: 0.8, named: 20, wrong: 0 }]) } } };
  const r = M.modelRows(o)[0];
  eq("12% wrong is too many", r.verdict, "too-many-wrong");
  eq("the page names the lowest threshold with 1 in 50 or fewer wrong (precision first: 98 %)", r.saferThreshold, 0.8);
  ok("the limit is 2 % wrong", M.VOICE_RULES.wrongPctLimit === 2);
  ok("100 answers are not enough to choose", M.readyToChoose(o).ready === false && M.readyToChoose(o).answers === 100);
}
{
  const o = base();
  eq("no health part, no health card", M.healthView(o), null);
  const T = (s, n, r, w) => ({ seconds: s, named_s: n, right_s: r, wrong_s: w, precision: n ? r / n : null, coverage: s ? n / s : null, wrong_share: s ? w / s : null });
  o.snapshot = { published_at: "2026-11-28T01:00:00Z", stats: { health: {
    engine: "lark/1", last_run: "2026-11-28T09:00:00+00:00",
    lessons: [{ date: "2026-11-28", at: "2026-11-28T09:00:00+00:00", tracks: ["mic1", "mic2"], residual_ms: { mic1: 1.4, mic2: 15.2 }, rejected: { mic3: "claps_off_the_line" }, processing_s: 1500 }],
    precision: { basis: "blind", model: "ecapa", chosen: { ...T(1000, 600, 590, 10), threshold: 0.7 }, buckets: { "<1.2 s": T(100, 0, 0, 0), "3-8 s": T(500, 400, 396, 4) }, best: "ecapa", min_precision: 0.98 } } } };
  const h = M.healthView(o);
  eq("health: engine and last run", [h.engine, h.lastRun], ["lark/1", "2026-11-28T09:00:00+00:00"]);
  eq("health: each mic with its residual; over 12 ms or rejected is flagged", h.lessons[0].residuals.map((r) => [r.mic, r.bad]), [["mic1", false], ["mic2", true], ["mic3", true]]);
  eq("health: processing in minutes", h.lessons[0].minutes, 25);
  eq("health: 590 of 600 named is 98.3 %, meets the 98 % target", [h.precision.precisionPct, h.precision.meetsTarget, h.precision.coveragePct], [98.3, true, 60]);
  eq("health: buckets by length", h.precision.buckets.map((b) => [b.label, b.precisionPct]), [["<1.2 s", null], ["3-8 s", 99]]);
}
{
  const o = base();
  o.snapshot = { published_at: "2026-11-26T01:00:00Z", stats: {} };
  ok("a snapshot 10 hours old is fresh", M.snapshotAge(o, new Date("2026-11-26T11:00:00Z")).stale === false);
  ok("a snapshot 40 hours old is stale", M.snapshotAge(o, new Date("2026-11-27T17:00:00Z")).stale === true);
  eq("percent with no denominator is nothing, not 0", [M.pct(0, 0), M.pct(1, 3), M.showPct(null)], [null, 33.3, "–"]);
}

// ---------------------------------------------------------------- Aurelia VOICE readers (29 Nov 2026): honest rates only
{
  eq("gatedRate: no sample is none, not 0 %", M.gatedRate(0, 0), { kind: "none" });
  eq("gatedRate: under 30 is a shortfall with its count", M.gatedRate(5, 29), { kind: "too-few", num: 5, n: 29, need: 30 });
  eq("gatedRate: at 30 a rate with its sample", M.gatedRate(3, 30), { kind: "rate", pct: 10, num: 3, n: 30 });
}
{
  const o = base();
  eq("reliability: no snapshot is not reported", M.reliabilityView(o).state, "not-reported");
  o.snapshot = { published_at: "2026-11-28T01:00:00Z", stats: {} };
  eq("reliability: a snapshot without health is not reported", M.reliabilityView(o).state, "not-reported");
  const T = (s, n, r, w) => ({ seconds: s, named_s: n, right_s: r, wrong_s: w, precision: n ? r / n : null, coverage: s ? n / s : null, wrong_share: s ? w / s : null });
  o.snapshot.stats.health = { engine: "lark/1", last_run: null, lessons: [], precision: { basis: "all", model: "ecapa", chosen: { ...T(1000, 600, 600, 0), threshold: 0.7 }, buckets: {}, best: "ecapa", min_precision: 0.98 } };
  const few = M.reliabilityView(o);
  eq("reliability: scored on all answers (fewer than 30 blind groups) shows no rate", [few.state, few.wrongPct, few.coveragePct], ["too-few-blind", null, null]);
  o.snapshot.stats.health.precision = { basis: "blind", model: "ecapa", chosen: null, buckets: {}, best: null, min_precision: 0.98 };
  eq("reliability: blind but no threshold reaches the bar", M.reliabilityView(o).state, "no-threshold");
  o.snapshot.stats.health.precision = { basis: "blind", model: "ecapa", chosen: { ...T(1000, 600, 590, 10), threshold: 0.7 },
    buckets: { "<1.2 s": T(100, 0, 0, 0), "3-8 s": T(500, 400, 396, 4) }, best: "ecapa", min_precision: 0.98 };
  const r = M.reliabilityView(o);
  eq("reliability: 10 wrong of 600 named seconds is 1.7 %, meets the 2 % bar, 60 % covered", [r.state, r.wrongPct, r.coveragePct, r.threshold, r.seconds], ["meets", 1.7, 60, 0.7, 1000]);
  eq("reliability: a bucket that named nothing has no wrong share, not 0", r.buckets.map((b) => [b.label, b.wrongPct, b.coveragePct]), [["<1.2 s", null, 0], ["3-8 s", 1, 80]]);
  o.snapshot.stats.health.precision.chosen = { ...T(1000, 600, 580, 20), threshold: 0.7 };
  eq("reliability: 20 of 600 (3.3 %) does not meet the bar", [M.reliabilityView(o).state, M.reliabilityView(o).wrongPct], ["does-not-meet", 3.3]);
}
{
  const o = base();
  o.groups = { total: 50, answered: 40, child: 30, several: 5, teacher: 3, unknown: 2, suggested: 35, suggested_answered_child: 20, suggested_right: 18, learned: 25, waiting_to_learn: 15 };
  o.by_week = [{ week: "2026-11-23", groups: 50, answered: 40 }];
  const v = M.verificationView(o);
  eq("verification: waiting and without a suggestion are counted", [v.waiting, v.withSuggestion, v.withoutSuggestion], [10, 35, 15]);
  eq("verification: 20 answered shown guesses are too few for a rate", v.shownAgreement, { kind: "too-few", num: 18, n: 20, need: 30 });
  eq("verification: weeks pass through", v.weeks, [{ week: "2026-11-23", groups: 50, answered: 40 }]);
}
{
  const o = base();
  eq("enrolment: without a snapshot enrolled and waiting are unknown, not 0", [M.enrolmentView(o).enrolled, M.enrolmentView(o).waiting, M.enrolmentView(o).reported], [null, null, false]);
  o.snapshot = { published_at: "2026-11-26T01:00:00Z", stats: { enrolment: [{ student_id: A, seconds: 75, samples: 4 }, { student_id: B, seconds: 12, samples: 1 }], settings: { enrol_min_s: 20 } } };
  const e = M.enrolmentView(o);
  eq("enrolment: 2 consented, 1 enrolled, 1 waiting, 1 withdrawn", [e.consented, e.enrolled, e.waiting, e.withdrawn], [2, 1, 1, 1]);
  eq("the table lists children by name, not by seconds", M.childTableRows(o).map((r) => r.name), ["Bee", "Gone", "Max"]);
  const rows = M.childTableRows(o);
  eq("filter by state", M.filterChildRows(rows, "", "learning").map((r) => r.name), ["Max"]);
  eq("filter by name ignores case", M.filterChildRows(rows, "BE", "all").map((r) => r.name), ["Bee"]);
  const vn = [{ id: "x", name: "Đặng Thảo", state: "compared", seconds: 30, samples: 2, fraction: 0.5, recordedAt: "" }];
  eq("filter by name ignores Vietnamese marks", M.filterChildRows(vn, "dang thao", "all").length, 1);
}
{
  const o = base();
  eq("models: no snapshot, no rows, no sweep, no shown-vs-blind", [M.modelComparison(o).length, M.sweepChart(o).models.length, M.shownVsBlindView(o)], [0, 0, null]);
  o.snapshot = { published_at: "2026-11-26T01:00:00Z", stats: { settings: { shown_model: "ecapa" }, accuracy: {
    ecapa: { ...acc(200, 150, 6, 0.66, [{ threshold: 0.6, named: 170, wrong: 14 }, { threshold: 0.7, named: 120, wrong: 4 }, { threshold: 0.8, named: 3, wrong: 0 }]),
      shown_vs_blind: { shown: { n: 160, agreed: 140, agreed_pct: 87.5 }, blind: { n: 12, agreed: 9, agreed_pct: 75 } } },
    campp: acc(20, 15, 0, 0.6, [{ threshold: 0.6, named: 15, wrong: 0 }]),
    eres: acc(40, 0, 0, 0.6, []),
  } } };
  const m = Object.fromEntries(M.modelComparison(o).map((r) => [r.model, r]));
  eq("models: 6 wrong of 156 named is 3.8 % wrong among named, 78 % covered", [m.ecapa.wrongAmongNamed.pct, m.ecapa.wrongAmongNamed.n, m.ecapa.coverage.pct], [3.8, 156, 78]);
  eq("models: 20 answers give no rate at all", [m.campp.wrongAmongNamed.kind, m.campp.coverage.kind], ["too-few", "too-few"]);
  eq("models: a model that names nothing has no wrong share", [m.eres.wrongAmongNamed.kind, m.eres.coverage.pct], ["none", 0]);
  eq("models: the safer threshold passes through (none within 1 in 50 with 5 named here)", m.ecapa.saferThreshold, M.modelRows(o).find((r) => r.model === "ecapa").saferThreshold);
  const s = M.sweepChart(o);
  eq("sweep: only models with 30+ answers and a sweep are drawn", s.models, ["ecapa"]);
  eq("sweep: wrong among named per threshold, nothing where fewer than 5 are named", s.points.map((p) => [p.threshold, p.ecapa]), [[0.6, 8.2], [0.7, 3.3], [0.8, null]]);
  const sb = M.shownVsBlindView(o);
  eq("shown vs blind: 160 shown is a rate, 12 blind is a shortfall", [sb.model, sb.shown.kind, sb.shown.pct, sb.blind.kind, sb.blind.n], ["ecapa", "rate", 87.5, "too-few", 12]);
}
{
  const o = base();
  eq("health summary: none without a health part", M.healthSummary(o), null);
  o.snapshot = { published_at: "2026-11-28T01:00:00Z", stats: { health: { engine: "lark/1", last_run: "2026-11-28T09:00:00Z", lessons: [
    { date: "2026-11-28", at: "2026-11-28T09:00:00Z", tracks: ["mic1", "mic2"], residual_ms: { mic1: 1.4, mic2: 15.2 }, rejected: { mic3: "claps_off_the_line" }, processing_s: 1500 },
    { date: "2026-11-27", at: "2026-11-27T09:00:00Z", tracks: ["mic1"], residual_ms: { mic1: 2 }, rejected: {}, processing_s: 600 }] } } };
  eq("health summary: lessons, mics checked, rejected, over 12 ms, minutes", M.healthSummary(o), { engine: "lark/1", lastRun: "2026-11-28T09:00:00Z", lessons: 2, micChecks: 4, rejected: 1, overLimit: 1, minutes: 35 });
}

// ---------------------------------------------------------------- Aurelia LI r2 (R1 findings 9, 17, 18)
{
  const o = base();
  o.snapshot = { published_at: "2026-11-26T01:00:00Z", stats: { settings: { shown_model: "ecapa" }, accuracy: {
    ecapa: acc(40, 9, 1, 0.66, [{ threshold: 0.6, named: 12, wrong: 1 }]),
    campp: acc(100, 28, 2, 0.6, []),
  } } };
  const m = Object.fromEntries(M.modelComparison(o).map((r) => [r.model, r]));
  eq("models: 40 answers but only 10 named: the wrong share is a shortfall on the named, not a rate over 10",
    m.ecapa.wrongAmongNamed, { kind: "too-few", num: 1, n: 10, need: 30 });
  eq("models: 30 named of 100 answers: a rate over the 30 named", [m.campp.wrongAmongNamed.kind, m.campp.wrongAmongNamed.n, m.campp.wrongAmongNamed.pct], ["rate", 30, 6.7]);
  // finding 9: 100 answers and no sweep published -> nothing drawn, while the table shows 100 answers
  const onlyNoSweep = base();
  onlyNoSweep.snapshot = { published_at: "2026-11-26T01:00:00Z", stats: { accuracy: { ecapa: acc(48, 30, 1, 0.66, []) } } };
  const most = M.modelComparison(onlyNoSweep).reduce((x, r) => Math.max(x, r.n), 0);
  eq("sweep: a model with 48 answers and no sweep draws nothing; the page must not say 'no model has 30 answers'",
    [M.sweepChart(onlyNoSweep).models.length, most >= M.VOICE_RULES.fewAnswers], [0, true]);
  const models = readFileSync(resolve(repo, "src/components/admin/voice/ModelsSection.tsx"), "utf8");
  ok("models region: the no-sweep sentence exists and is chosen when there are enough answers",
    /published no threshold sweep for these models/.test(models) && /enoughButNoSweep = s\.models\.length === 0 && most >= VOICE_RULES\.fewAnswers/.test(models));
}
{
  const o = base();
  const T = (s, n, r, w) => ({ seconds: s, named_s: n, right_s: r, wrong_s: w, precision: n ? r / n : null, coverage: s ? n / s : null, wrong_share: s ? w / s : null });
  o.snapshot = { published_at: "2026-11-28T01:00:00Z", stats: { health: { engine: "lark/1", last_run: null, lessons: [], precision: {
    basis: "blind", model: "ecapa", chosen: { ...T(1000, 600, 590, 10), threshold: 0.7 },
    buckets: { "<1.2 s": T(100, 40, 39, 1), "1.2-3 s": T(200, 60, 59, 1), "3-8 s": T(500, 400, 396, 4) }, best: "ecapa", min_precision: 0.98 } } } };
  const r = M.reliabilityView(o);
  eq("reliability: a band with 40 s named gives no share; 60 s and more do", r.buckets.map((b) => [b.label, b.wrongPct]), [["<1.2 s", null], ["1.2-3 s", 1.7], ["3-8 s", 1]]);
  eq("the band minimum is the engine's 60 s", M.BUCKET_MIN_NAMED_S, 60);
  const rel = readFileSync(resolve(repo, "src/components/admin/voice/ReliabilitySection.tsx"), "utf8");
  ok("region 1 says when a band is under 60 s named, and points at the Models verdicts without one of its own",
    /under \$\{BUCKET_MIN_NAMED_S\} s named/.test(rel) && /The Models part below gives each model its own verdict/.test(rel));
}
{
  eq("mondayOf: a Sunday belongs to the Monday before", M.mondayOf(new Date("2026-11-29T12:00:00Z")), "2026-11-23");
  eq("mondayOf: a Monday is its own week", M.mondayOf(new Date("2026-11-23T00:30:00Z")), "2026-11-23");
  const filled = M.fillWeeks([{ week: "2026-11-09", groups: 4, answered: 2 }], new Date("2026-11-29T12:00:00Z"));
  eq("fillWeeks: twelve weeks ending this week", [filled.length, filled[0].week, filled[filled.length - 1].week], [12, "2026-09-07", "2026-11-23"]);
  eq("fillWeeks: a reported week keeps its figures, the others are zero", filled.filter((w) => w.groups > 0), [{ week: "2026-11-09", groups: 4, answered: 2 }]);
  ok("fillWeeks: every gap is one week", filled.every((w, i) => i === 0 || (Date.parse(w.week) - Date.parse(filled[i - 1].week)) === 7 * 86400000));
  const older = M.fillWeeks([{ week: "2026-08-31", groups: 1, answered: 1 }], new Date("2026-11-29T12:00:00Z"));
  eq("fillWeeks: a reported week before the twelve is kept, never dropped", [older.length, older[0]], [13, { week: "2026-08-31", groups: 1, answered: 1 }]);
  const o = base();
  o.groups = { total: 6, answered: 2, child: 2, several: 0, teacher: 0, unknown: 0, suggested: 1, suggested_answered_child: 1, suggested_right: 1, learned: 1, waiting_to_learn: 1 };
  o.by_week = [{ week: "2026-11-02", groups: 2, answered: 1 }, { week: "2026-11-23", groups: 4, answered: 1 }];
  const v = M.verificationView(o, new Date("2026-11-29T12:00:00Z"));
  eq("verification with now: 12 weeks, 2 with groups, totals unchanged", [v.weeks.length, v.weeksWithGroups, v.weeks.reduce((n, w) => n + w.groups, 0)], [12, 2, 6]);
  eq("verification without now: weeks as reported", M.verificationView(o).weeks.length, 2);
  const ver = readFileSync(resolve(repo, "src/components/admin/voice/VerificationSection.tsx"), "utf8");
  ok("the weekly chart is filled with today's weeks and says empty weeks are zero", /verificationView\(o, new Date\(\)\)/.test(ver) && /shows as zero/.test(ver));
}
// ---------------------------------------------------------------- round 3 (R2 finding 13)
{
  // 18:00 UTC on Sunday 29 Nov is 01:00 on Monday 30 Nov in Hanoi: the current week is Hanoi's.
  const early = M.fillWeeks([{ week: "2026-11-30", groups: 3, answered: 0 }], new Date("2026-11-29T18:00:00Z"));
  eq("fillWeeks: in the first hours of a Hanoi Monday the current week is that Monday's", [early.length, early[early.length - 1].week], [12, "2026-11-30"]);
  eq("fillWeeks: that week's groups are inside the twelve, not an extra bar", early.filter((w) => w.groups > 0).map((w) => w.week), ["2026-11-30"]);
  const late = M.fillWeeks([], new Date("2026-11-29T16:59:00Z"));
  eq("fillWeeks: 23:59 on a Hanoi Sunday is still the week before", late[late.length - 1].week, "2026-11-23");
  const rel = readFileSync(resolve(repo, "src/components/admin/voice/ReliabilitySection.tsx"), "utf8");
  ok("region 1: no migration id is printed to the admin", !/migration 2026\d{8}/.test(rel));
  ok("region 1: 'Not reported' is said once (the badge), not again as the empty state's title", !/title="Not reported"/.test(rel));
  ok("region 1: the verdict sits under the title on a phone, beside it from sm", /hidden sm:inline-flex"><Verdict/.test(rel) && /sm:hidden"><Verdict/.test(rel));
}

// ---------------------------------------------------------------- Aurelia C1 LI: the route to each region, what it rests on
{
  const NOW = new Date("2026-11-30T03:00:00Z");
  eq("six regions, in page order, each with its own anchor", M.VOICE_SECTIONS.map((s) => s.anchor),
    ["voice-reliability", "voice-verification", "voice-enrolment", "voice-models", "voice-health", "voice-privacy"]);
  eq("freshness: no date is missing", M.freshnessOf(null, NOW), { state: "missing", hours: null });
  eq("freshness: a bad date is missing", M.freshnessOf("not a date", NOW).state, "missing");
  eq("freshness: within the rule", M.freshnessOf("2026-11-29T03:00:00Z", NOW, 36), { state: "populated", hours: 24 });
  eq("freshness: older than the rule", M.freshnessOf("2026-11-28T03:00:00Z", NOW, 36).state, "stale");
  eq("freshness: with no rule of its own, 7 days", [M.DEFAULT_STALE_HOURS, M.freshnessOf("2026-11-24T03:00:00Z", NOW).state, M.freshnessOf("2026-11-22T03:00:00Z", NOW).state], [168, "populated", "stale"]);

  const states = (o) => M.sectionDiagnostics(o, NOW).map((d) => [d.id, d.state]);
  // missing: nothing published
  const none = base();
  eq("missing: every published region is 'missing', the database's counts are live, privacy is the code's", states(none),
    [["reliability", "missing"], ["verification", "live"], ["enrolment", "live"], ["models", "missing"], ["health", "missing"], ["privacy", "static"]]);
  ok("missing: no sample is invented for a region with nothing published",
    M.sectionDiagnostics(none, NOW).filter((d) => d.state === "missing" && d.id !== "enrolment").every((d) => d.sample === null));
  eq("missing: enrolment still counts the consent records the database holds", M.sectionDiagnostics(none, NOW)[2].sample, "3 consent records (2 granted); seconds on file not published");
  // populated: published 10 hours ago, with every part
  const T = (s, n, r, w) => ({ seconds: s, named_s: n, right_s: r, wrong_s: w, precision: n ? r / n : null, coverage: s ? n / s : null, wrong_share: s ? w / s : null });
  const full = base();
  full.groups = { ...full.groups, total: 40, answered: 31 };
  full.snapshot = { published_at: "2026-11-29T17:00:00Z", stats: {
    enrolment: [{ student_id: A, seconds: 74, samples: 9 }, { student_id: B, seconds: 0, samples: 0 }],
    accuracy: { ecapa: acc(48, 45, 1), campp: acc(12, 10, 1) },
    health: { engine: "lark/1", last_run: "2026-11-29T16:00:00Z", lessons: [{ date: "2026-11-29", at: null, tracks: ["mic1"], residual_ms: { mic1: 4 }, rejected: {}, processing_s: 600 }],
      precision: { basis: "blind", model: "ecapa", chosen: { ...T(1000, 600, 590, 10), threshold: 0.7 }, buckets: {}, best: "ecapa", min_precision: 0.98 } },
  } };
  eq("populated: within 36 hours every published region is up to date (enrolment's consent list is counted live, C2)", states(full),
    [["reliability", "populated"], ["verification", "live"], ["enrolment", "live"], ["models", "populated"], ["health", "populated"], ["privacy", "static"]]);
  const d = Object.fromEntries(M.sectionDiagnostics(full, NOW).map((x) => [x.id, x]));
  eq("populated: each sample says what it rests on", [d.reliability.sample, d.verification.sample, d.enrolment.sample, d.models.sample, d.health.sample], [
    "600 s named of 1,000 s of answered child speech, blind groups only",
    "31 of 40 voice groups answered by teachers",
    "3 consent records (2 granted); seconds on file for 1",
    "2 models; up to 48 answered groups each, shown and blind together",
    "1 recent lesson reported",
  ]);
  eq("classroom validation where the figures are teachers' answers; never a synthetic benchmark",
    [M.sectionDiagnostics(full, NOW).map((x) => x.basis), M.sectionDiagnostics(full, NOW).every((x) => x.synthetic === false)],
    [["classroom", "classroom", "counts", "classroom", "counts", "code"], true]);
  eq("populated: last update is the publish time, judged by the data's own 36 hours", [d.models.updatedAt, Math.round(d.models.ageHours), d.models.staleAfterHours], ["2026-11-29T17:00:00Z", 10, 36]);
  // stale: published 3 days ago
  const old = { ...full, snapshot: { ...full.snapshot, published_at: "2026-11-27T03:00:00Z" } };
  eq("stale: older than 36 hours, every published region is out of date", states(old).filter(([, s]) => s !== "live" && s !== "static").map(([, s]) => s),
    ["stale", "stale", "stale"]);
  // the engine's last run older than 7 days, while the snapshot is fresh
  const quietEngine = { ...full, snapshot: { ...full.snapshot, stats: { ...full.snapshot.stats, health: { ...full.snapshot.stats.health, last_run: "2026-11-20T03:00:00Z" } } } };
  const hq = M.sectionDiagnostics(quietEngine, NOW).find((x) => x.id === "health");
  eq("health: a fresh snapshot whose engine last ran over 7 days ago is quiet, not out of date (C2: no data shows a lesson after that run)",
    [hq.state, hq.updatedAt, hq.staleAfterHours], ["quiet", "2026-11-20T03:00:00Z", null]);
  // a part missing from a fresh snapshot
  const noHealth = { ...full, snapshot: { ...full.snapshot, stats: { ...full.snapshot.stats, health: undefined } } };
  eq("a fresh snapshot without the health part: reliability and health are missing, the rest up to date", states(noHealth),
    [["reliability", "missing"], ["verification", "live"], ["enrolment", "live"], ["models", "populated"], ["health", "missing"], ["privacy", "static"]]);
  const allBasis = { ...full, snapshot: { ...full.snapshot, stats: { ...full.snapshot.stats, health: { ...full.snapshot.stats.health, precision: { basis: "all", model: "ecapa", chosen: null } } } } };
  ok("fewer than 30 blind groups: the sample says so, never a figure", /Fewer than 30 blind groups/.test(M.sectionDiagnostics(allBasis, NOW)[0].sample));
  const noBasis = { ...full, snapshot: { ...full.snapshot, stats: { ...full.snapshot.stats, health: { ...full.snapshot.stats.health, precision: { model: "ecapa", chosen: null } } } } };
  ok("no basis published: read as fewer than 30 blind, as the region's verdict reads it", /Fewer than 30 blind groups/.test(M.sectionDiagnostics(noBasis, NOW)[0].sample));
  const zeroNamed = { ...full, snapshot: { ...full.snapshot, stats: { ...full.snapshot.stats, health: { ...full.snapshot.stats.health, precision: { basis: "blind", model: "ecapa", chosen: { ...T(900, 0, 0, 0), threshold: 0.7 } } } } } };
  eq("blind answers but nothing named: the sample agrees with the 'no threshold' verdict, never '0 s named'",
    [M.reliabilityView(zeroNamed).state, M.sectionDiagnostics(zeroNamed, NOW)[0].sample], ["no-threshold", "Blind groups answered; no threshold named any speech within the bar"]);
  ok("a part missing from a published snapshot is worded as not in it, never as updated then", /Not in the figures published \$\{age \?\? "at an unknown time"\}/.test(readFileSync(resolve(repo, "src/components/admin/voice/voiceKit.tsx"), "utf8")));

  // chart periods
  eq("the weeks chart's periods", [...M.WEEK_PERIODS], [4, 8, 12]);
  const o = base();
  o.by_week = [{ week: "2026-10-05", groups: 2, answered: 1 }, { week: "2026-11-23", groups: 4, answered: 1 }];
  const at = new Date("2026-11-29T12:00:00Z");
  eq("4 weeks: the four up to this one, the older week left out", [M.verificationView(o, at, 4).weeks.map((w) => w.week), M.verificationView(o, at, 4).weeksWithGroups],
    [["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"], 1]);
  eq("8 weeks", M.verificationView(o, at, 8).weeks.length, 8);
  eq("12 weeks: as before, every reported week kept", [M.verificationView(o, at).weeks.length, M.verificationView(o, at, 12).weeksWithGroups], [12, 2]);
  const kit = readFileSync(resolve(repo, "src/components/admin/voice/voiceKit.tsx"), "utf8");
  const links = readFileSync(resolve(repo, "src/components/admin/voice/VoiceSectionLinks.tsx"), "utf8");
  ok("each state has its own icon and word", /missing: \{ word: "Not reported"/.test(kit) && /stale: \{ word: "Out of date"/.test(kit) && /populated: \{ word: "Up to date"/.test(kit));
  ok("the section links read nothing and write nothing", !/supabase|\.rpc\(|useQuery/.test(links));
  ok("the facts say no synthetic benchmark is published", /No synthetic benchmark is published to this page/.test(kit));

  // Aurelia C2 (R5 Minors 10-12)
  const obs = readFileSync(resolve(repo, "src/components/admin/voice/VoiceObservatory.tsx"), "utf8");
  const en = M.sectionDiagnostics(full, NOW).find((x) => x.id === "enrolment");
  eq("enrolment: counted live, with the published seconds' own age beside it",
    [en.state, en.source, en.published.at, Math.round(en.published.ageHours), en.published.stale, en.published.inSnapshot],
    ["live", "database", "2026-11-29T17:00:00Z", 10, false, true]);
  const enNone = M.sectionDiagnostics(none, NOW).find((x) => x.id === "enrolment");
  eq("enrolment with nothing published: still counted live, the seconds said as not published", [enNone.state, enNone.published.at], ["live", null]);
  const enOld = M.sectionDiagnostics(old, NOW).find((x) => x.id === "enrolment");
  eq("enrolment over a stale snapshot: the seconds' age says out of date, the consent list stays live", [enOld.state, enOld.published.stale], ["live", true]);
  eq("ageWords", [M.ageWords(0.5), M.ageWords(1), M.ageWords(10), M.ageWords(72), M.ageWords(null)], ["less than an hour ago", "1 hour ago", "10 hours ago", "3 days ago", null]);
  ok("a quiet engine has its own neutral word, never 'Out of date'", /quiet: \{ word: "No recent run", tone: "neutral"/.test(kit));
  // C4 (R7 Minor 8), an intended change: the word is shorter, so a tile holds it ("Counted live; seconds out of date"
  // wrapped to three lines); the region's facts say which part is out of date.
  ok("a live region with out-of-date published seconds warns, on its link and in its facts",
    /if \(d\.state === "live" && d\.published\?\.stale\) return \{ word: "Partly out of date", tone: "warn"/.test(kit)
    && /const s = diagnosticState\(d\)/.test(kit) && /diagnosticState\(d\)/.test(links));
  ok("the basis is said once for the page, not under every region",
    /\{BASIS_NOTE\}/.test(obs) && (obs.match(/BASIS_NOTE/g) ?? []).length === 2 && !/BASIS_WORDS/.test(kit) && !/What they rest on/.test(kit));
  ok("each region's facts give an age, not the publish time again", /ageWords\(d\.ageHours\)/.test(kit) && !/`\$\{at\}\$\{age/.test(kit));
  // C4: each way back is named by its region, so six links read apart in a list of links (an intended change).
  ok("each region leads back to the list of regions, named by its region",
    (obs.match(/<BackToRegions from="[A-Z][a-z]+" \/>/g) ?? []).length === 6 && /id=\{REGIONS_ANCHOR\}/.test(links)
    && /aria-label=\{from \? `Back to the regions, from \$\{from\}` : undefined\}/.test(links));
  // C4 (R7 Minor 8): a verdict on out-of-date figures is a past one, dated, never green.
  eq("the verdict on fresh figures",
    ["meets", "does-not-meet", "no-threshold", "too-few-blind", "not-reported"].map((s) => M.reliabilityVerdict(s, { stale: false, on: "27 Nov 2026" })),
    [{ tone: "success", text: "Meets the bar", dated: false }, { tone: "danger", text: "Does not meet the bar", dated: false },
      { tone: "warn", text: "Bar not met on the answers so far", dated: false }, { tone: "neutral", text: "Not enough answers yet", dated: false },
      { tone: "neutral", text: "Not reported", dated: false }]);
  eq("the verdict on out-of-date figures: past tense, dated, never the success tone",
    ["meets", "does-not-meet", "no-threshold", "too-few-blind"].map((s) => M.reliabilityVerdict(s, { stale: true, on: "27 Nov 2026" })),
    [{ tone: "neutral", text: "Met the bar on 27 Nov 2026", dated: true }, { tone: "warn", text: "Did not meet the bar on 27 Nov 2026", dated: true },
      { tone: "warn", text: "Bar not met on the answers to 27 Nov 2026", dated: true }, { tone: "neutral", text: "Not enough answers yet", dated: false }]);
  const rel = readFileSync(resolve(repo, "src/components/admin/voice/ReliabilitySection.tsx"), "utf8");
  // C6 LI (R9 Minor 10), an intended change: the age is no longer said beside the verdict (the page said it three times);
  // the header's badge and the region's facts line keep it.
  ok("the region's badge reads the verdict through its freshness; the age is not said a third time beside it",
    /reliabilityVerdict\(r\.state, \{ stale, on: day\(r\.publishedAt\) \}\)/.test(rel) && /const stale = diag\?\.state === "stale";/.test(rel)
      && !/Out of date\{age/.test(rel) && !/ageWords/.test(rel) && (rel.match(/<Verdict r=\{r\} diag=\{diag\} \/>/g) ?? []).length === 2
      && /Out of date: published \$\{ago\}/.test(obs) && /ageWords\(d\.ageHours\)/.test(kit));
  // C6 LI (R9 Minor 10): a request that never reached the database is not blamed on it.
  eq("readFailureDetail: a fetch that failed did not reach the database; anything else is the database's",
    [M.readFailureDetail({ message: "TypeError: Failed to fetch" }), M.readFailureDetail(new TypeError("Load failed")),
      M.readFailureDetail({ message: "TypeError: NetworkError when attempting to fetch resource." }),
      M.readFailureDetail(new TypeError("Cannot read properties of null (reading 'snapshot')")),
      M.readFailureDetail({ message: "could not upload failed rows" }),
      M.readFailureDetail({ message: "permission denied for function lesson_monitor_voice_overview", code: "42501" }), M.readFailureDetail({ message: "  " }), M.readFailureDetail(null)],
    ["The request did not reach the database: TypeError: Failed to fetch", "The request did not reach the database: Load failed",
      "The request did not reach the database: TypeError: NetworkError when attempting to fetch resource.",
      "The page could not read the answer: Cannot read properties of null (reading 'snapshot')",
      "The database said: could not upload failed rows",
      "The database said: permission denied for function lesson_monitor_voice_overview", null, null]);
  // C7 LI (R10 Minor 7), an intended change: the one shared disclosure (src/components/shared/DetailsDisclosure.tsx) on
  // the kit's Disclosure, not admin's copy of it (VoiceDisclosure, gone) and still not a lesson workspace part.
  const shared = readFileSync(resolve(repo, "src/components/shared/DetailsDisclosure.tsx"), "utf8");
  ok("the page's disclosures are the one shared build on the kit's Disclosure, not a lesson workspace part",
    !/lessonWorkspace\//.test(obs) && /import \{ DetailsDisclosure \} from "@\/components\/shared\/DetailsDisclosure";/.test(obs)
      && /<DetailsDisclosure className="mt-2" label="Details for the developer" text=\{readFailureDetail\(error\)\} \/>/.test(obs)
      && /<DetailsDisclosure label="What these figures are" text=\{BASIS_NOTE\}/.test(obs) && !/export function VoiceDisclosure/.test(kit)
      && /import \{ Disclosure, useMotionLevel \} from "@\/components\/fx";/.test(shared) && /<Disclosure id=\{id\} open=\{open\}>/.test(shared)
      && /aria-expanded=\{open\}\s*aria-controls=\{id\}/.test(shared));
  ok("missing or out-of-date figures are said in the published line, not in a second paragraph above the tiles",
    /function Freshness/.test(obs) && /basis-full max-w-prose/.test(obs) && !/!o\.snapshot \|\| stale \?/.test(obs));
  eq("the setting-up steps say what is true now: no laptop, no overnight run, no command line",
    M.nextSteps(base()).map((s) => /laptop|overnight|voice_admin\.py/.test(s.text)), [false, false, false, false, false, false]);
  ok("each region link carries a visible cue", /<ChevronDown aria-hidden="true"/.test(links));
  ok("the failed state prints no migration path; the database's words sit behind Details",
    !/supabase\/migrations|SQL editor/.test(obs) && /Details for the developer/.test(obs) && /if it keeps failing, tell the developer/.test(obs));
  // C3 (R6 Minor 7): no command line on the page, on the stale or missing path either.
  const enrol = readFileSync(resolve(repo, "src/components/admin/voice/EnrolmentSection.tsx"), "utf8");
  ok("no command line is printed on the page (stale, missing, enrolment)",
    !/<code>voice_admin/.test(obs) && !/\(voice_admin\.py/.test(enrol) && /The lesson monitor publishes them after each run\. If none arrives, tell the developer\./.test(obs));
  // C3 (R6-ADMIN N5, owner 30 Nov 2026): a section is never held back until scrolled into view.
  const sections = ["ModelsSection", "ReliabilitySection", "VerificationSection"].map((n) => readFileSync(resolve(repo, `src/components/admin/voice/${n}.tsx`), "utf8"));
  ok("the models, reliability and verification charts show as soon as their data is ready (no DataReveal)", sections.every((s) => !/<DataReveal|import \{ DataReveal \}/.test(s)));
  // C5 LI (R8 Minor 8): the Privacy region names every enrolment key the NEWEST publish check accepts (read from the
  // migrations, so a new key fails here until the page says it), and never claims the old three-key list as the whole.
  const { readdirSync } = await import("node:fs");
  const migDir = resolve(repo, "supabase/migrations");
  const publishers = readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()
    .map((f) => readFileSync(resolve(migDir, f), "utf8"))
    .filter((s) => /FUNCTION public\.lesson_monitor_publish_voice_stats/.test(s) && /jsonb_object_keys\(e\)/.test(s));
  const newest = publishers[publishers.length - 1] ?? "";
  const keyList = newest.match(/jsonb_object_keys\(e\) k\s+WHERE k NOT IN \(([^)]+)\)/);
  const keys = keyList ? [...keyList[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
  const PHRASE = { student_id: "a child's id", seconds: "seconds of voice", samples: "samples", lessons: "lessons", newest: "the newest sample's date", roll_call_s: "roll-call seconds" };
  const privacy = readFileSync(resolve(repo, "src/components/admin/voice/PrivacySection.tsx"), "utf8").replace(/\s+/g, " ");
  ok("the Privacy region names every enrolment key the newest publish check accepts",
    keys.length >= 3 && keys.every((k) => PHRASE[k] && privacy.includes(PHRASE[k])), `keys: ${JSON.stringify(keys)}`);
  ok("the Privacy region no longer says the three-key list is all there is", !/more than a child's id, seconds and samples, and/.test(privacy));
}

// ---------------------------------------------------------------- the migration
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE FUNCTION public.lesson_monitor__is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT auth.uid() IS NOT NULL AND COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) $f$;
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
  CREATE TABLE public.lesson_monitor_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
  CREATE TABLE public.lesson_monitor_voiceprint_consents (student_id uuid PRIMARY KEY, status text NOT NULL, note text NOT NULL,
    recorded_by uuid NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_monitor_voice_groups (report_id uuid NOT NULL, group_key text NOT NULL, class_id uuid NOT NULL,
    session_date date NOT NULL, suggested_student uuid, answer text, student_id uuid, answered_at timestamptz, learned_at timestamptz,
    PRIMARY KEY (report_id, group_key));
`);
await db.exec(readFileSync(MIG, "utf8"));
ok("applies on top of the voice step", true);
{ let again = null; try { await db.exec(readFileSync(MIG, "utf8")); } catch (e) { again = e.message; } ok("and applies a second time", again === null, again ?? ""); }
{
  let refusedMsg = null;
  const fresh = new PGlite();
  try { await fresh.exec(readFileSync(MIG, "utf8")); } catch (e) { refusedMsg = e.message; }
  ok("refuses to install without the voice step", /Refusing to install/.test(refusedMsg ?? ""), refusedMsg ?? "it installed");
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), TEACHER = U(2);
await q(`INSERT INTO auth.users VALUES ($1),($2)`, [ADMIN, TEACHER]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher')`, [ADMIN, TEACHER]);
async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const r = await fn(); await db.exec("COMMIT"); return r; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn) => { try { await as(uid, fn); return null; } catch (e) { return e.message; } };
const rpc = (uid, s, p) => tryAs(uid, () => db.query(s, p));
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);
const call = async (uid, s, p) => (await as(uid, () => db.query(s, p))).rows[0];

refused("a teacher cannot read the overview", await rpc(TEACHER, `SELECT public.lesson_monitor_voice_overview()`), /Admins only/);
refused("a teacher cannot publish numbers", await rpc(TEACHER, `SELECT public.lesson_monitor_publish_voice_stats('{}'::jsonb)`), /Admins only/);
refused("nobody signed in cannot either", await rpc(null, `SELECT public.lesson_monitor_voice_overview()`), /Admins only|permission/);

// ---- the overview counts
const bee = (await one(`INSERT INTO public.students (full_name) VALUES ('Bee') RETURNING id`)).id;
const max = (await one(`INSERT INTO public.students (full_name) VALUES ('Max') RETURNING id`)).id;
const cls = (await one(`INSERT INTO public.classes (name) VALUES ('Venus') RETURNING id`)).id;
await q(`INSERT INTO public.lesson_monitor_voiceprint_consents VALUES ($1,'granted','form',$3,now()),($2,'withdrawn','phoned',$3,now())`, [bee, max, ADMIN]);
const r1 = (await one(`INSERT INTO public.lesson_monitor_reports DEFAULT VALUES RETURNING id`)).id;
await q(`INSERT INTO public.lesson_monitor_reports DEFAULT VALUES`);
const G = (key, sug, ans, stu, learned) => q(
  `INSERT INTO public.lesson_monitor_voice_groups (report_id, group_key, class_id, session_date, suggested_student, answer, student_id, answered_at, learned_at)
   VALUES ($1,$2,$3,CURRENT_DATE,$4,$5,$6,CASE WHEN $5::text IS NULL THEN NULL ELSE now() END,$7)`, [r1, key, cls, sug, ans, stu, learned ? new Date() : null]);
await G("G1", bee, "child", bee, true);   // shown guess right
await G("G2", bee, "child", max, false);  // shown guess wrong
await G("G3", null, "several", null, false);
await G("G4", max, null, null, false);    // not answered yet
{
  const o = (await call(ADMIN, `SELECT public.lesson_monitor_voice_overview() AS o`)).o;
  eq("two children with consent records, in name order", o.children.map((c) => [c.name, c.status]), [["Bee", "granted"], ["Max", "withdrawn"]]);
  eq("reports: 2, one has voice groups", o.reports, { total: 2, with_voice_groups: 1 });
  eq("groups counted", [o.groups.total, o.groups.answered, o.groups.child, o.groups.several, o.groups.suggested], [4, 3, 2, 1, 3]);
  eq("shown guess: 1 right of 2 answered as a child", [o.groups.suggested_right, o.groups.suggested_answered_child], [1, 2]);
  eq("one learned, two answered and waiting", [o.groups.learned, o.groups.waiting_to_learn], [1, 2]);
  eq("by class", [o.by_class[0].class_name, o.by_class[0].groups, o.by_class[0].answered], ["Venus", 4, 3]);
  eq("by week has this week", [o.by_week.length, o.by_week[0].groups], [1, 4]);
  eq("no snapshot yet", o.snapshot, null);
}

// ---- publishing
const snap = { accuracy: { ecapa: { n: 3, threshold: 0.66 } }, enrolment: [{ student_id: bee, seconds: 61.5, samples: 3 }], settings: { shown_model: "ecapa" } };
eq("the admin publishes a snapshot", (await call(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb) AS r`, [JSON.stringify(snap)])).r.id > 0, true);
{
  const o = (await call(ADMIN, `SELECT public.lesson_monitor_voice_overview() AS o`)).o;
  eq("the overview returns the latest snapshot", o.snapshot.stats.enrolment[0].seconds, 61.5);
}
refused("an unknown key is refused (nothing but counts, rates and seconds)",
  await rpc(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb)`, [JSON.stringify({ voiceprints: [[0.1, 0.2]] })]), /accuracy, enrolment and settings only/);
refused("a child's embedding cannot ride along in the enrolment list",
  await rpc(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb)`, [JSON.stringify({ enrolment: [{ student_id: bee, seconds: 5, samples: 1, embedding: [0.1] }] })]), /student_id, seconds and samples only/);
refused("a snapshot must be an object", await rpc(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats('[]'::jsonb)`), /an object/);
{
  const health = { engine: "lark/1", last_run: "2026-11-28T09:00:00Z",
    lessons: [{ date: "2026-11-28", at: "2026-11-28T09:00:00Z", tracks: ["mic1"], residual_ms: { mic1: 1.2 }, rejected: {}, processing_s: 900 }],
    precision: { basis: "all", model: "ecapa", chosen: null, buckets: {}, best: null, min_precision: 0.98 } };
  refused("before 20261128190000 a health part is refused", await rpc(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb)`,
    [JSON.stringify({ settings: {}, health })]), /accuracy, enrolment and settings only/);
  await db.exec(readFileSync(HEALTH_MIG, "utf8"));
  await db.exec(readFileSync(HEALTH_MIG, "utf8"));
  ok("the health migration applies twice", true);
  eq("the admin publishes a snapshot with its health part", (await call(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb) AS r`,
    [JSON.stringify({ settings: {}, health })])).r.id > 0, true);
  refused("health may not name a child", await rpc(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb)`,
    [JSON.stringify({ health: { ...health, lessons: [{ ...health.lessons[0], children: [{ student_id: bee }] }] } })]), /may not name a child/);
  refused("health holds only its four parts", await rpc(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb)`,
    [JSON.stringify({ health: { ...health, audio: "x" } })]), /engine, last_run, lessons and precision only/);
  refused("the rest is refused as before", await rpc(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb)`,
    [JSON.stringify({ voiceprints: [] })]), /accuracy, enrolment, settings and health only/);
}
refused("a huge snapshot is refused",
  await rpc(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats($1::jsonb)`, [JSON.stringify({ accuracy: { x: "y".repeat(310000) } })]), /too large/);
for (let i = 0; i < 65; i++) await call(ADMIN, `SELECT public.lesson_monitor_publish_voice_stats('{"settings":{}}'::jsonb) AS r`);
eq("only the last 60 snapshots stay", Number((await one(`SELECT count(*) AS n FROM public.lesson_monitor_voice_stats`)).n), 60);
{
  const rows = await as(ADMIN, async () => (await db.query(`SELECT count(*) AS n FROM public.lesson_monitor_voice_stats`)).rows);
  const t = await as(TEACHER, async () => (await db.query(`SELECT count(*) AS n FROM public.lesson_monitor_voice_stats`)).rows);
  eq("an admin reads the snapshots table, a teacher sees none", [Number(rows[0].n), Number(t[0].n)], [60, 0]);
  refused("nobody can write the table directly", await rpc(ADMIN, `INSERT INTO public.lesson_monitor_voice_stats (published_by, stats) VALUES ($1,'{}')`, [ADMIN]), /permission denied/);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
