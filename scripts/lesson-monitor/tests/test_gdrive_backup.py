"""Tests for encrypted Google Drive backup & restore verification (gdrive_backup.py)."""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tarfile
from pathlib import Path

STANDBY = Path(__file__).resolve().parents[1] / "standby"
sys.path.insert(0, str(STANDBY))

import gdrive_backup  # noqa: E402
import gdrive_hook  # noqa: E402
import backup_hook  # noqa: E402
import db_backup  # noqa: E402


OAUTH_ENV = {
    "BACKUP_AGE_RECIPIENT": "age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p",
    "BACKUP_AGE_KEY": "AGE-SECRET-KEY-1TESTDUMMYKEY00000000000000000000000000000000000000000",
    "GDRIVE_CLIENT_ID": "client-id",
    "GDRIVE_CLIENT_SECRET": "client-secret",
    "GDRIVE_REFRESH_TOKEN": "refresh-tok",
    "GDRIVE_FOLDER_ID": "folder-123",
}


def _make_archive(path: Path, files: dict[str, bytes] | None = None) -> bytes:
    files = files or {"roles.sql": b"-- roles\n", "schema.sql": b"-- schema\n", "data.sql": b"-- data\n"}
    with tarfile.open(path, "w:gz") as tar:
        for name, data in files.items():
            tmp = path.parent / name
            tmp.write_bytes(data)
            tar.add(tmp, arcname=name)
            tmp.unlink()
    return path.read_bytes()


def test_auth_mode_detection():
    assert gdrive_backup.auth_mode({}) is None
    assert not gdrive_backup.is_configured({"GDRIVE_CLIENT_ID": "x"})
    assert gdrive_backup.auth_mode(OAUTH_ENV) == "oauth"
    assert gdrive_backup.is_configured(OAUTH_ENV)

    sa_env = {
        "BACKUP_AGE_RECIPIENT": OAUTH_ENV["BACKUP_AGE_RECIPIENT"],
        "GDRIVE_SA_JSON": json.dumps({"type": "service_account", "client_email": "b@p.iam.gserviceaccount.com"}),
        "GDRIVE_SHARED_DRIVE_ID": "0AF123",
    }
    assert gdrive_backup.auth_mode(sa_env) == "sa"
    assert gdrive_backup.is_configured(sa_env)


def test_write_rclone_config_both_modes(tmp_path):
    conf_oauth, mode, base = gdrive_backup.write_rclone_config(tmp_path, OAUTH_ENV)
    assert mode == "oauth"
    assert base == f"{gdrive_backup.REMOTE_NAME}:"
    txt = conf_oauth.read_text()
    assert "scope = drive.file" in txt
    assert "refresh-tok" in txt
    assert "root_folder_id = folder-123" in txt

    sa_env = {
        "BACKUP_AGE_RECIPIENT": OAUTH_ENV["BACKUP_AGE_RECIPIENT"],
        "GDRIVE_SA_JSON": json.dumps({"type": "service_account", "private_key_id": "k1"}),
        "GDRIVE_SHARED_DRIVE_ID": "drive-9",
    }
    d2 = tmp_path / "sa"
    d2.mkdir()
    conf_sa, mode2, _ = gdrive_backup.write_rclone_config(d2, sa_env)
    assert mode2 == "sa"
    txt2 = conf_sa.read_text()
    assert "scope = drive\n" in txt2
    assert "team_drive = drive-9" in txt2
    assert (d2 / "sa.json").is_file()


def test_upload_and_verify_roundtrip(tmp_path):
    arc = tmp_path / "2026-12-12.tar.gz"
    plain_bytes = _make_archive(arc)
    plain_sha = hashlib.sha256(plain_bytes).hexdigest()

    remote_store: dict[str, bytes] = {}
    deleted: list[str] = []

    def fake_run(cmd, capture_output=True, text=True, timeout=60):
        if cmd[0] == "age" and "-r" in cmd:
            out_p = Path(cmd[cmd.index("-o") + 1])
            src_p = Path(cmd[-1])
            # Simple reversible marker for unit testing encryption wrapper & CLI flags
            out_p.write_bytes(b"AGE-CIPHER:" + src_p.read_bytes())
            return subprocess.CompletedProcess(cmd, 0, "", "")
        if cmd[0] == "age" and "-d" in cmd:
            out_p = Path(cmd[cmd.index("-o") + 1])
            src_p = Path(cmd[-1])
            raw = src_p.read_bytes()
            assert raw.startswith(b"AGE-CIPHER:")
            out_p.write_bytes(raw[len(b"AGE-CIPHER:"):])
            return subprocess.CompletedProcess(cmd, 0, "", "")
        if cmd[0] == "rclone":
            sub = [a for a in cmd[1:] if not a.startswith("--") and not a.endswith(".conf")]
            op = sub[0]
            if op == "copyto":
                src, dst = sub[1], sub[2]
                if dst.startswith(f"{gdrive_backup.REMOTE_NAME}:"):
                    remote_store[dst.split(":", 1)[1]] = Path(src).read_bytes()
                else:
                    src_key = src.split(":", 1)[1]
                    if src_key not in remote_store:
                        return subprocess.CompletedProcess(cmd, 1, "", "not found")
                    Path(dst).write_bytes(remote_store[src_key])
                return subprocess.CompletedProcess(cmd, 0, "", "")
            if op == "lsjson":
                listing = [
                    {"Name": Path(k).name}
                    for k in remote_store
                    if k.startswith("daily/")
                ]
                return subprocess.CompletedProcess(cmd, 0, json.dumps(listing), "")
            if op == "deletefile":
                deleted.append(sub[1])
                return subprocess.CompletedProcess(cmd, 0, "", "")
        raise AssertionError(f"Unexpected cmd: {cmd}")

    res = gdrive_backup.upload_backup(arc, "2026-12-01", monthly=True, env=OAUTH_ENV, run_cmd=fake_run)
    assert res["ok"] is True
    assert res["encrypted"] is True
    assert res["sha256"] == plain_sha
    assert "daily/2026-12-01.tar.gz.age" in remote_store
    assert "daily/2026-12-01.manifest.json" in remote_store
    assert "monthly/2026-12.tar.gz.age" in remote_store

    seen_unpack = []

    def fake_unpack(dec_path: Path, dest_dir: Path):
        seen_unpack.append(dec_path.read_bytes())
        return ["roles", "schema", "data"]

    def fake_restore(sql_dir: Path):
        return {"ok": True, "tables": 42, "rows": 1200}

    ver = gdrive_backup.verify_restore(env=OAUTH_ENV, run_restore=fake_restore, run_unpack=fake_unpack, run_cmd=fake_run)
    assert ver["ok"] is True
    assert ver["decrypt_ok"] is True
    assert ver["restore_ok"] is True
    assert ver["sha_ok"] is True
    assert ver["restore_tables"] == 42
    assert ver["restore_rows"] == 1200
    assert seen_unpack == [plain_bytes]

    # Tampered ciphertext fails SHA verification before decryption
    remote_store["daily/2026-12-01.tar.gz.age"] = b"AGE-CIPHER:corrupted"
    bad = gdrive_backup.verify_restore(env=OAUTH_ENV, run_restore=fake_restore, run_unpack=fake_unpack, run_cmd=fake_run)
    assert bad["ok"] is False
    assert "SHA-256" in bad["error"]


def test_verify_restore_uses_host_visible_dir_when_configured(tmp_path):
    host_dir = tmp_path / "standby-host"
    seen_dirs: list[Path] = []
    arc = tmp_path / "2026-12-22.tar.gz"
    _make_archive(arc)
    remote_store: dict[str, bytes] = {}

    def fake_run(cmd, capture_output=True, text=True, timeout=60):
        if cmd[0] == "age" and "-r" in cmd:
            Path(cmd[cmd.index("-o") + 1]).write_bytes(b"AGE:" + Path(cmd[-1]).read_bytes())
            return subprocess.CompletedProcess(cmd, 0, "", "")
        if cmd[0] == "age" and "-d" in cmd:
            Path(cmd[cmd.index("-o") + 1]).write_bytes(Path(cmd[-1]).read_bytes()[4:])
            return subprocess.CompletedProcess(cmd, 0, "", "")
        if cmd[0] == "rclone":
            sub = [a for a in cmd[1:] if not a.startswith("--") and not a.endswith(".conf")]
            if sub[0] == "copyto":
                if sub[2].startswith(f"{gdrive_backup.REMOTE_NAME}:"):
                    remote_store[sub[2].split(":", 1)[1]] = Path(sub[1]).read_bytes()
                else:
                    Path(sub[2]).write_bytes(remote_store[sub[1].split(":", 1)[1]])
            elif sub[0] == "lsjson":
                return subprocess.CompletedProcess(cmd, 0, "[]", "")
            return subprocess.CompletedProcess(cmd, 0, "", "")
        raise AssertionError(cmd)

    env = {**OAUTH_ENV, "HEC_GDRIVE_VERIFY_DIR": str(host_dir)}
    up = gdrive_backup.upload_backup(arc, "2026-12-22", env=env, run_cmd=fake_run)
    assert up["ok"] is True

    def fake_restore(sql_dir: Path):
        seen_dirs.append(sql_dir)
        return {"ok": True, "tables": 10, "rows": 50}

    ver = gdrive_backup.verify_restore(
        day="2026-12-22",
        env=env,
        run_restore=fake_restore,
        run_unpack=lambda _dec, dest: [((dest / f"{n}.sql").write_text("-- ok\n"), n)[1] for n in ("roles", "schema", "data")],
        run_cmd=fake_run,
    )
    assert ver["ok"] is True
    assert len(seen_dirs) == 1
    assert host_dir in seen_dirs[0].parents


def test_backup_hook_records_gdrive_and_swallows_missing_rpc(tmp_path):
    d = tmp_path / "backup"
    d.mkdir()
    data = b"backup-bytes" * 20
    sha = hashlib.sha256(data).hexdigest()
    (d / "2026-12-12.tar.gz").write_bytes(data)
    (d / "2026-12-12.json").write_text(json.dumps({
        "day": "2026-12-12", "ok": True, "bytes": len(data), "sha256": sha, "monthly": False,
        "gdrive": {"ok": True, "encrypted": True, "key": "daily/2026-12-12.tar.gz.age"},
    }))

    calls = []

    class Api:
        def __init__(self, missing=False):
            self.missing = missing

        def store_backup(self, k, b, s):
            calls.append(("store", k))

        def rpc(self, fn, args=None):
            calls.append(("rpc", fn, args))
            if self.missing and fn == "ops_backup_gdrive_note":
                raise RuntimeError("404 function ops_backup_gdrive_note not found")
            return 1

    logs = []
    assert backup_hook.one(Api(missing=False), logs.append, d, "2026-12-12") == "noted_ok"
    assert ("rpc", "ops_backup_gdrive_note", {"p_gdrive": {"ok": True, "encrypted": True, "key": "daily/2026-12-12.tar.gz.age"}}) in calls

    # Also test when ops_backup_gdrive_note isn't migrated yet
    (d / "2026-12-12.tar.gz").write_bytes(data)
    (d / "2026-12-12.json").write_text(json.dumps({
        "day": "2026-12-12", "ok": True, "bytes": len(data), "sha256": sha, "monthly": False,
        "gdrive": {"ok": False, "error": "rate_limit"},
    }))
    assert backup_hook.one(Api(missing=True), logs.append, d, "2026-12-12") == "noted_ok"


def test_gdrive_hook_syncs_and_clears_saved_config_atomically(tmp_path):
    cfg_dir = tmp_path / "gdrive"
    cfg_path = cfg_dir / "config.json"

    class Api:
        def __init__(self, payload):
            self.payload = payload

        def rpc(self, fn, args=None):
            assert fn == "ops_gdrive_backup_server_config"
            return self.payload

    logs = []
    saved_payload = {
        "configured": True,
        "mode": "oauth",
        "age_recipient": OAUTH_ENV["BACKUP_AGE_RECIPIENT"],
        "age_key": OAUTH_ENV["BACKUP_AGE_KEY"],
        "verify_on_backup": True,
        "client_id": "cid-1",
        "client_secret": "csec-1",
        "refresh_token": "rtok-1",
        "folder_id": "fld-1",
    }
    assert gdrive_hook.look(Api(saved_payload), logs.append, where=cfg_dir) is True
    assert cfg_path.is_file()

    # gdrive_backup reads the synced config when pointed at HEC_GDRIVE_CONFIG_FILE
    env_with_file = {"HEC_GDRIVE_CONFIG_FILE": str(cfg_path)}
    assert gdrive_backup.is_configured(env_with_file) is True
    assert gdrive_backup.auth_mode(env_with_file) == "oauth"
    assert gdrive_backup.verify_on_backup(env_with_file) is True

    # Environment variables still override saved config values if explicitly set
    rc_dir = tmp_path / "rc"
    rc_dir.mkdir()
    override_env = {"HEC_GDRIVE_CONFIG_FILE": str(cfg_path), "GDRIVE_FOLDER_ID": "override-folder"}
    _, _, _ = gdrive_backup.write_rclone_config(rc_dir, override_env)
    assert "root_folder_id = override-folder" in (rc_dir / "rclone.conf").read_text()

    # Clearing in Admin UI removes the local config file
    assert gdrive_hook.look(Api({"configured": False, "mode": "off"}), logs.append, where=cfg_dir) is True
    assert not cfg_path.exists()


def test_rclone_config_rejects_newline_injection(tmp_path):
    bad_env = {**OAUTH_ENV, "GDRIVE_FOLDER_ID": "folder123\nmalicious = true"}
    assert gdrive_backup.auth_mode(bad_env) is None
    assert gdrive_backup.is_configured(bad_env) is False
    try:
        gdrive_backup.write_rclone_config(tmp_path, bad_env)
        raise AssertionError("Expected RuntimeError when folder_id contains newline injection")
    except RuntimeError as exc:
        assert "not configured" in str(exc)


def test_backup_hook_picks_up_standalone_gdrive_sync_result(tmp_path):
    d = tmp_path / "backup"
    d.mkdir()
    (d / "gdrive-2026-12-17.json").write_text(json.dumps({
        "day": "2026-12-17",
        "gdrive_only": True,
        "gdrive": {
            "ok": True,
            "configured": True,
            "encrypted": True,
            "mode": "oauth",
            "day": "2026-12-17",
            "key": "daily/2026-12-17.tar.gz.age",
            "cipher_bytes": 21500000,
        },
    }))

    calls = []

    class Api:
        def rpc(self, fn, args=None):
            calls.append((fn, args))
            return 7

    logs = []
    backup_hook.look(Api(), logs.append, where=d)
    assert len(calls) == 1
    assert calls[0][0] == "ops_backup_gdrive_note"
    assert calls[0][1]["p_gdrive"]["ok"] is True
    assert not (d / "gdrive-2026-12-17.json").exists()


def test_db_backup_gdrive_sync_reuses_fresh_local_archive(tmp_path, monkeypatch):
    standby_data = tmp_path / "standby"
    standby_data.mkdir()
    daily = tmp_path / "backups" / "daily"
    daily.mkdir(parents=True)
    hand = tmp_path / "hand"
    hand.mkdir()
    arc = daily / "2026-12-17.tar.gz"
    _make_archive(arc)

    monkeypatch.setattr(db_backup.sb, "DATA", standby_data)
    monkeypatch.setattr(
        gdrive_backup,
        "upload_backup",
        lambda path, day, monthly=False, env=None: {
            "ok": True,
            "configured": True,
            "encrypted": True,
            "day": day,
            "key": f"daily/{day}.tar.gz.age",
            "cipher_bytes": path.stat().st_size,
        },
    )

    no_verify_env = {k: v for k, v in OAUTH_ENV.items() if k != "BACKUP_AGE_KEY"}
    rc = db_backup.gdrive_sync(backups_dir=tmp_path / "backups", hand_dir=hand, env=no_verify_env)
    assert rc == 0
    note = json.loads((hand / "gdrive-2026-12-17.json").read_text())
    assert note["gdrive_only"] is True
    assert note["gdrive"]["ok"] is True
    assert note["gdrive"]["key"] == "daily/2026-12-17.tar.gz.age"
