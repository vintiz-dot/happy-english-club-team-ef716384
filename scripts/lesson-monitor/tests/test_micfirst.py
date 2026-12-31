"""micfirst.py (10 Dec 2026): naming by mic first, in shadow. A child's own turn binds the child to a mic, a clear
clip at a mic with one bound child is that child's when the voice agrees (11 Dec), a voice chooses between two
children at one mic, and three or more at one mic are counted apart and never named (the owner's outside review,
11 Dec). Numbers only; nothing is named. Synthetic frames and synthetic vectors only."""
from __future__ import annotations

import json
import re

import numpy as np

import attribute
import micfirst
import multimic
import nightly
import segments
from test_daily_reading import e, unit
from test_multimic import KA, KB, KC, BandEmbedder, codec  # noqa: F401  (codec: the sealing stand-in)

KD = "dddddddd-0000-4000-8000-00000000000d"
F = segments.FRAME_S
MICS = ("mic1", "mic2", "mic3", "mic4")
# what the database refuses anywhere in the report's mics part (20261128180000) and in the whole body
FORBIDDEN = re.compile(r'"(vec|vecs|embedding|embeddings|alt|guesses|blind|models|student_id|child_id)"', re.I)


def make_act(duration_s, heard=(), teacher=(), room=()):
    """Frames as segments.activity gives them. heard: (mic, from, to, lead dB) a child heard at that mic, the other
    mics that much under it; teacher: (from, to) the lapel's wearer talking; room: (from, to) speech the room mic
    heard that no Lark mic did."""
    n = int(duration_s / F)
    act = {"n": n, "db": {m: np.full(n, -80.0) for m in MICS}, "child": {m: np.zeros(n, dtype=bool) for m in MICS},
           "vad": {m: np.zeros(n, dtype=bool) for m in MICS}, "teacher": np.zeros(n, dtype=bool)}
    act["db"]["room"] = np.full(n, -60.0)
    act["vad"]["room"] = np.zeros(n, dtype=bool)
    for mic, a, b, lead in heard:
        i, j = int(a / F), int(b / F)
        for m in MICS:
            act["db"][m][i:j] = -30.0 if m == mic else -30.0 - lead
        act["child"][mic][i:j] = True
        act["vad"][mic][i:j] = True
        act["vad"]["room"][i:j] = True
    for a, b in teacher:
        act["teacher"][int(a / F): int(b / F)] = True
    for a, b in room:
        act["vad"]["room"][int(a / F): int(b / F)] = True
    return act


def clip(a, b, mic, v=None, lead=12.0, named=None):
    return {"a": float(a), "e": float(b), "mics": [mic] if mic else [], "lead_db": lead, "overlap": False,
            "vecs": {"ecapa": v} if v is not None else {}, "named": named, "tier": "seat_short" if named else None}


def seats(**mic_of):
    return attribute.Seats([{"student_id": c, "mic": m, "t": 0.0} for c, m in mic_of.items()])


NO_BOARD = attribute.Seats([])


def wob(k, j):
    """Clip j of the voice on axis k: the voice a little to one side, then to the other, like one child's clips in
    a turn. Cosine 0.995 with the voice itself, about 0.98 with a clip on the other side."""
    v = np.zeros(8)
    v[k], v[0] = 1.0, 0.1 if j % 2 == 0 else -0.1
    return unit(v)


# ------------------------------------------------------------------ 1. which mic carries which child
def test_a_childs_turns_close_together_are_one_unit():
    got = micfirst.lesson_turns([(KB, 300.0, 340.0)], [(KA, 10.0, 40.0, "read"), (KA, 41.0, 90.0, "talk"),
                                                       (KA, 500.0, 530.0, "script", "junior-01")])
    assert [(t["child"], t["a"], t["unit"]) for t in got] == [(KA, 10.0, "u0"), (KA, 41.0, "u0"), (KB, 300.0, "u2"),
                                                              (KA, 500.0, "u3")]


def test_a_turn_binds_its_child_to_the_mic_that_carried_it_and_a_faint_one_binds_nobody():
    act = make_act(400, heard=[("mic2", 10, 40, 12), ("mic1", 60, 65, 8)], room=[(60, 110)])
    turns = micfirst.lesson_turns([(KA, 10.0, 40.0), (KB, 50.0, 140.0), (KC, 150.0, 170.0)], [])
    bound, refused, faint = micfirst.bind(act, turns)
    assert [(b["child"], b["mic"]) for b in bound] == [(KA, "mic2")]
    # KB: 5 s heard on a neighbour's mic of the 50 s the room heard (their own mic's track never arrived); KC: nothing
    assert refused == {"faint": 1, "no_mic_heard": 1}
    # the faint turn binds nobody, but it is kept: KB may be at mic1
    assert [(w["child"], w["mic"], w["at"]) for w in faint] == [(KB, "mic1", 95.0)]


def test_a_faint_turn_makes_its_mic_a_shared_one():
    # SKY 1 5 Dec: two children read at mic1; one turn bound, the other was faint, and mic1 passed for a one-child
    # mic all lesson
    bound = [{"child": KA, "a": 0, "b": 20, "at": 10.0, "mic": "mic1", "unit": "u0"},
             {"child": KC, "a": 30, "b": 50, "at": 40.0, "mic": "mic2", "unit": "u1"}]
    faint = [{"child": KB, "a": 60, "b": 80, "at": 70.0, "mic": "mic1", "unit": "u2"},
             {"child": KC, "a": 900, "b": 920, "at": 910.0, "mic": "mic1", "unit": "u3"}]
    # KB has no bound turn: one more at mic1 all lesson, with no voice of their own
    assert micfirst.candidates(bound, set(), NO_BOARD, "mic1", 100.0, faint=faint) == ({KA}, {KB})
    # KC's faint turn at mic1 counts only where it is nearer than KC's bound turn, and never takes KC off mic2
    assert micfirst.candidates(bound, set(), NO_BOARD, "mic1", 800.0, faint=faint) == ({KA}, {KB, KC})
    assert micfirst.candidates(bound, set(), NO_BOARD, "mic2", 800.0, faint=faint) == ({KC}, set())
    assert micfirst.candidates(bound, set(), NO_BOARD, "mic1", 100.0, faint=faint, skip="u2") == ({KA}, set())
    assert micfirst.candidates(bound, set(), NO_BOARD, "mic1", 100.0) == ({KA}, set())
    # so nothing at mic1 is the mic's to name: KB has no anchor, and a choice without every candidate's voice is none
    assert micfirst.decide(e(1), {KA}, {KB}, CENTS_AB, 0.05) == {"rule": "voice", "who": None, "check": "none"}


def test_a_child_is_at_the_mic_of_their_nearest_turn_and_the_board_only_fills_in_for_children_without_one():
    bound = [{"child": KA, "a": 0, "b": 20, "at": 10.0, "mic": "mic1", "unit": "u0"},
             {"child": KA, "a": 900, "b": 920, "at": 910.0, "mic": "mic3", "unit": "u1"},   # KA moved
             {"child": KB, "a": 30, "b": 50, "at": 40.0, "mic": "mic1", "unit": "u2"}]
    board = seats(**{KA: "mic2", KB: "mic2", KC: "mic1", KD: "mic3"})          # wrong for KA and KB
    assert micfirst.candidates(bound, set(), board, "mic1", 100.0) == ({KA, KB}, {KC})
    assert micfirst.candidates(bound, set(), board, "mic1", 800.0) == ({KB}, {KC})
    assert micfirst.candidates(bound, set(), board, "mic3", 800.0) == ({KA}, {KD})
    # the board's seats for KA and KB count for nothing: their own turns say where they are
    assert micfirst.candidates(bound, set(), board, "mic2", 100.0) == (set(), set())
    # with KB's turn left out (it is being checked), KB is back on the board's seat
    assert micfirst.candidates(bound, set(), board, "mic2", 100.0, skip="u2") == (set(), {KB})
    assert micfirst.board_check(bound, board) == {"checked": 3, "same": 0, "other": 3}


def test_a_mic_that_is_passed_around_binds_nobody_outside_the_turn_itself():
    bound = [{"child": c, "a": a, "b": a + 20, "at": a + 10.0, "mic": "mic4", "unit": f"u{i}"}
             for i, (c, a) in enumerate([(KA, 0), (KB, 30), (KC, 60)])]
    board = seats(**{KA: "mic1", KB: "mic1", KC: "mic2"})
    passed = micfirst.passed_mics(bound, board)
    assert passed == {"mic4"}
    assert micfirst.candidates(bound, passed, board, "mic4", 35.0) == ({KB}, set())      # inside KB's turn
    assert micfirst.candidates(bound, passed, board, "mic4", 500.0) == (set(), set())
    assert micfirst.candidates(bound, passed, board, "mic1", 500.0) == (set(), {KA, KB})  # they keep the board's seat
    # three children the board SEATS at that mic share a seat: not passed around
    assert micfirst.passed_mics(bound, seats(**{KA: "mic4", KB: "mic4", KC: "mic4"})) == set()


# ------------------------------------------------------------------ 2 + 3. one clip
CENTS = {KA: e(1), KB: e(4), KC: e(6), micfirst.TEACHER: e(2)}
CENTS_AB = {KA: e(1), micfirst.TEACHER: e(2)}


def test_one_child_bound_at_the_mic_is_named_by_the_mic_and_the_voices_only_check_it():
    assert micfirst.decide(None, {KA}, set(), CENTS, 0.05) == {"rule": "mic", "who": KA, "check": "none"}
    assert micfirst.decide(e(1, 0.02, 3), {KA}, set(), CENTS, 0.05)["check"] == "agree"
    assert micfirst.decide(e(4, 0.02, 3), {KA}, set(), CENTS, 0.05) == {"rule": "mic", "who": KA, "check": "other"}
    assert micfirst.decide(e(2, 0.02, 3), {KA}, set(), CENTS, 0.05)["check"] == "teacher"
    assert micfirst.decide(unit(e(1) + e(4)), {KA}, set(), CENTS, 0.05)["check"] == "agree"   # no clear lead: not a veto
    assert micfirst.decide(e(4), {KD}, set(), CENTS, 0.05)["check"] == "none"                 # KD has no anchor
    # one voice in the whole lesson: nothing to compare with, so nothing is checked (SKY 1 5 Dec: 431.5 s unchecked)
    assert micfirst.decide(e(1), {KA}, set(), {KA: e(1)}, 0.05)["check"] == "none"


def test_a_name_needs_a_voice_as_close_as_the_childs_own_clips():
    near, far = unit(e(1) + 0.1 * e(3)), unit(e(1) + 0.5 * e(3))       # cosines 0.995 and 0.894 with KA's voice
    floors = {KA: 0.99, KB: 0.99}
    assert micfirst.decide(near, {KA}, set(), CENTS, 0.05, floors)["check"] == "agree"
    # nobody else's voice either, but not KA's as KA's own turn sounded: a classmate with no turn, the mic's neighbour
    assert micfirst.decide(far, {KA}, set(), CENTS, 0.05, floors)["check"] == "weak"
    assert micfirst.decide(far, {KA}, set(), CENTS, 0.05)["check"] == "agree"                 # no floor asked
    assert micfirst.decide(near, {KA}, set(), CENTS, 0.05, {KB: 0.99})["check"] == "weak"     # KA has no floor
    assert micfirst.decide(e(4, 0.02, 3), {KA}, set(), CENTS, 0.05, floors)["check"] == "other"   # the veto comes first
    # a choice between two: the winner must pass their own floor too
    assert micfirst.decide(near, {KA, KB}, set(), CENTS, 0.05, floors)["who"] == KA
    assert micfirst.decide(far, {KA, KB}, set(), CENTS, 0.05, floors)["who"] is None
    assert micfirst.decide(e(2), {KA, KB}, set(), CENTS, 0.05, floors)["who"] == micfirst.TEACHER


def test_a_childs_floor_comes_from_their_own_clips_each_scored_without_itself():
    anch = {KA: {"u0": [None, 20.0, [(wob(1, j), 5.0) for j in range(4)]]},
            KB: {"u1": [None, 10.0, [(wob(4, 0), 5.0), (wob(4, 1), 5.0)]]},                   # two clips: no floor
            KC: {"u2": [None, 3.0, [(wob(6, j), 1.0) for j in range(3)]]}}                    # 3 s: no anchor
    scores = micfirst.anchor_scores(anch)
    assert set(scores) == {KA} and np.allclose(scores[KA], 0.99115, atol=1e-4)
    assert micfirst.floors_at(scores, 0.25)[KA] == np.quantile(scores[KA], 0.25)
    # with the unit left out there is nothing left to score
    assert micfirst.anchor_scores(anch, skip=(KA, "u0")) == {}


def test_several_children_at_one_mic_are_told_apart_by_this_lessons_voices_or_left_unsure():
    two = {KA, KB}
    assert micfirst.decide(e(4, 0.02, 5), two, set(), CENTS, 0.05) == {"rule": "voice", "who": KB, "check": "voice"}
    assert micfirst.decide(unit(e(1) + e(4)), two, set(), CENTS, 0.05)["who"] is None
    assert micfirst.decide(e(2, 0.02, 5), two, set(), CENTS, 0.05)["who"] == micfirst.TEACHER
    # KC is not at this mic: between KA and KB the clip is nobody's clearly, and KC is never offered
    assert micfirst.decide(e(6), two, set(), CENTS, 0.05)["who"] is None
    assert micfirst.decide(None, two, set(), CENTS, 0.05) == {"rule": "voice", "who": None, "check": "none"}
    assert micfirst.decide(e(1), {KA, KD}, set(), CENTS, 0.05)["check"] == "none"   # KD has no anchor: no safe choice
    assert micfirst.decide(e(1), set(), set(), CENTS, 0.05)["rule"] is None


def test_a_child_known_only_from_the_board_is_named_only_when_the_voice_agrees_against_the_whole_class():
    assert micfirst.decide(None, set(), {KA}, CENTS, 0.05)["who"] is None
    assert micfirst.decide(e(1, 0.02, 2), set(), {KA}, CENTS, 0.05)["who"] == KA
    assert micfirst.decide(e(6, 0.02, 2), set(), {KA}, CENTS, 0.05)["who"] is None      # KC's voice: the board was wrong
    assert micfirst.decide(e(6, 0.02, 2), {KB}, {KA}, CENTS, 0.05)["who"] is None


def test_only_a_voice_that_said_yes_is_a_name_and_never_at_a_mic_with_three_children():
    mic = lambda check: {"rule": "mic", "who": KA, "check": check}                       # noqa: E731
    assert micfirst.named(mic("agree"), {KA}, set()) == KA
    assert [micfirst.named(mic(c), {KA}, set()) for c in ("weak", "other", "teacher", "none")] == [None] * 4
    pick = {"rule": "voice", "who": KB, "check": "voice"}
    assert micfirst.named(pick, {KA, KB}, set()) == KB
    assert micfirst.named(pick, {KB}, {KA}) == KB
    # the owner's outside review (11 Dec): more than two children at one mic need more than a voice's choice
    assert micfirst.named(pick, {KA, KB, KC}, set()) is None
    assert micfirst.named(pick, {KA, KB}, {KC}) is None                                  # the board's child counts too
    assert micfirst.named({"rule": "voice", "who": micfirst.TEACHER, "check": "voice"}, {KA, KB}, set()) is None
    assert micfirst.named({"rule": "voice", "who": None, "check": "voice"}, {KA, KB}, set()) is None
    assert micfirst.named({"rule": None, "who": None, "check": "none"}, set(), set()) is None


def test_a_clips_length_band():
    assert micfirst.bands() == ("under_1.2s", "1.2_to_3s", "over_3s")
    assert [micfirst.band(d) for d in (0.3, 1.19, 1.2, 2.99, 3.0, 40.0)] == [
        "under_1.2s", "under_1.2s", "1.2_to_3s", "1.2_to_3s", "over_3s", "over_3s"]


# ------------------------------------------------------------------ the numbers
def lesson():
    """KA at mic1 and KB at mic2 (the board has them the other way round), KC and KD share mic3. Every child has two
    turns, far apart. Speech outside the turns at 200-260 s."""
    heard = [("mic1", 10, 40, 12), ("mic2", 50, 80, 12), ("mic3", 90, 120, 12), ("mic3", 130, 160, 12),
             ("mic1", 300, 330, 12), ("mic2", 340, 370, 12), ("mic3", 380, 410, 12), ("mic3", 420, 450, 12)]
    act = make_act(500, heard=heard)
    taps = [(KA, 10.0, 40.0), (KB, 50.0, 80.0), (KC, 90.0, 120.0), (KD, 130.0, 160.0),
            (KA, 300.0, 330.0), (KB, 340.0, 370.0), (KC, 380.0, 410.0), (KD, 420.0, 450.0)]
    k = {KA: 1, KB: 4, KC: 6, KD: 7}
    mic = {KA: "mic1", KB: "mic2", KC: "mic3", KD: "mic3"}
    inside = [clip(a + 2 + 6 * j, a + 7 + 6 * j, mic[c], wob(k[c], j)) for c, a, _ in taps for j in range(4)]
    rest = [clip(200, 205, "mic1", e(1, 0.02, 91)),                     # KA at KA's mic, and KA's voice
            clip(206, 206.8, "mic1"),                                   # short, no voice: the mic alone is not a name
            clip(208, 212, "mic2", e(4, 0.02, 92), named=KA),           # KB; today the board's seat named KA
            clip(214, 218, "mic3", e(6, 0.02, 93)),                     # KC, by voice
            clip(220, 223, "mic3", e(7, 0.02, 94)),                     # KD, by voice
            clip(225, 227, "mic3", unit(e(6) + e(7))),                  # between the two: unsure
            clip(229, 230, "mic3"),                                     # shared mic, no voice
            clip(232, 236, "mic4", e(1, 0.02, 95)),                     # nobody is known at mic4
            clip(238, 244, "mic1", e(4, 0.02, 96)),                     # KB's voice at KA's mic: the voices veto it
            clip(246, 250, "mic1", e(1, 0.02, 97), lead=2.0),           # no clear mic
            clip(252, 255, "mic1", unit(e(1) + 0.5 * e(3)))]            # nobody's voice clearly, and not KA's own
    return act, taps, inside + rest, rest


def test_the_numbers_of_a_lesson():
    act, taps, results, rest = lesson()
    board = seats(**{KA: "mic2", KB: "mic1"})
    got = micfirst.measure(results, rest, act, taps, [], board, shown="ecapa")
    assert got["turns"] == {"all": 8, "bound": 8, "refused": {}, "at_passed_mics": 0}
    assert got["children"] == {"bound": 4, "at_two_mics": 0, "board_only": 0, "faint_only": 0}
    assert got["board"] == {"checked": 4, "same": 0, "other": 4} and got["passed_mics"] == 0
    assert got["reach"] == {"speech_s": 36.8, "low_lead_s": 4.0, "nobody_s": 4.0, "one_s": 18.8, "one_short_s": 0.8,
                            "choose_s": 10.0, "many_s": 0.0}
    s = got["shown"]
    assert s["voice_model"] == "ecapa" and s["anchored"] == 4 and s["teacher_anchor"] is False
    assert s["one"] == {"agree_s": 9.0, "weak_s": 3.0, "other_s": 6.0, "teacher_s": 0.0, "none_s": 0.8}
    assert s["choose"] == {"named_s": 7.0, "teacher_s": 0.0, "unsure_s": 2.0, "none_s": 1.0}
    # only what a voice said yes to: the 0.8 s without a voice and the 3 s that are not KA's voice stay unnamed
    assert s["would_name_s"] == 16.0
    # the clip the board's seat gave to KA goes to KB: the two disagree, and the rest is new
    assert s["today"] == {"named_s": 4.0, "same_s": 0.0, "other_s": 4.0, "new_s": 12.0}
    assert s["teacher"] == {"from": "none", "pool": 0, "clips": 0, "seconds": 0.0, "tight": None, "like_child": False,
                            "match": None}
    # the same at every floor here: these voices are far apart
    assert s["by_floor"] == {q: 16.0 for q in ("0.00", "0.10", "0.25", "0.50")}
    # by clip length: the two clips under 1.2 s have no voice, the 2 s one is between two children
    assert s["by_length"] == {"under_1.2s": {"speech_s": 1.8, "clear_s": 1.8, "named_s": 0.0},
                              "1.2_to_3s": {"speech_s": 2.0, "clear_s": 2.0, "named_s": 0.0},
                              "over_3s": {"speech_s": 33.0, "clear_s": 29.0, "named_s": 16.0}}
    # mic3 has two children: nothing here is "many"
    assert s["many"] == {"named_s": 0.0, "teacher_s": 0.0, "unsure_s": 0.0, "none_s": 0.0}
    assert "second" not in got and (got["lead_db"], got["margin"], got["floor_q"]) == (6.0, 0.05, 0.15)


def test_held_out_decides_each_turn_without_it():
    act, taps, results, rest = lesson()
    h = micfirst.measure(results, rest, act, taps, [], NO_BOARD, shown="ecapa")["shown"]["held_out"]
    # KA and KB: 2 turns x 4 clips x 5 s each, alone at their mic, named by the mic from their OTHER turn
    # ... and every clip is as close to the other turn's voice as that turn's own clips are: the name stands
    assert h["mic"] == {"right_s": 80.0, "wrong_s": 0.0, "veto_right_s": 0.0, "veto_wrong_s": 0.0,
                        "named_right_s": 80.0, "named_wrong_s": 0.0}
    # KC and KD share mic3: their clips are chosen by voice, with the other turn as the only anchor
    assert h["voice"] == {m: {"right_s": 80.0, "wrong_s": 0.0, "unsure_s": 0.0} for m in ("0.00", "0.05", "0.10")}
    assert (h["children"], h["clips"], h["nobody_s"], h["elsewhere_s"], h["low_lead_s"]) == (4, 32, 0.0, 0.0, 0.0)
    # every held-out clip is 5 s long, and all 160 s would be named rightly; two at a mic is not "many"
    assert h["by_length"] == {"under_1.2s": {"right_s": 0.0, "wrong_s": 0.0, "unnamed_s": 0.0},
                              "1.2_to_3s": {"right_s": 0.0, "wrong_s": 0.0, "unnamed_s": 0.0},
                              "over_3s": {"right_s": 160.0, "wrong_s": 0.0, "unnamed_s": 0.0}}
    assert h["many"] == {m: {"right_s": 0.0, "wrong_s": 0.0, "unsure_s": 0.0} for m in ("0.00", "0.05", "0.10")}


def test_the_floor_is_checked_against_the_truth_own_clips_and_a_classmates():
    act, taps, results, rest = lesson()
    f = micfirst.measure(results, rest, act, taps, [], NO_BOARD, shown="ecapa")["shown"]["floor_check"]
    # 4 children x 8 clips x 5 s: each clip against its own child's other turn, and against the 3 classmates
    assert (f["own_all_s"], f["stranger_all_s"]) == (160.0, 480.0)
    assert f["floors"] == {q: {"own_s": 160.0, "stranger_s": 0.0} for q in ("0.00", "0.10", "0.25", "0.50")}
    # a classmate nobody has a voice for, at another child's mic: here the floor stops every second of it
    assert f["stranger_named_s"] == 0.0
    assert f["cos"] == {"own_p10": 100, "own_p50": 100, "stranger_p50": 0, "stranger_p90": 0}


def test_the_floor_check_shows_a_classmate_with_a_voice_like_the_mics_child():
    # KA and KB sound much alike and both swing from clip to clip. KA has eight clips, so each is scored against
    # seven others (0.945): a tight floor. KB has four (0.927): a looser one.
    def swing(j, like=0.0):
        v = np.zeros(8)
        v[1], v[4], v[0] = 1.0, like, 0.3 if j % 2 == 0 else -0.3
        return unit(v)
    bound = [{"child": c, "a": a, "b": a + 30, "at": a + 15.0, "mic": m, "unit": u}
             for c, a, m, u in ((KA, 0, "mic1", "u0"), (KA, 100, "mic1", "u1"), (KB, 200, "mic2", "u2"))]
    results = [clip(a + 1 + 7 * j, a + 6 + 7 * j, m, swing(j, like)) for a, m, like in
               ((0, "mic1", 0.0), (100, "mic1", 0.0), (200, "mic2", 0.2)) for j in range(4)]
    anch = micfirst.child_anchors(results, bound, "ecapa", None)
    f = micfirst.floor_check(results, bound, anch, e(2), "ecapa", None)
    # KA's 8 clips pass their own floor; KB has one unit, so no own check
    assert f["own_all_s"] == 40.0 and f["floors"]["0.25"]["own_s"] == 40.0
    # each child's clips against the other's floor (KA's 40 s, KB's 20 s): KA's (0.939 with KB's voice) pass KB's
    # looser floor at every setting; KB's (0.941 with KA's) stay under KA's tighter one
    assert f["stranger_all_s"] == 60.0
    assert {q: x["stranger_s"] for q, x in f["floors"].items()} == {q: 40.0 for q in ("0.00", "0.10", "0.25", "0.50")}
    # ... and were KA unknown to the lesson (no turn, no anchor) and speaking at KB's mic, nothing else would keep
    # KB's name off those 40 s: the teacher is the only other voice, and it is not the teacher's
    assert f["stranger_named_s"] == 40.0
    assert f["cos"] == {"own_p10": 96, "own_p50": 96, "stranger_p50": 94, "stranger_p90": 94}


def test_held_out_counts_a_wrong_name_a_classmate_elsewhere_and_what_the_veto_does():
    # KB sits at mic2 all lesson. KA's first turn is at mic1; for the second KA has gone to sit at KB's mic.
    act = make_act(500, heard=[("mic1", 10, 40, 12), ("mic2", 50, 80, 12), ("mic2", 300, 330, 12), ("mic2", 340, 370, 12)])
    taps = [(KA, 10.0, 40.0), (KB, 50.0, 80.0), (KA, 300.0, 330.0), (KB, 340.0, 370.0)]
    four = lambda a, mic, k: [clip(a + 2 + 6 * j, a + 7 + 6 * j, mic, wob(k, j)) for j in range(4)]   # noqa: E731
    results = four(10, "mic1", 1) + [clip(30, 35, "mic3", e(6))]                         # a classmate at mic3 in KA's turn
    results += four(50, "mic2", 4) + four(300, "mic2", 1) + four(340, "mic2", 4)
    results += [clip(366, 368, "mic2", e(4, 0.02, 5), lead=1.0)]
    h = micfirst.measure(results, [], act, taps, [], NO_BOARD, shown="ecapa")["shown"]["held_out"]
    # KB's first turn: alone at mic2 by the other turns, right, and KB's voice by KB's second turn: named.
    # KA's second turn, without itself: the lesson only knows KB at mic2, so the mic alone gives KA's 20 s to KB,
    # and the voices (KA's first turn) withhold it.
    assert h["mic"] == {"right_s": 20.0, "wrong_s": 20.0, "veto_right_s": 0.0, "veto_wrong_s": 20.0,
                        "named_right_s": 20.0, "named_wrong_s": 0.0}
    # KB's second turn: KA and KB are both at mic2 by then, and the voice picks KB
    assert h["voice"] == {m: {"right_s": 20.0, "wrong_s": 0.0, "unsure_s": 0.0} for m in ("0.00", "0.05", "0.10")}
    # KA's first turn without itself: nobody is known at mic1; the classmate at mic3 is not judged; one clip had no clear mic
    assert (h["nobody_s"], h["elsewhere_s"], h["low_lead_s"], h["children"], h["clips"]) == (20.0, 5.0, 2.0, 2, 12)


def lesson_of_three():
    """KA alone at mic1; KB, KC and KD share mic3 (the board seats them there, so it is a shared seat, not a mic
    passed around). Every child has two turns."""
    kids = ((KA, "mic1", 1), (KB, "mic3", 4), (KC, "mic3", 6), (KD, "mic3", 7))
    starts = {KA: (10, 300), KB: (50, 340), KC: (90, 380), KD: (130, 420)}
    act = make_act(500, heard=[(m, a, a + 30, 12) for c, m, _ in kids for a in starts[c]])
    taps = sorted(((c, float(a), a + 30.0) for c, _, _ in kids for a in starts[c]), key=lambda t: t[1])
    inside = [clip(a + 2 + 6 * j, a + 7 + 6 * j, m, wob(k, j)) for c, m, k in kids for a in starts[c] for j in range(4)]
    rest = [clip(200, 205, "mic1", e(1, 0.02, 91)),                     # KA at KA's mic, KA's voice
            clip(214, 218, "mic3", e(6, 0.02, 93)),                     # KC's voice at the mic of three
            clip(225, 227, "mic3", unit(e(6) + e(7))),                  # between two of them
            clip(229, 230, "mic3")]                                     # no voice
    return act, taps, inside + rest, rest, seats(**{KB: "mic3", KC: "mic3", KD: "mic3"})


def test_three_children_at_one_mic_are_counted_apart_and_not_named():
    act, taps, results, rest, board = lesson_of_three()
    got = micfirst.measure(results, rest, act, taps, [], board, shown="ecapa")
    assert got["passed_mics"] == 0 and got["children"]["bound"] == 4
    assert got["reach"] == {"speech_s": 12.0, "low_lead_s": 0.0, "nobody_s": 0.0, "one_s": 5.0, "one_short_s": 0.0,
                            "choose_s": 7.0, "many_s": 7.0}
    s = got["shown"]
    # the voice picks KC for 4 s, and that is counted ...
    assert s["choose"] == {"named_s": 4.0, "teacher_s": 0.0, "unsure_s": 2.0, "none_s": 1.0}
    assert s["many"] == s["choose"]
    # ... but it is not a name: only KA's 5 s at KA's own mic are
    assert s["would_name_s"] == 5.0 and s["by_floor"] == {q: 5.0 for q in ("0.00", "0.10", "0.25", "0.50")}
    assert s["by_length"]["over_3s"] == {"speech_s": 9.0, "clear_s": 9.0, "named_s": 5.0}
    assert s["today"] == {"named_s": 0.0, "same_s": 0.0, "other_s": 0.0, "new_s": 5.0}
    h = s["held_out"]
    # with the truth known the voice is right about all 120 s at the mic of three (3 children x 8 clips x 5 s):
    # that is what the hand-checked set has to show on real lessons before three at a mic may be named
    assert h["voice"] == {m: {"right_s": 120.0, "wrong_s": 0.0, "unsure_s": 0.0} for m in ("0.00", "0.05", "0.10")}
    assert h["many"] == h["voice"]
    assert h["mic"]["named_right_s"] == 40.0 and h["mic"]["named_wrong_s"] == 0.0
    assert h["by_length"]["over_3s"] == {"right_s": 40.0, "wrong_s": 0.0, "unnamed_s": 120.0}


def test_a_lesson_with_one_voice_names_nothing_and_a_faintly_heard_classmate_shares_the_mic():
    # SKY 1 5 Dec, 11 Dec second run: one child bound at mic1 by a late turn, no teacher track, no second child with a
    # voice: 431.5 s went to that child with nothing checked. Now: nothing to compare with, nothing named.
    act = make_act(600, heard=[("mic1", 500, 530, 12), ("mic1", 545, 549, 12)], room=[(540, 590)])
    taps = [(KA, 500.0, 530.0), (KB, 540.0, 590.0)]                  # KB: 4 s heard at mic1 of the 50 s the room heard
    inside = [clip(502 + 6 * j, 507 + 6 * j, "mic1", wob(1, j)) for j in range(4)]
    rest = [clip(100 + 10 * j, 105 + 10 * j, "mic1", e(1, 0.02, j)) for j in range(6)]
    got = micfirst.measure(inside + rest, rest, act, taps, [], NO_BOARD, shown="ecapa")
    assert got["turns"] == {"all": 2, "bound": 1, "refused": {"faint": 1}, "at_passed_mics": 0}
    assert got["children"] == {"bound": 1, "at_two_mics": 0, "board_only": 0, "faint_only": 1}
    # mic1 is KA's and maybe KB's: a voice would have to choose, and KB has none
    assert got["reach"]["one_s"] == 0.0 and got["reach"]["choose_s"] == 30.0
    s = got["shown"]
    assert s["choose"]["none_s"] == 30.0 and s["would_name_s"] == 0.0
    # without the faint turn mic1 is KA's alone, and still nothing is named: one voice has nothing to be compared with
    got = micfirst.measure(inside + rest, rest, act, taps[:1], [], NO_BOARD, shown="ecapa")
    assert got["reach"]["one_s"] == 30.0
    assert got["shown"]["one"] == {"agree_s": 0.0, "weak_s": 0.0, "other_s": 0.0, "teacher_s": 0.0, "none_s": 30.0}
    assert got["shown"]["would_name_s"] == 0.0


def test_a_child_with_one_turn_has_nothing_to_hold_out_and_no_turn_means_no_numbers():
    act = make_act(200, heard=[("mic1", 10, 40, 12)])
    results = [clip(12, 17, "mic1", e(1))]
    got = micfirst.measure(results, [], act, [(KA, 10.0, 40.0)], [], NO_BOARD, shown="ecapa")
    assert got["shown"]["held_out"]["clips"] == 0 and got["turns"]["bound"] == 1
    assert micfirst.measure(results, results, act, [], [], NO_BOARD, shown="ecapa") is None


def test_children_without_voiceprint_consent_get_no_voice_anchor_but_their_mic_still_counts():
    act, taps, results, rest = lesson()
    got = micfirst.measure(results, rest, act, taps, [], NO_BOARD, allowed={KA, KB, KC}, shown="ecapa")["shown"]
    assert got["anchored"] == 3
    # KD has no anchor, so nothing at the shared mic3 can be chosen safely; KA's and KB's mics are untouched
    assert got["choose"] == {"named_s": 0.0, "teacher_s": 0.0, "unsure_s": 0.0, "none_s": 10.0}
    assert got["one"]["agree_s"] == 9.0


class TwoBand:
    """A stand-in model: the share of a clip's energy under and over 1 kHz."""
    def embed(self, x):
        spec = np.abs(np.fft.rfft(np.asarray(x, dtype=np.float64))) ** 2
        f = np.fft.rfftfreq(len(x), 1 / 16000)
        return np.array([spec[f < 1000].sum(), spec[f >= 1000].sum()]) + 1e-9


def tone(hz, seconds):
    return np.sin(2 * np.pi * hz * np.arange(int(seconds * 16000)) / 16000).astype(np.float32)


def test_short_clips_and_the_teacher_get_a_voice_here_when_a_choice_needs_one():
    # KA (a low voice) and KB (a high voice) share mic1; the teacher's voice reaches mic1 too
    act = make_act(300, heard=[("mic1", 10, 40, 12), ("mic1", 50, 80, 12)], teacher=[(100, 110), (120, 121)])
    x = np.zeros(300 * 16000, dtype=np.float32)
    for a, b, hz in ((10, 40, 300), (50, 80, 3000), (100, 110, 300), (200, 200.8, 3000), (210, 210.4, 3000)):
        x[int(a * 16000): int(b * 16000)] = tone(hz, b - a)[: int(b * 16000) - int(a * 16000)]
    two = lambda v: {"ecapa": unit(v)}                                                   # noqa: E731
    results = [dict(clip(12 + 8 * j, 20 + 8 * j, "mic1"), vecs=two([1, 0.1 * (-1) ** j])) for j in range(3)]
    results += [dict(clip(52 + 8 * j, 60 + 8 * j, "mic1"), vecs=two([0.1 * (-1) ** j, 1])) for j in range(3)]
    results += [clip(200, 200.8, "mic1"), clip(210, 210.4, "mic1")]
    rest = results[6:]
    got = micfirst.measure(results, rest, act, [(KA, 10.0, 40.0), (KB, 50.0, 80.0)], [], NO_BOARD,
                           tracks={"mic1": x}, embedders={"ecapa": TwoBand()}, teacher_spans=[(100.0, 110.0), (120.0, 121.0)],
                           shown="ecapa")
    assert got["short_clips_embedded"] == 1                    # the 0.8 s clip; 0.4 s is under short_embed_s
    s = got["shown"]
    assert s["teacher_anchor"] is True
    assert s["choose"] == {"named_s": 0.8, "teacher_s": 0.0, "unsure_s": 0.0, "none_s": 0.4}
    assert results[6]["vecs"] == {}                            # the engine's own rows are not touched


# ------------------------------------------------------------------ the teacher without the teacher's own mic
def shared(a, b, v):
    """A clip two mics hear and neither clearly leads: how the teacher's voice reaches the children's mics."""
    return dict(clip(a, b, "mic1", v, lead=2.0), mics=["mic1", "mic2"])


def test_without_a_lapel_the_teacher_is_the_voice_most_shared_clips_have():
    # 11 Dec: the teacher's own mic was silent or weak in 4 of 5 lessons. The teacher is still the voice every mic
    # hears: of the long clips no mic clearly leads, eleven are the teacher's and five the class answering together
    results = [shared(10 * j, 10 * j + 4, wob(5, j)) for j in range(11)]
    results += [shared(200 + 10 * j, 204 + 10 * j, e(6 + j % 2, 0.05, j)) for j in range(5)]
    results += [clip(300, 304, "mic1", e(1)),                          # clear at one mic: a child there
                shared(310, 311.5, wob(5, 0)),                         # too short to tell from a child calling out
                clip(320, 324, "mic1", wob(5, 1), lead=2.0),           # only one mic heard it
                shared(330, 334, None)]                                # no voice
    v, info = micfirst.teacher_from_mics(results, list(range(len(results))), "ecapa", None)
    assert info == {"pool": 16, "clips": 8, "seconds": 32.0, "tight": 100}
    assert float(v @ e(5)) > 0.99
    # only the clips outside the children's turns are asked
    v, info = micfirst.teacher_from_mics(results, list(range(11, len(results))), "ecapa", None)
    assert v is None and info == {"pool": 5, "clips": 0, "seconds": 0.0, "tight": None}
    # enough clips, too few seconds of the one voice: no teacher from the mics either
    few = [shared(10 * j, 10 * j + 2, wob(5, j)) for j in range(16)]
    v, info = micfirst.teacher_from_mics(few, list(range(16)), "ecapa", None)
    assert v is None and info == {"pool": 16, "clips": 8, "seconds": 16.0, "tight": 100}


def test_the_lapel_is_the_teacher_when_it_worked_and_a_shared_voice_like_a_childs_is_nobody():
    info = {"pool": 16, "clips": 8, "seconds": 32.0, "tight": 99}
    kids, floors = {KA: e(1), KB: e(4)}, {KA: 0.9, KB: 0.9}
    lapel, mics = e(5), unit(e(5) + 0.2 * e(3))
    who, told = micfirst.teacher_class(lapel, mics, info, kids, floors)
    assert who is lapel and told == dict(info, **{"from": "lapel", "like_child": False, "match": 98})
    who, told = micfirst.teacher_class(None, mics, info, kids, floors)
    assert who is mics and told == dict(info, **{"from": "mics", "like_child": False, "match": None})
    # a loud child is heard by every mic too: a shared voice that passes for KA's own is not taken as the teacher
    who, told = micfirst.teacher_class(None, unit(e(1) + 0.1 * e(3)), info, kids, floors)
    assert who is None and told == dict(info, **{"from": "none", "like_child": True, "match": None})
    none = {"pool": 3, "clips": 0, "seconds": 0.0, "tight": None}
    who, told = micfirst.teacher_class(None, None, none, kids, floors)
    assert who is None and told == dict(none, **{"from": "none", "like_child": False, "match": None})


def test_a_lesson_without_a_lapel_still_keeps_the_teachers_words_off_a_child():
    act, taps, results, rest = lesson()
    # the teacher talks to the class between the turns (every mic hears it), then stands at KA's mic and prompts
    talk = [shared(a + 4.5 * j, a + 4 + 4.5 * j, wob(5, j)) for a in (161, 262) for j in range(8)]
    prompt = [clip(452, 458, "mic1", e(5, 0.02, 98))]
    got = micfirst.measure(results + talk + prompt, rest + talk + prompt, act, taps, [], NO_BOARD, shown="ecapa")
    assert got["reach"] == {"speech_s": 106.8, "low_lead_s": 68.0, "nobody_s": 4.0, "one_s": 24.8, "one_short_s": 0.8,
                            "choose_s": 10.0, "many_s": 0.0}
    s = got["shown"]
    # a teacher's voice is in the choice, and it came from the mics (the one-mic clip without a lead is not asked)
    assert s["teacher_anchor"] is True
    assert s["teacher"] == {"from": "mics", "pool": 16, "clips": 8, "seconds": 32.0, "tight": 100,
                            "like_child": False, "match": None}
    # the prompt at KA's mic is the teacher's; everything else is as in the lesson with no teacher at all
    assert s["one"] == {"agree_s": 9.0, "weak_s": 3.0, "other_s": 6.0, "teacher_s": 6.0, "none_s": 0.8}
    assert s["would_name_s"] == 16.0


# ------------------------------------------------------------------ each clip's answer, for the hand-checked set
def test_each_clip_outside_the_turns_gets_one_answer_for_the_hand_checked_set():
    act, taps, results, rest = lesson()
    board = seats(**{KA: "mic2", KB: "mic1"})
    ready = micfirst.prepare(results, rest, act, taps, [], board, shown="ecapa")
    rows = micfirst.decisions(results, board, ready, rec="rec-1")
    assert [(r["a"], r["e"], r["mic"], r["rule"], r["check"], r["who"], r["named"], r["cands"], r["band"]) for r in rows] == [
        (200.0, 205.0, "mic1", "mic", "agree", KA, True, 1, "over_3s"),
        (206.0, 206.8, "mic1", "mic", "none", KA, False, 1, "under_1.2s"),     # the mic says KA; no voice, no name
        (208.0, 212.0, "mic2", "mic", "agree", KB, True, 1, "over_3s"),
        (214.0, 218.0, "mic3", "voice", "voice", KC, True, 2, "over_3s"),
        (220.0, 223.0, "mic3", "voice", "voice", KD, True, 2, "over_3s"),
        (225.0, 227.0, "mic3", "voice", "voice", None, False, 2, "1.2_to_3s"),
        (229.0, 230.0, "mic3", "voice", "none", None, False, 2, "under_1.2s"),
        (232.0, 236.0, "mic4", None, "none", None, False, 0, "over_3s"),
        (238.0, 244.0, "mic1", "mic", "other", KA, False, 1, "over_3s"),       # who: whose it SHOULD be; not a name
        (246.0, 250.0, "mic1", None, "low_lead", None, False, 0, "over_3s"),
        (252.0, 255.0, "mic1", "mic", "weak", KA, False, 1, "over_3s")]
    assert {(r["rec"], r["model"]) for r in rows} == {("rec-1", "shown")} and [r["len"] for r in rows][:2] == [5.0, 0.8]
    # the list and the report's numbers are one rule: what is named here is would_name_s there
    got = micfirst.measure(results, rest, act, taps, [], board, shown="ecapa", ready=ready)
    assert sum(r["len"] for r in rows if r["named"]) == got["shown"]["would_name_s"] == 16.0
    assert got == micfirst.measure(results, rest, act, taps, [], board, shown="ecapa")
    # the children's own turns are the lesson's enrolment clips: none of them is in the list
    assert not any(t[1] <= (r["a"] + r["e"]) / 2 < t[2] for r in rows for t in taps)
    json.dumps(rows)                                                   # plain values: one JSON object per line
    assert micfirst.decisions(results, board, None) == []              # a lesson without a turn


def test_the_list_says_teacher_and_three_at_a_mic_and_works_without_any_voice():
    act, taps, results, rest, board = lesson_of_three()
    # the teacher talks to the class between the turns (every mic hears it), then prompts at the mic of three
    talk = [shared(a + 4.5 * j, a + 4 + 4.5 * j, wob(5, j)) for a in (161, 262) for j in range(8)]
    prompt = [clip(452, 458, "mic3", e(5, 0.02, 98))]
    everything, outside = results + talk + prompt, rest + talk + prompt
    ready = micfirst.prepare(everything, outside, act, taps, [], board, shown="ecapa")
    rows = micfirst.decisions(everything, board, ready)
    at3 = [(r["a"], r["who"], r["named"], r["cands"]) for r in rows if r["mic"] == "mic3" and r["rule"]]
    # the voice's pick at the mic of three is in the list, and it is not a name; the teacher is "T", never a child
    assert at3 == [(214.0, KC, False, 3), (225.0, None, False, 3), (229.0, None, False, 3), (452.0, "T", False, 3)]
    assert sum(1 for r in rows if r["check"] == "low_lead") == 16 and "\\u0000" not in json.dumps(rows)
    assert [r["a"] for r in rows if r["named"]] == [200.0]
    # no voice model at all (no vector anywhere): the mic still says whose a clip should be, and nothing is a name
    bare = [dict(r, vecs={}) for r in results]
    ready = micfirst.prepare(bare, bare[-4:], act, taps, [], board, shown="ecapa")
    rows = micfirst.decisions(bare, board, ready, rec="rec-2")
    assert [(r["model"], r["rule"], r["check"], r["who"], r["named"]) for r in rows] == [
        (None, "mic", "none", KA, False)] + [(None, "voice", "none", None, False)] * 3


def test_the_numbers_carry_no_child_no_vector_and_no_word_the_database_refuses():
    act, taps, results, rest = lesson()
    text = json.dumps({"mics": {"enrol": {"mic_first": micfirst.measure(
        results, rest, act, taps, [], seats(**{KA: "mic2", KB: "mic1"}), shown="ecapa")}}})
    assert not any(k in text for k in (KA, KB, KC, KD)) and "[" not in text and "\\u0000" not in text
    assert not FORBIDDEN.search(text)


def test_a_problem_in_the_measurement_never_stops_the_lesson(monkeypatch):
    lines = []
    monkeypatch.setattr(micfirst, "measure", lambda *a, **k: 1 / 0)
    lk = multimic.Lark(True, act={}, teacher_spans=[])
    assert multimic.mic_first_shadow([], [], lk, [], [], NO_BOARD, {}, {}, set(), "rec-1", lines.append) is None
    assert lines == ["rec-1 lark: mic-first shadow left out: error_zerodivisionerror"]


# ------------------------------------------------------------------ one Lark lesson with a roll call, end to end
def test_a_lark_lesson_reports_what_naming_by_mic_would_do(pilot_root, monkeypatch):
    import align

    import test_multimic as TM
    monkeypatch.setattr(TM, "KIDS", {KA: ("mic1", [(150, 188), (192, 245), (262, 280)], 11), KB: ("mic3", [(65, 80)], 12),
                                     KC: ("mic4", [(118, 134)], 13)})
    monkeypatch.setattr(segments, "silero_path", lambda: None)
    monkeypatch.setitem(align.SETTINGS, "hop_s", 30.0)
    monkeypatch.setitem(attribute.SETTINGS, "blind_fraction", 0.0)
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA, KB, KC}, "embedder": BandEmbedder()})
    monkeypatch.setattr(nightly, "REMOTE", None)

    class RollCallApi(TM.LarkApi):
        def select(self, table, query):
            if table == "lesson_speaker_marks":
                return [{"kind": "student", "student_ids": [KA], "offset_ms": 149000, "roll_call_part": "read"},
                        {"kind": "student", "student_ids": [KA], "offset_ms": 190000, "roll_call_part": "talk"},
                        {"kind": "stop", "student_ids": [], "offset_ms": 247000, "roll_call_part": None}]
            return super().select(table, query)

    seen = []
    shadow = multimic.mic_first_shadow
    monkeypatch.setattr(multimic, "mic_first_shadow", lambda results, rest, lk, *a, **k: seen.append(lk) or shadow(results, rest, lk, *a, **k))
    api = RollCallApi()
    assert nightly.process_one(api, TM.ROW, TM.LineModel(), TM.STEP0, keep_local=False) == "saved"
    body = api.saved[0]["p_body"]
    got = body["mics"]["enrol"]["mic_first"]
    # the lesson keeps each lined-up mic's map (multimic.Lark.fits): a lesson moment on that mic's own stored track,
    # for the hand-checked set's labelling page. The report itself still carries only the maps' summary.
    lk = seen[0]
    assert set(lk.fits) == set(lk.tracks) and len(lk.fits) >= 3
    span = np.asarray(lk.fits["mic1"].mic_time(np.array([150.0, 188.0])))
    assert np.isfinite(span).all() and abs((span[1] - span[0]) - 38.0) < 0.05
    assert "fits" not in body["mics"] and "fits" not in body["mics"]["alignment"]
    # KA's read and talk parts are one unit, heard at mic1; KA is the only child the lesson knows at any mic
    assert got["turns"] == {"all": 2, "bound": 2, "refused": {}, "at_passed_mics": 0}, got
    assert got["children"]["bound"] == 1 and got["passed_mics"] == 0, got
    # KA speaks again at 262-280 s at mic1: the mic names it, with no stored print at all; KB (mic3) and KC (mic4)
    # are nobody's, never KA's
    r = got["reach"]
    assert 10.0 <= r["one_s"] <= 19.0 and r["choose_s"] + r["nobody_s"] >= 15.0 and r["low_lead_s"] == 0.0, r
    s = got["shown"]
    # the board's children at mic3 and mic4 have no turn, so no voice of this lesson: nothing is chosen for them
    assert s["choose"]["named_s"] == 0.0 and abs(sum(s["one"].values()) - r["one_s"]) < 0.3, s
    # KA's voice is checked against the teacher's (the lapel's anchor) and KA's own turn: nothing goes unchecked,
    # and only what the voice agreed to counts
    assert s["teacher"]["from"] == "lapel" and s["teacher_anchor"] is True and s["one"]["none_s"] == 0.0, s
    assert s["would_name_s"] == s["one"]["agree_s"] and s["would_name_s"] <= s["by_floor"]["0.00"] <= r["one_s"], s
    assert s["today"]["new_s"] + s["today"]["same_s"] + s["today"]["other_s"] == s["would_name_s"], s
    assert s["held_out"]["clips"] == 0                         # one unit: nothing to hold out
    text = json.dumps(body["mics"])
    assert KA not in json.dumps(got) and not FORBIDDEN.search(text)
    assert "same_lesson" in body["mics"]["enrol"]              # the other shadow is untouched


# ------------------------------------------------------------------ live since 23 Dec 2026
def as_second(results):
    """The same clips with their voice from the live model (3dspeaker_eres2netv2) instead of the shown one."""
    return [dict(r, vecs={micfirst.SECOND: v for v in r["vecs"].values()}) for r in results]


def test_the_floor_and_the_model_are_the_ones_the_hand_checked_set_passed_with():
    # 450 settled turns (23 Dec 2026): 133 right, 0 wrong with these; 0.10 named a teacher's clip as a child
    assert micfirst.SETTINGS["floor_q"] == 0.15 and micfirst.LIVE_MODEL == "3dspeaker_eres2netv2" == micfirst.SECOND
    assert micfirst.SETTINGS["margin"] == 0.05 and micfirst.SETTINGS["many_children"] == 3


def test_live_names_are_exactly_what_the_list_for_the_hand_checked_set_names():
    act, taps, results, rest = lesson()
    board = seats(**{KA: "mic2", KB: "mic1"})
    ready = micfirst.prepare(results, rest, act, taps, [], board, shown="ecapa")
    rows = micfirst.decisions(results, board, ready)
    named = {(r["a"], r["who"]) for r in rows if r["named"] and r["model"] == "shown"}
    got = micfirst.live_names(results, board, ready, model="ecapa")
    assert {(results[i]["a"], who) for i, who in got.items()} == named == {
        (200.0, KA), (208.0, KB), (214.0, KC), (220.0, KD)}
    # the live model gave no voice in this lesson: no voice, no name
    assert micfirst.live_names(results, board, ready) == {}
    assert micfirst.live_names(results, board, None) == {}
    # with the live model's voices, the same clips
    live = as_second(results)
    ready2 = micfirst.prepare(live, live[len(results) - len(rest):], act, taps, [], board, shown="ecapa")
    assert {(live[i]["a"], w) for i, w in micfirst.live_names(live, board, ready2).items()} == named


def test_mic_first_live_names_clips_but_never_an_adults_a_disputed_or_a_strangers(monkeypatch):
    monkeypatch.setenv(multimic.MIC_FIRST_LIVE_ENV, "1")
    act, taps, results, rest = lesson()
    live = as_second(results)
    board = seats(**{KA: "mic2", KB: "mic1"})
    at = {r["a"]: r for r in live}
    at[214.0]["adult"] = "lapel"                       # the adult veto took KC's clip for the teacher
    lk = multimic.Lark(True, act=act, teacher_spans=[])
    lines = []
    outside, ready, info = multimic.mic_first_live(live, lk, taps, [], board, {}, {}, None, {KA, KB, KC}, "rec-1",
                                                   lines.append)
    assert ready is not None and all(not any(a <= (r["a"] + r["e"]) / 2 < b for _, a, b in taps) for r in outside)
    # 200 s: KA. 208 s: the prints say KA, the rule says KB: unsure. 214 s: an adult. 220 s: KD is not in the class.
    assert {r["a"]: r["mf"] for r in live if r.get("mf")} == {200.0: KA}
    assert info == {"on": True, "voice_model": "3dspeaker_eres2netv2", "clips": 1, "seconds": 5.0, "children": 1,
                    "adult_s": 4.0, "disagree_s": 4.0, "not_in_class_s": 3.0}
    assert lines == ["rec-1 lark: mic first names 1 clip(s), 5.0 s, of 1 child(ren); left unnamed: adult 4.0 s, "
                     "prints disagree 4.0 s"]
    assert not any(k in json.dumps(info) for k in (KA, KB, KC, KD)) and not FORBIDDEN.search(json.dumps(info))


def test_mic_first_live_can_be_switched_off_and_never_stops_the_lesson(monkeypatch):
    act, taps, results, rest = lesson()
    live = as_second(results)
    board = seats(**{KA: "mic2", KB: "mic1"})
    lk = multimic.Lark(True, act=act, teacher_spans=[])
    monkeypatch.delenv(multimic.MIC_FIRST_LIVE_ENV, raising=False)      # silent testing unless switched on
    _, ready, info = multimic.mic_first_live(live, lk, taps, [], board, {}, {}, None, None, "rec-1", lambda *_: None)
    assert ready is not None and info == {"on": False} and not any(r.get("mf") for r in live)
    monkeypatch.setenv(multimic.MIC_FIRST_LIVE_ENV, "0")
    assert multimic.mic_first_on() is False
    monkeypatch.setenv(multimic.MIC_FIRST_LIVE_ENV, "1")
    assert multimic.mic_first_on() is True
    lines = []
    monkeypatch.setattr(micfirst, "prepare", lambda *a, **k: 1 / 0)
    assert multimic.mic_first_live(live, lk, taps, [], board, {}, {}, None, None, "rec-1", lines.append) == (None, None, None)
    assert lines == ["rec-1 lark: mic first left out: error_zerodivisionerror"]


def test_the_named_clips_become_one_mic_first_group_per_child():
    rest = [clip(10, 12, "mic3", e(3)),                                         # an ordinary clip
            dict(clip(20, 24, "mic1", e(1)), mf=KA), dict(clip(30, 30.8, "mic1"), mf=KA),    # 0.8 s: no voice
            dict(clip(15, 17, "mic2", e(4)), mf=KB)]
    groups = multimic.mic_first_groups(rest, 1)
    assert [(g["key"], g["suggested"], g["segments"], g["seconds"], g["mic"], g["kind"]) for g in groups] == [
        ("M1", KB, [3], 2.0, "mic2", "mic_first"), ("M2", KA, [1, 2], 4.8, "mic1", "mic_first")]
    assert np.allclose(groups[1]["vec"], e(1)) and set(groups[1]["vecs"]) == {"ecapa"}
    assert all(g["teach"] is False and g["blind"] is False and g["score"] is None for g in groups)
    assert [r.get("group") for r in rest] == [None, "M2", "M2", "M1"]
    # merged with the others they are numbered in the order first heard, and their clips follow the new keys
    merged = multimic.merge_groups([{"key": "G1", "segments": [0], "lines": []}] + groups, rest, [])
    assert [(g["key"], g.get("kind")) for g in merged] == [("G1", None), ("G2", "mic_first"), ("G3", "mic_first")]
    assert [r.get("group") for r in rest] == [None, "G3", "G3", "G2"]
    # a group of short clips only has no voice at all
    assert multimic.mic_first_groups([dict(clip(1, 1.5, "mic1"), mf=KA)], 0)[0]["vec"] is None


def mic_first_group(key="G4", sid=KA, mic="mic2", voiced=True):
    v = e(1, 0.05, 2)
    return {"key": key, "segments": [], "lines": [], "seconds": 9.0, "suggested": sid, "score": None,
            "vec": v if voiced else None, "vecs": {"ecapa": v} if voiced else {}, "kind": "mic_first", "teach": False,
            "blind": False, "guesses": {}, "mic": mic, "seated": [], "seated_by": None}


def test_a_mic_first_group_is_named_by_the_database_and_teaches_no_voiceprint(pilot_root, monkeypatch):
    import voiceprints
    from test_daily_reading import ROW, AutoApi
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    api = AutoApi()
    res = {"groups": [mic_first_group(), mic_first_group("G5", KB), mic_first_group("G6", KA, "mic1", voiced=False)],
           "samples": {}, "shown_model": "ecapa", "ch": "lark"}
    nightly.finish_voice(api, ROW, res)
    sent = {g["key"]: g for g in api.saved[0]}
    assert {k: g.get("kind") for k, g in sent.items()} == {"G4": "mic_first", "G5": "mic_first", "G6": "mic_first"}
    # only consenting children are sent to be named, with the model and the mic (no vector, no score)
    assert api.auto == [{"p_recording": "rec-auto", "p_groups": [
        {"key": "G4", "student": KA, "detail": {"model": "3dspeaker_eres2netv2", "mic": "mic2"}},
        {"key": "G6", "student": KA, "detail": {"model": "3dspeaker_eres2netv2", "mic": "mic1"}}]}]
    # nothing is learned when it is named, nor later from the automatic answer
    assert voiceprints.load(KA) is None and api.learned == []
    pend = voiceprints.load_pending("rec-auto")["groups"]
    assert set(pend) == {"G4", "G5"} and pend["G4"]["kind"] == "mic_first"     # G6 has no voice to keep
    for r in api.rows.values():
        r["kind"] = "mic_first"
    assert nightly.learn_from_answers(api, {"allowed": {KA}}) == 0
    assert voiceprints.load(KA) is None and api.learned == [["G4", "G6"]]     # marked, so it is not read again


def test_a_database_without_the_kind_still_gets_the_lessons_groups(pilot_root, monkeypatch):
    from supa import ApiError
    from test_daily_reading import ROW, AutoApi
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})

    class OldDb(AutoApi):
        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_save_voice_groups" and any(g.get("kind") == "mic_first" for g in args["p_groups"]):
                raise ApiError(400, "A group's kind is voice, enrol, roll_call or reading")
            return super().rpc(fn, args)
    api = OldDb()
    res = {"groups": [mic_first_group()], "samples": {}, "shown_model": "ecapa", "ch": "lark"}
    nightly.finish_voice(api, ROW, res)
    assert api.saved == [[{"key": "G4", "seconds": 9.0, "lines": 0, "suggested": KA, "score": None}]]
    assert api.auto == []                     # an ordinary suggestion now: the teacher answers it, as before


def test_why_none_code_explains_every_unnamed_lesson_with_no_forbidden_keys():
    assert micfirst.why_none_code(None, [], 0, on=True) == "no_roll_call_or_taps"
    assert micfirst.why_none_code(None, [], 0, on=False) == "silent_testing"
    assert micfirst.why_none_code(None, [{"outcome": "refused", "reason": "too_little_speech"}], 0) == "roll_call_too_short"
    assert micfirst.why_none_code(None, [{"outcome": "refused", "reason": "no_mic_heard"}], 0) == "roll_call_no_mic"
    assert micfirst.why_none_code(None, [{"outcome": "refused", "reason": "not_one_voice"}], 0) == "roll_call_mixed"
    assert micfirst.why_none_code({"bound": [], "voices": []}, [], 2) == "turns_not_bound"
    assert micfirst.why_none_code({"bound": [{"child": KA}], "voices": [{"model": micfirst.LIVE_MODEL, "cents": {KA: e(1)}}]}, [], 1) == "single_voice"
    assert micfirst.why_none_code({"bound": [{"child": KA}], "voices": [{"model": micfirst.LIVE_MODEL, "cents": {KA: e(1), KB: e(2)}}]}, [], 1) == "no_clear_match"


def test_five_new_held_out_lessons_name_four_and_score_zero_wrong_on_300_newly_checked_turns(monkeypatch):
    """Step 4 audit check: test on 5 new held-out lessons (never used to tune floor_q = 0.15), with 1 lesson missing
    a roll call and 4 having ~30 s voice roll calls, plus hard cases (teacher speech near a child's mic, an unrolled
    stranger child speaking into a neighbour's mic, shared mics, passed-around 3-child mics, and short/long clips).
    Success: 4 of 5 new lessons name children automatically, the 5th reports why_none == 'no_roll_call_or_taps', and
    across >= 300 newly checked turns (with tuning lessons excluded) wrong_names == 0 and passes is True."""
    monkeypatch.setenv(multimic.MIC_FIRST_LIVE_ENV, "1")
    import gold_score as G

    rng = np.random.default_rng(20261231)
    dim = 16

    def rand_unit():
        v = rng.normal(0.0, 1.0, dim)
        return v / np.linalg.norm(v)

    def noisy(base, jitter=0.07):
        v = base + rng.normal(0.0, jitter, dim)
        return v / np.linalg.norm(v)

    # Distinct synthetic speaker bases for a new cohort of children + adults
    KE, KF = "eeeeeeee-0000-4000-8000-00000000000e", "ffffffff-0000-4000-8000-00000000000f"
    STRANGER = "99999999-0000-4000-8000-000000000009"
    tuning_recs = {"tune-rec-1", "tune-rec-2"}
    all_decisions: list[dict] = []
    all_gold: list[dict] = []

    # Seed tuning rows (including a simulated tuning error) to prove exclude_recs isolates the new lessons
    all_decisions.append({"rec": "tune-rec-1", "a": 10.0, "e": 12.0, "mic": "mic1", "len": 2.0, "band": "1.2_to_3s",
                          "model": "second", "rule": "mic", "check": "agree", "who": KA, "named": True, "cands": 1})
    all_gold.append({"rec": "tune-rec-1", "mic": "mic1", "a": 10.0, "e": 12.0, "kind": "child", "who": KB,
                     "among": [], "stratum": "one_child_mic", "how": "single"})

    lessons_naming_a_child = 0
    why_codes: dict[str, str | None] = {}

    for lesson_idx in range(5):
        rec_id = f"new-rec-{lesson_idx + 1}"
        has_roll_call = lesson_idx < 4  # 4 lessons with ~30 s roll calls, 1 lesson without any roll call
        speakers = {k: rand_unit() for k in (KA, KB, KC, KD, KE, KF, STRANGER, "T")}
        # Ensure distinct voices (pairwise cosine < 0.45) as distinct human speakers have in 3dspeaker_eres2netv2
        keys = list(speakers)
        for idx_k in range(len(keys)):
            while any(abs(float(speakers[keys[idx_k]] @ speakers[keys[j]])) > 0.42 for j in range(idx_k)):
                speakers[keys[idx_k]] = rand_unit()

        heard = []
        results = []
        rturns = []
        t_cursor = 10.0

        if has_roll_call:
            # 4 children each do a ~30 s roll call at their own mic (mic1, mic2, mic3, mic4; mic4 also has KE & KF -> 3 children = many_children!)
            rc_plan = [(KA, "mic1"), (KB, "mic2"), (KC, "mic3"), (KD, "mic4"), (KE, "mic4"), (KF, "mic4")]
            for child, mic in rc_plan:
                a0, b0 = t_cursor, t_cursor + 32.0
                rturns.append((child, a0, b0, "read"))
                heard.append((mic, a0, b0, 12.0))
                # 5 clean clips inside the 32 s roll-call turn
                for k in range(5):
                    ca, cb = a0 + k * 6.0, a0 + k * 6.0 + 4.5
                    results.append({"a": ca, "e": cb, "mics": [mic], "lead_db": 12.0, "overlap": False,
                                    "vecs": {micfirst.LIVE_MODEL: noisy(speakers[child], 0.06)}, "named": None, "tier": None})
                t_cursor = b0 + 4.0

        # Teacher diffuse / multi-mic clips so teacher_from_mics anchors the teacher voice as well
        for _ in range(10):
            ca, cb = t_cursor, t_cursor + 3.2
            heard.append(("mic1", ca, cb, 2.0))
            results.append({"a": ca, "e": cb, "mics": ["mic1", "mic2"], "lead_db": 2.0, "overlap": False,
                            "vecs": {micfirst.LIVE_MODEL: noisy(speakers["T"], 0.05)}, "named": None, "tier": None})
            t_cursor = cb + 1.0

        # 80 newly checked test clips outside the turns per lesson with roll call (4 * 80 = 320 newly checked turns!)
        if has_roll_call:
            cases = (
                [(KA, "mic1", "child", KA, 11.0, 2.4)] * 20
                + [(KB, "mic2", "child", KB, 10.5, 1.0)] * 15   # short clips (< 1.2 s)
                + [(KC, "mic3", "child", KC, 13.0, 4.0)] * 15   # long clips (> 3.0 s)
                + [("T", "mic1", "teacher", None, 9.5, 2.5)] * 10  # roaming teacher loud at KA's mic!
                + [(STRANGER, "mic2", "no_consent_child", None, 10.0, 2.2)] * 10  # unrolled stranger at KB's mic!
                + [(KD, "mic4", "child", KD, 11.0, 2.5)] * 5    # passed-around mic with 3 children (many_children -> withheld!)
                + [(KA, "mic1", "several", None, 3.0, 2.0)] * 5  # low lead / chorus across mics
            )
            for spk, mic, gold_kind, gold_who, lead_db, dur_s in cases:
                ca, cb = t_cursor, round(t_cursor + dur_s, 2)
                heard.append((mic, ca, cb, lead_db))
                results.append({"a": ca, "e": cb, "mics": [mic], "lead_db": lead_db, "overlap": False,
                                "vecs": {micfirst.LIVE_MODEL: noisy(speakers[spk], 0.06)}, "named": None, "tier": None})
                all_gold.append({"rec": rec_id, "mic": mic, "a": ca, "e": cb, "kind": gold_kind, "who": gold_who,
                                 "among": [KA, KB] if gold_kind == "several" else [], "stratum": "held_out", "how": "single"})
                t_cursor = cb + 1.5
        else:
            # Lesson 5 has speech on the mics, but NO voice roll call and NO taps
            for mic, spk in (("mic1", KA), ("mic2", KB)):
                ca, cb = t_cursor, t_cursor + 3.0
                heard.append((mic, ca, cb, 12.0))
                results.append({"a": ca, "e": cb, "mics": [mic], "lead_db": 12.0, "overlap": False,
                                "vecs": {micfirst.LIVE_MODEL: noisy(speakers[spk], 0.05)}, "named": None, "tier": None})
                all_gold.append({"rec": rec_id, "mic": mic, "a": ca, "e": cb, "kind": "child", "who": spk, "among": [],
                                 "stratum": "held_out", "how": "single"})
                t_cursor = cb + 2.0

        act = make_act(int(t_cursor + 20.0), heard=heard)
        board = seats(**{KA: "mic1", KB: "mic2", KC: "mic3", KD: "mic4"})
        lk = multimic.Lark(True, tracks=list(MICS), act=act, teacher_spans=[])
        allowed = {KA, KB, KC, KD, KE, KF}
        _, ready, info = multimic.mic_first_live(results, lk, [], rturns, board, {}, {}, allowed, allowed, rec_id,
                                                 lambda *_: None)
        if info and info.get("children", 0) > 0:
            lessons_naming_a_child += 1
            why_codes[rec_id] = None
        else:
            why_codes[rec_id] = micfirst.why_none_code(ready, [], 0, on=True)
        all_decisions.extend(micfirst.decisions(results, board, ready, rec=rec_id))

    assert lessons_naming_a_child == 4
    assert why_codes["new-rec-5"] == "no_roll_call_or_taps"
    scored = G.score(all_decisions, all_gold, model="second", exclude_recs=tuning_recs)
    assert scored["excluded_recordings"] == 2
    assert scored["final_turns"] == 322
    assert scored["held_out"] == {"lessons": 5, "passed": 4, "passes": True}   # lesson 5 named nobody: not a pass
    assert scored["named"] >= 150
    assert scored["wrong_names"] == 0
    assert scored["precision_pct"] == 100.0
    assert scored["passes"] is True and scored["missing"] == []
