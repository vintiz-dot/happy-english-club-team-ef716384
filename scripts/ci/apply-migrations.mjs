// Applies the database updates (supabase/migrations) that are not in yet (.github/workflows/deploy.yml; owner, 8 Dec
// 2026: "Apply them on merge").
//
// Which files are in is the table public.ops_migration_ledger, one row per file (it is made, with the catch-up of
// everything pasted by hand before, by 20261208200000_ops_migration_ledger.sql, which this applies first when the
// table is not there). Every other file is applied in name order, one at a time, then recorded:
//   - a file without its own BEGIN/COMMIT runs in one transaction together with its ledger row, so it is all in and
//     recorded, or none of it is;
//   - a file with its own BEGIN/COMMIT runs as one transaction, then its row is written;
//   - each waits at most 15 s for a lock, so a busy table makes it fail and retry later rather than block the school;
//   - waits while a lesson is being recorded or a Lark upload is moving before applying updates;
//   - the first failure stops the run: nothing after it is applied (a later file may need it).
//
// Where updates go is chosen by ONE setting (HEC_DEPLOY_TARGET, scripts/ci/deploy-target.mjs):
//   - "supabase" (or unset): runs psql directly against SUPABASE_DB_URL;
//   - "own-server":          invokes /usr/local/sbin/hec-deploy-gate over restricted SSH (runs as postgres).
//
//   SUPABASE_DB_URL=postgresql://... node scripts/ci/apply-migrations.mjs [--already-in "file file"] [--dry-run]
// HEC_PSQL replaces psql and HEC_MIGRATIONS_DIR the folder, in tests.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveDeployTarget } from "./deploy-target.mjs";
import { openGateClient } from "./own-server-gate.mjs";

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

/** The useful part of psql's error output: "ERROR: ..." lines without the file path, at most 400 characters. */
export function psqlError(stderr) {
  const lines = String(stderr ?? "").split("\n").map((l) => l.replace(/^(?:hec-deploy-gate:\s*|psql:[^:]*:\d+:\s*)/, "").trim()).filter(Boolean);
  const keep = lines.filter((l) => /^(ERROR|DETAIL|HINT|CONTEXT|FATAL|LINE \d+):/.test(l) || /could not|connection|timeout|mismatch|Migration file/i.test(l));
  return (keep.length ? keep : lines).join(" ").replace(/\s+/g, " ").slice(0, 400) || "psql failed without saying why";
}

function annotate(kind, title, msg) {
  console.log(`::${kind} title=${title}::${msg.replace(/\r?\n/g, " ")}`);
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(1, Math.trunc(ms)));
}

const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const dir = process.env.HEC_MIGRATIONS_DIR || join(process.cwd(), "supabase", "migrations");
  const dry = process.argv.includes("--dry-run");
  const ai = process.argv.indexOf("--already-in");
  const alreadyIn = ai > 0 ? String(process.argv[ai + 1] ?? "").split(/[\s,]+/).filter(Boolean) : [];
  const runUrl = process.env.GITHUB_RUN_ID && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL || "https://github.com"}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : null;
  const summary = [];
  let gateClient = null;
  const done = (code) => {
    if (gateClient) {
      try { gateClient.close(); } catch { /* ignore */ }
    }
    if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Database updates\n${summary.join("\n")}\n`); } catch { /* the log has it */ } }
    process.exit(code);
  };

  let targetMode = "supabase";
  try {
    targetMode = resolveDeployTarget(process.env).target;
  } catch (e) {
    annotate("error", "Unknown deploy target", e instanceof Error ? e.message : String(e));
    done(1);
  }

  const files = migrationFiles(dir);
  const readSql = (f) => readFileSync(join(dir, f), "utf8");
  const sha = (f) => createHash("sha256").update(readFileSync(join(dir, f))).digest("hex");

  // Build backend driver (either direct psql for hosted Supabase or hec-deploy-gate for own-server).
  let driver;
  if (targetMode === "own-server") {
    try {
      gateClient = openGateClient(process.env);
    } catch (e) {
      annotate("error", "Missing own-server deploy credentials", e instanceof Error ? e.message : String(e));
      done(1);
    }
    driver = {
      listLedger() {
        const r = gateClient.call(["list-migrations"]);
        if (r.status !== 0) throw new Error(psqlError(r.stderr || r.stdout));
        const lines = r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (lines[0] === "NO_LEDGER") return { there: false, files: [] };
        if (lines[0] !== "LEDGER") throw new Error(`Unexpected list-migrations response: ${(lines[0] || "empty").slice(0, 80)}`);
        return { there: true, files: lines.slice(1) };
      },
      waitQuiet() {
        const r = gateClient.call(["wait-quiet"]);
        if (r.stderr.trim()) console.error(r.stderr.trim());
        if (r.status !== 0) throw new Error(psqlError(r.stderr || r.stdout));
      },
      recordByHand(f) {
        const args = ["record-migration", f, sha(f), ...(runUrl ? [runUrl] : [])];
        const r = gateClient.call(args);
        return r.status === 0 ? null : psqlError(r.stderr || r.stdout);
      },
      applyFile(f) {
        const args = ["apply-migration", f, sha(f), ...(runUrl ? [runUrl] : [])];
        const r = gateClient.call(args, readFileSync(join(dir, f)));
        if (r.stderr.trim() && r.status === 0) console.error(r.stderr.trim());
        return r.status === 0 ? null : { error: psqlError(r.stderr || r.stdout), own: false };
      },
    };
  } else {
    const url = process.env.SUPABASE_DB_URL ?? "";
    const psqlBin = process.env.HEC_PSQL || "psql";
    if (!url) {
      annotate("error", "No database key", "Database updates were not applied: add the repository secret SUPABASE_DB_URL (Supabase, Connect, Session pooler, with the database password put in), then press Re-run failed jobs. docs/DEPLOYS.md");
      done(1);
    }
    const psql = (args) => spawnSync(psqlBin, ["-X", "-q", "-w", "-v", "ON_ERROR_STOP=1", "-d", url, ...args], {
      encoding: "utf8", env: { ...process.env, PGCONNECT_TIMEOUT: "20", PGAPPNAME: "hec-deploy" }, maxBuffer: 16 * 1024 * 1024,
    });
    const ask = (sql) => {
      const r = psql(["-A", "-t", "-c", sql]);
      if (r.status !== 0) throw new Error(psqlError(r.stderr || r.error?.message));
      return r.stdout.split("\n").map((l) => l.trim()).filter(Boolean);
    };
    driver = {
      listLedger() {
        const there = ask("SELECT to_regclass('public.ops_migration_ledger') IS NOT NULL")[0] === "t";
        if (!there) return { there: false, files: [] };
        return { there: true, files: ask("SELECT file FROM public.ops_migration_ledger ORDER BY file") };
      },
      waitQuiet() {
        const pollMs = Math.max(50, Math.round(Number(process.env.HEC_BUSY_POLL_S || 15) * 1000));
        const maxMs = Math.max(pollMs, Math.round(Number(process.env.HEC_BUSY_TIMEOUT_S || 7500) * 1000));
        const t0 = Date.now();
        let announced = false;
        while (true) {
          const busy = countActiveRecordingJobs(ask);
          if (!busy) return;
          if (Date.now() - t0 >= maxMs) {
            throw new Error("A lesson is still recording or uploading after waiting; stopping so nothing is interrupted");
          }
          if (!announced) {
            console.error(`Waiting while ${busy} recording/upload job(s) finish...`);
            announced = true;
          }
          sleepSync(Math.min(pollMs, maxMs - (Date.now() - t0)));
        }
      },
      recordByHand(f) {
        const r = psql(["-c", ledgerInsert(f, sha(f), "by hand", runUrl)]);
        return r.status === 0 ? null : psqlError(r.stderr);
      },
      applyFile(f) {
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
      },
    };
  }

  let ledger;
  try {
    let state = driver.listLedger();
    if (!state.there) {
      if (!files.includes(LEDGER_FILE)) throw new Error(`${LEDGER_FILE} is not in this commit`);
      console.log(`First automatic database update: ${LEDGER_FILE} makes the record of what is in, with the catch-up.`);
      if (dry) { console.log("Then every file not in the catch-up is applied, in name order."); done(0); }
      driver.waitQuiet();
      {
        const bad = driver.applyFile(LEDGER_FILE);
        if (bad) { annotate("error", "Database update failed", `${LEDGER_FILE}: ${bad.error}. Nothing was applied. Press Re-run failed jobs; if it repeats, the message says what to fix.`); done(1); }
        summary.push(`- ${LEDGER_FILE}: the record of what is in, with the catch-up`);
      }
      state = driver.listLedger();
    }
    ledger = state.files;
  } catch (e) {
    const hint = targetMode === "own-server"
      ? "Check own-server SSH/deploy-gate credentials and database container health, then press Re-run failed jobs."
      : "If it says password or authentication, the repository secret SUPABASE_DB_URL is wrong (Supabase, Connect, Session pooler); otherwise press Re-run failed jobs.";
    annotate("error", "Database not reached", `Database updates were not applied: ${e.message}. ${hint}`);
    done(1);
  }

  for (const f of alreadyIn) {
    if (!NAME.test(f) || !files.includes(f)) { annotate("error", "Not a database update", `"${f.slice(0, 80)}" is not a file in supabase/migrations.`); done(1); }
    if (ledger.includes(f)) continue;
    if (!dry) {
      const err = driver.recordByHand(f);
      if (err) { annotate("error", "Database update not recorded", `${f}: ${err}`); done(1); }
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
    driver.waitQuiet();
  } catch (e) {
    annotate("error", "Database busy with lesson recording", e instanceof Error ? e.message : String(e));
    done(1);
  }

  for (const [i, f] of todo.entries()) {
    const bad = driver.applyFile(f);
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
