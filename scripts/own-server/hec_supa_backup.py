#!/usr/bin/env python3
"""Self-hosted database backup entrypoint: delegates to standby/db_backup.py in own-server mode.

Replaced the earlier standalone five-dump script so self-hosted backups always run inside a single PostgreSQL
snapshot (`pg_export_snapshot` + `pg_dump --snapshot`), produce the full portable archive (`roles.sql`, `schema.sql`,
`data.sql`, `authstorage.sql`, `authstorage_changes.sql`, `cron.sql`, `default_acl.sql`, `supabase_migrations.sql`),
verify via `restore_test.py`, and fail loudly on any error.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

STANDBY = Path(__file__).resolve().parents[1] / "lesson-monitor" / "standby"
sys.path.insert(0, str(STANDBY))


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else list(argv)
    os.environ.setdefault("HEC_BACKUP_SOURCE", "own-server")
    import db_backup

    if "--verify-gdrive" in args:
        return db_backup.verify_gdrive()
    if "--gdrive-sync" in args:
        return db_backup.gdrive_sync()
    if "--hourly" in args:
        return db_backup.hourly()
    if "--retest" in args:
        return db_backup.retest()
    return db_backup.main()


if __name__ == "__main__":
    sys.exit(main())
