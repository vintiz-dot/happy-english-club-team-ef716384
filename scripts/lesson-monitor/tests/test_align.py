"""align.py on synthetic audio: known offsets, drifts, levels; claps; a track that shares nothing is rejected."""
from __future__ import annotations

import numpy as np
import pytest

import align
from lark_synth import hiss, on_mic_clock, place, three_claps, voice

CLAPS_ON = dict(align.SETTINGS, use_claps=True)  # older lessons only: claps are off by default since 5 Dec 2026
SR = 8000  # the engine runs at 16 kHz; 8 kHz keeps the tests quick and changes nothing in the method


def lesson(seconds=600, claps=True, seed=0):
    """Room-time sources: the teacher talks most of the time, two children now and then."""
    teacher = voice(seconds, SR, seed + 1, f0=180)
    kid1 = voice(seconds, SR, seed + 2, f0=300, rate_hz=5)
    kid2 = voice(seconds, SR, seed + 3, f0=320, rate_hz=4.5)
    def gate(s, period, on):  # a child talks for `on` seconds every `period`, fading in and out over 80 ms
        g = ((np.arange(len(s)) / SR) % period < on).astype(np.float32)
        k = np.ones(int(0.08 * SR), dtype=np.float32) / int(0.08 * SR)
        return np.convolve(g, k, mode="same").astype(np.float32)
    kid1 *= gate(kid1, 90, 20)
    kid2 *= np.roll(gate(kid2, 70, 15), int(30 * SR))
    clap_track = np.zeros(int(seconds * SR), dtype=np.float32)
    marks = []
    if claps:
        marks += three_claps(clap_track, 20.0, SR)
        marks += three_claps(clap_track, seconds - 30.0, SR)
    return teacher, kid1, kid2, clap_track, marks


def room_and_mic(offset, drift, gains=(0.5, 1.0, 0.1), seconds=600, claps=True, seed=0, mic_len=None):
    t, k1, k2, cl, _ = lesson(seconds, claps, seed)
    room = 0.8 * t + 0.3 * k1 + 0.3 * k2 + cl + hiss(len(t), 0.003, 9)
    at_mic = gains[0] * t + gains[1] * k1 + gains[2] * k2 + cl
    mic = on_mic_clock(at_mic, SR, offset, drift, mic_len or seconds + offset + 5)
    mic += hiss(len(mic), 0.004, 10)
    return room.astype(np.float32), mic


@pytest.mark.parametrize("offset,drift", [(37.25, 40.0), (3.0, -85.0), (120.4, 0.0)])
def test_recovers_offset_and_drift(offset, drift):
    room, mic = room_and_mic(offset, drift)
    f = align.align_track("mic1", room, mic, SR)
    assert f.ok, f
    assert abs(f.offset_s - offset) < 0.002
    assert abs(f.drift_ppm - drift) < 3.0
    assert f.residual_ms < 1.0
    assert f.inliers >= 8


def test_claps_found_and_matched():
    room, mic = room_and_mic(12.5, 30.0)
    rc = align.find_claps(room, SR)
    assert len(align.clap_triples(rc)) == 2
    f = align.align_track("mic2", room, mic, SR, s=CLAPS_ON)
    assert f.method == "claps+gcc"
    assert f.claps["matched_triples"] == 2
    assert f.claps["worst_ms"] < 5


def test_without_claps_envelope_guess_works():
    room, mic = room_and_mic(55.0, -20.0, claps=False)
    f = align.align_track("mic3", room, mic, SR)
    assert f.ok and f.method == "envelope+gcc"
    assert abs(f.offset_s - 55.0) < 0.002


def test_timecode_first_guess_is_used():
    room, mic = room_and_mic(200.0, 10.0, claps=False, seconds=500)
    f = align.align_track("mic4", room, mic, SR, meta_offset_s=200.3)
    assert f.ok and f.method == "timecode+gcc"
    assert abs(f.offset_s - 200.0) < 0.002


def test_quiet_mic_far_from_everyone_still_aligns():
    """A mic 20 dB down (everything at a tenth) with the same hiss: the teacher is still on it."""
    room, mic = room_and_mic(8.0, 50.0, gains=(0.05, 0.1, 0.01))
    f = align.align_track("mic1", room, mic, SR)
    assert f.ok, f


def test_unrelated_track_is_rejected_with_a_reason():
    room, _ = room_and_mic(0.0, 0.0)
    other = voice(600, SR, 99) + hiss(600 * SR, 0.004, 11)
    f = align.align_track("mic2", room, other, SR)
    assert not f.ok
    assert f.reason in ("too_few_shared_windows", "windows_disagree", "no_first_guess", "residual_too_large",
                        "drift_implausible")


def test_short_track_rejected():
    room, mic = room_and_mic(1.0, 0.0)
    f = align.align_track("mic1", room, mic[: 10 * SR], SR)
    assert not f.ok and f.reason == "track_too_short"


def test_end_claps_off_the_line_reject():
    """Speech says one line, the end claps another (e.g. a file cut and rejoined): rejected, not trusted."""
    room, mic = room_and_mic(10.0, 0.0)
    cl = np.zeros_like(mic)
    from lark_synth import clap
    for i, t in enumerate((10.0 + 570.0 + 0.2, 10.0 + 570.7, 10.0 + 571.25)):  # end claps 200 ms late on the mic
        place(cl, clap(SR, i), t, SR, 1.0)
    # take the real end claps out of the mic by rebuilding without them, then add the shifted ones
    t_, k1, k2, c0, _ = lesson(600, True, 0)
    c_start = c0.copy()
    c_start[int(300 * SR):] = 0
    at_mic = 0.5 * t_ + 1.0 * k1 + 0.1 * k2 + c_start
    mic = on_mic_clock(at_mic, SR, 10.0, 0.0, 615) + hiss(615 * SR, 0.004, 10) + cl[: 615 * SR]
    f = align.align_track("mic1", room, mic, SR, s=CLAPS_ON)
    assert not f.ok and f.reason == "claps_off_the_line"
    # by default the claps are not looked for: the same files line up from the room track
    f = align.align_track("mic1", room, mic, SR)
    assert f.ok and f.method == "envelope+gcc" and not f.claps, f
    assert abs(f.offset_s - 10.0) < 0.002


def test_claps_are_not_needed_by_default():
    """5 Dec 2026: a lesson with the claps lines up the same way as one without; the claps are not looked for."""
    room, mic = room_and_mic(12.5, 30.0)
    f = align.align_track("mic2", room, mic, SR)
    assert f.ok and f.method == "envelope+gcc" and f.claps == {}
    assert abs(f.offset_s - 12.5) < 0.002 and abs(f.drift_ppm - 30.0) < 3.0


def test_transmitter_switched_on_long_before_the_room_recording():
    """No set start: the transmitter recorded 4 minutes before the recorder started (it records once switched on)."""
    room, mic = room_and_mic(240.0, -25.0, claps=False, seconds=600)
    f = align.align_track("mic3", room, mic, SR)
    assert f.ok and abs(f.offset_s - 240.0) < 0.002, f


def test_transmitter_switched_on_after_the_room_recording():
    """...or 90 s after it: the mic's time is then earlier than the room's (a negative offset)."""
    room, mic = room_and_mic(-90.0, 15.0, claps=False, seconds=600, mic_len=500)
    f = align.align_track("mic4", room, mic, SR)
    assert f.ok and abs(f.offset_s + 90.0) < 0.002, f


def test_apply_puts_mic_on_room_time():
    room, mic = room_and_mic(30.0, 60.0, seconds=300)
    f = align.align_track("mic1", room, mic, SR)
    y, cov = align.apply(mic, SR, f, len(room))
    assert cov.all()
    t, k1, k2, cl, _ = lesson(300, True, 0)
    expect = 0.5 * t + 1.0 * k1 + 0.1 * k2 + cl
    assert abs(f.offset_s - 30.0) < 0.001 and abs(f.drift_ppm - 60.0) < 3
    # what attribution reads: 10 ms loudness frames line up (the waveform itself needs sample accuracy)
    fr = lambda v: np.sqrt(np.mean(v[: len(v) // 80 * 80].reshape(-1, 80) ** 2, axis=1))  # noqa: E731
    a, b = 100 * SR, 200 * SR
    assert np.corrcoef(fr(y[a:b]), fr(expect[a:b]))[0, 1] > 0.97


def test_apply_marks_seconds_outside_the_file():
    room, mic = room_and_mic(-20.0, 0.0, seconds=300, mic_len=200)  # the mic started 20 s after the room
    f = align.Fit("mic1", True, offset_s=-20.0, drift_ppm=0.0, residual_ms=0.0)
    y, cov = align.apply(mic, SR, f, len(room))
    assert not cov[:19].any() and cov[25:200].all() and not cov[225:].any()


def room_dropping_audio(offset=40.0, seconds=600, start=200.0, end=320.0, every=3.0, drop_ms=8):
    """The owner's pilot (28 Nov 2026): the browser's room track lost about 0.8 s in small pieces mid-lesson, so the
    lag to every mic was flat, crept, then flat again. Here the room loses drop_ms every `every` seconds."""
    t, k1, k2, cl, _ = lesson(seconds, False, 0)
    full = 0.8 * t + 0.3 * k1 + 0.3 * k2
    at_mic = 0.5 * t + 1.0 * k1 + 0.1 * k2
    mic = on_mic_clock(at_mic, SR, offset, 0.0, seconds + offset + 5) + hiss(int((seconds + offset + 5) * SR), 0.004, 10)
    cut = np.ones(len(full), dtype=bool)
    n = int(drop_ms / 1000 * SR)
    for c in np.arange(start, end, every):
        cut[int(c * SR): int(c * SR) + n] = False
    room = full[cut] + hiss(int(cut.sum()), 0.003, 9)
    lost = (len(full) - cut.sum()) / SR
    return room.astype(np.float32), mic, lost


def test_room_that_drops_audio_gets_a_piecewise_fit():
    room, mic, lost = room_dropping_audio()
    f = align.align_track("mic1", room, mic, SR)
    assert f.ok, f
    assert f.knots and f.method.endswith("+gcc-piecewise")
    assert abs(f.offset_s - 40.0) < 0.01
    # before the drops the lag is the offset, after them the offset plus what the room lost
    assert abs(float(f.mic_time(100.0)) - 100.0 - 40.0) < 0.01
    assert abs(float(f.mic_time(450.0)) - 450.0 - (40.0 + lost)) < 0.015
    assert f.summary()["knots"] == len(f.knots)
    y, cov = align.apply(mic, SR, f, len(room))
    t, k1, k2, _, _ = lesson(600, False, 0)
    expect = 0.5 * t + 1.0 * k1 + 0.1 * k2
    fr = lambda v: np.sqrt(np.mean(v[: len(v) // 80 * 80].reshape(-1, 80) ** 2, axis=1))  # noqa: E731
    a, b = 400 * SR, 500 * SR  # room time 400-500 s is source time 400 + lost onwards
    sh = int(round(lost * SR))
    assert np.corrcoef(fr(y[a:b]), fr(expect[a + sh:b + sh]))[0, 1] > 0.97


def test_piecewise_never_rescues_an_unrelated_track():
    room, _, _ = room_dropping_audio()
    other = voice(600, SR, 99) + hiss(600 * SR, 0.004, 11)
    f = align.align_track("mic2", room, other, SR)
    assert not f.ok and not f.knots


def joined(parts):
    """A transmitter's files joined end to end, and the import's file list for them (source.files)."""
    files, off = [], 0
    for i, p in enumerate(parts):
        files.append({"name": f"F{i:04d}.WAV", "offset_ms": round(off / SR * 1000), "duration_ms": round(len(p) / SR * 1000)})
        off += len(p)
    return np.concatenate(parts).astype(np.float32), files


def test_a_wrong_file_in_the_middle_is_left_out_and_the_files_after_it_keep_their_times():
    """Owner, 30 Nov 2026: a stray file picked with the right ones used to push every later file out of place."""
    room, mic = room_and_mic(30.0, 0.0)
    cut = 250 * SR                                            # the transmitter split its recording here
    wrong = voice(120, SR, 99) + hiss(120 * SR, 0.004, 11)   # 2 minutes from somewhere else
    track, files = joined([mic[:cut], wrong, mic[cut:]])
    f = align.align_files("mic1", room, track, SR, files)
    assert f.ok and f.method == "per-file" and len(f.pieces) == 2, f
    assert [ln["ok"] for ln in f.files] == [True, False, True]
    assert f.files[1]["file"] == "F0001.WAV" and f.files[1]["reason"]
    assert abs(float(f.mic_time(100.0)) - 130.0) < 0.01          # first file: mic = 30 s ahead of the room
    assert abs(float(f.mic_time(400.0)) - (120.0 + 430.0)) < 0.01  # after the stray 120 s: still the right moment
    y, cov = align.apply(track, SR, f, len(room))
    t, k1, k2, cl, _ = lesson(600, True, 0)
    expect = 0.5 * t + 1.0 * k1 + 0.1 * k2 + cl
    fr = lambda v: np.sqrt(np.mean(v[: len(v) // 80 * 80].reshape(-1, 80) ** 2, axis=1))  # noqa: E731
    a, b = 350 * SR, 500 * SR
    assert np.corrcoef(fr(y[a:b]), fr(expect[a:b]))[0, 1] > 0.97
    assert cov[100] and cov[400]
    assert f.summary()["pieces"] == 2 and len(f.summary()["files"]) == 3


def test_every_file_right_lines_up_like_one_track():
    room, mic = room_and_mic(12.0, 40.0)
    track, files = joined([mic[: 200 * SR], mic[200 * SR: 420 * SR], mic[420 * SR:]])
    f = align.align_files("mic2", room, track, SR, files)
    assert f.ok and all(ln["ok"] for ln in f.files) and len(f.pieces) == 3, f.files
    for t_ in (50.0, 300.0, 500.0):
        assert abs(float(f.mic_time(t_)) - (12.0 + (1 + 40e-6) * t_)) < 0.01


def test_a_stray_fraction_of_a_second_file_is_left_out_quietly():
    """The pilot's transmitter 1 carried two files of 0.1 s and 0.3 s before the lesson."""
    room, mic = room_and_mic(5.0, 0.0)
    stray = hiss(int(0.11 * SR), 0.004, 3)
    track, files = joined([stray, mic])
    f = align.align_files("mic3", room, track, SR, files)
    assert f.ok and [ln["ok"] for ln in f.files] == [False, True]
    assert f.files[0]["reason"] == "track_too_short"
    assert abs(float(f.mic_time(200.0)) - (0.11 + 205.0)) < 0.01


def test_only_wrong_files_reject_the_transmitter():
    room, _ = room_and_mic(0.0, 0.0)
    w1 = voice(300, SR, 77) + hiss(300 * SR, 0.004, 5)
    w2 = voice(300, SR, 78) + hiss(300 * SR, 0.004, 6)
    track, files = joined([w1, w2])
    f = align.align_files("mic4", room, track, SR, files)
    assert not f.ok and f.reason == "no_file_matches" and not any(ln["ok"] for ln in f.files)


def test_a_file_known_to_be_a_copy_is_never_used_and_says_why():
    room, mic = room_and_mic(30.0, 0.0)
    track, files = joined([mic[: 250 * SR], mic[250 * SR:]])
    files[0]["excluded"] = "copy_of_another_lesson"
    f = align.align_files("mic1", room, track, SR, files)
    assert f.ok and [ln["ok"] for ln in f.files] == [False, True]
    assert f.files[0]["reason"] == "copy_of_another_lesson"
    assert np.isnan(f.mic_time(100.0))                    # no audio of this transmitter where the copy would sit


def test_one_file_is_aligned_whole_as_before():
    room, mic = room_and_mic(20.0, 10.0)
    f = align.align_files("mic1", room, mic, SR, [{"name": "only.WAV", "offset_ms": 0, "duration_ms": round(len(mic) / SR * 1000)}])
    assert f.ok and f.method != "per-file" and f.pieces is None


# Sun Class, 29 Nov 2026, transmitter 2 file 2: the 39 fine windows (room s, lag s), every one a strong match (psr
# 7.7-17.1), measured on the real lesson. The room's browser clock wanders +-70 ms between windows.
SUN_CLASS_WINDOWS = [
    (1765, 80.3278), (1810, 80.3015), (1855, 80.2947), (1900, 80.3123), (1945, 80.3295), (1990, 80.3026),
    (2035, 80.2872), (2080, 80.2771), (2125, 80.2863), (2170, 80.3220), (2215, 80.3328), (2260, 80.3257),
    (2305, 80.3398), (2350, 80.3802), (2395, 80.3804), (2440, 80.3972), (2485, 80.3757), (2530, 80.3842),
    (2575, 80.3718), (2620, 80.3953), (2665, 80.3640), (2710, 80.3821), (2755, 80.3750), (2800, 80.3223),
    (2845, 80.2911), (2890, 80.2679), (2935, 80.2640), (2980, 80.2638), (3025, 80.2529), (3070, 80.2317),
    (3115, 80.2808), (3160, 80.2793), (3205, 80.2507), (3250, 80.2823), (3295, 80.2877), (3340, 80.2620),
    (3385, 80.3264), (3430, 80.2676), (3475, 80.3047)]


def test_a_wandering_room_clock_is_fitted_loosely_not_rejected():
    pts = [(float(t), lag, 10.0) for t, lag in SUN_CLASS_WINDOWS]
    f = align._fit("mic2:2", pts, align.SETTINGS)
    assert f.ok, f
    assert f.knots and f.tolerance_ms == align.SETTINGS["pw_loose_tol_ms"]
    assert f.residual_ms <= align.SETTINGS["pw_loose_max_residual_ms"]
    for t, lag in SUN_CLASS_WINDOWS:            # the map stays within 70 ms of every measured window
        assert abs(float(f.mic_time(float(t))) - t - lag) < 0.07


def test_the_loose_rule_still_rejects_windows_that_scatter():
    rng = np.random.default_rng(7)
    pts = [(float(t), 80.3 + rng.uniform(-1.5, 1.5), 10.0) for t, _ in SUN_CLASS_WINDOWS]
    f = align._fit("wrong", pts, align.SETTINGS)
    assert not f.ok


def test_align_all_report_part():
    room, mic = room_and_mic(5.0, 0.0)
    other = voice(600, SR, 77)
    fits, part = align.align_all(room, {"mic1": mic, "mic2": other}, SR)
    assert fits["mic1"].ok and not fits["mic2"].ok
    assert set(part["tracks"]) == {"mic1", "mic2"} and "mic2" in part["rejected"]
    assert part["tracks"]["mic1"]["offset_s"] == pytest.approx(5.0, abs=0.002)
