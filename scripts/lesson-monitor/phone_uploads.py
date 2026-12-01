"""Phone recordings uploaded under Record & transcripts, transcribed by the lesson engine (owner, 1 Dec 2026).

"This is mars recording, add it to the engine and start the transcription. Also let me be able to upload from my
phone." A phone's recording of a lesson is far over Whisper's 25 MB cap (an iPhone voice memo is about 1 MB a
minute), and Whisper looped one sentence through 15 of the 25 minutes of the Mars start. So a recording over the
cap goes to R2 (bucket class-recordings, through the hec-files Worker, up to 100 MB) and its class_transcripts row
waits with processing_stage QUEUED. Between lessons, nightly --watch takes each such row (a conditional claim, so
two runs never take one row), transcribes the audio with the same engine as a lesson (Groq + Cloudflare reconciled,
beam-5 re-checks here: providers/remote.py) and hands the segments to transcribe-lesson-audio, which labels the
speakers, writes the transcript and chains the analysis exactly as for a Whisper upload. The lesson the uploader
picked ("Which lesson?") is put back into analysis.session_match once the analysis (which rewrites `analysis`)
is done; session_id is never written (root AGENTS.md, "Schedule -> Class report page").

The audio is decoded in memory and never written to disk. The log carries ids, counts and codes, never a word of
the transcript. A row whose job was stopped goes back to the queue; one that failed says so on the row."""
from __future__ import annotations

import time
from datetime import datetime, timezone

QUEUED = "queued_for_monitor"
WORKING = "monitor_transcribing"   # the screen gives a row at this stage hours, not 20 minutes, before calling it stalled
BUCKET = "class-recordings"
SR = 16000
MAX_ROWS = 3             # per look: lessons come first, the next look takes the rest
ANALYSIS_WAIT_S = 600    # how long to wait for analyze-transcript before filing the row under its lesson
MAX_SEGMENTS = 20000


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def waiting(api, limit: int = MAX_ROWS) -> list[dict]:
    """Rows waiting for the engine, oldest first (admin reads every class's transcripts through RLS)."""
    return api.select("class_transcripts", {
        "status": "eq.processing", "processing_stage": f"eq.{QUEUED}", "source_format": "eq.audio",
        "select": "id,class_id,audio_storage_path,audio_mime_type,analysis,created_at",
        "order": "created_at.asc", "limit": str(limit)})


def claim(api, row: dict) -> bool:
    """Take the row only while it is still queued: a second run, or a person's retry, finds nothing to take."""
    got = api.update("class_transcripts", {"id": f"eq.{row['id']}", "processing_stage": f"eq.{QUEUED}"},
                     {"processing_stage": WORKING, "processing_started_at": now_iso(), "error_message": None})
    return bool(got)


def chosen_lesson(analysis) -> dict | None:
    """The uploader's "Which lesson?" choice, as the screen saved it ({session_id, by, at}); None when there is none."""
    m = analysis.get("session_match") if isinstance(analysis, dict) else None
    return dict(m) if isinstance(m, dict) and "session_id" in m else None


def decode16k(data: bytes):
    """Any phone format (m4a/AAC through PyAV, WAV/FLAC/Ogg through libsndfile) as 16 kHz mono float32."""
    import audio
    x, sr = audio.decode(data)
    return audio.resample(x, sr, SR)


def segments_for_function(segs: list[dict]) -> list[dict]:
    """The engine's segments in the shape transcribe-lesson-audio takes: start, end (seconds), text."""
    out = []
    for s in segs or []:
        text = " ".join(str(s.get("text") or "").split())
        try:
            a, b = float(s["start"]), float(s["end"])
        except (KeyError, TypeError, ValueError):
            continue
        if not text or a != a or b != b or a < 0:
            continue
        out.append({"start": round(a, 2), "end": round(max(a, b), 2), "text": text[:2000]})
    out.sort(key=lambda s: s["start"])
    return out[:MAX_SEGMENTS]


def _set(api, rid: str, values: dict) -> None:
    try:
        api.update("class_transcripts", {"id": f"eq.{rid}"}, values)
    except Exception:  # noqa: BLE001 - the row says what it can; the log has the code
        pass


def fail(api, rid: str, message: str) -> None:
    _set(api, rid, {"status": "failed", "processing_stage": "failed", "error_message": message[:500]})


def file_under_lesson(api, rid: str, match: dict, sleep=time.sleep, clock=time.time, wait_s: float = ANALYSIS_WAIT_S) -> str:
    """Wait for the analysis to finish (it rewrites `analysis`), then put the uploader's lesson choice back.
    A choice a person made meanwhile (on Match transcripts) is kept."""
    t0 = clock()
    while True:
        rows = api.select("class_transcripts", {"id": f"eq.{rid}", "select": "status,analysis"})
        if not rows:
            return "gone"
        r = rows[0]
        if r.get("status") in ("analyzed", "failed"):
            break
        if clock() - t0 > wait_s:
            return "analysis_still_running"
        sleep(10)
    analysis = dict(r["analysis"]) if isinstance(r.get("analysis"), dict) else {}
    if chosen_lesson(analysis) is not None:
        return "kept"
    analysis["session_match"] = match
    api.update("class_transcripts", {"id": f"eq.{rid}"}, {"analysis": analysis})
    return "filed"


def process_one(api, row: dict, transcribe_audio, log, stopped_exc=(), sleep=time.sleep, clock=time.time) -> str:
    """One queued phone recording, start to finish. `transcribe_audio(x)` is the engine (16 kHz float32 -> segments)."""
    rid = str(row["id"])
    if not claim(api, row):
        return "taken"
    match = chosen_lesson(row.get("analysis"))
    seconds = 0
    try:
        data = api.download_file(BUCKET, str(row.get("audio_storage_path") or ""))
        x = decode16k(data)
        del data
        seconds = int(len(x) / SR)
        if seconds < 1:
            fail(api, rid, "The lesson monitor found no audio in this file.")
            log(f"phone upload {rid}: no audio")
            return "no_audio"
        segs = segments_for_function(transcribe_audio(x))
        del x
        if not segs:
            fail(api, rid, "The lesson monitor heard no speech in this recording.")
            log(f"phone upload {rid}: no speech ({seconds} s)")
            return "no_speech"
        res = api.function("transcribe-lesson-audio", {"transcript_id": rid, "segments": segs, "duration": seconds})
        if isinstance(res, dict) and res.get("success") is False:
            raise RuntimeError("handoff_refused")
    except stopped_exc:
        _set(api, rid, {"processing_stage": QUEUED})  # the next run takes it again
        log(f"phone upload {rid}: stopped, back in the queue")
        raise
    except Exception as e:  # noqa: BLE001 - one bad file never ends the watch; a code, never content, is kept
        code = "".join(ch for ch in f"error_{type(e).__name__}".lower() if ch.isalnum() or ch == "_")[:40]
        fail(api, rid, f"The lesson monitor could not transcribe this recording ({code}). Upload it again, "
                       "or ask an admin to look at the lesson monitor's log.")
        log(f"phone upload {rid} failed: {code}")
        return "failed"
    log(f"phone upload {rid}: {len(segs)} segments from {seconds} s handed to the transcript pipeline")
    if match is None:
        return "done"
    try:
        how = file_under_lesson(api, rid, match, sleep=sleep, clock=clock)
    except Exception as e:  # noqa: BLE001
        how = f"error_{type(e).__name__}".lower()[:40]
    log(f"phone upload {rid}: lesson choice {how}")
    return "done"


def run(api, transcribe_audio, log, stopped=lambda: False, stopped_exc=(), rows: list[dict] | None = None) -> list[str]:
    """One look at the queue (or the rows already read from it). Never raises for a queue it cannot read."""
    if rows is None:
        try:
            rows = waiting(api)
        except Exception as e:  # noqa: BLE001
            log(f"phone uploads: queue not read ({type(e).__name__})")
            return []
    out = []
    for row in rows:
        if stopped():
            break
        out.append(process_one(api, row, transcribe_audio, log, stopped_exc))
    return out
