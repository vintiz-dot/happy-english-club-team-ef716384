"""bleed_probe.py on synthetic classrooms (never a real voice): its copy of the engine's rule gives the engine's own
answer, its figures are numbers only, and it tells a mic that is nearly silent (but not zeros) while the teacher talks
from a mic that hears the teacher."""
from __future__ import annotations

import json

import numpy as np
import pytest

import bleed_probe as P
import segments as S
from lark_room import classroom
from test_segments import KIDS, TEACH, frames, late_room


@pytest.fixture(scope="module")
def room():
    tracks, _ = classroom(90, TEACH, KIDS)
    return tracks, S.activity(tracks, use_silero=False)


def faint_room(start_s=150.0, level=4e-5):
    """late_room, but where the transmitters have no file the track is a faint hiss, not zeros (padding that went
    through a lossy codec, or a transmitter left in its case): it reads as "has sound" and hears nothing. The
    teacher talks 0-60 s and 130-150 s before the mics really begin, 200-230 s after."""
    tracks = late_room(start_s=start_s)
    rng = np.random.default_rng(7)
    for m in ("mic1", "mic2", "mic3", "mic4"):
        k = int(start_s * S.SR)
        tracks[m][:k] = (rng.standard_normal(k) * level).astype(np.float32)
    return tracks


def test_the_probes_rule_is_the_engines_rule(room):
    _, act = room
    est = P.bleeds(act)
    assert {m: round(v, 1) for m, v in est["now"].items()} == act["bleed"]
    teacher, child = P.decide(act, est["now"])
    assert np.array_equal(teacher, act["teacher"])
    for m in act["child"]:
        assert np.array_equal(child[m], act["child"][m]), m


def test_the_same_holds_where_mics_begin_late():
    act = S.activity(late_room(), use_silero=False)
    teacher, child = P.decide(act, P.bleeds(act)["now"])
    assert np.array_equal(teacher, act["teacher"])
    assert all(np.array_equal(child[m], act["child"][m]) for m in act["child"])


def test_figures_are_numbers_only_and_json(room):
    tracks, act = room
    out = P.measure(tracks, act, turns=[(20, 30), (60, 68)])
    text = json.dumps(out)
    for word in ("student", "child_id", "name", "vec", "embedding"):
        assert word not in text
    assert out["teacher"]["engine_teacher_s"] == round(float(act["teacher"].sum()) * S.FRAME_S, 1)
    assert set(out["rules"]) == set(P.RULES) and out["turns_s"] > 15
    for m in ("mic1", "mic3", "mic4"):
        assert 14 < out["mics"][m]["bleed"]["now"] < 22 and 14 < out["mics"][m]["bleed"]["heard"] < 22
    assert out["samples"]["mic1"]["zero_share"] == 0.0
    # in a healthy room the candidate rules change little
    now, heard = out["rules"]["now"], out["rules"]["heard"]
    assert abs(now["child_s"] - heard["child_s"]) < 3 and abs(now["teacher_s"] - heard["teacher_s"]) < 3
    assert heard["child_in_turns_s"] > 0.8 * now["child_in_turns_s"]


def test_a_mic_that_is_faint_but_not_zeros_spoils_the_engines_bleed_and_the_probe_shows_it():
    tracks = faint_room()
    act = S.activity(tracks, use_silero=False)
    assert all(v > 40 for v in act["bleed"].values()), act["bleed"]      # the fault as the kept lessons show it
    out = P.measure(tracks, act)
    for m in ("mic1", "mic2", "mic3", "mic4"):
        row = out["mics"][m]
        assert row["bleed"]["now"] > 40 and 14 < row["bleed"]["heard"] < 22, row["bleed"]
        assert row["has_sound_share"] == 1.0 and row["wearer_heard_share"] < 0.5
        assert row["gap"]["p75"] > 40 and row["gap_heard"]["p50"] < 25
        assert row["blocks_10min"][0]["gap_p50"] > 40
    now, heard = out["rules"]["now"], out["rules"]["heard"]
    # 200-230 s: the teacher alone, the mics hear them. By the engine's bleed that is child speech; by "heard" not
    # (kidB's own voice reaches the lapel too, so a little child speech lies over lapel speech by any rule)
    assert now["child_over_wearer_s"] > 8 and heard["child_over_wearer_s"] < 1, (now, heard)
    assert now["child_over_lapel_speech_s"] - heard["child_over_lapel_speech_s"] > 8
    assert heard["teacher_s"] > now["teacher_s"] - 1
    _, child = P.decide(act, P.bleeds(act)["heard"])
    for m in child:
        assert not child[m][frames(201, 229)].any()
    assert child["mic3"][frames(161, 174)].mean() > 0.4                   # kidB's own turn is still child speech


def test_the_envelope_tells_the_teachers_voice_at_a_mic_from_something_unrelated():
    tracks = faint_room()
    act = S.activity(tracks, use_silero=False)
    env = P.figures(act, turns=[(100, 120), (160, 175)])["envelope"]["kinds"]
    assert env["wearer_heard_at_the_mic"]["pct"]["p50"] > 0.8            # the mic rises and falls with the lapel
    # the engine's "child speech" under the talking teacher follows the lapel just the same: it is the teacher
    assert env["child_over_wearer"]["s"] > 8 and env["child_over_wearer"]["pct"]["p25"] > 0.8
    assert env["unrelated_3s_apart"]["pct"]["p50"] < 0.5                  # three seconds apart it does not


def test_env_corr_is_nan_where_there_is_nothing_to_compare():
    x = np.concatenate([np.full(100, -60.0), np.linspace(-60, -30, 100)])
    r = P.env_corr(x, x.copy(), np.ones(200, dtype=bool))
    assert np.isnan(r[:60]).all() and np.nanmin(r[120:180]) > 0.99
    r = P.env_corr(x, x.copy(), np.zeros(200, dtype=bool))
    assert np.isnan(r).all()


def test_without_a_teacher_track_only_the_margin_rule_is_reported():
    tracks, _ = classroom(90, TEACH, KIDS)
    tracks.pop("teacher")
    act = S.activity(tracks, use_silero=False)
    out = P.measure(tracks, act)
    assert out["teacher"] is None and list(out["rules"]) == ["now"] and "envelope" not in out
    assert out["rules"]["now"]["child_s"] > 5 and "bleed" not in out["mics"]["mic1"]
    json.dumps(out)


def test_block_bleeds_follow_a_lapel_whose_gain_moves():
    tracks, _ = classroom(90, TEACH, KIDS)
    act = S.activity(tracks, use_silero=False)
    est = P.bleeds(act)
    arr = P.block_bleeds(act, est["heard"])
    assert set(arr) == set(est["heard"]) and all(len(v) == act["n"] for v in arr.values())
    assert all(14 < float(np.median(v)) < 22 for v in arr.values())
    assert P.block_bleeds(act, {}) == {}


def test_act_with_gives_the_engine_its_own_answer_back_and_the_candidates_theirs(room):
    _, act = room
    same = P.act_with(act, "now")
    assert np.array_equal(same["teacher"], act["teacher"]) and same["bleed"] == act["bleed"]
    for m in act["child"]:
        assert np.array_equal(same["child"][m], act["child"][m]) and np.allclose(same["excess"][m], act["excess"][m])
    assert same["db"] is act["db"]                                        # nothing big is copied
    faint = S.activity(faint_room(), use_silero=False)
    fixed = P.act_with(faint, "heard")
    assert all(14 < v < 22 for v in fixed["bleed"].values())
    segs = S.child_segments(fixed)                                        # the engine's own next step runs on it
    assert not [x for x in segs if x["a"] < 229 and x["e"] > 201]         # the teacher alone: nobody's child speech
    assert [x for x in segs if x["a"] < 175 and x["e"] > 160 and x["top"] == "mic3"]
    assert [x for x in S.child_segments(faint) if x["a"] < 229 and x["e"] > 201]   # as the engine has it today
    with pytest.raises(ValueError):
        P.act_with(act, "nope")
    no_teacher = {**act, "db": {k: v for k, v in act["db"].items() if k != "teacher"}}
    assert P.act_with(no_teacher, "heard") is None


def test_a_teacher_track_at_the_wrong_place_on_the_timeline_shows_as_a_lag(room):
    tracks, act = room
    lag = P.figures(act)["lapel_lag"]
    assert set(lag) == {"room", "mic1", "mic2", "mic3", "mic4"}
    assert lag["room"]["lesson"]["best_lag_s"] == 0.0 and lag["room"]["lesson"]["r_at_0"] > 0.5
    assert abs(lag["mic2"]["lesson"]["best_lag_s"]) < 0.1
    late = dict(tracks)
    k = int(4.0 * S.SR)                                                   # the lapel written 4 s too late
    late["teacher"] = np.concatenate([np.zeros(k, np.float32), tracks["teacher"][:-k]])
    out = P.measure(late, S.activity(late, use_silero=False))
    row = out["lapel_lag"]["room"]["lesson"]
    assert -4.2 < row["best_lag_s"] < -3.8 and row["r_best"] > row["r_at_0"] + 0.2, row
    assert all(v is None or -4.3 < v < -3.7 for v in out["lapel_lag"]["room"]["thirds"])
    json.dumps(out)


def test_lag_scan_needs_something_to_compare():
    x = np.zeros(1000)
    assert P.lag_scan(x, x, np.ones(1000, dtype=bool)) is None
    assert P.lag_scan(x, x, np.zeros(1000, dtype=bool)) is None
