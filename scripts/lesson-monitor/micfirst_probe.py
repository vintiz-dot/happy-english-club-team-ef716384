"""Naming by MIC first, MEASURED on lessons whose audio is still kept (owner, 10 Dec 2026: "go over those recordings
... find a solution to this mess"). Uploads NOTHING, and saves nothing unless --decisions-file is given. Prints
numbers only: no name, no child id, no word of the lesson, no vector.

  PY scripts/lesson-monitor/micfirst_probe.py <recording id> [<recording id> ...] [--models ecapa,3dspeaker_eres2netv2]

Why: 6 % of the children's speech got a name in the lessons of 1-9 Dec. Voice alone is weak for these children
(a third to a half of their speech is in clips under 1.2 s, which a voice never names; the prints depend on answers
nobody gives). The four Lark transmitters sit among the children, so WHERE a voice is loudest is known for every
clip, however short. The question this file answers, per lesson, with today's engine (segments.py after the bleed fix
of 10 Dec):

  lead        how much child speech stands clearly at ONE mic (seconds by the lead over the next mic, by clip length)
  board       ... and how many children the board seats at that mic (1 = the mic alone names; 2 = a pair to tell apart)
  turns       when the teacher tapped ONE child (speaking board, roll call, daily reading): which mic carried the turn,
              and is it the mic the board gives that child
  mic_first   inside those turns (the truth is known): what "name the child(ren) at the loudest mic" would have said,
              with the seats from the board and with the seats learned from the child's OTHER tapped turns
  voice       per speaker model: are two clips from one mic more alike than two clips from different mics (AUC, by clip
              length); how many voices a mic's clear speech holds; and with the truth known, how often a choice
              between just TWO children (anchors = that lesson's own tapped clips) is right, and among all of them
  today       what today's engine names with the stored voiceprints (this lesson's own samples left out)
  mic_first   (second run, 11 Dec) micfirst.measure exactly as the overnight job would call it: the shadow numbers the
              report will carry, on real lessons, before the rule is merged
  bleed_probe, heard_rule   (second run) the naming-rate thread's bleed_probe.py, when a copy stands beside this file:
              why the teacher's bleed still reads 41-59 dB on four of these lessons, and the cheap figures again
              (child seconds, clear lead, turns heard, how far the turns reach) as its candidate rule sees the lesson
  decisions   (the owner's outside review, 11 Dec) only with --decisions-file PATH: micfirst.decisions, what the rule
              says of each clip outside the children's own turns, one JSON object per line, for the hand-checked
              set's scorer. THAT FILE NAMES CHILDREN (ids and clip times): it is written on the lesson server, for
              the job's account only, and never printed, uploaded or copied off the server. Printed: the count.
  gold        only with --gold-turns N (and --decisions-file): gold_pick.pick chooses N of this run's clips for the
              hand-checked set and sends them to the labelling page with the admin RPC voice_gold_add_turns: the
              recording, the mic, the seconds (on the lesson's clock and on the mic's own stored track) and a
              stratum. No child, no answer of the engine, no audio. --gold-dry-run prints the counts and sends
              nothing. Printed (GOLD_JSON): counts only.

How it runs: exactly the overnight job's download and multimic.prepare (the teacher's file decisions, deleted files,
the same-take rule), into the audio folder (the server's tmpfs), deleted at the end whatever happens. No transcription,
so nothing goes to Groq or Cloudflare. It does NOT call lesson_monitor_begin (that refuses a lesson that already has
a report and would show it as "working"): it reads as the signed-in job account, whose own permissions decide what
it may listen to. The lesson service must be stopped while this runs (both use the job account's sealed sign-in,
and a refresh token works once), as setup_oracle_vm.sh split-lark does.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path.cwd() / "scripts" / "lesson-monitor"))  # run from a copy outside the code folder
import attribute  # noqa: E402
import enrol  # noqa: E402
import pilot_common as pc  # noqa: E402
import rollcall  # noqa: E402
import segments  # noqa: E402
import voice  # noqa: E402

LEAD_CLEAR = 6.0          # attribute.SETTINGS mic_min_excess_db / the engine's "a child at that mic"
LEAD_STRONG = 10.0        # attribute.SETTINGS short_mic_lead_db
EMBED_MIN_S = 0.6         # the engine embeds from 1.0 s; the probe looks at shorter clips too
PAIR_GAP_S = 30.0         # two clips of one mic compared only when this far apart (not two halves of one sentence)
PAIRS_MAX = 4000
CLUSTER_MIN_S = 2.0
CLUSTER_MAX_N = 600
LENS = ("<1.2", "1.2-3", "3+")


# ------------------------------------------------------------------ small helpers (pure)
def len_bucket(d: float) -> str:
    return "<1.2" if d < 1.2 else "1.2-3" if d < 3.0 else "3+"


def lead_bucket(r: dict) -> str:
    if not r.get("mics"):
        return "none"
    v = float(r.get("lead_db") or 0.0)
    return "10+" if v >= LEAD_STRONG else "6-10" if v >= LEAD_CLEAR else "3-6" if v >= 3.0 else "<3"


def dur(r: dict) -> float:
    return float(r["e"]) - float(r["a"])


def mid(r: dict) -> float:
    return (float(r["a"]) + float(r["e"])) / 2.0


def _add(d: dict, k, v: float) -> None:
    d[k] = d.get(k, 0.0) + v


def _round(d):
    if isinstance(d, dict):
        return {k: _round(v) for k, v in d.items()}
    if isinstance(d, (list, tuple)):
        return [_round(v) for v in d]
    if isinstance(d, (float, np.floating)):
        return None if not np.isfinite(d) else round(float(d), 3 if abs(d) < 2 else 1)
    if isinstance(d, np.integer):
        return int(d)
    return d


class Alias:
    """c1, c2, ... for the children of ONE lesson, in the order first met: the output never carries an id."""

    def __init__(self):
        self.ids: dict[str, str] = {}

    def __call__(self, sid) -> str | None:
        if not sid:
            return None
        if sid not in self.ids:
            self.ids[sid] = f"c{len(self.ids) + 1}"
        return self.ids[sid]


# ------------------------------------------------------------------ what the mics say
def lead_table(results: list[dict]) -> dict:
    """Seconds of child speech by clip length and by the top mic's lead over the next mic."""
    out = {b: {} for b in LENS}
    for r in results:
        _add(out[len_bucket(dur(r))], lead_bucket(r), dur(r))
    tot = sum(dur(r) for r in results) or 1.0
    clear = sum(dur(r) for r in results if lead_bucket(r) in ("6-10", "10+"))
    strong = sum(dur(r) for r in results if lead_bucket(r) == "10+")
    return {"seconds": out, "clear_share": clear / tot, "strong_share": strong / tot}


def board_table(results: list[dict]) -> dict:
    """Seconds by how many children the board seats at the clip's top mic, for clips with a clear lead (6 dB) and all
    clips with a mic. seat1 = the mic alone could name; seat2 = a pair to tell apart by voice."""
    out = {"clear": {}, "weak": {}, "no_mic": 0.0}
    for r in results:
        if not r.get("mics"):
            out["no_mic"] += dur(r)
            continue
        n = len(r.get("seated_top") or [])
        k = f"seat{n}" if n < 3 else "seat3+"
        which = "clear" if float(r.get("lead_db") or 0.0) >= LEAD_CLEAR else "weak"
        _add(out[which], k, dur(r))
        if n == 2:
            _add(out[which], "seat2_voiceable" if dur(r) >= 1.2 else "seat2_short", dur(r))
    return out


def board_summary(seats: attribute.Seats, duration_s: float) -> dict:
    per_mic: dict[str, int] = {}
    moved = 0
    for sid, ents in seats.by_child.items():
        m = seats.mic_of(sid, duration_s / 2.0)
        if m:
            per_mic[m] = per_mic.get(m, 0) + 1
        if len({x for _, x in ents if x}) > 1:
            moved += 1
    return {"children": len(seats.by_child), "per_mic_mid_lesson": dict(sorted(per_mic.items())), "children_moved": moved}


# ------------------------------------------------------------------ the tapped turns and the answers (the truth)
def truth_turns(marks: list[dict], duration_s: float, act: dict, answers: list[dict] | None = None) -> list[dict]:
    """[{"child", "a", "b", "kind", "unit"}]: the speaking board's one-child taps ("tap") and the roll call / daily
    reading parts ("read", "talk", "script"), made exactly as multimic.finish makes them; then every span of a voice
    group the teacher answered with ONE child ("answer"). unit: what must not anchor itself, a turn's own number or the
    answered group's key (the old engine put a group's clips together BECAUSE they sounded alike)."""
    plain, rc = rollcall.split_marks(marks)
    out = [{"child": sid, "a": float(a), "b": float(b), "kind": "tap"}
           for sid, a, b in enrol.tap_turns_from_marks(plain, duration_s, act)]
    out += [{"child": t[0], "a": float(t[1]), "b": float(t[2]), "kind": str(t[3])}
            for t in rollcall.turns_ended_by_done(plain, rc, duration_s)]
    out = sorted(out, key=lambda t: t["a"])
    for i, t in enumerate(out):
        t["unit"] = f"t{i}"
    for g in answers or []:
        if g.get("answer") == "child" and g.get("child"):
            out += [{"child": g["child"], "a": float(a), "b": float(b), "kind": "answer", "unit": f"g{g['key']}"}
                    for a, b in g.get("spans") or []]
    return out


def turn_rows(act: dict, seats: attribute.Seats, turns: list[dict], alias: Alias) -> list[dict]:
    rows = []
    for t in turns:
        if t["kind"] == "answer":
            continue
        a, b = t["a"], t["b"]
        d = enrol.turn_mic_detail(act, a, b)
        ev = rollcall.part_evidence(act, a, b)
        bm = seats.mic_of(t["child"], (a + b) / 2.0)
        rows.append({"child": alias(t["child"]), "kind": t["kind"], "at_min": round(a / 60.0, 1), "len_s": round(b - a, 1),
                     "mic": d["mic"], "reason": d["reason"], "share": d["share"], "lead_db": d["lead_db"],
                     "heard_s": d["heard_s"], "teacher_s": d["teacher_s"], "board_mic": bm,
                     "mics_live": ev.get("mics_live"), "room_speech_s": ev.get("room_speech_s")})
    return rows


def turn_summary(rows: list[dict]) -> dict:
    out = {"turns": len(rows), "with_mic": 0, "reasons": {}, "board_known": 0, "mic_is_board_mic": 0,
           "mic_is_other_mic": 0, "children": 0, "children_at_two_mics": 0}
    by_child: dict[str, set] = {}
    for r in rows:
        if r["mic"]:
            out["with_mic"] += 1
            by_child.setdefault(r["child"], set()).add(r["mic"])
            if r["board_mic"]:
                out["board_known"] += 1
                out["mic_is_board_mic" if r["mic"] == r["board_mic"] else "mic_is_other_mic"] += 1
        else:
            _add(out["reasons"], r["reason"] or "?", 1)
    out["children"] = len({r["child"] for r in rows})
    out["children_at_two_mics"] = sum(1 for v in by_child.values() if len(v) > 1)
    return out


def inside(results: list[dict], t: dict) -> list[dict]:
    return [r for r in results if t["a"] <= mid(r) < t["b"]]


def turn_mics(turns: list[dict], act: dict, results: list[dict]) -> list[str | None]:
    """The mic that carried each turn, or None. A tapped turn: enrol.turn_mic (frame by frame, as the voice card).
    An answered span is a clip or two, too short for that: the top mic of its clear clips, by seconds."""
    out = []
    for t in turns:
        if t["kind"] == "answer":
            secs: dict[str, float] = {}
            for r in inside(results, t):
                if r.get("mics") and float(r.get("lead_db") or 0.0) >= enrol.SETTINGS["mic_lead_db"]:
                    _add(secs, r["mics"][0], dur(r))
            out.append(max(secs, key=secs.get) if secs else None)
        else:
            mic, lead = enrol.turn_mic(act, t["a"], t["b"])
            out.append(mic if mic and lead >= enrol.SETTINGS["mic_lead_db"] else None)
    return out


def children_at(bound: list[tuple], mic: str, t: float, skip_unit: str | None = None) -> set[str]:
    """bound: [(child, turn middle, mic, unit)]. The children whose NEAREST turn in time (the unit being scored left
    out) was carried by this mic: the seats a lesson shows by itself."""
    nearest: dict[str, tuple[float, str]] = {}
    for sid, at, m, unit in bound:
        if unit == skip_unit:
            continue
        gap = abs(at - t)
        if sid not in nearest or gap < nearest[sid][0]:
            nearest[sid] = (gap, m)
    return {sid for sid, (_, m) in nearest.items() if m == mic}


def mic_first_truth(results: list[dict], turns: list[dict], seats: attribute.Seats, bound: list[tuple],
                    lead_min: float = LEAD_CLEAR) -> dict:
    """Inside the turns whose child is known: what "the child(ren) at the loudest mic" says, in seconds. right /
    wrong: one child at that mic, the known child or another. set_right / set_wrong: several children there, the known
    child among them or not. unbound: nobody known at that mic. low_lead: no mic led by lead_min. (A classmate who
    calls out during a tapped turn counts as wrong here: the tap is the only truth there is.)
    board: the seats from the mic board. own_turns: the seats from the lesson's OTHER turns (no board needed)."""
    keys = ("right", "wrong", "set_right", "set_wrong", "unbound", "low_lead")
    out = {"board": dict.fromkeys(keys, 0.0), "own_turns": dict.fromkeys(keys, 0.0),
           "board_short_clips": dict.fromkeys(keys, 0.0), "own_turns_short_clips": dict.fromkeys(keys, 0.0)}
    for t in turns:
        sid = t["child"]
        for r in inside(results, t):
            d = dur(r)
            ok = bool(r.get("mics")) and float(r.get("lead_db") or 0.0) >= lead_min
            for name, who in (("board", seats.at(r["mics"][0], mid(r)) if ok else set()),
                              ("own_turns", children_at(bound, r["mics"][0], mid(r), t["unit"]) if ok else set())):
                k = "low_lead" if not ok else "unbound" if not who else \
                    ("right" if who == {sid} else "wrong") if len(who) == 1 else \
                    "set_right" if sid in who else "set_wrong"
                out[name][k] += d
                if d < 1.2:
                    out[name + "_short_clips"][k] += d
    return out


def own_turns_reach(results: list[dict], bound: list[tuple], lead_min: float = LEAD_CLEAR) -> dict:
    """Over the WHOLE lesson: the seconds of child speech at a mic where the lesson's own turns put exactly one
    child ("one"), several ("several") or nobody ("nobody"); low_lead: no mic led by lead_min. No truth here: it says
    how far the turns reach, not whether the name would be right (mic_first says that, inside the turns)."""
    out = {"all": dict.fromkeys(("one", "several", "nobody", "low_lead"), 0.0),
           "short_clips": dict.fromkeys(("one", "several", "nobody", "low_lead"), 0.0),
           "children_bound": len({b[0] for b in bound})}
    for r in results:
        if not (r.get("mics") and float(r.get("lead_db") or 0.0) >= lead_min):
            k = "low_lead"
        else:
            n = len(children_at(bound, r["mics"][0], mid(r)))
            k = "nobody" if n == 0 else "one" if n == 1 else "several"
        out["all"][k] += dur(r)
        if dur(r) < 1.2:
            out["short_clips"][k] += dur(r)
    return out


def answer_check(results: list[dict], answers: list[dict] | None) -> dict:
    """The old report's voice groups by the teacher's answer: their seconds, and how many of those seconds TODAY's
    engine still takes for child speech (a group answered "teacher" should mostly be gone since the bleed fix)."""
    out: dict[str, dict] = {}
    for g in answers or []:
        row = out.setdefault(str(g.get("answer")), {"groups": 0, "span_s": 0.0, "child_speech_now_s": 0.0})
        row["groups"] += 1
        for a, b in g.get("spans") or []:
            row["span_s"] += float(b) - float(a)
            row["child_speech_now_s"] += sum(max(0.0, min(float(b), r["e"]) - max(float(a), r["a"])) for r in results)
    return out


# ------------------------------------------------------------------ what the voices say
def _auc(pos: np.ndarray, neg: np.ndarray) -> float | None:
    """P(a same-mic pair is more alike than a cross-mic pair)."""
    if len(pos) < 20 or len(neg) < 20:
        return None
    allv = np.concatenate([pos, neg])
    ranks = allv.argsort().argsort().astype(np.float64) + 1.0
    return float((ranks[: len(pos)].sum() - len(pos) * (len(pos) + 1) / 2.0) / (len(pos) * len(neg)))


def pair_stats(rows: list[dict], rng) -> dict:
    """rows: [{"v", "mic", "t", "d", "single"}] (clear-lead clips). Same mic (30 s apart) against different mics."""
    out = {}
    n = len(rows)
    if n < 10:
        return out
    V = np.array([r["v"] for r in rows])
    mic = np.array([r["mic"] for r in rows])
    t = np.array([r["t"] for r in rows])
    d = np.array([r["d"] for r in rows])
    single = np.array([bool(r["single"]) for r in rows])
    i = rng.integers(0, n, size=60000)
    j = rng.integers(0, n, size=60000)
    keep = (i != j) & (np.abs(t[i] - t[j]) >= PAIR_GAP_S)
    i, j = i[keep], j[keep]
    cos = np.einsum("ij,ij->i", V[i], V[j])
    same = mic[i] == mic[j]
    shortest = np.minimum(d[i], d[j])
    for name, sel in (("<1.2", shortest < 1.2), ("1.2-3", (shortest >= 1.2) & (shortest < 3.0)), ("3+", shortest >= 3.0)):
        pos, neg = cos[sel & same][:PAIRS_MAX], cos[sel & ~same][:PAIRS_MAX]
        one = cos[sel & same & single[i]][:PAIRS_MAX]
        row = {"same_mic_pairs": int(len(pos)), "cross_mic_pairs": int(len(neg))}
        if len(pos):
            row["same_mic_median"] = float(np.median(pos))
        if len(neg):
            row["cross_mic_median"] = float(np.median(neg))
            row["cross_mic_p95"] = float(np.percentile(neg, 95))
        row["auc"] = _auc(pos, neg)
        if len(one) >= 20:
            row["one_child_mic_median"] = float(np.median(one))
            row["one_child_mic_auc"] = _auc(one, neg)
            if len(neg):
                row["one_child_mic_over_cross_p95"] = float((one > np.percentile(neg, 95)).mean())
        out[name] = row
    return out


def mic_voices(rows: list[dict], rng) -> dict:
    """Per mic, its clear clips of CLUSTER_MIN_S or more: how many voices the clustering finds at three joining bars
    (the engine's 0.40, then looser), as the share of seconds in the biggest one and two groups."""
    out = {}
    for m in sorted({r["mic"] for r in rows}):
        rs = [r for r in rows if r["mic"] == m and r["d"] >= CLUSTER_MIN_S]
        if len(rs) > CLUSTER_MAX_N:
            rs = [rs[k] for k in sorted(rng.choice(len(rs), CLUSTER_MAX_N, replace=False))]
        row = {"clips": len(rs), "seconds": sum(r["d"] for r in rs), "seated": max((r["seated_n"] for r in rs), default=0)}
        if len(rs) >= 8:
            V = np.array([r["v"] for r in rs])
            w = np.array([r["d"] for r in rs])
            for bar in (0.40, 0.55, 0.70):
                labs = np.array(voice.cluster(V, bar))
                secs = sorted((float(w[labs == k].sum()) for k in set(labs.tolist())), reverse=True)
                tot = sum(secs) or 1.0
                cum, k90 = 0.0, 0
                for s_ in secs:
                    cum += s_
                    k90 += 1
                    if cum >= 0.9 * tot:
                        break
                row[f"bar{bar:.2f}"] = {"groups": len(secs), "top1": secs[0] / tot, "top2": sum(secs[:2]) / tot, "k90": k90}
        out[m] = row
    return out


def closed_set(truth: list[dict]) -> dict:
    """truth: [{"v", "child", "turn", "d"}] clips inside tapped turns. For each clip, anchors = the mean of each
    child's OTHER truth clips. nway: nearest of all children. pair: against each other child, one at a time (the share
    of those two-way choices that are right). both in seconds by clip length. other_turn: the same, but the clip's own
    child is anchored only by clips of that child's OTHER turns (another moment of the lesson; children with one turn
    are left out)."""
    out = {}
    kids = sorted({r["child"] for r in truth})
    if len(kids) < 2:
        return out
    # each child's usual mic among their truth clips: a pair at ONE mic shares the channel, so only the voice can
    # tell them apart (pair_same_mic); a pair at two mics may be helped by the mics sounding different
    home: dict[str, str | None] = {}
    for k in kids:
        secs: dict[str, float] = {}
        for x in truth:
            if x["child"] == k and x.get("mic"):
                _add(secs, x["mic"], x["d"])
        home[k] = max(secs, key=secs.get) if secs else None
    for mode in ("other_clip", "other_turn"):
        acc = {b: {"clips": 0, "seconds": 0.0, "nway_right_s": 0.0, "pair_right": 0.0, "pair_n": 0.0,
                   "same_right": 0.0, "same_n": 0.0} for b in LENS}
        for i, r in enumerate(truth):
            cents = {}
            for k in kids:
                vs = [x["v"] * x["d"] for j, x in enumerate(truth) if x["child"] == k and j != i
                      and not (mode == "other_turn" and k == r["child"] and x["turn"] == r["turn"])]
                if vs:
                    cents[k] = voice.unit(np.sum(vs, axis=0))
            if r["child"] not in cents or len(cents) < 2:
                continue
            sc = {k: float(c @ r["v"]) for k, c in cents.items()}
            b = acc[len_bucket(r["d"])]
            b["clips"] += 1
            b["seconds"] += r["d"]
            if max(sc, key=sc.get) == r["child"]:
                b["nway_right_s"] += r["d"]
            for k, v in sc.items():
                if k != r["child"]:
                    won = r["d"] if sc[r["child"]] > v else 0.0
                    b["pair_n"] += r["d"]
                    b["pair_right"] += won
                    if home.get(k) and home.get(k) == home.get(r["child"]):
                        b["same_n"] += r["d"]
                        b["same_right"] += won
        out[mode] = {b: {"clips": v["clips"], "seconds": v["seconds"],
                         "nway_right": v["nway_right_s"] / v["seconds"] if v["seconds"] else None,
                         "pair_right": v["pair_right"] / v["pair_n"] if v["pair_n"] else None,
                         "pair_same_mic_right": v["same_right"] / v["same_n"] if v["same_n"] else None,
                         "pair_same_mic_s": v["same_n"]}
                     for b, v in acc.items()}
    out["children"] = len(kids)
    return out


def voice_part(results: list[dict], turns: list[dict], mics_of: list, model: str, seed: int = 0) -> dict:
    """mics_of: the mic that carried each turn (turn_mics). A clip inside a turn is taken as that child's only when it
    stands at the turn's own mic (a classmate calling out from another mic is not the tapped child)."""
    rng = np.random.default_rng(seed)
    rows, truth = [], []
    for r in results:
        v = (r.get("vecs") or {}).get(model)
        if v is None or not r.get("mics"):
            continue
        v = np.asarray(v, dtype=np.float64)
        if float(r.get("lead_db") or 0.0) >= LEAD_CLEAR:
            rows.append({"v": v, "mic": r["mics"][0], "t": mid(r), "d": dur(r), "seated_n": len(r.get("seated_top") or []),
                         "single": len(r.get("seated_top") or []) == 1})
        for t, m in zip(turns, mics_of):
            if t["a"] <= mid(r) < t["b"]:
                if m == r["mics"][0]:
                    truth.append({"v": v, "child": t["child"], "turn": t["unit"], "d": dur(r), "mic": m})
                break
    return {"clear_clips": len(rows), "pairs": pair_stats(rows, rng), "per_mic": mic_voices(rows, rng),
            "truth_clips": len(truth), "truth": closed_set(truth)}


# ------------------------------------------------------------------ one lesson, from arrays (pure: the tests call this)
def analyse(results: list[dict], act: dict, teacher_spans: list, seats: attribute.Seats, turns: list[dict],
            duration_s: float, models: list[str], answers: list[dict] | None = None) -> dict:
    alias = Alias()
    sp = attribute.speaking_seconds(results, teacher_spans)
    by_len = {b: {"clips": 0, "seconds": 0.0} for b in LENS}
    tiers: dict[str, float] = {}
    for r in results:
        b = by_len[len_bucket(dur(r))]
        b["clips"] += 1
        b["seconds"] += dur(r)
        if r.get("named"):
            _add(tiers, r.get("tier") or "?", dur(r))
    child_s = sum(dur(r) for r in results)
    rows = turn_rows(act, seats, turns, alias)
    mics_of = turn_mics(turns, act, results)
    bound = [(t["child"], (t["a"] + t["b"]) / 2.0, m, t["unit"]) for t, m in zip(turns, mics_of) if m]
    out = {
        "minutes": duration_s / 60.0,
        "speech": {"child_s": child_s, "clips": len(results), "by_len": by_len, "teacher_s": sp["teacher_s"],
                   "over_teacher_s": sp["overlap_s"], "bleed_db": act.get("bleed")},
        "today": {"named_s": sp["named_s"], "named_share": sp["named_s"] / child_s if child_s else None,
                  "children_named": len(sp["children_s"]), "by_tier": tiers},
        "lead": lead_table(results),
        "board": dict(board_summary(seats, duration_s), seconds=board_table(results)),
        "turns": {"summary": turn_summary(rows), "rows": rows,
                  "answer_spans": sum(1 for t in turns if t["kind"] == "answer"),
                  "answer_children": len({t["child"] for t in turns if t["kind"] == "answer"})},
        "mic_first": mic_first_truth(results, turns, seats, bound),
        "own_turns_reach": own_turns_reach(results, bound),
        "old_answers": answer_check(results, answers),
        "voice": {m: voice_part(results, turns, mics_of, m) for m in models},
    }
    return _round(out)


# ------------------------------------------------------------------ the server's copy
def _download(api, rid: str, folder: Path, log) -> tuple[dict, dict, tuple, bool]:
    """(row, chunks by track, lesson window, teacher track there?) with room16k.wav / teacher16k.wav in folder, as
    nightly.process_one makes them."""
    import audio
    import multimic
    import plan
    rec = (api.select("class_recordings", {"id": f"eq.{rid}", "select": "*"}) or [None])[0]
    if not rec:
        raise RuntimeError("recording_not_found")
    row = dict(rec, recording_id=rec["id"])
    chunks = api.select("class_recording_chunks", {
        "recording_id": f"eq.{rid}", "select": "track,seq,storage_path,byte_size,sha256,t_start_ms,t_end_ms,confirmed_at",
        "order": "track.asc,seq.asc"})
    chunks = [c for c in chunks if c.get("confirmed_at")]
    by, problems = plan.check_chunks(chunks)
    for t in by:
        by[t] = sorted(by[t], key=lambda c: int(c["seq"]))
    if not by.get("room"):
        raise RuntimeError("no_room_track")
    use_teacher = bool(by.get("teacher"))
    try:
        multimic.mark_deleted(api, rid, by)
    except Exception as e:  # noqa: BLE001
        log(f"{rid} deleted files not read: {type(e).__name__}")
    locate = getattr(api, "locate", None)
    if locate is not None:
        locate([c["storage_path"] for t in ("room", "teacher") if t == "room" or use_teacher for c in by[t]]
               + [c["storage_path"] for m in segments.MICS for c in by.get(m) or [] if not c.get("deleted")])
    window = plan.lesson_window(row)
    n = 0
    for track in ("room", "teacher"):
        if track == "teacher" and not use_teacher:
            continue
        j = audio.TrackJoiner(window, pc.out(folder / f"{track}16k.wav"))
        try:
            for c in by[track]:
                data = api.download(c["storage_path"])
                if len(data) != int(c["byte_size"]) or hashlib.sha256(data).hexdigest() != c["sha256"]:
                    raise ValueError("chunk_hash_mismatch")
                n += len(data)
                j.add(data, int(c["t_start_ms"]))
        finally:
            j.close()
    log(f"{rid} room{' + teacher' if use_teacher else ''}: {n // 1_000_000} MB; lesson {int(window[1] - window[0])} s")
    return row, by, window, use_teacher


def old_answers(api, rid: str) -> list[dict]:
    """The teacher's answers on the lesson's latest report: [{"key", "answer", "child", "spans"}] for the ordinary
    voice groups (an enrolment or roll-call group is a tapped turn already). [] on any error."""
    try:
        reps = api.select("lesson_monitor_reports", {"recording_id": f"eq.{rid}", "select": "id,made_at,groups:body->voice->groups",
                                                      "order": "made_at.desc", "limit": "1"}) or []
        if not reps:
            return []
        rows = api.select("lesson_monitor_voice_groups", {"report_id": f"eq.{reps[0]['id']}", "answer": "not.is.null",
                                                           "select": "group_key,answer,student_id,kind"}) or []
        spans = {g.get("key"): g.get("spans") or [] for g in reps[0].get("groups") or [] if isinstance(g, dict)}
        return [{"key": r["group_key"], "answer": r["answer"], "child": r.get("student_id"),
                 "spans": spans.get(r["group_key"], [])} for r in rows if (r.get("kind") or "voice") == "voice"]
    except Exception as e:  # noqa: BLE001
        print(f"{rid} old answers not read: {type(e).__name__}", flush=True)
        return []


def live_turns(marks: list[dict], duration_s: float, act: dict, allowed: set[str]) -> tuple[list, list]:
    """(taps, roll-call / reading parts) exactly as multimic.finish makes them."""
    plain, rc = rollcall.split_marks(marks)
    taps = enrol.tap_turns_from_marks(plain, duration_s, act)
    rturns = [t for t in rollcall.turns_ended_by_done(plain, rc, duration_s) if t[0] in allowed]
    return taps, rturns


def outside(results: list[dict], taps: list, rturns: list) -> list[dict]:
    spans = [(float(t[1]), float(t[2])) for t in list(taps) + list(rturns)]
    return [r for r in results if not any(a <= mid(r) < b for a, b in spans)]


def shadow_part(results: list[dict], lk, marks: list[dict], seats, tracks: dict, embs: dict, allowed: set[str],
                decided: list | None = None, rid: str | None = None) -> dict:
    """micfirst.measure as the overnight job would call it. The job embeds clips from attribute's embed_min_s up, so
    the vectors this probe made for shorter clips are left out: micfirst makes the ones it needs itself.
    decided: a list to fill with micfirst.decisions for this lesson (rows that name children: for keep_decisions
    only, never for the printed numbers)."""
    import micfirst
    floor = attribute.SETTINGS["embed_min_s"]
    live = [r if dur(r) >= floor else dict(r, vecs={}) for r in results]
    taps, rturns = live_turns(marks, lk.duration_s, lk.act, allowed)
    rest = outside(live, taps, rturns)
    t = time.time()
    ready = micfirst.prepare(live, rest, lk.act, taps, rturns, seats, tracks, embs, lk.teacher_spans, allowed)
    out = micfirst.measure(live, rest, lk.act, taps, rturns, seats, ready=ready) or {}
    if decided is not None:
        decided.extend(micfirst.decisions(live, seats, ready, rec=rid))
    return dict(out, seconds_taken=round(time.time() - t))


def mic_clock(lk, rows: list[dict]) -> int:
    """ma / me on each decisions row: the clip's start and end on the clock of its mic's own STORED track (the track
    as the server joined it: its files end to end), from the lesson's alignment (multimic.Lark.fits, align.Fit.
    mic_time: a per-file fit gives file offset + the file's own map, and NaN where no file of that mic belongs).
    The labelling page plays the microphone itself from ma to me. None when the mic's file did not line up there:
    such a clip is not sent to the hand-checked set. Returns how many rows got both."""
    fits = getattr(lk, "fits", None) or {}
    n = 0
    for r in rows:
        r["ma"] = r["me"] = None
        f = fits.get(r.get("mic"))
        if f is None:
            continue
        x = np.asarray(f.mic_time(np.array([r["a"], r["e"]], dtype=np.float64)), dtype=np.float64)
        if np.isfinite(x).all() and x[0] >= 0 and x[1] > x[0]:
            r["ma"], r["me"] = round(float(x[0]), 2), round(float(x[1]), 2)
            n += 1
    return n


_CODE = re.compile(r"^[a-z][a-z0-9_]{0,31}$")


def _counts(d) -> dict:
    """The numbers of an RPC's answer and nothing else: {"added": n, "already": n, "refused": {reason: n}} keeps its
    counts (one level down too), under keys that are plain short codes; any text it carries is dropped."""
    out = {}
    for k, v in (d.items() if isinstance(d, dict) else ()):
        if not isinstance(k, str) or not _CODE.match(k):
            continue
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            out[k] = v
        elif isinstance(v, dict):
            out[k] = {kk: vv for kk, vv in v.items() if isinstance(kk, str) and _CODE.match(kk)
                      and isinstance(vv, (int, float)) and not isinstance(vv, bool)}
    return out


def _sum_counts(a: dict, b: dict) -> dict:
    out = dict(a)
    for k, v in b.items():
        out[k] = _sum_counts(out.get(k) or {}, v) if isinstance(v, dict) else (out.get(k) or 0) + v
    return out


def send_gold(api, rows: list[dict], n: int, named_min: int, dry_run: bool, batch: int = 2000) -> dict:
    """Pick the turns for the hand-checked set from this run's decisions rows and send them. Returns counts only
    (what GOLD_JSON prints). The turns carry no child and no answer; the rows never leave this process."""
    import gold_pick
    turns, counts = gold_pick.pick(rows, n, named_min)
    by: dict[str, int] = {}
    for t in turns:
        by[str(t["rec"])[:8]] = by.get(str(t["rec"])[:8], 0) + 1
    out = dict(counts, by_lesson=by, sent=0, dry_run=bool(dry_run))
    if dry_run or not turns:
        return out
    answer: dict = {}
    for i in range(0, len(turns), batch):
        try:
            res = api.rpc("voice_gold_add_turns", {"p_turns": turns[i: i + batch]})
        except Exception as e:  # noqa: BLE001 - say that it failed and how far it got; never the server's message
            out["error"] = f"{type(e).__name__} after {out['sent']} sent"
            break
        out["sent"] += len(turns[i: i + batch])
        # voice_gold_add_turns answers {"added": n, "already": n, "refused": {reason: n}}: summed over the batches
        answer = _sum_counts(answer, _counts(res))
    if answer:
        out["answer"] = answer
    return out


def keep_decisions(path: Path, rid: str, rows: list[dict]) -> int:
    """This lesson's rows into the decisions file, one JSON object per line, replacing the lesson's earlier rows (a
    second run of a lesson never doubles it). The file names children: it is made for its owner only (0600), in a
    folder on the lesson server, and written whole beside itself first so a stopped run leaves the old file."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    old = []
    if path.exists():
        for ln in path.read_text().splitlines():
            try:
                if json.loads(ln).get("rec") != rid:
                    old.append(ln)
            except ValueError:  # a line cut short by a stopped run
                continue
    tmp = path.with_name(path.name + ".part")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.writelines(ln + "\n" for ln in old + [json.dumps(r, separators=(",", ":")) for r in rows])
    os.replace(tmp, path)
    return len(rows)


def teacher_part(lk, folder: Path, tracks: dict, marks: list[dict], seats, klass, allowed: set[str],
                 use_teacher: bool, log) -> dict:
    """{"bleed_probe": the naming-rate thread's figures, "heard_rule": this probe's cheap figures as its candidate
    rule ("heard") sees the lesson}; {} when no copy of bleed_probe.py stands beside this file."""
    try:
        import bleed_probe
    except ImportError:
        return {}
    import micfirst
    import multimic
    out: dict = {}
    room = multimic._read(folder / "room16k.wav")
    every = dict(tracks, room=room)
    if use_teacher:
        tch = multimic._read(folder / "teacher16k.wav")
        n = len(room)
        every["teacher"] = tch[:n] if len(tch) >= n else np.concatenate([tch, np.zeros(n - len(tch), np.float32)])
    taps, rturns = live_turns(marks, lk.duration_s, lk.act, allowed)
    out["bleed_probe"] = bleed_probe.measure(every, lk.act, [(float(t[1]), float(t[2])) for t in taps + rturns])
    del every, room
    act2 = bleed_probe.act_with(lk.act, "heard")
    if act2 is None:
        out["heard_rule"] = None
        return out
    segs = segments.child_segments(act2)
    tsp = segments.teacher_segments(act2)
    res = attribute.attribute(segs, tracks, {}, {}, seats, klass)          # no model: levels and seats only
    sp = attribute.speaking_seconds(res, tsp)
    taps2, rturns2 = live_turns(marks, lk.duration_s, act2, allowed)
    turns = truth_turns(marks, lk.duration_s, act2)
    rows = turn_rows(act2, seats, turns, Alias())
    child_s = sum(dur(r) for r in res)
    mf = micfirst.measure(res, outside(res, taps2, rturns2), act2, taps2, rturns2, seats) or {}
    out["heard_rule"] = _round({
        "bleed_db": act2.get("bleed"), "child_s": child_s, "clips": len(res), "teacher_s": sp["teacher_s"],
        "over_teacher_s": sp["overlap_s"], "lead": lead_table(res), "turns": turn_summary(rows),
        "in_turns_s": sum(dur(r) for r in res if any(t["a"] <= mid(r) < t["b"] for t in turns)),
        "mic_first": {k: mf.get(k) for k in ("turns", "children", "board", "passed_mics", "reach")}})
    log(f"heard rule: {len(segs)} child segments, {len(tsp)} teacher stretches")
    return out


def measure(api, rid: str, embs: dict, log=print, embed_min_s: float = EMBED_MIN_S,
            decisions_file: Path | None = None, rows_out: list | None = None) -> dict:
    import multimic
    t0 = time.time()
    decided: list | None = [] if decisions_file else None
    folder = pc.out(pc.audio_dir() / f"probe-{rid}")
    try:
        row, by, window, use_teacher = _download(api, rid, folder, log)
        lk = multimic.prepare(api, row, by, window, folder, None, folder / "room16k.wav",
                              folder / "teacher16k.wav" if use_teacher else None, log=log)
        if lk is None or not lk.ok:
            return {"rid": rid[:8], "error": "no_mic_track_lined_up",
                    "rejected": (lk.alignment.get("rejected") if lk is not None else None)}
        tracks = {m: multimic._read(p) for m, p in lk.aligned.items()}
        allowed = {r["student_id"] for r in (api.rpc("lesson_monitor_voiceprint_allowed") or [])}
        klass = multimic.roster(api, row)
        seats = multimic.seats_in_lesson(multimic.mic_map(api, row), row, window)
        marks = multimic.read_marks(api, row, window)
        prints = multimic.prints_for(list(embs), allowed, voice.SETTINGS["enrol_min_s"], exclude_rid=rid)
        t1 = time.time()
        try:
            results = attribute.attribute(lk.child_segs, tracks, embs, prints, seats, klass,
                                          s=dict(attribute.SETTINGS, embed_min_s=embed_min_s))
        except Exception as e:  # noqa: BLE001 - a model that cannot take a 0.6 s clip: the engine's own floor
            log(f"{rid} short clips not embedded ({type(e).__name__}); using the engine's floor")
            results = attribute.attribute(lk.child_segs, tracks, embs, prints, seats, klass)
        answers = old_answers(api, rid)
        turns = truth_turns(marks, lk.duration_s, lk.act, answers)
        out = analyse(results, lk.act, lk.teacher_spans, seats, turns, lk.duration_s, list(embs), answers)
        t2 = time.time()
        for name, part in (("mic_first", lambda: {"mic_first": shadow_part(results, lk, marks, seats, tracks, embs, allowed,
                                                                           decided, rid)}),
                           ("teacher", lambda: teacher_part(lk, folder, tracks, marks, seats, klass, allowed,
                                                            use_teacher, log))):
            try:
                out.update(part())
            except Exception as e:  # noqa: BLE001 - one part failing never loses the lesson's other numbers
                import traceback
                f = traceback.extract_tb(e.__traceback__)[-1]
                out[name + "_error"] = f"{type(e).__name__} at {Path(f.filename).name}:{f.lineno}"
        if decisions_file and "mic_first_error" not in out:
            try:
                lined_up = mic_clock(lk, decided or [])
                out["decisions"] = {"kept": keep_decisions(decisions_file, rid, decided or []),
                                    "named": sum(1 for r in decided or [] if r["named"]), "with_mic_clock": lined_up}
                if rows_out is not None:
                    rows_out.extend(decided or [])
            except Exception as e:  # noqa: BLE001 - the numbers are still worth having
                out["decisions_error"] = type(e).__name__
        del tracks
        files = [ln for t in (lk.alignment.get("tracks") or {}).values() if isinstance(t, dict) for ln in t.get("files") or []]
        out.update(rid=rid[:8], date=str(row.get("session_date")), mics=sorted(lk.aligned),
                   mics_rejected=lk.alignment.get("rejected") or {},
                   files={"all": len(files), "left_out": sum(1 for f in files if not f.get("ok")),
                          "same_take": sum(1 for f in files if f.get("same_take"))},
                   prints={"children": len((prints.get(voice.SETTINGS["shown_model"]) or {}))},
                   roster=len(klass or []), marks=len(marks),
                   embed_min_s=embed_min_s,
                   timing_s={"prepare": round(t1 - t0), "voices": round(t2 - t1), "second_run_parts": round(time.time() - t2)})
        return out
    finally:
        shutil.rmtree(folder, ignore_errors=True)


def load_models(names: list[str] | None) -> dict:
    import embedders
    shown = voice.SETTINGS["shown_model"]
    want = [shown] + [n for n in (names or []) if n != shown]
    out = {}
    for nm in want:
        try:
            out[nm] = embedders.load(nm)
        except Exception as e:  # noqa: BLE001
            if nm == shown:
                raise
            print(f"  model {nm} not loaded: {type(e).__name__}")
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("recordings", nargs="+")
    ap.add_argument("--models", default="3dspeaker_eres2netv2")
    ap.add_argument("--embed-min-s", type=float, default=EMBED_MIN_S,
                    help="the shortest clip given a voice vector (the overnight job's own floor is 1.0)")
    ap.add_argument("--decisions-file", type=Path, default=None,
                    help="keep micfirst.decisions per clip in this file ON THE SERVER (it names children; never "
                         "copy it off the server). Left out: nothing is saved.")
    ap.add_argument("--gold-turns", type=int, default=0,
                    help="send this many of this run's clips to the hand-checked set (needs --decisions-file)")
    ap.add_argument("--gold-named-min", type=int, default=200,
                    help="of those, at least this many clips the rule would name today")
    ap.add_argument("--gold-dry-run", action="store_true", help="pick and print the counts; send nothing")
    a = ap.parse_args(argv)
    if a.gold_turns and not a.decisions_file:
        ap.error("--gold-turns needs --decisions-file: the scorer must read the same run's answers")
    pc.check_root()
    import supa
    embs = load_models([m for m in a.models.split(",") if m])
    api = supa.open_api(False)
    print(f"models: {', '.join(embs)}", flush=True)
    rows: list = []
    for rid in a.recordings:
        try:
            out = measure(api, rid, embs, embed_min_s=a.embed_min_s, decisions_file=a.decisions_file,
                          rows_out=rows if a.gold_turns else None)
        except Exception as e:  # noqa: BLE001 - one lesson failing never stops the others; a code location, no message
            import traceback
            f = traceback.extract_tb(e.__traceback__)[-1]
            out = {"rid": rid[:8], "error": f"{type(e).__name__} at {Path(f.filename).name}:{f.lineno}"}
        print("PROBE_JSON " + json.dumps(out, separators=(",", ":")), flush=True)
    if a.gold_turns:
        try:
            gold = send_gold(api, rows, a.gold_turns, a.gold_named_min, a.gold_dry_run)
        except Exception as e:  # noqa: BLE001
            import traceback
            f = traceback.extract_tb(e.__traceback__)[-1]
            gold = {"error": f"{type(e).__name__} at {Path(f.filename).name}:{f.lineno}"}
        print("GOLD_JSON " + json.dumps(gold, separators=(",", ":")), flush=True)
    left = [p for p in pc.files_under(pc.audio_dir()) if "probe-" in str(p)] if pc.audio_dir().exists() else []
    print(f"audio copies deleted ({len(left)} probe files left)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
