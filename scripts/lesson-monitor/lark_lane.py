"""Lark mics are added beside the report, not after it (owner, 10 Dec 2026: "uploading is more important than
transcribing").

Until now nightly --watch did one thing at a time: Lark files the laptop sent whole became mic tracks (lark_raw.py)
only at the top of a look, and a look that found a lesson then made its whole report first. On 10 Dec 2026 Venus's
transmitters 2 and 3 were in storage at 21:39 and 21:51 Hanoi and were added at 22:29 and 22:33, because a report
had been running since 21:30; Jupiter's transmitter 3 waited the same way. The teacher saw "uploaded" and nothing
moving for 40 to 50 minutes.

This lane is one more thread of the same service. It looks for waiting files every LOOK_S seconds and makes their
tracks with the same lark_raw.run, whatever the main thread is doing. Nothing about a track changes: the same
claim (lark_raw_claim: one taker per row), the same parts, the same server checks, the same "too soon" wait.

What keeps it safe:
  - One row at a time is taken by one taker: the claim is the database's. The main loop no longer makes tracks
    while the lane is alive, and takes the work back if the lane ever died (nightly._lark_raw).
  - Stopping: the service is stopped by the updater, by Admin > Control center and by a reboot (SIGTERM). A row
    killed in the middle stays 'processing' and is only taken again 2 hours later, so nightly asks the lane to
    stop first (stop()): lark_raw sees it before the next 4-minute part, puts the row back in line with the parts
    already added, and the next start carries on from them.
  - The kill switch (the STOP file) stops it like everything else.
  - It never ends the service: every error of a look is logged by its type and the lane looks again.
  - The sign-in is shared with the main thread; supa.Session refreshes its token under a lock.

A report that began before a late mic was added is made without it and redone by the database's own late-mics
job (migration 20261210090000), as before. Logs carry ids, counts and codes only.
"""
from __future__ import annotations

import threading

LOOK_S = 60          # how often the lane looks for files that are up
STOP_WAIT_S = 60     # how long a stopping service waits for the part in hand (systemd allows 90 s)


class Lane:
    """The thread that makes mic tracks from whole files while the main loop does anything else."""

    def __init__(self, api, log=print, stopped=lambda: False, raw=None, look_s: float = LOOK_S):
        if raw is None:
            import lark_raw as raw
        self.api, self.log, self.raw, self.look_s = api, log, raw, look_s
        self._kill = stopped
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self.made = 0            # tracks made since the start
        self.busy = False        # a look found rows and is making them

    # ------------------------------------------------------------ the main thread's side
    def start(self) -> "Lane":
        if self._thread is None:
            self._thread = threading.Thread(target=self._loop, name="lark-lane", daemon=True)
            self._thread.start()
        return self

    def alive(self) -> bool:
        """The lane is doing the Lark work (so the main loop leaves it alone)."""
        return self._thread is not None and self._thread.is_alive() and not self._stop.is_set()

    def stop(self, wait_s: float = STOP_WAIT_S) -> bool:
        """Ask the lane to stop and wait for the part in hand: the row goes back in line. True once it has ended."""
        self._stop.set()
        t = self._thread
        if t is None or t is threading.current_thread():
            return True
        t.join(wait_s)
        return not t.is_alive()

    # ------------------------------------------------------------ the lane's side
    def stopped(self) -> bool:
        """What lark_raw asks before every part."""
        if self._stop.is_set():
            return True
        try:
            return bool(self._kill())
        except Exception:  # noqa: BLE001 - a kill switch that cannot be read is not a reason to go on blind
            return True

    def look(self) -> int:
        """One look: the waiting rows, made in turn. Returns how many tracks were made. Never raises."""
        try:
            rows = self.raw.waiting(self.api)
        except Exception:  # noqa: BLE001 - no table yet, a dropped line, the database restarting
            return 0
        if not rows or self.stopped():
            return 0
        self.busy = True
        try:
            n = int(self.raw.run(self.api, self.log, self.stopped, rows) or 0)
        except Exception as e:  # noqa: BLE001
            self.log(f"lark lane: error_{type(e).__name__.lower()}")
            return 0
        finally:
            self.busy = False
        if n:
            self.made += n
            self.log(f"lark lane: {n} mic track(s) made from whole files")
        return n

    def _loop(self) -> None:
        while not self._stop.is_set():
            n = 0
            try:
                if not self.stopped():
                    n = self.look()
            except BaseException as e:  # noqa: BLE001 - the lane outlives anything a look can raise
                try:
                    self.log(f"lark lane: error_{type(e).__name__.lower()}")
                except Exception:  # noqa: BLE001
                    pass
            # More may be waiting when a look made its fill (lark_raw.MAX_ROWS): look again at once.
            if n and not self._stop.is_set():
                continue
            self._stop.wait(self.look_s)


def on_terminate(lane: Lane, log=print, wait_s: float = STOP_WAIT_S):
    """Let a stopping service (SIGTERM: the updater, Control center's restart, a reboot) put the row in hand back in
    line before it ends, then end exactly as it always did. Returns the handler it installed, or None where the
    platform has no such signal or this is not the main thread."""
    import os
    import signal

    def handler(signum, frame):  # noqa: ARG001
        try:
            if lane.busy:
                log("lark lane: the service is stopping; putting the mic in hand back in line")
            lane.stop(wait_s)
        finally:
            signal.signal(signum, signal.SIG_DFL)
            os.kill(os.getpid(), signum)

    try:
        signal.signal(signal.SIGTERM, handler)
    except (ValueError, OSError, AttributeError):
        return None
    return handler

