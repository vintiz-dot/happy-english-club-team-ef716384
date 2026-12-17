// How hard a review quiz is (owner, 10 Dec 2026: Venus's paper quiz was "TOOOO EASY"; owner chose the full fix).
//   - supabase/functions/_lib/quiz-level.ts: the class's base level from its book and ages, the step from its last
//     quizzes (the teacher's word, else the children's online scores), the plan for the level;
//   - supabase/functions/_lib/lesson-report-draft.ts cleanQuiz: the checks that drop a question that gives its answer
//     away or does not fit the level, the ladder order, and what was left out for the teacher;
//   - the real Venus quiz of 7 Dec (the one the owner printed) falls apart under the checks; quizzes written to the
//     new instructions from three real lessons (fixtures/quiz-level-samples.json) pass whole, in ladder order.
// Made-up ids; the lesson words are the classes' own, with no child's name.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => { const a = JSON.stringify(g), b = JSON.stringify(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "quiz-level-"));
async function load(rel, name) {
  const src = readFileSync(resolve(repo, rel), "utf8");
  ok(`${rel} imports nothing`, !/^\s*import\s/m.test(src));
  const out = join(dir, name);
  writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
  return import(pathToFileURL(out).href);
}
const L = await load("supabase/functions/_lib/quiz-level.ts", "level.mjs");
const D = await load("supabase/functions/_lib/lesson-report-draft.ts", "draft.mjs");
const SAMPLES = JSON.parse(readFileSync(resolve(repo, "scripts/pgtest/fixtures/quiz-level-samples.json"), "utf8"));

// ---------------------------------------------------------------- the base level: book and ages
console.log("=== the base level from the class's book and ages ===");
const CLASSES = [
  ["Mars", "Look 1", "5 - 6", 1], ["Venus", "Oxford Discover 2nd edition, Level 1", null, 2],
  ["Sanrio Grade 6", "Oxford Discover 2nd edition, Level 2", "11-14", 3], ["SKY 1", "Oxford Discover 2nd edition, Level 3", "9-12", 4],
  ["Jupiter", "Reach Higher, Level 3", null, 4], ["Sun Class", "HEC IELTS Speaking & Listening, Year 1", null, 6],
  ["Stars", "Oxford phonics", "4-6", 0], ["Stars 2", "Oxford Phonics", "5-7", 0],
];
eq("the school's eight classes (10 Dec 2026) get their levels", CLASSES.map(([, b, a]) => L.baseLevel(b, a).level), CLASSES.map((c) => c[3]));
eq("a 5-6 year-old class stays at 1 or below whatever the book says", L.baseLevel("Oxford Discover 2nd edition, Level 4", "5 - 6").level, 1);
eq("older children at a low book write more (11-14 at Oxford Discover 1)", L.baseLevel("Oxford Discover 2nd edition, Level 1", "11-14").level, 3);
eq("no book: the ages decide", [L.baseLevel("", "6-7").level, L.baseLevel(null, "9-12").level, L.baseLevel("", "12-15").level], [0, 3, 4]);
eq("nothing known: the middle level", L.baseLevel("", null), { level: 3, why: "the class has no book or ages in the app" });
eq("the lesson plan's book line when the class has none", L.baseLevel("", null, "Oxford Discover (2nd edition) Level 3").level, 4);
eq("ages are read however they were typed", [L.ageRange("5 - 6"), L.ageRange("9-12"), L.ageRange("11–14 years"), L.ageRange("8"), L.ageRange("")], [[5, 6], [9, 12], [11, 14], [8, 8], null]);
ok("from level 2 every level's questions = warm up + think + stretch + 1 paragraph, within the database's 1-15",
  L.LEVELS.slice(2).every((p) => !p.floor && p.questions === p.warm + p.fix + p.stretch + 1 && p.questions <= 15 && p.choice_max <= p.warm));
ok("levels 0 and 1 are the floor: only listen, match, trace, copy and say, and nothing written from memory",
  L.LEVELS.slice(0, 2).every((p) => p.floor && p.questions === p.floor.listen + p.floor.match + p.floor.trace + p.floor.copy + p.floor.say
    && p.warm + p.fix + p.stretch + p.choice_max + p.write_words + p.write_sentences === 0 && p.floor.listen_words <= p.floor.listen));
eq("level 0 has 6 questions and no written word to circle or copy; level 1 has 8 with 2 words to circle and 1 to copy",
  [L.LEVELS[0].questions, L.LEVELS[0].floor, L.LEVELS[1].questions, L.LEVELS[1].floor],
  [6, { listen: 3, listen_words: 0, match: 1, trace: 1, copy: 0, say: 1 }, 8, { listen: 4, listen_words: 2, match: 1, trace: 1, copy: 1, say: 1 }]);
ok("each level asks at least as much as the one below it", L.LEVELS.every((p, i) => i === 0 || (p.write_words >= L.LEVELS[i - 1].write_words && p.order_min_words >= L.LEVELS[i - 1].order_min_words && p.questions >= L.LEVELS[i - 1].questions)));
eq("the draft's fallback plan is level 3 exactly", Object.fromEntries(Object.keys(L.LEVELS[3]).map((k) => [k, D.FALLBACK_PLAN[k]])), L.LEVELS[3]);
eq("the draft's ladder matches the paper's", D.QUIZ_TIER, { choice: 0, gap: 0, fix: 1, transform: 2, combine: 2, order: 2, write: 3, listen: 0, match: 0, trace: 0, copy: 0, say: 0 });
ok("paper.ts uses the same ladder", readFileSync(resolve(repo, "src/lib/lessonPack/paper.ts"), "utf8").includes("const TIER: Record<string, number> = { choice: 0, gap: 0, fix: 1, transform: 2, combine: 2, order: 2, write: 3, listen: 0, match: 0, trace: 0, copy: 0, say: 0 };"));

// ---------------------------------------------------------------- the step: how the last quizzes went
console.log("=== the step from the last three quizzes ===");
const T = (date, teacher) => ({ date, teacher, online: null });
const O = (date, n, pct) => ({ date, teacher: null, online: { n, pct } });
eq("no quizzes yet: no step", L.quizStep([]).step, 0);
eq("the teacher said too easy once: one step harder", L.quizStep([T("2026-12-07", 1)]), { step: 1, why: ["the teacher said the quiz from 2026-12-07 was too easy"] });
eq("too easy twice: two steps; three times: still two (the most)", [L.quizStep([T("a", 1), T("b", 1)]).step, L.quizStep([T("a", 1), T("b", 1), T("c", 1)]).step], [2, 2]);
eq("too hard then too easy cancel out", L.quizStep([T("a", -1), T("b", 1)]).step, 0);
eq("only the newest three count", L.quizStep([T("a", 0), T("b", 0), T("c", 0), T("d", 1)]).step, 0);
eq("the teacher's word wins over the children's scores", L.quizStep([{ date: "a", teacher: -1, online: { n: 8, pct: 0.95 } }]).step, -1);
eq("children's scores: 85% or more harder, under 70% easier, 70-85% kept", [L.quizStep([O("a", 6, 0.9)]).step, L.quizStep([O("a", 6, 0.65)]).step, L.quizStep([O("a", 6, 0.7)]).step, L.quizStep([O("a", 6, 0.84)]).step], [1, -1, 0, 0]);
eq("fewer than 3 children online say nothing", L.quizStep([O("a", 2, 1)]), { step: 0, why: [] });
eq("the scores are said in plain words", L.quizStep([O("2026-12-03", 6, 0.92)]).why, ["6 children scored 92% on average on the quiz from 2026-12-03"]);
eq("a grade of 7/10 is 0.7; anything else is not a score", [L.gradeFraction("7/10"), L.gradeFraction(" 10 / 10 "), L.gradeFraction("A"), L.gradeFraction("3/0"), L.gradeFraction(null)], [0.7, 1, null, null, null]);

const venus = L.quizPlan(SAMPLES.venus.class, null, []);
eq("Venus's plan: level 2, 10 questions (3 from memory, at most 1 choice, 3 find the mistake, 3 stretch), order 6+ words, 3 sentences",
  [venus.level, venus.questions, venus.warm, venus.choice_max, venus.fix, venus.stretch, venus.order_min_words, venus.write_sentences], [2, 10, 3, 1, 3, 3, 6, 3]);
const venusUp = L.quizPlan(SAMPLES.venus.class, null, [T("2026-12-07", 1)]);
eq("Venus after 'too easy': level 3, and the teacher sees why", [venusUp.level, venusUp.why], [3, ["level 2 of 8 from Oxford Discover 2nd edition, Level 1", "harder by 1: the teacher said the quiz from 2026-12-07 was too easy"]]);
eq("Mars after 'too hard' twice stays on first sentences (Look 1 never drops back to tracing/copying)",
  [L.quizPlan(SAMPLES.mars.class, null, [T("a", -1), T("b", -1)]).level, L.quizPlan(SAMPLES.mars.class, null, [T("a", -1), T("b", -1)]).base,
    !!L.quizPlan(SAMPLES.mars.class, null, [T("a", -1), T("b", -1)]).bridge], [1, 1, true]);
eq("Sun Class after 'too easy' twice: level 8 (the top)", L.quizPlan({ curriculum: "HEC IELTS Speaking & Listening, Year 1" }, null, [T("a", 1), T("b", 1)]).level, 8);
{
  // Look 1 (Mars) writes its first sentences (BRIDGE) and steps up to Oxford Discover 1 (level 2) slowly after two "too easy" votes;
  // Oxford Phonics (Stars) stays on the floor.
  const marsOnce = L.quizPlan(SAMPLES.mars.class, null, [T("a", 1)]);
  eq("Mars after 'too easy' once stays on first sentences (needs two before moving to Oxford Discover 1)",
    [marsOnce.level, marsOnce.step, !!marsOnce.bridge, !!marsOnce.floor, marsOnce.why.at(-1)],
    [1, 0, true, false, "kept on first sentences: two quizzes must be too easy before the class moves up to Oxford Discover 1's quiz"]);
  const marsUp = L.quizPlan(SAMPLES.mars.class, null, [T("a", 1), T("b", 1)]);
  eq("Mars after 'too easy' twice moves up to level 2 (Oxford Discover 1's quiz)",
    [marsUp.level, marsUp.step, !!marsUp.bridge, !!marsUp.floor, marsUp.questions, marsUp.write_words],
    [2, 1, false, false, 10, 18]);
  const stars = L.quizPlan({ curriculum: "Oxford phonics", age_range: "4-6" }, null, [T("a", 1)]);
  eq("Stars after 'too easy' goes from level 0 to level 1, still with nothing written from memory", [stars.level, stars.step, stars.floor.copy, stars.write_words], [1, 1, 1, 0]);
  const venusDown = L.quizPlan(SAMPLES.venus.class, null, [T("a", -1), T("b", -1)]);
  eq("Venus after 'too hard' twice stays at level 2: a class that reads never steps down into pictures and tracing",
    [venusDown.level, venusDown.step, !!venusDown.floor, venusDown.why.at(-1)], [2, 0, false, "not made easier than level 2: lower levels are for children who cannot read yet"]);
  eq("the band distinguishes Mars (first sentences) from Stars (pre-reader floor)",
    [L.quizPlan(SAMPLES.mars.class, null, []).band.startsWith("first sentences (Look 1"), stars.band !== L.quizPlan(SAMPLES.mars.class, null, []).band],
    [true, true]);
}

// ---------------------------------------------------------------- the real quiz the owner printed
console.log("=== the Venus quiz of 7 Dec (made with the old instructions) under the new checks ===");
const OLD_VENUS = [
  { kind: "choice", prompt: "A ___ works on a farm.", options: ["farmer", "market", "milk"], answer: "farmer" },
  { kind: "choice", prompt: "A white shirt with no pictures is ___.", options: ["plain", "fancy", "hot"], answer: "plain" },
  { kind: "gap", prompt: "A market is where we buy and ___.", options: [], answer: "sell", accept: ["Sell"] },
  { kind: "choice", prompt: "I ___ a fancy pen.", options: ["have", "has", "having"], answer: "have" },
  { kind: "choice", prompt: "Which one do you NEED for school?", options: ["a pencil", "an iPhone", "a squishy"], answer: "a pencil" },
  { kind: "gap", prompt: "What do you need when it's raining? I need an ___.", options: [], answer: "umbrella", accept: ["Umbrella"] },
  { kind: "order", prompt: "Put the words in order.", options: ["market.", "This is", "a food"], answer: "This is a food market." },
  { kind: "order", prompt: "Put the words in order.", options: ["and candy.", "I sell", "apples, milk"], answer: "I sell apples, milk and candy." },
].map((q) => ({ prompt_vi: "", accept: [], explain: "", explain_vi: "", objective: 0, ...q }));
const old = D.cleanQuiz(OLD_VENUS, 3, venus);
eq("of its 8 questions only 3 would pass, all warm up: no find the mistake, no stretch, no paragraph",
  [old.questions.map((q) => q.answer), old.level.made], [["farmer", "sell", "umbrella"], { questions: 3, warm: 3, fix: 0, stretch: 0, write: 0 }]);
eq("and the teacher is told why each one went",
  old.level.left_out.map((x) => [x.prompt.slice(0, 28), x.why]),
  [["Put the words in order.", "put-in-order pieces must be single words, not chunks"],
    ["Put the words in order.", "put-in-order pieces must be single words, not chunks"],
    ["A white shirt with no pictur", "more of this kind than the level asks for"],
    ["I ___ a fancy pen.", "more of this kind than the level asks for"],
    ["Which one do you NEED for sc", "more of this kind than the level asks for"]]);

// ---------------------------------------------------------------- the checks one by one
console.log("=== what makes a question too easy to keep ===");
const base = { prompt_vi: "", accept: [], explain: "", explain_vi: "", objective: 0 };
const why = (q, plan = venus, others = []) => {
  const r = D.cleanQuiz([{ ...base, ...q }, ...others.map((o) => ({ ...base, ...o }))], 1, plan);
  return r.questions.some((x) => x.prompt === q.prompt) ? null : r.level.left_out.find((x) => x.prompt === q.prompt.slice(0, 120))?.why;
};
eq("a choice with 2 options, or 3 where two are the same word", [why({ kind: "choice", prompt: "A?", options: ["x", "y"], answer: "x" }),
  why({ kind: "choice", prompt: "B?", options: ["Have", "have", "has"], answer: "Have" })],
  ["a choice needs 3 or more different options", "a choice needs 3 or more different options"]);
eq("an order of chunks, or too few words for the level; enough single words pass",
  [why({ kind: "order", prompt: "O1", options: ["This is", "a food", "market."], answer: "This is a food market." }),
    why({ kind: "order", prompt: "O2", options: ["a", "food", "market.", "This", "is"], answer: "This is a food market." }),
    why({ kind: "order", prompt: "O3", options: ["a", "food", "market.", "This", "is", "big"], answer: "This is a big food market." })],
  ["put-in-order pieces must be single words, not chunks", "put-in-order needs 6 words or more at this level", null]);
eq("a gap with no blank, or with its answer in its own sentence",
  [why({ kind: "gap", prompt: "Spell market.", answer: "market" }), why({ kind: "gap", prompt: "At the market we buy food. The ___.", answer: "market" })],
  ["a gap needs a blank (___) in the sentence", "the answer is already in the question"]);
eq("a warm-up answer printed in another question goes; a short or common one does not count",
  [why({ kind: "gap", prompt: "We buy food at the ___.", answer: "market" }, venus, [{ kind: "transform", prompt: "Make it a question: This is a food market.", start: "Is", answer: "Is this a food market?" }]),
    why({ kind: "gap", prompt: "I have lunch ___ school.", answer: "at" }, venus, [{ kind: "fix", prompt: "I eat at to school.", answer: "I eat at school." }]),
    why({ kind: "gap", prompt: "He ___ a dog.", answer: "has" }, venus, [{ kind: "fix", prompt: "She have a cat.", answer: "She has a cat." }])],
  ["its answer is printed in another question", null, null]);
eq("a find-the-mistake showing the word misspelled is not a leak (its corrected answer is never shown)",
  why({ kind: "gap", prompt: "We buy food at the ___.", answer: "market" }, venus, [{ kind: "fix", prompt: "This is a food maket.", answer: "This is a food market." }]), null);
ok("the sentence starters count as printed", why({ kind: "gap", prompt: "We ___ apples.", answer: "sell" }, venus,
  [{ kind: "write", prompt: "Write.", answer: "I sell apples. I sell milk. I sell eggs.", frames: ["I sell ..."], min_words: 18, min_sentences: 3, checks: [{ label: "Use and", any: ["and"] }] }]) === "its answer is printed in another question");
eq("a find-the-mistake must be one small change; 'Fix the sentence:' in front is fine",
  [why({ kind: "fix", prompt: "I eat water at school.", answer: "I drink water at school." }),
    why({ kind: "fix", prompt: "Fix the sentence: I can see a rice.", answer: "I can see some rice." }),
    why({ kind: "fix", prompt: "When them grow up, them can very rich.", answer: "When they grow up, they can be very rich and happy." })],
  [null, null, "a find-the-mistake sentence must have one small mistake, not a different sentence"]);
{
  const r = D.cleanQuiz([{ ...base, kind: "write", prompt: "Write about your market.", answer: "This is a toy market.", frames: [], min_words: 8, min_sentences: 1, checks: [{ label: "Use and", any: ["and"] }] }], 1, venus);
  eq("a paragraph is never shorter than the level asks (1 sentence, 8 words raised to 3 and 18 for Venus)", [r.questions[0].min_sentences, r.questions[0].min_words], [3, 18]);
}
{
  const many = Array.from({ length: 6 }, (_, k) => ({ ...base, kind: "gap", prompt: `Word ${k} is ___.`, answer: `word${k}` }));
  const r = D.cleanQuiz([...many, { ...base, kind: "fix", prompt: "He go home.", answer: "He goes home." }], 1, venus);
  eq("more warm-up items than the level asks are cut, and the ladder put in order", [r.questions.map((q) => q.kind), r.level.left_out.length], [["gap", "gap", "gap", "fix"], 3]);
}

// ---------------------------------------------------------------- first sentences (Mars / Look 1 bridge)
console.log("=== first sentences (Look 1 -> Oxford Discover 1 bridge) ===");
{
  const mars = L.quizPlan(SAMPLES.mars.class, null, []);
  const W = await load("supabase/functions/_lib/picture-words.ts", "pwords.mjs");
  const cleanB = (qs) => D.cleanQuiz(qs.map((q) => ({ ...base, ...q })), 4, mars, W.PICTURE_WORDS);
  const whyB = (q) => { const r = cleanB([q]); return r.questions.length ? null : r.level.left_out[0]?.why; };

  eq("bridge listen refuses single words, riddles that name the answer, missing photos, and single-word written options",
    [whyB({ kind: "listen", prompt: "Listen.", heard: "milk", show: "picture", options: ["milk", "bread", "candy"], answer: "milk" }),
      whyB({ kind: "listen", prompt: "Listen.", heard: "It is white milk from a cow.", show: "picture", options: ["milk", "bread", "candy"], answer: "milk" }),
      whyB({ kind: "listen", prompt: "Listen.", heard: "It is cold and sweet in summer.", show: "picture", options: ["milk", "happiness", "candy"], answer: "milk" }),
      whyB({ kind: "listen", prompt: "Listen.", heard: "May I have a bowl of rice?", show: "word", options: ["rice", "soup", "bread"], answer: "rice" })],
    ["too easy: at this level the child hears a whole sentence, not one word",
      "too easy: the sentence says the answer; give clues instead",
      'there is no real photo for "happiness"',
      "at this level the child chooses between whole sentences, not single words"]);

  eq("bridge refuses pre-reader match/trace/copy",
    ["match", "trace", "copy"].map((kind) => whyB({ kind, prompt: "Do it.", options: ["milk", "bread", "candy"], answer: "milk" })),
    Array(3).fill("children at this level write sentences: no matching, tracing or copying single words"));

  const mixed = cleanB([{ kind: "listen", prompt: "Scene. Listen.", heard: "It is white and cold from a farm.", show: "picture", options: ["milk", "bread", "candy"], answer: "milk" }]);
  ok("mixOptions moves the right answer off index 0 when the model puts it first",
    mixed.questions[0].options.length === 3 && mixed.questions[0].options[0] !== "milk" && mixed.questions[0].options.includes("milk"));
}

// ---------------------------------------------------------------- quizzes written to the new instructions
console.log("=== quizzes written to the new instructions from real lessons ===");
for (const [key, s] of Object.entries(SAMPLES).filter(([k]) => !k.startsWith("$"))) {
  const plan = L.quizPlan(s.class, null, s.signals ?? []);
  const shuffled = [...s.questions].reverse();
  const r = D.cleanQuiz(shuffled, 4, plan);
  eq(`${key}: every question kept (level ${plan.level}, ${plan.questions} asked)`, [r.questions.length, r.level.left_out], [plan.questions, []]);
  const rank = (k) => (plan.bridge ? (k === "listen" ? -0.2 : k === "say" ? -0.1 : D.QUIZ_TIER[k]) : D.QUIZ_TIER[k]);
  eq(`${key}: in ladder order whatever order they came in`, r.questions.map((q) => rank(q.kind)), [...r.questions.map((q) => rank(q.kind))].sort((a, b) => a - b));
  if (plan.floor) {
    const { listen_words: _w, ...kinds } = plan.floor;
    eq(`${key}: on the floor, the kinds as the level asks and nothing written from memory`, r.level.made, { questions: plan.questions, warm: 0, fix: 0, stretch: 0, write: 0, floor: kinds });
    eq(`${key}: in the floor's order (photos to choose, words to circle, match, trace, copy, say)`, r.questions.map((q) => q.kind + (q.show === "word" ? ":word" : "")),
      ["listen", "listen", "listen:word", "listen:word", "match", "trace", "copy", "say"]);
    continue;
  }
  if (plan.bridge) {
    eq(`${key}: bridge counts match (3 listen, 1 say, 2 warm, 1 fix, 2 stretch, 1 creative write)`, r.level.made,
      { questions: plan.questions, warm: plan.warm, fix: plan.fix, stretch: plan.stretch, write: 1, bridge: plan.bridge });
    eq(`${key}: in bridge order (listen, say, warm, fix, stretch, write)`, D.cleanQuiz(s.questions, 4, plan).questions.map((q) => q.kind),
      ["listen", "listen", "listen", "say", "choice", "gap", "fix", "order", "transform", "write"]);
    continue;
  }
  eq(`${key}: the rungs as the level asks`, r.level.made, { questions: plan.questions, warm: plan.warm, fix: plan.fix, stretch: plan.stretch, write: 1 });
  ok(`${key}: at least half of the questions are the class's own mistakes or brought back from earlier lessons`,
    s.questions.filter((q) => q.kind === "fix" || q.recycled_from).length + 2 >= Math.ceil(s.questions.length / 2));
}

// ---------------------------------------------------------------- the draft carries the level to the teacher
console.log("=== the draft and the instructions ===");
{
  const ctx = { enrolled: new Set(), workOwner: new Map(), photos: new Map(), attendance: new Map(), points: new Map(), homework: [],
    transcript: null, transcriptNote: "none", workCount: 0, quizPlan: venusUp };
  const body = D.cleanDraft({ objectives: [{ text: "a", met: "yes" }, { text: "b", met: "yes" }], quiz: { title: "Review", questions: SAMPLES.venus.questions } }, ctx, new Map());
  eq("the saved draft says the level, the step and why", [body.quiz.level.level, body.quiz.level.step, body.quiz.level.why.length], [3, 1, 2]);
  ok("the instructions take the level from evidence.quiz_level and describe the ladder",
    ["evidence.quiz_level", "WARM UP", "THINK", "STRETCH", "FROM MEMORY", "NEVER give an answer away", "quiz_level.order_min_words", "quiz_level.write_words", "REAL mistakes"]
      .every((w) => D.DRAFT_SYSTEM.includes(w)));
  ok("the instructions no longer ask for 8 to 10 questions with 'at most 2 choice'", !D.DRAFT_SYSTEM.includes("8 to 10 questions") && !D.DRAFT_SYSTEM.includes("at most 2 kind \"choice\""));
  eq("a quiz may have up to 12 questions (the database allows 15)", D.QUIZ_MAX, 12);
}
{
  const fn = readFileSync(resolve(repo, "supabase/functions/lesson-report-draft/index.ts"), "utf8");
  ok("the edge function reads the class's book and ages", /classes\(name, curriculum, age_range\)/.test(fn));
  ok("it reads the last three quizzes' online grades and the teacher's word, and hands the plan to the model and the checks",
    /withQuiz = earlierRows\.filter\(\(r\) => r\.hw\)\.slice\(0, 3\)/.test(fn) && /from\("lesson_quiz_feels"\)/.test(fn)
      && /quiz_level: \{/.test(fn) && /quizPlan: qPlan/.test(fn));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
