// What a family reads about their own child in a lesson report (owner, 1 Jan 2027, on a report that said only that the
// teacher gave the child a turn when the materials were handed out: "in 90min that's what the kid did in the lesson?").
// Held here, with no database and no model:
//   1. whatever a model writes, a child's part never stands on the teacher's talk, on points or on "took part";
//   2. the teacher's taps write exact sentences, in both languages, with progress and two minutes for home;
//   3. the last check on any family text, and what is said before approving;
//   4. what reaches a family and what stays with the staff, and the three screens that show it.
// The pass mark for the build: this file is not edited to make it pass. Every lesson, name and sentence is made up.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => Array.isArray(v) ? v.map(canon)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
const eq = (n, g, w) => { const a = JSON.stringify(canon(g)), b = JSON.stringify(canon(w)); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };
/** A part that cannot run (a file that is not there yet) is one failure, and the others still run. */
const section = async (name, f) => { console.log(`\n${name}`); try { await f(); } catch (e) { ok(`${name}: runs`, false, String(e?.message ?? e).split("\n")[0].slice(0, 200)); } };

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const need = createRequire(join(repo, "package.json"));
const dir = mkdtempSync(join(repo, "node_modules", ".child-part-"));
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
let n = 0;
/** The real source, bundled. */
async function load(contents) {
  const out = await build({ stdin: { contents, resolveDir: repo, loader: "tsx" }, bundle: true, write: false, format: "cjs", platform: "node", packages: "external",
    logLevel: "silent", jsx: "automatic", define: { "import.meta.env": JSON.stringify({ VITE_SUPABASE_URL: "http://localhost:1", VITE_SUPABASE_PUBLISHABLE_KEY: "none" }) }, tsconfigRaw: { compilerOptions: { jsx: "react-jsx", baseUrl: repo, paths: { "@/*": ["./src/*"] } } } });
  const file = join(dir, `m${n++}.cjs`);
  writeFileSync(file, out.outputFiles[0].contents);
  return need(file);
}
const read = (rel) => readFileSync(join(repo, rel), "utf8");
const FN = "supabase/functions/_lib/child-part.ts", WEB = "src/lib/childPart.ts";

// ---------------------------------------------------------------- a made-up lesson
const U = (k) => `${String(k).repeat(8)}-${String(k).repeat(4)}-4${String(k).repeat(3)}-8${String(k).repeat(3)}-${String(k).repeat(12)}`;
const [MAI, ROCKET, BAO, AN] = [1, 2, 3, 4].map(U);
const kid = (student_id, name, o = {}) => ({ student_id, name, nicknames: [], attendance: "Present", points: 0, awards: [], work: [], mic: null, last_focus: "", ...o });
const WORK = "My best party was in winter. We eat a big cake and I give my sister a red star.";
const KIDS = () => [
  kid(MAI, "Mai Tran", { points: 20, awards: [{ points: 20, note: "full sentence" }] }),
  kid(ROCKET, "Rocket", { points: -50, awards: [{ points: -50, note: "shouting" }] }),
  kid(BAO, "Bao Le", { work: [{ work_id: "w1", text: WORK }], points: 300, awards: [{ points: 300, note: "Great Work" }] }),
  kid(AN, "An Vu", { attendance: "Absent" }),
];
// [second, who (T: the teacher; a child's id: a voice the teacher named), words]
const LINES = [
  [10, "T", "Okay, take one paper and pass the rest to the back."],
  [20, "T", "This one is for Rocket."],
  [30, "T", "Rocket, it is your turn now."],
  [40, "T", "Mai Tran, why do we need to sleep early?"],
  [44, MAI, "Because we have to get up early for school"],
  [50, "T", "Very good, Mai Tran, I like that answer a lot."],
  [60, MAI, "Yes"],
  [70, "T", "Now Bao Le will help me with the lights."],
];
const input = (o = {}) => ({
  body: { lines: LINES.map(([t, who, text]) => ({ t, e: t + 3, text, src: who === "T" ? "teacher" : "mic1", ...(who === "T" ? { who: "T" } : { g: "G1" }) })), mics: { teacher_worn: true, settings: {} } },
  owned: LINES.filter(([, who]) => who !== "T").map(([t, who, text]) => ({ student_id: who, t_ms: t * 1000, text, how: "named" })),
  groups: { G1: "child" }, children: o.children ?? KIDS(), targets: ["have to"], unanswered_voices: 0,
  lesson: { class_name: "Maple", date: "2026-12-10", plan: ["Daily routines"], ...(o.beginner ? { beginner: true } : {}) },
});
const S = (en, o = {}) => ({ en, vi: "", quotes: [], about: [], work: [], better: "", ...o });
const LINE = (ord, from = 0, to = -1) => ({ line: ord, work: "", from, to });
const PAPER = (from, to, work = "W1") => ({ line: -1, work, from, to });

await section("1. a part never stands on the teacher's talk", async () => {
  const E = await load(`export * from "./supabase/functions/_lib/child-highlights.ts";`);
  const ev = E.childEvidence(input());
  const ord = (text) => ev.lines.find((l) => l.text === text).ord;
  const CODE = { [MAI]: "C1", [ROCKET]: "C2", [BAO]: "C3", [AN]: "C4" };
  const write = (sid, highlight, focus = [], e = ev) => E.checkChildren({ children: [{ id: CODE[sid], highlight, focus }] }, e).find((p) => p.student_id === sid);
  const handed = write(ROCKET, [S("When the teacher handed out the lesson materials, the teacher gave {{NAME}} a turn and said this one was for {{NAME}}.",
    { vi: "Khi phát tài liệu, cô giáo cho {{NAME}} một lượt và nói cái này là của {{NAME}}.", about: [ord("This one is for Rocket."), ord("Rocket, it is your turn now.")] })]);
  eq("the sentence that began this (the teacher handing something to the child) is not written", [handed.highlight, handed.highlight_vi, handed.evidence.by], ["", "", "none"]);
  eq("... and the teacher's lines are kept for the teacher to remember by, staff only", handed.evidence.recall,
    [{ t: 20, text: "This one is for Rocket.", how: "teacher" }, { t: 30, text: "Rocket, it is your turn now.", how: "teacher" }]);
  const gone = (sid, list, focus = []) => list.map((s) => write(sid, [s], focus).highlight);
  eq("nor the points, however they are written", gone(BAO, [S("{{NAME}} earned {points} for taking part."), S("{{NAME}} earned {points} points for great work."), S("{{NAME}} earned many points today.")]), ["", "", ""]);
  eq("nor what the teacher said about the child, asked of the child, or thought of it", gone(BAO, [
    S("The teacher asked {{NAME}} to help with the lights.", { about: [ord("Now Bao Le will help me with the lights.")] }), S("{{NAME}} was chosen to help with the lights.", { about: [ord("Now Bao Le will help me with the lights.")] }),
    S("{{NAME}} did a great job.", { work: ["W1"] }), S("{{NAME}} wrote about a party in winter.", { work: ["W1"] })]), ["", "", "", ""]);
  eq("points alone, below zero or above, write nothing when no model answered", E.checkChildren(null, ev).map((p) => p.highlight),
    ["In this lesson Mai Tran said: “Because we have to get up early for school”.", "", "", ""]);
  ok("no points reach the model's text, and points taken away are not told as praise", !/\{points\}|-50|300/.test(E.childPrompt(ev))
    && E.childPrompt(ev).includes("full sentence") && !E.childPrompt(ev).includes("shouting"));

  const own = write(BAO, [S("Writing about a favourite party, {{NAME}} told us: {q1}.", { vi: "Viết về bữa tiệc yêu thích, {{NAME}} kể: {q1}.", quotes: [PAPER(6, 10)], work: ["W1"] })],
    [S("Next step: the past form of give. {q1} becomes {better}.", { quotes: [PAPER(12, 18)], better: "I gave my sister a red star" })]);
  eq("the child's own writing is quoted by the app, word for word", [own.highlight, own.highlight_vi, own.evidence.by, own.evidence.used[0]],
    ["Writing about a favourite party, Bao Le told us: “We eat a big cake”.", "Viết về bữa tiệc yêu thích, Bao Le kể: “We eat a big cake”.", "model", { t: -1, quote: "We eat a big cake", how: "work" }]);
  eq("... and may be corrected by a word or two", own.focus_next, "Next step: the past form of give. “I give my sister a red star” becomes “I gave my sister a red star”.");
  ok("a child with only written work is sent to the model; a child only the teacher spoke of is not", E.childrenToWrite(ev).map((p) => p.code).join() === "C1,C3");
  eq("work of another number, or a typed quote, is refused", gone(BAO, [S("{{NAME}} wrote {q1}.", { quotes: [PAPER(0, -1, "W2")] }), S("{{NAME}} wrote “We eat a big cake”.", { work: ["W1"] })]), ["", ""]);

  const fallback = "In this lesson Mai Tran said: “Because we have to get up early for school”.";
  eq("the teacher's question may set the scene of the child's own words", write(MAI, [S("Asked why we need to sleep early, {{NAME}} gave a reason: {q1}.", { quotes: [LINE(ord("Because we have to get up early for school"))] })]).highlight,
    "Asked why we need to sleep early, Mai Tran gave a reason: “Because we have to get up early for school”.");
  eq("one word is not a highlight", write(MAI, [S("{{NAME}} answered {q1}.", { quotes: [LINE(ord("Yes"))] })]).highlight, fallback);
  const young = E.childEvidence(input({ beginner: true }));
  eq("... but in a beginners' class a one-word answer is a real one", write(MAI, [S("{{NAME}} answered {q1}.", { quotes: [LINE(ord("Yes"))] })], [], young).highlight, "Mai Tran answered “Yes”.");
  const q = { quotes: [LINE(ord("Because we have to get up early for school"))] };
  eq("a sentence that leans on one before it, or does not say who, is dropped", [S("Then {{NAME}} said {q1}.", q), S("Later, {{NAME}} said {q1}.", q), S("{{NAME}} also said {q1}.", q), S("A good reason came next: {q1}.", q)]
    .map((s) => write(MAI, [s]).highlight), [1, 2, 3, 4].map(() => fallback));
  eq("... and the good sentence beside it stands", write(MAI, [S("Later, {{NAME}} said {q1}.", q), S("{{NAME}} gave a reason: {q1}.", q)]).highlight, "Mai Tran gave a reason: “Because we have to get up early for school”.");

  // Thousands of replies a careless model could send, the same ones every run.
  let seed = 20270101;
  const rnd = (k) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * k); };
  const OPEN = ["{{NAME}}", "The teacher", "Then {{NAME}}", "Later, the teacher", "At the start, {{NAME}}", "{{NAME}} also", "In class, the teacher gave {{NAME}} a paper and", "She"];
  const DID = ["said", "earned {points} points and said", "took part", "did a great job with", "was given a turn", "wrote", "got stars for", "did not listen"];
  const own2 = { [MAI]: "Because we have to get up early for school Yes", [BAO]: WORK };
  const bad = [];
  let written = 0;
  for (let i = 0; i < 4000; i++) {
    const sid = [MAI, ROCKET, BAO, AN][rnd(4)];
    const sentence = () => S(`${OPEN[rnd(8)]} ${DID[rnd(8)]}${["", " {q1}", " {q1} and {q2}", " {better}"][rnd(4)]}.`, {
      quotes: Array.from({ length: rnd(3) }, () => (rnd(4) === 0 ? LINE(1 + rnd(9), rnd(4), rnd(10) - 1) : sid === BAO ? PAPER(rnd(6), rnd(18) - 1, ["W1", "W2", "w1"][rnd(3)]) : LINE(5 + 2 * rnd(2), rnd(4), rnd(10) - 1))),
      about: Array.from({ length: rnd(3) }, () => 1 + rnd(9)), work: rnd(2) ? ["W1"] : [], better: rnd(3) ? "" : "We ate a big cake" });
    const p = write(sid, Array.from({ length: 1 + rnd(3) }, sentence));
    if (p.evidence.by === "model") written++;
    if (!p.highlight) continue;
    const quotes = [...p.highlight.matchAll(/“([^”]*)”/g)].map((m) => m[1]);
    const fine = quotes.length > 0 && quotes.some((x) => x.split(" ").length >= 3) && quotes.every((x) => (own2[sid] ?? "").includes(x)) && p.highlight.includes(KIDS().find((c) => c.student_id === sid).name)
      && !/\b(points?|stars|great job|then|later|also|she|did not)\b/i.test(p.highlight.replace(/“[^”]*”/g, "")) && !/^(the teacher|later|then)/i.test(p.highlight);
    if (!fine) bad.push(p.highlight);
  }
  ok("4,000 careless replies: every line written quotes that child's own words and says who", bad.length === 0, bad.length ? `${bad.length} bad, e.g. ${bad[0].slice(0, 160)}` : "");
  ok("... and good ones among them do get through", written > 20, `${written}`);
});

const P = await load(`export * from "./${WEB}";`).catch(() => null);
const CTX = (o = {}) => ({ attendance: "Present", last_focus: "", last_focus_vi: "", history: [], ...o });
const T = (chip, target = "") => ({ chip, target });

await section("2. the teacher's taps", async () => {
  eq("one file, kept twice: the website's copy and the function's are the same, and import nothing", [read(FN) === read(WEB), /^\s*import\s/m.test(read(FN)), P.PART_ENGINE], [true, false, "hec-child-part/1"]);
  const none = P.emptyPart();
  eq("nothing tapped, nothing added", [none, P.composePart(none, "Mai Tran", [], CTX())], [1, 2].map(() => ({ highlight: "", highlight_vi: "", progress: "", progress_vi: "", focus_next: "", focus_next_vi: "", home: "", home_vi: "" })));
  // Every chip, without and with words of the lesson: [highlight or focus, in Vietnamese, home, in Vietnamese].
  const TABLE = [
    ["full_sentences", "", "Mai Tran spoke in full sentences today.", "Hôm nay Mai Tran nói được câu đầy đủ.", "Two minutes at home: ask Mai Tran one question in English and wait for a full sentence.", "Hai phút ở nhà: hỏi Mai Tran một câu tiếng Anh và chờ Mai Tran trả lời cả câu."],
    ["full_sentences", "have to", "Mai Tran spoke in full sentences today, using “have to”.", "Hôm nay Mai Tran nói được câu đầy đủ, có dùng “have to”.", "Two minutes at home: ask Mai Tran to say two sentences with “have to”.", "Hai phút ở nhà: nhờ Mai Tran nói hai câu có “have to”."],
    ["answered_alone", "", "Mai Tran answered without help today.", "Hôm nay Mai Tran tự trả lời, không cần gợi ý.", "Two minutes at home: ask Mai Tran one question in English and wait for a full sentence.", "Hai phút ở nhà: hỏi Mai Tran một câu tiếng Anh và chờ Mai Tran trả lời cả câu."],
    ["answered_alone", "have to", "Mai Tran answered without help today, using “have to”.", "Hôm nay Mai Tran tự trả lời, không cần gợi ý, có dùng “have to”.", "Two minutes at home: ask Mai Tran to say two sentences with “have to”.", "Hai phút ở nhà: nhờ Mai Tran nói hai câu có “have to”."],
    ["asked_question", "", "Mai Tran asked a question in English today.", "Hôm nay Mai Tran đặt được câu hỏi bằng tiếng Anh.", "Two minutes at home: ask Mai Tran one question in English and wait for a full sentence.", "Hai phút ở nhà: hỏi Mai Tran một câu tiếng Anh và chờ Mai Tran trả lời cả câu."],
    ["asked_question", "have to", "Mai Tran asked a question in English today, using “have to”.", "Hôm nay Mai Tran đặt được câu hỏi bằng tiếng Anh, có dùng “have to”.", "Two minutes at home: ask Mai Tran to say two sentences with “have to”.", "Hai phút ở nhà: nhờ Mai Tran nói hai câu có “have to”."],
    ["read_aloud", "", "Mai Tran read aloud clearly today.", "Hôm nay Mai Tran đọc to và rõ ràng.", "Two minutes at home: listen to Mai Tran read one page aloud.", "Hai phút ở nhà: nghe Mai Tran đọc to một trang."],
    ["read_aloud", "have to", "Mai Tran read “have to” aloud clearly today.", "Hôm nay Mai Tran đọc “have to” to và rõ ràng.", "Two minutes at home: listen to Mai Tran read “have to” aloud.", "Hai phút ở nhà: nghe Mai Tran đọc to “have to”."],
    ["wrote_alone", "", "Mai Tran wrote without copying today.", "Hôm nay Mai Tran tự viết, không chép lại.", "Two minutes at home: ask Mai Tran to write two sentences about today.", "Hai phút ở nhà: nhờ Mai Tran viết hai câu về ngày hôm nay."],
    ["wrote_alone", "have to", "Mai Tran wrote without copying today, using “have to”.", "Hôm nay Mai Tran tự viết, không chép lại, có dùng “have to”.", "Two minutes at home: ask Mai Tran to write two sentences with “have to”.", "Hai phút ở nhà: nhờ Mai Tran viết hai câu có “have to”."],
    ["used_new_words", "", "Mai Tran remembered new words and used them today.", "Hôm nay Mai Tran nhớ và dùng được từ mới.", "Two minutes at home: ask Mai Tran to teach you three new words.", "Hai phút ở nhà: nhờ Mai Tran dạy lại ba từ mới."],
    ["used_new_words", "have to", "Mai Tran remembered “have to” and used it today.", "Hôm nay Mai Tran nhớ và dùng được “have to”.", "Two minutes at home: ask Mai Tran to teach you “have to” and use it in a sentence.", "Hai phút ở nhà: nhờ Mai Tran dạy lại “have to” và đặt một câu."],
    ["helped_classmate", "", "Mai Tran helped a classmate with the work today.", "Hôm nay Mai Tran giúp bạn làm bài.", "", ""],
    ["helped_classmate", "have to", "Mai Tran helped a classmate with “have to” today.", "Hôm nay Mai Tran giúp bạn học “have to”.", "", ""],
    ["kept_trying", "", "Mai Tran kept trying today until the answer was right.", "Hôm nay Mai Tran cố gắng đến khi làm đúng.", "", ""],
    ["kept_trying", "have to", "Mai Tran kept trying with “have to” today until it was right.", "Hôm nay Mai Tran cố gắng với “have to” đến khi làm đúng.", "", ""],
    ["next_speaking", "", "Say a full sentence each time, not one word.", "Mỗi lần trả lời, nói cả câu thay vì một từ.", "Two minutes at home: ask Mai Tran one question in English and wait for a full sentence.", "Hai phút ở nhà: hỏi Mai Tran một câu tiếng Anh và chờ Mai Tran trả lời cả câu."],
    ["next_speaking", "have to", "Say a full sentence each time, using “have to”.", "Mỗi lần trả lời, nói cả câu, có dùng “have to”.", "Two minutes at home: ask Mai Tran to say two sentences with “have to”.", "Hai phút ở nhà: nhờ Mai Tran nói hai câu có “have to”."],
    ["next_reading", "", "Read a short text aloud without stopping.", "Đọc to một đoạn ngắn không ngắt quãng.", "Two minutes at home: listen to Mai Tran read one page aloud.", "Hai phút ở nhà: nghe Mai Tran đọc to một trang."],
    ["next_reading", "have to", "Read “have to” aloud without stopping.", "Đọc to “have to” không ngắt quãng.", "Two minutes at home: listen to Mai Tran read “have to” aloud.", "Hai phút ở nhà: nghe Mai Tran đọc to “have to”."],
    ["next_writing", "", "Write two sentences without copying.", "Tự viết hai câu, không chép lại.", "Two minutes at home: ask Mai Tran to write two sentences about today.", "Hai phút ở nhà: nhờ Mai Tran viết hai câu về ngày hôm nay."],
    ["next_writing", "have to", "Write two sentences without copying, using “have to”.", "Tự viết hai câu, không chép lại, có dùng “have to”.", "Two minutes at home: ask Mai Tran to write two sentences with “have to”.", "Hai phút ở nhà: nhờ Mai Tran viết hai câu có “have to”."],
    ["next_words", "", "Remember the new words and use them in a sentence.", "Nhớ các từ mới và dùng trong câu.", "Two minutes at home: ask Mai Tran to teach you three new words.", "Hai phút ở nhà: nhờ Mai Tran dạy lại ba từ mới."],
    ["next_words", "have to", "Remember “have to” and use it in a sentence.", "Nhớ “have to” và dùng trong câu.", "Two minutes at home: ask Mai Tran to teach you “have to” and use it in a sentence.", "Hai phút ở nhà: nhờ Mai Tran dạy lại “have to” và đặt một câu."],
  ];
  eq("the chips, in order", P.CHIPS.map((c) => [c.code, c.kind, c.label, c.label_vi]), [
    ["full_sentences", "did", "Spoke in full sentences", "Nói câu đầy đủ"],
    ["answered_alone", "did", "Answered without help", "Tự trả lời"],
    ["asked_question", "did", "Asked a question in English", "Đặt câu hỏi bằng tiếng Anh"],
    ["read_aloud", "did", "Read aloud clearly", "Đọc to, rõ ràng"],
    ["wrote_alone", "did", "Wrote without copying", "Tự viết, không chép"],
    ["used_new_words", "did", "Used new words", "Dùng từ mới"],
    ["helped_classmate", "did", "Helped a classmate", "Giúp bạn"],
    ["kept_trying", "did", "Kept trying until it was right", "Cố gắng đến khi đúng"],
    ["goal_met", "goal", "Reached last lesson's goal", "Đạt mục tiêu buổi trước"],
    ["next_speaking", "next", "Next: speak in full sentences", "Cần luyện nói"],
    ["next_reading", "next", "Next: read aloud", "Cần luyện đọc"],
    ["next_writing", "next", "Next: write alone", "Cần luyện viết"],
    ["next_words", "next", "Next: remember the words", "Cần nhớ từ"],
  ]);
  for (const [chip, target, ...want] of TABLE) {
    const p = P.composePart(none, "Mai Tran", [T(chip, target)], CTX());
    const next = chip.startsWith("next_");
    eq(`${chip}${target ? " with words" : ""}`, [next ? p.focus_next : p.highlight, next ? p.focus_next_vi : p.highlight_vi, p.home, p.home_vi, next ? p.highlight : p.focus_next, p.progress], [...want, "", ""]);
    eq("... and the last check finds nothing wrong with it", [P.familyTextProblems(p.highlight, p.highlight_vi, "Mai Tran"), P.familyTextProblems(p.focus_next, p.focus_next_vi, "Mai Tran", "other"), P.familyTextProblems(p.home, p.home_vi, "Mai Tran", "other")], [[], [], []]);
  }
  eq("names and words that hold the letters N and T are copied as they are", P.composePart(none, "Tam N T", [T("full_sentences", "N or T")], CTX()).highlight, "Tam N T spoke in full sentences today, using “N or T”.");

  const auto = { ...none, highlight: "Mai Tran wrote “We eat a big cake”.", highlight_vi: "Mai Tran viết “We eat a big cake”.", focus_next: "Next step: the past form of eat.", focus_next_vi: "Bước tiếp theo: quá khứ của eat." };
  const both = P.composePart(auto, "Mai Tran", [T("kept_trying"), T("next_writing", "ate"), T("read_aloud")], CTX());
  eq("what the teacher saw comes first, then the child's own words; the teacher's next step goes before the app's", [both.highlight, both.highlight_vi, both.focus_next, both.home],
    ["Mai Tran kept trying today until the answer was right. Mai Tran read aloud clearly today. Mai Tran wrote “We eat a big cake”.",
      "Hôm nay Mai Tran cố gắng đến khi làm đúng. Hôm nay Mai Tran đọc to và rõ ràng. Mai Tran viết “We eat a big cake”.",
      "Write two sentences without copying, using “ate”.", "Two minutes at home: ask Mai Tran to write two sentences with “ate”."]);
  eq("when the app's line has no Vietnamese the English stands alone, never half of it", P.composePart({ ...auto, highlight_vi: "" }, "Mai Tran", [T("read_aloud")], CTX()).highlight_vi, "");
  eq("an absent or excused child gets nothing, whatever was tapped", ["Absent", "Excused"].map((attendance) => P.composePart(auto, "Mai Tran", [T("read_aloud")], CTX({ attendance }))), [none, none]);
  eq("taps are cleaned: unknown ones and repeats go, three at most, marks and long words go", P.cleanTaps([T("handed_out"), T("read_aloud", ' “the  {cat}” '), T("read_aloud"), null, T("kept_trying", "x".repeat(61)), T("goal_met"), T("next_words")]),
    [T("read_aloud", "the cat"), T("kept_trying"), T("goal_met")]);
  eq("... and anything that is not a list is no taps", [P.cleanTaps(null), P.cleanTaps("read_aloud"), P.cleanTaps({ chip: "read_aloud" })], [[], [], []]);

  // Progress: against the child's own past, and only what the taps prove.
  const prog = (taps, o) => { const p = P.composePart(none, "Mai Tran", taps, CTX(o)); return [p.progress, p.progress_vi]; };
  const h = (...xs) => xs.map(([date, ...taps]) => ({ date, taps: taps.map((c) => T(c)) }));
  eq("last lesson's goal reached", prog([T("goal_met")], { last_focus: "Say a full sentence each time.", last_focus_vi: "Nói cả câu." }),
    ["Mai Tran reached last lesson's goal: “Say a full sentence each time.”", "Mai Tran đã đạt mục tiêu của buổi trước: “Nói cả câu.”"]);
  eq("... says nothing when there was no goal", prog([T("goal_met")], {}), ["", ""]);
  const step = ["Speaking was Mai Tran's next step on 8/12, and today Mai Tran did it.", "Nói là mục tiêu của Mai Tran ngày 8/12, và hôm nay Mai Tran đã làm được."];
  eq("a next step the child now did, with its day", prog([T("answered_alone")], { history: h(["2026-12-09"], ["2026-12-08", "next_speaking"]) }), step);
  eq("... not when a lesson since already showed it, when it was another skill, or when today asks for it again",
    [prog([T("answered_alone")], { history: h(["2026-12-09", "asked_question"], ["2026-12-08", "next_speaking"]) }), prog([T("read_aloud")], { history: h(["2026-12-08", "next_speaking"]) }), prog([T("next_speaking")], { history: h(["2026-12-08", "next_speaking"]) })], [["", ""], ["", ""], ["", ""]]);
  eq("three lessons in a row, and four", [prog([T("asked_question")], { history: h(["2026-12-09", "asked_question"], ["2026-12-08", "asked_question"], ["2026-12-03"]) }), prog([T("asked_question")], { history: h(...[9, 8, 7].map((d) => [`2026-12-0${d}`, "asked_question"])) })[0]],
    [["3 lessons in a row for Mai Tran: asked a question in English.", "3 buổi liên tiếp của Mai Tran: đặt câu hỏi bằng tiếng Anh."], "4 lessons in a row for Mai Tran: asked a question in English."]);
  eq("... a lesson without the tap ends the row, and two are not a row", [prog([T("read_aloud")], { history: h(["2026-12-09", "read_aloud"], ["2026-12-08"], ["2026-12-07", "read_aloud"]) }), prog([T("read_aloud")], { history: h(["2026-12-09", "read_aloud"]) })], [["", ""], ["", ""]]);

  // A tap changed on the page.
  const ctx = CTX(), a = [T("read_aloud")], b = [T("next_words", "soil")];
  const was = P.composePart(auto, "Mai Tran", a, ctx);
  eq("changing the taps rewrites the lines nobody typed in", P.retap(was, auto, "Mai Tran", a, b, ctx), P.composePart(auto, "Mai Tran", b, ctx));
  eq("... taking them all away gives back what the app had written", P.retap(was, auto, "Mai Tran", a, [], ctx), auto);
  const typed = { ...was, highlight: "Mai Tran read the whole poem to the class." };
  eq("a line the teacher typed stays as typed, in both languages; the other lines follow the taps", P.retap(typed, auto, "Mai Tran", a, b, ctx),
    { ...P.composePart(auto, "Mai Tran", b, ctx), highlight: typed.highlight, highlight_vi: was.highlight_vi });
  eq("... and so does one typed in Vietnamese only", P.retap({ ...was, home_vi: "Đọc cùng mẹ." }, auto, "Mai Tran", a, b, ctx).home, was.home);

  // The whole child of a draft, as the page holds it.
  const kidNow = { student_id: MAI, attendance: "Present", ...auto, auto, taps: [], tap_context: CTX({ history: h(["2026-12-08", "next_reading"]) }), points: 5 };
  const tapped = P.tapStudent(kidNow, "Mai Tran", a);
  eq("a tap changes the child's text and nothing else of the child", [tapped.highlight, tapped.progress, tapped.taps, tapped.auto, tapped.points],
    ["Mai Tran read aloud clearly today. Mai Tran wrote “We eat a big cake”.", "Reading was Mai Tran's next step on 8/12, and today Mai Tran did it.", a, auto, 5]);
  eq("... the same taps again change nothing, and none gives the child back", [P.tapStudent(tapped, "Mai Tran", a), P.tapStudent(tapped, "Mai Tran", [])], [tapped, kidNow]);
  eq("the register changed to absent: what the app wrote goes, what the teacher typed stays", [P.tapStudent({ ...tapped, attendance: "Absent" }, "Mai Tran", a), P.tapStudent({ ...tapped, attendance: "Absent", highlight: "We missed you, Mai Tran." }, "Mai Tran", a)]
    .map((s) => [s.highlight, s.home, s.tap_context.attendance]), [["", "", "Absent"], ["We missed you, Mai Tran.", "", "Absent"]]);
  eq("... and back to present: it returns", P.tapStudent({ ...P.tapStudent({ ...tapped, attendance: "Absent" }, "Mai Tran", a), attendance: "Present" }, "Mai Tran", a), tapped);
  const oldDraft = P.tapStudent({ student_id: MAI, attendance: "Present", highlight: "Mai Tran read a poem.", highlight_vi: "" }, "Mai Tran", a);
  eq("a draft from before the taps keeps its own words beside the tap", [oldDraft.highlight, P.tapStudent(oldDraft, "Mai Tran", []).highlight], ["Mai Tran read aloud clearly today. Mai Tran read a poem.", "Mai Tran read a poem."]);
});

await section("3. the last check on a family's text", async () => {
  const say = (en, vi = "", field) => P.familyTextProblems(en, vi, "Rocket", field);
  const BAD = [
    ["When the teacher handed out the lesson materials, the teacher gave Rocket a turn and said this one was for Rocket.", ["teacher_talk"]],
    ["The teacher then used Rocket's idea.", ["teacher_talk"]],
    ["The teacher told Rocket “well done”.", ["teacher_talk"]],
    ["Rocket earned 300 for taking part.", ["points", "hollow"]],
    ["Rocket earned -50 points in this lesson.", ["points"]],
    ["Rocket got 20 points.", ["points"]],
    ["Earned stars for taking part today.", ["points", "hollow", "no_name"]],
    ["Rocket did a great job today.", ["hollow"]],
    ["Rocket did a great job with “to get up early”.", ["hollow"]],
    ["Rocket participated well in the lesson.", ["hollow"]],
    ["Later, Rocket read the second page.", ["orphan"]],
    ["Rocket read page one. Then Rocket read page two.", ["orphan"]],
    ["Rocket also read the second page.", ["orphan"]],
    ["Rocket read his story.", ["gendered"]],
    ["Read the whole story aloud.", ["no_name"]],
    ["Rocket is behind on a couple of homework.", ["negative"]],
    ["Rocket didn't listen to the story.", ["negative"]],
  ];
  for (const [text, want] of BAD) eq(`found: ${text}`, say(text).sort(), [...want].sort());
  eq("found in the Vietnamese too", [say("", "Rocket được 300 điểm."), say("", "Rocket tham gia tích cực."), say("", "Cô bé đọc to cả bài.")], [["points"], ["hollow"], ["gendered"]]);
  const GOOD = [
    "Asked why we sleep early, Rocket gave a reason: “Because we have to get up early for school”.",
    "When the teacher asked about parties, Rocket said “We eat a big cake”.",
    "Rocket wrote correct negative sentences: “I don't want a pen”.",
    "Rocket said “he did a good job. She earned 20 points.” when telling the story.",
    "Rocket asked “Can I read my story?” Rocket read it to the class.",
    "Rocket argued from a strong point of view about the stars in the night sky.",
    "Rocket didn't stop at one word: “We have to sleep early”.",
    "", "   ",
  ];
  for (const text of GOOD) eq(`fine: ${text || "nothing at all"}`, say(text), []);
  eq("fine in Vietnamese: a point of view, a place", [say("", "Rocket nêu quan điểm của mình về thời điểm đi ngủ.")], [[]]);
  eq("a next step or a home task needs no name, and may say what was not done yet", say("Say a full sentence each time, not one word.", "", "other"), []);

  const names = { [MAI]: "Mai Tran", [ROCKET]: "Rocket", [BAO]: "Bao Le", [AN]: "An Vu" };
  const s = (student_id, highlight, o = {}) => ({ student_id, attendance: "Present", highlight, highlight_vi: "", ...o });
  const four = [s(MAI, "Mai Tran wrote “We eat a big cake”."), s(ROCKET, "The teacher gave Rocket a turn."), s(BAO, ""), s(AN, "", { attendance: "Absent" })];
  eq("before approving: the children with nothing of their own, and the text a family should not read; absent children are not asked about",
    P.checkBeforeApproval(four, [], {}, names), [{ student_id: ROCKET, nothing: true, problems: ["teacher_talk"] }, { student_id: BAO, nothing: true, problems: [] }]);
  eq("... a comment from the teacher, or progress, is something; a child left out is not asked about",
    P.checkBeforeApproval([s(ROCKET, "The teacher gave Rocket a turn."), s(BAO, "", { progress: "Bao Le reached last lesson's goal: “Read aloud.”" }), s(MAI, "")], [MAI], { [ROCKET]: "Lovely reading today." }, names),
    [{ student_id: ROCKET, nothing: false, problems: ["teacher_talk"] }]);
  eq("... and words the teacher typed are checked as well, in every line", P.checkBeforeApproval([s(MAI, "Mai Tran wrote “We eat a big cake”.", { focus_next: "She must read more." })], [], {}, names), [{ student_id: MAI, nothing: false, problems: ["orphan", "gendered"] }]);
});

await section("4. what reaches a family", async () => {
  const A = await load(`export * from "./src/lib/lessonReportApproval.ts"; export { toChildPart } from "./src/lib/lessonReportView.ts";`);
  const text = { highlight: "h", highlight_vi: "hv", progress: "p", progress_vi: "pv", focus_next: "f", focus_next_vi: "fv", home: "m", home_vi: "mv" };
  const secret = { auto: { ...text, highlight: "SECRET-AUTO" }, taps: [T("kept_trying", "SECRET-TAP")], tap_context: CTX({ last_focus: "SECRET-CONTEXT", history: [{ date: "2026-12-08", taps: [T("next_words", "SECRET-PAST")] }] }),
    evidence: { level: "some", by: "tap", focus_by: "", used: [], maybe: [], recall: [{ t: 20, text: "SECRET-RECALL", how: "teacher" }, { t: -1, text: "paper", how: "work" }], note: "SECRET-NOTE" } };
  const d = A.readDraft({ students: [{ student_id: MAI, ...text, ...secret, work_ids: [], points: -50, attendance: "Present" }, { student_id: BAO, highlight: "old draft", attendance: "Present" }] });
  eq("the page reads a draft back with its taps, and who wrote it", [d.students[0].home, d.students[0].taps, d.students[0].auto.highlight, d.students[0].tap_context, d.students[0].evidence], [text.home, secret.taps, "SECRET-AUTO", secret.tap_context, secret.evidence]);
  eq("... and a draft from before the taps, with the new lines empty", [d.students[1].progress, d.students[1].home_vi, d.students[1].taps, d.students[1].auto, d.students[1].tap_context], ["", "", [], null, null]);
  const args = A.buildApproval(d, { comments: {}, excluded: [], quiz: { include: false, due_date: null, points: null, body: null } }, { sessionId: "s", enrolled: [MAI, BAO], workOwner: {}, lessonPhotoIds: [], model: null });
  eq("a family's part has these fields and no other", Object.keys(args.p_students[0].part).sort(), ["attendance", "focus_next", "focus_next_vi", "highlight", "highlight_vi", "home", "home_vi", "points", "progress", "progress_vi", "teacher_comment", "work_ids"]);
  ok("nothing of the taps, the app's first words or the teacher's lines is in it", !JSON.stringify([args.p_students, args.p_class_part]).includes("SECRET"));
  const part = A.toChildPart(args.p_students[0].part);
  eq("the family's page has the four lines in both languages", [part.highlight, part.progress, part.focusNext, part.home], [["h", "hv"], ["p", "pv"], ["f", "fv"], ["m", "mv"]].map(([en, vi]) => ({ en, vi })));
  eq("a family never reads points below zero", [part.points, A.toChildPart({ points: "-5" }).points, A.toChildPart({ points: 20 }).points, A.toChildPart({ points: 0 }).points], [null, null, 20, 0]);
  eq("a report approved before this reads as it did", [A.toChildPart({ highlight: "x", focus_next: "y" }).progress, A.toChildPart({ highlight: "x" }).home, A.toChildPart({ highlight: "x" }).highlight], [null, null, { en: "x", vi: null }]);
});

await section("5. the screens", async () => {
  // A floor only: the page is checked by eye, with pictures. These say that the pieces are really in it.
  const page = read("src/pages/TeacherLessonReportReview.tsx"), hooks = read("src/hooks/useLessonChildTaps.ts");
  ok("the review page shows the taps, writes them through the one function, and checks before approving", [/<ChildTaps\b/, /\btapStudent\(/, /\bcheckBeforeApproval\(/, /\buseLessonChildTaps\(/].every((x) => x.test(page)) && /"set_lesson_child_taps"/.test(hooks));
  const UI = await load(`
    import { createElement } from "react";
    import { renderToStaticMarkup } from "react-dom/server";
    import { MemoryRouter } from "react-router-dom";
    import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
    import { ChildTaps } from "@/components/lessonReports/ChildTaps";
    import { ChildSection } from "@/components/student/LessonReports";
    import { LessonReportPrint } from "@/components/lessonReports/ClassReportDownload";
    const html = (c, p) => renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(MemoryRouter, null, createElement(c, p))));
    export const taps = (p) => html(ChildTaps, p);
    export const section = (p) => html(ChildSection, p);
    export const print = (p) => html(LessonReportPrint, p);
    /** The buttons as React holds them: [label, press]. */
    export function buttons(p) {
      const out = [];
      const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && x.props) { if (x.type === "button") out.push([[x.props.children].flat(9).filter((c) => typeof c === "string").join(""), x.props.onClick, !!x.props.disabled]); else walk(x.props.children); } };
      walk(ChildTaps(p));
      return out;
    }`);
  const props = (o = {}) => ({ name: "Mai Tran", taps: [], targets: ["have to", "early"], hasGoal: false, onChange: () => {}, ...o });
  const all = UI.taps(props({ hasGoal: true }));
  ok("every chip is a real button of at least 44 pixels that says whether it is on", (all.match(/<button/g) ?? []).length === P.CHIPS.length && (all.match(/type="button"/g) ?? []).length === P.CHIPS.length
    && (all.match(/aria-pressed="false"/g) ?? []).length === P.CHIPS.length && (all.match(/min-h-\[44px\]/g) ?? []).length === P.CHIPS.length && P.CHIPS.every((c) => all.includes(c.label.replace("'", "&#x27;"))));
  ok("the group is named for the child", all.includes('aria-label="What Mai Tran did"'));
  ok("last lesson's goal is offered only when there was one", !UI.taps(props()).includes("last lesson") && all.includes("last lesson"));
  const sent = [];
  const press = (o, label) => { const b = UI.buttons(props({ ...o, onChange: (t) => sent.push(t) })).find(([l]) => l === label); b[1](); return sent.pop(); };
  eq("one tap adds a chip, a second takes it away", [press({}, "Read aloud clearly"), press({ taps: [T("read_aloud"), T("kept_trying")] }, "Read aloud clearly")], [[T("read_aloud")], [T("kept_trying")]]);
  eq("the lesson's words go with the last chip tapped, and come off again", [press({ taps: [T("kept_trying"), T("read_aloud")] }, "have to"), press({ taps: [T("read_aloud", "have to")] }, "have to")], [[T("kept_trying"), T("read_aloud", "have to")], [T("read_aloud")]]);
  eq("no words are offered before a chip is tapped", UI.buttons(props()).some(([l]) => l === "have to"), false);
  const full = UI.buttons(props({ taps: [T("read_aloud"), T("kept_trying"), T("next_words")] })).filter(([l]) => P.CHIPS.some((c) => c.label === l));
  eq("with three on, only those three can be pressed", full.filter(([, , off]) => !off).map(([l]) => l), ["Read aloud clearly", "Kept trying until it was right", "Next: remember the words"]);

  const line = (x) => ({ en: `${x}-en`, vi: `${x}-vi` });
  const child = { highlight: line("did"), progress: line("moved"), focusNext: line("focus"), home: line("athome"), attendance: "Present", points: 20, workIds: [], teacherComment: null };
  const v = { reportId: "r", sessionId: "s", date: "2026-12-10", startTime: null, className: "Maple", title: line("title"), summary: null, objectives: [], taught: [], words: [], structures: [], activities: [], classFocus: [], tips: [],
    askYourChild: [], nextLesson: null, homework: [], photos: [], reviewHomeworkId: null, child };
  const order = (html, ...xs) => xs.every((x, i) => html.indexOf(x) >= 0 && (i === 0 || html.indexOf(xs[i - 1]) < html.indexOf(x)));
  for (const audience of ["family", "child"]) {
    const html = UI.section({ v, studentId: MAI, onOpenBig: () => {}, audience });
    ok(`the ${audience}'s page shows what the child did, the progress, the next step and home, in that order, in both languages`, order(html, "did-", "moved-", "focus-", "athome-") && ["did", "moved", "focus", "athome"].every((x) => html.includes(`${x}-en`) && html.includes(`${x}-vi`))
      && html.includes("Tiến bộ") && html.includes("Ở nhà"));
  }
  const bare = UI.section({ v: { ...v, child: { ...child, progress: null, home: null } }, studentId: MAI, onOpenBig: () => {}, audience: "family" });
  ok("... and no empty headings for a report without them", !bare.includes("Tiến bộ") && !bare.includes("Ở nhà"));
  ok("the PDF shows the same four lines in the same order", order(UI.print({ name: "Mai Tran", v, pictures: {} }), "did-en", "moved-en", "focus-en", "athome-en"));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
