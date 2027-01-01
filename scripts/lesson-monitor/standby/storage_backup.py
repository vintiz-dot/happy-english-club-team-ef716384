"""Copy new or updated Supabase Storage files on the self-hosted server to Cloudflare R2 (`hec-backups/storage/*`),
and count files without an off-server copy.

Replaces the retired `storage-backup` pg_cron job on the self-hosted server (`hec-storage-backup.timer`, hourly at :41).
Writes `public.ops_storage_backups` and `public.ops_storage_backup_runs` so Admin > Fix it (`ops_storage_backup_status`)
continues to show live file backup health.

Modes:
  - `python3 storage_backup.py`                 copy pending files (up to BUDGET_BYTES, skipping during lessons)
  - `python3 storage_backup.py --all`           copy every pending file without a per-run byte cap
  - `python3 storage_backup.py --status`        read-only JSON summary including exact `without_copy` count
  - `python3 storage_backup.py --status --require-zero`   exit 1 if `without_copy > 0`
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable, Mapping

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import db_backup  # noqa: E402
import r2_offsite  # noqa: E402

BUDGET_BYTES = int(os.environ.get("HEC_STORAGE_BACKUP_BUDGET_BYTES", str(100 * 1024 * 1024)))
BUDGET_S = int(os.environ.get("HEC_STORAGE_BACKUP_BUDGET_S", "300"))
BATCH_LIMIT = 500
DEFAULT_GATEWAY = "http://127.0.0.1:8000"
DEFAULT_STORAGE_ROOT = Path("/var/lib/hec-supabase/storage/stub/stub")
USER_AGENT = "hec-storage-backup/1"

COUNT_STATUS_SQL = r"""
WITH objs AS (
  SELECT
    o.bucket_id,
    o.name,
    coalesce((o.metadata->>'size')::bigint, 0) AS bytes,
    coalesce(o.updated_at, o.created_at) AS obj_updated_at,
    b.object_updated_at AS backed_updated_at
  FROM storage.objects o
  LEFT JOIN public.ops_storage_backups b
    ON b.bucket_id = o.bucket_id AND b.name = o.name
  WHERE o.name IS NOT NULL
    AND right(o.name, 1) <> '/'
    AND o.name !~ '(^|/)\.emptyFolderPlaceholder$'
),
unbacked_by_bucket AS (
  SELECT bucket_id, count(*)::bigint AS c
  FROM objs
  WHERE backed_updated_at IS NULL OR (obj_updated_at IS NOT NULL AND obj_updated_at > backed_updated_at)
  GROUP BY bucket_id
)
SELECT json_build_object(
  'files', (SELECT count(*)::bigint FROM objs),
  'bytes', (SELECT coalesce(sum(bytes), 0)::bigint FROM objs),
  'copied', (SELECT count(*)::bigint FROM objs WHERE backed_updated_at IS NOT NULL AND (obj_updated_at IS NULL OR obj_updated_at <= backed_updated_at)),
  'copied_bytes', (SELECT coalesce(sum(bytes), 0)::bigint FROM objs WHERE backed_updated_at IS NOT NULL AND (obj_updated_at IS NULL OR obj_updated_at <= backed_updated_at)),
  'without_copy', (SELECT count(*)::bigint FROM objs WHERE backed_updated_at IS NULL OR (obj_updated_at IS NOT NULL AND obj_updated_at > backed_updated_at)),
  'without_copy_bytes', (SELECT coalesce(sum(bytes), 0)::bigint FROM objs WHERE backed_updated_at IS NULL OR (obj_updated_at IS NOT NULL AND obj_updated_at > backed_updated_at)),
  'by_bucket', coalesce((SELECT json_object_agg(bucket_id, c ORDER BY bucket_id) FROM unbacked_by_bucket), '{}'::json)
)::text
"""

LIST_PENDING_SQL = r"""
SELECT
  o.bucket_id,
  o.name,
  o.version,
  coalesce((o.metadata->>'size')::bigint, 0) AS bytes,
  coalesce(o.metadata->>'mimetype', 'application/octet-stream') AS mimetype,
  coalesce(o.updated_at, o.created_at, now()) AS updated_at
FROM storage.objects o
LEFT JOIN public.ops_storage_backups b
  ON b.bucket_id = o.bucket_id AND b.name = o.name
WHERE o.name IS NOT NULL
  AND right(o.name, 1) <> '/'
  AND o.name !~ '(^|/)\.emptyFolderPlaceholder$'
  AND (b.name IS NULL OR coalesce(o.updated_at, o.created_at) > b.object_updated_at)
ORDER BY coalesce(o.updated_at, o.created_at) ASC NULLS FIRST, o.bucket_id, o.name
LIMIT %s
"""


def plan_batch(files: list[dict[str, Any]], budget_bytes: int | None) -> list[dict[str, Any]]:
    """Oldest files first up to `budget_bytes`, always taking at least the first file so large files never stall."""
    if budget_bytes is None or budget_bytes <= 0:
        return list(files)
    out: list[dict[str, Any]] = []
    used = 0
    for item in files:
        sz = max(0, int(item.get("bytes") or 0))
        if out and used + sz > budget_bytes:
            break
        out.append(item)
        used += sz
    return out


def count_files_without_copy(conn) -> dict[str, Any]:
    """Return exact counts of total Storage files, copied files, and files without an up-to-date R2 copy."""
    raw = conn.execute(COUNT_STATUS_SQL).fetchone()[0]
    data = json.loads(raw)
    return {
        "files": int(data.get("files") or 0),
        "bytes": int(data.get("bytes") or 0),
        "copied": int(data.get("copied") or 0),
        "copied_bytes": int(data.get("copied_bytes") or 0),
        "without_copy": int(data.get("without_copy") or 0),
        "without_copy_bytes": int(data.get("without_copy_bytes") or 0),
        "by_bucket": dict(data.get("by_bucket") or {}),
    }


def list_pending_files(conn, limit: int = BATCH_LIMIT) -> list[dict[str, Any]]:
    rows = conn.execute(LIST_PENDING_SQL, (max(1, int(limit)),)).fetchall()
    return [
        {
            "bucket_id": r[0],
            "name": r[1],
            "version": r[2],
            "bytes": int(r[3] or 0),
            "mimetype": str(r[4] or "application/octet-stream"),
            "updated_at": r[5],
        }
        for r in rows
    ]


def _safe_disk_path(root: Path, bucket_id: str, name: str, version: str | None) -> Path | None:
    if not bucket_id or "/" in bucket_id or "\\" in bucket_id or ".." in bucket_id:
        return None
    parts = [seg for seg in name.split("/") if seg]
    if not parts or any(seg in (".", "..") or "\\" in seg for seg in parts):
        return None
    base_root = root.resolve()
    candidate = base_root.joinpath(bucket_id, *parts)
    if version:
        if "/" in version or "\\" in version or version in (".", ".."):
            return None
        ver_path = candidate / version
        if ver_path.exists() and not ver_path.is_symlink() and ver_path.is_file():
            if base_root in ver_path.resolve().parents:
                return ver_path
    if candidate.exists() and not candidate.is_symlink() and candidate.is_file():
        if base_root in candidate.resolve().parents:
            return candidate
    return None


def _default_get_http(url: str, headers: dict[str, str], timeout: int = 180) -> tuple[int, bytes, str]:
    req = urllib.request.Request(url, method="GET", headers={"User-Agent": USER_AGENT, **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read(), resp.headers.get("Content-Type") or "application/octet-stream"
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(), "application/octet-stream"


def read_source_object(
    item: dict[str, Any],
    *,
    env: Mapping[str, str] | None = None,
    get_http: Callable[[str, dict[str, str], int], tuple[int, bytes, str]] = _default_get_http,
) -> tuple[bytes, str]:
    """Read one Storage object's bytes via the Storage HTTP API (or local storage root fallback when configured)."""
    e = r2_offsite.effective_env(env)
    gateway = (e.get("HEC_STORAGE_API_URL") or DEFAULT_GATEWAY).strip().rstrip("/")
    svc = (e.get("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    bucket_id = str(item["bucket_id"])
    name = str(item["name"])
    expected = int(item.get("bytes") or 0)
    fallback_mime = str(item.get("mimetype") or "application/octet-stream")

    http_err: str | None = None
    if svc and gateway:
        enc_bucket = urllib.parse.quote(bucket_id, safe="")
        enc_path = "/".join(urllib.parse.quote(seg, safe="") for seg in name.split("/"))
        url = f"{gateway}/storage/v1/object/authenticated/{enc_bucket}/{enc_path}"
        try:
            st, data, ct = get_http(url, {"Authorization": f"Bearer {svc}", "apikey": svc}, 180)
            if st == 200:
                if expected > 0 and len(data) != expected:
                    raise RuntimeError(f"size mismatch reading {bucket_id} object (got {len(data)}, expected {expected})")
                return data, ct or fallback_mime
            http_err = f"Storage API HTTP {st}"
        except OSError as exc:
            http_err = f"Storage API unreachable ({type(exc).__name__})"

    raw_root = (e.get("HEC_STORAGE_ROOT") or "").strip()
    storage_root = Path(raw_root) if raw_root else (DEFAULT_STORAGE_ROOT if env is None else None)
    if storage_root and storage_root.is_dir() and not storage_root.is_symlink():
        disk_file = _safe_disk_path(storage_root, bucket_id, name, item.get("version"))
        if disk_file is not None:
            data = disk_file.read_bytes()
            if expected > 0 and len(data) != expected:
                raise RuntimeError(f"disk size mismatch in {bucket_id} (got {len(data)}, expected {expected})")
            return data, fallback_mime

    raise RuntimeError(http_err or f"Object not readable from Storage API or disk in bucket {bucket_id}")


def record_copied(conn, bucket_id: str, name: str, size: int, updated_at) -> None:
    conn.execute(
        "INSERT INTO public.ops_storage_backups (bucket_id, name, bytes, object_updated_at, copied_at) "
        "VALUES (%s, %s, %s, %s, now()) "
        "ON CONFLICT (bucket_id, name) DO UPDATE SET "
        "bytes = EXCLUDED.bytes, object_updated_at = EXCLUDED.object_updated_at, copied_at = EXCLUDED.copied_at",
        (bucket_id, name, size, updated_at),
    )


def record_run(conn, *, copied: int, bytes_copied: int, left_to_copy: int, skipped: str | None = None, error: str | None = None) -> None:
    conn.execute(
        "INSERT INTO public.ops_storage_backup_runs (copied, bytes, left_to_copy, skipped, error) "
        "VALUES (%s, %s, %s, %s, %s)",
        (copied, bytes_copied, left_to_copy, skipped, error[:500] if error else None),
    )


def sync_once(
    conn,
    *,
    env: Mapping[str, str] | None = None,
    during_lesson: bool = False,
    busy_fn: Callable[[], bool] | None = None,
    copy_all: bool = False,
    budget_bytes: int = BUDGET_BYTES,
    budget_s: int = BUDGET_S,
    get_http: Callable[[str, dict[str, str], int], tuple[int, bytes, str]] = _default_get_http,
    upload_fn: Callable[..., dict[str, Any]] = r2_offsite.upload_storage_object,
) -> dict[str, Any]:
    """Copy pending Storage files to R2 `hec-backups/storage/*`, update ledger tables, and return exact counts."""
    before = count_files_without_copy(conn)
    if not during_lesson and busy_fn is not None and busy_fn():
        msg = "A lesson was recording or a Lark upload was moving"
        record_run(conn, copied=0, bytes_copied=0, left_to_copy=before["without_copy"], skipped=msg)
        return {
            "ok": True,
            "skipped": msg,
            "copied_now": 0,
            "bytes_now": 0,
            **before,
        }

    if before["without_copy"] == 0:
        record_run(conn, copied=0, bytes_copied=0, left_to_copy=0)
        return {"ok": True, "copied_now": 0, "bytes_now": 0, **before}

    if r2_offsite.transport_mode(env) is None and upload_fn is r2_offsite.upload_storage_object:
        err = "No R2 off-server credentials configured for storage backup"
        record_run(conn, copied=0, bytes_copied=0, left_to_copy=before["without_copy"], error=err)
        return {"ok": False, "copied_now": 0, "bytes_now": 0, "error": err, **before}

    pending = list_pending_files(conn, limit=max(BATCH_LIMIT, before["without_copy"]) if copy_all else BATCH_LIMIT)
    batch = plan_batch(pending, None if copy_all else budget_bytes)
    t0 = time.time()
    copied_now = 0
    bytes_now = 0
    error: str | None = None

    for item in batch:
        if not copy_all and (time.time() - t0) > budget_s:
            break
        try:
            raw_bytes, mime = read_source_object(item, env=env, get_http=get_http)
            upload_fn(item["bucket_id"], item["name"], raw_bytes, mime, env=env)
            record_copied(conn, item["bucket_id"], item["name"], len(raw_bytes), item["updated_at"])
            copied_now += 1
            bytes_now += len(raw_bytes)
        except Exception as exc:  # noqa: BLE001
            error = f"{item['bucket_id']}: {str(exc)[:300]}"
            break

    after = count_files_without_copy(conn)
    record_run(
        conn,
        copied=copied_now,
        bytes_copied=bytes_now,
        left_to_copy=after["without_copy"],
        error=error,
    )
    out: dict[str, Any] = {
        "ok": error is None,
        "copied_now": copied_now,
        "bytes_now": bytes_now,
        **after,
    }
    if error is not None:
        out["error"] = error
    return out


def _open_db(env: Mapping[str, str] | None = None):
    import psycopg

    e = os.environ if env is None else env
    if (e.get("HEC_BACKUP_SOURCE") or "").strip():
        cfg = db_backup.source_config(e)
    else:
        # Default to own-server when /etc/hec-supabase/keys.json exists on the server, else configured source
        default_env = dict(e)
        if Path("/etc/hec-supabase/keys.json").is_file() and not (db_backup.sb.DATA / "backup-source").is_file():
            default_env["HEC_BACKUP_SOURCE"] = "own-server"
        cfg = db_backup.source_config(default_env)
    pw = db_backup.resolve_credentials(cfg, e)
    last_exc: Exception | None = None
    for host in cfg.hosts:
        try:
            conn = psycopg.connect(cfg.dsn(host, pw), autocommit=True)
            conn.execute("SET statement_timeout = '60s'")
            return conn, cfg, pw
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
    raise RuntimeError(f"Could not connect to {cfg.mode} database: {str(last_exc)[:200]}")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Copy new uploaded Storage files to R2 and count files without a copy.")
    ap.add_argument("--status", action="store_true", help="Print file backup counts (`without_copy`) without copying")
    ap.add_argument("--require-zero", action="store_true", help="With --status, exit 1 if any file lacks a copy")
    ap.add_argument("--during-lesson", action="store_true", help="Copy even while a lesson is recording")
    ap.add_argument("--all", action="store_true", help="Copy all pending files without a per-run byte cap")
    args = ap.parse_args(argv)

    try:
        conn, cfg, pw = _open_db()
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(exc)[:300]}), flush=True)
        return 1

    try:
        if args.status:
            st = count_files_without_copy(conn)
            ok = (st["without_copy"] == 0) if args.require_zero else True
            print(json.dumps({"ok": ok, "source": cfg.mode, **st}), flush=True)
            return 0 if ok else 1

        busy_fn = lambda: db_backup.lesson_busy(cfg.hosts)
        res = sync_once(conn, during_lesson=args.during_lesson, busy_fn=busy_fn, copy_all=args.all)
        print(json.dumps({"source": cfg.mode, **res}), flush=True)
        return 0 if res.get("ok") else 1
    finally:
        conn.close()


if __name__ == "__main__":
    sys.exit(main())
