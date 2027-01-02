// Speaking games (owner, 10 Dec 2026): the pure rules behind them.
//   hear.ts    what the device heard against what the child was asked to say
//   bank.ts    the tasks a class can be asked, lifted from its own lesson decks
//   ladder.ts  each child's level and the "missed ones come back" boxes
// Drives the real files; the bank is built from EVERY unit in src/content/lessonDecks, so a deck that breaks a
// game fails here, not in front of a child.
import { readdirSync, statSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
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
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const H = await bundle("src/lib/speakGames/hear.ts", "sg-hear");
const B = await bundle("src/lib/speakGames/bank.ts", "sg-bank");
const L = await bundle("src/lib/speakGames/ladder.ts", "sg-ladder");
const { PICTURES, UNIT_PICTURES, picturesOf, unitKey } = await bundle("src/lib/lessonDecks/pictures.ts", "sg-pictures");
// As the app builds a class's bank (useClassBank.ts): each unit's words get the photo of the meaning that unit teaches.
const unitPictures = (u) => picturesOf(unitKey(u));
const PHOTO_FILES = new Set([...Object.values(PICTURES), ...Object.values(UNIT_PICTURES).flatMap((m) => Object.values(m)).filter(Boolean)]);

console.log("hear: one spelling for both sides");
eq("contractions are opened", H.normalise("It's cold. I'm happy, and they don't know!"), "it is cold i am happy and they do not know");
eq("can't and won't", H.normalise("I can't swim and I won't try"), "i can not swim and i will not try");
eq("digits are words", H.normalise("I have 3 cats and 21 fish"), "i have three cats and twenty one fish");
eq("a noun's 's is kept as one word", H.normalise("My mother's bag"), "my mothers bag");
eq("letters with marks are plain letters, never holes", [H.normalise("Hà Nội"), H.normalise("Đà Nẵng is a café town")], ["ha noi", "da nang is a cafe town"]);
eq("a number in groups is one number, however it is heard", ["20,000 people", "20.000 people", "20000 people", "twenty thousand people"].map((x) => H.normalise(x)), Array(4).fill("twenty thousand people"));
eq("other long numbers and decimals stay as they are written, the same on both sides", ["1,990", "1990", "3.5"].map((x) => H.normalise(x)), ["1990", "1990", "three five"]);
eq("curly marks and dashes", H.normalise("He’s well—known"), "he is well known");
eq("thinking sounds are not words", H.spokenWords("um, the uh cat"), ["the", "cat"]);
eq("number words to 999", [H.numberWords(0), H.numberWords(15), H.numberWords(40), H.numberWords(305)], ["zero", "fifteen", "forty", "three hundred five"]);

console.log("hear: say it");
const echo = (say, text, clarity) => H.judge({ kind: "echo", say }, { text, clarity });
ok("said whole and clear: three stars", echo("My family is big, and I love it.", "my family is big and I love it", 92).stars === 3);
ok("said whole, a little unclear: two stars", echo("My family is big, and I love it.", "my family is big and i love it", 65).stars === 2);
ok("no clarity measured: whole is two stars", echo("This is my brother.", "this is my brother").stars === 2);
ok("the engine wrote the contraction: still right", echo("It is not hot in winter.", "It isn't hot in winter.").ok);
ok("one word in five may be missed in a long sentence", echo("The farmer has a cow and a duck.", "the farmer has cow and a duck").ok);
ok("half of it is not it", !echo("The farmer has a cow and a duck.", "the farmer has").ok);
eq("half of it is 'nearly', with the missing words marked", [echo("The farmer has a cow and a duck.", "the farmer has a").why, echo("The farmer has a cow.", "the farmer has a").marks.filter((m) => !m.heard).map((m) => m.word)], ["nearly", ["cow"]]);
ok("a short phrase needs every word", !echo("Stand up now", "stand up").ok && echo("Stand up now", "stand up now").ok);
ok("a small mishearing of a long word is forgiven", echo("I like the escalator.", "I like the escalater").ok);
ok("a different short word is not forgiven", !echo("I see a cat", "I see a cap").ok);
ok("silence", H.judge({ kind: "echo", say: "Hello" }, { text: "  " }).why === "silent" && H.judge({ kind: "echo", say: "Hello" }, { text: "um" }).why === "silent");
ok("something else entirely", echo("My family is big.", "I want to play football").why === "not-it");

console.log("hear: fix it (strict)");
const fix = (say, text, show) => H.judge({ kind: "fix", say, show }, { text });
ok("the right sentence", fix("Those are my friends.", "those are my friends").ok);
ok("the mistake said again is wrong", !fix("He likes apples.", "he like apples").ok);
ok("no one-letter mercy on the word that matters", !fix("She walked to school.", "she walks to school").ok);
ok("a missing small word is wrong", !fix("I ride a bicycle to school.", "I ride bicycle to school").ok);
ok("a contraction for the full form is right", fix("No, he doesn't.", "no he does not").ok);
ok("an extra wrong word is still the mistake", !fix("I'd rather eat at home.", "I'd rather to eat at home", "I'd rather to eat at home.").ok && fix("I'd rather eat at home.", "I would rather eat at home", "I'd rather to eat at home.").ok);
ok("reading out both versions is not a fix", !fix("He likes apples.", "he like apples no wait I think it is he likes apples").ok);

console.log("hear: name it, use it, answer it");
const name = (say, text, accept) => H.judge({ kind: "name", say, accept }, { text });
ok("the word alone", name("grandmother", "grandmother").ok);
ok("the word in a sentence", name("escalator", "it is an escalator").ok);
ok("the plural is the word", name("cat", "cats").ok);
ok("another word is not", !name("cat", "a dog").ok);
ok("a phrase must come in order", name("keep in touch with", "you keep in touch with friends").ok && !name("keep in touch with", "touch in keep").ok);
ok("either form of 'mother / mum'", name("mother", "mum", ["mum"]).ok);
const use = (text) => H.judge({ kind: "use", must: ["because"], minWords: 5 }, { text });
ok("a sentence with the word", use("I am happy because it is sunny").ok);
eq("without the word", use("I am happy today and it is sunny").why, "missing-word");
eq("the word alone is too short", use("because yes").why, "too-short");
ok("the word in another form counts", H.judge({ kind: "use", must: ["carry"], minWords: 4 }, { text: "she carries a big bag" }).ok);
const ans = (text) => H.judge({ kind: "answer", show: "Do you fly a kite?", minWords: 5 }, { text });
ok("a whole-sentence answer", ans("Yes I fly a kite in the park").ok);
eq("the question read back is not an answer", ans("do you fly a kite").why, "read-back");
eq("'yes' is too short", ans("yes I do").why, "too-short");
ok("a longer answer earns more stars", ans("Yes I fly a kite in the park with my father every weekend").stars > ans("Yes I fly a red kite").stars);
const talk = (n) => H.judge({ kind: "talk", minWords: 20 }, { text: Array.from({ length: n }, (_, i) => `word${i % 7}`).join(" ") });
eq("a long talk: stars by how much was said", [talk(10).ok, talk(20).stars, talk(30).stars, talk(45).stars], [false, 1, 2, 3]);

console.log("bank: what can be said, and what cannot");
ok("a plain sentence is sayable", B.sayable("This is my brother, and he is kind."));
ok("a blank, a roster slot, a stage direction or a choice is not", ![ "This is my ___.", "{s1} likes cats.", "(cards: mother)", "My family is small. / My family is big.", "Teacher: say it twice" ].some((t) => B.sayable(t)));
ok("a comma is not a fix a listener can hear", !B.audibleFix("If you don't hurry you will miss the bus.", "If you don't hurry, you will miss the bus."));
ok("nor a capital letter or an apostrophe", !B.audibleFix("whats he doing hes clapping", "What's he doing? He's clapping."));
ok("nor your for you're", !B.audibleFix("Your going to love it.", "You're going to love it."));
ok("a missing -s or a missing word can be heard", B.audibleFix("He like apples.", "He likes apples.") && B.audibleFix("I ride bicycle.", "I ride a bicycle.") && B.audibleFix("It nice.", "It's nice."));
ok("a clue that holds its own word is no clue", B.givesAway("a day with snow", ["snowy"]) && B.givesAway("short pants for warm days", ["shorts"]) && !B.givesAway("a woman who has a child", ["mother"]));
ok("a question about the child stands alone", B.standsAlone("Do you fly a kite?") && !B.standsAlone("Does Kiki have a ball?") && !B.standsAlone("What can you see in the picture?"));
eq("the class's size of task", [B.sizeFor(2).useWords, B.sizeFor(2).talkSeconds, B.sizeFor(6).answerWords, B.sizeFor(6).talkSeconds], [4, 30, 10, 60]);
ok("a photo is found for a word, with or without 'a'", B.pictureFor("Airplane", PICTURES) === "airplane.jpg" && B.pictureFor("an airplane", PICTURES) === "airplane.jpg" && B.pictureFor("justice", PICTURES) === undefined);

// The class level is the review quiz's (quiz-level.ts baseLevel), copied for the browser: the two must agree.
{
  const LV = await bundle("src/lib/speakGames/level.ts", "sg-level");
  const QL = await bundle("supabase/functions/_lib/quiz-level.ts", "sg-quiz-level");
  const books = ["Oxford phonics", "Oxford Phonics", "Look 1", "Look 3", "Oxford Discover 2nd edition, Level 1", "Oxford Discover 2nd edition, Level 2",
    "Oxford Discover 2nd edition, Level 3", "Oxford Discover 2nd edition, Level 6", "Reach Higher, Level 3", "Reach Higher 3A",
    "HEC IELTS Speaking & Listening, Year 1", "HEC IELTS Speaking & Listening, Year 2", "Something else", "", null];
  const ageSets = [null, "", "4-6", "5 - 6", "5-7", "7-9", "9-12", "11-14", "14-16", "8", "nine"];
  const differ = [];
  for (const b of books) for (const a of ageSets) if (LV.classLevel(b, a) !== QL.baseLevel(b, a).level) differ.push(`${b} / ${a}: ${LV.classLevel(b, a)} vs ${QL.baseLevel(b, a).level}`);
  ok("the class level is the review quiz's, for every book and age range", differ.length === 0, differ.slice(0, 4).join("; "));
  eq("the live classes: Stars 0, Mars 1, Venus 2, Sanrio 3, SKY 1 and Jupiter 4, Sun 6",
    [LV.classLevel("Oxford phonics", "4-6"), LV.classLevel("Look 1", "5 - 6"), LV.classLevel("Oxford Discover 2nd edition, Level 1", null), LV.classLevel("Oxford Discover 2nd edition, Level 2", "11-14"),
     LV.classLevel("Oxford Discover 2nd edition, Level 3", "9-12"), LV.classLevel("Reach Higher, Level 3", null), LV.classLevel("HEC IELTS Speaking & Listening, Year 1", null)], [0, 1, 2, 3, 4, 4, 6]);
  ok("the youngest classes are read to", LV.readsAloud(0) && LV.readsAloud(2) && !LV.readsAloud(3));
}

// Every unit, as the games will read it.
const contentDir = resolve(repo, "src/content/lessonDecks");
const files = readdirSync(contentDir).filter((f) => f.endsWith(".ts") && f !== "index.ts" && statSync(join(contentDir, f)).isFile());
const LEVEL = { "oxford-discover-2e:1": 2, "oxford-discover-2e:2": 3, "oxford-discover-2e:3": 4, "reach-higher:3": 4, "hec-ielts-sl:1": 6, "hec-ielts-sl:2": 7 };
const units = [];
for (const f of files) {
  const out = resolve(tmpdir(), `sg-unit-${f}.${process.pid}.mjs`);
  await build({ entryPoints: [join(contentDir, f)], bundle: true, format: "esm", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  for (const v of Object.values(await import(pathToFileURL(out).href))) if (v && typeof v === "object" && Array.isArray(v.decks)) units.push(v);
}
ok("every unit file loads", units.length >= files.length, `${units.length} units from ${files.length} files`);
const byBook = new Map();
let thin = [], bad = [], unfair = [], ids = new Set(), dup = 0, total = 0;
for (const u of units) {
  const key = `${u.curriculum}:${u.level}`;
  const items = B.unitBank(u, LEVEL[key] ?? 3, unitPictures);
  total += items.length;
  (byBook.get(key) ?? byBook.set(key, []).get(key)).push(u);
  const c = B.bankCounts(items);
  // A game needs something to warm up on, something to think about and something to stretch with, from every unit.
  if (items.length < 60 || c.name + c.echo < 20 || c.fix + c.recall < 3 || c.use + c.answer + c.join < 8 || c.talk < 1) thin.push(`${key} u${u.unit}: ${JSON.stringify(c)}`);
  for (const it of items) {
    if (ids.has(it.id)) dup++; ids.add(it.id);
    const texts = [it.show, it.say, it.hint, ...(it.accept ?? []), ...(it.must ?? [])].filter(Boolean).join(" | ");
    if (/\{s\d\}/.test(texts) || (it.say && /_{2,}/.test(it.say))) bad.push(`${it.id}: ${texts}`);
    if (!(it.level >= 0 && it.level <= 100) || !(it.seconds >= 5 && it.seconds <= 90) || ![1, 2, 3, 4].includes(it.rung)) bad.push(`${it.id}: level ${it.level}, ${it.seconds}s`);
    if (it.picture && !PHOTO_FILES.has(it.picture)) bad.push(`${it.id}: no such photo ${it.picture}`);
    // The task's own model answer must pass its own check, and the mistake on screen must not.
    if (it.say) {
      if (!H.judge(it, { text: it.say, clarity: 90 }).ok) unfair.push(`${it.id}: the right answer fails: ${it.say}`);
      if (it.kind === "fix" && H.judge(it, { text: it.show }).ok) unfair.push(`${it.id}: the mistake passes: ${it.show} -> ${it.say}`);
      if (it.kind === "name" && H.judge(it, { text: it.show }).ok) unfair.push(`${it.id}: the clue gives the word: ${it.show} -> ${it.say}`);
    }
    if (it.kind === "use" && !H.judge(it, { text: `I think that ${it.must[0]} is a very good word to know today` }).ok) unfair.push(`${it.id}: a sentence with the word fails: ${it.must[0]}`);
  }
}
ok("every unit has enough of each rung for a game", thin.length === 0, thin.slice(0, 5).join("; "));
ok("no task carries a roster slot, a blank to say, a bad level or a missing photo", bad.length === 0, bad.slice(0, 5).join("; "));
ok("every task is fair: its answer passes, its mistake and its clue do not", unfair.length === 0, `${unfair.length}: ${unfair.slice(0, 6).join("; ")}`);
ok("task ids are unique", dup === 0, `${dup} repeated`);
ok("the five books give thousands of tasks", total > 10000 && byBook.size >= 5, `${total} tasks in ${byBook.size} books`);
for (const [key, us] of byBook) {
  const whole = B.classBank(us, LEVEL[key] ?? 3, unitPictures);
  const said = whole.map((it) => `${it.kind}|${(it.say ?? it.show).toLowerCase()}`);
  ok(`${key}: a phrase taught in two units is one task`, new Set(said).size === said.length, `${said.length - new Set(said).size} repeated`);
}
// One word, two meanings (12 Dec 2026, pictures.ts UNIT_PICTURES): the photo is the one for the meaning the unit teaches, or none.
{
  const named = (curriculum, level, unit, word) => B.unitBank(units.find((u) => u.curriculum === curriculum && u.level === level && u.unit === unit), 3, unitPictures).find((it) => it.kind === "name" && it.say === word);
  eq("to watch is not a wristwatch, the crane is the bird, and a life cycle has no photo",
    [named("oxford-discover-2e", 1, 8, "watch")?.picture, named("oxford-discover-2e", 2, 18, "crane")?.picture, named("reach-higher", 3, 3, "cycle")?.picture ?? null, !!named("reach-higher", 3, 3, "cycle")],
    ["watch-look.jpg", "crane-bird.jpg", null, true]);
  ok("the plain list still serves code with no unit (the first words)", B.unitBank(units.find((u) => u.curriculum === "oxford-discover-2e" && u.level === 1 && u.unit === 8), 3, PICTURES).find((it) => it.kind === "name" && it.say === "watch")?.picture === "watch.jpg");
}

console.log("ladder: the child's level");
ok("an even task is a coin toss; an easy one is likely", Math.abs(L.chance(50, 50) - 0.5) < 1e-9 && L.chance(50, 25) > 0.9 && L.chance(50, 75) < 0.1);
ok("a hard task said right lifts more than an easy one", L.nextSkill(40, 70, true) - 40 > L.nextSkill(40, 15, true) - 40);
ok("an easy task missed drops more than a hard one", 40 - L.nextSkill(40, 15, false) > 40 - L.nextSkill(40, 70, false));
ok("the number stays on the scale", L.nextSkill(98, 10, true) <= 98 && L.nextSkill(5, 90, false) >= 5);
ok("tasks are aimed a little below the child, for three in four right", Math.abs(L.chance(50, L.aimLevel(50)) - 0.75) < 1e-9);
// A simulated child whose true level is 60 settles near 60 from the start number.
{
  const rnd = L.seeded(7); let s = L.START_SKILL;
  for (let i = 0; i < 300; i++) { const level = L.aimLevel(s) + (rnd() - 0.5) * 20; s = L.nextSkill(s, level, rnd() < L.chance(60, level)); }
  ok("a child at 60 is found near 60", Math.abs(s - 60) < 10, `ended at ${s}`);
}

console.log("ladder: missed ones come back");
const now = new Date("2026-12-10T12:00:00Z");
const m1 = L.nextMastery(undefined, true, now);
eq("first time right: box 1, due tomorrow", [m1.box, m1.due], [1, "2026-12-11T12:00:00.000Z"]);
const m3 = L.nextMastery(L.nextMastery(m1, true, now), true, now);
ok("three times right is mastered, and rests four days", L.isMastered(m3) && m3.due === "2026-12-14T12:00:00.000Z");
const back = L.nextMastery(m3, false, now);
eq("a miss sends it back to the start, due now", [back.box, back.due, back.tries, back.right], [0, now.toISOString(), 4, 3]);
ok("the top box is the last", L.nextMastery({ box: 5, tries: 9, right: 9, due: now.toISOString() }, true, now).box === 5);

const book = byBook.get("oxford-discover-2e:1").sort((a, b) => a.unit - b.unit);
const bank = B.classBank(book.slice(0, 4), 2, PICTURES);
const first = L.pickRound(bank, { count: 10, skill: L.START_SKILL, mastery: {}, now, focusUnit: 4, seed: 3 });
eq("a round is as long as asked, no task twice", [first.length, new Set(first.map((i) => i.id)).size], [10, 10]);
eq("the same seed gives the same round", L.pickRound(bank, { count: 10, skill: L.START_SKILL, mastery: {}, now, focusUnit: 4, seed: 3 }).map((i) => i.id), first.map((i) => i.id));
ok("the round climbs: rungs never go down", first.every((it, i) => i === 0 || it.rung >= first[i - 1].rung), first.map((i) => i.rung).join(""));
ok("no kind three times running", first.every((it, i) => i < 2 || !(it.kind === first[i - 1].kind && it.kind === first[i - 2].kind)), first.map((i) => i.kind).join(","));
ok("a first round already mixes warm up, think and stretch", new Set(first.map((i) => i.rung)).size >= 3, first.map((i) => i.kind).join(","));
{
  let focus = 0, n = 0;
  for (let seed = 1; seed <= 40; seed++) for (const it of L.pickRound(bank, { count: 10, skill: 40, mastery: {}, now, focusUnit: 4, seed })) { n++; if (it.unit === 4) focus++; }
  ok("the class's current unit leads, earlier units still appear", focus / n > 0.4 && focus / n < 0.9, `${Math.round((100 * focus) / n)}% from the current unit`);
  const lvl = (skill) => { let s = 0, k = 0; for (let seed = 1; seed <= 40; seed++) for (const it of L.pickRound(bank, { count: 10, skill, mastery: {}, now, seed })) { s += it.level; k++; } return s / k; };
  ok("a stronger child meets harder tasks", lvl(75) > lvl(25) + 10, `${lvl(25).toFixed(1)} vs ${lvl(75).toFixed(1)}`);
}
const missedId = bank.find((i) => i.kind === "fix").id, dueId = bank.find((i) => i.kind === "echo").id, restId = bank.find((i) => i.kind === "name").id;
const mastery = {
  [missedId]: { box: 0, tries: 2, right: 0, due: now.toISOString() },
  [dueId]: { box: 1, tries: 1, right: 1, due: "2026-12-09T00:00:00.000Z" },
  [restId]: { box: 2, tries: 2, right: 2, due: "2026-12-20T00:00:00.000Z" },
};
for (let seed = 1; seed <= 5; seed++) {
  const r = L.pickRound(bank, { count: 10, skill: 40, mastery, now, seed }).map((i) => i.id);
  ok(`seed ${seed}: the missed task and the due task are in the round, the resting one is not`, r.includes(missedId) && r.includes(dueId) && !r.includes(restId));
}
ok("only the kinds a game asks for", L.pickRound(bank, { count: 12, skill: 40, mastery: {}, now, kinds: ["name", "echo"], seed: 2 }).every((i) => i.kind === "name" || i.kind === "echo"));
ok("tasks already asked are skipped", L.pickRound(bank, { count: 10, skill: 40, mastery: {}, now, skip: new Set(first.map((i) => i.id)), seed: 3 }).every((i) => !first.some((f) => f.id === i.id)));
eq("an empty bank gives an empty round", L.pickRound([], { count: 5, skill: 40, mastery: {}, now }), []);

console.log("ladder: score and progress");
ok("more stars, a longer run and a quick answer all score more", L.scoreFor({ rung: 2 }, 3, 1) > L.scoreFor({ rung: 2 }, 1, 1) && L.scoreFor({ rung: 2 }, 2, 6) > L.scoreFor({ rung: 2 }, 2, 1) && L.scoreFor({ rung: 2 }, 2, 1, 8, 10) > L.scoreFor({ rung: 2 }, 2, 1, 0, 10));
eq("nothing for a miss; the run bonus stops at double", [L.scoreFor({ rung: 4 }, 0, 9), L.runMultiplier(50)], [0, 2]);
const prog = L.unitProgress(bank, mastery);
ok("progress counts tried and mastered tasks per unit", prog.length === 4 && prog.reduce((s, p) => s + p.tried, 0) === 3 && prog.reduce((s, p) => s + p.mastered, 0) === 0 && prog.every((p) => p.tasks > 50));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
