"""The lesson server's check-in for Admin > Fix it (checkin.py, 8 Dec 2026)."""
from __future__ import annotations

import checkin


class FakeApi:
    def __init__(self, fail=None):
        self.calls, self.fail = [], fail

    def rpc(self, fn, args=None):
        if self.fail:
            raise self.fail
        self.calls.append((fn, args))
        return None


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def test_sends_the_state_the_version_and_when_this_run_began(monkeypatch):
    monkeypatch.setattr(checkin, "code_version", lambda root=None: "abc123 2026-12-08T01:00:00+00:00")
    api = FakeApi()
    c = checkin.Checkin(api, log=lambda m: None, clock=Clock())
    assert c.send("working", {"doing": "lesson", "recording": "r1"}) is True
    fn, args = api.calls[0]
    assert fn == "ops_server_checkin"
    assert args["p_server"] == "lesson-monitor" and args["p_state"] == "working"
    assert args["p_version"] == "abc123 2026-12-08T01:00:00+00:00"
    assert args["p_detail"] == {"doing": "lesson", "recording": "r1"}
    assert args["p_started_at"].startswith("20")


def test_the_same_state_at_most_once_a_minute_a_new_one_at_once():
    clock = Clock()
    api = FakeApi()
    c = checkin.Checkin(api, log=lambda m: None, clock=clock)
    assert c.send("idle") is True
    clock.t += 30
    assert c.send("idle") is False
    assert c.send("working", {"doing": "lark"}) is True
    clock.t += 61
    assert c.send("working", {"doing": "lark"}) is True
    assert [a["p_state"] for _, a in api.calls] == ["idle", "working", "working"]


def test_an_error_never_stops_the_work_and_is_said_once():
    said = []
    c = checkin.Checkin(FakeApi(fail=RuntimeError("no such function")), log=said.append, clock=Clock())
    assert c.send("idle") is False
    assert c.send("working") is False
    assert said == ["checkin: not sent error_runtimeerror (said once)"]
    c.api = FakeApi()
    assert c.send("idle") is True
    assert said[-1] == "checkin: sent again"


def test_code_version_from_the_archive_stamp(tmp_path):
    (tmp_path / "CODE_VERSION").write_text("0123abcd 2026-12-08T01:02:03+07:00\n")
    assert checkin.code_version(tmp_path) == "0123abcd 2026-12-08T01:02:03+07:00"


def test_code_version_from_a_checkout_when_the_stamp_is_not_filled_in(tmp_path):
    code = tmp_path / "scripts" / "lesson-monitor"
    code.mkdir(parents=True)
    (code / "CODE_VERSION").write_text("$Format:%H %cI$\n")
    git = tmp_path / ".git"
    (git / "refs" / "heads").mkdir(parents=True)
    (git / "HEAD").write_text("ref: refs/heads/main\n")
    (git / "refs" / "heads" / "main").write_text("f" * 40 + "\n")
    assert checkin.code_version(code) == "f" * 40
    (git / "refs" / "heads" / "main").unlink()
    (git / "packed-refs").write_text("# pack-refs\n" + "e" * 40 + " refs/heads/main\n")
    assert checkin.code_version(code) == "e" * 40
    (git / "HEAD").write_text("d" * 40 + "\n")
    assert checkin.code_version(code) == "d" * 40


def test_no_version_anywhere(tmp_path):
    assert checkin.code_version(tmp_path / "a" / "b" / "c" / "d" / "e") is None
