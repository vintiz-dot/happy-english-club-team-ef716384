"""align.align_files: a Lark file that does not line up with the room but is, by the transmitter's own names, the
next (or previous) part of a recording whose other part did, is placed by that part (10 Dec 2026).

The case: SKY 1, 8 Dec 2026. The laptop's room track stalled again and again in the first 32 minutes (the recorder
filled silence in; about 16 of its first 36 half-minute chunks were digital silence), so the first 30-minute file of
all four transmitters was left out as windows_disagree and 17 to 33 minutes of every mic never reached the report.
Synthetic audio only."""
from __future__ import annotations

import numpy as np
import pytest

import align
from lark_synth import hiss, voice
from test_align import SR, lesson, room_and_mic

PART = 200  # seconds: the length the pretend transmitter cuts its recording at


def lark_files(lengths_s, serial=46, start_min=17 * 60 + 31, tx="H3L7", date="20261208"):
    """The import's file list for parts joined end to end, named as a Lark transmitter names them."""
    files, off, minute = [], 0.0, float(start_min)
    for i, d in enumerate(lengths_s):
        hh, mm = int(minute) // 60, int(minute) % 60
        files.append({"name": f"{date}_{hh:02d}{mm:02d}_{serial + i:04d}_32Float_{tx}.wav",
                      "offset_ms": round(off * 1000), "duration_ms": round(d * 1000)})
        off += d
        minute += d / 60.0
    return files


def broken_room(room, a_s, b_s, seed=5):
    """The room track between a_s and b_s as a stalling laptop leaves it: silence filled in, with stretches of sound
    that belong somewhere else in between."""
    out = room.copy()
    other = (0.5 * voice(b_s - a_s, SR, seed + 90) + hiss(int((b_s - a_s) * SR), 0.003, seed)).astype(np.float32)
    for k, t in enumerate(np.arange(0.0, b_s - a_s, 15.0)):
        if k % 2 == 0:
            other[int(t * SR): int((t + 15.0) * SR)] = 0.0
    out[int(a_s * SR): int(b_s * SR)] = other[: int(b_s * SR) - int(a_s * SR)]
    return out


def split(mic, lengths_s):
    cuts = np.cumsum([int(d * SR) for d in lengths_s])[:-1]
    return [len(p) / SR for p in np.split(mic, cuts)]


def take(offset=30.0, broken=(0.0, 175.0), parts=(PART, PART, PART), **names):
    """A transmitter switched on `offset` s before the room recording, its recording cut into parts; the room
    broken between `broken`. Returns room, track, files."""
    room, mic = room_and_mic(offset, 0.0, claps=False)
    if broken:
        room = broken_room(room, *broken)
    lens = list(parts) + [len(mic) / SR - sum(parts)]
    return room, mic, lark_files(split(mic, lens), **names)


def level(v):
    return np.sqrt(np.mean(v[: len(v) // 80 * 80].reshape(-1, 80) ** 2, axis=1))


def at_mic():
    t, k1, k2, _, _ = lesson(600, False, 0)
    return 0.5 * t + 1.0 * k1 + 0.1 * k2


# ------------------------------------------------------------------ the names
def test_the_real_names_of_8_dec_read_as_one_take():
    a = {"name": "20261208_1731_0046_32Float_H3L7.wav", "offset_ms": 0, "duration_ms": 1800150}
    b = {"name": "20261208_1801_0047_32Float_H3L7.wav", "offset_ms": 1800150, "duration_ms": 1800150}
    c = {"name": "20261208_1831_0048_32Float_H3L7.wav", "offset_ms": 3600300, "duration_ms": 1800150}
    d = {"name": "20261208_1901_0049_32Float_H3L7.wav", "offset_ms": 5400450, "duration_ms": 278190}
    lens = align.part_lengths([a, b, c, d])
    assert lens == [1800150.0]
    assert align.continues(a, b, lens) and align.continues(b, c, lens) and align.continues(c, d, lens)
    assert not align.continues(b, a, lens) and not align.continues(a, c, lens)
    assert align.lark_name(a["name"]) == ("20261208", 17 * 60 + 31, 46, "32float_h3l7.wav")
    assert align.lark_name("students-mic-c7986840.wav") is None and align.lark_name(None) is None


def test_a_recording_stopped_by_hand_is_not_continued():
    """Mars, 9 Dec 2026, transmitter 3: switched on and off four times in a minute before the lesson. The next file
    starts when a person pressed the button, not where the last one ended."""
    files = [{"name": "20261209_1932_0057_32Float_5T79.wav", "offset_ms": 0, "duration_ms": 2750},
             {"name": "20261209_1932_0058_32Float_5T79.wav", "offset_ms": 2750, "duration_ms": 2530},
             {"name": "20261209_1933_0060_32Float_5T79.wav", "offset_ms": 8800, "duration_ms": 1980},
             {"name": "20261209_1933_0061_32Float_5T79.wav", "offset_ms": 10780, "duration_ms": 1800150},
             {"name": "20261209_2003_0062_32Float_5T79.wav", "offset_ms": 1810930, "duration_ms": 1800150},
             {"name": "20261209_2033_0063_32Float_5T79.wav", "offset_ms": 3611080, "duration_ms": 1641750},
             {"name": "20261209_2101_0064_32Float_5T79.wav", "offset_ms": 5252830, "duration_ms": 12100}]
    lens = align.part_lengths(files)
    assert lens == [1800150.0]
    got = [align.continues(files[i], files[i + 1], lens) for i in range(len(files) - 1)]
    assert got == [False, False, False, True, True, False]


@pytest.mark.parametrize("change,why", [
    ({"name": "20261208_1801_0048_32Float_H3L7.wav"}, "a serial is missing between them"),
    ({"name": "20261208_1801_0047_32Float_5T79.wav"}, "another transmitter"),
    ({"name": "20261209_1801_0047_32Float_H3L7.wav"}, "another day"),
    ({"name": "20261208_1841_0047_32Float_H3L7.wav"}, "named 70 minutes later, not 30"),
    ({"name": "ZOOM0047.WAV"}, "not a Lark name"),
    ({"offset_ms": 1900000}, "not joined end to end"),
])
def test_what_is_not_the_next_part(change, why):
    a = {"name": "20261208_1731_0046_32Float_H3L7.wav", "offset_ms": 0, "duration_ms": 1800150}
    b = dict({"name": "20261208_1801_0047_32Float_H3L7.wav", "offset_ms": 1800150, "duration_ms": 1800150}, **change)
    assert align.continues(a, {"name": "20261208_1801_0047_32Float_H3L7.wav", "offset_ms": 1800150,
                               "duration_ms": 1800150}, [1800150.0])
    assert not align.continues(a, b, [1800150.0]), why
    assert not align.continues(a, b, []), "no part length known"


def test_part_lengths_need_two_files_of_one_length():
    f = lambda d: {"name": "x", "offset_ms": 0, "duration_ms": d}  # noqa: E731
    assert align.part_lengths([f(1800150), f(1176890)]) == []
    assert align.part_lengths([f(1800150), f(1800160), f(908490)]) == [1800150.0, 1800160.0]
    assert align.part_lengths([f(2750), f(2750)]) == []          # two stray seconds are not a part length
    assert align.part_lengths([f(None), {"name": "y"}, "junk"]) == []


# ------------------------------------------------------------------ the lesson
def test_the_first_part_follows_the_part_that_lined_up():
    room, track, files = take()
    f = align.align_files("mic1", room, track, SR, files)
    assert f.ok and f.method == "per-file", f
    first = f.files[0]
    assert first["ok"] and first["same_take"] is True and first["reason"] is None
    assert first["left_out_reason"] in ("windows_disagree", "too_few_shared_windows", "no_first_guess")
    assert first["room_from_s"] == pytest.approx(-30.0, abs=0.1) and first["room_to_s"] == pytest.approx(170.0, abs=1.1)
    assert [ln["ok"] for ln in f.files][:3] == [True, True, True]
    assert not any(ln.get("same_take") for ln in f.files[1:3])
    # the 35 s the transmitter recorded after its third part: too short to line up alone, placed by its take too
    assert f.files[3]["ok"] and f.files[3]["same_take"] is True and f.files[3]["left_out_reason"] == "track_too_short"
    assert abs(float(f.mic_time(590.0)) - 620.0) < 0.02
    # the mic is 30 s ahead of the room all along: also where the room had nothing to line up against
    for t in (5.0, 60.0, 120.0, 169.0, 170.5, 300.0):
        assert abs(float(f.mic_time(t)) - (t + 30.0)) < 0.02, t
    y, cov = align.apply(track, SR, f, len(room))
    assert cov[:560].all()
    a, b = 20 * SR, 160 * SR
    assert np.corrcoef(level(y[a:b]), level(at_mic()[a:b]))[0, 1] > 0.97


def test_before_this_the_first_part_was_left_out():
    """The same lesson with names that say nothing (and so every lesson before 10 Dec 2026)."""
    room, track, files = take()
    for i, fl in enumerate(files):
        fl["name"] = f"F{i:04d}.WAV"
    f = align.align_files("mic1", room, track, SR, files)
    assert f.ok and not f.files[0]["ok"] and "same_take" not in f.files[0]
    assert isinstance(f.files[0].get("windows"), int) and isinstance(f.files[0].get("agreeing"), int)
    assert f.files[0]["agreeing"] <= f.files[0]["windows"]
    assert np.isnan(f.mic_time(100.0))


def test_two_parts_in_a_row_follow_one_after_the_other():
    room, track, files = take(broken=(0.0, 375.0))
    f = align.align_files("mic2", room, track, SR, files)
    assert f.ok, f
    assert [bool(ln.get("same_take")) for ln in f.files][:3] == [True, True, False]
    assert f.files[2]["ok"] and not f.files[2].get("same_take")
    for t in (50.0, 169.0, 171.0, 300.0, 369.0, 371.0, 500.0):
        assert abs(float(f.mic_time(t)) - (t + 30.0)) < 0.02, t


def test_a_later_part_follows_the_part_before_it():
    room, track, files = take(broken=(372.0, 600.0))
    f = align.align_files("mic3", room, track, SR, files)
    assert f.ok, f
    assert f.files[0]["ok"] and f.files[1]["ok"] and not f.files[0].get("same_take")
    assert f.files[2]["ok"] and f.files[2]["same_take"] is True
    for t in (100.0, 369.0, 371.0, 450.0, 560.0):
        assert abs(float(f.mic_time(t)) - (t + 30.0)) < 0.02, t


def test_a_first_file_stopped_by_hand_still_waits_for_the_teacher():
    """Its length is no part length: where the next file begins says nothing about where this one ended."""
    room, track, files = take(parts=(150, PART, PART))
    f = align.align_files("mic1", room, track, SR, files)
    assert f.ok and not f.files[0]["ok"] and f.files[0]["reason"] and "same_take" not in f.files[0]
    assert f.files[1]["ok"] and f.files[2]["ok"]


def test_the_part_length_can_come_from_the_lessons_other_transmitters():
    """A transmitter with one full part and a short last one: alone it shows no part length."""
    room, track, files = take(parts=(PART,), broken=(0.0, 175.0))
    assert len(files) == 2 and align.part_lengths(files) == []
    alone = align.align_files("mic4", room, track, SR, files)
    assert not alone.files[0]["ok"]
    with_others = align.align_files("mic4", room, track, SR, files, lengths=[PART * 1000.0])
    assert with_others.files[0]["ok"] and with_others.files[0]["same_take"] is True
    assert abs(float(with_others.mic_time(100.0)) - 130.0) < 0.02


def test_a_stray_file_between_the_parts_is_still_left_out():
    """A file from somewhere else carries the next serial only by chance, and never a part's length."""
    room, mic = room_and_mic(30.0, 0.0, claps=False)
    wrong = (voice(120, SR, 99) + hiss(120 * SR, 0.004, 11)).astype(np.float32)
    cut = PART * SR
    track = np.concatenate([mic[:cut], wrong, mic[cut: 2 * cut], mic[2 * cut:]]).astype(np.float32)
    files = lark_files([PART, 120.0, PART, (len(mic) - 2 * cut) / SR])
    f = align.align_files("mic1", room, track, SR, files)
    assert f.ok and [ln["ok"] for ln in f.files][:3] == [True, False, True], f.files
    assert "same_take" not in f.files[1]
    assert abs(float(f.mic_time(100.0)) - 130.0) < 0.01
    assert abs(float(f.mic_time(300.0)) - (120.0 + 330.0)) < 0.01


def test_a_part_wholly_before_the_room_recording_is_not_taken():
    room, track, files = take(offset=230.0, broken=None, parts=(PART, PART, PART))
    f = align.align_files("mic1", room, track, SR, files)
    assert f.ok and not f.files[0]["ok"] and f.files[0]["reason"] == "outside_the_room_recording"
    assert "same_take" not in f.files[0]
    assert f.files[1]["ok"]


def test_a_file_the_teacher_deleted_is_never_taken_back():
    room, track, files = take()
    files[0]["excluded"] = "deleted_by_teacher"
    f = align.align_files("mic1", room, track, SR, files)
    assert f.ok and not f.files[0]["ok"] and f.files[0]["reason"] == "deleted_by_teacher"
    assert np.isnan(f.mic_time(100.0))


def test_parts_that_line_up_alone_are_left_exactly_as_they_were():
    room, track, files = take(broken=None)
    plain = [dict(fl, name=f"F{i:04d}.WAV") for i, fl in enumerate(files)]
    a = align.align_files("mic1", room, track, SR, files)
    b = align.align_files("mic1", room, track, SR, plain)
    assert a.ok and all(ln["ok"] for ln in a.files[:3]) and not any(ln.get("same_take") for ln in a.files[:3])
    strip = lambda lines: [{k: v for k, v in ln.items() if k != "file"} for ln in lines]  # noqa: E731
    assert strip(a.files[:3]) == strip(b.files[:3])
    assert [(p[0], p[1], p[2]) for p in a.pieces[:3]] == [(p[0], p[1], p[2]) for p in b.pieces]
    for t in (10.0, 250.0, 500.0):
        assert float(a.mic_time(t)) == float(b.mic_time(t))
