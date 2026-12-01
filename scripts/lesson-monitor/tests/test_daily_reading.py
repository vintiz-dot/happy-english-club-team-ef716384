"""The daily reading (D1) and auto-teach (D4, D7, D8), 1 Dec 2026: a reading is its own group with an 8 s floor; after
a child's first readings are confirmed, a reading with nothing doubtful about it is named by the database and becomes
an "auto" sample; anything doubtful waits for the teacher with a code. Synthetic audio and made-up vectors only."""
from __future__ import annotations

import numpy as np
import pytest

import autoteach
import multimic
import nightly
import rollcall
import segments as S
import voice
import voiceprints
from lark_room import classroom
from supa import ApiError
from test_multimic import BANDS, KA, KB, KC, BandEmbedder, codec  # noqa: F401  (codec: the sealing stand-in)

EMB = {"ecapa": BandEmbedder()}
THR = voice.threshold_for("ecapa")


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    monkeypatch.setattr(nightly, "_MISSING_LOGGED", set())


def lesson(kids, teacher=((0, 10),), seconds=200):
    tracks, _ = classroom(seconds, list(teacher), kids, bands=BANDS)
    return tracks, S.activity(tracks, use_silero=False)


def mark(t, kind="student", ids=(), part=None, script=None):
    return {"t_s": t, "kind": kind, "student_ids": list(ids), "part": part, "script_id": script}


def unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.linalg.norm(v)


def e(k, noise=0.0, seed=0):
    v = np.zeros(8)
    v[k] = 1.0
    if noise:
        v = v + np.random.default_rng(seed).normal(0, noise, 8)
    return unit(v)


# ------------------------------------------------------------------ D1: the script part
def test_a_reading_runs_to_the_next_mark_at_most_90_s_and_carries_its_script():
    t = rollcall.turns_from_marks([mark(10, ids=[KA], part="script", script="junior-07"), mark(40, "stop")], 500)
    assert t == [(KA, 10.5, 40.0, "script", "junior-07")]
    t = rollcall.turns_from_marks([mark(10, ids=[KA], part="script", script="junior-07")], 1000)
    assert t == [(KA, 10.5, 10.5 + rollcall.SETTINGS["script_max_part_s"], "script", "junior-07")]
    t = rollcall.turns_from_marks([mark(10, ids=[KA], part="script", script="Bob's text")], 1000)
    assert t[0][4] is None                                   # not a script id the database allows
    plain, rc = rollcall.split_marks([mark(5, ids=[KB]), mark(20, ids=[KA], part="script", script="teen-01")])
    assert [m["kind"] for m in plain] == ["student", "roll_call"] and len(rc) == 1


def test_a_reading_is_its_own_group_with_one_script_sample_and_an_8_s_floor():
    tracks, act = lesson({KA: ("mic2", [(20, 45)], 21)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 47.0, "script", "junior-07")], EMB)
    assert len(groups) == 1, rows
    g = groups[0]
    assert g["kind"] == "reading" and g["suggested"] == KA and [p["part"] for p in g["parts"]] == ["script"]
    assert 8.0 <= g["seconds"] < rollcall.SETTINGS["min_speech_s"]           # a roll call this short is refused
    assert g["reading"]["mic"] == "mic2" and g["reading"]["script_id"] == "junior-07"
    named = rollcall.name_rows(rows)
    assert named[0]["part"] == "script" and named[0]["script_id"] == "junior-07" and named[0]["outcome"] == "group"
    # the same reading as a roll call: under the 20 s floor
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 47.0, "read")], EMB)
    assert not groups and rows[0]["reason"] == "too_little_speech"


def test_two_readings_and_a_roll_call_make_three_groups():
    tracks, act = lesson({KA: ("mic1", [(20, 45), (60, 120), (130, 155)], 21)}, seconds=220)
    groups, _ = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 46.0, "script", "junior-01"),
                                                   (KA, 59.0, 121.0, "read"), (KA, 129.0, 156.0, "script", "junior-02")], EMB)
    kinds = [(g["kind"], g.get("reading", {}).get("script_id")) for g in groups]
    assert kinds == [("reading", "junior-01"), ("roll_call", None), ("reading", "junior-02")]


def test_a_reading_under_8_s_is_too_little_speech():
    tracks, act = lesson({KA: ("mic2", [(20, 34)], 21)})                    # about 7.7 s of clean speech
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 36.0, "script", "junior-07")], EMB)
    assert not groups and rows[0]["reason"] == "too_little_speech"


def test_marks_are_read_without_the_script_column_on_an_older_database():
    class Api:
        def __init__(self):
            self.selects = []

        def select(self, table, q):
            self.selects.append(q["select"])
            if "script_id" in q["select"]:
                raise ApiError(400, "column lesson_speaker_marks.script_id does not exist")
            return [{"kind": "student", "student_ids": [KA], "offset_ms": 30000, "roll_call_part": "script"}]
    api = Api()
    ms = multimic.read_marks(api, {"session_id": "s", "recording_id": "r"}, (20.0, 380.0))
    assert ms[0]["part"] == "script" and ms[0]["script_id"] is None and len(api.selects) == 2


# ------------------------------------------------------------------ D7: the old engine never teaches roll-call marks
def test_the_old_engine_ends_a_turn_at_a_roll_call_mark_but_never_learns_it():
    class Api:
        def select(self, table, q):
            return [{"kind": "student", "student_ids": [KA], "offset_ms": 30000, "roll_call_part": None},
                    {"kind": "student", "student_ids": [KB], "offset_ms": 50000, "roll_call_part": "script"},
                    {"kind": "stop", "student_ids": [], "offset_ms": 80000, "roll_call_part": None}]
    marks = nightly.old_engine_marks(Api(), {"session_id": "s", "recording_id": "r"}, (20.0, 380.0))
    turns = voice.tap_turns(marks, 300)
    assert [t[0] for t in turns] == [KA] and turns[0][2] == 30.0          # KA's tap ends at the reading; KB no turn


def test_lark_naming_uses_only_lark_samples_once_there_are_enough(pilot_root):
    voiceprints.add(KA, [(e(1), 30.0)], "tap", "old", None)                       # the S500 room mic
    voiceprints.add(KA, [(e(2), 12.0)], "answer", "r1", "G1", ch="lark")
    assert len(multimic.prints_for(["ecapa"], {KA}, 20.0)["ecapa"][KA]) == 2      # 12 s of Lark: not enough yet
    voiceprints.add(KA, [(e(2), 12.0)], "answer", "r2", "G1", ch="lark")
    got = multimic.prints_for(["ecapa"], {KA}, 20.0)["ecapa"][KA]
    assert len(got) == 2 and all(abs(float(v @ e(2)) - 1) < 1e-6 for v in got)    # the room-mic tap is left out


# ------------------------------------------------------------------ D8: the decision
READ = {"mic": "mic2", "share": 0.9, "clean_s": 14.0, "one_voice": 0.9}


def decide(**kw):
    vec = kw.pop("vec", e(1, 0.05, 1))
    own = kw.pop("own", {"ecapa": [e(1, 0.03, s) for s in range(4)]})
    others = kw.pop("others", {"ecapa": {KB: [e(4)], KC: [e(6)]}})
    reading = dict(READ, **kw.pop("reading", {}))
    vecs = {"ecapa": vec, **kw.pop("vecs", {})}
    args = dict(shown="ecapa", threshold=THR, confirmed_s=40.0, counts=(4, 0))
    args.update(kw)
    return autoteach.decide(reading, vecs, KA, own, others, **args)


def test_a_clear_reading_teaches_itself_with_its_numbers():
    d = decide()
    assert d["teach"] and d["eligible"] and d["why"] is None
    det = d["detail"]
    assert det["score"] > THR + 0.1 and det["margin"] >= 0.15 and det["mic"] == "mic2" and det["calibration"] == "raw"
    assert set(autoteach.clean_detail(det)) <= set(autoteach.DETAIL_KEYS)


@pytest.mark.parametrize("kw,why", [
    ({"reading": {"one_voice": 0.6}}, "not_one_voice"),
    ({"reading": {"clean_s": 7.5}}, "short"),
    ({"seat_mic": "mic3"}, "not_seat_mic"),
    ({"sounds_like": KB}, "sounds_like"),
    ({"confirmed_s": 19.0}, "no_print"),
    ({"own": {"ecapa": []}}, "no_print"),
    ({"vec": unit(e(1) + 0.9 * e(5))}, "weak_match"),
    ({"others": {"ecapa": {KB: [unit(e(1) + 0.4 * e(4))]}}}, "close_to_other"),
    ({"counts": (4, 2)}, "auto_share"),                    # 3 auto of 5 with this one: over half
    ({"breaker_off": True}, "auto_off"),
])
def test_every_doubt_waits_with_its_code(kw, why):
    d = decide(**kw)
    assert d["why"] == why and not d["teach"] and not d["eligible"]


def test_a_check_goes_to_the_teacher_but_counts_as_eligible():
    d = decide(check=True)
    assert d["why"] == "check" and not d["teach"] and d["eligible"]
    n = sum(autoteach.is_check(f"rec-{i}", "G3") for i in range(2000))
    assert 0.12 < n / 2000 < 0.18 and autoteach.is_check("rec-1", "G3") == autoteach.is_check("rec-1", "G3")


def test_the_next_model_must_rank_the_child_first():
    own = {"ecapa": [e(1, 0.03, s) for s in range(4)], "alt": [e(2)]}
    others = {"ecapa": {KB: [e(4)]}, "alt": {KB: [e(3)]}}
    ok = decide(own=own, others=others, next_model="alt", vecs={"alt": e(2, 0.05, 3)})
    assert ok["teach"]
    bad = decide(own=own, others=others, next_model="alt", vecs={"alt": e(3, 0.05, 3)})
    assert bad["why"] == "models_disagree"
    assert decide(own={"ecapa": own["ecapa"]}, others=others, next_model="alt", vecs={"alt": e(2)})["why"] == "models_disagree"


def test_a_good_live_calibration_decides_instead_of_the_raw_rule():
    class Calib:
        def __init__(self, post):
            self.post = post

        def tag(self):
            return "v3:live"

        def reading_posteriors(self, model, own, others, dur):
            return self.post
    assert decide(calib=Calib((0.995, 0.002)))["teach"]
    assert decide(calib=Calib((0.95, 0.002)))["why"] == "weak_match"
    assert decide(calib=Calib((0.995, 0.03)))["why"] == "close_to_other"
    assert decide(calib=Calib((0.995, 0.002)))["detail"]["calibration"] == "v3:live"
    assert decide(calib=Calib((0.995, 0.002)), others={"ecapa": {}})["why"] == "no_others"


def test_with_no_other_print_anywhere_a_reading_waits():
    d = decide(others={"ecapa": {}})
    assert d["why"] == "no_others" and not d["teach"] and not d["eligible"]
    assert decide(others={})["why"] == "no_others"


def _reading(v, key="G2"):
    return {"key": key, "kind": "reading", "suggested": KA, "vecs": {"ecapa": v}, "vec": v,
            "reading": {"mic": "mic2", "share": 0.9, "clean_s": 14.0, "one_voice": 0.9, "at": (20.0, 40.0)}}


def test_a_reading_is_compared_with_a_child_whose_print_is_under_20_s(pilot_root):
    """Review F3: KB has ONE confirmed 15 s reading, and the new reading is KB's voice, tapped as KA. KA's 36 s of
    confirmed Lark samples match it at 0.89; KB's small print matches it at 1.0. It must wait, never teach KA."""
    for i in range(3):
        voiceprints.add(KA, [(e(1), 12.0, "script")], "answer", f"old{i}", "G1", ch="lark")
    v = unit(e(1) + 0.5 * e(4))
    voiceprints.add(KB, [(v, 15.0, "script")], "answer", "kb", "G1", ch="lark")
    assert float(v @ e(1)) >= THR + autoteach.SETTINGS["raw_extra"]           # KA alone would have taught itself
    g = _reading(v)
    multimic.reading_decisions([g], "rec-x", ["ecapa"], {KA, KB}, None)
    assert g["teach"] is False and g["wait"] == "close_to_other"
    assert g["auto_decision"]["detail"]["other"] == pytest.approx(1.0, abs=1e-3)
    # and with nobody else's print at all: it waits too
    voiceprints.delete(KB)
    g = _reading(v)
    multimic.reading_decisions([g], "rec-x", ["ecapa"], {KA, KB}, None)
    assert g["teach"] is False and g["wait"] == "no_others"


def test_a_readings_sounds_like_counts_small_prints_and_a_roll_calls_does_not_change():
    tracks, act = lesson({KA: ("mic2", [(20, 45)], 21)})
    turn = [(KA, 19.0, 47.0, "script", "junior-07")]
    v = rollcall.enrol_parts(act, tracks, turn, EMB)[0][0]["vec"]
    small = {"ecapa": {KB: [v]}}                                              # KB: one small print, the same voice
    groups, _ = rollcall.enrol_parts(act, tracks, turn, EMB, {"ecapa": {}}, reading_prints=small)
    assert groups[0]["sounds_like"] == KB
    groups, _ = rollcall.enrol_parts(act, tracks, turn, EMB, {"ecapa": {}})
    assert "sounds_like" not in groups[0]
    tracks, act = lesson({KA: ("mic2", [(20, 70)], 21)})                     # a roll call keeps its own prints
    groups, _ = rollcall.enrol_parts(act, tracks, [(KA, 19.0, 72.0, "read")], EMB, {"ecapa": {}}, reading_prints=small)
    assert groups and "sounds_like" not in groups[0]


def test_every_child_with_any_sample_is_listed_with_floor_zero(pilot_root):
    voiceprints.add(KA, [(e(1), 30.0)], "tap", "old", None)                       # room mic only
    voiceprints.add(KB, [(e(2), 6.0, "script")], "answer", "r1", "G1", ch="lark")
    assert set(multimic.prints_for(["ecapa"], {KA, KB}, 20.0)["ecapa"]) == {KA}
    got = multimic.prints_for(["ecapa"], {KA, KB}, 20.0, floor_s=0.0)["ecapa"]
    assert set(got) == {KA, KB}
    assert set(multimic.prints_for(["ecapa"], {KA}, 20.0, floor_s=0.0)["ecapa"]) == {KA}   # consent still decides


def test_only_teacher_confirmed_lark_samples_anchor_a_reading():
    smp = [{"src": "answer", "ch": "lark", "rid": "a"}, {"src": "answer", "rid": "b"}, {"src": "auto", "ch": "lark"},
           {"src": "tap", "ch": "lark"}, {"src": "answer", "ch": "lark", "rid": "now"}]
    assert [x.get("rid") for x in autoteach.anchors(smp, exclude_rid="now")] == ["a"]


def test_detail_keeps_whitelisted_numbers_and_codes_only():
    d = autoteach.clean_detail({"score": 0.81, "other": None, "mic": "mic2", "model": "ecapa", "calibration": "v2:live",
                                "student": KA, "child": "x", "score_nan": float("nan"), "share": float("nan")})
    assert d == {"score": 0.81, "mic": "mic2", "model": "ecapa", "calibration": "v2:live"}


# ------------------------------------------------------------------ the circuit breaker
def test_the_breaker_switches_off_over_2_percent_wrong_with_50_counted(pilot_root):
    g_check = {"eligible": True, "student": KA}
    for i in range(49):
        autoteach.note_teacher_answer(f"r{i}", "G1", g_check, {"answer": "child", "student_id": KA})
    autoteach.note_teacher_answer("r49", "G1", {"auto": KA}, {"answer": "child", "student_id": KB})   # a correction
    b = autoteach.breaker()
    assert (b["n"], b["wrong"], b["wrong_pct"], b["off"]) == (50, 1, 2.0, False)                     # exactly 2 %: on
    autoteach.note_teacher_answer("r50", "G1", g_check, {"answer": "several", "student_id": None})
    b = autoteach.breaker()
    assert b["n"] == 51 and b["wrong"] == 2 and b["off"] is True
    autoteach.note_teacher_answer("r51", "G1", g_check, {"answer": "unknown", "student_id": None})   # "Not KA"
    b = autoteach.breaker()
    assert b["n"] == 52 and b["wrong"] == 3


def test_not_child_on_a_check_counts_as_wrong_and_switches_the_breaker_off(pilot_root):
    """The reading card's "Not <child>" sends answer 'unknown' (RollCallResults.tsx): on a check it is a wrong one."""
    g_check = {"eligible": True, "student": KA}
    for i in range(50):
        autoteach.note_teacher_answer(f"r{i}", "G1", g_check, {"answer": "child", "student_id": KA})
    for i in range(50, 60):
        autoteach.note_teacher_answer(f"r{i}", "G1", g_check, {"answer": "unknown", "student_id": None})
    b = autoteach.breaker()
    assert (b["audited"], b["audited_wrong"], b["off"]) == (60, 10, True)
    assert b["wrong_pct"] == round(100.0 * 10 / 60, 2)
    # answered again ("Yes, KA" after all): the latest answer stands, one per group
    autoteach.note_teacher_answer("r55", "G1", g_check, {"answer": "child", "student_id": KA})
    assert autoteach.breaker()["audited_wrong"] == 9
    # a reading that was neither a check nor automatic is never counted
    autoteach.note_teacher_answer("r99", "G1", {"student": KA}, {"answer": "unknown", "student_id": None})
    assert autoteach.breaker()["audited"] == 60


def test_few_answers_never_switch_it_off(pilot_root):
    for i in range(10):
        autoteach.note_teacher_answer(f"r{i}", "G1", {"auto": KA}, {"answer": "unknown"})
    assert autoteach.breaker()["off"] is False and autoteach.breaker()["corrected"] == 10


def test_a_taken_back_auto_answer_counts_as_corrected(pilot_root):
    voiceprints.save_pending("rec1", "2026-12-01", {"G2": (e(1), 10.0, {"auto": KA, "kind": "reading"})}, ch="lark")
    autoteach.note_untrained("rec1", "G2")
    autoteach.note_untrained("rec1", "G9")                                         # not an automatic answer
    assert autoteach.breaker()["corrected"] == 1


# ------------------------------------------------------------------ D4: the flow after the report
class AutoApi:
    """Stands in for the database: the auto-name function answers the rows it names (answer_source 'auto'), which
    lesson_monitor_voice_answers lists until they are marked learned. `meanwhile` runs after the naming (a teacher
    changing an answer while the VM adds the samples)."""
    def __init__(self, named=None, refused=(), missing=False, meanwhile=None):
        self.named, self.refused, self.missing, self.meanwhile = named, list(refused), missing, meanwhile
        self.calls, self.saved, self.learned, self.auto, self.rows = [], [], [], [], {}

    def rpc(self, fn, args=None):
        self.calls.append(fn)
        if fn == "lesson_monitor_save_voice_groups":
            self.saved.append(args["p_groups"])
            return {"groups": len(args["p_groups"])}
        if fn == "lesson_monitor_auto_name_voice_groups":
            if self.missing:
                raise ApiError(404, "Could not find the function public.lesson_monitor_auto_name_voice_groups")
            self.auto.append(args)
            keys = [g["key"] for g in args["p_groups"]]
            named = keys if self.named is None else self.named
            for g in args["p_groups"]:
                if g["key"] in named:
                    self.rows[(args["p_recording"], g["key"])] = {
                        "recording_id": args["p_recording"], "group_key": g["key"], "answer": "child",
                        "student_id": g["student"], "may_learn": True, "answered_at": "2026-12-01T10:00:00Z",
                        "answer_source": "auto", "kind": "reading"}
            if self.meanwhile:
                self.meanwhile(self)
            return {"named": named, "refused": self.refused}
        if fn == "lesson_monitor_voice_answers":
            return [dict(r) for r in self.rows.values()]
        if fn == "lesson_monitor_voice_learned":
            self.learned.append(args["p_groups"])
            for k in args["p_groups"]:
                self.rows.pop((args["p_recording"], k), None)
            return len(args["p_groups"])
        raise AssertionError(fn)


def reading_group(key="G2", teach=True, wait=None, eligible=True):
    v = e(1, 0.05, 2)
    d = {"teach": teach, "eligible": eligible, "why": wait,
         "detail": {"score": 0.93, "other": 0.2, "margin": 0.73, "clean_s": 14.0, "mic": "mic2", "share": 0.9,
                    "one_voice": 0.9, "model": "ecapa", "calibration": "raw"}}
    return {"key": key, "seconds": 14.0, "lines": [], "suggested": KA, "score": 0.9, "vec": v, "vecs": {"ecapa": v},
            "kind": "reading", "parts": [{"part": "script", "seconds": 14.0, "vecs": {"ecapa": v}}],
            "teach": teach, "eligible": eligible, "wait": wait, "auto_decision": d, "blind": False, "guesses": {}}


ROW = {"recording_id": "rec-auto", "session_date": "2026-12-01"}


def test_a_named_reading_becomes_an_auto_sample_and_is_marked_learned(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    voiceprints.add(KA, [(e(1), 30.0, "script")], "answer", "old", "G1", ch="lark")
    res = {"groups": [reading_group(), dict(reading_group("G3", teach=False, wait="sounds_like", eligible=False))],
           "samples": {}, "shown_model": "ecapa", "ch": "lark"}
    api = AutoApi()
    nightly.finish_voice(api, ROW, res)
    sent = {g["key"]: g for g in api.saved[0]}
    assert sent["G2"]["kind"] == "reading" and "wait" not in sent["G2"] and sent["G3"]["wait"] == "sounds_like"
    assert api.auto[0]["p_groups"] == [{"key": "G2", "student": KA, "detail": autoteach.clean_detail(
        reading_group()["auto_decision"]["detail"])}]
    smp = [x for x in voiceprints.load(KA).samples if x["rid"] == "rec-auto"]
    assert [(x["src"], x["c"], x["ch"], x["g"]) for x in smp] == [("auto", "script", "lark", "G2")]
    assert api.learned == [["G2"]]
    pend = voiceprints.load_pending("rec-auto")["groups"]
    assert pend["G2"]["auto"] == KA and pend["G2"]["eligible"] is True and pend["G3"]["wait"] == "sounds_like"
    assert api.calls.index("lesson_monitor_save_voice_groups") < api.calls.index("lesson_monitor_auto_name_voice_groups")


def test_a_reading_the_database_refuses_teaches_nothing(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    api = AutoApi(named=[], refused=[{"key": "G2", "why": "first_readings"}])
    nightly.finish_voice(api, ROW, {"groups": [reading_group()], "samples": {}, "shown_model": "ecapa", "ch": "lark"})
    assert voiceprints.load(KA) is None and api.learned == []
    assert "auto" not in voiceprints.load_pending("rec-auto")["groups"]["G2"]


def test_without_the_auto_name_function_every_reading_waits(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    api = AutoApi(missing=True)
    nightly.finish_voice(api, ROW, {"groups": [reading_group()], "samples": {}, "shown_model": "ecapa", "ch": "lark"})
    assert voiceprints.load(KA) is None and api.learned == [] and "auto_name" in nightly._MISSING_LOGGED


def test_a_check_is_never_sent_to_be_named(pilot_root, monkeypatch):
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    api = AutoApi()
    nightly.finish_voice(api, ROW, {"groups": [reading_group(teach=False, wait="check")], "samples": {},
                                    "shown_model": "ecapa", "ch": "lark"})
    assert api.saved[0][0]["wait"] == "check" and "lesson_monitor_auto_name_voice_groups" not in api.calls
    assert voiceprints.load_pending("rec-auto")["groups"]["G2"]["eligible"] is True


def test_a_reading_the_teacher_changes_while_it_is_learned_is_not_marked(pilot_root, monkeypatch):
    """Review F6: the teacher answers "Not KA" right after the database named the reading; the VM must not mark it
    learned (that would hide the tombstone) and takes its auto samples back out."""
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA}})
    voiceprints.add(KA, [(e(1), 30.0, "script")], "answer", "old", "G1", ch="lark")

    def not_ka(api):
        api.rows[("rec-auto", "G2")].update(answer="unknown", student_id=None, answer_source="teacher",
                                             answered_at="2026-12-01T10:00:05Z")
    api = AutoApi(meanwhile=not_ka)
    nightly.finish_voice(api, ROW, {"groups": [reading_group()], "samples": {}, "shown_model": "ecapa", "ch": "lark"})
    assert api.learned == []
    assert [x["rid"] for x in voiceprints.load(KA).samples] == ["old"]
    assert voiceprints.load_pending("rec-auto")["groups"]["G2"]["auto"] == KA    # the correction is still counted


def test_a_teacher_correcting_an_auto_reading_moves_the_samples_and_counts(pilot_root):
    voiceprints.add(KA, [(e(1), 30.0, "script")], "answer", "old", "G1", ch="lark")
    voiceprints.save_pending("rec-auto", "2026-12-01", {"G2": (e(1), 14.0, {"kind": "reading", "auto": KA, "eligible": True,
                                                                           "student": KA, "parts": [
                                                                               {"part": "script", "seconds": 14.0,
                                                                                "vecs": {"ecapa": e(1)}}]})}, ch="lark")
    voiceprints.add(KA, [(e(1), 14.0, "script")], "auto", "rec-auto", "G2", ch="lark")

    class Api:
        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_voice_answers":
                return [{"recording_id": "rec-auto", "group_key": "G2", "answer": "child", "student_id": KB,
                         "may_learn": True, "answer_source": "teacher", "kind": "reading"}]
            return None
    nightly.learn_from_answers(Api(), {"allowed": {KA, KB}})
    assert [x["rid"] for x in voiceprints.load(KA).samples] == ["old"]
    assert [(x["src"], x["rid"]) for x in voiceprints.load(KB).samples] == [("answer", "rec-auto")]
    assert autoteach.breaker()["corrected"] == 1 and voiceprints.read_calibration() == []


# ------------------------------------------------------------------ one Lark lesson with a daily reading, end to end
def test_a_lark_lesson_with_a_daily_reading_teaches_itself_end_to_end(pilot_root, monkeypatch):
    import align
    import attribute
    import json

    import test_multimic as TM
    monkeypatch.setattr(TM, "KIDS", {KA: ("mic1", [(150, 176), (200, 215)], 11), KB: ("mic3", [(65, 80)], 12),
                                     KC: ("mic4", [(118, 134)], 13)})
    monkeypatch.setattr(S, "silero_path", lambda: None)
    monkeypatch.setitem(align.SETTINGS, "hop_s", 30.0)
    monkeypatch.setitem(attribute.SETTINGS, "blind_fraction", 0.0)
    monkeypatch.setitem(autoteach.SETTINGS, "check_fraction", 0.0)
    monkeypatch.setattr(nightly, "VOICE", {"allowed": {KA, KB, KC}, "embedder": BandEmbedder()})
    monkeypatch.setattr(nightly, "REMOTE", None)
    emb = BandEmbedder()
    from lark_synth import voice as synth
    for i, k in enumerate((KA, KB, KC)):            # each child's earlier, teacher-confirmed Lark samples
        for j in range(3):
            v = emb.embed(synth(12, 16000, 50 + 3 * i + j, band=BANDS[k]))
            voiceprints.add(k, [(v, 12.0, "script")], "answer", f"old-{j}", f"G{j}", "ecapa", ch="lark")

    class ReadingApi(TM.LarkApi):
        def __init__(self):
            super().__init__()
            self.auto, self.learned = [], []

        def select(self, table, query):
            if table == "lesson_speaker_marks":
                return [{"kind": "student", "student_ids": [KA], "offset_ms": 149000, "roll_call_part": "script",
                         "script_id": "junior-07"},
                        {"kind": "stop", "student_ids": [], "offset_ms": 178000, "roll_call_part": None}]
            return super().select(table, query)

        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_auto_name_voice_groups":
                self.auto.append(args)
                return {"named": [g["key"] for g in args["p_groups"]], "refused": []}
            if fn == "lesson_monitor_voice_answers":     # the named readings, until marked learned
                if self.learned:
                    return []
                return [{"recording_id": a["p_recording"], "group_key": g["key"], "answer": "child",
                         "student_id": g["student"], "answer_source": "auto", "kind": "reading"}
                        for a in self.auto for g in a["p_groups"]]
            if fn == "lesson_monitor_voice_learned":
                self.learned.append(args)
                return 1
            return super().rpc(fn, args)

    api = ReadingApi()
    assert nightly.process_one(api, TM.ROW, TM.LineModel(), TM.STEP0, keep_local=False) == "saved"
    body = api.saved[0]["p_body"]
    rc = body["mics"]["enrol"]["roll_call"]
    assert [(r["child"], r["part"], r["script_id"], r["outcome"]) for r in rc] == [(KA, "script", "junior-07", "group")], rc
    key = rc[0]["group"]
    sent = {g["key"]: g for g in api.voice_groups}
    assert sent[key]["kind"] == "reading" and sent[key]["suggested"] == KA and "wait" not in sent[key], sent[key]
    assert api.auto and api.auto[0]["p_groups"][0]["key"] == key and api.learned[0]["p_groups"] == [key]
    new = [x for x in voiceprints.load(KA).samples if x["rid"] == TM.REC]
    assert [(x["src"], x["c"], x["ch"]) for x in new] == [("auto", "script", "lark")]
    text = json.dumps(body)
    assert "student_id" not in text and '"vecs"' not in text and '"blind"' not in text and '"models"' not in text
