"""anchors.py (10 Dec 2026): in shadow, how much of a lesson's child speech its own roll calls and readings could name.
Numbers only; nothing is named. Synthetic vectors and synthetic audio only."""
from __future__ import annotations

import json

import numpy as np

import anchors
import multimic
import nightly
import voice
from test_daily_reading import e, unit
from test_multimic import KA, KB, KC, BandEmbedder, codec  # noqa: F401  (codec: the sealing stand-in)

THR = voice.threshold_for("ecapa")


def group(child, k, kind="roll_call", parts=(("read", 14.0), ("talk", 17.0))):
    return {"suggested": child, "kind": kind,
            "parts": [{"part": p, "seconds": s, "vecs": {"ecapa": e(k, 0.02, i + 1)}} for i, (p, s) in enumerate(parts)]}


def seg(a, b, v, named=None, seated=()):
    return {"a": float(a), "e": float(b), "vecs": {"ecapa": v} if v is not None else {}, "named": named,
            "tier": "class" if named else None, "seated": list(seated)}


GROUPS = [group(KA, 1), group(KB, 4)]


def test_anchors_are_one_vector_per_part_of_roll_calls_and_readings_only():
    gs = GROUPS + [group(KC, 6, kind="reading", parts=(("script", 9.0),)), group(KC, 6, kind="reading", parts=(("script", 10.0),)),
                   group("someone", 2, kind="enrol"), {"suggested": None, "kind": "roll_call", "parts": []},
                   group(KA, 1, parts=(("talk", 3.0),))]                                  # under 4 s: not an anchor
    got = anchors.lesson_anchors(gs, "ecapa")
    assert {c: sorted(p) for c, p in got.items()} == {KA: ["read", "talk"], KB: ["read", "talk"], KC: ["script", "script+"]}
    assert all(abs(np.linalg.norm(v) - 1) < 1e-6 for p in got.values() for v in p.values())


def test_the_seconds_the_anchors_would_name_are_split_by_what_the_prints_did():
    a = anchors.lesson_anchors(GROUPS, "ecapa")
    rest = [seg(0, 4, e(1, 0.02, 9)),                               # KA's voice, no print named it: new
            seg(10, 13, e(1, 0.02, 8), named=KA),                   # both name KA
            seg(20, 22, e(4, 0.02, 7), named=KA),                   # the prints said KA, the anchors say KB
            seg(30, 35, e(6)),                                      # a child with no anchor: nobody
            seg(40, 41, e(1)),                                      # under 1.2 s: a voice never names it
            seg(50, 56, None),                                      # no vector (too short to embed)
            seg(60, 66, unit(e(1) + e(4)))]                         # between the two: unsure
    got = anchors.shadow(rest, a, "ecapa", THR)
    assert got == {"clips": 5, "speech_s": 20.0, "print_s": 5.0, "anchor_s": 9.0, "new_s": 4.0, "agree_s": 3.0,
                   "disagree_s": 2.0, "seat_agree_s": 0.0, "seat_other_s": 0.0}


def test_the_board_checks_the_anchors_without_any_voice():
    a = anchors.lesson_anchors(GROUPS, "ecapa")
    rest = [seg(0, 4, e(1, 0.02, 9), seated=[KA]), seg(10, 13, e(4, 0.02, 8), seated=[KA, KC]), seg(20, 25, e(4, 0.02, 7))]
    got = anchors.shadow(rest, a, "ecapa", THR)
    assert (got["anchor_s"], got["seat_agree_s"], got["seat_other_s"]) == (12.0, 4.0, 3.0)


def test_held_out_scores_a_childs_talk_with_only_their_read_part():
    a = anchors.lesson_anchors(GROUPS, "ecapa")
    turns = [(KA, 100.0, 130.0, "read"), (KA, 131.0, 170.0, "talk"), (KB, 200.0, 230.0, "read"), (KB, 231.0, 260.0, "talk"),
             (KC, 300.0, 330.0, "script", "junior-01")]             # KC has no anchor at all
    results = [seg(135, 139, e(1, 0.02, 3)),                        # KA talking, like KA's read part: right
               seg(140, 143, e(4, 0.02, 4)),                        # in KA's talk turn, but KB's voice: wrong
               seg(150, 152, unit(e(1) + e(4))),                    # unsure
               seg(205, 210, e(4, 0.02, 5)),                        # KB reading, scored with KB's talk part: right
               seg(305, 310, e(6)),                                 # KC's turn: nothing to hold out
               seg(500, 510, e(1))]                                 # outside every turn
    got = anchors.held_out(results, turns, a, "ecapa", THR)
    assert got == {"children": 2, "clips": 4, "right_s": 9.0, "wrong_s": 3.0, "unsure_s": 2.0}


def test_a_child_with_one_part_has_nothing_to_hold_out_and_is_never_scored_with_that_part():
    a = anchors.lesson_anchors([group(KA, 1, kind="reading", parts=(("script", 12.0),))], "ecapa")
    got = anchors.held_out([seg(105, 110, e(1))], [(KA, 100.0, 130.0, "script", "junior-01")], a, "ecapa", THR)
    assert got == {"children": 0, "clips": 0, "right_s": 0.0, "wrong_s": 0.0, "unsure_s": 0.0}


def test_no_roll_call_no_numbers_and_the_numbers_carry_no_child_and_no_vector():
    assert anchors.measure([], [], [group("x", 1, kind="enrol")], [], "ecapa", THR) is None
    got = anchors.measure([seg(135, 139, e(1))], [seg(0, 4, e(1))], GROUPS, [(KA, 131.0, 170.0, "talk")], "ecapa", THR)
    assert got["children"] == 2 and got["parts"] == 4 and got["new_s"] == 4.0 and got["held_out"]["right_s"] == 4.0
    text = json.dumps(got)
    assert KA not in text and KB not in text and "vec" not in text and "[" not in text


def test_a_problem_in_the_measurement_never_stops_the_lesson(monkeypatch):
    lines = []
    monkeypatch.setattr(anchors, "measure", lambda *a, **k: 1 / 0)
    assert multimic.same_lesson_shadow([], [], GROUPS, [], "rec-1", lines.append) is None
    assert lines == ["rec-1 lark: same-lesson shadow left out: error_zerodivisionerror"]


# ------------------------------------------------------------------ one Lark lesson with a roll call, end to end
def test_a_lark_lesson_reports_what_its_roll_call_could_name(pilot_root, monkeypatch):
    import align
    import attribute
    import segments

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
    same = body["mics"]["enrol"]["same_lesson"]
    assert same["children"] == 1 and same["parts"] == 2, same
    # KA speaks again at 262-280 s, after the roll call: with no stored print at all, the roll call names it
    assert same["print_s"] == 0.0 and same["new_s"] >= 10.0 and same["anchor_s"] == same["new_s"], same
    # KB and KC (no roll call) are never taken for KA: what the anchors name is no more than KA's own speech
    assert same["anchor_s"] <= 19.0 and same["speech_s"] >= same["anchor_s"] + 10.0, same
    # and with the truth known: KA's talk against the read part, and the read against the talk
    h = same["held_out"]
    assert h["children"] == 1 and h["right_s"] >= 40.0 and h["wrong_s"] == 0.0, h
    text = json.dumps(body["mics"]["enrol"]["same_lesson"])
    assert KA not in text and "vec" not in text
    assert "student_id" not in json.dumps(body) and '"vecs"' not in json.dumps(body)
