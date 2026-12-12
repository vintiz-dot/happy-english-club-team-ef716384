# Not from the Supabase CLI (11 Dec 2026): the definitions of the auth and storage schemas, which the CLI's schema.sql
# leaves out because a new Supabase project already has them. Read in the same moment as the backup (--snapshot).
#
# Since 12 Dec 2026 db_backup.py splits this output (portable.split_authstorage) into two files of the backup:
#   authstorage.sql          Supabase's own tables, functions and triggers there, plus which of its services'
#                            migrations ran (the second dump below). Needed only to rebuild OUTSIDE Supabase.
#   authstorage_changes.sql  what this app added there: the access rules on stored files and the trigger that sets
#                            up a new sign-in account. Needed in every restore. The first real restore test found
#                            they were in no file of the backup.
pg_dump \
    --schema-only \
    --quote-all-identifier \
    ${HEC_SNAPSHOT:+--snapshot="$HEC_SNAPSHOT"} \
    --no-publications --no-subscriptions \
    --schema auth --schema storage \
| sed -E 's/^\\(un)?restrict .*$/-- &/'

# Which migrations the sign-in service (GoTrue) and the file service have already run on these tables. The CLI's
# data.sql leaves both tables out; without them a service started on the restored copy would run every migration
# again, on tables that already have them.
pg_dump \
    --data-only \
    --column-inserts \
    --quote-all-identifier \
    ${HEC_SNAPSHOT:+--snapshot="$HEC_SNAPSHOT"} \
    --table 'auth.schema_migrations' --table 'storage.migrations' \
| sed -E 's/^\\(un)?restrict .*$/-- &/'
