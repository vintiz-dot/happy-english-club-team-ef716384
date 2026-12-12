"""The nightly restore test: a backup that was never restored is not yet a backup (outside review, 11 Dec 2026).

Each night, right after db_backup.py has made the night's files (and packed them), this:

  1. starts a throwaway supabase/postgres container (the build the backup copy runs) on a closed Docker network
     ("hec-drill": containers on it reach each other and nothing else; never published on a port), and switches
     its job launcher off (quiet_cron), so none of main's scheduled jobs ever runs in the copy;
  2. restores the files exactly as docs/BACKUPS.md tells a person to rebuild OUTSIDE Supabase, in one transaction that
     stops at the first error: roles.sql, then main's own sign-in and file tables (authstorage.sql, in place of the
     image's), schema.sql, data.sql, the app's rules on those tables (authstorage_changes.sql), the scheduled jobs
     (cron.sql, as postgres). If that stops, it records the first error and restores again without stopping, so the
     counts below still say whether any data would be lost;
  3. compares a fingerprint of the restored copy with main's, taken by db_backup.py inside the very snapshot the dump
     read (pg_export_snapshot + pg_dump --snapshot), so nothing that happened during the night can make them differ:
       - every table of public, auth and storage: row count, a hash of every row's contents, its columns;
       - public functions (count + their whole text), access rules of public, storage and auth (count + text),
         triggers, the triggers on the sign-in and file tables (count + text), views, indexes, constraints by kind,
         enum types, scheduled jobs (name, schedule, command, on/off, owner), live-update tables, the app's roles;
       - sequences are listed but only warned about: a sequence moves outside any snapshot;
  4. hands the restored copy to the rebuild drill (rebuild_drill.py: can the school run from it with no Supabase?),
     then removes the container. The result goes with the night's backup to Admin > Fix it (ops_backups.restore).

12 Dec 2026, after the first real run: the order above (the app's rules on auth/storage used to be loaded before the
app's own functions existed, so 77 of them were lost), one search path for both fingerprints, and scheduled jobs
compared by what they are, not by pg_cron's internal row.

Nothing here writes to the main database.
"""
from __future__ import annotations

import json
import secrets
import subprocess
import time
from pathlib import Path

NAME = "hec-restore-test"
NET = "hec-drill"  # a closed ("internal") Docker network: no way out, no way in from outside
READY_S = 180
RESTORE_TIMEOUT_S = 45 * 60

# Run before the fingerprint on both sides, so names are written out in full the same way everywhere.
FINGERPRINT_PATH = "SET search_path TO pg_catalog"

# One query, the same on main (as hec_standby, inside the backup's snapshot) and on the restored copy.
FINGERPRINT_SQL = r"""
WITH t AS (
  SELECT n.nspname AS s, c.relname AS r, c.oid
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind = 'r' AND n.nspname IN ('public', 'auth', 'storage')
), counted AS (
  SELECT s, r, oid,
         query_to_xml(format('SELECT count(*) AS c, coalesce(sum(hashtextextended(x::text, 0)::numeric), 0) AS h '
                             'FROM %I.%I x', s, r), false, true, '') AS x
  FROM t
)
SELECT json_build_object(
  'v', 2,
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
               FROM pg_policies WHERE schemaname IN ('public', 'storage', 'auth')),
  'file_rules', (SELECT count(*) FROM pg_policies WHERE schemaname IN ('storage', 'auth')),
  'triggers', (SELECT count(*) FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
               JOIN pg_namespace n ON n.oid = c.relnamespace WHERE NOT g.tgisinternal AND n.nspname = 'public'),
  'side_triggers', (SELECT json_build_array(count(*), md5(coalesce(string_agg(pg_get_triggerdef(g.oid) || ':' || g.tgenabled::text,
                      '|' ORDER BY n.nspname, c.relname, g.tgname), '')))
                    FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE NOT g.tgisinternal AND n.nspname IN ('auth', 'storage')),
  'views', (SELECT count(*) FROM pg_views WHERE schemaname = 'public'),
  'indexes', (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public'),
  'constraints', (SELECT coalesce(json_object_agg(contype, n), '{}'::json) FROM (
                    SELECT c.contype, count(*) AS n FROM pg_constraint c JOIN pg_namespace ns ON ns.oid = c.connamespace
                    WHERE ns.nspname = 'public' GROUP BY 1) z),
  'enums', (SELECT count(*) FROM pg_type ty JOIN pg_namespace n ON n.oid = ty.typnamespace
            WHERE n.nspname = 'public' AND ty.typtype = 'e'),
  'cron_jobs', CASE WHEN to_regclass('cron.job') IS NOT NULL THEN
      (xpath('/row/j/text()', query_to_xml(
        'SELECT json_build_array(count(*), md5(coalesce(string_agg(coalesce(jobname, '''') || '' '' || schedule || '' '' || command || '' '' || active::text || '' '' || username, ''|'' ORDER BY jobname, jobid), ''''))) AS j FROM cron.job',
        false, true, '')))[1]::text::json END,
  'realtime', (SELECT coalesce(json_agg(schemaname || '.' || tablename ORDER BY schemaname, tablename), '[]'::json)
               FROM pg_publication_tables WHERE pubname = 'supabase_realtime'),
  'roles', (SELECT coalesce(json_agg(rolname ORDER BY rolname), '[]'::json) FROM pg_roles
            WHERE rolname !~ '^(pg_|supabase|cli_login_)' AND rolname NOT IN ('anon', 'authenticated', 'authenticator',
              'dashboard_user', 'pgbouncer', 'postgres', 'service_role', 'pgsodium_keyholder', 'pgsodium_keyiduser',
              'pgsodium_keymaker', 'pgtle_admin', 'hec_standby')),
  'sequences', (SELECT coalesce(json_object_agg(sequencename, last_value), '{}'::json) FROM pg_sequences
                WHERE schemaname = 'public')
)::text
"""

OBJECTS = ("functions", "policies", "triggers", "side_triggers", "views", "indexes", "constraints", "enums", "cron_jobs",
           "realtime")
WORDS = {"functions": "database functions", "policies": "access rules", "triggers": "triggers",
         "side_triggers": "triggers on the sign-in and file tables", "views": "views",
         "indexes": "indexes", "constraints": "links and checks between tables", "enums": "list types",
         "cron_jobs": "scheduled jobs", "realtime": "live-update tables"}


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
        objects[k] = _count(a)
        if a != b:
            problems.append(f"{WORDS[k]} differ ({_n(b)} restored, {_n(a)} on the live database)")
    objects["file_rules"] = main.get("file_rules")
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


def _count(v):
    """The number to show for one kind: [count, hash] pairs give their count, a plain list its length."""
    if isinstance(v, list):
        return v[0] if len(v) == 2 and isinstance(v[0], int) and isinstance(v[1], str) else len(v)
    return v


def _n(v) -> str:
    if isinstance(v, dict):
        return str(sum(int(x) for x in v.values()))
    return str(_count(v))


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


def network() -> str:
    """The closed network the test database sits on, made when missing. "none" (no network at all, as before
    12 Dec 2026) when it cannot be made or is not closed: the restore test still runs, the rebuild drill does not."""
    seen = _run(["docker", "network", "inspect", "-f", "{{.Internal}}", NET], timeout=60)
    if seen.returncode != 0:
        made = _run(["docker", "network", "create", "--internal", NET], timeout=60)
        if made.returncode != 0:
            return "none"
        seen = _run(["docker", "network", "inspect", "-f", "{{.Internal}}", NET], timeout=60)
    return NET if seen.returncode == 0 and seen.stdout.strip() == b"true" else "none"


def start(work: Path, image: str, password: str, net: str = "none") -> None:
    stop()
    r = _run(["docker", "run", "-d", "--rm", "--name", NAME, "--network", net, "-e", f"POSTGRES_PASSWORD={password}",
              "-e", f"PGPASSWORD={password}", "-v", f"{work}:/restore:ro", image], timeout=300)
    if r.returncode != 0:
        raise RuntimeError(f"could not start the test database: {r.stderr.decode('utf-8', 'replace')[-200:]}")
    t0 = time.time()
    while time.time() - t0 < READY_S:
        ok = _run(["docker", "exec", NAME, "psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "-Atc",
                   "SELECT 1"], timeout=30)
        if ok.returncode == 0 and ok.stdout.strip() == b"1":
            time.sleep(3)  # the image runs its own set-up scripts first; let them finish
            quiet_cron()
            return
        time.sleep(3)
    raise RuntimeError("the test database did not start within 3 minutes")


def quiet_cron() -> None:
    """No scheduled job ever runs in the throwaway copy (12 Dec 2026). The restore puts main's jobs back as they are,
    switched on; pg_cron would start them here within the minute: one could change rows before the fingerprint is
    taken (a false alarm), and most of them call the live project's addresses. The jobs stay "active" in the table,
    so the comparison with main still holds; only the launcher is off. Checked on supabase/postgres 17.6.1.054
    (pg_cron 1.6.4): an every-3-seconds job ran 4 times in 14 s before this and never after. A build without the
    setting just says no, and the test goes on as before."""
    try:
        if _psql("ALTER SYSTEM SET cron.launch_active_jobs = off", timeout=60).returncode == 0:
            _psql("SELECT pg_reload_conf()", timeout=60)
    except Exception:  # noqa: BLE001: never stop the restore test for this
        pass


def stop() -> None:
    _run(["docker", "rm", "-f", NAME], timeout=120)


def steps_for(work: Path) -> list[str]:
    """The restore, in the order docs/BACKUPS.md gives for a rebuild outside Supabase ("@..." is one SQL command)."""
    steps = ["/restore/roles.sql"]
    if (work / "authstorage.sql").exists():
        # Main's own sign-in and file tables in place of the image's (which may be older or newer than main's).
        steps += ["@DROP SCHEMA IF EXISTS auth CASCADE", "@DROP SCHEMA IF EXISTS storage CASCADE",
                  "/restore/authstorage.sql"]
    steps += ["/restore/schema.sql", "@SET session_replication_role = replica", "/restore/data.sql",
              "@RESET session_replication_role"]
    if (work / "authstorage_changes.sql").exists():
        steps += ["/restore/authstorage_changes.sql"]
    if (work / "cron.sql").exists():
        # As postgres, the role the jobs run as on main (pg_cron writes down who scheduled each job).
        steps += ["@SET ROLE postgres", "/restore/cron.sql", "@RESET ROLE"]
    return steps


def restore(work: Path) -> dict:
    """The files as docs/BACKUPS.md does, in one transaction that stops at the first error. Returns {strict_ok, ...}."""
    steps = steps_for(work)
    strict = _psql(files=steps, stop=True, single=True, timeout=RESTORE_TIMEOUT_S)
    if strict.returncode == 0:
        return {"strict_ok": True, "errors": []}
    first = _errors(strict.stderr)[:3] or [strict.stderr.decode("utf-8", "replace")[-300:]]
    # The strict run rolled everything back. Again, carrying on past errors, to see whether data would be lost.
    loose = _psql(files=steps, stop=False, single=False, timeout=RESTORE_TIMEOUT_S)
    errs = _errors(loose.stderr)
    return {"strict_ok": False, "first_error": first, "errors": errs[:5], "error_count": len(errs)}


def fingerprint_restored() -> dict:
    r = _psql(FINGERPRINT_PATH + "; " + FINGERPRINT_SQL, timeout=1800)
    if r.returncode != 0:
        raise RuntimeError(f"could not read the restored copy: {_errors(r.stderr)[:1] or r.stderr[-200:]}")
    return json.loads(r.stdout.decode().strip().splitlines()[-1])


def uncompared(restored: dict) -> dict:
    """The result when there is nothing of main's to compare with (a test asked for from the page on a copy whose
    fingerprint was not kept): the copy's own counts, and compared: false so nobody reads it as "matched main"."""
    got = compare(restored, restored)
    got["compared"] = False
    return got


def run(work: Path, main_fp: dict | None, image: str, drill=None) -> dict:
    """The whole test. Never raises: a failure is a result ({ok: false, problems: [...]}).

    main_fp: main's fingerprint, taken in the dump's own snapshot; None when it was not kept (db_backup.py --retest
    on an older copy): the files are restored the documented way and counted, nothing is compared.

    drill: rebuild_drill.run, called with the restored copy still running (its container's name, the closed
    network, the copy's admin password); its result goes under "drill". Left out, or without the closed network,
    only the restore is tested. It runs only on a copy the documented steps restored without an error: on a
    half-restored one its answers would mean nothing."""
    t0 = time.time()
    got: dict
    try:
        password = secrets.token_urlsafe(24)
        net = network()
        start(work, image, password, net)
        how = restore(work)
        restored = fingerprint_restored()
        got = uncompared(restored) if main_fp is None else compare(main_fp, restored)
        got.update(how)
        if not how["strict_ok"]:
            got["problems"] = [f"the documented restore stops at: {how['first_error'][0]}"] + got["problems"]
            got["problems"] = got["problems"][:8]
        got["ok"] = bool(got["ok"]) and bool(how["strict_ok"])  # every row and object there AND the written steps work
        got["took_s"] = round(time.time() - t0)
        if drill is not None:
            if not how["strict_ok"]:
                got["drill"] = {"ok": False, "skipped": "restore_failed", "steps": []}
            elif net != NET:
                got["drill"] = {"ok": False, "skipped": "no_closed_network", "steps": []}
            else:
                try:
                    got["drill"] = drill(NAME, NET, password)
                except Exception as e:  # noqa: BLE001: the drill never fails the restore test or the backup
                    got["drill"] = {"ok": False, "error": str(e)[:200], "steps": []}
    except Exception as e:  # noqa: BLE001
        got = {"ok": False, "problems": [f"the restore test could not run: {str(e)[:200]}"]}
    finally:
        try:
            stop()
        except Exception:  # noqa: BLE001
            pass
    got.setdefault("took_s", round(time.time() - t0))
    return got
