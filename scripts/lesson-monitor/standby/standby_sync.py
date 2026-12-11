"""Backup database, step 1: keep a live copy of the main database on this server (owner, 8 Dec 2026: "i want a
backup db incase this one fails again"; chose "live copy + switch button", outage mode "classroom only").

Why it works this way: the free plan's direct database address is IPv6 only and this server has none, so normal
replication cannot reach it. The IPv4 pooler carries plain SQL, so this service:

  1. signs in through the pooler as hec_standby (migration 20261209120000; the password is made here and only its
     SCRAM verifier leaves, through the lesson monitor: standby_hook.py);
  2. makes a whole copy: creates the logical slot 'hec_standby' first, then pg_dump (schema of public, auth,
     storage, then their rows), and puts it in place of the copy's public, auth and storage schemas;
  3. every POLL_S reads what changed from the slot (wal2json, format 2), writes it into the copy in one transaction
     with triggers off, then moves the slot on. Reading again what was already written is harmless: every change is
     written as "make the row look like this" (upsert / delete by key);
  4. on anything it cannot write (a new table or column from a migration) it makes a new whole
     copy, at most once every REDO_MIN_S, and only when no lesson is recording (so the main server is not loaded
     then);
  5. tells Admin > Fix it how it is doing (ops_standby_report) every REPORT_S.

The copy runs in a Docker container (supabase/postgres, the same build Supabase runs) at 127.0.0.1:54322. Nothing
here ever writes to the main database except the slot and the report row.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import psycopg
from psycopg import sql

REF = os.environ.get("HEC_STANDBY_REF", "aswgmbefikhsnhogtryv")
POOLERS = [h for h in os.environ.get(
    "HEC_STANDBY_POOLERS", "aws-0-ap-southeast-1.pooler.supabase.com,aws-1-ap-southeast-1.pooler.supabase.com").split(",") if h]
DATA = Path(os.environ.get("HEC_STANDBY_DATA", "/var/lib/hec-standby"))
HAND = Path(os.environ.get("HEC_STANDBY_HAND", "/var/lib/hec-monitor/standby"))
CONTAINER = os.environ.get("HEC_STANDBY_CONTAINER", "hec-standby-db")
MAIN_USER = os.environ.get("HEC_STANDBY_MAIN_USER", f"hec_standby.{REF}")
MAIN_PORT = int(os.environ.get("HEC_STANDBY_MAIN_PORT", "5432"))
MAIN_SSL = os.environ.get("HEC_STANDBY_MAIN_SSL", "require")
LOCAL_PORT = int(os.environ.get("HEC_STANDBY_LOCAL_PORT", "54322"))
SLOT = "hec_standby"
SCHEMAS = ("public", "auth", "storage")
POLL_S = 20  # the main server is small (Nano): a few seconds more behind is fine (10 until 11 Dec 2026: every read
#             wrote a log line on the main server, 13,000 a day; the role is now quiet too, see 20261211193000)
BATCH = 5000          # changes read at once (the slot stops at the end of a transaction past this)
REPORT_S = 30
REDO_MIN_S = int(os.environ.get("HEC_STANDBY_REDO_MIN_S", 15 * 60))  # a new whole copy at most this often
# 11 Dec 2026 (outside review + the usage page): a whole copy reads the whole database out through the pooler, and one
# was made after every migration, so on 9 Dec the copy sent 463 MB out of the free plan's 5 GB a month. Now a new table
# or column re-reads THAT table only (refresh_table), and a whole copy is made once a week, at night, to catch what a
# table refresh cannot see (functions, rules, triggers).
WEEKLY_S = 7 * 24 * 3600
NIGHT_UTC_HOURS = range(19, 22)  # 02:00-04:59 Hanoi: no lessons, after the backup's 03:23 start is fine
REFRESH_MAX = 8  # more tables than this in one go: a whole copy is simpler and safer
SKIPPED: set[str] = set()  # tables with no key whose changes were left out
PLUGIN_OPTS = ["format-version", "2", "include-transaction", "true", "include-pk", "true", "include-timestamp", "true",
               "include-types", "false"]


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ} {msg}", flush=True)


def secret(name: str) -> str:
    return (DATA / name).read_text(encoding="utf-8").strip()


# ---------------------------------------------------------------------------------------------- connections

def main_dsn(host: str) -> str:
    return (f"host={host} port={MAIN_PORT} dbname=postgres user={MAIN_USER} password={secret('main-password')} "
            f"sslmode={MAIN_SSL} connect_timeout=15 application_name=hec-standby")


def local_dsn(db: str = "postgres") -> str:
    return (f"host=127.0.0.1 port={LOCAL_PORT} dbname={db} user=supabase_admin password={secret('local-password')} "
            "connect_timeout=10 application_name=hec-standby")


def connect_main() -> tuple[psycopg.Connection, str]:
    last: Exception | None = None
    known = DATA / "pooler"
    hosts = list(POOLERS)
    if known.exists():
        h = known.read_text().strip()
        if h in hosts:
            hosts.remove(h)
            hosts.insert(0, h)
    for h in hosts:
        try:
            c = psycopg.connect(main_dsn(h), autocommit=True)
            c.execute("SET statement_timeout = '60s'")
            known.write_text(h)
            return c, h
        except Exception as e:  # noqa: BLE001: the next pooler may be the right one
            last = e
    raise RuntimeError(f"cannot reach the main database: {str(last)[:200]}")


# ---------------------------------------------------------------------------------------------- the whole copy

def docker(*args: str, stdin=None, stdout=None, check=True, env: dict | None = None,
           input_bytes: bytes | None = None) -> subprocess.CompletedProcess:
    cmd = ["docker", "exec", "-i"]
    for k, v in (env or {}).items():
        cmd += ["-e", f"{k}={v}"]
    if input_bytes is not None:
        return subprocess.run(cmd + [CONTAINER, *args], input=input_bytes, stdout=stdout, stderr=subprocess.PIPE,
                              check=check)
    return subprocess.run(cmd + [CONTAINER, *args], stdin=stdin, stdout=stdout, stderr=subprocess.PIPE, check=check)


def make_whole_copy(host: str) -> dict:
    """Slot first, then the dump, so every change after the dump's start is in the slot."""
    t0 = time.time()
    with psycopg.connect(main_dsn(host), autocommit=True) as m:
        m.execute("SET statement_timeout = '60s'")
        if m.execute("SELECT 1 FROM pg_replication_slots WHERE slot_name = %s", (SLOT,)).fetchone():
            m.execute("SELECT pg_drop_replication_slot(%s)", (SLOT,))
        m.execute("SELECT pg_create_logical_replication_slot(%s, 'wal2json')", (SLOT,))
        unreadable = [f"{s}.{t}" for s, t in m.execute(
            "SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
            "WHERE c.relkind IN ('r','p') AND n.nspname = ANY(%s) AND NOT has_table_privilege(c.oid, 'SELECT')",
            (list(SCHEMAS),)).fetchall()]

    work = DATA / "dump"
    work.mkdir(exist_ok=True)
    conn = f"postgresql://{MAIN_USER}@{host}:{MAIN_PORT}/postgres?sslmode={MAIN_SSL}"
    env = {"PGPASSWORD": secret("main-password")}
    nsp = [a for s in SCHEMAS for a in ("-n", s)]
    with open(work / "schema.sql", "wb") as f:
        docker("pg_dump", "--schema-only", "--no-publications", "--no-subscriptions", *nsp, "-d", conn,
               stdout=f, env=env)
    excl = [a for t in unreadable for a in ("--exclude-table-data", t)]
    with open(work / "data.sql", "wb") as f:
        docker("pg_dump", "--data-only", "--disable-triggers", *nsp, *excl, "-d", conn, stdout=f, env=env)

    # Into the copy itself: its public, auth and storage schemas are replaced. The copy is empty for the minute
    # this takes, which is fine: a whole copy is made only while the main database answers.
    lenv = {"PGPASSWORD": secret("local-password")}
    docker("psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-q", "-v", "ON_ERROR_STOP=1", "-d", "postgres", "-c",
           "DROP SCHEMA IF EXISTS public, auth, storage CASCADE; "
           "DO $$BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='hec_standby') THEN "
           "CREATE ROLE hec_standby NOLOGIN; END IF; END$$;", env=lenv)
    problems = 0
    for part in ("schema.sql", "data.sql"):
        with open(work / part, "rb") as f:
            r = docker("psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-q", "-d", "postgres",
                       "-v", "ON_ERROR_STOP=0", stdin=f, stdout=subprocess.DEVNULL, check=False, env=lenv)
        errs = [l for l in r.stderr.decode("utf-8", "replace").splitlines() if "ERROR" in l]
        problems += len(errs)
        for l in errs[:20]:
            log(f"copy {part}: {l[:300]}")
    for p in work.iterdir():
        p.unlink()
    took = round(time.time() - t0)
    log(f"whole copy made in {took}s, {problems} problems, {len(unreadable)} tables without rows")
    return {"took_s": took, "problems": problems, "skipped_tables": len(unreadable)}


# ---------------------------------------------------------------------------------------------- one table again

def refresh_table(host: str, main: psycopg.Connection, local: psycopg.Connection, schema: str, table: str) -> int:
    """Bring ONE table of the copy up to main after a migration: its definition, then its rows. Returns rows copied.

    Safe with the slot: the slot is not moved here, so every change since its position is written again on top of
    these rows afterwards ("make the row look like this"), which ends with the table as main has it now.
    """
    exists = local.execute(
        "SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = %s AND c.relname = %s",
        (schema, table)).fetchone()
    if not exists:
        conn = f"postgresql://{MAIN_USER}@{host}:{MAIN_PORT}/postgres?sslmode={MAIN_SSL}"
        out = docker("pg_dump", "--schema-only", "--no-publications", "--no-subscriptions", "-t",
                     f'"{schema}"."{table}"', "-d", conn, stdout=subprocess.PIPE,
                     env={"PGPASSWORD": secret("main-password")}).stdout
        r = docker("psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-q", "-d", "postgres", "-v", "ON_ERROR_STOP=0",
                   input_bytes=out, stdout=subprocess.DEVNULL, check=False,
                   env={"PGPASSWORD": secret("local-password")})
        for l in [l for l in r.stderr.decode("utf-8", "replace").splitlines() if "ERROR" in l][:5]:
            log(f"refresh {schema}.{table}: {l[:300]}")
    # Columns main has that the copy lacks: added with main's type (the rows below fill them).
    main_cols = main.execute(
        "SELECT a.attname, format_type(a.atttypid, a.atttypmod), a.attgenerated <> '' FROM pg_attribute a "
        "JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace "
        "WHERE n.nspname = %s AND c.relname = %s AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum",
        (schema, table)).fetchall()
    if not main_cols:
        raise SchemaGap(schema, table, f"{schema}.{table} is not on main either")
    have = {r[0] for r in local.execute(
        "SELECT a.attname FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n "
        "ON n.oid = c.relnamespace WHERE n.nspname = %s AND c.relname = %s AND a.attnum > 0 AND NOT a.attisdropped",
        (schema, table)).fetchall()}
    t = sql.Identifier(schema, table)
    for name, typ, generated in main_cols:
        if name not in have and not generated:
            local.execute(sql.SQL("ALTER TABLE {} ADD COLUMN IF NOT EXISTS {} " + typ).format(t, sql.Identifier(name)))
    cols = [name for name, _, generated in main_cols if not generated]
    clist = sql.SQL(", ").join(map(sql.Identifier, cols))
    n = 0
    with local.transaction():
        local.execute("SET LOCAL session_replication_role = replica")  # no triggers, no foreign-key checks
        local.execute(sql.SQL("DELETE FROM {}").format(t))  # not TRUNCATE: that would empty tables that point here
        with main.cursor().copy(sql.SQL("COPY {} ({}) TO STDOUT").format(t, clist)) as src, \
                local.cursor().copy(sql.SQL("COPY {} ({}) FROM STDIN").format(t, clist)) as dst:
            for block in src:
                dst.write(block)
        n = local.execute(sql.SQL("SELECT count(*) FROM {}").format(t)).fetchone()[0]
    log(f"refreshed {schema}.{table}: {n} rows")
    return n


def weekly_copy_due(copied_at: str | None, now: datetime | None = None) -> bool:
    """A whole copy once a week, only at night (Hanoi), so the copy's functions and rules never drift for long."""
    now = now or datetime.now(timezone.utc)
    if not copied_at:
        return True
    return (now - datetime.fromisoformat(copied_at)).total_seconds() >= WEEKLY_S and now.hour in NIGHT_UTC_HOURS


# ---------------------------------------------------------------------------------------------- the changes

def _text(v) -> str | None:
    if v is None:
        return None
    if v is True:
        return "true"
    if v is False:
        return "false"
    return v if isinstance(v, str) else str(v)


class SchemaGap(LookupError):
    """The copy lacks a table or a column that main has: refresh that table (or make a whole copy)."""

    def __init__(self, schema: str, table: str, what: str):
        super().__init__(what)
        self.schema, self.table = schema, table


class Applier:
    """Writes wal2json format-2 changes into the copy. Column types come from the copy itself, and every value is
    sent as text and cast there, so any type with a text form works (json, arrays, enums, bytea, uuid...)."""

    def __init__(self, local: psycopg.Connection):
        self.local = local
        self.cols: dict[tuple[str, str], dict[str, str]] = {}
        # Columns made GENERATED ALWAYS AS IDENTITY (9 Dec 2026: ops_fix_log stopped the copy, "cannot insert a
        # non-DEFAULT value into column id"). Main's value is written with OVERRIDING SYSTEM VALUE on insert, and
        # such a column is never SET by an update (Postgres allows only DEFAULT there; main cannot change it either).
        self.always: dict[tuple[str, str], set[str]] = {}

    def columns(self, schema: str, table: str) -> dict[str, str]:
        key = (schema, table)
        if key not in self.cols:
            rows = self.local.execute(
                "SELECT a.attname, format_type(a.atttypid, a.atttypmod), a.attgenerated <> '', a.attidentity = 'a' "
                "FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace "
                "WHERE n.nspname = %s AND c.relname = %s AND a.attnum > 0 AND NOT a.attisdropped",
                (schema, table)).fetchall()
            if not rows:
                raise SchemaGap(schema, table, f"no table {schema}.{table} in the copy")
            self.cols[key] = {n: ("" if gen else t) for n, t, gen, _ in rows}
            self.always[key] = {n for n, _, _, always in rows if always}
        return self.cols[key]

    def identity_always(self, schema: str, table: str) -> set[str]:
        self.columns(schema, table)
        return self.always[(schema, table)]

    def _vals(self, schema, table, items):
        types = self.columns(schema, table)
        out = []
        for it in items:
            name = it["name"]
            if name not in types:
                raise SchemaGap(schema, table, f"no column {schema}.{table}.{name} in the copy")
            if types[name] == "":  # generated: the copy makes it itself
                continue
            out.append((name, types[name], _text(it.get("value"))))
        return out

    def apply(self, ch: dict) -> None:
        act = ch.get("action")
        if act in ("B", "C", "M"):
            return
        schema, table = ch["schema"], ch["table"]
        if schema not in SCHEMAS:
            return
        t = sql.Identifier(schema, table)
        if act == "T":
            self.local.execute(sql.SQL("TRUNCATE {} CASCADE").format(t))
            return
        pk = [p["name"] for p in ch.get("pk") or []]
        if not pk:  # old hand-made backup tables (main has five, Nov 2026): their rows wait for the next whole copy
            SKIPPED.add(f"{schema}.{table}")
            return
        if act == "D":
            ident = {i["name"]: i for i in ch.get("identity") or []}
            vals = self._vals(schema, table, [ident[k] for k in pk])
            where = sql.SQL(" AND ").join(
                sql.SQL("{} = %s::{}").format(sql.Identifier(n), sql.SQL(ty)) for n, ty, _ in vals)
            self.local.execute(sql.SQL("DELETE FROM {} WHERE ").format(t) + where, [v for _, _, v in vals])
            return
        vals = self._vals(schema, table, ch.get("columns") or [])
        always = self.identity_always(schema, table)
        settable = [v for v in vals if v[0] not in always]
        if act == "U":
            # Update the row in place by its old key (the key may have changed; unchanged large values are left
            # out of the change, so an insert could not carry them). Only a row the copy lacks is inserted.
            ident = {i["name"]: i for i in ch.get("identity") or []}
            given = {i["name"]: i for i in ch.get("columns") or []}
            keys = self._vals(schema, table, [ident.get(k) or given[k] for k in pk])
            where = sql.SQL(" AND ").join(sql.SQL("{} = %s::{}").format(sql.Identifier(n), sql.SQL(ty)) for n, ty, _ in keys)
            if settable:
                sets = sql.SQL(", ").join(sql.SQL("{} = %s::{}").format(sql.Identifier(n), sql.SQL(ty)) for n, ty, _ in settable)
                cur = self.local.execute(sql.SQL("UPDATE {} SET ").format(t) + sets + sql.SQL(" WHERE ") + where,
                                         [v for *_, v in settable] + [v for *_, v in keys])
            else:
                cur = self.local.execute(sql.SQL("SELECT 1 FROM {} WHERE ").format(t) + where, [v for *_, v in keys])
            if cur.rowcount:
                return
        names = [n for n, _, _ in vals]
        overriding = sql.SQL(" OVERRIDING SYSTEM VALUE") if any(n in always for n in names) else sql.SQL("")
        ins = sql.SQL("INSERT INTO {} ({}){} VALUES ({})").format(
            t, sql.SQL(", ").join(map(sql.Identifier, names)), overriding,
            sql.SQL(", ").join(sql.SQL("%s::{}").format(sql.SQL(ty)) for _, ty, _ in vals))
        rest = [n for n in names if n not in pk and n not in always]
        if rest:
            ins += sql.SQL(" ON CONFLICT ({}) DO UPDATE SET {}").format(
                sql.SQL(", ").join(map(sql.Identifier, pk)),
                sql.SQL(", ").join(sql.SQL("{0} = EXCLUDED.{0}").format(sql.Identifier(n)) for n in rest))
        else:
            ins += sql.SQL(" ON CONFLICT DO NOTHING")
        self.local.execute(ins, [v for *_, v in vals])


def read_and_apply(main: psycopg.Connection, local: psycopg.Connection) -> tuple[int, bool]:
    """One round: (changes written, caught up)."""
    rows = main.execute(
        "SELECT lsn::text, data FROM pg_logical_slot_peek_changes(%s, NULL, %s, " + ", ".join(["%s"] * len(PLUGIN_OPTS)) + ")",
        [SLOT, BATCH, *PLUGIN_OPTS]).fetchall()
    if not rows:
        return 0, True
    changes = [(lsn, json.loads(data, parse_float=str, parse_int=str)) for lsn, data in rows]
    # Only whole transactions: stop at the last commit.
    last_commit = max((i for i, (_, c) in enumerate(changes) if c.get("action") == "C"), default=None)
    if last_commit is None:
        return 0, False
    ap = Applier(local)
    n = 0
    with local.transaction():
        local.execute("SET LOCAL session_replication_role = replica")
        for _, change in changes[: last_commit + 1]:
            ap.apply(change)
            n += 1
    main.execute("SELECT pg_replication_slot_advance(%s, %s::pg_lsn)", (SLOT, rows[last_commit][0]))
    return n, len(rows) < BATCH


# ---------------------------------------------------------------------------------------------- the loop

def lesson_recording(main: psycopg.Connection) -> bool:
    """A whole copy reads everything: not while a lesson records (the main server is small)."""
    try:
        r = main.execute("SELECT EXISTS (SELECT 1 FROM public.ops_server_checkins WHERE server = 'lesson-monitor' "
                         "AND state = 'working' AND last_seen > now() - interval '10 minutes')").fetchone()
        return bool(r and r[0])
    except Exception:  # noqa: BLE001: not readable means we cannot tell; do not hold the copy back for it
        return False


def report(main, state: str, behind: int | None, caught: datetime | None, copied: datetime | None, note: str | None,
           detail: dict) -> None:
    try:
        main.execute("SELECT public.ops_standby_report(%s, %s, %s, %s, %s, %s::jsonb)",
                     (state, behind, caught, copied, note, json.dumps(detail)))
    except Exception as e:  # noqa: BLE001
        log(f"report failed: {str(e)[:200]}")


def state_load() -> dict:
    try:
        return json.loads((DATA / "state.json").read_text())
    except Exception:  # noqa: BLE001
        return {}


def state_save(s: dict) -> None:
    tmp = DATA / "state.json.tmp"
    tmp.write_text(json.dumps(s))
    tmp.replace(DATA / "state.json")


def run() -> int:
    st = state_load()
    need_copy = not st.get("copied_at")
    last_redo = 0.0
    caught_at: datetime | None = None
    last_report = 0.0
    note: str | None = None
    fails = 0
    while True:
        if not handed_over():
            log("waiting for the lesson monitor to hand over the password")
            time.sleep(60)
            continue
        try:
            main, host = connect_main()
        except Exception as e:  # noqa: BLE001
            log(str(e))
            fails += 1
            time.sleep(min(300, 30 * 2 ** min(fails - 1, 4)))
            continue
        try:
            local = psycopg.connect(local_dsn(), autocommit=True)
            applied = 0
            refreshed = 0
            while True:
                if not main.execute("SELECT 1 FROM pg_replication_slots WHERE slot_name = %s", (SLOT,)).fetchone():
                    need_copy, note = True, "slot_missing"
                if need_copy:
                    if time.time() - last_redo < REDO_MIN_S or lesson_recording(main):
                        report(main, "trouble", None, caught_at, _dt(st.get("copied_at")), note or "copy_waiting", {})
                        time.sleep(60)
                        continue
                    last_redo = time.time()
                    report(main, "copying", None, caught_at, _dt(st.get("copied_at")), note, {})
                    local.close()
                    info = make_whole_copy(host)
                    st = {"copied_at": datetime.now(timezone.utc).isoformat(), "why": note or "first", **info}
                    state_save(st)
                    local = psycopg.connect(local_dsn(), autocommit=True)
                    need_copy, note = False, None
                if not need_copy and weekly_copy_due(st.get("copied_at")) and not lesson_recording(main):
                    need_copy, note = True, "weekly"
                    continue
                try:
                    n, done = read_and_apply(main, local)
                    refreshed = 0
                except SchemaGap as e:  # a new table or column (a migration): that table again, not everything
                    refreshed += 1
                    if refreshed > REFRESH_MAX:
                        log(f"cannot write a change ({e}) after {REFRESH_MAX} table refreshes; a new whole copy follows")
                        need_copy, note, refreshed = True, "schema_changed", 0
                        continue
                    log(f"cannot write a change ({e}); refreshing {e.schema}.{e.table}")
                    try:
                        refresh_table(host, main, local, e.schema, e.table)
                        st["refreshed"] = st.get("refreshed", 0) + 1
                        state_save(st)
                    except Exception as e2:  # noqa: BLE001: the old way still works
                        log(f"refresh failed ({str(e2)[:200]}); a new whole copy follows")
                        need_copy, note, refreshed = True, "schema_changed", 0
                    continue
                except LookupError as e:
                    log(f"cannot write a change ({e}); a new whole copy follows")
                    need_copy, note = True, "schema_changed"
                    continue
                applied += n
                fails = 0
                if done:
                    caught_at = datetime.now(timezone.utc)
                if time.time() - last_report > REPORT_S:
                    behind = main.execute(
                        "SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn)::bigint "
                        "FROM pg_replication_slots WHERE slot_name = %s", (SLOT,)).fetchone()
                    report(main, "live", behind[0] if behind else None, caught_at, _dt(st.get("copied_at")), None,
                           {"pooler": host, "applied": applied, "problems": st.get("problems", 0),
                            "tables_refreshed": st.get("refreshed", 0),
                            "no_key": sorted(SKIPPED)[:10]})
                    last_report, applied = time.time(), 0
                time.sleep(0 if not done else POLL_S)
        except Exception as e:  # noqa: BLE001: the main server froze, the network dropped, or the copy is down
            log(f"round stopped: {str(e)[:300]}")
            if time.time() - last_report > REPORT_S:  # say so, or Fix it only sees the copy fall silent
                report(main, "trouble", None, caught_at, _dt(st.get("copied_at")), "error", {"error": str(e)[:200]})
                last_report = time.time()
            # Back off while main does not answer (outside review, 11 Dec 2026): 15 s, 30 s, 1 min ... at most 5 min,
            # so a struggling server is not asked again and again; back to 15 s after a good round.
            fails += 1
            time.sleep(min(300, 15 * 2 ** min(fails - 1, 5)))
            continue
        finally:
            try:
                main.close()
            except Exception:  # noqa: BLE001
                pass


def handed_over() -> bool:
    """The lesson monitor sent this server's verifier to the main database (standby_hook.py)."""
    try:
        v = (HAND / "verifier").read_text().strip()
        return bool(v) and (HAND / "verifier.sent").read_text().strip() == v
    except OSError:
        return False


def _dt(s: str | None) -> datetime | None:
    return datetime.fromisoformat(s) if s else None


if __name__ == "__main__":
    sys.exit(run())
