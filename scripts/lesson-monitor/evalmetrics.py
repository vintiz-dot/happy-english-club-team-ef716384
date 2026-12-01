"""How well the voice engine separates children, as numbers the field uses (D11, owner 1 Dec 2026). Pure numpy.

A TRIAL is one clip scored against one child's print: a TARGET trial when the teacher said it was that child, a
NON-TARGET trial otherwise (every other roster child the clip was scored against). From the segment calibration rows
(multimic.segment_calibration: every roster child's raw score and AS-norm z per answered segment):

  EER        the error rate where missing the child and accepting the wrong child are equally likely
  minDCF     the lowest detection cost at a target prior of 5 % and of 1 % (misses and false alarms cost 1 each),
             normalised so that 1.0 is "no better than always saying no"
  Cllr       the cost of the scores read as log-likelihood ratios (only meaningful for calibrated LLRs; 0 is perfect,
             1 is no information); Cllr_min is the same after the best monotone recalibration (pool-adjacent-
             violators), i.e. what the scores could reach with a perfect calibration
Reported per model x {raw, as-norm, calibrated} x clip length bucket x basis (blind answers / all), with the trial
counts, in Admin > Voices' health. Counts and rates only: no child, no score of a child.
"""
from __future__ import annotations

import math

import numpy as np


def _arr(x) -> np.ndarray:
    return np.asarray([float(v) for v in x if v is not None and np.isfinite(float(v))], dtype=np.float64)


def _rates(tar: np.ndarray, non: np.ndarray):
    """(P_miss, P_fa) at every threshold between the sorted scores, from 'accept all' to 'accept none'."""
    scores = np.concatenate([tar, non])
    labels = np.concatenate([np.ones(len(tar)), np.zeros(len(non))])
    order = np.argsort(scores, kind="mergesort")
    labels = labels[order]
    # threshold just below the i-th lowest score: everything from i up is accepted
    miss = np.concatenate([[0.0], np.cumsum(labels)]) / len(tar)
    fa = 1.0 - np.concatenate([[0.0], np.cumsum(1 - labels)]) / len(non)
    return miss, fa


def eer(tar, non) -> float | None:
    tar, non = _arr(tar), _arr(non)
    if not len(tar) or not len(non):
        return None
    miss, fa = _rates(tar, non)
    d = miss - fa
    i = int(np.argmax(d >= 0))
    if i == 0:
        return float(round((miss[0] + fa[0]) / 2, 4))
    # between i-1 (miss < fa) and i (miss >= fa): where the two lines cross
    a0, a1 = d[i - 1], d[i]
    t = a0 / (a0 - a1) if a0 != a1 else 0.5
    m = miss[i - 1] + t * (miss[i] - miss[i - 1])
    f = fa[i - 1] + t * (fa[i] - fa[i - 1])
    return float(round((m + f) / 2, 4))


def min_dcf(tar, non, p_target: float, c_miss: float = 1.0, c_fa: float = 1.0) -> float | None:
    tar, non = _arr(tar), _arr(non)
    if not len(tar) or not len(non):
        return None
    miss, fa = _rates(tar, non)
    dcf = c_miss * p_target * miss + c_fa * (1 - p_target) * fa
    return float(round(float(np.min(dcf)) / min(c_miss * p_target, c_fa * (1 - p_target)), 4))


def _softplus2(x: np.ndarray) -> np.ndarray:
    """log2(1 + e^x), stable."""
    return (np.maximum(x, 0) + np.log1p(np.exp(-np.abs(x)))) / math.log(2)


def cllr(tar_llr, non_llr) -> float | None:
    tar, non = _arr(tar_llr), _arr(non_llr)
    if not len(tar) or not len(non):
        return None
    return float(round(0.5 * (float(np.mean(_softplus2(-tar))) + float(np.mean(_softplus2(non)))), 4))


def pav(scores, labels) -> np.ndarray:
    """Pool-adjacent-violators: the non-decreasing fit of the labels (0/1) in score order. Returns one posterior per
    input, in the input's order."""
    s = np.asarray(scores, dtype=np.float64)
    y = np.asarray(labels, dtype=np.float64)
    order = np.argsort(s, kind="mergesort")
    vals, wts, sizes = [], [], []
    for v in y[order]:
        vals.append(v)
        wts.append(1.0)
        sizes.append(1)
        while len(vals) > 1 and vals[-2] > vals[-1]:
            w = wts[-2] + wts[-1]
            v2 = (vals[-2] * wts[-2] + vals[-1] * wts[-1]) / w
            n = sizes[-2] + sizes[-1]
            vals[-2:], wts[-2:], sizes[-2:] = [v2], [w], [n]
    fit = np.concatenate([np.full(n, v) for v, n in zip(vals, sizes)]) if vals else np.zeros(0)
    out = np.empty_like(fit)
    out[order] = fit
    return out


def cllr_min(tar, non) -> float | None:
    tar, non = _arr(tar), _arr(non)
    if not len(tar) or not len(non):
        return None
    scores = np.concatenate([tar, non])
    labels = np.concatenate([np.ones(len(tar)), np.zeros(len(non))])
    p = np.clip(pav(scores, labels), 1e-6, 1 - 1e-6)
    prior = len(tar) / len(scores)
    llr = np.log(p / (1 - p)) - math.log(prior / (1 - prior))
    return cllr(llr[: len(tar)], llr[len(tar):])


# ------------------------------------------------------------------ trials from the segment rows
BUCKETS = ((0.0, 1.2, "<1.2 s"), (1.2, 3.0, "1.2-3 s"), (3.0, 8.0, "3-8 s"), (8.0, float("inf"), ">8 s"))


def trials(rows: list[dict], variant: str = "raw") -> list[tuple[float, int, float, str, bool]]:
    """[(score, is_target, clip seconds, lesson, blind)] from segment rows answered as ONE child: one trial per roster
    child scored. variant "raw" reads "scores", "z" reads "z"; a row without them gives none."""
    key = "z" if variant == "z" else "scores"
    out = []
    for r in rows:
        if r.get("answer") != "child" or not r.get("student") or not isinstance(r.get(key), dict):
            continue
        for c, x in r[key].items():
            if x is None:
                continue
            out.append((float(x), 1 if c == r["student"] else 0, float(r.get("sec") or 0.0), str(r.get("rid")),
                        bool(r.get("blind"))))
    return out


def summary(tr: list[tuple], llr: bool = False) -> dict:
    """{n_tar, n_non, eer, min_dcf_05, min_dcf_01, cllr (only for LLRs), cllr_min} of a list of trials."""
    tar = [t[0] for t in tr if t[1]]
    non = [t[0] for t in tr if not t[1]]
    out = {"n_tar": len(tar), "n_non": len(non), "eer": eer(tar, non), "min_dcf_05": min_dcf(tar, non, 0.05),
           "min_dcf_01": min_dcf(tar, non, 0.01), "cllr_min": cllr_min(tar, non)}
    if llr:
        out["cllr"] = cllr(tar, non)
    return out


def by_bucket(tr: list[tuple], llr: bool = False) -> dict:
    out = {"all": summary(tr, llr)}
    for lo, hi, lab in BUCKETS:
        out[lab] = summary([t for t in tr if lo <= t[2] < hi], llr)
    return out
