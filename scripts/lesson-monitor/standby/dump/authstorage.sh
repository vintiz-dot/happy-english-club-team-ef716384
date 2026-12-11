# Not from the Supabase CLI (11 Dec 2026): the definitions of the auth and storage schemas, which the CLI's schema.sql
# leaves out because a new Supabase project already has them. The nightly restore test (restore_test.py) restores into
# a plain supabase/postgres container, so it first puts these in place, as a new project of main's version would have.
# Read in the same moment as the backup (--snapshot). Not packed into the backup file.
pg_dump \
    --schema-only \
    --quote-all-identifier \
    ${HEC_SNAPSHOT:+--snapshot="$HEC_SNAPSHOT"} \
    --no-publications --no-subscriptions \
    --schema auth --schema storage \
| sed -E 's/^\\(un)?restrict .*$/-- &/'
