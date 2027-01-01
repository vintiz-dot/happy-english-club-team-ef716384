"""Our own server's set-up: keys, scheduled jobs and the order of a restore."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

OWN = Path(__file__).resolve().parents[2] / "own-server"
if not OWN.exists():
    pytest.skip("only in the repository", allow_module_level=True)
sys.path.insert(0, str(OWN))
import own_server_switch as switch  # noqa: E402
import setup_hec_supabase as hec  # noqa: E402


@pytest.fixture(autouse=True)
def folder(tmp_path, monkeypatch):
    for name, file in (("ETC", ""), ("STATE", "state.json"), ("VAULT_ENV", "vault.env")):
        monkeypatch.setattr(hec, name, tmp_path / file if file else tmp_path)
    return tmp_path


def test_messages_to_families_need_their_own_yes():
    was = ["zalo-bot", "parent-push", "stars-sync", "storage-backup"]
    here = ["zalo-bot", "parent-push", "stars-sync", "new-job"]
    assert switch.plan(was, here, False, True) == []
    assert switch.plan(was, here, True, False) == ["stars-sync"]
    assert switch.plan(was, here, True, True) == ["parent-push", "stars-sync", "zalo-bot"]


def test_everything_is_off_until_switched_on(folder):
    assert hec.read_state() == {"cron": False, "outbound": False}
    hec.STATE.write_text("not json")
    assert hec.read_state() == {"cron": False, "outbound": False}


def test_keys_from_the_vault_replace_the_rehearsal_keys(folder):
    first = hec.load_or_create_keys()
    secret = "s" * 40
    anon, service = (hec.mint_jwt(secret, {"role": r}) for r in ("anon", "service_role"))
    hec.VAULT_ENV.write_text(f"SUPABASE_JWT_SECRET={secret}\nSUPABASE_ANON_KEY={anon}\nSUPABASE_SERVICE_ROLE_KEY={service}\n")
    after = hec.load_or_create_keys()
    assert (after["jwt_secret"], after["anon_key"], after["service_role_key"]) == (secret, anon, service)
    assert after["db_password"] == first["db_password"] and after["gate"] == first["gate"]
    hec.VAULT_ENV.write_text(f"SUPABASE_JWT_SECRET=other\nSUPABASE_ANON_KEY={anon}\nSUPABASE_SERVICE_ROLE_KEY={service}\n")
    with pytest.raises(RuntimeError, match="not signed"):
        hec.load_or_create_keys()


def test_jobs_call_this_server_with_the_key_of_the_same_role():
    keys = {"anon_key": "ANON", "service_role_key": "SERVICE"}
    tok = {r: hec.mint_jwt("old", {"role": r}) for r in ("anon", "service_role")}
    out = hec.rewrite_cron(f"u https://abc.supabase.co/functions/v1/x a {tok['anon']} s {tok['service_role']}", keys)
    assert out == "u http://hec-supa-gateway:8000/functions/v1/x a ANON s SERVICE"


def test_the_restore_clears_the_images_own_privileges_before_the_schema(tmp_path):
    for f in ("roles.sql", "authstorage.sql", "schema.sql", "data.sql", "cron.sql"):
        (tmp_path / f).write_text("")
    steps = hec.restore_test.steps_for(tmp_path)
    clear = "@" + hec.restore_test.PRE_RESTORE_CLEAR_DEFAULT_ACL_SQL
    assert steps[steps.index("/restore/schema.sql") - 1] == clear
    assert json.dumps(steps).index("/restore/data.sql") < json.dumps(steps).index("/restore/cron.sql")


def test_the_vaults_keys_become_one_line_each_or_nothing_changes():
    import vault_sync
    need = [{"key": n, "value": "v" + str(i)} for i, n in enumerate(vault_sync.NEEDED)]
    text = vault_sync.as_env(need + [{"key": "GOOGLE_CREDENTIALS", "value": '{\n "a": "b"\n}'}])
    assert 'GOOGLE_CREDENTIALS={"a":"b"}\n' in text
    for bad, why in (([], "missing"), (need + [{"key": "A B", "value": "x"}], "cannot be used"),
                     (need + [{"key": "X", "value": "l1\nl2"}], "several lines"),
                     (need + [{"key": vault_sync.NEEDED[0], "value": "other"}], "twice")):
        with pytest.raises(vault_sync.Stop, match=why):
            vault_sync.as_env(bad)


def test_a_refused_token_changes_nothing_and_shows_no_value(folder, monkeypatch, capsys):
    import io

    import vault_sync
    hec.VAULT_ENV.write_text("KEEP=1\n")
    monkeypatch.setattr(vault_sync, "ask", lambda *a: (_ for _ in ()).throw(ValueError("secret-token")))
    monkeypatch.setattr("sys.stdin", io.StringIO("secret-token\n"))
    assert vault_sync.main(["--token"]) == 1
    assert "secret-token" not in capsys.readouterr().out
    assert hec.VAULT_ENV.read_text() == "KEEP=1\n" and not (folder / "bws-token").exists()
