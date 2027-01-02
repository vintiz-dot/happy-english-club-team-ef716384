#!/usr/bin/env python3
"""Provision and start the full self-hosted HEC Supabase stack on the Oracle VM (or an isolated rehearsal stack).

Idempotent, root-only secrets in /etc/hec-supabase (0600), data in /var/lib/hec-supabase.
Never modifies /var/lib/hec-standby or prints secret values.

    setup_hec_supabase.py                     start (or restart) everything; restores only into an EMPTY database
    setup_hec_supabase.py --archive FILE      which backup to restore from (default: the newest nightly one)
    setup_hec_supabase.py --rebuild-db        put today's database aside (never deleted) and restore again
    HEC_STACK=rehearsal setup_hec_supabase.py       start isolated structure-only rehearsal stack on 127.0.0.1:18000
    HEC_STACK=rehearsal setup_hec_supabase.py down  remove only the rehearsal stack containers, network, and folders

Two things are off until somebody turns them on with own_server_switch.py, and running this again never changes
either of them: the scheduled jobs (cron) and messages to families (HEC_DISABLE_OUTBOUND). In HEC_STACK=rehearsal,
both are permanently off and cannot be switched on.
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
import shlex
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path
from typing import Callable

RAW_HEC_STACK = os.environ.get("HEC_STACK", "").strip()
if RAW_HEC_STACK not in ("", "rehearsal"):
    raise RuntimeError(f"Unknown HEC_STACK={RAW_HEC_STACK!r} (expected unset/empty or 'rehearsal')")
IS_REHEARSAL = RAW_HEC_STACK == "rehearsal"

REHEARSAL_ALLOWED_FOLDERS = (
    Path("/etc/hec-rehearsal"),
    Path("/opt/hec-rehearsal"),
    Path("/var/lib/hec-rehearsal"),
)
MIN_REHEARSAL_FREE_BYTES = 8 * 1024 ** 3

if IS_REHEARSAL:
    ETC = Path("/etc/hec-rehearsal")
    OPT = Path("/opt/hec-rehearsal")
    VAR = Path("/var/lib/hec-rehearsal")
    BACKUP_DIR = VAR / "no-backups"
    LOG = VAR / "log"
    PUBLIC_URL = "http://127.0.0.1:18000"
    NET = "hec-reh-net"
    DB_CONTAINER = "hec-reh-db"
    AUTH_CONTAINER = "hec-reh-auth"
    REST_CONTAINER = "hec-reh-rest"
    STORAGE_CONTAINER = "hec-reh-storage"
    FUNCTIONS_CONTAINER = "hec-reh-functions"
    GATEWAY_CONTAINER = "hec-reh-gateway"
    REALTIME_CONTAINER = "hec-reh-realtime"
    INTERNAL_URL = f"http://{GATEWAY_CONTAINER}:8000"
    DB_HOST_PORT = 64323
    GATEWAY_HOST_PORT = 18000
    GATE_HOST_PORT = 18001
else:
    ETC = Path("/etc/hec-supabase")
    OPT = Path("/opt/hec-supabase")
    VAR = Path("/var/lib/hec-supabase")
    BACKUP_DIR = Path("/var/lib/hec-standby/backups/daily")
    LOG = Path("/var/log/hec-supabase")
    PUBLIC_URL = "https://user.hanoienglish.com/sb"      # what a phone or browser can reach
    INTERNAL_URL = "http://hec-supa-gateway:8000"        # what the containers and the scheduled jobs use
    NET = "hec-supa-net"
    DB_CONTAINER = "hec-supa-db"
    AUTH_CONTAINER = "hec-supa-auth"
    REST_CONTAINER = "hec-supa-rest"
    STORAGE_CONTAINER = "hec-supa-storage"
    FUNCTIONS_CONTAINER = "hec-supa-functions"
    GATEWAY_CONTAINER = "hec-supa-gateway"
    REALTIME_CONTAINER = "hec-supa-realtime"
    DB_HOST_PORT = 54323
    GATEWAY_HOST_PORT = 8000
    GATE_HOST_PORT = 8001

# Total across all 7 rehearsal containers: 2.00 CPUs and 6,144 MiB (6.0 GiB) RAM.
REHEARSAL_LIMITS: dict[str, dict[str, str]] = {
    "hec-reh-db": {"cpus": "0.60", "memory": "1792m"},
    "hec-reh-functions": {"cpus": "0.45", "memory": "1536m"},
    "hec-reh-auth": {"cpus": "0.25", "memory": "512m"},
    "hec-reh-rest": {"cpus": "0.25", "memory": "512m"},
    "hec-reh-storage": {"cpus": "0.20", "memory": "768m"},
    "hec-reh-realtime": {"cpus": "0.15", "memory": "768m"},
    "hec-reh-gateway": {"cpus": "0.10", "memory": "256m"},
}

OLD_HOST_SQL = "https://aswgmbefikhsnhogtryv.supabase.co"
CRON_WAS_ACTIVE = ETC / "cron-was-active.json"       # the jobs that ran on the old project, by name
STATE = ETC / "state.json"                           # {"cron": false, "outbound": false}: own_server_switch.py
VAULT_ENV = ETC / "vault.env"                        # the keys from Bitwarden (hec-app), when the sync wrote them
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "lesson-monitor"))
from standby import restore_test  # noqa: E402: the one restore order, tested every night
OLD_URL_RE = re.compile(r"https://[a-z0-9]+\.supabase\.co")
OLD_JWT_RE = re.compile(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")

PG_IMAGE = "supabase/postgres:17.6.1.054"
AUTH_IMAGE = "public.ecr.aws/supabase/gotrue:v2.199.0"
REST_IMAGE = "public.ecr.aws/supabase/postgrest:v14.18"
STORAGE_IMAGE = "public.ecr.aws/supabase/storage-api:v1.98.7"
EDGE_IMAGE = "public.ecr.aws/supabase/edge-runtime:v1.67.4"
REALTIME_IMAGE = "supabase/realtime:v2.190.20"
NGINX_IMAGE = "nginx:1.27-alpine"

# Identical version tags on Docker Hub when public.ecr.aws anonymous pulls are blocked on CI runners (same as rebuild_drill.py).
FALLBACK_IMAGES: dict[str, str] = {
    AUTH_IMAGE: "supabase/gotrue:v2.199.0",
    REST_IMAGE: "postgrest/postgrest:v14.18",
    STORAGE_IMAGE: "supabase/storage-api:v1.98.7",
    EDGE_IMAGE: "supabase/edge-runtime:v1.67.4",
}


# Docker keeps every log line for ever unless told otherwise.
LOG_ARGS = ["--log-opt", "max-size=20m", "--log-opt", "max-file=5"]


def parse_memory_bytes(spec: str) -> int:
    m = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*([kmg]?b?)\s*", str(spec), re.IGNORECASE)
    if not m:
        raise ValueError(f"Invalid memory limit: {spec!r}")
    num = float(m.group(1))
    unit = m.group(2).lower()
    if unit in ("", "b"):
        mult = 1
    elif unit in ("k", "kb"):
        mult = 1024
    elif unit in ("m", "mb"):
        mult = 1024 ** 2
    elif unit in ("g", "gb"):
        mult = 1024 ** 3
    else:
        raise ValueError(f"Unsupported memory unit in {spec!r}")
    return int(round(num * mult))


def _rehearsal_limit_args(container_name: str, prod_args: list[str]) -> list[str]:
    if not IS_REHEARSAL:
        return prod_args
    lim = REHEARSAL_LIMITS[container_name]
    return ["--memory", lim["memory"], "--cpus", lim["cpus"]]


def assert_rehearsal_docker_name(name: str) -> None:
    s = str(name or "").strip()
    if not s or not s.startswith("hec-reh-") or any(c.isspace() for c in s):
        raise RuntimeError(f"Refusing non-rehearsal Docker name: {name!r} (must start with 'hec-reh-')")


def assert_rehearsal_folder(folder: Path) -> None:
    p = Path(folder)
    if p not in REHEARSAL_ALLOWED_FOLDERS:
        raise RuntimeError(f"Refusing to remove non-rehearsal folder: {str(p)!r}")
    if p.is_symlink():
        raise RuntimeError(f"Refusing to remove symlinked rehearsal folder: {str(p)!r}")


def _read_host_avail_ram_bytes() -> int:
    meminfo = Path("/proc/meminfo")
    if meminfo.is_file():
        for line in meminfo.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.startswith("MemAvailable:"):
                parts = line.split()
                if len(parts) >= 2 and parts[1].isdigit():
                    return int(parts[1]) * 1024
    raise RuntimeError("Could not read MemAvailable from /proc/meminfo")


def _read_host_free_disk_bytes() -> int:
    probe = VAR if VAR.exists() else (VAR.parent if VAR.parent.exists() else Path("/"))
    return int(shutil.disk_usage(probe).free)


def check_host_free_resources(
    min_free_bytes: int = MIN_REHEARSAL_FREE_BYTES,
    avail_ram_bytes: int | None = None,
    free_disk_bytes: int | None = None,
) -> None:
    ram = _read_host_avail_ram_bytes() if avail_ram_bytes is None else int(avail_ram_bytes)
    disk = _read_host_free_disk_bytes() if free_disk_bytes is None else int(free_disk_bytes)
    if ram < min_free_bytes:
        raise RuntimeError(
            f"Refusing to start rehearsal stack: available memory {ram / (1024 ** 3):.2f} GiB is below 8.00 GiB minimum"
        )
    if disk < min_free_bytes:
        raise RuntimeError(
            f"Refusing to start rehearsal stack: free disk {disk / (1024 ** 3):.2f} GiB is below 8.00 GiB minimum"
        )


def _count_live_host_recordings() -> int:
    insp = subprocess.run(
        ["docker", "container", "inspect", "-f", "{{.State.Running}}", "hec-supa-db"],
        capture_output=True,
        text=True,
    )
    if insp.returncode != 0 or insp.stdout.strip().lower() != "true":
        return 0

    sql = (
        "SELECT "
        "(CASE WHEN to_regclass('public.class_recordings') IS NOT NULL THEN "
        "(SELECT count(*) FROM public.class_recordings "
        "WHERE status IN ('recording', 'uploading') "
        "AND coalesce(updated_at, started_at) > now() - interval '2 hours') "
        "ELSE 0 END) + "
        "(CASE WHEN to_regclass('public.lark_raw_uploads') IS NOT NULL THEN "
        "(SELECT count(*) FROM public.lark_raw_uploads "
        "WHERE state IN ('uploading', 'processing') "
        "AND updated_at > now() - interval '30 minutes') "
        "ELSE 0 END);"
    )

    live_keys_path = Path("/etc/hec-supabase/keys.json")
    if live_keys_path.is_file():
        try:
            pw = str(json.loads(live_keys_path.read_text(encoding="utf-8")).get("db_password") or "")
        except (OSError, ValueError):
            pw = ""
        if pw:
            r = subprocess.run(
                [
                    "docker", "exec", "-i", "-e", f"PGPASSWORD={pw}", "hec-supa-db",
                    "psql", "-h", "127.0.0.1", "-U", "postgres", "-d", "postgres", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1",
                ],
                input=sql.encode("utf-8"),
                capture_output=True,
            )
            if r.returncode == 0:
                first = (r.stdout.decode("utf-8", "replace").strip().splitlines() or ["0"])[0].strip()
                return int(first)

    r_sock = subprocess.run(
        [
            "docker", "exec", "-i", "-u", "postgres", "hec-supa-db",
            "psql", "-d", "postgres", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1",
        ],
        input=sql.encode("utf-8"),
        capture_output=True,
    )
    if r_sock.returncode != 0:
        raise RuntimeError("Live database container is running and recording state could not be verified")
    first = (r_sock.stdout.decode("utf-8", "replace").strip().splitlines() or ["0"])[0].strip()
    return int(first)


def check_no_active_recording(active_count_fn: Callable[[], int] | None = None) -> None:
    count = _count_live_host_recordings() if active_count_fn is None else int(active_count_fn())
    if count > 0:
        raise RuntimeError("Refusing to start rehearsal stack while a lesson is being recorded")


def check_rehearsal_start_guards() -> None:
    check_no_active_recording()
    check_host_free_resources(MIN_REHEARSAL_FREE_BYTES)


def rehearsal_down() -> None:
    if not IS_REHEARSAL:
        raise RuntimeError("down is only permitted when HEC_STACK=rehearsal")

    fixed_containers = [
        GATEWAY_CONTAINER,
        FUNCTIONS_CONTAINER,
        REALTIME_CONTAINER,
        STORAGE_CONTAINER,
        REST_CONTAINER,
        AUTH_CONTAINER,
        DB_CONTAINER,
    ]
    for name in fixed_containers:
        assert_rehearsal_docker_name(name)

    ps = subprocess.run(
        ["docker", "ps", "-a", "--format", "{{.Names}}"],
        capture_output=True,
        text=True,
    )
    discovered = [
        line.strip()
        for line in (ps.stdout or "").splitlines()
        if line.strip().startswith("hec-reh-")
    ]
    all_containers = list(dict.fromkeys([*fixed_containers, *discovered]))
    for cname in all_containers:
        assert_rehearsal_docker_name(cname)
        run(["docker", "rm", "-f", cname], check=False)

    assert_rehearsal_docker_name(NET)
    run(["docker", "network", "rm", NET], check=False)

    for folder in REHEARSAL_ALLOWED_FOLDERS:
        assert_rehearsal_folder(folder)
        if folder.exists():
            shutil.rmtree(folder)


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
    signed in stays signed in and no device needs a new key; without them (and always in rehearsal), fresh ones are made."""
    keys_path = ETC / "keys.json"
    keys = json.loads(keys_path.read_text(encoding="utf-8")) if keys_path.exists() else {}
    before = dict(keys)
    if not IS_REHEARSAL:
        vault = read_env_file(VAULT_ENV)
        three = [vault.get(k) for k in ("SUPABASE_JWT_SECRET", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY")]
        if all(three):
            keys["jwt_secret"], keys["anon_key"], keys["service_role_key"] = three
            for name, role in (("anon_key", "anon"), ("service_role_key", "service_role")):
                if jwt_role(keys[name], keys["jwt_secret"]) != role:
                    raise RuntimeError(f"the vault's {name} was not signed with the vault's JWT secret")
    if "jwt_secret" not in keys:
        now = int(time.time())
        ref = "hec-rehearsal" if IS_REHEARSAL else "hec-oracle"
        claims = {"iss": "supabase", "ref": ref, "iat": now - 60, "exp": now + 10 * 365 * 86400}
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
    if IS_REHEARSAL:
        write_secret_file(STATE, json.dumps({"cron": False, "outbound": False}) + "\n", 0o600)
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
    if IS_REHEARSAL:
        return {"cron": False, "outbound": False}
    try:
        state = json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        state = {}
    return {"cron": state.get("cron") is True, "outbound": state.get("outbound") is True}


def newest_archive() -> Path:
    if IS_REHEARSAL:
        raise RuntimeError("Rehearsal stack is structure-only and never restores a live archive")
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


def _scrub_cmd_err(raw: bytes) -> str:
    txt = (raw or b"").decode("utf-8", "replace").strip()
    txt = OLD_JWT_RE.sub("[REDACTED_JWT]", txt)
    txt = re.sub(r"(?i)(password|secret|key)\s*[:=]\s*\S+", r"\1=[REDACTED]", txt)
    return txt[-800:]


def run(cmd: list[str], check: bool = True, input_bytes: bytes | None = None) -> subprocess.CompletedProcess:
    proc = subprocess.run(cmd, input=input_bytes, capture_output=True, check=False)
    if check and proc.returncode != 0:
        raise RuntimeError(
            f"Command {cmd[:3]} failed (exit {proc.returncode}): {_scrub_cmd_err(proc.stderr or proc.stdout)}"
        )
    return proc


def resolve_image(image: str) -> str:
    if not IS_REHEARSAL or image not in FALLBACK_IMAGES:
        return image
    if run(["docker", "image", "inspect", image], check=False).returncode == 0:
        return image
    if run(["docker", "pull", "-q", image], check=False).returncode == 0:
        return image
    alt = FALLBACK_IMAGES[image]
    if run(["docker", "image", "inspect", alt], check=False).returncode == 0:
        return alt
    print(f"Primary image pull unavailable in rehearsal; pulling mirror {alt}...", flush=True)
    run(["docker", "pull", "-q", alt], check=True)
    return alt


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
    raise RuntimeError(f"{DB_CONTAINER} did not become ready in time")


def _configure_service_roles_sql(keys: dict) -> str:
    return f"""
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
"""


def _start_auth_container(keys: dict) -> None:
    auth_env = {
        "GOTRUE_API_HOST": "0.0.0.0",
        "GOTRUE_API_PORT": "9999",
        "API_EXTERNAL_URL": f"{PUBLIC_URL}/auth/v1",
        "GOTRUE_DB_DRIVER": "postgres",
        "GOTRUE_DB_DATABASE_URL": f"postgres://supabase_auth_admin:{keys['auth_db_password']}@{DB_CONTAINER}:5432/postgres",
        "GOTRUE_SITE_URL": "http://127.0.0.1:18000" if IS_REHEARSAL else "https://user.hanoienglish.com",
        "GOTRUE_URI_ALLOW_LIST": (
            "http://127.0.0.1:18000/**,http://127.0.0.1:18000"
            if IS_REHEARSAL
            else "https://user.hanoienglish.com/**,https://user.hanoienglish.com,https://user.hanoienglish.vip/**,https://user.hanoienglish.vip,https://*.happy-class-mate.pages.dev/**,http://localhost:8080/**,http://localhost:5173/**"
        ),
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
        "GOTRUE_WEBAUTHN_RP_ID": "127.0.0.1" if IS_REHEARSAL else "user.hanoienglish.com",
        "GOTRUE_WEBAUTHN_RP_ORIGINS": "http://127.0.0.1:18000" if IS_REHEARSAL else "https://user.hanoienglish.com",
    }
    print(f"Starting {AUTH_CONTAINER}...", flush=True)
    start_container(
        AUTH_CONTAINER,
        AUTH_IMAGE,
        auth_env,
        extra_args=_rehearsal_limit_args(AUTH_CONTAINER, ["--memory", "512m", "--cpus", "1"]),
    )


def _start_storage_container(keys: dict) -> None:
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
    print(f"Starting {STORAGE_CONTAINER}...", flush=True)
    start_container(
        STORAGE_CONTAINER,
        STORAGE_IMAGE,
        storage_env,
        extra_args=[
            "-v", f"{storage_dir}:/var/lib/storage",
            *_rehearsal_limit_args(STORAGE_CONTAINER, ["--memory", "1g", "--cpus", "1"]),
        ],
    )


def apply_rehearsal_structure_only(keys: dict) -> None:
    """Applies repository schema migrations cleanly into an empty rehearsal database (zero rows from any live DB)."""
    if not IS_REHEARSAL:
        raise RuntimeError("apply_rehearsal_structure_only is only allowed when HEC_STACK=rehearsal")

    pw = keys["db_password"]
    psql(
        pw,
        """
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist;
DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS pg_net; EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN CREATE EXTENSION IF NOT EXISTS pg_cron; EXCEPTION WHEN OTHERS THEN NULL; END $$;
ALTER ROLE postgres SET search_path TO "$user", public, extensions;
GRANT supabase_auth_admin, supabase_storage_admin TO postgres;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
  ALTER PUBLICATION supabase_realtime OWNER TO postgres;
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    GRANT USAGE ON SCHEMA cron TO postgres;
    GRANT ALL ON ALL TABLES IN SCHEMA cron TO postgres;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA cron TO postgres;
  END IF;
END $$;
""",
        user="supabase_admin",
    )

    # Boot GoTrue and Storage API once so they run their own auth.* and storage.* baseline schema migrations first.
    _start_auth_container(keys)
    _start_storage_container(keys)

    deadline = time.time() + 120
    ready = False
    probe_py = (
        "import urllib.request\n"
        f"r1 = urllib.request.urlopen('http://{AUTH_CONTAINER}:9999/health', timeout=3).status\n"
        f"r2 = urllib.request.urlopen('http://{STORAGE_CONTAINER}:5000/status', timeout=3).status\n"
        "assert r1 == 200 and r2 == 200\n"
    )
    while time.time() < deadline:
        check = psql(
            pw,
            "SELECT ("
            "to_regclass('auth.users') IS NOT NULL "
            "AND to_regclass('auth.identities') IS NOT NULL "
            "AND (SELECT count(*) FROM information_schema.columns "
            "     WHERE table_schema = 'storage' AND table_name = 'buckets' "
            "       AND column_name IN ('public', 'file_size_limit', 'allowed_mime_types')) = 3 "
            "AND EXISTS ("
            "  SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
            "  WHERE n.nspname = 'storage' AND c.relname = 'objects' AND c.relrowsecurity"
            ")"
            ");",
        ).strip()
        if check == "t":
            http_ok = run(["docker", "exec", "-i", DB_CONTAINER, "python3", "-c", probe_py], check=False)
            if http_ok.returncode == 0:
                ready = True
                break
        time.sleep(1.5)
    if not ready:
        raise RuntimeError("Rehearsal auth/storage baseline services and migrations did not initialize in time")

    migrations_dir = HERE.parent.parent / "supabase" / "migrations"
    inside_dir = "/tmp/hec-reh-migrations"
    run(["docker", "exec", "-u", "0", DB_CONTAINER, "rm", "-rf", inside_dir], check=False)
    run(["docker", "cp", str(migrations_dir), f"{DB_CONTAINER}:{inside_dir}"])
    run(["docker", "exec", "-u", "0", DB_CONTAINER, "chmod", "-R", "a+rX", inside_dir])
    try:
        mig_names = sorted(p.name for p in migrations_dir.glob("*.sql"))
        print(f"Applying {len(mig_names)} structure migrations to {DB_CONTAINER}...", flush=True)
        script_lines = [
            "set -euo pipefail",
            f"export PGPASSWORD={shlex.quote(pw)}",
        ]
        # One Oct-2025 table was created in the early SQL editor between 20251012110051 and 20251013195616.
        hw_sub_bootstrap_sql = (
            "CREATE TABLE IF NOT EXISTS public.homework_submissions ("
            "id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "
            "homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE, "
            "student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE, "
            "status text NOT NULL DEFAULT 'pending', "
            "submission_text text, file_name text, file_size integer, storage_key text, "
            "submitted_at timestamptz, grade text, teacher_feedback text, graded_at timestamptz, "
            "created_at timestamptz NOT NULL DEFAULT now(), "
            "updated_at timestamptz NOT NULL DEFAULT now(), "
            "UNIQUE (homework_id, student_id)); "
            "ALTER TABLE public.homework_submissions ENABLE ROW LEVEL SECURITY;"
        )
        for fname in mig_names:
            if fname == "20260712023825_7ddf10d6-c1de-406e-8ce7-e5a535388cfc.sql":
                script_lines.append(
                    'psql -h 127.0.0.1 -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c '
                    '"REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated; '
                    'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;"'
                )
            qfile = shlex.quote(f"{inside_dir}/{fname}")
            qlabel = shlex.quote(fname)
            script_lines.append(
                f"psql -h 127.0.0.1 -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -f {qfile} >/dev/null "
                f"|| {{ echo 'Migration failed:' {qlabel} >&2; exit 1; }}"
            )
            if fname == "20251012110051_906fecf6-f2cf-44da-a036-6afc3bea4db5.sql":
                script_lines.append(
                    f"psql -h 127.0.0.1 -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c {shlex.quote(hw_sub_bootstrap_sql)} >/dev/null"
                )
        proc = subprocess.run(
            ["docker", "exec", "-i", DB_CONTAINER, "bash", "-s"],
            input=("\n".join(script_lines) + "\n").encode("utf-8"),
            capture_output=True,
        )
        if proc.returncode != 0:
            err = proc.stderr.decode("utf-8", "replace")[-1600:]
            raise RuntimeError(f"Rehearsal migration apply failed:\n{err}")
    finally:
        run(["docker", "exec", "-u", "0", DB_CONTAINER, "rm", "-rf", inside_dir], check=False)

    install_rehearsal_marker_and_locks(keys)


def install_rehearsal_marker_and_locks(keys: dict) -> None:
    """Installs the practice marker table and permanently locks scheduled jobs off in the rehearsal database."""
    if not IS_REHEARSAL:
        raise RuntimeError("Practice marker table must never be created outside HEC_STACK=rehearsal")
    pw = keys["db_password"]
    psql(
        pw,
        """
CREATE TABLE IF NOT EXISTS public.hec_rehearsal_marker (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  stack text NOT NULL CHECK (stack = 'rehearsal'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hec_rehearsal_marker OWNER TO postgres;
ALTER TABLE public.hec_rehearsal_marker ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hec_rehearsal_marker_read ON public.hec_rehearsal_marker;
CREATE POLICY hec_rehearsal_marker_read ON public.hec_rehearsal_marker
  FOR SELECT TO anon, authenticated, service_role
  USING (stack = 'rehearsal');
REVOKE ALL ON TABLE public.hec_rehearsal_marker FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.hec_rehearsal_marker TO anon, authenticated, service_role;
INSERT INTO public.hec_rehearsal_marker (id, stack)
VALUES (1, 'rehearsal')
ON CONFLICT (id) DO UPDATE SET stack = 'rehearsal';

DO $$ BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    UPDATE cron.job SET active = false WHERE active;
    CREATE OR REPLACE FUNCTION public.hec_rehearsal_forbid_active_cron()
    RETURNS trigger LANGUAGE plpgsql AS $fn$
    BEGIN
      IF NEW.active THEN
        RAISE EXCEPTION 'Scheduled jobs cannot be enabled in the rehearsal database';
      END IF;
      RETURN NEW;
    END;
    $fn$;
    DROP TRIGGER IF EXISTS hec_rehearsal_no_active_cron ON cron.job;
    CREATE TRIGGER hec_rehearsal_no_active_cron
      BEFORE INSERT OR UPDATE ON cron.job
      FOR EACH ROW EXECUTE FUNCTION public.hec_rehearsal_forbid_active_cron();
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
""",
        user="supabase_admin",
    )


def start_and_restore_db(keys: dict, archive: Path | None, rebuild: bool) -> None:
    if IS_REHEARSAL and archive is not None:
        raise RuntimeError("Rehearsal stack is structure-only and refuses --archive restores")

    pgdata = VAR / "pgdata"
    if rebuild and pgdata.exists():
        for name in (DB_CONTAINER, AUTH_CONTAINER, REST_CONTAINER, STORAGE_CONTAINER, FUNCTIONS_CONTAINER,
                     REALTIME_CONTAINER, GATEWAY_CONTAINER):
            run(["docker", "rm", "-f", name], check=False)
        if IS_REHEARSAL:
            shutil.rmtree(pgdata, ignore_errors=True)
        else:
            aside = VAR / f"pgdata.before-{time.strftime('%Y%m%dT%H%M%S')}"
            pgdata.rename(aside)
            print(f"The database that was here is kept as {aside.name}", flush=True)
    marker = VAR / ("rehearsal-schema.json" if IS_REHEARSAL else "restored.json")
    if rebuild:
        marker.unlink(missing_ok=True)
    fresh = not (pgdata / "PG_VERSION").exists()
    if not IS_REHEARSAL and not fresh and not marker.exists() and archive is not None:
        raise RuntimeError("there is a database here already: use --rebuild-db to put it aside and restore again")
    pgdata.mkdir(parents=True, exist_ok=True)
    os.chmod(VAR, 0o700)

    if run(["docker", "container", "inspect", DB_CONTAINER], check=False).returncode != 0:
        print(f"Starting {DB_CONTAINER} container...", flush=True)
        env_file = ETC / ".db.env"
        write_secret_file(env_file, f"POSTGRES_PASSWORD={keys['db_password']}\n", 0o600)
        try:
            run([
                "docker", "run", "-d",
                "--name", DB_CONTAINER,
                "--restart", "unless-stopped",
                "--network", NET,
                "-p", f"127.0.0.1:{DB_HOST_PORT}:5432",
                "-v", f"{pgdata}:/var/lib/postgresql/data",
                "--env-file", str(env_file),
                *_rehearsal_limit_args(DB_CONTAINER, ["--memory", "8g", "--cpus", "3"]),
                "--shm-size", "256m" if IS_REHEARSAL else "512m",
                *LOG_ARGS,
                PG_IMAGE,
            ])
        finally:
            env_file.unlink(missing_ok=True)
    else:
        run(["docker", "start", DB_CONTAINER], check=False)

    wait_db_ready(keys["db_password"])
    if fresh and IS_REHEARSAL:
        time.sleep(3)
    if not read_state()["cron"]:
        # Before anything is restored or migrated: no job may run here, not even for a second.
        _apply_cron_launcher(keys, False)

    if IS_REHEARSAL:
        psql(keys["db_password"], _configure_service_roles_sql(keys), user="supabase_admin")
        psql(keys["db_password"], "ALTER SYSTEM SET max_slot_wal_keep_size = '1GB';")
        psql(keys["db_password"], "SELECT pg_reload_conf();")
        if fresh or not marker.exists():
            apply_rehearsal_structure_only(keys)
            write_secret_file(marker, json.dumps({"stack": "rehearsal", "at": int(time.time())}))
        else:
            install_rehearsal_marker_and_locks(keys)
        counts = psql(
            keys["db_password"],
            "SELECT (SELECT count(*) FROM public.students) || '|' || (SELECT count(*) FROM auth.users) || '|' || (SELECT count(*) FROM public.invoices);",
        ).strip()
        print(f"Rehearsal DB verified (students|users|invoices): {counts}", flush=True)
        return

    if fresh:
        restore_archive(keys, archive or newest_archive())
        write_secret_file(marker, json.dumps({"archive": (archive or newest_archive()).name, "at": int(time.time())}))

    # Always ensure service passwords, JWT settings, sequence values, and Supabase-specific crons unscheduled
    setup_sql = _configure_service_roles_sql(keys) + """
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


def _apply_cron_launcher(keys: dict, on: bool) -> None:
    psql(keys["db_password"], f"ALTER SYSTEM SET cron.launch_active_jobs = {'on' if on else 'off'};")
    psql(keys["db_password"], "SELECT pg_reload_conf();")
    time.sleep(1)
    got = psql(keys["db_password"], "SHOW cron.launch_active_jobs;").strip()
    if got != ("on" if on else "off"):
        raise RuntimeError(f"the scheduled-jobs switch did not move (it says {got})")


def set_cron_launcher(keys: dict, on: bool) -> None:
    if IS_REHEARSAL and on:
        raise RuntimeError("Scheduled jobs cannot be switched on in the rehearsal stack")
    _apply_cron_launcher(keys, on)


def restore_archive(keys: dict, archive: Path) -> None:
    """The nightly restore test's own order (standby/restore_test.steps_for), in one transaction. It clears the
    image's default privileges first: without that, every restored function and table is opened to everybody."""
    if IS_REHEARSAL:
        raise RuntimeError("Rehearsal stack is structure-only and never restores a live archive")
    if not archive.exists():
        raise RuntimeError(f"Backup archive missing: {archive}")
    print(f"Restoring {archive.name} into {DB_CONTAINER}...", flush=True)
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
    chosen_image = resolve_image(image)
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
            chosen_image,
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
    if IS_REHEARSAL:
        extra_secrets: dict[str, str] = {}
        disable_outbound = "1"
        files_url_env: dict[str, str] = {}
    else:
        extra_secrets = {**read_env_file(VAULT_ENV), **read_env_file(ETC / "functions.secrets.env")}
        disable_outbound = "0" if read_state()["outbound"] else "1"
        files_url_env = {"HEC_FILES_URL": "https://hec-files.vintizfjes.workers.dev"}

    fn_env = {
        **extra_secrets,
        "JWT_SECRET": keys["jwt_secret"],
        "HEC_DISABLE_OUTBOUND": disable_outbound,
        "SUPABASE_URL": INTERNAL_URL,
        "SUPABASE_PUBLIC_URL": PUBLIC_URL,
        "SUPABASE_ANON_KEY": keys["anon_key"],
        "SUPABASE_SERVICE_ROLE_KEY": keys["service_role_key"],
        "SUPABASE_DB_URL": f"postgresql://postgres:{keys['db_password']}@{DB_CONTAINER}:5432/postgres",
        **files_url_env,
    }
    print(f"Starting {FUNCTIONS_CONTAINER}...", flush=True)
    start_container(
        FUNCTIONS_CONTAINER,
        EDGE_IMAGE,
        fn_env,
        extra_args=[
            "-v", f"{fn_dir}:/home/deno/functions:ro",
            "-v", f"{deno_cache}:/root/.cache/deno",
            *_rehearsal_limit_args(FUNCTIONS_CONTAINER, ["--memory", "4g", "--cpus", "2"]),
        ],
        cmd_args=["start", "--main-service", "/home/deno/functions/_main", "--port", "9000"],
    )


def start_services(keys: dict) -> None:
    # 1. GoTrue Auth
    _start_auth_container(keys)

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
    print(f"Starting {REST_CONTAINER}...", flush=True)
    start_container(
        REST_CONTAINER,
        REST_IMAGE,
        rest_env,
        extra_args=_rehearsal_limit_args(REST_CONTAINER, ["--memory", "1g", "--cpus", "2"]),
    )

    # 3. Storage API
    _start_storage_container(keys)

    # 4. Live updates (the open screens that change by themselves) and the recorder's start/stop link.
    print(f"Starting {REALTIME_CONTAINER}...", flush=True)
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
    }, extra_args=_rehearsal_limit_args(REALTIME_CONTAINER, ["--memory", "1g", "--cpus", "1"]))

    install_functions(OPT / "functions")
    start_functions(keys)

    # 5. Nginx gateway.
    logs = LOG / "nginx"
    logs.mkdir(parents=True, exist_ok=True)
    os.chmod(LOG, 0o750)
    write_secret_file(ETC / "gate.conf", f'map $http_x_hec_gate $gate_ok {{ default 0; "{keys["gate"]}" 1; }}\n', 0o600)
    nginx_src = (HERE / "nginx.conf").read_text(encoding="utf-8")
    if IS_REHEARSAL:
        nginx_src = nginx_src.replace("hec-supa-", "hec-reh-")
    (OPT / "nginx.conf").write_text(nginx_src, encoding="utf-8")
    print(f"Starting {GATEWAY_CONTAINER}...", flush=True)
    start_container(
        GATEWAY_CONTAINER,
        NGINX_IMAGE,
        {},
        extra_args=[
            "-p", f"127.0.0.1:{GATEWAY_HOST_PORT}:8000",
            "-p", f"127.0.0.1:{GATE_HOST_PORT}:8001",
            "-v", f"{OPT / 'nginx.conf'}:/etc/nginx/nginx.conf:ro",
            "-v", f"{ETC / 'gate.conf'}:/etc/nginx/gate.conf:ro",
            "-v", f"{logs}:/var/log/hec",
            *_rehearsal_limit_args(GATEWAY_CONTAINER, ["--memory", "256m"]),
        ],
    )


def verify_gateway(keys: dict) -> None:
    import urllib.request
    import urllib.error

    base = f"http://127.0.0.1:{GATEWAY_HOST_PORT}"
    checks: list[tuple[str, str, str | None]] = [
        ("gateway", f"{base}/healthz", None),
        ("auth", f"{base}/auth/v1/health", keys["anon_key"]),
        ("rest_classes", f"{base}/rest/v1/classes?select=id&limit=1", keys["service_role_key"]),
        ("storage_buckets", f"{base}/storage/v1/bucket", keys["service_role_key"]),
        ("realtime", f"{base}/realtime/v1/api/tenants/realtime-dev/health", keys["anon_key"]),
        ("fn_health", f"{base}/functions/v1/reception-feed", None),
    ]
    if IS_REHEARSAL:
        checks.append(("rehearsal_marker", f"{base}/rest/v1/hec_rehearsal_marker?select=id,stack&limit=1", keys["anon_key"]))

    deadline = time.time() + 120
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
                    if name == "rehearsal_marker":
                        payload = json.loads(resp.read().decode("utf-8", "replace"))
                        if resp.status == 200 and payload == [{"id": 1, "stack": "rehearsal"}]:
                            results[name] = "ok"
                        else:
                            results[name] = "bad_marker"
                            all_done = False
                    elif resp.status < 500:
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
    if psql(pw, "SELECT to_regclass('cron.job') IS NOT NULL;").strip() != "t":
        return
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
        req = urllib.request.Request(f"http://127.0.0.1:{GATE_HOST_PORT}/auth/v1/health", headers={"apikey": keys["anon_key"]})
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
    ap.add_argument("action", nargs="?", choices=("up", "down"), default="up")
    ap.add_argument("--archive", type=Path)
    ap.add_argument("--rebuild-db", action="store_true")
    args = ap.parse_args()
    if os.geteuid() != 0:
        print("Must run as root", file=sys.stderr)
        return 1

    if args.action == "down":
        rehearsal_down()
        print("REHEARSAL STACK REMOVED CLEANLY.", flush=True)
        return 0

    if IS_REHEARSAL:
        if args.archive is not None:
            raise RuntimeError("Rehearsal stack is structure-only and refuses --archive restores")
        check_rehearsal_start_guards()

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
    print(f"ALL SERVICES RUNNING AND VERIFIED ON 127.0.0.1:{GATEWAY_HOST_PORT}!", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
