"""A suggestion for an unnamed per-mic voice group of 6 s or more (1 Dec 2026): its whole voice is scored with the same
naming rule as a segment, a seat counts only from the mic board (never from taps), and it stays a suggestion the
teacher answers. Made-up vectors only."""
from __future__ import annotations

import numpy as np
import pytest

import attribute as A
import voice
from test_attribute import KIDS, prints_for, unknown_clip

THR = voice.threshold_for("ecapa")


def e(k, noise=0.02, seed=0):
    v = np.zeros(8)
    v[k] = 1.0
    v = v + np.random.default_rng(seed).normal(0, noise, 8)
    return v / np.linalg.norm(v)


def short_clips(vec_of, n=8, mic="mic1", seated=(), hints=()):
    """n clips of 1 s each (too short for a voice to name one alone), one voice."""
    out = []
    for i in range(n):
        r = unknown_clip(10.0 * i, 10.0 * i + 1.0, mic, vec_of(i))
        r["seated_top"], r["hint_top"] = list(seated), list(hints)
        out.append(r)
    return out


def test_many_short_clips_of_one_voice_get_the_groups_suggestion(monkeypatch):
    monkeypatch.setitem(A.SETTINGS, "blind_fraction", 0.0)
    res = short_clips(lambda i: e(1, seed=i))
    gs = A.make_groups(res, rid="rec-1", prints=prints_for([1, 2, 3]), roster=set(KIDS.values()))
    assert len(gs) == 1 and gs[0]["suggested"] == "kid-1" and gs[0]["by_group"] and gs[0]["score"] > THR
    assert gs[0]["guesses"]["ecapa"]["best"] == "kid-1" and all(r["named"] is None for r in res)   # never named


def test_under_group_min_s_or_without_prints_there_is_no_suggestion(monkeypatch):
    monkeypatch.setitem(A.SETTINGS, "blind_fraction", 0.0)
    gs = A.make_groups(short_clips(lambda i: e(1, seed=i), n=5), rid="rec-1", prints=prints_for([1, 2, 3]))
    assert gs[0]["suggested"] is None and "by_group" not in gs[0]                    # 5 s < 6 s
    gs = A.make_groups(short_clips(lambda i: e(1, seed=i)), rid="rec-1")
    assert gs[0]["suggested"] is None


def test_a_child_outside_the_class_or_an_unknown_voice_is_never_suggested(monkeypatch):
    monkeypatch.setitem(A.SETTINGS, "blind_fraction", 0.0)
    res = short_clips(lambda i: e(1, seed=i))
    gs = A.make_groups(res, rid="rec-1", prints=prints_for([1, 2, 3]), roster={"kid-2", "kid-3"})
    assert gs[0]["suggested"] is None
    res = short_clips(lambda i: e(6, seed=i))
    assert A.make_groups(res, rid="rec-1", prints=prints_for([1, 2, 3]))[0]["suggested"] is None


def test_a_seat_counts_from_the_board_but_never_from_taps(monkeypatch):
    monkeypatch.setitem(A.SETTINGS, "blind_fraction", 0.0)
    mixed = lambda i: (lambda v: v / np.linalg.norm(v))(0.64 * e(1, 0.0) + 0.768 * e(5, 0.0))  # noqa: E731
    pr = prints_for([1, 2, 3], noise=0.0)
    gg = A.group_guesses({"ecapa": mixed(0)}, pr, None, set())
    assert THR - A.SETTINGS["seat_bonus"] <= gg["ecapa"]["score"] < THR and gg["ecapa"]["named"] is None
    board = A.make_groups(short_clips(mixed, seated=["kid-1"]), rid="rec-1", prints=pr)
    assert board[0]["seated_by"] == "board" and board[0]["suggested"] == "kid-1"           # the seat tier
    taps = A.make_groups(short_clips(mixed, hints=["kid-1"]), rid="rec-1", prints=pr)
    assert taps[0]["seated_by"] == "taps" and taps[0]["suggested"] is None                 # a guess lowers nothing


def test_a_group_suggestion_can_be_blind():
    import pytest as _p  # noqa: F401
    res = short_clips(lambda i: e(1, seed=i))
    s = dict(A.SETTINGS, blind_fraction=1.0)
    gs = A.make_groups(res, rid="rec-1", s=s, prints=prints_for([1, 2, 3]))
    assert gs[0]["suggested"] is None and gs[0]["blind"] is True and gs[0]["guesses"]["ecapa"]["best"] == "kid-1"
