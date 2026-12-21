"""The nightly database backup, made on this server (owner, 8 Dec 2026: "build the nightly backup").

Why here: .github/workflows/db-backup.yml was meant to run every night, but GitHub has never started a scheduled run
in this repository (10 Dec 2026: 0 scheduled runs ever, for every workflow), so only the two copies made by hand
exist. This server has its own clock (hec-db-backup.timer, 03:23 Hanoi) and already signs in to the main database
read-only as hec_standby (the backup copy's login, migration 20261209120000), so no new key is needed.

What one run does (as root, because the dump runs inside the backup copy's Docker container, which has pg_dump 17):

  1. waits while a lesson is recording or a Lark upload is moving (at most BUSY_WAIT_S): the main server is small;
  2. makes the three files the Supabase CLI makes (roles.sql, schema.sql, data.sql: dump/*.sh, copied from the CLI)
     through the IPv4 pooler; the connection, password included, goes in on stdin, never on a command line;
  3. checks them as the workflow does (not tiny, has the students and the sign-in accounts), packs them as
     <backups>/daily/YYYY-MM-DD.tar.gz (the Hanoi date; also monthly/YYYY-MM.tar.gz on the 1st) and keeps the
     newest KEEP_DAILY / KEEP_MONTHLY here: a copy off Supabase even before it reaches Cloudflare;
  4. hands the file to the lesson monitor (<monitor data>/backup/YYYY-MM-DD.tar.gz + .json): its job account sends
     it to the private R2 bucket hec-backups through the hec-files Worker and writes the row Admin > Fix it reads
     (backup_hook.py). A run that fails after TRIES tries hands over only the reason, in plain words.

Nothing here writes to the main database. Its log: journalctl -u hec-db-backup

`db_backup.py --retest` (12 Dec 2026, the "Test last night's backup" button; hec-backup-retest.service): no dump and
no connection to the main database at all. It takes the newest copy kept here, restores it in the throwaway test
database, compares it with the fingerprint of main that was kept beside the copy when it was made, runs the rebuild
drill (rebuild_drill.py: can the school run from this copy with no Supabase?) and hands the result to the lesson
monitor as retest-YYYY-MM-DD.json. Its log: journalctl -u hec-backup-retest
"""
from __future__ import annotations

import fcntl
import hashlib
import json
import os
import pwd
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

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))  # the service runs python -I, which leaves the script's folder out

import standby_sync as sb  # noqa: E402  (the backup copy's settings: poolers, login, passwords, container)

BACKUPS = Path(os.environ.get("HEC_BACKUP_DIR", str(sb.DATA / "backups")))
HAND = Path(os.environ.get("HEC_BACKUP_HAND", "/var/lib/hec-monitor/backup"))
HAND_USER = os.environ.get("HEC_BACKUP_HAND_USER", "hecmon")
IMAGE = os.environ.get("HEC_STANDBY_IMAGE", "supabase/postgres:17.6.1.054")
DUMP = HERE / "dump"
PARTS = ("roles", "schema", "data")
# Packed when made. cron (11 Dec 2026): the scheduled jobs, which pg_dump leaves out. authstorage and
# authstorage_changes (12 Dec 2026): Supabase's own sign-in and file tables as main has them, and what this app
# added there (the access rules on stored files, the new-account trigger); see portable.py and docs/BACKUPS.md.
EXTRA_PARTS = ("cron", "authstorage", "authstorage_changes")
KEEP_DAILY = 14
KEEP_MONTHLY = 12
FINGERPRINT_END = ".fingerprint.json"
TRIES = 3
TRY_GAP_S = int(os.environ.get("HEC_BACKUP_TRY_GAP_S", 15 * 60))
BUSY_WAIT_S = int(os.environ.get("HEC_BACKUP_BUSY_WAIT_S", 3 * 3600))
BUSY_LOOK_S = 5 * 60
PART_TIMEOUT_S = 30 * 60
MIN_DATA_BYTES = 1_000_000
RESTORE_TEST = os.environ.get("HEC_RESTORE_TEST", "1") != "0"
REBUILD_DRILL = os.environ.get("HEC_REBUILD_DRILL", "1") != "0"
HANOI = timedelta(hours=7)


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ} {msg}", flush=True)


def hanoi_day(now: datetime) -> str:
    """The copy is named by the Hanoi date: the 20:23 UTC run is 03:23 the next morning there."""
    return (now.astimezone(timezone.utc) + HANOI).date().isoformat()


# ---------------------------------------------------------------------------------------------- the dump

def script_for(part: str, host: str, password: str, snapshot: str | None = None) -> bytes:
    """The bash script for one file: the connection first (on stdin, so no password shows in `ps`), then the CLI's."""
    env = {**({"HEC_SNAPSHOT": snapshot} if snapshot else {}), "PGHOST": host, "PGPORT": str(sb.MAIN_PORT), "PGUSER": sb.MAIN_USER, "PGPASSWORD": password,
           "PGDATABASE": "postgres", "PGSSLMODE": sb.MAIN_SSL, "PGCONNECT_TIMEOUT": "15", "PGAPPNAME": "hec-backup"}
    head = "set -euo pipefail\n" + "".join(f"export {k}={shlex.quote(v)}\n" for k, v in env.items())
    return (head + (DUMP / f"{part}.sh").read_text(encoding="utf-8")).encode()


def container_running() -> bool:
    try:
        r = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", sb.CONTAINER], capture_output=True, text=True,
                timeout=30)
        return r.returncode == 0 and r.stdout.strip() == "true"
    except Exception:  # noqa: BLE001: no docker answer = not running
        return False


def bash_cmd(running: bool) -> list[str]:
    """Inside the backup copy's container when it runs; otherwise a throwaway one of the same image."""
    if running:
        return ["docker", "exec", "-i", sb.CONTAINER, "bash", "-s"]
    return ["docker", "run", "--rm", "-i", "--network", "host", "--entrypoint", "bash", IMAGE, "-s"]


def scrub(text: str, password: str) -> str:
    """One short line for Fix it: no password, no newlines."""
    if password:
        text = text.replace(password, "***")
    text = re.sub(r"\s+", " ", text).strip()
    return text[-300:]


def dump_part(part: str, host: str, password: str, out: Path, running: bool, snapshot: str | None = None) -> str | None:
    """Write one file; None when it worked, else the reason."""
    with open(out, "wb") as f:
        try:
            r = subprocess.run(bash_cmd(running), input=script_for(part, host, password, snapshot), stdout=f,
                               stderr=subprocess.PIPE,
                    timeout=PART_TIMEOUT_S)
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
    """The moment the dump reads (11 Dec 2026, restore test): main's state is fixed for the dump and for the fingerprint
    the restore test compares with. A connection that cannot give one leaves the backup as it was (no snapshot, and the
    restore test is skipped that night rather than compare two different moments)."""

    def __init__(self, host: str):
        self.conn = None
        self.id: str | None = None
        try:
            import psycopg
            self.conn = psycopg.connect(sb.main_dsn(host))
            self.conn.execute("SET statement_timeout = '30min'")
            self.conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            self.id = self.conn.execute("SELECT pg_export_snapshot()").fetchone()[0]
        except Exception as e:  # noqa: BLE001
            log(f"backup: no snapshot ({str(e)[:150]}); the restore test waits for another night")
            self.close()

    def cron_sql(self) -> str | None:
        """The scheduled jobs (pg_cron), as statements that make them again. pg_dump leaves them out: cron.job belongs to
        the pg_cron extension, whose schema the CLI's dumps skip. Found by the first restore test, 11 Dec 2026."""
        if not self.conn:
            return None
        try:
            if not self.conn.execute("SELECT to_regclass('cron.job') IS NOT NULL").fetchone()[0]:
                return None
            rows = self.conn.execute(
                "SELECT format('SELECT cron.schedule(%L, %L, %L);', jobname, schedule, command) || "
                # A job that is switched off on main (12 Dec 2026: through pg_cron's own alter_job, which the job's
                # owner may always call; an UPDATE of cron.job needs rights on that table).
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

    def fingerprint(self) -> dict | None:
        if not self.conn:
            return None
        try:
            import restore_test
            # The same search path on both sides: type and function names in the fingerprint are then written out in
            # full the same way (12 Dec 2026: six auth tables looked different only because of this).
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
    """After the dumps: take the pg_attver lines out of schema.sql and authstorage.sql, and split authstorage.sql into
    Supabase's baseline (kept under that name) and the app's own rules (authstorage_changes.sql). Returns the counts,
    or None when authstorage.sql could not be split (the backup then goes without those two files and says so)."""
    import portable
    try:
        cut = portable.strip_attver(work / "schema.sql")
    except OSError as e:
        log(f"backup: could not clean schema.sql ({str(e)[:120]})")
        cut = 0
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
    except Exception as e:  # noqa: BLE001: never lose the night's backup over this
        log(f"backup: could not split authstorage.sql ({str(e)[:150]}); the copy goes without it")
        src.unlink(missing_ok=True)
        (work / "authstorage_changes.sql").unlink(missing_ok=True)
        return None


def make_files(work: Path, hosts: list[str], password: str) -> str | None:
    """roles, schema, data into work/; None when all three are there and pass the checks. Also cron.sql,
    authstorage.sql and authstorage_changes.sql (packed with them when made) and, for the restore test,
    main-fingerprint.json (never packed)."""
    running = container_running()
    why = "No pooler address to try"
    for host in hosts:
        why = None
        snap = Snapshot(host)
        try:
            for part in PARTS:
                why = dump_part(part, host, password, work / f"{part}.sql", running, snap.id)
                if why:
                    why = f"{WHAT[part]}: {why}"
                    break
            cron = snap.cron_sql() if why is None else None
            if cron:
                (work / "cron.sql").write_text(cron, encoding="utf-8")
            if why is None:
                side = dump_part("authstorage", host, password, work / "authstorage.sql", running, snap.id)
                if side:
                    log(f"backup: could not read the sign-in and file definitions ({side}); the copy goes without them")
                    (work / "authstorage.sql").unlink(missing_ok=True)
                made = portable_parts(work)
                if made:
                    (work / "portable.json").write_text(json.dumps(made))
                if snap.id and (work / "authstorage.sql").exists():
                    fp = snap.fingerprint()
                    if fp:
                        (work / "main-fingerprint.json").write_text(json.dumps(fp))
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
    """work/{roles,schema,data}.sql -> dest (.tar.gz), written beside it and renamed. Returns (bytes, sha256)."""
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
    """Keep the newest `keep` copies (the names sort by date)."""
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
    """Where main's fingerprint for one kept copy lives: daily/YYYY-MM-DD.fingerprint.json. It is what the restore
    test compared that night; kept here (never packed, never handed over) so a test asked for from the page
    (--retest) can compare the same copy again without touching the main database."""
    return archive.with_name(archive.name[:-len(".tar.gz")] + FINGERPRINT_END)


def keep_fingerprint(work: Path, archive: Path) -> None:
    src = work / "main-fingerprint.json"
    dest = fingerprint_beside(archive)
    try:
        if not src.exists():
            dest.unlink(missing_ok=True)  # a copy made again today without one: the old one is of another moment
            return
        fd, tmp = tempfile.mkstemp(dir=archive.parent, prefix=".fp.")
        with os.fdopen(fd, "wb") as f:
            f.write(src.read_bytes())
            os.fchmod(f.fileno(), 0o600)
        os.replace(tmp, dest)
    except OSError as e:
        log(f"backup: could not keep main's fingerprint beside the copy ({str(e)[:120]})")


def _owner() -> tuple[int, int] | None:
    try:
        u = pwd.getpwnam(HAND_USER)
        return u.pw_uid, u.pw_gid
    except KeyError:
        return None


def _put(folder: Path, name: str, write) -> None:
    """A new file in the monitor's folder: made under a fresh name (never through a link someone put there), given
    to the monitor's user, then renamed into place."""
    fd, tmp = tempfile.mkstemp(dir=folder, prefix=".hand.")
    try:
        with os.fdopen(fd, "wb") as f:
            write(f)
            owner = _owner() if os.geteuid() == 0 else None
            if owner:
                os.fchown(f.fileno(), *owner)
            os.fchmod(f.fileno(), 0o600)
        os.replace(tmp, folder / name)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def hand_over(day: str, result: dict, archive: Path | None, folder: Path | None = None) -> bool:
    """The file (if any) first, then its .json: the monitor acts on the .json only."""
    folder = folder or HAND
    if folder.is_symlink() or not folder.is_dir():
        log(f"backup: no hand-over folder {folder}; the copy stays here only")
        return False
    if archive is not None:
        with open(archive, "rb") as src:
            _put(folder, f"{day}.tar.gz", lambda f: shutil.copyfileobj(src, f, 1 << 20))
    _put(folder, f"{day}.json", lambda f: f.write(json.dumps({"day": day, **result}).encode()))
    return True


# ---------------------------------------------------------------------------------------------- the run

def lesson_busy(hosts: list[str]) -> bool:
    """A lesson recording or a Lark upload moving (the same question the nightly restart asks)."""
    try:
        import psycopg
    except ImportError:
        return False
    for host in hosts:
        try:
            with psycopg.connect(sb.main_dsn(host), autocommit=True) as c:
                c.execute("SET statement_timeout = '20s'")
                r = c.execute(
                    "SELECT (SELECT count(*) FROM public.class_recordings WHERE status IN ('recording','uploading') "
                    "AND coalesce(updated_at, started_at) > now() - interval '2 hours') + "
                    "(SELECT count(*) FROM public.lark_raw_uploads WHERE state IN ('uploading','processing') "
                    "AND updated_at > now() - interval '30 minutes')").fetchone()
                return bool(r and r[0])
        except Exception:  # noqa: BLE001: the next pooler, or cannot tell (the dump will say if the database answers)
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


def run_once(day: str, password: str, hosts: list[str]) -> tuple[dict, Path | None]:
    work = sb.DATA / "backup-work"
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True, mode=0o700)
    try:
        why = make_files(work, hosts, password)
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
        out = {"ok": True, "bytes": size, "sha256": sha, "monthly": monthly,
               "made_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        parts = [p for p in PARTS + EXTRA_PARTS if (work / f"{p}.sql").exists()]
        if RESTORE_TEST:
            restored = restore_check(work)
            if restored is not None:
                restored["parts"] = parts  # which files the packed copy holds (Fix it warns when one is missing)
                out["restore"] = restored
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
    lock = open(sb.DATA / "backup.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        log("backup: another run is going; this one stops")
        return 0
    day = hanoi_day(datetime.now(timezone.utc))
    try:
        password = sb.secret("main-password")
    except OSError:
        hand_over(day, {"ok": False, "error": "The lesson server's database login is not set up yet (the backup copy "
                                              "installs it): press Update the server in Fix it"}, None)
        log("backup: no main-password; not set up")
        return 1
    hosts = pooler_order()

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
        result, archive = run_once(day, password, hosts)
        if result["ok"]:
            log(f"backup: {day} made in {time.time() - t0:.0f} s, {result['bytes']} bytes (try {attempt})")
            break
        log(f"backup: try {attempt} of {TRIES} failed: {result['error']}")
        if attempt < TRIES:
            sleep(TRY_GAP_S)
    if not result["ok"]:
        result["error"] = f"{result['error']} (tried {TRIES} times)"
    hand_over(day, result, archive)
    return 0 if result["ok"] else 1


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
    _put(folder, f"retest-{day}.json", lambda f: f.write(json.dumps({"day": day, "retest": True, "restore": result}).encode()))
    return True


def retest() -> int:
    """`--retest`: the "Test last night's backup" button. 0 when the copy passed, 1 when it did not or could not run."""
    sb.DATA.mkdir(parents=True, exist_ok=True)
    lock = open(sb.DATA / "backup.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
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
    hand_retest(day, result)
    return 0 if result.get("ok") else 1


GDRIVE_REUSE_MAX_AGE_S = 26 * 3600


def hand_gdrive(day: str, gdrive: dict, folder: Path | None = None) -> bool:
    """gdrive-YYYY-MM-DD.json for the lesson monitor (backup_hook.py): writes `gdrive` onto the newest good backup row."""
    folder = folder or HAND
    if folder.is_symlink() or not folder.is_dir():
        log(f"backup: no hand-over folder {folder}; the Google Drive result stays in this log only")
        return False
    _put(folder, f"gdrive-{day}.json", lambda f: f.write(json.dumps({"day": day, "gdrive_only": True, "gdrive": gdrive}).encode()))
    return True


def gdrive_sync(backups_dir: Path | None = None, hand_dir: Path | None = None, env: dict | None = None,
                now_fn=time.time) -> int:
    """`--gdrive-sync`: encrypt & upload the newest local backup to Google Drive (or make a fresh backup if none is recent)."""
    sb.DATA.mkdir(parents=True, exist_ok=True)
    lock = open(sb.DATA / "backup.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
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
    hand_gdrive(day, gd, folder=hand_dir)
    return 0 if gd.get("ok") else 1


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
    sys.exit(retest() if "--retest" in sys.argv[1:] else main())
