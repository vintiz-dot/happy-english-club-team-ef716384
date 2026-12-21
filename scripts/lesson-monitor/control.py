"""The lesson server's buttons in Admin > Control center (owner, 9 Dec 2026: "i want a real control center").

Beside "Update the server" (self_update.py) the page has five more buttons for this server, in the same shape:

  1. The page asks: ops_server_command_request (migration 20261210010000) records the ask. It is refused while this
     server works on a lesson, so a button never interrupts one.
  2. Here, between lessons (at the top of every --watch look, and once a minute while the loop waits):
     ops_server_command_take answers the ask as {id, command}; this service writes "<id> <command>" to
     <data>/control/request and goes on with its work.
  3. The helper (hec-monitor-control.path sees the file; hec-monitor-control.service runs server/control.sh as root,
     because this service may not restart anything) takes the request away at once and does exactly one of:
        restart_monitor  restart this service
        restart_backup   restart the backup copy (its database container and its sync service)
        fresh_copy       make the backup copy again from the start
        reboot           restart the whole server
        test_backup      test last night's backup (12 Dec 2026, the owner: "how can i test to see that i can run
                         the site safely if superbase goes down or locks me out?"): start hec-backup-retest.service,
                         which restores the newest copy kept on this server into a throwaway database, compares it
                         and runs the rebuild drill (standby/db_backup.py --retest). The helper answers as soon as
                         the test has started; the test's own result reaches Admin > Fix it later, through
                         backup_hook.py. It never connects to the main database.
     then writes <data>/control/result.json (the ask's id, ok, a short note code).
  4. This service (or its next run, after a restart or a reboot) sends that result to the page
     (ops_server_command_done) and removes the file.

The check-in says whether the helper is installed (detail.control), so the page offers the buttons only where they
work. A request the helper never took (it is not installed or not running) is taken back after HELPER_WAIT_S and
answered as failed ('helper_missing').

Nothing here ever stops the work: every error is swallowed, and said once in the log as a code.
"""
from __future__ import annotations

import json
import os
import re
import time
from pathlib import Path

SERVER = "lesson-monitor"
COMMANDS = ("restart_monitor", "restart_backup", "fresh_copy", "reboot", "test_backup", "run_backup", "sync_gdrive")
UNIT = Path("/etc/systemd/system/hec-monitor-control.path")
HELPER_WAIT_S = 10 * 60      # a request still there after this: the helper is not coming
RESULT_MAX_AGE_S = 24 * 3600
_ID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_SAID: set[str] = set()


def folder() -> Path:
    """<data>/control: the service's own data folder (HEC_EVAL_ROOT on the server: /var/lib/hec-monitor)."""
    return Path(os.environ.get("HEC_EVAL_ROOT") or "/var/lib/hec-monitor") / "control"


def ready(unit: Path | None = None, where: Path | None = None) -> bool:
    """Is the helper installed here (its path unit, and the folder it watches)? False on the laptop."""
    try:
        return (unit or UNIT).is_file() and (where or folder()).is_dir()
    except OSError:
        return False


def _once(log, code: str) -> None:
    if code not in _SAID:
        _SAID.add(code)
        log(f"control: {code} (said once)")


def _drop(f: Path) -> None:
    try:
        f.unlink()
    except OSError:
        pass


def _done(api, log, rid: str, ok: bool, note: str) -> bool:
    try:
        api.rpc("ops_server_command_done", {"p_id": rid, "p_ok": ok, "p_note": note})
        return True
    except Exception as e:  # noqa: BLE001 - kept for the next look
        _once(log, f"result not sent error_{type(e).__name__.lower()}")
        return False


def report(api, log, where: Path | None = None, now=time.time) -> bool:
    """Send what the helper left in result.json, then remove it. Returns whether something was sent."""
    f = (where or folder()) / "result.json"
    try:
        if not f.is_file() or f.is_symlink() or f.stat().st_size > 4096:
            return False
        body = json.loads(f.read_text(encoding="utf-8"))
        age = now() - f.stat().st_mtime
    except (OSError, ValueError):
        _drop(f)
        return False
    rid = str(body.get("request") or "") if isinstance(body, dict) else ""
    if not _ID.match(rid):
        _drop(f)
        return False
    ok = body.get("ok") is True
    note = re.sub(r"[^a-z0-9_]", "", str(body.get("note") or "").lower())[:40]
    if not _done(api, log, rid, ok, note):
        if age > RESULT_MAX_AGE_S:
            _drop(f)
        return False
    _drop(f)
    log(f"control {rid}: {'done' if ok else 'failed'}{(' ' + note) if note else ''}")
    return True


def take(api, log, server: str = SERVER) -> tuple[str, str] | None:
    """The waiting ask, now taken, as (id, command); None when there is none, or it cannot be asked."""
    try:
        t = api.rpc("ops_server_command_take", {"p_server": server})
    except Exception as e:  # noqa: BLE001 - no migration yet, a dropped line: the work goes on
        _once(log, f"not asked error_{type(e).__name__.lower()}")
        return None
    if not isinstance(t, dict):
        return None
    rid, cmd = str(t.get("id") or ""), str(t.get("command") or "")
    if not _ID.match(rid):
        return None
    if cmd not in COMMANDS:
        # A command this code does not know (a newer page): say so rather than leave it hanging.
        _done(api, log, rid, False, "unknown_command")
        return None
    return rid, cmd


def hand(log, rid: str, cmd: str, where: Path | None = None) -> bool:
    """Write the request for the helper ("<id> <command>"), in one step. False if it could not be written."""
    where = where or folder()
    try:
        tmp = where / ".request.tmp"
        tmp.write_text(f"{rid} {cmd}\n", encoding="utf-8")
        os.replace(tmp, where / "request")
    except OSError as e:
        log(f"control {rid}: could not ask the helper error_{type(e).__name__.lower()}")
        return False
    log(f"control {rid}: asked the helper to {cmd}")
    return True


def _stale(api, log, where: Path, now=time.time) -> bool:
    """A request is still there. True while the helper may yet take it; after HELPER_WAIT_S it is taken back and
    answered as failed, and False is returned (a new ask may be taken)."""
    req = where / "request"
    try:
        age = now() - req.stat().st_mtime
        line = req.read_text(encoding="utf-8")[:120].strip()
    except OSError:
        return False
    if age < HELPER_WAIT_S:
        return True
    _drop(req)
    rid = line.split(" ", 1)[0]
    log("control: the helper never took the request; taken back")
    if _ID.match(rid):
        _done(api, log, rid, False, "helper_missing")
    return False


def look(api, log, where: Path | None = None, now=time.time) -> None:
    """Between lessons: send a result the helper left; then, unless the helper still has a request, take an ask."""
    if not ready(where=where):
        return
    where = where or folder()
    report(api, log, where, now=now)
    if (where / "request").exists() and _stale(api, log, where, now=now):
        return
    t = take(api, log)
    if t and t[1] in ("sync_gdrive", "run_backup") and where is None:
        try:
            import gdrive_hook
            gdrive_hook.look(api, log)
        except Exception:  # noqa: BLE001
            pass
    if t and not hand(log, *t, where=where):
        _done(api, log, t[0], False, "helper_missing")
