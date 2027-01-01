"""Encrypted Google Drive secondary backup & automated restore verification (12 Dec 2026).

Why: Cloudflare R2 + Oracle standby hold the primary copies, but losing both Supabase and Oracle/R2 would still
leave the school without a backup. Sending a daily copy to Google Drive closes that gap; because backups hold PII
and auth password hashes, every archive is encrypted client-side with `age` before touching Google Drive.

Supported authentication (via environment variables, or file paths on the standby server):
  1. Personal Google Drive OAuth2:
       GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN, GDRIVE_FOLDER_ID
  2. Google Workspace Shared Drive Service Account:
       GDRIVE_SA_JSON (JSON text or path to key file), GDRIVE_SHARED_DRIVE_ID, optional GDRIVE_FOLDER_ID
  Plus encryption keys:
       BACKUP_AGE_RECIPIENT (public key `age1...`, or HEC_BACKUP_AGE_RECIPIENT_FILE)
       BACKUP_AGE_KEY       (secret key `AGE-SECRET-KEY-1...`, only required for `--verify` / restore tests)

Never writes unencrypted PII, credentials, or secrets into logs, command arguments, or repo files.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Mapping
import urllib.parse
import urllib.request

REMOTE_NAME = "hecgdrive"
KEEP_DAILY = 14
RCLONE_TIMEOUT_S = 15 * 60
AGE_TIMEOUT_S = 10 * 60
_DAY_AGE = re.compile(r"^(\d{4}-\d{2}-\d{2})\.tar\.gz\.age$")


def _clean_line(val: Any) -> str:
    if not isinstance(val, str):
        return ""
    s = val.strip()
    if "\n" in s or "\r" in s or "\x00" in s:
        return ""
    return s


def load_saved_config(env: Mapping[str, str] | None = None) -> dict[str, Any]:
    """Load Admin UI credentials synced by gdrive_hook.py (`/var/lib/hec-monitor/gdrive/config.json`).

    When an explicit `env` mapping is passed (unit tests / `selftest` on the live VM), only reads a file if
    `HEC_GDRIVE_CONFIG_FILE` is explicitly set in `env`.
    """
    if env is not None:
        raw = (env.get("HEC_GDRIVE_CONFIG_FILE") or "").strip()
        if not raw:
            return {}
        p = Path(raw)
    else:
        raw = (os.environ.get("HEC_GDRIVE_CONFIG_FILE") or "").strip()
        p = Path(raw) if raw else (Path(os.environ.get("HEC_EVAL_ROOT") or "/var/lib/hec-monitor") / "gdrive" / "config.json")
    try:
        if p.parent.is_symlink() or p.is_symlink() or not p.is_file() or p.stat().st_size > 32768:
            return {}
        data = json.loads(p.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _effective_env(env: Mapping[str, str] | None = None) -> Mapping[str, str]:
    base = os.environ if env is None else env
    cfg = load_saved_config(env)
    if not cfg or not cfg.get("configured") or cfg.get("mode") not in ("oauth", "sa"):
        return base
    merged: dict[str, str] = {}
    rec = _clean_line(cfg.get("age_recipient"))
    if rec:
        merged["BACKUP_AGE_RECIPIENT"] = rec
    akey = _clean_line(cfg.get("age_key"))
    if akey:
        merged["BACKUP_AGE_KEY"] = akey
    if cfg.get("verify_on_backup") is True:
        merged["HEC_GDRIVE_VERIFY_ON_BACKUP"] = "1"
    fid = _clean_line(cfg.get("folder_id"))
    if fid:
        merged["GDRIVE_FOLDER_ID"] = fid
    if cfg.get("mode") == "oauth":
        for src_k, env_k in (
            ("client_id", "GDRIVE_CLIENT_ID"),
            ("client_secret", "GDRIVE_CLIENT_SECRET"),
            ("refresh_token", "GDRIVE_REFRESH_TOKEN"),
        ):
            v = _clean_line(cfg.get(src_k))
            if v:
                merged[env_k] = v
    elif cfg.get("mode") == "sa":
        sd = _clean_line(cfg.get("shared_drive_id"))
        if sd:
            merged["GDRIVE_SHARED_DRIVE_ID"] = sd
        sa = cfg.get("sa_json")
        if isinstance(sa, str) and sa.strip().startswith("{"):
            merged["GDRIVE_SA_JSON"] = sa.strip()
    for k, v in base.items():
        if isinstance(v, str) and v.strip():
            merged[k] = v
    return merged


def _env_or_file(env: Mapping[str, str], var: str, file_var: str, default_path: Path | None = None) -> str:
    val = (env.get(var) or "").strip()
    if val:
        return val
    fpath = (env.get(file_var) or "").strip()
    candidates = [Path(fpath)] if fpath else ([default_path] if default_path else [])
    for p in candidates:
        try:
            if p.is_file() and not p.is_symlink():
                txt = p.read_text(encoding="utf-8").strip()
                if txt:
                    return txt
        except OSError:
            pass
    return ""


def age_recipient(env: Mapping[str, str] | None = None) -> str:
    e = _effective_env(env)
    return _env_or_file(e, "BACKUP_AGE_RECIPIENT", "HEC_BACKUP_AGE_RECIPIENT_FILE", Path("/var/lib/hec-standby/gdrive-age-recipient"))


def age_secret_key(env: Mapping[str, str] | None = None) -> str:
    e = _effective_env(env)
    return _env_or_file(e, "BACKUP_AGE_KEY", "HEC_BACKUP_AGE_KEY_FILE", Path("/var/lib/hec-standby/gdrive-age-key"))


def verify_on_backup(env: Mapping[str, str] | None = None) -> bool:
    e = _effective_env(env)
    return (e.get("HEC_GDRIVE_VERIFY_ON_BACKUP") or "").strip() == "1"


def auth_mode(env: Mapping[str, str] | None = None) -> str | None:
    """Return 'sa' (Shared Drive service account), 'oauth' (OAuth2), or None if Google Drive creds are incomplete."""
    e = _effective_env(env)
    sa = _env_or_file(e, "GDRIVE_SA_JSON", "HEC_GDRIVE_SA_FILE", Path("/var/lib/hec-standby/gdrive-sa.json"))
    sd = _clean_line(e.get("GDRIVE_SHARED_DRIVE_ID"))
    if sa and sd:
        return "sa"
    cid = _clean_line(e.get("GDRIVE_CLIENT_ID"))
    csec = _clean_line(e.get("GDRIVE_CLIENT_SECRET"))
    rtok = _clean_line(e.get("GDRIVE_REFRESH_TOKEN"))
    fid = _clean_line(e.get("GDRIVE_FOLDER_ID"))
    if cid and csec and rtok and fid:
        return "oauth"
    return None


def is_configured(env: Mapping[str, str] | None = None) -> bool:
    e = _effective_env(env)
    return bool(age_recipient(e) and auth_mode(e))


def sha256_file(path: Path) -> tuple[int, str]:
    h = hashlib.sha256()
    size = 0
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            size += len(block)
            h.update(block)
    return size, h.hexdigest()


def _write_secret_file(folder: Path, name: str, content: str) -> Path:
    dest = folder / name
    fd, tmp = tempfile.mkstemp(dir=folder, prefix=f".{name}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            if hasattr(os, "fchmod"):
                os.fchmod(f.fileno(), 0o600)
            f.write(content)
        if not hasattr(os, "fchmod"):
            os.chmod(tmp, 0o600)
        os.replace(tmp, dest)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise
    return dest


def _refresh_oauth_token(env: Mapping[str, str]) -> tuple[str, str]:
    """Exchange GDRIVE_REFRESH_TOKEN for a fresh Google access_token so rclone starts with a valid Bearer token."""
    body = urllib.parse.urlencode({
        "client_id": (env.get("GDRIVE_CLIENT_ID") or "").strip(),
        "client_secret": (env.get("GDRIVE_CLIENT_SECRET") or "").strip(),
        "refresh_token": (env.get("GDRIVE_REFRESH_TOKEN") or "").strip(),
        "grant_type": "refresh_token",
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        tok = json.loads(resp.read().decode("utf-8"))
    access = str(tok.get("access_token") or "").strip()
    if not access:
        raise RuntimeError("Google OAuth refresh returned no access_token")
    expires_in = int(tok.get("expires_in") or 3500)
    exp = (datetime.now(timezone.utc) + timedelta(seconds=max(60, expires_in - 60))).strftime("%Y-%m-%dT%H:%M:%SZ")
    return access, exp


def write_rclone_config(
    work: Path,
    env: Mapping[str, str] | None = None,
    *,
    access_token: str = "",
    expiry: str = "1970-01-01T00:00:00Z",
) -> tuple[Path, str, str]:
    """Create an ephemeral 0600 rclone.conf inside `work` and return (conf_path, mode, remote_base)."""
    e = _effective_env(env)
    mode = auth_mode(e)
    if not mode:
        raise RuntimeError("Google Drive credentials are not configured")
    folder_id = _clean_line(e.get("GDRIVE_FOLDER_ID"))
    scope = "drive" if mode == "sa" else "drive.file"
    lines = [f"[{REMOTE_NAME}]", "type = drive", f"scope = {scope}"]
    if mode == "sa":
        sa_raw = _env_or_file(e, "GDRIVE_SA_JSON", "HEC_GDRIVE_SA_FILE", Path("/var/lib/hec-standby/gdrive-sa.json"))
        # Validate JSON if inline; if path to file, read & copy into ephemeral 0600 file inside work/
        if not sa_raw.lstrip().startswith("{"):
            sa_path = Path(sa_raw)
            if not sa_path.is_file():
                raise RuntimeError("GDRIVE_SA_JSON path does not exist")
            sa_raw = sa_path.read_text(encoding="utf-8")
        json.loads(sa_raw)
        sa_file = _write_secret_file(work, "sa.json", sa_raw)
        sd_id = _clean_line(e.get("GDRIVE_SHARED_DRIVE_ID"))
        lines.append(f"service_account_file = {sa_file}")
        lines.append(f"team_drive = {sd_id}")
        if folder_id:
            lines.append(f"root_folder_id = {folder_id}")
    else:
        token_obj = {
            "access_token": _clean_line(access_token),
            "token_type": "Bearer",
            "refresh_token": _clean_line(e.get("GDRIVE_REFRESH_TOKEN")),
            "expiry": _clean_line(expiry) or "1970-01-01T00:00:00Z",
        }
        lines.append(f"client_id = {_clean_line(e.get('GDRIVE_CLIENT_ID'))}")
        lines.append(f"client_secret = {_clean_line(e.get('GDRIVE_CLIENT_SECRET'))}")
        lines.append(f"token = {json.dumps(token_obj, separators=(',', ':'))}")
        lines.append(f"root_folder_id = {folder_id}")
    conf_path = _write_secret_file(work, "rclone.conf", "\n".join(lines) + "\n")
    return conf_path, mode, f"{REMOTE_NAME}:"


def _run_tool(cmd: list[str], timeout: int, run_cmd: Callable[..., subprocess.CompletedProcess] = subprocess.run) -> str:
    r = run_cmd(cmd, capture_output=True, text=True, timeout=timeout)
    if r.returncode != 0:
        msg = re.sub(r"\s+", " ", (r.stderr or r.stdout or "")).strip()[-240:]
        raise RuntimeError(msg or f"{cmd[0]} exited with {r.returncode}")
    return r.stdout


def encrypt_archive(src: Path, dest: Path, recipient: str,
                    run_cmd: Callable[..., subprocess.CompletedProcess] = subprocess.run) -> dict[str, Any]:
    """Encrypt `src` to `dest` with `age -r <recipient>`. Returns plain and cipher sizes + sha256 hashes."""
    if not recipient or not recipient.startswith("age1"):
        raise ValueError("BACKUP_AGE_RECIPIENT must be an age public key starting with 'age1'")
    plain_bytes, plain_sha = sha256_file(src)
    tmp = dest.with_name(f".{dest.name}.tmp")
    try:
        _run_tool(["age", "-r", recipient, "-o", str(tmp), str(src)], AGE_TIMEOUT_S, run_cmd)
        if not tmp.is_file() or tmp.stat().st_size == 0:
            raise RuntimeError("age produced an empty ciphertext")
        os.chmod(tmp, 0o600)
        os.replace(tmp, dest)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    cipher_bytes, cipher_sha = sha256_file(dest)
    return {
        "plain_bytes": plain_bytes,
        "plain_sha256": plain_sha,
        "cipher_bytes": cipher_bytes,
        "cipher_sha256": cipher_sha,
    }


def decrypt_archive(src: Path, dest: Path, key_path: Path,
                    run_cmd: Callable[..., subprocess.CompletedProcess] = subprocess.run) -> tuple[int, str]:
    """Decrypt `.tar.gz.age` back into `.tar.gz`, returning `(plain_bytes, plain_sha256)`."""
    tmp = dest.with_name(f".{dest.name}.tmp")
    try:
        _run_tool(["age", "-d", "-i", str(key_path), "-o", str(tmp), str(src)], AGE_TIMEOUT_S, run_cmd)
        if not tmp.is_file() or tmp.stat().st_size == 0:
            raise RuntimeError("age decrypted an empty archive")
        os.chmod(tmp, 0o600)
        os.replace(tmp, dest)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    return sha256_file(dest)


def _prune_remote_daily(conf_path: Path, remote_base: str, keep: int,
                        run_cmd: Callable[..., subprocess.CompletedProcess]) -> list[str]:
    out = _run_tool(["rclone", "--config", str(conf_path), "lsjson", "--files-only", f"{remote_base}daily"],
                    RCLONE_TIMEOUT_S, run_cmd)
    items = json.loads(out or "[]")
    archives = sorted(i["Name"] for i in items if isinstance(i, dict) and _DAY_AGE.match(str(i.get("Name", ""))))
    gone = archives[:-keep] if keep > 0 else archives
    for name in gone:
        day = name[:-len(".tar.gz.age")]
        for target in (name, f"{day}.manifest.json"):
            subprocess.run(["rclone", "--config", str(conf_path), "deletefile", f"{remote_base}daily/{target}"],
                           capture_output=True, text=True, timeout=RCLONE_TIMEOUT_S)
    return gone


def upload_backup(
    archive: Path,
    day: str,
    monthly: bool = False,
    env: Mapping[str, str] | None = None,
    run_cmd: Callable[..., subprocess.CompletedProcess] = subprocess.run,
) -> dict[str, Any]:
    """Encrypt `archive` with `age`, upload to Drive `daily/<day>.tar.gz.age` (+ manifest), and prune old copies."""
    e = _effective_env(env)
    rec = age_recipient(e)
    mode = auth_mode(e)
    if not rec or not mode:
        return {"ok": False, "configured": False, "encrypted": False, "day": day, "error": "Google Drive backup is not configured"}

    work = Path(tempfile.mkdtemp(prefix="hec-gdrive-up-"))
    os.chmod(work, 0o700)
    stage = "config"
    try:
        if run_cmd is subprocess.run and (not shutil.which("age") or not shutil.which("rclone")):
            raise RuntimeError("age or rclone is not installed on the lesson server yet; press Update the server")
        access, exp = ("", "1970-01-01T00:00:00Z")
        if mode == "oauth" and run_cmd is subprocess.run:
            stage = "oauth_refresh"
            access, exp = _refresh_oauth_token(e)
        conf_path, mode, remote_base = write_rclone_config(work, e, access_token=access, expiry=exp)
        stage = "encrypt"
        enc_path = work / f"{day}.tar.gz.age"
        meta = encrypt_archive(archive, enc_path, rec, run_cmd)
        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
        manifest = {
            "day": day,
            "encrypted": "age",
            "plain_bytes": meta["plain_bytes"],
            "plain_sha256": meta["plain_sha256"],
            "cipher_bytes": meta["cipher_bytes"],
            "cipher_sha256": meta["cipher_sha256"],
            "uploaded_at": now_iso,
        }
        man_path = work / f"{day}.manifest.json"
        man_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

        stage = "upload"
        remote_daily = f"{remote_base}daily/{day}.tar.gz.age"
        _run_tool(["rclone", "--config", str(conf_path), "copyto", str(enc_path), remote_daily], RCLONE_TIMEOUT_S, run_cmd)
        _run_tool(["rclone", "--config", str(conf_path), "copyto", str(man_path), f"{remote_base}daily/{day}.manifest.json"],
                  RCLONE_TIMEOUT_S, run_cmd)
        if monthly:
            _run_tool(["rclone", "--config", str(conf_path), "copyto", str(enc_path), f"{remote_base}monthly/{day[:7]}.tar.gz.age"],
                      RCLONE_TIMEOUT_S, run_cmd)
        stage = "prune"
        _prune_remote_daily(conf_path, remote_base, KEEP_DAILY, run_cmd)
        return {
            "ok": True,
            "configured": True,
            "encrypted": True,
            "mode": mode,
            "stage": "done",
            "day": day,
            "key": f"daily/{day}.tar.gz.age",
            "cipher_bytes": meta["cipher_bytes"],
            "plain_bytes": meta["plain_bytes"],
            "sha256": meta["plain_sha256"],
            "cipher_sha256": meta["cipher_sha256"],
            "uploaded_at": now_iso,
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "ok": False,
            "configured": True,
            "encrypted": True,
            "mode": mode,
            "stage": stage,
            "day": day,
            "error": re.sub(r"\s+", " ", str(exc)).strip()[:300],
        }
    finally:
        shutil.rmtree(work, ignore_errors=True)


def _verify_base_dir(env: Mapping[str, str]) -> Path | None:
    """Use a host-visible directory (not systemd PrivateTmp /tmp) when running on the lesson server for Docker mounts."""
    explicit = (env.get("HEC_GDRIVE_VERIFY_DIR") or "").strip()
    if explicit:
        p = Path(explicit)
        p.mkdir(parents=True, exist_ok=True)
        return p
    standby_dir = Path("/var/lib/hec-standby")
    if standby_dir.is_dir() and os.access(standby_dir, os.W_OK | os.X_OK):
        return standby_dir
    return None


def verify_restore(
    day: str | None = None,
    env: Mapping[str, str] | None = None,
    run_restore: Callable[[Path], dict | None] | None = None,
    run_unpack: Callable[[Path, Path], list[str]] | None = None,
    run_cmd: Callable[..., subprocess.CompletedProcess] = subprocess.run,
) -> dict[str, Any]:
    """Download the newest (or given `day`) encrypted copy from Drive, decrypt, check SHA-256, and restore into Docker."""
    e = _effective_env(env)
    key_txt = age_secret_key(e)
    mode = auth_mode(e)
    if not mode or not key_txt:
        return {
            "ok": False,
            "configured": bool(mode),
            "encrypted": True,
            "decrypt_ok": False,
            "restore_ok": False,
            "error": "BACKUP_AGE_KEY or Google Drive credentials are missing for Drive restore verification",
        }

    verify_base = _verify_base_dir(e)
    work = Path(tempfile.mkdtemp(prefix="hec-gdrive-verify-", dir=str(verify_base) if verify_base else None))
    os.chmod(work, 0o700)
    try:
        if run_cmd is subprocess.run and (not shutil.which("age") or not shutil.which("rclone")):
            raise RuntimeError("age or rclone is not installed on the lesson server yet; press Update the server")
        access, exp = ("", "1970-01-01T00:00:00Z")
        if mode == "oauth" and run_cmd is subprocess.run:
            access, exp = _refresh_oauth_token(e)
        conf_path, mode, remote_base = write_rclone_config(work, e, access_token=access, expiry=exp)
        key_file = _write_secret_file(work, "age.key", key_txt + "\n")

        if not day:
            out = _run_tool(["rclone", "--config", str(conf_path), "lsjson", "--files-only", f"{remote_base}daily"],
                            RCLONE_TIMEOUT_S, run_cmd)
            items = json.loads(out or "[]")
            names = sorted(i["Name"] for i in items if isinstance(i, dict) and _DAY_AGE.match(str(i.get("Name", ""))))
            if not names:
                raise RuntimeError("No encrypted backup archives found on Google Drive yet")
            day = names[-1][:-len(".tar.gz.age")]

        enc_local = work / f"{day}.tar.gz.age"
        man_local = work / f"{day}.manifest.json"
        _run_tool(["rclone", "--config", str(conf_path), "copyto", f"{remote_base}daily/{day}.tar.gz.age", str(enc_local)],
                  RCLONE_TIMEOUT_S, run_cmd)
        # Manifest is optional for older copies, required to check pre-upload hashes when present
        manifest: dict[str, Any] = {}
        r_man = run_cmd(["rclone", "--config", str(conf_path), "copyto", f"{remote_base}daily/{day}.manifest.json", str(man_local)],
                        capture_output=True, text=True, timeout=RCLONE_TIMEOUT_S)
        if r_man.returncode == 0 and man_local.is_file():
            manifest = json.loads(man_local.read_text(encoding="utf-8"))

        cipher_bytes, cipher_sha = sha256_file(enc_local)
        if manifest.get("cipher_sha256") and cipher_sha != manifest["cipher_sha256"]:
            raise RuntimeError("Downloaded Drive ciphertext SHA-256 does not match its manifest")

        dec_local = work / f"{day}.tar.gz"
        plain_bytes, plain_sha = decrypt_archive(enc_local, dec_local, key_file, run_cmd)
        sha_ok = True
        if manifest.get("plain_sha256") and plain_sha != manifest["plain_sha256"]:
            sha_ok = False
            raise RuntimeError("Decrypted archive SHA-256 does not match its manifest")

        sql_dir = work / "sql"
        sql_dir.mkdir(mode=0o700)
        if run_unpack is None:
            import db_backup
            run_unpack = db_backup.unpack
        parts = run_unpack(dec_local, sql_dir)
        for req in ("roles", "schema", "data"):
            if req not in parts:
                raise RuntimeError(f"Decrypted archive missing required file {req}.sql")

        if run_restore is None:
            import db_backup
            restore_res = db_backup.restore_check(sql_dir, need_fingerprint=False)
        else:
            restore_res = run_restore(sql_dir)

        if not isinstance(restore_res, dict) or not restore_res.get("ok"):
            problems = (restore_res or {}).get("problems") or ["Restore check failed on decrypted Google Drive archive"]
            raise RuntimeError("; ".join(str(p) for p in problems[:3]))

        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
        return {
            "ok": True,
            "configured": True,
            "encrypted": True,
            "mode": mode,
            "day": day,
            "key": f"daily/{day}.tar.gz.age",
            "cipher_bytes": cipher_bytes,
            "plain_bytes": plain_bytes,
            "sha256": plain_sha,
            "sha_ok": sha_ok,
            "decrypt_ok": True,
            "restore_ok": True,
            "restore_tables": restore_res.get("tables"),
            "restore_rows": restore_res.get("rows"),
            "verified_at": now_iso,
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "ok": False,
            "configured": True,
            "encrypted": True,
            "mode": mode,
            "day": day,
            "decrypt_ok": False,
            "restore_ok": False,
            "verified_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "error": re.sub(r"\s+", " ", str(exc)).strip()[:300],
        }
    finally:
        shutil.rmtree(work, ignore_errors=True)


def _cli(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description="Encrypted Google Drive backup & restore verification")
    ap.add_argument("--is-configured", action="store_true")
    ap.add_argument("--upload", type=Path, help="Path to .tar.gz archive to encrypt and upload")
    ap.add_argument("--verify", action="store_true", help="Download, decrypt, and restore-test the latest Drive copy")
    ap.add_argument("--day", help="Backup day YYYY-MM-DD")
    ap.add_argument("--monthly", action="store_true", help="Also write monthly/YYYY-MM.tar.gz.age")
    ap.add_argument("--out-json", type=Path, help="Optional path to write structured JSON result")
    args = ap.parse_args(argv)

    if args.is_configured:
        ok = is_configured()
        print("configured" if ok else "not_configured")
        return 0 if ok else 2

    res: dict[str, Any]
    if args.upload:
        if not args.day:
            ap.error("--upload requires --day YYYY-MM-DD")
        res = upload_backup(args.upload, args.day, monthly=args.monthly)
        if args.verify and res.get("ok") and age_secret_key():
            v = verify_restore(day=args.day)
            res["verified_at"] = v.get("verified_at")
            res["decrypt_ok"] = v.get("decrypt_ok")
            res["restore_ok"] = v.get("restore_ok")
            res["restore_tables"] = v.get("restore_tables")
            res["restore_rows"] = v.get("restore_rows")
            if not v.get("ok"):
                res["ok"] = False
                res["error"] = v.get("error")
    elif args.verify:
        res = verify_restore(day=args.day)
    else:
        ap.error("Specify --is-configured, --upload, or --verify")
        return 2

    if args.out_json:
        args.out_json.parent.mkdir(parents=True, exist_ok=True)
        args.out_json.write_text(json.dumps(res), encoding="utf-8")
    # Print only non-sensitive summary keys to stdout (safe for public workflow logs)
    safe = {k: res.get(k) for k in ("ok", "configured", "encrypted", "mode", "stage", "day", "cipher_bytes", "plain_bytes", "decrypt_ok", "restore_ok") if k in res}
    print(json.dumps(safe))
    return 0 if res.get("ok") else 1


if __name__ == "__main__":
    sys.exit(_cli(sys.argv[1:]))
