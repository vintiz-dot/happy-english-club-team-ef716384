"""A daily reading's clean speech (review, 1 Dec 2026): short picture-band lines and a beginner's word-by-word reading
count, through short stretches (0.8 s) and pauses of up to 0.6 s bridged on the child's mic; a bridge never crosses a
classmate leading at another mic or the teacher; pauses are never counted; the voice vector comes from 3 s windows of
the reading's speech joined in order; the read / talk parts are exactly as before. Synthetic audio only (lark_synth's
hiss, lark_room's room and gains), never a real voice."""
from __future__ import annotations

import numpy as np
import pytest
from scipy.signal import butter, sosfilt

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


def reading(tracks, act, a, b, part="script", s=rollcall.SETTINGS, sid=KA, prints=None):
    t = (sid, a, b, part, "picture-03") if part == "script" else (sid, a, b, part)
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
    # the 8 s floor is its own rule (five lines hold 5.5 s); with it set lower, the stretches alone decide
    groups, rows = reading(tracks, act, 19.5, 29.0, s=dict(rollcall.SETTINGS, script_min_speech_s=5.0))
    assert len(groups) == 1 and rows[0]["outcome"] == "group" and rows[0]["reason"] is None, rows
    assert 5.5 <= rows[0]["clean_s"] < 6.5 and groups[0]["reading"]["clean_s"] == rows[0]["clean_s"]  # no pause counted
    assert groups[0]["spans"] == [(st[0][0][0], st[0][-1][1])]         # one span to listen to, the whole reading


def test_a_picture_band_reading_passes_the_8_s_floor_and_a_read_part_of_it_still_does_not():
    spans = lines(20.0, 15, 1.1, 0.5)                                   # 20.0-43.5 s, 16.5 s of speech
    tracks, act = room(70, {KA: ("mic3", spans, 22)})
    groups, rows = reading(tracks, act, 19.5, 45.0)
    assert len(groups) == 1 and groups[0]["kind"] == "reading", rows
    assert 16.5 <= rows[0]["clean_s"] < 19.0 and groups[0]["enrol"]["windows"] >= 5
    groups, rows = reading(tracks, act, 19.5, 45.0, part="read")       # read / talk keep the 1.5 s rule
    assert not groups and rows[0]["reason"] == "too_little_speech" and rows[0]["clean_s"] == 0.0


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
        assert [r["clean_s"] for r in rows] == [round(sum(e - t for t, e in w), 1) for w in old]
        if not any(old):
            assert not groups and all(r["reason"] == "too_little_speech" for r in rows)
            continue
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


def test_two_children_at_one_mic_are_not_one_voice(monkeypatch):
    monkeypatch.setitem(enrol.SETTINGS, "one_voice_min", 0.8)
    tracks, act = room(70, {KA: ("mic2", lines(20.0, 8, 1.1, 0.5), 21), KC: ("mic2", lines(33.0, 8, 1.1, 0.5), 25)})
    groups, rows = reading(tracks, act, 19.5, 46.0)
    assert not groups and rows[0]["reason"] == "not_one_voice"


def test_a_word_by_word_reading_by_another_child_still_sounds_like_them():
    spans = lines(20.0, 36, 0.4, 0.3)
    tracks, act = room(70, {KB: ("mic1", spans, 28)})                  # KB reads; the teacher tapped KA
    kb = BandEmbedder().embed(tracks["mic1"][int(20.0 * SR): int(20.4 * SR)])
    ka = BandEmbedder().embed(steady(2.0, 3, BANDS[KA]))
    groups, rows = reading(tracks, act, 19.5, 46.0, prints={"ecapa": {KB: [kb], KA: [ka]}})
    assert groups[0]["suggested"] == KA and groups[0]["sounds_like"] == KB and rows[0]["sounds_like"] == KB
