"""A backup for each class highlight clip, for when the reception TV cannot play the video (owner, 10 Dec 2026).

"If a video doesn't play, then clean up the audio, find a nice thumbnail from the video, hold it still and use nice
audio animation and subtitles to display what the speaker is talking. Then also play the audio."

Between lessons, nightly --watch takes each APPROVED clip in class_highlights with no backup yet (a conditional
claim: backup_state null -> working, so two runs never take one clip; a claim older than STALE_MIN is taken again)
and makes, on this server, from the clip itself:
  * poster   the best still: frames from the middle 80% of the clip scored for sharpness and exposure, the
             phone's rotation applied, at most 1280 px on its longer side, JPEG.
  * bg       the same picture at 48 px wide (a data: URL kept on the row); the TV stretches it into a soft
             backdrop without paying for a blur.
  * audio    the clip's sound, cleaned: rumble cut below 90 Hz, steady room noise lowered (a gentle spectral
             gate, at most 12 dB, learned from the quietest tenth of the clip), speech brought to one loudness
             with a soft limiter, AAC in .m4a (mono, 44.1 kHz, 96 kb/s): a format webOS 3 plays.
  * level    the cleaned sound's loudness, 10 values a second as digits 0-9: the TV's sound bars follow it.
  * lines    subtitles: what is said, in lines of at most 42 characters and 4 s, each with its words' times so
             the TV lights each word as it is said. Only when the lesson monitor may send this class's audio
             out (class_highlight_backup_may_transcribe: every child of the class has consent), through the same
             engine as a lesson (transcribe callable). No consent: no lines, the rest is made.
The files go to the clip's own bucket (class-highlights, R2 through the hec-files Worker) under
<class>/backup/<clip>/; the row gets backup = {v, poster, audio, bg, level, lines, secs} and backup_state ready.
Nothing is written to disk. The log carries ids, sizes and codes, never a word said.
"""
from __future__ import annotations

import base64
import io
import re
from datetime import datetime, timedelta, timezone
from fractions import Fraction

import numpy as np

from supa import ApiError, Unreachable, not_answered

BUCKET = "class-highlights"
VERSION = 3  # 2: the engine's words carry their text under "w". 3: picture_end (where a clip's picture stops). Older rows are made again.
MAX_ROWS = 3
STALE_MIN = 60
NO_ANSWER_TRIES = 3  # a clip is given up on after this many goes without an answer, one each STALE_MIN
SR_AUDIO = 44100
SR_ASR = 16000
POSTER_W = 1280
BG_W = 48
LINE_CHARS = 42
LINE_SECS = 4.0
LEVEL_HZ = 10
GAP_S = 1.5  # a picture with no new frame for this long has stopped


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


# ------------------------------------------------------------------ queue
def waiting(api, limit: int = MAX_ROWS) -> list[dict]:
    """Approved clips still shown (show_until empty or not past) whose backup is not made, newest first."""
    today = datetime.now(timezone.utc).astimezone(timezone(timedelta(hours=7))).date().isoformat()
    stale = (datetime.now(timezone.utc) - timedelta(minutes=STALE_MIN)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return api.select("class_highlights", {
        "status": "eq.approved",
        "or": f"(backup_state.is.null,and(backup_state.eq.working,backup_at.lt.{stale}),"
              f"and(backup_state.eq.ready,backup->>v.lt.{VERSION}))",
        "and": f"(or(show_until.is.null,show_until.gte.{today}))",
        "select": "id,class_id,storage_path,backup_state,backup_at,backup_error,backup->>v",
        "order": "approved_at.desc.nullslast", "limit": str(limit)})


def claim(api, row: dict) -> bool:
    f = {"id": f"eq.{row['id']}"}
    if row.get("backup_state") is None:
        f["backup_state"] = "is.null"
    elif row.get("backup_state") == "ready":  # made by an older version: made again
        f["backup_state"] = "eq.ready"
    else:
        f["backup_state"] = "eq.working"
        f["backup_at"] = f"eq.{row['backup_at']}"
    return bool(api.update("class_highlights", f, {"backup_state": "working", "backup_at": now_iso(), "backup_error": None}))


# ------------------------------------------------------------------ the picture
def _rotation(stream, frame) -> int:
    r = getattr(frame, "rotation", None)
    if r is None:
        try:
            r = int(float((stream.metadata or {}).get("rotate", 0)))
        except (TypeError, ValueError):
            r = 0
    return int(r) % 360


def _rotate(rgb: np.ndarray, deg: int) -> np.ndarray:
    # A display rotation of 90 means "turn the picture 90 degrees anticlockwise to show it" (ffmpeg's convention).
    k = {90: 1, 180: 2, 270: 3}.get(deg, 0)
    return np.ascontiguousarray(np.rot90(rgb, k)) if k else rgb


def frame_score(gray: np.ndarray) -> float:
    """Sharp, well exposed, not washed out: Laplacian variance, weighted by exposure and contrast."""
    g = gray.astype(np.float32) / 255.0
    lap = g[1:-1, 1:-1] * 4 - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:]
    sharp = float(lap.var())
    mean = float(g.mean())
    expo = max(0.0, 1.0 - abs(mean - 0.48) / 0.48) ** 1.5
    clipped = float(((g < 0.02) | (g > 0.98)).mean())
    contrast = min(1.0, float(g.std()) / 0.2)
    return sharp * expo * contrast * (1.0 - clipped)


def pick_poster(data: bytes, step_s: float = 0.4) -> tuple[np.ndarray, float, float] | None:
    """(RGB array of the best still, its time in seconds, the time the picture stops), or None for a clip with no
    picture. The picture stops at the first frame followed by a hole over GAP_S, else at the last frame (10 Dec 2026:
    nine clips shrunk in a browser stopped making frames part-way while their sound ran on)."""
    import av
    with av.open(io.BytesIO(data)) as c:
        if not c.streams.video:
            return None
        vs = c.streams.video[0]
        vs.thread_type = "AUTO"
        dur = float(vs.duration * vs.time_base) if vs.duration and vs.time_base else (
            float(c.duration) / 1e6 if c.duration else 0.0)
        lo, hi = (dur * 0.1, dur * 0.9) if dur > 2 else (0.0, float("inf"))
        best, best_t, best_s, next_t, rot, last = None, 0.0, -1.0, lo, 0, None
        prev_t, stops = None, None
        for fr in c.decode(vs):
            t = float(fr.time) if fr.time is not None else 0.0
            if prev_t is not None and stops is None and t - prev_t > GAP_S:
                stops = prev_t
            prev_t = t if prev_t is None else max(prev_t, t)
            last = (fr, t)
            if t < next_t or t > hi:
                continue
            next_t = t + step_s
            small = fr.reformat(width=160, height=max(2, int(160 * fr.height / max(1, fr.width))), format="gray")
            s = frame_score(small.to_ndarray())
            if s > best_s:
                best_s, best_t, rot = s, t, _rotation(vs, fr)
                best = fr.to_ndarray(format="rgb24")
        if best is None and last is not None:  # a clip shorter than a step
            best, best_t, rot = last[0].to_ndarray(format="rgb24"), last[1], _rotation(vs, last[0])
    end = stops if stops is not None else (prev_t or 0.0)
    return (_rotate(best, rot), best_t, end) if best is not None else None


def jpeg(rgb: np.ndarray, width: int, q: int = 3) -> bytes:
    import av
    h, w = rgb.shape[:2]
    if max(w, h) > width:  # the longer side: a phone held upright gives a tall picture
        k = width / max(w, h)
        h, w = max(2, round(h * k)), max(2, round(w * k))
    w, h = w - w % 2, h - h % 2
    fr = av.VideoFrame.from_ndarray(np.ascontiguousarray(rgb), format="rgb24").reformat(width=w, height=h, format="yuvj420p")
    ctx = av.CodecContext.create("mjpeg", "w")
    ctx.width, ctx.height, ctx.pix_fmt, ctx.time_base = w, h, "yuvj420p", Fraction(1, 25)
    ctx.options = {"qmin": str(q), "qmax": str(q)}
    out = b"".join(bytes(p) for p in ctx.encode(fr)) + b"".join(bytes(p) for p in ctx.encode(None))
    return out


# ------------------------------------------------------------------ the sound
def decode_audio(data: bytes, sr: int = SR_AUDIO) -> np.ndarray:
    """The clip's sound as mono float32 at sr; an empty array for a clip without sound."""
    import av
    parts: list[np.ndarray] = []
    with av.open(io.BytesIO(data)) as c:
        if not c.streams.audio:
            return np.zeros(0, np.float32)
        rs = av.AudioResampler(format="flt", layout="mono", rate=sr)
        for fr in c.decode(c.streams.audio[0]):
            for o in rs.resample(fr) or []:
                parts.append(o.to_ndarray().reshape(-1))
        for o in rs.resample(None) or []:
            parts.append(o.to_ndarray().reshape(-1))
    return np.concatenate(parts).astype(np.float32) if parts else np.zeros(0, np.float32)


def clean(x: np.ndarray, sr: int = SR_AUDIO) -> np.ndarray:
    """Rumble out, steady noise lowered (<= 12 dB), speech level evened, peaks held under -1 dBFS."""
    from scipy.signal import butter, istft, sosfiltfilt, stft
    if len(x) < sr // 4:
        return x.astype(np.float32)
    x = x - float(x.mean())
    x = sosfiltfilt(butter(4, 90, "highpass", fs=sr, output="sos"), x)
    nper = 1024
    f, t, Z = stft(x, sr, nperseg=nper, noverlap=nper * 3 // 4)
    mag = np.abs(Z)
    energy = mag.mean(axis=0)
    quiet = energy <= np.quantile(energy, 0.1)
    noise = mag[:, quiet].mean(axis=1, keepdims=True) if quiet.any() else mag.min(axis=1, keepdims=True)
    floor = 10 ** (-12 / 20)
    snr = mag / (noise * 1.5 + 1e-9)
    gain = np.clip((snr - 1.0) / (snr + 1e-9), floor, 1.0)
    # smooth the gain over time and frequency so the gate does not chirp
    from scipy.ndimage import uniform_filter
    gain = uniform_filter(gain, size=(3, 5), mode="nearest")
    _, y = istft(Z * gain, sr, nperseg=nper, noverlap=nper * 3 // 4)
    y = y[: len(x)].astype(np.float32)
    # loudness: the louder half of 50 ms blocks (speech) to -20 dBFS RMS, at most +18 dB of gain
    blk = sr // 20
    n = len(y) // blk
    if n:
        r = np.sqrt((y[: n * blk].reshape(n, blk) ** 2).mean(axis=1) + 1e-12)
        loud = r[r >= np.median(r)]
        g = min(10 ** (18 / 20), 10 ** (-20 / 20) / float(np.sqrt((loud ** 2).mean()) + 1e-9))
        y = y * g
    lim = 10 ** (-1 / 20)
    return (np.tanh(y / lim) * lim).astype(np.float32)


def levels(y: np.ndarray, sr: int = SR_AUDIO, hz: int = LEVEL_HZ) -> str:
    """Loudness, hz values a second, as digits 0-9 (0 = silence), scaled to the clip's own loud parts."""
    blk = sr // hz
    n = len(y) // blk
    if not n:
        return ""
    r = np.sqrt((y[: n * blk].reshape(n, blk) ** 2).mean(axis=1) + 1e-12)
    db = 20 * np.log10(r)
    top = float(np.quantile(db, 0.95))
    v = np.clip((db - (top - 36)) / 36, 0, 1)
    return "".join(str(int(round(a * 9))) for a in v)


def aac(y: np.ndarray, sr: int = SR_AUDIO, kbps: int = 96) -> bytes:
    import av
    buf = io.BytesIO()
    with av.open(buf, "w", format="mp4") as c:
        s = c.add_stream("aac", rate=sr)
        s.bit_rate = kbps * 1000
        try:
            s.layout = "mono"
        except Exception:  # noqa: BLE001 - older PyAV sets the layout on the codec context
            s.codec_context.layout = "mono"
        fs = 1024
        pcm = np.clip(y, -1, 1).astype(np.float32)
        for i in range(0, len(pcm), fs):
            fr = av.AudioFrame.from_ndarray(pcm[i:i + fs].reshape(1, -1), format="fltp", layout="mono")
            fr.sample_rate = sr
            fr.pts = i
            fr.time_base = Fraction(1, sr)
            for p in s.encode(fr):
                c.mux(p)
        for p in s.encode(None):
            c.mux(p)
    return buf.getvalue()


# ------------------------------------------------------------------ the words
def caption_lines(segs: list[dict], chars: int = LINE_CHARS, secs: float = LINE_SECS) -> list[dict]:
    """Engine segments -> subtitle lines [{s, e, t, w: [[start, end, word], ...]}]. Segments the engine itself
    doubts (mostly no speech, very unsure, or a repeating loop) are left out rather than shown wrong."""
    out: list[dict] = []
    for sg in segs or []:
        if (sg.get("no_speech_prob") or 0) > 0.6 or (sg.get("avg_logprob") or 0) < -1.0 or (sg.get("compression_ratio") or 0) > 2.4:
            continue
        words = [w for w in (sg.get("words") or []) if _wtext(w)]
        if not words:
            txt = str(sg.get("text") or "").strip()
            if txt and sg.get("start") is not None and sg.get("end") is not None:
                out.extend(_split_untimed(txt, float(sg["start"]), float(sg["end"]), chars))
            continue
        cur: list = []
        for w in words:
            word = _wtext(w)
            ws, we = float(w.get("start") or 0), float(w.get("end") or w.get("start") or 0)
            text = " ".join(x[2] for x in cur)
            if cur and (len(text) + 1 + len(word) > chars or we - cur[0][0] > secs or text.endswith((".", "?", "!"))):
                out.append(_line(cur))
                cur = []
            cur.append([round(ws, 2), round(max(we, ws), 2), word])
        if cur:
            out.append(_line(cur))
    return out


def _wtext(w: dict) -> str:
    """A word's text: the engines' segments keep it under "w" (providers/__init__.py), Whisper's raw answer "word"."""
    return str(w.get("w") or w.get("word") or w.get("text") or "").strip()


def _split_untimed(txt: str, a: float, b: float, chars: int) -> list[dict]:
    """A segment without word times: lines of at most `chars`, the segment's time shared by length, each word given
    an even share of its line so the TV can still light them in turn."""
    parts, cur = [], ""
    for word in txt.split():
        if cur and len(cur) + 1 + len(word) > chars:
            parts.append(cur)
            cur = word
        else:
            cur = f"{cur} {word}" if cur else word
    if cur:
        parts.append(cur)
    total = sum(len(p) for p in parts) or 1
    out, t = [], a
    for p in parts:
        d = (b - a) * len(p) / total
        ws = p.split()
        step = d / len(ws)
        out.append({"s": round(t, 2), "e": round(t + d, 2), "t": p,
                    "w": [[round(t + i * step, 2), round(t + (i + 1) * step, 2), w] for i, w in enumerate(ws)]})
        t += d
    return out


def _line(ws: list) -> dict:
    return {"s": ws[0][0], "e": ws[-1][1], "t": " ".join(w[2] for w in ws), "w": ws}


# ------------------------------------------------------------------ one clip
def make(data: bytes, transcribe=None) -> dict:
    """Every piece of the backup from the clip's bytes: {poster, bg, audio, level, lines, secs, poster_at}."""
    pic = pick_poster(data)
    snd = decode_audio(data)
    y = clean(snd) if len(snd) else snd
    out: dict = {"secs": round(len(snd) / SR_AUDIO, 2)}
    if pic is not None:
        rgb, at, pic_end = pic
        out["poster"] = jpeg(rgb, POSTER_W)
        out["bg"] = "data:image/jpeg;base64," + base64.b64encode(jpeg(rgb, BG_W, q=6)).decode()
        out["poster_at"] = round(at, 2)
        out["portrait"] = bool(rgb.shape[0] > rgb.shape[1])
        # the picture stops well before the sound: the TV plays the clip to here, then its backup
        if len(snd) and out["secs"] - pic_end > GAP_S:
            out["picture_end"] = round(pic_end, 2)
    if len(y):
        out["audio"] = aac(y)
        out["level"] = levels(y)
        if transcribe is not None:
            import audio as audio_mod
            out["lines"] = caption_lines(transcribe(audio_mod.resample(y, SR_AUDIO, SR_ASR)))
    return out


def may_transcribe(api, clip_id: str) -> bool:
    try:
        return api.rpc("class_highlight_backup_may_transcribe", {"p_highlight": clip_id}) == "ok"
    except Exception:  # noqa: BLE001 - cannot ask is not a yes
        return False


def run_one(api, row: dict, transcribe, log) -> str:
    cid, hid = row["class_id"], row["id"]
    data = api.download_file(BUCKET, row["storage_path"])
    b = make(data, transcribe if may_transcribe(api, hid) else None)
    if "poster" not in b and "audio" not in b:
        raise ValueError("nothing_in_clip")
    base = f"{cid}/backup/{hid}/v{VERSION}"
    rec: dict = {"v": VERSION, "secs": b["secs"]}
    if "poster" in b:
        api.upload(f"{base}-poster.jpg", b["poster"], "image/jpeg", bucket=BUCKET)
        rec.update(poster=f"{base}-poster.jpg", bg=b["bg"], poster_at=b["poster_at"], portrait=b["portrait"])
        if "picture_end" in b:
            rec["picture_end"] = b["picture_end"]
    if "audio" in b:
        api.upload(f"{base}-audio.m4a", b["audio"], "audio/mp4", bucket=BUCKET)
        rec.update(audio=f"{base}-audio.m4a", level=b["level"])
    if b.get("lines") is not None:
        rec["lines"] = b["lines"]
    api.update("class_highlights", {"id": f"eq.{hid}", "backup_state": "eq.working"},
               {"backup": rec, "backup_state": "ready", "backup_at": now_iso(), "backup_error": None})
    log(f"highlight backup: {hid} ready (poster {len(b.get('poster', b''))} B, audio {len(b.get('audio', b''))} B, "
        f"{len(rec.get('lines') or [])} lines{'' if 'lines' in rec else ', no subtitles: consent'})")
    return "ready"


def run(api, transcribe, log, stopped=lambda: False, rows=None) -> int:
    """Make the backups waiting; the number made. A clip that fails says so on its row (backup_error)."""
    done = 0
    for row in rows if rows is not None else waiting(api):
        if stopped():
            break
        if not claim(api, row):
            continue
        try:
            run_one(api, row, transcribe, log)
            done += 1
        except Exception as e:  # noqa: BLE001 - one clip never stops the others
            code = (type(e).__name__ + (f":{e}" if isinstance(e, ValueError) else ""))[:80]
            state = "failed"
            if isinstance(e, Unreachable) or isinstance(e, ApiError) and not_answered(e.status):
                # The network says nothing about the clip: left claimed, so it is taken again when the claim is stale.
                m = re.fullmatch(r"no_answer_(\d)", str(row.get("backup_error") or ""))
                n = (int(m.group(1)) if m else 0) + 1
                code, state = f"no_answer_{n}", "working" if n < NO_ANSWER_TRIES else "failed"
            log(f"highlight backup: {row['id']} {'failed' if state == 'failed' else 'tried again later'} ({code})")
            try:
                api.update("class_highlights", {"id": f"eq.{row['id']}"},
                           {"backup_state": state, "backup_at": now_iso(), "backup_error": code})
            except Exception:  # noqa: BLE001
                pass
    return done
