"""rollcall.py (voice roll call, 30 Nov 2026): each child reads and talks at their own Lark mic; each part runs to the
next mark (the teacher's voice never cuts it), read and talk stay separate samples, every part's outcome is reported
with its reason and numbers, and a teacher's confirmation teaches a voiceprint (a clean roll call teaching by itself,
10 Dec 2026: test_roll_call_teach.py). Synthetic audio only."""
from __future__ import annotations

import numpy as np

import enrol
import nightly
import rollcall
import segments as S
import voice
import voice_admin
import voiceprints
from lark_room import classroom
from test_multimic import BANDS, KA, KB, KC, BandEmbedder, codec  # noqa: F401  (codec: the sealing stand-in)

EMB = {"ecapa": BandEmbedder()}


def lesson(kids, teacher=((0, 10),), seconds=200):
    tracks, _ = classroom(seconds, list(teacher), kids, bands=BANDS)
    return tracks, S.activity(tracks, use_silero=False)


def mark(t, kind="student", ids=(), part=None):
    return {"t_s": t, "kind": kind, "student_ids": list(ids), "part": part}


# ------------------------------------------------------------------ marks -> turns
def test_a_part_runs_to_the_next_mark_and_the_teacher_never_cuts_it():
    marks = [mark(20, ids=[KA], part="read"), mark(55, ids=[KA], part="talk"), mark(110, "stop")]
    assert rollcall.turns_from_marks(marks, 200) == [(KA, 20.5, 55.0, "read"), (KA, 55.5, 110.0, "talk")]


def test_a_forgotten_done_ends_at_the_longest_part():
    t = rollcall.turns_from_marks([mark(10, ids=[KA], part="talk")], 1000)
    assert t == [(KA, 10.5, 10.5 + rollcall.SETTINGS["max_part_s"], "talk")]


def test_roll_call_marks_start_no_ordinary_turn_but_end_the_one_before():
    marks = [mark(5, ids=[KB]), mark(20, ids=[KA], part="read"), mark(60, "stop")]
    plain, rc = rollcall.split_marks(marks)
    assert [m["kind"] for m in plain] == ["student", "roll_call", "stop"] and len(rc) == 1
    turns = voice.tap_turns(plain, 200)
    assert [(sid, a, b) for sid, a, b in turns] == [(KB, 5.5, 20.0)]          # KB's tap ends at the roll call
    assert rollcall.turns_from_marks(rc + [m for m in plain if m["kind"] == "stop"], 200) == [(KA, 20.5, 60.0, "read")]


def test_done_ends_a_roll_call_part_as_the_engine_reads_the_marks():
    """SKY 1 5 Dec: the Lark engine passed only the roll-call marks, so a talk part ran past Done to max_part_s."""
    marks = [mark(5, ids=[KB]), mark(20, ids=[KA], part="read"), mark(50, ids=[KA], part="talk"), mark(80, "stop"),
             mark(130, ids=[KB]), mark(400, ids=[KB], part="read"), mark(430, ids=[KC])]
    plain, rc = rollcall.split_marks(marks)
    assert rollcall.turns_ended_by_done(plain, rc, 1000) == [(KA, 20.5, 50.0, "read"), (KA, 50.5, 80.0, "talk"),
                                                              (KB, 400.5, 550.5, "read")]   # an ordinary tap ends none
    assert rollcall.turns_from_marks(rc, 1000)[1] == (KA, 50.5, 200.5, "talk")   # the old call, for the record


def test_ordinary_marks_and_bad_roll_call_marks_are_left_alone():
    plain, rc = rollcall.split_marks([mark(1, ids=[KA, KB], part="read"), mark(2, "teacher"), mark(3, ids=[KA])])
    assert rc == [] and [m["kind"] for m in plain] == ["student", "teacher", "student"]


# ------------------------------------------------------------------ parts -> one group per child
def test_read_and_talk_become_one_group_with_one_sample_per_part():
    tracks, act = lesson({KA: ("mic2", [(20, 50), (52, 95)], 21)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 20.0, 51.0, "read"), (KA, 51.5, 96.0, "talk")], EMB)
    assert len(groups) == 1
    g = groups[0]
    assert g["suggested"] == KA and g["roll_call"] is True and g["enrol"]["mics"] == ["mic2"] and g["seconds"] >= 25
    assert [p["part"] for p in g["parts"]] == ["read", "talk"] and all(p["seconds"] > 10 for p in g["parts"])
    assert all(abs(np.linalg.norm(p["vecs"]["ecapa"]) - 1) < 1e-6 for p in g["parts"])
    assert [(r["part"], r["outcome"], r["mic"]) for r in rows] == [("read", "group", "mic2"), ("talk", "group", "mic2")]
    named = rollcall.name_rows(rows)
    g["key"] = "G4"                                           # multimic.merge_groups numbers it later
    named = rollcall.name_rows(rows)
    assert [r["group"] for r in named] == ["G4", "G4"] and all("_g" not in r for r in named)


def test_the_teacher_asking_a_question_mid_part_does_not_cut_it():
    tracks, act = lesson({KA: ("mic1", [(20, 45), (52, 90)], 22)}, teacher=[(46, 51)])
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 92.0, "talk")], EMB)
    assert groups and rows[0]["outcome"] == "group" and groups[0]["seconds"] >= 25
    assert min(t for t, _ in groups[0]["spans"]) < 46 and max(e for _, e in groups[0]["spans"]) > 51  # both sides of it
    F = S.FRAME_S
    for t, e in groups[0]["spans"]:
        assert act["teacher"][int(t / F): int(e / F)].mean() < 0.05                  # the question itself left out


def test_a_child_next_to_the_teacher_is_no_mic_heard_with_its_numbers():
    from lark_room import DB, gated
    from lark_synth import voice as synth
    tracks, _ = classroom(120, [(2, 18), (90, 110)], {}, bands=BANDS)
    v = gated(synth(120, S.SR, 31, f0=300), [(25, 85)])
    tracks["teacher"] += DB(-6) * v
    tracks["room"] += DB(-12) * v
    for m in ("mic1", "mic2", "mic3", "mic4"):
        tracks[m] += DB(-22) * v
    act = S.activity(tracks, use_silero=False)
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 24.0, 86.0, "read")], EMB)
    assert not groups and rows[0]["reason"] == "no_mic_heard" and rows[0]["outcome"] == "refused"
    assert rows[0]["heard_s"] < 3.0 and rows[0]["seconds"] == 62.0


def test_too_little_speech_counts_both_parts_together():
    tracks, act = lesson({KA: ("mic3", [(20, 28), (40, 48)], 23)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 30.0, "read"), (KA, 39.0, 50.0, "talk")], EMB)
    assert not groups and [r["reason"] for r in rows] == ["too_little_speech", "too_little_speech"]
    assert all(r["clean_s"] and r["clean_s"] < 10 for r in rows)
    tracks, act = lesson({KA: ("mic3", [(20, 50), (55, 85)], 23)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 52.0, "read"), (KA, 54.0, 87.0, "talk")], EMB)
    assert all(r["clean_s"] < rollcall.SETTINGS["min_speech_s"] for r in rows)       # neither part alone ...
    assert len(groups) == 1 and len(groups[0]["parts"]) == 2                          # ... both together


def test_two_voices_at_the_childs_mic_is_not_one_voice(monkeypatch):
    monkeypatch.setitem(enrol.SETTINGS, "one_voice_min", 0.8)
    tracks, act = lesson({KA: ("mic3", [(20, 50)], 24), KC: ("mic3", [(50, 80)], 25)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 82.0, "talk")], EMB)
    assert not groups and rows[0]["reason"] == "not_one_voice"


def test_two_children_at_two_mics_is_mic_unclear():
    tracks, act = lesson({KA: ("mic1", [(20, 50)], 21), KB: ("mic3", [(50, 80)], 27)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 82.0, "read")], EMB)
    assert not groups and rows[0]["reason"] == "mic_unclear" and rows[0]["share"] < 0.6


def test_a_mic_without_audio_is_said_so():
    tracks, act = lesson({KA: ("mic2", [(20, 80)], 21)})
    del tracks["mic2"]
    _, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 82.0, "read")], EMB)
    assert rows[0]["reason"] == "no_audio"


def test_a_voice_clearly_like_another_childs_print_is_flagged_never_renamed():
    tracks, act = lesson({KB: ("mic2", [(20, 90)], 26)})
    # KB's own print, made from KB's voice; the teacher tapped KA by mistake
    x = tracks["mic2"][int(30 * S.SR): int(60 * S.SR)]
    prints = {"ecapa": {KB: [BandEmbedder().embed(x)], KA: [BandEmbedder().embed(tracks["mic2"][int(95 * S.SR): int(99 * S.SR)])]}}
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 92.0, "read")], EMB, prints)
    assert groups[0]["suggested"] == KA and groups[0]["sounds_like"] == KB and rows[0]["sounds_like"] == KB
    groups, rows = rollcall.enrol_parts(act, tracks, [(KB, 19.0, 92.0, "read")], EMB, prints)
    assert "sounds_like" not in groups[0]                                            # the right child: no warning


def test_rows_carry_ids_codes_and_numbers_only():
    tracks, act = lesson({KA: ("mic2", [(20, 90)], 21)})
    _, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 92.0, "read")], EMB)
    import json
    text = json.dumps(rollcall.name_rows(rows))
    assert not any(k in text for k in ('"vec', '"vecs"', '"embedding', '"guesses"', '"blind"', '"models"', "student_id"))


# ------------------------------------------------------------------ the teacher confirms -> one dated sample per part
def test_a_confirmed_roll_call_teaches_one_sample_per_part_with_its_date(pilot_root):
    tracks, act = lesson({KA: ("mic2", [(20, 50), (52, 95)], 21)})
    groups, _ = rollcall.enrol_parts(act, tracks, [(KA, 20.0, 51.0, "read"), (KA, 51.5, 96.0, "talk")], EMB)
    g = groups[0]
    g["key"] = "G1"
    voiceprints.save_pending("rec-1", "2026-12-01", {"G1": (g["vec"], g["seconds"], {"vecs": g["vecs"], "parts": g["parts"],
                                                                                      "shown": True})}, "ecapa")

    class Api:
        def __init__(self):
            self.calls = []

        def rpc(self, name, args=None):
            self.calls.append(name)
            if name == "lesson_monitor_voice_answers":
                return [{"recording_id": "rec-1", "group_key": "G1", "answer": "child", "student_id": KA,
                         "may_learn": True, "suggested_student": KA, "suggested_score": 0.9}]
            return None

    assert voiceprints.load(KA) is None                     # nothing learned from the roll call by itself
    assert nightly.learn_from_answers(Api(), {"allowed": {KA}}) == 1
    vp = voiceprints.load(KA)
    assert [(x["c"], x["d"], x["src"], x["g"]) for x in vp.samples] == [("read", "2026-12-01", "answer", "G1"),
                                                                       ("talk", "2026-12-01", "answer", "G1")]
    row = voice_admin.enrolment_row(KA, vp)
    assert row["lessons"] == 1 and row["newest"] == "2026-12-01" and row["roll_call_s"] == round(g["seconds"], 1)
    # the teacher changes the answer: both parts come back out
    assert voiceprints.remove_tag("rec-1", "G1") == 2


def test_a_child_without_consent_learns_nothing(pilot_root):
    tracks, act = lesson({KA: ("mic2", [(20, 90)], 21)})
    groups, _ = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 92.0, "talk")], EMB)
    g = groups[0]
    voiceprints.save_pending("rec-2", "2026-12-01", {"G1": (g["vec"], g["seconds"], {"vecs": g["vecs"], "parts": g["parts"]})}, "ecapa")

    class Api:
        def rpc(self, name, args=None):
            if name == "lesson_monitor_voice_answers":
                return [{"recording_id": "rec-2", "group_key": "G1", "answer": "child", "student_id": KA, "may_learn": True}]
            return None

    assert nightly.learn_from_answers(Api(), {"allowed": set()}) == 0 and voiceprints.load(KA) is None


def test_an_ordinary_group_still_teaches_its_one_vector(pilot_root):
    v = voice.unit(np.arange(1.0, 9.0))
    voiceprints.save_pending("rec-3", "2026-12-02", {"G2": (v, 12.0, {"vecs": {"ecapa": v}})}, "ecapa")
    samples = voiceprints.group_samples(voiceprints.load_pending("rec-3")["groups"]["G2"])
    assert list(samples) == ["ecapa"] and len(samples["ecapa"]) == 1 and samples["ecapa"][0][1:] == (12.0, None)


# ------------------------------------------------------------------ one Lark lesson with a roll call, end to end
def test_a_lark_lesson_with_a_roll_call_end_to_end(pilot_root, monkeypatch):
    """The whole nightly path: the roll call's marks -> one voice group for the child with two parts -> the report's
    mics.enrol.roll_call -> the sealed pending file keeps a vector per part -> the teacher confirms -> two samples."""
    import json

    import test_multimic as TM
    import attribute
    import align
    import segments
    monkeypatch.setattr(TM, "KIDS", {KA: ("mic1", [(150, 188), (192, 245)], 11), KB: ("mic3", [(65, 80)], 12),
                                     KC: ("mic4", [(118, 134)], 13)})
    monkeypatch.setattr(segments, "silero_path", lambda: None)
    monkeypatch.setitem(align.SETTINGS, "hop_s", 30.0)
    monkeypatch.setitem(attribute.SETTINGS, "blind_fraction", 0.0)
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA, KB, KC}, "embedder": BandEmbedder()})
    monkeypatch.setattr(nightly, "REMOTE", None)

    class RollCallApi(TM.LarkApi):
        def select(self, table, query):
            if table == "lesson_speaker_marks":
                assert "roll_call_part" in query["select"]
                return [{"kind": "student", "student_ids": [KA], "offset_ms": 149000, "roll_call_part": "read"},
                        {"kind": "student", "student_ids": [KA], "offset_ms": 190000, "roll_call_part": "talk"},
                        {"kind": "stop", "student_ids": [], "offset_ms": 247000, "roll_call_part": None}]
            return super().select(table, query)

    api = RollCallApi()
    assert nightly.process_one(api, TM.ROW, TM.LineModel(), TM.STEP0, keep_local=False) == "saved"
    body = api.saved[0]["p_body"]
    rc = body["mics"]["enrol"]["roll_call"]
    assert [(r["child"], r["part"], r["outcome"], r["mic"]) for r in rc] == [(KA, "read", "group", "mic1"),
                                                                           (KA, "talk", "group", "mic1")], rc
    key = rc[0]["group"]
    assert rc[1]["group"] == key and body["mics"]["enrol"]["turns"] == 0        # no ordinary tap made of the roll call
    g = {x["key"]: x for x in body["voice"]["groups"]}[key]
    assert g["suggested"] == KA and g["enrol"] is True
    assert "student_id" not in json.dumps(body) and '"vecs"' not in json.dumps(body)
    pend = voiceprints.load_pending(TM.REC)["groups"][key]
    assert [p["c"] for p in pend["parts"]] == ["read", "talk"]
    before = len(voiceprints.load(KA).samples) if voiceprints.load(KA) else 0

    class Answers:
        def rpc(self, name, args=None):
            if name == "lesson_monitor_voice_answers":
                return [{"recording_id": TM.REC, "group_key": key, "answer": "child", "student_id": KA, "may_learn": True}]
            return None

    assert nightly.learn_from_answers(Answers(), {"allowed": {KA}}) == 1
    new = [x for x in voiceprints.load(KA).samples if x.get("rid") == TM.REC]
    assert len(voiceprints.load(KA).samples) == before + 2
    assert [(x["c"], x["d"]) for x in new] == [("read", TM.ROW["session_date"]), ("talk", TM.ROW["session_date"])]


# ------------------------------------------------------------------ where a refused part was lost (10 Dec 2026)
def test_a_part_read_at_a_mic_that_never_reached_the_lesson_says_so_in_numbers():
    """Mars, 9 Dec 2026: two children read at the students' mic, whose track was never uploaded. The room heard
    them; every Lark mic in the report had sound and heard no speech."""
    from lark_room import DB, gated
    from lark_synth import voice as synth
    tracks, _ = classroom(120, [(2, 18)], {}, bands=BANDS)
    tracks["room"] += DB(-8) * gated(synth(120, S.SR, 31, f0=300), [(25, 85)])   # in the room, at no Lark mic
    act = S.activity(tracks, use_silero=False)
    _, rows = rollcall.enrol_parts(act, tracks, [(KA, 24.0, 86.0, "read")], EMB)
    r = rows[0]
    assert r["reason"] == "no_mic_heard"
    assert r["mics_live"] == 1.0 and r["mic_speech_s"] < 3.0 and r["room_speech_s"] > 25.0


def test_a_part_before_the_transmitters_files_begin_says_so_in_numbers():
    """Jupiter, 3 Dec 2026: the roll call was read 20 minutes before the first Lark file of the lesson begins."""
    tracks, _ = classroom(200, [(2, 10)], {KA: ("mic2", [(20, 80)], 21)}, bands=BANDS)
    cut = 100 * S.SR
    for m in ("mic1", "mic2", "mic3", "mic4"):
        tracks[m][:cut] = 0.0                                  # no file there: align.apply writes zeros
    act = S.activity(tracks, use_silero=False)
    _, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 82.0, "read")], EMB)
    r = rows[0]
    assert r["reason"] == "no_mic_heard" and r["mics_live"] == 0.0 and r["mic_speech_s"] == 0.0
    assert r["room_speech_s"] > 25.0


def test_a_part_that_lands_carries_the_same_numbers():
    tracks, act = lesson({KA: ("mic2", [(20, 90)], 21)})
    _, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 92.0, "read")], EMB)
    r = rows[0]
    assert r["outcome"] == "group" and r["mics_live"] == 1.0 and r["mic_speech_s"] > 30.0 and r["room_speech_s"] > 30.0


def test_an_activity_without_levels_adds_nothing():
    assert rollcall.part_evidence({"child": {"mic1": np.zeros(10, dtype=bool)}}, 0.0, 0.2) == {}
    assert rollcall.part_evidence({}, 0.0, 5.0) == {}


def test_a_part_says_where_its_speech_was_lost():
    F = S.FRAME_S
    n = int(round(10 / F))
    k = n // 10                                             # one second of frames
    child = {m: np.zeros(n, bool) for m in ("mic1", "mic2")}
    db = {m: np.full(n, -60.0) for m in child}
    child["mic1"][: 6 * k] = True                           # 0-4 s clearly mic1, 4-6 s as loud at both mics
    db["mic1"][: 6 * k] = -20.0
    db["mic2"][4 * k: 6 * k] = -21.0
    child["mic2"][6 * k: 7 * k] = True                      # 6-7 s a classmate at mic2
    db["mic2"][6 * k: 7 * k] = -20.0
    teacher = np.zeros(n, bool)
    teacher[:k] = True                                      # the teacher speaks over the first second
    act = {"child": child, "db": db, "teacher": teacher}
    got = rollcall.speech_loss(act, "mic1", 0.0, 10.0)
    assert np.allclose([got["own_s"], got["even_s"], got["mate_s"]], [3.0, 2.0, 1.0], atol=0.1)
    heard = enrol.turn_mic_detail(act, 0.0, 10.0)["heard_s"]
    assert abs(sum(got.values()) - heard) <= 0.2
    assert rollcall.speech_loss(act, "mic9", 0.0, 10.0) == {} and rollcall.speech_loss(act, "mic1", 50.0, 60.0) == {}
