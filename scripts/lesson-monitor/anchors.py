"""Same-lesson anchors, in SHADOW: how much of a lesson's child speech a child's own roll call or daily reading could
name for the rest of THAT lesson (10 Dec 2026, the naming-rate thread). Numbers only; nothing here names anyone.

Why measure it: 6 % of the children's speech got a name in the lessons of 1-9 Dec. A voiceprint from an earlier lesson
is another day, sometimes another mic and another seat. A roll call or a daily reading is the same child, the same
mic, the same room, minutes earlier: the closest sample a voice can be compared with. If it names well, a lesson
could name its children from its own first minutes, with no print at all.

What is counted (seconds, of segments long enough for a voice to name, outside the roll-call turns themselves):
  speech_s        all of it
  print_s         named today, by the stored voiceprints
  anchor_s        the anchors would name (attribute.decide, the same rule and thresholds, the board's seats included)
  new_s           the anchors would name and the prints did not: the gain
  agree_s / disagree_s      both name: the same child / different children
  seat_agree_s / seat_other_s   the anchors' child IS / IS NOT one the board seats at that segment's mic (only where
                  the board seats somebody there): a check that does not depend on any voice
And a check with the truth known (held_out): a child with a read AND a talk part. The clips inside the talk turn are
scored with that child's READ part as their only anchor (every other child keeps all their parts), and the other way
round. right_s / wrong_s / unsure_s say whether the rule named that child, another child, or nobody. It is the same
few minutes and the same seat, so it is the best case, not a promise for minute 80.

The numbers go to the report under mics.enrol.same_lesson: counts and seconds, never a child, never a vector.
"""
from __future__ import annotations

import numpy as np

import attribute

SETTINGS = {
    "min_part_s": 4.0,     # a part with less clean speech than this is not an anchor
}


def lesson_anchors(groups: list[dict], shown: str, s: dict = SETTINGS) -> dict[str, dict[str, np.ndarray]]:
    """{child: {part: unit vector}} from the lesson's roll-call and reading groups (rollcall._part_group): one vector
    per part with at least min_part_s. A child with a roll call and a reading keeps every part."""
    out: dict[str, dict[str, np.ndarray]] = {}
    for g in groups or []:
        sid = g.get("suggested")
        if not sid or g.get("kind") not in ("roll_call", "reading"):
            continue
        for p in g.get("parts") or []:
            v = (p.get("vecs") or {}).get(shown)
            if v is None or float(p.get("seconds") or 0.0) < s["min_part_s"]:
                continue
            name = str(p.get("part") or "part")
            d = out.setdefault(sid, {})
            while name in d:              # two readings in one lesson: both kept
                name += "+"
            d[name] = np.asarray(v, dtype=np.float64)
    return out


def _decide(vec, prints: dict, seated, threshold: float) -> dict:
    sc = attribute.child_scores(np.asarray(vec, dtype=np.float64), prints, attribute.SETTINGS["top_k"])
    return attribute.decide(sc, set(seated or []), threshold, attribute.SETTINGS)


def _usable(r: dict, shown: str) -> bool:
    return (r.get("vecs") or {}).get(shown) is not None and r["e"] - r["a"] >= attribute.SETTINGS["short_s"]


def shadow(rest: list[dict], anchors: dict, shown: str, threshold: float) -> dict:
    """The seconds the anchors would name among `rest` (the segments outside every roll-call turn)."""
    prints = {c: list(parts.values()) for c, parts in anchors.items()}
    t = dict.fromkeys(("speech_s", "print_s", "anchor_s", "new_s", "agree_s", "disagree_s", "seat_agree_s",
                       "seat_other_s"), 0.0)
    clips = 0
    for r in rest:
        if not _usable(r, shown):
            continue
        n = r["e"] - r["a"]
        clips += 1
        t["speech_s"] += n
        by_print = r.get("named")
        if by_print:
            t["print_s"] += n
        who = _decide(r["vecs"][shown], prints, r.get("seated"), threshold)["named"]
        if not who:
            continue
        t["anchor_s"] += n
        if not by_print:
            t["new_s"] += n
        elif by_print == who:
            t["agree_s"] += n
        else:
            t["disagree_s"] += n
        if r.get("seated"):
            t["seat_agree_s" if who in r["seated"] else "seat_other_s"] += n
    return {"clips": clips, **{k: round(v, 1) for k, v in t.items()}}


def held_out(results: list[dict], turns: list[tuple], anchors: dict, shown: str, threshold: float) -> dict:
    """With the truth known: each child's clips inside one part's turn, scored with only their OTHER parts as anchors.
    turns: rollcall's [(child, from, to, part, ...)]. A child with one part has nothing to hold out."""
    t = {"right_s": 0.0, "wrong_s": 0.0, "unsure_s": 0.0}
    clips, kids = 0, set()
    for turn in turns or []:
        sid, a, b, part = turn[0], float(turn[1]), float(turn[2]), str(turn[3])
        mine = {k: v for k, v in (anchors.get(sid) or {}).items() if k.rstrip("+") != part}
        if not mine:
            continue
        prints = {c: list(parts.values()) for c, parts in anchors.items() if c != sid}
        prints[sid] = list(mine.values())
        for r in results:
            if not _usable(r, shown) or not (a <= (r["a"] + r["e"]) / 2 < b):
                continue
            n = r["e"] - r["a"]
            clips += 1
            kids.add(sid)
            who = _decide(r["vecs"][shown], prints, r.get("seated"), threshold)["named"]
            t["right_s" if who == sid else "wrong_s" if who else "unsure_s"] += n
    return {"children": len(kids), "clips": clips, **{k: round(v, 1) for k, v in t.items()}}


def measure(results: list[dict], rest: list[dict], groups: list[dict], turns: list[tuple], shown: str,
            threshold: float) -> dict | None:
    """The report's mics.enrol.same_lesson, or None for a lesson without a roll call or reading that landed."""
    anchors = lesson_anchors(groups, shown)
    if not anchors:
        return None
    return {"children": len(anchors), "parts": sum(len(p) for p in anchors.values()),
            **shadow(rest, anchors, shown, threshold),
            "held_out": held_out(results, turns, anchors, shown, threshold)}
