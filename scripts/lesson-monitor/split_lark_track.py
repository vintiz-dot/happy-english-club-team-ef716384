"""Move the end of one lesson's Lark mic track to the next lesson (owner, 7 Dec 2026: "yes").

On 7 Dec transmitter 4 recorded Venus and then Mars without being emptied in between, and all of it became Venus's
mic4 track. This moves the part from --at-ms on (where the Mars files begin) to the other lesson, then cuts the
first lesson's track there. Both steps use the server's own checks; nothing is overwritten:

  1. the part after the cut is added to --to as an ordinary mic import, signed in as the job account (admin):
     recorder_lark_begin / _chunk / _confirm / _finish, 4-minute 16 kHz FLAC parts made from the track's own parts
     (each downloaded part is checked against its SHA-256 first). Its file list is the files from --at-ms on.
  2. only once that track is complete: recorder_lark_cut (20261208090000) ends the first track at --at-ms, and the
     new last part (the audio before the cut) is uploaded, read back and confirmed; recorder_lark_finish checks the
     whole timeline again.
Run it again after any failure: each step carries on where it stopped. Audio is held in memory only, except the
new last part, kept in --work-dir (the VM's tmpfs) between the cut and its upload, and deleted after.

On the VM, with the service stopped (refresh tokens are single-use, so the two must not run at once):
  sudo bash $S split-lark a464a8c6-c772-4317-8b35-3dc5adafb8df mic4 4711740 a55969b6-7f80-4a24-84c8-b144cfb376be
Logs carry ids, counts and codes only.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import os
import sys

import numpy as np

import lark_raw

CHUNK_MS = 240000
PER_MS = 16  # 16 kHz


class Parts:
    """The source track's parts, decoded on demand (checked against size and SHA-256), as one 16 kHz timeline."""

    def __init__(self, api, chunks: list[dict]):
        self.api = api
        self.chunks = sorted(chunks, key=lambda c: int(c["seq"]))
        self.cache: dict[int, np.ndarray] = {}

    def _part(self, c: dict) -> np.ndarray:
        seq = int(c["seq"])
        if seq not in self.cache:
            import soundfile as sf
            raw = self.api.download(c["storage_path"])
            if len(raw) != int(c["byte_size"]) or hashlib.sha256(raw).hexdigest() != c["sha256"]:
                raise RuntimeError(f"part {seq} of the source track does not match its SHA-256")
            x, rate = sf.read(io.BytesIO(raw), dtype="float32")
            if rate != lark_raw.OUT_RATE:
                raise RuntimeError(f"part {seq} is {rate} Hz, not {lark_raw.OUT_RATE}")
            self.cache = {k: v for k, v in self.cache.items() if k >= seq - 1}  # keep memory small
            self.cache[seq] = x if x.ndim == 1 else x.mean(axis=1)
        return self.cache[seq]

    def audio(self, a_ms: int, b_ms: int) -> np.ndarray:
        """Samples [a_ms, b_ms) of the source timeline."""
        out = np.zeros((b_ms - a_ms) * PER_MS, dtype=np.float32)
        for c in self.chunks:
            s, e = max(a_ms, int(c["t_start_ms"])), min(b_ms, int(c["t_end_ms"]))
            if e <= s:
                continue
            x = self._part(c)
            i0 = (s - int(c["t_start_ms"])) * PER_MS
            seg = x[i0:i0 + (e - s) * PER_MS]
            out[(s - a_ms) * PER_MS:(s - a_ms) * PER_MS + len(seg)] = seg
        return out


def moved_source(source: dict, at_ms: int, total_ms: int) -> dict:
    """The source description for the moved part: the files from at_ms on, their offsets from the cut."""
    files = [f for f in source.get("files") or [] if int(f.get("offset_ms") or 0) >= at_ms]
    if not files or int(files[0]["offset_ms"]) != at_ms:
        raise SystemExit("--at-ms must be where one of the track's files begins")
    out = dict(source)
    out["files"] = [{**f, "offset_ms": int(f["offset_ms"]) - at_ms} for f in files]
    out["duration_ms"] = total_ms - at_ms
    return out


def send(api, reg: dict, data: bytes) -> None:
    """Upload one registered part, read it back, confirm it."""
    if not reg.get("confirmed"):
        api.upload(reg["storage_path"], data, "audio/flac")
        back = api._download_r2(reg["storage_path"], lark_raw.AUDIO_BUCKET)
        api.rpc("recorder_lark_confirm", {"p_chunk": reg["chunk_id"], "p_readback_sha256": hashlib.sha256(back).hexdigest()})


def move_part(api, parts: Parts, src_track: dict, at_ms: int, to_rec: str, tx: int, log=print) -> None:
    total = int(src_track["expected_ms"])
    source = moved_source(src_track["source"], at_ms, total)
    dur = total - at_ms
    try:
        begun = api.rpc("recorder_lark_begin", {"p_recording": to_rec, "p_transmitter": tx, "p_duration_ms": dur, "p_source": source})
    except Exception as e:  # noqa: BLE001
        if "already added" in str(e).lower():
            log(f"{to_rec} mic{tx}: already complete")
            return
        raise
    prior = {int(c["seq"]): c for c in (begun or {}).get("chunks") or []}
    spans = lark_raw.spans(dur * PER_MS)
    for seq, o0, o1 in spans:
        if prior.get(seq, {}).get("confirmed"):
            continue
        a, b = o0 // PER_MS, o1 // PER_MS
        data = lark_raw.flac16(parts.audio(at_ms + a, at_ms + b))
        reg = api.rpc("recorder_lark_chunk", {
            "p_recording": to_rec, "p_transmitter": tx, "p_seq": seq, "p_byte_size": len(data),
            "p_sha256": hashlib.sha256(data).hexdigest(), "p_t_start_ms": a, "p_t_end_ms": b})
        send(api, reg, data)
    api.rpc("recorder_lark_finish", {"p_recording": to_rec, "p_transmitter": tx})
    log(f"{to_rec} mic{tx}: added, {len(spans)} part(s), {dur} ms")


def cut(api, parts: Parts | None, from_rec: str, track: str, at_ms: int, work_dir: str, log=print) -> None:
    tx = int(track[3:])
    last = (at_ms - 1) // CHUNK_MS
    keep = os.path.join(work_dir, f"lark-cut-{from_rec}-{track}-{at_ms}.flac")
    data = b""
    if at_ms % CHUNK_MS:
        if os.path.exists(keep):
            with open(keep, "rb") as fh:
                data = fh.read()
        else:
            data = lark_raw.flac16(parts.audio(last * CHUNK_MS, at_ms))
            with open(keep, "wb") as fh:
                fh.write(data)
    r = api.rpc("recorder_lark_cut", {"p_recording": from_rec, "p_track": track, "p_keep_ms": at_ms,
                                      "p_last_byte_size": len(data) or None,
                                      "p_last_sha256": hashlib.sha256(data).hexdigest() if data else None})
    if r.get("chunk_id"):
        if not data:
            raise SystemExit(f"the new last part is not in {work_dir} any more: ask for help")
        send(api, r, data)
    api.rpc("recorder_lark_finish", {"p_recording": from_rec, "p_transmitter": tx})
    if os.path.exists(keep):
        os.remove(keep)
    log(f"{from_rec} {track}: cut at {at_ms} ms, {len(r.get('removed') or [])} part(s) taken off")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("from_recording")
    ap.add_argument("track", choices=["mic1", "mic2", "mic3", "mic4", "mic5", "mic6", "mic7", "mic8"])
    ap.add_argument("at_ms", type=int)
    ap.add_argument("to_recording")
    ap.add_argument("--work-dir", default=None, help="where the new last part waits (default: the pilot's audio folder)")
    a = ap.parse_args(argv)

    if a.work_dir is None:
        import pilot_common as pc
        a.work_dir = str(pc.audio_dir())
    os.makedirs(a.work_dir, exist_ok=True)
    import supa
    api = supa.open_api()
    tracks = api.select("class_recording_tracks", {"recording_id": f"eq.{a.from_recording}", "track": f"eq.{a.track}",
                                                   "select": "track,import_state,import_by,expected_ms,total_ms,source"})
    if len(tracks) != 1:
        raise SystemExit("no such track")
    t = tracks[0]
    tx = int(a.track[3:])
    if t["import_state"] == "complete" and int(t["expected_ms"]) <= a.at_ms:
        print(f"{a.from_recording} {a.track}: already cut at {t['expected_ms']} ms; nothing to do")
        return 0
    chunks = api.select("class_recording_chunks", {"recording_id": f"eq.{a.from_recording}", "track": f"eq.{a.track}",
                                                   "select": "seq,storage_path,byte_size,sha256,t_start_ms,t_end_ms",
                                                   "order": "seq.asc"})
    parts = Parts(api, chunks)
    if t["import_state"] == "complete":
        move_part(api, parts, t, a.at_ms, a.to_recording, tx)
    # A cut that began earlier (the track is 'importing' at the cut's length) only needs finishing.
    cut(api, parts, a.from_recording, a.track, a.at_ms, a.work_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
