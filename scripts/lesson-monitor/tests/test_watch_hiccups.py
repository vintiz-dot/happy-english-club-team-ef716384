"""--watch carries on after a slow database call (6-7 Dec 2026: four restarts from one timeout each)."""
from __future__ import annotations

import nightly
from supa import ApiError


def test_timeouts_and_busy_answers_are_tried_again():
    for st in (0, 408, 429, 500, 502, 503, 504):
        assert nightly._hiccup(ApiError(st, "canceling statement due to statement timeout")), st


def test_refusals_about_our_data_still_stop_the_run():
    for st in (400, 401, 403, 404, 409, 422):
        assert not nightly._hiccup(ApiError(st, "refused")), st
    assert not nightly._hiccup(ValueError("not an api error"))


def test_the_loop_catches_them_only_in_watch_mode():
    src = open(nightly.__file__, encoding="utf-8").read()
    assert "except supa.ApiError as e:" in src
    assert "if not (a.watch and _hiccup(e)):" in src
    assert nightly.HICCUPS_MAX >= 3


def test_a_short_database_fault_does_not_mark_a_lesson_handled_until_it_finishes(monkeypatch):
    """Step 8 (HEC app check, 31 Dec 2026): a short database fault during _run_batch or process_one must never leave
    the lesson in _SEEN so --watch picks it up on the next poll instead of skipping it until restart."""
    from types import SimpleNamespace

    rec = {
        "recording_id": "rec-db-hiccup-1",
        "class_id": "cls-1",
        "session_id": "sess-1",
        "session_date": "2026-12-31",
        "scheduled_start": "2026-12-31T10:30:00+00:00",
        "scheduled_end": "2026-12-31T12:00:00+00:00",
        "started_at": "2026-12-31T10:30:00+00:00",
        "ended_at": "2026-12-31T12:00:00+00:00",
        "delete_after": "2027-01-30T12:00:00+00:00",
        "pre_start_ms": 0,
    }

    class FakeProgress:
        class Tracker:
            def __init__(self, items):
                self.items = items

            def finish(self, rid, outcome):
                pass

            def end(self):
                pass

    class FakeTranscribe:
        @staticmethod
        def load_model():
            return "fake-model"

    args = SimpleNamespace(
        watch=True, until="07:00", max_lessons=5, no_upload=False, list=False, class_ids=None, day=None
    )

    nightly._SEEN.clear()
    monkeypatch.setattr(nightly.pc, "stopped", lambda: False)
    monkeypatch.setattr(nightly.pc, "log", lambda *_: None)
    monkeypatch.setattr(nightly, "_say", lambda *_, **__: None)
    monkeypatch.setattr(nightly, "VOICE", None)
    monkeypatch.setattr(nightly, "lark_waiting", lambda api, r: None)
    monkeypatch.setattr(nightly.rerun_requests, "readmit", lambda *_: [])
    monkeypatch.setattr(
        nightly.plan,
        "choose_tonight",
        lambda pending, now, max_l, until: SimpleNamespace(process=list(pending), refuse=[], waiting=[], at_risk=[]),
    )

    class HiccupThenRecoverApi:
        def __init__(self):
            self.poll = 0

        def rpc(self, fn, params=None):
            if fn == "lesson_monitor_pending":
                return [rec]
            return {"ok": True}

    api = HiccupThenRecoverApi()
    calls = []

    def fake_process_one(api_obj, row, model, step0, keep_local, prog):
        calls.append(row["recording_id"])
        api_obj.poll += 1
        if api_obj.poll == 1:
            return "failed"  # transient DB timeout inside process_one
        if api_obj.poll == 2:
            raise ApiError(504, "canceling statement due to statement timeout")  # uncaught DB fault
        return "saved"

    monkeypatch.setattr(nightly, "process_one", fake_process_one)

    # Poll 1: transient hiccup outcome -> NOT marked handled in _SEEN
    nightly._run_batch(api, args, {}, "fake-model", FakeProgress, FakeTranscribe)
    assert "rec-db-hiccup-1" not in nightly._SEEN

    # Poll 2: uncaught ApiError timeout -> still NOT marked handled in _SEEN
    try:
        nightly._run_batch(api, args, {}, "fake-model", FakeProgress, FakeTranscribe)
        raise AssertionError("expected ApiError")
    except ApiError:
        pass
    assert "rec-db-hiccup-1" not in nightly._SEEN

    # Poll 3: database recovers -> processed and ONLY NOW marked handled in _SEEN!
    nightly._run_batch(api, args, {}, "fake-model", FakeProgress, FakeTranscribe)
    assert "rec-db-hiccup-1" in nightly._SEEN
    assert calls == ["rec-db-hiccup-1", "rec-db-hiccup-1", "rec-db-hiccup-1"]
    nightly._SEEN.clear()
