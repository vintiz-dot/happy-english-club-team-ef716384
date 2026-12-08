"""The lesson server updates itself when Admin > Fix it asks (self_update.py and server/self_update.sh, 8 Dec 2026)."""
from __future__ import annotations

import getpass
import io
import json
import os
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path

import pytest

import self_update

RID = "0123abcd-0000-4000-8000-00000000beef"
SHA = "a" * 40
SERVER_DIR = Path(__file__).resolve().parent.parent / "server"


class FakeApi:
    def __init__(self, answers=None, fail=None):
        self.calls, self.answers, self.fail = [], answers or {}, fail

    def rpc(self, fn, args=None):
        self.calls.append((fn, args))
        if self.fail:
            raise self.fail
        return self.answers.get(fn)


class Clock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t

    def sleep(self, s):
        self.t += s


def said():
    out = []
    return out, (lambda state, **d: out.append((state, d)))


# --- the monitor's side -----------------------------------------------------------------------------------------

def test_ready_only_where_the_updater_is_installed(tmp_path):
    unit, where = tmp_path / "hec-monitor-update.path", tmp_path / "update"
    assert self_update.ready(unit, where) is False
    unit.write_text("[Path]\n")
    assert self_update.ready(unit, where) is False
    where.mkdir()
    assert self_update.ready(unit, where) is True


def test_take_answers_the_id_or_none_and_never_raises():
    assert self_update.take(FakeApi({"ops_server_update_take": RID}), print) == RID
    assert self_update.take(FakeApi({"ops_server_update_take": None}), print) is None
    assert self_update.take(FakeApi({"ops_server_update_take": "not an id; rm -rf /"}), print) is None
    logs = []
    assert self_update.take(FakeApi(fail=RuntimeError("no such function")), logs.append) is None
    assert self_update.take(FakeApi(fail=RuntimeError("no such function")), logs.append) is None
    assert len([m for m in logs if "not asked" in m]) == 1


def test_hold_hands_the_id_over_and_waits_then_sends_the_updaters_early_failure(tmp_path):
    clock, api = Clock(), FakeApi()
    states, say = said()

    def sleep(s):
        clock.sleep(s)
        if clock.t >= 10:  # the updater: download failed, so it wrote the result and removed the request
            assert (tmp_path / "request").read_text() == RID
            (tmp_path / "result.json").write_text(json.dumps({"request": RID, "ok": False, "note": "download_failed"}))
            (tmp_path / "request").unlink()

    self_update.hold(api, lambda m: None, say, RID, "old 2026-12-08", tmp_path, sleep=sleep, clock=clock)
    assert states == [("working", {"doing": "update"}), ("idle", {})]
    assert api.calls == [("ops_server_update_done", {"p_id": RID, "p_ok": False, "p_note": "download_failed", "p_version": "old 2026-12-08"})]
    assert not (tmp_path / "result.json").exists() and not (tmp_path / "request").exists()


def test_hold_gives_up_when_no_updater_comes(tmp_path):
    clock, api = Clock(), FakeApi()
    states, say = said()
    self_update.hold(api, lambda m: None, say, RID, "v1", tmp_path, sleep=clock.sleep, clock=clock)
    assert clock.t >= self_update.HOLD_S
    assert not (tmp_path / "request").exists()
    assert api.calls == [("ops_server_update_done", {"p_id": RID, "p_ok": False, "p_note": "updater_missing", "p_version": "v1"})]
    assert states[-1] == ("idle", {})


def test_report_sends_the_result_once_and_keeps_it_when_the_line_drops(tmp_path):
    f = tmp_path / "result.json"
    f.write_text(json.dumps({"request": RID, "ok": True, "note": "", "from": "old", "to": SHA}))
    down = FakeApi(fail=ConnectionError("down"))
    assert self_update.report(down, lambda m: None, "new", tmp_path) is False
    assert f.exists()
    api = FakeApi()
    assert self_update.report(api, lambda m: None, "new", tmp_path) is True
    assert api.calls == [("ops_server_update_done", {"p_id": RID, "p_ok": True, "p_note": "", "p_version": "new"})]
    assert not f.exists()
    assert self_update.report(api, lambda m: None, "new", tmp_path) is False


def test_report_drops_what_is_not_a_result(tmp_path):
    f = tmp_path / "result.json"
    for junk in ["{not json", json.dumps({"request": "x", "ok": True}), json.dumps([1, 2])]:
        f.write_text(junk)
        api = FakeApi()
        assert self_update.report(api, lambda m: None, "v", tmp_path) is False
        assert api.calls == [] and not f.exists()


def test_look_does_nothing_where_there_is_no_updater(monkeypatch):
    monkeypatch.setattr(self_update, "ready", lambda *a, **k: False)
    api = FakeApi({"ops_server_update_take": RID})
    self_update.look(api, print, lambda *a, **k: None, "v")
    assert api.calls == []


def test_the_check_in_says_whether_the_updater_is_here(monkeypatch):
    import checkin
    monkeypatch.setattr(checkin, "code_hash", lambda root=None: "c0de")
    for there in (True, False):
        monkeypatch.setattr(checkin, "_updater_ready", lambda: there)
        api = FakeApi()
        checkin.Checkin(api, log=lambda m: None, clock=Clock()).send("idle")
        detail = api.calls[0][1]["p_detail"]
        assert detail.get("updater") is (True if there else None)
        assert detail["code"] == "c0de"


# --- the updater (server/self_update.sh), with GitHub and systemd played by files and a stub ----------------------

def _tarball(path: Path, setup: str):
    """A GitHub-style tarball of one commit: everything under repo-<sha>/, CODE_VERSION as export-subst leaves it."""
    files = {
        "scripts/lesson-monitor/nightly.py": "print('new')\n",
        "scripts/lesson-monitor/CODE_VERSION": f"{SHA} 2026-12-08T07:00:00Z\n",
        "scripts/lesson-monitor/server/self_update.sh": "echo new updater\n",
        "scripts/lesson-monitor/server/setup_oracle_vm.sh": setup,
        "scripts/lesson-eval/common.py": "X = 1\n",
        "src/App.tsx": "not for the server\n",
        ".env.example": "NOPE=1\n",
    }
    with tarfile.open(path, "w:gz") as t:
        for name, body in files.items():
            data = body.encode()
            info = tarfile.TarInfo(f"repo-{SHA}/{name}")
            info.size, info.mode = len(data), 0o644
            t.addfile(info, io.BytesIO(data))


SETUP_OK = """#!/bin/bash
set -e
[ "$1" = install ]
rm -rf "$HEC_UPDATE_BASE/code"; mkdir -p "$HEC_UPDATE_BASE/code"
tar -xf "$HEC_UPDATE_BASE/incoming/code.tar" -C "$HEC_UPDATE_BASE/code"
rm -rf "$HEC_UPDATE_BASE/incoming"
"""
SETUP_FAILS = """#!/bin/bash
rm -rf "$HEC_UPDATE_BASE/code"; mkdir -p "$HEC_UPDATE_BASE/code"
exit 1
"""


@pytest.fixture
def box(tmp_path):
    if not shutil.which("curl") or not shutil.which("bash"):
        pytest.skip("needs bash and curl")
    base, upd, api, cl, t = (tmp_path / n for n in ("base", "update", "api", "codeload", "tmp"))
    for d in (base / "code/scripts/lesson-monitor", base / "venv/bin", upd, t,
              api / "repos/o/r/commits", cl / "o/r/tar.gz"):
        d.mkdir(parents=True)
    (base / "code/scripts/lesson-monitor/CODE_VERSION").write_text("b" * 40 + " 2026-12-07T23:00:00Z\n")
    (base / "code/scripts/lesson-monitor/nightly.py").write_text("print('old')\n")
    os.symlink(sys.executable, base / "venv/bin/python")
    (api / "repos/o/r/commits/main").write_text(json.dumps({"sha": SHA, "commit": {"committer": {"date": "2026-12-08T07:00:00Z"}}}))
    log = tmp_path / "systemctl.log"
    stub = tmp_path / "systemctl"
    stub.write_text(f'#!/bin/bash\necho "$*" >> "{log}"\n[ "$1" = is-active ] && [ -z "$HL_ACTIVE" ] && exit 3\nexit 0\n')
    stub.chmod(0o755)
    (upd / "request").write_text(RID)
    env = {**os.environ, "HEC_UPDATE_REPO": "o/r", "HEC_UPDATE_BASE": str(base), "HEC_UPDATE_DIR": str(upd),
           "HEC_UPDATE_USER": getpass.getuser(), "HEC_UPDATE_SYSTEMCTL": str(stub), "HEC_UPDATE_API": f"file://{api}",
           "HEC_UPDATE_CODELOAD": f"file://{cl}", "HEC_UPDATE_TMP": str(t), "HEC_UPDATE_HUNIT": str(tmp_path / "none")}

    class Box:
        pass
    b = Box()
    b.base, b.upd, b.cl, b.env, b.log, b.tmp = base, upd, cl, env, log, t

    def run(setup=SETUP_OK, **extra):
        if not (cl / f"o/r/tar.gz/{SHA}").exists():
            _tarball(cl / f"o/r/tar.gz/{SHA}", setup)
        p = subprocess.run(["bash", str(SERVER_DIR / "self_update.sh")], env={**env, **extra},
                           capture_output=True, text=True, timeout=120)
        assert p.returncode == 0, p.stdout + p.stderr
        b.out = p.stdout + p.stderr
        res = upd / "result.json"
        return json.loads(res.read_text()) if res.exists() else None

    b.run = run
    b.calls = lambda: log.read_text().splitlines() if log.exists() else []
    return b


def test_updater_installs_mains_newest_and_restarts(box):
    r = box.run()
    assert r == {"request": RID, "ok": True, "note": "", "from": "b" * 40 + " 2026-12-07T23:00:00Z",
                 "to": f"{SHA} 2026-12-08T07:00:00Z"}
    m = box.base / "code/scripts/lesson-monitor"
    assert (m / "nightly.py").read_text() == "print('new')\n"
    assert (m / "CODE_VERSION").read_text().startswith(SHA)
    assert (box.base / "code/scripts/lesson-eval/common.py").exists()
    assert not (box.base / "code/src").exists() and not (box.base / "code/.env.example").exists()
    assert (box.base / "code.prev/scripts/lesson-monitor/nightly.py").read_text() == "print('old')\n"
    assert not (box.upd / "request").exists()
    assert box.calls() == ["is-active --quiet hec-lesson-highlights", "stop hec-lesson-monitor", "start hec-lesson-monitor"]
    assert list(box.tmp.iterdir()) == []


def test_updater_restarts_lesson_highlights_too_when_it_runs(box):
    assert box.run(HL_ACTIVE="1")["ok"] is True
    assert box.calls() == ["is-active --quiet hec-lesson-highlights", "stop hec-lesson-monitor",
                           "stop hec-lesson-highlights", "start hec-lesson-monitor", "start hec-lesson-highlights"]


def test_updater_puts_the_old_code_back_when_the_install_fails(box):
    r = box.run(setup=SETUP_FAILS)
    assert r["ok"] is False and r["note"] == "install_failed"
    assert (box.base / "code/scripts/lesson-monitor/nightly.py").read_text() == "print('old')\n"
    assert box.calls()[-1] == "start hec-lesson-monitor"


def test_updater_leaves_everything_running_when_github_cannot_be_reached(box):
    (box.cl / f"o/r/tar.gz/{SHA}").parent.rename(box.cl / "gone")
    box.cl.joinpath("o/r/tar.gz").mkdir()
    r = box.run(HEC_UPDATE_API="file:///nowhere")
    assert r["ok"] is False and r["note"] == "download_failed"
    assert box.calls() == []
    assert not (box.upd / "request").exists()
    assert (box.base / "code/scripts/lesson-monitor/nightly.py").read_text() == "print('old')\n"


def test_updater_says_already_when_main_is_what_runs(box):
    (box.base / "code/scripts/lesson-monitor/CODE_VERSION").write_text(f"{SHA} 2026-12-08T07:00:00Z\n")
    r = box.run()
    assert r["ok"] is True and r["note"] == "already"
    assert box.calls() == []


def test_updater_ignores_a_request_that_is_not_an_id_or_is_a_link(box):
    (box.upd / "request").write_text("../../etc/shadow")
    assert box.run() is None
    assert not (box.upd / "request").exists() and box.calls() == []
    target = box.upd.parent / "secret"
    target.write_text(RID)
    os.symlink(target, box.upd / "request")
    assert box.run() is None
    assert not (box.upd / "request").exists() and target.exists() and box.calls() == []


def test_updater_does_nothing_without_a_request(box):
    (box.upd / "request").unlink()
    assert box.run() is None and box.calls() == []
