"""Moving the end of a Lark mic track to the next lesson (split_lark_track.py, 7 Dec 2026). Synthetic tones only; a
FAKE database and Worker stand in, doing what recorder_lark_* and recorder_lark_cut (20261208090000) do."""
from __future__ import annotations

import hashlib
import io

import numpy as np
import pytest
import soundfile as sf

import lark_raw
import split_lark_track as sp

SR = 16000
A, B = "venus", "mars"


def flac(x: np.ndarray) -> bytes:
    return lark_raw.flac16(x)


def decode(b: bytes) -> np.ndarray:
    x, _ = sf.read(io.BytesIO(b), dtype="float32")
    return x


class FakeServer:
    def __init__(self, audio: np.ndarray, files: list[dict]):
        self.store: dict[str, bytes] = {}
        self.tracks: dict[tuple, dict] = {}
        self.chunks: dict[tuple, dict] = {}
        total = len(audio) // 16
        for seq, s in enumerate(range(0, total, 240000)):
            e = min(total, s + 240000)
            data = flac(audio[s * 16:e * 16])
            path = f"c/{A}/mic4/{seq:06d}.flac"
            self.store[path] = data
            self.chunks[(A, "mic4", seq)] = {"seq": seq, "storage_path": path, "byte_size": len(data),
                                             "sha256": hashlib.sha256(data).hexdigest(), "t_start_ms": s, "t_end_ms": e,
                                             "confirmed": True}
        self.tracks[(A, "mic4")] = {"track": "mic4", "import_state": "complete", "expected_ms": total, "total_ms": total,
                                    "source": {"files": files, "duration_ms": total}}
        self.fail_upload_once = None

    # --- the Api surface split_lark_track uses
    def select(self, table, q):
        rid = q["recording_id"][3:]
        tr = q["track"][3:]
        if table == "class_recording_tracks":
            t = self.tracks.get((rid, tr))
            return [dict(t)] if t else []
        return sorted([dict(c) for (r, t, _), c in self.chunks.items() if r == rid and t == tr], key=lambda c: c["seq"])

    def download(self, path):
        return self.store[path]

    def _download_r2(self, path, bucket):
        return self.store[path]

    def upload(self, path, data, ct):
        if self.fail_upload_once == path:
            self.fail_upload_once = None
            raise RuntimeError("network: dropped")
        assert path not in self.store, "never overwrites"
        self.store[path] = data
        return "stored"

    def rpc(self, fn, a):
        if fn == "recorder_lark_begin":
            key = (a["p_recording"], f"mic{a['p_transmitter']}")
            t = self.tracks.get(key)
            if t and t["import_state"] == "complete":
                raise RuntimeError("Transmitter 4 is already added to this lesson")
            if not t:
                self.tracks[key] = {"track": key[1], "import_state": "importing", "expected_ms": a["p_duration_ms"],
                                    "source": a["p_source"]}
            else:
                assert t["source"] == a["p_source"] and t["expected_ms"] == a["p_duration_ms"]
            return {"chunks": [{"seq": c["seq"], "confirmed": c["confirmed"]} for (r, tr, _), c in self.chunks.items() if (r, tr) == key]}
        if fn == "recorder_lark_chunk":
            key = (a["p_recording"], f"mic{a['p_transmitter']}", a["p_seq"])
            assert a["p_t_start_ms"] == a["p_seq"] * 240000 and a["p_t_end_ms"] - a["p_t_start_ms"] <= 240000
            c = self.chunks.setdefault(key, {"seq": a["p_seq"], "storage_path": f"c/{key[0]}/{key[1]}/{a['p_seq']:06d}.flac",
                                             "byte_size": a["p_byte_size"], "sha256": a["p_sha256"],
                                             "t_start_ms": a["p_t_start_ms"], "t_end_ms": a["p_t_end_ms"], "confirmed": False})
            assert c["sha256"] == a["p_sha256"], "different audio"
            return {"chunk_id": key, "storage_path": c["storage_path"], "confirmed": c["confirmed"]}
        if fn == "recorder_lark_confirm":
            c = self.chunks[a["p_chunk"]]
            assert self.store.get(c["storage_path"]) is not None and a["p_readback_sha256"] == c["sha256"]
            c["confirmed"] = True
            return True
        if fn == "recorder_lark_finish":
            key = (a["p_recording"], f"mic{a['p_transmitter']}")
            cs = sorted([c for (r, tr, _), c in self.chunks.items() if (r, tr) == key], key=lambda c: c["seq"])
            assert all(c["confirmed"] for c in cs) and [c["seq"] for c in cs] == list(range(len(cs)))
            assert all(x["t_end_ms"] == y["t_start_ms"] for x, y in zip(cs, cs[1:]))
            assert abs(cs[-1]["t_end_ms"] - self.tracks[key]["expected_ms"]) <= 1000
            self.tracks[key]["import_state"] = "complete"
            self.tracks[key]["total_ms"] = cs[-1]["t_end_ms"]
            return {}
        if fn == "recorder_lark_cut":
            key = (a["p_recording"], a["p_track"])
            t = self.tracks[key]
            keep = a["p_keep_ms"]
            last = (keep - 1) // 240000
            if t["import_state"] == "importing" and t["expected_ms"] == keep:
                c = self.chunks[(*key, last)]
                return {"chunk_id": (*key, last), "storage_path": c["storage_path"], "confirmed": c["confirmed"]}
            assert t["import_state"] == "complete"
            removed = [k for k in self.chunks if k[:2] == key and k[2] >= last]
            for k in removed:
                del self.chunks[k]
            path = f"c/{key[0]}/{key[1]}/{900000 + last:06d}.flac"
            self.chunks[(*key, last)] = {"seq": last, "storage_path": path, "byte_size": a["p_last_byte_size"],
                                         "sha256": a["p_last_sha256"], "t_start_ms": last * 240000, "t_end_ms": keep, "confirmed": False}
            t.update(import_state="importing", expected_ms=keep,
                     source={**t["source"], "files": [f for f in t["source"]["files"] if f["offset_ms"] < keep]})
            return {"chunk_id": (*key, last), "storage_path": path, "confirmed": False, "removed": removed}
        raise AssertionError(fn)


def tone(ms: int, hz: float) -> np.ndarray:
    t = np.arange(ms * 16) / SR
    return (0.4 * np.sin(2 * np.pi * hz * t)).astype(np.float32)


def setup(tmp_path):
    at = 4711740 // 10  # same shape, shorter: a cut inside a part, the moved part not on a part boundary
    first, second = tone(at, 300), tone(436150, 900)
    files = [{"name": "a.wav", "offset_ms": 0}, {"name": "b.wav", "offset_ms": 200000}, {"name": "c.wav", "offset_ms": at},
             {"name": "d.wav", "offset_ms": at + 300000}]
    srv = FakeServer(np.concatenate([first, second]), files)
    return srv, at, first, second


def run(srv, at, tmp_path):
    t = srv.select("class_recording_tracks", {"recording_id": f"eq.{A}", "track": "eq.mic4"})[0]
    parts = sp.Parts(srv, srv.select("class_recording_chunks", {"recording_id": f"eq.{A}", "track": "eq.mic4"}))
    if t["import_state"] == "complete":
        sp.move_part(srv, parts, t, at, B, 4, log=lambda *_: None)
    sp.cut(srv, parts, A, "mic4", at, str(tmp_path), log=lambda *_: None)


def track_audio(srv, rid):
    cs = sorted([c for (r, t, _), c in srv.chunks.items() if (r, t) == (rid, "mic4")], key=lambda c: c["seq"])
    return np.concatenate([decode(srv.store[c["storage_path"]]) for c in cs])


def test_the_end_moves_and_the_first_track_is_cut(tmp_path):
    srv, at, first, second = setup(tmp_path)
    run(srv, at, tmp_path)
    assert srv.tracks[(B, "mic4")]["import_state"] == "complete"
    assert srv.tracks[(B, "mic4")]["expected_ms"] == 436150
    assert [f["offset_ms"] for f in srv.tracks[(B, "mic4")]["source"]["files"]] == [0, 300000]
    moved = track_audio(srv, B)
    assert len(moved) == len(second) and np.max(np.abs(moved - second)) < 2e-4
    a = srv.tracks[(A, "mic4")]
    assert a["import_state"] == "complete" and a["total_ms"] == at
    assert [f["name"] for f in a["source"]["files"]] == ["a.wav", "b.wav"]
    kept = track_audio(srv, A)
    assert len(kept) == len(first) and np.max(np.abs(kept - first)) < 2e-4
    assert not list(tmp_path.iterdir()), "the kept part is deleted after"


def test_a_failure_after_the_cut_carries_on_from_the_saved_part(tmp_path):
    srv, at, first, _ = setup(tmp_path)
    last = (at - 1) // 240000
    srv.fail_upload_once = f"c/{A}/mic4/{900000 + last:06d}.flac"
    with pytest.raises(RuntimeError):
        run(srv, at, tmp_path)
    assert srv.tracks[(A, "mic4")]["import_state"] == "importing"
    assert len(list(tmp_path.iterdir())) == 1
    run(srv, at, tmp_path)  # the second run: the old parts are gone, the saved part is used
    kept = track_audio(srv, A)
    assert len(kept) == len(first) and np.max(np.abs(kept - first)) < 2e-4


def test_the_cut_must_be_where_a_file_begins(tmp_path):
    srv, at, _, _ = setup(tmp_path)
    with pytest.raises(SystemExit):
        run(srv, at + 5, tmp_path)
