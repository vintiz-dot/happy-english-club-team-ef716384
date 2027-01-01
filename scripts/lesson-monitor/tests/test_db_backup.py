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
    assert [c[0][:2] for c in fake.calls] == [["docker", "inspect"]] + [["docker", "exec"]] * 4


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


class FakeSnapshot:
    def __init__(self, host, dsn=None, *, snap_id="00000007-00000012-1", fail=False):
        self.conn = None if fail else object()
        self.id = None if fail else snap_id
        self.error = "snapshot refused" if fail else None
        self.host = host
        self.dsn = dsn

    def has_table(self, name):
        return not (self.conn is None) and name == "cron.job"

    def has_schema(self, name):
        return not (self.conn is None) and name == "supabase_migrations"

    def cron_sql(self):
        return "CREATE EXTENSION IF NOT EXISTS pg_cron;\nSELECT cron.schedule('j1', '0 * * * *', 'SELECT 1');\n"

    def default_acl_sql(self):
        return "DO $$\nBEGIN\n  NULL;\nEND\n$$;\n"

    def fingerprint(self):
        return {"v": 3, "tables": {"public.students": [5, "1", "c"], "auth.users": [3, "2", "c"]}, "grants": {}}

    def close(self):
        self.conn = None


AUTHSTORAGE_DUMP = (
    b"--\n-- Name: auth; Type: SCHEMA; Schema: -; Owner: supabase_admin\n--\n\nCREATE SCHEMA \"auth\";\n\n"
    b"--\n-- Name: objects p1; Type: POLICY; Schema: storage; Owner: supabase_storage_admin\n--\n\n"
    b"CREATE POLICY \"p1\" ON \"storage\".\"objects\" USING (true);\n\n"
)


class OwnServerDocker:
    def __init__(self, running=True):
        self.running = running
        self.calls = []
        self.snapshots_seen = []

    def __call__(self, cmd, input=None, stdout=None, stderr=None, timeout=None, capture_output=False, text=False):
        self.calls.append((cmd, input))
        if cmd[:2] == ["docker", "inspect"]:
            return subprocess.CompletedProcess(cmd, 0, "true\n" if self.running else "false\n", "")
        script = input.decode()
        m = [l for l in script.splitlines() if l.startswith("export HEC_SNAPSHOT=")]
        self.snapshots_seen.append(m[0] if m else None)
        if "pg_dumpall" in script:
            stdout.write(b"CREATE ROLE custom_r;\nRESET ALL;\n")
        elif "--schema supabase_migrations" in script:
            stdout.write(b'CREATE SCHEMA "supabase_migrations";\n')
        elif "--schema auth --schema storage" in script:
            stdout.write(AUTHSTORAGE_DUMP)
        elif "--data-only" in script:
            stdout.write(GOOD_DATA)
        else:
            stdout.write(b'CREATE TABLE IF NOT EXISTS "public"."students" ("id" uuid);\n')
        return subprocess.CompletedProcess(cmd, 0, None, b"")


def test_own_server_mode_dumps_all_parts_in_one_snapshot_and_runs_restore_test(box, tmp_path, monkeypatch):
    data, hand = box
    keys_file = tmp_path / "keys.json"
    keys_file.write_text(json.dumps({"db_password": PASSWORD}))
    monkeypatch.setenv("HEC_BACKUP_SOURCE", "own-server")
    monkeypatch.setenv("HEC_OWN_KEYS_FILE", str(keys_file))
    docker = OwnServerDocker(running=True)
    monkeypatch.setattr(subprocess, "run", docker)
    monkeypatch.setattr(db_backup, "Snapshot", FakeSnapshot)
    monkeypatch.setattr(db_backup, "RESTORE_TEST", True)
    monkeypatch.setattr(db_backup, "restore_check", lambda work, need_fingerprint=True: {"ok": True, "tables": 2, "rows": 8})

    assert db_backup.main(sleep=lambda s: None) == 0
    # Every pg_dump / pg_dumpall call ran inside hec-supa-db on container port 5432 with the exact same snapshot ID
    exec_calls = [c for c in docker.calls if c[0][:2] == ["docker", "exec"]]
    assert len(exec_calls) == 5  # roles, schema, data, supabase_migrations, authstorage
    assert all(c[0][3] == "hec-supa-db" for c in exec_calls)
    assert all(b"export PGPORT=5432\n" in c[1] and b"export PGUSER=supabase_admin\n" in c[1] for c in exec_calls)
    assert len(set(docker.snapshots_seen)) == 1 and docker.snapshots_seen[0] is not None

    day = db_backup.hanoi_day(datetime.now(timezone.utc))
    kept = data / "backups" / "daily" / f"{day}.tar.gz"
    with tarfile.open(kept) as t:
        assert sorted(t.getnames()) == [
            "authstorage.sql",
            "authstorage_changes.sql",
            "cron.sql",
            "data.sql",
            "default_acl.sql",
            "roles.sql",
            "schema.sql",
            "supabase_migrations.sql",
        ]
    info = json.loads((hand / f"{day}.json").read_text())
    assert info["ok"] is True and info["source"] == "own-server" and info["restore"]["ok"] is True


def test_own_server_fails_loudly_on_missing_snapshot_stopped_container_missing_hand_user_or_failed_restore(box, tmp_path, monkeypatch):
    data, hand = box
    keys_file = tmp_path / "keys.json"
    keys_file.write_text(json.dumps({"db_password": PASSWORD}))
    monkeypatch.setenv("HEC_BACKUP_SOURCE", "own-server")
    monkeypatch.setenv("HEC_OWN_KEYS_FILE", str(keys_file))

    # 1. Stopped hec-supa-db container -> exit 1
    monkeypatch.setattr(subprocess, "run", OwnServerDocker(running=False))
    assert db_backup.main(sleep=lambda s: None) == 1

    # 2. Snapshot export failed -> refuses uncoordinated dumps, exits 1
    monkeypatch.setattr(subprocess, "run", OwnServerDocker(running=True))
    monkeypatch.setattr(db_backup, "Snapshot", lambda host, dsn=None: FakeSnapshot(host, dsn, fail=True))
    assert db_backup.main(sleep=lambda s: None) == 1

    # 3. Restore test failed -> hands over report for Fix it AND exits 1 loudly
    monkeypatch.setattr(db_backup, "Snapshot", FakeSnapshot)
    monkeypatch.setattr(db_backup, "RESTORE_TEST", True)
    monkeypatch.setattr(db_backup, "restore_check", lambda work, need_fingerprint=True: {"ok": False, "problems": ["function grants differ"]})
    assert db_backup.main(sleep=lambda s: None) == 1
    day = db_backup.hanoi_day(datetime.now(timezone.utc))
    assert json.loads((hand / f"{day}.json").read_text())["restore"]["ok"] is False

    # 4. Missing hand-over user when running as root -> never fails silently, exits 1
    monkeypatch.setattr(db_backup, "restore_check", lambda work, need_fingerprint=True: {"ok": True, "tables": 2})
    monkeypatch.setattr(db_backup, "_is_root", lambda: True)
    monkeypatch.setattr(db_backup, "_owner", lambda: None)
    assert db_backup.main(sleep=lambda s: None) == 1


def test_hec_supa_backup_delegates_to_standby_db_backup(monkeypatch):
    own_script = Path(__file__).resolve().parents[2] / "own-server" / "hec_supa_backup.py"
    ns = {"__file__": str(own_script), "__name__": "hec_supa_backup"}
    exec(compile(own_script.read_text(encoding="utf-8"), str(own_script), "exec"), ns)
    seen = []
    monkeypatch.delenv("HEC_BACKUP_SOURCE", raising=False)
    monkeypatch.setattr(db_backup, "main", lambda: (seen.append(("main", os.environ.get("HEC_BACKUP_SOURCE"))), 0)[1])
    monkeypatch.setattr(db_backup, "hourly", lambda: (seen.append(("hourly", os.environ.get("HEC_BACKUP_SOURCE"))), 1)[1])
    assert ns["main"]([]) == 0
    assert ns["main"](["--hourly"]) == 1
    assert seen == [("main", "own-server"), ("hourly", "own-server")]


def test_hourly_keeps_48_hours_locally_encrypts_with_age_and_sends_to_r2(box, tmp_path, monkeypatch):
    data, _hand = box
    bdir = data / "backups"
    hdir = bdir / "hourly"
    hdir.mkdir(parents=True)
    # Seed 48 older hourly copies (+ fingerprints) to verify 48-hour local pruning
    for i in range(48):
        stamp = f"2026-12-{(i // 24) + 1:02d}T{i % 24:02d}"
        (hdir / f"{stamp}.tar.gz").write_bytes(b"old")
        (hdir / f"{stamp}.fingerprint.json").write_text("{}")

    keys_file = tmp_path / "keys.json"
    keys_file.write_text(json.dumps({"db_password": PASSWORD}))
    monkeypatch.setattr(db_backup, "Snapshot", FakeSnapshot)
    monkeypatch.setattr(subprocess, "run", OwnServerDocker(running=True))

    env = {
        "HEC_BACKUP_SOURCE": "own-server",
        "HEC_OWN_KEYS_FILE": str(keys_file),
        "BACKUP_AGE_RECIPIENT": "age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p",
        "HEC_FILES_URL": "https://files.example",
        "HEC_FILES_SERVER_KEY": "s" * 40,
    }

    def fake_age(cmd, capture_output=True, text=True, timeout=60):
        assert cmd[0] == "age" and "-r" in cmd
        out_p = Path(cmd[cmd.index("-o") + 1])
        src_p = Path(cmd[-1])
        out_p.write_bytes(b"AGE-HOURLY:" + src_p.read_bytes())
        return subprocess.CompletedProcess(cmd, 0, "", "")

    uploads = []

    def fake_http(method, url, headers, body, timeout):
        uploads.append((method, url, headers, body))
        return 200, b'{"stored":true}'

    fixed_now = datetime(2027, 1, 1, 6, 13, tzinfo=timezone.utc)  # 13:13 Hanoi -> 2027-01-01T13
    rc = db_backup.hourly(
        sleep=lambda s: None,
        env=env,
        backups_dir=bdir,
        now_fn=lambda: fixed_now,
        run_cmd=fake_age,
        http_fn=fake_http,
    )
    assert rc == 0
    assert len(uploads) == 1
    method, url, headers, body = uploads[0]
    assert method == "PUT" and "key=hourly/2027-01-01T13.tar.gz.age" in url
    assert body.startswith(b"AGE-HOURLY:")
    assert headers["x-hec-server-key"] == "s" * 40

    kept_tars = sorted(p.name for p in hdir.glob("*.tar.gz"))
    assert len(kept_tars) == 48 and kept_tars[-1] == "2027-01-01T13.tar.gz"
    assert "2026-12-01T00.tar.gz" not in kept_tars
    assert not (hdir / "2026-12-01T00.fingerprint.json").exists()
    status = json.loads((hdir / "last-run.json").read_text())
    assert status["ok"] is True and status["r2"]["encrypted"] is True

    # Missing BACKUP_AGE_RECIPIENT fails loudly without sending unencrypted data
    no_age_env = {k: v for k, v in env.items() if k != "BACKUP_AGE_RECIPIENT"}
    assert db_backup.hourly(sleep=lambda s: None, env=no_age_env, backups_dir=bdir, now_fn=lambda: fixed_now) == 1

