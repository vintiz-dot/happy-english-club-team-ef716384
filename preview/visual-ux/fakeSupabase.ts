// In-memory stand-in for the Supabase client. Made-up data only.
//
// It refuses what the real project would refuse, LOUDLY (console.error, which index.html also collects in
// window.__errs, every message starting "[preview:<screen>]"):
//   - a table, a view, an rpc or an edge function the project does not have (schema.generated.ts, built from
//     types.ts + every migration + supabase/functions): answered with the error PostgREST / supabase-js gives;
//   - a column in a select, a filter or an order that the table does not have: answered with 42703;
//   - a fixture row carrying a scalar key the real table does not have (a fixture bug: the preview once hid a
//     live bug by inventing attendance.date);
//   - a real table, rpc or function the screen has no fixture for: a table is answered EMPTY (so the shell
//     keeps working), an rpc or a function is answered with an error. Extend the screen's fixture to fix it.
// States (fixtures.ts): &state=error fails the screen's reads, &state=empty empties them, &state=loading leaves
// every read unanswered (writes still answer), on every screen.
//
// &persist=1 (C1 STU-HW): the writes are also kept in sessionStorage and read back on the next load of the same tab,
// so a hand-in survives F5 (student-home and student-homework share one store: they share one fixture). On those two
// screens the in-app links also keep the preview's own parameters (screen, born, hw, ...) in the URL, with `screen`
// following the page, so F5 on /student/assignments?homework=<id> reloads that same page. Without the flag nothing
// changes. &save=fail-once | fail makes a homework_submissions write answer with an error (once / always).
import { buildDb, getScreen, getState, ME, param, PLUMBING, SIGNED_OUT } from "./fixtures";
import { isPicturePath, stubPicture } from "./fakeFiles";
import { params as askedParams } from "./helpers";
import { SCHEMA_FUNCTIONS, SCHEMA_RPCS, SCHEMA_TABLES } from "./schema.generated";
import { c4stuVideoUrl } from "./screens/c4stu";

const SCREEN = getScreen();
const PERSIST = param("persist") === "1";
const JOURNEY_SCREENS: Record<string, string> = { "/student/dashboard": "student-home", "/student/assignments": "student-homework" };
const IN_JOURNEY = SCREEN === "student-home" || SCREEN === "student-homework";
const PERSIST_KEY = `hec-preview-writes:v1:${IN_JOURNEY ? "student-homework-journey" : SCREEN}`;
const SAVE = param("save");
let savesTried = 0;
// C4 STU: &vupload=hang | fail | fail-first makes supabase.storage uploads (the video hand-in's) never answer, answer an
// error, or answer an error for the first send's four tries only (the video's Try again then goes through).
const VUPLOAD = param("vupload");
let vuploadsTried = 0;
const said = new Set<string>();
/** One loud line per distinct problem (a query that runs every render would otherwise flood the console). */
export const loud = (msg: string) => {
  if (said.has(msg)) return;
  said.add(msg);
  console.error(`[preview:${SCREEN}] ${msg}`);
};
const never = <T,>() => new Promise<T>(() => { /* a read that is never answered (state=loading / paused) */ });

// ---- no network ------------------------------------------------------------------------------------------
// The class gallery fetches a classmate's file through a function with a plain fetch: answer it with a picture.
// Anything else that leaves this origin is refused and logged: nothing in the preview may reach a real server.
const realFetch = window.fetch.bind(window);
window.fetch = ((input: any, init?: any) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url ?? "";
  if (url.includes("work-gallery-file") || url.includes("lesson-report-file")) {
    const svg = decodeURIComponent(stubPicture(String(init?.body ?? "gallery")).replace("data:image/svg+xml;utf8,", ""));
    return Promise.resolve(new Response(svg, { status: 200, headers: { "Content-Type": "image/svg+xml" } }));
  }
  if (url.includes("parent-link-signup")) {
    const fn = buildDb().functions["parent-link-signup"];
    if (fn) {
      let body: any = {};
      try { body = init?.body ? JSON.parse(String(init.body)) : {}; } catch { body = {}; }
      const out: any = fn(body);
      if (out && out.httpError) {
        return Promise.resolve(new Response(JSON.stringify(out.httpError[1]), { status: out.httpError[0], headers: { "Content-Type": "application/json" } }));
      }
      return Promise.resolve(new Response(JSON.stringify(out?.data ?? out ?? {}), { status: 200, headers: { "Content-Type": "application/json" } }));
    }
  }
  let host = "";
  try { host = new URL(url, window.location.href).host; } catch { /* relative */ }
  const local = !host || host === window.location.host;
  if (/^(data|blob):/.test(url) || local) return realFetch(input, init);
  // ARASAAC (Language Support's live lookup): an empty answer, the page then says nothing was found.
  if (/arasaac\.org$/.test(host)) return Promise.resolve(new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } }));
  loud(`blocked fetch to ${host} (no network in the preview)`);
  return Promise.resolve(new Response(JSON.stringify({ error: "preview: no network" }), { status: 503, headers: { "Content-Type": "application/json" } }));
}) as typeof window.fetch;

type Row = Record<string, any>;
type Result = { data: any; error: any; count?: number | null };

const copy = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const get = (row: Row, col: string) => {
  const v = col.split(".").reduce((o: any, k) => (o == null ? o : Array.isArray(o) ? o[0]?.[k] : o[k]), row);
  return v === undefined ? null : v;
};

// ---- the schema ------------------------------------------------------------------------------------------
const TABLES = SCHEMA_TABLES;
const RPCS = new Set(SCHEMA_RPCS);
const FUNCTIONS = new Set(SCHEMA_FUNCTIONS);
const isTable = (t: string) => Object.prototype.hasOwnProperty.call(TABLES, t);
const colsOf = (t: string) => (isTable(t) ? TABLES[t] : null);
/** The bare column of a filter or order argument: `a->>b` -> a; dotted (an embedded table's column) -> null. */
const bareCol = (c: string) => {
  const s = String(c).split(/->>?/)[0].trim();
  // a dotted column or `relation(column)` (an order on an embedded table) is the embed's: not checked here
  return s.includes(".") || s.includes("(") ? null : s;
};
const pgError = (code: string, message: string) => ({ code, message, details: null, hint: null });
const offline = () => ({ message: "TypeError: Failed to fetch", details: "preview: state=error", hint: "", code: "" });
const fnOffline = () => ({ name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} });
/** A supabase-js FunctionsHttpError: `context` is the fetch Response, so pages can read its status and body. */
export const httpError = (status: number, body: unknown) => ({
  name: "FunctionsHttpError",
  message: "Edge Function returned a non-2xx status code",
  context: new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
});

const splitTop = (s: string) => {
  const out: string[] = [];
  let depth = 0; let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
};
/** Every column a select names that its table does not have, `table.column`, embedded tables included. */
function badSelectCols(table: string, sel: string | undefined): string[] {
  const cols = colsOf(table);
  if (!sel || cols === null) return [];
  const bad: string[] = [];
  for (const raw of splitTop(sel.replace(/\s+/g, " "))) {
    let item = raw.trim().replace(/^\.\.\./, "");
    if (!item) continue;
    const paren = item.indexOf("(");
    if (paren >= 0) {
      // alias:relation!hint(inner)  -- check the inner list against the relation when it names a table
      let head = item.slice(0, paren).trim();
      const inner = item.slice(paren + 1, item.lastIndexOf(")"));
      const colon = head.search(/:(?!:)/);
      if (colon >= 0) head = head.slice(colon + 1);
      const rel = head.split("!")[0].trim();
      if (isTable(rel)) bad.push(...badSelectCols(rel, inner));
      continue;
    }
    const colon = item.search(/:(?!:)/);
    if (colon >= 0 && !item.slice(0, colon).includes("::")) item = item.slice(colon + 1);
    const col = item.split("::")[0].split(/->>?/)[0].trim();
    if (!col || col === "*" || col === "count") continue;
    if (!cols.includes(col)) bad.push(`${table}.${col}`);
  }
  return bad;
}

const checkedRows = new Set<string>();
function checkFixtureRows(table: string, rows: Row[]) {
  if (checkedRows.has(table)) return;
  checkedRows.add(table);
  const cols = colsOf(table);
  if (cols === null || !cols) return;
  const bad = new Set<string>();
  for (const r of rows) for (const [k, v] of Object.entries(r)) {
    if (cols.includes(k)) continue;
    if (v !== null && typeof v === "object") continue; // an embedded relation, as PostgREST nests it
    bad.add(k);
  }
  if (bad.size) loud(`FIXTURE BUG: rows of "${table}" carry ${[...bad].map((c) => `"${c}"`).join(", ")}, which the real table does not have`);
}

// ---- generic states ---------------------------------------------------------------------------------------
type Db = ReturnType<typeof buildDb>;
const exempt = (db: Db, name: string) => {
  const bare = name.replace(/^(rpc|fn):/, "");
  return PLUMBING.includes(bare) || (db.keep ?? []).includes(bare) || (db.keep ?? []).includes(name);
};
/** Fails / empties a table on this screen in this state. "*" = every table but the plumbing and `keep`. */
const listed = (list: string[], db: Db, name: string) => list.includes(name) || (list.includes("*") && !exempt(db, name));
const paused = (db: Db, key: string) =>
  (getState() === "loading" && !exempt(db, key)) || (db.pause ?? []).includes(key);
const failsAlways = (db: Db, key: string) => (db.fail ?? []).includes(key);

// Writes are kept in memory for the life of the page, so a grade or an approval can be watched end to end.
// patch: merged into the row with that id; added: inserted rows; gone: deleted ids.
const writes = {
  patch: {} as Record<string, Record<string, Row>>,
  added: {} as Record<string, Row[]>,
  gone: {} as Record<string, Set<string>>,
};
const withWrites = (table: string, base: Row[]): Row[] => {
  const gone = writes.gone[table];
  const patch = writes.patch[table] ?? {};
  const rows = base.filter((r) => !gone?.has(r.id)).map((r) => (patch[r.id] ? { ...r, ...patch[r.id] } : r));
  return rows.concat(copy(writes.added[table] ?? []));
};
export const patchRow = (table: string, id: string, values: Row) => {
  (writes.patch[table] ??= {})[id] = { ...(writes.patch[table]?.[id] ?? {}), ...values };
  saveWrites();
};
let nextId = 1;
let defenseSent = false;

// ---- &persist=1: the writes outlive a reload of this tab ---------------------------------------------------
function saveWrites() {
  if (!PERSIST) return;
  try {
    const gone = Object.fromEntries(Object.entries(writes.gone).map(([t, ids]) => [t, [...ids]]));
    sessionStorage.setItem(PERSIST_KEY, JSON.stringify({ patch: writes.patch, added: writes.added, gone, nextId }));
  } catch {
    loud("could not keep the writes in sessionStorage (&persist=1)");
  }
}
(function loadWrites() {
  if (!PERSIST) return;
  try {
    const raw = sessionStorage.getItem(PERSIST_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { patch?: typeof writes.patch; added?: typeof writes.added; gone?: Record<string, string[]>; nextId?: number };
    Object.assign(writes.patch, saved.patch ?? {});
    Object.assign(writes.added, saved.added ?? {});
    for (const [t, ids] of Object.entries(saved.gone ?? {})) writes.gone[t] = new Set(ids);
    if (typeof saved.nextId === "number" && saved.nextId > nextId) nextId = saved.nextId;
  } catch {
    loud("could not read the kept writes (&persist=1): starting from the fixture");
  }
})();
// The in-app links keep the preview's parameters, and `screen` follows the page, so F5 reloads where the child is.
if (PERSIST && IN_JOURNEY) {
  const KEEP = ["born", "theme", "state", "hw", "persist", "upload", "save", "second", "points", "lesson", "economy", "level"];
  const keep = (url: string | URL | null | undefined): string | URL | null | undefined => {
    if (url === null || url === undefined) return url;
    try {
      const u = new URL(String(url), window.location.href);
      if (u.origin !== window.location.origin) return url;
      const screen = JOURNEY_SCREENS[u.pathname];
      if (!screen) return url;
      u.searchParams.set("screen", screen);
      for (const k of KEEP) {
        const v = askedParams.get(k);
        if (v !== null && !u.searchParams.has(k)) u.searchParams.set(k, v);
      }
      return u.pathname + u.search + u.hash;
    } catch {
      return url;
    }
  };
  const push = window.history.pushState.bind(window.history);
  const replace = window.history.replaceState.bind(window.history);
  window.history.pushState = (data: any, unused: string, url?: string | URL | null) => push(data, unused, keep(url));
  window.history.replaceState = (data: any, unused: string, url?: string | URL | null) => replace(data, unused, keep(url));
}

const ilikeRe = (pattern: string) => new RegExp("^" + String(pattern).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".") + "$", "i");
const cmp = (op: string, a: any, b: any): boolean => {
  switch (op) {
    case "eq": return String(a) === String(b);
    case "neq": return String(a) !== String(b);
    case "gt": return a !== null && a > b;
    case "gte": return a !== null && a >= b;
    case "lt": return a !== null && a < b;
    case "lte": return a !== null && a <= b;
    case "is": return b === "null" ? a === null : b === "true" ? a === true : b === "false" ? a === false : a === b;
    case "in": return String(b).replace(/^\(|\)$/g, "").split(",").map((x) => x.trim().replace(/^"|"$/g, "")).includes(String(a));
    case "like":
    case "ilike": return a !== null && ilikeRe(b).test(String(a));
    default: return true;
  }
};

class Query implements PromiseLike<Result> {
  private op: { kind: "update" | "insert" | "upsert" | "delete"; payload?: any; conflict?: string } | null = null;
  private filters: Array<(r: Row) => boolean> = [];
  private orders: Array<{ col: string; asc: boolean }> = [];
  private lim: number | null = null;
  private lo = 0;
  private hi: number | null = null;
  private mode: "many" | "single" | "maybe" = "many";
  private head = false;
  private wantCount = false;
  private throws = false;
  private problems: string[] = [];
  constructor(private table: string) {
    if (!isTable(table)) this.problems.push(`unknown table "${table}"`);
  }
  private col(c: string) {
    const b = bareCol(c);
    const cols = colsOf(this.table);
    if (b && cols && !cols.includes(b)) this.problems.push(`unknown column "${this.table}.${b}" in a filter or order`);
  }

  select(cols?: string, opts?: { count?: string; head?: boolean }) {
    if (opts?.count) this.wantCount = true;
    if (opts?.head) this.head = true;
    if (isTable(this.table)) for (const b of badSelectCols(this.table, cols)) this.problems.push(`unknown column "${b}" in a select`);
    this.readEmbeds(cols ?? "", "");
    return this;
  }
  /** alias path -> declared `!inner`, so a filter on an embedded column narrows the way PostgREST does. */
  private inner = new Map<string, boolean>();
  private readEmbeds(sel: string, prefix: string) {
    for (const raw of splitTop(sel.replace(/\s+/g, " "))) {
      const item = raw.trim().replace(/^\.\.\./, "");
      const paren = item.indexOf("(");
      if (paren < 0) continue;
      const head = item.slice(0, paren).trim();
      const colon = head.search(/:(?!:)/);
      const alias = (colon >= 0 ? head.slice(0, colon) : head.split("!")[0]).trim();
      const key = prefix ? `${prefix}.${alias}` : alias;
      this.inner.set(key, /!inner\b/.test(head));
      this.readEmbeds(item.slice(paren + 1, item.lastIndexOf(")")), key);
    }
  }
  /**
   * A test on a column. A dotted column is an embedded table's: its rows are narrowed, and the parent row
   * goes only when the embed was declared `!inner` (or not declared at all, the older fixtures' reading).
   */
  private vf(c: string, test: (v: any) => boolean) {
    this.col(c);
    const segs = String(c).split(/->>?/)[0].trim().split(".");
    if (segs.length === 1) { this.filters.push((r) => test(get(r, c))); return this; }
    const walk = (obj: any, rest: string[], prefix: string): boolean => {
      if (rest.length === 1) { const v = obj?.[rest[0]]; return test(v === undefined ? null : v); }
      const [h, ...tail] = rest;
      const key = prefix ? `${prefix}.${h}` : h;
      const inner = this.inner.has(key) ? this.inner.get(key)! : true;
      const v = obj?.[h];
      if (Array.isArray(v)) {
        const kept = v.filter((e) => walk(e, tail, key));
        obj[h] = kept;
        return inner ? kept.length > 0 : true;
      }
      if (v && typeof v === "object") {
        const ok = walk(v, tail, key);
        if (!ok && !inner) obj[h] = null;
        return inner ? ok : true;
      }
      return !inner;
    };
    this.filters.push((r) => walk(r, segs, ""));
    return this;
  }
  private f(c: string | null, fn: (r: Row) => boolean) { if (c) this.col(c); this.filters.push(fn); return this; }
  eq(c: string, v: any) { return this.vf(c, (x) => x === v || (v !== null && x !== null && typeof x !== "object" && String(x) === String(v))); }
  neq(c: string, v: any) { return this.vf(c, (x) => x !== v); }
  in(c: string, vs: any[]) { return this.vf(c, (x) => (vs || []).includes(x)); }
  is(c: string, v: any) { return this.vf(c, (x) => x === v); }
  gte(c: string, v: any) { return this.vf(c, (x) => x !== null && x >= v); }
  lte(c: string, v: any) { return this.vf(c, (x) => x !== null && x <= v); }
  gt(c: string, v: any) { return this.vf(c, (x) => x !== null && x > v); }
  lt(c: string, v: any) { return this.vf(c, (x) => x !== null && x < v); }
  like(c: string, v: string) { return this.vf(c, (x) => x !== null && ilikeRe(v).test(String(x))); }
  ilike(c: string, v: string) { return this.like(c, v); }
  contains(c: string, v: any) {
    return this.vf(c, (x) => {
      if (Array.isArray(v)) return Array.isArray(x) && v.every((i) => x.includes(i));
      if (v && typeof v === "object") return !!x && Object.entries(v).every(([k, val]) => JSON.stringify(x[k]) === JSON.stringify(val));
      return true;
    });
  }
  containedBy(c: string, _v: any) { return this.vf(c, () => true); }
  overlaps(c: string, v: any[]) { return this.vf(c, (x) => Array.isArray(x) && (v || []).some((i) => x.includes(i))); }
  textSearch(c: string, _q: string) { return this.vf(c, () => true); }
  not(c: string, op: string, v: any) {
    return this.vf(c, (x) => {
      if (op === "is") return v === null || v === "null" ? x !== null : x !== v;
      if (op === "eq") return x !== v;
      if (op === "in") return !cmp("in", x, Array.isArray(v) ? `(${v.join(",")})` : v);
      return true;
    });
  }
  or(expr: string, opts?: { foreignTable?: string; referencedTable?: string }) {
    // C4 N2 (additive): an `or` on a referenced table narrows the embedded row the fixture carries (the
    // `homeworks` object of a submission), as PostgREST does; a row with no such embed is left alone, as before.
    const ref = opts?.referencedTable ?? opts?.foreignTable;
    const parts = splitTop(String(expr));
    const tests = parts.map((p) => {
      const m = p.trim().match(/^([^.]+)\.(not\.)?(eq|neq|gt|gte|lt|lte|is|in|like|ilike)\.(.*)$/s);
      if (!m) return () => true; // and(...) and the rarer operators: not narrowed in the preview
      if (!ref) this.col(m[1]);
      const [, c, neg, op, val] = m;
      return (r: Row) => { const ok = cmp(op, get(r, c), val); return neg ? !ok : ok; };
    });
    if (ref) {
      this.filters.push((r) => {
        const emb = r?.[ref];
        const inner = this.inner.has(ref) ? this.inner.get(ref)! : true;
        if (Array.isArray(emb)) {
          const kept = emb.filter((e) => tests.some((t) => t(e)));
          r[ref] = kept;
          return inner ? kept.length > 0 : true;
        }
        if (emb && typeof emb === "object") {
          const ok = tests.some((t) => t(emb));
          if (!ok && !inner) r[ref] = null;
          return inner ? ok : true;
        }
        return true;
      });
      return this;
    }
    this.filters.push((r) => tests.some((t) => t(r)));
    return this;
  }
  filter(c: string, op: string, v: any) { return this.f(c, (r) => cmp(op, get(r, c), v)); }
  match(obj: Row) { for (const k of Object.keys(obj)) this.col(k); return this.f(null, (r) => Object.entries(obj).every(([k, v]) => get(r, k) === v)); }
  order(col: string, o?: { ascending?: boolean; foreignTable?: string; referencedTable?: string }) {
    if (o?.foreignTable || o?.referencedTable) return this;
    this.col(col);
    this.orders.push({ col, asc: o?.ascending !== false });
    return this;
  }
  limit(n: number) { this.lim = n; return this; }
  range(a: number, b: number) { this.lo = a; this.hi = b; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "single"; return this; }
  abortSignal(_s: AbortSignal) { return this; }
  returns() { return this; }
  throwOnError() { this.throws = true; return this; }
  csv() { return this; }
  insert(payload?: any) { this.op = { kind: "insert", payload }; return this; }
  update(payload?: any) { this.op = { kind: "update", payload }; return this; }
  upsert(payload?: any, opts?: { onConflict?: string }) { this.op = { kind: "upsert", payload, conflict: opts?.onConflict }; return this; }
  delete() { this.op = { kind: "delete" }; return this; }

  private run(db: Db): Result {
    if (this.problems.length) {
      for (const p of this.problems) loud(p);
      const unknownTable = this.problems.find((p) => p.startsWith("unknown table"));
      return unknownTable
        ? { data: null, error: pgError("PGRST205", `Could not find the table 'public.${this.table}' in the schema cache`) }
        : { data: null, error: pgError("42703", this.problems[0].replace(/^unknown /, "") + " does not exist") };
    }
    const state = getState();
    const fixtured = Object.prototype.hasOwnProperty.call(db.tables, this.table) || this.op !== null;
    if (!this.op && (failsAlways(db, this.table) || (state === "error" && (listed(db.errorOn, db, this.table) || (this.head && db.errorOn.includes(this.table + "#head"))))))
      return { data: null, error: offline() };
    if (!fixtured && !this.op) loud(`no fixture for table "${this.table}" (answered empty: add it to this screen's fixture)`);
    const base = db.tables[this.table] ?? [];
    checkFixtureRows(this.table, base);
    const source = state === "empty" && listed(db.emptyOn, db, this.table) ? [] : withWrites(this.table, base);
    if (this.op) {
      const op = this.op;
      // &save=fail-once | fail: a hand-in's save answers with an error (C1 STU-HW: the save failed, the photo is up)
      if (this.table === "homework_submissions" && (SAVE === "fail" || SAVE === "fail-once")) {
        savesTried += 1;
        if (SAVE === "fail" || savesTried === 1) return { data: null, error: pgError("PREVIEW", `preview: the save failed (&save=${SAVE})`) };
      }
      let touched: Row[] = [];
      if (op.kind === "update") {
        touched = (copy(source) as Row[]).filter((r) => this.filters.every((fn) => fn(r)));
        for (const r of touched) patchRow(this.table, r.id, op.payload ?? {});
      } else if (op.kind === "delete") {
        touched = (copy(source) as Row[]).filter((r) => this.filters.every((fn) => fn(r)));
        for (const r of touched) (writes.gone[this.table] ??= new Set()).add(r.id);
      } else {
        const list = Array.isArray(op.payload) ? op.payload : [op.payload ?? {}];
        for (const item of list) {
          // an upsert without onConflict meets the primary key, as PostgREST's does: the row with the same id
          const conflictCol = op.kind !== "upsert" ? null : op.conflict ? op.conflict.split(",")[0].trim() : item.id != null ? "id" : null;
          const key = conflictCol ? source.find((r) => get(r, conflictCol) === item[conflictCol]) : null;
          if (key) {
            // a row this page added earlier is replaced where it is (withWrites patches only the fixture's rows)
            const added = writes.added[this.table] ?? [];
            const at = added.findIndex((r) => r.id === key.id);
            if (at >= 0) added[at] = { ...added[at], ...item, id: key.id };
            else patchRow(this.table, key.id, item);
            touched.push({ ...key, ...item, id: key.id });
          } else {
            // the id goes last: a payload's `id: undefined` must not wipe the new row's id
            const row = { ...item, id: item.id ?? `new-${nextId++}` };
            (writes.added[this.table] ??= []).push(row);
            touched.push(row);
          }
        }
      }
      saveWrites();
      if (this.mode === "many") return { data: touched, error: null, count: null };
      return touched.length === 1 ? { data: touched[0], error: null } : { data: null, error: { message: "no single row", code: "PGRST116" } };
    }
    let rows = copy(source) as Row[];
    rows = rows.filter((r) => this.filters.every((fn) => fn(r)));
    for (const { col, asc } of [...this.orders].reverse()) {
      rows.sort((a, b) => {
        const x = get(a, col), y = get(b, col);
        return (x === y ? 0 : x === null ? 1 : y === null ? -1 : x < y ? -1 : 1) * (asc ? 1 : -1);
      });
    }
    const total = rows.length;
    if (this.hi !== null) rows = rows.slice(this.lo, this.hi + 1);
    if (this.lim !== null) rows = rows.slice(0, this.lim);
    const count = this.wantCount ? total : null;
    if (this.head) return { data: null, error: null, count };
    if (this.mode === "many") return { data: rows, error: null, count };
    if (this.mode === "maybe") return { data: rows.length === 1 ? rows[0] : null, error: null, count };
    return rows.length === 1
      ? { data: rows[0], error: null, count }
      : { data: null, error: { message: "no single row", code: "PGRST116" }, count };
  }
  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null) {
    const db = buildDb();
    // a read the state leaves unanswered (state=loading, or this screen's own paused list)
    if (!this.op && paused(db, this.table)) return never<A | B>();
    // a write takes a moment, as a real save does (the screens show a pending state first)
    const wait = this.op ? 250 : 0;
    return new Promise<void>((r) => setTimeout(r, wait))
      .then(() => {
        const out = this.run(db);
        if (this.throws && out.error) throw out.error;
        return out;
      })
      .then(ok, bad);
  }
}

const rpc = (asked: string, args: Row = {}): PromiseLike<Result> & { single: () => any; maybeSingle: () => any; select: () => any; throwOnError: () => any } => {
  const db = buildDb();
  const state = getState();
  // The light list and one homework's text (2 Jan 2027) answer from the same fixture, which holds the text.
  const name = asked === "get_student_homework_list" || asked === "get_homework_body" ? "get_student_homeworks" : asked;
  const answer = (): Promise<Result> => {
    if (!RPCS.has(name)) {
      loud(`unknown rpc "${name}"`);
      return Promise.resolve({ data: null, error: pgError("PGRST202", `Could not find the function public.${name} in the schema cache`) });
    }
    if (paused(db, "rpc:" + name)) return never<Result>();
    if (failsAlways(db, "rpc:" + name) || (state === "error" && listed(db.errorOn, db, "rpc:" + name)))
      return Promise.resolve({ data: null, error: offline() });
    let out: Result | null = null;
    if (asked === "get_homework_body" && state !== "error") {
      out = { data: copy(db.homeworkRpc.homeworks.find((h: any) => h.id === args.p_homework_id) ?? null), error: null };
    } else if (name === "get_student_homeworks") {
      out = state === "error"
        ? { data: null, error: offline() }
        : { data: copy(state === "empty" ? { homeworks: [], submissions: [] } : db.homeworkRpc), error: null };
      // Phase 7 preview: what the child handed in appears on the next read of the list.
      if (out.data) {
        const added = withWrites("homework_submissions", []);
        out = { ...out, data: { ...out.data, submissions: [...(out.data.submissions || []).filter((x: Row) => !added.some((a) => a.homework_id === x.homework_id)), ...added] } };
      }
    } else if (name === "student_points_summary" && db.points) {
      const ids: string[] = args.p_students || [];
      const data: Row = {};
      for (const id of ids) if (db.points[id]) data[id] = copy(db.points[id]);
      out = { data, error: null };
    }
    // Phase 3 preview: an approval changes what the screens read next.
    if (name === "approve_video_feedback" && state !== "error") {
      patchRow("video_submissions", args.p_video_submission, { status: "approved" });
      patchRow("video_analyses", "va-1", { approved_at: new Date().toISOString(), final_grade: args.p_grade, final_feedback_student: args.p_feedback_student, final_feedback_parent: args.p_feedback_parent, final_gaps: args.p_gaps });
      out = out ?? { data: null, error: null };
    }
    // Every other rpc answers from the screen's fixture (adminFixtures.ts, screens/*.ts).
    const custom = db.rpcs[name];
    if (custom) {
      const v = custom(args);
      out = v && typeof v === "object" && "__error" in v ? { data: null, error: v.__error } : { data: copy(v), error: null };
    }
    if (!out) {
      if (db.legacy) {
        loud(`no fixture for rpc "${name}" (an original screen: answered { data: null } as before)`);
        out = { data: null, error: null };
      } else {
        loud(`no fixture for rpc "${name}" (answered with an error: add it to this screen's fixture)`);
        out = { data: null, error: pgError("PREVIEW", `preview: no fixture for rpc ${name}`) };
      }
    }
    // a write takes a moment, as a real save does
    const o = out;
    return new Promise<Result>((r) => setTimeout(() => r(o), /^(approve|award|record|decide|set|save|ai_action_apply)_/.test(name) ? 250 : 0));
  };
  // rpc(...).single() / .maybeSingle() / .select() exist on the real builder: they return the same answer here.
  let pending: Promise<Result> | null = null;
  const run = () => (pending ??= answer());
  const builder: any = {
    then: (ok: any, bad: any) => run().then(ok, bad),
    single: () => builder,
    maybeSingle: () => builder,
    select: () => builder,
    abortSignal: () => builder,
    throwOnError: () => ({ then: (ok: any, bad: any) => run().then((r) => { if (r.error) throw r.error; return r; }).then(ok, bad) }),
  };
  return builder;
};

const user = {
  id: ME.userId,
  email: "preview@example.invalid",
  app_metadata: {},
  user_metadata: { full_name: ME.name },
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00Z",
};
const session = { access_token: "fake", refresh_token: "fake", expires_in: 3600, token_type: "bearer", user };
// Signed-out screens: no session. The reset-password screen gets the recovery event after a moment
// (&recovery=0 never sends it, so the "checking the link" state stays).
// C4 LI: the reset page's own preview screens (screens/c4li.ts) recover like auth-reset.
const RECOVERY = (SCREEN === "auth-reset" || SCREEN === "c4li-reset-switch" || SCREEN === "c4li-reset-signedout") && param("recovery") !== "0";
let otpSignedIn = false;
const authListeners = new Set<(event: string, s: any) => void>();
const currentSession = () => (SIGNED_OUT ? ((RECOVERY && recovered) || otpSignedIn ? session : null) : session);
let recovered = false;
// &login=ok|bad answers every sign-in, sign-up, reset and password change; nothing is stored or sent.
const LOGIN_OK = param("login") !== "bad";
const authFail = () => ({ name: "AuthApiError", message: "Invalid login credentials", status: 400, code: "invalid_credentials" });
const authAnswer = async <T,>(data: T) => {
  await new Promise((r) => setTimeout(r, 400));
  return LOGIN_OK ? { data, error: null } : { data: { user: null, session: null }, error: authFail() };
};

const channel = () => {
  const ch: any = { on: () => ch, subscribe: (cb?: (s: string) => void) => { setTimeout(() => cb?.("SUBSCRIBED"), 0); return ch; }, unsubscribe: () => Promise.resolve("ok"), send: () => Promise.resolve("ok"), track: () => Promise.resolve("ok"), presenceState: () => ({}) };
  return ch;
};

const invoke = async (name: string, opts?: { body?: any }) => {
  if (!FUNCTIONS.has(name)) {
    loud(`unknown edge function "${name}"`);
    return { data: null, error: httpError(404, { error: `preview: there is no edge function ${name}` }) };
  }
  const db = buildDb();
  if (paused(db, "fn:" + name)) return never<any>();
  if (failsAlways(db, "fn:" + name) || (getState() === "error" && listed(db.errorOn, db, "fn:" + name))) return { data: null, error: fnOffline() };
  // Smart Upload preview: the reading takes a few seconds, so a job can be seen running.
  if (name === "ocr-student-work") {
    await new Promise((r) => setTimeout(r, 5000));
    patchRow("student_work", opts?.body?.work_id, { status: "needs_review" });
    return { data: { success: true, detected_student_name: "Nguyễn Minh Anh", match_confidence: 0.92 }, error: null };
  }
  // Defend My Level: the last stage, then submitted (the test waits for the teacher)
  if (name === "cefr-defense" && SCREEN === "student-defend") {
    if (opts?.body?.action === "submit_stage") {
      await new Promise((r) => setTimeout(r, 300));
      defenseSent = true;
      return { data: { success: true, test: { status: "graded" } }, error: null };
    }
    return {
      data: defenseSent
        ? { claim: { claimed_level: "B1", status: "submitted" }, tests: [{ id: "t1", status: "graded" }], approved_level: null, teacher_level: null }
        : { claim: { claimed_level: "B1", status: "test_assigned" }, tests: [{ id: "t1", status: "in_progress", current_stage: 3, total_stages: 3, active_stage: {
            items: [{ id: "i1", skill: "reading", prompt: "Choose the best word: She ___ a book every night.", options: ["read", "reads", "reading"] }, { id: "i2", skill: "grammar", prompt: "Which sentence is correct?", options: ["He don't like fish.", "He doesn't like fish.", "He not like fish."] }],
            writing_tasks: [{ id: "w1", prompt: "Write two sentences about your weekend." }],
          } }], approved_level: null, teacher_level: null },
      error: null,
    };
  }
  if (name === "ocr-vocab-scan" && opts?.body?.approve) {
    patchRow("student_work", opts.body.work_id, { status: "approved" });
    return { data: { success: true, points_awarded: 6, entry_ids: (opts.body.words || []).map((_: string, i: number) => `e${i}`) }, error: null };
  }
  const fn = db.functions[name];
  if (!fn) {
    if (db.legacy) {
      loud(`no fixture for edge function "${name}" (an original screen: answered { data: null } as before)`);
      return { data: null, error: null };
    }
    loud(`no fixture for edge function "${name}" (answered with an error: add it to this screen's fixture)`);
    return { data: null, error: httpError(500, { error: `preview: no fixture for ${name}` }) };
  }
  const out: any = fn(opts?.body);
  // { httpError: [status, body] } becomes a real-looking FunctionsHttpError (its context is a Response)
  if (out && out.httpError) return { data: null, error: httpError(out.httpError[0], out.httpError[1]) };
  // { rawError } is handed back as it is: a request that never completed, or an answer with no readable body
  if (out && out.rawError) return { data: null, error: out.rawError };
  const r = copy(out);
  return out?.delay ? new Promise((res) => setTimeout(() => res({ data: r.data, error: r.error }), out.delay)) : r;
};

export const supabase: any = {
  from: (t: string) => new Query(t),
  rpc,
  functions: { invoke },
  auth: {
    getSession: () => Promise.resolve({ data: { session: currentSession() }, error: null }),
    getUser: () => Promise.resolve({ data: { user: currentSession()?.user ?? null }, error: null }),
    onAuthStateChange: (cb: any) => {
      authListeners.add(cb);
      setTimeout(() => cb("INITIAL_SESSION", currentSession()), 0);
      if (RECOVERY) setTimeout(() => { recovered = true; cb("PASSWORD_RECOVERY", session); }, 600);
      // C4 LI: while the reset form is open, &switch=1 another account signs in on this device; &switch=2 it signs out.
      if (RECOVERY && param("switch") === "1") setTimeout(() => cb("SIGNED_IN", { ...session, user: { ...user, id: "user-other", email: "other@example.invalid" } }), 1500);
      if (RECOVERY && param("switch") === "2") setTimeout(() => cb("SIGNED_OUT", null), 1500);
      return { data: { subscription: { unsubscribe() { authListeners.delete(cb); } } } };
    },
    signOut: () => Promise.resolve({ error: null }),
    refreshSession: () => Promise.resolve({ data: { session: currentSession() }, error: null }),
    // Made-up answers only (&login=ok|bad). No session is stored, so the page stays where it is.
    signInWithPassword: () => authAnswer({ user, session }),
    signInWithOtp: () => authAnswer({ user: null, session: null }),
    signInWithOAuth: () => authAnswer({ provider: "preview", url: "about:blank" }),
    signUp: () => authAnswer({ user, session: null }),
    resetPasswordForEmail: () => authAnswer({}),
    updateUser: () => authAnswer({ user }),
    verifyOtp: async () => {
      const res = await authAnswer({ user, session });
      if (!res.error && SCREEN === "parent-report-link") {
        otpSignedIn = true;
        authListeners.forEach((cb) => cb("SIGNED_IN", session));
      }
      return res;
    },
    mfa: {
      listFactors: () => Promise.resolve({ data: { all: [], totp: [] }, error: null }),
      getAuthenticatorAssuranceLevel: () => Promise.resolve({ data: { currentLevel: "aal1", nextLevel: "aal1" }, error: null }),
    },
  },
  storage: {
    from: () => ({
      getPublicUrl: (p: string) => ({ data: { publicUrl: isPicturePath(p) ? stubPicture(p) : `about:blank#${p}` } }),
      createSignedUrl: (p: string) => Promise.resolve({ data: { signedUrl: c4stuVideoUrl(p) ?? (isPicturePath(p) ? stubPicture(p) : `about:blank#${p}`) }, error: null }),
      createSignedUrls: (ps: string[]) => Promise.resolve({ data: (ps || []).map((p) => ({ path: p, signedUrl: isPicturePath(p) ? stubPicture(p) : `about:blank#${p}`, error: null })), error: null }),
      list: () => Promise.resolve({ data: [], error: null }),
      upload: () => {
        vuploadsTried += 1;
        if (VUPLOAD === "hang") return never();
        if (VUPLOAD === "fail" || (VUPLOAD === "fail-first" && vuploadsTried <= 4)) {
          return new Promise((r) => setTimeout(() => r({ data: null, error: { message: `preview: the upload failed (&vupload=${VUPLOAD})` } }), 250));
        }
        return new Promise((r) => setTimeout(() => r({ data: { path: "preview" }, error: null }), 250));
      },
      download: () => Promise.resolve({ data: new Blob(["x"]), error: null }),
      remove: () => Promise.resolve({ data: [], error: null }),
    }),
  },
  channel,
  removeChannel: () => Promise.resolve("ok"),
  removeAllChannels: () => Promise.resolve([]),
  getChannels: () => [],
};
export default supabase;
