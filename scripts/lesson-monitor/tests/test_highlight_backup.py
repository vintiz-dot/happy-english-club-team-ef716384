"""The reception TV's backup for a class highlight (highlight_backup.py, owner 10 Dec 2026). A clip is made here with
PyAV (a moving picture and a tone under noise); a FAKE database and file store stand in. No real child's audio."""
from __future__ import annotations

import io
from fractions import Fraction

import numpy as np
import pytest

import highlight_backup as hb

av = pytest.importorskip("av")


def make_clip(w=320, h=180, secs=4.0, fps=15, sr=44100, sharp_at=2.0, picture_secs=None) -> bytes:
    """mpeg4 + AAC in MP4: a soft blur everywhere except a sharp checkerboard around `sharp_at` seconds."""
    buf = io.BytesIO()
    with av.open(buf, "w", format="mp4") as c:
        vs = c.add_stream("mpeg4", rate=fps)
        vs.width, vs.height, vs.pix_fmt = w, h, "yuv420p"
        a = c.add_stream("aac", rate=sr)
        n = int((picture_secs or secs) * fps)
        yy, xx = np.mgrid[0:h, 0:w]
        for i in range(n):
            t = i / fps
            if abs(t - sharp_at) < 0.35:
                img = (((xx // 8 + yy // 8) % 2) * 200 + 30).astype(np.uint8)
            else:
                img = (np.full((h, w), 120) + 20 * np.sin(xx / 40.0 + t)).astype(np.uint8)
            rgb = np.stack([img, img, img], axis=-1)
            fr = av.VideoFrame.from_ndarray(rgb, format="rgb24")
            fr.pts = i
            for p in vs.encode(fr):
                c.mux(p)
        for p in vs.encode(None):
            c.mux(p)
        rng = np.random.default_rng(1)
        tt = np.arange(int(secs * sr)) / sr
        x = (0.02 * rng.standard_normal(len(tt)) + 0.3 * np.sin(2 * np.pi * 300 * tt) * (np.sin(2 * np.pi * 1.5 * tt) > 0)).astype(np.float32)
        for k in range(0, len(x), 1024):
            fr = av.AudioFrame.from_ndarray(x[k:k + 1024].reshape(1, -1), format="fltp", layout="mono")
            fr.sample_rate, fr.pts, fr.time_base = sr, k, Fraction(1, sr)
            for p in a.encode(fr):
                c.mux(p)
        for p in a.encode(None):
            c.mux(p)
    return buf.getvalue()


SEGS = [{"start": 0.2, "end": 3.0, "text": "Hello my name is Lan and I like elephants because they are big",
         "no_speech_prob": 0.05, "avg_logprob": -0.2, "compression_ratio": 1.2,
         "words": [{"w": w, "start": 0.2 + i * 0.22, "end": 0.4 + i * 0.22, "p": None} for i, w in
                   enumerate("Hello my name is Lan and I like elephants because they are big".split())]},
        {"start": 3.0, "end": 3.9, "text": "Thank you.", "no_speech_prob": 0.9, "avg_logprob": -0.4, "words": []}]


def test_make_picks_the_sharp_still_and_cleans_the_sound():
    clip = make_clip()
    b = hb.make(clip, lambda x16: SEGS)
    assert b["poster"][:2] == b"\xff\xd8" and b["bg"].startswith("data:image/jpeg;base64,")
    assert abs(b["poster_at"] - 2.0) < 0.5           # the sharp moment, not the blur around it
    assert b["portrait"] is False
    assert 3.5 < b["secs"] < 4.5
    assert len(b["level"]) == int(b["secs"] * 10) and set(b["level"]) <= set("0123456789")
    with av.open(io.BytesIO(b["audio"])) as c:       # AAC in MP4, mono, 44.1 kHz: what webOS 3 plays
        s = c.streams.audio[0]
        assert s.codec_context.name == "aac" and s.rate == 44100 and s.channels == 1
    # subtitles: lines of at most 42 characters, every word timed; the engine's "mostly no speech" line left out
    assert [ln["t"] for ln in b["lines"]] == ["Hello my name is Lan and I like elephants", "because they are big"]
    assert all(len(ln["t"]) <= 42 and len(ln["w"]) == len(ln["t"].split()) for ln in b["lines"])


def test_cleaning_lowers_steady_noise_and_evens_the_level():
    sr = 44100
    rng = np.random.default_rng(2)
    t = np.arange(sr * 3) / sr
    speech = 0.05 * np.sin(2 * np.pi * 250 * t) * (t > 1.5)
    noise = 0.01 * rng.standard_normal(len(t))
    y = hb.clean((speech + noise).astype(np.float32), sr)
    quiet, loud = y[: sr], y[2 * sr:]
    ratio_before = np.sqrt(np.mean((speech + noise)[2 * sr:] ** 2)) / np.sqrt(np.mean(noise[:sr] ** 2))
    ratio_after = np.sqrt(np.mean(loud ** 2)) / np.sqrt(np.mean(quiet ** 2))
    assert ratio_after > ratio_before * 2            # the room noise sits lower under the voice
    assert np.max(np.abs(y)) <= 10 ** (-1 / 20) + 1e-6  # never clipped


def test_rotated_phone_clip_gives_an_upright_still():
    rgb = np.zeros((10, 20, 3), np.uint8)
    assert hb._rotate(rgb, 90).shape == (20, 10, 3)
    assert hb._rotate(rgb, 0).shape == (10, 20, 3)


class FakeApi:
    def __init__(self, rows, consent="ok"):
        self.rows = {r["id"]: dict(r) for r in rows}
        self.consent = consent
        self.files, self.rpcs = {}, []

    def select(self, table, q):
        return [dict(r) for r in self.rows.values() if r.get("backup_state") is None]

    def update(self, table, f, values):
        r = self.rows.get(f["id"][3:])
        if r is None:
            return []
        for k, v in f.items():
            if k == "id":
                continue
            if v == "is.null" and r.get(k) is not None:
                return []
            if v.startswith("eq.") and str(r.get(k)) != v[3:]:
                return []
        r.update(values)
        return [r]

    def rpc(self, fn, args):
        self.rpcs.append((fn, args))
        return self.consent

    def download_file(self, bucket, path):
        assert bucket == "class-highlights"
        return self.clip

    def upload(self, path, data, ctype, bucket=None):
        assert bucket == "class-highlights"
        self.files[path] = (ctype, len(data))
        return "stored"


ROW = {"id": "h1", "class_id": "c1", "storage_path": "c1/clip.mp4", "backup_state": None, "backup_at": None}


def test_run_stores_the_files_and_the_row():
    api = FakeApi([ROW]); api.clip = make_clip()
    heard = []
    n = hb.run(api, lambda x: heard.append(len(x)) or SEGS, lambda line: None)
    r = api.rows["h1"]
    assert n == 1 and r["backup_state"] == "ready" and r["backup_error"] is None
    assert set(api.files) == {"c1/backup/h1/v3-poster.jpg", "c1/backup/h1/v3-audio.m4a"}
    assert api.files["c1/backup/h1/v3-audio.m4a"][0] == "audio/mp4" and api.files["c1/backup/h1/v3-poster.jpg"][0] == "image/jpeg"
    assert r["backup"]["poster"].endswith("poster.jpg") and r["backup"]["lines"] and heard  # 16 kHz went to the engine
    assert api.rpcs == [("class_highlight_backup_may_transcribe", {"p_highlight": "h1"})]


def test_without_consent_nothing_goes_to_the_engine():
    api = FakeApi([ROW], consent="consent_missing"); api.clip = make_clip()
    sent = []
    hb.run(api, lambda x: sent.append(1) or SEGS, lambda line: None)
    r = api.rows["h1"]
    assert r["backup_state"] == "ready" and "lines" not in r["backup"] and sent == []


def test_a_broken_clip_is_marked_failed_and_the_next_goes_on():
    rows = [dict(ROW), dict(ROW, id="h2", storage_path="c1/b.mp4")]
    api = FakeApi(rows); clips = {"c1/clip.mp4": b"not a video", "c1/b.mp4": make_clip()}
    api.download_file = lambda bucket, path: clips[path]
    hb.run(api, lambda x: SEGS, lambda line: None)
    assert api.rows["h1"]["backup_state"] == "failed" and api.rows["h1"]["backup_error"]
    assert api.rows["h2"]["backup_state"] == "ready"


def test_a_clip_claimed_by_another_run_is_left_alone():
    api = FakeApi([dict(ROW, backup_state=None)]); api.clip = make_clip()
    api.rows["h1"]["backup_state"] = "working"  # someone else took it after we listed it
    assert hb.run(api, lambda x: SEGS, lambda line: None, rows=[dict(ROW)]) == 0


def test_words_as_the_engine_gives_them_and_as_whisper_does():
    eng = [{"start": 0, "end": 1, "text": "Hi Lan", "words": [{"w": "Hi", "start": 0, "end": 0.4}, {"w": "Lan", "start": 0.5, "end": 1}]}]
    raw = [{"start": 0, "end": 1, "text": "Hi Lan", "words": [{"word": " Hi", "start": 0, "end": 0.4}, {"word": " Lan", "start": 0.5, "end": 1}]}]
    assert hb.caption_lines(eng) == hb.caption_lines(raw) == [{"s": 0, "e": 1, "t": "Hi Lan", "w": [[0, 0.4, "Hi"], [0.5, 1, "Lan"]]}]


def test_a_long_segment_without_word_times_is_split_into_short_timed_lines():
    txt = "Hello everyone, my name is Jessica. Today I talk about the school with my mom and my dad."
    lines = hb.caption_lines([{"start": 10.0, "end": 18.0, "text": txt, "words": []}])
    assert len(lines) > 1 and all(len(ln["t"]) <= 42 for ln in lines)
    assert " ".join(ln["t"] for ln in lines) == txt
    assert lines[0]["s"] == 10.0 and abs(lines[-1]["e"] - 18.0) < 0.02
    assert all(len(ln["w"]) == len(ln["t"].split()) for ln in lines)


def test_a_backup_made_by_an_older_version_is_made_again():
    api = FakeApi([dict(ROW, backup_state="ready", backup_at="2026-12-10T01:23:23Z")]); api.clip = make_clip()
    api.rows["h1"]["backup"] = {"v": 1}
    n = hb.run(api, lambda x: SEGS, lambda line: None, rows=[dict(ROW, backup_state="ready")])
    assert n == 1 and api.rows["h1"]["backup"]["v"] == 3 and api.rows["h1"]["backup_state"] == "ready"


def test_a_clip_whose_picture_stops_early_says_where():
    b = hb.make(make_clip(secs=6.0, picture_secs=2.5, sharp_at=1.5), None)
    assert 2.2 <= b["picture_end"] <= 2.5 and 5.5 < b["secs"] < 6.5
    assert "picture_end" not in hb.make(make_clip(), None)   # a whole clip plays as it is


def test_a_dropped_line_gets_three_goes_before_the_clip_is_given_up_on():
    from supa import ApiError
    api = FakeApi([ROW]); api.clip = make_clip()

    def down(bucket, path):
        raise ApiError(503, "busy")
    good, api.download_file = api.download_file, down
    states = []
    for _ in range(2):
        hb.run(api, lambda x: SEGS, lambda line: None, rows=[dict(api.rows["h1"])])
        states.append((api.rows["h1"]["backup_state"], api.rows["h1"]["backup_error"]))
    assert states == [("working", "no_answer_1"), ("working", "no_answer_2")]
    third = dict(api.rows["h1"])
    api.download_file = good
    assert hb.run(api, lambda x: SEGS, lambda line: None, rows=[dict(third)]) == 1 and api.rows["h1"]["backup_state"] == "ready"
    api.rows["h1"], api.download_file = dict(third), down
    hb.run(api, lambda x: SEGS, lambda line: None, rows=[dict(third)])
    assert (api.rows["h1"]["backup_state"], api.rows["h1"]["backup_error"]) == ("failed", "no_answer_3")
