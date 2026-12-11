"""Who is speaking WHEN, on the aligned tracks (owner, 28 Nov 2026): teacher speech, child speech, overlap.

Inputs are 16 kHz mono tracks on the room timeline (align.py): `teacher` (the GCK lapel the teacher now wears),
`room` (the S500) and `mic1`..`mic4` (Lark transmitters among the children). Everything is worked out on one grid of
32 ms frames (Silero's window), so 2 hours is about 225 000 frames per track.

  * Speech-band level (300-3400 Hz) per frame, and each track's OWN noise floor (a low percentile over the last
    minute). The margin over that floor is what tells mics apart: a child sitting at mic 2 is far above mic 2's
    floor and barely above mic 4's. Levels are never normalised before comparing (the owner's rule): a quiet mic
    stays quiet.
  * Speech probability per frame from Silero VAD v6 (the ONNX file faster-whisper already ships, so the VM needs
    nothing new). Without it (tests, or a missing file) a margin threshold stands in.
  * TEACHER speech = the lapel says speech, well over its floor, and at least one mic hears it at about the
    teacher's usual bleed (a child near one mic raises that mic, not the far ones). The bleed (lapel level minus each
    mic's level while the wearer talks) is measured on the lesson itself, from frames where the lapel is louder
    than every mic; with too few of those there is no teacher reference and nothing is called teacher speech.
    A mic is measured, and asked, only where it has sound (10 Dec 2026): where a transmitter has no file the aligned
    track is zeros, and counting those frames put the "bleed" at 47-77 dB in 7 of 9 lessons (the room's real figure
    is about 17 dB), so the teacher's voice near a mic was taken for a child's for the whole lesson.
    NO TEACHER REFERENCE (11 Dec 2026): from 7 Dec the "teacher" track was silence, mostly zeros or missing in four
    of six lessons (a two-transmitter receiver sending nothing on its teacher side), and the report still said the
    teacher wore the lapel, with a talk-time split of "teacher 0-5 %". teacher_reference() says whether the track
    can be the reference, and why not: the report then leaves the teacher's lines and the talk-time split out, as
    it does for a lesson recorded without a teacher's mic, and a reader of the report knows that child speech
    there still holds the teacher's voice.
    THE LAPEL'S CLOCK (11 Dec 2026): in all six kept lessons with a teacher track, the lapel carried the teacher's
    voice 0.16-0.26 s BEFORE the room mic and every Lark mic did (the same figure in each third of each lesson: the
    two recorder inputs do not take equally long, and the Lark mics are aligned to the room). Seven frames apart,
    "the lapel's level now against the mic's level now" compares one syllable with the next: over a second the two
    rose and fell together no more than two unrelated stretches do (0.04), while over the lesson they agreed 0.66-0.87
    once moved (0.44-0.62 where they were), and the teacher's voice in a child's mic passed for the child's own after every word. lapel_lag()
    measures the lag on the lesson and activity() moves the lapel's frames by it before anything is compared;
    out["lapel_lag"] carries the figure and what the rule said without the move.
  * CHILD speech = a mic says speech and is louder than the teacher's bleed explains by `excess_db`. So a child
    talking OVER the teacher is kept (overlap = True), never dropped as teacher speech.
  * Segments: runs of child frames, split where the loudest mic changes for longer than `switch_s`, each carrying
    every mic's mean excess and margin for attribute.py.

pyannote segmentation (owner's brief: try it) is NOT used: its weights are gated on Hugging Face (an account and a
token that accepts the licence), and it would be a new package on the VM, whose install belongs to the pipeline
session. `python segments.py bench` times what this module does on 6 synthetic 2-hour tracks (teacher, room, 4 mics) on the machine that
runs it, so the VM's budget is measured, not assumed.
"""
from __future__ import annotations

import os
import sys
import time

import numpy as np

SR = 16000
HOP = 512                 # 32 ms: Silero v6's window at 16 kHz
FRAME_S = HOP / SR
MICS = ("mic1", "mic2", "mic3", "mic4", "mic5", "mic6", "mic7", "mic8")

SETTINGS = {
    "band_hz": (300.0, 3400.0),
    "floor_pct": 10,          # each track's noise floor: this percentile of its frames ...
    "floor_window_s": 60,     # ... over the last minute (a room gets louder and quieter)
    "vad_threshold": 0.5,     # Silero speech probability
    "speech_margin_db": 6.0,  # a frame counts as speech on a track only this far over its own floor
    "teacher_margin_db": 10.0,
    "wearer_db": 6.0,         # the lapel this much louder than every mic = its wearer talking (measures the bleed)
    "bleed_slack_db": 8.0,    # teacher speech: some mic within this of the teacher's usual bleed
    "excess_db": 6.0,         # a mic this much louder than the teacher's bleed explains = a child at that mic
    # A mic has NO SOUND where its transmitter has no file on the timeline (align.apply writes zeros there: before it
    # was switched on, after it stopped, a file the alignment left out). Zeros are -120 dB on band_db's scale, which
    # reads broadband sound about 11 dB under its dBFS: hiss at -90 dBFS (the last bit of a 16-bit file) reads about
    # -102, so a frame at or under dead_db is "no file here", never a quiet room.
    "dead_db": -110.0,
    "bleed_min_frames": 30,   # the wearer's frames a mic needs, with sound of its own, to measure its bleed
    # Is the "teacher" track a reference for this lesson at all (teacher_reference)? It must have sound for most of
    # the lesson, and its wearer must be found talking for more than a sliver of it.
    "ref_min_sound_share": 0.8,
    "ref_min_teacher_share": 0.02,
    # The lapel's place in time against the other tracks (lapel_lag): looked for within lag_max_s either way, and
    # moved only when the tracks agree far better there than where they are.
    "lag_max_s": 0.64,
    "lag_min_r": 0.3,         # how well the lapel's ups and downs must match a track's at the best place ...
    "lag_min_gain": 0.05,     # ... and by how much that must beat no move at all
    "lag_min_frames": 300,    # frames both tracks have sound in (about 10 s), or nothing is measured
    "smooth_frames": 9,       # gaps of up to about 0.3 s inside speech are closed
    "merge_gap_s": 0.3,
    "min_seg_s": 0.4,
    "max_seg_s": 15.0,
    "switch_s": 0.3,
    "threads": 2,             # tracks measured at once (the VM has 4 cores and also transcribes)
}


# ------------------------------------------------------------------ levels
def band_db(x: np.ndarray, sr: int = SR, s: dict = SETTINGS, block: int = 20000) -> np.ndarray:
    """Speech-band level per 32 ms frame, dB (unnormalised): a Hann-windowed FFT of each frame, the band's bins summed.
    In blocks, so 2 hours never sits in memory as float64 spectra."""
    x = np.asarray(x, dtype=np.float32)
    k = len(x) // HOP
    f = np.fft.rfftfreq(HOP, 1.0 / sr)
    band = (f >= s["band_hz"][0]) & (f <= s["band_hz"][1])
    win = np.hanning(HOP).astype(np.float32)
    out = np.empty(k)
    for i in range(0, k, block):
        j = min(k, i + block)
        fr = x[i * HOP: j * HOP].reshape(j - i, HOP) * win
        spec = np.fft.rfft(fr, axis=1)
        out[i:j] = np.sum(np.abs(spec[:, band]) ** 2, axis=1) / (HOP * HOP)
    return 10 * np.log10(out + 1e-12)


def noise_floor(db: np.ndarray, s: dict = SETTINGS) -> np.ndarray:
    """A low percentile per second, then the lowest of those over the trailing window, back on the frame grid.
    Cheap at 2 hours (7 200 seconds, not 225 000 frames, go through the rolling step)."""
    per = int(round(1.0 / FRAME_S))
    n = len(db)
    if n == 0:
        return db
    k = int(np.ceil(n / per))
    pad = np.concatenate([db, np.full(k * per - n, db[-1])])
    sec = np.percentile(pad.reshape(k, per), s["floor_pct"], axis=1)
    w = max(1, int(s["floor_window_s"]))
    from scipy.ndimage import percentile_filter
    roll = percentile_filter(sec, 20, size=w, origin=(w - 1) // 2, mode="nearest")  # trailing window
    return np.repeat(roll, per)[:n]


def live_levels(db: np.ndarray, s: dict = SETTINGS) -> np.ndarray:
    """The levels a track's noise floor is read from: where the track has no sound (zeros, at or under dead_db) the
    level is replaced by the low percentile of the frames that have sound. Otherwise the floor sits at -120 dB for
    most of a minute after a transmitter's file begins, and everything it hears then is "far over its floor"."""
    dead = db <= s["dead_db"]
    if not dead.any() or dead.all():
        return db
    return np.where(dead, np.percentile(db[~dead], s["floor_pct"]), db)


def smooth(mask: np.ndarray, k: int) -> np.ndarray:
    """Speech has gaps between syllables: close gaps up to k frames (about 0.2 s), then drop blips under 3 frames."""
    if k <= 1 or len(mask) == 0:
        return mask.astype(bool)
    from scipy.ndimage import binary_closing, binary_opening
    m = binary_closing(mask.astype(bool), structure=np.ones(k, dtype=bool), border_value=0)
    m = binary_opening(m, structure=np.ones(3, dtype=bool))
    return m


# ------------------------------------------------------------------ Silero
_VAD = None


def silero_path() -> str | None:
    try:
        import faster_whisper
        p = os.path.join(os.path.dirname(faster_whisper.__file__), "assets", "silero_vad_v6.onnx")
        return p if os.path.exists(p) else None
    except ImportError:
        return None


def silero_probs(x: np.ndarray) -> np.ndarray | None:
    """Speech probability per 32 ms frame, or None when Silero is not here."""
    global _VAD
    p = silero_path()
    if p is None:
        return None
    if _VAD is None:
        from faster_whisper.vad import SileroVADModel
        _VAD = SileroVADModel(p)
    x = np.asarray(x, dtype=np.float32)
    k = len(x) // HOP
    if k == 0:
        return np.zeros(0)
    return np.asarray(_VAD(np.ascontiguousarray(x[: k * HOP]))).reshape(-1)[:k]


# ------------------------------------------------------------------ activity
def activity(tracks: dict[str, np.ndarray], use_silero: bool = True, s: dict = SETTINGS, should_stop=None) -> dict:
    """Per-frame figures for every track present. tracks: {"teacher", "room", "mic1".. "mic4"} -> 16 kHz audio on the
    room timeline (any may be missing except at least one mic). Returns
      {"n", "db": {t: dB}, "margin": {t: dB over floor}, "vad": {t: bool}, "teacher": bool, "excess": {mic: dB},
       "child": {mic: bool}, "bleed": {mic: dB}, "vad_engine": "silero"|"margin", "teacher_ref": teacher_reference(),
       "lapel_lag": lapel_lag() + {"unmoved": what the rule said before the move, or None}}
    The lapel's frames (db, margin, vad of "teacher") come back ALREADY MOVED onto the other tracks' clock."""
    n = min(len(v) for v in tracks.values()) // HOP
    def one(name):
        x = tracks[name][: n * HOP]
        d = band_db(x, SR, s)[:n]
        m = d - noise_floor(live_levels(d, s), s)
        p = silero_probs(x) if use_silero else None
        if p is not None and len(p) >= n:
            return name, d, m, (p[:n] >= s["vad_threshold"]) & (m >= s["speech_margin_db"] * 0.5), "silero"
        return name, d, m, m >= s["speech_margin_db"], "margin"

    db, margin, vad = {}, {}, {}
    engine = "margin"
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=max(1, int(s.get("threads", 2)))) as pool:  # onnxruntime frees the GIL
        futs = [pool.submit(one, nm) for nm in tracks]
        for fu in futs:
            if should_stop and should_stop():
                for g in futs:
                    g.cancel()
                raise InterruptedError("stopped")
            name, d, m, sp, eng = fu.result()
            db[name], margin[name], vad[name] = d, m, smooth(sp, s["smooth_frames"])
            engine = eng if eng == "silero" else engine
    mics = [m for m in MICS if m in tracks]

    lag = lapel_lag(db, margin, mics, s) if "teacher" in tracks else None
    before = None
    if lag and lag["frames"]:
        # what the rule says with the lapel left where it is: numbers only, so a report shows what the move changed
        t0, bl0, _, ch0 = _decide(db, margin, vad, mics, n, s)
        before = {"bleed_db": {m: round(v, 1) for m, v in bl0.items()}, "teacher_s": round(seconds(t0), 1),
                  "child_s": round(seconds(np.any(np.vstack([ch0[m] for m in mics]), axis=0)), 1) if mics else 0.0}
        k = lag["frames"]
        db["teacher"] = _shift(db["teacher"], k, None)
        margin["teacher"] = _shift(margin["teacher"], k, 0.0)
        vad["teacher"] = _shift(vad["teacher"], k, False)
    teacher, bleed, excess, child = _decide(db, margin, vad, mics, n, s)
    out = {"n": n, "db": db, "margin": margin, "vad": vad, "teacher": teacher, "excess": excess, "child": child,
           "bleed": {m: round(v, 1) for m, v in bleed.items()}, "vad_engine": engine}
    if lag is not None:
        out["lapel_lag"] = dict(lag, unmoved=before)
    out["teacher_ref"] = teacher_reference(out, s)
    return out


def _shift(a: np.ndarray, k: int, fill) -> np.ndarray:
    """The same frames k later (k > 0) or earlier; the frames that fall off the end are gone, and the gap takes
    `fill` (None = the value at that edge)."""
    if k == 0 or len(a) == 0:
        return a
    out = np.empty_like(a)
    if k > 0:
        out[k:] = a[:-k]
        out[:k] = a[0] if fill is None else fill
    else:
        out[:k] = a[-k:]
        out[k:] = a[-1] if fill is None else fill
    return out


def lag_between(x: np.ndarray, y: np.ndarray, ok: np.ndarray, max_frames: int, min_frames: int = 300) -> dict | None:
    """Do two tracks rise and fall together, or one a little after the other? x, y: each track's margin over its own
    floor (clipped to 0..30 dB, so only speech counts). The correlation over the `ok` frames with no move and at the
    best move within max_frames; frames > 0 = y carries the sound that many frames AFTER x. None with too little."""
    if int(ok.sum()) < min_frames or max_frames < 1 or len(x) <= 2 * max_frames:
        return None
    xe, ye = np.clip(x, 0.0, 30.0), np.clip(y, 0.0, 30.0)
    xz = np.where(ok, xe - xe[ok].mean(), 0.0)
    yz = np.where(ok, ye - ye[ok].mean(), 0.0)
    den = float(np.sqrt(np.sum(xz * xz) * np.sum(yz * yz)))
    if den <= 0:
        return None
    k = int(max_frames)
    win = np.empty(2 * k + 1)
    for i, lag in enumerate(range(-k, k + 1)):       # 41 dot products: cheaper than one FFT of a 2-hour lesson
        win[i] = float(np.dot(xz[:len(xz) - lag], yz[lag:])) if lag >= 0 else float(np.dot(xz[-lag:], yz[:lag]))
    win /= den
    best = int(np.argmax(win))
    return {"r_at_0": round(float(win[k]), 3), "r_best": round(float(win[best]), 3), "frames": best - k}


def lapel_lag(db: dict, margin: dict, mics: list[str], s: dict = SETTINGS) -> dict:
    """How many frames AFTER the lapel the other tracks carry the same sound, measured on this lesson:
      {"frames": int (0 = leave it), "s": seconds, "tracks": tracks that agreed, "r_at_0", "r_best"} (the two r of
      the middle track among those that agreed; None when none did).
    Each mic, and the room, is asked on the frames both it and the lapel have sound in. A track counts when the best
    place matches well (lag_min_r) and clearly better than no move (lag_min_gain); the lapel is moved by the middle
    of those lags only when most of them sit within a frame of it. Anything else leaves the lapel where it is: a
    lapel that is silent, or on the lesson's clock already, reads 0."""
    none = {"frames": 0, "s": 0.0, "tracks": 0, "r_at_0": None, "r_best": None}
    if "teacher" not in db:
        return none
    k = int(round(s["lag_max_s"] / FRAME_S))
    lap_live = db["teacher"] > s["dead_db"]
    found = []
    for other in (["room"] if "room" in db else []) + list(mics):
        r = lag_between(margin["teacher"], margin[other], lap_live & (db[other] > s["dead_db"]), k, s["lag_min_frames"])
        if r and r["frames"] != 0 and r["r_best"] >= s["lag_min_r"] and r["r_best"] - r["r_at_0"] >= s["lag_min_gain"]:
            found.append(r)
        elif r:
            found.append(dict(r, frames=0))            # asked, and it sits best (or well enough) where it is
    moved = [r for r in found if r["frames"]]
    if not moved or 2 * len(moved) <= len(found):
        return dict(none, tracks=len(found) - len(moved))
    mid = int(np.median([r["frames"] for r in moved]))
    agree = [r for r in moved if abs(r["frames"] - mid) <= 1]
    if 2 * len(agree) <= len(found):
        return none
    pick = sorted(agree, key=lambda r: r["r_best"])[len(agree) // 2]
    return {"frames": mid, "s": round(mid * FRAME_S, 3), "tracks": len(agree), "r_at_0": pick["r_at_0"],
            "r_best": pick["r_best"]}


def _decide(db: dict, margin: dict, vad: dict, mics: list[str], n: int, s: dict = SETTINGS):
    """The teacher's frames, each mic's bleed, excess and child frames, from per-frame figures on ONE clock."""
    teacher = np.zeros(n, dtype=bool)
    bleed: dict[str, float] = {}
    # where each mic has sound of its own (a transmitter with no file there is zeros: see SETTINGS dead_db)
    live = {m: db[m] > s["dead_db"] for m in mics}
    if "teacher" in db and mics:
        lap = db["teacher"]
        # the wearer: the lapel clearly louder than EVERY mic (a child is never louder on the lapel than at their own mic)
        top_mic = np.max(np.vstack([db[m] for m in mics]), axis=0)
        own = vad["teacher"] & (lap - top_mic >= s["wearer_db"]) & (margin["teacher"] >= s["teacher_margin_db"])
        measured = {}
        for m in mics:
            # only the wearer's frames this mic has sound in: a mic with no file there hears nothing, which is not
            # the room putting the teacher 100 dB down
            sel = own & live[m]
            if sel.sum() >= s["bleed_min_frames"]:
                loud = sel & (lap >= np.percentile(lap[sel], 50))  # the louder half of the wearer's frames
                measured[m] = float(np.median(lap[loud] - db[m][loud]))
        if measured:
            # a mic with too few such frames (its files cover little of the teacher's talk) takes the other mics'
            # middle figure: the transmitters are the same model, among the same children
            mid = float(np.median(list(measured.values())))
            bleed = {m: measured.get(m, mid) for m in mics}
            # the teacher is talking when the lapel says speech and at least one mic WITH SOUND hears it at about the
            # teacher's usual bleed: a child near one mic raises that mic, not the far ones, so overlap stays teacher
            # speech. Where no mic has sound, nothing contradicts the lapel.
            near = np.max(np.vstack([np.where(live[m], lap - db[m] - bleed[m], -np.inf) for m in mics]), axis=0)
            none_live = ~np.any(np.vstack([live[m] for m in mics]), axis=0)
            teacher = smooth(vad["teacher"] & (margin["teacher"] >= s["teacher_margin_db"])
                             & ((near >= -s["bleed_slack_db"]) | none_live), s["smooth_frames"])

    excess, child = {}, {}
    for m in mics:
        if bleed:
            # how far the mic is above what the teacher's voice (bleed) alone would put there; while the lapel hears
            # no speech the teacher explains nothing and the excess is the mic's margin
            expected = np.where(teacher, db["teacher"] - bleed[m], -200.0)
            ex = db[m] - np.maximum(db[m] - margin[m], expected)  # over the louder of: its floor, the teacher's bleed
        else:
            ex = margin[m]
        excess[m] = ex
        child[m] = smooth(vad[m] & (ex >= s["excess_db"]), s["smooth_frames"])
    return teacher, bleed, excess, child


def teacher_reference(act: dict, s: dict = SETTINGS) -> dict:
    """Can this lesson's "teacher" track tell the teacher's voice from the children's? Numbers and a reason only:
      {"ok": bool, "reason": None | "no_track" | "silent" | "not_measured" | "little_speech",
       "sound_share": share of the lesson the track has sound in, "teacher_s": seconds of teacher speech found,
       "wearer_share": of the track's own strong speech, the share where it is wearer_db louder than every mic
                       with sound (about 1 on a lapel that is worn and loud; 0.32 on 7 Dec 2026, when the lapel was
                       quieter than the children's mics: a figure for the reader, it decides nothing here)}
    no_track       no "teacher" track in the lesson;
    silent         the track has sound for under ref_min_sound_share of the lesson (zeros: nothing was sent);
    not_measured   its wearer was never clearly louder there than at the children's mics, so no bleed could be
                   measured and nothing is called teacher speech;
    little_speech  teacher speech was found for under ref_min_teacher_share of the lesson: a teacher who wears the
                   mic talks for more than that in any lesson, so the track is not on the teacher (or hardly works).
    The rest of activity() is unchanged by this: it reports, it does not decide."""
    db, n = act["db"], act["n"]
    if "teacher" not in db:
        return {"ok": False, "reason": "no_track", "sound_share": 0.0, "teacher_s": 0.0, "wearer_share": None}
    sound = float(np.mean(db["teacher"] > s["dead_db"])) if n else 0.0
    teacher_s = float(np.count_nonzero(act["teacher"])) * FRAME_S
    strong = act["vad"]["teacher"] & (act["margin"]["teacher"] >= s["teacher_margin_db"])
    mics = [m for m in MICS if m in db]
    wearer_share = None
    if mics and strong.any():
        top = np.max(np.vstack([np.where(db[m] > s["dead_db"], db[m], -np.inf) for m in mics]), axis=0)
        heard = strong & np.isfinite(top)
        if heard.any():
            wearer_share = round(float(np.mean((db["teacher"] - top)[heard] >= s["wearer_db"])), 3)
    reason = None
    if sound < s["ref_min_sound_share"]:
        reason = "silent"
    elif not act.get("bleed"):
        reason = "not_measured"
    elif n and teacher_s < s["ref_min_teacher_share"] * n * FRAME_S:
        reason = "little_speech"
    return {"ok": reason is None, "reason": reason, "sound_share": round(sound, 3), "teacher_s": round(teacher_s, 1),
            "wearer_share": wearer_share}


def runs(mask: np.ndarray, merge_gap: int = 0, min_len: int = 1) -> list[tuple[int, int]]:
    """[(start frame, end frame)) of True runs, gaps of at most merge_gap frames joined."""
    if len(mask) == 0:
        return []
    d = np.diff(np.concatenate([[0], mask.astype(np.int8), [0]]))
    st, en = np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]
    out = []
    for a, b in zip(st, en):
        if out and a - out[-1][1] <= merge_gap:
            out[-1] = (out[-1][0], b)
        else:
            out.append((a, b))
    return [(a, b) for a, b in out if b - a >= min_len]


def child_segments(act: dict, s: dict = SETTINGS) -> list[dict]:
    """Stretches of child speech: [{"a", "e" (s), "top": loudest mic, "overlap": teacher talking for >= 30 % of it,
    "excess": {mic: dB}, "margin": {mic: dB}} (90th percentile over the stretch's speech frames)]. A stretch is split where the loudest mic changes for longer
    than switch_s (two children at different mics answering each other) and at max_seg_s."""
    mics = sorted(act["child"])
    if not mics:
        return []
    n = act["n"]
    anym = np.zeros(n, dtype=bool)
    for m in mics:
        anym |= act["child"][m]
    ex = np.vstack([np.where(act["child"][m], act["excess"][m], -200.0) for m in mics])
    top = np.argmax(ex, axis=0)
    from scipy.ndimage import median_filter
    sw = max(1, int(round(s["switch_s"] / FRAME_S)))
    top = median_filter(top, size=2 * sw + 1, mode="nearest")
    out = []
    gap = int(round(s["merge_gap_s"] / FRAME_S))
    for a, b in runs(anym, gap, 1):
        cuts = [a] + [i for i in range(a + 1, b) if top[i] != top[i - 1]] + [b]
        mx = int(round(s["max_seg_s"] / FRAME_S))
        pieces = []
        for x, y in zip(cuts, cuts[1:]):
            for z in range(x, y, mx):
                pieces.append((z, min(y, z + mx)))
        for x, y in pieces:
            if (y - x) * FRAME_S < s["min_seg_s"]:
                continue
            on = np.zeros(y - x, dtype=bool)
            for m in mics:
                on |= act["child"][m][x:y]
            seg = {"a": round(x * FRAME_S, 3), "e": round(y * FRAME_S, 3), "top": mics[int(np.bincount(top[x:y]).argmax())],
                   "overlap": bool(act["teacher"][x:y].mean() >= 0.3),
                   # the voice's peaks (90th percentile), not the gaps between syllables at each mic's floor
                   "excess": {m: round(float(np.percentile(act["excess"][m][x:y][on], 90)) if on.any() else -99.0, 1)
                              for m in mics},
                   "margin": {m: round(float(np.percentile(act["margin"][m][x:y][on], 90)) if on.any() else -99.0, 1)
                              for m in mics}}
            out.append(seg)
    return out


def teacher_segments(act: dict, s: dict = SETTINGS) -> list[tuple[float, float]]:
    gap = int(round(s["merge_gap_s"] / FRAME_S))
    return [(round(a * FRAME_S, 3), round(b * FRAME_S, 3)) for a, b in runs(act["teacher"], gap, int(s["min_seg_s"] / FRAME_S))]


def seconds(mask: np.ndarray) -> float:
    return round(float(mask.sum()) * FRAME_S, 1)


# ------------------------------------------------------------------ bench
def bench(minutes: float = 120.0, n_tracks: int = 6, use_silero: bool = True) -> dict:
    """Time activity() + child_segments() on n_tracks (teacher, room, mic1..mic4) synthetic tracks of `minutes` (noise with speech-like bursts).
    Prints the numbers; never touches real audio."""
    rng = np.random.default_rng(0)
    n = int(minutes * 60 * SR)
    t0 = time.time()
    names = (["teacher", "room"] + list(MICS))[:n_tracks]
    tracks = {}
    env = (np.sin(np.arange(n) / SR * 2 * np.pi * 0.2) > 0).astype(np.float32)
    for i, nm in enumerate(names):
        tracks[nm] = (0.003 * rng.standard_normal(n) + 0.05 * env * rng.standard_normal(n) * (0.3 + 0.1 * i)).astype(np.float32)
    t_gen = time.time() - t0
    t1 = time.time()
    act = activity(tracks, use_silero)
    t_act = time.time() - t1
    t2 = time.time()
    segs = child_segments(act)
    t_seg = time.time() - t2
    r = {"minutes": minutes, "tracks": len(tracks), "vad_engine": act["vad_engine"], "activity_s": round(t_act, 1),
         "segments_s": round(t_seg, 1), "segments": len(segs), "synth_s": round(t_gen, 1), "cpus": os.cpu_count(),
         "realtime_factor": round((t_act + t_seg) / (minutes * 60), 4),
         "note": "the tracks are noise: Silero rightly finds no speech, so 0 segments is expected; the time is the "
                 "cost of levels + Silero over every frame, which does not depend on what is said"}
    return r


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "bench":
        mins = float(sys.argv[2]) if len(sys.argv) > 2 else 120.0
        for k, v in bench(mins, 6, "--no-silero" not in sys.argv).items():
            print(f"{k}: {v}")
    else:
        print(__doc__)
