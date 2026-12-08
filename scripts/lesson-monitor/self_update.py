"""The lesson server updates itself when Admin > Fix it asks (owner, 8 Dec 2026: "Yes" to an Update button).

The --watch service cannot replace its own code: it runs as hecmon and may write only /var/lib/hec-monitor
(ProtectSystem=strict). So the work is split:

  1. Admin > Fix it, "Update the server": ops_server_update_request (20261208220000) records an ask. It is refused
     while this server works on a lesson.
  2. Here, at the top of every --watch look, before any new work: ops_server_update_take answers the ask's id, and
     this service writes it to <data>/update/request, says 'working' (doing: update) and then waits, starting
     nothing, for the updater.
  3. The updater (hec-monitor-update.path sees the file; hec-monitor-update.service runs server/self_update.sh as
     root) downloads main's newest code from GitHub, stops this service, installs it with setup_oracle_vm.sh
     install, writes <data>/update/result.json and starts the service again.
  4. The new run, at its start, reads result.json and tells the page how it went (ops_server_update_done).

If the updater fails before it stops this service, it removes the request and leaves result.json: the wait ends,
the result is sent, and the work goes on with the old code. If no updater comes within HOLD_S, this service
removes the request itself and says so ('updater_missing'). The check-in says whether the updater is installed
(detail.updater), so the page offers the button only where it can work.

Nothing here ever stops the work: every error is swallowed, and said once in the log as a code.
"""
from __future__ import annotations

import json
import os
import re
import time
from pathlib import Path

SERVER = "lesson-monitor"
UNIT = Path("/etc/systemd/system/hec-monitor-update.path")
HOLD_S = 15 * 60       # how long the service waits for the updater before it gives up and goes on
LOOK_S = 5             # how often it looks whether the updater has taken the request
RESULT_MAX_AGE_S = 24 * 3600
_ID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_SAID: set[str] = set()


def folder() -> Path:
    """<data>/update: the service's own data folder (HEC_EVAL_ROOT on the server: /var/lib/hec-monitor)."""
    return Path(os.environ.get("HEC_EVAL_ROOT") or "/var/lib/hec-monitor") / "update"


def ready(unit: Path | None = None, where: Path | None = None) -> bool:
    """Is the updater installed here (its path unit, and the folder it watches)? False on the laptop."""
    try:
        return (unit or UNIT).is_file() and (where or folder()).is_dir()
    except OSError:
        return False


def _once(log, code: str) -> None:
    if code not in _SAID:
        _SAID.add(code)
        log(f"update: {code} (said once)")


def report(api, log, version: str | None, where: Path | None = None, now=time.time) -> bool:
    """Send what the updater left in result.json, then remove it. Returns whether something was sent."""
    f = (where or folder()) / "result.json"
    try:
        if not f.is_file() or f.stat().st_size > 4096:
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
    note = re.sub(r"[^a-z0-9_]", "", str(body.get("note") or ""))[:40]
    try:
        api.rpc("ops_server_update_done", {"p_id": rid, "p_ok": ok, "p_note": note, "p_version": version})
    except Exception as e:  # noqa: BLE001 - kept for the next look, unless it is a day old
        _once(log, f"result not sent error_{type(e).__name__.lower()}")
        if age > RESULT_MAX_AGE_S:
            _drop(f)
        return False
    _drop(f)
    log(f"update {rid}: {'done' if ok else 'failed'}{(' ' + note) if note else ''}")
    return True


def _drop(f: Path) -> None:
    try:
        f.unlink()
    except OSError:
        pass


def take(api, log, server: str = SERVER) -> str | None:
    """The waiting ask's id, now taken; None when there is none (or it cannot be asked)."""
    try:
        rid = api.rpc("ops_server_update_take", {"p_server": server})
    except Exception as e:  # noqa: BLE001 - no migration yet, a dropped line: the work goes on
        _once(log, f"not asked error_{type(e).__name__.lower()}")
        return None
    rid = str(rid or "")
    return rid if _ID.match(rid) else None


def hold(api, log, say, rid: str, version: str | None, where: Path | None = None,
         sleep=time.sleep, clock=time.monotonic) -> None:
    """Hand the ask to the updater and wait for it, starting nothing. The updater normally stops this service while
    it waits; this returns only when the updater failed early (its result is sent) or never came."""
    where = where or folder()
    req = where / "request"
    try:
        tmp = where / ".request.tmp"
        tmp.write_text(rid, encoding="utf-8")
        os.replace(tmp, req)
    except OSError as e:
        log(f"update {rid}: could not ask the updater error_{type(e).__name__.lower()}")
        _done(api, log, rid, False, "updater_missing", version)
        return
    say("working", doing="update")
    log(f"update {rid}: asked the updater, waiting")
    end = clock() + HOLD_S
    while clock() < end:
        sleep(LOOK_S)
        if not req.exists():
            # The updater ended without stopping this service: it failed before installing.
            if not report(api, log, version, where):
                _done(api, log, rid, False, "no_answer", version)
            say("idle")
            return
    _drop(req)
    log(f"update {rid}: no updater came in {HOLD_S // 60} minutes")
    _done(api, log, rid, False, "updater_missing", version)
    say("idle")


def _done(api, log, rid, ok, note, version) -> None:
    try:
        api.rpc("ops_server_update_done", {"p_id": rid, "p_ok": ok, "p_note": note, "p_version": version})
    except Exception as e:  # noqa: BLE001
        _once(log, f"result not sent error_{type(e).__name__.lower()}")


def look(api, log, say, version: str | None, sleep=time.sleep, clock=time.monotonic) -> None:
    """At the top of a --watch look: send a result left by the updater; then take an ask, if any, and wait."""
    if not ready():
        return
    report(api, log, version)
    rid = take(api, log)
    if rid:
        hold(api, log, say, rid, version, sleep=sleep, clock=clock)
