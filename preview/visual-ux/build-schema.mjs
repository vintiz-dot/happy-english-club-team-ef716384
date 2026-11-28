// Builds preview/visual-ux/schema.generated.ts: every real table/view with its columns, every rpc and every
// edge function, so the fake client can refuse a name the real project does not have.
// Sources: src/integrations/supabase/types.ts (lags the live database: migrations are applied by hand) PLUS
// every supabase/migrations/*.sql (CREATE TABLE, ALTER TABLE ... ADD/DROP/RENAME COLUMN, CREATE VIEW,
// CREATE FUNCTION), and the folders of supabase/functions.
// Run from the repo root:  node preview/visual-ux/build-schema.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");

const tables = new Map(); // name -> Set(cols) | null (columns unknown)
const views = new Set();
const rpcs = new Set();
const add = (t, cols) => {
  if (!tables.has(t) || tables.get(t) === null) tables.set(t, new Set());
  const s = tables.get(t);
  if (s && cols) for (const c of cols) s.add(c);
};

// ---- types.ts -------------------------------------------------------------
const typesSrc = fs.readFileSync(path.join(root, "src/integrations/supabase/types.ts"), "utf8").split(/\r?\n/);
let section = null; // Tables | Views | Functions
let current = null;
let inRow = false;
let schemaDepth = 0;
for (const line of typesSrc) {
  if (/^  public: \{/.test(line)) schemaDepth++;
  if (schemaDepth !== 1) continue; // only the first public block (the second is Constants)
  const sec = line.match(/^    (Tables|Views|Functions|Enums|CompositeTypes): \{/);
  if (sec) { section = sec[1]; current = null; continue; }
  const name = line.match(/^      ([a-z_][a-z0-9_]*): \{/);
  if (name) {
    current = name[1];
    if (section === "Tables" || section === "Views") { add(current, []); if (section === "Views") views.add(current); }
    if (section === "Functions") rpcs.add(current);
    inRow = false;
    continue;
  }
  if ((section === "Tables" || section === "Views") && current) {
    if (/^        Row: \{/.test(line)) { inRow = true; continue; }
    if (inRow && /^        \}/.test(line)) { inRow = false; continue; }
    const col = inRow && line.match(/^          ([a-z_][a-z0-9_]*)\??: /);
    if (col) tables.get(current).add(col[1]);
  }
}

// ---- migrations ----------------------------------------------------------
const ident = String.raw`(?:"?(?:public|extensions)"?\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?`;
const splitTop = (s) => {
  const out = []; let depth = 0; let cur = ""; let q = false;
  for (const ch of s) {
    if (ch === "'") q = !q;
    if (!q && ch === "(") depth++;
    if (!q && ch === ")") depth--;
    if (!q && ch === "," && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
};
const bodyAfter = (src, start) => {
  // src[start] === "(" ; return the text up to the matching ")"
  let depth = 0; let q = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (ch === "'") q = !q;
    if (q) continue;
    if (ch === "(") depth++;
    if (ch === ")") { depth--; if (depth === 0) return src.slice(start + 1, i); }
  }
  return "";
};
const NOT_COLS = /^(constraint|primary|unique|foreign|check|exclude|like)\b/i;
const files = fs.readdirSync(path.join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort();
for (const f of files) {
  const raw = fs.readFileSync(path.join(root, "supabase/migrations", f), "utf8").replace(/--[^\n]*/g, "");
  // dollar-quoted bodies (functions, DO blocks) hold temp tables and CREATE TABLE text in strings: tables are
  // read with the bodies dropped (the function header stays)...
  const sql = raw.replace(/\$([a-zA-Z_]*)\$[\s\S]*?\$\1\$/g, "''");
  // ...but a column is often added inside a DO block ("add it if it is not there"), so ALTER TABLE is read from
  // the whole text. Leaning towards too many columns is safe: it only hides a mistake, never invents one.
  const alterSql = raw;
  let m;
  const createTable = new RegExp(String.raw`create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${ident}\s*\(`, "gi");
  // (CREATE TEMP TABLE does not match, so a function's scratch table is not counted)
  while ((m = createTable.exec(alterSql))) {
    const body = bodyAfter(alterSql, createTable.lastIndex - 1);
    const cols = splitTop(body).map((x) => x.trim()).filter((x) => x && !NOT_COLS.test(x)).map((x) => x.replace(/^"/, "").match(/^([a-zA-Z_][a-zA-Z0-9_]*)/)?.[1]).filter(Boolean);
    add(m[1], cols);
  }
  const alter = new RegExp(String.raw`alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${ident}\s+([^;]*);`, "gi");
  while ((m = alter.exec(alterSql))) {
    const t = m[1];
    for (const part of splitTop(m[2])) {
      const a = part.trim().match(/^add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/i);
      if (a && !/^(constraint|primary|unique|foreign|check)$/i.test(a[1])) { if (tables.has(t)) add(t, [a[1]]); continue; }
      const r = part.trim().match(/^rename\s+column\s+"?([a-zA-Z_][a-zA-Z0-9_]*)"?\s+to\s+"?([a-zA-Z_][a-zA-Z0-9_]*)"?/i);
      if (r && tables.get(t)) { tables.get(t).delete(r[1]); tables.get(t).add(r[2]); continue; }
      const d = part.trim().match(/^drop\s+column\s+(?:if\s+exists\s+)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/i);
      if (d && tables.get(t)) tables.get(t).delete(d[1]);
    }
  }
  const renameTable = new RegExp(String.raw`alter\s+table\s+(?:if\s+exists\s+)?${ident}\s+rename\s+to\s+"?([a-zA-Z_][a-zA-Z0-9_]*)"?`, "gi");
  while ((m = renameTable.exec(sql))) { if (tables.has(m[1])) { tables.set(m[2], tables.get(m[1])); } }
  const view = new RegExp(String.raw`create\s+(?:or\s+replace\s+)?(?:materialized\s+)?view\s+(?:if\s+not\s+exists\s+)?${ident}`, "gi");
  while ((m = view.exec(sql))) { if (!tables.has(m[1])) tables.set(m[1], null); views.add(m[1]); }
  const fn = new RegExp(String.raw`create\s+(?:or\s+replace\s+)?function\s+${ident}\s*\(`, "gi");
  while ((m = fn.exec(sql))) rpcs.add(m[1]);
}

// ---- edge functions ----------------------------------------------------
const functions = fs.readdirSync(path.join(root, "supabase/functions"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith("_") && fs.existsSync(path.join(root, "supabase/functions", d.name, "index.ts")))
  .map((d) => d.name).sort();

// ---- write -----------------------------------------------------------------
const tableObj = Object.fromEntries([...tables.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([t, s]) => [t, s === null ? null : [...s].sort()]));
const out = `// GENERATED by preview/visual-ux/build-schema.mjs from src/integrations/supabase/types.ts, supabase/migrations
// and supabase/functions. Do not edit; rerun the script. A table whose columns are null is a view the
// migrations create without types.ts knowing its columns: its columns are not checked.
export const SCHEMA_TABLES: Record<string, string[] | null> = ${JSON.stringify(tableObj)};
export const SCHEMA_VIEWS: string[] = ${JSON.stringify([...views].sort())};
export const SCHEMA_RPCS: string[] = ${JSON.stringify([...rpcs].sort())};
export const SCHEMA_FUNCTIONS: string[] = ${JSON.stringify(functions)};
`;
fs.writeFileSync(path.join(here, "schema.generated.ts"), out);
console.log(`tables ${tables.size}, views ${views.size}, rpcs ${rpcs.size}, functions ${functions.length}`);
