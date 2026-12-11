// Cloudflare Pages Function: /cal/<token> and /cal/<token>.ics, a calendar subscription link (owner, 11 Dec 2026:
// "can you sync the school calendar with google or other types o calendar like apple calendar?").
//
//   /cal/<token>       the page a person opens to add the calendar (the app itself, src/pages/CalendarLink.tsx). Passed
//                      on untouched but for two headers: search engines keep out, and the address is not sent on to
//                      the sites its buttons open.
//   /cal/<token>.ics   the file Google Calendar, Apple Calendar and Outlook read every few hours.
//
// The file is written by the edge
// function calendar-feed (supabase/functions/calendar-feed), which decides what a link shows; this function only hands
// the request on, so the address a family subscribes to is the school's own and stays the same if the back end moves.
// Nothing is checked here beyond the token's shape, nothing is kept, and the answer is never stored on the way.
//
// No imports and plain JavaScript, so scripts/pgtest/calendar-link.test.mjs runs this same file in node.

export const TOKEN = /^[0-9a-f]{32}$/;
export const FEED = "https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/calendar-feed";

/** "<token>.ics" -> the token, or "" when it is not a calendar file's address. */
export function tokenOf(param) {
  const m = /^([0-9a-f]{32})\.ics$/i.exec(String(param ?? ""));
  return m && TOKEN.test(m[1]) ? m[1] : "";
}

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function onRequest(context) {
  const method = context.request.method;
  const param = String(context.params?.token ?? "");
  if (!/\.ics$/i.test(param)) {
    // The page with the buttons: the app, through the site's fallback.
    const page = await context.next();
    const out = new Response(page.body, page);
    out.headers.set("Referrer-Policy", "no-referrer");
    out.headers.set("X-Robots-Tag", "noindex");
    return out;
  }
  if (method !== "GET" && method !== "HEAD") return notFound();
  const token = tokenOf(param);
  if (!token) return notFound();
  const base = String(context.env?.CALENDAR_FEED_URL || FEED);
  // The page's own look at the file (its name, and whether the link still works) is not counted as a calendar app's.
  const peek = new URL(context.request.url).searchParams.get("peek") === "1" ? "&peek=1" : "";
  let answer;
  try {
    answer = await fetch(`${base}?t=${token}${peek}`, { method: "GET", headers: { Accept: "text/calendar" } });
  } catch {
    // The calendar app keeps what it has and tries again.
    return new Response("Try again later", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "600" } });
  }
  if (answer.status === 404) return notFound();
  const type = answer.headers.get("Content-Type") || "";
  if (answer.status !== 200 || !type.includes("text/calendar")) {
    return new Response("Try again later", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "600" } });
  }
  const body = method === "HEAD" ? null : await answer.text();
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="happy-english-club.ics"',
      "Cache-Control": "private, max-age=600",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
