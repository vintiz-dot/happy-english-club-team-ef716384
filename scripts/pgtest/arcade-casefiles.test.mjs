// Case Files (the arcade's investigation game; owner, 11 Dec 2026): the pure rules and every case.
//   casefiles/types.ts          what a case is (content only)
//   casefiles/cases/*.ts        the cases, at each class level and cover
//   casefiles/check.ts          is a case fair: one solution, proved by evidence that can be reached
//   casefiles/engine.ts         leads, evidence, interviews, contradictions, the report out of 40
// Drives the real files; whole games are played from many seeds.
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const src = (rel) => readFileSync(resolve(repo, rel), "utf8");

async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const C = await bundle("src/lib/arcade/casefiles/cases/index.ts", "casefiles-cases");
const K = await bundle("src/lib/arcade/casefiles/check.ts", "casefiles-check");
const E = await bundle("src/lib/arcade/casefiles/engine.ts", "casefiles-engine");
const L = await bundle("src/lib/arcade/levels.ts", "casefiles-levels");
const X = await bundle("src/lib/arcade/sample.ts", "casefiles-sample");
const J = await bundle("src/lib/arcade/judge.ts", "casefiles-judge");
const M = await bundle("src/lib/arcade/mission.ts", "casefiles-mission");

console.log("every case is fair");
for (const f of C.everyCase()) {
  const bad = K.checkCase(f);
  ok(`${f.title}, band ${f.band}, ${f.cover}: one solution, proved, readable at this level`, bad.length === 0, bad.slice(0, 6).join(" | "));
}

console.log("the checker catches an unfair case");
{
  const base = () => JSON.parse(JSON.stringify(C.caseFor(2)));
  const finds = (name, change, pattern) => { const f = base(); change(f); const bad = K.checkCase(f); ok(name, bad.some((b) => pattern.test(b)), bad.join(" | ").slice(0, 200) || "no problem found"); };
  finds("nothing breaks the culprit's alibi", (f) => { f.contradictions = f.contradictions.filter((c) => !c.key); }, /could only be guessed/);
  finds("an innocent guest nothing clears", (f) => { f.clears = f.clears.filter((c) => c.suspect !== "pond"); }, /Mr Pond is innocent but nothing proves it/);
  finds("a culprit who is also cleared: two answers", (f) => { f.clears.push({ suspect: "cobble", evidence: "bill", why: "x" }); }, /two answers/);
  finds("a decisive contradiction about an innocent guest", (f) => { f.contradictions.find((c) => c.id === "c-room").key = true; }, /who is innocent/);
  finds("evidence that waits on itself", (f) => { f.evidence.find((e) => e.id === "keylog").needs = ["pip"]; f.evidence.find((e) => e.id === "pip").needs = ["keylog"]; }, /can never be found/);
  finds("a proof that costs more leads than the shortest game has", (f) => {
    for (const c of f.contradictions) if (c.key && c.id !== "k-key") c.key = false;
    f.evidence.find((e) => e.id === "keylog").needs = ["keys"]; f.evidence.find((e) => e.id === "keys").needs = ["card"]; f.evidence.find((e) => e.id === "card").needs = ["letter"]; f.evidence.find((e) => e.id === "letter").needs = ["threat"];
  }, /costs 5 leads/);
  finds("points that do not add up to 40", (f) => { f.rubric.motive = 6; }, /add up to 41/);
  finds("a sentence too long for the level", (f) => { f.statements[0].text = "I was in the greenhouse all evening and I was watering every one of my orchids by the light of my old lantern while the storm was blowing outside."; }, /this level reads 26 at most/);
  finds("a harmless cover that says somebody is dead", (f) => { f.brief[1] = "Lord Ashby was found dead."; }, /nobody is hurt/);
  finds("violence described", (f) => { f.cover = "murder"; f.brief[1] = "There was blood on the carpet."; }, /never describes violence/);
  finds("the murder cover for a young class", (f) => { f.cover = "murder"; f.band = 1; }, /only for the two oldest bands/);
  finds("a timeline out of order", (f) => { f.timeline[2].time = "7:00"; }, /timeline is out of order/);
  finds("supporting evidence that clears an innocent guest", (f) => { f.supports.push("photo"); }, /cannot also support/);
  eq("the murder cover is never given below the two top bands", [C.caseFor(0, "murder").cover, C.caseFor(1, "murder").cover, C.caseFor(2, "murder").cover, C.caseFor(3, "murder").cover, C.caseFor(3).cover], ["theft", "theft", "murder", "murder", "theft"]);
  eq("the murder cover says dead once, in the brief and the notes, and nowhere describes it", JSON.stringify(C.caseFor(2, "murder")).match(/\bdead\b/g)?.length, 2);
}

// ------------------------------------------------------------------ whole games

const players = Array.from({ length: 9 }, (_, i) => ({ id: `p${i + 1}`, name: `Child ${i + 1}` }));
const setFor = (band) => X.sampleFor(band).questions;

/**
 * Play a whole game. `skill`: the chance a question is answered right. `eye`: the chance a waiting contradiction is
 * caught, and each line of the report written right. `wild`: the chance of a challenge that proves nothing.
 */
function play(seed, band, { skill = 1, eye = 1, wild = 0, crews = 3, gates = 12, cover = "theft", solo = false, set = null, smart = true } = {}) {
  const rand = J.rng(seed * 7919 + 101);
  const file = C.caseFor(band, cover);
  let plan = L.planFor(band * 2), questions = set ?? setFor(band), who = players, n = crews;
  if (solo) {
    const m = M.missionSetup(band * 2, { shift: 0, answers: "quiet", clock: "auto" }, questions, false);
    plan = m.plan; questions = m.questions; gates = m.gates; who = [{ id: "kid", name: "Linh" }]; n = 1;
  }
  let s = E.start({ players: who, crews: n, questions, plan, file, gates, seed });
  const seen = { phases: new Set(), scares: 0, catches: 0, handover: null, picks: [], twist: 0, over: 0 };
  const worth = (id) => (file.supports.includes(id) || file.contradictions.some((c) => c.evidence === id) ? 2 : file.clears.some((c) => c.evidence === id) ? 1 : 0);
  s = E.begin(s);
  for (let i = 0; i < 900 && s.phase !== "podium"; i++) {
    seen.phases.add(s.phase);
    const p = s.phase;
    const tryCatch = () => {
      if (s.challenged) return false;
      const w = E.waiting(s);
      if (w.length && rand() < eye) { s = E.challenge(s, w[0].statement, w[0].evidence); seen.catches++; return true; }
      if (rand() < wild && s.heard.length && s.found.length) {
        const st = s.heard[Math.floor(rand() * s.heard.length)], ev = s.found[Math.floor(rand() * s.found.length)];
        if (!E.contradictionOf(file, st, ev)) { s = E.challenge(s, st, ev); return true; }
      }
      return false;
    };
    if (p === "lock") s = E.resolve(s, rand() < skill ? { ok: true, tryNo: rand() < 0.8 ? 1 : 2, together: false, by: "tap" } : { ok: false, tryNo: 2, together: false, by: "tap" });
    else if (p === "pick") {
      if (tryCatch()) continue;
      const a = E.available(s);
      const ev = a.evidence.slice().sort((x, y) => (smart ? worth(y.id) - worth(x.id) : 0));
      const takeQ = a.questions.length && (!ev.length || rand() < 0.35);
      if (takeQ) { const q = a.questions[Math.floor(rand() * a.questions.length)]; seen.picks.push(q.id); s = E.ask(s, q.id); }
      else { const e = smart ? ev[0] : ev[Math.floor(rand() * ev.length)]; seen.picks.push(e.id); s = E.open(s, e.id); }
    } else if (p === "read") { if (!tryCatch()) s = E.pass(s); }
    else if (p === "report") {
      const good = rand() < eye;
      const line = s.step;
      if (line === "culprit") s = E.write(s, good ? file.culprit : file.suspects.find((x) => x.id !== file.culprit).id);
      else if (line === "motive") s = E.write(s, good ? file.motives.find((m) => m.suspect === file.culprit).id : file.motives.find((m) => m.suspect !== file.culprit).id);
      else if (line === "alibi") s = E.write(s, good ? file.alibi.right : file.alibi.options.find((o) => o.id !== file.alibi.right).id);
      else if (line === "evidence") {
        const k = E.evidenceAsk(s);
        const best = s.found.slice().sort((x, y) => (good ? 1 : -1) * ((file.supports.includes(y) ? 1 : 0) - (file.supports.includes(x) ? 1 : 0)));
        s = E.write(s, best.slice(0, k));
      } else if (line === "timeline") {
        const want = file.timeline.filter((t) => t.ask).map((t) => t.id);
        s = E.write(s, good ? want : want.slice().reverse());
      }
    } else if (p === "say") s = E.said(s, rand() < eye ? { ok: true, tryNo: 1 } : { ok: false, tryNo: 2 });
    else {
      if (p === "scare") seen.scares++;
      if (p === "twist") seen.twist++;
      if (p === "handover") seen.handover = { given: s.given.slice(), heard: s.heard.slice() };
      s = E.proceed(s);
    }
    seen.over = Math.max(seen.over, ...s.crews.map((c) => c.gems - E.HOME.gemsPerQuestion * Math.max(1, new Set(s.log.map((l) => l.q)).size)));
  }
  return { s, seen, file };
}

console.log("a perfect game");
for (const band of [0, 1, 2, 3]) {
  const { s, seen, file } = play(5, band);
  eq(`band ${band}: the right guest is named, full marks, three stars`, [s.phase, s.ending, s.score.total, s.score.of, s.score.stars], ["podium", "caught", 40, 40, 3]);
  ok(`band ${band}: the culprit's alibi was broken by the detectives themselves (nothing handed over)`, s.given.length === 0 && file.contradictions.some((c) => c.key && s.caught.includes(c.id)), `given ${s.given.join()} caught ${s.caught.join()} picks ${seen.picks.join()} ended ${s.ended} strikes ${s.strikes}`);
  ok(`band ${band}: every crew is paid the same for the report they wrote together`, s.crews.every((c) => c.gems >= 400));
  if (band > 0) ok(`band ${band}: new evidence arrives half way, once`, seen.twist === 1 && seen.phases.has("twist"));
  else ok("band 0: no second batch, so no interruption", seen.twist === 0);
}

console.log("the report is marked on reasoning");
{
  // every question missed: no lead is ever earned, and still the case can be reasoned out
  const { s, seen, file } = play(3, 2, { skill: 0, eye: 1 });
  ok("with no lead earned, the Inspector hands over the proof before the report", !!seen.handover && seen.handover.given.length >= 1 && file.contradictions.some((c) => c.key && s.found.includes(c.evidence) && s.heard.includes(c.statement)), JSON.stringify(seen.handover));
  eq("and the investigation ended on the clock, not by running out of turns", s.ended, "midnight");
  ok("the report can still be written and marked", s.phase === "podium" && s.ending === "caught" && s.score.total >= 25, `${s.score.total}`);

  // a guess: the right name and nothing else
  let g = E.begin(E.start({ players, crews: 2, questions: setFor(2), plan: L.planFor(4), file: C.caseFor(2), gates: 8, seed: 9 }));
  for (let i = 0; i < 300 && g.phase !== "report"; i++) g = g.phase === "lock" ? E.resolve(g, { ok: false, tryNo: 2, together: false }) : E.proceed(g);
  const f = g.file;
  g = E.write(g, f.culprit);
  g = E.write(g, f.motives.find((m) => m.suspect !== f.culprit).id);
  g = E.write(g, [...new Set(g.found.filter((id) => !f.supports.includes(id)).concat(g.found))].slice(0, E.evidenceAsk(g)));
  g = E.write(g, f.alibi.options.find((o) => o.id !== f.alibi.right).id);
  g = E.write(g, f.timeline.filter((t) => t.ask).map((t) => t.id).reverse());
  g = E.said(g, { ok: false, tryNo: 2 });
  ok("the right name alone is a quarter of the marks, and one star", g.score.total >= 10 && g.score.total <= 16 && g.score.stars === 1, `${g.score.total}`);

  // the wrong name with everything else right
  let w = E.begin(E.start({ players, crews: 2, questions: setFor(2), plan: L.planFor(4), file: C.caseFor(2), gates: 8, seed: 9 }));
  for (let i = 0; i < 300 && w.phase !== "report"; i++) w = w.phase === "lock" ? E.resolve(w, { ok: false, tryNo: 2, together: false }) : E.proceed(w);
  w = E.write(w, "whistle");
  w = E.write(w, f.motives.find((m) => m.suspect === f.culprit).id);
  w = E.write(w, w.found.filter((id) => f.supports.includes(id)).slice(0, E.evidenceAsk(w)));
  w = E.write(w, f.alibi.right);
  w = E.write(w, f.timeline.filter((t) => t.ask).map((t) => t.id));
  w = E.said(w, { ok: true, tryNo: 1 });
  eq("the wrong name: the culprit gets away and there are no stars, whatever else is right", [w.ending, w.score.stars, w.score.marks.find((m) => m.line === "culprit").got], ["escaped", 0, 0]);
  ok("careful reasoning with the wrong name still outscores a lucky guess (the owner's rule)", w.score.total > g.score.total, `${w.score.total} against ${g.score.total}`);

  // the timeline line
  const order = f.timeline.filter((t) => t.ask).map((t) => t.id);
  const tl = (ids) => { const x = JSON.parse(JSON.stringify(w)); x.report.timeline = ids; return E.mark(x).marks.find((m) => m.line === "timeline").got; };
  const swap = order.slice(); [swap[1], swap[2]] = [swap[2], swap[1]];
  eq("the timeline: all in order 5, two neighbours swapped 3, backwards 0", [tl(order), tl(swap), tl(order.slice().reverse())], [5, 3, 0]);
  ok("the events are never shown already in order", [1, 2, 3, 4, 5, 6, 7, 8].every((seed) => { const x = E.start({ players, crews: 2, questions: setFor(2), plan: L.planFor(4), file: C.caseFor(2), gates: 8, seed }); return E.timelineAsk(x).map((t) => t.id).join() !== order.join(); }));
}

console.log("leads, picks and challenges");
{
  let s = E.begin(E.start({ players, crews: 2, questions: setFor(2), plan: L.planFor(4), file: C.caseFor(2), gates: 8, seed: 4 }));
  eq("the detectives start with what lay at the scene", s.found, ["notes", "door", "oil"]);
  s = E.proceed(s);
  eq("then they hear every suspect's public statement", [s.phase, s.heard.length], ["lineup", 5]);
  s = E.proceed(s);
  eq("a crew's detective is asked one of the teacher's questions", [s.phase, !!s.current.q, s.lead], ["lock", true, false]);
  eq("nothing can be opened without a lead", E.open(s, "photo"), s);
  const before = E.available(s);
  ok("the second batch is not on offer yet", !before.evidence.some((e) => e.batch === 2) && before.evidence.length >= 6);
  const missed = E.resolve(s, { ok: false, tryNo: 2, together: false });
  eq("a miss: no lead, the clock moves, the next crew is up", [missed.phase, missed.lead, missed.strikes, missed.current.crew !== s.current.crew], ["lock", false, 1, true]);
  s = E.resolve(s, { ok: true, tryNo: 1, together: false });
  eq("a right answer earns a lead", [s.phase, s.lead], ["pick", true]);
  const crew = s.current.crew;
  eq("a statement and evidence that do not clash: the lights, a strike, and the lead is still theirs", (() => { const x = E.challenge(s, "pond-says", "oil"); const y = E.proceed(x); return [x.phase, x.strikes, y.phase, y.lead, y.current.crew === crew]; })(), ["scare", 1, "pick", true, true]);
  eq("after a wrong challenge, no more this turn", (() => { const x = E.proceed(E.challenge(s, "pond-says", "oil")); return E.challenge(x, "whistle-says", "oil") === x; })(), true);
  s = E.open(s, "cook");
  eq("the lead is spent on the cook's story, and everybody reads it", [s.phase, s.reading, s.lead, s.found.includes("cook")], ["read", { kind: "evidence", id: "cook" }, false, true]);
  const caught = E.challenge(s, "thimble-says", "cook");
  eq("it catches Miss Thimble out: a lie, and not the crime", [caught.phase, caught.lastCatch, caught.caught, caught.file.contradictions.find((c) => c.id === "c-kitchen").key], ["caught", "c-kitchen", ["c-kitchen"], false]);
  ok("the crew is paid for the catch", caught.crews[crew].gems - s.crews[crew].gems === E.BONUS.catch);
  const again = E.proceed(caught);
  eq("a crew that is right may look again: back to the card, the challenge still theirs", [again.phase, again.reading, again.challenged, again.current.crew === crew], ["read", { kind: "evidence", id: "cook" }, false, true]);
  eq("a wrong challenge from the card ends the turn after the fright", (() => { const x = E.challenge(again, "pond-says", "cook"); const y = E.proceed(x); return [x.phase, y.phase, y.current.crew !== crew]; })(), ["scare", "lock", true]);
  const on = E.pass(again);
  eq("then the next crew is up", [on.phase, on.current.crew !== crew, on.done], ["lock", true, 1]);
  eq("a contradiction already caught costs nothing and changes nothing", (() => { let x = E.resolve(on, { ok: true, tryNo: 1, together: false }); return E.challenge(x, "thimble-says", "cook") === x; })(), true);
  eq("a question that needs evidence is not on offer before it", E.available(s).questions.every((q) => (q.needs ?? []).every((n) => s.found.includes(n))), true);
}

console.log("many games, every level");
{
  let games = 0, bad = "", caught = 0, strong = 0, strongWon = 0;
  for (const band of [0, 1, 2, 3]) for (let seed = 1; seed <= 20; seed++) for (const [skill, eye, wild] of [[1, 1, 0], [0.75, 0.8, 0.1], [0.4, 0.5, 0.3]]) for (const gates of [8, 12, 20]) {
    const cover = band >= 2 && seed % 2 ? "murder" : "theft";
    const { s, seen, file } = play(seed, band, { skill, eye, wild, gates, crews: 1 + (seed % 4), cover, smart: seed % 3 !== 0 });
    games++;
    const sum = E.summary(s);
    if (s.phase !== "podium") bad ||= `band ${band} seed ${seed}: stuck in ${s.phase}`;
    else if (s.score.total > 40 || s.score.of !== 40) bad ||= `band ${band} seed ${seed}: ${s.score.total} of ${s.score.of}`;
    else if (!file.contradictions.some((c) => c.key && s.found.includes(c.evidence) && s.heard.includes(c.statement))) bad ||= `band ${band} seed ${seed}: the report was asked for without the proof on the board`;
    else if (s.done > s.turns) bad ||= `band ${band} seed ${seed}: ${s.done} turns of ${s.turns}`;
    else if (band === 0 && s.ended === "midnight") bad ||= `band ${band} seed ${seed}: the youngest ran out of time`;
    else if (new Set(s.found).size !== s.found.length || new Set(s.heard).size !== s.heard.length) bad ||= `band ${band} seed ${seed}: something is on the board twice`;
    else if (sum.right > sum.asked || JSON.stringify(sum).length > 60000) bad ||= `band ${band} seed ${seed}: the summary`;
    else if (seen.picks.some((id) => file.evidence.find((e) => e.id === id)?.batch === 0)) bad ||= `band ${band} seed ${seed}: a lead was spent on what lay at the scene`;
    const prizes = E.awards(s);
    for (const title of new Set(prizes.map((a) => a.title))) {
      const held = prizes.filter((a) => a.title === title).map((a) => a.crew);
      if (held.length >= s.crews.length || new Set(held).size !== held.length || held.some((id) => !s.crews[id])) bad ||= `band ${band} seed ${seed}: the award "${title}" went to ${held.length} of ${s.crews.length} crews`;
    }
    if (prizes.some((a) => a.title === "Best Reasoning" && (s.crews[a.crew].slips > 0 || s.crews[a.crew].catches < 1))) bad ||= `band ${band} seed ${seed}: Best Reasoning for a crew that was wrong about a lie`;
    if (s.ending === "caught") caught++;
    if (skill === 0.75) { strong++; if (s.ending === "caught") strongWon++; }
  }
  ok(`${games} whole games end on the podium with the proof on the board and a report out of 40`, !bad, bad);
  {
    const { s, seen } = play(2, 0, { gates: 20, crews: 2 });
    eq("the youngest's small case ends when nothing is left to find, not after twenty questions", [s.ended, s.done < s.turns, s.found.length, s.phase], ["all", true, s.file.evidence.length, "podium"]);
    const b = play(2, 2, { gates: 24, crews: 2 });
    ok("a long game of the big case ends when everything is found and everybody has been asked", b.s.ended === "all" && b.s.found.length === b.s.file.evidence.length && b.seen.twist === 1, `${b.s.ended} ${b.s.done}/${b.s.turns}`);
    const c = play(4, 2, { gates: 12, crews: 2, smart: false });
    ok("a game of the usual length is not cut short", c.s.ended === "turns" && c.s.done === c.s.turns, `${c.s.ended} ${c.s.done}/${c.s.turns}`);
  }
  {
    const x = structuredClone(play(3, 2, { gates: 12, crews: 3 }).s);
    [[2, 0, 4, 500], [2, 1, 4, 400], [0, 0, 4, 300]].forEach(([catches, slips, brought, gems], i) => Object.assign(x.crews[i], { catches, slips, brought, gems }));
    const got = E.awards(x).map((a) => `${a.title}:${a.crew}`).sort();
    eq("crews that tie share an award, an award every crew would get is not given, and awards go to crews, never to a child", got, ["Best Detectives:0", "Best Reasoning:0", "Most Observant:0", "Most Observant:1"]);
  }
  ok("a class that reads three lines in four right usually names the right guest", strongWon / strong > 0.7, `${strongWon} of ${strong}`);
}

console.log("one child at home");
{
  let games = 0, bad = "";
  for (const band of [0, 1, 2, 3]) for (let seed = 1; seed <= 20; seed++) for (const [skill, eye] of [[1, 1], [0.7, 0.7], [0.3, 0.4]]) {
    const { s, seen } = play(seed, band, { skill, eye, wild: 0.1, solo: true });
    const sum = E.summary(s);
    const gems = sum.crews.reduce((n, c) => n + c.gems, 0);
    games++;
    if (s.phase !== "podium") bad ||= `band ${band} seed ${seed}: stuck in ${s.phase}`;
    else if (s.crews.length !== 1 || s.crews[0].riders[0].id !== "kid") bad ||= `band ${band} seed ${seed}: not one detective`;
    else if (s.asked > 10 || s.turns > 10) bad ||= `band ${band} seed ${seed}: ${s.asked} questions, ${s.turns} turns`;
    else if (sum.asked < 1 && skill > 0) bad ||= `band ${band} seed ${seed}: nothing asked`;
    else if (gems > E.HOME.gemsPerQuestion * Math.max(1, sum.asked) || seen.over > 0) bad ||= `band ${band} seed ${seed}: ${gems} gems for ${sum.asked} questions`;
    else if (E.awards(s).length) bad ||= `band ${band} seed ${seed}: an award with nobody to compare with`;
  }
  ok(`${games} solo games started as the child's page starts them: within the mission, within what the database keeps`, !bad, bad);
  const q = E.sayQuestion(C.caseFor(2), "whistle");
  eq("alone, the accusation is built from its words, and it names the guest the child accused", [q.type, q.by, q.answer], ["order", "build", "Mrs Whistle must have gone into the library during the power cut."]);
}

console.log("the screen");
{
  const art = src("src/components/arcade/casefiles/Art.tsx");
  const drawn = (art.match(/const ART:.*?= \{([^}]*)\}/)?.[1] ?? "").split(",").map((x) => x.split(":")[0].trim()).filter(Boolean).sort();
  eq("every drawing the checker allows a case to ask for is drawn, and no other", drawn, [...K.ART_KEYS].sort());
  const used = [...new Set(C.everyCase().flatMap((f) => f.evidence.map((e) => e.art).filter(Boolean)))];
  ok("every picture in the cases is one of them", used.length > 0 && used.every((id) => drawn.includes(id)), used.join(" "));
  const mode = src("src/components/arcade/modes/case_files.mode.ts");
  ok("the mode is in the arcade for the class screen and for home, on the teacher's question sets", /id: "case_files"/.test(mode) && /usesSet: true/.test(mode) && /places: \["class", "home"\]/.test(mode));
  const screen = src("src/components/arcade/casefiles/CaseFiles.tsx");
  ok("every question is asked through the shared question card", /<QuestionGate/.test(screen) && !/QuestionPanel/.test(screen));
  const lines = screen.split("\n").filter((l) => /Teacher:/.test(l));
  const loose = lines.filter((l) => !/keys\(|solo \?|!solo &&/.test(l));
  ok("alone at home no line speaks to a teacher: every teacher's hint is taken away when plan.solo", lines.length > 5 && loose.length === 0, loose.map((l) => l.trim().slice(0, 80)).join(" | "));
  ok("and the hints are dropped for a child alone in one place", /const keys = \(node: ReactNode\) => \(solo \? null :/.test(screen));
  ok("the murder cover is asked for only through The Midnight Guest's rule", /storyFor\(/.test(screen) && /from "@\/lib\/arcade\/mystery\/case"/.test(screen));
  ok("the screen invents nothing: no model and no network call for a case", !/functions\.invoke|fetch\(/.test(screen));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
