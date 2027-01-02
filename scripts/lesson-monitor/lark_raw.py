"""Lark transmitters' files sent whole: the server makes the mic track (owner, 5 Dec 2026: "upload everything
immediately to cloud, r3 or oracle then do the checks remotely"; chose "Raw whole files to cloud").

The laptop now uploads each transmitter's WAVs as they are into R2 (bucket lark-raw, path {recording}/{tx}/{n}-{name})
and records one lark_raw_uploads row per lesson and transmitter, with the files' layout on the transmitter's timeline
(worked out on the laptop exactly as before: src/lib/recorder/larkRaw.ts rawLayout). The teacher may leave as soon as
the files are up. Between lessons, nightly --watch takes each uploaded row (lark_raw_claim: a second run finds nothing),
and for it:
  1. makes the 4-minute 16 kHz 16-bit FLAC parts from RANGED reads of the raw files (about 46 MB of a 32-bit float
     48 kHz file per part; nothing is written to disk, nothing whole is held in memory);
  2. adds them through the SAME recorder_lark_begin / _chunk / _confirm / _finish as the laptop did, signed in as the
     monitor's admin, so every server check stays as it was (consent, the lesson's length, sizes, read-back SHA-256);
  3. lark_raw_done, then deletes the raw files (the mic track is the record from now on).
A failure the server refuses (consent, length, "someone else is adding it") is final and said on the row; a dropped
line or a 5xx puts the row back for the next look.

"Too soon after the lesson" is a wait, never a failure (Venus, 10 Dec 2026). recorder_lark_chunk takes a part that ends
at t on the recording's timeline only 10 minutes (late_after) after that moment, so a mic part is never proof that a
lesson ran. The students' mic is in storage a minute after class and its last part ends with the recording, so it
was refused, read as final like any HTTP 400, and all three of the lesson's mics stayed failed and half made. Now
lark_raw_claim does not hand a row out before its last part may be added (migration 20261210210000), and a "too
soon" that still comes back puts the row back in line; the next look carries on from the parts already added.

Logs carry ids, counts and codes only.
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import time
from fractions import Fraction

import numpy as np

BUCKET = "lark-raw"
AUDIO_BUCKET = "class-recorder-audio"
OUT_RATE = 16000
CHUNK_MS = 240000
CHUNK_FRAMES = OUT_RATE // 1000 * CHUNK_MS
PAD_OUT = 256          # output samples read either side of a part, so the resampling filter has its context
MAX_ROWS = 4           # tracks made per look; lessons first, the next look takes the rest
LOOK_ROWS = 24         # rows read per look: a row the server does not hand out yet (too soon) or a failing row must not hold the line
MAX_TRIES = 3          # set a failing upload aside after 3 tries so later uploads run
NO_ANSWER_WAITS_S = (60, 300, 900, 1800)  # a file store or database that does not answer: when this row is tried again
_LATER: dict[str, tuple[int, float]] = {}  # row id -> (looks without an answer, not before this time.monotonic())


# ---------------------------------------------------------------- the queue
def waiting(api, limit: int = LOOK_ROWS) -> list[dict]:
    """Rows whose files are all up (or a claim that went stale), oldest first. Admin reads every row (RLS). More than
    one look makes (run stops at MAX_ROWS): lark_raw_claim answers False for a row whose time has not come."""
    return api.select("lark_raw_uploads", {
        "state": "in.(uploaded,processing)", "select": "id,recording_id,transmitter,duration_ms,source,layout,state,tries,updated_at",
        "order": "uploaded_at.asc.nullslast", "limit": str(limit)})


def in_progress(api, recording_id: str) -> bool:
    """A transmitter of this lesson is being sent whole or made into a track: the lesson waits for it. An upload
    untouched for 6 hours is given up on (the laptop went away). False on any error (never stops a lesson)."""
    try:
        rows = api.select("lark_raw_uploads", {"recording_id": f"eq.{recording_id}",
                                               "state": "in.(uploading,uploaded,processing)", "select": "transmitter,state,updated_at"})
    except Exception:  # noqa: BLE001 - no table yet, a dropped line
        return False
    # A transmitter whose mic track exists (sent the old way, in parts) is not waited for here: SKY 1, 5 Dec 2026,
    # began whole, then went back to its parts; the old import has its own wait.
    try:
        tracks = {t.get("track") for t in api.select("class_recording_tracks", {
            "recording_id": f"eq.{recording_id}", "select": "track"}) or [] if isinstance(t, dict)}
    except Exception:  # noqa: BLE001
        tracks = set()
    rows = [r for r in rows or [] if f"mic{r.get('transmitter')}" not in tracks]
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    for r in rows or []:
        if r.get("state") in ("uploaded", "processing"):
            return True
        if r.get("state") != "uploading":
            continue
        try:
            at = datetime.fromisoformat(str(r.get("updated_at")).replace("Z", "+00:00"))
        except ValueError:
            return True
        if now - at < timedelta(hours=6):
            return True
    return False


# ---------------------------------------------------------------- reading the raw files
class RawReader:
    """Byte ranges of the raw files, through the hec-files Worker as the signed-in admin (5-minute links, asked again
    when one expires)."""

    def __init__(self, api, bucket: str = BUCKET):
        self.api = api
        self.bucket = bucket
        self.links: dict[str, str] = {}

    def _link(self, path: str, fresh: bool = False) -> str:
        if fresh or path not in self.links:
            from supa import ApiError, _message, files_worker
            st, raw = self.api._retry(lambda: self.api.s._http(
                "POST", f"{files_worker()}/v1/sign", self.api._h({"Content-Type": "application/json"}),
                json.dumps({"op": "read", "bucket": self.bucket, "paths": [path]}).encode()))
            if st // 100 != 2:
                raise ApiError(st, _message(raw))
            url = (json.loads(raw).get("urls") or {}).get(path)
            if not url:
                raise ApiError(403, "no read link for a raw Lark file")
            self.links[path] = url
        return self.links[path]

    def read(self, path: str, start: int, end: int) -> bytes:
        """Bytes [start, end) of the file."""
        from supa import ApiError, _message
        if end <= start:
            return b""
        for attempt in range(2):
            url = self._link(path, fresh=attempt > 0)
            st, raw = self.api._retry(lambda: self.api.s._http("GET", url, {"Range": f"bytes={start}-{end - 1}"}, None, timeout=300))
            if st in (200, 206):
                if st == 200:
                    raw = raw[start:end]
                if len(raw) != end - start:
                    raise ApiError(0, "network: short read of a raw Lark file")
                return raw
            if st == 403 and attempt == 0:
                continue
            raise ApiError(st, _message(raw))
        raise ApiError(403, "link refused")


def decode(raw: bytes, f: dict) -> np.ndarray:
    """Interleaved frames to mono float32 (-1..1), as the laptop's decodeFrames: sum of channels / channels."""
    ch, bps = int(f["channels"]), int(f["bytesPerSample"])
    n = len(raw) // (bps * ch)
    raw = raw[: n * bps * ch]
    if f["isFloat"]:
        x = np.frombuffer(raw, dtype="<f4" if bps == 4 else "<f8").astype(np.float64)
    elif bps == 2:
        x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768
    elif bps == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        v = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
        v = np.where(v >= 1 << 23, v - (1 << 24), v)
        x = v.astype(np.float64) / 8388608
    else:
        x = np.frombuffer(raw, dtype="<i4").astype(np.float64) / 2147483648
    x = x.reshape(n, ch).sum(axis=1) / (ch if ch > 1 else 1)
    x[~np.isfinite(x)] = 0
    return x.astype(np.float32)


def read_timeline(layout: dict, a: int, b: int, reader) -> np.ndarray:
    """Source frames [a, b) of the transmitter's timeline as mono floats; zeros where no file covers it."""
    out = np.zeros(max(0, b - a), dtype=np.float32)
    for f in layout["files"]:
        off, frames, align = int(f["offsetFrames"]), int(f["frames"]), int(f["blockAlign"])
        s, e = max(a, off), min(b, off + frames)
        if e <= s:
            continue
        start = int(f["dataOffset"]) + (s - off) * align
        out[s - a:e - a] = decode(reader.read(f["path"], start, start + (e - s) * align), f)
    return out


def part_audio(layout: dict, o0: int, o1: int, reader) -> np.ndarray:
    """Output frames [o0, o1) at 16 kHz."""
    sr = int(layout["sampleRate"])
    if sr == OUT_RATE:
        return read_timeline(layout, o0, o1, reader)
    from scipy.signal import resample_poly
    r = Fraction(OUT_RATE, sr)
    up, down = r.numerator, r.denominator
    pad = up * math.ceil(PAD_OUT / up)
    first = o0 - pad                       # o0 is a multiple of 3 840 000, so of `up`: the source start is whole
    s0 = first * down // up
    s1 = math.ceil((o1 + pad) * down / up)
    src = np.zeros(s1 - s0, dtype=np.float32)
    lo = max(0, s0)
    if s1 > lo:
        src[lo - s0:] = read_timeline(layout, lo, s1, reader)
    y = resample_poly(src.astype(np.float64), up, down)
    return y[pad:pad + (o1 - o0)].astype(np.float32)


def flac16(x: np.ndarray) -> bytes:
    import soundfile as sf
    pcm = np.round(np.clip(x, -1.0, 1.0) * 32767).astype(np.int16)
    buf = io.BytesIO()
    sf.write(buf, pcm, OUT_RATE, format="FLAC", subtype="PCM_16")
    return buf.getvalue()


def spans(out_frames: int) -> list[tuple[int, int, int]]:
    """(seq, start, end) in 16 kHz frames: 4-minute parts, as the laptop's chunkPlan."""
    return [(i, s, min(out_frames, s + CHUNK_FRAMES)) for i, s in enumerate(range(0, out_frames, CHUNK_FRAMES))]


# ---------------------------------------------------------------- one row
class Final(Exception):
    """The server refused for good: said on the row, not tried again."""


FINAL_WORDS = ("only a teacher", "switched off", "consent", "deletion", "deleted", "not this lesson", "not the whole lesson",
               "someone else", "other files", "different audio", "already added", "complete recording", "describe the")
# A refusal that passes by itself: the part may be added a few minutes later (recorder_lark_chunk's own words).
WAIT_WORDS = ("too soon after the lesson",)


def _is_wait(e: Exception) -> bool:
    m = str(e).lower()
    return any(w in m for w in WAIT_WORDS)


def _no_answer(e: Exception) -> bool:
    """The network, the file store or the database did not answer: it says nothing about the files, so it is not one of
    their MAX_TRIES (2 Jan 2027: a three-minute outage set good uploads aside). A file that reads short did answer: that
    one is about the file. lark_raw_expire_stuck still ends a row 24 hours after its upload."""
    from supa import ApiError, Unreachable, not_answered
    return isinstance(e, Unreachable) or isinstance(e, ApiError) and not_answered(e.status) and "short read" not in str(e)


def _final(e: Exception) -> bool:
    if _is_wait(e):
        return False
    m = str(e).lower()
    return any(w in m for w in FINAL_WORDS) or getattr(e, "status", 0) in (400, 401, 403, 404) and "network" not in m


def make_track(api, row: dict, reader=None, log=print, stopped=lambda: False) -> dict:
    """The FLAC parts of one transmitter, added through recorder_lark_*. Returns {chunks, audio_ms}."""
    reader = reader or RawReader(api)
    rid, tx, layout = row["recording_id"], int(row["transmitter"]), row["layout"]
    try:
        begun = api.rpc("recorder_lark_begin", {"p_recording": rid, "p_transmitter": tx,
                                                "p_duration_ms": int(row["duration_ms"]), "p_source": row["source"]})
    except Exception as e:  # noqa: BLE001
        if "already added" in str(e).lower():
            return {"chunks": 0, "audio_ms": 0, "already": True}
        raise
    prior = {int(c["seq"]): c for c in (begun or {}).get("chunks") or []}
    parts = spans(int(layout["outFrames"]))
    for seq, o0, o1 in parts:
        if stopped():
            raise InterruptedError("stopped")
        if prior.get(seq, {}).get("confirmed"):
            continue
        data = flac16(part_audio(layout, o0, o1, reader))
        sha = hashlib.sha256(data).hexdigest()
        reg = api.rpc("recorder_lark_chunk", {
            "p_recording": rid, "p_transmitter": tx, "p_seq": seq, "p_byte_size": len(data), "p_sha256": sha,
            "p_t_start_ms": o0 // (OUT_RATE // 1000), "p_t_end_ms": o1 // (OUT_RATE // 1000)})
        if reg.get("confirmed"):
            continue
        api.upload(reg["storage_path"], data, "audio/flac")
        back = api._download_r2(reg["storage_path"], AUDIO_BUCKET)
        api.rpc("recorder_lark_confirm", {"p_chunk": reg["chunk_id"], "p_readback_sha256": hashlib.sha256(back).hexdigest()})
    fin = api.rpc("recorder_lark_finish", {"p_recording": rid, "p_transmitter": tx})
    log(f"{rid} lark raw: mic{tx} made, {len(parts)} part(s)")
    return fin or {}


def delete_raw(api, row: dict, log=print) -> int:
    """Delete the raw files once the mic track is complete. Returns how many went."""
    from supa import files_worker
    n = 0
    for f in (row.get("layout") or {}).get("files") or []:
        st, _ = api._retry(lambda: api.s._http(
            "POST", f"{files_worker()}/v1/sign", api._h({"Content-Type": "application/json"}),
            json.dumps({"op": "delete", "bucket": BUCKET, "path": f["path"]}).encode()))
        n += 1 if st // 100 == 2 else 0
    if n < len((row.get("layout") or {}).get("files") or []):
        log(f"{row['recording_id']} lark raw: mic{row['transmitter']} {n} raw file(s) deleted, some kept (deleted with the bucket's clean-up)")
    return n


def run(api, log=print, stopped=lambda: False, rows: list[dict] | None = None, reader=None, clock=time.monotonic) -> int:
    """Take the waiting rows in turn until MAX_ROWS tracks are made (up to LOOK_ROWS claims per pass so failing uploads
    never block a good upload behind them; a failing upload is set aside after MAX_TRIES tries). Returns tracks made."""
    made = taken = 0
    for row in rows if rows is not None else waiting(api):
        if stopped() or made >= MAX_ROWS or taken >= LOOK_ROWS:
            break
        if row["id"] in _LATER and clock() < _LATER[row["id"]][1]:
            continue
        try:
            if not api.rpc("lark_raw_claim", {"p_id": row["id"]}):
                continue
        except Exception as e:  # noqa: BLE001
            log(f"lark raw: claim failed error_{type(e).__name__.lower()}")
            continue
        taken += 1
        try:
            make_track(api, row, reader, log, stopped)
        except InterruptedError:
            api.rpc("lark_raw_done", {"p_id": row["id"], "p_error": "stopped", "p_requeue": True})
            break
        except Exception as e:  # noqa: BLE001
            if _no_answer(e):
                n = _LATER.get(row["id"], (0, 0.0))[0] + 1
                _LATER[row["id"]] = (n, clock() + NO_ANSWER_WAITS_S[min(n, len(NO_ANSWER_WAITS_S)) - 1])
                log(f"{row['recording_id']} lark raw: mic{row['transmitter']} no answer ({getattr(e, 'status', 0)}), "
                    f"waits {NO_ANSWER_WAITS_S[min(n, len(NO_ANSWER_WAITS_S)) - 1]} s, not counted as a try")
                try:  # 'stopped' puts the row back without counting a try (20261231111000)
                    api.rpc("lark_raw_done", {"p_id": row["id"], "p_error": "stopped", "p_requeue": True})
                except Exception:  # noqa: BLE001
                    pass  # the claim goes stale after 2 hours and is taken again
                continue
            _LATER.pop(row["id"], None)
            wait = _is_wait(e)
            tries = int(row.get("tries") or 0) + (0 if wait else 1)
            row["tries"] = tries
            set_aside = (not wait) and (_final(e) or tries >= MAX_TRIES)
            log(f"{row['recording_id']} lark raw: mic{row['transmitter']} "
                f"{'set aside' if set_aside else 'will retry'} (try {tries}/{MAX_TRIES}) "
                f"error_{type(e).__name__.lower()}")
            try:
                api.rpc("lark_raw_done", {"p_id": row["id"], "p_error": str(e)[:500], "p_requeue": not set_aside})
            except Exception:  # noqa: BLE001
                pass  # the claim goes stale after 2 hours and is taken again
            continue
        api.rpc("lark_raw_done", {"p_id": row["id"], "p_error": None, "p_requeue": False})
        _LATER.pop(row["id"], None)
        delete_raw(api, row, log)
        made += 1
    return made
