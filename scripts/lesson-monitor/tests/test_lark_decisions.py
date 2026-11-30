"""The teacher's decision on a Lark file the engine left out (owner, 30 Nov 2026): "Delete it" really deletes that
file's audio (the chunks lying WHOLLY inside it), and the engine then never asks for those chunks; "Use it anyway"
makes the engine include the file. Synthetic audio only (lark_synth / lark_room: noise shaped like speech, claps),
a FAKE database and storage; never a real child's voice, no model, no network."""
from __future__ import annotations

import hashlib
import io

import numpy as np
import pytest

import align
import multimic
import nightly
import pilot_common as pc
import test_align as ta
from lark_room import SR
from lark_synth import hiss, voice
from supa import ApiError, AudioGone
from test_multimic import KA, ROW, LarkApi, LineModel, codec, flac_chunks, lark_on, lesson_audio  # noqa: F401 (fixtures)
from test_nightly_fake import CLASS, REC, STEP0, FakeApi

STRAY = "20251008_2228_0005_32Float.wav"   # the Sun Class case: a copy of the 28 Nov pilot's mic4 file, 0-1800 s
OWN = "20251010_0111_0009_32Float.wav"
CHUNK_MS = 240000
FILE0_MS = 1800000


def sun_chunks(track_end_ms: int, track: str = "mic1") -> list[dict]:
    out, seq = [], 0
    while seq * CHUNK_MS < track_end_ms:
        out.append({"track": track, "seq": seq, "storage_path": f"{CLASS}/{REC}/{track}/{seq:06d}.flac",
                    "t_start_ms": seq * CHUNK_MS, "t_end_ms": min((seq + 1) * CHUNK_MS, track_end_ms),
                    "byte_size": 0, "sha256": "0" * 64, "confirmed_at": "2026-11-30T12:00:00Z"})
        seq += 1
    return out


def delete(seqs=None) -> dict:
    return {"decision": "delete", "deleted_at": "2026-11-30T13:00:00Z" if seqs else None, "deleted_seqs": list(seqs or [])}


# ------------------------------------------------------------------ THE CHUNK RULE
def test_the_chunk_rule_on_the_sun_class_geometry():
    files = {"mic1": [{"name": STRAY, "offset_ms": 0, "duration_ms": FILE0_MS},
                      {"name": OWN, "offset_ms": FILE0_MS, "duration_ms": 1800000}]}
    by = {"mic1": sun_chunks(3600000)}
    gone = multimic.mark_deleted_chunks(by, files, {"mic1": {STRAY: delete()}})
    assert gone == {"mic1": set(range(7))}                      # 0-1680 s lie wholly inside the file
    assert [c["seq"] for c in by["mic1"] if c.get("deleted")] == list(range(7))
    assert not by["mic1"][7].get("deleted")                     # 1680-1920 s is shared with the next file: kept
    assert multimic.mark_deleted_chunks(by, files, {"mic1": {STRAY: delete()}}) == gone   # idempotent


def test_the_chunk_rule_compares_the_numbers_as_stored():
    """No rounding: a chunk ending exactly at the file's end is inside; a thousandth of a millisecond short is not."""
    by = {"mic1": sun_chunks(3600000)}
    exact = {"mic1": [{"name": STRAY, "offset_ms": 0, "duration_ms": 1680000}]}
    assert multimic.deleted_seqs(by, exact, {"mic1": {STRAY: delete()}}) == {"mic1": set(range(7))}
    short = {"mic1": [{"name": STRAY, "offset_ms": 0, "duration_ms": 1679999.999}]}
    assert multimic.deleted_seqs(by, short, {"mic1": {STRAY: delete()}}) == {"mic1": set(range(6))}
    late = {"mic1": [{"name": STRAY, "offset_ms": 0.001, "duration_ms": 1800000}]}
    assert multimic.deleted_seqs(by, late, {"mic1": {STRAY: delete()}}) == {"mic1": set(range(1, 7))}
    # the FIRST entry with the name is the file (as recorder_lark_file_chunks reads it)
    twice = {"mic1": [{"name": STRAY, "offset_ms": 0, "duration_ms": 480000},
                      {"name": STRAY, "offset_ms": 480000, "duration_ms": 1200000}]}
    assert multimic.deleted_seqs(by, twice, {"mic1": {STRAY: delete()}}) == {"mic1": {0, 1}}


def test_deleted_seqs_are_honoured():
    by = {"mic1": sun_chunks(3600000)}
    files = {"mic1": [{"name": STRAY, "offset_ms": 0, "duration_ms": FILE0_MS}]}
    gone = multimic.mark_deleted_chunks(by, files, {"mic1": {STRAY: delete(seqs=[3, 9])}})
    assert gone == {"mic1": set(range(7)) | {9}}
    assert by["mic1"][9].get("deleted")
    # a file no longer in the track's layout: only the seqs its deletion recorded
    assert multimic.deleted_seqs({"mic1": sun_chunks(3600000)}, {},
                                 {"mic1": {"gone.wav": delete(seqs=[2])}}) == {"mic1": {2}}
    # 'use' deletes nothing
    assert multimic.deleted_seqs(by, files, {"mic1": {STRAY: {"decision": "use"}}}) == {}


def test_mic_chunk_lists_with_deleted_chunks():
    cs = sun_chunks(2400000)
    for c in cs[:7]:
        c["deleted"] = True
    cs[2]["confirmed_at"] = None                                 # a deleted chunk need not be confirmed
    lists, problems = multimic.mic_chunk_lists({"mic1": cs}, ["mic1"])
    assert list(lists) == ["mic1"] and problems == []
    # a deleted seq whose row is not in the list (left out as unconfirmed before) is not a gap either
    holed = [c for c in sun_chunks(2400000) if c["seq"] != 3]
    assert multimic.mic_chunk_lists({"mic1": holed}, ["mic1"])[1] == ["seq_gap_mic1"]
    lists, problems = multimic.mic_chunk_lists({"mic1": holed}, ["mic1"], {"mic1": {3}})
    assert problems == [] and [c["seq"] for c in lists["mic1"]][:4] == [0, 1, 2, 4]
    # every chunk deleted: the track is left out with its own code
    alld = sun_chunks(1680000)
    lists, problems = multimic.mic_chunk_lists({"mic1": alld}, ["mic1"], {"mic1": set(range(7))})
    assert lists == {} and problems == ["all_deleted_mic1"]
    # a chunk that is not deleted still has to be confirmed
    un = sun_chunks(2400000)
    un[8]["confirmed_at"] = None
    assert multimic.mic_chunk_lists({"mic1": un}, ["mic1"], {"mic1": set(range(7))})[1] == ["unconfirmed_mic1"]


def test_decisions_unreadable_change_nothing():
    class Old:
        calls = []

        def select(self, table, q):
            self.calls.append(table)
            if table == "recorder_lark_file_decisions":
                raise ApiError(404, "relation does not exist")
            return [{"track": "mic1", "source": {"files": [{"name": STRAY, "offset_ms": 0, "duration_ms": FILE0_MS}]}}]
    by = {"mic1": sun_chunks(3600000)}
    assert multimic.file_decisions(Old(), REC) == {}
    assert multimic.mark_deleted(Old(), REC, by) == {} and not any(c.get("deleted") for c in by["mic1"])
    assert multimic.mic_chunk_lists(by, ["mic1"]) == multimic.mic_chunk_lists(by, ["mic1"], {})
    files = [{"name": STRAY, "offset_ms": 0, "duration_ms": 1}, {"name": OWN, "offset_ms": 1, "duration_ms": 1}]
    fl, forced = multimic.apply_decisions(files, {}, {STRAY: ("pilot", "mic4")})
    assert [f.get("excluded") for f in fl] == ["copy_of_another_lesson", None] and forced == set()   # as before


def test_file_decisions_reads_the_table():
    class Api:
        def select(self, table, q):
            assert table == "recorder_lark_file_decisions" and q["recording_id"] == f"eq.{REC}"
            return [{"track": "mic1", "file_name": STRAY, "decision": "delete", "deleted_at": "x", "deleted_seqs": [0, 1]},
                    {"track": "mic2", "file_name": OWN, "decision": "use", "deleted_at": None, "deleted_seqs": None},
                    {"track": "room", "file_name": "x", "decision": "delete"},          # not a Lark mic: ignored
                    {"track": "mic3", "file_name": "y", "decision": "maybe"}]           # not a decision: ignored
    assert multimic.file_decisions(Api(), REC) == {
        "mic1": {STRAY: {"decision": "delete", "deleted_at": "x", "deleted_seqs": [0, 1]}},
        "mic2": {OWN: {"decision": "use", "deleted_at": None, "deleted_seqs": []}}}


def test_a_use_copy_is_not_excluded_and_a_delete_is():
    files = [{"name": STRAY, "offset_ms": 0, "duration_ms": 1}, {"name": OWN, "offset_ms": 1, "duration_ms": 1}]
    copies = {STRAY: ("pilot", "mic4")}
    fl, forced = multimic.apply_decisions(files, {STRAY: {"decision": "use"}}, copies)
    assert [f.get("excluded") for f in fl] == [None, None] and forced == {STRAY}
    fl, forced = multimic.apply_decisions(files, {STRAY: delete()}, copies)
    assert [f.get("excluded") for f in fl] == ["deleted_by_teacher", None] and forced == set()
    assert "excluded" not in files[0]                            # the caller's list is not changed


# ------------------------------------------------------------------ one lesson through process_one
_AUDIO: dict = {}


def audio_once() -> dict:
    if not _AUDIO:
        _AUDIO.update(lesson_audio())
    return _AUDIO


def flac(x: np.ndarray) -> bytes:
    import soundfile as sf
    buf = io.BytesIO()
    sf.write(buf, np.clip(x, -1, 1), SR, format="FLAC", subtype="PCM_16")
    return buf.getvalue()


class SunApi(LarkApi):
    """Room and lapel as test_multimic's lesson; ONE Lark track, mic1, laid out like Sun Class's: file 0 (0-1800 s on
    the transmitter's track) is a stray copy, file 1 is this lesson's mic1. Chunks of 240 s: seq 0-6 lie wholly inside
    file 0 and their objects are gone (the delete function removed them; the rows stay); seq 7 (1680-1920 s) holds
    the end of file 0 and the start of file 1."""

    def __init__(self, decisions=None, decisions_fail=False, decisions_after=0):
        FakeApi.__init__(self)
        self.in_progress, self.voice_groups, self.mic_tracks = False, None, True
        self.board = [{"student_id": KA, "mic": "mic1", "at": "2026-11-28T10:25:00Z"}]
        self.objects, self.chunks = {}, []
        self.decisions, self.decisions_fail, self.decisions_after = decisions or [], decisions_fail, decisions_after
        self.decision_reads, self.located, self.downloaded = 0, [], []
        a = audio_once()
        for tr in ("teacher", "room"):
            for t, seq, t_ms, data in flac_chunks(a[tr], tr):
                path = f"{CLASS}/{REC}/{t}/{seq:06d}.flac"
                self.objects[path] = data
                self.chunks.append({"track": t, "seq": seq, "storage_path": path, "byte_size": len(data),
                                    "sha256": hashlib.sha256(data).hexdigest(), "t_start_ms": t_ms,
                                    "t_end_ms": t_ms + 120000, "confirmed_at": "2026-11-28T12:00:00Z"})
        mic1 = a["mic1"]
        self.own_ms = len(mic1) * 1000 // SR
        end_ms = FILE0_MS + self.own_ms
        stray_tail = voice(120, SR, 99) + hiss(120 * SR, 0.004, 11)      # the last 2 minutes of the stray file
        tail = np.concatenate([stray_tail, mic1])                         # track time 1680 s onwards
        for c in sun_chunks(end_ms):
            if c["t_start_ms"] >= 1680000:
                lo = (c["t_start_ms"] - 1680000) * SR // 1000
                hi = (c["t_end_ms"] - 1680000) * SR // 1000
                data = flac(tail[lo:hi])
                c.update(byte_size=len(data), sha256=hashlib.sha256(data).hexdigest())
                self.objects[c["storage_path"]] = data
            self.chunks.append(c)
        self.files = [{"name": STRAY, "bytes": 345628844, "last_modified": "2025-10-08T15:58:16.000Z",
                       "offset_ms": 0, "duration_ms": FILE0_MS},
                      {"name": OWN, "bytes": 105600044, "last_modified": "2025-10-09T18:41:50.000Z",
                       "offset_ms": FILE0_MS, "duration_ms": self.own_ms}]

    def select(self, table, query):
        if table == "class_recording_tracks":
            self.calls.append(table)
            return [{"recording_id": REC, "track": "mic1", "import_state": "complete",
                     "import_started_at": "2026-11-29T19:00:00+00:00",
                     "source": {"recorded_start": None, "files": [dict(f) for f in self.files]}}]
        if table == "recorder_lark_file_decisions":
            self.calls.append(table)
            self.decision_reads += 1
            if self.decisions_fail:
                raise ApiError(404, 'relation "public.recorder_lark_file_decisions" does not exist')
            return [dict(d) for d in self.decisions] if self.decision_reads > self.decisions_after else []
        return super().select(table, query)

    def locate(self, paths):
        self.located += list(paths)
        return {}

    def download(self, path):
        self.calls.append("download")
        self.downloaded.append(path)
        if path not in self.objects:
            raise AudioGone(404, "the file is no longer on the server")
        return self.objects[path]


DELETE_ROW = {"track": "mic1", "file_name": STRAY, "decision": "delete", "deleted_at": None, "deleted_seqs": None}


def mic1_paths(paths, seqs) -> list[str]:
    return [p for p in paths if "/mic1/" in p and int(p.rsplit("/", 1)[-1].split(".")[0]) in seqs]


def test_a_deleted_file_is_never_asked_for_and_the_track_aligns_from_its_other_file(pilot_root, lark_on):
    api = SunApi(decisions=[DELETE_ROW])   # the decision alone (deletion not finished yet) already skips the chunks
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "saved"
    assert ("refused", "audio_gone") not in api.runs
    assert mic1_paths(api.located, range(7)) == [] and mic1_paths(api.downloaded, range(7)) == []
    assert mic1_paths(api.downloaded, range(7, 30)) == [f"{CLASS}/{REC}/mic1/{s:06d}.flac" for s in (7, 8, 9)]
    body = api.saved[0]["p_body"]
    t = body["mics"]["alignment"]["tracks"]["mic1"]
    assert body["mics"]["tracks"] == ["mic1"] and t["ok"] and t["pieces"] == 1, t
    lines = {ln["file"]: ln for ln in t["files"]}
    assert lines[STRAY]["ok"] is False and lines[STRAY]["reason"] == "deleted_by_teacher"
    assert lines[OWN]["ok"] is True and lines[OWN]["room_from_s"] == 0.0 and lines[OWN]["room_to_s"] == 360.0
    assert body["settings"]["lark"]["files"]["mic1"] == t["files"]   # also where a lesson with every mic rejected looks
    assert pc.files_under(pc.audio_dir()) == []


def test_a_file_deleted_while_the_job_runs_is_silence_not_audio_gone(pilot_root, lark_on):
    """The decision appears only after the job looked (the teacher pressed Delete meanwhile): the first missing chunk
    makes it look again, and the lesson goes on without the file."""
    api = SunApi(decisions=[DELETE_ROW], decisions_after=2)
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "saved"
    assert mic1_paths(api.downloaded, range(7)) == [f"{CLASS}/{REC}/mic1/000000.flac"]   # asked once, then known
    t = api.saved[0]["p_body"]["mics"]["alignment"]["tracks"]["mic1"]
    assert t["ok"] and {ln["file"]: ln["reason"] for ln in t["files"]}[STRAY] == "deleted_by_teacher"


def test_without_the_decisions_table_a_missing_chunk_is_audio_gone_as_before(pilot_root, lark_on):
    api = SunApi(decisions_fail=True)
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "audio_gone"
    assert ("refused", "audio_gone") in api.runs and mic1_paths(api.located, range(7))   # every chunk asked for
    assert pc.files_under(pc.audio_dir()) == []


def test_a_track_whose_every_chunk_was_deleted_is_left_out(pilot_root, tmp_path):
    class Api:
        def __init__(self):
            self.calls = []

        def select(self, table, q):
            self.calls.append(table)
            if table == "recorder_lark_file_decisions":
                return [dict(DELETE_ROW)]
            return [{"recording_id": REC, "track": "mic1", "import_state": "complete",
                     "source": {"files": [{"name": STRAY, "offset_ms": 0, "duration_ms": 1680000}]}}]

        def download(self, path):
            raise AssertionError(path)
    api = Api()
    by = {"mic1": sun_chunks(1680000)}
    lk = multimic.prepare(api, ROW, by, (20.0, 380.0), tmp_path, None, tmp_path / "no_room.wav", None)
    assert lk is not None and not lk.ok
    assert lk.alignment["rejected"] == {"mic1": "all_deleted_mic1"}
    line = lk.alignment["tracks"]["mic1"]["files"][0]
    assert (line["file"], line["ok"], line["reason"]) == (STRAY, False, "deleted_by_teacher")
    assert lk.settings()["files"] == {"mic1": [line]}


@pytest.mark.parametrize("where", ["first", "middle", "last"])
def test_a_deleted_chunk_is_silence_wherever_it_sits(pilot_root, where):
    levels = (0.1, 0.2, 0.3)                                     # three 2-second chunks, each at its own level
    gone = {"first": 0, "middle": 1, "last": 2}[where]
    chunks, objects = [], {}
    for seq, v in enumerate(levels):
        data = flac(np.full(2 * SR, v, np.float32))
        path = f"{CLASS}/{REC}/mic1/{seq:06d}.flac"
        chunks.append({"seq": seq, "storage_path": path, "byte_size": len(data), "t_start_ms": seq * 2000,
                       "t_end_ms": (seq + 1) * 2000, "sha256": hashlib.sha256(data).hexdigest(), "deleted": seq == gone})
        if seq != gone:
            objects[path] = data
    asked = []

    class Api:
        def download(self, p):
            asked.append(p)
            return objects[p]
    multimic._download_track(Api(), chunks, pilot_root / "raw.wav", None)   # (only the pilot folder is writable)
    assert asked == [c["storage_path"] for c in chunks if not c["deleted"]]
    y = multimic._read(pilot_root / "raw.wav")
    # first / middle: zeros where it was (the joiner places every chunk at its t_start_ms); last: the track ends early
    assert len(y) == (4 if where == "last" else 6) * 2 * SR // 2
    for i in range(len(y) // (2 * SR)):
        want = 0.0 if i == gone else levels[i]
        assert np.mean(y[i * 2 * SR + 200: (i + 1) * 2 * SR - 200]) == pytest.approx(want, abs=1e-3), (where, i)


def test_a_deleted_last_file_with_no_audio_left_in_the_track_is_named(monkeypatch):
    """Its chunks were never downloaded, so the joined track ends before the file would start: still deleted_by_teacher,
    not not_in_track, and the file before it is used as usual."""
    monkeypatch.setattr(align, "align_track", lambda name, *a, **k: align.Fit(
        name, True, offset_s=0.0, drift_ppm=0.0, residual_ms=1.0, windows=9, inliers=9))
    sr = 100
    room, sig = np.zeros(400 * sr, np.float32), np.zeros(100 * sr, np.float32)   # only file A's audio is there
    files = [{"name": "A", "offset_ms": 0, "duration_ms": 100000},
             {"name": "B", "offset_ms": 100000, "duration_ms": 300000, "excluded": "deleted_by_teacher"}]
    f = align.align_files("mic1", room, sig, sr, files)
    assert f.ok and len(f.pieces) == 1 and f.files[0]["ok"]
    assert (f.files[1]["ok"], f.files[1]["reason"]) == (False, "deleted_by_teacher")


def test_settings_carry_every_tracks_file_lines():
    lines = [{"file": "A.WAV", "ok": True, "reason": None, "room_from_s": 0.0, "room_to_s": 10.0},
             {"file": "B.WAV", "ok": False, "reason": "windows_disagree", "room_from_s": None, "room_to_s": None}]
    fits = {"mic2": align.Fit("mic2", False, reason="no_file_matches", method="per-file", files=lines),
            "mic3": align.Fit("mic3", False, reason="track_too_short")}
    lk = multimic.Lark(False, alignment=multimic._alignment(fits, ["missing_track_mic4"]))
    s = lk.settings()
    assert s["files"] == {"mic2": lines} and s["rejected"] == {"mic2": "no_file_matches", "mic3": "track_too_short",
                                                               "mic4": "missing_track_mic4"}


# ------------------------------------------------------------------ "Use it anyway" in align.py (8 kHz, test_align's)
def fr(v):
    return np.sqrt(np.mean(v[: len(v) // 80 * 80].reshape(-1, 80) ** 2, axis=1))


def wrong_file(seconds=120, seed=99, hiss_seed=11):
    return voice(seconds, ta.SR, seed) + hiss(seconds * ta.SR, 0.004, hiss_seed)


def test_a_use_file_that_cannot_line_up_follows_the_file_before_it():
    room, mic = ta.room_and_mic(30.0, 0.0)
    w = wrong_file()
    track, files = ta.joined([mic[: 250 * ta.SR], w])
    f0 = align.align_files("mic1", room, track, ta.SR, files)
    assert f0.ok and [ln["ok"] for ln in f0.files] == [True, False]          # on its own it does not line up
    why = f0.files[1]["reason"]
    f = align.align_files("mic1", room, track, ta.SR, files, forced={files[1]["name"]})
    ln = f.files[1]
    assert f.ok and len(f.pieces) == 2 and ln["ok"] is True and ln["forced_by_teacher"] is True
    assert ln["forced_reason"] == why and ln["reason"] is None
    assert ln["room_from_s"] == pytest.approx(220.0, abs=0.1) and ln["room_to_s"] == pytest.approx(340.0, abs=0.1)
    assert f.residual_ms == f0.residual_ms and f.windows == f0.windows   # the figures are the lined-up file's
    y, cov = align.apply(track, ta.SR, f, len(room))
    a, b = 230 * ta.SR, 330 * ta.SR                                   # its audio sits right after the first file
    assert np.corrcoef(fr(y[a:b]), fr(w[10 * ta.SR: 110 * ta.SR]))[0, 1] > 0.97
    assert cov[230] and cov[330] and not cov[345]
    y0, _ = align.apply(track, ta.SR, f0, len(room))
    assert not np.any(y0[a:b])                                        # without the decision: silence there


def test_a_use_file_never_pushes_out_a_file_that_lined_up():
    room, mic = ta.room_and_mic(30.0, 0.0)
    cut = 250 * ta.SR
    track, files = ta.joined([mic[:cut], wrong_file(), mic[cut:]])
    f = align.align_files("mic1", room, track, ta.SR, files, forced={files[1]["name"]})
    assert f.ok and len(f.pieces) == 2 and [ln["ok"] for ln in f.files] == [True, False, True]
    assert f.files[1]["reason"] == "overlaps_another_file" and f.files[1]["forced_reason"]
    assert abs(float(f.mic_time(400.0)) - (120.0 + 430.0)) < 0.01  # the third file keeps its own time


def test_a_use_file_with_no_lined_up_file_to_follow_is_left_out():
    room, _ = ta.room_and_mic(0.0, 0.0)
    track, files = ta.joined([wrong_file(300, 77, 5), wrong_file(300, 78, 6)])   # test_align's two wrong files
    f = align.align_files("mic4", room, track, ta.SR, files, forced={files[0]["name"]})
    assert not f.ok and f.reason == "no_file_matches"
    assert f.files[0]["reason"] == "no_lined_up_file_to_follow" and f.files[0]["forced_reason"]
    assert f.files[1]["reason"] != "no_lined_up_file_to_follow"


def test_an_excluded_only_file_is_never_used():
    room, mic = ta.room_and_mic(20.0, 10.0)
    files = [{"name": "only.WAV", "offset_ms": 0, "duration_ms": round(len(mic) / ta.SR * 1000),
              "excluded": "deleted_by_teacher"}]
    f = align.align_files("mic1", room, mic, ta.SR, files)
    assert not f.ok and f.reason == "deleted_by_teacher" and f.files[0]["reason"] == "deleted_by_teacher"


def test_the_whole_track_fallback_cuts_out_a_file_left_out_on_purpose(monkeypatch):
    """No file lines up alone but the transmitter does as a whole (align_track faked): a deleted file's time maps to
    nothing, and a file the teacher said to use is in, and says so."""
    def fake(name, ref, sig, sr, *a, **k):
        if ":" in name:
            return align.Fit(name, False, reason="windows_disagree")
        return align.Fit(name, True, offset_s=10.0, drift_ppm=0.0, residual_ms=1.0, windows=9, inliers=9)
    monkeypatch.setattr(align, "align_track", fake)
    sr = 100
    room, sig = np.zeros(400 * sr, np.float32), np.zeros(300 * sr, np.float32)
    files = [{"name": "A", "offset_ms": 0, "duration_ms": 100000},
             {"name": "B", "offset_ms": 100000, "duration_ms": 100000, "excluded": "deleted_by_teacher"},
             {"name": "C", "offset_ms": 200000, "duration_ms": 100000}]
    f = align.align_files("mic1", room, sig, sr, files, forced={"C"})
    assert f.ok and len(f.pieces) == 2
    assert float(f.mic_time(50.0)) == pytest.approx(60.0) and float(f.mic_time(250.0)) == pytest.approx(260.0)
    assert np.isnan(f.mic_time(150.0))                              # the deleted file's room time: no audio
    assert f.files[1]["reason"] == "deleted_by_teacher"
    assert f.files[2]["ok"] and f.files[2]["forced_by_teacher"] and f.files[2]["forced_reason"] == "windows_disagree"
    del files[1]["excluded"]
    g = align.align_files("mic1", room, sig, sr, files)
    assert g.pieces is None and float(g.mic_time(150.0)) == pytest.approx(160.0)   # nothing left out: as before


# ------------------------------------------------------------------ a file straddling the room recording's end
@pytest.mark.parametrize("inside_s,tail_s,reason", [(200, 1600, "mostly_outside_the_room_recording"),
                                                     (40, 560, "outside_the_room_recording")])
def test_a_file_straddling_the_end_of_the_room_recording_is_not_called_wrong(inside_s, tail_s, reason):
    """The live Sun Class run (30 Nov 2026): a 30-minute file of good class audio with about 205 s inside the room
    recording found too few shared windows. Less than half a file inside the room is said so, never a wrong file."""
    room, mic = ta.room_and_mic(30.0, 0.0)              # mic time = room time + 30; the room ends at 600 s
    cut = (630 - inside_s) * ta.SR                       # the last file starts inside_s before the room's end
    last = np.concatenate([mic[cut: 630 * ta.SR], hiss(tail_s * ta.SR, 0.004, 21)])   # then the transmitter ran on
    track, files = ta.joined([mic[:cut], last])
    f = align.align_files("mic2", room, track, ta.SR, files)
    assert f.ok and f.files[0]["ok"], f.files
    ln = f.files[1]
    assert ln["ok"] is False and ln["reason"] == reason, ln
    assert ln["room_from_s"] == pytest.approx(600 - inside_s, abs=1.5)
    assert ln["room_to_s"] == pytest.approx(600 + tail_s, abs=1.5)
