"""The two text jobs that make the nightly copy restore anywhere (standby/portable.py), 12 Dec 2026.

The first real nightly restore test (the night of 11 to 12 Dec 2026) stopped at

    psql:/restore/schema.sql:8848: ERROR:  unrecognized parameter "pg_attver"

and, restored again without stopping, came back with 489 access rules where the live database has 566: the 77 rules on
stored files and the trigger that sets up a new sign-in account were in no file of the backup. Here, without a
database: which lines are taken out of a dump (and which must stay), and how pg_dump's output of the auth and storage
schemas is split into Supabase's own part and the app's part.

REAL below is pg_dump 17.6 output of the local stand-in database (invented data, PostgreSQL 17.12), cut on 12 Dec 2026
and not changed: seventeen entries of dump/authstorage.sh's two dumps. What that database does not have but pg_dump
writes the same way (a comment on a rule, a switched-off trigger, odd names) is built by entry() and called MADE.
"""
from __future__ import annotations

import os
import re
import sys
from collections import Counter
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "standby"))
import portable  # noqa: E402

REAL = r"""--
-- PostgreSQL database dump
--

-- \restrict IygfQ8nCB8hy5RTIpGZhWs2obo6QQGcswsSJoVhRIqnc62LfJCCxqek7bcrhpdw

-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: auth; Type: SCHEMA; Schema: -; Owner: supabase_admin
--

CREATE SCHEMA "auth";


ALTER SCHEMA "auth" OWNER TO "supabase_admin";

--
-- Name: uid(); Type: FUNCTION; Schema: auth; Owner: supabase_auth_admin
--

CREATE FUNCTION "auth"."uid"() RETURNS "uuid"
    LANGUAGE "sql" STABLE
    AS $$
  select 
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;


ALTER FUNCTION "auth"."uid"() OWNER TO "supabase_auth_admin";

--
-- Name: FUNCTION "uid"(); Type: COMMENT; Schema: auth; Owner: supabase_auth_admin
--

COMMENT ON FUNCTION "auth"."uid"() IS 'Deprecated. Use auth.jwt() -> ''sub'' instead.';


--
-- Name: schema_migrations; Type: TABLE; Schema: auth; Owner: supabase_auth_admin
--

CREATE TABLE "auth"."schema_migrations" (
    "version" character varying(255) NOT NULL
);
ALTER TABLE ONLY "auth"."schema_migrations" ALTER COLUMN "version" SET (pg_attver=22778576);


ALTER TABLE "auth"."schema_migrations" OWNER TO "supabase_auth_admin";

--
-- Name: TABLE "schema_migrations"; Type: COMMENT; Schema: auth; Owner: supabase_auth_admin
--

COMMENT ON TABLE "auth"."schema_migrations" IS 'Auth: Manages updates to the auth system.';


--
-- Name: migrations; Type: TABLE; Schema: storage; Owner: supabase_storage_admin
--

CREATE TABLE "storage"."migrations" (
    "id" integer NOT NULL,
    "name" character varying(100) NOT NULL,
    "hash" character varying(40) NOT NULL,
    "executed_at" timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE ONLY "storage"."migrations" ALTER COLUMN "id" SET (pg_attver=25937600);
ALTER TABLE ONLY "storage"."migrations" ALTER COLUMN "name" SET (pg_attver=25937600);
ALTER TABLE ONLY "storage"."migrations" ALTER COLUMN "hash" SET (pg_attver=25937600);
ALTER TABLE ONLY "storage"."migrations" ALTER COLUMN "executed_at" SET (pg_attver=25937600);


ALTER TABLE "storage"."migrations" OWNER TO "supabase_storage_admin";

--
-- Name: users on_auth_user_created; Type: TRIGGER; Schema: auth; Owner: supabase_auth_admin
--

CREATE TRIGGER "on_auth_user_created" AFTER INSERT ON "auth"."users" FOR EACH ROW EXECUTE FUNCTION "public"."handle_new_user"();


--
-- Name: buckets enforce_bucket_name_length_trigger; Type: TRIGGER; Schema: storage; Owner: supabase_storage_admin
--

CREATE TRIGGER "enforce_bucket_name_length_trigger" BEFORE INSERT OR UPDATE OF "name" ON "storage"."buckets" FOR EACH ROW EXECUTE FUNCTION "storage"."enforce_bucket_name_length"();


--
-- Name: objects update_objects_updated_at; Type: TRIGGER; Schema: storage; Owner: supabase_storage_admin
--

CREATE TRIGGER "update_objects_updated_at" BEFORE UPDATE ON "storage"."objects" FOR EACH ROW EXECUTE FUNCTION "storage"."update_updated_at_column"();


--
-- Name: objects; Type: ROW SECURITY; Schema: storage; Owner: supabase_storage_admin
--

ALTER TABLE "storage"."objects" ENABLE ROW LEVEL SECURITY;

--
-- Name: objects Admins can delete QR codes; Type: POLICY; Schema: storage; Owner: supabase_storage_admin
--

CREATE POLICY "Admins can delete QR codes" ON "storage"."objects" FOR DELETE USING ((("bucket_id" = 'qr-codes'::"text") AND "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));


--
-- Name: objects Teaching assistants upload homework files; Type: POLICY; Schema: storage; Owner: supabase_storage_admin
--

CREATE POLICY "Teaching assistants upload homework files" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'homework'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."teaching_assistants" "ta"
  WHERE (("ta"."user_id" = "auth"."uid"()) AND "ta"."is_active"))) AND (EXISTS ( SELECT 1
   FROM "public"."homeworks" "h"
  WHERE ((("h"."id")::"text" = ANY (ARRAY[("storage"."foldername"("objects"."name"))[1], ("storage"."foldername"("objects"."name"))[2]])) AND "public"."is_teacher_of_class"("auth"."uid"(), "h"."class_id"))))));


--
-- Name: objects lark_raw_insert; Type: POLICY; Schema: storage; Owner: supabase_storage_admin
--

CREATE POLICY "lark_raw_insert" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'lark-raw'::"text") AND "public"."lark_raw_can"("name", 'write'::"text")));


--
-- Name: TABLE "schema_migrations"; Type: ACL; Schema: auth; Owner: supabase_auth_admin
--

GRANT SELECT ON TABLE "auth"."schema_migrations" TO "postgres" WITH GRANT OPTION;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: storage; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "storage" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "storage" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "storage" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "storage" GRANT ALL ON TABLES TO "service_role";


--
-- PostgreSQL database dump complete
--

-- \unrestrict IygfQ8nCB8hy5RTIpGZhWs2obo6QQGcswsSJoVhRIqnc62LfJCCxqek7bcrhpdw

--
-- PostgreSQL database dump
--

-- \restrict 8O4M2ecVsWJsEgjfqFpHtKrRj2oG1WubkrtaE6LXaayXBBXdENFkIhYpy82C9bH

-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: schema_migrations; Type: TABLE DATA; Schema: auth; Owner: supabase_auth_admin
--

INSERT INTO "auth"."schema_migrations" ("version") VALUES ('20171026211738');
INSERT INTO "auth"."schema_migrations" ("version") VALUES ('20171026211808');
INSERT INTO "auth"."schema_migrations" ("version") VALUES ('20171026211834');


--
-- Data for Name: migrations; Type: TABLE DATA; Schema: storage; Owner: supabase_storage_admin
--

INSERT INTO "storage"."migrations" ("id", "name", "hash", "executed_at") VALUES (0, 'create-migrations-table', 'e18db593bcde2aca2a408c4d1100f6abba2195df', '2026-12-11 20:50:27.683336');
INSERT INTO "storage"."migrations" ("id", "name", "hash", "executed_at") VALUES (1, 'initialmigration', '6ab16121fbaa08bbd11b712d05f358f9b555d777', '2026-12-11 20:50:27.688164');


--
-- PostgreSQL database dump complete
--

-- \unrestrict 8O4M2ecVsWJsEgjfqFpHtKrRj2oG1WubkrtaE6LXaayXBBXdENFkIhYpy82C9bH

"""

# The line the first restore test stopped at looked like these (schema.sql of the stand-in, 12 Dec 2026).
REAL_ATTVER_LINES = [
    b'ALTER TABLE ONLY "public"."arcade_assignments" ALTER COLUMN "id" SET (pg_attver=45097840);\n',
    b'ALTER TABLE ONLY "public"."arcade_assignments" ALTER COLUMN "class_id" SET (pg_attver=45097840);\n',
    b'ALTER TABLE ONLY "auth"."schema_migrations" ALTER COLUMN "version" SET (pg_attver=22778576);\n',
    b'ALTER TABLE ONLY "storage"."migrations" ALTER COLUMN "executed_at" SET (pg_attver=25937600);\n',
]


def entry(name: str, kind: str, schema: str, owner: str, body: str) -> str:
    """One entry as pg_dump writes it: its heading, a blank line, the statement, two blank lines."""
    return f"--\n-- Name: {name}; Type: {kind}; Schema: {schema}; Owner: {owner}\n--\n\n{body}\n\n\n"


def sql_lines(text: str) -> list[str]:
    """The lines that do something: no blank lines, no comment lines."""
    return [line for line in text.splitlines() if line.strip() and not line.startswith("--")]


# ------------------------------------------------------------------------------------------ the pg_attver lines

@pytest.mark.parametrize("line", REAL_ATTVER_LINES)
def test_the_line_that_stopped_the_first_restore_test_goes(line):
    assert portable.clean_attver_line(line) is None


def test_a_foreign_table_and_the_other_spellings_go_too():
    for line in (
        b'ALTER FOREIGN TABLE ONLY "public"."remote_rows" ALTER COLUMN "id" SET (pg_attver=5);\n',
        b'ALTER TABLE "public"."t" ALTER COLUMN "c" SET (pg_attver=7);\n',           # without ONLY
        b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET ("pg_attver"=7);\n',    # quoted
        b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (pg_attver = 7);\n',    # spaced
        b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (pg_attver=7);',        # the file's last line, no newline
        b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (pg_attver=7);\r\n',
    ):
        assert portable.clean_attver_line(line) is None, line


def test_other_options_on_the_same_column_stay_in_their_order():
    head = b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET ('
    for options, kept in (
        (b"n_distinct=5, pg_attver=7", b"n_distinct=5"),
        (b"pg_attver=7, n_distinct=5", b"n_distinct=5"),
        (b"n_distinct=5, pg_attver=7, n_distinct_inherited=-0.5", b"n_distinct=5, n_distinct_inherited=-0.5"),
        (b"n_distinct_inherited=-0.5, pg_attver=7, n_distinct=5", b"n_distinct_inherited=-0.5, n_distinct=5"),
        (b"n_distinct=5,pg_attver=7", b"n_distinct=5"),
    ):
        assert portable.clean_attver_line(head + options + b");\n") == head + kept + b");\n", options


def test_names_that_look_like_the_statement_itself():
    """Quoted names may hold spaces, commas, parentheses and the statement's own words: the option is still found
    at the end of the line, and only there."""
    gone = (
        b'ALTER TABLE ONLY "public"."odd SET (name" ALTER COLUMN "a, b (c)" SET (pg_attver=1);\n',
        b'ALTER TABLE ONLY "public"."has ALTER COLUMN inside" ALTER COLUMN "x ALTER COLUMN y SET (z" SET (pg_attver=1);\n',
        b'ALTER TABLE ONLY "odd ""schema"""."t.with.dots" ALTER COLUMN "pg_attver=3" SET (pg_attver=1);\n',
    )
    for line in gone:
        assert portable.clean_attver_line(line) is None, line
    kept = b'ALTER TABLE ONLY "public"."odd SET (name" ALTER COLUMN "a, b (c)" SET (n_distinct=2, pg_attver=1);\n'
    assert portable.clean_attver_line(kept) == \
        b'ALTER TABLE ONLY "public"."odd SET (name" ALTER COLUMN "a, b (c)" SET (n_distinct=2);\n'


@pytest.mark.parametrize("line", ids=[
    "inside a function", "a comment", "a row of data", "a table's own options", "another setting", "an index",
    "another option of that name", "a column of that name", "the words in a name", "no option at all",
], argvalues=[
    b'    ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (pg_attver=7);\n',
    b'-- ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (pg_attver=7);\n',
    b'17\tALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (pg_attver=7);\t2026-12-12\n',
    b'CREATE TABLE "public"."t" ("pg_attver" integer) WITH (fillfactor=90, pg_attver=3);\n',
    b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET STATISTICS 100; -- pg_attver\n',
    b'ALTER INDEX "public"."i" ALTER COLUMN 1 SET (pg_attver=7);\n',
    b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (pg_attver_more=7, xpg_attver=2);\n',
    b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "pg_attver" SET (n_distinct=3);\n',
    b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "weird SET (pg_attver=9" SET (n_distinct=3);\n',
    b'ALTER TABLE ONLY "public"."students" ALTER COLUMN "id" SET (n_distinct=5);\n',
])
def test_lines_that_only_look_similar_are_left_alone(line):
    assert portable.clean_attver_line(line) == line


def write(path: Path, data: bytes, mode: int = 0o644) -> Path:
    path.write_bytes(data)
    os.chmod(path, mode)
    return path


def test_a_dump_loses_exactly_those_lines(tmp_path):
    before = REAL.encode()
    f = write(tmp_path / "authstorage.sql", before)
    assert portable.strip_attver(f) == 5  # one column of auth.schema_migrations, four of storage.migrations
    after = f.read_bytes()
    assert b"pg_attver" not in after
    assert after.splitlines(keepends=True) == [line for line in before.splitlines(keepends=True) if b"pg_attver" not in line]
    assert b'CREATE TABLE "auth"."schema_migrations" (' in after and b'ALTER TABLE "storage"."migrations" OWNER TO' in after


def test_a_line_that_keeps_its_other_options_counts_as_changed(tmp_path):
    f = write(tmp_path / "schema.sql", b'CREATE TABLE "public"."t" ("c" integer);\n'
              b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (n_distinct=5, pg_attver=7);\n')
    assert portable.strip_attver(f) == 1
    assert f.read_bytes().endswith(b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "c" SET (n_distinct=5);\n')


@pytest.mark.parametrize("mode", [0o600, 0o640, 0o644])
def test_the_files_mode_is_kept(tmp_path, mode):
    f = write(tmp_path / "schema.sql", b"".join(REAL_ATTVER_LINES), mode)
    assert portable.strip_attver(f) == 4
    assert f.stat().st_mode & 0o777 == mode and f.read_bytes() == b""


def test_running_it_twice_changes_nothing_more(tmp_path):
    f = write(tmp_path / "schema.sql", REAL.encode())
    portable.strip_attver(f)
    once = f.read_bytes()
    assert portable.strip_attver(f) == 0 and f.read_bytes() == once


def test_a_file_without_such_lines_is_byte_identical(tmp_path):
    odd = (b'CREATE TABLE "public"."t" ("c" integer);\r\n'
           b"COMMENT ON TABLE \"public\".\"t\" IS 'caf\xe9 \xff\xfe not UTF-8';\n"
           b"\n\n  indented, then the last line has no newline")
    f = write(tmp_path / "schema.sql", odd, 0o600)
    assert portable.strip_attver(f) == 0 and f.read_bytes() == odd
    assert sorted(p.name for p in tmp_path.iterdir()) == ["schema.sql"], "no temporary file is left beside it"


def test_a_file_that_is_not_there_raises_and_leaves_nothing_behind(tmp_path):
    with pytest.raises(OSError):
        portable.strip_attver(tmp_path / "schema.sql")
    assert list(tmp_path.iterdir()) == []


@pytest.mark.xfail(strict=True, reason="shows a bug in portable.py: strip_attver counts a line that clean_attver_line "
                   "gave back unchanged (it compares with `is`, and a line that only mentions pg_attver in a name "
                   "comes back as an equal copy)")
def test_shows_a_bug_in_portable_py_an_unchanged_line_is_counted_as_changed(tmp_path):
    f = write(tmp_path / "schema.sql", b'ALTER TABLE ONLY "public"."t" ALTER COLUMN "pg_attver" SET (n_distinct=3);\n')
    assert portable.strip_attver(f) == 0


# ------------------------------------------------------------------------------------------ auth and storage, split

def test_the_real_excerpt_has_the_shape_these_tests_count_on():
    kinds = Counter(m.group("type") for m in portable._HEAD.finditer(REAL))
    assert kinds == {"SCHEMA": 1, "FUNCTION": 1, "COMMENT": 2, "TABLE": 2, "TRIGGER": 3, "ROW SECURITY": 1, "POLICY": 3,
                     "ACL": 1, "DEFAULT ACL": 1, "TABLE DATA": 2}
    assert REAL.count("-- PostgreSQL database dump\n") == 2, "the definitions, then the two migration tables' rows"


def test_every_rule_and_the_apps_trigger_move_and_supabases_own_stay():
    base, changes, n = portable.split_authstorage(REAL)
    assert n == {"policies": 3, "triggers": 1, "entries": 17}
    # the 12 Dec gap: these were in no file of the backup
    for name in ("Admins can delete QR codes", "Teaching assistants upload homework files", "lark_raw_insert"):
        assert f'\nDROP POLICY IF EXISTS "{name}" ON "storage"."objects";\nCREATE POLICY "{name}" ON "storage"."objects" ' in changes
    assert ('\nDROP TRIGGER IF EXISTS "on_auth_user_created" ON "auth"."users";\n'
            'CREATE TRIGGER "on_auth_user_created" AFTER INSERT ON "auth"."users" FOR EACH ROW '
            'EXECUTE FUNCTION "public"."handle_new_user"();\n') in changes
    assert "CREATE POLICY" not in base and "on_auth_user_created" not in base
    # a rule written over several lines arrives whole
    assert ('WITH CHECK ((("bucket_id" = \'homework\'::"text") AND (EXISTS ( SELECT 1\n'
            '   FROM "public"."teaching_assistants" "ta"\n') in changes
    assert '"public"."is_teacher_of_class"("auth"."uid"(), "h"."class_id"))))));\n' in changes
    # Supabase's own: its triggers (their functions live in storage), row security switched on, tables, grants
    for own in ('CREATE TRIGGER "enforce_bucket_name_length_trigger" BEFORE INSERT OR UPDATE OF "name" ON "storage"."buckets"',
                'CREATE TRIGGER "update_objects_updated_at" BEFORE UPDATE ON "storage"."objects"',
                'ALTER TABLE "storage"."objects" ENABLE ROW LEVEL SECURITY;',
                'CREATE TABLE "auth"."schema_migrations" (', 'CREATE FUNCTION "auth"."uid"() RETURNS "uuid"',
                'GRANT SELECT ON TABLE "auth"."schema_migrations" TO "postgres" WITH GRANT OPTION;',
                'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "storage" GRANT ALL ON TABLES TO "service_role";'):
        assert own in base and own not in changes, own
    assert "DROP TRIGGER IF EXISTS \"update_objects_updated_at\"" not in changes


def test_nothing_is_lost_and_nothing_is_doubled():
    """Every line of the dump that does something lands in exactly one of the two files, as often as it was there."""
    base, changes, _ = portable.split_authstorage(REAL)
    added = [line for line in sql_lines(changes) if line.startswith(("DROP POLICY IF EXISTS ", "DROP TRIGGER IF EXISTS "))]
    assert len(added) == 4
    moved = Counter(sql_lines(changes)) - Counter(added) - Counter(["SET check_function_bodies = false;"])
    assert Counter(sql_lines(base)) + moved == Counter(sql_lines(REAL))
    assert not (Counter(sql_lines(base)) & moved), "no statement is in both files"
    # and the part that stays keeps pg_dump's order, headings included
    kept = [m.group(0) for m in portable._HEAD.finditer(base)]
    assert kept == [m.group(0) for m in portable._HEAD.finditer(REAL) if m.group("type") != "POLICY"
                    and "on_auth_user_created" not in m.group("name")]
    assert base.startswith(REAL[:REAL.index("--\n-- Name: auth; Type: SCHEMA")])


def test_the_services_migration_rows_stay_with_supabases_part():
    """The second dump of dump/authstorage.sh: without these rows a sign-in or file service started on the restored
    copy would run every migration again, on tables that already have them."""
    base, changes, _ = portable.split_authstorage(REAL)
    assert "INSERT INTO" not in changes and "Data for Name" not in changes
    rows = [line for line in base.splitlines() if line.startswith("INSERT INTO ")]
    assert rows == [line for line in REAL.splitlines() if line.startswith("INSERT INTO ")] and len(rows) == 5
    assert base.index("-- Data for Name: schema_migrations; Type: TABLE DATA; Schema: auth") \
        < base.index("-- Data for Name: migrations; Type: TABLE DATA; Schema: storage")
    assert base.index('CREATE TABLE "storage"."migrations" (') < base.index('INSERT INTO "storage"."migrations" ')
    # the second dump's own opening lines stay in front of its rows
    assert base.count("-- PostgreSQL database dump\n") == 2 and base.count("SET row_security = off;") == 2


def test_the_changes_file_says_what_it_is_and_can_be_applied_twice():
    _, changes, n = portable.split_authstorage(REAL)
    assert changes.startswith(portable.CHANGES_HEAD) and portable.CHANGES_HEAD.rstrip().endswith("SET check_function_bodies = false;")
    assert "AFTER schema.sql and data.sql" in portable.CHANGES_HEAD
    lines = sql_lines(changes)
    for i, line in enumerate(lines):
        if line.startswith("CREATE POLICY "):
            what = re.match(r'CREATE POLICY (".+?") ON ("storage"\."objects")', line)
            assert lines[i - 1] == f"DROP POLICY IF EXISTS {what.group(1)} ON {what.group(2)};", line
        if line.startswith("CREATE TRIGGER "):
            assert lines[i - 1] == 'DROP TRIGGER IF EXISTS "on_auth_user_created" ON "auth"."users";'
    assert sum(line.startswith("CREATE ") for line in lines) == n["policies"] + n["triggers"]
    assert "\\restrict" not in changes and "PostgreSQL database dump" not in changes


MADE = (
    "--\n-- PostgreSQL database dump\n--\n\nSET row_security = off;\n\n"
    + entry("odd.table", "TABLE", "auth", "supabase_auth_admin", 'CREATE TABLE "auth"."odd.table" (\n    "id" "uuid"\n);')
    # the app's trigger, with a comment on it
    + entry("users on_auth_user_created", "TRIGGER", "auth", "supabase_auth_admin",
            'CREATE TRIGGER "on_auth_user_created" AFTER INSERT ON "auth"."users" FOR EACH ROW EXECUTE FUNCTION "public"."handle_new_user"();')
    + entry('TRIGGER "on_auth_user_created" ON "users"', "COMMENT", "auth", "supabase_auth_admin",
            'COMMENT ON TRIGGER "on_auth_user_created" ON "auth"."users" IS \'Every new sign-in account gets its profile; and its role\';')
    # Supabase's trigger, with a comment on it
    + entry("objects update_objects_updated_at", "TRIGGER", "storage", "supabase_storage_admin",
            'CREATE TRIGGER "update_objects_updated_at" BEFORE UPDATE ON "storage"."objects" FOR EACH ROW EXECUTE FUNCTION "storage"."update_updated_at_column"();')
    + entry('TRIGGER "update_objects_updated_at" ON "objects"', "COMMENT", "storage", "supabase_storage_admin",
            'COMMENT ON TRIGGER "update_objects_updated_at" ON "storage"."objects" IS \'Supabase\'\'s own\';')
    # a switched-off trigger of the app with an odd name: pg_dump writes the switch in the same entry
    + entry('odd.table app "guard" v1.2', "TRIGGER", "auth", "supabase_auth_admin",
            'CREATE TRIGGER "app ""guard"" v1.2" BEFORE UPDATE OF "id" ON "auth"."odd.table" FOR EACH ROW '
            'WHEN (("old"."id" IS DISTINCT FROM "new"."id")) EXECUTE FUNCTION "public"."guard"(\'x\');\n\n'
            'ALTER TABLE "auth"."odd.table" DISABLE TRIGGER "app ""guard"" v1.2";')
    # judged by the function it runs: this one runs the app's although its condition names one of Supabase's ...
    + entry("objects tricky", "TRIGGER", "storage", "supabase_storage_admin",
            'CREATE TRIGGER "tricky" BEFORE INSERT ON "storage"."objects" FOR EACH ROW '
            'WHEN (("storage"."filename"("new"."name") IS NOT NULL)) EXECUTE FUNCTION "public"."tricky"();')
    # ... and this one runs Supabase's although its condition names one of the app's
    + entry("users platform_check", "TRIGGER", "auth", "supabase_auth_admin",
            'CREATE CONSTRAINT TRIGGER "platform_check" AFTER INSERT ON "auth"."users" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW '
            'WHEN ("public"."has_role"("new"."id", \'admin\'::"public"."app_role")) EXECUTE FUNCTION "auth"."check_user"();')
    + entry("objects", "ROW SECURITY", "storage", "supabase_storage_admin", 'ALTER TABLE "storage"."objects" ENABLE ROW LEVEL SECURITY;')
    + entry('objects Teacher\'s "own" files v1.2', "POLICY", "storage", "supabase_storage_admin",
            'CREATE POLICY "Teacher\'s ""own"" files v1.2" ON "storage"."objects" FOR SELECT TO "authenticated" '
            'USING (("bucket_id" = \'a;b -- c\'::"text"));')
    + entry('POLICY "Teacher\'s ""own"" files v1.2" ON "objects"', "COMMENT", "storage", "supabase_storage_admin",
            'COMMENT ON POLICY "Teacher\'s ""own"" files v1.2" ON "storage"."objects" IS \'Why it is here; kept\';')
    + entry("odd.table p", "POLICY", "auth", "supabase_auth_admin",
            'CREATE POLICY "p" ON "auth"."odd.table" AS RESTRICTIVE USING (true);')
    + entry('TABLE "odd.table"', "ACL", "auth", "supabase_auth_admin", 'GRANT ALL ON TABLE "auth"."odd.table" TO "postgres";')
    + "--\n-- PostgreSQL database dump complete\n--\n\n"
)


def test_comments_on_what_moved_move_too_and_come_after_everything_they_describe():
    base, changes, n = portable.split_authstorage(MADE)
    assert n == {"policies": 2, "triggers": 3, "entries": 13}
    lines = sql_lines(changes)
    comments = [i for i, line in enumerate(lines) if line.startswith("COMMENT ON ")]
    creates = [i for i, line in enumerate(lines) if line.startswith(("CREATE ", "ALTER TABLE ", "DROP "))]
    assert len(comments) == 2 and min(comments) > max(creates), "a comment on a rule made later in the file still works"
    assert 'COMMENT ON TRIGGER "on_auth_user_created" ON "auth"."users" IS \'Every new sign-in account gets its profile; and its role\';' in lines
    assert 'COMMENT ON POLICY "Teacher\'s ""own"" files v1.2" ON "storage"."objects" IS \'Why it is here; kept\';' in lines
    # the comment on Supabase's own trigger stays with that trigger
    assert 'COMMENT ON TRIGGER "update_objects_updated_at" ON "storage"."objects"' in base
    assert "update_objects_updated_at" not in changes
    assert Counter(sql_lines(base)) + Counter(line for line in lines if not line.startswith("DROP ")) \
        - Counter(["SET check_function_bodies = false;"]) == Counter(sql_lines(MADE))


def test_names_with_quotes_dots_and_semicolons_are_dropped_and_made_by_their_exact_name():
    _, changes, _ = portable.split_authstorage(MADE)
    assert ('DROP POLICY IF EXISTS "Teacher\'s ""own"" files v1.2" ON "storage"."objects";\n'
            'CREATE POLICY "Teacher\'s ""own"" files v1.2" ON "storage"."objects" FOR SELECT TO "authenticated" '
            'USING (("bucket_id" = \'a;b -- c\'::"text"));\n') in changes
    assert 'DROP POLICY IF EXISTS "p" ON "auth"."odd.table";\nCREATE POLICY "p" ON "auth"."odd.table" AS RESTRICTIVE USING (true);\n' in changes
    # the switched-off trigger: dropped by its exact name, made, and switched off again, in that order
    a = changes.index('DROP TRIGGER IF EXISTS "app ""guard"" v1.2" ON "auth"."odd.table";\n')
    b = changes.index('CREATE TRIGGER "app ""guard"" v1.2" BEFORE UPDATE OF "id" ON "auth"."odd.table" ')
    c = changes.index('ALTER TABLE "auth"."odd.table" DISABLE TRIGGER "app ""guard"" v1.2";')
    assert a < b < c


def test_a_trigger_is_judged_by_the_function_it_runs():
    base, changes, _ = portable.split_authstorage(MADE)
    assert 'DROP TRIGGER IF EXISTS "tricky" ON "storage"."objects";\nCREATE TRIGGER "tricky" ' in changes
    assert 'CREATE CONSTRAINT TRIGGER "platform_check" AFTER INSERT ON "auth"."users"' in base
    assert "platform_check" not in changes and '"tricky"' not in base


def test_text_without_pg_dumps_headings_comes_back_whole():
    for text in ("", "SELECT 1;\n", "-- Name: looks like one; Type: POLICY; Schema: storage; Owner: x\nCREATE POLICY \"p\" ON \"a\".\"b\";\n"):
        assert portable.split_authstorage(text) == (text, portable.CHANGES_HEAD, {"policies": 0, "triggers": 0, "entries": 0})


def test_a_dump_with_nothing_of_the_apps_gives_an_empty_changes_file():
    only_supabase = MADE[:MADE.index("--\n-- Name: users on_auth_user_created")] + "--\n-- PostgreSQL database dump complete\n--\n\n"
    base, changes, n = portable.split_authstorage(only_supabase)
    assert n == {"policies": 0, "triggers": 0, "entries": 1} and base == only_supabase and changes == portable.CHANGES_HEAD


@pytest.mark.xfail(strict=True, reason="shows a bug in portable.py (cannot happen with today's dumps, where grants "
                   "always follow the rules): a rule that is the LAST entry of the first dump takes the dump's closing "
                   "lines and the second dump's opening SET lines with it into authstorage_changes.sql")
def test_shows_a_bug_in_portable_py_a_rule_at_the_very_end_of_a_dump_takes_the_next_dumps_opening_lines_with_it():
    first = ("--\n-- PostgreSQL database dump\n--\n\nSET row_security = off;\n\n"
             + entry("objects only", "POLICY", "storage", "supabase_storage_admin", 'CREATE POLICY "only" ON "storage"."objects" USING (true);')
             + "--\n-- PostgreSQL database dump complete\n--\n\n")
    second = ("--\n-- PostgreSQL database dump\n--\n\nSET statement_timeout = 0;\nSET row_security = off;\n\n"
              "--\n-- Data for Name: schema_migrations; Type: TABLE DATA; Schema: auth; Owner: supabase_auth_admin\n--\n\n"
              "INSERT INTO \"auth\".\"schema_migrations\" (\"version\") VALUES ('20171026211738');\n\n\n"
              "--\n-- PostgreSQL database dump complete\n--\n\n")
    base, changes, _ = portable.split_authstorage(first + second)
    assert sql_lines(changes) == ["SET check_function_bodies = false;", 'DROP POLICY IF EXISTS "only" ON "storage"."objects";',
                                  'CREATE POLICY "only" ON "storage"."objects" USING (true);']
    assert "SET statement_timeout = 0;" in base


def test_render_default_acl_sql_captures_roles_schemas_pg17_maintain_and_grant_options():
    acl_rows = [
        ("postgres", "public", "r", "anon", "SELECT", False, "postgres"),
        ("postgres", "public", "r", "service_role", "MAINTAIN", False, "postgres"),
        ("supabase_admin", "cron", "f", "postgres", "EXECUTE", True, "supabase_admin"),
        ("supabase_auth_admin", "auth", "S", "dashboard_user", "USAGE", False, "supabase_auth_admin"),
        ("postgres", None, "T", "", "USAGE", False, "postgres"),
    ]
    schema_rows = [
        ("realtime", "anon", "USAGE", False),
        ("realtime", "authenticated", "USAGE", False),
        ("graphql_public", "", "USAGE", False),
    ]
    sql = portable.render_default_acl_sql(acl_rows, schema_rows)
    assert 'GRANT USAGE ON SCHEMA "realtime" TO "anon";' in sql
    assert 'GRANT USAGE ON SCHEMA "graphql_public" TO PUBLIC;' in sql
    assert 'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN ON TABLES TO "service_role";' in sql
    assert 'ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_admin" IN SCHEMA "cron" GRANT EXECUTE ON FUNCTIONS TO "postgres" WITH GRANT OPTION;' in sql
    assert 'SET LOCAL ROLE "supabase_auth_admin";\n    ALTER DEFAULT PRIVILEGES FOR ROLE "supabase_auth_admin" IN SCHEMA "auth" GRANT USAGE ON SEQUENCES TO "dashboard_user";\n    RESET ROLE;' in sql
    assert 'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" GRANT USAGE ON TYPES TO PUBLIC;' in sql

    with pytest.raises(ValueError):
        portable.render_default_acl_sql([("postgres", "public", "r", "anon", "DROP; --", False, "postgres")])

