"""The teacher's hold and "Transcribe again" on the VM (owner, 30 Nov 2026; 20261130190000): multimic.should_wait waits
while lesson_monitor_on_hold says so, and rerun_requests.readmit lets --watch take a lesson a second time when a person
asked for it, once per request. A FAKE database; made-up ids only."""
from __future__ import annotations

from datetime import datetime, timezone
from types import SimpleNamespace

import multimic
import nightly
import rerun_requests
from supa import ApiError

REC, REC2 = "11111111-0000-4000-8000-000000000001", "22222222-0000-4000-8000-000000000002"
ROW = {"recording_id": REC, "class_id": "c1", "session_id": "s1", "session_date": "2026-11-29",
       "scheduled_start": "2026-11-29T10:30:00Z", "scheduled_end": "2026-11-29T12:30:00Z"}
NOW = datetime(2026, 11, 29, 13, 0, tzinfo=timezone.utc)


class HoldApi:
    def __init__(self, hold=False, in_progress=False, board=(), error=None):
        self.hold, self.ip, self.board, self.error, self.calls = hold, in_progress, list(board), error, []

    def rpc(self, fn, args=None):
        self.calls.append(fn)
        if fn == "lesson_monitor_on_hold":
            if self.error:
                raise self.error
            assert args == {"p_recording": REC}
            return self.hold
        return {"recorder_mic_import_in_progress": self.ip, "lesson_monitor_mic_map": self.board}[fn]

    def select(self, table, q):
        return []


def test_a_hold_keeps_the_lesson_waiting():
    assert multimic.should_wait(HoldApi(hold=True), ROW, NOW) == "teacher_hold"


def test_released_or_lapsed_hold_lets_it_start():
    assert multimic.should_wait(HoldApi(hold=False), ROW, NOW) is None


def test_an_import_running_is_said_first():
    api = HoldApi(hold=True, in_progress=True)
    assert multimic.should_wait(api, ROW, NOW) == "lark_import_in_progress"


def test_a_hold_waits_even_when_the_mic_board_would_not():
    seat = [{"student_id": "k", "mic": "mic1", "at": "2026-11-29T10:25:00Z"}]
    late = datetime(2026, 11, 29, 19, 0, tzinfo=timezone.utc)      # past the board's own 6 h wait
    assert multimic.should_wait(HoldApi(board=seat), ROW, late) is None
    assert multimic.should_wait(HoldApi(hold=True, board=seat), ROW, late) == "teacher_hold"


def test_no_migration_or_any_error_never_holds():
    assert multimic.on_hold(HoldApi(error=ApiError(404, "Could not find the function")), REC) is False
    assert multimic.on_hold(HoldApi(error=ConnectionError("reset")), REC) is False
    assert multimic.on_hold(HoldApi(hold=None), REC) is False       # only a real true holds


# ------------------------------------------------------------------ --watch takes a requested lesson again
class RunsApi:
    def __init__(self, runs, error=None):
        self.runs, self.error, self.asked = runs, error, []

    def select(self, table, q):
        self.asked.append((table, q))
        if self.error:
            raise self.error
        assert table == "lesson_monitor_runs" and q["reason"] == "eq.rerun_requested" and q["outcome"] == "eq.failed"
        return [r for r in self.runs if f"{r['recording_id']}" in q["recording_id"]]


def test_a_request_readmits_a_lesson_once():
    seen, honoured = {REC, REC2}, set()
    pending = [{"recording_id": REC, "last_outcome": "failed"}, {"recording_id": REC2, "last_outcome": None}]
    api = RunsApi([{"recording_id": REC, "at": "2026-11-30T04:00:00+00:00"}])
    assert rerun_requests.readmit(api, pending, seen, honoured) == [REC]
    assert seen == {REC2}
    assert api.asked[0][1]["recording_id"] == f"in.({REC})"        # only failed, already-seen lessons are asked about
    # taken again and stopped without a new run: the same request is not honoured a second time
    seen.add(REC)
    assert rerun_requests.readmit(api, pending, seen, honoured) == [] and REC in seen
    # a NEW request (another time) is
    api.runs = [{"recording_id": REC, "at": "2026-11-30T06:00:00+00:00"}]
    assert rerun_requests.readmit(api, pending, seen, honoured) == [REC] and REC not in seen


def test_nothing_to_ask_and_errors_readmit_nothing():
    api = RunsApi([], error=ApiError(401, "no"))
    seen = {REC}
    assert rerun_requests.readmit(api, [{"recording_id": REC, "last_outcome": "report_made"}], seen, set()) == []
    assert api.asked == []                                          # not failed: not even asked
    assert rerun_requests.readmit(api, [{"recording_id": REC, "last_outcome": "failed"}], seen, set()) == [] and seen == {REC}
    assert rerun_requests.readmit(api, [{"recording_id": REC2, "last_outcome": "failed"}], seen, set()) == []


class BatchApi:
    """Just enough of the database for one --watch batch that takes nothing: the request is read, the lesson leaves
    _SEEN, and (held by the teacher again) waits for the next poll."""

    def __init__(self):
        self.calls = []

    def rpc(self, fn, args=None):
        self.calls.append(fn)
        if fn == "lesson_monitor_pending":
            return [dict(ROW, last_outcome="failed", consent_ok=True, pilot_teacher_taught=True,
                         delete_after="2026-12-19T10:00:00Z", started_at="2026-11-29T10:29:00Z", pre_start_ms=0)]
        if fn == "recorder_mic_import_in_progress":
            return False
        if fn == "lesson_monitor_on_hold":
            return True
        raise AssertionError(fn)

    def select(self, table, q):
        self.calls.append(table)
        if table == "lesson_monitor_runs":
            return [{"recording_id": REC, "at": "2026-11-30T04:00:00+00:00"}]
        return []


def test_the_watch_loop_takes_a_requested_lesson_up_again(monkeypatch):
    monkeypatch.setattr(nightly, "_SEEN", {REC})
    monkeypatch.setattr(nightly, "_RERUN_HONOURED", set())
    api = BatchApi()
    a = SimpleNamespace(watch=True, list=False, no_upload=False, max_lessons=3, until="07:00", class_ids=None, day=None)
    nightly._run_batch(api, a, {}, object(), None, None)
    assert "lesson_monitor_runs" in api.calls and "lesson_monitor_on_hold" in api.calls   # re-admitted, then looked at
    assert "lesson_monitor_begin" not in api.calls and REC not in nightly._SEEN            # held: next poll again
