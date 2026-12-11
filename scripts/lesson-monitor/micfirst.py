"""Naming by mic first, in SHADOW (10 Dec 2026, the thread "Fix voice naming using kept lesson audio"). Numbers only:
nothing here names anyone, and nothing here is stored.

Why: over the 7 lessons kept on 10 Dec 2026 the stored voiceprints named 4.4 % of the children's speech, while 41 % of
it was clearly loudest on ONE mic. A mic names its child if the lesson knows who holds it. The mic board does not say
that reliably: in the 24 turns where both were known, the child was heard on the board's mic 10 times and on another
mic 14 times (Venus 3 Dec: mics 1/3 and 2/4 the other way round; SKY 1 8 Dec: two of four children with each other's
mic all lesson). The child's OWN turn does: on SKY 1 8 Dec, taking each child's mic from their other turns gave 448 s
to the right child and 13 s to the wrong one, against 196 s and 265 s by the board. And a voice compared with the same
child's own turn in the SAME lesson told 4 children apart in 97 % of clips under 1.2 s with 3dspeaker_eres2netv2
(81 % with ecapa), 100 % of longer ones (micfirst_probe.py made those numbers).

The rule measured here, in this order:
  1. binding  A child's own turn (a roll-call or reading part, a one-child tap) says which mic carries the child
              (enrol.turn_mic_detail), when enough of the turn was heard there. A child is at the mic of their
              NEAREST bound turn in time, so a child who moves is followed. A mic that carried the turns of three or
              more children the board does not seat there is passed around: its turns bind nobody outside themselves.
              A child with no binding keeps the board's seat, as a weaker candidate.
  2. mic      A clip clearly loudest on one mic (lead_db) whose only candidate is a child bound there by a turn is
              that child's, short clips too. The voice is only a check on it (agree / other / teacher).
  3. voice    Several candidates, or a candidate known only from the board: the clip's voice against the candidates'
              own turns in THIS lesson (same-lesson anchors) and against the teacher as the children's mics hear the
              teacher. The best must lead the next by a margin, else the clip stays unsure. A board-only candidate
              must win against every anchored child of the lesson, not only against the seat's.

What is reported (mics.enrol.mic_first; seconds and counts, never a child, never a vector): how many turns bound a
child and why the others did not, how often the board agreed with the mic a turn was heard on, how far the rule
reaches over the speech outside the turns, what it would name against what the stored prints named, and a check with
the truth known (held_out): each turn's clips decided with that child's turn left out of the bindings and anchors.
Naming by it is a separate decision for the owner once a few lessons show the held-out wrong seconds near zero.
"""
from __future__ import annotations

import numpy as np

import attribute
import enrol
import rollcall
import segments
import voice

SR = 16000
SECOND = "3dspeaker_eres2netv2"   # the model that told short clips apart best on the kept lessons; measured beside the shown one
TEACHER = "\x00teacher"           # the teacher as one more class in a voice choice: never a child, never reported

SETTINGS = {
    "lead_db": 6.0,           # a clip is "at" a mic that leads every other by this (attribute's lead_db, mic_min_excess_db)
    # A turn binds its child only when this much of it was heard on the Lark mics, and at least this share of the
    # speech the room mic heard in the turn. Jupiter 1 Dec: mic 3's track never arrived, and its two children's 92 s
    # turns were "carried" by a neighbour's mic with 5 s heard of 48 s: not a seat.
    "bind_heard_s": 4.0,
    "bind_room_share": 0.25,
    "unit_gap_s": 30.0,       # a child's turns closer than this are one unit (a roll call's read and talk): held out together
    "passed_children": 3,     # a mic carrying the turns of this many children the board does not seat there is passed around
    "anchor_min_s": 4.0,      # a child's same-lesson voice needs this many seconds of clips at their own mic in their turns
    "margin": 0.05,           # the lead the best voice needs over the next (the headline numbers)
    "margins": (0.0, 0.05, 0.10),   # held_out reports the voice choice at each, so a margin is chosen from lessons, not guessed
    # clips the engine does not embed (under attribute embed_min_s) are embedded here when a voice has to choose
    "short_embed_s": 0.6,
    "short_embed_max": 300,   # about a minute of the server's time for two models
    "teacher_spans": 16,      # stretches of teacher speech the teacher's anchor is made of ...
    "teacher_span_s": (2.0, 6.0),   # ... each at least and at most this long
}


def dur(r: dict) -> float:
    return float(r["e"]) - float(r["a"])


def mid(r: dict) -> float:
    return (float(r["a"]) + float(r["e"])) / 2.0


def clear(r: dict, s: dict = SETTINGS) -> bool:
    return bool(r.get("mics")) and float(r.get("lead_db") or 0.0) >= s["lead_db"]


# ------------------------------------------------------------------ 1. which mic carries which child
def lesson_turns(taps: list | None, rturns: list | None, s: dict = SETTINGS) -> list[dict]:
    """[{"child", "a", "b", "unit"}] by start time, from the one-child taps [(child, from, to)] and the roll-call /
    reading parts [(child, from, to, part, ...)]. unit: a child's turns less than unit_gap_s apart share one."""
    ts = sorted(({"child": t[0], "a": float(t[1]), "b": float(t[2])} for t in list(taps or []) + list(rturns or [])),
                key=lambda t: t["a"])
    last: dict[str, tuple[float, str]] = {}
    for i, t in enumerate(ts):
        prev = last.get(t["child"])
        t["unit"] = prev[1] if prev and t["a"] - prev[0] <= s["unit_gap_s"] else f"u{i}"
        last[t["child"]] = (t["b"], t["unit"])
    return ts


def bind(act: dict, turns: list[dict], s: dict = SETTINGS) -> tuple[list[dict], dict]:
    """(bound, refused). bound: [{"child", "a", "b", "at", "mic", "unit"}] for the turns a mic carried; refused:
    {reason: turns} for the others (enrol's "no_mic_heard" / "mic_unclear", and "faint")."""
    bound, refused = [], {}
    for t in turns:
        d = enrol.turn_mic_detail(act, t["a"], t["b"])
        reason = d["reason"]
        if d["mic"]:
            room = (rollcall.part_evidence(act, t["a"], t["b"]) or {}).get("room_speech_s")
            if d["heard_s"] < s["bind_heard_s"] or (room and d["heard_s"] < s["bind_room_share"] * float(room)):
                reason = "faint"
        if reason:
            refused[reason] = refused.get(reason, 0) + 1
        else:
            bound.append(dict(t, at=(t["a"] + t["b"]) / 2.0, mic=d["mic"]))
    return bound, refused


def passed_mics(bound: list[dict], seats: attribute.Seats, s: dict = SETTINGS) -> set[str]:
    """Mics that carried the turns of passed_children or more children, fewer than two of whom the board seats there
    (three children the board seats at one mic share a seat; three it seats elsewhere, or nowhere, took turns)."""
    kids: dict[str, dict[str, float]] = {}
    for b in bound:
        kids.setdefault(b["mic"], {})[b["child"]] = b["at"]
    return {m for m, k in kids.items() if len(k) >= s["passed_children"]
            and sum(1 for c, at in k.items() if seats.mic_of(c, at) == m) < 2}


def candidates(bound: list[dict], passed: set[str], seats: attribute.Seats, mic: str, t: float,
               skip: str | None = None) -> tuple[set[str], set[str]]:
    """(by turn, by board) at this mic at time t. by turn: the children whose NEAREST bound turn in time was carried
    by this mic (a passed mic's turn counts only inside itself). by board: the children the board seats here who
    have no binding at all. skip: a unit left out (the turn being checked against the truth)."""
    near: dict[str, tuple[float, str]] = {}
    inside: set[str] = set()
    for b in bound:
        if b["unit"] == skip:
            continue
        if b["mic"] in passed:
            if b["mic"] == mic and b["a"] <= t < b["b"]:
                inside.add(b["child"])
            continue
        gap = abs(b["at"] - t)
        if b["child"] not in near or gap < near[b["child"]][0]:
            near[b["child"]] = (gap, b["mic"])
    turn = {c for c, (_, m) in near.items() if m == mic} | inside
    return turn, {c for c in seats.at(mic, t) if c not in near} - turn


# ------------------------------------------------------------------ 3. the voices of this lesson
def child_anchors(results: list[dict], bound: list[dict], model: str, allowed: set[str] | None,
                  extra: dict | None = None) -> dict[str, dict[str, list]]:
    """{child: {unit: [sum of vector x seconds, seconds]}} from the clips inside the child's bound turns that stand
    at the turn's own mic. Only children with voiceprint consent (allowed) get one."""
    out: dict[str, dict[str, list]] = {}
    for b in bound:
        if allowed is not None and b["child"] not in allowed:
            continue
        for i, r in enumerate(results):
            if not (b["a"] <= mid(r) < b["b"]) or not r.get("mics") or r["mics"][0] != b["mic"]:
                continue
            v = vec_of(i, r, model, extra)
            if v is None:
                continue
            acc = out.setdefault(b["child"], {}).setdefault(b["unit"], [np.zeros(len(v)), 0.0])
            acc[0] = acc[0] + v * dur(r)
            acc[1] += dur(r)
    return out


def centroids(anch: dict, teacher: np.ndarray | None = None, skip: tuple[str, str] | None = None,
              s: dict = SETTINGS) -> dict[str, np.ndarray]:
    """One unit vector per child with anchor_min_s or more, the teacher's beside them. skip: (child, unit) leaves
    that unit out of that child's anchor."""
    out = {}
    for c, units in anch.items():
        use = [u for k, u in units.items() if skip is None or (c, k) != skip]
        if use and sum(u[1] for u in use) >= s["anchor_min_s"]:
            out[c] = voice.unit(np.sum([u[0] for u in use], axis=0))
    if teacher is not None:
        out[TEACHER] = teacher
    return out


def vec_of(i: int, r: dict, model: str, extra: dict | None) -> np.ndarray | None:
    v = (r.get("vecs") or {}).get(model)
    if v is None and extra:
        v = (extra.get(i) or {}).get(model)
    return None if v is None else np.asarray(v, dtype=np.float64)


def short_vectors(results: list[dict], tracks: dict, embedders: dict, want: list[int], s: dict = SETTINGS) -> dict:
    """{index: {model: unit vector}} for the wanted clips the engine left without one (short_embed_s or longer), from
    the clip's top mic. The longest first, at most short_embed_max; a model that cannot take a clip leaves it out."""
    out: dict[int, dict] = {}
    todo = [i for i in want if dur(results[i]) >= s["short_embed_s"] and results[i].get("mics")
            and results[i]["mics"][0] in tracks and any(m not in (results[i].get("vecs") or {}) for m in embedders)]
    for i in sorted(todo, key=lambda k: -dur(results[k]))[: int(s["short_embed_max"])]:
        r = results[i]
        x = tracks[r["mics"][0]][int(float(r["a"]) * SR): int(float(r["e"]) * SR)]
        for model, emb in embedders.items():
            if model in (r.get("vecs") or {}):
                continue
            try:
                out.setdefault(i, {})[model] = voice.unit(np.asarray(emb.embed(x), dtype=np.float64))
            except Exception:  # noqa: BLE001 - a clip too short for this model: it simply has no voice
                continue
    return out


def teacher_anchor(act: dict, tracks: dict, teacher_spans: list, results: list[dict], embedders: dict,
                   s: dict = SETTINGS) -> dict[str, np.ndarray]:
    """{model: unit vector}: the teacher AS THE CHILDREN'S MICS HEAR THE TEACHER (the channel a clip is on), from up
    to teacher_spans stretches of teacher speech with no child clip in them, spread over the lesson, each taken from
    the mic loudest there. {} for a lesson without a teacher track."""
    lo, hi = s["teacher_span_s"]
    busy = sorted((float(r["a"]), float(r["e"])) for r in results)
    spans = []
    for a, e in teacher_spans or []:
        a, e = float(a), float(e)
        if e - a < lo or any(x < e and y > a for x, y in busy):
            continue
        m = (a + e) / 2.0
        spans.append((max(a, m - hi / 2.0), min(e, m + hi / 2.0)))
    k = int(s["teacher_spans"])
    if len(spans) > k:
        spans = [spans[int(round(j))] for j in np.linspace(0, len(spans) - 1, k)]
    sums: dict[str, np.ndarray] = {}
    F = segments.FRAME_S
    dead = segments.SETTINGS["dead_db"]
    mics = [m for m in tracks if m in (act.get("db") or {})]
    for a, e in spans:
        level = {m: float(np.mean(act["db"][m][int(a / F): max(int(a / F) + 1, int(e / F))])) for m in mics}
        level = {m: v for m, v in level.items() if v > dead}
        if not level:
            continue
        x = tracks[max(level, key=level.get)][int(a * SR): int(e * SR)]
        for model, emb in embedders.items():
            try:
                v = voice.unit(np.asarray(emb.embed(x), dtype=np.float64))
            except Exception:  # noqa: BLE001
                continue
            sums[model] = sums.get(model, 0.0) + v
    return {m: voice.unit(v) for m, v in sums.items()}


# ------------------------------------------------------------------ 2 + 3. one clip
def decide(v: np.ndarray | None, turn: set[str], board: set[str], cents: dict, margin: float) -> dict:
    """{"rule", "who", "check"} for one clear clip.
    rule "mic": one child bound here by a turn and nobody else: who = that child; check = what the voices say about it
      ("agree", "other": another anchored child leads by the margin, "teacher": the teacher does, "none": no voice).
    rule "voice": several candidates, or the board's only: who = the candidate whose voice leads by the margin,
      TEACHER when the teacher's does, None when unsure; check "none" when a voice or an anchor is missing.
    rule None: nobody is known at this mic."""
    if len(turn) == 1 and not board:
        (kid,) = turn
        check = "none"
        if v is not None and kid in cents and len(cents) > 1:
            mine = float(cents[kid] @ v)
            best, top = max(((c, float(x @ v)) for c, x in cents.items() if c != kid), key=lambda p: p[1])
            check = "agree" if top - mine < margin else "teacher" if best == TEACHER else "other"
        return {"rule": "mic", "who": kid, "check": check}
    cands = turn | board
    if not cands:
        return {"rule": None, "who": None, "check": "none"}
    if v is None or any(c not in cents for c in cands):
        return {"rule": "voice", "who": None, "check": "none"}
    pool = cents if board else {c: x for c, x in cents.items() if c in cands or c == TEACHER}
    ranked = sorted(((float(x @ v), c) for c, x in pool.items()), reverse=True)
    lead = ranked[0][0] - ranked[1][0] if len(ranked) > 1 else 1.0
    best = ranked[0][1]
    who = best if lead >= margin and (best in cands or best == TEACHER) else None
    return {"rule": "voice", "who": who, "check": "voice"}


# ------------------------------------------------------------------ the numbers
def _r(d):
    if isinstance(d, dict):
        return {k: _r(v) for k, v in d.items()}
    return round(float(d), 1) if isinstance(d, float) else d


def reach(rest: list[dict], bound: list[dict], passed: set[str], seats: attribute.Seats, s: dict = SETTINGS) -> dict:
    """Over the speech outside the turns: seconds with no clear mic, at a mic where nobody is known, at a mic with
    ONE child bound by a turn (the mic names it), and where a voice has to choose (several, or the board's only)."""
    t = dict.fromkeys(("speech_s", "low_lead_s", "nobody_s", "one_s", "one_short_s", "choose_s"), 0.0)
    for r in rest:
        d = dur(r)
        t["speech_s"] += d
        if not clear(r, s):
            t["low_lead_s"] += d
            continue
        turn, board = candidates(bound, passed, seats, r["mics"][0], mid(r))
        if len(turn) == 1 and not board:
            t["one_s"] += d
            if d < attribute.SETTINGS["short_s"]:
                t["one_short_s"] += d
        elif turn or board:
            t["choose_s"] += d
        else:
            t["nobody_s"] += d
    return t


def shadow(results: list[dict], rest_ix: list[int], bound: list[dict], passed: set[str], seats: attribute.Seats,
           cents: dict, model: str, extra: dict | None, s: dict = SETTINGS) -> dict:
    """What the rule would do with the speech outside the turns, for one voice model, against today's names."""
    one = dict.fromkeys(("agree_s", "other_s", "teacher_s", "none_s"), 0.0)
    choose = dict.fromkeys(("named_s", "teacher_s", "unsure_s", "none_s"), 0.0)
    today = dict.fromkeys(("named_s", "same_s", "other_s", "new_s"), 0.0)
    would = 0.0
    for i in rest_ix:
        r = results[i]
        d = dur(r)
        was = r.get("named")
        if was:
            today["named_s"] += d
        if not clear(r, s):
            continue
        turn, board = candidates(bound, passed, seats, r["mics"][0], mid(r))
        got = decide(vec_of(i, r, model, extra), turn, board, cents, s["margin"])
        who = None
        if got["rule"] == "mic":
            one[got["check"] + "_s"] += d
            who = got["who"] if got["check"] in ("agree", "none") else None   # the voices' veto: prefer unsure to wrong
        elif got["rule"] == "voice":
            if got["check"] == "none":
                choose["none_s"] += d
            elif got["who"] == TEACHER:
                choose["teacher_s"] += d
            elif got["who"]:
                choose["named_s"] += d
                who = got["who"]
            else:
                choose["unsure_s"] += d
        if who:
            would += d
            if not was:
                today["new_s"] += d
            else:
                today["same_s" if was == who else "other_s"] += d
    return {"would_name_s": would, "one": one, "choose": choose, "today": today,
            "anchored": sum(1 for c in cents if c != TEACHER), "teacher_anchor": TEACHER in cents}


def held_out(results: list[dict], bound: list[dict], passed: set[str], seats: attribute.Seats, anch: dict,
             teacher: np.ndarray | None, model: str, extra: dict | None, s: dict = SETTINGS) -> dict:
    """With the truth known: every bound turn of a child who has ANOTHER bound unit, decided with this turn's unit
    left out of the bindings and of the child's anchor. Only clear clips at the turn's own mic are judged (a clip at
    another mic is a classmate calling out or a wrong mic: nobody knows, elsewhere_s).
    mic: right_s / wrong_s by the mic alone, and what the voices' veto would withhold of each (veto_right_s is
    a loss, veto_wrong_s a gain). voice: right_s / wrong_s / unsure_s at each margin."""
    units: dict[str, set] = {}
    for b in bound:
        units.setdefault(b["child"], set()).add(b["unit"])
    mic = dict.fromkeys(("right_s", "wrong_s", "veto_right_s", "veto_wrong_s"), 0.0)
    by_margin = {f"{m:.2f}": dict.fromkeys(("right_s", "wrong_s", "unsure_s"), 0.0) for m in s["margins"]}
    t = {"low_lead_s": 0.0, "elsewhere_s": 0.0, "nobody_s": 0.0}
    clips, kids = 0, set()
    for b in bound:
        if len(units[b["child"]]) < 2:
            continue
        cents = centroids(anch, teacher, (b["child"], b["unit"]), s)
        for i, r in enumerate(results):
            if not (b["a"] <= mid(r) < b["b"]):
                continue
            d = dur(r)
            if not clear(r, s):
                t["low_lead_s"] += d
                continue
            if r["mics"][0] != b["mic"]:
                t["elsewhere_s"] += d
                continue
            turn, board = candidates(bound, passed, seats, b["mic"], mid(r), skip=b["unit"])
            v = vec_of(i, r, model, extra)
            got = decide(v, turn, board, cents, s["margin"])
            if got["rule"] is None:
                t["nobody_s"] += d
                continue
            clips += 1
            kids.add(b["child"])
            if got["rule"] == "mic":
                ok = got["who"] == b["child"]
                mic["right_s" if ok else "wrong_s"] += d
                if got["check"] in ("other", "teacher"):
                    mic["veto_right_s" if ok else "veto_wrong_s"] += d
                continue
            for m in s["margins"]:
                who = decide(v, turn, board, cents, m)["who"]
                by_margin[f"{m:.2f}"]["right_s" if who == b["child"] else "unsure_s" if who in (None, TEACHER)
                                      else "wrong_s"] += d
    return {"children": len(kids), "clips": clips, **t, "mic": mic, "voice": by_margin}


def board_check(bound: list[dict], seats: attribute.Seats) -> dict:
    """The turns whose child the board seats somewhere: heard on the board's mic, or on another."""
    out = {"checked": 0, "same": 0, "other": 0}
    for b in bound:
        m = seats.mic_of(b["child"], b["at"])
        if m:
            out["checked"] += 1
            out["same" if m == b["mic"] else "other"] += 1
    return out


def measure(results: list[dict], rest: list[dict], act: dict, taps: list | None, rturns: list | None,
            seats: attribute.Seats, tracks: dict | None = None, embedders: dict | None = None,
            teacher_spans: list | None = None, allowed: set[str] | None = None, shown: str | None = None,
            s: dict = SETTINGS) -> dict | None:
    """The report's mics.enrol.mic_first, or None for a lesson without a turn. results: attribute's, every child
    segment; rest: those outside the turns (what the voice groups are made of)."""
    turns = lesson_turns(taps, rturns, s)
    if not turns:
        return None
    shown = shown or voice.SETTINGS["shown_model"]
    bound, refused = bind(act, turns, s)
    passed = passed_mics(bound, seats, s)
    homes: dict[str, set] = {}
    for b in bound:
        if b["mic"] not in passed:
            homes.setdefault(b["child"], set()).add(b["mic"])
    out = {"turns": {"all": len(turns), "bound": len(bound), "refused": refused,
                     "at_passed_mics": sum(1 for b in bound if b["mic"] in passed)},
           "children": {"bound": len(homes), "at_two_mics": sum(1 for v in homes.values() if len(v) > 1),
                        "board_only": len(set(seats.by_child) - set(homes))},
           "board": board_check(bound, seats), "passed_mics": len(passed),
           "reach": reach(rest, bound, passed, seats, s)}
    ids = {id(r) for r in rest}
    rest_ix = [i for i, r in enumerate(results) if id(r) in ids]
    use = {m: e for m, e in (embedders or {}).items() if m in (shown, SECOND)}
    extra: dict = {}
    teacher: dict = {}
    if use and tracks and bound:
        # a voice is needed where a turn's clips anchor a child and where several candidates stand at a clip's mic
        want = [i for i, r in enumerate(results) if r.get("mics") and (
            any(b["a"] <= mid(r) < b["b"] and b["mic"] == r["mics"][0] for b in bound)
            or (clear(r, s) and sum(map(len, candidates(bound, passed, seats, r["mics"][0], mid(r)))) > 0))]
        extra = short_vectors(results, tracks, use, want, s)
        teacher = teacher_anchor(act, tracks, teacher_spans or [], results, use, s)
    out["short_clips_embedded"] = len(extra)
    for model, key in ((shown, "shown"), (SECOND, "second")):
        if model == shown and key == "second":
            continue
        if not any(model in (r.get("vecs") or {}) for r in results) and not any(model in v for v in extra.values()):
            continue
        anch = child_anchors(results, bound, model, allowed, extra)
        part = shadow(results, rest_ix, bound, passed, seats, centroids(anch, teacher.get(model), None, s), model,
                      extra, s)
        part["held_out"] = held_out(results, bound, passed, seats, anch, teacher.get(model), model, extra, s)
        part["voice_model"] = model
        out[key] = part
    return dict(_r(out), lead_db=s["lead_db"], margin=s["margin"])
