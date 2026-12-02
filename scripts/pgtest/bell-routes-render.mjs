// The bell's routes, clicked (C9 TCH, R12-TEACHER N7). Not a suite of its own: navigation-reachability.test.mjs imports
// it and asserts on what it returns, so run.mjs needs no new line.
//
// NotificationBell.tsx (the lead's file, not edited here) is bundled with esbuild over a fake client and rendered in
// jsdom as a teacher who teaches one class. The bell is opened and each notification clicked as a person would; the
// address the app goes to is read from react-router's own location. Every name and id is made up.
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";

/** The made-up notifications a teacher of `cls-c9-sun` reads (titles as the app's triggers write them). */
export const BELL_NOTES = [
  {
    id: "n-c9-journal", type: "journal_collaboration", title: "Journal Collaboration Invitation",
    message: "You have been invited to collaborate on journal: Sunflowers notes", journal_id: "jr-c9-1", is_read: false,
    // What 20261202130100 writes for a class journal: its class, no child, the kind.
    metadata: { role: "editor", invited_by: "user-c9-owner", class_id: "cls-c9-sun", student_id: null, journal_type: "class" },
  },
  {
    id: "n-c9-homework", type: "homework_submitted", title: "Homework submitted", message: "A new piece of work is waiting",
    journal_id: null, is_read: false,
    metadata: { class_id: "cls-c9-sun", submission_id: "sub-c9-1", student_name: "Trần Gia Bảo", homework_title: "My weekend" },
  },
];

/**
 * Renders the bell, clicks each notification (found by its `message`, so give each a different one), and answers where
 * each went: `{ shown: string[] (ids in the open bell), went: Record<id, "/path?query">, unread }`. `notes` defaults to
 * BELL_NOTES; every note is addressed to the teacher signed in (`user_id`). A note the bell does not show is not in
 * `shown` and has no `went`.
 */
export async function clickBellRoutes(repo, notes = BELL_NOTES) {
  const requireHere = createRequire(import.meta.url);
  const { JSDOM } = requireHere("jsdom");
  const { build } = requireHere("esbuild");
  const dom = new JSDOM('<!doctype html><html><body><main id="app"></main></body></html>', { url: "http://localhost/teacher/dashboard", pretendToBeVisual: true });
  const setGlobal = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  for (const name of ["window", "document", "localStorage", "sessionStorage", "HTMLElement", "HTMLInputElement", "HTMLButtonElement", "Node", "Element",
    "getComputedStyle", "DocumentFragment", "MutationObserver", "requestAnimationFrame", "cancelAnimationFrame", "Event", "CustomEvent", "UIEvent",
    "MouseEvent", "KeyboardEvent", "FocusEvent", "PointerEvent", "DOMRect", "NodeFilter", "HTMLAnchorElement", "SVGElement"]) {
    if (dom.window[name] !== undefined) setGlobal(name, dom.window[name]);
  }
  setGlobal("navigator", dom.window.navigator);
  dom.window.matchMedia = () => ({ matches: false, media: "", addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  class NoResize { observe() {} unobserve() {} disconnect() {} }
  dom.window.ResizeObserver = NoResize;
  setGlobal("ResizeObserver", NoResize);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const consoleError = console.error;
  console.error = (...args) => {
    if (typeof args[0] === "string" && args[0].includes("not wrapped in act(")) return;
    consoleError(...args);
  };

  const fakes = {
    // A teacher (teachers row t-c9) who teaches cls-c9-sun; the notifications above; marking one read answers ok.
    "@/integrations/supabase/client": `
      const NOTES = ${JSON.stringify(notes)};
      function from(table) {
        const q = {};
        for (const m of ["select", "eq", "or", "order", "limit", "in", "neq", "is", "lte", "gte"]) q[m] = () => q;
        let write = false;
        q.update = () => { write = true; return q; };
        for (const m of ["insert", "upsert", "delete"]) q[m] = () => { throw new Error("unexpected write to " + table); };
        q.maybeSingle = () => Promise.resolve(table === "teachers" ? { data: { id: "t-c9" }, error: null } : { data: null, error: null });
        q.then = (ok, bad) => {
          if (write) return Promise.resolve({ data: null, error: null }).then(ok, bad);
          const now = new Date().toISOString();
          const data = table === "sessions" ? [{ class_id: "cls-c9-sun" }]
            : table === "notifications" ? NOTES.map((n) => ({ ...n, user_id: "user-c9", created_at: now }))
            : [];
          return Promise.resolve({ data, error: null }).then(ok, bad);
        };
        return q;
      }
      export const supabase = {
        from,
        rpc: () => Promise.resolve({ data: null, error: null }),
        auth: { getUser: async () => ({ data: { user: { id: "user-c9" } }, error: null }) },
        channel: () => { const ch = { on: () => ch, subscribe: () => ch }; return ch; },
        removeChannel: () => Promise.resolve("ok"),
      };
    `,
    "@/hooks/useAuth": `export const useAuth = () => ({ role: "teacher", user: { id: "user-c9" }, loading: false });`,
    "@/contexts/StudentProfileContext": `export const useStudentProfile = () => ({ studentId: null });`,
    "@/hooks/useIvory": `import { createContext } from "react"; export const IvoryContext = createContext(true); export const useIvory = () => true;`,
  };
  const out = mkdtempSync(join(tmpdir(), "bell-routes-c9-"));
  const bundle = join(out, "bell.cjs");
  await build({
    absWorkingDir: repo, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: bundle, logLevel: "silent",
    define: { "import.meta.env": JSON.stringify({ DEV: false, PROD: true, MODE: "test" }) },
    stdin: { resolveDir: repo, loader: "ts", contents: `export { default as NotificationBell } from "./src/components/NotificationBell";` },
    plugins: [{ name: "c9-bell-fakes", setup(b) {
      b.onResolve({ filter: /^@\// }, ({ path }) => (path in fakes ? { path, namespace: "c9-fake" } : undefined));
      b.onLoad({ filter: /.*/, namespace: "c9-fake" }, ({ path }) => ({ contents: fakes[path], resolveDir: repo, loader: "tsx" }));
      b.onResolve({ filter: /^(?:[^.@/]|@[^/])/ }, ({ path }) => ({ path: requireHere.resolve(path), external: true }));
    } }],
  });
  const M = requireHere(bundle);
  const { act, createElement: h, useEffect } = requireHere("react");
  const { createRoot } = requireHere("react-dom/client");
  const { MemoryRouter, useLocation } = requireHere("react-router-dom");
  const { QueryClient, QueryClientProvider } = requireHere("@tanstack/react-query");

  // Where the app is: react-router's own location after each click.
  const where = { at: "" };
  function Probe() {
    const loc = useLocation();
    useEffect(() => { where.at = `${loc.pathname}${loc.search}`; });
    return null;
  }
  const tick = (ms = 20) => act(() => new Promise((r) => setTimeout(r, ms)));
  const waitFor = async (cond, ms = 3000) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      if (cond()) return true;
      await tick();
    }
    return false;
  };
  const bellButton = () => Array.from(document.querySelectorAll("button")).find((b) => /^Notifications/.test(b.getAttribute("aria-label") || ""));
  const noteByMessage = (message) => Array.from(document.querySelectorAll("p")).find((p) => (p.textContent || "").trim() === message)?.closest(".cursor-pointer") ?? null;
  const bellOpen = () => !!document.querySelector("[data-radix-popper-content-wrapper]");
  // Open the bell (it closes after each click) as a person would, by its button.
  const openBell = async () => {
    if (!bellOpen()) await act(() => bellButton()?.click());
    await waitFor(bellOpen);
    await tick(40);
  };

  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
  await act(() => root.render(h(QueryClientProvider, { client }, h(MemoryRouter, { initialEntries: ["/teacher/dashboard"] }, h(M.NotificationBell), h(Probe)))));
  const result = { shown: [], went: {}, unread: null };
  await waitFor(() => /unread/.test(bellButton()?.getAttribute("aria-label") || ""));
  result.unread = bellButton()?.getAttribute("aria-label") ?? null;
  await openBell();
  result.shown = notes.filter((n) => !!noteByMessage(n.message)).map((n) => n.id);
  for (const note of notes) {
    if (!result.shown.includes(note.id)) continue;
    await openBell();
    await waitFor(() => !!noteByMessage(note.message));
    const el = noteByMessage(note.message);
    if (!el) continue;
    await act(() => el.click());
    await tick(40);
    result.went[note.id] = where.at;
  }
  await act(() => root.unmount());
  console.error = consoleError;
  return result;
}
