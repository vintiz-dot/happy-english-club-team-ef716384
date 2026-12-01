"""Phone recordings uploaded under Record & transcripts and transcribed by the lesson engine (phone_uploads.py,
owner 1 Dec 2026). A FAKE database and Worker stand in: no network, no real audio of a child."""
from __future__ import annotations

import io
import json

import numpy as np
import pytest
import soundfile as sf

import phone_uploads as pu
from supa import Api, AudioGone, Session

LESSON = {"session_id": "lesson-1", "by": "teacher-1", "at": "2026-12-01T00:00:00Z"}


class Stop(Exception):
    pass


class FakeApi:
    """class_transcripts rows in memory; update() applies PostgREST eq. filters exactly like the server."""

    def __init__(self, rows):
        self.rows = {r["id"]: dict(r) for r in rows}
        self.calls, self.downloads, self.updates = [], [], []
        self.audio = b"audio-bytes"
        self.analysis_after = {"overview": "new"}  # what analyze-transcript leaves in `analysis`

    def select(self, table, query):
        assert table == "class_transcripts"
        out = []
        for r in self.rows.values():
            ok = all(str(r.get(k)) == v[3:] for k, v in query.items() if k in ("id", "status", "processing_stage", "source_format"))
            if ok:
                out.append(dict(r))
        return out

    def update(self, table, filters, values):
        assert table == "class_transcripts"
        self.updates.append((dict(filters), dict(values)))
        changed = []
        for r in self.rows.values():
            if all(str(r.get(k)) == v[3:] for k, v in filters.items()):
                r.update(values)
                changed.append(dict(r))
        return changed

    def download_file(self, bucket, path):
        self.downloads.append((bucket, path))
        return self.audio

    def function(self, name, args):
        self.calls.append((name, args))
        # what transcribe-lesson-audio + analyze-transcript do to the row, at once
        r = self.rows[args["transcript_id"]]
        r.update(status="analyzed", processing_stage="completed", analysis=dict(self.analysis_after))
        return {"success": True, "queued": True}


def queued(**kw):
    row = {"id": "t1", "class_id": "c1", "audio_storage_path": "c1/a.m4a", "audio_mime_type": "audio/x-m4a",
           "status": "processing", "processing_stage": pu.QUEUED, "source_format": "audio",
           "analysis": {"session_match": LESSON}, "created_at": "2026-12-01T00:00:00Z"}
    row.update(kw)
    return row


@pytest.fixture
def no_decode(monkeypatch):
    monkeypatch.setattr(pu, "decode16k", lambda data: np.zeros(pu.SR * 90, dtype=np.float32))


def engine(segs):
    seen = []

    def run(x):
        seen.append(len(x))
        return segs
    run.seen = seen
    return run


SEGS = [{"start": 3.0, "end": 5.5, "text": "  Open your  books.  ", "words": [{"w": 1}]},
        {"start": 0.5, "end": 2.0, "text": "Good evening, class."},
        {"start": 6.0, "end": 7.0, "text": ""},
        {"start": float("nan"), "end": 8.0, "text": "lost"}]


def test_a_queued_recording_is_transcribed_by_the_engine_and_filed_under_its_lesson(no_decode):
    api, logs = FakeApi([queued()]), []
    run = engine(SEGS)
    assert pu.process_one(api, api.rows["t1"], run, logs.append, sleep=lambda s: None) == "done"
    assert api.downloads == [("class-recordings", "c1/a.m4a")]
    assert run.seen == [pu.SR * 90]
    name, args = api.calls[0]
    assert name == "transcribe-lesson-audio"
    assert args == {"transcript_id": "t1", "duration": 90,
                    "segments": [{"start": 0.5, "end": 2.0, "text": "Good evening, class."},
                                 {"start": 3.0, "end": 5.5, "text": "Open your books."}]}
    # the claim was conditional on the row still waiting
    assert api.updates[0][0] == {"id": "eq.t1", "processing_stage": f"eq.{pu.QUEUED}"}
    assert api.updates[0][1]["processing_stage"] == pu.WORKING
    # the analysis rewrote `analysis`; the uploader's lesson is put back, session_id never written
    assert api.rows["t1"]["analysis"] == {"overview": "new", "session_match": LESSON}
    assert all("session_id" not in v for _, v in api.updates)
    assert not any("Good evening" in line or "books" in line for line in logs)  # codes and counts only


def test_a_row_someone_else_took_is_left_alone(no_decode):
    api = FakeApi([queued(processing_stage=pu.WORKING)])
    assert pu.process_one(api, queued(), engine(SEGS), lambda s: None) == "taken"
    assert api.downloads == [] and api.calls == []


def test_no_speech_says_so_on_the_row(no_decode):
    api = FakeApi([queued()])
    assert pu.process_one(api, api.rows["t1"], engine([]), lambda s: None) == "no_speech"
    r = api.rows["t1"]
    assert r["status"] == "failed" and r["processing_stage"] == "failed" and "no speech" in r["error_message"]
    assert api.calls == []


def test_a_failure_is_a_code_on_the_row_never_content(no_decode):
    api, logs = FakeApi([queued()]), []

    def boom(x):
        raise ValueError("Teacher said: Good evening")
    assert pu.process_one(api, api.rows["t1"], boom, logs.append) == "failed"
    r = api.rows["t1"]
    assert r["status"] == "failed" and "error_valueerror" in r["error_message"]
    assert "Good evening" not in r["error_message"] and not any("Good evening" in line for line in logs)


def test_a_stopped_job_puts_the_row_back_in_the_queue(no_decode):
    api = FakeApi([queued()])

    def stopped(x):
        raise Stop()
    with pytest.raises(Stop):
        pu.process_one(api, api.rows["t1"], stopped, lambda s: None, stopped_exc=Stop)
    assert api.rows["t1"]["processing_stage"] == pu.QUEUED and api.rows["t1"]["status"] == "processing"


def test_a_lesson_a_person_chose_meanwhile_is_kept(no_decode):
    api = FakeApi([queued()])
    mine = {"session_id": "lesson-2", "by": "admin", "at": "2026-12-01T01:00:00Z"}
    api.analysis_after = {"overview": "new", "session_match": mine}
    assert pu.process_one(api, api.rows["t1"], engine(SEGS), lambda s: None, sleep=lambda s: None) == "done"
    assert api.rows["t1"]["analysis"]["session_match"] == mine


def test_without_a_lesson_nothing_is_filed(no_decode):
    api = FakeApi([queued(analysis=None)])
    assert pu.process_one(api, api.rows["t1"], engine(SEGS), lambda s: None) == "done"
    assert api.rows["t1"]["analysis"] == {"overview": "new"}


def test_the_lesson_is_filed_only_after_the_analysis_finishes():
    clock = [0.0]
    api = FakeApi([queued(status="processing", processing_stage="analyzing", analysis={})])
    waits = []

    def sleep(s):
        waits.append(s)
        clock[0] += s
        if len(waits) == 2:
            api.rows["t1"].update(status="analyzed", analysis={"overview": "x"})
    assert pu.file_under_lesson(api, "t1", LESSON, sleep=sleep, clock=lambda: clock[0]) == "filed"
    assert len(waits) == 2 and api.rows["t1"]["analysis"]["session_match"] == LESSON
    api2 = FakeApi([queued(status="processing", processing_stage="analyzing", analysis={})])
    t = [0.0]
    assert pu.file_under_lesson(api2, "t1", LESSON, sleep=lambda s: t.__setitem__(0, t[0] + s),
                                clock=lambda: t[0], wait_s=30) == "analysis_still_running"


def test_run_takes_only_waiting_audio_rows_oldest_first(no_decode):
    api = FakeApi([queued(id="t2", created_at="2026-12-01T02:00:00Z"), queued(id="t1"),
                   queued(id="t3", processing_stage="analyzing"), queued(id="t4", source_format="paste")])
    rows = pu.waiting(api)
    assert {r["id"] for r in rows} == {"t1", "t2"}
    out = pu.run(api, engine(SEGS), lambda s: None, rows=sorted(rows, key=lambda r: r["created_at"]))
    assert out == ["done", "done"]


def test_a_real_m4a_decodes_to_16k_mono(tmp_path):
    import subprocess
    import shutil
    if not shutil.which("ffmpeg"):
        pytest.skip("ffmpeg not installed")
    t = np.arange(48000 * 3) / 48000
    wav = tmp_path / "tone.wav"
    sf.write(wav, np.stack([np.sin(2 * np.pi * 440 * t), np.sin(2 * np.pi * 660 * t)], axis=1) * 0.2, 48000)
    m4a = tmp_path / "tone.m4a"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", "96k", str(m4a)], check=True)
    x = pu.decode16k(m4a.read_bytes())
    assert x.dtype == np.float32 and x.ndim == 1 and abs(len(x) / 16000 - 3.0) < 0.1


# ------------------------------------------------------------------ supa.Api.download_file
URL, WORKER = "https://proj.invalid", "https://files.invalid"


class Net:
    def __init__(self, in_r2: bool, r2_has_it: bool = True):
        self.in_r2, self.r2_has_it, self.log = in_r2, r2_has_it, []

    def __call__(self, method, url, headers, body, timeout=120):
        self.log.append((method, url))
        if "/rest/v1/file_objects" in url:
            assert "bucket_id=eq.class-recordings" in url
            return 200, json.dumps([{"path": "c1/a.m4a"}] if self.in_r2 else []).encode()
        if url == f"{WORKER}/v1/sign":
            assert json.loads(body) == {"op": "read", "bucket": "class-recordings", "paths": ["c1/a.m4a"]}
            return 200, json.dumps({"urls": {"c1/a.m4a": f"{WORKER}/f/link"}}).encode()
        if url == f"{WORKER}/f/link":
            return (200, b"from-r2") if self.r2_has_it else (404, b"{}")
        if url == f"{URL}/storage/v1/object/authenticated/class-recordings/c1/a.m4a":
            return 200, b"from-supabase"
        raise AssertionError(url)


def api_with(net, monkeypatch):
    monkeypatch.setenv("HEC_FILES_URL", WORKER)
    monkeypatch.setattr(Api, "sleep", staticmethod(lambda s: None))
    s = Session(URL, "pk", net)
    s._token, s._refresh, s._exp = "person-token", "", float("inf")
    return Api(s)


def test_download_file_reads_r2_when_the_file_is_there(monkeypatch):
    net = Net(in_r2=True)
    assert api_with(net, monkeypatch).download_file("class-recordings", "c1/a.m4a") == b"from-r2"
    assert not any("/storage/v1/" in u for _, u in net.log)


def test_download_file_reads_supabase_for_a_small_upload(monkeypatch):
    net = Net(in_r2=False)
    assert api_with(net, monkeypatch).download_file("class-recordings", "c1/a.m4a") == b"from-supabase"
    assert not any(u.startswith(WORKER) for _, u in net.log)


def test_download_file_falls_back_to_supabase_when_r2_lost_it(monkeypatch):
    net = Net(in_r2=True, r2_has_it=False)
    assert api_with(net, monkeypatch).download_file("class-recordings", "c1/a.m4a") == b"from-supabase"
