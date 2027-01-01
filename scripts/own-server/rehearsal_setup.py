#!/usr/bin/env python3
"""Made-up people, a class, a lesson today and one bill on OUR OWN server, for rehearsal-walk.mjs (root).

    rehearsal_setup.py BASE_URL > rehearsal-config.json             BASE_URL: the preview's address, ending in /sb
    rehearsal_setup.py --load BASE_URL > rehearsal-config.json      also adds 30 children, 4 teachers, 4 parents & 2 recording lessons for rehearsal-load.mjs

The accounts have random passwords and exist only in this copy of the database. The switch to the live app restores a
fresh copy first, which removes them. Refuses while messages to families are on.
"""
from __future__ import annotations

import json
import secrets
import sys
import urllib.request
import uuid

import setup_hec_supabase as hec

ROLES = {"admin": "admin", "teacher": "teacher", "family": "family", "student": "student"}


def make_account(keys: dict, who: str, run_id: str) -> dict:
    email, password = f"{who}-{run_id}@rehearsal.hec.test", secrets.token_urlsafe(24)
    req = urllib.request.Request(
        "http://127.0.0.1:8000/auth/v1/admin/users", method="POST",
        data=json.dumps({"email": email, "password": password, "email_confirm": True}).encode(),
        headers={"apikey": keys["service_role_key"], "Authorization": f"Bearer {keys['service_role_key']}", "Content-Type": "application/json"})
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
            f"('{sess_id}', '{cls_id}', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, '00:05', '23:55', '{t_row_id}');"
        )
        consent_lines.append(
            f"SELECT public.recorder_set_class_recording('{cls_id}', true, "
            f"(SELECT consent_wording_version FROM public.recorder_settings WHERE id = 1), '{consent_note}');"
        )
        classes.append({"classId": cls_id, "sessionId": sess_id, "teacherRowId": t_row_id})
        teachers.append({
            "email": acc["email"],
            "password": acc["password"],
            "classId": cls_id,
            "sessionId": sess_id,
            "studentId": "",  # populated once first student in this class is created below
        })

    # 3 more families (total 4 families)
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
            "studentId": "",  # populated below
            "calendarToken": cal_tok,
        })

    # 29 more children (total 30 children distributed across the 4 classes and 4 families)
    for s_idx in range(1, 30):
        acc = make_account(keys, f"load-student-{s_idx:02d}", run_id)
        stu_id = str(uuid.uuid4())
        inv_id = str(uuid.uuid4())
        c_slot = s_idx % len(classes)
        f_slot = s_idx % len(family_ids)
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
    if len(args) != 1 or not args[0].endswith("/sb"):
        return None
    return with_load, args[0]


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
  ('{ids['session']}', '{ids['class']}', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, '00:05', '23:55', '{ids['teacher']}');
DELETE FROM public.invoices WHERE student_id = '{ids['student']}';
INSERT INTO public.invoices(id, student_id, month, base_amount, total_amount) VALUES
  ('{ids['invoice']}', '{ids['student']}', to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM'), 100000, 100000);  -- one lesson, as the app counts it once the register is marked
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
    cal = hec.psql(keys["db_password"],
                   f"INSERT INTO public.calendar_feeds(token, kind, class_id) VALUES ('{secrets.token_hex(16)}', 'class', '{ids['class']}') RETURNING token;",
                   user="postgres").strip()
    total = int(hec.psql(keys["db_password"], f"SELECT total_amount FROM public.invoices WHERE id = '{ids['invoice']}';").strip())
    out = {
        "supabaseBaseUrl": base_url, "calendarBaseUrl": base_url[:-3], "anonKey": keys["anon_key"],
        "accounts": {w: {"email": a["email"], "password": a["password"]} for w, a in acc.items()},
        "fixtures": {"classId": ids["class"], "sessionId": ids["session"], "studentId": ids["student"],
                     "otherStudentId": ids["other"], "invoiceId": ids["invoice"], "expectedInvoiceTotalVnd": total,
                     "calendarToken": cal},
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
