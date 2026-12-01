// Daily reading scripts (src/lib/voiceScripts.ts and src/content/voiceScripts, owner 1 Dec 2026, O1/O3).
// Held here: the band a class and a child read; the rotation (a class reads a different script
// each lesson and repeats none within 30 lessons, the same on every device; the youngest classes
// rotate through the ten easiest picture scripts only); and every script against the rules: 30 a
// band, the size of each band, one allowed picture per line in the picture band, the school's own
// words (no digits, no names, no brands, no song lines), the easiest picture scripts first, long
// enough for the lesson monitor's reading floor, and the sounds Vietnamese learners find hard
// appearing often in every band (orthographic proxies, counted per script). Plain node; made-up
// class ids.
// VOICE_SCRIPTS_VERBOSE=1 prints the sounds each script has, for whoever writes the next one.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const atSrc = { name: "at-src", setup(b) { b.onResolve({ filter: /^@\// }, (a) => ({ path: resolve(repo, "src", a.path.slice(2)) + (a.path.endsWith(".ts") ? "" : ".ts") })); } };
const dir = mkdtempSync(join(tmpdir(), "voice-scripts-"));
async function bundle(rel, name) {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent", plugins: [atSrc] });
  const file = join(dir, `${name}.mjs`);
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href);
}
const V = await bundle("src/lib/voiceScripts.ts", "lib");
const { SCRIPTS } = await bundle("src/content/voiceScripts/index.ts", "content");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const bad = (list, max = 6) => (list.length ? list.slice(0, max).join(" | ") + (list.length > max ? ` (+${list.length - max})` : "") : "");

const BANDS = ["picture", "junior", "teen"];
const CLASS_IDS = [
  "aaaaaaaa-0000-4000-8000-00000000000a", "bbbbbbbb-0000-4000-8000-00000000000b", "cccccccc-0000-4000-8000-00000000000c",
  "dddddddd-0000-4000-8000-00000000000d", "eeeeeeee-0000-4000-8000-00000000000e", "ffffffff-0000-4000-8000-00000000000f",
];

// ---------------------------------------------------------------- 1. ids
console.log("script ids");
ok("a script id is band-two digits", ["picture-01", "junior-30", "teen-07"].every(V.isScriptId));
ok("anything else is not", ["picture-1", "Picture-01", "junior-001", "adult-01", "teen-0a", " teen-01", "teen-01 ", "", null, undefined, 7].every((x) => !V.isScriptId(x)));
eq("the band a script id names", ["picture-03", "junior-12", "teen-30", "kid-01", ""].map(V.scriptBandOf), ["picture", "junior", "teen", null, null]);
eq("the limits the screens use", [V.SCRIPT_TARGET_S, V.SCRIPT_MAX_S], [25, 60]);
eq("three bands", V.SCRIPT_BANDS, BANDS);

// ---------------------------------------------------------------- 2. rotation
console.log("rotation");
eq("FNV-1a 32-bit test vectors", [V.fnv1a(""), V.fnv1a("a"), V.fnv1a("foobar")], [0x811c9dc5, 0xe40c292c, 0xbf9cf968]);
for (const id of CLASS_IDS) {
  for (const start of [0, 7, 29, 30, 451]) {
    const idx = Array.from({ length: 30 }, (_, k) => V.scriptIndex(id, start + k));
    ok(`30 lessons in a row read 30 different scripts (${id.slice(0, 8)}, from lesson ${start})`, new Set(idx).size === 30 && idx.every((i) => Number.isInteger(i) && i >= 0 && i < 30));
  }
  const a = V.scriptIndex(id, 12), b = V.scriptIndex(id, 13);
  ok(`the next lesson reads the next script (${id.slice(0, 8)})`, b === (a + 1) % 30);
  ok(`lesson n and lesson n + 30 read the same script (${id.slice(0, 8)})`, V.scriptIndex(id, 5) === V.scriptIndex(id, 35));
}
ok("the class id is read without case or spaces", V.scriptIndex(CLASS_IDS[0].toUpperCase(), 4) === V.scriptIndex(` ${CLASS_IDS[0]} `, 4) && V.scriptIndex(CLASS_IDS[0].toUpperCase(), 4) === V.scriptIndex(CLASS_IDS[0], 4));
ok("classes start at different scripts", new Set(CLASS_IDS.map((id) => V.scriptIndex(id, 0))).size >= 4);
ok("never negative: a negative or broken ordinal", [-1, -31, -1000, NaN, Infinity, 2.7].every((o) => { const i = V.scriptIndex(CLASS_IDS[1], o); return Number.isInteger(i) && i >= 0 && i < 30; }));
eq("a broken ordinal counts as lesson 0", V.scriptIndex(CLASS_IDS[1], NaN), V.scriptIndex(CLASS_IDS[1], 0));
eq("2.7 is lesson 2", V.scriptIndex(CLASS_IDS[1], 2.7), V.scriptIndex(CLASS_IDS[1], 2));
eq("one script, or none: index 0", [V.scriptIndex(CLASS_IDS[2], 9, 1), V.scriptIndex(CLASS_IDS[2], 9, 0), V.scriptIndex(CLASS_IDS[2], 9, -3)], [0, 0, 0]);
ok("another list length rotates through all of it", new Set(Array.from({ length: 7 }, (_, k) => V.scriptIndex(CLASS_IDS[3], 100 + k, 7))).size === 7);
eq("the default length is 30", V.scriptIndex(CLASS_IDS[4], 17), V.scriptIndex(CLASS_IDS[4], 17, 30));

const s1 = V.scriptFor("junior", CLASS_IDS[0], 42, SCRIPTS), s2 = V.scriptFor("junior", CLASS_IDS[0], 42, SCRIPTS);
ok("scriptFor is the same on every call", s1 === s2 && s1.id === SCRIPTS.junior[V.scriptIndex(CLASS_IDS[0], 42, 30)].id);
ok("scriptFor reads the band asked for", BANDS.every((b) => V.scriptFor(b, CLASS_IDS[5], 3, SCRIPTS).band === b));
ok("a child in another band reads the same number in their band", (() => {
  const p = V.scriptFor("picture", CLASS_IDS[2], 11, SCRIPTS), j = V.scriptFor("junior", CLASS_IDS[2], 11, SCRIPTS);
  return p.id.slice(-2) === j.id.slice(-2);
})());
ok("a class reads every script of its band once in 30 lessons", BANDS.every((b) => new Set(Array.from({ length: 30 }, (_, k) => V.scriptFor(b, CLASS_IDS[3], 60 + k, SCRIPTS).id)).size === 30));
eq("an empty band falls back to one that has scripts", V.scriptFor("teen", CLASS_IDS[0], 0, { picture: [], junior: SCRIPTS.junior, teen: [] }).band, "junior");
ok("no scripts at all is an error, not undefined", (() => { try { V.scriptFor("teen", CLASS_IDS[0], 0, { picture: [], junior: [], teen: [] }); return false; } catch { return true; } })());
eq("a script by its id", [V.scriptById("teen-04", SCRIPTS)?.id, V.scriptById("junior-31", SCRIPTS), V.scriptById("nope", SCRIPTS)], ["teen-04", null, null]);

// The youngest classes (Mars: Look 1, ages 5-6) read only the easiest picture scripts, 01-10.
console.log("the youngest classes read the easiest scripts");
const EASY_IDS = Array.from({ length: 10 }, (_, k) => `picture-${String(k + 1).padStart(2, "0")}`);
eq("ten easy scripts", V.EARLY_SCRIPTS, 10);
ok("Mars (Look 1, ages 5 - 6) is one of the youngest; Venus (OD L1) is not", V.classReadsEarly("Look 1", "5 - 6") && !V.classReadsEarly("OD L1", null));
for (const id of CLASS_IDS) {
  for (const start of [0, 13, 451]) {
    const ids = Array.from({ length: 30 }, (_, k) => V.scriptFor("picture", id, start + k, SCRIPTS, { early: true }).id);
    const counts = EASY_IDS.map((e) => ids.filter((x) => x === e).length);
    ok(`a Look 1 class reads only picture-01..10 over 30 lessons, each three times (${id.slice(0, 8)}, from lesson ${start})`,
      ids.every((x) => EASY_IDS.includes(x)) && counts.every((n) => n === 3), JSON.stringify(counts));
    ok(`10 lessons in a row read 10 different easy scripts (${id.slice(0, 8)}, from lesson ${start})`, new Set(ids.slice(0, 10)).size === 10);
  }
}
ok("a Venus class reads all 30 picture scripts in 30 lessons", (() => {
  const early = V.classReadsEarly("OD L1", null);
  return new Set(Array.from({ length: 30 }, (_, k) => V.scriptFor("picture", CLASS_IDS[0], 200 + k, SCRIPTS, { early }).id)).size === 30;
})());
ok("{ early: false } and no options read the same script", [0, 5, 17, 29].every((o) => V.scriptFor("picture", CLASS_IDS[1], o, SCRIPTS, { early: false }).id === V.scriptFor("picture", CLASS_IDS[1], o, SCRIPTS).id));
ok("early changes nothing in the junior and teen bands", ["junior", "teen"].every((b) => [0, 3, 11, 26].every((o) => V.scriptFor(b, CLASS_IDS[2], o, SCRIPTS, { early: true }).id === V.scriptFor(b, CLASS_IDS[2], o, SCRIPTS).id)));
eq("early with fewer picture scripts than ten uses them all", new Set(Array.from({ length: 7 }, (_, k) => V.scriptFor("picture", CLASS_IDS[3], k, { picture: SCRIPTS.picture.slice(0, 7), junior: [], teen: [] }, { early: true }).id)).size, 7);
eq("early is ignored when an empty picture band falls back to junior", V.scriptFor("picture", CLASS_IDS[4], 40, { picture: [], junior: SCRIPTS.junior, teen: [] }, { early: true }).id, V.scriptFor("junior", CLASS_IDS[4], 40, SCRIPTS).id);

// ---------------------------------------------------------------- 3. which band
console.log("which band a class reads");
const cls = [
  // the six monitored classes' labels as the mapping report summarised them (1 Dec 2026)
  ["Reach Higher L3", null, "junior"],
  ["Look 1", "5 - 6", "picture"],
  ["OD L2", "11-14", "junior"],
  ["OD L3", "9-12", "junior"],
  ["IELTS Y1", null, "teen"],
  ["OD L1", null, "picture"],
  // the labels the app writes (views.ts bookLabel) and older free text
  ["Oxford Discover 2nd edition, Level 1", null, "picture"],
  ["Oxford Discover 2nd edition, Level 2", "6-7", "junior"],
  ["Oxford Discover 2nd edition, Level 3", null, "junior"],
  ["Reach Higher, Level 3", null, "junior"],
  ["HEC IELTS Speaking & Listening, Year 1", null, "teen"],
  ["hec ielts speaking & listening, year 2", "8-10", "teen"],
  ["National Geographic Look, Level 1", null, "picture"],
  ["LOOK 2", null, "picture"],
  ["Look 4", null, "junior"],
  ["Look", null, "picture"],
  ["Oxford Discover 2", null, "junior"],
  ["Oxford Discover 1", null, "picture"],
  ["Oxford Discover 2nd edition", null, "junior"],
  ["od1", null, "picture"],
  ["OD 3", null, "junior"],
  ["oxford discover level 1", null, "picture"],
  ["RH3", null, "junior"],
  ["rh l3", null, "junior"],
  ["Reach Higher 3A", null, "junior"],
  ["Reach Higher, Level 1", "6-7", "picture"],
  ["Reach Higher, Level 2", "7-8", "picture"],
  ["Reach Higher, Level 2", null, "picture"],
  ["Reach Higher Starter", null, "picture"],
  ["Oxford Discover 1st edition, Level 1", null, "picture"],
  ["OD 2nd ed L1", null, "picture"],
  ["Oxford Discover 2e Level 1", null, "picture"],
  ["Oxford Discover first edition level 3", null, "junior"],
  // a course label with a known level wins over the age range
  ["OD L1", "11-14", "picture"],
  ["IELTS Y1", "5-6", "teen"],
  ["Reach Higher, Level 3", "6-7", "junior"],
  // a level outside the known ones, or none: the age range decides, else the course's usual band
  ["Oxford Discover 2nd edition, Level 6", "13-15", "teen"],
  ["Oxford Discover 2nd edition, Level 5", null, "junior"],
  ["Oxford Discover 2nd edition", "6-7", "picture"],
  ["Reach Higher, Level 5", "13-15", "teen"],
  ["Reach Higher, Level 5", null, "junior"],
  ["Look 3", "7-8", "picture"],
  ["Look 4", "9-10", "junior"],
  ["Look 5", "13-14", "teen"],
  ["Look", "9-12", "junior"],
  // no known course: the age range (mean age 9 or under picture, 12 or under junior)
  ["Phonics club", "6-7", "picture"],
  [null, "9-12", "junior"],
  [null, "11-14", "teen"],
  [null, "8+", "picture"],
  [null, "12", "junior"],
  [null, "13 - 15", "teen"],
  [null, "Grade 6", "junior"],
  [null, "grades 2-4", "picture"],
  [null, "lớp 8", "teen"],
  // a school year before the number is a grade (about age grade + 5.5); "years" after it is an age
  [null, "Year 6", "junior"],
  [null, "Years 7-8", "teen"],
  [null, "Class 3", "picture"],
  [null, "Class 5", "junior"],
  [null, "5-6 years", "picture"],
  [null, "10-12 years old", "junior"],
  // nothing usable: junior
  [null, "1-2", "junior"],
  [null, "adults", "junior"],
  ["", "", "junior"],
  [null, null, "junior"],
  ["Good manners", null, "junior"],
];
for (const [label, ages, want] of cls) eq(`${JSON.stringify(label)} / ${JSON.stringify(ages)} reads ${want}`, V.classScriptBand(label, ages), want);

console.log("which classes read the easiest picture scripts");
const earlyCases = [
  ["Look 1", "5 - 6", true],          // Mars, live label
  ["OD L1", null, false],             // Venus, live label
  ["Reach Higher L3", null, false], ["OD L2", "11-14", false], ["OD L3", "9-12", false], ["IELTS Y1", null, false],
  ["Look 1", null, true], ["Look 2", null, true], ["Look", null, true], ["National Geographic Look, Level 1", null, true],
  ["Look 3", null, false], ["Look 3", "6-7", true], ["Look 1", "8-10", false],
  ["Reach Higher, Level 1", null, true], ["Reach Higher Starter", null, true], ["Reach Higher, Level 2", null, false],
  ["Oxford Discover 2nd edition, Level 1", "5-6", true], ["OD L1", "7-9", false],
  [null, "5-6", true], [null, "6-7", true], [null, "Grade 1", true], [null, "Grade 2", false], [null, "lớp 1", true],
  ["Phonics club", "6-7", true], ["Phonics club", null, false],
  ["IELTS Y1", "5-6", false], [null, null, false], ["", "", false],
];
for (const [label, ages, want] of earlyCases) eq(`${JSON.stringify(label)} / ${JSON.stringify(ages)}: ${want ? "the easiest ten" : "the whole band"}`, V.classReadsEarly(label, ages), want);
eq("a child's plausible age decides (under 7); else the class's", [
  V.childReadsEarly(5, false), V.childReadsEarly(6, false), V.childReadsEarly(6.9, false), V.childReadsEarly(7, true), V.childReadsEarly(12, true),
  V.childReadsEarly(null, true), V.childReadsEarly(null, false), V.childReadsEarly(3, true), V.childReadsEarly(25, false), V.childReadsEarly(NaN, true),
], [true, true, true, false, false, true, false, true, false, true]);

console.log("which band a child reads");
eq("a plausible age decides", [5, 6, 8, 9, 11, 12, 15, 19].map((a) => V.childScriptBand(a, "junior")), ["picture", "picture", "picture", "junior", "junior", "teen", "teen", "teen"]);
eq("8.9 and 11.5", [V.childScriptBand(8.9, "teen"), V.childScriptBand(11.5, "picture")], ["junior", "teen"]);
eq("an implausible or missing age: the class's band", [V.childScriptBand(1, "teen"), V.childScriptBand(4, "teen"), V.childScriptBand(20, "picture"), V.childScriptBand(null, "picture"), V.childScriptBand(NaN, "junior"), V.childScriptBand(undefined, "teen")], ["teen", "teen", "picture", "picture", "junior", "teen"]);
eq("a broken class band reads junior", V.childScriptBand(null, "adult"), "junior");

// ---------------------------------------------------------------- 4. the scripts
console.log("the scripts");
const words = (t) => V.wordCount(t);
const all = BANDS.flatMap((b) => SCRIPTS[b] ?? []);
eq("three bands and nothing else", Object.keys(SCRIPTS).sort(), [...BANDS].sort());
for (const b of BANDS) {
  const list = SCRIPTS[b] ?? [];
  eq(`${b}: 30 scripts`, list.length, 30);
  eq(`${b}: ids ${b}-01 to ${b}-30 in order`, list.map((s) => s.id), Array.from({ length: 30 }, (_, k) => `${b}-${String(k + 1).padStart(2, "0")}`));
  ok(`${b}: every id is a script id and names its band`, list.every((s) => V.isScriptId(s.id) && s.band === b && V.scriptBandOf(s.id) === b));
  ok(`${b}: every script has a short title, all different`, list.every((s) => typeof s.title === "string" && s.title.trim().length >= 3 && s.title.length <= 32) && new Set(list.map((s) => s.title.toLowerCase())).size === list.length);
  ok(`${b}: no two scripts share a line`, (() => { const seen = new Set(); for (const s of list) for (const l of s.lines) { const k = l.text.toLowerCase(); if (seen.has(k)) return false; seen.add(k); } return true; })());
}
ok("ids are unique across bands", new Set(all.map((s) => s.id)).size === all.length);

// Size of each band: lines, words a line, words in all.
const SIZE = {
  picture: { lines: [4, 6], lineWords: [2, 6], total: [14, 26] },
  junior: { lines: [3, 4], lineWords: [3, 14], total: [28, 40] },
  teen: { lines: [3, 4], lineWords: [3, 22], total: [38, 55] },
};
for (const b of BANDS) {
  const z = SIZE[b], list = SCRIPTS[b] ?? [];
  const lineCount = list.filter((s) => s.lines.length < z.lines[0] || s.lines.length > z.lines[1]).map((s) => `${s.id}: ${s.lines.length} lines`);
  ok(`${b}: ${z.lines[0]}-${z.lines[1]} lines a script`, lineCount.length === 0, bad(lineCount));
  const lineLen = list.flatMap((s) => s.lines.filter((l) => words(l.text) < z.lineWords[0] || words(l.text) > z.lineWords[1]).map((l) => `${s.id}: "${l.text}" (${words(l.text)})`));
  ok(`${b}: ${z.lineWords[0]}-${z.lineWords[1]} words a line`, lineLen.length === 0, bad(lineLen));
  const total = list.filter((s) => V.scriptWordCount(s) < z.total[0] || V.scriptWordCount(s) > z.total[1]).map((s) => `${s.id}: ${V.scriptWordCount(s)} words`);
  ok(`${b}: ${z.total[0]}-${z.total[1]} words a script`, total.length === 0, bad(total));
  const counts = list.map((s) => V.scriptWordCount(s));
  console.log(`     ${b}: ${Math.min(...counts)}-${Math.max(...counts)} words, mean ${(counts.reduce((x, y) => x + y, 0) / counts.length).toFixed(1)}`);
}
// Junior and teen lines are one sentence each.
const oneSentence = ["junior", "teen"].flatMap((b) => (SCRIPTS[b] ?? []).flatMap((s) => s.lines.filter((l) => !/[.!?]$/.test(l.text) || /[.!?]\s/.test(l.text)).map((l) => `${s.id}: "${l.text}"`)));
ok("junior and teen: one sentence a line", oneSentence.length === 0, bad(oneSentence));
const capital = all.flatMap((s) => s.lines.filter((l) => !/^[A-Z]/.test(l.text) || !/[.!?]$/.test(l.text)).map((l) => `${s.id}: "${l.text}"`));
ok("every line starts with a capital and ends a sentence", capital.length === 0, bad(capital));

// Pictures: one emoji from Unicode 11 or earlier (older tablets), single code point, no
// variation selector or joiner. Add to this list only an emoji first published in Emoji 11.0
// or earlier with its own colour presentation.
const EMOJI = new Set(Array.from(
  "🐱🐾🥛💤💛🚌🔴💨👋🐟🐠🌊👀🍎🍏💧😋😊☔👢🧥💦🧸⚽🚗🚂🤗🎉🌞🥚🥤🍞😁🎒🌳🏃😄🛁🧼🦶✨🌙⭐😪🌛" +
  "🐒🦁🦓🦒🌻🌹🌱🐸🐦📦🧀🤔🦷🍪🍌🐚🏊🏰🐮🐑🦆🐶🧦👕👖👟👪🍚📰🥁🎤🏪🤖👦🧩🌈🍊💜🚲🔔🐷🐔🐴🚜" +
  "🎂🎈🎁🥦🥕🌽🥒🥔📜👇💰📺🦉😴⛅⛄🌂🐜🍃🐝🐞🦋🏠🧽🐻🦊🐘🐢🍓🍉🚀🎨🎵🏫🍕🍦🐧🐼🐰🐭🐳🐙🦀🐌🌸🍂" +
  "🔥🌲🌴🍄🍰🍩🍫🍇🍋🍒🍍🍅🍳🥪🍵☕⏰📚📖📝🎮🎲🎸🎹🚕🚑🚒🚢⛵⛺🚁🏀🎾🏆👓🧤🧣👗👑🎩💡🔑🚪😀🙂😃💚💙" +
  "🍜🍲🌷🌼🐛🐤🛑",
));
ok("the emoji list itself: single code points, no selector or joiner", [...EMOJI].every((e) => Array.from(e).length === 1 && !/[️‍]/.test(e) && e.codePointAt(0) <= 0x1f9ff));
const pics = (SCRIPTS.picture ?? []).flatMap((s) => s.lines.filter((l) => typeof l.picture !== "string" || !EMOJI.has(l.picture)).map((l) => `${s.id}: "${l.text}" ${JSON.stringify(l.picture)}`));
ok("picture band: every line has one allowed emoji", pics.length === 0, bad(pics));
const otherPics = ["junior", "teen"].flatMap((b) => (SCRIPTS[b] ?? []).flatMap((s) => s.lines.filter((l) => l.picture !== undefined && !EMOJI.has(l.picture)).map((l) => `${s.id}: ${JSON.stringify(l.picture)}`)));
ok("junior and teen: a picture, when there is one, is an allowed emoji", otherPics.length === 0, bad(otherPics));
ok("picture band: a Vietnamese instruction under the English", (SCRIPTS.picture ?? []).every((s) => typeof s.vi === "string" && s.vi.trim().length >= 10 && /[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/i.test(s.vi) && /đọc/i.test(s.vi)));

// Easiest first (Mars, ages 5-6): scripts 01-10 use two to four words a line and short words.
const easy = (SCRIPTS.picture ?? []).slice(0, 10), rest = (SCRIPTS.picture ?? []).slice(10);
const easyLong = easy.flatMap((s) => s.lines.filter((l) => words(l.text) > 4).map((l) => `${s.id}: "${l.text}"`));
ok("picture 01-10: at most four words a line", easyLong.length === 0, bad(easyLong));
const easyWords = easy.flatMap((s) => s.lines.flatMap((l) => l.text.replace(/[^A-Za-z' ]/g, " ").split(/\s+/).filter((w) => w.replace(/'/g, "").length > 7).map((w) => `${s.id}: ${w}`)));
ok("picture 01-10: no word over seven letters", easyWords.length === 0, bad(easyWords));
const meanLine = (list) => { const ls = list.flatMap((s) => s.lines.map((l) => words(l.text))); return ls.reduce((x, y) => x + y, 0) / ls.length; };
ok("picture 11-30 read longer lines than 01-10", meanLine(rest) > meanLine(easy), `${meanLine(easy).toFixed(2)} then ${meanLine(rest).toFixed(2)}`);

// Long enough for the lesson monitor. It counts a reading's speech only in stretches of at least
// 1.5 s without a pause (scripts/lesson-monitor/enrol.py SETTINGS min_window_s; a pause of about
// 0.3 s ends a stretch), drops the first 0.5 s (rollcall.py trim_s) and needs 8 s of such
// stretches (rollcall.py script_min_speech_s). A child pauses between lines, so in the picture
// band every line must last 1.5 s on its own. Syllables are estimated (vowel groups, a silent
// final e / es / ed; it counts low on "lion", "violet"), and a line lasts its syllables over the
// band's reading speed, taken at the FAST end so a quicker reader still clears the floor.
const ENGINE = { stretchS: 1.5, trimS: 0.5, floorS: 8.0 };
const SPEED = { early: 3.0, picture: 3.5, junior: 4.0, teen: 4.5 }; // syllables a second
function syllables(word) {
  const w = String(word).toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  let n = ((/^y[aeiouy]/.test(w) ? w.slice(1) : w).match(/[aeiouy]+/g) || []).length;
  if (/[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w)) n -= 1;
  else if (/[^aeiouy]es$/.test(w) && !/(?:s|x|z|ch|sh|ce|ge|[^aeiouy]l)es$/.test(w)) n -= 1;
  else if (/[^aeiouy]ed$/.test(w) && !/[td]ed$/.test(w)) n -= 1;
  return Math.max(1, n);
}
const lineSyl = (t) => String(t).split(/\s+/).reduce((n, w) => n + syllables(w), 0);
eq("the syllable estimate", ["cat", "apple", "smiles", "boxes", "orange", "measure", "jumped", "wanted", "yellow", "television", "vegetables"].map(syllables), [1, 2, 1, 2, 2, 2, 1, 2, 2, 4, 4]);
const speedOf = (s) => (s.band === "picture" ? (Number(s.id.slice(-2)) <= 10 ? SPEED.early : SPEED.picture) : SPEED[s.band]);
const cleanS = (s) => Math.max(0, s.lines.map((l) => lineSyl(l.text) / speedOf(s)).filter((d) => d >= ENGINE.stretchS).reduce((a, b) => a + b, 0) - ENGINE.trimS);
const shortLines = (SCRIPTS.picture ?? []).flatMap((s) => s.lines.filter((l) => lineSyl(l.text) / speedOf(s) < ENGINE.stretchS).map((l) => `${s.id}: "${l.text}" (${lineSyl(l.text)} syllables)`));
ok(`picture: every line lasts ${ENGINE.stretchS} s read without stopping (01-10 at ${SPEED.early}, 11-30 at ${SPEED.picture} syllables a second)`, shortLines.length === 0, bad(shortLines));
for (const b of BANDS) {
  const list = SCRIPTS[b] ?? [];
  const thin = list.filter((s) => cleanS(s) < ENGINE.floorS).map((s) => `${s.id}: ${cleanS(s).toFixed(1)} s`);
  ok(`${b}: every script gives the monitor ${ENGINE.floorS} s of speech after the ${ENGINE.trimS} s trim`, thin.length === 0, bad(thin));
  const cs = list.map(cleanS), sy = list.map((s) => s.lines.reduce((n, l) => n + lineSyl(l.text), 0));
  console.log(`     ${b}: ${Math.min(...sy)}-${Math.max(...sy)} syllables, ${Math.min(...cs).toFixed(1)}-${Math.max(...cs).toFixed(1)} s counted at the fast end`);
}
const thinEasy = easy.filter((s) => s.lines.reduce((n, l) => n + lineSyl(l.text), 0) < 30).map((s) => s.id);
ok("picture 01-10: at least thirty syllables a script, even with short words", thinEasy.length === 0, bad(thinEasy));

// The school's own words: letters and plain punctuation only (no digits), no names, no brands, no song lines.
const allText = (s) => [s.title, ...s.lines.map((l) => l.text)].join(" ");
const chars = all.flatMap((s) => [s.title, ...s.lines.map((l) => l.text)].filter((t) => !/^[A-Za-z ,.!?':;]+$/.test(t)).map((t) => `${s.id}: "${t}"`));
ok("letters and plain punctuation only (no digits, no dashes, no curly quotes)", chars.length === 0, bad(chars));
ok("no digit anywhere, the Vietnamese line included", all.every((s) => !/[0-9]/.test(JSON.stringify({ ...s, id: "" }))));
// A capital inside a sentence is a name or a brand; only these may have one.
const CAPS_OK = /^(?:I|I'm|I'll|I've|I'd|English|Vietnamese|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days?)$/;
const midCaps = all.flatMap((s) => s.lines.flatMap((l) => {
  const toks = l.text.split(/\s+/); const out = [];
  toks.forEach((t, i) => { const w = t.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, ""); const start = i === 0 || /[.!?]$/.test(toks[i - 1]); if (!start && /^[A-Z]/.test(w) && !CAPS_OK.test(w)) out.push(`${s.id}: ${w}`); });
  return out;
}));
ok("no capital inside a sentence but I, English and the days (no names, no brands)", midCaps.length === 0, bad(midCaps));
// Given names (English and Vietnamese) that are not also English words, and brands.
const NAMES = ("minh linh huy tuan trang ngoc phuong duc khanh thao nhi quang thu hieu dung hai vy hoa lan nam bao tam tien thanh trung dat giang hanh hien hoang khoa kien loan nga nguyen tran pham phong quynh thuy tung uyen viet vinh yen chau cuong diep hang hau hue huong khang lam lien loc luan ly nhung oanh phuc quan sang tai tho thien thinh toan tri tu tuyet van xuan " +
  "tom ben sam lily emma mia anna tim kim lucy sophie olivia liam noah oliver harry james john mary david peter paul sarah kate alex leo mike nick bob jane jenny amy lisa linda susan tony andy daniel jessica sophia ella chloe ethan jacob lucas henry jack max").split(/\s+/);
const BRANDS = "tiktok youtube facebook zalo google iphone ipad lego coca pepsi nike adidas netflix minecraft roblox disney pokemon barbie mcdonald kfc samsung instagram whatsapp messenger honda yamaha vinfast shopee lazada toyota oreo nutella starbucks".split(/\s+/);
const nameHits = all.flatMap((s) => allText(s).toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter((w) => NAMES.includes(w) || BRANDS.includes(w)).map((w) => `${s.id}: ${w}`));
ok("no given names and no brands", nameHits.length === 0, bad(nameHits));
// A few well-known children's song lines, as a tripwire: the scripts are our own words.
const SONGS = ["twinkle twinkle", "old macdonald", "itsy bitsy", "head shoulders knees", "baa baa black sheep", "what does the fox say", "row row row your boat", "wheels on the bus", "happy and you know it", "sing a rainbow", "little star", "five little", "ten little", "humpty dumpty", "the farmer in the dell", "jack and jill", "london bridge"];
const songHits = all.flatMap((s) => { const t = allText(s).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " "); return SONGS.filter((x) => t.includes(x)).map((x) => `${s.id}: ${x}`); });
ok("no line from a well-known song", songHits.length === 0, bad(songHits));

// ---------------------------------------------------------------- 5. sounds
// Orthographic proxies, word by word: a script "has" a sound when one of its words is
// spelt in a way that says it. Crude on purpose (no dictionary); the lists of exceptions
// hold the spellings that look like a sound and are not.
console.log("sounds");
const DH_WORDS = new Set("the this that these those then than there their theirs they them themselves though thus with without within together other others another mother father brother brothers grandfather grandmother weather feather feathers rather whether either neither breathe smooth clothes".split(" "));
const HARD_CH = new Set("school schools chords character chorus stomach technology echo schedule mechanic ache chemistry orchestra machine machines chef".split(" "));
const HARD_G = new Set("get gets getting give gives giving girl girls gift gifts together forget forgets begin beginning finger fingers tiger tigers geese gear eager longer younger stronger bigger biggest longest strongest youngest singer target hunger anger forgive".split(" "));
const ZH = (w) => /[aeiou]sure|[aeiou]sion|usual|casual|visual|beige|garage/.test(w);
const SOUNDS = {
  "TH (think)": (w) => /th/.test(w) && !DH_WORDS.has(w),
  "DH (this)": (w) => DH_WORDS.has(w),
  "SH": (w) => /sh|tion|cial|tial|cious|tience|ocean|sugar|^sure$/.test(w) && !ZH(w),
  "ZH (measure)": ZH,
  "CH": (w) => /ch|ture/.test(w) && !HARD_CH.has(w),
  "J (jump, orange)": (w) => /j|dge|ge|gi|gy/.test(w) && !HARD_G.has(w),
  "V": (w) => /v/.test(w),
  "W": (w) => /^(?!wr|who|whol)w|qu|[^aeiou]w[aeiou]/.test(w),
  "R": (w) => /r[aeiouy]/.test(w),
  "L": (w) => /^l|l[aeiouy]/.test(w),
  "Z": (w) => /z|[aeiou]s[aeiou]|[aeiouybdglmnrv]s$|es$/.test(w),
  "NG": (w) => /ng/.test(w),
  "final -st": (w) => /sts?$/.test(w),
  "final -ks / x": (w) => /x|ks$|kes$|cts$/.test(w),
  "final -ts": (w) => /ts$|tes$/.test(w),
  "final -nd": (w) => w !== "and" && /nds?$|ned$/.test(w),
  "final -lt / -ld": (w) => /l[td]s?$/.test(w),
  "OY (boy)": (w) => /oy|oi(?!ng$)/.test(w),
  "long EE (sheep)": (w) => /ee|ea[^dr]|ea$|^(?:me|he|she|we|be)$/.test(w),
  "short I (ship)": (w) => /i(?:ck|ll|ss|tt|ng|nk|sh|th|ft|lk|mp|nt|st|tch|[bdgmpstvxz])$|^i[nstf]$/.test(w),
};
const HARD = ["TH (think)", "DH (this)", "SH", "ZH (measure)", "CH", "J (jump, orange)", "V", "W", "R", "L", "final -st", "final -ks / x", "final -ts", "final -nd", "final -lt / -ld", "OY (boy)", "long EE (sheep)", "short I (ship)"];
// Fewest scripts (of 30) a sound must appear in, per band. ZH and OY are rare in easy English;
// the scripts place them on purpose (treasure, measure, usually, television; boy, toy, coins, noise).
const MIN_SCRIPTS = {
  picture: { default: 10, "ZH (measure)": 4, "OY (boy)": 4, "final -ts": 6, "final -lt / -ld": 4, "CH": 8, "J (jump, orange)": 6 },
  junior: { default: 12, "ZH (measure)": 6, "OY (boy)": 6, "final -ts": 8, "final -lt / -ld": 6, "J (jump, orange)": 8 },
  teen: { default: 12, "ZH (measure)": 6, "OY (boy)": 6, "final -ts": 8, "final -lt / -ld": 6, "J (jump, orange)": 8 },
};
const MIN_PER_SCRIPT = { picture: 7, junior: 10, teen: 11 };
const wordsOf = (s) => s.lines.flatMap((l) => l.text.toLowerCase().replace(/[^a-z' ]/g, " ").replace(/'/g, "").split(/\s+/).filter(Boolean));
for (const b of BANDS) {
  const list = SCRIPTS[b] ?? [];
  const has = list.map((s) => { const ws = wordsOf(s); return Object.fromEntries(Object.entries(SOUNDS).map(([k, f]) => [k, ws.filter(f).length])); });
  const row = [];
  for (const k of HARD) {
    const n = has.filter((h) => h[k] > 0).length, total = has.reduce((x, h) => x + h[k], 0);
    const min = MIN_SCRIPTS[b][k] ?? MIN_SCRIPTS[b].default;
    row.push(`${k} ${n}/${total}`);
    ok(`${b}: ${k} in at least ${min} scripts`, n >= min, `${n} scripts, ${total} words`);
  }
  console.log(`     ${b} (scripts/words): ${row.join(", ")}`);
  const thin = list.map((s, i) => [s.id, HARD.filter((k) => has[i][k] > 0).length]).filter(([, n]) => n < MIN_PER_SCRIPT[b]).map(([id, n]) => `${id}: ${n}`);
  if (process.env.VOICE_SCRIPTS_VERBOSE) list.forEach((s, i) => console.log(`     ${s.id}: ${HARD.filter((k) => has[i][k] > 0).length} has ${HARD.filter((k) => has[i][k] > 0).join(", ")}`));
  ok(`${b}: every script mixes at least ${MIN_PER_SCRIPT[b]} of the ${HARD.length} hard sounds`, thin.length === 0, bad(thin));
  const coverage = Object.keys(SOUNDS).filter((k) => has.every((h) => h[k] === 0));
  ok(`${b}: every sound proxy appears somewhere in the band`, coverage.length === 0, bad(coverage));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
