// Calendar sync (owner, 11 Dec 2026): functions/cal/[token].js, the site's own address for a calendar link.
// Holds: /cal/<token> is the app's page, passed on with "keep out" headers and never sent to the back end;
// /cal/<token>.ics hands the token (and nothing else of the request) to the edge function and answers with calendar
// text only; a stopped link is 404; a back end that is down is 503 so a calendar app keeps what it has; the page's own
// look is marked as one; only GET and HEAD.
import { FEED, TOKEN, onRequest, tokenOf } from "../../functions/cal/[token].js";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const T = "0123456789abcdef0123456789abcdef";
const ICS = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";

ok("token shape", TOKEN.test(T) && !TOKEN.test(T.toUpperCase()) && !TOKEN.test(T + "0") && !TOKEN.test("../etc"));
ok("only a calendar file's address gives a token", tokenOf(`${T}.ics`) === T && tokenOf(T) === "" && tokenOf(`${T}.ics.exe`) === "" && tokenOf(`x${T}.ics`) === "" && tokenOf("") === "");
ok("the back end is the project's own edge function", FEED === "https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/calendar-feed");

const realFetch = globalThis.fetch;
let calls = [];
const backend = (answer) => { calls = []; globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); if (answer instanceof Error) throw answer; return answer(); }; };
const ask = (param, { method = "GET", search = "", env = {}, next } = {}) => onRequest({
  request: new Request(`https://user.hanoienglish.com/cal/${param}${search}`, { method, headers: { Cookie: "session=secret", Authorization: "Bearer secret" } }),
  params: { token: param }, env,
  next: next ?? (async () => new Response("<html>app</html>", { headers: { "Content-Type": "text/html" } })),
});
const calendar = () => new Response(ICS, { status: 200, headers: { "Content-Type": "text/calendar; charset=utf-8", "Set-Cookie": "x=1" } });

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
  ok("nothing of the back end's own headers comes through", res.headers.get("Set-Cookie") === null);
  ok("one call, to the edge function, with the token", calls.length === 1 && calls[0].url === `${FEED}?t=${T}`);
  const sent = new Headers(calls[0].init?.headers ?? {});
  ok("the visitor's cookie and sign-in are not passed on", !sent.has("Cookie") && !sent.has("Authorization") && calls[0].init?.method === "GET");
}
backend(calendar);
{
  await ask(`${T}.ics`, { search: "?peek=1&x=%26t%3Devil" });
  ok("the page's own look is marked, and nothing else of the query is passed", calls[0].url === `${FEED}?t=${T}&peek=1`);
  await ask(`${T}.ics`, { env: { CALENDAR_FEED_URL: "https://example.test/feed" } });
  ok("the back end's address can be set for the site", calls[1].url === `https://example.test/feed?t=${T}`);
  const head = await ask(`${T}.ics`, { method: "HEAD" });
  ok("HEAD answers without a body", head.status === 200 && (await head.text()) === "");
}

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
backend(() => new Response("Not found", { status: 404 }));
ok("a stopped link is 404", (await ask(`${T}.ics`)).status === 404);
backend(() => new Response("boom", { status: 500 }));
{
  const res = await ask(`${T}.ics`);
  ok("a back end that fails is 503 with a time to come back, never an empty calendar", res.status === 503 && res.headers.get("Retry-After") === "600" && !/calendar/.test(res.headers.get("Content-Type")));
}
backend(() => new Response("<html>login</html>", { status: 200, headers: { "Content-Type": "text/html" } }));
ok("an answer that is not a calendar is never passed off as one", (await ask(`${T}.ics`)).status === 503);
backend(new Error("network down"));
ok("no network to the back end is 503", (await ask(`${T}.ics`)).status === 503);

globalThis.fetch = realFetch;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
