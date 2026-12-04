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
ok("the failure is still recorded for the rows and the footer before anything else", /onError: \(error: any\) => \{\s*const message: string = [^\n]*\n\s*setOutcome\(session\.id, \{ kind: "failed", at: Date\.now\(\), message, fromServer: error\?\.fromServer === true, refused: error\?\.refused === true, sent: sentRef\.current\?\.entries \}\);/.test(onErrorBlock));
ok("the footer's alert is the one sentence, worded by failureLine", /<p role="alert"[^>]*>[\s\S]{0,200}\{failureSentence\}/.test(drawer)
  && /const failureSentence = failure \? failureLine\(failure, schoolHm, \{ connectionSaid: rereadNote !== null && readNoAnswer \}\) : null;/.test(drawer)
  && (drawer.match(/role="alert"/g) || []).length === 1);
// C7's "when the read after a failed save fails too, the list and the Save bar go" was R11's Major N1: section 10 holds
// the opposite now (the rows, the marks, the search and the Save bar stay, with one note above them).
ok("a failed read still moves a lost focus to the one action: the error's Try again with no rows, the Save bar's button with rows",
  /const lost = !active \|\| active === document\.body \|\| active === titleRef\.current\?\.closest\('\[role="dialog"\]'\);/.test(drawer)
  && /if \(studentsFailed\) \{\s*if \(active === titleRef\.current \|\| lost\) failRef\.current\?\.querySelector<HTMLElement>\("button"\)\?\.focus\(\);\s*\} else if \(lost\) \{\s*saveRef\.current\?\.focus\(\);/.test(drawer));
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

// ---------------------------------------------------------------- 10. C8 TCH (R11 N1, N4, N5): a dropped connection
console.log("10. C8 TCH: a failed re-read keeps the rows, the marks, the search and the Save bar, with one note above them");
// R11 N1: on a classroom Wi-Fi with no internet the save fails AND the register's read after it fails. react-query's
// isError is then true with the earlier rows still held, and C7 replaced every mark and the Save bar with an error that
// never said the marks were kept and named "Save the register" while the button read "Try again".
// (a) The words, pure.
const NO_ANSWER_READ = { message: "TypeError: Failed to fetch", details: "", hint: "", code: "" };
eq("a read that got no answer is the connection (Chrome, Firefox, Safari, and a function call)", [
  W.readGotNoAnswer(NO_ANSWER_READ),
  W.readGotNoAnswer({ message: "TypeError: NetworkError when attempting to fetch resource.", code: "" }),
  W.readGotNoAnswer({ message: "TypeError: Load failed", code: "" }),
  W.readGotNoAnswer({ name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} }),
], [true, true, true, true]);
eq("an answer with a code is never said to be the connection; nor is nothing", [
  W.readGotNoAnswer({ message: "permission denied for table enrollments", code: "42501" }),
  W.readGotNoAnswer({ message: "Failed to fetch", code: "PGRST301" }),
  W.readGotNoAnswer(null),
  W.readGotNoAnswer("TypeError: Failed to fetch"),
], [false, false, false, false]);
const CONN = "The connection is down: the register could not be read again.";
eq("after a failed save with no connection: the connection, the marks kept on this device, and Try again by its label",
  W.rereadFailedNote({ noAnswer: true, changed: 2, toSend: true, button: "Try again" }),
  `${CONN} Your 2 changed marks are kept on this device. Once the connection is back, Try again sends them.`);
eq("one changed mark, before any save: the button is named as it reads then",
  W.rereadFailedNote({ noAnswer: true, changed: 1, toSend: true, button: "Save the register" }),
  `${CONN} Your changed mark is kept on this device. Once the connection is back, Save the register sends them.`);
eq("a failed save of unchanged marks: they are still here (nothing is kept, so 'kept' is not said)",
  W.rereadFailedNote({ noAnswer: true, changed: 0, toSend: true, button: "Try again" }),
  `${CONN} Your marks are still here. Once the connection is back, Try again sends them.`);
eq("a read refused with a code: never 'the connection'",
  W.rereadFailedNote({ noAnswer: false, changed: 2, toSend: true, button: "Try again" }),
  "The register could not be read again. Your 2 changed marks are kept on this device. Try again sends them.");
eq("nothing to send: the marks on screen are the last read's",
  W.rereadFailedNote({ noAnswer: true, changed: 0, toSend: false, button: "Save the register" }),
  `${CONN} The marks shown are the ones it held when it was last read.`);
eq("no button named when none is given", W.rereadFailedNote({ noAnswer: true, changed: 2, toSend: true, button: null }), `${CONN} Your 2 changed marks are kept on this device.`);
eq("a first read that failed, nothing kept: as before",
  W.firstReadFailedText({ noAnswer: false, kept: 0, failedLine: null }),
  { title: "The register could not be loaded", body: "Nothing was changed. Try again before marking." });
eq("...with no answer: the connection is said first", W.firstReadFailedText({ noAnswer: true, kept: 0, failedLine: null }).body,
  "No answer came back from the server. Check the connection. Nothing was changed. Try again before marking.");
const savedLine = W.failureLine({ at: NOW, message: W.NO_ANSWER_SENTENCE, fromServer: false }, hm);
eq("marks kept on this device after a failed save: the save's line, then that they are kept and come back when read",
  W.firstReadFailedText({ noAnswer: true, kept: 2, failedLine: savedLine }).body,
  `${savedLine} Your 2 changed marks are kept on this device. Try again reads the register; your marks come back on it, ready to send.`);
ok("no sentence of the first-read error names a button the sheet does not show then ('Save the register' is not on screen)",
  [[false, 0, null], [true, 0, null], [true, 2, savedLine], [false, 1, null]].every(([n, k, l]) => !/Save the register/.test(W.firstReadFailedText({ noAnswer: n, kept: k, failedLine: l }).body)));

// (b) The sheet's source: which failure hides what.
const jsxAt = drawer.indexOf("  return (\n    <Sheet") >= 0 ? drawer.indexOf("  return (\n    <Sheet") : drawer.indexOf("  return (\r\n    <Sheet");
const sheetJsx = drawer.slice(jsxAt);
ok("the full-sheet error is only for a read with NO rows; a failed re-read with rows held is its own state",
  /const studentsFailed = studentsReadFailed && !students;/.test(drawer) && /const rereadFailed = studentsReadFailed && !!students;/.test(drawer)
  && /isError: studentsReadFailed,/.test(drawer));
ok("the rows, the search and the Save bar are hidden only by the no-rows failure, never by any failed read",
  jsxAt > 0 && !/studentsReadFailed/.test(sheetJsx)
  && /\{!studentsFailed && filteredStudents\?\.map\(/.test(sheetJsx) && /\{canEdit && !studentsLoading && !studentsFailed && \(/.test(sheetJsx)
  && /const listReady = !studentsLoading && !studentsFailed && !!students && students\.length > 0;/.test(drawer));
ok("one note above the list, in an always-present polite live region, worded by rereadFailedNote",
  /<div role="status" data-register-reread-failed=\{rereadNote \? "" : undefined\}>/.test(sheetJsx)
  && sheetJsx.indexOf("data-register-reread-failed") < sheetJsx.indexOf('id="register-search"')
  && (drawer.match(/rereadFailedNote\(/g) || []).length === 1);
ok("the note names the Save bar's button by the label it shows (one value for both), and keeps it while Try again is sending",
  /const sendLabel = failure \? "Try again" : "Save the register";/.test(drawer) && /\{saving \? "Saving…" : sendLabel\}/.test(sheetJsx)
  && /if \(!saving\) restingSendLabel\.current = sendLabel;/.test(drawer) && /button: restingRefused\.current \? null : restingSendLabel\.current,/.test(drawer));
ok("C7's full-sheet 'Not saved, and the register could not be read again' (and its 'then Save the register') is gone",
  !/saveFailedNow/.test(drawer) && !/then Save the register sends your marks again/.test(drawer) && !/could not be read again"/.test(drawer));
ok("the footer does not say the kept marks a second time while the note is up",
  /\{!\(failure && rereadFailed\) && \(\s*<p/.test(sheetJsx)
  // C11 (R14 N5): the kept count's condition is one constant, read inside a refusal's sentence and after any other.
  && /const keptClause = unsavedCount > 0 && !saving && restoredCount > 0 && !rereadFailed;/.test(drawer) && /\{keptClause && !refusal && /.test(sheetJsx));
ok("R11 N5: 'Discard changes' is its own line after the sentence, never inside it (R12 N6: it asks first)",
  /\{unsavedCount > 0 && !saving && \(\s*<div className="flex pb-2 sm:pb-0">\s*<TextLink\s+onClick=\{\(\) => askDiscard\(unsavedCount\)\}/.test(sheetJsx)
  && !/<p[^>]*>(?:(?!<\/p>)[\s\S])*<TextLink[^>]*askDiscard/.test(sheetJsx));
ok("R11 N4: the three header cards start at their top from sm (titles on one line), the icon on the title's line",
  (sheetJsx.match(/sm:w-full sm:flex-1 sm:items-start sm:gap-2 sm:px-3 sm:justify-start/g) || []).length === 3
  && (sheetJsx.match(/className="h-5 w-5 shrink-0 sm:mt-0\.5" aria-hidden/g) || []).length === 3);
const capture = src("preview/visual-ux/screens/c7tch.ts");
ok("the capture's &fail=network drops the connection: the save AND the reads after it get no answer (&read=ok: the blip)",
  /const DROPPED_READS = \["enrollments", "attendance", "rpc:attendance_proof_for_session"\];/.test(capture)
  && /return \(\) => \{\s*dropTheConnection\(\);\s*return \{ rawError: \{ name: "FunctionsFetchError"/.test(capture)
  && /if \(param\("read"\) === "ok"\) return;/.test(capture) && /import "\.\/c8tch-pointer";/.test(capture));
ok("nothing about the save moved: still one mark-attendance call, the proof lock in the restore, Save disabled while saving",
  (drawer.match(/invoke\("mark-attendance"/g) || []).length === 1 && /disabled=\{saving\}/.test(drawer)
  && /restoreDraft\(draft, server, \(id, mark\) => !\(proof\.locked\(id\) && statusIsLockedOut\(mark\)\)\)/.test(drawer));

// ---------------------------------------------------------------- 11. C9 TCH (R12 N3, N4, N5, N6)
console.log("11. C9 TCH: Discard asks first; a saved, unchanged register's Save is an outline; the connection said once; the header");
// N5, the words: with the note saying the connection, a save that got no answer keeps only the time and the fact.
eq("N5: no answer, the note says the connection: the time and the fact only",
  W.failureLine({ at: NOW, message: W.NO_ANSWER_SENTENCE, fromServer: false }, hm, { connectionSaid: true }), "At 10:00 the save did not go through.");
eq("N5: ...the same failure without the note (a blip): the cause is said here, as before",
  W.failureLine({ at: NOW, message: W.NO_ANSWER_SENTENCE, fromServer: false }, hm, { connectionSaid: false }),
  "At 10:00 the save did not go through: No answer came back from the server. Check the connection.");
eq("N5: the server's own words are never dropped, whatever the note says",
  W.failureLine({ at: NOW, message: "Lesson is in a closed payroll month.", fromServer: true }, hm, { connectionSaid: true }), "At 10:00 the server said: Lesson is in a closed payroll month.");
eq("N5: nor a refusal the app words (it is not the connection)",
  W.failureLine({ at: NOW, message: "Minh Anh has points from this lesson", fromServer: false }, hm, { connectionSaid: true }), "At 10:00 the save did not go through: Minh Anh has points from this lesson.");
// N6, the words: the question names the count, the action names it again, Keep is said as what it keeps.
eq("N6: two changes", W.discardQuestion(2), {
  title: "Discard your 2 changes?",
  body: "The 2 marks you changed go back to the ones the register holds, and the copy kept on this device is removed. This cannot be undone.",
  discard: "Discard 2 changes",
  keep: "Keep my changes",
});
eq("N6: one change, in the singular", [W.discardQuestion(1).title, W.discardQuestion(1).discard, /The mark you changed goes back to the one/.test(W.discardQuestion(1).body)], ["Discard your change?", "Discard 1 change", true]);
// The sheet's source.
ok("N6: the Save bar's link only asks; discardChanges runs only from the question's Discard button",
  /onClick=\{\(\) => askDiscard\(unsavedCount\)\}/.test(sheetJsx) && !/onClick=\{discardChanges\}/.test(drawer)
  && /const confirmDiscardNow = \(\) => \{\s*discardedRef\.current = true;\s*discardChanges\(\);/.test(drawer)
  && /<Button type="button" variant="destructive-quiet" onClick=\{confirmDiscardNow\}>/.test(sheetJsx));
ok("N6: the link is quieter than a link that leads somewhere (soft ink, underlined), and 16 px clear of the button on a phone",
  /className="text-hec-ink-soft underline decoration-hec-line-strong hover:text-hec-ink"/.test(sheetJsx) && /<div className="flex pb-2 sm:pb-0">/.test(sheetJsx)
  && /<div className="flex flex-col gap-2 sm:flex-row/.test(sheetJsx));
ok("N6: 'Keep my changes' takes the first focus; after a discard the focus goes back to the first child's mark, never Save",
  /keepChangesRef\.current\?\.focus\(\);/.test(sheetJsx)
  && /onCloseAutoFocus=\{\(e\) => \{\s*if \(!discardedRef\.current\) return;\s*discardedRef\.current = false;\s*e\.preventDefault\(\);[\s\S]{0,400}?\(firstMark\(\) \?\? titleRef\.current\)\?\.focus\(\);/.test(sheetJsx));
ok("N4: Save is an outline exactly when the lesson is held, nothing changed, nothing failed and it has started",
  /const nothingToSend = registerSaved && unsavedCount === 0 && !failure && !isFutureSession;/.test(drawer)
  && /variant=\{nothingToSend \|\| refusedAsSent \? "outline" : "default"\}/.test(sheetJsx) && /disabled=\{saving\}/.test(sheetJsx));
ok("N3: one separator at every width, and the date and the lesson's time in one unbreakable span",
  !/ • /.test(sheetJsx.slice(0, sheetJsx.indexOf("</SheetDescription>"))) && /<span className="whitespace-nowrap" data-register-when="">/.test(sheetJsx)
  && /\{session\.start_time \? ` · \$\{session\.start_time\.slice\(0, 5\)\}` : ""\}/.test(sheetJsx)
  && /\$\{session\.class_name \|\| session\.classes\?\.name \|\| "Session"\}\\u00A0·/.test(sheetJsx));

// ---------------------------------------------------------------- 12. C10 TCH (R13 N2, N3)
console.log("12. C10 TCH: a refusal's own next step leads; the discard question's open state follows it");
// N2, the words: a refusal is the server's decision (a 4xx but 401 / 408 / 429), never no answer, a 5xx or a browser check.
eq("N2: which answers are refusals", [400, 403, 404, 409, 422].map(W.refusedByServer), [true, true, true, true, true]);
eq("N2: ...and which are not (sign-in ran out, timed out, too many, a fault, no answer, not a status)",
  [401, 408, 429, 500, 503, 302, undefined, null, "403", 403.5].map(W.refusedByServer), [false, false, false, false, false, false, false, false, false, false]);
eq("N2: the Save bar's sentence after a refusal promises no retry", [W.REFUSED_SENTENCE, /try again/i.test(W.REFUSED_SENTENCE)],
  ["The server did not take these marks. They are still here; why is below.", false]);
const refusedNote = note({ kind: "failed", at: NOW, message: "This lesson is more than a week old. Please ask an administrator to change it.", fromServer: true, refused: true }, 2);
eq("N2: the attendance page's row after a refusal opens the register, and does not say 'try again'",
  [refusedNote?.word, refusedNote?.action, refusedNote?.sentence],
  ["Not saved", "Open the register", "The server did not take the save at 10:00: This lesson is more than a week old. Please ask an administrator to change it. Your marks are kept on this device."]);
ok("N2: ...while a fault (no answer, a 5xx) still opens to try again", note({ kind: "failed", at: NOW, message: W.NO_ANSWER_SENTENCE, fromServer: false }, 2)?.action === "Open and try again"
  && note({ kind: "failed", at: NOW, message: "x", fromServer: true, refused: false }, 1)?.action === "Open and try again" && !/try again/i.test(W.REGISTER_ACTIONS.open));
// N2, the sheet's source: the status is read from the function's answer; the refusal goes with the outcome.
ok("N2: saveError reads the answer's status into `refused`; nothing about the call or the batch moved",
  /refused: refusedByServer\(error\?\.context\?\.status\)/.test(drawer) && (drawer.match(/invoke\("mark-attendance"/g) || []).length === 1
  && /body: \{ sessionId: session\.id, batch \},/.test(drawer));
ok("N2: one alert element, placed above the button for a refusal and under it for a fault",
  /const failureAlert = failure && failureSentence \? \(\s*<p role="alert" className="flex items-start gap-2 text-pretty /.test(drawer)
  && /\{refusal && failureAlert\}/.test(sheetJsx) && /\{!refusal && failureAlert\}/.test(sheetJsx)
  && sheetJsx.indexOf("{refusal && failureAlert}") < sheetJsx.indexOf("askDiscard(unsavedCount)")
  && sheetJsx.indexOf("askDiscard(unsavedCount)") < sheetJsx.indexOf("ref={saveRef}") && sheetJsx.indexOf("ref={saveRef}") < sheetJsx.indexOf("{!refusal && failureAlert}"));
ok("N2: Try again is an outline while the marks on screen are the refused ones (kept with the outcome); a mark changed since fills it again",
  /const sentMarks = failure\?\.sent \?\? null;/.test(drawer)
  && /const changedSinceRefusal = refusal && !!sentMarks && Object\.keys\(attendance\)\.some\(\(id\) => attendance\[id\] !== sentMarks\[id\]\);/.test(drawer)
  && /const refusedAsSent = refusal && !changedSinceRefusal;/.test(drawer)
  && /data-register-send=\{nothingToSend \? "nothing" : refusedAsSent \? "refused" : "send"\}/.test(sheetJsx));
// N3, the sheet's source.
ok("N3: the discard question is open exactly while confirmDiscard is; an effect clears it when nothing is left to discard",
  /<Dialog\s+open=\{confirmDiscard\}\s+onOpenChange=/.test(sheetJsx) && !/open=\{confirmDiscard && unsavedCount > 0\}/.test(drawer)
  && /if \(!confirmDiscard \|\| unsavedCount > 0\) return;\s*discardedRef\.current = true;\s*setConfirmDiscard\(false\);/.test(drawer));
// ---------------------------------------------------------------- 13. C11 TCH (R14 N5)
console.log("13. C11 TCH: after a refusal 'why is below' points at the alert; a kept count never breaks from its noun");
const NB = "\u00a0";
eq("N5: no kept marks: the refusal's sentence as it was", W.refusedSentence(0), W.REFUSED_SENTENCE);
eq("N5: marks put back from earlier: their count inside the sentence, before 'why is below'",
  [W.refusedSentence(2), W.refusedSentence(1)],
  [`The server did not take these marks. They are still here, 2${NB}of them kept on this device from earlier; why is below.`,
    "The server did not take these marks. They are still here, one of them kept on this device from earlier; why is below."]);
ok("N5: every refusal sentence ends with its pointer, and promises no retry", [0, 1, 2, 7].every((n) => W.refusedSentence(n).endsWith("why is below.") && !/try again/i.test(W.refusedSentence(n))));
eq("N5: the kept count after any other sentence, its figure held to 'marks' by a no-break space",
  [W.keptFromEarlier(1), W.keptFromEarlier(2)], ["One mark was kept on this device from earlier.", `2${NB}marks were kept on this device from earlier.`]);
ok("N5: the footer says the kept count inside a refusal's sentence and after any other, never both",
  /const keptClause = unsavedCount > 0 && !saving && restoredCount > 0 && !rereadFailed;/.test(drawer)
  && /refusal \? refusedSentence\(keptClause \? restoredCount : 0\)/.test(sheetJsx)
  && /\{keptClause && !refusal && <span>\{` \$\{keptFromEarlier\(restoredCount\)\}`\}<\/span>\}/.test(sheetJsx)
  && !/marks were` kept on this device from earlier/.test(drawer) && !/REFUSED_SENTENCE/.test(drawer));


// (c) The sheet itself, rendered (jsdom), over a fake client whose connection the test drops: the save AND the reads
// after it get no answer. Checked on the DOM, not the source: the rows, the marks, the search and the Save bar stay.
{
  const { JSDOM } = await import("jsdom");
  const { build } = await import("esbuild");
  const { createRequire } = await import("node:module");
  const requireHere = createRequire(import.meta.url);
  const dom = new JSDOM('<!doctype html><html><body><main id="app"></main></body></html>', { url: "http://localhost/teacher/attendance", pretendToBeVisual: true });
  const setGlobal = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  for (const name of ["window", "document", "localStorage", "sessionStorage", "HTMLElement", "HTMLInputElement", "HTMLButtonElement", "Node", "Element",
    "getComputedStyle", "DocumentFragment", "MutationObserver", "requestAnimationFrame", "cancelAnimationFrame", "Event", "CustomEvent", "UIEvent", "MouseEvent", "KeyboardEvent", "FocusEvent", "PointerEvent"]) {
    if (dom.window[name] !== undefined) setGlobal(name, dom.window[name]);
  }
  setGlobal("navigator", dom.window.navigator);
  dom.window.matchMedia = () => ({ matches: false, media: "", addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  class NoResize { observe() {} unobserve() {} disconnect() {} }
  dom.window.ResizeObserver = NoResize;
  setGlobal("ResizeObserver", NoResize);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // The sheet's own timers (the spoken mark, the 30 s clock) and react-query's answers land between this test's act()
  // ticks; React's "not wrapped in act" warning for them says nothing about the sheet. Every other console error stays.
  const consoleError = console.error;
  console.error = (...args) => {
    if (typeof args[0] === "string" && args[0].includes("not wrapped in act(")) return;
    consoleError(...args);
  };

  // The fake client: three children, today's marks all Present; the connection as the test sets it in globalThis.__c8net.
  const fakes = {
    "@/integrations/supabase/client": `
      const net = () => globalThis.__c8net;
      const noAnswer = () => ({ data: null, error: { message: "TypeError: Failed to fetch", details: "", hint: "", code: "" } });
      const KIDS = [["kid-1", "Nguyễn Hoàng Phương Thảo"], ["kid-2", "Trần Gia Bảo"], ["kid-3", "Lê Minh Châu"]];
      const rows = {
        enrollments: KIDS.map(([id, full_name]) => ({ student_id: id, start_date: "2026-01-05", end_date: null, students: { id, full_name } })),
        attendance: KIDS.map(([id]) => ({ student_id: id, status: "Present" })),
      };
      function from(table) {
        const q = {};
        for (const m of ["select", "eq", "lte", "gte", "or", "in", "order", "limit", "neq", "is"]) q[m] = () => q;
        for (const m of ["insert", "update", "upsert", "delete"]) q[m] = () => { throw new Error("unexpected write to " + table); };
        q.then = (ok, bad) => {
          const n = net(); n.reads += 1;
          // C10 (R13 N3): the marks the server holds can change between reads (n.held: { studentId: mark }).
          const data = table === "attendance" && n.held
            ? rows.attendance.map((a) => ({ ...a, status: n.held[a.student_id] ?? a.status }))
            : JSON.parse(JSON.stringify(rows[table] || []));
          return Promise.resolve(n.readsDown ? noAnswer() : { data, error: null }).then(ok, bad);
        };
        return q;
      }
      export const supabase = {
        from,
        rpc: () => Promise.resolve(net().readsDown ? noAnswer() : { data: [], error: null }),
        functions: {
          invoke: async (name, opts) => {
            const n = net(); n.saves.push({ name, body: opts && opts.body });
            if (n.saveDown) return { data: null, error: { name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} } };
            // C10 (R13 N2): the function answers 403 with its own sentence (a refusal), as supabase-js hands it over.
            if (n.saveRefused) return { data: null, error: { name: "FunctionsHttpError", message: "Edge Function returned a non-2xx status code",
              context: new Response(JSON.stringify({ error: n.saveRefused }), { status: 403, headers: { "Content-Type": "application/json" } }) } };
            return { data: { success: true, saved: ((opts && opts.body && opts.body.batch) || []).length, refused: [] }, error: null };
          },
        },
        auth: { getUser: async () => ({ data: { user: { id: "user-c8" } }, error: null }) },
        channel: () => { const ch = { on: () => ch, subscribe: () => ch }; return ch; },
        removeChannel: () => Promise.resolve("ok"),
      };
    `,
    "@/hooks/useAuth": `export const useAuth = () => ({ role: "teacher", user: { id: "user-c8" }, loading: false });`,
    "@/hooks/useIvory": `import { createContext } from "react"; export const IvoryContext = createContext(true); export const useIvory = () => true;`,
    // The register is open (its window is registerWindow's; not what this case is about).
    "@/components/teacher/day/registerWindow": `export const registerWindow = () => ({ isOpen: true, notYet: false }); export const opensAtLabel = () => "";`,
    "@/components/lessonReports/LessonPhotoCapture": "export default () => null;",
    "@/components/admin/ParticipationPoints": "export const ParticipationPoints = () => null;",
    "@/components/admin/session-guard/GuardDialog": "export const PayGuardDialog = () => null;",
    "../SessionActionsModal": "export const SessionActionsModal = () => null;",
  };
  const out = mkdtempSync(join(tmpdir(), "register-draft-c8-"));
  const bundle = join(out, "sheet.cjs");
  await build({
    absWorkingDir: repo, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: bundle, logLevel: "silent",
    define: { "import.meta.env": JSON.stringify({ DEV: false, PROD: true, MODE: "test" }) },
    stdin: { resolveDir: repo, loader: "ts", contents: `
      export { default as AttendanceDrawer } from "./src/components/admin/class/AttendanceDrawer";
      export { setOutcome, draftKey } from "./src/lib/registerDraft";
    ` },
    plugins: [{ name: "c8-register-fakes", setup(b) {
      b.onResolve({ filter: /^(@\/|\.\.\/SessionActionsModal$)/ }, ({ path }) => (path in fakes ? { path, namespace: "c8-fake" } : undefined));
      b.onLoad({ filter: /.*/, namespace: "c8-fake" }, ({ path }) => ({ contents: fakes[path], resolveDir: repo, loader: "tsx" }));
      b.onResolve({ filter: /^(?:[^.@/]|@[^/])/ }, ({ path }) => ({ path: requireHere.resolve(path), external: true }));
    } }],
  });
  const M = requireHere(bundle);
  const { act, createElement: h } = requireHere("react");
  const { createRoot } = requireHere("react-dom/client");
  const { MemoryRouter } = requireHere("react-router-dom");
  const { QueryClient, QueryClientProvider } = requireHere("@tanstack/react-query");

  const today = new Date().toISOString().slice(0, 10);
  const lesson = { id: "ses-c8", class_id: "cls-c8", class_name: "Sunflowers", date: today, start_time: "09:00:00", end_time: "10:30:00", status: "Scheduled" };
  const tick = (ms = 20) => act(() => new Promise((r) => setTimeout(r, ms)));
  const waitFor = async (cond, what, ms = 3000) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      if (cond()) return true;
      await tick();
    }
    ok(`(rendered) waited for ${what}`, false, "it never happened");
    return false;
  };
  const q$ = (sel) => Array.from(document.querySelectorAll(sel));
  const buttonText = (re) => q$("button").find((b) => re.test((b.textContent || "").trim()));
  const text = () => document.body.textContent || "";
  const rows = () => q$("[data-student-id]");
  const saveBar = () => buttonText(/^(Save the register|Try again|Saving…)$/);
  const mount = async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
    const closed = { n: 0 };
    await act(() => root.render(h(QueryClientProvider, { client }, h(MemoryRouter, null, h(M.AttendanceDrawer, { session: lesson, onClose: () => { closed.n += 1; } })))));
    return { root, client, closed, unmount: () => act(() => root.unmount()) };
  };

  // Case 1: the connection drops after the marks are made; Save; the save and the re-read get no answer.
  globalThis.__c8net = { readsDown: false, saveDown: false, reads: 0, saves: [] };
  window.sessionStorage.clear();
  const s1 = await mount();
  await waitFor(() => rows().length === 3, "the three children");
  const absent = (name) => q$('[role="radiogroup"]').find((g) => g.getAttribute("aria-label") === `${name}: mark`)?.querySelector('button[role="radio"]:nth-child(2)');
  await act(() => absent("Trần Gia Bảo").click());
  await act(() => q$('[role="radiogroup"]').find((g) => g.getAttribute("aria-label") === "Lê Minh Châu: mark").querySelector('button[role="radio"]:nth-child(3)').click());
  eq("(rendered) two marks changed, said under the two children", rows().filter((r) => /Changed/.test(r.textContent)).length, 2);
  globalThis.__c8net.readsDown = true;
  globalThis.__c8net.saveDown = true;
  const readsBefore = globalThis.__c8net.reads;
  await act(() => saveBar().click());
  await waitFor(() => !!document.querySelector("[data-register-reread-failed]") && globalThis.__c8net.reads > readsBefore, "the failed save's re-read to fail");
  ok("(rendered) the save was sent and got no answer", globalThis.__c8net.saves.length === 1 && globalThis.__c8net.saves[0].name === "mark-attendance");
  eq("(rendered) every child's row is still on screen", rows().length, 3);
  ok("(rendered) the marks made are still the marks shown (Absent, Excused), each said Changed",
    absent("Trần Gia Bảo")?.getAttribute("aria-checked") === "true"
    && q$('[role="radiogroup"]').find((g) => g.getAttribute("aria-label") === "Lê Minh Châu: mark").querySelector('button[role="radio"]:nth-child(3)').getAttribute("aria-checked") === "true"
    && rows().filter((r) => /Changed/.test(r.textContent)).length === 2);
  ok("(rendered) the search is still there", !!document.querySelector('#register-search input[type="search"]'));
  ok("(rendered) the Save bar is still there, its button reading Try again, enabled", saveBar()?.textContent.trim() === "Try again" && !saveBar().disabled);
  const note = document.querySelector("[data-register-reread-failed]");
  eq("(rendered) one note above the list says the connection, the kept marks, and Try again by its label", note?.textContent.trim(),
    "The connection is down: the register could not be read again. Your 2 changed marks are kept on this device. Once the connection is back, Try again sends them.");
  ok("(rendered) the note sits above the search and the rows", !!note && !!(note.compareDocumentPosition(document.querySelector("#register-search")) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING)
    && !!(note.compareDocumentPosition(rows()[0]) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING));
  ok("(rendered) said once: no full-sheet error, no second 'still here' in the footer, no 'Save the register' named",
    !/could not be loaded/.test(text()) && !/Your marks are still here/.test(text()) && !/Save the register/.test(text()));
  // R12 N5: the note above already says the connection: the alert keeps the time and the fact, and names no cause.
  ok("(rendered) the footer's alert is the save's own failure, the time and the fact only (the note says the connection)",
    q$('[role="alert"]').length === 1 && /^At \d{2}:\d{2} the save did not go through\.$/.test(q$('[role="alert"]')[0].textContent.trim()),
    q$('[role="alert"]').map((a) => a.textContent).join(" | "));
  eq("(rendered) the connection is said by one element on the sheet: the note",
    q$("p").filter((el) => !el.querySelector("p") && /connection/i.test(el.textContent || "")).length, 1);
  ok("(rendered) Discard changes stays reachable", !!buttonText(/^Discard changes$/));
  ok("(rendered) the two marks are kept on this device", D.draftCount(D.readDraft(window.sessionStorage, "user-c8", "ses-c8", Date.now())) === 2);
  // Try again while the connection is still down: the same note, the same marks.
  await act(() => saveBar().click());
  await waitFor(() => globalThis.__c8net.saves.length === 2 && saveBar()?.textContent.trim() === "Try again", "a second failed try");
  ok("(rendered) a second failed try keeps everything on screen and the note unchanged",
    rows().length === 3 && document.querySelector("[data-register-reread-failed]")?.textContent.trim() === note?.textContent.trim());
  // The connection is back: Try again sends the same marks, the server takes them, the sheet closes.
  globalThis.__c8net.readsDown = false;
  globalThis.__c8net.saveDown = false;
  await act(() => saveBar().click());
  await waitFor(() => s1.closed.n === 1, "the sheet to close after the save went through");
  const sent = globalThis.__c8net.saves[2]?.body?.batch ?? [];
  eq("(rendered) Try again sent the marks kept on screen", Object.fromEntries(sent.map((b) => [b.studentId, b.status])), { "kid-1": "Present", "kid-2": "Absent", "kid-3": "Excused" });
  eq("(rendered) the kept copy goes once the server took the marks", D.readDraft(window.sessionStorage, "user-c8", "ses-c8", Date.now()), null);
  await s1.unmount();

  // Case 2: only the save fails (a blip; the re-read answers): C7's footer, which R11 kept as good, is unchanged.
  globalThis.__c8net = { readsDown: false, saveDown: false, reads: 0, saves: [] };
  window.sessionStorage.clear();
  const s2 = await mount();
  await waitFor(() => rows().length === 3, "the three children again");
  await act(() => absent("Trần Gia Bảo").click());
  globalThis.__c8net.saveDown = true;
  await act(() => saveBar().click());
  await waitFor(() => saveBar()?.textContent.trim() === "Try again" && globalThis.__c8net.reads > 2, "the blip's failure");
  await tick(60);
  ok("(rendered) a blip: no note, the footer says the marks are still here, Try again, and the alert",
    !document.querySelector("[data-register-reread-failed]") && /Your marks are still here\. Try again sends them again\./.test(text())
    && q$('[role="alert"]').length === 1 && rows().length === 3);
  ok("(rendered) R12 N5: with no note above, the alert says the cause itself (said once, here)",
    /the save did not go through: No answer came back from the server\. Check the connection\.$/.test(q$('[role="alert"]')[0]?.textContent.trim() ?? ""));
  await s2.unmount();

  // Case 3: the register is opened while the connection is down and nothing was ever read: the full-sheet error says
  // the marks this device kept, and the save that did not go through; once it reads, they come back, ready to send.
  globalThis.__c8net = { readsDown: true, saveDown: true, reads: 0, saves: [] };
  window.sessionStorage.clear();
  window.sessionStorage.setItem(M.draftKey("user-c8", "ses-c8"), JSON.stringify({
    v: 2, userId: "user-c8", sessionId: "ses-c8", at: Date.now() - 60_000,
    marks: { "kid-2": "Absent", "kid-3": "Excused" }, base: { "kid-2": "Present", "kid-3": "Present" },
  }));
  M.setOutcome("ses-c8", { kind: "failed", at: Date.now() - 60_000, message: W.NO_ANSWER_SENTENCE, fromServer: false });
  const s3 = await mount();
  await waitFor(() => /The register could not be loaded/.test(text()), "the first read's error");
  ok("(rendered) no rows and no Save bar without a read", rows().length === 0 && !buttonText(/^(Save the register|Saving…)$/));
  ok("(rendered) the error says the save that did not go through and the two marks kept on this device",
    /the save did not go through: No answer came back from the server\. Check the connection\. Your 2 changed marks are kept on this device\. Try again reads the register; your marks come back on it, ready to send\./.test(text()));
  globalThis.__c8net.readsDown = false;
  await act(() => buttonText(/^Try again$/).click());
  await waitFor(() => rows().length === 3, "the rows after Try again");
  ok("(rendered) the kept marks came back on the list, and the Save bar's button reads Try again (the save failed before)",
    rows().filter((r) => /Changed/.test(r.textContent)).length === 2 && saveBar()?.textContent.trim() === "Try again");
  await s3.unmount();
  M.setOutcome("ses-c8", null);

  // Case 4 (C9 TCH, R12 N6): "Discard changes" asks first, naming the count; Keep keeps everything; Discard puts the
  // stored marks back and removes the kept copy, and nothing is sent.
  globalThis.__c8net = { readsDown: false, saveDown: false, reads: 0, saves: [] };
  window.sessionStorage.clear();
  const s4 = await mount();
  await waitFor(() => rows().length === 3, "the three children for the discard");
  await act(() => absent("Trần Gia Bảo").click());
  await act(() => absent("Lê Minh Châu").click());
  eq("(rendered) N6: two marks changed and kept on this device", [rows().filter((r) => /Changed/.test(r.textContent)).length, D.draftCount(D.readDraft(window.sessionStorage, "user-c8", "ses-c8", Date.now()))], [2, 2]);
  await act(() => buttonText(/^Discard changes$/).click());
  await tick(40);
  const question = () => document.querySelector("[data-register-discard-question]");
  ok("(rendered) N6: one tap does not discard: the question names the count", !!question()
    && /Discard your 2 changes\?/.test(question().textContent) && /This cannot be undone\./.test(question().textContent)
    && rows().filter((r) => /Changed/.test(r.textContent)).length === 2);
  eq("(rendered) N6: 'Keep my changes' has the focus", document.activeElement?.textContent.trim(), "Keep my changes");
  await act(() => document.activeElement.click());
  await tick(40);
  ok("(rendered) N6: Keep: the question goes, the marks and the kept copy stay",
    !question() && rows().filter((r) => /Changed/.test(r.textContent)).length === 2
    && D.draftCount(D.readDraft(window.sessionStorage, "user-c8", "ses-c8", Date.now())) === 2);
  await act(() => buttonText(/^Discard changes$/).click());
  await tick(40);
  await act(() => buttonText(/^Discard 2 changes$/).click());
  await tick(60);
  ok("(rendered) N6: Discard 2 changes: the stored marks are back, the kept copy is gone, nothing was sent",
    !question() && rows().filter((r) => /Changed/.test(r.textContent)).length === 0
    && D.readDraft(window.sessionStorage, "user-c8", "ses-c8", Date.now()) === null && globalThis.__c8net.saves.length === 0);
  ok("(rendered) N6: after the discard the focus is back on the first child's mark (not on Save)",
    document.activeElement?.hasAttribute("data-register-chip") && rows()[0]?.contains(document.activeElement) && document.activeElement !== saveBar(),
    document.activeElement?.outerHTML?.slice(0, 80));
  await s4.unmount();

  // Case 4b (C10 TCH, R13 N3): the question is open, then the register is read again and the server already holds the
  // marks on screen (a save that went through with its answer lost, or someone saved meanwhile): nothing is left to
  // discard, so the question closes, and its open state goes with it. The next mark tapped must not bring it back.
  globalThis.__c8net = { readsDown: false, saveDown: false, reads: 0, saves: [] };
  window.sessionStorage.clear();
  const s4b = await mount();
  await waitFor(() => rows().length === 3, "the three children for the re-read under the question");
  await act(() => absent("Trần Gia Bảo").click());
  await act(() => absent("Lê Minh Châu").click());
  await act(() => buttonText(/^Discard changes$/).click());
  await tick(40);
  ok("(rendered) R13 N3: the question is up, naming the 2 changes", !!question() && /Discard your 2 changes\?/.test(question().textContent));
  globalThis.__c8net.held = { "kid-2": "Absent", "kid-3": "Absent" };
  await act(() => s4b.client.invalidateQueries({ queryKey: ["session-students", "ses-c8"] }));
  await waitFor(() => rows().filter((r) => /Changed/.test(r.textContent)).length === 0, "the re-read to show the server holding the screen's marks");
  await tick(60);
  ok("(rendered) R13 N3: nothing left to discard: the question has closed by itself, nothing was discarded or sent",
    !question() && absent("Trần Gia Bảo")?.getAttribute("aria-checked") === "true" && globalThis.__c8net.saves.length === 0);
  ok("(rendered) R13 N3: the focus is on the first child's mark (the link that opened the question is gone)",
    document.activeElement?.hasAttribute("data-register-chip") && rows()[0]?.contains(document.activeElement),
    document.activeElement?.outerHTML?.slice(0, 80));
  await act(() => absent("Nguyễn Hoàng Phương Thảo").click());
  await tick(60);
  ok("(rendered) R13 N3: the next mark tapped is just a mark: one change, and no question opens unasked",
    !question() && rows().filter((r) => /Changed/.test(r.textContent)).length === 1 && !!buttonText(/^Discard changes$/));
  await act(() => buttonText(/^Discard changes$/).click());
  await tick(40);
  ok("(rendered) R13 N3: asked again on purpose, it opens, naming the one change", !!question() && /Discard your change\?/.test(question().textContent));
  await act(() => buttonText(/^Keep my changes$/).click());
  await tick(40);
  delete globalThis.__c8net.held;
  await s4b.unmount();

  // Case 5 (C9 TCH, R12 N3, N4): a held lesson reopened with nothing changed: Save is an outline; one change makes it
  // the filled primary again. The header keeps the date and the time together, with one separator.
  globalThis.__c8net = { readsDown: false, saveDown: false, reads: 0, saves: [] };
  window.sessionStorage.clear();
  const heldLesson = { ...lesson, status: "Held" };
  const host5 = document.createElement("div");
  document.body.appendChild(host5);
  const root5 = createRoot(host5);
  await act(() => root5.render(h(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }) },
    h(MemoryRouter, null, h(M.AttendanceDrawer, { session: heldLesson, onClose: () => {} })))));
  await waitFor(() => rows().length === 3, "the held lesson's children");
  ok("(rendered) N4: held and unchanged: 'Lesson held', and Save is drawn as an outline (nothing to send)",
    /Lesson held/.test(text()) && saveBar()?.getAttribute("data-register-send") === "nothing" && /border-hec-line-strong/.test(saveBar()?.className ?? "") && !/bg-hec-action/.test(saveBar()?.className ?? ""));
  await act(() => absent("Trần Gia Bảo").click());
  ok("(rendered) N4: one change: Save is the filled primary again", saveBar()?.getAttribute("data-register-send") === "send" && /bg-hec-action/.test(saveBar()?.className ?? ""));
  const when = document.querySelector("[data-register-when]");
  ok("(rendered) N3: the date and the lesson's time sit in one unbreakable span, with '·' and no '•'",
    !!when && /whitespace-nowrap/.test(when.className) && / · 09:00$/.test(when.textContent) && !/•/.test(when.parentElement?.textContent ?? "")
    && /^Sunflowers\u00A0· /.test(when.parentElement?.textContent ?? ""), when?.parentElement?.textContent);
  await act(() => root5.unmount());

  // Case 6 (C10 TCH, R13 N2): the server REFUSES the save (403, its own sentence and next step). Its words lead the Save
  // bar: above the link and the button; the sentence promises no retry; Try again is an outline while the marks are the
  // refused ones, and the filled primary again once a mark is changed.
  const REFUSAL = "This lesson is more than a week old. Please ask an administrator to change it.";
  globalThis.__c8net = { readsDown: false, saveDown: false, saveRefused: REFUSAL, reads: 0, saves: [] };
  window.sessionStorage.clear();
  M.setOutcome("ses-c8", null);
  const s6 = await mount();
  await waitFor(() => rows().length === 3, "the three children for the refusal");
  await act(() => absent("Trần Gia Bảo").click());
  await act(() => saveBar().click());
  await waitFor(() => saveBar()?.textContent.trim() === "Try again" && q$('[role="alert"]').length === 1, "the refusal's answer");
  await tick(60);
  const alert6 = q$('[role="alert"]')[0];
  eq("(rendered) R13 N2: the alert is the server's own words, in full, allowed to balance its lines",
    [alert6?.textContent.trim().replace(/^At \d{2}:\d{2} /, "At HH:MM "), /text-pretty/.test(alert6?.className ?? "")], [`At HH:MM the server said: ${REFUSAL}`, true]);
  ok("(rendered) R13 N2: no sentence promises that Try again sends the marks; the refusal's own sentence is said instead",
    !/Try again sends them again/.test(text()) && text().includes(W.REFUSED_SENTENCE));
  const before = (a, b) => !!a && !!b && !!(a.compareDocumentPosition(b) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  ok("(rendered) R13 N2: the server's next step comes before Discard changes and before Try again",
    before(alert6, buttonText(/^Discard changes$/)) && before(alert6, saveBar()));
  ok("(rendered) R13 N2: Try again is kept, as an outline (not the filled primary) while the marks are the refused ones",
    saveBar()?.getAttribute("data-register-send") === "refused" && !/bg-hec-action/.test(saveBar()?.className ?? "") && !saveBar().disabled);
  ok("(rendered) R13 N2: the marks and the kept copy stay; one save was sent",
    absent("Trần Gia Bảo")?.getAttribute("aria-checked") === "true" && D.draftCount(D.readDraft(window.sessionStorage, "user-c8", "ses-c8", Date.now())) === 1
    && globalThis.__c8net.saves.length === 1);
  // Closed and opened again in this tab (the attendance page's "Open the register"): the same, from the outcome.
  await s6.unmount();
  const s6b = await mount();
  await waitFor(() => rows().length === 3 && saveBar()?.textContent.trim() === "Try again", "the register opened again after the refusal");
  await tick(60);
  ok("(rendered) R13 N2: opened again: the refused mark is back, the alert above Try again, Try again an outline",
    absent("Trần Gia Bảo")?.getAttribute("aria-checked") === "true" && saveBar()?.getAttribute("data-register-send") === "refused"
    && before(q$('[role="alert"]')[0], saveBar()));  ok("(rendered) R14 N5: opened again: the kept mark is counted inside the refusal's sentence, which ends 'why is below.' before the alert",
    text().includes(W.refusedSentence(1)) && !text().includes(W.keptFromEarlier(1)) && !text().includes(W.REFUSED_SENTENCE));

  await act(() => absent("Lê Minh Châu").click());
  ok("(rendered) R13 N2: a mark changed since the refusal: Try again is the filled primary again (a new try with other marks)",
    saveBar()?.getAttribute("data-register-send") === "send" && /bg-hec-action/.test(saveBar()?.className ?? ""));
  // A fault (no answer at all) on the same sheet: Try again leads again, the alert goes back under the button.
  globalThis.__c8net.saveRefused = null;
  globalThis.__c8net.saveDown = true;
  await act(() => saveBar().click());
  await waitFor(() => globalThis.__c8net.saves.length === 2 && saveBar()?.textContent.trim() === "Try again", "the fault after the refusal");
  await tick(60);
  ok("(rendered) R13 N2: after a fault the bold 'Try again sends them again', the filled Try again, the alert under it",
    /Your marks are still here\. Try again sends them again\./.test(text()) && saveBar()?.getAttribute("data-register-send") === "send"
    && before(saveBar(), q$('[role="alert"]')[0]));
  await s6b.unmount();
  M.setOutcome("ses-c8", null);
  console.error = consoleError;
}

console.log(`\n${pass} passed, ${fail} failed`);
// Exit on purpose: jsdom's window and react-query's cache timers (section 10) would keep the process alive for minutes.
process.exit(fail ? 1 : 0);
