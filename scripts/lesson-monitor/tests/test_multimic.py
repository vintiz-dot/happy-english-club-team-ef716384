"""multimic.py and the nightly hooks: one synthetic lesson with the teacher's lapel, the room mic and four Lark mics on
their own clocks, through process_one end to end against a FAKE database and transcriber. Each "child" has a voice in
its own frequency band so a FAKE embedder (band energies) can tell them apart. No real audio, no model, no network."""
from __future__ import annotations

import hashlib
import io
from datetime import datetime, timezone
from types import SimpleNamespace

import numpy as np
import pytest

import align
import attribute
import multimic
import nightly
import pilot_common as pc
import voiceprints
from lark_room import SR, classroom
from lark_synth import on_mic_clock, place, three_claps, voice
from test_nightly_fake import CLASS, REC, STEP0, FakeApi
from test_voice import XorCodec

KA, KB, KC = ("aaaaaaaa-0000-4000-8000-00000000000a", "bbbbbbbb-0000-4000-8000-00000000000b",
              "cccccccc-0000-4000-8000-00000000000c")
BANDS = {KA: (300.0, 900.0), KB: (1500.0, 2400.0), KC: (2600.0, 3500.0)}
REC_S = 400                       # the recorder's timeline; the lesson is 20..380
TEACH = [(22, 40), (100, 140), (250, 300)]
KIDS = {KA: ("mic1", [(45, 60), (160, 175)], 11), KB: ("mic3", [(65, 80), (180, 200), (310, 330)], 12),
        KC: ("mic4", [(118, 134)], 13)}            # KC talks over the teacher
CLOCKS = {"mic1": (7.5, 40.0), "mic2": (31.0, -25.0), "mic3": (3.25, 80.0), "mic4": (12.0, 0.0)}
ROW = {"recording_id": REC, "class_id": CLASS, "session_id": "s1", "session_date": "2026-11-28",
       "started_at": "2026-11-28T10:29:40Z", "pre_start_ms": 0,
       "scheduled_start": "2026-11-28T10:30:00Z", "scheduled_end": "2026-11-28T10:36:00Z",
       "delete_after": "2026-12-28T10:00:00Z", "consent_ok": True, "pilot_teacher_taught": True}


@pytest.fixture(autouse=True)
def codec(monkeypatch):
    monkeypatch.setattr(voiceprints, "CODEC", XorCodec())


class BandEmbedder:
    """Fake speaker model: energy in 8 bands of 300-3500 Hz, unit length."""
    edges = np.linspace(300, 3500, 9)

    def embed(self, x):
        x = np.asarray(x, dtype=np.float64)
        f = np.fft.rfftfreq(len(x), 1 / SR)
        p = np.abs(np.fft.rfft(x)) ** 2
        v = np.array([p[(f >= a) & (f < b)].sum() for a, b in zip(self.edges, self.edges[1:])])
        v = np.sqrt(v)
        return v / (np.linalg.norm(v) or 1)


def flac_chunks(x: np.ndarray, track: str, chunk_s: int = 120):
    import soundfile as sf
    out = []
    for seq, a in enumerate(range(0, len(x), chunk_s * SR)):
        buf = io.BytesIO()
        sf.write(buf, np.clip(x[a: a + chunk_s * SR], -1, 1), SR, format="FLAC", subtype="PCM_16")
        out.append((track, seq, a * 1000 // SR, buf.getvalue()))
    return out


def lesson_audio():
    tracks, _ = classroom(REC_S, TEACH, KIDS, bands=BANDS)
    for t in tracks.values():
        for at in (25.0, 372.0):
            three_claps(t, at, SR, gain=1.0)
    files = {"teacher": tracks["teacher"], "room": tracks["room"]}
    for m, (off, ppm) in CLOCKS.items():
        files[m] = on_mic_clock(tracks[m], SR, off, ppm, REC_S + off + 5)
    return files


class LarkApi(FakeApi):
    def __init__(self, in_progress=False, mic_tracks=True, board=True, **kw):
        super().__init__(**kw)
        self.in_progress, self.voice_groups = in_progress, None
        self.objects, self.chunks = {}, []
        files = lesson_audio()
        for track, x in files.items():
            if not mic_tracks and track.startswith("mic"):
                continue
            for tr, seq, t_ms, data in flac_chunks(x, track):
                path = f"{CLASS}/{REC}/{tr}/{seq:06d}.flac"
                self.objects[path] = data
                self.chunks.append({"track": tr, "seq": seq, "storage_path": path, "byte_size": len(data),
                                    "sha256": hashlib.sha256(data).hexdigest(), "t_start_ms": t_ms,
                                    "t_end_ms": t_ms + 120000, "confirmed_at": "2026-11-28T12:00:00Z"})
        self.mic_tracks = mic_tracks
        self.board = [{"student_id": KA, "mic": "mic1", "at": "2026-11-28T10:25:00Z"},
                      {"student_id": KB, "mic": "mic2", "at": "2026-11-28T10:25:00Z"},  # wrong: KB sits at mic 3
                      {"student_id": KC, "mic": "mic4", "at": "2026-11-28T10:25:00Z"}] if board else []

    def rpc(self, fn, args=None):
        if fn == "recorder_mic_import_in_progress":
            self.calls.append(fn)
            return self.in_progress
        if fn == "lesson_monitor_mic_map":
            self.calls.append(fn)
            return self.board
        if fn == "lesson_monitor_save_voice_groups":
            self.calls.append(fn)
            self.voice_groups = args["p_groups"]
            return None
        return super().rpc(fn, args)

    def select(self, table, query):
        if table == "class_recording_tracks":
            self.calls.append(table)
            return [{"track": m, "import_state": "complete", "source": {"recorded_start": None}}
                    for m in multimic.MICS] if self.mic_tracks else []
        if table == "enrollments":
            return [{"student_id": k} for k in (KA, KB, KC)]
        if table == "lesson_speaker_marks":  # the teacher taps KB at 179 s: 20 s of talk, too little to offer
            return [{"kind": "student", "student_ids": [KB], "offset_ms": 179000}]
        return super().select(table, query)


class LineModel:
    """Stands in for faster-whisper: lines at known lesson times (the composite starts at lesson second 0)."""
    LINES = [(5, 15, "Good morning, open your books."), (26, 38, "I like apples very much."),
             (46, 58, "My brother has a red bike."), (100, 112, "Can I go to the toilet?"),
             (291, 308, "We went to the zoo yesterday.")]

    def transcribe(self, audio, **kw):
        self.seconds = len(audio) / SR

        def gen():
            for a, b, text in self.LINES:
                yield SimpleNamespace(start=a, end=b, text=text, avg_logprob=-0.3, no_speech_prob=0.05,
                                      compression_ratio=1.2, words=[])
        return gen(), SimpleNamespace(language="en")


def teach_voiceprints():
    emb = BandEmbedder()
    for i, k in enumerate((KA, KB, KC)):
        for j in range(3):
            v = emb.embed(voice(12, SR, 50 + 3 * i + j, band=BANDS[k]))
            voiceprints.add(k, [(v, 12.0)], "answer", f"old-{j}", f"G{j}", "ecapa")


@pytest.fixture
def lark_on(monkeypatch):
    import segments
    monkeypatch.setattr(segments, "silero_path", lambda: None)  # Silero rightly hears no speech in synthetic noise
    monkeypatch.setitem(align.SETTINGS, "hop_s", 30.0)
    import voice
    monkeypatch.setitem(attribute.SETTINGS, "blind_fraction", 0.0)  # no group held back on purpose in this test
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA, KB, KC}, "embedder": BandEmbedder()})
    monkeypatch.setattr(nightly, "REMOTE", None)
    teach_voiceprints()


def test_one_lark_lesson_end_to_end(pilot_root, lark_on):
    api, model = LarkApi(), LineModel()
    assert nightly.process_one(api, ROW, model, STEP0, keep_local=False) == "saved"
    assert abs(model.seconds - 360.0) < 0.1                        # the composite is the lesson's length
    body = api.saved[0]["p_body"]
    mics = body["mics"]
    assert mics["teacher_worn"] is True and mics["tracks"] == ["mic1", "mic2", "mic3", "mic4"], mics["alignment"]
    for m, (off, ppm) in CLOCKS.items():
        t = mics["alignment"]["tracks"][m]
        assert t["ok"] and abs(t["drift_ppm"] - ppm) < 5, (m, t)
        assert abs(t["offset_s"] - (off + (1 + ppm * 1e-6) * 20.0)) < 0.003, (m, t)  # lesson second 0 = recording 20 s
    lines = body["lines"]
    assert lines[0]["who"] == "T" and lines[0]["src"] == "teacher", (lines[0], body["mics"]["settings"]["bleed_db"], body["mics"]["speaking"])
    assert lines[1]["src"] == "mic1" and lines[1]["who"] is None
    assert lines[2]["src"] == "mic3"
    assert lines[3]["src"] == "mic4"                               # a child over the teacher is heard on its own mic
    groups = {g["key"]: g for g in body["voice"]["groups"]}
    assert groups[lines[1]["g"]]["suggested"] == KA, (groups, sp_dbg(api))
    assert groups[lines[2]["g"]]["suggested"] == KB
    sp = mics["speaking"]
    assert sp["children_s"][KA] > 12 and sp["children_s"][KB] > 20 and sp["teacher_s"] > 40
    assert [(x["suggested"], x["mic"], x["board_mic"]) for x in mics["map_suggestions"]] == [(KB, "mic3", "mic2")]
    assert body["talk_time"]["source"] == "segments"
    assert mics["enrol"]["turns"] == 1 and mics["enrol"]["groups"] == []
    assert [(x["child"], x["reason"]) for x in mics["enrol"]["refused"]] == [(KB, "too_little_speech")]
    assert body["lesson"]["transcribed_track"] == "composite"
    assert api.voice_groups and {g["suggested"] for g in api.voice_groups} >= {KA, KB}
    assert pc.files_under(pc.audio_dir()) == []                    # every copy, aligned and composite too, is gone
    import json
    assert "student_id" not in json.dumps(body)                    # the database's "names nobody" rule


def test_a_silent_teacher_mic_is_said_and_no_talk_time_is_made_up(pilot_root, lark_on, monkeypatch):
    """Venus 10 Dec 2026: the teacher's transmitter sent digital silence all lesson, and the report said the teacher
    wore the lapel and talked for 0-5 % of the lesson. The report now says there was no teacher reference."""
    import test_multimic as me
    real = me.lesson_audio

    def silent_teacher():
        files = real()
        files["teacher"] = np.zeros_like(files["teacher"])
        return files
    monkeypatch.setattr(me, "lesson_audio", silent_teacher)
    api = LarkApi()
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "saved"
    body = api.saved[0]["p_body"]
    mics = body["mics"]
    assert mics["teacher_worn"] is False
    assert mics["settings"]["teacher_ref"] == {"ok": False, "reason": "silent", "sound_share": 0.0, "teacher_s": 0.0,
                                               "wearer_share": None}
    assert mics["settings"]["lapel_lag"]["frames"] == 0
    assert mics["settings"]["bleed_db"] == {} and "talk_time" not in body
    assert all(ln.get("who") != "T" for ln in body["lines"])
    assert mics["tracks"] == ["mic1", "mic2", "mic3", "mic4"] and mics["speaking"]["children_s"]   # the rest stands


def test_a_working_teacher_mic_is_the_reference(pilot_root, lark_on):
    api = LarkApi()
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "saved"
    ref = api.saved[0]["p_body"]["mics"]["settings"]["teacher_ref"]
    assert ref["ok"] is True and ref["reason"] is None and ref["sound_share"] > 0.99 and ref["teacher_s"] > 40


def test_a_teacher_mic_that_runs_early_is_lined_up_and_the_report_says_by_how_much(pilot_root, lark_on, monkeypatch):
    """11 Dec 2026: in the six kept lessons with a teacher track the lapel carried the teacher's voice 0.16-0.26 s
    before the room and the Lark mics did. The report carries the lag it moved the lapel by, and what the rule said
    without the move (numbers only)."""
    import test_multimic as me
    real = me.lesson_audio

    def early_teacher():
        files = real()
        k = 7 * 512                       # seven 32 ms frames
        files["teacher"] = np.concatenate([files["teacher"][k:], files["teacher"][:k]])
        return files
    api = LarkApi()
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "saved"
    on_time = api.saved[0]["p_body"]["mics"]
    assert on_time["settings"]["lapel_lag"]["frames"] == 0 and on_time["settings"]["lapel_lag"]["unmoved"] is None
    monkeypatch.setattr(me, "lesson_audio", early_teacher)
    api = LarkApi()
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "saved"
    mics = api.saved[0]["p_body"]["mics"]
    lag = mics["settings"]["lapel_lag"]
    assert lag["frames"] == 7 and lag["tracks"] >= 3 and lag["r_best"] > lag["r_at_0"], lag
    assert set(lag["unmoved"]) == {"bleed_db", "teacher_s", "child_s"}
    assert mics["teacher_worn"] is True
    for m, v in on_time["settings"]["bleed_db"].items():
        assert abs(mics["settings"]["bleed_db"][m] - v) < 1.5, (mics["settings"]["bleed_db"], on_time["settings"]["bleed_db"])
        assert lag["unmoved"]["bleed_db"][m] > v + 1.0                      # left early, the bleed read too far
    assert abs(mics["speaking"]["teacher_s"] - on_time["speaking"]["teacher_s"]) < 3


def sp_dbg(api):
    return api.saved[0]["p_body"]["mics"]["speaking"]


def test_no_mic_tracks_runs_the_old_way(pilot_root, lark_on):
    api = LarkApi(mic_tracks=False)
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "saved"
    body = api.saved[0]["p_body"]
    assert "mics" not in body and "lark" not in body["settings"]
    assert "class_recording_tracks" not in api.calls and "lesson_monitor_mic_map" not in api.calls


def test_database_without_the_mics_part_saves_without_it(pilot_root, lark_on):
    class Old(LarkApi):
        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_save_report" and "mics" in args["p_body"]:
                from supa import ApiError
                raise ApiError(400, "The report carries an unknown part: mics")
            return super().rpc(fn, args)
    api = Old()
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "saved"
    body = api.saved[0]["p_body"]
    assert "mics" not in body and all("src" not in ln for ln in body["lines"])


def test_stop_during_alignment_deletes_everything(pilot_root, lark_on, monkeypatch):
    api = LarkApi()
    n = {"k": 0}

    def stop_after():
        n["k"] += 1
        return n["k"] > 40
    monkeypatch.setattr(pc.Guard, "should_stop", lambda self: stop_after())
    assert nightly.process_one(api, ROW, LineModel(), STEP0, keep_local=False) == "stopped"
    assert pc.files_under(pc.audio_dir()) == [] and not api.saved


# ------------------------------------------------------------------ waiting for the import
class WaitApi:
    def __init__(self, in_progress=False, board=(), tracks=()):
        self.ip, self.board, self.tracks, self.calls = in_progress, list(board), list(tracks), []

    def rpc(self, fn, args=None):
        self.calls.append(fn)
        return {"recorder_mic_import_in_progress": self.ip, "lesson_monitor_mic_map": self.board}[fn]

    def select(self, table, q):
        self.calls.append(table)
        return [{"track": t, "import_state": "complete"} for t in self.tracks]


NOW = datetime(2026, 11, 28, 11, 0, tzinfo=timezone.utc)


def test_wait_while_the_import_runs():
    assert multimic.should_wait(WaitApi(in_progress=True), ROW, NOW) == "lark_import_in_progress"


def test_wait_for_an_import_the_board_says_is_coming():
    seat = [{"student_id": KA, "mic": "mic1", "at": "2026-11-28T10:25:00Z"}]
    assert multimic.should_wait(WaitApi(board=seat), ROW, NOW) == "lark_import_expected"
    assert multimic.should_wait(WaitApi(board=seat), ROW, datetime(2026, 11, 28, 17, 0, tzinfo=timezone.utc)) is None
    assert multimic.should_wait(WaitApi(board=seat, tracks=["mic1"]), ROW, NOW) is None


def test_no_board_no_import_no_wait():
    assert multimic.should_wait(WaitApi(), ROW, NOW) is None


def test_waiting_lesson_is_not_downloaded_or_recorded(pilot_root, monkeypatch):
    api = LarkApi(in_progress=True)
    monkeypatch.setattr(nightly, "_SEEN", set())
    a = SimpleNamespace(watch=True, list=False, no_upload=False, max_lessons=3, until="07:00", class_ids=None, day=None)
    api_rpc = api.rpc

    def rpc(fn, args=None):
        if fn == "lesson_monitor_pending":
            return [ROW]
        return api_rpc(fn, args)
    api.rpc = rpc
    import progress
    import transcribe
    nightly._run_batch(api, a, STEP0, object(), progress, transcribe)
    assert "lesson_monitor_begin" not in api.calls and "download" not in api.calls and not api.runs
    assert REC not in nightly._SEEN                                # looked at again at the next poll


def test_waiting_check_never_breaks_on_an_old_database():
    class Old:
        def rpc(self, fn, args=None):
            raise AssertionError(fn)
    assert nightly.lark_waiting(Old(), ROW) is None


# ------------------------------------------------------------------ pieces
def test_mic_chunk_lists_problems():
    by = {"mic1": [{"seq": 0, "confirmed_at": "x"}, {"seq": 1, "confirmed_at": "x"}],
          "mic2": [{"seq": 0, "confirmed_at": "x"}, {"seq": 2, "confirmed_at": "x"}],
          "mic3": [{"seq": 0, "confirmed_at": None}]}
    lists, problems = multimic.mic_chunk_lists(by, ["mic1", "mic2", "mic3", "mic4"])
    assert list(lists) == ["mic1"] and problems == ["seq_gap_mic2", "unconfirmed_mic3", "missing_track_mic4"]


def test_meta_offsets_from_recorded_start():
    class Api:
        def select(self, table, q):
            return [{"track": "mic1", "source": {"recorded_start": "2026-11-28T17:29:50.000"}},  # Hanoi = 10:29:50Z
                    {"track": "mic2", "source": {"recorded_start": "17:30:30.500"}}, {"track": "mic3", "source": None}]
    off = multimic.meta_offsets(Api(), REC, ROW, (20.0, 380.0))
    # lesson second 0 is 10:30:00Z; mic1 started 10 s before, mic2 30.5 s after
    assert off == {"mic1": pytest.approx(10.0), "mic2": pytest.approx(-30.5)}


def test_composite_switches_with_crossfades():
    n = 10 * SR
    tracks = {"room": np.full(n, 0.1, np.float32), "teacher": np.full(n, 0.2, np.float32), "mic2": np.full(n, 0.5, np.float32)}
    src = np.zeros(n // 512, dtype=np.int8)
    src[: len(src) // 2] = multimic.SOURCES.index("teacher")
    src[len(src) // 2:] = multimic.SOURCES.index("mic2")
    y = multimic.composite(tracks, src)
    assert y[SR] == pytest.approx(0.2) and y[9 * SR] == pytest.approx(0.5)
    mid = (len(src) // 2) * 512
    assert 0.2 < y[mid] < 0.5                                    # a crossfade, not a jump
    assert np.all(np.abs(np.diff(y[mid - 400: mid + 400])) < 0.01)


def test_seats_in_lesson_seconds():
    s = multimic.seats_in_lesson([{"student_id": KA, "mic": 2, "at": "2026-11-28T10:31:00Z"}], ROW, (20.0, 380.0))
    assert s.mic_of(KA, 59) is None and s.mic_of(KA, 61) == "mic2"   # 10:31:00 is lesson second 60


def test_a_board_filled_after_the_lesson_seats_the_children_for_the_whole_lesson():
    """Owner, 30 Nov 2026: the board is often filled after class; the lesson here ends at 10:36 (second 360)."""
    s = multimic.seats_in_lesson([
        {"student_id": KA, "mic": 1, "at": "2026-11-28T10:50:00Z"},   # after the lesson
        {"student_id": KB, "mic": 2, "at": "2026-11-28T10:50:05Z"},   # after the lesson ...
        {"student_id": KB, "mic": 3, "at": "2026-11-28T10:51:00Z"},   # ... then corrected: the last one wins
        {"student_id": KC, "mic": 4, "at": "2026-11-28T10:32:00Z"},   # during the lesson: kept as a move at second 120
    ], ROW, (20.0, 380.0))
    assert s.mic_of(KA, 0) == "mic1" and s.mic_of(KA, 359) == "mic1"
    assert s.mic_of(KB, 0) == "mic3" and s.mic_of(KB, 200) == "mic3"
    assert s.mic_of(KC, 119) is None and s.mic_of(KC, 121) == "mic4"
    assert s.at("mic1", 10) == {KA}


def test_only_the_later_upload_of_the_same_file_is_the_copy():
    """Sun Class (29 Nov) transmitter 1 carried a file first uploaded for the 28 Nov pilot's transmitter 4."""
    stray = {"name": "20251008_2228_0005_32Float.wav", "bytes": 345628844, "last_modified": "2025-10-08T15:58:16.000Z"}
    own = {"name": "20251010_0111_0009_32Float.wav", "bytes": 345628844, "last_modified": "2025-10-09T18:41:50.000Z"}

    class Api:
        def select(self, table, q):
            return [{"recording_id": "pilot", "track": "mic4", "source": {"files": [dict(stray)]},
                     "import_started_at": "2026-11-28T12:00:00+00:00"},
                    {"recording_id": "sun", "track": "mic1", "source": {"files": [dict(stray), dict(own)]},
                     "import_started_at": "2026-11-29T19:00:00+00:00"}]
    files = {"mic1": [stray, own]}
    assert multimic.copies_of_other_lessons(Api(), "sun", files) == {"mic1": {stray["name"]: ("pilot", "mic4")}}
    assert multimic.copies_of_other_lessons(Api(), "pilot", {"mic4": [stray]}) == {}   # the original is not a copy


def test_seats_guessed_from_taps_follow_a_child_who_moves(monkeypatch):
    """Owner, 30 Nov 2026: no board ("the students moved around a lot"); the taps say where each child was."""
    import enrol
    where = {(100.0, 130.0): ("mic1", 12.0), (1500.0, 1530.0): ("mic3", 9.0), (1600.0, 1620.0): ("mic2", 2.0)}
    monkeypatch.setattr(enrol, "turn_mic", lambda act, a, b, s=None: where[(a, b)])
    s = multimic.seats_from_taps([(KA, 100.0, 130.0), (KA, 1500.0, 1530.0), (KB, 1600.0, 1620.0)], act={})
    H = multimic.TAP_SEAT_HOLD_S
    assert s.mic_of(KA, 0.0) == "mic1" and s.mic_of(KA, 130.0 + H - 1) == "mic1"
    assert s.mic_of(KA, 130.0 + H + 1) is None                   # far from any tap: no guess
    assert s.mic_of(KA, 1500.0 - H + 1) == "mic3" and s.mic_of(KA, 1530.0 + H - 1) == "mic3"
    assert KB not in s.by_child                                   # a 2 dB lead says nothing: no guess for B


def test_close_taps_switch_seat_at_the_midpoint(monkeypatch):
    import enrol
    where = {(100.0, 120.0): ("mic1", 10.0), (400.0, 420.0): ("mic4", 10.0)}
    monkeypatch.setattr(enrol, "turn_mic", lambda act, a, b, s=None: where[(a, b)])
    s = multimic.seats_from_taps([(KA, 100.0, 120.0), (KA, 400.0, 420.0)], act={})
    assert s.mic_of(KA, 259.0) == "mic1" and s.mic_of(KA, 261.0) == "mic4"
    assert multimic.seats_from_taps([], act={}) is None


def test_a_seat_guessed_from_taps_never_names_a_child_and_is_offered_as_a_guess():
    import attribute
    import voice
    seg = {"a": 10.0, "e": 10.8, "excess": {"mic1": 20.0, "mic2": 1.0}}   # short, a strong lead on mic 1
    hints = attribute.Seats([{"student_id": KA, "mic": "mic1", "t": 0.0}])
    r = attribute.attribute([seg], {}, {}, {}, attribute.Seats([]), None, hints=hints)[0]
    assert r["named"] is None and r["hint_top"] == [KA] and r["seated_top"] == []
    board = attribute.Seats([{"student_id": KA, "mic": "mic1", "t": 0.0}])
    assert attribute.attribute([seg], {}, {}, {}, board, None)[0]["named"] == KA   # the board itself still names
    v = np.ones(4) / 2.0
    res = [{"a": 0.0, "e": 4.0, "mics": ["mic1"], "named": None, "vecs": {voice.SETTINGS["shown_model"]: v},
            "seated_top": [], "hint_top": [KA], "score": None, "guesses": {}}]
    g = attribute.make_groups(res, None)[0]
    assert g["seated"] == [KA] and g["seated_by"] == "taps"


def test_an_after_the_lesson_seat_replaces_the_childs_in_lesson_moves():
    s = multimic.seats_in_lesson([
        {"student_id": KA, "mic": 1, "at": "2026-11-28T10:31:00Z"},   # during the lesson
        {"student_id": KA, "mic": 2, "at": "2026-11-28T11:00:00Z"},   # the teacher's account after class
    ], ROW, (20.0, 380.0))
    assert s.mic_of(KA, 0) == "mic2" and s.mic_of(KA, 100) == "mic2"


# ------------------------------------------------------------------ a mic the board seats but nobody uploaded
class SeatsApi:
    """Jupiter, 1 Dec 2026: the board seats children at mics 1-4; the server holds mics 1, 2, 4 (and maybe 3 half)."""
    def __init__(self, board, tracks):
        self.board, self.tracks = board, tracks

    def rpc(self, fn, args=None):
        assert fn == "lesson_monitor_mic_map"
        return self.board

    def select(self, table, q):
        assert table == "class_recording_tracks"
        return [{"track": t, "import_state": s} for t, s in self.tracks.items()]


def test_board_mic_never_uploaded_is_named():
    board = [{"student_id": KA, "mic": n, "at": "2026-12-01T16:23:54Z"} for n in (1, 2, 3, 4)]  # ints, as the RPC gives
    api = SeatsApi(board, {"mic1": "complete", "mic2": "complete", "mic4": "complete"})
    assert multimic.not_uploaded_mics(api, ROW, ["mic1", "mic2", "mic4"]) == ["not_uploaded_mic3"]
    api = SeatsApi(board, {"mic1": "complete", "mic2": "complete", "mic3": "importing", "mic4": "complete"})
    assert multimic.not_uploaded_mics(api, ROW, ["mic1", "mic2", "mic4"]) == ["import_unfinished_mic3"]
    # every seated mic is there, or no board: nothing to say
    assert multimic.not_uploaded_mics(SeatsApi(board, {}), ROW, list(multimic.MICS)) == []
    assert multimic.not_uploaded_mics(SeatsApi([], {}), ROW, ["mic1"]) == []
    # the report's "rejected" names the mic, as MicHealth reads it
    assert multimic._alignment({}, ["not_uploaded_mic3"])["rejected"] == {"mic3": "not_uploaded_mic3"}


def test_seated_mics_reads_ints_and_names():
    assert multimic.seated_mics([{"mic": 3}, {"mic": "mic1"}, {"mic": "2"}, {"mic": None}, {"mic": 9}, {"mic": 5}]) == ["mic1", "mic2", "mic3", "mic5"]


def test_worn_teacher_track_lines_stay_teacher_and_never_enter_child_groups():
    import segments
    F = segments.FRAME_S
    n = int(20.0 / F)
    src = np.full(n, multimic.SOURCES.index("teacher"), dtype=np.int8)
    t_act = np.zeros(n, dtype=bool)
    t_act[int(2.0 / F): int(6.0 / F)] = True      # 4 s of lapel speech inside a 10 s line (40 % >= 30 %)
    kid_act = np.zeros(n, dtype=bool)
    kid_act[int(3.0 / F): int(5.0 / F)] = True    # overlapping child activity drops exclusive share below 60 %
    act = {"teacher": t_act, "child": {"mic1": kid_act}, "teacher_ref": {"ok": True}}
    lines = [{"t": 1.0, "e": 11.0, "text": "Only the winning team gets a sticker."}]
    multimic.line_sources(lines, src, act)
    assert lines[0]["src"] == "teacher" and lines[0]["who"] == "T"
    # Even if who were missing on a teacher-track line, lines_to_groups never attaches it to a child group:
    raw_line = [{"t": 1.0, "e": 11.0, "src": "teacher", "who": None, "text": "Only one person gets it."}]
    groups = [{"key": "G1", "lines": []}]
    multimic.lines_to_groups(raw_line, [{"a": 1.0, "e": 11.0, "group": "G1"}], groups)
    assert "g" not in raw_line[0] and groups[0]["lines"] == []


def test_adult_voice_veto_and_roll_call_span_tagging():
    import segments
    emb = BandEmbedder()
    teach_voiceprints()
    # Synthetic 40 s tracks: teacher speaks on lapel (broadband) at 2..10 s, then walks up to mic3 at 14..20 s.
    n = 40 * SR
    t_sig = np.zeros(n, dtype=np.float32)
    adult_wave = voice(40, SR, 777, f0=165)  # broadband adult voice distinct from KA/KB/KC narrow bands
    t_sig[2 * SR: 10 * SR] = adult_wave[2 * SR: 10 * SR]
    m3 = np.zeros(n, dtype=np.float32)
    m3[2 * SR: 10 * SR] = 0.15 * adult_wave[2 * SR: 10 * SR]   # normal bleed during teacher_spans
    m3[14 * SR: 20 * SR] = 0.85 * adult_wave[14 * SR: 20 * SR]  # teacher walks right up to mic3
    m3[24 * SR: 30 * SR] = voice(6, SR, 88, band=BANDS[KB])     # real child KB at mic3
    tracks = {"mic3": m3}
    act = {"teacher_ref": {"ok": True}, "db": {"mic3": segments.band_db(m3)},
           "teacher": np.zeros(len(segments.band_db(m3)), dtype=bool), "child": {"mic3": np.zeros(len(segments.band_db(m3)), dtype=bool)}}
    results = [
        {"a": 14.0, "e": 20.0, "mics": ["mic3"], "lead_db": 12.0, "named": None, "vecs": {"ecapa": emb.embed(m3[14 * SR: 20 * SR])}},
        {"a": 24.0, "e": 30.0, "mics": ["mic3"], "lead_db": 12.0, "named": None, "vecs": {"ecapa": emb.embed(m3[24 * SR: 30 * SR])}},
    ]
    prints = multimic.prints_for(["ecapa"], {KA, KB, KC}, 10.0)
    veto = multimic.adult_voice_veto(act, tracks, [(2.0, 10.0)], results, [False, False], {"ecapa": emb}, prints, [], [])
    assert veto["lapel"] is True and veto["segments"] == 1
    assert results[0].get("adult") == "lapel" and not results[1].get("adult")
    lines = [
        {"t": 14.2, "e": 19.8, "src": "mic3", "who": None, "text": "Teacher will sing first, do not sing."},
        {"t": 24.2, "e": 29.8, "src": "mic3", "who": None, "text": "It is a purple cat!"},
        {"t": 32.0, "e": 38.0, "src": "mic3", "who": None, "text": "My mom can sing a song."},
    ]
    multimic.mark_adult_and_enrol_lines(lines, results, [(KB, 31.0, 39.0, "read")], tref_ok=True)
    assert lines[0].get("adult") is True and lines[0].get("who") == "T"
    assert not lines[1].get("adult") and not lines[1].get("enrol")
    assert lines[2].get("enrol") is True


def test_a_copy_is_found_beyond_the_first_thousand_tracks():
    f = {"name": "a.wav", "bytes": 5, "last_modified": "x"}
    other = [{"recording_id": f"r{i:05d}", "track": "mic1", "source": {"files": [{"name": f"{i}.wav", "bytes": i}]},
              "import_started_at": "2026-11-01T00:00:00+00:00"} for i in range(1500)]
    rows = other + [{"recording_id": "zold", "track": "mic4", "source": {"files": [dict(f)]}, "import_started_at": "2026-11-28T00:00:00+00:00"},
                    {"recording_id": "zz", "track": "mic1", "source": {"files": [dict(f)]}, "import_started_at": "2026-11-29T00:00:00+00:00"}]

    class Api:
        def select(self, table, q):
            assert q["order"] == "recording_id,track"
            a = int(q.get("offset", 0))
            return rows[a:a + min(1000, int(q.get("limit", 1000)))]
    assert multimic.copies_of_other_lessons(Api(), "zz", {"mic1": [f]}) == {"mic1": {"a.wav": ("zold", "mic4")}}
