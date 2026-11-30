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
const confirmed = V.resultWords({ ...rs[0], confirmed: true, learned: false });
eq("confirmed reads as confirmed", confirmed.title, "Confirmed");
eq("answered as not this child", V.resultWords({ ...rs[0], answer: "unknown" }).title, "Answered: not this child");
eq("a summary line", V.rollCallSummary(rs), "3 children, 1 ready to confirm, 2 not usable");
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

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
