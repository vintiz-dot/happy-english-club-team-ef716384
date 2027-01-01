"""Tests for copying uploaded Storage files to R2 and counting files without a copy (`standby/storage_backup.py`)."""
from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

STANDBY = Path(__file__).resolve().parents[1] / "standby"
sys.path.insert(0, str(STANDBY))

import storage_backup  # noqa: E402


class FakeCursor:
    def __init__(self, rows):
        self._rows = rows

    def fetchone(self):
        return self._rows[0]

    def fetchall(self):
        return list(self._rows)


class FakeStorageDB:
    """In-memory stand-in for storage.objects, ops_storage_backups, and ops_storage_backup_runs."""

    def __init__(self):
        self.objects: list[dict] = []
        self.backed: dict[tuple[str, str], dict] = {}
        self.runs: list[dict] = []

    def _real_objects(self):
        return [
            o for o in self.objects
            if o.get("name") and not o["name"].endswith("/") and not o["name"].endswith(".emptyFolderPlaceholder")
        ]

    def execute(self, sql: str, params=None):
        if "COUNT_STATUS_SQL" in sql or "'without_copy'" in sql:
            real = self._real_objects()
            copied = []
            unbacked = []
            by_bkt: dict[str, int] = {}
            for o in real:
                b = self.backed.get((o["bucket_id"], o["name"]))
                if b and o["updated_at"] <= b["object_updated_at"]:
                    copied.append(o)
                else:
                    unbacked.append(o)
                    by_bkt[o["bucket_id"]] = by_bkt.get(o["bucket_id"], 0) + 1
            payload = {
                "files": len(real),
                "bytes": sum(o["bytes"] for o in real),
                "copied": len(copied),
                "copied_bytes": sum(o["bytes"] for o in copied),
                "without_copy": len(unbacked),
                "without_copy_bytes": sum(o["bytes"] for o in unbacked),
                "by_bucket": dict(sorted(by_bkt.items())),
            }
            return FakeCursor([(json.dumps(payload),)])

        if "FROM storage.objects o" in sql and "LIMIT %s" in sql:
            limit = params[0]
            pending = []
            for o in sorted(self._real_objects(), key=lambda x: (x["updated_at"], x["bucket_id"], x["name"])):
                b = self.backed.get((o["bucket_id"], o["name"]))
                if b is None or o["updated_at"] > b["object_updated_at"]:
                    pending.append((o["bucket_id"], o["name"], o.get("version"), o["bytes"], o["mimetype"], o["updated_at"]))
            return FakeCursor(pending[:limit])

        if "INSERT INTO public.ops_storage_backups" in sql:
            bkt, name, sz, upd = params
            self.backed[(bkt, name)] = {"bytes": sz, "object_updated_at": upd}
            return FakeCursor([])

        if "INSERT INTO public.ops_storage_backup_runs" in sql:
            copied, b_now, left, skipped, err = params
            self.runs.append({"copied": copied, "bytes": b_now, "left_to_copy": left, "skipped": skipped, "error": err})
            return FakeCursor([])

        raise AssertionError(f"Unhandled SQL: {sql}")


def test_plan_batch_always_includes_first_oversized_file():
    files = [{"name": "big.mp4", "bytes": 150}, {"name": "small.jpg", "bytes": 10}]
    assert [f["name"] for f in storage_backup.plan_batch(files, 100)] == ["big.mp4"]
    files2 = [{"name": "a.jpg", "bytes": 40}, {"name": "b.jpg", "bytes": 50}, {"name": "c.jpg", "bytes": 20}]
    assert [f["name"] for f in storage_backup.plan_batch(files2, 100)] == ["a.jpg", "b.jpg"]


def test_counts_copies_new_and_modified_files_and_skips_placeholders():
    db = FakeStorageDB()
    t0 = datetime(2027, 1, 1, 1, 0, tzinfo=timezone.utc)
    db.objects = [
        {"bucket_id": "student-avatars", "name": "a1.png", "bytes": 120, "mimetype": "image/png", "updated_at": t0},
        {"bucket_id": "homework", "name": "dir/.emptyFolderPlaceholder", "bytes": 0, "mimetype": "text/plain", "updated_at": t0},
        {"bucket_id": "homework", "name": "sub/h1.pdf", "bytes": 500, "mimetype": "application/pdf", "updated_at": t0 + timedelta(minutes=5)},
    ]

    st0 = storage_backup.count_files_without_copy(db)
    assert st0 == {
        "files": 2, "bytes": 620, "copied": 0, "copied_bytes": 0,
        "without_copy": 2, "without_copy_bytes": 620,
        "by_bucket": {"homework": 1, "student-avatars": 1},
    }

    blobs = {
        "student-avatars/a1.png": (b"x" * 120, "image/png"),
        "homework/sub/h1.pdf": (b"y" * 500, "application/pdf"),
    }
    uploaded: dict[str, bytes] = {}
    env = {"HEC_STORAGE_API_URL": "http://127.0.0.1:8000", "SUPABASE_SERVICE_ROLE_KEY": "svc-tok", "HEC_FILES_SERVER_KEY": "s" * 40}

    def fake_get(url, headers, timeout):
        assert headers["Authorization"] == "Bearer svc-tok"
        key = url.split("/object/authenticated/", 1)[1]
        data, ct = blobs[key]
        return 200, data, ct

    def fake_upload(bucket_id, name, data, mime, env=None):
        uploaded[f"storage/{bucket_id}/{name}"] = data
        return {"stored": True}

    # Skip while a lesson is recording
    skipped = storage_backup.sync_once(db, env=env, busy_fn=lambda: True, get_http=fake_get, upload_fn=fake_upload)
    assert skipped["ok"] is True and skipped["copied_now"] == 0 and skipped["without_copy"] == 2
    assert db.runs[-1]["skipped"] is not None

    # Copy all pending files when idle
    res = storage_backup.sync_once(db, env=env, busy_fn=lambda: False, get_http=fake_get, upload_fn=fake_upload)
    assert res["ok"] is True and res["copied_now"] == 2 and res["without_copy"] == 0 and res["copied"] == 2
    assert sorted(uploaded) == ["storage/homework/sub/h1.pdf", "storage/student-avatars/a1.png"]
    assert db.runs[-1] == {"copied": 2, "bytes": 620, "left_to_copy": 0, "skipped": None, "error": None}

    # Updating one existing file increases without_copy back to 1 and re-copies only that file
    db.objects[0]["updated_at"] = t0 + timedelta(hours=1)
    db.objects[0]["bytes"] = 140
    blobs["student-avatars/a1.png"] = (b"z" * 140, "image/png")
    assert storage_backup.count_files_without_copy(db)["without_copy"] == 1
    res2 = storage_backup.sync_once(db, env=env, busy_fn=lambda: False, get_http=fake_get, upload_fn=fake_upload)
    assert res2["ok"] is True and res2["copied_now"] == 1 and res2["without_copy"] == 0


def test_storage_backup_fails_loudly_on_truncated_source_or_upload_failure(tmp_path):
    db = FakeStorageDB()
    t0 = datetime(2027, 1, 1, 2, 0, tzinfo=timezone.utc)
    db.objects = [{"bucket_id": "resources", "name": "doc.pdf", "bytes": 200, "mimetype": "application/pdf", "updated_at": t0}]
    env = {"HEC_STORAGE_API_URL": "http://127.0.0.1:8000", "SUPABASE_SERVICE_ROLE_KEY": "svc-tok"}

    # Truncated payload from Storage API -> fails loudly and keeps without_copy == 1
    bad = storage_backup.sync_once(
        db, env=env,
        get_http=lambda url, h, t: (200, b"short", "application/pdf"),
        upload_fn=lambda *a, **k: {"stored": True},
    )
    assert bad["ok"] is False and bad["without_copy"] == 1 and "size mismatch" in bad["error"]
    assert db.runs[-1]["error"] is not None

    # Traversal paths on disk fallback are rejected
    root = tmp_path / "storage"
    root.mkdir()
    outside = tmp_path / "secret.txt"
    outside.write_text("no")
    assert storage_backup._safe_disk_path(root, "resources", "../secret.txt", None) is None
