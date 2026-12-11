// Lark mics: tick the drives, Read, Upload (owner, 10 Dec 2026: "remove automatic upload. i plug the drives, then
// select all the drives the app reads the drives finds the transmitter numbers by the json file ignores the files
// that dont belong to that class and then uploads all valid files"). The rules are src/lib/larkImports/selectUpload.ts.
//
// Holds, with real WAV headers and the real layout, length and cut rules:
//   1. the evening of 10 Dec 2026 as one read: four transmitters, two lessons on each, an empty file on transmitter 3
//      and yesterday's recordings: each recording goes to the lesson it was made in, the rest are left out and said;
//   2. a drive letter is never part of what is sent or saved: the same transmitter at another letter gives the same plan;
//   3. every state a transmitter can be in before and after the upload, and what may be deleted from it;
//   4. two drives with one number, a drive with no number, a recording with no time;
//   5. a transmitter left on after class is cut 15 minutes after the lesson, as before;
//   6. which lessons the card offers (recorded on this laptop, the last 36 hours) and when one may take its mics;
//   7. the words: plain, with no dash characters;
//   8. nothing that is saved on the laptop holds a recording (the cause of the 25 GB on drive C);
//   9. the recordings this laptop captured (src/lib/desktop.ts), and that plug-and-go is gone from the code.
import { build } from "esbuild";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "lark-select-upload-"));
const load = async (rel, name) => {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent",
    alias: { "@": resolve(repo, "src") } });
  const f = join(tmp, name);
  writeFileSync(f, out.outputFiles[0].text);
  return import(pathToFileURL(f).href);
};
const S = await load("src/lib/larkImports/selectUpload.ts", "select.mjs");
const { parseWavHeader } = await load("src/lib/recorder/larkImport.ts", "import.mjs");
const { clearSig, fileSig } = await load("src/lib/larkImports/drives.ts", "drives.mjs");
const Q = await load("src/lib/larkImports/queue.ts", "queue.mjs");
const D = await load("src/lib/desktop.ts", "desktop.mjs");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const SR = 48000; // only headers are built: no audio bytes are needed
function wavHead(frames) {
  const dataBytes = frames * 4;
  const b = new Uint8Array(44);
  const v = new DataView(b.buffer);
  const s = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  s(0, "RIFF"); v.setUint32(4, 36 + dataBytes, true); s(8, "WAVE");
  s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 1, true);
  v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 32, true);
  s(36, "data"); v.setUint32(40, dataBytes, true);
  return { head: b, size: 44 + dataBytes };
}
const TZ = "Asia/Ho_Chi_Minh";
/** "17:30" on 10 Dec 2026 in Hanoi, as ms since 1970 (`day` moves the date). */
const at = (hhmm, day = 10) => Date.parse(`2026-12-${String(day).padStart(2, "0")}T${hhmm}:00+07:00`);
/** A recording as the app lists it and the page reads its header: made from..to. */
function rec(name, from, to, folder = "REC") {
  const frames = Math.round(((to - from) / 1000) * SR);
  const { head, size } = wavHead(frames);
  return { rel: `${folder}/${name}`, name, bytes: size, lastModified: to, info: parseWavHeader(head, size) };
}
const lesson = (id, label, from, to, ready = true) => ({ id, label, scheduled_start: new Date(from).toISOString(), scheduled_end: new Date(to).toISOString(), started_at: null, ended_at: null, ready });
const VENUS = lesson("venus", "Venus, 2026-12-10", at("17:30"), at("19:00"));
const JUPITER = lesson("jupiter", "Jupiter, 2026-12-10", at("19:30"), at("21:15"));
const none = () => ({ complete: new Map(), raw: new Map() });
const input = (drives, over = {}) => ({
  drives, lessons: [JUPITER, VENUS], server: new Map([["venus", none()], ["jupiter", none()]]), inFlight: new Map(), queued: new Map(),
  sentElsewhere: new Set(), checkedElsewhere: new Set(), ...over,
});
/** A transmitter as it was on 10 Dec: on from 17:35, off between the lessons, on again at 19:52. */
const evening = (tx, code) => [
  rec(`20261210_1735_006${tx}_32Float_${code}.wav`, at("17:35"), at("18:20")),
  rec(`20261210_1820_006${tx}_32Float_${code}.wav`, at("18:20"), at("19:04")),
  rec(`20261210_1952_007${tx}_32Float_${code}.wav`, at("19:52"), at("20:30")),
  rec(`20261210_2030_007${tx}_32Float_${code}.wav`, at("20:30"), at("21:09")),
];
const drive = (root, tx, files, id = `tag-${tx}`) => ({ root, tag: tx ? { id, transmitter: tx } : null, files });
const EMPTY = { rel: "REC/20261210_1736_0066_32Float_5T79.wav", name: "20261210_1736_0066_32Float_5T79.wav", bytes: 1000, lastModified: at("17:36"), error: { code: "not_wav", message: "This is not a WAV file (it is too small)" } };
const micsOf = (plan, id) => plan.lessons.find((x) => x.lesson.id === id).mics;
const statuses = (plan, id) => micsOf(plan, id).map((m) => `${m.transmitter}:${m.status}`);

console.log("1. the evening of 10 Dec 2026, read once");
const tonight = [
  drive("D:\\", 4, evening(4, "H3L7")),
  drive("E:\\", 1, evening(1, "9KQ2")),
  drive("F:\\", 3, [EMPTY, rec("20261209_1731_0050_32Float_5T79.wav", at("17:31", 9), at("18:59", 9)), ...evening(3, "5T79")]),
  drive("G:\\", 2, evening(2, "5VHH")),
];
{
  const plan = S.planUpload(input(tonight));
  eq("the lessons keep their order (newest first)", plan.lessons.map((x) => x.lesson.id), ["jupiter", "venus"]);
  eq("Venus gets all four transmitters", statuses(plan, "venus"), ["1:ready", "2:ready", "3:ready", "4:ready"]);
  eq("and so does Jupiter", statuses(plan, "jupiter"), ["1:ready", "2:ready", "3:ready", "4:ready"]);
  const v3 = micsOf(plan, "venus").find((m) => m.transmitter === 3), j3 = micsOf(plan, "jupiter").find((m) => m.transmitter === 3);
  eq("each lesson takes only the recordings made during it", [v3.files.map((f) => f.name.slice(9, 13)), j3.files.map((f) => f.name.slice(9, 13))], [["1735", "1820"], ["1952", "2030"]]);
  eq("their length and clock times are said", [v3.minutes, S.clock(v3.from, TZ), S.clock(v3.to, TZ), j3.minutes, S.clock(j3.from, TZ), S.clock(j3.to, TZ)], [89, "17:35", "19:04", 77, "19:52", "21:09"]);
  eq("one empty file does not stop the transmitter: it is left out, and so are yesterday's recordings",
    plan.leftOut.map((x) => [x.transmitter, x.why, x.name.slice(0, 13)]), [[3, "empty", "20261210_1736"], [3, "outside", "20261209_1731"]]);
  eq("the button says what a press sends", S.uploadButton(plan), "Upload 8 mics for 2 lessons");
  eq("one press, two uploads, four transmitters each", S.readyOf(plan).map((x) => [x.lesson.id, x.mics.length]), [["jupiter", 4], ["venus", 4]]);
  eq("nothing is deleted from a transmitter before the server has checked it", plan.clear, []);
  ok("the layout the upload uses is the real one (two files joined, no problems)", v3.layout.files.length === 2 && v3.layout.problems.length === 0 && v3.layout.transmitter === 3);
  eq("only Venus ticked off the list: nothing of Jupiter's goes to it", S.planUpload(input(tonight, { lessons: [VENUS], server: new Map([["venus", none()]]) })).leftOut
    .filter((x) => x.why === "outside" && x.transmitter === 1).length, 2);
}

console.log("2. a drive letter is never part of what is sent or saved");
{
  const a = S.planUpload(input([drive("E:\\", 1, evening(1, "9KQ2"))]));
  const b = S.planUpload(input([drive("K:\\", 1, evening(1, "9KQ2"))]));
  const sent = (p) => micsOf(p, "venus")[0].files.map((f) => [f.key, f.relativePath]);
  eq("the same transmitter at another letter is the same upload", sent(a), sent(b));
  eq("a recording is named by its transmitter's number and its place on it", micsOf(a, "venus")[0].files[0].relativePath, "lark-mic-1/REC/20261210_1735_0061_32Float_9KQ2.wav");
  eq("the letter is kept only to ask the app and to tell the teacher", [micsOf(a, "venus")[0].root, micsOf(b, "venus")[0].root], ["E:\\", "K:\\"]);
  ok("the plan holds no drive letter in anything the upload saves", !JSON.stringify(micsOf(b, "venus")[0].files).includes("K:") && !JSON.stringify(micsOf(b, "venus")[0].layout).includes("K:"));
}

console.log("3. every state of a transmitter, before and after");
{
  const files = evening(1, "9KQ2");
  const one = [drive("E:\\", 1, files)];
  const venusSigs = new Set(files.slice(0, 2).map((f) => clearSig(f)));
  const srv = (venus, jupiter = none()) => new Map([["venus", venus], ["jupiter", jupiter]]);
  let plan = S.planUpload(input(one, { server: srv({ complete: new Map([[1, venusSigs]]), raw: new Map() }) }));
  eq("checked by the server: added", statuses(plan, "venus"), ["1:added"]);
  eq("and exactly those recordings may be deleted from the transmitter", plan.clear.map((c) => [c.root, c.transmitter, c.files.map((f) => f.name.slice(9, 13))]), [["E:\\", 1, ["1735", "1820"]]]);
  eq("how much that frees", S.clearTotal(plan), { files: 2, megabytes: Math.round((files[0].bytes + files[1].bytes) / 1048576) });
  eq("Jupiter's recordings on the same transmitter still go", [statuses(plan, "jupiter"), S.uploadButton(plan)], [["1:ready"], "Upload 1 mic"]);

  plan = S.planUpload(input(one, { server: srv({ complete: new Map([[1, new Set(["other.wav|5|2026-12-10T10:00:00.000Z"])]]), raw: new Map() }) }));
  eq("the lesson already has a mic 1 made from other recordings: not sent, nothing deleted", [statuses(plan, "venus"), plan.clear], [["1:other_mic"], []]);

  plan = S.planUpload(input(one, { server: srv({ complete: new Map(), raw: new Map([[1, { state: "uploaded", error: null, sigs: new Set(files.slice(0, 2).map(fileSig)) }]]) }) }));
  eq("every file is on the server, which is adding it: nothing to send", [statuses(plan, "venus"), S.readyOf(plan).map((x) => x.lesson.id)], [["1:on_server"], ["jupiter"]]);
  plan = S.planUpload(input(one, { server: srv({ complete: new Map(), raw: new Map([[1, { state: "processing", error: null, sigs: new Set(["else.wav|9"]) }]]) }) }));
  eq("the server holds OTHER files as this lesson's mic 1: not sent", statuses(plan, "venus"), ["1:other_mic"]);
  plan = S.planUpload(input(one, { server: srv({ complete: new Map(), raw: new Map([[1, { state: "failed", error: "the line dropped", sigs: new Set() }]]) }) }));
  eq("the server could not add it last time: it goes again, and says so", [statuses(plan, "venus"), micsOf(plan, "venus")[0].notes.some((n) => n.includes("the line dropped"))], [["1:ready"], true]);
  plan = S.planUpload(input(one, { server: srv({ complete: new Map(), raw: new Map([[1, { state: "uploading", error: null, sigs: new Set() }]]) }) }));
  eq("an upload that stopped half way (the row still says uploading) goes again", statuses(plan, "venus"), ["1:ready"]);

  plan = S.planUpload(input(one, { inFlight: new Map([["venus", new Set([1])]]) }));
  eq("being sent now by this laptop", statuses(plan, "venus"), ["1:uploading"]);
  plan = S.planUpload(input([drive("E:\\", 1, files), drive("G:\\", 2, evening(2, "5VHH"))], { queued: new Map([["venus", new Set([1])]]) }));
  eq("in this laptop's upload that is in line or stopped", statuses(plan, "venus"), ["1:queued", "2:ready"]);
  eq("a press that adds transmitter 2 keeps transmitter 1 in the upload", S.readyOf(plan).find((x) => x.lesson.id === "venus").mics.map((m) => m.transmitter), [1, 2]);
  eq("but the button counts only what is new", S.uploadButton(plan), "Upload 3 mics for 2 lessons");
  plan = S.planUpload(input(one, { queued: new Map([["venus", new Set([1])]]), lessons: [VENUS] }));
  eq("nothing new for a lesson: no button for it", [statuses(plan, "venus"), S.uploadButton(plan)], [["1:queued"], null]);

  // After the clearing: the checked recordings are gone from the transmitter, and the lesson still says what it has.
  const left = [drive("E:\\", 1, [])];
  plan = S.planUpload(input(left, { server: srv({ complete: new Map([[1, venusSigs], [2, new Set(["x.wav|1|t"])], [5, new Set()]]), raw: new Map([[1, { state: "done", error: null, sigs: new Set() }], [3, { state: "uploaded", error: null, sigs: new Set() }], [4, { state: "failed", error: "x", sigs: new Set() }]]) }) }));
  const venusAfter = plan.lessons.find((x) => x.lesson.id === "venus");
  eq("a cleared transmitter leaves no line of its own", statuses(plan, "venus"), []);
  eq("the lesson still says which mics the server has checked and which it is adding (a failed one is neither)", venusAfter.held, { added: [1, 2, 5], onServer: [3] });
  eq("in plain words", S.heldLines(venusAfter.held), [
    "Mics 1, 2 and 5: added to the lesson and checked by the server. Nothing left to send.",
    "Mic 3: on the server; the server is adding it to the lesson. Nothing left to send.",
  ]);
  eq("and the tray says nothing is left to send", S.planLine(plan), "Lark mics: nothing left to send. The server has 3 added and checked, 1 being added.");
  eq("a lesson with nothing on the server holds nothing", plan.lessons.find((x) => x.lesson.id === "jupiter").held, { added: [], onServer: [] });
  plan = S.planUpload(input(one, { server: srv({ complete: new Map([[1, venusSigs], [2, new Set()]]), raw: new Map() }) }));
  eq("a mic a plugged-in transmitter shows is not said twice", [statuses(plan, "venus"), plan.lessons.find((x) => x.lesson.id === "venus").held], [["1:added"], { added: [2], onServer: [] }]);
  ok("how the files were joined is not put on the screen", !plan.lessons.flatMap((x) => x.mics).some((m) => m.notes.some((n) => /joined end to end/.test(n))));

  const going = { ...JUPITER, ready: false };
  plan = S.planUpload(input(one, { lessons: [going, VENUS] }));
  eq("a lesson that may not take mics yet: its recordings wait, the other lesson's go", [statuses(plan, "jupiter"), statuses(plan, "venus"), S.uploadButton(plan)], [["1:waits"], ["1:ready"], "Upload 1 mic"]);

  plan = S.planUpload(input(one, { sentElsewhere: new Set(files.slice(0, 2).map(fileSig)) }));
  eq("the server holds these recordings for another recording of the same time: not sent again", statuses(plan, "venus"), ["1:old_files"]);
  plan = S.planUpload(input(one, { sentElsewhere: new Set([fileSig(files[0])]) }));
  eq("one of two already sent elsewhere: only the other goes", [statuses(plan, "venus"), micsOf(plan, "venus")[0].files.length], [["1:ready"], 1]);
  plan = S.planUpload(input(one, { checkedElsewhere: new Set(files.slice(0, 2).map((f) => clearSig(f))), sentElsewhere: new Set(files.slice(0, 2).map(fileSig)) }));
  eq("checked complete in that other recording: they may be deleted from the transmitter", plan.clear[0]?.files.length, 2);

  const short = [drive("E:\\", 1, [rec("20261210_1735_0061_32Float_9KQ2.wav", at("17:35"), at("17:50"))])];
  plan = S.planUpload(input(short));
  eq("15 minutes of a 90 minute lesson: refused, with the reason", [statuses(plan, "venus"), /not the whole lesson/.test(micsOf(plan, "venus")[0].problems.join())], [["1:refused"], true]);
  eq("a refused transmitter is not in the upload", [S.uploadButton(plan), S.readyOf(plan)], [null, []]);
  const broken = { rel: "REC/big.wav", name: "big.wav", bytes: 50_000_000, lastModified: at("18:00"), error: { code: "bad_header", message: "The WAV header is damaged" } };
  plan = S.planUpload(input([drive("E:\\", 1, [broken, ...files])]));
  eq("a big recording that cannot be read is named, and the others still go",
    [plan.leftOut.map((x) => [x.why, x.name, x.detail]), statuses(plan, "venus")], [[["unreadable", "big.wav", "The WAV header is damaged"]], ["1:ready"]]);
}

console.log("4. one number twice, no number, no time");
{
  let plan = S.planUpload(input([drive("E:\\", 1, evening(1, "9KQ2"), "tag-a"), drive("F:\\", 1, evening(3, "5T79"), "tag-b"), drive("G:\\", 2, evening(2, "5VHH"))]));
  eq("two transmitters that both say 1: neither is sent, the third is", [statuses(plan, "venus"), [...new Set(plan.leftOut.map((x) => `${x.root}${x.why}`))]], [["2:ready"], ["E:\\clash", "F:\\clash"]]);
  plan = S.planUpload(input([drive("E:\\", null, evening(1, "9KQ2"))]));
  eq("a drive with no number file: nothing is guessed", [statuses(plan, "venus"), plan.leftOut.every((x) => x.why === "no_number"), plan.leftOut.length], [[], true, 4]);
  const clockless = { ...rec("a.wav", at("17:35"), at("19:00")), lastModified: 0 };
  eq("no time on it and two lessons: the app does not guess", S.planUpload(input([drive("E:\\", 1, [clockless])])).leftOut.map((x) => x.why), ["no_time"]);
  eq("no time on it and ONE lesson (chosen by hand): it is that lesson's", statuses(S.planUpload(input([drive("E:\\", 1, [clockless])], { lessons: [VENUS] })), "venus"), ["1:ready"]);
  // Between two lessons: the one it overlaps most.
  const f = (from, to) => ({ lastModified: to, info: rec("x.wav", from, to).info });
  eq("recorded across the break: the lesson its middle falls in", [S.lessonOf(f(at("18:50"), at("20:10")), [JUPITER, VENUS]).id, S.lessonOf(f(at("18:10"), at("19:35")), [JUPITER, VENUS]).id], ["jupiter", "venus"]);
  // Two lessons back to back: a recording across the change of class could be either's; the one it overlaps most.
  const NEXT = lesson("next", "Mars, 2026-12-10", at("19:00"), at("20:30"));
  eq("back to back lessons: the one it overlaps most", [S.lessonOf(f(at("18:50"), at("19:20")), [NEXT, VENUS]).id, S.lessonOf(f(at("18:35"), at("19:10")), [NEXT, VENUS]).id], ["next", "venus"]);
  eq("recorded in the afternoon: no lesson's", S.lessonOf(f(at("14:00"), at("15:00")), [JUPITER, VENUS]), "none");
}

console.log("5. a transmitter left on after class");
{
  const late = [rec("20261210_1952_0071_32Float_9KQ2.wav", at("19:52"), at("20:30")), rec("20261210_2030_0071_32Float_9KQ2.wav", at("20:30"), at("22:10"))];
  const plan = S.planUpload(input([drive("E:\\", 1, late)]));
  const m = micsOf(plan, "jupiter")[0];
  eq("it is cut 15 minutes after the lesson ends", [m.status, S.clock(m.to, TZ), m.minutes], ["ready", "21:30", 98]);
  ok("only the kept bytes are sent, and the size said is theirs", m.files[1].keepBytes < m.files[1].bytes && m.megabytes === Math.round((m.files[0].bytes + m.files[1].keepBytes) / 1048576));
  ok("and the teacher is told", m.notes.some((n) => /15 min/.test(n)), m.notes.join(" | "));
  eq("the transmitter's own file is what the server is told about (so it can be deleted once checked)", [m.files[1].bytes, m.files[1].lastModified], [late[1].bytes, late[1].lastModified]);
}

console.log("6. which lessons, and when a lesson may take its mics");
{
  const now = at("21:20");
  const row = (id, status, from, to, extra = {}) => ({ id, status, audio_deleted_at: null, scheduled_start: new Date(from).toISOString(), scheduled_end: new Date(to).toISOString(), label: id, ...extra });
  const rows = [
    row("venus", "complete", at("17:30"), at("19:00")), row("jupiter", "uploading", at("19:30"), at("21:15")),
    row("other-room", "complete", at("17:30"), at("19:00")), row("old", "complete", at("17:30", 8), at("19:00", 8)),
    row("deleted", "complete", at("17:30", 9), at("19:00", 9), { audio_deleted_at: "2026-12-10T00:00:00Z" }),
    row("yesterday", "complete", at("19:30", 9), at("21:00", 9)), row("armed", "armed", at("19:30"), at("21:15")), row("tomorrow", "complete", at("17:30", 11), at("19:00", 11)),
  ];
  const here = ["venus", "jupiter", "old", "deleted", "yesterday", "armed", "tomorrow"].map((id) => ({ id }));
  const picked = S.pickLessons(rows, here, now, false);
  eq("lessons recorded on THIS laptop in the last 36 hours, newest first; never another room's", picked.map((l) => l.id), ["jupiter", "venus", "yesterday"]);
  eq("a recording still being sent waits for the saved recording when the server cannot hold a mic for it", picked.map((l) => [l.ready, l.why]),
    [[false, "the recording's last pieces are still being sent"], [true, null], [true, null]]);
  eq("and may take its mics at once when the server can (uploading matters more than the report)", S.pickLessons(rows, here, now, true).map((l) => l.ready), [true, true, true]);
  const R = (status, end) => S.lessonReady({ status, scheduled_end: new Date(end).toISOString() }, now, true);
  eq("a lesson still going on never takes mics, whatever the server can do", [R("recording", at("21:30")), R("uploading", at("21:30"))],
    [{ ready: false, why: "the lesson is still going on" }, { ready: false, why: "the lesson is still going on" }]);
  eq("over, still recording out its last minutes: yes with the wait on the server, no without", [R("recording", at("21:15")).ready, S.lessonReady({ status: "recording", scheduled_end: new Date(at("21:15")).toISOString() }, now, false)],
    [true, { ready: false, why: "the lesson is still being recorded" }]);
  eq("saved, or stopped late and kept: yes", [R("complete", at("21:30")).ready, R("abandoned", at("19:00")).ready], [true, true]);
  eq("36 hours", S.LOOK_BACK_MS, 36 * 3600_000);
}

console.log("7. the words");
{
  const files = evening(3, "5T79");
  const plan = S.planUpload(input([drive("F:\\", 3, [EMPTY, rec("20261209_1731_0050_32Float_5T79.wav", at("17:31", 9), at("18:59", 9)), ...files]), drive("H:\\", null, evening(1, "9KQ2")),
    drive("E:\\", 2, evening(2, "5VHH"), "a"), drive("G:\\", 2, evening(4, "H3L7"), "b")],
    { server: new Map([["venus", { complete: new Map([[3, new Set(files.slice(0, 2).map((f) => clearSig(f)))]]), raw: new Map() }], ["jupiter", none()]]) }));
  const v = micsOf(plan, "venus")[0], j = micsOf(plan, "jupiter")[0];
  eq("ready", S.micLine(j, TZ), "Transmitter 3: 2 recordings, 77 min (19:52 to 21:09). Ready to upload (846 MB).");
  eq("added", S.micLine(v, TZ), "Transmitter 3: 2 recordings, 89 min (17:35 to 19:04). Added to the lesson and checked by the server.");
  const lines = S.leftOutLines(plan.leftOut, TZ);
  eq("left out, by transmitter and reason", lines, [
    "Transmitter 3: 1 empty file skipped (20261210_1736_0066_32Float_5T79.wav). The transmitter began it and recorded nothing.",
    "Transmitter 3: 1 recording not made during a lesson, recorded 17:31 to 18:59: left on the transmitter, not sent.",
    "Drive H:\\: 4 recordings on a transmitter with no number yet. Choose its sticker number, then press Read again.",
    "Drive E:\\: says it is transmitter 2, and so does another drive. Unplug one, or press \"Wrong number?\" and give it its sticker's number.",
    "Drive G:\\: says it is transmitter 2, and so does another drive. Unplug one, or press \"Wrong number?\" and give it its sticker's number.",
  ]);
  eq("the tray's one line", S.planLine(plan), "Lark mics: 1 ready to upload, 1 added and checked.");
  eq("nothing belongs to a lesson", S.planLine(S.planUpload(input([]))), "Lark mics: no recording on the ticked transmitters belongs to a lesson recorded on this laptop.");
  const every = ["ready", "waits", "queued", "uploading", "on_server", "added", "other_mic", "old_files", "clash", "refused"].map((status) => S.micLine({ ...j, status, problems: ["a reason"] }, TZ));
  ok("every state has its own sentence", new Set(every).size === 10 && every.every((l) => l.startsWith("Transmitter 3: ")));
  ok("no dash characters in anything the teacher reads", ![...every, ...lines, S.planLine(plan)].some((l) => /[\u2013\u2014]/.test(l)));
  eq("tones", ["ready", "waits", "added", "other_mic", "refused"].map(S.micTone), ["go", "wait", "done", "warn", "stop"]);
}

console.log("8. nothing saved on the laptop holds a recording");
{
  const plan = S.planUpload(input(tonight));
  const holdsFile = (v) => v instanceof Blob || (v && typeof v === "object" && Object.values(v).some(holdsFile));
  ok("the plan (layouts and files the upload saves) holds no File", !holdsFile(plan));
  // What the plug-and-go panel saved before 10 Dec 2026: layouts whose files carried the File itself.
  const wav = new File([new Uint8Array(3_000_000)], "20261210_1735_0061_32Float_9KQ2.wav");
  const leaky = { id: "r", layouts: [{ transmitter: 1, durationMs: 5, notes: ["n"], problems: [], files: [{ key: "k", name: wav.name, bytes: wav.size, info: { frames: 9, meta: { ixml: null } }, file: wav, handle: new (class FileSystemFileHandle {})() }] }], states: { 1: { kind: "done", raw: true } } };
  const found = { copies: 0, bytes: 0 };
  const clean = Q.plainData(leaky, found);
  eq("the File and the folder handle are dropped, and counted", [found, holdsFile(clean), "handle" in clean.layouts[0].files[0]], [{ copies: 1, bytes: 3_000_000 }, false, false]);
  eq("everything else is kept as it was", clean, { id: "r", layouts: [{ transmitter: 1, durationMs: 5, notes: ["n"], problems: [], files: [{ key: "k", name: wav.name, bytes: wav.size, info: { frames: 9, meta: { ixml: null } } }] }], states: { 1: { kind: "done", raw: true } } });
  const again = { copies: 0, bytes: 0 };
  Q.plainData(clean, again);
  eq("a clean record is left alone (nothing to rewrite)", again, { copies: 0, bytes: 0 });
  eq("arrays keep their places", Q.plainData([1, wav, "a", null, () => 1]), [1, null, "a", null, null]);

  // The queue itself: a job added with Files in its layouts is saved without them.
  const saved = [];
  const store = { list: async () => [], put: async (r) => { saved.push(r); }, delete: async () => {} };
  const keeper = { keep: async () => "handle", open: async () => null, allow: async () => true, forget: async () => {} };
  const q = Q.makeLarkQueue({ store, keeper, tryLock: async () => true, setBusy: () => {}, pausedByTeacher: "paused",
    raw: { run: async () => new Promise(() => {}) }, alreadyThere: async () => [], runPipeline: async () => new Promise(() => {}), concurrency: () => ({ encoders: 1, uploads: 1 }),
    plan: () => ({ spans: [], plan: {} }), io: () => ({}), encoders: () => ({ encode: async () => ({}), terminate: () => {} }), onTransmitterDone: () => {} });
  await q.start("user-1");
  await q.add({ recordingId: "rec-1", label: "Venus", layouts: leaky.layouts, files: [{ key: "k", file: wav, name: wav.name, relativePath: "lark-mic-1/REC/a.wav", bytes: wav.size, lastModified: 1, transmitter: 1, device: null, handle: { hecApp: true } }] });
  await new Promise((r) => setTimeout(r, 50));
  ok("the queue saved the upload", saved.length > 0);
  ok("and no save of it holds a File", saved.every((r) => !holdsFile(r)), `${saved.length} saves`);
  q.stop();
}

// 11 Dec 2026: copies no record points to (the app was closed in the middle of a save) go when the database is made
// again. The real thing runs in a browser (classroom-laptop/test/e2e); here, the rules it must keep.
{
  const store = readFileSync(resolve(repo, "src/lib/larkImports/store.ts"), "utf8");
  const index = readFileSync(resolve(repo, "src/lib/larkImports/index.ts"), "utf8");
  const rebuild = store.slice(store.indexOf("export async function rebuildLarkStore"));
  ok("making the database again reads the records first, and refuses while a kept copy is still needed", rebuild.indexOf("getAll()") < rebuild.indexOf("deleteDatabase") && /rows\.some\(\(r\) => r\.blob\)\) return/.test(rebuild));
  ok("every other call waits while it is made again", /if \(rebuilding\) await rebuilding/.test(store));
  ok("it is never done under an unfinished upload", /snapshot\(\)\.some\(\(j\) => j\.phase !== "done"\)\) return;[\s\S]*rebuildLarkStore\(\)/.test(index));
  ok("a kept copy of an ended or stale upload is removed with the left-overs", /row\.blob && over\.has\(row\.jobId\)/.test(store));
}

console.log("9. this laptop's recordings, and plug-and-go is gone");
{
  const mem = new Map();
  const s = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  D.noteRecordedHere("r1", 1, s);
  D.noteRecordedHere("r1", 2, s);
  D.noteRecordedHere("r2", 3, s);
  eq("newest first, once each", D.recordedHere(s).map((r) => r.id), ["r2", "r1"]);
  let list = [];
  for (let i = 0; i < 25; i++) list = D.addRecorded(list, `x${i}`, i);
  eq("at most 20", [list.length, list[0].id], [20, "x24"]);
  eq("moved to the top when seen again", D.addRecorded([{ id: "a", at: 1 }, { id: "b", at: 2 }], "b", 9).map((r) => r.id), ["b", "a"]);
  mem.set(D.RECORDED_HERE_KEY, "not json");
  eq("a broken store reads as empty", D.recordedHere(s), []);
  eq("no desktop app in node: off, and no drive calls", [D.isDesktop(), D.desktop(), D.desktopLark()], [false, null, null]);

  const src = (p) => readFileSync(resolve(repo, p), "utf8");
  eq("the plug-and-go panel, its card and its rules are deleted", ["src/components/recorder/LarkAutoImport.tsx", "src/components/recorder/DesktopLarkAutopilot.tsx", "src/lib/larkImports/autopilot.ts"].map((p) => existsSync(resolve(repo, p))), [false, false, false]);
  const panel = src("src/components/recorder/LarkDrivesUpload.tsx"), card = src("src/components/recorder/DesktopLarkMics.tsx");
  ok("the new panel sends only inside the Upload press", panel.split("larkImports.add(").length === 2 && panel.indexOf("larkImports.add(") > panel.indexOf('if (what === "upload")') && panel.indexOf("larkImports.add(") < panel.indexOf("// The press also frees"));
  ok("no folder dialog and no remembered folder anywhere in it", ![panel, card, src("src/lib/larkImports/appFiles.ts")].some((t) => /showDirectoryPicker|showOpenFilePicker|rememberPlace|hec-lark-drives/.test(t)));
  ok("the card never brings the window to the front by itself", !/\.show\(\)/.test(card) && !/\.show\(\)/.test(panel));
  ok("it does not release a lesson to the report by itself (the server ends the wait 10 minutes after the last mic)", !/lesson_monitor_start_now/.test(panel + card));
  ok("App mounts the card, not the autopilot", /DesktopLarkMics/.test(src("src/App.tsx")) && !/DesktopLarkAutopilot/.test(src("src/App.tsx")));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
