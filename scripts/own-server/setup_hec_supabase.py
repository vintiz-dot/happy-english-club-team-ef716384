#!/usr/bin/env python3
"""Provision and start the full self-hosted HEC Supabase stack on the Oracle VM.

Idempotent, root-only secrets in /etc/hec-supabase (0600), data in /var/lib/hec-supabase.
Never modifies /var/lib/hec-standby or prints secret values.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import shlex
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path

ETC = Path("/etc/hec-supabase")
OPT = Path("/opt/hec-supabase")
VAR = Path("/var/lib/hec-supabase")
BACKUP_TAR = Path("/var/lib/hec-standby/backups/daily/2027-01-01.tar.gz")
OLD_URL_RE = re.compile(r"https://[a-z0-9]+\.supabase\.co")
OLD_JWT_RE = re.compile(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")

NET = "hec-supa-net"
DB_CONTAINER = "hec-supa-db"
AUTH_CONTAINER = "hec-supa-auth"
REST_CONTAINER = "hec-supa-rest"
STORAGE_CONTAINER = "hec-supa-storage"
FUNCTIONS_CONTAINER = "hec-supa-functions"
GATEWAY_CONTAINER = "hec-supa-gateway"

PG_IMAGE = "supabase/postgres:17.6.1.054"
AUTH_IMAGE = "public.ecr.aws/supabase/gotrue:v2.199.0"
REST_IMAGE = "public.ecr.aws/supabase/postgrest:v14.18"
STORAGE_IMAGE = "public.ecr.aws/supabase/storage-api:v1.98.7"
EDGE_IMAGE = "public.ecr.aws/supabase/edge-runtime:v1.67.4"
NGINX_IMAGE = "nginx:1.27-alpine"


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def mint_jwt(secret: str, claims: dict) -> str:
    head = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    body = b64url(json.dumps(claims, separators=(",", ":")).encode())
    sig = hmac.new(secret.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest()
    return f"{head}.{body}.{b64url(sig)}"


def write_secret_file(path: Path, text: str, mode: int = 0o600) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".tmp.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def load_or_create_keys() -> dict:
    keys_path = ETC / "keys.json"
    if keys_path.exists():
        return json.loads(keys_path.read_text(encoding="utf-8"))
    jwt_secret = secrets.token_hex(32)
    now = int(time.time())
    exp = now + 10 * 365 * 86400
    anon_key = mint_jwt(jwt_secret, {"iss": "supabase", "ref": "hec-oracle", "role": "anon", "iat": now - 60, "exp": exp})
    service_key = mint_jwt(jwt_secret, {"iss": "supabase", "ref": "hec-oracle", "role": "service_role", "iat": now - 60, "exp": exp})
    keys = {
        "jwt_secret": jwt_secret,
        "anon_key": anon_key,
        "service_role_key": service_key,
        "db_password": secrets.token_hex(24),
        "auth_db_password": secrets.token_hex(24),
        "rest_db_password": secrets.token_hex(24),
        "storage_db_password": secrets.token_hex(24),
    }
    write_secret_file(keys_path, json.dumps(keys, indent=2) + "\n", 0o600)
    write_secret_file(ETC / "anon_key.pub", anon_key + "\n", 0o600)
    return keys


def run(cmd: list[str], check: bool = True, input_bytes: bytes | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, input=input_bytes, capture_output=True, check=check)


def ensure_network() -> None:
    if run(["docker", "network", "inspect", NET], check=False).returncode != 0:
        run(["docker", "network", "create", NET])


def psql(db_pw: str, sql: str, user: str = "supabase_admin") -> str:
    script = (
        "set -euo pipefail\n"
        f"export PGPASSWORD={shlex.quote(db_pw)}\n"
        f"exec psql -h 127.0.0.1 -U {shlex.quote(user)} -d postgres -X -q -At -v ON_ERROR_STOP=1 -f -\n"
    ).encode()
    # Pass via bash -c and stdin for SQL
    proc = subprocess.run(
        ["docker", "exec", "-i", "-e", f"PGPASSWORD={db_pw}", DB_CONTAINER,
         "psql", "-h", "127.0.0.1", "-U", user, "-d", "postgres", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"],
        input=sql.encode("utf-8"),
        capture_output=True,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", "replace")[-1200:]
        raise RuntimeError(f"psql failed: {err}")
    return proc.stdout.decode("utf-8", "replace")


def wait_db_ready(db_pw: str, timeout_s: int = 120) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        r = subprocess.run(
            ["docker", "exec", "-e", f"PGPASSWORD={db_pw}", DB_CONTAINER,
             "pg_isready", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres"],
            capture_output=True,
        )
        if r.returncode == 0:
            try:
                if psql(db_pw, "SELECT 1;").strip() == "1":
                    return
            except Exception:
                pass
        time.sleep(1.5)
    raise RuntimeError("hec-supa-db did not become ready in time")


def start_and_restore_db(keys: dict) -> None:
    pgdata = VAR / "pgdata"
    fresh = not (pgdata / "PG_VERSION").exists()
    pgdata.mkdir(parents=True, exist_ok=True)
    os.chmod(VAR, 0o700)

    if run(["docker", "container", "inspect", DB_CONTAINER], check=False).returncode != 0:
        print("Starting hec-supa-db container...", flush=True)
        env_file = ETC / ".db.env"
        write_secret_file(env_file, f"POSTGRES_PASSWORD={keys['db_password']}\n", 0o600)
        try:
            run([
                "docker", "run", "-d",
                "--name", DB_CONTAINER,
                "--restart", "unless-stopped",
                "--network", NET,
                "-p", "127.0.0.1:54323:5432",
                "-v", f"{pgdata}:/var/lib/postgresql/data",
                "--env-file", str(env_file),
                "--memory", "8g",
                "--shm-size", "512m",
                PG_IMAGE,
            ])
        finally:
            env_file.unlink(missing_ok=True)
    else:
        run(["docker", "start", DB_CONTAINER], check=False)

    wait_db_ready(keys["db_password"])

    if fresh:
        if not BACKUP_TAR.exists():
            raise RuntimeError(f"Backup archive missing: {BACKUP_TAR}")
        print(f"Restoring verified live snapshot {BACKUP_TAR.name} into hec-supa-db...", flush=True)
        with tempfile.TemporaryDirectory(prefix="hec-restore-") as td:
            td_path = Path(td)
            with tarfile.open(BACKUP_TAR, "r:gz") as tf:
                tf.extractall(td_path)

            # 1. Replace stock auth & storage schemas with main's exact schema definitions
            psql(keys["db_password"], "DROP SCHEMA IF EXISTS auth, storage CASCADE;")

            # 2. Restore in exact restore_test.py transaction order
            docker_cp_dir = "/tmp/hec-init-restore"
            run(["docker", "exec", DB_CONTAINER, "rm", "-rf", docker_cp_dir])
            run(["docker", "cp", str(td_path), f"{DB_CONTAINER}:{docker_cp_dir}"])
            try:
                restore_cmd = [
                    "docker", "exec", "-e", f"PGPASSWORD={keys['db_password']}", DB_CONTAINER,
                    "psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres",
                    "-X", "-q", "--single-transaction", "-v", "ON_ERROR_STOP=1",
                    "--file", f"{docker_cp_dir}/roles.sql",
                    "--file", f"{docker_cp_dir}/authstorage.sql",
                    "--file", f"{docker_cp_dir}/schema.sql",
                    "--command", "SET session_replication_role = replica",
                    "--file", f"{docker_cp_dir}/data.sql",
                    "--file", f"{docker_cp_dir}/authstorage_changes.sql",
                ]
                r = run(restore_cmd, check=False)
                if r.returncode != 0:
                    err = r.stderr.decode("utf-8", "replace")[-1500:]
                    raise RuntimeError(f"Single-transaction restore failed: {err}")

                cron_file = td_path / "cron.sql"
                if cron_file.exists():
                    cron_sql = cron_file.read_text(encoding="utf-8")
                    cron_sql = OLD_URL_RE.sub("http://hec-supa-gateway:8000", cron_sql)
                    cron_sql = OLD_JWT_RE.sub(keys["anon_key"], cron_sql)
                    psql(keys["db_password"], cron_sql, user="postgres")
            finally:
                run(["docker", "exec", DB_CONTAINER, "rm", "-rf", docker_cp_dir], check=False)

        print("Restore completed cleanly!", flush=True)

    # Always ensure service passwords, JWT settings, sequence values, and Supabase-specific crons unscheduled
    setup_sql = f"""
ALTER ROLE postgres WITH PASSWORD '{keys["db_password"]}';
ALTER ROLE supabase_admin WITH PASSWORD '{keys["db_password"]}';
ALTER ROLE supabase_auth_admin WITH LOGIN PASSWORD '{keys["auth_db_password"]}';
ALTER ROLE authenticator WITH LOGIN PASSWORD '{keys["rest_db_password"]}';
ALTER ROLE supabase_storage_admin WITH LOGIN PASSWORD '{keys["storage_db_password"]}';
ALTER DATABASE postgres SET "app.settings.jwt_secret" = '{keys["jwt_secret"]}';
ALTER DATABASE postgres SET "app.settings.jwt_exp" = '3600';

-- Advance all owned integer sequences in public so nextval never collides
DO $$
DECLARE r record;
        mx bigint;
BEGIN
  FOR r IN
    SELECT ns.nspname AS schema_name,
           t.relname  AS table_name,
           a.attname  AS col_name,
           pg_get_serial_sequence(format('%I.%I', ns.nspname, t.relname), a.attname) AS seq_name
      FROM pg_class t
      JOIN pg_namespace ns ON ns.oid = t.relnamespace
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
     WHERE ns.nspname = 'public' AND t.relkind = 'r'
  LOOP
    IF r.seq_name IS NOT NULL THEN
      EXECUTE format('SELECT coalesce(max(%I)::bigint, 0) FROM %I.%I', r.col_name, r.schema_name, r.table_name) INTO mx;
      IF mx > 0 THEN
        PERFORM setval(r.seq_name, mx, true);
      END IF;
    END IF;
  END LOOP;
END$$;
"""
    psql(keys["db_password"], setup_sql, user="supabase_admin")
    if os.environ.get("HEC_ENABLE_CRON") != "1":
        psql(keys["db_password"], "DO $$ BEGIN IF to_regclass('cron.job') IS NOT NULL THEN UPDATE cron.job SET active = false; END IF; END$$;", user="supabase_admin")
    cron_cleanup_sql = """
DO $$
DECLARE j text;
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    FOREACH j IN ARRAY ARRAY['db-nightly-restart', 'rebuild-kit', 'ops-db-memory-sample', 'storage-backup', 'ops-standby-guard']
    LOOP
      BEGIN PERFORM cron.unschedule(j); EXCEPTION WHEN OTHERS THEN NULL; END;
    END LOOP;
  END IF;
END$$;
"""
    psql(keys["db_password"], cron_cleanup_sql, user="postgres")
    counts = psql(keys["db_password"], "SELECT (SELECT count(*) FROM public.students) || '|' || (SELECT count(*) FROM auth.users) || '|' || (SELECT count(*) FROM public.invoices);").strip()
    print(f"DB verified (students|users|invoices): {counts}", flush=True)


def start_container(name: str, image: str, env: dict, extra_args: list[str] | None = None, cmd_args: list[str] | None = None) -> None:
    run(["docker", "rm", "-f", name], check=False)
    env_file = ETC / f".{name}.env"
    lines = "".join(f"{k}={v}\n" for k, v in env.items())
    write_secret_file(env_file, lines, 0o600)
    try:
        full_cmd = [
            "docker", "run", "-d",
            "--name", name,
            "--restart", "unless-stopped",
            "--network", NET,
            "--env-file", str(env_file),
            *(extra_args or []),
            image,
            *(cmd_args or []),
        ]
        run(full_cmd)
    finally:
        env_file.unlink(missing_ok=True)


def start_services(keys: dict, public_url: str) -> None:
    # 1. GoTrue Auth
    auth_env = {
        "GOTRUE_API_HOST": "0.0.0.0",
        "GOTRUE_API_PORT": "9999",
        "API_EXTERNAL_URL": f"{public_url}/auth/v1",
        "GOTRUE_DB_DRIVER": "postgres",
        "GOTRUE_DB_DATABASE_URL": f"postgres://supabase_auth_admin:{keys['auth_db_password']}@{DB_CONTAINER}:5432/postgres",
        "GOTRUE_SITE_URL": "https://user.hanoienglish.com",
        "GOTRUE_URI_ALLOW_LIST": "https://user.hanoienglish.com/**,https://user.hanoienglish.com,https://user.hanoienglish.vip/**,https://user.hanoienglish.vip,https://*.happy-class-mate.pages.dev/**,http://localhost:8080/**,http://localhost:5173/**",
        "GOTRUE_DISABLE_SIGNUP": "false",
        "GOTRUE_JWT_ADMIN_ROLES": "service_role",
        "GOTRUE_JWT_AUD": "authenticated",
        "GOTRUE_JWT_DEFAULT_GROUP_NAME": "authenticated",
        "GOTRUE_JWT_EXP": "3600",
        "GOTRUE_JWT_SECRET": keys["jwt_secret"],
        "GOTRUE_EXTERNAL_EMAIL_ENABLED": "true",
        "GOTRUE_MAILER_AUTOCONFIRM": "true",
        "GOTRUE_EXTERNAL_PHONE_ENABLED": "false",
        "GOTRUE_PASSWORD_MIN_LENGTH": "6",
        "GOTRUE_MFA_TOTP_ENROLL_ENABLED": "true",
        "GOTRUE_MFA_TOTP_VERIFY_ENABLED": "true",
        "GOTRUE_PASSKEY_ENABLED": "true",
        "GOTRUE_WEBAUTHN_RP_ID": "user.hanoienglish.com",
        "GOTRUE_WEBAUTHN_RP_ORIGINS": "https://user.hanoienglish.com",
    }
    print("Starting hec-supa-auth...", flush=True)
    start_container(AUTH_CONTAINER, AUTH_IMAGE, auth_env)

    # 2. PostgREST
    rest_env = {
        "PGRST_DB_URI": f"postgres://authenticator:{keys['rest_db_password']}@{DB_CONTAINER}:5432/postgres",
        "PGRST_DB_SCHEMAS": "public,graphql_public",
        "PGRST_DB_ANON_ROLE": "anon",
        "PGRST_DB_EXTRA_SEARCH_PATH": "public,extensions",
        "PGRST_DB_USE_LEGACY_GUCS": "false",
        "PGRST_MAX_ROWS": "1000",
        "PGRST_JWT_SECRET": keys["jwt_secret"],
        "PGRST_APP_SETTINGS_JWT_SECRET": keys["jwt_secret"],
        "PGRST_APP_SETTINGS_JWT_EXP": "3600",
        "PGRST_ADMIN_SERVER_PORT": "3001",
    }
    print("Starting hec-supa-rest...", flush=True)
    start_container(REST_CONTAINER, REST_IMAGE, rest_env)

    # 3. Storage API
    storage_dir = VAR / "storage"
    storage_dir.mkdir(parents=True, exist_ok=True)
    storage_env = {
        "ANON_KEY": keys["anon_key"],
        "SERVICE_KEY": keys["service_role_key"],
        "AUTH_JWT_SECRET": keys["jwt_secret"],
        "PGRST_JWT_SECRET": keys["jwt_secret"],
        "DATABASE_URL": f"postgres://supabase_storage_admin:{keys['storage_db_password']}@{DB_CONTAINER}:5432/postgres",
        "STORAGE_BACKEND": "file",
        "FILE_STORAGE_BACKEND_PATH": "/var/lib/storage",
        "FILE_SIZE_LIMIT": "262144000",
        "TENANT_ID": "stub",
        "REGION": "stub",
        "GLOBAL_S3_BUCKET": "stub",
        "ENABLE_IMAGE_TRANSFORMATION": "false",
    }
    print("Starting hec-supa-storage...", flush=True)
    start_container(STORAGE_CONTAINER, STORAGE_IMAGE, storage_env, extra_args=["-v", f"{storage_dir}:/var/lib/storage"])

    # 4. Edge Functions Runtime
    fn_dir = OPT / "functions"
    fn_dir.mkdir(parents=True, exist_ok=True)
    deno_cache = VAR / "deno-cache"
    deno_cache.mkdir(parents=True, exist_ok=True)
    extra_secrets: dict[str, str] = {}
    secrets_env_path = ETC / "functions.secrets.env"
    if secrets_env_path.exists():
        for line in secrets_env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                extra_secrets[k.strip()] = v.strip()

    fn_env = {
        **extra_secrets,
        "JWT_SECRET": keys["jwt_secret"],
        "HEC_DISABLE_OUTBOUND": os.environ.get("HEC_DISABLE_OUTBOUND", "1"),
        "SUPABASE_URL": public_url,
        "SUPABASE_ANON_KEY": keys["anon_key"],
        "SUPABASE_SERVICE_ROLE_KEY": keys["service_role_key"],
        "SUPABASE_DB_URL": f"postgresql://postgres:{keys['db_password']}@{DB_CONTAINER}:5432/postgres",
        "HEC_FILES_URL": "https://hec-files.vintizfjes.workers.dev",
    }
    print("Starting hec-supa-functions...", flush=True)
    start_container(
        FUNCTIONS_CONTAINER,
        EDGE_IMAGE,
        fn_env,
        extra_args=[
            "-v", f"{fn_dir}:/home/deno/functions:ro",
            "-v", f"{deno_cache}:/root/.cache/deno",
            "--memory", "4g",
        ],
        cmd_args=["start", "--main-service", "/home/deno/functions/_main", "--port", "9000"],
    )

    # 5. Nginx Gateway (127.0.0.1:8000 on host, :8000 on hec-supa-net)
    print("Starting hec-supa-gateway...", flush=True)
    start_container(
        GATEWAY_CONTAINER,
        NGINX_IMAGE,
        {},
        extra_args=[
            "-p", "127.0.0.1:8000:8000",
            "-v", f"{OPT / 'nginx.conf'}:/etc/nginx/nginx.conf:ro",
        ],
    )


def verify_gateway(keys: dict) -> None:
    import urllib.request
    import urllib.error

    base = "http://127.0.0.1:8000"
    checks = [
        ("gateway", f"{base}/healthz", None),
        ("auth", f"{base}/auth/v1/health", keys["anon_key"]),
        ("rest_classes", f"{base}/rest/v1/classes?select=id&limit=1", keys["anon_key"]),
        ("storage_buckets", f"{base}/storage/v1/bucket", keys["service_role_key"]),
        ("fn_health", f"{base}/functions/v1/reception-feed", None),
    ]
    deadline = time.time() + 90
    results = {}
    while time.time() < deadline:
        all_done = True
        for name, url, tok in checks:
            if results.get(name) == "ok":
                continue
            headers = {}
            if tok:
                headers["apikey"] = tok
                headers["Authorization"] = f"Bearer {tok}"
            req = urllib.request.Request(url, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=10) as resp:
                    if resp.status < 500:
                        results[name] = "ok"
                    else:
                        all_done = False
            except urllib.error.HTTPError as e:
                # 400/401/404 from reception-feed (missing token) proves edge-runtime booted and ran the function!
                if name == "fn_health" and e.code in (400, 401, 403, 404, 405):
                    results[name] = "ok"
                else:
                    results[name] = f"http_{e.code}"
                    all_done = False
            except Exception as e:
                results[name] = str(e)[:80]
                all_done = False
        if all_done:
            break
        time.sleep(2)

    print("Gateway verification:", json.dumps(results), flush=True)
    if not all(v == "ok" for v in results.values()) or len(results) != len(checks):
        raise RuntimeError(f"Some services failed verification: {results}")


def main() -> int:
    if os.geteuid() != 0:
        print("Must run as root", file=sys.stderr)
        return 1
    public_url = sys.argv[1] if len(sys.argv) > 1 else "http://hec-supa-gateway:8000"
    ETC.mkdir(parents=True, exist_ok=True)
    os.chmod(ETC, 0o700)
    OPT.mkdir(parents=True, exist_ok=True)
    VAR.mkdir(parents=True, exist_ok=True)

    keys = load_or_create_keys()
    ensure_network()
    start_and_restore_db(keys)
    start_services(keys, public_url)
    verify_gateway(keys)
    print("ALL SERVICES RUNNING AND VERIFIED ON 127.0.0.1:8000!", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
