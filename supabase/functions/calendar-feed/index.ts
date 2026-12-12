// calendar-feed: the calendar file behind a subscription link (owner, 11 Dec 2026: "can you sync the school calendar
// with google or other types o calendar like apple calendar?"). Google Calendar, Apple Calendar and Outlook read a
// link every few hours; migration 20261212030000_calendar_feeds.sql keeps the links and decides what each shows;
// _lib/calendar-ics.ts (the same file as src/lib/calendarFeed/ics.ts) writes the file.
//
// WHO MAY CALL (verify_jwt = false, because a calendar app sends no session): anyone holding a link. The link's 32
// random hex characters ARE the key. The site hands /cal/<token>.ics on to this function (functions/cal/[token].js),
// so the address people subscribe to is the school's own, and it sends the token in the X-Calendar-Token header,
// NEVER in the address: the platform keeps every request's address in its logs, and a link's secret has no place
// there. ?peek=1 marks the look of the page a person opens (not counted as a read); ?plain=1 asks for the file
// unpacked.
//
// A wrong, stopped or replaced token answers 404 marked "X-Calendar-Link: unknown". The mark is how the site tells
// "this link is gone" from "this function is gone" (a 404 from the platform itself), which must never be passed to a
// calendar app as a stopped link.
//
// SMALL ANSWERS (every byte that leaves Supabase is counted against the project, and a calendar app asks again every
// few hours for ever): the file carries a tag of its own content; a caller that sends the tag back (If-None-Match)
// gets 304 and no body, and a caller that takes gzip gets the file packed, about a tenth of its size.
//
// NEVER: answers with anything but calendar text; names a child in a class's link (the SQL does not send the names);
// keeps or logs the token; reads the token from the address.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { FEED_TOKEN, buildCalendar, sameTag, takesGzip, type Feed } from "../_lib/calendar-ics.ts";

const QUIET = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

/** This function's own "no such link". */
const unknown = () =>
  new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Calendar-Link": "unknown", ...QUIET } });

/** A short tag of the file's content. Weak on purpose: the same file is sent packed and unpacked. */
async function tagOf(body: string): Promise<string> {
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)));
  return `W/"${[...sum.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("")}"`;
}

/** The file packed with gzip, or null when this runtime cannot (the plain file is sent then). */
async function gzip(body: string): Promise<Uint8Array | null> {
  try {
    const packed = new Blob([body]).stream().pipeThrough(new CompressionStream("gzip"));
    return new Uint8Array(await new Response(packed).arrayBuffer());
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return unknown();
  const token = req.headers.get("X-Calendar-Token") ?? "";
  if (!FEED_TOKEN.test(token)) return unknown();
  const asked = new URL(req.url).searchParams;
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await db.rpc("calendar_feed_read", { p_token: token, p_count: asked.get("peek") !== "1" });
    if (error) throw error;
    const feed = data as (Feed & { ok?: boolean }) | null;
    if (!feed || feed.ok !== true) return unknown();
    const body = buildCalendar(feed, Date.now());
    const tag = await tagOf(body);
    const headers: Record<string, string> = {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="happy-english-club.ics"',
      // The person's own app may keep it a short while; nothing in between may.
      "Cache-Control": "private, max-age=600",
      "ETag": tag,
      "Vary": "Accept-Encoding",
      "X-Robots-Tag": "noindex",
    };
    if (sameTag(req.headers.get("If-None-Match"), tag)) {
      return new Response(null, { status: 304, headers: { "ETag": tag, "Cache-Control": headers["Cache-Control"], "X-Robots-Tag": "noindex" } });
    }
    if (req.method === "HEAD") return new Response(null, { status: 200, headers });
    if (asked.get("plain") !== "1" && takesGzip(req.headers.get("Accept-Encoding"))) {
      const packed = await gzip(body);
      if (packed) return new Response(packed, { status: 200, headers: { ...headers, "Content-Encoding": "gzip" } });
    }
    return new Response(body, { status: 200, headers });
  } catch (e) {
    console.error("calendar-feed failed:", e instanceof Error ? e.message : String(e));
    // 503, not 404: a calendar app keeps what it has and tries again, instead of emptying the person's calendar.
    return new Response("Try again later", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "600", ...QUIET } });
  }
});
