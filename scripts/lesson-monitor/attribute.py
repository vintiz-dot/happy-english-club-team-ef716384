"""Which child said each stretch of child speech (owner, 28 Nov 2026: four Lark mics among the children).

For every child segment from segments.py:
  1. MIC: the two mics where the segment stands highest over that mic's own noise floor AND over the teacher's bleed
     (segments.py's "excess"; never normalised). Below `mic_min_excess_db` on every mic, no mic heard it clearly.
  2. CANDIDATES, strongest hint first: the children the mic board seats at those two mics at that moment
     (`lesson_monitor_mic_map`; a HINT, children move), then the whole class enrolled in the lesson, then nobody.
  3. VOICE: the segment's audio from its best mic is embedded by every speaker model (embedders.py), and compared with
     EVERY voiceprint sample a child has (several per child: a child sounds different reading, answering, shouting),
     scoring each child by the mean of their best `top_k` samples. Only the shown model's score can name.
  4. NAME, or say unsure: a seated child is named when they are over the model's threshold (lowered by `seat_bonus`)
     and clearly ahead of EVERY other child in the class; anyone else only over the full threshold and a wider
     margin. Otherwise the segment is unknown. Unsure is always preferred to wrong.

Voice groups (what the teacher answers in the app) are made as before: each named child's segments are one group
with that suggestion; unknown segments are grouped by voice. The teacher's answers stay the ONLY thing that teaches
voiceprints (nightly.learn_from_answers); nothing here learns from its own guesses.

The report gets speaking SECONDS per child, unknown and teacher (segment lengths, never lines), and suggested mic-board
corrections: "child X's confident segments keep coming from mic M" while the board seats X elsewhere. Ids and numbers
only: the screen puts names on them.
"""
from __future__ import annotations

import numpy as np

import voice

SR = 16000
SETTINGS = {
    "mics_per_segment": 2,
    "mic_min_excess_db": 6.0,   # a mic must hear the segment this far over its floor and the teacher's bleed
    "embed_min_s": 1.0,         # shorter segments carry too little voice: counted as unknown seconds
    "top_k": 3,                 # a child's score = mean of their best 3 voiceprint samples
    "seat_bonus": 0.04,         # a child seated at the segment's mic may be named this much under the threshold
    "seat_margin": 0.05,        # ... when this far ahead of every other child in the class
    "class_margin": 0.08,       # a child NOT seated there needs this much over the next child
    "group_min_s": 6.0,         # an unnamed voice group below this gets no suggestion (voice.SETTINGS, B2)
    "cluster_distance": 0.40,   # unknown segments: one mic's clean audio groups tighter than the old mixed lines
    "map_min_s": 20.0,          # a board correction needs this many confident seconds from one mic ...
    "map_min_share": 0.6,       # ... and this share of the child's confident seconds
    "confident_extra": 0.05,    # confident = named with this much over the threshold
    # What the teacher is asked about (owner, 30 Nov 2026: "about 200 voice groups for a class with 7 students and a
    # teacher"). Sun Class 29 Nov: 183 of 188 groups were ONE clip of 1-2 s, because voices in clips that short do not
    # look alike: ECAPA's closest pair of clips in the whole lesson was 0.60, exactly the joining bar, and two clips a
    # second apart on one mic (most likely one child) had a median of 0.33. Joining them at a lower bar would mix
    # children, so short unnamed groups are NOT offered: one answer would teach a 1-2 s sample, less than one tap
    # window (voice.SETTINGS enrol_window_s). Their seconds still count as unknown speech ("probably one of mic N").
    # A named child's group and an enrolment group are always offered.
    "offer_min_s": 3.0,
    # At most 12 questions a report (owner, 11 Dec 2026, the outside review of the voice work; it was 40). Measured on
    # the 7 reports whose questions were all answered (29 Nov - 10 Dec, 277 answers): put in this order (roll call and
    # readings, then named children, then the most seconds) the first 12 of each report held 477 of the 693 seconds
    # answered "one child", and the other 193 answers taught 216 s between them, mostly groups of 3-5 s. Enrolment
    # groups and named children are still always offered, so a lesson with a long roll call can show more than 12.
    "max_groups": 12,           # offered at most, the most seconds first (the database takes up to 200)
    # short utterances (owner, 28 Nov 2026): under short_s a voice alone never names; only a strong mic lead with
    # exactly ONE child seated at that mic does, else the seconds count for "one of the children at mic N"
    "short_s": 1.2,
    "short_mic_lead_db": 10.0,
    # a mic swap: most confident voices on mic A are children the board seats at mic B, and the other way round
    "swap_min_s": 20.0,
    "swap_share": 0.6,
    # blind answers (owner, 28 Nov 2026): about 1 group in 5 that WOULD get a suggestion is shown without it, so those
    # answers measure accuracy without the suggestion leading the teacher (kept in the sealed pending file, never in
    # the database, whose voice part refuses a "blind" key)
    "blind_fraction": 0.20,
}


def norm_mic(m) -> str | None:
    """'mic2', 2, '2', 'Mic 2' -> 'mic2'; anything else (None, 0, 'room') -> None."""
    if m is None:
        return None
    d = "".join(ch for ch in str(m) if ch.isdigit())
    return f"mic{int(d)}" if d and 1 <= int(d) <= 8 else None


class Seats:
    """The mic board as a function of time. entries: [{"student_id", "mic", "t"}] with t in lesson seconds (the
    caller converts the RPC's timestamps). A child sits at one mic at a time: each entry moves that child from then on;
    a mic of None takes the child off the board."""

    def __init__(self, entries: list[dict]):
        self.by_child: dict[str, list[tuple[float, str | None]]] = {}
        for e in sorted(entries or [], key=lambda e: float(e.get("t") or 0.0)):
            sid = e.get("student_id")
            if sid:
                self.by_child.setdefault(sid, []).append((float(e.get("t") or 0.0), norm_mic(e.get("mic"))))

    def mic_of(self, sid: str, t: float) -> str | None:
        mic = None
        for at, m in self.by_child.get(sid, []):
            if at <= t + 1e-6:
                mic = m
            else:
                break
        return mic

    def at(self, mic: str, t: float) -> set[str]:
        return {sid for sid in self.by_child if self.mic_of(sid, t) == mic}

    def empty(self) -> bool:
        return not self.by_child


def most_common(xs: list):
    """The most frequent item, the first heard of the tied ones (10 Dec 2026, engine review): max(set(xs)) broke a
    tie by set order, which changes with every process for strings (hash seeds), so the same lesson made again could
    offer another mic's children, keep another hidden guess for the accuracy figures, or point a board correction at
    another mic."""
    return max(dict.fromkeys(xs), key=xs.count)


def calibration_seats(r: dict) -> list[str]:
    """The calibration's seat feature for one segment result: the children the board seats at the segment's TOP mic
    at its middle ("seated_top"). The ONE place it is chosen: attribute() decides a live calibration with it and
    multimic.keep_segments stores it as the row's "seated", which voice_admin fits and judges the held-out check on
    (review F1, 1 Dec 2026: lesson time used both best mics while the fit used the top one, so the check that promotes
    a calibration never saw the decisions it would make). The raw rule's seat tier (decide) still uses both mics."""
    return sorted(r.get("seated_top") or [])


def best_mics(seg: dict, s: dict = SETTINGS) -> list[str]:
    ex = sorted(((v, m) for m, v in (seg.get("excess") or {}).items()), reverse=True)
    return [m for v, m in ex[: s["mics_per_segment"]] if v >= s["mic_min_excess_db"]]


def child_scores(vec: np.ndarray, prints: dict[str, list[np.ndarray]], k: int) -> dict[str, float]:
    """{child: mean of their best k sample cosines}. prints: {child: [unit vectors]} (several per child)."""
    out = {}
    for sid, vs in prints.items():
        if not len(vs):
            continue
        c = np.asarray(vs, dtype=np.float64) @ vec
        # 10 Dec 2026 (engine review): a sample that is not a number (NaN) sorted FIRST once reversed and made the
        # child's score NaN, which drops the child out of decide's ranking, so a classmate could be named in their
        # place. Such a sample is left out; a child with no finite cosine (a NaN clip) gets no score at all.
        c = np.sort(c[np.isfinite(c)])[::-1]
        if len(c):
            out[sid] = float(np.mean(c[:k]))
    return out


def decide(scores: dict[str, float], seated: set[str], threshold: float, s: dict = SETTINGS) -> dict:
    """{"named": child|None, "tier": "seat"|"class"|None, "score", "second"} - prefer unsure to wrong."""
    if not scores:
        return {"named": None, "tier": None, "score": None, "second": None}
    if not all(np.isfinite(v) for v in scores.values()):
        # a NaN cannot be ranked (sorted() leaves it anywhere), so who leads is unknown: unsure (10 Dec 2026)
        return {"named": None, "tier": None, "score": None, "second": None}
    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    best, b = ranked[0]
    second = ranked[1][1] if len(ranked) > 1 else None
    lead = b - second if second is not None else None
    out = {"named": None, "tier": None, "score": round(b, 4), "second": round(second, 4) if second is not None else None,
           "best": best}
    if best in seated and b >= threshold - s["seat_bonus"] and (lead >= s["seat_margin"] if lead is not None else b >= threshold):
        out.update(named=best, tier="seat")
    elif b >= threshold and (lead >= s["class_margin"] if lead is not None else b >= threshold + s["class_margin"]):
        out.update(named=best, tier="class")
    return out


def attribute(segments: list[dict], audio: dict[str, np.ndarray], embedders: dict, prints: dict, seats: Seats,
              roster: set[str] | None, s: dict = SETTINGS, shown: str | None = None, should_stop=None,
              hints: Seats | None = None, norms: dict | None = None, calib=None) -> list[dict]:
    """One result per segment: {"a","e","mics","named","tier","score","second","seated","vecs","guesses"}.
    audio: {mic: 16 kHz on the room timeline}; embedders: {model: embedder}; prints: {model: {child: [unit vectors]}},
    already limited to children with voiceprint consent; roster: the children enrolled in the lesson (others are
    never named, whatever their voiceprint).
    hints: seating GUESSED from the teacher's taps when there is no board (multimic.seats_from_taps). It only says
    which children a voice group offers first ("hint_top"); it never names a child and never lowers a threshold.
    norms: {model: scoring.AsNorm} (D9): each roster child's z is recorded beside the raw score ("scores", "z"), in
    shadow. calib: a scoring.Calibration (D10): its P is recorded; only a LIVE one names the shown model's segments
    (P >= p_name and an LLR lead of log 10), the short_s floor still applying."""
    shown = shown or voice.SETTINGS["shown_model"]
    out = []
    for seg in segments:
        if should_stop and should_stop():
            raise InterruptedError("stopped")
        a, e = float(seg["a"]), float(seg["e"])
        mics = best_mics(seg, s)
        seated = set().union(*[seats.at(m, (a + e) / 2) for m in mics]) if mics else set()
        ex = sorted((seg.get("excess") or {}).values(), reverse=True)
        lead = (ex[0] - ex[1]) if len(ex) > 1 else (ex[0] if ex else 0.0)
        r = {"a": a, "e": e, "mics": mics, "overlap": bool(seg.get("overlap")), "seated": sorted(seated),
             "named": None, "tier": None, "score": None, "second": None, "vecs": {}, "guesses": {},
             "lead_db": round(float(lead), 1), "seated_top": sorted(seats.at(mics[0], (a + e) / 2)) if mics else [],
             "hint_top": sorted(hints.at(mics[0], (a + e) / 2)) if mics and hints is not None else [],
             "scores": {}, "z": {}}
        src = mics[0] if mics else seg.get("top")
        if e - a >= s["embed_min_s"] and src in audio:
            x = audio[src][int(a * SR): int(e * SR)]
            for model, emb in embedders.items():
                try:
                    v = voice.unit(np.asarray(emb.embed(x), dtype=np.float64))
                except Exception:  # noqa: BLE001 - an extra model failing leaves only its guess out
                    if model == shown:
                        raise
                    continue
                r["vecs"][model] = v
                pm = {sid: vs for sid, vs in (prints.get(model) or {}).items() if roster is None or sid in roster}
                sc = child_scores(v, pm, s["top_k"])
                d = decide(sc, seated, voice.threshold_for(model), s)
                if sc:
                    r["scores"][model] = {c: round(float(x_), 4) for c, x_ in sc.items()}
                zs = norms[model].z(v, sc) if norms and model in norms else {}
                if zs:
                    r["z"][model] = zs
                cd = None
                if calib is not None and calib.model(model) is not None:
                    # exactly the features the segment's row will carry (multimic.keep_segments): the stored scores,
                    # length, lead and the calibration's seat set, so the held-out check that promotes a calibration
                    # judges the very decisions it makes live (review F1)
                    xs = zs if calib.score_kind(model) == "z" else r["scores"].get(model) or {}
                    cd = calib.decide(model, xs, round(e - a, 2), set(calibration_seats(r)), r["lead_db"]) \
                        if xs else None
                if d.get("best"):
                    gs = {"best": d["best"], "score": d["score"], "second": d["second"]}
                    if zs.get(d["best"]) is not None:
                        gs["z"] = zs[d["best"]]
                    if cd is not None and cd.get("p") is not None:
                        gs["p"] = cd["p"]
                    r["guesses"][model] = gs
                if model == shown:
                    r.update(named=d["named"], tier=d["tier"], score=d["score"], second=d["second"])
                    if cd is not None and getattr(calib, "mode", "") == "live":
                        r.update(named=cd["named"], tier=cd["tier"])
        if e - a < s["short_s"]:
            # too short for a voice to name: a strong mic lead and one child on the board at that mic, or nobody
            r.update(named=None, tier=None)
            if mics and r["lead_db"] >= s["short_mic_lead_db"] and len(r["seated_top"]) == 1 \
                    and (roster is None or r["seated_top"][0] in roster):
                r.update(named=r["seated_top"][0], tier="seat_short")
        out.append(r)
    return out


def mic_swaps(results: list[dict], seats: Seats, s: dict = SETTINGS, shown: str | None = None) -> list[dict]:
    """Pairs of mics whose confident voices belong to each other's seated children: the transmitters were probably
    labelled the wrong way round at import. [{"mics": [A, B], "seconds": {A: s, B: s}}]."""
    shown = shown or voice.SETTINGS["shown_model"]
    thr = voice.threshold_for(shown) + s["confident_extra"]
    # seconds of confident voice on mic M whose child the board seats at mic N
    cross: dict[tuple[str, str], float] = {}
    on: dict[str, float] = {}
    for r in results:
        if r.get("tier") not in ("seat", "class", "calibrated") or r["score"] is None or r["score"] < thr or not r["mics"]:
            continue
        m = r["mics"][0]
        n = seats.mic_of(r["named"], (r["a"] + r["e"]) / 2)
        d = r["e"] - r["a"]
        on[m] = on.get(m, 0.0) + d
        if n:
            cross[(m, n)] = cross.get((m, n), 0.0) + d
    out = []
    mics = sorted(on)
    for i, a in enumerate(mics):
        for b in mics[i + 1:]:
            ab, ba = cross.get((a, b), 0.0), cross.get((b, a), 0.0)
            if ab >= s["swap_min_s"] and ba >= s["swap_min_s"] and ab >= s["swap_share"] * on[a] \
                    and ba >= s["swap_share"] * on[b]:
                out.append({"mics": [a, b], "seconds": {a: round(ab, 1), b: round(ba, 1)}})
    return out


def apply_swaps(results: list[dict], swaps: list[dict]) -> int:
    """Nothing is named on a mic that looks swapped: the teacher is told instead. Returns segments un-named."""
    bad = {m for sw in swaps for m in sw["mics"]}
    n = 0
    for r in results:
        if r["mics"] and r["mics"][0] in bad and r["named"]:
            r.update(named=None, tier="mic_swap")
            n += 1
    return n


def offered(buckets: list[tuple[float, str | None, list[int]]], results: list[dict], s: dict = SETTINGS):
    """The buckets the teacher is asked about, in the order first heard: every named child's, then the unnamed ones
    with at least offer_min_s of speech, the longest first, up to max_groups in all."""
    def secs(idx):
        return sum(results[i]["e"] - results[i]["a"] for i in idx)
    named = [b for b in buckets if b[1]]
    unnamed = sorted((b for b in buckets if not b[1] and secs(b[2]) >= s.get("offer_min_s", 0.0)),
                     key=lambda b: (-secs(b[2]), b[0]))
    keep = named + unnamed[: max(0, s.get("max_groups", 200) - len(named))]
    return sorted(keep, key=lambda b: b[0])


def not_offered(results: list[dict], shown: str | None = None) -> tuple[int, float]:
    """(clips, seconds) of child speech that could be embedded but is in no voice group: too short to ask about."""
    shown = shown or voice.SETTINGS["shown_model"]
    left = [r for r in results if r["vecs"].get(shown) is not None and not r.get("group")]
    return len(left), round(sum(r["e"] - r["a"] for r in left), 1)


def make_groups(results: list[dict], rid: str | None, s: dict = SETTINGS, shown: str | None = None,
                prints: dict | None = None, roster: set[str] | None = None) -> list[dict]:
    """Voice groups in the shape voice.analyse returns (so finish_voice and learn_from_answers work unchanged), with
    "segments" (indexes into results) instead of lines. Named children first, in the order first heard; then unknown
    segments that could be embedded, grouped by voice SEPARATELY FOR EACH MIC (usually 2-4 children a mic), so a group
    is offered with the children the board seats at its mic as the likely answers ("mic", "seated"): one answer
    then names many seconds of clean speech, which is how voiceprints start (cold start). Only the groups `offered`
    keeps are made (short unnamed ones are not); their clips get no "group". G1, G2, ... in order of first appearance."""
    shown = shown or voice.SETTINGS["shown_model"]
    buckets: list[tuple[float, str | None, list[int]]] = []
    by_child: dict[str, list[int]] = {}
    unknown = []
    for i, r in enumerate(results):
        if r["vecs"].get(shown) is None:
            continue
        if r["named"]:
            by_child.setdefault(r["named"], []).append(i)
        else:
            unknown.append(i)
    for sid, idx in by_child.items():
        buckets.append((results[idx[0]]["a"], sid, idx))
    per_mic: dict[str, list[int]] = {}
    for i in unknown:
        per_mic.setdefault(results[i]["mics"][0] if results[i]["mics"] else "", []).append(i)
    for mic, ids in sorted(per_mic.items()):
        labs = voice.cluster(np.array([results[i]["vecs"][shown] for i in ids]), s["cluster_distance"])
        cl: dict[int, list[int]] = {}
        for i, lab in zip(ids, labs):
            cl.setdefault(lab, []).append(i)
        for idx in cl.values():
            buckets.append((results[idx[0]]["a"], None, idx))
    buckets = offered(buckets, results, s)
    groups = []
    for n, (_, sid, idx) in enumerate(buckets, start=1):
        w = np.array([results[i]["e"] - results[i]["a"] for i in idx])
        models = set.intersection(*[set(results[i]["vecs"]) for i in idx])
        vecs = {m: voice.unit((np.array([results[i]["vecs"][m] for i in idx]) * w[:, None]).sum(axis=0)) for m in models}
        key = f"G{n}"
        seconds = float(w.sum())
        sug = sid
        # a child named only from the seat (tier seat_short) carries no voice score when no voiceprint scored it
        # (a lesson before any voiceprint exists): the mean of nothing is NaN, which the report cannot carry
        voiced = [results[i]["score"] for i in idx if results[i]["score"] is not None]
        score = round(float(np.mean(voiced)), 3) if sid and voiced else None
        blind = False
        if sug and voice.is_blind(rid, key, dict(voice.SETTINGS, blind_fraction=s.get("blind_fraction", 0.2))):
            sug, score, blind = None, None, True
        guesses = {}
        for m in models:
            gs = [results[i]["guesses"].get(m) for i in idx if results[i]["guesses"].get(m)]
            if gs:
                bests = [g["best"] for g in gs]
                top = most_common(bests)
                sc = [g["score"] for g in gs if g["best"] == top]
                guesses[m] = {"best": top, "score": round(float(np.mean(sc)), 4), "second": None}
                zz = [g["z"] for g in gs if g["best"] == top and g.get("z") is not None]
                if zz:   # AS-norm in shadow (scoring.py): the group's z beside its raw score
                    guesses[m]["z"] = round(float(np.mean(zz)), 4)
        for i in idx:
            results[i]["group"] = key
        top = [results[i]["mics"][0] for i in idx if results[i]["mics"]]
        mic = most_common(top) if top else None
        on_mic = [i for i in idx if results[i]["mics"] and results[i]["mics"][0] == mic]
        seated = sorted({c for i in on_mic for c in results[i]["seated_top"]})
        seated_by = "board" if seated else None
        if not seated:  # no board: the children the teacher's taps put near this mic then (a guess, offered only)
            seated = sorted({c for i in on_mic for c in results[i].get("hint_top") or []})
            seated_by = "taps" if seated else None
        by_group = False
        if sid is None and prints and seconds >= s["group_min_s"]:
            # an unnamed per-mic group of group_min_s or more (1 Dec 2026): its whole voice is scored against the
            # class's prints with the SAME naming rule as a segment (a seat counts only from the board, never from
            # a guess made from taps). A suggestion only: the teacher answers it; the group is never named.
            gg = group_guesses(vecs, prints, roster, set(seated) if seated_by == "board" else set(), s)
            if gg:
                guesses.update({m: {k: v for k, v in d.items() if k != "named"} for m, d in gg.items()})
            d = gg.get(shown) or {}
            if d.get("named"):
                by_group = True
                sug, score = d["named"], round(float(d["score"]), 3)
                if voice.is_blind(rid, key, dict(voice.SETTINGS, blind_fraction=s.get("blind_fraction", 0.2))):
                    sug, score, blind = None, None, True
        g = {"key": key, "segments": idx, "lines": [], "seconds": round(seconds, 1), "vec": vecs.get(shown),
             "vecs": vecs, "suggested": sug, "score": score, "blind": blind, "guesses": guesses,
             "mic": mic, "seated": seated, "seated_by": seated_by}
        if by_group:
            g["by_group"] = True
        groups.append(g)
    return groups


def group_guesses(vecs: dict, prints: dict, roster: set[str] | None, seated: set[str], s: dict = SETTINGS) -> dict:
    """{model: {"best", "score", "second", "named"}} for a group's weighted-mean voice, scored against the roster's
    prints exactly as a segment is (child_scores + decide)."""
    out = {}
    for m, v in (vecs or {}).items():
        pm = {sid: vs for sid, vs in (prints.get(m) or {}).items() if roster is None or sid in roster}
        sc = child_scores(np.asarray(v, dtype=np.float64), pm, s["top_k"])
        if not sc:
            continue
        d = decide(sc, seated, voice.threshold_for(m), s)
        if d.get("best"):
            out[m] = {"best": d["best"], "score": d["score"], "second": d["second"], "named": d["named"]}
    return out


def speaking_seconds(results: list[dict], teacher_spans: list[tuple[float, float]], s: dict = SETTINGS) -> dict:
    """Seconds, never lines: per named child, unknown child speech, teacher, child speech over the teacher, and per mic
    the unnamed seconds with the children the board seats there ("probably one of", NOT a name: the screen must say
    so). short_share: the share of child speech in segments under short_s, which a voice alone never names."""
    kids: dict[str, float] = {}
    by_mic: dict[str, dict] = {}
    unknown = overlap = short = total = 0.0
    for r in results:
        d = r["e"] - r["a"]
        total += d
        if d < s["short_s"]:
            short += d
        if r["named"]:
            kids[r["named"]] = kids.get(r["named"], 0.0) + d
        else:
            unknown += d
            if r["mics"]:
                bm = by_mic.setdefault(r["mics"][0], {"seconds": 0.0, "probably": set()})
                bm["seconds"] += d
                bm["probably"].update(r.get("seated_top") or [])
        if r["overlap"]:
            overlap += d
    teacher = sum(b - a for a, b in teacher_spans)
    return {"teacher_s": round(teacher, 1), "children_s": {k: round(v, 1) for k, v in sorted(kids.items())},
            "unknown_s": round(unknown, 1), "overlap_s": round(overlap, 1),
            "named_s": round(sum(kids.values()), 1),
            "by_mic": {m: {"seconds": round(v["seconds"], 1), "probably": sorted(v["probably"]), "not_a_name": True}
                       for m, v in sorted(by_mic.items())},
            "short_s": s["short_s"], "short_share": round(short / total, 3) if total else 0.0}


def talk_time(results: list[dict], teacher_spans, duration_s: float, step_s: int = 10) -> dict | None:
    """The report's talk_time block (the shape levels.talk_split + timeline give), from segment seconds."""
    n = int(np.ceil(duration_s))
    if n <= 0:
        return None
    t = np.zeros(n)
    o = np.zeros(n)
    for a, b in teacher_spans:
        _add(t, a, b)
    for r in results:
        _add(o, r["a"], r["e"])
    ts, os_ = float(t.sum()), float(o.sum())
    if ts + os_ <= 0:
        return None
    pct = 100.0 * ts / (ts + os_)
    lo, hi = int(np.floor(pct / 5) * 5), int(np.ceil(pct / 5) * 5)
    if lo == hi:
        hi = min(100, lo + 5)
    tl = []
    for i in range(0, n, step_s):
        a, b = t[i:i + step_s].sum(), o[i:i + step_s].sum()
        tl.append("-" if a + b < 0.5 else ("T" if a >= b else "O"))
    return {"teacher_pct": [lo, hi], "others_pct": [100 - hi, 100 - lo], "speech_seconds": int(round(ts + os_)),
            "timeline": "".join(tl), "step_s": step_s, "source": "segments"}


def _add(arr: np.ndarray, a: float, b: float) -> None:
    """Add the overlap of [a, b) with each one-second bin."""
    i = int(np.floor(a))
    while i < len(arr) and i < b:
        arr[i] += max(0.0, min(b, i + 1) - max(a, i))
        i += 1


def map_suggestions(results: list[dict], seats: Seats, s: dict = SETTINGS, shown: str | None = None) -> list[dict]:
    """"Child X's confident segments keep coming from mic M" while the board seats X elsewhere (or nowhere):
    [{"suggested": child id, "mic", "seconds", "share", "board_mic", "from_s"}] for the teacher to accept or ignore
    ("suggested", not "student_id": the report names nobody under a child key, as in the voice groups)."""
    shown = shown or voice.SETTINGS["shown_model"]
    thr = voice.threshold_for(shown) + s["confident_extra"]
    per: dict[str, dict[str, list]] = {}
    for r in results:
        if not r["named"] or r["score"] is None or r["score"] < thr or not r["mics"]:
            continue
        per.setdefault(r["named"], {}).setdefault(r["mics"][0], []).append(r)
    out = []
    for sid, by_mic in per.items():
        total = sum(x["e"] - x["a"] for rs in by_mic.values() for x in rs)
        for mic, rs in by_mic.items():
            sec = sum(x["e"] - x["a"] for x in rs)
            if sec < s["map_min_s"] or sec < s["map_min_share"] * total:
                continue
            board = [seats.mic_of(sid, (x["a"] + x["e"]) / 2) for x in rs]
            elsewhere = [b for b in board if b != mic]
            if len(elsewhere) < 0.5 * len(board):
                continue
            common = most_common(elsewhere) if elsewhere else None
            out.append({"suggested": sid, "mic": mic, "seconds": round(sec, 1), "share": round(sec / total, 2),
                        "board_mic": common, "from_s": round(min(x["a"] for x in rs), 1)})
    return sorted(out, key=lambda d: -d["seconds"])
