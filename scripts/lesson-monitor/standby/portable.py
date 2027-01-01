"""Text work on the nightly dump so the copy restores anywhere, not only inside Supabase (12 Dec 2026).

Both jobs were found by the first real nightly restore test (11 -> 12 Dec 2026):

  1. strip_attver: the November 2026 PostgreSQL security release (CVE-2026-6460, "attribute versioning", in 17.12)
     stores a version number in every column's options, and pg_dump writes it out as
     `ALTER TABLE ... ALTER COLUMN ... SET (pg_attver=N);`. A server with the fix ignores that statement; a server
     without it refuses it ("unrecognized parameter"), so the documented one-transaction restore stopped at the first
     such line. The number means nothing outside the server it came from, so the lines are taken out of the copy.

  2. split_authstorage: Supabase's own export (`supabase db dump`) leaves out everything inside the `auth` and
     `storage` schemas, because a new Supabase project already has them. That includes what THIS app added there: the
     access rules on stored files (who may open which photo or homework) and the trigger that sets up a new sign-in
     account. The backup therefore restored with none of them. pg_dump of those two schemas is split here into
       - the baseline: Supabase's own tables, functions and triggers there (needed only when rebuilding OUTSIDE
         Supabase, where nothing provides them), and
       - the changes: the app's rules and triggers (needed everywhere), written so they can be applied twice.

Pure text in, text out: no database, no network. Tested by tests/test_portable.py.
"""
from __future__ import annotations

import os
import re
import tempfile
from pathlib import Path

# ALTER TABLE ONLY "public"."students" ALTER COLUMN "id" SET (pg_attver=18410912);
_ATTVER_LINE = re.compile(
    rb'^(ALTER (?:FOREIGN TABLE|MATERIALIZED VIEW|TABLE|VIEW)(?: ONLY)? .+ ALTER COLUMN .+ SET \()(.*)(\);\s*)$')
_ATTVER_ITEM = re.compile(rb'^"?pg_attver"?\s*=')


def clean_attver_line(line: bytes) -> bytes | None:
    """The line without its pg_attver option; None when nothing is left of the statement. Other lines come back
    untouched."""
    if b"pg_attver" not in line or not line.startswith(b"ALTER "):
        return line
    m = _ATTVER_LINE.match(line)
    if not m:
        return line
    kept = [o for o in (x.strip() for x in m.group(2).split(b",")) if o and not _ATTVER_ITEM.match(o)]
    if not kept:
        return None
    return m.group(1) + b", ".join(kept) + m.group(3)


def strip_attver(path: Path) -> int:
    """Rewrite a schema dump in place without the pg_attver lines. Returns how many statements changed or went."""
    changed = 0
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".attver.")
    try:
        with os.fdopen(fd, "wb") as out, open(path, "rb") as src:
            for line in src:
                new = clean_attver_line(line)
                if new is None:
                    changed += 1
                    continue
                if new is not line:
                    changed += 1
                out.write(new)
        os.chmod(tmp, path.stat().st_mode & 0o777)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise
    return changed


# pg_dump's own heading above every object:
#   --
#   -- Name: objects Admins can delete QR codes; Type: POLICY; Schema: storage; Owner: supabase_storage_admin
#   --
_HEAD = re.compile(r"^--\n-- (?:Data for )?Name: (?P<name>.*); Type: (?P<type>[A-Z ]+); Schema: (?P<schema>[^;\n]*); "
                   r"Owner: (?P<owner>[^\n]*)\n--\n", re.M)
_POLICY = re.compile(r'^CREATE POLICY ("(?:[^"]|"")+") ON ("(?:[^"]|"")+"\."(?:[^"]|"")+")', re.M)
_TRIGGER = re.compile(r'^CREATE (?:CONSTRAINT )?TRIGGER ("(?:[^"]|"")+") .*? ON ("(?:[^"]|"")+"\."(?:[^"]|"")+") '
                      r'.*?EXECUTE (?:FUNCTION|PROCEDURE) "((?:[^"]|"")+)"\.', re.M | re.S)
PLATFORM_SCHEMAS = ("auth", "storage")

CHANGES_HEAD = (
    "-- What this app added inside Supabase's own sign-in (auth) and file (storage) schemas: the access rules on\n"
    "-- stored files and the triggers that call the app's functions. `supabase db dump` leaves these out.\n"
    "-- Restore: AFTER schema.sql and data.sql (they use the app's functions and types). Safe to apply twice.\n"
    "SET check_function_bodies = false;\n\n")


def split_authstorage(text: str) -> tuple[str, str, dict]:
    """pg_dump --schema-only of auth + storage -> (baseline, changes, counts).

    changes: every POLICY (a new project has none there), every TRIGGER whose function lives outside auth/storage,
    and the comments on those. baseline: all the rest, in pg_dump's order."""
    heads = list(_HEAD.finditer(text))
    if not heads:
        return text, CHANGES_HEAD, {"policies": 0, "triggers": 0, "entries": 0}
    base = [text[:heads[0].start()]]
    changes: list[str] = []
    moved_policies: set[str] = set()
    moved_triggers: set[str] = set()
    entries = []
    for i, h in enumerate(heads):
        end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
        entries.append((h.group("type").strip(), h.group("name"), text[h.start():end], text[h.end():end]))
    # first pass: what moves
    for kind, _name, _whole, body in entries:
        if kind == "POLICY":
            m = _POLICY.search(body)
            if m:
                moved_policies.add(f"{m.group(1)} ON {m.group(2)}")
        elif kind == "TRIGGER":
            m = _TRIGGER.search(body)
            if m and m.group(3) not in PLATFORM_SCHEMAS:
                moved_triggers.add(f"{m.group(1)} ON {m.group(2)}")
    n_pol = n_trg = 0
    for kind, _name, whole, body in entries:
        stmt = body.strip()
        if kind == "POLICY":
            m = _POLICY.search(body)
            if m:
                changes.append(f"DROP POLICY IF EXISTS {m.group(1)} ON {m.group(2)};\n{stmt}\n")
                n_pol += 1
                continue
        elif kind == "TRIGGER":
            m = _TRIGGER.search(body)
            if m and f"{m.group(1)} ON {m.group(2)}" in moved_triggers:
                changes.append(f"DROP TRIGGER IF EXISTS {m.group(1)} ON {m.group(2)};\n{stmt}\n")
                n_trg += 1
                continue
        elif kind == "COMMENT":
            m = re.match(r'COMMENT ON (POLICY|TRIGGER) ("(?:[^"]|"")+") ON ("(?:[^"]|"")+"\."(?:[^"]|"")+")', stmt)
            if m and f"{m.group(2)} ON {m.group(3)}" in (moved_policies if m.group(1) == "POLICY" else moved_triggers):
                changes.append(stmt + "\n")
                continue
        base.append(whole)
    # the comments must come after what they describe: triggers and policies first, in pg_dump's order, then comments
    first = [c for c in changes if not c.startswith("COMMENT ON ")]
    last = [c for c in changes if c.startswith("COMMENT ON ")]
    return "".join(base), CHANGES_HEAD + "\n".join(first + last), {"policies": n_pol, "triggers": n_trg,
                                                                  "entries": len(entries)}


_DEFACL_OBJECTS = {"r": "TABLES", "S": "SEQUENCES", "f": "FUNCTIONS", "T": "TYPES", "n": "SCHEMAS"}
_VALID_PRIVS = frozenset({
    "SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN",
    "USAGE", "CREATE", "EXECUTE",
})
DEFAULT_ACL_HEAD = (
    "-- Default privileges (pg_default_acl) and platform schema USAGE grants of the source database, read in the\n"
    "-- backup snapshot. Restore: after schema.sql, data.sql and authstorage_changes.sql, once target defaults are\n"
    "-- cleared.\n"
)


def _qi(name: str) -> str:
    if "\x00" in name:
        raise ValueError("identifier contains NUL byte")
    return '"' + name.replace('"', '""') + '"'


def _ql(text: str) -> str:
    if "\x00" in text:
        raise ValueError("literal contains NUL byte")
    return "'" + text.replace("'", "''") + "'"


def render_default_acl_sql(
    acl_rows: list[tuple[str, str | None, str, str, str, bool, str]],
    schema_acl_rows: list[tuple[str, str, str, bool]] | None = None,
) -> str:
    """Turn pg_default_acl rows and platform schema ACL rows into an idempotent SQL block (`default_acl.sql`)."""
    lines = [DEFAULT_ACL_HEAD, "DO $$\nBEGIN\n"]

    if schema_acl_rows is not None:
        tracked_schemas = sorted({r[0] for r in schema_acl_rows} | {"realtime", "graphql_public"})
        for sname in tracked_schemas:
            lines.append(f"  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = {_ql(sname)}) THEN\n")
            for role in ("PUBLIC", "anon", "authenticated", "service_role"):
                target = "PUBLIC" if role == "PUBLIC" else _qi(role)
                if role != "PUBLIC":
                    lines.append(
                        f"    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = {_ql(role)}) THEN\n"
                        f"      REVOKE ALL ON SCHEMA {_qi(sname)} FROM {target};\n"
                        f"    END IF;\n"
                    )
                else:
                    lines.append(f"    REVOKE ALL ON SCHEMA {_qi(sname)} FROM PUBLIC;\n")
            for row_s, grantee, priv, grantable in schema_acl_rows:
                if row_s != sname:
                    continue
                priv_u = priv.strip().upper()
                if priv_u not in _VALID_PRIVS:
                    raise ValueError(f"unsupported schema privilege: {priv!r}")
                wgo = " WITH GRANT OPTION" if grantable else ""
                if not grantee or grantee == "PUBLIC":
                    lines.append(f"    GRANT {priv_u} ON SCHEMA {_qi(sname)} TO PUBLIC{wgo};\n")
                else:
                    lines.append(
                        f"    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = {_ql(grantee)}) THEN\n"
                        f"      GRANT {priv_u} ON SCHEMA {_qi(sname)} TO {_qi(grantee)}{wgo};\n"
                        f"    END IF;\n"
                    )
            lines.append("  END IF;\n")

    for role_name, schema_name, obj_type, grantee, priv, grantable, _grantor in acl_rows:
        obj_kw = _DEFACL_OBJECTS.get(obj_type)
        if not obj_kw:
            continue
        priv_u = priv.strip().upper()
        if priv_u not in _VALID_PRIVS:
            raise ValueError(f"unsupported default privilege: {priv!r}")
        conds = [f"EXISTS (SELECT 1 FROM pg_roles WHERE rolname = {_ql(role_name)})"]
        if schema_name is not None:
            conds.append(f"EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = {_ql(schema_name)})")
        if grantee and grantee != "PUBLIC":
            conds.append(f"EXISTS (SELECT 1 FROM pg_roles WHERE rolname = {_ql(grantee)})")
            grantee_sql = _qi(grantee)
        else:
            grantee_sql = "PUBLIC"
        in_schema = f" IN SCHEMA {_qi(schema_name)}" if schema_name is not None else ""
        wgo = " WITH GRANT OPTION" if grantable else ""
        stmt = f"ALTER DEFAULT PRIVILEGES FOR ROLE {_qi(role_name)}{in_schema} GRANT {priv_u} ON {obj_kw} TO {grantee_sql}{wgo};"
        lines.append(f"  IF {' AND '.join(conds)} THEN\n")
        if role_name == "supabase_auth_admin":
            lines.append(f"    SET LOCAL ROLE {_qi(role_name)};\n    {stmt}\n    RESET ROLE;\n")
        else:
            lines.append(f"    {stmt}\n")
        lines.append("  END IF;\n")

    lines.append("END\n$$;\n")
    return "".join(lines)

