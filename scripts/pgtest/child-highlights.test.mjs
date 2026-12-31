// Each child's part of a lesson report, from that child's own lines of the lesson (owner, 11 Dec 2026: "the
// individual student highlight is very shallow ... it must contain real details from the class"). No database:
//   - supabase/functions/_lib/child-highlights.ts: whose line is whose (a named voice and a tap are sure, the seat
//     is not), what is noise, what may be quoted, the text the model reads, the check on what it writes back (the
//     app copies every quote; a sentence with nothing under it is dropped), the fixed rules that write when no
//     model did, and the note that says why a child has little.
//   - src/lib/childPartEvidence.ts: the review page's words about it.
//   - src/lib/lessonReportApproval.ts: the evidence is staff only; a family's part is the same fields as before.
// Every lesson, name and sentence below is made up.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
// Compared with keys in order, so the order a part's keys were written in is not part of the contract.
const canon = (v) => Array.isArray(v) ? v.map(canon)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
const eq = (n, g, w) => { const a = JSON.stringify(canon(g)), b = JSON.stringify(canon(w)); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "child-highlights-"));
const source = {};
async function load(rel, name) {
  const src = readFileSync(resolve(repo, rel), "utf8");
  source[name] = src;
  ok(`${rel} imports nothing`, !/^\s*import\s/m.test(src));
  const out = join(dir, name);
  writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
  return import(pathToFileURL(out).href);
}
const E = await load("supabase/functions/_lib/child-highlights.ts", "engine.mjs");
const P = await load("src/lib/childPartEvidence.ts", "page.mjs");
const A = await load("src/lib/lessonReportApproval.ts", "approval.mjs");
ok("the engine writes nothing to the log (a child's words never reach it)", !/console\s*\./.test(source["engine.mjs"]));

// ---------------------------------------------------------------- a made-up lesson: the school garden
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const [MAI, ROCKET, BAO, AN, KIM, LINH] = [1, 2, 3, 4, 5, 6].map(id);
const kid = (student_id, name, o = {}) => ({ student_id, name, nicknames: [], attendance: "Present", points: 0, awards: [], work: [], mic: null, last_focus: "", ...o });
const CLASS = () => [
  kid(MAI, "Mai Tran", { nicknames: ["Mai"], points: 20, awards: [{ points: 10, note: "full sentence" }, { points: 10, note: "full sentence" }],
    work: [{ work_id: "w1", text: "My plant is small.  It need sun every day." }], mic: 1 }),
  kid(ROCKET, "Rocket", { points: 10, awards: [{ points: 10, note: "" }], mic: 2 }),
  kid(BAO, "Bao Le", { mic: 3 }),
  kid(AN, "An Vu", { nicknames: ["An"], attendance: "Absent" }),
  kid(KIM, "Kim Do"),
  kid(LINH, "Linh Pham", { points: 5, awards: [{ points: 5, note: "helping" }], mic: 4 }),
];
const T = {
  intro: "Today we talk about the school garden.",
  why: "Mai, why do plants need the sun?",
  because: "Because the plant make food from the sun light",
  grandma: "My grandma grow tomato in a big pot",
  reply: "So that is not a tree, I'm talking about the small plants",
  flowers: "I water the flowers every morning",
  read: "Rocket, read number two.",
  seed: "The seed need water and warm soil",
  ship: "Very good. A rocket ship cannot grow a seed.",
  sit: "Okay, sit down now. Well done.",
  home: "What can we plant at home?",
  beans: "We can plant the beans when the weather is warm",
  baoCall: "Bao Le, what do you think?",
  bao: "I think we should plant more flowers",
  baoReply: "Yes, very good, so we plant more of them.",
  forget: "If we forget the water the plant will be sad",
  pencil: "Bao Le take my pencil",
  rough: "You are stupid",
  unsure: "Flower is go up to the sky",
  chorus: "Plants need sun and water",
  idea: "Who can tell me one more idea?",
  weeds: "We should pull the weeds after the rain stops",
  mango: "Teacher, can we plant a mango tree?",
  anAway: "An is not here today.",
  apple: "Eat an apple every day.",
  loop: "the green leaf the green leaf the green leaf the green leaf",
  viet: "Mình không biết",
  hot: "It is very hot",
  books: "Open your books to the garden page.",
  alive: "Plants are alive",
  roses: "I love the red roses so much!",
};
// [start s, end s, track, words, { T: the teacher's mic, g: voice group, u: unsure, own: [child, how the database ties it] }]
const GARDEN = [
  [10, 13, "teacher", T.intro, { T: 1 }],
  [14, 17, "teacher", T.why, { T: 1 }],
  [18, 22, "mic1", T.because, { g: "G1", own: [MAI, "named"] }],
  [18.4, 22, "room", T.because],
  [23, 26, "mic1", T.grandma, { own: [MAI, "seat"] }],
  [26.5, 30, "mic1", T.reply, { own: [MAI, "seat"] }],
  [31, 33, "mic1", T.flowers, { own: [MAI, "seat"] }],
  [40, 43, "teacher", T.read, { T: 1 }],
  [44, 47, "mic2", T.seed, { g: "G2", own: [ROCKET, "tapped"] }],
  [48, 50, "teacher", T.ship, { T: 1 }],
  [50.5, 52.5, "mic2", T.seed, { g: "G2", own: [ROCKET, "tapped"] }],
  [53, 55, "mic2", T.sit, { own: [ROCKET, "seat"] }],
  [60, 61.5, "teacher", "Say soil.", { T: 1 }],
  [62, 63, "mic1", "Soil", { g: "G1", own: [MAI, "named"] }],
  [70, 73, "teacher", T.home, { T: 1 }],
  [74, 78, "mic1", T.beans, { g: "G1", own: [MAI, "named"] }],
  [79, 80.5, "teacher", T.baoCall, { T: 1 }],
  [81, 85, "mic3", T.bao, { own: [BAO, "seat"] }],
  [86, 89, "mic3", T.baoReply, { own: [BAO, "seat"] }],
  [95, 99, "mic1", T.forget, { g: "G1", own: [MAI, "named"] }],
  [102, 105, "mic1", T.pencil, { g: "G1", own: [MAI, "named"] }],
  [110, 112, "mic2", T.rough, { g: "G2", own: [ROCKET, "tapped"] }],
  [115, 118, "mic2", T.unsure, { g: "G2", u: 1, own: [ROCKET, "tapped"] }],
  [120, 121, "mic2", "seed seed seed", { g: "G2", own: [ROCKET, "tapped"] }],
  [130, 132, "mic4", T.chorus, { own: [LINH, "seat"] }],
  [130.5, 132, "mic3", T.chorus, { own: [BAO, "seat"] }],
  [131, 132.5, "mic2", T.chorus, { own: [ROCKET, "seat"] }],
  [140, 143, "teacher", T.idea, { T: 1 }],
  [144, 148, "mic4", T.weeds, { own: [LINH, "seat"] }],
  [150, 153, "mic4", T.mango, { own: [LINH, "seat"] }],
  [160, 163, "teacher", T.anAway, { T: 1 }],
  [165, 167, "teacher", T.apple, { T: 1 }],
  [170, 171, "room", "..."],
  [172, 174, "room", "Спасибо большое"],
  [175, 178, "room", T.loop],
  [180, 182, "room", T.viet],
  [185, 187, "mic3", T.hot, { g: "G7" }],
  [190, 193, "mic2", T.books, { g: "G9", own: [ROCKET, "seat"] }],
  [200, 202, "teacher", T.alive, { T: 1 }],
  [202.5, 204, "mic1", T.alive, { g: "G1", own: [MAI, "named"] }],
  [210, 213, "mic1", T.roses, { g: "G1", own: [MAI, "named"] }],
];
/** What the draft function hands the engine: the monitor report's body, the database's "whose line" rows, the class. */
function input(rows, o = {}) {
  const lines = [], owned = [];
  for (const [t, e, src, text, x = {}] of rows) {
    lines.push({ t, e, text, src, ...(x.T ? { who: "T" } : {}), ...(x.g ? { g: x.g } : {}), ...(x.u ? { u: true } : {}), ...(x.f ? { f: true } : {}) });
    if (x.own) owned.push({ student_id: x.own[0], t_ms: Math.round(t * 1000), text, how: x.own[1] });
  }
  return {
    body: { lines, mics: { teacher_worn: o.worn ?? true, settings: o.trusted ? { teacher_ref: { ok: true, reason: "" } } : (o.settings ?? {}) } },
    owned, groups: o.groups ?? { G1: "child", G2: "child", G9: "teacher" }, children: o.children ?? CLASS(),
    targets: o.targets ?? ["soil", "seed", "weather"],
    lesson: { class_name: "Maple", date: "2026-12-10", plan: ["Unit 4: In the garden", "Speaking: why plants need the sun"] },
    unanswered_voices: o.voices ?? 2,
  };
}
const texts = (xs) => xs.map((l) => l.text);
const tools = (ev) => ({
  line: (text, nth = 0) => ev.lines.filter((l) => l.text === text)[nth],
  ord: (text, nth = 0) => ev.lines.filter((l) => l.text === text)[nth].ord,
  pack: (sid) => ev.packs.find((p) => p.rec.student_id === sid),
});
const part = (parts, sid) => parts.find((p) => p.student_id === sid);
const VOICES = " 2 voices of this lesson are not named yet: name them, then write the children's parts again.";

const ev = E.childEvidence(input(GARDEN));
const { line, ord, pack } = tools(ev);
const evT = E.childEvidence(input(GARDEN, { trusted: true }));
const TT = tools(evT);

// ---------------------------------------------------------------- 1. whose line is whose, and what is noise
{
  eq("children get codes in class order", ev.packs.map((p) => [p.code, p.rec.name]),
    [["C1", "Mai Tran"], ["C2", "Rocket"], ["C3", "Bao Le"], ["C4", "An Vu"], ["C5", "Kim Do"], ["C6", "Linh Pham"]]);
  eq("unverified mic-seat lines are never auto-trusted, even when the teacher's mic worked as a reference",
    [ev.seatTrusted, evT.seatTrusted, E.childEvidence(input(GARDEN, { settings: { teacher_ref: { ok: false, reason: "silent" } } })).seatTrusted], [false, false, false]);
  eq("a voice the teacher named and a tap are sure; the seat alone is only the child's mic",
    [line(T.because).kind, line(T.because).how, line(T.seed).kind, line(T.seed).how, line(T.grandma).kind], ["sure", "named", "sure", "tapped", "mic"]);
  eq("the teacher's mic is the teacher, and so is a voice named as the teacher at a child's mic (the seat does not make it the child's)",
    [line(T.why).kind, line(T.books).kind, line(T.books).who], ["T", "T", null]);
  eq("a voice nobody named at a mic is some child; the room is nobody known", [line(T.hot).kind, line(T.viet).kind], ["kids", "room"]);
  eq("noise: no letters, another script, one word looping, a phrase looping. Vietnamese is speech",
    ["...", "Спасибо большое", "seed seed seed", T.loop, T.viet].map((t) => line(t).junk), [true, true, true, true, false]);
  eq("the same words on the room mic a moment later are an echo; the child's line stays", [line(T.because, 0).echo, line(T.because, 1).echo], [false, true]);
  eq("the same child with the same words again within half a minute said it once", [line(T.seed, 0).echo, line(T.seed, 1).echo], [false, true]);
  eq("the same words on three mics at once are the class: the first is a chorus, the rest its echoes",
    [line(T.chorus, 0).chorus, line(T.chorus, 0).echo, line(T.chorus, 1).echo, line(T.chorus, 2).echo], [true, false, true, true]);
  eq("a word said after the teacher is a repeat, not an echo", [line("Soil").repeat, line("Soil").echo, line(T.alive, 1).repeat, line(T.alive, 1).echo, line(T.alive, 0).repeat],
    [true, false, true, false, false]);
  eq("rough words are marked", [line(T.rough).rough, line(T.because).rough], [true, false]);

  eq("a name set off by a comma is a call; a name in a sentence is about the child",
    [line(T.why).calls, line(T.read).calls, line(T.baoCall).calls, line(T.anAway).about, line(T.anAway).calls], [["C1"], ["C2"], ["C3"], ["C4"], []]);
  eq("a name that is an ordinary word is not the child (a rocket ship, an apple)", [line(T.ship).about, line(T.apple).about], [[], []]);
  eq("a child's own line that names a classmate is about the classmate", line(T.pencil).about, ["C3"]);

  const names = E.childEvidence(input([
    [1, 3, "teacher", "Mai you read the next one", { T: 1 }],
    [5, 7, "teacher", "Mai will go and get the watering can", { T: 1 }],
    [9, 11, "teacher", "Rocket people live in space", { T: 1 }],
    [13, 15, "teacher", "I like this rocket very much", { T: 1 }],
    [17, 19, "teacher", "Thank you, Linh Pham.", { T: 1 }],
    [21, 23, "teacher", "The mai tree has yellow flowers", { T: 1 }],
    [25, 27, "teacher", "Is linh pham ready?", { T: 1 }],
    [29, 31, "teacher", "Maize is a plant. Remain seated.", { T: 1 }],
  ]));
  eq("a name that opens a line before an order is a call; before a plain verb it is about; inside another word it is nothing",
    names.lines.map((l) => [l.calls, l.about]),
    [[["C1"], ["C1"]], [[], ["C1"]], [[], []], [[], []], [["C6"], ["C6"]], [[], []], [[], ["C6"]], [[], []]]);
}

// ---------------------------------------------------------------- 2. what may be quoted
{
  eq("Mai, sure: her named lines that are clear and name no classmate", texts(pack(MAI).sure), [T.because, "Soil", T.beans, T.forget, T.alive, T.roses]);
  eq("Mai, heard at the mic: unverified seat lines are never auto-quotable", texts(pack(MAI).mic), []);
  eq("Mai, maybe hers (for the teacher to judge): clear lines at her mic without voice verification", texts(pack(MAI).maybe), [T.grandma, T.flowers]);
  eq("Mai, lines that name her, and the line tied to her that cannot be quoted (it names a classmate)", [texts(pack(MAI).about), pack(MAI).unusable], [[T.why], 1]);
  eq("the teacher's reply heard at the child's mic is never the child's, in any list",
    [line(T.reply).tier, line(T.baoReply).tier, line(T.sit).tier, [MAI, BAO, ROCKET].some((k) => texts(pack(k).maybe).some((t) => [T.reply, T.baoReply, T.sit].includes(t)))],
    [null, null, null, false]);
  eq("Rocket: the tapped line once; the said-again copy, the rough, the unclear and the noise are tied but not quotable",
    [texts(pack(ROCKET).sure), texts(pack(ROCKET).mic), texts(pack(ROCKET).maybe), texts(pack(ROCKET).about), pack(ROCKET).unusable], [[T.seed], [], [], [T.read], 4]);
  eq("unclear, rough, noise and echo lines have no tier", [line(T.unsure).tier, line(T.rough).tier, line("seed seed seed").tier, line(T.seed, 1).tier, line(T.because, 1).tier], [null, null, null, null, null]);
  eq("Bao: no voice named, so the unverified seat answer after the teacher's call waits in maybe (never auto-quoted)",
    [texts(pack(BAO).sure), texts(pack(BAO).mic), texts(pack(BAO).about), texts(pack(BAO).maybe)], [[], [], [T.baoCall], [T.bao]]);
  eq("Linh: lines at the mic only, so nothing auto-quotable; two lines for the teacher to judge. The chorus is not one",
    [texts(pack(LINH).sure), texts(pack(LINH).mic), texts(pack(LINH).maybe)], [[], [], [T.weeds, T.mango]]);
  eq("how much there is: rich (three full sentences of their own), some, thin (teacher call or points only), none, absent",
    ev.packs.map((p) => p.level), ["rich", "some", "thin", "absent", "none", "thin"]);

  eq("even with the monitor's teacher_ref ok, unverified lines at a child's mic stay in maybe rather than auto-quoting",
    [texts(TT.pack(MAI).mic), texts(TT.pack(ROCKET).mic), texts(TT.pack(BAO).mic), texts(TT.pack(LINH).mic), texts(TT.pack(MAI).maybe), texts(TT.pack(LINH).maybe)],
    [[], [], [], [], [T.grandma, T.flowers], [T.weeds, T.mango]]);
  eq("... and the levels keep unverified seats thin until verified", evT.packs.map((p) => p.level), ["rich", "some", "thin", "absent", "none", "thin"]);

  const A1 = id(7), B1 = id(8);
  const two = () => [kid(A1, "Hoa Bui", { mic: 1 }), kid(B1, "Nam Cao", { mic: 2 })];
  const run = (rows) => tools(E.childEvidence(input(rows, { children: two(), groups: { G1: "child" } }))).pack(A1);
  eq("unverified mic lines adjacent to a sure line or after a teacher call go to maybe only, never may-quote",
    [texts(run([[1, 4, "mic1", "My dog like to eat the grass", { own: [A1, "seat"] }], [9, 12, "mic1", "That dog is very funny", { g: "G1", own: [A1, "named"] }]]).mic),
      texts(run([[1, 4, "mic1", "My dog like to eat the grass", { own: [A1, "seat"] }], [9, 12, "mic1", "That dog is very funny", { g: "G1", own: [A1, "named"] }]]).maybe),
      texts(run([[5, 8, "teacher", "Hoa Bui, what is in the garden?", { T: 1 }], [9, 12, "mic1", "There are many red flowers", { own: [A1, "seat"] }]]).mic),
      texts(run([[5, 8, "teacher", "Hoa Bui, what is in the garden?", { T: 1 }], [9, 12, "mic1", "There are many red flowers", { own: [A1, "seat"] }]]).maybe)],
    [[], ["My dog like to eat the grass"], [], ["There are many red flowers"]]);

  // Echo between tracks and children.
  const X = "The bee is on the yellow flower";
  const rev = tools(E.childEvidence(input([[5, 8, "room", X], [5.3, 8, "mic1", X, { g: "G1", own: [A1, "named"] }]], { children: two() })));
  eq("the room heard it first: still the room's copy is the echo, and the child's line is quotable", [rev.line(X, 0).echo, rev.line(X, 1).echo, texts(rev.pack(A1).sure)], [true, false, [X]]);
  const both = tools(E.childEvidence(input([[5, 8, "mic1", X, { g: "G1", own: [A1, "named"] }], [5.5, 8, "mic2", X, { g: "G2", own: [B1, "named"] }]], { children: two() })));
  eq("the same words tied to two children at once are neither's", [texts(both.pack(A1).sure), texts(both.pack(B1).sure), both.pack(A1).unusable, both.pack(B1).unusable], [[], [], 1, 1]);

  // Which row of the database belongs to which line; an unworn teacher's mic; a way of tying nobody knows yet.
  const twice = tools(E.childEvidence(input([[5, 8, "mic1", X], [50, 53, "mic1", X]], { children: two() })));
  twice.ev = E.childEvidence({ ...input([[5, 8, "mic1", X], [50, 53, "mic1", X]], { children: two() }), owned: [{ student_id: A1, t_ms: 50001, text: X, how: "named" }] });
  eq("a row ties the line at its own time, not another line with the same words", twice.ev.lines.map((l) => [l.kind, l.who]), [["kids", null], ["sure", A1]]);
  // Two tracks with the same words at the same moment, each tied to its own child: each line takes its own row. Taking
  // the first row twice would hand both lines to one child, and the other child's name on those words would be lost.
  const same = (rows) => { const got = E.childEvidence(input(rows, { children: two() })); return { ev: got, ...tools(got) }; };
  const seatThenNamed = same([[5, 8, "mic2", X, { own: [B1, "seat"] }], [5, 8, "mic1", X, { g: "G1", own: [A1, "named"] }]]);
  eq("the same words at the same moment on two tracks: the voice the teacher named keeps the line, whichever track comes first",
    [seatThenNamed.ev.lines.map((l) => [l.who, l.kind, l.echo]), texts(seatThenNamed.pack(A1).sure), texts(seatThenNamed.pack(B1).mic),
      texts(same([[5, 8, "mic1", X, { g: "G1", own: [A1, "named"] }], [5, 8, "mic2", X, { own: [B1, "seat"] }]]).pack(A1).sure)],
    [[[B1, "mic", true], [A1, "sure", false]], [X], [], [X]]);
  const namedTwice = same([[5, 8, "mic1", X, { g: "G1", own: [A1, "named"] }], [5, 8, "mic2", X, { g: "G2", own: [B1, "named"] }]]);
  eq("... and named as two children at that same moment they are neither's, as at any other moment",
    [namedTwice.ev.lines.map((l) => l.who), texts(namedTwice.pack(A1).sure), texts(namedTwice.pack(B1).sure)], [[A1, B1], [], []]);
  const worn = (w) => E.childEvidence(input([[5, 8, "teacher", "I can see a red bird", { T: 1, own: [A1, "tapped"] }]], { children: two(), worn: w })).lines[0];
  eq("a tap on the teacher's mic track counts only when the teacher was not wearing it", [worn(true).kind, worn(true).who, worn(false).kind, worn(false).who], ["T", null, "sure", A1]);
  const how = (trusted) => E.childEvidence(input([[5, 8, "mic1", "I can see a red bird", { own: [A1, "voice_match"] }]], { children: two(), trusted })).packs[0];
  eq("any other way of tying a line is weighed like the seat, never as sure or auto-quotable", [texts(how(false).sure), texts(how(false).mic), texts(how(true).sure), texts(how(true).mic), texts(how(true).maybe)], [[], [], [], [], ["I can see a red bird"]]);
  eq("a row for a child outside the class, and a body with no lines, are nothing",
    [E.childEvidence({ ...input([[5, 8, "mic1", X]], { children: two() }), owned: [{ student_id: id(9), t_ms: 5000, text: X, how: "named" }] }).lines[0].who,
      E.childEvidence({ ...input([], { children: two() }), body: null }).lines.length, E.childEvidence({ ...input([], { children: two() }), body: null }).packs.map((p) => p.level)],
    [null, 0, ["none", "none"]]);
}

// ---------------------------------------------------------------- 3. the fixed rules (no model)
const rules = E.checkChildren(null, ev);
const rulesT = E.checkChildren(null, evT);
{
  eq("every child of the class gets an entry, in class order", rules.map((p) => p.student_id), [MAI, ROCKET, BAO, AN, KIM, LINH]);
  eq("the rules copy the child's two best sure lines in the lesson's order, then the points",
    part(rules, MAI).highlight, "In this lesson Mai Tran said: “We can plant the beans when the weather is warm” and “If we forget the water the plant will be sad”. Mai Tran earned 20 points in this lesson.");
  eq("... and say the same in Vietnamese, the child's English kept",
    part(rules, MAI).highlight_vi, "Trong buổi học, Mai Tran đã nói: “We can plant the beans when the weather is warm” và “If we forget the water the plant will be sad”. Mai Tran được 20 điểm trong buổi học này.");
  eq("the rules never write a focus", rules.map((p) => p.focus_next + p.focus_next_vi).join(""), "");
  eq("what the part stands on, for the teacher: each line's time, how it is tied, what was said just before; and the mic lines left to judge",
    part(rules, MAI).evidence, { level: "rich", by: "rules", focus_by: "", note: "",
      used: [{ t: 74, quote: T.beans, how: "named", after: T.home }, { t: 95, quote: T.forget, how: "named", after: T.baoReply }, { t: -1, quote: "20 points", how: "points" }],
      maybe: [{ t: 23, text: T.grandma }, { t: 31, text: T.flowers }] });
  eq("one sure line is one quote", [part(rules, ROCKET).highlight, part(rules, ROCKET).highlight_vi],
    ["In this lesson Rocket said: “The seed need water and warm soil”. Rocket earned 10 points in this lesson.", "Trong buổi học, Rocket đã nói: “The seed need water and warm soil”. Rocket được 10 điểm trong buổi học này."]);
  eq("... with its evidence and why there is so little", part(rules, ROCKET).evidence, { level: "some", by: "rules", focus_by: "", maybe: [],
    used: [{ t: 44, quote: T.seed, how: "tapped", after: T.read }, { t: -1, quote: "10 points", how: "points" }], note: `Only 1 clear line is tied to Rocket.${VOICES}` });
  eq("a line heard at a mic is never copied by the rules: Bao's part stays empty, the line is offered to the teacher, and the note says why",
    part(rules, BAO), { student_id: BAO, highlight: "", highlight_vi: "", focus_next: "", focus_next_vi: "",
      evidence: { level: "thin", by: "none", focus_by: "", used: [], maybe: [{ t: 81, text: T.bao }], note: `Bao Le had mic 3, but in this recording the teacher's voice is on the children's mics too, so words heard there are not quoted as Bao Le's.${VOICES}` } });
  eq("an absent child gets nothing, and no note", part(rules, AN), { student_id: AN, highlight: "", highlight_vi: "", focus_next: "", focus_next_vi: "",
    evidence: { level: "absent", by: "none", focus_by: "", used: [], maybe: [], note: "" } });
  eq("a child with nothing gets no padding, and the teacher is told what would give more", part(rules, KIM), { student_id: KIM, highlight: "", highlight_vi: "", focus_next: "", focus_next_vi: "",
    evidence: { level: "none", by: "none", focus_by: "", used: [], maybe: [], note: `Nothing in the recording is tied to Kim Do: no microphone on the board and no voice named as Kim Do.${VOICES}` } });
  eq("a child with points only gets the points, from the records", part(rules, LINH), { student_id: LINH, highlight: "Linh Pham earned 5 points in this lesson.", highlight_vi: "Linh Pham được 5 điểm trong buổi học này.",
    focus_next: "", focus_next_vi: "", evidence: { level: "thin", by: "records", focus_by: "", used: [{ t: -1, quote: "5 points", how: "points" }],
      maybe: [{ t: 144, text: T.weeds }, { t: 150, text: T.mango }],
      note: `Linh Pham had mic 4, but in this recording the teacher's voice is on the children's mics too, so words heard there are not quoted as Linh Pham's.${VOICES}` } });
  eq("the counts for the draft's sources: no names, no words", E.childCounts(ev, rules),
    { children: 6, by_model: 0, by_rules: 2, records_only: 1, nothing: 2, sure_lines: 7, mic_lines: 0, mics_believed: false });

  eq("even when teacher_ref is ok, the rules never auto-copy unverified mic lines",
    [part(rulesT, LINH).highlight, part(rulesT, LINH).evidence.maybe, part(rulesT, BAO).highlight, part(rulesT, BAO).evidence.maybe, E.childCounts(evT, rulesT)],
    ["Linh Pham earned 5 points in this lesson.", [{ t: 144, text: T.weeds }, { t: 150, text: T.mango }], "", [{ t: 81, text: T.bao }],
      { children: 6, by_model: 0, by_rules: 2, records_only: 1, nothing: 2, sure_lines: 7, mic_lines: 0, mics_believed: false }]);

  // The note, case by case.
  const note = (o, sid, raw = null) => part(E.checkChildren(raw, E.childEvidence(input(GARDEN, o))), sid).evidence.note;
  eq("every voice named: the note stops at the fact, or says how to give the child a voice next time",
    [note({ voices: 0 }, ROCKET), note({ voices: 0 }, KIM), note({ voices: 0 }, LINH)],
    ["Only 1 clear line is tied to Rocket.", "Nothing in the recording is tied to Kim Do: no microphone on the board and no voice named as Kim Do. Give Kim Do a mic on the board next lesson, or tap Kim Do while speaking.",
      "Linh Pham had mic 4, but in this recording the teacher's voice is on the children's mics too, so words heard there are not quoted as Linh Pham's."]);
  eq("one voice waiting is said in the singular", note({ voices: 1 }, ROCKET), "Only 1 clear line is tied to Rocket. 1 voice of this lesson is not named yet: name it, then write the children's parts again.");
  const C1 = id(7), C2 = id(8), C3 = id(9);
  const trio = (o1 = {}, o2 = {}, o3 = {}) => [kid(C1, "Hoa Bui", { mic: 1, ...o1 }), kid(C2, "Nam Cao", { mic: 3, ...o2 }), kid(C3, "Thu Dang", o3)];
  const notes = (rows, o) => E.checkChildren(null, E.childEvidence(input(rows, { voices: 0, ...o }))).map((p) => [p.evidence.by, p.evidence.note]);
  eq("a mic that caught nothing; a tied line too unclear to quote; and a child with no mic who was tapped",
    notes([[5, 8, "mic1", "The bee go to the flower", { u: 1, own: [C1, "tapped"] }], [10, 13, "room", "I see a green frog there", { own: [C3, "tapped"] }]], { children: trio(), trusted: true }),
    [["none", "The lines tied to Hoa Bui were too unclear to quote."], ["none", "Nam Cao had mic 3, but in this recording the teacher's voice is on the children's mics too, so words heard there are not quoted as Nam Cao's."], ["rules", "Only 1 clear line is tied to Thu Dang."]]);
  eq("a child who only repeated after the teacher has nothing of their own to quote",
    notes([[5, 7, "teacher", "Plants are alive", { T: 1 }], [7.5, 9, "mic1", "Plants are alive", { g: "G1", own: [C1, "named"] }]], { children: trio() })[0],
    ["none", "The clear lines tied to Hoa Bui only repeat what had just been said."]);
  const away = E.checkChildren(null, E.childEvidence(input([[5, 8, "mic1", "The bee go to the flower", { g: "G1", own: [C1, "named"] }]], { children: trio({ attendance: "Excused" }) })))[0];
  eq("a child marked away with lines tied to them: nothing is written, and the teacher is told to check",
    [away.highlight, away.evidence], ["", { level: "absent", by: "none", focus_by: "", used: [], maybe: [],
      note: "Hoa Bui is marked excused, but lines of this recording are tied to Hoa Bui: check the register or the mic board." }]);
}

// ---------------------------------------------------------------- 4. the text the model reads
{
  const prompt = E.childPrompt(ev);
  const [head, after] = prompt.split("\n\nCHILDREN:\n");
  const [kids, lines] = after.split("\n\nLINES:\n");
  const L = (text, nth = 0) => `L${ord(text, nth)}`;
  eq("the head: the lesson, the plan, the targets, and the warning that these mics hear the teacher", head, [
    "LESSON: Maple, 2026-12-10.",
    "Planned: Unit 4: In the garden | Speaking: why plants need the sun",
    "Target words and structures: soil, seed, weather",
    "In this recording the teacher's voice is on the children's microphones too: a \"C?\" line is often the teacher.",
  ].join("\n"));
  eq("each child with something to read: name, nicknames, attendance, the ids they may quote, the lines that name them, their work, and that they have points (never how many)", kids, [
    "C1 = Mai Tran (also called: Mai). Present.",
    `  may quote, sure: ${L(T.because)}, ${L("Soil")} (repeats the line before), ${L(T.beans)}, ${L(T.forget)}, ${L(T.alive, 1)} (repeats the line before), ${L(T.roses)}`,
    `  lines that name them: ${L(T.why)}`,
    "  work W1: My plant is small. It need sun every day.",
    "  points in this lesson: yes, write {points} (given for: full sentence)",
    "C2 = Rocket. Present.",
    `  may quote, sure: ${L(T.seed)}`,
    `  lines that name them: ${L(T.read)}`,
    "  points in this lesson: yes, write {points}",
    "C3 = Bao Le. Present.",
    `  lines that name them: ${L(T.baoCall)}`,
    "Other codes in the lines are classmates. Write nothing for them.",
  ].join("\n"));
  eq("the lesson as numbered lines with who spoke; noise, echoes, unclear and rough lines left out; the chorus is nobody's", lines, [
    `L1 0:10 T: ${T.intro}`, `L2 0:14 T: ${T.why}`, `L3 0:18 C1: ${T.because}`, `L5 0:23 C1?: ${T.grandma}`, `L6 0:26 C1?: ${T.reply}`, `L7 0:31 C1?: ${T.flowers}`,
    `L8 0:40 T: ${T.read}`, `L9 0:44 C2: ${T.seed}`, `L10 0:48 T: ${T.ship}`, `L12 0:53 C2?: ${T.sit}`, "L13 1:00 T: Say soil.", "L14 1:02 C1: Soil",
    `L15 1:10 T: ${T.home}`, `L16 1:14 C1: ${T.beans}`, `L17 1:19 T: ${T.baoCall}`, `L18 1:21 C3?: ${T.bao}`, `L19 1:26 C3?: ${T.baoReply}`, `L20 1:35 C1: ${T.forget}`,
    `L21 1:42 C1: ${T.pencil}`, `L25 2:10 kids: ${T.chorus}`, `L28 2:20 T: ${T.idea}`, `L29 2:24 C6?: ${T.weeds}`, `L30 2:30 C6?: ${T.mango}`, `L31 2:40 T: ${T.anAway}`,
    `L32 2:45 T: ${T.apple}`, `L36 3:00 ?: ${T.viet}`, `L37 3:05 kids: ${T.hot}`, `L38 3:10 T: ${T.books}`, `L39 3:20 T: ${T.alive}`, `L40 3:22 C1: ${T.alive}`, `L41 3:30 C1: ${T.roses}`,
  ].join("\n"));
  ok("no child's database id is in the prompt", ![MAI, ROCKET, BAO, AN, KIM, LINH].some((k) => prompt.includes(k)));
  ok("a child with nothing to read, an absent child and a child with only unbelieved mic lines are not asked about",
    !/Kim Do|An Vu|Linh Pham/.test(kids) && E.childrenToWrite(ev).map((p) => p.code).join() === "C1,C2,C3");

  const promptT = E.childPrompt(evT);
  ok("even with teacher_ref ok: the teacher-on-mics warning remains and a child with only unverified mic lines is not asked about",
    promptT.includes("is often the teacher") && !promptT.includes("Linh Pham")
      && E.childrenToWrite(evT).map((p) => p.code).join() === "C1,C2,C3");
  const focus = E.childPrompt(E.childEvidence(input(GARDEN, { children: CLASS().map((c) => (c.student_id === MAI ? { ...c, last_focus: "Add -s to the verb after he, she or it." } : c)) })));
  ok("last lesson's focus is passed on for the child it was written for", focus.includes("  last lesson's focus: Add -s to the verb after he, she or it.\nC2 = Rocket"));

  ok("the instructions hold the rules the check enforces", ["You never type a child's words", "Never write quotation marks yourself", "never type a number or a digit", "{points}", "{better}",
    "Never write he, she, his, her, him, boy or girl", "No praise without the fact that earns it", "If a child has nothing usable, return empty lists", E.NAME].every((w) => E.CHILD_SYSTEM.includes(w)));
  const strict = (s) => s.type === "object" ? s.additionalProperties === false && JSON.stringify(s.required) === JSON.stringify(Object.keys(s.properties)) && Object.values(s.properties).every(strict)
    : s.type === "array" ? strict(s.items) : ["string", "integer"].includes(s.type);
  ok("the reply's shape is strict all the way down: every object closed, every field required", strict(E.CHILD_JSON_SCHEMA) && Object.keys(E.CHILD_JSON_SCHEMA.properties).join() === "children");

  // A long lesson: only the lines around what a child may quote.
  const LONG = id(7);
  const rows = [];
  for (let i = 0; i < 1700; i++) rows.push([i * 2, i * 2 + 1.5, "room", `The class looks at garden card ${i} together`]);
  rows[800] = [1600, 1601.5, "mic1", "I think the snail is very slow", { g: "G1", own: [LONG, "named"] }];
  rows[1300] = [2600, 2601.5, "mic1", "The snail eat my green salad", { g: "G1", own: [LONG, "named"] }];
  const long = E.childPrompt(E.childEvidence(input(rows, { children: [kid(LONG, "Vy Dinh", { mic: 1 })] }))).split("\n\nLINES:\n")[1].split("\n");
  eq("a lesson over 1,500 lines is cut to five lines before and three after each quotable line, with the cut marked",
    [long.length, long[0], long[5], long[8], long[9], long[10], long[15]],
    [19, "L796 26:30 ?: The class looks at garden card 795 together", "L801 26:40 C1: I think the snail is very slow", "L804 26:46 ?: The class looks at garden card 803 together",
      "...", "L1296 43:10 ?: The class looks at garden card 1295 together", "L1301 43:20 C1: The snail eat my green salad"]);
}

// ---------------------------------------------------------------- 5. a few children per call
{
  const NAMES = ["Hoa Bui", "Nam Cao", "Thu Dang", "Vy Dinh", "Khoa Duong", "Lan Giang", "Minh Ho", "Ngoc Kieu", "Phuc Lam", "Quynh Ly"];
  const THINGS = ["apple", "banana", "carrot", "lemon", "melon", "onion", "pepper", "potato", "pumpkin", "tomato"];
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const big = (n, linesOf) => {
    const children = [], rows = [];
    let t = 10;
    for (let i = 0; i < n; i++) {
      const sid = `${String(i).padStart(8, "a")}-0000-4000-8000-000000000000`;
      children.push(kid(sid, NAMES[i], { mic: (i % 4) + 1 }));
      for (let k = 0; k < linesOf(i); k++) { rows.push([t, t + 3, `mic${(i % 4) + 1}`, `I eat one ${THINGS[i]} on ${DAYS[k]}`, { g: `G${i + 1}`, own: [sid, "named"] }]); t += 40; }
    }
    return E.childEvidence(input(rows, { children, groups: {} }));
  };
  const codes = (groups) => groups.map((g) => g.map((p) => p.code).join(","));
  const six = big(6, (i) => 6 - i);
  eq("six children with lines, four to a call: two calls of three, the children with the most to say dealt out first", codes(E.childCallGroups(six)), ["C1,C3,C5", "C2,C4,C6"]);
  eq("two to a call: three calls", codes(E.childCallGroups(six, 2)), ["C1,C4", "C2,C5", "C3,C6"]);
  eq("ten children of one size: three calls, none over four", codes(E.childCallGroups(big(10, () => 1))), ["C1,C4,C7,C10", "C2,C5,C8", "C3,C6,C9"]);
  eq("four or fewer: one call; nobody to write for: no call", [codes(E.childCallGroups(big(4, () => 1))), codes(E.childCallGroups(ev)), E.childCallGroups(big(3, () => 0))], [["C1,C2,C3,C4"], ["C1,C2,C3"], []]);
  eq("a nonsense size is one child per call at worst, never a crash", [E.childCallGroups(six, 0).length, E.childCallGroups(six, NaN).length, E.childCallGroups(six, -3).length], [6, 6, 6]);
  const [g1] = E.childCallGroups(six);
  const whole = E.childPrompt(six), one = E.childPrompt(six, g1);
  const kidsOf = (p) => p.split("\n\nCHILDREN:\n")[1].split("\n\nLINES:\n")[0];
  ok("one call's text lists only its own children and says the rest are classmates",
    /^C1 = Hoa Bui/.test(kidsOf(one)) && kidsOf(one).includes("C3 = Thu Dang") && kidsOf(one).includes("C5 = Khoa Duong") && !/C2 = |C4 = |C6 = /.test(kidsOf(one))
      && kidsOf(one).endsWith("Other codes in the lines are classmates. Write nothing for them.") && !whole.includes("Other codes in the lines"));
  eq("... over the same lines as the whole class would get", one.split("\n\nLINES:\n")[1], whole.split("\n\nLINES:\n")[1]);
  const four = big(4, () => 1);
  ok("a call that holds every child of the class says nothing about classmates; one that leaves a child out (nothing to read for them) does",
    !E.childPrompt(four, E.childCallGroups(four)[0]).includes("Other codes in the lines") && E.childPrompt(ev, E.childCallGroups(ev)[0]) === E.childPrompt(ev)
      && E.childPrompt(ev).includes("Other codes in the lines are classmates."));
}

// ---------------------------------------------------------------- 6. the check on what the model writes
const S = (en, o = {}) => ({ en, vi: o.vi ?? "", quotes: o.quotes ?? [], about: o.about ?? [], work: o.work ?? [], better: o.better ?? "" });
const Q = (text, from = 0, to = -1, nth = 0) => ({ line: ord(text, nth), from, to });
const codeOf = { [MAI]: "C1", [ROCKET]: "C2", [BAO]: "C3", [AN]: "C4", [KIM]: "C5", [LINH]: "C6" };
/** One child's part when the model sent these sentences for them. */
const write = (sid, highlight, focus = [], e = ev) => part(E.checkChildren({ children: [{ id: codeOf[sid], highlight, focus }] }, e), sid);
const GOOD = S("For planting at home, {{NAME}} had an idea: {q1}.", { vi: "Về việc trồng cây ở nhà, {{NAME}} có ý tưởng: {q1}.", quotes: [Q(T.beans, 0, 4)], about: [ord(T.home)] });
{
  const s1 = S("Asked why plants need the sun, {{NAME}} gave a reason: {q1}.", { vi: "Khi được hỏi vì sao cây cần mặt trời, {{NAME}} nêu lý do: {q1}.", quotes: [Q(T.because)], about: [ord(T.why)] });
  const f1 = S("Next step: add -s to the verb after one plant. {q1} becomes {better}.", { vi: "Bước tiếp theo: thêm -s vào động từ. {q1} thành {better}.", quotes: [Q(T.because)],
    better: "Because the plant makes food from the sun light" });
  const mai = write(MAI, [s1, GOOD], [f1]);
  eq("the app fills in the child's name and copies the quote from the line, whole or the words asked for",
    mai.highlight, "Asked why plants need the sun, Mai Tran gave a reason: “Because the plant make food from the sun light”. For planting at home, Mai Tran had an idea: “We can plant the beans”.");
  eq("... the same in Vietnamese", mai.highlight_vi, "Khi được hỏi vì sao cây cần mặt trời, Mai Tran nêu lý do: “Because the plant make food from the sun light”. Về việc trồng cây ở nhà, Mai Tran có ý tưởng: “We can plant the beans”.");
  eq("a correction quotes the child's own line and changes a word",
    [mai.focus_next, mai.focus_next_vi], ["Next step: add -s to the verb after one plant. “Because the plant make food from the sun light” becomes “Because the plant makes food from the sun light”.",
      "Bước tiếp theo: thêm -s vào động từ. “Because the plant make food from the sun light” thành “Because the plant makes food from the sun light”."]);
  eq("the evidence: each quote once with its time and the question before it, the teacher's line, and the mic lines not quoted left for the teacher",
    mai.evidence, { level: "rich", by: "model", focus_by: "model", note: "",
      used: [{ t: 18, quote: T.because, how: "named", after: T.why }, { t: 14, quote: T.why, how: "teacher" }, { t: 74, quote: "We can plant the beans", how: "named", after: T.home }],
      maybe: [{ t: 23, text: T.grandma }, { t: 31, text: T.flowers }] });

  const micQuote = write(MAI, [S("{{NAME}} added something from home: {q1}.", { quotes: [Q(T.grandma)] })]);
  eq("the model cannot quote an unverified line heard only at the mic: it falls back to the child's sure lines, and the mic line stays in maybe",
    [micQuote.evidence.by, micQuote.evidence.maybe],
    ["rules", [{ t: 23, text: T.grandma }, { t: 31, text: T.flowers }]]);
  const bao = write(BAO, [S("Asked for an idea, {{NAME}} said {q1}.", { quotes: [Q(T.bao)], about: [ord(T.baoCall)] })]);
  eq("... nor an unverified seat answer after a teacher call: Bao's part stays unquoted and the line waits in maybe", [bao.highlight, bao.evidence.by, bao.evidence.maybe],
    ["", "none", [{ t: 81, text: T.bao }]]);

  // What is accepted.
  const text = (s, sid = MAI) => { const p = write(sid, [s]); return p.evidence.by === "model" ? p.highlight : null; };
  const quoteOf = (q) => write(MAI, [S("{{NAME}} said {q1}.", { quotes: [q] })]).evidence.used[0]?.quote;
  eq("the words asked for: a range, to the end, past the end, one word; loose punctuation trimmed",
    [quoteOf(Q(T.beans, 5, 9)), quoteOf(Q(T.beans, 5, -1)), quoteOf(Q(T.beans, 7, 99)), quoteOf(Q(T.beans, 99, 2)), quoteOf(Q(T.beans, -4, 1))],
    ["when the weather is warm", "when the weather is warm", "weather is warm", "warm", "We can"]);
  eq("an apostrophe is not a quotation mark", text(S("{{NAME}}'s answer didn't stop at one word: {q1}.", { quotes: [Q(T.beans)] })),
    "Mai Tran's answer didn't stop at one word: “We can plant the beans when the weather is warm”.");
  eq("a classmate's name used as the ordinary word is fine (a rocket ship, an idea)", text(S("{{NAME}} had an idea for a rocket ship garden: {q1}.", { quotes: [Q(T.beans)] })),
    "Mai Tran had an idea for a rocket ship garden: “We can plant the beans when the weather is warm”.");
  eq("the points are filled in by the app", [text(S("{{NAME}} earned {points} points for full sentences.")), write(MAI, [S("{{NAME}} earned {points} points for full sentences.")]).evidence.used],
    ["Mai Tran earned 20 points for full sentences.", [{ t: -1, quote: "20 points", how: "points" }]]);
  eq("a sentence may stand on a line that names the child", [text(S("The teacher asked {{NAME}} why plants need the sun.", { about: [ord(T.why)] })),
    write(MAI, [S("The teacher asked {{NAME}} why plants need the sun.", { about: [ord(T.why)] })]).evidence.used], ["The teacher asked Mai Tran why plants need the sun.", [{ t: 14, quote: T.why, how: "teacher" }]]);
  eq("... or on the child's handed-in work, by its number or its id", [text(S("In the notebook, {{NAME}} wrote about a small plant.", { work: ["W1"] })), text(S("In the notebook, {{NAME}} wrote about a small plant.", { work: ["w1"] })),
    write(MAI, [S("In the notebook, {{NAME}} wrote about a small plant.", { work: ["W1"] })]).evidence.used],
    ["In the notebook, Mai Tran wrote about a small plant.", "In the notebook, Mai Tran wrote about a small plant.", [{ t: -1, quote: "My plant is small. It need sun every day.", how: "work" }]]);
  eq("a quote that ends in its own mark ends the sentence; a sentence left open is closed",
    [text(S("{{NAME}} told the class {q1}.", { quotes: [Q(T.roses)] })), text(S("{{NAME}} said {q1} about the weather", { quotes: [Q(T.beans)] }))],
    ["Mai Tran told the class “I love the red roses so much!”", "Mai Tran said “We can plant the beans when the weather is warm” about the weather."]);
  eq("the lines around a quote may be named as its setting when they are within three minutes of it",
    text(S("When the class said plants are alive, {{NAME}} had said {q1}.", { quotes: [Q(T.beans)], about: [ord(T.alive)] })),
    "When the class said plants are alive, Mai Tran had said “We can plant the beans when the weather is warm”.");
  eq("Vietnamese that leaves out a mark, or says boy or girl, is dropped; the English stands",
    [write(MAI, [S("{{NAME}} said {q1}.", { vi: "{{NAME}} đã trả lời.", quotes: [Q(T.beans)] })]), write(MAI, [S("{{NAME}} said {q1}.", { vi: "Cô bé nói {q1}.", quotes: [Q(T.beans)] })])]
      .map((p) => [p.evidence.by, p.highlight, p.highlight_vi]),
    [["model", "Mai Tran said “We can plant the beans when the weather is warm”.", ""], ["model", "Mai Tran said “We can plant the beans when the weather is warm”.", ""]]);
  eq("... and so is Vietnamese that shows more than the English: a second quote, the points, a mark with nothing behind it",
    [S("{{NAME}} said {q1}.", { vi: "{{NAME}} nói {q1} và {q2}.", quotes: [Q(T.beans), Q(T.forget)] }), S("{{NAME}} said {q1}.", { vi: "{{NAME}} được {points} điểm và nói {q1}.", quotes: [Q(T.beans)] }),
      S("{{NAME}} said {q1}.", { vi: "{{NAME}} nói {q1} và {q3}.", quotes: [Q(T.beans)] })]
      .map((s) => write(MAI, [s])).map((p) => [p.evidence.by, p.highlight, p.highlight_vi, p.evidence.used.map((u) => u.how)]),
    [1, 2, 3].map(() => ["model", "Mai Tran said “We can plant the beans when the weather is warm”.", "", ["named"]]));
  eq("the same marks in another order are the same marks", write(MAI, [S("{{NAME}} said {q1}, and later {q2}.", { vi: "Sau đó {{NAME}} nói {q2}; trước đó là {q1}.", quotes: [Q(T.beans), Q(T.forget)] })]).highlight_vi,
    "Sau đó Mai Tran nói “If we forget the water the plant will be sad”; trước đó là “We can plant the beans when the weather is warm”.");
  eq("the Vietnamese is kept only when every sentence has one", write(MAI, [GOOD, S("{{NAME}} said {q1}.", { quotes: [Q(T.forget)] })]).highlight_vi, "");
  eq("at most three sentences and one focus are used",
    [write(MAI, [GOOD, GOOD, GOOD, S("{{NAME}} said {q1}.", { quotes: [Q(T.forget)] })]).highlight.includes(T.forget),
      write(MAI, [GOOD], [S("Next step: answer with a reason, like {q1}.", { quotes: [Q(T.because)] }), S("Next step: speak up, like {q1}.", { quotes: [Q(T.forget)] })]).focus_next],
    [false, "Next step: answer with a reason, like “Because the plant make food from the sun light”."]);

  // What is refused: the sentence is dropped, and with nothing left the fixed rules write.
  const refused = (s, sid = MAI) => { const p = write(sid, [s]); return p.evidence.by !== "model"; };
  const q = { quotes: [Q(T.beans)] };
  const no = (label, list) => eq(label, list.map((s) => refused(s)), list.map(() => true));
  no("refused: a quote typed by the model, in any kind of marks", [S('{{NAME}} said "we can plant beans" in class: {q1}.', q), S("{{NAME}} said “we can plant beans”: {q1}.", q),
    S("{{NAME}} said 'we can plant beans' today: {q1}.", q), S("{{NAME}} said {q1}.", { ...q, vi: "{{NAME}} nói «trồng đậu» {q1}." })]);
  no("refused: a number or a digit, in either language", [S("{{NAME}} earned 20 points and said {q1}.", q), S("{{NAME}} said {q1}.", { ...q, vi: "{{NAME}} được 20 điểm và nói {q1}." })]);
  no("refused: a mark with nothing behind it, or brackets left in the text", [S("{{NAME}} said {q2}.", q), S("{{NAME}} said {quote}: {q1}.", q), S("{{NAME}} said [L16]: {q1}.", q), S("{{NAME}} said {q1}.")]);
  no("refused: 'American teacher' in either language (the school never says it)", [S("{{NAME}} told the American teacher: {q1}.", q), S("{{NAME}} said {q1}.", { ...q, vi: "{{NAME}} nói với giáo viên Mỹ: {q1}." })]);
  no("refused: another child by name, nickname or code", [S("{{NAME}} answered after Bao Le: {q1}.", q), S("{{NAME}} helped Rocket: {q1}.", q), S("{{NAME}} and An spoke: {q1}.", q),
    S("{{NAME}} answered before C2: {q1}.", q), S("{{NAME}} said {q1}.", { ...q, vi: "{{NAME}} trả lời sau Linh Pham: {q1}." })]);
  no("refused: he, she, his, her, boy, girl (nothing here knows which)", [S("She gave a reason: {q1}.", q), S("{{NAME}} read from his book: {q1}.", q), S("The girl said {q1}.", q)]);
  no("refused: a quote from a line that is not this child's to quote (a classmate's, the teacher's reply at their mic, a maybe, one naming a classmate, no such line)",
    [S("{{NAME}} said {q1}.", { quotes: [Q(T.seed)] }), S("{{NAME}} said {q1}.", { quotes: [Q(T.reply)] }), S("{{NAME}} said {q1}.", { quotes: [Q(T.flowers)] }),
      S("{{NAME}} said {q1}.", { quotes: [Q(T.pencil)] }), S("{{NAME}} said {q1}.", { quotes: [{ line: 999, from: 0, to: -1 }] }), S("{{NAME}} said {q1}.", { quotes: [Q(T.why)] })]);
  no("refused: a sentence that lists a line it may not quote, even one that stands on something else", [S("{{NAME}} earned {points} points.", { quotes: [Q(T.seed)] })]);
  no("refused: a setting from another part of the lesson", [S("When the class said plants are alive, {{NAME}} said {q1}.", { quotes: [Q(T.because)], about: [ord(T.alive)] })]);
  no("refused: praise or a story with nothing under it", [S("{{NAME}} joined in well today."), S("{{NAME}} was active and did a great job."),
    S("The teacher asked {{NAME}} to read.", { about: [ord(T.read)] }), S("{{NAME}} wrote a story.", { work: ["W9"] }), S("{{NAME}} said a lot.", q)]);
  no("refused: English that stands on nothing, whatever its Vietnamese shows (the points, a quote)",
    [S("{{NAME}} joined in well today.", { vi: "{{NAME}} được {points} điểm hôm nay." }), S("{{NAME}} joined in well today.", { ...q, vi: "{{NAME}} nói {q1}." })]);
  no("refused: a sentence too long to be one sentence, and an empty one", [S(`{{NAME}} said {q1} ${"and then went on about the garden ".repeat(11)}.`, q), S("", q)]);
  eq("refused: points for a child who has none", [refused(S("{{NAME}} earned {points} points."), BAO), write(BAO, [S("{{NAME}} earned {points} points.")]).highlight], [true, ""]);
  eq("when every sentence is refused the fixed rules write, exactly as with no model", write(MAI, [S("She said {q1}.", q)]), part(rules, MAI));

  // A correction keeps the child's sentence.
  const fix = (s) => write(MAI, [GOOD], [s]);
  const kept = (s) => fix(s).evidence.focus_by === "model";
  const better = (b, o = {}) => S("Next step: {q1} becomes {better}.", { quotes: [Q(T.because)], better: b, ...o });
  eq("a correction is kept when it changes a word or two of the child's own sure line", [kept(better("Because the plant makes food from the sun light")), kept(better("Because plants make food from the sunlight")),
    kept(better("“Because the plant makes food from the sun light.”"))], [true, true, true]);
  eq("... and dropped when it changes nothing, writes a new sentence, adds a figure, names a classmate, or types quote marks",
    [kept(better(T.because)), kept(better("Plants are living things that eat light and drink rain water every day")), kept(better("Because the 2 plants make food from the sun light")),
      kept(better("Because Bao Le make food from the sun light")), kept(better('Because the "plant" makes food from the sun light')), kept(better(""))],
    [false, false, false, false, false, false]);
  eq("... or corrects a line only heard at the mic, or has no quote to stand beside (even in a sentence that stands on the teacher's line)",
    [kept(S("Next step: {q1} becomes {better}.", { quotes: [Q(T.grandma)], better: "My grandma grows tomatoes in a big pot" })),
      kept(S("Next step: say {better}.", { quotes: [Q(T.because)], better: "Because the plant makes food from the sun light" })),
      kept(S("Next step: when asked why, say {better}.", { quotes: [Q(T.because)], about: [ord(T.why)], better: "Because the plant makes food from the sun light" })),
      kept(S("Next step: when asked why, {q1} becomes {better}.", { quotes: [Q(T.because)], about: [ord(T.why)], better: "Because the plant makes food from the sun light" })),
      fix(better(T.because)).focus_next], [false, false, false, true, ""]);
  eq("a correction is for the focus, never the highlight", refused(S("{q1} should be {better}.", { quotes: [Q(T.because)], better: "Because the plant makes food from the sun light" })), true);
  eq("a dropped focus leaves the highlight standing", [fix(better(T.because)).evidence.by, fix(better(T.because)).highlight], ["model", "For planting at home, Mai Tran had an idea: “We can plant the beans”."]);

  // The reply as a whole.
  const reply = { children: [
    { id: "C1", highlight: [GOOD], focus: [] }, { id: "C1", highlight: [S("{{NAME}} said {q1}.", { quotes: [Q(T.forget)] })], focus: [] },
    { id: "C9", highlight: [GOOD], focus: [] }, { id: "C2", highlight: [], focus: [] },
    { id: "C4", highlight: [S("The teacher said {{NAME}} was away.", { about: [ord(T.anAway)] })], focus: [] },
    { id: "C6", highlight: [S("{{NAME}} asked {q1}.", { quotes: [Q(T.mango)] })], focus: [] },
  ] };
  const all = E.checkChildren(reply, ev);
  eq("a child sent twice is read once; a code nobody has is ignored; an empty answer falls to the rules; an absent child stays empty; an unbelieved mic line stays unquoted",
    all.map((p) => [p.evidence.by, p.highlight.slice(0, 44)]),
    [["model", "For planting at home, Mai Tran had an idea: "], ["rules", "In this lesson Rocket said: “The seed need w"], ["none", ""], ["none", ""], ["none", ""], ["records", "Linh Pham earned 5 points in this lesson."]]);
  eq("... counted", E.childCounts(ev, all), { children: 6, by_model: 1, by_rules: 1, records_only: 1, nothing: 2, sure_lines: 7, mic_lines: 0, mics_believed: false });
  eq("a reply of the wrong shape is no reply: the rules write for everyone", [E.checkChildren({ children: "C1" }, ev), E.checkChildren("nothing", ev), E.checkChildren({ children: [null, 7, { id: 3 }] }, ev)].map((r) => JSON.stringify(r) === JSON.stringify(rules)), [true, true, true]);

  // A very long line: a quote is capped at forty words.
  const LONGKID = id(7);
  const words = Array.from({ length: 45 }, (_, i) => ["we", "see", "ants", "bees", "worms"][i % 5] + "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs"[i]).join(" ");
  const evLong = E.childEvidence(input([[5, 30, "mic1", words, { g: "G1", own: [LONGKID, "named"] }]], { children: [kid(LONGKID, "Vy Dinh", { mic: 1 })] }));
  const longPart = E.checkChildren({ children: [{ id: "C1", highlight: [S("{{NAME}} said {q1}.", { quotes: [{ line: 1, from: 0, to: -1 }] })], focus: [] }] }, evLong)[0];
  eq("a quote is never longer than forty words", [longPart.evidence.by, longPart.evidence.used[0].quote.split(" ").length, longPart.evidence.used[0].quote], ["model", 40, words.split(" ").slice(0, 40).join(" ")]);

  // Whole sentences only. Long quotes can make three allowed sentences more than a family will read: the part
  // loses its last sentence, in both languages. Nothing is ever cut inside a sentence or a quote.
  const talk = (n) => Array.from({ length: 45 }, (_, i) => ["we", "see", "ants", "bees", "worms"][(i + n) % 5] + "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrs"[i]).join(" ");
  const said = (n) => talk(n).split(" ").slice(0, 40).join(" ");
  const evTalk = E.childEvidence(input([0, 1, 2].map((n) => [5 + 40 * n, 30 + 40 * n, "mic1", talk(n), { g: "G1", own: [LONGKID, "named"] }]), { children: [kid(LONGKID, "Vy Dinh", { mic: 1 })] }));
  const vy = (highlight) => E.checkChildren({ children: [{ id: "C1", highlight, focus: [] }] }, evTalk)[0];
  const one = (n) => ({ line: n + 1, from: 0, to: -1 });
  const SETTING = ["When the class went out to look for small animals in the school garden after the rain had stopped that morning,",
    "Asked what lives under the big stones beside the old water tank at the back of the garden,", "At the end of the lesson, telling a partner about the best thing the class found in the garden,"];
  const SETTING_VI = ["Khi cả lớp ra vườn trường tìm những con vật nhỏ sau cơn mưa,", "Khi được hỏi con gì sống dưới những hòn đá to cạnh bể nước cũ,", "Cuối giờ, khi kể cho bạn nghe điều thích nhất trong vườn,"];
  const full = [0, 1, 2].map((n) => S(`${SETTING[n]} {{NAME}} said {q1}.`, { vi: `${SETTING_VI[n]} {{NAME}} nói {q1}.`, quotes: [one(n)] }));
  const en = [0, 1, 2].map((n) => `${SETTING[n]} Vy Dinh said “${said(n)}”.`), viText = [0, 1, 2].map((n) => `${SETTING_VI[n]} Vy Dinh nói “${said(n)}”.`);
  const all3 = vy(full);
  eq("each of the three sentences is fine alone", [0, 1, 2].map((n) => [vy([full[n]]).highlight, vy([full[n]]).highlight_vi]), [0, 1, 2].map((n) => [en[n], viText[n]]));
  eq("a part too long to read loses its last sentence whole, in both languages, with that sentence's evidence",
    [en.join(" ").length > 1000, en.slice(0, 2).join(" ").length <= 1000, all3.highlight, all3.highlight_vi, all3.evidence.used.map((u) => u.quote), all3.evidence.by],
    [true, true, en.slice(0, 2).join(" "), viText.slice(0, 2).join(" "), [said(0), said(1)], "model"]);
  const wordy = "trong giờ học về khu vườn của trường, lúc cả lớp cùng nhau đi tìm và gọi tên những con vật nhỏ sống dưới lá cây, dưới những hòn đá và bên cạnh bể nước cũ sau cơn mưa buổi sáng";
  const viLong = [0, 1, 2].map((n) => S("{{NAME}} said {q1}.", { vi: `Hôm nay, ${wordy}, {{NAME}} nói {q1}.`, quotes: [one(n)] }));
  const enShort = [0, 1, 2].map((n) => `Vy Dinh said “${said(n)}”.`), viWordy = [0, 1, 2].map((n) => `Hôm nay, ${wordy}, Vy Dinh nói “${said(n)}”.`);
  eq("English that fits beside Vietnamese that does not: the last sentence goes from both, so the two always say the same",
    [enShort.join(" ").length <= 1000, viWordy.join(" ").length > 1200, viWordy.slice(0, 2).join(" ").length <= 1200, vy(viLong).highlight, vy(viLong).highlight_vi],
    [true, true, true, enShort.slice(0, 2).join(" "), viWordy.slice(0, 2).join(" ")]);
  eq("... and with no Vietnamese to keep in step, all three English sentences stand",
    vy([0, 1, 2].map((n) => S("{{NAME}} said {q1}.", { quotes: [one(n)] }))).highlight, enShort.join(" "));
  const three = S("{{NAME}} said {q1} and then {q2} and after that {q3}.", { quotes: [one(0), one(1), one(2)] });
  const threeText = `Vy Dinh said “${said(0)}” and then “${said(1)}” and after that “${said(2)}”.`;
  eq("one sentence that its quotes make too long is dropped whole: the others stand, and alone it leaves the fixed rules to write",
    [threeText.length > 700, vy([three, full[1]]).highlight, vy([three]).evidence.by, vy([three]).highlight.startsWith("In this lesson Vy Dinh said: “")],
    [true, en[1], "rules", true]);
  const twice = `Hôm nay, ${wordy}, và sau đó một lần nữa ${wordy}, khi được cô giáo hỏi lại,`;
  const two = S("{{NAME}} said {q1} and {q2}.", { vi: `${twice} {{NAME}} nói {q1} và {q2}.`, quotes: [one(0), one(1)] });
  eq("Vietnamese that its quotes make too long is dropped; the English sentence stands",
    [`${twice} {{NAME}} nói {q1} và {q2}.`.length <= 480, `${twice} Vy Dinh nói “${said(0)}” và “${said(1)}”.`.length > 840, vy([two]).evidence.by, vy([two]).highlight, vy([two]).highlight_vi],
    [true, true, "model", `Vy Dinh said “${said(0)}” and “${said(1)}”.`, ""]);
  eq("... and kept when it fits", vy([S("{{NAME}} said {q1} and {q2}.", { vi: `Hôm nay, ${wordy}, {{NAME}} nói {q1} và {q2}.`, quotes: [one(0), one(1)] })]).highlight_vi,
    `Hôm nay, ${wordy}, Vy Dinh nói “${said(0)}” và “${said(1)}”.`);
  ok("no part ever ends inside a quote", [vy(full), vy(viLong), vy([three, full[1]]), vy([two])].every((p) => /”\.$/.test(p.highlight) && (!p.highlight_vi || /”\.$/.test(p.highlight_vi))
    && (p.highlight.match(/“/g) ?? []).length === (p.highlight.match(/”/g) ?? []).length));
}

// ---------------------------------------------------------------- 7. into the draft
{
  const student = (student_id, o = {}) => ({ student_id, highlight: "", highlight_vi: "", focus_next: "", focus_next_vi: "", work_ids: [], points: 0, attendance: "Present", name_moments: [], ...o });
  const OUT = id(9);
  const draft = { schema: "hec-lesson-report-draft/1", lesson: { title: "In the garden" }, students: [
    student(MAI, { highlight: "Mai Tran earned 20 points for speaking in class today.", highlight_vi: "Mai Tran được 20 điểm.", focus_next: "Keep reading aloud at home.", focus_next_vi: "Tiếp tục đọc to ở nhà.", points: 20, work_ids: ["w1"] }),
    student(BAO, { highlight: "Bao Le joined the lesson.", highlight_vi: "Bao Le đã tham gia buổi học." }),
    student(KIM),
    student(LINH, { highlight: "Linh Pham earned 5 points for helping.", highlight_vi: "Linh Pham được 5 điểm vì giúp bạn.", points: 5 }),
    student(OUT, { highlight: "Left as it was." }),
  ], sources: { transcript: "monitor", work: 1 } };
  const meta = { engine: E.CHILD_ENGINE, at: "2026-12-11T09:00:00.000Z", second_read: "off" };
  const out = E.applyChildParts(draft, rules, meta);
  const st = (b, sid) => b.students.find((s) => s.student_id === sid);
  eq("the engine's words replace the draft's where it quotes the child; the focus from the child's records stands, and is marked so",
    [st(out, MAI).highlight, st(out, MAI).highlight_vi, st(out, MAI).focus_next, st(out, MAI).focus_next_vi, st(out, MAI).evidence.by, st(out, MAI).evidence.focus_by],
    [part(rules, MAI).highlight, part(rules, MAI).highlight_vi, "Keep reading aloud at home.", "Tiếp tục đọc to ở nhà.", "rules", "records"]);
  eq("where the engine has nothing of the child's own, the draft's words from the records stand, with the engine's note beside them",
    [st(out, LINH).highlight, st(out, LINH).highlight_vi, st(out, LINH).evidence.by, st(out, LINH).evidence.maybe.length, st(out, BAO).highlight, st(out, BAO).evidence.by, st(out, BAO).evidence.note],
    ["Linh Pham earned 5 points for helping.", "Linh Pham được 5 điểm vì giúp bạn.", "records", 2, "Bao Le joined the lesson.", "records", part(rules, BAO).evidence.note]);
  eq("achild with nothing anywhere stays empty; a child outside the class is not touched; the rest of the draft is kept",
    [st(out, KIM).highlight, st(out, KIM).evidence.by, st(out, OUT), out.lesson, st(out, MAI).work_ids, st(out, MAI).points],
    ["", "none", draft.students[4], draft.lesson, ["w1"], 20]);
  eq("the run is noted in the draft's sources, beside what was there", out.sources, { transcript: "monitor", work: 1, children: meta });
  ok("the draft handed in is not changed", draft.students[0].highlight === "Mai Tran earned 20 points for speaking in class today." && !("children" in draft.sources));

  // Written again after the voices changed: what an earlier run quoted does not outlive its evidence.
  const unnamed = E.childEvidence({ ...input(GARDEN), owned: input(GARDEN).owned.filter((o) => o.student_id !== MAI) });
  const again = E.applyChildParts(out, E.checkChildren(null, unnamed), { ...meta, refreshed: true });
  eq("a quote from an earlier run is not kept once its line is no longer the child's: the records' line takes its place, the old focus stays",
    [st(again, MAI).highlight, st(again, MAI).evidence.by, st(again, MAI).focus_next, st(again, MAI).evidence.focus_by, again.sources.children.refreshed],
    ["Mai Tran earned 20 points in this lesson.", "records", "Keep reading aloud at home.", "records", true]);
  const withFocus = E.applyChildParts(draft, E.checkChildren({ children: [{ id: "C1", highlight: [GOOD],
    focus: [S("Next step: answer with a reason, like {q1}.", { quotes: [Q(T.because)] })] }] }, ev), meta);
  eq("a focus the second read wrote replaces the draft's", [st(withFocus, MAI).focus_next, st(withFocus, MAI).focus_next_vi, st(withFocus, MAI).evidence.focus_by],
    ["Next step: answer with a reason, like “Because the plant make food from the sun light”.", "", "model"]);
  const focusGone = E.applyChildParts(withFocus, rules, meta);
  eq("... and is not kept by a later run that has none (it may have stood on a line that is gone)", [st(focusGone, MAI).focus_next, st(focusGone, MAI).evidence.focus_by], ["", ""]);

  // ---------------------------------------------------------------- 8. the review page and the approval
  const model = E.applyChildParts(draft, E.checkChildren({ children: [{ id: "C1", highlight: [GOOD], focus: [] }] }, ev), meta);
  const d = A.readDraft(model);
  eq("the review page reads each child's evidence back as the engine wrote it", [d.students[0].evidence, d.students[3].evidence.maybe], [st(model, MAI).evidence, [{ t: 144, text: T.weeds }, { t: 150, text: T.mango }]]);
  ok("a child the engine did not reach has no evidence, and neither has a draft from before it", !("evidence" in d.students[4]) && !A.readDraft(draft).students.some((s) => "evidence" in s));
  eq("evidence of an unknown shape is not shown", [A.readDraft({ students: [student(MAI, { evidence: { by: "magic", used: [{ quote: "x" }] } })] }).students[0].evidence,
    A.readDraft({ students: [student(MAI, { evidence: { by: "rules", level: "odd", focus_by: 7, used: [{ t: "x", quote: "kept", how: "sung" }, { quote: "" }], maybe: [{ text: "" }, { t: 3, text: "m" }], note: 5 } })] }).students[0].evidence],
    [undefined, { level: "none", by: "rules", focus_by: "", used: [{ t: -1, quote: "kept", how: "named" }], maybe: [{ t: 3, text: "m" }], note: "" }]);

  const rec = { sessionId: "s1", enrolled: [MAI, BAO, KIM, LINH], workOwner: { w1: MAI }, lessonPhotoIds: [], model: "claude-opus-5-5" };
  const review = { comments: {}, excluded: [], quiz: { include: false, due_date: null, points: null, body: null } };
  const args = A.buildApproval(d, review, rec);
  const hasKey = (v, keys) => Array.isArray(v) ? v.some((x) => hasKey(x, keys))
    : v && typeof v === "object" ? Object.entries(v).some(([k, x]) => keys.includes(k) || hasKey(x, keys)) : false;
  eq("a family's part of the report has the same fields as before", args.p_students.map((s) => Object.keys(s.part).sort().join()),
    args.p_students.map(() => "attendance,focus_next,focus_next_vi,highlight,highlight_vi,points,teacher_comment,work_ids"));
  ok("no evidence, note or unquoted line reaches a family's part or the class part",
    !hasKey([args.p_students, args.p_class_part], ["evidence", "children_evidence", "used", "maybe", "note", "after", "sources"])
      && ![T.grandma, T.flowers, T.weeds, T.mango, "not sure enough", "mic 4"].some((w) => JSON.stringify([args.p_students, args.p_class_part]).includes(w)));
  eq("the family reads the highlight the teacher approved", args.p_students[0].part.highlight, "For planting at home, Mai Tran had an idea: “We can plant the beans”.");
  eq("the staff part keeps what each child's part stood on when it was approved: the lines, their times and how each is tied",
    args.p_staff_part.children_evidence, [
      { student_id: MAI, level: "rich", by: "model", used: [{ t: 74, quote: "We can plant the beans", how: "named" }] },
      { student_id: BAO, level: "thin", by: "records", used: [] }, { student_id: KIM, level: "none", by: "none", used: [] },
      { student_id: LINH, level: "thin", by: "records", used: [{ t: -1, quote: "5 points", how: "points" }] }]);
  eq("a child left out of the report is left out of it too", A.buildApproval(d, { ...review, excluded: [MAI] }, rec).p_staff_part.children_evidence.map((c) => c.student_id), [BAO, KIM, LINH]);
  eq("a draft from before the engine approves exactly as it did", Object.keys(A.buildApproval(A.readDraft(draft), review, rec).p_staff_part).sort(), ["gaps", "model", "name_moments_accepted", "sources"]);

  // The page's own words about a run.
  const m = (o = {}) => P.readChildrenMeta({ transcript: "monitor", children: { engine: E.CHILD_ENGINE, at: "2026-12-11T09:00:00.000Z", mode: "careful", lines: "ok", second_read: "ok",
    children: 6, by_model: 3, by_rules: 1, records_only: 1, nothing: 1, sure_lines: 7, mic_lines: 2, mics_believed: false, ...o } });
  eq("a draft from before the engine carries no note of a run", [P.readChildrenMeta({}), P.readChildrenMeta({ children: {} }), P.readChildrenMeta(null), P.readChildrenMeta({ children: { at: "x" } })], [null, null, null, null]);
  eq("the run's note as the page reads it", [m(), m({ refreshed: true, mics_believed: true, lines: "failed" }), m({ lines: "odd", mics_believed: "yes", second_read: "", at: 5 })],
    [{ at: "2026-12-11T09:00:00.000Z", lines: "ok", secondRead: "ok", refreshed: false, children: 6, byModel: 3, byRules: 1, recordsOnly: 1, nothing: 1, micsBelieved: false },
      { at: "2026-12-11T09:00:00.000Z", lines: "failed", secondRead: "ok", refreshed: true, children: 6, byModel: 3, byRules: 1, recordsOnly: 1, nothing: 1, micsBelieved: true },
      { at: null, lines: "none", secondRead: "off", refreshed: false, children: 6, byModel: 3, byRules: 1, recordsOnly: 1, nothing: 1, micsBelieved: null }]);
  eq("how many parts quote the child, said in a sentence or two", [P.partsSummary(m()), P.partsSummary(m({ by_model: 1, by_rules: 0, records_only: 0, nothing: 1 })), P.partsSummary(m({ records_only: 0, nothing: 0 })),
    P.partsSummary(m({ by_model: 0, by_rules: 0 })), P.partsSummary(m({ lines: "none" })), P.partsSummary(m({ lines: "failed" }))],
    ["4 children's parts quote their own words from the recording. 2 have no line of their own to quote: each says why below.",
      "1 child's part quotes their own words from the recording. 1 has no line of their own to quote: each says why below.",
      "4 children's parts quote their own words from the recording.",
      "No line of this recording is tied to a child yet, so no part quotes a child's own words. Each child says why below.",
      "No recording transcript was read for this lesson, so each child's part comes from their records (points, work, attendance).",
      "The children's lines could not be read this time, so each child's part comes from their records. Write the children's parts again."]);
  const copied = "the app copied each child's clearest line itself";
  eq("why the AI did not write the parts, when it did not", ["ok", "nothing_to_read", "timeout", "no_time", "partly", "no_key", "off", "failed", "error", "new_word"].map((r) => P.readTrouble(m({ second_read: r }))),
    [null, null, `The AI ran out of time, so ${copied}. Write the children's parts again to give it another go.`, `The AI ran out of time, so ${copied}. Write the children's parts again to give it another go.`,
      "The AI wrote for only some of the children this time. For the others the app copied the clearest line itself. Write the children's parts again to give it another go.",
      `The AI service is not set up, so ${copied}.`, `The AI's read of each child's lines is switched off, so ${copied}.`,
      `The AI could not write the children's parts this time, so ${copied}. Write the children's parts again to try once more.`,
      `The AI could not write the children's parts this time, so ${copied}. Write the children's parts again to try once more.`,
      `The AI could not write the children's parts this time, so ${copied}. Write the children's parts again to try once more.`]);
  eq("... and nothing is said about the AI when the lines themselves could not be read", [P.readTrouble(m({ lines: "none", second_read: "off" })), P.readTrouble(m({ lines: "failed", second_read: "failed" }))], [null, null]);
  eq("the mics are explained only when the monitor did not vouch for them", [P.micsLine(m()), P.micsLine(m({ mics_believed: true })), P.micsLine(m({ mics_believed: null })), P.micsLine(m({ lines: "none" }))],
    ["In this recording the teacher's voice is on the children's mics too, so words heard at a child's mic are mostly not quoted. Voices you name and children you tap are.", null, null, null]);

  const at = "2026-12-11T09:00:00.000Z";
  const fresh = { reportMadeAt: "2026-12-11T08:00:00Z", answeredAt: ["2026-12-11T08:30:00Z", "2026-12-11T09:30:00Z", "2026-12-11T10:00:00+07:00", "2026-12-11T10:00:00Z"], waiting: 3, boardAt: "2026-12-11T08:59:59Z" };
  eq("the parts are out of date when the recording was read again, a voice was named or the mic board changed after they were written",
    [P.staleReasons(at, fresh), P.staleReasons(at, { ...fresh, reportMadeAt: "2026-12-11T09:00:01Z", answeredAt: ["2026-12-11T09:00:01Z"], boardAt: "2026-12-11T12:00:00Z" }),
      P.staleReasons(at, { reportMadeAt: null, answeredAt: [], waiting: 0, boardAt: null }), P.staleReasons(null, fresh), P.staleReasons(at, null), P.staleReasons("not a time", fresh)],
    [["You named 2 voices after these parts were written."],
      ["The recording was read again after these parts were written.", "You named 1 voice after these parts were written.", "The mic board changed after these parts were written."], [], [], [], []]);

  eq("who wrote a child's part, in a sentence", [{ by: "none", level: "absent" }, { by: "model", level: "rich" }, { by: "rules", level: "some" }, { by: "records", level: "thin" }, { by: "none", level: "none" }].map(P.writtenBy),
    ["Marked absent or excused for this lesson, so no part was written.", "The AI wrote this from the lines below. The app copied each quote from the recording.",
      "The app copied the clearest lines tied to this child. Add what was going on if you like.", "From this child's records only (points, work, attendance).", "No part was written for this child."]);
  eq("how a line is tied to the child, in words", ["named", "tapped", "mic", "teacher", "work", "points", "else"].map(P.howWords),
    ["a voice you named", "you tapped this child", "heard at this child's mic", "a line that names this child", "handed-in work", "points given in the lesson", ""]);

  // The teacher adds a line they vouch for.
  const empty = { highlight: "", highlight_vi: "" };
  eq("a line added to an empty part opens it, in both languages", P.addLine(empty, "Linh Pham", ` ${T.weeds}, `),
    { highlight: "In this lesson Linh Pham said: “We should pull the weeds after the rain stops”.", highlight_vi: "Trong buổi học, Linh Pham đã nói: “We should pull the weeds after the rain stops”." });
  const pts = { highlight: "Linh Pham earned 5 points in this lesson.", highlight_vi: "Linh Pham được 5 điểm trong buổi học này." };
  eq("a line added to a written part follows it; a question keeps its own mark", P.addLine(pts, "Linh Pham", T.mango),
    { highlight: "Linh Pham earned 5 points in this lesson. Linh Pham also said: “Teacher, can we plant a mango tree?”", highlight_vi: "Linh Pham được 5 điểm trong buổi học này. Linh Pham cũng nói: “Teacher, can we plant a mango tree?”" });
  eq("a part the teacher wrote in English only stays English only, and an open sentence is closed first", P.addLine({ highlight: "Linh Pham read the poster", highlight_vi: "" }, "Linh Pham", T.weeds),
    { highlight: "Linh Pham read the poster. Linh Pham also said: “We should pull the weeds after the rain stops”.", highlight_vi: "" });
  const added = P.addLine(pts, "Linh Pham", T.mango);
  eq("a line is added once; without the child's name or without words nothing is added", [P.addLine(added, "Linh Pham", T.mango), P.addLine(pts, "  ", T.mango), P.addLine(pts, "Linh Pham", " ... ")], [added, pts, pts]);
  eq("the page knows which lines are already in the highlight", [P.lineAdded(added.highlight, T.mango), P.lineAdded(added.highlight, T.weeds), P.lineAdded("", ""), P.quoteText("  We can,  plant - ")], [true, false, false, "We can, plant"]);
  ok("a line offered by the engine and added by the teacher reads like one the rules copied",
    P.addLine(empty, "Bao Le", part(rules, BAO).evidence.maybe[0].text).highlight === "In this lesson Bao Le said: “I think we should plant more flowers”.");

  // Roaming-adult & unmiked-TA regression checks (synthetic beginner class Comet, ages 5-6).
  {
    const K1 = id(11), K2 = id(12), K3 = id(13);
    const kids = [kid(K1, "Hoa Bui", { mic: 3 }), kid(K2, "Nam Cao", { mic: 4 }), kid(K3, "Thu Dang", { mic: 2 })];
    const comet = E.childEvidence({
      body: {
        mics: { teacher_worn: true, settings: { teacher_ref: { ok: true, reason: null } } },
        lines: [
          { t: 10, e: 13, src: "teacher", text: "Only the winning team will get a sticker." }, // src="teacher" without who:"T"
          { t: 13.4, e: 17, src: "mic4", text: "If you get a squishy, put it in your bag." },
          { t: 30, e: 33, src: "mic4", text: "Teacher will sing first, don't sing." },
          { t: 50, e: 53, src: "mic4", text: "Now listen, look at me." },
          { t: 53.5, e: 57, src: "mic3", text: "One move to the right, one move to the left." },
          { t: 57.5, e: 60, src: "mic3", text: "One step to the right." },
          { t: 60.5, e: 63, src: "teacher", text: "And clap to the left!" },
          { t: 80, e: 83, src: "mic2", text: "Plus five stars for this row." },
          { t: 85, e: 88, src: "mic2", text: "Make a straight line behind the chair." },
          { t: 90, e: 93, src: "mic2", text: "They will get two points next round.", adult: true },
          { t: 110, e: 112, src: "teacher", text: "What animal is in the box?", who: "T" },
          { t: 113, e: 115, src: "mic3", text: "A zebra!", g: "G4" },
        ],
      },
      owned: [
        { student_id: K2, t_ms: 13400, text: "If you get a squishy, put it in your bag.", how: "seat" },
        { student_id: K2, t_ms: 30000, text: "Teacher will sing first, don't sing.", how: "seat" },
        { student_id: K1, t_ms: 53500, text: "One move to the right, one move to the left.", how: "seat" },
        { student_id: K1, t_ms: 57500, text: "One step to the right.", how: "seat" },
        { student_id: K3, t_ms: 80000, text: "Plus five stars for this row.", how: "seat" },
        { student_id: K3, t_ms: 85000, text: "Make a straight line behind the chair.", how: "seat" },
        { student_id: K3, t_ms: 90000, text: "They will get two points next round.", how: "seat" },
        { student_id: K1, t_ms: 113000, text: "A zebra!", how: "named" },
      ],
      groups: { G4: "child" },
      children: kids,
      targets: ["zebra", "right", "left"],
      lesson: { class_name: "Comet", date: "2026-12-16", plan: ["Unit 5: Animals"], band: "first sentences", age_range: "5-6", beginner: true, has_ta: true },
      unanswered_voices: 0,
    });
    const ct = tools(comet);
    eq("worn src='teacher' without who='T' and adult-vetoed lines are classified as teacher",
      [comet.lines[0].kind, comet.lines[6].kind, comet.lines[9].kind], ["T", "T", "T"]);
    eq("every adult directive, prize rule and roaming dance monologue is excluded from both may-quote and maybe",
      kids.map((k) => [texts(ct.pack(k.student_id).sure), texts(ct.pack(k.student_id).mic), texts(ct.pack(k.student_id).maybe)]),
      [[["A zebra!"], [], []], [[], [], []], [[], [], []]]);
    const cp = E.childPrompt(comet);
    ok("beginner class age/band and unmiked-TA warning appear in the prompt header",
      cp.includes("Class level: ages 5-6 — first sentences.") && cp.includes("teaching assistant without a lapel microphone"));
  }

  // The site ahead of the function (it goes live minutes before the functions on every update, and a function deploy
  // can fail). "Write the children's parts again" names its lesson as children_of and sends no session_id, so a copy
  // of the function from before that request refuses it; a flag beside session_id would have had it rebuild the whole
  // draft. That refusal is said in plain words, as the section's first sentence; any other is passed on as it came.
  const uncommented = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const hook = readFileSync(resolve(repo, "src/hooks/useLessonReport.ts"), "utf8");
  const writeAgain = uncommented(hook.slice(hook.indexOf("export function useWriteChildParts"), hook.indexOf("export function useChildPartsFreshness")));
  ok("the request names its lesson as children_of and carries no session_id",
    /functions\.invoke\("lesson-report-draft", \{ body: \{ children_of: sessionId, redo \} \}\)/.test(writeAgain) && !/session_id/.test(writeAgain)
      && /throw new Error\(childPartsRefusal\(await functionError\(error\)\)\)/.test(writeAgain));
  eq("an older function's refusal is said in plain words; any other refusal is passed on as it came",
    [P.childPartsRefusal("session_id is required"), P.childPartsRefusal("This lesson's draft has been built 6 times today"), P.childPartsRefusal("")],
    ["This part of the app is still being updated, so nothing was started. Try again in a few minutes.", "This lesson's draft has been built 6 times today", ""]);
  const section = readFileSync(resolve(repo, "src/components/lessonReports/ChildPartEvidence.tsx"), "utf8");
  ok("... and the section says it as its first sentence, not under Details",
    /failure\.detail === CHILD_PARTS_NOT_YET \? <p>\{CHILD_PARTS_NOT_YET\} Families see what they saw before\.<\/p>/.test(section));

  // Step 4 (31 Dec 2026): every report with 0 named children says WHY nobody was named, and reminds the teacher when
  // there has been no voice roll call.
  const bNoMics = { lines: [{ t: 1, e: 3, text: "Hello" }] };
  const bNoRollCall = { lines: [{ t: 1, e: 3, text: "Hello" }], mics: { tracks: ["mic1", "mic2"], enrol: { turns: 0, roll_call: [] } } };
  const bShortRoll = { mics: { tracks: ["mic1"], enrol: { turns: 0, roll_call: [{ outcome: "refused", reason: "too_little_speech" }] } } };
  const bSilent = { mics: { tracks: ["mic1"], enrol: { turns: 1, roll_call: [], mic_first: { live: { on: false } } } } };
  const bWaiting = { mics: { tracks: ["mic1"], enrol: { turns: 1, roll_call: [{ outcome: "group" }], mic_first: { turns: { all: 1, bound: 1 }, second: { anchored: 2, teacher_anchor: true } } } } };
  eq("whyNobodyNamedCode and whyNobodyNamedFromBody agree across every unnamed-report case",
    [
      [E.whyNobodyNamedCode(null, 0), P.whyNobodyNamedFromBody(null, 0)],
      [E.whyNobodyNamedCode(bNoMics, 0), P.whyNobodyNamedFromBody(bNoMics, 0)],
      [E.whyNobodyNamedCode(bNoRollCall, 0), P.whyNobodyNamedFromBody(bNoRollCall, 0)],
      [E.whyNobodyNamedCode(bShortRoll, 0), P.whyNobodyNamedFromBody(bShortRoll, 0)],
      [E.whyNobodyNamedCode(bSilent, 3), P.whyNobodyNamedFromBody(bSilent, 3)],
      [E.whyNobodyNamedCode(bWaiting, 4), P.whyNobodyNamedFromBody(bWaiting, 4)],
      [E.whyNobodyNamedCode(bWaiting, 0), P.whyNobodyNamedFromBody(bWaiting, 0)],
    ],
    [
      [null, null],
      ["no_mics", "no_mics"],
      ["no_roll_call_or_taps", "no_roll_call_or_taps"],
      ["roll_call_too_short", "roll_call_too_short"],
      ["silent_testing", "silent_testing"],
      ["voices_waiting", "voices_waiting"],
      ["no_clear_match", "no_clear_match"],
    ]);
  const wNoRoll = P.nobodyNamedWords("no_roll_call_or_taps", 5);
  ok("nobodyNamedWords states why nobody was named, reminds the teacher to run a ~30 s voice roll call, and notes waiting voice questions",
    wNoRoll && /no voice roll call/.test(wNoRoll.reason) && /30 seconds/.test(wNoRoll.reminder ?? "") && /5 voice questions/.test(wNoRoll.reminder ?? "") && wNoRoll.needsRollCall === true);
  const mWhy = P.readChildrenMeta({ children: { engine: E.CHILD_ENGINE, lines: "ok", second_read: "nothing_to_read", why_none: "no_roll_call_or_taps", unanswered_voices: 6 } });
  eq("readChildrenMeta reads optional why_none and unanswered_voices when present",
    [mWhy.whyNone, mWhy.unansweredVoices], ["no_roll_call_or_taps", 6]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
