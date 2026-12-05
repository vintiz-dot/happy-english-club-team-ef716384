// Cloudflare Pages Function: /hec-files/* on the school site (user.hanoienglish.com) and on its pages.dev address.
//
// A second and a third address for the file service (5 Dec 2026). The file Worker lives at
// hec-files.vintizfjes.workers.dev. Measured from the school laptop that evening, on a Viettel mobile connection:
// 30 % of the pings to that address were lost and one upload connection to it carried 0.2 to 1 Mbit/s, while the
// site and its pages.dev address took 14 to 17 Mbit/s (another Cloudflare range, another route at the carrier). A
// Lark import that should take minutes did not finish in hours.
//
// This function hands every request on to the Worker, inside Cloudflare, body and answer streamed and untouched.
// The Worker stays the only thing that decides who may read or write what; nothing is checked or kept here.
// Only one answer is changed: the links a sign request gets back point at the Worker's own address, and are
// re-pointed at the address the request came in by, so that the upload or download that follows takes the same
// route. The page picks the quickest address by timing a small upload to each (src/lib/fileHost.ts).
//
// No imports and plain JavaScript, so scripts/pgtest/file-host.test.mjs runs this same file in node.

export const WORKER = "https://hec-files.vintizfjes.workers.dev";
export const MOUNT = "/hec-files";

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const rest = url.pathname.slice(MOUNT.length) || "/";
  const here = `${url.origin}${MOUNT}`;
  const to = new Request(`${WORKER}${rest}${url.search}`, request);
  // How the request reached Cloudflare (shown to the teacher next to the upload speed); the Worker only sees us.
  const cf = request.cf;
  if (cf && typeof cf.httpProtocol === "string" && typeof cf.colo === "string") to.headers.set("x-hec-edge", `${cf.httpProtocol};${cf.colo}`);
  const answer = await fetch(to);
  if (rest !== "/v1/sign" || request.method !== "POST" || answer.status !== 200) return answer;
  const text = await answer.text();
  const headers = new Headers(answer.headers);
  headers.delete("Content-Length");
  return new Response(text.split(`${WORKER}/f/`).join(`${here}/f/`), { status: answer.status, headers });
}
