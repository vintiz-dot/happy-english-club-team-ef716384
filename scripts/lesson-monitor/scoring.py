"""Scores that mean the same for every child: AS-norm (D9) and a length-aware calibration (D10), owner 1 Dec 2026.

WHY. A child's raw score is the mean of the best 3 cosines with their voiceprint samples (attribute.child_scores). The
best of many grows with the number of samples, for the wrong child too: a child with 120 samples scores higher against
everyone than a child with 5, and daily readings will make prints very uneven. And a 1.5 s clip and a 10 s clip with
the same cosine are not equally sure. One raw threshold cannot be fair to both.

AS-NORM (adaptive symmetric score normalisation). An impostor COHORT is a set of other voices: the consenting children
with prints who are NOT in this lesson's class (the class must never be in it: the test voice is one of them), the
newest `cohort_per_child` samples each, Lark samples first. For a child c and a clip x with raw score s:
    z = ((s - mu_c) / sd_c + (s - mu_x) / sd_x) / 2
mu_c, sd_c: how c's print scores against the cohort's top N (once per lesson); mu_x, sd_x: how x scores against the
cohort's top N; N = 20 % of the cohort (20..200); each sd shrunk toward the lesson's pooled sd (n0 = 20) and floored.
It is ON only with at least `min_speakers` cohort children and `min_vectors` cohort vectors ("off:small_cohort"
otherwise; "off:no_roster" when the class list could not be read). SHADOW FIRST: z is recorded beside the raw score
(sealed segment file, calibration rows) and the raw rule still decides.

CALIBRATION. Per speaker model a regularised logistic model turns (score, clip length, seat) into a log-likelihood
ratio: LLR = w . [1, x, l, x*l, seated, seated*min(lead_db, 20)/20], x = z (or the raw score), l = log(clip / 3 s)
with the clip clipped to 1.2..30 s. P(child) = sigmoid(LLR + logit(1/number of candidates)). voice_admin.py calibrate
fits it from the teacher's answers and promotes it to LIVE only when a held-out check on blind answers passes
(calibration/current.json: {version, mode raw|shadow|live}). Live, a segment is named only when its best child's P is
at least p_name and its LLR leads the next child's by log 10; the short_s floor stays.
Numbers only here; nothing reads or writes a voiceprint file.
"""
from __future__ import annotations

import json
import math

import numpy as np

SETTINGS = {
    "cohort_per_child": 20,
    "min_speakers": 12,
    "min_vectors": 150,
    "top_frac": 0.2,
    "top_min": 20,
    "top_max": 200,
    "n0": 20.0,
    "sd_floor": 0.01,
    "top_k": 3,
}
NORM_TAG = "as-norm/1"
LEN_MIN_S, LEN_MAX_S, LEN_REF_S = 1.2, 30.0, 3.0
LEAD_CAP_DB = 20.0
LLR_GAP = math.log(10.0)
FEATURES = ("one", "x", "l", "x_l", "seated", "seated_lead")


# ------------------------------------------------------------------ the cohort
def cohort_samples(samples_by_child: dict[str, list[dict]], roster: set[str] | None, s: dict = SETTINGS) -> dict:
    """{child: [newest samples]} of the cohort: every child here NOT in the roster, the newest cohort_per_child samples
    each, only Lark-channel ones when the child has any (samples saved before 1 Dec 2026 count as the room mic)."""
    out = {}
    for sid, smp in (samples_by_child or {}).items():
        if roster is not None and sid in roster:
            continue
        lark = [x for x in smp if x.get("ch") == "lark"]
        use = (lark or list(smp))[-int(s["cohort_per_child"]):]
        if use:
            out[sid] = use
    return out


def _topn(M: int, s: dict) -> int:
    return int(min(M, max(s["top_min"], min(s["top_max"], round(s["top_frac"] * M)))))


def _top_stats(v: np.ndarray, n: int) -> tuple[float, float]:
    if n <= 0 or not len(v):
        return float("nan"), float("nan")
    top = np.sort(v)[::-1][:n]
    return float(np.mean(top)), float(np.std(top))


class AsNorm:
    """AS-norm for one speaker model and one lesson. prints: {roster child: [unit vectors]} (the ones the raw score is
    computed against); Y: the cohort's vectors (M x d)."""

    def __init__(self, prints: dict[str, list], Y: np.ndarray, s: dict = SETTINGS):
        self.s = s
        self.Y = np.asarray(Y, dtype=np.float64)
        self.N = _topn(len(self.Y), s)
        self.enrol: dict[str, tuple[float, float]] = {}
        sds = []
        for sid, vs in (prints or {}).items():
            E = np.asarray(vs, dtype=np.float64)
            if not len(E):
                continue
            k = min(int(s["top_k"]), len(E))
            a = np.sort(E @ self.Y.T, axis=0)[::-1][:k].mean(axis=0)      # the child's raw score of each cohort vector
            mu, sd = _top_stats(a, self.N)
            self.enrol[sid] = (mu, sd)
            sds.append(sd)
        self.sd0 = float(np.sqrt(np.mean(np.square(sds)))) if sds else 0.05

    def _shrink(self, sd: float) -> float:
        n, n0 = float(self.N), float(self.s["n0"])
        v = (n * sd * sd + n0 * self.sd0 * self.sd0) / (n + n0)
        return max(float(np.sqrt(v)), float(self.s["sd_floor"]))

    def z(self, x: np.ndarray, scores: dict[str, float]) -> dict[str, float]:
        """{child: z} for the raw scores of one clip x (unit vector)."""
        if not scores:
            return {}
        mu_x, sd_x = _top_stats(self.Y @ np.asarray(x, dtype=np.float64), self.N)
        sx = self._shrink(sd_x)
        out = {}
        for sid, sc in scores.items():
            if sid not in self.enrol or sc is None:
                continue
            mu_c, sd_c = self.enrol[sid]
            out[sid] = round(0.5 * ((sc - mu_c) / self._shrink(sd_c) + (sc - mu_x) / sx), 4)
        return out


def build_norms(samples_by_model: dict[str, dict[str, list[dict]]], roster: set[str] | None,
                prints: dict[str, dict[str, list]], s: dict = SETTINGS) -> tuple[dict, dict]:
    """({model: AsNorm} for the models whose cohort is big enough, {model: status}). status: NORM_TAG, or why it is
    off ("off:small_cohort", "off:no_roster")."""
    norms, status = {}, {}
    for model, by_child in (samples_by_model or {}).items():
        if roster is None:
            status[model] = "off:no_roster"
            continue
        coh = cohort_samples(by_child, roster, s)
        vecs = [x["e"] for smp in coh.values() for x in smp]
        if len(coh) < s["min_speakers"] or len(vecs) < s["min_vectors"]:
            status[model] = "off:small_cohort"
            continue
        Y = np.asarray(vecs, dtype=np.float64)
        Y = Y / np.maximum(np.linalg.norm(Y, axis=1, keepdims=True), 1e-12)
        norms[model] = AsNorm({c: v for c, v in (prints.get(model) or {}).items() if c in roster}, Y, s)
        status[model] = NORM_TAG
    return norms, status


# ------------------------------------------------------------------ the calibration
def length_feature(seconds: float) -> float:
    d = min(max(float(seconds or 0.0), LEN_MIN_S), LEN_MAX_S)
    return math.log(d / LEN_REF_S)


def features(x: float, seconds: float, seated: bool, lead_db: float | None) -> np.ndarray:
    l = length_feature(seconds)
    st = 1.0 if seated else 0.0
    lead = min(max(float(lead_db or 0.0), 0.0), LEAD_CAP_DB) / LEAD_CAP_DB
    return np.array([1.0, float(x), l, float(x) * l, st, st * lead], dtype=np.float64)


def sigmoid(v: float) -> float:
    if v >= 0:
        return 1.0 / (1.0 + math.exp(-v))
    e = math.exp(v)
    return e / (1.0 + e)


def logit(p: float) -> float:
    p = min(max(p, 1e-9), 1 - 1e-9)
    return math.log(p / (1 - p))


class Calibration:
    """A fitted calibration (calibration/model.vN.json) and its mode."""

    def __init__(self, doc: dict, mode: str = "shadow"):
        self.doc = doc or {}
        self.version = int(self.doc.get("version") or 0)
        self.mode = mode

    def tag(self) -> str:
        return f"v{self.version}:{self.mode}"

    def model(self, name: str) -> dict | None:
        m = (self.doc.get("by_model") or {}).get(name)
        return m if m and m.get("w") else None

    def score_kind(self, name: str) -> str:
        return ((self.model(name) or {}).get("score") or "raw")

    def llr(self, name: str, x: float, seconds: float, seated: bool = False, lead_db: float | None = None) -> float | None:
        m = self.model(name)
        if m is None or x is None:
            return None
        return float(np.dot(np.asarray(m["w"], dtype=np.float64), features(x, seconds, seated, lead_db)))

    def posteriors(self, name: str, xs: dict[str, float], seconds: float, seated: set[str] | None = None,
                   lead_db: float | None = None) -> dict[str, dict]:
        """{child: {"llr", "p"}} over the candidates in xs (the roster children with a score), prior 1/len(xs)."""
        if not xs or self.model(name) is None:
            return {}
        prior = logit(1.0 / max(1, len(xs)))
        out = {}
        for sid, x in xs.items():
            v = self.llr(name, x, seconds, bool(seated and sid in seated), lead_db)
            if v is not None:
                out[sid] = {"llr": round(v, 4), "p": round(sigmoid(v + prior), 6)}
        return out

    def decide(self, name: str, xs: dict[str, float], seconds: float, seated: set[str] | None, lead_db: float | None,
               p_name: float | None = None) -> dict:
        """{"named": child|None, "tier": "calibrated"|None, "p", "best"}: argmax P, named only when P >= p_name and its
        LLR leads the next child's by log 10."""
        post = self.posteriors(name, xs, seconds, seated, lead_db)
        if not post:
            return {"named": None, "tier": None, "p": None, "best": None}
        ranked = sorted(post.items(), key=lambda kv: kv[1]["llr"], reverse=True)
        best, b = ranked[0]
        gap = b["llr"] - ranked[1][1]["llr"] if len(ranked) > 1 else float("inf")
        pn = float(p_name if p_name is not None else (self.model(name) or {}).get("p_name") or 0.99)
        named = best if (b["p"] >= pn and gap >= LLR_GAP) else None
        return {"named": named, "tier": "calibrated" if named else None, "p": b["p"], "best": best}

    def reading_posteriors(self, name: str, own: float | None, others: dict[str, float], seconds: float):
        """(P own, max P other) for a daily reading scored on RAW scores, or None when this calibration cannot judge one
        (no fit for the model, or it was fitted on AS-norm z, which a reading against the whole school has none of):
        then autoteach uses its raw rule."""
        if own is None or self.model(name) is None or self.score_kind(name) != "raw":
            return None
        xs = dict(others)
        xs["__own__"] = own
        post = self.posteriors(name, xs, seconds)
        if "__own__" not in post:
            return None
        p_other = max((v["p"] for k, v in post.items() if k != "__own__"), default=None)
        return post["__own__"]["p"], p_other


# ------------------------------------------------------------------ fitting (numpy, no scikit-learn on the VM)
def fit_logistic(X: np.ndarray, y: np.ndarray, lam: float = 1.0, iters: int = 50) -> np.ndarray | None:
    """L2-regularised (not the intercept) logistic regression by Newton steps, PRIOR-WEIGHTED so targets and
    non-targets carry half the weight each: the output is then a log-likelihood ratio. None when it cannot be fitted."""
    X = np.asarray(X, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    nt, nn = float(y.sum()), float(len(y) - y.sum())
    if nt < 1 or nn < 1:
        return None
    sw = np.where(y > 0.5, 0.5 / nt, 0.5 / nn) * len(y)
    w = np.zeros(X.shape[1])
    R = np.eye(X.shape[1]) * lam
    R[0, 0] = 0.0
    for _ in range(iters):
        p = 1.0 / (1.0 + np.exp(-np.clip(X @ w, -40, 40)))
        g = X.T @ (sw * (p - y)) + R @ w
        H = (X * (sw * p * (1 - p))[:, None]).T @ X + R + np.eye(X.shape[1]) * 1e-9
        try:
            step = np.linalg.solve(H, g)
        except np.linalg.LinAlgError:
            return None
        w = w - step
        if float(np.max(np.abs(step))) < 1e-8:
            break
    return w if np.all(np.isfinite(w)) else None


def monotone(w) -> bool:
    """The LLR must rise with the score at every clip length: w_x > 0 and w_x + w_xl * l > 0 over the length range."""
    if w is None:
        return False
    lo, hi = length_feature(LEN_MIN_S), length_feature(LEN_MAX_S)
    return bool(w[1] > 0 and w[1] + w[3] * lo > 0 and w[1] + w[3] * hi > 0)


# ------------------------------------------------------------------ the files
def calibration_dir():
    import voiceprints
    return voiceprints.vp_dir() / "calibration"


def read_current() -> dict:
    p = calibration_dir() / "current.json"
    if not p.exists():
        return {"version": 0, "mode": "raw"}
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
    except ValueError:
        return {"version": 0, "mode": "raw"}
    if d.get("mode") not in ("raw", "shadow", "live"):
        d["mode"] = "raw"
    return d


def load_calibration(live_only: bool = False) -> Calibration | None:
    """The current calibration (shadow or live), or None (mode raw, no file); live_only: only when LIVE."""
    cur = read_current()
    if cur.get("mode") == "raw" or not cur.get("version"):
        return None
    if live_only and cur.get("mode") != "live":
        return None
    p = calibration_dir() / f"model.v{int(cur['version'])}.json"
    if not p.exists():
        return None
    try:
        return Calibration(json.loads(p.read_text(encoding="utf-8")), cur["mode"])
    except ValueError:
        return None
