// Voice points in real lessons (owner, 11 Dec 2026, from an outside review of the voice work; on a card the owner
// chose "Give at once, hold absent children").
//
// What was true before: every enrolled child has a mark for every lesson a month ahead, Present until somebody
// saves the register, so a voice point was already given at once before the register was saved. The children
// voice points could NOT name were the ones marked Absent or Excused: a child who arrives after the register was
// saved, or one with a standing Excused mark who came anyway. That command ended in "no child in this lesson is
// called that", and the teacher had to open the register and say it again.
//
// Holds now:
//   - the listening service names a child marked Absent or Excused and says `waiting`; it still writes nothing;
//   - a child marked away never makes a command for a child in the room unsure (their name check is as it was);
//   - the browser never shows a card or saves for such a child: a sure command is kept on the device, an unsure
//     one is not kept at all;
//   - what waits is given only when the register has the child Present or Late, dropped when the register is
//     saved AFTER the command with the child still away, or after 36 hours; until then it waits;
//   - the list survives a reload, takes no junk, and one try is one entry;
//   - the record of tries says "waiting", "given after the register" and "dropped" with the steps the table
//     already takes (no new step: the website goes out before the database change would);
//   - the class figures: commands that worked in lessons, times the room set it off, points taken back and the
//     likely wrong child, the talk key from another window, before and after the register was saved.
import { build, transform } from "esbuild";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...p) => readFileSync(join(repo, ...p), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x !== "" ? " :: " + (typeof x === "string" ? x : JSON.stringify(x)).slice(0, 500) : ""}`); c ? pass++ : fail++; };

const work = mkdtempSync(join(tmpdir(), "hec-voice-in-lessons-"));
const load = async (rel) => {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const file = join(work, rel.replace(/[\\/]/g, "_") + ".mjs");
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href);
};
const W = await load("src/lib/voiceAward/waiting.ts");
const F = await load("src/lib/voiceAward/flow.ts");
const T = await load("src/lib/voiceAward/tryLog.ts");
const parseSrc = read("supabase", "functions", "_lib", "voice-award-parse.ts");
const parseFile = join(work, "parse.mjs");
writeFileSync(parseFile, (await transform(parseSrc, { loader: "ts", format: "esm" })).code);
const V = await import(pathToFileURL(parseFile).href);

// ---------------------------------------------------------------- the listening service
console.log("the listening service names a child marked away, and says so");
{
  const R = [
    { id: "a", fullName: "Nguyễn Minh Anh" },
    { id: "b", fullName: "Potato" },
    { id: "c", fullName: "Trần Đức Bảo", mark: "Absent" },
    { id: "d", fullName: "Lê Minh Ánh", mark: "Excused" },
  ];
  const ans = (o) => JSON.stringify({ heard: "add ten to x", intent: "award", confidence: "high", student_index: 1, name_heard: "Minh Anh", points: 10, skill: null, ...o });
  let p = V.checkAnswer(ans({ student_index: 3, name_heard: "Bao" }), R);
  ok("a child marked Absent is named, with `waiting`", p.studentId === "c" && p.confidence === "high" && p.waiting?.mark === "Absent", p);
  p = V.checkAnswer(ans({ student_index: 2, name_heard: "Potato" }), R);
  ok("a child in the room carries no `waiting`", p.studentId === "b" && p.confidence === "high" && !("waiting" in p), p);
  p = V.checkAnswer(ans({ student_index: 1, name_heard: "Minh Anh" }), R);
  ok("a child marked away with the same name never makes a present child's command unsure", p.studentId === "a" && p.confidence === "high" && !p.waiting, p);
  p = V.checkAnswer(ans({ student_index: 4, name_heard: "Minh Anh" }), R);
  ok("the other way round it is unsure: a present child fits the name as well", p.studentId === "d" && p.confidence === "low" && p.waiting?.mark === "Excused" && /could be/.test(p.reason), p);
  const lines = V.rosterLines(R).split("\n");
  ok("the prompt marks the children who are away, and only them", lines[2].endsWith(V.AWAY_NOTE) && lines[3].endsWith(V.AWAY_NOTE) && !lines[0].includes(V.AWAY_NOTE) && !lines[1].includes(V.AWAY_NOTE), lines);
  ok("the prompt says a child in the room comes first", V.buildPrompt(R).includes(V.AWAY_NOTE + '" is on the class list but marked absent') && /fits no child without that note/.test(V.buildPrompt(R)));
  ok("with nobody away the prompt is as it was", !V.buildPrompt(R.slice(0, 2)).includes(V.AWAY_NOTE));

  const fn = read("supabase", "functions", "voice-award", "index.ts");
  ok("the function reads every mark, not only Present and Late", fn.includes('.in("status", ["Present", "Late", "Absent", "Excused"])'));
  ok("children in the room come first on the roster, the ones away after", /roster\.sort\([^\n]+\n\s*away\.sort\([^\n]+\n\s*roster\.push\(\.\.\.away\);/.test(fn));
  ok("the function still writes nothing", !/\.(insert|update|upsert|delete)\(/.test(fn));
  ok("the answer says whether the register was saved (the lesson is Held)", fn.includes('register: { saved: s.status === "Held" }'));
  ok("no child at all on the register is the only register refusal", fn.includes("if (!roster.length && !away.length) return fail(\"no_attendance\""));
}

// ---------------------------------------------------------------- the browser's decision
console.log("the browser: never a card, never a save, for a child marked away");
{
  const P = (over = {}) => ({ intent: "award", studentId: "s1", studentName: "Trần Đức Bảo", points: 5, skill: "speaking", heard: "add five to Bao for speaking", confidence: "high", reason: null, ...over });
  let a = F.decide(P({ waiting: { mark: "Absent" } }), null);
  ok("a sure command for a child marked Absent waits", a.type === "wait" && a.mark === "Absent" && a.award.sure === true && a.award.studentId === "s1", a);
  a = F.decide(P({ waiting: { mark: "Excused" }, confidence: "low", reason: "it could be two children" }), null);
  ok("an unsure one is a wait too, marked not sure (the provider keeps nothing)", a.type === "wait" && a.award.sure === false, a);
  a = F.decide(P(), null);
  ok("without `waiting` it is a card, as before", a.type === "show");
  a = F.decide(P({ waiting: { mark: "Absent" } }), { kind: "counting", award: { studentId: "s2", studentName: "Potato", points: 1, skill: null, heard: "", sure: true, reason: null } });
  ok("an open card for another child is left alone", a.type === "wait");
  ok("limits still come first", F.decide(P({ waiting: { mark: "Absent" }, points: 501 }), null).type === "say" && F.decide(P({ waiting: { mark: "Absent" }, points: null }), null).type === "say");
  ok("a mark that is not Absent or Excused is not a wait", F.decide(P({ waiting: { mark: "Present" } }), null).type === "show");

  const ctx = read("src", "contexts", "VoiceAwardContext.tsx");
  const waitCase = (/case "wait": \{[\s\S]*?\n        \}\n/.exec(ctx) ?? [""])[0];
  ok("the provider keeps a sure one and says so", /keepWaiting\(w\);[\s\S]*waitingSentence\(w\)[\s\S]*log\("ignored", msg, mine, \{ waiting: true, mark: action\.mark \}\)/.test(waitCase), waitCase.slice(0, 80));
  ok("the provider keeps nothing when it was not sure, or not surely the teacher", /if \(unsure \|\| !a\.sure\) \{[\s\S]*notKeptSentence[\s\S]*log\("ignored", msg, mine, \{ away: action\.mark \}\);\s*break;/.test(waitCase));
  ok("the wait case opens no card and saves nothing", !/openCard|saveCard|awardPoints/.test(waitCase));
  const give = (/const giveWaiting = useCallback\([\s\S]*?\n  \);\n/.exec(ctx) ?? [""])[0];
  ok("given: off the list before the save, so two windows cannot both give it", give.indexOf("takeWaiting(id)") > 0 && give.indexOf("takeWaiting(id)") < give.indexOf("awardPoints({"));
  ok("given: saved as any voice point (same note, same key), on the try it came from", give.includes("skill: saveKey(w)") && give.includes("notes: formatNote(w.skill, w.heard)") && give.includes('log("saved", cardTitle(w), of, { afterRegister: true'));
  ok("given: it can be undone like any voice point", give.includes("savedRef.current.push({") && give.includes("rememberSaved();"));
  ok("a failed save goes back on the list", /catch \(e\) \{[\s\S]*keepWaiting\(w\);/.test(give));
  ok("the register is read for what waits: status, who saved the mark, when", ctx.includes('.select("session_id, student_id, status, marked_by, marked_at")') && ctx.includes("give: giveWaiting,") && ctx.includes("drop: dropWaitingAs,"));
  ok("one window at a time looks (a lock named for the person)", ctx.includes("locks.request(WAITING_STORE(userId), { ifAvailable: true }"));
  ok("it is looked at whether or not voice points is listening", /if \(!allowed \|\| !userId \|\| !anyWaiting\) return;/.test(ctx));
  ok("the answer row says whether the register was saved", ctx.includes("...(res.register ? { registerSaved: res.register.saved === true } : {}),"));
  ok("every try says whether a lesson was running", (ctx.match(/lessonNow: lessonRunningRef\.current\(\), v: TRY_RULES/g) ?? []).length === 2);
  const tool = read("src", "components", "classroom-tools", "VoiceAwardTool.tsx");
  ok("the Voice points card lists what waits, with a Drop button", tool.includes("data-voice-waiting") && tool.includes("dropWaiting(w.id)") && tool.includes("Waiting for the register"));
}

// ---------------------------------------------------------------- the rule
console.log("what waits: given, dropped or still waiting");
{
  const at = Date.parse("2026-12-11T11:00:00Z");
  const w = { at };
  const m = (status, markedBy, markedAt) => ({ status, markedBy, markedAt });
  const later = "2026-12-11T11:20:00Z", earlier = "2026-12-11T10:50:00Z";
  const v = (mark, now = at + 60_000) => W.waitingVerdict(w, mark, now);
  ok("marked Present after it was said: given", v(m("Present", "t1", later)).kind === "give");
  ok("marked Late: given", v(m("Late", "t1", later)).kind === "give");
  ok("still Absent, the register not saved since: waits", v(m("Absent", "t1", earlier)).kind === "wait");
  ok("still Absent, the register saved after it was said: dropped", JSON.stringify(v(m("Absent", "t1", later))) === '{"kind":"drop","why":"absent"}');
  ok("still Excused with a standing mark from days ago: waits", v(m("Excused", "t1", "2026-12-01T03:00:00Z")).kind === "wait");
  ok("Excused, register saved after: dropped", v(m("Excused", "t1", later)).kind === "drop");
  ok("a mark nobody saved (the one every child starts with) never drops it", v(m("Absent", null, later)).kind === "wait");
  ok("the register could not be read: waits", v(null).kind === "wait");
  ok("36 hours on, nothing waits any more", JSON.stringify(v(m("Absent", "t1", earlier), at + W.WAITING_MAX_AGE_MS + 1)) === '{"kind":"drop","why":"too_old"}' && v(null, at + W.WAITING_MAX_AGE_MS + 1).kind === "drop");
  ok("... but a child now marked Present gets them, however long they waited (2 Jan 2027)", v(m("Present", "t1", later), at + 37 * 3600_000).kind === "give" && v(m("Late", "t1", later), at + 37 * 3600_000).kind === "give");
  ok("... and 37 hours on, still Absent: dropped", v(m("Absent", "t1", earlier), at + 37 * 3600_000).kind === "drop");
  const after = (s) => new Date(at + s * 1000).toISOString();
  ok("this device's clock and the server's may differ by two minutes: a register saved that near does not drop them", v(m("Absent", "t1", after(90))).kind === "wait" && v(m("Absent", "t1", after(150))).kind === "drop");
  ok("...but a child marked Present just inside that time still gets it", v(m("Present", "t1", later), at + W.WAITING_MAX_AGE_MS - 1).kind === "give");
  ok("a mark with a time that cannot be read does not drop it", v(m("Absent", "t1", "not a time")).kind === "wait");
}

console.log("one look at the register");
{
  const at = Date.parse("2026-12-11T11:00:00Z");
  const one = (id, studentId, more = {}) => ({ id, at, trigger: "phrase", classId: "c1", sessionId: "s1", studentId, studentName: studentId, points: 5, skill: null, heard: "", mark: "Absent", ...more });
  const run = async (list, marks, now = at + 60_000, giveFails = false) => {
    const did = [];
    const left = await W.settleWaiting({
      read: () => list,
      marks: async (l) => { did.push(`read ${l.length}`); if (marks === "throws") throw new Error("offline"); return marks; },
      give: async (id) => { did.push(`give ${id}`); if (giveFails) throw new Error("no"); },
      drop: (id, why) => did.push(`drop ${id} ${why}`),
      now: () => now,
    });
    return { did, left };
  };
  let r = await run([], new Map());
  ok("nothing waits: the register is not read", r.did.length === 0 && r.left.waiting === 0);
  const marks = new Map([
    [W.markKey("s1", "k1"), { status: "Present", markedBy: "t1", markedAt: "2026-12-11T11:00:30Z" }],
    [W.markKey("s1", "k2"), { status: "Absent", markedBy: "t1", markedAt: "2026-12-11T11:05:00Z" }],
    [W.markKey("s1", "k3"), { status: "Absent", markedBy: "t1", markedAt: "2026-12-11T10:00:00Z" }],
  ]);
  r = await run([one("a", "k1"), one("b", "k2"), one("c", "k3"), one("d", "k4")], marks);
  ok("one read for all; present is given, saved-as-absent dropped, the rest wait", r.did.join("; ") === "read 4; give a; drop b absent" && JSON.stringify(r.left) === '{"given":1,"dropped":1,"waiting":2}', r);
  r = await run([one("a", "k1"), one("b", "k2")], null);
  ok("the register could not be read: nothing is given or dropped", r.did.join() === "read 2" && r.left.waiting === 2, r);
  r = await run([one("a", "k1")], "throws");
  ok("a read that throws is the same", r.left.waiting === 1 && r.left.given === 0, r);
  r = await run([one("a", "k1"), one("b", "k2")], null, at + W.WAITING_MAX_AGE_MS + 1);
  ok("... not even what is too old: the child may be marked Present by now", r.did.join("; ") === "read 2" && r.left.waiting === 2, r);
  r = await run([one("a", "k1"), one("d", "k4")], marks, at + W.WAITING_MAX_AGE_MS + 1);
  ok("37 hours on, with the register read: Present is given, no mark at all is dropped", r.did.join("; ") === "read 2; give a; drop d too_old", r);
  r = await run([one("a", "k1"), one("b", "k2")], marks, at + 60_000, true);
  ok("a save that fails still waits, and the others are settled", JSON.stringify(r.left) === '{"given":0,"dropped":1,"waiting":1}', r);
  r = await run([one("a", "k1", { sessionId: "s2" })], marks);
  ok("a mark of another lesson is not this lesson's mark", r.left.waiting === 1 && r.left.given === 0, r);
}

console.log("the list on the device");
{
  const mem = new Map();
  const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
  const one = (id, at, over = {}) => ({ id, at, trigger: "phrase", classId: "c1", sessionId: "s1", studentId: "k1", studentName: "Trần Đức Bảo", points: 5, skill: "speaking", heard: "add five to Bao", mark: "Absent", ...over });
  ok("nothing stored is an empty list", W.readWaiting("u1", store).length === 0 && W.readWaiting(null, store).length === 0);
  let list = W.addWaiting([], one("b", 2000));
  list = W.addWaiting(list, one("a", 1000));
  list = W.addWaiting(list, one("b", 2000, { points: 7 }));
  ok("the same try twice is one entry (the later one)", list.length === 2 && list.find((x) => x.id === "b").points === 7);
  W.writeWaiting("u1", list, store);
  const back = W.readWaiting("u1", store);
  ok("it survives a reload, oldest first, per person", back.length === 2 && back[0].id === "a" && W.readWaiting("u2", store).length === 0 && mem.has(W.WAITING_STORE("u1")));
  mem.set(W.WAITING_STORE("u1"), JSON.stringify([one("ok", 1), { id: "x" }, one("zero", 2, { points: 0 }), one("big", 3, { points: 501 }), one("mark", 4, { mark: "Present" }), "junk", null]));
  ok("junk, zero points, more than 500 and a mark that is not away are not read", W.readWaiting("u1", store).map((x) => x.id).join() === "ok");
  mem.set(W.WAITING_STORE("u1"), "{not json");
  ok("unreadable storage is an empty list, not a crash", W.readWaiting("u1", store).length === 0);
  W.writeWaiting("u1", [], store);
  ok("an empty list removes the key", !mem.has(W.WAITING_STORE("u1")));
  let many = [];
  for (let i = 0; i < W.WAITING_MAX + 5; i++) many = W.addWaiting(many, one(`n${i}`, i));
  ok("never more than the cap, the oldest go", many.length === W.WAITING_MAX && many[0].id === "n5");
  ok("removing one leaves the rest", W.removeWaiting(list, "a").map((x) => x.id).join() === "b");
  const broken = { getItem: () => { throw new Error("private window"); }, setItem: () => { throw new Error("full"); }, removeItem: () => {} };
  let threw = false;
  try { W.readWaiting("u1", broken); W.writeWaiting("u1", list, broken); } catch { threw = true; }
  ok("a storage that throws is survived", !threw);

  const w = one("a", 1);
  const s1 = W.waitingSentence(w), s2 = W.givenSentence(w), s3 = W.droppedSentence(w, "absent"), s4 = W.droppedSentence(w, "too_old"), s5 = W.droppedSentence(w, "tap"), s6 = W.notKeptSentence(w.studentName, "Excused");
  ok("heard: says the mark, that it waits, and what to do", /Trần Đức Bảo is marked absent/.test(s1) && /Trần Đức Bảo \+5 Speaking is waiting/.test(s1) && /Mark Trần present or late/.test(s1), s1);
  ok("given, dropped and not kept are plain sentences naming the child and the points", /is saved\.$/.test(s2) && /register was saved with Trần Đức Bảo not in the lesson/.test(s3) && /never marked/.test(s4) && s5 === "Dropped Trần Đức Bảo +5 Speaking." && /marked excused/.test(s6) && /nothing was kept/.test(s6), [s2, s3, s4, s5, s6]);
  ok("no sentence uses a dash or an arrow as punctuation", [s1, s2, s3, s4, s5, s6].every((s) => !/[—–]|->/.test(s)));
}

// ---------------------------------------------------------------- saved once, however often it is tried
// Review, 12 Dec 2026: what waited was saved with new row ids at every look and a plain insert, so a save that
// half-failed (the skill row stored, the point row not) or whose answer was lost was given again 20 s later.
console.log("what waited is stored once, however often the save is tried");
{
  const one = (over = {}) => ({ id: "try-1", at: 1000, trigger: "phrase", classId: "c1", sessionId: "s1", studentId: "k1", studentName: "Bảo", points: 5, skill: "speaking", heard: "add five to Bao", mark: "Absent", ...over });
  let n = 0;
  const newId = () => `new-${++n}`;
  const made = W.withRowIds(one(), newId);
  ok("an entry with no ids gets a pair", made.rowIds.point === "new-1" && made.rowIds.skill === "new-2");
  ok("an entry with ids keeps them at every try", W.withRowIds(made, newId) === made && W.withRowIds(W.withRowIds(made, newId), newId).rowIds.point === "new-1" && n === 2);
  const mem = new Map();
  const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
  W.writeWaiting("u1", W.addWaiting([], made), store);
  ok("the ids are kept with the entry (a reload, the entry put back after a failed save)", JSON.stringify(W.readWaiting("u1", store)[0].rowIds) === '{"point":"new-1","skill":"new-2"}');
  mem.set(W.WAITING_STORE("u1"), JSON.stringify([one({ id: "old" }), one({ id: "odd", at: 2000, rowIds: { point: 7 } })]));
  const older = W.readWaiting("u1", store);
  ok("an entry kept before this, or with ids that cannot be read, still waits (ids are made at its give)", older.length === 2 && older.every((w) => w.rowIds === undefined) && W.withRowIds(older[1], newId).rowIds.point === "new-3");

  // awardPoints itself, against a pretend server that stores rows by id and "ignores a row already stored".
  const fake = (globalThis.hecVoiceInLessonsFake = { tables: { skill_assessments: new Map(), point_transactions: new Map() }, script: [], calls: [] });
  const STUBS = {
    "@/integrations/supabase/client": `
      const f = globalThis.hecVoiceInLessonsFake;
      const answer = (table, rows, how) => {
        f.calls.push(table + ":" + how);
        if (how === "refused") return { error: { message: "not yours", code: "42501" }, status: 403 };
        if (how === "nothing") return { error: { message: "TypeError: Failed to fetch" }, status: 0 };
        for (const r of rows) if (!f.tables[table].has(r.id)) f.tables[table].set(r.id, r);
        return how === "lost" ? { error: { message: "TypeError: Failed to fetch" }, status: 0 } : { error: null, status: 201 };
      };
      export const supabase = {
        from: (table) => ({
          upsert: (rows, o) => ({ abortSignal: async () => answer(table, rows, o && o.onConflict === "id" && o.ignoreDuplicates ? (f.script.shift() ?? "ok") : "refused") }),
          insert: async (rows) => answer(table, rows.map((r) => ({ ...r, id: r.id + "#" + f.calls.length })), f.script.shift() ?? "ok"),
        }),
        auth: { getSession: async () => ({ data: { session: null } }) },
      };`,
    "@/lib/moneyGuard": "export const functionRefusalText = async () => '';",
  };
  const alias = { name: "alias", setup(b) {
    b.onResolve({ filter: /^@\/(integrations\/supabase\/client|lib\/moneyGuard)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUBS[a.path], loader: "js" }));
    b.onResolve({ filter: /^@\// }, (a) => {
      const base = resolve(repo, "src", a.path.slice(2));
      for (const ext of [".ts", ".tsx", "/index.ts"]) if (existsSync(base + ext)) return { path: base + ext };
      return { path: base };
    });
  } };
  const built = await build({ entryPoints: [resolve(repo, "src/lib/pointsHelper.ts")], bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent", plugins: [alias] });
  const file = join(work, "pointsHelper.mjs");
  writeFileSync(file, built.outputFiles[0].text);
  const P = await import(pathToFileURL(file).href);
  const give = (rowIds) => P.awardPoints({ studentIds: ["k1"], classId: "c1", skill: "speaking", points: 5, sessionId: "s1", notes: "Voice: Speaking", allowOffline: true, userId: "u1", ...(rowIds ? { rowIds: [rowIds] } : {}) });
  const stored = () => [fake.tables.skill_assessments.size, fake.tables.point_transactions.size].join("+");
  const reset = (...script) => { fake.tables.skill_assessments.clear(); fake.tables.point_transactions.clear(); fake.calls.length = 0; fake.script = script; };
  const ids = { point: "11111111-1111-4111-8111-111111111111", skill: "22222222-2222-4222-8222-222222222222" };

  reset();
  let r = await give(ids);
  ok("the rows carry the entry's ids", r.transactionIds[0] === ids.point && fake.tables.point_transactions.has(ids.point) && fake.tables.skill_assessments.has(ids.skill), r);
  reset("ok", "nothing");
  let threw = "";
  try { await give(ids); } catch (e) { threw = e.message; }
  ok("half a save (the skill row stored, the point row not) says it failed", /may or may not have been saved/.test(threw) && stored() === "1+0", threw);
  r = await give(ids);
  ok("... and the next try stores the point row and no second skill row", r.success === true && stored() === "1+1", stored());
  reset("ok", "lost");
  try { await give(ids); threw = ""; } catch (e) { threw = e.message; }
  ok("a save whose answer was lost says it failed, though the rows are stored", threw !== "" && stored() === "1+1", threw);
  await give(ids);
  await give(ids);
  ok("... and trying it again, twice, gives the child nothing more", stored() === "1+1" && [...fake.tables.point_transactions.values()][0].points === 5, stored());
  reset("ok", "lost");
  try { await give(); } catch { /* the lost answer */ }
  await give();
  ok("(without kept ids the same two tries store it twice: why the ids are kept)", stored() === "2+2", stored());

  // With this device's storage: no answer keeps it in the classroom outbox under the same ids.
  const ls = new Map();
  globalThis.window = { localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => void ls.set(k, v), removeItem: (k) => void ls.delete(k) }, dispatchEvent: () => true };
  reset("nothing");
  r = await give(ids);
  const kept = JSON.parse([...ls.values()][0] ?? "[]");
  ok("no answer at all: kept on this device under the same ids, to be sent by itself", r.kept === true && kept.length === 1 && kept[0].pointRows[0].id === ids.point && kept[0].skillRows[0].id === ids.skill, kept);
  delete globalThis.window;

  const ctx = read("src", "contexts", "VoiceAwardContext.tsx");
  const waitCase = (/case "wait": \{[\s\S]*?\n        \}\n/.exec(ctx) ?? [""])[0];
  ok("the ids are made when the command is kept", /rowIds: \{ point: newRowId\(\), skill: newRowId\(\) \},\s*\};\s*keepWaiting\(w\);/.test(waitCase));
  const giveSrc = (/const giveWaiting = useCallback\([\s\S]*?\n  \);\n/.exec(ctx) ?? [""])[0];
  ok("the give sends them, ignoring rows already stored", /const w = withRowIds\(taken, newRowId\);/.test(giveSrc) && /allowOffline: true,\s*rowIds: \[w\.rowIds\],/.test(giveSrc));
  ok("what goes back on the list after a failed save is the entry WITH its ids", /catch \(e\) \{[\s\S]*?keepWaiting\(w\);/.test(giveSrc) && !/keepWaiting\(taken\)/.test(giveSrc));
  ok("kept on this device is said so, and its time is not read from a server that is not answering", /if \(!result\.kept && transactionId\) try/.test(giveSrc) && /result\.kept \? `\$\{givenSentence\(w\)\} The server is not answering; it will be sent by itself\.`/.test(giveSrc));
}

// ---------------------------------------------------------------- the record and the figures
console.log("undo never leaves a child below where they started (2 Jan 2027)");
{
  const U = await load("src/lib/voiceAward/undo.ts");
  // A pretend server with the child's +5 in it, and every way the delete can go.
  const play = async ({ row = true, remove = "works", read = "works", waiting = false, tries = 1 }) => {
    const rows = new Map(row ? [["p1", 5]] : []);
    let opposite = false, unknown = 0;
    for (let i = 0; i < tries; i++) {
      try {
        const need = await U.removePoints(["p1"], {
          waitingHere: (ids) => (waiting ? ids : []),
          remove: async (ids) => {
            if (remove === "refused") return { ids: [], answered: true };
            if (remove === "lost before") return { ids: [], answered: false };
            const had = ids.filter((x) => rows.delete(x));
            return remove === "answer lost" ? { ids: [], answered: false } : { ids: had, answered: true };
          },
          stored: async (ids) => (read === "works" ? ids.filter((x) => rows.has(x)) : null),
        });
        if (need.has("p1")) opposite = true; // stored once: the same id at every try
      } catch (e) { if (!(e instanceof U.UndoUnknown)) throw e; unknown++; }
    }
    return { total: [...rows.values()].reduce((a, b) => a + b, 0) + (waiting ? 5 : 0) - (opposite ? 5 : 0), unknown };
  };
  const is = (r, total, unknown = 0) => r.total === total && r.unknown === unknown;
  let r;
  ok("the delete works: back to 0", is((r = await play({})), 0), r);
  ok("the row was already gone: 0, not minus 5", is((r = await play({ row: false })), 0), r);
  ok("the delete worked and its answer was lost: 0, not minus 5", is((r = await play({ remove: "answer lost" })), 0), r);
  ok("the delete is refused: the opposite is written, 0", is((r = await play({ remove: "refused" })), 0), r);
  ok("... and asked twice it is still 0", is((r = await play({ remove: "refused", tries: 2 })), 0), r);
  ok("the delete got no answer and the row is still there: nothing is written (it may yet be deleted)", is((r = await play({ remove: "lost before" })), 5, 1), r);
  ok("nothing can be read: it says so and changes nothing", is((r = await play({ remove: "refused", read: "fails" })), 5, 1), r);
  ok("the point still waits on this device: its opposite goes after it, 0", is((r = await play({ row: false, waiting: true })), 0), r);

  const ctx = read("src", "contexts", "VoiceAwardContext.tsx"), runner = read("src", "lib", "pinky", "runner.ts");
  ok("one child's undo and a whole group's both go by it, and write an opposite under ids they keep",
    /removePoints\(\[found\.transactionId\], undoDeps\(userId\)\)/.test(ctx) && /rowIds: \[found\.undoRowIds\]/.test(ctx)
      && /removePoints\(txIds, undoDeps\(bridge\.userId\)\)/.test(runner) && /rowIds: unremovedStudentIds\.map/.test(runner));
}

console.log("a card confirmed while another is being saved (2 Jan 2027)");
{
  const { SaveTurns } = await load("src/lib/voiceAward/saveTurns.ts");
  const saved = [];
  let busy = false;
  const turns = new SaveTurns();
  const save = async (c) => { busy = true; turns.saving = c; await new Promise((r) => setTimeout(r, 30)); saved.push(c); turns.saving = null; busy = false; const n = turns.next(busy); if (n) await save(n); };
  const confirm = (c) => (turns.confirm(c, busy) === "save" ? save(c) : undefined);
  const first = confirm("A");
  await new Promise((r) => setTimeout(r, 5));
  confirm("B"); confirm("B"); confirm("A"); confirm("C"); confirm("D");
  const late = turns.cancel("A"), cancelled = turns.cancel("C");
  await first;
  ok("all are saved once, in order; a cancelled one is not, and the one being saved cannot be cancelled", saved.join("") === "ABD" && late === false && cancelled === true, saved);
  turns.confirm("E", true); turns.clear();
  ok("another person signing in empties the line", turns.next(false) === null);
  const ctx = read("src", "contexts", "VoiceAwardContext.tsx");
  ok("the page goes by it, and looks for the next one after every save and undo",
    /const turn = turns\.confirm\(c, savingRef\.current\);/.test(ctx) && /if \(!on\) window\.setTimeout\(\(\) => nextSaveRef\.current\(\), 0\);/.test(ctx) && !/savingRef\.current\) return;\s*clearTimer/.test(ctx));
}

console.log("a command that gets no answer in time (2 Jan 2027)");
{
  ok("15 seconds, then a second ask gets what is left, at least 5", F.ANSWER_WAIT_MS === 15000 && F.answerWaitLeft(0, 0) === 15000 && F.answerWaitLeft(0, 4000) === 11000 && F.answerWaitLeft(0, 14000) === 5000 && F.answerWaitLeft(9000, 0) === 15000);
  const ctx = read("src", "contexts", "VoiceAwardContext.tsx");
  ok("both listening services are asked with the limit",
    /invoke\("voice-award", \{\s*body,\s*signal: timeoutSignal\(answerWaitLeft\(sentAt, Date\.now\(\)\)\),/.test(ctx)
      && (read("src", "lib", "pinky", "planner.ts").match(/signal: timeoutSignal\(ANSWER_WAIT_MS\)/g) ?? []).length === 2);
  // The planner itself, a thousand times faster: an answer with points in it that comes after 20 seconds.
  const fake = (globalThis.hecSlow = { after: 0 });
  const stubs = {
    "@/integrations/supabase/client": `export const supabase = { functions: { invoke: (_n, o) => new Promise((done) => {
      const t = setTimeout(() => done({ data: { heard: "give Potato ten points for the reading", steps: [{ do: "points", who: ["s1"], points: 10 }], say: "Done" }, error: null }), globalThis.hecSlow.after / 100);
      o.signal?.addEventListener("abort", () => { clearTimeout(t); done({ data: null, error: { name: "FunctionsFetchError" } }); });
    }) }, from: () => ({}), auth: { getSession: async () => ({ data: { session: null } }) } };`,
  };
  const alias = { name: "alias", setup(b) {
    b.onResolve({ filter: /^@\// }, (a) => {
      if (stubs[a.path]) return { path: a.path, namespace: "stub" };
      const base = resolve(repo, "src", a.path.slice(2));
      for (const ext of [".ts", ".tsx", "/index.ts"]) if (existsSync(base + ext)) return { path: base + ext };
      return { path: base };
    });
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: stubs[a.path], loader: "js" }));
  } };
  const built = await build({ entryPoints: [resolve(repo, "src/lib/pinky/planner.ts")], bundle: true, write: false, format: "cjs", platform: "node", packages: "external", jsx: "automatic", logLevel: "silent", define: { "import.meta.env": "{}" }, plugins: [alias],
    loader: { ".mp3": "empty", ".wasm": "empty" } });
  const file = join(mkdtempSync(join(repo, "node_modules", ".planner-")), "planner.cjs");
  writeFileSync(file, built.outputFiles[0].text);
  const real = { timeout: AbortSignal.timeout, now: performance.now };
  AbortSignal.timeout = (ms) => real.timeout.call(AbortSignal, ms / 100);
  performance.now = () => real.now.call(performance) * 100;
  try {
    const { planPinkyInstruction } = createRequire(import.meta.url)(file);
    const ask = (rawText) => planPinkyInstruction({ userId: "t1", rawText, lang: "en", roster: [{ id: "k1", ref: "s1", name: "Potato", nicknames: [], here: true, mark: "Present" }], classes: [{ id: "c1", ref: "c1", name: "Class", now: true }], teams: [], pickedStudentRef: null, timer: null, undoDescription: "", hasOpenCard: false, pathname: "/", history: [], replyTo: null });
    fake.after = 2000;
    let r = await ask("could Potato please have ten for that lovely reading just now");
    ok("an answer in time is used", r.steps.length === 1, r);
    fake.after = 20000;
    r = await ask("could Potato please have ten for that lovely reading a moment ago");
    ok("an answer after 20 seconds gives no points, and the teacher is told it was too slow", r.steps.length === 0 && r.say === F.TOO_SLOW_SENTENCE, r);
  } finally {
    AbortSignal.timeout = real.timeout; performance.now = real.now;
    rmSync(dirname(file), { recursive: true, force: true });
  }
}

console.log("whose lesson is it: a failed read is not a no (2 Jan 2027)");
{
  const ctx = read("src", "contexts", "VoiceAwardContext.tsx");
  ok("a read that failed answers 'could not check', is asked once more, and then nothing is guessed",
    /if \(r\.error\) return null;/.test(ctx) && /\} catch \{\s*return null;\s*\}\s*\},\s*\[role, userId\],/.test(ctx)
      && /\(await teaches\(r\.class_id\)\) \?\? teaches\(r\.class_id\)/.test(ctx) && /\.includes\(null\)\) return \{ kind: "unknown" \};/.test(ctx));
}

console.log("the record of tries");
{
  ok("no new step: the table's own list is unchanged", T.TRY_STEPS.join() === "listening,heard,not_sent,sent,answer,saved,cancelled,undone,ignored,error");
  const U = "t1";
  let t = Date.parse("2026-12-12T11:00:00Z");
  const tick = (ms = 1000) => new Date((t += ms)).toISOString();
  const row = (try_id, step, detail = {}, trigger = "phrase", session_id = "s1") => ({ user_id: U, try_id, step, trigger, class_id: "c1", session_id, happened_at: tick(), detail });
  const heard = (id, trigger = "phrase", more = {}) => row(id, "heard", { lessonNow: true, v: 2, ...more }, trigger);
  const answer = (id, trigger, more = {}) => row(id, "answer", { ok: true, intent: "award", confidence: "high", registerSaved: false, ...more }, trigger);
  const rows = [
    { user_id: U, try_id: "L1", step: "listening", trigger: null, class_id: null, session_id: null, happened_at: tick(), detail: { beat: true, mins: 15, speechS: 300, hits: 4, lessonNow: true } },
    { user_id: U, try_id: "L2", step: "listening", trigger: null, class_id: null, session_id: null, happened_at: tick(), detail: { beat: true, mins: 15, speechS: 200, hits: 2, lessonNow: true } },
    { user_id: U, try_id: "L3", step: "listening", trigger: null, class_id: null, session_id: null, happened_at: tick(), detail: { beat: true, mins: 15, speechS: 20, hits: 0, lessonNow: false } },
    // a: said, saved, before the register was saved
    heard("a"), row("a", "sent"), answer("a", "phrase"), row("a", "saved", { text: "Bella +5 Speaking" }),
    // b: said, the service found no command: the room
    heard("b"), row("b", "sent"), row("b", "answer", { ok: true, intent: "none", registerSaved: false, heardChars: 12 }), row("b", "ignored", { text: "I did not hear a command." }),
    // c: said, not the teacher's voice: the room
    heard("c"), row("c", "not_sent", { reason: "not_teacher" }),
    // d: talk key from another window, saved, after the register was saved
    heard("d", "key", { where: "anywhere" }), row("d", "sent", {}, "key"), answer("d", "key", { registerSaved: true }), row("d", "saved", { text: "Tom +2 Participation" }, "key"),
    // e: talk key in the app, the service was too slow
    heard("e", "key"), row("e", "sent", {}, "key"), row("e", "answer", { ok: false, code: "model_failed", why: "timeout" }, "key"), row("e", "error", { text: "too slow" }, "key"),
    // f: said, the card for Minh was cancelled...
    heard("f"), row("f", "sent"), answer("f", "phrase"), row("f", "cancelled", { text: "Minh +3 Speaking" }),
    // g: ...and the same points went to Linh within two minutes: likely the wrong child
    heard("g"), row("g", "sent"), answer("g", "phrase"), row("g", "saved", { text: "Linh +3 Speaking" }),
    // h: a child marked absent: waiting
    heard("h"), row("h", "sent"), answer("h", "phrase", { registerSaved: true, away: "Absent" }), row("h", "ignored", { text: "Bảo is marked absent, so Bảo +5 Speaking is waiting.", waiting: true, mark: "Absent" }),
    // i: waited, then given once the register had the child
    heard("i"), row("i", "sent"), answer("i", "phrase", { registerSaved: true, away: "Absent" }), row("i", "ignored", { text: "waiting", waiting: true, mark: "Absent" }), row("i", "saved", { text: "Khoa +4 Reading", afterRegister: true, waitedS: 240 }),
    // j: waited, then dropped: the register was saved with the child away
    heard("j"), row("j", "sent"), answer("j", "phrase", { registerSaved: false, away: "Excused" }), row("j", "ignored", { text: "waiting", waiting: true, mark: "Excused" }), row("j", "cancelled", { text: "Dropped An +1 Focus: the register was saved with An not in the lesson.", dropped: "absent" }),
    // k: marked absent and the command was not sure: nothing kept
    heard("k"), row("k", "sent"), answer("k", "phrase", { confidence: "low", registerSaved: true, away: "Absent" }), row("k", "ignored", { text: "not kept", away: "Absent" }),
    // m: after class (no lesson running), saved
    row("m", "heard", { lessonNow: false, v: 2 }, "button"), row("m", "sent", {}, "button"), answer("m", "button", { registerSaved: true }), row("m", "saved", { text: "Bella +1 Participation" }, "button"),
    // o: an old try, before these figures: it says nothing about a lesson
    row("o", "heard", { v: 2 }), row("o", "sent"), row("o", "answer", { ok: true, intent: "award" }), row("o", "saved", { text: "Old +1 Participation" }),
    // u: an undo of Tom's points, and no other child got them
    heard("u"), row("u", "sent"), row("u", "answer", { ok: true, intent: "undo", confidence: "high", registerSaved: true }), row("u", "undone", { text: "Tom +2 Participation" }),
  ];
  const sum = T.summariseTries(rows);
  const by = (id) => sum.find((s) => s.tryId === id);
  ok("a waiting try is unfinished, says why, and is not a miss", by("h").outcome === "open" && /marked absent: the points wait for the register/.test(by("h").why) && by("h").counts === false && by("h").waited === "waiting", by("h"));
  ok("given after the register is a saved command", by("i").outcome === "saved" && by("i").waited === "given" && by("i").counts === true && by("i").why === "Khoa +4 Reading", by("i"));
  ok("dropped by the register is not a miss", by("j").outcome === "cancelled" && by("j").waited === "dropped" && by("j").counts === false, by("j"));
  ok("not kept (not sure) is a miss, with a reason Fix it can answer", by("k").outcome === "not_understood" && by("k").waited === "not_kept" && by("k").counts === true && /not sure/.test(by("k").why), by("k"));
  ok("a waiting try that could not be saved yet still reads as waiting", (() => {
    const extra = [...rows, row("h", "error", { text: "Could not save yet; it is still waiting", waiting: true })];
    const s = T.summariseTries(extra).find((x) => x.tryId === "h");
    return s.outcome === "open" && s.waited === "waiting";
  })());
  ok("in a lesson or not, or unknown for an old try", by("a").inLesson === true && by("m").inLesson === false && by("o").inLesson === null);
  ok("the talk key from another window is noted", by("d").where === "anywhere" && by("e").where === null);
  ok("register saved or not when it was said", by("a").registerSaved === false && by("d").registerSaved === true && by("c").registerSaved === null);
  ok("the room: HEC heard, then no command or not the teacher; never a key press, never a saved one", by("b").falseTrigger && by("c").falseTrigger && !by("a").falseTrigger && !by("e").falseTrigger && !by("k").falseTrigger);
  const w = T.triesWords(T.countTries([by("k")]), 7);
  ok("Fix it answers 'marked absent and not sure' with the register", /Mark the child present or late/.test(w.fix ?? ""), w);

  const f = T.classFigures(sum, rows);
  ok("placed: every try that says whether a lesson was running", f.placed === sum.length - 1 && f.inLesson === f.placed - 1, f);
  ok("minutes listened in lessons come from the beats", f.lessonMins === 30);
  ok("said HEC in lessons: tries and saved, without the room's and without the uncounted", f.said.tries === 5 && f.said.saved === 3, f.said);
  ok("talk key: tries, saved, and the ones from another window", JSON.stringify(f.key) === '{"tries":2,"saved":1,"otherWindow":1,"otherWindowSaved":1}', f.key);
  ok("the room set it off twice", f.falseTriggers === 2);
  ok("taken back twice (a cancel, an undo), one looks like the wrong child", f.takenBack === 2 && f.wrongChild === 1, f);
  ok("before and after the register was saved", JSON.stringify(f.beforeRegister) === '{"tries":3,"saved":2}' && JSON.stringify(f.afterRegister) === '{"tries":4,"saved":3}', [f.beforeRegister, f.afterRegister]);
  ok("points for a child marked absent: waiting, given, dropped, not kept", JSON.stringify(f.waiting) === '{"now":1,"given":1,"dropped":1,"notKept":1}', f.waiting);

  const lines = T.classFigureLines(f);
  ok("the figures as sentences", lines.length === 6 &&
    /^Said "HEC \.\.\.": 3 of 5 saved\./.test(lines[0]) && /leaves no trace/.test(lines[0]) &&
    /^Talk key or Talk button: 1 of 2 saved\. 1 was pressed while another window was in front \(1 of 1 saved\)\.$/.test(lines[1]) &&
    /^The room set it off 2 times, about one every 15 minutes of lessons/.test(lines[2]) && /None of these saved a point/.test(lines[2]) &&
    /^Taken back by the teacher: 2\. 1 of them looks like the wrong child/.test(lines[3]) &&
    /^Before the register was saved: 2 of 3 saved\. After it was saved: 3 of 4 saved\.$/.test(lines[4]) &&
    /^Points for a child marked absent: 1 waiting for the register, 1 given once the child was marked present, 1 dropped, 1 not kept because the command was not sure\.$/.test(lines[5]), lines);
  ok("no sentence uses a dash or an arrow as punctuation", lines.every((s) => !/[—–]|->/.test(s)));

  const none = T.classFigureLines(T.classFigures(T.summariseTries(rows.filter((r) => r.try_id === "o" || r.try_id === "m")), []));
  ok("nothing in a lesson yet says so, and still shows the register line", /No command has been made during a lesson since these figures started/.test(none[0]) && none.length === 2 && /After it was saved: 1 of 1 saved/.test(none[1]), none);
  const quiet = T.classFigureLines(T.classFigures([], rows));
  ok("listened through lessons with no command says that", quiet.length === 1 && /listened through 30 minutes of lessons and no command was made/.test(quiet[0]), quiet);

  ok("an award's title is read back: plus, a real minus, an undo, a drop", JSON.stringify([T.awardInTitle("Bella +5 Speaking"), T.awardInTitle("Trần Đức Bảo −10 Focus"), T.awardInTitle("Removed Tom +2 Participation."), T.awardInTitle("Dropped An +1 Focus: the register was saved"), T.awardInTitle("Cancelled"), T.awardInTitle("Learnt your voice a little better from that command")]) ===
    JSON.stringify([{ name: "Bella", points: 5 }, { name: "Trần Đức Bảo", points: -10 }, { name: "Tom", points: 2 }, { name: "An", points: 1 }, null, null]));
  // The same points to another child, but three minutes later, or in another lesson: not counted.
  const far = (gapMs, session) => {
    let t2 = Date.parse("2026-12-12T12:00:00Z");
    const r = (id, step, detail, sid = "s1") => ({ user_id: U, try_id: id, step, trigger: "phrase", class_id: "c1", session_id: sid, happened_at: new Date((t2 += 1000)).toISOString(), detail });
    const first = [r("p", "heard", { lessonNow: true }), r("p", "cancelled", { text: "Minh +3 Speaking" })];
    t2 += gapMs;
    const second = [r("q", "heard", { lessonNow: true }, session), r("q", "saved", { text: "Linh +3 Speaking" }, session)];
    return T.classFigures(T.summariseTries([...first, ...second]), []).wrongChild;
  };
  ok("wrong child only within two minutes and in the same lesson", far(30_000, "s1") === 1 && far(T.WRONG_CHILD_WINDOW_MS + 5000, "s1") === 0 && far(30_000, "s2") === 0);

  const panel = read("src", "components", "admin", "fixit", "VoicePointsTries.tsx");
  ok("Fix it shows the figures under the verdict", panel.includes("classFigureLines(classFigures(tries, q.data.rows))") && panel.includes("data-voice-class-figures"));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
