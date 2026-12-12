// The fluency revamp of the Oxford Discover, Jupiter (Reach Higher) and Sun Class decks (owner, 9 Dec 2026; docs/agents/lesson-decks.md,
// "Fluency revamp"): long talks to new partners, a week-later repeat in every Big Question pair, spaced
// recall of older units, a fluency check per Big Question, the slides' pictures, the timing measures of a
// recorded talk and the phrase flashcards.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build, transform } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
async function load(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  writeFileSync(out, (await transform(readFileSync(resolve(repo, rel), "utf8"), { loader: "ts", format: "esm" })).code);
  return import(pathToFileURL(out).href);
}
async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", outfile: out, logLevel: "silent", platform: "node" });
  return import(pathToFileURL(out).href);
}

const P = await load("src/lib/lessonDecks/pictures.ts", "rv-pictures");
const VH = await load("src/lib/videoHomework.ts", "rv-video");
const FC = await load("src/lib/fluencyChecks.ts", "rv-checks");
const { UNITS } = await bundle("src/content/lessonDecks/index.ts", "rv-units");
const PC = await bundle("src/lib/lessonDecks/phraseCards.ts", "rv-phrasecards");
const T = await bundle("src/lib/lessonDecks/talk.ts", "rv-talk");

console.log("pictures");
// A unit that means another thing by a word names its own photo (UNIT_PICTURES, below): those files count too.
const files = [...Object.values(P.PICTURES), ...Object.values(P.UNIT_PICTURES).flatMap((m) => Object.values(m)).filter(Boolean)];
const missing = [...new Set(files)].filter((n) => !existsSync(resolve(repo, "public/deck-photos", n)));
ok(`every picture in pictures.ts is a file in public/deck-photos (${new Set(files).size} files)`, missing.length === 0, missing.slice(0, 5).join(", "));
// Owner, 9 Dec 2026: "find real images". Every picture is a photo with a credit, or a colour swatch / shape we drew.
const credits = JSON.parse(readFileSync(resolve(repo, "public/deck-photos/credits.json"), "utf8"));
const credited = new Set(Object.values(credits).map((c) => c.photo));
const uncredited = [...new Set(files)].filter((n) => !credited.has(n) && !/^(color|shape)-[a-z]+\.svg$/.test(n));
ok("every photo has its author and licence in credits.json", uncredited.length === 0, uncredited.slice(0, 5).join(", "));
ok("every credit names an author, a free licence and the source page", Object.values(credits).every((c) => c.author && c.license && /^https:\/\/commons\.wikimedia\.org\//.test(c.page) && !/fair use|non-free/i.test(c.license)));
ok("the credits page is there and the slides link to it", existsSync(resolve(repo, "public/deck-photos/credits.html")) && P.PHOTO_CREDITS === "/deck-photos/credits.html");
ok("no emoji drawings are left", !existsSync(resolve(repo, "public/deck-pictures")) && files.every((n) => /\.(jpg|svg)$/.test(n)));
for (const w of ["adjective", "benefit", "behavior", "baton", "accurate"]) ok(`an abstract or unphotographed word has no picture (${w})`, P.pictureFor(w) === null);
eq("a word, its article and its case find the picture", [P.pictureFor("Eagle"), P.pictureFor("the eagle"), P.pictureFor("zzzz")], ["/deck-photos/eagle.jpg", "/deck-photos/eagle.jpg", null]);
eq("pictures in a sentence: whole words, plurals, in order", P.picturesIn("Two eagles live in a nest near the pond.", ["pond", "nest", "eagle", "ant"]).map((p) => p.word), ["eagle", "nest", "pond"]);
ok("no part-word match ('ant' is not in 'giant')", P.picturesIn("a giant tree", ["ant"]).length === 0);

// One word, two meanings (12 Dec 2026; the owner's rule of 9 Dec 2026: no misleading pictures). The list was keyed by
// the word alone, which put a wristwatch beside "watch: you look at something for a long time". A photo is now
// looked up by the unit as well, and no unit may show a photo for a word until someone has looked at it beside
// that unit's meaning: scripts/deck-pictures/checked.json lists what was looked at.
console.log("pictures: one word, two meanings");
const K = (curriculum, level, unit) => P.unitKey({ curriculum, level, unit });
const OD = "oxford-discover-2e";
eq("a unit that means another thing by a word shows its own photo, or none",
  [P.pictureFor("watch", K(OD, 1, 8)), P.pictureFor("fall", K(OD, 1, 8)), P.pictureFor("fall", K(OD, 1, 7)), P.pictureFor("orange", K(OD, 1, 3)), P.pictureFor("triangle", K(OD, 1, 15)),
    P.pictureFor("scales", K(OD, 2, 1)), P.pictureFor("fish", K(OD, 2, 11)), P.pictureFor("crane", K(OD, 2, 18)), P.pictureFor("letter", K(OD, 2, 5)), P.pictureFor("letter", K(OD, 3, 6)), P.pictureFor("cycle", K("reach-higher", 3, 3))],
  ["watch-look.jpg", "fall-drop.jpg", "fall.jpg", "color-orange.svg", "triangle-instrument.jpg", "scales-fish.jpg", "fishing.jpg", "crane-bird.jpg", "letter.jpg", "letter-alphabet.jpg", null].map((n) => (n ? `/deck-photos/${n}` : null)));
eq("with no unit, and in a unit with no line of its own, a word keeps its usual photo", [P.pictureFor("watch"), P.pictureFor("the eagle", K(OD, 1, 8)), P.pictureFor("watch", "no:such:unit")], ["/deck-photos/watch.jpg", "/deck-photos/eagle.jpg", "/deck-photos/watch.jpg"]);
eq("a word whose only photo shows a related thing (an empty bedroom for \"go to bed\") has no photo in its unit", [P.pictureFor("go to bed", K(OD, 1, 18)), "go to bed" in P.picturesOf(K(OD, 1, 18))], [null, false]);
eq("a picture-recall item is the word as the unit it comes from teaches it", [P.recallKey({ curriculum: OD, level: 1, unit: 9 }, "Unit 8"), P.recallKey({ curriculum: OD, level: 1, unit: 8 }, "This unit"), P.recallKey({ curriculum: OD, level: 1, unit: 8 }, undefined), P.recallKey({ curriculum: OD, level: 1, unit: 8 }, "last week"), P.recallKey(null, "Unit 8")],
  [K(OD, 1, 8), K(OD, 1, 8), K(OD, 1, 8), null, null]);
eq("the words-you-need strip uses the unit's photo", P.picturesIn("We watch a leaf fall.", ["watch", "fall", "leaf"], 6, K(OD, 1, 8)).map((p) => p.src), ["/deck-photos/watch-look.jpg", "/deck-photos/leaf.jpg", "/deck-photos/fall-drop.jpg"]);
ok("the list as one unit sees it (the speaking games)", P.picturesOf(K(OD, 2, 18)).crane === "crane-bird.jpg" && P.picturesOf(K(OD, 2, 18)).eagle === "eagle.jpg" && !("cycle" in P.picturesOf(K("reach-higher", 3, 3))) && P.picturesOf(K(OD, 1, 1)) === P.PICTURES && P.picturesOf(null) === P.PICTURES && P.PICTURES.crane === "crane.jpg");
const vocabOf = (u) => u.decks.flatMap((d) => d.slides.flatMap((s) => (s.kind === "vocab" ? s.words : [])));
const stray = Object.entries(P.UNIT_PICTURES).flatMap(([k, m]) => {
  const u = UNITS.find((x) => P.unitKey(x) === k);
  const taught = new Set(u ? vocabOf(u).map((w) => w.word.toLowerCase()) : []);
  return Object.keys(m).filter((w) => !taught.has(w)).map((w) => `${k}: ${w}`);
});
ok("every unit photo names a real unit and a word that unit teaches", stray.length === 0, stray.join(", "));
const looked = JSON.parse(readFileSync(resolve(repo, "scripts/deck-pictures/checked.json"), "utf8")).units;
const unseen = UNITS.flatMap((u) => {
  const key = P.unitKey(u), seen = new Set(looked[key] ?? []);
  return [...new Map(vocabOf(u).map((w) => [w.word.toLowerCase(), w])).values()].filter((w) => P.pictureFor(w.word, key) && !seen.has(w.word.toLowerCase()))
    .map((w) => `${key} "${w.word}" (${w.meaning}) shows ${P.pictureFor(w.word, key)}`);
});
ok(`every pictured word was looked at beside its unit's meaning (scripts/deck-pictures/checked.json; ${Object.values(looked).flat().length} looked at)`, unseen.length === 0,
  `${unseen.length} not looked at: ${unseen.slice(0, 4).join(" | ")}. Look at the photo beside the meaning; add the word to checked.json if it shows it, else give the unit its own photo or null in UNIT_PICTURES`);

const od = UNITS.filter((u) => u.curriculum === "oxford-discover-2e");
const vocab = new Set(od.flatMap((u) => u.decks.flatMap((d) => d.slides.flatMap((s) => (s.kind === "vocab" ? s.words.map((w) => w.word) : [])))));
const pictured = [...vocab].filter((w) => P.pictureFor(w)).length;
// Only words a photo shows honestly get one, so not every word does (about half of the Oxford Discover list).
ok(`many Oxford Discover words have a photo (${pictured} of ${vocab.size})`, pictured / vocab.size >= 0.4);

console.log("Oxford Discover lessons after the revamp");
const LONG = ["4-3-2", "retell", "task repeat"];
for (const u of od) {
  const tag = `OD${u.level} Unit ${u.unit}`;
  // 1. Every lesson's other routine (besides the grammar drill) is a long talk.
  const short = u.decks.filter((d) => !d.slides.some((s) => s.kind === "fluency" && LONG.includes(s.routine))).map((d) => d.id);
  ok(`${tag}: every lesson has a long talk (4-3-2, retell or task repeat)`, short.length === 0, short.join(", "));
  // 2. In pairs, a long talk changes partner between rounds, and has an example talk to hear.
  const talks = u.decks.flatMap((d) => d.slides.filter((s) => s.kind === "fluency" && LONG.includes(s.routine)).map((s) => ({ d, s })));
  const noRotate = talks.filter(({ s }) => s.mode === "pairs" && !s.rotate).map(({ d, s }) => `${d.id} / ${s.title}`);
  ok(`${tag}: a long talk in pairs says how to change partner`, noRotate.length === 0, noRotate.join(" | "));
  ok(`${tag}: example talks are whole sentences the children can say`, talks.every(({ s }) => !s.model || (s.model.text.split(/\s+/).length >= 8 && !/_{2,}|\{s\d\}/.test(s.model.text))));
  // 3. The second unit of a Big Question pair repeats a talk from the first, once, and ends with a fluency check.
  if (u.unit % 2 === 0) {
    const rep = talks.filter(({ s }) => s.repeatOf);
    const prev = od.find((x) => x.level === u.level && x.unit === u.unit - 1);
    const prevTitles = new Set(prev.decks.flatMap((d) => d.slides.map((s) => s.title)));
    ok(`${tag}: one Big Question repeat of a Unit ${u.unit - 1} talk`, rep.length === 1 && rep[0].s.repeatOf.unit === u.unit - 1 && prevTitles.has(rep[0].s.repeatOf.title), rep.map(({ s }) => s.repeatOf?.title).join(" | "));
    const checks = u.decks.flatMap((d) => d.slides.filter((s) => s.kind === "vlog" && s.fluencyCheck).map((s) => ({ d, s })));
    ok(`${tag}: a fluency check in the last lesson, on the Big Question`, checks.length === 1 && checks[0].d === u.decks.at(-1) && checks[0].s.prompt.includes(u.bigQuestion));
    const hw = T.talkHomework(checks[0].d, "fluency check");
    ok(`${tag}: the check posts as "${T.FLUENCY_CHECK_PREFIX} ..." and is not the week's talk`, !!hw && hw.title.startsWith(T.FLUENCY_CHECK_PREFIX) && T.talkSlide(checks[0].d)?.fluencyCheck !== true);
  } else {
    ok(`${tag}: no repeat or check in the first unit of a pair`, !talks.some(({ s }) => s.repeatOf) && !u.decks.some((d) => d.slides.some((s) => s.fluencyCheck)));
  }
  // 4. Picture recall shows only pictured words, from earlier units or earlier lessons.
  for (const d of u.decks) for (const s of d.slides.filter((x) => x.kind === "activity" && x.pictures)) {
    ok(`${d.id}: picture recall has 4-6 pictured words, each from an earlier unit or earlier in this one`,
      s.pictures.length >= 4 && s.pictures.length <= 6 && s.pictures.every((p) => P.pictureFor(p.word, P.recallKey(u, p.from)) && (p.from === "This unit" || Number(p.from?.replace("Unit ", "")) < u.unit)));
  }
}
const recalls = od.flatMap((u) => u.decks).filter((d) => d.slides.some((s) => s.pictures)).length;
const lessons = od.flatMap((u) => u.decks).length;
ok(`most lessons open with a picture recall (${recalls} of ${lessons})`, recalls / lessons >= 0.75);
const far = od.flatMap((u) => u.decks.flatMap((d) => d.slides.filter((s) => s.kind === "fluency" && LONG.includes(s.routine) && !s.repeatOf).map((s) => ({ u, s }))));
const reach = far.filter(({ u, s }) => {
  const older = new Set(od.filter((x) => x.level === u.level && x.unit <= u.unit - 2).flatMap((x) => x.decks.flatMap((d) => d.slides.flatMap((y) => (y.kind === "fluency" ? y.chunks : [])))));
  return (s.recycle ?? []).some((c) => older.has(c));
}).length;
const eligible = far.filter(({ u }) => u.unit >= 3).length;
ok(`long talks recycle phrases from two or more units back (${reach} of ${eligible} from Unit 3 on)`, reach / eligible >= 0.9);

// Jupiter (Reach Higher 3), owner 9 Dec 2026: "now revamp jupiter's lesson slides". Each unit has its own
// Big Question, so the repeat talk comes from an earlier lesson of the same unit.
console.log("Jupiter (Reach Higher) lessons after the revamp");
const rh = UNITS.filter((u) => u.curriculum === "reach-higher");
const longIn = (d) => d.slides.some((s) => (s.kind === "fluency" && LONG.includes(s.routine)) || (s.kind === "speaking" && /4\/3\/2/.test(s.title)));
for (const u of rh) {
  const tag = `RH3 Unit ${u.unit}`;
  const short = u.decks.filter((d) => !longIn(d)).map((d) => d.id);
  ok(`${tag}: every lesson has a long talk (a 4-3-2, retell or task repeat, or the book's 4/3/2)`, short.length === 0, short.join(", "));
  const talks = u.decks.flatMap((d) => d.slides.filter((s) => s.kind === "fluency" && LONG.includes(s.routine)).map((s) => ({ d, s })));
  const noRotate = talks.filter(({ s }) => s.mode === "pairs" && !s.rotate).map(({ d, s }) => `${d.id} / ${s.title}`);
  ok(`${tag}: a long talk in pairs says how to change partner`, noRotate.length === 0, noRotate.join(" | "));
  ok(`${tag}: example talks are whole sentences the children can say`, talks.every(({ s }) => !s.model || (s.model.text.split(/\s+/).length >= 8 && !/_{2,}|\{s\d\}|\.\.\./.test(s.model.text))));
  if (u.decks.length >= 6) {
    const rep = talks.filter(({ s }) => s.repeatOf);
    const r = rep[0];
    const src = r && u.decks.find((d) => d.lesson === r.s.repeatOf.lesson);
    ok(`${tag}: one repeat of an earlier lesson's talk, three or more lessons later`, rep.length === 1 && r.s.repeatOf.unit === u.unit && !!src && r.d.lesson - src.lesson >= 3 && src.slides.some((x) => x.title === r.s.repeatOf.title), rep.map(({ d, s }) => `${d.id}: ${s.repeatOf?.title}`).join(" | "));
    const checks = u.decks.flatMap((d) => d.slides.filter((s) => s.kind === "vlog" && s.fluencyCheck).map((s) => ({ d, s })));
    ok(`${tag}: a fluency check in the last lesson, on the Big Question`, checks.length === 1 && checks[0].d === u.decks.at(-1) && checks[0].s.prompt.includes(u.bigQuestion));
    const hw = checks[0] && T.talkHomework(checks[0].d, "fluency check");
    ok(`${tag}: the check posts as "${T.FLUENCY_CHECK_PREFIX} ..." and is not the week's talk`, !!hw && hw.title.startsWith(T.FLUENCY_CHECK_PREFIX) && T.talkSlide(checks[0].d)?.fluencyCheck !== true);
  }
  for (const d of u.decks) for (const s of d.slides.filter((x) => x.kind === "activity" && x.pictures)) {
    ok(`${d.id}: picture recall has 4-6 pictured words, each from an earlier unit or earlier in this one`,
      s.pictures.length >= 4 && s.pictures.length <= 6 && s.pictures.every((p) => P.pictureFor(p.word, P.recallKey(u, p.from)) && (p.from === "This unit" || Number(p.from?.replace("Unit ", "")) < u.unit)));
  }
}
const rhVocab = new Set(rh.flatMap((u) => u.decks.flatMap((d) => d.slides.flatMap((s) => (s.kind === "vocab" ? s.words.map((w) => w.word) : [])))));
const rhPictured = [...rhVocab].filter((w) => P.pictureFor(w)).length;
ok(`Jupiter's concrete words have photos (${rhPictured} of ${rhVocab.size}; most of the rest are ideas like 'balance')`, rhPictured >= 40);
const rhTalks = rh.flatMap((u) => u.decks.flatMap((d) => d.slides.filter((s) => s.kind === "fluency" && LONG.includes(s.routine) && !s.repeatOf).map((s) => ({ u, s }))));
const rhReach = rhTalks.filter(({ u, s }) => {
  const older = new Set(rh.filter((x) => x.unit <= u.unit - 2).flatMap((x) => x.decks.flatMap((d) => d.slides.flatMap((y) => (y.kind === "fluency" ? y.chunks : [])))));
  return (s.recycle ?? []).some((c) => older.has(c));
}).length;
const rhEligible = rhTalks.filter(({ u }) => u.unit >= 3).length;
ok(`Jupiter's long talks recycle phrases from two or more units back (${rhReach} of ${rhEligible} from Unit 3 on)`, rhReach / rhEligible >= 0.9);

// Sun Class (owner, 9 Dec 2026, "the sun class"): the 4/3/2 warm-up is a timed talk to three partners
// with an example talk, phrases from 2, 4 and 8 lessons back, and a fluency check every six weeks or so.
console.log("Sun Class lessons after the revamp");
const sun = UNITS.filter((u) => u.curriculum === "hec-ielts-sl");
const sunDecks = sun.flatMap((u) => u.decks);
const warms = sunDecks.map((d) => ({ d, s: d.slides.find((s) => s.kind === "fluency" && /^Warm-up/.test(s.title)) }));
ok(`every Sun Class lesson opens with a timed warm-up talk (${warms.filter((w) => w.s).length} of ${sunDecks.length})`, warms.every((w) => w.s && w.s.routine === "4-3-2" && w.s.rotate === "lines"));
ok("every warm-up has an example talk of 60-120 words, with no gaps to fill", warms.every(({ s }) => s?.model && s.model.text.split(/\s+/).length >= 60 && s.model.text.split(/\s+/).length <= 120 && !/_{2,}|\.\.\./.test(s.model.text)));
ok("no warm-up still promises 4, 3 and 2 minutes each (both partners talk inside the slide's minutes)", warms.every(({ s }) => !/\b\d-minute round\b/.test(JSON.stringify(s))));
const sunRec = warms.slice(2).filter(({ s }) => (s.recycle ?? []).length > 0).length;
ok(`warm-ups mix in phrases from earlier lessons (${sunRec} of ${warms.length - 2} from Lesson 3 on)`, sunRec / (warms.length - 2) >= 0.9);
for (const u of sun) {
  const checks = u.decks.flatMap((d) => d.slides.filter((s) => s.kind === "vlog" && s.fluencyCheck).map((s) => ({ d, s })));
  ok(`Sun Class Term ${u.unit}: fluency checks in Lesson 6 and the last lesson, two minutes each`, checks.length === 2 && checks[0].d.lesson === 6 && checks[1].d === u.decks.at(-1) && checks.every(({ s }) => s.maxSeconds === 135 && s.prompt.includes(u.bigQuestion)));
  ok(`Sun Class Term ${u.unit}: each check posts as "${T.FLUENCY_CHECK_PREFIX} ..." and is not the week's talk`, checks.every(({ d }) => T.talkHomework(d, "fluency check")?.title.startsWith(T.FLUENCY_CHECK_PREFIX) && T.talkSlide(d)?.fluencyCheck !== true));
}

console.log("timing measures of a recorded talk");
const words = (gaps) => { let t = 0; return gaps.map((g) => { t += g; const w = { start: t, end: t + 0.3 }; t += 0.3; return w; }); };
eq("too short to measure", VH.fluencyMeasures(words([0, 0.1, 0.1])), null);
// 20 words over ~ 14 s: two long pauses (1.5 s), four short ones (0.3 s), the rest joined (0.1 s).
const w20 = words([0, 0.1, 0.1, 0.3, 0.1, 0.1, 1.5, 0.1, 0.1, 0.3, 0.1, 0.1, 0.1, 0.3, 1.5, 0.1, 0.1, 0.3, 0.1, 0.1]);
const m = VH.fluencyMeasures(w20);
const span = w20.at(-1).end - w20[0].start;
eq("speed, long pauses and runs", m, { words_per_minute: Math.round(20 / (span / 60)), long_pauses_per_minute: Math.round((2 / (span / 60)) * 10) / 10, mean_run_words: Math.round((20 / 7) * 10) / 10, speaking_seconds: Math.round(span), words: 20 });
const az = [{ Duration: 140000000, NBest: [{ PronunciationAssessment: { AccuracyScore: 90, FluencyScore: 80 }, Words: w20.map((w, i) => ({ Word: `w${i}`, Offset: Math.round(w.start * 1e7), Duration: Math.round((w.end - w.start) * 1e7), PronunciationAssessment: { AccuracyScore: 90, ErrorType: "None" } })) }] }];
eq("Azure's word times feed the summary", VH.aggregatePronunciation(az).fluency_measures, m);
// Backlog 2.4: audio-only pause measures from mic energy (0.1s frames: 2s speech, 1.5s pause, 3s speech, 0.4s pause, 2s speech, 1.2s pause, 2s speech = 12.1s span)
const rms = [
  ...Array(20).fill(0.08), ...Array(15).fill(0.002),
  ...Array(30).fill(0.08), ...Array(4).fill(0.002),
  ...Array(20).fill(0.08), ...Array(12).fill(0.002),
  ...Array(20).fill(0.08),
];
const am = VH.audioFluencyMeasures(rms, 0.1);
eq("audio-only pause measures without transcript: speech seconds, long pauses/min, run duration", am, {
  speaking_seconds: 9, long_pauses_per_minute: 9.9, mean_run_seconds: 2.3, total_seconds: 12,
});
eq("silent audio returns null for audioFluencyMeasures", VH.audioFluencyMeasures(Array(200).fill(0.002), 0.1), null);

console.log("fluency checks view");
const row = (s, d, wpm, p, r) => ({ student_id: s, homework_id: `${s}${d}`, title: "Fluency check: X", submitted_at: d, measures: { words_per_minute: wpm, long_pauses_per_minute: p, mean_run_words: r, speaking_seconds: 60, words: wpm } });
const kids = FC.childChecks([row("a", "2027-01-10", 60, 6, 3), row("a", "2026-12-10", 62, 9, 2), row("b", "2026-12-10", 50, 5, 3)]);
const a = kids.find((k) => k.studentId === "a");
eq("oldest first; fewer pauses and longer runs read as better, a small speed change as the same", [a.checks.map((c) => c.submitted_at), a.change.pauses, a.change.runs, a.change.speed], [["2026-12-10", "2027-01-10"], "better", "better", "steady"]);
eq("one check is not a trend", kids.find((k) => k.studentId === "b").change, null);
eq("a stored summary without timing reads as not measured", [FC.measuresOf({ fluency: 80 }), FC.measuresOf(null)], [null, null]);

console.log("phrase flashcards");
const cards = od.flatMap((u) => u.decks.flatMap((d) => PC.phraseCards(d, u)));
ok(`cards from the talks (${cards.length})`, cards.length > 500);
ok("each card hides one word of a whole sentence and keeps no name slot", cards.every((c) => c.front.startsWith(PC.PHRASE_CARD_PREFIX) && c.front.includes("…") && !/\{s\d\}/.test(c.back) && c.back.length > 10));
ok("the back is the sentence the front came from", cards.every((c) => {
  const [pre, post] = c.front.slice(PC.PHRASE_CARD_PREFIX.length + 1).split("…");
  return c.back.startsWith(pre) && c.back.replace(/\.$/, "").endsWith(post.replace(/\.$/, ""));
}));

// Owner's research review, 11 Dec 2026 (Engineering Backlog 2.2): the talk block is ONE set of three rounds at most, with
// two partner changes. The research's sample lesson had a second set near the end (75-82 minutes); it is not built and
// must not come back: the home recording and next week's repeat do that job, and the time goes to the review.
console.log("one talk set a lesson");
const EVERY_TALK = [...LONG, "chunk sprint", "question chain"];
const setsIn = (d) => d.slides.filter((x) => x.kind === "fluency" && EVERY_TALK.includes(x.routine));
const twoSets = UNITS.flatMap((u) => u.decks).filter((d) => setsIn(d).length > 1).map((d) => d.id);
ok(`no lesson has a second talk set (${UNITS.flatMap((u) => u.decks).length} lessons)`, twoSets.length === 0, twoSets.slice(0, 8).join(", "));
const manyRounds = UNITS.flatMap((u) => u.decks).flatMap((d) => setsIn(d).filter((x) => x.rounds.length > 3).map((x) => `${d.id} / ${x.title}`));
ok("a talk set has three rounds at most", manyRounds.length === 0, manyRounds.slice(0, 8).join(" | "));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
