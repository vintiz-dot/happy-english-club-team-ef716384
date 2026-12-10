// Defend My Level's adaptive test (owner, 5 Dec 2026): the Rasch engine and
// the test state, run on SIMULATED children (no real child's answers).
//
// supabase/functions/_lib/cat-engine.ts and _lib/cat-test.ts are bundled
// and driven through whole tests: a bank like the one teachers will build,
// children of known ability answering by the Rasch model. What it holds:
//   - the test settles on the right CEFR level (exact for about 7 in 10,
//     within one level for nearly all), in 12 to 30 questions;
//   - lucky guesses do not lift a level: children who guess when they do not
//     know (at 0.2, at a blind 0.25, at a careful 0.1) are measured without a
//     lean upward (10 Dec 2026; the plain Rasch arithmetic put half of them
//     one level too high);
//   - the level being defended chooses where the test starts and does not
//     move the reported ability;
//   - unscored pretest questions do not move the estimate;
//   - skills stay mixed and no question is shown to most children;
//   - re-measuring difficulty from answers gets closer to the truth than the
//     level tag alone, and the scale stays anchored to the cut-offs.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'defend-cat-'));
const out = join(dir, 'cat.mjs');
await build({
  stdin: {
    contents: `export * from ${JSON.stringify(resolve('supabase/functions/_lib/cat-engine.ts'))};
               export * from ${JSON.stringify(resolve('supabase/functions/_lib/cat-test.ts'))};`,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent',
});
const cat = await import(pathToFileURL(out).href);

let passed = 0;
const ok = (c, msg) => { assert.ok(c, msg); passed++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); passed++; };

// ---- the scale ----------------------------------------------------------------
eq(cat.CAT_LEVELS.map((l) => cat.levelOfTheta(cat.levelCentre(l))), [...cat.CAT_LEVELS], 'each level centre sits in its own band');
eq([cat.levelOfTheta(-2.01), cat.levelOfTheta(-2), cat.levelOfTheta(0), cat.levelOfTheta(5)], ['Pre-A1', 'A1', 'B1', 'C1'], 'cut-offs');
{
  // A child entering B1 knows a B1 question 6 times in 10; with lucky guesses that is 68% right.
  const know = cat.pKnow(cat.LEVEL_CUTS.B1, cat.priorDifficulty('B1'));
  ok(Math.abs(know - 0.6) < 1e-3, 'prior difficulty: known 60% of the time on entering the level');
  const p = cat.pCorrect(cat.LEVEL_CUTS.B1, cat.priorDifficulty('B1'));
  ok(Math.abs(p - (cat.GUESS + (1 - cat.GUESS) * 0.6)) < 1e-3 && Math.abs(p - 0.68) < 1e-3, 'with guesses, 68% right');
  // A child far below a question still gets it right at the guessing rate, never less.
  ok(Math.abs(cat.pCorrect(-9, 0) - cat.GUESS) < 1e-3 && cat.pCorrect(9, 0) > 0.999, 'right answers run from the guessing rate to 1');
  // A right answer to a question far too hard tells almost nothing; the most telling question is a little below the ability.
  ok(cat.itemInfo(0, 3) < 0.01 && cat.itemInfo(0, 3) < 0.25 * cat.pKnow(0, 3) * (1 - cat.pKnow(0, 3)) && cat.itemInfo(0, 0) < 0.25 && cat.itemInfo(0, -0.3) > cat.itemInfo(0, 0.3), 'guesses make hard questions tell less');
  ok(cat.priorDifficulty('A1') < cat.priorDifficulty('A2') && cat.priorDifficulty('B2') < cat.priorDifficulty('C1'), 'priors rise with level');
}

// ---- small rules ---------------------------------------------------------------
eq(cat.capByWriting('B2', 'A2'), { level: 'B1', capped: true }, 'writing caps at one level above its band');
eq(cat.capByWriting('B1', 'A2'), { level: 'B1', capped: false }, 'one level above the writing band stands');
eq(cat.capByWriting('B1', null), { level: 'B1', capped: false }, 'no writing band, no cap');
eq([cat.writingBandOf(['A2', 'B1', 'B1', 'A2']), cat.writingBandOf(['B1']), cat.writingBandOf(['x'])], ['A2', 'B1', null], 'writing band: median, lower on a tie');
ok(!cat.bankReady({ A2: 59 }, 'A2') && cat.bankReady({ A1: 20, A2: 20, B1: 20 }, 'A2'), 'bank ready: 60 live, 8 near the level');
ok(!cat.bankReady({ A1: 60, A2: 0, B1: 0, B2: 2 }, 'B1'), 'bank not ready when nothing is near the level');

// ---- a simulated bank ------------------------------------------------------------
function normal(rng) { let u = 0; while (u === 0) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); }
function makeBank(rng, { perCell = 30, pretestPerLevel = 0, tagError = 0.5 } = {}) {
  const items = [];
  for (const level of cat.CAT_LEVELS) for (const skill of cat.CAT_SKILLS) for (let i = 0; i < perCell; i++) {
    const prior = cat.priorDifficulty(level);
    items.push({ id: `${level}-${skill}-${i}`, level, skill, status: 'live', prior, trueB: prior + tagError * normal(rng) });
  }
  for (const level of cat.CAT_LEVELS) for (let i = 0; i < pretestPerLevel; i++) {
    const prior = cat.priorDifficulty(level);
    items.push({ id: `${level}-pre-${i}`, level, skill: cat.CAT_SKILLS[i % 4], status: 'pretest', prior, trueB: prior + tagError * normal(rng) });
  }
  return items;
}
const byId = (bank) => new Map(bank.map((it) => [it.id, it]));

/** Run one whole test for a child of ability `theta`; `known` is the b the engine uses. */
function runTest(bank, theta, target, rng, known = (it) => it.trueB, seen = new Set(), guess = cat.GUESS) {
  const engineBank = bank.map((it) => ({ id: it.id, level: it.level, skill: it.skill, status: it.status, b: known(it) }));
  const map = byId(bank);
  let s = cat.startState(target, rng);
  for (let guard = 0; guard < 100; guard++) {
    s = cat.advance(s, engineBank, seen, rng);
    if (s.phase !== 'mcq') break;
    const it = map.get(s.next.item_id);
    const right = rng() < cat.pCorrect(theta, it.trueB, guess);
    s = cat.recordAnswer(s, it.id, right ? 0 : 1, 0);
  }
  return s;
}

const rng = cat.seededRng(20261205);
const bank = makeBank(rng, { pretestPerLevel: 10 });
const levels = cat.CAT_LEVELS;
const thetas = Array.from({ length: 600 }, () => -3.5 + 6.5 * rng());
const targetFor = (t) => levels[Math.max(0, Math.min(5, cat.levelIndex(cat.levelOfTheta(t)) + (rng() < 0.5 ? 1 : -1)))];

function measure(runs) {
  let exact = 0, within1 = 0, absErr = 0, len = 0, minLen = Infinity, maxLen = 0, lean = 0, over = 0, under = 0;
  for (const { theta, s } of runs) {
    const r = cat.receptiveResult(s);
    const signed = cat.levelIndex(r.receptive_level) - cat.levelIndex(cat.levelOfTheta(theta));
    const d = Math.abs(signed);
    if (d === 0) exact++;
    if (d <= 1) within1++;
    if (signed > 0) over++;
    if (signed < 0) under++;
    lean += r.theta - theta;
    absErr += Math.abs(r.theta - theta);
    len += r.items_scored; minLen = Math.min(minLen, r.items_scored); maxLen = Math.max(maxLen, r.items_scored);
  }
  const n = runs.length;
  return { exact: exact / n, within1: within1 / n, mae: absErr / n, meanLen: len / n, minLen, maxLen, lean: lean / n, over: over / n, under: under / n };
}

// ---- calibrated bank: the engine at its best ---------------------------------------------
const runs = thetas.map((theta) => ({ theta, s: runTest(bank, theta, targetFor(theta), rng) }));
const m = measure(runs);
console.log('  calibrated bank:', JSON.stringify({ ...m, exact: +m.exact.toFixed(3), within1: +m.within1.toFixed(3), mae: +m.mae.toFixed(3), meanLen: +m.meanLen.toFixed(1) }));
// These children guess when they do not know, as real ones do, so each answer tells less than the
// plain Rasch arithmetic assumed (its 75% / 93% were for children who never guess). With a margin of
// error near 0.5 and levels one logit wide, a child close to a cut-off can fall either side: about
// 7 in 10 exact overall is what 30 four-answer questions allow. Away from the cut-offs it is mostly
// right, a miss is one level, and it leans neither up nor down.
ok(m.exact >= 0.66, `exact level for at least 66% (got ${m.exact.toFixed(3)})`);
{
  const clear = runs.filter(({ theta }) => Object.values(cat.LEVEL_CUTS).every((c) => Math.abs(theta - c) >= 0.4));
  const right = clear.filter(({ theta, s }) => cat.receptiveResult(s).receptive_level === cat.levelOfTheta(theta)).length;
  ok(right / clear.length >= 0.8, `exact for 80% of children not near a cut-off (got ${(right / clear.length).toFixed(3)})`);
}
ok(m.within1 >= 0.985, `within one level for 98.5% (got ${m.within1.toFixed(3)})`);
ok(m.mae <= 0.45, `ability error under 0.45 logits (got ${m.mae.toFixed(3)})`);
ok(Math.abs(m.lean) <= 0.08 && Math.abs(m.over - m.under) <= 0.09, `no lean up or down (lean ${m.lean.toFixed(3)}, ${m.over.toFixed(3)} too high, ${m.under.toFixed(3)} too low)`);
ok(m.minLen >= cat.CAT_RULES.minItems && m.maxLen <= cat.CAT_RULES.maxItems, `test length ${m.minLen}-${m.maxLen} within the rules`);
ok(m.meanLen <= 28, `about 15-30 questions on average (got ${m.meanLen.toFixed(1)})`);

// Each test mixes skills; unscored questions were asked; the stop reasons are the rule's.
ok(runs.every(({ s }) => cat.CAT_SKILLS.every((k) => s.asked.filter((a) => a.scored && a.skill === k).length >= 2)), 'every skill asked at least twice');
ok(runs.filter(({ s }) => s.asked.some((a) => !a.scored)).length >= runs.length * 0.95, 'pretest questions are slipped into tests');
ok(runs.every(({ s }) => ['precise', 'level_clear', 'max_items'].includes(s.stop_reason) && s.phase === 'writing'), 'tests stop by the rule and move on to writing');
{
  // Exposure: no question is shown to most children.
  const count = new Map();
  for (const { s } of runs) for (const a of s.asked) count.set(a.item_id, (count.get(a.item_id) || 0) + 1);
  const maxRate = Math.max(...count.values()) / runs.length;
  console.log(`  max exposure rate ${maxRate.toFixed(3)}, questions used ${count.size}/${bank.length}`);
  ok(maxRate <= 0.5, `the most-shown question reaches at most half the children (got ${maxRate.toFixed(3)})`);
}

// ---- lucky guesses do not lift a level (10 Dec 2026) ------------------------------------
// The engine allows for guessing at GUESS (0.2). Real children may guess blind (0.25) or
// rarely (0.1): either way the ability must not lean far, and few may land a level too high.
// The arithmetic before this, which took every right answer as knowledge, leaned +0.6 logits
// on the blind guessers and put 47% of them one level too high.
for (const [guess, maxOver] of [[0.25, 0.24], [0.2, 0.19], [0.1, 0.13]]) {
  const g = cat.seededRng(Math.round(guess * 1000) + 99);
  const sample = Array.from({ length: 500 }, () => -3.5 + 6.5 * g());
  const mg = measure(sample.map((theta) => ({ theta, s: runTest(bank, theta, targetFor(theta), g, (it) => it.prior, new Set(), guess) })));
  console.log(`  children guessing at ${guess}: lean ${mg.lean.toFixed(3)}, too high ${mg.over.toFixed(3)}, too low ${mg.under.toFixed(3)}, exact ${mg.exact.toFixed(3)}`);
  ok(Math.abs(mg.lean) <= 0.25, `guessing at ${guess}: the ability leans under 0.25 logits (got ${mg.lean.toFixed(3)})`);
  ok(mg.over <= maxOver, `guessing at ${guess}: at most ${maxOver * 100}% a level too high (got ${mg.over.toFixed(3)})`);
  ok(mg.within1 >= 0.98, `guessing at ${guess}: within one level for 98% (got ${mg.within1.toFixed(3)})`);
}

// ---- the claim does not decide the answer ------------------------------------------
// The level being defended chooses where the test starts and nothing else: the reported
// ability has the same prior for every child. Before 10 Dec 2026 the prior sat on the claim,
// and the same children came out 0.35 logits higher defending B2 than defending A1.
{
  const g = cat.seededRng(4242);
  const sample = Array.from({ length: 400 }, () => -2 + 3.5 * g());
  let pull = 0;
  for (const theta of sample) {
    const low = cat.receptiveResult(runTest(bank, theta, 'A1', g, (it) => it.prior));
    const high = cat.receptiveResult(runTest(bank, theta, 'B2', g, (it) => it.prior));
    pull += high.theta - low.theta;
  }
  pull /= sample.length;
  console.log(`  defending B2 instead of A1 moves the ability by ${pull.toFixed(3)} logits`);
  ok(Math.abs(pull) <= 0.12, `defending B2 or A1, the same child gets the same ability (moved ${pull.toFixed(3)})`);
  const s0 = cat.startState('B2', cat.seededRng(1));
  const s1 = cat.startState('A1', cat.seededRng(1));
  eq([s0.prior_mean, s0.prior_sd, s0.theta], [s1.prior_mean, s1.prior_sd, s1.theta], 'the reported ability starts the same whatever is defended');
  ok(s0.select_theta === cat.levelCentre('B2') && s1.select_theta === cat.levelCentre('A1'), 'the first question is chosen near the level being defended');
}

// ---- pretest questions do not move the estimate ------------------------------------
{
  const s = runs[0].s;
  const scoredOnly = cat.estimate(s.asked.filter((a) => a.scored).map((a) => ({ b: a.b, correct: a.correct })), s.prior_mean, s.prior_sd);
  eq([scoredOnly.theta, scoredOnly.sem], [s.theta, s.sem], 'the estimate is from scored answers only');
}

// ---- a fresh bank: difficulties only from the level tags --------------------------------
const fresh = thetas.slice(0, 300).map((theta) => ({ theta, s: runTest(bank, theta, targetFor(theta), rng, (it) => it.prior) }));
const mf = measure(fresh);
console.log('  bank from level tags only:', JSON.stringify({ exact: +mf.exact.toFixed(3), within1: +mf.within1.toFixed(3), mae: +mf.mae.toFixed(3) }));
ok(mf.within1 >= 0.97, `with untested questions, still within one level for 97% (got ${mf.within1.toFixed(3)})`);

// ---- calibration: answers make the difficulties truer --------------------------------
{
  // The children above answered with tag-only difficulties; re-measure from their final abilities.
  const obs = new Map();
  for (const { s } of fresh) for (const a of s.asked) {
    if (!obs.has(a.item_id)) obs.set(a.item_id, []);
    obs.get(a.item_id).push({ theta: s.theta, correct: a.correct });
  }
  const map = byId(bank);
  let errPrior = 0, errCal = 0, n = 0;
  const live = [];
  for (const [id, o] of obs) {
    if (o.length < 30) continue;
    const it = map.get(id);
    const c = cat.calibrateItem(it.prior, o);
    errPrior += (it.prior - it.trueB) ** 2; errCal += (c.b - it.trueB) ** 2; n++;
    if (it.status === 'live') live.push({ prior: it.prior, b: c.b });
  }
  console.log(`  calibration over ${n} questions: rmse tag ${Math.sqrt(errPrior / n).toFixed(3)} -> measured ${Math.sqrt(errCal / n).toFixed(3)}`);
  ok(n >= 20, 'enough questions reached 30 answers to check');
  ok(errCal < errPrior * 0.8, 'measured difficulties are closer to the truth than the level tag');
  ok(Math.abs(cat.anchorShift(live)) < 0.5, 'the scale stays near its anchor');
}
{
  // Known examples: an item everyone gets right moves easier; a strong prior holds a single answer.
  const easy = cat.calibrateItem(0, Array.from({ length: 40 }, (_, i) => ({ theta: -1 + i * 0.05, correct: true })));
  ok(easy.b < -1 && easy.pointBiserial === null && !easy.flagged, 'all right: easier, no fit check possible');
  const one = cat.calibrateItem(0.5, [{ theta: 0, correct: false }]);
  ok(Math.abs(one.b - 0.5) < 0.4, 'one answer barely moves a difficulty');
  const backwards = cat.calibrateItem(0, Array.from({ length: 40 }, (_, i) => ({ theta: -2 + i * 0.1, correct: i < 20 })));
  ok(backwards.flagged && backwards.pointBiserial < 0, 'a question the stronger children get wrong is flagged');
  eq(cat.anchorShift([{ prior: 0, b: 0.3 }, { prior: 1, b: 1.3 }]), -0.3, 'anchor shift puts the mean back');
}

// ---- the state is strict about which question is answered ------------------------------
{
  let s = cat.startState('A2', cat.seededRng(1));
  const eb = bank.map((it) => ({ id: it.id, level: it.level, skill: it.skill, status: it.status, b: it.trueB }));
  s = cat.advance(s, eb, new Set(), cat.seededRng(2));
  assert.throws(() => cat.recordAnswer(s, 'not-the-question', 0, 0), cat.StaleAnswer); passed++;
  const after = cat.recordAnswer(s, s.next.item_id, 9, 0);
  ok(after.asked[0].answer === null && after.asked[0].correct === false && after.next === null, 'an answer out of range counts as wrong');
  ok(cat.advance(after, eb, new Set(), cat.seededRng(3)).next.item_id !== s.next.item_id, 'a question is never asked twice');
  eq(cat.childProgress(after), { answered: 1, phase: 'mcq' }, 'the child is told only how many they answered');
}
{
  // Questions met in an earlier test are avoided while others remain.
  const eb = bank.map((it) => ({ id: it.id, level: it.level, skill: it.skill, status: it.status, b: it.trueB }));
  const first = runTest(bank, 0.3, 'B1', cat.seededRng(11));
  const seen = new Set(first.asked.map((a) => a.item_id));
  const second = runTest(bank, 0.3, 'B1', cat.seededRng(12), (it) => it.trueB, seen);
  ok(second.asked.every((a) => !seen.has(a.item_id)), 'a retake gets questions the child has not seen');
  void eb;
}
{
  // A tiny bank ends the questions when it runs out, and says why.
  const tiny = makeBank(cat.seededRng(5), { perCell: 1 }).filter((it) => it.level === 'A2');
  const s = runTest(tiny, -0.5, 'A2', cat.seededRng(6));
  eq([s.phase, s.stop_reason], ['writing', 'bank_exhausted'], 'an exhausted bank ends the questions');
}

// ---- the function keeps the rules (read from its source) --------------------------
{
  const { readFileSync } = await import('node:fs');
  const fn = readFileSync('supabase/functions/cefr-defense/index.ts', 'utf8');
  const child = fn.slice(fn.indexOf('function childCatTest'), fn.indexOf('/** Staff see the running estimate'));
  ok(child.length > 200 && !/theta|sem\b|level_probs|result: test\.result|correct_index|\.b\b/.test(child.replace(/result: null/, '')), 'a child is sent no ability, no key, no result');
  ok(/const childItem = \(it: any\) => \(\{[^}]*\}\)/s.test(fn) && !/correct_index/.test(fn.slice(fn.indexOf('const childItem'), fn.indexOf('function writingTasksOf'))), 'a question reaches the child without its key');
  ok(/\.eq\("updated_at", test\.updated_at\)/.test(fn), 'an answer is saved by compare-and-set (two taps, one answer)');
  ok(/if \(everyone && !isAdmin\)/.test(fn), 'only an admin changes everyone at once');
  ok(/for \(const c of classIds\) if \(!\(await callerHoldsClass\(sb, caller, c\)\)\) return notYours\(\);/.test(fn), 'a teacher names only classes they teach');
  ok(/if \(!isAdmin\) for \(const sid of studentIds\) if \(!\(await callerHoldsStudent\(sb, caller, sid\)\)\) return notYours\(\);/.test(fn), 'a teacher names only children they teach');
  ok(/capByWriting\(receptive\.receptive_level, writingBand\)/.test(fn), 'the level is the measured one, capped by the writing band in code');
  ok(/if \(!bank\) throw new Error/.test(fn), 'an unreadable bank never ends a test early');
}

console.log(`defend-cat-engine: ${passed} passed`);
