// Cloudflare Pages Function: /sb/* -> https://aswgmbefikhsnhogtryv.supabase.co/*
// Routes Supabase REST, Auth, Edge Functions, Storage, and Realtime calls through Cloudflare's
// edge (Hanoi/HCMC) -> Cloudflare backbone -> Supabase Singapore so Vietnam ISP packet loss and
// TLS handshake timeouts on *.supabase.co do not stall the app.
//
// Plain JS with no imports so node tests run this exact file.

export const UPSTREAM = "https://aswgmbefikhsnhogtryv.supabase.co";
export const MOUNT = "/sb";
// Closest Supabase Edge Function & Postgres region to Hanoi (AWS Singapore, ~38 ms RTT, co-located with DB).
export const CLOSEST_FUNCTION_REGION = "ap-southeast-1";
export const ALLOWED_PREFIXES = [
  "/rest/v1/",
  "/auth/v1/",
  "/functions/v1/",
  "/storage/v1/",
  "/realtime/v1/",
];

const DROP_REQ_HEADERS = new Set([
  "host",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
  "x-hec-gate",
  "x-hec-visitor",
]);

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const rest = url.pathname.slice(MOUNT.length) || "/";

  if (!ALLOWED_PREFIXES.some((p) => rest.startsWith(p))) {
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }

  const headers = new Headers();
  for (const [k, v] of request.headers.entries()) {
    if (!DROP_REQ_HEADERS.has(k.toLowerCase())) headers.set(k, v);
  }

  // The one switch for the back end's address (Cloudflare Pages setting); unset = the hosted project.
  const upstreamBase = String(context.env?.SUPABASE_UPSTREAM_URL || UPSTREAM).replace(/\/+$/, "");
  // Our own server opens only to this site: it is told so with a key a browser never sees, and told who is visiting
  // (Cloudflare's word; whatever the visitor put in these headers themselves was dropped above).
  const gate = String(context.env?.SUPABASE_UPSTREAM_GATE || "");
  if (context.env?.SUPABASE_UPSTREAM_URL && gate) {
    headers.set("x-hec-gate", gate);
    headers.set("x-hec-visitor", request.headers.get("cf-connecting-ip") || "");
  }
  const target = new URL(`${upstreamBase}${rest}${url.search}`);
  if (rest.startsWith("/functions/v1/")) {
    if (!headers.has("x-region")) {
      headers.set("x-region", CLOSEST_FUNCTION_REGION);
    }
    if (!target.searchParams.has("forceFunctionRegion")) {
      target.searchParams.set("forceFunctionRegion", headers.get("x-region") || CLOSEST_FUNCTION_REGION);
    }
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const init = {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: "manual",
  };
  const upstream = await fetch(new Request(target.toString(), init));

  if (upstream.status === 101) return upstream;

  const resHeaders = new Headers(upstream.headers);
  if (!resHeaders.has("cache-control")) {
    resHeaders.set("cache-control", "no-store");
  }
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: resHeaders,
  });
}
