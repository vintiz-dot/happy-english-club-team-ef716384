"""Why is the teacher's voice still counted as children's on some lessons? Numbers only (10 Dec 2026).

After the 10 Dec fix (segments.py: a mic is measured only where it has sound) the kept lessons of 29 Nov, 1 Dec and
3 Dec still read a teacher's bleed of 41-59 dB (the room's real figure is 15-18 dB), 40-56 % of their child seconds
lie over teacher speech, and on other lessons the teacher is found for 45 s of a whole lesson. This file measures
what the level rule sees there and what a candidate rule would do instead. It decides nothing, names nobody, saves
and uploads nothing: every figure is seconds, decibels or a share.

  PY scripts/lesson-monitor/bleed_probe.py <recording id>      # the server's copy, as replay.py reads it
  PY scripts/lesson-monitor/bleed_probe.py --dir <folder>      # local room.*, teacher.*, mic1.* ..

or, from a harness that already has the tracks and segments.activity's output (one call per lesson):
  bleed_probe.measure(tracks, act, turns=[(from_s, to_s)])        # turns: optional, the tapped one-child turns
  bleed_probe.act_with(act, "heard")                              # the same lesson as a candidate rule would see it

It prints one JSON object:
  teacher: how much of the lapel has sound, says speech, is strong speech, is "the wearer" (louder than every mic),
           and which test stops strong lapel speech from being teacher speech (no mic agrees / no mic has sound);
  mics:    per mic, its levels where it has sound, how the gap lapel-minus-mic spreads over the wearer's frames
           (percentiles, 5 dB bins, 10-minute blocks), and the bleed by each estimator;
  lapel_lag: whether the lapel rises and falls with the room and the mics at no lag, or seconds apart (a teacher
           track at the wrong place on the timeline makes every level rule read the wrong frames);
  rules:   teacher seconds, child seconds, child seconds over lapel speech (and over the wearer: the lapel louder
           than every mic), and child seconds inside the tapped one-child turns, by each estimator.

Estimators of a mic's bleed (lapel level minus the mic's level while the wearer talks):
  now    the engine's: the median over the louder half of the wearer's frames the mic has sound in;
  heard  the same, only over frames where the mic is over its OWN floor by speech_margin_db: a mic that hears
         nothing of the teacher in a frame cannot turn that frame into child speech, so such frames say nothing
         about how loud the teacher arrives when the mic does hear them;
  low    the lower quartile of the gap over the wearer's frames the mic has sound in;
  blocks "heard" per 10 minutes (a lapel whose gain moves during the lesson has no single bleed); a block with too
         few frames takes the lesson's "heard" figure.

A test that needs no bleed at all is measured beside them ("envelope"): over one second, does the mic's level rise
and fall WITH the lapel's, in frames where the lapel is louder than every mic? The teacher's own voice arriving at
a mic does; a child talking over the teacher at that mic does not. The figures give that correlation's spread over
the wearer's frames the mic hears, the engine's child frames among them, and the same frames against the mic three
seconds later (what "unrelated" looks like in this room), so a threshold can be chosen, or the idea dropped, from
the numbers.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import segments  # noqa: E402

SR = segments.SR
FRAME_S = segments.FRAME_S
MICS = segments.MICS
ESTIMATORS = ("now", "heard", "low")      # one figure per mic
RULES = ESTIMATORS + ("blocks",)          # "blocks": a figure per mic per 10 minutes
ENV_FRAMES = 31                           # the envelope is compared over about one second
LAG_MAX_S = 20.0                          # how far apart the lapel and another track are looked for
NULL_SHIFT_S = 3.1                        # "unrelated": the same frames against the mic this much later (off the syllable beat)
PCTS = (5, 25, 50, 75, 95)
BLOCK_S = 600.0


def _pct(x: np.ndarray) -> dict | None:
    if len(x) == 0:
        return None
    return {f"p{p}": round(float(v), 1) for p, v in zip(PCTS, np.percentile(x, PCTS))}


def _s(mask: np.ndarray) -> float:
    return round(float(np.count_nonzero(mask)) * FRAME_S, 1)


def _share(part: np.ndarray, whole: np.ndarray) -> float | None:
    k = int(np.count_nonzero(whole))
    return round(float(np.count_nonzero(part & whole)) / k, 3) if k else None


def _bins(x: np.ndarray, lo: float, hi: float, step: float = 5.0) -> dict:
    """Seconds per `step` dB bin, keyed by the bin's lower edge; values outside lo..hi go to the end bins."""
    if len(x) == 0:
        return {}
    edges = np.arange(lo, hi + step, step)
    idx = np.clip(np.floor((x - lo) / step).astype(int), 0, len(edges) - 2)
    cnt = np.bincount(idx, minlength=len(edges) - 1)
    return {str(int(edges[i])): round(float(c) * FRAME_S, 1) for i, c in enumerate(cnt) if c}


# ------------------------------------------------------------------ the engine's rule, with the bleed as an input
def wearer(act: dict, s: dict = segments.SETTINGS) -> np.ndarray:
    """The frames segments.activity measures the bleed on: the lapel says strong speech and is louder than every mic."""
    db, margin, vad = act["db"], act["margin"], act["vad"]
    mics = [m for m in MICS if m in db]
    if "teacher" not in db or not mics:
        return np.zeros(act["n"], dtype=bool)
    lap = db["teacher"]
    top = np.max(np.vstack([db[m] for m in mics]), axis=0)
    return vad["teacher"] & (lap - top >= s["wearer_db"]) & (margin["teacher"] >= s["teacher_margin_db"])


def bleeds(act: dict, s: dict = segments.SETTINGS) -> dict:
    """{estimator: {mic: dB}}; a mic with too few frames takes the middle figure of the mics that were measured, as
    in the engine. An estimator no mic could be measured for is {}."""
    db, margin = act["db"], act["margin"]
    mics = [m for m in MICS if m in db]
    out = {e: {} for e in ESTIMATORS}
    if "teacher" not in db or not mics:
        return out
    lap, own = db["teacher"], wearer(act, s)
    for m in mics:
        live = db[m] > s["dead_db"]
        for e in ESTIMATORS:
            sel = own & live & ((margin[m] >= s["speech_margin_db"]) if e == "heard" else True)
            if sel.sum() < s["bleed_min_frames"]:
                continue
            if e == "low":
                out[e][m] = float(np.percentile(lap[sel] - db[m][sel], 25))
            else:
                loud = sel & (lap >= np.percentile(lap[sel], 50))
                out[e][m] = float(np.median(lap[loud] - db[m][loud]))
    for e in ESTIMATORS:
        if out[e]:
            mid = float(np.median(list(out[e].values())))
            out[e] = {m: out[e].get(m, mid) for m in mics}
    return out


def block_bleeds(act: dict, heard: dict, s: dict = segments.SETTINGS) -> dict:
    """{mic: dB per frame}: the "heard" figure measured per 10 minutes; a block with too few frames takes the
    lesson's. {} when the lesson has no "heard" figure."""
    db, margin, n = act["db"], act["margin"], act["n"]
    if not heard:
        return {}
    lap, own = db["teacher"], wearer(act, s)
    per = int(round(BLOCK_S / FRAME_S))
    out = {}
    for m in heard:
        sel = own & (db[m] > s["dead_db"]) & (margin[m] >= s["speech_margin_db"])
        arr = np.full(n, float(heard[m]))
        for a in range(0, n, per):
            k = sel[a:a + per]
            if k.sum() >= s["bleed_min_frames"]:
                lp, g = lap[a:a + per][k], (lap - db[m])[a:a + per][k]
                arr[a:a + per] = float(np.median(g[lp >= np.percentile(lp, 50)]))
        out[m] = arr
    return out


def env_corr(x: np.ndarray, y: np.ndarray, ok: np.ndarray, w: int = ENV_FRAMES) -> np.ndarray:
    """Pearson correlation of two level tracks over a sliding window of w frames, counting only `ok` frames. NaN
    where under half the window is ok, or either level is flat there (under 1 dB of spread: nothing to compare)."""
    from scipy.ndimage import uniform_filter1d
    okf = ok.astype(np.float64)
    k = uniform_filter1d(okf, w, mode="constant")

    def mean(v):
        return uniform_filter1d(np.where(ok, v, 0.0), w, mode="constant") / np.maximum(k, 1e-9)
    x0, y0 = x - np.mean(x[ok]) if ok.any() else x, y - np.mean(y[ok]) if ok.any() else y   # keep the squares small
    mx, my = mean(x0), mean(y0)
    vx, vy, cxy = mean(x0 * x0) - mx * mx, mean(y0 * y0) - my * my, mean(x0 * y0) - mx * my
    r = cxy / np.sqrt(np.maximum(vx, 1e-9) * np.maximum(vy, 1e-9))
    r[(k < 0.5) | (vx < 1.0) | (vy < 1.0)] = np.nan
    return np.clip(r, -1.0, 1.0)


def lag_scan(x: np.ndarray, y: np.ndarray, ok: np.ndarray, max_s: float = LAG_MAX_S) -> dict | None:
    """Do two tracks rise and fall TOGETHER, or one a while after the other? x, y: each track's margin over its own
    floor (clipped to 0..30 dB, so only speech counts). The correlation over the `ok` frames at no lag and at the
    best lag within max_s; lag_s > 0 = y carries it that much AFTER x. A lapel that is on the lesson's clock peaks
    at 0 against the room; a peak seconds away means the teacher track sits at the wrong place on the timeline,
    and then every level rule reads the wrong frames. None when there is too little to compare."""
    from scipy.signal import correlate
    if int(ok.sum()) < 300:
        return None
    xe, ye = np.clip(x, 0.0, 30.0), np.clip(y, 0.0, 30.0)
    xz = np.where(ok, xe - xe[ok].mean(), 0.0)
    yz = np.where(ok, ye - ye[ok].mean(), 0.0)
    den = float(np.sqrt(np.sum(xz * xz) * np.sum(yz * yz)))
    if den <= 0:
        return None
    k = int(round(max_s / FRAME_S))
    c = correlate(yz, xz, mode="full", method="fft")           # c[n - 1 + L] = sum x[i] * y[i + L]
    mid = len(xz) - 1
    win = c[mid - k: mid + k + 1] / den
    best = int(np.argmax(win))
    return {"r_at_0": round(float(win[k]), 3), "r_best": round(float(win[best]), 3),
            "best_lag_s": round((best - k) * FRAME_S, 2)}


def _decide(act: dict, bleed: dict, s: dict = segments.SETTINGS) -> tuple[np.ndarray, dict, dict]:
    db, margin, vad, n = act["db"], act["margin"], act["vad"], act["n"]
    mics = [m for m in MICS if m in db]
    live = {m: db[m] > s["dead_db"] for m in mics}
    teacher = np.zeros(n, dtype=bool)
    if "teacher" in db and mics and bleed:
        lap = db["teacher"]
        near = np.max(np.vstack([np.where(live[m], lap - db[m] - bleed[m], -np.inf) for m in mics]), axis=0)
        none_live = ~np.any(np.vstack([live[m] for m in mics]), axis=0)
        teacher = segments.smooth(vad["teacher"] & (margin["teacher"] >= s["teacher_margin_db"])
                                  & ((near >= -s["bleed_slack_db"]) | none_live), s["smooth_frames"])
    child, excess = {}, {}
    for m in mics:
        if bleed:
            expected = np.where(teacher, db["teacher"] - bleed[m], -200.0)
            ex = db[m] - np.maximum(db[m] - margin[m], expected)
        else:
            ex = margin[m]
        excess[m] = ex
        child[m] = segments.smooth(vad[m] & (ex >= s["excess_db"]), s["smooth_frames"])
    return teacher, child, excess


def decide(act: dict, bleed: dict, s: dict = segments.SETTINGS) -> tuple[np.ndarray, dict]:
    """(teacher frames, {mic: child frames}) by segments.activity's rule with this bleed ({mic: dB}, or dB per
    frame). With the engine's own bleed it gives the engine's own answer (tests/test_bleed_probe.py holds the two
    together)."""
    teacher, child, _ = _decide(act, bleed, s)
    return teacher, child


def act_with(act: dict, rule: str = "heard", s: dict = segments.SETTINGS) -> dict | None:
    """segments.activity's output as it would be with the bleed measured by `rule` (one of RULES): a shallow copy
    whose "teacher", "child", "excess" and "bleed" are replaced, for segments.child_segments / teacher_segments and
    whatever is measured on them. None when the lesson has no teacher track or the rule could not be measured (the
    engine's own output stands there). The per-frame arrays it shares with `act` are not copied."""
    if rule not in RULES:
        raise ValueError(rule)
    if "teacher" not in act["db"]:
        return None
    est = bleeds(act, s)
    bleed = block_bleeds(act, est["heard"], s) if rule == "blocks" else est[rule]
    if not bleed:
        return None
    teacher, child, excess = _decide(act, bleed, s)
    return {**act, "teacher": teacher, "child": child, "excess": excess,
            "bleed": {m: round(float(np.median(v)), 1) for m, v in bleed.items()}}


# ------------------------------------------------------------------ the figures
def figures(act: dict, turns: list | None = None, s: dict = segments.SETTINGS) -> dict:
    """Everything above as one JSON-ready dict. act: segments.activity's output. turns: [(from_s, to_s)] of the
    tapped one-child turns in lesson seconds (who spoke is not needed, and not taken)."""
    db, margin, vad, n = act["db"], act["margin"], act["vad"], act["n"]
    mics = [m for m in MICS if m in db]
    out: dict = {"minutes": round(n * FRAME_S / 60, 1), "vad_engine": act.get("vad_engine"),
                 "engine_bleed": dict(act.get("bleed") or {}), "mics": {}, "rules": {}}
    has_t = "teacher" in db
    live = {m: db[m] > s["dead_db"] for m in mics}
    own = wearer(act, s)
    strong = (vad["teacher"] & (margin["teacher"] >= s["teacher_margin_db"])) if has_t else np.zeros(n, dtype=bool)
    in_turn = np.zeros(n, dtype=bool)
    for a, b in turns or []:
        in_turn[max(0, int(float(a) / FRAME_S)): max(0, int(float(b) / FRAME_S))] = True

    if has_t:
        lap = db["teacher"]
        lap_live = lap > s["dead_db"]
        none_live = ~np.any(np.vstack([live[m] for m in mics]), axis=0) if mics else np.ones(n, dtype=bool)
        # strong lapel speech that is NOT the wearer by the level test: some mic is within wearer_db of the lapel
        top = np.max(np.vstack([db[m] for m in mics]), axis=0) if mics else np.full(n, -200.0)
        out["teacher"] = {
            "has_sound_share": round(float(lap_live.mean()), 3) if n else None,
            "speech_s": _s(vad["teacher"]), "strong_speech_s": _s(strong), "wearer_s": _s(own),
            "engine_teacher_s": _s(act["teacher"]),
            "strong_but_a_mic_as_loud_s": _s(strong & (lap - top < s["wearer_db"])),
            "strong_and_no_mic_has_sound_s": _s(strong & none_live),
            "level_in_speech": _pct(lap[vad["teacher"]]), "floor": _pct((lap - margin["teacher"])[lap_live]),
            "margin_in_speech": _pct(margin["teacher"][vad["teacher"]]),
            "lapel_minus_loudest_mic_in_strong_speech": _pct((lap - top)[strong & ~none_live]),
        }
        if "room" in db:
            # the room mic hears everyone: a lapel that is really on the teacher is far louder than the room in its
            # own strong speech, and the room has much more speech than the lapel
            out["room"] = {"speech_s": _s(vad["room"]), "speech_while_lapel_quiet_s": _s(vad["room"] & ~vad["teacher"]),
                           "lapel_minus_room_in_strong_speech": _pct((lap - db["room"])[strong])}
        # is the lapel where the timeline says it is? Against the room (same recorder, same clock) and each mic,
        # over the whole lesson and over its three thirds (a slip that grows shows as a lag that moves)
        lag = {}
        for other in (["room"] if "room" in db else []) + mics:
            ok = lap_live & (db[other] > s["dead_db"])
            row = {"lesson": lag_scan(margin["teacher"], margin[other], ok)}
            third = max(1, n // 3)
            row["thirds"] = [(lambda r: r and r["best_lag_s"])(
                lag_scan(margin["teacher"][a:a + third], margin[other][a:a + third], ok[a:a + third]))
                for a in (0, third, 2 * third)]
            lag[other] = row
        out["lapel_lag"] = lag
    else:
        out["teacher"] = None

    est = bleeds(act, s)
    for m in mics:
        row: dict = {"has_sound_share": round(float(live[m].mean()), 3) if n else None,
                     "level": _pct(db[m][live[m]]), "level_bins_s": _bins(db[m][live[m]], -110.0, -20.0),
                     "floor": _pct((db[m] - margin[m])[live[m]]), "speech_s": _s(vad[m])}
        if has_t:
            sel = own & live[m]
            gap = db["teacher"] - db[m]
            row["wearer_s"] = _s(sel)
            row["wearer_heard_share"] = _share(margin[m] >= s["speech_margin_db"], sel)
            row["gap"] = _pct(gap[sel])
            row["gap_bins_s"] = _bins(gap[sel], 0.0, 90.0)
            row["gap_heard"] = _pct(gap[sel & (margin[m] >= s["speech_margin_db"])])
            row["mic_level_in_wearer"] = _pct(db[m][sel])
            per = int(round(BLOCK_S / FRAME_S))
            row["blocks_10min"] = [
                {"from_min": int(i * BLOCK_S / 60), "has_sound_share": round(float(live[m][a:a + per].mean()), 2),
                 "wearer_s": _s(sel[a:a + per]),
                 "gap_p50": round(float(np.median(gap[a:a + per][sel[a:a + per]])), 1) if sel[a:a + per].any() else None,
                 "mic_floor_p50": round(float(np.median((db[m] - margin[m])[a:a + per])), 1)}
                for i, a in enumerate(range(0, n, per))]
            row["bleed"] = {e: (round(est[e][m], 1) if m in est[e] else None) for e in ESTIMATORS}
        out["mics"][m] = row

    by_rule = dict(est)
    by_rule["blocks"] = block_bleeds(act, est["heard"], s) if has_t else {}
    child_now = None
    for e in RULES:
        if has_t and not by_rule[e]:
            out["rules"][e] = None
            continue
        teacher, child = decide(act, by_rule[e] if has_t else {}, s)
        if child_now is None:
            child_now = child
        any_child = np.any(np.vstack([child[m] for m in mics]), axis=0) if mics else np.zeros(n, dtype=bool)
        r = {"teacher_s": _s(teacher), "strong_lapel_speech_not_teacher_s": _s(strong & ~teacher),
             "child_s": _s(any_child), "child_over_lapel_speech_s": _s(any_child & strong),
             # ... of which the lapel is louder than every mic (its wearer is talking; a child's own voice reaching
             # the lapel is strong lapel speech too, but never louder there than at the child's mic)
             "child_over_wearer_s": _s(any_child & own),
             "child_over_teacher_s": _s(any_child & teacher),
             "per_mic_child_s": {m: _s(child[m]) for m in mics}}
        if has_t and mics:
            # where a child frame lies over strong lapel speech: how far under the lapel is the loudest mic? About
            # the room's bleed (15-20 dB) = it is the teacher's own voice arriving at the mic
            top = np.max(np.vstack([db[m] for m in mics]), axis=0)
            r["gap_in_child_over_lapel_speech"] = _pct((db["teacher"] - top)[any_child & strong])
        if turns:
            r["child_in_turns_s"] = _s(any_child & in_turn)
            r["teacher_in_turns_s"] = _s(teacher & in_turn)
        out["rules"][e] = r
        if not has_t:
            break

    # the envelope test, on the engine's own child frames ("now"), all mics together. Only frames where the lapel is
    # louder than every mic are asked (there the lapel's rise and fall is its wearer's): a mic that follows it is
    # hearing the wearer; a child talking over the teacher at that mic does not follow it.
    if has_t and mics and child_now is not None:
        lap = db["teacher"]
        shift = int(round(NULL_SHIFT_S / FRAME_S))
        kinds = {"wearer_heard_at_the_mic": [], "child_over_wearer": [], "unrelated_3s_apart": [], "child_in_turns": []}
        per_mic = {}
        for m in mics:
            ok = live[m] & (lap > s["dead_db"])
            r = env_corr(lap, db[m], ok)
            # what "does not follow" looks like here: the same frames against the mic three seconds later
            r0 = env_corr(lap, np.roll(db[m], -shift), ok & np.roll(ok, -shift))
            heard = own & live[m] & (margin[m] >= s["speech_margin_db"])
            sets = {"wearer_heard_at_the_mic": (r, heard), "child_over_wearer": (r, child_now[m] & own),
                    "unrelated_3s_apart": (r0, heard), "child_in_turns": (r, child_now[m] & in_turn)}
            per_mic[m] = {}
            for k, (rr, mask) in sets.items():
                v = rr[mask & ~np.isnan(rr)]
                kinds[k].append(v)
                per_mic[m][k] = round(float(np.median(v)), 2) if len(v) else None
        env = {}
        for k, parts in kinds.items():
            v = np.concatenate(parts) if parts else np.zeros(0)
            env[k] = {"s": round(len(v) * FRAME_S, 1),
                      "pct": ({f"p{p}": round(float(q), 2) for p, q in zip(PCTS, np.percentile(v, PCTS))} if len(v) else None),
                      "bins_s": {f"{-1 + 0.2 * i:.1f}": round(float(c) * FRAME_S, 1)
                                 for i, c in enumerate(np.histogram(v, bins=np.linspace(-1, 1, 11))[0]) if c}}
        out["envelope"] = {"window_s": round(ENV_FRAMES * FRAME_S, 2), "kinds": env, "median_per_mic": per_mic}
    if turns:
        out["turns_s"] = _s(in_turn)
    return out


def measure(tracks: dict, act: dict, turns: list | None = None, s: dict = segments.SETTINGS) -> dict:
    """figures() plus what only the samples can say: per track, the share of samples that are exactly zero (a
    transmitter with no file is zeros on the timeline; padding that is NOT exact zeros would be read as sound) and
    the share of the rest under -80 dBFS. tracks: what segments.activity was given; act: what it returned."""
    out = figures(act, turns, s)
    samples = {}
    for name in sorted(tracks):
        x = np.asarray(tracks[name])
        if len(x) == 0:
            continue
        nz = np.count_nonzero(x)
        faint = int(np.count_nonzero(np.abs(x) < 1e-4)) - (len(x) - nz)
        samples[name] = {"zero_share": round(1 - nz / len(x), 4), "faint_share_of_the_rest": round(faint / nz, 4) if nz else None}
    out["samples"] = samples
    return out


# ------------------------------------------------------------------ run on one lesson
def aligned_tracks(room: np.ndarray, teacher: np.ndarray | None, mics: dict, files: dict | None = None) -> dict:
    """The tracks segments.activity gets in a real run (replay.run_engine's first half)."""
    import align
    n = len(room)
    tracks = {"room": room}
    for m, x in sorted(mics.items()):
        f = align.align_files(m, room, x, SR, (files or {}).get(m), None)
        if f.ok:
            tracks[m] = align.apply(x, SR, f, n)[0]
    if teacher is not None:
        tracks["teacher"] = teacher[:n] if len(teacher) >= n else np.concatenate([teacher, np.zeros(n - len(teacher), np.float32)])
    return tracks


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("recording", nargs="?")
    ap.add_argument("--dir")
    ap.add_argument("--token", action="store_true")
    a = ap.parse_args(argv)
    if bool(a.recording) == bool(a.dir):
        ap.error("give a recording id or --dir")
    import replay
    folder = None
    try:
        if a.dir:
            d = Path(a.dir)
            room = replay._read_any(replay._find(d, "room"))
            tp = replay._find(d, "teacher")
            teacher = replay._read_any(tp) if tp else None
            mics = {m: replay._read_any(p) for m in MICS if (p := replay._find(d, m))}
            marks, files = [], None
        else:
            import multimic
            import pilot_common as pc
            import supa
            pc.check_root()
            api = supa.open_api(a.token)
            folder = pc.out(pc.audio_dir() / f"replay-{a.recording}")
            _rec, room, teacher, mics, marks = replay.download_recording(api, a.recording, folder)
            files = multimic.mic_files(api, a.recording)
        tracks = aligned_tracks(room, teacher, mics, files)
        if not [m for m in MICS if m in tracks]:
            print(json.dumps({"error": "no mic track could be aligned"}))
            return 1
        act = segments.activity(tracks)
        turns = [(t["from"], t["to"]) for t in replay.taps_as_truth(marks, len(room) / SR)]
        print(json.dumps(measure(tracks, act, turns), separators=(",", ":")))
        return 0
    finally:
        if folder is not None:
            shutil.rmtree(folder, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
