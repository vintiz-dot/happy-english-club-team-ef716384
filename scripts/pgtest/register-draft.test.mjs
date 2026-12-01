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
console.log("1. a draft keeps only what differs from the server, for the person signed in");
const U = "user-a";
eq("the key carries the user and the lesson (QA-ENGINEERING-2)", D.draftKey(U, "ses-1"), "hec-register-draft:v2:user-a:ses-1");
eq("nothing changed: no draft", D.makeDraft(U, "ses-1", { ...server }, server, NOW), null);
const d1 = D.makeDraft(U, "ses-1", { a: "Absent", b: "Present", c: "Absent", z: "Excused" }, server, NOW);
eq("one change kept, with the server's mark beside it; a child outside the read is ignored", d1, { v: 2, userId: U, sessionId: "ses-1", at: NOW, marks: { a: "Absent" }, base: { a: "Present" } });
eq("an empty mark is never kept", D.makeDraft(U, "ses-1", { a: "" }, server, NOW), null);
eq("nobody signed in: nothing is kept", [D.makeDraft(null, "ses-1", { a: "Absent" }, server, NOW), D.makeDraft("  ", "ses-1", { a: "Absent" }, server, NOW)], [null, null]);
eq("draftCount", [D.draftCount(d1), D.draftCount(null)], [1, 0]);

// ---------------------------------------------------------------- 2. reading a kept draft back
console.log("2. a kept draft is read back only when it is sound, and only for the person who wrote it");
const raw = JSON.stringify(d1);
eq("well formed, this register, this user, recent", D.parseDraft(raw, U, "ses-1", NOW + 60_000), d1);
eq("another register's draft is not this one's", D.parseDraft(raw, U, "ses-2", NOW), null);
eq("another user's draft is never theirs", D.parseDraft(raw, "user-b", "ses-1", NOW), null);
eq("nobody signed in reads nothing", D.parseDraft(raw, null, "ses-1", NOW), null);
eq("older than the register can be marked: dropped", D.parseDraft(raw, U, "ses-1", NOW + D.DRAFT_MAX_AGE_MS + 1), null);
eq("not JSON", D.parseDraft("{nope", U, "ses-1", NOW), null);
eq("missing", D.parseDraft(null, U, "ses-1", NOW), null);
eq("the first version (no user) is never read", D.parseDraft(JSON.stringify({ v: 1, sessionId: "ses-1", at: NOW, marks: { a: "Absent" }, base: { a: "Present" } }), U, "ses-1", NOW), null);
eq("a draft without its user", D.parseDraft(JSON.stringify({ ...d1, userId: undefined }), U, "ses-1", NOW), null);
eq("a mark without its server mark", D.parseDraft(JSON.stringify({ ...d1, base: {} }), U, "ses-1", NOW), null);
eq("no marks", D.parseDraft(JSON.stringify({ ...d1, marks: {}, base: {} }), U, "ses-1", NOW), null);
eq("a mark that is not a word", D.parseDraft(JSON.stringify({ ...d1, marks: { a: 3 } }), U, "ses-1", NOW), null);

// ---------------------------------------------------------------- 3. putting it back
console.log("3. restored only where it is still true, never past the proof lock");
const all = () => true;
eq("no draft: the server's marks", D.restoreDraft(null, server, all), { marks: server, restored: [], dropped: [] });
eq("the server still holds what it held: the kept mark comes back", D.restoreDraft(d1, server, all), { marks: { ...server, a: "Absent" }, restored: ["a"], dropped: [] });
eq("someone saved this child since: the server wins", D.restoreDraft(d1, { ...server, a: "Late" }, all), { marks: { ...server, a: "Late" }, restored: [], dropped: ["a"] });
eq("the child is no longer in the read: dropped", D.restoreDraft(d1, { b: "Present", c: "Absent" }, all), { marks: { b: "Present", c: "Absent" }, restored: [], dropped: ["a"] });
const locked = (id, mark) => !(id === "a" && (mark === "Absent" || mark === "Excused"));
eq("a proof-locked child is never put back to Absent", D.restoreDraft(d1, server, locked), { marks: server, restored: [], dropped: ["a"] });
const d2 = { v: 2, userId: U, sessionId: "ses-1", at: NOW, marks: { a: "Present" }, base: { a: "Absent" } };
eq("already the server's mark (saved elsewhere, base changed): dropped, nothing to show", D.restoreDraft(d2, server, all).restored, []);

// ---------------------------------------------------------------- 4. storage
console.log("4. storage: kept per user, removed, the first version dropped, and blocked storage never throws");
const mem = () => {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
  };
};
const s = mem();
D.writeDraft(s, U, "ses-1", d1);
eq("written under the user's key", [...s.m.keys()], ["hec-register-draft:v2:user-a:ses-1"]);
eq("read back", D.readDraft(s, U, "ses-1", NOW), d1);
// A shared classroom tab: the next teacher signs in on it.
eq("the next teacher on the tab does not see it", D.readDraft(s, "user-b", "ses-1", NOW), null);
eq("nobody signed in does not see it", D.readDraft(s, null, "ses-1", NOW), null);
s.m.set(D.draftKey("user-b", "ses-1"), raw);
eq("a draft of user A copied under user B's key is still not B's", D.readDraft(s, "user-b", "ses-1", NOW), null);
s.m.delete(D.draftKey("user-b", "ses-1"));
D.writeDraft(s, "user-b", "ses-1", d1);
eq("a draft written for another user is never kept under this one", s.m.has(D.draftKey("user-b", "ses-1")), false);
D.writeDraft(s, null, "ses-1", d1);
eq("nobody signed in writes nothing", s.m.size, 1);
D.writeDraft(s, "user-b", "ses-1", null);
eq("another user's removal leaves this user's draft", D.readDraft(s, U, "ses-1", NOW), d1);
D.writeDraft(s, U, "ses-1", null);
eq("null removes it", s.m.size, 0);
s.m.set("hec-register-draft:v1:ses-1", JSON.stringify({ v: 1, sessionId: "ses-1", at: NOW, marks: { a: "Absent" }, base: { a: "Present" } }));
s.m.set("hec-register-draft:v1:ses-2", "{}");
s.m.set("hec-register-draft:v2:user-a:ses-3", "{}");
s.m.set("other-key", "x");
eq("the first version's drafts are dropped, nothing else", [D.dropLegacyDrafts(s), [...s.m.keys()]], [2, ["hec-register-draft:v2:user-a:ses-3", "other-key"]]);
eq("a storage without key() drops nothing and never throws", D.dropLegacyDrafts({ getItem: () => null, setItem() {}, removeItem() {} }), 0);
const blocked = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("QuotaExceeded"); }, removeItem: () => { throw new Error("SecurityError"); }, get length() { throw new Error("SecurityError"); }, key: () => { throw new Error("SecurityError"); } };
let threw = false;
try { D.writeDraft(blocked, U, "ses-1", d1); D.writeDraft(blocked, U, "ses-1", null); D.dropLegacyDrafts(blocked); } catch { threw = true; }
ok("blocked storage: writing and dropping never throw", !threw);
eq("blocked storage reads as none", D.readDraft(blocked, U, "ses-1", NOW), null);
eq("no storage at all reads as none", D.readDraft(null, U, "ses-1", NOW), null);
eq("outside a browser there is no session store", D.sessionStore(), null);
// The draft holds ids and mark words only, never a child's name.
ok("a kept draft holds no name", !/full_name|Nguy|Trần/.test(JSON.stringify(d1)));

// ---------------------------------------------------------------- 5. this tab's outcomes
console.log("5. save outcomes and kept-mark counts notify their listeners; a change that shows nothing new does not");
let heard = 0;
const off = D.subscribeRegister(() => { heard += 1; });
const v0 = D.registerVersion();
D.setOutcome("ses-1", { kind: "saving", since: NOW });
eq("saving recorded", D.getOutcome("ses-1"), { kind: "saving", since: NOW });
D.setOutcome("ses-1", { kind: "saved", at: NOW + 1000, heldRefused: false });
ok("every outcome is heard and moves the version", heard === 2 && D.registerVersion() === v0 + 2, `heard ${heard}`);
// R5 Minor 6: the rows show the number of kept marks, so only a change of that number is heard.
const t = Date.now();
const s5 = mem();
D.writeDraft(s5, U, "ses-5", D.makeDraft(U, "ses-5", { a: "Absent" }, server, t));
ok("a first kept mark is heard", heard === 3, `heard ${heard}`);
D.writeDraft(s5, U, "ses-5", D.makeDraft(U, "ses-5", { a: "Excused" }, server, t));
ok("the same child's mark changed again (still one kept): not heard", heard === 3, `heard ${heard}`);
D.writeDraft(s5, U, "ses-5", D.makeDraft(U, "ses-5", { a: "Excused", b: "Absent" }, server, t));
ok("a second child changed (two kept): heard", heard === 4, `heard ${heard}`);
D.writeDraft(s5, U, "ses-5", null);
ok("the kept marks cleared: heard", heard === 5, `heard ${heard}`);
D.writeDraft(s5, U, "ses-5", null);
ok("clearing what is already clear: not heard", heard === 5, `heard ${heard}`);
off();
D.setOutcome("ses-1", null);
ok("an unsubscribed listener hears nothing more", heard === 5);
eq("cleared", D.getOutcome("ses-1"), null);
// C4 (R6 Minor 12): the last save's outcome is the signed-in person's. A person arriving keeps what is there
// (the session loads after the page); a person leaving or replaced by another loses it.
D.setOutcome("ses-o", { kind: "saved", at: NOW, heldRefused: false });
D.bindOutcomesTo(null);
D.bindOutcomesTo("teacher-a");
ok("a person arriving keeps the outcome already there", D.getOutcome("ses-o") !== null);
D.bindOutcomesTo("teacher-b");
eq("another teacher on the same tab does not read it", D.getOutcome("ses-o"), null);
D.setOutcome("ses-o", { kind: "saved", at: NOW, heldRefused: false });
D.bindOutcomesTo(null);
eq("signing out clears it", D.getOutcome("ses-o"), null);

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
  /if \(!students\) return;[\s\S]{0,400}readDraft\([\s\S]{0,700}restoreDraft\(draft, server, \(id, mark\) => !\(proof\.locked\(id\) && statusIsLockedOut\(mark\)\)\)/.test(drawer));
ok("the kept copy is cleared only after the server answered (after the error check)",
  /if \(error\) throw await saveError\(error, await functionRefusalText\(error, "Failed to save attendance"\)\);\s*\/\/[^\n]*\n[^\n]*\n\s*writeDraft\(sessionStore\(\), userId, session\.id, makeDraft\(userId, session\.id, /.test(drawer));

// ---------------------------------------------------------------- 8. C2 TCH: whose draft, first focus, search, one confirmation
console.log("8. C2 TCH: the draft is the signed-in person's; the first focus is a mark; the search; one confirmation");
ok("every draft call in the sheet names the signed-in user",
  (drawer.match(/(?:readDraft|writeDraft)\(/g) || []).length === (drawer.match(/(?:readDraft\([a-zA-Z()]+, userId, |writeDraft\([a-zA-Z()]+, userId, )/g) || []).length
  && /const userId: string \| null = user\?\.id \?\? null;/.test(drawer));
const notesSrc = src("src/components/teacher/day/RegisterNote.tsx");
ok("the rows' notes read only the signed-in user's drafts", /readDraft\(store, userId, id, now\)/.test(notesSrc) && /const \{ user \} = useAuth\(\);/.test(notesSrc));
ok("the first version's drafts are dropped where drafts are read", /dropLegacyDrafts\(sessionStore\(\)\)/.test(drawer) && /dropLegacyDrafts\(sessionStore\(\)\)/.test(notesSrc));
ok("opening the register never focuses the search (R5 Major 1): its own first focus, prevented default",
  /onOpenAutoFocus=\{onOpenAutoFocus\}/.test(drawer) && /const onOpenAutoFocus = \(e: Event\) => \{\s*e\.preventDefault\(\);/.test(drawer)
  && /\[data-register-chip\]\[tabindex="0"\]/.test(drawer) && !/autoFocus/.test(drawer.replace(/onOpenAutoFocus/g, "")));
ok("the search exists only over a list that loaded with children (R5 Minor 12)",
  /const listReady = !studentsLoading && !studentsFailed && !!students && students\.length > 0;/.test(drawer) && /\{listReady && \(\s*<div id="register-search"/.test(drawer));
ok("the register search folds accents (R5 Minor 4)", /foldForSearch\(query\)/.test(drawer) && /nameMatchesSearch\(s\.full_name/.test(drawer) && !/toLowerCase\(\)\.includes\(searchQuery/.test(drawer));
// C4 N3: a save that took every mark is confirmed after the server answered, by the row where the page has one
// (the attendance page passes confirm="row"), else by one toast naming the lesson. Warnings stay.
ok("a save that took everything says 'Register saved' with the lesson, only in onSuccess, unless the page's row says it (C4 N3)",
  /if \(kept\) toast\.warning\(kept\);[\s\S]{0,200}?else if \(!heldRefusedRef\.current && \(confirm === "toast" \|\| !mountedRef\.current\)\) \{/.test(drawer)
  && (drawer.match(/toast\.success\(lesson \? `Register saved/g) || []).length === 1 && /if \(notHeld\) toast\.warning\(notHeld\);/.test(drawer)
  && /confirm = "toast"/.test(drawer));
ok("the attendance page, whose rows say 'Saved at', is the one place that passes confirm=\"row\"",
  /<AttendanceDrawer session=\{open\} onClose=\{onDrawerClose\} confirm="row" \/>/.test(src("src/pages/TeacherAttendance.tsx"))
  && !/confirm="row"/.test(src("src/components/classroom-tools/AttendanceTool.tsx")));
ok("a sheet closed while saving still says the save went through, whatever the page", /confirm === "toast" \|\| !mountedRef\.current/.test(drawer));
ok("no 'Register saved' toast beside the refused-Held warning, which already says the register was saved (C4 lead)", /else if \(!heldRefusedRef\.current && /.test(drawer));
// R6-TEACHER Major 1: a register save is a repeated task: no Seal (a 700 ms celebration) after it, ever.
ok("no Seal after a register save (the row's Saved at or the toast confirms it)",
  !/showSeal\(/.test(drawer.replace(/import \{ showSeal \}[^\n]*\n/, "")));
ok("'Saved' only in the mutation's onSuccess", /onSuccess: \(kept\) => \{\s*\/\/[^\n]*\n\s*setOutcome\(session\.id, \{ kind: "saved"/.test(drawer) && (drawer.match(/kind: "saved"/g) || []).length === 1);

// ---------------------------------------------------------------- 9. C7 TCH (R10 N1, N4): a failure said once, by whom
console.log("9. C7 TCH: a failed save is said once while the sheet is open, and 'the server said' only for its words");
// N1: the save mutation's onError. While the sheet is open its footer says the failure (badge, sentence, the
// role="alert" line, Try again); a toast there lay on Try again and said it twice. Only a sheet closed while the save
// was on its way gets a toast, the success path's rule.
const saveBlock = drawer.slice(drawer.indexOf("const saveAllMutation = useMutation({"), drawer.indexOf("const swapTeacherMutation = useMutation({"));
const onErrorBlock = saveBlock.slice(saveBlock.indexOf("onError: (error: any) => {"));
ok("the save's onError is found", saveBlock.length > 0 && onErrorBlock.length > 0 && saveBlock.includes("mark-attendance"));
ok("while the sheet is open a failed save makes no toast: the one toast.error sits under `if (!mountedRef.current)`",
  (onErrorBlock.match(/toast\.(error|warning|success|message)\(/g) || []).length === 1
  && /if \(!mountedRef\.current\) \{\s*const lesson = toastLesson\(\);\s*toast\.error\(/.test(onErrorBlock));
ok("the failure is still recorded for the rows and the footer before anything else", /onError: \(error: any\) => \{\s*const message: string = [^\n]*\n\s*setOutcome\(session\.id, \{ kind: "failed", at: Date\.now\(\), message, fromServer: error\?\.fromServer === true \}\);/.test(onErrorBlock));
ok("the footer's alert is the one sentence, worded by failureLine", /<p role="alert"[^>]*>[\s\S]{0,200}\{failureLine\(failure, schoolHm\)\}/.test(drawer)
  && (drawer.match(/role="alert"/g) || []).length === 1);
ok("when the read after a failed save fails too (the Save bar goes with the list), the read's error says the save's failure, and Try again takes the focus",
  /const saveFailedNow = !saving && saveAllMutation\.isError && outcome\?\.kind === "failed" \? outcome : null;/.test(drawer)
  && /\{saveFailedNow \? \([\s\S]{0,400}title="Not saved, and the register could not be read again"\s*body=\{`\$\{failureLine\(saveFailedNow, schoolHm\)\}/.test(drawer)
  && /const lost = !active \|\| active === document\.body \|\| active === failRef\.current\?\.closest\('\[role="dialog"\]'\);/.test(drawer));
ok("no 'the server said' is written in the sheet itself (comments aside)", !/the server said/.test(drawer.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")));
ok("the closed-sheet toast names the lesson as the success toast does (one helper, the no-break space kept)",
  /const toastLesson = \(\): string => \{[\s\S]{0,200}`\$\{at\} lesson`/.test(drawer) && (drawer.match(/toastLesson\(\)/g) || []).length === 2);
// N4: whose words. functionRefusalText returns the function's own `error` / `message` as sent, or the app's sentence.
const proofBody = { code: "attendance_proof", children: [{ student_id: "a" }], error: "ATTENDANCE_PROOF: kid a" };
eq("the function's own sentence: 'the server said'", W.saveFailureOf("Lesson is in a closed payroll month.", { error: "Lesson is in a closed payroll month." }, "FunctionsHttpError"), { message: "Lesson is in a closed payroll month.", fromServer: true });
eq("its `message` when it sent no `error`", W.saveFailureOf("Try again later", { message: "Try again later" }, "FunctionsHttpError").fromServer, true);
eq("a refusal the app words from a code is the app's", W.saveFailureOf("Minh Anh has points from this lesson, so ...", proofBody, "FunctionsHttpError").fromServer, false);
eq("an answer with no sentence: the app's fallback, not the server's", W.saveFailureOf("Failed to save attendance", { ok: false }, "FunctionsHttpError"), { message: "Failed to save attendance", fromServer: false });
eq("no answer at all (a dropped connection): said as such", W.saveFailureOf("Failed to save attendance", null, "FunctionsFetchError"), { message: W.NO_ANSWER_SENTENCE, fromServer: false });
eq("a check made in the browser before sending is the app's", W.saveFailureOf("Cancelled lessons must remain Excused", null, "Error"), { message: "Cancelled lessons must remain Excused", fromServer: false });
eq("a blank server sentence is never 'the server said'", W.saveFailureOf("", { error: "" }, "FunctionsHttpError").fromServer, false);
eq("the line for the server's words", W.failureLine({ at: NOW, message: "Lesson is in a closed payroll month.", fromServer: true }, hm), "At 10:00 the server said: Lesson is in a closed payroll month.");
eq("the line for the app's words (the rows' wording)", W.failureLine({ at: NOW, message: W.NO_ANSWER_SENTENCE, fromServer: false }, hm), "At 10:00 the save did not go through: No answer came back from the server. Check the connection.");
eq("an outcome from before C7 (no fromServer) never claims the server", W.failureLine({ at: NOW, message: "Failed to save attendance." }, hm), "At 10:00 the save did not go through: Failed to save attendance.");
// R7's carry-over (R10 "Register focus after a ?session= sheet"): focus goes back to the lesson's row, never left on body.
const attendancePage = src("src/pages/TeacherAttendance.tsx");
const registerList = src("src/components/teacher/day/TodayRegisterList.tsx");
ok("every register row says which lesson it is for focus to return to", (registerList.match(/data-register-row=\{lesson\.id\}/g) || []).length === 2);
ok("closing the attendance page's register focuses that row only when focus fell to the body (a row-opened sheet already returns it)",
  /const closedId = open\?\.id \?\? null;/.test(attendancePage) && /if \(active && active !== document\.body\) return;/.test(attendancePage)
  && /el\.dataset\.registerRow === closedId/.test(attendancePage));
const rowNote = note({ kind: "failed", at: NOW, message: W.NO_ANSWER_SENTENCE, fromServer: false }, 2);
ok("the row's note says the same failure in its own words, never 'the server said'", rowNote?.kind === "failed" && !/server said/.test(rowNote.sentence) && /did not go through: No answer came back/.test(rowNote.sentence));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
