"""Naming by mic first (10 Dec 2026, the thread "Fix voice naming using kept lesson audio"), live 23 to 31 Dec 2026, in
SILENT TESTING since (multimic.mic_first_on, and the database's 20261231170000) until 4 of 5 held-out lessons pass.

Went live (owner, 23 Dec 2026: "do 1 and 2"): on the hand-checked test set (450 settled turns over 7 lessons; the bar in
gold_score.py is 300 turns, 99 % of the names right and none wrong) the rule with the second voice model
(3dspeaker_eres2netv2, LIVE_MODEL) and floor_q 0.15 named 133 turns right and none wrong (0.10 named one teacher clip
as a child). live_names() gives exactly what decisions() marks as named for that model; multimic.mic_first_live puts
those clips in one 'mic_first' voice group per child, and the database names the group (answer_source 'auto',
20261223110000) unless the child is paused or without consent. Such a group never teaches a voiceprint by itself.
measure() still reports the numbers below beside it (mics.enrol.mic_first). Any change to the rule needs the probe
and gold_score.py run again on the server before it goes live.

What follows is how the rule was built and measured in shadow.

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
              A child with no binding keeps the board's seat, as a weaker candidate. So does a child whose turn was
              heard too faintly to bind, at the mic that heard it: that mic is shared (11 Dec).
  2. mic      A clip clearly loudest on one mic (lead_db) whose only candidate is a child bound there by a turn
              should be that child's, short clips too. It is a NAME only when the voice agrees (11 Dec): no other
              voice of the lesson leads, and the clip is as close to the child's own turn clips as those clips are
              to each other (a floor per child, from the lesson itself). No voice for the clip, no anchor for the
              child, or no second voice in the lesson to compare with: no name.
  3. voice    Several candidates, or a candidate known only from the board or a faint turn: the clip's voice against
              the candidates' own turns in THIS lesson (same-lesson anchors) and against the teacher. The best must
              lead the next by a margin and pass its own floor, else the clip stays unsure. A weaker candidate must
              win against every anchored child of the lesson, not only against the seat's. With three or more
              candidates at the mic the voice's pick is counted apart ("many") and is not a name (11 Dec, below).
  teacher     The teacher is one more voice in every choice: from the lapel's speech as the children's mics hear it,
              or, when the lapel gave nothing, the voice most of the long clips share that two mics hear and none
              clearly leads (teacher_from_mics), unless that voice passes for an anchored child's.

The second run over the kept lessons (11 Dec 2026) is why a name needs a voice. The mic alone was right for 382.4 s
of 382.4 s where the truth was known, but on SKY 1 5 Dec one child read at mic1 at the end of the lesson, a classmate
who read there too was heard too faintly to bind, there was no teacher track and no second anchored child: 431.5 s of
the whole lesson would have gone to that one child with nothing to check them. And the teacher's own mic was silent,
weak or missing in 4 of the 5 lessons of 5-10 Dec, while on Jupiter 1 Dec the teacher's voice was 115.6 s of the
211.8 s clearly heard at a one-child mic.

The owner's outside review (11 Dec 2026, "Use this in the voice biometric"): the system must earn the right to name a
child, on 300 hand-checked turns, at least 99 % of the names right and none wrong. From it: more than two children at
one mic need more than a voice's choice (many_children; named() never names there), the numbers are also given by clip
length (by_length: under 1.2 s, 1.2 to 3 s, over 3 s), and decisions() gives the rule's answer for each clip outside
the turns, for that set's scorer. decisions() names children: its rows belong in a file on the lesson server and
nowhere else (micfirst_probe.py --decisions-file).

What is reported (mics.enrol.mic_first; seconds and counts, never a child, never a vector): how many turns bound a
child and why the others did not, how often the board agreed with the mic a turn was heard on, how far the rule
reaches over the speech outside the turns, what it would name against what the stored prints named (would_name_s:
only what a voice said yes to; by_floor: the same at each floor setting), where the teacher's voice came from
(teacher), and two checks with the truth known: held_out (each turn's clips decided with that child's turn left out
of the bindings and anchors) and floor_check (how often a child's own clips pass their floor, and a classmate's do).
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
LIVE_MODEL = SECOND               # the model whose names went live (23 Dec 2026): the one the hand-checked set passed with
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
    # A name needs a voice that AGREES (11 Dec 2026, second run: SKY 1 5 Dec, 431.5 s would have gone to one child
    # with nothing to check them). "Agrees" = the clip is as close to the child's own turn clips as those clips are
    # to each other: each anchor clip is scored against the anchor made WITHOUT it, and the floor is this quantile
    # of those scores. Per child, per lesson, per model: no cosine is guessed. The QUANTILE is a first setting, not
    # a measured one (a turn is read aloud in one minute; later speech is another minute and another way of
    # speaking, so it sits lower): floor_check and by_floor report every quantile in "floors", so it is chosen
    # from lessons.
    # 0.15 since 23 Dec 2026: chosen on the hand-checked set (450 turns: 0.10 gave 155 right and 1 wrong, a teacher's
    # clip; 0.15 gave 133 right and 0 wrong with the second model). Higher only removes names.
    "floor_q": 0.15,
    "floors": (0.0, 0.10, 0.25, 0.50),
    "floor_min_clips": 3,     # fewer anchor clips than this: no floor, so that child's voice confirms nothing
    # The teacher without the lapel (the teacher's track was silent, weak or missing in 4 of the 5 lessons of
    # 5-10 Dec): among the long clips outside the turns that NO mic clearly leads and two mics hear, the voice
    # most of them share. A child sits at a mic; the teacher is heard by all of them about equally.
    "teacher_free_clip_s": 2.0,
    "teacher_free_min_clips": 8,    # the shared voice needs this many clips ...
    "teacher_free_min_s": 30.0,     # ... and this many seconds
    "teacher_free_rounds": 5,
    # The owner's outside review (11 Dec 2026): more than two children at one mic need more than a voice's choice.
    # At a mic with this many candidate children the voice's pick is counted apart ("many") and is not a name.
    "many_children": 3,
    "length_bands_s": (1.2, 3.0),   # the hand-checked set's length strata: under 1.2 s, 1.2 to 3 s, over 3 s
}


def dur(r: dict) -> float:
    return float(r["e"]) - float(r["a"])


def mid(r: dict) -> float:
    return (float(r["a"]) + float(r["e"])) / 2.0


def clear(r: dict, s: dict = SETTINGS) -> bool:
    return bool(r.get("mics")) and float(r.get("lead_db") or 0.0) >= s["lead_db"]


def bands(s: dict = SETTINGS) -> tuple[str, str, str]:
    lo, hi = s["length_bands_s"]
    return f"under_{lo:g}s", f"{lo:g}_to_{hi:g}s", f"over_{hi:g}s"


def band(d: float, s: dict = SETTINGS) -> str:
    """A clip's length band. A clip under short_embed_s has no voice at all, so it is never a name."""
    lo, hi = s["length_bands_s"]
    return bands(s)[0 if d < lo else 1 if d < hi else 2]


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


def bind(act: dict, turns: list[dict], s: dict = SETTINGS) -> tuple[list[dict], dict, list[dict]]:
    """(bound, refused, faint). bound: [{"child", "a", "b", "at", "mic", "unit"}] for the turns a mic carried;
    refused: {reason: turns} for the others (enrol's "no_mic_heard" / "mic_unclear", and "faint"); faint: the turns
    refused as faint, in bound's shape. A faint turn binds nobody, but it still says the child may be at that mic:
    candidates() counts the child there as one more, with no voice of their own (SKY 1 5 Dec: two children read at
    mic 1, one turn was faint, and the mic passed for a one-child mic all lesson)."""
    bound, refused, faint = [], {}, []
    for t in turns:
        d = enrol.turn_mic_detail(act, t["a"], t["b"])
        reason = d["reason"]
        if d["mic"]:
            room = (rollcall.part_evidence(act, t["a"], t["b"]) or {}).get("room_speech_s")
            if d["heard_s"] < s["bind_heard_s"] or (room and d["heard_s"] < s["bind_room_share"] * float(room)):
                reason = "faint"
                faint.append(dict(t, at=(t["a"] + t["b"]) / 2.0, mic=d["mic"]))
        if reason:
            refused[reason] = refused.get(reason, 0) + 1
        else:
            bound.append(dict(t, at=(t["a"] + t["b"]) / 2.0, mic=d["mic"]))
    return bound, refused, faint


def passed_mics(bound: list[dict], seats: attribute.Seats, s: dict = SETTINGS) -> set[str]:
    """Mics that carried the turns of passed_children or more children, fewer than two of whom the board seats there
    (three children the board seats at one mic share a seat; three it seats elsewhere, or nowhere, took turns)."""
    kids: dict[str, dict[str, float]] = {}
    for b in bound:
        kids.setdefault(b["mic"], {})[b["child"]] = b["at"]
    return {m for m, k in kids.items() if len(k) >= s["passed_children"]
            and sum(1 for c, at in k.items() if seats.mic_of(c, at) == m) < 2}


def candidates(bound: list[dict], passed: set[str], seats: attribute.Seats, mic: str, t: float,
               skip: str | None = None, faint: list[dict] | tuple = ()) -> tuple[set[str], set[str]]:
    """(by turn, weaker) at this mic at time t. by turn: the children whose NEAREST bound turn in time was carried
    by this mic (a passed mic's turn counts only inside itself). weaker: the children the board seats here who
    have no binding at all, and the children a FAINT turn heard here when that turn is nearer in time than any
    bound turn of theirs (it never takes a child away from the mic a bound turn gave them: they may be at either).
    skip: a unit left out (the turn being checked against the truth)."""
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
    weak = {w["child"] for w in faint if w["mic"] == mic and w["unit"] != skip
            and (w["child"] not in near or abs(w["at"] - t) < near[w["child"]][0])}
    return turn, ({c for c in seats.at(mic, t) if c not in near} | weak) - turn


# ------------------------------------------------------------------ 3. the voices of this lesson
def child_anchors(results: list[dict], bound: list[dict], model: str, allowed: set[str] | None,
                  extra: dict | None = None) -> dict[str, dict[str, list]]:
    """{child: {unit: [sum of vector x seconds, seconds, [(vector, seconds)]]}} from the clips inside the child's
    bound turns that stand at the turn's own mic. Only children with voiceprint consent (allowed) get one."""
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
            acc = out.setdefault(b["child"], {}).setdefault(b["unit"], [np.zeros(len(v)), 0.0, []])
            acc[0] = acc[0] + v * dur(r)
            acc[1] += dur(r)
            acc[2].append((v, dur(r)))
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


def anchor_scores(anch: dict, skip: tuple[str, str] | None = None, s: dict = SETTINGS) -> dict[str, list[float]]:
    """{child: [cosine of each anchor clip with the anchor made of the child's OTHER clips]}: how close a child's own
    clips are to their own voice in this lesson, on this mic, with this model. Only for a child with an anchor and
    floor_min_clips clips or more. skip as in centroids."""
    out = {}
    for c, units in anch.items():
        clips = [p for k, u in units.items() if skip is None or (c, k) != skip for p in u[2]]
        if len(clips) < s["floor_min_clips"] or sum(d for _, d in clips) < s["anchor_min_s"]:
            continue
        total = np.sum([v * d for v, d in clips], axis=0)
        out[c] = [float(voice.unit(total - v * d) @ v) for v, d in clips]
    return out


def floors_at(scores: dict[str, list[float]], q: float) -> dict[str, float]:
    """{child: the cosine a clip must reach to pass for that child's own voice}: quantile q of anchor_scores."""
    return {c: float(np.quantile(xs, q)) for c, xs in scores.items()}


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


def teacher_from_mics(results: list[dict], rest_ix: list[int], model: str, extra: dict | None,
                      s: dict = SETTINGS) -> tuple[np.ndarray | None, dict]:
    """(unit vector or None, {"pool", "clips", "seconds", "tight"}): the teacher WITHOUT the lapel. pool: the clips
    outside the turns, teacher_free_clip_s or longer, that two mics hear and none clearly leads. The voice most of
    them share is found by keeping, round after round, the half of the pool closest to the kept half's own mean
    voice. tight: the median cosine of the kept clips with that voice, times 100 (how much one voice it is).
    None when the kept half is under teacher_free_min_clips or teacher_free_min_s: a lesson whose lapel worked
    leaves few such clips, and then the lapel's anchor is the teacher."""
    pool = []
    for i in rest_ix:
        r = results[i]
        if clear(r, s) or len(r.get("mics") or []) < 2 or dur(r) < s["teacher_free_clip_s"]:
            continue
        v = vec_of(i, r, model, extra)
        if v is not None:
            pool.append((v, dur(r)))
    info = {"pool": len(pool), "clips": 0, "seconds": 0.0, "tight": None}
    half = (len(pool) + 1) // 2
    if half < s["teacher_free_min_clips"]:
        return None, info
    V = np.vstack([v for v, _ in pool])
    D = np.array([d for _, d in pool], dtype=np.float64)
    keep = np.ones(len(pool), dtype=bool)
    for _ in range(int(s["teacher_free_rounds"])):
        c = voice.unit((V[keep] * D[keep, None]).sum(axis=0))
        new = np.zeros(len(pool), dtype=bool)
        new[np.argsort(-(V @ c), kind="stable")[:half]] = True
        if (new == keep).all():
            break
        keep = new
    c = voice.unit((V[keep] * D[keep, None]).sum(axis=0))
    info.update(clips=int(keep.sum()), seconds=float(D[keep].sum()), tight=int(round(100 * float(np.median(V[keep] @ c)))))
    if info["seconds"] < s["teacher_free_min_s"]:
        return None, info
    return c, info


def teacher_class(lapel: np.ndarray | None, mics: np.ndarray | None, info: dict, kids: dict, floors: dict) -> tuple:
    """(the teacher's voice for this lesson or None, what the report says of it). The lapel's anchor when the lesson
    has one (it is the teacher by the teacher's own mic); else the voice the mics share, unless it passes for an
    anchored child's own voice (a loud child with no mic of their own is heard by every mic too): then no teacher.
    match: the two voices' cosine times 100 when a lesson has both. It only says something where the teacher's
    voice got into the children's clips (a weak lapel, a wrong bleed figure)."""
    like = mics is not None and any(float(mics @ kids[c]) >= f for c, f in floors.items() if c in kids)
    out = {"from": "lapel" if lapel is not None else "mics" if mics is not None and not like else "none",
           "pool": info["pool"], "clips": info["clips"], "seconds": info["seconds"], "tight": info["tight"],
           "like_child": bool(like),
           "match": int(round(100 * float(lapel @ mics))) if lapel is not None and mics is not None else None}
    return (lapel if lapel is not None else mics if out["from"] == "mics" else None), out


# ------------------------------------------------------------------ 2 + 3. one clip
def decide(v: np.ndarray | None, turn: set[str], board: set[str], cents: dict, margin: float,
           floors: dict | None = None) -> dict:
    """{"rule", "who", "check"} for one clear clip. board: the weaker candidates (candidates()).
    rule "mic": one child bound here by a turn and nobody else: who = that child; check = what the voices say of it:
      "other": another anchored child leads by the margin; "teacher": the teacher does; "weak": nobody leads, but the
      clip is further from the child's voice than the child's own clips are (floors); "agree": nobody leads and the
      clip passes the child's floor; "none": nothing to check with (no voice for the clip, no anchor for the child,
      or no second voice in the lesson to compare with). ONLY "agree" is a name: the mic says who it should be, and
      the voice has to say yes.
    rule "voice": several candidates, or a weaker one only: who = the candidate whose voice leads by the margin and
      passes that child's floor, TEACHER when the teacher's leads, None when unsure; check "none" when a voice or an
      anchor is missing.
    rule None: nobody is known at this mic.
    floors: {child: cosine} (floors_at); a child without one cannot be confirmed. None: no floor is asked."""
    if len(turn) == 1 and not board:
        (kid,) = turn
        check = "none"
        if v is not None and kid in cents and len(cents) > 1:
            mine = float(cents[kid] @ v)
            best, top = max(((c, float(x @ v)) for c, x in cents.items() if c != kid), key=lambda p: p[1])
            if top - mine >= margin:
                check = "teacher" if best == TEACHER else "other"
            elif floors is not None and not mine >= floors.get(kid, np.inf):
                check = "weak"
            else:
                check = "agree"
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
    if who not in (None, TEACHER) and floors is not None and not ranked[0][0] >= floors.get(who, np.inf):
        who = None
    return {"rule": "voice", "who": who, "check": "voice"}


def named(got: dict, turn: set[str], board: set[str], s: dict = SETTINGS) -> str | None:
    """The child the rule would name for this clip, or None. Only a voice that said yes is a name: a one-child mic
    whose voice agrees, or the voice's choice at a mic with fewer than many_children candidates. shadow, held_out
    and decisions all ask this one function, so what is counted is what would be named."""
    if got["rule"] == "mic":
        return got["who"] if got["check"] == "agree" else None
    if got["rule"] == "voice" and got["who"] not in (None, TEACHER) and len(turn | board) < s["many_children"]:
        return got["who"]
    return None


# ------------------------------------------------------------------ the numbers
def _r(d):
    if isinstance(d, dict):
        return {k: _r(v) for k, v in d.items()}
    return round(float(d), 1) if isinstance(d, float) else d


def reach(rest: list[dict], bound: list[dict], passed: set[str], seats: attribute.Seats, s: dict = SETTINGS,
          faint: list[dict] | tuple = ()) -> dict:
    """Over the speech outside the turns: seconds with no clear mic, at a mic where nobody is known, at a mic with
    ONE child bound by a turn and nobody else (the mic says who), and where a voice has to choose (several, or a
    weaker candidate: the board's, a faint turn's; many_s: the part of it with many_children candidates or more)."""
    t = dict.fromkeys(("speech_s", "low_lead_s", "nobody_s", "one_s", "one_short_s", "choose_s", "many_s"), 0.0)
    for r in rest:
        d = dur(r)
        t["speech_s"] += d
        if not clear(r, s):
            t["low_lead_s"] += d
            continue
        turn, board = candidates(bound, passed, seats, r["mics"][0], mid(r), faint=faint)
        if len(turn) == 1 and not board:
            t["one_s"] += d
            if d < attribute.SETTINGS["short_s"]:
                t["one_short_s"] += d
        elif turn or board:
            t["choose_s"] += d
            if len(turn | board) >= s["many_children"]:
                t["many_s"] += d
        else:
            t["nobody_s"] += d
    return t


def shadow(results: list[dict], rest_ix: list[int], bound: list[dict], passed: set[str], seats: attribute.Seats,
           cents: dict, model: str, extra: dict | None, s: dict = SETTINGS, faint: list[dict] | tuple = (),
           scores: dict | None = None) -> dict:
    """What the rule would do with the speech outside the turns, for one voice model, against today's names.
    would_name_s holds only what named() names: one.agree_s, and choose.named_s without many.named_s. by_floor:
    would_name_s at each quantile in "floors" (scores: anchor_scores; None asks no floor). many: the part of choose
    at mics with many_children candidates or more (the voice's pick there is counted, not named). by_length: per
    length band, the speech, the part with a clear mic, and what would be named."""
    one = dict.fromkeys(("agree_s", "weak_s", "other_s", "teacher_s", "none_s"), 0.0)
    choose = dict.fromkeys(("named_s", "teacher_s", "unsure_s", "none_s"), 0.0)
    many = dict.fromkeys(("named_s", "teacher_s", "unsure_s", "none_s"), 0.0)
    by_length = {b: dict.fromkeys(("speech_s", "clear_s", "named_s"), 0.0) for b in bands(s)}
    today = dict.fromkeys(("named_s", "same_s", "other_s", "new_s"), 0.0)
    would = 0.0
    floors = None if scores is None else floors_at(scores, s["floor_q"])
    each = {} if scores is None else {f"{q:.2f}": floors_at(scores, q) for q in s["floors"]}
    by_floor = dict.fromkeys(each, 0.0)
    for i in rest_ix:
        r = results[i]
        d = dur(r)
        was = r.get("named")
        if was:
            today["named_s"] += d
        length = by_length[band(d, s)]
        length["speech_s"] += d
        if not clear(r, s):
            continue
        length["clear_s"] += d
        turn, board = candidates(bound, passed, seats, r["mics"][0], mid(r), faint=faint)
        v = vec_of(i, r, model, extra)
        got = decide(v, turn, board, cents, s["margin"], floors)
        for q, fl in each.items():
            if named(decide(v, turn, board, cents, s["margin"], fl), turn, board, s):
                by_floor[q] += d
        if got["rule"] == "mic":
            one[got["check"] + "_s"] += d
        elif got["rule"] == "voice":
            key = ("none_s" if got["check"] == "none" else "teacher_s" if got["who"] == TEACHER
                   else "named_s" if got["who"] else "unsure_s")
            choose[key] += d
            if len(turn | board) >= s["many_children"]:
                many[key] += d
        who = named(got, turn, board, s)                              # prefer unsure to wrong: no voice, no name
        if who:
            would += d
            length["named_s"] += d
            if not was:
                today["new_s"] += d
            else:
                today["same_s" if was == who else "other_s"] += d
    return {"would_name_s": would, "by_floor": by_floor, "by_length": by_length, "one": one, "choose": choose,
            "many": many, "today": today,
            "anchored": sum(1 for c in cents if c != TEACHER), "teacher_anchor": TEACHER in cents}


def held_out(results: list[dict], bound: list[dict], passed: set[str], seats: attribute.Seats, anch: dict,
             teacher: np.ndarray | None, model: str, extra: dict | None, s: dict = SETTINGS,
             faint: list[dict] | tuple = ()) -> dict:
    """With the truth known: every bound turn of a child who has ANOTHER bound unit, decided with this turn's unit
    left out of the bindings and of the child's anchor. Only clear clips at the turn's own mic are judged (a clip at
    another mic is a classmate calling out or a wrong mic: nobody knows, elsewhere_s).
    mic: right_s / wrong_s by the mic alone; what the voices' veto would withhold of each (veto_right_s is a loss,
    veto_wrong_s a gain); named_right_s / named_wrong_s: what is left once the voice has to agree (the rule).
    voice: right_s / wrong_s / unsure_s at each margin; many: the part of it at mics with many_children candidates
    or more. by_length: per length band, what named() names rightly and wrongly, and what it leaves unnamed."""
    units: dict[str, set] = {}
    for b in bound:
        units.setdefault(b["child"], set()).add(b["unit"])
    mic = dict.fromkeys(("right_s", "wrong_s", "veto_right_s", "veto_wrong_s", "named_right_s", "named_wrong_s"), 0.0)
    by_margin = {f"{m:.2f}": dict.fromkeys(("right_s", "wrong_s", "unsure_s"), 0.0) for m in s["margins"]}
    many = {f"{m:.2f}": dict.fromkeys(("right_s", "wrong_s", "unsure_s"), 0.0) for m in s["margins"]}
    by_length = {b: dict.fromkeys(("right_s", "wrong_s", "unnamed_s"), 0.0) for b in bands(s)}
    t = {"low_lead_s": 0.0, "elsewhere_s": 0.0, "nobody_s": 0.0}
    clips, kids = 0, set()
    for b in bound:
        if len(units[b["child"]]) < 2:
            continue
        cents = centroids(anch, teacher, (b["child"], b["unit"]), s)
        floors = floors_at(anchor_scores(anch, (b["child"], b["unit"]), s), s["floor_q"])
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
            turn, board = candidates(bound, passed, seats, b["mic"], mid(r), skip=b["unit"], faint=faint)
            v = vec_of(i, r, model, extra)
            got = decide(v, turn, board, cents, s["margin"], floors)
            if got["rule"] is None:
                t["nobody_s"] += d
                continue
            clips += 1
            kids.add(b["child"])
            name = named(got, turn, board, s)
            by_length[band(d, s)]["unnamed_s" if not name else "right_s" if name == b["child"] else "wrong_s"] += d
            if got["rule"] == "mic":
                ok = got["who"] == b["child"]
                mic["right_s" if ok else "wrong_s"] += d
                if got["check"] in ("other", "teacher"):
                    mic["veto_right_s" if ok else "veto_wrong_s"] += d
                elif got["check"] == "agree":
                    mic["named_right_s" if ok else "named_wrong_s"] += d
                continue
            for m in s["margins"]:
                who = decide(v, turn, board, cents, m, floors)["who"]
                key = "right_s" if who == b["child"] else "unsure_s" if who in (None, TEACHER) else "wrong_s"
                by_margin[f"{m:.2f}"][key] += d
                if len(turn | board) >= s["many_children"]:
                    many[f"{m:.2f}"][key] += d
    return {"children": len(kids), "clips": clips, **t, "mic": mic, "voice": by_margin, "many": many,
            "by_length": by_length}


def floor_check(results: list[dict], bound: list[dict], anch: dict, teacher: np.ndarray | None, model: str,
                extra: dict | None, s: dict = SETTINGS) -> dict:
    """How well "as close as the child's own clips" tells a child from a classmate, with the truth known (a clear
    clip inside a bound turn, at the turn's mic, is that turn's child), at each quantile in "floors":
      own_s        the child's clips that pass their own floor, the turn's unit left out of the anchor and of the
                   floor (of own_all_s; only children with another unit) - what the floor keeps
      stranger_s   a classmate's clips that pass another child's floor (of stranger_all_s: each clip against each
                   other anchored child) - what the floor lets through by itself
    stranger_named_s: of stranger_all_s, what the whole rule would name at floor_q when the classmate is NOT among
    the lesson's voices (a child with no mic and no turn of their own, speaking into a neighbour's mic): the floor
    and the other voices are all that stand between that child's words and the neighbour's name.
    cos: the cosines behind it, times 100 (own clips with their own anchor; a classmate's with another's)."""
    qs = [f"{q:.2f}" for q in s["floors"]]
    out = {"own_all_s": 0.0, "stranger_all_s": 0.0, "stranger_named_s": 0.0,
           "floors": {q: {"own_s": 0.0, "stranger_s": 0.0} for q in qs}}
    units: dict[str, set] = {}
    for b in bound:
        units.setdefault(b["child"], set()).add(b["unit"])
    full = centroids(anch, teacher, None, s)
    full_scores = anchor_scores(anch, None, s)
    full_floors = {q: floors_at(full_scores, float(q)) for q in qs}
    head = floors_at(full_scores, s["floor_q"])
    own, strange = [], []
    for b in bound:
        cents = scores = None
        if len(units[b["child"]]) > 1:
            cents = centroids(anch, None, (b["child"], b["unit"]), s)
            scores = anchor_scores(anch, (b["child"], b["unit"]), s)
        for i, r in enumerate(results):
            if not (b["a"] <= mid(r) < b["b"]) or not clear(r, s) or r["mics"][0] != b["mic"]:
                continue
            v = vec_of(i, r, model, extra)
            if v is None:
                continue
            d = dur(r)
            if cents is not None and b["child"] in cents and b["child"] in scores:
                mine = float(cents[b["child"]] @ v)
                own.append(mine)
                out["own_all_s"] += d
                for q in qs:
                    if mine >= float(np.quantile(scores[b["child"]], float(q))):
                        out["floors"][q]["own_s"] += d
            others = {c: x for c, x in full.items() if c != b["child"]}
            for c in others:
                if c == TEACHER or c not in full_scores:
                    continue
                score = float(full[c] @ v)
                strange.append(score)
                out["stranger_all_s"] += d
                for q in qs:
                    if score >= full_floors[q][c]:
                        out["floors"][q]["stranger_s"] += d
                if decide(v, {c}, set(), others, s["margin"], head)["check"] == "agree":
                    out["stranger_named_s"] += d
    pct = lambda xs, q: int(round(100 * float(np.percentile(xs, q)))) if xs else None   # noqa: E731
    out["cos"] = {"own_p10": pct(own, 10), "own_p50": pct(own, 50), "stranger_p50": pct(strange, 50),
                  "stranger_p90": pct(strange, 90)}
    return out


def board_check(bound: list[dict], seats: attribute.Seats) -> dict:
    """The turns whose child the board seats somewhere: heard on the board's mic, or on another."""
    out = {"checked": 0, "same": 0, "other": 0}
    for b in bound:
        m = seats.mic_of(b["child"], b["at"])
        if m:
            out["checked"] += 1
            out["same" if m == b["mic"] else "other"] += 1
    return out


def prepare(results: list[dict], rest: list[dict], act: dict, taps: list | None, rturns: list | None,
            seats: attribute.Seats, tracks: dict | None = None, embedders: dict | None = None,
            teacher_spans: list | None = None, allowed: set[str] | None = None, shown: str | None = None,
            s: dict = SETTINGS) -> dict | None:
    """What measure and decisions both stand on, made once: the turns and their bindings, the clips outside the
    turns, the voices this module had to make itself, and per voice model the lesson's anchors, floors and teacher.
    None for a lesson without a turn. It holds children and vectors: it never leaves the process."""
    turns = lesson_turns(taps, rturns, s)
    if not turns:
        return None
    shown = shown or voice.SETTINGS["shown_model"]
    bound, refused, faint = bind(act, turns, s)
    passed = passed_mics(bound, seats, s)
    ids = {id(r) for r in rest}
    rest_ix = [i for i, r in enumerate(results) if id(r) in ids]
    use = {m: e for m, e in (embedders or {}).items() if m in (shown, SECOND)}
    extra: dict = {}
    teacher: dict = {}
    if use and tracks and bound:
        # a voice is needed where a turn's clips anchor a child and where a child is a candidate at a clip's mic
        want = [i for i, r in enumerate(results) if r.get("mics") and (
            any(b["a"] <= mid(r) < b["b"] and b["mic"] == r["mics"][0] for b in bound)
            or (clear(r, s) and sum(map(len, candidates(bound, passed, seats, r["mics"][0], mid(r), faint=faint))) > 0))]
        extra = short_vectors(results, tracks, use, want, s)
        teacher = teacher_anchor(act, tracks, teacher_spans or [], results, use, s)
    voices = []
    for model, key in ((shown, "shown"), (SECOND, "second")):
        if model == shown and key == "second":
            continue
        if not any(model in (r.get("vecs") or {}) for r in results) and not any(model in v for v in extra.values()):
            continue
        anch = child_anchors(results, bound, model, allowed, extra)
        scores = anchor_scores(anch, None, s)
        mics_voice, info = teacher_from_mics(results, rest_ix, model, extra, s)
        who, told = teacher_class(teacher.get(model), mics_voice, info, centroids(anch, None, None, s),
                                  floors_at(scores, s["floor_q"]))
        voices.append({"key": key, "model": model, "anch": anch, "scores": scores, "teacher": who, "told": told,
                       "cents": centroids(anch, who, None, s)})
    return {"turns": turns, "bound": bound, "refused": refused, "faint": faint, "passed": passed, "rest_ix": rest_ix,
            "extra": extra, "voices": voices}


def measure(results: list[dict], rest: list[dict], act: dict, taps: list | None, rturns: list | None,
            seats: attribute.Seats, tracks: dict | None = None, embedders: dict | None = None,
            teacher_spans: list | None = None, allowed: set[str] | None = None, shown: str | None = None,
            s: dict = SETTINGS, ready: dict | None = None) -> dict | None:
    """The report's mics.enrol.mic_first, or None for a lesson without a turn. results: attribute's, every child
    segment; rest: those outside the turns (what the voice groups are made of). ready: prepare()'s answer for the
    same lesson, when the caller has it already (the probe, which asks decisions() too)."""
    p = ready or prepare(results, rest, act, taps, rturns, seats, tracks, embedders, teacher_spans, allowed, shown, s)
    if p is None:
        return None
    bound, faint, passed = p["bound"], p["faint"], p["passed"]
    homes: dict[str, set] = {}
    for b in bound:
        if b["mic"] not in passed:
            homes.setdefault(b["child"], set()).add(b["mic"])
    out = {"turns": {"all": len(p["turns"]), "bound": len(bound), "refused": p["refused"],
                     "at_passed_mics": sum(1 for b in bound if b["mic"] in passed)},
           "children": {"bound": len(homes), "at_two_mics": sum(1 for v in homes.values() if len(v) > 1),
                        "board_only": len(set(seats.by_child) - set(homes)),
                        "faint_only": len({w["child"] for w in faint} - set(homes))},
           "board": board_check(bound, seats), "passed_mics": len(passed),
           "reach": reach(rest, bound, passed, seats, s, faint)}
    out["short_clips_embedded"] = len(p["extra"])
    for v in p["voices"]:
        part = shadow(results, p["rest_ix"], bound, passed, seats, v["cents"], v["model"], p["extra"], s, faint,
                      v["scores"])
        part["teacher"] = v["told"]
        part["held_out"] = held_out(results, bound, passed, seats, v["anch"], v["teacher"], v["model"], p["extra"], s,
                                    faint)
        part["floor_check"] = floor_check(results, bound, v["anch"], v["teacher"], v["model"], p["extra"], s)
        part["voice_model"] = v["model"]
        out[v["key"]] = part
    return dict(_r(out), lead_db=s["lead_db"], margin=s["margin"], floor_q=s["floor_q"])


def live_names(results: list[dict], seats: attribute.Seats, ready: dict | None, model: str = LIVE_MODEL,
               s: dict = SETTINGS) -> dict[int, str]:
    """{index into results: child} for the clips outside the children's own turns that the rule NAMES with this voice
    model: exactly the rows decisions() marks named for it (named() is the one rule). {} for a lesson without a turn,
    or when the model gave no voice in this lesson (no voice, no name). Holds children: it never leaves the process."""
    if ready is None:
        return {}
    v = next((x for x in ready["voices"] if x["model"] == model), None)
    if v is None:
        return {}
    bound, faint, passed, extra = ready["bound"], ready["faint"], ready["passed"], ready["extra"]
    floors = None if v["scores"] is None else floors_at(v["scores"], s["floor_q"])
    out: dict[int, str] = {}
    for i in ready["rest_ix"]:
        r = results[i]
        if not clear(r, s):
            continue
        turn, board = candidates(bound, passed, seats, r["mics"][0], mid(r), faint=faint)
        got = decide(vec_of(i, r, model, extra), turn, board, v["cents"], s["margin"], floors)
        who = named(got, turn, board, s)
        if who:
            out[i] = who
    return out


def why_none_code(ready: dict | None, rc_rows: list[dict] | None = None, taps_count: int = 0,
                  on: bool = True, model: str = LIVE_MODEL) -> str:
    """Short safe reason code (never a child id or forbidden key) when automatic mic-first naming named 0 children."""
    if not on:
        return "silent_testing"
    rows = [r for r in (rc_rows or []) if isinstance(r, dict)]
    if ready is None:
        if rows:
            reasons = [str(r.get("reason") or "") for r in rows if r.get("outcome") == "refused"]
            if any(x == "too_little_speech" for x in reasons):
                return "roll_call_too_short"
            if any(x in ("no_mic_heard", "no_audio") for x in reasons):
                return "roll_call_no_mic"
            if any(x in ("not_one_voice", "mic_unclear") for x in reasons):
                return "roll_call_mixed"
            return "roll_call_refused"
        if taps_count <= 0:
            return "no_roll_call_or_taps"
        return "turns_not_bound"
    if not ready.get("bound"):
        if rows and all(r.get("outcome") == "refused" for r in rows):
            reasons = [str(r.get("reason") or "") for r in rows]
            if any(x == "too_little_speech" for x in reasons):
                return "roll_call_too_short"
            if any(x in ("no_mic_heard", "no_audio") for x in reasons):
                return "roll_call_no_mic"
            if any(x in ("not_one_voice", "mic_unclear") for x in reasons):
                return "roll_call_mixed"
            return "roll_call_refused"
        return "turns_not_bound"
    v = next((x for x in (ready.get("voices") or []) if x.get("model") == model), None)
    if v is None or len(v.get("cents") or {}) <= 1:
        return "single_voice"
    return "no_clear_match"


def decisions(results: list[dict], seats: attribute.Seats, ready: dict | None, rec: str | None = None,
              s: dict = SETTINGS) -> list[dict]:
    """What the rule says of EACH clip outside the children's own turns, for the hand-checked set's scorer (the
    owner's outside review, 11 Dec 2026: 300 turns, two people, 99 % of the names right and none wrong before it
    may name). One row per clip and voice model ("shown", "second"; None for a lesson with no voice at all):
      {"rec", "a", "e", "mic", "len", "band", "model", "rule", "check", "who", "named", "cands"}
    rule / check as decide() gives them, check "low_lead" for a clip no mic clearly leads; who: the mic's child or
    the voice's pick, "T" for the teacher, None; named: what named() says, the ONLY thing that would be a name;
    cands: the children known at the clip's mic. A hand-checked turn is this clip when it is at the same mic and
    this clip covers half of it or more.
    The clips INSIDE the turns are not here: they are the lesson's enrolment clips, and a check that used them
    would mark its own homework (held_out judges those, each with its own turn left out).
    THIS LIST NAMES CHILDREN. It is for a file on the lesson server only: never the report, never a log line,
    never a message. ready: prepare()'s answer."""
    if ready is None:
        return []
    bound, faint, passed, extra = ready["bound"], ready["faint"], ready["passed"], ready["extra"]
    voices = ready["voices"] or [{"key": None, "model": None, "cents": {}, "scores": None}]
    floors = [None if v["scores"] is None else floors_at(v["scores"], s["floor_q"]) for v in voices]
    rows = []
    for i in ready["rest_ix"]:
        r = results[i]
        d = dur(r)
        row = {"rec": rec, "a": round(float(r["a"]), 2), "e": round(float(r["e"]), 2),
               "mic": r["mics"][0] if r.get("mics") else None, "len": round(d, 2), "band": band(d, s)}
        if not clear(r, s):
            rows += [dict(row, model=v["key"], rule=None, check="low_lead", who=None, named=False, cands=0)
                     for v in voices]
            continue
        turn, board = candidates(bound, passed, seats, r["mics"][0], mid(r), faint=faint)
        for v, fl in zip(voices, floors):
            got = decide(None if v["model"] is None else vec_of(i, r, v["model"], extra), turn, board, v["cents"],
                         s["margin"], fl)
            rows.append(dict(row, model=v["key"], rule=got["rule"], check=got["check"],
                             who="T" if got["who"] == TEACHER else got["who"],
                             named=named(got, turn, board, s) is not None, cands=len(turn | board)))
    return rows
