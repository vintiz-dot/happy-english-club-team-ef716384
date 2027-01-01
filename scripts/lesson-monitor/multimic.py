"""The four Lark mics in one lesson (owner, 28 Nov 2026): the glue nightly.py calls, in order.

    wait = should_wait(api, row)              # before anything is downloaded: the Lark import is still going on
    lk = prepare(api, row, by, window, folder, guard)   # download + align the mic tracks, find speech, build the composite
    ... transcribe lk.composite (the existing provider path, consent asked before every upload) ...
    vres = finish(api, row, body, lk, guard)  # who said what; body gets mics / talk_time / voice; returns finish_voice's input

A lesson with no complete mic track (or every mic rejected by align.py) goes the old way: prepare() returns None, or a
context whose `ok` is False, which only adds `settings.lark` saying why. Nothing here saves anything; the report is
still saved by nightly.py only after the guard's last "ok".

A transmitter file the engine left out waits for the teacher (owner, 30 Nov 2026; recorder_lark_file_decisions): after
"Delete it" its chunks lying wholly inside it are never located nor downloaded (silence there) and the file is left
out as deleted_by_teacher; after "Use it anyway" it is never excluded as a copy, and placed after its neighbours when
it does not line up (align.align_files `forced`). See file_decisions / mark_deleted.

Audio: every file is written in the lesson's audio folder (the VM's tmpfs), one mic at a time (the raw download is
deleted as soon as its aligned copy is written), so nightly.delete_audio_copy and wipe_audio cover all of it. Logs
carry codes and numbers only.
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

import align
import attribute
import pilot_common as pc
import segments

MICS = segments.MICS
SR = 16000
ENGINE = "lark/1"
SETTINGS = {
    "wait_after_end_h": 6.0,  # with a mic board for the lesson but no mic track yet: wait this long after its end
    "crossfade_s": 0.02,
    "line_teacher_share": 0.6,
}
HANOI = timezone(timedelta(hours=7))


class Stopped(Exception):
    pass


@dataclass
class Lark:
    ok: bool
    tracks: list = field(default_factory=list)        # mics kept (aligned)
    alignment: dict = field(default_factory=dict)
    composite: Path | None = None
    act: dict | None = None
    child_segs: list = field(default_factory=list)
    teacher_spans: list = field(default_factory=list)
    source: np.ndarray | None = None                  # per 32 ms frame: index into SOURCES
    aligned: dict = field(default_factory=dict)       # mic -> path of its aligned 16 kHz copy
    duration_s: float = 0.0
    timing: dict = field(default_factory=dict)
    # mic -> align.Fit of each track that lined up: the maps themselves (the report keeps only their summary).
    # For a tool on the server that needs a lesson moment on a mic's own stored track: fits[mic].mic_time(t).
    fits: dict = field(default_factory=dict)

    def settings(self) -> dict:
        # files: every transmitter's per-file lines, here too, so a lesson whose every mic was rejected (no mics part
        # in the report) still names its files for the teacher's decision (recorder_lark_left_out_files reads it)
        return {"engine": ENGINE, "tracks": self.tracks, "rejected": self.alignment.get("rejected", {}),
                "vad": (self.act or {}).get("vad_engine"), "timing_s": self.timing,
                "files": {m: [dict(ln) for ln in t["files"]] for m, t in (self.alignment.get("tracks") or {}).items()
                          if isinstance(t, dict) and t.get("files")}}


SOURCES = ("room", "teacher") + MICS


# ------------------------------------------------------------------ before downloading
def _rpc_or(api, fn, args, default):
    from supa import ApiError
    try:
        return api.rpc(fn, args)
    except ApiError:
        return default  # the Lark / mic-board migration is not pasted yet: no mics, no wait


def mic_map(api, row: dict) -> list[dict]:
    """The board's seats for the lesson: [{"student_id", "mic", "at"}] (a HINT). [] without the mic-map migration."""
    sid = row.get("session_id")
    if not sid:
        return []
    return _rpc_or(api, "lesson_monitor_mic_map", {"p_session": sid}, []) or []


def should_wait(api, row: dict, now: datetime | None = None, s: dict = SETTINGS) -> str | None:
    """A reason code while the lesson must wait for its Lark files, else None. Asked BEFORE begin/downloads, every poll;
    cheap (one or two RPCs). No run is recorded for a waiting lesson."""
    rid = row["recording_id"]
    if _rpc_or(api, "recorder_mic_import_in_progress", {"p_recording": rid}, False) is True:
        return "lark_import_in_progress"
    try:
        import lark_raw
        if lark_raw.in_progress(api, rid):
            return "lark_raw_in_progress"  # files sent whole (5 Dec 2026): uploading, or the track is being made
    except Exception:  # noqa: BLE001
        pass
    if on_hold(api, rid):
        return "teacher_hold"  # "Add Lark mics" opened (or an import started) and "Done, transcribe now" not pressed
    seats = mic_map(api, row)
    if not seats:
        return None
    if complete_mics(api, rid):
        return None
    import plan
    end = plan.parse_ts(row.get("scheduled_end"))
    now = now or datetime.now(timezone.utc)
    if end is not None and now < end + timedelta(hours=s["wait_after_end_h"]):
        return "lark_import_expected"  # the board was filled in, so the mics were used: give the import time to start
    return None


def on_hold(api, rid: str) -> bool:
    """The teacher's hold (20261130190000): set when "Add Lark mics" is opened or a mic import starts, released by
    "Done, transcribe now", lapsing on the server 6 h after it was set. False without that migration or on any error:
    a hold never stops a lesson for good."""
    try:
        return api.rpc("lesson_monitor_on_hold", {"p_recording": rid}) is True
    except Exception:  # noqa: BLE001
        return False


def complete_mics(api, rid: str) -> list[str]:
    from supa import ApiError
    try:
        rows = api.select("class_recording_tracks", {"recording_id": f"eq.{rid}", "track": f"in.({','.join(MICS)})",
                                                     "select": "*"}) or []
    except ApiError:
        return []
    return sorted(r["track"] for r in rows if r.get("track") in MICS and (r.get("import_state") in (None, "complete")))


def mic_name(v) -> str | None:
    """The board's mic as a track name: 3 / "3" / "mic3" -> "mic3"; None for anything else."""
    s = str(v).strip().lower() if v is not None else ""
    s = s[3:] if s.startswith("mic") else s
    return f"mic{s}" if s in ("1", "2", "3", "4", "5", "6", "7", "8") else None


def seated_mics(seats: list[dict] | None) -> list[str]:
    """The mics the board seats any child at, at any time of the lesson (sorted track names)."""
    return sorted({m for m in (mic_name(e.get("mic")) for e in seats or []) if m})


def not_uploaded_mics(api, row: dict, ready: list[str]) -> list[str]:
    """Problem codes for the mics the board says a child wore that are not in this lesson (owner's Jupiter lesson,
    1 Dec 2026: the board seated children at mics 1-4, only mics 1, 2 and 4 were ever uploaded, and the report was
    made from three mics without a word about the fourth). `not_uploaded_<mic>`: the server has no track for it;
    `import_unfinished_<mic>`: its upload began and never finished. [] without a board, or on any error: this only
    names what is missing, it never stops a lesson."""
    try:
        want = [m for m in seated_mics(mic_map(api, row)) if m not in ready]
        if not want:
            return []
        rows = api.select("class_recording_tracks", {"recording_id": f"eq.{row['recording_id']}",
                                                     "track": f"in.({','.join(MICS)})", "select": "*"}) or []
    except Exception:  # noqa: BLE001 - a note for the report; never a reason to stop the lesson
        return []
    began = {r.get("track") for r in rows if r.get("import_state") == "importing"}
    return [f"import_unfinished_{m}" if m in began else f"not_uploaded_{m}" for m in want]


def mic_chunk_lists(by: dict, ready: list[str], deleted: dict | None = None) -> tuple[dict, list[str]]:
    """{mic: chunks in seq order} for the complete mics whose chunks are all there and confirmed; and problem codes.
    A chunk of a file the teacher deleted (c["deleted"], or its seq in deleted[mic]) is silence on the timeline: never
    a gap, never "unconfirmed"; it stays in the list, marked, and is not downloaded. A track with nothing else left is
    all_deleted_<mic>."""
    out, problems = {}, []
    for m in ready:
        cs = sorted(by.get(m) or [], key=lambda c: int(c["seq"]))
        seqs = [int(c["seq"]) for c in cs]
        gone = {int(x) for x in (deleted or {}).get(m) or ()} | {int(c["seq"]) for c in cs if c.get("deleted")}
        rest = [c for c in cs if int(c["seq"]) not in gone]
        if not cs:
            problems.append(f"missing_track_{m}")
        elif not rest:
            problems.append(f"all_deleted_{m}")
        elif len(set(seqs)) != len(seqs) or \
                sorted(set(seqs) | {x for x in gone if 0 <= x < max(seqs)}) != list(range(max(seqs) + 1)):
            problems.append(f"seq_gap_{m}")
        elif any(not c.get("confirmed_at") for c in rest):
            problems.append(f"unconfirmed_{m}")
        else:
            for c in cs:
                if int(c["seq"]) in gone:
                    c["deleted"] = True
            out[m] = cs
    return out, problems


def meta_offsets(api, rid: str, row: dict, window) -> dict:
    """align.py's first guess per mic from the transmitter's own start time (device clock, Hanoi time, may be off):
    mic_time - room_time at lesson second 0. {} when nothing usable."""
    from supa import ApiError
    import plan
    try:
        rows = api.select("class_recording_tracks", {"recording_id": f"eq.{rid}", "track": f"in.({','.join(MICS)})",
                                                     "select": "*"}) or []
    except ApiError:
        return {}
    t0 = plan.parse_ts(row.get("started_at"))
    if t0 is None:
        return {}
    room0 = t0 - timedelta(milliseconds=int(row.get("pre_start_ms") or 0)) + timedelta(seconds=window[0])
    out = {}
    for r in rows:
        st = ((r.get("source") or {}) if isinstance(r.get("source"), dict) else {}).get("recorded_start")
        if not st:
            continue
        try:
            if "T" in st:
                d = datetime.fromisoformat(st)
            else:
                d = datetime.fromisoformat(f"{row.get('session_date')}T{st}")
            d = d if d.tzinfo else d.replace(tzinfo=HANOI)
            out[r["track"]] = (room0 - d).total_seconds()
        except (ValueError, TypeError):
            continue
    return out


def mic_files(api, rid: str) -> dict:
    """{track: the import's file list (source.files: name, offset_ms, duration_ms)} so align.align_files can line up
    each file of a transmitter on its own. {} when the tracks cannot be read (then each track is aligned whole)."""
    from supa import ApiError
    try:
        rows = api.select("class_recording_tracks", {"recording_id": f"eq.{rid}", "track": f"in.({','.join(MICS)})",
                                                     "select": "track,source"}) or []
    except ApiError:
        return {}
    out = {}
    for r in rows:
        src = r.get("source") if isinstance(r.get("source"), dict) else {}
        if isinstance(src.get("files"), list):
            out[r["track"]] = src["files"]
    return out


def file_sig(f: dict) -> tuple | None:
    """What identifies a transmitter file for good: its name, size and the time it was last saved (owner, 30 Nov
    2026: a file of the 28 Nov pilot was picked again for Sun Class, byte for byte the same)."""
    if not isinstance(f, dict) or not f.get("name") or f.get("bytes") is None:
        return None
    return (str(f["name"]), int(f["bytes"]), str(f.get("last_modified") or ""))


PAGE = 1000  # the most rows the database gives in one answer


def all_rows(api, table: str, query: dict) -> list:
    """Every row of a read that can pass PAGE rows, page by page. `query` must name an order that is never a tie."""
    out: list = []
    while True:
        part = api.select(table, dict(query, limit=str(PAGE), offset=str(len(out)))) or []
        out += part
        if len(part) < PAGE:
            return out


def copies_of_other_lessons(api, rid: str, files: dict) -> dict:
    """{track: {file name: (other recording id, other track)}} for this lesson's mic files that were uploaded EARLIER
    for another lesson (the earlier upload is the original; this one is the stray copy). Ids and file names only.
    {} when the tracks cannot be read."""
    from supa import ApiError
    mine = {file_sig(f): (t, f["name"]) for t, fs in (files or {}).items() for f in fs if file_sig(f)}
    if not mine:
        return {}
    try:
        rows = all_rows(api, "class_recording_tracks", {"track": f"in.({','.join(MICS)})", "order": "recording_id,track",
                                                        "select": "recording_id,track,source,import_started_at"})
    except ApiError:
        return {}
    import plan
    started = {r["track"]: plan.parse_ts(r.get("import_started_at")) for r in rows if r.get("recording_id") == rid}
    out: dict = {}
    for r in rows:
        if r.get("recording_id") == rid:
            continue
        src = r.get("source") if isinstance(r.get("source"), dict) else {}
        for f in src.get("files") or []:
            sig = file_sig(f)
            if sig not in mine:
                continue
            t, name = mine[sig]
            theirs, ours = plan.parse_ts(r.get("import_started_at")), started.get(t)
            if theirs is not None and ours is not None and theirs < ours:
                out.setdefault(t, {})[name] = (r["recording_id"], r["track"])
    return out


# ------------------------------------------------------------------ the teacher's decision on a left-out file
# Owner, 30 Nov 2026: a file left out is KEPT until the teacher decides on the lesson report page. "Delete it" removes
# the audio of the chunks lying wholly inside the file (recorder-lark-file-delete); "Use it anyway" makes the engine
# include it. Table recorder_lark_file_decisions (20261130200000); the SQL function recorder_lark_file_chunks holds
# THE CHUNK RULE, mirrored here with the same arithmetic.
def file_decisions(api, rid: str) -> dict:
    """{track: {file name: {"decision", "deleted_at", "deleted_seqs"}}}. {} when the table cannot be read (the
    migration is not pasted): everything then goes exactly as before."""
    from supa import ApiError
    try:
        rows = api.select("recorder_lark_file_decisions", {
            "recording_id": f"eq.{rid}", "select": "track,file_name,decision,deleted_at,deleted_seqs"}) or []
    except ApiError:
        return {}
    out: dict = {}
    for r in rows if isinstance(rows, list) else []:
        if not isinstance(r, dict) or r.get("track") not in MICS or r.get("decision") not in ("delete", "use") \
                or not r.get("file_name"):
            continue
        seqs = []
        for x in r.get("deleted_seqs") or []:
            try:
                seqs.append(int(x))
            except (TypeError, ValueError):
                continue
        out.setdefault(r["track"], {})[str(r["file_name"])] = {
            "decision": r["decision"], "deleted_at": r.get("deleted_at"), "deleted_seqs": seqs}
    return out


def _num(v):
    """A stored number as it is (never rounded); None when it is not one (SQL's NULL: nothing matches)."""
    if v is None or isinstance(v, bool):
        return None
    if not isinstance(v, (int, float)):
        try:
            v = float(v)
        except (TypeError, ValueError):
            return None
    return None if v != v else v


def file_span_ms(files: list | None, name: str) -> tuple | None:
    """(offset_ms, offset_ms + duration_ms) of the FIRST entry of the track's source.files with this name, or None."""
    for f in files or []:
        if isinstance(f, dict) and f.get("name") is not None and str(f["name"]) == name:
            off, dur = _num(f.get("offset_ms")), _num(f.get("duration_ms"))
            return None if off is None or dur is None else (off, off + dur)
    return None


def wholly_inside(c: dict, span: tuple) -> bool:
    """THE CHUNK RULE: a chunk lies wholly inside a file when t_start_ms >= offset and t_end_ms <= offset + duration.
    Only such a chunk is ever deleted; a chunk the file only partly covers holds another file's audio too."""
    a, e = _num(c.get("t_start_ms")), _num(c.get("t_end_ms"))
    return a is not None and e is not None and a >= span[0] and e <= span[1]


def deleted_seqs(by: dict, files: dict, decisions: dict) -> dict:
    """{mic: {seq}} of the chunks the teacher's "Delete it" covers: of each file decided 'delete', the chunks lying
    wholly inside it, and every seq its deletion recorded (deleted_seqs)."""
    out: dict = {}
    for m, dec in (decisions or {}).items():
        for name, d in (dec or {}).items():
            if d.get("decision") != "delete":
                continue
            gone = out.setdefault(m, set())
            gone.update(int(x) for x in d.get("deleted_seqs") or [])
            span = file_span_ms((files or {}).get(m), name)
            if span is not None:
                gone.update(int(c["seq"]) for c in (by or {}).get(m) or [] if wholly_inside(c, span))
    return out


def mark_deleted_chunks(by: dict, files: dict, decisions: dict) -> dict:
    """Marks those chunks c["deleted"] = True (never located, never downloaded: silence on the timeline, as the
    TrackJoiner places chunks by t_start_ms). Idempotent. Returns deleted_seqs()."""
    gone = deleted_seqs(by, files, decisions)
    for m, seqs in gone.items():
        for c in (by or {}).get(m) or []:
            if int(c["seq"]) in seqs:
                c["deleted"] = True
    return gone


def mark_deleted(api, rid: str, by: dict) -> dict:
    """nightly.process_one asks this BEFORE locating or downloading anything: a deleted file's chunks are gone from
    the server, and asking for one would refuse the whole lesson as audio_gone."""
    decisions = file_decisions(api, rid)
    if not any(d.get("decision") == "delete" for dec in decisions.values() for d in dec.values()):
        return {}
    return mark_deleted_chunks(by, mic_files(api, rid), decisions)


def apply_decisions(files: list | None, decisions: dict | None, copies: dict | None = None) -> tuple[list, set]:
    """One track's file list as align.align_files reads it, and the names the teacher said to use anyway. 'delete':
    excluded "deleted_by_teacher". 'use': never excluded as a copy of another lesson's file, and forced. Otherwise a
    copy of another lesson's file is excluded "copy_of_another_lesson", as before. A decision is about the FIRST
    entry with its name (the chunk rule's)."""
    out, forced, seen = [], set(), set()
    for f in files or []:
        name = str(f.get("name")) if isinstance(f, dict) and f.get("name") is not None else None
        d = ((decisions or {}).get(name) or {}).get("decision") if name is not None and name not in seen else None
        if name is not None:
            seen.add(name)
        if d == "delete":
            f = dict(f, excluded="deleted_by_teacher")
        elif d == "use":
            forced.add(name)
        elif name is not None and name in (copies or {}):
            f = dict(f, excluded="copy_of_another_lesson")
        out.append(f)
    return out, forced


def all_deleted_fit(m: str, files: list | None, decisions: dict | None) -> align.Fit:
    """A track whose every chunk the teacher deleted: left out, its files still named (deleted_by_teacher; another
    file of it has no audio left: not_in_track) so the report keeps saying what happened."""
    lines, seen = [], set()
    for i, f in enumerate(files or []):
        if not isinstance(f, dict):
            continue
        name = str(f.get("name")) if f.get("name") is not None else None
        d = ((decisions or {}).get(name) or {}).get("decision") if name is not None and name not in seen else None
        if name is not None:
            seen.add(name)
        lines.append({"file": str(name or f"file {i + 1}")[:80], "ok": False,
                      "reason": "deleted_by_teacher" if d == "delete" else "not_in_track",
                      "room_from_s": None, "room_to_s": None})
    return align.Fit(m, False, reason="all_deleted", method="per-file", files=lines or None)


# ------------------------------------------------------------------ download + align
def _download_track(api, chunks: list[dict], path: Path, guard, deleted_now=None) -> int:
    """The track's chunks joined on its own clock. A chunk marked deleted is skipped: silence there (the joiner writes
    zeros up to a later chunk's t_start_ms; after the last one kept the file simply ends). deleted_now(c): asked when
    a chunk is gone from the server, True when the teacher deleted it meanwhile (then it is skipped too)."""
    import audio
    from supa import AudioGone
    j = audio.TrackJoiner((0.0, 1e9), pc.out(path))  # the whole transmitter file, on its own clock
    n = 0
    try:
        for c in chunks:
            if c.get("deleted"):
                continue
            if guard is not None and guard.should_stop():
                raise Stopped()
            try:
                data = api.download(c["storage_path"])
            except AudioGone:
                if deleted_now is None or not deleted_now(c):
                    raise
                continue
            if len(data) != int(c["byte_size"]) or hashlib.sha256(data).hexdigest() != c["sha256"]:
                raise ValueError("chunk_hash_mismatch")
            n += len(data)
            j.add(data, int(c["t_start_ms"]))
    finally:
        j.close()
    return n


def _alignment(fits: dict, problems: list[str]) -> dict:
    """The report's alignment part: each track's fit (with its per-file lines) and why a track was left out."""
    return {"reference": "room", "tracks": {k: f.summary() for k, f in fits.items()},
            "rejected": dict({k: f.reason for k, f in fits.items() if not f.ok},
                             **{p.rsplit('_', 1)[-1]: p for p in problems})}


def _read(path: Path) -> np.ndarray:
    import transcribe
    return transcribe.read_wav16k(str(path))


def _write(path: Path, x: np.ndarray) -> None:
    import soundfile as sf
    sf.write(str(pc.out(path)), np.clip(x, -1.0, 1.0), SR, subtype="PCM_16")


def prepare(api, row: dict, by: dict, window, folder: Path, guard, room_wav: Path, teacher_wav: Path | None,
            log=None) -> Lark | None:
    """None when the lesson has no complete mic track. Otherwise download, align, find speech, build the composite."""
    import time
    log = log or pc.log
    rid = row["recording_id"]
    ready = complete_mics(api, rid)
    if not ready:
        return None
    files = mic_files(api, rid)
    decisions = file_decisions(api, rid)
    # the teacher's "Delete it": the same marking nightly.process_one did before locating anything (idempotent), so
    # this is right on its own too; those chunks are never downloaded
    deleted = mark_deleted_chunks(by, files, decisions)
    lists, problems = mic_chunk_lists(by, ready, deleted)
    problems += not_uploaded_mics(api, row, ready)
    fits: dict = {m: all_deleted_fit(m, files.get(m), decisions.get(m)) for m in ready
                  if f"all_deleted_{m}" in problems}
    if problems:
        log(f"{rid} lark: mic tracks left out: {','.join(problems)}")
    skipped = {m: sum(1 for c in cs if c.get("deleted")) for m, cs in lists.items()}
    if any(skipped.values()):
        log(f"{rid} lark: chunks of files the teacher deleted, not downloaded (silence there): "
            + ", ".join(f"{m} {k}" for m, k in skipped.items() if k))
    if not lists:
        return Lark(False, alignment=_alignment(fits, problems))
    stop = (lambda: guard.should_stop()) if guard is not None else None
    t_all = time.time()
    room = _read(room_wav)
    n = len(room)
    meta = meta_offsets(api, rid, row, window)
    # a file already uploaded for another lesson is not this lesson's: never used, whatever the alignment says,
    # unless the teacher said to use it anyway
    copies = copies_of_other_lessons(api, rid, files)

    def deleted_now(m):
        def ask(c) -> bool:  # a chunk gone from the server: did the teacher delete its file while this job ran?
            fresh = file_decisions(api, rid)
            mark_deleted_chunks({m: lists[m]}, {m: files.get(m)}, {m: fresh.get(m) or {}})
            if c.get("deleted"):
                decisions[m] = fresh.get(m) or {}
                log(f"{rid} lark: {m} chunk {int(c['seq'])} deleted by the teacher during this run; silence there")
            return bool(c.get("deleted"))
        return ask

    aligned, parts = {}, {}
    nbytes = 0
    # the lengths the transmitters cut their recordings at, over every mic of the lesson (align: the same take)
    lengths = align.part_lengths([f for fl in files.values() for f in fl or [] if isinstance(f, dict)])
    for m, cs in lists.items():
        raw = folder / f"{m}_raw16k.wav"
        nbytes += _download_track(api, cs, raw, guard, deleted_now(m))
        if all(c.get("deleted") for c in cs):  # every chunk went while this job ran
            problems.append(f"all_deleted_{m}")
            fits[m] = all_deleted_fit(m, files.get(m), decisions.get(m))
            raw.unlink(missing_ok=True)
            continue
        x = _read(raw)
        if stop and stop():
            raise Stopped()
        fl, forced = apply_decisions(files.get(m), decisions.get(m), copies.get(m))
        try:
            f = align.align_files(m, room, x, SR, fl or None, meta.get(m), should_stop=stop, forced=forced,
                                  lengths=lengths)
        except InterruptedError:
            raise Stopped()
        fits[m] = f
        for ln in f.files or []:
            other = copies.get(m, {}).get(ln["file"])
            if other:
                ln["copy_of"] = {"recording": other[0], "track": other[1]}
        left_out = [ln for ln in (f.files or []) if not ln.get("ok")]
        if f.files and left_out:  # file names only (the transmitter's own names): no child, no content
            log(f"{rid} lark: {m} left out {len(left_out)} of {len(f.files)} file(s): "
                + ", ".join(f"{ln['file']} ({ln['reason']})" for ln in left_out)[:300])
        same = [ln for ln in (f.files or []) if ln.get("same_take")]
        if same:
            log(f"{rid} lark: {m} used as the next part of the same recording: "
                + ", ".join(f"{ln['file']} (did not line up alone: {ln.get('left_out_reason')})" for ln in same)[:300])
        used = [ln for ln in (f.files or []) if ln.get("forced_by_teacher")]
        if used:
            log(f"{rid} lark: {m} used anyway, as the teacher said: "
                + ", ".join(f"{ln['file']} (did not line up: {ln.get('forced_reason')})" for ln in used)[:300])
        if f.ok:
            y, _ = align.apply(x, SR, f, n)
            _write(folder / f"{m}_aligned16k.wav", y)
            aligned[m] = folder / f"{m}_aligned16k.wav"
        del x
        raw.unlink(missing_ok=True)  # the raw copy goes as soon as it is aligned (tmpfs is 3 GB)
    alignment = _alignment(fits, problems)
    t_align = time.time() - t_all
    log(f"{rid} lark: {len(lists)} mic track(s), {nbytes // 1_000_000} MB, {len(aligned)} aligned "
        f"({', '.join(f'{k} {v.residual_ms:.1f} ms' for k, v in fits.items() if v.ok)}), rejected "
        f"{','.join(f'{k}:{v}' for k, v in alignment['rejected'].items()) or 'none'}; {int(t_align)} s")
    if not aligned:
        return Lark(False, alignment=alignment, timing={"align": round(t_align)})

    t1 = time.time()
    tracks = {"room": room}
    teacher = _read(teacher_wav) if teacher_wav is not None and Path(teacher_wav).exists() else None
    if teacher is not None:
        tracks["teacher"] = teacher[:n] if len(teacher) >= n else np.concatenate([teacher, np.zeros(n - len(teacher), np.float32)])
    for m, p in aligned.items():
        tracks[m] = _read(p)
    try:
        act = segments.activity(tracks, should_stop=stop)
    except InterruptedError:
        raise Stopped()
    segs = segments.child_segments(act)
    tsp = segments.teacher_segments(act)
    t_seg = time.time() - t1
    t2 = time.time()
    src = source_frames(act, segs, tsp, list(aligned))
    comp = folder / "composite16k.wav"
    _write(comp, composite(tracks, src))
    t_comp = time.time() - t2
    log(f"{rid} lark: {len(segs)} child segments, {len(tsp)} teacher stretches, vad {act['vad_engine']}; "
        f"segments {int(t_seg)} s, composite {int(t_comp)} s")
    return Lark(True, tracks=sorted(aligned), alignment=alignment, composite=comp, act=act, child_segs=segs,
                teacher_spans=tsp, source=src, aligned=aligned, duration_s=n / SR,
                timing={"align": round(t_align), "segments": round(t_seg), "composite": round(t_comp)},
                fits={m: f for m, f in fits.items() if f.ok and m in aligned})


# ------------------------------------------------------------------ composite
def source_frames(act: dict, segs: list[dict], teacher_spans, mics: list[str]) -> np.ndarray:
    """Which track the transcriber hears at each 32 ms frame: a child segment's best mic (even over the teacher: the
    child's words are the ones that would be lost), else the lapel while the teacher talks, else the room."""
    n = act["n"]
    src = np.zeros(n, dtype=np.int8)  # 0 = room
    F = segments.FRAME_S
    if "teacher" in act["db"]:
        for a, b in teacher_spans:
            src[int(a / F): int(np.ceil(b / F))] = SOURCES.index("teacher")
    for sg in segs:
        m = attribute.best_mics(sg)
        m = m[0] if m else sg.get("top")
        if m in mics:
            src[int(sg["a"] / F): int(np.ceil(sg["e"] / F))] = SOURCES.index(m)
    return src


def composite(tracks: dict[str, np.ndarray], src: np.ndarray, s: dict = SETTINGS) -> np.ndarray:
    """One track switching source per frame, with short crossfades so a switch is not a click."""
    hop = segments.HOP
    n = min(len(v) for v in tracks.values())
    out = np.zeros(n, dtype=np.float32)
    lab = np.repeat(src.astype(np.int16), hop)[:n]
    if len(lab) < n:
        lab = np.concatenate([lab, np.zeros(n - len(lab), np.int16)])
    k = max(1, int(s["crossfade_s"] * SR))
    ker = np.ones(k, dtype=np.float32) / k
    for i, name in enumerate(SOURCES):
        if name not in tracks:
            continue
        w = (lab == i).astype(np.float32)
        if not w.any():
            continue
        w = np.convolve(w, ker, mode="same")
        out += w * tracks[name][:n]
    return out


# ------------------------------------------------------------------ after transcription
def line_sources(lines: list[dict], src: np.ndarray, act: dict, s: dict = SETTINGS) -> None:
    """Each line gets "src" (the track it was heard on) and "who": "T" when the composite source is the worn teacher
    lapel track and the lapel had speech there (at least 0.3 of the line's frames, or line_teacher_share of speech)."""
    F = segments.FRAME_S
    tref_ok = bool((act.get("teacher_ref") or {}).get("ok", True))
    for ln in lines:
        a, b = int(ln["t"] / F), max(int(ln["t"] / F) + 1, int(np.ceil(ln["e"] / F)))
        w = src[a:b]
        if len(w):
            ln["src"] = SOURCES[int(np.bincount(w.astype(np.int64), minlength=len(SOURCES)).argmax())]
        t = act["teacher"][a:b]
        kid = np.zeros(len(t), dtype=bool)
        for m in act["child"].values():
            kid |= m[a:b]
        speech = int((t | kid).sum())
        share = float((t & ~kid).sum()) / speech if speech else 0.0
        t_mean = float(t.mean()) if len(t) else 0.0
        ln["who"] = "T" if (tref_ok and ln.get("src") == "teacher"
                            and (share >= s["line_teacher_share"] or t_mean >= 0.3)) else None


def lines_to_groups(lines: list[dict], results: list[dict], groups: list[dict]) -> None:
    """A line spoken by a child gets "g": the group of the segment that overlaps it most. groups[*]["lines"] filled."""
    key_to = {g["key"]: g for g in groups}
    idx = sorted(range(len(results)), key=lambda i: results[i]["a"])
    starts = [results[i]["a"] for i in idx]
    import bisect
    for li, ln in enumerate(lines):
        if ln.get("who") == "T" or ln.get("src") == "teacher" or ln.get("adult") or ln.get("enrol"):
            continue
        a, b = float(ln["t"]), float(ln["e"])
        j = bisect.bisect_left(starts, a - 20.0)
        best, ov = None, 0.0
        while j < len(idx) and starts[j] < b:
            r = results[idx[j]]
            o = min(b, r["e"]) - max(a, r["a"])
            if o > ov and r.get("group"):
                best, ov = r["group"], o
            j += 1
        if best and ov >= 0.3 * max(0.1, b - a):
            ln["g"] = best
            key_to[best]["lines"].append(li)


def recount_targets(body: dict) -> None:
    import report
    toks = [report.tokens(ln["text"]) for ln in body["lines"]]
    for w in body.get("targets", {}).get("words", []):
        idx = report.find_phrase(toks, w["word"])
        if idx:
            w["teacher_mic"] = sum(1 for i in idx if body["lines"][i].get("who") == "T")
            w["room"] = len(idx) - w["teacher_mic"]


MAX_SPANS = 6


def group_spans(g: dict, rest: list[dict] | None) -> list[list[float]]:
    """Where a voice group can be heard, in lesson seconds: [[a, e], ...], longest first, at most MAX_SPANS. Times only
    (no child id), so a teacher can listen to a group that has no transcript line. Enrolment groups carry their own."""
    raw = g.get("spans") if g.get("enrol") else [(rest[i]["a"], rest[i]["e"]) for i in g.get("segments", [])] if rest else []
    out = []
    for a, e in raw or []:
        a, e = float(a), float(e)
        if a == a and e == e and e > a >= 0:
            out.append([round(a, 1), round(e, 1)])
    out.sort(key=lambda x: (-(x[1] - x[0]), x[0]))
    return out[:MAX_SPANS]


def voice_part(groups: list[dict], rest: list[dict] | None = None, extra: dict | None = None) -> dict:
    """extra: settings-like codes for the report ("norm": AS-norm's state, "calibration": "v3:shadow" / "raw")."""
    import voice
    shown = voice.SETTINGS["shown_model"]
    return {"model": voice.SETTINGS["model"] if shown == "ecapa" else shown,
            # nothing says how many groups are blind (voice.body_part's rule): the teacher must not be able to tell
            "settings": {k: v for k, v in attribute.SETTINGS.items() if k != "blind_fraction"}
                        | {"group_threshold": voice.threshold_for(shown),
                                                                          "engine": ENGINE} | (extra or {}),
            # mic + seated: the children the board seats at the group's mic, offered first as the answer (a HINT: the
            # teacher may still pick anyone, "several" or themself); an enrolment group says so
            "groups": [{"key": g["key"], "seconds": g["seconds"], "lines": len(g["lines"]), "suggested": g["suggested"],
                        "score": g["score"], "mic": g.get("mic") or ((g.get("enrol") or {}).get("mics") or [None])[0],
                        "seated": g.get("seated") or [], "enrol": bool(g.get("enrol")),
                        "seated_by": g.get("seated_by"),
                        "spans": group_spans(g, rest)} for g in groups],
            "samples_seconds": {}}


def naming_samples(samples: list[dict], min_s: float) -> list[dict]:
    """The samples a child is named by on the Lark mics: only Lark-channel samples once the child has min_s of them
    (1 Dec 2026, D7: the old S500 room-mic taps sound different from a child's own Lark mic), else every sample."""
    import voiceprints
    lark = [x for x in samples if voiceprints.channel(x) == "lark"]
    return lark if sum(float(x.get("s", 0)) for x in lark) >= min_s else list(samples)


def print_samples(models, allowed: set[str], min_s: float, exclude_rid: str | None = None,
                  floor_s: float | None = None) -> dict:
    """{model: {child: [sample dicts]}}: the samples prints_for names by (naming_samples), for children with
    voiceprint consent and at least min_s of them. floor_s (default min_s): the seconds a child needs to be listed at
    all; 0 lists every consenting child with any sample (auto-teach compares a reading with EVERY print, review F3),
    still choosing the Lark samples once there are min_s of them."""
    import voiceprints
    floor = min_s if floor_s is None else float(floor_s)
    out = {}
    for m in models:
        d = {}
        for sid, vp in voiceprints.load_all(m).items():
            smp = [x for x in vp.samples if exclude_rid is None or x.get("rid") != exclude_rid]
            smp = naming_samples(smp, min_s)
            if sid in allowed and smp and sum(x.get("s", 0) for x in smp) >= floor:
                d[sid] = smp
        out[m] = d
    return out


def prints_for(models, allowed: set[str], min_s: float, exclude_rid: str | None = None,
               floor_s: float | None = None) -> dict:
    """{model: {child: [unit vectors]}}: every sample of every consenting child known well enough (several per child),
    only the Lark-channel ones once a child has enough of them (naming_samples).
    exclude_rid: leave out the samples a lesson's own answers made (replay.py scores a lesson it must not have learned
    from: a held-out lesson). floor_s: as print_samples (0 = every child with any sample)."""
    return {m: {sid: [np.asarray(x["e"], dtype=np.float64) for x in smp] for sid, smp in d.items()}
            for m, d in print_samples(models, allowed, min_s, exclude_rid, floor_s).items()}


def seats_in_lesson(entries: list[dict], row: dict, window) -> attribute.Seats:
    """The board's `at` timestamps as lesson seconds.

    A seat set AFTER the lesson ended is the teacher saying where the child sat, so it counts for the whole lesson
    (the board stamps `at` with the time it was saved: lesson_mic_seats_fill). Owner, 30 Nov 2026: Sun Class's board
    could only be filled after class, and before this every such seat started after the lesson and seated nobody (the
    28 Nov pilot needed its `at` rewritten by hand). For a child with any after-the-lesson seat, the LAST one is their
    seat from the start and their in-lesson moves are dropped; a child seated only during the lesson keeps every move."""
    import plan
    t0 = plan.parse_ts(row.get("started_at"))
    duration = float(window[1]) - float(window[0])
    timed = []
    for e in entries or []:
        t = 0.0
        at = plan.parse_ts(e.get("at")) if isinstance(e.get("at"), str) else None
        if at is not None and t0 is not None:
            t = (at - (t0 - timedelta(milliseconds=int(row.get("pre_start_ms") or 0)))).total_seconds() - window[0]
        elif isinstance(e.get("at"), (int, float)):
            t = float(e["at"])
        timed.append({"student_id": e.get("student_id"), "mic": e.get("mic"), "t": t})
    after = {}
    for e in sorted(timed, key=lambda e: e["t"]):
        if e["student_id"] and e["t"] > duration:
            after[e["student_id"]] = e  # the last one after the lesson wins
    out = [e for e in timed if e["student_id"] not in after]
    out += [{"student_id": sid, "mic": e["mic"], "t": 0.0} for sid, e in after.items()]
    return attribute.Seats(out)


TAP_SEAT_HOLD_S = 600.0  # a seat guessed from a tap counts this long before and after the tapped turn


def seats_from_taps(turns: list[tuple[str, float, float]], act: dict) -> attribute.Seats | None:
    """Where the children sat, GUESSED from the teacher's one-child taps, for a lesson with no mic board (owner,
    30 Nov 2026: "the students moved around a lot so I can't say"). During a tapped turn the mic that carries it
    (enrol.turn_mic, the same frame-by-frame rule the voice card uses) is taken as the child's mic around then:
    from TAP_SEAT_HOLD_S before the turn to as long after it; between two of the child's turns close together the
    seat changes at the midpoint. Returns None when no tap says anything.
    A guess only: attribute uses it to choose which children a voice group OFFERS first (hint_top), never to name a
    child or lower a threshold, so a wrong guess costs the teacher one click, never a wrong name."""
    import enrol
    by_child: dict[str, list[tuple[float, float, str]]] = {}
    for sid, a, b in turns or []:
        mic, lead = enrol.turn_mic(act, a, b)
        if sid and mic and lead >= enrol.SETTINGS["mic_lead_db"]:
            by_child.setdefault(sid, []).append((float(a), float(b), mic))
    if not by_child:
        return None
    H = TAP_SEAT_HOLD_S
    entries = []
    for sid, ts in by_child.items():
        prev_end = None
        for a, b, mic in sorted(ts):
            if prev_end is None or a - H > prev_end + H:
                if prev_end is not None:
                    entries.append({"student_id": sid, "mic": None, "t": prev_end + H})
                entries.append({"student_id": sid, "mic": mic, "t": max(0.0, a - H)})
            else:
                entries.append({"student_id": sid, "mic": mic, "t": (prev_end + a) / 2.0})
            prev_end = max(b, prev_end or b)
        entries.append({"student_id": sid, "mic": None, "t": prev_end + H})
    return attribute.Seats(entries)


def adult_voice_veto(act: dict, tracks: dict, teacher_spans: list, results: list[dict], inside: list[bool],
                     embedders: dict, prints: dict, taps: list, rturns: list) -> dict:
    """Marks unnamed non-enrolment segments whose voice matches an adult in the room (`r["adult"] = "lapel"|"diffuse"`):
      1. lapel anchor (`micfirst.teacher_anchor`): the worn lapel speaker as heard on the Lark mics (catches a roaming
         teacher walking close to a child's desk mic and exceeding static median bleed);
      2. diffuse multi-mic adult anchor (`micfirst.teacher_from_mics`, tight >= 78): an unmiked adult (TA or unworn
         teacher) heard across 2+ mics without a single-mic lead, provided the cluster does not match any child's
         stored voiceprint or same-lesson turn anchor.
    Returns counts/codes for `mics.settings.adult_veto` (never a child id or vector)."""
    import micfirst
    import voice
    shown = voice.SETTINGS["shown_model"]
    empty = {"lapel": False, "diffuse": False, "segments": 0, "seconds": 0.0}
    if shown not in embedders or not results:
        return empty
    tref_ok = bool((act.get("teacher_ref") or {}).get("ok"))
    lapel = (micfirst.teacher_anchor(act, tracks, teacher_spans, results, {shown: embedders[shown]}).get(shown)
             if tref_ok else None)
    all_turns = micfirst.lesson_turns(taps, rturns)
    bound, _, _ = micfirst.bind(act, all_turns) if all_turns else ([], {}, [])
    anch = micfirst.child_anchors(results, bound, shown, None) if bound else {}
    child_cents = micfirst.centroids(anch) if anch else {}
    child_vecs = [p for ps in (prints.get(shown) or {}).values() for p in ps] + list(child_cents.values())
    rest_ix = [i for i, inc in enumerate(inside) if not inc]
    diffuse, info = micfirst.teacher_from_mics(results, rest_ix, shown, None)
    # Require >= 0.75 cosine similarity (above the permissive 0.66 voice threshold) so an unenrolled child
    # with no stored print is never falsely vetoed by weak spectral overlap with the teacher's lapel.
    th = max(0.75, float(voice.threshold_for(shown)))
    if diffuse is not None:
        if (info.get("tight") or 0) < 78 or any(float(diffuse @ cv) >= th - 0.05 for cv in child_vecs):
            diffuse = None
    if lapel is None and diffuse is None:
        return empty
    n_veto, s_veto = 0, 0.0
    for i, r in enumerate(results):
        if inside[i] or r.get("named") is not None:
            continue
        raw = (r.get("vecs") or {}).get(shown)
        if raw is None:
            continue
        v = voice.unit(np.asarray(raw, dtype=np.float64))
        best_kind, adult_sim = None, -1.0
        if lapel is not None:
            sim = float(lapel @ v)
            if sim > adult_sim:
                best_kind, adult_sim = "lapel", sim
        if diffuse is not None:
            sim = float(diffuse @ v)
            if sim > adult_sim:
                best_kind, adult_sim = "diffuse", sim
        child_sim = max((float(cv @ v) for cv in child_vecs), default=-1.0)
        min_th = 0.78 if (not child_vecs and best_kind == "diffuse") else th
        if adult_sim >= min_th and (not child_vecs or adult_sim - child_sim >= 0.08):
            r["adult"] = best_kind
            n_veto += 1
            s_veto += max(0.0, float(r["e"]) - float(r["a"]))
    return {"lapel": lapel is not None, "diffuse": diffuse is not None,
            "segments": n_veto, "seconds": round(s_veto, 1)}


def mark_adult_and_enrol_lines(lines: list[dict], results: list[dict], rturns: list, tref_ok: bool) -> None:
    """Propagates adult-vetoed segments and ungrouped roll-call/reading turns onto transcript lines so SQL and draft
    screens never attribute them to a seated child."""
    adult_segs = [r for r in results if r.get("adult")]
    child_segs = [r for r in results if not r.get("adult")]
    for ln in lines:
        if ln.get("who") == "T":
            continue
        a, b = float(ln["t"]), max(float(ln["t"]) + 0.1, float(ln.get("e") or ln["t"]))
        dur = b - a
        if adult_segs:
            ov_lapel = sum(max(0.0, min(b, r["e"]) - max(a, r["a"])) for r in adult_segs if r.get("adult") == "lapel")
            ov_diff = sum(max(0.0, min(b, r["e"]) - max(a, r["a"])) for r in adult_segs if r.get("adult") == "diffuse")
            ov_adult = ov_lapel + ov_diff
            ov_kid = sum(max(0.0, min(b, r["e"]) - max(a, r["a"])) for r in child_segs)
            if ov_adult >= 0.5 * dur and ov_adult > 2.0 * ov_kid:
                ln["adult"] = True
                if tref_ok and ov_lapel >= ov_diff:
                    ln["who"] = "T"
                continue
        if not ln.get("g") and rturns:
            mid = (float(ln["t"]) + float(ln.get("e") or ln["t"])) / 2.0
            if any(float(t[1]) <= mid < float(t[2]) for t in rturns):
                ln["enrol"] = True


def roster(api, row: dict) -> set[str] | None:
    from supa import ApiError
    try:
        day = row.get("session_date")
        rows = api.select("enrollments", {"class_id": f"eq.{row['class_id']}", "start_date": f"lte.{day}",
                                          "or": f"(end_date.is.null,end_date.gte.{day})", "select": "student_id"})
        return {r["student_id"] for r in rows} or None
    except (ApiError, KeyError):
        return None


def finish(api, row: dict, body: dict, lk: Lark, embedders: dict, allowed: set[str], window, guard=None,
           log=None) -> dict:
    """Who said what, into the report body; returns finish_voice's input (groups with vectors, no tap samples:
    only the teacher's answers teach voiceprints)."""
    import time

    import voice
    log = log or pc.log
    rid = row["recording_id"]
    t = time.time()
    # NB: groups from make_groups key G1.. on their own; merge_groups renumbers them with the enrolment groups
    tracks = {m: _read(p) for m, p in lk.aligned.items()}
    stop = (lambda: guard.should_stop()) if guard is not None else None
    prints = prints_for(list(embedders), allowed, voice.SETTINGS["enrol_min_s"])
    calib = live_calibration()
    seats = seats_in_lesson(mic_map(api, row), row, window)
    import enrol
    import rollcall
    # the voice roll call's marks (rollcall.py, 30 Nov 2026) make their own turns, which the teacher's voice does not
    # end; they still end an ordinary tap before them. Only children with voiceprint consent (the database also
    # refuses the others' marks).
    plain, rc_marks = rollcall.split_marks(read_marks(api, row, window))
    turns = enrol.tap_turns_from_marks(plain, body["lesson"]["duration_s"], lk.act)
    # the teacher's Done (a "stop" mark) ends a roll-call part too; without it a part ran to the next roll-call tap or
    # max_part_s (SKY 1 5 Dec: a talk part ran 94 s past Done and took in the teacher's voice)
    rturns = [t for t in rollcall.turns_ended_by_done(plain, rc_marks, body["lesson"]["duration_s"]) if t[0] in allowed]
    # no board: the teacher's taps say roughly where the children were (offered first in the groups, never a name)
    hints = seats_from_taps(turns + [(t[0], t[1], t[2]) for t in rturns], lk.act) if seats.empty() else None
    if hints is not None:
        log(f"{rid} lark: no mic board; seats guessed from {len(turns)} tap(s) for {len(hints.by_child)} child(ren), "
            "as answers to offer only")
    klass = roster(api, row)
    norms, norm_status = lesson_norms(list(embedders), allowed, klass, prints)
    try:
        results = attribute.attribute(lk.child_segs, tracks, embedders, prints, seats, klass, should_stop=stop,
                                      hints=hints, norms=norms, calib=shadow_calibration())
    except InterruptedError:
        raise Stopped()
    results = [dict(r, vecs={k: v for k, v in r["vecs"].items()}) for r in results]
    # a transmitter labelled with the wrong sticker number at import: by voice (two mics whose confident voices are
    # each other's seated children) and by the transmitter's own metadata (a device seen before under another number)
    swaps = attribute.mic_swaps(results, seats)
    unnamed = attribute.apply_swaps(results, swaps)
    devices = device_check(api, rid)
    # enrolment (enrol.py): the board's one-child taps become one pre-labelled voice group per child, which teaches
    # voiceprints only once the teacher answers it; segments inside a tapped turn belong to that group
    egroups, erefused = enrol.enrol_groups(lk.act, tracks, turns, embedders) if turns and embedders else ([], [])
    for g in egroups:
        g.setdefault("kind", "enrol")
    offered = {g["suggested"] for g in egroups}
    inside = [any(sid in offered and a <= (r["a"] + r["e"]) / 2 < b for sid, a, b in turns) for r in results]
    # the voice roll call: one group per child holding one sample per part, taught only by the teacher's answer; a
    # daily reading (part "script"): one group per reading, which may teach by itself (autoteach.py, below)
    # a reading's "sounds like" is checked against EVERY consenting child's print, small ones included (review F3)
    every_print = prints_for(list(embedders), allowed, voice.SETTINGS["enrol_min_s"], floor_s=0.0) \
        if any(len(t) > 3 and t[3] == rollcall.SCRIPT for t in rturns) else None
    rgroups, rc_rows = rollcall.enrol_parts(lk.act, tracks, rturns, embedders, prints,
                                            reading_prints=every_print) if rturns and embedders else ([], [])
    roffered = {g["suggested"] for g in rgroups}
    inside = [i or any(t[0] in roffered and t[1] <= (r["a"] + r["e"]) / 2 < t[2] for t in rturns)
              for r, i in zip(results, inside)]
    egroups = egroups + rgroups
    tref = lk.act.get("teacher_ref") or {"ok": True, "reason": None}
    veto = adult_voice_veto(lk.act, tracks, lk.teacher_spans, results, inside, embedders, prints, turns, rturns)
    # mic first, LIVE since 23 Dec 2026: prepared once on the clips outside every turn (exactly as the hand-checked set
    # judged it); the clips it names (micfirst.live_names, after the adult veto) go into one 'mic_first' group per
    # child, which the database names by itself (nightly.auto_name_mic_first). Off unless HEC_MIC_FIRST_LIVE=1: silent testing since 31 Dec 2026.
    mf_rest, mf_ready, mf_live = mic_first_live(results, lk, turns, rturns, seats, tracks, embedders, allowed, klass,
                                                rid, log)
    rest_all = [r for r, i in zip(results, inside) if not i and not r.get("adult")]
    plain = [r for r in rest_all if not r.get("mf")]
    rest = plain + [r for r in rest_all if r.get("mf")]   # one list: the ordinary groups index its first part
    # the enrolment groups count toward the offered maximum, so the voice groups get what is left of it (a mic-first
    # group is answered by the database, not asked)
    budget = dict(attribute.SETTINGS, max_groups=max(0, attribute.SETTINGS["max_groups"] - len(egroups)))
    groups = merge_groups(attribute.make_groups(plain, rid, budget, prints=prints, roster=klass)
                          + mic_first_groups(rest, len(plain)), rest, egroups)
    same_lesson = same_lesson_shadow(results, rest, rgroups, rturns, rid, log)
    mic_first = mic_first_shadow(results, mf_rest if mf_rest is not None else rest, lk, turns, rturns, seats, tracks,
                                 embedders, allowed, rid, log, ready=mf_ready)
    if mic_first is not None and mf_live is not None:
        mic_first["live"] = mf_live
    n_read = reading_decisions(groups, rid, list(embedders), allowed, seats, calib=calib, log=log)
    n_roll = roll_call_decisions(groups, rid, allowed, seats, log=log)
    short_n, short_s = attribute.not_offered(rest)
    line_sources(body["lines"], lk.source, lk.act)
    spans = [{"a": r["a"], "e": r["e"], "group": r.get("group")} for r in rest]
    spans += [{"a": t, "e": e, "group": g["key"]} for g in egroups for t, e in g["spans"]]
    lines_to_groups(body["lines"], spans, groups)
    mark_adult_and_enrol_lines(body["lines"], results, rturns, bool(tref["ok"]))
    recount_targets(body)
    child_results = [r for r in results if not r.get("adult")]
    speaking = attribute.speaking_seconds(child_results, lk.teacher_spans)
    speaking["not_offered"] = {"clips": short_n, "seconds": short_s}   # too short to ask the teacher about
    dup = duplication(body["lines"])
    sugg = attribute.map_suggestions(child_results, seats)
    # is the "teacher" track a reference in this lesson (segments.teacher_reference)? Without one, nothing was taken
    # for the teacher, so a talk-time split would say "teacher 0-5 %" of a lesson the teacher talked through
    tt = attribute.talk_time(child_results, lk.teacher_spans, body["lesson"]["duration_s"])
    if not tref["ok"]:
        body.pop("talk_time", None)          # the split report.py made from the two recorder tracks is as wrong
    elif tt is not None:
        body["talk_time"] = tt
    cal = shadow_calibration()
    body["voice"] = voice_part(groups, rest, {"norm": norm_status.get(voice.SETTINGS["shown_model"], "off"),
                                              "calibration": cal.tag() if cal is not None else "raw"})
    body["lesson"]["transcribed_track"] = "composite"
    lk.timing["attribute"] = round(time.time() - t)
    rc_named_rows = rollcall.name_rows(rc_rows)
    any_auto_named = bool((mf_live or {}).get("children")) or any(r.get("named") for r in results)
    why_none = None
    if not any_auto_named:
        import micfirst
        why_none = micfirst.why_none_code(mf_ready, rc_named_rows, len(turns), on=mic_first_on())
    body["mics"] = {"teacher_worn": bool(tref["ok"]), "engine": ENGINE, "tracks": lk.tracks, "alignment": lk.alignment,
                    "speaking": speaking, "map_suggestions": sugg,
                    "enrol": {"turns": len(turns), "groups": [g["key"] for g in egroups], "refused": erefused,
                              "roll_call": rc_named_rows,
                              **({"why_none": why_none} if why_none else {}),
                              **({"same_lesson": same_lesson} if same_lesson else {}),
                              **({"mic_first": mic_first} if mic_first else {})},
                    "swaps": {"by_voice": swaps, "by_device": devices, "unnamed_segments": unnamed},
                    "settings": {"segments": dict(segments.SETTINGS, band_hz=list(segments.SETTINGS["band_hz"])),
                                 "vad": lk.act["vad_engine"], "bleed_db": lk.act["bleed"], "teacher_ref": tref,
                                 "adult_veto": veto,
                                 "lapel_lag": lk.act.get("lapel_lag"),
                                 "timing_s": lk.timing,
                                 "duplication": dup, "short_s": attribute.SETTINGS["short_s"]}}
    keep_segments(rid, row.get("session_date"), results,
                  {"cal": cal.tag() if cal is not None else "raw", "norm": norm_status.get(voice.SETTINGS["shown_model"])})
    note_engine(rid, [g["key"] for g in egroups], row.get("session_date"), lk)
    named = sum(1 for r in results if r["named"])
    if not tref["ok"]:
        log(f"{rid} lark: no teacher reference ({tref['reason']}): teacher lines and talk time are left out")
    log(f"{rid} lark: {len(results)} segments, {named} named, {len(groups)} voice groups "
        f"({short_n} short clip(s), {short_s} s, not offered), {len(sugg)} board correction(s); {lk.timing['attribute']} s")
    if n_read:
        waits: dict[str, int] = {}
        for g in groups:
            if g.get("kind") == "reading":
                k = g.get("wait") or ("teach" if g.get("teach") else "wait")
                waits[k] = waits.get(k, 0) + 1
        log(f"{rid} daily readings: {n_read}; " + ", ".join(f"{k} {v}" for k, v in sorted(waits.items())))
    if n_roll:
        waits = {}
        for g in groups:
            if g.get("kind") == "roll_call":
                k = g.get("wait") or ("teach" if g.get("teach") else "wait")
                waits[k] = waits.get(k, 0) + 1
        log(f"{rid} voice roll calls: {n_roll}; " + ", ".join(f"{k} {v}" for k, v in sorted(waits.items())))
    return {"groups": groups, "samples": {}, "samples_by_model": {}, "shown_model": voice.SETTINGS["shown_model"],
            "results": results, "ch": "lark", "cal": cal.tag() if cal is not None else "raw"}


def lesson_norms(models: list[str], allowed: set[str], klass: set[str] | None, prints: dict) -> tuple[dict, dict]:
    """AS-norm for this lesson (scoring.py, D9): the cohort is every consenting child with a print who is NOT in the
    class. ({model: AsNorm}, {model: status}); never stops a lesson (a problem leaves it off with a code)."""
    try:
        import scoring
        import voice
        return scoring.build_norms(print_samples(models, allowed, voice.SETTINGS["enrol_min_s"]), klass, prints)
    except Exception as e:  # noqa: BLE001
        return {}, {m: f"off:error_{type(e).__name__.lower()}"[:40] for m in models}


def shadow_calibration():
    """The current calibration in shadow or live (its P is recorded beside every guess; only a live one names), or
    None. Never stops a lesson."""
    try:
        import scoring
        return scoring.load_calibration(live_only=False)
    except Exception:  # noqa: BLE001
        return None


def live_calibration():
    """The calibration to decide with, when it is LIVE (voice_admin.py calibrate promoted it); else None, and the raw
    rules decide. Never stops a lesson."""
    try:
        import scoring
        return scoring.load_calibration(live_only=True)
    except Exception:  # noqa: BLE001
        return None


def reading_decisions(groups: list[dict], rid: str, models: list[str], allowed: set[str], seats, calib=None,
                      log=None) -> int:
    """Each daily reading's auto-teach decision (autoteach.decide), on the group: "teach" (send it to the database to be
    named automatically), "eligible" (it would have taught itself; kept only in the sealed pending file), "wait" (the
    code the app words) and "auto_decision" (with its numbers). Readings are scored against the child's teacher-confirmed
    Lark samples only, and against every consenting child's print in the school. Returns how many readings."""
    import autoteach
    import voice
    import voiceprints
    readings = [g for g in groups if g.get("kind") == "reading" and g.get("suggested")]
    if not readings:
        return 0
    shown = voice.SETTINGS["shown_model"]
    order = [shown] + [m for m in models if m != shown]
    next_model = order[1] if len(order) > 1 else None
    # every consenting child with ANY sample (review F3): a child with one confirmed 15 s reading is compared too
    every = print_samples(order, allowed, voice.SETTINGS["enrol_min_s"], floor_s=0.0)
    off = autoteach.breaker()["off"]
    for g in readings:
        sid = g["suggested"]
        own: dict[str, list] = {}
        confirmed_s, counts = 0.0, (0, 0)
        for m in order:
            try:
                vp = voiceprints.load(sid, m)
            except (ValueError, OSError):
                # 10 Dec 2026 (engine review): a print sealed with another machine's key (or cut off) raises OSError,
                # which stopped the voices of the whole lesson; unread, the reading has no anchors and waits (no_print)
                vp = None
            smp = vp.samples if vp else []
            anc = autoteach.anchors(smp, exclude_rid=rid)
            own[m] = [np.asarray(x["e"], dtype=np.float64) for x in anc]
            if m == shown:
                confirmed_s = float(sum(float(x.get("s", 0)) for x in anc))
                counts = (len(smp), sum(1 for x in smp if x.get("src") == "auto"))
        others = {m: {c: [np.asarray(x["e"], dtype=np.float64) for x in smp] for c, smp in (every.get(m) or {}).items()
                      if c != sid} for m in order}
        rd = g.get("reading") or {}
        at = rd.get("at") or (0.0, 0.0)
        seat_mic = seats.mic_of(sid, (float(at[0]) + float(at[1])) / 2) if seats is not None else None
        d = autoteach.decide(rd, g.get("vecs") or {}, sid, own, others, shown=shown, threshold=voice.threshold_for(shown),
                             next_model=next_model, confirmed_s=confirmed_s, counts=counts, seat_mic=seat_mic,
                             sounds_like=g.get("sounds_like"), calib=calib, breaker_off=off,
                             check=autoteach.is_check(rid, g["key"]))
        g.update(auto_decision=d, wait=d["why"], eligible=d["eligible"], teach=d["teach"])
    return len(readings)


def same_lesson_shadow(results: list[dict], rest: list[dict], rgroups: list[dict], rturns: list[tuple], rid: str,
                       log=None) -> dict | None:
    """anchors.measure for the report (mics.enrol.same_lesson): how much of this lesson's child speech its own roll
    calls and readings could name. In shadow: it names nothing, and a problem leaves the numbers out."""
    try:
        import anchors
        import voice
        shown = voice.SETTINGS["shown_model"]
        out = anchors.measure(results, rest, rgroups, rturns, shown, voice.threshold_for(shown))
    except Exception as e:  # noqa: BLE001 - a measurement never stops a lesson
        if log:
            log(f"{rid} lark: same-lesson shadow left out: error_{type(e).__name__.lower()}"[:120])
        return None
    if out and log:
        h = out["held_out"]
        log(f"{rid} lark: same-lesson anchors (shadow) of {out['children']} child(ren): would name {out['anchor_s']} s "
            f"of {out['speech_s']} s ({out['new_s']} s new); held out: {h['right_s']} s right, {h['wrong_s']} s wrong, "
            f"{h['unsure_s']} s unsure")
    return out


def mic_first_shadow(results: list[dict], rest: list[dict], lk: "Lark", turns: list[tuple], rturns: list[tuple], seats,
                     tracks: dict, embedders: dict, allowed: set[str], rid: str, log=None,
                     ready: dict | None = None) -> dict | None:
    """micfirst.measure for the report (mics.enrol.mic_first): what naming by the child's own mic first, and by this
    lesson's voices second, does. ready: micfirst.prepare's answer when mic_first_live made it already. A problem
    leaves the numbers out."""
    try:
        import micfirst
        out = micfirst.measure(results, rest, lk.act, turns, rturns, seats, tracks, embedders, lk.teacher_spans, allowed,
                               ready=ready)
    except Exception as e:  # noqa: BLE001 - a measurement never stops a lesson
        if log:
            log(f"{rid} lark: mic-first shadow left out: error_{type(e).__name__.lower()}"[:120])
        return None
    if out and log:
        r, b, h = out["reach"], out["board"], (out.get("shown") or {}).get("held_out") or {}
        m = h.get("mic") or {}
        log(f"{rid} lark: mic first (shadow): {out['turns']['bound']} of {out['turns']['all']} turn(s) bound "
            f"{out['children']['bound']} child(ren), board the same mic in {b['same']} of {b['checked']}; of "
            f"{r['speech_s']} s outside the turns {r['one_s']} s at a mic with one child, {r['choose_s']} s for a voice "
            f"to choose, {r['nobody_s']} s nobody known, {r['low_lead_s']} s no clear mic; held out by mic: "
            f"{m.get('right_s', 0.0)} s right, {m.get('wrong_s', 0.0)} s wrong")
    return out


MIC_FIRST_LIVE_ENV = "HEC_MIC_FIRST_LIVE"   # "1": names children. Unset: the rule is measured only (31 Dec 2026)


def mic_first_on() -> bool:
    """Silent testing (owner's decision list, 31 Dec 2026) until 4 of 5 held-out lessons pass (gold_score.py). The database
    refuses these names too (lesson_monitor__mic_first_live, 20261231170000), so going live needs both."""
    import os
    return os.environ.get(MIC_FIRST_LIVE_ENV, "0").strip().lower() in ("1", "on", "true", "yes")


def mic_first_live(results: list[dict], lk: "Lark", turns: list[tuple], rturns: list[tuple], seats, tracks: dict,
                   embedders: dict, allowed: set[str] | None, klass: set[str] | None, rid: str,
                   log=None) -> tuple[list | None, dict | None, dict | None]:
    """Mic first, naming only while mic_first_on() (live 23 to 31 Dec 2026; owner, 23 Dec: \"do 1 and 2\", after the hand-checked set passed with 133 right and 0 wrong).
    (the clips outside every turn, micfirst.prepare's answer, the report's counts or None).

    The clips outside every tap and roll-call / reading part are prepared exactly as micfirst_probe.py prepared them
    for the hand-checked set, and the clips micfirst.live_names names get r["mf"] = the child, except: a clip the adult
    voice veto took for the teacher or the assistant (r["adult"]), a clip the stored voiceprints name as ANOTHER child
    (two rules disagreeing: unsure rather than wrong), and a child without voiceprint consent or not in the class.
    Counts only in what is returned (never a child). Never stops a lesson: a problem names nothing and says so."""
    log = log or pc.log
    try:
        import micfirst
        spans = [(float(t[1]), float(t[2])) for t in list(turns or []) + list(rturns or [])]
        outside = [r for r in results if not any(a <= (float(r["a"]) + float(r["e"])) / 2.0 < b for a, b in spans)]
        ready = micfirst.prepare(results, outside, lk.act, turns, rturns, seats, tracks, embedders, lk.teacher_spans,
                                 allowed)
    except Exception as e:  # noqa: BLE001 - the lesson goes on with no mic-first names
        log(f"{rid} lark: mic first left out: error_{type(e).__name__.lower()}"[:120])
        return None, None, None
    if ready is None:
        return outside, None, None
    if not mic_first_on():
        return outside, ready, {"on": False}
    info = {"on": True, "voice_model": micfirst.LIVE_MODEL, "clips": 0, "seconds": 0.0, "children": 0,
            "adult_s": 0.0, "disagree_s": 0.0, "not_in_class_s": 0.0}
    try:
        names = micfirst.live_names(results, seats, ready)
    except Exception as e:  # noqa: BLE001
        log(f"{rid} lark: mic first names left out: error_{type(e).__name__.lower()}"[:120])
        return outside, ready, dict(info, error=f"error_{type(e).__name__.lower()}"[:40])
    kids: set[str] = set()
    for i, who in sorted(names.items()):
        r = results[i]
        d = max(0.0, float(r["e"]) - float(r["a"]))
        if r.get("adult"):
            info["adult_s"] += d
        elif r.get("named") and r["named"] != who:
            info["disagree_s"] += d
        elif (allowed is not None and who not in allowed) or (klass is not None and who not in klass):
            info["not_in_class_s"] += d
        else:
            r["mf"] = who
            info["clips"] += 1
            info["seconds"] += d
            kids.add(who)
    info["children"] = len(kids)
    for k in ("seconds", "adult_s", "disagree_s", "not_in_class_s"):
        info[k] = round(info[k], 1)
    if info["clips"] == 0:
        info["why_none"] = micfirst.why_none_code(ready, None, len(turns or []), on=True)
    log(f"{rid} lark: mic first names {info['clips']} clip(s), {info['seconds']} s, of {info['children']} child(ren)"
        + (f" ({info['why_none']})" if info.get("why_none") else "")
        + (f"; left unnamed: adult {info['adult_s']} s, prints disagree {info['disagree_s']} s" if info["adult_s"]
           or info["disagree_s"] else ""))
    return outside, ready, info


def mic_first_groups(rest: list[dict], start: int, shown: str | None = None) -> list[dict]:
    """One voice group per child for the clips mic_first_live named (rest[start:], each with r["mf"]), kind
    'mic_first', suggested as that child, in the shape make_groups gives (keys M1, M2 ...: merge_groups numbers them
    with the others). The database names them (nightly.auto_name_mic_first); they never teach a voiceprint by
    themselves. A group's voice is the weighted mean of its clips that have one (a short clip may have none)."""
    import voice
    shown = shown or voice.SETTINGS["shown_model"]
    by: dict[str, list[int]] = {}
    for i in range(start, len(rest)):
        if rest[i].get("mf"):
            by.setdefault(rest[i]["mf"], []).append(i)
    out = []
    for n, (sid, idx) in enumerate(sorted(by.items(), key=lambda kv: float(rest[kv[1][0]]["a"])), start=1):
        w = {i: max(0.0, float(rest[i]["e"]) - float(rest[i]["a"])) for i in idx}
        voiced = [i for i in idx if rest[i].get("vecs")]
        models = set.intersection(*[set(rest[i]["vecs"]) for i in voiced]) if voiced else set()
        vecs = {m: voice.unit(np.sum([np.asarray(rest[i]["vecs"][m], dtype=np.float64) * w[i] for i in voiced], axis=0))
                for m in sorted(models)}
        key = f"M{n}"
        for i in idx:
            rest[i]["group"] = key
        mics = [rest[i]["mics"][0] for i in idx if rest[i].get("mics")]
        out.append({"key": key, "segments": idx, "lines": [], "seconds": round(sum(w.values()), 1),
                    "vec": vecs.get(shown), "vecs": vecs, "suggested": sid, "score": None, "blind": False,
                    "guesses": {}, "mic": attribute.most_common(mics) if mics else None, "seated": [],
                    "seated_by": None, "kind": "mic_first", "teach": False})
    return out


def roll_call_decisions(groups: list[dict], rid: str, allowed: set[str], seats, log=None) -> int:
    """Each voice roll call's decision (autoteach.decide_roll_call; owner, 10 Dec 2026: a clean roll call teaches the
    child's voice at once), on the group as reading_decisions leaves a reading's: "teach", "eligible", "wait" and
    "auto_decision". The child is known by the tap and the mic; the child's own Lark samples from other lessons, every
    consenting child's print and the other roll calls of this lesson can only make it wait. Returns how many."""
    import autoteach
    import voice
    import voiceprints
    calls = [g for g in groups if g.get("kind") == "roll_call" and g.get("suggested")]
    if not calls:
        return 0
    shown = voice.SETTINGS["shown_model"]
    every = print_samples([shown], allowed, voice.SETTINGS["enrol_min_s"], floor_s=0.0).get(shown) or {}
    others = {c: [np.asarray(x["e"], dtype=np.float64) for x in smp] for c, smp in every.items()}
    peers = {g["suggested"]: (g.get("vecs") or {}).get(shown) for g in calls}
    off = autoteach.breaker()["off"]
    thr = voice.threshold_for(shown)
    for g in calls:
        sid = g["suggested"]
        try:
            vp = voiceprints.load(sid, shown)
        except (ValueError, OSError):
            # 10 Dec 2026 (engine review): the child's own print cannot be read (another machine's key, a cut-off
            # file). An OSError stopped the voices of the whole lesson; read as "no print" it could teach, and the
            # samples could not be added to that file anyway. It waits for the teacher, with no decision.
            g.update(auto_decision=None, wait=None, eligible=False, teach=False)
            continue
        mine = [x for x in (vp.samples if vp else []) if voiceprints.channel(x) == "lark" and x.get("rid") != rid]
        spans = g.get("spans") or []
        at = (float(spans[0][0]) + float(spans[0][1])) / 2 if spans else 0.0
        seat_mic = seats.mic_of(sid, at) if seats is not None else None
        d = autoteach.decide_roll_call(
            g, sid, [np.asarray(x["e"], dtype=np.float64) for x in mine], {c: v for c, v in others.items() if c != sid},
            {c: v for c, v in peers.items() if c != sid}, shown=shown, threshold=thr,
            own_s=float(sum(float(x.get("s", 0)) for x in mine)), seat_mic=seat_mic, breaker_off=off)
        g.update(auto_decision=d, wait=d["why"], eligible=d["eligible"], teach=d["teach"])
    return len(calls)


def engine_file() -> Path:
    return pc.sub("state") / "lark_engine.json"


def note_engine(rid: str, enrol_keys: list[str], session_date: str | None = None, lk: "Lark | None" = None) -> None:
    """Which recordings this engine made, so voice_admin.py accuracy --engine lark scores them apart from the old
    engine and leaves enrolment groups (suggested by a tap, not by a voice) out; and, for Admin > Voices' health
    part, each lesson's date, mic tracks, alignment residuals and timings. Ids, dates and numbers only."""
    import json
    from datetime import datetime, timezone
    p = engine_file()
    d = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    e = {"engine": ENGINE, "enrol": enrol_keys, "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    if session_date:
        e["date"] = session_date
    if lk is not None:
        e["tracks"] = list(lk.tracks)
        e["residual_ms"] = {k: v.get("residual_ms") for k, v in (lk.alignment.get("tracks") or {}).items()}
        e["rejected"] = dict(lk.alignment.get("rejected") or {})
        e["timing_s"] = dict(lk.timing)
    d[rid] = e
    pc.out(p).write_text(json.dumps(d, separators=(",", ":")), encoding="utf-8")


def keep_segments(rid: str, session_date: str | None, results: list[dict], tags: dict | None = None) -> None:
    """Per segment, until the teacher answers its group: its group, length, mic lead, tier and every model's guess
    (ids and scores, no embedding), sealed like the pending voice groups and deleted with them after 30 days. The
    answers then score every model SEGMENT by segment (voice_admin.py accuracy: precision by duration)."""
    import voiceprints
    segs = []
    for r in results:
        if not r.get("group"):
            continue
        sg = {"g": r.get("group"), "s": round(r["e"] - r["a"], 2), "lead": r.get("lead_db"), "tier": r.get("tier"),
              "named": r.get("named"), "guess": r.get("guesses") or {}}
        # 1 Dec 2026 (D9, D11): every roster child's raw score and AS-norm z, the seat, and the segment's embeddings
        # (sealed, 30 days like the pending groups) so the engine's variants can be scored again offline
        if r.get("scores"):
            sg["scores"] = r["scores"]
        if r.get("z"):
            sg["z"] = r["z"]
        seats = attribute.calibration_seats(r)   # the same seat set a live calibration decides with (review F1)
        if seats:
            sg["seated"] = seats
        if r.get("vecs"):
            sg["es"] = {m: [round(float(x), 4) for x in v] for m, v in r["vecs"].items()}
        segs.append(sg)
    doc = {"rid": rid, "session_date": session_date or "1970-01-01", "segs": segs}
    for k, v in (tags or {}).items():   # "cal": the calibration's version and mode, "norm": AS-norm's state
        if v:
            doc[k] = v
    voiceprints._write(pc.out(voiceprints.pending_dir() / f"{rid}.segs.vp"), doc)


def segment_calibration(rid: str, answers: list[dict], blind_keys: set[str] | None = None) -> int:
    """The teacher's answers, segment by segment: one row per (segment, model) into seg_calibration.jsonl next to
    calibration.jsonl. A segment's truth is its group's answer. The guesses were made at lesson time, from voiceprints
    that held only EARLIER lessons, so every row is a held-out lesson for the model that guessed it."""
    import json

    import voiceprints
    path = voiceprints.pending_dir() / f"{rid}.segs.vp"
    if not path.exists():
        return 0
    d = voiceprints._read(path)
    by_g = {a["group_key"]: a for a in answers}
    n = 0
    with pc.out(voiceprints.vp_dir() / "seg_calibration.jsonl").open("a", encoding="utf-8") as f:
        for i, sg in enumerate(d.get("segs") or []):
            a = by_g.get(sg.get("g"))
            if not a:
                continue
            for model, gs in (sg.get("guess") or {}).items():
                row = {"rid": rid, "g": sg["g"], "i": i, "model": model, "answer": a.get("answer"),
                       "student": a.get("student_id"), "best": gs.get("best"), "score": gs.get("score"),
                       "second": gs.get("second"), "sec": sg.get("s"), "tier": sg.get("tier"),
                       "named": sg.get("named"), "blind": sg.get("g") in (blind_keys or set())}
                # 1 Dec 2026: what calibration and the evaluation need (D9-D11): the lead, the seat, every roster
                # child's raw score and z (target and non-target trials), the lesson's date
                for k, v in (("lead", sg.get("lead")), ("seated", sg.get("seated")),
                             ("scores", (sg.get("scores") or {}).get(model)), ("z", (sg.get("z") or {}).get(model)),
                             ("p", gs.get("p")), ("date", d.get("session_date")), ("cal", d.get("cal")),
                             ("norm", d.get("norm"))):
                    if v is not None:
                        row[k] = v
                f.write(json.dumps(row, separators=(",", ":")) + "\n")
                n += 1
    return n


def read_segment_calibration() -> list[dict]:
    """The last row per (recording, segment, model): a changed answer replaces the earlier one."""
    import json

    import voiceprints
    p = voiceprints.vp_dir() / "seg_calibration.jsonl"
    if not p.exists():
        return []
    last = {}
    for x in p.read_text(encoding="utf-8").splitlines():
        if x.strip():
            r = json.loads(x)
            last[(r.get("rid"), r.get("i"), r.get("model"))] = r
    return list(last.values())


def duplication(lines: list[dict]) -> float:
    """Share of transcript seconds that overlap another line: one utterance heard on four mics must be ONE line (the
    composite takes one source at a time), so this should stay near 0."""
    tot = sum(max(0.0, ln["e"] - ln["t"]) for ln in lines)
    if not tot:
        return 0.0
    ov = 0.0
    srt = sorted(lines, key=lambda ln: ln["t"])
    for i, ln in enumerate(srt[1:], start=1):
        prev_end = max(x["e"] for x in srt[:i])
        ov += max(0.0, min(ln["e"], prev_end) - ln["t"])
    return round(ov / tot, 4)


DEVICE_FILE = "lark_devices.json"


def device_check(api, rid: str) -> list[dict]:
    """The transmitter's own identity (lark-import's source.device: serial or name from the file's metadata), compared
    with the sticker number it was seen under before on this machine: [{"mic", "seen_as"}] for each that changed.
    Remembers the numbers seen now (device strings only, no child)."""
    import json
    from supa import ApiError
    try:
        rows = api.select("class_recording_tracks", {"recording_id": f"eq.{rid}", "track": f"in.({','.join(MICS)})",
                                                     "select": "*"}) or []
    except ApiError:
        return []
    p = pc.sub("state") / DEVICE_FILE
    seen = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    out = []
    for r in rows:
        dev = ((r.get("source") or {}) if isinstance(r.get("source"), dict) else {}).get("device")
        if not dev or r.get("track") not in MICS:
            continue
        before = seen.get(dev)
        if before and before != r["track"]:
            out.append({"mic": r["track"], "seen_as": before})
        seen[dev] = r["track"]
    pc.out(p).write_text(json.dumps(seen, separators=(",", ":")), encoding="utf-8")
    return out


def engine_marks() -> dict:
    import json
    p = engine_file()
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def read_marks(api, row: dict, window) -> list[dict]:
    """The speaking board's taps in lesson seconds (as nightly.run_voice reads them); [] when none or unreadable."""
    from supa import ApiError
    q = {"session_id": f"eq.{row.get('session_id')}", "recording_id": f"eq.{row['recording_id']}", "order": "at.asc"}
    # "part": the voice roll call's roll_call_part (rollcall.py, 20261130210000) and the daily reading's script_id
    # (20261201170000); a database without a column refuses the select, and the marks are read with what it has
    marks = None
    for cols in ("kind,student_ids,offset_ms,roll_call_part,script_id", "kind,student_ids,offset_ms,roll_call_part",
                 "kind,student_ids,offset_ms"):
        try:
            marks = api.select("lesson_speaker_marks", dict(q, select=cols)) or []
            break
        except ApiError:
            continue
    if marks is None:
        return []
    return [{"kind": m["kind"], "student_ids": m.get("student_ids") or [], "t_s": m["offset_ms"] / 1000.0 - window[0],
             "part": m.get("roll_call_part"), "script_id": m.get("script_id")}
            for m in marks if m.get("offset_ms") is not None]


def merge_groups(groups: list[dict], rest: list[dict], egroups: list[dict]) -> list[dict]:
    """Enrolment groups and voice groups in one list, numbered G1, G2, ... in the order first heard; each segment's
    "group" follows its group's new key."""
    def first(g):
        return g["spans"][0][0] if g.get("enrol") else min(rest[i]["a"] for i in g["segments"])
    # not cut here: make_groups already kept the longest within what the enrolment groups left of max_groups
    # (a cut by order here would drop the lesson's last groups, whatever their length)
    allg = sorted(groups + egroups, key=first)
    for n, g in enumerate(allg, start=1):
        old, g["key"] = g["key"], f"G{n}"
        for i in g["segments"]:
            if rest[i].get("group") == old:
                rest[i]["group"] = g["key"]
    return allg


def strip_mics(body: dict) -> None:
    """The database has no mics part yet (20261128180000 not pasted): save without it, as before 1491c3d5."""
    body.pop("mics", None)
    for ln in body.get("lines", []):
        ln.pop("src", None)
