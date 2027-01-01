"""The nightly and hourly database backup, made on this server (owner, 8 Dec 2026: "build the nightly backup";
extended Jan 2027 for the self-hosted primary database and encrypted hourly R2 backups).

Two database sources, chosen by one setting (`HEC_BACKUP_SOURCE`, or `<HEC_STANDBY_DATA>/backup-source`):
  - `standby` (default): signs in through the IPv4 pooler read-only as `hec_standby` and runs the dump tools inside
    `hec-standby-db` (or a throwaway `supabase/postgres` container).
  - `own-server` (`local` / `hec-supa-db`): signs in locally to the self-hosted primary `hec-supa-db` container in one
    repeatable-read snapshot (`pg_export_snapshot` + `pg_dump --snapshot`), producing the exact same portable archive
    (`roles.sql`, `schema.sql`, `data.sql`, `authstorage.sql`, `authstorage_changes.sql`, `cron.sql`,
    `default_acl.sql`, `supabase_migrations.sql`) and running the same proven `restore_test.py` + `rebuild_drill.py`.
    Replaces `scripts/own-server/hec_supa_backup.py`. Every missing prerequisite, snapshot failure, missing part,
    restore-test mismatch, or hand-over failure fails loudly (non-zero exit code).

Modes:
  - `db_backup.py` (nightly, `hec-db-backup.timer`, 03:23 Hanoi): full single-snapshot backup, local retention
    (`KEEP_DAILY = 14`, `KEEP_MONTHLY = 12`), full `restore_test.py` + `rebuild_drill.py`, hand-over to the lesson
    monitor for R2 (`daily/`, `monthly/`), and optional encrypted Google Drive secondary copy.
  - `db_backup.py --hourly` (`hec-db-backup-hourly.timer`, hourly at :13): single-snapshot backup kept 48 hours
    locally (`<backups>/hourly/YYYY-MM-DDTHH.tar.gz`), encrypted client-side with `age` (`BACKUP_AGE_RECIPIENT`), and
    sent off-server to R2 (`hec-backups/hourly/YYYY-MM-DDTHH.tar.gz.age`, kept 48 hours / 2 days inside R2's 10 GB
    free tier). Fails loudly if encryption or off-server upload fails.
  - `db_backup.py --retest`: restore-tests the newest local archive in a throwaway container without touching main.
  - `db_backup.py --gdrive-sync` / `--verify-gdrive`: encrypted Google Drive upload and restore verification.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Mapping

try:
    import fcntl
except ImportError:  # pragma: no cover - Windows local test environment
    fcntl = None  # type: ignore[assignment]

try:
    import pwd
except ImportError:  # pragma: no cover - Windows local test environment
    pwd = None  # type: ignore[assignment]

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))  # the service runs python -I, which leaves the script's folder out

import standby_sync as sb  # noqa: E402  (the backup copy's settings: poolers, login, passwords, container)

BACKUPS = Path(os.environ.get("HEC_BACKUP_DIR", str(sb.DATA / "backups")))
HAND = Path(os.environ.get("HEC_BACKUP_HAND", "/var/lib/hec-monitor/backup"))
HAND_USER = os.environ.get("HEC_BACKUP_HAND_USER", "hecmon")
IMAGE = os.environ.get("HEC_STANDBY_IMAGE", "supabase/postgres:17.6.1.054")
DUMP = HERE / "dump"
PARTS = ("roles", "schema", "data")
# Packed when made:
#   cron (11 Dec 2026): scheduled jobs (pg_cron).
#   authstorage & authstorage_changes (12 Dec 2026): baseline auth/storage tables + app policies & triggers.
#   default_acl & supabase_migrations (Jan 2027): source pg_default_acl + platform schema grants, and migration ledger.
EXTRA_PARTS = ("cron", "authstorage", "authstorage_changes", "default_acl", "supabase_migrations")
KEEP_DAILY = 14
KEEP_MONTHLY = 12
KEEP_HOURLY = int(os.environ.get("HEC_KEEP_HOURLY_LOCAL", "48"))
KEEP_HOURLY_R2 = int(os.environ.get("HEC_KEEP_HOURLY_R2", "48"))
FINGERPRINT_END = ".fingerprint.json"
TRIES = 3
HOURLY_TRIES = 3
TRY_GAP_S = int(os.environ.get("HEC_BACKUP_TRY_GAP_S", 15 * 60))
HOURLY_TRY_GAP_S = int(os.environ.get("HEC_HOURLY_TRY_GAP_S", 30))
BUSY_WAIT_S = int(os.environ.get("HEC_BACKUP_BUSY_WAIT_S", 3 * 3600))
HOURLY_BUSY_WAIT_S = int(os.environ.get("HEC_HOURLY_BUSY_WAIT_S", 20 * 60))
BUSY_LOOK_S = 5 * 60
PART_TIMEOUT_S = 30 * 60
MIN_DATA_BYTES = 1_000_000
RESTORE_TEST = os.environ.get("HEC_RESTORE_TEST", "1") != "0"
REBUILD_DRILL = os.environ.get("HEC_REBUILD_DRILL", "1") != "0"
HANOI = timedelta(hours=7)

OWN_SERVER_ALIASES = frozenset({"own-server", "own_server", "local", "hec-supa-db"})
STANDBY_ALIASES = frozenset({"standby", "cloud", "pooler"})


@dataclass(frozen=True)
class SourceConfig:
    mode: str
    strict: bool
    container: str
    hosts: list[str]
    host_port: int
    user: str
    sslmode: str
    dump_host_override: str | None
    dump_port: int
    use_host_net_fallback: bool

    def dump_host(self, host: str) -> str:
        return self.dump_host_override if self.dump_host_override else host

    def dsn(self, host: str, password: str) -> str:
        if self.mode == "standby":
            return sb.main_dsn(host)
        from psycopg.conninfo import make_conninfo
        return make_conninfo(
            host=host,
            port=self.host_port,
            dbname="postgres",
            user=self.user,
            password=password,
            sslmode=self.sslmode,
            connect_timeout=15,
            application_name="hec-backup",
        )


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ} {msg}", flush=True)


def hanoi_day(now: datetime) -> str:
    """The copy is named by the Hanoi date: the 20:23 UTC run is 03:23 the next morning there."""
    return (now.astimezone(timezone.utc) + HANOI).date().isoformat()


def hanoi_hour(now: datetime) -> str:
    """Hourly copies are named by the Hanoi date and hour: YYYY-MM-DDTHH."""
    return (now.astimezone(timezone.utc) + HANOI).strftime("%Y-%m-%dT%H")


def _is_root() -> bool:
    return hasattr(os, "geteuid") and os.geteuid() == 0


def _lock_file(path: Path, wait_s: int = 0, sleep: Callable[[float], None] = time.sleep):
    f = open(path, "w")
    if fcntl is None:
        return f
    deadline = time.time() + max(0, wait_s)
    while True:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return f
        except OSError:
            if time.time() >= deadline:
                f.close()
                return None
            sleep(5)


# ---------------------------------------------------------------------------------------------- source selection

def backup_source(env: Mapping[str, str] | None = None) -> str:
    """Which database to back up: 'standby' (default, cloud via pooler) or 'own-server' (local hec-supa-db)."""
    e = os.environ if env is None else env
    raw = (e.get("HEC_BACKUP_SOURCE") or "").strip().lower()
    if not raw:
        src_file = sb.DATA / "backup-source"
        try:
            if src_file.is_file() and not src_file.is_symlink():
                raw = src_file.read_text(encoding="utf-8").strip().lower()
        except OSError:
            raw = ""
    if not raw or raw in STANDBY_ALIASES:
        return "standby"
    if raw in OWN_SERVER_ALIASES:
        return "own-server"
    raise ValueError(f"Unknown HEC_BACKUP_SOURCE value: {raw!r} (expected 'standby' or 'own-server')")


def own_server_password(env: Mapping[str, str] | None = None) -> str:
    """Read the own-server database password from a 0600 file (`HEC_OWN_DB_PASSWORD_FILE`, `keys.json`, or `db.env`)."""
    e = os.environ if env is None else env
    pw_file = (e.get("HEC_OWN_DB_PASSWORD_FILE") or "").strip()
    if pw_file:
        p = Path(pw_file)
        if p.is_symlink() or not p.is_file():
            raise OSError("HEC_OWN_DB_PASSWORD_FILE is missing or is a symlink")
        val = p.read_text(encoding="utf-8").strip()
        if not val:
            raise OSError("HEC_OWN_DB_PASSWORD_FILE is empty")
        return val

    keys_path = Path((e.get("HEC_OWN_KEYS_FILE") or "").strip() or "/etc/hec-supabase/keys.json")
    if keys_path.is_file() and not keys_path.is_symlink():
        try:
            data = json.loads(keys_path.read_text(encoding="utf-8"))
        except ValueError as exc:
            raise OSError("HEC_OWN_KEYS_FILE is not valid JSON") from exc
        val = str((data or {}).get("db_password") or "").strip()
        if val:
            return val

    env_path = Path((e.get("HEC_OWN_ENV_FILE") or "").strip() or "/etc/hec-supabase/db.env")
    if env_path.is_file() and not env_path.is_symlink():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if s.startswith("POSTGRES_PASSWORD="):
                val = s.split("=", 1)[1].strip().strip('"').strip("'")
                if val:
                    return val

    raise OSError("Own-server database password is not configured (set HEC_OWN_DB_PASSWORD_FILE or /etc/hec-supabase/keys.json)")


def source_config(env: Mapping[str, str] | None = None, *, force_strict: bool = False) -> SourceConfig:
    e = os.environ if env is None else env
    mode = backup_source(e)
    strict = force_strict or mode == "own-server" or (e.get("HEC_BACKUP_STRICT") or "").strip() == "1"
    if mode == "own-server":
        host = (e.get("HEC_OWN_DB_HOST") or "127.0.0.1").strip()
        host_port = int((e.get("HEC_OWN_DB_PORT") or "54323").strip())
        use_host_net = (e.get("HEC_OWN_DB_USE_HOST_NET") or "").strip() == "1"
        c_host = host if use_host_net else (e.get("HEC_OWN_DB_CONTAINER_HOST") or "127.0.0.1").strip()
        c_port = host_port if use_host_net else int((e.get("HEC_OWN_DB_CONTAINER_PORT") or "5432").strip())
        return SourceConfig(
            mode="own-server",
            strict=strict,
            container=(e.get("HEC_OWN_DB_CONTAINER") or "hec-supa-db").strip(),
            hosts=[host],
            host_port=host_port,
            user=(e.get("HEC_OWN_DB_USER") or "supabase_admin").strip(),
            sslmode=(e.get("HEC_OWN_DB_SSL") or "disable").strip(),
            dump_host_override=c_host,
            dump_port=c_port,
            use_host_net_fallback=use_host_net,
        )
    return SourceConfig(
        mode="standby",
        strict=strict,
        container=sb.CONTAINER,
        hosts=pooler_order(),
        host_port=sb.MAIN_PORT,
        user=sb.MAIN_USER,
        sslmode=sb.MAIN_SSL,
        dump_host_override=None,
        dump_port=sb.MAIN_PORT,
        use_host_net_fallback=True,
    )


def resolve_credentials(cfg: SourceConfig, env: Mapping[str, str] | None = None) -> str:
    if cfg.mode == "own-server":
        return own_server_password(env)
    return sb.secret("main-password")


# ---------------------------------------------------------------------------------------------- the dump

def script_for(
    part: str,
    host: str,
    password: str,
    snapshot: str | None = None,
    *,
    port: int | None = None,
    user: str | None = None,
    sslmode: str | None = None,
) -> bytes:
    """The bash script for one file: the connection first (on stdin, so no password shows in `ps`), then the CLI's."""
    env = {
        **({"HEC_SNAPSHOT": snapshot} if snapshot else {}),
        "PGHOST": host,
        "PGPORT": str(sb.MAIN_PORT if port is None else port),
        "PGUSER": sb.MAIN_USER if user is None else user,
        "PGPASSWORD": password,
        "PGDATABASE": "postgres",
        "PGSSLMODE": sb.MAIN_SSL if sslmode is None else sslmode,
        "PGCONNECT_TIMEOUT": "15",
        "PGAPPNAME": "hec-backup",
    }
    head = "set -euo pipefail\n" + "".join(f"export {k}={shlex.quote(v)}\n" for k, v in env.items())
    return (head + (DUMP / f"{part}.sh").read_text(encoding="utf-8")).encode()


def container_running(name: str | None = None) -> bool:
    target = sb.CONTAINER if name is None else name
    try:
        r = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", target], capture_output=True, text=True,
                           timeout=30)
        return r.returncode == 0 and r.stdout.strip() == "true"
    except Exception:  # noqa: BLE001: no docker answer = not running
        return False


def bash_cmd(running: bool, container: str | None = None) -> list[str]:
    """Inside the target database's container when it runs; otherwise a throwaway one of the same image."""
    target = sb.CONTAINER if container is None else container
    if running:
        return ["docker", "exec", "-i", target, "bash", "-s"]
    return ["docker", "run", "--rm", "-i", "--network", "host", "--entrypoint", "bash", IMAGE, "-s"]


def scrub(text: str, password: str) -> str:
    """One short line for Fix it: no password, no newlines."""
    if password:
        text = text.replace(password, "***")
    text = re.sub(r"\s+", " ", text).strip()
    return text[-300:]


def dump_part(
    part: str,
    host: str,
    password: str,
    out: Path,
    running: bool,
    snapshot: str | None = None,
    *,
    container: str | None = None,
    port: int | None = None,
    user: str | None = None,
    sslmode: str | None = None,
) -> str | None:
    """Write one file; None when it worked, else the reason."""
    with open(out, "wb") as f:
        try:
            r = subprocess.run(
                bash_cmd(running, container=container),
                input=script_for(part, host, password, snapshot, port=port, user=user, sslmode=sslmode),
                stdout=f,
                stderr=subprocess.PIPE,
                timeout=PART_TIMEOUT_S,
            )
        except subprocess.TimeoutExpired:
            return f"reading the {part} took longer than {PART_TIMEOUT_S // 60} minutes"
    if r.returncode != 0:
        return scrub((r.stderr or b"").decode("utf-8", "replace")[-600:], password) or f"exit {r.returncode}"
    return None


WHAT = {"roles": "Could not read the roles", "schema": "Could not read the tables", "data": "Could not read the data"}


def check(work: Path) -> str | None:
    """The workflow's checks: a copy that looks empty is worse than none, it would sit there looking fine."""
    data = work / "data.sql"
    size = data.stat().st_size if data.exists() else 0
    if size <= MIN_DATA_BYTES:
        return f"The copy is too small ({size} bytes): something went wrong while reading"
    has_students = has_users = False
    with open(data, "rb") as f:
        for line in f:
            if line.startswith(b"COPY "):
                has_students = has_students or line.startswith((b'COPY "public"."students" ', b"COPY public.students "))
                has_users = has_users or line.startswith((b'COPY "auth"."users" ', b"COPY auth.users "))
                if has_students and has_users:
                    break
    if not has_students:
        return "The copy has no students table"
    if not has_users:
        return "The copy has no sign-in accounts"
    return None


class Snapshot:
    """The moment the dump reads (11 Dec 2026, restore test): the source state is fixed for every dump file and for the
    fingerprint the restore test compares with."""

    def __init__(self, host: str, dsn: str | None = None):
        self.conn = None
        self.id: str | None = None
        self.error: str | None = None
        try:
            import psycopg
            self.conn = psycopg.connect(sb.main_dsn(host) if dsn is None else dsn)
            self.conn.execute("SET statement_timeout = '30min'")
            self.conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            self.id = self.conn.execute("SELECT pg_export_snapshot()").fetchone()[0]
        except Exception as e:  # noqa: BLE001
            self.error = str(e)[:200]
            log(f"backup: no snapshot ({self.error[:150]}); the restore test waits for another night")
            self.close()

    def has_table(self, regclass_name: str) -> bool:
        if not self.conn:
            return False
        try:
            return bool(self.conn.execute("SELECT to_regclass(%s) IS NOT NULL", (regclass_name,)).fetchone()[0])
        except Exception:  # noqa: BLE001
            return False

    def has_schema(self, schema_name: str) -> bool:
        if not self.conn:
            return False
        try:
            return bool(self.conn.execute("SELECT to_regnamespace(%s) IS NOT NULL", (schema_name,)).fetchone()[0])
        except Exception:  # noqa: BLE001
            return False

    def cron_sql(self) -> str | None:
        """The scheduled jobs (pg_cron), as statements that make them again. pg_dump leaves them out: cron.job belongs to
        the pg_cron extension, whose schema the dumps skip."""
        if not self.conn:
            return None
        try:
            if not self.conn.execute("SELECT to_regclass('cron.job') IS NOT NULL").fetchone()[0]:
                return None
            rows = self.conn.execute(
                "SELECT format('SELECT cron.schedule(%L, %L, %L);', jobname, schedule, command) || "
                "CASE WHEN active THEN '' ELSE format(' SELECT cron.alter_job((SELECT jobid FROM cron.job "
                "WHERE jobname = %L), active := false);', jobname) END "
                "FROM cron.job WHERE jobname IS NOT NULL ORDER BY jobname").fetchall()
            head = ("-- The scheduled jobs (pg_cron) of the live database, read in the same moment as data.sql.\n"
                    "-- Restore: after data.sql, in a project where pg_cron is switched on (Database > Extensions).\n"
                    "CREATE EXTENSION IF NOT EXISTS pg_cron;\n")
            return head + "".join(r[0] + "\n" for r in rows)
        except Exception as e:  # noqa: BLE001
            log(f"backup: could not read the scheduled jobs ({str(e)[:150]})")
            return None

    def default_acl_sql(self) -> str | None:
        """Default privileges (pg_default_acl) and platform schema USAGE grants, read in the same snapshot."""
        if not self.conn:
            return None
        try:
            import portable
            acl_rows = self.conn.execute(
                "SELECT pg_get_userbyid(d.defaclrole), n.nspname, d.defaclobjtype::text, "
                "CASE WHEN a.grantee = 0 THEN '' ELSE pg_get_userbyid(a.grantee) END, "
                "a.privilege_type, a.is_grantable, pg_get_userbyid(a.grantor) "
                "FROM pg_default_acl d "
                "LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace "
                "CROSS JOIN LATERAL aclexplode(d.defaclacl) a "
                "ORDER BY 1, 2 NULLS FIRST, 3, 7, 4, 5, 6"
            ).fetchall()
            schema_rows = self.conn.execute(
                "SELECT n.nspname, CASE WHEN a.grantee = 0 THEN '' ELSE pg_get_userbyid(a.grantee) END, "
                "a.privilege_type, a.is_grantable "
                "FROM pg_namespace n "
                "CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a "
                "WHERE n.nspname IN ('realtime', 'graphql_public') "
                "AND (a.grantee = 0 OR pg_get_userbyid(a.grantee) IN ('anon', 'authenticated', 'service_role')) "
                "ORDER BY 1, 2, 3, 4"
            ).fetchall()
            return portable.render_default_acl_sql(acl_rows, schema_rows)
        except Exception as e:  # noqa: BLE001
            log(f"backup: could not read default privileges ({str(e)[:150]})")
            return None

    def fingerprint(self) -> dict | None:
        if not self.conn:
            return None
        try:
            import restore_test
            self.conn.execute(restore_test.FINGERPRINT_PATH)
            return json.loads(self.conn.execute(restore_test.FINGERPRINT_SQL).fetchone()[0])
        except Exception as e:  # noqa: BLE001
            log(f"backup: could not read main's fingerprint ({str(e)[:150]})")
            return None

    def close(self) -> None:
        if self.conn:
            try:
                self.conn.close()
            except Exception:  # noqa: BLE001
                pass
        self.conn = None


def portable_parts(work: Path) -> dict | None:
    """After the dumps: take the pg_attver lines out of schema.sql, supabase_migrations.sql and authstorage.sql, and
    split authstorage.sql into Supabase's baseline (kept under that name) and the app's own rules
    (authstorage_changes.sql). Returns the counts, or None when authstorage.sql could not be split."""
    import portable
    try:
        cut = portable.strip_attver(work / "schema.sql")
    except OSError as e:
        log(f"backup: could not clean schema.sql ({str(e)[:120]})")
        cut = 0
    mig = work / "supabase_migrations.sql"
    if mig.exists():
        try:
            cut += portable.strip_attver(mig)
        except OSError as e:
            log(f"backup: could not clean supabase_migrations.sql ({str(e)[:120]})")
    src = work / "authstorage.sql"
    if not src.exists():
        return {"attver_lines": cut}
    try:
        cut += portable.strip_attver(src)
        base, changes, n = portable.split_authstorage(src.read_text(encoding="utf-8"))
        if n["entries"] == 0:
            raise ValueError("no pg_dump headings in authstorage.sql")
        (work / "authstorage_changes.sql").write_text(changes, encoding="utf-8")
        src.write_text(base, encoding="utf-8")
        return {"attver_lines": cut, "file_rules": n["policies"], "side_triggers": n["triggers"]}
    except Exception as e:  # noqa: BLE001
        log(f"backup: could not split authstorage.sql ({str(e)[:150]}); the copy goes without it")
        src.unlink(missing_ok=True)
        (work / "authstorage_changes.sql").unlink(missing_ok=True)
        return None


def make_files(
    work: Path,
    hosts: list[str],
    password: str,
    *,
    cfg: SourceConfig | None = None,
) -> str | None:
    """roles, schema, data into work/; None when all required files are there and pass the checks. Also cron.sql,
    authstorage.sql, authstorage_changes.sql, default_acl.sql and supabase_migrations.sql (packed with them when made)
    and, for the restore test, main-fingerprint.json (never packed)."""
    target_container = cfg.container if cfg else sb.CONTAINER
    strict = cfg.strict if cfg else False
    running = container_running(target_container)
    if cfg and cfg.mode == "own-server" and not running and not cfg.use_host_net_fallback:
        return f"Own-server database container {target_container} is not running"

    why = "No pooler address to try" if not cfg or cfg.mode == "standby" else "No database address configured"
    for host in hosts:
        why = None
        dsn = cfg.dsn(host, password) if cfg else None
        dump_host = cfg.dump_host(host) if cfg else host
        dump_port = cfg.dump_port if cfg else None
        dump_user = cfg.user if cfg else None
        dump_ssl = cfg.sslmode if cfg else None
        snap = Snapshot(host, dsn=dsn)
        try:
            if strict and not snap.id:
                why = f"Could not export a consistent database snapshot: {scrub(snap.error or 'no snapshot', password)}"
            if why is None:
                for part in PARTS:
                    why = dump_part(
                        part, dump_host, password, work / f"{part}.sql", running, snap.id,
                        container=target_container, port=dump_port, user=dump_user, sslmode=dump_ssl,
                    )
                    if why:
                        why = f"{WHAT[part]}: {why}"
                        break
            if why is None and snap.conn:
                has_cron = snap.has_table("cron.job")
                cron = snap.cron_sql() if has_cron else None
                if cron:
                    (work / "cron.sql").write_text(cron, encoding="utf-8")
                elif strict and has_cron:
                    why = "Could not read the scheduled jobs (cron.job)"
            if why is None and snap.conn:
                dacl = snap.default_acl_sql()
                if dacl:
                    (work / "default_acl.sql").write_text(dacl, encoding="utf-8")
                elif strict:
                    why = "Could not read default privileges (pg_default_acl)"
            if why is None and snap.has_schema("supabase_migrations"):
                mig_err = dump_part(
                    "supabase_migrations", dump_host, password, work / "supabase_migrations.sql", running, snap.id,
                    container=target_container, port=dump_port, user=dump_user, sslmode=dump_ssl,
                )
                if mig_err:
                    (work / "supabase_migrations.sql").unlink(missing_ok=True)
                    if strict:
                        why = f"Could not read migration history: {mig_err}"
                    else:
                        log(f"backup: could not read supabase_migrations ({mig_err}); continuing without it")
            if why is None:
                side = dump_part(
                    "authstorage", dump_host, password, work / "authstorage.sql", running, snap.id,
                    container=target_container, port=dump_port, user=dump_user, sslmode=dump_ssl,
                )
                if side:
                    (work / "authstorage.sql").unlink(missing_ok=True)
                    if strict:
                        why = f"Could not read sign-in and file definitions: {side}"
                    else:
                        log(f"backup: could not read the sign-in and file definitions ({side}); the copy goes without them")
            if why is None:
                made = portable_parts(work)
                if made:
                    (work / "portable.json").write_text(json.dumps(made))
                elif strict:
                    why = "Could not split auth and storage definitions into baseline and app changes"
            if why is None and snap.id and (work / "authstorage.sql").exists():
                fp = snap.fingerprint()
                if fp:
                    (work / "main-fingerprint.json").write_text(json.dumps(fp))
                elif strict:
                    why = "Could not read the source database fingerprint inside the backup snapshot"
        finally:
            snap.close()
        if why is None:
            return check(work)
        if "could not translate host name" not in why and "Connection refused" not in why \
                and "timeout expired" not in why and "Tenant or user not found" not in why:
            return why  # a refusal from the database itself: another pooler would say the same
    return why


def restore_check(work: Path, need_fingerprint: bool = True) -> dict | None:
    """The nightly restore test (restore_test.py) and, on the restored copy, the rebuild drill (rebuild_drill.py);
    None when there is nothing to compare with tonight. need_fingerprint=False (--retest): a copy whose fingerprint
    of main was not kept is still restored and drilled, and the result says compared: false."""
    fp = work / "main-fingerprint.json"
    if not (work / "authstorage.sql").exists() or (need_fingerprint and not fp.exists()):
        return None
    import restore_test
    os.chmod(work, 0o755)  # the test container's postgres user reads the files (read-only mount)
    for p in work.iterdir():
        os.chmod(p, 0o644)
    drill = None
    if REBUILD_DRILL:
        try:
            import rebuild_drill
            drill = rebuild_drill.run
        except Exception as e:  # noqa: BLE001
            log(f"backup: the rebuild drill is not here ({str(e)[:120]})")
    result = restore_test.run(work, json.loads(fp.read_text()) if fp.exists() else None, IMAGE, drill=drill)
    result["tested_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    log(f"backup: restore test {'passed' if result.get('ok') else 'FAILED'} in {result.get('took_s')} s: "
        f"{result.get('tables')} tables, {result.get('rows')} rows; {result.get('problems')}")
    d = result.get("drill")
    if isinstance(d, dict):
        log(f"backup: rebuild drill {'passed' if d.get('ok') else 'FAILED'} in {d.get('took_s')} s: "
            f"{[s.get('k') for s in d.get('steps', []) if not s.get('ok')] or 'every step'}")
    return result


# ---------------------------------------------------------------------------------------------- the file

def pack(work: Path, dest: Path) -> tuple[int, str]:
    """work/{roles,schema,data,...}.sql -> dest (.tar.gz), written beside it and renamed. Returns (bytes, sha256)."""
    dest.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, tmp = tempfile.mkstemp(dir=dest.parent, prefix=".pack.")
    os.close(fd)
    try:
        with tarfile.open(tmp, "w:gz") as t:
            for part in PARTS + EXTRA_PARTS:
                if part in EXTRA_PARTS and not (work / f"{part}.sql").exists():
                    continue
                t.add(work / f"{part}.sql", arcname=f"{part}.sql")
        os.chmod(tmp, 0o600)
        os.replace(tmp, dest)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise
    h = hashlib.sha256()
    with open(dest, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return dest.stat().st_size, h.hexdigest()


def prune(folder: Path, keep: int) -> list[str]:
    """Keep the newest `keep` copies (the names sort by date or hour)."""
    if not folder.is_dir():
        return []
    files = sorted(p for p in folder.iterdir() if p.is_file() and p.name.endswith(".tar.gz") and not p.name.startswith("."))
    gone = files[:-keep] if keep > 0 else files
    for p in gone:
        p.unlink(missing_ok=True)
    # Main's fingerprint kept beside a copy (fingerprint_beside) goes when its copy goes.
    kept = {p.name[:-len(".tar.gz")] for p in files if p not in gone}
    for f in folder.glob(f"*{FINGERPRINT_END}"):
        if f.name[:-len(FINGERPRINT_END)] not in kept:
            f.unlink(missing_ok=True)
    return [p.name for p in gone]


def fingerprint_beside(archive: Path) -> Path:
    """Where main's fingerprint for one kept copy lives: <folder>/<stamp>.fingerprint.json."""
    return archive.with_name(archive.name[:-len(".tar.gz")] + FINGERPRINT_END)


def keep_fingerprint(work: Path, archive: Path) -> None:
    src = work / "main-fingerprint.json"
    dest = fingerprint_beside(archive)
    try:
        if not src.exists():
            dest.unlink(missing_ok=True)
            return
        fd, tmp = tempfile.mkstemp(dir=archive.parent, prefix=".fp.")
        with os.fdopen(fd, "wb") as f:
            f.write(src.read_bytes())
            if hasattr(os, "fchmod"):
                os.fchmod(f.fileno(), 0o600)
        if not hasattr(os, "fchmod"):
            os.chmod(tmp, 0o600)
        os.replace(tmp, dest)
    except OSError as e:
        log(f"backup: could not keep main's fingerprint beside the copy ({str(e)[:120]})")


def _owner() -> tuple[int, int] | None:
    if pwd is None:
        return None
    try:
        u = pwd.getpwnam(HAND_USER)
        return u.pw_uid, u.pw_gid
    except KeyError:
        return None


def _put(folder: Path, name: str, write) -> None:
    """A new file in the monitor's folder: made under a fresh name (never through a link someone put there), given
    to the monitor's user, then renamed into place. Fails loudly when running as root and HAND_USER does not exist."""
    owner: tuple[int, int] | None = None
    if _is_root():
        owner = _owner()
        if owner is None:
            raise KeyError(f"hand-over user {HAND_USER!r} does not exist")
    fd, tmp = tempfile.mkstemp(dir=folder, prefix=".hand.")
    try:
        with os.fdopen(fd, "wb") as f:
            write(f)
            if owner is not None:
                os.fchown(f.fileno(), *owner)
            if hasattr(os, "fchmod"):
                os.fchmod(f.fileno(), 0o600)
        if not hasattr(os, "fchmod"):
            os.chmod(tmp, 0o600)
        os.replace(tmp, folder / name)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def hand_over(day: str, result: dict, archive: Path | None, folder: Path | None = None) -> bool:
    """The file (if any) first, then its .json: the monitor acts on the .json only."""
    folder = folder or HAND
    if folder.is_symlink() or not folder.is_dir():
        log(f"backup: no hand-over folder {folder}; hand-over failed")
        return False
    try:
        if archive is not None:
            with open(archive, "rb") as src:
                _put(folder, f"{day}.tar.gz", lambda f: shutil.copyfileobj(src, f, 1 << 20))
        _put(folder, f"{day}.json", lambda f: f.write(json.dumps({"day": day, **result}).encode()))
        return True
    except (OSError, KeyError) as exc:
        log(f"backup: hand-over failed ({str(exc)[:180]})")
        return False


# ---------------------------------------------------------------------------------------------- the run

def lesson_busy(hosts: list[str]) -> bool:
    """A lesson recording or a Lark upload moving (the same question the nightly restart asks)."""
    try:
        import psycopg
    except ImportError:
        return False
    cfg: SourceConfig | None = None
    pw: str | None = None
    try:
        c_cfg = source_config()
        if c_cfg.mode == "own-server":
            cfg = c_cfg
            pw = resolve_credentials(c_cfg)
    except (ValueError, OSError):
        pass
    for host in hosts:
        try:
            dsn = cfg.dsn(host, pw) if (cfg and pw is not None) else sb.main_dsn(host)
            with psycopg.connect(dsn, autocommit=True) as c:
                c.execute("SET statement_timeout = '20s'")
                r = c.execute(
                    "SELECT (SELECT count(*) FROM public.class_recordings WHERE status IN ('recording','uploading') "
                    "AND coalesce(updated_at, started_at) > now() - interval '2 hours') + "
                    "(SELECT count(*) FROM public.lark_raw_uploads WHERE state IN ('uploading','processing') "
                    "AND updated_at > now() - interval '30 minutes')").fetchone()
                return bool(r and r[0])
        except Exception:  # noqa: BLE001
            continue
    return False


def pooler_order() -> list[str]:
    hosts = list(sb.POOLERS)
    known = sb.DATA / "pooler"
    try:
        h = known.read_text().strip()
        if h in hosts:
            hosts.remove(h)
            hosts.insert(0, h)
    except OSError:
        pass
    return hosts


def run_once(day: str, password: str, hosts: list[str], *, cfg: SourceConfig | None = None) -> tuple[dict, Path | None]:
    work = sb.DATA / "backup-work"
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True, mode=0o700)
    try:
        why = make_files(work, hosts, password, cfg=cfg)
        if why:
            return {"ok": False, "error": why}, None
        daily = BACKUPS / "daily" / f"{day}.tar.gz"
        size, sha = pack(work, daily)
        keep_fingerprint(work, daily)
        monthly = day.endswith("-01")
        if monthly:
            m = BACKUPS / "monthly" / f"{day[:7]}.tar.gz"
            m.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            shutil.copy2(daily, m)
        prune(BACKUPS / "daily", KEEP_DAILY)
        prune(BACKUPS / "monthly", KEEP_MONTHLY)
        out: dict = {
            "ok": True,
            "source": cfg.mode if cfg else "standby",
            "bytes": size,
            "sha256": sha,
            "monthly": monthly,
            "made_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        parts = [p for p in PARTS + EXTRA_PARTS if (work / f"{p}.sql").exists()]
        if RESTORE_TEST:
            restored = restore_check(work)
            if restored is not None:
                restored["parts"] = parts
                out["restore"] = restored
            elif cfg and cfg.strict:
                out["restore"] = {
                    "ok": False,
                    "parts": parts,
                    "problems": ["the restore test did not run because snapshot or auth/storage files were missing"],
                }
        try:
            import gdrive_backup
            if gdrive_backup.is_configured():
                gd = gdrive_backup.upload_backup(daily, day, monthly=monthly)
                if gd.get("ok") and gdrive_backup.verify_on_backup() and gdrive_backup.age_secret_key():
                    ver = gdrive_backup.verify_restore(day=day)
                    gd["verified_at"] = ver.get("verified_at")
                    gd["decrypt_ok"] = ver.get("decrypt_ok")
                    gd["restore_ok"] = ver.get("restore_ok")
                    gd["restore_tables"] = ver.get("restore_tables")
                    gd["restore_rows"] = ver.get("restore_rows")
                    if not ver.get("ok"):
                        gd["ok"] = False
                        gd["error"] = ver.get("error")
                out["gdrive"] = gd
        except Exception as exc:  # noqa: BLE001: secondary off-site backup must never abort the R2/local run
            out["gdrive"] = {"ok": False, "configured": True, "encrypted": True, "day": day, "error": str(exc)[:300]}
        return out, daily
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main(sleep=time.sleep) -> int:
    sb.DATA.mkdir(parents=True, exist_ok=True)
    lock = _lock_file(sb.DATA / "backup.lock")
    if lock is None:
        log("backup: another run is going; this one stops")
        return 0
    day = hanoi_day(datetime.now(timezone.utc))
    try:
        cfg = source_config()
    except ValueError as exc:
        hand_over(day, {"ok": False, "error": str(exc)}, None)
        log(f"backup: invalid source setting ({exc})")
        return 1
    try:
        password = resolve_credentials(cfg)
    except OSError as exc:
        msg = (
            str(exc)
            if cfg.mode == "own-server"
            else "The lesson server's database login is not set up yet (the backup copy installs it): press Update the server in Fix it"
        )
        hand_over(day, {"ok": False, "error": msg}, None)
        log(f"backup: credentials missing ({cfg.mode}); not set up")
        return 1
    hosts = cfg.hosts

    waited = 0
    while waited < BUSY_WAIT_S and lesson_busy(hosts):
        if waited == 0:
            log("backup: a lesson is recording or a Lark upload is moving; waiting")
        sleep(BUSY_LOOK_S)
        waited += BUSY_LOOK_S

    result: dict = {"ok": False, "error": "not tried"}
    archive = None
    for attempt in range(1, TRIES + 1):
        t0 = time.time()
        result, archive = run_once(day, password, hosts, cfg=cfg)
        if result["ok"]:
            log(f"backup: {day} ({cfg.mode}) made in {time.time() - t0:.0f} s, {result['bytes']} bytes (try {attempt})")
            break
        log(f"backup: try {attempt} of {TRIES} failed: {result['error']}")
        if attempt < TRIES:
            sleep(TRY_GAP_S)
    if not result["ok"]:
        result["error"] = f"{result['error']} (tried {TRIES} times)"
    handed = hand_over(day, result, archive)
    restore_ok = True
    if result.get("ok") and cfg.strict and RESTORE_TEST:
        restore = result.get("restore")
        if not isinstance(restore, dict) or not restore.get("ok"):
            log("backup: restore test FAILED in strict mode; exiting non-zero")
            restore_ok = False
    if not handed:
        log("backup: hand-over failed; exiting non-zero")
    return 0 if (result["ok"] and handed and restore_ok) else 1


# ---------------------------------------------------------------------------------------------- hourly encrypted R2

def _write_hourly_status(backups_dir: Path, payload: dict) -> None:
    hdir = backups_dir / "hourly"
    hdir.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, tmp = tempfile.mkstemp(dir=hdir, prefix=".status.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            if hasattr(os, "fchmod"):
                os.fchmod(f.fileno(), 0o600)
            f.write(json.dumps(payload, indent=2) + "\n")
        if not hasattr(os, "fchmod"):
            os.chmod(tmp, 0o600)
        os.replace(tmp, hdir / "last-run.json")
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def hourly_once(
    stamp: str,
    password: str,
    cfg: SourceConfig,
    *,
    backups_dir: Path | None = None,
    env: Mapping[str, str] | None = None,
    run_cmd=subprocess.run,
    http_fn=None,
) -> dict:
    """Make one single-snapshot hourly copy, keep 48 hours locally, encrypt with age, and send off-server to R2."""
    import r2_offsite

    bdir = backups_dir or BACKUPS
    rec = r2_offsite.age_recipient(env)
    if not rec or not rec.startswith("age1"):
        return {
            "ok": False,
            "hour": stamp,
            "error": "BACKUP_AGE_RECIPIENT (age1...) is missing; refusing to run unencrypted hourly R2 backup",
        }
    tmode = r2_offsite.transport_mode(env)
    if not tmode:
        return {
            "ok": False,
            "hour": stamp,
            "error": "No off-server R2 credentials configured (set R2 S3 keys or HEC_FILES_SERVER_KEY)",
        }

    work = sb.DATA / "hourly-work"
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True, mode=0o700)
    try:
        why = make_files(work, cfg.hosts, password, cfg=cfg)
        if why:
            return {"ok": False, "hour": stamp, "source": cfg.mode, "error": why}
        local_tar = bdir / "hourly" / f"{stamp}.tar.gz"
        size, sha = pack(work, local_tar)
        keep_fingerprint(work, local_tar)
        prune(bdir / "hourly", KEEP_HOURLY)
        parts = [p for p in PARTS + EXTRA_PARTS if (work / f"{p}.sql").exists()]
        out: dict = {
            "ok": True,
            "hour": stamp,
            "source": cfg.mode,
            "parts": parts,
            "bytes": size,
            "sha256": sha,
            "made_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }
        e = os.environ if env is None else env
        if (e.get("HEC_HOURLY_RESTORE_TEST") or "").strip() == "1":
            restored = restore_check(work)
            out["restore"] = restored
            if not isinstance(restored, dict) or not restored.get("ok"):
                out["ok"] = False
                out["error"] = "Hourly restore test failed"
                return out

        kw = {"keep_remote": KEEP_HOURLY_R2, "env": env, "run_cmd": run_cmd}
        if http_fn is not None:
            kw["http_fn"] = http_fn
        r2 = r2_offsite.upload_hourly_encrypted(local_tar, stamp, **kw)
        out["r2"] = r2
        if not r2.get("ok"):
            out["ok"] = False
            out["error"] = f"Off-server R2 upload failed: {r2.get('error') or 'unknown error'}"
        return out
    finally:
        shutil.rmtree(work, ignore_errors=True)


def hourly(
    sleep=time.sleep,
    *,
    env: Mapping[str, str] | None = None,
    backups_dir: Path | None = None,
    now_fn: Callable[[], datetime] | None = None,
    run_cmd=subprocess.run,
    http_fn=None,
) -> int:
    """`--hourly`: single-snapshot archive kept 48h locally and sent encrypted (`age`) to R2 `hec-backups/hourly/`."""
    sb.DATA.mkdir(parents=True, exist_ok=True)
    bdir = backups_dir or BACKUPS
    lock = _lock_file(sb.DATA / "backup.lock", wait_s=120, sleep=sleep)
    now = now_fn() if now_fn else datetime.now(timezone.utc)
    stamp = hanoi_hour(now)
    if lock is None:
        msg = "Another backup held backup.lock for more than 2 minutes; hourly run aborted"
        log(f"backup: {msg}")
        _write_hourly_status(bdir, {"ok": False, "hour": stamp, "error": msg})
        return 1
    try:
        cfg = source_config(env, force_strict=True)
        password = resolve_credentials(cfg, env)
    except (ValueError, OSError) as exc:
        err = str(exc)[:300]
        log(f"backup: hourly setup failed ({err})")
        _write_hourly_status(bdir, {"ok": False, "hour": stamp, "error": err})
        return 1

    waited = 0
    while waited < HOURLY_BUSY_WAIT_S and lesson_busy(cfg.hosts):
        if waited == 0:
            log("backup: hourly run waiting while a lesson records or a Lark upload moves")
        sleep(min(60, BUSY_LOOK_S))
        waited += min(60, BUSY_LOOK_S)

    result: dict = {"ok": False, "hour": stamp, "error": "not tried"}
    for attempt in range(1, HOURLY_TRIES + 1):
        t0 = time.time()
        result = hourly_once(
            stamp, password, cfg, backups_dir=bdir, env=env, run_cmd=run_cmd, http_fn=http_fn,
        )
        if result.get("ok"):
            log(
                f"backup: hourly {stamp} ({cfg.mode}) stored encrypted in R2 in {time.time() - t0:.0f} s "
                f"({result.get('bytes')} plain bytes, {result.get('r2', {}).get('cipher_bytes')} cipher bytes)"
            )
            break
        log(f"backup: hourly try {attempt} of {HOURLY_TRIES} failed: {result.get('error')}")
        if attempt < HOURLY_TRIES:
            sleep(HOURLY_TRY_GAP_S)
    if not result.get("ok"):
        result["error"] = f"{result.get('error')} (tried {HOURLY_TRIES} times)"
    _write_hourly_status(bdir, result)
    return 0 if result.get("ok") else 1


# ---------------------------------------------------------------------------------------------- the test from the page

_DAY_FILE = re.compile(r"^\d{4}-\d{2}-\d{2}\.tar\.gz$")
OLD_COPY = ("This copy was made before 12 Dec 2026 and has no sign-in and file definitions (authstorage.sql), so it "
            "cannot be rebuilt outside Supabase. Tonight's copy will have them.")
NO_COPY = "No backup copy is kept on the lesson server yet. The first one is made tonight at 03:23."


def newest_archive(folder: Path) -> Path | None:
    """The newest nightly copy kept here (daily/YYYY-MM-DD.tar.gz; the names sort by date). Links and half-written
    files (they start with a dot) are never taken."""
    if not folder.is_dir():
        return None
    files = sorted(p for p in folder.iterdir() if _DAY_FILE.match(p.name) and p.is_file() and not p.is_symlink())
    return files[-1] if files else None


def unpack(archive: Path, work: Path) -> list[str]:
    """Only the files a copy may hold (<part>.sql, plain files), written by name into work/: no folders, no links,
    nothing else, whatever the archive says. Returns the parts found, in the backup's order."""
    wanted = {f"{part}.sql": part for part in PARTS + EXTRA_PARTS}
    found: set[str] = set()
    with tarfile.open(archive, "r:gz") as t:
        for m in t:
            if not m.isfile() or m.name not in wanted:
                continue
            src = t.extractfile(m)
            if src is None:
                continue
            with open(work / m.name, "wb") as out:
                shutil.copyfileobj(src, out, 1 << 20)
            found.add(wanted[m.name])
    return [part for part in PARTS + EXTRA_PARTS if part in found]


def retest_once(archive: Path, work: Path) -> dict:
    """Restore one kept copy in the throwaway test database, compare it with main's fingerprint from the night it
    was made (when that was kept), and run the rebuild drill. Never touches the main database."""
    parts = unpack(archive, work)
    stamp = {"retest": True, "parts": parts, "tested_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    missing = [part for part in PARTS if part not in parts]
    if missing:
        return {"ok": False, "compared": False, "problems": [f"The copy is missing {', '.join(m + '.sql' for m in missing)}"],
                **stamp}
    if "authstorage" not in parts:
        return {"ok": False, "compared": False, "problems": [OLD_COPY], **stamp}
    fp = fingerprint_beside(archive)
    if fp.is_file() and not fp.is_symlink():
        shutil.copyfile(fp, work / "main-fingerprint.json")
    result = restore_check(work, need_fingerprint=False)
    if result is None:  # cannot happen after the checks above; never hand over nothing
        return {"ok": False, "compared": False, "problems": ["The test could not start"], **stamp}
    result.update(retest=True, parts=parts)
    return result


def hand_retest(day: str, result: dict, folder: Path | None = None) -> bool:
    """retest-YYYY-MM-DD.json for the lesson monitor (backup_hook.py): it writes the result on the newest backup's
    row, where Admin > Fix it reads it. No file goes with it: the copy is already in Cloudflare."""
    folder = folder or HAND
    if folder.is_symlink() or not folder.is_dir():
        log(f"backup: no hand-over folder {folder}; the test result stays in this log only")
        return False
    try:
        _put(folder, f"retest-{day}.json", lambda f: f.write(json.dumps({"day": day, "retest": True, "restore": result}).encode()))
        return True
    except (OSError, KeyError) as exc:
        log(f"backup: test hand-over failed ({str(exc)[:180]})")
        return False


def retest() -> int:
    """`--retest`: the "Test last night's backup" button. 0 when the copy passed, 1 when it did not or could not run."""
    sb.DATA.mkdir(parents=True, exist_ok=True)
    lock = _lock_file(sb.DATA / "backup.lock")
    if lock is None:
        log("backup: the nightly backup is running right now and tests its own copy; no second test")
        return 0
    archive = newest_archive(BACKUPS / "daily")
    if archive is None:
        day = hanoi_day(datetime.now(timezone.utc))
        log("backup: no copy is kept here yet; nothing to test")
        hand_retest(day, {"ok": False, "compared": False, "retest": True, "parts": [], "problems": [NO_COPY],
                          "tested_at": datetime.now(timezone.utc).isoformat(timespec="seconds")})
        return 1
    day = archive.name[:-len(".tar.gz")]
    work = sb.DATA / "retest-work"
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True, mode=0o700)
    try:
        t0 = time.time()
        result = retest_once(archive, work)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    log(f"backup: test of the {day} copy {'passed' if result.get('ok') else 'FAILED'} in {time.time() - t0:.0f} s")
    handed = hand_retest(day, result)
    return 0 if (result.get("ok") and handed) else 1


GDRIVE_REUSE_MAX_AGE_S = 26 * 3600


def hand_gdrive(day: str, gdrive: dict, folder: Path | None = None) -> bool:
    """gdrive-YYYY-MM-DD.json for the lesson monitor (backup_hook.py): writes `gdrive` onto the newest good backup row."""
    folder = folder or HAND
    if folder.is_symlink() or not folder.is_dir():
        log(f"backup: no hand-over folder {folder}; the Google Drive result stays in this log only")
        return False
    try:
        _put(folder, f"gdrive-{day}.json", lambda f: f.write(json.dumps({"day": day, "gdrive_only": True, "gdrive": gdrive}).encode()))
        return True
    except (OSError, KeyError) as exc:
        log(f"backup: Google Drive hand-over failed ({str(exc)[:180]})")
        return False


def gdrive_sync(backups_dir: Path | None = None, hand_dir: Path | None = None, env: dict | None = None,
                now_fn=time.time) -> int:
    """`--gdrive-sync`: encrypt & upload the newest local backup to Google Drive (or make a fresh backup if none is recent)."""
    sb.DATA.mkdir(parents=True, exist_ok=True)
    lock = _lock_file(sb.DATA / "backup.lock")
    if lock is None:
        log("backup: the nightly backup is running right now and uploads to Google Drive; no second upload")
        return 0

    import gdrive_backup
    if not gdrive_backup.is_configured(env):
        day = hanoi_day(datetime.now(timezone.utc))
        hand_gdrive(day, {
            "ok": False,
            "configured": False,
            "encrypted": False,
            "day": day,
            "error": "Google Drive credentials are not set up yet. Open Drive settings in Admin > Fix it.",
        }, folder=hand_dir)
        log("backup: Google Drive sync asked, but credentials are not configured")
        return 1

    bdir = (backups_dir or BACKUPS) / "daily"
    archive = newest_archive(bdir)
    fresh_enough = False
    if archive is not None:
        try:
            fresh_enough = (now_fn() - archive.stat().st_mtime) <= GDRIVE_REUSE_MAX_AGE_S
        except OSError:
            fresh_enough = False

    if not fresh_enough or archive is None:
        lock.close()
        if backups_dir is not None:
            day = hanoi_day(datetime.now(timezone.utc))
            hand_gdrive(day, {"ok": False, "configured": True, "encrypted": True, "day": day, "error": NO_COPY}, folder=hand_dir)
            return 1
        log("backup: no recent local archive for Google Drive sync; running full backup now")
        return main()

    day = archive.name[:-len(".tar.gz")]
    monthly = day.endswith("-01")
    t0 = time.time()
    gd = gdrive_backup.upload_backup(archive, day, monthly=monthly, env=env)
    if gd.get("ok") and gdrive_backup.verify_on_backup(env) and gdrive_backup.age_secret_key(env):
        ver = gdrive_backup.verify_restore(day=day, env=env)
        gd["verified_at"] = ver.get("verified_at")
        gd["decrypt_ok"] = ver.get("decrypt_ok")
        gd["restore_ok"] = ver.get("restore_ok")
        gd["restore_tables"] = ver.get("restore_tables")
        gd["restore_rows"] = ver.get("restore_rows")
        if not ver.get("ok"):
            gd["ok"] = False
            gd["error"] = ver.get("error")
    log(f"backup: Google Drive sync of {day} {'passed' if gd.get('ok') else 'FAILED'} in {time.time() - t0:.0f} s")
    handed = hand_gdrive(day, gd, folder=hand_dir)
    return 0 if (gd.get("ok") and handed) else 1


def verify_gdrive() -> int:
    """`--verify-gdrive`: download the newest encrypted Google Drive copy, decrypt, and restore-test it."""
    import gdrive_backup
    res = gdrive_backup.verify_restore()
    log(f"backup: Google Drive restore verify {'passed' if res.get('ok') else 'FAILED'} ({res.get('day') or 'none'})")
    return 0 if res.get("ok") else 1


if __name__ == "__main__":
    if "--verify-gdrive" in sys.argv[1:]:
        sys.exit(verify_gdrive())
    if "--gdrive-sync" in sys.argv[1:]:
        sys.exit(gdrive_sync())
    if "--hourly" in sys.argv[1:]:
        sys.exit(hourly())
    sys.exit(retest() if "--retest" in sys.argv[1:] else main())
