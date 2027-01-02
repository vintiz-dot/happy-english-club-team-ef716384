// RecorderBoot's check for a lesson not being recorded:
//   1. No lesson today, 1 hour: at most 7 reads.
//   2. Hidden tab: 0 reads while hidden, and one at once when it is shown again.
//   3. A lesson that is not being recorded still gives the warning within 3 minutes of its start.
//   4. A lesson added at noon is found within 10 minutes.
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: "https://fixture.test/teacher/dashboard",
  pretendToBeVisual: true,
});
for (const name of [
  "window", "document", "navigator", "localStorage", "HTMLElement", "Element", "Node",
  "Event", "CustomEvent", "PopStateEvent", "MutationObserver",
]) {
  if (dom.window[name] !== undefined) {
    Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
  }
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Load React before installing the pretend clock so React's internal act/scheduler keeps real microtask flushing.
const React = require("react");
const { createRoot } = require("react-dom/client");

const realDateNow = Date.now.bind(Date);
const realSetImmediate = globalThis.setImmediate.bind(globalThis);
const realSetTimeout = globalThis.setTimeout.bind(globalThis);
const realClearTimeout = globalThis.clearTimeout.bind(globalThis);

const DATE = "2027-01-02";
const hanoi = (hms) => Date.parse(`${DATE}T${hms}+07:00`);

const clock = {
  now: hanoi("09:00:00"),
  nextId: 1,
  timers: new Map(),
};

function fakeSetTimeout(fn, ms = 0, ...args) {
  const id = clock.nextId++;
  const delay = Math.max(0, Number(ms) || 0);
  clock.timers.set(id, { id, fn: () => fn(...args), due: clock.now + delay, interval: null });
  return id;
}
function fakeClearTimeout(id) {
  clock.timers.delete(id);
}
function fakeSetInterval(fn, ms = 0, ...args) {
  const id = clock.nextId++;
  const delay = Math.max(1, Number(ms) || 1);
  clock.timers.set(id, { id, fn: () => fn(...args), due: clock.now + delay, interval: delay });
  return id;
}
function fakeClearInterval(id) {
  clock.timers.delete(id);
}

Date.now = () => clock.now;
dom.window.Date.now = () => clock.now;
for (const target of [globalThis, dom.window]) {
  target.setTimeout = fakeSetTimeout;
  target.clearTimeout = fakeClearTimeout;
  target.setInterval = fakeSetInterval;
  target.clearInterval = fakeClearInterval;
}

let visibility = "visible";
Object.defineProperty(document, "visibilityState", {
  get: () => visibility,
  configurable: true,
});
Object.defineProperty(document, "hidden", {
  get: () => visibility === "hidden",
  configurable: true,
});
function setVisibility(next) {
  visibility = next;
  document.dispatchEvent(new dom.window.Event("visibilitychange"));
}

const TEACHER_UID = "00000000-0000-4000-8000-000000000011";
const TEACHER_ID = "00000000-0000-4000-8000-000000000022";

const world = {
  auth: { user: { id: TEACHER_UID }, role: "teacher", loading: false },
  teachers: [{ id: TEACHER_ID, user_id: TEACHER_UID }],
  classes: [
    { id: "c-comet", name: "Comet" },
    { id: "c-orbit", name: "Orbit" },
    { id: "c-nova", name: "Nova" },
  ],
  sessions: [],
  switches: [
    { class_id: "c-comet", recording_enabled: true },
    { class_id: "c-orbit", recording_enabled: true },
    { class_id: "c-nova", recording_enabled: true },
  ],
  recordings: [],
  reads: [],
};

function queryRows(table) {
  if (table === "teachers") return world.teachers.map((r) => ({ ...r }));
  if (table === "class_recording_settings") return world.switches.map((r) => ({ ...r }));
  if (table === "class_recordings") return world.recordings.map((r) => ({ ...r }));
  if (table === "sessions") {
    return world.sessions.map((s) => {
      const cls = world.classes.find((c) => c.id === s.class_id) ?? { id: s.class_id, name: "Class" };
      const teacher = world.teachers.find((t) => t.id === s.teacher_id) ?? null;
      return {
        ...s,
        classes: cls,
        teachers: teacher,
        "teachers.user_id": teacher?.user_id ?? null,
      };
    });
  }
  return [];
}

function getField(row, col) {
  if (col in row) return row[col];
  const parts = col.split(".");
  let cur = row;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

const fakeClient = {
  from(table) {
    const filters = [];
    let orderCol = null;
    let orderAsc = true;
    let lim = null;
    const execute = () => {
      world.reads.push({ table, at: clock.now });
      let rows = queryRows(table);
      for (const f of filters) rows = rows.filter(f);
      if (table === "sessions") rows = rows.filter((r) => r.teachers !== null);
      if (orderCol) {
        rows.sort((a, b) => (orderAsc ? 1 : -1) * String(getField(a, orderCol) ?? "").localeCompare(String(getField(b, orderCol) ?? "")));
      }
      if (lim !== null) rows = rows.slice(0, lim);
      return { data: rows, error: null };
    };
    const q = {
      select: () => q,
      eq: (col, val) => { filters.push((r) => getField(r, col) === val); return q; },
      in: (col, vals) => { filters.push((r) => Array.isArray(vals) && vals.includes(getField(r, col))); return q; },
      order: (col, opts) => { orderCol = col; orderAsc = opts?.ascending !== false; return q; },
      limit: (n) => { lim = n; return q; },
      maybeSingle: async () => { const res = execute(); return { data: res.data[0] ?? null, error: null }; },
      single: async () => { const res = execute(); return { data: res.data[0] ?? null, error: null }; },
      then: (onFulfilled, onRejected) => Promise.resolve().then(execute).then(onFulfilled, onRejected),
    };
    return q;
  },
  channel: () => ({ on() { return this; }, subscribe() { return this; }, send: async () => "ok" }),
  removeChannel: async () => "ok",
};

globalThis.__recorderBootFixture = { world, client: fakeClient };

const replacements = new Map(Object.entries({
  "@/integrations/supabase/client": "export const supabase = globalThis.__recorderBootFixture.client;",
  "@/hooks/useAuth": "export const useAuth = () => globalThis.__recorderBootFixture.world.auth;",
  "@/components/speakers/SpeakerBarStrip": "export const SpeakerBarStrip = () => null; export const HighlightsReadyLine = () => null;",
}));

const bundle = await build({
  absWorkingDir: repo,
  jsx: "automatic",
  packages: "external",
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
  define: { "import.meta.env": "{}" },
  logLevel: "silent",
  loader: { ".css": "empty", ".svg": "empty", ".png": "empty", ".jpg": "empty", ".webp": "empty", ".mp3": "empty", ".woff2": "empty", ".wasm": "empty" },
  stdin: {
    resolveDir: repo,
    contents: `
      export { RecorderBoot } from "@/components/recorder/RecorderBoot";
      export * as S from "@/components/recorder/session";
    `,
  },
  plugins: [{
    name: "fixtures",
    setup(b) {
      b.onResolve({ filter: /^@\// }, ({ path, resolveDir, kind }) =>
        replacements.has(path)
          ? { path, namespace: "fixture" }
          : b.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind: kind === "dynamic-import" ? kind : "import-statement" })
      );
      b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
        contents: replacements.get(path),
        loader: "jsx",
        resolveDir: repo,
      }));
    },
  }],
});

const modId = resolve(repo, ".recorder-boot-polling.inmem.cjs");
const compiled = new Module(modId);
compiled.filename = modId;
compiled.paths = Module._nodeModulePaths(repo);
compiled._compile(bundle.outputFiles[0].text, modId);
const { RecorderBoot, S } = compiled.exports;

const flushTicks = async (n = 6) => {
  for (let i = 0; i < n; i++) {
    await new Promise((r) => realSetImmediate(r));
  }
};
const flush = () => React.act(async () => { await flushTicks(6); });

async function advance(ms) {
  const target = clock.now + ms;
  let steps = 0;
  while (true) {
    let next = null;
    for (const t of clock.timers.values()) {
      if (t.due <= target && (!next || t.due < next.due || (t.due === next.due && t.id < next.id))) {
        next = t;
      }
    }
    if (!next) break;
    if (++steps > 25_000) throw new Error("Runaway timer loop in pretend clock");
    clock.now = next.due;
    if (next.interval !== null) {
      next.due = clock.now + next.interval;
    } else {
      clock.timers.delete(next.id);
    }
    await React.act(async () => {
      next.fn();
      await flushTicks(4);
    });
  }
  clock.now = target;
  await flush();
}

let root = null;
async function mountBoot() {
  const host = document.getElementById("root");
  root = createRoot(host);
  await React.act(async () => {
    root.render(React.createElement(RecorderBoot));
  });
  await flush();
}
async function unmountBoot() {
  if (root) {
    await React.act(async () => { root.unmount(); });
    root = null;
  }
  await S.endSession();
  S.setUnrecordedWatch(null);
  clock.timers.clear();
  localStorage.clear();
  world.reads.length = 0;
}

const floatingBarText = () => document.getElementById("hec-recorder-floating")?.textContent ?? "";

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${detail ? " :: " + detail : ""}`);
  if (cond) pass++; else fail++;
};

try {
  console.log("=== 1. No lesson today, 1 hour: at most 7 reads ===");
  {
    await unmountBoot();
    visibility = "visible";
    clock.now = hanoi("09:00:00");
    world.sessions = [];
    world.recordings = [];
    await mountBoot();
    await advance(60 * 60_000);
    ok(
      "no lesson today, 1 hour: at most 7 reads",
      world.reads.length >= 1 && world.reads.length <= 7,
      `got ${world.reads.length} reads (${world.reads.map((r) => r.table).join(", ")})`,
    );
    ok("no warning bar when there is no lesson", floatingBarText() === "", floatingBarText());
  }

  console.log("=== 2. Hidden tab: 0 reads, and one at once when shown again ===");
  {
    // Case A: visible tab becomes hidden for an hour, then shown again.
    await React.act(async () => { setVisibility("hidden"); });
    await flush();
    world.reads.length = 0;
    await advance(60 * 60_000);
    ok("hidden tab for 1 hour: 0 reads", world.reads.length === 0, `got ${world.reads.length} reads`);

    await React.act(async () => { setVisibility("visible"); });
    await flush();
    ok("when shown again: 1 read at once", world.reads.length === 1, `got ${world.reads.length} reads (${world.reads.map((r) => r.table).join(", ")})`);

    // Case B: tab mounted while already hidden.
    await unmountBoot();
    visibility = "hidden";
    clock.now = hanoi("09:00:00");
    world.sessions = [];
    await mountBoot();
    await advance(30 * 60_000);
    ok("mounted while hidden for 30 min: 0 reads", world.reads.length === 0, `got ${world.reads.length} reads`);

    await React.act(async () => { setVisibility("visible"); });
    await flush();
    ok("mounted hidden, then shown: 1 read at once", world.reads.length === 1, `got ${world.reads.length} reads (${world.reads.map((r) => r.table).join(", ")})`);
  }

  console.log("=== 3. A lesson not being recorded gives the warning within 3 minutes of its start ===");
  {
    await unmountBoot();
    visibility = "visible";
    clock.now = hanoi("09:54:30"); // next 10-min schedule refresh would be 10:04:30 (> 3 min after 10:00:00!)
    world.sessions = [{
      id: "s-comet",
      teacher_id: TEACHER_ID,
      class_id: "c-comet",
      date: DATE,
      start_time: "10:00:00",
      end_time: "11:00:00",
      status: "Scheduled",
    }];
    world.recordings = [];
    await mountBoot();
    ok("before lesson start (09:54:30): no warning", floatingBarText() === "", floatingBarText());

    // 1.5 min into lesson (10:01:30): still within 2-min grace before warning
    await advance(hanoi("10:01:30") - clock.now);
    ok("1.5 minutes into lesson (10:01:30): no warning yet", floatingBarText() === "", floatingBarText());

    // Within 3 minutes of start (10:02:30): warning must be active!
    await advance(hanoi("10:02:30") - clock.now);
    const barAt2m30 = floatingBarText();
    ok(
      "within 3 minutes of start (by 10:02:30): warning bar is shown for Comet",
      /NOT RECORDING/.test(barAt2m30) && /Comet/.test(barAt2m30) && /Start recording now/.test(barAt2m30),
      barAt2m30,
    );
  }

  console.log("=== 4. A lesson added at noon is found within 10 minutes ===");
  {
    // Subcase A: lesson added at 12:00 right after the 12:00 poll.
    await unmountBoot();
    visibility = "visible";
    clock.now = hanoi("09:00:00");
    world.sessions = [];
    world.recordings = [];
    await mountBoot();
    await advance(hanoi("12:00:00") - clock.now);
    ok("at noon before adding lesson: no warning", floatingBarText() === "", floatingBarText());

    world.sessions = [{
      id: "s-orbit",
      teacher_id: TEACHER_ID,
      class_id: "c-orbit",
      date: DATE,
      start_time: "12:00:00",
      end_time: "13:00:00",
      status: "Scheduled",
    }];
    await advance(10 * 60_000); // 12:10:00
    const cachedA = S.readCachedLessons(TEACHER_UID, DATE)?.lessons ?? [];
    const barNoonA = floatingBarText();
    ok(
      "lesson added at noon is found within 10 minutes (by 12:10:00) and warned",
      cachedA.some((l) => l.sessionId === "s-orbit") && /NOT RECORDING/.test(barNoonA) && /Orbit/.test(barNoonA),
      `cached=${JSON.stringify(cachedA.map((l) => l.sessionId))} bar=${barNoonA}`,
    );

    // Subcase B: tab opened at 11:51:30 (poll lands at 12:01:30, before 2-min threshold 12:02:00).
    await unmountBoot();
    visibility = "visible";
    clock.now = hanoi("11:51:30");
    world.sessions = [];
    world.recordings = [];
    await mountBoot();
    await advance(hanoi("12:00:00") - clock.now);

    world.sessions = [{
      id: "s-nova",
      teacher_id: TEACHER_ID,
      class_id: "c-nova",
      date: DATE,
      start_time: "12:00:00",
      end_time: "13:00:00",
      status: "Scheduled",
    }];
    await advance(3 * 60_000); // 12:03:00 (both within 10 min of noon and within 3 min of start!)
    const barNoonB = floatingBarText();
    ok(
      "lesson added at noon when poll lands 1.5 min in (12:01:30) still warns within 3 minutes of start",
      /NOT RECORDING/.test(barNoonB) && /Nova/.test(barNoonB),
      barNoonB,
    );
  }
} finally {
  await unmountBoot();
  Date.now = realDateNow;
  globalThis.setTimeout = realSetTimeout;
  globalThis.clearTimeout = realClearTimeout;
  dom.window.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
