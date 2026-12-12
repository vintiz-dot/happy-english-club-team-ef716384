"""The database backup made by hand on GitHub (standby/by_hand.py and .github/workflows/db-backup.yml), without
Docker, a database or the network: the login it reads, what it may say in a PUBLIC log, and what it leaves for the
workflow's next steps."""
from __future__ import annotations

import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import textwrap
from datetime import datetime, timezone
from pathlib import Path

import pytest

STANDBY = Path(__file__).resolve().parent.parent / "standby"
sys.path.insert(0, str(STANDBY))
import by_hand  # noqa: E402

WORKFLOW = Path(__file__).resolve().parents[3] / ".github" / "workflows" / "db-backup.yml"
PASSWORD = "p@ss w'ord\\1"
URL = "postgresql://postgres.abcdefghijklmnopqrst:p%40ss%20w%27ord%5C1@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres"
# What the database's own words look like: a child's name in an error, a table and its rows in a restore problem.
SECRET_WORDS = ("Nguyen Van An", "public.students 64 of 65", "duplicate key value")


# ---------------------------------------------------------------------------------------------- the login

def test_the_login_is_read_from_the_address_the_deploys_use():
    c = by_hand.parse_db_url(URL)
    assert c == {"user": "postgres.abcdefghijklmnopqrst", "password": PASSWORD,
                 "host": "aws-1-ap-southeast-1.pooler.supabase.com", "port": 5432, "sslmode": "require"}
    local = by_hand.parse_db_url("postgres://hec_standby:pw@127.0.0.1:55432/postgres?sslmode=disable")
    assert (local["user"], local["host"], local["port"], local["sslmode"]) == ("hec_standby", "127.0.0.1", 55432, "disable")
    assert by_hand.parse_db_url("postgresql://u:p@db.example.com/postgres")["port"] == 5432


@pytest.mark.parametrize("bad", ["", "not an address", "https://u:p@host/db", "postgresql://host/db", "postgresql://u@host/db",
                                 "postgresql://u:p@/db", "postgresql://u:p@host:5432/db?sslmode=whatever",
                                 "postgresql://u;rm:p@host/db", "postgresql://u:p@host:notaport/db"])
def test_an_address_that_cannot_be_used_is_refused_in_fixed_words(bad):
    with pytest.raises(ValueError) as e:
        by_hand.parse_db_url(bad)
    words = str(e.value)
    assert words.startswith("The database key SUPABASE_DB_URL in GitHub")
    assert "host/db" not in words and "u:p" not in words and "notaport" not in words


def test_the_settings_db_backup_reads(tmp_path):
    conn = by_hand.parse_db_url(URL)
    env = by_hand.build_env(conn, tmp_path / "out", tmp_path / "private")
    assert env == {
        "HEC_STANDBY_DATA": str(tmp_path / "private"),
        "HEC_STANDBY_POOLERS": "aws-1-ap-southeast-1.pooler.supabase.com",
        "HEC_STANDBY_MAIN_USER": "postgres.abcdefghijklmnopqrst",
        "HEC_STANDBY_MAIN_PORT": "5432",
        "HEC_STANDBY_MAIN_SSL": "require",
        "HEC_STANDBY_CONTAINER": by_hand.NO_CONTAINER,
        "HEC_BACKUP_DIR": str(tmp_path / "out" / "backups"),
        "HEC_BACKUP_HAND": str(tmp_path / "private" / "hand"),
    }
    assert PASSWORD not in " ".join(env.values()), "the password is in a file, never in the environment"


def test_db_backup_is_set_up_for_this_machine_and_a_chosen_password_is_quoted(tmp_path, monkeypatch):
    import db_backup
    import standby_sync as sb
    from psycopg.conninfo import conninfo_to_dict
    for mod, names in ((sb, ("DATA", "POOLERS", "MAIN_USER", "MAIN_PORT", "MAIN_SSL", "CONTAINER", "main_dsn")),
                       (db_backup, ("BACKUPS", "HAND"))):
        for name in names:
            monkeypatch.setattr(mod, name, getattr(mod, name))  # put back after the test
    monkeypatch.setattr(os, "environ", dict(os.environ))
    monkeypatch.setattr(sys, "path", list(sys.path))
    conn = by_hand.parse_db_url(URL)
    got = by_hand.load_backup(by_hand.build_env(conn, tmp_path / "out", tmp_path / "private"), conn)
    assert got is db_backup
    assert sb.DATA == tmp_path / "private" and sb.POOLERS == [conn["host"]] and sb.MAIN_PORT == 5432
    assert sb.MAIN_USER == "postgres.abcdefghijklmnopqrst" and sb.MAIN_SSL == "require"
    assert db_backup.BACKUPS == tmp_path / "out" / "backups"
    assert sb.CONTAINER == by_hand.NO_CONTAINER and db_backup.bash_cmd(False)[:3] == ["docker", "run", "--rm"]
    d = conninfo_to_dict(sb.main_dsn(conn["host"]))
    assert d["password"] == PASSWORD and d["user"] == conn["user"] and d["host"] == conn["host"] and d["sslmode"] == "require"
    # the dump scripts get the same login on stdin, quoted for the shell
    script = db_backup.script_for("schema", conn["host"], conn["password"]).decode()
    assert "export PGUSER=postgres.abcdefghijklmnopqrst\n" in script and "export PGPORT=5432\n" in script


# ---------------------------------------------------------------------------------------------- what may be said

def test_db_backups_log_lines_are_cut_down_to_fixed_words():
    kept: list[str] = []
    log = by_hand.quiet_log(kept)
    log("backup: restore test FAILED in 12 s: 231 tables, 1717 rows; ['1 tables with other row counts: public.students 64 of 65']")
    log("backup: restore test passed in 15 s: 231 tables, 1717 rows; []")
    log("backup: rebuild drill FAILED in 40 s: ['sign_in']")
    log("backup: no snapshot (connection failed: FATAL: password authentication failed for user \"postgres\"); the restore test waits")
    log("backup: could not read the scheduled jobs (permission denied for table job)")
    log("backup: something nobody listed here, about Nguyen Van An")
    said = "\n".join(kept)
    assert kept[0] == "the restore test FAILED" and kept[1] == "the restore test passed" and kept[2] == "the rebuild test FAILED"
    assert kept[-1] == "(one more note, kept out of this public log)" and len(kept) == 6
    for w in SECRET_WORDS + ("password authentication", "permission denied", "1717", "sign_in"):
        assert w not in said


def test_the_reason_said_in_public_is_the_fixed_beginning_only():
    r = by_hand.public_reason
    assert r("Could not read the data: pg_dump: error: duplicate key value (Nguyen Van An)") == "Could not read the data"
    assert r("Could not read the tables: timeout expired") == "Could not read the tables"
    assert r("The copy is too small (10 bytes): something went wrong while reading") == "The copy is too small (10 bytes)"
    assert r("The copy has no students table") == "The copy has no students table"
    assert r("anything else about Nguyen Van An") == "The copy could not be made"
    assert r("") == "The copy could not be made" and r(None) == "The copy could not be made"


def test_the_summary_is_fixed_words_and_counts():
    parts = ["roles", "schema", "data", "cron", "authstorage", "authstorage_changes"]
    good = {"ok": True, "bytes": 21_400_000, "restore": {
        "ok": True, "tables": 295, "rows": 64741, "auth_users": 75, "problems": [],
        "drill": {"ok": True, "steps": [{"k": "services", "ok": True}, {"k": "sign_in", "ok": True}]}}}
    lines = by_hand.summary("2026-12-12", good, parts)
    assert lines[0] == "Database backup by hand, 2026-12-12 (Hanoi date)"
    assert lines[1] == "Copy made: 21.4 MB, 6 files (roles, schema, data, cron, authstorage, authstorage_changes)."
    assert lines[2] == "Restore test: passed. 295 tables, 64,741 rows, 75 sign-in accounts came back and matched."
    assert lines[3] == "Rebuild test (the school without Supabase): passed, 2 checks."

    bad = {"ok": True, "bytes": 1, "restore": {
        "ok": False, "problems": ["1 tables with other row counts: public.students 64 of 65", "access rules differ"],
        "drill": {"ok": False, "steps": [{"k": "services", "ok": True}, {"k": "sign_in", "ok": False},
                                         {"k": "Nguyen Van An", "ok": False}, {"k": "files", "ok": False, "skipped": True}]}}}
    said = "\n".join(by_hand.summary("2026-12-12", bad, parts + ["Nguyen Van An"]))
    assert "Restore test: FAILED (2 things differ or are missing)" in said
    assert "Rebuild test: FAILED at 1 of 4 checks (sign_in)" in said
    for w in SECRET_WORDS:
        assert w not in said

    skipped = {"ok": True, "bytes": 1, "restore": {"ok": True, "drill": {"ok": False, "skipped": "no_closed_network", "steps": []}}}
    assert "Rebuild test: not run (no_closed_network)." in by_hand.summary("d", skipped, parts)
    could_not = {"ok": True, "bytes": 1, "restore": {"ok": True, "drill": {"ok": False, "error": "Nguyen Van An", "steps": []}}}
    assert by_hand.summary("d", could_not, parts)[-1] == "Rebuild test: could not run. Admin > Fix it shows more."
    assert by_hand.summary("d", {"ok": True, "bytes": 1}, parts)[-1].startswith("Restore test: not run this time")
    failed = by_hand.summary("2026-12-12", {"ok": False, "error": "Could not read the data: Nguyen Van An"}, [])
    assert failed[0] == "Database backup by hand, 2026-12-12 (Hanoi date): NOT made. Could not read the data."
    assert "Nguyen" not in "\n".join(failed)


def test_nothing_gets_out_while_silenced(capfd):
    print("before")
    with by_hand.silenced():
        print("Nguyen Van An")
        sys.stderr.write("duplicate key value\n")
        subprocess.run(["sh", "-c", "echo public.students 64 of 65; echo duplicate key value >&2"], check=True)
    print("after")
    out, err = capfd.readouterr()
    assert out == "before\nafter\n" and err == ""


def test_silenced_gives_the_output_back_after_an_error(capfd):
    with pytest.raises(RuntimeError):
        with by_hand.silenced():
            print("Nguyen Van An")
            raise RuntimeError("duplicate key value")
    print("after")
    assert capfd.readouterr().out == "after\n"


# ---------------------------------------------------------------------------------------------- one run

class FakeBackup:
    """db_backup as by_hand sees it. Like the real one it logs and prints the database's own words, and starts a
    program that prints them too: none of it may reach the output."""

    def __init__(self, tmp: Path, result: dict | None = None, busy: bool = False, boom: Exception | None = None, archive: bool = True):
        self.tmp, self.result, self.busy, self.boom, self.with_archive = tmp, json.loads(json.dumps(result)), busy, boom, archive
        self.ran = False
        self.seen: dict = {}
        self.log = print

    def hanoi_day(self, now) -> str:
        return "2026-12-12"

    def lesson_busy(self, hosts) -> bool:
        self.seen["busy_hosts"] = hosts
        return self.busy

    def run_once(self, day, password, hosts):
        self.ran = True
        private = Path(self.seen["env"]["HEC_STANDBY_DATA"])
        self.seen.update(day=day, password=password, hosts=hosts,
                         password_file=(private / "main-password").read_text(),
                         password_mode=stat.S_IMODE((private / "main-password").stat().st_mode),
                         private_mode=stat.S_IMODE(private.stat().st_mode))
        print("Nguyen Van An")
        sys.stderr.write("ERROR: duplicate key value\n")
        subprocess.run(["sh", "-c", "echo public.students 64 of 65; echo duplicate key value >&2"], check=True)
        self.log("backup: restore test FAILED in 12 s: 231 tables, 1717 rows; ['public.students 64 of 65']")
        self.log("backup: a new kind of note about Nguyen Van An")
        if self.boom:
            raise self.boom
        if not self.result.get("ok") or not self.with_archive:
            return self.result, None
        archive = Path(self.seen["env"]["HEC_BACKUP_DIR"]) / "daily" / f"{day}.tar.gz"
        archive.parent.mkdir(parents=True)
        with tarfile.open(archive, "w:gz") as t:
            for part in ("roles", "schema", "data", "cron", "authstorage", "authstorage_changes"):
                f = self.tmp / f"{part}.sql"
                f.write_text("-- x\n")
                t.add(f, arcname=f"{part}.sql")
        return {**self.result, "bytes": archive.stat().st_size}, archive


@pytest.fixture
def gh(tmp_path, monkeypatch):
    """A GitHub runner's surroundings: GITHUB_ENV, the summary page, a temp folder."""
    (tmp_path / "runner").mkdir()
    monkeypatch.setenv("GITHUB_ENV", str(tmp_path / "github_env"))
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(tmp_path / "summary.md"))
    monkeypatch.setenv("RUNNER_TEMP", str(tmp_path / "runner"))
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    return tmp_path


def run(gh: Path, fake: FakeBackup, **kw) -> int:
    def load(env, conn):
        fake.seen["env"], fake.seen["conn"] = env, conn
        return fake
    return by_hand.run(gh / "out", URL, load=load, now=datetime(2026, 12, 11, 21, 0, tzinfo=timezone.utc), **kw)


def env_of(gh: Path) -> dict:
    f = gh / "github_env"
    return dict(line.split("=", 1) for line in f.read_text().splitlines()) if f.exists() else {}


def no_database_words(text: str) -> None:
    for w in SECRET_WORDS + ("1717", "a new kind of note"):
        assert w not in text


GOOD = {"ok": True, "sha256": "0" * 64, "monthly": False, "restore": {
    "ok": True, "tables": 295, "rows": 64741, "auth_users": 75, "problems": [], "strict_ok": True,
    "drill": {"ok": True, "took_s": 48, "steps": [{"k": "services", "ok": True}, {"k": "sign_in", "ok": True}]}}}


def test_a_good_run_says_counts_and_tells_the_next_steps(gh, capfd):
    fake = FakeBackup(gh, GOOD)
    assert run(gh, fake) == 0
    out, err = capfd.readouterr()
    lines = out.splitlines()
    assert lines[0] == f"::add-mask::{PASSWORD}", "GitHub is told to hide the password before anything else is said"
    assert PASSWORD not in "\n".join(lines[1:]) and PASSWORD not in err
    no_database_words(out + err)
    assert "note: the restore test FAILED" in out and "note: (one more note, kept out of this public log)" in out
    assert "Copy made: 0.0 MB, 6 files (roles, schema, data, cron, authstorage, authstorage_changes)." in out
    assert "Restore test: passed. 295 tables, 64,741 rows, 75 sign-in accounts came back and matched." in out
    assert "Rebuild test (the school without Supabase): passed, 2 checks." in out
    env = env_of(gh)
    archive = Path(env["archive"])
    assert env["day"] == "2026-12-12" and archive.is_file() and int(env["bytes"]) == archive.stat().st_size
    assert archive == gh / "out" / "backups" / "daily" / "2026-12-12.tar.gz" and "why" not in env and "skip_row" not in env
    assert json.loads((gh / "out" / "restore.json").read_text()) == GOOD["restore"]
    assert stat.S_IMODE((gh / "out" / "restore.json").stat().st_mode) == 0o600
    assert not (gh / "out" / "why.txt").exists()
    # the login: read from the address, the password in a 0600 file inside a 0700 folder that is gone afterwards
    assert fake.seen["password"] == PASSWORD and fake.seen["password_file"] == PASSWORD + "\n"
    assert fake.seen["password_mode"] == 0o600 and fake.seen["private_mode"] == 0o700
    assert fake.seen["hosts"] == ["aws-1-ap-southeast-1.pooler.supabase.com"] == fake.seen["busy_hosts"]
    assert not Path(fake.seen["env"]["HEC_STANDBY_DATA"]).exists()
    assert Path(fake.seen["env"]["HEC_STANDBY_DATA"]).parent == gh / "runner"
    no_database_words((gh / "summary.md").read_text())
    assert "Copy made" in (gh / "summary.md").read_text()


def test_a_copy_that_could_not_be_made_keeps_the_databases_words_private(gh, capfd):
    reason = f"Could not read the data: pg_dump: error: duplicate key value (Nguyen Van An) password={PASSWORD}"
    fake = FakeBackup(gh, {"ok": False, "error": reason})
    assert run(gh, fake) == 1
    out, err = capfd.readouterr()
    no_database_words(out + err)
    assert "::error title=Backup not made::Could not read the data. The database's own words are in Admin > Fix it" in out
    assert "NOT made. Could not read the data." in out
    env = env_of(gh)
    assert env["why"] == "Could not read the data" and env["day"] == "2026-12-12" and "archive" not in env
    private = (gh / "out" / "why.txt").read_text()
    assert private.startswith("Could not read the data: pg_dump: error: duplicate key value (Nguyen Van An)")
    assert PASSWORD not in private and "***" in private and len(private) <= 500
    assert stat.S_IMODE((gh / "out" / "why.txt").stat().st_mode) == 0o600
    assert not Path(fake.seen["env"]["HEC_STANDBY_DATA"]).exists()


def test_an_unexpected_error_is_said_as_its_kind_only(gh, capfd):
    fake = FakeBackup(gh, GOOD, boom=RuntimeError("duplicate key value: Nguyen Van An"))
    assert run(gh, fake) == 1
    out, err = capfd.readouterr()
    no_database_words(out + err)
    assert "Traceback" not in out + err
    assert "The by-hand backup stopped on an error of the kind RuntimeError" in out
    assert (gh / "out" / "why.txt").read_text() == "The by-hand backup stopped on an error of the kind RuntimeError"
    assert not Path(fake.seen["env"]["HEC_STANDBY_DATA"]).exists()


def test_a_result_without_its_file_is_a_failure(gh, capfd):
    assert run(gh, FakeBackup(gh, GOOD, archive=False)) == 1
    assert "archive" not in env_of(gh) and (gh / "out" / "why.txt").exists()
    no_database_words("".join(capfd.readouterr()))


def test_it_does_not_start_while_a_lesson_records_unless_told_to(gh, capfd):
    fake = FakeBackup(gh, GOOD, busy=True)
    assert run(gh, fake) == 2
    out, _ = capfd.readouterr()
    assert not fake.ran and "::error title=Backup not started::A lesson is recording" in out
    assert env_of(gh) == {"skip_row": "1"}, "nothing was tried, so no row is written for Fix it"
    assert not (gh / "out" / "why.txt").exists() and not (gh / "out" / "restore.json").exists()

    told = FakeBackup(gh, GOOD, busy=True)
    assert run(gh, told, during_lesson=True) == 0 and told.ran and "busy_hosts" not in told.seen


def test_a_failed_restore_test_is_a_warning_and_the_copy_is_still_stored(gh, capfd):
    result = {"ok": True, "restore": {"ok": False, "problems": ["1 tables with other row counts: public.students 64 of 65"]}}
    assert run(gh, FakeBackup(gh, result)) == 0
    out, err = capfd.readouterr()
    no_database_words(out + err)
    assert "::warning title=Restore test failed::" in out and "Restore test: FAILED (1 things differ or are missing)" in out
    assert "archive" in env_of(gh)
    assert json.loads((gh / "out" / "restore.json").read_text())["problems"] == result["restore"]["problems"]


def test_a_missing_or_broken_key_stops_before_anything_is_made(gh, capfd):
    assert by_hand.run(gh / "out", "", load=lambda *a: pytest.fail("must not load")) == 1
    out, _ = capfd.readouterr()
    assert "::error title=Backup not made::The database key SUPABASE_DB_URL in GitHub" in out and "::add-mask::" not in out
    assert env_of(gh)["why"].startswith("The database key SUPABASE_DB_URL in GitHub")


def test_old_private_files_never_ride_along_with_a_new_run(gh):
    (gh / "out").mkdir()
    (gh / "out" / "why.txt").write_text("yesterday's reason")
    (gh / "out" / "restore.json").write_text("{}")
    assert run(gh, FakeBackup(gh, {"ok": True})) == 0
    assert not (gh / "out" / "why.txt").exists() and not (gh / "out" / "restore.json").exists()


def test_image_names_the_servers_database_image(capsys):
    import db_backup
    assert by_hand.main(["--image"]) == 0
    assert capsys.readouterr().out.strip() == db_backup.IMAGE


def test_the_file_is_plain_python_for_older_servers_too():
    # The standby folder is copied to the lesson server as a whole; nothing there may fail to compile.
    src = (STANDBY / "by_hand.py").read_text()
    compile(src, "by_hand.py", "exec")
    assert not re.search(r'f"[^"\n]*\{[^}\n]*\\[^}\n]*\}', src), "no backslash inside an f-string's braces (Python 3.11 and older)"


# ---------------------------------------------------------------------------------------------- the workflow

def step(name: str) -> str:
    """The shell script of one step of db-backup.yml (its `run: |` block), read without a YAML library."""
    lines = WORKFLOW.read_text().splitlines()
    start = next(i for i, line in enumerate(lines) if line.strip() == f"- name: {name}")
    run_at = next(i for i in range(start, len(lines)) if lines[i].strip() == "run: |")
    body = []
    for line in lines[run_at + 1:]:
        if line.strip() and not line.startswith(" " * 10):
            break
        body.append(line)
    return textwrap.dedent("\n".join(body)) + "\n"


def test_the_workflow_makes_the_copy_with_the_servers_code_and_keeps_its_log_clean():
    text = WORKFLOW.read_text()
    make = step("Make the copy")
    assert "scripts/lesson-monitor/standby/by_hand.py --out" in make and "--during-lesson" in make
    assert "supabase db dump" not in "\n".join(l for l in text.splitlines() if not l.lstrip().startswith("#"))
    assert "err.txt" not in make, "no database error text is pasted into the log or an annotation"
    code = "\n".join(l for l in text.splitlines() if not l.lstrip().startswith("#"))
    assert "workflow_dispatch:" in code and "schedule:" not in code, "by hand only: GitHub never fires schedules here"
    assert "secrets.SUPABASE_DB_URL" in code and "--db-url" not in code, "the address goes in the environment only"
    for name in ("Check the keys are there", "Get the lesson server's tools", "Make the copy", "Send it to R2",
                 "Write down how it went (Admin > Fix it)"):
        assert subprocess.run(["bash", "-n"], input=step(name), text=True).returncode == 0, name


@pytest.fixture
def row_step(tmp_path, monkeypatch):
    """The workflow's last step, run for real with a psql that writes down what it was given."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    fake = bin_dir / "psql"
    fake.write_text("#!/bin/bash\n"
                    'printf "%s\\n" "$@" > "$FAKE_PSQL_OUT/args"\ncat > "$FAKE_PSQL_OUT/sql"\n'
                    'if [ -n "${FAKE_PSQL_FAIL:-}" ]; then echo "$FAKE_PSQL_FAIL" >&2; exit 3; fi\n')
    fake.chmod(0o755)
    (tmp_path / "seen").mkdir()
    (tmp_path / "runner").mkdir()
    env = {"PATH": f"{bin_dir}:{os.environ['PATH']}", "FAKE_PSQL_OUT": str(tmp_path / "seen"), "RUNNER_TEMP": str(tmp_path / "runner"),
           "SUPABASE_DB_URL": URL, "OK": "true", "RUN_URL": "https://github.com/o/r/actions/runs/7", "HOME": str(tmp_path)}

    def go(**more):
        r = subprocess.run(["bash", "-e", "-o", "pipefail"], input=step("Write down how it went (Admin > Fix it)"), text=True,
                           capture_output=True, env={**env, **{k: v for k, v in more.items() if v is not None}})
        args = (tmp_path / "seen" / "args").read_text().split("\n") if (tmp_path / "seen" / "args").exists() else None
        return r, args
    return tmp_path, go


def given(args: list[str], name: str) -> str | None:
    hits = [a for a in args if a.startswith(f"{name}=")]
    return hits[0].split("=", 1)[1] if hits else None


@pytest.mark.skipif(shutil.which("bash") is None, reason="needs bash")
def test_the_row_gets_the_private_reason_and_the_log_does_not(row_step):
    tmp, go = row_step
    out = tmp / "runner" / "hec-backup"
    out.mkdir()
    (out / "why.txt").write_text("Could not read the data: duplicate key value (Nguyen Van An)")
    (out / "restore.json").write_text(json.dumps({"ok": False, "problems": ["public.students 64 of 65"]}))
    r, args = go(OK="false", why="Could not read the data", day="2026-12-12")
    assert r.returncode == 0
    no_database_words(r.stdout + r.stderr)
    assert given(args, "why") == "Could not read the data: duplicate key value (Nguyen Van An)"
    assert json.loads(given(args, "restore"))["problems"] == ["public.students 64 of 65"]
    assert given(args, "ok") == "false" and given(args, "VERBOSITY") == "sqlstate"
    assert URL not in r.stdout + r.stderr
    sql = (tmp / "seen" / "sql").read_text()
    assert "INSERT INTO public.ops_backups (ok, bytes, object_key, error, run_url, made_by, restore)" in sql
    assert "'github'" in sql and "octet_length(v.t::jsonb::text) <= 20000" in sql and "pg_input_is_valid(v.t, 'jsonb')" in sql
    assert "AS MATERIALIZED (SELECT :'restore'::text AS t)" in sql, "the text becomes JSON only after it is known to be JSON"
    assert "Nguyen" not in sql, "values go in as psql variables, never pasted into the SQL text"


@pytest.mark.skipif(shutil.which("bash") is None, reason="needs bash")
def test_a_good_run_writes_no_reason_and_a_row_that_fails_shows_only_a_code(row_step):
    tmp, go = row_step
    out = tmp / "runner" / "hec-backup"
    out.mkdir()
    (out / "restore.json").write_text(json.dumps({"ok": True, "tables": 295}))
    r, args = go(OK="true", bytes="21400000", key="daily/2026-12-12.tar.gz", why="")
    assert r.returncode == 0 and given(args, "why") == "" and given(args, "bytes") == "21400000"
    assert given(args, "k") == "daily/2026-12-12.tar.gz" and json.loads(given(args, "restore"))["tables"] == 295

    # the database refuses the row: its words (which quote the statement, private values and all) stay out of the log
    r, _ = go(OK="true", FAKE_PSQL_FAIL="ERROR:  22P02\nLINE 3: ... '{\"problems\": [\"public.students 64 of 65\"]}' Nguyen Van An")
    assert r.returncode == 0
    no_database_words(r.stdout + r.stderr)
    assert "::warning::Could not write the result for Fix it (ERROR:  22P02)" in r.stdout
    r, _ = go(OK="true", FAKE_PSQL_FAIL="psql: error: connection to server failed: Nguyen Van An")
    assert "::warning::Could not write the result for Fix it (the database did not answer)" in r.stdout
    no_database_words(r.stdout + r.stderr)


@pytest.mark.skipif(shutil.which("bash") is None, reason="needs bash")
def test_no_row_when_nothing_was_tried_or_there_is_no_key(row_step):
    tmp, go = row_step
    r, args = go(skip_row="1")
    assert r.returncode == 0 and args is None
    r, args = go(SUPABASE_DB_URL="")
    assert r.returncode == 0 and args is None
    # a run that stopped before by_hand.py (a missing key, a failed download): the step's own fixed words
    r, args = go(OK="false", why="Could not download the database tools from Docker Hub; press Re-run jobs in a few minutes")
    assert given(args, "why").startswith("Could not download the database tools") and given(args, "restore") == ""
    r, args = go(OK="false", why="")
    assert given(args, "why") == "Stopped before it finished; open the run for the reason"


@pytest.mark.skipif(shutil.which("bash") is None, reason="needs bash")
def test_the_copy_by_hand_py_names_is_the_one_sent_to_r2(tmp_path):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    npx = bin_dir / "npx"
    npx.write_text('#!/bin/bash\necho "$*" >> "$FAKE_NPX_OUT"\ncase "$*" in *"lifecycle list"*) echo daily-14-days;; esac\n'
                   'if [ -n "${FAKE_NPX_FAIL:-}" ]; then echo "$FAKE_NPX_FAIL" >&2; exit 1; fi\n')
    npx.chmod(0o755)
    archive = tmp_path / "out" / "backups" / "daily" / "2026-12-01.tar.gz"
    archive.parent.mkdir(parents=True)
    archive.write_bytes(b"x")
    env = {"PATH": f"{bin_dir}:{os.environ['PATH']}", "FAKE_NPX_OUT": str(tmp_path / "npx.log"), "BUCKET": "hec-backups",
           "GITHUB_ENV": str(tmp_path / "github_env"), "day": "2026-12-01", "archive": str(archive), "HOME": str(tmp_path)}
    r = subprocess.run(["bash", "-e"], input=step("Send it to R2"), text=True, capture_output=True, env=env, cwd=tmp_path)
    assert r.returncode == 0, r.stderr
    sent = (tmp_path / "npx.log").read_text().splitlines()
    assert f"--yes wrangler@4 r2 object put hec-backups/daily/2026-12-01.tar.gz --file {archive} --content-type application/gzip --remote" in sent
    assert f"--yes wrangler@4 r2 object put hec-backups/monthly/2026-12.tar.gz --file {archive} --content-type application/gzip --remote" in sent
    assert "key=daily/2026-12-01.tar.gz" in (tmp_path / "github_env").read_text()

    # no file named by by_hand.py (it failed, or the step ran out of order): fixed words, nothing sent
    (tmp_path / "npx.log").unlink()
    r = subprocess.run(["bash", "-e"], input=step("Send it to R2"), text=True, capture_output=True, cwd=tmp_path,
                       env={**env, "archive": str(tmp_path / "nowhere.tar.gz")})
    assert r.returncode == 1 and "::error title=Backup not stored::The copy was made but its file is not on GitHub's machine" in r.stdout
    assert not (tmp_path / "npx.log").exists()
