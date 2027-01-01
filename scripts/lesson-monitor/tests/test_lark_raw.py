"""Lark files sent whole, made into mic tracks on the server (lark_raw.py, owner 5 Dec 2026). Synthetic tones only,
no real audio of a child; a FAKE database and Worker stand in."""
from __future__ import annotations

import hashlib
import io

import numpy as np
import pytest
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


@pytest.fixture(autouse=True)
def _no_row_is_waiting(monkeypatch):
    monkeypatch.setattr(lr, "_LATER", {})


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


def test_four_broken_uploads_do_not_block_fifth_good_one_and_set_aside_after_three_tries():
    """Step 8 (HEC app check, 31 Dec 2026): with four broken test uploads in the queue, a fifth good one finishes
    immediately (within 10 minutes), and failing uploads are set aside after 3 tries."""
    from supa import ApiError

    good_row, reader = row_for(seconds=120)
    bad_rows = [dict(good_row, id=f"bad{i}", recording_id=f"rec-bad-{i}", tries=0) for i in range(4)]
    fifth_good = dict(good_row, id="good5", recording_id="rec-good-5", tries=0)

    class FourBadThenGoodApi(FakeApi):
        def rpc(self, fn, args=None):
            if fn == "recorder_lark_chunk" and str((args or {}).get("p_recording", "")).startswith("rec-bad-"):
                self.calls.append(fn)
                raise ApiError(0, "network: short read of a raw Lark file")
            return super().rpc(fn, args)

    # Pass 1: 4 broken uploads fail (try 1/3, requeued), and the 5th good upload STILL finishes in the very same pass!
    api1 = FourBadThenGoodApi()
    assert lr.run(api1, rows=bad_rows + [fifth_good], reader=reader, log=lambda *_: None) == 1
    assert ("good5", None, False) in api1.done
    for i in range(4):
        assert bad_rows[i]["tries"] == 1
        assert any(pid == f"bad{i}" and req is True for pid, _, req in api1.done)

    # Pass 2: try 2/3 -> still retried once more
    api2 = FourBadThenGoodApi()
    assert lr.run(api2, rows=bad_rows, reader=reader, log=lambda *_: None) == 0
    for i in range(4):
        assert bad_rows[i]["tries"] == 2
        assert any(pid == f"bad{i}" and req is True for pid, _, req in api2.done)

    # Pass 3: try 3/3 -> set aside permanently (p_requeue=False)!
    api3 = FourBadThenGoodApi()
    assert lr.run(api3, rows=bad_rows, reader=reader, log=lambda *_: None) == 0
    for i in range(4):
        assert bad_rows[i]["tries"] == 3
        assert any(pid == f"bad{i}" and req is False for pid, _, req in api3.done)


def test_a_file_store_that_does_not_answer_is_waited_for_not_counted():
    """A few minutes without the file store set a good upload aside (one look a minute, three tries)."""
    from supa import ApiError
    row, reader = row_for(seconds=120)
    t, down, api = [0.0], [True], FakeApi()

    class Store:
        def read(self, *a):
            if down[0]:
                raise ApiError(503, "busy")
            return reader.read(*a)
    for minute in range(20):
        t[0] = minute * 60.0
        api.claims = {}
        assert lr.run(api, rows=[row], reader=Store(), log=lambda *_: None, clock=lambda: t[0]) == 0
    assert api.done and {(e, req) for _, e, req in api.done} == {("stopped", True)} and int(row.get("tries") or 0) == 0
    assert len(api.done) == 3                         # minutes 0, 1 and 6; the next would be 21: no hot loop
    down[0], t[0], api.claims = False, 3600.0, {}
    assert lr.run(api, rows=[row], reader=Store(), log=lambda *_: None, clock=lambda: t[0]) == 1 and lr._LATER == {}
