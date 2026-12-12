"""The rebuild drill: can the school run from last night's backup with no Supabase at all?

Owner, 12 Dec 2026: "how can i test to see that i can run the site safely if superbase goes down or locks me out?"
The restore test (restore_test.py) proves the backup holds every row and rule. This proves the rows are enough to
RUN the school: right after the restore, with the restored copy still up, it

  1. gives the copy's three service logins a password made for this run (a bare supabase/postgres container has
     none), picks an admin, a teacher and a student account, and gives that admin a temporary password, in the
     throwaway copy only;
  2. starts, on the same closed Docker network (no way out, no way in), the services Supabase itself runs, in the
     versions the live project runs: the sign-in service (GoTrue), the data service (PostgREST) and, when its
     image is there, the file service (storage-api). Their keys are made here for this one run and go in through
     an --env-file (0600, removed at once), never on a command line;
  3. sends drill_probe.py into the database's container, which asks what the app asks, the way the app asks it:
       services         both services answer on the restored copy
       new_account      a new account made through the sign-in service gets its role row from the app's own trigger
       sign_in          the admin signs in with the password; wrong_password: a wrong one is refused;
       refresh          the session renews
       admin_sees_all   with that session, every student, bill, lesson, attendance mark, class and point
       teacher_own      a teacher's key sees exactly what the database's own rules give that teacher
       student_own      a student account's key sees its own family and not the whole school
       visitor_nothing  someone not signed in sees no student and no bill; a key signed by anyone else is refused
       point_saved      a point sent the way the classroom sends it, twice (a retry), is saved once
       files            the file service starts on the restored tables, knows every bucket, and a visitor cannot
                        list a private one
     "What each account may see" is counted by the database itself first (SET ROLE authenticated + the account's
     id, as PostgREST does), so the test needs no knowledge of the rules: the services must agree with the copy;
  4. removes the three services. restore_test.py removes the copy.

The result (ops_backups.restore.drill, shown in Admin > Fix it) holds numbers and fixed short codes only: no name,
address, id or error text. A step that could not be asked (no teacher account in the copy, no file-service image)
is marked skipped and is not a failure: "ok" counts the steps that ran.

Not covered, and said so in docs/BACKUPS.md: the 94 server functions (they need their secret keys), live updates
(realtime), and the stored files' bytes (those are in Cloudflare; the hourly file backup checks them).

Nothing here touches the main database or the internet, except pulling a missing image once.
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
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROBE = HERE / "drill_probe.py"
PROBE_CONFIG_LINE = "CONFIG_JSON = None  # rebuild_drill.py puts this run's settings here\n"

AUTH, REST, STORAGE = "hec-drill-auth", "hec-drill-rest", "hec-drill-storage"
SERVICES = (AUTH, REST, STORAGE)
# kind: (the env name that overrides it, first choice, second choice). Supabase publishes every image in both places;
# the versions are the ones the live project ran on 12 Dec 2026 (its sign-in and file tables carry exactly these
# services' migrations) and the ones Supabase's own self-hosting compose pins.
IMAGES = {
    "auth": ("HEC_DRILL_AUTH_IMAGE", "public.ecr.aws/supabase/gotrue:v2.199.0", "supabase/gotrue:v2.199.0"),
    "rest": ("HEC_DRILL_REST_IMAGE", "public.ecr.aws/supabase/postgrest:v14.18", "postgrest/postgrest:v14.18"),
    "storage": ("HEC_DRILL_STORAGE_IMAGE", "public.ecr.aws/supabase/storage-api:v1.98.7", "supabase/storage-api:v1.98.7"),
}
OFF = ("off", "none", "0")  # HEC_DRILL_STORAGE_IMAGE=off: never start the file service
STEPS = ("services", "new_account", "sign_in", "wrong_password", "refresh", "admin_sees_all", "teacher_own",
         "student_own", "visitor_nothing", "point_saved", "files")
MAY_SKIP = ("teacher_own", "student_own", "point_saved", "files")  # a copy without such an account, row or image
TABLES = ("students", "invoices", "sessions", "attendance", "classes", "point_transactions")
PULL_TIMEOUT_S = 10 * 60   # a missing image, once
WAIT_S = 90                # each service, to answer
PROBE_TIMEOUT_S = 4 * 60
_CODE = re.compile(r"^[a-z0-9_]{1,40}$")
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

WHY = {  # what "error" says when the drill could not run at all (fixed words: an error text can carry data)
    "prepare": "could not give the copy's services a login",
    "accounts": "could not read which accounts to test with",
    "expected": "could not count what each account may see",
    "start_auth": "the sign-in service could not be started",
    "start_rest": "the data service could not be started",
    "probe": "the questions could not be asked",
}


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ} {msg}", flush=True)


class Stop(Exception):
    """The drill cannot go on; .stage is a key of WHY."""

    def __init__(self, stage: str):
        super().__init__(stage)
        self.stage = stage


# ---------------------------------------------------------------------------------------------- keys

def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def mint(secret: str, claims: dict) -> str:
    """A signed key (JWT, HS256), as Supabase's own anon and service keys and its session tokens are."""
    head = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    body = _b64(json.dumps(claims, separators=(",", ":")).encode())
    sig = hmac.new(secret.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest()
    return f"{head}.{body}.{_b64(sig)}"


def role_key(secret: str, role: str, now: int, life_s: int = 3600) -> str:
    """The anon or service_role key of this run."""
    return mint(secret, {"role": role, "iss": "supabase", "iat": now - 30, "exp": now + life_s})


def account_key(secret: str, user_id: str, now: int, life_s: int = 3600) -> str:
    """What a signed-in account carries: role authenticated, sub = the account."""
    return mint(secret, {"aud": "authenticated", "role": "authenticated", "sub": user_id, "iss": "supabase",
                         "iat": now - 30, "exp": now + life_s})


# ---------------------------------------------------------------------------------------------- docker

def _run(args: list[str], timeout: int = 120, **kw) -> subprocess.CompletedProcess:
    return subprocess.run(args, capture_output=True, timeout=timeout, **kw)


def present(image: str) -> bool:
    return _run(["docker", "image", "inspect", image], timeout=60).returncode == 0


def pull(image: str) -> bool:
    try:
        return _run(["docker", "pull", "-q", image], timeout=PULL_TIMEOUT_S).returncode == 0
    except subprocess.TimeoutExpired:
        return False


def candidates(kind: str) -> list[str]:
    env, first, second = IMAGES[kind]
    over = os.environ.get(env, "").strip()
    if over.lower() in OFF:
        return []
    return [over] if over else [first, second]


def pick(kind: str) -> str | None:
    """The image to run: one that is already here, else the first that can be pulled; None when there is none."""
    names = candidates(kind)
    for name in names:
        if present(name):
            return name
    for name in names:
        log(f"drill: getting {name} (once)")
        if pull(name):
            return name
    return None


def version_of(image: str | None) -> str | None:
    return image.rsplit(":", 1)[1][:40] if image and ":" in image.rsplit("/", 1)[-1] else None


def remove_services() -> None:
    _run(["docker", "rm", "-f", *SERVICES], timeout=180)


def env_text(env: dict) -> str:
    """Docker's --env-file: NAME=value lines, the value taken as it is to the end of the line."""
    lines = []
    for k, v in env.items():
        v = str(v)
        if not re.match(r"^[A-Z][A-Z0-9_]*$", k) or "\n" in v or "\r" in v:
            raise ValueError("not a setting that fits on one line")
        lines.append(f"{k}={v}\n")
    return "".join(lines)


def start_service(name: str, image: str, net: str, env: dict, tmp: Path) -> bool:
    """One service on the closed network. Its settings are read from a 0600 file that goes at once."""
    f = tmp / f"{name}.env"
    fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as h:
            h.write(env_text(env))
        r = _run(["docker", "run", "-d", "--name", name, "--network", net, "--env-file", str(f), image], timeout=300)
    finally:
        f.unlink(missing_ok=True)
    return r.returncode == 0


def auth_env(db: str, password: str, secret: str) -> dict:
    return {
        "GOTRUE_API_HOST": "0.0.0.0", "GOTRUE_API_PORT": "9999", "API_EXTERNAL_URL": f"http://{AUTH}:9999",
        "GOTRUE_DB_DRIVER": "postgres",
        "GOTRUE_DB_DATABASE_URL": f"postgres://supabase_auth_admin:{password}@{db}:5432/postgres",
        "GOTRUE_SITE_URL": "http://localhost:3000",
        "GOTRUE_DISABLE_SIGNUP": "true",  # accounts are made by the app's admin functions (the service key) only
        "GOTRUE_JWT_ADMIN_ROLES": "service_role", "GOTRUE_JWT_AUD": "authenticated",
        "GOTRUE_JWT_DEFAULT_GROUP_NAME": "authenticated", "GOTRUE_JWT_EXP": "3600", "GOTRUE_JWT_SECRET": secret,
        "GOTRUE_EXTERNAL_EMAIL_ENABLED": "true", "GOTRUE_MAILER_AUTOCONFIRM": "true",  # no mail can leave anyway
        "GOTRUE_EXTERNAL_PHONE_ENABLED": "false",
    }


def rest_env(db: str, password: str, secret: str) -> dict:
    return {
        "PGRST_DB_URI": f"postgres://authenticator:{password}@{db}:5432/postgres",
        "PGRST_DB_SCHEMAS": "public,graphql_public", "PGRST_DB_ANON_ROLE": "anon",
        "PGRST_DB_EXTRA_SEARCH_PATH": "public,extensions", "PGRST_DB_USE_LEGACY_GUCS": "false",
        "PGRST_JWT_SECRET": secret, "PGRST_APP_SETTINGS_JWT_SECRET": secret, "PGRST_APP_SETTINGS_JWT_EXP": "3600",
        "PGRST_ADMIN_SERVER_PORT": "3001",  # /ready says when the tables are loaded
    }


def storage_env(db: str, password: str, secret: str, anon: str, service: str) -> dict:
    return {
        "ANON_KEY": anon, "SERVICE_KEY": service, "AUTH_JWT_SECRET": secret, "PGRST_JWT_SECRET": secret,
        "DATABASE_URL": f"postgres://supabase_storage_admin:{password}@{db}:5432/postgres",
        "STORAGE_BACKEND": "file", "FILE_STORAGE_BACKEND_PATH": "/var/lib/storage", "FILE_SIZE_LIMIT": "52428800",
        "TENANT_ID": "stub", "REGION": "stub", "GLOBAL_S3_BUCKET": "stub", "ENABLE_IMAGE_TRANSFORMATION": "false",
    }


# ---------------------------------------------------------------------------------------------- the copy

def _sql(db: str, password: str, sql: str, timeout: int = 120) -> str:
    """SQL on the restored copy, as its admin. The password and the SQL go in on stdin, never on a command line."""
    script = ("set -euo pipefail\n"
              f"export PGPASSWORD={shlex.quote(password)}\n"
              "exec psql -h 127.0.0.1 -U supabase_admin -d postgres -X -q -At -v ON_ERROR_STOP=1 -f - <<'HEC_DRILL_SQL'\n"
              f"{sql}\nHEC_DRILL_SQL\n")
    r = _run(["docker", "exec", "-i", db, "bash", "-s"], timeout=timeout, input=script.encode())
    if r.returncode != 0:
        raise RuntimeError("the copy refused a statement")
    return r.stdout.decode("utf-8", "replace")


def _json_lines(text: str) -> list[dict]:
    out = []
    for line in text.splitlines():
        if line.startswith("{"):
            try:
                out.append(json.loads(line))
            except ValueError:
                pass
    return out


def logins_sql(passwords: dict) -> str:
    """The three service logins get this run's passwords (hex, so they need no quoting anywhere)."""
    return "".join(f"ALTER ROLE {role} WITH LOGIN PASSWORD '{pw}';\n" for role, pw in passwords.items())


ACCOUNTS_SQL = """
SELECT json_build_object(
  'admin', (SELECT json_build_object('id', u.id, 'email', u.email)
            FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id
            WHERE r.role::text = 'admin' AND coalesce(u.email, '') <> '' AND u.deleted_at IS NULL
            ORDER BY u.created_at, u.id LIMIT 1),
  'teacher', (SELECT t.user_id FROM public.teachers t
              JOIN public.user_roles r ON r.user_id = t.user_id AND r.role::text = 'teacher'
              JOIN auth.users u ON u.id = t.user_id
              WHERE NOT EXISTS (SELECT 1 FROM public.user_roles a WHERE a.user_id = t.user_id AND a.role::text = 'admin')
              ORDER BY (SELECT count(*) FROM public.sessions s WHERE s.teacher_id = t.id) DESC, t.user_id LIMIT 1),
  'student', (SELECT s.linked_user_id FROM public.students s
              JOIN public.user_roles r ON r.user_id = s.linked_user_id AND r.role::text = 'student'
              JOIN auth.users u ON u.id = s.linked_user_id
              ORDER BY s.is_active DESC NULLS LAST,
                       (SELECT count(*) FROM public.enrollments e WHERE e.student_id = s.id) DESC, s.linked_user_id LIMIT 1),
  'point', (SELECT json_build_object('student_id', e.student_id, 'class_id', e.class_id)
            FROM public.enrollments e JOIN public.students s ON s.id = e.student_id JOIN public.classes c ON c.id = e.class_id
            ORDER BY e.student_id, e.class_id LIMIT 1),
  'buckets', (SELECT count(*) FROM storage.buckets),
  'private_bucket', (SELECT id FROM storage.buckets WHERE NOT public ORDER BY id LIMIT 1),
  'today', to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD')
)::text;
"""


def password_sql(user_id: str, password: str) -> str:
    """A temporary password for one account of the throwaway copy (bcrypt, as the sign-in service stores them)."""
    return ("SET search_path TO extensions, public, pg_catalog;\n"
            f"UPDATE auth.users SET encrypted_password = crypt('{password}', gen_salt('bf', 10)), "
            "email_confirmed_at = coalesce(email_confirmed_at, now()), banned_until = NULL "
            f"WHERE id = '{user_id}';\n")


def _counts(who: str) -> str:
    cols = ", ".join(f"'{t}', (SELECT count(*) FROM public.{t})" for t in TABLES)
    return f"SELECT json_build_object('who', '{who}', 'see', json_build_object({cols}))::text;\n"


def expected_sql(accounts: dict) -> str:
    """Every row of the six tables, then what the teacher and the student account may see: asked of the database
    itself the way the data service asks (SET LOCAL ROLE authenticated + the account's id in request.jwt.claims)."""
    sql = _counts("all")
    for who, user_id in accounts.items():
        claims = json.dumps({"sub": user_id, "role": "authenticated"})
        sql += ("BEGIN;\nSET LOCAL ROLE authenticated;\n"
                f"SELECT set_config('request.jwt.claims', '{claims}', true) IS NOT NULL;\n"
                + _counts(who) + "ROLLBACK;\n")
    return sql


def read_accounts(db: str, password: str) -> dict:
    rows = _json_lines(_sql(db, password, ACCOUNTS_SQL))
    if not rows:
        raise RuntimeError("no answer")
    a = rows[-1]
    admin = a.get("admin") if isinstance(a.get("admin"), dict) else None
    if admin and not (_UUID.match(str(admin.get("id") or "")) and admin.get("email")):
        admin = None
    point = a.get("point") if isinstance(a.get("point"), dict) else None
    if point and not (_UUID.match(str(point.get("student_id") or "")) and _UUID.match(str(point.get("class_id") or ""))):
        point = None
    return {
        "admin": admin,
        "teacher": a.get("teacher") if _UUID.match(str(a.get("teacher") or "")) else None,
        "student": a.get("student") if _UUID.match(str(a.get("student") or "")) else None,
        "point": point,
        "buckets": int(a.get("buckets") or 0),
        "private_bucket": a.get("private_bucket") if re.match(r"^[A-Za-z0-9._-]{1,100}$", str(a.get("private_bucket") or "")) else None,
        "today": str(a.get("today") or datetime.now(timezone.utc).date().isoformat()),
    }


def read_expected(db: str, password: str, accounts: dict) -> dict:
    out = {}
    for row in _json_lines(_sql(db, password, expected_sql(accounts), timeout=300)):
        see = row.get("see")
        if row.get("who") in ("all", *accounts) and isinstance(see, dict):
            out[row["who"]] = {t: int(see[t]) for t in TABLES}
    if set(out) != {"all", *accounts}:
        raise RuntimeError("a count is missing")
    return out


# ---------------------------------------------------------------------------------------------- the questions

def probe_source(config: dict) -> str:
    """drill_probe.py with this run's settings in place of its one placeholder line."""
    source = PROBE.read_text(encoding="utf-8")
    if source.count(PROBE_CONFIG_LINE) != 1:
        raise RuntimeError("drill_probe.py has no place for the settings")
    return source.replace(PROBE_CONFIG_LINE, "CONFIG_JSON = " + repr(json.dumps(config)) + "\n")


def ask(db: str, config: dict) -> list | None:
    """Run the questions inside the database's container; the settings travel on stdin with the script."""
    r = _run(["docker", "exec", "-i", db, "python3", "-I", "-"], timeout=PROBE_TIMEOUT_S,
             input=probe_source(config).encode())
    for line in reversed(r.stdout.decode("utf-8", "replace").splitlines()):
        if line.startswith("{"):
            try:
                steps = json.loads(line).get("steps")
                return steps if isinstance(steps, list) else None
            except ValueError:
                return None
    return None


def shape(raw) -> list[dict]:
    """The steps in their fixed order, with nothing but {k, ok, n, of, why, skipped}: whatever came back, no name,
    id or text can pass through here. A step that never answered is "not_run"."""
    got: dict[str, dict] = {}
    for s in raw if isinstance(raw, list) else []:
        if isinstance(s, dict) and s.get("k") in STEPS and s["k"] not in got:
            got[s["k"]] = s
    out = []
    for k in STEPS:
        s = got.get(k)
        if s is None:
            out.append({"k": k, "ok": False, "why": "not_run"})
            continue
        step: dict = {"k": k, "ok": s.get("ok") is True}
        for f in ("n", "of"):
            v = s.get(f)
            if isinstance(v, int) and not isinstance(v, bool) and 0 <= v < 10 ** 9:
                step[f] = v
        if isinstance(s.get("why"), str) and _CODE.match(s["why"]):
            step["why"] = s["why"]
        if s.get("skipped") is True:
            step["skipped"], step["ok"] = True, False
        out.append(step)
    return out


def verdict(steps: list[dict]) -> bool:
    """Passed: every step that ran is ok, and only the steps that may be skipped were."""
    return bool(steps) and all(s["ok"] or (s.get("skipped") and s["k"] in MAY_SKIP) for s in steps)


def _tail(name: str, hide: list[str]) -> str:
    """The last lines a service wrote, for this server's own log (never for the result), without this run's keys."""
    try:
        r = _run(["docker", "logs", "--tail", "12", name], timeout=30)
        text = (r.stdout + r.stderr).decode("utf-8", "replace")
    except Exception:  # noqa: BLE001
        return ""
    for h in hide:
        if h:
            text = text.replace(h, "***")
    return re.sub(r"\s+", " ", text)[-600:]


# ---------------------------------------------------------------------------------------------- the run

def run(db_container: str, net: str, admin_password: str, hook=None) -> dict:
    """The whole drill on the restored copy `db_container` (still running, on the closed network `net`). Never
    raises. hook(stage, context) is for tests only (to break something on purpose); nothing passes one in use."""
    t0 = time.time()
    images: dict[str, str | None] = {}
    hide: list[str] = [admin_password]
    tmp: Path | None = None
    result: dict
    try:
        remove_services()  # left-overs of a run that was killed
        images = {"auth": pick("auth"), "rest": pick("rest")}
        if not images["auth"] or not images["rest"]:
            log("drill: the sign-in or data service image is not here and could not be fetched; skipped")
            return _finish({"ok": False, "skipped": "no_images", "steps": []}, images, t0)
        images["storage"] = pick("storage")
        if not images["storage"]:
            log("drill: no file-service image; the files step is skipped")

        passwords = {r: secrets.token_hex(24) for r in ("supabase_auth_admin", "authenticator", "supabase_storage_admin")}
        secret, other_secret, temp = secrets.token_hex(32), secrets.token_hex(32), secrets.token_hex(12) + "Aa1!"
        hide += [*passwords.values(), secret, other_secret, temp]
        try:
            _sql(db_container, admin_password, logins_sql(passwords))
        except Exception:
            raise Stop("prepare") from None
        try:
            accounts = read_accounts(db_container, admin_password)
            if accounts["admin"]:
                _sql(db_container, admin_password, password_sql(accounts["admin"]["id"], temp))
        except Exception:
            raise Stop("accounts") from None
        personas = {who: accounts[who] for who in ("teacher", "student") if accounts[who]}
        try:
            expected = read_expected(db_container, admin_password, personas)
        except Exception:
            raise Stop("expected") from None

        now = int(time.time())
        anon, service = role_key(secret, "anon", now), role_key(secret, "service_role", now)
        hide += [anon, service]
        envs = {"auth": auth_env(db_container, passwords["supabase_auth_admin"], secret),
                "rest": rest_env(db_container, passwords["authenticator"], secret),
                "storage": storage_env(db_container, passwords["supabase_storage_admin"], secret, anon, service)}
        context = {"db": db_container, "net": net, "envs": envs, "images": images,
                   "sql": lambda q: _sql(db_container, admin_password, q)}
        if hook:
            hook("before_services", context)
        tmp = Path(tempfile.mkdtemp(prefix="hec-drill-"))
        os.chmod(tmp, 0o700)
        if not start_service(AUTH, images["auth"], net, envs["auth"], tmp):
            raise Stop("start_auth")
        if not start_service(REST, images["rest"], net, envs["rest"], tmp):
            raise Stop("start_rest")
        with_files = bool(images["storage"]) and start_service(STORAGE, images["storage"], net, envs["storage"], tmp)

        config = {
            "auth": f"http://{AUTH}:9999", "rest": f"http://{REST}:3000", "rest_admin": f"http://{REST}:3001",
            "storage": f"http://{STORAGE}:5000" if with_files else None, "wait_s": WAIT_S,
            "anon": anon, "service": service,
            # A key for the admin signed by someone else: it must be refused.
            "forged": account_key(other_secret, (accounts["admin"] or {}).get("id") or "00000000-0000-0000-0000-000000000000", now),
            "db_password": admin_password,
            "admin": {**accounts["admin"], "password": temp} if accounts["admin"] else None,
            "all": expected["all"],
            "point": accounts["point"], "today": accounts["today"],
            "buckets": accounts["buckets"], "private_bucket": accounts["private_bucket"],
        }
        for who, user_id in personas.items():
            config[who] = {"token": account_key(secret, user_id, now), "see": expected[who]}
        context["config"] = config
        if hook:
            hook("before_probe", context)
        try:
            raw = ask(db_container, config)
        except Exception:
            raise Stop("probe") from None
        if raw is None:
            raise Stop("probe")
        steps = shape(raw)
        if images["storage"] and not with_files:  # the image is here but its container did not start
            steps[-1] = {"k": "files", "ok": False, "why": "not_started"}
        result = {"ok": verdict(steps), "steps": steps}
        for s in steps:
            if not s["ok"] and not s.get("skipped") and s["k"] in ("services", "files"):
                for name in (AUTH, REST) if s["k"] == "services" else (STORAGE,):
                    log(f"drill: {name} said: {_tail(name, hide)}")
    except Stop as e:
        log(f"drill: stopped: {WHY[e.stage]}")
        if e.stage in ("start_auth", "start_rest", "probe"):
            for name in (AUTH, REST):
                said = _tail(name, hide)
                if said:
                    log(f"drill: {name} said: {said}")
        result = {"ok": False, "error": WHY[e.stage], "steps": []}
    except Exception as e:  # noqa: BLE001: the drill never fails the restore test or the backup
        log(f"drill: could not run ({type(e).__name__})")
        result = {"ok": False, "error": "the drill could not run", "steps": []}
    finally:
        try:
            remove_services()
        except Exception:  # noqa: BLE001
            pass
        if tmp is not None:
            shutil.rmtree(tmp, ignore_errors=True)
    return _finish(result, images, t0)


def _finish(result: dict, images: dict, t0: float) -> dict:
    result["versions"] = {kind: version_of(images.get(kind)) for kind in ("auth", "rest", "storage")}
    result["took_s"] = round(time.time() - t0)
    return result
