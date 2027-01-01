"""Encrypted hourly database backups and storage file backups sent off-server to Cloudflare R2 (`hec-backups`).

Why: once the self-hosted server holds the primary database, a local disk or VM failure must lose at most one hour of
database writes and zero uploaded Storage files, while total R2 storage across `hec-backups` and `hec-files` stays
safely inside Cloudflare R2's 10 GB free plan.

Every hourly database archive is encrypted client-side with `age` (`BACKUP_AGE_RECIPIENT`, `age1...`) BEFORE leaving
the server. Never writes unencrypted data, keys, tokens, or database contents to logs or command lines.

Supported off-server R2 transports:
  1. Direct R2 S3 API via ephemeral `0600` rclone config (`mode = "s3"`):
       R2_ACCOUNT_ID (or CF_ACCOUNT_ID), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, optional R2_BACKUP_BUCKET (hec-backups)
     Also prunes remote `hourly/*.tar.gz.age` past KEEP_HOURLY_R2 (default 48 = 2 days).
  2. hec-files Worker (`mode = "worker"`):
       HEC_FILES_URL, plus HEC_FILES_SERVER_KEY (`x-hec-server-key`) and/or SUPABASE_SERVICE_ROLE_KEY.
     Remote `hourly/` retention is enforced by the R2 bucket lifecycle rule (`hourly/`, expire after 2 days).
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Mapping

import gdrive_backup

REMOTE_NAME = "hecr2"
DEFAULT_BUCKET = "hec-backups"
DEFAULT_WORKER = "https://hec-files.vintizfjes.workers.dev"
USER_AGENT = "hec-r2-offsite/1"
KEEP_HOURLY_R2 = 48
KEEP_DAILY_R2 = 14
KEEP_MONTHLY_R2 = 12
R2_FREE_TIER_GB = 10.0
RCLONE_TIMEOUT_S = 15 * 60
HTTP_TIMEOUT_S = 10 * 60
_HOUR_AGE = re.compile(r"^(\d{4}-\d{2}-\d{2}T\d{2})\.tar\.gz\.age$")


def _clean(val: Any) -> str:
    if not isinstance(val, str):
        return ""
    s = val.strip()
    if "\n" in s or "\r" in s or "\x00" in s:
        return ""
    return s


def _read_kv_file(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 65536:
            return {}
        for line in path.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if not s or s.startswith("#") or "=" not in s:
                continue
            k, v = s.split("=", 1)
            out[k.strip()] = v.strip().strip('"').strip("'")
    except OSError:
        return {}
    return out


def _read_keys_json(path: Path) -> dict[str, str]:
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 65536:
            return {}
        raw = json.loads(path.read_text(encoding="utf-8"))
        return {k: str(v) for k, v in raw.items() if isinstance(v, str)} if isinstance(raw, dict) else {}
    except (OSError, ValueError):
        return {}


def effective_env(env: Mapping[str, str] | None = None) -> dict[str, str]:
    """Merge optional server secret files (when running live) with explicit environment overrides."""
    merged: dict[str, str] = {}
    if env is None:
        for p in (
            Path(os.environ.get("HEC_R2_ENV_FILE") or "/etc/hec-supabase/r2-backup.env"),
            Path("/etc/hec-supabase/functions.secrets.env"),
        ):
            merged.update(_read_kv_file(p))
        keys = _read_keys_json(Path(os.environ.get("HEC_OWN_KEYS_FILE") or "/etc/hec-supabase/keys.json"))
        if keys.get("service_role_key") and "SUPABASE_SERVICE_ROLE_KEY" not in merged:
            merged["SUPABASE_SERVICE_ROLE_KEY"] = keys["service_role_key"]
        base: Mapping[str, str] = os.environ
    else:
        env_file = (env.get("HEC_R2_ENV_FILE") or "").strip()
        if env_file:
            merged.update(_read_kv_file(Path(env_file)))
        keys_file = (env.get("HEC_OWN_KEYS_FILE") or "").strip()
        if keys_file:
            keys = _read_keys_json(Path(keys_file))
            if keys.get("service_role_key"):
                merged.setdefault("SUPABASE_SERVICE_ROLE_KEY", keys["service_role_key"])
        base = env

    for k, v in base.items():
        if isinstance(v, str) and v.strip():
            merged[k] = v
    return merged


def age_recipient(env: Mapping[str, str] | None = None) -> str:
    e = effective_env(env)
    rec = gdrive_backup.age_recipient(e)
    if rec:
        return rec
    own_rec = Path("/etc/hec-supabase/backup-age-recipient")
    if env is None:
        try:
            if own_rec.is_file() and not own_rec.is_symlink():
                return _clean(own_rec.read_text(encoding="utf-8"))
        except OSError:
            pass
    return ""


def age_secret_key(env: Mapping[str, str] | None = None) -> str:
    e = effective_env(env)
    key = gdrive_backup.age_secret_key(e)
    if key:
        return key
    own_key = Path("/etc/hec-supabase/backup-age-key")
    if env is None:
        try:
            if own_key.is_file() and not own_key.is_symlink():
                return _clean(own_key.read_text(encoding="utf-8"))
        except OSError:
            pass
    return ""


def transport_mode(env: Mapping[str, str] | None = None) -> str | None:
    """Return 's3' when R2 S3 credentials are present, 'worker' when Worker credentials are present, else None."""
    e = effective_env(env)
    acct = _clean(e.get("R2_ACCOUNT_ID") or e.get("CF_ACCOUNT_ID"))
    ak = _clean(e.get("R2_ACCESS_KEY_ID"))
    sk = _clean(e.get("R2_SECRET_ACCESS_KEY"))
    if acct and ak and sk:
        return "s3"
    skey = _clean(e.get("HEC_FILES_SERVER_KEY"))
    svc = _clean(e.get("SUPABASE_SERVICE_ROLE_KEY"))
    tok = _clean(e.get("HEC_BACKUP_BEARER_TOKEN"))
    if skey or svc or tok:
        return "worker"
    return None


def bucket_name(env: Mapping[str, str] | None = None) -> str:
    e = effective_env(env)
    b = _clean(e.get("R2_BACKUP_BUCKET")) or DEFAULT_BUCKET
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", b):
        raise ValueError("Invalid R2_BACKUP_BUCKET name")
    return b


def worker_url(env: Mapping[str, str] | None = None) -> str:
    e = effective_env(env)
    return (_clean(e.get("HEC_FILES_URL")) or DEFAULT_WORKER).rstrip("/")


def write_r2_rclone_config(work: Path, env: Mapping[str, str] | None = None) -> tuple[Path, str]:
    """Write an ephemeral 0600 rclone.conf for R2 S3 inside `work`, returning `(conf_path, remote_bucket)`."""
    e = effective_env(env)
    acct = _clean(e.get("R2_ACCOUNT_ID") or e.get("CF_ACCOUNT_ID"))
    ak = _clean(e.get("R2_ACCESS_KEY_ID"))
    sk = _clean(e.get("R2_SECRET_ACCESS_KEY"))
    if not (acct and ak and sk) or not re.fullmatch(r"[a-fA-F0-9]{32}", acct):
        raise RuntimeError("R2 S3 credentials are not configured or account ID is invalid")
    bkt = bucket_name(e)
    content = (
        f"[{REMOTE_NAME}]\n"
        "type = s3\n"
        "provider = Cloudflare\n"
        f"access_key_id = {ak}\n"
        f"secret_access_key = {sk}\n"
        f"endpoint = https://{acct}.r2.cloudflarestorage.com\n"
        "acl = private\n"
        "no_check_bucket = true\n"
    )
    conf_path = gdrive_backup._write_secret_file(work, "r2-rclone.conf", content)
    return conf_path, f"{REMOTE_NAME}:{bkt}"


def _default_http(method: str, url: str, headers: dict[str, str], body: bytes, timeout: int = HTTP_TIMEOUT_S) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=body, method=method, headers={"User-Agent": USER_AGENT, **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


def _prune_r2_hourly(
    conf_path: Path,
    remote_bucket: str,
    keep: int,
    run_cmd: Callable[..., subprocess.CompletedProcess],
) -> list[str]:
    out = gdrive_backup._run_tool(
        ["rclone", "--config", str(conf_path), "lsjson", "--files-only", f"{remote_bucket}/hourly"],
        RCLONE_TIMEOUT_S,
        run_cmd,
    )
    items = json.loads(out or "[]")
    archives = sorted(i["Name"] for i in items if isinstance(i, dict) and _HOUR_AGE.match(str(i.get("Name", ""))))
    gone = archives[:-keep] if keep > 0 else archives
    for name in gone:
        stamp = name[:-len(".tar.gz.age")]
        for target in (name, f"{stamp}.manifest.json"):
            run_cmd(
                ["rclone", "--config", str(conf_path), "deletefile", f"{remote_bucket}/hourly/{target}"],
                capture_output=True,
                text=True,
                timeout=RCLONE_TIMEOUT_S,
            )
    return gone


def upload_hourly_encrypted(
    archive: Path,
    hour_stamp: str,
    *,
    keep_remote: int = KEEP_HOURLY_R2,
    env: Mapping[str, str] | None = None,
    run_cmd: Callable[..., subprocess.CompletedProcess] = subprocess.run,
    http_fn: Callable[[str, str, dict[str, str], bytes, int], tuple[int, bytes]] = _default_http,
) -> dict[str, Any]:
    """Encrypt `archive` with `age` and send `hourly/<hour_stamp>.tar.gz.age` off-server to R2.

    Raises or returns `ok: False` loudly whenever encryption or off-server upload cannot complete.
    """
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}", hour_stamp):
        raise ValueError(f"Invalid hourly stamp: {hour_stamp!r}")
    e = effective_env(env)
    rec = age_recipient(e)
    if not rec or not rec.startswith("age1"):
        return {
            "ok": False,
            "hour": hour_stamp,
            "encrypted": False,
            "error": "BACKUP_AGE_RECIPIENT (age1...) is required for encrypted hourly R2 backups",
        }
    mode = transport_mode(e)
    if not mode:
        return {
            "ok": False,
            "hour": hour_stamp,
            "encrypted": False,
            "error": "No R2 off-server credentials configured (set R2 S3 keys or HEC_FILES_SERVER_KEY)",
        }

    work = Path(tempfile.mkdtemp(prefix="hec-r2-hourly-"))
    os.chmod(work, 0o700)
    stage = "encrypt"
    try:
        if run_cmd is subprocess.run and not shutil.which("age"):
            raise RuntimeError("age binary is not installed on this server")
        enc_path = work / f"{hour_stamp}.tar.gz.age"
        meta = gdrive_backup.encrypt_archive(archive, enc_path, rec, run_cmd)
        key = f"hourly/{hour_stamp}.tar.gz.age"
        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
        pruned: list[str] = []

        stage = "upload"
        if mode == "s3":
            if run_cmd is subprocess.run and not shutil.which("rclone"):
                raise RuntimeError("rclone binary is not installed on this server")
            conf_path, remote_bucket = write_r2_rclone_config(work, e)
            manifest = {
                "hour": hour_stamp,
                "encrypted": "age",
                "plain_bytes": meta["plain_bytes"],
                "plain_sha256": meta["plain_sha256"],
                "cipher_bytes": meta["cipher_bytes"],
                "cipher_sha256": meta["cipher_sha256"],
                "uploaded_at": now_iso,
            }
            man_path = work / f"{hour_stamp}.manifest.json"
            man_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
            gdrive_backup._run_tool(
                ["rclone", "--config", str(conf_path), "copyto", str(enc_path), f"{remote_bucket}/{key}"],
                RCLONE_TIMEOUT_S,
                run_cmd,
            )
            gdrive_backup._run_tool(
                ["rclone", "--config", str(conf_path), "copyto", str(man_path), f"{remote_bucket}/hourly/{hour_stamp}.manifest.json"],
                RCLONE_TIMEOUT_S,
                run_cmd,
            )
            stage = "prune"
            pruned = _prune_r2_hourly(conf_path, remote_bucket, keep_remote, run_cmd)
        else:
            data = enc_path.read_bytes()
            qs = urllib.parse.urlencode({"key": key, "sha256": meta["cipher_sha256"]}, safe="/")
            url = f"{worker_url(e)}/v1/backup?{qs}"
            headers: dict[str, str] = {
                "Content-Type": "application/octet-stream",
                "Content-Length": str(len(data)),
            }
            skey = _clean(e.get("HEC_FILES_SERVER_KEY"))
            bearer = _clean(e.get("HEC_BACKUP_BEARER_TOKEN") or e.get("SUPABASE_SERVICE_ROLE_KEY"))
            if skey:
                headers["x-hec-server-key"] = skey
            if bearer:
                headers["Authorization"] = f"Bearer {bearer}"
            status, body = http_fn("PUT", url, headers, data, HTTP_TIMEOUT_S)
            if status // 100 != 2:
                detail = ""
                try:
                    parsed = json.loads(body.decode("utf-8", "replace"))
                    if isinstance(parsed, dict):
                        detail = str(parsed.get("error") or parsed.get("message") or "")[:180]
                except ValueError:
                    detail = body.decode("utf-8", "replace")[:180]
                raise RuntimeError(f"Worker PUT /v1/backup answered HTTP {status}: {detail}".strip())

        return {
            "ok": True,
            "encrypted": True,
            "transport": mode,
            "hour": hour_stamp,
            "key": key,
            "plain_bytes": meta["plain_bytes"],
            "plain_sha256": meta["plain_sha256"],
            "cipher_bytes": meta["cipher_bytes"],
            "cipher_sha256": meta["cipher_sha256"],
            "pruned_count": len(pruned),
            "uploaded_at": now_iso,
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "ok": False,
            "encrypted": True,
            "transport": mode,
            "stage": stage,
            "hour": hour_stamp,
            "error": re.sub(r"\s+", " ", str(exc)).strip()[:300],
        }
    finally:
        shutil.rmtree(work, ignore_errors=True)


def upload_storage_object(
    bucket_id: str,
    object_name: str,
    data: bytes,
    content_type: str,
    *,
    env: Mapping[str, str] | None = None,
    run_cmd: Callable[..., subprocess.CompletedProcess] = subprocess.run,
    http_fn: Callable[[str, str, dict[str, str], bytes, int], tuple[int, bytes]] = _default_http,
) -> dict[str, Any]:
    """Store one uploaded file into R2 `hec-backups` at `storage/<bucket_id>/<object_name>`."""
    e = effective_env(env)
    mode = transport_mode(e)
    if not mode:
        raise RuntimeError("No R2 off-server credentials configured for storage backup")
    key = f"storage/{bucket_id}/{object_name}"
    sha = hashlib.sha256(data).hexdigest()

    if mode == "s3":
        if run_cmd is subprocess.run and not shutil.which("rclone"):
            raise RuntimeError("rclone binary is not installed on this server")
        work = Path(tempfile.mkdtemp(prefix="hec-r2-storage-"))
        os.chmod(work, 0o700)
        try:
            conf_path, remote_bucket = write_r2_rclone_config(work, e)
            payload = work / "payload.bin"
            payload.write_bytes(data)
            os.chmod(payload, 0o600)
            gdrive_backup._run_tool(
                ["rclone", "--config", str(conf_path), "copyto", str(payload), f"{remote_bucket}/{key}"],
                RCLONE_TIMEOUT_S,
                run_cmd,
            )
        finally:
            shutil.rmtree(work, ignore_errors=True)
        return {"stored": True, "transport": "s3", "key": key, "size": len(data), "sha256": sha}

    qs = urllib.parse.urlencode({"key": key, "sha256": sha})
    url = f"{worker_url(e)}/v1/storage-backup?{qs}"
    headers: dict[str, str] = {
        "Content-Type": content_type or "application/octet-stream",
        "Content-Length": str(len(data)),
    }
    svc = _clean(e.get("SUPABASE_SERVICE_ROLE_KEY"))
    skey = _clean(e.get("HEC_FILES_SERVER_KEY"))
    if svc:
        headers["Authorization"] = f"Bearer {svc}"
        headers["x-hec-as"] = "service"
    if skey:
        headers["x-hec-server-key"] = skey
    status, body = http_fn("PUT", url, headers, data, HTTP_TIMEOUT_S)
    if status // 100 != 2:
        detail = body.decode("utf-8", "replace")[:180]
        raise RuntimeError(f"Worker PUT /v1/storage-backup answered HTTP {status}: {detail}")
    return {"stored": True, "transport": "worker", "key": key, "size": len(data), "sha256": sha}


def r2_budget_summary(
    *,
    hourly_keep: int = KEEP_HOURLY_R2,
    hourly_lifecycle_lag: int = 24,
    daily_keep: int = KEEP_DAILY_R2,
    monthly_keep: int = KEEP_MONTHLY_R2,
    archive_mb: float = 22.0,
    storage_files_gb: float = 0.45,
    hec_files_gb: float = 3.50,
) -> dict[str, Any]:
    """Compute account-wide R2 storage across `hec-backups` and `hec-files` against R2's 10.00 GB free limit.

    Includes R2 lifecycle evaluation headroom (`hourly_lifecycle_lag`, up to 24h when using bucket lifecycle rules;
    0 when S3 rclone prunes immediately on each run).
    """
    mb_to_gb = 1.0 / 1000.0  # Cloudflare R2 bills in decimal GB (10^9 bytes)
    hourly_steady_gb = round(hourly_keep * archive_mb * mb_to_gb, 3)
    hourly_lifecycle_max_gb = round((hourly_keep + max(0, hourly_lifecycle_lag)) * archive_mb * mb_to_gb, 3)
    daily_gb = round(daily_keep * archive_mb * mb_to_gb, 3)
    monthly_gb = round(monthly_keep * archive_mb * mb_to_gb, 3)
    backups_steady_gb = round(hourly_steady_gb + daily_gb + monthly_gb + storage_files_gb, 3)
    backups_max_gb = round(hourly_lifecycle_max_gb + daily_gb + monthly_gb + storage_files_gb, 3)
    account_steady_gb = round(backups_steady_gb + hec_files_gb, 3)
    account_max_gb = round(backups_max_gb + hec_files_gb, 3)
    return {
        "free_limit_gb": R2_FREE_TIER_GB,
        "within_free_tier": account_max_gb < R2_FREE_TIER_GB,
        "headroom_gb": round(R2_FREE_TIER_GB - account_max_gb, 3),
        "hec_backups": {
            "hourly_steady_gb": hourly_steady_gb,
            "hourly_lifecycle_peak_gb": hourly_lifecycle_max_gb,
            "daily_gb": daily_gb,
            "monthly_gb": monthly_gb,
            "storage_files_gb": round(storage_files_gb, 3),
            "subtotal_steady_gb": backups_steady_gb,
            "subtotal_peak_gb": backups_max_gb,
        },
        "hec_files_gb": round(hec_files_gb, 3),
        "account_total_steady_gb": account_steady_gb,
        "account_total_peak_gb": account_max_gb,
    }
