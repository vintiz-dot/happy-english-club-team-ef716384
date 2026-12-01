"""AS-norm (D9), the length-aware calibration (D10) and the evaluation (D11), 1 Dec 2026. Synthetic unit vectors and
made-up score rows only: no voice, no child."""
from __future__ import annotations

import json
import math

import numpy as np
import pytest

import attribute as A
import evalmetrics as EV
import scoring
import voice
import voice_admin
import voiceprints
from test_attribute import EX1, KIDS, Fake, audio_with, prints_for, seg
from test_voice import XorCodec


@pytest.fixture(autouse=True)
def codec(monkeypatch):
    monkeypatch.setattr(voiceprints, "CODEC", XorCodec())


def kid(i):
    return f"{i:08x}-0000-4000-8000-{i:012x}"


def cloud(rng, center, n, spread, d):
    v = center + rng.normal(0, spread, (n, d))
    return v / np.linalg.norm(v, axis=1, keepdims=True)


def unit(v):
    return v / np.linalg.norm(v)


# ------------------------------------------------------------------ AS-norm
def samples(vecs, ch=None):
    return [dict({"e": list(map(float, v)), "s": 5.0}, **({"ch": ch} if ch else {})) for v in vecs]


def test_the_cohort_leaves_the_class_out_keeps_the_newest_and_prefers_lark():
    by = {"a": samples(np.eye(4)[:3]), "b": samples(np.eye(4)[:2]) + samples(np.eye(4)[2:3], "lark"),
          "c": samples([np.ones(4) / 2] * 30)}
    coh = scoring.cohort_samples(by, roster={"a"})
    assert set(coh) == {"b", "c"}                                 # the class is never its own cohort
    assert len(coh["b"]) == 1 and coh["b"][0]["ch"] == "lark"      # Lark samples first
    assert len(coh["c"]) == scoring.SETTINGS["cohort_per_child"]   # the newest 20


def test_as_norm_is_off_with_a_small_cohort_or_no_class_list():
    rng = np.random.default_rng(0)
    d = 16
    many = {kid(i): samples(cloud(rng, unit(rng.normal(size=d)), 20, 0.2, d)) for i in range(20)}
    prints = {"ecapa": {kid(0): [np.array(x["e"]) for x in many[kid(0)]]}}
    norms, st = scoring.build_norms({"ecapa": dict(list(many.items())[:12])}, {kid(0)}, prints)  # 11 others
    assert st == {"ecapa": "off:small_cohort"} and norms == {}
    norms, st = scoring.build_norms({"ecapa": many}, None, prints)
    assert st == {"ecapa": "off:no_roster"}
    norms, st = scoring.build_norms({"ecapa": many}, {kid(0)}, prints)
    assert st == {"ecapa": scoring.NORM_TAG} and "ecapa" in norms
    few = {k: v[:5] for k, v in many.items()}                                # 19 speakers but 95 vectors
    assert scoring.build_norms({"ecapa": few}, {kid(0)}, prints)[1] == {"ecapa": "off:small_cohort"}


def test_as_norm_removes_the_big_print_advantage_and_keeps_the_target_on_top():
    rng = np.random.default_rng(3)
    d = 24
    centers = [unit(rng.normal(size=d)) for _ in range(40)]
    big, small = kid(1), kid(2)
    prints = {big: list(cloud(rng, centers[1], 120, 0.15, d)), small: list(cloud(rng, centers[2], 5, 0.15, d))}
    Y = np.vstack([cloud(rng, centers[i], 20, 0.15, d) for i in range(5, 25)])
    norm = scoring.AsNorm(prints, Y)
    raw_gap, z_gap, tz = [], [], []
    for i in range(300):
        x = cloud(rng, centers[30 + i % 10], 1, 0.15, d)[0]            # a voice of neither child
        sc = A.child_scores(x, prints, 3)
        z = norm.z(x, sc)
        raw_gap.append(sc[big] - sc[small])
        z_gap.append(z[big] - z[small])
        t = cloud(rng, centers[2], 1, 0.15, d)[0]                      # the small-print child itself
        st = A.child_scores(t, prints, 3)
        tz.append(norm.z(t, st)[small] - norm.z(t, st)[big])
    eff_raw = np.mean(raw_gap) / np.std(raw_gap)
    eff_z = np.mean(z_gap) / np.std(z_gap)
    up_raw = np.mean(np.array(raw_gap) > 0)
    up_z = np.mean(np.array(z_gap) > 0)
    assert eff_raw > 0.3 and up_raw > 0.6, (eff_raw, up_raw)           # raw: 120 samples beat 5 against strangers
    assert eff_z < 0.8 * eff_raw and up_z < up_raw, (eff_z, eff_raw, up_z, up_raw)   # z: less so
    assert np.mean(tz) > 1.0, np.mean(tz)                              # the real child still wins clearly in z


def test_shrinkage_pulls_a_small_top_n_toward_the_lessons_sd_and_floors_it():
    Y = np.eye(30)[:25]
    norm = scoring.AsNorm({"a": [np.eye(30)[0]]}, Y)
    assert norm.N == 20
    n0, sd0 = scoring.SETTINGS["n0"], norm.sd0
    assert norm._shrink(0.0) == pytest.approx(max(math.sqrt(n0 * sd0 ** 2 / (norm.N + n0)), scoring.SETTINGS["sd_floor"]))
    norm.sd0 = 0.0
    assert norm._shrink(0.0) == scoring.SETTINGS["sd_floor"]


def test_attribute_records_z_in_shadow_and_names_exactly_as_before():
    au = audio_with([(10, 14, "mic1", 1)])
    pr = prints_for([1, 2, 3])
    Y = np.vstack([np.roll(np.eye(8)[4], 0)] * 10 + [np.eye(8)[5]] * 10 + [np.eye(8)[6]] * 10)
    norms = {"ecapa": scoring.AsNorm(pr["ecapa"], Y)}
    plain = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake()}, pr, A.Seats([]), set(KIDS.values()))[0]
    r = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake()}, pr, A.Seats([]), set(KIDS.values()), norms=norms)[0]
    assert (r["named"], r["tier"]) == (plain["named"], plain["tier"]) == ("kid-1", "class")
    assert set(r["z"]["ecapa"]) == {"kid-1", "kid-2", "kid-3"} and r["z"]["ecapa"]["kid-1"] > r["z"]["ecapa"]["kid-2"]
    assert r["guesses"]["ecapa"]["z"] == r["z"]["ecapa"]["kid-1"] and set(r["scores"]["ecapa"]) == set(r["z"]["ecapa"])


# ------------------------------------------------------------------ the calibration
def cal_doc(w, p_name=0.9, score="raw", version=3):
    return {"version": version, "by_model": {"ecapa": {"w": w, "score": score, "p_name": p_name}}}


def test_a_live_calibration_names_and_a_shadow_one_only_records():
    au = audio_with([(10, 14, "mic1", 1)])
    pr = prints_for([1, 2, 3])
    w = [-16.0, 20.0, 0.0, 0.0, 0.0, 0.0]               # LLR = 20 (x - 0.8)
    live = scoring.Calibration(cal_doc(w), "live")
    r = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake()}, pr, A.Seats([]), set(KIDS.values()), calib=live)[0]
    assert r["named"] == "kid-1" and r["tier"] == "calibrated" and r["guesses"]["ecapa"]["p"] > 0.9
    strict = scoring.Calibration(cal_doc(w, p_name=0.999), "live")
    r = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake()}, pr, A.Seats([]), set(KIDS.values()), calib=strict)[0]
    assert r["named"] is None                                   # unsure is preferred to wrong
    shadow = scoring.Calibration(cal_doc(w), "shadow")
    r = A.attribute([seg(10, 14, EX1)], au, {"ecapa": Fake()}, pr, A.Seats([]), set(KIDS.values()), calib=shadow)[0]
    assert r["tier"] == "class" and "p" in r["guesses"]["ecapa"]
    short = A.attribute([seg(10, 10.9, EX1)], au, {"ecapa": Fake()}, pr, A.Seats([]), set(KIDS.values()), calib=live)[0]
    assert short["named"] is None or short["tier"] == "seat_short"   # the short_s floor still applies


@pytest.mark.parametrize("seat_mic,named", [("mic2", None), ("mic1", "kid-2")])
def test_the_held_out_check_judges_exactly_the_live_decision_on_a_two_mic_segment(pilot_root, seat_mic, named):
    """Review F1: a voice between kid-1 and kid-2 heard on mic1 and mic2, kid-2 seated at `seat_mic`. The row the
    segment leaves (keep_segments -> segment_calibration) must give voice_admin._decide_row the decision the live
    calibration made at lesson time. A seat at the SECOND mic is not the calibration's seat."""
    import multimic
    au = audio_with([(10, 12, "mic1", 1), (12, 14, "mic1", 2)])
    pr = prints_for([1, 2, 3])
    two = {"mic1": 25.0, "mic2": 20.0, "mic3": 2.0, "mic4": 1.0}
    w = [-16.0, 20.0, 0.0, 0.0, 6.0, 0.0]                # the seat adds 6 to the LLR
    live = scoring.Calibration(cal_doc(w, p_name=0.7), "live")
    seats = A.Seats([{"student_id": "kid-2", "mic": seat_mic, "t": 0}])
    r = A.attribute([seg(10, 14, two)], au, {"ecapa": Fake()}, pr, seats, set(KIDS.values()), calib=live)[0]
    assert r["mics"] == ["mic1", "mic2"] and r["named"] == named
    r["group"] = "G1"
    multimic.keep_segments("rec-f1", "2026-12-01", [r])
    multimic.segment_calibration("rec-f1", [{"group_key": "G1", "answer": "child", "student_id": "kid-2"}])
    row = [x for x in multimic.read_segment_calibration() if x["rid"] == "rec-f1"][0]
    assert row.get("seated", []) == A.calibration_seats(r) == (["kid-2"] if seat_mic == "mic1" else [])
    got = voice_admin._decide_row(np.array(w), row, "raw", 0.7)
    assert got == (None if named is None else ("right" if named == "kid-2" else "wrong"))


def test_the_llr_gap_must_be_log_10():
    c = scoring.Calibration(cal_doc([0.0, 10.0, 0.0, 0.0, 0.0, 0.0], p_name=0.5), "live")
    assert c.decide("ecapa", {"a": 0.9, "b": 0.85}, 5.0, set(), 0.0)["named"] is None    # gap 0.5 < 2.3
    assert c.decide("ecapa", {"a": 0.9, "b": 0.6}, 5.0, set(), 0.0)["named"] == "a"


def test_a_calibration_on_z_does_not_judge_a_reading():
    c = scoring.Calibration(cal_doc([0.0, 1.0, 0, 0, 0, 0], score="z"), "live")
    assert c.reading_posteriors("ecapa", 0.9, {"b": 0.1}, 14.0) is None
    r = scoring.Calibration(cal_doc([-16.0, 20.0, 0, 0, 0, 0]), "live").reading_posteriors("ecapa", 0.95, {"b": 0.2}, 14.0)
    assert r[0] > 0.9 and r[1] < 0.01


def synth_rows(lessons=8, per=40, blind=0.4, seed=0, kids=7, twin=True):
    """Answered segment rows: the true child scores high, the next child (a 'twin') a little lower but never seated,
    the others low. The raw rule cannot separate the twin; the seat can."""
    rng = np.random.default_rng(seed)
    K = [kid(i + 1) for i in range(kids)]
    rows = []
    for L in range(lessons):
        for i in range(per):
            t = int(rng.integers(kids))
            T, tw = K[t], K[(t + 1) % kids]
            sec = float(rng.uniform(1.3, 9.0))
            sT = 0.72 + 0.03 * math.log(sec / 3.0) + float(rng.normal(0, 0.03))
            scores = {c: round(0.30 + float(rng.normal(0, 0.06)), 4) for c in K}
            scores[T] = round(sT, 4)
            if twin:
                scores[tw] = round(sT - 0.03 + float(rng.normal(0, 0.005)), 4)
            ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
            g = f"G{i}"
            rows.append({"rid": f"rec-{L}", "g": g, "i": i, "model": "ecapa", "answer": "child", "student": T,
                         "best": ranked[0][0], "score": ranked[0][1], "second": ranked[1][1], "sec": round(sec, 2),
                         "tier": None, "named": None, "blind": bool(rng.random() < blind), "lead": 15.0,
                         "seated": [T], "scores": scores})
    return rows


def test_the_fit_is_monotone_and_rises_with_the_score():
    rows = synth_rows(twin=False)
    X, y, _ = voice_admin._design(rows, "raw")
    w = scoring.fit_logistic(X, y)
    assert scoring.monotone(w)
    llr = [float(np.dot(w, scoring.features(x, 3.0, False, 0.0))) for x in (0.3, 0.5, 0.7)]
    assert llr[0] < llr[1] < llr[2]
    inverted = [dict(r, student=min(r["scores"], key=r["scores"].get), seated=[]) for r in rows]
    assert voice_admin.fit_model(inverted, "ecapa")["gate"] == "not_monotone"


def test_too_little_data_is_never_fitted():
    res = voice_admin.fit_model(synth_rows(lessons=2, per=40), "ecapa")
    assert res["gate"] == "too_little_data" and res["w"] is None


def test_the_blind_check_trains_each_fold_on_every_other_lesson_and_judges_blind_rows(monkeypatch):
    """Review F2: the model that goes live is fitted on ALL rows, so each held-out fold must be too (all the other
    lessons' rows), with only the held-out lesson's BLIND rows judged."""
    rows = synth_rows(blind=0.5)
    sizes = []
    real = scoring.fit_logistic
    monkeypatch.setattr(scoring, "fit_logistic",
                        lambda X, y, lam=1.0, iters=50: sizes.append(len(y)) or real(X, y, lam, iters))
    res = voice_admin.fit_model(rows, "ecapa")
    assert res["basis"] == "blind" and res["w"] is not None
    per: dict = {}
    for r in rows:
        per[r["rid"]] = per.get(r["rid"], 0) + len(r["scores"])
    total = sum(per.values())
    assert sizes[0] == total                                                     # the fit that goes live
    assert sorted(sizes[1:]) == sorted(total - n for n in per.values())          # each fold: every other lesson
    ho = voice_admin.held_out(voice_admin._cal_rows(rows, "ecapa"), "raw", judge=lambda r: r["blind"])
    assert ho["seconds"] == pytest.approx(sum(r["sec"] for r in rows if r["blind"]), abs=0.11)   # blind rows judged
    assert len(ho["llr_trials"]) == total                                       # every row's trials, for the evaluation
    assert res["held_out"] == ho["by_p"]


def test_calibrate_promotes_only_on_the_blind_basis_and_versions_its_files(pilot_root, monkeypatch):
    monkeypatch.setitem(voice.SETTINGS, "shown_model", "ecapa")
    res = voice_admin.calibrate(rows=synth_rows(blind=0.0), today="2026-12-01")
    m = res["by_model"]["ecapa"]
    assert res["written"] and res["version"] == 1 and res["mode"] == "shadow" and m["gate"] == "not_blind"
    res = voice_admin.calibrate(rows=synth_rows(blind=0.5), today="2026-12-02")
    m = res["by_model"]["ecapa"]
    assert res["version"] == 2 and m["basis"] == "blind" and m["p_name"] is not None, m
    assert m["coverage"] >= m["raw_coverage"] and res["mode"] == "live" and m["gate"] == "ok"
    cur = scoring.read_current()
    assert cur == {"version": 2, "mode": "live", "fitted_on": "2026-12-02", "p_name": m["p_name"]}
    assert (scoring.calibration_dir() / "model.v1.json").exists() and scoring.load_calibration(live_only=True).version == 2
    text = (scoring.calibration_dir() / "model.v2.json").read_text()
    assert kid(1) not in text                                       # coefficients and counts, no child
    # a raw rule that already covers more keeps the new fit in shadow
    monkeypatch.setattr(voice_admin, "precision_report",
                        lambda rows: {"models": {"ecapa": {"chosen": {"coverage": 1.01}}}})
    res = voice_admin.calibrate(rows=synth_rows(blind=0.5), today="2026-12-03")
    assert res["mode"] == "shadow" and res["by_model"]["ecapa"]["gate"] == "held_out"
    assert scoring.load_calibration(live_only=True) is None


def test_calibrate_with_no_rows_writes_no_version_and_fits_once_a_day(pilot_root):
    assert voice_admin.daily_calibrate("2026-12-01") is False
    assert scoring.read_current()["fitted_on"] == "2026-12-01" and scoring.read_current()["version"] == 0
    assert scoring.load_calibration() is None
    called = []
    voice_admin_calibrate = voice_admin.calibrate
    try:
        voice_admin.calibrate = lambda **kw: called.append(kw) or {"written": False}
        assert voice_admin.daily_calibrate("2026-12-01") is False and called == []     # already today
        voice_admin.daily_calibrate("2026-12-02")
        assert called
    finally:
        voice_admin.calibrate = voice_admin_calibrate


def test_calibration_keeps_two_versions_skips_an_unchanged_fit_and_tries_once_a_day(pilot_root, monkeypatch):
    """Review F4: no new pair of files for an unchanged fit, only the current version and the one before it stay,
    and a fit that fails is not tried again at every upkeep that day."""
    monkeypatch.setitem(voice.SETTINGS, "shown_model", "ecapa")
    rows = synth_rows(blind=0.0)
    assert voice_admin.calibrate(rows=rows, today="2026-12-01")["version"] == 1
    res = voice_admin.calibrate(rows=rows, today="2026-12-02")                   # no new answers
    assert res["written"] is False and res["version"] == 1
    assert scoring.read_current()["fitted_on"] == "2026-12-02" and scoring.read_current()["version"] == 1
    for i, day in enumerate(("2026-12-03", "2026-12-04", "2026-12-05")):
        assert voice_admin.calibrate(rows=synth_rows(blind=0.0, seed=i + 1), today=day)["written"]
    d = scoring.calibration_dir()
    assert sorted(p.name for p in d.glob("model.v*.json")) == ["model.v3.json", "model.v4.json"]
    assert sorted(p.name for p in d.glob("heldout.v*.json")) == ["heldout.v3.json", "heldout.v4.json"]
    assert scoring.load_calibration().version == 4
    calls = []

    def boom(**kw):
        calls.append(kw)
        raise RuntimeError("fit failed")
    monkeypatch.setattr(voice_admin, "calibrate", boom)
    with pytest.raises(RuntimeError):
        voice_admin.daily_calibrate("2026-12-06")
    assert voice_admin.daily_calibrate("2026-12-06") is False and len(calls) == 1
    assert scoring.read_current()["version"] == 4                                 # the calibration in force stays


def test_auto_answers_enrolment_and_roll_call_rows_never_feed_the_fit(pilot_root, monkeypatch):
    rows = synth_rows(blind=0.5)
    bad = [dict(r, source="auto") for r in rows] + [dict(r, kind="roll_call") for r in rows]
    res = voice_admin.calibrate(rows=bad, today="2026-12-01")
    assert res["written"] is False


# ------------------------------------------------------------------ the evaluation
def test_eer_and_min_dcf_on_known_distributions():
    rng = np.random.default_rng(1)
    tar, non = rng.normal(2.0, 1.0, 20000), rng.normal(0.0, 1.0, 20000)
    assert EV.eer(tar, non) == pytest.approx(0.1587, abs=0.01)                  # Phi(-1)
    assert EV.eer([3.0, 4.0], [0.0, 1.0]) == 0.0
    assert EV.min_dcf([3.0, 4.0], [0.0, 1.0], 0.05) == 0.0
    same = rng.normal(0, 1, 5000)
    assert EV.min_dcf(same, rng.normal(0, 1, 5000), 0.01) == pytest.approx(1.0, abs=0.05)
    assert EV.min_dcf(tar, non, 0.05) < EV.min_dcf(tar, non, 0.01) <= 1.0
    assert EV.eer([], [1.0]) is None


def test_cllr_rewards_calibrated_llrs_and_cllr_min_finds_the_best():
    rng = np.random.default_rng(2)
    mu = 2.0                                     # LLRs of N(+-mu, 2 mu) are calibrated
    tar, non = rng.normal(mu, math.sqrt(2 * mu), 20000), rng.normal(-mu, math.sqrt(2 * mu), 20000)
    c, cmin = EV.cllr(tar, non), EV.cllr_min(tar, non)
    assert cmin <= c + 0.01 and c - cmin < 0.03
    assert EV.cllr(10 * tar, 10 * non) > cmin + 0.5                           # badly scaled: costly, same Cllr_min
    assert EV.cllr_min(10 * tar, 10 * non) == pytest.approx(cmin, abs=0.01)
    assert EV.cllr(np.zeros(10), np.zeros(10)) == pytest.approx(1.0)


def test_pav_is_monotone_and_keeps_the_mean():
    s = [0.1, 0.4, 0.2, 0.9, 0.5, 0.7]
    y = [0, 1, 0, 1, 0, 1]
    p = EV.pav(s, y)
    order = np.argsort(s)
    assert np.all(np.diff(p[order]) >= -1e-12) and p.mean() == pytest.approx(np.mean(y))


def test_replay_prints_raw_against_as_norm():
    import replay
    rows = [dict(r, z={c: round(10 * (x - 0.3), 3) for c, x in r["scores"].items()}, p=0.97)
            for r in synth_rows(lessons=1, per=30)]
    lines = replay.format_eval(rows)
    assert len(lines) == 1 and "raw: EER" in lines[0] and "as-norm: EER" in lines[0] and "median 0.970" in lines[0]
    res = [{"a": 0.0, "e": 3.0, "guesses": {"ecapa": {"best": kid(1), "score": 0.8, "second": 0.2, "p": 0.9}},
            "scores": {"ecapa": {kid(1): 0.8, kid(2): 0.2}}, "z": {"ecapa": {kid(1): 4.0}}, "lead_db": 9.0,
            "seated_top": [kid(1)]}]
    row = replay.precision_rows(res, [{"from": 0.0, "to": 3.0, "child": kid(1)}])[0]
    assert row["scores"] == {kid(1): 0.8, kid(2): 0.2} and row["z"] == {kid(1): 4.0} and row["p"] == 0.9


def test_the_health_part_carries_the_evaluation_and_no_child(pilot_root, monkeypatch):
    import multimic
    monkeypatch.setitem(voice.SETTINGS, "shown_model", "ecapa")
    rows = synth_rows(blind=0.5)
    rows = [dict(r, z={c: round(10 * (x - 0.3), 3) for c, x in r["scores"].items()}) for r in rows]
    voice_admin.calibrate(rows=rows, today="2026-12-01")
    multimic.note_engine("rec-0", [], "2026-12-01")
    snap = voice_admin.build_snapshot([], {}, marks=multimic.engine_marks(), seg_rows=rows)
    assert set(snap) == {"accuracy", "enrolment", "settings", "health"}
    assert set(snap["health"]) == {"engine", "last_run", "lessons", "precision"}
    ev = snap["health"]["precision"]["eval"]["ecapa"]
    assert ev["basis"] == "blind" and {"raw", "as_norm", "calibrated"} <= set(ev)
    assert ev["raw"]["all"]["n_tar"] > 0 and ev["calibrated"]["all"]["cllr"] is not None
    assert snap["health"]["precision"]["calibration"]["mode"] in ("live", "shadow")
    assert snap["health"]["precision"]["autoteach"]["off"] is False
    assert snap["settings"]["calibration"]["version"] >= 1
    import re
    text = json.dumps(snap["health"])
    assert not re.search(r'"(student_id|student_name|child_id|child_name|full_name|name|children|text|vec|vecs|embedding|'
                         r'embeddings)"', text, re.I)
    assert kid(1) not in text
