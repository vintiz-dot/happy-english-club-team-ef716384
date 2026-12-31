// Voice roll call screens (src/lib/voiceRollCall.ts, 30 Nov 2026; docs/VOICE_ROLL_CALL.md). Held here: the ONE rule
// for a print's state (20 s compared, 45 s from 2 lessons ready, 120 days renew, consent first); who goes first; the
// card for a child's age; the marks the screen writes; every engine refusal worded with what to do next time; and the
// report / status readers that take ids, codes and numbers only. Made-up data.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = await build({ entryPoints: [resolve(repo, "src/lib/voiceRollCall.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "vrc-lib-")), "m.mjs");
writeFileSync(file, out.outputFiles[0].text);
const V = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const A = "aaaaaaaa-0000-4000-8000-00000000000a", B = "bbbbbbbb-0000-4000-8000-00000000000b", C = "cccccccc-0000-4000-8000-00000000000c";
const TODAY = "2026-12-01";
const f = (o) => ({ consent: "granted", seconds: 0, lessons: 0, newest: null, publishedAt: "2026-12-01T01:00:00Z", minS: 20, ...o });

// ---------------------------------------------------------------- 1. the print's state
eq("no consent record", V.printState(f({ consent: null }), TODAY), "no_consent");
eq("withdrawn", V.printState(f({ consent: "withdrawn", seconds: 90 }), TODAY), "withdrawn");
eq("never published: not reported, never 'no voice'", V.printState(f({ publishedAt: null }), TODAY), "unknown");
eq("nothing on file", V.printState(f({}), TODAY), "none");
eq("under the engine's 20 s", V.printState(f({ seconds: 19.9 }), TODAY), "some");
eq("20 s: compared, usable", V.printState(f({ seconds: 20 }), TODAY), "usable");
eq("45 s from ONE lesson is still only usable", V.printState(f({ seconds: 60, lessons: 1 }), TODAY), "usable");
eq("45 s from two lessons: ready", V.printState(f({ seconds: 45, lessons: 2 }), TODAY), "ready");
eq("the snapshot's own minimum wins", V.printState(f({ seconds: 25, minS: 30 }), TODAY), "some");
eq("newest sample over 120 days old: renew", V.printState(f({ seconds: 80, lessons: 3, newest: "2026-07-01" }), TODAY), "renew");
eq("120 days exactly is still fine", V.printState(f({ seconds: 80, lessons: 3, newest: "2026-08-03" }), TODAY), "ready");
eq("samples without a date are not called old", V.printState(f({ seconds: 80, lessons: 3, newest: null }), TODAY), "ready");
ok("every state has words", Object.keys(V.PRINT_WORDS).length === 8 && Object.values(V.PRINT_WORDS).every((w) => w.label && w.say));

// ---------------------------------------------------------------- 2. who goes first
const kid = (id, name, o) => ({ id, name, attendance: "Present", mic: null, ageYears: 8, ...f(o) });
const order = V.rollCallOrder([
  kid(A, "Zed", { seconds: 50, lessons: 2 }), kid(B, "Yen", {}), kid(C, "Xuan", { seconds: 30 }),
  kid("d0000000-0000-4000-8000-00000000000d", "Al", { consent: null }),
  kid("e0000000-0000-4000-8000-00000000000e", "Bo", { attendance: "Absent" }),
], TODAY).map((k) => k.name);
eq("can go now, neediest first; then the rest by name", order, ["Yen", "Xuan", "Zed", "Al", "Bo"]);
ok("an unmarked child may go; absent or excused not", V.canRollCall(kid(A, "x", {}) && { ...kid(A, "x", {}), attendance: null })
  && !V.canRollCall({ ...kid(A, "x", {}), attendance: "Excused" }));
ok("once the register is taken, an unmarked child does not go (as for the daily reading); a Present or Late one does",
  !V.canRollCall({ ...kid(A, "x", {}), attendance: null }, true) && V.canRollCall(kid(A, "x", {}), true) && V.canRollCall({ ...kid(A, "x", {}), attendance: "Late" }, true));
eq("the full roll call's list puts an unmarked child with the rest once the register is taken",
  V.rollCallOrder([kid(B, "Al", { attendance: null }), kid(A, "Zed", {})], TODAY, true).map((k) => k.name), ["Zed", "Al"]);

// ---------------------------------------------------------------- 3. the cards
eq("age 6-9 the younger card, 10 and up the older", [6, 9, 10, 12].map((a) => V.cardBand(a)), ["younger", "younger", "older", "older"]);
eq("no age: the class's band", V.cardBand(null, "older"), "older");
const yc = V.CARDS.filter((c) => c.band === "younger"), oc = V.CARDS.filter((c) => c.band === "older");
ok("three cards a band, a different one each roll call", yc.length >= 3 && oc.length >= 3
  && new Set([0, 1, 2].map((n) => V.pickCard("younger", n).id)).size === 3 && V.pickCard("older", 3).id === V.pickCard("older", 0).id);
const words = (s) => s.trim().split(/\s+/).length;
ok("a younger card reads in short sentences, each with a picture", yc.every((c) => c.read.lines.every((l) => words(l.text) <= 7 && l.picture)));
ok("an older card's sentences stay readable", oc.every((c) => c.read.lines.every((l) => words(l.text) <= 16)));
ok("every talk part has pictures, questions the child reads, and sentence starters",
  V.CARDS.every((c) => c.talk.pictures.length >= 4 && c.talk.questions.length >= 3 && c.talk.starters.length >= 3));
ok("the parts aim at about 75 s together and stop by themselves", V.PART_TARGET_S.read + V.PART_TARGET_S.talk === 75 && V.PART_MAX_S >= 90);

// ---------------------------------------------------------------- 4. the marks the screen writes
const pm = V.partMark("s1", A, "talk");
eq("a part is one child, kind student, with its part", [pm.session_id, pm.kind, pm.student_ids, pm.roll_call_part], ["s1", "student", [A], "talk"]);
eq("and the end is an ordinary stop", [V.stopMark("s1").kind, V.stopMark("s1").student_ids], ["stop", []]);

// ---------------------------------------------------------------- 5. what the engine found, worded
const BODY = { mics: { enrol: { roll_call: [
  { child: A, part: "read", outcome: "group", seconds: 34, clean_s: 22, mic: "mic2", group: "G1" },
  { child: A, part: "talk", outcome: "group", seconds: 47, clean_s: 31, mic: "mic2", group: "G1", sounds_like: B },
  { child: B, part: "read", outcome: "refused", reason: "no_mic_heard", seconds: 61, heard_s: 1.2, teacher_s: 48 },
  { child: C, part: "read", outcome: "refused", reason: "mic_unclear", seconds: 50, share: 0.45, lead_db: 3.4 },
  { child: C, part: "talk", outcome: "refused", reason: "made_up_code", seconds: 9 },
  { child: "not-an-id", part: "read", outcome: "group" },
  { child: A, part: "read", outcome: "maybe" },
] } } };
const rs = V.rollCallResults(BODY);
eq("the report's parts, junk left out", rs.map((r) => [r.childId === A ? "A" : r.childId === B ? "B" : "C", r.part, r.outcome, r.reason]),
  [["A", "read", "group", null], ["A", "talk", "group", null], ["B", "read", "refused", "no_mic_heard"], ["C", "read", "refused", "mic_unclear"], ["C", "talk", "refused", "other"]]);
eq("an older report has none", V.rollCallResults({ mics: { enrol: { refused: [{ child: A, reason: "mic_unclear" }] } } }), []);
const name = (id) => ({ [A]: "Anna", [B]: "Binh" })[id] ?? "a child";
const w = rs.map((r) => V.resultWords(r, name));
eq("waiting for the teacher", w[0].title, "Ready to confirm");
ok("says nothing is learned before the teacher answers", /Nothing is learned until you do/.test(w[0].next));
ok("a voice like another child's is a warning to listen, naming that child", w[1].tone === "warn" && /sounds more like Binh/.test(w[1].why));
ok("no Lark mic: the lapel took it, and stand back next time", /lapel/.test(w[2].why) && /48 s/.test(w[2].why) && /two big steps back/.test(w[2].next));
ok("mic unclear: the figures and one child at one mic", /45 %/.test(w[3].why) && /3.4 dB/.test(w[3].why) && /right at one mic/.test(w[3].next));
ok("an unknown code is still said plainly", w[4].title === "Not usable");
for (const reason of ["too_little_speech", "not_one_voice", "no_audio"]) {
  const x = V.resultWords({ childId: A, part: "read", outcome: "refused", reason, seconds: 30, cleanS: 12, heardS: 15, teacherS: 0, share: null, leadDb: null, mic: null, group: null, soundsLike: null });
  ok(`${reason} has a title, a reason and a next step`, x.title && x.why && x.next);
}
// A clean roll call teaches by itself (owner, 10 Dec 2026); one that does not says why.
const rollAuto = V.withGroupRows([{ ...rs[0], group: "G2", mic: "mic3", soundsLike: null }], [{ group_key: "G2", answer: "child", student_id: A, kind: "roll_call", answer_source: "auto", learned_at: "2026-12-10T10:00:00Z" }])[0];
const rollAutoWords = V.resultWords(rollAuto, name, { onReport: true });
ok("a roll call learned by itself says so: the tap and the mic, never a voiceprint match", rollAuto.autoLearned === true && rollAuto.confirmed === false
  && rollAutoWords.title === "Learned by itself" && /mic 3 in the turn you tapped for Anna/.test(rollAutoWords.why) && !/voiceprint/.test(rollAutoWords.why), rollAutoWords.why);
eq("... with its undo next to it", rollAutoWords.next, 'Press "Not Anna" and it is taken back out.');
eq("... and the child counts as learned by itself in the summary", V.childOutcome([rollAuto]), "auto");
const rollWait = V.resultWords({ ...rs[0], soundsLike: null, wait: "same_voice" }, name);
ok("a roll call that waits says why, as a warning", rollWait.title === "Waiting for you" && rollWait.tone === "warn"
  && /same voice as another child's roll call/.test(rollWait.why) && /Nothing is learned until you do/.test(rollWait.next), rollWait.why);
eq("a paused child's roll call waits without a warning", [V.resultWords({ ...rs[0], soundsLike: null, wait: "paused" }, name).title, V.resultWords({ ...rs[0], soundsLike: null, wait: "paused" }, name).tone], ["Waiting for you", "neutral"]);
eq("a roll call part never gets the one-tap yes", V.quickYes({ ...rs[0], soundsLike: null, wait: "paused" }), false);
eq("a roll call with no reason (an older lesson) still reads Ready to confirm", V.resultWords({ ...rs[0], soundsLike: null, wait: null }, name).title, "Ready to confirm");
const confirmed = V.resultWords({ ...rs[0], confirmed: true, learned: false });
eq("confirmed reads as confirmed", confirmed.title, "Confirmed");
eq("answered as not this child", V.resultWords({ ...rs[0], answer: "unknown" }).title, "Answered: not this child");
eq("a summary line", V.rollCallSummary(rs), "3 children: 1 waiting for you, 2 not usable");
eq("by child, in first-heard order", V.byChild(rs).map((k) => k.parts.length), [2, 1, 2]);

// ---------------------------------------------------------------- 6. the status RPC
const S = V.readStatus({ published_at: "2026-12-01T01:00:00Z", min_s: 20, children: [
  { student_id: A, name: "Anna", consent: "granted", seconds: 52.4, samples: 4, lessons: 2, newest: "2026-11-30", roll_call_s: 40,
    roll_calls: [{ date: "2026-11-30", session_id: C, part: "read", outcome: "group", mic: "mic2", group: "G1", confirmed: true, learned: true }] },
  { student_id: "junk" },
] });
eq("children with their figures; junk left out", S.children.map((c) => [c.name, c.seconds, c.lessons, c.rollCalls.length]), [["Anna", 52.4, 2, 1]]);
eq("the state from the same rule", V.printState(S.children[0], TODAY), "ready");
eq("roll calls done counts lessons", V.rollCallsDone(S.children[0]), 1);
eq("a status RPC from before 20261201170000 has no reading trust", S.children[0].reading, null);

// ================================================================ the daily reading (owner, 1 Dec 2026)
const D = "d0000000-0000-4000-8000-00000000000d", E = "e0000000-0000-4000-8000-00000000000e", F = "f0000000-0000-4000-8000-00000000000f";

// ---------------------------------------------------------------- 7. the script part and its mark
const sm = V.partMark("s1", A, "script", "junior-07");
eq("a reading is one child, kind student, part 'script', with its script", [sm.kind, sm.student_ids, sm.roll_call_part, sm.script_id], ["student", [A], "script", "junior-07"]);
eq("a script id the table would refuse is not sent as one", V.partMark("s1", A, "script", "junior-7").script_id, null);
ok("a read or talk mark carries no script_id", !("script_id" in V.partMark("s1", A, "read", "junior-07")));
ok("script ids: the band and two digits", V.isScriptId("picture-03") && V.isScriptId("teen-30") && !V.isScriptId("junior-7") && !V.isScriptId("adult-01") && !V.isScriptId(null));
ok("a reading aims at about 25 s; the engine keeps one from 8 s of clean speech", V.PART_TARGET_S.script === 25 && V.READING_MIN_S === 8);
ok("2 confirmed readings before a child's readings teach by themselves", V.READING_CONFIRMATIONS === 2);
eq("picture texts go with the younger cards, junior and teen with the older", ["picture", "junior", "teen"].map(V.cardBandOf), ["younger", "older", "older"]);
ok("every band has words for its chip", V.READING_BANDS.every((b) => V.isReadingBand(b) && V.READING_BAND_WORDS[b]) && !V.isReadingBand("adult"));
eq("the picture texts are for up to grade 3 (the youngest classes too)", V.READING_BAND_WORDS.picture, "Picture texts (up to grade 3)");
eq("the daily reading opens the roll-call page in daily mode (no new route)", V.dailyReadingHref("s1"), "/teacher/voice-roll-call/s1?mode=daily");

// ---------------------------------------------------------------- 8. who reads, in which order, who is next
const rk = (id, name, mic, o) => ({ id, name, attendance: "Present", mic, ageYears: null, ...f({ seconds: 50, lessons: 2, ...o }) });
const noRegister = [rk(A, "Zed", 2, { attendance: null }), rk(B, "Yen", null, { attendance: null })];
ok("no mark for anyone: the register is not taken", !V.registerTaken(noRegister) && V.registerTaken([...noRegister, rk(C, "Xuan", 1, {})]));
ok("before the register, every consenting child may read", V.canReadToday(noRegister[0], false));
ok("once it is taken, a child with no mark may not", !V.canReadToday(noRegister[0], true));
ok("absent, excused, no consent or withdrawn: not today", [{ attendance: "Absent" }, { attendance: "Excused" }, { consent: null }, { consent: "withdrawn" }]
  .every((o) => !V.canReadToday(rk(A, "x", 1, o), true)));
ok("Late reads", V.canReadToday(rk(A, "x", 1, { attendance: "Late" }), true));
const dOrder = V.dailyOrder([
  rk(A, "Zed", 2, {}), rk(B, "Yen", null, {}), rk(C, "Xuan", 1, {}), rk(D, "Vy", 2, {}),
  rk(E, "Al", 1, { attendance: "Absent" }), rk(F, "Bo", 3, { consent: null }),
], true).map((k) => k.name);
eq("readers by board mic (unseated last), then name; the rest by name at the end", dOrder, ["Xuan", "Vy", "Zed", "Yen", "Al", "Bo"]);
const dKids = [rk(A, "Zed", 2, {}), rk(B, "Yen", null, {}), rk(C, "Xuan", 1, {}), rk(D, "Vy", 2, {}), rk(E, "Al", 1, { attendance: "Absent" }), rk(F, "Bo", 3, { consent: null })];
eq("children who had their turn today go after the rest, in the same mic order; those who cannot read stay last",
  [new Set([C]), new Set([C, B])].map((done) => V.dailyOrder(dKids, true, done).map((k) => k.name)),
  [["Vy", "Zed", "Yen", "Xuan", "Al", "Bo"], ["Vy", "Zed", "Xuan", "Yen", "Al", "Bo"]]);
eq("why not today, in words", [rk(E, "Al", 1, { attendance: "Absent" }), rk(F, "Bo", 3, { attendance: null })].map((k) => V.notTodayWords(k, true)),
  ["Absent today.", "Not marked Present in the register."]);
eq("a reader has no 'not today' line", V.notTodayWords(rk(A, "x", 1, {}), true), null);
eq("no, some, unknown or a print to renew: the full roll call first",
  ["none", "some", "unknown", "renew", "usable", "ready"].map(V.needsFullRollCall), [true, true, true, true, false, false]);
const nOrder = V.dailyOrder([
  rk(A, "Ann", 1, {}), rk(B, "Bao", 1, { seconds: 0 }), rk(C, "Cam", 2, {}), rk(D, "Dan", 3, {}), rk(E, "Em", 4, { attendance: "Absent" }),
], true);
eq("next: down the list, skipping a child who needs the full roll call", V.nextReader(nOrder, A, new Set([A]), true, TODAY)?.name, "Cam");
eq("next: skipping a child who already read, wrapping round", V.nextReader(nOrder, D, new Set([A, D]), true, TODAY)?.name, "Cam");
eq("nobody left", V.nextReader(nOrder, C, new Set([A, C, D]), true, TODAY), null);

// ---------------------------------------------------------------- 9. what the lesson monitor did with each reading
const RBODY = { mics: { enrol: { roll_call: [
  { child: A, part: "script", script_id: "junior-07", outcome: "group", seconds: 27, clean_s: 14, mic: "mic2", group: "G4" },
  { child: B, part: "script", script_id: "junior-07", outcome: "group", seconds: 26, clean_s: 12, mic: "mic3", group: "G5", auto: "weak_match" },
  { child: C, part: "script", script_id: "junior-07", outcome: "refused", reason: "too_little_speech", seconds: 20, clean_s: 5 },
  { child: D, part: "script", script_id: "bad id", outcome: "group", seconds: 25, clean_s: 13, mic: "mic1", group: "G6", auto: "teach" },
] } } };
const rr = V.rollCallResults(RBODY);
eq("reading parts are read with their script", rr.map((r) => [r.part, r.scriptId]), [["script", "junior-07"], ["script", "junior-07"], ["script", "junior-07"], ["script", null]]);
eq("labels: Daily reading (junior-07); Reading; Talking", [V.partLabel(rr[0]), V.partLabel(rr[3]), V.partLabel({ part: "read" }), V.partLabel({ part: "talk" })],
  ["Daily reading (junior-07)", "Daily reading", "Reading", "Talking"]);
eq("the engine's note is a hint: 'teach' is no reason, another code is", [rr[0].wait, rr[1].wait, rr[3].wait], [null, "weak_match", null]);
const ROWS = [
  { group_key: "G4", answer: "child", student_id: A, answer_source: "auto", wait_reason: null, learned_at: "2026-12-01T12:00:00Z" },
  { group_key: "G5", answer: null, student_id: null, answer_source: null, wait_reason: "check" },
  { group_key: "G6", answer: null, student_id: null, wait_reason: "Not A Code!" },
];
const mr = V.withGroupRows(rr, ROWS);
ok("an auto answer naming the child: learned by itself, not 'confirmed'", mr[0].autoLearned === true && mr[0].confirmed === false && mr[0].source === "auto" && mr[0].learned === true);
eq("the database's reason wins over the engine's note", mr[1].wait, "check");
eq("a reason that is not a code is dropped", mr[3].wait, null);
const nm = (id) => ({ [A]: "Anna", [B]: "Binh", [C]: "Chi", [D]: "Dung" })[id] ?? "a child";
const auto = V.resultWords(mr[0], nm);
ok("learned by itself: one clear voice at the mic, like the child and no one else; how to take it back",
  auto.title === "Learned by itself" && auto.tone === "success" && /mic 2/.test(auto.why) && /Anna's voiceprint and to no one else's/.test(auto.why) && /Not Anna/.test(auto.next));
ok("on the class's page it points to the lesson report", /on the lesson report/.test(auto.next));
eq("on the report, next to its own button, it says to press it", V.resultWords(mr[0], nm, { onReport: true }).next, 'Press "Not Anna" and it is taken back out.');
const spot = V.resultWords(mr[1], nm);
ok("waiting for you, with the reason in words", spot.title === "Waiting for you" && /A spot check: is this Binh\?/.test(spot.why) && /Nothing is learned until you do/.test(spot.next));
const first = { ...mr[1], wait: "first_readings" };
eq("first readings: which of the 2 this is", [0, 1, 5].map((n) => V.resultWords(first, nm, { confirmedSoFar: n }).why.split(".")[0]),
  ["Reading 1 of 2 before Binh's readings teach by themselves", "Reading 2 of 2 before Binh's readings teach by themselves", "Reading 2 of 2 before Binh's readings teach by themselves"]);
ok("first readings with the count unknown still says so", /One of the first 2 readings before Binh's/.test(V.resultWords(first, nm).why));
ok("sounds like another child: named, and a warning", (() => { const x = V.resultWords({ ...mr[1], wait: "sounds_like", soundsLike: C }, nm); return x.tone === "warn" && /sounds more like Chi than Binh/.test(x.why); })());
ok("... said once: no extra 'Careful' after a sounds-like reason", !/Careful/.test(V.resultWords({ ...mr[1], wait: "sounds_like", soundsLike: C }, nm).why));
ok("another reason with a voice like another child's still warns", /Careful: this voice sounds more like Chi/.test(V.resultWords({ ...mr[1], wait: "short", soundsLike: C }, nm).why));
for (const w of V.WAIT_REASONS) ok(`wait reason '${w}' has its own words`, V.waitWords(w, "Binh") !== "It needs your check." && V.waitWords(w, "Binh").length > 10);
eq("a reason this screen does not know", V.waitWords("made_up", "Binh"), "It needs your check.");
eq("no reason at all", V.waitWords(null, "Binh"), "It needs your check.");
const short = V.resultWords(rr[2], nm);
ok("too little speech in a reading: needs 8 s", /needs 8 s/.test(short.why) && short.next);
ok("too little speech in a full roll call still needs 20 s", /needs 20 s/.test(V.resultWords({ ...rr[2], part: "read" }, nm).why));
const teacherYes = V.withGroupRows(rr, [{ group_key: "G4", answer: "child", student_id: A, answer_source: "teacher" }])[0];
eq("a teacher's yes on a reading is Confirmed", [V.resultWords(teacherYes, nm).title, teacherYes.autoLearned], ["Confirmed", false]);
const oldRow = V.withGroupRows(rr, [{ group_key: "G4", answer: "child", student_id: A }])[0];
ok("a row from before 20261201170000 (no answer_source) is a teacher's answer", oldRow.confirmed === true && oldRow.autoLearned === false && oldRow.source === "teacher");
const notHer = V.withGroupRows(rr, [{ group_key: "G4", answer: "unknown", student_id: null, answer_source: "teacher", wait_reason: "check" }])[0];
ok("'Not Anna' reads as not this child, and an answered reading waits for nothing", V.resultWords(notHer, nm).title === "Answered: not this child" && notHer.wait === null);
eq("the summary counts learned by itself, waiting and not usable", V.rollCallSummary(mr), "4 children: 1 learned by itself, 2 waiting for you, 1 not usable");
eq("several learned by themselves", V.rollCallSummary(V.withGroupRows(rr.slice(0, 2), [
  { group_key: "G4", answer: "child", student_id: A, answer_source: "auto" }, { group_key: "G5", answer: "child", student_id: B, answer_source: "auto" },
])), "2 children: 2 learned by themselves");
eq("each child in one bucket, the teacher's task first", [mr.slice(0, 1), mr.slice(1, 2), [rr[2]], [teacherYes], [notHer]].map(V.childOutcome),
  ["auto", "waiting", "refused", "confirmed", "answered"]);
// The status RPC's rows as 20261201170000 sends them: "confirmed" is a TEACHER's yes, "auto" a boolean, and no
// answered_child key.
const statusRow = (o) => ({ child: A, date: "2026-12-03", session_id: C, part: "script", script_id: "teen-02", outcome: "group", group: "G4",
  mic: "mic2", clean_s: 14, answer: "child", source: "teacher", confirmed: false, auto: false, learned: true, ...o });
const autoRow = V.readResult(statusRow({ source: "auto", auto: true }));
ok("a status row the lesson monitor named by itself is learned by itself", autoRow.autoLearned === true && autoRow.confirmed === false
  && autoRow.source === "auto" && autoRow.studentId === A && autoRow.scriptId === "teen-02" && autoRow.wait === null);
eq("and reads 'Learned by itself', never 'Named as someone else'", V.resultWords(autoRow, nm).title, "Learned by itself");
eq("auto: true without a source is still the lesson monitor's", V.readResult(statusRow({ source: undefined, auto: true })).autoLearned, true);
const teacherRow = V.readResult(statusRow({ confirmed: true }));
eq("a teacher's yes in the status RPC is Confirmed", [teacherRow.confirmed, teacherRow.autoLearned, V.resultWords(teacherRow, nm).title], [true, false, "Confirmed"]);
eq("named as another child: neither flag", V.resultWords(V.readResult(statusRow({})), nm).title, "Named as someone else");
eq("a row from before 20261201170000 (confirmed, no source, no auto) is a teacher's", (() => {
  const x = V.readResult({ child: A, part: "read", outcome: "group", group: "G1", answer: "child", confirmed: true });
  return [x.confirmed, x.autoLearned, x.source];
})(), [true, false, "teacher"]);
ok("a report body's engine note 'teach' is not an answer", rr[3].autoLearned === false && rr[3].confirmed === false && rr[3].answer === null);
const S3 = V.readStatus({ published_at: "2026-12-01T01:00:00Z", children: [
  { student_id: A, name: "Anna", consent: "granted", seconds: 40, lessons: 2, reading: { confirmed: 2, auto_since: "2026-12-02T02:00:00Z", auto_learned: 1 },
    roll_calls: [{ date: "2026-12-03", session_id: C, part: "script", script_id: "teen-02", outcome: "group", group: "G4", mic: "mic2", clean_s: 14,
                   answer: "child", source: "auto", confirmed: false, auto: true, learned: true, wait_reason: null }] },
] });
eq("the class view (status RPC -> words): an auto-learned reading is learned by itself",
  V.resultWords(S3.children[0].rollCalls[0], nm, { childName: "Anna" }).title, "Learned by itself");

// One tap "Yes" only where nothing points at another child or voice; the rest are answered next to the audio.
const waiting = (o) => ({ ...mr[1], answer: null, soundsLike: null, ...o });
for (const w of ["first_readings", "check", "weak_match", "short", "no_print", "paused", "auto_share", "auto_off"]) {
  ok(`'${w}': a one-tap yes`, V.quickYes(waiting({ wait: w })));
}
for (const w of ["sounds_like", "close_to_other", "not_one_voice", "mic_unclear", "not_seat_mic", "models_disagree", "no_consent", "made_up", null]) {
  ok(`'${w}': no one-tap yes`, !V.quickYes(waiting({ wait: w })));
}
ok("a voice like another child's never gets a one-tap yes, whatever the reason", !V.quickYes(waiting({ wait: "first_readings", soundsLike: C })));
ok("an answered reading or a roll call part gets none", !V.quickYes(waiting({ wait: "check", answer: "child" })) && !V.quickYes(waiting({ wait: "check", part: "read" })));
ok("a reading with no one-tap yes says to answer under Name the voices",
  /under Name the voices/.test(V.resultWords(waiting({ wait: "close_to_other" }), nm).next) && !/under Name the voices/.test(V.resultWords(waiting({ wait: "check" }), nm).next));
// The same rule under "Name the voices" (VoiceGroups), read from the voice group's own row.
ok("roll call and reading groups are told apart from ordinary voice groups",
  V.isRollCallGroup({ kind: "reading" }) && V.isRollCallGroup({ kind: "roll_call" }) && !V.isRollCallGroup({ kind: "voice" }) && !V.isRollCallGroup({}));
eq("a group's one-tap yes: a waiting reading with a plain reason only",
  [{ kind: "reading", wait_reason: "first_readings" }, { kind: "reading", wait_reason: "check" }, { kind: "reading", wait_reason: "sounds_like" },
   { kind: "reading", wait_reason: "close_to_other" }, { kind: "reading", wait_reason: null }, { kind: "roll_call", wait_reason: null },
   { kind: "reading", wait_reason: "first_readings", answer: "child" }, { kind: "voice", wait_reason: null }].map((g) => V.groupQuickYes({ answer: null, ...g })),
  [true, true, false, false, false, false, false, false]);
ok("... and none when the report says the voice sounds like another child", !V.groupQuickYes({ kind: "reading", answer: null, wait_reason: "short" }, C));

// ---------------------------------------------------------------- 10. learning by itself, per child
eq("no reading object: nothing to say", [V.readTrust(null), V.trustState(null), V.trustWords(null, "Anna")], [null, null, null]);
const wt = V.readTrust({ confirmed: 1, auto_since: null, paused_at: null, paused_reason: null, waiting: 1 });
eq("waiting: 1 of 2, a reading waits", [V.trustState(wt), V.trustWords(wt, "Anna").label, V.trustWords(wt, "Anna").line],
  ["waiting", "Waiting for you: 1 of 2 confirmed", "Waiting for the teacher: 1 of 2 readings confirmed."]);
const wn = V.readTrust({ confirmed: 1, auto_since: null, paused_at: null, paused_reason: null });
eq("1 of 2 and nothing waits (or not reported): no 'Waiting for you'", [V.trustWords(wn, "Anna").label, V.trustWords(wn, "Anna").line],
  ["1 of 2 readings confirmed", "1 of 2 readings confirmed. After 2, a clear reading teaches by itself."]);
eq("no reading at all yet: nothing to say (never 'Waiting for you: 0 of 2')",
  [V.trustWords(V.readTrust({ confirmed: 0, waiting: 0, auto_since: null, paused_at: null }), "Anna"), V.trustWords(V.readTrust({}), "Anna")], [null, null]);
eq("nothing confirmed but a reading waits: it says so", V.trustWords(V.readTrust({ confirmed: 0, waiting: 2 }), "Anna").label, "Waiting for you: 0 of 2 confirmed");
const at = V.readTrust({ confirmed: 2, auto_since: "2026-12-03T02:00:00Z", auto_learned: 12 });
eq("learning by itself since a day, with its readings", [V.trustState(at), V.trustWords(at, "Anna").label, V.trustWords(at, "Anna").line],
  ["auto", "Learns by itself", "Learning by itself since 3 Dec (12 readings)."]);
const pt = V.readTrust({ confirmed: 0, auto_since: null, paused_at: "2026-12-05T03:00:00Z", paused_reason: "teacher_corrected" });
eq("paused after a teacher's correction", [V.trustState(pt), V.trustWords(pt, "Anna").label, V.trustWords(pt, "Anna").line],
  ["paused", "Paused", "Paused 5 Dec: a teacher said a reading was not Anna; the next 2 wait for you."]);
ok("paused, with a confirmation since", /1 of 2 confirmed since/.test(V.trustWords({ ...pt, confirmed: 1 }, "Anna").line));
ok("paused by an admin says so", /by an admin/.test(V.trustWords({ ...pt, pausedReason: "admin" }, "Anna").line));
eq("trusted again after the pause", V.trustState(V.readTrust({ confirmed: 2, auto_since: "2026-12-08T02:00:00Z", paused_at: "2026-12-05T03:00:00Z" })), "auto");
eq("an older auto_since than the pause is still paused", V.trustState(V.readTrust({ confirmed: 0, auto_since: "2026-12-03T02:00:00Z", paused_at: "2026-12-05T03:00:00Z" })), "paused");
eq("'teacher_confirmed' is read as the count too", V.readTrust({ teacher_confirmed: 1 }).confirmed, 1);
eq("a count over 2 shows as 2 of 2", V.trustWords(V.readTrust({ confirmed: 7, waiting: 1 }), "Anna").label, "Waiting for you: 2 of 2 confirmed");
const S2 = V.readStatus({ published_at: "2026-12-01T01:00:00Z", children: [
  { student_id: A, name: "Anna", consent: "granted", seconds: 30, lessons: 1, reading: { confirmed: 1 },
    roll_calls: [{ date: "2026-12-01", session_id: C, part: "script", script_id: "junior-01", outcome: "group", group: "G2" },
                 { date: "2026-11-30", session_id: B, part: "read", outcome: "group", group: "G1" }] },
] });
eq("the status carries the reading trust", S2.children[0].reading.confirmed, 1);
eq("daily readings do not count as roll calls for the card rotation", V.rollCallsDone(S2.children[0]), 1);
// The RPC sends only the newest 8 rows; once daily readings fill them, its own count keeps the cards rotating.
const eightReadings = Array.from({ length: 8 }, (_, i) => ({ date: `2026-12-${String(20 - i).padStart(2, "0")}`, session_id: null, part: "script", outcome: "group" }));
const S4 = V.readStatus({ published_at: "2026-12-01T01:00:00Z", children: [
  { student_id: A, name: "Anna", consent: "granted", roll_calls_done: 4, roll_calls: eightReadings },
  { student_id: B, name: "Binh", consent: "granted", roll_calls: eightReadings },
  { student_id: C, name: "Chi", consent: "granted", roll_calls_done: 0, roll_calls: [{ date: "2026-11-30", session_id: D, part: "read", outcome: "group" }] },
] });
eq("roll_calls_done wins when the rows are all readings; without it the rows are counted; never fewer than the rows",
  S4.children.map((c) => V.rollCallsDone(c)), [4, 0, 1]);
ok("so after 4 roll calls the next card is not the first one again", V.pickCard("older", V.rollCallsDone(S4.children[0])).id !== V.pickCard("older", 0).id);

// ---------------------------------------------------------------- 11. lesson_voice_reading_today and the lesson action
const RT = V.readReadingToday({ applies: true, why_not: null, class_id: C, curriculum: "Look 1", age_range: "5 - 6", ordinal: 12, present: 7, done: 3 });
eq("today's reading, read as given", [RT.applies, RT.whyNot, RT.classId, RT.curriculum, RT.ageRange, RT.ordinal, RT.present, RT.done],
  [true, null, C, "Look 1", "5 - 6", 12, 7, 3]);
eq("an answer without 'applies' is not one", V.readReadingToday({ present: 3 }), null);
eq("register_taken (a mark made by a person) is read; absent, it is unknown and the page counts any mark",
  [V.readReadingToday({ applies: true, register_taken: false }).registerTaken, V.readReadingToday({ applies: true, register_taken: true }).registerTaken, RT.registerTaken],
  [false, true, null]);
ok("the evidence job's Present mark is not a register: with register_taken false every consenting child reads",
  V.canReadToday(rk(B, "Yen", null, { attendance: null }), false) && V.canReadToday(rk(A, "Zed", 2, {}), false));
eq("an unknown why_not is dropped", V.readReadingToday({ applies: false, why_not: "nope" }).whyNot, null);
eq("primary: Daily voice reading · 3 of 7 done", V.readingProgressWords(RT, "primary").text, "Daily voice reading · 3 of 7 done");
eq("secondary: Voice reading 3/7", V.readingProgressWords(RT, "secondary").text, "Voice reading 3/7");
eq("never more done than present", V.readingProgressWords({ present: 2, done: 3 }, "secondary").text, "Voice reading 2/2");
eq("nobody here: no count", V.readingProgressWords({ present: 0, done: 0 }, "primary").text, "Daily voice reading");
ok("each why-not has words", ["no_monitor", "no_lark", "no_consent"].every((k) => V.READING_WHY_NOT[k]));
// Step 4 (31 Dec 2026): remind the teacher when there has been no voice roll call yet today, and detect Lark reports without one.
const remLive = V.rollCallReminderWords({ applies: true, present: 7, done: 0 }, "in_progress");
const remUp = V.rollCallReminderWords({ applies: true, present: 7, done: 0 }, "upcoming");
ok("live lesson with 0 done reminds the teacher to run a ~30 s voice roll call",
  remLive && /0 of 7/.test(remLive.badge) && /30 seconds/.test(remLive.reminder) && /Start voice roll call/.test(remLive.action));
ok("upcoming lesson with 0 done reminds the teacher before class begins",
  remUp && /needed at start/.test(remUp.badge) && /30 seconds/.test(remUp.reminder));
eq("once at least 1 child has had a turn, or when roll call does not apply, no missing-roll-call reminder",
  [
    V.rollCallReminderWords({ applies: true, present: 7, done: 1 }, "in_progress"),
    V.rollCallReminderWords({ applies: false, present: 7, done: 0 }, "in_progress"),
    V.rollCallReminderWords({ applies: true, present: 0, done: 0 }, "in_progress"),
    V.rollCallReminderWords({ applies: true, present: 7, done: 0 }, "held"),
  ], [null, null, null, null]);
eq("hasLarkMicsInReport detects reports recorded with Lark child microphones",
  [V.hasLarkMicsInReport({ mics: { tracks: ["mic1", "mic2"] } }), V.hasLarkMicsInReport({ mics: { tracks: [] } }), V.hasLarkMicsInReport({})],
  [true, false, false]);

// ---------------------------------------------------------------- 12. dates as the rest of the app writes them
eq("a lesson's day and times", V.lessonWhen("2026-12-01", "17:55:00", "19:25:00"), "Tue 1 Dec, 17:55-19:25");
eq("a day alone; nothing; something that is not a date is left as it is", [V.dayLabel("2026-12-03"), V.dayLabel(null), V.dayLabel("soon")], ["Thu 3 Dec", "", "soon"]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
