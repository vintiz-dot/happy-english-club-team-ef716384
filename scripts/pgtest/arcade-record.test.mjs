// The arcade's Phase 1 learning rules from the research review (11 Dec 2026):
//   record.ts  missed questions come back next game, right ones about a week later; each child's record for the
//              teacher only, A to Z; the class's right-first-time rate against 70-85 %
//   ask.ts     every retry carries a hint; the tempting wrong answer is explained; ages 4-6 never type or build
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
const Rec = await bundle("src/lib/arcade/record.ts", "arcade-record");
const A = await bundle("src/lib/arcade/ask.ts", "arcade-record-ask");
const L = await bundle("src/lib/arcade/levels.ts", "arcade-record-levels");
const J = await bundle("src/lib/arcade/judge.ts", "arcade-record-judge");
const M = await bundle("src/lib/arcade/mission.ts", "arcade-record-mission");
const CR = await bundle("src/lib/arcade/crewRun.ts", "arcade-record-crewrun");

const now = new Date("2026-12-20T10:00:00Z");
const ago = (d) => new Date(now.getTime() - d * 86_400_000).toISOString();
const S1 = "11111111-1111-4111-8111-111111111111", S2 = "22222222-2222-4222-8222-222222222222";

console.log("spaced return: missed next game, right about a week later");
{
  const history = [
    { playedAt: ago(8), setId: S1, items: [
      { s: S1, q: "q1", ok: true, t: 1 }, { s: S1, q: "q2", ok: false, t: 2 }, { s: S1, q: "q3", ok: true, t: 2 }, { s: S1, q: "q4", ok: true, t: 1, x: 1 },
    ] },
    { playedAt: ago(2), setId: S2, items: [{ s: S2, q: "a", ok: false, t: 2 }, { s: S2, q: "b", ok: true, t: 1 }] },
    { playedAt: ago(30), setId: S2, items: [{ s: S2, q: "old", ok: false, t: 2 }] },
  ];
  const picks = Rec.reviewPicks(history, now, 12);
  eq("12 questions: up to four come back, missed ones first (oldest first), then a week-old right one", picks.map((p) => `${p.why}:${p.q}`), ["missed:q2", "missed:q3", "missed:a", "week:q1"]);
  ok("a question right first time only two days ago does not come back yet", !picks.some((p) => p.q === "b"));
  ok("a miss more than three weeks old is left to the teacher", !picks.some((p) => p.q === "old"));
  ok("a skipped question is not counted", !picks.some((p) => p.q === "q4"));
  eq("about three in ten: a short game of 8 brings back 2", Rec.reviewPicks(history, now, 8).length, 2);
  eq("the set about to be played is not picked from twice", Rec.reviewPicks(history, now, 12, { setId: S2 }).map((p) => p.q), ["q2", "q3", "q1"]);
  const later = [...history, { playedAt: ago(1), setId: S1, items: [{ s: S1, q: "q2", ok: true, t: 1 }] }];
  ok("once got right first time, a missed question stops coming back as missed", !Rec.reviewPicks(later, now, 20).some((p) => p.q === "q2" && p.why === "missed"));
  eq("nothing kept, nothing comes back", Rec.reviewPicks([], now, 12), []);
}

console.log("mixed in near the front, under new ids");
{
  const q = (id) => ({ id, q: id, type: "say", answer: id, accept: [], options: [], explain: "", picture: "", level: 1, seconds: null, keywords: [], by: null });
  const own = ["q1", "q2", "q3", "q4", "q5", "q6"].map(q);
  const back = [{ pick: { setId: S2, q: "a", why: "missed" }, q: q("a") }, { pick: { setId: S2, q: "q1", why: "week" }, q: q("q1") }];
  const m = Rec.mixIn(own, S1, back);
  eq("the 2nd and 5th places", m.questions.map((x) => x.id), ["q1", "r1-a", "q2", "q3", "r2-q1", "q4", "q5", "q6"]);
  eq("each id says where it came from, a clash of ids is avoided", [m.origins.get("r2-q1"), m.origins.get("q1")], [{ s: S2, q: "q1", why: "week" }, { s: S1, q: "q1" }]);
  eq("every id is unique", new Set(m.questions.map((x) => x.id)).size, m.questions.length);
}

console.log("each child, for the teacher only: A to Z, never by score");
{
  const kids = [{ id: "k-z", name: "Zoe" }, { id: "k-a", name: "An" }, { id: "k-m", name: "Minh" }];
  const history = [
    { playedAt: ago(3), setId: S1, items: [
      { s: S1, q: "q1", ok: true, t: 1, k: "k-z" }, { s: S1, q: "q2", ok: true, t: 1, k: "k-z" }, { s: S1, q: "q3", ok: false, t: 2, k: "k-a" },
      { s: S1, q: "q4", ok: true, t: 2, k: "k-a" }, { s: S1, q: "q5", ok: true, t: 1, g: 1, k: "k-a" }, { s: S1, q: "q6", ok: true, t: 1, k: "stranger" },
    ] },
    { playedAt: ago(1), setId: S1, items: [{ s: S1, q: "q3", ok: true, t: 1, k: "k-a" }] },
  ];
  const r = Rec.childRecords(kids, history, [{ studentId: "k-m", asked: 10, right: 7 }, { studentId: "k-m", asked: 10, right: 9 }]);
  eq("A to Z whatever the scores", r.map((c) => c.name), ["An", "Minh", "Zoe"]);
  eq("An: four turns, one right first time, two with help", [r[0].turns, r[0].firstTry, r[0].helped], [4, 1, 2]);
  eq("An's latest try decides what is left to go over (q3 is now right)", r[0].toGoOver.map((x) => x.q).sort(), ["q4", "q5"]);
  eq("Minh: home missions only", [r[1].turns, r[1].missions], [0, { games: 2, asked: 20, right: 16 }]);
  ok("a child not in the class is left out", !r.some((c) => c.id === "stranger"));
}

console.log("the class's right-first-time rate against 70-85 %");
{
  const items = (n, right) => Array.from({ length: n }, (_, i) => ({ s: S1, q: `q${i}`, ok: i < right, t: 1 }));
  eq("fewer than ten answers: no advice", Rec.classRate([{ playedAt: ago(1), setId: S1, items: items(8, 8) }]), null);
  eq("50 %: easier", Rec.classRate([{ playedAt: ago(1), setId: S1, items: items(20, 10) }]).advice, "easier");
  eq("80 %: about right", Rec.classRate([{ playedAt: ago(1), setId: S1, items: items(20, 16) }]).advice, "right");
  eq("100 %: harder", Rec.classRate([{ playedAt: ago(1), setId: S1, items: items(20, 20) }]).advice, "harder");
  eq("reads kept items back and drops the malformed", Rec.itemsOf({ items: [{ q: "q1", ok: true, t: 2, g: 1, k: "x" }, { q: 3 }, null, { s: S1, q: "q2", ok: false }] }),
    [{ s: null, q: "q1", ok: true, t: 2, g: 1, k: "x" }, { s: S1, q: "q2", ok: false, t: 1 }]);
}

console.log("every retry has a hint; the tempting wrong answer is explained");
{
  const fix = { id: "f", q: "She go to school.", type: "fix", answer: "She goes to school.", accept: [], options: [], explain: "She + goes.", picture: "", level: 2, seconds: null, keywords: [], by: "type" };
  const ch = { id: "c", q: "Two ___", type: "choose", answer: "dogs", accept: [], options: ["dog", "dogs", "doges"], explain: "one dog, two dogs", picture: "", level: 1, seconds: null, keywords: [], by: null, trap: "dog", trapWhy: "Two is more than one: add -s." };
  const plan = L.planFor(4); // band 2: no frame by default before 11 Dec
  const rand = J.rng(3);
  const a = A.openAsk(fix, plan, "question", [fix], rand, false);
  ok("a missed fix gets another try", A.afterMiss(a, plan, { ok: false }, rand));
  ok("...with the answer's key words to a first letter, in the older bands too", typeof a.frame === "string" && a.frame.includes("_"), a.frame);
  const b = A.openAsk(ch, plan, "question", [ch], rand, false);
  A.afterMiss(b, plan, { ok: false, picked: "dog" }, rand);
  eq("falling for the trap says why it is wrong, and that option goes", [b.note, b.struck], ["Two is more than one: add -s.", ["dog"]]);

  // Audit, 12 Dec 2026: a miss with no option tapped (time ran out, "I don't know", the teacher's "Not yet") crossed
  // out any option at random, the right one too: one time in four the second try could not be answered.
  const four = { ...ch, id: "c4", options: ["dog", "dogs", "doges", "dogies"], trap: undefined, trapWhy: undefined };
  const say = (answer, i) => ({ id: `s${i}`, q: `Picture ${i}`, type: "say", answer, accept: i === 0 ? ["A red apple."] : [], options: [], explain: "", picture: "", level: 1, seconds: null, keywords: [], by: "tap" });
  const set = ["It's a red apple.", "It's a big dog.", "It's a small cat.", "I can see a bird."].map(say);
  let lost = 0, gone = 0, kept = 0, tries = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const r = J.rng(seed);
    for (const [q, from] of [[four, [four]], [set[0], set]]) {
      for (const miss of [{ ok: false }, { ok: false, teacher: true }, { ok: false, by: "say", unheard: true }]) {
        const x = A.openAsk(q, plan, "question", from, r, false);
        if (x.way.by !== "tap") continue;
        tries++;
        A.afterMiss(x, plan, miss, r);
        if (x.struck.some((o) => J.judgeTap(q, o).ok)) lost++;
        if (x.struck.length === 1) gone++;
        if (x.way.options.some((o) => !x.struck.includes(o) && J.judgeTap(q, o).ok)) kept++;
      }
    }
  }
  eq("a miss with nothing tapped never crosses out the right answer", [lost, tries > 2000], [0, true]);
  eq("one wrong option still goes, and the right one can still be tapped", [gone, kept], [tries, tries]);
  const three = A.openAsk(ch, plan, "question", [ch], rand, false);
  A.afterMiss(three, plan, { ok: false }, rand);
  ok("three options: a wrong one goes and a wrong one stays, so it is still a choice", three.struck.length === 1 && three.struck[0] !== "dogs" && three.way.options.filter((o) => !three.struck.includes(o)).length === 2, JSON.stringify(three.struck));
}

console.log("ages 4-6 never type or build (the floor for levels 0-1)");
{
  const set = ["It's a red apple.", "It's a big dog.", "It's a small cat.", "I can see a bird."].map((answer, i) => ({ id: `q${i}`, q: `Picture ${i}`, type: "say", answer, accept: [], options: [], explain: "", picture: "", level: 1, seconds: null, keywords: [], by: i % 2 ? "type" : "build" }));
  const young = L.planFor(0), older = L.planFor(4);
  const rand = J.rng(5);
  const ways = (plan, answers) => set.map((q) => A.openAsk(q, plan, answers, set, rand, false).way.by);
  ok("band 0, the teacher's own type/build choice: tapped or said instead", ways(young, "question").every((w) => w === "tap" || w === "say"), ways(young, "question").join(","));
  ok("band 0, a quiet game: tapped", ways(young, "quiet").every((w) => w === "tap"), ways(young, "quiet").join(","));
  ok("band 2 keeps the teacher's choice", ways(older, "question").some((w) => w === "type" || w === "build"), ways(older, "question").join(","));
  const home = M.missionSetup(0, { shift: 0, answers: "quiet", clock: "auto" }, set, false);
  ok("at home, ages 4-6: every question it keeps can be tapped", home.questions.length > 0 && home.questions.every((q) => A.soloWay(q, "quiet", set, J.rng(1), false, true)?.by === "tap"));

  // Audit, 12 Dec 2026: the floor and the microphone's default followed the band the game is PLAYED at, so a class
  // of 4 to 6 year olds set to "Harder" lost both, in class and at home. "Harder" moves the questions, not the age.
  const harder = L.planFor(0, 1), mars = L.planFor(1, 1);
  eq("a band-0 class on Harder plays the next band's game", [harder.band, mars.band, harder.name], [1, 1, "Sentences"]);
  eq("...and keeps its floor and its microphone off by default", [L.isYoung(harder), harder.mic, L.isYoung(mars), mars.mic], [true, false, true, false]);
  eq("the teacher can still turn the microphone on for one game", [L.withChoices(harder, { mic: true }).mic, L.isYoung(L.withChoices(harder, { mic: true }))], [true, true]);
  eq("at its own level nothing changed", [L.isYoung(young), young.mic, young.band], [true, false, 0]);
  eq("an older class is not held to the floor, at any setting", [2, 3, 4, 6, 8].flatMap((lv) => [0, 1].map((sh) => L.isYoung(L.planFor(lv, sh)))).some(Boolean), false);
  eq("an older class keeps its microphone", [L.planFor(2).mic, L.planFor(2, 1).mic, L.planFor(4, -1).mic, L.planFor(4).mic], [true, true, true, true]);
  eq("a band-1 class on Easier plays the first-words game as before: floor on, microphone off", [L.planFor(2, -1).band, L.isYoung(L.planFor(2, -1)), L.planFor(2, -1).mic], [0, true, false]);
  ok("in class on Harder: still tapped or said", ways(harder, "question").every((w) => w === "tap" || w === "say") && ways(harder, "quiet").every((w) => w === "tap"), `${ways(harder, "question").join(",")} / ${ways(harder, "quiet").join(",")}`);
  const choice = (shift, answers) => ({ shift, answers, clock: "auto" });
  eq("at home on Harder the microphone stays shut unless the teacher chose everything aloud", [M.missionWantsMic(0, choice(1, "question"), 600), M.missionWantsMic(1, choice(1, "question"), 600), M.missionWantsMic(0, choice(1, "say"), 600), M.missionWantsMic(0, choice(1, "quiet"), 600)], [false, false, true, false]);
  eq("an older class's mission opens it as before", [M.missionWantsMic(2, choice(0, "question"), 600), M.missionWantsMic(4, choice(1, "question"), 600), M.missionWantsMic(4, choice(0, "question"), 0)], [true, true, false]);
  const homeHarder = M.missionSetup(0, choice(1, "quiet"), set, false);
  ok("at home on Harder: the plan is the child's alone and still the youngest's", homeHarder.plan.solo === true && L.isYoung(homeHarder.plan) && homeHarder.plan.band === 1);
  ok("at home on Harder: every question it keeps is tapped", homeHarder.questions.length > 0 && homeHarder.questions.every((q) => A.openAsk(q, homeHarder.plan, homeHarder.answers, set, J.rng(4), false).way.by === "tap"),
    homeHarder.questions.map((q) => A.openAsk(q, homeHarder.plan, homeHarder.answers, set, J.rng(4), false).way.by).join(","));

  // Audit, 12 Dec 2026: at home, the way a spoken answer comes back when the microphone does not catch it was
  // chosen with the floor left out, so a child of 4 to 6 was handed written word tiles to put in order.
  const homeYoung = L.soloPlan(young, true), homeOlder = L.soloPlan(older, true);
  const aloud = (plan) => set.map((q) => A.openAsk(q, plan, "say", set, J.rng(9), true));
  const fy = aloud(homeYoung), fo = aloud(homeOlder);
  ok("at home, ages 4-6, everything aloud: every question is said", fy.every((a) => a.way.by === "say"));
  ok("...and comes back to TAP when the microphone misses it, never to type or build", fy.every((a) => a.fallback?.by === "tap"), fy.map((a) => a.fallback?.by).join(","));
  A.afterMiss(fy[0], homeYoung, { ok: false, by: "say", unheard: true }, J.rng(2));
  eq("the second try is the tapped one, with the hint", [fy[0].way.by, fy[0].tryNo, typeof fy[0].frame, fy[0].note], ["tap", 2, "string", "We could not hear it. Try it this way!"]);
  ok("band 2 at home still comes back to build", fo.every((a) => a.way.by === "say") && fo.some((a) => a.fallback?.by === "build"), fo.map((a) => a.fallback?.by).join(","));

  // Audit, 12 Dec 2026: Crew Run picked each question's way of answering itself and never applied the floor.
  const kids = Array.from({ length: 6 }, (_, i) => ({ id: `k${i}`, name: `Child ${i}` }));
  const crewWays = (plan, answers, mic) => {
    const seen = [];
    for (let seed = 1; seed <= 40; seed++) {
      let s = CR.begin(CR.start({ players: kids, crews: 2, questions: set, plan, gates: 4, answers, mic, seed }));
      let steps = 0;
      while (s.phase !== "podium" && steps++ < 200) {
        if (s.phase === "ride") s = CR.arrive(s);
        else if (s.phase === "gate") { seen.push(s.current.way); s = CR.answer(s, { ok: true, teacher: true }); }
        else if (s.phase === "echo" || s.phase === "prize") s = CR.proceed(s);
        else if (s.phase === "crate") s = CR.pick(s, 0);
        else if (s.phase === "shout") s = CR.shouted(s);
      }
    }
    return seen;
  };
  const by = (ws) => [...new Set(ws.map((w) => w.by))].sort().join(",");
  const y1 = crewWays(young, "question", false), y2 = crewWays(young, "quiet", false), y3 = crewWays(L.withChoices(young, { mic: true }), "question", true);
  ok("Crew Run, band 0, the teacher's own type/build choice: tapped or said instead", y1.length > 150 && y1.every((w) => w.by === "tap" || w.by === "say"), by(y1));
  ok("Crew Run, band 0, a quiet game: tapped", y2.every((w) => w.by === "tap"), by(y2));
  ok("Crew Run, band 0, the microphone on: still never typed or built", y3.every((w) => w.by === "tap" || w.by === "say"), by(y3));
  ok("Crew Run, band 0: an answer to tap comes with its options", y1.filter((w) => w.by === "tap").every((w) => Array.isArray(w.options) && w.options.length >= 3));
  const y4 = crewWays(harder, "question", false);
  ok("Crew Run, a band-0 class on Harder: tapped or said", y4.length > 150 && y4.every((w) => w.by === "tap" || w.by === "say"), by(y4));
  const o1 = crewWays(older, "question", false);
  ok("Crew Run, band 2 keeps the teacher's choice", o1.some((w) => w.by === "type") && o1.some((w) => w.by === "build"), by(o1));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
