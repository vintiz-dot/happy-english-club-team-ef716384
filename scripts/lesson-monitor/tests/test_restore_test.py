"""The nightly restore test (standby/restore_test.py) and how its result reaches Fix it (backup_hook.py), 11 Dec 2026.
The container part is proven by hand against real supabase/postgres containers (see docs/BACKUPS.md); here: the
comparison, which decides what the owner is told, and the hand-over."""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "standby"))
import restore_test  # noqa: E402
import backup_hook  # noqa: E402


def fp(**over):
    base = {
        "tables": {"public.students": [95, "123", "c1"], "auth.users": [75, "9", "c2"], "cron.job": [7, "5", "c3"]},
        "functions": [400, "f"], "policies": [534, "p"], "triggers": 60, "views": 12, "indexes": 700,
        "constraints": {"p": 218, "f": 300}, "enums": 20, "cron_jobs": [7, "j"], "roles": ["hec_app"],
        "sequences": {"s1": 10},
    }
    base.update(over)
    return base


def test_the_same_database_passes():
    r = restore_test.compare(fp(), fp())
    assert r["ok"] and r["problems"] == []
    assert r["tables"] == 3 and r["rows"] == 177 and r["auth_users"] == 75


def test_a_missing_row_a_missing_table_and_changed_rows_are_all_named():
    restored = fp(tables={"public.students": [94, "123", "c1"], "auth.users": [75, "8", "c2"]})
    r = restore_test.compare(fp(), restored)
    assert not r["ok"]
    words = " ".join(r["problems"])
    assert "cron.job" in words and "public.students 94 of 95" in words and "auth.users" in words


def test_lost_functions_rules_jobs_or_roles_fail():
    for k, v in (("functions", [399, "x"]), ("policies", [533, "x"]), ("cron_jobs", [0, "x"]), ("triggers", 59)):
        assert not restore_test.compare(fp(), fp(**{k: v}))["ok"], k
    assert not restore_test.compare(fp(), fp(roles=[]))["ok"]


def test_extra_columns_on_the_image_and_moved_sequences_only_warn():
    r = restore_test.compare(fp(), fp(tables={"public.students": [95, "zz", "other"], "auth.users": [75, "9", "c2"],
                                              "cron.job": [7, "5", "c3"]}, sequences={"s1": 3}))
    assert r["ok"]
    assert r["columns_differ"] == ["public.students"] and r["sequences_behind"] == ["s1"]


class Api:
    def __init__(self, five_missing=False):
        self.notes, self.five_missing = [], five_missing

    def store_backup(self, key, data, sha):
        return {"stored": True}

    def rpc(self, fn, args=None):
        if self.five_missing and "p_restore" in args:
            raise RuntimeError("Could not find the function public.ops_backup_note(p_bytes, p_error, p_key, p_ok, p_restore)")
        self.notes.append(args)
        return 1


def _hand(d: Path, restore):
    data = b"y" * 3000
    d.mkdir()
    (d / "2026-12-12.tar.gz").write_bytes(data)
    (d / "2026-12-12.json").write_text(json.dumps({"day": "2026-12-12", "ok": True, "bytes": len(data),
                                                    "sha256": hashlib.sha256(data).hexdigest(), "restore": restore}))


def test_the_result_goes_with_the_nights_note(tmp_path):
    api = Api()
    _hand(tmp_path / "backup", {"ok": True, "tables": 231})
    backup_hook.look(api, lambda s: None, tmp_path / "backup")
    assert api.notes[0]["p_restore"] == {"ok": True, "tables": 231}


def test_a_database_without_the_new_note_still_gets_the_backup_written_down(tmp_path):
    api = Api(five_missing=True)
    _hand(tmp_path / "backup", {"ok": True})
    backup_hook.look(api, lambda s: None, tmp_path / "backup")
    assert len(api.notes) == 1 and "p_restore" not in api.notes[0] and api.notes[0]["p_ok"] is True
