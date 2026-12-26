"""micfirst_probe.py: the measuring of "name by mic first" on arrays. Synthetic audio only."""
from __future__ import annotations

import numpy as np
import pytest

import align
import attribute
import micfirst_probe as mp
import replay
from lark_room import SR, classroom
from lark_synth import on_mic_clock
from test_multimic import BANDS, KA, KB, KC, BandEmbedder


def R(a, e, mic, lead, seated=(), named=None, vec=None):
    return {"a": a, "e": e, "mics": [mic] if mic else [], "lead_db": lead, "seated_top": list(seated), "named": named,
            "tier": "seat" if named else None, "overlap": False, "vecs": {"ecapa": vec} if vec is not None else {}}


def test_lead_and_board_tables_count_seconds():
    res = [R(0, 1, "mic1", 12.0, [KA]), R(2, 6, "mic1", 7.0, [KA]), R(10, 12, "mic2", 4.0, [KB, KC]),
           R(20, 25, "mic2", 9.0, [KB, KC]), R(30, 30.5, "mic2", 8.0, [KB, KC]), R(40, 41, None, 0.0)]
    lt = mp.lead_table(res)
    assert lt["seconds"]["<1.2"] == {"10+": 1.0, "6-10": 0.5, "none": 1.0}
    assert lt["seconds"]["3+"] == {"6-10": 9.0}
    assert lt["clear_share"] == pytest.approx(10.5 / 13.5) and lt["strong_share"] == pytest.approx(1 / 13.5)
    bt = mp.board_table(res)
    assert bt["clear"] == {"seat1": 5.0, "seat2": 5.5, "seat2_voiceable": 5.0, "seat2_short": 0.5}
    assert bt["weak"]["seat2"] == 2.0 and bt["no_mic"] == 1.0


def test_children_at_takes_each_childs_nearest_other_turn():
    bound = [(KA, 10.0, "mic1", "t0"), (KA, 500.0, "mic3", "t1"), (KB, 20.0, "mic1", "t2")]
    assert mp.children_at(bound, "mic1", 30.0) == {KA, KB}
    assert mp.children_at(bound, "mic3", 480.0) == {KA}           # KA moved; KB's only turn was at mic 1
    assert mp.children_at(bound, "mic1", 30.0, skip_unit="t0") == {KB}  # the turn being scored never binds itself


def test_closed_set_two_voices_apart():
    rng = np.random.default_rng(1)
    a, b = np.eye(8)[0], np.eye(8)[1]

    def clip(base, child, turn, d):
        v = base + 0.2 * rng.standard_normal(8)
        return {"v": v / np.linalg.norm(v), "child": child, "turn": turn, "d": d}
    truth = [clip(a, KA, t, 2.0) for t in (0, 0, 2, 2)] + [clip(b, KB, t, 2.0) for t in (1, 1, 3, 3)]
    cs = mp.closed_set(truth)
    assert cs["children"] == 2
    for mode in ("other_clip", "other_turn"):
        assert cs[mode]["1.2-3"]["clips"] == 8 and cs[mode]["1.2-3"]["nway_right"] == 1.0
        assert cs[mode]["1.2-3"]["pair_right"] == 1.0
    assert cs["other_turn"]["1.2-3"]["pair_same_mic_right"] is None      # no mic given: nothing counted as one mic
    shared = mp.closed_set([dict(r, mic="mic2") for r in truth])
    assert shared["other_turn"]["1.2-3"]["pair_same_mic_right"] == 1.0 and shared["other_turn"]["1.2-3"]["pair_same_mic_s"] == 16.0
    one_turn = [dict(r, turn=0 if r["child"] == KA else 1) for r in truth]
    assert mp.closed_set(one_turn)["other_turn"]["1.2-3"]["clips"] == 0  # nothing from another turn to anchor on


def test_probe_on_a_synthetic_classroom(monkeypatch):
    import segments
    monkeypatch.setattr(segments, "silero_path", lambda: None)
    monkeypatch.setitem(align.SETTINGS, "hop_s", 20.0)
    kids = {KA: ("mic1", [(20, 40), (100, 120)], 31), KB: ("mic3", [(50, 70), (130, 150)], 32)}
    tracks, _ = classroom(200, [(0, 15), (75, 95), (160, 190)], kids, bands=BANDS)
    mics = {m: on_mic_clock(tracks[m], SR, 4.0 + i, 30.0 * i, 210) for i, m in enumerate(("mic1", "mic2", "mic3", "mic4"))}
    emb = BandEmbedder()
    seats = attribute.Seats([{"student_id": KA, "mic": "mic1", "t": 0.0}, {"student_id": KB, "mic": "mic3", "t": 0.0}])
    res = replay.run_engine(tracks["room"], tracks["teacher"], mics, {"ecapa": emb}, {}, seats, None, log=lambda *_: None)
    marks = [{"kind": "student", "student_ids": [KA], "t_s": 19.0, "part": None},
             {"kind": "student", "student_ids": [KB], "t_s": 49.0, "part": None},
             {"kind": "stop", "student_ids": [], "t_s": 71.0, "part": None},
             {"kind": "student", "student_ids": [KA], "t_s": 99.0, "part": None},
             {"kind": "student", "student_ids": [KB], "t_s": 129.0, "part": None},
             {"kind": "stop", "student_ids": [], "t_s": 151.0, "part": None}]
    turns = mp.truth_turns(marks, 200.0, res["act"])
    assert [t["child"] for t in turns] == [KA, KB, KA, KB] and [t["unit"] for t in turns] == ["t0", "t1", "t2", "t3"]
    out = mp.analyse(res["results"], res["act"], res["teacher_spans"], seats, turns, 200.0, ["ecapa"])
    assert out["lead"]["clear_share"] > 0.9
    ts = out["turns"]["summary"]
    assert ts["turns"] == 4 and ts["with_mic"] == 4 and ts["mic_is_board_mic"] == 4 and ts["children_at_two_mics"] == 0
    for name in ("board", "own_turns"):
        mf = out["mic_first"][name]
        assert mf["right"] > 30 and mf["wrong"] == 0 and mf["set_wrong"] == 0
    v = out["voice"]["ecapa"]
    assert v["truth"]["children"] == 2
    got = [b for b in v["truth"]["other_turn"].values() if b["clips"]]
    assert got and all(b["pair_right"] == 1.0 for b in got)
    assert set(v["per_mic"]) == {"mic1", "mic3"} and v["per_mic"]["mic1"]["seated"] == 1
    text = str(out)
    assert KA not in text and KB not in text          # aliases only: no child id in what is printed
    assert out["today"]["named_s"] == 0               # no voiceprints given: today's engine names nothing


def test_answered_groups_are_truth_and_check_the_bleed_fix():
    v1, v2 = np.eye(8)[0], np.eye(8)[1]
    res = [R(10, 12, "mic1", 9.0, [], vec=v1), R(50, 53, "mic1", 9.0, [], vec=v1), R(20, 22, "mic2", 9.0, [], vec=v2),
           R(60, 63, "mic2", 9.0, [], vec=v2), R(80, 81, "mic2", 9.0, [], vec=v2)]
    answers = [{"key": "G1", "answer": "child", "child": KA, "spans": [[10, 12]]},
               {"key": "G2", "answer": "child", "child": KA, "spans": [[50, 53]]},
               {"key": "G3", "answer": "child", "child": KB, "spans": [[20, 22], [60, 63]]},
               {"key": "G4", "answer": "child", "child": KB, "spans": [[80, 81]]},
               {"key": "G5", "answer": "teacher", "child": None, "spans": [[100, 104]]}]
    act = {"teacher": np.zeros(10, dtype=bool), "child": {}, "db": {}, "vad": {}}
    turns = mp.truth_turns([], 200.0, act, answers)
    assert [t["unit"] for t in turns] == ["gG1", "gG2", "gG3", "gG3", "gG4"]
    mics_of = mp.turn_mics(turns, act, res)
    assert mics_of == ["mic1", "mic1", "mic2", "mic2", "mic2"]
    bound = [(t["child"], (t["a"] + t["b"]) / 2, m, t["unit"]) for t, m in zip(turns, mics_of)]
    mf = mp.mic_first_truth(res, turns, attribute.Seats([]), bound)
    assert mf["board"]["unbound"] == 11.0                         # no board: nothing bound by it
    assert mf["own_turns"]["right"] == 11.0 and mf["own_turns"]["wrong"] == 0
    assert mf["own_turns_short_clips"]["right"] == 1.0
    reach = mp.own_turns_reach(res + [R(150, 151, "mic3", 9.0), R(160, 161, "mic1", 2.0)], bound)
    assert reach["all"] == {"one": 11.0, "several": 0.0, "nobody": 1.0, "low_lead": 1.0} and reach["children_bound"] == 2
    vp = mp.voice_part(res, turns, mics_of, "ecapa")
    assert vp["truth_clips"] == 5 and vp["truth"]["other_turn"]["1.2-3"]["pair_right"] == 1.0
    chk = mp.answer_check(res, answers)
    assert chk["teacher"] == {"groups": 1, "span_s": 4.0, "child_speech_now_s": 0.0}
    assert chk["child"]["groups"] == 4 and chk["child"]["child_speech_now_s"] == 11.0


def _second_run_classroom(monkeypatch):
    """KA at mic1 and KB at mic3 with two tapped turns each, KA talking again at 165-185 s; the board has the two
    children the other way round."""
    import types

    import segments
    monkeypatch.setattr(segments, "silero_path", lambda: None)
    monkeypatch.setitem(align.SETTINGS, "hop_s", 20.0)
    kids = {KA: ("mic1", [(20, 40), (100, 120), (165, 185)], 31), KB: ("mic3", [(50, 70), (130, 150)], 32)}
    tracks, _ = classroom(200, [(0, 15), (75, 95), (152, 162)], kids, bands=BANDS)
    mics = {m: on_mic_clock(tracks[m], SR, 4.0 + i, 30.0 * i, 210) for i, m in enumerate(("mic1", "mic2", "mic3", "mic4"))}
    emb = {"ecapa": BandEmbedder()}
    seats = attribute.Seats([{"student_id": KA, "mic": "mic3", "t": 0.0}, {"student_id": KB, "mic": "mic1", "t": 0.0}])
    n = len(tracks["room"])
    aligned, fits = {}, {}
    for m, x in mics.items():
        f = align.align_files(m, tracks["room"], x, SR, None, None)
        assert f.ok, (m, f.reason)
        aligned[m] = align.apply(x, SR, f, n)[0]
        fits[m] = f
    act = segments.activity({"room": tracks["room"], "teacher": tracks["teacher"], **aligned})
    results = attribute.attribute(segments.child_segments(act), aligned, emb, {}, seats, None)
    marks = [{"kind": "student", "student_ids": [KA], "t_s": 19.0, "part": None},
             {"kind": "student", "student_ids": [KB], "t_s": 49.0, "part": None},
             {"kind": "stop", "student_ids": [], "t_s": 71.0, "part": None},
             {"kind": "student", "student_ids": [KA], "t_s": 99.0, "part": None},
             {"kind": "student", "student_ids": [KB], "t_s": 129.0, "part": None},
             {"kind": "stop", "student_ids": [], "t_s": 151.0, "part": None}]
    lk = types.SimpleNamespace(act=act, duration_s=200.0, teacher_spans=segments.teacher_segments(act), tracks=sorted(aligned),
                               fits=fits)
    return tracks, aligned, results, marks, seats, emb, lk


def test_the_shadow_numbers_as_the_job_would_make_them(monkeypatch):
    _tracks, aligned, results, marks, seats, emb, lk = _second_run_classroom(monkeypatch)
    got = mp.shadow_part(results, lk, marks, seats, aligned, emb, {KA, KB})
    assert got["turns"]["all"] == 4 and got["turns"]["bound"] == 4 and got["children"]["bound"] == 2, got
    assert got["board"] == {"checked": 4, "same": 0, "other": 4}          # the board has the two children swapped
    # KA speaks again at 165-185 s, outside every turn: the mic names it from KA's own turns, whatever the board says
    assert got["reach"]["one_s"] > 10 and got["shown"]["would_name_s"] > 9 and got["shown"]["by_floor"]["0.10"] > 10, got
    h = got["shown"]["held_out"]["mic"]
    assert h["right_s"] > 30 and h["wrong_s"] == 0, h
    assert KA not in str(got) and KB not in str(got)


def test_each_clips_answer_is_kept_in_a_file_only_when_asked_and_never_in_the_numbers(monkeypatch, tmp_path):
    import json
    import stat
    _tracks, aligned, results, marks, seats, emb, lk = _second_run_classroom(monkeypatch)
    rows: list = []
    got = mp.shadow_part(results, lk, marks, seats, aligned, emb, {KA, KB}, rows, "rec-1")
    plain = mp.shadow_part(results, lk, marks, seats, aligned, emb, {KA, KB})
    assert {k: v for k, v in got.items() if k != "seconds_taken"} == {k: v for k, v in plain.items() if k != "seconds_taken"}
    assert KA not in str(got) and KB not in str(got)
    # KA's talk at 165-185 s is outside every turn: named by KA's own mic and voice, in the list as in the numbers
    named = [r for r in rows if r["named"]]
    assert named and {r["who"] for r in named} == {KA} and {r["mic"] for r in named} == {"mic1"}, rows
    assert abs(sum(r["len"] for r in named) - got["shown"]["would_name_s"]) < 0.2
    assert all(r["rec"] == "rec-1" and r["a"] >= 152 for r in rows)      # nothing from inside the turns
    # the file: one JSON object per line, for the job's account only; a second run of a lesson replaces its rows
    path = tmp_path / "gold" / "decisions.jsonl"
    assert mp.keep_decisions(path, "rec-1", rows) == len(rows)
    assert mp.keep_decisions(path, "rec-2", [dict(rows[0], rec="rec-2")]) == 1
    assert mp.keep_decisions(path, "rec-1", rows[:2]) == 2
    kept = [json.loads(ln) for ln in path.read_text().splitlines()]
    assert [r["rec"] for r in kept] == ["rec-2", "rec-1", "rec-1"] and kept[1:] == rows[:2]
    assert stat.S_IMODE(path.stat().st_mode) == 0o600 and not list(path.parent.glob("*.part"))
    # each clip's seconds on its mic's own stored track (mic1's clock runs 4 s ahead of the lesson's here): what the
    # labelling page plays, so the two people who check a turn hear that microphone and not the whole room
    assert mp.mic_clock(lk, rows) == len([r for r in rows if r["mic"]])
    at1 = [r for r in rows if r["mic"] == "mic1"]
    assert at1 and all(abs(r["ma"] - r["a"] - 4.0) < 0.05 and abs((r["me"] - r["ma"]) - (r["e"] - r["a"])) < 0.02 for r in at1), at1


def test_the_teacher_part_with_the_naming_rate_threads_probe_beside(monkeypatch, tmp_path):
    """bleed_probe.py is the naming-rate thread's file and is not in this branch: without a copy on the path the
    probe simply leaves the part out, and this test is skipped."""
    import multimic
    _tracks, aligned, results, marks, seats, emb, lk = _second_run_classroom(monkeypatch)
    folder = tmp_path / "pilot" / "audio" / "probe-test"            # the audio folder, as on the server
    try:
        import bleed_probe  # noqa: F401
    except ImportError:
        assert mp.teacher_part(lk, folder, aligned, marks, seats, None, {KA, KB}, True, lambda *_: None) == {}
        pytest.skip("no bleed_probe.py beside the probe")
    multimic._write(folder / "room16k.wav", _tracks["room"])
    multimic._write(folder / "teacher16k.wav", _tracks["teacher"])
    out = mp.teacher_part(lk, folder, aligned, marks, seats, None, {KA, KB}, True, lambda *_: None)
    assert set(out) == {"bleed_probe", "heard_rule"} and out["bleed_probe"]["samples"]
    hr = out["heard_rule"]
    assert hr["child_s"] > 40 and hr["turns"]["with_mic"] == 4 and hr["mic_first"]["turns"]["bound"] == 4, hr
    assert KA not in str(out) and KB not in str(out)
