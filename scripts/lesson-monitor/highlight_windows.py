"""Lesson highlights (owner, 1 Dec 2026; docs/LESSON_HIGHLIGHTS_BUILD.md, WP5): which moments of a lesson to
transcribe, and for which child. Pure: standard library only, no audio, no network, no clock (times are passed in).

All times here are EPOCH MILLISECONDS (the server's `at` / `created_at`), so marks, stars and awards of one lesson
share one clock even when the lesson has more than one recording. `place` then puts each window on one recording.
A recording's audio timeline starts at started_at - pre_start_ms (its "origin"); a chunk's t_start_ms, and a mark's
offset_ms, are milliseconds from that origin (the speaker marks' trigger: offset = (at - started_at) + pre_start_ms).

Candidate windows (one child each):
  * a speaker TAP naming exactly one child: [tap, next mark], the length clipped to 2-60 s. A tap naming two or more
    children (a conversation) is skipped: nobody could say whose words they were. Teacher, chorus and stop marks
    only end the previous window. Roll-call marks (roll_call_part) are never a window; they still end one.
  * a STAR: [press - 30 s, press + 2 s], press = the star's client_at when it lies within [at - 10 s, at] (a star
    picked through "who was it?" is saved up to 5 s after the press), else its server `at`; for the child it names,
    else for whoever a tap said was speaking at the press (a tap naming one child, at most 60 s before). A star naming two or more children is skipped, like a conversation.
  * an AWARD: [at - 25 s, at + 3 s] for a positive in-class award (type participation, points > 0, made by a person)
    to ONE child. An "award to many" (the same person gave another child points within 2 s: the attendance-proof
    rule) is not a moment of that child, and neither is a Pixel Pal copy, a streak bonus or a transcript award.
  * overlapping windows of one child are merged; the merged window's source is the strongest (star > award > tap).

A star is not attendance proof and nothing here makes it one.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone

TAP_MIN_MS = 2_000
TAP_MAX_MS = 60_000
STAR_BEFORE_MS = 30_000
STAR_AFTER_MS = 2_000
STAR_CLIENT_LEAD_MS = 10_000    # a star's client_at (the press) counts only up to this long before the server's at
AWARD_BEFORE_MS = 25_000
AWARD_AFTER_MS = 3_000
MANY_WITHIN_MS = 2_000          # "award to many": the attendance-proof rule's 2 seconds
SPEAKING_FOR_MS = TAP_MAX_MS    # a tap says who is speaking for at most this long
# A merged window can still grow while a star (30 s back) or an award (25 s back) may land on it. A star pressed up
# to 30 s after the window's end reaches back onto it, and is saved up to STAR_CLIENT_LEAD_MS after the press (the
# bound client_at is trusted within), so the window is transcribed once the server clock is this far past its end
# (or when the lesson is being finished): 30 + 10 + 2 + 3 s of margin = 45 s.
SETTLE_MS = STAR_BEFORE_MS + STAR_CLIENT_LEAD_MS + STAR_AFTER_MS + 3_000
MIN_WINDOW_MS = 1_000
COVER_TOLERANCE_MS = 250        # a hole this small between two pieces is not a hole
SOURCE_RANK = {"star": 0, "award": 1, "tap": 2}
NOT_LIVE_AWARDS = ("[Pixel Pal]", "Attendance streak bonus", "In-class award (from transcript)")
FINISHED = ("complete", "abandoned")

_FRACTION = re.compile(r"\.(\d+)")


def parse_ts(value) -> int | None:
    """A PostgREST timestamptz ("2026-12-01T10:15:30.123456+00:00", "...Z", any number of fraction digits) as epoch
    milliseconds; None for anything else."""
    if not isinstance(value, str) or not value:
        return None
    s = value.strip().replace(" ", "T", 1)
    if s.endswith("Z") or s.endswith("z"):
        s = s[:-1] + "+00:00"
    s = _FRACTION.sub(lambda m: "." + (m.group(1) + "000000")[:6], s, count=1)
    try:
        d = datetime.fromisoformat(s)
    except ValueError:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return int(round(d.timestamp() * 1000))


# ---------------------------------------------------------------------------------------------------- inputs
def speaker_marks(rows: list[dict]) -> list[dict]:
    """lesson_speaker_marks rows -> {kind, ids, at, roll_call}, oldest first (rows without a time are dropped)."""
    out = []
    for r in rows or []:
        at = parse_ts(r.get("at"))
        if at is None:
            continue
        out.append({"kind": str(r.get("kind") or ""), "ids": [x for x in (r.get("student_ids") or []) if x],
                    "at": at, "roll_call": r.get("roll_call_part") is not None})
    return sorted(out, key=lambda m: m["at"])


def star_press(at: int, client_at: int | None) -> int:
    """When the star was PRESSED. A star picked through the bar's "who was it?" is saved up to 5 s after the press,
    so the server's `at` can be late; the bar sends the press time as client_at. The device's clock is trusted only
    inside [at - STAR_CLIENT_LEAD_MS, at]; anything else (a wrong or future clock) is ignored and `at` is used.
    Working in epoch ms, using the press here IS the offset shift: offset_ms + (press - at) on the recording."""
    if client_at is not None and at - STAR_CLIENT_LEAD_MS <= client_at <= at:
        return client_at
    return at


def stars(rows: list[dict]) -> list[dict]:
    """lesson_highlight_marks rows -> {ids, at}, `at` being the press (star_press), oldest first."""
    out = []
    for r in rows or []:
        at = parse_ts(r.get("at"))
        if at is not None:
            out.append({"ids": [x for x in (r.get("student_ids") or []) if x],
                        "at": star_press(at, parse_ts(r.get("client_at")))})
    return sorted(out, key=lambda m: m["at"])


def awards(rows: list[dict]) -> list[dict]:
    """point_transactions rows of the lesson -> {student_id, points, by, at, type, notes} (notes stay in memory only,
    for the system-award test below)."""
    out = []
    for r in rows or []:
        at = parse_ts(r.get("created_at"))
        if at is None or not r.get("student_id"):
            continue
        try:
            pts = float(r.get("points") or 0)
        except (TypeError, ValueError):
            pts = 0.0
        out.append({"student_id": r["student_id"], "points": pts, "by": r.get("created_by"), "at": at,
                    "type": str(r.get("type") or ""), "notes": str(r.get("notes") or "")})
    return sorted(out, key=lambda a: a["at"])


# ---------------------------------------------------------------------------------------------------- windows
def _w(student_id: str, source: str, start: int, end: int) -> dict:
    return {"student_id": student_id, "source": source, "start": int(start), "end": int(end)}


def tap_windows(marks: list[dict]) -> list[dict]:
    out = []
    for i, m in enumerate(marks):
        if m["roll_call"] or m["kind"] != "student" or len(m["ids"]) != 1:
            continue
        nxt = marks[i + 1]["at"] if i + 1 < len(marks) else None
        length = TAP_MAX_MS if nxt is None else min(max(nxt - m["at"], TAP_MIN_MS), TAP_MAX_MS)
        out.append(_w(m["ids"][0], "tap", m["at"], m["at"] + length))
    return out


def speaking_at(marks: list[dict], t: int) -> str | None:
    """The one child a tap said was speaking at t (the latest mark at or before t, naming one child, at most
    SPEAKING_FOR_MS before), else None."""
    last = None
    for m in marks:
        if m["at"] > t:
            break
        last = m
    if last is None or last["roll_call"] or last["kind"] != "student" or len(last["ids"]) != 1:
        return None
    return last["ids"][0] if t - last["at"] <= SPEAKING_FOR_MS else None


def star_windows(star_rows: list[dict], marks: list[dict]) -> list[dict]:
    out = []
    for s in star_rows:
        if len(s["ids"]) > 1:
            continue
        who = s["ids"][0] if s["ids"] else speaking_at(marks, s["at"])
        if who:
            out.append(_w(who, "star", s["at"] - STAR_BEFORE_MS, s["at"] + STAR_AFTER_MS))
    return out


def live_award(a: dict) -> bool:
    return (a["type"] == "participation" and a["points"] > 0 and bool(a["by"])
            and not any(a["notes"].startswith(p) for p in NOT_LIVE_AWARDS))


def to_many(a: dict, all_rows: list[dict]) -> bool:
    """The attendance-proof rule: the same person gave ANOTHER child participation points within 2 seconds."""
    return any(o is not a and o["type"] == "participation" and o["by"] == a["by"] and o["student_id"] != a["student_id"]
               and abs(o["at"] - a["at"]) <= MANY_WITHIN_MS for o in all_rows)


def award_windows(award_rows: list[dict]) -> list[dict]:
    return [_w(a["student_id"], "award", a["at"] - AWARD_BEFORE_MS, a["at"] + AWARD_AFTER_MS)
            for a in award_rows if live_award(a) and not to_many(a, award_rows)]


def merge(windows: list[dict]) -> list[dict]:
    """One window per stretch of one child: overlapping (or touching) windows joined; the strongest source kept."""
    by: dict[str, list[dict]] = {}
    for w in windows:
        by.setdefault(w["student_id"], []).append(w)
    out = []
    for sid, ws in by.items():
        cur = None
        for w in sorted(ws, key=lambda x: (x["start"], x["end"])):
            if cur is not None and w["start"] <= cur["end"]:
                cur["end"] = max(cur["end"], w["end"])
                if SOURCE_RANK[w["source"]] < SOURCE_RANK[cur["source"]]:
                    cur["source"] = w["source"]
                continue
            cur = dict(w)
            out.append(cur)
    return sorted(out, key=lambda x: (x["start"], x["student_id"]))


def build(mark_rows: list[dict], star_rows: list[dict], award_rows: list[dict]) -> list[dict]:
    """The lesson's merged candidate windows (epoch ms) from the raw rows of the three tables."""
    marks = speaker_marks(mark_rows)
    return merge(tap_windows(marks) + star_windows(stars(star_rows), marks) + award_windows(awards(award_rows)))


# ---------------------------------------------------------------------------------------------------- recordings
def place(windows: list[dict], recordings: list[dict]) -> list[dict]:
    """Each window on the recording it overlaps most (a later recording wins a tie), clipped to that recording's
    audio: [origin, audio_end] (audio_end None = still recording). Adds recording_id, and a, b: the window in that
    recording's own milliseconds. A window that keeps less than MIN_WINDOW_MS is dropped."""
    out = []
    for w in windows:
        best, best_len = None, 0
        for r in sorted(recordings, key=lambda r: r["origin"]):
            lo = max(w["start"], r["origin"])
            hi = w["end"] if r.get("audio_end") is None else min(w["end"], r["audio_end"])
            if hi - lo >= best_len and hi - lo > 0:
                best, best_len = r, hi - lo
        if best is None or best_len < MIN_WINDOW_MS:
            continue
        start = max(w["start"], best["origin"])
        end = w["end"] if best.get("audio_end") is None else min(w["end"], best["audio_end"])
        out.append(dict(w, start=start, end=end, recording_id=best["id"],
                        a=start - best["origin"], b=end - best["origin"]))
    return out


def key(w: dict) -> str:
    """Stable while the window does not change; never holds a name."""
    return f"{w['student_id']}:{w['start']}:{w['end']}"


def due(w: dict, now_ms: int) -> bool:
    """Late enough that no star or award can still land on it."""
    return now_ms >= w["end"] + SETTLE_MS


def coverage(chunks: list[dict], a: int, b: int) -> tuple[bool, bool]:
    """(covered, some): whether CONFIRMED pieces cover [a, b] of the recording (holes up to COVER_TOLERANCE_MS
    allowed), and whether any confirmed piece overlaps it at all. A piece registered but not confirmed yet does not
    count: the window waits for it."""
    spans = sorted((int(c["t_start_ms"]), int(c["t_end_ms"])) for c in chunks
                   if c.get("confirmed_at") and int(c["t_end_ms"]) > a and int(c["t_start_ms"]) < b)
    if not spans:
        return False, False
    at = a
    for s, e in spans:
        if s > at + COVER_TOLERANCE_MS:
            return False, True
        at = max(at, e)
    return at + COVER_TOLERANCE_MS >= b, True


def judge_due(recordings: list[dict], lesson_end_ms: int | None, now_ms: int, last_new_piece_ms: int,
              ended_grace_ms: int = 60_000, quiet_ms: int = 180_000) -> bool:
    """Time to judge the lesson: every recording of it is finished (complete, or abandoned) and a minute has passed
    since the last one ended (a teacher who stopped by mistake starts again within it), or the lesson ended 3 minutes
    ago and no new piece has arrived for 3 minutes."""
    if recordings and all(r.get("status") in FINISHED for r in recordings):
        ends = [r.get("ended_ms") for r in recordings]
        if all(e is not None for e in ends) and now_ms >= max(ends) + ended_grace_ms:
            return True
        if any(e is None for e in ends):
            return True
    if lesson_end_ms is not None and now_ms >= lesson_end_ms + quiet_ms and now_ms - last_new_piece_ms >= quiet_ms:
        return True
    return False
