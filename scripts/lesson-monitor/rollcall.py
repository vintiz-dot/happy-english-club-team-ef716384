"""Voice roll call (owner, 30 Nov 2026; docs/VOICE_ROLL_CALL.md): each child's voice from a short activity in class.

THE ACTIVITY (the app's /teacher/voice-roll-call screen)
  One child at a time sits at their own Lark mic and READS a card (about 30 s), then TALKS about pictures, reading the
  questions themselves (about 45 s). The teacher stands two big steps back and stays quiet. The screen writes the same
  lesson_speaker_marks rows as "Who's speaking", one-child marks with roll_call_part 'read' / 'talk' (migration
  20261130210000), and a stop at the end.

WHY NOT THE ORDINARY TAPS (enrol.py)
  A normal tap ends at the teacher's first 2 s of speech (voice.tap_turns), which suits a lesson but cut the old voice
  card into pieces each time the teacher asked a question. A roll-call part runs from its mark to the NEXT mark of any
  kind (at most `max_part_s`); the teacher's frames inside it are simply left out (enrol.clean_windows). Read and talk
  are kept as SEPARATE samples, because a child sounds different reading and talking and the engine scores a child by
  their best few samples (attribute.SETTINGS top_k).

WHAT IS CHECKED, PER PART (ids, codes and numbers into the report's mics.enrol.roll_call; never audio or a vector)
  right mic   enrol.turn_mic_detail, frame by frame: "no_mic_heard" (no Lark mic heard the child: typically they spoke
              next to the teacher), "mic_unclear" (no one mic carried it), "no_audio" (that mic has no track)
  enough      the child's clean speech over both parts reaches `min_speech_s`, else "too_little_speech"
  one voice   the child's windows are one voice (enrol's one_voice_min), else "not_one_voice"
  who         when the voice is clearly closer to ANOTHER enrolled child's print than to the tapped child's, the group
              says so ("sounds_like"): the teacher is warned to listen. It never changes the suggestion.

NOTHING IS LEARNED UNTIL THE TEACHER CONFIRMS: the child's group goes to the report like any voice card, suggested as
the tapped child; only the teacher's "this is <child>" teaches (nightly.learn_from_answers adds each part as its own
dated sample). A roll call of a child without voiceprint consent is refused by the database and skipped here.
"""
from __future__ import annotations

import numpy as np

import attribute
import enrol
import voice

SR = 16000
PARTS = ("read", "talk")
SETTINGS = {
    "max_part_s": 150.0,       # a forgotten "Done" ends the part here (the screen stops itself at 120 s)
    "min_part_s": 3.0,
    "trim_s": 0.5,             # the tap comes a moment before the child starts
    "min_speech_s": enrol.SETTINGS["min_speech_s"],   # clean speech of one child in one lesson, both parts together
    "sounds_like_margin": 0.05,
}


def split_marks(marks: list[dict]) -> tuple[list[dict], list[dict]]:
    """(the marks for the ordinary taps, the roll-call marks). A roll-call mark stays in the first list as kind
    "roll_call": it starts no ordinary turn (voice.tap_turns starts one only at "student") but still ends the one
    before it."""
    plain, rc = [], []
    for m in marks or []:
        if m.get("part") in PARTS and m.get("kind") == "student" and len(m.get("student_ids") or []) == 1:
            rc.append(m)
            plain.append(dict(m, kind="roll_call"))
        else:
            plain.append(m)
    return plain, rc


def turns_from_marks(marks: list[dict], duration_s: float, s: dict = SETTINGS) -> list[tuple[str, float, float, str]]:
    """[(child, from, to, part)] in lesson seconds: each roll-call mark until the next mark of any kind, at most
    max_part_s; never ended by the teacher's voice."""
    ms = sorted((m for m in marks or [] if m.get("t_s") is not None), key=lambda m: float(m["t_s"]))
    out = []
    for i, m in enumerate(ms):
        ids = m.get("student_ids") or []
        if m.get("part") not in PARTS or m.get("kind") not in ("student", "roll_call") or len(ids) != 1:
            continue
        a = max(0.0, float(m["t_s"]) + s["trim_s"])
        b = float(ms[i + 1]["t_s"]) if i + 1 < len(ms) else a + s["max_part_s"]
        b = min(b, a + s["max_part_s"], float(duration_s))
        if b - a >= s["min_part_s"]:
            out.append((ids[0], a, b, m["part"]))
    return out


def _r(v, n=1):
    return None if v is None or not np.isfinite(v) else round(float(v), n)


def enrol_parts(act: dict, audio: dict[str, np.ndarray], rturns: list[tuple[str, float, float, str]], embedders: dict,
                prints: dict | None = None, s: dict = SETTINGS, shown: str | None = None) -> tuple[list[dict], list[dict]]:
    """(groups, rows). groups: one per child, in the shape enrol.enrol_groups gives, plus "parts" ([{"part", "seconds",
    "vecs"}], one sample each once confirmed) and "roll_call": True. rows: one per roll-call part, ids and numbers only;
    a row of a kept group carries "_g" (the group itself) until name_rows() swaps it for the group's final key."""
    shown = shown or voice.SETTINGS["shown_model"]
    es = enrol.SETTINGS
    rows: list[dict] = []
    per: dict[str, dict] = {}
    for sid, a, b, part in rturns:
        d = enrol.turn_mic_detail(act, a, b)
        row = {"child": sid, "part": part, "outcome": "refused", "reason": None, "seconds": _r(b - a),
               "clean_s": None, "heard_s": _r(d["heard_s"]), "teacher_s": _r(d["teacher_s"]), "share": _r(d["share"], 2),
               "lead_db": _r(d["lead_db"]), "mic": d["mic"]}
        rows.append(row)
        mic = d["mic"]
        if mic is None:
            row["reason"] = d["reason"] or "mic_unclear"
            continue
        if mic not in audio:
            row["reason"] = "no_audio"
            continue
        wins = enrol.clean_windows(act, mic, a, b)
        row["clean_s"] = _r(sum(e - t for t, e in wins))
        if not wins:
            row["reason"] = "too_little_speech"
            continue
        c = per.setdefault(sid, {"parts": [], "first": a})
        c["parts"].append({"part": part, "mic": mic, "wins": wins, "row": row})

    groups = []
    for sid, c in sorted(per.items(), key=lambda kv: kv[1]["first"]):
        secs = sum(e - t for p in c["parts"] for t, e in p["wins"])

        def refuse(reason):
            for p in c["parts"]:
                p["row"]["reason"] = reason
        if secs < s["min_speech_s"]:
            refuse("too_little_speech")
            continue
        wins = [(p["mic"], t, e, k) for k, p in enumerate(c["parts"]) for t, e in p["wins"]]
        w = np.array([e - t for _, t, e, _ in wins])
        vecs_by: dict[str, np.ndarray] = {}
        for model, emb in embedders.items():
            try:
                vecs_by[model] = np.array([voice.unit(np.asarray(emb.embed(audio[m][int(t * SR): int(e * SR)]), dtype=np.float64))
                                           for m, t, e, _ in wins])
            except Exception:  # noqa: BLE001 - an extra model failing leaves only its vector out
                if model == shown:
                    raise
        if shown not in vecs_by:
            continue
        V = vecs_by[shown]
        mean = voice.unit((V * w[:, None]).sum(axis=0))
        one = float(np.median(V @ mean))
        if not np.isfinite(one) or one < es["one_voice_min"]:
            refuse("not_one_voice")
            continue
        which = np.array([k for _, _, _, k in wins])
        parts = []
        for k, p in enumerate(c["parts"]):
            sel = which == k
            pw = w[sel]
            parts.append({"part": p["part"], "seconds": round(float(pw.sum()), 1),
                          "vecs": {m: voice.unit((vs[sel] * pw[:, None]).sum(axis=0)) for m, vs in vecs_by.items()}})
        vecs = {m: voice.unit((vs * w[:, None]).sum(axis=0)) for m, vs in vecs_by.items()}
        g = {"key": None, "segments": [], "lines": [], "seconds": round(secs, 1), "vec": vecs[shown], "vecs": vecs,
             "suggested": sid, "score": round(one, 3), "blind": False, "guesses": {}, "roll_call": True,
             "enrol": {"mics": sorted({p["mic"] for p in c["parts"]}), "windows": len(wins), "one_voice": round(one, 3),
                       "roll_call": True},
             "spans": [(t, e) for _, t, e, _ in wins], "parts": parts}
        other = sounds_like(vecs[shown], sid, (prints or {}).get(shown) or {}, shown, s)
        if other:
            g["sounds_like"] = other
        groups.append(g)
        for p in c["parts"]:
            p["row"].update(outcome="group", reason=None, _g=g)
            if other:
                p["row"]["sounds_like"] = other
    return groups, rows


def sounds_like(vec: np.ndarray, sid: str, prints: dict, model: str, s: dict = SETTINGS) -> str | None:
    """Another child whose print this voice clearly matches better than the tapped child's (over the model's naming
    threshold and `sounds_like_margin` ahead), else None. A warning for the teacher only."""
    if not prints:
        return None
    scores = attribute.child_scores(vec, prints, attribute.SETTINGS["top_k"])
    others = sorted(((v, c) for c, v in scores.items() if c != sid), reverse=True)
    if not others:
        return None
    best, who = others[0]
    mine = scores.get(sid)
    if best >= voice.threshold_for(model) and (mine is None or best - mine >= s["sounds_like_margin"]):
        return who
    return None


def name_rows(rows: list[dict]) -> list[dict]:
    """The rows as the report carries them: a kept group's final key (after multimic.merge_groups renumbered it)."""
    out = []
    for r in rows:
        r = dict(r)
        g = r.pop("_g", None)
        if g is not None:
            r["group"] = g.get("key")
        out.append({k: v for k, v in r.items() if v is not None})
    return out
