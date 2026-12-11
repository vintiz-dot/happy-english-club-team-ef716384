"""The lesson monitor stores the nightly database backup this server made (10 Dec 2026).

standby/db_backup.py (root, hec-db-backup.timer, 03:23 Hanoi) leaves <data>/backup/YYYY-MM-DD.tar.gz and then
YYYY-MM-DD.json ({ok, bytes, sha256, monthly} or {ok: false, error}). Here, at every look of the watch, as the job
account (the one login the main database and the hec-files Worker already trust):

  ok      the file goes to the private R2 bucket hec-backups (daily/YYYY-MM-DD.tar.gz, and monthly/YYYY-MM.tar.gz
          on the 1st) through the Worker (supa.Api.store_backup), then ops_backup_note writes the row Admin > Fix it
          reads, then both files go. A file that cannot be sent is tried again at the next look; after GIVE_UP_S
          the night is written down as failed (the copy stays on the server, root's own folder).
  not ok  the reason is written down as it is.

A day already sent but not yet written down (the database did not answer) is not sent again: <day>.stored says so.
Nothing here ever stops the lesson work: every error is swallowed, and said once in the log as a code.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import time
from pathlib import Path

GIVE_UP_S = 12 * 3600
_DAY = re.compile(r"^(\d{4}-\d{2}-\d{2})\.json$")
_SAID: set[str] = set()


def folder() -> Path:
    return Path(os.environ.get("HEC_EVAL_ROOT") or "/var/lib/hec-monitor") / "backup"


def _once(log, code: str) -> None:
    if code not in _SAID:
        _SAID.add(code)
        log(f"backup: {code} (said once)")


def _drop(*files: Path) -> None:
    for f in files:
        try:
            f.unlink()
        except OSError:
            pass


def _plain(f: Path) -> bool:
    return f.is_file() and not f.is_symlink()


def keys_for(day: str, monthly: bool) -> list[str]:
    return [f"daily/{day}.tar.gz"] + ([f"monthly/{day[:7]}.tar.gz"] if monthly else [])


def _note(api, ok: bool, size, key, error, restore=None) -> None:
    args = {"p_ok": ok, "p_bytes": size, "p_key": key, "p_error": error}
    if isinstance(restore, dict):  # the nightly restore test (standby/restore_test.py; 5-argument note, 20261211193000)
        try:
            api.rpc("ops_backup_note", {**args, "p_restore": restore})
            return
        except Exception as e:  # noqa: BLE001: a database without the 5-argument note yet: note without it
            if "ops_backup_note" not in str(getattr(e, "message", "") or e) and getattr(e, "status", None) != 404:
                raise
    api.rpc("ops_backup_note", args)


def one(api, log, here: Path, day: str, now=time.time) -> str:
    """Handle one night's hand-over. Returns what happened: noted_ok, noted_failed, waiting, gave_up, bad."""
    info_f, file_f, sent_f = here / f"{day}.json", here / f"{day}.tar.gz", here / f"{day}.stored"
    try:
        info = json.loads(info_f.read_text(encoding="utf-8"))
        if not isinstance(info, dict):
            raise ValueError("not an object")
    except (OSError, ValueError):
        _drop(info_f, file_f, sent_f)
        _once(log, f"{day} hand-over unreadable; dropped")
        return "bad"

    if not info.get("ok"):
        _note(api, False, None, None, str(info.get("error") or "The backup stopped before it finished")[:500])
        _drop(info_f, file_f, sent_f)
        log(f"backup: {day} failed on the server; written down")
        return "noted_failed"

    size = info.get("bytes")
    keys = keys_for(day, bool(info.get("monthly")))
    if not _plain(sent_f):
        try:
            if not _plain(file_f):
                raise FileNotFoundError("the file is missing")
            data = file_f.read_bytes()
            sha = hashlib.sha256(data).hexdigest()
            if len(data) != size or sha != info.get("sha256"):
                _note(api, False, size, None, "The copy made on the lesson server was damaged before it was sent; "
                                              "it is made again tonight")
                _drop(info_f, file_f, sent_f)
                return "noted_failed"
            for k in keys:
                api.store_backup(k, data, sha)
        except Exception as e:  # noqa: BLE001: tried again at the next look, until GIVE_UP_S
            code = type(e).__name__ + ":" + str(getattr(e, "status", ""))
            age = now() - info_f.stat().st_mtime if info_f.exists() else GIVE_UP_S
            if age < GIVE_UP_S:
                _once(log, f"{day} not sent yet ({code}); tried again at the next look")
                return "waiting"
            why = str(getattr(e, "message", "") or e)[:200]
            _note(api, False, size, None, f"Made on the lesson server but not sent to Cloudflare for "
                                          f"{GIVE_UP_S // 3600} hours ({why}). A copy stays on the server.")
            _drop(info_f, file_f, sent_f)
            log(f"backup: {day} could not be sent ({code}); written down as failed")
            return "gave_up"
        sent_f.write_text(",".join(keys), encoding="utf-8")
        _drop(file_f)
    _note(api, True, size, keys[0], None, info.get("restore"))
    _drop(info_f, sent_f)
    log(f"backup: {keys[0]} stored in Cloudflare ({size} bytes)")
    return "noted_ok"


def look(api, log, where: Path | None = None, now=time.time) -> None:
    try:
        here = where or folder()
        if here.is_symlink() or not here.is_dir():
            return
        days = sorted(m.group(1) for f in here.iterdir() if (m := _DAY.match(f.name)) and _plain(f))
        for day in days:
            one(api, log, here, day, now)
    except Exception as e:  # noqa: BLE001: never stop the lesson work for the backup
        _once(log, f"look failed error_{type(e).__name__.lower()}:{getattr(e, 'status', '')}")
