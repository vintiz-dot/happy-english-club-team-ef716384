"""Lark mics are added beside the report (lark_lane.py; owner, 10 Dec 2026: "uploading is more important than
transcribing"). FAKE queue and database only; the real lark_raw.run is used where the stop is checked."""
from __future__ import annotations

import threading
import time

import lark_lane
import lark_raw
import supa


def sleep_until(done, seconds: float, step: float = 0.01) -> bool:
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if done():
            return True
        time.sleep(step)
    return bool(done())


class FakeRaw:
    """lark_raw as the lane sees it: rows waiting, and run() that makes them part by part."""

    def __init__(self, rows=(), part_s=0.0, parts=1):
        self.rows, self.part_s, self.parts = list(rows), part_s, parts
        self.runs, self.made, self.put_back, self.fail_waiting, self.fail_run = [], [], [], 0, 0

    def waiting(self, api):  # noqa: ARG002
        if self.fail_waiting:
            self.fail_waiting -= 1
            raise RuntimeError("the database did not answer")
        return list(self.rows)

    def run(self, api, log, stopped, rows):  # noqa: ARG002
        self.runs.append([r["id"] for r in rows])
        if self.fail_run:
            self.fail_run -= 1
            raise ValueError("a look that went wrong")
        n = 0
        for r in rows:
            for _ in range(self.parts):
                if stopped():
                    self.put_back.append(r["id"])
                    return n
                time.sleep(self.part_s)
            self.rows = [x for x in self.rows if x["id"] != r["id"]]
            self.made.append(r["id"])
            n += 1
        return n


def lane_of(raw, **kw):
    logs = []
    return lark_lane.Lane(api=object(), log=logs.append, raw=raw, look_s=kw.pop("look_s", 0.01), **kw), logs


def test_a_mic_is_made_while_the_main_thread_is_busy_with_a_report():
    """Venus, 10 Dec 2026: transmitters 2 and 3 were up at 21:39 and 21:51 and were added 50 and 42 minutes later,
    after the report. The lane makes them while the main thread is still at its report."""
    raw = FakeRaw()
    lane, logs = lane_of(raw)
    lane.start()
    report_running = threading.Event()
    report_running.set()                      # the main thread is inside a long report and never looks
    raw.rows.append({"id": "venus-mic2"})     # the laptop finishes the upload
    assert sleep_until(lambda: raw.made == ["venus-mic2"], 2), "the mic waited for the report"
    assert report_running.is_set()
    raw.rows.append({"id": "venus-mic3"})
    assert sleep_until(lambda: raw.made == ["venus-mic2", "venus-mic3"], 2)
    assert lane.made == 2 and any("mic track(s) made" in line for line in logs)
    assert lane.stop(2)


def test_nothing_waiting_is_quiet_and_costs_one_read_a_look():
    raw = FakeRaw()
    lane, logs = lane_of(raw)
    assert lane.look() == 0 and raw.runs == [] and logs == []


def test_a_look_that_goes_wrong_never_ends_the_lane():
    raw = FakeRaw([{"id": "a"}])
    raw.fail_waiting, raw.fail_run = 2, 1
    lane, logs = lane_of(raw)
    lane.start()
    assert sleep_until(lambda: raw.made == ["a"], 2), "the lane gave up after an error"
    assert lane.alive()
    assert "lark lane: error_valueerror" in logs          # by its type only: no message, no ids
    assert lane.stop(2) and not lane.alive()


def test_a_stopping_service_puts_the_mic_in_hand_back_in_line():
    """The updater, Control center's restart and a reboot stop the service. A row killed in the middle stays
    'processing' for 2 hours; asked to stop, the lane ends before the next part and the row is put back."""
    raw = FakeRaw([{"id": "jupiter-mic3"}], part_s=0.02, parts=500)   # 10 s of parts: it cannot finish
    lane, _ = lane_of(raw)
    lane.start()
    assert sleep_until(lambda: lane.busy, 2)
    t0 = time.monotonic()
    assert lane.stop(5), "the lane did not end"
    assert time.monotonic() - t0 < 2, "it waited for the whole mic instead of the part in hand"
    assert raw.put_back == ["jupiter-mic3"] and raw.made == []
    assert not lane.alive()
    before = len(raw.runs)
    time.sleep(0.05)
    assert len(raw.runs) == before, "a stopped lane looked again"


def test_the_real_run_puts_the_row_back_when_the_lane_is_stopped(monkeypatch):
    """lark_raw.run itself, with the lane's own `stopped`: the row is requeued, not failed, not left claimed."""
    calls = []

    class Api:
        def rpc(self, fn, args=None):
            calls.append((fn, dict(args or {})))
            return True

    lane = lark_lane.Lane(api=Api(), log=lambda *_: None, raw=lark_raw)

    def make_track(api, row, reader, log, stopped):  # noqa: ARG001
        lane._stop.set()                              # the service is told to stop while this mic is being made
        if stopped():
            raise InterruptedError("stopped")
        raise AssertionError("the lane's stop was not seen")

    monkeypatch.setattr(lark_raw, "make_track", make_track)
    n = lark_raw.run(lane.api, lambda *_: None, lane.stopped, [{"id": "r1", "recording_id": "x", "transmitter": 3},
                                                              {"id": "r2", "recording_id": "x", "transmitter": 4}])
    assert n == 0
    assert calls == [("lark_raw_claim", {"p_id": "r1"}),
                     ("lark_raw_done", {"p_id": "r1", "p_error": "stopped", "p_requeue": True})], calls


def test_the_kill_switch_stops_the_lane_like_everything_else():
    raw = FakeRaw([{"id": "a"}])
    on = {"stop": True}
    lane, _ = lane_of(raw, stopped=lambda: on["stop"])
    assert lane.look() == 0 and raw.runs == []
    on["stop"] = False
    assert lane.look() == 1 and raw.made == ["a"]

    def broken():
        raise OSError("the STOP file cannot be read")
    lane2, _ = lane_of(FakeRaw([{"id": "b"}]), stopped=broken)
    assert lane2.stopped() is True and lane2.look() == 0


def test_more_than_one_fill_is_taken_without_waiting_for_the_next_look():
    """lark_raw makes at most MAX_ROWS a look; five transmitters after class must not wait a minute for the fifth."""
    class Fill(FakeRaw):
        def run(self, api, log, stopped, rows):
            return super().run(api, log, stopped, rows[:2])
    raw = Fill([{"id": str(i)} for i in range(5)])
    lane, _ = lane_of(raw, look_s=30)          # a look every 30 s: only "again at once" can finish in time
    lane.start()
    assert sleep_until(lambda: len(raw.made) == 5, 2), raw.made
    assert lane.stop(2)


def test_the_main_loop_leaves_lark_to_a_living_lane_and_takes_it_back_from_a_dead_one(monkeypatch):
    import nightly
    seen = []
    monkeypatch.setattr(lark_raw, "waiting", lambda api, limit=24: seen.append("waiting") or [])
    raw = FakeRaw()
    lane, _ = lane_of(raw)
    monkeypatch.setattr(nightly, "LANE", lane.start())
    nightly._lark_raw(object())
    assert seen == [], "the main loop made Lark tracks while the lane does"
    lane.stop(2)
    nightly._lark_raw(object())
    assert seen == ["waiting"], "a dead lane's work was not taken back"
    monkeypatch.setattr(nightly, "LANE", None)
    nightly._lark_raw(object())
    assert seen == ["waiting", "waiting"]


def test_sigterm_stops_the_lane_first_then_ends_as_before(monkeypatch):
    import os
    import signal
    raw = FakeRaw([{"id": "a"}], part_s=0.02, parts=500)
    lane, logs = lane_of(raw)
    lane.start()
    assert sleep_until(lambda: lane.busy, 2)
    done = []
    set_to = {}
    monkeypatch.setattr(signal, "signal", lambda s, h: set_to.__setitem__(s, h))
    monkeypatch.setattr(os, "kill", lambda pid, s: done.append((pid == os.getpid(), s, lane.alive(), list(raw.put_back))))
    handler = lark_lane.on_terminate(lane, logs.append, wait_s=5)
    assert set_to[signal.SIGTERM] is handler
    handler(signal.SIGTERM, None)
    # By the time the service ends itself, the row is back in line and the default ending is restored.
    assert done == [(True, signal.SIGTERM, False, ["a"])], done
    assert set_to[signal.SIGTERM] is signal.SIG_DFL
    assert any("putting the mic in hand back in line" in line for line in logs)


def test_two_threads_at_an_expired_token_refresh_it_once():
    """The lane shares the main thread's sign-in. Supabase refresh tokens are single use: two refreshes with the
    same one would end the session."""
    used = []

    def transport(method, url, headers, body, timeout=120):  # noqa: ARG001
        import json
        used.append(json.loads(body)["refresh_token"])
        time.sleep(0.05)                                    # both threads are inside the window
        return 200, json.dumps({"access_token": f"t{len(used)}", "refresh_token": f"r{len(used)}", "expires_in": 3600}).encode()

    s = supa.Session("https://x.supabase.co", "anon", transport=transport)
    s._token, s._refresh, s._exp = "old", "r0", time.time() - 1
    got = []
    ts = [threading.Thread(target=lambda: got.append(s.token())) for _ in range(4)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert used == ["r0"], f"the same refresh token was used {len(used)} times"
    assert got == ["t1"] * 4


def test_a_real_sigterm_in_a_real_process(tmp_path):
    """The whole stop, in a process of its own: SIGTERM arrives while a mic is being made and the main thread sleeps
    (as it does while the updater works). The row is put back first; the process then dies of the signal as before."""
    import os
    import signal
    import subprocess
    import sys
    import pytest
    if os.name == "nt":
        pytest.skip("the server is Linux; Windows has no SIGTERM to deliver")
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    marks = tmp_path / "marks.txt"
    code = f"""
import sys, time
sys.path.insert(0, {here!r})
import lark_lane
marks = open({str(marks)!r}, "a", buffering=1)
class Raw:
    def waiting(self, api): return [{{"id": "a"}}]
    def run(self, api, log, stopped, rows):
        marks.write("making\\n")
        while not stopped(): time.sleep(0.02)
        marks.write("put back\\n")
        return 0
lane = lark_lane.Lane(object(), lambda line: marks.write(line + "\\n"), raw=Raw(), look_s=0.01).start()
lark_lane.on_terminate(lane, lambda line: marks.write(line + "\\n"))
marks.write("ready\\n")
time.sleep(30)
marks.write("the main thread went on\\n")
"""
    p = subprocess.Popen([sys.executable, "-c", code])
    try:
        # Both marks: the lane's thread writes "making" before the main thread has installed the handler, and a
        # signal sent in between ends the process the plain way (seen 4 runs in 6 on a busy machine, 11 Dec 2026).
        assert sleep_until(lambda: marks.exists() and {"making", "ready"} <= set(marks.read_text().splitlines()), 10)
        p.send_signal(signal.SIGTERM)
        assert p.wait(10) == -signal.SIGTERM, "the service did not end of the signal, as it always did"
    finally:
        if p.poll() is None:
            p.kill()
    said = marks.read_text().splitlines()
    assert "put back" in said and "the main thread went on" not in said, said
    assert said.index("lark lane: the service is stopping; putting the mic in hand back in line") < said.index("put back")
