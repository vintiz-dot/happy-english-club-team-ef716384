#!/usr/bin/env python3
"""The two switches of our own server: the scheduled jobs, and messages to families. Both start off.

    own_server_switch.py status
    own_server_switch.py jobs on        the jobs the old project ran, except those that write to families
    own_server_switch.py messages on    the jobs that write to families as well (only after the owner's yes)
    own_server_switch.py messages off
    own_server_switch.py jobs off       everything off, messages too

Jobs go on by name from the list the restore wrote down (cron-was-active.json), so a job that was off stays off.
"""
from __future__ import annotations

import json
import sys

import setup_hec_supabase as hec

# Each of these can end in a Zalo message or a phone alert. They need "messages on".
MESSAGING = {"lesson-pack", "parent-push", "remind-unmarked-registers", "zalo-bot", "zalo-bot-homework",
             "zalo-preclass-reminders", "zalo-reports"}


def plan(was_active: list[str], present: list[str], jobs: bool, messages: bool) -> list[str]:
    """The jobs that should run. A job nobody has heard of runs only if the old project ran it."""
    if not jobs:
        return []
    return sorted(j for j in set(was_active) & set(present) if messages or j not in MESSAGING)


def main(argv: list[str]) -> int:
    what = " ".join(argv)
    if what not in ("status", "jobs on", "jobs off", "messages on", "messages off"):
        print(__doc__)
        return 2
    keys = json.loads((hec.ETC / "keys.json").read_text(encoding="utf-8"))
    pw = keys["db_password"]

    def names(where: str = "") -> list[str]:
        return json.loads(hec.psql(pw, f"SELECT coalesce(json_agg(jobname), '[]') FROM cron.job {where};"))

    state = hec.read_state()
    if what != "status":
        name, on = argv[0], argv[1] == "on"
        if name == "messages" and on and not state["cron"]:
            print("Turn the jobs on first.")
            return 1
        if name == "jobs":
            state["cron"] = on
            if not on:
                state["outbound"] = False
        else:
            state["outbound"] = on
        was = json.loads(hec.CRON_WAS_ACTIVE.read_text(encoding="utf-8"))
        run = plan(was, names(), state["cron"], state["outbound"])
        hec.set_cron_launcher(keys, False)     # nothing fires half way through
        listed = ", ".join("'" + j.replace("'", "''") + "'" for j in run) or "NULL"
        hec.psql(pw, f"UPDATE cron.job SET active = coalesce(jobname IN ({listed}), false);")
        hec.write_secret_file(hec.STATE, json.dumps({"cron": state["cron"], "outbound": state["outbound"]}) + "\n")
        hec.start_functions(keys)              # the functions read the messages switch when they start
        if state["cron"]:
            hec.set_cron_launcher(keys, True)
    print(json.dumps({**state, "launcher": hec.psql(pw, "SHOW cron.launch_active_jobs;").strip(),
                      "running": sorted(names("WHERE active"))}, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
