"""Voice enrolment in class on the Lark mics (owner, 28 Nov 2026): 2-3 minutes per child, the teacher taps who.

THE ACTIVITY ("My voice card", about 2.5 minutes a child; 3-4 children per lesson keeps it under 10 minutes)
  The child sits at their numbered mic (the mic board says which). The teacher taps the child on "Who's speaking"
  just before they start and taps "stop" (or the next child) when they finish; nobody else talks meanwhile.
  The teacher stays a step back: a child speaking right next to the teacher reaches the mics the way the teacher's own
  voice does, so the lapel takes it for the teacher and no Lark mic carries it ("no_mic_heard"). Sun Class 29 Nov
  most likely lost all ten voice cards that way: its first 35 minutes had no child speech on any Lark mic, only
  "teacher" and the room mic.
    1. Read aloud (about 40 s): the three sentences on the card, at their level (ACTIVITY_CARDS).
    2. Answer (about 60 s): the teacher asks three of the card's questions; the child answers in full sentences.
    3. Tell (about 40 s): the child describes the picture on the card, or their weekend, without stopping.
  Reading gives a steady voice; answering and telling give the voice the child uses in class. All three are needed:
  a child sounds different reading and talking.

WHAT THE JOB DOES WITH IT (enrol_groups)
  Each tapped turn is matched to the mic that carries it, frame by frame (turn_mic_detail: the mic clearly loudest
  in most of the turn's child-speech frames); only the frames that mic leads, with the teacher silent, are used, cut
  into 3-second windows and embedded by every speaker model. A turn is refused, with a reason and its numbers, when
  no Lark mic heard the child ("no_mic_heard"), when no one mic carries it ("mic_unclear"), when it has under
  `min_speech_s` of clean speech, or when its windows are not one voice (another child talked too). What is left
  becomes ONE voice group per child, suggested as the tapped child.

NOTHING IS LEARNED UNTIL THE TEACHER CONFIRMS: the group goes to the report like any other, and only the teacher's
answer "this is <child>" on the review page makes it voiceprint samples (nightly.learn_from_answers, unchanged).
A tap alone never teaches: a child can be tapped by mistake, or two children can swap seats.
"""
from __future__ import annotations

import numpy as np

import segments
import voice

SR = 16000
SETTINGS = {
    "window_s": 3.0,
    "min_window_s": 1.5,
    "min_speech_s": 20.0,     # clean speech a turn needs before it can be offered (voice.SETTINGS enrol_min_s)
    # Which mic carries a tapped turn is decided FRAME BY FRAME (owner, 30 Nov 2026, "fix the mic unclear refusals"):
    # the old rule asked one mic to be 6 dB louder than every other over the WHOLE turn (90th percentile), and chose
    # that mic by excess over its floor while measuring the lead in raw level, so a neighbour with a quieter floor
    # could win the choice and then trail the child's own mic (a negative lead: refused). Now each frame of child speech (teacher
    # silent) goes to the mic that is mic_lead_db louder than every other mic in that frame; the turn's mic is the one
    # that wins at least mic_share of those frames, and only the frames it wins are used. A wrong pick still cannot
    # teach anything: the windows must be one voice and the teacher confirms the group.
    "mic_lead_db": 3.0,       # in a frame, the speaking child's mic is this much louder (raw level) than every other
    "mic_share": 0.6,         # the turn's mic wins at least this share of the turn's clearly led child frames
    "heard_min_s": 3.0,       # under this much child speech on the Lark mics in the turn: "no_mic_heard"
    "one_voice_min": 0.55,    # median cosine of the windows to their own mean (one voice, shown model)
    "trim_s": 0.5,
    "max_turn_s": 240.0,      # one child's activity is at most 4 minutes
}

ACTIVITY_CARDS = {
    "starter": {  # grades 1-3 / Pre-A1-A1
        "read": ["I have a red bag.", "My cat is small and soft.", "We play in the park after school."],
        "ask": ["What is your name?", "How old are you?", "What is your favourite food?", "What colour do you like?",
                "Who is in your family?"],
        "tell": "Look at the picture: what can you see?",
    },
    "middle": {  # grades 4-6 / A1-A2
        "read": ["Every morning I walk to school with my brother.", "Yesterday it rained, so we stayed inside.",
                 "My best friend can swim faster than me."],
        "ask": ["What did you do last weekend?", "What do you want to be when you grow up? Why?",
                "Which subject do you like best, and why?", "Tell me about your best friend.",
                "What is your favourite place in Hanoi?"],
        "tell": "Tell me about a day you will never forget.",
    },
    "upper": {  # grades 7-8 / A2-B1
        "read": ["Although the test was difficult, most of the class finished on time.",
                 "If I had more free time, I would learn to play the guitar.",
                 "The museum, which opened last year, is already very popular."],
        "ask": ["Should students wear uniforms? Give two reasons.", "What would you change about your school?",
                "Describe a problem you solved recently.", "Which is better, living in a city or the countryside?",
                "What makes a good teacher?"],
        "tell": "Talk for one minute: a book, film or game you would recommend, and why.",
    },
}


def frames(act: dict, a: float, b: float) -> tuple[int, int]:
    """[a, b) seconds as frames, kept inside the tracks. A mark can lie past the end of the audio (the lesson's length is
    the longest track's, a mark is the board's clock): the frames then ran past the arrays and the whole voice part of
    the report failed (31 Dec 2026)."""
    n = len(act["teacher"])
    i = min(max(0, int(a / segments.FRAME_S)), n)
    return i, max(i, min(int(b / segments.FRAME_S), n))


def frame_leader(act: dict, i: int, j: int, s: dict = SETTINGS) -> tuple[list[str], np.ndarray, np.ndarray]:
    """For frames [i, j): (mics, index of the mic that clearly leads, -1 for none; its lead in dB). A frame is led by a
    mic that hears child speech there, is mic_lead_db louder in raw level than every other mic (four identical
    transmitters, never normalised: distance is what sets the level), while the teacher is silent."""
    mics = sorted(act["child"])
    n = max(0, j - i)
    if not mics or n == 0:
        return mics, np.full(n, -1), np.zeros(n)
    db = np.vstack([act["db"][m][i:j] for m in mics])
    order = np.argsort(db, axis=0)
    top = order[-1]
    lead = db[top, np.arange(n)] - (db[order[-2], np.arange(n)] if len(mics) > 1 else db[top, np.arange(n)] - 99.0)
    heard = np.vstack([act["child"][m][i:j] for m in mics])[top, np.arange(n)]
    ok = heard & ~act["teacher"][i:j] & (lead >= s["mic_lead_db"])
    return mics, np.where(ok, top, -1), lead


def turn_mic_detail(act: dict, a: float, b: float, s: dict = SETTINGS) -> dict:
    """{"mic", "reason", "share", "lead_db", "heard_s", "teacher_s"}: the mic carrying a tapped turn, or why none.
    reason: None (a mic), "no_mic_heard" (the Lark mics heard under heard_min_s of child speech in the turn: the child
    spoke away from every mic, e.g. next to the teacher, whose lapel then takes the voice for the teacher's own),
    "mic_unclear" (heard, but no mic won mic_share of it: two mics about equally near, or two children at two mics)."""
    F = segments.FRAME_S
    i, j = frames(act, a, b)
    mics, who, lead = frame_leader(act, i, j, s)
    heard = np.zeros(max(0, j - i), dtype=bool)
    for m in mics:
        heard |= act["child"][m][i:j]
    heard &= ~act["teacher"][i:j]
    led = who >= 0
    out = {"mic": None, "reason": None, "share": 0.0, "lead_db": 0.0, "heard_s": round(float(heard.sum()) * F, 1),
           "teacher_s": round(float(act["teacher"][i:j].sum()) * F, 1)}
    if heard.sum() * F < s["heard_min_s"]:
        out["reason"] = "no_mic_heard"
        return out
    if not led.any():
        out["reason"] = "mic_unclear"
        return out
    counts = np.bincount(who[led], minlength=len(mics))
    k = int(np.argmax(counts))
    out.update(share=round(float(counts[k] / led.sum()), 2), lead_db=round(float(np.median(lead[who == k])), 1))
    if out["share"] < s["mic_share"]:
        out["reason"] = "mic_unclear"
        return out
    out["mic"] = mics[k]
    return out


def turn_mic(act: dict, a: float, b: float, s: dict = SETTINGS) -> tuple[str | None, float]:
    """(the mic carrying a tapped turn or None, its median lead in dB where it leads). multimic.seats_from_taps reads it."""
    d = turn_mic_detail(act, a, b, s)
    return d["mic"], d["lead_db"]


def clean_windows(act: dict, mic: str, a: float, b: float, s: dict = SETTINGS) -> list[tuple[float, float]]:
    """3-second stretches inside [a, b) where this mic clearly leads with child speech and the teacher is silent (a
    classmate heard louder at another mic is left out)."""
    F = segments.FRAME_S
    i, j = frames(act, a, b)
    mics, who, _ = frame_leader(act, i, j, s)
    ok = segments.smooth(who == mics.index(mic), s.get("smooth_frames", 5)) & ~act["teacher"][i:j]
    out = []
    for x, y in segments.runs(ok, merge_gap=3, min_len=int(s["min_window_s"] / F)):
        t, e = (i + x) * F, (i + y) * F
        while e - t >= s["min_window_s"]:
            w = min(e, t + s["window_s"])
            if w - t >= s["min_window_s"]:
                out.append((t, w))
            t = w
    return out


def enrol_groups(act: dict, audio: dict[str, np.ndarray], turns: list[tuple[str, float, float]], embedders: dict,
                 s: dict = SETTINGS, shown: str | None = None) -> tuple[list[dict], list[dict]]:
    """(groups, refused). groups: one per child, in the shape attribute.make_groups gives ("segments": [] and
    "enrol": {...}); refused: [{"child", "reason", "seconds"}] - ids and numbers only."""
    shown = shown or voice.SETTINGS["shown_model"]
    per: dict[str, dict] = {}
    refused = []
    for sid, a, b in turns:
        b = min(b, a + s["max_turn_s"])
        d = turn_mic_detail(act, a, b, s)
        mic = d["mic"]
        if mic is None or mic not in audio:
            refused.append({"child": sid, "reason": d["reason"] or "mic_unclear", "seconds": round(b - a, 1),
                            "heard_s": d["heard_s"], "teacher_s": d["teacher_s"], "share": d["share"],
                            "lead_db": d["lead_db"]})
            continue
        wins = clean_windows(act, mic, a + s["trim_s"], b, s)
        if not wins:
            refused.append({"child": sid, "reason": "too_little_speech", "seconds": 0.0})
            continue
        d = per.setdefault(sid, {"wins": [], "mics": set(), "first": a})
        d["mics"].add(mic)
        d["wins"] += [(mic, t, e) for t, e in wins]
    groups = []
    for sid, d in sorted(per.items(), key=lambda kv: kv[1]["first"]):
        secs = sum(e - t for _, t, e in d["wins"])
        if secs < s["min_speech_s"]:
            refused.append({"child": sid, "reason": "too_little_speech", "seconds": round(secs, 1)})
            continue
        vecs_by: dict[str, list] = {}
        w = np.array([e - t for _, t, e in d["wins"]])
        for model, emb in embedders.items():
            try:
                vecs_by[model] = [voice.unit(np.asarray(emb.embed(audio[m][int(t * SR): int(e * SR)]), dtype=np.float64))
                                  for m, t, e in d["wins"]]
            except Exception:  # noqa: BLE001 - an extra model failing leaves only its vector out
                if model == shown:
                    raise
        if shown not in vecs_by:
            continue
        V = np.array(vecs_by[shown])
        mean = voice.unit((V * w[:, None]).sum(axis=0))
        one = float(np.median(V @ mean))
        if one < s["one_voice_min"]:
            refused.append({"child": sid, "reason": "not_one_voice", "seconds": round(secs, 1)})
            continue
        vecs = {m: voice.unit((np.array(vs) * w[:, None]).sum(axis=0)) for m, vs in vecs_by.items()}
        groups.append({"key": None, "segments": [], "lines": [], "seconds": round(secs, 1), "vec": vecs[shown],
                       "vecs": vecs, "suggested": sid, "score": round(one, 3), "blind": False, "guesses": {},
                       "enrol": {"mics": sorted(d["mics"]), "windows": len(d["wins"]), "one_voice": round(one, 3)},
                       "spans": [(t, e) for _, t, e in d["wins"]]})
    return groups, refused


def tap_turns_from_marks(marks: list[dict], duration_s: float, act: dict) -> list[tuple[str, float, float]]:
    """The speaking board's one-child taps as turns, ended by the next tap or by the teacher's own speech on the lapel
    (voice.tap_turns, fed the lapel's per-second teacher labels)."""
    F = segments.FRAME_S
    t = act["teacher"]
    # label k is lesson second k: frames [k / F, (k + 1) / F). 10 Dec 2026 (engine review): it was every 31 frames
    # (round(1 / 0.032)), 0.992 s, so label k sat at 0.992 k s and a tap an hour in was ended by the teacher's speech
    # of half a minute earlier (43 s at the end of a 90-minute lesson).
    labels = np.array(["T" if t[int(k / F): max(int(k / F) + 1, int((k + 1) / F))].mean() >= 0.5 else "-"
                       for k in range(int(np.ceil(len(t) * F)))])
    s = dict(voice.SETTINGS, mark_max_s=SETTINGS["max_turn_s"])
    return voice.tap_turns(marks, duration_s, labels, s)
