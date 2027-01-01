// Calendar sync (owner, 11 Dec 2026): functions/cal/[token].js, the site's own address for a calendar link.
// Holds: /cal/<token> is the app's page, passed on with "keep out" headers and never sent to the back end;
// /cal/<token>.ics hands the token to the edge function IN A HEADER (the back end's platform logs every address, and a
// link's secret has no place there) with nothing else of the request but the tag of the copy the calendar app holds,
// and answers with calendar text only; "nothing changed" (304) comes through without a file; a stopped link is 404
// only when the edge function itself says so; a back end that is down, missing or answering something else is 503 so a
// calendar app keeps what it has; a packed file that did not come through whole is asked for once more unpacked; the
// page's own look is marked as one; only GET and HEAD.
import { FEED, FEED_PATH, TOKEN, UPSTREAM, feedUrlOf, onRequest, tokenOf } from "../../functions/cal/[token].js";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const T = "0123456789abcdef0123456789abcdef";
const ICS = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";
const TAG = 'W/"0a1b2c3d4e5f0a1b2c3d4e5f"';

ok("token shape", TOKEN.test(T) && !TOKEN.test(T.toUpperCase()) && !TOKEN.test(T + "0") && !TOKEN.test("../etc"));
ok("only a calendar file's address gives a token", tokenOf(`${T}.ics`) === T && tokenOf(T) === "" && tokenOf(`${T}.ics.exe`) === "" && tokenOf(`x${T}.ics`) === "" && tokenOf("") === "");
ok("the back end is the project's own edge function", FEED === "https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/calendar-feed");

const realFetch = globalThis.fetch;
let calls = [];
// `answer` is one function for every call, or a list of functions, one per call in order (the last one repeats).
const backend = (answer) => {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, headers: new Headers(init?.headers ?? {}) });
    if (answer instanceof Error) throw answer;
    const one = Array.isArray(answer) ? answer[Math.min(calls.length, answer.length) - 1] : answer;
    return one();
  };
};
const ask = (param, { method = "GET", search = "", env = {}, next, headers = {} } = {}) => onRequest({
  request: new Request(`https://user.hanoienglish.com/cal/${param}${search}`, { method, headers: { Cookie: "session=secret", Authorization: "Bearer secret", ...headers } }),
  params: { token: param }, env,
  next: next ?? (async () => new Response("<html>app</html>", { headers: { "Content-Type": "text/html" } })),
});
const calendar = () => new Response(ICS, { status: 200, headers: { "Content-Type": "text/calendar; charset=utf-8", "Set-Cookie": "x=1", ETag: TAG } });
const stopped = () => new Response("Not found", { status: 404, headers: { "X-Calendar-Link": "unknown" } });
const broken = () => new Response("\u001f\u008b\u0008 not a calendar", { status: 200, headers: { "Content-Type": "text/calendar; charset=utf-8" } });

// The page.
backend(calendar);
{
  const res = await ask(T);
  ok("/cal/<token> is the app's page", res.status === 200 && (await res.text()) === "<html>app</html>");
  ok("search engines keep out and the address is not sent on", res.headers.get("X-Robots-Tag") === "noindex" && res.headers.get("Referrer-Policy") === "no-referrer");
  ok("the page never calls the back end", calls.length === 0);
}

// The file.
backend(calendar);
{
  const res = await ask(`${T}.ics`);
  ok("/cal/<token>.ics answers with the calendar", res.status === 200 && (await res.text()) === ICS);
  ok("as calendar text, private, not indexed", /^text\/calendar/.test(res.headers.get("Content-Type")) && /private/.test(res.headers.get("Cache-Control")) && res.headers.get("X-Robots-Tag") === "noindex");
  ok("with the tag of this version, so the app can ask 'anything new?' next time", res.headers.get("ETag") === TAG);
  ok("nothing of the back end's own headers comes through", res.headers.get("Set-Cookie") === null);
  ok("one call, to the edge function", calls.length === 1 && calls[0].url === FEED);
  ok("the token goes in a header, never in the back end's address (its platform logs addresses)", calls[0].headers.get("X-Calendar-Token") === T && !calls[0].url.includes(T));
  ok("the visitor's cookie and sign-in are not passed on", !calls[0].headers.has("Cookie") && !calls[0].headers.has("Authorization") && calls[0].init?.method === "GET");
  ok("the file is asked for packed", calls[0].headers.get("Accept-Encoding") === "gzip" && !calls[0].headers.has("If-None-Match"));
}
backend(calendar);
{
  await ask(`${T}.ics`, { search: "?peek=1&x=%26t%3Devil&plain=1" });
  ok("the page's own look is marked, and nothing else of the query is passed", calls[0].url === `${FEED}?peek=1`);
  await ask(`${T}.ics`, { env: { CALENDAR_FEED_URL: "https://example.test/feed" } });
  ok("the back end's address can be set for the site", calls[1].url === "https://example.test/feed" && calls[1].headers.get("X-Calendar-Token") === T);
  await ask(`${T}.ics`, { env: { SUPABASE_UPSTREAM_URL: "https://own-server.example.test/" } });
  ok("follows the one SUPABASE_UPSTREAM_URL switch when set, and defaults to today's address when unset",
    calls[2].url === `https://own-server.example.test${FEED_PATH}` &&
    feedUrlOf({}) === FEED &&
    UPSTREAM === "https://aswgmbefikhsnhogtryv.supabase.co" &&
    feedUrlOf({ SUPABASE_UPSTREAM_URL: "https://own.test", CALENDAR_FEED_URL: "https://override.test/cal" }) === "https://override.test/cal");
  const head = await ask(`${T}.ics`, { method: "HEAD" });
  ok("HEAD answers without a body, with the same headers", head.status === 200 && (await head.text()) === "" && head.headers.get("ETag") === TAG && /^text\/calendar/.test(head.headers.get("Content-Type")));
  ok("and is asked of the back end as a GET (a HEAD may not get through to it)", calls[3].init?.method === "GET");
}

// "Anything new?": the app sends the tag of the copy it holds.
backend(() => new Response(null, { status: 304, headers: { ETag: TAG } }));
{
  const res = await ask(`${T}.ics`, { headers: { "If-None-Match": TAG } });
  ok("the tag the app holds is passed on", calls.length === 1 && calls[0].headers.get("If-None-Match") === TAG);
  ok("'nothing changed' comes through with no file", res.status === 304 && (await res.text()) === "" && res.headers.get("ETag") === TAG && res.headers.get("Content-Type") === null);
}
backend(calendar);
{
  const res = await ask(`${T}.ics`, { headers: { "If-None-Match": 'W/"an-older-version"' } });
  ok("a changed calendar is sent whole with its new tag", res.status === 200 && (await res.text()) === ICS && res.headers.get("ETag") === TAG);
  await ask(`${T}.ics`, { headers: { "If-None-Match": `"${"x".repeat(300)}"` } });
  ok("an over-long tag is not passed on", !calls[1].headers.has("If-None-Match"));
}
backend(() => new Response(null, { status: 304, headers: { ETag: TAG } }));
ok("'nothing changed' to an app that sent no tag is never passed on as an answer", (await ask(`${T}.ics`)).status === 503);

// A packed file that did not come through whole.
backend([broken, calendar]);
{
  const res = await ask(`${T}.ics`);
  ok("a file that is not a whole calendar is asked for once more, unpacked", res.status === 200 && (await res.text()) === ICS && calls.length === 2);
  ok("the second ask is marked as a look (one read is counted, not two) and asks for no packing", calls[1].url === `${FEED}?peek=1&plain=1` && !calls[1].headers.has("Accept-Encoding") && calls[1].headers.get("X-Calendar-Token") === T);
}
backend([broken, broken]);
{
  const res = await ask(`${T}.ics`);
  ok("and when that is no calendar either: 503, never passed off as a calendar", res.status === 503 && calls.length === 2);
}
backend([broken, stopped]);
ok("a link stopped between the two asks is 404", (await ask(`${T}.ics`)).status === 404);

// What is refused.
backend(calendar);
{
  for (const bad of ["nope.ics", `${T.toUpperCase()}.ics`, `${T}0.ics`, `${T.slice(1)}.ics`]) {
    const res = await ask(bad);
    ok(`a malformed token is 404 and is never sent on (${bad.slice(0, 12)})`, res.status === 404 && calls.length === 0);
  }
  const post = await ask(`${T}.ics`, { method: "POST" });
  ok("only GET and HEAD", post.status === 404 && calls.length === 0);
}
backend(stopped);
{
  const res = await ask(`${T}.ics`);
  ok("a stopped link is 404 (the edge function's own, marked answer)", res.status === 404 && calls.length === 1);
}
backend(() => new Response("Function not found", { status: 404 }));
{
  const res = await ask(`${T}.ics`);
  ok("a 404 that is not the edge function's own (the function is missing) is 503: no calendar is emptied by a bad deploy", res.status === 503 && res.headers.get("Retry-After") === "600");
}
backend(() => new Response("boom", { status: 500 }));
{
  const res = await ask(`${T}.ics`);
  ok("a back end that fails is 503 with a time to come back, never an empty calendar", res.status === 503 && res.headers.get("Retry-After") === "600" && !/calendar/.test(res.headers.get("Content-Type")) && calls.length === 1);
}
backend(() => new Response("<html>login</html>", { status: 200, headers: { "Content-Type": "text/html" } }));
ok("an answer that is not a calendar is never passed off as one", (await ask(`${T}.ics`)).status === 503);
backend(new Error("network down"));
ok("no network to the back end is 503", (await ask(`${T}.ics`)).status === 503);

globalThis.fetch = realFetch;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
