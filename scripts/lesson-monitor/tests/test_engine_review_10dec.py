"""Engine review, 10 Dec 2026: defects found by reading the voice engine, each proved here before it was fixed.
Pure numpy, synthetic vectors only (no audio model, no real child's voice).

  1. A crash in the middle of writing a voiceprint, the auto-teach breaker or the withdrawn list left a broken file:
     the print was lost, the breaker forgot it was OFF (auto-teach on again), the withdrawn children were forgotten.
  2. A vector that is not a number (NaN) was stored in a print, and a NaN score passed every "too weak / too close"
     test in auto-teach (a comparison with NaN is False), so it could teach; a child whose print held one NaN sample
     scored NaN and dropped out of the comparison, so a classmate could be named in their place.
  3. The teacher's per-second labels for the taps were made from 31 frames of 32 ms (0.992 s): an hour in, a tap's
     turn was ended by teacher speech from about half a minute earlier.
  4. Ties in a group's mic and hidden guess were broken by set order, which changes with every process.
  5. One unreadable voiceprint file stopped the voices of a whole lesson with a daily reading or a roll call.
"""
from __future__ import annotations

import contextlib
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

import attribute
import autoteach
import enrol
import multimic
import segments
import voice
import voiceprints

HERE = Path(__file__).resolve().parent.parent
KA, KB, KC = "aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000002", \
    "cccccccc-0000-4000-8000-000000000003"
NAN = float("nan")
THR = voice.threshold_for("ecapa")


class XorCodec:
    def protect(self, d: bytes) -> bytes:
        return bytes(x ^ 0x5A for x in d)

    def unprotect(self, d: bytes) -> bytes:
        return bytes(x ^ 0x5A for x in d)


@pytest.fixture(autouse=True)
def codec(monkeypatch):
    monkeypatch.setattr(voiceprints, "CODEC", XorCodec())


def unit(*xs):
    v = np.asarray(xs, dtype=np.float64)
    return v / np.linalg.norm(v)


@contextlib.contextmanager
def crash_half_way(method: str):
    """Inside, every write of that kind stops half way (power cut, disk full, the service killed)."""
    real = getattr(Path, method)

    def half(self, data, *a, **kw):
        real(self, data[: len(data) // 2], *a, **kw)
        raise OSError("crash in the middle of the write")
    setattr(Path, method, half)
    try:
        yield
    finally:
        setattr(Path, method, real)


# ------------------------------------------------------------------ 1. writes that a crash cannot break
def test_a_crash_while_saving_a_voiceprint_keeps_the_print_it_had():
    voiceprints.add(KA, [(unit(1, 0, 0, 0), 20.0)], "answer", "rec-1", "G1", ch="lark")
    with crash_half_way("write_bytes"), pytest.raises(OSError):
        voiceprints.add(KA, [(unit(0, 1, 0, 0), 20.0)], "answer", "rec-2", "G1", ch="lark")
    vp = voiceprints.load(KA)                     # before the fix: a half file, unreadable
    assert vp is not None and len(vp.samples) == 1 and vp.samples[0]["rid"] == "rec-1"
    assert not list(voiceprints.vp_dir().glob("*.tmp"))


def test_a_crash_while_saving_the_breaker_keeps_auto_teach_off():
    autoteach.save_state({"audited": {}, "corrected": {f"r:{i}": 1 for i in range(60)}, "off": True})
    assert autoteach.breaker()["off"]
    with crash_half_way("write_text"), pytest.raises(OSError):
        autoteach.save_state({"audited": {"r:x": "right"}, "corrected": {f"r:{i}": 1 for i in range(60)}, "off": True})
    assert autoteach.breaker()["off"]             # before the fix: the half file read as {}, auto-teach back ON


def test_a_crash_while_noting_a_withdrawal_keeps_the_children_already_noted():
    voiceprints._note_withdrawn({KA})
    with crash_half_way("write_text"), pytest.raises(OSError):
        voiceprints._note_withdrawn({KB})
    assert KA in json.loads(voiceprints.withdrawn_file().read_text(encoding="utf-8"))


def test_a_withdrawn_childs_left_over_temporary_file_goes_too():
    voiceprints.add(KA, [(unit(1, 0, 0, 0), 20.0)], "answer", "rec-1", "G1")
    left = voiceprints.vp_dir() / f"{KA}.vp.tmp"   # a write killed before its rename
    left.write_bytes(b"x")
    voiceprints.sync_allowed(set())
    assert not left.exists() and voiceprints.load(KA) is None


# ------------------------------------------------------------------ 2. NaN
def test_a_vector_that_is_not_a_number_is_never_stored():
    n = voiceprints.add(KA, [(np.full(4, NAN), 9.0), (unit(1, 0, 0, 0), 9.0)], "answer", "rec-1", "G1")
    vp = voiceprints.load(KA)
    assert n == 1 and len(vp.samples) == 1 and np.all(np.isfinite(vp.samples[0]["e"]))


def test_one_bad_sample_does_not_take_a_child_out_of_the_comparison():
    """B is as close as A: nobody may be named. With B's NaN sample B scored NaN and A was named (by dict order)."""
    clip = unit(1, 1, 0, 0)
    prints = {KA: [unit(1, 0.98, 0, 0)], KC: [unit(0, 0, 1, 0)], KB: [np.full(4, NAN), unit(0.98, 1, 0, 0)]}
    sc = attribute.child_scores(clip, prints, 3)
    assert np.isfinite(sc[KB]) and abs(sc[KB] - sc[KA]) < 1e-9
    assert attribute.decide(sc, set(), 0.66)["named"] is None


def test_a_score_that_is_not_a_number_names_nobody():
    for order in ([KA, KC, KB], [KB, KA, KC], [KC, KB, KA]):
        sc = {KA: 0.80, KB: NAN, KC: 0.60}
        assert attribute.decide({k: sc[k] for k in order}, set(), 0.66)["named"] is None


READING = {"one_voice": 0.9, "clean_s": 12.0, "mic": "mic1"}


def test_a_reading_whose_second_model_gives_nan_waits():
    own = {"ecapa": [unit(1, 0, 0, 0)] * 3, "titanet": [unit(1, 0, 0, 0)] * 3}
    others = {"ecapa": {KB: [unit(0, 1, 0, 0)]}, "titanet": {KB: [unit(0, 1, 0, 0)]}}
    d = autoteach.decide(READING, {"ecapa": unit(1, 0.01, 0, 0), "titanet": np.full(4, NAN)}, KA, own, others,
                         shown="ecapa", threshold=THR, next_model="titanet", confirmed_s=30.0, counts=(10, 0))
    assert not d["teach"] and d["why"] == "models_disagree"


def test_a_reading_close_to_a_child_whose_print_holds_a_nan_sample_waits():
    others = {"ecapa": {KB: [np.full(4, NAN), unit(1, 0.02, 0, 0)]}}
    d = autoteach.decide(READING, {"ecapa": unit(1, 0.01, 0, 0)}, KA, {"ecapa": [unit(1, 0, 0, 0)] * 3}, others,
                         shown="ecapa", threshold=THR, confirmed_s=30.0, counts=(10, 0))
    assert not d["teach"] and d["why"] == "close_to_other"


def test_a_reading_with_a_nan_vector_waits():
    d = autoteach.decide(READING, {"ecapa": np.full(4, NAN)}, KA, {"ecapa": [unit(1, 0, 0, 0)] * 3},
                         {"ecapa": {KB: [unit(0, 1, 0, 0)]}}, shown="ecapa", threshold=THR, confirmed_s=30.0,
                         counts=(10, 0))
    assert not d["teach"] and d["why"] == "not_one_voice"


def roll(v):
    return {"score": 0.9, "seconds": 31.0, "enrol": {"mics": ["mic2"]}, "vecs": {"ecapa": v}}


def test_a_roll_call_with_a_nan_vector_waits():
    d = autoteach.decide_roll_call(roll(np.full(4, NAN)), KA, [], {KB: [unit(0, 1, 0, 0)]}, {}, shown="ecapa",
                                   threshold=THR)
    assert not d["teach"] and d["why"] == "not_one_voice"


def test_a_roll_call_close_to_a_child_whose_print_holds_a_nan_sample_waits():
    d = autoteach.decide_roll_call(roll(unit(1, 0.01, 0, 0)), KA, [], {KB: [np.full(4, NAN), unit(1, 0.02, 0, 0)]},
                                   {}, shown="ecapa", threshold=THR)
    assert not d["teach"] and d["why"] == "close_to_other"


def test_a_roll_call_beside_a_peer_whose_vector_is_nan_waits():
    d = autoteach.decide_roll_call(roll(unit(1, 0.01, 0, 0)), KA, [], {}, {KB: np.full(4, NAN)}, shown="ecapa",
                                   threshold=THR)
    assert not d["teach"] and d["why"] == "same_voice"


# ------------------------------------------------------------------ 3. seconds are seconds
def test_a_tap_an_hour_in_ends_at_the_teachers_own_voice():
    F = segments.FRAME_S
    n = int(4000 / F)
    teacher = np.zeros(n, dtype=bool)
    teacher[int(3600 / F): int(3610 / F)] = True          # the teacher speaks from 3600 s to 3610 s
    marks = [{"kind": "student", "student_ids": [KA], "t_s": 3590.0}]
    turns = enrol.tap_turns_from_marks(marks, 4000, {"teacher": teacher})
    assert len(turns) == 1 and 3599.0 <= turns[0][2] <= 3601.0, turns   # before the fix: about 3629 s


# ------------------------------------------------------------------ 4. the same lesson gives the same groups
PROBE = r"""
import json, sys
import numpy as np
sys.path.insert(0, sys.argv[1])
import attribute
def r(a, mic, best):
    return {"a": a, "e": a + 2.0, "mics": [mic], "named": "kid-a", "score": 0.8, "seated_top": [], "hint_top": [],
            "vecs": {"ecapa": np.array([1.0, 0.0])}, "guesses": {"ecapa": {"best": best, "score": 0.8}}}
res = [r(0, "mic2", "kid-b"), r(5, "mic3", "kid-c"), r(10, "mic3", "kid-c"), r(15, "mic2", "kid-b")]
g = attribute.make_groups(res, None)[0]
seats = attribute.Seats([{"student_id": "kid-a", "mic": "mic3", "t": 0.0}, {"student_id": "kid-a", "mic": "mic4", "t": 50.0}])
rs = [{"a": float(a), "e": a + 10.0, "named": "kid-a", "score": 0.9, "mics": ["mic1"]} for a in (0, 10, 60, 70)]
m = attribute.map_suggestions(rs, seats)
print(json.dumps([g["mic"], g["guesses"]["ecapa"]["best"], m[0]["board_mic"]]))
"""


def test_ties_are_broken_the_same_way_in_every_run():
    """A group's mic and hidden guess, and a board correction's "board_mic": the first heard of the tied ones."""
    seen = set()
    for seed in range(8):
        out = subprocess.run([sys.executable, "-c", PROBE, str(HERE)], capture_output=True, text=True,
                             env=dict(os.environ, PYTHONHASHSEED=str(seed)), check=True)
        seen.add(out.stdout.strip())
    assert seen == {json.dumps(["mic2", "kid-b", "mic3"])}, seen


# ------------------------------------------------------------------ 5. one unreadable file does not stop a lesson
class SealedCodec(XorCodec):
    """Like seal.KeySeal: a file it cannot open (another machine's key, a cut-off write) raises OSError."""
    def unprotect(self, d: bytes) -> bytes:
        if not d.startswith(b"OK"):
            raise OSError("the sealed file cannot be opened with this machine's key")
        return super().unprotect(d[2:])

    def protect(self, d: bytes) -> bytes:
        return b"OK" + super().protect(d)


def unreadable_print(monkeypatch, sid):
    monkeypatch.setattr(voiceprints, "CODEC", SealedCodec())
    p = voiceprints.vp_dir() / f"{sid}.vp"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(voiceprints.MAGIC + b"not this machine's")


def test_a_reading_by_a_child_whose_print_cannot_be_read_waits_and_the_lesson_goes_on(monkeypatch):
    unreadable_print(monkeypatch, KA)
    g = {"key": "G1", "kind": "reading", "suggested": KA, "vecs": {"ecapa": unit(1, 0, 0, 0)}, "reading": READING}
    assert multimic.reading_decisions([g], "rec-1", ["ecapa"], {KA, KB}, None) == 1
    assert not g["teach"] and g["wait"] == "no_print"


def test_a_roll_call_by_a_child_whose_print_cannot_be_read_waits_for_the_teacher(monkeypatch):
    unreadable_print(monkeypatch, KA)
    g = dict(roll(unit(1, 0, 0, 0)), key="G1", kind="roll_call", suggested=KA, spans=[(1.0, 20.0)])
    assert multimic.roll_call_decisions([g], "rec-1", {KA}, None) == 1
    assert not g["teach"] and not g["eligible"]
