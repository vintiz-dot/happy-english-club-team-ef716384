"""A clean voice roll call teaches the child's voice at once (owner, 10 Dec 2026: "Yes, when the roll call is clean").
autoteach.decide_roll_call (the checks), multimic.roll_call_decisions (the prints and the lesson's other roll calls),
nightly.auto_teach (the database names it, the samples carry src "roll", the teacher's undo takes them back out), a
lesson made again, and a failed voice step that says so in the report. Synthetic audio only."""
from __future__ import annotations

import json

import numpy as np
import pytest

import autoteach
import multimic
import nightly
import voice
import voiceprints
from test_daily_reading import AutoApi, e, reading_group, unit
from test_multimic import KA, KB, KC, BandEmbedder, codec  # noqa: F401  (codec: the sealing stand-in)

THR = voice.threshold_for("ecapa")
ROW = {"recording_id": "rec-roll", "session_date": "2026-12-10"}


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    monkeypatch.setattr(nightly, "_MISSING_LOGGED", set())


def roll_call(child=KA, v=None, key="G2", mics=("mic2",), seconds=31.0, one=0.9, at=(20.0, 50.0), **kw):
    """A roll-call group as rollcall._part_group leaves it: read + talk at one mic."""
    v = e(1, 0.03, 1) if v is None else v
    g = {"key": key, "kind": "roll_call", "roll_call": True, "suggested": child, "score": one, "seconds": seconds,
         "vec": v, "vecs": {"ecapa": v}, "lines": [], "blind": False, "guesses": {},
         "enrol": {"mics": list(mics), "windows": 9, "one_voice": one, "roll_call": True},
         "spans": [at, (at[1] + 2.0, at[1] + 20.0)],
         "parts": [{"part": "read", "seconds": 14.0, "vecs": {"ecapa": v}},
                   {"part": "talk", "seconds": round(seconds - 14.0, 1), "vecs": {"ecapa": v}}]}
    g.update(kw)
    return g


def decide(g=None, **kw):
    args = dict(shown="ecapa", threshold=THR)
    args.update(kw)
    own, others, peers = args.pop("own", []), args.pop("others", {}), args.pop("peers", {})
    return autoteach.decide_roll_call(g or roll_call(), KA, own, others, peers, **args)


# ------------------------------------------------------------------ the decision
def test_a_clean_roll_call_teaches_with_no_print_anywhere():
    d = decide()
    assert d["teach"] and d["eligible"] and d["why"] is None
    det = d["detail"]
    assert det["mic"] == "mic2" and det["clean_s"] == 31.0 and det["one_voice"] == 0.9 and det["calibration"] == "roll_call"
    assert set(autoteach.clean_detail(det)) <= set(autoteach.DETAIL_KEYS)


def test_a_clean_roll_call_teaches_beside_other_childrens_prints_and_roll_calls():
    d = decide(own=[e(1, 0.03, s) for s in range(3)], own_s=36.0, others={KB: [e(4)], KC: [e(6)]},
               peers={KB: e(4, 0.03, 2), KC: e(6, 0.03, 3)}, seat_mic="mic2")
    assert d["teach"] and d["detail"]["score"] > THR and d["detail"]["margin"] > 0.15


@pytest.mark.parametrize("g,kw,why", [
    (roll_call(one=0.6), {}, "not_one_voice"),                       # a group needs 0.55; teaching by itself 0.65
    (roll_call(seconds=19.5), {}, "short"),
    (roll_call(mics=("mic1", "mic2")), {}, "mic_unclear"),
    (None, {"seat_mic": "mic3"}, "not_seat_mic"),
    (roll_call(sounds_like=KB), {}, "sounds_like"),
    (None, {"own": [e(5)], "own_s": 12.0}, "weak_match"),            # the child's own samples are another voice
    (None, {"others": {KB: [e(1, 0.03, 7)]}}, "close_to_other"),     # no print of their own, and it is KB's voice
    (None, {"own": [e(1, 0.03, 4)], "own_s": 12.0, "others": {KB: [e(1, 0.03, 7)]}}, "close_to_other"),
    (None, {"peers": {KB: e(1, 0.03, 9)}}, "same_voice"),            # KB's roll call in this lesson is the same voice
    (None, {"breaker_off": True}, "auto_off"),
])
def test_every_doubt_waits_with_its_code(g, kw, why):
    d = decide(g, **kw)
    assert d["why"] == why and not d["teach"] and not d["eligible"]
    assert why in autoteach.WAIT_CODES


def test_a_few_seconds_of_own_samples_are_not_held_against_the_child():
    assert decide(own=[e(5)], own_s=6.0)["teach"]                    # under 8 s known: nothing to compare with yet


def test_the_childs_own_roll_call_is_never_its_own_peer():
    assert decide(peers={KA: e(1, 0.03, 1)})["teach"]


# ------------------------------------------------------------------ with the prints and the lesson's other roll calls
def test_two_children_with_the_same_voice_in_one_lesson_both_wait(pilot_root):
    a, b, c = roll_call(KA, e(1, 0.03, 1), "G1"), roll_call(KB, e(1, 0.03, 2), "G2"), roll_call(KC, e(6, 0.03, 3), "G3")
    assert multimic.roll_call_decisions([a, b, c], "rec-x", {KA, KB, KC}, None) == 3
    assert (a["wait"], b["wait"]) == ("same_voice", "same_voice") and not a["teach"] and not b["teach"]
    assert c["teach"] is True and c["wait"] is None and c["eligible"] is True


def test_a_roll_call_is_held_against_the_childs_earlier_lark_samples_only(pilot_root):
    voiceprints.add(KA, [(e(5), 30.0)], "tap", "old-room", None)                    # room mic: another channel
    g = roll_call()
    multimic.roll_call_decisions([g], "rec-x", {KA}, None)
    assert g["teach"] is True
    voiceprints.add(KA, [(e(5), 12.0, "read")], "roll", "old-lark", "G1", ch="lark")  # an earlier Lark roll call
    g = roll_call()
    multimic.roll_call_decisions([g], "rec-x", {KA}, None)
    assert g["teach"] is False and g["wait"] == "weak_match"
    g = roll_call()
    multimic.roll_call_decisions([g], "old-lark", {KA}, None)                        # the same lesson made again
    assert g["teach"] is True


def test_another_childs_small_print_makes_it_wait_and_consent_decides_who_is_compared(pilot_root):
    voiceprints.add(KB, [(e(1, 0.03, 5), 9.0, "script")], "answer", "kb", "G1", ch="lark")
    g = roll_call()
    multimic.roll_call_decisions([g], "rec-x", {KA, KB}, None)
    assert g["wait"] == "close_to_other" and g["auto_decision"]["detail"]["other"] > THR
    g = roll_call()
    multimic.roll_call_decisions([g], "rec-x", {KA}, None)                           # KB's consent is gone
    assert g["teach"] is True


def test_the_mic_board_seats_the_child_elsewhere(pilot_root):
    import attribute
    seats = attribute.Seats([{"student_id": KA, "mic": "mic3", "t": 0.0}])
    g = roll_call()
    multimic.roll_call_decisions([g], "rec-x", {KA}, seats)
    assert g["wait"] == "not_seat_mic"
    g = roll_call(mics=("mic3",))
    multimic.roll_call_decisions([g], "rec-x", {KA}, seats)
    assert g["teach"] is True


def test_other_kinds_of_group_are_left_alone(pilot_root):
    v = e(1)
    plain = {"key": "G1", "suggested": KA, "vecs": {"ecapa": v}, "score": 0.9, "seconds": 30.0}
    enrol_g = dict(plain, key="G2", kind="enrol")
    assert multimic.roll_call_decisions([plain, enrol_g], "rec-x", {KA}, None) == 0
    assert "teach" not in plain and "teach" not in enrol_g


# ------------------------------------------------------------------ the flow after the report
def decided(g):
    d = {"teach": g.get("teach", True), "eligible": True, "why": None,
         "detail": {"clean_s": g["seconds"], "mic": "mic2", "one_voice": 0.9, "model": "ecapa", "calibration": "roll_call"}}
    return dict(g, teach=True, eligible=True, wait=None, auto_decision=d)


def test_a_named_roll_call_becomes_two_auto_samples_and_is_marked_learned(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA, KB}})
    waiting = dict(roll_call(KB, e(4), "G3"), teach=False, eligible=False, wait="same_voice",
                   auto_decision={"teach": False, "eligible": False, "why": "same_voice", "detail": {"model": "ecapa"}})
    api = AutoApi()
    nightly.finish_voice(api, ROW, {"groups": [decided(roll_call()), waiting], "samples": {}, "shown_model": "ecapa",
                                    "ch": "lark"})
    sent = {g["key"]: g for g in api.saved[0]}
    assert sent["G2"]["kind"] == "roll_call" and "wait" not in sent["G2"] and sent["G3"]["wait"] == "same_voice"
    assert [g["key"] for g in api.auto[0]["p_groups"]] == ["G2"] and api.auto[0]["p_groups"][0]["student"] == KA
    assert api.auto[0]["p_groups"][0]["detail"]["calibration"] == "roll_call"
    smp = [x for x in voiceprints.load(KA).samples if x["rid"] == "rec-roll"]
    assert [(x["src"], x["c"], x["ch"], x["g"], x["d"]) for x in smp] == [
        ("roll", "read", "lark", "G2", "2026-12-10"), ("roll", "talk", "lark", "G2", "2026-12-10")]
    assert voiceprints.load(KB) is None and api.learned == [["G2"]]
    pend = voiceprints.load_pending("rec-roll")["groups"]
    assert pend["G2"]["auto"] == KA and pend["G2"]["student"] == KA and pend["G3"]["student"] == KB
    # one roll call makes the child known well enough to be named in the next lesson (20 s), on the Lark mics
    assert set(multimic.prints_for(["ecapa"], {KA, KB}, voice.SETTINGS["enrol_min_s"])["ecapa"]) == {KA}
    # (as "auto" samples the cap would have thrown them away: they would be the whole print)
    assert voiceprints.capped([{"src": "auto"}, {"src": "auto"}]) == [] and len(voiceprints.capped([{"src": "roll"}] * 2)) == 2
    # ... and it never anchors a daily reading (D7): those samples are the engine's own
    assert autoteach.anchors(voiceprints.load(KA).samples) == []


def test_a_roll_call_the_database_refuses_teaches_nothing_and_an_older_database_too(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    for why in ("paused", "not_reading"):                 # not_reading: a database from before 20261210100000
        api = AutoApi(named=[], refused=[{"key": "G2", "why": why}])
        nightly.finish_voice(api, ROW, {"groups": [decided(roll_call())], "samples": {}, "shown_model": "ecapa", "ch": "lark"})
        assert voiceprints.load(KA) is None and api.learned == []
        assert "auto" not in voiceprints.load_pending("rec-roll")["groups"]["G2"]


def test_the_teachers_undo_takes_the_samples_out_and_counts_for_the_breaker(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    nightly.finish_voice(AutoApi(), ROW, {"groups": [decided(roll_call())], "samples": {}, "shown_model": "ecapa", "ch": "lark"})
    assert len(voiceprints.load(KA).samples) == 2

    class Undo:
        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_voice_untrains":
                return [{"id": 1, "recording_id": "rec-roll", "group_key": "G2", "at": None}]
            return None

    assert nightly.untrain(Undo()) == 2                                  # both samples (read, talk)
    assert voiceprints.load(KA) is None or voiceprints.load(KA).samples == []
    assert autoteach.breaker()["corrected"] == 1


def test_a_teacher_confirming_a_waiting_roll_call_is_counted_right(pilot_root, monkeypatch):
    """A roll call the database refused (the child is paused) stays eligible in the sealed file; the teacher's yes
    must count as right for the breaker, so the file keeps the tapped child for a roll call as for a reading."""
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    api = AutoApi(named=[], refused=[{"key": "G2", "why": "paused"}])
    nightly.finish_voice(api, ROW, {"groups": [decided(roll_call())], "samples": {}, "shown_model": "ecapa", "ch": "lark"})
    g = voiceprints.load_pending("rec-roll")["groups"]["G2"]
    autoteach.note_teacher_answer("rec-roll", "G2", g, {"answer": "child", "student_id": KA})
    assert autoteach.breaker()["audited"] == 1 and autoteach.breaker()["audited_wrong"] == 0


def test_a_lesson_made_again_first_takes_back_what_its_earlier_run_taught_by_itself(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA, KB}})
    voiceprints.add(KA, [(e(1), 12.0, "script")], "answer", "rec-roll", "G9", ch="lark")     # a teacher's own answer
    voiceprints.add(KA, [(e(1), 12.0, "read")], "roll", "other-lesson", "G2", ch="lark")
    nightly.finish_voice(AutoApi(), ROW, {"groups": [decided(roll_call(key="G2"))], "samples": {}, "shown_model": "ecapa",
                                          "ch": "lark"})
    assert sorted(x["g"] for x in voiceprints.load(KA).samples if x["src"] == "roll" and x["rid"] == "rec-roll") == ["G2", "G2"]
    # made again with every mic: the roll call is now G5 and KA's waits; the old run's samples must not stay
    again = dict(roll_call(key="G5"), teach=False, eligible=False, wait="not_one_voice",
                 auto_decision={"teach": False, "eligible": False, "why": "not_one_voice", "detail": {"model": "ecapa"}})
    nightly.finish_voice(AutoApi(), ROW, {"groups": [again], "samples": {}, "shown_model": "ecapa", "ch": "lark"})
    left = [(x["src"], x["rid"], x["g"]) for x in voiceprints.load(KA).samples]
    assert sorted(left) == [("answer", "rec-roll", "G9"), ("roll", "other-lesson", "G2")]


def test_groups_that_did_not_save_keep_the_earlier_runs_samples(pilot_root, monkeypatch):
    from supa import ApiError
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    voiceprints.add(KA, [(e(1), 12.0, "read")], "roll", "rec-roll", "G2", ch="lark")

    class Refuses(AutoApi):
        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_save_voice_groups":
                raise ApiError(400, "This report's voice groups are already saved")
            return super().rpc(fn, args)

    nightly.finish_voice(Refuses(), ROW, {"groups": [decided(roll_call())], "samples": {}, "shown_model": "ecapa", "ch": "lark"})
    assert [(x["src"], x["g"]) for x in voiceprints.load(KA).samples] == [("roll", "G2")]


def test_readings_still_teach_as_before_beside_a_roll_call(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA, KB}})
    voiceprints.add(KA, [(e(1), 30.0, "script")], "answer", "old", "G1", ch="lark")
    api = AutoApi()
    nightly.finish_voice(api, ROW, {"groups": [reading_group("G1"), decided(roll_call(KB, e(4), "G2"))], "samples": {},
                                    "shown_model": "ecapa", "ch": "lark"})
    assert [g["key"] for g in api.auto[0]["p_groups"]] == ["G1", "G2"] and api.learned == [["G1", "G2"]]
    assert [(x["src"], x["c"]) for x in voiceprints.load(KA).samples] == [("answer", "script"), ("auto", "script")]
    assert [(x["src"], x["c"]) for x in voiceprints.load(KB).samples] == [("roll", "read"), ("roll", "talk")]


# ------------------------------------------------------------------ one Lark lesson with a roll call, end to end
def test_a_lark_lesson_with_a_clean_roll_call_teaches_itself_end_to_end(pilot_root, monkeypatch):
    import align
    import attribute
    import segments

    import test_multimic as TM
    monkeypatch.setattr(TM, "KIDS", {KA: ("mic1", [(150, 188), (192, 245)], 11), KB: ("mic3", [(65, 80)], 12),
                                     KC: ("mic4", [(118, 134)], 13)})
    monkeypatch.setattr(segments, "silero_path", lambda: None)
    monkeypatch.setitem(align.SETTINGS, "hop_s", 30.0)
    monkeypatch.setitem(attribute.SETTINGS, "blind_fraction", 0.0)
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA, KB, KC}, "embedder": BandEmbedder()})
    monkeypatch.setattr(nightly, "REMOTE", None)

    class RollCallApi(TM.LarkApi):
        def __init__(self):
            super().__init__()
            self.auto, self.learned = [], []

        def select(self, table, query):
            if table == "lesson_speaker_marks":
                return [{"kind": "student", "student_ids": [KA], "offset_ms": 149000, "roll_call_part": "read"},
                        {"kind": "student", "student_ids": [KA], "offset_ms": 190000, "roll_call_part": "talk"},
                        {"kind": "stop", "student_ids": [], "offset_ms": 247000, "roll_call_part": None}]
            return super().select(table, query)

        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_auto_name_voice_groups":
                self.auto.append(args)
                return {"named": [g["key"] for g in args["p_groups"]], "refused": []}
            if fn == "lesson_monitor_voice_answers":
                if self.learned:
                    return []
                return [{"recording_id": a["p_recording"], "group_key": g["key"], "answer": "child",
                         "student_id": g["student"], "answer_source": "auto", "kind": "roll_call"}
                        for a in self.auto for g in a["p_groups"]]
            if fn == "lesson_monitor_voice_learned":
                self.learned.append(args)
                return 1
            return super().rpc(fn, args)

    api = RollCallApi()
    assert nightly.process_one(api, TM.ROW, TM.LineModel(), TM.STEP0, keep_local=False) == "saved"
    body = api.saved[0]["p_body"]
    rc = body["mics"]["enrol"]["roll_call"]
    key = rc[0]["group"]
    sent = {g["key"]: g for g in api.voice_groups}
    assert sent[key]["kind"] == "roll_call" and sent[key]["suggested"] == KA and "wait" not in sent[key], sent[key]
    assert [g["key"] for g in api.auto[0]["p_groups"]] == [key] and api.learned[0]["p_groups"] == [key]
    det = api.auto[0]["p_groups"][0]["detail"]
    assert det["mic"] == "mic1" and det["clean_s"] >= 20 and det["calibration"] == "roll_call"
    new = [x for x in voiceprints.load(KA).samples if x["rid"] == TM.REC]
    assert [(x["src"], x["c"], x["ch"]) for x in new] == [("roll", "read", "lark"), ("roll", "talk", "lark")]
    text = json.dumps(body)
    assert "student_id" not in text and '"vecs"' not in text and '"blind"' not in text and '"models"' not in text
    assert "voices_skipped" not in text


# ------------------------------------------------------------------ a failed voice step says so in the report
def test_a_failed_voice_step_leaves_its_type_and_place_in_the_report(monkeypatch):
    secret = "8f2d0c1e-aaaa-bbbb-cccc-1234567890ab"

    def boom(*a, **k):
        return voiceprints._check_model(secret + "!")      # raised inside voiceprints.py, the job's own code

    monkeypatch.setattr(multimic, "finish", boom)
    monkeypatch.setattr(nightly, "VOICE", {"allowed": set()})
    monkeypatch.setattr(nightly, "_voice_embedders", lambda v: {})
    body = {"settings": {"lark": {"engine": "lark-1", "tracks": ["mic1"]}}, "voice": {"groups": []}, "mics": {},
            "lines": [{"t": 1.0, "text": "Hello", "g": "G1", "src": "mic1"}]}
    assert nightly._lark_finish(None, {"recording_id": "rec-1"}, body, object(), (0.0, 10.0), None) is None
    skipped = body["settings"]["lark"]["voices_skipped"]
    assert skipped["error"] == "valueerror" and skipped["at"].startswith("voiceprints.py:")
    assert skipped["at"].endswith(" _check_model")
    assert secret not in json.dumps(body)
    assert "voice" not in body and "mics" not in body and body["lines"] == [{"t": 1.0, "text": "Hello"}]


def test_error_place_names_this_jobs_own_line_not_a_librarys():
    def inner():
        np.zeros(3) @ np.zeros(4)                          # raised inside numpy

    try:
        inner()
    except ValueError as err:
        where = nightly.error_place(err)
    assert where.endswith(" inner") and where.startswith("test_roll_call_teach.py:")


def test_every_wait_code_has_words_in_the_app():
    """A code the app does not know reads "It needs your check.": every code this engine can send is in its list."""
    import re
    from pathlib import Path
    ts = (Path(__file__).resolve().parents[3] / "src" / "lib" / "voiceRollCall.ts").read_text(encoding="utf-8")
    block = re.search(r"export const WAIT_REASONS = \[(.*?)\] as const;", ts, re.S).group(1)
    known = set(re.findall(r'"([a-z_]+)"', block))
    assert set(autoteach.WAIT_CODES) <= known, sorted(set(autoteach.WAIT_CODES) - known)
