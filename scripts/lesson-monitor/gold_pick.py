"""Which turns go to the hand-checked set (the owner's outside review, 11 Dec 2026: "the system must earn the right to
name a child", on 300 turns two people label without seeing the engine's answer; at least 99 % of the names right
and none wrong before the mic-first rule may name).

Pure: rows in, turns out. The rows are micfirst.decisions (one per clip OUTSIDE the children's own turns and per voice
model; they name children and stay on the lesson server). The turns that leave for the labelling page carry NO child
and NO answer: {"rec", "mic", "a", "e", "stratum", "ma", "me"}. micfirst_probe.py --gold-turns sends them with the
admin RPC voice_gold_add_turns (the tables, the labelling page and the scorer are the thread "Raise voice recognition
naming rate").

How the pick is made, and why:
  * A turn is one clip of the lesson: the scorer finds the rule's answer for it by the same mic and the same seconds.
    Clips inside a roll-call, reading or tapped turn never appear in the rows (they are the enrolment clips; a test
    that used them would mark its own homework), so none is ever picked.
  * Only a clip whose mic FILE lined up is sent: ma / me, the same moment on that mic's stored track, let the labeller
    hear the microphone itself. On the room track alone the teacher or a louder classmate can cover the child the mic
    carried, and the bar is ZERO wrong names: one such label would fail a right name.
  * named_min of the turns are clips the rule would name today (by either voice model): the bar is judged on named
    clips only, and a set with few of them proves little. They are spread over lessons, children and clip lengths, one
    at a time from each, so no lesson and no loud child fills the set.
  * The rest are the hard cases, on purpose, an equal share of each stratum (one stratum per clip, the first that
    fits): low_lead (no mic clearly leads), many_mic (three or more children at the mic), teacher_near (the voices
    said teacher), short (under 1.2 s), shared_mic (two children), one_child_mic (the mic says who, the voice did
    not agree), other (a clear mic where nobody is known).
  * Seeded: the same rows give the same turns, so a second run of a lesson adds nothing new by chance.
"""
from __future__ import annotations

import random

STRATA = ("low_lead", "many_mic", "teacher_near", "short", "shared_mic", "one_child_mic", "other")
SETTINGS = {
    "min_s": 0.4,             # voice_gold_add_turns takes 0.4 to 30 s
    "max_s": 30.0,            # a longer clip is sent as its first 30 s (the scorer's half rule still finds it)
    "mic_time_tol_s": 0.5,    # (me - ma) against (e - a): further apart and the RPC refuses the row ("mic_time")
    "many_children": 3,       # micfirst.SETTINGS many_children
    "short_band": "under_1.2s",
    "seed": 20261211,
}


def stratum(row: dict, s: dict = SETTINGS) -> str:
    """One stratum per clip, the first that fits, from one model's decisions row."""
    if row.get("check") == "low_lead":
        return "low_lead"
    if int(row.get("cands") or 0) >= s["many_children"]:
        return "many_mic"
    if row.get("check") == "teacher" or row.get("who") == "T":
        return "teacher_near"
    if row.get("band") == s["short_band"]:
        return "short"
    if row.get("rule") == "voice":
        return "shared_mic"
    if row.get("rule") == "mic":
        return "one_child_mic"
    return "other"


def clips(rows: list[dict], model: str | None = "shown", s: dict = SETTINGS) -> tuple[list[dict], dict]:
    """(clips that may be sent, {reason: clips left out}). One entry per clip, from every model's rows for it:
    stratum from `model`'s row (any row when that model has none: a lesson with no voice at all), named = the rule
    names it under ANY model, who = whose it would be (only to spread the pick; it never leaves this module)."""
    by: dict[tuple, dict] = {}
    for r in rows:
        key = (r.get("rec"), r.get("mic"), r.get("a"), r.get("e"))
        c = by.setdefault(key, {"rec": r.get("rec"), "mic": r.get("mic"), "a": r.get("a"), "e": r.get("e"),
                                "ma": r.get("ma"), "me": r.get("me"), "band": r.get("band"), "named": False,
                                "who": None, "_row": None})
        if r.get("named"):
            c["named"] = True
            c["who"] = c["who"] or r.get("who")
        if c["_row"] is None or r.get("model") == model:
            c["_row"] = r
    out, left = [], {}
    for c in by.values():
        c["stratum"] = stratum(c.pop("_row"), s)
        why = None
        if not c["rec"] or not c["mic"] or c["a"] is None or c["e"] is None:
            why = "no_mic"
        elif float(c["e"]) - float(c["a"]) < s["min_s"]:
            why = "too_short"
        elif c["ma"] is None or c["me"] is None:
            why = "file_not_lined_up"
        elif abs((float(c["me"]) - float(c["ma"])) - (float(c["e"]) - float(c["a"]))) > s["mic_time_tol_s"]:
            why = "mic_time"
        if why:
            left[why] = left.get(why, 0) + 1
        else:
            out.append(c)
    return out, left


def _spread(items: list[dict], key, rng: random.Random, k: int) -> list[dict]:
    """k of the items, one at a time from each group in turn (groups in a seeded order, each group shuffled)."""
    groups: dict = {}
    for it in sorted(items, key=lambda c: (str(c["rec"]), str(c["mic"]), float(c["a"]))):   # the order rows came in must not matter
        groups.setdefault(key(it), []).append(it)
    order = sorted(groups, key=str)
    rng.shuffle(order)
    for g in order:
        rng.shuffle(groups[g])
    out: list[dict] = []
    while len(out) < k and any(groups[g] for g in order):
        for g in order:
            if groups[g] and len(out) < k:
                out.append(groups[g].pop())
    return out


def pick(rows: list[dict], n: int, named_min: int, model: str | None = "shown", seed: int | None = None,
         s: dict = SETTINGS) -> tuple[list[dict], dict]:
    """(turns to send, counts). turns: [{"rec", "mic", "a", "e", "stratum", "ma", "me"}], at most n, by lesson, mic
    and time. counts: numbers only (what was sent by stratum, how many the rule names, what was left out and why)."""
    rng = random.Random(s["seed"] if seed is None else seed)
    pool, left = clips(rows, model, s)
    n = max(0, int(n))
    named = _spread([c for c in pool if c["named"]], lambda c: (c["rec"], c["who"], c["band"]), rng, min(n, max(0, int(named_min))))
    chosen = {id(c) for c in named}
    hard: list[dict] = []
    room = n - len(named)
    by_stratum = {st: [c for c in pool if not c["named"] and c["stratum"] == st] for st in STRATA}
    live = [st for st in STRATA if by_stratum[st]]
    while room > 0 and live:
        share = max(1, room // len(live))
        took = 0
        for st in list(live):
            got = _spread([c for c in by_stratum[st] if id(c) not in chosen], lambda c: (c["rec"], c["mic"]), rng,
                          min(share, room - took))
            for c in got:
                chosen.add(id(c))
            hard += got
            took += len(got)
            if not any(id(c) not in chosen for c in by_stratum[st]):
                live.remove(st)
        if took == 0:
            break
        room -= took
    if room > 0:    # fewer hard cases than places: the places go to more clips the rule names
        named += _spread([c for c in pool if c["named"] and id(c) not in chosen], lambda c: (c["rec"], c["who"], c["band"]),
                         rng, room)
    turns = []
    for c in named + hard:
        a, e, ma, me = float(c["a"]), float(c["e"]), float(c["ma"]), float(c["me"])
        if e - a > s["max_s"]:
            me = ma + (me - ma) * s["max_s"] / (e - a)
            e = a + s["max_s"]
        turns.append({"rec": c["rec"], "mic": c["mic"], "a": round(a, 2), "e": round(e, 2), "stratum": c["stratum"],
                      "ma": round(ma, 2), "me": round(me, 2)})
    turns.sort(key=lambda t: (str(t["rec"]), t["mic"], t["a"]))
    sent = {st: sum(1 for t in turns if t["stratum"] == st) for st in STRATA}
    counts = {"turns": len(turns), "rule_names": len(named), "by_stratum": {k: v for k, v in sent.items() if v},
              "lessons": len({t["rec"] for t in turns}), "clips_offered": len(pool),
              "clips_the_rule_names": sum(1 for c in pool if c["named"]), "left_out": left}
    return turns, counts
