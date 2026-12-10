"""Auto-teach: a daily reading that teaches a child's voiceprint by itself (owner, 1 Dec 2026; D2, D4, D8).

Every lesson each child reads a short script at their own Lark mic (rollcall.py, part "script"). A child's first two
readings wait for the teacher ("this is <child>"); after that the DATABASE trusts the child's readings
(lesson_monitor_voice_reading_trust) and a reading may teach by itself, but only when this engine finds nothing
doubtful about it. Anything doubtful waits for the teacher, with a code the app words:

  not_one_voice   the reading's windows are not clearly one voice (one-voice score under 0.65)
  short           under 8 s of clean speech
  not_seat_mic    the mic board seats the child at another mic at that moment
  sounds_like     the voice is clearly closer to another child's print (rollcall.sounds_like)
  no_print        the child has under 20 s of TEACHER-CONFIRMED samples heard on a Lark mic
  weak_match      not close enough to the child's own confirmed samples
  close_to_other  too close to another child's print (any consenting child in the school, not only the class)
  no_others       no other child in the school has a voiceprint yet, so nothing shows it is not someone else
  models_disagree the next speaker model does not rank the child first
  auto_share      the print would become more than half automatic samples
  auto_off        the circuit breaker is off: too many automatic readings were found wrong
  check           a random check: about 15 % of readings that would teach themselves go to the teacher anyway
                  (the database stores it as NO reason, so only the sealed pending file knows it was a check)
And from the database, when it refuses to name one (lesson_monitor_auto_name_voice_groups): first_readings, paused,
no_consent, not_reading, answered, not_suggested.

ANCHORING (D7): the reading is scored ONLY against the child's teacher-confirmed Lark samples (src "answer", ch
"lark"), never against automatic or tap samples, so a print cannot drift on its own decisions. Other children are
scored against their whole print, EVERY consenting child with any sample at all (review F3, 1 Dec 2026: a child with
one confirmed 15 s reading is exactly the roll-out case, and a sibling's small print must still be compared). With no
other print anywhere the reading waits ("no_others"): a margin over nobody proves nothing.

THE RULE (D8). Calibration live (scoring.Calibration) and able to judge a reading (fitted on raw scores):
P(own) >= p_auto (0.99) and every other child's P <= 0.01. Otherwise the raw rule: own score >= the model's naming
threshold + 0.10, own - best other >= 0.15, and the next loaded model also ranks the child first.

A CLEAN ROLL CALL (owner, 10 Dec 2026: "Yes, when the roll call is clean"). A voice roll call (read + talk, kind
"roll_call") teaches the tapped child's voice at once, with no teacher confirmation first, when decide_roll_call finds
nothing doubtful. Who the child is comes from the teacher's tap and the child's own mic, not from a voice match, so the
reading's trust (first_readings), anchors, no_others, auto_share and the random check do not apply. It waits with:

  not_one_voice   one-voice score under 0.65 (the roll call's own bar for a group is 0.55)
  short           under 20 s of clean speech
  mic_unclear     its parts were heard at two different mics
  not_seat_mic    the mic board seats the child at another mic at that moment
  sounds_like     the voice is clearly closer to another child's print
  weak_match      the child already has 8 s or more of Lark samples and this voice is under the naming threshold to them
  close_to_other  another child's print (any consenting child) is over the naming threshold and not 0.15 behind the
                  child's own
  same_voice      another child's roll call in the SAME lesson is the same voice by the naming threshold (both wait)
  auto_off        the circuit breaker
And from the database: paused (a teacher took one of the child's automatic answers back; lifted by two confirmations),
no_consent, answered, not_suggested. Its samples carry src "roll" (nightly.auto_src), not "auto": voiceprints.capped
keeps "auto" samples to half of a print, which would throw a first roll call away. They name the child in later lessons
but never anchor a reading (D7 stands). The teacher's undo is the same as for a reading ("Not <child>", or Change under Name the
voices): the samples come back out, the child is paused, and the breaker counts it.

CIRCUIT BREAKER: the teacher's answers to the checks (audited) and every automatic reading a teacher changed or took
back (corrected) are counted in autoteach.json (ids and counts, no voice data). With at least 50 of them, more than
2 % wrong switches auto-teach off ("auto_off") until the owner resets the file. Published in Admin > Voices' health.
"""
from __future__ import annotations

import hashlib
import json

import numpy as np

SETTINGS = {
    "one_voice_min": 0.65,
    "clean_min_s": 8.0,
    "confirmed_min_s": 20.0,     # teacher-confirmed Lark seconds before a reading may teach by itself
    "raw_extra": 0.10,           # raw rule: own score >= the model's naming threshold + this
    "raw_margin": 0.15,          # raw rule: own score - the best other child's >= this
    "p_auto": 0.99,              # calibrated rule: own posterior >= this
    "p_other_max": 0.01,         # calibrated rule: every other child's posterior <= this
    "check_fraction": 0.15,      # of the readings that would teach themselves, this share goes to the teacher
    "breaker_min": 50,           # audited + corrected readings needed before the breaker may switch off
    "breaker_wrong_pct": 2.0,    # more than this share wrong switches auto-teach off
    "top_k": 3,
    # A clean roll call (decide_roll_call)
    "roll_call_min_s": 20.0,     # clean speech of the child's roll call, both parts together
    "roll_call_own_min_s": 8.0,  # Lark seconds the child must already have before the roll call is compared with them
}

WAIT_CODES = ("not_one_voice", "short", "not_seat_mic", "sounds_like", "no_print", "weak_match", "close_to_other",
              "no_others", "models_disagree", "auto_share", "auto_off", "check", "mic_unclear", "same_voice")
DB_WAIT_CODES = ("first_readings", "paused", "no_consent", "not_reading", "answered", "not_suggested")
DETAIL_KEYS = ("score", "other", "margin", "clean_s", "mic", "share", "one_voice", "model", "calibration")


# ------------------------------------------------------------------ which samples anchor a reading
def is_anchor(x: dict) -> bool:
    """A teacher-confirmed sample heard on a Lark mic: the only samples a reading is scored against (D7)."""
    return x.get("src") == "answer" and x.get("ch") == "lark"


def anchors(samples: list[dict], exclude_rid: str | None = None) -> list[dict]:
    return [x for x in samples or [] if is_anchor(x) and (exclude_rid is None or x.get("rid") != exclude_rid)]


def _scores(vec: np.ndarray, prints: dict[str, list], k: int) -> dict[str, float]:
    out = {}
    for sid, vs in prints.items():
        if len(vs):
            c = np.asarray(vs, dtype=np.float64) @ np.asarray(vec, dtype=np.float64)
            # as attribute.child_scores (10 Dec 2026): a NaN sample is left out, never the child's whole score. A NaN
            # passed every "too weak / too close" test below (a comparison with NaN is False) and so could teach.
            c = np.sort(c[np.isfinite(c)])[::-1]
            if len(c):
                out[sid] = float(np.mean(c[:k]))
    return out


def _r(v, n=4):
    return None if v is None or not np.isfinite(v) else round(float(v), n)


# ------------------------------------------------------------------ the decision
def decide(reading: dict, vecs: dict, child: str, own: dict, others: dict, *, shown: str, threshold: float,
           next_model: str | None = None, confirmed_s: float = 0.0, counts: tuple[int, int] = (0, 0),
           seat_mic: str | None = None, sounds_like: str | None = None, calib=None, breaker_off: bool = False,
           check: bool = False, s: dict = SETTINGS) -> dict:
    """{"teach": bool, "eligible": bool, "why": code | None, "detail": {numbers and codes}}. Pure.
    reading: rollcall's group["reading"] ({mic, share, clean_s, one_voice}); vecs: {model: the reading's vector};
    own: {model: [the child's ANCHOR vectors]}; others: {model: {other child: [vectors]}} (every consenting child with
    a print, the child itself left out); counts: (samples, auto samples) of the child's shown-model print; calib: a
    LIVE scoring.Calibration, or None for the raw rule. teach is True only when nothing is doubtful and it is not a
    check; eligible says it would have taught itself (a check included)."""
    det = {"clean_s": _r(reading.get("clean_s"), 1), "mic": reading.get("mic"), "share": _r(reading.get("share"), 2),
           "one_voice": _r(reading.get("one_voice"), 3), "model": shown,
           "calibration": calib.tag() if calib is not None else "raw"}

    def wait(why):
        return {"teach": False, "eligible": False, "why": why, "detail": det}
    if reading.get("one_voice") is None or float(reading["one_voice"]) < s["one_voice_min"]:
        return wait("not_one_voice")
    if float(reading.get("clean_s") or 0.0) < s["clean_min_s"]:
        return wait("short")
    if seat_mic and reading.get("mic") and seat_mic != reading.get("mic"):
        return wait("not_seat_mic")
    if sounds_like:
        return wait("sounds_like")
    if confirmed_s < s["confirmed_min_s"] or not len(own.get(shown) or []) or shown not in vecs:
        return wait("no_print")
    v = np.asarray(vecs[shown], dtype=np.float64)
    if not np.all(np.isfinite(v)):
        return wait("not_one_voice")  # a vector that is not a number says nothing about whose voice it is
    mine = _scores(v, {child: own[shown]}, s["top_k"]).get(child)
    oth = _scores(v, {c: vs for c, vs in (others.get(shown) or {}).items() if c != child}, s["top_k"])
    best_other = max(oth.values()) if oth else None
    det.update(score=_r(mine), other=_r(best_other),
               margin=_r(mine - best_other) if mine is not None and best_other is not None else None)
    if best_other is None:
        return wait("no_others")      # nobody to compare with: the margin would prove nothing (precision first)
    post = calib.reading_posteriors(shown, mine, oth, float(reading.get("clean_s") or 0.0)) if calib is not None else None
    if post is None:
        det["calibration"] = "raw"     # no live calibration, or one that cannot judge a reading: the raw rule
    if post is not None:
        p_own, p_other = post
        det.update(score=_r(p_own), other=_r(p_other), margin=None)
        if p_own < s["p_auto"]:
            return wait("weak_match")
        if p_other is not None and p_other > s["p_other_max"]:
            return wait("close_to_other")
    else:
        if mine is None or mine < threshold + s["raw_extra"]:
            return wait("weak_match")
        if best_other is not None and mine - best_other < s["raw_margin"]:
            return wait("close_to_other")
        if next_model:
            if next_model not in vecs or not len(own.get(next_model) or []):
                return wait("models_disagree")
            v2 = np.asarray(vecs[next_model], dtype=np.float64)
            m2 = _scores(v2, {child: own[next_model]}, s["top_k"]).get(child)
            o2 = _scores(v2, {c: vs for c, vs in (others.get(next_model) or {}).items() if c != child}, s["top_k"])
            if m2 is None or (o2 and max(o2.values()) >= m2):
                return wait("models_disagree")
    total, auto = counts
    if 2 * (auto + 1) > total + 1:     # with this one, auto samples would pass half of the print
        return wait("auto_share")
    if breaker_off:
        return wait("auto_off")
    if check:
        return {"teach": False, "eligible": True, "why": "check", "detail": det}
    return {"teach": True, "eligible": True, "why": None, "detail": det}


def decide_roll_call(group: dict, child: str, own: list, others: dict, peers: dict, *, shown: str, threshold: float,
                     own_s: float = 0.0, seat_mic: str | None = None, breaker_off: bool = False,
                     s: dict = SETTINGS) -> dict:
    """{"teach", "eligible", "why", "detail"} for one child's voice roll call (rollcall._part_group, kind "roll_call").
    Pure. own: the child's Lark sample vectors of the shown model from OTHER lessons (own_s: their seconds); others:
    {other child: [vectors]}, every consenting child with any sample; peers: {other child: the shown-model vector of
    their roll call in this same lesson}. The child is known by the tap and the mic, so nothing here needs a print:
    the prints and the peers can only make it wait."""
    mics = list((group.get("enrol") or {}).get("mics") or [])
    one = group.get("score")
    secs = float(group.get("seconds") or 0.0)
    det = {"clean_s": _r(secs, 1), "mic": mics[0] if len(mics) == 1 else None, "one_voice": _r(one, 3),
           "model": shown, "calibration": "roll_call"}

    def wait(why):
        return {"teach": False, "eligible": False, "why": why, "detail": det}
    vec = (group.get("vecs") or {}).get(shown)
    if one is None or not np.isfinite(one) or float(one) < s["one_voice_min"] or vec is None \
            or not np.all(np.isfinite(np.asarray(vec, dtype=np.float64))):
        return wait("not_one_voice")
    if secs < s["roll_call_min_s"]:
        return wait("short")
    if len(mics) != 1:
        return wait("mic_unclear")
    if seat_mic and seat_mic != mics[0]:
        return wait("not_seat_mic")
    if group.get("sounds_like"):
        return wait("sounds_like")
    v = np.asarray(vec, dtype=np.float64)
    mine = _scores(v, {child: own}, s["top_k"]).get(child) if own_s >= s["roll_call_own_min_s"] and len(own) else None
    oth = _scores(v, {c: vs for c, vs in (others or {}).items() if c != child}, s["top_k"])
    best_other = max(oth.values()) if oth else None
    det.update(score=_r(mine), other=_r(best_other),
               margin=_r(mine - best_other) if mine is not None and best_other is not None else None)
    if mine is not None and mine < threshold:
        return wait("weak_match")
    if best_other is not None and best_other >= threshold and (mine is None or mine - best_other < s["raw_margin"]):
        return wait("close_to_other")
    for c, pv in (peers or {}).items():
        if c == child or pv is None:
            continue
        cos = float(np.asarray(pv, dtype=np.float64) @ v)
        if not np.isfinite(cos) or cos >= threshold:   # a peer that cannot be compared is not shown to be another voice
            return wait("same_voice")
    if breaker_off:
        return wait("auto_off")
    return {"teach": True, "eligible": True, "why": None, "detail": det}


def clean_detail(d: dict) -> dict:
    """The detail the database keeps (auto_detail): the whitelisted keys, numbers and short codes only."""
    out = {}
    for k in DETAIL_KEYS:
        v = (d or {}).get(k)
        if isinstance(v, bool) or v is None:
            continue
        if isinstance(v, (int, float)) and np.isfinite(v):
            out[k] = v
        elif isinstance(v, str) and len(v) <= 40 and all(ch.isalnum() or ch in "_:-." for ch in v):
            out[k] = v
    return out


def is_check(rid: str | None, key: str, s: dict = SETTINGS) -> bool:
    """Deterministic: the same recording and group are a check or not on every rerun (like voice.is_blind)."""
    if not rid or s.get("check_fraction", 0) <= 0:
        return False
    h = int.from_bytes(hashlib.sha256(f"check:{rid}:{key}".encode()).digest()[:8], "big")
    return (h % 10000) < int(round(s["check_fraction"] * 10000))


# ------------------------------------------------------------------ the circuit breaker
def state_file():
    import voiceprints
    return voiceprints.vp_dir() / "autoteach.json"


def load_state() -> dict:
    p = state_file()
    if not p.exists():
        return {"audited": {}, "corrected": {}}
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
    except ValueError:
        return {"audited": {}, "corrected": {}}
    d.setdefault("audited", {})
    d.setdefault("corrected", {})
    return d


def save_state(d: dict) -> None:
    # whole or not at all (10 Dec 2026, engine review): a half-written file read as {} and switched a tripped breaker
    # back on
    import voiceprints
    voiceprints.write_atomic(state_file(), json.dumps(d, separators=(",", ":")))


def note_teacher_answer(rid: str, key: str, g: dict, a: dict) -> None:
    """A teacher's answer to a reading that would have taught itself (a check: right or wrong) or that did (auto:
    a different answer is a correction). On a check every answer other than "this is the suggested child" counts as
    wrong, "unknown" included: the reading card's "Not <child>" sends "unknown" (RollCallResults.tsx) and is the main
    way a teacher rejects a check. Precision first: a teacher who cannot tell is not a teacher who agrees. A check
    answered again keeps only its latest answer (one tag per group)."""
    d = load_state()
    tag = f"{rid}:{key}"
    right = bool(a.get("answer") == "child" and a.get("student_id")
                 and a.get("student_id") == (g.get("auto") or g.get("student")))
    if g.get("auto"):
        if not right:
            d["corrected"][tag] = 1
    elif g.get("eligible"):
        d["audited"][tag] = "right" if right else "wrong"
    save_state(d)


def note_untrained(rid: str, key: str) -> None:
    """An automatic answer a teacher took back (cleared): counted as corrected (precision first)."""
    import voiceprints
    g = ((voiceprints.load_pending(rid) or {}).get("groups") or {}).get(key) or {}
    if g.get("auto"):
        d = load_state()
        d["corrected"][f"{rid}:{key}"] = 1
        save_state(d)


def breaker(d: dict | None = None, s: dict = SETTINGS) -> dict:
    """{"audited", "audited_wrong", "corrected", "n", "wrong", "wrong_pct", "off"}: counts only."""
    d = d if d is not None else load_state()
    audited = len(d.get("audited") or {})
    aw = sum(1 for v in (d.get("audited") or {}).values() if v == "wrong")
    corrected = len(d.get("corrected") or {})
    n, wrong = audited + corrected, aw + corrected
    pct = round(100.0 * wrong / n, 2) if n else None
    off = bool(n >= s["breaker_min"] and pct is not None and pct > s["breaker_wrong_pct"]) or bool(d.get("off"))
    return {"audited": audited, "audited_wrong": aw, "corrected": corrected, "n": n, "wrong": wrong, "wrong_pct": pct,
            "off": off}
