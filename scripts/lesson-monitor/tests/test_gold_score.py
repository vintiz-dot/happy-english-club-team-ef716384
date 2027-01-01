"""gold_score.py: the rule's per-clip answers judged against the hand-checked turns. No audio at all; made-up ids."""
from __future__ import annotations

import json

import pytest

import gold_score as G

REC, REC2 = "11111111-0000-4000-8000-000000000000", "22222222-0000-4000-8000-000000000000"
KA, KB, KC = "aaaaaaaa-0000-4000-8000-000000000000", "bbbbbbbb-0000-4000-8000-000000000000", "cccccccc-0000-4000-8000-000000000000"


def D(a, e, who=None, named=False, mic="mic1", model="shown", rec=REC, rule="one", band="1.2_to_3s", check="agree"):
    return {"rec": rec, "a": a, "e": e, "mic": mic, "len": round(e - a, 2), "band": band, "model": model, "rule": rule,
            "check": check, "who": who, "named": named, "cands": 1}


def T(a, e, kind="child", who=None, among=(), mic="mic1", rec=REC, stratum="one_child_mic"):
    return {"rec": rec, "mic": mic, "a": a, "e": e, "kind": kind, "who": who, "among": list(among), "stratum": stratum, "how": "agreed"}


def test_a_turn_is_a_clips_when_same_mic_and_half_covered():
    rows = [D(10.0, 12.0, KA, True), D(13.0, 20.0, KB, True)]
    assert G.match(T(10.5, 12.5), rows)["who"] == KA            # 1.5 of 2.0 s covered
    assert G.match(T(11.5, 13.5), rows) is None                 # 0.5 s by each clip: neither covers half
    assert G.match(T(11.0, 13.0), rows)["who"] == KA            # exactly half counts
    assert G.match(T(12.0, 16.0), rows)["who"] == KB            # the clip covering most
    assert G.match(T(30.0, 31.0), rows) is None
    # two clips covering the same amount: the earlier
    assert G.match(T(10.0, 14.0), [D(12.0, 14.0, KB, True), D(10.0, 12.0, KA, True)])["who"] == KA


def test_each_outcome():
    named_a = D(0, 2, KA, True)
    assert G.outcome(T(0, 2, who=KA), None) == "no_decision"
    assert G.outcome(T(0, 2, who=KA), D(0, 2, KA, False)) == "unnamed"
    assert G.outcome(T(0, 2, who=KA), D(0, 2, "T", False)) == "unnamed"
    assert G.outcome(T(0, 2, who=KA), named_a) == "right"
    assert G.outcome(T(0, 2, who=KB), named_a) == "wrong"
    assert G.outcome(T(0, 2, "teacher"), named_a) == "wrong"
    assert G.outcome(T(0, 2, "not_speech"), named_a) == "wrong"
    assert G.outcome(T(0, 2, "no_consent_child"), named_a) == "wrong"
    assert G.outcome(T(0, 2, "several", among=[KB, KA]), named_a) == "several_among"
    assert G.outcome(T(0, 2, "several", among=[KB]), named_a) == "several_other"
    assert G.outcome(T(0, 2, "several"), named_a) == "several_other"
    assert G.outcome(T(0, 2, "unclear"), named_a) == "unjudged"
    # a name with nobody in it can never be right
    assert G.outcome(T(0, 2, who=KA), D(0, 2, None, True)) == "wrong"


def test_only_the_chosen_models_rows_are_judged_and_other_mics_and_lessons_never_match():
    dec = [D(0, 2, KA, True, model="shown"), D(0, 2, KB, True, model="second"),
           D(10, 12, KB, True, mic="mic2"), D(20, 22, KB, True, rec=REC2), D(30, 32, None, False, model=None, rule=None, check="low_lead")]
    gold = [T(0, 2, who=KA), T(10, 12, who=KB), T(20, 22, who=KB), T(30, 32, who=KC)]
    s = G.score(dec, gold, "shown")
    assert (s["right"], s["wrong"], s["no_decision"], s["unnamed"]) == (1, 0, 2, 1)
    s2 = G.score(dec, gold, "second")
    assert (s2["right"], s2["wrong"]) == (0, 1)
    # each model sees its own rows and the rows no model made (the mic2 and other-lesson rows are "shown" rows)
    assert s["clips"] == 4 and s2["clips"] == 2


def test_the_numbers_and_the_bar():
    dec, gold = [], []
    for i in range(300):                                          # 300 turns, every one named right
        dec.append(D(10.0 * i, 10.0 * i + 2, KA, True))
        gold.append(T(10.0 * i, 10.0 * i + 2, who=KA))
    s = G.score(dec, gold)
    assert s["passes"] is True and s["missing"] == [] and s["precision_pct"] == 100.0 and s["reach_pct"] == 100.0
    assert s["final_turns"] == 300 and s["named"] == 300 and s["wrong_names"] == 0

    one_wrong = gold[:-1] + [T(2990.0, 2992.0, who=KB)]           # one wrong name in 300: 99.7 % and still a fail
    s = G.score(dec, one_wrong)
    assert s["precision_pct"] == 99.7 and s["wrong_names"] == 1 and s["passes"] is False and s["missing"] == ["wrong_names"]

    s = G.score(dec[:200], gold[:200])                            # all right, too few turns
    assert s["passes"] is False and s["missing"] == ["final_turns"]

    s = G.score([D(0, 2, KA, False)], [T(0, 2, who=KA)])           # nothing named: no precision to speak of
    assert s["precision_pct"] is None and set(s["missing"]) == {"precision", "final_turns"} and s["reach_pct"] == 0.0


def test_several_and_unclear_in_the_figures():
    dec = [D(0, 2, KA, True), D(10, 12, KA, True), D(20, 22, KA, True), D(30, 32, KA, True), D(40, 42, KA, True)]
    gold = [T(0, 2, who=KA), T(10, 12, "several", among=[KA]), T(20, 22, "several", among=[KB]), T(30, 32, "unclear"), T(40, 42, "teacher")]
    s = G.score(dec, gold)
    assert (s["right"], s["several_among"], s["several_other"], s["unjudged"], s["wrong"]) == (1, 1, 1, 1, 1)
    assert s["named"] == 5 and s["wrong_names"] == 2
    assert s["precision_pct"] == pytest.approx(33.3)              # 1 right of 3 judged; among and unjudged left out
    assert s["child_turns"] == 1 and s["reach_pct"] == 100.0


def test_breakdowns_and_nothing_but_numbers():
    dec = [D(0, 0.9, KA, True, band="under_1.2s", rule="one"), D(10, 14, KB, True, band="over_3s", rule="choose"),
           D(0, 3, KA, False, rec=REC2, rule="one")]
    gold = [T(0, 0.9, who=KA, stratum="short"), T(10, 14, who=KA, stratum="shared_mic"), T(0, 3, who=KA, rec=REC2), T(50, 52, who=KC, rec=REC2)]
    s = G.score(dec, gold)
    assert s["by"]["band"]["under_1.2s"]["right"] == 1 and s["by"]["band"]["over_3s"]["wrong"] == 1 and s["by"]["band"]["none"]["no_decision"] == 1
    assert s["by"]["rule"]["choose"]["precision_pct"] == 0.0 and s["by"]["rule"]["one"]["turns"] == 2
    assert s["by"]["stratum"]["short"]["right"] == 1 and s["by"]["stratum"]["shared_mic"]["wrong_names"] == 1
    assert set(s["by"]["lesson"]) == {REC[:8], REC2[:8]} and s["by"]["kind"]["child"]["turns"] == 4
    text = json.dumps(s)
    for secret in (KA, KB, KC, REC, REC2):
        assert secret not in text                                 # no child, and no whole recording id


def test_the_file_is_read_line_by_line_and_a_cut_line_is_skipped(tmp_path):
    p = tmp_path / "decisions.jsonl"
    rows = [D(0, 2, KA, True), D(5, 6, None, False)]
    p.write_text("\n".join(json.dumps(r) for r in rows) + '\n{"rec": "cut sho\n[1,2]\n{"mic":"mic1"}\n')
    assert G.read_decisions(p) == rows


def test_exclude_recs_holds_out_tuning_lessons_from_newly_checked_turns():
    dec, gold = [], []
    # 150 turns on a tuning lesson (even with a wrong name there) must not enter the held-out score
    for i in range(150):
        dec.append(D(10.0 * i, 10.0 * i + 2, KA, True, rec=REC))
        gold.append(T(10.0 * i, 10.0 * i + 2, who=KB if i == 0 else KA, rec=REC))
    # 310 newly checked turns over five held-out new lessons
    new = [f"{k}2222222-0000-4000-8000-000000000000" for k in "abcde"]
    for i in range(310):
        dec.append(D(10.0 * i, 10.0 * i + 2, KB, True, rec=new[i % 5]))
        gold.append(T(10.0 * i, 10.0 * i + 2, who=KB, rec=new[i % 5]))
    all_together = G.score(dec, gold)
    assert all_together["passes"] is False and all_together["wrong_names"] == 1
    held_out = G.score(dec, gold, exclude_recs={REC})
    assert held_out["passes"] is True and held_out["excluded_recordings"] == 1
    assert held_out["held_out"] == {"lessons": 5, "passed": 5, "passes": True}
    assert held_out["final_turns"] == 310 and held_out["wrong_names"] == 0 and held_out["precision_pct"] == 100.0
    assert not any(r in json.dumps(held_out) for r in [REC, *new])


def test_four_of_five_held_out_lessons_must_pass_and_a_silent_lesson_is_not_a_pass():
    good = {"right": 20, "wrong": 0, "several_other": 0, "wrong_names": 0, "precision_pct": 100.0}
    silent = {"right": 3, "wrong": 0, "several_other": 0, "wrong_names": 0, "precision_pct": 100.0}
    wrong = {"right": 200, "wrong": 1, "several_other": 0, "wrong_names": 1, "precision_pct": 99.5}
    none = {"right": 0, "wrong": 0, "several_other": 0, "wrong_names": 0, "precision_pct": None}
    of = lambda *rs: G.held_out({str(i): r for i, r in enumerate(rs)})  # noqa: E731
    assert of(good, good, good, good, silent) == {"lessons": 5, "passed": 4, "passes": True}
    assert of(good, good, good, silent, none)["passes"] is False
    assert of(good, good, good, wrong, silent)["passed"] == 3
    assert of(good, good, good, good)["passes"] is False          # four lessons are not five


def test_the_proven_precision_is_lower_than_the_shown_one_until_there_are_enough_names():
    assert G.precision_low_pct(0, 0) is None
    assert G.precision_low_pct(133, 133) == 97.8 and G.precision_low_pct(50, 50) == 94.2
    assert G.precision_low_pct(299, 299) == 99.0 and G.precision_low_pct(299, 300) < 99.0
