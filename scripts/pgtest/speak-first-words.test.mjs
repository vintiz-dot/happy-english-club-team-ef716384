// Speaking games for the youngest classes (owner, 11 Dec 2026: "Use common first words" for Stars, Stars 2 and
// Mars, whose books have no lesson decks in the app). Picture and say: a REAL photo, a question said aloud, the
// child's voice.
//   content/speakWords/firstWords.ts   the words, in themes
//   content/speakWords/photos.ts       the photos only these words have
//   lib/speakGames/wordSets.ts         the tasks made from them
// Drives the real files: every word must have its photo file and its credit, and a whole game must be playable
// from any theme, so a word added without a photo fails here, not in front of a five-year-old.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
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
const W = await bundle("src/lib/speakGames/wordSets.ts", "sfw-sets");
const { FIRST_WORDS } = await bundle("src/content/speakWords/firstWords.ts", "sfw-words");
const { FIRST_PHOTOS } = await bundle("src/content/speakWords/photos.ts", "sfw-photos");
const { PICTURES } = await bundle("src/lib/lessonDecks/pictures.ts", "sfw-pictures");
const H = await bundle("src/lib/speakGames/hear.ts", "sfw-hear");
const G = await bundle("src/lib/speakGames/games.ts", "sfw-games");
const L = await bundle("src/lib/speakGames/ladder.ts", "sfw-ladder");
const S = await bundle("src/lib/speakGames/showdown.ts", "sfw-showdown");
const V = await bundle("src/lib/speakGames/level.ts", "sfw-level");

const ALL = { ...PICTURES, ...FIRST_PHOTOS };
const words = FIRST_WORDS.flatMap((s) => s.words.map((w) => ({ ...w, unit: s.unit })));

console.log("first words: which classes play from them");
{
  // the three classes' labels and ages as they are in the live database (10 Dec 2026)
  const stars = V.classLevel("Oxford phonics", "4-6"), stars2 = V.classLevel("Oxford Phonics", "5-7"), mars = V.classLevel("Look 1", "5 - 6");
  eq("Stars, Stars 2 and Mars are levels 0, 0 and 1", [stars, stars2, mars], [0, 0, 1]);
  ok("with no decks, all three play from the first words", [stars, stars2, mars].every((l) => W.usesFirstWords(0, l)));
  ok("a class that has decks never does, however young", !W.usesFirstWords(12, 0) && !W.usesFirstWords(1, 1));
  ok("an older class with no decks does not either (it waits for its own slides)", !W.usesFirstWords(0, 2) && !W.usesFirstWords(0, V.classLevel("Oxford Discover 1", "6-8")) && !W.usesFirstWords(0, V.classLevel("IELTS Year 1", "13-16")));
  ok("these classes have every task said aloud", [stars, stars2, mars].every((l) => V.readsAloud(l)));
}

console.log("first words: the content");
{
  eq("themes are numbered 1 upwards, in order", FIRST_WORDS.map((s) => s.unit), FIRST_WORDS.map((_, i) => i + 1));
  ok("at least ten themes and a hundred words", FIRST_WORDS.length >= 10 && words.length >= 100, `${FIRST_WORDS.length} themes, ${words.length} words`);
  ok("every theme has a title of its own and a question", new Set(FIRST_WORDS.map((s) => s.title)).size === FIRST_WORDS.length && FIRST_WORDS.every((s) => /\?$/.test(s.ask)));
  const small = FIRST_WORDS.filter((s) => s.words.length < 5).map((s) => s.title);
  ok("every theme has at least five words", small.length === 0, small.join(", "));
  const seen = new Map(), twice = [];
  for (const w of words) { const k = w.word.toLowerCase(); if (seen.has(k)) twice.push(k); seen.set(k, w.unit); }
  ok("no word is in two themes", twice.length === 0, twice.join(", "));
  const bad = words.filter((w) => !/^[A-Z][^.!?]*\.$/.test(w.say) || !H.saidPhrase(w.say, w.word)).map((w) => w.word);
  ok("every sentence is one sentence with the word in it", bad.length === 0, bad.join(", "));
  const plural = words.filter((w) => /^They are /.test(w.say) !== ((w.ask ?? "") === "What are they?")).map((w) => w.word);
  ok("'They are ...' is asked with 'What are they?', and only then", plural.length === 0, plural.join(", "));
  const src = read("src/content/speakWords/firstWords.ts") + read("src/content/speakWords/photos.ts");
  ok("no emoji or drawing stands in for a photo", !/\p{Extended_Pictographic}/u.test(src) && Object.values(FIRST_PHOTOS).every((n) => /\.jpg$/.test(n)));
  ok("a common word a child says anyway is never a sound-alike", words.every((w) => !(w.accept ?? []).some((a) => ["i", "a", "the", "it", "no", "yes", "and", "to", "you"].includes(a.toLowerCase()))));
}

console.log("first words: every word has a real photo with its credit");
{
  const none = words.filter((w) => !W.photoFor(w, ALL)).map((w) => w.word);
  ok("every word has a photo", none.length === 0, none.join(", "));
  const files = [...new Set(words.map((w) => W.photoFor(w, ALL)).filter(Boolean))];
  const missing = files.filter((n) => !existsSync(resolve(repo, "public/deck-photos", n)));
  ok(`every photo is a file in public/deck-photos (${files.length} files)`, missing.length === 0, missing.slice(0, 5).join(", "));
  const credits = JSON.parse(read("public/deck-photos/credits.json"));
  const credited = new Set(Object.values(credits).map((c) => c.photo));
  const uncredited = files.filter((n) => !credited.has(n) && !/^color-[a-z]+\.svg$/.test(n));
  ok("every photo has its author and licence in credits.json", uncredited.length === 0, uncredited.slice(0, 5).join(", "));
  const page = read("public/deck-photos/credits.html");
  ok("and is on the credits page", Object.values(FIRST_PHOTOS).every((n) => page.includes(`src="${n}"`)));
  const clash = Object.keys(FIRST_PHOTOS).filter((k) => k in PICTURES);
  ok("the first words' own photos take no word from the lesson decks' list", clash.length === 0, clash.join(", "));
  const names = Object.values(FIRST_PHOTOS).filter((n) => Object.values(PICTURES).includes(n));
  ok("and no file of theirs", names.length === 0, names.join(", "));
  const unused = Object.keys(FIRST_PHOTOS).filter((k) => !words.some((w) => (w.photo ?? w.word).toLowerCase() === k));
  ok("every photo in photos.ts is used by a word", unused.length === 0, unused.join(", "));
  const wrongKey = words.filter((w) => w.photo && !(w.photo in ALL)).map((w) => w.word);
  ok("a word that names another photo names one that exists", wrongKey.length === 0, wrongKey.join(", "));
  const request = JSON.parse(read("scripts/deck-pictures/request.json"));
  ok("the request file is left ready to add to (final, every photo's Commons file, no search left over)", request.mode === "final" && !request.search && !request.words && Object.keys(FIRST_PHOTOS).every((k) => request.chosen[k] === credits[k]?.file));
  ok("the contact sheets were not committed", !existsSync(resolve(repo, "scripts/deck-pictures/review")));
}

console.log("first words: the tasks");
const bank = W.firstWordsBank(FIRST_WORDS, ALL);
{
  eq("two tasks a word: name it, then say the sentence", [bank.length, bank.filter((b) => b.kind === "name").length, bank.filter((b) => b.kind === "echo").length], [words.length * 2, words.length, words.length]);
  ok("every task's id is its own and starts with its theme", new Set(bank.map((b) => b.id)).size === bank.length && bank.every((b) => b.id.startsWith(`${W.setDeckId(b.unit)}:`) && b.deckId === W.setDeckId(b.unit)));
  ok("every task has its photo, a time to answer and the first rung", bank.every((b) => /\.(jpg|svg)$/.test(b.picture) && b.seconds >= 9 && b.seconds <= 14 && b.rung === 1));
  ok("every task is easy enough for a child who has just started (level 18 to 44)", bank.every((b) => b.level >= 18 && b.level <= 44), `${Math.min(...bank.map((b) => b.level))} to ${Math.max(...bank.map((b) => b.level))}`);
  ok("naming is easier than saying the sentence", words.every((w) => { const [n, e] = bank.filter((b) => b.picture === W.photoFor(w, ALL) && b.unit === w.unit); return n.kind === "name" && e.kind === "echo" && n.level < e.level; }));
  const cat = bank.find((b) => b.kind === "name" && b.say === "cat"), catSay = bank.find((b) => b.kind === "echo" && b.say === "It's a cat.");
  eq("the cat: the question on screen, the word wanted, the photo", [cat.show, cat.say, cat.picture, catSay.show], ["What is it?", "cat", ALL.cat, "It's a cat."]);
  const said = (item, text) => H.judge(G.taskOf(item), { text }).ok;
  ok("'cat', 'a cat', 'cats' and 'it's a cat' all name it", ["cat", "a cat", "cats", "It's a cat", "um, it is a cat"].every((t) => said(cat, t)));
  ok("'dog', 'hat' and silence do not", !said(cat, "dog") && !said(cat, "a hat") && !said(cat, "um") && !said(cat, ""));
  ok("the sentence said back is right; half of it is not", said(catSay, "it's a cat") && said(catSay, "it is a cat") && !said(catSay, "a dog"));
  const bike = bank.find((b) => b.kind === "name" && b.say === "bicycle"), dogs = bank.find((b) => b.kind === "name" && b.say === "dogs");
  ok("'bike' is right for the bicycle", said(bike, "a bike") && said(bike, "bicycle"));
  eq("two dogs in the photo: 'What are they?', and 'dog' or 'dogs' both name them", [dogs.show, said(dogs, "dogs"), said(dogs, "a dog"), bank.find((b) => b.say === "They are dogs.")?.kind], ["What are they?", true, true, "echo"]);
  const red = bank.find((b) => b.kind === "name" && b.say === "red");
  eq("a color is asked as a color, on its swatch", [red.show, red.picture, said(red, "it's red"), said(red, "blue")], ["What color is it?", "color-red.svg", true, false]);
  ok("the listening is given the wanted words for a photo, and may stop as soon as they are said", G.phrasesFor(bike).includes("bike") && G.enoughFor(cat, "a cat") && !G.enoughFor(cat, "a"));
  ok("the screen says the question aloud, and the sentence to say back", G.readAloudText(cat) === "What is it?" && G.readAloudText(catSay) === "It's a cat.");
  eq("a word with no photo makes no task at all", W.wordSetBank({ unit: 1, title: "t", ask: "What is it?", words: [{ word: "unicorn", say: "It's a unicorn." }, { word: "cat", say: "It's a cat." }] }, ALL).map((b) => b.say), ["cat", "It's a cat."]);
  eq("a word given twice makes its tasks once", W.wordSetBank({ unit: 1, title: "t", ask: "What is it?", words: [{ word: "cat", say: "It's a cat." }, { word: "Cat", say: "It's a cat." }] }, ALL).length, 2);
}

console.log("first words: a whole game from any theme");
{
  const numbers = FIRST_WORDS.map((s) => s.unit);
  let short = [], boards = [], sprint = [];
  for (const focus of numbers) {
    const inPlay = G.unitsInPlay(numbers, focus);
    const b = W.firstWordsBank(FIRST_WORDS.filter((s) => inPlay.includes(s.unit)), ALL);
    const round = L.pickRound(b, { count: G.TREASURE_TASKS, skill: L.START_SKILL, mastery: {}, focusUnit: focus, seed: 7 + focus, now: new Date("2026-12-11T03:00:00Z") });
    if (round.length !== G.TREASURE_TASKS || new Set(round.map((r) => r.id)).size !== round.length) short.push(focus);
    if (S.makeBoard(b, { skill: L.START_SKILL, focusUnit: focus, seed: focus, now: new Date("2026-12-11T03:00:00Z") }).length !== S.BOARD_SQUARES) boards.push(focus);
    if (b.filter((i) => G.SPRINT_KINDS.includes(i.kind)).length < G.SPRINT_BATCH) sprint.push(focus);
  }
  ok("Treasure Talk has ten different tasks whichever theme is chosen", short.length === 0, `themes ${short.join(", ")}`);
  ok("Team Showdown has a full board whichever theme is chosen", boards.length === 0, `themes ${boards.join(", ")}`);
  ok("Speak Sprint has a full first batch whichever theme is chosen", sprint.length === 0, `themes ${sprint.join(", ")}`);
  const progress = L.unitProgress(bank, {});
  eq("the home screen's progress has a line for every theme", progress.map((p) => p.unit), numbers);
}

console.log("first words: the screens");
{
  const hook = read("src/lib/speakGames/useClassBank.ts"), home = read("src/components/speakGames/SpeakGames.tsx");
  const teacher = read("src/pages/TeacherSpeakGames.tsx"), preview = read("src/pages/GamesPreview.tsx"), copy = read("src/lib/speakGames/copy.ts");
  ok("the class's bank falls back to the first words only through the one rule", /usesFirstWords\(units\.length, level\)/.test(hook) && /firstWords: true/.test(hook) && /firstWords: false/.test(hook));
  ok("it uses both photo lists, the first words' own winning", /\{ \.\.\.PICTURES, \.\.\.FIRST_PHOTOS \}/.test(hook));
  ok("the lesson decks' photo list does not import the first words' photos", !/speakWords/.test(read("src/lib/lessonDecks/pictures.ts")));
  ok("Teach Pip is not offered to a first-words class (it has no big idea to ask about)", /pipHome\.data\?\.enabled && !book\.firstWords/.test(home));
  ok("the teacher is told the words are everyday ones, not from the class's book", /book\.firstWords && .*firstWords\.teacher/.test(teacher) && /not taken from the class's book/.test(copy));
  ok("the old 'picture-and-say games are next' promise is gone", !/are next/.test(copy));
  ok("the no-sign-in preview has the first words", /first: \{ book: null, label: "Look 1", ages: "5-6"/.test(preview));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
