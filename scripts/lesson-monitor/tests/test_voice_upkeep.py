"""Learning every batch (D12), answers taken back (D5) and what measures the engine (D13), 1 Dec 2026.
Made-up ids and vectors only; a FAKE database."""
from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pytest

import nightly
import voice_admin
import voiceprints
from supa import ApiError
from test_voice import XorCodec

# A few days ago, never a fixed day: voices waiting longer than voiceprints.PENDING_DAYS are deleted.
LESSON_DAY = (date.today() - timedelta(days=5)).isoformat()

A, B = "aaaaaaaa-0000-4000-8000-00000000000a", "bbbbbbbb-0000-4000-8000-00000000000b"


@pytest.fixture(autouse=True)
def codec(monkeypatch):
    monkeypatch.setattr(voiceprints, "CODEC", XorCodec())
    monkeypatch.setattr(nightly, "_UPKEEP", {"at": None})
    monkeypatch.setattr(nightly, "_MISSING_LOGGED", set())


def axis(k):
    v = np.zeros(8)
    v[k] = 1.0
    return v


class Api:
    """Stands in for the database: an answer is listed until it is marked learned. `meanwhile(api)` runs on the
    first read of the answers (a teacher changing an answer while the VM learns)."""
    def __init__(self, allowed=(A, B), answers=(), untrains=None, missing=(), meanwhile=None):
        self.allowed, self.answers, self.untrains = list(allowed), list(answers), untrains
        self.missing, self.calls, self.done, self.learned = set(missing), [], [], []
        self.meanwhile = meanwhile

    def rpc(self, fn, args=None):
        self.calls.append(fn)
        if fn in self.missing:
            raise ApiError(404, f"Could not find the function public.{fn} in the schema cache")
        if fn == "lesson_monitor_voiceprint_allowed":
            return [{"student_id": s} for s in self.allowed]
        if fn == "lesson_monitor_voice_answers":
            out = [dict(a) for a in self.answers]
            if self.meanwhile:
                m, self.meanwhile = self.meanwhile, None
                m(self)
            return out
        if fn == "lesson_monitor_voice_learned":
            self.learned.append(args)
            self.answers = [a for a in self.answers
                            if not (a["recording_id"] == args["p_recording"] and a["group_key"] in args["p_groups"])]
            return len(args["p_groups"])
        if fn == "lesson_monitor_voice_untrains":
            out, self.untrains = (self.untrains or []), []
            return out
        if fn == "lesson_monitor_voice_untrained":
            self.done.append(args["p_ids"])
            return len(args["p_ids"])
        if fn == "lesson_monitor_publish_voice_stats":
            return {"id": 1}
        raise AssertionError(fn)


def answer(student, group="G1", rid="rec1", **kw):
    return dict({"recording_id": rid, "group_key": group, "answer": "child", "student_id": student, "may_learn": True,
                 "suggested_student": student, "suggested_score": 0.8}, **kw)


# ------------------------------------------------------------------ D12: learning every batch
def test_upkeep_learns_new_answers_between_lessons_and_waits_15_minutes(pilot_root):
    voiceprints.save_pending("rec1", LESSON_DAY, {"G1": (axis(1), 9.0)})
    ctx = {"allowed": {A, B}, "embedders": None}
    t = [1000.0]
    api = Api(answers=[answer(A)])
    assert nightly.voice_upkeep(api, ctx, clock=lambda: t[0]) is True
    assert voiceprints.load(A).seconds() == 9.0 and api.learned
    t[0] += 60
    api.answers = [answer(A, group="G2")]
    assert nightly.voice_upkeep(api, ctx, clock=lambda: t[0]) is False          # 1 minute later: not yet
    assert nightly.voice_upkeep(api, ctx, force=True, clock=lambda: t[0]) is True   # a poll that found a lesson
    t[0] += nightly.UPKEEP_EVERY_S + 1
    assert nightly.voice_upkeep(api, ctx, clock=lambda: t[0]) is True           # 15 minutes: again


def test_upkeep_applies_a_withdrawn_consent_without_a_restart(pilot_root):
    voiceprints.add(B, [(axis(2), 30.0)], "answer", "r0", "G1")
    ctx = {"allowed": {A, B}}
    assert nightly.voice_upkeep(Api(allowed=[A]), ctx, force=True) is True
    assert voiceprints.load(B) is None and ctx["allowed"] == {A}


def test_a_withdrawn_consent_scrubs_the_childs_vectors_from_the_lesson_files(pilot_root):
    """Review F7: the sealed segment file keeps embeddings beside the child they were named as; a withdrawal takes
    them out (and B's own scores everywhere), while A's segments keep theirs."""
    voiceprints.add(B, [(axis(2), 30.0)], "answer", "r0", "G1")
    voiceprints.save_pending("rec1", LESSON_DAY, {
        "G1": (axis(2), 9.0, {"guess": {"ecapa": {"best": B, "score": 0.8, "second": 0.2}}}),
        "G2": (axis(1), 9.0, {"guess": {"ecapa": {"best": A, "score": 0.8, "second": 0.1}}})})
    segs = {"rid": "rec1", "session_date": LESSON_DAY, "segs": [
        {"g": "G1", "s": 3.0, "named": B, "guess": {"ecapa": {"best": B, "score": 0.8}},
         "scores": {"ecapa": {A: 0.2, B: 0.8}}, "z": {"ecapa": {A: -1.0, B: 3.0}}, "es": {"ecapa": [0.0] * 8}},
        {"g": "G2", "s": 3.0, "named": A, "guess": {"ecapa": {"best": A, "score": 0.8}},
         "scores": {"ecapa": {A: 0.8, B: 0.3}}, "z": {"ecapa": {A: 3.0, B: -0.5}}, "es": {"ecapa": [1.0] * 8}}]}
    voiceprints._write(voiceprints.pending_dir() / "rec1.segs.vp", segs)
    assert nightly.voice_upkeep(Api(allowed=[A]), {"allowed": {A, B}}, force=True) is True
    s1, s2 = voiceprints._read(voiceprints.pending_dir() / "rec1.segs.vp")["segs"]
    assert not {"es", "scores", "z", "guess"} & set(s1) and s1["named"] is None
    assert s2["es"] and s2["scores"]["ecapa"] == {A: 0.8} and s2["z"]["ecapa"] == {A: 3.0} and s2["named"] == A
    g = voiceprints.load_pending("rec1")["groups"]
    assert not {"e", "es", "guess"} & set(g["G1"])
    assert g["G2"]["es"] and g["G2"]["guess"]["ecapa"]["best"] == A
    assert not voiceprints.withdrawn_file().exists()                            # done: nothing left to scrub
    # the list survives a crash between the deletion and the scrub, and is worked through next time
    voiceprints._note_withdrawn({A})
    assert voiceprints.scrub_withdrawn() == 2 and not voiceprints.withdrawn_file().exists()


def test_upkeep_never_stops_the_watch_when_the_consent_list_cannot_be_read(pilot_root):
    voiceprints.add(B, [(axis(2), 30.0)], "answer", "r0", "G1")
    ctx = {"allowed": {A, B}}
    assert nightly.voice_upkeep(Api(missing={"lesson_monitor_voiceprint_allowed"}), ctx, force=True) is False
    assert voiceprints.load(B) is not None and ctx["allowed"] == {A, B}          # left as it was, asked again later
    assert nightly.voice_upkeep(Api(), None, force=True) is False                 # voices off: nothing to do


def test_the_watch_batch_runs_the_upkeep_before_a_lesson(pilot_root, monkeypatch):
    seen = []
    monkeypatch.setattr(nightly, "voice_upkeep", lambda api, ctx, force=False, clock=None: seen.append(force) or True)
    monkeypatch.setattr(nightly, "VOICE", {"allowed": set()})
    monkeypatch.setattr(nightly, "_SEEN", set())
    monkeypatch.setattr(nightly, "lark_waiting", lambda api, r: None)
    monkeypatch.setattr(nightly, "process_one", lambda *a, **k: "saved")
    from types import SimpleNamespace
    from test_nightly_fake import ROW

    class BatchApi:
        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_pending":
                return [dict(ROW, consent_ok=True, pilot_teacher_taught=True, started_at="2026-11-19T10:29:40Z")]
            if fn == "lesson_monitor_publish_voice_stats":
                return {"id": 1}
            return []

        def select(self, table, q):
            return []

    class Prog:
        class Tracker:
            def __init__(self, *a):
                pass

            def finish(self, *a):
                pass

            def end(self):
                pass

    class Tr:
        @staticmethod
        def load_model():
            return object()

    monkeypatch.setattr(nightly, "publish_voice_stats", lambda api: None)
    monkeypatch.setattr(nightly.rerun_requests, "readmit", lambda *a: [])
    a = SimpleNamespace(watch=True, list=False, no_upload=False, max_lessons=3, until="07:00", class_ids=None, day=None)
    nightly._run_batch(BatchApi(), a, {}, None, Prog, Tr)
    assert seen == [True]


# ------------------------------------------------------------------ D5: answers taken back
def test_a_taken_back_answer_comes_out_of_every_model_and_is_marked_done(pilot_root):
    voiceprints.add(A, [(axis(1), 9.0)], "answer", "rec1", "G1")
    voiceprints.add(A, [(axis(3), 9.0)], "answer", "rec1", "G1", "alt")
    voiceprints.add(A, [(axis(1), 9.0)], "answer", "rec2", "G1")
    api = Api(untrains=[{"id": 7, "recording_id": "rec1", "group_key": "G1"}])
    assert nightly.untrain(api) == 2
    assert [x["rid"] for x in voiceprints.load(A).samples] == ["rec2"] and voiceprints.load(A, "alt").samples == []
    assert api.done == [[7]]


def test_without_the_untrain_list_nothing_changes(pilot_root):
    voiceprints.add(A, [(axis(1), 9.0)], "answer", "rec1", "G1")
    api = Api(missing={"lesson_monitor_voice_untrains"})
    assert nightly.untrain(api) == 0 and nightly.untrain(api) == 0
    assert len(voiceprints.load(A).samples) == 1
    assert "untrains" in nightly._MISSING_LOGGED                                  # said once


def test_a_tombstone_keeps_a_newer_answer_learned_clearly_after_it(pilot_root):
    voiceprints.add(A, [(axis(1), 9.0)], "answer", "rec1", "G1")
    vp = voiceprints.load(A)
    vp.samples[0]["t"] = "2026-12-01T10:00:00+00:00"           # learned at 10:00
    voiceprints.save(vp)
    voiceprints.add(B, [(axis(2), 9.0)], "answer", "rec1", "G1")
    vp = voiceprints.load(B)
    vp.samples[0]["t"] = "2026-12-01T10:30:00+00:00"           # the newer answer, learned at 10:30
    voiceprints.save(vp)
    assert voiceprints.remove_tag("rec1", "G1", before="2026-12-01T10:20:00Z") == 1
    assert voiceprints.load(A).samples == [] and len(voiceprints.load(B).samples) == 1
    # a sample learned only seconds after the tombstone may still be the old answer: it goes too
    assert voiceprints.remove_tag("rec1", "G1", before="2026-12-01T10:29:30Z") == 1


def test_an_answer_changed_while_the_vm_learns_is_not_marked_and_is_learned_next_time(pilot_root):
    """Review F6: A -> B on G1 while the VM adds A's samples. Marking G1 learned would hide the tombstone and B."""
    voiceprints.save_pending("rec1", LESSON_DAY, {"G1": (axis(1), 9.0), "G2": (axis(2), 8.0)})

    def change(api):
        api.answers[0] = answer(B, answered_at="2026-12-01T10:05:00Z")
    api = Api(answers=[answer(A, answered_at="2026-12-01T10:00:00Z"),
                       answer(A, group="G2", answered_at="2026-12-01T10:00:01Z")], meanwhile=change)
    assert nightly.learn_from_answers(api, {"allowed": {A, B}}) == 1
    assert api.learned == [{"p_recording": "rec1", "p_groups": ["G2"]}]
    assert [x["g"] for x in voiceprints.load(A).samples] == ["G2"]                # G1's samples came back out
    assert nightly.learn_from_answers(api, {"allowed": {A, B}}) == 1                # the next look learns B
    assert voiceprints.load(B).seconds() == 9.0 and api.answers == []


def test_an_answer_cleared_while_the_vm_learns_is_not_marked(pilot_root):
    voiceprints.save_pending("rec1", LESSON_DAY, {"G1": (axis(1), 9.0)})

    def clear(api):
        api.answers = []
    api = Api(answers=[answer(A, answered_at="2026-12-01T10:00:00Z")], meanwhile=clear)
    assert nightly.learn_from_answers(api, {"allowed": {A, B}}) == 0
    assert api.learned == [] and voiceprints.load(A).samples == []


def test_nothing_is_marked_when_the_answers_cannot_be_read_again(pilot_root):
    voiceprints.save_pending("rec1", LESSON_DAY, {"G1": (axis(1), 9.0)})

    class Once(Api):
        n = 0

        def rpc(self, fn, args=None):
            if fn == "lesson_monitor_voice_answers":
                self.n += 1
                if self.n > 1:
                    raise ApiError(503, "busy")
            return super().rpc(fn, args)
    api = Once(answers=[answer(A)])
    nightly.learn_from_answers(api, {"allowed": {A}})
    assert api.learned == [] and voiceprints.load(A).samples == []


def test_the_upkeep_untrains_before_it_learns(pilot_root):
    voiceprints.save_pending("rec1", LESSON_DAY, {"G1": (axis(1), 9.0)})
    voiceprints.add(A, [(axis(1), 9.0)], "answer", "rec1", "G1")
    api = Api(answers=[answer(B)], untrains=[{"id": 1, "recording_id": "rec1", "group_key": "G1"}])
    nightly.voice_upkeep(api, {"allowed": {A, B}}, force=True)
    assert api.calls.index("lesson_monitor_voice_untrains") < api.calls.index("lesson_monitor_voice_answers")
    assert voiceprints.load(A).samples == [] and voiceprints.load(B).seconds() == 9.0


# ------------------------------------------------------------------ D13: what measures the engine
def test_only_a_teachers_answer_to_a_voice_group_is_a_calibration_row(pilot_root):
    g = {"s": 9.0, "guess": {"ecapa": {"best": A, "score": 0.8, "second": 0.2}}, "shown": True}
    a = answer(A)
    assert len(nightly._calibration_rows("r", a, g, "ecapa")) == 1
    for kind in ("enrol", "roll_call", "reading"):
        assert nightly._calibration_rows("r", a, g, "ecapa", kind) == []
    assert nightly._calibration_rows("r", dict(a, answer_source="auto"), g, "ecapa") == []
    # an enrolment group of the Lark engine has no guesses: its one-voice score never becomes a row either
    assert nightly._calibration_rows("r", a, {"s": 30.0, "guess": {}}, "ecapa", "enrol") == []


def test_group_kind_from_the_database_the_pending_file_or_older_files():
    assert nightly.group_kind("r", {"kind": "reading", "group_key": "G1"}, None) == "reading"
    assert nightly.group_kind("r", {"group_key": "G1"}, {"kind": "roll_call"}) == "roll_call"
    assert nightly.group_kind("r", {"group_key": "G1"}, {"parts": [{"c": "read"}]}) == "roll_call"
    assert nightly.group_kind("r", {"group_key": "G1"}, {"parts": [{"c": "script"}]}) == "reading"
    assert nightly.group_kind("r", {"group_key": "G2"}, {}, {"r": {"enrol": ["G2"]}}) == "enrol"
    assert nightly.group_kind("r", {"group_key": "G3"}, {}) == "voice"
    # a database that defaulted an older roll-call group to 'voice' does not hide it
    assert nightly.group_kind("r", {"kind": "voice", "group_key": "G1"}, {"parts": [{"c": "talk"}]}) == "roll_call"
    assert nightly.group_kind("r", {"kind": "voice", "group_key": "G2"}, {}, {"r": {"enrol": ["G2"]}}) == "enrol"


def test_a_roll_call_answer_teaches_but_never_scores(pilot_root):
    v = axis(1)
    voiceprints.save_pending("rec1", LESSON_DAY, {"G1": (v, 20.0, {"vecs": {"ecapa": v}, "kind": "roll_call",
                                                                     "parts": [{"part": "read", "seconds": 20.0,
                                                                                "vecs": {"ecapa": v}}]})})
    assert nightly.learn_from_answers(Api(answers=[answer(A)]), {"allowed": {A}}) == 1
    assert voiceprints.read_calibration() == []


def test_an_auto_answer_learned_late_is_an_auto_sample_and_never_a_row(pilot_root):
    v = axis(1)
    voiceprints.save_pending("rec1", LESSON_DAY, {"G1": (v, 10.0, {"vecs": {"ecapa": v}, "kind": "reading",
                                                                     "parts": [{"part": "script", "seconds": 10.0,
                                                                                "vecs": {"ecapa": v}}]})}, ch="lark")
    voiceprints.add(A, [(v, 20.0, "script")], "answer", "rec0", "G1", ch="lark")   # the teacher confirmed one before
    assert nightly.learn_from_answers(Api(answers=[answer(A, answer_source="auto", kind="reading")]), {"allowed": {A}}) == 1
    smp = voiceprints.load(A).samples
    assert [(x["src"], x["c"], x["ch"]) for x in smp] == [("answer", "script", "lark"), ("auto", "script", "lark")]
    assert voiceprints.read_calibration() == []


def test_admin_voices_leaves_enrolment_roll_call_and_auto_rows_out():
    def row(g, **kw):
        return dict({"rid": "r1", "g": g, "answer": "child", "student": A, "model": "ecapa", "best": A, "score": 0.9,
                     "second": 0.2, "shown": True, "blind": False, "sec": 12.0}, **kw)
    rows = [row("G1"), row("G2"), row("G3", kind="roll_call"), row("G4", source="auto")]
    snap = voice_admin.build_snapshot(rows, {}, marks={"r1": {"engine": "lark/1", "enrol": ["G2"], "at": "x"}})
    assert snap["accuracy"]["ecapa"]["n"] == 1


def test_a_daily_reading_counts_as_roll_call_seconds():
    vp = voiceprints.Voiceprint(A, [{"e": [1.0], "s": 10.0, "c": "script", "rid": "r", "d": LESSON_DAY},
                                    {"e": [1.0], "s": 20.0, "c": "read", "rid": "q"}, {"e": [1.0], "s": 5.0}])
    assert voice_admin.enrolment_row(A, vp)["roll_call_s"] == 30.0


# ------------------------------------------------------------------ samples say where they were heard
def test_samples_carry_channel_and_time_and_auto_never_passes_half(pilot_root, monkeypatch):
    voiceprints.add(A, [(axis(1), 9.0)], "answer", "r1", "G1", ch="lark")
    x = voiceprints.load(A).samples[0]
    assert x["ch"] == "lark" and x["t"] and voiceprints.channel(x) == "lark"
    assert voiceprints.channel({"e": [1.0]}) == "room"                          # older samples: the room mic
    for i in range(3):
        voiceprints.add(A, [(axis(1), 9.0)], "auto", f"r{i + 2}", "G1", ch="lark")
    smp = voiceprints.load(A).samples
    assert sum(1 for x in smp if x["src"] == "auto") == 1 and len(smp) == 2     # auto <= the others
    monkeypatch.setattr(voiceprints, "MAX_SAMPLES", 4)
    for i in range(5):
        voiceprints.add(A, [(axis(1), 9.0)], "answer", f"t{i}", "G1", ch="lark")
    smp = voiceprints.load(A).samples
    assert len(smp) == 4 and all(x["src"] == "answer" for x in smp)            # over the cap: the auto one goes first
