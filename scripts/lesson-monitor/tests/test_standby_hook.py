"""The lesson monitor hands the backup copy's password verifier to the main database once (standby_hook.py)."""
from __future__ import annotations

import standby_hook

V = "SCRAM-SHA-256$4096:c2FsdHNhbHRzYWx0c2FsdA==$abc:def"


class FakeApi:
    def __init__(self, fail=None):
        self.calls, self.fail = [], fail

    def rpc(self, fn, args=None):
        if self.fail:
            raise self.fail
        self.calls.append((fn, args))


def setup(tmp_path, monkeypatch):
    monkeypatch.setenv("HEC_EVAL_ROOT", str(tmp_path))
    d = tmp_path / "standby"
    d.mkdir()
    return d


def test_sends_the_verifier_once(tmp_path, monkeypatch):
    d = setup(tmp_path, monkeypatch)
    (d / "verifier").write_text(V)
    api = FakeApi()
    standby_hook.look(api, lambda m: None)
    standby_hook.look(api, lambda m: None)
    assert api.calls == [("ops_standby_set_secret", {"p_verifier": V})]
    assert (d / "verifier.sent").read_text() == V


def test_a_new_verifier_is_sent_again(tmp_path, monkeypatch):
    d = setup(tmp_path, monkeypatch)
    (d / "verifier").write_text(V)
    (d / "verifier.sent").write_text("old")
    api = FakeApi()
    standby_hook.look(api, lambda m: None)
    assert len(api.calls) == 1


def test_nothing_to_send_and_errors_never_stop_the_work(tmp_path, monkeypatch):
    d = setup(tmp_path, monkeypatch)
    api = FakeApi()
    standby_hook.look(api, lambda m: None)
    assert api.calls == []
    (d / "verifier").write_text(V)
    said = []
    standby_hook.look(FakeApi(fail=RuntimeError("down")), said.append)
    assert not (d / "verifier.sent").exists()
    assert said and "could not hand over" in said[0]
