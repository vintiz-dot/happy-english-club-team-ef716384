"""The lesson monitor hands the backup copy's password verifier to the main database (owner, 8 Dec 2026: a backup
database on this server; scripts/lesson-monitor/standby/).

The copy's service signs in to the main database as hec_standby with a password made on this server. The main
database learns it only as a SCRAM verifier, and only from this server's job account (ops_standby_set_secret,
migration 20261209120000), because that account is the one thing here the main database already trusts.
setup_standby.sh writes <data>/standby/verifier; this sends it once and writes verifier.sent, which the copy's
service waits for.

Nothing here ever stops the work: every error is swallowed, and said once in the log as a code.
"""
from __future__ import annotations

import os
from pathlib import Path

_SAID: set[str] = set()


def folder() -> Path:
    return Path(os.environ.get("HEC_EVAL_ROOT", "/var/lib/hec-monitor")) / "standby"


def look(api, log) -> None:
    try:
        d = folder()
        v = d / "verifier"
        if v.is_symlink() or not v.is_file():
            return
        verifier = v.read_text(encoding="utf-8").strip()
        sent = d / "verifier.sent"
        if sent.is_file() and not sent.is_symlink() and sent.read_text(encoding="utf-8").strip() == verifier:
            return
        api.rpc("ops_standby_set_secret", {"p_verifier": verifier})
        tmp = d / ".verifier.sent.tmp"
        tmp.write_text(verifier, encoding="utf-8")
        tmp.replace(sent)
        log("standby: password handed to the main database")
    except Exception as e:  # noqa: BLE001: never stop the lesson work for the backup copy
        code = type(e).__name__ + ":" + str(getattr(e, "status", ""))
        if code not in _SAID:
            _SAID.add(code)
            log(f"standby: could not hand over the password ({code})")
