"""One whole round of nightly.main(--watch) as the server's service runs it, with every outside part replaced.
2 Jan 2027: a wrong variable name inside the loop ended the service at its first round; no test went through the loop."""
import sys
from types import SimpleNamespace

import pilot_common as pc
import pytest

import nightly
import stop


@pytest.mark.parametrize("extra, sends", [([], True), (["--no-upload"], False)])
def test_a_whole_watch_round_runs_to_its_end(pilot_root, monkeypatch, extra, sends):
    did = []
    api = SimpleNamespace(rpc=lambda *_a, **_k: 0)
    fake = lambda name, **parts: monkeypatch.setitem(sys.modules, name, SimpleNamespace(**parts))  # noqa: E731
    fake("supa", open_api=lambda _token: api)
    fake("transcribe", B2B={})
    fake("checkin", Checkin=lambda *_a: SimpleNamespace(version="test"))
    fake("lark_lane", Lane=lambda *_a: SimpleNamespace(start=lambda: SimpleNamespace(stop=lambda *_s: None)), on_terminate=lambda *_a: None)
    for name in ("self_update", "standby_hook", "gdrive_hook", "backup_hook"):
        fake(name, look=lambda *_a, _name=name: did.append(_name))

    def put(name, value):
        monkeypatch.setattr(nightly, name, value)

    for name in ("CHECKIN", "LANE", "VOICE", "REMOTE"):
        monkeypatch.setattr(nightly, name, None, raising=False)
    put("read_step0", lambda: {})
    put("step0_allows_running", lambda _s: (True, ""))
    put("prepare_voice", lambda _api: "voice")
    put("purge_local_drafts", lambda _api: 0)
    put("resolve_classes", lambda *_a: None)
    put("setup_remote", lambda _on: None)
    put("_say", lambda *_a, **_k: None)
    put("_control_look", lambda _api: did.append("control"))
    put("look_after_drafts", lambda _api: did.append("drafts"))
    put("_lark_raw", lambda _api: did.append("lark"))
    put("_run_batch", lambda *_a: did.append("batch"))
    put("_phone_uploads", lambda *_a: did.append("phones"))

    def last(*_a):
        did.append("highlights")
        stop.switch_on_local("t")

    put("_highlight_backups", last)
    put("voice_upkeep", lambda *_a: stop.switch_on_local("t"))
    put("_hiccup", lambda _e: False)  # a fault ends the test instead of being waited out
    if not sends:  # nothing is sent, so the round ends at the batch
        put("_run_batch", lambda *_a: (did.append("batch"), stop.switch_on_local("t"))[0])

    assert nightly.main(["--watch", *extra]) == 0
    assert pc.stopped()
    assert did == (["self_update", "standby_hook", "gdrive_hook", "backup_hook", "control",
                    "drafts", "lark", "batch", "phones", "highlights"] if sends else ["batch"])
