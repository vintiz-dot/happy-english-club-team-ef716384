// Questions from earlier games come back in the FIRST HALF of the next one, whatever the game (bug audit, 2 Jan 2027).
// Lane Dash, Boom Shot and the case files shuffle their questions, and Crew Run, the Keep and the mystery sort them by
// level, so the early place record.ts mixIn gave a returning question was lost and a class could finish without it.
// Plays 200 whole games of each kind with the real files: twelve turns, three questions waiting, answers by a die.
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
async function bundle(rel, name) {
  const out = resolve(tmpdir(), `returning-${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const A = "src/lib/arcade/";
const Rec = await bundle(A + "record.ts", "record"), O = await bundle(A + "order.ts", "order"), L = await bundle(A + "levels.ts", "levels"), J = await bundle(A + "judge.ts", "judge");
const Dash = await bundle(A + "laneDash.ts", "dash"), Boom = await bundle(A + "boomShot.ts", "boom"), Run = await bundle(A + "crewRun.ts", "run");
const Keep = await bundle(A + "modes/core.ts", "core"), Idea = await bundle(A + "conceptGames.ts", "concept");
const Files = await bundle(A + "casefiles/engine.ts", "files"), Cases = await bundle(A + "casefiles/cases/index.ts", "cases"), Guest = await bundle(A + "mystery/case.ts", "guest");

const Q = (id, level, answer = id) => ({ id, q: `Question ${id}?`, type: "choose", answer, accept: [], options: [answer, `not ${answer}`, "never"], explain: "", picture: "", level, seconds: null, keywords: [], by: null });
const OWN = Array.from({ length: 24 }, (_, i) => Q(`q${i + 1}`, 1 + (i % 3)));
// one from another set, one more with an answer the set has too, and one the class missed in this very set
const BACK = [
  { pick: { setId: "other", q: "a", why: "missed" }, q: Q("a", 3) },
  { pick: { setId: "other", q: "b", why: "week" }, q: Q("b", 2, "q5") },
  { pick: { setId: "this", q: "q20", why: "missed" }, q: OWN[19] },
];
const mixed = Rec.mixIn(OWN, "this", BACK).questions;
const WANT = ["r1-a", "r2-b", "q20"];
const kids = Array.from({ length: 8 }, (_, i) => ({ id: `k${i}`, name: `Child ${i}` }));
const plan = L.planFor(4);
const common = { players: kids, crews: 2, questions: mixed, plan, gates: 12, answers: "question", mic: false };
const die = (rnd) => (rnd() < 0.6 ? { ok: true, tryNo: 1, together: false, by: "tap", teacher: false, skipped: false } : { ok: false, tryNo: 2, together: false, by: "tap", teacher: false, skipped: false });

/** Each game: the questions asked, in order, and how many turns it has. */
const GAMES = {
  "Lane Dash": (seed, rnd) => {
    let s = Dash.begin(Dash.start({ ...common, seed })); const asked = [];
    while (s.phase !== "podium") { asked.push(s.current.q.id); s = Dash.answered(s, die(rnd)); s = s.phase === "dash" ? Dash.dashed(s, 5) : Dash.released(s); }
    return { asked, total: s.total };
  },
  "Boom Shot": (seed, rnd) => {
    let s = Boom.begin(Boom.start({ ...common, seed })); const asked = [];
    while (s.phase !== "podium") { asked.push(s.current.q.id); s = Boom.answered(s, die(rnd)); if (s.phase === "held") s = Boom.released(s); else while (s.phase === "aim") s = Boom.landed(s, 1); }
    return { asked, total: s.total };
  },
  "Crew Run": (seed, rnd) => {
    let s = Run.begin(Run.start({ ...common, seed })); const asked = [];
    for (let i = 0; i < 400 && s.phase !== "podium"; i++) {
      if (s.phase === "ride") { if (!s.current.boss && s.current.tryNo === 1) asked.push(s.current.q.id); s = Run.arrive(s); }
      else if (s.phase === "gate") s = Run.answer(s, { ok: rnd() < 0.6 });
      else if (s.phase === "crate") s = Run.pick(s, 0);
      else if (s.phase === "shout") s = Run.shouted(s);
      else s = Run.proceed(s);
    }
    return { asked, total: s.gates };
  },
  "the big idea games": (seed, rnd) => {
    let s = Idea.begin(Idea.start({ ...common, gameId: "cause_chain", seed })); const asked = [];
    while (s.phase !== "podium") { asked.push(s.current.q.id); s = Idea.answered(s, die(rnd)); if (s.phase === "concept") s = Idea.chooseConcept(s, 0); s = Idea.continueTurn(s); }
    return { asked, total: s.total };
  },
  "the case files": (seed, rnd) => {
    let s = Files.begin(Files.start({ ...common, file: Cases.caseFor(2, "theft"), seed })); const asked = [];
    for (let i = 0; i < 900 && !["podium", "report"].includes(s.phase); i++) {
      if (s.phase === "lock") { asked.push(s.current.q.id); s = Files.resolve(s, die(rnd)); }
      else if (s.phase === "pick") { const a = Files.available(s); s = a.evidence.length ? Files.open(s, a.evidence[0].id) : Files.ask(s, a.questions[0].id); }
      else if (s.phase === "read") s = Files.pass(s);
      else s = Files.proceed(s);
    }
    return { asked, total: s.turns };
  },
  "the Midnight Guest": (seed, rnd) => {
    let s = Guest.begin(Guest.start({ ...common, size: 128, locks: 2, tone: null, seed })); const asked = []; let turn = 0;
    for (let i = 0; i < 900 && s.phase !== "podium"; i++) {
      if (s.asked > turn) { turn = s.asked; asked.push(s.current.q.id); }
      if (s.phase === "lock") s = s.current.claim && !s.current.claim.ruled ? Guest.rule(s, "trust") : Guest.resolve(s, die(rnd));
      else if (s.phase === "clue") s = s.clue.accuse ? Guest.accuse(s, s.cast.culprit) : Guest.release(s, !s.clue.value);
      else s = Guest.proceed(s);
    }
    return { asked, total: s.rounds * s.locks };
  },
};

for (const [name, play] of Object.entries(GAMES)) {
  let bad = "", beside = 0;
  const answer = new Map(mixed.map((q) => [q.id, O.answerKey(q)]));
  for (let seed = 1; seed <= 200; seed++) {
    const { asked, total } = play(seed, J.rng(seed * 31 + 7));
    const half = asked.slice(0, Math.floor(total / 2));
    for (const id of WANT) if (!half.includes(id)) bad ||= `seed ${seed}, ${id} not in the first ${Math.floor(total / 2)} of ${total}: ${asked.join(" ")}`;
    for (let i = 1; i < half.length; i++) if (answer.get(half[i]) === answer.get(half[i - 1])) beside++;
  }
  ok(`${name}: 200 games, all three returning questions asked in the first half of every one`, !bad, bad);
  ok(`${name}: and as good as never the same answer twice running there (at most 2 in 1,000 turns)`, beside <= 2, `${beside} times`);
}

console.log("the rule by itself");
{
  const by = new Map(mixed.map((q) => [q.id, q]));
  const find = (id) => by.get(id);
  ok("nothing returning: the engine picks as it always did", O.backNowIndex(["q1", "q2"], find, "", 1, 12) === -1);
  ok("the first turn is the set's own", O.backNowIndex(["q1", "r1-a"], find, "", 0, 12) === -1);
  ok("a very short game still asks it in its first half", O.backNowIndex(["q1", "r1-a"], find, "", 0, 3) === 1);
  ok("one with the answer just given waits a turn", O.backNowIndex(["r2-b", "q1"], find, "q5", 1, 12) === -1 && O.backNowIndex(["r2-b", "r1-a"], find, "q5", 1, 12) === 1);
  ok("past the half it changes nothing", O.backNowIndex(["r1-a"], find, "", 6, 12) === -1);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
