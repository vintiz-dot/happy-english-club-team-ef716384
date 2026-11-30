"""A teacher's "Transcribe again with the mics" / "Done, transcribe now" reaching the --watch loop (owner, 30 Nov 2026).

lesson_monitor_start_now (supabase/migrations/20261130190000) marks the lesson's run 'failed' with reason
'rerun_requested', so lesson_monitor_pending lists it again. But --watch never takes a recording twice in one process
(nightly._SEEN, so a lesson that keeps failing is not retried every 3 minutes), and without this the request would
wait for the next restart. Each request is honoured ONCE, keyed by its time: a lesson that is taken again and then
fails, or is stopped, is not retried every poll; a new request (a new time) is honoured again.

Reads lesson_monitor_runs (admin-only; the job signs in as an admin). Any error answers "nothing to re-admit".
"""
from __future__ import annotations

REASON = "rerun_requested"


def readmit(api, pending: list[dict], seen: set, honoured: set) -> list[str]:
    """Forget, in `seen`, the pending recordings a person asked to transcribe again since this process took them up.
    Returns their ids (for the log). `honoured` keeps (recording, request time) pairs already acted on."""
    ids = sorted({str(r.get("recording_id")) for r in pending
                  if r.get("recording_id") in seen and r.get("last_outcome") == "failed"})
    if not ids:
        return []
    try:
        runs = api.select("lesson_monitor_runs", {"recording_id": f"in.({','.join(ids)})", "outcome": "eq.failed",
                                                   "reason": f"eq.{REASON}", "select": "recording_id,at"}) or []
    except Exception:  # noqa: BLE001
        return []
    out = []
    for r in runs:
        rid = str(r.get("recording_id"))
        key = (rid, str(r.get("at")))
        if rid not in ids or key in honoured:
            continue
        honoured.add(key)
        seen.discard(rid)
        out.append(rid)
    return out
