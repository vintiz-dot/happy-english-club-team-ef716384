# drizzle/ is not where migrations live

`supabase/migrations/` is the migration tree the owner pastes into the Supabase SQL editor. A change that exists only here has not reached the database: twice a guard was written, tested and committed here while it did nothing (AGENTS.md, "Database migrations").

Do not add new migrations here. If a file appears in `drizzle/migrations/`, copy it into `supabase/migrations/` under a new timestamp and point its test at that copy. `drizzle/schema.ts` and `drizzle.config.ts` are only for `drizzle-kit`.
