#!/usr/bin/env python3
"""Hydrate all Supabase Storage files from Cloudflare R2 (hec-backups/storage/*) into hec-supa-storage.

Never treats byte-size equality on disk as sufficient: streams each file from R2 via server-key-authenticated
GET /v1/storage-backup, computes SHA-256 and MD5 of the R2 stream, writes atomically with Linux user.supabase.*
xattrs, re-reads the disk file to verify disk_sha256 == r2_sha256, reads every hydrated file back over HTTP through
http://127.0.0.1:8000/storage/v1/object/authenticated/<bucket>/<path> to verify gateway_sha256 == r2_sha256, and
verifies single-part MD5 against storage.objects.metadata->>'eTag'.
Outputs aggregate counts and bucket summaries only (never prints file names containing student/child PII).
"""
from __future__ import annotations

import concurrent.futures
import hashlib
import json
import os
import shlex
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ETC = Path("/etc/hec-supabase")
STORAGE_ROOT = Path("/var/lib/hec-supabase/storage/stub/stub")
MANIFEST_PATH = Path("/var/lib/hec-supabase/storage/.r2-hydration-manifest.json")
WORKER_BASE = "https://hec-files.vintizfjes.workers.dev"
GATEWAY_BASE = "http://127.0.0.1:8000"
USER_AGENT = "hec-storage-hydrator/2.0"


def load_server_key() -> str:
    for line in (ETC / "functions.secrets.env").read_text(encoding="utf-8").splitlines():
        if line.startswith("HEC_FILES_SERVER_KEY="):
            return line.split("=", 1)[1].strip()
    raise RuntimeError("HEC_FILES_SERVER_KEY not found in /etc/hec-supabase/functions.secrets.env")


def list_storage_objects(db_pw: str) -> list[dict]:
    sql = """
SELECT json_build_object(
  'bucket_id', o.bucket_id,
  'name', o.name,
  'version', o.version,
  'public', b.public,
  'size', coalesce((o.metadata->>'size')::bigint, 0),
  'etag', coalesce(trim(both '"' from (o.metadata->>'eTag')), ''),
  'mimetype', coalesce(o.metadata->>'mimetype', 'application/octet-stream'),
  'cache_control', coalesce(o.metadata->>'cacheControl', 'max-age=3600')
)::text
FROM storage.objects o
JOIN storage.buckets b ON b.id = o.bucket_id
WHERE o.name IS NOT NULL
  AND right(o.name, 1) <> '/'
  AND o.name !~ '(^|/)\\.emptyFolderPlaceholder$'
ORDER BY b.public DESC, coalesce((o.metadata->>'size')::bigint, 0) ASC;
"""
    payload = (
        "set -euo pipefail\n"
        f"export PGPASSWORD={shlex.quote(db_pw)}\n"
        "exec psql -h 127.0.0.1 -U supabase_admin -d postgres -X -q -At <<'__SQL__'\n"
        f"{sql}\n"
        "__SQL__\n"
    ).encode("utf-8")
    p = subprocess.run(
        ["docker", "exec", "-i", "hec-supa-db", "bash", "-s"],
        input=payload,
        capture_output=True,
        check=True,
    )
    rows = []
    for line in p.stdout.decode("utf-8", "replace").splitlines():
        line = line.strip()
        if line.startswith("{"):
            rows.append(json.loads(line))
    return rows


def dest_path_for(obj: dict) -> Path:
    base = STORAGE_ROOT / obj["bucket_id"] / obj["name"]
    ver = obj.get("version")
    return base / ver if ver else base


def set_metadata_xattrs(target: Path, mimetype: str, cache_control: str) -> None:
    os.setxattr(target, b"user.supabase.content-type", mimetype.encode("utf-8"))
    os.setxattr(target, b"user.supabase.cache-control", cache_control.encode("utf-8"))


def sha256_file(path: Path) -> tuple[int, str]:
    h = hashlib.sha256()
    n = 0
    with open(path, "rb") as f:
        while True:
            chunk = f.read(256 * 1024)
            if not chunk:
                break
            n += len(chunk)
            h.update(chunk)
    return n, h.hexdigest()


def verify_gateway_sha256(obj: dict, service_key: str) -> tuple[int, str]:
    enc_path = "/".join(urllib.parse.quote(seg, safe="") for seg in obj["name"].split("/"))
    bucket_enc = urllib.parse.quote(obj["bucket_id"], safe="")
    if obj["public"]:
        url = f"{GATEWAY_BASE}/storage/v1/object/public/{bucket_enc}/{enc_path}"
        headers = {"User-Agent": USER_AGENT}
    else:
        url = f"{GATEWAY_BASE}/storage/v1/object/authenticated/{bucket_enc}/{enc_path}"
        headers = {
            "User-Agent": USER_AGENT,
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
        }
    req = urllib.request.Request(url, headers=headers)
    h = hashlib.sha256()
    n = 0
    with urllib.request.urlopen(req, timeout=180) as resp:
        if resp.status != 200:
            raise RuntimeError(f"gateway HTTP {resp.status}")
        while True:
            chunk = resp.read(256 * 1024)
            if not chunk:
                break
            n += len(chunk)
            h.update(chunk)
    return n, h.hexdigest()


def hydrate_one(obj: dict, server_key: str, service_key: str) -> dict:
    target = dest_path_for(obj)
    expected_size = int(obj["size"] or 0)
    r2_key = f"storage/{obj['bucket_id']}/{obj['name']}"
    url = f"{WORKER_BASE}/v1/storage-backup?key={urllib.parse.quote(r2_key, safe='')}"
    req = urllib.request.Request(url, headers={
        "x-hec-server-key": server_key,
        "User-Agent": USER_AGENT,
    })
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.parent / f".tmp.{os.getpid()}.{os.urandom(4).hex()}"
    try:
        r2_sha = hashlib.sha256()
        r2_md5 = hashlib.md5()
        r2_size = 0
        with urllib.request.urlopen(req, timeout=240) as resp, open(tmp, "wb") as out:
            cl = resp.headers.get("Content-Length")
            while True:
                chunk = resp.read(256 * 1024)
                if not chunk:
                    break
                out.write(chunk)
                r2_size += len(chunk)
                r2_sha.update(chunk)
                r2_md5.update(chunk)
            if cl is not None and int(cl) != r2_size:
                raise RuntimeError(f"truncated R2 stream ({r2_size} != Content-Length {cl})")

        if expected_size > 0 and r2_size != expected_size:
            raise RuntimeError(f"size mismatch vs storage.objects ({r2_size} != {expected_size})")

        set_metadata_xattrs(tmp, obj["mimetype"], obj["cache_control"])
        os.chmod(tmp, 0o644)
        os.replace(tmp, target)

        disk_size, disk_sha = sha256_file(target)
        r2_sha_hex = r2_sha.hexdigest()
        r2_md5_hex = r2_md5.hexdigest()
        if disk_size != r2_size or disk_sha != r2_sha_hex:
            raise RuntimeError("disk readback SHA-256 mismatch")

        gw_size, gw_sha = verify_gateway_sha256(obj, service_key)
        if gw_size != r2_size or gw_sha != r2_sha_hex:
            raise RuntimeError("gateway HTTP readback SHA-256 mismatch")

        etag = (obj.get("etag") or "").lower()
        is_single_md5 = len(etag) == 32 and all(c in "0123456789abcdef" for c in etag)
        md5_etag_match = (r2_md5_hex == etag) if is_single_md5 else None
        if is_single_md5 and not md5_etag_match:
            raise RuntimeError("R2 MD5 does not match storage.objects metadata.eTag")

        return {
            "ok": True,
            "bucket_id": obj["bucket_id"],
            "name": obj["name"],
            "size": r2_size,
            "r2_sha256": r2_sha_hex,
            "disk_sha256_match": True,
            "gateway_sha256_match": True,
            "md5_etag_checked": is_single_md5,
            "md5_etag_match": bool(md5_etag_match) if is_single_md5 else None,
        }
    except Exception as e:
        tmp.unlink(missing_ok=True)
        return {
            "ok": False,
            "bucket_id": obj["bucket_id"],
            "size": 0,
            "error": f"{obj['bucket_id']}: {str(e)[:160]}",
        }


def main() -> int:
    keys = json.loads((ETC / "keys.json").read_text(encoding="utf-8"))
    server_key = load_server_key()
    service_key = keys["service_role_key"]
    objs = list_storage_objects(keys["db_password"])
    print(f"Found {len(objs)} non-placeholder files in storage.objects to hydrate.", flush=True)
    if not objs:
        return 0

    # 1. Hydrate & verify first object end-to-end before fan-out
    first = objs[0]
    first_res = hydrate_one(first, server_key, service_key)
    if not first_res["ok"]:
        raise RuntimeError(f"First object hydration failed: {first_res.get('error')}")
    print(
        f"First object verified end-to-end: bucket={first['bucket_id']} bytes={first_res['size']} "
        f"disk_sha256_match={first_res['disk_sha256_match']} gateway_sha256_match={first_res['gateway_sha256_match']}",
        flush=True,
    )

    # 2. Hydrate remaining objects with 6 workers
    results = [first_res]
    rest = objs[1:]
    if rest:
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            futs = [pool.submit(hydrate_one, o, server_key, service_key) for o in rest]
            for fut in concurrent.futures.as_completed(futs):
                results.append(fut.result())

    ok_rows = [r for r in results if r["ok"]]
    failures = [r for r in results if not r["ok"]]
    total_bytes = sum(r["size"] for r in ok_rows)
    disk_sha_matches = sum(1 for r in ok_rows if r["disk_sha256_match"])
    gw_sha_matches = sum(1 for r in ok_rows if r["gateway_sha256_match"])
    md5_checked = sum(1 for r in ok_rows if r["md5_etag_checked"])
    md5_matches = sum(1 for r in ok_rows if r["md5_etag_match"])

    by_bucket: dict[str, dict] = {}
    for r in ok_rows:
        b = by_bucket.setdefault(r["bucket_id"], {"files": 0, "bytes": 0})
        b["files"] += 1
        b["bytes"] += r["size"]

    # Save root-only manifest (0600)
    manifest_data = {
        "total_objects": len(objs),
        "loaded": len(ok_rows),
        "failures": len(failures),
        "total_bytes": total_bytes,
        "disk_sha256_matches": disk_sha_matches,
        "gateway_sha256_matches": gw_sha_matches,
        "single_part_md5_etag_checked": md5_checked,
        "single_part_md5_etag_matches": md5_matches,
        "by_bucket": dict(sorted(by_bucket.items())),
        "objects": [
            {"bucket_id": r["bucket_id"], "name": r["name"], "size": r["size"], "sha256": r["r2_sha256"]}
            for r in ok_rows
        ],
    }
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp_m = MANIFEST_PATH.with_suffix(".tmp")
    tmp_m.write_text(json.dumps(manifest_data, indent=2), encoding="utf-8")
    os.chmod(tmp_m, 0o600)
    os.replace(tmp_m, MANIFEST_PATH)

    summary = {k: v for k, v in manifest_data.items() if k != "objects"}
    print("HYDRATION_SUMMARY=" + json.dumps(summary), flush=True)
    if failures:
        for f in failures[:10]:
            print("  FAIL:", f["error"], file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
