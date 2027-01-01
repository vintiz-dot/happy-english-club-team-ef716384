"""Tests for encrypted hourly R2 backups, R2 storage file transport, and R2 10 GB free-tier retention budget."""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from pathlib import Path

import pytest

STANDBY = Path(__file__).resolve().parents[1] / "standby"
sys.path.insert(0, str(STANDBY))

import r2_offsite  # noqa: E402

AGE_REC = "age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p"
S3_ENV = {
    "BACKUP_AGE_RECIPIENT": AGE_REC,
    "R2_ACCOUNT_ID": "a" * 32,
    "R2_ACCESS_KEY_ID": "ak_test_123",
    "R2_SECRET_ACCESS_KEY": "sk_test_456",
    "R2_BACKUP_BUCKET": "hec-backups",
}


def test_r2_10gb_free_tier_budget_holds_today_and_at_2x_growth():
    now_budget = r2_offsite.r2_budget_summary()
    assert now_budget["within_free_tier"] is True
    assert now_budget["free_limit_gb"] == 10.0
    assert now_budget["hec_backups"]["subtotal_steady_gb"] == pytest.approx(2.078, abs=0.01)
    assert now_budget["account_total_peak_gb"] < 10.0
    assert now_budget["headroom_gb"] > 3.5

    # Even at 2x DB size (45 MB compressed) and 1.0 GB storage files + 4.5 GB live files (with S3 48-copy prune):
    double_budget = r2_offsite.r2_budget_summary(
        archive_mb=45.0, hourly_lifecycle_lag=0, storage_files_gb=1.0, hec_files_gb=4.5,
    )
    assert double_budget["within_free_tier"] is True
    assert double_budget["account_total_peak_gb"] == pytest.approx(8.83, abs=0.01)

    # An unbounded retention (e.g. 365 hourly copies at 45 MB) is flagged as exceeding the 10 GB free tier:
    over = r2_offsite.r2_budget_summary(hourly_keep=365, archive_mb=45.0)
    assert over["within_free_tier"] is False


def test_s3_hourly_encrypts_uploads_manifest_and_prunes_past_48_copies(tmp_path):
    arc = tmp_path / "2027-01-03T05.tar.gz"
    plain = b"snapshot-bytes-" * 100
    arc.write_bytes(plain)
    plain_sha = hashlib.sha256(plain).hexdigest()

    remote: dict[str, bytes] = {}
    deleted: list[str] = []
    # Seed 48 existing remote hourly copies so uploading the 49th prunes the oldest 1
    for i in range(48):
        st = f"2027-01-{(i // 24) + 1:02d}T{i % 24:02d}"
        remote[f"hourly/{st}.tar.gz.age"] = b"old"
        remote[f"hourly/{st}.manifest.json"] = b"{}"

    def fake_run(cmd, capture_output=True, text=True, timeout=60):
        if cmd[0] == "age":
            out_p = Path(cmd[cmd.index("-o") + 1])
            src_p = Path(cmd[-1])
            out_p.write_bytes(b"AGE:" + src_p.read_bytes())
            return subprocess.CompletedProcess(cmd, 0, "", "")
        if cmd[0] == "rclone":
            conf = Path(cmd[cmd.index("--config") + 1]).read_text()
            assert "provider = Cloudflare" in conf and "ak_test_123" in conf
            sub = [a for a in cmd[1:] if not a.startswith("--") and not a.endswith(".conf")]
            op = sub[0]
            if op == "copyto":
                dst_key = sub[2].split("hec-backups/", 1)[1]
                remote[dst_key] = Path(sub[1]).read_bytes()
                return subprocess.CompletedProcess(cmd, 0, "", "")
            if op == "lsjson":
                listing = [{"Name": Path(k).name} for k in remote if k.startswith("hourly/")]
                return subprocess.CompletedProcess(cmd, 0, json.dumps(listing), "")
            if op == "deletefile":
                del_key = sub[1].split("hec-backups/", 1)[1]
                deleted.append(del_key)
                remote.pop(del_key, None)
                return subprocess.CompletedProcess(cmd, 0, "", "")
        raise AssertionError(f"Unexpected command: {cmd}")

    res = r2_offsite.upload_hourly_encrypted(arc, "2027-01-03T05", keep_remote=48, env=S3_ENV, run_cmd=fake_run)
    assert res["ok"] is True and res["transport"] == "s3" and res["encrypted"] is True
    assert res["plain_sha256"] == plain_sha
    assert res["pruned_count"] == 1
    assert "hourly/2027-01-01T00.tar.gz.age" in deleted
    assert "hourly/2027-01-01T00.manifest.json" in deleted
    assert remote["hourly/2027-01-03T05.tar.gz.age"] == b"AGE:" + plain


def test_rclone_config_blocks_newline_injection(tmp_path):
    bad = {**S3_ENV, "R2_ACCESS_KEY_ID": "key\nevil = 1"}
    assert r2_offsite.transport_mode(bad) is None
    with pytest.raises(RuntimeError):
        r2_offsite.write_r2_rclone_config(tmp_path, bad)


def test_worker_upload_fails_loudly_on_http_error(tmp_path):
    arc = tmp_path / "2027-01-03T06.tar.gz"
    arc.write_bytes(b"abc")
    w_env = {
        "BACKUP_AGE_RECIPIENT": AGE_REC,
        "HEC_FILES_URL": "https://files.example",
        "HEC_FILES_SERVER_KEY": "k" * 40,
    }

    def fake_age(cmd, capture_output=True, text=True, timeout=60):
        Path(cmd[cmd.index("-o") + 1]).write_bytes(b"AGE:" + Path(cmd[-1]).read_bytes())
        return subprocess.CompletedProcess(cmd, 0, "", "")

    res = r2_offsite.upload_hourly_encrypted(
        arc, "2027-01-03T06", env=w_env, run_cmd=fake_age,
        http_fn=lambda *a: (503, b'{"error":"Could not ask the database"}'),
    )
    assert res["ok"] is False and "HTTP 503" in res["error"]
