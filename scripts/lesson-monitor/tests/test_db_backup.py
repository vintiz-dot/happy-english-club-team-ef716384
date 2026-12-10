"""The nightly database backup made on the lesson server (standby/db_backup.py), without Docker or a database."""
from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import tarfile
from datetime import datetime, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "standby"))
import db_backup  # noqa: E402
import standby_sync as sb  # noqa: E402

PASSWORD = "s3cr'et pass"
GOOD_DATA = (b"SET session_replication_role = replica;\n"
             b'COPY "auth"."users" ("id") FROM stdin;\n1\n\\.\n'
             b'COPY "public"."students" ("id") FROM stdin;\n' + b"x\n" * 600_000 + b"\\.\n")


@pytest.fixture
def box(tmp_path, monkeypatch):
    data = tmp_path / "standby"
    data.mkdir()
    (data / "main-password").write_text(PASSWORD + "\n")
    hand = tmp_path / "hand"
    hand.mkdir()
    monkeypatch.setattr(sb, "DATA", data)
    monkeypatch.setattr(db_backup, "BACKUPS", data / "backups")
    monkeypatch.setattr(db_backup, "HAND", hand)
    monkeypatch.setattr(db_backup, "lesson_busy", lambda hosts: False)
    return data, hand


class FakeDocker:
    """Answers `docker inspect` and the three dumps; remembers every command and what went in on stdin."""

    def __init__(self, data=GOOD_DATA, fail_part=None, err=b"pg_dump: error: connection failed", running=True):
        self.data, self.fail_part, self.err, self.running = data, fail_part, err, running
        self.calls = []

    def __call__(self, cmd, input=None, stdout=None, stderr=None, timeout=None, capture_output=False, text=False):
        self.calls.append((cmd, input))
        if cmd[:2] == ["docker", "inspect"]:
            return subprocess.CompletedProcess(cmd, 0, "true\n" if self.running else "false\n", "")
        script = input.decode()
        part = "roles" if "pg_dumpall" in script else "data" if "--data-only" in script else "schema"
        if part == self.fail_part:
            return subprocess.CompletedProcess(cmd, 1, None, self.err + PASSWORD.encode())
        stdout.write({"roles": b"CREATE ROLE x;\n", "schema": b"CREATE TABLE t();\n", "data": self.data}[part])
        return subprocess.CompletedProcess(cmd, 0, None, b"")


def code_of(script: str) -> str:
    return "\n".join(line for line in script.splitlines() if not line.lstrip().startswith("#"))


def test_the_hanoi_date_names_the_copy():
    assert db_backup.hanoi_day(datetime(2026, 12, 10, 20, 23, tzinfo=timezone.utc)) == "2026-12-11"
    assert db_backup.hanoi_day(datetime(2026, 12, 10, 16, 59, tzinfo=timezone.utc)) == "2026-12-10"


def test_the_password_goes_on_stdin_never_on_a_command_line():
    s = db_backup.script_for("data", "aws-1-ap-southeast-1.pooler.supabase.com", PASSWORD).decode()
    assert s.startswith("set -euo pipefail\n")
    assert "export PGPASSWORD='s3cr'\"'\"'et pass'" in s
    assert f"export PGUSER={sb.MAIN_USER}" in s and "export PGSSLMODE=require" in s
    assert "--data-only" in s and "--role " not in code_of(s)
    for cmd in (db_backup.bash_cmd(True), db_backup.bash_cmd(False)):
        assert PASSWORD not in " ".join(cmd)


def test_the_three_scripts_are_the_clis_without_its_role():
    for part in db_backup.PARTS:
        body = (db_backup.DUMP / f"{part}.sh").read_text()
        assert "--role " not in code_of(body) and "PGPASSWORD" not in code_of(body)
        assert subprocess.run(["bash", "-n", str(db_backup.DUMP / f"{part}.sh")]).returncode == 0
    assert "--no-role-passwords" in (db_backup.DUMP / "roles.sh").read_text()
    assert "--exclude-table \"auth.schema_migrations\"" in (db_backup.DUMP / "data.sh").read_text()


def test_a_good_night_packs_keeps_and_hands_over(box, monkeypatch):
    data, hand = box
    fake = FakeDocker()
    monkeypatch.setattr(subprocess, "run", fake)
    assert db_backup.main(sleep=lambda s: None) == 0
    day = db_backup.hanoi_day(datetime.now(timezone.utc))
    kept = data / "backups" / "daily" / f"{day}.tar.gz"
    with tarfile.open(kept) as t:
        assert sorted(t.getnames()) == ["data.sql", "roles.sql", "schema.sql"]
        assert t.extractfile("data.sql").read() == GOOD_DATA
    assert oct(kept.stat().st_mode & 0o777) == "0o600"
    info = json.loads((hand / f"{day}.json").read_text())
    assert info["ok"] is True and info["bytes"] == kept.stat().st_size and len(info["sha256"]) == 64
    assert (hand / f"{day}.tar.gz").read_bytes() == kept.read_bytes()
    assert not (data / "backup-work").exists(), "the plain SQL files are not left lying around"
    assert [c[0][:2] for c in fake.calls] == [["docker", "inspect"]] + [["docker", "exec"]] * 3


def test_without_the_copys_container_a_throwaway_one_is_used(box, monkeypatch):
    fake = FakeDocker(running=False)
    monkeypatch.setattr(subprocess, "run", fake)
    assert db_backup.main(sleep=lambda s: None) == 0
    assert fake.calls[1][0][:3] == ["docker", "run", "--rm"]


def test_a_failure_is_tried_three_times_then_handed_over_without_the_password(box, monkeypatch):
    data, hand = box
    fake = FakeDocker(fail_part="data", err=b'pg_dump: error: query failed: password "')
    monkeypatch.setattr(subprocess, "run", fake)
    slept = []
    assert db_backup.main(sleep=slept.append) == 1
    assert slept == [db_backup.TRY_GAP_S] * 2
    day = db_backup.hanoi_day(datetime.now(timezone.utc))
    info = json.loads((hand / f"{day}.json").read_text())
    assert info["ok"] is False and info["error"].startswith("Could not read the data: ")
    assert info["error"].endswith("(tried 3 times)")
    assert PASSWORD not in info["error"] and "***" in info["error"]
    assert not (hand / f"{day}.tar.gz").exists()
    assert not (data / "backups" / "daily").exists() or not list((data / "backups" / "daily").iterdir())


@pytest.mark.parametrize("dump,why", ids=["tiny", "no-students", "no-accounts"], argvalues=[
    (b"x" * 10, "too small"),
    (b'COPY "auth"."users" ("id") FROM stdin;\n' + b"x\n" * 600_000, "no students table"),
    (b'COPY "public"."students" ("id") FROM stdin;\n' + b"x\n" * 600_000, "no sign-in accounts"),
])
def test_a_copy_that_looks_wrong_is_not_kept(box, monkeypatch, dump, why):
    data, hand = box
    monkeypatch.setattr(subprocess, "run", FakeDocker(data=dump))
    assert db_backup.main(sleep=lambda s: None) == 1
    day = db_backup.hanoi_day(datetime.now(timezone.utc))
    assert why in json.loads((hand / f"{day}.json").read_text())["error"]


def test_the_wrong_pooler_tries_the_next(box, monkeypatch):
    data, hand = box
    monkeypatch.setattr(sb, "POOLERS", ["aws-0-x", "aws-1-x"])

    class TwoPoolers(FakeDocker):
        def __call__(self, cmd, input=None, **kw):
            if input and b"export PGHOST=aws-0-x" in input:
                self.calls.append((cmd, input))
                return subprocess.CompletedProcess(cmd, 1, None, b"FATAL: Tenant or user not found")
            return super().__call__(cmd, input=input, **kw)

    fake = TwoPoolers()
    monkeypatch.setattr(subprocess, "run", fake)
    assert db_backup.main(sleep=lambda s: None) == 0
    (data / "pooler").write_text("aws-1-x")
    assert db_backup.pooler_order() == ["aws-1-x", "aws-0-x"]


def test_waits_while_a_lesson_records(box, monkeypatch):
    answers = iter([True, True, False])
    monkeypatch.setattr(db_backup, "lesson_busy", lambda hosts: next(answers))
    monkeypatch.setattr(subprocess, "run", FakeDocker())
    slept = []
    assert db_backup.main(sleep=slept.append) == 0
    assert slept == [db_backup.BUSY_LOOK_S] * 2


def test_without_the_login_it_says_so(box, monkeypatch):
    data, hand = box
    (data / "main-password").unlink()
    assert db_backup.main(sleep=lambda s: None) == 1
    info = json.loads(next(hand.glob("*.json")).read_text())
    assert info["ok"] is False and "Update the server" in info["error"]


def test_keeps_fourteen_nights(tmp_path):
    d = tmp_path / "daily"
    d.mkdir()
    for i in range(1, 18):
        (d / f"2026-12-{i:02d}.tar.gz").write_bytes(b"x")
    gone = db_backup.prune(d, 14)
    assert gone == ["2026-12-01.tar.gz", "2026-12-02.tar.gz", "2026-12-03.tar.gz"]
    assert len(list(d.iterdir())) == 14


def test_the_hand_over_never_follows_a_link(tmp_path):
    hand = tmp_path / "hand"
    hand.mkdir()
    target = tmp_path / "victim"
    target.write_text("keep me")
    os.symlink(target, hand / "2026-12-11.json")
    db_backup.hand_over("2026-12-11", {"ok": False, "error": "x"}, None, hand)
    assert target.read_text() == "keep me"
    assert not (hand / "2026-12-11.json").is_symlink()
    assert json.loads((hand / "2026-12-11.json").read_text())["error"] == "x"
    link = tmp_path / "linked"
    os.symlink(hand, link)
    assert db_backup.hand_over("2026-12-11", {"ok": True}, None, link) is False


def test_the_timer_runs_at_0323_hanoi():
    timer = (db_backup.HERE / "hec-db-backup.timer").read_text()
    assert "OnCalendar=*-*-* 20:23:00 UTC" in timer and "Persistent=true" in timer
    svc = (db_backup.HERE / "hec-db-backup.service").read_text()
    assert "standby/db_backup.py" in svc and "Type=oneshot" in svc
