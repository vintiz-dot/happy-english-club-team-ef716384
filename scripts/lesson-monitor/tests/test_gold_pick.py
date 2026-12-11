"""gold_pick.py (11 Dec 2026): which turns go to the hand-checked set, and how micfirst_probe.py sends them. Made-up
decision rows only: no audio, no lesson, no database."""
from __future__ import annotations

import json
import random

import numpy as np

import align
import gold_pick
import micfirst_probe as mp

KA, KB, KC = ("aaaaaaaa-0000-4000-8000-00000000000a", "bbbbbbbb-0000-4000-8000-00000000000b",
              "cccccccc-0000-4000-8000-00000000000c")
R1, R2 = "11111111-0000-4000-8000-000000000001", "22222222-0000-4000-8000-000000000002"


def row(a, length=4.0, mic="mic1", rec=R1, rule="mic", check="agree", who=KA, named=None, cands=1, model="shown",
        lined_up=True, lag=100.0):
    e = round(a + length, 2)
    band = "under_1.2s" if length < 1.2 else "1.2_to_3s" if length < 3.0 else "over_3s"
    named = (rule == "mic" and check == "agree") if named is None else named
    return {"rec": rec, "a": float(a), "e": e, "mic": mic, "len": round(length, 2), "band": band, "model": model,
            "rule": rule, "check": check, "who": who, "named": named, "cands": cands,
            "ma": round(a + lag, 2) if lined_up else None, "me": round(e + lag, 2) if lined_up else None}


def test_one_stratum_per_clip_the_first_that_fits():
    s = gold_pick.stratum
    assert s(row(0, rule=None, check="low_lead", who=None, cands=0)) == "low_lead"
    assert s(row(0, 0.8, rule="voice", check="voice", who=KB, cands=3)) == "many_mic"        # before "short"
    assert s(row(0, 0.8, check="teacher")) == "teacher_near"                                  # before "short"
    assert s(row(0, rule="voice", check="voice", who="T", cands=2)) == "teacher_near"
    assert s(row(0, 0.8)) == "short"
    assert s(row(0, rule="voice", check="voice", who=None, cands=2)) == "shared_mic"
    assert s(row(0, check="weak")) == "one_child_mic"
    assert s(row(0, rule=None, check="none", who=None, cands=0)) == "other"
    assert set(gold_pick.STRATA) == {"low_lead", "many_mic", "teacher_near", "short", "shared_mic", "one_child_mic", "other"}


def test_a_clip_is_one_entry_whatever_the_models_say_and_only_a_lined_up_one_may_go():
    rows = [row(10, check="weak"), row(10, model="second"),              # named by the second model only
            row(20, 0.3),                                                # under 0.4 s
            row(30, lined_up=False),                                     # the mic's file did not line up there
            dict(row(40), me=146.0),                                     # 6 s on the mic's clock for a 4 s clip
            dict(row(50, rule=None, check="low_lead", who=None, cands=0), mic=None, ma=None, me=None),
            row(60, model=None, check="none")]                           # a lesson with no voice at all
    pool, left = gold_pick.clips(rows)
    assert [(c["a"], c["stratum"], c["named"]) for c in pool] == [(10.0, "one_child_mic", True), (60.0, "one_child_mic", False)]
    assert left == {"too_short": 1, "file_not_lined_up": 1, "mic_time": 1, "no_mic": 1}


def lessons():
    """Two lessons. The rule names 60 clips (KA and KB in the first lesson, KC in the second, of every length); the
    hard cases: 30 with no clear mic, 12 at a mic of three, 9 where the voices said teacher, 20 short, 20 at a
    shared mic, 20 the voice did not agree to, 5 where nobody is known."""
    rows = []
    t = iter(range(0, 100000, 40))
    for who, rec, mic in ((KA, R1, "mic1"), (KB, R1, "mic2"), (KC, R2, "mic1")):
        for length in (0.8, 2.0, 5.0, 8.0):
            rows += [row(next(t), length, mic, rec, who=who) for _ in range(5)]
    for rec in (R1, R2):
        rows += [row(next(t), 4.0, "mic3", rec, rule=None, check="low_lead", who=None, cands=0) for _ in range(15)]
        rows += [row(next(t), 4.0, "mic4", rec, rule="voice", check="voice", who=KB, named=False, cands=3) for _ in range(6)]
        rows += [row(next(t), 0.9, "mic1", rec, check="none") for _ in range(10)]
        rows += [row(next(t), 4.0, "mic2", rec, rule="voice", check="voice", who=None, cands=2) for _ in range(10)]
        rows += [row(next(t), 4.0, "mic1", rec, check="weak") for _ in range(10)]
    rows += [row(next(t), 4.0, "mic1", R1, check="teacher") for _ in range(9)]
    rows += [row(next(t), 4.0, "mic4", R2, rule=None, check="none", who=None, cands=0) for _ in range(5)]
    return rows


def test_the_pick_holds_the_named_clips_asked_for_and_an_equal_share_of_each_hard_case():
    rows = lessons()
    turns, counts = gold_pick.pick(rows, 100, 30)
    assert len(turns) == 100 and counts["turns"] == 100 and counts["rule_names"] == 30
    key = {(r["rec"], r["mic"], r["a"]): r for r in rows}
    hard = {}
    for t in turns:
        if not key[(t["rec"], t["mic"], t["a"])]["named"]:
            hard[t["stratum"]] = hard.get(t["stratum"], 0) + 1
    # 70 places for 7 strata: ten each, except where a stratum has fewer (9 teacher, 5 nobody known); the places
    # those leave go round again, one each, in the strata's order
    assert hard == {"low_lead": 12, "many_mic": 11, "teacher_near": 9, "short": 11, "shared_mic": 11,
                    "one_child_mic": 11, "other": 5}
    # the counts say every turn's stratum, the named ones too (a short clip the rule names is "short" as well)
    by = counts["by_stratum"]
    assert sum(by.values()) == 100 and all(by[k] == v for k, v in hard.items() if k not in ("short", "one_child_mic"))
    assert by["short"] + by["one_child_mic"] == 22 + 30
    assert counts["clips_offered"] == len(rows) and counts["clips_the_rule_names"] == 60 and counts["lessons"] == 2
    # the named ones are spread: every child, every length
    named = [key[(t["rec"], t["mic"], t["a"])] for t in turns if key[(t["rec"], t["mic"], t["a"])]["named"]]
    assert len(named) == 30
    assert {(r["who"]) for r in named} == {KA, KB, KC}
    per = {(r["who"], r["band"]): 0 for r in named}
    for r in named:
        per[(r["who"], r["band"])] += 1
    assert len(per) == 9 and min(per.values()) >= 3 and max(per.values()) <= 4


def test_what_leaves_carries_no_child_and_no_answer_and_the_same_rows_give_the_same_turns():
    rows = lessons()
    turns, counts = gold_pick.pick(rows, 100, 30)
    assert all(set(t) == {"rec", "mic", "a", "e", "stratum", "ma", "me"} for t in turns)
    text = json.dumps([turns, counts])
    assert not any(k in text for k in (KA, KB, KC)) and '"named"' not in text and '"who"' not in text
    assert turns == sorted(turns, key=lambda t: (t["rec"], t["mic"], t["a"]))
    # the order the rows came in does not matter, the seed does
    mixed = rows[:]
    random.Random(5).shuffle(mixed)
    assert gold_pick.pick(mixed, 100, 30)[0] == turns
    assert gold_pick.pick(rows, 100, 30, seed=7)[0] != turns
    # no clip twice
    assert len({(t["rec"], t["mic"], t["a"]) for t in turns}) == 100


def test_few_hard_cases_leave_their_places_to_named_clips_and_a_small_lesson_sends_all_it_has():
    rows = [row(40 * i, who=KA) for i in range(20)] + [row(5000 + 40 * i, check="weak") for i in range(3)]
    turns, counts = gold_pick.pick(rows, 15, 5)
    assert counts["turns"] == 15 and counts["rule_names"] == 12 and counts["by_stratum"] == {"one_child_mic": 15}
    turns, counts = gold_pick.pick(rows, 450, 200)
    assert counts["turns"] == 23 and counts["rule_names"] == 20
    assert gold_pick.pick([], 450, 200) == ([], {"turns": 0, "rule_names": 0, "by_stratum": {}, "lessons": 0,
                                                 "clips_offered": 0, "clips_the_rule_names": 0, "left_out": {}})


def test_a_long_clip_is_sent_as_its_first_thirty_seconds_on_both_clocks():
    turns, _ = gold_pick.pick([row(100, 48.0, lag=250.0)], 10, 10)
    assert turns == [{"rec": R1, "mic": "mic1", "a": 100.0, "e": 130.0, "stratum": "one_child_mic", "ma": 350.0, "me": 380.0}]


# ------------------------------------------------------------------ the probe's side
class Lk:
    def __init__(self, fits):
        self.fits = fits


def test_a_clips_seconds_on_its_mics_own_track():
    whole = align.Fit("mic1", True, offset_s=12.5, drift_ppm=100.0)
    # two files end to end in the track (the second starts 600 s into it), heard at 0-500 s and 800-1200 s of the lesson
    files = align.Fit("mic2", True, offset_s=0.0, drift_ppm=0.0, method="per-file", pieces=[
        (0.0, 500.0, 0.0, align.Fit("mic2", True, offset_s=30.0, drift_ppm=0.0)),
        (800.0, 1200.0, 600.0, align.Fit("mic2", True, offset_s=-790.0, drift_ppm=0.0))])
    rows = [row(100, 4.0, "mic1"), row(100, 4.0, "mic2"), row(900, 2.0, "mic2"),
            row(600, 4.0, "mic2"),                   # between the two files: no audio of this mic belongs there
            row(498, 4.0, "mic2"),                   # runs off the end of the first file
            row(100, 4.0, "mic3"),                   # a mic that did not line up at all
            dict(row(100, 4.0), mic=None)]
    assert mp.mic_clock(Lk({"mic1": whole, "mic2": files}), rows) == 3
    assert [(r["ma"], r["me"]) for r in rows] == [(112.51, 116.51), (130.0, 134.0), (710.0, 712.0), (None, None),
                                                  (None, None), (None, None), (None, None)]
    # an older server whose Lark keeps no fits: nothing lines up, so nothing would be sent
    assert mp.mic_clock(object(), rows) == 0 and all(r["ma"] is None for r in rows)


class GoldApi:
    def __init__(self, fail_at=None):
        self.calls, self.fail_at = [], fail_at

    def rpc(self, fn, args=None):
        if self.fail_at is not None and len(self.calls) == self.fail_at:
            raise RuntimeError("the database said something with a child's name in it")
        self.calls.append((fn, args))
        # the RPC's answer as its migration gives it (20261211213000), with things no real answer has beside it
        return {"added": len(args["p_turns"]) - 3, "already": 1, "refused": {"mic_time": 2, "Some Words": 5, "why": "text"},
                "note": "words are not passed on", "ok": True}


def test_the_probe_sends_the_turns_in_batches_and_prints_counts_only():
    rows = lessons()
    api = GoldApi()
    out = mp.send_gold(api, rows, 100, 30, dry_run=False, batch=40)
    assert [(fn, len(a["p_turns"])) for fn, a in api.calls] == [("voice_gold_add_turns", 40)] * 2 + [("voice_gold_add_turns", 20)]
    sent = json.dumps(api.calls)
    assert not any(k in sent for k in (KA, KB, KC)) and '"who"' not in sent and '"named"' not in sent
    assert out["sent"] == 100 and out["turns"] == 100 and out["dry_run"] is False
    # numbers only, whatever else came back: the counts of each batch summed, the reasons for a refusal kept by code
    assert out["answer"] == {"added": 91, "already": 3, "refused": {"mic_time": 6}}
    assert out["by_lesson"] == {"11111111": sum(1 for _, a in api.calls for t in a["p_turns"] if t["rec"] == R1),
                                "22222222": sum(1 for _, a in api.calls for t in a["p_turns"] if t["rec"] == R2)}
    text = json.dumps(out)
    assert not any(k in text for k in (KA, KB, KC, R1, R2))             # a lesson is its first 8 characters, as elsewhere


def test_a_dry_run_sends_nothing_and_a_failed_call_says_how_far_it_got():
    rows = lessons()
    api = GoldApi()
    out = mp.send_gold(api, rows, 100, 30, dry_run=True)
    assert api.calls == [] and out["sent"] == 0 and out["turns"] == 100 and out["dry_run"] is True
    api = GoldApi(fail_at=1)
    out = mp.send_gold(api, rows, 100, 30, dry_run=False, batch=40)
    assert out["sent"] == 40 and out["error"] == "RuntimeError after 40 sent" and "name" not in out["error"]
    assert out["answer"] == {"added": 37, "already": 1, "refused": {"mic_time": 2}}
    assert mp._counts(None) == {} and mp._counts({"refused": {}}) == {"refused": {}}


def test_gold_turns_need_the_decisions_file(monkeypatch, capsys):
    import pytest
    with pytest.raises(SystemExit):
        mp.main(["rec-1", "--gold-turns", "450"])
    assert "--gold-turns needs --decisions-file" in capsys.readouterr().err
    assert np.isfinite(1.0)   # numpy is used by this file's fits above
