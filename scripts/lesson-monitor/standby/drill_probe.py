"""The rebuild drill's questions, asked from INSIDE the throwaway test database's container (12 Dec 2026).

rebuild_drill.py sends this file on stdin to `python3 -I -` in that container, with this run's settings written
into its one CONFIG_JSON line: the addresses of the sign-in, data and file services it started on the closed network, the
keys it made for this one run, and the numbers the database itself gave (how many students there are, how many this
teacher may see, ...). From here the services are reached by name; nothing here can reach the internet, and nothing
on the internet can reach here.

It asks what the app would ask, the way the app asks it, and prints ONE line: {"steps": [...]}, each step
{k, ok, n?, of?, why?, skipped?} with numbers and fixed short codes only. No name, address, id or error text ever
goes into a step: an error text can carry a row's contents.

Python's standard library only (the image has Python 3.12 and nothing else to count on).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid

CONFIG_JSON = None  # rebuild_drill.py puts this run's settings here

STEPS = ("services", "new_account", "sign_in", "wrong_password", "refresh", "admin_sees_all", "teacher_own",
         "student_own", "visitor_nothing", "point_saved", "files")
TABLES = ("students", "invoices", "sessions", "attendance", "classes", "point_transactions")
VISITOR_TABLES = ("students", "invoices")  # `classes` is readable by everyone by design ("Everyone can view active classes")
HTTP_TIMEOUT_S = 20
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # straight to the service, never a proxy


def http(method: str, url: str, token: str | None = None, body=None, headers: dict | None = None,
         timeout: float = HTTP_TIMEOUT_S) -> tuple[int, dict, bytes]:
    """(status, headers, body). 0 when there was no answer at all."""
    h = {"Accept": "application/json"}
    if token:
        h["Authorization"] = f"Bearer {token}"
        h["apikey"] = token
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        h["Content-Type"] = "application/json"
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with _OPENER.open(req, timeout=timeout) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read()
    except urllib.error.HTTPError as e:
        try:
            raw = e.read()
        except Exception:  # noqa: BLE001
            raw = b""
        return e.code, {k.lower(): v for k, v in (e.headers or {}).items()}, raw
    except Exception:  # noqa: BLE001: refused, timed out, name not known: no answer
        return 0, {}, b""


def as_json(raw: bytes):
    try:
        return json.loads(raw.decode("utf-8", "replace"))
    except ValueError:
        return None


def total_of(content_range: str | None) -> int | None:
    """PostgREST's Content-Range ("0-0/40", "*/0") -> the count after the slash; None when it gives none."""
    m = re.match(r"^(?:\d+-\d+|\*)/(\d+)$", (content_range or "").strip())
    return int(m.group(1)) if m else None


def count(rest: str, table: str, token: str) -> tuple[int | None, int]:
    """How many rows of one table this key may see: (count, status). HEAD, so no row ever travels."""
    status, headers, _ = http("HEAD", f"{rest}/{table}", token,
                              headers={"Prefer": "count=exact", "Range-Unit": "items", "Range": "0-0"})
    if status in (200, 206):
        return total_of(headers.get("content-range")), status
    return None, status


def sql_count(cfg: dict, sql: str) -> int | None:
    """One number from the copy itself (psql is in this container). The SQL carries only ids made in this run."""
    try:
        r = subprocess.run(["psql", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres", "-X", "-q", "-At",
                            "-v", "ON_ERROR_STOP=1", "-c", sql],
                           env={**os.environ, "PGPASSWORD": cfg.get("db_password") or os.environ.get("PGPASSWORD", "")},
                           capture_output=True, timeout=60)
        return int(r.stdout.decode().strip().splitlines()[-1]) if r.returncode == 0 else None
    except Exception:  # noqa: BLE001
        return None


def wait_for(cfg: dict, started: float) -> dict:
    """Which services answer, each given cfg["wait_s"] from the start: {"auth": bool, "rest": bool, "storage": bool}."""
    checks = {"auth": f"{cfg['auth']}/health", "rest": f"{cfg['rest_admin']}/ready"}
    if cfg.get("storage"):
        checks["storage"] = f"{cfg['storage']}/status"
    up = {k: False for k in checks}
    deadline = started + float(cfg.get("wait_s") or 90)
    while True:
        for k, url in checks.items():
            if not up[k]:
                up[k] = http("GET", url, timeout=5)[0] == 200
        if all(up.values()) or time.time() >= deadline:
            return up
        time.sleep(1.5)


def see(cfg: dict, token: str, expected: dict) -> tuple[bool, int | None, str | None]:
    """Does this key see exactly `expected` rows in every table? (ok, students seen, why)."""
    students, why = None, None
    for table in TABLES:
        n, status = count(cfg["rest"], table, token)
        if table == "students":
            students = n
        if n is None:
            why = why or f"http_{status}"
        elif n != expected.get(table):
            why = why or "count_differs"
    return why is None, students, why


def run(cfg: dict) -> list[dict]:
    out: dict[str, dict] = {}
    all_rows = cfg.get("all") or {}
    total = all_rows.get("students")

    up = wait_for(cfg, time.time())
    started = int(up["auth"]) + int(up["rest"])
    out["services"] = {"ok": started == 2, "n": started, "of": 2, **({} if started == 2 else {"why": "timeout"})}
    if started != 2:
        for k in STEPS[1:]:
            out[k] = {"ok": False, "why": "not_started"}
        return [{"k": k, **out[k]} for k in STEPS]

    # A new account through the sign-in service, as the app's own "create" functions make one; then the app's own
    # step for a new account (the trigger on auth.users) must have given it its role row.
    status, _, raw = http("POST", f"{cfg['auth']}/admin/users", cfg["service"],
                          {"email": f"drill-{uuid.uuid4().hex[:12]}@drill.invalid", "password": uuid.uuid4().hex + "Aa1!",
                           "email_confirm": True})
    made = (as_json(raw) or {}).get("id") if status in (200, 201) else None
    if not (isinstance(made, str) and _UUID.match(made)):
        out["new_account"] = {"ok": False, "why": f"http_{status}"}
    else:
        rows = sql_count(cfg, f"SELECT count(*) FROM public.user_roles WHERE user_id = '{made}'")
        out["new_account"] = {"ok": bool(rows), "n": rows or 0, "of": 1, **({} if rows else {"why": "no_role_row"})}

    # An existing admin signs in with a password (set only in this throwaway copy), a wrong one is refused, and
    # the session renews.
    admin = cfg.get("admin")
    session = None
    if not admin:
        for k in ("sign_in", "wrong_password"):
            out[k] = {"ok": False, "why": "no_account"}
        out["refresh"] = {"ok": False, "why": "no_session"}
    else:
        status, _, raw = http("POST", f"{cfg['auth']}/token?grant_type=password", cfg["anon"],
                              {"email": admin["email"], "password": admin["password"]})
        body = as_json(raw) or {}
        if status == 200 and body.get("access_token") and body.get("refresh_token"):
            session = body
            out["sign_in"] = {"ok": True}
        else:
            out["sign_in"] = {"ok": False, "why": f"http_{status}"}
        status, _, raw = http("POST", f"{cfg['auth']}/token?grant_type=password", cfg["anon"],
                              {"email": admin["email"], "password": admin["password"] + "x"})
        refused = status in (400, 401, 403) and not (as_json(raw) or {}).get("access_token")
        out["wrong_password"] = {"ok": refused, **({} if refused else {"why": "accepted" if status == 200 else f"http_{status}"})}
        if not session:
            out["refresh"] = {"ok": False, "why": "no_session"}
        else:
            status, _, raw = http("POST", f"{cfg['auth']}/token?grant_type=refresh_token", cfg["anon"],
                                  {"refresh_token": session["refresh_token"]})
            body = as_json(raw) or {}
            if status == 200 and body.get("access_token"):
                session = body  # what the app would use from here on
                out["refresh"] = {"ok": True}
            else:
                out["refresh"] = {"ok": False, "why": f"http_{status}"}

    # The admin, with the session the sign-in service just gave: every student, bill and lesson.
    if not session:
        out["admin_sees_all"] = {"ok": False, "of": total, "why": "no_session"}
    else:
        ok, n, why = see(cfg, session["access_token"], all_rows)
        out["admin_sees_all"] = {"ok": ok, "n": n, "of": total, **({"why": why} if why else {})}

    # A teacher and a student account: exactly what the database's own rules give each of them.
    for k, who in (("teacher_own", "teacher"), ("student_own", "student")):
        p = cfg.get(who)
        if not p:
            out[k] = {"ok": False, "skipped": True, "why": "no_account"}
            continue
        ok, n, why = see(cfg, p["token"], p["see"])
        if ok and not n:
            ok, why = False, "sees_none"
        if ok and who == "student" and total is not None and n >= total:
            ok, why = False, "sees_all"
        out[k] = {"ok": ok, "n": n, "of": total, **({"why": why} if why else {})}

    # Someone not signed in sees nothing; a key signed by anyone else is refused.
    seen, why = 0, None
    for table in VISITOR_TABLES:
        n, status = count(cfg["rest"], table, cfg["anon"])
        if n is not None:
            seen += n
        elif status not in (401, 403):
            why = why or f"http_{status}"
    if seen and not why:
        why = "rows_seen"
    forged = count(cfg["rest"], "students", cfg["forged"])
    if not why and (forged[0] is not None or forged[1] not in (401, 403)):
        why = "forged_accepted" if forged[0] is not None else f"http_{forged[1]}"
    out["visitor_nothing"] = {"ok": why is None, "n": seen, **({"why": why} if why else {})}

    # A point, the way the classroom sends one (supabase-js upsert: on_conflict=id, ignore duplicates), twice with
    # the same id as a retry after a dropped line would: exactly one row, and the totals trigger did not refuse it.
    point = cfg.get("point")
    if not session:
        out["point_saved"] = {"ok": False, "why": "no_session"}
    elif not point:
        out["point_saved"] = {"ok": False, "skipped": True, "why": "no_rows"}
    else:
        pid = str(uuid.uuid4())
        row = {"id": pid, "student_id": point["student_id"], "class_id": point["class_id"], "session_id": None,
               "type": "participation", "points": 1, "date": cfg["today"], "month": cfg["today"][:7],
               "notes": "Rebuild drill", "created_by": (admin or {}).get("id"), "homework_id": None, "homework_title": None}
        columns = ",".join(f"%22{c}%22" for c in row)
        why = None
        for _ in range(2):
            status, _, _ = http("POST", f"{cfg['rest']}/point_transactions?on_conflict=id&columns={columns}",
                                session["access_token"], [row], headers={"Prefer": "resolution=ignore-duplicates"})
            if not 200 <= status < 300:
                why = why or f"http_{status}"
        rows = sql_count(cfg, f"SELECT count(*) FROM public.point_transactions WHERE id = '{pid}'")
        if not why and rows != 1:
            why = "count_differs"
        out["point_saved"] = {"ok": why is None, "n": rows or 0, "of": 1, **({"why": why} if why else {})}

    # The file service on the restored tables: it starts, it knows every bucket, and a visitor cannot list a
    # private one.
    if not cfg.get("storage"):
        out["files"] = {"ok": False, "skipped": True, "why": "no_image"}
    elif not up.get("storage"):  # it had the same wait as the other two (wait_for)
        out["files"] = {"ok": False, "of": cfg.get("buckets"), "why": "not_started"}
    else:
        status, _, raw = http("GET", f"{cfg['storage']}/bucket", cfg["service"])
        listed = as_json(raw)
        n = len(listed) if status == 200 and isinstance(listed, list) else None
        why = None if n == cfg.get("buckets") else ("count_differs" if n is not None else f"http_{status}")
        private = cfg.get("private_bucket")
        if not why and private:
            status, _, raw = http("POST", f"{cfg['storage']}/object/list/{private}", cfg["anon"],
                                  {"prefix": "", "limit": 10, "offset": 0})
            got = as_json(raw)
            if status == 200 and isinstance(got, list) and got:
                why = "visitor_listed"
            elif status == 0 or status >= 500:
                why = f"http_{status}"
        out["files"] = {"ok": why is None, "n": n, "of": cfg.get("buckets"), **({"why": why} if why else {})}

    return [{"k": k, **out.get(k, {"ok": False, "why": "not_run"})} for k in STEPS]


def main() -> int:
    if not CONFIG_JSON:
        print(json.dumps({"steps": []}))
        return 1
    cfg = json.loads(CONFIG_JSON)
    print(json.dumps({"steps": run(cfg)}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
