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

THE DAILY READING (owner, 1 Dec 2026; D1): every lesson each child reads a short script (20-30 s) at their own Lark
mic, one mark with roll_call_part 'script' and the script's id (script_id, e.g. "junior-07"). A reading is its OWN
group (kind "reading"), one sample once taught, with a lower floor than the full roll call: `script_min_speech_s` of
clean speech (a 25 s reading holds about 15 s), and a part ends at `script_max_part_s`. The full roll call (read +
talk, 20 s together) stays as it is for a child with no print or a weak one. After a child's first two readings are
confirmed by the teacher, a reading may teach by itself (autoteach.py decides; the database checks again).
A reading's clean speech is counted in its own way (script_stretches, review 1 Dec 2026): short lines and a beginner's
word-by-word reading count, because a stretch needs only `script_min_window_s` of speech and pauses of up to
`script_bridge_s` on the child's mic are bridged when no other mic leads in them and the teacher is silent. A bridged
pause is not counted or embedded; a gap the smoothing closes (under about 0.15 s of silence, as between syllables) is
counted as speech, as in every other part. The voice vector comes from 3 s windows of the reading's speech joined in
order (script_windows). Because a bridge joins whatever that ONE mic hears, two children sharing it would be joined
too, and windows of words taken from across the reading all hold the same mix, which the one-voice check cannot see:
so a reading is also split three ways into two sides, each embedded whole (first and second half, alternate pieces,
two groups by voice; script_split), and refused as "not_one_voice" when the two sides of any split are not one voice
by the same bar. A picture-band reading needs `picture_min_speech_s` (its 5-6 lines read fluently hold 5.5-9 s);
under autoteach's own 8 s it always waits for the teacher. The read / talk parts keep enrol.clean_windows exactly
while that finds the child's `min_speech_s`.

A ROLL CALL READ WITH PAUSES (10 Dec 2026): when enrol.clean_windows finds under `min_speech_s` over a child's read and
talk parts, the parts are counted again as a reading is (script_stretches, script_windows), with the same floor and
the reading's split check on each part. Why: of 67 parts in the lessons of 3-9 Dec, 24 were refused too_little_speech
with the child heard for 15-45 s at their own mic (share 0.9 and over): a young child reads and answers word by word
and never holds the unbroken 1.5 s that rule asks. Such a part's row says "rule": "bridged". Still only the teacher's
answer teaches.
"""
from __future__ import annotations

import numpy as np

import attribute
import enrol
import segments
import voice

SR = 16000
ROLL_CALL_PARTS = ("read", "talk")
SCRIPT = "script"
PARTS = ROLL_CALL_PARTS + (SCRIPT,)
SETTINGS = {
    "max_part_s": 150.0,       # a forgotten "Done" ends the part here (the screen stops itself at 120 s)
    "min_part_s": 3.0,
    "trim_s": 0.5,             # the tap comes a moment before the child starts
    "min_speech_s": enrol.SETTINGS["min_speech_s"],   # clean speech of one child in one lesson, both parts together
    "sounds_like_margin": 0.05,
    "script_min_speech_s": 8.0,   # a daily reading: clean speech of the one reading (picture band: see below)
    "script_max_part_s": 90.0,    # a daily reading's part ends here at the latest
    # How a daily reading's clean speech is found (review, 1 Dec 2026). enrol.clean_windows keeps only runs of 1.5 s,
    # but a picture-band line read fluently is about 1.5-2 s with a pause after it, and a beginner (Mars, ages 5-6)
    # reads word by word, about 0.4 s a word: most young readings came out too_little_speech after 25 s of reading.
    # For the SCRIPT part only (read / talk and every other caller keep enrol.clean_windows), a stretch counts from
    # script_min_window_s of speech, and a pause of up to script_bridge_s between two pieces on the child's mic is
    # bridged when, in every frame of it, the teacher is silent and no other mic leads (a bridge never crosses a
    # classmate or the teacher; a mic leads a frame only with sound over its own floor, so hiss alone is a pause at
    # every mic). A bridged pause is never counted or embedded: the reading's pieces are joined in order, pauses
    # removed, into windows of script_window_s, because one 0.4 s word is too short for a steady voice vector. The
    # one-voice check and sounds_like run on those windows as on any part. A piece is the smoothed run, as in every
    # part: a gap the smoothing closes (under about 0.15 s of silence, as between syllables; a 0.2 s gap between two
    # words of lark_room's synthetic speech) is in the piece and counted. Counting only the frames the mic leads before
    # the smoothing was tried and left: it drops every dip between syllables, and lark_synth's 25 s reading fell from
    # 14.3 s to 7.6 s.
    "script_min_window_s": 0.8,
    "script_bridge_s": 0.6,
    "script_window_s": enrol.SETTINGS["window_s"],
    # A bridge joins what ONE mic hears, so two children sharing that mic (4 mics, about 7 children) are joined too,
    # and windows of words from across the reading all hold the same mix: the one-voice check (each window against
    # their mean) reads 1.0 and sounds_like stays quiet (review, 1 Dec 2026). So a reading is split three ways into two
    # sides, each side's audio embedded whole: first half / second half (one child, then another), alternate pieces
    # (two children taking turns), and two groups by the pieces' own vectors (a mic-mate who chips in now and then).
    # The two sides of every split must be one voice by enrol's one_voice_min, the bar a window must meet (and
    # 1 - voice cluster_distance, the bar that joins two clips into one voice group); the weakest split is the
    # reading's one-voice figure, so autoteach's own 0.65 applies to it too. A side under script_split_min_s (the
    # shortest window the engine embeds) is not judged; a by-voice piece under script_unit_min_s is left out of the
    # grouping only (too short to have a vector of its own; it stays in the reading).
    "script_split_min_s": enrol.SETTINGS["min_window_s"],
    "script_unit_min_s": 0.25,
    # A picture-band script (picture-NN: grades 1-3) is 5 or 6 lines; read fluently that is 5.5-9 s of speech, under
    # the 8 s floor. A picture reading needs this much instead, and still never teaches by itself under autoteach's own
    # 8 s ("short"): it waits for the teacher, whose answer already teaches an ordinary voice group from 3 s
    # (attribute offer_min_s). Other bands, and a reading whose script id is unknown, keep script_min_speech_s.
    "picture_min_speech_s": 5.0,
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


def turns_from_marks(marks: list[dict], duration_s: float, s: dict = SETTINGS) -> list[tuple]:
    """[(child, from, to, part)] in lesson seconds: each roll-call mark until the next mark of any kind, at most
    max_part_s; never ended by the teacher's voice. A daily reading is (child, from, to, "script", script id), at most
    script_max_part_s (its script id None when the database has no script_id column yet)."""
    ms = sorted((m for m in marks or [] if m.get("t_s") is not None), key=lambda m: float(m["t_s"]))
    out = []
    for i, m in enumerate(ms):
        ids = m.get("student_ids") or []
        if m.get("part") not in PARTS or m.get("kind") not in ("student", "roll_call") or len(ids) != 1:
            continue
        cap = s["script_max_part_s"] if m["part"] == SCRIPT else s["max_part_s"]
        a = max(0.0, float(m["t_s"]) + s["trim_s"])
        b = float(ms[i + 1]["t_s"]) if i + 1 < len(ms) else a + cap
        b = min(b, a + cap, float(duration_s))
        if b - a >= s["min_part_s"]:
            out.append((ids[0], a, b, SCRIPT, script_id(m.get("script_id"))) if m["part"] == SCRIPT
                       else (ids[0], a, b, m["part"]))
    return out


def turns_ended_by_done(plain: list[dict], rc: list[dict], duration_s: float, s: dict = SETTINGS) -> list[tuple]:
    """turns_from_marks for split_marks' two lists: the roll-call marks plus the teacher's Done ("stop") marks, so a
    part ends at Done (until 8 Dec 2026 only the roll-call marks were passed, and a part ran to the next roll-call tap
    or max_part_s). Other ordinary taps do not end a part."""
    return turns_from_marks(list(rc) + [m for m in plain or [] if m.get("kind") == "stop"], duration_s, s)


def script_id(v) -> str | None:
    """A script id as the database allows it (^(picture|junior|teen)-[0-9]{2}$), else None."""
    import re
    v = str(v or "")
    return v if re.fullmatch(r"(picture|junior|teen)-[0-9]{2}", v) else None


def _r(v, n=1):
    return None if v is None or not np.isfinite(v) else round(float(v), n)


def script_stretches(act: dict, mic: str, a: float, b: float, s: dict = SETTINGS) -> list[list[tuple[float, float]]]:
    """A daily reading's clean speech on its mic: one list of pieces [(from, to), ...] per stretch, in lesson seconds,
    in order. A piece is a run of frames this mic leads (enrol.frame_leader, with sound of its own; smoothed as
    enrol.clean_windows smooths it, so a gap of under about 0.15 s of silence inside it is counted) with the teacher
    silent and no other mic leading. The next piece joins the stretch when the pause before it is at most
    script_bridge_s and, in every frame of that pause, the teacher is silent and no other mic leads; a stretch is kept
    when its pieces hold script_min_window_s. A bridged pause is never part of a piece, so it is never counted or
    embedded."""
    es = enrol.SETTINGS
    F = segments.FRAME_S
    i, j = enrol.frames(act, a, b)
    mics, who, _ = enrol.frame_leader(act, i, j, es)
    if j <= i or mic not in mics:
        return []
    k = mics.index(mic)
    teacher = act["teacher"][i:j]
    # A mic leads a frame only WITH SOUND of its own: over its floor by the lowest margin segments.activity ever calls
    # speech. frame_leader compares raw levels, so inside a pause the activity smoothing closed, the mic with the
    # loudest hiss "leads" a frame nobody speaks in. That frame is a pause whichever mic's hiss it is: taken as a
    # classmate it split a beginner's reading at every quieter mic (refused), taken as the child it counted the pauses
    # of a child at the noisiest mic as speech.
    led = np.nonzero(who >= 0)[0]
    lead = np.full(len(who), -1)
    if len(led):
        M = np.vstack([act["margin"][m][i:j] for m in mics])
        heard = M[who[led], led] >= segments.SETTINGS["speech_margin_db"] * 0.5
        lead[led[heard]] = who[led[heard]]
    busy = (lead >= 0) & (lead != k)          # a classmate's mic leads: never bridged, never counted
    ok = segments.smooth(lead == k, es.get("smooth_frames", 5)) & ~teacher & ~busy
    out: list[list[tuple[int, int]]] = []
    for x, y in segments.runs(ok):          # no merge_gap: a pause is joined only by the bridge rule here
        if out:
            px = out[-1][-1][1]
            if (x - px) * F <= s["script_bridge_s"] + 1e-9 and not teacher[px:x].any() and not busy[px:x].any():
                out[-1].append((x, y))
                continue
        out.append([(x, y)])
    need = s["script_min_window_s"] / F - 1e-9
    return [[((i + x) * F, (i + y) * F) for x, y in st] for st in out if sum(y - x for x, y in st) >= need]


def script_windows(stretches: list[list[tuple[float, float]]], s: dict = SETTINGS) -> list[list[tuple[float, float]]]:
    """A reading's embedding windows: all its pieces joined in order (pauses removed) and cut every script_window_s of
    speech, so short lines and single words still give windows long enough for a steady voice vector; a last
    remainder under enrol's min_window_s goes into the window before it. Each window is its list of pieces."""
    W = s["script_window_s"]
    out: list[list[tuple[float, float]]] = []
    cur: list[tuple[float, float]] = []
    have = 0.0
    for t, e in (p for st in stretches for p in st):
        while e - t > 1e-6:
            nt = e if e - t <= W - have else t + (W - have)
            cur.append((t, nt))
            have += nt - t
            t = nt
            if have >= W - 1e-6:
                out.append(cur)
                cur, have = [], 0.0
    if cur:
        if out and have < enrol.SETTINGS["min_window_s"]:
            out[-1] = out[-1] + cur
        else:
            out.append(cur)
    return out


def _clip(x: np.ndarray, win: list[tuple[float, float]]) -> np.ndarray:
    """A window's audio: its one stretch, sliced as before, or a reading's pieces joined in order."""
    if len(win) == 1:
        t, e = win[0]
        return x[int(t * SR): int(e * SR)]
    return np.concatenate([x[int(t * SR): int(e * SR)] for t, e in win])


def _secs(pieces: list[tuple[float, float]]) -> float:
    return sum(e - t for t, e in pieces)


def _vec(emb, x: np.ndarray, pieces: list[tuple[float, float]]) -> np.ndarray:
    return voice.unit(np.asarray(emb.embed(_clip(x, pieces)), dtype=np.float64))


def _units(stretches: list[list[tuple[float, float]]], W: float) -> list[tuple[float, float]]:
    """A reading's pieces in order, a piece longer than W cut into W-second units (a fluent reader's long piece)."""
    out = []
    for t, e in (p for st in stretches for p in st):
        while e - t > 1e-6:
            n = min(e, t + W)
            out.append((t, n))
            t = n
    return out


def _by_voice(x: np.ndarray, units: list[tuple[float, float]], emb, s: dict) -> tuple[list, list] | None:
    """The reading's units in two groups by their own vectors (2-means from the two least alike, weighted by
    seconds; deterministic), each in time order; None with under 4 units long enough for a vector, or when every unit
    falls in one group."""
    us = [u for u in units if u[1] - u[0] >= s["script_unit_min_s"] - 1e-9]
    if len(us) < 4:
        return None
    try:
        V = np.array([_vec(emb, x, [u]) for u in us])
    except Exception:  # noqa: BLE001 - a unit too short for this model: the other two splits still judge
        return None
    w = np.array([e - t for t, e in us])
    a, b = np.unravel_index(int(np.argmin(V @ V.T)), (len(us), len(us)))
    if a == b:
        return None
    cen, lab = np.vstack([V[a], V[b]]), None
    for _ in range(20):
        new = np.argmax(V @ cen.T, axis=1)
        if new.min() == new.max():
            return None
        if lab is not None and np.array_equal(new, lab):
            break
        lab = new
        cen = np.vstack([voice.unit((V[lab == g] * w[lab == g, None]).sum(axis=0)) for g in (0, 1)])
    return [u for u, g in zip(us, lab) if g == 0], [u for u, g in zip(us, lab) if g == 1]


def script_split(x: np.ndarray, stretches: list[list[tuple[float, float]]], emb,
                 s: dict = SETTINGS) -> tuple[str | None, float | None]:
    """(the split whose two sides agree least, their cosine): a reading's speech in two sides three ways, each side's
    pieces joined in order and embedded whole: "halves" (the first and second half of its speech), "alternate"
    (every other piece), "by_voice" (two groups by the pieces' own vectors). A side under script_split_min_s is not
    judged; (None, None) when no split has two sides that long."""
    units = _units(stretches, s["script_window_s"])
    half = _secs(units) / 2
    first, second, have = [], [], 0.0
    for t, e in units:
        if have >= half - 1e-9:
            second.append((t, e))
        elif have + (e - t) <= half + 1e-9:
            first.append((t, e))
            have += e - t
        else:
            c = t + (half - have)
            first.append((t, c))
            second.append((c, e))
            have = half
    splits = [("halves", (first, second)), ("alternate", (units[0::2], units[1::2]))]
    bv = _by_voice(x, units, emb, s)
    if bv is not None:
        splits.append(("by_voice", bv))
    worst: tuple[str | None, float | None] = (None, None)
    m = s["script_split_min_s"] - 1e-9
    for name, (p, q) in splits:
        if _secs(p) < m or _secs(q) < m:
            continue
        c = float(_vec(emb, x, p) @ _vec(emb, x, q))
        if worst[1] is None or not np.isfinite(c) or c < worst[1]:
            worst = (name, c)
            if not np.isfinite(c):
                break
    return worst


def part_evidence(act: dict, a: float, b: float) -> dict:
    """What the tracks held during a part, numbers only, so a refused part says where it was lost (10 Dec 2026: 25
    of 67 parts were "no_mic_heard" with nothing to tell a child reading at a mic that never reached the lesson from
    a transmitter with no file yet). mics_live: the share of the part in which at least one Lark mic has sound at
    all (segments dead_db); mic_speech_s: seconds any Lark mic's speech detector fired (before the teacher's bleed
    is taken off); room_speech_s: the same on the room mic. A part the room heard and no live mic did was read away
    from every mic in the report."""
    F = segments.FRAME_S
    i, j = int(a / F), int(b / F)
    db, vad = act.get("db") or {}, act.get("vad") or {}
    mics = [m for m in sorted(act.get("child") or {}) if m in db and m in vad]
    if j <= i or not mics:
        return {}
    dead = segments.SETTINGS["dead_db"]
    live = np.zeros(j - i, dtype=bool)
    speech = np.zeros(j - i, dtype=bool)
    for m in mics:
        x, v = db[m][i:j], vad[m][i:j]
        live[: len(x)] |= x > dead
        speech[: len(v)] |= v
    out = {"mics_live": _r(float(live.mean()), 2), "mic_speech_s": _r(float(speech.sum()) * F)}
    if "room" in vad:
        out["room_speech_s"] = _r(float(np.asarray(vad["room"][i:j]).sum()) * F)
    return out


def speech_loss(act: dict, mic: str, a: float, b: float) -> dict:
    """Where a part's heard_s went before clean_s, in seconds, numbers only. The roll calls of 12 to 21 Dec 2026 heard
    8 to 20 s of a child and kept 0 to 6 s (22 of 33 refusals were too_little_speech) with nothing to say why.
    even_s: child speech no mic is clearly louder for; mate_s: another mic leads; own_s: this mic leads. The three add
    up to heard_s; own_s less clean_s is what was lost because the pieces were too short."""
    i, j = enrol.frames(act, a, b)
    mics, who, _ = enrol.frame_leader(act, i, j)
    if j <= i or mic not in mics:
        return {}
    heard = np.logical_or.reduce([act["child"][m][i:j] for m in mics]) & ~act["teacher"][i:j]
    own = who == mics.index(mic)
    F = segments.FRAME_S
    return {"even_s": _r(float((heard & (who < 0)).sum()) * F), "mate_s": _r(float(((who >= 0) & ~own).sum()) * F),
            "own_s": _r(float(own.sum()) * F)}


def enrol_parts(act: dict, audio: dict[str, np.ndarray], rturns: list[tuple[str, float, float, str]], embedders: dict,
                prints: dict | None = None, s: dict = SETTINGS, shown: str | None = None,
                reading_prints: dict | None = None) -> tuple[list[dict], list[dict]]:
    """(groups, rows). groups: one per child, in the shape enrol.enrol_groups gives, plus "parts" ([{"part", "seconds",
    "vecs"}], one sample each once confirmed) and "roll_call": True. rows: one per roll-call part, ids and numbers only;
    a row of a kept group carries "_g" (the group itself) until name_rows() swaps it for the group's final key.
    reading_prints: the prints a daily reading's "sounds like" is checked against, EVERY consenting child with any
    sample (a reading may teach by itself, so a small print must count too; review F3); None = `prints`."""
    shown = shown or voice.SETTINGS["shown_model"]
    rows: list[dict] = []
    per: dict[str, dict] = {}
    readings: list[dict] = []   # one group each (the daily reading, D1)
    for t in rturns:
        sid, a, b, part = t[0], t[1], t[2], t[3]
        d = enrol.turn_mic_detail(act, a, b)
        row = {"child": sid, "part": part, "outcome": "refused", "reason": None, "seconds": _r(b - a),
               "clean_s": None, "heard_s": _r(d["heard_s"]), "teacher_s": _r(d["teacher_s"]), "share": _r(d["share"], 2),
               "lead_db": _r(d["lead_db"]), "mic": d["mic"]}
        if part == SCRIPT:
            row["script_id"] = t[4] if len(t) > 4 else None
        row.update(part_evidence(act, a, b))
        rows.append(row)
        mic = d["mic"]
        if mic is None:
            row["reason"] = d["reason"] or "mic_unclear"
            continue
        row.update(speech_loss(act, mic, a, b))
        if mic not in audio:
            row["reason"] = "no_audio"
            continue
        # wins: the embedding windows, each a list of (from, to) pieces; spans: where the part can be heard
        st = None
        if part == SCRIPT:
            st = script_stretches(act, mic, a, b, s)
            wins, spans = script_windows(st, s), [(x[0][0], x[-1][1]) for x in st]
        else:
            ws = enrol.clean_windows(act, mic, a, b)   # read / talk: one stretch per window, exactly as before
            wins, spans = [[w] for w in ws], ws
        row["clean_s"] = _r(sum(e - t for w in wins for t, e in w))
        if not wins and part == SCRIPT:
            row["reason"] = "too_little_speech"
            continue
        # a read / talk part with no window of the 1.5 s rule stays with its child: the parts may be counted again
        # as a reading is (bridge_parts) when the child's roll call is short of its floor
        p = {"part": part, "mic": mic, "wins": wins, "spans": spans, "row": row, "share": d["share"],
             "lead_db": d["lead_db"], "stretches": st, "at": (a, b)}
        if part == SCRIPT:
            readings.append({"sid": sid, "parts": [p], "first": a, "script_id": row["script_id"]})
        else:
            c = per.setdefault(sid, {"sid": sid, "parts": [], "first": a})
            c["parts"].append(p)

    for c in per.values():
        bridge_parts(c, act, s)
    groups = []
    todo = [(c, s["min_speech_s"], "roll_call") for c in per.values()] + \
           [(c, script_floor(c["script_id"], s), "reading") for c in readings]
    for c, floor, kind in sorted(todo, key=lambda x: x[0]["first"]):
        pr = reading_prints if kind == "reading" and reading_prints is not None else prints
        g = _part_group(c, floor, kind, audio, embedders, pr, s, shown)
        if g is not None:
            groups.append(g)
    return groups, rows


def bridge_parts(c: dict, act: dict, s: dict = SETTINGS) -> bool:
    """A child's roll call (read + talk) whose clean speech by enrol.clean_windows is under min_speech_s: each part is
    counted again as a daily reading is (script_stretches: pieces from script_min_window_s, pauses of up to
    script_bridge_s on the child's mic bridged while the teacher is silent and no other mic leads; script_windows: 3 s
    of speech joined in order). The parts then carry "stretches", so _part_group puts each through the reading's split
    check, and their rows say "rule": "bridged". True when the parts were recounted. A roll call the old rule already
    fills is left exactly as it was."""
    if sum(e - t for p in c["parts"] for w in p["wins"] for t, e in w) >= s["min_speech_s"]:
        return False
    for p in c["parts"]:
        a, b = p["at"]
        st = script_stretches(act, p["mic"], a, b, s)
        p["stretches"] = st
        p["wins"], p["spans"] = script_windows(st, s), [(x[0][0], x[-1][1]) for x in st]
        p["row"]["clean_s"] = _r(sum(e - t for w in p["wins"] for t, e in w))
        p["row"]["rule"] = "bridged"
    return True


def script_floor(script: str | None, s: dict = SETTINGS) -> float:
    """The clean speech a daily reading needs: picture_min_speech_s for a picture-band script, else
    script_min_speech_s (an unknown script id included)."""
    return s["picture_min_speech_s"] if str(script or "").startswith("picture-") else s["script_min_speech_s"]


def _part_group(c: dict, floor: float, kind: str, audio: dict, embedders: dict, prints: dict | None, s: dict,
                shown: str) -> dict | None:
    """One child's roll call (kind "roll_call": read + talk) or one daily reading (kind "reading") as a voice group,
    or None with each part's row saying why (too_little_speech, not_one_voice). A reading is also split
    (script_split): its one-voice figure is the weaker of the window check and the weakest split."""
    es = enrol.SETTINGS
    sid = c["sid"]
    secs = sum(e - t for p in c["parts"] for w in p["wins"] for t, e in w)

    def refuse(reason):
        for p in c["parts"]:
            p["row"]["reason"] = reason
    if secs < floor:
        refuse("too_little_speech")
        return None
    if kind != "reading":
        # a part with nothing clean in it gives no sample and keeps its own reason; the child's other part carries on
        for p in c["parts"]:
            if not p["wins"]:
                p["row"]["reason"] = "too_little_speech"
        c = dict(c, parts=[p for p in c["parts"] if p["wins"]])
    wins = [(p["mic"], win, k) for k, p in enumerate(c["parts"]) for win in p["wins"]]
    w = np.array([sum(e - t for t, e in win) for _, win, _ in wins])
    vecs_by: dict[str, np.ndarray] = {}
    for model, emb in embedders.items():
        try:
            vecs_by[model] = np.array([voice.unit(np.asarray(emb.embed(_clip(audio[m], win)), dtype=np.float64))
                                       for m, win, _ in wins])
        except Exception:  # noqa: BLE001 - an extra model failing leaves only its vector out
            if model == shown:
                raise
    if shown not in vecs_by:
        return None
    V = vecs_by[shown]
    mean = voice.unit((V * w[:, None]).sum(axis=0))
    one = float(np.median(V @ mean))
    if not np.isfinite(one) or one < es["one_voice_min"]:
        refuse("not_one_voice")
        return None
    if kind == "reading":
        # two children on one mic (a bridge joins them): each split's two sides must be one voice too
        p0 = c["parts"][0]
        name, cos = script_split(audio[p0["mic"]], p0["stretches"], embedders[shown], s)
        if name is not None:
            p0["row"].update(split=name, split_cos=_r(cos, 3))
        if cos is None or not np.isfinite(cos) or cos < es["one_voice_min"]:
            refuse("not_one_voice")
            return None
        one = min(one, cos)
    else:
        # a roll call counted as a reading is (bridge_parts): a bridge joins whatever that one mic hears, so each
        # part is split as a reading is. A part too short for two sides is not judged, but one part must be.
        judged = 0
        for p in c["parts"]:
            if p.get("stretches") is None:
                continue
            name, cos = script_split(audio[p["mic"]], p["stretches"], embedders[shown], s)
            if name is None:
                continue
            judged += 1
            p["row"].update(split=name, split_cos=_r(cos, 3))
            if cos is None or not np.isfinite(cos) or cos < es["one_voice_min"]:
                refuse("not_one_voice")
                return None
            one = min(one, cos)
        if not judged and any(p.get("stretches") is not None for p in c["parts"]):
            refuse("not_one_voice")
            return None
    which = np.array([k for _, _, k in wins])
    parts = []
    for k, p in enumerate(c["parts"]):
        sel = which == k
        pw = w[sel]
        parts.append({"part": p["part"], "seconds": round(float(pw.sum()), 1),
                      "vecs": {m: voice.unit((vs[sel] * pw[:, None]).sum(axis=0)) for m, vs in vecs_by.items()}})
    vecs = {m: voice.unit((vs * w[:, None]).sum(axis=0)) for m, vs in vecs_by.items()}
    g = {"key": None, "segments": [], "lines": [], "seconds": round(secs, 1), "vec": vecs[shown], "vecs": vecs,
         "suggested": sid, "score": round(one, 3), "blind": False, "guesses": {}, "roll_call": True, "kind": kind,
         "enrol": {"mics": sorted({p["mic"] for p in c["parts"]}), "windows": len(wins), "one_voice": round(one, 3),
                   "roll_call": True},
         "spans": [sp for p in c["parts"] for sp in p["spans"]], "parts": parts}
    if kind == "reading":
        p0 = c["parts"][0]
        g["reading"] = {"script_id": c.get("script_id"), "mic": p0["mic"], "share": p0.get("share"),
                        "lead_db": p0.get("lead_db"), "clean_s": round(secs, 1), "one_voice": round(one, 3),
                        "at": (c["first"], max(e for _, win, _ in wins for _, e in win))}
    other = sounds_like(vecs[shown], sid, (prints or {}).get(shown) or {}, shown, s)
    if other:
        g["sounds_like"] = other
    for p in c["parts"]:
        p["row"].update(outcome="group", reason=None, _g=g)
        if other:
            p["row"]["sounds_like"] = other
    return g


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
