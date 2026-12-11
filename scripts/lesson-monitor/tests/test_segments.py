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


# ---- is the "teacher" track a reference at all (11 Dec 2026)
def test_a_worn_lapel_is_the_reference(act):
    ref = act["teacher_ref"]
    assert ref == S.teacher_reference(act)
    assert ref["ok"] is True and ref["reason"] is None and ref["sound_share"] == 1.0 and ref["teacher_s"] > 15
    # a worn lapel is louder than every mic through its wearer's speech; the rest is the children it also hears
    assert 0.6 < ref["wearer_share"] <= 1.0


def test_no_teacher_track_is_no_reference():
    tracks, _ = classroom(90, TEACH, KIDS)
    tracks.pop("teacher")
    ref = S.activity(tracks, use_silero=False)["teacher_ref"]
    assert ref == {"ok": False, "reason": "no_track", "sound_share": 0.0, "teacher_s": 0.0, "wearer_share": None}


def test_a_teacher_track_of_zeros_is_silent():
    tracks, _ = classroom(90, TEACH, KIDS)
    tracks["teacher"] = np.zeros_like(tracks["teacher"])
    act = S.activity(tracks, use_silero=False)
    assert act["teacher_ref"]["ok"] is False and act["teacher_ref"]["reason"] == "silent"
    assert not act["teacher"].any() and act["bleed"] == {}
    # and one that stopped sending a third of the way in: sound for under 80 % of the lesson
    tracks, _ = classroom(90, TEACH, KIDS)
    tracks["teacher"][int(30 * S.SR):] = 0.0
    ref = S.activity(tracks, use_silero=False)["teacher_ref"]
    assert ref["reason"] == "silent" and 0.3 < ref["sound_share"] < 0.36


def test_a_lapel_never_louder_than_the_childrens_mics_measures_nothing():
    """A track with sound whose wearer is never clearly louder there than at a child's mic (hiss only, or a
    transmitter lying on a desk): no bleed, so nothing is teacher speech, and the report must say so."""
    tracks, _ = classroom(90, TEACH, KIDS)
    rng = np.random.default_rng(3)
    tracks["teacher"] = (rng.standard_normal(len(tracks["teacher"])) * 1e-4).astype(np.float32)
    act = S.activity(tracks, use_silero=False)
    assert act["bleed"] == {} and act["teacher_ref"]["reason"] == "not_measured" and act["teacher_ref"]["sound_share"] == 1.0


def test_a_lapel_whose_wearer_hardly_talks_is_not_the_teachers():
    # 600 s of lesson, the lapel's wearer talks for 8 s in all: under 2 % of the lesson
    tracks, _ = classroom(600, [(100, 108)], {"kidA": ("mic1", [(200, 260)], 1)})
    act = S.activity(tracks, use_silero=False)
    ref = act["teacher_ref"]
    assert act["bleed"] and ref["ok"] is False and ref["reason"] == "little_speech" and 0 < ref["teacher_s"] < 12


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


# ------------------------------------------------------------------ the lapel's clock (11 Dec 2026)
def early_lapel(tracks, frames_early=7):
    """The same lesson with the lapel's sound `frames_early` frames BEFORE the other tracks carry it (the six kept
    lessons with a teacher track: 5 to 8 frames, 0.16-0.26 s)."""
    k = frames_early * S.HOP
    t = tracks["teacher"]
    return dict(tracks, teacher=np.concatenate([t[k:], t[:k]]))     # a negative figure = the lapel runs LATE


def test_a_lapel_on_the_lessons_clock_is_left_where_it_is(act):
    lag = act["lapel_lag"]
    assert lag["frames"] == 0 and lag["s"] == 0.0 and lag["unmoved"] is None, lag


def test_a_lapel_that_runs_early_is_moved_onto_the_other_tracks_clock(act):
    tracks, _ = classroom(90, TEACH, KIDS)
    moved = S.activity(early_lapel(tracks, 7), use_silero=False)
    lag = moved["lapel_lag"]
    assert lag["frames"] == 7 and abs(lag["s"] - 0.224) < 1e-6 and lag["tracks"] >= 4, lag
    assert lag["r_best"] - lag["r_at_0"] >= S.SETTINGS["lag_min_gain"], lag
    # once moved, the lesson reads as the lesson on one clock does: the same bleed, the same teacher, the same children
    for m in act["bleed"]:
        assert abs(moved["bleed"][m] - act["bleed"][m]) < 1.0, (moved["bleed"], act["bleed"])
    sl = frames(1, 89)
    assert np.mean(moved["teacher"][sl] == act["teacher"][sl]) > 0.99
    for m in ("mic1", "mic3", "mic4"):
        assert np.mean(moved["child"][m][sl] == act["child"][m][sl]) > 0.99
    assert not [s for s in S.child_segments(moved) if s["a"] < 17 and s["e"] > 1]   # the teacher alone: nobody's child


def test_left_early_the_teachers_voice_in_a_mic_passed_for_a_child(act):
    """What the move is for: with the lapel seven frames early, each mic still carries the end of the teacher's
    every phrase after the lapel has gone quiet, and that was counted as a child at that mic."""
    tracks, _ = classroom(90, TEACH, KIDS)
    moved = S.activity(early_lapel(tracks, 7), use_silero=False)
    un = moved["lapel_lag"]["unmoved"]
    def child_s(a):
        return S.seconds(np.any(np.vstack([a["child"][m] for m in a["child"]]), axis=0))
    assert un["child_s"] > child_s(act) + 2.0, (un, child_s(act))          # seconds of the teacher called a child
    assert abs(child_s(moved) - child_s(act)) < 0.5
    assert all(un["bleed_db"][m] > act["bleed"][m] + 1.0 for m in act["bleed"]), (un, act["bleed"])  # and read too far


def test_a_lapel_that_runs_late_is_moved_back():
    tracks, _ = classroom(90, TEACH, KIDS)
    assert S.activity(early_lapel(tracks, -5), use_silero=False)["lapel_lag"]["frames"] == -5


def test_a_lapel_seconds_away_is_not_chased():
    tracks, _ = classroom(90, TEACH, KIDS)
    lag = S.activity(early_lapel(tracks, 125), use_silero=False)["lapel_lag"]   # 4 s: not a recorder's delay
    assert lag["frames"] == 0 and lag["unmoved"] is None, lag


def test_a_silent_lapel_has_no_lag():
    tracks, _ = classroom(60, [(0, 20)], {"kidA": ("mic1", [(25, 40)], 1)})
    tracks["teacher"] = np.zeros_like(tracks["teacher"])
    lag = S.activity(tracks, use_silero=False)["lapel_lag"]
    assert lag["frames"] == 0 and lag["tracks"] == 0, lag
    tracks.pop("teacher")
    assert "lapel_lag" not in S.activity(tracks, use_silero=False)


def test_lag_between_reads_which_track_is_later():
    rng = np.random.default_rng(3)
    x = np.clip(rng.normal(8, 8, 4000), 0, 30)
    y = np.roll(x, 6)
    ok = np.ones(4000, dtype=bool)
    assert S.lag_between(x, y, ok, 20)["frames"] == 6 and S.lag_between(y, x, ok, 20)["frames"] == -6
    assert S.lag_between(x, x, ok, 20) == {"r_at_0": 1.0, "r_best": 1.0, "frames": 0}
    assert S.lag_between(x, y, ok & (np.arange(4000) < 100), 20) is None       # too little to say
