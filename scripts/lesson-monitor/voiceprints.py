"""Children's voiceprints, on this laptop only (owner, 24 Nov 2026; design Option B).

A voiceprint is a list of ECAPA voice embeddings (192 numbers each) of one child, made
from moments the teacher marked as that child (a tap on the speaking board) and from
voice groups the teacher named in the app. Numbers only: no audio is kept here, and a
voice cannot be rebuilt from them. They are still a child's biometric data, so:

  * they never leave this laptop: nothing in this file talks to the network, and the
    database only ever hears a suggestion's child id and score;
  * each file is encrypted with Windows DPAPI for the signed-in Windows user, so a copy
    of the folder is unreadable on another computer or account;
  * only a child whose voiceprint consent stands (lesson_monitor_voiceprint_allowed) has
    one: sync_allowed() deletes every other on each start and between lessons, with the vectors the sealed
    lesson files hold as that child's (scrub_withdrawn);
  * one command deletes one child's (`voice_admin.py delete --student ID`) or all
    (`voice_admin.py delete --all --yes`).

Every sample carries where it came from (recording, group, source), so a teacher's
corrected answer takes the wrong samples back out (remove_tag).

Several speaker models run side by side (24 Nov 2026), so a child has one voiceprint file PER
MODEL: ECAPA keeps the original name <student id>.vp (nothing migrated, nothing lost), every
other model is <student id>.<model>.vp. A sample's vector only means something to its model,
so the files never mix.

Files: pilot\\voiceprints\\<student id>[.<model>].vp, pending\\<recording id>.vp (a lesson's group
embeddings for every model, plus each model's hidden guess, kept until the teacher answers or
30 days), calibration.jsonl (ids, scores and whether the teacher agreed, one row per model;
no embeddings).
"""
from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path

import numpy as np

import pilot_common as pc

MODEL = "ecapa-voxceleb"
DEFAULT_MODEL = "ecapa"  # the file name without a model suffix
MAGIC = b"HECVP1\n"
MAX_SAMPLES = 120        # the newest are kept; a child's voice changes over a school year
PENDING_DAYS = 30        # as long as a report is kept


# ------------------------------------------------------------------ encryption
import seal  # noqa: E402  (Windows DPAPI on the laptop; the systemd credential key on the Linux server)

CODEC = None  # tests put a stand-in here; production uses seal.codec and nothing else


def codec():
    global CODEC
    if CODEC is None:
        CODEC = seal.codec("hec-voiceprint")
    return CODEC


def write_atomic(path: Path, data: bytes | str) -> None:
    """Write a file whole or not at all (10 Dec 2026, engine review): the data goes to <name>.tmp beside it, then
    replaces the file in one step. Written in place, a crash or a full disk half way left a broken file: a voiceprint
    that no longer opened (the child dropped out of every comparison), an auto-teach breaker that read as never
    tripped (auto-teach on again), a withdrawn child forgotten before their vectors were scrubbed."""
    p = pc.out(path)
    tmp = p.with_name(p.name + ".tmp")
    try:
        if isinstance(data, str):
            tmp.write_text(data, encoding="utf-8")
        else:
            tmp.write_bytes(data)
        os.replace(tmp, p)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def _write(path: Path, obj) -> None:
    write_atomic(path, MAGIC + codec().protect(json.dumps(obj, separators=(",", ":")).encode()))


def _read(path: Path):
    raw = path.read_bytes()
    if not raw.startswith(MAGIC):
        raise ValueError("not a voiceprint file")
    return json.loads(codec().unprotect(raw[len(MAGIC):]).decode())


# ------------------------------------------------------------------ places
def vp_dir() -> Path:
    return pc.sub("voiceprints")


def pending_dir() -> Path:
    return vp_dir() / "pending"


def calibration_file() -> Path:
    return vp_dir() / "calibration.jsonl"


def _check_model(model: str) -> str:
    if not model or any(ch not in "abcdefghijklmnopqrstuvwxyz0123456789_" for ch in model):
        raise ValueError("a model name")
    return model


def _path(student_id: str, model: str = DEFAULT_MODEL) -> Path:
    if not student_id or any(ch not in "0123456789abcdef-" for ch in student_id.lower()):
        raise ValueError("a student id")
    _check_model(model)
    return vp_dir() / (f"{student_id.lower()}.vp" if model == DEFAULT_MODEL else f"{student_id.lower()}.{model}.vp")


def _parse(p: Path) -> tuple[str, str]:
    """(student id, model) of a voiceprint file name."""
    stem = p.name[:-3] if p.name.endswith(".vp") else p.name
    sid, _, model = stem.partition(".")
    return sid.lower(), (model or DEFAULT_MODEL)


def _files() -> list[Path]:
    return sorted(vp_dir().glob("*.vp")) if vp_dir().exists() else []


def _left_over(sid: str) -> list[Path]:
    """A child's <id>[.<model>].vp.tmp: a write killed before its rename (write_atomic). Still a child's vectors."""
    return [p for p in vp_dir().glob("*.vp.tmp") if _parse(p.with_suffix(""))[0] == sid] if vp_dir().exists() else []


# ------------------------------------------------------------------ one child
@dataclass
class Voiceprint:
    student_id: str
    samples: list = field(default_factory=list)  # {"e": [floats], "s": seconds, "src": "tap"|"answer", "rid", "g"}
    model: str = DEFAULT_MODEL

    def seconds(self) -> float:
        return float(sum(x.get("s", 0) for x in self.samples))

    def centroid(self) -> np.ndarray | None:
        if not self.samples:
            return None
        m = np.array([x["e"] for x in self.samples], dtype=np.float64)
        w = np.array([max(0.5, float(x.get("s", 1))) for x in self.samples])
        c = (m * w[:, None]).sum(axis=0)
        n = np.linalg.norm(c)
        return c / n if n else None


def load(student_id: str, model: str = DEFAULT_MODEL) -> Voiceprint | None:
    p = _path(student_id, model)
    if not p.exists():
        return None
    d = _read(p)
    return Voiceprint(d["student_id"], d.get("samples", []), model)


def load_every() -> list[Voiceprint]:
    """Every child's voiceprint of every model."""
    out = []
    for p in _files():
        try:
            d = _read(p)
            out.append(Voiceprint(d["student_id"], d.get("samples", []), _parse(p)[1]))
        except (ValueError, OSError, KeyError):
            pc.log(f"voiceprints: {p.name} could not be read; left as it is")
    return out


def load_all(model: str = DEFAULT_MODEL) -> dict[str, Voiceprint]:
    return {vp.student_id: vp for vp in load_every() if vp.model == model}


MAX_AUTO_SHARE = 0.5     # samples a daily reading taught by itself (src "auto") are at most half of a print


def capped(samples: list) -> list:
    """The samples a print keeps: the newest MAX_SAMPLES, but when over the cap the oldest AUTO samples go first
    (a print must never become mostly the engine's own decisions), and auto samples stay at most MAX_AUTO_SHARE of
    what is kept. With no auto sample this is exactly "the newest MAX_SAMPLES", as before."""
    out = list(samples)
    if len(out) > MAX_SAMPLES:
        drop = len(out) - MAX_SAMPLES
        gone = set([i for i, x in enumerate(out) if x.get("src") == "auto"][:drop])
        out = [x for i, x in enumerate(out) if i not in gone][-MAX_SAMPLES:]
    # auto <= half of what is kept  <=>  auto <= the other samples; the oldest auto samples go
    autos = [i for i, x in enumerate(out) if x.get("src") == "auto"]
    others = len(out) - len(autos)
    if len(autos) > others:
        gone = set(autos[: len(autos) - others])
        out = [x for i, x in enumerate(out) if i not in gone]
    return out


def save(vp: Voiceprint) -> None:
    _write(_path(vp.student_id, vp.model),
           {"student_id": vp.student_id, "model": MODEL if vp.model == DEFAULT_MODEL else vp.model,
            "samples": capped(vp.samples)})


def channel(x: dict) -> str:
    """Where a sample was heard: "lark" (a child's own Lark mic) or "room" (the S500 room mic; every sample saved
    before 1 Dec 2026, when samples began to say, came from there or from a tap)."""
    return "lark" if x.get("ch") == "lark" else "room"


def channel_of(pending: dict, lark_engine: bool = False) -> str:
    """The channel of a lesson's pending groups: the file's own "ch" (since 1 Dec 2026), else the Lark engine's
    record of the recording, else the room mic."""
    ch = (pending or {}).get("ch")
    if ch in ("lark", "room"):
        return ch
    return "lark" if lark_engine else "room"


def _now_iso() -> str:
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def add(student_id: str, items: list[tuple], src: str, rid: str, group: str | None = None,
        model: str = DEFAULT_MODEL, day: str | None = None, ch: str | None = None) -> int:
    """Add samples to one child's voiceprint of one model; the same lesson's earlier samples of the same kind are replaced.
    items: (vector, seconds) or (vector, seconds, part) - part "read" / "talk" / "script" for a voice roll call or a
    daily reading (rollcall.py), kept as "c" so each condition stays its own sample. day: the lesson's date
    (YYYY-MM-DD), kept as "d" (30 Nov 2026: a print whose newest sample is old is renewed; samples saved before then
    carry no date). src: "tap" (old engine), "answer" (a teacher's answer), "auto" (a daily reading the engine taught
    by itself, autoteach.py) or "roll" (a clean voice roll call that taught by itself, 10 Dec 2026: the child is known
    by the teacher's tap and their own mic, so it is not held to the auto share in capped). ch: "lark" / "room" (1 Dec 2026), kept as "ch"; "t" is when it was learned (UTC)."""
    if not items:
        return 0
    vp = load(student_id, model) or Voiceprint(student_id, model=model)
    vp.samples = [x for x in vp.samples if not (x.get("rid") == rid and x.get("g") == group and x.get("src") == src)]
    t = _now_iso()
    added = 0
    for it in items:
        vec, secs = it[0], it[1]
        v = np.asarray(vec, dtype=np.float64)
        n = np.linalg.norm(v)
        # 10 Dec 2026 (engine review): a NaN vector has a NaN norm, which `if n` let through; stored, it made the
        # child's score NaN in every later lesson (np.sort puts NaN first once reversed), so the child dropped out of
        # the comparison and a classmate could be named in their place. Skipped like a zero vector.
        if n and np.isfinite(n) and np.isfinite(float(secs)):
            added += 1
            smp = {"e": [round(float(a), 5) for a in v / n], "s": round(float(secs), 2), "src": src, "rid": rid, "g": group}
            if len(it) > 2 and it[2]:
                smp["c"] = str(it[2])
            if day:
                smp["d"] = str(day)[:10]
            if ch in ("lark", "room"):
                smp["ch"] = ch
            smp["t"] = t
            vp.samples.append(smp)
    save(vp)
    return added


UNTRAIN_MARGIN_S = 60.0   # a sample learned this soon after a taken-back answer's tombstone may still be the old one


def _learned_after(x: dict, before) -> bool:
    """True when sample x was learned clearly after `before` (a tombstone's time): a newer answer, kept."""
    if not before or not x.get("t"):
        return False
    from datetime import datetime, timedelta
    try:
        b = datetime.fromisoformat(str(before).replace("Z", "+00:00"))
        t = datetime.fromisoformat(str(x["t"]).replace("Z", "+00:00"))
        return t >= b + timedelta(seconds=UNTRAIN_MARGIN_S)
    except (ValueError, TypeError):
        return False


def remove_tag(rid: str, group: str, before=None) -> int:
    """Take one voice group's samples back out of every voiceprint of every model (a teacher changed the answer).
    before: a tombstone's time; samples learned clearly after it (a newer answer to the same group) stay. Without it
    every sample of the group goes (unsure is removed: precision first)."""
    n = 0
    for vp in load_every():
        keep = [x for x in vp.samples if not (x.get("rid") == rid and x.get("g") == group and not _learned_after(x, before))]
        if len(keep) != len(vp.samples):
            n += len(vp.samples) - len(keep)
            vp.samples = keep
            save(vp)
    return n


def remove_source(rid: str, srcs: tuple) -> int:
    """Take every sample one lesson gave by the given routes (src "auto" and "roll": what it taught by itself) back
    out of every voiceprint of every model. For a lesson made again: its new groups replace the old ones."""
    n = 0
    for vp in load_every():
        keep = [x for x in vp.samples if not (x.get("rid") == rid and x.get("src") in srcs)]
        if len(keep) != len(vp.samples):
            n += len(vp.samples) - len(keep)
            vp.samples = keep
            save(vp)
    return n


def delete(student_id: str) -> bool:
    """One child's voiceprints, every model."""
    _path(student_id)  # validates the id
    gone = False
    for p in _files():
        if _parse(p)[0] == student_id.lower():
            p.unlink(missing_ok=True)
            gone = True
    for p in _left_over(student_id.lower()):
        p.unlink(missing_ok=True)
    return gone


def delete_all() -> int:
    """Every voiceprint, every pending group and the calibration log. Returns files deleted."""
    n = 0
    for p in pc.files_under(vp_dir()) if vp_dir().exists() else []:
        p.unlink(missing_ok=True)
        n += 1
    return n


def sync_allowed(allowed: set[str]) -> int:
    """Delete the voiceprints (every model) of every child whose voiceprint consent does not stand, and the voice
    vectors the sealed lesson files hold as that child's (scrub_withdrawn). Returns how many voiceprint files."""
    allowed = {a.lower() for a in allowed}
    n = 0
    gone = set()
    for p in _files():
        sid = _parse(p)[0]
        if sid not in allowed:
            p.unlink(missing_ok=True)
            n += 1
            gone.add(sid)
    for p in vp_dir().glob("*.vp.tmp") if vp_dir().exists() else []:
        if _parse(p.with_suffix(""))[0] not in allowed:
            p.unlink(missing_ok=True)
    if gone:
        _note_withdrawn(gone)
    scrub_withdrawn()
    return n


# ------------------------------------------------------------------ a withdrawn child's vectors in the lesson files
def withdrawn_file() -> Path:
    return vp_dir() / "withdrawn.json"


def _note_withdrawn(ids: set[str]) -> None:
    """Children whose prints were just deleted: their vectors in the sealed lesson files are scrubbed next (kept in
    this list until that is done, so a crash in between does not forget them). Ids only."""
    p = withdrawn_file()
    have = set()
    if p.exists():
        try:
            have = set(json.loads(p.read_text(encoding="utf-8")) or [])
        except ValueError:
            have = set()
    write_atomic(p, json.dumps(sorted(have | {i.lower() for i in ids})))


def _scrub_doc(d: dict, ids: set[str]) -> bool:
    """Take a withdrawn child's identified voice data out of one sealed lesson file, in place. A segment or a voice
    group named as, guessed as, or read by the child loses its embeddings, its per-child scores and its guesses; in
    every other segment the child's own score and z are removed. Ids of other kinds (the tapped child of a reading,
    "auto") stay: they are not voice data. Returns whether anything changed."""
    changed = False

    def refers(x: dict) -> bool:
        return (x.get("named") in ids or x.get("student") in ids or x.get("auto") in ids
                or any(isinstance(gs, dict) and gs.get("best") in ids for gs in (x.get("guess") or {}).values()))
    for sg in d.get("segs") or []:
        if refers(sg):
            for k in ("es", "scores", "z", "guess"):
                if sg.pop(k, None) is not None:
                    changed = True
            if sg.get("named") is not None:
                sg["named"] = None
                changed = True
            continue
        for k in ("scores", "z"):
            for m, by in (sg.get(k) or {}).items():
                if isinstance(by, dict):
                    for c in [c for c in by if c in ids]:
                        by.pop(c, None)
                        changed = True
    for g in (d.get("groups") or {}).values():
        if isinstance(g, dict) and refers(g):
            for k in ("e", "es", "parts", "guess"):
                if g.pop(k, None) is not None:
                    changed = True
    return changed


def scrub_withdrawn() -> int:
    """Review F7 (1 Dec 2026): the sealed lesson files (pending/<rid>.vp, pending/<rid>.segs.vp) keep each segment's
    embeddings for 30 days beside the child it was named as; a child whose consent is withdrawn must not keep
    identified voice vectors there. Scrubs every listed child from every lesson file, then clears the list. Returns
    how many files changed."""
    p = withdrawn_file()
    if not p.exists():
        return 0
    try:
        ids = {str(i).lower() for i in (json.loads(p.read_text(encoding="utf-8")) or [])}
    except ValueError:
        ids = set()
    n = 0
    for f in sorted(pending_dir().glob("*.vp")) if ids and pending_dir().exists() else []:
        try:
            d = _read(f)
        except (ValueError, OSError):
            continue
        if _scrub_doc(d, ids):
            _write(f, d)
            n += 1
    p.unlink(missing_ok=True)
    return n


def centroids(allowed: set[str] | None = None, min_seconds: float = 0.0, model: str = DEFAULT_MODEL) -> dict[str, np.ndarray]:
    out = {}
    for sid, vp in load_all(model).items():
        if (allowed is None or sid in allowed) and vp.seconds() >= min_seconds:
            c = vp.centroid()
            if c is not None:
                out[sid] = c
    return out


# ------------------------------------------------------------------ a lesson's groups, until answered
PENDING_EXTRAS = ("kind", "eligible", "auto", "wait", "detail", "student")


def save_pending(rid: str, session_date: str, groups: dict, shown_model: str = DEFAULT_MODEL, ch: str | None = None,
                 cal: str | None = None) -> None:
    """groups: {key: (vector, seconds)} or {key: (vector, seconds, extra)}. extra holds
    "vecs" {model: vector}, "guess" {model: {best, score, second}}, "blind" (a suggestion was held back on
    purpose) and "shown" (a suggestion was sent to the database). A plain (vector, seconds) is one ECAPA vector.
    Since 1 Dec 2026 also (sealed here, never sent): "kind" (voice / enrol / roll_call / reading), and for a daily
    reading the auto-teach decision: "eligible" (it would have taught itself; a check sends it to the teacher, like a
    blind group), "auto" (the child it taught), "wait" (the code), "detail" (numbers), "student" (the tapped child).
    ch: the lesson's channel ("lark" for the Lark engine, "room" for the old one), kept for the samples it teaches."""
    out = {}
    for k, v in groups.items():
        vec, secs = v[0], v[1]
        x = v[2] if len(v) > 2 else {}
        vecs = dict(x.get("vecs") or {DEFAULT_MODEL: vec})
        d = {"s": round(float(secs), 2),
             "es": {m: [round(float(a), 5) for a in e] for m, e in vecs.items()},
             "guess": x.get("guess") or {}, "blind": bool(x.get("blind")), "shown": bool(x.get("shown"))}
        if DEFAULT_MODEL in vecs:
            d["e"] = d["es"][DEFAULT_MODEL]   # the pre-multi-model layout, still read by older code
        # a voice roll call's group (rollcall.py): one vector per part per model, learned as one sample each
        parts = [p for p in (x.get("parts") or []) if p.get("vecs")]
        if parts:
            d["parts"] = [{"c": p.get("part"), "s": round(float(p.get("seconds") or 0), 2),
                           "es": {m: [round(float(a), 5) for a in e] for m, e in p["vecs"].items()}} for p in parts]
        for key in PENDING_EXTRAS:
            if x.get(key) not in (None, False, "", {}):
                d[key] = x[key]
        out[k] = d
    doc = {"rid": rid, "session_date": session_date, "shown_model": shown_model, "groups": out}
    if ch in ("lark", "room"):
        doc["ch"] = ch
    if cal:   # the calibration's version and mode at lesson time ("v3:shadow", "raw"), copied into its answers' rows
        doc["cal"] = str(cal)[:24]
    _write(pending_dir() / f"{rid}.vp", doc)


def update_pending(rid: str, key: str, **fields) -> bool:
    """Set fields on one pending group (e.g. "auto": the child a reading taught). False when there is no such group."""
    p = pending_dir() / f"{rid}.vp"
    if not p.exists():
        return False
    d = _read(p)
    g = (d.get("groups") or {}).get(key)
    if g is None:
        return False
    for k, v in fields.items():
        if v is None:
            g.pop(k, None)
        else:
            g[k] = v
    _write(p, d)
    return True


def group_vectors(g: dict) -> dict[str, list]:
    """{model: vector} of one pending group, old files (one ECAPA vector "e") included."""
    es = dict(g.get("es") or {})
    if "e" in g and DEFAULT_MODEL not in es:
        es[DEFAULT_MODEL] = g["e"]
    return es


def group_samples(g: dict) -> dict[str, list[tuple]]:
    """{model: [(vector, seconds, part)]} to learn from one answered pending group: one per part for a voice roll
    call, else the group's one vector per model."""
    parts = [p for p in (g.get("parts") or []) if p.get("es") and float(p.get("s") or 0) > 0]
    if not parts:
        return {m: [(np.array(v), g.get("s", 0), None)] for m, v in group_vectors(g).items()}
    out: dict[str, list[tuple]] = {}
    for p in parts:
        for m, v in p["es"].items():
            out.setdefault(m, []).append((np.array(v), float(p["s"]), p.get("c")))
    return out


def load_pending(rid: str) -> dict:
    p = pending_dir() / f"{rid}.vp"
    return _read(p) if p.exists() else {}


def expire_pending(today: date, keep_days: int = PENDING_DAYS) -> int:
    n = 0
    import time
    for p in pending_dir().glob("*.tmp") if pending_dir().exists() else []:
        try:   # a write killed before its rename (write_atomic): a lesson's vectors, gone after an hour
            if time.time() - p.stat().st_mtime > 3600:
                p.unlink(missing_ok=True)
        except OSError:
            pass
    for p in sorted(pending_dir().glob("*.vp")) if pending_dir().exists() else []:
        try:
            d = date.fromisoformat(_read(p).get("session_date", "1970-01-01"))
        except (ValueError, OSError):
            d = date(1970, 1, 1)
        if d < today - timedelta(days=keep_days):
            p.unlink(missing_ok=True)
            n += 1
    return n


def note_calibration(row: dict) -> None:
    """One line per teacher answer to a suggestion: ids, the score, agreed or not. No embedding."""
    with pc.out(calibration_file()).open("a", encoding="utf-8") as f:
        f.write(json.dumps(row, separators=(",", ":")) + "\n")


def read_calibration() -> list[dict]:
    p = calibration_file()
    if not p.exists():
        return []
    return [json.loads(x) for x in p.read_text(encoding="utf-8").splitlines() if x.strip()]
