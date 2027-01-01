// Cloudflare Pages Function: /cal/<token> and /cal/<token>.ics, a calendar subscription link (owner, 11 Dec 2026:
// "can you sync the school calendar with google or other types o calendar like apple calendar?").
//
//   /cal/<token>       the page a person opens to add the calendar (the app itself, src/pages/CalendarLink.tsx).
//                      Passed on untouched but for two headers: search engines keep out, and the address is not sent
//                      on to the sites its buttons open.
//   /cal/<token>.ics   the file Google Calendar, Apple Calendar and Outlook read every few hours.
//
// The file is written by the edge function calendar-feed (supabase/functions/calendar-feed), which decides what a link
// shows; this function only hands the request on, so the address a family subscribes to is the school's own and stays
// the same if the back end moves. Nothing is checked here beyond the token's shape, nothing is kept, and the answer is
// never stored on the way. Of the caller's request only two things go on: the token, and the tag of the copy the
// calendar app already holds (If-None-Match), so that "nothing changed" is answered without sending the file again.
//
// THE TOKEN GOES ON IN A HEADER (X-Calendar-Token), never in the back end's address: the back end's platform keeps
// every request's address in its logs, and a link's secret has no place there.
//
// WHAT A CALENDAR APP IS NEVER TOLD BY MISTAKE: "this link is gone" (404). Only the edge function's own marked answer
// (X-Calendar-Link: unknown) is passed on as 404. Anything else that is not a calendar (the platform's own 404 for a
// function that is missing, an error page, a file that did not come through whole) is 503 "try again later", so the
// app keeps the lessons it has.
//
// The file is asked for packed (gzip), which is about a tenth of the data the back end sends. Should a packed file ever
// not come through whole, it is asked for once more unpacked.
//
// No imports and plain JavaScript, so scripts/pgtest/calendar-link.test.mjs runs this same file in node.

export const TOKEN = /^[0-9a-f]{32}$/;
export const UPSTREAM = "https://aswgmbefikhsnhogtryv.supabase.co";
export const FEED_PATH = "/functions/v1/calendar-feed";
export const FEED = `${UPSTREAM}${FEED_PATH}`;
const KEEP = "private, max-age=600";
const FIRST_LINE = "BEGIN:VCALENDAR";

/** Backend calendar-feed URL: explicit CALENDAR_FEED_URL if set, else the one SUPABASE_UPSTREAM_URL switch, else today's default. */
export function feedUrlOf(env) {
  const explicit = String(env?.CALENDAR_FEED_URL ?? "").trim();
  if (explicit) return explicit;
  const upstream = String(env?.SUPABASE_UPSTREAM_URL ?? "").trim().replace(/\/+$/, "");
  return upstream ? `${upstream}${FEED_PATH}` : FEED;
}

/** "<token>.ics" -> the token, or "" when it is not a calendar file's address. */
export function tokenOf(param) {
  const m = /^([0-9a-f]{32})\.ics$/i.exec(String(param ?? ""));
  return m && TOKEN.test(m[1]) ? m[1] : "";
}

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

// 503, never an empty calendar: the calendar app keeps what it has and tries again.
const later = () =>
  new Response("Try again later", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "600", "X-Robots-Tag": "noindex" } });

/** One request to the back end. Always a GET: a HEAD from outside is answered here without its body. */
function askBackEnd(base, token, { peek = false, held = "", unpacked = false, gate = "" } = {}) {
  const query = [peek ? "peek=1" : "", unpacked ? "plain=1" : ""].filter(Boolean).join("&");
  const headers = { Accept: "text/calendar", "X-Calendar-Token": token };
  if (!unpacked) headers["Accept-Encoding"] = "gzip";
  if (held) headers["If-None-Match"] = held;
  if (gate) headers["X-Hec-Gate"] = gate; // our own server opens only to this site (functions/sb/[[path]].js)
  return fetch(query ? `${base}?${query}` : base, { method: "GET", headers });
}

/** The edge function's own "no such link" (not the platform's 404 for a function that is missing). */
const gone = (answer) => answer.status === 404 && answer.headers.get("X-Calendar-Link") === "unknown";

/** The calendar text of a 200 answer, or "" when it is not one. */
async function calendarText(answer) {
  if (answer.status !== 200 || !(answer.headers.get("Content-Type") || "").includes("text/calendar")) return "";
  try {
    const text = await answer.text();
    return text.startsWith(FIRST_LINE) ? text : "";
  } catch {
    return "";
  }
}

export const CALENDAR_TITLE = "Thêm lịch học · Happy English Club";
export const CALENDAR_DESCRIPTION =
  "Thêm lịch học và hạn nộp bài tập vào Lịch iPhone, Google Calendar hoặc Outlook · Sync Happy English Club lessons to your phone calendar.";

export async function onRequest(context) {
  const method = context.request.method;
  const param = String(context.params?.token ?? "");
  if (!/\.ics$/i.test(param)) {
    // The page with the buttons: the app, through the site's fallback.
    const page = await context.next();
    const type = page.headers.get("Content-Type") || "";
    const transformed =
      TOKEN.test(param) && type.includes("text/html") && typeof HTMLRewriter !== "undefined"
        ? new HTMLRewriter()
            .on("title", { element(el) { el.setInnerContent(CALENDAR_TITLE); } })
            .on('meta[property="og:title"]', { element(el) { el.setAttribute("content", CALENDAR_TITLE); } })
            .on('meta[name="twitter:title"]', { element(el) { el.setAttribute("content", CALENDAR_TITLE); } })
            .on('meta[property="og:description"]', { element(el) { el.setAttribute("content", CALENDAR_DESCRIPTION); } })
            .on('meta[name="twitter:description"]', { element(el) { el.setAttribute("content", CALENDAR_DESCRIPTION); } })
            .on('meta[name="description"]', { element(el) { el.setAttribute("content", CALENDAR_DESCRIPTION); } })
            .on("head", { element(el) { el.append('<meta name="robots" content="noindex" />', { html: true }); } })
            .transform(page)
        : page;
    const out = new Response(transformed.body, transformed);
    out.headers.set("Referrer-Policy", "no-referrer");
    out.headers.set("X-Robots-Tag", "noindex");
    return out;
  }
  if (method !== "GET" && method !== "HEAD") return notFound();
  const token = tokenOf(param);
  if (!token) return notFound();
  const base = feedUrlOf(context.env);
  const gate = context.env?.SUPABASE_UPSTREAM_URL ? String(context.env?.SUPABASE_UPSTREAM_GATE || "") : "";
  // The page's own look at the file (its name, and whether the link still works) is not counted as a calendar app's.
  const peek = new URL(context.request.url).searchParams.get("peek") === "1";
  const sent = context.request.headers.get("If-None-Match") || "";
  const held = sent.length <= 200 ? sent : "";
  try {
    let answer = await askBackEnd(base, token, { peek, held, gate });
    if (gone(answer)) return notFound();
    if (answer.status === 304 && held) {
      // The calendar app's copy is still right: no file is sent.
      const same = { "Cache-Control": KEEP, "X-Robots-Tag": "noindex" };
      const tag = answer.headers.get("ETag");
      if (tag) same.ETag = tag;
      return new Response(null, { status: 304, headers: same });
    }
    let body = await calendarText(answer);
    if (!body && answer.status === 200) {
      // A 200 that is not a whole calendar: once more, unpacked. Marked as a look, so the read is not counted twice.
      answer = await askBackEnd(base, token, { peek: true, unpacked: true, gate });
      if (gone(answer)) return notFound();
      body = await calendarText(answer);
    }
    if (!body) return later();
    const out = {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="happy-english-club.ics"',
      "Cache-Control": KEEP,
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    };
    const tag = answer.headers.get("ETag");
    if (tag) out.ETag = tag;
    return new Response(method === "HEAD" ? null : body, { status: 200, headers: out });
  } catch {
    return later();
  }
}
