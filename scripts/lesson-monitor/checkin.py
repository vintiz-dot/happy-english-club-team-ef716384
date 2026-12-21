"""The lesson server says it is alive (owner, 8 Dec 2026: "i need every fix available through the app").

Admin > Fix it could not tell a stopped server from a slow one, nor which code it runs: the owner had to ask. Now the
--watch loop calls ops_server_checkin (migration 20261208160000) as it goes: 'idle' before each wait, 'working' with
the recording when it starts a lesson (a lesson takes 1-2 hours, so the page allows that long), 'stopping' when the
kill switch stops it. The row also names the code it runs (CODE_VERSION, stamped by `git archive`, which is how
push_to_vm.ps1 sends the code, and the fingerprint of its files, detail.code, which the page compares with main's)
and the account it signs in with: Fix it hands a Lark mic to that account when the
laptop had begun it in parts ("Someone else is adding transmitter N", Mars, 7 Dec 2026). detail.updater says the
updater is installed here (self_update.py), so Fix it offers its "Update the server" button only where it works.
detail.control says the same of the control helper (control.py, 9 Dec 2026), and detail.vm carries this machine's
own figures for Admin > Control center (vitals(): load, cores, memory, swap, disk, uptime), read at most every
VITALS_EVERY_S.

A check-in never stops the work: every error is swallowed, and said once in the log as a code.
"""
from __future__ import annotations

import hashlib
import os
import shutil
import time
from datetime import datetime, timezone
from pathlib import Path

SERVER = "lesson-monitor"
EVERY_S = 60  # the same state is sent at most once a minute; a change of state is sent at once
VITALS_EVERY_S = 120  # this machine's figures are read again at most this often
CODE_ROOT = Path(__file__).resolve().parent


def code_version(root: Path = CODE_ROOT) -> str | None:
    """'<commit> <commit time>' from CODE_VERSION (`git archive` fills it in), else the checkout's HEAD, else None."""
    try:
        v = (root / "CODE_VERSION").read_text(encoding="utf-8").strip()
        if v and not v.startswith("$Format"):
            return v[:80]
    except OSError:
        pass
    # A git checkout (the file is not filled in there): read HEAD without running git.
    for up in [root, *root.parents][:4]:
        head = up / ".git" / "HEAD"
        try:
            ref = head.read_text(encoding="utf-8").strip()
        except OSError:
            continue
        if not ref.startswith("ref: "):
            return ref[:40] or None
        name = ref[5:]
        try:
            return (up / ".git" / name).read_text(encoding="utf-8").strip()[:40] or None
        except OSError:
            pass
        try:
            for line in (up / ".git" / "packed-refs").read_text(encoding="utf-8").splitlines():
                if line.endswith(" " + name):
                    return line.split(" ", 1)[0][:40]
        except OSError:
            pass
        return None
    return None


def _keep(rel: str) -> bool:
    """Not tests, notes, the version stamp, or what running leaves (__pycache__, .pytest_cache, any hidden folder)."""
    dirs = rel.split("/")[:-1]
    return (not any(d in ("tests", "__pycache__") or d.startswith(".") for d in dirs)
            and not rel.endswith((".md", ".pyc")) and rel != "scripts/lesson-monitor/CODE_VERSION")


def code_hash(root: Path = CODE_ROOT) -> str | None:
    """The fingerprint of the code this server runs, or None if it cannot be read (8 Dec 2026).

    The same as scripts/code-hash.mjs makes from the repo for part "server", which the website's build carries, so
    Admin > Fix it can say whether the server runs main's code: every file under scripts/lesson-monitor (less tests,
    notes, caches, hidden folders and CODE_VERSION) plus scripts/lesson-eval/common.py, sorted by path from the repo root; for each the
    line "<path>\0<sha256 of its bytes, CRLF read as LF>\n"; the sha256 of the lines; its first 12 characters.
    """
    try:
        base = root.parent.parent
        files = []
        for p in root.rglob("*"):
            if p.is_file():
                rel = p.relative_to(base).as_posix()
                if _keep(rel):
                    files.append((rel, p))
        common = base / "scripts" / "lesson-eval" / "common.py"
        if common.is_file():
            files.append(("scripts/lesson-eval/common.py", common))
        if not files:
            return None
        lines = "".join(f"{rel}\0{hashlib.sha256(p.read_bytes().replace(b'\r\n', b'\n')).hexdigest()}\n"
                        for rel, p in sorted(files, key=lambda f: f[0]))
        return hashlib.sha256(lines.encode("utf-8")).hexdigest()[:12]
    except (OSError, ValueError):
        return None


def _updater_ready() -> bool:
    try:
        import self_update
        return self_update.ready()
    except Exception:  # noqa: BLE001 - never stops the work
        return False


def _control_ready() -> bool:
    try:
        import control
        return control.ready()
    except Exception:  # noqa: BLE001 - never stops the work
        return False


def _gdrive_ready() -> bool:
    try:
        return (Path("/etc/systemd/system/hec-backup-gdrive.service").is_file()
                and bool(shutil.which("age")) and bool(shutil.which("rclone")))
    except Exception:  # noqa: BLE001
        return False


def vitals(proc: Path = Path("/proc"), disk: str = "/") -> dict:
    """This machine's own figures for Admin > Control center (9 Dec 2026), small and rounded; {} where unreadable.

    load: the 1-minute load average; cores; mem_mb / mem_free_mb: memory and what is free for new work
    (MemAvailable); swap_mb: swap in use; disk_gb / disk_free_gb: the system disk; up_s: seconds since it started.
    """
    out: dict = {}
    try:
        out["load"] = round(float((proc / "loadavg").read_text().split()[0]), 2)
    except (OSError, ValueError, IndexError):
        pass
    cores = os.cpu_count()
    if cores:
        out["cores"] = cores
    try:
        mem = {}
        for line in (proc / "meminfo").read_text().splitlines():
            name, _, rest = line.partition(":")
            if name in ("MemTotal", "MemAvailable", "SwapTotal", "SwapFree"):
                mem[name] = int(rest.split()[0])  # kB
        if "MemTotal" in mem and "MemAvailable" in mem:
            out["mem_mb"] = mem["MemTotal"] // 1024
            out["mem_free_mb"] = mem["MemAvailable"] // 1024
        if "SwapTotal" in mem and "SwapFree" in mem:
            out["swap_mb"] = max(0, mem["SwapTotal"] - mem["SwapFree"]) // 1024
    except (OSError, ValueError, IndexError):
        pass
    try:
        st = os.statvfs(disk)
        out["disk_gb"] = round(st.f_blocks * st.f_frsize / 1e9, 1)
        out["disk_free_gb"] = round(st.f_bavail * st.f_frsize / 1e9, 1)
    except (OSError, ValueError):
        pass
    try:
        out["up_s"] = int(float((proc / "uptime").read_text().split()[0]))
    except (OSError, ValueError, IndexError):
        pass
    return out


class Checkin:
    def __init__(self, api, log=print, clock=time.monotonic, server: str = SERVER):
        self.api, self.log, self.clock, self.server = api, log, clock, server
        self.version = code_version()
        self.code = code_hash()
        self.updater = _updater_ready()
        self.control = _control_ready()
        self.gdrive = _gdrive_ready()
        self.started_at = datetime.now(timezone.utc).isoformat()
        self._vm: dict = {}
        self._vm_at = None
        self._last: tuple[str, str] | None = None
        self._at = None
        self._failed = False

    def send(self, state: str, detail: dict | None = None) -> bool:
        """Say where the server is. Returns whether it was sent; never raises."""
        key = (state, repr(sorted((detail or {}).items())))
        now = self.clock()
        if self._last == key and self._at is not None and now - self._at < EVERY_S:
            return False
        if self._vm_at is None or now - self._vm_at >= VITALS_EVERY_S:
            try:
                self._vm = vitals()
            except Exception:  # noqa: BLE001 - the figures are a nicety; the check-in still goes
                self._vm = {}
            self._vm_at = now
        try:
            self.api.rpc("ops_server_checkin", {
                "p_server": self.server, "p_version": self.version, "p_started_at": self.started_at,
                "p_state": state, "p_detail": {**(detail or {}), **({"code": self.code} if self.code else {}),
                                                **({"updater": True} if self.updater else {}),
                                                **({"control": True} if self.control else {}),
                                                **({"gdrive": True} if self.gdrive else {}),
                                                **({"vm": self._vm} if self._vm else {})}})
        except Exception as e:  # noqa: BLE001 - no migration yet, a dropped line: the work goes on
            if not self._failed:
                self._failed = True
                self.log(f"checkin: not sent error_{type(e).__name__.lower()} (said once)")
            return False
        if self._failed:
            self._failed = False
            self.log("checkin: sent again")
        self._last, self._at = key, now
        return True
