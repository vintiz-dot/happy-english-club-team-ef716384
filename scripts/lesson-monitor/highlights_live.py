"""Lesson highlights, live on the lesson monitor server (owner, 1 Dec 2026; docs/LESSON_HIGHLIGHTS_BUILD.md, WP5).

While a lesson is recorded, the teacher taps who is speaking and stars great moments; children get points. This
service (hec-lesson-highlights, separate from the nightly job, which can be busy with one lesson for over an hour)
turns those moments into candidate windows (highlight_windows.py), transcribes just those windows with Groq +
Cloudflare as the pieces arrive, reconciles the two word by word, and when the lesson is over hands the words to
the judge (the lesson-highlights-judge edge function), which drafts at most one card per child for the staff to
approve.

Every 30 s:
  1. lesson_highlights_live_queue()            today's lesson recordings whose highlights are not settled (admin).
  2. per lesson: speaker marks, stars, awards  -> merged windows (epoch ms), each placed on one recording.
     The run is set `live` at the first window, and `moments` (the number of windows) kept current.
  3. a window is transcribed once no star or award can still land on it and every piece of the recording's room
     track (else teacher track) under it is CONFIRMED. A piece not confirmed yet: the window waits.
     The pieces are fetched as nightly.py does (supa.Api: R2 first, Supabase otherwise; size and SHA-256 checked),
     decoded, resampled and cut in RAM: no audio is ever written to disk here.
  4. before EVERY upload to a provider: lesson_highlights_may_continue(recording) must answer 'ok' (the lesson
     monitor's own consent + class switch). Any other answer stops every upload of that lesson at once and sets its
     run `skipped` with that code as the reason. A database that cannot be asked is not a yes: nothing is sent and
     the window waits.
  5. both engines' words are aligned token by token (the tokens of providers/reconcile.py): a word stands
     (`agree: true`) only when both engines heard it there. There is no local re-check here: a disagreement, or a
     piece only one engine transcribed, is `agree: false`.
  6. judge ONCE, when every recording of the lesson is finished (a minute after the last one ended), or 3 minutes
     after the lesson's end with no new piece for 3 minutes: the run goes `judging`, then
     POST /functions/v1/lesson-highlights-judge {session_id, recording_id, final: true, candidates: [...]} as the job
     account; the judge sets the final state. A call that fails is tried twice more (30 s, then 60 s later), then
     the run is set `failed` with a code.

Its OWN sign-in (a second sealed session of the job account: refresh tokens rotate, so two processes sharing one
would sign each other out), its OWN quota books and a smaller share of the free allowances (limits-highlights.json),
so the nightly job keeps its budget. The kill switch (pilot/STOP, or STOP in this service's folder) stops all work.
Logs carry ids, counts and codes only: never a child's name, never a word of a transcript.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import time
from collections import OrderedDict
from datetime import datetime
from difflib import SequenceMatcher
from pathlib import Path

import highlight_windows as hw

SR = 16000
POLL_S = 30.0
PAD_MS = 500                 # audio either side of a window, so a word on its edge is heard whole
MAX_ATTEMPTS = 3             # per window: a window one or both engines failed on is tried this many times
JUDGE_TRIES = 3              # the first call and two retries
JUDGE_RETRY_S = 30.0         # wait before retry k: k * 30 s
PROVIDER_MAX_WAIT_S = 65.0   # wait for the allowance inside one minute, else the window waits for the next look
CACHE_BYTES = 256 * 1024 * 1024
JUDGE = "lesson-highlights-judge"
CHUNK_FIELDS = "recording_id,track,seq,t_start_ms,t_end_ms,storage_path,confirmed_at,byte_size,sha256"

# A quarter of the free allowances the nightly job counts on (providers/quota.py DEFAULTS); the owner can change
# them in /etc/hec-monitor/limits-highlights.json (same shape as limits.json, only these keys).
LIMITS = {
    "groq": {"rpm": 5, "rpd": 500, "ash": 1800, "asd": 7200, "margin": 0.9},
    "cloudflare": {"rpm": 15, "neurons_per_day": 2500, "neurons_per_audio_min": 46.63, "margin": 0.9},
}


# ---------------------------------------------------------------------------------------------------- places
def root() -> Path:
    """This service's own folder (sign-in, quota books, logs). Never the nightly job's."""
    return Path(os.environ.get("HEC_HIGHLIGHTS_ROOT") or (Path.home() / ".hec-pilot" / "highlights"))


def own_session_file() -> Path:
    return Path(os.environ.get("HEC_HIGHLIGHTS_SESSION_FILE") or (root() / "session.bin"))


def nightly_session_file() -> Path:
    return Path(os.environ.get("HEC_NIGHTLY_SESSION_FILE") or (Path.home() / ".hec-pilot" / "session.bin"))


def use_own_session() -> Path:
    """Point supa.py's remembered sign-in at this service's own sealed file, and refuse to share the nightly job's
    (a refresh token is single-use: the second process to refresh would sign the first out)."""
    mine = own_session_file()
    theirs = {nightly_session_file()}
    if os.environ.get("HEC_SESSION_FILE") and os.environ.get("HEC_SESSION_FILE") != str(mine):
        theirs.add(Path(os.environ["HEC_SESSION_FILE"]))
    if any(_same(mine, t) for t in theirs):
        sys.exit("REFUSED: the highlights service needs its own sign-in file, not the nightly job's")
    os.environ["HEC_SESSION_FILE"] = str(mine)
    return mine


def _same(a: Path, b: Path) -> bool:
    try:
        return a.resolve() == b.resolve()
    except OSError:
        return str(a) == str(b)


def limits_file() -> Path:
    return Path(os.environ.get("HEC_HIGHLIGHTS_LIMITS_FILE") or "/etc/hec-monitor/limits-highlights.json")


def load_limits(path: Path | None = None) -> dict:
    out = {k: dict(v) for k, v in LIMITS.items()}
    try:
        extra = json.loads(Path(path or limits_file()).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return out
    for prov, vals in (extra or {}).items() if isinstance(extra, dict) else ():
        if prov in out and isinstance(vals, dict):
            out[prov].update({k: float(v) for k, v in vals.items()
                              if k in out[prov] and isinstance(v, (int, float)) and not isinstance(v, bool)})
    return out


def stopped() -> bool:
    """The kill switch: the nightly job's STOP file (sudo bash setup_oracle_vm.sh kill-switch on), or our own."""
    pilot = os.environ.get("HEC_PILOT_ROOT")
    return (root() / "STOP").exists() or bool(pilot and (Path(pilot) / "STOP").exists())


def log(line: str) -> None:
    """Ids, counts and codes only."""
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"{line}", flush=True)
    try:
        d = root() / "logs"
        d.mkdir(parents=True, exist_ok=True)
        with open(d / f"highlights-{datetime.now():%Y%m%d}.log", "a", encoding="utf-8") as fh:
            fh.write(f"{stamp} {line}\n")
    except OSError:
        pass


def code(s, n: int = 40) -> str:
    return (re.sub(r"[^a-z0-9_]", "", str(s).lower().replace(" ", "_")) or "error")[:n]


def build_providers(state_dir: Path, log_fn=log, sleep=time.sleep) -> list:
    """Groq, then Cloudflare, with this service's OWN quota books (state_dir) and its share of the allowances.
    HEC_PROVIDERS ("groq,cloudflare") narrows it; a provider without credentials is absent."""
    from providers import cloudflare, groq, quota
    want = [p.strip() for p in (os.environ.get("HEC_PROVIDERS") or "groq,cloudflare").split(",") if p.strip()]
    lim = load_limits()
    out = []
    if "groq" in want:
        key = groq.read_key()
        if key:
            out.append(groq.Groq(key, quota.Quota("groq", lim["groq"], Path(state_dir) / "quota-groq.json"),
                                 log=log_fn, sleep=sleep))
    if "cloudflare" in want:
        acct, tok = cloudflare.read_credentials()
        if acct and tok:
            out.append(cloudflare.Cloudflare(acct, tok, quota.Quota("cloudflare", lim["cloudflare"],
                                                                    Path(state_dir) / "quota-cloudflare.json"),
                                             log=log_fn, sleep=sleep))
    for p in out:
        p.max_wait_s = PROVIDER_MAX_WAIT_S
    return out


# ---------------------------------------------------------------------------------------------------- words
_TOKEN = re.compile(r"[a-z0-9]+(?:'[a-z]+)?")


def tokens(text: str) -> list[str]:
    """providers/reconcile.py's tokens (lower case letters, digits, apostrophes)."""
    return _TOKEN.findall(str(text).lower().replace("’", "'"))


def _shown_words(segs: list[dict]) -> list[tuple[str, float, float]]:
    """(word as the engine wrote it, start, end) in time order: the engine's word times when it sent them, else the
    segment's words spread evenly over its time."""
    out = []
    for s in sorted(segs or [], key=lambda s: s["start"]):
        ws = [w for w in (s.get("words") or []) if str(w.get("w") or "").strip()]
        if ws:
            out.extend((str(w["w"]).strip(), float(w["start"]), float(w["end"])) for w in ws)
            continue
        parts = str(s.get("text") or "").split()
        if not parts:
            continue
        a, b = float(s["start"]), float(max(s["end"], s["start"]))
        step = (b - a) / len(parts)
        out.extend((p, a + i * step, a + (i + 1) * step) for i, p in enumerate(parts))
    return out


def agreed_words(primary: list[dict], other: list[dict] | None, lo_s: float, hi_s: float) -> list[dict]:
    """The primary engine's words whose middle falls in [lo_s, hi_s), each {w, agree}: agree when every token of the
    word is matched, in order, by the other engine's tokens (difflib, no junk heuristic, as reconcile.py). No other
    engine = nothing agreed."""
    shown = [w for w in _shown_words(primary) if tokens(w[0])]
    toks, owner = [], []
    for i, (w, _, _) in enumerate(shown):
        for t in tokens(w):
            toks.append(t)
            owner.append(i)
    matched: set[int] = set()
    if other is not None:
        theirs = [t for w, _, _ in _shown_words(other) for t in tokens(w)]
        for m in SequenceMatcher(None, toks, theirs, autojunk=False).get_matching_blocks():
            matched.update(range(m.a, m.a + m.size))
    ok = [True] * len(shown)
    for k, i in enumerate(owner):
        if k not in matched:
            ok[i] = False
    return [{"w": w, "agree": bool(other is not None and ok[i])}
            for i, (w, s, e) in enumerate(shown) if lo_s <= (s + e) / 2 < hi_s]


# ---------------------------------------------------------------------------------------------------- database
def insert_ignore(api, table: str, row: dict, on_conflict: str) -> None:
    """INSERT ... ON CONFLICT DO NOTHING through PostgREST, as the signed-in person (supa.Api has no insert)."""
    ins = getattr(api, "insert_ignore", None)
    if callable(ins):
        ins(table, row, on_conflict)
        return
    from supa import ApiError, _message
    st, raw = api.s._http("POST", f"{api.s.url}/rest/v1/{table}?on_conflict={on_conflict}",
                          api._h({"Content-Type": "application/json",
                                  "Prefer": "resolution=ignore-duplicates,return=minimal"}),
                          json.dumps(row).encode())
    if st // 100 != 2:
        raise ApiError(st, _message(raw))


class Refused(Exception):
    """lesson_highlights_may_continue answered something other than 'ok': the lesson is skipped."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


class Lesson:
    """What this service remembers about one lesson between looks (in memory only)."""

    def __init__(self, sid: str, class_id: str | None, now_ms: int):
        self.sid, self.class_id = sid, class_id
        self.run_made = False
        self.moments = -1
        self.words: dict[str, list[dict]] = {}      # window key -> words (in memory only; never logged)
        self.windows: dict[str, dict] = {}          # window key -> the window it was transcribed for
        self.attempts: dict[str, int] = {}
        self.gave_up: set[str] = set()
        self.provider_codes: dict[str, int] = {}
        self.pieces = -1
        self.last_new_piece_ms = now_ms
        self.refused: str | None = None
        self.judge_tries = 0
        self.judge_next_ms = 0
        self.closed = False

    @property
    def short(self) -> str:
        return self.sid[:8]


class Live:
    def __init__(self, api, providers: list, clock=time.time, log_fn=log, is_stopped=stopped):
        self.api, self.providers, self.clock, self.log, self.is_stopped = api, providers, clock, log_fn, is_stopped
        self.lessons: dict[str, Lesson] = {}
        self._cache: OrderedDict[str, object] = OrderedDict()   # storage path -> 16 kHz float32 (RAM only)
        self._cache_bytes = 0

    def now_ms(self) -> int:
        return int(self.clock() * 1000)

    # ---- one look
    def tick(self) -> None:
        if self.is_stopped():
            if self.lessons or self._cache:
                self.log(f"kill switch: dropped {len(self.lessons)} lesson(s) and {len(self._cache)} piece(s) from memory")
            self.lessons.clear()
            self._drop_cache()
            return
        rows = self.api.rpc("lesson_highlights_live_queue") or []
        by: dict[str, list[dict]] = {}
        for r in rows:
            if r.get("session_id") and r.get("recording_id"):
                by.setdefault(r["session_id"], []).append(r)
        for sid in [s for s in self.lessons if s not in by]:
            del self.lessons[sid]       # settled, cancelled, deleted, or a day over: forget it
        if not by:
            self._drop_cache()
        for sid, recs in by.items():
            if self.is_stopped():
                return
            les = self.lessons.get(sid)
            if les is None:
                les = self.lessons[sid] = Lesson(sid, recs[0].get("class_id"), self.now_ms())
            if les.closed:
                continue
            try:
                self.lesson(les, recs)
            except Refused as e:
                self._skip(les, recs, e.reason)
            except Exception as e:  # noqa: BLE001 - one lesson's problem never stops the others
                from supa import ApiError, AudioGone
                if isinstance(e, AudioGone):
                    self._skip(les, recs, "gone")
                elif isinstance(e, ApiError):
                    self.log(f"{les.short} look failed: http_{e.status}")
                else:
                    self.log(f"{les.short} look failed: error_{code(type(e).__name__, 30)}")

    # ---- one lesson
    def lesson(self, les: Lesson, recs: list[dict]) -> None:
        now = self.now_ms()
        sid = les.sid
        mark_rows = self.api.select("lesson_speaker_marks", {"session_id": f"eq.{sid}", "select": "*", "order": "at.asc"})
        star_rows = self.api.select("lesson_highlight_marks", {"session_id": f"eq.{sid}",
                                                               "select": "at,client_at,student_ids", "order": "at.asc"})
        award_rows = self.api.select("point_transactions", {
            "session_id": f"eq.{sid}", "type": "eq.participation",
            "select": "student_id,points,type,created_by,created_at,notes", "order": "created_at.asc"})
        ids = ",".join(r["recording_id"] for r in recs)
        chunk_rows = self.api.select("class_recording_chunks", {"recording_id": f"in.({ids})", "select": CHUNK_FIELDS,
                                                                "order": "track.asc,seq.asc"})
        tracks = {}
        for r in recs:
            mine = [c for c in chunk_rows if c.get("recording_id") == r["recording_id"]]
            room = [c for c in mine if c.get("track") == "room"]
            tracks[r["recording_id"]] = room or [c for c in mine if c.get("track") == "teacher"]
        confirmed = sum(1 for cs in tracks.values() for c in cs if c.get("confirmed_at"))
        if confirmed > les.pieces:
            if les.pieces >= 0:
                les.last_new_piece_ms = now
            les.pieces = confirmed

        recordings = [self._recording(r) for r in recs]
        windows = hw.place(hw.build(mark_rows, star_rows, award_rows), recordings)
        main = min(recordings, key=lambda r: r["origin"])
        if windows:
            self._live(les, main, len(windows))

        lesson_end = max((hw.parse_ts(r.get("lesson_ends_at")) or 0) for r in recs) or None
        finishing = hw.judge_due(recordings, lesson_end, now, les.last_new_piece_ms)
        by_rec = {r["id"]: r for r in recordings}
        pending = False
        for w in windows:
            k = hw.key(w)
            if k in les.words or k in les.gave_up:
                continue
            if not finishing and not hw.due(w, now):
                continue
            rec = by_rec[w["recording_id"]]
            covered, some = hw.coverage(tracks[rec["id"]], w["a"], w["b"])
            if not covered:
                done = rec["status"] in hw.FINISHED or finishing
                if not (done and some):
                    if done:
                        les.gave_up.add(k)      # no audio under it will ever come
                    else:
                        pending = True
                    continue
            if not self._transcribe(les, w, rec, tracks[rec["id"]]):
                pending = True
        if finishing and not pending:
            self._judge(les, recs, recordings, windows, main)

    @staticmethod
    def _recording(r: dict) -> dict:
        started = hw.parse_ts(r.get("started_at")) or 0
        origin = started - int(r.get("pre_start_ms") or 0)
        ended = hw.parse_ts(r.get("ended_at"))
        return {"id": r["recording_id"], "origin": origin, "status": r.get("status"),
                "audio_end": ended, "ended_ms": ended}

    # ---- the run row
    def _live(self, les: Lesson, main: dict, moments: int) -> None:
        if not les.run_made:
            insert_ignore(self.api, "lesson_highlight_runs",
                          {"session_id": les.sid, "class_id": les.class_id, "recording_id": main["id"],
                           "status": "live", "moments": moments}, "session_id")
            les.run_made = True
            les.moments = moments
            self.log(f"{les.short} live: {moments} moment(s)")
        if moments != les.moments:
            self.api.update("lesson_highlight_runs", {"session_id": f"eq.{les.sid}", "status": "eq.live"},
                            {"moments": moments})
            les.moments = moments

    def _settle(self, les: Lesson, main_id: str | None, status: str, reason: str) -> None:
        """A final state written by this service (skipped, or failed after the judge's retries): over a run still
        live / judging, or a new run when there is none. A run the judge already settled is never touched."""
        reason = code(reason, 300)
        rows = self.api.update("lesson_highlight_runs",
                               {"session_id": f"eq.{les.sid}", "status": "in.(live,judging)"},
                               {"status": status, "reason": reason})
        if not rows:
            insert_ignore(self.api, "lesson_highlight_runs",
                          {"session_id": les.sid, "class_id": les.class_id, "recording_id": main_id,
                           "status": status, "reason": reason}, "session_id")
        les.closed = True
        les.words.clear()
        self.log(f"{les.short} {status}: {reason}")

    def _skip(self, les: Lesson, recs: list[dict], reason: str) -> None:
        main = min(recs, key=lambda r: hw.parse_ts(r.get("started_at")) or 0)
        try:
            self._settle(les, main["recording_id"], "skipped", reason)
        except Exception as e:  # noqa: BLE001 - the run cannot be written now: still stop everything for this lesson
            les.closed = True
            les.words.clear()
            self.log(f"{les.short} uploads stopped ({code(reason)}); run not written ({code(type(e).__name__, 30)})")
        self._drop_cache()

    # ---- consent before every upload
    def _may_send_for(self, les: Lesson, rid: str):
        from supa import ApiError

        def may_send() -> bool:
            if les.refused or self.is_stopped():
                return False
            try:
                r = self.api.rpc("lesson_highlights_may_continue", {"p_recording": rid})
            except ApiError as e:
                self.log(f"{les.short} consent check not answered (http_{e.status}); nothing sent")
                return False
            if r == "ok":
                return True
            les.refused = code(r if isinstance(r, str) and r else "gone")
            return False
        return may_send

    # ---- audio, in RAM only
    def _piece(self, c: dict):
        import numpy as np
        import audio
        path = c["storage_path"]
        x = self._cache.get(path)
        if x is not None:
            self._cache.move_to_end(path)
            return x
        data = self.api.download(path)
        if (c.get("byte_size") is not None and len(data) != int(c["byte_size"])) or (
                c.get("sha256") and hashlib.sha256(data).hexdigest() != str(c["sha256"]).lower()):
            raise ValueError("chunk_hash_mismatch")
        y, sr = audio.decode(data)
        del data
        x = np.asarray(audio.resample(y, sr, SR), dtype=np.float32)
        self._cache[path] = x
        self._cache_bytes += x.nbytes
        while self._cache_bytes > CACHE_BYTES and len(self._cache) > 1:
            _, old = self._cache.popitem(last=False)
            self._cache_bytes -= old.nbytes
        return x

    def _drop_cache(self) -> None:
        self._cache.clear()
        self._cache_bytes = 0

    def window_audio(self, chunks: list[dict], a_ms: int, b_ms: int):
        """[a_ms, b_ms) of the recording as 16 kHz float32, from its confirmed pieces; a hole is silence."""
        import numpy as np
        out = np.zeros(max(0, int(round((b_ms - a_ms) * SR / 1000))), dtype=np.float32)
        use = [c for c in chunks if c.get("confirmed_at") and int(c["t_end_ms"]) > a_ms and int(c["t_start_ms"]) < b_ms]
        locate = getattr(self.api, "locate", None)
        if locate is not None and use:
            locate([c["storage_path"] for c in use])
        for c in sorted(use, key=lambda c: int(c["t_start_ms"])):
            x = self._piece(c)
            at = int(round((int(c["t_start_ms"]) - a_ms) * SR / 1000))
            lo, hi = max(0, at), min(len(out), at + len(x))
            if hi > lo:
                out[lo:hi] = x[lo - at:hi - at]
        return out

    # ---- one window
    def _transcribe(self, les: Lesson, w: dict, rec: dict, chunks: list[dict]) -> bool:
        """True when the window is settled (transcribed, or given up), False when it should be tried again."""
        from providers import NotAllowed, ProviderError
        k = hw.key(w)
        a = max(0, w["a"] - PAD_MS)
        b = w["b"] + PAD_MS
        if rec.get("audio_end") is not None:
            b = min(b, rec["audio_end"] - rec["origin"])
        from supa import ApiError, AudioGone
        try:
            x = self.window_audio(chunks, a, b)
        except AudioGone:
            raise
        except ApiError as e:
            return self._failed_try(les, k, f"download_http_{e.status}")
        except ValueError as e:
            return self._failed_try(les, k, "chunk_hash_mismatch" if str(e) == "chunk_hash_mismatch" else "decode_error")
        send = self._may_send_for(les, rec["id"])
        got: dict[str, list[dict]] = {}
        try:
            for p in self.providers:
                p.may_send = send
                try:
                    got[p.name] = p.transcribe_piece(x, 0.0)
                except NotAllowed:
                    if les.refused:
                        raise Refused(les.refused) from None
                    return False            # the database could not be asked: nothing sent, the window waits
                except ProviderError as e:
                    les.provider_codes[e.code] = les.provider_codes.get(e.code, 0) + 1
                except Exception as e:  # noqa: BLE001 - one engine's bad answer is one engine missing
                    c = "error_" + code(type(e).__name__, 30)
                    les.provider_codes[c] = les.provider_codes.get(c, 0) + 1
        finally:
            del x
        names = [p.name for p in self.providers]
        answered = [n for n in names if n in got]
        tries = les.attempts.get(k, 0) + 1
        if not answered or (len(answered) < len(names) and tries < MAX_ATTEMPTS):
            return self._failed_try(les, k, "provider_missing", tries)
        primary = got[answered[0]]
        other = got[answered[1]] if len(answered) > 1 else None
        lo_s, hi_s = (w["a"] - a) / 1000.0, (w["b"] - a) / 1000.0
        words = agreed_words(primary, other, lo_s, hi_s)
        les.words[k] = words
        les.windows[k] = w
        self.log(f"{les.short} window transcribed ({'+'.join(answered)}): {len(words)} words, "
                 f"{sum(1 for x in words if x['agree'])} agreed")
        return True

    def _failed_try(self, les: Lesson, k: str, why: str, tries: int | None = None) -> bool:
        tries = tries if tries is not None else les.attempts.get(k, 0) + 1
        les.attempts[k] = tries
        if tries >= MAX_ATTEMPTS:
            les.gave_up.add(k)
            self.log(f"{les.short} window given up after {tries} tries ({why})")
            return True
        return False

    # ---- the judge
    def payload(self, les: Lesson, main: dict, windows: list[dict]) -> dict:
        cands = []
        for w in windows:
            k = hw.key(w)
            words = les.words.get(k)
            if not words:
                continue
            cands.append({"key": f"w{len(cands) + 1}", "student_id": w["student_id"], "source": w["source"],
                          "t_start_ms": int(w["start"] - main["origin"]), "t_end_ms": int(w["end"] - main["origin"]),
                          "words": [{"w": x["w"], "agree": bool(x["agree"])} for x in words]})
        return {"session_id": les.sid, "recording_id": main["id"], "final": True, "candidates": cands}

    def _judge(self, les: Lesson, recs: list[dict], recordings: list[dict], windows: list[dict], main: dict) -> None:
        from supa import ApiError
        now = self.now_ms()
        if now < les.judge_next_ms:
            return
        for r in recordings:            # the last look before any words leave this machine
            if not self._may_send_for(les, r["id"])():
                if les.refused:
                    raise Refused(les.refused)
                return
        if not windows:
            self._settle(les, main["id"], "skipped", "no_moments")
            return
        body = self.payload(les, main, windows)
        if not body["candidates"]:
            failed = bool(les.provider_codes)
            self._settle(les, main["id"], "failed" if failed else "skipped",
                         "transcription_failed" if failed else "no_words")
            return
        self._live(les, main, len(windows))
        self.api.update("lesson_highlight_runs", {"session_id": f"eq.{les.sid}", "status": "in.(live,judging)"},
                        {"status": "judging", "moments": len(windows)})
        les.judge_tries += 1
        why = None
        try:
            res = self.api.function(JUDGE, body)
            if not isinstance(res, dict) or res.get("status") not in ("ready", "failed", "skipped"):
                why = "judge_bad_answer"
        except ApiError as e:
            why = "judge_network" if e.status == 0 else f"judge_http_{e.status}"
        if why is None:
            les.closed = True
            les.words.clear()
            self.log(f"{les.short} judged: {code(res.get('status'))}, {int(res.get('cards') or 0)} card(s) "
                     f"from {len(body['candidates'])} candidate(s)")
            self._drop_cache()
            return
        if les.judge_tries >= JUDGE_TRIES:
            self._settle(les, main["id"], "failed", why)
            self._drop_cache()
            return
        les.judge_next_ms = now + int(JUDGE_RETRY_S * 1000 * les.judge_tries)
        self.log(f"{les.short} judge call {les.judge_tries} failed ({why}); trying again")


# ---------------------------------------------------------------------------------------------------- the service
def signin() -> int:
    import supa
    f = use_own_session()
    supa.open_api()
    if not supa.remembered():
        print("The sealing key could not be used, so nothing was saved: the sign-in is NOT remembered on this machine.")
        return 1
    print(f"ok: the highlights service has its own sign-in ({f.name}); the nightly job's is untouched")
    return 0


SIGNIN_TRIES = 5


def open_session(transport=None, sleep=time.sleep):
    """The remembered sign-in of THIS service, refreshed. Unlike supa.open_api it never deletes the sealed file
    when the refresh fails (a dropped line at boot must not cost the owner a new sign-in) and never prompts: a
    service has no terminal. Returns an Api, or None (the caller exits; systemd starts it again a minute later)."""
    import supa
    url, key = supa.supabase_conf()
    s = supa.Session(url, key, transport or supa.http)
    old = supa.remembered()
    if not old:
        log("not signed in: run `sudo bash setup_oracle_vm.sh signin-highlights`")
        return None
    s.on_refresh = supa.remember
    for k in range(SIGNIN_TRIES):
        if s.sign_in_refresh(old):
            return supa.Api(s)
        if k + 1 < SIGNIN_TRIES:
            sleep(10.0 * (k + 1))
    log("the remembered sign-in was refused or the app could not be reached; if this goes on, run signin-highlights")
    return None


def run(once: bool = False) -> int:
    use_own_session()
    api = open_session()
    if api is None:
        return 1
    state = root() / "state"
    state.mkdir(parents=True, exist_ok=True)
    provs = build_providers(state)
    if not provs:
        log("no provider credentials (groq-key, cloudflare-ai): nothing can be transcribed")
        return 1
    log(f"highlights: {', '.join(p.name + ' ' + p.model for p in provs)}; every {int(POLL_S)} s")
    live = Live(api, provs)
    while True:
        t0 = time.time()
        try:
            live.tick()
        except Exception as e:  # noqa: BLE001 - a dropped line or a refused queue read: try again next look
            from supa import ApiError
            log(f"queue not read: {('http_' + str(e.status)) if isinstance(e, ApiError) else code(type(e).__name__, 30)}")
        if once:
            return 0
        time.sleep(max(1.0, POLL_S - (time.time() - t0)))


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    cmd = argv[0] if argv else "run"
    if cmd == "signin":
        return signin()
    if cmd in ("run", "once"):
        return run(once=cmd == "once")
    print("usage: highlights_live.py run | once | signin")
    return 2


if __name__ == "__main__":
    sys.exit(main())
