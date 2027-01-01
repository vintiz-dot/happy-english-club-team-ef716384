#!/usr/bin/env python3
"""Nightly local backup of primary self-hosted hec-supa-db -> /var/lib/hec-supabase/backups + R2 handoff."""
from __future__ import annotations

import hashlib
import json
import os
import pwd
import shutil
import subprocess
import sys
import tarfile
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ETC = Path("/etc/hec-supabase")
BACKUPS = Path("/var/lib/hec-supabase/backups")
HAND = Path("/var/lib/hec-monitor/backup")
HAND_USER = "hecmon"
HANOI = timedelta(hours=7)
KEEP_DAILY = 14
KEEP_MONTHLY = 12


def run_dump(db_pw: str, args: list[str], out: Path) -> None:
    with open(out, "wb") as f:
        subprocess.run(
            ["docker", "exec", "-e", f"PGPASSWORD={db_pw}", "hec-supa-db", *args],
            stdout=f,
            stderr=subprocess.PIPE,
            check=True,
        )


def main() -> int:
    keys = json.loads((ETC / "keys.json").read_text(encoding="utf-8"))
    db_pw = keys["db_password"]
    now = datetime.now(timezone.utc)
    day = (now + HANOI).date().isoformat()

    (BACKUPS / "daily").mkdir(parents=True, exist_ok=True)
    (BACKUPS / "monthly").mkdir(parents=True, exist_ok=True)
    os.chmod(BACKUPS, 0o700)

    with tempfile.TemporaryDirectory(prefix="hec-local-bak-") as td:
        tdp = Path(td)
        run_dump(db_pw, ["pg_dumpall", "-h", "127.0.0.1", "-U", "supabase_admin", "--roles-only", "--no-role-passwords"], tdp / "roles.sql")
        run_dump(db_pw, ["pg_dump", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "--schema-only", "-n", "auth", "-n", "storage"], tdp / "authstorage.sql")
        run_dump(db_pw, ["pg_dump", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "--schema-only", "-n", "public"], tdp / "schema.sql")
        run_dump(db_pw, ["pg_dump", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "--data-only", "--disable-triggers", "-n", "public", "-n", "auth", "-n", "storage"], tdp / "data.sql")
        run_dump(db_pw, ["pg_dump", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "--data-only", "-t", "cron.job"], tdp / "cron.sql")

        if (tdp / "data.sql").stat().st_size < 1_000_000:
            raise RuntimeError("Backup data.sql unexpectedly small; aborting")

        daily_tar = BACKUPS / "daily" / f"{day}.tar.gz"
        tmp_tar = BACKUPS / "daily" / f".{day}.tar.gz.tmp"
        with tarfile.open(tmp_tar, "w:gz") as tf:
            for name in ("roles.sql", "authstorage.sql", "schema.sql", "data.sql", "cron.sql"):
                tf.add(tdp / name, arcname=name)
        os.chmod(tmp_tar, 0o600)
        os.replace(tmp_tar, daily_tar)

        if day.endswith("-01"):
            shutil.copy2(daily_tar, BACKUPS / "monthly" / f"{day[:7]}.tar.gz")

    # Prune older archives
    for folder, keep in (("daily", KEEP_DAILY), ("monthly", KEEP_MONTHLY)):
        files = sorted((BACKUPS / folder).glob("*.tar.gz"))
        for old in files[:-keep]:
            old.unlink(missing_ok=True)

    # Hand to lesson monitor for off-server R2 + encrypted Google Drive upload
    try:
        pw = pwd.getpwnam(HAND_USER)
        HAND.mkdir(parents=True, exist_ok=True)
        os.chown(HAND, pw.pw_uid, pw.pw_gid)
        hand_tar = HAND / f"{day}.tar.gz"
        shutil.copy2(daily_tar, hand_tar)
        os.chown(hand_tar, pw.pw_uid, pw.pw_gid)
        os.chmod(hand_tar, 0o640)
        sha = hashlib.sha256(daily_tar.read_bytes()).hexdigest()
        meta = {"day": day, "ok": True, "bytes": daily_tar.stat().st_size, "sha256": sha, "at": now.isoformat()}
        hand_json = HAND / f"{day}.json"
        hand_json.write_text(json.dumps(meta), encoding="utf-8")
        os.chown(hand_json, pw.pw_uid, pw.pw_gid)
        os.chmod(hand_json, 0o640)
    except KeyError:
        pass

    print(f"Local primary DB backup complete: {daily_tar} ({daily_tar.stat().st_size} bytes)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
