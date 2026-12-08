// Admin > Fix it, the database check (owner, 8 Dec 2026: "i need every fix available through the app").
//
// Migrations are pasted into the Supabase SQL editor by hand, and a pasted file leaves no record: Supabase's own list
// (supabase_migrations.schema_migrations) stops at 20261125164245. So the page cannot ask the database which files it
// has. Instead it asks whether the database holds what each file makes. This module reads every file in
// supabase/migrations at build time and writes, per file, a few "markers":
//
//   ["f",  schema, name, sha256 (16)]   a function whose body, as written in the file, is in the database
//   ["fx", schema, name]                a function that exists (body not comparable: SQL-standard or C)
//   ["t",  schema, name]                a table        ["v", schema, name]   a view
//   ["i",  schema, name]                an index       ["ty", schema, name]  a type
//   ["c",  schema, table, column]       a column       ["e", schema, type, value]  an enum value
//   ["tr", schema, table, name]         a trigger      ["p", schema, table, name]  a row policy
//   ["fc", schema, name, text]          a function a DO block patched, whose definition the block checks holds text
//
// The files are replayed in order. A function's body marker goes to the LAST file that writes it (an older body in
// the database means that file was not pasted). A later DO block that rewrites a function from its stored definition
// (pg_get_functiondef, or a CREATE inside EXECUTE) leaves that function with no body marker, since its body cannot be
// known here; when the block checks its own work ("definition NOT LIKE '%text%' -> RAISE") that text is the marker.
// Anything else counts only for the file that made it while it did not exist yet, and only if no later file drops
// it: "it exists" proves nothing about a file that merely re-creates it. A file left with no markers either had
// everything it made replaced by later files, or changes only data or permissions, which cannot be checked.
//
// The page sends the markers of the files Supabase has no record of to ops_schema_check (migration
// 20261208180000_ops_schema_check.sql), which answers 1 (there), 0 (not there) or 2 (a function with another body).
// Bodies are compared without comments and without any whitespace, here and in the database alike, so a body pasted
// from Windows or without its comment lines (production's is_teacher_of_class, 8 Dec 2026) still matches.
//
// Kept as plain JS: the vite plugin at the bottom runs it at build time, and scripts/migrationCheck.test.ts and
// scripts/pgtest/ops-schema-check.test.mjs run it directly.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * sha256 hex of a function body with its comments and all whitespace taken out, exactly as ops_schema_check does in
 * the database: '--' to the end of the line, then '/* ... *\/' (shortest), then every whitespace character. Production
 * holds some bodies without their comment lines (is_teacher_of_class, 8 Dec 2026) and some pasted from Windows.
 */
export function normBody(body) {
  return body.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, "");
}
export function bodyHash(body) {
  return createHash("sha256").update(normBody(body), "utf8").digest("hex");
}

const identChar = /[A-Za-z0-9_$]/;

/**
 * Splits SQL into top-level statements. Each comes back as `code` (comments dropped, every string literal replaced
 * by a placeholder 'S<n>' or $Q<n>$, double-quoted identifiers kept) and `lits`, the literals' values in order.
 */
export function splitSql(text) {
  const out = [];
  let code = "";
  let lits = [];
  const flush = () => {
    const c = code.replace(/\s+/g, " ").trim();
    if (c) out.push({ code: c, lits });
    code = "";
    lits = [];
  };
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === "-" && next === "-") {
      const end = text.indexOf("\n", i);
      i = end < 0 ? n : end + 1;
      code += " ";
      continue;
    }
    if (ch === "/" && next === "*") {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (text[i] === "/" && text[i + 1] === "*") { depth++; i += 2; }
        else if (text[i] === "*" && text[i + 1] === "/") { depth--; i += 2; }
        else i++;
      }
      code += " ";
      continue;
    }
    if (ch === "'") {
      const prev = code.slice(-1);
      const escaped = /[eE]/.test(prev) && !identChar.test(code.slice(-2, -1) || " ");
      if (escaped) code = code.slice(0, -1);
      let val = "";
      i++;
      while (i < n) {
        const c = text[i];
        if (escaped && c === "\\" && i + 1 < n) {
          const e = text[i + 1];
          val += e === "n" ? "\n" : e === "t" ? "\t" : e === "r" ? "\r" : e;
          i += 2;
          continue;
        }
        if (c === "'") {
          if (text[i + 1] === "'") { val += "'"; i += 2; continue; }
          i++;
          break;
        }
        val += c;
        i++;
      }
      code += `'S${lits.length}'`;
      lits.push(val);
      continue;
    }
    if (ch === '"') {
      const end = text.indexOf('"', i + 1);
      // "" inside a quoted identifier is one quote; walk pairs.
      let j = i + 1;
      while (j < n) {
        if (text[j] === '"') {
          if (text[j + 1] === '"') { j += 2; continue; }
          break;
        }
        j++;
      }
      code += text.slice(i, (end < 0 ? n : j) + 1);
      i = (end < 0 ? n : j) + 1;
      continue;
    }
    if (ch === "$" && !identChar.test(code.slice(-1) || " ")) {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(text.slice(i, i + 64));
      if (m) {
        const tag = m[0];
        const start = i + tag.length;
        const end = text.indexOf(tag, start);
        const stop = end < 0 ? n : end;
        code += `$Q${lits.length}$`;
        lits.push(text.slice(start, stop));
        i = end < 0 ? n : end + tag.length;
        continue;
      }
    }
    if (ch === ";") {
      flush();
      i++;
      continue;
    }
    code += ch;
    i++;
  }
  flush();
  return out;
}

const ID = String.raw`(?:"(?:[^"]|"")+"|[A-Za-z_][A-Za-z0-9_$]*)`;
const QID = String.raw`${ID}(?:\s*\.\s*${ID})?`;

/** An identifier as Postgres stores it: quoted keeps its case, unquoted folds to lower case. */
export function ident(s) {
  const t = s.trim();
  return t.startsWith('"') ? t.slice(1, -1).replace(/""/g, '"') : t.toLowerCase();
}

/** "schema.name" or "name" -> [schema, name], schema public by default. */
export function qualified(s) {
  const parts = [];
  const re = new RegExp(ID, "g");
  let m;
  while ((m = re.exec(s))) parts.push(ident(m[0]));
  return parts.length >= 2 ? [parts[0], parts[1]] : ["public", parts[0]];
}

/** Top-level comma split (not inside parentheses). */
function topLevelSplit(s) {
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

const NOT_COLUMN = new Set(["constraint", "primary", "unique", "foreign", "check", "exclude"]);
const re = (src) => new RegExp(src, "i");
const RX = {
  fn: re(String.raw`^create (?:or replace )?(?:function|procedure) (${QID}) ?\(`),
  fnBody: re(String.raw`\bas \$Q(\d+)\$`),
  fnSingle: re(String.raw`\bas 'S(\d+)'(?! ?,)`),
  table: re(String.raw`^create (?:unlogged )?table (?:if not exists )?(${QID})`),
  tempTable: re(String.raw`^create (?:(?:global|local) )?(?:temporary|temp) table`),
  alterTable: re(String.raw`^alter table (?:if exists )?(?:only )?(${QID}) (.*)$`),
  dropTable: re(String.raw`^drop table (?:if exists )?(.*?)(?: cascade| restrict)?$`),
  view: re(String.raw`^create (?:or replace )?(?:temp(?:orary)? )?(?:recursive )?(?:materialized )?view (?:if not exists )?(${QID})`),
  dropView: re(String.raw`^drop (?:materialized )?view (?:if exists )?(.*?)(?: cascade| restrict)?$`),
  index: re(String.raw`^create (?:unique )?index (?:concurrently )?(?:if not exists )?(${ID}) on (?:only )?(${QID})`),
  dropIndex: re(String.raw`^drop index (?:concurrently )?(?:if exists )?(.*?)(?: cascade| restrict)?$`),
  trigger: re(String.raw`^create (?:or replace )?(?:constraint )?trigger (${ID}) .*?\bon (${QID})`),
  dropTrigger: re(String.raw`^drop trigger (?:if exists )?(${ID}) on (${QID})`),
  policy: re(String.raw`^create policy (${ID}) on (${QID})`),
  dropPolicy: re(String.raw`^drop policy (?:if exists )?(${ID}) on (${QID})`),
  type: re(String.raw`^create type (${QID})`),
  dropType: re(String.raw`^drop type (?:if exists )?(.*?)(?: cascade| restrict)?$`),
  enumAdd: re(String.raw`^alter type (${QID}) add value (?:if not exists )?'S(\d+)'`),
  dropFn: re(String.raw`^drop (?:function|procedure) (?:if exists )?(.*?)(?: cascade| restrict)?$`),
};

/** The names in a DROP list ("a, b.c(int, text), d"), qualified, without argument lists. */
function dropNames(list) {
  return topLevelSplit(list).map((p) => qualified(p.replace(/\(.*$/s, "")));
}

/**
 * Everything one statement makes or removes, in order: {op: "make" | "drop", key: [...]}; a function body as
 * {op: "body", key: ["f", schema, name], hash}. Keys are the marker arrays without the hash.
 */
export function effectsOf(stmt) {
  const { code, lits } = stmt;
  const out = [];
  let m;
  if ((m = RX.fn.exec(code))) {
    const [s, name] = qualified(m[1]);
    const key = ["f", s, name];
    const body = RX.fnBody.exec(code);
    const single = RX.fnSingle.exec(code);
    if (body) out.push({ op: "body", key, hash: bodyHash(lits[Number(body[1])]) });
    else if (single) out.push({ op: "body", key, hash: bodyHash(lits[Number(single[1])]) });
    else out.push({ op: "body", key, hash: null });
    return out;
  }
  if (RX.tempTable.test(code)) return out;
  if ((m = RX.table.exec(code))) {
    out.push({ op: "make", key: ["t", ...qualified(m[1])] });
    return out;
  }
  if ((m = RX.alterTable.exec(code))) {
    const [s, t] = qualified(m[1]);
    for (const action of topLevelSplit(m[2])) {
      let a;
      // "add [column] [if not exists] x" is a column unless, without COLUMN, x is CONSTRAINT / PRIMARY / ...
      if ((a = re(String.raw`^add (column )?(?:if not exists )?(${ID})`).exec(action))) {
        if (a[1] || !NOT_COLUMN.has(ident(a[2]))) out.push({ op: "make", key: ["c", s, t, ident(a[2])] });
      } else if ((a = re(String.raw`^drop (column )?(?:if exists )?(${ID})`).exec(action))) {
        if (a[1] || !NOT_COLUMN.has(ident(a[2]))) out.push({ op: "drop", key: ["c", s, t, ident(a[2])] });
      } else if ((a = re(String.raw`^rename (?:column )?(${ID}) to (${ID})$`).exec(action)) && !/^rename constraint/i.test(action)) {
        out.push({ op: "drop", key: ["c", s, t, ident(a[1])] });
        out.push({ op: "make", key: ["c", s, t, ident(a[2])] });
      } else if ((a = re(String.raw`^rename to (${ID})$`).exec(action))) {
        out.push({ op: "drop", key: ["t", s, t] });
        out.push({ op: "make", key: ["t", s, ident(a[1])] });
      }
    }
    return out;
  }
  if ((m = RX.dropTable.exec(code))) {
    for (const [s, t] of dropNames(m[1])) out.push({ op: "drop", key: ["t", s, t] });
    return out;
  }
  if ((m = RX.view.exec(code))) {
    out.push({ op: "make", key: ["v", ...qualified(m[1])] });
    return out;
  }
  if ((m = RX.dropView.exec(code))) {
    for (const [s, v] of dropNames(m[1])) out.push({ op: "drop", key: ["v", s, v] });
    return out;
  }
  if ((m = RX.index.exec(code))) {
    const [s] = qualified(m[2]);
    out.push({ op: "make", key: ["i", s, ident(m[1])] });
    return out;
  }
  if ((m = RX.dropIndex.exec(code))) {
    for (const [s, i] of dropNames(m[1])) out.push({ op: "drop", key: ["i", s, i] });
    return out;
  }
  if ((m = RX.trigger.exec(code))) {
    out.push({ op: "make", key: ["tr", ...qualified(m[2]), ident(m[1])] });
    return out;
  }
  if ((m = RX.dropTrigger.exec(code))) {
    out.push({ op: "drop", key: ["tr", ...qualified(m[2]), ident(m[1])] });
    return out;
  }
  if ((m = RX.policy.exec(code))) {
    out.push({ op: "make", key: ["p", ...qualified(m[2]), ident(m[1])] });
    return out;
  }
  if ((m = RX.dropPolicy.exec(code))) {
    out.push({ op: "drop", key: ["p", ...qualified(m[2]), ident(m[1])] });
    return out;
  }
  if ((m = RX.enumAdd.exec(code))) {
    out.push({ op: "make", key: ["e", ...qualified(m[1]), lits[Number(m[2])]] });
    return out;
  }
  if ((m = RX.type.exec(code))) {
    out.push({ op: "make", key: ["ty", ...qualified(m[1])] });
    return out;
  }
  if ((m = RX.dropType.exec(code))) {
    for (const [s, t] of dropNames(m[1])) out.push({ op: "drop", key: ["ty", s, t] });
    return out;
  }
  if ((m = RX.dropFn.exec(code))) {
    for (const [s, f] of dropNames(m[1])) out.push({ op: "drop", key: ["f", s, f] });
    return out;
  }
  return out;
}

const k = (key) => JSON.stringify(key);

/**
 * The function names a DO block may rewrite: when one of its bodies reads a stored definition (pg_get_functiondef) or
 * creates a function itself (inside EXECUTE), every name in it is a candidate. Over-counting only loses a marker.
 */
/**
 * What a DO block promises about a function it patched: its own check that the stored definition now holds a piece
 * of text (`pg_get_functiondef('public.f(..)'::regprocedure) NOT LIKE '%text%'` then RAISE), as
 * ["fc", schema, name, text]. The database answers 1 when the definition holds it.
 */
export function promisesOf(stmt) {
  if (!/^do\b/i.test(stmt.code)) return [];
  const out = [];
  const rx = /pg_get_functiondef\(\s*'((?:[A-Za-z_][A-Za-z0-9_]*\.)?[A-Za-z_][A-Za-z0-9_]*)\([^']*\)'::regprocedure\s*\)\s+NOT\s+LIKE\s+'%((?:[^'%]|'')+)%'/gi;
  for (const lit of stmt.lits) {
    for (const m of lit.matchAll(rx)) {
      const [s, name] = qualified(m[1]);
      out.push(["fc", s, name, m[2].replace(/''/g, "'")]);
    }
  }
  return out;
}

export function patchedBy(stmt) {
  if (!/^do\b/i.test(stmt.code)) return [];
  const names = new Set();
  for (const lit of stmt.lits) {
    if (!/pg_get_functiondef|create\s+(?:or\s+replace\s+)?(?:function|procedure)/i.test(lit)) continue;
    for (const m of lit.matchAll(/[A-Za-z_][A-Za-z0-9_$]*/g)) names.add(m[0].toLowerCase());
  }
  return [...names];
}

/**
 * Replays the files in order and gives each its markers. `files` = [{file, sql}] in the order they apply.
 * Returns [{file, version, markers, makes}] where `makes` names what the file adds, for the page's words.
 */
export function markersOf(files) {
  const alive = new Map(); // key -> file that made it while it did not exist (or null: re-made, proves nothing)
  const lastBody = new Map(); // ["f", s, name] -> {file, hash}
  const promises = new Map(); // ["fc", s, name, text] -> file whose patch promised it
  const byFile = new Map(files.map((f) => [f.file, { makes: new Set(), changes: 0 }]));
  const forget = (name) => {
    for (const kk of [...lastBody.keys()]) if (JSON.parse(kk)[2] === name) lastBody.delete(kk);
    for (const kk of [...promises.keys()]) if (JSON.parse(kk)[2] === name) promises.delete(kk);
  };
  const dropKey = (key) => {
    alive.delete(k(key));
    if (key[0] === "t") {
      // A dropped table takes its columns, triggers, policies and (most) indexes with it.
      for (const kk of [...alive.keys()]) {
        const kj = JSON.parse(kk);
        if (["c", "tr", "p"].includes(kj[0]) && kj[1] === key[1] && kj[2] === key[2]) alive.delete(kk);
      }
    }
    if (key[0] === "f") forget(key[2]);
  };
  for (const { file, sql } of files) {
    const existedAtStart = new Set(alive.keys());
    const info = byFile.get(file);
    for (const stmt of splitSql(sql)) {
      const patched = patchedBy(stmt);
      for (const name of patched) forget(name);
      for (const p of promisesOf(stmt)) promises.set(k(p), file);
      const effects = effectsOf(stmt);
      info.changes += effects.length + (patched.length ? 1 : 0);
      for (const e of effects) {
        if (e.op === "body") {
          forget(e.key[2]);
          lastBody.set(k(e.key), { file, hash: e.hash });
          info.makes.add(e.key[2]);
        } else if (e.op === "make") {
          const kk = k(e.key);
          if (!alive.has(kk)) alive.set(kk, existedAtStart.has(kk) ? null : file);
          if (e.key[0] === "t" || e.key[0] === "v") info.makes.add(e.key[2]);
        } else if (e.op === "drop") {
          dropKey(e.key);
        }
      }
    }
  }
  const markers = new Map(files.map((f) => [f.file, []]));
  for (const [kk, owner] of alive) if (owner) markers.get(owner).push(JSON.parse(kk));
  for (const [kk, { file, hash }] of lastBody) {
    const key = JSON.parse(kk);
    // 16 hex characters (64 bits) are plenty to tell bodies apart and keep the page's list small.
    markers.get(file).push(hash ? [...key, hash.slice(0, 16)] : ["fx", key[1], key[2]]);
  }
  for (const [kk, file] of promises) markers.get(file).push(JSON.parse(kk));
  return files.map(({ file }) => ({
    file,
    version: file.split("_")[0],
    markers: markers.get(file).sort((a, b) => k(a).localeCompare(k(b))),
    makes: [...byFile.get(file).makes].sort(),
    // Schema changes the file makes; a file with changes but no markers had them all replaced by later files.
    changes: byFile.get(file).changes,
  }));
}

/** The manifest for a migrations folder: every .sql file in name order. */
export function buildManifest(dir) {
  const names = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  return markersOf(names.map((file) => ({ file, sql: readFileSync(join(dir, file), "utf8") })));
}

const VIRTUAL = "virtual:hec-migration-check";
const SQL_PREFIX = "virtual:hec-migration-sql/";

/**
 * Vite plugin: `import("virtual:hec-migration-check")` gives { files, loadSql }. `files` is the manifest (markers and
 * what each file makes, NOT the SQL); `loadSql(file)` loads one file's SQL as its own small chunk, so the page's Copy
 * SQL button fetches only the file asked for. Only Admin > Fix it imports it, lazily.
 */
export function migrationCheck({ dir }) {
  return {
    name: "hec-migration-check",
    resolveId(id) {
      if (id === VIRTUAL) return "\0" + VIRTUAL;
      if (id.startsWith(SQL_PREFIX)) return "\0" + id;
      return null;
    },
    load(id) {
      if (id === "\0" + VIRTUAL) {
        const files = buildManifest(dir);
        const loaders = files
          .map((f) => `  ${JSON.stringify(f.file)}: () => import(${JSON.stringify(SQL_PREFIX + f.file)}),`)
          .join("\n");
        return [
          `export const files = ${JSON.stringify(files)};`,
          `const loaders = {\n${loaders}\n};`,
          `export async function loadSql(file) { const l = loaders[file]; return l ? (await l()).default : null; }`,
        ].join("\n");
      }
      if (id.startsWith("\0" + SQL_PREFIX)) {
        const file = id.slice(1 + SQL_PREFIX.length);
        if (!/^[0-9]{14}_[A-Za-z0-9_.-]+\.sql$/.test(file)) throw new Error(`not a migration file: ${file}`);
        return `export default ${JSON.stringify(readFileSync(join(dir, file), "utf8"))};`;
      }
      return null;
    },
  };
}
