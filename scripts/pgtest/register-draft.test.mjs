// The register's kept marks and the teacher's day words (C1 TCH-DAY), without the pages.
//
// Held here: (1) a draft keeps only the marks that differ from the server's, for children in the read;
// (2) a kept draft is read back only when it is well formed, for this register and recent; (3) it is put
// back only onto a read that succeeded, only where the server still holds the mark it held, and never past
// the proof lock; (4) blocked storage never throws and keeps nothing; (5) the tab's save outcomes notify;
// (6) the note beside a roster action says saving / still saving / not saved / changes kept / saved at, in
// that order, and "Saved" only for a save the server answered; (7) the home, the attendance page and the
// register sheet use ONE set of words (the retired ones are gone from their files) and the save call is the
// one it was.
// Pure modules (they import nothing at run time): bundled with esbuild when it is installed, else read
// directly by Node's own TypeScript stripping (Node 22.6+).
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

async function load(rel) {
  const entry = resolve(repo, rel);
  try {
    const { build } = await import("esbuild");
    const out = await build({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
    const file = join(mkdtempSync(join(tmpdir(), "register-draft-")), "module.mjs");
    writeFileSync(file, out.outputFiles[0].text);
    return await import(pathToFileURL(file).href);
  } catch (e) {
    if (e && e.code !== "ERR_MODULE_NOT_FOUND" && !/Cannot find (package|module) 'esbuild'/.test(String(e.message))) throw e;
    return await import(pathToFileURL(entry).href);
  }
}

const D = await load("src/lib/registerDraft.ts");
const W = await load("src/lib/copy/teacherDay.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const NOW = Date.UTC(2026, 10, 30, 10, 0, 0);
const server = { a: "Present", b: "Present", c: "Absent" };

// ---------------------------------------------------------------- 1. what a draft keeps
console.log("1. a draft keeps only what differs from the server");
eq("the key is the brief's", D.draftKey("ses-1"), "hec-register-draft:v1:ses-1");
eq("nothing changed: no draft", D.makeDraft("ses-1", { ...server }, server, NOW), null);
const d1 = D.makeDraft("ses-1", { a: "Absent", b: "Present", c: "Absent", z: "Excused" }, server, NOW);
eq("one change kept, with the server's mark beside it; a child outside the read is ignored", d1, { v: 1, sessionId: "ses-1", at: NOW, marks: { a: "Absent" }, base: { a: "Present" } });
eq("an empty mark is never kept", D.makeDraft("ses-1", { a: "" }, server, NOW), null);
eq("draftCount", [D.draftCount(d1), D.draftCount(null)], [1, 0]);

// ---------------------------------------------------------------- 2. reading a kept draft back
console.log("2. a kept draft is read back only when it is sound");
const raw = JSON.stringify(d1);
eq("well formed, this register, recent", D.parseDraft(raw, "ses-1", NOW + 60_000), d1);
eq("another register's draft is not this one's", D.parseDraft(raw, "ses-2", NOW), null);
eq("older than the register can be marked: dropped", D.parseDraft(raw, "ses-1", NOW + D.DRAFT_MAX_AGE_MS + 1), null);
eq("not JSON", D.parseDraft("{nope", "ses-1", NOW), null);
eq("missing", D.parseDraft(null, "ses-1", NOW), null);
eq("another version", D.parseDraft(JSON.stringify({ ...d1, v: 2 }), "ses-1", NOW), null);
eq("a mark without its server mark", D.parseDraft(JSON.stringify({ ...d1, base: {} }), "ses-1", NOW), null);
eq("no marks", D.parseDraft(JSON.stringify({ ...d1, marks: {}, base: {} }), "ses-1", NOW), null);
eq("a mark that is not a word", D.parseDraft(JSON.stringify({ ...d1, marks: { a: 3 } }), "ses-1", NOW), null);

// ---------------------------------------------------------------- 3. putting it back
console.log("3. restored only where it is still true, never past the proof lock");
const all = () => true;
eq("no draft: the server's marks", D.restoreDraft(null, server, all), { marks: server, restored: [], dropped: [] });
eq("the server still holds what it held: the kept mark comes back", D.restoreDraft(d1, server, all), { marks: { ...server, a: "Absent" }, restored: ["a"], dropped: [] });
eq("someone saved this child since: the server wins", D.restoreDraft(d1, { ...server, a: "Late" }, all), { marks: { ...server, a: "Late" }, restored: [], dropped: ["a"] });
eq("the child is no longer in the read: dropped", D.restoreDraft(d1, { b: "Present", c: "Absent" }, all), { marks: { b: "Present", c: "Absent" }, restored: [], dropped: ["a"] });
const locked = (id, mark) => !(id === "a" && (mark === "Absent" || mark === "Excused"));
eq("a proof-locked child is never put back to Absent", D.restoreDraft(d1, server, locked), { marks: server, restored: [], dropped: ["a"] });
const d2 = { v: 1, sessionId: "ses-1", at: NOW, marks: { a: "Present" }, base: { a: "Absent" } };
eq("already the server's mark (saved elsewhere, base changed): dropped, nothing to show", D.restoreDraft(d2, server, all).restored, []);

// ---------------------------------------------------------------- 4. storage
console.log("4. storage: kept, removed, and blocked storage never throws");
const mem = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const s = mem();
D.writeDraft(s, "ses-1", d1);
eq("written under the key", [...s.m.keys()], ["hec-register-draft:v1:ses-1"]);
eq("read back", D.readDraft(s, "ses-1", NOW), d1);
D.writeDraft(s, "ses-1", null);
eq("null removes it", s.m.size, 0);
const blocked = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("QuotaExceeded"); }, removeItem: () => { throw new Error("SecurityError"); } };
let threw = false;
try { D.writeDraft(blocked, "ses-1", d1); D.writeDraft(blocked, "ses-1", null); } catch { threw = true; }
ok("blocked storage: writing never throws", !threw);
eq("blocked storage reads as none", D.readDraft(blocked, "ses-1", NOW), null);
eq("no storage at all reads as none", D.readDraft(null, "ses-1", NOW), null);
eq("outside a browser there is no session store", D.sessionStore(), null);
// The draft holds ids and mark words only, never a child's name.
ok("a kept draft holds no name", !/full_name|Nguy|Trần/.test(JSON.stringify(d1)));

// ---------------------------------------------------------------- 5. this tab's outcomes
console.log("5. save outcomes notify their listeners");
let heard = 0;
const off = D.subscribeRegister(() => { heard += 1; });
const v0 = D.registerVersion();
D.setOutcome("ses-1", { kind: "saving", since: NOW });
eq("saving recorded", D.getOutcome("ses-1"), { kind: "saving", since: NOW });
D.setOutcome("ses-1", { kind: "saved", at: NOW + 1000, heldRefused: false });
D.writeDraft(mem(), "ses-1", null);
ok("every change is heard and moves the version", heard === 3 && D.registerVersion() === v0 + 3, `heard ${heard}`);
off();
D.setOutcome("ses-1", null);
ok("an unsubscribed listener hears nothing more", heard === 3);
eq("cleared", D.getOutcome("ses-1"), null);

// ---------------------------------------------------------------- 6. the note beside a roster action
console.log("6. the note: saving, still saving, not saved, changes kept, saved at");
const hm = (ms) => new Date(ms).toISOString().slice(11, 16);
const note = (o, n, now = NOW) => W.registerNote(o, n, now, hm, D.SLOW_SAVE_MS);
eq("nothing to say", note(null, 0), null);
eq("a save on its way", note({ kind: "saving", since: NOW }, 0, NOW + 1000)?.word, "Saving");
const slow = note({ kind: "saving", since: NOW }, 2, NOW + D.SLOW_SAVE_MS);
ok("after 3 s it says so, in words, and keeps the action", slow?.kind === "slow" && slow.word === "Still saving" && /longer than usual/.test(slow.sentence) && slow.action === null);
const failed = note({ kind: "failed", at: NOW, message: "Failed to send a request to the Edge Function" }, 3);
ok("a failed save says what failed, and the row opens to try again", failed?.kind === "failed" && failed.word === "Not saved" && failed.tone === "danger" && /Edge Function/.test(failed.sentence) && failed.action === "Open and try again");
eq("a failure whose marks are gone says nothing (nothing left to send)", note({ kind: "failed", at: NOW, message: "x" }, 0), null);
const kept = note(null, 2);
// C2 TCH (R5 Minor 3): the row's action opens the register, it does not save, so it does not say "save".
ok("marks kept on this device", kept?.kind === "draft" && kept.word === "2 changes not saved" && kept.action === "Finish marking");
ok("the kept-marks action never promises a save", !/save/i.test(W.REGISTER_ACTIONS.finish));
// C2 TCH (R5 Minor 5): a changed child says "Changed"; "Not saved" is kept for a save that failed.
ok("'Changed' under a child, 'Not saved' for a failed save: two words", W.REGISTER_WORDS.changed === "Changed" && W.REGISTER_WORDS.failed === "Not saved");
eq("one change", note(null, 1)?.word, "1 change not saved");
const saved = note({ kind: "saved", at: NOW, heldRefused: false }, 0);
ok("saved, with the time, only for a save the server answered", saved?.kind === "saved" && saved.word === "Saved at 10:00" && saved.tone === "success");
ok("a refused Held flip is said", /not marked held/.test(note({ kind: "saved", at: NOW, heldRefused: true }, 0)?.sentence ?? ""));
eq("marks changed after a save are the newer news", note({ kind: "saved", at: NOW, heldRefused: false }, 1)?.kind, "draft");
eq("a register that has closed asks for no kept marks", W.registerNote(null, 2, NOW, hm, D.SLOW_SAVE_MS, false), null);
eq("...nor to try a failed save again", W.registerNote({ kind: "failed", at: NOW, message: "x" }, 2, NOW, hm, D.SLOW_SAVE_MS, false), null);
ok("a message's own full stop is not doubled", !/\.\./.test(note({ kind: "failed", at: NOW, message: "Failed to save attendance." }, 1)?.sentence ?? ".."));

// ---------------------------------------------------------------- 7. one vocabulary, and the save is the one it was
console.log("7. one set of words; the register's save call unchanged");
eq("the lesson words", W.LESSON_WORDS, { upcoming: "Upcoming", inProgress: "In progress", unmarked: "Register not marked", held: "Lesson held", cancelled: "Cancelled" });
ok("'not marked' and 'not saved' never mean the same thing", /not marked/i.test(W.LESSON_WORDS.unmarked) && /not marked/i.test(W.REGISTER_WORDS.notMarked) && /not saved/i.test(W.REGISTER_WORDS.failed) && /not saved/i.test(W.changesNotSaved(2)) && !/saved/i.test(W.LESSON_WORDS.unmarked));
const src = (rel) => readFileSync(resolve(repo, rel), "utf8");
const lessonState = src("src/components/teacher/day/lessonState.ts");
ok("lessonState reads and re-exports the words", /from "@\/lib\/copy\/teacherDay"/.test(lessonState) && /HELD_WORD = LESSON_WORDS\.held/.test(lessonState));
ok("lessonState exports UNMARKED_WORD for the calendar (the lists' word)", /export const UNMARKED_WORD = LESSON_WORDS\.unmarked;/.test(lessonState) && /word: UNMARKED_WORD/.test(lessonState));
const consumers = [
  "src/pages/TeacherDashboard.tsx",
  "src/pages/TeacherAttendance.tsx",
  "src/components/admin/class/AttendanceDrawer.tsx",
  "src/components/teacher/day/TodayRegisterList.tsx",
  "src/components/teacher/day/DayTimeline.tsx",
  "src/components/teacher/day/NowNext.tsx",
  "src/components/teacher/day/LessonActions.tsx",
];
// The words three vocabularies used for the same states before (R4 Minor 5).
const RETIRED = [/"Register saved"/, /Not saved yet/, /Lesson not started/, /"Changes not saved"/, /, not saved`/, /, open now, not saved/];
for (const f of consumers) {
  const t = src(f);
  const hit = RETIRED.find((re) => re.test(t));
  ok(`${f}: no retired word`, !hit, hit ? String(hit) : "");
}
const drawer = src("src/components/admin/class/AttendanceDrawer.tsx");
ok("the save still calls mark-attendance with { sessionId, batch } only",
  /supabase\.functions\.invoke\("mark-attendance", \{\s*body: \{ sessionId: session\.id, batch \},\s*\}\)/.test(drawer) && (drawer.match(/invoke\("mark-attendance"/g) || []).length === 1);
ok("Save is disabled while any save of this register is on its way (never two at once)", /disabled=\{saving\}/.test(drawer));
ok("one caller of the save mutation", (drawer.match(/saveAllMutation\.mutateAsync\(/g) || []).length === 1 && !/saveAllMutation\.mutate\(/.test(drawer));
ok("Save is still shown only after the register's read succeeded", /\{canEdit && !studentsLoading && !studentsFailed && \(/.test(drawer));
ok("kept marks are put back only with the read's rows, through the proof lock",
  /if \(!students\) return;[\s\S]{0,400}readDraft\([\s\S]{0,300}restoreDraft\(draft, server, \(id, mark\) => !\(proof\.locked\(id\) && statusIsLockedOut\(mark\)\)\)/.test(drawer));
ok("the kept copy is cleared only after the server answered (after the error check)",
  /if \(error\) throw new Error\(await functionRefusalText\(error, "Failed to save attendance"\)\);\s*\/\/[^\n]*\n[^\n]*\n\s*writeDraft\(sessionStore\(\), session\.id, makeDraft\(/.test(drawer));
ok("'Saved' only in the mutation's onSuccess", /onSuccess: \(kept\) => \{\s*\/\/[^\n]*\n\s*setOutcome\(session\.id, \{ kind: "saved"/.test(drawer) && (drawer.match(/kind: "saved"/g) || []).length === 1);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
