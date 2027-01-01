#!/usr/bin/env python3
"""Made-up people, a class, a lesson today and one bill on OUR OWN server, for rehearsal-walk.mjs (root).

    rehearsal_setup.py BASE_URL > rehearsal-config.json      BASE_URL: the preview's address, ending in /sb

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


def main() -> int:
    if len(sys.argv) != 2 or not sys.argv[1].endswith("/sb"):
        print(__doc__, file=sys.stderr)
        return 2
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
    json.dump({
        "supabaseBaseUrl": sys.argv[1], "calendarBaseUrl": sys.argv[1][:-3], "anonKey": keys["anon_key"],
        "accounts": {w: {"email": a["email"], "password": a["password"]} for w, a in acc.items()},
        "fixtures": {"classId": ids["class"], "sessionId": ids["session"], "studentId": ids["student"],
                     "otherStudentId": ids["other"], "invoiceId": ids["invoice"], "expectedInvoiceTotalVnd": total,
                     "calendarToken": cal},
    }, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
