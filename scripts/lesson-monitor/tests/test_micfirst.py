"""micfirst.py (10 Dec 2026): naming by mic first, in shadow. A child's own turn binds the child to a mic, a clear
clip at a mic with one bound child is that child's, a voice chooses only between children at one mic. Numbers only;
nothing is named. Synthetic frames and synthetic vectors only."""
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


# ------------------------------------------------------------------ 1. which mic carries which child
def test_a_childs_turns_close_together_are_one_unit():
    got = micfirst.lesson_turns([(KB, 300.0, 340.0)], [(KA, 10.0, 40.0, "read"), (KA, 41.0, 90.0, "talk"),
                                                       (KA, 500.0, 530.0, "script", "junior-01")])
    assert [(t["child"], t["a"], t["unit"]) for t in got] == [(KA, 10.0, "u0"), (KA, 41.0, "u0"), (KB, 300.0, "u2"),
                                                              (KA, 500.0, "u3")]


def test_a_turn_binds_its_child_to_the_mic_that_carried_it_and_a_faint_one_binds_nobody():
    act = make_act(400, heard=[("mic2", 10, 40, 12), ("mic1", 60, 65, 8)], room=[(60, 110)])
    turns = micfirst.lesson_turns([(KA, 10.0, 40.0), (KB, 50.0, 140.0), (KC, 150.0, 170.0)], [])
    bound, refused = micfirst.bind(act, turns)
    assert [(b["child"], b["mic"]) for b in bound] == [(KA, "mic2")]
    # KB: 5 s heard on a neighbour's mic of the 50 s the room heard (their own mic's track never arrived); KC: nothing
    assert refused == {"faint": 1, "no_mic_heard": 1}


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


def test_one_child_bound_at_the_mic_is_named_by_the_mic_and_the_voices_only_check_it():
    assert micfirst.decide(None, {KA}, set(), CENTS, 0.05) == {"rule": "mic", "who": KA, "check": "none"}
    assert micfirst.decide(e(1, 0.02, 3), {KA}, set(), CENTS, 0.05)["check"] == "agree"
    assert micfirst.decide(e(4, 0.02, 3), {KA}, set(), CENTS, 0.05) == {"rule": "mic", "who": KA, "check": "other"}
    assert micfirst.decide(e(2, 0.02, 3), {KA}, set(), CENTS, 0.05)["check"] == "teacher"
    assert micfirst.decide(unit(e(1) + e(4)), {KA}, set(), CENTS, 0.05)["check"] == "agree"   # no clear lead: not a veto
    assert micfirst.decide(e(4), {KD}, set(), CENTS, 0.05)["check"] == "none"                 # KD has no anchor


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
    inside = [clip(a + 2 + 6 * j, a + 7 + 6 * j, mic[c], e(k[c], 0.02, int(a) + j)) for c, a, _ in taps for j in range(4)]
    rest = [clip(200, 205, "mic1", e(1, 0.02, 91)),                     # KA at KA's mic
            clip(206, 206.8, "mic1"),                                   # short, no voice: the mic still names it
            clip(208, 212, "mic2", e(4, 0.02, 92), named=KA),           # KB; today the board's seat named KA
            clip(214, 218, "mic3", e(6, 0.02, 93)),                     # KC, by voice
            clip(220, 223, "mic3", e(7, 0.02, 94)),                     # KD, by voice
            clip(225, 227, "mic3", unit(e(6) + e(7))),                  # between the two: unsure
            clip(229, 230, "mic3"),                                     # shared mic, no voice
            clip(232, 236, "mic4", e(1, 0.02, 95)),                     # nobody is known at mic4
            clip(238, 244, "mic1", e(4, 0.02, 96)),                     # KB's voice at KA's mic: the voices veto it
            clip(246, 250, "mic1", e(1, 0.02, 97), lead=2.0)]           # no clear mic
    return act, taps, inside + rest, rest


def test_the_numbers_of_a_lesson():
    act, taps, results, rest = lesson()
    board = seats(**{KA: "mic2", KB: "mic1"})
    got = micfirst.measure(results, rest, act, taps, [], board, shown="ecapa")
    assert got["turns"] == {"all": 8, "bound": 8, "refused": {}, "at_passed_mics": 0}
    assert got["children"] == {"bound": 4, "at_two_mics": 0, "board_only": 0}
    assert got["board"] == {"checked": 4, "same": 0, "other": 4} and got["passed_mics"] == 0
    assert got["reach"] == {"speech_s": 33.8, "low_lead_s": 4.0, "nobody_s": 4.0, "one_s": 15.8, "one_short_s": 0.8,
                            "choose_s": 10.0}
    s = got["shown"]
    assert s["voice_model"] == "ecapa" and s["anchored"] == 4 and s["teacher_anchor"] is False
    assert s["one"] == {"agree_s": 9.0, "other_s": 6.0, "teacher_s": 0.0, "none_s": 0.8}
    assert s["choose"] == {"named_s": 7.0, "teacher_s": 0.0, "unsure_s": 2.0, "none_s": 1.0}
    assert s["would_name_s"] == 16.8
    # the clip the board's seat gave to KA goes to KB: the two disagree, and the rest is new
    assert s["today"] == {"named_s": 4.0, "same_s": 0.0, "other_s": 4.0, "new_s": 12.8}
    assert "second" not in got and got["lead_db"] == 6.0 and got["margin"] == 0.05


def test_held_out_decides_each_turn_without_it():
    act, taps, results, rest = lesson()
    h = micfirst.measure(results, rest, act, taps, [], NO_BOARD, shown="ecapa")["shown"]["held_out"]
    # KA and KB: 2 turns x 4 clips x 5 s each, alone at their mic, named by the mic from their OTHER turn
    assert h["mic"] == {"right_s": 80.0, "wrong_s": 0.0, "veto_right_s": 0.0, "veto_wrong_s": 0.0}
    # KC and KD share mic3: their clips are chosen by voice, with the other turn as the only anchor
    assert h["voice"] == {m: {"right_s": 80.0, "wrong_s": 0.0, "unsure_s": 0.0} for m in ("0.00", "0.05", "0.10")}
    assert (h["children"], h["clips"], h["nobody_s"], h["elsewhere_s"], h["low_lead_s"]) == (4, 32, 0.0, 0.0, 0.0)


def test_held_out_counts_a_wrong_name_a_classmate_elsewhere_and_what_the_veto_does():
    # KB sits at mic2 all lesson. KA's first turn is at mic1; for the second KA has gone to sit at KB's mic.
    act = make_act(500, heard=[("mic1", 10, 40, 12), ("mic2", 50, 80, 12), ("mic2", 300, 330, 12), ("mic2", 340, 370, 12)])
    taps = [(KA, 10.0, 40.0), (KB, 50.0, 80.0), (KA, 300.0, 330.0), (KB, 340.0, 370.0)]
    results = [clip(12, 17, "mic1", e(1, 0.02, 1)), clip(20, 25, "mic3", e(6)),          # a classmate at mic3 in KA's turn
               clip(52, 57, "mic2", e(4, 0.02, 2)), clip(302, 307, "mic2", e(1, 0.02, 3)),
               clip(342, 347, "mic2", e(4, 0.02, 4)), clip(350, 352, "mic2", e(4, 0.02, 5), lead=1.0)]
    h = micfirst.measure(results, [], act, taps, [], NO_BOARD, shown="ecapa")["shown"]["held_out"]
    # KB's first turn: alone at mic2 by the other turns, right. KA's second turn, without itself: the lesson only
    # knows KB at mic2, so the mic alone gives KA's 5 s to KB, and the voices (KA's first turn) withhold it.
    assert h["mic"] == {"right_s": 5.0, "wrong_s": 5.0, "veto_right_s": 0.0, "veto_wrong_s": 5.0}
    # KB's second turn: KA and KB are both at mic2 by then, and the voice picks KB
    assert h["voice"] == {m: {"right_s": 5.0, "wrong_s": 0.0, "unsure_s": 0.0} for m in ("0.00", "0.05", "0.10")}
    # KA's first turn without itself: nobody is known at mic1; the classmate at mic3 is not judged; one clip had no clear mic
    assert (h["nobody_s"], h["elsewhere_s"], h["low_lead_s"], h["children"], h["clips"]) == (5.0, 5.0, 2.0, 2, 3)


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
    results = [dict(clip(12, 20, "mic1"), vecs=two([1, 0])), dict(clip(52, 60, "mic1"), vecs=two([0, 1])),
               clip(200, 200.8, "mic1"), clip(210, 210.4, "mic1")]
    rest = results[2:]
    got = micfirst.measure(results, rest, act, [(KA, 10.0, 40.0), (KB, 50.0, 80.0)], [], NO_BOARD,
                           tracks={"mic1": x}, embedders={"ecapa": TwoBand()}, teacher_spans=[(100.0, 110.0), (120.0, 121.0)],
                           shown="ecapa")
    assert got["short_clips_embedded"] == 1                    # the 0.8 s clip; 0.4 s is under short_embed_s
    s = got["shown"]
    assert s["teacher_anchor"] is True
    assert s["choose"] == {"named_s": 0.8, "teacher_s": 0.0, "unsure_s": 0.0, "none_s": 0.4}
    assert results[2]["vecs"] == {}                            # the engine's own rows are not touched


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

    api = RollCallApi()
    assert nightly.process_one(api, TM.ROW, TM.LineModel(), TM.STEP0, keep_local=False) == "saved"
    body = api.saved[0]["p_body"]
    got = body["mics"]["enrol"]["mic_first"]
    # KA's read and talk parts are one unit, heard at mic1; KA is the only child the lesson knows at any mic
    assert got["turns"] == {"all": 2, "bound": 2, "refused": {}, "at_passed_mics": 0}, got
    assert got["children"]["bound"] == 1 and got["passed_mics"] == 0, got
    # KA speaks again at 262-280 s at mic1: the mic names it, with no stored print at all; KB (mic3) and KC (mic4)
    # are nobody's, never KA's
    r = got["reach"]
    assert 10.0 <= r["one_s"] <= 19.0 and r["choose_s"] + r["nobody_s"] >= 15.0 and r["low_lead_s"] == 0.0, r
    s = got["shown"]
    # the board's children at mic3 and mic4 have no turn, so no voice of this lesson: nothing is chosen for them
    assert s["would_name_s"] == r["one_s"] and s["choose"]["named_s"] == 0.0, s
    assert s["today"]["new_s"] + s["today"]["same_s"] + s["today"]["other_s"] == s["would_name_s"], s
    assert s["held_out"]["clips"] == 0                         # one unit: nothing to hold out
    text = json.dumps(body["mics"])
    assert KA not in json.dumps(got) and not FORBIDDEN.search(text)
    assert "same_lesson" in body["mics"]["enrol"]              # the other shadow is untouched
