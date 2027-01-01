// Applies the database updates (supabase/migrations) that are not in yet on the hosted Supabase target
// (.github/workflows/deploy.yml when HEC_DEPLOY_TARGET="supabase"; owner, 8 Dec 2026: "Apply them on merge").
//
// On the default own-server target, database updates, hourly pre-migration backups, and functions run together on the
// server under one lock via /usr/local/sbin/hec-deploy-gate (`scripts/ci/deploy-own-server.mjs`).
//
//   SUPABASE_DB_URL=postgresql://... node scripts/ci/apply-migrations.mjs [--already-in "file file"] [--dry-run]
// HEC_PSQL replaces psql and HEC_MIGRATIONS_DIR the folder, in tests.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const LEDGER_FILE = "20261208200000_ops_migration_ledger.sql";
export const BY_HAND = /^\s*--\s*deploy:\s*by hand\b/im;
const NAME = /^[0-9]{14}_[A-Za-z0-9_.-]+\.sql$/;
const LOCK_WAIT = "set lock_timeout = '15s'";
export const CLASS_RECORDINGS_BUSY_SQL = `
SELECT count(*) FROM public.class_recordings
 WHERE status IN ('recording', 'uploading')
   AND coalesce(updated_at, started_at) > now() - interval '2 hours'
`.trim();
export const LARK_UPLOADS_BUSY_SQL = `
SELECT count(*) FROM public.lark_raw_uploads
 WHERE state IN ('uploading', 'processing')
   AND updated_at > now() - interval '30 minutes'
`.trim();

/** Counts active lesson recordings and Lark uploads without querying relations that do not exist yet. */
export function countActiveRecordingJobs(ask) {
  let total = 0;
  if (ask("SELECT to_regclass('public.class_recordings') IS NOT NULL")[0] === "t") {
    total += Number(ask(CLASS_RECORDINGS_BUSY_SQL)[0] || "0");
  }
  if (ask("SELECT to_regclass('public.lark_raw_uploads') IS NOT NULL")[0] === "t") {
    total += Number(ask(LARK_UPLOADS_BUSY_SQL)[0] || "0");
  }
  return total;
}

/** The migration files of a folder, in name order (the order they were written in). */
export function migrationFiles(dir) {
  return readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
}

/** True when the file opens and closes its own transaction (then it runs as written). */
export function ownTransaction(sql) {
  return /^\s*(BEGIN|START\s+TRANSACTION)\s*;/im.test(sql) && /^\s*(COMMIT|END)\s*;/im.test(sql);
}

/** True when the file asks to be pasted by hand: "-- deploy: by hand" in its first 10 lines. */
export function byHand(sql) {
  return BY_HAND.test(String(sql).split("\n").slice(0, 10).join("\n"));
}

/** The files to apply, in order, and the ones left for pasting by hand. */
export function pending(files, inLedger, readSql) {
  const have = new Set(inLedger);
  const apply = [], hand = [];
  for (const f of files) {
    if (have.has(f)) continue;
    (byHand(readSql(f)) ? hand : apply).push(f);
  }
  return { apply, hand };
}

/** The INSERT that records a file. Values are checked, so they are safe as literals. */
export function ledgerInsert(file, sha256, how, runUrl) {
  if (!NAME.test(file)) throw new Error(`not a migration file name: ${file}`);
  if (sha256 !== null && !/^[0-9a-f]{64}$/.test(sha256)) throw new Error("bad sha256");
  if (!["deploy", "by hand"].includes(how)) throw new Error("bad how");
  const run = runUrl && /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/[0-9]+$/.test(runUrl) ? `'${runUrl}'` : "NULL";
  return `INSERT INTO public.ops_migration_ledger (file, sha256, how, run_url) VALUES ('${file}', ${sha256 ? `'${sha256}'` : "NULL"}, '${how}', ${run}) ON CONFLICT (file) DO NOTHING`;
}

const PG_OBJECT_KIND_RE =
  /\b(?:relation|table|column|constraint|index|function|procedure|type|domain|schema|role|user|trigger|policy|sequence|view|database|extension)\s+$/i;
const PG_SAFE_IDENT_RE = /^"[A-Za-z0-9_.$]+"$/;

function scrubPsqlLine(line) {
  let out = "";
  const n = line.length;
  let i = 0;
  while (i < n) {
    const ch = line[i];
    if (ch === "'") {
      const isEscape = i > 0 && (line[i - 1] === "E" || line[i - 1] === "e") && (i === 1 || !/[A-Za-z0-9]/.test(line[i - 2]));
      let j = i + 1;
      let closed = false;
      while (j < n) {
        if (isEscape && line[j] === "\\" && j + 1 < n) {
          j += 2;
          continue;
        }
        if (line[j] === "'") {
          if (j + 1 < n && line[j + 1] === "'") {
            j += 2;
            continue;
          }
          closed = true;
          break;
        }
        j += 1;
      }
      if (closed) {
        out += "'…'";
        i = j + 1;
        continue;
      }
      out += '"…"';
      break;
    }
    if (ch === '"') {
      let j = i + 1;
      let closed = false;
      while (j < n) {
        if (line[j] === '"') {
          if (j + 1 < n && line[j + 1] === '"') {
            j += 2;
            continue;
          }
          closed = true;
          break;
        }
        j += 1;
      }
      if (closed) {
        const token = line.slice(i, j + 1);
        const before = line.slice(0, i);
        out += PG_OBJECT_KIND_RE.test(before) && PG_SAFE_IDENT_RE.test(token) ? token : '"…"';
        i = j + 1;
        continue;
      }
      out += '"…"';
      break;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** The useful part of psql's error output: only ERROR, FATAL, LINE <n>, and psql: error: lines without file paths or literal values. */
export function psqlError(stderr) {
  const lines = [];
  for (const raw of String(stderr ?? "").split(/\r?\n/)) {
    const s = /^\s*psql:\s*error:/i.test(raw)
      ? raw.trim()
      : raw.replace(/^\s*psql:.*?:\d+:\s*/i, "").trim();
    if (!s) continue;
    const lineMatch = /^LINE\s+(\d+):/i.exec(s);
    if (lineMatch) {
      lines.push(`LINE ${lineMatch[1]}`);
      continue;
    }
    if (!/^(?:ERROR|FATAL|psql:\s*error):/i.test(s)) {
      continue;
    }
    const p0Match = /^(ERROR|FATAL):\s*(P0[0-9A-Z]{3})\s*:/i.exec(s);
    if (p0Match) {
      lines.push(`${p0Match[1].toUpperCase()}: ${p0Match[2].toUpperCase()}: the update stopped itself (RAISE)`);
      continue;
    }
    const normalized = s.replace(
      /\b(ERROR|FATAL):\s*(P0[0-9A-Z]{3})\s*:.*$/i,
      (_, lvl, code) => `${String(lvl).toUpperCase()}: ${String(code).toUpperCase()}: the update stopped itself (RAISE)`,
    );
    lines.push(scrubPsqlLine(normalized));
  }
  return lines.join(" ").replace(/\s+/g, " ").slice(0, 400) || "psql failed without saying why";
}

function annotate(kind, title, msg) {
  console.log(`::${kind} title=${title}::${msg.replace(/\r?\n/g, " ")}`);
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(1, Math.trunc(ms)));
}

const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const url = process.env.SUPABASE_DB_URL ?? "";
  const psqlBin = process.env.HEC_PSQL || "psql";
  const dir = process.env.HEC_MIGRATIONS_DIR || join(process.cwd(), "supabase", "migrations");
  const dry = process.argv.includes("--dry-run");
  const ai = process.argv.indexOf("--already-in");
  const alreadyIn = ai > 0 ? String(process.argv[ai + 1] ?? "").split(/[\s,]+/).filter(Boolean) : [];
  const runUrl = process.env.GITHUB_RUN_ID && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL || "https://github.com"}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : null;
  const summary = [];
  const done = (code) => {
    if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Database updates\n${summary.join("\n")}\n`); } catch { /* the log has it */ } }
    process.exit(code);
  };

  if (!url) {
    annotate("error", "No database key", "Database updates were not applied: add the repository secret SUPABASE_DB_URL (Supabase, Connect, Session pooler, with the database password put in), then press Re-run failed jobs. docs/DEPLOYS.md");
    done(1);
  }

  const psql = (args) => spawnSync(psqlBin, ["-X", "-q", "-w", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-d", url, ...args], {
    encoding: "utf8", env: { ...process.env, PGCONNECT_TIMEOUT: "20", PGAPPNAME: "hec-deploy" }, maxBuffer: 16 * 1024 * 1024,
  });
  const ask = (sql) => {
    const r = psql(["-A", "-t", "-c", sql]);
    if (r.status !== 0) throw new Error(psqlError(r.stderr || r.error?.message));
    return r.stdout.split("\n").map((l) => l.trim()).filter(Boolean);
  };

  const waitQuiet = () => {
    const pollMs = Math.max(50, Math.round(Number(process.env.HEC_BUSY_POLL_S || 15) * 1000));
    const maxMs = Math.max(pollMs, Math.round(Number(process.env.HEC_BUSY_TIMEOUT_S || 18000) * 1000));
    const t0 = Date.now();
    let announced = false;
    while (true) {
      const busy = countActiveRecordingJobs(ask);
      if (!busy) return;
      if (Date.now() - t0 >= maxMs) {
        throw new Error("a lesson is on, run again later");
      }
      if (!announced) {
        console.error(`Waiting while ${busy} recording/upload job(s) finish...`);
        announced = true;
      }
      sleepSync(Math.min(pollMs, maxMs - (Date.now() - t0)));
    }
  };

  const files = migrationFiles(dir);
  const readSql = (f) => readFileSync(join(dir, f), "utf8");
  const sha = (f) => createHash("sha256").update(readFileSync(join(dir, f))).digest("hex");

  const applyFile = (f) => {
    const own = ownTransaction(readSql(f));
    const insert = ledgerInsert(f, sha(f), "deploy", runUrl);
    const r = own
      ? psql(["-c", LOCK_WAIT, "-f", join(dir, f)])
      : psql(["-1", "-c", LOCK_WAIT, "-f", join(dir, f), "-c", insert]);
    if (r.status !== 0) return { error: psqlError(r.stderr || r.error?.message), own };
    if (own) {
      const w = psql(["-c", insert]);
      if (w.status !== 0) return { error: `it was applied, but its record could not be written: ${psqlError(w.stderr)}`, recorded: false };
    }
    return null;
  };

  let ledger;
  try {
    const there = ask("SELECT to_regclass('public.ops_migration_ledger') IS NOT NULL")[0] === "t";
    if (!there) {
      if (!files.includes(LEDGER_FILE)) throw new Error(`${LEDGER_FILE} is not in this commit`);
      console.log(`First automatic database update: ${LEDGER_FILE} makes the record of what is in, with the catch-up.`);
      if (dry) { console.log("Then every file not in the catch-up is applied, in name order."); done(0); }
      waitQuiet();
      {
        const bad = applyFile(LEDGER_FILE);
        if (bad) { annotate("error", "Database update failed", `${LEDGER_FILE}: ${bad.error}. Nothing was applied. Press Re-run failed jobs; if it repeats, the message says what to fix.`); done(1); }
        summary.push(`- ${LEDGER_FILE}: the record of what is in, with the catch-up`);
      }
    }
    ledger = ask("SELECT file FROM public.ops_migration_ledger ORDER BY file");
  } catch (e) {
    annotate("error", "Database not reached", `Database updates were not applied: ${e.message}. If it says password or authentication, the repository secret SUPABASE_DB_URL is wrong (Supabase, Connect, Session pooler); otherwise press Re-run failed jobs.`);
    done(1);
  }

  for (const f of alreadyIn) {
    if (!NAME.test(f) || !files.includes(f)) { annotate("error", "Not a database update", `"${f.slice(0, 80)}" is not a file in supabase/migrations.`); done(1); }
    if (ledger.includes(f)) continue;
    if (!dry) {
      const r = psql(["-c", ledgerInsert(f, sha(f), "by hand", runUrl)]);
      if (r.status !== 0) { annotate("error", "Database update not recorded", `${f}: ${psqlError(r.stderr)}`); done(1); }
    }
    ledger.push(f);
    summary.push(`- ${f}: recorded as already in (pasted by hand)`);
    console.log(`${f}: recorded as already in.`);
  }

  const { apply: todo, hand } = pending(files, ledger, readSql);
  for (const f of hand) {
    annotate("warning", "Database update left for pasting", `${f} says "deploy: by hand": paste it in the SQL editor when it is time, then run the deploy with it under "already in".`);
    summary.push(`- ${f}: left for pasting by hand`);
  }
  if (!todo.length) { console.log("Every database update on main is in."); if (!summary.length) summary.push("- every file is in"); done(0); }
  console.log(`To apply, in order: ${todo.join(", ")}`);
  if (dry) done(0);

  try {
    waitQuiet();
  } catch (e) {
    annotate("error", "Database busy with lesson recording", e instanceof Error ? e.message : String(e));
    done(1);
  }

  for (const [i, f] of todo.entries()) {
    const bad = applyFile(f);
    if (bad) {
      const after = todo.length - i - 1;
      const lock = /lock timeout/i.test(bad.error);
      const what = bad.recorded === false
        ? `${f}: ${bad.error}. Run the deploy with it under "already in" so it is not applied twice.`
        : `${f}: ${bad.error}. None of it is in (it ran in one transaction)${after === 1 ? ", and the file after it was not applied" : after ? `, and the ${after} files after it were not applied` : ""}. ${lock
          ? "The database was busy: press Re-run failed jobs when the school is quiet."
          : /already exists/i.test(bad.error)
            ? `If it was pasted by hand already, run the deploy with it under "already in". Otherwise fix the file on main: it never ran, so it may be changed.`
            : "Fix the file on main (it never ran, so it may be changed) and merge; the next deploy applies it."}`;
      annotate("error", "Database update failed", what);
      summary.push(`- ${f}: FAILED`);
      done(1);
    }
    console.log(`${f}: applied.`);
    summary.push(`- ${f}: applied`);
  }
  done(0);
}
