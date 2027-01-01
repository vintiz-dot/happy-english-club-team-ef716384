/**
 * rebuild-kit: keep our own copy of what a database backup cannot carry (owner, 12 Dec 2026: "what does superbase let
 * me store externally, what doesn't it let me move from its records?").
 *
 * The nightly backup holds the tables, the accounts and the access rules. Supabase also keeps things about the project
 * OUTSIDE the database, which no dump contains: the sign-in settings and the wording of its emails, the names of the
 * saved secret keys, the list of deployed functions, the versions of its services. All of it can be read through
 * Supabase's Management API, so once a night (pg_cron 'rebuild-kit', 19:50 UTC = 02:50 Hanoi, before the 03:23
 * backup; migration 20261212013000) this reads it and stores one "kit" in public.ops_rebuild_kit. The backup then
 * carries it to Cloudflare with everything else. Admin > Fix it shows what was saved (ops_rebuild_kit_status).
 *
 * What is read (each part on its own: one that is refused is left out and named, the others are still saved):
 *   GET /v1/projects/{ref}/config/auth      sign-in settings, with every secret value replaced by "<set>"
 *   GET /v1/projects/{ref}/secrets          the NAMES of the saved keys (the value field is never read)
 *   GET /v1/projects/{ref}/functions        the deployed functions: slug, name, version, verify_jwt, status, when
 *   GET /v1/projects/{ref}/health           the sign-in service's version
 *   GET /v1/projects/{ref}                  region and the database build
 *   GET /v1/projects/{ref}/postgrest        the data service's settings
 *   GET /v1/projects/{ref}/config/storage   the file service's settings
 * and, from the project's own address with the service key: the sign-in service's version (/auth/v1/health), the
 * file service's (/storage/v1/version) and the data service's (the first lines of /rest/v1/).
 *
 * The key: the two Supabase access tokens the project already has, the Control center's first
 * (HEC_SUPABASE_MGMT_TOKEN, made on 9 Dec 2026 with "Project settings" only) and, for a part that one is refused,
 * the deploys' (HEC_MGMT_TOKEN, copied from GitHub by Actions > Database restart > give-key). A part both are
 * refused says "refused (403)" in Fix it. Neither key, nor anything Supabase wrote back on a refusal, is ever stored,
 * logged or answered.
 *
 * No secret value is ever stored: _lib/rebuild-kit.ts replaces them by name, then looks once more for anything
 * shaped like a key and, if it finds one, stores nothing that night and says where (the name, never the value).
 *
 * On our own server (_lib/app-host.ts) it answers 409 "not on this server" and reads nothing.
 *
 * Two callers: the timer (the schedule runner token, as storage-backup), and an admin from the app (to save a kit
 * now). Both get counts and problems back, never the kit.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { NOT_ON_THIS_SERVER, onOwnServer } from "../_lib/app-host.ts";
import { requireRole } from "../_lib/auth.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";
import { buildKit, fitKit, kitSummary, looksLikeSecret, PARTS, type Kit, type Part, type Read } from "../_lib/rebuild-kit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const REF = "aswgmbefikhsnhogtryv";
const MGMT = "https://api.supabase.com/v1";
const PATHS: Record<Part, string> = {
  auth: `/projects/${REF}/config/auth`,
  secrets: `/projects/${REF}/secrets`,
  functions: `/projects/${REF}/functions`,
  health: `/projects/${REF}/health?services=auth&timeout_ms=4000`,
  project: `/projects/${REF}`,
  postgrest: `/projects/${REF}/postgrest`,
  storage: `/projects/${REF}/config/storage`,
};

async function fetchWithin(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** One read of the Management API: the first key that is let in. A refusal's body is thrown away unread. */
async function manage(part: Part, tokens: string[]): Promise<Read> {
  if (tokens.length === 0) return { ok: false, status: null, why: "no_key" };
  let last: Read = { ok: false, status: null, why: "no_answer" };
  for (const token of tokens) {
    try {
      const r = await fetchWithin(`${MGMT}${PATHS[part]}`, { headers: { Authorization: `Bearer ${token}` } }, 12_000);
      if (r.ok) {
        try {
          return { ok: true, value: await r.json() };
        } catch {
          return { ok: false, status: r.status, why: "unreadable" };
        }
      }
      await r.body?.cancel().catch(() => {});
      last = { ok: false, status: r.status };
      if (r.status !== 401 && r.status !== 403) break; // the other key would hear the same
    } catch {
      last = { ok: false, status: null, why: "no_answer" }; // the next key doubles as a second try
    }
  }
  return last;
}

/** The start of an answer from the project's own address (at most `max` characters); null when it does not answer. */
async function own(url: string, key: string, path: string, max: number, accept = "application/json"): Promise<string | null> {
  try {
    const r = await fetchWithin(`${url}${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: accept } }, 10_000);
    if (!r.ok || !r.body) {
      await r.body?.cancel().catch(() => {});
      return null;
    }
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let out = "";
    while (out.length < max) {
      const { done, value } = await reader.read();
      if (done) break;
      out += dec.decode(value, { stream: true });
    }
    await reader.cancel().catch(() => {}); // the rest is not needed (the data service's description is long)
    return out.slice(0, max);
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  if (req.headers.get("x-schedule-runner-secret")) {
    if (!(await runnerSecretMatches(req, sb))) return json({ error: "Unauthorized" }, 401);
  } else {
    const gate = await requireRole(req, sb, ["admin"], corsHeaders, { allowServiceRole: false });
    if (gate instanceof Response) return gate;
  }

  // Our own server keeps these settings in files of its own, and the addresses above are the project we left.
  if (onOwnServer()) return json(NOT_ON_THIS_SERVER, 409);

  const tokens = [...new Set([Deno.env.get("HEC_SUPABASE_MGMT_TOKEN"), Deno.env.get("HEC_MGMT_TOKEN")]
    .map((t) => (t ?? "").trim()).filter((t) => t !== ""))];
  const [reads, authHealth, restPrefix, storageVersion] = await Promise.all([
    Promise.all(PARTS.map((p) => manage(p, tokens))),
    own(url, key, "/auth/v1/health", 2_000),
    own(url, key, "/rest/v1/", 16_000, "application/openapi+json"),
    own(url, key, "/storage/v1/version", 100, "text/plain"),
  ]);
  let authHealthBody: unknown = null;
  try { authHealthBody = authHealth ? JSON.parse(authHealth) : null; } catch { authHealthBody = null; }

  const built = buildKit({
    reads: Object.fromEntries(PARTS.map((p, i) => [p, reads[i]])) as Record<Part, Read>,
    authHealth: authHealthBody, restPrefix, storageVersion,
  });

  // Nothing is stored when anything still looks like a key, or when it cannot be made to fit: the night is written
  // down with an empty kit and the reason, so Fix it says so instead of showing an old kit as if it were fresh.
  let kit: Kit | null = null;
  let problems = built.problems;
  const leak = looksLikeSecret(built.kit);
  if (leak) {
    problems = [`not saved: ${leak}`, ...built.problems];
  } else {
    const fitted = fitKit(built.kit, built.problems);
    if (fitted) { kit = fitted.kit; problems = fitted.problems; }
    else problems = [...built.problems, "not saved: too large to keep"];
  }

  let note = await sb.rpc("ops_rebuild_kit_note", { p_kit: kit ?? {}, p_problems: problems });
  if (note.error && kit) {
    // The database refused the kit itself (it checks the size and looks for keys once more): write the night down
    // without it.
    console.error(`rebuild-kit: not saved (${String(note.error.message).slice(0, 200)})`);
    kit = null;
    problems = [...problems, "not saved: the database refused it"];
    note = await sb.rpc("ops_rebuild_kit_note", { p_kit: {}, p_problems: problems });
  }
  if (note.error) {
    console.error(`rebuild-kit: could not be written down (${String(note.error.message).slice(0, 200)})`);
    return json({ ok: false, error: "The copy could not be saved", problems }, 500);
  }
  const summary = kitSummary(kit, problems);
  console.log(`rebuild-kit: ${kit ? "saved" : "NOT saved"}; ${summary.auth_settings} sign-in settings, ${summary.secrets} key names, ` +
    `${summary.functions} functions; ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  return json({ ok: kit !== null, at: new Date().toISOString(), ...summary });
});
