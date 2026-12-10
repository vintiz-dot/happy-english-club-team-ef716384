"""Put each Lark transmitter's track on the lesson's timeline (owner, 28 Nov 2026; pure numpy/scipy).

The four Hollyland LARK MAX 2 transmitters record on their own clocks: their files start whenever each was switched
on and their crystals run a little fast or slow (tens of ppm: about 0.1-0.4 s over a 2-hour lesson). The room (S500)
and teacher (GCK lapel) tracks share the recorder's clock, so the ROOM track is the reference and every mic track is
mapped onto it with

    mic_time = offset_s + (1 + drift_ppm * 1e-6) * room_time

found in three steps:
  1. a first guess: the transmitter's own start time / timecode when the import gives one, else the cross-correlation
     of the two tracks' loudness envelopes over the whole lesson (the room mic hears everything the transmitters
     hear, so this needs nothing from the teacher: no claps, no starting the transmitters at a set moment);
  2. GCC-PHAT (speech band, 200-4000 Hz) on many 20-second windows of shared sound around that guess: the teacher's
     voice reaches every mic, so most windows find the true lag;
  3. a robust straight-line fit (RANSAC) of those lags: offset + drift, the residual in ms, and the windows it kept.

A track whose fit is bad is REJECTED with a short reason code (the report's settings carry it) and left out of the
lesson: a mic on the wrong time would put a child's words on the wrong line. Sound travels about 3 ms a metre, so a
residual of a few ms is the room, not an error: attribution works on 100 ms frames.

Claps (owner, 5 Dec 2026): teachers no longer clap. In every real Lark lesson up to 1 Dec 2026 no clap triple was ever
matched between room and mic (matched_triples 0 on all 19 mic tracks) and every track lined up from the loudness
envelope, so the clap step cost the teacher time and gave nothing. A class's own clapping (games, "swap at the clap")
could match by chance and then either seed a wrong guess or reject a good fit as claps_off_the_line, so the clap
search is OFF by default (SETTINGS["use_claps"]); it is kept, switched on, for replaying an older lesson by hand.
"""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field, replace

import numpy as np

SETTINGS = {
    "win_s": 20.0,            # GCC-PHAT window
    "hop_s": 45.0,            # one window every this many seconds of the reference
    "margin_s": 1.5,          # search +- this around the predicted lag (covers 200 ppm over 2 h)
    "band_hz": (200.0, 4000.0),
    "min_psr": 5.0,           # a window counts only when its correlation peak stands this far above the rest
    "inlier_ms": 6.0,         # RANSAC: a window within this of the line agrees (2 m of room is 6 ms)
    "min_inliers": 5,
    "min_inlier_frac": 0.35,
    "max_residual_ms": 12.0,  # rms of the kept windows around the line; worse = rejected
    "max_drift_ppm": 300.0,   # crystals are tens of ppm; more is a wrong fit
    "use_claps": False,       # look for the teacher's three claps (off since 5 Dec 2026: see the module notes)
    "clap_check_ms": 25.0,    # the end claps must sit this close to the fitted line (only when use_claps)
    "ransac_iters": 400,
    # Piecewise fit, tried only when no straight line fits (owner's pilot, 28 Nov 2026): the ROOM track is the
    # browser's, and a browser can drop a little audio under load. That lesson's lag sat flat for 30 min, crept
    # 0.8 s over the next 23 and sat flat again, the same shape on all four mics, so every mic was rejected as
    # windows_disagree although nearly every window agreed with its neighbours. A window is kept when it is
    # within pw_tol_ms of the median of its pw_neigh neighbours each side; the kept windows are the map's knots.
    "pw_neigh": 3,
    "pw_tol_ms": 15.0,
    "pw_min_frac": 0.6,       # at least this share of the strong windows must be kept
    "pw_max_rate_ppm": 3000.0,  # the lag may change at most this fast between knots (0.18 s a minute)
    # Loose piecewise, tried only when the strict one fails (Sun Class, 29 Nov 2026): that laptop's room clock
    # wandered +-70 ms from one 45-second window to the next, every window a strong match (psr 7-18), so the 15 ms
    # rule rejected 13 good files out of 21. Attribution works on 100 ms frames; a wrong file's windows scatter over
    # the whole +-1.5 s search and never agree with their neighbours within 60 ms.
    "pw_loose_tol_ms": 60.0,
    "pw_loose_max_residual_ms": 40.0,
}


@dataclass
class Fit:
    track: str
    ok: bool
    offset_s: float | None = None
    drift_ppm: float | None = None
    residual_ms: float | None = None
    windows: int = 0
    inliers: int = 0
    method: str = ""
    reason: str | None = None
    claps: dict = field(default_factory=dict)
    # Piecewise fits only: [(room time, lag)] in room-time order; mic_time = t + lag(t), held flat past the ends.
    knots: list | None = None
    # Per-file fits only (align_files): [(room start s, room end s, file offset in the track s, the file's Fit)].
    # mic_time is NaN outside every piece: no audio of this transmitter belongs there.
    pieces: list | None = None
    # Per-file fits only: one line per file of the transmitter (name, ok, reason, room span), for the report.
    files: list | None = None
    # Set when only the loose piecewise rule fitted (a wandering room clock): the neighbour tolerance it needed.
    tolerance_ms: float | None = None

    def mic_time(self, t):
        t = np.asarray(t, dtype=np.float64)
        if self.pieces:
            flat = np.atleast_1d(t)
            out = np.full(flat.shape, np.nan)
            for a, b, off, f in self.pieces:
                m = (flat >= a) & (flat < b)
                if m.any():
                    out[m] = off + f.mic_time(flat[m])
            return out.reshape(t.shape) if t.shape else out[0]
        if self.knots:
            kt = np.array([k[0] for k in self.knots])
            kl = np.array([k[1] for k in self.knots])
            return t + np.interp(t, kt, kl)
        return self.offset_s + (1.0 + self.drift_ppm * 1e-6) * t

    def summary(self) -> dict:
        d = asdict(self)
        d["knots"] = len(self.knots) if self.knots else 0  # the report keeps the count, not the map
        d["pieces"] = len(self.pieces) if self.pieces else 0
        if not self.files:
            d.pop("files", None)
        for k in ("offset_s",):
            if d[k] is not None:
                d[k] = round(d[k], 4)
        for k in ("drift_ppm", "residual_ms"):
            if d[k] is not None:
                d[k] = round(d[k], 2)
        return d


# ------------------------------------------------------------------ claps
def _frame_db(x: np.ndarray, sr: int, frame_s: float, lo_hz: float | None = None) -> np.ndarray:
    if lo_hz:
        from scipy.signal import butter, sosfilt
        x = sosfilt(butter(4, lo_hz, "highpass", fs=sr, output="sos"), x)
    n = int(sr * frame_s)
    k = len(x) // n
    if k == 0:
        return np.zeros(0)
    e = np.mean(np.square(x[: k * n].reshape(k, n), dtype=np.float64), axis=1)
    return 10 * np.log10(e + 1e-12)


def _spikes(db: np.ndarray, frame_s: float, above_db: float) -> np.ndarray:
    """Per frame: a peak standing above_db over the loud sound of the 30 s before (90th percentile of 50 ms maxima),
    risen 8 dB within 40 ms and fallen 15 dB 40 ms later."""
    from scipy.ndimage import percentile_filter
    n = len(db)
    per = int(0.05 / frame_s)
    nb = n // per
    out = np.zeros(n, dtype=bool)
    if nb < 4:
        return out
    blk = db[: nb * per].reshape(nb, per).max(axis=1)
    hist = 600  # 30 s of blocks
    ref = percentile_filter(blk, 90, size=hist, mode="nearest")  # centred: ref[j] covers blocks j-300..j+299
    q = int(0.04 / frame_s)  # 40 ms
    i = np.arange(max(per * 2, q + 2), nb * per - q - 3)
    if len(i) == 0:
        return out
    is_peak = (db[i] >= db[i - 1]) & (db[i] > db[i + 1])
    loud = db[i] - ref[np.maximum(i // per - hist // 2 - 1, hist // 2)] >= above_db  # the 30 s before (or the first 30)
    later = np.maximum(np.maximum(db[i + q], db[i + q + 1]), db[i + q + 2])
    before = np.maximum(db[i - q], db[i - q - 1])
    short = (db[i] - later >= 15.0) & (db[i] - before >= 8.0)  # (before: a clap over speech still stands out)
    out[i[is_peak & loud & short]] = True
    return out


def find_claps(x: np.ndarray, sr: int, above_db: float = 12.0, frame_s: float = 0.005) -> list[float]:
    """Times (s) of claps: a spike (see _spikes) in the HIGH band (above 2 kHz) with a spike in the LOW band
    (500-1500 Hz) within 10 ms. A clap is broadband and over in 40 ms; a syllable is narrower (a vowel is low, an "s"
    is high), lasts 100 ms or more, and is not 12 dB louder than the half-minute of speech around it. Only spikes within
    10 dB of the loudest are kept (the claps are the loudest sounds of the lesson). A stray loud
    broadband spike (a dropped book) is fine: only three in a row with matching gaps on both tracks are used."""
    x = np.asarray(x, dtype=np.float64)
    hi = _frame_db(x, sr, frame_s, lo_hz=2000.0)
    if len(hi) < 500:
        return []
    from scipy.signal import butter, sosfilt
    lo = _frame_db(sosfilt(butter(4, (500.0, 1500.0), "bandpass", fs=sr, output="sos"), x), sr, frame_s)
    sh, sl = _spikes(hi, frame_s, above_db), _spikes(lo, frame_s, above_db / 2)  # speech is loudest low: 6 dB there
    near = np.convolve(sl.astype(np.int8), np.ones(5, dtype=np.int8), mode="same") > 0  # within 10 ms
    out, peaks = [], []
    for k in np.nonzero(sh & near)[0]:
        t = k * frame_s
        if out and t - out[-1] <= 0.15:
            if hi[k] > peaks[-1]:  # two spikes within 150 ms: the louder one is the clap
                out[-1], peaks[-1] = t, hi[k]
            continue
        out.append(t)
        peaks.append(hi[k])
    if not out:
        return out
    # the teacher's claps are the loudest spikes of the lesson: weaker ones (a syllable, a pencil) are left out
    top = max(peaks)
    return [t for t, p in zip(out, peaks) if p >= top - 10.0]


def clap_triples(times: list[float], lo: float = 0.2, hi: float = 1.6) -> list[tuple[float, float, float]]:
    """Runs of three claps with gaps between lo and hi seconds."""
    out, i = [], 0
    while i + 2 < len(times):
        a, b, c = times[i], times[i + 1], times[i + 2]
        if lo <= b - a <= hi and lo <= c - b <= hi:
            out.append((a, b, c))
            i += 3
        else:
            i += 1
    return out


def _match_triples(ref_tr, mic_tr, tol_s: float = 0.08, max_drift_ppm: float = 300.0):
    """The same claps heard on both tracks: [(ref triple, mic triple)]. Triples with the same gaps may pair wrongly
    (the start claps of one with the end claps of the other), so of every pairing whose gaps agree, the largest set
    that agrees on ONE lag (within what a crystal can drift between them) is kept."""
    cands = []
    for r in ref_tr:
        gr = np.diff(r)
        for m in mic_tr:
            if np.all(np.abs(np.diff(m) - gr) <= tol_s):
                cands.append((r, m, float(np.mean(np.array(m) - np.array(r)))))
    best = []
    for r0, _, lag in cands:
        keep = []
        for r, m, l2 in cands:
            # the same lag, give or take 20 ms of room and what a crystal can drift between the two moments
            if abs(l2 - lag) <= 0.02 + max_drift_ppm * 1e-6 * abs(r[0] - r0[0])                     and all(r is not k[0] and m is not k[1] for k in keep):
                keep.append((r, m))
        if len(keep) > len(best):
            best = keep
    return sorted(best, key=lambda p: p[0][0])


# ------------------------------------------------------------------ correlation
def _band_mask(n: int, sr: int, band) -> np.ndarray:
    f = np.fft.rfftfreq(n, 1.0 / sr)
    return (f >= band[0]) & (f <= band[1])


def gcc_phat(ref: np.ndarray, sig: np.ndarray, sr: int, band=(200.0, 4000.0)) -> tuple[float, float]:
    """Where ref's content sits inside sig: (shift in seconds, peak-to-sidelobe ratio). sig is the longer segment;
    a shift k means sig[k + j] matches ref[j]. Speech band only, phase transform, parabolic sub-sample peak."""
    n = 1 << int(np.ceil(np.log2(len(ref) + len(sig))))
    R = np.fft.rfft(ref, n)
    S = np.fft.rfft(sig, n)
    X = S * np.conj(R)
    X /= np.abs(X) + 1e-12
    X[~_band_mask(n, sr, band)] = 0
    cc = np.fft.irfft(X, n)[: len(sig) - len(ref) + 1]
    if len(cc) < 3:
        return 0.0, 0.0
    k = int(np.argmax(cc))
    peak = cc[k]
    mask = np.ones(len(cc), dtype=bool)
    mask[max(0, k - int(0.002 * sr)): k + int(0.002 * sr) + 1] = False
    rest = cc[mask]
    psr = float((peak - rest.mean()) / (rest.std() + 1e-12)) if len(rest) > 10 else 0.0
    frac = 0.0
    if 0 < k < len(cc) - 1:
        a, b, c = cc[k - 1], cc[k], cc[k + 1]
        den = a - 2 * b + c
        frac = 0.5 * (a - c) / den if den else 0.0
    return (k + frac) / sr, psr


def envelope_lag(ref: np.ndarray, sig: np.ndarray, sr: int, frame_s: float = 0.01) -> tuple[float, float]:
    """Coarse lag (mic_time - room_time, s) from loudness envelopes over the whole tracks, and a peak score."""
    a = _frame_db(np.asarray(ref, dtype=np.float64), sr, frame_s, lo_hz=150.0)
    b = _frame_db(np.asarray(sig, dtype=np.float64), sr, frame_s, lo_hz=150.0)
    if len(a) < 100 or len(b) < 100:
        return 0.0, 0.0
    a = np.maximum(a, np.percentile(a, 20))
    b = np.maximum(b, np.percentile(b, 20))
    a = (a - a.mean()) / (a.std() + 1e-9)
    b = (b - b.mean()) / (b.std() + 1e-9)
    n = 1 << int(np.ceil(np.log2(len(a) + len(b))))
    cc = np.fft.irfft(np.fft.rfft(b, n) * np.conj(np.fft.rfft(a, n)), n)
    # lags 0..len(b)-1 (mic later) and -(len(a)-1)..-1 (mic earlier, wrapped)
    lags = np.concatenate([np.arange(0, len(b)), np.arange(-(len(a) - 1), 0)])
    vals = np.concatenate([cc[: len(b)], cc[n - (len(a) - 1):]])
    k = int(np.argmax(vals))
    score = float((vals[k] - vals.mean()) / (vals.std() + 1e-9))
    return float(lags[k] * frame_s), score


def window_lags(ref: np.ndarray, sig: np.ndarray, sr: int, guess, s: dict = SETTINGS,
                should_stop=None) -> list[tuple[float, float, float]]:
    """[(room time of the window's middle, lag, psr)] with the lag searched +- margin around guess(t).
    should_stop is asked before every window (the STOP file, a class switched off): InterruptedError."""
    W, M = int(s["win_s"] * sr), int(s["margin_s"] * sr)
    hop = int(s["hop_s"] * sr)
    out = []
    for a in range(0, max(0, len(ref) - W) + 1, hop):
        if should_stop is not None and should_stop():
            raise InterruptedError("stopped")
        r = ref[a: a + W]
        if np.sqrt(np.mean(np.square(r, dtype=np.float64))) < 1e-5:
            continue
        t = a / sr
        g = guess(t + s["win_s"] / 2)
        lo = int(round((t + g) * sr)) - M
        hi = lo + W + 2 * M
        if lo < 0 or hi > len(sig):
            continue
        seg = sig[lo:hi]
        if np.sqrt(np.mean(np.square(seg, dtype=np.float64))) < 1e-6:
            continue
        shift, psr = gcc_phat(r, seg, sr, s["band_hz"])
        out.append((t + s["win_s"] / 2, lo / sr + shift - t, psr))
    return out


def ransac_line(t: np.ndarray, y: np.ndarray, tol: float, iters: int = 400, seed: int = 0):
    """y = a + b t, robust: the pair of points whose line keeps the most others within tol, refit by least squares
    on those. Returns (a, b, inlier mask) or None."""
    n = len(t)
    if n < 2:
        return None
    rng = np.random.default_rng(seed)
    best = None
    for _ in range(min(iters, n * (n - 1) // 2 * 2)):
        i, j = rng.choice(n, 2, replace=False)
        if t[i] == t[j]:
            continue
        b = (y[j] - y[i]) / (t[j] - t[i])
        a = y[i] - b * t[i]
        m = np.abs(y - (a + b * t)) <= tol
        if best is None or m.sum() > best.sum():
            best = m
    if best is None or best.sum() < 2:
        return None
    for _ in range(3):  # refit on the inliers, then look again
        A = np.vstack([np.ones(best.sum()), t[best]]).T
        a, b = np.linalg.lstsq(A, y[best], rcond=None)[0]
        nm = np.abs(y - (a + b * t)) <= tol
        if nm.sum() < 2:
            break
        best = nm
    return float(a), float(b), best


# ------------------------------------------------------------------ one track
def align_track(name: str, ref: np.ndarray, sig: np.ndarray, sr: int, meta_offset_s: float | None = None,
                s: dict = SETTINGS, should_stop=None, first_guesses: list | None = None,
                own_guesses: bool = True) -> Fit:
    """Fit one mic track (sig) to the room track (ref), both mono at sr. meta_offset_s: the import's first guess of
    mic_time - room_time (from the transmitter's start time or timecode), when it has one. first_guesses:
    [(name, guess(t))] tried before anything else (align_files passes the whole transmitter's fit); own_guesses=False
    tries only those (a cheap retry with shifted guesses)."""
    if len(sig) < s["win_s"] * sr * 2:
        return Fit(name, False, reason="track_too_short")
    claps, anchors = {}, []
    if s.get("use_claps"):
        rc, mc = find_claps(ref, sr), find_claps(sig, sr)
        pairs = _match_triples(clap_triples(rc), clap_triples(mc))
        anchors = [(float(np.mean(r)), float(np.mean(np.array(m) - np.array(r)))) for r, m in pairs]
        claps = {"room": len(rc), "mic": len(mc), "matched_triples": len(pairs)}

    method, guesses = "", list(first_guesses or [])
    if not own_guesses:
        meta_offset_s, anchors = None, []
    if meta_offset_s is not None:
        guesses.append(("timecode", lambda t, g=float(meta_offset_s): g))
    if anchors:
        a0 = anchors[0][1]
        if len(anchors) >= 2 and anchors[-1][0] > anchors[0][0] + 60:
            (t1, l1), (t2, l2) = anchors[0], anchors[-1]
            sl = (l2 - l1) / (t2 - t1)
            guesses.append(("claps", lambda t, t1=t1, l1=l1, sl=sl: l1 + sl * (t - t1)))
        else:
            guesses.append(("claps", lambda t, g=a0: g))
    if own_guesses:
        lag, score = envelope_lag(ref, sig, sr)
        if score > 4.0:
            guesses.append(("envelope", lambda t, g=lag: g))
    if not guesses:
        return Fit(name, False, reason="no_first_guess", claps=claps)

    best: Fit | None = None
    for gname, g in guesses:
        pts = [p for p in window_lags(ref, sig, sr, g, s, should_stop) if p[2] >= s["min_psr"]]
        fit = _fit(name, pts, s)
        fit.method, fit.claps = gname + (("+gcc-loose" if fit.tolerance_ms else "+gcc-piecewise") if fit.knots else "+gcc"), claps
        if fit.ok and anchors:
            fit = _check_claps(fit, anchors, s)
        if fit.ok:
            return fit
        if best is None or fit.inliers > best.inliers:
            best = fit
    return best


def _fit(name: str, pts, s: dict) -> Fit:
    if len(pts) < s["min_inliers"]:
        return Fit(name, False, windows=len(pts), reason="too_few_shared_windows")
    t = np.array([p[0] for p in pts])
    y = np.array([p[1] for p in pts])
    r = ransac_line(t, y, s["inlier_ms"] / 1000.0, s["ransac_iters"])
    if r is None:
        return Fit(name, False, windows=len(pts), reason="no_line")
    a, b, m = r
    res = y[m] - (a + b * t[m])
    rms = float(np.sqrt(np.mean(res ** 2)) * 1000.0)
    drift = b * 1e6
    f = Fit(name, True, offset_s=a, drift_ppm=drift, residual_ms=rms, windows=len(pts), inliers=int(m.sum()))
    if m.sum() < s["min_inliers"] or m.sum() < s["min_inlier_frac"] * len(pts):
        f.ok, f.reason = False, "windows_disagree"
    elif rms > s["max_residual_ms"]:
        f.ok, f.reason = False, "residual_too_large"
    elif abs(drift) > s["max_drift_ppm"]:
        f.ok, f.reason = False, "drift_implausible"
    # A straight line may pass on as few as min_inlier_frac of the windows: when the lag stepped mid-lesson it then
    # fits one side and maps the other wrongly. So whenever it leaves windows out, the piecewise map is tried too,
    # and wins when it keeps clearly more of them (a true straight line keeps them all, and so stays).
    if (not f.ok and f.reason in ("windows_disagree", "residual_too_large")) or (f.ok and f.inliers < len(pts)):
        pw = _piecewise(name, pts, s)
        if not pw.ok and not f.ok:
            # the strict rule failed: allow a clock that wanders, still requiring neighbours to agree
            pw = _piecewise(name, pts, dict(s, pw_tol_ms=s["pw_loose_tol_ms"],
                                            max_residual_ms=s["pw_loose_max_residual_ms"]))
            if pw.ok:
                pw.tolerance_ms = s["pw_loose_tol_ms"]
        if pw.ok and (not f.ok or pw.inliers >= f.inliers + max(2, int(0.15 * len(pts)))):
            return pw
    return f


def _rolling_median(y: np.ndarray, k: int, skip_self: bool) -> np.ndarray:
    out = np.empty(len(y))
    for i in range(len(y)):
        idx = [j for j in range(max(0, i - k), min(len(y), i + k + 1)) if not (skip_self and j == i)]
        out[i] = np.median(y[idx]) if idx else y[i]
    return out


def _piecewise(name: str, pts, s: dict) -> Fit:
    """A lag that changes along the lesson but smoothly: each window must agree with its neighbours (median of
    pw_neigh each side, itself left out) within pw_tol_ms; a lone window that disagrees is dropped. Rejected when
    too few are kept, when the kept ones scatter, or when the lag would have to change implausibly fast."""
    pts = sorted(pts)
    t = np.array([p[0] for p in pts])
    y = np.array([p[1] for p in pts])
    tol = s["pw_tol_ms"] / 1000.0
    keep = np.abs(y - _rolling_median(y, s["pw_neigh"], True)) <= tol
    f = Fit(name, False, windows=len(pts), inliers=int(keep.sum()), reason="windows_disagree")
    if keep.sum() < max(s["min_inliers"], s["pw_min_frac"] * len(pts)):
        return f
    kt, ky = t[keep], y[keep]
    smooth = _rolling_median(ky, 1, False)  # three-window median: a knot is never one window's own jitter
    rms = float(np.sqrt(np.mean((ky - smooth) ** 2)) * 1000.0)
    rates = np.abs(np.diff(smooth) / np.diff(kt)) * 1e6 if len(kt) > 1 else np.array([0.0])
    if rms > s["max_residual_ms"]:
        f.reason, f.residual_ms = "residual_too_large", rms
        return f
    if rates.max() > s["pw_max_rate_ppm"]:
        f.reason = "drift_implausible"
        return f
    knots = [(float(a), float(b)) for a, b in zip(kt, smooth)]
    span = kt[-1] - kt[0]
    drift = float((smooth[-1] - smooth[0]) / span * 1e6) if span > 0 else 0.0
    return Fit(name, True, offset_s=float(np.interp(0.0, kt, smooth)), drift_ppm=drift, residual_ms=rms,
               windows=len(pts), inliers=int(keep.sum()), knots=knots)


def _check_claps(fit: Fit, anchors, s: dict) -> Fit:
    """Every matched clap triple must sit on the line (the end claps prove the drift)."""
    off = [abs(l - float(fit.mic_time(t) - t)) * 1000.0 for t, l in anchors]
    fit.claps["worst_ms"] = round(max(off), 1)
    if max(off) > s["clap_check_ms"]:
        fit.ok, fit.reason = False, "claps_off_the_line"
    return fit


# ------------------------------------------------------------------ resample onto the timeline
def apply(sig: np.ndarray, sr: int, fit: Fit, n_out: int, block_s: float = 60.0) -> tuple[np.ndarray, np.ndarray]:
    """The mic track resampled onto room time 0..n_out/sr: (audio float32, covered bool per output sample's second).
    Linear interpolation in blocks (never the whole lesson's float64 index at once). Outside the mic's file: silence."""
    out = np.zeros(n_out, dtype=np.float32)
    secs = int(np.ceil(n_out / sr))
    cov = np.zeros(secs, dtype=bool)
    blk = int(block_s * sr)
    last = len(sig) - 1
    for a in range(0, n_out, blk):
        b = min(n_out, a + blk)
        pos = fit.mic_time(np.arange(a, b, dtype=np.float64) / sr) * sr
        # NaN where a per-file fit has no file (and outside the track): silence there, not covered.
        inside = np.isfinite(pos) & (pos >= 0) & (pos <= last)
        if not inside.any():
            continue
        p = pos[inside]
        i0 = np.minimum(np.floor(p).astype(np.int64), max(last - 1, 0))
        fr = (p - i0).astype(np.float32)
        i1 = np.minimum(i0 + 1, last)
        blockv = np.zeros(b - a, dtype=np.float32)
        blockv[inside] = sig[i0] * (1.0 - fr) + sig[i1] * fr
        out[a:b] = blockv
        idx = np.nonzero(inside)[0]
        cov[(a + idx) // sr] = True
    return out, cov


FILE_OVERLAP_S = 2.0  # two files may share this much room time (a crystal's drift); more and one of them is wrong
OUTSIDE_ROOM_S = 60.0  # a left-out file sharing less than this with the room recording has nothing to line up against


# ------------------------------------------------------------------ the same take, by the transmitter's own names
# A Lark transmitter cuts one recording into parts of one fixed length (30 min 0.15 s on the school's four) and names
# them date_time_serial_format_transmitter. The parts are sample-contiguous: on the files of 5-9 Dec 2026 that carry
# a timecode, part k+1 starts exactly one part length after part k (the timecode steps 1800.133 / 1800.167 s, its
# 30 fps grain, 1800.150 on average).
_LARK_NAME = re.compile(r"^(\d{8})_(\d{2})(\d{2})_(\d{3,6})_(.+)$")
PART_LEN_TOL_MS = 20.0   # two files this close in length were both cut by the transmitter, not stopped by hand
PART_MIN_S = 60.0


def lark_name(name) -> tuple | None:
    """(date, minute of the day, serial, the rest: format and transmitter) from a Lark file's own name, else None."""
    m = _LARK_NAME.match(str(name or "").strip())
    if not m:
        return None
    return m.group(1), int(m.group(2)) * 60 + int(m.group(3)), int(m.group(4)), m.group(5).lower()


def part_lengths(files) -> list:
    """The lengths (ms) the transmitters cut their recordings at in this lesson: every length of at least PART_MIN_S
    that two or more files share within PART_LEN_TOL_MS. `files`: file dicts of ANY of the lesson's transmitters
    (they all cut at the same length); a recording stopped by hand never has another file's length to 20 ms."""
    durs = []
    for f in files or []:
        try:
            d = float(f["duration_ms"])
        except (KeyError, TypeError, ValueError):
            continue
        if d >= PART_MIN_S * 1000.0:
            durs.append(d)
    durs.sort()
    return sorted({d for i, d in enumerate(durs)
                   if (i > 0 and d - durs[i - 1] <= PART_LEN_TOL_MS)
                   or (i + 1 < len(durs) and durs[i + 1] - d <= PART_LEN_TOL_MS)})


def continues(earlier: dict, later: dict, lengths) -> bool:
    """True when `later` is the next part of the recording `earlier` is a part of, by the transmitter's own names:
    the same day, format and transmitter, the next serial, `earlier` cut at a part length (so the transmitter ended
    it, not a person), `later` named one such length after it, and the two joined end to end in the track."""
    a, b = lark_name(earlier.get("name")), lark_name(later.get("name"))
    if a is None or b is None or a[0] != b[0] or a[3] != b[3] or b[2] != a[2] + 1:
        return False
    try:
        dur, off_a, off_b = float(earlier["duration_ms"]), float(earlier["offset_ms"]), float(later["offset_ms"])
    except (KeyError, TypeError, ValueError):
        return False
    if not any(abs(dur - x) <= PART_LEN_TOL_MS for x in lengths or ()):
        return False
    if abs(off_b - (off_a + dur)) > 1.0:
        return False
    return abs((b[1] - a[1]) - dur / 60000.0) <= 1.01  # the names carry minutes: 30 min later reads 30 or 31


def _shifted(fit: Fit, by_s: float) -> Fit:
    """`fit` (the whole track's) read as one file's own time: mic_time moved earlier by the file's place in the track."""
    if fit.knots:
        return replace(fit, offset_s=(fit.offset_s or 0.0) - by_s, knots=[(t, lag - by_s) for t, lag in fit.knots],
                       files=None, pieces=None)
    return replace(fit, offset_s=fit.offset_s - by_s, files=None, pieces=None)


def _one_file(name, ref, sig, sr, usable, meta_offset_s, s, should_stop, forced) -> Fit:
    """A track of one file: align_track on the whole track, as before; but a file the caller leaves out (a copy of
    another lesson's file, a file the teacher deleted) is never used, and a file the teacher said to use that does
    not line up has nothing to follow (no other file of the transmitter)."""
    f0 = usable[0] if usable else None
    nm = str((f0 or {}).get("name") or "file 1")[:80]
    if f0 is not None and f0.get("excluded"):
        line = {"file": nm, "ok": False, "reason": str(f0["excluded"])[:40], "room_from_s": None, "room_to_s": None}
        return Fit(name, False, reason=line["reason"], method="per-file", files=[line])
    fit = align_track(name, ref, sig, sr, meta_offset_s, s, should_stop)
    if not fit.ok and f0 is not None and str(f0.get("name")) in forced:
        fit.files = [{"file": nm, "ok": False, "reason": "no_lined_up_file_to_follow", "forced_reason": fit.reason,
                      "room_from_s": None, "room_to_s": None}]
    return fit


def align_files(name: str, ref: np.ndarray, sig: np.ndarray, sr: int, files: list[dict] | None,
                meta_offset_s: float | None = None, s: dict = SETTINGS, should_stop=None,
                forced: set | None = None, lengths=None) -> Fit:
    """One transmitter whose track is SEVERAL files joined end to end (owner, 30 Nov 2026): each file is lined up
    with the room on its own, so a wrong file picked with the right ones (another lesson, a stray recording) is
    left out and named, and the files after it keep their own times instead of being pushed later by its length.

    files: the track's `source.files` ([{name, offset_ms, duration_ms}], the import's layout). With fewer than two
    files this is align_track on the whole track, as before. A file that does not line up is dropped with its
    reason (a fraction-of-a-second stray file is "track_too_short"); two files claiming the same room time keep the
    better-fitting one. The transmitter is used when at least one file lines up; the report lists every file.
    A file carrying "excluded" (a copy of another lesson's file, a file the teacher deleted) is never used.

    forced: names of files the teacher said to use anyway (recorder_lark_file_decisions 'use', 30 Nov 2026). Such a
    file that does not line up is placed where it would sit if it simply followed the nearest file that did (no
    shift), as a real piece of the fit; its line says ok, forced_by_teacher and forced_reason (why it did not line
    up). It never pushes out a file that lined up on its own (then: overlaps_another_file); with no file lined up
    to follow it is left out as no_lined_up_file_to_follow.

    THE SAME TAKE (10 Dec 2026): a file that does not line up but is, by the transmitter's own names, the part just
    before or after a part that did (continues()), is placed where that part puts it, with no question to the
    teacher: its line says ok, same_take and left_out_reason (why it did not line up alone). Why: SKY 1, 8 Dec 2026.
    The laptop's ROOM track stalled again and again in the first 32 minutes (silence filled in, the teacher's mic
    lost), so the first 30-minute file of all four transmitters was windows_disagree and 17 to 33 minutes of every
    child's mic waited for a "Use it anyway" nobody pressed. The transmitters' own clocks were never in doubt.
    lengths: part_lengths() over the lesson's files (multimic passes every transmitter's); None = this track's."""
    forced = {str(x) for x in (forced or ())}
    usable = [f for f in (files or []) if isinstance(f, dict) and f.get("offset_ms") is not None and f.get("duration_ms")]
    if len(usable) < 2:
        return _one_file(name, ref, sig, sr, usable, meta_offset_s, s, should_stop, forced)
    room_s = len(ref) / sr
    grid = np.arange(0.0, room_s, 1.0)
    # 30 Nov 2026, Sun Class: a 30-minute file on its own rarely finds its first rough match (the loudness pattern of
    # half an hour is not unique in a lesson), so 13 of 21 good files failed. The WHOLE transmitter's fit is the
    # first guess for every file; a file that still fails is tried from each file that lined up, shifted by the
    # length of every other file (one stray file pushes the files after it along by exactly its own length).
    whole = align_track(name, ref, sig, sr, meta_offset_s, s, should_stop)

    def lag_from(fit: Fit, src_off: float, dst_off: float):
        # the file's own time minus room time, if the file sits where `fit` (a file at src_off) says the track runs
        return lambda t: float(np.asarray(fit.mic_time(t))) + src_off - dst_off - t

    order = sorted(usable, key=lambda f: float(f["offset_ms"]))
    specs = []
    for i, f in enumerate(order):
        off = float(f["offset_ms"]) / 1000.0
        dur = float(f["duration_ms"]) / 1000.0
        a, b = int(round(off * sr)), min(len(sig), int(round((off + dur) * sr)))
        line = {"file": str(f.get("name") or f"file {i + 1}")[:80], "ok": False, "reason": None, "room_from_s": None,
                "room_to_s": None}
        # a short file gets windows closer together, so a 2-minute last file still has enough to agree
        specs.append({"i": i, "off": off, "dur": dur, "a": a, "b": b, "line": line, "fit": None, "file": f,
                      "forced": f.get("name") is not None and str(f.get("name")) in forced,
                      "s": dict(s, hop_s=min(s["hop_s"], max(10.0, dur / 8.0)))})

    def place(sp, fit) -> bool:
        if not fit.ok:
            sp["line"]["reason"] = fit.reason
            # how close it came (counts only): strong windows found, and how many of them agreed on one lag
            if fit.windows:
                sp["line"]["windows"], sp["line"]["agreeing"] = int(fit.windows), int(fit.inliers)
            return False
        mt = fit.mic_time(grid)
        inside = (mt >= 0) & (mt <= sp["dur"])
        if not inside.any():
            sp["line"]["reason"] = "outside_the_lesson"
            return False
        sp.update(fit=fit, ra=float(grid[inside].min()), rb=float(grid[inside].max()) + 1.0)
        return True

    for sp, f in zip(specs, order):
        if f.get("excluded"):  # the caller knows it is not this lesson's (a copy of another lesson's file)
            sp["line"]["reason"] = str(f["excluded"])[:40]
            sp["excluded"] = True
    for sp in specs:  # pass 1: the whole transmitter's fit, then the file's own guesses
        if sp.get("excluded"):
            continue
        if sp["b"] - sp["a"] <= 0:
            sp["line"]["reason"] = "not_in_track"
            continue
        first = [("whole", lag_from(whole, 0.0, sp["off"]))] if whole.ok else []
        g = None if meta_offset_s is None else float(meta_offset_s) - sp["off"]
        place(sp, align_track(f"{name}:{sp['i'] + 1}", ref, sig[sp["a"]:sp["b"]], sr, g, sp["s"], should_stop,
                              first_guesses=first))
    for sp in specs:  # pass 2: from every file that lined up, and shifted by every other file's length
        if sp.get("excluded") or sp["fit"] is not None or sp["line"]["reason"] in ("track_too_short", "not_in_track"):
            continue
        bases = ([("whole", whole, 0.0)] if whole.ok else []) + \
                [(f"file{o['i'] + 1}", o["fit"], o["off"]) for o in specs if o["fit"] is not None]
        shifts = [0.0] + sorted({x for o in specs if o is not sp for x in (o["dur"], -o["dur"])})
        tried, cands = set(), []
        mid = room_s / 2.0
        for bname, bfit, boff in bases:
            base = lag_from(bfit, boff, sp["off"])
            for sh in shifts:
                key = round(base(mid) + sh, 1)
                if key in tried:
                    continue
                tried.add(key)
                cands.append((f"{bname}{sh:+.0f}s", lambda t, base=base, sh=sh: base(t) + sh))
        if cands:
            before = sp["line"]["reason"]
            first_try = {k: sp["line"].get(k) for k in ("windows", "agreeing")}
            if not place(sp, align_track(f"{name}:{sp['i'] + 1}", ref, sig[sp["a"]:sp["b"]], sr, None, sp["s"],
                                         should_stop, first_guesses=cands, own_guesses=False)):
                sp["line"]["reason"] = before  # the file's own first failure says more than the last retry's
                sp["line"].update({k: v for k, v in first_try.items() if v is not None})
    def follow(sp, base):
        """Where sp would sit in room time if it simply followed the nearest file of `base`: the lag (track time -
        room time) that file has at its edge, no shift. (room start, room end, lag)."""
        nb = min(base, key=lambda o: abs(o["off"] - sp["off"]))
        edge = nb["rb"] if sp["off"] > nb["off"] else nb["ra"]
        lag = float(np.asarray(nb["fit"].mic_time(edge))) + nb["off"] - edge
        ra = sp["off"] - lag
        return ra, ra + sp["dur"], lag

    # A file left out next to files that lined up: where would it sit if it simply followed them? Almost all of it
    # outside the room recording (Sun Class: the laptop stopped at minute 92, the transmitters ran on) means it is
    # not a wrong file, only one with nothing to line up against: said so, so nobody deletes good class audio.
    # The live Sun Class run (30 Nov 2026): three files straddling the room's end (about 205 s of a 30-minute file
    # inside the room) failed for lack of shared windows, not for being wrong: less than half of a file inside the
    # room is "mostly_outside_the_room_recording" (60 s or more inside) or "outside_the_room_recording" (less).
    good = [o for o in specs if o["fit"] is not None]
    for sp in specs:
        if sp.get("excluded") or sp["fit"] is not None or not good \
                or sp["line"]["reason"] in ("not_in_track", "track_too_short"):
            continue
        ra, rb, _ = follow(sp, good)
        shared = max(0.0, min(rb, room_s) - max(ra, 0.0))
        if shared < OUTSIDE_ROOM_S or shared < 0.5 * sp["dur"]:
            sp["line"]["reason"] = ("outside_the_room_recording" if shared < OUTSIDE_ROOM_S
                                    else "mostly_outside_the_room_recording")
            sp["line"]["room_from_s"], sp["line"]["room_to_s"] = round(ra, 1), round(rb, 1)
    lines = [sp["line"] for sp in specs]
    found = [sp for sp in specs if sp["fit"] is not None]
    kept = []
    for sp in sorted(found, key=lambda o: (-o["fit"].inliers, o["fit"].residual_ms or 0.0)):
        if any(min(sp["rb"], k["rb"]) - max(sp["ra"], k["ra"]) > FILE_OVERLAP_S for k in kept):
            sp["line"]["reason"] = "overlaps_another_file"
            continue
        fit = sp["fit"]
        sp["line"].update(ok=True, reason=None, room_from_s=round(sp["ra"], 1), room_to_s=round(sp["rb"], 1),
                          offset_s=round(fit.offset_s, 4), drift_ppm=round(fit.drift_ppm, 2),
                          residual_ms=round(fit.residual_ms, 2))
        kept.append(sp)
    use_anyway = [sp for sp in specs if sp["forced"] and not sp.get("excluded") and sp["fit"] is None
                  and sp["b"] - sp["a"] > 0]
    if not kept:
        if whole.ok:  # no file lines up alone but the transmitter does as a whole: as before this change
            return _whole_without_left_out(name, whole, specs, grid, lines)
        for sp in use_anyway:
            sp["line"].update(forced_reason=sp["line"]["reason"], reason="no_lined_up_file_to_follow")
        return Fit(name, False, reason="no_file_matches", method="per-file", files=lines,
                   windows=sum(o["fit"].windows for o in found))
    # The same take (see the notes above): a part of the recording a lined-up part belongs to sits exactly one part
    # before or after it. A part further along the chain follows the part placed before it.
    lens = part_lengths([o["file"] for o in specs]) if lengths is None else list(lengths)
    taken, refused = [], set()
    while True:
        placed = kept + taken
        nxt = None
        for sp in specs:
            if sp.get("excluded") or sp["fit"] is not None or sp["b"] - sp["a"] <= 0 or sp["i"] in refused \
                    or sp["line"]["reason"] == "outside_the_room_recording":
                continue
            nb = next((o for o in placed if (o["i"] == sp["i"] + 1 and continues(sp["file"], o["file"], lens))
                       or (o["i"] == sp["i"] - 1 and continues(o["file"], sp["file"], lens))), None)
            if nb is not None:
                nxt = (sp, nb)
                break
        if nxt is None:
            break
        sp, nb = nxt
        # the lag its neighbour holds over the minute next to the join (the middle value: a room clock that wanders
        # from window to window, Sun Class 29 Nov, must not hand the whole part one window's wobble)
        ts = (np.linspace(max(nb["ra"], nb["rb"] - 60.0), nb["rb"], 13) if sp["off"] > nb["off"]
              else np.linspace(nb["ra"], min(nb["rb"], nb["ra"] + 60.0), 13))
        lag = float(np.median(np.asarray(nb["fit"].mic_time(ts)) + nb["off"] - ts))
        ra = sp["off"] - lag
        rb = ra + sp["dur"]
        if sp["i"] < nb["i"] and 0.0 <= nb["ra"] - rb <= 1.5:
            rb = nb["ra"]  # nb's span starts on a whole second; the track runs on unbroken, so no gap is left
        if rb <= 0.0 or ra >= room_s or any(min(rb, k["rb"]) - max(ra, k["ra"]) > FILE_OVERLAP_S for k in placed):
            refused.add(sp["i"])  # nothing of it inside the room, or its place is taken: its line keeps its reason
            continue
        sp.update(fit=Fit(f"{name}:{sp['i'] + 1}", True, offset_s=lag - sp["off"], drift_ppm=0.0, method="same-take"),
                  ra=ra, rb=rb)
        sp["line"].update(ok=True, same_take=True, left_out_reason=sp["line"]["reason"], reason=None,
                          room_from_s=round(ra, 1), room_to_s=round(rb, 1), offset_s=round(lag - sp["off"], 4))
        taken.append(sp)
    use_anyway = [sp for sp in use_anyway if sp["fit"] is None]
    # "Use it anyway" (the teacher, 30 Nov 2026): a file that did not line up follows the nearest file that did, as
    # a real piece, unless it would take room time from a file that lined up on its own (that one is kept).
    pinned = []
    for sp in sorted(use_anyway, key=lambda o: o["off"]):
        sp["line"]["forced_reason"] = sp["line"]["reason"]
        ra, rb, lag = follow(sp, kept + taken)
        if any(min(rb, k["rb"]) - max(ra, k["ra"]) > FILE_OVERLAP_S for k in kept + taken + pinned):
            sp["line"]["reason"] = "overlaps_another_file"
            continue
        sp.update(fit=Fit(f"{name}:{sp['i'] + 1}", True, offset_s=lag - sp["off"], drift_ppm=0.0, method="forced"),
                  ra=ra, rb=rb)
        sp["line"].update(ok=True, reason=None, forced_by_teacher=True, room_from_s=round(ra, 1),
                          room_to_s=round(rb, 1), offset_s=round(lag - sp["off"], 4))
        pinned.append(sp)
    pieces = [(o["ra"], o["rb"], o["off"], o["fit"]) for o in sorted(kept + taken + pinned, key=lambda o: o["ra"])]
    first = min(kept, key=lambda o: o["ra"])  # the figures are the files that lined up; a forced piece has none
    return Fit(name, True, offset_s=float(first["off"] + first["fit"].offset_s),
               drift_ppm=float(np.median([k["fit"].drift_ppm for k in kept])),
               residual_ms=float(max(k["fit"].residual_ms for k in kept)),
               windows=sum(k["fit"].windows for k in kept), inliers=sum(k["fit"].inliers for k in kept),
               method="per-file", pieces=pieces, files=lines)


def _whole_without_left_out(name: str, whole: Fit, specs: list, grid: np.ndarray, lines: list) -> Fit:
    """No file lines up alone but the transmitter does as a whole: the whole track's fit is used, as before 30 Nov
    2026, except that a file left out on purpose (a copy of another lesson's file, a file the teacher deleted) is cut
    out of it. A file the teacher said to use is in it, and its line says so."""
    pieces = []
    for sp in specs:
        if sp.get("excluded") or sp["b"] - sp["a"] <= 0:
            continue
        ft = _shifted(whole, sp["off"])
        mt = np.asarray(ft.mic_time(grid))
        inside = (mt >= 0) & (mt <= sp["dur"])
        if not inside.any():
            continue
        ra, rb = float(grid[inside].min()), float(grid[inside].max()) + 1.0
        pieces.append((ra, rb, sp["off"], ft))
        if sp["forced"]:
            sp["line"].update(ok=True, forced_by_teacher=True, forced_reason=sp["line"]["reason"], reason=None,
                              room_from_s=round(ra, 1), room_to_s=round(rb, 1))
    if not any(sp.get("excluded") for sp in specs):
        whole.files = lines
        return whole
    if not pieces:
        return Fit(name, False, reason="no_file_matches", method="per-file", files=lines, windows=whole.windows)
    return replace(whole, method=whole.method + "+files", pieces=sorted(pieces, key=lambda p: p[0]), files=lines)


def align_all(ref: np.ndarray, mics: dict[str, np.ndarray], sr: int, meta: dict | None = None,
              s: dict = SETTINGS, files: dict | None = None) -> tuple[dict[str, Fit], dict]:
    """{track: Fit} and the report's alignment part: per track ok/offset/drift/residual, and why a track was left out.
    files: {track: source.files} when known; a track of several files is lined up file by file (align_files)."""
    meta = meta or {}
    files = files or {}
    fits = {k: align_files(k, ref, v, sr, files.get(k), meta.get(k), s) for k, v in sorted(mics.items())}
    part = {"reference": "room", "tracks": {k: f.summary() for k, f in fits.items()},
            "rejected": {k: f.reason for k, f in fits.items() if not f.ok}}
    return fits, part
