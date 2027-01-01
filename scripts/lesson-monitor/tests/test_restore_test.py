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


def grants_fp():
    return {
        "schemas": {
            "public": {
                "owner": "pg_database_owner",
                "raw_acl": ["PUBLIC:USAGE", "anon:USAGE", "authenticated:USAGE", "service_role:USAGE"],
                "anon_usage": True, "anon_create": False,
                "auth_usage": True, "auth_create": False,
                "svc_usage": True, "svc_create": False,
            },
            "storage": {
                "owner": "supabase_admin",
                "raw_acl": ["anon:USAGE", "authenticated:USAGE", "service_role:USAGE"],
                "anon_usage": True, "anon_create": False,
                "auth_usage": True, "auth_create": False,
                "svc_usage": True, "svc_create": False,
            },
        },
        "functions": {
            "public.ops_backup_can_store()": {
                "prokind": "f",
                "owner": "postgres",
                "secdef": True,
                "proconfig": ["search_path=public"],
                "public_exec": False,
                "anon_exec": False,
                "auth_exec": True,
                "svc_exec": True,
                "raw_acl": ["authenticated:EXECUTE", "service_role:EXECUTE"],
            },
            "public.website_classes()": {
                "prokind": "f",
                "owner": "postgres",
                "secdef": True,
                "proconfig": ["search_path=public"],
                "public_exec": True,
                "anon_exec": True,
                "auth_exec": True,
                "svc_exec": True,
                "raw_acl": ["PUBLIC:EXECUTE", "anon:EXECUTE", "authenticated:EXECUTE", "service_role:EXECUTE"],
            },
        },
        "relations": {
            "public.students": {
                "relkind": "r",
                "owner": "postgres",
                "rls": True,
                "force_rls": False,
                "reloptions": [],
                "anon": ["", "", "", "", "", "", ""],
                "authenticated": ["S", "I", "U", "D", "", "", ""],
                "service_role": ["S", "I", "U", "D", "T", "R", "G"],
                "raw_acl": ["authenticated:DELETE", "authenticated:INSERT", "authenticated:SELECT", "authenticated:UPDATE",
                            "service_role:DELETE", "service_role:INSERT", "service_role:REFERENCES",
                            "service_role:SELECT", "service_role:TRIGGER", "service_role:TRUNCATE", "service_role:UPDATE"],
            },
            "public.active_classes_v": {
                "relkind": "v",
                "owner": "postgres",
                "rls": False,
                "force_rls": False,
                "reloptions": [],
                "anon": ["", "", "", "", "", "", ""],
                "authenticated": ["S", "", "", "", "", "", ""],
                "service_role": ["S", "I", "U", "D", "T", "R", "G"],
                "raw_acl": ["authenticated:SELECT"],
            },
        },
        "sequences": {
            "public.ops_backups_id_seq": {
                "owner": "postgres",
                "anon": ["", "", ""],
                "authenticated": ["", "", ""],
                "service_role": ["U", "S", "W"],
                "raw_acl": ["service_role:SELECT", "service_role:UPDATE", "service_role:USAGE"],
            },
        },
        "columns": {
            "public.users.email": {
                "raw_acl": ["authenticated:SELECT"],
                "anon": ["", "", "", ""],
                "authenticated": ["S", "", "", ""],
                "service_role": ["S", "I", "U", "R"],
            },
        },
        "types": {
            "public.app_role": {
                "typtype": "e",
                "owner": "postgres",
                "anon_usage": True,
                "auth_usage": True,
                "svc_usage": True,
                "raw_acl": ["PUBLIC:USAGE"],
            },
        },
        "default_acl": {
            "postgres:public:f": [
                "anon:EXECUTE/by:postgres",
                "authenticated:EXECUTE/by:postgres",
                "postgres:EXECUTE/by:postgres",
                "service_role:EXECUTE/by:postgres",
            ],
            "supabase_admin:public:r": [
                "anon:SELECT/by:supabase_admin",
                "authenticated:SELECT/by:supabase_admin",
                "postgres:SELECT/by:supabase_admin",
                "service_role:SELECT/by:supabase_admin",
            ],
        },
    }


def fp(**over):
    base = {
        "v": 3,
        "tables": {"public.students": [95, "123", "c1"], "auth.users": [75, "9", "c2"], "cron.job": [7, "5", "c3"]},
        "functions": [400, "f"], "policies": [534, "p"], "triggers": 60, "views": 12, "indexes": 700,
        "constraints": {"p": 218, "f": 300}, "enums": 20, "cron_jobs": [7, "j"], "roles": ["hec_app"],
        "sequences": {"s1": 10},
        "grants": json.loads(json.dumps(grants_fp())),
    }
    base.update(over)
    return base


def test_the_same_database_passes():
    r = restore_test.compare(fp(), fp())
    assert r["ok"] and r["problems"] == [] and r["grants_compared"] is True
    assert r["tables"] == 3 and r["rows"] == 177 and r["auth_users"] == 75
    assert r["objects"]["default_acl"] == 2


def test_old_fingerprints_without_grants_stay_readable():
    old_main = fp()
    old_main.pop("grants")
    old_main["v"] = 2
    r_against_new = restore_test.compare(old_main, fp())
    assert r_against_new["ok"] and r_against_new["problems"] == [] and r_against_new["grants_compared"] is False
    r_against_old = restore_test.compare(old_main, json.loads(json.dumps(old_main)))
    assert r_against_old["ok"] and r_against_old["problems"] == [] and r_against_old["grants_compared"] is False


def test_a_new_fingerprint_fails_if_restored_copy_lacks_grants():
    restored_without_grants = fp()
    restored_without_grants.pop("grants")
    r = restore_test.compare(fp(), restored_without_grants)
    assert not r["ok"] and r["grants_compared"] is False
    assert any("grants and default privileges are missing" in p for p in r["problems"])


def test_one_extra_grant_on_any_kind_or_owner_change_fails():
    # 1. One extra EXECUTE grant on a function (e.g. anon granted EXECUTE)
    extra_fn = fp()
    extra_fn["grants"]["functions"]["public.ops_backup_can_store()"]["anon_exec"] = True
    extra_fn["grants"]["functions"]["public.ops_backup_can_store()"]["raw_acl"].insert(0, "anon:EXECUTE")
    r_fn = restore_test.compare(fp(), extra_fn)
    assert not r_fn["ok"] and "public.ops_backup_can_store()" in " ".join(r_fn["problems"])

    # 2. One extra SELECT grant on a table or view
    extra_rel = fp()
    extra_rel["grants"]["relations"]["public.students"]["anon"][0] = "S"
    extra_rel["grants"]["relations"]["public.students"]["raw_acl"].insert(0, "anon:SELECT")
    r_rel = restore_test.compare(fp(), extra_rel)
    assert not r_rel["ok"] and "public.students" in " ".join(r_rel["problems"])

    extra_view = fp()
    extra_view["grants"]["relations"]["public.active_classes_v"]["raw_acl"].insert(0, "PUBLIC:SELECT")
    r_view = restore_test.compare(fp(), extra_view)
    assert not r_view["ok"] and "public.active_classes_v" in " ".join(r_view["problems"])

    # 3. One extra grant on a sequence
    extra_seq = fp()
    extra_seq["grants"]["sequences"]["public.ops_backups_id_seq"]["authenticated"][0] = "U"
    r_seq = restore_test.compare(fp(), extra_seq)
    assert not r_seq["ok"] and "public.ops_backups_id_seq" in " ".join(r_seq["problems"])

    # 4. One extra column grant (on a previously ungranted column)
    extra_col = fp()
    extra_col["grants"]["columns"]["public.students.full_name"] = {
        "raw_acl": ["anon:SELECT"],
        "anon": ["S", "", "", ""],
        "authenticated": ["S", "", "", ""],
        "service_role": ["S", "I", "U", "R"],
    }
    r_col = restore_test.compare(fp(), extra_col)
    assert not r_col["ok"] and "public.students.full_name" in " ".join(r_col["problems"])

    # 5. One extra schema privilege
    extra_schema = fp()
    extra_schema["grants"]["schemas"]["public"]["anon_create"] = True
    r_schema = restore_test.compare(fp(), extra_schema)
    assert not r_schema["ok"] and "public" in " ".join(r_schema["problems"])

    # 6. Changed owner on an object
    wrong_owner = fp()
    wrong_owner["grants"]["relations"]["public.students"]["owner"] = "supabase_admin"
    r_owner = restore_test.compare(fp(), wrong_owner)
    assert not r_owner["ok"] and "public.students" in " ".join(r_owner["problems"])

    # 7. One extra default privilege
    extra_defacl = fp()
    extra_defacl["grants"]["default_acl"]["supabase_admin:storage:f"] = ["anon:EXECUTE/by:supabase_admin"]
    r_defacl = restore_test.compare(fp(), extra_defacl)
    assert not r_defacl["ok"] and "supabase_admin:storage:f" in " ".join(r_defacl["problems"])


def test_restore_steps_clear_target_default_privileges_before_schema_and_restore_source_after(tmp_path):
    for name in ("roles.sql", "authstorage.sql", "schema.sql", "data.sql", "authstorage_changes.sql", "cron.sql"):
        (tmp_path / name).write_text("-- ok\n")
    steps = restore_test.steps_for(tmp_path)
    clear_cmd = "@" + restore_test.PRE_RESTORE_CLEAR_DEFAULT_ACL_SQL
    post_cmd = "@" + restore_test.POST_RESTORE_DEFAULT_ACL_SQL

    idx_roles = steps.index("/restore/roles.sql")
    idx_authstorage = steps.index("/restore/authstorage.sql")
    idx_schema = steps.index("/restore/schema.sql")
    idx_changes = steps.index("/restore/authstorage_changes.sql")
    idx_post = steps.index(post_cmd)
    idx_cron = steps.index("/restore/cron.sql")

    assert idx_roles < idx_authstorage < idx_schema < idx_changes < idx_post < idx_cron
    assert steps[idx_authstorage - 1] == clear_cmd
    assert steps[idx_schema - 1] == clear_cmd
    assert steps[idx_post - 1] == clear_cmd

    # When an archive carries its own default_acl.sql dump, use that instead of the fallback block.
    (tmp_path / "default_acl.sql").write_text("-- default acls\n")
    (tmp_path / "supabase_migrations.sql").write_text("-- migrations\n")
    steps_with_dump = restore_test.steps_for(tmp_path)
    assert post_cmd not in steps_with_dump
    idx_migs = steps_with_dump.index("/restore/supabase_migrations.sql")
    idx_defacl = steps_with_dump.index("/restore/default_acl.sql")
    assert idx_authstorage < idx_migs < steps_with_dump.index("/restore/schema.sql")
    assert steps_with_dump[idx_migs - 1] == clear_cmd
    assert idx_changes < idx_defacl < steps_with_dump.index("/restore/cron.sql")
    assert steps_with_dump[idx_defacl - 1] == clear_cmd


def test_supabase_migrations_compared_when_recorded():
    with_migs = fp(supabase_migrations=[412, "hash_a"])
    assert restore_test.compare(with_migs, fp(supabase_migrations=[412, "hash_a"]))["ok"]
    r_diff = restore_test.compare(with_migs, fp(supabase_migrations=[411, "hash_b"]))
    assert not r_diff["ok"] and "migration history rows differ" in " ".join(r_diff["problems"])
    r_missing = restore_test.compare(with_migs, fp())
    assert not r_missing["ok"] and "migration history rows differ" in " ".join(r_missing["problems"])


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
