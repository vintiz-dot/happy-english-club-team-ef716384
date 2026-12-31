"""enrol.py: a tapped child's 2-3 minutes at their Lark mic become ONE pre-labelled voice group, never voiceprints by
themselves; turns that are too short, on no clear mic, or two voices are refused with a reason. Synthetic audio only."""
from __future__ import annotations

import numpy as np
import pytest

import enrol
import segments as S
from lark_room import classroom
from test_multimic import BANDS, KA, KB, KC, BandEmbedder


def lesson(kids, teacher=((0, 10),), seconds=200):
    tracks, _ = classroom(seconds, list(teacher), kids, bands=BANDS)
    return tracks, S.activity(tracks, use_silero=False)


def test_one_child_becomes_one_suggested_group():
    tracks, act = lesson({KA: ("mic2", [(20, 80)], 21)})
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, 19.0, 82.0)], {"ecapa": BandEmbedder()})
    assert not refused and len(groups) == 1
    g = groups[0]
    assert g["suggested"] == KA and g["enrol"]["mics"] == ["mic2"] and g["seconds"] >= 20
    assert g["blind"] is False and g["segments"] == [] and g["vec"] is not None
    assert all(19.0 <= t < e <= 82.0 for t, e in g["spans"])


def test_teacher_speech_inside_the_turn_is_left_out():
    tracks, act = lesson({KA: ("mic1", [(20, 90)], 22)}, teacher=[(40, 50)])
    groups, _ = enrol.enrol_groups(act, tracks, [(KA, 19.0, 92.0)], {"ecapa": BandEmbedder()})
    F = S.FRAME_S
    for t, e in groups[0]["spans"]:
        assert act["teacher"][int(t / F): int(e / F)].mean() < 0.05


def test_too_short_is_refused():
    tracks, act = lesson({KA: ("mic1", [(20, 30)], 23)})
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, 19.0, 31.0)], {"ecapa": BandEmbedder()})
    assert not groups and refused[0]["reason"] == "too_little_speech" and refused[0]["child"] == KA


def test_no_mic_heard_is_refused_with_its_numbers():
    tracks, act = lesson({})
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, 20.0, 80.0)], {"ecapa": BandEmbedder()})
    assert not groups and refused[0]["reason"] == "no_mic_heard" and refused[0]["heard_s"] < 3.0


def test_a_child_next_to_the_teacher_is_no_mic_heard():
    """Sun Class 29 Nov: the voice cards were read next to the teacher; to the mics that is the teacher's voice."""
    from lark_room import DB, gated
    from lark_synth import voice as synth
    tracks, _ = classroom(120, [(2, 18), (90, 110)], {}, bands=BANDS)        # the teacher's own speech sets the bleed
    v = gated(synth(120, S.SR, 31, f0=300), [(25, 85)])
    tracks["teacher"] += DB(-6) * v                                          # the child half a metre from the lapel
    tracks["room"] += DB(-12) * v
    for m in ("mic1", "mic2", "mic3", "mic4"):
        tracks[m] += DB(-22) * v                                             # and as far from every mic as the teacher
    act = S.activity(tracks, use_silero=False)
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, 24.0, 86.0)], {"ecapa": BandEmbedder()})
    assert not groups and refused[0]["reason"] == "no_mic_heard" and refused[0]["teacher_s"] > 20


def child_between_two_mics(near_db: float):
    """KA sits between mic 2 and mic 3: heard at 0 dB on mic 2 and near_db on mic 3 (a real table, not the synthetic
    room's 12 dB per seat), 20-80 s; the teacher talks 2-18 s so the lapel's bleed is measured."""
    from lark_room import DB, gated
    from lark_synth import voice as synth
    tracks, _ = classroom(120, [(2, 18)], {}, bands=BANDS)
    v = gated(synth(120, S.SR, 21, f0=301, band=BANDS[KA]), [(20, 80)])
    for m, g in (("mic1", -14.0), ("mic2", 0.0), ("mic3", near_db), ("mic4", -18.0)):
        tracks[m] += DB(g) * v
    tracks["teacher"] += DB(-26) * v
    tracks["room"] += DB(-14) * v
    return tracks, S.activity(tracks, use_silero=False)


def test_a_child_between_two_mics_is_taken_on_the_nearer_one():
    """The old rule chose the mic by excess over its own floor and measured the lead in raw level: mic 3, whose floor is
    quieter, won on excess and then trailed mic 2 by 4 dB, a NEGATIVE lead, so the turn was refused as mic_unclear
    (checked on the VM, 30 Nov 2026). Frame by frame, mic 2 wins every led frame."""
    tracks, act = child_between_two_mics(-4.0)
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, 19.0, 82.0)], {"ecapa": BandEmbedder()})
    assert not refused and groups[0]["enrol"]["mics"] == ["mic2"]
    d = enrol.turn_mic_detail(act, 19.0, 82.0)
    assert d["share"] == 1.0 and d["lead_db"] >= 3.0


def test_a_classmate_at_another_mic_is_left_out_of_the_windows():
    tracks, act = lesson({KA: ("mic2", [(20, 80)], 21), KB: ("mic4", [(84, 98)], 27)})
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, 19.0, 100.0)], {"ecapa": BandEmbedder()})
    assert not refused and len(groups) == 1 and groups[0]["enrol"]["mics"] == ["mic2"]
    assert all(19.0 <= t < e <= 81.0 for t, e in groups[0]["spans"])         # none of KB's speech
    d = enrol.turn_mic_detail(act, 19.0, 100.0)
    assert d["mic"] == "mic2" and 0.6 <= d["share"] < 1.0 and d["lead_db"] >= 3.0


def test_two_children_at_two_mics_is_mic_unclear():
    tracks, act = lesson({KA: ("mic1", [(20, 50)], 21), KB: ("mic3", [(50, 80)], 27)})
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, 19.0, 82.0)], {"ecapa": BandEmbedder()})
    assert not groups and refused[0]["reason"] == "mic_unclear" and 0.4 <= refused[0]["share"] < 0.6


def test_two_voices_in_one_turn_is_refused():
    """The tapped child and a classmate at the same mic take turns: not one voice."""
    tracks, act = lesson({KA: ("mic3", [(20, 50)], 24), KC: ("mic3", [(50, 80)], 25)})
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, 19.0, 82.0)], {"ecapa": BandEmbedder()},
                                         dict(enrol.SETTINGS, one_voice_min=0.8))
    assert not groups and refused[0]["reason"] == "not_one_voice"


def test_taps_become_turns_ended_by_the_teacher():
    tracks, act = lesson({KA: ("mic1", [(20, 60)], 26)}, teacher=[(70, 90)])
    marks = [{"kind": "student", "student_ids": [KA], "t_s": 19.0}]
    turns = enrol.tap_turns_from_marks(marks, 200, act)
    assert len(turns) == 1 and turns[0][0] == KA and 69 <= turns[0][2] <= 76  # the teacher's voice ends the turn (after a pause between phrases at most)


def test_activity_cards_have_all_three_parts():
    for level, c in enrol.ACTIVITY_CARDS.items():
        assert len(c["read"]) == 3 and len(c["ask"]) >= 3 and c["tell"], level


@pytest.mark.parametrize("a, b, kept", [(150.0, 215.0, 1), (205.0, 215.0, 0)])
def test_a_mark_past_the_end_of_the_audio_never_stops_the_voice_part(a, b, kept):
    """31 Dec 2026: a turn running past the last frame raised in frame_leader, and the report lost its voices."""
    import rollcall
    tracks, act = lesson({KA: ("mic2", [(20, 80), (150, 199)], 21)})
    emb = {"ecapa": BandEmbedder()}
    groups, refused = enrol.enrol_groups(act, tracks, [(KA, a, b)], emb)
    assert len(groups) == kept and len(refused) == 1 - kept
    for part in ((KA, a, b, "read"), (KA, a, b, "script", "junior-01")):
        groups, rows = rollcall.enrol_parts(act, tracks, [part], emb)
        assert len(groups) == kept and len(rows) == 1
        assert all(e <= 200.0 for g in groups for _, e in g["spans"])
