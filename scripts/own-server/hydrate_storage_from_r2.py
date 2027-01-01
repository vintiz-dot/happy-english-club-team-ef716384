#!/usr/bin/env python3
"""Hydrate all Supabase Storage files from Cloudflare R2 (hec-backups/storage/*) into hec-supa-storage.

Verifies the very first hydrated public object end-to-end through http://127.0.0.1:8000/storage/v1/object/public/...
before hydrating the full set with 8 concurrent workers.
"""
from __future__ import annotations

import concurrent.futures
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ETC = Path("/etc/hec-supabase")
STORAGE_ROOT = Path("/var/lib/hec-supabase/storage/stub/stub")
WORKER_BASE = "https://hec-files.vintizfjes.workers.dev"
USER_AGENT = "hec-storage-hydrator/1.0"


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
  'mimetype', coalesce(o.metadata->>'mimetype', 'application/octet-stream'),
  'cache_control', coalesce(o.metadata->>'cacheControl', 'max-age=3600')
)::text
FROM storage.objects o
JOIN storage.buckets b ON b.id = o.bucket_id
ORDER BY b.public DESC, coalesce((o.metadata->>'size')::bigint, 0) ASC;
"""
    p = subprocess.run(
        ["docker", "exec", "-i", "-e", f"PGPASSWORD={db_pw}", "hec-supa-db",
         "psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "-X", "-q", "-At"],
        input=sql.encode("utf-8"),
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
    try:
        os.setxattr(target, b"user.supabase.content-type", mimetype.encode("utf-8"))
        os.setxattr(target, b"user.supabase.cache-control", cache_control.encode("utf-8"))
    except OSError:
        pass


def hydrate_one(obj: dict, server_key: str) -> tuple[bool, int, str]:
    target = dest_path_for(obj)
    expected_size = int(obj["size"] or 0)
    if target.exists() and (expected_size == 0 or target.stat().st_size == expected_size):
        set_metadata_xattrs(target, obj["mimetype"], obj["cache_control"])
        return True, target.stat().st_size, "cached"

    r2_key = f"storage/{obj['bucket_id']}/{obj['name']}"
    url = f"{WORKER_BASE}/v1/storage-backup?key={urllib.parse.quote(r2_key, safe='')}"
    req = urllib.request.Request(url, headers={
        "x-hec-server-key": server_key,
        "User-Agent": USER_AGENT,
    })
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.parent / f".tmp.{os.getpid()}.{os.urandom(4).hex()}"
    try:
        with urllib.request.urlopen(req, timeout=180) as resp, open(tmp, "wb") as out:
            while True:
                chunk = resp.read(256 * 1024)
                if not chunk:
                    break
                out.write(chunk)
        set_metadata_xattrs(tmp, obj["mimetype"], obj["cache_control"])
        os.chmod(tmp, 0o644)
        os.replace(tmp, target)
        return True, target.stat().st_size, "downloaded"
    except Exception as e:
        tmp.unlink(missing_ok=True)
        return False, 0, f"{obj['bucket_id']}/{obj['name']}: {e}"


def verify_public_read(obj: dict) -> None:
    enc_path = "/".join(urllib.parse.quote(seg, safe="") for seg in obj["name"].split("/"))
    url = f"http://127.0.0.1:8000/storage/v1/object/public/{urllib.parse.quote(obj['bucket_id'], safe='')}/{enc_path}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = resp.read()
        ct = resp.headers.get("Content-Type", "")
        if resp.status != 200 or (obj["size"] and len(body) != obj["size"]):
            raise RuntimeError(f"Public read mismatch: status={resp.status} len={len(body)} expected={obj['size']}")
        print(f"Verified live Storage read: {obj['bucket_id']}/{obj['name']} -> HTTP 200 ({len(body)} bytes, {ct})", flush=True)


def main() -> int:
    keys = json.loads((ETC / "keys.json").read_text(encoding="utf-8"))
    server_key = load_server_key()
    objs = list_storage_objects(keys["db_password"])
    print(f"Found {len(objs)} objects in storage.objects to hydrate.", flush=True)
    if not objs:
        return 0

    # 1. Hydrate & verify the very first public file end-to-end before batching
    first_pub = next((o for o in objs if o["public"]), objs[0])
    ok, sz, msg = hydrate_one(first_pub, server_key)
    if not ok:
        raise RuntimeError(f"First object hydration failed: {msg}")
    if first_pub["public"]:
        verify_public_read(first_pub)

    # 2. Hydrate all objects in parallel
    done = 0
    total_bytes = 0
    failures: list[str] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(hydrate_one, o, server_key) for o in objs]
        for f in concurrent.futures.as_completed(futs):
            ok, sz, msg = f.result()
            if ok:
                done += 1
                total_bytes += sz
            else:
                failures.append(msg)

    print(f"Hydrated {done}/{len(objs)} objects ({total_bytes / 1048576:.1f} MiB). Failures: {len(failures)}", flush=True)
    if failures:
        for err in failures[:10]:
            print("  FAIL:", err, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
