// Home Missions: the rules for one child playing an arcade game alone at home (owner, 11 Dec 2026), with the real
// files: src/lib/arcade/ask.ts (soloWay, soloQuestions, openAsk, afterMiss), levels.ts (soloPlan), mission.ts.
//
// Holds:
//   - with nobody to judge, a question is asked only in a way the game itself can check: nothing acted out, no
//     read-aloud or talk without a microphone, never a "the teacher decides" way;
//   - the microphone never marks a child wrong: a spoken answer it did not catch brings the same question back to
//     tap, build or type, with the hint, and says so;
//   - no microphone (none on the device, the teacher chose quiet, the day's listening used up, or the youngest
//     classes) means every answer is by hand;
//   - the class screen's rules are untouched: a plan without `solo` opens questions exactly as before;
//   - a mission is short, is not offered when too few questions fit, and the teacher is told how many fit;
//   - only the modes that ask every question through the shared card are offered for home; the page takes the
//     teacher's keys away at home; a child's page lists only what the teacher set.
import { readFileSync } from "node:fs";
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
const A = await bundle("src/lib/arcade/ask.ts", "arcade-missions-ask");
const L = await bundle("src/lib/arcade/levels.ts", "arcade-missions-levels");
const M = await bundle("src/lib/arcade/mission.ts", "arcade-missions-mission");
const J = await bundle("src/lib/arcade/judge.ts", "arcade-missions-judge");
const X = await bundle("src/lib/arcade/sample.ts", "arcade-missions-sample");
const D = await bundle("src/lib/arcade/laneDash.ts", "arcade-missions-dash");
const B = await bundle("src/lib/arcade/boomShot.ts", "arcade-missions-boom");
const src = (rel) => readFileSync(resolve(repo, rel), "utf8");

const Q = (o) => ({ id: "q1", q: "What is it?", type: "say", answer: "", accept: [], options: [], explain: "", picture: "", level: 1, seconds: null, keywords: [], by: null, ...o });
const SET = [
  Q({ id: "q1", q: "What is it?", answer: "A cat.", accept: ["cat"] }),
  Q({ id: "q2", q: "What is it?", answer: "A dog." }),
  Q({ id: "q3", q: "What is it?", answer: "A bird." }),
  Q({ id: "q4", q: "She ___ to school.", type: "choose", answer: "goes", options: ["go", "goes", "going"] }),
  Q({ id: "q5", q: "He go to school yesterday.", type: "fix", answer: "He went to school yesterday." }),
  Q({ id: "q6", q: "Put in order", type: "order", answer: "I like green apples." }),
  Q({ id: "q7", q: "The cat sat on the mat.", type: "read", answer: "The cat sat on the mat." }),
  Q({ id: "q8", q: "Tell me about your weekend.", type: "talk", keywords: ["weekend", "went"] }),
  Q({ id: "q9", q: "Act like a tiger.", type: "act" }),
];
const byId = (id) => SET.find((q) => q.id === id);
const rand = () => J.rng(5);
const way = (id, answers, mic) => A.soloWay(byId(id), answers, SET, rand(), mic);

console.log("a miss never takes the right answer off the screen");
{
  const plan = L.planFor(8);
  let took = 0, struck = 0, few = 0;
  for (let n = 1; n <= 400; n++) {
    const r = J.rng(n);
    // the answer is written on the sheet as the option, or as the whole sentence with the gap filled
    const q = Q({ id: "c", type: "choose", q: "She ___ to school.", answer: n % 2 ? "goes" : "She goes to school.", options: ["go", "goes", "going", "gone"] });
    // nothing tapped (the time ran out), a wrong tap, and the right words marked as a miss by the teacher
    for (const a of [{ ok: false }, { ok: false, picked: "go" }, { ok: false, picked: "Goes" }]) {
      const ask = { q, way: { by: "tap", options: q.options.slice() }, tryNo: 1, struck: [], together: false, frame: null };
      A.afterMiss(ask, { ...plan, tries: 3 }, a, r);
      A.afterMiss(ask, { ...plan, tries: 3 }, a, r);
      if (ask.struck.some((o) => o.toLowerCase() === "goes")) took++;
      struck += ask.struck.length;
      if (q.options.length - ask.struck.length < 2) few++;
      if (a.picked === "go" && !ask.struck.includes("go")) few++;
    }
  }
  eq("in 1,200 questions the right answer always stayed, two options always stayed, and one wrong option went each time", [took, few, struck], [0, 0, 2400]);
}

console.log("what can be asked with nobody to judge");
{
  eq("something acted out is never asked at home", [way("q9", "question", true), way("q9", "question", false), way("q9", "quiet", false)], [null, null, null]);
  eq("reading aloud and a talk need a microphone", [way("q7", "question", false), way("q8", "question", false), way("q7", "quiet", true), way("q8", "quiet", true)], [null, null, null, null]);
  eq("with one they are spoken and the game judges them", [way("q7", "question", true)?.by, way("q8", "question", true)?.by, way("q7", "question", true)?.teacherOnly, way("q8", "say", true)?.teacherOnly], ["say", "say", undefined, undefined]);
  let bad = "";
  for (const answers of ["question", "say", "quiet"]) for (const mic of [true, false]) for (const q of SET) {
    const w = A.soloWay(q, answers, SET, rand(), mic);
    if (!w) continue;
    if (w.teacherOnly) bad = `${q.id} ${answers} mic ${mic}: left to a teacher`;
    if (w.by === "say" && (!mic || answers === "quiet")) bad = `${q.id} ${answers} mic ${mic}: spoken with nothing to hear it`;
    if (w.by === "tap" && !(w.options?.length >= 2)) bad = `${q.id}: nothing to tap`;
    if (w.by === "build" && !(w.tiles?.length >= 3)) bad = `${q.id}: nothing to build`;
  }
  ok("no way ever needs a teacher, and nothing is spoken where nothing can hear it", !bad, bad);
  eq("no microphone: a short answer is tapped, a choice is tapped, a sentence is built", [way("q1", "question", false)?.by, way("q4", "question", false)?.by, way("q5", "question", false)?.by, way("q6", "question", false)?.by], ["tap", "tap", "build", "build"]);
  eq("the wrong options to tap are other answers of the same set, the right one among them", [way("q1", "quiet", false).options.includes("A cat."), way("q1", "quiet", false).options.length >= 3], [true, true]);
  eq("with a microphone a say-it question is spoken", way("q1", "question", true)?.by, "say");
  eq("the teacher's own way for a question holds at home too", A.soloWay({ ...byId("q1"), by: "type" }, "question", SET, rand(), true)?.by, "type");
  eq("the questions a child can be asked: all but the acted one with a microphone; six without", [A.soloQuestions(SET, "question", true).map((q) => q.id), A.soloQuestions(SET, "question", false).map((q) => q.id), A.soloQuestions(SET, "quiet", true).map((q) => q.id)],
    [["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"], ["q1", "q2", "q3", "q4", "q5", "q6"], ["q1", "q2", "q3", "q4", "q5", "q6"]]);
  eq("the order of the set is kept, and asking twice gives the same list", A.soloQuestions(SET, "question", false), A.soloQuestions(SET, "question", false));
  const lonely = [Q({ id: "a", answer: "cat" })];
  eq("a one-word answer with nothing to tap against is typed", A.soloWay(lonely[0], "quiet", lonely, rand(), false)?.by, "type");
}

console.log("the plan for a child alone");
{
  const base = L.planFor(4), solo = L.soloPlan(base, true);
  eq("the class's plan with nobody to judge: the game is the judge, crates only give, and nothing else changes", [solo.solo, solo.mic, solo.gentle, solo.seconds, solo.think, solo.tries, solo.band], [true, true, true, base.seconds, base.think, base.tries, base.band]);
  eq("the class's own plan is not touched", [base.solo, L.planFor(0).solo, L.planOfBand(2).solo], [undefined, undefined, undefined]);
  eq("think time stays at home, and the youngest still have no countdown", [L.soloPlan(L.planFor(0), false).think, L.soloPlan(L.planFor(0), false).seconds, L.soloPlan(L.planFor(2), false).seconds], [3, null, null]);
}

console.log("a question, alone");
{
  const older = L.soloPlan(L.planFor(4), true), young = L.soloPlan(L.planFor(2), true), quiet = L.soloPlan(L.planFor(4), false);
  const a = A.openAsk(byId("q1"), older, "question", SET, rand(), true);
  eq("spoken first, with a way by hand kept ready", [a.way.by, a.way.teacherOnly, a.fallback?.by, a.tryNo, a.together], ["say", undefined, "tap", 1, false]);
  const unheard = { ok: false, by: "say", unheard: true };
  eq("the microphone did not catch it: the same question again, to tap, with the hint, and the screen says so", [A.afterMiss(a, older, unheard, rand()), a.tryNo, a.way.by, a.way.options?.includes("A cat."), a.frame, a.note, a.fallback],
    [true, 2, "tap", true, J.frameOf("A cat."), "We could not hear it. Try it this way!", undefined]);
  eq("a second miss ends the question for the older classes: the answer and its explanation follow", [A.afterMiss(a, older, { ok: false, picked: "A dog." }, rand()), a.note], [false, undefined]);
  const b = A.openAsk(byId("q1"), young, "question", SET, rand(), true);
  A.afterMiss(b, young, unheard, rand());
  eq("for the younger classes a second miss becomes 'say it aloud' with the answer on screen, never a dead end", [A.afterMiss(b, young, { ok: false, picked: "A dog." }, rand()), b.together, A.afterMiss(b, young, { ok: false }, rand())], [true, true, false]);
  const c = A.openAsk(byId("q1"), older, "question", SET, rand(), true);
  A.afterMiss(c, older, { ok: false }, rand());
  eq("'I don't know' is an honest miss: the same road, with plainer words", [c.way.by, c.note], ["tap", "Not yet. Try it this way!"]);
  const t = A.openAsk(byId("q8"), older, "question", SET, rand(), true);
  eq("a talk has no way by hand: a second go by voice, then it ends", [t.fallback, A.afterMiss(t, older, unheard, rand()), t.way.by, A.afterMiss(t, older, unheard, rand())], [undefined, true, "say", false]);
  const h = A.openAsk(byId("q5"), quiet, "quiet", SET, rand(), false);
  eq("with no microphone the question opens by hand and stays by hand", [h.way.by, h.fallback, A.afterMiss(h, quiet, { ok: false }, rand()), h.way.by, h.note], ["build", undefined, true, "build", undefined]);
  const stray = A.openAsk(byId("q9"), quiet, "quiet", [byId("q9"), Q({ id: "z", answer: "Roar like a tiger." })], rand(), false);
  eq("a question that should have been left out is still never left to a teacher who is not there", [stray.together, stray.way.teacherOnly, A.afterMiss(stray, quiet, { ok: false }, rand())], [true, undefined, false]);
  // the class screen is as it was
  const cls = L.planFor(4);
  const k = A.openAsk(byId("q1"), cls, "question", SET, rand(), false);
  eq("on the class screen nothing changed: no microphone still means the child says it and the teacher confirms", [k.way.by, k.way.teacherOnly, k.fallback, A.afterMiss(k, cls, { ok: false, teacher: true }, rand()), k.way.by, k.note], ["say", true, undefined, true, "say", undefined]);
}

console.log("a mission");
{
  const c = (o = {}) => ({ shift: 0, answers: "question", clock: "auto", ...o });
  eq("a microphone is asked for where the class's plan uses one", [M.missionWantsMic(4, c(), 900), M.missionWantsMic(2, c(), 1)], [true, true]);
  eq("never when the teacher chose quiet, and never when the day's listening is used up", [M.missionWantsMic(4, c({ answers: "quiet" }), 900), M.missionWantsMic(4, c(), 0), M.missionWantsMic(4, c({ answers: "say" }), 0)], [false, false, false]);
  // the last one was `true` until the audit of 12 Dec 2026: "Harder" moves the questions, the children are still 4 to 6
  eq("the youngest classes play by hand unless the teacher chose 'everything aloud', on Harder too", [M.missionWantsMic(0, c(), 900), M.missionWantsMic(0, c({ answers: "say" }), 900), M.missionWantsMic(0, c({ shift: 1 }), 900)], [false, true, false]);
  const withMic = M.missionSetup(4, c(), SET, true), without = M.missionSetup(4, c(), SET, false);
  eq("with a microphone: eight questions, the teacher's choice of answers", [withMic.questions.length, withMic.answers, withMic.plan.solo, withMic.plan.mic, withMic.playable, withMic.gates], [8, "question", true, true, true, 8]);
  eq("without: six, all by hand, even if the teacher chose 'everything aloud'", [without.questions.length, without.answers, without.plan.mic, M.missionSetup(4, c({ answers: "say" }), SET, false).answers, without.gates], [6, "quiet", false, "quiet", 6]);
  eq("a mission is ten questions at most", M.missionSetup(4, c(), X.SAMPLE_SETS.flatMap((s) => s.questions).map((q, i) => ({ ...q, id: `x${i}` })), false).gates, M.MISSION.gates);
  eq("too few questions that fit: not offered", [M.missionSetup(4, c(), [byId("q7"), byId("q8"), byId("q9"), byId("q1"), byId("q5")], false).playable, M.missionSetup(4, c(), [byId("q7"), byId("q8"), byId("q9"), byId("q1"), byId("q5")], true).playable], [false, true]);
  eq("the teacher's clock choice holds; the youngest never get one", [M.missionSetup(4, c({ clock: "fast" }), SET, false).plan.seconds, M.missionSetup(4, c({ clock: "off" }), SET, false).plan.seconds, M.missionSetup(0, c({ clock: "fast" }), SET, false).plan.seconds], [12, null, null]);
  eq("easier and harder move the class one band", [M.missionSetup(4, c({ shift: -1 }), SET, false).plan.band, M.missionSetup(4, c({ shift: 1 }), SET, false).plan.band], [1, 3]);
  eq("the teacher is told how many questions fit before setting it", [M.missionFit("question", SET), M.missionFit("quiet", SET)], [{ all: 9, quiet: 6, aloud: 8 }, { all: 9, quiet: 6, aloud: null }]);
  let bad = "";
  for (const s of X.SAMPLE_SETS) for (const level of [0, 2, 4, 6]) for (const mic of [true, false]) {
    const m = M.missionSetup(level, c(), s.questions, mic);
    const r = J.rng(3);
    for (const q of m.questions) { const a = A.openAsk(q, m.plan, m.answers, m.questions, r, mic); if (a.way.teacherOnly || a.together) bad = `${s.id} level ${level} mic ${mic}: ${q.id} needs a teacher`; }
  }
  ok("every question of every sample set that a mission asks opens in a way the game can check", !bad, bad);
}

console.log("whole games, one child");
{
  const right = { ok: true, tryNo: 1, together: false, by: "tap", teacher: false, skipped: false }, miss = { ...right, ok: false, tryNo: 2 };
  let bad = "", games = 0;
  for (const level of [0, 2, 4, 6]) for (let seed = 1; seed <= 6 && !bad; seed++) {
    const m = M.missionSetup(level, { shift: 0, answers: "question", clock: "auto" }, X.SAMPLE_SETS[level === 0 ? 0 : 1].questions, false);
    const cfg = { players: [{ id: "kid", name: "Linh" }], crews: 1, questions: m.questions, plan: m.plan, gates: m.gates, answers: m.answers, seed };
    const rnd = J.rng(seed * 31 + level);
    let s = D.begin(D.start(cfg)), guard = 0;
    while (s.phase !== "podium" && guard++ < 200) {
      if (s.phase === "ask") s = D.answered(s, rnd() < 0.7 ? right : miss);
      else if (s.phase === "dash") { if (s.dash.double) bad = "one child alone was 'last place'"; if (s.dash.rows.some((r) => r.cells.includes("block"))) bad = "a block at home"; s = D.dashed(s, Math.round(s.dash.sparks * rnd())); }
      else s = D.released(s);
    }
    const ds = D.summary(s);
    if (s.phase !== "podium" || ds.crews.length !== 1 || ds.asked < 1 || ds.right > ds.asked) bad = `Lane Dash level ${level} seed ${seed}: ${s.phase} ${JSON.stringify(ds).slice(0, 120)}`;
    if (ds.crews[0].gems > ds.asked * 400) bad = "more gems than the database will keep for that many questions";
    let b = B.begin(B.start(cfg)); guard = 0;
    while (b.phase !== "podium" && guard++ < 300) {
      if (b.phase === "ask") b = B.answered(b, rnd() < 0.7 ? right : miss);
      else if (b.phase === "aim") b = B.landed(b, Math.floor(rnd() * 3));
      else b = B.released(b);
    }
    const bs = B.summary(b);
    if (b.phase !== "podium" || bs.crews.length !== 1 || bs.asked < 1 || bs.right > bs.asked) bad = `Boom Shot level ${level} seed ${seed}: ${b.phase}`;
    if (bs.crews[0].gems > bs.asked * 400) bad = "more gems than the database will keep for that many questions";
    games += 2;
  }
  ok(`${games} whole games with one child and one crew end on the podium, every dash gentle, within what the database keeps`, !bad, bad);
}

console.log("the pages");
{
  const home = ["lane_dash", "boom_shot", "midnight_guest", "case_files"];
  const modes = ["crew_run", "lane_dash", "boom_shot", "keep", "arena", "midnight_guest", "case_files"].map((id) => [id, /places: \[[^\]]*"home"[^\]]*\]/.test(src(`src/components/arcade/modes/${id}.mode.ts`))]);
  eq("for home: Lane Dash, Boom Shot, The Midnight Guest and Case Files, which ask every question through the shared card; the others stay on the class screen", modes.filter(([, h]) => h).map(([id]) => id), home);
  for (const f of ["LaneDash.tsx", "BoomShot.tsx"]) ok(`${f} asks through QuestionGate and has no teacher's key of its own`, /<QuestionGate/.test(src(`src/components/arcade/${f}`)) && !/Teacher:/.test(src(`src/components/arcade/${f}`)));
  const panel = src("src/components/arcade/QuestionPanel.tsx");
  ok("at home the card takes the teacher's keys away before they can judge", /if \(solo\) \{[\s\S]{0,700}?return;\s*\}\s*if \(k === " "\) submit\(\{ ok: true, teacher: true \}\)/.test(panel));
  ok("and shows 'I don't know' in place of Right / Not yet / Skip", /\{solo \? \([\s\S]*?data-solo="dont-know"[\s\S]*?\) : \([\s\S]*?>Right<\/button>/.test(panel));
  ok("the microphone's 'not heard' is reported as unheard, never as a wrong answer by itself", /submit\(\{ ok: false, by: "say", unheard: true \}\)/.test(panel));
  const child = src("src/components/arcade/home/Missions.tsx");
  ok("a child's missions are only assignments for home, for this class, with a question set, in a mode that plays at home", /a\.place === "home" && a\.classId === classId && !!a\.id && !!a\.title && HOME_MODES\.some/.test(child));
  ok("one child, one crew, the mission's own questions and plan", /crews=\{1\}/.test(child) && /questions=\{running\.setup\.questions\}/.test(child) && /plan=\{running\.setup\.plan\}/.test(child));
  ok("a finished game is kept through the database's function, never written directly", /finishMission\(/.test(child) && !/from\("arcade_mission_plays"\)\.(insert|update|upsert|delete)/.test(src("src/lib/arcade/api.ts")));
  const api = src("src/lib/arcade/api.ts");
  ok("the two calls a child's page makes", /\.rpc\("arcade_mission", \{ p_student: studentId, p_assignment: assignmentId \}\)/.test(api) && /\.rpc\("arcade_mission_finish", \{/.test(api));
  const page = src("src/pages/StudentGames.tsx");
  ok("the child's page shows missions from what the teacher set, and the older home games only by their own names", /missionsOf\(set\.data, cls\?\.id\)/.test(page) && /HOME_GAMES\.some\(\(g\) => g\.id === a\.game\)/.test(page));
  const teacher = src("src/components/arcade/teacher/Missions.tsx");
  ok("the teacher's list names who has played in A-Z order, never by score", /sort\(\(a, b\) => a\.localeCompare\(b\)\)/.test(teacher) && !/sort\([^)]*gems/.test(teacher) && !/sort\([^)]*right/.test(teacher));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
