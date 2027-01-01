// The student homework list: one fetch, one grouping, one "what next".
//
// The dashboard and the homework page both read src/lib/studentHomework.ts.
// What matters here: a failed request must THROW (so neither screen can show
// an all-clear), the two screens order equal deadlines the same way, and the
// next action is the late item with the oldest due date (30-day window), else the first coming up.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = readFileSync(resolve(repo, "src/lib/studentHomework.ts"), "utf8");
const out = resolve(tmpdir(), `studentHomework.${process.pid}.mjs`);
writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
const m = await import(pathToFileURL(out).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const NOW = new Date(2026, 10, 21, 10, 0, 0); // 21 Nov 2026, local
const day = (offset) => {
  const d = new Date(2026, 10, 21 + offset);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const hw = (id, title, due, submission = null) => ({ id, title, due_date: due, submission });

const homeworks = [
  hw("h1", "Reading A", day(3)),
  hw("h2", "Reading B", day(1)),
  hw("h3", "Writing", day(1)), // same deadline as h2
  hw("h4", "Alpha tie", day(1)), // third on the same day: title breaks the tie
  hw("h5", "Speaking", day(-2)), // late
  hw("h6", "Vocabulary", day(-5)), // late, older
  hw("h7", "Ancient", day(-31)), // old miss
  hw("h8", "Free task", null), // undated
  hw("h9", "Just sent", day(0), { status: "submitted", submitted_at: "2026-11-21T09:00:00Z" }),
  hw("h10", "Marked", day(-4), { status: "graded", graded_at: "2026-11-18T09:00:00Z" }),
];
const submissions = [
  { homework_id: "h9", status: "submitted", submitted_at: "2026-11-21T09:00:00Z" },
  { homework_id: "h10", status: "graded", graded_at: "2026-11-18T09:00:00Z" },
];
const rpcData = { homeworks: homeworks.map(({ submission, ...r }) => r), submissions };

console.log("fetch");
{
  const calls = [];
  const good = { rpc: async (fn, args) => { calls.push([fn, args]); return { data: rpcData, error: null }; } };
  const list = await m.fetchStudentHomework(good, "stu-1");
  ok("asks for the light list of the student, once", calls.length === 1 && calls[0][0] === "get_student_homework_list" && calls[0][1].p_student_id === "stu-1");
  ok("merges submission into its homework", list.find((h) => h.id === "h9").submission?.status === "submitted" && list.find((h) => h.id === "h1").submission === null);
  ok("keeps every homework", list.length === 10);

  // The website is live some minutes before the database: only then the old, heavy call.
  const old = []; const before = { rpc: async (fn) => { old.push(fn); return fn === "get_student_homeworks" ? { data: { homeworks: [{ id: "h1", body: "<p>Read</p>", due_date: null, class_id: "c" }], submissions: [] }, error: null } : { data: null, error: { code: "PGRST202", message: "Could not find the function" } }; } };
  ok("a database without the new function: the old list answers", (await m.fetchStudentHomework(before, "s"))[0].id === "h1" && old.join() === "get_student_homework_list,get_student_homeworks");
  ok("and the text of one homework too", (await m.readHomeworkBody(before, "s", "h1")).body === "<p>Read</p>");
  let why = null; await m.readHomeworkBody(before, "s", "nope").catch((e) => { why = e.message; });
  ok("a homework that is not the child's: an error, never an empty text", why !== null, why);
  why = null; await m.readHomeworkBody({ rpc: async () => ({ data: null, error: { code: "P0001", message: "Access denied" } }) }, "s", "h1").catch((e) => { why = e.message; });
  ok("refused by the server: said, and the old call is not tried", why === "Access denied");
  ok("known from the list whether there is a text", m.hasBody({ has_body: true }) && !m.hasBody({ has_body: false }) && m.hasBody({ body: "x" }) && !m.hasBody({ body: null, has_body: true }));

  const bad = { rpc: async () => ({ data: null, error: { message: "boom" } }) };
  let threw = null;
  try { await m.fetchStudentHomework(bad, "stu-1"); } catch (e) { threw = e; }
  ok("a failed request throws (never an empty list)", threw instanceof Error && threw.message === "boom");

  const dead = { rpc: async () => { throw new Error("network down"); } };
  threw = null;
  try { await m.fetchStudentHomework(dead, "stu-1"); } catch (e) { threw = e; }
  ok("a request that rejects still throws", threw?.message === "network down");

  const empty = { rpc: async () => ({ data: { homeworks: [], submissions: [] }, error: null }) };
  ok("a real empty result is []", (await m.fetchStudentHomework(empty, "stu-1")).length === 0);
}

console.log("grouping");
const list = homeworks;
const g = m.groupHomework(list, NOW);
const ids = (a) => a.map((h) => h.id);
ok("late = two recent misses, most recent first", JSON.stringify(ids(g.late)) === '["h5","h6"]', ids(g.late).join());
ok("31-day-old miss is an old miss, not late", JSON.stringify(ids(g.oldMisses)) === '["h7"]');
ok("next: earliest first, equal deadlines by title then id, undated last",
  JSON.stringify(ids(g.next)) === '["h4","h2","h3","h1","h8"]', ids(g.next).join());
ok("done = submitted + graded", JSON.stringify(ids(g.done)) === '["h9","h10"]', ids(g.done).join());
ok("a task due today and not sent is coming up, not late", ids(m.groupHomework([hw("t", "Today", day(0))], NOW).next).join() === "t");
ok("exactly 30 days old is still late", ids(m.groupHomework([hw("x", "Edge", day(-30))], NOW).late).join() === "x");
ok("every item lands in exactly one group", g.late.length + g.oldMisses.length + g.next.length + g.done.length === list.length);

console.log("order is stable");
{
  const shuffled = [...list].reverse();
  const g2 = m.groupHomework(shuffled, NOW);
  ok("input order does not change the result",
    JSON.stringify([ids(g2.late), ids(g2.next), ids(g2.done), ids(g2.oldMisses)]) ===
    JSON.stringify([ids(g.late), ids(g.next), ids(g.done), ids(g.oldMisses)]));
}

console.log("next action and counts");
// Rule changed per the Aurelia brief s.4 (30 Nov 2026): the earliest actionable homework first. The late item with
// the OLDEST due date inside the 30-day window comes first (h6, due 5 days ago, before h5, due 2 days ago); the late
// LIST keeps its own order (most recent first, above).
ok("next action is the late item with the oldest due date", m.nextAction(g)?.id === "h6", m.nextAction(g)?.id);
ok("the late list itself is unchanged by the pick", JSON.stringify(ids(g.late)) === '["h5","h6"]');
ok("an old miss (31 days) is never the next action, even though it is older", m.nextAction(g)?.id !== "h7");
ok("exactly 30 days late is still picked first when it is the oldest",
  m.nextAction(m.groupHomework([hw("e30", "Edge", day(-30)), hw("e2", "Recent", day(-2))], NOW))?.id === "e30");
ok("late items on the same day: the shared tie-break (title, then id)",
  m.nextAction(m.groupHomework([hw("z", "Zebra", day(-3)), hw("y", "Apple", day(-3)), hw("x", "Mango", day(-1))], NOW))?.id === "y");
ok("no late: next action is the first coming up", m.nextAction({ ...g, late: [] })?.id === "h4");
ok("action order: late oldest first, then the coming-up list",
  JSON.stringify(ids(m.actionOrder(g))) === '["h6","h5","h4","h2","h3","h1","h8"]', ids(m.actionOrder(g)).join());
ok("next after the open one skips it", m.nextActionExcept(g, "h6")?.id === "h5");
ok("next after a coming-up one is still the oldest late", m.nextActionExcept(g, "h4")?.id === "h6");
ok("next after the only open one is nothing", m.nextActionExcept(m.groupHomework([hw("solo", "Only", day(2))], NOW), "solo") === null);
ok("input order does not change the pick", m.nextAction(m.groupHomework([...list].reverse(), NOW))?.id === "h6");
ok("only old misses: no next action", m.nextAction(m.groupHomework([hw("o", "Old", day(-40))], NOW)) === null);
ok("nothing at all: no next action", m.nextAction(m.groupHomework([], NOW)) === null);
ok("to-do count = late + next (7 open here, old miss excluded)", m.todoCount(g) === 7, String(m.todoCount(g)));
ok("to-do count is not capped at 5", m.todoCount(m.groupHomework(Array.from({ length: 9 }, (_, i) => hw(`n${i}`, `T${i}`, day(i + 1))), NOW)) === 9);
ok("the just-sent task is not to do", !ids(g.late).includes("h9") && !ids(g.next).includes("h9"));

console.log("query key");
ok("key is shared with the other screens that read this list", JSON.stringify(m.studentHomeworkKey("s1")) === '["student-assignments","s1"]');

console.log("came from Home (C2 STU, R5 m1)");
ok("the Home link's state says so", m.cameFromHome(m.FROM_HOME) === true);
ok("the list's own push does not", m.cameFromHome({ hecHomeworkOpened: true }) === false);
ok("no state, or another page's, does not", m.cameFromHome(null) === false && m.cameFromHome(undefined) === false && m.cameFromHome({ hecFromHome: "yes" }) === false);

// ---- the homework draft (src/lib/homeworkDraft.ts), C2 STU / QA-ENGINEERING-2 ----
// React is stood in for by a tiny hook runner: refs keep their value between renders, effects run when their deps
// change and their cleanups run on the next run or on unmount, timers are real (the debounce is not awaited here).
const store = new Map();
const storage = {
  get length() { return store.size; },
  key: (i) => [...store.keys()][i] ?? null,
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
const pageListeners = new Map();
globalThis.window = {
  setTimeout, clearTimeout, localStorage: storage,
  addEventListener: (type, f) => { if (!pageListeners.has(type)) pageListeners.set(type, new Set()); pageListeners.get(type).add(f); },
  removeEventListener: (type, f) => { pageListeners.get(type)?.delete(f); },
};
const firePage = (type) => { for (const f of [...(pageListeners.get(type) ?? [])]) f(); };
// The page's visibility (a phone putting the browser away): the draft listens for it on `document` (R9-STUDENT: the
// visibilitychange branch was the one flush with no case).
const docListeners = new Map();
globalThis.document = {
  visibilityState: "visible",
  addEventListener: (type, f) => { if (!docListeners.has(type)) docListeners.set(type, new Set()); docListeners.get(type).add(f); },
  removeEventListener: (type, f) => { docListeners.get(type)?.delete(f); },
};
const fireDoc = (type) => { for (const f of [...(docListeners.get(type) ?? [])]) f(); };
const hooks ={ refs: [], deps: [], cleanups: [], i: 0, e: 0, pending: [] };
globalThis.__hecDraftReact = {
  useRef: (v) => { const k = hooks.i++; if (!hooks.refs[k]) hooks.refs[k] = { current: v }; return hooks.refs[k]; },
  useCallback: (f, deps) => {
    const k = hooks.i++;
    const prev = hooks.refs[k];
    if (prev && prev.deps.length === deps.length && prev.deps.every((d, j) => Object.is(d, deps[j]))) return prev.f;
    hooks.refs[k] = { f, deps };
    return f;
  },
  useState: (v) => { const k = hooks.i++; if (!hooks.refs[k]) hooks.refs[k] = { s: typeof v === "function" ? v() : v }; return [hooks.refs[k].s, () => {}]; },
  useEffect: (f, deps) => {
    const k = hooks.e++;
    const prev = hooks.deps[k];
    if (prev && deps && prev.length === deps.length && prev.every((d, j) => Object.is(d, deps[j]))) return;
    hooks.deps[k] = deps;
    hooks.pending.push(k, f);
  },
};
const draftSrc = readFileSync(resolve(repo, "src/lib/homeworkDraft.ts"), "utf8").replace(
  /^import \{([^}]*)\} from "react";$/m,
  (_, names) => `const {${names}} = globalThis.__hecDraftReact;`,
);
const draftOut = resolve(tmpdir(), `homeworkDraft.${process.pid}.mjs`);
writeFileSync(draftOut, (await transform(draftSrc, { loader: "ts", format: "esm" })).code);
const d = await import(pathToFileURL(draftOut).href);
const render = (props) => {
  hooks.i = 0; hooks.e = 0; hooks.pending = [];
  const api = d.useHomeworkDraft(props);
  for (let j = 0; j < hooks.pending.length; j += 2) {
    const k = hooks.pending[j];
    hooks.cleanups[k]?.();
    const c = hooks.pending[j + 1]();
    hooks.cleanups[k] = typeof c === "function" ? c : undefined;
  }
  return api;
};
const unmount = () => { for (const c of hooks.cleanups) c?.(); hooks.refs = []; hooks.deps = []; hooks.cleanups = []; };
const KEY = d.homeworkDraftKey("stu-1", "hw-1");
const DAY = 24 * 60 * 60 * 1000;

console.log("draft: a reload inside the debounce keeps the last sentence (checkpoint 7 review, High)");
{
  const props = { studentId: "stu-r", homeworkId: "hw-r", photoName: null, baseline: "", enabled: true };
  const K = d.homeworkDraftKey("stu-r", "hw-r");
  render({ ...props, text: "<p>First sentence.</p>" });
  await new Promise((r) => setTimeout(r, d.DRAFT_DEBOUNCE_MS + 60));
  ok("the first sentence is written after the pause", d.parseDraft(store.get(K) ?? null)?.text === "<p>First sentence.</p>");
  render({ ...props, text: "<p>First sentence. Second sentence.</p>" });
  firePage("pagehide");
  ok("pagehide inside the 400 ms writes the second sentence at once", d.parseDraft(store.get(K) ?? null)?.text === "<p>First sentence. Second sentence.</p>");
  render({ ...props, text: "<p>First sentence. Second sentence. Third.</p>" });
  firePage("beforeunload");
  ok("beforeunload does too", d.parseDraft(store.get(K) ?? null)?.text === "<p>First sentence. Second sentence. Third.</p>");
  // a phone puts the browser away (the app switcher, the lock button): visibilitychange to hidden, inside the debounce
  render({ ...props, text: "<p>First sentence. Second sentence. Third. Fourth.</p>" });
  document.visibilityState = "visible";
  fireDoc("visibilitychange");
  ok("visibilitychange while the page is still visible writes nothing early",
    d.parseDraft(store.get(K) ?? null)?.text === "<p>First sentence. Second sentence. Third.</p>");
  document.visibilityState = "hidden";
  fireDoc("visibilitychange");
  ok("visibilitychange to hidden inside the 400 ms writes the fourth sentence at once",
    d.parseDraft(store.get(K) ?? null)?.text === "<p>First sentence. Second sentence. Third. Fourth.</p>");
  store.delete(K);
  fireDoc("visibilitychange");
  ok("hidden again with nothing typed since writes nothing (only a pending debounce is flushed)", !store.has(K));
  document.visibilityState = "visible";
  unmount();
  ok("unmounting removes the page listeners", [...pageListeners.values()].every((set) => set.size === 0));
  ok("and the visibility listener", [...docListeners.values()].every((set) => set.size === 0));
  store.delete(K);
}
console.log("draft: nothing is written back after the hand-in was saved");
{
  store.clear();
  const props = { studentId: "stu-1", homeworkId: "hw-1", text: "<p>I read pages 42 and 43.</p>", photoName: "page.jpg", baseline: "", enabled: true };
  const api = render(props);
  ok("the chosen photo's name is kept at once", d.parseDraft(store.get(KEY) ?? null)?.photoName === "page.jpg");
  api.clear(); // the upsert answered without an error
  ok("clear() removes the draft", !store.has(KEY));
  render(props); // a re-render while the early-bonus check still runs (the form is still up, the photo still chosen)
  unmount(); // the child closes the sheet now: the close flushes
  ok("closing during the early-bonus check writes nothing back", !store.has(KEY), store.get(KEY) ?? "");
}
{
  store.clear();
  const props = { studentId: "stu-1", homeworkId: "hw-1", text: "<p>Sent</p>", photoName: "page.jpg", baseline: "", enabled: true };
  const api = render(props);
  api.clear();
  render({ ...props, photoName: null }); // onSuccess takes the photo off the form
  render({ ...props, photoName: null, enabled: false }); // and the saved result replaces the form
  unmount();
  ok("taking the sent photo off and showing the result writes nothing", !store.has(KEY));
}
{
  store.clear();
  const props = { studentId: "stu-1", homeworkId: "hw-1", text: "<p>Sent</p>", photoName: null, baseline: "<p>Sent</p>", enabled: true };
  const api = render(props);
  api.clear();
  render({ ...props, text: "<p>Sent, and one more line.</p>" }); // "Change my answer", then typing
  unmount();
  ok("a change after the hand-in is a draft again", d.parseDraft(store.get(KEY) ?? null)?.text === "<p>Sent, and one more line.</p>");
}
{
  store.clear();
  const props = { studentId: "stu-1", homeworkId: "hw-1", text: "<p>Sent</p>", photoName: "page.jpg", baseline: "", enabled: true };
  const api = render(props);
  api.clear();
  render({ ...props, photoName: "another.jpg" });
  ok("another photo chosen after the hand-in is a draft again", d.parseDraft(store.get(KEY) ?? null)?.photoName === "another.jpg");
  unmount();
}
{
  // an iPhone names every camera shot "image.jpg": a new photo with the sent one's name is still a new choice
  store.clear();
  const props = { studentId: "stu-1", homeworkId: "hw-1", text: "<p>Sent</p>", photoName: "image.jpg", baseline: "", enabled: true };
  const api = render(props);
  api.clear();
  render({ ...props, photoName: null, enabled: false }); // the hand-in answered: photo off the form, saved result up
  render({ ...props, photoName: null, enabled: true }); // "Change my answer"
  render({ ...props, photoName: "image.jpg", enabled: true }); // a new camera shot
  ok("a new photo with the sent photo's name is a draft again", d.parseDraft(store.get(KEY) ?? null)?.photoName === "image.jpg");
  unmount();
}

console.log("draft: expiry and pruning");
{
  const now = Date.UTC(2026, 10, 30, 10, 0, 0);
  const fresh = { text: "<p>a</p>", photoName: null, savedAt: now - 13 * DAY };
  const old = { text: "<p>a</p>", photoName: null, savedAt: now - 15 * DAY };
  ok("a 13-day-old draft is restored", d.draftToRestore(fresh, null, now) === fresh);
  ok("a 15-day-old draft is dropped", d.draftToRestore(old, null, now) === null);
  ok("a draft with no time on it is dropped", d.draftToRestore({ ...fresh, savedAt: 0 }, null, now) === null);
  ok("a draft older than the saved hand-in is still dropped", d.draftToRestore(fresh, new Date(now - DAY).toISOString(), now) === null);
  store.clear();
  const put = (stu, hwId, savedAt) => store.set(d.homeworkDraftKey(stu, hwId), JSON.stringify({ text: "<p>x</p>", photoName: null, savedAt }));
  put("stu-1", "hw-keep", now - DAY);
  put("stu-1", "hw-gone", now - DAY);
  put("stu-1", "hw-old", now - 20 * DAY);
  put("stu-2", "hw-gone", now - DAY); // a sibling's draft on the same device
  store.set("selected_student_id", "stu-1");
  const dropped = d.pruneDrafts("stu-1", ["hw-keep", "hw-old"], now, storage);
  ok("prune drops the homework no longer listed and the expired one", dropped === 2 && !store.has(d.homeworkDraftKey("stu-1", "hw-gone")) && !store.has(d.homeworkDraftKey("stu-1", "hw-old")));
  ok("prune keeps a listed, fresh draft", store.has(d.homeworkDraftKey("stu-1", "hw-keep")));
  ok("prune leaves another child's drafts and other keys alone", store.has(d.homeworkDraftKey("stu-2", "hw-gone")) && store.get("selected_student_id") === "stu-1");
  ok("prune with no storage does nothing", d.pruneDrafts("stu-1", [], now, null) === 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
