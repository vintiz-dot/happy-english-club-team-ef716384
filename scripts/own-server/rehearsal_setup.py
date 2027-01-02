#!/usr/bin/env python3
"""Made-up people, a class, a lesson today and one bill in the isolated rehearsal copy ONLY (root).

    HEC_STACK=rehearsal rehearsal_setup.py [http://127.0.0.1:18000] > rehearsal-config.json
    HEC_STACK=rehearsal rehearsal_setup.py --load [http://127.0.0.1:18000] > rehearsal-config.json

Targets ONLY the practice copy (hec-reh-db on http://127.0.0.1:18000) and refuses unless public.hec_rehearsal_marker
is present in both Postgres and PostgREST. Accounts carry random passwords and exist only in the throwaway rehearsal DB
removed by `HEC_STACK=rehearsal setup_hec_supabase.py down`.
"""
from __future__ import annotations

import json
import os
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

_raw_stack = os.environ.get("HEC_STACK", "rehearsal").strip()
if _raw_stack != "rehearsal":
    raise RuntimeError(f"rehearsal_setup.py targets only HEC_STACK=rehearsal (got {_raw_stack!r})")
os.environ["HEC_STACK"] = "rehearsal"

import setup_hec_supabase as hec  # noqa: E402

ALLOWED_REHEARSAL_URL = "http://127.0.0.1:18000"
ROLES = {"admin": "admin", "teacher": "teacher", "family": "family", "student": "student"}


def is_allowed_rehearsal_url(raw_url: str) -> bool:
    if not isinstance(raw_url, str):
        return False
    trimmed = raw_url.strip()
    if trimmed not in (ALLOWED_REHEARSAL_URL, f"{ALLOWED_REHEARSAL_URL}/"):
        return False
    parsed = urllib.parse.urlsplit(trimmed)
    return (
        parsed.scheme == "http"
        and parsed.hostname == "127.0.0.1"
        and parsed.port == 18000
        and not parsed.username
        and not parsed.password
        and parsed.path in ("", "/")
        and not parsed.query
        and not parsed.fragment
    )


def verify_practice_marker(keys: dict, base_url: str) -> None:
    if not hec.IS_REHEARSAL or not hec.DB_CONTAINER.startswith("hec-reh-"):
        raise RuntimeError("Refusing rehearsal_setup.py: HEC_STACK=rehearsal isolation is not active")
    if not is_allowed_rehearsal_url(base_url):
        raise RuntimeError(f"Refusing rehearsal_setup.py: only {ALLOWED_REHEARSAL_URL} is allowed")

    db_marker = hec.psql(
        keys["db_password"],
        "SELECT CASE WHEN to_regclass('public.hec_rehearsal_marker') IS NOT NULL "
        "THEN coalesce((SELECT stack FROM public.hec_rehearsal_marker WHERE id = 1), '') "
        "ELSE '' END;",
    ).strip()
    if db_marker != "rehearsal":
        raise RuntimeError("Refusing rehearsal_setup.py: database does not carry public.hec_rehearsal_marker")

    req = urllib.request.Request(
        f"{ALLOWED_REHEARSAL_URL}/rest/v1/hec_rehearsal_marker?select=id,stack&limit=1",
        headers={"apikey": keys["anon_key"], "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            rows = json.load(resp)
    except (urllib.error.URLError, ValueError, OSError) as exc:
        raise RuntimeError(f"Refusing rehearsal_setup.py: HTTP marker check failed ({type(exc).__name__})") from None
    if rows != [{"id": 1, "stack": "rehearsal"}]:
        raise RuntimeError("Refusing rehearsal_setup.py: HTTP practice marker response did not match")


def make_account(keys: dict, who: str, run_id: str) -> dict:
    email, password = f"{who}-{run_id}@rehearsal.hec.test", secrets.token_urlsafe(24)
    req = urllib.request.Request(
        f"{ALLOWED_REHEARSAL_URL}/auth/v1/admin/users",
        method="POST",
        data=json.dumps({"email": email, "password": password, "email_confirm": True}).encode(),
        headers={
            "apikey": keys["service_role_key"],
            "Authorization": f"Bearer {keys['service_role_key']}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return {"email": email, "password": password, "id": json.load(r)["id"]}


def provision_load_pool(keys: dict, run_id: str, admin_uid: str, primary: dict) -> dict:
    """Optional --load extension: 30 synthetic children, 4 synthetic teachers, 4 synthetic parents, 4 classes/sessions."""
    teachers = [primary["teacher_entry"]]
    families = [primary["family_entry"]]
    students = [primary["student_entry"]]

    sql_lines = ["BEGIN;"]
    consent_lines = [
        "BEGIN;",
        f"SELECT set_config('request.jwt.claims', '{{\"sub\":\"{admin_uid}\",\"role\":\"authenticated\"}}', true);",
        "SET LOCAL ROLE authenticated;",
    ]
    consent_note = "the rehearsal: a made-up child"

    classes = [{"classId": primary["classId"], "sessionId": primary["sessionId"], "teacherRowId": primary["teacherRowId"]}]

    # 3 more teachers + classes + today's lessons (total 4 teachers, 4 classes, 4 sessions; first 2 used for 2 recordings)
    for t_idx in range(1, 4):
        acc = make_account(keys, f"load-teacher-{t_idx}", run_id)
        t_row_id = str(uuid.uuid4())
        cls_id = str(uuid.uuid4())
        sess_id = str(uuid.uuid4())
        sql_lines.append(
            f"INSERT INTO public.users(id, role) VALUES ('{acc['id']}', 'teacher') ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;\n"
            f"DELETE FROM public.user_roles WHERE user_id = '{acc['id']}';\n"
            f"INSERT INTO public.user_roles(user_id, role) VALUES ('{acc['id']}', 'teacher');\n"
            f"INSERT INTO public.teachers(id, user_id, full_name) VALUES ('{t_row_id}', '{acc['id']}', 'Rehearsal Teacher {t_idx + 1}');\n"
            f"INSERT INTO public.classes(id, name, default_teacher_id, session_rate_vnd) VALUES ('{cls_id}', 'Rehearsal {run_id}-{t_idx + 1}', '{t_row_id}', 100000);\n"
            f"INSERT INTO public.sessions(id, class_id, date, start_time, end_time, teacher_id) VALUES "
            f"('{sess_id}', '{cls_id}', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, '00:00:01', '23:59:59', '{t_row_id}');"
        )
        classes.append({"classId": cls_id, "sessionId": sess_id, "teacherRowId": t_row_id})
        teachers.append({
            "email": acc["email"],
            "password": acc["password"],
            "classId": cls_id,
            "sessionId": sess_id,
            "studentId": "",
        })

    # 3 more families (total 4 families; keep primary family with its single child so bill totals never shift)
    family_ids = [primary["familyRowId"]]
    for f_idx in range(1, 4):
        acc = make_account(keys, f"load-family-{f_idx}", run_id)
        fam_id = str(uuid.uuid4())
        cal_tok = secrets.token_hex(16)
        cls_for_cal = classes[f_idx % len(classes)]["classId"]
        sql_lines.append(
            f"INSERT INTO public.users(id, role) VALUES ('{acc['id']}', 'family') ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;\n"
            f"DELETE FROM public.user_roles WHERE user_id = '{acc['id']}';\n"
            f"INSERT INTO public.user_roles(user_id, role) VALUES ('{acc['id']}', 'family');\n"
            f"INSERT INTO public.families(id, primary_user_id, name) VALUES ('{fam_id}', '{acc['id']}', 'Rehearsal Load Family {f_idx + 1}');\n"
            f"INSERT INTO public.calendar_feeds(token, kind, class_id) VALUES ('{cal_tok}', 'class', '{cls_for_cal}');"
        )
        family_ids.append(fam_id)
        families.append({
            "email": acc["email"],
            "password": acc["password"],
            "studentId": "",
            "calendarToken": cal_tok,
        })

    # 29 more children (total 30 children distributed across the 4 classes and the 3 extra load families)
    for s_idx in range(1, 30):
        acc = make_account(keys, f"load-student-{s_idx:02d}", run_id)
        stu_id = str(uuid.uuid4())
        inv_id = str(uuid.uuid4())
        c_slot = s_idx % len(classes)
        f_slot = 1 + ((s_idx - 1) % 3)
        cls_id = classes[c_slot]["classId"]
        fam_id = family_ids[f_slot]
        sql_lines.append(
            f"INSERT INTO public.users(id, role) VALUES ('{acc['id']}', 'student') ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;\n"
            f"DELETE FROM public.user_roles WHERE user_id = '{acc['id']}';\n"
            f"INSERT INTO public.user_roles(user_id, role) VALUES ('{acc['id']}', 'student');\n"
            f"INSERT INTO public.students(id, family_id, linked_user_id, full_name) VALUES "
            f"('{stu_id}', '{fam_id}', '{acc['id']}', 'Rehearsal Child {s_idx + 1}');\n"
            f"INSERT INTO public.enrollments(student_id, class_id, start_date) VALUES ('{stu_id}', '{cls_id}', CURRENT_DATE - 7);\n"
            f"INSERT INTO public.invoices(id, student_id, month, base_amount, total_amount) VALUES "
            f"('{inv_id}', '{stu_id}', to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM'), 100000, 100000);"
        )
        consent_lines.append(f"SELECT public.recorder_record_child_consent('{stu_id}', 'granted', '{consent_note}');")
        students.append({
            "email": acc["email"],
            "password": acc["password"],
            "studentId": stu_id,
            "classId": cls_id,
        })
        if not teachers[c_slot]["studentId"]:
            teachers[c_slot]["studentId"] = stu_id
        if not families[f_slot]["studentId"]:
            families[f_slot]["studentId"] = stu_id

    # Enable class recording on all 4 classes AFTER every enrolled child's consent is on record
    for c_info in classes:
        consent_lines.append(
            f"SELECT public.recorder_set_class_recording('{c_info['classId']}', true, "
            f"(SELECT consent_wording_version FROM public.recorder_settings WHERE id = 1), '{consent_note}');"
        )

    for t_entry in teachers:
        if not t_entry["studentId"]:
            t_entry["studentId"] = primary["student_entry"]["studentId"]
    for f_entry in families:
        if not f_entry["studentId"]:
            f_entry["studentId"] = primary["student_entry"]["studentId"]

    sql_lines.append("COMMIT;")
    consent_lines.append("COMMIT;")
    hec.psql(keys["db_password"], "\n".join(sql_lines), user="postgres")
    hec.psql(keys["db_password"], "\n".join(consent_lines), user="postgres")

    return {
        "students": students,
        "teachers": teachers,
        "families": families,
        "recordingSessions": [
            {"classId": classes[0]["classId"], "sessionId": classes[0]["sessionId"], "teacherIndex": 0},
            {"classId": classes[1]["classId"], "sessionId": classes[1]["sessionId"], "teacherIndex": 1},
        ],
    }


def parse_args(argv: list[str]) -> tuple[bool, str] | None:
    args = list(argv)
    with_load = False
    if "--load" in args:
        args.remove("--load")
        with_load = True
    if any(a.startswith("-") for a in args):
        return None
    if len(args) == 0:
        return with_load, ALLOWED_REHEARSAL_URL
    if len(args) == 1 and is_allowed_rehearsal_url(args[0]):
        return with_load, ALLOWED_REHEARSAL_URL
    return None


def main(argv: list[str] | None = None) -> int:
    parsed = parse_args(sys.argv[1:] if argv is None else argv)
    if parsed is None:
        print(__doc__, file=sys.stderr)
        return 2
    with_load, base_url = parsed
    if hec.read_state()["outbound"]:
        print("messages to families are on: no rehearsal now", file=sys.stderr)
        return 1
    keys = hec.load_or_create_keys()
    try:
        verify_practice_marker(keys, base_url)
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        return 1

    run_id = secrets.token_hex(3)
    acc = {who: make_account(keys, who, run_id) for who in ROLES}
    ids = {k: str(uuid.uuid4()) for k in ("class", "session", "student", "other", "family", "family2", "teacher", "invoice")}
    people = "".join(
        f"INSERT INTO public.users(id, role) VALUES ('{acc[w]['id']}', '{r}') ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;\n"
        f"DELETE FROM public.user_roles WHERE user_id = '{acc[w]['id']}';\n"
        f"INSERT INTO public.user_roles(user_id, role) VALUES ('{acc[w]['id']}', '{r}');\n" for w, r in ROLES.items())
    hec.psql(keys["db_password"], f"""
BEGIN;
{people}
INSERT INTO public.teachers(id, user_id, full_name) VALUES ('{ids['teacher']}', '{acc['teacher']['id']}', 'Rehearsal Teacher');
INSERT INTO public.families(id, primary_user_id, name) VALUES
  ('{ids['family']}', '{acc['family']['id']}', 'Rehearsal Family'), ('{ids['family2']}', NULL, 'Rehearsal Family Two');
INSERT INTO public.students(id, family_id, linked_user_id, full_name) VALUES
  ('{ids['student']}', '{ids['family']}', '{acc['student']['id']}', 'Rehearsal Child'),
  ('{ids['other']}', '{ids['family2']}', NULL, 'Rehearsal Other Child');
INSERT INTO public.classes(id, name, default_teacher_id, session_rate_vnd) VALUES ('{ids['class']}', 'Rehearsal {run_id}', '{ids['teacher']}', 100000);
INSERT INTO public.enrollments(student_id, class_id, start_date) VALUES
  ('{ids['student']}', '{ids['class']}', CURRENT_DATE - 7), ('{ids['other']}', '{ids['class']}', CURRENT_DATE - 7);
INSERT INTO public.sessions(id, class_id, date, start_time, end_time, teacher_id) VALUES
  ('{ids['session']}', '{ids['class']}', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, '00:00:01', '23:59:59', '{ids['teacher']}');
DELETE FROM public.invoices WHERE student_id = '{ids['student']}';
INSERT INTO public.invoices(id, student_id, month, base_amount, total_amount) VALUES
  ('{ids['invoice']}', '{ids['student']}', to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM'), 100000, 100000);
COMMIT;""", user="postgres")
    consent = "the rehearsal: a made-up child"
    hec.psql(keys["db_password"], f"""
BEGIN;
SELECT set_config('request.jwt.claims', '{{"sub":"{acc['admin']['id']}","role":"authenticated"}}', true);
SET LOCAL ROLE authenticated;
SELECT public.recorder_record_child_consent('{ids['student']}', 'granted', '{consent}');
SELECT public.recorder_record_child_consent('{ids['other']}', 'granted', '{consent}');
SELECT public.recorder_set_class_recording('{ids['class']}', true,
  (SELECT consent_wording_version FROM public.recorder_settings WHERE id = 1), '{consent}');
COMMIT;""", user="postgres")
    cal = hec.psql(
        keys["db_password"],
        f"INSERT INTO public.calendar_feeds(token, kind, class_id) VALUES ('{secrets.token_hex(16)}', 'class', '{ids['class']}') RETURNING token;",
        user="postgres",
    ).strip()
    total = int(hec.psql(keys["db_password"], f"SELECT total_amount FROM public.invoices WHERE id = '{ids['invoice']}';").strip())
    out = {
        "supabaseBaseUrl": ALLOWED_REHEARSAL_URL,
        "calendarBaseUrl": ALLOWED_REHEARSAL_URL,
        "anonKey": keys["anon_key"],
        "accounts": {w: {"email": a["email"], "password": a["password"]} for w, a in acc.items()},
        "fixtures": {
            "classId": ids["class"],
            "sessionId": ids["session"],
            "studentId": ids["student"],
            "otherStudentId": ids["other"],
            "invoiceId": ids["invoice"],
            "expectedInvoiceTotalVnd": total,
            "calendarToken": cal,
        },
    }
    if with_load:
        out["loadPool"] = provision_load_pool(
            keys,
            run_id,
            acc["admin"]["id"],
            {
                "classId": ids["class"],
                "sessionId": ids["session"],
                "teacherRowId": ids["teacher"],
                "familyRowId": ids["family"],
                "teacher_entry": {
                    "email": acc["teacher"]["email"],
                    "password": acc["teacher"]["password"],
                    "classId": ids["class"],
                    "sessionId": ids["session"],
                    "studentId": ids["student"],
                },
                "family_entry": {
                    "email": acc["family"]["email"],
                    "password": acc["family"]["password"],
                    "studentId": ids["student"],
                    "calendarToken": cal,
                },
                "student_entry": {
                    "email": acc["student"]["email"],
                    "password": acc["student"]["password"],
                    "studentId": ids["student"],
                    "classId": ids["class"],
                },
            },
        )
    json.dump(out, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
