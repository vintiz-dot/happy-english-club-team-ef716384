"""Syncs Google Drive backup credentials saved in the Admin UI down to this server (17 Dec 2026).

Admins save Google Drive OAuth2 or Shared Drive service-account credentials and the `age` public encryption key in
Admin > Fix it / Control center (`public.ops_gdrive_backup_config`). Only this server's checked-in job account may
read them back (`ops_gdrive_backup_server_config`, guarded by `ops_backup_can_store`).

This module writes `/var/lib/hec-monitor/gdrive/config.json` (mode 0600, atomic rename, never through symlinks),
where `standby/gdrive_backup.py` reads it during nightly backups and on-demand `sync_gdrive` uploads. When an admin
turns Google Drive backup off in the UI (`mode == 'off'`), any local `config.json` is removed at once.

Nothing here ever stops lesson work: every error is swallowed and logged at most once by code.
"""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path

_SAID: set[str] = set()


def folder() -> Path:
    return Path(os.environ.get("HEC_EVAL_ROOT") or "/var/lib/hec-monitor") / "gdrive"


def _once(log, code: str) -> None:
    if code not in _SAID:
        _SAID.add(code)
        log(f"gdrive: {code} (said once)")


def _no_function(e: Exception, name: str) -> bool:
    return name in str(getattr(e, "message", "") or e) or getattr(e, "status", None) == 404


def look(api, log, where: Path | None = None) -> bool:
    """Sync Google Drive config from Supabase to `<where>/config.json`. Returns True when ready or cleanly off."""
    try:
        here = where or folder()
        if here.exists() and here.is_symlink():
            _once(log, "gdrive folder is a symlink; ignored")
            return False
        cfg = api.rpc("ops_gdrive_backup_server_config")
        if not isinstance(cfg, dict):
            return False
        dest = here / "config.json"
        if cfg.get("mode") == "off" or not cfg.get("configured"):
            if dest.exists() or dest.is_symlink():
                dest.unlink(missing_ok=True)
                log("gdrive: cleared saved Google Drive credentials on server")
            return True

        here.mkdir(parents=True, exist_ok=True, mode=0o700)
        os.chmod(here, 0o700)
        payload = json.dumps({
            "configured": True,
            "mode": cfg.get("mode"),
            "age_recipient": cfg.get("age_recipient"),
            "age_key": cfg.get("age_key"),
            "verify_on_backup": bool(cfg.get("verify_on_backup")),
            "client_id": cfg.get("client_id"),
            "client_secret": cfg.get("client_secret"),
            "refresh_token": cfg.get("refresh_token"),
            "folder_id": cfg.get("folder_id"),
            "sa_json": cfg.get("sa_json"),
            "shared_drive_id": cfg.get("shared_drive_id"),
            "updated_at": cfg.get("updated_at"),
        }, sort_keys=True)

        if dest.is_file() and not dest.is_symlink():
            try:
                if dest.read_text(encoding="utf-8") == payload:
                    return True
            except OSError:
                pass

        fd, tmp = tempfile.mkstemp(dir=here, prefix=".gdrive-cfg.")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                os.fchmod(f.fileno(), 0o600)
                f.write(payload)
            os.replace(tmp, dest)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise
        log(f"gdrive: synced Google Drive backup credentials (mode={cfg.get('mode')})")
        return True
    except Exception as e:  # noqa: BLE001
        if _no_function(e, "ops_gdrive_backup_server_config"):
            return False
        _once(log, f"config sync failed error_{type(e).__name__.lower()}:{getattr(e, 'status', '')}")
        return False
