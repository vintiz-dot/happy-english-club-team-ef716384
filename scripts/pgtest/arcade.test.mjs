// The games arcade (owner, 11 Dec 2026): the pure rules.
//   sheet.ts    the teacher's spreadsheet into questions, every problem in plain words with its row
//   judge.ts    is the answer right, said / tapped / typed / built; how a question is answered in a game
//   levels.ts   one machine, four bands
//   crewRun.ts  Hushbreakers Crew Run: turns, gems, crates, the gate that holds, the fight, the podium
// Drives the real files, and reads the real template the teachers download.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import JSZip from "jszip";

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
const S = await bundle("src/lib/arcade/sheet.ts", "arcade-sheet");
const J = await bundle("src/lib/arcade/judge.ts", "arcade-judge");
const L = await bundle("src/lib/arcade/levels.ts", "arcade-levels");
const R = await bundle("src/lib/arcade/crewRun.ts", "arcade-crewrun");
const X = await bundle("src/lib/arcade/sample.ts", "arcade-sample");
const C = await bundle("src/lib/arcade/crews.ts", "arcade-crews");
const A = await bundle("src/lib/arcade/ask.ts", "arcade-ask");

const HEAD = ["Question", "Type", "Correct answer", "Other right answers", "Option A", "Option B", "Option C", "Option D", "Explanation", "Picture link", "Level", "Seconds", "Key words", "Answer by", "Skill", "Trap answer", "Why the trap is wrong"];
const row = (o) => HEAD.map((h) => o[h] ?? "");

console.log("sheet: rows into questions");
{
  const r = S.readRows([
    HEAD,
    ["(What the class sees)", "(Say it, Choose ...)", "(The right answer)"],
    row({ Question: "What is it?", "Correct answer": "It's a cat.", "Other right answers": "a cat; cat", Explanation: "One cat, two cats.", Level: "1" }),
    [],
    row({ Question: "What colour is the sun?", Type: "Choose", "Correct answer": "yellow", "Option A": "blue", "Option B": "yellow", "Option C": "green", Explanation: "The sun is yellow.", "Answer by": "Tap" }),
    row({ Question: "He go to school.", Type: "fix it", "Correct answer": "He goes to school.", Explanation: "He goes.", Seconds: "15", Level: "hard" }),
    row({ Question: "Describe your school.", Type: "Talk", "Key words": "because, near; big", Seconds: "40s" }),
    row({ Type: "Put in order", "Correct answer": "My brother is taller than me.", Explanation: "Tall, taller." }),
    row({ Question: "Swim like a fish!", Type: "Act it out" }),
  ]);
  eq("six questions, in order, with ids", r.questions.map((q) => [q.id, q.type]), [["q1", "say"], ["q2", "choose"], ["q3", "fix"], ["q4", "talk"], ["q5", "order"], ["q6", "act"]]);
  eq("the note row in brackets and the empty row are skipped", r.rows, 6);
  eq("other right answers split on ;", r.questions[0].accept, ["a cat", "cat"]);
  eq("level words and numbers", [r.questions[0].level, r.questions[1].level, r.questions[2].level], [1, 2, 3]);
  eq("seconds with or without an s", [r.questions[2].seconds, r.questions[3].seconds, r.questions[0].seconds], [15, 40, null]);
  eq("key words split on , and ;", r.questions[3].keywords, ["because", "near", "big"]);
  eq("answer by is read", [r.questions[1].by, r.questions[0].by], ["tap", null]);
  eq("put in order with no question gets one", r.questions[4].q, "Put the words in order.");
  eq("nothing wrong, nothing said", r.problems, []);
}
{
  const r = S.readRows([
    ["Level", "Why", "Correct answer", "Question"],
    ["3", "Paris is where the French government sits.", "Paris", "What is the capital of France?"],
  ]);
  eq("columns are found by name, in any order", [r.questions[0].q, r.questions[0].answer, r.questions[0].level, r.questions[0].explain], ["What is the capital of France?", "Paris", 3, "Paris is where the French government sits."]);
  eq("nothing to say about it", r.problems, []);
}
{
  // Phase 1 of the research review (owner, 11 Dec 2026): the answer card's explanation is a rule, not an extra.
  const r = S.readRows([
    ["Question", "Type", "Correct answer", "Explanation"],
    ["What is the capital of France?", "Say it", "Paris", ""],
    ["Two ___ (cat)", "Say it", "cats", "cats"],
    ["Tell me about your weekend.", "Talk", "", ""],
    ["Jump like a frog.", "Act it out", "jump", ""],
    ["He ___ to school every day.", "Say it", "goes", "He, she and it take -s: he goes, she plays."],
  ]);
  eq("a question with a right answer and no explanation is left out; open talk and act-it-out need none", r.questions.map((q) => q.answer || q.q), ["cats", "Tell me about your weekend.", "jump", "goes"]);
  eq("the teacher is told which row and what to add", r.problems.map((x) => [x.row, x.kept, x.message.slice(0, 37)]),
    [[2, false, "This question has no explanation. Add"], [3, true, "The explanation only repeats the answ"]]);
  eq("older saved sets: how many questions still lack one", [S.withoutExplanation(r.questions), S.withoutExplanation([{ type: "say", explain: "" }, { type: "talk", explain: "" }, { type: "choose", explain: " " }])], [0, 2]);
}

console.log("sheet: every problem in plain words, with its row");
{
  const r = S.readRows([
    HEAD,
    row({ Question: "What is it?", Explanation: "x" }),
    row({ Question: "Pick one", Type: "Choose", "Correct answer": "red", "Option A": "blue", "Option B": "green", Explanation: "x" }),
    row({ Question: "Pick one", Type: "Choose", "Correct answer": "red", "Option A": "red", Explanation: "x" }),
    row({ Question: "He goes home.", Type: "Fix it", "Correct answer": "He goes home.", Explanation: "x" }),
    row({ Question: "Dance?", Type: "Dance", "Correct answer": "yes", Explanation: "x" }),
    row({ Type: "Put in order", "Correct answer": "Go home", Explanation: "x" }),
    row({ Question: "What is it?", "Correct answer": "a dog", Explanation: "x", Level: "9", Seconds: "999", "Picture link": "cat.jpg", "Answer by": "Sing" }),
    row({ Question: "what is it", "Correct answer": "A dog.", Explanation: "x" }),
    row({ Question: "Read this.", Type: "Read aloud", Explanation: "x", "Answer by": "Type" }),
    row({ Question: "Where is it?", "Correct answer": "here", Explanation: "x", "Answer by": "Build" }),
  ]);
  const at = (n) => r.problems.filter((p) => p.row === n).map((p) => p.message).join(" | ");
  ok("row 2: the answer is missing", /Correct answer box is empty/.test(at(2)), at(2));
  ok("row 3: the answer is not one of the options", /not one of the options/.test(at(3)), at(3));
  ok("row 4: a Choose needs two options", /Option A and Option B/.test(at(4)), at(4));
  ok("row 5: the fix is the same as the mistake", /are the same/.test(at(5)), at(5));
  ok("row 6: a type it does not know, with the list", /Dance.*Say it, Choose/.test(at(6)), at(6));
  ok("row 7: put in order needs three words", /three words/.test(at(7)), at(7));
  ok("row 8 is kept, with four warnings", r.problems.filter((p) => p.row === 8).length === 4 && r.problems.filter((p) => p.row === 8).every((p) => p.kept), at(8));
  ok("row 9: the same question again names the first row", /same question as row 8/.test(at(9)), at(9));
  ok("row 10: read aloud cannot be typed (kept)", /cannot be answered by typing/.test(at(10)), at(10));
  ok("row 11: build needs three words (kept)", /Build needs/.test(at(11)), at(11));
  eq("the rows with warnings are read, the others left out", r.questions.map((q) => q.q), ["What is it?", "Read this.", "Where is it?"]);
  eq("a bad picture link is dropped, a bad level is 2, bad seconds are none", [r.questions[0].picture, r.questions[0].level, r.questions[0].seconds, r.questions[0].by], ["", 2, null, null]);
}
{
  const r = S.readRows([["Name", "Phone"], ["Lan", "09"]]);
  ok("no header row: says what the sheet needs", r.questions.length === 0 && /column names Question and Correct answer/.test(r.problems[0].message));
  const e = S.readRows([HEAD]);
  ok("a header and nothing else: says so", e.questions.length === 0 && /no questions under the header/.test(e.problems[0].message));
}

console.log("sheet: pasted text and .csv");
{
  const tsv = "Question\tCorrect answer\tExplanation\nWhat is it?\tIt's a cat.\tOne cat.\n";
  eq("tabs (pasted from a sheet)", S.readText(tsv).questions.map((q) => q.answer), ["It's a cat."]);
  const csv = '﻿Question,Type,Correct answer,Explanation\r\n"Say ""hello"", please",Say it,hello,"Hello, hi."\r\n"Two\nlines",Say it,ok,x\r\n';
  const r = S.readText(csv);
  eq("commas, quotes, a quote inside quotes, a line break inside a cell", r.questions.map((q) => [q.q, q.explain]), [['Say "hello", please', "Hello, hi."], ["Two lines", "x"]]);
  eq("semicolons (a European .csv)", S.readText("Question;Correct answer;Explanation\nA?;b;c\n").questions.length, 1);
}

console.log("sheet: .xlsx");
{
  const zip = new JSZip();
  zip.file("xl/workbook.xml", `<workbook xmlns:r="x"><sheets><sheet name="Notes" sheetId="1" r:id="rId1"/><sheet name="Questions" sheetId="2" r:id="rId2"/></sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>`);
  zip.file("xl/sharedStrings.xml", `<sst><si><t>Question</t></si><si><t>Correct answer</t></si><si><r><t>What </t></r><r><t xml:space="preserve">is it?</t></r><rPh><t>ignored</t></rPh></si><si><t>Tom &amp; Jerry&#39;s</t></si><si><t>Level</t></si></sst>`);
  zip.file("xl/worksheets/sheet1.xml", `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>not this sheet</t></is></c></row></sheetData></worksheet>`);
  zip.file("xl/worksheets/sheet2.xml", `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>4</v></c></row><row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3"/><c r="C3" t="s"><v>3</v></c><c r="D3"><v>3</v></c></row></sheetData></worksheet>`);
  const rows = await S.xlsxRows(await zip.generateAsync({ type: "uint8array" }));
  eq("the sheet named Questions, shared and rich strings, gaps, numbers", rows, [["Question", "", "Correct answer", "Level"], [], ["What is it?", "", "Tom & Jerry's", "3"]]);
  let said = "";
  try { await S.xlsxRows(new Uint8Array([1, 2, 3])); } catch (e) { said = e.message; }
  ok("a file that is not a workbook says what to do", /not an Excel workbook/.test(said), said);

  const template = readFileSync(resolve(repo, "public/arcade/hushbreakers-question-template.xlsx"));
  const t = await S.xlsxRows(template);
  eq("the template the teachers download: its header is the app's columns", t[0], HEAD);
  const blank = S.readRows(t);
  ok("the template as downloaded: no questions, and it says so (the notes row is skipped)", blank.questions.length === 0 && /no questions under the header/.test(blank.problems[0]?.message ?? ""), JSON.stringify(blank.problems));
  // its Examples sheet is every type, and reads with no problem
  const z = await JSZip.loadAsync(template);
  const shared = S.sharedStrings((await z.file("xl/sharedStrings.xml")?.async("string")) ?? "");
  const examples = S.readRows(S.sheetXmlRows(await z.file("xl/worksheets/sheet2.xml").async("string"), shared));
  eq("the template's examples: twelve questions, no problems", [examples.questions.length, examples.problems], [12, []]);
  eq("the examples show every type", [...new Set(examples.questions.map((q) => q.type))].sort(), ["act", "choose", "fix", "order", "read", "say", "talk"]);
  eq("and every way of answering", [...new Set(examples.questions.map((q) => q.by).filter(Boolean))].sort(), ["build", "tap", "type"]);
  const back = S.readRows(S.textRows(S.toTsv(examples.questions)));
  eq("questions copied back out as a sheet read in the same", back.questions, examples.questions);
  // the three optional columns (the mystery game argues for the trap; every other game ignores them)
  const trapped = examples.questions.find((q) => q.trap);
  eq("optional columns: skill, the trap answer and why it is wrong are read", [trapped?.skill, trapped?.trap, trapped?.trapWhy], ["grammar", "She rided her bike to school.", "Ride does not take ed. Its past is rode."]);
  ok("a question without them carries no empty fields", examples.questions.some((q) => !("trap" in q) && !("trapWhy" in q)) && examples.questions.some((q) => !("skill" in q)));
  {
    const r = S.readRows([["Question", "Correct answer", "Explanation", "Skill", "Trap answer", "Why the trap is wrong"], ["What is it?", "a cat", "It is a cat.", "Spelling", "a cat", "x"], ["Two cats or two cat?", "two cats", "More than one takes s.", "sentence structure", "", "No s."], ["Old sheet row", "yes", "Because."]]);
    eq("a wrong skill, a trap that is the right answer, a reason with no trap: the question is kept, the cell is left out", [r.questions.length, r.questions[0].skill, r.questions[0].trap, r.questions[1].skill, r.questions[1].trapWhy, r.problems.filter((p) => !p.kept).length, r.problems.filter((p) => p.kept).length], [3, undefined, undefined, "structure", undefined, 0, 3]);
    const old = S.readRows([["Question", "Correct answer", "Explanation"], ["What is it?", "a cat", "It is a cat."]]);
    eq("a sheet made before these columns reads as it always did", [old.questions.length, old.problems, Object.keys(old.questions[0]).sort()], [1, [], ["accept", "answer", "by", "explain", "id", "keywords", "level", "options", "picture", "q", "seconds", "type"]]);
    eq("the database keeps a trap only with its text, and drops a made-up skill", S.parseQuestions([{ type: "say", q: "x", skill: "magic", trap: "", trapWhy: "why" }, { type: "say", q: "y", skill: "concept", trap: "t", trapWhy: "w" }]).map((q) => [q.skill, q.trap, q.trapWhy]), [[undefined, undefined, undefined], ["concept", "t", "w"]]);
  }
  eq("what the database returns is read back whole, and rubbish is dropped", S.parseQuestions([...JSON.parse(JSON.stringify(examples.questions)), { type: "nope", q: "x" }, null, 7]), examples.questions);
}

const Q = (o) => ({ id: "q1", q: "What is it?", type: "say", answer: "", accept: [], options: [], explain: "", picture: "", level: 2, seconds: null, keywords: [], by: null, ...o });
const young = L.planFor(0), mid = L.planFor(3), older = L.planFor(4), top = L.planFor(6);

console.log("levels: one machine, four bands");
eq("the classes land in their bands", [0, 1, 2, 3, 4, 5, 6, 8].map((l) => L.bandFor(l)), [0, 0, 1, 1, 2, 2, 3, 3]);
eq("easier and harder shift one band and stop at the ends", [L.bandFor(0, -1), L.bandFor(2, -1), L.bandFor(2, 1), L.bandFor(6, 1)], [0, 0, 2, 3]);
ok("no clock under ten; a relaxed one above", young.seconds === null && mid.seconds === null && older.seconds === 30 && top.seconds === 30);
ok("think time before every answer, at every age", [young, mid, older, top].every((p) => p.think >= 3));
ok("the microphone does not judge the youngest unless the teacher turns it on", young.mic === false && mid.mic === true && L.withChoices(young, { mic: true }).mic === true);
ok("crates only give under ten, whatever is asked", young.gentle && mid.gentle && !older.gentle && L.withChoices(mid, { friendlyCrates: false }).gentle === true && L.withChoices(older, { friendlyCrates: true }).gentle === true);
eq("the teacher's clock for one game", [L.withChoices(older, { clock: "off" }).seconds, L.withChoices(young, { clock: "fast" }).seconds, L.withChoices(older, {}).seconds], [null, 12, 30]);

console.log("judge: said");
{
  const cat = Q({ answer: "It's a cat.", accept: ["a cat"] });
  ok("the whole answer", J.judgeSaid(cat, { text: "it is a cat" }, older).ok);
  ok("a listed short answer inside a sentence", J.judgeSaid(cat, { text: "um I think a cat" }, older).ok);
  ok("the key word alone passes in the younger bands", J.judgeSaid(cat, { text: "cat" }, young).ok && J.judgeSaid(cat, { text: "cat" }, mid).ok);
  ok("and not in the older ones", !J.judgeSaid(cat, { text: "cat" }, older).ok);
  ok("another animal is not it", !J.judgeSaid(cat, { text: "it's a dog" }, young).ok);
  eq("silence is silence", J.judgeSaid(cat, { text: " " }, young).why, "silent");
  const rode = Q({ answer: "She rode her bike to school.", accept: ["she rode her bike"] });
  ok("a sentence: four words in five", J.judgeSaid(rode, { text: "she rode her bike to the school" }, older).ok && J.judgeSaid(rode, { text: "she rode bike to school" }, older).ok);
  ok("half a sentence is 'nearly', with the words marked", J.judgeSaid(rode, { text: "she rode" }, older).why === "nearly" && J.judgeSaid(rode, { text: "she rode" }, older).marks.some((m) => !m.heard));
  eq("the key words of an answer", [J.keyWords("It's a red apple."), J.keyWords("It is.")], [["red", "apple"], ["it", "is"]]);
}
{
  const gap = Q({ q: "I ___ never been to Da Nang.", type: "choose", answer: "have", options: ["have", "has", "am"] });
  ok("choose: the right option said", J.judgeSaid(gap, { text: "have" }, older).ok);
  ok("choose: the whole sentence with it", J.judgeSaid(gap, { text: "I have never been to Da Nang" }, older).ok);
  ok("choose: the wrong option", !J.judgeSaid(gap, { text: "has" }, older).ok && J.judgeSaid(gap, { text: "has" }, older).why === "other-option");
  ok("choose: both options said is not an answer", !J.judgeSaid(gap, { text: "have or has" }, older).ok);
  const tense = Q({ q: "Yesterday I ___ football.", type: "choose", answer: "played", options: ["play", "played", "plays"] });
  ok("choose: options that differ by an ending are told apart", J.judgeSaid(tense, { text: "played" }, older).ok && !J.judgeSaid(tense, { text: "play" }, older).ok && !J.judgeSaid(tense, { text: "plays" }, older).ok);
  const whole = Q({ q: "I ___ never been to Da Nang.", type: "choose", answer: "I have never been to Da Nang.", options: ["have", "has", "am"] });
  eq("choose: a whole-sentence answer still points at its option", S.rightOption(whole), "have");
  const fix = Q({ q: "He go to school every day.", type: "fix", answer: "He goes to school every day." });
  ok("fix: the right sentence", J.judgeSaid(fix, { text: "he goes to school every day" }, young).ok);
  eq("fix: the mistake said again, even in the youngest band", [J.judgeSaid(fix, { text: "he go to school every day" }, young).ok, J.judgeSaid(fix, { text: "he go to school every day" }, young).why], [false, "the-mistake"]);
  const read = Q({ q: "She sells sea shells.", type: "read", answer: "She sells sea shells." });
  ok("read aloud", J.judgeSaid(read, { text: "she sells sea shells" }, older).ok && !J.judgeSaid(read, { text: "she sells" }, older).ok);
  const talk = Q({ q: "Describe your school.", type: "talk", keywords: ["because", "near"] });
  ok("talk: long enough for the band", J.judgeSaid(talk, { text: "my school is big and it is near my house" }, mid).ok && !J.judgeSaid(talk, { text: "my school is big and it is near my house" }, top).ok);
  ok("talk: the question read back is not an answer", !J.judgeSaid(talk, { text: "describe your school" }, young).ok);
  ok("act it out: only the teacher can say", !J.judgeSaid(Q({ type: "act", q: "Swim!" }), { text: "swim" }, young).ok && J.judgeSaid(Q({ type: "act", q: "Swim!" }), { text: "swim" }, young).why === "teacher");
}

console.log("judge: tapped, typed, built");
{
  const gap = Q({ q: "I ___ never been.", type: "choose", answer: "have", options: ["have", "has", "am"] });
  ok("tap: the right option, and a wrong one", J.judgeTap(gap, "have").ok && !J.judgeTap(gap, "has").ok);
  const cat = Q({ answer: "It's a cat.", accept: ["a cat"] });
  ok("tap on a borrowed option list: the answer or a listed one", J.judgeTap(cat, "It's a cat.").ok && J.judgeTap(cat, "a cat").ok && !J.judgeTap(cat, "It's a dog.").ok);
  ok("type: capitals, commas and full stops never count", J.judgeTyped(cat, "it's a CAT", older).ok && J.judgeTyped(cat, "It is a cat!", older).ok);
  ok("type: the key word in the younger bands, the whole answer in the older", J.judgeTyped(cat, "cat", young).ok && !J.judgeTyped(cat, "cat", older).ok);
  const cow = Q({ answer: "elephant" });
  ok("type: a long word one letter out is forgiven only in the younger bands", J.judgeTyped(cow, "elephent", young).ok && !J.judgeTyped(cow, "elephent", older).ok);
  const fix = Q({ q: "He go to school.", type: "fix", answer: "He goes to school." });
  eq("type: a fix is exact, and the mistake typed again is named", [J.judgeTyped(fix, "he goes to school", young).ok, J.judgeTyped(fix, "He go to school.", young).why, J.judgeTyped(fix, "he gos to school", young).ok], [true, "the-mistake", false]);
  ok("type: extra words are not the answer", !J.judgeTyped(cat, "it's a cat and a dog", older).ok);
  const order = Q({ type: "order", answer: "My brother is taller than me." });
  ok("build: the answer's order, and only that", J.judgeBuilt(order, ["My", "brother", "is", "taller", "than", "me"]).ok && !J.judgeBuilt(order, ["My", "brother", "taller", "is", "than", "me"]).ok);
  eq("build: nearly", J.judgeBuilt(order, ["brother", "My", "is", "taller", "than", "me"]).why, "nearly");
}

console.log("judge: how a question is answered in a game");
{
  const set = [
    Q({ id: "a", answer: "It's a cat.", accept: ["a cat"] }), Q({ id: "b", answer: "It's a dog." }), Q({ id: "c", answer: "It's a bird." }), Q({ id: "d", answer: "It's a fish." }),
    Q({ id: "e", answer: "A cat", q: "Another cat?" }),
    Q({ id: "f", type: "choose", answer: "yellow", options: ["blue", "yellow", "green"] }),
    Q({ id: "g", type: "order", answer: "My brother is taller than me." }),
    Q({ id: "h", type: "talk", q: "Describe it." }), Q({ id: "i", type: "act", q: "Swim!" }), Q({ id: "j", type: "read", q: "Hello there.", answer: "Hello there." }),
    Q({ id: "k", answer: "It's under the table.", by: "build" }), Q({ id: "l", answer: "cow", by: "type" }), Q({ id: "m", answer: "It's a hen.", by: "tap" }),
  ];
  const by = (id, game, mic = true) => J.wayFor(set.find((q) => q.id === id), game, set, J.rng(5), mic);
  eq("as each question says: the usual way of each type", ["a", "f", "g", "h", "i", "j"].map((id) => by(id, "question").by), ["say", "tap", "build", "say", "say", "say"]);
  eq("as each question says: the teacher's choice", ["k", "l", "m"].map((id) => by(id, "question").by), ["build", "type", "tap"]);
  eq("everything aloud", ["a", "f", "g", "k", "l", "m"].map((id) => by(id, "say").by), ["say", "say", "say", "say", "say", "say"]);
  eq("a quiet game: nothing is left to the ear", ["a", "f", "g", "k", "l"].map((id) => by(id, "quiet").by), ["build", "tap", "build", "build", "type"]);
  ok("a quiet game: talk, act and read aloud wait for the teacher's key", ["h", "i", "j"].every((id) => by(id, "quiet").teacherOnly === true));
  ok("acting waits for the teacher's key in every game", by("i", "question").teacherOnly === true && by("i", "say").teacherOnly === true);
  // no microphone is not a quiet game: the child still SAYS it and the teacher confirms (the youngest classes' default)
  ok("with no microphone a spoken answer stays spoken and waits for the teacher's key", by("a", "question", false).by === "say" && by("a", "question", false).teacherOnly === true && by("h", "question", false).teacherOnly === true);
  eq("with no microphone a tap, a build and a typed answer stay as they are", ["f", "g", "l"].map((id) => by(id, "question", false).by), ["tap", "build", "type"]);
  const tap = by("m", "question");
  ok("borrowed options: the answer and up to three others, none of them also right", tap.options.includes("It's a hen.") && tap.options.length >= 3 && tap.options.length <= 4 && new Set(tap.options).size === tap.options.length);
  const catTap = J.tapOptions(set[0], set, J.rng(3));
  ok("an answer that is also right for this question is never offered as a wrong option", !catTap.includes("A cat"), JSON.stringify(catTap));
  eq("a set too small to borrow from: no tap", J.tapOptions(set[0], set.slice(0, 2), J.rng(3)), null);
  const tiles = by("g", "question").tiles;
  ok("tiles: every word, never in the answer's own order", tiles.slice().sort().join(" ") === "My brother is me taller than" && tiles.join(" ") !== "My brother is taller than me");
  eq("the frame after a miss blanks the key words", [J.frameOf("It's a cat."), J.frameOf("She rode her bike to school.")], ["It's a c__.", "She r___ her b___ to s_____."]);
  const hpCat = J.arcadeHearPlan(Q({ answer: "It's a cat.", accept: ["a cat", "cat"] }), young, false);
  eq("Band 0 'It's a cat.' listens with open name recognition and phrase hints (never scripted)", [hpCat.kind, hpCat.say, hpCat.scripted, hpCat.phrases], ["name", null, false, ["It's a cat.", "a cat", "cat"]]);
  const hpReadSolo = J.arcadeHearPlan(Q({ type: "read", q: "The cat sat.", answer: "The cat sat." }), { ...older, solo: true }, false);
  ok("solo read aloud keeps scripted echo; class read aloud does not", hpReadSolo.scripted === true && J.arcadeHearPlan(Q({ type: "read", q: "The cat sat.", answer: "The cat sat." }), older, false).scripted === false);
}

console.log("crew run: crews, turns and gems");
const SET = X.SAMPLE_SETS.find((s) => s.id === "sample-sentences").questions;
const kids = ["An", "Binh", "Chi", "Dung", "Em", "Giang", "Hoa"].map((name, i) => ({ id: `k${i}`, name }));
const cfg = (o = {}) => ({ players: kids, crews: 2, questions: SET, plan: older, gates: 8, answers: "question", mic: true, seed: 11, ...o });
{
  const s0 = R.start(cfg());
  eq("seven children in two crews: four and three, everyone once", [s0.crews.map((c) => c.riders.length), s0.crews.flatMap((c) => c.riders.map((r) => r.id)).sort()], [[4, 3], kids.map((k) => k.id)]);
  eq("the same seed deals the same crews", R.start(cfg()).crews.map((c) => c.riders.map((r) => r.id)), s0.crews.map((c) => c.riders.map((r) => r.id)));
  ok("another seed deals others", JSON.stringify(R.start(cfg({ seed: 12 })).crews) !== JSON.stringify(s0.crews));
  eq("nobody on the list: each crew answers as itself", R.start(cfg({ players: [] })).crews.map((c) => c.riders.map((r) => r.name)), [["Tigers"]]);
  eq("never more gates than questions", R.start(cfg({ gates: 99 })).gates, SET.length);

  let s = R.arrive(R.begin(s0));
  eq("the first gate: crew 0's first rider, try 1, the question open", [s.phase, s.gate, s.current.crew, s.current.rider, s.current.tryNo], ["gate", 1, 0, s0.crews[0].riders[0].id, 1]);
  const lvl = s.current.q.level;
  s = R.answer(s, { ok: true });
  eq("right first time: 100 a level, the answer and explanation next", [s.phase, s.last.ok, s.last.gems, s.crews[0].gems], ["echo", true, 100 * lvl, 100 * lvl]);
  s = R.proceed(s);
  eq("then three crates", [s.phase, s.crates.length], ["crate", 3]);
  ok("pick does nothing outside the three", R.pick(s, 3) === s && R.pick(s, -1) === s);
  const before = s.crews[0].gems;
  s = R.pick(s, 1);
  ok("the crate pays the crew that answered", s.phase === "prize" && s.crews[0].gems === before + s.prize.amount && s.prize.text.length > 0, JSON.stringify(s.prize));
  s = R.arrive(R.proceed(s));
  eq("the next gate is the other crew's", [s.gate, s.current.crew, s.current.rider], [2, 1, s0.crews[1].riders[0].id]);

  // a miss, then right on the second try
  s = R.answer(s, { ok: false });
  ok("a miss: same rider, try 2, still at the gate, with help under the question when the answer can be framed", s.phase === "gate" && s.current.tryNo === 2 && s.current.rider === s0.crews[1].riders[0].id);
  const l2 = s.current.q.level;
  s = R.answer(s, { ok: true });
  eq("right on the retry: half the gems, and still a crate (chance follows effort)", [s.last.gems, R.proceed(s).phase], [50 * l2, "crate"]);
}
{
  // two misses in the older band: the gate holds, no crate, the question comes back at least three gates later
  let s = R.arrive(R.begin(R.start(cfg({ gates: 10 }))));
  const missedId = s.current.q.id;
  s = R.answer(R.answer(s, { ok: false }), { ok: false });
  eq("two misses: the gate holds and the answer is shown", [s.phase, s.last.ok, s.last.held, s.last.gems], ["echo", false, true, 0]);
  s = R.proceed(s);
  eq("no crate after a held gate", s.phase, "ride");
  const seen = [];
  for (let i = 0; i < 9 && s.phase !== "shout" && s.phase !== "podium"; i++) {
    s = R.arrive(s);
    if (!s.current) break;
    seen.push([s.gate, s.current.q.id, s.current.boss]);
    s = R.answer(s, { ok: true }); s = R.proceed(s);
    if (s.phase === "crate") s = R.proceed(R.pick(s, 0));
  }
  const back = seen.find(([, id]) => id === missedId);
  ok("the missed question comes back, three or more gates later", !!back && back[0] - 1 >= 4, JSON.stringify(seen));
  ok("no other question is asked twice", new Set(seen.map(([, id]) => id)).size === seen.length);
}
{
  // the younger bands: a second miss becomes "say it together"
  let s = R.arrive(R.begin(R.start(cfg({ plan: mid }))));
  s = R.answer(R.answer(s, { ok: false }), { ok: false });
  ok("two misses in the younger bands: say it together, still at the gate", s.phase === "gate" && s.current.together === true);
  const g = s.crews[0].gems;
  s = R.answer(s, { ok: true });
  eq("everyone says it: the gate opens for a few gems, and there is no crate", [s.last.ok, s.last.together, s.crews[0].gems - g, R.proceed(s).phase], [true, true, R.GEMS.together, "ride"]);
}
{
  // form: harder after two right in a row, easier after a miss
  let s = R.start(cfg({ players: [{ id: "solo", name: "Solo" }], crews: 1, gates: 12 }));
  s = R.arrive(R.begin(s));
  const levels = [];
  const play = (okNow) => { levels.push(s.current.q.level); s = R.answer(s, { ok: okNow }); if (s.phase === "gate") s = R.answer(s, { ok: okNow }); s = R.proceed(s); if (s.phase === "crate") s = R.proceed(R.pick(s, 0)); s = R.arrive(s); };
  play(true); play(true);
  eq("after two right in a row the rider's form is 3", R.riderOf(s, "solo").form, 3);
  play(false);
  eq("after a miss it steps down", R.riderOf(s, "solo").form, 2);
  ok("the questions asked follow the form while the set has them", levels[0] === 2 && levels[2] === 3, JSON.stringify(levels));
}

console.log("crew run: crates");
{
  const kindsSeen = new Set();
  let sharpPicked = 0, maxSharpInThree = 0;
  for (let seed = 1; seed <= 60; seed++) {
    let s = R.arrive(R.begin(R.start(cfg({ seed, gates: 14 }))));
    let sharp = 0;
    while (s.phase === "gate" && !s.current.boss) {
      s = R.proceed(R.answer(s, { ok: true }));
      if (s.phase !== "crate") break;
      s.crates.forEach((k) => kindsSeen.add(k));
      maxSharpInThree = Math.max(maxSharpInThree, s.crates.filter((k) => ["steal", "swap", "trap"].includes(k)).length);
      const i = s.crates.findIndex((k) => ["steal", "swap", "trap"].includes(k));
      s = R.pick(s, i >= 0 ? i : 0);
      if (["steal", "swap", "trap"].includes(s.prize.kind)) sharp++;
      ok0(s.crews.every((c) => c.gems >= 0));
      s = R.arrive(R.proceed(s));
    }
    sharpPicked = Math.max(sharpPicked, sharp);
  }
  function ok0(c) { if (!c) fail++; }
  ok("every kind of crate turns up for the older classes", ["gems_s", "gems_m", "gems_l", "double", "jackpot", "shield", "steal", "swap", "trap"].every((k) => kindsSeen.has(k)), [...kindsSeen].join(","));
  eq("at most one crate that takes among the three", maxSharpInThree, 1);
  ok("at most two crates that take in a whole game, even for a crew that always picks them", sharpPicked <= 2, String(sharpPicked));

  const gentleKinds = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    let s = R.arrive(R.begin(R.start(cfg({ seed, plan: mid, gates: 14 }))));
    while (s.phase === "gate" && !s.current.boss) {
      s = R.proceed(R.answer(s, { ok: true }));
      if (s.phase !== "crate") break;
      s.crates.forEach((k) => gentleKinds.add(k));
      s = R.arrive(R.proceed(R.pick(s, 0)));
    }
  }
  eq("under ten the crates only give", [...gentleKinds].sort(), ["double", "gems_l", "gems_m", "gems_s", "jackpot"]);

  // a shield stops a steal
  let s = R.arrive(R.begin(R.start(cfg())));
  s = R.proceed(R.answer(s, { ok: true }));
  s = { ...s, crates: ["steal", "gems_s", "gems_s"], crews: s.crews.map((c) => (c.id === 1 ? { ...c, gems: 500, shield: true } : c)) };
  const p = R.pick(s, 0);
  eq("a shield blocks the steal and is used up", [p.prize.blocked, p.crews[1].gems, p.crews[1].shield, p.prize.amount], [true, 500, false, 0]);
  const s2 = { ...s, crews: s.crews.map((c) => (c.id === 1 ? { ...c, shield: false } : c)) };
  const p2 = R.pick(s2, 0);
  eq("a steal takes a tenth of the richest other crew", [p2.crews[1].gems, p2.prize.amount], [450, 50]);
  const s3 = { ...s2, crates: ["swap", "gems_s", "gems_s"] };
  const p3 = R.pick(s3, 0);
  ok("a swap trades places with the crew just ahead, no further", p3.crews[0].gems === 500 && p3.crews[1].gems === s2.crews[0].gems);
  const s4 = { ...s2, crates: ["double", "gems_s", "gems_s"] };
  eq("double pays the gate's own gems again, not the whole total", R.pick(s4, 0).prize.amount, s2.last.gems);
}

console.log("crew run: a whole game");
{
  const shares = [];
  for (const [plan, name] of [[young, "first words"], [mid, "sentences"], [older, "fluent"], [top, "open talk"]]) {
    for (let seed = 1; seed <= 25; seed++) {
      let rnd = J.rng(seed * 7);
      let s = R.begin(R.start(cfg({ seed, plan, crews: 1 + (seed % 4), gates: 6 + (seed % 9) })));
      let steps = 0, sawBoss = false, sawShout = false;
      const turnsAtFullCrew = [];
      while (s.phase !== "podium" && steps++ < 600) {
        if (s.phase === "ride") s = R.arrive(s);
        else if (s.phase === "gate") { sawBoss = sawBoss || s.current.boss; s = rnd() < 0.08 ? R.skip(s) : R.answer(s, { ok: rnd() < 0.72 }); }
        else if (s.phase === "echo") { if (s.last.fullCrew) turnsAtFullCrew.push(s.crews[s.last.crew].riders.every((r) => r.turns > 0)); s = R.proceed(s); }
        else if (s.phase === "crate") s = R.pick(s, Math.floor(rnd() * 3));
        else if (s.phase === "prize") s = R.proceed(s);
        else if (s.phase === "shout") { sawShout = true; s = R.shouted(s); }
      }
      if (s.phase !== "podium" || !sawBoss || !sawShout || s.crews.some((c) => c.gems < 0) || turnsAtFullCrew.some((t) => !t)) {
        ok(`a whole game ends on the podium after the fight and the shout (${name}, seed ${seed})`, false, `${s.phase} boss ${sawBoss} shout ${sawShout}`);
      }
      const sum = R.summary(s);
      if (sum.right > sum.asked || sum.riders.some((r) => r.right > r.turns * 2)) ok(`the summary adds up (${name}, seed ${seed})`, false, JSON.stringify(sum).slice(0, 200));
      shares.push(R.crateShare(s));
      const st = R.standings(s);
      if (st[0].place !== 1 || st.some((x, i) => i > 0 && x.crew.gems > st[i - 1].crew.gems)) ok(`standings are in order (${name}, seed ${seed})`, false);
    }
  }
  ok("a hundred whole games, four bands, one to four crews: every one ends on the podium, after the fight and the shout", true);
  const avg = shares.reduce((a, b) => a + b, 0) / shares.length;
  ok("crates stay small beside the answers: about a quarter of all gems or less on average", avg <= 0.27, avg.toFixed(3));

  // every crew hits the Hush for the same (research review, 11 Dec 2026: no double for the crew behind)
  let s = R.start(cfg({ gates: 2, questions: SET.slice(0, 6) }));
  s = R.begin(s);
  while (!(s.phase === "gate" && s.current.boss)) {
    if (s.phase === "ride") s = R.arrive(s);
    else if (s.phase === "gate") s = R.answer(s, { ok: s.current.crew === 0 });
    else if (s.phase === "echo" || s.phase === "prize") s = R.proceed(s);
    else if (s.phase === "crate") s = R.pick(s, 0);
  }
  ok("the fight starts after the last gate, with the Hush at full strength", s.boss.hp === s.boss.max && s.boss.hp === 3);
  const fighter = s.current.crew;
  const g0 = s.crews[fighter].gems;
  s = R.answer(s, { ok: true });
  eq("a hit takes one off the Hush, the same for every crew, behind or not", [s.boss.hp, s.crews[fighter].gems - g0], [2, R.GEMS.bossHit]);
  eq("no crate in the fight", R.proceed(s).phase, "ride");
  ok("the two crews are tied or ordered on the standings, equal gems share a place", R.standings({ ...s, crews: s.crews.map((c) => ({ ...c, gems: 100 })) }).every((x) => x.place === 1));
}

console.log("one question, one price, in every game");
{
  const q = { level: 2 };
  eq("gems: first try, second try, said together, a miss", [C.gemsFor(q, { ok: true, tryNo: 1, together: false }), C.gemsFor(q, { ok: true, tryNo: 2, together: false }), C.gemsFor(q, { ok: true, tryNo: 2, together: true }), C.gemsFor(q, { ok: false, tryNo: 1, together: false })], [200, 100, C.GEMS.together, 0]);
  eq("a run of right answers adds a little, up to a cap; speed is not in the sum at all", [C.gemsFor(q, { ok: true, tryNo: 1, together: false }, 3), C.gemsFor(q, { ok: true, tryNo: 1, together: false }, 50)], [230, 250]);
  ok("Crew Run and the other games share the same crews and numbers", R.CREW_LOOKS === undefined ? false : JSON.stringify(R.CREW_LOOKS) === JSON.stringify(C.CREW_LOOKS) && JSON.stringify(R.GEMS) === JSON.stringify(C.GEMS));
  // ask.ts: the question rules a mode mounts through QuestionGate
  const plan = L.planFor(2, 0);
  const set = S.readRows([["Question", "Type", "Correct answer", "Option A", "Option B", "Option C", "Explanation"], ["Pick one", "Choose", "b", "a", "b", "c", "Because."], ["Say it", "Say it", "It is a cat.", "", "", "", "Because."]]).questions;
  const ask = A.openAsk(set[0], plan, "question", set, () => 0.5, false);
  eq("a question opens on its first try, answered its own way", [ask.tryNo, ask.way.by, ask.together, ask.struck], [1, "tap", false, []]);
  const more = A.afterMiss(ask, plan, { ok: false, by: "tap", picked: "a" }, () => 0.5);
  eq("a miss: one more try, and the wrong option tapped is gone", [more, ask.tryNo, ask.struck], [true, 2, ["a"]]);
  const again = A.afterMiss(ask, plan, { ok: false, by: "tap", picked: "c" }, () => 0.5);
  ok("a second miss: the class says it together where the plan has that, or the question is over", plan.rescue ? again && ask.together : !again, JSON.stringify({ again, together: ask.together, rescue: plan.rescue }));
  ok("after 'together' nothing goes on", A.afterMiss(ask, plan, { ok: false }, () => 0.5) === false || !plan.rescue);
}

console.log("the sample sets");
for (const set of X.SAMPLE_SETS) {
  const again = S.readRows(S.toRows(set.questions));
  ok(`"${set.title}" reads through the sheet reader with nothing wrong`, again.problems.length === 0 && again.questions.length === set.questions.length, JSON.stringify(again.problems.slice(0, 2)));
  ok(`"${set.title}" has an explanation on every question with an answer, 20 words or fewer`, set.questions.every((q) => q.type === "talk" || q.type === "act" || (q.explain && q.explain.split(" ").length <= 20)));
}

console.log("the looks of the city");
{
  const K = await bundle("src/lib/arcade/looks.ts", "arcade-looks");
  const unit = (c) => Array.isArray(c) && c.length === 3 && c.every((v) => v >= 0 && v <= 1.5);
  ok("city looks, each with its own id and name", K.LOOKS.length >= 4 && new Set(K.LOOKS.map((l) => l.id)).size === K.LOOKS.length && new Set(K.LOOKS.map((l) => l.name)).size === K.LOOKS.length);
  ok("every look paints the whole city: buildings, signs, road, and a sky for the silent city and for the city awake", K.LOOKS.every((l) =>
    l.palette.length >= 6 && l.neon.length >= 4 && unit(l.road) && unit(l.glow) && [l.night, l.day].every((s) => [s.top, s.mid, s.horizon, s.fog].every(unit))));
  ok("the city awake is brighter than the city the Hush holds", K.LOOKS.every((l) => l.day.mid.reduce((a, b) => a + b) > l.night.mid.reduce((a, b) => a + b)));
  eq("an unknown look falls back to the first", [K.lookOf("nowhere").id, K.lookOf().id, K.lookOf("frost").id], [K.LOOKS[0].id, K.LOOKS[0].id, "frost"]);
  eq("a look the teacher picks is the look that plays", K.LOOKS.map((l) => K.chooseLook(l.id, l.id, 0.5).id), K.LOOKS.map((l) => l.id));
  ok("'a different one each game' never repeats the last game's look, and reaches every other", K.LOOKS.every((last) => {
    const got = new Set();
    for (let i = 0; i < 40; i++) got.add(K.chooseLook("surprise", last.id, i / 40).id);
    return !got.has(last.id) && got.size === K.LOOKS.length - 1;
  }));
  ok("with no last game any look may come", new Set(Array.from({ length: 40 }, (_, i) => K.chooseLook(undefined, null, i / 40).id)).size === K.LOOKS.length);
  ok("the look file is plain data: the Games page lists the looks without loading the 3D city", !/^import /m.test(readFileSync(resolve(repo, "src/lib/arcade/looks.ts"), "utf8")));
  for (const id of ["crew_run", "lane_dash", "boom_shot"]) {
    ok(`${id} plays in the city, so the teacher may pick its look`, /looks: true/.test(readFileSync(resolve(repo, `src/components/arcade/modes/${id}.mode.ts`), "utf8")));
  }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
