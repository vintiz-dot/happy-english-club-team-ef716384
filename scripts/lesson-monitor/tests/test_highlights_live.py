"""Lesson highlights live on the server (highlights_live.py, highlight_windows.py; owner 1 Dec 2026, WP5).
A FAKE database, FAKE engines and a stubbed judge: no network, no key. The only audio is synthetic (a tone with a
little noise), never a real voice."""
from __future__ import annotations

import functools
import hashlib
import io
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

import highlight_windows as hw
import highlights_live as hl
from providers import Base, quota
from supa import Api, ApiError, Session

UTC = timezone.utc
T0 = datetime(2026, 12, 1, 10, 0, 0, tzinfo=UTC)          # the recording starts at the lesson's start
T0_MS = int(T0.timestamp() * 1000)
KID_A, KID_B, KID_C = "aaaaaaaa-0000-0000-0000-000000000001", "bbbbbbbb-0000-0000-0000-000000000002", "cccccccc-0000-0000-0000-000000000003"
TEACHER = "tttttttt-0000-0000-0000-00000000000t"
SESSION, REC, CLASS = "55555555-0000-0000-0000-000000000005", "rrrrrrrr-0000-0000-0000-00000000000r", "cl-1"
CHUNK_S = 10


def iso(sec: float) -> str:
    return (T0 + timedelta(seconds=sec)).isoformat()


def ms(sec: float) -> int:
    return T0_MS + int(sec * 1000)


# ------------------------------------------------------------------------------------------------ pure: windows
def mark(sec, kind="student", ids=(), roll=None):
    return {"kind": kind, "student_ids": list(ids), "at": iso(sec), "roll_call_part": roll}


def test_tap_windows_are_clipped_to_2_60_s_and_conversations_and_roll_calls_are_skipped():
    marks = hw.speaker_marks([
        mark(0, ids=[KID_A]),                    # next mark 0.5 s later -> 2 s
        mark(0.5, ids=[KID_B]),                  # next mark 100 s later -> 60 s
        mark(100.5, ids=[KID_A, KID_B]),         # a conversation: no window
        mark(110, "teacher"),
        mark(120, ids=[KID_C], roll="read"),     # roll call: never a window, but it ends one
        mark(125, ids=[KID_C]),                  # the last mark: 60 s
    ])
    ws = hw.tap_windows(marks)
    assert [(w["student_id"], w["start"] - T0_MS, w["end"] - T0_MS) for w in ws] == [
        (KID_A, 0, 2000), (KID_B, 500, 60500), (KID_C, 125000, 185000)]
    assert all(w["source"] == "tap" for w in ws)


def test_star_windows_name_the_child_or_whoever_a_tap_said_was_speaking():
    marks = hw.speaker_marks([mark(100, ids=[KID_A]), mark(300, "teacher")])
    stars = hw.stars([{"at": iso(130), "student_ids": []},            # KID_A was speaking (30 s ago)
                      {"at": iso(200), "student_ids": []},            # 100 s after the tap: nobody known
                      {"at": iso(400), "student_ids": [KID_B]},       # named
                      {"at": iso(500), "student_ids": [KID_A, KID_B]}])  # two named: skipped
    ws = hw.star_windows(stars, marks)
    assert [(w["student_id"], w["start"] - T0_MS, w["end"] - T0_MS) for w in ws] == [
        (KID_A, 100000, 132000), (KID_B, 370000, 402000)]


def award(sec, kid, points=10, by=TEACHER, typ="participation", notes="Speaking"):
    return {"student_id": kid, "points": points, "type": typ, "created_by": by, "created_at": iso(sec), "notes": notes}


def test_award_to_many_and_system_awards_are_excluded():
    rows = hw.awards([
        award(100, KID_A),                                   # one child: a window [75, 103]
        award(200, KID_B), award(201.5, KID_C),              # award to many (same person, 1.5 s apart)
        award(300, KID_C, by="other-teacher"), award(301, KID_A),  # different people: both count
        award(400, KID_B, points=-5),                        # a deduction
        award(500, KID_B, notes="[Pixel Pal] sync"),         # a copy, not a moment
        award(600, KID_B, typ="homework"),
        award(700, KID_B, by=None),
    ])
    ws = hw.award_windows(rows)
    assert [(w["student_id"], w["start"] - T0_MS, w["end"] - T0_MS) for w in ws] == [
        (KID_A, 75000, 103000), (KID_C, 275000, 303000), (KID_A, 276000, 304000)]


def test_overlapping_windows_of_one_child_are_merged_and_a_star_wins():
    ws = hw.merge([hw._w(KID_A, "tap", 0, 10_000), hw._w(KID_A, "star", 8_000, 40_000),
                   hw._w(KID_A, "award", 50_000, 60_000), hw._w(KID_B, "tap", 5_000, 9_000)])
    assert [(w["student_id"], w["source"], w["start"], w["end"]) for w in ws] == [
        (KID_A, "star", 0, 40_000), (KID_B, "tap", 5_000, 9_000), (KID_A, "award", 50_000, 60_000)]


def test_place_clips_to_the_recording_and_coverage_waits_for_unconfirmed_pieces():
    rec = {"id": "r", "origin": T0_MS, "audio_end": None}
    ws = hw.place([hw._w(KID_A, "star", T0_MS - 20_000, T0_MS + 12_000), hw._w(KID_B, "tap", T0_MS - 9_000, T0_MS - 1_000)], [rec])
    assert len(ws) == 1 and ws[0]["a"] == 0 and ws[0]["b"] == 12_000 and ws[0]["recording_id"] == "r"
    chunks = [{"t_start_ms": 0, "t_end_ms": 10_000, "confirmed_at": "x"}, {"t_start_ms": 10_000, "t_end_ms": 20_000, "confirmed_at": None}]
    assert hw.coverage(chunks, 0, 12_000) == (False, True)       # the second piece is not confirmed yet
    chunks[1]["confirmed_at"] = "y"
    assert hw.coverage(chunks, 0, 12_000) == (True, True)
    assert hw.coverage(chunks, 30_000, 40_000) == (False, False)


def test_timestamps_parse_with_any_fraction():
    assert hw.parse_ts("2026-12-01T10:00:00+00:00") == T0_MS
    assert hw.parse_ts("2026-12-01T10:00:00.5Z") == T0_MS + 500
    assert hw.parse_ts("2026-12-01T17:00:00.123456789+07:00") == T0_MS + 123
    assert hw.parse_ts(None) is None and hw.parse_ts("soon") is None


def test_judge_is_due_when_finished_or_3_minutes_after_the_end_without_new_pieces():
    end = ms(3600)
    rec = {"status": "recording", "ended_ms": None}
    assert not hw.judge_due([rec], end, ms(3600 + 170), ms(3600 - 100))
    assert hw.judge_due([rec], end, ms(3600 + 180), ms(3600))
    assert not hw.judge_due([rec], end, ms(3600 + 200), ms(3600 + 100))     # a piece 100 s ago: not quiet yet
    done = {"status": "complete", "ended_ms": ms(1800)}
    assert not hw.judge_due([done], end, ms(1830), ms(1830))               # a minute's grace after the stop
    assert hw.judge_due([done], end, ms(1861), ms(1830))
    assert not hw.judge_due([done, rec], end, ms(1900), ms(1890))


def test_words_agree_only_where_both_engines_heard_them():
    def segs(words):
        return [{"start": 0.0, "end": 9.0, "text": " ".join(words),
                 "words": [{"w": w, "start": 1 + i, "end": 1.5 + i} for i, w in enumerate(words)]}]
    out = hl.agreed_words(segs(["My", "giraffe", "is", "enormous,", "um"]), segs(["my", "giraffe", "was", "enormous"]), 0, 99)
    assert out == [{"w": "My", "agree": True}, {"w": "giraffe", "agree": True}, {"w": "is", "agree": False},
                   {"w": "enormous,", "agree": True}, {"w": "um", "agree": False}]
    assert all(not x["agree"] for x in hl.agreed_words(segs(["one", "two"]), None, 0, 99))   # one engine: nothing agreed
    assert [x["w"] for x in hl.agreed_words(segs(["a", "b", "c"]), segs(["a", "b", "c"]), 1.6, 3.5)] == ["b", "c"]


# ------------------------------------------------------------------------------------------------ the service
@functools.lru_cache(maxsize=None)
def flac(seconds: float, seed: int) -> bytes:
    rng = np.random.default_rng(seed)
    t = np.arange(int(16000 * seconds)) / 16000.0
    x = (0.2 * np.sin(2 * np.pi * 220 * t) + 0.01 * rng.standard_normal(len(t))).astype(np.float32)
    buf = io.BytesIO()
    sf.write(buf, x, 16000, format="FLAC", subtype="PCM_16")
    return buf.getvalue()


class FakeApi:
    def __init__(self):
        self.status, self.ended = "recording", None
        self.marks, self.stars, self.awards, self.chunks, self.files = [], [], [], [], {}
        self.consent = ["ok"]           # answers in order; the last one repeats
        self.consent_calls = 0
        self.runs: dict[str, dict] = {}
        self.judge_calls, self.judge_answers = [], [{"status": "ready", "cards": 1}]
        self.downloads, self.located = [], []
        self.run_writes = []
        self.queries = []

    # ---- rpc
    def rpc(self, fn, args=None):
        if fn == "lesson_highlights_live_queue":
            run = self.runs.get(SESSION)
            if run and run["status"] not in ("live", "judging"):
                return []
            return [{"recording_id": REC, "session_id": SESSION, "class_id": CLASS, "session_date": "2026-12-01",
                     "status": self.status, "started_at": iso(0), "pre_start_ms": 0, "ended_at": self.ended,
                     "lesson_starts_at": iso(0), "lesson_ends_at": iso(3600), "run_status": run and run["status"]}]
        if fn == "lesson_highlights_may_continue":
            assert args == {"p_recording": REC}
            self.consent_calls += 1
            a = self.consent.pop(0) if len(self.consent) > 1 else self.consent[0]
            if isinstance(a, Exception):
                raise a
            return a
        raise AssertionError(fn)

    def select(self, table, q):
        self.queries.append((table, dict(q)))
        if table == "lesson_speaker_marks":
            rows = self.marks
        elif table == "lesson_highlight_marks":
            rows = self.stars
        elif table == "point_transactions":
            assert q["type"] == "eq.participation"
            rows = self.awards
        elif table == "class_recording_chunks":
            assert q["recording_id"] == f"in.({REC})" and q["track"] == "in.(room,teacher)"
            rows = [c for c in self.chunks if c["track"] in ("room", "teacher")]
        else:
            raise AssertionError(table)
        lo = int(q.get("offset", 0))
        hi = lo + int(q.get("limit", 10 ** 9))
        return [dict(r) for r in rows[lo:hi]]

    def update(self, table, filters, values):
        assert table == "lesson_highlight_runs"
        self.run_writes.append(("update", dict(filters), dict(values)))
        run = self.runs.get(filters["session_id"][3:])
        want = filters.get("status", "")
        allowed = want[4:-1].split(",") if want.startswith("in.(") else [want[3:]] if want else None
        if run is None or (allowed is not None and run["status"] not in allowed):
            return []
        run.update(values)
        return [dict(run)]

    def insert_ignore(self, table, row, on_conflict):
        assert table == "lesson_highlight_runs" and on_conflict == "session_id"
        self.run_writes.append(("insert", None, dict(row)))
        self.runs.setdefault(row["session_id"], dict(row))

    def function(self, name, args):
        assert name == "lesson-highlights-judge"
        self.judge_calls.append(json.loads(json.dumps(args)))   # what goes over the wire: JSON only
        a = self.judge_answers.pop(0) if len(self.judge_answers) > 1 else self.judge_answers[0]
        if isinstance(a, Exception):
            raise a
        if isinstance(a, dict) and a.get("retry") is True:    # register not taken: the judge sets the run back to live
            self.runs[SESSION].update(status="live", reason="register_not_taken")
        elif isinstance(a, dict) and a.get("status"):
            self.runs[SESSION]["status"] = a["status"]
        return a

    def locate(self, paths):
        self.located.extend(paths)
        return {p: True for p in paths}

    def download(self, path):
        self.downloads.append(path)
        return self.files[path]

    # ---- helpers
    def add_chunks(self, upto_s: float, confirmed=True):
        have = len(self.chunks)
        for k in range(have, int(upto_s // CHUNK_S)):
            data = flac(CHUNK_S, k % 3)
            path = f"{REC}/room/{k:05d}.flac"
            self.files[path] = data
            self.chunks.append({"recording_id": REC, "track": "room", "seq": k, "t_start_ms": k * CHUNK_S * 1000,
                                "t_end_ms": (k + 1) * CHUNK_S * 1000, "storage_path": path,
                                "confirmed_at": iso((k + 1) * CHUNK_S) if confirmed else None,
                                "byte_size": len(data), "sha256": hashlib.sha256(data).hexdigest()})


class FakeEngine(Base):
    """An engine that 'hears' fixed words in whatever it is sent (it never looks at the audio). Words are placed
    from 0.6 s, a quarter second each, in the audio it is sent."""

    def __init__(self, name, words, q, calls, may_send=lambda: True):
        super().__init__(q, may_send=may_send, sleep=lambda s: None)
        self.name, self.model, self.words, self.calls = name, name + "-model", words, calls

    def _call(self, x, offset_s):
        self.calls.append((self.name, len(x)))
        ws = [{"w": w, "start": 0.6 + 0.25 * i, "end": 0.8 + 0.25 * i} for i, w in enumerate(self.words)]
        return [{"start": 0.6, "end": 0.6 + 0.25 * len(self.words), "text": " ".join(self.words), "words": ws}]


class Clock:
    def __init__(self, sec=0.0):
        self.sec = sec

    def __call__(self):
        return (T0_MS / 1000.0) + self.sec


@pytest.fixture
def world(tmp_path):
    api, calls, lines, clock = FakeApi(), [], [], Clock()
    q = lambda n: quota.Quota(n, {"rpm": 1000, "margin": 1.0}, tmp_path / f"quota-{n}.json")  # noqa: E731
    engines = [FakeEngine("groq", ["My", "giraffe", "is", "enormous"], q("groq"), calls),
               FakeEngine("cloudflare", ["my", "giraffe", "was", "enormous"], q("cloudflare"), calls)]
    live = hl.Live(api, engines, clock=clock, log_fn=lines.append, is_stopped=lambda: False)
    return api, live, calls, lines, clock


def test_an_unconfirmed_piece_waits_then_the_window_is_transcribed(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]   # KID_A speaks 20-30 s
    api.add_chunks(40)
    api.chunks[2]["confirmed_at"] = None                      # the piece holding 20-30 s is still uploading
    clock.sec = 100
    live.tick()
    assert calls == [] and api.downloads == [] and api.consent_calls == 0
    assert api.runs[SESSION]["status"] == "live" and api.runs[SESSION]["moments"] == 1   # live at the first window
    api.chunks[2]["confirmed_at"] = iso(45)
    live.tick()
    assert [c[0] for c in calls] == ["groq", "cloudflare"] and api.consent_calls == 2   # asked before EACH upload
    # the half-second pads reach into the pieces either side (19.5-30.5 s)
    assert set(api.downloads) == {f"{REC}/room/00001.flac", f"{REC}/room/00002.flac", f"{REC}/room/00003.flac"}
    assert set(api.located) >= set(api.downloads)
    live.tick()
    assert len(calls) == 2                                    # transcribed once
    assert not any("giraffe" in ln.lower() or KID_A in ln for ln in lines)   # logs: codes and counts only


def test_a_window_waits_until_no_star_can_still_land_on_it(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(60)
    clock.sec = 74     # 44 s after the window's end: a star pressed 30 s after it, saved 10 s late, could still come
    live.tick()
    assert calls == []
    clock.sec = 75.5
    live.tick()
    assert len(calls) == 2
    assert hw.SETTLE_MS >= hw.STAR_BEFORE_MS + hw.STAR_CLIENT_LEAD_MS + hw.STAR_AFTER_MS


def test_a_consent_refusal_stops_every_upload_and_skips_the_run(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher"), mark(40, ids=[KID_B]), mark(50, "stop")]
    api.add_chunks(100)
    api.consent = ["consent_missing"]
    clock.sec = 120
    live.tick()
    assert calls == [] and api.consent_calls == 1             # refused at the first look: nothing sent, B not asked
    assert api.runs[SESSION]["status"] == "skipped" and api.runs[SESSION]["reason"] == "consent_missing"
    live.tick()
    assert calls == [] and api.consent_calls == 1             # the lesson left the queue; nothing more


def test_a_refusal_between_the_two_engines_stops_the_second_upload(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(60)
    api.consent = ["ok", "class_off"]
    clock.sec = 100
    live.tick()
    assert [c[0] for c in calls] == ["groq"]                  # Cloudflare never received it
    assert api.runs[SESSION]["status"] == "skipped" and api.runs[SESSION]["reason"] == "class_off"
    assert api.judge_calls == [] and not live._cache


def test_an_unreachable_database_is_not_a_yes(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(60)
    api.consent = [ApiError(0, "network: URLError"), "ok"]
    clock.sec = 100
    live.tick()
    assert calls == [] and api.runs[SESSION]["status"] == "live"
    live.tick()
    assert len(calls) == 2


def finish(api, clock, at=600):
    api.status, api.ended = "complete", iso(at - 70)
    clock.sec = at


def test_the_judge_gets_words_and_agree_flags_and_no_audio_once_at_completion(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.stars = [{"at": iso(200), "student_ids": [KID_B]}]
    api.awards = [award(300, KID_C), award(400, KID_A), award(400.5, KID_B)]   # the last two: award to many
    api.add_chunks(500)
    clock.sec = 350
    live.tick()
    assert api.judge_calls == [] and api.runs[SESSION]["moments"] == 3
    api.status, api.ended = "uploading", iso(500)
    clock.sec = 520
    live.tick()
    assert api.judge_calls == []                              # stopped, but pieces may still arrive
    api.status = "complete"
    clock.sec = 545
    live.tick()
    assert api.judge_calls == []                              # a minute's grace after the stop
    clock.sec = 561
    live.tick()
    assert len(api.judge_calls) == 1
    body = api.judge_calls[0]
    assert set(body) == {"session_id", "recording_id", "final", "candidates"}
    assert body["session_id"] == SESSION and body["recording_id"] == REC and body["final"] is True
    assert [(c["student_id"], c["source"], c["t_start_ms"], c["t_end_ms"]) for c in body["candidates"]] == [
        (KID_A, "tap", 20000, 30000), (KID_B, "star", 170000, 202000), (KID_C, "award", 275000, 303000)]
    for c in body["candidates"]:
        assert set(c) == {"key", "student_id", "source", "t_start_ms", "t_end_ms", "words"}
        assert c["words"] == [{"w": "My", "agree": True}, {"w": "giraffe", "agree": True},
                              {"w": "is", "agree": False}, {"w": "enormous", "agree": True}]
    assert len({c["key"] for c in body["candidates"]}) == 3
    wire = json.dumps(body)
    assert "flac" not in wire.lower() and len(wire) < 2000    # text only: no audio, no samples
    assert any(w[0] == "update" and w[2].get("status") == "judging" for w in api.run_writes)
    for _ in range(3):
        clock.sec += 60
        live.tick()
    assert len(api.judge_calls) == 1                          # once


def test_the_judge_is_called_3_minutes_after_the_lesson_without_new_pieces(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(3500, ids=[KID_A]), mark(3510, "teacher")]
    api.add_chunks(3700)
    clock.sec = 3700
    live.tick()                                               # recording goes on (nobody pressed Stop)
    clock.sec = 3779
    live.tick()
    assert api.judge_calls == []
    api.add_chunks(3800)                                      # a new piece: wait again
    clock.sec = 3800
    live.tick()
    clock.sec = 3975
    live.tick()
    assert api.judge_calls == []
    clock.sec = 3981
    live.tick()
    assert len(api.judge_calls) == 1 and len(api.judge_calls[0]["candidates"]) == 1


def test_a_failing_judge_is_tried_twice_more_then_the_run_fails(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(100)
    api.judge_answers = [ApiError(502, "bad gateway")]
    finish(api, clock, 200)
    live.tick()
    assert len(api.judge_calls) == 1 and api.runs[SESSION]["status"] == "judging"
    live.tick()
    assert len(api.judge_calls) == 1                          # not before the retry wait
    clock.sec += 31
    live.tick()
    assert len(api.judge_calls) == 2
    clock.sec += 61
    live.tick()
    assert len(api.judge_calls) == 3
    assert api.runs[SESSION]["status"] == "failed" and api.runs[SESSION]["reason"] == "judge_http_502"
    clock.sec += 600
    live.tick()
    assert len(api.judge_calls) == 3


def test_a_lesson_without_moments_is_skipped_without_the_judge(world):
    api, live, calls, lines, clock = world
    api.add_chunks(100)
    finish(api, clock, 200)
    live.tick()
    assert api.judge_calls == [] and calls == []
    assert api.runs[SESSION]["status"] == "skipped" and api.runs[SESSION]["reason"] == "no_moments"


def test_a_window_one_engine_missed_is_tried_again_before_its_words_count(world, tmp_path):
    api, live, calls, lines, clock = world
    flaky = live.providers[1]
    real = flaky._call
    answers = iter(["fail", "ok"])

    def sometimes(x, off):
        from providers import ProviderError
        if next(answers) == "fail":
            raise ProviderError("bad_answer")
        return real(x, off)
    flaky._call = sometimes
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(100)
    clock.sec = 100
    live.tick()
    assert [c[0] for c in calls] == ["groq"] and not live.lessons[SESSION].words
    live.tick()
    assert [c[0] for c in calls] == ["groq", "cloudflare"]     # Groq's answer was kept: only Cloudflare asked again
    assert sum(w["agree"] for w in next(iter(live.lessons[SESSION].words.values()))) == 3


def test_the_kill_switch_drops_everything_and_sends_nothing(world):
    api, live, calls, lines, clock = world
    stop = [False]
    live.is_stopped = lambda: stop[0]
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(60)
    clock.sec = 50
    live.tick()
    stop[0] = True
    clock.sec = 100
    live.tick()
    assert calls == [] and live.lessons == {} and not live._cache


def test_audio_is_cut_from_the_confirmed_pieces_in_memory(world):
    api, live, calls, lines, clock = world
    api.add_chunks(30)
    api.chunks[1]["confirmed_at"] = None
    x = live.window_audio(api.chunks, 5_000, 25_000)
    assert x.dtype == np.float32 and len(x) == 20 * 16000
    assert np.abs(x[:5 * 16000]).max() > 0.1                  # 5-10 s from piece 0
    assert np.abs(x[5 * 16000:15 * 16000]).max() == 0         # 10-20 s: not confirmed, silence (never fetched)
    assert np.abs(x[15 * 16000:]).max() > 0.1
    assert f"{REC}/room/00001.flac" not in api.downloads


def test_a_changed_piece_is_refused(world):
    api, live, calls, lines, clock = world
    api.add_chunks(20)
    api.chunks[0]["sha256"] = "0" * 64
    with pytest.raises(ValueError, match="chunk_hash_mismatch"):
        live.window_audio(api.chunks, 0, 5_000)


# ------------------------------------------------------------------------------------------------ sign-in, quota
class Xor:
    def protect(self, d):
        return bytes(x ^ 0x5A for x in d)

    def unprotect(self, d):
        return bytes(x ^ 0x5A for x in d)


def test_the_two_sign_ins_are_separate_files(tmp_path, monkeypatch):
    import supa
    nightly = tmp_path / "data" / "session.bin"
    mine = tmp_path / "data" / "highlights" / "session.bin"
    monkeypatch.setattr(supa, "CODEC", Xor())
    monkeypatch.setenv("HEC_SESSION_FILE", str(nightly))           # what the nightly job's settings carry
    monkeypatch.setenv("HEC_NIGHTLY_SESSION_FILE", str(nightly))
    monkeypatch.setenv("HEC_HIGHLIGHTS_SESSION_FILE", str(mine))
    supa.remember("nightly-token")
    assert hl.use_own_session() == mine
    supa.remember("highlights-token")                            # a refresh in the highlights service
    assert supa.remembered() == "highlights-token"
    assert Xor().unprotect(nightly.read_bytes()) == b"nightly-token"   # the nightly job's sign-in is untouched
    monkeypatch.setenv("HEC_HIGHLIGHTS_SESSION_FILE", str(nightly))
    with pytest.raises(SystemExit):
        hl.use_own_session()                                     # sharing the nightly job's file is refused


def test_the_service_and_setup_keep_their_own_sign_in_quota_and_limits():
    here = Path(hl.__file__).resolve().parent / "server"
    unit = (here / "hec-lesson-highlights.service").read_text(encoding="utf-8")
    nightly = (here / "hec-lesson-monitor.service").read_text(encoding="utf-8")
    setup = (here / "setup_oracle_vm.sh").read_text(encoding="utf-8")
    assert "HEC_HIGHLIGHTS_SESSION_FILE=/var/lib/hec-monitor/highlights/session.bin" in unit
    assert "HEC_NIGHTLY_SESSION_FILE=/var/lib/hec-monitor/session.bin" in unit
    assert "HEC_HIGHLIGHTS_ROOT=/var/lib/hec-monitor/highlights" in unit
    assert "HEC_HIGHLIGHTS_LIMITS_FILE=/etc/hec-monitor/limits-highlights.json" in unit
    assert "ReadWritePaths=/var/lib/hec-monitor/highlights" in unit and "HEC_SESSION_FILE=" not in unit.replace("HIGHLIGHTS_SESSION_FILE=", "").replace("NIGHTLY_SESSION_FILE=", "")
    assert "highlights_live.py run" in unit and "highlights" not in nightly
    assert "signin-highlights) cmd_signin_highlights" in setup and "enable-highlights) cmd_enable_highlights" in setup
    assert "HEC_HIGHLIGHTS_SESSION_FILE=$HL/session.bin" in setup


def test_quota_books_are_its_own_and_a_smaller_share(tmp_path, monkeypatch):
    monkeypatch.setenv("HEC_HIGHLIGHTS_LIMITS_FILE", str(tmp_path / "absent.json"))
    L = hl.load_limits()
    for k in ("rpm", "rpd", "ash", "asd"):
        assert L["groq"][k] <= quota.DEFAULTS["groq"][k] / 2
    assert L["cloudflare"]["neurons_per_day"] <= quota.DEFAULTS["cloudflare"]["neurons_per_day"] / 2
    f = tmp_path / "limits-highlights.json"
    f.write_text(json.dumps({"groq": {"ash": 900, "evil": 1, "rpm": True}}))
    monkeypatch.setenv("HEC_HIGHLIGHTS_LIMITS_FILE", str(f))
    L = hl.load_limits()
    assert L["groq"]["ash"] == 900 and "evil" not in L["groq"] and L["groq"]["rpm"] == 5
    key = tmp_path / "groq-key"
    key.write_text("k")
    monkeypatch.setenv("HEC_GROQ_KEY_FILE", str(key))
    monkeypatch.setenv("HEC_PROVIDERS", "groq")
    state = tmp_path / "highlights" / "state"
    (p,) = hl.build_providers(state)
    assert p.quota.path == state / "quota-groq.json" and p.quota.lim["ash"] == 900 and p.max_wait_s <= 65


def test_insert_ignore_goes_through_postgrest_as_the_signed_in_person():
    seen = []

    def transport(method, url, headers, body, timeout=120):
        seen.append((method, url, headers, json.loads(body)))
        return 201, b""
    s = Session("https://example.invalid", "pk", transport)
    s._token, s._exp = "jwt", float("inf")
    hl.insert_ignore(Api(s), "lesson_highlight_runs", {"session_id": "s", "status": "live", "moments": 2}, "session_id")
    method, url, headers, body = seen[0]
    assert method == "POST" and url.endswith("/rest/v1/lesson_highlight_runs?on_conflict=session_id")
    assert headers["Authorization"] == "Bearer jwt" and "ignore-duplicates" in headers["Prefer"]
    assert body == {"session_id": "s", "status": "live", "moments": 2}


def test_the_service_keeps_its_sealed_sign_in_when_the_app_cannot_be_reached(tmp_path, monkeypatch):
    import supa
    mine = tmp_path / "highlights" / "session.bin"
    monkeypatch.setattr(supa, "CODEC", Xor())
    monkeypatch.setenv("HEC_HIGHLIGHTS_SESSION_FILE", str(mine))
    monkeypatch.setenv("HEC_NIGHTLY_SESSION_FILE", str(tmp_path / "session.bin"))
    monkeypatch.setenv("HEC_SUPABASE_URL", "https://example.invalid")
    monkeypatch.setenv("HEC_SUPABASE_PUBLISHABLE_KEY", "pk")
    monkeypatch.setattr(hl, "log", lambda line: None)
    hl.use_own_session()
    assert hl.open_session(transport=lambda *a, **k: (0, b"{}"), sleep=lambda s: None) is None   # not signed in
    supa.remember("r1")
    down = []
    assert hl.open_session(transport=lambda *a, **k: down.append(1) or (0, b"{}"), sleep=lambda s: None) is None
    assert len(down) == hl.SIGNIN_TRIES and supa.remembered() == "r1"     # kept: never deleted on a dropped line

    def up(method, url, headers, body, timeout=120):
        assert json.loads(body) == {"refresh_token": "r1"}
        return 200, json.dumps({"access_token": "a2", "refresh_token": "r2", "expires_in": 3600}).encode()
    api = hl.open_session(transport=up, sleep=lambda s: None)
    assert api is not None and api.s.token() == "a2" and supa.remembered() == "r2"   # the rotated token, in OUR file
    assert not (tmp_path / "session.bin").exists()


def test_a_late_saved_star_uses_the_press_time_only_within_10_s():
    marks = hw.speaker_marks([mark(100, ids=[KID_A]), mark(158, "teacher")])
    rows = [
        {"at": iso(160), "client_at": iso(156), "student_ids": []},        # "who was it?": saved 4 s after the press
        {"at": iso(300), "client_at": iso(280), "student_ids": [KID_B]},   # 20 s early: the device clock is not trusted
        {"at": iso(400), "client_at": iso(401), "student_ids": [KID_C]},   # in the future: not trusted
        {"at": iso(500), "client_at": None, "student_ids": [KID_C]},
    ]
    ws = hw.star_windows(hw.stars(rows), marks)
    # the press (156 s) still falls in KID_A's tap; at 160 s the teacher was speaking, so `at` would find nobody
    assert [(w["student_id"], w["start"] - T0_MS, w["end"] - T0_MS) for w in ws] == [
        (KID_A, 126000, 158000), (KID_B, 270000, 302000), (KID_C, 370000, 402000), (KID_C, 470000, 502000)]
    assert hw.star_press(ms(160), ms(150)) == ms(150) and hw.star_press(ms(160), ms(149.999)) == ms(160)
    # on the recording: offset_ms + (press - at)
    rec = {"id": "r", "origin": T0_MS - 1500, "audio_end": None}      # pre_start 1.5 s
    (w,) = hw.place(ws[:1], [rec])
    assert w["a"] == (156000 + 1500) - 30000 and w["b"] == (156000 + 1500) + 2000


def test_the_live_service_asks_for_the_stars_press_time(world):
    api, live, calls, lines, clock = world
    seen = api.queries
    api.stars = [{"at": iso(40), "client_at": iso(36), "student_ids": [KID_A]}]
    api.add_chunks(100)
    clock.sec = 100
    live.tick()
    assert any(t == "lesson_highlight_marks" and "client_at" in q["select"] for t, q in seen)
    (take,) = live.lessons[SESSION].takes.values()
    assert take["a"] == 6000 and take["b"] == 38000


# ------------------------------------------------------------------------------------------------ review round 1
def test_an_engine_out_of_its_allowance_is_not_a_try_and_one_engine_counts_only_at_the_deadline(world):
    api, live, calls, lines, clock = world
    live.providers[1].quota.block(10_000)                     # Cloudflare's share is used up for hours
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(250)
    clock.sec = 100
    live.tick()
    assert [c[0] for c in calls] == ["groq"] and not live.lessons[SESSION].words
    take = next(iter(live.lessons[SESSION].takes.values()))
    assert take["fails"] == {}                                # waiting for an allowance is not a failed try
    clock.sec = 130
    live.tick()
    assert [c[0] for c in calls] == ["groq"]                  # Groq's answer kept: its audio is not sent again
    finish(api, clock, 300)                                   # due for judging from 300 s
    live.tick()
    clock.sec = 419
    live.tick()
    assert api.judge_calls == []                              # the window still waits for Cloudflare
    clock.sec = 421
    live.tick()
    assert len(api.judge_calls) == 1 and [c[0] for c in calls] == ["groq"]
    (cand,) = api.judge_calls[0]["candidates"]
    assert [w["w"] for w in cand["words"]] == ["My", "giraffe", "is", "enormous"]
    assert not any(w["agree"] for w in cand["words"])
    judging = [w for w in api.run_writes if w[0] == "update" and w[2].get("status") == "judging"]
    assert judging and judging[-1][2]["reason"] == "one_engine_windows_1"


def test_a_switched_off_engine_and_an_unanswered_consent_check_are_not_tries(world):
    api, live, calls, lines, clock = world
    from providers import AuthFailed
    cf = live.providers[1]
    real = cf._call
    broken = [True]

    def refused_key(x, off):
        if broken[0]:
            raise AuthFailed("auth_401")
        return real(x, off)
    cf._call = refused_key
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(100)
    clock.sec = 100
    live.tick()
    take = next(iter(live.lessons[SESSION].takes.values()))
    assert cf.disabled == "auth_401" and take["fails"] == {}
    live.tick()
    assert [c[0] for c in calls] == ["groq"]                  # neither re-sent to Groq nor sent to the switched-off one
    # the key works again (a new process): an unanswered consent check before Cloudflare's upload is not a try either
    cf.disabled, broken[0] = None, False
    api.consent = [ApiError(0, "network"), "ok"]
    live.tick()
    assert [c[0] for c in calls] == ["groq"] and take["fails"] == {}
    live.tick()
    assert [c[0] for c in calls] == ["groq", "cloudflare"] and len(live.lessons[SESSION].words) == 1


def test_a_window_that_grew_keeps_the_words_held_when_its_second_try_fails(world):
    api, live, calls, lines, clock = world
    from providers import ProviderError
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(250)
    clock.sec = 100
    live.tick()
    held = next(iter(live.lessons[SESSION].words.values()))
    assert sum(w["agree"] for w in held) == 3
    api.stars = [{"at": iso(50), "client_at": None, "student_ids": [KID_A]}]   # a star that reaches back onto it

    def boom(x, off):
        raise ProviderError("bad_answer")
    for p in live.providers:
        p._call = boom
    for t in (101, 102, 103, 104):
        clock.sec = t
        live.tick()
    assert len(calls) == 2                                    # the grown window [20, 52] failed on both engines
    finish(api, clock, 300)
    live.tick()
    clock.sec = 421
    live.tick()
    (cand,) = api.judge_calls[0]["candidates"]
    assert (cand["source"], cand["t_start_ms"], cand["t_end_ms"]) == ("star", 20000, 52000)
    assert cand["words"] == held                              # the earlier words, never lost
    judging = [w for w in api.run_writes if w[0] == "update" and w[2].get("status") == "judging"]
    assert "reason" not in judging[-1][2]


def test_the_kill_switch_also_stops_downloads_in_the_middle_of_a_window(world):
    api, live, calls, lines, clock = world
    stop = [False]
    live.is_stopped = lambda: stop[0]
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(100)
    real = api.download

    def then_stop(path):
        stop[0] = True
        return real(path)
    api.download = then_stop
    clock.sec = 100
    live.tick()
    assert len(api.downloads) == 1 and calls == []


def test_five_refused_looks_in_a_row_end_the_service_with_the_sign_in_hint():
    class Refusing:
        def __init__(self, statuses):
            self.statuses, self.lines = list(statuses), []

        def tick(self):
            st = self.statuses.pop(0)
            if st:
                raise ApiError(st, "x")

        def log(self, line):
            self.lines.append(line)
    live = Refusing([401, 401, 500, 401, 401, 401, 401, 401, 0])
    assert hl.run(live=live, sleep=lambda s: None) == 1
    assert len(live.statuses) == 1 and live.lines[-1] == hl.SIGNIN_HINT


def test_the_sign_in_is_read_again_before_each_try_and_a_refusal_stops_at_once(tmp_path, monkeypatch):
    import supa
    monkeypatch.setattr(supa, "CODEC", Xor())
    monkeypatch.setenv("HEC_HIGHLIGHTS_SESSION_FILE", str(tmp_path / "h" / "session.bin"))
    monkeypatch.setenv("HEC_NIGHTLY_SESSION_FILE", str(tmp_path / "session.bin"))
    monkeypatch.setenv("HEC_SUPABASE_URL", "https://example.invalid")
    monkeypatch.setenv("HEC_SUPABASE_PUBLISHABLE_KEY", "pk")
    logged = []
    monkeypatch.setattr(hl, "log", logged.append)
    hl.use_own_session()
    supa.remember("r1")
    sent = []

    def flaky(method, url, headers, body, timeout=120):
        sent.append(json.loads(body)["refresh_token"])
        if len(sent) == 1:
            supa.remember("r9")                               # another start rotated it meanwhile
            return 503, b"{}"
        return 200, json.dumps({"access_token": "a", "refresh_token": "r10", "expires_in": 3600}).encode()
    assert hl.open_session(transport=flaky, sleep=lambda s: None) is not None
    assert sent == ["r1", "r9"] and supa.remembered() == "r10"
    used = []

    def refused(method, url, headers, body, timeout=120):
        used.append(1)
        return 400, json.dumps({"error": "invalid_grant"}).encode()
    assert hl.open_session(transport=refused, sleep=lambda s: None) is None
    assert used == [1] and supa.remembered() == "r10" and hl.SIGNIN_HINT in logged[-1]


def test_chunks_are_read_page_by_page_and_only_the_room_and_teacher_tracks(world, monkeypatch):
    api, live, calls, lines, clock = world
    monkeypatch.setattr(hl, "PAGE", 4)
    api.marks = [mark(100, ids=[KID_A]), mark(110, "teacher")]
    api.add_chunks(200)                                       # 20 pieces = 5 full pages
    clock.sec = 200
    live.tick()
    pages = [q for t, q in api.queries if t == "class_recording_chunks"]
    assert [q["offset"] for q in pages] == ["0", "4", "8", "12", "16", "20"]
    assert len(calls) == 2                                    # the window at 100-110 s was found on page 3


def test_the_limits_are_shared_out_three_quarters_to_the_nightly_job():
    night, mine = json.loads(hl.limits_json("nightly")), json.loads(hl.limits_json("highlights"))
    assert night == {"groq": {"rpm": 15, "rpd": 1500, "ash": 5400, "asd": 21600, "margin": 0.9},
                     "cloudflare": {"rpm": 45, "neurons_per_day": 7500, "margin": 0.9}}
    assert mine == {"groq": {"rpm": 5, "rpd": 500, "ash": 1800, "asd": 7200, "margin": 0.9},
                    "cloudflare": {"rpm": 15, "neurons_per_day": 2500, "margin": 0.9}}
    for prov, keys in hl.SHARED.items():
        for k in keys:
            assert night[prov][k] + mine[prov][k] <= quota.DEFAULTS[prov][k]
    setup = (Path(hl.__file__).resolve().parent / "server" / "setup_oracle_vm.sh").read_text(encoding="utf-8")
    assert "highlights_live.py limits nightly" in setup and "$ETC/limits.json" in setup
    assert "highlights_live.py limits highlights" in setup and "WARNING: $ETC/limits.json is your own" in setup


def test_the_nightly_job_reads_the_written_limits_file(tmp_path, monkeypatch):
    f = tmp_path / "limits.json"
    f.write_text(hl.limits_json("nightly"))
    monkeypatch.setenv("HEC_LIMITS_FILE", str(f))
    L = quota.load_limits()                                   # what the nightly job's providers count on
    assert L["groq"]["ash"] == 5400 and L["groq"]["rpm"] == 15 and L["cloudflare"]["neurons_per_day"] == 7500
    assert L["groq"]["margin"] == 0.9 and L["cloudflare"]["neurons_per_audio_min"] == quota.DEFAULTS["cloudflare"]["neurons_per_audio_min"]


def test_old_logs_are_pruned_and_the_r2_memory_is_dropped_with_the_audio(tmp_path, world):
    api, live, calls, lines, clock = world
    logs = tmp_path / "logs"
    logs.mkdir()
    for day in ("20261001", "20261031", "20261101", "20261201"):
        (logs / f"highlights-{day}.log").write_text("x")
    (logs / "other.log").write_text("x")
    assert hl.prune_logs(logs, datetime(2026, 12, 1)) == 2
    assert sorted(p.name for p in logs.iterdir()) == ["highlights-20261101.log", "highlights-20261201.log", "other.log"]
    api._in_r2 = {"a": True}
    live._drop_cache()
    assert not hasattr(api, "_in_r2")


def test_a_judge_that_asks_to_wait_for_the_register_is_asked_again_every_5_minutes(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(100)
    wait = {"status": "failed", "reason": "The register has not been taken yet.", "retry": True, "cards": 0}
    api.judge_answers = [wait, wait, {"status": "ready", "cards": 1}]
    finish(api, clock, 200)
    live.tick()
    assert len(api.judge_calls) == 1 and api.runs[SESSION]["status"] == "live"   # the judge set it back to live
    consent_before = api.consent_calls
    for t in (230, 300, 499):
        clock.sec = t
        live.tick()
    assert len(api.judge_calls) == 1 and api.consent_calls == consent_before     # nothing before 5 minutes
    clock.sec = 500
    live.tick()
    assert len(api.judge_calls) == 2 and api.consent_calls == consent_before + 1  # the normal flow: consent first
    clock.sec = 800
    live.tick()
    assert len(api.judge_calls) == 3 and api.runs[SESSION]["status"] == "ready"
    assert api.judge_calls[0] == api.judge_calls[2]                               # the same words, kept meanwhile
    assert len(calls) == 2                                                        # transcribed once
    judging = [w for w in api.run_writes if w[0] == "update" and w[2].get("status") == "judging"]
    assert len(judging) == 3
    assert not any(w[2].get("status") == "failed" for w in api.run_writes)        # never written failed
    clock.sec = 1200
    live.tick()
    assert len(api.judge_calls) == 3
    assert not any("register" in ln.lower() for ln in lines)                      # codes only in the log


def test_a_lesson_waiting_for_its_register_is_forgotten_when_it_leaves_the_queue(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(100)
    api.judge_answers = [{"status": "failed", "reason": "The register has not been taken yet.", "retry": True, "cards": 0}]
    finish(api, clock, 200)
    live.tick()
    assert SESSION in live.lessons
    api.runs[SESSION]["status"] = "skipped"                  # e.g. the day is over: no longer in the queue
    clock.sec = 600
    live.tick()
    assert SESSION not in live.lessons and len(api.judge_calls) == 1


def test_teacher_lapel_speech_during_a_room_window_is_flagged_word_by_word(world):
    api, live, calls, lines, clock = world
    api.marks = [mark(20, ids=[KID_A]), mark(30, "teacher")]
    api.add_chunks(50)
    # Build matching teacher-track chunks for 10..40 s where the teacher speaks loudly on lapel for the first 1.1 s
    # of the sent slice (src = 19.5 s -> words at 0.6..0.8 s and 0.85..1.05 s fall in teacher speech; words at
    # 1.1..1.3 s and 1.35..1.55 s are after the lapel falls silent).
    t = np.arange(CHUNK_S * 16000) / 16000.0
    loud = (0.7 * np.sin(2 * np.pi * 600 * t)).astype(np.float32)
    quiet = np.zeros(CHUNK_S * 16000, dtype=np.float32)
    for k in (1, 2, 3):
        x = quiet.copy()
        if k == 1:
            x[int(9.5 * 16000):] = loud[int(9.5 * 16000):]          # 19.5..20.0 s
        elif k == 2:
            x[: int(0.58 * 16000)] = loud[: int(0.58 * 16000)]      # 20.0..20.58 s (1.08 s from src=19.5 s)
        buf = io.BytesIO()
        sf.write(buf, x, 16000, format="FLAC", subtype="PCM_16")
        data = buf.getvalue()
        path = f"{REC}/teacher/{k:05d}.flac"
        api.files[path] = data
        api.chunks.append({"recording_id": REC, "track": "teacher", "seq": k, "t_start_ms": k * CHUNK_S * 1000,
                           "t_end_ms": (k + 1) * CHUNK_S * 1000, "storage_path": path, "confirmed_at": iso(40),
                           "byte_size": len(data), "sha256": hashlib.sha256(data).hexdigest()})
    finish(api, clock, 200)
    live.tick()
    assert len(api.judge_calls) == 1
    words = api.judge_calls[0]["candidates"][0]["words"]
    assert words[0].get("teacher") is True and words[1].get("teacher") is True
    assert "teacher" not in words[2] and "teacher" not in words[3]
