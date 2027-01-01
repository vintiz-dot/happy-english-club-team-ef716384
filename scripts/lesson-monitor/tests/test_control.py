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


def test_test_last_nights_backup_is_a_command_this_server_knows(here):
    # 12 Dec 2026: "Test last night's backup" in Admin > Control center.
    assert "test_backup" in control.COMMANDS
    api = FakeApi({"ops_server_command_take": {"id": RID, "command": "test_backup"}})
    control.look(api, lambda m: None, where=here)
    assert (here / "request").read_text() == f"{RID} test_backup\n"
    assert [c[0] for c in api.calls] == ["ops_server_command_take"], "handed on, not answered as unknown"


def test_the_backup_tests_notes_reach_the_page_as_they_are(here):
    f = here / "result.json"
    for ok, note in ((True, "testing"), (False, "no_test"), (False, "test_failed")):
        f.write_text(json.dumps({"request": RID, "ok": ok, "note": note, "command": "test_backup"}))
        api = FakeApi()
        assert control.report(api, lambda m: None, here) is True
        assert api.calls == [("ops_server_command_done", {"p_id": RID, "p_ok": ok, "p_note": note})]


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
    d.mkdir(exist_ok=True)
    standby.mkdir()
    (standby / "state.json").write_text('{"copied_at": "2026-12-09T06:27:00+00:00"}')
    unit = tmp_path / "hec-standby-sync.service"
    unit.write_text("[Service]\n")
    retest_unit = tmp_path / "hec-backup-retest.service"  # the test of last night's backup (12 Dec 2026)
    retest_unit.write_text("[Service]\n")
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
           "HEC_CONTROL_STANDBY": str(standby), "HEC_CONTROL_SYNC_UNIT": str(unit),
           "HEC_CONTROL_RETEST_UNIT": str(retest_unit), "HEC_CONTROL_TMP": str(tmp_path)}

    class Box:
        pass
    b = Box()
    b.dir, b.standby, b.unit, b.retest_unit = d, standby, unit, retest_unit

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


# --- "Test last night's backup" (12 Dec 2026): the helper starts hec-backup-retest.service and answers at once ----

def test_helper_starts_the_test_of_last_nights_backup_and_answers_at_once(box):
    r = box.run(f"{RID} test_backup\n")
    assert r == {"request": RID, "ok": True, "note": "testing", "command": "test_backup"}
    # One call, not waited for (--no-block): the test takes minutes, and nothing else is stopped or restarted for it.
    assert box.calls() == ["systemctl start --no-block hec-backup-retest.service"]
    assert not (box.dir / "request").exists()


def test_helper_says_no_test_where_the_test_is_not_installed(box):
    box.retest_unit.unlink()
    r = box.run(f"{RID} test_backup\n")
    assert r == {"request": RID, "ok": False, "note": "no_test", "command": "test_backup"}
    assert box.calls() == [], "nothing is started without its unit file"
    assert not (box.dir / "request").exists()


def test_helper_says_so_when_the_test_will_not_start(box):
    r = box.run(f"{RID} test_backup\n", FAIL_SYSTEMCTL="start --no-block")
    assert r == {"request": RID, "ok": False, "note": "test_failed", "command": "test_backup"}
    assert box.calls() == ["systemctl start --no-block hec-backup-retest.service"]


def test_helper_takes_only_the_one_word_for_the_backup_test(box):
    for line in [f"{RID} test_backupx\n", f"{RID} TEST_BACKUP\n", f"{RID} test_backup;reboot\n",
                 f"{RID} test_backup|reboot\n", f"{RID} --retest\n", f"{RID}  test_backup\n"]:
        assert box.run(line) is None, line
        assert not (box.dir / "request").exists(), line
    assert box.calls() == []
    # Words after the command are never read: still exactly the one fixed call.
    r = box.run(f"{RID} test_backup --retest /etc/passwd; reboot\n")
    assert r["note"] == "testing"
    assert box.calls() == ["systemctl start --no-block hec-backup-retest.service"]


def test_the_backup_test_never_touches_the_backup_copy_or_the_monitor(box):
    box.unit.unlink()  # the live copy is not installed here: the test of the nightly file does not depend on it
    r = box.run(f"{RID} test_backup\n")
    assert r["ok"] is True and r["note"] == "testing"
    assert (box.standby / "state.json").exists()
    assert all("hec-standby" not in c and "hec-lesson-monitor" not in c and "docker" not in c for c in box.calls())


# --- the unit the helper starts, and how it reaches the server -------------------------------------------------

STANDBY_DIR = SERVER_DIR.parent / "standby"
RETEST_PATH = "/etc/systemd/system/hec-backup-retest.service"


def _unit(name: str) -> dict:
    """A unit file as {section: {key: value}} (comments and blank lines left out)."""
    out, section = {}, None
    for line in (STANDBY_DIR / name).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("["):
            section = line.strip("[]")
            out[section] = {}
        else:
            k, v = line.split("=", 1)
            out[section][k] = v
    return out


def test_the_test_unit_is_the_nightly_backups_unit_with_retest_and_no_timer():
    nightly, test = _unit("hec-db-backup.service"), _unit("hec-backup-retest.service")
    assert test["Service"]["Type"] == "oneshot"
    assert test["Service"]["ExecStart"] == nightly["Service"]["ExecStart"] + " --retest"
    assert test["Service"]["ExecStart"].endswith("/standby/db_backup.py --retest")
    assert test["Service"]["TimeoutStartSec"] == "30min"
    # The same user (root: neither names one), environment, working directory, Python and limits as the nightly run.
    differ = {"ExecStart", "TimeoutStartSec"}
    assert {k: v for k, v in test["Service"].items() if k not in differ} \
        == {k: v for k, v in nightly["Service"].items() if k not in differ}
    assert {k: v for k, v in test["Unit"].items() if k != "Description"} \
        == {k: v for k, v in nightly["Unit"].items() if k != "Description"}
    assert test["Unit"]["Description"] and test["Unit"]["Description"] != nightly["Unit"]["Description"]
    # Started by the button only: nothing enables it, and it has no timer of its own.
    assert set(test) == {"Unit", "Service"}
    assert not (STANDBY_DIR / "hec-backup-retest.timer").exists()


def test_the_helper_and_the_set_up_agree_on_the_unit():
    helper = (SERVER_DIR / "control.sh").read_text(encoding="utf-8")
    setup = (STANDBY_DIR / "setup_standby.sh").read_text(encoding="utf-8")
    assert f"RETEST_UNIT=${{HEC_CONTROL_RETEST_UNIT:-{RETEST_PATH}}}" in helper
    assert '"$SYSTEMCTL" start --no-block hec-backup-retest.service' in helper
    assert f"\nRUNIT={RETEST_PATH} " in setup or f"\nRUNIT={RETEST_PATH}\n" in setup
    assert 'install -m 0644 "$CODE/hec-backup-retest.service" $RUNIT' in setup
    assert (STANDBY_DIR / "hec-backup-retest.service").is_file()


def test_update_the_server_reaches_the_part_that_installs_the_unit():
    """The chain an ordinary "Update the server" runs as root, read from the scripts themselves: the updater runs the
    NEW code's setup_oracle_vm.sh install, whose last step runs the new code's setup_standby.sh install, whose
    install ends in install_backup_timer, which writes the unit before systemd is told to read its files again."""
    updater = (SERVER_DIR / "self_update.sh").read_text(encoding="utf-8")
    assert "local SETUP_REL=scripts/lesson-monitor/server/setup_oracle_vm.sh" in updater
    assert 'if bash "$work/src/$SETUP_REL" install; then' in updater
    vm = (SERVER_DIR / "setup_oracle_vm.sh").read_text(encoding="utf-8")
    assert "bash $BASE/code/scripts/lesson-monitor/standby/setup_standby.sh install || true" in vm
    assert vm.index("rm -rf $BASE/code && mv $BASE/code.new $BASE/code") < vm.index("standby/setup_standby.sh install"), \
        "the new code is in place before its set-up runs"
    setup = (STANDBY_DIR / "setup_standby.sh").read_text(encoding="utf-8")
    assert "CODE=/opt/hec-monitor/code/scripts/lesson-monitor/standby\n" in setup
    body = setup[setup.index("cmd_install() {"):setup.index("\ncmd_status() {")]
    assert "install_backup_timer || echo" in body.split("\ninstall_backup_timer() {")[0], "install calls it"
    fn = setup[setup.index("\ninstall_backup_timer() {"):setup.index("\ncmd_status() {")]
    assert fn.index("hec-backup-retest.service") < fn.index("systemctl daemon-reload")
    assert "install) cmd_install" in setup


def _run_install_backup_timer(tmp_path, code: Path):
    """setup_standby.sh's own install_backup_timer, run alone: the unit folder is a temp one and systemd is a stub
    that writes down what it was asked (and whether the test's unit was already there when told to reload)."""
    if not shutil.which("bash") or not shutil.which("install") or not shutil.which("sed"):
        pytest.skip("needs bash, install and sed")
    etc, data, log = tmp_path / "etc", tmp_path / "standby-data", tmp_path / "systemctl.log"
    etc.mkdir()
    (data / "backups" / "daily").mkdir(parents=True)
    script = f"""
set -uo pipefail
DATA='{data}'; CODE='{code}'
BUNIT='{etc}/hec-db-backup.service'; BTIMER='{etc}/hec-db-backup.timer'; RUNIT='{etc}/hec-backup-retest.service'
systemctl() {{
  if [ "$1" = daemon-reload ] && [ -f "$RUNIT" ]; then echo "daemon-reload (the test unit is in place)" >> '{log}'
  else echo "$*" >> '{log}'; fi
  [ "$1" = is-active ] && return 3
  return 0
}}
eval "$(sed -n '/^install_backup_timer() {{/,/^}}/p' '{STANDBY_DIR / "setup_standby.sh"}')"
install_backup_timer
"""
    p = subprocess.run(["bash", "-c", script], capture_output=True, text=True, timeout=60)
    calls = log.read_text().splitlines() if log.exists() else []
    return p, etc, calls


def test_the_set_up_installs_the_test_unit_with_the_nightly_backup(tmp_path):
    p, etc, calls = _run_install_backup_timer(tmp_path, STANDBY_DIR)
    assert p.returncode == 0, p.stdout + p.stderr
    installed = etc / "hec-backup-retest.service"
    assert installed.read_text() == (STANDBY_DIR / "hec-backup-retest.service").read_text()
    assert installed.stat().st_mode & 0o777 == 0o644
    assert (etc / "hec-db-backup.service").exists() and (etc / "hec-db-backup.timer").exists()
    # systemd reads the unit files again only after the test's unit is there, so the button works right after.
    assert calls[0] == "daemon-reload (the test unit is in place)"
    assert "enable --now hec-db-backup.timer" in calls
    # Installing never starts or enables the test: only the button does.
    assert not any("hec-backup-retest" in c for c in calls)
    assert "NOT installed" not in p.stdout


def test_a_missing_test_unit_never_stops_the_nightly_backups_install(tmp_path):
    code = tmp_path / "older-code"
    code.mkdir()
    for name in ("hec-db-backup.service", "hec-db-backup.timer"):
        shutil.copy(STANDBY_DIR / name, code / name)
    p, etc, calls = _run_install_backup_timer(tmp_path, code)
    assert p.returncode == 0, p.stdout + p.stderr
    assert "standby: the backup test (hec-backup-retest) is NOT installed" in p.stdout
    assert not (etc / "hec-backup-retest.service").exists()
    assert (etc / "hec-db-backup.timer").exists()
    assert calls[0] == "daemon-reload" and "enable --now hec-db-backup.timer" in calls


def test_run_backup_and_sync_gdrive_commands_work_end_to_end(here, box, tmp_path):
    for cmd in ("run_backup", "sync_gdrive"):
        assert cmd in control.COMMANDS
        api = FakeApi({"ops_server_command_take": {"id": RID, "command": cmd}})
        control.look(api, lambda m: None, where=here)
        assert (here / "request").read_text() == f"{RID} {cmd}\n"
        (here / "request").unlink()

    # Without units installed, helper returns clear no_backup_unit / no_gdrive notes
    missing_b = tmp_path / "missing-backup.service"
    missing_g = tmp_path / "missing-gdrive.service"
    r1 = box.run(f"{RID} run_backup\n", HEC_CONTROL_BACKUP_UNIT=str(missing_b))
    assert r1 == {"request": RID, "ok": False, "note": "no_backup_unit", "command": "run_backup"}
    r2 = box.run(f"{RID} sync_gdrive\n", HEC_CONTROL_GDRIVE_UNIT=str(missing_g))
    assert r2 == {"request": RID, "ok": False, "note": "no_gdrive", "command": "sync_gdrive"}

    # With units installed, helper starts the right oneshot systemd services
    present_b = tmp_path / "hec-db-backup.service"
    present_g = tmp_path / "hec-backup-gdrive.service"
    present_b.write_text("[Service]\n")
    present_g.write_text("[Service]\n")
    r3 = box.run(f"{RID} run_backup\n", HEC_CONTROL_BACKUP_UNIT=str(present_b))
    assert r3 == {"request": RID, "ok": True, "note": "backing_up", "command": "run_backup"}
    r4 = box.run(f"{RID} sync_gdrive\n", HEC_CONTROL_GDRIVE_UNIT=str(present_g))
    assert r4 == {"request": RID, "ok": True, "note": "syncing_gdrive", "command": "sync_gdrive"}
    assert "systemctl start --no-block hec-db-backup.service" in box.calls()
    assert "systemctl start --no-block hec-backup-gdrive.service" in box.calls()

    # And setup_standby.sh installs hec-backup-gdrive.service alongside hec-backup-retest.service
    troot = tmp_path / "timer-check"
    troot.mkdir()
    _, etc, _ = _run_install_backup_timer(troot, STANDBY_DIR)
    assert (etc / "hec-backup-gdrive.service").read_text() == (STANDBY_DIR / "hec-backup-gdrive.service").read_text()


def test_the_result_is_handed_over_outside_the_monitors_folder(box, tmp_path):
    """The helper runs as root: nothing it changes the owner of may lie in a folder the monitor's user can write to."""
    hand = tmp_path / "hand"
    hand.mkdir()
    assert box.run(f"{RID} restart_monitor\n", HEC_CONTROL_TMP=str(hand))["note"] == "restarted"
    assert list(hand.iterdir()) == []                      # moved into place, nothing left behind
    for name in ("control.sh", "self_update.sh"):
        src = (SERVER_DIR / name).read_text()
        assert 'mktemp "$DIR' not in src and 'mv -fT "$out" "$DIR/result.json"' in src
