// Hushbreakers, Boom Shot: the launcher's rules (src/lib/arcade/boomShot.ts) and its physics
// (src/lib/arcade/boomSim.ts; owner, 11 Dec 2026). Stands and shoots the real forts with the real file, and plays
// whole games. Holds what the evidence report asked of every mode: the answer pays and the bells are small beside
// it, nothing is scored on speed, a shot that misses takes nothing, under ten the fort is kind, last place earns
// double, a missed question comes back, crews are ranked and no child is.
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
const B = await bundle("src/lib/arcade/boomShot.ts", "arcade-boom");
const S = await bundle("src/lib/arcade/boomSim.ts", "arcade-boom-sim");
const L = await bundle("src/lib/arcade/levels.ts", "arcade-boom-levels");
const X = await bundle("src/lib/arcade/sample.ts", "arcade-boom-sample");
const C = await bundle("src/lib/arcade/crews.ts", "arcade-boom-crews");
const J = await bundle("src/lib/arcade/judge.ts", "arcade-boom-judge");

const kids = (n) => Array.from({ length: n }, (_, i) => ({ id: `k${i}`, name: `Child ${i}` }));
const QS = X.SAMPLE_SETS[1].questions;
const cfg = (o = {}) => ({ players: kids(6), crews: 2, questions: QS, plan: L.planFor(4), gates: 8, answers: "question", seed: 11, ...o });
const right = { ok: true, tryNo: 1, together: false, by: "say", teacher: false, skipped: false };
const miss = { ...right, ok: false, tryNo: 2 };

console.log("the forts");
{
  eq("the rules and the physics agree on the forts", [B.BOOM.layouts, B.BOOM.gentleLayouts, B.BOOM.bells], [S.LAYOUTS, S.GENTLE_LAYOUTS, 3]);
  for (const gentle of [false, true]) for (let k = 0; k < S.LAYOUTS; k++) {
    const sim = new S.BoomSim(k, gentle);
    const before = sim.pieces();
    for (let i = 0; i < 240; i++) sim.step(1 / 60);
    const after = sim.pieces();
    const drift = Math.max(...after.map((p, i) => Math.hypot(p.x - before[i].x, p.y - before[i].y) + Math.abs(p.a - before[i].a)));
    ok(`fort ${k}${gentle ? ", under ten" : ""}: three caged bells, and it stands by itself until it is hit`, sim.cages === 3 && sim.freed === 0 && drift < 0.02 && !sim.busy, `cages ${sim.cages}, freed ${sim.freed}, drift ${drift.toFixed(4)}`);
  }
  ok("under ten the fort stands nearer the horn", S.fort(0, true).x < S.fort(0, false).x);
  ok("every piece of every fort rests on the street or on another piece", (() => {
    for (let k = 0; k < S.LAYOUTS; k++) for (const p of S.fort(k, false).pieces) if (p.y - p.h / 2 < -0.001) return false;
    return true;
  })());
}

console.log("a shot");
{
  let bad = "", hits = 0, clean = 0, n = 0, most = 0;
  for (const gentle of [false, true]) for (let k = 0; k < S.LAYOUTS; k++) {
    let best = 0;
    for (let deg = 15; deg <= 70; deg += 5) for (let p = 0.2; p <= 1.001; p += 0.2) {
      const sim = new S.BoomSim(k, gentle);
      const got = S.runShot(sim, deg, p);
      n++; if (got) hits++; else clean++;
      best = Math.max(best, got);
      if (sim.busy) bad = `fort ${k}: a shot at ${deg} degrees, power ${p.toFixed(1)} never came to rest`;
      if (got < 0 || got > 3 || got !== sim.freed) bad = `fort ${k}: ${got} bells`;
      if (sim.pieces().some((x) => !Number.isFinite(x.x + x.y + x.a))) bad = `fort ${k}: a piece flew to nowhere`;
    }
    most = Math.max(most, best);
    if (best < 2) bad = `fort ${k}${gentle ? " (under ten)" : ""}: no single shot frees two bells`;
  }
  ok(`${n} shots at every fort: each comes to rest, with zero to three bells free and every piece somewhere real`, !bad, bad);
  ok("aim matters: some shots free bells and some free none", hits > n * 0.3 && clean > n * 0.15, `${hits} hit, ${clean} free nothing`);
  ok("a good shot can free all three", most === 3);
  const twice = (k) => { const sim = new S.BoomSim(k, false); S.runShot(sim, 32, 0.6); S.runShot(sim, 24, 0.75); return JSON.stringify(sim.pieces().map((p) => [p.x.toFixed(4), p.y.toFixed(4), p.free])); };
  ok("the same shots at the same fort end the same way", twice(2) === twice(2) && twice(1) === twice(1));
  const sim = new S.BoomSim(0, false);
  sim.fire(40, 0.5);
  eq("one boom at a time: a second cannot be fired while the first is flying", [sim.fire(40, 0.5), sim.shots, sim.busy], [false, 1, true]);
  const short = new S.BoomSim(0, false);
  eq("a boom that falls short frees nothing", S.runShot(short, 70, 0), 0);
  const rings = [];
  const heard = new S.BoomSim(0, false);
  heard.hooks.ring = (i) => rings.push(i);
  const got = S.runShot(heard, 20, 0.7);
  ok("every bell that goes free is told to the screen once", rings.length === got && new Set(rings).size === rings.length && rings.every((i) => i >= 0 && i < 3), `${rings} for ${got}`);
  ok("the aim stays inside its limits", S.angleOf(-50) === S.SIM.low && S.angleOf(500) === S.SIM.high && S.speedOf(-1) === S.SIM.slow && S.speedOf(9) === S.SIM.fast);
  const line = S.path(40, 0.5);
  ok("the dotted line shows the curve the boom flies, up from the horn and down to the street", line.length > 6 && line[0].y > S.SIM.muzzle.y && line.every((p) => p.y >= 0) && line[line.length - 1].x > line[0].x);
  for (const k of S.GENTLE_LAYOUTS) {
    const aim = S.firstAim(k, true);
    ok(`under ten, fort ${k}: the horn already points at a cage, so pressing the button frees a bell`, S.runShot(new S.BoomSim(k, true), aim.deg, aim.power) >= 1, JSON.stringify(aim));
  }
  ok("for older classes the first aim only points at the fort", (() => { const a = S.firstAim(2, false); return a.deg === 40 && a.power > 0.2 && a.power < 0.8; })());
}

console.log("a turn");
{
  let s = B.start(cfg());
  eq("two crews with the arcade's names, three riders each, nobody left out", [s.crews.map((c) => c.name), s.crews.map((c) => c.riders.length)], [C.CREW_LOOKS.slice(0, 2).map((c) => c.name), [3, 3]]);
  s = B.begin(s);
  eq("the first crew is up with a question", [s.phase, s.turn, s.asked, !!s.current], ["ask", 0, 1, true]);
  const q = s.current.q;
  const a = B.answered(s, right);
  eq("a right answer pays what it pays in every mode, and loads two booms", [a.phase, a.crews[0].gems, a.shot.booms, a.shot.fired, a.shot.bells], ["aim", C.gemsFor(q, right, 0), B.BOOM.first, 0, 0]);
  ok("the fort is one of the shapes the physics knows", a.shot.layout >= 0 && a.shot.layout < S.LAYOUTS && a.shot.gentle === false);
  const one = B.landed(a, 1);
  eq("the first boom frees one bell: nothing is paid yet and the same child fires again", [one.phase, one.shot.fired, one.shot.bells, one.crews[0].gems, one.turn], ["aim", 1, 1, a.crews[0].gems, 0]);
  const two = B.landed(one, 2);
  const cap = Math.round(C.gemsFor(q, right, 0) * B.BOOM.share);
  eq("the second boom ends the turn: two bells are paid, and the other crew is up", [two.phase, two.turn, two.crews[0].fromBells, two.crews[0].bells, two.last.bells], ["ask", 1, Math.min(2 * B.BOOM.bellGems, cap), 2, 2]);
  const all = B.landed(a, 3);
  eq("all three bells with the first boom ends the turn at once", [all.phase, all.turn, all.crews[0].bells], ["ask", 1, 3]);
  eq("bells never pay more than three tenths of their answer, however well the child shoots", all.crews[0].fromBells, Math.min(3 * B.BOOM.bellGems, cap));
  eq("more bells than the fort holds are not believed, and bells never go back in their cages", [B.landed(a, 99).crews[0].bells, B.landed(B.landed(a, 2), 0).crews[0].bells], [3, 2]);
  eq("two booms that free nothing take nothing away", B.landed(B.landed(a, 0), 0).crews[0].gems, a.crews[0].gems);
  eq("right after the hint: half the gems and one boom", (() => { const r = B.answered(s, { ...right, tryNo: 2 }); return [r.crews[0].gems, r.shot.booms]; })(), [C.gemsFor(q, { ok: true, tryNo: 2, together: false }), B.BOOM.retry]);
  eq("said together: a few gems and one boom", (() => { const r = B.answered(s, { ...right, tryNo: 2, together: true }); return [r.crews[0].gems, r.shot.booms]; })(), [C.GEMS.together, B.BOOM.together]);
  const h = B.answered(s, miss);
  eq("a miss: the wall holds, no gems, no boom, and the question will come back", [h.phase, h.crews[0].gems, h.shot, h.missed.map((m) => m.id)], ["held", 0, null, [q.id]]);
  eq("a skipped question does not come back", B.answered(s, { ...miss, skipped: true }).missed, []);
  let r = B.released(h);
  eq("then the next crew is up", [r.phase, r.turn, r.asked], ["ask", 1, 2]);
  eq("calls out of turn change nothing", [B.landed(s, 3) === s, B.released(s) === s, B.answered(a, right) === a, B.begin(a) === a], [true, true, true, true]);
  const seen = [];
  for (let i = 0; i < 4; i++) { seen.push(r.current.q.id); r = B.landed(B.landed(B.answered(r, right), 0), 0); }
  ok("the missed question is asked again a few turns later", seen.includes(q.id) && seen.indexOf(q.id) >= 2, seen.join(","));
  ok("under ten only the low forts are built", (() => {
    for (let seed = 1; seed <= 40; seed++) { const g = B.answered(B.begin(B.start(cfg({ plan: L.planFor(0), questions: X.SAMPLE_SETS[0].questions, seed }))), right); if (!g.shot.gentle || !S.GENTLE_LAYOUTS.includes(g.shot.layout)) return false; }
    return true;
  })());
  ok("older classes meet every shape of fort", (() => { const seenShapes = new Set(); for (let seed = 1; seed <= 60; seed++) seenShapes.add(B.answered(B.begin(B.start(cfg({ seed }))), right).shot.layout); return seenShapes.size === S.LAYOUTS; })());
}

console.log("last place earns double");
{
  let t = B.begin(B.start(cfg()));
  t = B.released(B.answered(t, miss));                               // crew 0 has nothing
  t = B.landed(B.landed(B.answered(t, right), 0), 0);                // crew 1 leads
  const c = B.answered(t, { ...right, tryNo: 2, together: true });   // crew 0: a few gems, still last
  eq("double for the crew in last place", [c.shot.double, B.landed(c, 3).crews[0].fromBells], [true, B.bellsWorth({ answerGems: C.GEMS.together, double: false }, 3) * 2]);
  eq("one crew alone is never 'last'", B.answered(B.begin(B.start(cfg({ crews: 1 }))), right).shot.double, false);
  eq("the crew in front does not get double", B.answered(B.released(B.answered(B.begin(B.start(cfg())), miss)), right).shot.double, false);
}

console.log("whole games, with real shots");
{
  let bad = "", shares = [], games = 0, shots = 0;
  for (const level of [0, 2, 4, 6]) for (const crews of [1, 2, 3, 4]) for (let seed = 1; seed <= 4 && !bad; seed++) {
    const plan = L.planFor(level);
    const set = level === 0 ? X.SAMPLE_SETS[0].questions : QS;
    const rnd = J.rng(seed * 97 + level);
    let s = B.begin(B.start(cfg({ plan, crews, questions: set, gates: 10, seed, players: kids(3 + (seed % 6)) })));
    let guard = 0, sim = null;
    while (s.phase !== "podium" && guard++ < 300) {
      if (s.phase === "ask") { sim = null; const x = rnd(); s = B.answered(s, x < 0.62 ? right : x < 0.78 ? { ...right, tryNo: 2 } : x < 0.86 && plan.rescue ? { ...right, tryNo: 2, together: true } : miss); }
      else if (s.phase === "aim") {
        if (!sim) sim = new S.BoomSim(s.shot.layout, s.shot.gentle);
        if (plan.gentle !== s.shot.gentle) bad = "the fort does not match the class";
        const aim = S.firstAim(s.shot.layout, s.shot.gentle);
        shots++;
        s = B.landed(s, S.runShot(sim, aim.deg + (rnd() - 0.5) * 30, aim.power + (rnd() - 0.4) * 0.4));
      } else if (s.phase === "held") s = B.released(s);
    }
    games++;
    if (s.phase !== "podium") bad = `level ${level}, ${crews} crews, seed ${seed}: never ended`;
    const sum = B.summary(s);
    if (sum.asked !== Math.min(10, set.length)) bad = `level ${level} seed ${seed}: asked ${sum.asked}`;
    if (JSON.stringify(sum).length > 60000) bad = "the summary is too big to keep";
    const turns = s.crews.map((c) => c.riders.reduce((n, r) => n + r.turns, 0));
    if (Math.max(...turns) - Math.min(...turns) > 1) bad = `level ${level} seed ${seed}: crews' turns ${turns}`;
    for (const c of s.crews) { const t = c.riders.map((r) => r.turns); if (Math.max(...t) - Math.min(...t) > 1) bad = `a rider was left out: ${t}`; }
    if (s.crews.some((c) => c.gems !== c.fromAnswers + c.fromBells)) bad = "gems do not add up";
    if (s.log.some((l) => l.ok ? l.booms < 1 || l.booms > 2 || l.bells > 3 : l.booms !== 0 || l.bells !== 0)) bad = "a turn's booms or bells are wrong";
    shares.push(B.bellShare(s));
    const st = B.standings(s);
    if (st[0].place !== 1 || st.some((x, i) => i > 0 && x.crew.gems > st[i - 1].crew.gems)) bad = "standings out of order";
  }
  ok(`${games} whole games (${shots} real shots), four levels, one to four crews: every one ends on the podium, turns shared evenly, gems add up`, !bad, bad);
  const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
  ok("bells stay small beside the answers: under a quarter of all gems on average", mean < 0.25 && Math.max(...shares) < 0.4, `mean ${mean.toFixed(3)}, most ${Math.max(...shares).toFixed(3)}`);
  const s = B.summary(B.begin(B.start(cfg())));
  eq("the summary is what the Games page keeps: asked, right, crews with gems", [s.mode, typeof s.asked, typeof s.right, Object.keys(s.crews[0])], ["boom_shot", "number", "number", ["name", "gems", "riders"]]);
  ok("no child is ranked: riders carry turns and right answers, no place and no gems", Object.keys(B.summary(B.landed(B.answered(B.begin(B.start(cfg())), right), 3)).riders[0]).join() === "id,turns,right");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
