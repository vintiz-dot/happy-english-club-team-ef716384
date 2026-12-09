"""The lesson server's buttons in Admin > Control center (control.py and server/control.sh, 9 Dec 2026)."""
from __future__ import annotations

import getpass
import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

import control

RID = "0123abcd-0000-4000-8000-00000000c0de"
SERVER_DIR = Path(__file__).resolve().parent.parent / "server"


class FakeApi:
    def __init__(self, answers=None, fail=None):
        self.calls, self.answers, self.fail = [], answers or {}, fail

    def rpc(self, fn, args=None):
        self.calls.append((fn, args))
        if self.fail:
            raise self.fail
        return self.answers.get(fn)


@pytest.fixture
def here(tmp_path, monkeypatch):
    """A control folder, and the helper 'installed' (its path unit is a file)."""
    unit = tmp_path / "hec-monitor-control.path"
    unit.write_text("[Path]\n")
    monkeypatch.setattr(control, "UNIT", unit)
    d = tmp_path / "control"
    d.mkdir()
    return d


# --- the monitor's side -----------------------------------------------------------------------------------------

def test_ready_only_where_the_helper_is_installed(tmp_path):
    unit, where = tmp_path / "hec-monitor-control.path", tmp_path / "control"
    assert control.ready(unit, where) is False
    unit.write_text("[Path]\n")
    assert control.ready(unit, where) is False
    where.mkdir()
    assert control.ready(unit, where) is True


def test_take_answers_the_ask_or_none_and_never_raises():
    ask = {"id": RID, "command": "restart_backup"}
    assert control.take(FakeApi({"ops_server_command_take": ask}), print) == (RID, "restart_backup")
    assert control.take(FakeApi({"ops_server_command_take": None}), print) is None
    assert control.take(FakeApi({"ops_server_command_take": {"id": "x; rm -rf /", "command": "reboot"}}), print) is None
    assert control.take(FakeApi({"ops_server_command_take": "not an object"}), print) is None
    logs = []
    assert control.take(FakeApi(fail=RuntimeError("no such function")), logs.append) is None
    assert control.take(FakeApi(fail=RuntimeError("no such function")), logs.append) is None
    assert len([m for m in logs if "not asked" in m]) == 1


def test_a_command_this_code_does_not_know_is_answered_as_failed_not_handed_on():
    api = FakeApi({"ops_server_command_take": {"id": RID, "command": "format_disk"}})
    assert control.take(api, print) is None
    assert api.calls[-1] == ("ops_server_command_done", {"p_id": RID, "p_ok": False, "p_note": "unknown_command"})


def test_look_hands_the_ask_to_the_helper_as_one_line(here):
    api = FakeApi({"ops_server_command_take": {"id": RID, "command": "fresh_copy"}})
    control.look(api, lambda m: None, where=here)
    assert (here / "request").read_text() == f"{RID} fresh_copy\n"
    assert [c[0] for c in api.calls] == ["ops_server_command_take"]
    assert not (here / ".request.tmp").exists()


def test_look_takes_nothing_while_the_helper_still_has_a_request(here):
    (here / "request").write_text(f"{RID} reboot\n")
    api = FakeApi({"ops_server_command_take": {"id": "1" * 8 + RID[8:], "command": "restart_monitor"}})
    control.look(api, lambda m: None, where=here)
    assert api.calls == []
    assert (here / "request").read_text() == f"{RID} reboot\n"


def test_a_request_the_helper_never_took_is_taken_back_and_answered(here):
    (here / "request").write_text(f"{RID} restart_backup\n")
    old = (here / "request").stat().st_mtime
    api = FakeApi({"ops_server_command_take": None})
    control.look(api, lambda m: None, where=here, now=lambda: old + control.HELPER_WAIT_S + 1)
    assert not (here / "request").exists()
    assert api.calls == [("ops_server_command_done", {"p_id": RID, "p_ok": False, "p_note": "helper_missing"}),
                         ("ops_server_command_take", {"p_server": "lesson-monitor"})]


def test_report_sends_the_helpers_result_once_and_keeps_it_when_the_line_drops(here):
    f = here / "result.json"
    f.write_text(json.dumps({"request": RID, "ok": True, "note": "restarted", "command": "restart_monitor"}))
    assert control.report(FakeApi(fail=ConnectionError("down")), lambda m: None, here) is False
    assert f.exists()
    api = FakeApi()
    assert control.report(api, lambda m: None, here) is True
    assert api.calls == [("ops_server_command_done", {"p_id": RID, "p_ok": True, "p_note": "restarted"})]
    assert not f.exists()
    assert control.report(api, lambda m: None, here) is False


def test_report_drops_what_is_not_a_result_and_cleans_the_note(here):
    f = here / "result.json"
    for junk in ["{not json", json.dumps({"request": "x", "ok": True}), json.dumps([1, 2])]:
        f.write_text(junk)
        api = FakeApi()
        assert control.report(api, lambda m: None, here) is False
        assert api.calls == [] and not f.exists()
    f.write_text(json.dumps({"request": RID, "ok": "yes", "note": "Re-started; rm -rf /"}))
    api = FakeApi()
    assert control.report(api, lambda m: None, here) is True
    assert api.calls == [("ops_server_command_done", {"p_id": RID, "p_ok": False, "p_note": "restartedrmrf"})]


def test_look_does_nothing_where_there_is_no_helper(tmp_path, monkeypatch):
    monkeypatch.setattr(control, "UNIT", tmp_path / "none.path")
    (tmp_path / "control").mkdir()
    api = FakeApi({"ops_server_command_take": {"id": RID, "command": "reboot"}})
    control.look(api, print, where=tmp_path / "control")
    assert api.calls == []


def test_the_watch_wait_looks_for_buttons_once_a_minute_and_ends_on_time(monkeypatch):
    import nightly
    t = [0.0]
    looks = []
    monkeypatch.setattr(nightly, "_control_look", lambda api: looks.append(t[0]))
    monkeypatch.setattr(nightly.pc, "stopped", lambda: False)

    def sleep(s):
        t[0] += s
    nightly._idle_wait("api", 180, True, sleep=sleep, clock=lambda: t[0])
    assert t[0] == 180
    assert looks == [60.0, 120.0]  # not at the very end: the next look of the loop takes it then
    looks.clear()
    t[0] = 0.0
    nightly._idle_wait("api", 180, False, sleep=sleep, clock=lambda: t[0])
    assert looks == [] and t[0] == 180


def test_the_watch_wait_ends_at_once_on_the_kill_switch(monkeypatch):
    import nightly
    t = [0.0]
    monkeypatch.setattr(nightly, "_control_look", lambda api: None)
    monkeypatch.setattr(nightly.pc, "stopped", lambda: t[0] >= 60)
    nightly._idle_wait("api", 600, True, sleep=lambda s: t.__setitem__(0, t[0] + s), clock=lambda: t[0])
    assert t[0] == 60


def test_a_failing_look_never_ends_the_watch(monkeypatch):
    import nightly
    said = []
    monkeypatch.setattr(control, "look", lambda api, log: (_ for _ in ()).throw(RuntimeError("boom")))
    monkeypatch.setattr(nightly.pc, "log", said.append)
    nightly._control_look("api")
    assert said == ["control: look failed error_runtimeerror"]


# --- the helper (server/control.sh), with systemd and Docker played by stubs that write down what they were asked --

@pytest.fixture
def box(tmp_path):
    if not shutil.which("bash"):
        pytest.skip("needs bash")
    d, standby = tmp_path / "control", tmp_path / "standby"
    d.mkdir()
    standby.mkdir()
    (standby / "state.json").write_text('{"copied_at": "2026-12-09T06:27:00+00:00"}')
    unit = tmp_path / "hec-standby-sync.service"
    unit.write_text("[Service]\n")
    log = tmp_path / "calls.log"
    stubs = {}
    for name in ("systemctl", "docker"):
        p = tmp_path / name
        p.write_text(f'#!/bin/bash\necho "{name} $*" >> "{log}"\n'
                     f'[ -n "$FAIL_{name.upper()}" ] && [[ "$*" == *"$FAIL_{name.upper()}"* ]] && exit 1\nexit 0\n')
        p.chmod(0o755)
        stubs[name] = p
    env = {**os.environ, "HEC_CONTROL_DIR": str(d), "HEC_CONTROL_USER": getpass.getuser(),
           "HEC_CONTROL_SYSTEMCTL": str(stubs["systemctl"]), "HEC_CONTROL_DOCKER": str(stubs["docker"]),
           "HEC_CONTROL_STANDBY": str(standby), "HEC_CONTROL_SYNC_UNIT": str(unit)}

    class Box:
        pass
    b = Box()
    b.dir, b.standby, b.unit = d, standby, unit

    def run(line: str | None, **extra):
        if line is not None:
            (d / "request").write_text(line)
        p = subprocess.run(["bash", str(SERVER_DIR / "control.sh")], env={**env, **extra},
                           capture_output=True, text=True, timeout=60)
        assert p.returncode == 0, p.stdout + p.stderr
        b.out = p.stdout + p.stderr
        res = d / "result.json"
        out = json.loads(res.read_text()) if res.exists() else None
        if res.exists():
            res.unlink()
        return out

    b.run = run
    b.calls = lambda: log.read_text().splitlines() if log.exists() else []
    return b


def test_helper_restarts_the_lesson_monitor(box):
    r = box.run(f"{RID} restart_monitor\n")
    assert r == {"request": RID, "ok": True, "note": "restarted", "command": "restart_monitor"}
    assert box.calls() == ["systemctl restart hec-lesson-monitor"]
    assert not (box.dir / "request").exists()


def test_helper_says_so_when_the_restart_fails(box):
    r = box.run(f"{RID} restart_monitor\n", FAIL_SYSTEMCTL="restart")
    assert r["ok"] is False and r["note"] == "restart_failed"


def test_helper_restarts_the_backup_copy_in_order(box):
    r = box.run(f"{RID} restart_backup\n")
    assert r["ok"] is True and r["note"] == "restarted"
    assert box.calls() == ["systemctl stop hec-standby-sync", "docker restart hec-standby-db", "systemctl start hec-standby-sync"]


def test_helper_starts_the_sync_again_when_the_container_will_not_restart(box):
    r = box.run(f"{RID} restart_backup\n", FAIL_DOCKER="restart")
    assert r["ok"] is False and r["note"] == "backup_restart_failed"
    assert box.calls()[-1] == "systemctl start hec-standby-sync"


def test_helper_makes_a_fresh_copy_by_forgetting_the_copys_state(box):
    r = box.run(f"{RID} fresh_copy\n")
    assert r["ok"] is True and r["note"] == "copying"
    assert not (box.standby / "state.json").exists()
    assert box.calls() == ["systemctl stop hec-standby-sync", "systemctl start hec-standby-sync"]


def test_helper_says_no_backup_where_the_copy_is_not_installed(box):
    box.unit.unlink()
    for cmd in ("restart_backup", "fresh_copy"):
        r = box.run(f"{RID} {cmd}\n")
        assert r["ok"] is False and r["note"] == "no_backup"
    assert box.calls() == []
    assert (box.standby / "state.json").exists()


def test_helper_reboots_after_writing_the_result(box):
    r = box.run(f"{RID} reboot\n")
    assert r["ok"] is True and r["note"] == "rebooting"
    assert box.calls() == ["systemctl reboot"]


def test_helper_ignores_anything_but_an_id_and_one_known_word(box):
    for line in ["not-an-id reboot\n", f"{RID} rm -rf /\n", f"{RID} reboot; rm -rf /\n", f"{RID}\n", "\n",
                 f"{RID} $(reboot)\n", f"{RID} restart_monitor extra words\n"]:
        r = box.run(line)
        if line == f"{RID} restart_monitor extra words\n":
            # Only the first word after the id counts, and it is a known one.
            assert r["note"] == "restarted"
            continue
        assert r is None, line
        assert not (box.dir / "request").exists(), line
    assert box.calls() == ["systemctl restart hec-lesson-monitor"]


def test_helper_never_follows_a_link_it_did_not_make(box, tmp_path):
    target = tmp_path / "elsewhere"
    target.write_text(f"{RID} reboot\n")
    (box.dir / "request").symlink_to(target)
    assert box.run(None) is None
    assert box.calls() == [] and target.exists() and not (box.dir / "request").exists()


def test_helper_with_no_request_does_nothing(box):
    assert box.run(None) is None
    assert box.calls() == []
