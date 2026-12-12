"""The database backup made by hand on GitHub: the stand-in for a night the lesson server cannot make it.

Owner, 12 Dec 2026: "i need a second storage system that stores copies of the live data everyday incase i loose
oracle, and superbase". The nightly copy is made by the Oracle lesson server (db_backup.py, 03:23 Hanoi) and kept in
Cloudflare R2. If that server is lost, nothing makes the copy. GitHub > Actions > Database backup > Run workflow
(.github/workflows/db-backup.yml) makes one without it, and until today it made a poorer copy than the server's: the
Supabase CLI's three files only, so no scheduled jobs (cron.sql), none of the access rules this app keeps on stored
files (authstorage_changes.sql), nothing to rebuild outside Supabase with (authstorage.sql), and a schema.sql that
still carried the "pg_attver" lines the first real restore test stopped on. This file runs the SAME code as the
nightly run (db_backup.run_once) on GitHub's machine, so the copy, its restore test and its rebuild drill are the
same ones. docs/BACKUPS.md says when to use it.

What differs from the server:

  - the login: the repository secret SUPABASE_DB_URL (the session pooler address with the database password in it,
    the one the deploys use; docs/DEPLOYS.md), read from the environment, never from a command line. The server
    signs in as hec_standby; this signs in as the address says (postgres.<project>);
  - no backup copy container here, so every dump runs in a throwaway container of the same image
    (db_backup.bash_cmd: HEC_STANDBY_CONTAINER names a container that does not exist);
  - one try, and no waiting for hours: it does not start while a lesson is recording or a Lark upload is moving
    (the main server is small), unless --during-lesson says to;
  - THE REPOSITORY IS PUBLIC AND SO IS THIS RUN'S LOG. Nothing read from the database and no error text of the
    database may reach it. While the copy is made, everything this process and the programs it starts would print
    goes nowhere (silenced), db_backup's own log lines are cut down to fixed words (quiet_log), an error is said as
    its kind only, and the real reason for a failure goes into two private files that the workflow's last step
    puts on the row Admin > Fix it reads: <out>/why.txt and <out>/restore.json.

Usage (the workflow):
    SUPABASE_DB_URL=... python3 by_hand.py --out "$RUNNER_TEMP/hec-backup" [--during-lesson]
    python3 by_hand.py --image        the database image the dumps run in (to download it in a step of its own)

It leaves <out>/backups/daily/YYYY-MM-DD.tar.gz and tells the next steps where (day, bytes, archive in GITHUB_ENV).
Exit: 0 the copy is made; 1 it is not; 2 not started (a lesson is recording). Nothing here writes to the main database.
"""
from __future__ import annotations

import argparse
import contextlib
import json
import os
import re
import shutil
import sys
import tarfile
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

HERE = Path(__file__).resolve().parent
NO_CONTAINER = "hec-no-backup-copy-on-this-machine"  # never a real container: the dumps then use a throwaway one
SAFE_WORD = re.compile(r"^[a-z][a-z0-9_]{0,39}$")     # step names, part names, skip codes: fixed words in the code


# ---------------------------------------------------------------------------------------------- the login

def parse_db_url(url: str) -> dict:
    """SUPABASE_DB_URL -> {user, password, host, port, sslmode}. A reason never repeats any part of the address."""
    try:
        u = urlsplit((url or "").strip())
        user, password, host, port = unquote(u.username or ""), unquote(u.password or ""), u.hostname or "", u.port or 5432
        sslmode = (parse_qs(u.query).get("sslmode") or ["require"])[0]
    except ValueError:
        raise ValueError("The database key SUPABASE_DB_URL in GitHub is not an address") from None
    if u.scheme not in ("postgres", "postgresql"):
        raise ValueError("The database key SUPABASE_DB_URL in GitHub is not a database address")
    if not user or not password or not host:
        raise ValueError("The database key SUPABASE_DB_URL in GitHub has no user, password or host in it")
    if not re.fullmatch(r"[A-Za-z0-9._-]+", user) or not re.fullmatch(r"[A-Za-z0-9.-]+", host) \
            or sslmode not in ("disable", "allow", "prefer", "require", "verify-ca", "verify-full"):
        raise ValueError("The database key SUPABASE_DB_URL in GitHub has a user, host or setting that cannot be used")
    return {"user": user, "password": password, "host": host, "port": int(port), "sslmode": sslmode}


def build_env(conn: dict, out: Path, private: Path) -> dict[str, str]:
    """What db_backup.py and standby_sync.py read from the environment when they are imported."""
    return {
        "HEC_STANDBY_DATA": str(private),            # main-password, and the work folder with the plain SQL files
        "HEC_STANDBY_POOLERS": conn["host"],
        "HEC_STANDBY_MAIN_USER": conn["user"],
        "HEC_STANDBY_MAIN_PORT": str(conn["port"]),
        "HEC_STANDBY_MAIN_SSL": conn["sslmode"],
        "HEC_STANDBY_CONTAINER": NO_CONTAINER,
        "HEC_BACKUP_DIR": str(out / "backups"),
        "HEC_BACKUP_HAND": str(private / "hand"),    # run_once hands nothing over; a folder of its own all the same
    }


def load_backup(env: dict[str, str], conn: dict):
    """db_backup, set up for this machine. A fresh process reads the settings from the environment at import; they
    are set on the modules as well, so a process that had them imported already (the tests) gets the same."""
    os.environ.update(env)
    sys.path.insert(0, str(HERE))
    import db_backup
    import standby_sync as sb
    sb.DATA = Path(env["HEC_STANDBY_DATA"])
    sb.POOLERS = [conn["host"]]
    sb.MAIN_USER, sb.MAIN_PORT, sb.MAIN_SSL = conn["user"], conn["port"], conn["sslmode"]
    sb.CONTAINER = NO_CONTAINER
    db_backup.BACKUPS = Path(env["HEC_BACKUP_DIR"])
    db_backup.HAND = Path(env["HEC_BACKUP_HAND"])

    def dsn(host: str) -> str:
        # standby_sync.main_dsn pastes the password in as it is: fine for hec_standby's (made on the server from
        # letters and digits), not for a database password a person chose. make_conninfo quotes every value.
        from psycopg.conninfo import make_conninfo
        return make_conninfo(host=host, port=conn["port"], dbname="postgres", user=conn["user"], password=conn["password"],
                             sslmode=conn["sslmode"], connect_timeout=15, application_name="hec-backup-by-hand")

    sb.main_dsn = dsn
    return db_backup


# ---------------------------------------------------------------------------------------------- what may be said in public

# db_backup's own log lines carry the database's words (an error text, the names of tables whose rows differ).
# Only these beginnings are let through, as the fixed words beside them; every other line is counted, not shown.
_PUBLIC_LINES = (
    (re.compile(r"^backup: restore test passed\b"), "the restore test passed"),
    (re.compile(r"^backup: restore test FAILED\b"), "the restore test FAILED"),
    (re.compile(r"^backup: rebuild drill passed\b"), "the rebuild test passed"),
    (re.compile(r"^backup: rebuild drill FAILED\b"), "the rebuild test FAILED"),
    (re.compile(r"^backup: no snapshot\b"), "no fixed moment of the database could be taken, so the restore test is left out"),
    (re.compile(r"^backup: could not read the scheduled jobs\b"), "the scheduled jobs could not be read"),
    (re.compile(r"^backup: could not read the sign-in and file definitions\b"), "the sign-in and file definitions could not be read"),
    (re.compile(r"^backup: could not (clean schema\.sql|split authstorage\.sql)\b"), "one file of the copy could not be tidied"),
    (re.compile(r"^backup: could not read main's fingerprint\b"), "the live database could not be measured for the restore test"),
    (re.compile(r"^backup: the rebuild drill is not here\b"), "the rebuild test is not part of this version"),
)


def quiet_log(kept: list[str]):
    """A stand-in for db_backup.log: fixed words into `kept` (printed after the copy), nothing else anywhere."""
    def log(msg: str) -> None:
        for pattern, words in _PUBLIC_LINES:
            if pattern.match(str(msg)):
                kept.append(words)
                return
        kept.append("(one more note, kept out of this public log)")
    return log


# The reasons db_backup gives begin with fixed words; what follows a colon is the database's own text.
_PUBLIC_REASONS = ("Could not read the roles", "Could not read the tables", "Could not read the data",
                   "The copy has no students table", "The copy has no sign-in accounts", "No pooler address to try")


def public_reason(error: str) -> str:
    """The part of a failure that may be said in the public log."""
    error = str(error or "")
    for known in _PUBLIC_REASONS:
        if error.startswith(known):
            return known
    m = re.match(r"^The copy is too small \((\d+) bytes\)", error)
    if m:
        return f"The copy is too small ({m.group(1)} bytes)"
    return "The copy could not be made"


def _n(v) -> str:
    return f"{int(v):,}" if isinstance(v, (int, float)) and not isinstance(v, bool) else "?"


def _safe(words) -> list[str]:
    return [w for w in (words or []) if isinstance(w, str) and SAFE_WORD.match(w)]


def summary(day: str, result: dict, parts: list[str]) -> list[str]:
    """What the run says in the public log and on its summary page: fixed words and counts only."""
    if not result.get("ok"):
        return [f"Database backup by hand, {day} (Hanoi date): NOT made. {public_reason(result.get('error', ''))}.",
                "The database's own words are kept out of this public log; Admin > Fix it shows them."]
    lines = [f"Database backup by hand, {day} (Hanoi date)",
             f"Copy made: {int(result.get('bytes') or 0) / 1e6:.1f} MB, {len(_safe(parts))} files ({', '.join(_safe(parts))})."]
    r = result.get("restore")
    if not isinstance(r, dict):
        lines.append("Restore test: not run this time (the copy is made all the same).")
        return lines
    if r.get("ok"):
        lines.append(f"Restore test: passed. {_n(r.get('tables'))} tables, {_n(r.get('rows'))} rows, "
                     f"{_n(r.get('auth_users'))} sign-in accounts came back and matched.")
    else:
        lines.append(f"Restore test: FAILED ({len(r.get('problems') or [])} things differ or are missing). "
                     "Admin > Fix it shows which.")
    d = r.get("drill")
    if isinstance(d, dict):
        steps = [s for s in (d.get("steps") or []) if isinstance(s, dict)]
        bad = _safe([s.get("k") for s in steps if not s.get("ok") and not s.get("skipped")])
        if d.get("ok"):
            lines.append(f"Rebuild test (the school without Supabase): passed, {len(steps)} checks.")
        elif d.get("skipped"):
            lines.append(f"Rebuild test: not run ({(_safe([d.get('skipped')]) or ['no reason given'])[0]}).")
        elif not steps:
            lines.append("Rebuild test: could not run. Admin > Fix it shows more.")
        else:
            named = f" ({', '.join(bad)})" if bad else ""
            lines.append(f"Rebuild test: FAILED at {len(bad) or 'some'} of {len(steps)} checks{named}. "
                         "Admin > Fix it shows more.")
    return lines


@contextlib.contextmanager
def silenced():
    """Nothing written to the output or the error output inside this block arrives anywhere: not this process's own
    prints, not a traceback, not what a program it starts writes (docker, psql, pg_dump inherit the same two).
    Both layers are closed: Python's own sys.stdout / sys.stderr (whatever they are wired to), and the two file
    descriptors underneath, which started programs write to directly."""
    sys.stdout.flush()
    sys.stderr.flush()
    kept = os.dup(1), os.dup(2)
    null = os.open(os.devnull, os.O_WRONLY)
    try:
        with open(os.devnull, "w", encoding="utf-8") as sink, contextlib.redirect_stdout(sink), contextlib.redirect_stderr(sink):
            os.dup2(null, 1)
            os.dup2(null, 2)
            yield
    finally:
        os.dup2(kept[0], 1)
        os.dup2(kept[1], 2)
        for fd in (*kept, null):
            os.close(fd)


# ---------------------------------------------------------------------------------------------- the run

def _private(path: Path, text: str) -> None:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)


def _tell_next_steps(pairs: dict[str, str]) -> None:
    """day, bytes, archive, why for the workflow's next steps (GITHUB_ENV): fixed words, numbers and paths only."""
    target = os.environ.get("GITHUB_ENV")
    if not target:
        return
    with open(target, "a", encoding="utf-8") as f:
        for k, v in pairs.items():
            one_line = re.sub(r"[\r\n]+", " ", str(v))
            f.write(f"{k}={one_line}\n")


def _say(lines: list[str]) -> None:
    for line in lines:
        print(line, flush=True)
    page = os.environ.get("GITHUB_STEP_SUMMARY")
    if page:
        try:
            with open(page, "a", encoding="utf-8") as f:
                f.write("\n".join(f"- {line}" for line in lines) + "\n")
        except OSError:
            pass


def _parts_in(archive: Path) -> list[str]:
    try:
        with tarfile.open(archive) as t:
            return [n[:-4] for n in t.getnames() if n.endswith(".sql")]
    except (OSError, tarfile.TarError):
        return []


def run(out: Path, url: str, during_lesson: bool = False, load=load_backup, now=None) -> int:
    out.mkdir(parents=True, exist_ok=True)
    for old in ("why.txt", "restore.json"):
        (out / old).unlink(missing_ok=True)
    try:
        conn = parse_db_url(url)
    except ValueError as e:  # its words are fixed ones, written above
        _private(out / "why.txt", str(e))
        _tell_next_steps({"why": str(e)})
        print(f"::error title=Backup not made::{e}", flush=True)
        return 1
    if os.environ.get("GITHUB_ACTIONS") == "true" and not re.search(r"[\r\n]", conn["password"]):
        print(f"::add-mask::{conn['password']}", flush=True)  # GitHub hides it should any later line ever carry it

    private = Path(tempfile.mkdtemp(prefix="hec-by-hand-", dir=os.environ.get("RUNNER_TEMP") or None))  # 0700
    kept: list[str] = []
    result: dict = {"ok": False, "error": ""}
    archive = None
    kind = busy = None
    day = "unknown"
    try:
        _private(private / "main-password", conn["password"] + "\n")
        (private / "hand").mkdir(mode=0o700)
        with silenced():
            try:
                backup = load(build_env(conn, out, private), conn)
                backup.log = quiet_log(kept)
                day = backup.hanoi_day(now or datetime.now(timezone.utc))
                busy = (not during_lesson) and bool(backup.lesson_busy([conn["host"]]))
                if not busy:
                    result, archive = backup.run_once(day, conn["password"], [conn["host"]])
            except Exception as e:  # noqa: BLE001: its text may carry the database's words; only its kind is said
                kind = type(e).__name__
    finally:
        shutil.rmtree(private, ignore_errors=True)  # the password and any plain SQL left behind

    if busy:
        words = ("A lesson is recording or a Lark upload is moving, so the copy was not started (reading the whole "
                 "database slows the small main server). Run it again after the lesson, or tick the box to run it anyway.")
        _tell_next_steps({"skip_row": "1"})
        print(f"::error title=Backup not started::{words}", flush=True)
        _say([f"Database backup by hand, {day} (Hanoi date): not started.", words])
        return 2
    if kind:
        result = {"ok": False, "error": f"The by-hand backup stopped on an error of the kind {kind}"}
    result = dict(result) if isinstance(result, dict) else {"ok": False, "error": "The by-hand backup gave no result"}
    for line in kept:
        print(f"note: {line}", flush=True)

    restore = result.get("restore")
    if isinstance(restore, dict):
        _private(out / "restore.json", json.dumps(restore))
    if not result.get("ok") or archive is None:
        result["ok"] = False
        why = str(result.get("error") or "The copy could not be made").replace(conn["password"], "***")[:500]
        _private(out / "why.txt", why)
        public = public_reason(why) if not kind else why
        _tell_next_steps({"day": day, "why": public})
        print(f"::error title=Backup not made::{public}. The database's own words are in Admin > Fix it, not in this public log.",
              flush=True)
        _say(summary(day, result, []))
        return 1

    archive = Path(archive)
    _tell_next_steps({"day": day, "bytes": str(int(result.get("bytes") or archive.stat().st_size)), "archive": str(archive)})
    if isinstance(restore, dict) and not restore.get("ok"):
        print("::warning title=Restore test failed::The copy is made and will be stored, but restoring it in the test "
              "did not give back everything. Admin > Fix it shows what differs.", flush=True)
    _say(summary(day, result, _parts_in(archive)))
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="The database backup made by hand on GitHub (docs/BACKUPS.md).")
    ap.add_argument("--out", help="where the copy and the two private result files go")
    ap.add_argument("--during-lesson", action="store_true", help="run even while a lesson is recording")
    ap.add_argument("--image", action="store_true", help="print the database image the dumps run in, and stop")
    a = ap.parse_args(argv)
    if a.image:
        sys.path.insert(0, str(HERE))
        import db_backup
        print(db_backup.IMAGE)
        return 0
    if not a.out:
        ap.error("--out is needed")
    return run(Path(a.out).resolve(), os.environ.get("SUPABASE_DB_URL", ""), a.during_lesson)


if __name__ == "__main__":
    sys.exit(main())
