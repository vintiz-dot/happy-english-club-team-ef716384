/**
 * Admin home: read EVERY row of a list, a page at a time (Aurelia ADM-HOME round 5, R4-ADMIN-HOME Major 3).
 *
 * PostgREST answers at most its row cap per request (1000 by default; `supabase/config.toml` sets no `max_rows`) and
 * a longer list comes back cut WITHOUT an error. Three of the home's reads have no bound (every past bill, the
 * month's Present marks, the open enrolments), so past 1000 rows their figures would be worked out from part of the
 * list and shown as read. This helper asks for the same rows in pages of 1000 with `.range()` until a page comes back
 * shorter than that, and joins them.
 *
 * The caller passes a function that builds the SAME query each time (same table, same columns, same filters) with
 * `.order(<a unique column>)` and `.range(from, to)`: a stable order is what makes the pages join up with no row
 * twice and none missed (without it Postgres may return the rows of two requests in different orders).
 *
 * If any page fails, the whole read fails: `error` is that page's error and `data` is empty, so the caller's existing
 * failure state is shown, never a part of the list. Live counts on 30 Nov 2026 were 651, 428 and 59 rows, so today
 * every read is one page and nothing changes; this is for next year.
 *
 * Limit: a server whose cap is set BELOW 1000 would answer a full page shorter than 1000, which reads as the last
 * page (status file, Needs the lead).
 */
export const HOME_PAGE_SIZE = 1000;

/** The most pages read before giving up (100,000 rows): a guard against a loop on a misbehaving answer. */
const MAX_PAGES = 100;

export interface AllPages<T> {
  data: T[];
  error: unknown | null;
}

export async function readAllPages<T = any>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<AllPages<T>> {
  const rows: T[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const from = i * HOME_PAGE_SIZE;
    const { data, error } = await page(from, from + HOME_PAGE_SIZE - 1);
    if (error) return { data: [], error };
    const got = data ?? [];
    rows.push(...got);
    if (got.length < HOME_PAGE_SIZE) return { data: rows, error: null };
  }
  // Still full after MAX_PAGES pages: not every row was read, so it is a failure, not a short list.
  return { data: [], error: new Error(`More than ${MAX_PAGES * HOME_PAGE_SIZE} rows: the list was not read in full.`) };
}
