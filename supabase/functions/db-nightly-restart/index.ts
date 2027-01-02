/**
 * db-nightly-restart: restart the database server at night (owner, 8 Dec 2026: "Stay free, restart nightly").
 *
 * Called by pg_cron 'db-nightly-restart' (21:17 UTC = 04:17 Hanoi; migration 20261210100000) with the schedule
 * runner token, OR externally by the Google Cloud Run worker (`x-cloud-run-worker-secret`) triggered by Cloud
 * Scheduler. The free Nano server (0.5 GB) fills its swap during the day and froze on 8 Dec and 13 Dec at ~19:55
 * Hanoi; a restart empties it (about 90s–4m offline) and applies tuned `shared_buffers = 96MB`.
 *
 * It does nothing:
 *   - on our own server (_lib/app-host.ts): it answers 409 "not on this server", writes no row and calls nobody;
 *   - outside 20:30-22:30 UTC (03:30-05:30 Hanoi), so a stray call in the day never takes the app down;
 *   - while the server borrows less than 400 MB of disk (swap) AND had a clean restart within the last 44 hours.
 *     (Previously 600 MB with no max-age caused 3 straight skipped nights at 411 -> 442 -> 455 MB before freezing.)
 *   - while a lesson is recording or uploading, or a Lark upload moved in the last 30 minutes (tries tomorrow).
 * Each night writes one row in public.ops_db_restarts (restarting / skipped / failed), shown in Admin > Fix it.
 *
 * The restart is Supabase's Management API (POST /v1/projects/{ref}/restart) with the access token in the function
 * secret HEC_MGMT_TOKEN, copied there from the GitHub secret SUPABASE_ACCESS_TOKEN by Actions > Database restart >
 * Run workflow, "give-key".
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { NOT_ON_THIS_SERVER, onOwnServer } from "../_lib/app-host.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";

const REF = "aswgmbefikhsnhogtryv";
/** Restart at 04:17 Hanoi whenever swap reaches 400 MB, or after 44 hours since the last restart. */
const SWAP_RESTART_MB = 400;
const MAX_HOURS_BETWEEN_RESTARTS = 44;

function workerSecretMatches(req: Request): boolean {
  const expected = Deno.env.get("HEC_CLOUD_RUN_SECRET");
  const presented = req.headers.get("x-cloud-run-worker-secret");
  if (!expected || !presented || expected.length !== presented.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ presented.charCodeAt(i);
  return diff === 0;
}

function pick(text: string, name: string): number | null {
  const hit = new RegExp(`^${name}(?:\\{[^}]*\\})?\\s+([0-9.eE+-]+)`, "m").exec(text);
  const n = hit ? Number(hit[1]) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** MB of swap in use, or null when the metrics cannot be read (then the restart goes ahead). */
async function swapUsedMb(): Promise<number | null> {
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const r = await fetch(`${url}/customer/v1/privileged/metrics`, {
      headers: { Authorization: `Basic ${btoa(`service_role:${key}`)}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) return null;
    const t = await r.text();
    const total = pick(t, "node_memory_SwapTotal_bytes");
    const free = pick(t, "node_memory_SwapFree_bytes");
    return total == null || free == null ? null : Math.round(Math.max(0, total - free) / 1048576);
  } catch {
    return null;
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const authorized = workerSecretMatches(req) || (await runnerSecretMatches(req, sb));
  if (!authorized) return json({ error: "Unauthorized" }, 401);
  // Our own server has the memory it needs and no such restart; the address below is the project we left.
  if (onOwnServer()) return json(NOT_ON_THIS_SERVER, 409);

  const note = async (outcome: "restarting" | "skipped" | "failed", detail: string) => {
    await sb.from("ops_db_restarts").insert({ outcome, detail: detail.slice(0, 500) });
    return json({ outcome, detail });
  };

  const now = new Date();
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  if (minutes < 20 * 60 + 30 || minutes > 22 * 60 + 30) {
    return json({ outcome: "ignored", detail: "Only restarts between 03:30 and 05:30 Hanoi." });
  }

  // Check both current swap AND how long since the last actual nightly restart.
  // Skipping 3 nights in a row at 411 -> 442 -> 455 MB let memory drift into an evening freeze.
  const [swapMb, lastRestartRes] = await Promise.all([
    swapUsedMb(),
    sb.from("ops_db_restarts").select("at").eq("outcome", "restarting").order("at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const lastRestartMs = lastRestartRes.data?.at ? Date.parse(String(lastRestartRes.data.at)) : 0;
  const hoursSinceRestart = lastRestartMs ? (now.getTime() - lastRestartMs) / 3.6e6 : Infinity;
  const overdue = hoursSinceRestart >= MAX_HOURS_BETWEEN_RESTARTS;

  if (!overdue && swapMb != null && swapMb < SWAP_RESTART_MB) {
    return await note(
      "skipped",
      `Not needed: ${swapMb} MB swap (threshold ${SWAP_RESTART_MB} MB) and last restart was ${Math.round(hoursSinceRestart)}h ago.`,
    );
  }

  const twoHoursAgo = new Date(now.getTime() - 2 * 3.6e6).toISOString();
  const halfHourAgo = new Date(now.getTime() - 30 * 60e3).toISOString();
  const rec = await sb.from("class_recordings").select("id", { count: "exact", head: true })
    .in("status", ["recording", "uploading"]).gt("updated_at", twoHoursAgo);
  const lark = await sb.from("lark_raw_uploads").select("id", { count: "exact", head: true })
    .in("state", ["uploading", "processing"]).gt("updated_at", halfHourAgo);
  if (rec.error || lark.error) {
    // A database that cannot answer this is what the restart is for: go ahead.
  } else if ((rec.count ?? 0) + (lark.count ?? 0) > 0) {
    return await note("skipped", "A lesson was recording or a Lark upload was moving. Trying again tomorrow night.");
  }

  const token = Deno.env.get("HEC_MGMT_TOKEN");
  if (!token) return await note("failed", "The restart key is missing: run Actions > Database restart with give-key.");

  // Write the row first: once the restart starts, the database goes away for a few minutes.
  await sb.from("ops_db_restarts").insert({ outcome: "restarting", detail: "Nightly restart asked of Supabase." });
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/restart`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }) as unknown as Response);
  if (!r.ok) {
    const why = `Supabase refused the restart (${r.status}): ${(await r.text()).slice(0, 200)}`;
    return await note("failed", why);
  }
  return json({ outcome: "restarting" });
});
