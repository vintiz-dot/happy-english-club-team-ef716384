// Task 31: no board after an award, a short confirmation at the corner.
// Run standalone: node scripts/pgtest/voice-confirm-line.test.mjs
import { build } from "esbuild";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
  pretendToBeVisual: true,
  url: "http://localhost/teacher/attendance",
});
const g = globalThis;
for (const k of [
  "window",
  "document",
  "navigator",
  "location",
  "history",
  "HTMLElement",
  "Element",
  "Node",
  "MouseEvent",
  "Event",
  "CustomEvent",
  "KeyboardEvent",
  "FocusEvent",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "MutationObserver",
  "NodeFilter",
  "HTMLInputElement",
  "HTMLButtonElement",
  "HTMLSelectElement",
  "HTMLTextAreaElement",
  "DocumentFragment",
  "Text",
  "ShadowRoot",
  "SVGElement",
  "localStorage",
  "sessionStorage",
]) {
  Object.defineProperty(g, k, { value: dom.window[k], configurable: true, writable: true });
}
g.IS_REACT_ACT_ENVIRONMENT = true;
const origConsoleError = console.error;
console.error = (...args) => {
  if (typeof args[0] === "string" && args[0].includes("not wrapped in act")) return;
  origConsoleError(...args);
};
g.PointerEvent = dom.window.PointerEvent = class PointerEvent extends dom.window.MouseEvent {};
g.ResizeObserver = dom.window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
g.IntersectionObserver = dom.window.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
dom.window.matchMedia = g.matchMedia = (query) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {
    return false;
  },
});
dom.window.HTMLElement.prototype.scrollIntoView = function () {};
dom.window.HTMLCanvasElement.prototype.getContext = () => null;
dom.window.scrollTo = () => {};

// Track browser speechSynthesis utterances and network calls
const spoken = [];
const cancelledSpeech = [];
class FakeSpeechSynthesisUtterance {
  constructor(text) {
    this.text = text;
    this.lang = "en-US";
    this.voice = null;
    this.rate = 1;
    this.pitch = 1;
    this.onend = null;
    this.onerror = null;
  }
}
g.SpeechSynthesisUtterance = dom.window.SpeechSynthesisUtterance = FakeSpeechSynthesisUtterance;
const synthQueue = [];
const speechSynthesisMock = {
  speaking: false,
  pending: false,
  getVoices: () => [
    { name: "Local English", voiceURI: "local-en", lang: "en-US", localService: true },
    { name: "Local Vietnamese", voiceURI: "local-vi", lang: "vi-VN", localService: true },
  ],
  speak(utter) {
    spoken.push({ text: utter.text, lang: utter.lang });
    synthQueue.push(utter);
    this.speaking = true;
    setTimeout(() => {
      const idx = synthQueue.indexOf(utter);
      if (idx >= 0) {
        synthQueue.splice(idx, 1);
        this.speaking = synthQueue.length > 0;
        utter.onend?.();
      }
    }, 25);
  },
  cancel() {
    if (synthQueue.length > 0) {
      cancelledSpeech.push(...synthQueue.map((u) => u.text));
      synthQueue.length = 0;
    }
    this.speaking = false;
  },
};
Object.defineProperty(dom.window, "speechSynthesis", {
  value: speechSynthesisMock,
  configurable: true,
  writable: true,
});
Object.defineProperty(g, "speechSynthesis", {
  value: speechSynthesisMock,
  configurable: true,
  writable: true,
});

// Fake environment & network call tracker
const CLASS_NAMES = ["Ruby", "Leo", "Bobby", "Daisy", "Holly", "Maple", "Pebble", "Comet", "Rune"];
const env = (g.__t31Env = {
  networkCalls: [],
  channels: [],
  pointRows: new Map(),
  skillRows: new Map(),
  deletedPointBatches: [],
  deletedSkillBatches: [],
  boardPointsByStudent: new Map(CLASS_NAMES.map((n, i) => [`stu-${i + 1}`, 20 - i])),
  // Optional hooks to hold or refuse point_transactions writes
  onUpsertPoints: null,
  refuseSave: false,
});

const realFetch = g.fetch;
g.fetch = dom.window.fetch = async (url, init) => {
  env.networkCalls.push({ kind: "fetch", target: String(url) });
  return new Response(new Uint8Array(0), { status: 503 });
};

function makeTodayHanoi() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
const TODAY = makeTodayHanoi();

const supabaseStub = `
const env = globalThis.__t31Env;
const NAMES = ${JSON.stringify(CLASS_NAMES)};
const TODAY = ${JSON.stringify(TODAY)};

function makeBoard(classId) {
  const rows = NAMES.map((name, idx) => {
    const id = "stu-" + (idx + 1);
    const pts = env.boardPointsByStudent.get(id) ?? 0;
    return {
      student_id: id,
      name,
      avatar_url: null,
      points: pts,
      total_points: pts,
      rank: idx + 1,
      lessons: 4,
      streak: 1,
      level: { level: 1, from: 0, next: 100, progress: 0.2, to_next: 80 },
      categories: {},
    };
  });
  rows.sort((a, b) => b.points - a.points);
  rows.forEach((r, i) => { r.rank = i + 1; });
  return {
    class_id: classId,
    period: { kind: "month", anchor: TODAY.slice(0, 7), label: "This month", per_lesson: false },
    category: null,
    rows,
  };
}

function queryBuilder(table) {
  const state = { op: "select", rows: null, filters: {}, inFilters: {} };
  const finish = async () => {
    if (table !== "voice_point_tries") {
      env.networkCalls.push({ kind: "db", table, op: state.op });
    }
    if (table === "sessions") {
      return {
        data: [{
          id: "sess-1",
          class_id: "cls-1",
          date: TODAY,
          start_time: "00:00:00",
          end_time: "23:59:59",
          status: "Scheduled",
          classes: { name: "Sky 1" },
        }],
        error: null,
        status: 200,
      };
    }
    if (table === "enrollments") {
      return {
        data: NAMES.map((full_name, i) => ({
          student_id: "stu-" + (i + 1),
          end_date: null,
          students: { id: "stu-" + (i + 1), full_name },
        })),
        error: null,
        status: 200,
      };
    }
    if (table === "attendance") {
      return {
        data: NAMES.map((_, i) => ({
          session_id: "sess-1",
          student_id: "stu-" + (i + 1),
          status: "Present",
          marked_by: null,
          marked_at: null,
        })),
        error: null,
        status: 200,
      };
    }
    if (table === "student_nicknames" || table === "homeworks" || table === "school_terms") {
      return { data: [], error: null, status: 200 };
    }
    if (table === "classes") {
      return { data: { id: "cls-1", name: "Sky 1", board_style: "podium" }, error: null, status: 200 };
    }
    if (table === "voice_point_tries") {
      return { data: [], error: null, status: 201 };
    }
    if (table === "skill_assessments") {
      if (state.op === "upsert" || state.op === "insert") {
        if (env.refuseSave) {
          return { data: null, error: { code: "42501", message: "Refused by policy" }, status: 403 };
        }
        for (const r of state.rows ?? []) env.skillRows.set(r.id, r);
        return { data: state.rows, error: null, status: 201 };
      }
      if (state.op === "delete") {
        const ids = state.inFilters.id ?? (state.filters.id ? [state.filters.id] : []);
        env.deletedSkillBatches.push(ids);
        const out = [];
        for (const id of ids) {
          if (env.skillRows.delete(id)) out.push({ id });
        }
        return { data: out, error: null, status: 200 };
      }
      return { data: [...env.skillRows.values()], error: null, status: 200 };
    }
    if (table === "point_transactions") {
      if (state.op === "upsert" || state.op === "insert") {
        if (env.onUpsertPoints) {
          await env.onUpsertPoints(state.rows);
        }
        if (env.refuseSave) {
          return { data: null, error: { code: "42501", message: "Refused by policy" }, status: 403 };
        }
        for (const r of state.rows ?? []) {
          if (!env.pointRows.has(r.id)) {
            env.pointRows.set(r.id, { ...r, created_at: new Date().toISOString() });
            const prev = env.boardPointsByStudent.get(r.student_id) ?? 0;
            env.boardPointsByStudent.set(r.student_id, prev + Number(r.points || 0));
          }
        }
        return { data: state.rows, error: null, status: 201 };
      }
      if (state.op === "delete") {
        const ids = state.inFilters.id ?? (state.filters.id ? [state.filters.id] : []);
        env.deletedPointBatches.push(ids);
        const deleted = [];
        for (const id of ids) {
          const row = env.pointRows.get(id);
          if (row) {
            env.pointRows.delete(id);
            const prev = env.boardPointsByStudent.get(row.student_id) ?? 0;
            env.boardPointsByStudent.set(row.student_id, prev - Number(row.points || 0));
            deleted.push({ id });
          }
        }
        return { data: deleted, error: null, status: 200 };
      }
      const all = [...env.pointRows.values()];
      if (state.inFilters.id) {
        return { data: all.filter((r) => state.inFilters.id.includes(r.id)), error: null, status: 200 };
      }
      if (state.filters.id) {
        return { data: all.filter((r) => r.id === state.filters.id), error: null, status: 200 };
      }
      return { data: all, error: null, status: 200 };
    }
    return { data: [], error: null, status: 200 };
  };

  const b = {
    select() { return b; },
    insert(rows) { state.op = "insert"; state.rows = Array.isArray(rows) ? rows : [rows]; return b; },
    upsert(rows) { state.op = "upsert"; state.rows = Array.isArray(rows) ? rows : [rows]; return b; },
    delete() { state.op = "delete"; return b; },
    eq(k, v) { state.filters[k] = v; return b; },
    neq() { return b; },
    in(k, vals) { state.inFilters[k] = vals; return b; },
    gte() { return b; },
    lte() { return b; },
    order() { return b; },
    limit() { return b; },
    maybeSingle() { return b; },
    single() { return b; },
    abortSignal() { return b; },
    then(onOk, onErr) { return finish().then(onOk, onErr); },
  };
  return b;
}

export const supabase = {
  from: (table) => queryBuilder(table),
  rpc: async (name, args) => {
    env.networkCalls.push({ kind: "rpc", target: name });
    if (name === "is_teacher_of_class") return { data: true, error: null };
    if (name === "leaderboard_board") return { data: makeBoard(args?.p_class || "cls-1"), error: null };
    return { data: null, error: null };
  },
  functions: {
    invoke: async (name, opts) => {
      env.networkCalls.push({ kind: "invoke", target: name });
      if (name === "class-leaderboard") return { data: { board: makeBoard(opts?.body?.classId || "cls-1") }, error: null };
      return { data: null, error: { message: "not mocked" } };
    },
  },
  auth: {
    getSession: async () => {
      env.networkCalls.push({ kind: "auth", target: "getSession" });
      return { data: { session: { user: { id: "teacher-1" }, access_token: "tok-test" } }, error: null };
    },
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  channel(name) {
    const ch = {
      name,
      handlers: [],
      on(_type, filter, cb) {
        ch.handlers.push({ filter, cb });
        return ch;
      },
      subscribe() {
        env.channels.push(ch);
        return ch;
      },
    };
    return ch;
  },
  removeChannel(ch) {
    const idx = env.channels.indexOf(ch);
    if (idx >= 0) env.channels.splice(idx, 1);
  },
};
`;

const authStub = `
import React from "react";
const user = { id: "teacher-1", email: "teacher@example.test" };
export function AuthProvider({ children }) { return React.createElement(React.Fragment, null, children); }
export function useAuth() {
  return { user, role: "teacher", loading: false, session: { user, access_token: "tok-test" }, signOut: async () => {} };
}
`;

const emptyComponentStub = `export default function Stub() { return null; }
export const AnnouncementRenderer = Stub;
export const RecorderBoot = Stub;
export const HighlightUploadsBoot = Stub;
export const LarkImportsBoot = Stub;
export const DesktopLarkMics = Stub;
export const DesktopCheckin = Stub;
export const DesktopPrintAutopilot = Stub;
export const ClassroomOutbox = Stub;
export const TaMaterialExpiryBoot = Stub;
export const StartupGuard = ({ children }) => children;
export const ProtectedRoute = ({ children }) => children;
export const FirstPaintGuard = Stub;
`;

const teacherPageStub = `
import React from "react";
export default function TeacherPage() {
  return React.createElement(
    "main",
    { "data-teacher-page": "attendance" },
    React.createElement("h1", null, "Attendance"),
    React.createElement("input", { id: "lesson-note", defaultValue: "Unit 3" }),
  );
}
`;

const soundStub = `export const soundManager = { play() {} };`;
const weatherStub = `
export function useCurrentWeather() {
  return {
    weather: { kind: "clear", tempC: 26, isDay: true, labelEn: "Clear", labelVi: "Quang đãng", fetchedAt: Date.now(), source: "fallback" },
    effectiveKind: "clear",
    override: "auto",
    setOverride: () => {},
  };
}
export function setGlobalWeatherOverride() {}
`;
const firebaseStub = `export function isFirebaseLiveEnabled() { return false; } export function subscribeFirebaseLive() { return () => {}; }`;

const entry = `
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import App from "@/App";
import { useVoiceAward } from "@/contexts/VoiceAwardContext";
import { updatePinkyPrefs, getPinkyPrefs } from "@/lib/pinky/prefs";
import { confirmPinkyPendingPlan, getPinkyUiState, resetPinkyUiState, submitPinkyInstruction } from "@/lib/pinky/state";
import { clearPinkyUndoState } from "@/lib/pinky/runner";

let latestVoice = null;
function Probe() {
  latestVoice = useVoiceAward();
  return null;
}

let root = null;
export async function mountApp() {
  await act(async () => {
    root = createRoot(document.getElementById("root"));
    root.render(React.createElement(App));
  });
}
export function navigateTo(path) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new window.Event("popstate"));
}
export { act, updatePinkyPrefs, getPinkyPrefs, confirmPinkyPendingPlan, getPinkyUiState, resetPinkyUiState, submitPinkyInstruction, clearPinkyUndoState, Probe };
export function getVoice() { return latestVoice; }
`;

const out = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: repo },
  bundle: true,
  packages: "external",
  write: false,
  format: "cjs",
  platform: "node",
  jsx: "automatic",
  logLevel: "silent",
  define: {
    "process.env.NODE_ENV": '"development"',
    "import.meta.env.VITE_SUPABASE_URL": '"https://test.invalid"',
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": '"anon-test"',
    "import.meta.env": '{"VITE_SUPABASE_URL":"https://test.invalid","VITE_SUPABASE_PUBLISHABLE_KEY":"anon-test"}',
  },
  loader: {
    ".css": "empty",
    ".png": "empty",
    ".jpg": "empty",
    ".jpeg": "empty",
    ".svg": "empty",
    ".webp": "empty",
    ".mp3": "empty",
    ".wav": "empty",
    ".wasm": "empty",
  },
  plugins: [
    {
      name: "t31-harness",
      setup(b) {
        b.onResolve({ filter: /^@\/integrations\/supabase\/client$/ }, () => ({ path: "supa", namespace: "stub" }));
        b.onResolve({ filter: /^@\/hooks\/useAuth$/ }, () => ({ path: "auth", namespace: "stub" }));
        b.onResolve({ filter: /^@\/lib\/soundManager$/ }, () => ({ path: "sound", namespace: "stub" }));
        b.onResolve({ filter: /^@\/hooks\/useCurrentWeather$/ }, () => ({ path: "weather", namespace: "stub" }));
        b.onResolve({ filter: /^@\/lib\/firebaseLive$/ }, () => ({ path: "firebase", namespace: "stub" }));
        // Stub unrelated pages & background boot workers in App.tsx while keeping real ClassBoardWindow & VoiceAwardProvider!
        b.onResolve({ filter: /^\.\/pages\// }, (a) =>
          a.path === "./pages/ClassBoardWindow" ? undefined : { path: "page", namespace: "stub" },
        );
        b.onResolve(
          {
            filter:
              /^\.\/components\/(ProtectedRoute|StartupGuard|ProfilePicker|announcements\/AnnouncementRenderer|recorder\/RecorderBoot|classHighlights\/HighlightUploadsBoot|recorder\/LarkImportsBoot|recorder\/DesktopLarkMics|desktop\/DesktopCheckin|desktop\/DesktopPrintAutopilot|classroom-tools\/ClassroomOutbox|ta\/TaMaterialExpiryBoot|admin\/TuitionReviewQueue)$/,
          },
          () => ({ path: "empty", namespace: "stub" }),
        );
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => {
          if (a.path === "supa") return { contents: supabaseStub, loader: "js", resolveDir: repo };
          if (a.path === "auth") return { contents: authStub, loader: "jsx", resolveDir: repo };
          if (a.path === "sound") return { contents: soundStub, loader: "js", resolveDir: repo };
          if (a.path === "weather") return { contents: weatherStub, loader: "js", resolveDir: repo };
          if (a.path === "firebase") return { contents: firebaseStub, loader: "js", resolveDir: repo };
          if (a.path === "page") return { contents: teacherPageStub, loader: "jsx", resolveDir: repo };
          return { contents: emptyComponentStub, loader: "jsx", resolveDir: repo };
        });
        b.onResolve({ filter: /^@\// }, (a) =>
          b.resolve("./" + a.path.slice(2), { resolveDir: join(repo, "src"), kind: a.kind }),
        );
      },
    },
  ],
});

const bundleFile = resolve(repo, `.t31-voice-confirm.${process.pid}.cjs`);
writeFileSync(bundleFile, out.outputFiles[0].text);
let M;
try {
  M = createRequire(import.meta.url)(bundleFile);
} finally {
  try { unlinkSync(bundleFile); } catch {}
}

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${!cond && detail ? " :: " + detail : ""}`);
  if (cond) pass++;
  else fail++;
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const flush = async (ms = 40) => {
  await M.act(async () => {
    await wait(ms);
  });
};

// Switch voice points on for teacher-1 before mounting so VoiceAwardProvider pre-warms today's lesson
localStorage.setItem("hec-voice-points:teacher-1", "on");
M.updatePinkyPrefs({ lang: "en", autoDo: true, speakReplies: true, liveVoice: true });

await M.mountApp();
await flush(120);

function hasSlideOverBoard() {
  // VoiceAwardOverlay rendered a full-screen fixed inset-0 zIndex 10000 stage with "class points" / "Class points"
  const els = [...document.body.querySelectorAll('[role="status"], div')];
  return els.some(
    (el) =>
      el.style?.zIndex === "10000" ||
      /\bclass points\b/i.test(el.textContent || "") ||
      /points$/i.test(el.getAttribute("aria-label") || "") && el.style?.position === "fixed" && el.style?.inset === "0px",
  );
}

function findConfirmTexts() {
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (el.children.length === 0) {
      const t = (el.textContent || "").trim();
      if (/^(Confirmed:|Đã xác nhận:)/.test(t)) out.push(t);
    }
  }
  return out;
}

function findConfirmBoxes() {
  const boxes = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (el.children.length === 0 && /^(Confirmed:|Đã xác nhận:)/.test((el.textContent || "").trim())) {
      const box = el.closest("[data-voice-confirm-line]") || el.parentElement;
      if (box && !boxes.includes(box)) boxes.push(box);
    }
  }
  return boxes;
}

function clickButton(btn) {
  btn.dispatchEvent(new dom.window.PointerEvent("pointerdown", { bubbles: true, button: 0 }));
  btn.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  btn.dispatchEvent(new dom.window.PointerEvent("pointerup", { bubbles: true, button: 0 }));
  btn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
}

// -----------------------------------------------------------------------------
// 1. Deleted files & unmounted VoiceAwardOverlay check (Build 1)
// -----------------------------------------------------------------------------
console.log("1. Build 1: VoiceAwardOverlay, overlayQueue, and old overlay suite removed");
{
  ok("VoiceAwardOverlay.tsx is deleted", !existsSync(join(repo, "src/components/voiceAward/VoiceAwardOverlay.tsx")));
  ok("overlayQueue.ts is deleted", !existsSync(join(repo, "src/lib/voiceAward/overlayQueue.ts")));
  ok("voice-award-overlay.test.mjs is deleted", !existsSync(join(repo, "scripts/pgtest/voice-award-overlay.test.mjs")));
}

// -----------------------------------------------------------------------------
// 2. Local award: DB hold -> Confirmed after DB accepts, 0 network calls on confirmation,
//    browser voice at once, corner placement, never takes focus, 4s lifetime, no board
// -----------------------------------------------------------------------------
console.log("2. Local award: Confirmed only after DB accepts, browser voice, 0 confirmation network calls, 4s corner line");
{
  const noteInput = document.getElementById("lesson-note");
  noteInput?.focus();
  spoken.length = 0;
  cancelledSpeech.length = 0;

  let releaseDb = null;
  let dbReached = false;
  env.onUpsertPoints = () =>
    new Promise((resolve) => {
      dbReached = true;
      releaseDb = resolve;
    });

  await M.act(async () => {
    await M.submitPinkyInstruction("give Ruby 10 points");
  });
  await flush(30);

  // Card is open on screen; press Save now / Confirm to start DB write immediately
  const openCard = document.querySelector("[data-voice-card]");
  ok("Pinky's card opens before saving", !!openCard);
  const saveNowBtn = openCard
    ? [...openCard.querySelectorAll("button")].find((b) => /Save now|Confirm/i.test(b.textContent || ""))
    : null;
  await M.act(async () => {
    if (saveNowBtn) clickButton(saveNowBtn);
  });
  await flush(30);

  ok("database save is in flight while held", dbReached === true);
  ok("never shows Confirmed before the database accepted the save", findConfirmTexts().length === 0, JSON.stringify(findConfirmTexts()));
  ok("never says Confirmed before the database accepted the save", spoken.length === 0, JSON.stringify(spoken));

  // Clear network call counter right before DB accepts so we count every network call caused by the confirmation itself
  env.networkCalls.length = 0;
  env.onUpsertPoints = null;
  await M.act(async () => {
    releaseDb?.();
  });
  await flush(60);

  ok("local award puts no board on the page", !hasSlideOverBoard());
  const lines = findConfirmTexts();
  ok('shows exact words for plus: "Confirmed: 10 points for Ruby"', lines.includes("Confirmed: 10 points for Ruby"), JSON.stringify(lines));
  ok(
    "Pinky says the exact same words and nothing else via browser speechSynthesis",
    spoken.length === 1 && spoken[0].text === "Confirmed: 10 points for Ruby",
    JSON.stringify(spoken),
  );
  ok("the confirmation makes 0 network calls (even with liveVoice enabled)", env.networkCalls.length === 0, JSON.stringify(env.networkCalls));
  ok("never takes focus from the active input on the page", document.activeElement === noteInput);

  const boxes = findConfirmBoxes();
  const box = boxes[0];
  const undoBtn = box ? [...box.querySelectorAll("button")].find((b) => /Undo/i.test(b.textContent || "")) : null;
  ok("confirmation line has an Undo button", !!undoBtn);

  const region = box?.closest('[role="region"]') || box?.parentElement;
  const cls = `${region?.className || ""} ${box?.className || ""}`;
  ok(
    "placed at the corner (right/bottom) and never covers the middle of the screen",
    /\bbottom-/.test(cls) && /\bright-/.test(cls) && !/\binset-0\b/.test(cls) && !/\bleft-1\/2\b/.test(cls),
    cls,
  );

  // Stays 4 seconds: still visible at ~2.2s (past old 1.6s card), gone after 4.1s
  await flush(2200);
  ok("confirmation line is still visible before 4 seconds", findConfirmTexts().includes("Confirmed: 10 points for Ruby"));
  await flush(1950);
  ok("confirmation line disappears after 4 seconds", !findConfirmTexts().includes("Confirmed: 10 points for Ruby"));
}

// -----------------------------------------------------------------------------
// 3. Words for minus, several children, the class (9 children), and Vietnamese
// -----------------------------------------------------------------------------
console.log("3. Right words for minus, several children, the class, and Vietnamese");
{
  // Minus
  spoken.length = 0;
  await M.act(async () => {
    await M.submitPinkyInstruction("take 5 points from Ruby");
  });
  await flush(20);
  const card1 = document.querySelector("[data-voice-card]");
  const btn1 = card1 ? [...card1.querySelectorAll("button")].find((b) => /Save now|Confirm/i.test(b.textContent || "")) : null;
  await M.act(async () => {
    if (btn1) clickButton(btn1);
  });
  await flush(50);
  ok('minus shows "Confirmed: 5 points off Ruby"', findConfirmTexts().includes("Confirmed: 5 points off Ruby"), JSON.stringify(findConfirmTexts()));
  ok('minus speaks "Confirmed: 5 points off Ruby" and nothing else', spoken.length === 1 && spoken[0].text === "Confirmed: 5 points off Ruby", JSON.stringify(spoken));

  // Several children (Ruby and Leo: 2 * 10 = 20 <= 30 HITL cap, runs immediately when autoDo is true)
  spoken.length = 0;
  env.networkCalls.length = 0;
  await M.act(async () => {
    await M.submitPinkyInstruction("give Ruby and Leo 10 points");
  });
  await flush(60);
  ok("several children award puts no board on the page", !hasSlideOverBoard());
  ok(
    'several children shows "Confirmed: 10 points each for Ruby and Leo"',
    findConfirmTexts().includes("Confirmed: 10 points each for Ruby and Leo"),
    JSON.stringify(findConfirmTexts()),
  );
  ok(
    'several children speaks "Confirmed: 10 points each for Ruby and Leo" and nothing else',
    spoken.length === 1 && spoken[0].text === "Confirmed: 10 points each for Ruby and Leo",
    JSON.stringify(spoken),
  );

  // Whole class (9 children * 10 = 90 > 30 HITL cap -> pendingPlan -> confirmPlan)
  spoken.length = 0;
  await M.act(async () => {
    await M.submitPinkyInstruction("give everyone 10 points");
  });
  await flush(40);
  spoken.length = 0; // clear the "Shall I do it?" prompt so we check confirmation speech alone
  await M.act(async () => {
    await M.confirmPinkyPendingPlan();
  });
  await flush(60);
  ok("class award puts no board on the page", !hasSlideOverBoard());
  ok(
    'class award shows "Confirmed: 10 points each for 9 children"',
    findConfirmTexts().includes("Confirmed: 10 points each for 9 children"),
    JSON.stringify(findConfirmTexts()),
  );
  ok(
    'class award speaks "Confirmed: 10 points each for 9 children" and nothing else',
    spoken.length === 1 && spoken[0].text === "Confirmed: 10 points each for 9 children",
    JSON.stringify(spoken),
  );

  // Vietnamese
  M.updatePinkyPrefs({ lang: "vi" });
  spoken.length = 0;
  await M.act(async () => {
    await M.submitPinkyInstruction("cộng 10 điểm cho Ruby");
  });
  await flush(20);
  const viCard = document.querySelector("[data-voice-card]");
  const viBtn = viCard ? [...viCard.querySelectorAll("button")].find((b) => /Save now|Confirm|Lưu|Xác nhận/i.test(b.textContent || "")) : null;
  await M.act(async () => {
    if (viBtn) clickButton(viBtn);
  });
  await flush(60);
  ok(
    'Vietnamese plus shows "Đã xác nhận: 10 điểm cho Ruby"',
    findConfirmTexts().includes("Đã xác nhận: 10 điểm cho Ruby"),
    JSON.stringify(findConfirmTexts()),
  );
  ok(
    "Vietnamese confirmation speaks Vietnamese words via browser voice",
    spoken.length === 1 && spoken[0].text === "Đã xác nhận: 10 điểm cho Ruby" && spoken[0].lang === "vi-VN",
    JSON.stringify(spoken),
  );
  const viBoxes = findConfirmBoxes();
  const viBox = viBoxes.find((b) => (b.textContent || "").includes("Đã xác nhận:"));
  const viUndo = viBox ? [...viBox.querySelectorAll("button")].find((b) => /Hoàn tác/i.test(b.textContent || "")) : null;
  ok("Vietnamese confirmation line shows Hoàn tác button", !!viUndo);
  M.updatePinkyPrefs({ lang: "en" });
  await flush(4100);
}

// -----------------------------------------------------------------------------
// 4. Remote award on /board-window/:classId: no slide-over board, open board counts up live
// -----------------------------------------------------------------------------
console.log("4. /board-window/:classId: remote award puts no overlay board, open board counts up live");
{
  await M.act(async () => {
    M.navigateTo("/board-window/cls-1");
  });
  await flush(150);

  const rootEl = document.getElementById("root");
  const beforeText = rootEl?.textContent || "";
  const rubyPtsBefore = env.boardPointsByStudent.get("stu-1");
  ok(
    "open board on /board-window renders cleanly and shows Ruby before remote award",
    !beforeText.includes("failed to render") && beforeText.includes("Ruby") && beforeText.includes(String(rubyPtsBefore)),
    beforeText.slice(0, 200),
  );

  // Simulate another device saving a voice award of +25 for Ruby
  const rubyPtsAfter = rubyPtsBefore + 25;
  env.boardPointsByStudent.set("stu-1", rubyPtsAfter);
  await M.act(async () => {
    for (const ch of [...env.channels]) {
      for (const h of ch.handlers) {
        if (h.filter?.table === "point_transactions") {
          h.cb({
            new: {
              id: "tx-remote-99",
              student_id: "stu-1",
              class_id: "cls-1",
              points: 25,
              notes: "Voice: Speaking",
            },
          });
        }
        if (h.filter?.table === "student_points") {
          h.cb({ new: { student_id: "stu-1", class_id: "cls-1", total_points: rubyPtsAfter } });
        }
      }
    }
  });
  // Wait past the old 700ms remote VoiceAwardOverlay timer
  await flush(900);

  ok("remote award from another device puts no board overlay on /board-window", !hasSlideOverBoard());
  const afterText = rootEl?.textContent || "";
  ok(
    "already-open board on /board-window counts up live to the new score",
    !afterText.includes("failed to render") && afterText.includes(String(rubyPtsAfter)),
    afterText.slice(0, 240),
  );

  // Return to teacher page and verify a remote event puts no board there either
  await M.act(async () => {
    M.navigateTo("/teacher/attendance");
  });
  await flush(100);
  ok("no board overlay on ordinary teacher page either", !hasSlideOverBoard());
}

// -----------------------------------------------------------------------------
// 5. Refused save: never shows or says Confirmed, says "Not saved", and keeps the card
// -----------------------------------------------------------------------------
console.log("5. Refused save: never shows or says Confirmed, says Not saved, keeps the card");
{
  env.refuseSave = true;
  spoken.length = 0;

  await M.act(async () => {
    await M.submitPinkyInstruction("give Daisy 10 points");
  });
  await flush(30);
  const cardBefore = document.querySelector("[data-voice-card]");
  const saveBtn = cardBefore
    ? [...cardBefore.querySelectorAll("button")].find((b) => /Save now|Confirm/i.test(b.textContent || ""))
    : null;
  await M.act(async () => {
    if (saveBtn) clickButton(saveBtn);
  });
  await flush(80);

  ok("refused save never shows Confirmed", findConfirmTexts().length === 0, JSON.stringify(findConfirmTexts()));
  ok("refused save never says Confirmed", !spoken.some((s) => /Confirmed/i.test(s.text)), JSON.stringify(spoken));
  const keptCard = document.querySelector("[data-voice-card]");
  ok("refused save keeps Pinky's card on screen", !!keptCard && (keptCard.textContent || "").includes("Daisy"));
  ok('refused save shows "Not saved" on the kept card', !!keptCard && /Not saved/i.test(keptCard.textContent || ""), keptCard?.textContent || "");
  ok('refused save speaks "Not saved"', spoken.some((s) => s.text === "Not saved"), JSON.stringify(spoken));

  // Cleanly cancel the kept card
  const cancelBtn = keptCard ? [...keptCard.querySelectorAll("button")].find((b) => /Cancel/i.test(b.textContent || "")) : null;
  await M.act(async () => {
    if (cancelBtn) clickButton(cancelBtn);
  });
  await flush(30);

  // Also check a refused batch save never shows or says Confirmed and keeps the plan card
  spoken.length = 0;
  await M.act(async () => {
    await M.submitPinkyInstruction("give everyone 10 points");
  });
  await flush(30);
  spoken.length = 0;
  await M.act(async () => {
    await M.confirmPinkyPendingPlan();
  });
  await flush(80);
  ok("refused class save never shows Confirmed", findConfirmTexts().length === 0, JSON.stringify(findConfirmTexts()));
  ok("refused class save never says Confirmed", !spoken.some((s) => /Confirmed/i.test(s.text)), JSON.stringify(spoken));
  const keptPlan = document.querySelector("[data-pinky-plan-strip]");
  ok('refused class save keeps the plan card and says "Not saved"', !!keptPlan && /Not saved/i.test(keptPlan.textContent || "") && spoken.some((s) => s.text === "Not saved"));
  M.resetPinkyUiState();
  env.refuseSave = false;
  await flush(30);
}

// -----------------------------------------------------------------------------
// 6. Two awards within one second & Undo button (exact award, once even when pressed twice)
// -----------------------------------------------------------------------------
console.log("6. Two awards within one second (both confirmed in order, none lost) & Undo pressed twice");
{
  env.pointRows.clear();
  env.skillRows.clear();
  env.deletedPointBatches.length = 0;
  spoken.length = 0;
  cancelledSpeech.length = 0;

  // Make the 1st DB write slower (160ms) than the 2nd (20ms) to prove order is preserved
  let writeNum = 0;
  env.onUpsertPoints = async () => {
    const n = ++writeNum;
    await wait(n === 1 ? 160 : 20);
  };

  // Award 1 at t=0ms
  await M.act(async () => {
    await M.submitPinkyInstruction("give Ruby 10 points");
  });
  await flush(20);
  // Award 2 at t=120ms (within 1 second, while Award 1's 3s card is still open!)
  await M.act(async () => {
    await M.submitPinkyInstruction("give Bobby 5 points");
  });
  await flush(20);
  // Confirm Award 2 immediately too so both saves overlap within < 1s
  const card2 = document.querySelector("[data-voice-card]");
  const btn2 = card2 ? [...card2.querySelectorAll("button")].find((b) => /Save now|Confirm/i.test(b.textContent || "")) : null;
  await M.act(async () => {
    if (btn2) clickButton(btn2);
  });
  await flush(320);
  env.onUpsertPoints = null;

  const savedSummary = [...env.pointRows.values()].map((r) => `${r.student_id}:${r.points}`);
  ok("both awards within 1 second were saved to the database, none lost", savedSummary.length === 2 && savedSummary[0] === "stu-1:10" && savedSummary[1] === "stu-3:5", JSON.stringify(savedSummary));

  const confirmLines = findConfirmTexts();
  ok(
    "both confirmation lines are shown in order, none lost",
    confirmLines.length === 2 &&
      confirmLines[0] === "Confirmed: 10 points for Ruby" &&
      confirmLines[1] === "Confirmed: 5 points for Bobby",
    JSON.stringify(confirmLines),
  );
  ok(
    "both confirmations are spoken in order without cancelling the first",
    spoken.length === 2 &&
      spoken[0].text === "Confirmed: 10 points for Ruby" &&
      spoken[1].text === "Confirmed: 5 points for Bobby" &&
      cancelledSpeech.length === 0,
    JSON.stringify({ spoken, cancelledSpeech }),
  );

  // Undo button on the FIRST confirmation line ("Confirmed: 10 points for Ruby") pressed TWICE rapidly
  const rubyTxId = [...env.pointRows.values()].find((r) => r.student_id === "stu-1")?.id;
  const bobbyTxId = [...env.pointRows.values()].find((r) => r.student_id === "stu-3")?.id;
  const boxes = findConfirmBoxes();
  const rubyBox = boxes.find((b) => (b.textContent || "").includes("Ruby"));
  const rubyUndoBtn = rubyBox ? [...rubyBox.querySelectorAll("button")].find((b) => /Undo/i.test(b.textContent || "")) : null;

  await M.act(async () => {
    if (rubyUndoBtn) {
      clickButton(rubyUndoBtn);
      clickButton(rubyUndoBtn);
    }
  });
  await flush(80);

  ok(
    "Undo on Ruby's line takes back ONLY Ruby's award (Bobby's stays), and only ONCE even when pressed twice",
    env.deletedPointBatches.length === 1 &&
      env.deletedPointBatches[0].length === 1 &&
      env.deletedPointBatches[0][0] === rubyTxId &&
      !env.pointRows.has(rubyTxId) &&
      env.pointRows.has(bobbyTxId),
    JSON.stringify({ deleted: env.deletedPointBatches, remaining: [...env.pointRows.keys()] }),
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
