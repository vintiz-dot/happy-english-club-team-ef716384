// calendar-feed: the calendar file behind a subscription link (owner, 11 Dec 2026: "can you sync the school calendar
// with google or other types o calendar like apple calendar?"). Google Calendar, Apple Calendar and Outlook read this
// address every few hours; migration 20261212030000_calendar_feeds.sql keeps the links and decides what each shows;
// _lib/calendar-ics.ts (the same file as src/lib/calendarFeed/ics.ts) writes the file.
//
// WHO MAY CALL (verify_jwt = false, because a calendar app sends no session): anyone holding a link. The link's 32
// random hex characters ARE the key: GET ?t=<token> (&peek=1 from the page a person opens: not counted as a read). A wrong, stopped or replaced token answers 404 with nothing
// else. The site hands /cal/<token>.ics on to this function (functions/cal/[token].js), so the address people
// subscribe to is the school's own.
//
// NEVER: answers with anything but calendar text; names a child in a class's link (the SQL does not send the names);
// keeps or logs the token.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { FEED_TOKEN, buildCalendar, type Feed } from "../_lib/calendar-ics.ts";

const plain = (text: string, status: number) =>
  new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return plain("Not found", 404);
  const asked = new URL(req.url).searchParams;
  const token = (asked.get("t") ?? "").replace(/\.ics$/i, "");
  if (!FEED_TOKEN.test(token)) return plain("Not found", 404);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("calendar_feed_read", { p_token: token, p_count: asked.get("peek") !== "1" });
    if (error) throw error;
    const feed = data as (Feed & { ok?: boolean }) | null;
    if (!feed || feed.ok !== true) return plain("Not found", 404);
    const body = buildCalendar(feed, Date.now());
    return new Response(req.method === "HEAD" ? null : body, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="happy-english-club.ics"',
        // The person's own app may keep it a short while; nothing in between may.
        "Cache-Control": "private, max-age=600",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (e) {
    console.error("calendar-feed failed:", e instanceof Error ? e.message : String(e));
    // 503, not 404: a calendar app keeps what it has and tries again, instead of emptying the person's calendar.
    return plain("Try again later", 503);
  }
});
