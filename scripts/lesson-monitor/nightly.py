"""The lesson monitor pilot's overnight job (Option A, D-28). Run by a person, in a terminal.

  PY = C:\\Users\\Dell\\hec-audio-eval\\.venv\\Scripts\\python.exe
  PY scripts\\lesson-monitor\\nightly.py                 # sign in, process tonight's lessons
  PY scripts\\lesson-monitor\\nightly.py --list          # sign in, show what is waiting, do nothing
  PY scripts\\lesson-monitor\\nightly.py --upload-drafts # save reports kept locally (token expired)
  PY scripts\\lesson-monitor\\nightly.py --no-upload     # the design's local-only path: report stays on this laptop
  PY scripts\\lesson-monitor\\nightly.py --watch --class Jupiter --date today --careful --stop-after-done --stop-at 07:00
      # one class, one day: wait for that recording to finish, transcribe it with a wider search, save the
      # report, ask for the class report (which grades each child's speaking near the end of the lesson), stop.
      # scripts\\lesson-monitor\\watch_jupiter_tonight.ps1 runs exactly this.

What one lesson goes through (nothing leaves this laptop except the finished
report, which goes to the database where only the lesson's teacher can read it):
  1. lesson_monitor_begin: the database checks again that the class is on, every
     child has the monitor consent, and the pilot's own teacher taught it.
  2. Download the recorder's chunks of both tracks with the signed-in person's
     own session to pilot\\audio\\<recording>\\, checking every chunk's size and SHA-256.
     A chunk comes from Cloudflare R2 when the file is there (a 5-minute link the Worker
     gives the signed-in person) and from Supabase Storage otherwise (supa.Api.download);
     each chunk is fetched ONCE. The server's copy is removed by the recorder-retention
     function after the report is saved; this job never deletes server files and never needs
     a recording's server audio again once its report is saved. If the audio is already gone
     the run is recorded as refused "audio_gone" (final, never retried).
  3. Join each track, measure per-second levels, cut the scheduled lesson out,
     transcribe the room track locally with the B2b settings.
  4. Build the report (report.py).
  5. DELETE the audio copy, and prove it by listing the folder (0 files).
  6. Save the report (lesson_monitor_save_report), or keep it as a local draft.

While it works it asks the database between chunks, while transcribing, and again
before it keeps or saves anything (lesson_monitor_may_continue): if the class was
switched off or a child's consent was withdrawn, it stops and deletes its audio copy
and any draft of that lesson. At the start it also deletes every local draft the
database no longer allows (lesson_monitor_keep_check), and a STOP file makes it delete
all local audio and drafts before it exits. A database that cannot be reached is not a yes: after a
15-minute grace the job stops and deletes the same way, and nothing is kept or saved unless the database
answers "ok" at the last look, which asks again every 30 s through that grace (a pasted --token lasts
about an hour: finish inside it).

progress.py, in a second window, shows a bar for each lesson and the time left. It reads
pilot\\progress.json, which this writes as it goes: recording ids, steps and numbers only.

Refuses to start: while pilot\\STOP exists (the kill switch); before step 0 has
passed for words (step0.py score); if the pilot folder is inside a git repo.
Logs (pilot\\logs) carry recording ids, counts and short codes only.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import sys
import time

import numpy as np
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pilot_common as pc  # noqa: E402
import plan  # noqa: E402
import report  # noqa: E402
import rerun_requests  # noqa: E402
import voiceprints  # noqa: E402

# The voice step (24 Nov 2026). None = off: the voiceprint migration (20261124120000) is not pasted,
# or this run could not reach its consent list. main() sets it; tests set it directly.
VOICE: dict | None = None

# The remote transcribers (27 Nov 2026, the Oracle server): [Groq, Cloudflare] when --remote and their credentials
# are on this machine; None = the local transcriber only, as on the laptop. main() sets it; tests set it directly.
REMOTE: list | None = None
# --watch: the server's check-in for Admin > Fix it (checkin.py, 8 Dec 2026); None outside --watch.
CHECKIN = None
# --watch: the thread that makes Lark mic tracks beside the report (lark_lane.py, 10 Dec 2026); None outside --watch.
LANE = None


def _say(state: str, **detail) -> None:
    """Tell Admin > Fix it where the server is (never raises, never stops the work)."""
    if CHECKIN is not None:
        CHECKIN.send(state, detail)

FINAL_REFUSALS = ("consent_missing", "other_teacher", "no_teacher")

# Careful transcription (--careful): a wider beam search than the B2b settings' greedy decoding. Slower (roughly
# twice), a little more accurate on quiet or accented speech. It is recorded in the report's own "settings", so the
# report says which decoding made it; nothing else about B2b changes.
CAREFUL_BEAM = 5


def filter_pending(rows: list[dict], class_ids: set[str] | None, day: str | None) -> list[dict]:
    """Keep only the waiting recordings of the chosen classes and day (None = no filter). Pure."""
    return [r for r in rows
            if (not class_ids or r.get("class_id") in class_ids) and (not day or str(r.get("session_date")) == day)]


def resolve_day(value: str | None, today: date | None = None) -> str | None:
    """"today" / "yesterday" / YYYY-MM-DD -> an ISO date; None stays None. Raises ValueError on anything else."""
    if not value:
        return None
    v = value.strip().lower()
    t = today or date.today()
    if v == "today":
        return t.isoformat()
    if v == "yesterday":
        return (t - timedelta(days=1)).isoformat()
    return date.fromisoformat(v).isoformat()


def resolve_classes(api, name: str | None) -> set[str] | None:
    """The class(es) whose name contains `name`, read with the signed-in person's permissions. Refuses (ValueError)
    when none match, so a typo never means "every class"."""
    if not name:
        return None
    found = api.select("classes", {"name": f"ilike.*{name}*", "select": "id,name"}) or []
    ids = {c["id"] for c in found}
    if not ids:
        raise ValueError(f"no class has a name containing '{name}'")
    return ids


# ------------------------------------------------------------------ step 0
def read_step0(path: Path | None = None) -> dict:
    p = path or pc.step0_result_file()
    if not p.exists():
        return {}
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except ValueError:
        return {}


def step0_allows_running(s: dict) -> tuple[bool, str]:
    if not s:
        return False, "step 0 has not been scored yet (step0.py make, the teacher marks it, step0.py score)"
    if not s.get("words_pass"):
        return False, "step 0 did not pass for words: the pilot does not start (design: consider Option C)"
    if not s.get("grammar_pass"):
        return False, "step 0 did not pass for keeping children's grammar as said: the pilot does not start"
    return True, ""


# ------------------------------------------------------------------ local files
def wipe_audio() -> int:
    """Delete every audio copy left in pilot\\audio (a crash, a power cut). Returns files removed."""
    d = pc.audio_dir()
    n = len(pc.files_under(d))
    pc.empty_dir(d)  # the folder stays: on the server it is a tmpfs mount
    return n


def delete_audio_copy(folder: Path, writer=None) -> int:
    """Delete one lesson's audio copy and return how many files a fresh listing still finds (must be 0)."""
    if writer is not None:
        writer.close()  # Windows will not delete a file that is still open
    if folder.exists():
        shutil.rmtree(folder, ignore_errors=True)
    return len(pc.files_under(folder))


def expire_drafts(today: date, keep_days: int = 30) -> int:
    n = 0
    for f in sorted(pc.drafts_dir().glob("*.json")) if pc.drafts_dir().exists() else []:
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
            lesson = date.fromisoformat(d.get("session_date", "1970-01-01"))
        except (ValueError, OSError):
            lesson = date(1970, 1, 1)
        if lesson < today - timedelta(days=keep_days):
            f.unlink(missing_ok=True)
            f.with_suffix(".html").unlink(missing_ok=True)
            n += 1
    return n


def remove_draft(rid: str) -> None:
    f = pc.drafts_dir() / f"{rid}.json"
    f.unlink(missing_ok=True)
    f.with_suffix(".html").unlink(missing_ok=True)


def purge_local_drafts(api) -> int:
    """Delete every local draft the database no longer allows: class switched off, a child's consent
    withdrawn or missing, recording gone. Withdrawals and kill switches pressed in the app reach the
    laptop here. A draft that cannot be checked (offline) is kept and says so. Returns drafts deleted."""
    from supa import ApiError
    files = sorted(pc.drafts_dir().glob("*.json")) if pc.drafts_dir().exists() else []
    if not files:
        return 0
    ids = [f.stem for f in files]
    try:
        answers = api.rpc("lesson_monitor_keep_check", {"p_recordings": ids}) or []
    except ApiError as e:
        pc.log(f"start: could not check {len(ids)} local drafts against the database (HTTP {e.status}); they stay for now")
        return 0
    keep = {a["recording_id"]: bool(a.get("keep")) for a in answers}
    n = 0
    for rid in ids:
        if not keep.get(rid, False):
            remove_draft(rid)
            n += 1
    return n


def write_draft(rec: dict, body: dict, audio_s: int, proc_s: int, html_copy: bool) -> Path:
    f = pc.out(pc.drafts_dir() / f"{rec['recording_id']}.json")
    f.write_text(json.dumps({"recording_id": rec["recording_id"], "session_date": rec["session_date"],
                             "session_id": rec.get("session_id"),
                             "audio_seconds": audio_s, "processing_seconds": proc_s, "body": body}), encoding="utf-8")
    if html_copy:
        f.with_suffix(".html").write_text(report.render_html(body, f"Lesson report {rec['session_date']}"), encoding="utf-8")
    return f


# ------------------------------------------------------------------ database reads
def fetch_targets(api, row: dict) -> dict:
    """The teacher's typed words for that lesson, else the class's video-homework word list due
    within a week of it, else none. Read with the signed-in person's own permissions."""
    from supa import ApiError
    try:
        t = api.select("lesson_monitor_targets", {"session_id": f"eq.{row['session_id']}", "select": "words,structures"})
        if t and (t[0].get("words") or t[0].get("structures")):
            return {"source": "teacher", "words": t[0].get("words") or [], "structures": t[0].get("structures") or []}
        d0 = date.fromisoformat(row["session_date"])
        hw = api.select("homeworks", {"class_id": f"eq.{row['class_id']}", "due_date": f"gte.{d0}",
                                      "and": f"(due_date.lte.{d0 + timedelta(days=8)})", "select": "id"})
        ids = [h["id"] for h in hw][:20]
        if ids:
            rub = api.select("video_homework_rubrics", {"homework_id": f"in.({','.join(ids)})",
                                                         "select": "target_vocabulary,target_grammar"})
            words = sorted({w.strip().lower() for r in rub for w in (r.get("target_vocabulary") or []) if w and w.strip()})[:40]
            structs = sorted({s.strip() for r in rub for s in (r.get("target_grammar") or []) if s and s.strip()})[:10]
            if words or structs:
                return {"source": "homework", "words": words, "structures": structs}
    except (ApiError, ValueError, KeyError):
        pass
    return {"source": "none", "words": [], "structures": []}


# ------------------------------------------------------------------ one lesson
def process_one(api, row: dict, model, step0: dict, keep_local: bool, prog=None) -> str:
    """Returns a short outcome code. Never raises for a lesson-level problem."""
    from supa import ApiError, AudioGone, not_answered
    import audio
    import transcribe

    rid = row["recording_id"]
    t_start = time.time()
    guard = pc.Guard(api, rid)
    b = api.rpc("lesson_monitor_begin", {"p_recording": rid})
    if not b or not b.get("ok"):
        why = (b or {}).get("reason", "refused")
        if why in FINAL_REFUSALS:
            api.rpc("lesson_monitor_record_run", {"p_recording": rid, "p_outcome": "refused", "p_reason": why})
        pc.log(f"{rid} not processed: {why}")
        return why

    folder = pc.out(pc.audio_dir() / rid)
    room = None
    try:
        chunks = api.select("class_recording_chunks", {
            "recording_id": f"eq.{rid}", "select": "track,seq,storage_path,byte_size,sha256,t_start_ms,t_end_ms,confirmed_at",
            "order": "track.asc,seq.asc"})
        # A recording that was stopped late or never finished can hold chunks that were registered but never
        # confirmed, or a hole. Transcribe what is there (owner, 30 Nov 2026: never throw audio away): only
        # confirmed chunks are used, a hole is silence on the timeline, and only "no room audio at all" refuses.
        confirmed = [c for c in chunks if c.get("confirmed_at")]
        if len(confirmed) != len(chunks):
            pc.log(f"{rid} {len(chunks) - len(confirmed)} unconfirmed chunk(s) left out; transcribing the rest")
        chunks = confirmed
        by, problems = plan.check_chunks(chunks)
        problems = [p for p in problems if not p.startswith(("seq_gap_", "unconfirmed_"))]
        for t in by:
            by[t] = sorted(by[t], key=lambda c: int(c["seq"]))
        if any(p.endswith("_room") for p in problems):
            code = "room_track_incomplete"
            api.rpc("lesson_monitor_record_run", {"p_recording": rid, "p_outcome": "refused", "p_reason": code})
            pc.log(f"{rid} refused: {code} ({','.join(problems)})")
            return code
        use_teacher = not any(p.endswith("_teacher") for p in problems)
        has_mics = any(by.get(m) for m in LARK_MICS)  # the Lark transmitters (28 Nov 2026); none = the old path exactly
        if has_mics:  # a file the teacher deleted (30 Nov 2026): its chunks are never located nor downloaded
            _lark_mark_deleted(api, rid, by)
        locate = getattr(api, "locate", None)
        if locate is not None:  # where each chunk lives (R2 or Supabase): a few requests now, none per chunk
            locate([c["storage_path"] for t in ("room", "teacher") if t == "room" or use_teacher for c in by[t]]
                   + ([c["storage_path"] for m in LARK_MICS for c in by.get(m) or [] if not c.get("deleted")]
                      if has_mics else []))
        window = plan.lesson_window(row)
        room = audio.TrackJoiner(window, pc.out(folder / "room16k.wav"))
        teacher = audio.TrackJoiner(window, pc.out(folder / "teacher16k.wav") if has_mics and use_teacher else None)
        n_bytes, n_done = 0, 0
        n_all = len(by["room"]) + (len(by["teacher"]) if use_teacher else 0)
        for track, joiner in (("room", room), ("teacher", teacher)):
            if track == "teacher" and not use_teacher:
                continue
            for c in by[track]:
                if prog:
                    prog.step(rid, "downloading", n_done, n_all)
                n_done += 1
                if guard.should_stop():
                    raise transcribe.Stopped()
                data = api.download(c["storage_path"])
                if len(data) != int(c["byte_size"]) or hashlib.sha256(data).hexdigest() != c["sha256"]:
                    raise ValueError("chunk_hash_mismatch")
                n_bytes += len(data)
                joiner.add(data, int(c["t_start_ms"]))
        room.close()
        teacher.close()
        pc.log(f"{rid} downloaded {sum(len(by[t]) for t in ('room', 'teacher') if t == 'room' or use_teacher)} chunks, "
               f"{n_bytes // 1_000_000} MB; lesson {int(window[1] - window[0])} s")
        lv_room = room.levels_in_window()
        lv_teacher = teacher.levels_in_window() if use_teacher else {"db": None, "peak": None, "cov": None, "until_s": None}

        markers = api.select("class_recording_markers", {"recording_id": f"eq.{rid}", "kind": "in.(gap,device_change)",
                                                          "select": "kind,t_ms"})
        markers = [{"kind": m["kind"], "t_s": m["t_ms"] / 1000.0 - window[0]} for m in markers]
        targets = fetch_targets(api, row)

        if guard.should_stop():
            raise transcribe.Stopped()
        lark = None
        if has_mics:
            lark = _lark_prepare(api, row, by, window, folder, guard, use_teacher)
        wav = lark.composite if lark is not None and lark.ok else folder / "room16k.wav"
        duration = window[1] - window[0]
        t_tr = time.time()
        if prog:
            prog.step(rid, "transcribing", 0, duration)
        if REMOTE is not None:
            segs, tsettings = transcribe_remote(rid, wav, model, guard,
                                                (lambda t: prog.step(rid, "transcribing", t, duration)) if prog else None)
        else:
            segs = transcribe.transcribe(model, str(wav), should_stop=guard.should_stop,
                                         on_progress=(lambda t: prog.step(rid, "transcribing", t, duration)) if prog else None)
            tsettings = transcribe.settings()
        if prog:
            prog.transcribed(rid, time.time() - t_tr, duration)
            prog.step(rid, "saving")
        body = report.build_report(
            segs, {"teacher_db": lv_teacher["db"], "teacher_cov": lv_teacher["cov"], "teacher_peak": lv_teacher["peak"],
                   "room_db": lv_room["db"], "room_cov": lv_room["cov"]},
            duration, targets, markers, step0,
            {"room_until_s": lv_room["until_s"], "teacher_until_s": lv_teacher["until_s"]},
            dict(tsettings, job=pc.JOB_VERSION, step0_talk=bool(step0.get("talk_pass"))),
            offset_s=window[0])
        t_voice = time.time()
        if lark is not None:
            body["settings"]["lark"] = lark.settings()
        if lark is not None and lark.ok:
            vres = _lark_finish(api, row, body, lark, window, guard)
        else:
            vres = run_voice(api, row, folder / "room16k.wav", body, lv_teacher, lv_room, window, duration, guard)
        pc.log(f"{rid} timing: download {int(t_tr - t_start)} s, transcription {int(t_voice - t_tr)} s, "
               f"voices {int(time.time() - t_voice)} s, lesson {int(duration)} s")
    except transcribe.Stopped:
        left = delete_audio_copy(folder, room)
        remove_draft(rid)
        pc.log(f"{rid} STOPPED ({guard.reason()}); audio copy and any draft deleted ({left} files left)")
        return "stopped"
    except AudioGone:
        # The server no longer has the audio (retention ran, or it never arrived): nothing to retry. A final,
        # clean outcome, so the recording stops being offered; a lesson without a report has nothing to lose.
        left = delete_audio_copy(folder, room)
        remove_draft(rid)
        try:
            api.rpc("lesson_monitor_record_run", {"p_recording": rid, "p_outcome": "refused", "p_reason": "audio_gone"})
        except ApiError:
            pass  # e.g. the lesson already has its report: nothing else to record
        pc.log(f"{rid} audio no longer on the server; recorded as refused (audio_gone); audio copy deleted ({left} files left)")
        return "audio_gone"
    except (Exception, SystemExit) as e:  # one lesson's failure never ends the night; a code, never content, is kept
        # SystemExit too: whatever ends the job, the children's audio copy goes first.
        left = delete_audio_copy(folder, room)
        remove_draft(rid)  # a lesson that failed leaves nothing unverified behind
        if isinstance(e, ApiError) and _hiccup(e):
            pc.log(f"{rid} transient database/network fault ({e.status}); will retry on next poll ({left} files left)")
            return "failed"
        code = str(e) if str(e) == "chunk_hash_mismatch" else f"error_{type(e).__name__.lower()}"[:40]
        code = "".join(ch for ch in code if ch.isalnum() or ch == "_").lower() or "error"
        try:
            api.rpc("lesson_monitor_record_run", {"p_recording": rid, "p_outcome": "failed", "p_reason": code})
        except ApiError:
            pass
        pc.log(f"{rid} failed: {code}; audio copy deleted ({left} files left)")
        return "failed"
    finally:
        if room is not None:
            room.close()

    left = delete_audio_copy(folder)
    if left:
        pc.log(f"{rid} WARNING: {left} audio files could not be deleted from the pilot folder - delete them by hand")
    else:
        pc.log(f"{rid} report built ({len(body['lines'])} lines); audio copy deleted (0 files left)")
    audio_s, proc_s = int(duration), int(time.time() - t_start)
    # The last look before anything is kept or saved: the class may have been stopped, or a child's
    # consent withdrawn, while the laptop worked.
    # Only a database that says "ok" lets anything be kept: an unreachable one is not a yes, so the last look
    # asks again for up to the guard's grace (a Wi-Fi drop at this moment cost Jupiter's report, 27 Nov 2026).
    final = guard.final_verdict()
    if final != "ok":
        remove_draft(rid)
        pc.log(f"{rid} NOT kept: {guard.reason()}; report dropped, nothing saved")
        _say_why_no_report(api, rid, "stopped_before_saving")
        return "stopped"
    if keep_local:
        write_draft(row, body, audio_s, proc_s, html_copy=True)
        pc.log(f"{rid} kept on this laptop only (--no-upload)")
        return "kept_local"
    bad = finite_numbers(body)
    if bad:
        pc.log(f"{rid} {len(bad)} figure(s) were not numbers (NaN/inf), saved as empty: {', '.join(bad[:12])}"[:400])
    try:
        try:
            api.rpc("lesson_monitor_save_report", {"p_recording": rid, "p_job_version": pc.JOB_VERSION, "p_body": body,
                                                   "p_audio_seconds": audio_s, "p_processing_seconds": proc_s})
        except ApiError as e:
            if "mics" not in body or "unknown part: mics" not in (e.message or ""):
                raise
            import multimic  # 20261128180000 not pasted yet: the report goes without its mics part (talk time hidden)
            multimic.strip_mics(body)
            pc.log(f"{rid} the database has no mics part yet (20261128180000); saved without it")
            api.rpc("lesson_monitor_save_report", {"p_recording": rid, "p_job_version": pc.JOB_VERSION, "p_body": body,
                                                   "p_audio_seconds": audio_s, "p_processing_seconds": proc_s})
        pc.log(f"{rid} report saved for the lesson's teacher")
        finish_voice(api, row, vres)
        follow_class_report(api, row)
        return "saved"
    except ApiError as e:
        if not_answered(e.status):
            write_draft(row, body, audio_s, proc_s, html_copy=False)
            pc.log(f"{rid} could not be saved now (HTTP {e.status}); kept as a local draft, tried again soon")
            return "draft"
        pc.log(f"{rid} refused by the database: {e.message}; nothing kept")
        _say_why_no_report(api, rid, "report_refused")
        return "refused"


def _say_why_no_report(api, rid: str, code: str) -> None:
    """A report that was made and not kept says so on the lesson, where Admin > Fix it reads it. Never raises: a class
    that was switched off, or a lesson that has its report already, refuses the note too, and that is fine."""
    try:
        api.rpc("lesson_monitor_record_run", {"p_recording": rid, "p_outcome": "failed", "p_reason": code})
    except Exception as e:  # noqa: BLE001
        pc.log(f"{rid} the reason could not be noted: error_{type(e).__name__.lower()}")


# ------------------------------------------------------------------ remote transcription
def may_send_for(guard):
    """Asked before EVERY upload to Groq or Cloudflare: lesson_monitor_may_continue, fresh, must say "ok". An
    unreachable database is not a yes: that piece is then transcribed here instead (and the guard's grace decides
    whether the job goes on at all). Thread-safe: both providers upload at once."""
    import threading
    lock = threading.Lock()

    def may_send() -> bool:
        with lock:
            return guard.verdict(force=True) == "ok"
    return may_send


def _shift(seg: dict, off: float) -> dict:
    s = dict(seg, start=round(seg["start"] + off, 3), end=round(seg["end"] + off, 3))
    s["words"] = [dict(w, start=round(w["start"] + off, 3), end=round(w["end"] + off, 3)) for w in seg.get("words") or []]
    return s


def transcribe_remote(rid: str, wav: Path, model, guard, on_progress=None) -> tuple[list[dict], dict]:
    """The lesson through Groq + Cloudflare, reconciled, with this machine's beam-5 re-checks (providers/remote.py).
    Returns the segments and the report's transcription settings."""
    import transcribe
    from providers import remote
    x = transcribe.read_wav16k(str(wav))
    send = may_send_for(guard)
    for p in REMOTE or []:
        p.may_send = send

    def recheck(piece, off):
        return [_shift(s, off) for s in transcribe.transcribe(model, piece, should_stop=guard.should_stop)]

    segs, st = remote.transcribe_lesson(x, REMOTE or [], recheck if model is not None else None, guard.should_stop,
                                        transcribe.Stopped, lambda line: pc.log(f"{rid} {line}"), on_progress)
    st["recheck"] = {"engine": "faster-whisper", "model": transcribe.B2B["model"], "beam_size": transcribe.B2B["beam_size"],
                     "compute_type": transcribe.B2B["compute_type"]}
    return segs, st


def transcribe_phone_upload(x, model) -> list[dict]:
    """A phone recording uploaded under Record & transcripts (phone_uploads.py) through the same engine as a lesson:
    16 kHz float32 in, segments out. No lesson guard: the person who uploaded it chose to have it transcribed."""
    import transcribe
    if REMOTE is None:
        return transcribe.transcribe(model, x, should_stop=pc.stopped)
    from providers import remote
    for p in REMOTE:
        p.may_send = lambda: not pc.stopped()

    def recheck(piece, off):
        return [_shift(s, off) for s in transcribe.transcribe(model, piece, should_stop=pc.stopped)]

    segs, _ = remote.transcribe_lesson(x, REMOTE, recheck if model is not None else None, pc.stopped,
                                       transcribe.Stopped, lambda line: pc.log(f"phone upload {line}"))
    return segs


def _phone_uploads(api, model, transcribe):
    """Between lessons: phone recordings waiting for the engine (phone_uploads.py). Never ends the watch."""
    import phone_uploads
    try:
        rows = phone_uploads.waiting(api)
    except Exception as e:  # noqa: BLE001 - a database without the queue yet, a dropped line
        pc.log(f"phone uploads: queue not read ({type(e).__name__})")
        return model
    if not rows:
        return model
    _say("working", doing="phone")
    try:
        if model is None:
            model = transcribe.load_model()
        phone_uploads.run(api, lambda x: transcribe_phone_upload(x, model), pc.log, pc.stopped, transcribe.Stopped, rows)
    except transcribe.Stopped:
        pc.log("phone uploads: stopped (kill switch)")
    except Exception as e:  # noqa: BLE001
        pc.log(f"phone uploads: error_{type(e).__name__.lower()}")
    return model


def _highlight_backups(api, model, transcribe):
    """Between lessons: a still, cleaned sound and subtitles for each approved class highlight, for the reception
    TV to show when the clip itself will not play (highlight_backup.py, owner 10 Dec 2026). Never ends the watch;
    a database without the columns yet is quiet."""
    import highlight_backup
    try:
        rows = highlight_backup.waiting(api)
    except Exception:  # noqa: BLE001 - migration not applied yet, a dropped line
        return model
    if not rows:
        return model
    _say("working", doing="highlights")
    holder = {"model": model}

    def words(x):
        if holder["model"] is None:
            holder["model"] = transcribe.load_model()
        return transcribe_phone_upload(x, holder["model"])
    try:
        highlight_backup.run(api, words, pc.log, pc.stopped, rows)
    except Exception as e:  # noqa: BLE001
        pc.log(f"highlight backup: error_{type(e).__name__.lower()}")
    return holder["model"]


def _lark_raw(api) -> None:
    """Between lessons: Lark transmitters' files the laptop sent whole, made into mic tracks (lark_raw.py, 5 Dec
    2026). Never ends the watch; a database without the table yet is quiet."""
    if LANE is not None and LANE.alive():
        return  # 10 Dec 2026: the lane makes them beside the report; this is the fallback if it ever died
    import lark_raw
    try:
        rows = lark_raw.waiting(api)
    except Exception:  # noqa: BLE001 - no table yet (migration 20261205170000 not pasted), a dropped line
        return
    if not rows:
        return
    _say("working", doing="lark")
    try:
        n = lark_raw.run(api, pc.log, pc.stopped, rows)
        if n:
            pc.log(f"lark raw: {n} mic track(s) made from whole files")
    except Exception as e:  # noqa: BLE001
        pc.log(f"lark raw: error_{type(e).__name__.lower()}")


def setup_remote(on: bool) -> list | None:
    """--remote: the providers this machine has credentials for (none is allowed: then every piece is local)."""
    if not on:
        return None
    from providers import remote
    provs = remote.build_providers(pc.sub("state"), lambda: False, pc.log)
    pc.log(f"remote transcription: {', '.join(p.name + ' ' + p.model for p in provs) or 'no provider credentials'}; "
           f"re-checks with beam {CAREFUL_BEAM}")
    return provs


# ------------------------------------------------------------------ the Lark mics (28 Nov 2026, multimic.py)
LARK_MICS = ("mic1", "mic2", "mic3", "mic4", "mic5", "mic6", "mic7", "mic8")
_LARK_WAIT_LOGGED: set[str] = set()


def lark_waiting(api, row: dict) -> str | None:
    """Before anything is downloaded: a reason code while this lesson waits for its Lark import, else None. Never
    stops a lesson: a database without the Lark migrations answers None."""
    try:
        import multimic
        return multimic.should_wait(api, row)
    except Exception:  # noqa: BLE001
        return None


def _lark_segment_calibration(rid: str, answers: list, blind_keys: set) -> None:
    """The Lark engine's per-segment guesses scored by these answers (multimic.segment_calibration); a recording the
    engine did not make has no segment file, so nothing happens. Never stops the learning."""
    try:
        import multimic
        multimic.segment_calibration(rid, answers, blind_keys)
    except Exception as e:  # noqa: BLE001
        pc.log(f"voices: segment calibration skipped: error_{type(e).__name__.lower()}"[:120])


def _lark_mark_deleted(api, rid: str, by: dict) -> int:
    """The teacher's "Delete it" on a left-out Lark file (recorder_lark_file_decisions, 30 Nov 2026): that file's
    chunks are marked deleted in `by` BEFORE anything is located or downloaded. Their audio is gone from the server,
    and asking for it would refuse the whole lesson as audio_gone; they are silence on the timeline instead. A
    database without the decisions table marks nothing (as before). Returns how many chunks were marked."""
    import multimic
    try:
        gone = multimic.mark_deleted(api, rid, by)
    except Exception as e:  # noqa: BLE001  never stops a lesson: nothing marked, as before this change
        pc.log(f"{rid} lark: deleted files not read: error_{type(e).__name__.lower()}"[:120])
        return 0
    n = sum(1 for m in LARK_MICS for c in by.get(m) or [] if c.get("deleted"))
    if gone:
        pc.log(f"{rid} lark: {n} chunk(s) of {sum(1 for v in gone.values() if v)} track(s) deleted by the teacher; "
               "not located or downloaded")
    return n


def _lark_prepare(api, row, by, window, folder: Path, guard, use_teacher: bool):
    import multimic
    import transcribe
    try:
        return multimic.prepare(api, row, by, window, folder, guard, folder / "room16k.wav",
                                folder / "teacher16k.wav" if use_teacher else None)
    except multimic.Stopped:
        raise transcribe.Stopped()


def error_place(e: BaseException) -> str:
    """Where an error was raised, as "file.py:line function" of the innermost frame that is this job's own code (else
    the innermost frame). A code location only: no value, no message."""
    import traceback
    here = Path(__file__).resolve().parent
    frames = traceback.extract_tb(e.__traceback__)
    own = [f for f in frames if Path(f.filename).resolve().parent == here]
    f = (own or frames or [None])[-1]
    if f is None:
        return "unknown"
    return f"{Path(f.filename).name}:{f.lineno} {f.name}"[:80]


def _lark_finish(api, row, body: dict, lark, window, guard):
    """The new engine's voices; a failure leaves the report as the old path would (no voices), with a code."""
    import multimic
    import transcribe
    rid = row["recording_id"]
    try:
        embs = _voice_embedders(VOICE) if VOICE is not None else {}
        if not embs:
            pc.log(f"{rid} lark: voices off (no voiceprint step); speaking seconds only")
        res = multimic.finish(api, row, body, lark, embs, (VOICE or {}).get("allowed") or set(), window, guard)
        return res if VOICE is not None else None
    except multimic.Stopped:
        raise transcribe.Stopped()
    except Exception as e:  # noqa: BLE001
        where = error_place(e)
        pc.log(f"{rid} lark voices skipped: error_{type(e).__name__.lower()} at {where}"[:160])
        # Said in the report too (10 Dec 2026: Jupiter 8 Dec lost its voices in three runs and only the VM's log knew):
        # the error's type and the line of this code that raised it. Never its message, which may hold an id.
        if isinstance(body.get("settings"), dict) and isinstance(body["settings"].get("lark"), dict):
            body["settings"]["lark"]["voices_skipped"] = {"error": type(e).__name__.lower()[:40], "at": where}
        for k in ("voice", "mics"):
            body.pop(k, None)
        for ln in body["lines"]:
            for k in ("g", "src"):
                ln.pop(k, None)
        return None


# ------------------------------------------------------------------ voices
# A database a step behind this code (a migration not pasted yet): a missing function (PostgREST 404 / PGRST202,
# Postgres 42883) or column (42703). Such a call falls back to what the job did before, and says so ONCE a run.
_MISSING_LOGGED: set[str] = set()


def db_missing(e) -> bool:
    """True when an error says the database lacks a function, table or column (not pasted yet)."""
    st = int(getattr(e, "status", 0) or 0)
    msg = str(getattr(e, "message", "") or e)
    return st == 404 or any(k in msg for k in ("PGRST202", "PGRST204", "42883", "42703", "42P01", "Could not find",
                                               "does not exist", "schema cache"))


def log_missing_once(what: str, line: str) -> None:
    if what not in _MISSING_LOGGED:
        _MISSING_LOGGED.add(what)
        pc.log(line)


# Learning every batch (owner, 1 Dec 2026): the teacher's answers, a withdrawn consent and an answer taken back
# reached the VM only when its service restarted. Now they are read on every --watch poll that finds a lesson to
# work on, and at least every UPKEEP_EVERY_S.
UPKEEP_EVERY_S = 15 * 60
_UPKEEP: dict = {"at": None}


def _read_allowed(api) -> set[str]:
    return {r["student_id"] for r in (api.rpc("lesson_monitor_voiceprint_allowed") or [])}


def _upkeep(api, ctx: dict, allowed: set[str]) -> dict:
    """Consent sync, old pending groups out, answers taken back (untrain), answers learned. Returns counts."""
    ctx["allowed"] = allowed
    gone = voiceprints.sync_allowed(allowed)
    if gone:
        pc.log(f"voices: {gone} voiceprint file(s) deleted (consent withdrawn or not recorded)")
    old = voiceprints.expire_pending(date.today())
    if old:
        pc.log(f"voices: {old} unanswered lessons' voice groups past 30 days deleted")
    un = untrain(api)
    learned = learn_from_answers(api, ctx)
    cal = daily_calibration()
    return {"gone": gone, "untrained": un, "learned": learned, "calibrated": cal}


def prepare_voice(api) -> dict | None:
    """Once per run: which children may have a voiceprint, delete every other, learn from the
    teacher's answers since the last run. Off (None) when the database has no voiceprint step."""
    from supa import ApiError
    try:
        allowed = _read_allowed(api)
    except ApiError as e:
        pc.log(f"voices: off (the voiceprint consent list could not be read, HTTP {e.status})")
        return None
    ctx = {"allowed": allowed, "embedders": None}
    _upkeep(api, ctx, allowed)
    _UPKEEP["at"] = time.monotonic()
    publish_voice_stats(api)
    return ctx


def voice_upkeep(api, ctx: dict | None, force: bool = False, clock=time.monotonic) -> bool:
    """Between lessons (--watch): the same as the start's voice step, at most every UPKEEP_EVERY_S unless forced (a
    poll that found a lesson to work on). Never stops the watch: a consent list that cannot be read now leaves the
    voiceprints as they are and is asked again next time. Returns whether it ran."""
    if ctx is None:
        return False
    now = clock()
    last = _UPKEEP.get("at")
    if not force and last is not None and now - last < UPKEEP_EVERY_S:
        return False
    _UPKEEP["at"] = now
    try:
        allowed = _read_allowed(api)
    except Exception as e:  # noqa: BLE001 - a dropped line: nothing learned now, asked again at the next look
        pc.log(f"voices: consent list not read now ({type(e).__name__}); learning waits for the next look")
        return False
    try:
        n = _upkeep(api, ctx, allowed)
    except Exception as e:  # noqa: BLE001 - never ends the watch
        pc.log(f"voices: upkeep failed: error_{type(e).__name__.lower()}"[:120])
        return False
    if n["gone"] or n["untrained"] or n["learned"] or n["calibrated"]:
        publish_voice_stats(api)
    return True


def untrain(api) -> int:
    """Answers taken back (D5): when a teacher clears or changes an answer the VM had already learned, the database
    keeps a tombstone (lesson_monitor_voice_untrains); that group's samples come out of every voiceprint of every model
    here, then the tombstones are marked done. A database without the list (not pasted yet) changes nothing. A
    tombstone that says when it was made ("made_at") keeps samples learned clearly after it (a newer answer)."""
    try:
        rows = api.rpc("lesson_monitor_voice_untrains") or []
    except Exception as e:  # noqa: BLE001 - best effort; the next look tries again
        if db_missing(e):
            log_missing_once("untrains", "voices: the database has no untrain list yet (20261201170000 not pasted); "
                                         "a changed answer is still relearned, a cleared one waits")
        else:
            pc.log(f"voices: untrain list not read: error_{type(e).__name__.lower()}"[:120])
        return 0
    ids, n = [], 0
    for r in rows if isinstance(rows, list) else []:
        rid, g = r.get("recording_id"), r.get("group_key")
        if rid and g:
            n += voiceprints.remove_tag(str(rid), str(g), before=r.get("made_at"))
            try:
                import autoteach
                autoteach.note_untrained(str(rid), str(g))
            except Exception:  # noqa: BLE001
                pass
        if r.get("id") is not None:
            ids.append(int(r["id"]))
    if ids:
        try:
            api.rpc("lesson_monitor_voice_untrained", {"p_ids": ids})
        except Exception as e:  # noqa: BLE001 - asked again next time; removing twice removes nothing
            pc.log(f"voices: untrain not marked done: error_{type(e).__name__.lower()}"[:120])
    if rows:
        pc.log(f"voices: {len(rows)} answer(s) taken back, {n} voice sample(s) removed")
    return n


def daily_calibration() -> bool:
    """Once a day: the calibration is fitted again in shadow, and promoted only when the blind held-out check passes
    (voice_admin.calibrate). Never stops anything. Returns whether a new fit was written."""
    try:
        import voice_admin
        return bool(voice_admin.daily_calibrate())
    except Exception as e:  # noqa: BLE001
        pc.log(f"voices: calibration not fitted: error_{type(e).__name__.lower()}"[:120])
        return False


def publish_voice_stats(api) -> None:
    """The numbers behind Admin > Voices: each model's accuracy and each child's seconds of voice. Never a voiceprint.
    Best effort: a database without the page's migration (20261126090000) or a failed call only logs a code."""
    try:
        import voice_admin
        voice_admin.publish(api)
    except Exception as e:  # noqa: BLE001 - the report never waits on a statistics page
        pc.log(f"voices: numbers not published: error_{type(e).__name__.lower()}"[:120])


def _engine_marks() -> dict:
    try:
        import multimic
        return multimic.engine_marks()
    except Exception:  # noqa: BLE001 - an unreadable state file: kinds come from the answers and pending files only
        return {}


def group_kind(rid: str, a: dict, g: dict | None, marks: dict | None = None) -> str:
    """'voice' | 'enrol' | 'roll_call' | 'reading' of one answered group: the database's own kind when it sends one
    (20261201170000), else the pending file's, else what older files show (a roll call's parts, the Lark engine's
    enrolment keys)."""
    # the most specific wins: a database that defaulted an older group to 'voice' does not hide a roll call the
    # pending file or the engine's record knows about
    for k in (a.get("kind"), (g or {}).get("kind")):
        if k in ("enrol", "roll_call", "reading", "mic_first"):
            return k
    if (g or {}).get("parts"):
        return "reading" if any(p.get("c") == "script" for p in g["parts"]) else "roll_call"
    m = (marks or {}).get(rid) or {}
    if a.get("group_key") in (m.get("enrol") or []):
        return "enrol"
    return "voice"


def answered_by_auto(a: dict) -> bool:
    return a.get("answer_source") == "auto"


def _calibration_rows(rid: str, a: dict, g: dict | None, shown_model: str, kind: str = "voice",
                      cal: str | None = None) -> list[dict]:
    """One row per model for one answered group: numbers and ids only. Groups kept before several models ran
    (no hidden guesses) give one ECAPA row from the suggestion the teacher was shown, as before.
    Only a TEACHER's answer to an ordinary voice group is a calibration row (D13): an enrolment, roll-call or reading
    group was suggested by a tap, not by a voice, and an automatic answer is the engine agreeing with itself."""
    if kind != "voice" or answered_by_auto(a):
        return []
    answered_child = a.get("answer") == "child"
    base = {"rid": rid, "g": a["group_key"], "answer": a.get("answer"), "student": a.get("student_id")}
    rows = []
    guesses = (g or {}).get("guess") or {}
    for model, gs in guesses.items():
        shown = bool(g.get("shown")) and model == shown_model
        r = dict(base, model=model, shown=shown, blind=bool(g.get("blind")), best=gs["best"], score=gs["score"],
                 second=gs.get("second"), sec=g.get("s"),
                 agreed=bool(answered_child and a.get("student_id") == gs["best"]))
        if gs.get("z") is not None:     # AS-norm in shadow (scoring.py): recorded beside the raw score
            r["z"] = gs["z"]
        if gs.get("p") is not None:     # calibration in shadow or live
            r["p"] = gs["p"]
        if cal:                         # which calibration was in force at lesson time ("v3:live", "raw")
            r["cal"] = cal
        rows.append(r)
    if not rows and a.get("suggested_student"):
        rows.append(dict(base, model=voiceprints.DEFAULT_MODEL, shown=True, blind=False, best=a["suggested_student"],
                         score=a.get("suggested_score"), second=None, sec=(g or {}).get("s"),
                         agreed=bool(answered_child and a.get("student_id") == a["suggested_student"])))
    return rows


def _note_audit(rid: str, a: dict, g: dict | None) -> None:
    """A teacher's answer to a reading the engine would have taught itself (a check) or did teach (a correction):
    counted for auto-teach's circuit breaker (autoteach.py). Never stops the learning."""
    if not g or not (g.get("eligible") or g.get("auto")):
        return
    try:
        import autoteach
        autoteach.note_teacher_answer(rid, a["group_key"], g, a)
    except Exception as e:  # noqa: BLE001
        pc.log(f"voices: auto-teach audit not noted: error_{type(e).__name__.lower()}"[:120])


def learn_from_answers(api, ctx: dict) -> int:
    """The teacher's answers in the app become voice samples of the child they named, in every model's
    voiceprint (only a child whose voiceprint consent stands), and score every model's hidden guess.
    A changed answer first takes the old samples back out. An automatic answer (a daily reading the engine named
    itself, autoteach.py) whose samples were not added at the time is learned as "auto" samples, never scored."""
    from supa import ApiError
    try:
        answers = api.rpc("lesson_monitor_voice_answers", {"p_limit": 500}) or []
    except ApiError as e:
        pc.log(f"voices: answers not read (HTTP {e.status})")
        return 0
    by_rec: dict[str, list] = {}
    for a in answers:
        by_rec.setdefault(a["recording_id"], []).append(a)
    learned = 0
    marks = _engine_marks() if answers else {}
    taught_keys: set = set()
    for rid, rows in by_rec.items():
        pending = voiceprints.load_pending(rid) or {}
        pend = pending.get("groups", {})
        shown_model = pending.get("shown_model") or voiceprints.DEFAULT_MODEL
        ch = voiceprints.channel_of(pending, rid in marks and str(marks[rid].get("engine", "")).startswith("lark"))
        for a in rows:
            voiceprints.remove_tag(rid, a["group_key"])
            g = pend.get(a["group_key"])
            kind = group_kind(rid, a, g, marks)
            auto = answered_by_auto(a)
            if not auto:
                _note_audit(rid, a, g)
            # a mic-first group the database named by itself (23 Dec 2026) is a name in the report, never a sample: a
            # voiceprint learns from a teacher's answer, a clean roll call or a trusted reading only
            if auto and kind == "mic_first":
                continue
            if a.get("may_learn") and g and a.get("student_id") in ctx["allowed"]:
                taught = 0
                # a voice roll call's group gives one sample per part (read, talk); any other group its one vector.
                # Every sample carries the lesson's date, so a print can be seen to need renewing.
                for model, items in voiceprints.group_samples(g).items():
                    try:
                        taught += voiceprints.add(a["student_id"], items, auto_src(kind) if auto else "answer", rid,
                                                  a["group_key"], model, day=pending.get("session_date"), ch=ch)
                    except ValueError:
                        continue
                learned += 1 if taught else 0
                if taught:
                    taught_keys.add((rid, a["group_key"]))
            for row in _calibration_rows(rid, a, g, shown_model, kind, pending.get("cal")):
                voiceprints.note_calibration(row)
        _lark_segment_calibration(rid, [a for a in rows if not answered_by_auto(a)],
                                  {k for k, g in pend.items() if g.get("blind")})
    # Mark learned only what was learned (review F6): an answer the teacher changed or cleared while the samples were
    # being added is NOT marked (marking it would hide its tombstone and its new answer), and the samples just added
    # for it come back out; the next look learns whatever stands then.
    still = _answers_unchanged(api, answers) if answers else set()
    for rid, rows in by_rec.items():
        keys = [a["group_key"] for a in rows if (rid, a["group_key"]) in still]
        for a in rows:
            k = (rid, a["group_key"])
            if k not in still and k in taught_keys:
                voiceprints.remove_tag(rid, a["group_key"])
                learned -= 1
        if not keys:
            continue
        try:
            api.rpc("lesson_monitor_voice_learned", {"p_recording": rid, "p_groups": keys})
        except ApiError:
            pass
    if answers:
        changed = sum(len(r) for r in by_rec.values()) - len(still)
        pc.log(f"voices: {len(answers)} answer(s) read, {learned} voice group(s) learned"
               + (f", {changed} changed meanwhile (learned at the next look)" if changed else ""))
    return learned


def _answer_sig(a: dict) -> tuple:
    return (a.get("answer"), a.get("student_id"), str(a.get("answered_at") or ""), a.get("answer_source"))


def _answers_now(api) -> dict | None:
    """{(recording, group): row} of every answer not marked learned yet, read again just before marking; None when the
    list cannot be read (then nothing is marked: the next look learns it again, and adding a group's samples starts by
    taking its old ones out)."""
    try:
        now = api.rpc("lesson_monitor_voice_answers", {"p_limit": 2000}) or []
    except Exception as e:  # noqa: BLE001 - nothing marked now; learned again at the next look
        pc.log(f"voices: answers not read again before marking: error_{type(e).__name__.lower()}"[:120])
        return None
    cur = {}
    for a in now if isinstance(now, list) else []:
        if isinstance(a, dict) and a.get("recording_id") and a.get("group_key"):
            cur[(str(a["recording_id"]), str(a["group_key"]))] = a
    return cur


def _answers_unchanged(api, answers: list) -> set:
    """{(recording, group)} of the answers read at the start of learn_from_answers that still stand exactly as read
    (same answer, child, time and source) when the learning is done. An answer changed or cleared meanwhile is left
    out (marking it would hide its tombstone and its new answer); so is everything when the list cannot be read again.
    The database marks a group learned at the time of the call, so this keeps the gap between "what was learned" and
    "what is marked" to one round trip."""
    cur = _answers_now(api)
    if cur is None:
        return set()
    out = set()
    for a in answers:
        k = (str(a["recording_id"]), str(a["group_key"]))
        if k in cur and _answer_sig(cur[k]) == _answer_sig(a):
            out.add((a["recording_id"], a["group_key"]))
    return out


def _voice_embedders(ctx: dict) -> dict:
    """{model: embedder}, loaded once per run. The shown model must load (else the voice step fails and the report goes
    without voices, as before); any other model that cannot load is skipped for the night with a log code."""
    import voice
    if ctx.get("embedders"):
        return ctx["embedders"]
    shown = voice.SETTINGS["shown_model"]
    if ctx.get("embedder") is not None:  # one ready embedder (tests, older callers): it is the shown model
        ctx["embedders"] = {shown: ctx["embedder"]}
        return ctx["embedders"]
    try:
        import embedders
    except ImportError:
        embedders = None
    out: dict = {}
    if embedders is None:
        if shown != "ecapa":
            raise RuntimeError("no embedders module")
        out[shown] = voice.Embedder()
    else:
        names = list(voice.SETTINGS["models"]) if voice.SETTINGS["models"] else list(embedders.available())
        if shown not in names:
            names.insert(0, shown)
        for name in [shown] + [n for n in names if n != shown]:
            try:
                out[name] = embedders.load(name)
            except Exception as e:  # noqa: BLE001
                if name == shown:
                    raise
                pc.log(f"voices: model {name} not loaded: error_{type(e).__name__.lower()}"[:120])
    ctx["embedders"] = out
    pc.log(f"voices: models ready: {', '.join(out)}; shown: {shown}")
    return out


def old_engine_marks(api, row: dict, window) -> list[dict]:
    """The speaking board's marks for the old engine (no Lark mics), in lesson seconds. A voice roll call's or a daily
    reading's mark (roll_call_part set, 20261130210000) still ends the turn before it but is never a tap that teaches
    (D7): the old engine learns taps without a teacher's answer, and a roll call is taught only by that answer. A
    database without the column is read as before."""
    from supa import ApiError
    q = {"session_id": f"eq.{row.get('session_id')}", "recording_id": f"eq.{row['recording_id']}", "order": "at.asc"}
    try:
        marks = api.select("lesson_speaker_marks", dict(q, select="kind,student_ids,offset_ms,roll_call_part")) or []
    except ApiError:
        marks = api.select("lesson_speaker_marks", dict(q, select="kind,student_ids,offset_ms")) or []
    return [{"kind": "roll_call" if m.get("roll_call_part") else m["kind"], "student_ids": m.get("student_ids") or [],
             "t_s": m["offset_ms"] / 1000.0 - window[0]}
            for m in marks if m.get("offset_ms") is not None]


def run_voice(api, row, wav: Path, body: dict, lv_teacher: dict, lv_room: dict, window, duration: float, guard):
    """Who said each line, while the lesson's audio is still on the laptop. Adds "m" (tapped child) and
    "g" (voice group) to lines and body["voice"]; returns what finish_voice keeps once the report is saved.
    Never fails the lesson: a problem leaves the report as it was and logs a code."""
    if VOICE is None:
        return None
    import levels
    import transcribe
    import voice
    rid = row["recording_id"]
    try:
        labels = None
        if lv_teacher.get("db") is not None and lv_room.get("db") is not None:
            labels = levels.label_seconds(lv_teacher["db"], lv_room["db"], levels.MID_MARGIN_DB,
                                          lv_teacher.get("cov"), lv_room.get("cov"))
        marks = old_engine_marks(api, row, window)
        turns = voice.tap_turns(marks, duration, labels)
        embs = _voice_embedders(VOICE)
        prints = {m: voiceprints.centroids(VOICE["allowed"], voice.SETTINGS["enrol_min_s"], m) for m in embs}
        if guard.should_stop():
            raise transcribe.Stopped()
        res = voice.analyse(transcribe.read_wav16k(str(wav)), body["lines"], turns, embs, prints, labels, rid=rid)
        res["samples"] = {sid: v for sid, v in res["samples"].items() if sid in VOICE["allowed"]}
        res["samples_by_model"] = {m: {sid: v for sid, v in sm.items() if sid in VOICE["allowed"]}
                                   for m, sm in res["samples_by_model"].items()}
        res["shown_model"] = voice.SETTINGS["shown_model"]
        res["ch"] = "room"  # the old engine hears the children on the S500 room mic
        for m in res["skipped"]:  # not tried again tonight: a model that broke once is left out of the run
            VOICE["embedders"].pop(m, None)
        for i, sid in res["tapped"].items():
            body["lines"][i]["m"] = sid
        for i, key in res["group_of"].items():
            body["lines"][i]["g"] = key
        body["voice"] = voice.body_part(res)
        n_sug = sum(1 for g in res["groups"] if g["suggested"])
        pc.log(f"{rid} voices: {len(turns)} tapped turns, {len(res['groups'])} voice groups, {n_sug} with a suggestion, "
               f"{len(prints.get(voice.SETTINGS['shown_model'], {}))} children known by voice, {len(res['samples_by_model'])} model(s)")
        return res
    except transcribe.Stopped:
        raise
    except Exception as e:  # noqa: BLE001 - the report goes without voices rather than not at all
        pc.log(f"{rid} voices skipped: error_{type(e).__name__.lower()}"[:120])
        body.pop("voice", None)
        for ln in body["lines"]:
            ln.pop("m", None)
            ln.pop("g", None)
        return None


def finish_voice(api, row: dict, res) -> None:
    """After the report is saved: its groups to the database (for the teacher to name; only the shown model's
    suggestion, never a hidden guess or a blind flag), the groups' embeddings and every model's hidden guess kept
    encrypted here until answered, tapped turns of children with consent into every model's voiceprints."""
    from supa import ApiError
    if not res:
        return
    rid = row["recording_id"]
    try:
        groups = []
        for g in res["groups"]:
            d = {"key": g["key"], "seconds": g["seconds"], "lines": len(g["lines"]), "suggested": g["suggested"],
                 "score": g["score"]}
            if g.get("kind") in ("enrol", "roll_call", "reading", "mic_first"):   # no kind = an ordinary voice group (D4)
                d["kind"] = g["kind"]
            if g.get("wait"):   # a daily reading or a roll call waiting for the teacher, and why (autoteach.py's code)
                d["wait"] = g["wait"]
            groups.append(d)
        bad = finite_numbers(groups)  # a NaN here made the database refuse every group of the 28 Nov pilot (HTTP 400)
        if bad:
            pc.log(f"{rid} voice groups: {len(bad)} figure(s) were not numbers (NaN/inf), saved as empty: {', '.join(bad)}")
        saved = save_voice_groups(api, rid, groups)
        if not saved and any(d.get("kind") == "mic_first" for d in groups):
            # a database from before 20261223110000 refuses the kind: save them as ordinary groups with their
            # suggestion (the teacher answers them, as before) rather than lose the lesson's groups
            pc.log(f"{rid} voice groups: saved again without the mic-first kind (20261223110000 not applied yet)")
            groups = [{k: v for k, v in d.items() if not (k == "kind" and v == "mic_first")} for d in groups]
            for g in res["groups"]:
                if g.get("kind") == "mic_first":
                    g["kind"] = None
            saved = save_voice_groups(api, rid, groups)
    except ApiError as e:
        pc.log(f"{rid} voice groups not saved (HTTP {e.status}); the report has none to name")
        saved = False
    # Kept even when the groups did not save (Sun Class 6 Dec: a timeout lost the lesson's groups AND every sample):
    # the sealed file and the tapped turns are this lesson's only copy once its audio goes.
    shown_model = res.get("shown_model") or voiceprints.DEFAULT_MODEL
    ch = res.get("ch") or "room"
    voiceprints.save_pending(rid, row["session_date"], {
        g["key"]: (g["vec"], g["seconds"], {"vecs": g.get("vecs"), "guess": g.get("guesses"), "blind": g.get("blind"),
                                           "shown": g["suggested"] is not None, "parts": g.get("parts"),
                                           "kind": g.get("kind"), "eligible": g.get("eligible"), "wait": g.get("wait"),
                                           "student": g.get("suggested") if g.get("kind") in AUTO_KINDS else None,
                                           "detail": _auto_detail(g)})
        # a mic-first group of short clips only has no voice to keep (nothing could be learned from it anyway)
        for g in res["groups"] if g.get("vec") is not None or g.get("vecs")}, shown_model, ch=ch, cal=res.get("cal"))
    n = 0
    for model, by_child in (res.get("samples_by_model") or {shown_model: res["samples"]}).items():
        for sid, items in by_child.items():
            k = voiceprints.add(sid, items, "tap", rid, None, model, day=row.get("session_date"), ch=ch)
            if model == shown_model:
                n += k
    if n:
        pc.log(f"{rid} voices: {n} voice sample(s) of {len(res['samples'])} child(ren) learned from taps")
    if saved:   # a reading or a roll call is named only on a saved group
        # A lesson made again (late mics, "Use it anyway") saved NEW groups: what its earlier run taught by itself went
        # with the old groups, and nobody could take it back any more. This run teaches again what still holds.
        gone = voiceprints.remove_source(rid, ("auto", "roll"))
        if gone:
            pc.log(f"{rid} voices: {gone} sample(s) the lesson's earlier run learned by itself taken back out")
        auto_teach(api, row, res)
        auto_name_mic_first(api, row, res)


def auto_name_mic_first(api, row: dict, res) -> list[str]:
    """Mic first, live (owner, 23 Dec 2026): each 'mic_first' group (multimic.mic_first_groups: the clips a child's own
    mic carried and this lesson's own voice of the child agreed with) is named by the database
    (lesson_monitor_auto_name_voice_groups, 20261223110000), which checks consent again and that the child is not
    paused. Its lines then count as the child's own speech in the report, the highlights and the learning journey.
    Nothing is learned here, and learn_from_answers never learns from such an answer. A database without the kind
    answers "not_reading" (they stay suggestions for the teacher). Returns the named keys. Never stops anything."""
    if not res:
        return []
    rid = row["recording_id"]
    mine = [g for g in res.get("groups") or [] if g.get("kind") == "mic_first" and g.get("suggested")]
    allowed = (VOICE or {}).get("allowed")
    if allowed is not None:
        mine = [g for g in mine if g["suggested"] in allowed]
    if not mine:
        return []
    import micfirst
    payload = [{"key": g["key"], "student": g["suggested"],
                "detail": dict({"model": micfirst.LIVE_MODEL}, **({"mic": g["mic"]} if g.get("mic") else {}))}
               for g in mine]
    try:
        r = api.rpc("lesson_monitor_auto_name_voice_groups", {"p_recording": rid, "p_groups": payload}) or {}
    except Exception as e:  # noqa: BLE001
        if db_missing(e):
            log_missing_once("auto_name", "voices: the database cannot name readings yet (20261201170000 not pasted); "
                                          "every reading waits for the teacher")
        else:
            pc.log(f"{rid} mic-first names not given: error_{type(e).__name__.lower()}"[:120])
        return []
    keys = {g["key"] for g in mine}
    named = [k for k in (r.get("named") or []) if k in keys] if isinstance(r, dict) else []
    whys: dict[str, int] = {}
    for x in (r.get("refused") or []) if isinstance(r, dict) else []:
        if isinstance(x, dict):
            w = str(x.get("why") or "refused")[:32]
            whys[w] = whys.get(w, 0) + 1
    pc.log(f"{rid} mic first: {len(named)} of {len(mine)} child(ren) named in the report"
           + (f", waiting: {', '.join(f'{k} {v}' for k, v in sorted(whys.items()))}" if whys else ""))
    return named

SAVE_GROUPS_WAITS = (5, 20)  # seconds between tries of saving a report's voice groups (network, timeout or 5xx only)


def save_voice_groups(api, rid: str, groups: list, sleep=time.sleep) -> bool:
    """lesson_monitor_save_voice_groups, tried again on a network error, a timeout or a 5xx (the database's statement
    timeout answers 500). "already saved" after a retry means an earlier try landed and only its answer was lost.
    Another refusal (4xx) is final. True when the groups are in the database."""
    from supa import ApiError
    for i in range(len(SAVE_GROUPS_WAITS) + 1):
        try:
            api.rpc("lesson_monitor_save_voice_groups", {"p_recording": rid, "p_groups": groups})
            return True
        except ApiError as e:
            if i > 0 and "already saved" in (e.message or ""):
                return True
            if (e.status and e.status < 500) or i == len(SAVE_GROUPS_WAITS):
                pc.log(f"{rid} voice groups not saved (HTTP {e.status}, try {i + 1}); the report has none to name, "
                       "the lesson's voice samples are kept")
                return False
            pc.log(f"{rid} voice groups not saved yet (HTTP {e.status}); trying again in {SAVE_GROUPS_WAITS[i]} s")
        sleep(SAVE_GROUPS_WAITS[i])
    return False


AUTO_KINDS = ("reading", "roll_call")   # the groups that may teach by themselves (autoteach.py)


def auto_src(kind: str | None) -> str:
    """The source of a sample learned with no teacher's answer: "auto" for a daily reading (named by a voice match, so
    kept to half of a print, voiceprints.capped) and "roll" for a voice roll call (named by the teacher's tap and the
    child's own mic, so it may be a child's whole print: a first roll call is)."""
    return "roll" if kind == "roll_call" else "auto"


def _auto_detail(g: dict) -> dict | None:
    d = (g.get("auto_decision") or {}).get("detail")
    if not d:
        return None
    import autoteach
    return autoteach.clean_detail(d)


def auto_teach(api, row: dict, res) -> list[str]:
    """D4: after the groups are saved, the daily readings and (10 Dec 2026) the voice roll calls with nothing doubtful
    about them are named automatically by the database (lesson_monitor_auto_name_voice_groups, admin only, which
    checks consent again, a reading's trust, and that the child is not paused). Only the keys it NAMED become "auto"
    samples here, and are then marked learned; a refused key keeps waiting for the teacher with the database's reason.
    A database without the function names nothing (they wait), and one from before 20261210140000 answers
    "not_reading" for a roll call. Returns the named keys. Never stops anything."""
    if not res:
        return []
    rid = row["recording_id"]
    teach = [g for g in res.get("groups") or [] if g.get("teach") and g.get("kind") in AUTO_KINDS and g.get("suggested")]
    if not teach:
        return []
    allowed = (VOICE or {}).get("allowed")
    if allowed is not None:
        teach = [g for g in teach if g["suggested"] in allowed]
    if not teach:
        return []
    import autoteach
    payload = [{"key": g["key"], "student": g["suggested"], "detail": autoteach.clean_detail(g["auto_decision"]["detail"])}
               for g in teach]
    try:
        r = api.rpc("lesson_monitor_auto_name_voice_groups", {"p_recording": rid, "p_groups": payload}) or {}
    except Exception as e:  # noqa: BLE001
        if db_missing(e):
            log_missing_once("auto_name", "voices: the database cannot name readings yet (20261201170000 not pasted); "
                                          "every reading waits for the teacher")
        else:
            pc.log(f"{rid} readings not named automatically: error_{type(e).__name__.lower()}"[:120])
        return []
    by_key = {g["key"]: g for g in teach}
    named = [k for k in (r.get("named") or []) if k in by_key] if isinstance(r, dict) else []
    refused = [x for x in (r.get("refused") or []) if isinstance(x, dict)] if isinstance(r, dict) else []
    taught = []
    for key in named:
        g = by_key[key]
        n = 0
        for model in (g.get("vecs") or {}):
            items = [(p["vecs"][model], p["seconds"], p.get("part")) for p in g.get("parts") or [] if model in (p.get("vecs") or {})]
            try:
                n += voiceprints.add(g["suggested"], items, auto_src(g.get("kind")), rid, key, model,
                                     day=row.get("session_date"), ch="lark")
            except ValueError:
                continue
        voiceprints.update_pending(rid, key, auto=g["suggested"])
        if n:
            taught.append(key)
    if named:
        # Mark learned only the readings still named as the engine named them (review F6): one a teacher changed or
        # took back in the meantime is not marked, and its "auto" samples come back out (learn_from_answers learns
        # whatever stands at the next look; the pending file keeps "auto", so a correction is still counted).
        cur = _answers_now(api)
        keep = []
        for key in named:
            a = (cur or {}).get((str(rid), str(key)))
            if a and a.get("answer") == "child" and a.get("student_id") == by_key[key]["suggested"] \
                    and a.get("answer_source") == "auto":
                keep.append(key)
            elif key in taught:
                voiceprints.remove_tag(rid, key)
        if keep:
            try:
                api.rpc("lesson_monitor_voice_learned", {"p_recording": rid, "p_groups": keep})
            except Exception as e:  # noqa: BLE001 - learn_from_answers sees it again and learns it as "auto" then
                pc.log(f"{rid} named readings not marked learned: error_{type(e).__name__.lower()}"[:120])
    whys: dict[str, int] = {}
    for x in refused:
        whys[str(x.get("why") or "refused")[:32]] = whys.get(str(x.get("why") or "refused")[:32], 0) + 1
    n_roll = sum(1 for k in named if by_key[k].get("kind") == "roll_call")
    pc.log(f"{rid} daily readings: {len(named) - n_roll} learned by themselves, voice roll calls: {n_roll}"
           + (f", waiting: {', '.join(f'{k} {v}' for k, v in sorted(whys.items()))}" if whys else ""))
    return named


REPORT_RETRY_WAITS = (30, 120, 600)  # seconds between tries of the class report request (network or 5xx only)


def request_lesson_report(api, row: dict, sleep=time.sleep, retry: bool = True) -> str:
    """Right after the transcript is saved, ask lesson-report-draft for this lesson's class report. The laptop is
    signed in as an admin, who cannot read the transcript through RLS, so the request says from_monitor: the
    function then reads this lesson's own monitor transcript itself (owner's ruling, 22 Nov 2026: no teacher needs
    to be present). Best effort: logs a status code only, never content; a refusal (already approved, a draft is
    being built, 6 builds today) or an outage changes nothing here, and the teacher's page builds it if missing.
    retry=False makes ONE try with no sleeping (the watch loop's follow-up keeps its own 15-minute backoff)."""
    call = getattr(api, "function", None)
    sid = row.get("session_id")
    if call is None or not sid:
        return "skipped"
    rid = row.get("recording_id", "")
    # 27 Nov 2026: the teacher should only have to approve, so the request must not be lost to a blip. A dropped
    # line, a 5xx or a 429 is tried again after REPORT_RETRY_WAITS; a refusal (409: already approved or being built,
    # 6 builds today; 403; 400) is final and is not repeated.
    waits = REPORT_RETRY_WAITS if retry else ()
    for attempt in range(len(waits) + 1):
        try:
            call("lesson-report-draft", {"session_id": sid, "from_monitor": True})
            pc.log(f"{rid} lesson report draft requested")
            return "requested"
        except Exception as e:  # noqa: BLE001 - never let the report request fail the run
            st = int(getattr(e, "status", 0) or 0)
            if st not in (0, 429) and st < 500:
                pc.log(f"{rid} lesson report draft not requested (HTTP {st}); not retried")
                return f"refused_{st}"
            if attempt == len(waits):
                pc.log(f"{rid} lesson report draft not requested (HTTP {st}) after {attempt + 1} tries")
                return "failed"
            pc.log(f"{rid} lesson report draft request failed (HTTP {st}); trying again in {waits[attempt]} s")
            sleep(waits[attempt])
    return "failed"


def _one_try(api, row: dict) -> str:
    return request_lesson_report(api, row, retry=False)


def follow_class_report(api, row: dict) -> None:
    """The transcript is saved: from now on the class report is built as soon as the lesson's class work has been
    read, and rebuilt (until approved) when more arrives (classwork.py). Asks once now; the watch loop keeps looking.
    Never fails the run: if the follow-up list cannot be kept, the draft is simply asked for at once, as before."""
    sid = row.get("session_id")
    if not sid or getattr(api, "function", None) is None:
        return
    try:
        import classwork
        classwork.follow(sid)
        classwork.follow_up(api, _one_try)
    except Exception as e:  # noqa: BLE001
        pc.log(f"{row.get('recording_id', '')} class report follow-up unavailable: error_{type(e).__name__.lower()}"[:120])
        request_lesson_report(api, row, retry=False)


def look_after_class_reports(api) -> None:
    """Each watch cycle: build / rebuild the class reports of lessons whose transcript was saved (classwork.py)."""
    if getattr(api, "function", None) is None:
        return
    try:
        import classwork
        if classwork.load():
            c = classwork.follow_up(api, _one_try)
            if c["build"] or c["rebuild"]:
                pc.log(f"class reports: {c}")
    except Exception as e:  # noqa: BLE001
        pc.log(f"class reports: follow-up failed: error_{type(e).__name__.lower()}"[:120])


def upload_drafts(api) -> dict:
    from supa import ApiError, not_answered
    counts = {"saved": 0, "kept": 0, "deleted": 0}
    for f in sorted(pc.drafts_dir().glob("*.json")) if pc.drafts_dir().exists() else []:
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
        except ValueError:  # cut short by a power cut: it must not hold up the others
            pc.log(f"{f.stem} draft cannot be read; left where it is")
            counts["kept"] += 1
            continue
        try:
            api.rpc("lesson_monitor_save_report", {"p_recording": d["recording_id"], "p_job_version": pc.JOB_VERSION,
                                                   "p_body": d["body"], "p_audio_seconds": d.get("audio_seconds"),
                                                   "p_processing_seconds": d.get("processing_seconds")})
            counts["saved"] += 1
            if d.get("session_id"):  # the class report follows its transcript, as for a report saved at once
                follow_class_report(api, {"recording_id": d["recording_id"], "session_id": d["session_id"]})
        except ApiError as e:
            if not_answered(e.status):
                counts["kept"] += 1
                continue
            counts["deleted"] += 1  # refused for good (consent, switched off, already handled): the draft goes
            _say_why_no_report(api, d["recording_id"], "report_refused")
        f.unlink(missing_ok=True)
        f.with_suffix(".html").unlink(missing_ok=True)
    return counts


DRAFT_WAITS_S = (0, 300, 900, 1800, 3600)  # --watch: how long after a failed round the kept reports are tried again
_DRAFTS = {"misses": 0, "at": None}


def look_after_drafts(api, clock=time.monotonic) -> dict | None:
    """Each watch cycle: reports that were finished but got no answer when they were saved are sent again (2 Jan 2027:
    only --upload-drafts sent them, which the service never runs, so such a report stayed here unseen). Drafts the
    database no longer allows (consent, class switched off) are deleted first, and the save itself checks again.
    Waits longer after each round that got no answer. Never ends the watch."""
    if not pc.drafts_dir().exists() or not any(pc.drafts_dir().glob("*.json")):
        _DRAFTS.update(misses=0, at=None)
        return None
    now = clock()
    if _DRAFTS["at"] is not None and now < _DRAFTS["at"]:
        return None
    try:
        gone = purge_local_drafts(api)
        c = upload_drafts(api)
    except Exception as e:  # noqa: BLE001 - a draft that cannot be read, a dropped line: the next look tries again
        pc.log(f"drafts: error_{type(e).__name__.lower()}")
        gone, c = 0, {"saved": 0, "kept": 1, "deleted": 0}
    _DRAFTS["misses"] = _DRAFTS["misses"] + 1 if c["kept"] else 0
    _DRAFTS["at"] = now + DRAFT_WAITS_S[min(_DRAFTS["misses"], len(DRAFT_WAITS_S) - 1)] if c["kept"] else None
    pc.log(f"drafts: {c}" + (f", {gone} no longer allowed and deleted" if gone else ""))
    return c


# ------------------------------------------------------------------ main
CONTROL_LOOK_S = 60  # while --watch waits between lessons, Admin > Control center's buttons are looked for this often


def _control_look(api) -> None:
    """Take a button pressed in Admin > Control center, if any (control.py). Never ends the watch."""
    try:
        import control
        control.look(api, pc.log)
    except Exception as e:  # noqa: BLE001 - a button that cannot be taken now is taken at a later look
        pc.log(f"control: look failed error_{type(e).__name__.lower()}")
        return
    if hasattr(api, "rpc"):
        try:
            import backup_hook
            backup_hook.look(api, pc.log)
        except Exception:  # noqa: BLE001
            pass


def _idle_wait(api, seconds: float, controls: bool, sleep=time.sleep, clock=time.monotonic) -> None:
    """The --watch wait between looks (owner, 9 Dec 2026: a real control center). A button pressed in Admin >
    Control center is taken within a minute, not only at the next look; the kill switch still ends the wait."""
    end = clock() + seconds
    while True:
        left = end - clock()
        if left <= 0:
            return
        sleep(min(CONTROL_LOOK_S, left))
        if pc.stopped():
            return
        if controls and end - clock() > 1:
            _control_look(api)


HICCUPS_MAX = 10  # with --watch: this many failed rounds in a row (about 30 min) and the service restarts itself


def _hiccup(e) -> bool:
    """A database refusal that says nothing about our data: the network or the database timed out or was busy
    (no answer, 408, 429, 5xx). Worth trying again at the next look rather than ending the service."""
    st = getattr(e, "status", None)
    return st == 0 or st in (408, 429) or (isinstance(st, int) and st >= 500)



def main(argv=None) -> int:
    """The run, and on any way out of it the Lark lane is asked to stop first: the mic in hand goes back in line."""
    try:
        return _main(argv)
    finally:
        if LANE is not None:
            LANE.stop()


def _main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--max-lessons", type=int, default=3)
    ap.add_argument("--until", default="07:00", help="the laptop must be free by this local time (hh:mm)")
    ap.add_argument("--list", action="store_true", help="show what is waiting and stop")
    ap.add_argument("--no-upload", action="store_true", help="keep reports on this laptop only (pilot\\drafts)")
    ap.add_argument("--upload-drafts", action="store_true", help="save the local drafts and stop")
    ap.add_argument("--token", action="store_true", help="paste an access token instead of signing in")
    ap.add_argument("--watch", action="store_true",
                    help="keep running: every few minutes take the next finished recording, transcribe it and save its "
                         "report at once (no 07:00 cut-off, no cap per night). Stops on the kill switch or Ctrl+C")
    ap.add_argument("--poll-minutes", type=int, default=5, help="with --watch: how often to look for new recordings")
    ap.add_argument("--class", dest="cls", default=None, help="only recordings of the class whose name contains this (e.g. Jupiter)")
    ap.add_argument("--date", default=None, help="only that lesson day: today, yesterday or YYYY-MM-DD")
    ap.add_argument("--careful", action="store_true", help=f"transcribe with a beam search of {CAREFUL_BEAM} instead of greedy (slower, more careful)")
    ap.add_argument("--stop-after-done", action="store_true", help="with --watch: stop once the first matching recording has been handled")
    ap.add_argument("--remote", action="store_true",
                    help="transcribe with Groq + Cloudflare Workers AI, reconciled, re-checking disagreements here at "
                         f"beam {CAREFUL_BEAM} (the Oracle server; needs their credentials)")
    ap.add_argument("--stop-at", default=None, help="with --watch: stop looking at this local time (hh:mm); the next one after now")
    a = ap.parse_args(argv)

    pc.check_root()
    if pc.stopped():
        audio_n, drafts_n = pc.wipe_work()
        print(f"The kill switch is on ({pc.stop_file()}): nothing runs. stop.py off removes it.")
        print(f"Deleted from this laptop: {audio_n} audio files, {drafts_n} local draft files.")
        return 0
    step0 = read_step0()
    allowed, why = step0_allows_running(step0)
    if not allowed and not a.upload_drafts:
        print(f"Not starting: {why}.")
        return 2
    wiped = wipe_audio()
    if wiped:
        pc.log(f"start: removed {wiped} audio files left from an earlier run")
    old = expire_drafts(date.today())
    if old:
        pc.log(f"start: {old} local drafts older than 30 days deleted")

    import supa
    api = supa.open_api(a.token)
    if a.token:
        print("Pasted token: it cannot be refreshed. Reports that cannot be saved in time stay as local drafts.")
    global VOICE
    VOICE = prepare_voice(api)
    gone = purge_local_drafts(api)
    if gone:
        pc.log(f"start: {gone} local drafts deleted (class switched off, consent withdrawn or missing, or recording gone)")
    expired = api.rpc("lesson_monitor_expire")
    if expired:
        pc.log(f"start: {expired} reports past 30 days deleted in the database")
    if a.upload_drafts:
        pc.log(f"drafts: {upload_drafts(api)}")
        return 0

    import progress
    import transcribe
    try:
        a.class_ids = resolve_classes(api, a.cls)
        a.day = resolve_day(a.date)
    except ValueError as e:
        print(f"Not starting: {e}.")
        return 2
    global REMOTE
    REMOTE = setup_remote(a.remote or os.environ.get("HEC_TRANSCRIBE") == "remote")
    if a.careful or REMOTE is not None:
        transcribe.B2B["beam_size"] = CAREFUL_BEAM
        pc.log(f"careful transcription on: beam {CAREFUL_BEAM}")
    stop_at = plan.next_until(datetime.now().astimezone(), a.stop_at) if a.watch and a.stop_at else None
    if a.cls or a.date:
        pc.log(f"filter: class {a.cls or 'any'}, day {a.day or 'any'}, {len(a.class_ids or [])} matching class(es)")
    model = None
    if a.watch and not a.list:
        import checkin
        global CHECKIN
        CHECKIN = checkin.Checkin(api, pc.log)
        _say("idle")
        if not a.no_upload and not (a.cls or a.date):
            # Owner, 10 Dec 2026: "uploading is more important than transcribing". Lark files sent whole become mic
            # tracks in their own thread, whatever this loop is doing (a report took 40 minutes that night).
            import lark_lane
            global LANE
            LANE = lark_lane.Lane(api, pc.log, pc.stopped).start()
            lark_lane.on_terminate(LANE, pc.log)
    hiccups = 0  # database calls that failed in a row (timeouts, 5xx): see _hiccup
    while True:
        try:
            _BATCH_WORK[0] = 0
            if CHECKIN is not None and not a.no_upload and not (a.cls or a.date) and not pc.stopped():
                # An update asked from Admin > Fix it is taken here, between lessons, before any new work (self_update.py).
                import self_update
                self_update.look(api, pc.log, _say, CHECKIN.version)
                # The backup database's password verifier goes to the main database once (standby_hook.py).
                import standby_hook
                standby_hook.look(api, pc.log)
                # Google Drive backup credentials saved in the Admin UI sync down to this server (gdrive_hook.py).
                import gdrive_hook
                gdrive_hook.look(api, pc.log)
                # The nightly database backup this server made (standby/db_backup.py) goes to Cloudflare R2 and Fix it.
                import backup_hook
                backup_hook.look(api, pc.log)
                # A button pressed in Admin > Control center (restart, fresh backup copy, reboot): control.py.
                _control_look(api)
            if a.watch and not a.list and not a.no_upload and not (a.cls or a.date) and not pc.stopped():
                if not args.no_upload:
                    look_after_drafts(api)  # reports made earlier whose save got no answer
                _lark_raw(api)  # Lark files sent whole become mic tracks first, so their lessons can go next
            model = _run_batch(api, a, step0, model, progress, transcribe)
            if a.watch and not a.list and not a.no_upload and not (a.cls or a.date) and not pc.stopped():
                model = _phone_uploads(api, model, transcribe)
                model = _highlight_backups(api, model, transcribe)
            if not a.watch or a.list or pc.stopped():
                if pc.stopped():
                    _say("stopping")
                return 0
            if a.watch and not a.list:
                if VOICE is None:  # the consent list could not be read at the start: tried again every 15 minutes
                    now = time.monotonic()
                    if _UPKEEP.get("at") is None or now - _UPKEEP["at"] >= UPKEEP_EVERY_S:
                        _UPKEEP["at"] = now
                        VOICE = prepare_voice(api)
                else:
                    voice_upkeep(api, VOICE)
            if a.stop_after_done and _BATCH_WORK[0]:
                pc.log("watch: the matching recording has been handled; stopping")
                return 0
            if stop_at is not None and datetime.now().astimezone() >= stop_at:
                pc.log(f"watch: {a.stop_at} has passed with nothing more to do; stopping")
                return 0
            _say("idle")
            try:
                controls = CHECKIN is not None and not a.no_upload and not (a.cls or a.date)
                _idle_wait(api, max(1, a.poll_minutes) * 60, controls)
            except KeyboardInterrupt:
                pc.log("watch: stopped by the person at the keyboard")
                return 0
            if pc.stopped():
                _say("stopping")
                return 0
            api.rpc("lesson_monitor_expire")  # also keeps the sign-in warm; the session renews itself
            look_after_class_reports(api)
            hiccups = 0
        except supa.ApiError as e:
            # 6 and 7 Dec 2026: one slow database call (statement timeout, network timeout) ended the whole service
            # four times; systemd restarted it 2 minutes later. Only --watch carries on: the round is tried again at
            # the next look, as a restart would, and a lesson half done is taken up again from the database.
            if not (a.watch and _hiccup(e)):
                raise
            hiccups += 1
            if hiccups > HICCUPS_MAX:
                pc.log(f"watch: {hiccups} database calls failed in a row; stopping so the service starts afresh")
                raise
            pc.log(f"watch: a database call failed ({e}); trying again in {max(1, a.poll_minutes)} min "
                   f"({hiccups} of {HICCUPS_MAX} in a row)")
            _say("idle")
            try:
                time.sleep(max(1, a.poll_minutes) * 60)
            except KeyboardInterrupt:
                pc.log("watch: stopped by the person at the keyboard")
                return 0
            if pc.stopped():
                _say("stopping")
                return 0


_UUIDISH = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)


def finite_numbers(body) -> list[str]:
    """Replace every NaN / infinite number in the report with None, in place; return where they were.
    Python writes NaN into JSON but the database refuses the whole body ("Empty or invalid json"): the owner's
    first four-mic pilot (28 Nov 2026) lost its finished report that way after 75 minutes of work. The paths name
    fields only: a child id used as a key is printed as "*" (logs carry codes, never a child)."""
    out: list[str] = []

    def walk(v, path):
        if isinstance(v, dict):
            for k in list(v):
                p = f"{path}.{'*' if _UUIDISH.match(str(k)) else k}" if path else str(k)
                if isinstance(v[k], float) and not math.isfinite(v[k]):
                    v[k] = None
                    out.append(p)
                else:
                    walk(v[k], p)
        elif isinstance(v, list):
            for i, x in enumerate(v):
                if isinstance(x, float) and not math.isfinite(x):
                    v[i] = None
                    out.append(f"{path}[]")
                else:
                    walk(x, f"{path}[]")

    walk(body, "")
    return list(dict.fromkeys(out))


_SEEN: set[str] = set()  # --watch only: recordings this run has already finished
_RERUN_HONOURED: set = set()  # --watch only: (recording, request time) of the teacher's requests already acted on
_BATCH_WORK = [0]  # lessons handled (processed or refused) by the batch just run; main() reads it for --stop-after-done
_FINISHED_OUTCOMES = frozenset({"saved", "draft", "kept_local", "audio_gone", "room_track_incomplete", "refused"})


def _is_finished_outcome(outcome: str) -> bool:
    return outcome in _FINISHED_OUTCOMES or outcome in FINAL_REFUSALS


def _run_batch(api, a, step0, model, progress, transcribe):
    """One look at what is waiting and the work it allows. Returns the loaded model (loaded once, kept)."""
    pending = filter_pending(api.rpc("lesson_monitor_pending", {"p_limit": 50}) or [],
                             getattr(a, "class_ids", None), getattr(a, "day", None))
    now = datetime.now().astimezone()
    until = plan.next_until(now, a.until) if not a.watch else now + timedelta(days=3650)
    tonight = plan.choose_tonight(pending, now, a.max_lessons if not a.watch else 1000, until)
    if a.watch:
        # A teacher's "Transcribe again" / "Done, transcribe now" on a lesson this run already took (rerun_requests.py).
        for rid in rerun_requests.readmit(api, pending, _SEEN, _RERUN_HONOURED):
            pc.log(f"{rid} asked to be transcribed again")
        # --watch looks every few minutes: a lesson already finished (or refused) in this run is not tried again.
        # IMPORTANT (Step 8, 31 Dec 2026): never mark a lesson in _SEEN before it actually finishes — otherwise a short
        # database fault during lark_waiting, record_run, voice_upkeep or process_one skips the lesson until restart.
        tonight.refuse = [(r, why) for r, why in tonight.refuse if r["recording_id"] not in _SEEN]
        tonight.process = [r for r in tonight.process if r["recording_id"] not in _SEEN]
    if tonight.process:
        # A lesson whose Lark mic files are still being imported waits, unrecorded and undownloaded, and is looked at
        # again at the next poll (one or two RPCs per look).
        keep = []
        for r in tonight.process:
            why = lark_waiting(api, r)
            if why is None:
                keep.append(r)
                continue
            if r["recording_id"] not in _LARK_WAIT_LOGGED:
                _LARK_WAIT_LOGGED.add(r["recording_id"])
                pc.log(f"{r['recording_id']} waits: {why}")
        tonight.process = keep
    if a.no_upload:
        local = {f.stem for f in pc.drafts_dir().glob("*.json")} if pc.drafts_dir().exists() else set()
        tonight.process = [r for r in tonight.process if r["recording_id"] not in local]
    pc.log(f"waiting {len(pending)}: tonight {len(tonight.process)}, refused {len(tonight.refuse)}, "
           f"later {len(tonight.waiting)}, at risk of deletion {len(tonight.at_risk)}")
    for r in tonight.at_risk:
        pc.log(f"AT RISK: {r['recording_id']} (lesson {r['session_date']}) is deleted by the recorder on {r['delete_after'][:10]}")
    if a.list:
        for r in tonight.process:
            print(f"  tonight: {r['recording_id']} lesson {r['session_date']}")
        for r, why in tonight.refuse:
            print(f"  refused: {r['recording_id']} lesson {r['session_date']} ({why})")
        return model
    for r, why in tonight.refuse:
        api.rpc("lesson_monitor_record_run", {"p_recording": r["recording_id"], "p_outcome": "refused", "p_reason": why})
        if a.watch:
            _SEEN.add(r["recording_id"])
        pc.log(f"{r['recording_id']} refused: {why}")
        _BATCH_WORK[0] += 1
    if not tonight.process:
        return model
    if a.watch and VOICE is not None:
        # a poll that found a lesson: the newest answers, consents and taken-back answers before it is scored
        voice_upkeep(api, VOICE, force=True)
    if model is None:
        model = transcribe.load_model()

    def length(r):
        try:
            w = plan.lesson_window(r)
            return w[1] - w[0]
        except (ValueError, KeyError, TypeError):
            return 5400.0
    prog = progress.Tracker([(r["recording_id"], length(r)) for r in tonight.process])
    outcomes = []
    for r in tonight.process:
        if pc.stopped():
            pc.log("kill switch on: stopping before the next lesson")
            break
        if not a.watch and plan.lessons_that_fit(datetime.now().astimezone(), until) < 1:
            pc.log(f"stopping: another lesson would not finish before {a.until}")
            break
        _say("working", doing="lesson", recording=r["recording_id"])
        outcome = process_one(api, r, model, step0, a.no_upload, prog)
        outcomes.append(outcome)
        if a.watch and _is_finished_outcome(outcome):
            _SEEN.add(r["recording_id"])
        _BATCH_WORK[0] += 1
        prog.finish(r["recording_id"], outcome)
    prog.end()
    pc.log(f"done: {', '.join(outcomes) or 'nothing processed'}")
    if VOICE is not None:
        publish_voice_stats(api)
    if not a.watch:
        look_after_class_reports(api)  # --watch looks after them every cycle
    return model


if __name__ == "__main__":
    sys.exit(main())
