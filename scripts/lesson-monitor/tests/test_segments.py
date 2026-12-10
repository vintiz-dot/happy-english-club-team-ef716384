"""segments.py on a synthetic classroom: teacher speech from the lapel, child speech at the right mic, a child talking
over the teacher kept (overlap), two children at different mics split. The margin engine (no Silero) keeps these
deterministic; one test checks Silero runs and has the frame grid."""
from __future__ import annotations

import numpy as np
import pytest

import segments as S
from lark_room import classroom

KIDS = {"kidA": ("mic1", [(20, 30)], 1), "kidB": ("mic3", [(44, 50)], 2), "kidC": ("mic4", [(60, 64), (64.2, 68)], 3)}
TEACH = [(0, 18), (40, 52), (70, 88)]  # kidB talks OVER the teacher (44-50)


@pytest.fixture(scope="module")
def act():
    tracks, _ = classroom(90, TEACH, KIDS)
    return S.activity(tracks, use_silero=False)


def frames(a, b):
    return slice(int(a / S.FRAME_S), int(b / S.FRAME_S))


# lark_synth's voices pause between phrases about 40 % of the time, so a speaker "on" for 10 s talks for about 6.


def test_teacher_found_from_the_lapel(act):
    t = act["teacher"]
    for a, b in TEACH:
        assert t[frames(a + 0.5, b - 0.5)].mean() > 0.45
    assert t[frames(20.5, 29.5)].mean() < 0.1  # kidA alone: not the teacher
    assert t[frames(60.5, 67.5)].mean() < 0.1


def test_teacher_bleed_measured_per_mic(act):
    assert sorted(act["bleed"]) == ["mic1", "mic2", "mic3", "mic4"]   # the room's four mics (S.MICS names up to 8)
    for m in act["bleed"]:
        assert 14 < act["bleed"][m] < 22  # the classroom puts the teacher 18 dB down at every mic


def test_child_at_the_right_mic(act):
    segs = S.child_segments(act)
    a = [s for s in segs if s["a"] < 30 and s["e"] > 20]
    assert a and all(s["top"] == "mic1" for s in a)
    assert sum(s["e"] - s["a"] for s in a) > 4.5
    assert not any(s["overlap"] for s in a)


def test_child_over_the_teacher_is_kept_as_overlap(act):
    segs = S.child_segments(act)
    b = [s for s in segs if s["a"] < 50 and s["e"] > 44]
    assert b, "a child talking over the teacher must not be dropped"
    assert all(s["top"] == "mic3" for s in b)
    assert any(s["overlap"] for s in b)
    assert sum(s["e"] - s["a"] for s in b) > 2.5


def test_teacher_alone_is_not_child_speech(act):
    segs = S.child_segments(act)
    assert not [s for s in segs if s["a"] < 17 and s["e"] > 1]
    assert not [s for s in segs if s["a"] < 87 and s["e"] > 71]


def test_two_children_at_different_mics_are_split():
    kids = {"x": ("mic1", [(10, 15)], 4), "y": ("mic4", [(15.1, 20)], 5)}
    tracks, _ = classroom(30, [], kids)
    segs = S.child_segments(S.activity(tracks, use_silero=False))
    tops = [(s["top"], round(s["a"])) for s in segs if s["e"] - s["a"] > 1]
    assert ("mic1", 10) in tops and any(t == "mic4" and 14 <= a <= 16 for t, a in tops)


def test_long_speech_is_cut_at_max_seg():
    tracks, _ = classroom(50, [], {"x": ("mic2", [(5, 45)], 6)})
    segs = S.child_segments(S.activity(tracks, use_silero=False))
    assert segs and max(s["e"] - s["a"] for s in segs) <= S.SETTINGS["max_seg_s"] + 0.01


def test_noise_floor_is_each_tracks_own(act):
    """mic3's hiss is quieter than mic2's: their floors differ by about that, never normalised away."""
    f2 = np.median(act["db"]["mic2"] - act["margin"]["mic2"])
    f3 = np.median(act["db"]["mic3"] - act["margin"]["mic3"])
    assert 6 < f2 - f3 < 11  # 0.004 vs 0.0015: 8.5 dB


def test_without_a_teacher_track_mics_still_work():
    tracks, _ = classroom(40, [], {"x": ("mic2", [(10, 20)], 7)})
    tracks.pop("teacher")
    act = S.activity(tracks, use_silero=False)
    assert not act["teacher"].any()
    segs = S.child_segments(act)
    assert segs and segs[0]["top"] == "mic2"


# ------------------------------------------------------------------ a mic with no file for part of the lesson
# 10 Dec 2026: where a transmitter has no file (switched on late, a file the alignment left out) its aligned track is
# zeros. Production reports carried a "bleed" of 47-77 dB in 7 of 9 lessons with a lapel (the room's own figure is
# about 17 dB): the bleed was measured mostly on frames where the mics had no sound, and from then on the teacher's
# voice near a mic was never explained by it.
LATE_TEACH = [(0, 60), (130, 150), (200, 230)]
LATE_KIDS = {"kidA": ("mic1", [(100, 120)], 1), "kidB": ("mic3", [(160, 175)], 2)}


def late_room(start_s=90.0, dead=None):
    """A 240 s lesson whose transmitters have no file before start_s (zeros there); dead: {mic: [(from, to)]} more."""
    tracks, _ = classroom(240, LATE_TEACH, LATE_KIDS)
    for m in ("mic1", "mic2", "mic3", "mic4"):
        tracks[m][: int(start_s * S.SR)] = 0.0
    for m, spans in (dead or {}).items():
        for a, b in spans:
            tracks[m][int(a * S.SR): int(b * S.SR)] = 0.0
    return tracks


def old_bleed(tracks):
    """The measurement as it was until 10 Dec 2026: every frame the lapel is louder than every mic, zeros included."""
    s = S.SETTINGS
    n = min(len(v) for v in tracks.values()) // S.HOP
    db = {k: S.band_db(v[: n * S.HOP], S.SR, s)[:n] for k, v in tracks.items()}
    lap = db["teacher"]
    mics = [m for m in S.MICS if m in tracks]
    own = (lap - S.noise_floor(lap, s) >= s["teacher_margin_db"]) \
        & (lap - np.max(np.vstack([db[m] for m in mics]), axis=0) >= s["wearer_db"])
    loud = own & (lap >= np.percentile(lap[own], 50))
    return {m: float(np.median(lap[loud] - db[m][loud])) for m in mics}


def test_mics_switched_on_late_do_not_spoil_the_teachers_bleed():
    tracks = late_room()
    assert all(v > 40 for v in old_bleed(tracks).values())           # the fault: "the teacher is 60 dB down"
    act = S.activity(tracks, use_silero=False)
    for m in ("mic1", "mic2", "mic3", "mic4"):
        assert 14 < act["bleed"][m] < 22, act["bleed"]                # the room's real 18 dB
    t = act["teacher"]
    for a, b in LATE_TEACH:                                           # before the mics, and after: the teacher
        assert t[frames(a + 0.5, b - 0.5)].mean() > 0.45
    segs = S.child_segments(act)
    assert not [x for x in segs if x["a"] < 149 and x["e"] > 131]     # the teacher alone is nobody's child speech
    assert not [x for x in segs if x["a"] < 229 and x["e"] > 201]
    a = [x for x in segs if x["a"] < 120 and x["e"] > 100]
    assert a and all(x["top"] == "mic1" for x in a) and sum(x["e"] - x["a"] for x in a) > 8
    b = [x for x in segs if x["a"] < 175 and x["e"] > 160]
    assert b and all(x["top"] == "mic3" for x in b)
    assert not [x for x in segs if x["e"] <= 90]                      # no file, no child speech


def test_before_the_fix_the_teacher_near_the_mics_was_child_speech():
    """The same room through the old figures: with the bleed at 60 dB the teacher's 130-150 s is child speech."""
    tracks = late_room()
    act = S.activity(tracks, use_silero=False, s=dict(S.SETTINGS, dead_db=-1000.0))   # zeros count as sound again
    assert all(v > 40 for v in act["bleed"].values())
    assert act["teacher"][frames(131, 149)].mean() < 0.1
    assert [x for x in S.child_segments(act) if x["a"] < 149 and x["e"] > 131]


def test_a_mic_with_sound_only_while_the_teacher_is_quiet_takes_the_other_mics_bleed():
    # mic4's only file covers 95-128 s: the teacher never talks in it
    tracks = late_room(dead={"mic4": [(128, 240)]})
    act = S.activity(tracks, use_silero=False)
    others = sorted(act["bleed"][m] for m in ("mic1", "mic2", "mic3"))
    assert act["bleed"]["mic4"] == round(others[1], 1) and 14 < others[0] and others[2] < 22
    assert act["teacher"][frames(131, 149)].mean() > 0.45
    assert not act["child"]["mic4"][frames(128.5, 240)].any()         # zeros are never speech


def test_the_floor_does_not_sit_at_zero_after_a_file_begins():
    """Right after a transmitter's file begins the trailing minute is mostly zeros: the floor must be the mic's own
    hiss at once, or everything it hears for most of a minute is 60 dB "over its floor"."""
    tracks = late_room()
    act = S.activity(tracks, use_silero=False)
    for m in ("mic2", "mic4"):                                        # nobody sits there: only hiss at 91-99 s
        assert np.median(act["margin"][m][frames(91, 99)]) < 6
        assert act["margin"][m][frames(0, 89)].max() < 0              # no file: far under the floor, never speech


def test_with_every_mic_silent_the_lapel_alone_says_teacher():
    tracks = late_room()
    act = S.activity(tracks, use_silero=False)
    assert act["teacher"][frames(1, 59)].mean() > 0.45                # 0-60 s: no mic has a file yet


def test_runs():
    m = np.array([0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 1], dtype=bool)
    assert S.runs(m) == [(1, 3), (4, 5), (8, 11)]
    assert S.runs(m, merge_gap=1) == [(1, 5), (8, 11)]
    assert S.runs(m, min_len=3) == [(8, 11)]


@pytest.mark.skipif(S.silero_path() is None, reason="faster-whisper's Silero file is not installed here")
def test_silero_runs_on_the_frame_grid():
    x = (0.01 * np.random.default_rng(0).standard_normal(16000 * 5)).astype(np.float32)
    p = S.silero_probs(x)
    assert p.shape == (len(x) // S.HOP,)
    assert (p >= 0).all() and (p <= 1).all()
    tracks, _ = classroom(20, [(2, 8)], {"x": ("mic1", [(10, 15)], 8)})
    act = S.activity(tracks, use_silero=True)
    assert act["vad_engine"] == "silero"
