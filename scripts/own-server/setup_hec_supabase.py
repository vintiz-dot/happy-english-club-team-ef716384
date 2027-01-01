#!/usr/bin/env python3
"""Provision and start the full self-hosted HEC Supabase stack on the Oracle VM.

Idempotent, root-only secrets in /etc/hec-supabase (0600), data in /var/lib/hec-supabase.
Never modifies /var/lib/hec-standby or prints secret values.

    setup_hec_supabase.py                     start (or restart) everything; restores only into an EMPTY database
    setup_hec_supabase.py --archive FILE      which backup to restore from (default: the newest nightly one)
    setup_hec_supabase.py --rebuild-db        put today's database aside (never deleted) and restore again

Two things are off until somebody turns them on with own_server_switch.py, and running this again never changes
either of them: the scheduled jobs (cron) and messages to families (HEC_DISABLE_OUTBOUND).
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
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
BACKUP_DIR = Path("/var/lib/hec-standby/backups/daily")
LOG = Path("/var/log/hec-supabase")
PUBLIC_URL = "https://user.hanoienglish.com/sb"      # what a phone or browser can reach
INTERNAL_URL = "http://hec-supa-gateway:8000"        # what the containers and the scheduled jobs use
OLD_HOST_SQL = "https://aswgmbefikhsnhogtryv.supabase.co"
CRON_WAS_ACTIVE = ETC / "cron-was-active.json"       # the jobs that ran on the old project, by name
STATE = ETC / "state.json"                           # {"cron": false, "outbound": false}: own_server_switch.py
VAULT_ENV = ETC / "vault.env"                        # the keys from Bitwarden (hec-app), when the sync wrote them
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "lesson-monitor"))
from standby import restore_test  # noqa: E402: the one restore order, tested every night
OLD_URL_RE = re.compile(r"https://[a-z0-9]+\.supabase\.co")
OLD_JWT_RE = re.compile(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")

NET = "hec-supa-net"
DB_CONTAINER = "hec-supa-db"
AUTH_CONTAINER = "hec-supa-auth"
REST_CONTAINER = "hec-supa-rest"
STORAGE_CONTAINER = "hec-supa-storage"
FUNCTIONS_CONTAINER = "hec-supa-functions"
GATEWAY_CONTAINER = "hec-supa-gateway"
REALTIME_CONTAINER = "hec-supa-realtime"

PG_IMAGE = "supabase/postgres:17.6.1.054"
AUTH_IMAGE = "public.ecr.aws/supabase/gotrue:v2.199.0"
REST_IMAGE = "public.ecr.aws/supabase/postgrest:v14.18"
STORAGE_IMAGE = "public.ecr.aws/supabase/storage-api:v1.98.7"
EDGE_IMAGE = "public.ecr.aws/supabase/edge-runtime:v1.67.4"
REALTIME_IMAGE = "supabase/realtime:v2.190.20"
NGINX_IMAGE = "nginx:1.27-alpine"


# Docker keeps every log line for ever unless told otherwise.
LOG_ARGS = ["--log-opt", "max-size=20m", "--log-opt", "max-file=5"]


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


def read_env_file(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                out[k.strip()] = v.strip().strip('"')
    return out


def load_or_create_keys() -> dict:
    """The stack's keys. With the old project's signing secret (and its two keys) in vault.env, every phone that is
    signed in stays signed in and no device needs a new key; without them, fresh ones are made for a rehearsal."""
    keys_path = ETC / "keys.json"
    keys = json.loads(keys_path.read_text(encoding="utf-8")) if keys_path.exists() else {}
    before = dict(keys)
    vault = read_env_file(VAULT_ENV)
    three = [vault.get(k) for k in ("SUPABASE_JWT_SECRET", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY")]
    if all(three):
        keys["jwt_secret"], keys["anon_key"], keys["service_role_key"] = three
        for name, role in (("anon_key", "anon"), ("service_role_key", "service_role")):
            if jwt_role(keys[name], keys["jwt_secret"]) != role:
                raise RuntimeError(f"the vault's {name} was not signed with the vault's JWT secret")
    if "jwt_secret" not in keys:
        now = int(time.time())
        claims = {"iss": "supabase", "ref": "hec-oracle", "iat": now - 60, "exp": now + 10 * 365 * 86400}
        keys["jwt_secret"] = secrets.token_hex(32)
        keys["anon_key"] = mint_jwt(keys["jwt_secret"], {**claims, "role": "anon"})
        keys["service_role_key"] = mint_jwt(keys["jwt_secret"], {**claims, "role": "service_role"})
    for name in ("db_password", "auth_db_password", "rest_db_password", "storage_db_password"):
        keys.setdefault(name, secrets.token_hex(24))
    keys.setdefault("gate", secrets.token_hex(32))
    keys.setdefault("realtime_secret_key_base", secrets.token_hex(48))
    keys.setdefault("realtime_enc_key", secrets.token_hex(8))  # 16 characters, as realtime needs
    if keys != before:
        write_secret_file(keys_path, json.dumps(keys, indent=2) + "\n", 0o600)
        write_secret_file(ETC / "anon_key.pub", keys["anon_key"] + "\n", 0o600)
    return keys


def jwt_role(token: str, secret: str) -> str | None:
    """The role a key carries, or None when the secret did not sign it."""
    try:
        head, body, sig = token.split(".")
        want = b64url(hmac.new(secret.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(want, sig):
            return None
        return json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))).get("role")
    except (ValueError, AttributeError):
        return None


def read_state() -> dict:
    try:
        state = json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        state = {}
    return {"cron": state.get("cron") is True, "outbound": state.get("outbound") is True}


def newest_archive() -> Path:
    found = sorted(BACKUP_DIR.glob("????-??-??.tar.gz"))
    if not found:
        raise RuntimeError(f"no backup to restore in {BACKUP_DIR}")
    return found[-1]


def rewrite_cron(sql: str, keys: dict) -> str:
    """The jobs call this server instead of the old project, each with the key of the same role as before."""
    def key_for(m: re.Match) -> str:
        try:
            body = m.group(0).split(".")[1]
            role = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))).get("role")
        except ValueError:
            role = None
        return keys["service_role_key"] if role == "service_role" else keys["anon_key"]
    return OLD_JWT_RE.sub(key_for, OLD_URL_RE.sub(INTERNAL_URL, sql))


def run(cmd: list[str], check: bool = True, input_bytes: bytes | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, input=input_bytes, capture_output=True, check=check)


def ensure_network() -> None:
    if run(["docker", "network", "inspect", NET], check=False).returncode != 0:
        run(["docker", "network", "create", NET])


def psql(db_pw: str, sql: str, user: str = "supabase_admin") -> str:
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


def start_and_restore_db(keys: dict, archive: Path | None, rebuild: bool) -> None:
    pgdata = VAR / "pgdata"
    if rebuild and pgdata.exists():
        for name in (DB_CONTAINER, AUTH_CONTAINER, REST_CONTAINER, STORAGE_CONTAINER, FUNCTIONS_CONTAINER,
                     REALTIME_CONTAINER, GATEWAY_CONTAINER):
            run(["docker", "rm", "-f", name], check=False)
        aside = VAR / f"pgdata.before-{time.strftime('%Y%m%dT%H%M%S')}"
        pgdata.rename(aside)
        print(f"The database that was here is kept as {aside.name}", flush=True)
    marker = VAR / "restored.json"
    if rebuild:
        marker.unlink(missing_ok=True)
    fresh = not (pgdata / "PG_VERSION").exists()
    if not fresh and not marker.exists() and archive is not None:
        raise RuntimeError("there is a database here already: use --rebuild-db to put it aside and restore again")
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
                "--memory", "8g", "--cpus", "3",
                "--shm-size", "512m",
                *LOG_ARGS,
                PG_IMAGE,
            ])
        finally:
            env_file.unlink(missing_ok=True)
    else:
        run(["docker", "start", DB_CONTAINER], check=False)

    wait_db_ready(keys["db_password"])
    if not read_state()["cron"]:
        # Before anything is restored: no job from the archive may run here, not even for a second.
        set_cron_launcher(keys, False)

    if fresh:
        restore_archive(keys, archive or newest_archive())
        write_secret_file(marker, json.dumps({"archive": (archive or newest_archive()).name, "at": int(time.time())}))

    # Always ensure service passwords, JWT settings, sequence values, and Supabase-specific crons unscheduled
    setup_sql = f"""
ALTER ROLE postgres WITH PASSWORD '{keys["db_password"]}';
ALTER ROLE supabase_admin WITH PASSWORD '{keys["db_password"]}';
ALTER ROLE supabase_auth_admin WITH LOGIN PASSWORD '{keys["auth_db_password"]}';
ALTER ROLE authenticator WITH LOGIN PASSWORD '{keys["rest_db_password"]}';
ALTER ROLE supabase_storage_admin WITH LOGIN PASSWORD '{keys["storage_db_password"]}';
-- The signing secret is never kept inside the database: any role could read it there.
ALTER DATABASE postgres RESET "app.settings.jwt_secret";
ALTER DATABASE postgres SET "app.settings.jwt_exp" = '3600';
-- As on the old project.
ALTER DATABASE postgres SET statement_timeout = '120s';
CREATE SCHEMA IF NOT EXISTS _realtime AUTHORIZATION supabase_admin;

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
        PERFORM setval(r.seq_name, mx, true) WHERE mx > (SELECT coalesce(pg_sequence_last_value(r.seq_name::regclass), 0));
      END IF;
    END IF;
  END LOOP;
END$$;
"""
    psql(keys["db_password"], setup_sql, user="supabase_admin")
    # If live updates stop reading, the database may keep at most this much of its own log for them, not the whole disk.
    psql(keys["db_password"], "ALTER SYSTEM SET max_slot_wal_keep_size = '4GB';")
    psql(keys["db_password"], "SELECT pg_reload_conf();")
    # The two places where the app keeps a full address of the old project in its tables (checked 1 Jan 2027).
    psql(keys["db_password"], f"""
DO $$ BEGIN
  IF to_regclass('public.reception_items') IS NOT NULL THEN
    UPDATE public.reception_items SET video_url = replace(video_url, '{OLD_HOST_SQL}', '{PUBLIC_URL}')
     WHERE video_url LIKE '{OLD_HOST_SQL}%';
  END IF;
  IF to_regclass('public.stars_sync_secrets') IS NOT NULL THEN
    UPDATE public.stars_sync_secrets SET function_url = replace(function_url, '{OLD_HOST_SQL}', '{INTERNAL_URL}')
     WHERE function_url LIKE '{OLD_HOST_SQL}%';
  END IF;
END $$;""")
    if not read_state()["cron"]:
        psql(keys["db_password"], "UPDATE cron.job SET active = false WHERE active;")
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


def set_cron_launcher(keys: dict, on: bool) -> None:
    psql(keys["db_password"], f"ALTER SYSTEM SET cron.launch_active_jobs = {'on' if on else 'off'};")
    psql(keys["db_password"], "SELECT pg_reload_conf();")
    time.sleep(1)
    got = psql(keys["db_password"], "SHOW cron.launch_active_jobs;").strip()
    if got != ("on" if on else "off"):
        raise RuntimeError(f"the scheduled-jobs switch did not move (it says {got})")


def restore_archive(keys: dict, archive: Path) -> None:
    """The nightly restore test's own order (standby/restore_test.steps_for), in one transaction. It clears the
    image's default privileges first: without that, every restored function and table is opened to everybody."""
    if not archive.exists():
        raise RuntimeError(f"Backup archive missing: {archive}")
    print(f"Restoring {archive.name} into hec-supa-db...", flush=True)
    inside = "/tmp/hec-init-restore"
    with tempfile.TemporaryDirectory(prefix="hec-restore-") as td:
        work = Path(td)
        with tarfile.open(archive, "r:gz") as tf:
            tf.extractall(work, filter="data")
        cron_file = work / "cron.sql"
        if cron_file.exists():
            cron_file.write_text(rewrite_cron(cron_file.read_text(encoding="utf-8"), keys), encoding="utf-8")
        cmd = ["docker", "exec", "-e", f"PGPASSWORD={keys['db_password']}", DB_CONTAINER,
               "psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres",
               "-X", "-q", "--single-transaction", "-v", "ON_ERROR_STOP=1", "-o", "/dev/null"]
        for step in restore_test.steps_for(work):
            cmd += ["--command", step[1:]] if step.startswith("@") else ["--file", step.replace("/restore/", f"{inside}/", 1)]
        run(["docker", "exec", DB_CONTAINER, "rm", "-rf", inside])
        run(["docker", "cp", str(work), f"{DB_CONTAINER}:{inside}"])
        run(["docker", "exec", "-u", "0", DB_CONTAINER, "chmod", "-R", "a+rX", inside])
        try:
            r = run(cmd, check=False)
            if r.returncode != 0:
                raise RuntimeError(f"restore failed, nothing was kept: {restore_test._errors(r.stderr)[:3]}")
        finally:
            run(["docker", "exec", "-u", "0", DB_CONTAINER, "rm", "-rf", inside], check=False)
    active = psql(keys["db_password"], "SELECT coalesce(json_agg(jobname ORDER BY jobname), '[]') FROM cron.job WHERE active;")
    write_secret_file(CRON_WAS_ACTIVE, active.strip() + "\n", 0o600)
    print("Restore completed cleanly.", flush=True)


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
            *LOG_ARGS,
            *(extra_args or []),
            image,
            *(cmd_args or []),
        ]
        run(full_cmd)
    finally:
        env_file.unlink(missing_ok=True)


def install_functions(fn_dir: Path) -> None:
    """The edge functions of this checkout, with the router as _main and config.toml (which functions are open)."""
    src = HERE.parent.parent / "supabase"
    new = fn_dir.with_name("functions.new")
    shutil.rmtree(new, ignore_errors=True)
    shutil.copytree(src / "functions", new)
    (new / "_main").mkdir(exist_ok=True)
    shutil.copyfile(HERE / "edge_main_index.ts", new / "_main" / "index.ts")
    shutil.copyfile(src / "config.toml", new / "config.toml")
    for dirpath, dirnames, filenames in os.walk(new):
        os.chmod(dirpath, 0o755)
        for d in dirnames:
            os.chmod(os.path.join(dirpath, d), 0o755)
        for f in filenames:
            os.chmod(os.path.join(dirpath, f), 0o644)
    old = fn_dir.with_name("functions.old")
    shutil.rmtree(old, ignore_errors=True)
    if fn_dir.exists():
        fn_dir.rename(old)
    new.rename(fn_dir)


def start_functions(keys: dict) -> None:
    fn_dir = OPT / "functions"
    deno_cache = VAR / "deno-cache"
    deno_cache.mkdir(parents=True, exist_ok=True)
    extra_secrets = {**read_env_file(VAULT_ENV), **read_env_file(ETC / "functions.secrets.env")}

    fn_env = {
        **extra_secrets,
        "JWT_SECRET": keys["jwt_secret"],
        "HEC_DISABLE_OUTBOUND": "0" if read_state()["outbound"] else "1",
        "SUPABASE_URL": INTERNAL_URL,
        "SUPABASE_PUBLIC_URL": PUBLIC_URL,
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
            "--memory", "4g", "--cpus", "2",
        ],
        cmd_args=["start", "--main-service", "/home/deno/functions/_main", "--port", "9000"],
    )


def start_services(keys: dict) -> None:
    # 1. GoTrue Auth
    auth_env = {
        "GOTRUE_API_HOST": "0.0.0.0",
        "GOTRUE_API_PORT": "9999",
        "API_EXTERNAL_URL": f"{PUBLIC_URL}/auth/v1",
        "GOTRUE_DB_DRIVER": "postgres",
        "GOTRUE_DB_DATABASE_URL": f"postgres://supabase_auth_admin:{keys['auth_db_password']}@{DB_CONTAINER}:5432/postgres",
        "GOTRUE_SITE_URL": "https://user.hanoienglish.com",
        "GOTRUE_URI_ALLOW_LIST": "https://user.hanoienglish.com/**,https://user.hanoienglish.com,https://user.hanoienglish.vip/**,https://user.hanoienglish.vip,https://*.happy-class-mate.pages.dev/**,http://localhost:8080/**,http://localhost:5173/**",
        # No mail leaves this server, so an address typed on the sign-up form cannot be confirmed: nobody may make
        # their own account here. Accounts made by the school (admin, family and student set-up) go through the
        # service key and still work.
        "GOTRUE_DISABLE_SIGNUP": "true",
        # The gateway puts the visitor's one real address here; limits count per visitor.
        "GOTRUE_RATE_LIMIT_HEADER": "X-Forwarded-For",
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
    start_container(AUTH_CONTAINER, AUTH_IMAGE, auth_env, extra_args=["--memory", "512m", "--cpus", "1"])

    # 2. PostgREST
    rest_env = {
        "PGRST_DB_URI": f"postgres://authenticator:{keys['rest_db_password']}@{DB_CONTAINER}:5432/postgres",
        "PGRST_DB_SCHEMAS": "public,graphql_public",
        "PGRST_DB_ANON_ROLE": "anon",
        "PGRST_DB_EXTRA_SEARCH_PATH": "public,extensions",
        "PGRST_DB_USE_LEGACY_GUCS": "false",
        "PGRST_MAX_ROWS": "1000",
        "PGRST_JWT_SECRET": keys["jwt_secret"],
        "PGRST_DB_POOL": "20",
        "PGRST_APP_SETTINGS_JWT_EXP": "3600",
        "PGRST_ADMIN_SERVER_PORT": "3001",
    }
    print("Starting hec-supa-rest...", flush=True)
    start_container(REST_CONTAINER, REST_IMAGE, rest_env, extra_args=["--memory", "1g", "--cpus", "2"])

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
        "FILE_SIZE_LIMIT": "52428800",
        "TENANT_ID": "stub",
        "REGION": "stub",
        "GLOBAL_S3_BUCKET": "stub",
        "ENABLE_IMAGE_TRANSFORMATION": "false",
    }
    print("Starting hec-supa-storage...", flush=True)
    start_container(STORAGE_CONTAINER, STORAGE_IMAGE, storage_env, extra_args=[
        "-v", f"{storage_dir}:/var/lib/storage", "--memory", "1g", "--cpus", "1"])

    # Live updates (the open screens that change by themselves) and the recorder's start/stop link.
    print("Starting hec-supa-realtime...", flush=True)
    start_container(REALTIME_CONTAINER, REALTIME_IMAGE, {
        "PORT": "4000",
        "DB_HOST": DB_CONTAINER, "DB_PORT": "5432", "DB_USER": "supabase_admin", "DB_PASSWORD": keys["db_password"],
        "DB_NAME": "postgres", "DB_AFTER_CONNECT_QUERY": "SET search_path TO _realtime",
        "DB_ENC_KEY": keys["realtime_enc_key"],
        "API_JWT_SECRET": keys["jwt_secret"], "METRICS_JWT_SECRET": keys["jwt_secret"],
        "SECRET_KEY_BASE": keys["realtime_secret_key_base"],
        "RELEASE_COOKIE": secrets.token_hex(28),
        "ERL_AFLAGS": "-proto_dist inet_tcp", "GEN_RPC_SOCKET_IP": "127.0.0.1", "CLUSTER_STRATEGIES": "",
        "RLIMIT_NOFILE": "10000", "APP_NAME": "realtime", "SEED_SELF_HOST": "true", "RUN_JANITOR": "true",
        "DISABLE_HEALTHCHECK_LOGGING": "true",
    }, extra_args=["--memory", "1g", "--cpus", "1"])

    install_functions(OPT / "functions")
    start_functions(keys)

    # 5. Nginx gateway. 8000: this server only. 8001: what the tunnel points at, closed without the gate key.
    logs = LOG / "nginx"
    logs.mkdir(parents=True, exist_ok=True)
    os.chmod(LOG, 0o750)
    write_secret_file(ETC / "gate.conf", f'map $http_x_hec_gate $gate_ok {{ default 0; "{keys["gate"]}" 1; }}\n', 0o600)
    shutil.copyfile(HERE / "nginx.conf", OPT / "nginx.conf")
    print("Starting hec-supa-gateway...", flush=True)
    start_container(
        GATEWAY_CONTAINER,
        NGINX_IMAGE,
        {},
        extra_args=[
            "-p", "127.0.0.1:8000:8000",
            "-p", "127.0.0.1:8001:8001",
            "-v", f"{OPT / 'nginx.conf'}:/etc/nginx/nginx.conf:ro",
            "-v", f"{ETC / 'gate.conf'}:/etc/nginx/gate.conf:ro",
            "-v", f"{logs}:/var/log/hec",
            "--memory", "256m",
        ],
    )


def verify_gateway(keys: dict) -> None:
    import urllib.request
    import urllib.error

    base = "http://127.0.0.1:8000"
    checks = [
        ("gateway", f"{base}/healthz", None),
        ("auth", f"{base}/auth/v1/health", keys["anon_key"]),
        ("rest_classes", f"{base}/rest/v1/classes?select=id&limit=1", keys["service_role_key"]),
        ("storage_buckets", f"{base}/storage/v1/bucket", keys["service_role_key"]),
        ("realtime", f"{base}/realtime/v1/api/tenants/realtime-dev/health", keys["anon_key"]),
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


def realtime_rules(keys: dict) -> None:
    """Who may use the recorder's private link. A backup does not carry the realtime schema, so the migration that
    made these rules (it can be run again safely) is run once more, after realtime has made its own tables."""
    sql = (HERE.parent.parent / "supabase" / "migrations" / "20261123170000_recorder_link_realtime.sql")
    if psql(keys["db_password"], "SELECT to_regprocedure('public.has_role(uuid, public.app_role)') IS NOT NULL;"
            if psql(keys["db_password"], "SELECT to_regtype('public.app_role') IS NOT NULL;").strip() == "t"
            else "SELECT false;").strip() != "t":
        return  # a practice database without the app's tables
    psql(keys["db_password"], sql.read_text(encoding="utf-8"))
    n = psql(keys["db_password"], "SELECT count(*) FROM pg_policies WHERE schemaname = 'realtime' AND tablename = 'messages';")
    if n.strip() != "2":
        raise RuntimeError(f"the recorder link has {n.strip()} rules, not 2")


def rekey_jobs(keys: dict) -> None:
    """A job carries its key in its text. After the server got other keys (vault.env), put today's in every job."""
    pw = keys["db_password"]
    jobs = json.loads(psql(pw, "SELECT coalesce(json_agg(json_build_object('id', jobid, 'command', command)), '[]') FROM cron.job;"))
    sql = ""
    for j in jobs:
        new = rewrite_cron(j["command"], keys)
        if new != j["command"]:
            tag = "k" + secrets.token_hex(8)
            sql += f"UPDATE cron.job SET command = ${tag}${new}${tag}$ WHERE jobid = {int(j['id'])};\n"
    if sql:
        psql(pw, f"BEGIN;\n{sql}COMMIT;")
    print(f"Jobs given the current keys: {sql.count('UPDATE cron.job')} of {len(jobs)}", flush=True)


def new_table_rules(keys: dict) -> None:
    """The old project switches row rules on by itself for every new table in public (event trigger ensure_rls). A
    backup carries its function but not the trigger, so it is made again here; otherwise a later table would be open."""
    pw = keys["db_password"]
    if psql(pw, "SELECT to_regprocedure('public.rls_auto_enable()') IS NOT NULL;").strip() != "t":
        return  # a practice database without the app's functions
    psql(pw, """
        DROP EVENT TRIGGER IF EXISTS ensure_rls;
        CREATE EVENT TRIGGER ensure_rls ON ddl_command_end
          WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
          EXECUTE FUNCTION public.rls_auto_enable();""", user="postgres")  # who owns its function
    got = psql(pw, """
        BEGIN;
        CREATE TABLE public.hec_rls_probe (x int);
        SELECT relrowsecurity FROM pg_class WHERE oid = 'public.hec_rls_probe'::regclass;
        ROLLBACK;""", user="postgres")  # as migrations run; the image skips such a trigger for a superuser
    if "t" not in got.split():
        raise RuntimeError("a new table does not get row rules by itself")


def verify_gate(keys: dict) -> None:
    """The tunnel's door: shut without the gate key, open with it."""
    import urllib.error
    import urllib.request
    got = []
    for gate in (None, "wrong", keys["gate"]):
        req = urllib.request.Request("http://127.0.0.1:8001/auth/v1/health", headers={"apikey": keys["anon_key"]})
        if gate:
            req.add_header("X-Hec-Gate", gate)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                got.append(resp.status)
        except urllib.error.HTTPError as e:
            got.append(e.code)
    if got != [403, 403, 200]:
        raise RuntimeError(f"the tunnel's door is not right: {got}")


def main() -> int:
    ap = argparse.ArgumentParser(description="Start HEC's own Supabase stack")
    ap.add_argument("--archive", type=Path)
    ap.add_argument("--rebuild-db", action="store_true")
    args = ap.parse_args()
    if os.geteuid() != 0:
        print("Must run as root", file=sys.stderr)
        return 1
    ETC.mkdir(parents=True, exist_ok=True)
    os.chmod(ETC, 0o700)
    OPT.mkdir(parents=True, exist_ok=True)
    VAR.mkdir(parents=True, exist_ok=True)

    keys = load_or_create_keys()
    ensure_network()
    start_and_restore_db(keys, args.archive, args.rebuild_db)
    start_services(keys)
    verify_gateway(keys)
    verify_gate(keys)
    realtime_rules(keys)
    new_table_rules(keys)
    rekey_jobs(keys)
    print("ALL SERVICES RUNNING AND VERIFIED ON 127.0.0.1:8000!", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
