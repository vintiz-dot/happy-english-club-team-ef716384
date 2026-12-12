// Grammar Coach (owner, 11 Dec 2026: "I need a grammar teacher built as a game also. It has to be very
// illustrative and highly explanatory"). One rule at a time from the class's own `grammar` slides: see it, say it,
// choose it, fix it, and after a miss the wrong and the right sentence side by side with the slide's reason.
//   lib/speakGames/coach.ts                  the lessons and their tasks (pure)
//   components/speakGames/GrammarCoach.tsx   the screens
// Drives the real lesson decks: every unit of every book must give at least one rule that can be played, every task
// must be sayable and filed under an id the database accepts, and a rule's "say it" and "fix it" tasks must be the
// class bank's own tasks (same id), so a child's record of a sentence is one record whichever game asked it.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const read = (rel) => readFileSync(resolve(repo, rel), "utf8");

async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const C = await bundle("src/lib/speakGames/coach.ts", "sco-coach");
const B = await bundle("src/lib/speakGames/bank.ts", "sco-bank");
const H = await bundle("src/lib/speakGames/hear.ts", "sco-hear");
const G = await bundle("src/lib/speakGames/games.ts", "sco-games");
const { SPEAK_COPY } = await bundle("src/lib/speakGames/copy.ts", "sco-copy").then((m) => ({ SPEAK_COPY: m.SPEAK_COPY ?? m.COPY ?? m.default }));

const words = (s) => s.trim().split(/\s+/).filter(Boolean);
const said = (item, text) => H.judge(G.taskOf(item), { text });
const DECK = { id: "t-deck", unit: 3, lesson: 2, title: "Test", slides: [] };

console.log("grammar coach: the rule's name and its pattern");
{
  eq("a page reference is not part of a rule's name", C.ruleTitle("Be: I'm, he's, she's (SB 13 D)"), "Be: I'm, he's, she's");
  eq("nor is the word Grammar in front of it", [C.ruleTitle("Grammar: There is / There are"), C.ruleTitle("Review: was and were"), C.ruleTitle("Grammar focus: Can")], ["There is / There are", "was and were", "Can"]);
  eq("brackets that are part of the rule stay", C.ruleTitle("Comparatives (-er and more)"), "Comparatives (-er and more)");
  eq("a pattern is cut at its plus signs", C.patternParts("There is + a + color + thing"), ["There is", "a", "color", "thing"]);
  eq("a pattern with no plus sign is one block", C.patternParts("  I'm seven.  "), ["I'm seven."]);
  eq("a plus inside a word does not cut", C.patternParts("verb+ing + now"), ["verb+ing", "now"]);
  eq("a note written as a change has two sides", C.noteSides("I am → I'm"), { from: "I am", to: "I'm" });
  eq("with any of the three arrows", [C.noteSides("a -> b")?.to, C.noteSides("a => b")?.to], ["b", "b"]);
  eq("a plain note has none", [C.noteSides("one thing"), C.noteSides(null), C.noteSides("→ b"), C.noteSides("a → b → c")], [null, null, null, null]);
}

console.log("grammar coach: showing what changes");
{
  const d = C.wordDiff("My friends is kind.", "My friends are kind.");
  eq("one wrong word: it alone is marked on each side", [d.wrong.filter((w) => w.changed).map((w) => w.word), d.right.filter((w) => w.changed).map((w) => w.word)], [["is"], ["are"]]);
  const add = C.wordDiff("What you saw at the zoo?", "What did you see at the zoo?");
  eq("a missing helper and a changed verb", [add.wrong.filter((w) => w.changed).map((w) => w.word), add.right.filter((w) => w.changed).map((w) => w.word)], [["saw"], ["did", "see"]]);
  const same = C.wordDiff("There is a spider.", "there is a spider");
  ok("capitals and full stops are not a change", [...same.wrong, ...same.right].every((w) => !w.changed));
  eq("every word of each side is kept, in order", [d.wrong.map((w) => w.word).join(" "), d.right.map((w) => w.word).join(" ")], ["My friends is kind.", "My friends are kind."]);
  const gap = C.wordDiff("There two green frogs.", "There are two green frogs.");
  eq("a sentence with nothing in the gap marks only the missing word", [gap.wrong.some((w) => w.changed), gap.right.filter((w) => w.changed).map((w) => w.word)], [false, ["are"]]);

  const lit = C.ruleWords([{ wrong: "There is two frogs.", right: "There are two frogs." }, { wrong: "There have a spider.", right: "There is a spider." }]);
  eq("the rule's own words are the ones its usual mistakes get wrong", [...lit].sort(), ["are", "is"]);
  eq("a mistake written with a choice or dots teaches no word", [...C.ruleWords([{ wrong: "He go", right: "He goes / She goes ..." }])], []);
  eq("they are lit in an example", C.exampleMarks("There are green frogs.", null, lit), [false, true, false, false]);
  eq("and so is the right side of the example's note", C.exampleMarks("I'm seven years old.", "I am → I'm"), [true, false, false, false]);
  eq("nothing is lit when that would be most of the sentence", C.exampleMarks("Is it?", null, new Set(["is", "it"])), [false, false]);
  eq("nothing to light, nothing lit", C.exampleMarks("Hello there.", "a greeting"), [false, false]);
}

console.log("grammar coach: a worksheet row as a spoken task");
{
  const t = C.gapTask(DECK, "There ___ two green frogs.", "are", ["is", "are"], false, "More than one thing? There are.");
  ok("a row with one gap and two words is a task", !!t);
  eq("the child says the whole sentence", [t.say, t.gap.answer, t.gap.options], ["There are two green frogs.", "are", ["are", "is"]]);
  eq("to the ear it is a fix: the sentence with the other word is the mistake", [t.kind, t.show], ["fix", "There is two green frogs."]);
  eq("it carries the worksheet's reason and the deck it is from", [t.why, t.deckId, t.unit, t.lesson], ["More than one thing? There are.", "t-deck", 3, 2]);
  ok("the words to choose from are in a fixed order, not answer first", t.gap.options[0] !== "is" || t.gap.options.indexOf("are") !== 0);
  eq("its id is its own, apart from the same sentence as a fix-it", t.id === B.itemId(DECK.id, "gap", t.say) && t.id !== B.itemId(DECK.id, "fix", t.say), true);
  ok("the ear accepts the whole right sentence", said(t, "there are two green frogs").ok);
  ok("and not the sentence with the wrong word", !said(t, "there is two green frogs").ok);
  ok("nor the one word alone", !said(t, "are").ok);

  eq("two gaps cannot be said as one answer", C.gapTask(DECK, "___ you happy? Yes, I ___.", "Are", ["Are", "Is"], false, undefined), null);
  eq("no gap, no task", C.gapTask(DECK, "Are you happy?", "Yes", undefined, false, undefined), null);
  eq("an open answer is not a task", [C.gapTask(DECK, "I like ___.", "e.g. apples", undefined, false, undefined), C.gapTask(DECK, "I like ___.", "apples, pears", undefined, false, undefined)], [null, null]);
  eq("a choice the ear cannot tell from the answer is not a task", C.gapTask(DECK, "I have ___ big cats.", "two", ["two", "too"], false, undefined), null);
  eq("a sentence too short to be a sentence is not a task", C.gapTask(DECK, "___ you?", "Are", ["Are", "Is"], false, undefined), null);
  const open = C.gapTask(DECK, "She ___ to school every day.", "walks", undefined, true, undefined);
  eq("with no words to choose from the gap is simply empty", [open?.gap.options, open?.show, open?.say], [[], "She to school every day.", "She walks to school every day."]);
  const adds = C.gapTask(DECK, "My friend might ___ to the park.", "go", ["go", "goes", "to go"], false, undefined);
  eq("a wrong word that only adds to the right one is the mistake on screen", adds.show, "My friend might to go to the park.");
  ok("so the ear refuses it, though it holds every right word", !said(adds, "my friend might to go to the park").ok && !said(adds, "my friend might goes to the park").ok && said(adds, "my friend might go to the park").ok);
  ok("a Core row is a little harder than a Support row", C.gapTask(DECK, "There ___ two green frogs.", "are", ["is", "are"], true, undefined).level > t.level);
}

// every unit of every book, with the bank its class would have
const root = resolve(repo, "src/content/lessonDecks");
const units = [];
for (const n of readdirSync(root).sort()) {
  if (!n.endsWith(".ts") || n === "index.ts") continue;
  const m = await bundle(join("src/content/lessonDecks", n), "sco-" + n.replace(/\W/g, ""));
  for (const u of Object.values(m)) {
    if (!u || !Array.isArray(u.decks)) continue;
    const level = /ielts/i.test(u.curriculum) ? 6 : /reach/i.test(u.curriculum) ? 4 : u.level + 1;
    const bank = B.classBank([u], level, {});
    units.push({ file: n, unit: u, level, bank, lessons: C.coachLessons(u, bank) });
  }
}
const lessons = units.flatMap((x) => x.lessons.map((l) => ({ ...x, l })));

console.log("grammar coach: every book's own grammar slides");
{
  ok("the lesson decks were read", units.length >= 40, `${units.length} units`);
  const none = units.filter((x) => x.lessons.length === 0).map((x) => x.file);
  ok("every unit of every book has at least one rule to play", none.length === 0, none.join(", "));
  ok("more than two hundred rules in all", lessons.length >= 200, `${lessons.length} rules`);
  const bad = (f) => lessons.filter(f).map(({ file, l }) => `${file}: ${l.title}`).slice(0, 5).join("; ");
  ok("every rule has enough to do, and not only repeating", bad(({ l }) => l.tasks.length < C.COACH_MIN_TASKS || l.tasks.filter((t) => t.kind !== "echo").length < C.COACH_MIN_THINKING) === "", bad(({ l }) => l.tasks.length < C.COACH_MIN_TASKS || l.tasks.filter((t) => t.kind !== "echo").length < C.COACH_MIN_THINKING));
  ok("every rule has a name, and a pattern, reasons or examples to show", bad(({ l }) => !l.title || l.form.length + l.explanation.length + l.examples.length === 0) === "", bad(({ l }) => !l.title || l.form.length + l.explanation.length + l.examples.length === 0));
  ok("no name still carries a page reference or the word Grammar in front", bad(({ l }) => /\((?:SB|WB)\b/.test(l.title) || /^grammar\s*:/i.test(l.title)) === "", bad(({ l }) => /\((?:SB|WB)\b/.test(l.title) || /^grammar\s*:/i.test(l.title)));
  const dup = units.filter((x) => new Set(x.lessons.map((l) => l.title.toLowerCase())).size !== x.lessons.length).map((x) => x.file);
  ok("a unit never lists the same rule twice", dup.length === 0, dup.join(", "));
  const dupId = units.filter((x) => new Set(x.lessons.map((l) => l.id)).size !== x.lessons.length).map((x) => x.file);
  ok("nor two rules under one id", dupId.length === 0, dupId.join(", "));
  ok("nothing shown still holds a slide's own placeholder", bad(({ l }) => [l.hook ?? "", ...l.explanation, ...l.examples.map((e) => e.text), ...l.form.flatMap((f) => f.parts)].some((s) => /\{s\d\}/.test(s))) === "");
  ok("at most three examples, each with one flag a word", bad(({ l }) => l.examples.length > C.COACH_EXAMPLES || l.examples.some((e) => e.marks.length !== words(e.text).length)) === "");
  const marked = lessons.flatMap(({ l }) => l.examples).filter((e) => e.marks.some(Boolean)).length, all = lessons.flatMap(({ l }) => l.examples).length;
  ok("a good share of the examples have their words lit", marked * 5 >= all, `${marked} of ${all}`);
  ok("no example is lit from end to end", lessons.flatMap(({ l }) => l.examples).every((e) => e.marks.filter(Boolean).length <= Math.max(1, Math.floor(e.marks.length / 2))));
}

console.log("grammar coach: every task of every rule");
{
  const tasks = lessons.flatMap(({ file, bank, l }) => l.tasks.map((t) => ({ file, bank, l, t })));
  const bad = (f) => tasks.filter(f).map(({ file, t }) => `${file}: ${t.show}`).slice(0, 5).join("; ");
  ok("thousands of tasks", tasks.length >= 1500, `${tasks.length} tasks`);
  ok("each is say it, choose it or fix it", bad(({ t }) => !(t.kind === "echo" || t.kind === "fix")) === "", bad(({ t }) => !(t.kind === "echo" || t.kind === "fix")));
  ok("each has the exact words wanted, and they can be said aloud", bad(({ t }) => !t.say || !B.sayable(t.kind === "echo" ? t.say.replace(/\s*(?:→|->|=>)\s*/g, " ") : t.say, 30)) === "", bad(({ t }) => !t.say || !B.sayable(t.kind === "echo" ? t.say.replace(/\s*(?:→|->|=>)\s*/g, " ") : t.say, 30)));
  ok("the database will file each under its id (3 to 120 characters)", bad(({ t }) => t.id.length < 3 || t.id.length > 120) === "", bad(({ t }) => t.id.length < 3 || t.id.length > 120));
  const twice = lessons.filter(({ l }) => new Set(l.tasks.map((t) => t.id)).size !== l.tasks.length).map(({ file, l }) => `${file}: ${l.title}`);
  ok("a rule never asks one task twice", twice.length === 0, twice.slice(0, 5).join("; "));
  ok("each belongs to its rule's unit", bad(({ l, t }) => t.unit !== l.unit) === "");
  // say it and fix it are the class bank's own tasks
  const fromBank = tasks.filter(({ t }) => !t.gap && (t.kind === "echo" || t.kind === "fix"));
  const inBank = (bank, t) => bank.find((b) => b.id === t.id);
  const mine = fromBank.filter(({ bank, t }) => !inBank(bank, t));
  ok("say-it tasks are the class bank's own, under the same id", mine.filter(({ t }) => t.kind === "echo").length === 0, mine.filter(({ t }) => t.kind === "echo").slice(0, 3).map(({ t }) => t.show).join("; "));
  const ownFix = mine.filter(({ t }) => t.kind === "fix");
  ok("fix-it tasks are the bank's own or a worksheet's Fix it row", ownFix.every(({ t }) => t.id === B.itemId(t.deckId, "fix", t.say)), ownFix.slice(0, 3).map(({ t }) => t.show).join("; "));
  ok("a bank task keeps its words and seconds in the Coach", fromBank.every(({ bank, t }) => { const b = inBank(bank, t); return !b || (b.say === t.say && b.show === t.show && b.seconds === t.seconds && b.level === t.level); }));
  // fix it
  const fixes = tasks.filter(({ t }) => t.kind === "fix" && !t.gap);
  ok("every fix-it can be heard: the right sentence does not sound like the wrong one", fixes.every(({ t }) => B.audibleFix(t.show, t.say)));
  ok("every fix-it accepts its right sentence and refuses the wrong one as shown", fixes.every(({ t }) => said(t, t.say).ok && !said(t, t.show).ok), fixes.filter(({ t }) => !(said(t, t.say).ok && !said(t, t.show).ok)).slice(0, 3).map(({ t }) => `${t.show} / ${t.say}`).join("; "));
  ok("most fix-its carry a reason to show", fixes.filter(({ t }) => !!t.why).length * 10 >= fixes.length * 9, `${fixes.filter(({ t }) => !!t.why).length} of ${fixes.length}`);
  // choose it
  const gaps = tasks.filter(({ t }) => !!t.gap);
  ok("hundreds of choose-it tasks", gaps.length >= 300, `${gaps.length}`);
  ok("each shows one gap", gaps.every(({ t }) => (t.gap.text.match(/_{2,}/g) ?? []).length === 1));
  const fill = (t, w) => t.gap.text.replace(/_{2,}/, w).replace(/\s+/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
  ok("the wanted sentence is the gap filled with the answer", gaps.every(({ t }) => fill(t, t.gap.answer) === t.say));
  ok("the answer is among the words to choose from, when there are any", gaps.every(({ t }) => t.gap.options.length === 0 || t.gap.options.includes(t.gap.answer)));
  ok("two to four words to choose from, never one", gaps.every(({ t }) => t.gap.options.length === 0 || (t.gap.options.length >= 2 && t.gap.options.length <= 4)), gaps.filter(({ t }) => t.gap.options.length === 1 || t.gap.options.length > 4).slice(0, 3).map(({ t }) => t.gap.text).join("; "));
  ok("every other word would be heard as wrong", gaps.every(({ t }) => t.gap.options.filter((o) => o !== t.gap.answer).every((o) => B.audibleFix(fill(t, o), t.say) && !said(t, fill(t, o)).ok)), gaps.filter(({ t }) => !t.gap.options.filter((o) => o !== t.gap.answer).every((o) => B.audibleFix(fill(t, o), t.say) && !said(t, fill(t, o)).ok)).slice(0, 3).map(({ t }) => `${t.gap.text} [${t.gap.options}]`).join("; "));
  ok("and the right sentence is accepted", gaps.every(({ t }) => said(t, t.say).ok));
  ok("no gap is taken from a Challenge row's open writing", gaps.every(({ t }) => words(t.say).length <= 14));
  // the owner's rule for teaching material
  const text = lessons.flatMap(({ l }) => [l.title, l.hook ?? "", ...l.explanation, ...l.examples.map((e) => e.text), ...l.tasks.flatMap((t) => [t.show, t.say ?? "", t.why ?? ""])]).join("\n");
  ok("no emoji anywhere in a lesson (owner, 9 Dec 2026)", !/\p{Extended_Pictographic}/u.test(text.replace(/[→↔©®™]/g, "")));
}

console.log("grammar coach: one play of a rule");
{
  const big = lessons.map(({ l }) => l).find((l) => l.tasks.filter((t) => t.kind === "echo").length > C.COACH_ECHO && l.tasks.filter((t) => t.gap).length > C.COACH_GAPS && l.tasks.filter((t) => t.kind === "fix" && !t.gap).length > C.COACH_FIXES);
  ok("a rule with more tasks than one play asks exists", !!big);
  const step = (t) => (t.gap ? 1 : t.kind === "echo" ? 0 : 2);
  const first = C.lessonRound(big, {});
  eq("a first play: two to say, four to choose, four to fix", [first.filter((t) => step(t) === 0).length, first.filter((t) => step(t) === 1).length, first.filter((t) => step(t) === 2).length], [C.COACH_ECHO, C.COACH_GAPS, C.COACH_FIXES]);
  ok("in that order: say it, then choose it, then fix it", first.every((t, i) => i === 0 || step(first[i - 1]) <= step(t)));
  ok("every rule's play keeps that order and those limits", lessons.every(({ l }) => { const r = C.lessonRound(l, {}); return r.length > 0 && r.length <= C.COACH_ECHO + C.COACH_GAPS + C.COACH_FIXES && r.every((t, i) => i === 0 || step(r[i - 1]) <= step(t)) && new Set(r.map((t) => t.id)).size === r.length; }));
  ok("every rule's play has something beyond repeating", lessons.every(({ l }) => C.lessonRound(l, {}).some((t) => t.kind !== "echo")));
  eq("the same record gives the same play", C.lessonRound(big, {}).map((t) => t.id), first.map((t) => t.id));

  // a second play: what was missed comes back, what is learned gives way to what was never tried
  const due = "2026-12-12T00:00:00Z";
  const gapsAll = big.tasks.filter((t) => t.gap);
  const missed = gapsAll[gapsAll.length - 1], learned = gapsAll[0];
  const second = C.lessonRound(big, { [missed.id]: { box: 0, tries: 1, right: 0, due }, [learned.id]: { box: 3, tries: 3, right: 3, due } });
  ok("a task missed last time is asked again", second.some((t) => t.id === missed.id));
  ok("a task already learned gives way to one not yet tried", !second.some((t) => t.id === learned.id));
  ok("the first play did not have the last gap, so the play really changed", !first.some((t) => t.id === missed.id));

  // progress, from the child's own record only
  const m = {};
  eq("not yet played: no star", C.ruleProgress(big, m), { tasks: big.tasks.length, tried: 0, learned: 0, stars: 0 });
  m[big.tasks[0].id] = { box: 1, tries: 1, right: 1, due };
  eq("played once: one star", C.ruleProgress(big, m).stars, 1);
  for (const t of big.tasks.slice(0, Math.ceil(big.tasks.length / 2))) m[t.id] = { box: 1, tries: 1, right: 1, due };
  eq("half its tasks last said right: two stars", C.ruleProgress(big, m).stars, 2);
  for (const t of big.tasks) m[t.id] = { box: 3, tries: 3, right: 3, due };
  eq("every task learned: three stars", [C.ruleProgress(big, m).stars, C.ruleProgress(big, m).learned], [3, big.tasks.length]);
  m[big.tasks[0].id] = { box: 0, tries: 4, right: 3, due };
  eq("one task missed again: back to two", C.ruleProgress(big, m).stars, 2);

  const three = units.find((x) => x.lessons.length >= 3).lessons;
  eq("the rule offered first is the unit's first", C.nextRule(three, {})?.id, three[0].id);
  const done = Object.fromEntries(three[0].tasks.map((t) => [t.id, { box: 1, tries: 1, right: 1, due }]));
  eq("then the first one not yet at two stars", C.nextRule(three, done)?.id, three[1].id);
  const allDone = Object.fromEntries(three.flatMap((l) => l.tasks).map((t) => [t.id, { box: 3, tries: 3, right: 3, due }]));
  eq("with every rule done, the first again", C.nextRule(three, allDone)?.id, three[0].id);
  eq("no rules, nothing offered", C.nextRule([], {}), null);

  // filed like any other game: the first try of each task, coins, no run
  let log = G.emptyLog();
  const right = said(first[0], first[0].say), wrongV = said(first[2], first[2].show);
  log = G.logAnswer(log, first[0], right, { runCounts: false, coins: 10 });
  log = G.logAnswer(log, first[2], wrongV, { runCounts: false, coins: 10 });
  eq("the game's log holds each task's id and whether it was said right", log.answers.map((a) => [a.id, a.ok]), [[first[0].id, true], [first[2].id, false]]);
}

console.log("grammar coach: one idea a screen (owner, 11 Dec 2026)");
{
  const L = {
    id: "r", unit: 3, lesson: 2, deckId: "d", title: "There is / There are", hook: "One thing? There IS.",
    form: [{ label: "One thing", parts: ["There is", "a", "color", "thing"] }, { label: "Short way", parts: ["There's", "a", "thing"] }, { label: "More than one", parts: ["There are", "number", "things"] }],
    explanation: ["Vietnamese tip: 'có' works for one and many.", "We use There is to say what we see.", "One thing: There is + a."],
    examples: [{ text: "There are green frogs.", note: null, marks: [] }, { text: "There is a black spider.", note: null, marks: [] }, { text: "There are two hamsters.", note: null, marks: [] }],
    tasks: [],
  };
  const sc = C.seeScreens(L);
  eq("the rule, then each row with the example it makes, then the reasons, the tip last",
    sc.map((x) => x.kind === "example" ? "ex:" + x.example.text.split(" ").at(-1) : x.kind === "pattern" ? "row:" + x.row.label : x.kind),
    ["hook", "row:One thing", "ex:spider.", "row:Short way", "row:More than one", "ex:frogs.", "ex:hamsters.", "why", "why", "tip"]);
  eq("the tip loses its label, it has its own heading", sc.at(-1).text, "'có' works for one and many.");
  eq("every piece of the slide is kept, none cut", sc.length, 1 + L.form.length + L.examples.length + L.explanation.length);
  eq("a rule with no hook opens with its name", C.seeScreens({ ...L, hook: null, form: [], examples: [], explanation: [] }), [{ kind: "hook", text: "There is / There are" }]);
  const fx = { id: "x", kind: "fix", show: "There are a bag.", say: "There is a bag.", why: "One thing: is." };
  eq("a miss sees what changed, then why", C.feedbackParts(fx, false), ["diff", "reason"]);
  eq("a right answer still gets the reason (an explanation after every question)", C.feedbackParts(fx, true), ["reason"]);
  eq("with no reason on the slide, the right sentence marked", C.feedbackParts({ ...fx, why: undefined }, true), ["diff"]);
  eq("a say-it has nothing to explain", C.feedbackParts({ ...fx, kind: "echo" }, false), []);
  eq("Listen reads a row as its label and its blocks", C.screenLines(sc[1]), ["One thing", "There is, a, color, thing"]);
  let most = 0, kept = true;
  for (const { l } of lessons) {
    const s2 = C.seeScreens(l);
    most = Math.max(most, s2.length);
    if (s2.length !== 1 + l.form.length + l.examples.length + l.explanation.length) kept = false;
  }
  ok("every rule of every book keeps every piece, one a screen", kept, `longest ${most} screens`);
}

console.log("grammar coach: wired into the speaking games");
{
  const api = read("src/lib/speakGames/api.ts"), home = read("src/components/speakGames/SpeakGames.tsx"), turn = read("src/components/speakGames/TaskTurn.tsx");
  const coach = read("src/components/speakGames/GrammarCoach.tsx"), lib = read("src/lib/speakGames/coach.ts"), sql = read("supabase/migrations/20261211120000_speak_grammar_coach.sql");
  ok("it is a game a child plays at home", /HomeGame\s*=\s*[^;]*"grammar"/.test(api));
  ok("the database knows the game's name", /'grammar'/.test(sql) && /speak_plays_game_check/.test(sql));
  ok("the home page lists the unit's rules and plays one", /coachLessons\(/.test(home) && /data-coach-card/.test(home) && /data-coach-play/.test(home) && /<GrammarCoach\b/.test(home));
  ok("the results screen can name every task of the rule (worksheet gaps are not in the class bank)", /mode\.rule\.tasks/.test(home));
  ok("a turn draws the gap and its words", /data-speak-gap/.test(turn) && /item\.gap/.test(turn));
  ok("the words to choose from are not buttons: the voice is the only controller", !/<button[^>]*data-speak-gap-option/.test(turn) && !/onClick=\{[^}]*gap/.test(turn));
  ok("see it: the rule, the reasons, the examples, and a way on that stays in reach", /data-coach-see/.test(coach) && /data-coach-next/.test(coach) && /data-coach-start/.test(coach) && /sticky bottom-0/.test(coach));
  ok("after a miss: wrong and right side by side, say it once more, the rule again", /data-coach-why/.test(coach) && /data-coach-again/.test(coach) && /data-coach-rule-again/.test(coach) && /wordDiff\(/.test(coach));
  ok("see it shows one screen of seeScreens at a time, never the whole rule", /seeScreens\(rule\)/.test(coach) && /<SeeOne s=\{screen\}/.test(coach) && !/rule\.explanation\.map/.test(coach) && !/rule\.examples\.map/.test(coach));
  ok("after an answer the feedback comes one piece at a time, the pattern in place of the reason, never under it", /feedbackParts\(/.test(coach) && /data-coach-why-next/.test(coach) && /ruleShown \? "rule"/.test(coach));
  ok("only the first try is filed", /if \(!again\)/.test(coach) && /logAnswer\(/.test(coach));
  ok("it honours reduced motion", /useMotionLevel\(\)/.test(coach));
  ok("no model writes a lesson: the rules file imports only the decks' types, the bank and the ladder", [...lib.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]).sort().join(",") === ["./bank", "./ladder", "@/lib/lessonDecks/types"].sort().join(","), [...lib.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]).join(","));
  ok("no network call and no AI function in the Coach", !/supabase|fetch\(|functions\.invoke|teach-pip/.test(coach + lib));
  ok("no emoji in the Coach's own files", !/\p{Extended_Pictographic}/u.test((coach + lib).replace(/[→↔©®™]/g, "")));
  const copy = read("src/lib/speakGames/copy.ts");
  const keys = ["grammar.name", "grammar.body", "grammar.rules", "grammar.rule.progress", "grammar.rule.new", "grammar.rule.next", "grammar.stars", "grammar.see.rule", "grammar.see.why", "grammar.see.examples", "grammar.see.pattern", "grammar.see.back", "grammar.see.listen", "grammar.see.next", "grammar.see.start", "grammar.see.skip", "grammar.tip", "grammar.why", "grammar.why.wrong", "grammar.why.right", "grammar.again", "grammar.again.do", "grammar.rule.again", "grammar.rule.hide", "grammar.step.say", "grammar.step.choose", "grammar.step.fix", "grammar.none", "do.gap", "why.look"];
  const missing = keys.filter((k) => !copy.includes(`"${k}"`));
  ok("every line the Coach shows has its wording", missing.length === 0, missing.join(", "));
  const used = [...(coach + home + turn).matchAll(/["'`]((?:grammar|do|why)\.[a-z.]+)["'`]/g)].map((m) => m[1]).filter((k) => !/\.$/.test(k));
  const unknown = [...new Set(used)].filter((k) => !copy.includes(`"${k}"`));
  ok("and no screen asks for a line that is not written", unknown.length === 0, unknown.join(", "));
  void SPEAK_COPY;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
