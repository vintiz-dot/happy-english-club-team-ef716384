// The review quiz for children who cannot read or write yet (owner's research review, 11 Dec 2026: "a pre-reader
// floor"; quiz levels 0 and 1 for phonics/pre-readers: listen, point, match and trace, with no written recall), plus
// the first-sentences bridge for Look 1 (Mars, 17 Dec 2026: sentence listening, home activity, grammar & creative write).
//   - supabase/functions/_lib/quiz-level.ts            which classes are on the floor, and how many of each kind
//   - supabase/functions/_lib/lesson-report-draft.ts   the checks on what the model writes (cleanQuiz)
//   - supabase/functions/_lib/picture-words.ts         the words with a real photo, copied for the edge function
//   - src/lib/lessonQuizPictures.ts                    the same list in the app, and the photo for a word
//   - src/lib/lessonQuiz.ts                            the child's player's rules
//   - src/lib/lessonReportApproval.ts                  what the teacher may approve
//   - src/lib/lessonPack/paper.ts                      the paper sheet and the answer key, through the real HEC Docs engine
// The database's marking of these kinds is in lesson-reports.test.mjs, section I. Made-up questions; no child's name.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => { const a = JSON.stringify(g), b = JSON.stringify(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const L = await bundle("supabase/functions/_lib/quiz-level.ts", "qf-level");
const D = await bundle("supabase/functions/_lib/lesson-report-draft.ts", "qf-draft");
const W = await bundle("supabase/functions/_lib/picture-words.ts", "qf-words");
const P = await bundle("src/lib/lessonQuizPictures.ts", "qf-pictures");
const Q = await bundle("src/lib/lessonQuiz.ts", "qf-quiz");
const A = await bundle("src/lib/lessonReportApproval.ts", "qf-approval");
const PAPER = await bundle("src/lib/lessonPack/paper.ts", "qf-paper");

// ---------------------------------------------------------------- the photos
console.log("=== only real photos ===");
eq("the edge function's copy of the words with a photo is up to date (else: node scripts/quiz-picture-words.mjs)", W.PICTURE_WORDS, P.pictureWords());
ok("every word in it has its file in public/deck-photos", W.PICTURE_WORDS.every((w) => existsSync(resolve(repo, "public/deck-photos", P.quizPictureFile(w)))),
  W.PICTURE_WORDS.filter((w) => !existsSync(resolve(repo, "public/deck-photos", P.quizPictureFile(w) ?? "none"))).slice(0, 5).join(", "));
eq("a word is looked up without its article, capitals or full stop", ["An apple.", "the Cat", "some rice", "ICE CREAM"].map(P.quizPicture),
  ["/deck-photos/apple.jpg", "/deck-photos/cat.jpg", "/deck-photos/rice.jpg", "/deck-photos/ice-cream.jpg"]);
eq("a word with no honest photo has none (no picture beats a misleading one)", [P.quizPicture("happiness"), P.quizPicture(""), P.quizPicture(null), P.quizPicture("bananas")], [null, null, null, null]);
eq("the edge function looks a word up by the same rule", ["An apple.", "the Cat", "some rice"].map(D.pictureKey), ["An apple.", "the Cat", "some rice"].map(P.pictureKey));

// ---------------------------------------------------------------- the checks on a drafted quiz
console.log("=== what a quiz for these children may hold ===");
const stars = L.quizPlan({ curriculum: "Oxford phonics", age_range: "4-6" }, null, []);
const mars = L.quizPlan({ curriculum: "Look 1", age_range: "5 - 6" }, null, []);
const venus = L.quizPlan({ curriculum: "Oxford Discover 2nd edition, Level 1" }, null, []);
const base = { prompt_vi: "", accept: [], explain: "", explain_vi: "", objective: 0 };
const clean = (qs, plan = stars) => D.cleanQuiz(qs.map((q) => ({ ...base, ...q })), 1, plan, W.PICTURE_WORDS);
const whyOut = (q, plan = stars) => { const r = clean([q], plan); return r.questions.length ? null : r.level.left_out[0]?.why; };
const LISTEN = { kind: "listen", prompt: "Listen and choose the picture.", heard: "It's a cat.", show: "picture", options: ["dog", "cat", "bird"], answer: "cat" };

eq("Stars is level 0 on the floor, Mars (Look 1) is level 1 first-sentences bridge, and Venus is level 2",
  [stars.level, !!stars.floor, !!stars.bridge, mars.level, !!mars.floor, !!mars.bridge, venus.level, !!venus.floor],
  [0, true, false, 1, false, true, 2, false]);
eq("anything a child must read alone or write from memory is left out, with the reason",
  ["gap", "choice", "order", "fix", "transform", "combine", "write"].map((kind) => whyOut({ kind, prompt: "I ___ a cat.", options: ["have", "has", "had"], answer: "have" })),
  Array(7).fill("children at this level do not read or write yet: only listen, match, trace, copy and say"));
eq("a class that reads gets none of the five floor kinds", ["listen", "match", "trace", "copy", "say"].map((kind) => whyOut({ ...LISTEN, kind }, venus)),
  Array(5).fill("this kind is only for children who cannot read or write yet"));
{
  const r = clean([LISTEN]).questions[0];
  eq("listen: kept with what is said aloud, photos to choose from and the right one", [r.kind, r.heard, r.show, r.options, r.answer], ["listen", "It's a cat.", "picture", ["dog", "cat", "bird"], "cat"]);
  eq("listen: what is said aloud must hold the answer, or the answer itself is said", clean([{ ...LISTEN, heard: "Look at this animal." }]).questions[0].heard, "cat");
  eq("listen: an answer written another way is the choice itself", clean([{ ...LISTEN, answer: "A cat." }]).questions[0].answer, "cat");
}
eq("listen: fewer than 3 different choices, an answer that is not a choice, or a choice with no real photo",
  [whyOut({ ...LISTEN, options: ["cat", "Cat", "dog"] }), whyOut({ ...LISTEN, answer: "fish" }), whyOut({ ...LISTEN, options: ["dog", "cat", "happiness"] })],
  ["listen and choose needs 3 different things to choose from", "its answer is not one of the choices", 'there is no real photo for "happiness", and these children cannot read the word']);
eq("match: its answer is its words in order, whatever the model wrote", clean([{ kind: "match", prompt: "Match.", options: ["apple", "banana", "egg"], answer: "x" }]).questions[0].answer, "apple banana egg");
eq("match: every word needs a real photo, and there must be 3", [whyOut({ kind: "match", prompt: "Match.", options: ["apple", "justice", "egg"], answer: "" }), whyOut({ kind: "match", prompt: "Match.", options: ["apple", "egg"], answer: "" })],
  ['there is no real photo for "justice"', "match needs 3 different pictures and words"]);
eq("trace: one short word; a sentence is refused", [clean([{ kind: "trace", prompt: "Trace the word.", answer: "cat." }]).questions[0].answer, whyOut({ kind: "trace", prompt: "Trace.", answer: "The cat sat on the mat" })],
  ["cat", "a word to trace is one short word"]);
{
  const r = clean([{ kind: "say", prompt: "What is it?", picture: "A banana", answer: "It's a banana." }, { kind: "say", prompt: "How are you?", picture: "happiness", answer: "I'm fine." }], { ...stars, floor: { ...stars.floor, say: 2 } });
  eq("say: its photo is kept only when the word has a real one", r.questions.map((q) => q.picture ?? null), ["banana", null]);
}
{
  // Level 0 has no written words to circle and no copying: the nearest thing the level does have, or nothing.
  const r = clean([
    { ...LISTEN, show: "word", options: ["hat", "mat", "cat"], answer: "mat", heard: "mat" }, // no photo for mat: cannot become pictures
    { ...LISTEN, show: "word" },                                                          // every word has a photo: becomes pictures
    { kind: "copy", prompt: "Copy the word.", answer: "dog" },                              // traced instead
    { kind: "trace", prompt: "Trace the word.", answer: "cat" },                            // one trace only
    { kind: "say", prompt: "What is it?", picture: "dog", answer: "It's a dog." },
  ]);
  eq("at level 0 a word to circle becomes photos when it can, and a word to copy is traced instead",
    r.questions.map((q) => [q.kind, q.show ?? q.answer]), [["listen", "picture"], ["trace", "dog"], ["say", "It's a dog."]]);
  eq("...and the teacher is told what went and why", r.level.left_out.map((x) => x.why), ["children at this level choose pictures, not written words", "more of this kind than the level asks for"]);
}
{
  const many = [...Array(6)].map((_, i) => ({ ...LISTEN, prompt: `Listen ${i}.` }));
  const r = clean([{ kind: "say", prompt: "What is it?", answer: "It's a cat." }, { kind: "trace", prompt: "Trace.", answer: "cat" }, ...many, { kind: "match", prompt: "Match.", options: ["apple", "banana", "egg"], answer: "" }]);
  eq("never more of a kind than the level asks, and always in the same order (listen, match, trace, say)", r.questions.map((q) => q.kind), ["listen", "listen", "listen", "match", "trace", "say"]);
  eq("the teacher sees how many of each kind the quiz has", r.level.made, { questions: 6, warm: 0, fix: 0, stretch: 0, write: 0, floor: { listen: 3, match: 1, trace: 1, copy: 0, say: 1 } });
  eq("ids run q1 to q6", r.questions.map((q) => q.id), ["q1", "q2", "q3", "q4", "q5", "q6"]);
}
ok("the instructions tell the model about the floor, the first-sentences bridge, and where the photo words are",
  ["evidence.quiz_level.floor", "evidence.quiz_level.bridge", "evidence.quiz_pictures", "CHILDREN WHO CANNOT READ OR WRITE YET", "FIRST SENTENCES", 'kind "listen"', 'kind "match"', 'kind "trace"', 'kind "copy"', 'kind "say"']
    .every((w) => D.DRAFT_SYSTEM.includes(w)));
{
  const fn = readFileSync(resolve(repo, "supabase/functions/lesson-report-draft/index.ts"), "utf8");
  ok("the edge function hands the model the floor/bridge and the photo words when needed, and the checks the same list",
    /\.\.\.\(qPlan\.floor \? \{ floor: qPlan\.floor \} : \{\}\)/.test(fn) && /\.\.\.\(qPlan\.bridge \? \{ bridge: qPlan\.bridge \} : \{\}\)/.test(fn)
      && /\.\.\.\(qPlan\.floor \|\| qPlan\.bridge \? \{ quiz_pictures: PICTURE_WORDS \} : \{\}\)/.test(fn)
      && /pictureWords: qPlan\.floor \|\| qPlan\.bridge \? PICTURE_WORDS : null/.test(fn));
}

// ---------------------------------------------------------------- the child's player
console.log("=== the child's screen ===");
{
  const match = { id: "q1", kind: "match", prompt: "Match.", pictures: ["apple", "banana", "egg"], options: ["egg", "apple", "banana"] };
  let picked = Q.placeMatch([], 3, 0, 1);
  eq("match: a word goes under the picture that was tapped", [picked, Q.matchPieces(match, picked)], [[1, -1, -1], ["apple", "", ""]]);
  ok("...and the question is not answered until every picture has a word", !Q.isAnswered(match, Q.matchPieces(match, picked)));
  picked = Q.placeMatch(picked, 3, 2, 1);
  eq("a word put under another picture moves there", picked, [-1, -1, 1]);
  picked = Q.placeMatch(Q.placeMatch(Q.placeMatch(picked, 3, 0, 1), 3, 1, 2), 3, 2, 0);
  eq("all three placed: the words in the pictures' order are what is sent", [Q.matchPieces(match, picked), Q.isAnswered(match, Q.matchPieces(match, picked))], [["apple", "banana", "egg"], true]);
  eq("tapping a word where it already is takes it back", Q.placeMatch(picked, 3, 1, 2), [1, -1, 0]);
}
eq("trace and say are answered once done; listen once one is chosen; copy once something is typed",
  [Q.isAnswered({ id: "a", kind: "trace", prompt: "" }, Q.DONE), Q.isAnswered({ id: "a", kind: "trace", prompt: "" }, ""), Q.isAnswered({ id: "a", kind: "say", prompt: "" }, Q.DONE),
    Q.isAnswered({ id: "a", kind: "listen", prompt: "", options: ["a", "b"] }, "a"), Q.isAnswered({ id: "a", kind: "copy", prompt: "" }, " ")], [true, false, true, true, false]);
ok("each of the five kinds tells the adult what to do, in English and Vietnamese", Q.FLOOR_KINDS.every((k) => Q.KIND_HINT[k]?.en && Q.KIND_HINT[k]?.vi));
eq("the result never shows 'You wrote: done' for a traced or said answer", [Q.shownAnswer("trace", "done"), Q.shownAnswer("say", "done"), Q.shownAnswer("listen", "dog"), Q.shownAnswer("gap", "")], [null, null, "dog", "(nothing)"]);
eq("fixCopyText copies only the wrong sentence after ':' on story fix prompts",
  [Q.fixCopyText("Pip says: I can see a rice."), Q.fixCopyText("Fix the sentence: I very like it."), Q.fixCopyText("He go home.")],
  ["I can see a rice.", "I very like it.", "He go home."]);
{
  const player = readFileSync(resolve(repo, "src/components/homework/LessonQuizPlayer.tsx"), "utf8");
  const floor = readFileSync(resolve(repo, "src/components/homework/QuizFloorQuestion.tsx"), "utf8");
  ok("the player hands the five kinds to the floor question", /FLOOR_KINDS\.includes\(q\.kind\) && \(\s*<QuizFloorQuestion/.test(player));
  ok("a word is said by the device, and a photo is only ever a real one", /useSpeech/.test(floor) && /quizPicture\(word\)/.test(floor) && !/emoji/i.test(floor.replace(/never emoji/gi, "")));
  ok("nothing in the floor question is a text box to write from memory (only the copy box, beside its model)", (floor.match(/<Input/g) ?? []).length === 1 && /aria-label="The word to copy"/.test(floor));
}

// ---------------------------------------------------------------- what the teacher may approve
console.log("=== the teacher's review ===");
{
  const q = (x) => ({ id: "q1", prompt: "P", prompt_vi: "", options: [], answer: "", explain: "", explain_vi: "", objective: 0, ...x });
  eq("a floor question's problems are said in plain words",
    [A.questionProblem(q({ kind: "listen", options: ["cat"], answer: "cat" })), A.questionProblem(q({ kind: "listen", options: ["cat", "dog"], answer: "fish" })),
      A.questionProblem(q({ kind: "match", options: ["cat"] })), A.questionProblem(q({ kind: "match", options: ["cat", "Cat"] })),
      A.questionProblem(q({ kind: "trace", answer: "the big cat" })), A.questionProblem(q({ kind: "say", answer: "" }))],
    ["needs at least two things to choose from", "its answer is not one of the choices", "needs at least two words to match", "has the same word twice", "has more than a word to trace", "has no model answer"]);
  eq("...and a good one of each kind has none", [q({ kind: "listen", options: ["cat", "dog", "bird"], answer: "cat" }), q({ kind: "match", options: ["cat", "dog", "bird"] }),
    q({ kind: "trace", answer: "cat" }), q({ kind: "copy", answer: "ice cream" }), q({ kind: "say", answer: "It's a cat." })].map(A.questionProblem), [null, null, null, null, null]);
  const d = A.readDraft({ quiz: { questions: [{ kind: "listen", prompt: "L", heard: "a cat", show: "word", options: ["cat", "hat", "mat"], answer: "cat" },
    { kind: "say", prompt: "What is it?", picture: "banana", answer: "It's a banana." }, { kind: "match", prompt: "M", options: ["apple", "egg", "cat"], answer: "apple egg cat" }],
    level: { level: 0, base: 0, step: 0, band: "b", why: [], made: { questions: 3, warm: 0, fix: 0, stretch: 0, write: 0, floor: { listen: 1, match: 1, trace: 0, copy: 0, say: 1 } } } } });
  eq("a saved draft keeps the kinds, what is said aloud, words or photos, and the photo", d.quiz.questions.map((x) => [x.kind, x.heard ?? null, x.show ?? null, x.picture ?? null]),
    [["listen", "a cat", "word", null], ["say", null, null, "banana"], ["match", null, null, null]]);
  eq("...and how many of each kind it has", d.quiz.level.made.floor, { listen: 1, match: 1, trace: 0, copy: 0, say: 1 });
  const body = A.quizBodyText(d.quiz.questions);
  ok("the homework's text says what to do and never the answers", body.includes("Listen and choose the word.") && body.includes("Answer aloud.") && body.includes("Words: apple / egg / cat") && !body.includes("It's a banana"));
}

// ---------------------------------------------------------------- on paper
console.log("=== the paper sheet and the answer key ===");
{
  const QUIZ = [
    { id: "q1", kind: "listen", prompt: "Listen and choose the picture.", heard: "It's a cat.", show: "picture", options: ["dog", "cat", "bird"], answer: "cat", explain: "A cat says meow." },
    { id: "q2", kind: "listen", prompt: "Listen and circle the word.", heard: "mat", show: "word", options: ["hat", "mat", "cat"], answer: "mat" },
    { id: "q3", kind: "match", prompt: "Match the pictures and the words.", options: ["apple", "banana", "egg"], answer: "apple banana egg" },
    { id: "q4", kind: "trace", prompt: "Trace the word.", answer: "cat" },
    { id: "q5", kind: "copy", prompt: "Copy the word.", answer: "dog" },
    { id: "q6", kind: "say", prompt: "What is it?", picture: "banana", answer: "It's a banana.", explain: "We say: It's a banana." },
  ];
  const kids = QUIZ.map(PAPER.studentQuestion);
  ok("a child's question carries no answer, no explanation and not what the teacher says aloud",
    kids.every((q) => !("answer" in q) && !("explain" in q) && !("heard" in q)) && !JSON.stringify(kids.filter((q) => q.kind === "listen" || q.kind === "say")).includes("It's a"));
  eq("...but the word to trace or copy is on it (it is the model, in front of the child)", [kids[3].word, kids[4].word], ["cat", "dog"]);
  const [sheet] = PAPER.quizBlocks(kids, false), [key] = PAPER.quizBlocks(QUIZ, true);
  const items = sheet.questions.items, keyed = key.questions.items;
  eq("one block for the whole sheet, said aloud by the teacher", [PAPER.quizBlocks(kids, false).length, sheet.heading, sheet.questions.instructions, sheet.chips], [1, "Listen and do", "Your teacher says each one. / Cô giáo đọc từng câu.", ["No writing from memory"]]);
  eq("what the child is asked to do, in order", items.map((i) => [i.layout, i.q]), [["circle", "Listen. Circle the picture."], ["circle", "Listen. Circle the word."],
    ["match", "Draw a line from each picture to its word."], ["trace", "Trace the word."], ["copy", "Copy the word."], ["say", "Answer your teacher."]]);
  eq("photos to circle are the real ones, in an order fixed by the question (the same on every sheet and the key)",
    [[...items[0].pictures.map((p) => p.src)].sort(), items[0].pictures.map((p) => p.label), items[1].words.length], [["/deck-photos/bird.jpg", "/deck-photos/cat.jpg", "/deck-photos/dog.jpg"], keyed[0].pictures.map((p) => p.label), 3]);
  ok("a match's words never sit beside their own photos already", items[2].words.join("|") !== items[2].pictures.map((p) => p.label).join("|") && [...items[2].words].sort().join("|") === "apple|banana|egg");
  eq("the word to trace, the word to copy, and the photo for the spoken question", [items[3].model, items[4].model, items[5].pictures[0].src, items[5].options], ["cat", "dog", "/deck-photos/banana.jpg", ["Said it"]]);
  ok("the child's sheet has no answer and no right one marked", items.every((i) => !("answer" in i) && !("key" in i)));
  eq("the key tells the teacher what to say and which is right", [keyed[0].key, keyed[0].answer, keyed[1].key, keyed[2].answer, keyed[3].answer, keyed[5].q, keyed[5].answer],
    ["cat", 'Say: "It\'s a cat."  ·  cat  ·  A cat says meow.', "mat", "Read each word aloud. Top to bottom: apple, banana, egg", 'Say: "cat"', 'Ask: "What is it?"', "It's a banana.  ·  We say: It's a banana."]);
  eq("a choice with one word that has no real photo is shown as words, never as two photos and a gap",
    PAPER.quizBlocks([PAPER.studentQuestion({ id: "x", kind: "listen", prompt: "L", show: "picture", options: ["dog", "cat", "happiness"], answer: "cat" })], false)[0].questions.items[0].pictures ?? null, null);
  const mixed = PAPER.quizBlocks([...QUIZ, { id: "q7", kind: "gap", prompt: "A ___ says meow.", answer: "cat" }].map(PAPER.studentQuestion), false);
  eq("a teacher's own written question on the same quiz still prints, after the floor block", mixed.map((b) => b.heading), ["Listen and do", "Remember and write"]);

  // Through the real engine: data the template's schema refuses would silently fall back to the old print view.
  const E = await import(pathToFileURL(resolve(repo, "src/lib/hecDocs/engine.generated.js")).href);
  const DATA = { session: { class_name: "Stars", date: "2026-12-12" }, prev: { date: "2026-12-10", lesson: null, quiz: QUIZ }, roster: [{ name: "Student A" }] };
  const docs = [PAPER.quizSheet(DATA, "Student A"), PAPER.quizSheet(DATA, null), PAPER.answerKey(DATA)];
  const html = [];
  let refused = "";
  for (const d of docs) {
    try { html.push((await E.prepare("lesson-material", JSON.parse(JSON.stringify(d.material)), { variant: d.variant, sanitiseRich: (x) => x })).html); }
    catch (e) { refused += `${d.title}: ${String(e.message || e).slice(0, 300)}; `; }
  }
  ok("the named sheet, the spare and the answer key all pass the document engine", html.length === 3, refused);
  if (html.length === 3) {
    ok("the child's sheet prints the photos, the matching dots, the pale word to trace and the line to copy on",
      ["/deck-photos/cat.jpg", "q__match", "q__dot", 'class="q__trace">cat<', "q__copy-line", "Said it"].every((w) => html[0].includes(w)));
    ok("...and no answer, no right one marked, no photo label and nothing the teacher says", !/q__ans|is-key|q__pic-label|It&#39;s a|Say: /.test(html[0]));
    ok("the key marks the right photo and word and prints what to say", /q__pic is-key/.test(html[2]) && /q__word is-key">mat</.test(html[2]) && html[2].includes("Say: &quot;It&#39;s a cat.&quot;"));
  }
}

console.log("=== bridge quiz on paper (mixed oral + written) ===");
{
  const E = await import(pathToFileURL(resolve(repo, "src/lib/hecDocs/engine.generated.js")).href);
  const SAMPLES = JSON.parse(readFileSync(resolve(repo, "scripts/pgtest/fixtures/quiz-level-samples.json"), "utf8"));
  const marsQuiz = SAMPLES.mars.questions.map((q, i) => ({ ...q, id: `q${i + 1}` }));
  const kids = marsQuiz.map(PAPER.studentQuestion);
  const blocks = PAPER.quizBlocks(kids, false);
  eq("a bridge quiz prints Listen and do, Remember and write, Write the sentence, and Write",
    blocks.map((b) => [b.heading, b.chips]),
    [["Listen and do", ["Listen and speak"]], ["Remember and write", ["Warm up"]], ["Write the sentence", ["Think", "Stretch"]], ["Write", ["Stretch", "3 sentences or more, 12 words or more"]]]);
  eq("sentence listen items use checkbox options (not 22pt q__words) so long sentences fit neatly",
    [!!blocks[0].questions.items[1].options?.length, !!blocks[0].questions.items[1].words, !!blocks[0].questions.items[0].pictures?.length],
    [true, false, true]);
  const DATA = { session: { class_name: "Mars", date: "2026-12-16" }, prev: { date: "2026-12-14", lesson: SAMPLES.mars.lesson, quiz: marsQuiz }, roster: [{ name: "Student A" }] };
  const docs = [PAPER.quizSheet(DATA, "Student A"), PAPER.quizSheet(DATA, null), PAPER.answerKey(DATA)];
  const html = [];
  let refused = "";
  for (const d of docs) {
    try { html.push((await E.prepare("lesson-material", JSON.parse(JSON.stringify(d.material)), { variant: d.variant, sanitiseRich: (x) => x })).html); }
    catch (e) { refused += `${d.title}: ${String(e.message || e).slice(0, 300)}; `; }
  }
  ok("the bridge student sheet, spare and key all pass the document engine", html.length === 3, refused);
  if (html.length === 3) {
    ok("the child's bridge sheet prints checkbox sentence listening, picture riddle, writing starters, and never leaks heard/answers",
      html[0].includes("q__opts") && html[0].includes("/deck-photos/milk.jpg") && html[0].includes("On my tray, I can see ...")
      && !html[0].includes("comes from a cow") && !/q__ans|is-key/.test(html[0]));
    ok("the key includes the spoken riddle clues and sentence audio scripts",
      html[2].includes("comes from a cow") && html[2].includes("May I have a bowl of rice, please?"));
  }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
