"""The lesson monitor sends the nightly backup this server made to Cloudflare and writes it down (backup_hook.py)."""
from __future__ import annotations

import hashlib
import json
import os

import backup_hook
import supa

DAY = "2026-12-11"
DATA = b"x" * 5000
SHA = hashlib.sha256(DATA).hexdigest()


class FakeApi:
    def __init__(self, store_fail=None, note_fail=None):
        self.stored, self.notes = [], []
        self.store_fail, self.note_fail = store_fail, note_fail

    def store_backup(self, key, data, sha):
        if self.store_fail:
            raise self.store_fail
        self.stored.append((key, len(data), sha))
        return {"stored": True}

    def rpc(self, fn, args=None):
        if self.note_fail:
            raise self.note_fail
        assert fn == "ops_backup_note"
        self.notes.append(args)
        return 1


def hand(d, day=DAY, **info):
    d.mkdir(exist_ok=True)
    if info.get("ok", True) and "no_file" not in info:
        (d / f"{day}.tar.gz").write_bytes(DATA)
    info.pop("no_file", None)
    body = {"day": day, "ok": True, "bytes": len(DATA), "sha256": SHA, "monthly": False}
    body.update(info)
    (d / f"{day}.json").write_text(json.dumps(body))


def logs():
    out = []
    return out, out.append


def test_a_good_night_is_sent_then_written_down_then_cleared(tmp_path):
    d = tmp_path / "backup"
    hand(d)
    api = FakeApi()
    said, log = logs()
    backup_hook.look(api, log, d)
    assert api.stored == [(f"daily/{DAY}.tar.gz", len(DATA), SHA)]
    assert api.notes == [{"p_ok": True, "p_bytes": len(DATA), "p_key": f"daily/{DAY}.tar.gz", "p_error": None}]
    assert list(d.iterdir()) == []
    assert any("stored in Cloudflare" in s for s in said)


def test_the_first_of_the_month_also_goes_to_monthly(tmp_path):
    d = tmp_path / "backup"
    hand(d, day="2027-01-01", monthly=True)
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert [k for k, _, _ in api.stored] == ["daily/2027-01-01.tar.gz", "monthly/2027-01.tar.gz"]
    assert api.notes[0]["p_key"] == "daily/2027-01-01.tar.gz"


def test_a_failed_night_is_written_down_with_its_reason(tmp_path):
    d = tmp_path / "backup"
    hand(d, ok=False, error="Could not read the data: timeout (tried 3 times)")
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.stored == []
    assert api.notes == [{"p_ok": False, "p_bytes": None, "p_key": None,
                          "p_error": "Could not read the data: timeout (tried 3 times)"}]
    assert list(d.iterdir()) == []


def test_cloudflare_not_answering_keeps_it_for_the_next_look(tmp_path):
    d = tmp_path / "backup"
    hand(d)
    api = FakeApi(store_fail=supa.ApiError(503, "busy"))
    backup_hook.look(api, lambda m: None, d)
    assert api.notes == [] and (d / f"{DAY}.tar.gz").exists() and (d / f"{DAY}.json").exists()
    api.store_fail = None
    backup_hook.look(api, lambda m: None, d)
    assert len(api.stored) == 1 and api.notes[0]["p_ok"] is True
    assert list(d.iterdir()) == []


def test_after_twelve_hours_unsent_the_night_is_written_down_as_failed(tmp_path):
    d = tmp_path / "backup"
    hand(d)
    old = (d / f"{DAY}.json").stat().st_mtime
    api = FakeApi(store_fail=supa.ApiError(403, "Only the lesson server stores backups"))
    backup_hook.look(api, lambda m: None, d, now=lambda: old + backup_hook.GIVE_UP_S + 1)
    assert api.notes[0]["p_ok"] is False
    assert "Only the lesson server stores backups" in api.notes[0]["p_error"]
    assert "A copy stays on the server" in api.notes[0]["p_error"]
    assert list(d.iterdir()) == []


def test_sent_but_not_written_down_is_not_sent_again(tmp_path):
    d = tmp_path / "backup"
    hand(d)
    api = FakeApi(note_fail=supa.ApiError(503, "database restarting"))
    backup_hook.look(api, lambda m: None, d)
    assert len(api.stored) == 1 and (d / f"{DAY}.stored").exists() and not (d / f"{DAY}.tar.gz").exists()
    api.note_fail = None
    backup_hook.look(api, lambda m: None, d)
    assert len(api.stored) == 1, "not sent twice"
    assert api.notes[0]["p_ok"] is True
    assert list(d.iterdir()) == []


def test_a_damaged_file_is_never_sent(tmp_path):
    d = tmp_path / "backup"
    hand(d, sha256="0" * 64)
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.stored == []
    assert api.notes[0]["p_ok"] is False and "damaged" in api.notes[0]["p_error"]


def test_links_and_strange_names_are_left_alone(tmp_path):
    d = tmp_path / "backup"
    d.mkdir()
    secret = tmp_path / "secret.json"
    secret.write_text(json.dumps({"ok": False, "error": "x"}))
    os.symlink(secret, d / f"{DAY}.json")
    (d / "notes.json").write_text("{}")
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.notes == [] and api.stored == []
    assert secret.exists()


def test_no_folder_on_the_laptop_does_nothing(tmp_path):
    api = FakeApi()
    backup_hook.look(api, lambda m: None, tmp_path / "missing")
    assert api.notes == []


def test_errors_never_reach_the_lesson_work(tmp_path):
    d = tmp_path / "backup"
    hand(d, ok=False, error="x")
    said, log = logs()
    backup_hook.look(FakeApi(note_fail=RuntimeError("boom")), log, d)
    assert (d / f"{DAY}.json").exists(), "kept for the next look"


def test_store_backup_puts_the_file_to_the_worker_with_its_checksum(monkeypatch):
    calls = []

    def transport(method, url, headers, body, timeout=120):
        calls.append((method, url, headers, body, timeout))
        return 200, json.dumps({"stored": True, "size": len(body)}).encode()

    s = supa.Session("https://x.supabase.co", "pub", transport=transport)
    s._token, s._exp = "tok", 9e18
    monkeypatch.setenv("HEC_FILES_URL", "https://files.example")
    out = supa.Api(s).store_backup("daily/2026-12-11.tar.gz", DATA, SHA)
    assert out["stored"] is True
    method, url, headers, body, timeout = calls[0]
    assert method == "PUT" and url == f"https://files.example/v1/backup?key=daily/2026-12-11.tar.gz&sha256={SHA}"
    assert headers["Authorization"] == "Bearer tok" and headers["Content-Length"] == str(len(DATA))
    assert body == DATA and timeout == 600
