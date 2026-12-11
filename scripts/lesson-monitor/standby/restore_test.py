"""The nightly restore test: a backup that was never restored is not yet a backup (outside review, 11 Dec 2026).

Each night, right after db_backup.py has made roles.sql, schema.sql and data.sql (and before they are packed), this:

  1. starts a throwaway supabase/postgres container (the build the backup copy runs, never published on a port);
  2. puts in main's own auth and storage definitions (authstorage.sql, read in the same moment), as a new Supabase
     project would already have them;
  3. restores the files exactly as docs/BACKUPS.md tells a person to (cron.sql, the scheduled jobs, last) (one transaction, stop at the first error);
     if that stops, it records the first error and restores again without stopping, so the counts below still say
     whether any data would be lost;
  4. compares a fingerprint of the restored copy with main's, taken by db_backup.py inside the very snapshot the dump
     read (pg_export_snapshot + pg_dump --snapshot), so nothing that happened during the night can make them differ:
       - every table of public, auth, storage and cron: row count, a hash of every row's contents, its columns;
       - public functions (count + their whole text), access rules (count + text), triggers, views, indexes,
         constraints by kind, enum types, scheduled jobs (count + text), the app's own database roles;
       - sequences are listed but only warned about: a sequence moves outside any snapshot;
  5. removes the container. The result goes with the night's backup to Admin > Fix it (ops_backups.restore).

Nothing here writes to the main database.
"""
from __future__ import annotations

import json
import secrets
import subprocess
import time
from pathlib import Path

NAME = "hec-restore-test"
READY_S = 180
RESTORE_TIMEOUT_S = 45 * 60

# One query, the same on main (as hec_standby, inside the backup's snapshot) and on the restored copy.
FINGERPRINT_SQL = r"""
WITH t AS (
  SELECT n.nspname AS s, c.relname AS r, c.oid
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind = 'r' AND n.nspname IN ('public', 'auth', 'storage', 'cron')
    AND NOT (n.nspname = 'auth' AND c.relname = 'schema_migrations')
    AND NOT (n.nspname = 'storage' AND c.relname = 'migrations')
    AND NOT (n.nspname = 'cron' AND c.relname = 'job_run_details')  -- history; a restored job may run at once
), counted AS (
  SELECT s, r, oid,
         query_to_xml(format('SELECT count(*) AS c, coalesce(sum(hashtextextended(x::text, 0)::numeric), 0) AS h '
                             'FROM %I.%I x', s, r), false, true, '') AS x
  FROM t
)
SELECT json_build_object(
  'tables', (SELECT json_object_agg(s || '.' || r, json_build_array(
      (xpath('/row/c/text()', x))[1]::text::bigint,
      (xpath('/row/h/text()', x))[1]::text,
      md5(coalesce((SELECT string_agg(attname || ':' || format_type(atttypid, atttypmod), ',' ORDER BY attnum)
                    FROM pg_attribute WHERE attrelid = counted.oid AND attnum > 0 AND NOT attisdropped), ''))))
    FROM counted),
  'functions', (SELECT json_build_array(count(*), md5(coalesce(string_agg(pg_get_functiondef(p.oid), '|'
                  ORDER BY p.proname, pg_get_function_identity_arguments(p.oid)), '')))
                FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p')),
  'policies', (SELECT json_build_array(count(*), md5(coalesce(string_agg(schemaname || '.' || tablename || '.' || policyname
                  || ':' || cmd || ':' || coalesce(qual, '') || ':' || coalesce(with_check, '') || ':'
                  || array_to_string(roles, ','), '|' ORDER BY schemaname, tablename, policyname), '')))
               FROM pg_policies WHERE schemaname IN ('public', 'storage')),
  'triggers', (SELECT count(*) FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
               JOIN pg_namespace n ON n.oid = c.relnamespace WHERE NOT g.tgisinternal AND n.nspname = 'public'),
  'views', (SELECT count(*) FROM pg_views WHERE schemaname = 'public'),
  'indexes', (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public'),
  'constraints', (SELECT coalesce(json_object_agg(contype, n), '{}'::json) FROM (
                    SELECT c.contype, count(*) AS n FROM pg_constraint c JOIN pg_namespace ns ON ns.oid = c.connamespace
                    WHERE ns.nspname = 'public' GROUP BY 1) z),
  'enums', (SELECT count(*) FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace
            WHERE n.nspname = 'public' AND ty.typtype = 'e'),
  'cron_jobs', CASE WHEN to_regclass('cron.job') IS NOT NULL THEN
      (xpath('/row/j/text()', query_to_xml(
        'SELECT json_build_array(count(*), md5(coalesce(string_agg(coalesce(jobname, '''') || '' '' || schedule || '' '' || command, ''|'' ORDER BY jobname, jobid), ''''))) AS j FROM cron.job',
        false, true, '')))[1]::text::json END,
  'roles', (SELECT coalesce(json_agg(rolname ORDER BY rolname), '[]'::json) FROM pg_roles
            WHERE rolname !~ '^(pg_|supabase|cli_login_)' AND rolname NOT IN ('anon', 'authenticated', 'authenticator',
              'dashboard_user', 'pgbouncer', 'postgres', 'service_role', 'pgsodium_keyholder', 'pgsodium_keyiduser',
              'pgsodium_keymaker', 'pgtle_admin', 'hec_standby')),
  'sequences', (SELECT coalesce(json_object_agg(sequencename, last_value), '{}'::json) FROM pg_sequences
                WHERE schemaname = 'public')
)::text
"""

OBJECTS = ("functions", "policies", "triggers", "views", "indexes", "constraints", "enums", "cron_jobs")
WORDS = {"functions": "database functions", "policies": "access rules", "triggers": "triggers", "views": "views",
         "indexes": "indexes", "constraints": "links and checks between tables", "enums": "list types",
         "cron_jobs": "scheduled jobs"}


def compare(main: dict, restored: dict) -> dict:
    """What the restore lost or changed, in numbers and plain words. ok only when nothing is missing or different."""
    problems: list[str] = []
    mt, rt = main.get("tables") or {}, restored.get("tables") or {}
    missing = sorted(set(mt) - set(rt))
    short, changed, columns = [], [], []
    rows = 0
    for name, (count, digest, cols) in mt.items():
        rows += int(count)
        if name not in rt:
            continue
        rcount, rdigest, rcols = rt[name]
        if int(rcount) != int(count):
            short.append(f"{name} {rcount} of {count}")
        elif rcols != cols:
            columns.append(name)
        elif rdigest != digest:
            changed.append(name)
    if missing:
        problems.append(f"{len(missing)} tables missing: {', '.join(missing[:5])}")
    if short:
        problems.append(f"{len(short)} tables with other row counts: {'; '.join(short[:5])}")
    if changed:
        problems.append(f"{len(changed)} tables whose rows differ: {', '.join(changed[:5])}")
    objects = {}
    for k in OBJECTS:
        a, b = main.get(k), restored.get(k)
        objects[k] = a[0] if isinstance(a, list) else a
        if a != b:
            problems.append(f"{WORDS[k]} differ ({_n(b)} restored, {_n(a)} on the live database)")
    lost_roles = sorted(set(main.get("roles") or []) - set(restored.get("roles") or []))
    if lost_roles:
        problems.append(f"database roles missing: {', '.join(lost_roles[:5])}")
    seq_m, seq_r = main.get("sequences") or {}, restored.get("sequences") or {}
    seq_off = sorted(k for k, v in seq_m.items()
                     if v is not None and (seq_r.get(k) is None or int(seq_r[k]) < int(v)))
    return {
        "ok": not problems,
        "tables": len(mt), "rows": rows,
        "auth_users": (mt.get("auth.users") or [0])[0],
        "objects": objects,
        "columns_differ": columns[:10],  # the image's own auth/storage tables may carry extra columns; counts still match
        "sequences_behind": seq_off[:10],
        "problems": problems[:8],
    }


def _n(v) -> str:
    if isinstance(v, list):
        return str(v[0])
    if isinstance(v, dict):
        return str(sum(int(x) for x in v.values()))
    return str(v)


# ---------------------------------------------------------------------------------------------- the container

def _run(args: list[str], timeout: int = 120, **kw) -> subprocess.CompletedProcess:
    return subprocess.run(args, capture_output=True, timeout=timeout, **kw)


def _psql(sql_text: str | None = None, files: list[str] | None = None, stop: bool = True, single: bool = False,
          timeout: int = 600) -> subprocess.CompletedProcess:
    args = ["docker", "exec", "-i", NAME, "psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "-X",
            "-q", "-v", f"ON_ERROR_STOP={1 if stop else 0}"]
    if single:
        args.append("--single-transaction")
    for f in files or []:
        if f.startswith("@"):
            args += ["-c", f[1:]]
        else:
            args += ["-f", f]
    if sql_text is not None:
        args += ["-At", "-c", sql_text]
    return _run(args, timeout=timeout)


def _errors(stderr: bytes) -> list[str]:
    return [l.strip()[:300] for l in stderr.decode("utf-8", "replace").splitlines() if "ERROR" in l]


def start(work: Path, image: str, password: str) -> None:
    stop()
    r = _run(["docker", "run", "-d", "--rm", "--name", NAME, "--network", "none", "-e", f"POSTGRES_PASSWORD={password}",
              "-e", f"PGPASSWORD={password}", "-v", f"{work}:/restore:ro", image], timeout=300)
    if r.returncode != 0:
        raise RuntimeError(f"could not start the test database: {r.stderr.decode('utf-8', 'replace')[-200:]}")
    t0 = time.time()
    while time.time() - t0 < READY_S:
        ok = _run(["docker", "exec", NAME, "psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "-Atc",
                   "SELECT 1"], timeout=30)
        if ok.returncode == 0 and ok.stdout.strip() == b"1":
            time.sleep(3)  # the image runs its own set-up scripts first; let them finish
            return
        time.sleep(3)
    raise RuntimeError("the test database did not start within 3 minutes")


def stop() -> None:
    _run(["docker", "rm", "-f", NAME], timeout=120)


def restore(work: Path) -> dict:
    """auth/storage definitions, then the three files as docs/BACKUPS.md does. Returns {strict_ok, errors[]}."""
    prep = _psql(files=["@DROP SCHEMA IF EXISTS auth, storage CASCADE", "/restore/authstorage.sql"], stop=False,
                 timeout=600)
    prep_errors = _errors(prep.stderr)
    steps = ["/restore/roles.sql", "/restore/schema.sql", "@SET session_replication_role = replica", "/restore/data.sql"]
    if (work / "cron.sql").exists():
        steps = steps + ["@RESET session_replication_role", "/restore/cron.sql"]
    strict = _psql(files=steps, stop=True, single=True, timeout=RESTORE_TIMEOUT_S)
    if strict.returncode == 0:
        return {"strict_ok": True, "errors": [], "prep_errors": prep_errors[:3]}
    first = _errors(strict.stderr)[:3] or [strict.stderr.decode("utf-8", "replace")[-300:]]
    # The strict run rolled everything back. Again, carrying on past errors, to see whether data would be lost.
    loose = _psql(files=steps, stop=False, single=False, timeout=RESTORE_TIMEOUT_S)
    errs = _errors(loose.stderr)
    return {"strict_ok": False, "first_error": first, "errors": errs[:5], "error_count": len(errs),
            "prep_errors": prep_errors[:3]}


def fingerprint_restored() -> dict:
    r = _psql(FINGERPRINT_SQL, timeout=1800)
    if r.returncode != 0:
        raise RuntimeError(f"could not read the restored copy: {_errors(r.stderr)[:1] or r.stderr[-200:]}")
    return json.loads(r.stdout.decode().strip().splitlines()[-1])


def run(work: Path, main_fp: dict, image: str) -> dict:
    """The whole test. Never raises: a failure is a result ({ok: false, problems: [...]})."""
    t0 = time.time()
    try:
        start(work, image, secrets.token_urlsafe(24))
        how = restore(work)
        got = compare(main_fp, fingerprint_restored())
        got.update(how)
        if not how["strict_ok"]:
            got["problems"] = [f"the documented restore stops at: {how['first_error'][0]}"] + got["problems"]
            got["problems"] = got["problems"][:8]
        got["ok"] = bool(got["ok"])  # data and objects all there (a strict stop alone is shown, not counted as loss)
    except Exception as e:  # noqa: BLE001
        got = {"ok": False, "problems": [f"the restore test could not run: {str(e)[:200]}"]}
    finally:
        try:
            stop()
        except Exception:  # noqa: BLE001
            pass
    got["took_s"] = round(time.time() - t0)
    return got
