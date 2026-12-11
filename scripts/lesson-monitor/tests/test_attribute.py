"""attribute.py: mic choice, seat-then-class-then-unknown, several voiceprints per child, unsure over wrong, seconds,
board corrections. A FAKE embedder (no model): audio holding the constant k/10 is "voice k"; a stretch mixing two
values sits between two voices. No real child."""
from __future__ import annotations

import numpy as np
import pytest

import attribute as A
import voice

SR = A.SR
KIDS = {1: "kid-1", 2: "kid-2", 3: "kid-3", 4: "kid-4", 5: "kid-5"}
THR = voice.threshold_for("ecapa")


class Fake:
    def __init__(self, noise=0.03, seed=0):
        self.rng, self.noise = np.random.default_rng(seed), noise

    def embed(self, x):
        v = np.zeros(8)
        vals, counts = np.unique(np.round(np.asarray(x) * 10).astype(int), return_counts=True)
        for k, c in zip(vals, counts):  # a stretch of two voices points between them
            if 0 <= k < 8:
                v[k] += c
        v = v / (np.linalg.norm(v) or 1) + self.rng.normal(0, self.noise, 8)
        return v / np.linalg.norm(v)


def prints_for(ids, n=4, noise=0.05, seed=1):
    rng = np.random.default_rng(seed)
    out = {}
    for k in ids:
        vs = []
        for _ in range(n):
            v = np.zeros(8)
            v[k] = 1.0
            v += rng.normal(0, noise, 8)
            vs.append(v / np.linalg.norm(v))
        out[KIDS[k]] = vs
    return {"ecapa": out}


def seg(a, e, excess, overlap=False):
    return {"a": a, "e": e, "excess": excess, "overlap": overlap, "top": max(excess, key=excess.get)}


def audio_with(spans, seconds=120):
    """{mic: audio}: spans [(from, to, mic, voice k)]; the voice is at full value on its mic only."""
    out = {m: np.zeros(seconds * SR, dtype=np.float32) for m in ("mic1", "mic2", "mic3", "mic4")}
    for a, b, m, k in spans:
        out[m][int(a * SR): int(b * SR)] = k / 10
    return out


EX1 = {"mic1": 25.0, "mic2": 12.0, "mic3": 2.0, "mic4": 1.0}


def test_norm_mic():
    assert [A.norm_mic(x) for x in ("mic2", 2, "2", "Mic 3", None, 0, "room", 9, 5)] == ["mic2", "mic2", "mic2", "mic3",
                                                                                     None, None, None, None, "mic5"]


def test_seats_move_with_time():
    s = A.Seats([{"student_id": "a", "mic": 1, "t": 0}, {"student_id": "b", "mic": "mic1", "t": 0},
                 {"student_id": "a", "mic": "mic3", "t": 600}, {"student_id": "b", "mic": None, "t": 900}])
    assert s.at("mic1", 10) == {"a", "b"}
    assert s.at("mic1", 700) == {"b"} and s.at("mic3", 700) == {"a"}
    assert s.at("mic1", 1000) == set() and s.mic_of("b", 1000) is None


def test_best_mics_top_two_over_the_floor():
    assert A.best_mics(seg(0, 2, EX1)) == ["mic1", "mic2"]
    assert A.best_mics(seg(0, 2, {"mic1": 9.0, "mic2": 3.0, "mic3": 1.0, "mic4": 0.0})) == ["mic1"]
    assert A.best_mics(seg(0, 2, {"mic1": 2.0, "mic2": 3.0, "mic3": 1.0, "mic4": 0.0})) == []


def test_several_voiceprints_best_k():
    v = np.zeros(8)
    v[1] = 1
    sc = A.child_scores(v, {"x": [v, v, -v, -v], "y": [v * 0.5 + 0.5]}, 2)
    assert sc["x"] == pytest.approx(1.0)


def test_seated_child_named_from_the_seat_tier():
    segs = [seg(10, 14, EX1)]
    au = audio_with([(10, 14, "mic1", 2)])
    seats = A.Seats([{"student_id": "kid-2", "mic": 1, "t": 0}, {"student_id": "kid-5", "mic": 1, "t": 0}])
    r = A.attribute(segs, au, {"ecapa": Fake()}, prints_for([1, 2, 3, 4, 5]), seats, set(KIDS.values()))
    assert r[0]["named"] == "kid-2" and r[0]["tier"] == "seat" and r[0]["mics"] == ["mic1", "mic2"]


def test_moved_child_still_named_from_the_whole_class():
    segs = [seg(10, 14, EX1)]
    au = audio_with([(10, 14, "mic1", 3)])
    seats = A.Seats([{"student_id": "kid-3", "mic": 4, "t": 0}])  # the board says mic 4; kid-3 has moved
    r = A.attribute(segs, au, {"ecapa": Fake()}, prints_for([1, 2, 3, 4, 5]), seats, set(KIDS.values()))
    assert r[0]["named"] == "kid-3" and r[0]["tier"] == "class"


def test_between_two_voices_is_unsure_not_wrong():
    """Half kid-1, half kid-2: closest to neither by the margin -> unknown."""
    au = audio_with([(10, 12, "mic1", 1), (12, 14, "mic1", 2)])
    seats = A.Seats([{"student_id": "kid-1", "mic": 1, "t": 0}, {"student_id": "kid-2", "mic": 1, "t": 0}])
    for seed in range(5):  # whatever the noise does
        r = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake(noise=0.01, seed=seed)}, prints_for([1, 2, 3], noise=0.02),
                        seats, set(KIDS.values()))
        assert r[0]["named"] is None


def test_unknown_voice_is_not_named():
    au = audio_with([(10, 14, "mic1", 6)])  # nobody has voice 6
    r = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake()}, prints_for([1, 2, 3]), A.Seats([]), set(KIDS.values()))
    assert r[0]["named"] is None


def test_child_not_in_the_lesson_never_named():
    au = audio_with([(10, 14, "mic1", 2)])
    r = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake()}, prints_for([1, 2, 3]), A.Seats([]), {"kid-1", "kid-3"})
    assert r[0]["named"] is None


def test_short_segment_is_unknown_seconds_not_embedded():
    au = audio_with([(10, 10.6, "mic1", 2)])
    r = A.attribute([seg(10, 10.6, EX1)], au, {"ecapa": Fake()}, prints_for([2]), A.Seats([]), None)
    assert r[0]["named"] is None and not r[0]["vecs"]
    sp = A.speaking_seconds(r, [])
    assert sp["unknown_s"] == pytest.approx(0.6)


def test_only_the_shown_model_names_extra_models_guess():
    au = audio_with([(10, 14, "mic1", 2)])
    pr = prints_for([1, 2, 3])
    pr["other"] = pr["ecapa"]
    r = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake(), "other": Fake(seed=3)}, pr, A.Seats([]), None)
    assert r[0]["named"] == "kid-2" and set(r[0]["guesses"]) == {"ecapa", "other"}


def lesson_results():
    """kid-1 speaks 5 times at mic1, kid-2 3 times at mic3 (the board says mic2), one unknown voice twice."""
    spans, segs = [], []
    t = 5.0
    plan = [(1, "mic1")] * 5 + [(2, "mic3")] * 3 + [(6, "mic4")] * 2
    for k, m in plan:
        spans.append((t, t + 8, m, k))
        segs.append(seg(t, t + 8, {mm: (25.0 if mm == m else 2.0) for mm in ("mic1", "mic2", "mic3", "mic4")}))
        t += 10
    seats = A.Seats([{"student_id": "kid-1", "mic": 1, "t": 0}, {"student_id": "kid-2", "mic": 2, "t": 0}])
    r = A.attribute(segs, audio_with(spans), {"ecapa": Fake()}, prints_for([1, 2, 3]), seats, set(KIDS.values()))
    return r, seats


def test_groups_in_the_old_shape():
    r, _ = lesson_results()
    gs = A.make_groups(r, rid=None)
    assert [g["suggested"] for g in gs] == ["kid-1", "kid-2", None]
    assert gs[0]["seconds"] == pytest.approx(40) and len(gs[2]["segments"]) == 2
    for g in gs:
        assert {"key", "lines", "seconds", "vec", "vecs", "suggested", "score", "blind", "guesses"} <= set(g)
    assert all("group" in x for x in r)


def test_speaking_seconds_and_talk_time():
    r, _ = lesson_results()
    sp = A.speaking_seconds(r, [(0, 5), (100, 130)])
    assert sp["children_s"] == {"kid-1": 40.0, "kid-2": 24.0} and sp["unknown_s"] == 16.0 and sp["teacher_s"] == 35.0
    tt = A.talk_time(r, [(0, 5), (100, 130)], 140)
    assert tt["teacher_pct"][0] <= 100 * 35 / 115 <= tt["teacher_pct"][1]
    assert len(tt["timeline"]) == 14 and tt["timeline"][0] == "T" and tt["timeline"][1] == "O"


def test_board_correction_suggested_for_the_moved_child():
    r, seats = lesson_results()
    sug = A.map_suggestions(r, seats)
    assert [(x["suggested"], x["mic"], x["board_mic"]) for x in sug] == [("kid-2", "mic3", "mic2")]
    assert sug[0]["seconds"] == 24.0


def test_blind_groups_hide_the_suggestion_deterministically(monkeypatch):
    r, _ = lesson_results()
    monkeypatch.setitem(A.SETTINGS, "blind_fraction", 1.0)  # the Lark engine's own share (1 in 5 normally)
    gs = A.make_groups(r, rid="rec-1")
    assert all(g["suggested"] is None for g in gs) and gs[0]["blind"] and gs[0]["guesses"]["ecapa"]["best"] == "kid-1"


def test_child_named_only_from_the_seat_has_no_score_not_nan():
    """28 Nov pilot: no voiceprints yet, a 1.1 s segment named from the seat alone (seat_short) gave its group
    score = mean([]) = NaN and the database refused the whole report."""
    segs = [seg(5.0, 6.1, {"mic1": 25.0, "mic2": 2.0, "mic3": 2.0, "mic4": 2.0})]
    seats = A.Seats([{"student_id": "kid-1", "mic": 1, "t": 0}])
    r = A.attribute(segs, audio_with([(5.0, 6.1, "mic1", 1)]), {"ecapa": Fake()}, {}, seats, set(KIDS.values()))
    assert r[0]["named"] == "kid-1" and r[0]["tier"] == "seat_short" and r[0]["score"] is None and r[0]["vecs"]
    gs = A.make_groups(r, rid=None)
    assert gs[0]["suggested"] == "kid-1" and gs[0]["score"] is None


# ------------------------------------------------------------------ what the teacher is asked about
def unknown_clip(a, e, mic, vec):
    return {"a": a, "e": e, "mics": [mic], "named": None, "tier": None, "score": None, "vecs": {"ecapa": vec},
            "seated_top": [], "hint_top": [], "guesses": {}}


def spread(n, seed=0):
    """n orthogonal unit vectors: each clip its own voice, as 1-2 s clips are in a real lesson."""
    q, _ = np.linalg.qr(np.random.default_rng(seed).normal(size=(max(n, 8), max(n, 8))))
    return [q[:, i] for i in range(n)]


def test_short_unnamed_clips_are_not_offered_and_are_counted():
    """Sun Class 29 Nov: 183 of 188 groups were one clip of 1-2 s; none of them is worth an answer."""
    vs = spread(12)
    res = [unknown_clip(10.0 * i, 10.0 * i + 1.5, "mic3", vs[i]) for i in range(10)]      # ten 1.5 s clips
    res += [unknown_clip(200.0, 204.0, "mic1", vs[10]), unknown_clip(300.0, 302.5, "mic2", vs[11])]
    gs = A.make_groups(res, rid=None)
    assert [g["seconds"] for g in gs] == [4.0] and gs[0]["key"] == "G1"
    assert A.not_offered(res) == (11, 17.5)
    assert sum(1 for r in res if r.get("group")) == 1


def test_a_named_child_is_offered_however_short():
    vs = spread(2)
    named = dict(unknown_clip(5.0, 6.1, "mic1", vs[0]), named="kid-1", tier="seat_short")
    gs = A.make_groups([named, unknown_clip(20.0, 21.0, "mic2", vs[1])], rid=None)
    assert [g["suggested"] for g in gs] == ["kid-1"]


def test_a_report_asks_at_most_12_questions_unless_named_children_need_more():
    """Owner, 11 Dec 2026 (the outside review): at most 12 voice questions a report. The setting is 12 in both engines;
    20 unnamed voices give the 12 longest; a named child's group is always one of the 12, however short."""
    import voice as V
    assert A.SETTINGS["max_groups"] == 12 and V.SETTINGS["max_groups"] == 12
    vs = spread(21)
    res = [unknown_clip(20.0 * i, 20.0 * i + 3.0 + 0.5 * i, "mic1", vs[i]) for i in range(20)]   # 3.0 s ... 12.5 s
    gs = A.make_groups(res, rid=None)
    assert len(gs) == 12 and min(g["seconds"] for g in gs) == 7.0
    assert A.not_offered(res)[0] == 8
    named = dict(unknown_clip(500.0, 501.1, "mic2", vs[20]), named="kid-1", tier="seat_short")
    gs = A.make_groups(res + [named], rid=None)
    assert len(gs) == 12 and [g["suggested"] for g in gs].count("kid-1") == 1
    assert sorted(g["seconds"] for g in gs if not g["suggested"])[0] == 7.5      # the named child took one of the 12


def test_at_most_max_groups_are_offered_the_longest_numbered_as_heard(monkeypatch):
    monkeypatch.setitem(A.SETTINGS, "max_groups", 3)
    vs = spread(6)
    lengths = [3.0, 9.0, 4.0, 8.0, 3.5, 7.0]
    res = [unknown_clip(20.0 * i, 20.0 * i + d, "mic1", vs[i]) for i, d in enumerate(lengths)]
    gs = A.make_groups(res, rid=None)
    assert [g["seconds"] for g in gs] == [9.0, 8.0, 7.0] and [g["key"] for g in gs] == ["G1", "G2", "G3"]
    assert [min(res[i]["a"] for i in g["segments"]) for g in gs] == [20.0, 60.0, 100.0]
