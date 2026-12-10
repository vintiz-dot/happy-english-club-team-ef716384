/**
 * db-nightly-restart: restart the database server at night (owner, 8 Dec 2026: "Stay free, restart nightly").
 *
 * Called by pg_cron 'db-nightly-restart' (21:17 UTC = 04:17 Hanoi; migration 20261210090000) with the schedule
 * runner token. The free Nano server (0.5 GB) fills its swap during the day and froze on 8 Dec at 19:20 Hanoi; a
 * restart empties it (about 4 minutes offline).
 *
 * It does nothing:
 *   - outside 20:30-22:30 UTC (03:30-05:30 Hanoi), so a stray call in the day never takes the app down;
 *   - while a lesson is recording or uploading, or a Lark upload moved in the last 30 minutes (tries tomorrow).
 * Each night writes one row in public.ops_db_restarts (restarting / skipped / failed), shown in Admin > Fix it.
 *
 * The restart is Supabase's Management API (POST /v1/projects/{ref}/restart) with the access token in the function
 * secret HEC_MGMT_TOKEN, copied there from the GitHub secret SUPABASE_ACCESS_TOKEN by Actions > Database restart >
 * Run workflow, "give-key".
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";

const REF = "aswgmbefikhsnhogtryv";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await runnerSecretMatches(req, sb))) return json({ error: "Unauthorized" }, 401);

  const note = async (outcome: "restarting" | "skipped" | "failed", detail: string) => {
    await sb.from("ops_db_restarts").insert({ outcome, detail: detail.slice(0, 500) });
    return json({ outcome, detail });
  };

  const now = new Date();
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  if (minutes < 20 * 60 + 30 || minutes > 22 * 60 + 30) {
    return json({ outcome: "ignored", detail: "Only restarts between 03:30 and 05:30 Hanoi." });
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
