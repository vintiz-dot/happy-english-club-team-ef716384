"""A daily reading's clean speech (review, 1 Dec 2026): short picture-band lines and a beginner's word-by-word reading
count, through short stretches (0.8 s) and pauses of up to 0.6 s bridged on the child's mic; a bridge never crosses a
classmate leading at another mic or the teacher; a bridged pause is never counted; the voice vector comes from 3 s
windows of the reading's speech joined in order; the read / talk parts are exactly as before while the 1.5 s rule
fills the child's 20 s, and are counted as a reading is when it does not (10 Dec 2026). Second review: two
children sharing the reader's mic are refused by the reading's split check at the production thresholds (halves,
alternate pieces, by voice), and a picture-band reading has its own 5 s floor. Synthetic audio only (lark_synth's
hiss, lark_room's room and gains), never a real voice."""
from __future__ import annotations

import numpy as np
import pytest
from scipy.signal import butter, sosfilt

import autoteach
import enrol
import rollcall
import segments as S
import voice
from lark_room import DB, MICS, classroom, gated
from lark_synth import hiss
from test_multimic import BANDS, KA, KB, KC, BandEmbedder

EMB = {"ecapa": BandEmbedder()}
SR = S.SR
F = S.FRAME_S


def steady(seconds, seed, band):
    """A synthetic voice that speaks from end to end of each span it is switched on in (lark_synth.voice also pauses
    for phrases by itself, which would silence part of a 0.4 s word): band-limited hiss with a 4 Hz syllable ripple."""
    n = int(seconds * SR)
    x = sosfilt(butter(4, band, "bandpass", fs=SR, output="sos"), hiss(n, 1.0, seed).astype(np.float64))
    t = np.arange(n) / SR
    y = x * (0.6 + 0.4 * np.sin(2 * np.pi * 4.0 * t + seed) ** 2)
    return (0.1 * y / (np.std(y) + 1e-9)).astype(np.float32)


def room(seconds, speakers, teacher_words=()):
    """lark_room's classroom (each track's own hiss; the teacher at 0-10 s so the lapel's bleed is measured), with each
    child switched on in its spans and heard at lark_room's gains (0 dB at its mic, -12 dB next door, -20 dB further,
    -26 dB on the lapel). speakers: {child: (mic, spans, seed)}; teacher_words: spans the teacher speaks in."""
    tracks, _ = classroom(seconds, [(0, 10)], {})
    if teacher_words:
        v = gated(steady(seconds, 90, (150.0, 3000.0)), teacher_words)
        tracks["teacher"] += v
        tracks["room"] += DB(-10) * v
        for m in MICS:
            tracks[m] += DB(-18) * v
    for cid, (mic, spans, seed) in speakers.items():
        v = gated(steady(seconds, seed, BANDS[cid]), spans)
        tracks["teacher"] += DB(-26) * v
        tracks["room"] += DB(-14) * v
        i = MICS.index(mic)
        for j, m in enumerate(MICS):
            tracks[m] += DB((0, -12, -20, -20)[abs(i - j)]) * v
    return tracks, S.activity(tracks, use_silero=False)


def lines(start, n, on, off):
    """n spans of `on` seconds with `off` seconds between them."""
    return [(round(start + k * (on + off), 3), round(start + k * (on + off) + on, 3)) for k in range(n)]


def reading(tracks, act, a, b, part="script", s=rollcall.SETTINGS, sid=KA, prints=None, script="picture-03"):
    t = (sid, a, b, part, script) if part == "script" else (sid, a, b, part)
    return rollcall.enrol_parts(act, tracks, [t], EMB, prints, s=s)


def covers(st, t):
    return any(x[0][0] <= t < x[-1][1] for x in st)


def pieces(st):
    return [p for x in st for p in x]


# ------------------------------------------------------------------ (a) short picture-band lines
def test_five_short_lines_are_one_bridged_stretch_and_a_kept_reading():
    spans = lines(20.0, 5, 1.1, 0.5)                                    # 20.0-27.5 s
    tracks, act = room(60, {KA: ("mic1", spans, 21)})
    assert enrol.clean_windows(act, "mic1", 19.5, 29.0) == []          # the 1.5 s rule: not one window
    st = rollcall.script_stretches(act, "mic1", 19.5, 29.0)
    assert len(st) == 1 and len(st[0]) == 5, st                        # the four pauses bridged
    for t, e in pieces(st):                                            # each piece is one line, never a pause
        assert sum(1 for x, y in spans if t < y and e > x) == 1
    # a picture-band script at the PRODUCTION settings: its own 5 s floor keeps it
    groups, rows = reading(tracks, act, 19.5, 29.0)
    assert len(groups) == 1 and rows[0]["outcome"] == "group" and rows[0]["reason"] is None, rows
    assert 5.5 <= rows[0]["clean_s"] < 6.5 and groups[0]["reading"]["clean_s"] == rows[0]["clean_s"]  # no pause counted
    assert groups[0]["spans"] == [(st[0][0][0], st[0][-1][1])]         # one span to listen to, the whole reading
    assert rows[0]["split_cos"] >= 0.95 and groups[0]["score"] <= rows[0]["split_cos"]   # one voice, split too
    # ... and never by itself: autoteach's own 8 s
    d = autoteach.decide(groups[0]["reading"], groups[0]["vecs"], KA, {}, {}, shown="ecapa",
                         threshold=voice.threshold_for("ecapa"))
    assert d["why"] == "short" and not d["teach"]
    # the same five lines under a junior script keep the 8 s floor
    groups, rows = reading(tracks, act, 19.5, 29.0, script="junior-03")
    assert not groups and rows[0]["reason"] == "too_little_speech"


def test_the_picture_floor_is_for_picture_scripts_only():
    s = rollcall.SETTINGS
    assert rollcall.script_floor("picture-12") == s["picture_min_speech_s"] == 5.0
    assert rollcall.script_floor("junior-03") == rollcall.script_floor("teen-01") == s["script_min_speech_s"] == 8.0
    assert rollcall.script_floor(None) == 8.0                          # an older database: no script id, the 8 s floor
    assert s["picture_min_speech_s"] < autoteach.SETTINGS["clean_min_s"]          # so a short reading always waits


@pytest.mark.parametrize("n,on,kept", [(5, 1.1, True), (5, 1.5, True), (6, 1.1, True), (4, 1.1, False)])
def test_real_picture_script_shapes_at_the_production_floor(n, on, kept):
    """Picture scripts are 5 lines (picture-11..30) or 6 (01..10); read fluently they are kept for the teacher."""
    tracks, act = room(60, {KA: ("mic1", lines(20.0, n, on, 0.5), 21)})
    groups, rows = reading(tracks, act, 19.5, 20.0 + n * (on + 0.5) + 0.5, script="picture-12")
    assert bool(groups) == kept, rows
    if not kept:
        assert rows[0]["reason"] == "too_little_speech"


def test_a_picture_band_reading_passes_the_8_s_floor_and_a_read_part_of_it_still_does_not():
    spans = lines(20.0, 15, 1.1, 0.5)                                   # 20.0-43.5 s, 16.5 s of speech
    tracks, act = room(70, {KA: ("mic3", spans, 22)})
    groups, rows = reading(tracks, act, 19.5, 45.0)
    assert len(groups) == 1 and groups[0]["kind"] == "reading", rows
    assert 16.5 <= rows[0]["clean_s"] < 19.0 and groups[0]["enrol"]["windows"] >= 5
    assert enrol.clean_windows(act, "mic3", 19.5, 45.0) == []          # the 1.5 s rule: not one window
    groups, rows = reading(tracks, act, 19.5, 45.0, part="read")       # a read part: counted the same way since
    assert not groups and rows[0]["reason"] == "too_little_speech"     # 10 Dec 2026, and still under a roll
    assert 16.5 <= rows[0]["clean_s"] < 19.0 and rows[0]["rule"] == "bridged"   # call's own 20 s floor


# ------------------------------------------------------------------ (b) a beginner, word by word
@pytest.mark.parametrize("mic", ["mic1", "mic2", "mic3"])
def test_a_beginner_reading_word_by_word_is_kept(mic):
    spans = lines(20.0, 36, 0.4, 0.3)                                   # 20.0-45.2 s, 14.4 s of speech
    tracks, act = room(70, {KA: (mic, spans, 23)})
    if mic != "mic2":                                                   # (mic2's hiss "leads" the pauses: see below)
        assert enrol.clean_windows(act, mic, 19.5, 46.0) == []         # the 1.5 s rule: not one window
    groups, rows = reading(tracks, act, 19.5, 46.0)
    assert len(groups) == 1 and rows[0]["outcome"] == "group", rows
    assert rollcall.SETTINGS["script_min_speech_s"] <= rows[0]["clean_s"] < 19.0     # the 10.5 s of pauses not counted
    st = rollcall.script_stretches(act, mic, 19.5, 46.0)
    wins = rollcall.script_windows(st)
    assert len(wins) == groups[0]["enrol"]["windows"] >= 4
    for w in wins[:-1]:                                                 # about 3 s each, several words joined
        assert abs(sum(e - t for t, e in w) - 3.0) < 1e-6 and len(w) >= 5
    assert 1.5 <= sum(e - t for t, e in wins[-1]) < 4.5
    for t, e in pieces(st):                                             # a pause is never inside a piece
        assert any(x - 0.1 <= t and e <= y + 0.1 for x, y in spans)
    assert groups[0]["score"] > 0.95                                    # one voice over the joined windows


def test_a_gap_the_smoothing_closes_is_counted_a_bridged_pause_is_not():
    """What the docs say: a bridged pause (0.3 s between words) is never in a piece; a gap of under about 0.15 s of
    silence (0.2 s between lark_room's words, whose edges ramp over 50 ms) is closed by the smoothing and counted, as
    in every part."""
    w3 = lines(20.0, 19, 0.4, 0.3)
    tracks, act = room(60, {KA: ("mic1", w3, 23)})
    st = rollcall.script_stretches(act, "mic1", 19.5, 33.5)
    words = sum(e - t for t, e in pieces(st))
    assert len(pieces(st)) == 19 and words < 19 * 0.5                                    # the words only
    w2 = lines(20.0, 19, 0.4, 0.2)
    tracks, act = room(60, {KA: ("mic1", w2, 23)})
    st = rollcall.script_stretches(act, "mic1", 19.5, 32.0)
    got = sum(e - t for t, e in pieces(st))
    assert len(pieces(st)) < 19 and words + 0.5 < got <= w2[-1][1] - w2[0][0] + 0.1      # gaps closed, counted


def test_a_quiet_mic_reader_is_bridged_over_pauses_the_loudest_hiss_leads():
    """frame_leader compares raw levels: in a pause the activity smoothing closed, mic2 (the loudest hiss here) "leads"
    frames nobody speaks in. That is silence, not a classmate, and must not split the reading."""
    spans = lines(20.0, 36, 0.4, 0.3)
    tracks, act = room(70, {KA: ("mic3", spans, 23)})
    i, j = int(19.5 / F), int(46.0 / F)
    mics, who, _ = enrol.frame_leader(act, i, j)
    hiss_led = [k for k in range(len(who)) if who[k] >= 0 and mics[who[k]] != "mic3"]
    assert hiss_led, "the room gives no hiss-led frame: this test proves nothing"
    assert all(act["margin"][mics[who[k]]][i + k] < 3.0 for k in hiss_led)    # none of them is a sound
    st = rollcall.script_stretches(act, "mic3", 19.5, 46.0)
    assert len(st) <= 3 and sum(len(x) for x in st) >= 30


def test_a_reader_at_the_noisiest_mic_does_not_count_its_pauses():
    """The mirror case: a child at mic2 (the loudest hiss) "leads" the closed pauses by hiss alone. Those frames are
    pauses too: the same reading counts the same speech at every mic, and every piece is a word."""
    spans = lines(20.0, 36, 0.4, 0.3)
    got = {}
    for mic in ("mic1", "mic2", "mic3", "mic4"):
        tracks, act = room(70, {KA: (mic, spans, 23)})
        st = rollcall.script_stretches(act, mic, 19.5, 46.0)
        got[mic] = sum(e - t for t, e in pieces(st))
        assert sum(len(x) for x in st) >= 30, (mic, st)               # the pauses split it into words
    assert max(got.values()) - min(got.values()) < 0.5, got


# ------------------------------------------------------------------ (c) a classmate in a pause
def test_a_pause_another_mic_leads_in_is_not_bridged():
    two = [(20.0, 20.5), (21.0, 21.5)]                                  # two words, 0.5 s apart: 1.0 s together
    tracks, act = room(40, {KA: ("mic1", two, 24)})
    st = rollcall.script_stretches(act, "mic1", 19.5, 22.5)
    assert len(st) == 1 and len(st[0]) == 2                             # bridged: 1.0 s >= 0.8 s
    tracks, act = room(40, {KA: ("mic1", two, 24), KB: ("mic3", [(20.6, 20.9)], 25)})
    i = int(19.5 / F)
    mics, who, _ = enrol.frame_leader(act, i, int(22.5 / F))
    assert (who[int(20.6 / F) - i: int(20.9 / F) - i] == mics.index("mic3")).any()   # KB leads in the pause
    assert rollcall.script_stretches(act, "mic1", 19.5, 22.5) == []    # not bridged: each word alone is too short


def test_a_reading_with_a_classmate_in_its_pauses_is_split_there_and_keeps_only_the_child():
    spans = lines(20.0, 15, 1.1, 0.5)
    words = [(x + 1.2, x + 1.45) for x, _ in spans[2:13:3]]             # KB says a word in four of the pauses
    tracks, act = room(70, {KA: ("mic1", spans, 26), KB: ("mic3", words, 27)})
    st = rollcall.script_stretches(act, "mic1", 19.5, 45.0)
    assert len(st) == 5 and not any(covers(st, (x + y) / 2) for x, y in words), st
    for t, e in pieces(st):
        assert not any(t < y and e > x for x, y in words)               # none of KB's speech in a piece
    groups, rows = reading(tracks, act, 19.5, 45.0)
    assert len(groups) == 1 and rows[0]["mic"] == "mic1", rows
    ka = BandEmbedder().embed(tracks["mic1"][int(20.1 * SR): int(21.0 * SR)])
    assert float(groups[0]["vec"] @ ka) > 0.98                         # KA's voice, not a blend


# ------------------------------------------------------------------ (d) the teacher in a pause
def test_teacher_speech_in_a_pause_is_not_bridged_and_not_counted():
    two = [(20.0, 20.5), (21.0, 21.5)]
    tracks, act = room(40, {KA: ("mic1", two, 24)}, teacher_words=[(20.6, 20.9)])
    assert act["teacher"][int(20.65 / F): int(20.85 / F)].all()        # the lapel says: the teacher
    assert rollcall.script_stretches(act, "mic1", 19.5, 22.5) == []
    spans = lines(20.0, 15, 1.1, 0.5)
    said = [(x + 1.2, x + 1.45) for x, _ in spans[1:14:4]]              # the teacher speaks in four of the pauses
    tracks, act = room(70, {KA: ("mic1", spans, 26)}, teacher_words=said)
    st = rollcall.script_stretches(act, "mic1", 19.5, 45.0)
    assert len(st) == 5 and not any(covers(st, (x + y) / 2) for x, y in said), st
    T = act["teacher"]
    for t, e in pieces(st):
        assert not T[int(round(t / F)): int(round(e / F))].any()       # no teacher frame is counted
    _, rows = reading(tracks, act, 19.5, 45.0)
    clean = sum(e - t for t, e in pieces(st))
    assert rows[0]["clean_s"] == round(clean, 1) and rows[0]["outcome"] == "group"


# ------------------------------------------------------------------ (e) read / talk exactly as before
def test_read_and_talk_parts_are_exactly_the_old_computation():
    tracks, act = room(120, {KA: ("mic2", [(20, 50), (52, 95)], 21)})
    old_lines = lines(100.0, 5, 1.1, 0.5)
    tracks2, act2 = room(120, {KA: ("mic2", old_lines, 21)})
    for tr, ac, turns in ((tracks, act, [(KA, 20.0, 51.0, "read"), (KA, 51.5, 96.0, "talk")]),
                          (tracks2, act2, [(KA, 99.5, 108.0, "read")])):
        groups, rows = rollcall.enrol_parts(ac, tr, turns, EMB)
        old = [enrol.clean_windows(ac, "mic2", a, b) for _, a, b, _ in turns]
        if not any(old):
            # under the roll call's floor by the old rule: counted as a reading is (below), and 5 lines are still
            # far under 20 s
            assert not groups and all(r["reason"] == "too_little_speech" and r["rule"] == "bridged" for r in rows)
            continue
        assert [r["clean_s"] for r in rows] == [round(sum(e - t for t, e in w), 1) for w in old]
        assert all("rule" not in r and "split" not in r for r in rows)
        wins = [(t, e, k) for k, w in enumerate(old) for t, e in w]
        V = np.array([voice.unit(np.asarray(BandEmbedder().embed(tr["mic2"][int(t * SR): int(e * SR)]), dtype=np.float64))
                      for t, e, _ in wins])
        w = np.array([e - t for t, e, _ in wins])
        mean = voice.unit((V * w[:, None]).sum(axis=0))
        g = groups[0]
        assert np.array_equal(g["vec"], mean) and g["score"] == round(float(np.median(V @ mean)), 3)
        assert g["spans"] == [(t, e) for t, e, _ in wins] and g["enrol"]["windows"] == len(wins)
        assert g["seconds"] == round(sum(e - t for t, e, _ in wins), 1)
        k = np.array([k for _, _, k in wins])
        for n, p in enumerate(g["parts"]):
            assert p["seconds"] == round(float(w[k == n].sum()), 1)
            assert np.array_equal(p["vecs"]["ecapa"], voice.unit((V[k == n] * w[k == n][:, None]).sum(axis=0)))


# ------------------------------------------------------------------ (f) two children
def test_two_children_taking_turns_at_two_mics_is_still_mic_unclear():
    ka = lines(20.0, 10, 1.1, 1.7)                                      # KA and KB, a line each in turn
    kb = [(x + 1.4, y + 1.4) for x, y in ka]
    tracks, act = room(70, {KA: ("mic1", ka, 21), KB: ("mic3", kb, 27)})
    groups, rows = reading(tracks, act, 19.5, 49.0)
    assert not groups and rows[0]["reason"] == "mic_unclear" and rows[0]["share"] < 0.6


def _slots(n, on, off, theirs):
    """n word or line slots; (KA's, KC's) by `theirs(k)` (True = KC says slot k)."""
    w = lines(20.0, n, on, off)
    return [x for k, x in enumerate(w) if not theirs(k)], [x for k, x in enumerate(w) if theirs(k)]


_RNG = np.random.default_rng(5)
_RANDOM = set(_RNG.choice(36, 9, replace=False).tolist())
MIC_MATES = {   # KA tapped; KC sits at the SAME mic (4 mics, about 7 children): every case the review found, and more
    "one_then_the_other": ("mic2", (lines(20.0, 8, 1.1, 0.5), lines(33.0, 8, 1.1, 0.5))),
    "a_third_then_the_rest": ("mic2", (lines(20.0, 5, 1.1, 0.5), lines(28.5, 11, 1.1, 0.5))),
    "alternate_words": ("mic1", _slots(38, 0.4, 0.3, lambda k: k % 2 == 1)),
    "alternate_lines": ("mic3", _slots(16, 1.1, 0.5, lambda k: k % 2 == 1)),
    "every_4th_word": ("mic1", _slots(36, 0.4, 0.3, lambda k: k % 4 == 3)),
    "every_3rd_word": ("mic1", _slots(36, 0.4, 0.3, lambda k: k % 3 == 2)),
    "a_quarter_at_random": ("mic1", _slots(36, 0.4, 0.3, lambda k: k in _RANDOM)),
}


@pytest.mark.parametrize("case", sorted(MIC_MATES))
def test_two_children_at_one_mic_are_refused_at_the_production_thresholds(case):
    """Review, 1 Dec 2026: a bridge joins whatever the reader's mic hears, so a mic-mate's words end up in every 3 s
    window and the window check reads one voice. The reading's split check refuses it at the real one_voice_min
    (0.55), with no setting changed; the old 1.5 s rule refused these too (it found no window at all)."""
    assert enrol.SETTINGS["one_voice_min"] == 0.55                     # the production bar, nothing patched
    mic, (ka, kc) = MIC_MATES[case]
    tracks, act = room(70, {KA: (mic, ka, 21), KC: (mic, kc, 25)})
    assert enrol.clean_windows(act, mic, 19.5, 46.5) == []             # the old rule: too_little_speech
    groups, rows = reading(tracks, act, 19.5, 46.5)
    assert not groups and rows[0]["reason"] == "not_one_voice" and rows[0]["mic"] == mic, rows
    assert rows[0]["split"] in ("halves", "alternate", "by_voice")
    assert rows[0]["split_cos"] < enrol.SETTINGS["one_voice_min"]
    name, cos = rollcall.script_split(tracks[mic], rollcall.script_stretches(act, mic, 19.5, 46.5), EMB["ecapa"])
    assert (name, round(cos, 3)) == (rows[0]["split"], rows[0]["split_cos"])          # deterministic
    # no group: nothing reaches autoteach, so no reading of two children teaches anything


def test_a_mic_mate_saying_every_4th_word_passes_the_window_check_and_not_the_split():
    """The review's P3: the window check alone reads one voice (the review found autoteach would then teach it as
    KA's); the split check refuses the reading before any group is made."""
    mic, (ka, kc) = MIC_MATES["every_4th_word"]
    tracks, act = room(70, {KA: (mic, ka, 21), KC: (mic, kc, 25)})
    st = rollcall.script_stretches(act, mic, 19.5, 46.5)
    wins = rollcall.script_windows(st)
    V = np.array([voice.unit(BandEmbedder().embed(rollcall._clip(tracks[mic], w))) for w in wins])
    m = voice.unit(V.sum(axis=0))
    assert float(np.median(V @ m)) > 0.95                              # the window check alone sees one voice
    groups, rows = reading(tracks, act, 19.5, 46.5)
    assert not groups and rows[0]["reason"] == "not_one_voice" and rows[0]["split"] == "by_voice"


def test_one_reader_passes_every_split_and_its_one_voice_is_the_weakest_figure():
    for spans, mic in ((lines(20.0, 36, 0.4, 0.3), "mic1"), (lines(20.0, 15, 1.1, 0.5), "mic3")):
        tracks, act = room(70, {KA: (mic, spans, 23)})
        groups, rows = reading(tracks, act, 19.5, 46.0)
        assert groups and rows[0]["split"] in ("halves", "alternate", "by_voice") and rows[0]["split_cos"] > 0.95
        g = groups[0]
        assert g["score"] == g["reading"]["one_voice"] == g["enrol"]["one_voice"] <= rows[0]["split_cos"] + 1e-3


def test_a_split_between_the_two_bars_is_kept_for_the_teacher_but_never_teaches_itself(monkeypatch):
    """A split at 0.60 passes enrol's 0.55 (kept, the teacher listens) and is the reading's one-voice figure, so
    autoteach's own 0.65 holds it back."""
    tracks, act = room(70, {KA: ("mic1", lines(20.0, 36, 0.4, 0.3), 23)})
    monkeypatch.setattr(rollcall, "script_split", lambda *a, **k: ("alternate", 0.60))
    groups, rows = reading(tracks, act, 19.5, 46.0)
    assert groups and groups[0]["reading"]["one_voice"] == 0.6 and rows[0]["split_cos"] == 0.6
    d = autoteach.decide(groups[0]["reading"], groups[0]["vecs"], KA, {}, {}, shown="ecapa",
                         threshold=voice.threshold_for("ecapa"))
    assert d["why"] == "not_one_voice" and not d["teach"]
    monkeypatch.setattr(rollcall, "script_split", lambda *a, **k: ("halves", 0.54))
    groups, rows = reading(tracks, act, 19.5, 46.0)
    assert not groups and rows[0]["reason"] == "not_one_voice" and rows[0]["split"] == "halves"
    monkeypatch.setattr(rollcall, "script_split", lambda *a, **k: (None, None))       # nothing could be split
    groups, rows = reading(tracks, act, 19.5, 46.0)
    assert not groups and rows[0]["reason"] == "not_one_voice" and "split" not in rows[0]


def test_a_reading_whose_window_check_refuses_never_reaches_the_split(monkeypatch):
    calls = []
    monkeypatch.setattr(rollcall, "script_split", lambda *a, **k: calls.append(1) or ("halves", 1.0))
    monkeypatch.setitem(enrol.SETTINGS, "one_voice_min", 1.01)
    tracks, act = room(70, {KA: ("mic1", lines(20.0, 36, 0.4, 0.3), 23)})
    groups, rows = reading(tracks, act, 19.5, 46.0)
    assert not groups and rows[0]["reason"] == "not_one_voice" and not calls


def test_read_and_talk_parts_are_never_split(monkeypatch):
    monkeypatch.setattr(rollcall, "script_split", lambda *a, **k: (_ for _ in ()).throw(AssertionError("split")))
    tracks, act = room(120, {KA: ("mic2", [(20, 50), (52, 95)], 21)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 20.0, 51.0, "read"), (KA, 51.5, 96.0, "talk")], EMB)
    assert groups and all("split" not in r for r in rows)


# ------------------------------------------------------------------ (g) a roll call read with pauses (10 Dec 2026)
# Production, lessons of 3-9 Dec 2026: 24 of 67 roll-call parts were refused too_little_speech with the child heard
# for 15-45 s at their own mic (share 0.9 and over). A young child reads and answers word by word; enrol.clean_windows
# wants an unbroken 1.5 s. When that rule leaves a child's roll call under its 20 s, the parts are counted as a
# reading is, split check included.
WORDS_READ = lines(20.0, 40, 0.4, 0.3)         # 20.0-47.7 s: 16 s of speech, a word at a time
WORDS_TALK = lines(55.0, 30, 0.6, 0.4)         # 55.0-84.6 s: 18 s of speech, short answers
ROLL = [(KA, 19.5, 49.0, "read"), (KA, 54.5, 86.0, "talk")]


def test_a_roll_call_read_word_by_word_lands_with_one_sample_per_part():
    tracks, act = room(100, {KA: ("mic1", WORDS_READ + WORDS_TALK, 23)})
    assert enrol.clean_windows(act, "mic1", 19.5, 49.0) == []          # until 10 Dec 2026: too_little_speech
    groups, rows = rollcall.enrol_parts(act, tracks, ROLL, EMB)
    assert len(groups) == 1, rows
    g = groups[0]
    assert g["suggested"] == KA and g["kind"] == "roll_call" and g["roll_call"] is True
    assert [p["part"] for p in g["parts"]] == ["read", "talk"]
    assert 15.0 <= g["parts"][0]["seconds"] < 19.0 and 17.0 <= g["parts"][1]["seconds"] < 22.0   # pauses not counted
    assert g["seconds"] >= rollcall.SETTINGS["min_speech_s"] and g["score"] > 0.9
    for r in rows:
        assert r["outcome"] == "group" and r["rule"] == "bridged" and r["mic"] == "mic1"
        assert r["split"] in ("halves", "alternate", "by_voice") and r["split_cos"] > 0.9
    for t, e in g["spans"]:                                             # only where the child speaks
        assert any(x - 0.7 <= t and e <= y + 0.7 for x, y in ((20.0, 47.7), (55.0, 84.6)))


def test_a_roll_call_the_old_rule_fills_is_left_exactly_as_it_was():
    tracks, act = room(120, {KA: ("mic2", [(20, 50), (52, 95)], 21)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 20.0, 51.0, "read"), (KA, 51.5, 96.0, "talk")], EMB)
    assert groups and all("rule" not in r and "split" not in r for r in rows)
    assert groups[0]["spans"] == [w for _, a, b, _ in [(KA, 20.0, 51.0, "read"), (KA, 51.5, 96.0, "talk")]
                                  for w in enrol.clean_windows(act, "mic2", a, b)]


def test_a_bridged_roll_call_keeps_the_20_s_floor():
    read, talk = lines(20.0, 30, 0.4, 0.3), lines(55.0, 8, 0.6, 0.4)    # 12 s + 4.8 s of speech: under 20 s
    tracks, act = room(100, {KA: ("mic1", read + talk, 23)})
    groups, rows = rollcall.enrol_parts(act, tracks, ROLL, EMB)
    assert not groups and [r["reason"] for r in rows] == ["too_little_speech", "too_little_speech"], rows
    assert 11.0 <= rows[0]["clean_s"] < 15.0 and 4.0 <= rows[1]["clean_s"] < 7.0
    assert all(r["rule"] == "bridged" for r in rows)


def test_a_part_with_nothing_in_it_keeps_its_reason_and_the_other_part_lands():
    long_talk = lines(55.0, 40, 0.6, 0.4)                               # 24 s of speech; the read part is silent
    tracks, act = room(110, {KA: ("mic1", long_talk, 23)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.5, 49.0, "read"), (KA, 54.5, 96.0, "talk")], EMB)
    # the silent read part hears nobody: it is no_mic_heard before any counting, as before
    assert rows[0]["reason"] == "no_mic_heard" and rows[0]["outcome"] == "refused"
    assert len(groups) == 1 and [p["part"] for p in groups[0]["parts"]] == ["talk"]
    assert rows[1]["outcome"] == "group" and rows[1]["rule"] == "bridged"


@pytest.mark.parametrize("case", ["alternate_words", "every_4th_word", "a_quarter_at_random"])
def test_two_children_at_one_mic_in_a_bridged_roll_call_are_not_one_voice(case):
    """A bridge joins whatever the child's mic hears, so a bridged roll call is split as a reading is."""
    mic, (ka, kc) = MIC_MATES[case]
    talk_a, talk_c = [(x + 35.0, y + 35.0) for x, y in ka], [(x + 35.0, y + 35.0) for x, y in kc]
    tracks, act = room(100, {KA: (mic, ka + talk_a, 21), KC: (mic, kc + talk_c, 25)})
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.5, 46.5, "read"), (KA, 54.5, 81.5, "talk")], EMB)
    assert not groups and all(r["reason"] == "not_one_voice" and r["rule"] == "bridged" for r in rows), rows
    assert any(r.get("split_cos") is not None and r["split_cos"] < enrol.SETTINGS["one_voice_min"] for r in rows)


def test_the_teachers_question_inside_a_bridged_talk_part_is_left_out():
    talk = lines(55.0, 16, 0.6, 0.4) + lines(76.0, 20, 0.6, 0.4)        # the teacher asks at 71.2-75.5 s
    tracks, act = room(110, {KA: ("mic1", WORDS_READ + talk, 23)}, teacher_words=[(71.2, 75.5)])
    groups, rows = rollcall.enrol_parts(act, tracks, [(KA, 19.5, 49.0, "read"), (KA, 54.5, 97.0, "talk")], EMB)
    assert len(groups) == 1 and all(r["rule"] == "bridged" for r in rows), rows
    for t, e in groups[0]["spans"]:
        assert e <= 71.6 or t >= 75.1                                   # no stretch runs across the question
        assert act["teacher"][int(t / F): int(e / F)].mean() < 0.05


def test_a_word_by_word_reading_by_another_child_still_sounds_like_them():
    spans = lines(20.0, 36, 0.4, 0.3)
    tracks, act = room(70, {KB: ("mic1", spans, 28)})                  # KB reads; the teacher tapped KA
    kb = BandEmbedder().embed(tracks["mic1"][int(20.0 * SR): int(20.4 * SR)])
    ka = BandEmbedder().embed(steady(2.0, 3, BANDS[KA]))
    groups, rows = reading(tracks, act, 19.5, 46.0, prints={"ecapa": {KB: [kb], KA: [ka]}})
    assert groups[0]["suggested"] == KA and groups[0]["sounds_like"] == KB and rows[0]["sounds_like"] == KB
