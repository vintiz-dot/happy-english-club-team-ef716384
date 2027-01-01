# Schema and ledger rows of supabase_migrations, read in the same --snapshot as the rest of the backup.
# Restored outside hosted Supabase after dropping any pre-existing supabase_migrations schema on the target.
pg_dump \
    --quote-all-identifier \
    ${HEC_SNAPSHOT:+--snapshot="$HEC_SNAPSHOT"} \
    --no-publications --no-subscriptions \
    --schema supabase_migrations \
| sed -E 's/^\\(un)?restrict .*$/-- &/'
