// Hushbreakers, Lane Dash: the three-lane runner's rules (src/lib/arcade/laneDash.ts; owner, 11 Dec 2026).
// Plays whole games with the real file. Holds what the evidence report asked of every mode: the answer pays and
// the dash is small beside it, speed scores nothing, no blocks under ten, last place earns double, a missed
// question comes back, crews are ranked and no child is.
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const D = await bundle("src/lib/arcade/laneDash.ts", "arcade-dash");
const L = await bundle("src/lib/arcade/levels.ts", "arcade-dash-levels");
const X = await bundle("src/lib/arcade/sample.ts", "arcade-dash-sample");
const C = await bundle("src/lib/arcade/crews.ts", "arcade-dash-crews");
const J = await bundle("src/lib/arcade/judge.ts", "arcade-dash-judge");

const kids = (n) => Array.from({ length: n }, (_, i) => ({ id: `k${i}`, name: `Child ${i}` }));
const QS = X.SAMPLE_SETS[1].questions;
const cfg = (o = {}) => ({ players: kids(6), crews: 2, questions: QS, plan: L.planFor(4), gates: 8, answers: "question", seed: 11, ...o });
const right = { ok: true, tryNo: 1, together: false, by: "say", teacher: false, skipped: false };
const miss = { ...right, ok: false, tryNo: 2 };

console.log("the course");
{
  for (const [seconds, gentle] of [[12, false], [8, false], [5, false], [12, true]]) {
    let bad = "", blocks = 0;
    for (let seed = 1; seed <= 200 && !bad; seed++) {
      const c = D.course(seconds, gentle, J.rng(seed));
      let lane = null;
      for (const r of c.rows) {
        const at = r.cells.indexOf("spark");
        if (r.cells.filter((x) => x === "spark").length !== 1) bad = `seed ${seed}: a row without exactly one spark`;
        if (r.cells.every((x) => x === "block")) bad = `seed ${seed}: a row blocks every lane`;
        if (lane !== null && Math.abs(at - lane) > 1) bad = `seed ${seed}: the spark line jumps two lanes`;
        if (r.at < D.DASH.lead || r.at > seconds - 0.5) bad = `seed ${seed}: a row at ${r.at}s`;
        blocks += r.cells.filter((x) => x === "block").length;
        lane = at;
      }
      if (c.sparks !== c.rows.length) bad = `seed ${seed}: sparks counted wrong`;
    }
    ok(`${seconds} s${gentle ? ", under ten" : ""}: one spark a row on a line that can be run clean, a moment to get ready first`, !bad, bad);
    ok(gentle ? "under ten there is not one block" : "blocks are there to dodge", gentle ? blocks === 0 : blocks > 0, String(blocks));
  }
  eq("the same seed lays the same course", D.course(12, false, J.rng(3)), D.course(12, false, J.rng(3)));
  ok("a full dash holds about twenty sparks", (() => { const n = D.course(12, false, J.rng(1)).sparks; return n >= 18 && n <= 22; })());
}

console.log("a turn");
{
  let s = D.start(cfg());
  eq("two crews with the arcade's names, three riders each, nobody left out", [s.crews.map((c) => c.name), s.crews.map((c) => c.riders.length)], [C.CREW_LOOKS.slice(0, 2).map((c) => c.name), [3, 3]]);
  eq("easy questions come first", s.pool.map((id) => QS.find((q) => q.id === id).level), [...QS.map((q) => q.level)].sort());
  s = D.begin(s);
  eq("the first crew is up with a question", [s.phase, s.turn, s.asked, !!s.current], ["ask", 0, 1, true]);
  const q = s.current.q;
  let a = D.answered(s, right);
  eq("a right answer pays what it pays in every mode, and earns the full dash", [a.phase, a.crews[0].gems, a.dash.seconds], ["dash", C.gemsFor(q, right, 0), D.DASH.first]);
  let b = D.dashed(a, 7);
  eq("seven sparks: a few gems on top, and the other crew is up", [b.crews[0].gems - a.crews[0].gems, b.crews[0].fromSparks, b.phase, b.turn], [7 * D.DASH.sparkGems, 7 * D.DASH.sparkGems, "ask", 1]);
  eq("more sparks than the course held are not believed, and a dash never pays more than three tenths of its answer", D.dashed(a, 999).crews[0].fromSparks, Math.min(a.dash.sparks * D.DASH.sparkGems, Math.round(C.gemsFor(q, right, 0) * D.DASH.share)));
  eq("a dash with no sparks takes nothing away", D.dashed(a, 0).crews[0].gems, a.crews[0].gems);
  eq("right after the hint: half the gems and a shorter dash", (() => { const r = D.answered(s, { ...right, tryNo: 2 }); return [r.crews[0].gems, r.dash.seconds]; })(), [C.gemsFor(q, { ok: true, tryNo: 2, together: false }), D.DASH.retry]);
  eq("said together: a few gems and a short dash", (() => { const r = D.answered(s, { ...right, tryNo: 2, together: true }); return [r.crews[0].gems, r.dash.seconds]; })(), [C.GEMS.together, D.DASH.together]);
  const h = D.answered(s, miss);
  eq("a miss: the wall holds, no gems, no dash, and the question will come back", [h.phase, h.crews[0].gems, h.dash, h.missed.map((m) => m.id)], ["held", 0, null, [q.id]]);
  eq("a skipped question does not come back", D.answered(s, { ...miss, skipped: true }).missed, []);
  let r = D.released(h);
  eq("then the next crew is up", [r.phase, r.turn, r.asked], ["ask", 1, 2]);
  eq("calls out of turn change nothing", [D.dashed(s, 3) === s, D.released(s) === s, D.answered(a, right) === a, D.begin(a) === a], [true, true, true, true]);
  // the missed question returns after three others
  const seen = [];
  for (let i = 0; i < 4; i++) { seen.push(r.current.q.id); r = D.dashed(D.answered(r, right), 0); }
  ok("the missed question is asked again a few turns later", seen.includes(q.id) && seen.indexOf(q.id) >= 2, seen.join(","));
}

console.log("last place earns double");
{
  let s = D.begin(D.start(cfg()));
  s = D.dashed(D.answered(s, right), 0);          // crew 0 leads
  const a = D.answered(s, right);                 // crew 1 answers; still behind? only if its answer paid less
  const behind = a.crews[1].gems < a.crews[0].gems;
  eq("the crew that is behind after its answer gets double sparks; a crew ahead or level does not", a.dash.double, behind);
  let t = D.begin(D.start(cfg()));
  t = D.released(D.answered(t, miss));            // crew 0 has nothing
  t = D.dashed(D.answered(t, right), 0);          // crew 1 leads
  const c = D.answered(t, { ...right, tryNo: 2, together: true });   // crew 0: a few gems, still last
  eq("double for the crew in last place", [c.dash.double, D.dashed(c, 3).crews[0].fromSparks], [true, 3 * D.DASH.sparkGems * 2]);
  eq("one crew alone is never 'last'", D.answered(D.begin(D.start(cfg({ crews: 1 }))), right).dash.double, false);
}

console.log("whole games");
{
  let bad = "", shares = [], games = 0;
  for (const level of [0, 2, 4, 6]) for (const crews of [1, 2, 3, 4]) for (let seed = 1; seed <= 8 && !bad; seed++) {
    const plan = L.planFor(level);
    const set = level === 0 ? X.SAMPLE_SETS[0].questions : QS;
    const rnd = J.rng(seed * 97 + level);
    let s = D.begin(D.start(cfg({ plan, crews, questions: set, gates: 12, seed, players: kids(3 + (seed % 6)) })));
    let guard = 0;
    while (s.phase !== "podium" && guard++ < 200) {
      if (s.phase === "ask") { const x = rnd(); s = D.answered(s, x < 0.62 ? right : x < 0.78 ? { ...right, tryNo: 2 } : x < 0.86 && plan.rescue ? { ...right, tryNo: 2, together: true } : miss); }
      else if (s.phase === "dash") { if (plan.gentle && s.dash.rows.some((r) => r.cells.includes("block"))) bad = "a block under ten"; s = D.dashed(s, Math.round(s.dash.sparks * (0.5 + rnd() * 0.5))); }
      else if (s.phase === "held") s = D.released(s);
    }
    games++;
    if (s.phase !== "podium") bad = `level ${level}, ${crews} crews, seed ${seed}: never ended`;
    const sum = D.summary(s);
    if (sum.asked !== Math.min(12, set.length)) bad = `level ${level} seed ${seed}: asked ${sum.asked}`;
    if (JSON.stringify(sum).length > 60000) bad = "the summary is too big to keep";
    const turns = s.crews.map((c) => c.riders.reduce((n, r) => n + r.turns, 0));
    if (Math.max(...turns) - Math.min(...turns) > 1) bad = `level ${level} seed ${seed}: crews' turns ${turns}`;
    for (const c of s.crews) { const t = c.riders.map((r) => r.turns); if (Math.max(...t) - Math.min(...t) > 1) bad = `a rider was left out: ${t}`; }
    if (s.crews.some((c) => c.gems !== c.fromAnswers + c.fromSparks)) bad = "gems do not add up";
    shares.push(D.sparkShare(s));
    const st = D.standings(s);
    if (st[0].place !== 1 || st.some((x, i) => i > 0 && x.crew.gems > st[i - 1].crew.gems)) bad = "standings out of order";
  }
  ok(`${games} whole games, four levels, one to four crews: every one ends on the podium, turns shared evenly, gems add up`, !bad, bad);
  const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
  ok("sparks stay small beside the answers: about a quarter of all gems or less on average, even picking up three in four", mean < 0.25, mean.toFixed(3));
  const s = D.summary(D.begin(D.start(cfg())));
  eq("the summary is what the Games page keeps: asked, right, crews with gems", [s.mode, typeof s.asked, typeof s.right, Object.keys(s.crews[0])], ["lane_dash", "number", "number", ["name", "gems", "riders"]]);
  ok("no child is ranked: riders carry turns and right answers, no place and no gems", Object.keys(D.summary(D.dashed(D.answered(D.begin(D.start(cfg())), right), 3)).riders[0]).join() === "id,turns,right");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
