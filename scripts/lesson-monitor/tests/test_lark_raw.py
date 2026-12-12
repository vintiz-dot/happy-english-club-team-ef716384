"""Lark files sent whole, made into mic tracks on the server (lark_raw.py, owner 5 Dec 2026). Synthetic tones only,
no real audio of a child; a FAKE database and Worker stand in."""
from __future__ import annotations

import hashlib
import io

import numpy as np
import soundfile as sf

import lark_raw as lr


def wav_bytes(x: np.ndarray, sr: int, kind: str = "float") -> tuple[bytes, int]:
    """A WAV in memory and where its samples start (the laptop's dataOffset)."""
    buf = io.BytesIO()
    sf.write(buf, x, sr, format="WAV", subtype="FLOAT" if kind == "float" else "PCM_24")
    b = buf.getvalue()
    return b, b.index(b"data") + 8


class BytesReader:
    def __init__(self, files: dict[str, bytes]):
        self.files, self.reads = files, []

    def read(self, path, start, end):
        self.reads.append((path, start, end))
        return self.files[path][start:end]


def tone(seconds: float, sr: int, hz: float = 440.0, amp: float = 0.5) -> np.ndarray:
    t = np.arange(int(seconds * sr)) / sr
    return (amp * np.sin(2 * np.pi * hz * t)).astype(np.float32)


def layout_of(files: list[tuple[str, np.ndarray, int]], sr: int, kind: str = "float") -> tuple[dict, dict]:
    """files: (path, samples, offsetFrames). Returns the layout and the bytes by path."""
    out, data, end = [], {}, 0
    for path, x, off in files:
        b, at = wav_bytes(x, sr, kind)
        bps = 4 if kind == "float" else 3
        data[path] = b
        out.append({"path": path, "bytes": len(b), "offsetFrames": off, "frames": len(x), "dataOffset": at, "blockAlign": bps,
                    "bytesPerSample": bps, "channels": 1, "isFloat": kind == "float", "bitDepth": 32 if kind == "float" else 24})
        end = max(end, off + len(x))
    out_frames = end * lr.OUT_RATE // sr
    return {"sampleRate": sr, "timelineFrames": end, "outFrames": out_frames, "files": out}, data


def test_parts_join_into_the_whole_resampled_timeline():
    sr = 48000
    a, b = tone(300, sr, 440), tone(200, sr, 1000)
    gap = 5 * sr
    layout, data = layout_of([("r/1/1-A.wav", a, 0), ("r/1/2-B.wav", b, len(a) + gap)], sr)
    reader = BytesReader(data)
    parts = [lr.part_audio(layout, o0, o1, reader) for _, o0, o1 in lr.spans(layout["outFrames"])]
    joined = np.concatenate(parts)
    assert len(joined) == layout["outFrames"]
    whole = np.zeros(layout["timelineFrames"], dtype=np.float64)
    whole[: len(a)] = a
    whole[len(a) + gap:] = b
    from scipy.signal import resample_poly
    ref = resample_poly(whole, 1, 3)[: len(joined)]
    # Away from the very ends, the parts are the whole lesson resampled at once: no seam at a part boundary.
    mid = slice(1000, len(joined) - 1000)
    assert np.max(np.abs(joined[mid] - ref[mid])) < 1e-4
    assert np.max(np.abs(joined[len(a) // 3 + 2000: len(a) // 3 + gap // 3 - 2000])) < 1e-4  # the gap is silence
    # Ranged reads only: no read is bigger than a part's worth of source (plus the filter's context).
    assert max(e - s for _, s, e in reader.reads) <= (lr.CHUNK_FRAMES * 3 + 4 * lr.PAD_OUT * 3) * 4


def test_441_and_24_bit():
    sr = 44100
    x = tone(250, sr, 300)
    layout, data = layout_of([("r/2/1-A.wav", x, 0)], sr, kind="int24")
    parts = [lr.part_audio(layout, o0, o1, BytesReader(data)) for _, o0, o1 in lr.spans(layout["outFrames"])]
    y = np.concatenate(parts)
    assert len(y) == layout["outFrames"]
    from scipy.signal import resample_poly
    ref = resample_poly(x.astype(np.float64), 160, 441)[: len(y)]
    assert np.max(np.abs(y[2000:-2000] - ref[2000:-2000])) < 1e-3


def test_flac_is_deterministic_16k_16bit():
    y = tone(10, 16000)
    a, b = lr.flac16(y), lr.flac16(y)
    assert a == b
    back, sr = sf.read(io.BytesIO(a), dtype="float32")
    assert sr == 16000 and len(back) == len(y)


class FakeApi:
    """recorder_lark_* and lark_raw_* as the server answers them; the Worker's upload and read back."""

    def __init__(self, fail_on=None):
        self.chunks, self.stored, self.calls, self.deleted = {}, {}, [], []
        self.fail_on = fail_on
        self.claims = {}
        self.done = []

    def rpc(self, fn, args=None):
        self.calls.append(fn)
        if self.fail_on and fn == self.fail_on[0]:
            raise self.fail_on[1]
        if fn == "lark_raw_claim":
            if self.claims.get(args["p_id"]):
                return False
            self.claims[args["p_id"]] = True
            return True
        if fn == "lark_raw_done":
            self.done.append((args["p_id"], args["p_error"], args["p_requeue"]))
            return None
        if fn == "recorder_lark_begin":
            return {"chunks": [{"seq": s, "sha256": c["sha"], "confirmed": c["ok"]} for s, c in self.chunks.items()]}
        if fn == "recorder_lark_chunk":
            c = self.chunks.setdefault(args["p_seq"], {"sha": args["p_sha256"], "ok": False, "bytes": args["p_byte_size"]})
            assert c["sha"] == args["p_sha256"], "a part made again must come out the same"
            assert args["p_t_start_ms"] == args["p_seq"] * 240000
            return {"chunk_id": f"c{args['p_seq']}", "storage_path": f"rec/mic1/{args['p_seq']}.flac", "confirmed": c["ok"]}
        if fn == "recorder_lark_confirm":
            seq = int(args["p_chunk"][1:])
            assert self.chunks[seq]["sha"] == args["p_readback_sha256"]
            self.chunks[seq]["ok"] = True
            return None
        if fn == "recorder_lark_finish":
            assert all(c["ok"] for c in self.chunks.values())
            return {"chunks": len(self.chunks), "audio_ms": 0}
        raise AssertionError(fn)

    def upload(self, path, data, content_type="audio/flac"):
        self.stored[path] = data
        return "stored"

    def _download_r2(self, path, bucket=None):
        assert bucket == "class-recorder-audio"
        return self.stored[path]

    # delete_raw goes through the Worker
    class _S:
        def __init__(self, outer):
            self.outer = outer

        def _http(self, method, url, headers, body, timeout=120):
            self.outer.deleted.append(body)
            return 200, b'{"deleted":true}'

    @property
    def s(self):
        return FakeApi._S(self)

    def _h(self, extra=None):
        return dict(extra or {})

    def _retry(self, call):
        return call()


def row_for(sr=48000, seconds=600):
    layout, data = layout_of([("rec/1/1-A.wav", tone(seconds, sr), 0)], sr)
    return {"id": "row1", "recording_id": "rec", "transmitter": 1, "duration_ms": seconds * 1000, "source": {"files": []},
            "layout": layout, "state": "uploaded"}, BytesReader(data)


def test_run_makes_the_track_then_deletes_the_raw_files():
    api = FakeApi()
    row, reader = row_for()
    assert lr.run(api, rows=[row], reader=reader, log=lambda *_: None) == 1
    assert len(api.chunks) == 3 and all(c["ok"] for c in api.chunks.values())  # 10 min = 3 parts
    assert api.calls[-2:] == ["recorder_lark_finish", "lark_raw_done"]
    assert api.done == [("row1", None, False)]
    assert len(api.deleted) == 1 and b"rec/1/1-A.wav" in api.deleted[0]
    # A second look finds the row claimed: nothing is made twice.
    assert lr.run(api, rows=[row], reader=reader, log=lambda *_: None) == 0


def test_resume_skips_confirmed_parts_and_matches_the_rest():
    api = FakeApi()
    row, reader = row_for()
    lr.make_track(api, row, reader, log=lambda *_: None)
    first = {s: c["sha"] for s, c in api.chunks.items()}
    api.chunks[2]["ok"] = False  # the last part was registered but not confirmed when the VM stopped
    api.calls.clear()
    lr.make_track(api, row, reader, log=lambda *_: None)
    assert api.calls.count("recorder_lark_chunk") == 1
    assert {s: c["sha"] for s, c in api.chunks.items()} == first


def test_a_refusal_is_final_a_dropped_line_is_retried():
    from supa import ApiError
    row, reader = row_for(seconds=120)
    api = FakeApi(fail_on=("recorder_lark_begin", ApiError(400, "3 child(ren) enrolled that day have no recording consent on record")))
    lr.run(api, rows=[row], reader=reader, log=lambda *_: None)
    assert api.done[0][2] is False and "consent" in api.done[0][1]
    assert api.deleted == []  # the raw files stay
    api = FakeApi(fail_on=("recorder_lark_chunk", ApiError(0, "network: URLError")))
    lr.run(api, rows=[row], reader=reader, log=lambda *_: None)
    assert api.done[0][2] is True  # back in the queue


def test_too_soon_after_the_lesson_is_a_wait_not_a_refusal():
    """Venus, 10 Dec 2026: the students' mic was in storage a minute after class; its last part was refused as too
    soon (HTTP 400), read as final, and the mic stayed failed and half made."""
    from supa import ApiError
    soon = ApiError(400, "Too soon after the lesson to add this part: try again in a few minutes")
    assert lr._final(soon) is False
    assert lr._final(ApiError(400, "This chunk ends after the transmitter's recording does (1 ms)")) is True  # any other 400 is final
    row, reader = row_for(seconds=600)

    class SoonAtLast(FakeApi):
        refuse = True

        def rpc(self, fn, args=None):
            if fn == "recorder_lark_chunk" and args["p_seq"] == 2 and self.refuse:
                self.calls.append(fn)
                raise soon
            return super().rpc(fn, args)
    api = SoonAtLast()
    assert lr.run(api, rows=[row], reader=reader, log=lambda *_: None) == 0
    assert api.done == [("row1", str(soon)[:500], True)]  # back in the queue
    assert api.deleted == [] and sorted(api.chunks) == [0, 1] and all(c["ok"] for c in api.chunks.values())
    # The next look, its time come: only the last part is made, and the track is finished.
    api.refuse, api.claims, api.done = False, {}, []
    api.calls.clear()
    assert lr.run(api, rows=[row], reader=reader, log=lambda *_: None) == 1
    assert api.calls.count("recorder_lark_chunk") == 1 and api.done == [("row1", None, False)]


def test_rows_not_handed_out_yet_do_not_hold_the_line():
    """lark_raw_claim answers False for a row whose time has not come: the rows behind it are still made, at most
    MAX_ROWS a look."""
    class NotYet(FakeApi):
        def rpc(self, fn, args=None):
            if fn == "lark_raw_claim" and args["p_id"].startswith("early"):
                self.calls.append(fn)
                return False
            return super().rpc(fn, args)
    row, reader = row_for(seconds=120)
    early = [dict(row, id=f"early{i}") for i in range(6)]
    api = NotYet()
    assert lr.run(api, rows=early + [dict(row, id="ripe")], reader=reader, log=lambda *_: None) == 1
    assert api.done == [("ripe", None, False)]
    assert lr.LOOK_ROWS > lr.MAX_ROWS

    class Count(FakeApi):
        def rpc(self, fn, args=None):
            if fn == "recorder_lark_begin":
                self.calls.append(fn)
                return {"chunks": []}
            if fn == "recorder_lark_finish":
                self.calls.append(fn)
                return {}
            return super().rpc(fn, args)
    api = Count()
    many = [dict(row, id=f"r{i}") for i in range(lr.MAX_ROWS + 3)]
    assert lr.run(api, rows=many, reader=reader, log=lambda *_: None) == lr.MAX_ROWS


def test_in_progress_waits_for_a_fresh_upload_only():
    from datetime import datetime, timedelta, timezone

    class Sel:
        def __init__(self, rows):
            self.rows = rows

        def select(self, table, q):
            return self.rows if table == "lark_raw_uploads" else self.tracks

        tracks: list = []
    now = datetime.now(timezone.utc)
    assert lr.in_progress(Sel([{"state": "uploading", "updated_at": now.isoformat()}]), "r") is True
    assert lr.in_progress(Sel([{"state": "uploading", "updated_at": (now - timedelta(hours=7)).isoformat()}]), "r") is False
    assert lr.in_progress(Sel([{"state": "processing", "updated_at": (now - timedelta(hours=7)).isoformat()}]), "r") is True
    assert lr.in_progress(Sel([]), "r") is False
    s = Sel([{"transmitter": 3, "state": "uploading", "updated_at": now.isoformat()}])
    s.tracks = [{"track": "mic3"}]
    assert lr.in_progress(s, "r") is False  # mic3 went back to the parts: its own import is waited for instead


# ---------------------------------------------------------------- a row that keeps failing (12 Dec 2026)
class Queue(FakeApi):
    """lark_raw_claim / lark_raw_done as the database keeps the rows (migrations 20261210210000, 20261211010000): a
    claim clears the error; a row put back keeps the failure's words and its uploaded_at, and updated_at is now."""

    def __init__(self, rows, now=None):
        from datetime import datetime, timezone
        super().__init__()
        self.rows = {r["id"]: r for r in rows}
        self.now = now or datetime.now(timezone.utc)
        self.tried = []

    def rpc(self, fn, args=None):
        if fn == "lark_raw_claim":
            self.calls.append(fn)
            r = self.rows[args["p_id"]]
            if r["state"] != "uploaded":
                return False
            r.update(state="processing", error=None, updated_at=self.now.isoformat())
            self.tried.append(r["id"])
            return True
        if fn == "lark_raw_done":
            self.calls.append(fn)
            r, err = self.rows[args["p_id"]], args["p_error"]
            soon = "too soon after the lesson" in (err or "").lower()
            r.update(state="uploaded" if args["p_requeue"] or soon else "done" if err is None else "failed",
                     error=None if soon else err, updated_at=self.now.isoformat())
            self.done.append((args["p_id"], err, args["p_requeue"]))
            return None
        if fn == "recorder_lark_begin":
            self.calls.append(fn)
            return {"chunks": []}
        if fn == "recorder_lark_finish":
            self.calls.append(fn)
            return {}
        return super().rpc(fn, args)

    def waiting(self):
        """As lark_raw.waiting reads them before run() takes them in turn: the oldest files first."""
        return sorted((dict(r) for r in self.rows.values() if r["state"] in ("uploaded", "processing")),
                      key=lambda r: r["uploaded_at"])

    def look(self, reader, now=None):
        kw = {"now": now} if now is not None else {}
        return lr.run(self, rows=self.waiting(), reader=reader, log=lambda *_: None, **kw)


class GoneReader(BytesReader):
    """The Worker's answer for a raw file that is not in the bucket."""

    def read(self, path, start, end):
        if path not in self.files:
            from supa import ApiError
            raise ApiError(404, "No such file")
        return super().read(path, start, end)


def queue_rows(bad: int, good: int, now):
    """`bad` rows whose raw file is gone (their files arrived first), then `good` rows that can be made."""
    from datetime import timedelta
    row, reader = row_for(seconds=120)
    rows = []
    for i in range(bad + good):
        r = dict(row, id=f"bad{i}" if i < bad else f"good{i - bad}", error=None,
                 uploaded_at=(now - timedelta(minutes=60 - i)).isoformat(), updated_at=(now - timedelta(minutes=60 - i)).isoformat())
        if i < bad:
            r["layout"] = dict(row["layout"], files=[dict(row["layout"]["files"][0], path=f"gone/{i}.wav")])
        rows.append(r)
    return rows, GoneReader(reader.files)


def test_rows_that_keep_failing_do_not_stop_a_newer_upload():
    """Four rows whose raw file is gone were put back with their old place in line, taken first at every look and
    counted as the look's four: the fifth, a good one, was never made."""
    from datetime import datetime, timezone
    lr._TRIES.clear()
    now = datetime.now(timezone.utc)
    rows, reader = queue_rows(bad=lr.MAX_ROWS, good=1, now=now)
    api = Queue(rows)
    made = [api.look(reader) for _ in range(3)]
    assert sum(made) == 1 and api.rows["good0"]["state"] == "done"
    assert made[0] == 1  # in the very first look: a row that fails does not use up one of the look's places
    for i in range(lr.MAX_ROWS):
        assert api.rows[f"bad{i}"]["state"] == "uploaded" and "No such file" in api.rows[f"bad{i}"]["error"]
        assert api.tried.count(f"bad{i}") == 1  # tried a moment ago: not again at the next two looks


def test_rows_put_back_after_a_failure_go_after_the_fresh_ones():
    from datetime import datetime, timedelta, timezone
    lr._TRIES.clear()
    now = datetime.now(timezone.utc)
    rows, reader = queue_rows(bad=2, good=lr.MAX_ROWS + 1, now=now)
    for r in rows[:2]:  # failed an hour ago: due again, and their files are the oldest
        r.update(error="HTTP 404: No such file", updated_at=(now - timedelta(hours=1)).isoformat())
    api = Queue(rows)
    assert api.look(reader) == lr.MAX_ROWS
    assert api.tried == [f"good{i}" for i in range(lr.MAX_ROWS)]  # the look's fill, all fresh
    assert api.look(reader) == 1
    assert api.tried[lr.MAX_ROWS:] == ["good4", "bad0", "bad1"]  # then the last fresh one, then the two tried before


def test_a_row_that_keeps_failing_is_tried_less_often_then_given_up_on():
    """It ends 'failed' with the reason (Admin > Fix it then offers "Ask the laptop to send it again"), so its lesson
    stops waiting for it."""
    from datetime import datetime, timedelta, timezone
    lr._TRIES.clear()
    t = datetime(2026, 12, 12, 13, 0, tzinfo=timezone.utc)
    rows, reader = queue_rows(bad=1, good=0, now=t)
    api = Queue(rows, now=t)
    gaps = []
    for n in range(1, lr.MAX_TRIES + 1):
        assert api.look(reader, now=t) == 0 and api.tried.count("bad0") == n
        if n == lr.MAX_TRIES:
            break
        assert api.rows["bad0"]["state"] == "uploaded" and api.done[-1][2] is True
        gap = lr._gap_s(n)
        gaps.append(gap)
        api.now = t = t + timedelta(seconds=gap - 1)
        assert api.look(reader, now=t) == 0 and api.tried.count("bad0") == n  # one second too early
        api.now = t = t + timedelta(seconds=2)
    assert gaps == sorted(gaps) and gaps[0] == lr.RETRY_GAP_S and gaps[-1] <= lr.RETRY_GAP_MAX_S and gaps[1] == 2 * gaps[0]
    assert api.rows["bad0"]["state"] == "failed" and "No such file" in api.rows["bad0"]["error"]
    assert api.done[-1] == ("bad0", api.rows["bad0"]["error"], False)
    assert "bad0" not in lr._TRIES
    # A person's "Try again" clears the error: the row is fresh again, with all its tries.
    api.rows["bad0"].update(state="uploaded", error=None)
    assert api.look(reader, now=t) == 0 and api.rows["bad0"]["state"] == "uploaded" and lr._TRIES["bad0"] == 1


def test_a_give_up_that_could_not_be_written_is_written_at_the_next_failure():
    """The database did not answer when the row was to be marked failed: the row stays claimed, the claim goes stale
    and is taken again, and the count of its failures is still there."""
    from datetime import datetime, timedelta, timezone
    from supa import ApiError
    lr._TRIES.clear()
    now = datetime.now(timezone.utc)
    rows, reader = queue_rows(bad=1, good=0, now=now)
    rows[0].update(error="HTTP 404: No such file", updated_at=(now - timedelta(hours=2)).isoformat())  # due again

    class Deaf(Queue):
        deaf = True

        def rpc(self, fn, args=None):
            if fn == "lark_raw_done" and self.deaf:
                self.calls.append(fn)
                raise ApiError(0, "network: URLError")
            if fn == "lark_raw_claim" and self.rows[args["p_id"]]["state"] == "processing":
                self.rows[args["p_id"]]["state"] = "uploaded"  # the claim went stale (2 hours): it may be taken again
            return super().rpc(fn, args)
    api = Deaf(rows)
    lr._TRIES["bad0"] = lr.MAX_TRIES - 1
    assert api.look(reader) == 0 and api.rows["bad0"]["state"] == "processing" and lr._TRIES["bad0"] == lr.MAX_TRIES
    api.deaf = False
    assert api.look(reader) == 0 and api.rows["bad0"]["state"] == "failed" and "No such file" in api.rows["bad0"]["error"]
    assert "bad0" not in lr._TRIES


def test_a_stop_and_too_soon_are_not_failures():
    from datetime import datetime, timezone
    from supa import ApiError
    lr._TRIES.clear()
    now = datetime.now(timezone.utc)
    rows, reader = queue_rows(bad=0, good=1, now=now)

    class Soon(Queue):
        def rpc(self, fn, args=None):
            if fn == "recorder_lark_chunk":
                self.calls.append(fn)
                raise ApiError(400, "Too soon after the lesson to add this part: try again in a few minutes")
            return super().rpc(fn, args)
    api = Soon(rows)
    for n in range(1, lr.MAX_TRIES + 3):  # every look tries it again, and it is never given up on
        assert api.look(reader) == 0 and api.tried.count("good0") == n
        assert api.rows["good0"]["state"] == "uploaded" and api.rows["good0"]["error"] is None
    assert lr._TRIES == {}

    stops = iter([False, True])
    api = Queue(queue_rows(bad=0, good=1, now=now)[0])
    assert lr.run(api, rows=api.waiting(), reader=reader, log=lambda *_: None, stopped=lambda: next(stops, True)) == 0
    assert api.rows["good0"]["state"] == "uploaded" and api.rows["good0"]["error"] == "stopped" and lr._TRIES == {}
    assert api.look(reader) == 1  # the next start takes it at once


def test_a_final_refusal_is_not_tried_again():
    from datetime import datetime, timezone
    from supa import ApiError
    lr._TRIES.clear()
    now = datetime.now(timezone.utc)
    rows, reader = queue_rows(bad=0, good=1, now=now)

    class Refused(Queue):
        def rpc(self, fn, args=None):
            if fn == "recorder_lark_begin":
                self.calls.append(fn)
                raise ApiError(400, "3 child(ren) enrolled that day have no recording consent on record")
            return super().rpc(fn, args)
    api = Refused(rows)
    assert api.look(reader) == 0 and api.rows["good0"]["state"] == "failed" and lr._TRIES == {}
    assert api.look(reader) == 0 and api.tried == ["good0"]


def test_waiting_asks_for_the_fresh_rows_first():
    """More than LOOK_ROWS rows put back after a failure must not fill the look's list."""
    asked = {}

    class Sel:
        def select(self, table, q):
            asked.update(q, table=table)
            return []
    assert lr.waiting(Sel()) == []
    assert asked["table"] == "lark_raw_uploads" and "error" in asked["select"].split(",")
    assert asked["order"].split(",")[0] == "error.asc.nullsfirst" and asked["limit"] == str(lr.LOOK_ROWS)


def test_in_progress_stops_waiting_for_a_row_that_still_fails_hours_later():
    from datetime import datetime, timedelta, timezone

    class Sel:
        def __init__(self, rows):
            self.rows = rows

        def select(self, table, q):
            return self.rows if table == "lark_raw_uploads" else []
    now = datetime.now(timezone.utc)
    old, new = (now - timedelta(hours=lr.GIVE_UP_H + 1)).isoformat(), (now - timedelta(hours=1)).isoformat()
    row = {"transmitter": 1, "state": "uploaded", "updated_at": now.isoformat()}
    assert lr.in_progress(Sel([dict(row, uploaded_at=old, error="HTTP 404: No such file")]), "r") is False
    assert lr.in_progress(Sel([dict(row, uploaded_at=new, error="HTTP 404: No such file")]), "r") is True   # still being tried
    assert lr.in_progress(Sel([dict(row, uploaded_at=old, error=None)]), "r") is True       # waiting its turn: never failed
    assert lr.in_progress(Sel([dict(row, uploaded_at=old, error="stopped")]), "r") is True  # the service stopped: no failure
    assert lr.in_progress(Sel([dict(row, uploaded_at="?", error="HTTP 404: No such file")]), "r") is True
    assert lr.in_progress(Sel([dict(row, uploaded_at=old, error="HTTP 404: No such file"), dict(row, transmitter=2)]), "r") is True
