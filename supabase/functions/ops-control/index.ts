/**
 * ops-control: Admin > Control center's line to Supabase itself (owner, 9 Dec 2026: "build an intuitive interface
 * that shows me and lets me control superbase and oracle vm from the admin page"). Admins only. Two actions:
 *
 *   status   Supabase's own view of the project (running, restarting, paused; region; Postgres version), each
 *            service's health (database, sign-in, API, files, live updates, pooler), and the database server's
 *            machine figures from its metrics endpoint (memory, swap, load, cores, disk). Writes nothing.
 *   restart  Restarts the database server (about 4 minutes offline), as the nightly restart does
 *            (.github/workflows/db-restart.yml). Needs {confirm: "restart"}. Refused while Supabase is already
 *            restarting it, within 10 minutes of the last restart from the page, and while a lesson is recording or a
 *            Lark upload is moving unless {during: true} (the page asks the owner a second time first). Every press is
 *            logged in ops_fix_log ('db_restart') when the database answers.
 *
 * On our own server (_lib/app-host.ts, since 1 Jan 2027) none of that exists: status says so without asking anyone, and
 * restart answers 409 "not on this server" and calls nobody.
 *
 * It has to work while the database is frozen (8 Dec 2026: the app could not even sign in until a restart), because
 * that is when the restart button matters. So the admin check has two ways in:
 *   1. normally, as every function: the session's user (Supabase Auth) and their admin role (user_roles);
 *   2. when the database or sign-in does not answer within a few seconds: the session token's user id must be one of
 *      the admins listed in HEC_CONTROL_ADMINS. The token itself was checked by Supabase before this function starts
 *      (verify_jwt = true in supabase/config.toml), so a forged or expired token never gets here.
 *
 * Two Edge Function secrets, which the owner sets once in Supabase (the page's "Set up" sheet shows how, and turns
 * green when they are there; docs/CONTROL_CENTER.md):
 *   HEC_SUPABASE_MGMT_TOKEN  a Supabase access token made for this alone ("HEC control center"): the project's state,
 *                            its services' health and the restart. Without it the page still shows the database's
 *                            own figures and links to Supabase's Restart button instead.
 *   HEC_CONTROL_ADMINS       the admins' user ids, comma-separated (not secret; the sheet shows them to copy).
 * Neither ever leaves this function: the page gets answers, never a key.
 */
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { NOT_ON_THIS_SERVER, onOwnServer } from "../_lib/app-host.ts";
import { keysMatch } from "../_lib/auth.ts";
import { adminList, jwtClaims, listedAdmin, parseMachine, pickServices, restartVerdict, SERVICES } from "../_lib/ops-control.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const REF = "aswgmbefikhsnhogtryv";
const MGMT = "https://api.supabase.com/v1";
const DB_WAIT_MS = 6_000;

/** A promise that gives up after `ms` (the database may be frozen: nothing here may hang). */
function within<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

async function fetchWithin(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

type Who = { userId: string; how: "db" | "list" };

/** The caller, or the Response to send back. */
async function caller(req: Request, sb: SupabaseClient, serviceKey: string): Promise<Who | Response> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Unauthorized" }, 401);
  if (keysMatch(token, serviceKey)) return json({ error: "Not permitted" }, 403);
  const claims = jwtClaims(token);
  if (!claims) return json({ error: "Unauthorized" }, 401);
  let verdict: "admin" | "not_admin" | "bad_token" | null = null;
  try {
    verdict = await within((async () => {
      const { data, error } = await sb.auth.getUser(token);
      if (error) {
        const st = Number((error as { status?: number }).status ?? 0);
        if (st >= 400 && st < 500) return "bad_token" as const;
        throw error; // sign-in did not answer: try the list
      }
      if (!data?.user || data.user.id.toLowerCase() !== claims.sub) return "bad_token" as const;
      const { data: rows, error: e2 } = await sb.from("user_roles").select("role").eq("user_id", data.user.id);
      if (e2) throw e2;
      return (rows ?? []).some((r: { role: string }) => String(r.role) === "admin") ? "admin" as const : "not_admin" as const;
    })(), DB_WAIT_MS);
  } catch {
    verdict = null;
  }
  if (verdict === "admin") return { userId: claims.sub, how: "db" };
  if (verdict === "not_admin") return json({ error: "This action is restricted to: admin." }, 403);
  if (verdict === "bad_token") return json({ error: "Unauthorized" }, 401);
  if (listedAdmin(claims, adminList(Deno.env.get("HEC_CONTROL_ADMINS")), Date.now())) return { userId: claims.sub, how: "list" };
  return json({ error: "The database did not answer, so who you are could not be checked.", reason: "db_silent" }, 503);
}

async function mgmt(path: string, init: RequestInit = {}, ms = 8_000): Promise<{ status: number; body: unknown }> {
  const token = Deno.env.get("HEC_SUPABASE_MGMT_TOKEN");
  if (!token) return { status: 0, body: null };
  const r = await fetchWithin(`${MGMT}${path}`, {
    ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  }, ms);
  const text = await r.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text.slice(0, 300); }
  return { status: r.status, body };
}

async function projectStatus(): Promise<{ status: string; region: string | null; version: string | null } | null> {
  try {
    const r = await mgmt(`/projects/${REF}`);
    if (r.status !== 200 || !r.body || typeof r.body !== "object") return null;
    const b = r.body as { status?: string; region?: string; database?: { version?: string } };
    return { status: String(b.status ?? "UNKNOWN"), region: b.region ?? null, version: b.database?.version ?? null };
  } catch {
    return null;
  }
}

async function services(): Promise<{ name: string; status: string }[] | null> {
  try {
    const r = await mgmt(`/projects/${REF}/health?services=${SERVICES.join(",")}&timeout_ms=4000`);
    return r.status === 200 ? pickServices(r.body) : null;
  } catch {
    return null;
  }
}

async function machine(url: string, key: string) {
  try {
    const r = await fetchWithin(`${url}/customer/v1/privileged/metrics`, {
      headers: { Authorization: `Basic ${btoa(`service_role:${key}`)}` },
    }, 10_000);
    if (!r.ok) return null;
    return parseMachine(await r.text());
  } catch {
    return null;
  }
}

/** Best effort: a log line that cannot be written (the database is frozen) never stops the answer. */
async function note(sb: SupabaseClient, who: Who, ok: boolean, detail: Record<string, unknown>) {
  try {
    await within(sb.from("ops_fix_log").insert({ by_user: who.userId, action: "db_restart", ok, detail: { ...detail, how: who.how } }), 4_000);
  } catch { /* the database did not answer */ }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const who = await caller(req, sb, key);
  if (who instanceof Response) return who;

  let body: { action?: string; confirm?: string; during?: boolean } = {};
  try { body = await req.json(); } catch { /* empty */ }
  if (onOwnServer()) {
    if (!body.action || body.action === "status") {
      return json({ at: new Date().toISOString(), host: "own-server", mgmt: false, fallback: false, how: who.how, project: null, services: null, machine: null });
    }
    return body.action === "restart" ? json(NOT_ON_THIS_SERVER, 409) : json({ error: "Unknown action" }, 400);
  }
  const hasToken = !!Deno.env.get("HEC_SUPABASE_MGMT_TOKEN");

  if (!body.action || body.action === "status") {
    const [project, svc, mach] = await Promise.all([projectStatus(), services(), machine(url, key)]);
    const fallback = adminList(Deno.env.get("HEC_CONTROL_ADMINS")).size > 0;
    return json({ at: new Date().toISOString(), mgmt: hasToken, fallback, how: who.how, project, services: svc, machine: mach });
  }

  if (body.action === "restart") {
    if (body.confirm !== "restart") return json({ error: "Confirm the restart" }, 400);
    const project = await projectStatus();
    // What the database can still tell: the last restart from the page, and a lesson recording now. Nothing, when frozen.
    let lastRestartAt: string | null = null, recording: number | null = null, uploading: number | null = null;
    try {
      const [last, vit] = await within(Promise.all([
        sb.from("ops_fix_log").select("at").eq("action", "db_restart").eq("ok", true).order("at", { ascending: false }).limit(1),
        sb.rpc("ops__control_busy"),
      ]), DB_WAIT_MS);
      if (!last.error) lastRestartAt = (last.data?.[0] as { at?: string } | undefined)?.at ?? null;
      if (!vit.error && vit.data && typeof vit.data === "object") {
        recording = Number((vit.data as { recording?: number }).recording ?? 0);
        uploading = Number((vit.data as { uploading?: number }).uploading ?? 0);
      }
    } catch { /* frozen: restart anyway, that is what it is for */ }
    const v = restartVerdict({
      hasToken, projectStatus: project?.status ?? null, lastRestartAt, recording, uploading, during: body.during === true, nowMs: Date.now(),
    });
    if (!v.go) {
      if (v.reason !== "no_token") await note(sb, who, false, { reason: v.reason, recording, uploading });
      return json({ ok: false, ...v });
    }
    let r: { status: number; body: unknown };
    try {
      r = await mgmt(`/projects/${REF}/restart`, { method: "POST" }, 20_000);
    } catch (e) {
      return json({ ok: false, reason: "supabase_silent", error: e instanceof Error ? e.message : String(e) });
    }
    if (r.status < 200 || r.status >= 300) {
      await note(sb, who, false, { reason: "refused", status: r.status });
      return json({ ok: false, reason: "refused", status: r.status });
    }
    await note(sb, who, true, { during: body.during === true, recording, uploading, frozen: recording === null });
    return json({ ok: true, at: new Date().toISOString() });
  }

  return json({ error: "Unknown action" }, 400);
});
