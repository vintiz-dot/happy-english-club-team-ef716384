// Hushbreakers, Spell Vault: the word grid's rules (src/lib/arcade/spellVault.ts, owner 11 Dec 2026: "a grid maybe
// 6x7 where 6 means number of letters in the word and 7 = number of trials ... must use english and correct
// spelling"). Plays whole games with the real word list (public/arcade/words/english-3-10.txt). Holds: rows follow
// the word's length, only real words spelled right use a row, letters are lit fairly with repeated letters, the
// right word with its explanation ends every word, gems follow letters and words (never speed), crews take turns
// and are ranked, no child is.
import { readFileSync, existsSync } from "node:fs";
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
const V = await bundle("src/lib/arcade/spellVault.ts", "arcade-vault");
const W = await bundle("src/lib/arcade/words.ts", "arcade-vault-words");
const L = await bundle("src/lib/arcade/levels.ts", "arcade-vault-levels");
const X = await bundle("src/lib/arcade/sample.ts", "arcade-vault-sample");
const J = await bundle("src/lib/arcade/judge.ts", "arcade-vault-judge");

const listFile = resolve(repo, "public/arcade/words/english-3-10.txt");
const dict = W.wordSet(readFileSync(listFile, "utf8"));
const isWord = (w) => dict.has(w);
const kids = (n) => Array.from({ length: n }, (_, i) => ({ id: `k${i}`, name: `Child ${i}` }));
const q = (id, text, answer, o = {}) => ({ id, q: text, type: "say", answer, accept: [], options: [], explain: `Because ${answer}.`, picture: "", level: 2, seconds: null, keywords: [], by: null, ...o });

console.log("the word list");
{
  ok("the list is there and large", dict.size > 100000, String(dict.size));
  for (const w of ["cat", "school", "teacher", "elephant", "beautiful", "colour", "favourite", "giraffe", "umbrella", "because"]) ok(`knows ${w}`, isWord(w));
  for (const w of ["teh", "becuase", "elefant", "frend", "skool", "beautifull", "xqzt"]) ok(`refuses the misspelling ${w}`, !isWord(w));
  ok("every line is 3 to 10 lowercase letters", readFileSync(listFile, "utf8").split("\n").filter(Boolean).every((l) => /^[a-z]{3,10}$/.test(l)));
  const credits = readFileSync(resolve(repo, "public/arcade/CREDITS.txt"), "utf8");
  ok("the list is credited with its licence", /english-3-10\.txt[\s\S]*Public domain/.test(credits));
}

console.log("words from the teacher's questions");
{
  eq("one word", V.oneWord("cold"), "cold");
  eq("a sentence around one word", V.oneWord("It's a cat."), "cat");
  eq("an article", V.oneWord("an umbrella"), "umbrella");
  eq("a phrase is not one word", V.oneWord("She rode her bike."), null);
  eq("too short", V.oneWord("go"), null);
  eq("a curly apostrophe", V.oneWord("It’s a giraffe."), "giraffe");
  const set = [
    q("q1", "What is the opposite of hot?", "cold"),
    q("q2", "What is it?", "It's a cat.", { accept: ["a cat", "cat"], picture: "/deck-photos/cat.jpg" }),
    q("q3", "He go to school.", "He goes to school.", { type: "fix" }),
    q("q4", "Tell us about your day.", "", { type: "talk" }),
    q("q5", "How do you spell cow?", "cow"),
    q("q6", "Again: the opposite of hot?", "cold"),
    q("q7", "Put the words in order.", "dog", { type: "order" }),
  ];
  const w = V.wordsFrom(set);
  eq("only one-word answers, each once", w.map((t) => t.word), ["cold", "cat", "cow"]);
  eq("the question is the clue", w[0].clue, "What is the opposite of hot?");
  ok("the picture comes with it", w[1].picture === "/deck-photos/cat.jpg");
  ok("the clue never shows the word", !/cow/i.test(w[2].clue), w[2].clue);
  ok("the explanation comes with it", w[0].explain === "Because cold.");
  const fw = V.wordsFrom(X.SAMPLE_SETS[0].questions);
  ok("the first-words sample gives words with photos", fw.length >= 8 && fw.every((t) => t.picture), fw.map((t) => t.word).join(","));
  const sw = V.wordsFrom(X.SAMPLE_SETS[1].questions);
  ok("the sentences sample gives its one-word answers", sw.some((t) => t.word === "cold") && sw.some((t) => t.word === "cow"), sw.map((t) => t.word).join(","));
}

console.log("the spare word lists");
for (const band of [0, 1, 2, 3]) {
  const s = V.spareWords(band);
  ok(`band ${band}: twelve words`, s.length === 12);
  ok(`band ${band}: every spare word is in the list and fits`, s.every((t) => isWord(t.word) && t.word.length >= 3 && t.word.length <= 10), s.filter((t) => !isWord(t.word)).map((t) => t.word).join(","));
  ok(`band ${band}: every spare word has a clue and an explanation`, s.every((t) => t.clue && t.explain && !new RegExp(`\\b${t.word}\\b`, "i").test(t.clue)));
  ok(`band ${band}: every picture is on the site`, s.every((t) => !t.picture || existsSync(resolve(repo, "public" + t.picture))));
}
ok("the youngest have a picture for every spare word", V.spareWords(0).every((t) => t.picture));

console.log("the grid follows the word");
{
  eq("6 letters, 7 tries (the owner's grid)", V.rowsFor(6, 2), 7);
  eq("3 letters: never fewer than 5 tries", V.rowsFor(3, 2), 5);
  eq("10 letters: no more than 8 tries", V.rowsFor(10, 3), 8);
  eq("the youngest get one more try", V.rowsFor(4, 0), 6);
  eq("Length 3 words", V.wordsForLength(3), 3);
  eq("a count of questions is read as words", V.wordsForLength(12), 4);
}

console.log("lighting the letters");
{
  eq("all right", V.mark("steep", "steep"), ["here", "here", "here", "here", "here"]);
  eq("none", V.mark("blind", "steep"), ["out", "out", "out", "out", "out"]);
  eq("a repeated letter lights once per letter in the word", V.mark("eerie", "steep"), ["near", "near", "out", "out", "out"]);
  eq("the right place wins over elsewhere", V.mark("speed", "steep"), ["here", "near", "here", "here", "out"]);
  eq("two of a letter in the word", V.mark("geese", "eagle"), ["near", "near", "out", "out", "here"]);
  const keys = V.keysOf([{ guess: "speed", marks: V.mark("speed", "steep") }]);
  eq("the keyboard shows each letter's best", [keys.s, keys.p, keys.e, keys.d], ["here", "near", "here", "out"]);
}

console.log("a try must be a real word, spelled right");
{
  const plan = L.planFor(4);
  let s = V.startVault({ players: kids(4), crews: 2, questions: [q("q1", "Not the same.", "different")], plan, gates: 1, seed: 3 });
  s = V.nextWord(s);
  eq("the word", s.round.target.word, "different");
  eq("9 letters, 8 tries", s.round.of, 8);
  const crew0 = s.round.crew;
  let r = V.tryWord(s, "dif", isWord);
  ok("too short is handed back", !r.result.ok && r.result.why === "short" && /9 letters/.test(r.result.say));
  ok("and costs no row", r.state.round.rows.length === 0 && r.state.round.slips === 1);
  r = V.tryWord(r.state, "diffrentt", isWord);
  ok("a misspelling is handed back", !r.result.ok && r.result.why === "notword" && /spelling/.test(r.result.say));
  ok("the same crew tries again", r.state.round.crew === crew0);
  r = V.tryWord(r.state, "d1fferent", isWord);
  ok("letters only", !r.result.ok && r.result.why === "letters");
  r = V.tryWord(r.state, "beautiful", isWord);
  ok("a real word is lit", r.result.ok && r.result.marks.length === 9);
  ok("it uses a row", r.state.round.rows.length === 1);
  ok("the turn passes to the other crew", r.state.round.crew !== crew0);
  const r2 = V.tryWord(r.state, "beautiful", isWord);
  ok("a word tried already is handed back", !r2.result.ok && r2.result.why === "again");
  const r3 = V.tryWord(r.state, "Different", isWord);
  ok("capitals are fine, and the word is found", r3.result.ok && r3.result.solved && r3.state.round.done === "solved");
  ok("finding it pays the question's price", r3.result.gems >= 200, String(r3.result.gems));
  eq("the summary counts it", V.vaultSummary(r3.state).right, 1);
  ok("the hidden word itself counts even if the list lacks it", V.tryWord(V.nextWord(V.startVault({ players: kids(1), crews: 1, questions: [q("q1", "Our school's name", "hecclub")], plan, gates: 1, seed: 1 })), "hecclub", isWord).result.solved);
}

console.log("gems follow the letters, and no crew is paid for being behind");
{
  const plan = L.planFor(4);
  let s = V.nextWord(V.startVault({ players: kids(2), crews: 2, questions: [q("q1", "x", "steep")], plan, gates: 1, seed: 9 }));
  const a = s.round.crew;
  let r = V.tryWord(s, "speed", isWord); // s, e, e here (3 x 20) + p near (10) + 5 for spelling
  eq("new letters pay", r.result.gems, 5 + 3 * 20 + 10);
  r = V.tryWord(r.state, "steps", isWord); // the other crew, behind: t here new (20) + spelled 5, never doubled
  ok("the crew behind earns the same as anyone (no catch-up doubling)", r.result.gems === 5 + 20, String(r.result.gems));
  r = V.tryWord(r.state, "spree", isWord); // a's turn; s, e, e, p and t already found; r out
  eq("letters already found pay nothing more", r.result.gems, 5);
  ok("crews only, no child in the gems", V.vaultSummary(r.state).crews.every((c) => Object.keys(c).join() === "name,gems"));
  ok("crew a typed twice, by its own children in turn", r.state.round.rows.filter((x) => x.crew === a).length === 2);
}

console.log("the rows run out");
{
  let s = V.nextWord(V.startVault({ players: kids(1), crews: 1, questions: [q("q1", "x", "cat")], plan: L.planFor(4), gates: 1, seed: 2 }));
  const tries = ["dog", "pig", "cow", "hen", "fox"];
  let r;
  for (const t of tries) { r = V.tryWord(s, t, isWord); s = r.state; }
  ok("five tries for three letters, then locked", s.round.done === "locked" && r.result.locked);
  ok("a locked vault takes no more tries", !V.tryWord(s, "cat", isWord).result.ok);
  eq("the summary keeps it as not found", V.vaultSummary(s).words, [{ word: "cat", solved: false, tries: 5, slips: 0 }]);
}

console.log("bands");
{
  ok("the youngest band never plays (it would mean typing)", V.VAULT.minBand === 1);
  const screen = readFileSync(resolve(repo, "src/components/arcade/SpellVault.tsx"), "utf8");
  ok("the screen refuses a game below the lowest band", /plan\.band < VAULT\.minBand/.test(screen));
  ok("no doubling anywhere in the rules", !/\*= ?2|double/i.test(readFileSync(resolve(repo, "src/lib/arcade/spellVault.ts"), "utf8").replace(/no crew is paid extra[^\n]*/i, "")));
}
{
  const s0 = V.nextWord(V.startVault({ players: kids(3), crews: 1, questions: [q("q1", "x", "duck")], plan: L.planFor(0), gates: 1, seed: 1 }));
  ok("the youngest see the clue and the first letter at once", s0.round.clue && s0.round.given.join() === "0");
  const s2 = V.nextWord(V.startVault({ players: kids(3), crews: 1, questions: [q("q1", "x", "planet")], plan: L.planFor(4), gates: 1, seed: 1 }));
  ok("older classes find the clue after a third of the rows", !s2.round.clue);
  let r = V.tryWord(s2, "orange", isWord); r = V.tryWord(r.state, "silver", isWord); r = V.tryWord(r.state, "button", isWord);
  ok("... and then it opens", r.state.round.clue, String(r.state.round.rows.length));
  const solo = V.startVault({ players: kids(1), crews: 3, questions: [], plan: L.soloPlan(L.planFor(4), false), gates: 4, seed: 5 });
  ok("alone: one crew, words from the list when the set has none", solo.crews.length === 1 && solo.words.length === 4 && solo.spare === 4);
}

console.log("whole games");
{
  const pool = [...dict].filter((w) => w.length >= 3 && w.length <= 10);
  let bad = "";
  for (let seed = 1; seed <= 300 && !bad; seed++) {
    const rand = J.rng(seed);
    const band = seed % 4;
    const crews = 1 + (seed % 4);
    const set = seed % 3 === 0 ? X.SAMPLE_SETS[0].questions : seed % 3 === 1 ? X.SAMPLE_SETS[1].questions : [];
    let s = V.startVault({ players: kids(1 + (seed % 9)), crews, questions: set, plan: L.planFor(band * 2), gates: [3, 4, 6][seed % 3], seed });
    s = V.nextWord(s);
    let guard = 0;
    while (!V.over(s) && guard++ < 500) {
      const t = s.round.target.word;
      if (s.round.done) { s = V.nextWord(s); continue; }
      const same = pool.filter((w) => w.length === t.length);
      const pick = rand() < 0.15 ? t : rand() < 0.1 ? t.slice(1) + "x" : same[Math.floor(rand() * same.length)];
      const before = s.round.rows.length;
      const r = V.tryWord(s, pick, isWord);
      if (!r.result.ok && r.state.round.rows.length !== before) { bad = `a handed-back try used a row (${pick})`; break; }
      if (r.result.ok && r.result.gems < 5) { bad = `a real word paid ${r.result.gems}`; break; }
      if (r.state.round.rows.length > r.state.round.of) { bad = "more rows than the grid"; break; }
      s = r.state;
    }
    const sum = V.vaultSummary(s);
    if (!V.over(s)) bad = `seed ${seed} never ended`;
    else if (sum.asked !== s.words.length) bad = `seed ${seed}: ${sum.asked} of ${s.words.length} words kept`;
    else if (JSON.stringify(sum).length > 60000) bad = "summary too big";
    else if (sum.crews.some((c) => !Number.isFinite(c.gems) || c.gems < 0)) bad = "bad gems";
  }
  ok("300 whole games: every word ends, handed-back tries cost nothing, the summary is small", !bad, bad);
}

console.log("book words: a ready-made set, earlier units, the spare list");
{
  const rnd = (seed) => { let x = seed; return () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }; };
  const word = (w, o = {}) => [
    q(`w-${w}-c`, `Which word means: the meaning of ${w}?`, w, { type: "choose", options: [w, "other"], picture: o.photo ? `/deck-photos/${w}.jpg` : "", skill: "vocabulary", explain: `A choose line about ${w}.` }),
    q(`w-${w}-s`, `We use a ___ here (${w.length}).`, w, { skill: "vocabulary", explain: `A sentence with ${w}.` }),
  ];
  const unitWords = ["planet", "rocket", "orbit", "comet", "galaxy"];
  const set = [
    ...unitWords.flatMap((w, i) => word(w, { photo: i === 0 })),
    q("w-solar-system-c", "Which words mean: the sun and its planets?", "solar system", { type: "choose", options: ["solar system", "x"], skill: "vocabulary" }),
    q("g1", "Yesterday she ___ to school. (go)", "went", { skill: "grammar" }),
    q("g2", "He ___ football every day. (play)", "plays", { skill: "grammar" }),
    q("g3", "They ___ happy. (be)", "are", { skill: "grammar" }),
  ];
  const earlier = ["engine", "pilot", "wheel", "bridge", "tunnel", "ticket", "harbour", "station", "driver", "signal", "garage", "ferry"].flatMap((w) => word(w));

  const all = V.wordsFrom(set);
  eq("the two questions of one word are one hidden word", all.map((t) => t.word), [...unitWords, "went", "plays", "are"]);
  const planet = all.find((t) => t.word === "planet");
  eq("the clue is the sentence with the blank", planet.clue, "We use a ___ here (6).");
  eq("the picture is the photo question's", planet.picture, "/deck-photos/planet.jpg");
  eq("the word is kept under the clue question's id", planet.from, "w-planet-s");
  eq("the explanation is the clue question's", planet.explain, "A sentence with planet.");
  ok("an answer of two words is left out", !all.some((t) => /solar|system/.test(t.word)));
  const noFrame = V.wordsFrom([q("w-moon-c", "Which word means: it shines at night?", "moon", { type: "choose", options: ["moon", "sun"], skill: "vocabulary" })]);
  eq("a word with no blank sentence keeps its first question as the clue", [noFrame[0].clue, noFrame[0].from], ["Which word means: it shines at night?", "w-moon-c"]);
  eq("a blank sentence that comes second still gives the clue", V.wordsFrom([q("a", "What is it?", "tiger", { picture: "https://x/t.jpg" }), q("b", "The ___ has stripes.", "tiger")])[0], { word: "tiger", clue: "The ___ has stripes.", picture: "https://x/t.jpg", explain: "Because tiger.", level: 2, from: "b", src: "set" });

  let vocabFirst = true, order = true, counts = true, never = true, windowed = true;
  const near = new Set(["engine", "pilot", "wheel"]);
  for (let seed = 1; seed <= 60; seed++) {
    const four = V.pickWords(set, 2, 4, rnd(seed), earlier);
    if (!four.words.every((t) => unitWords.includes(t.word)) || four.review || four.spare) vocabFirst = false;
    const eight = V.pickWords(set, 2, 8, rnd(seed), earlier);
    const src = eight.words.map((t) => (unitWords.includes(t.word) ? "v" : t.src === "earlier" ? "e" : t.src === "spare" ? "s" : "g")).join("");
    if (src !== "vvvvveee") order = false;
    if (eight.review !== 3 || eight.spare !== 0) counts = false;
    if (eight.words.some((t) => t.word === "went")) never = false;
    const six = V.pickWords(set, 2, 6, rnd(seed), earlier);
    if (six.review !== 1 || !near.has(six.words[5].word) || six.words[5].src !== "earlier") windowed = false;
  }
  ok("a set that marks its vocabulary hides its own words first", vocabFirst);
  ok("then the words of earlier units, before the set's grammar answers", order && never);
  ok("the words are counted by where they came from", counts);
  ok("one word short is filled from the nearest earlier words (a window of three)", windowed);
  const short = V.pickWords(set, 2, 8, rnd(3), earlier.slice(0, 2));
  eq("with few earlier words the set's other one-word answers follow", short.words.map((t) => (unitWords.includes(t.word) ? "v" : t.src === "earlier" ? "e" : t.src === "spare" ? "s" : "g")).join(""), "vvvvvegg");
  const home = V.pickWords(set.filter((x) => x.skill === "vocabulary"), 2, 8, rnd(3));
  eq("at home (no earlier units) the spare list fills in", [home.words.length, home.review, home.spare, home.words.slice(5).every((t) => t.src === "spare" && t.from === "")], [8, 0, 3, true]);
  ok("a word of the set is never repeated from an earlier unit", V.pickWords(set, 2, 8, rnd(5), [...word("planet"), ...earlier]).words.filter((t) => t.word === "planet").length === 1);

  const back = [...set.slice(0, 4), q("r1-w-bridge-s", "We cross a ___ over the river.", "bridge", { skill: "vocabulary" }), q("r2-g9", "I ___ a cake yesterday. (make)", "made", { skill: "grammar" }), ...set.slice(4)];
  let first = true;
  for (let seed = 1; seed <= 40; seed++) {
    const w = V.pickWords(back, 2, 3, rnd(seed), earlier).words.map((t) => t.word);
    if (!w.includes("bridge") || !w.includes("made") || !unitWords.includes(w[2])) first = false;
  }
  ok("a returning question's word is always in the game, before the rest", first);

  const plain = [q("q1", "What says meow?", "cat"), q("q2", "What says woof?", "It's a dog."), q("q3", "Fix: he go.", "He goes.", { type: "fix" }), q("q4", "A big grey animal.", "elephant")];
  eq("a set with no vocabulary mark gives its one-word answers, as before", V.wordsFrom(plain).map((t) => [t.word, t.from]), [["cat", "q1"], ["dog", "q2"], ["elephant", "q4"]]);
  const p6 = V.pickWords(plain, 1, 6, rnd(2), earlier);
  eq("and is then filled from earlier units when the page gives them", [p6.words.slice(0, 3).map((t) => t.word).sort(), p6.review, p6.spare], [["cat", "dog", "elephant"], 3, 0]);
  const p6b = V.pickWords(plain, 1, 6, rnd(2));
  eq("or from the spare list when it does not", [p6b.review, p6b.spare], [0, 3]);

  const g = V.startVault({ players: kids(4), crews: 2, questions: set, plan: L.planFor(4), gates: 8, seed: 11, earlier });
  eq("the game keeps the counts", [g.words.length, g.review, g.spare], [8, 3, 0]);
  eq("and the summary carries the review count only when there is one", [V.vaultSummary(g).review, "review" in V.vaultSummary(V.startVault({ players: kids(4), crews: 2, questions: set, plan: L.planFor(4), gates: 4, seed: 11 }))], [3, false]);
  const screen = readFileSync(resolve(repo, "src/components/arcade/SpellVault.tsx"), "utf8");
  ok("the screen reads the earlier units without needing them", /earlier\?: Question\[\]/.test(screen) && /Array\.isArray\(given\)/.test(screen));
  ok("a word from an earlier unit is kept with its own question", /r\.target\.src === "earlier" \? earlier\?\.find/.test(screen));
  ok("the first screen says where the words come from", /coming back from/.test(screen) && /data-sv-sources/.test(screen));
}

console.log("the mode");
{
  const src = readFileSync(resolve(repo, "src/components/arcade/modes/spell_vault.mode.ts"), "utf8");
  ok("plays in class and at home", /places: \["class", "home"\]/.test(src));
  ok("never opens a microphone", /noMic: true/.test(src));
  ok("its id is a plain lowercase word", /id: "spell_vault"/.test(src));
  const screen = readFileSync(resolve(repo, "src/components/arcade/SpellVault.tsx"), "utf8");
  ok("the screen shows the explanation after every word", /r\.target\.explain/.test(screen));
  ok("the screen has no clock", !/Clock|setInterval/.test(screen));
  ok("each finished word of the teacher's set is kept (GateLog)", /useGateLog\(\)/.test(screen) && /r\.target\.from/.test(screen) && /x\.id === r\.target\.from/.test(screen));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
