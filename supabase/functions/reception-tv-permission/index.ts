/**
 * reception-tv-permission: keeps the reception TV's permission to run our display, without the laptop
 * (owner, 11 Dec 2026: "Yes. ... if that option was available why didn't you do it from the first time").
 *
 * The TV runs the display in LG's Developer Mode, which lasts 50 hours from each renewal. The laptop's helper
 * hands the TV's session code to reception-feed (op "permission") whenever it reads it; this function sends LG
 * the renewal with that code. Two callers:
 *   - the timer (pg_cron 'reception-tv-permission', twice a day, with the schedule runner token);
 *   - an admin, from Admin > Fix it ("Renew now"), with {"action":"renew"}.
 * Both do the same thing and leave the outcome in public.reception_tv_permission (20261211161500), which Fix it
 * reads. The code itself is in public.reception_tv_permission_code: server only, never logged, never returned.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireRole } from "../_lib/auth.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";
import { cleanCode, readAnswer, renewUrl, rowAfter, type RenewAnswer } from "../_lib/tv-permission.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function askLg(code: string): Promise<RenewAnswer> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20_000);
  try {
    const r = await fetch(renewUrl(code), { signal: ctl.signal });
    return readAnswer(r.status, await r.text());
  } catch (e) {
    // never the address: it carries the code
    const name = e instanceof Error ? e.name : "error";
    return { ok: false, refused: false, why: name === "AbortError" ? "LG's server did not answer in 20 seconds" : "LG's server could not be reached" };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const timer = !!req.headers.get("x-schedule-runner-secret");
  if (timer) {
    if (!(await runnerSecretMatches(req, sb))) return json({ error: "Unauthorized" }, 401);
  } else {
    const gate = await requireRole(req, sb, ["admin"], corsHeaders, { allowServiceRole: false });
    if (gate instanceof Response) return gate;
    const body = await req.json().catch(() => ({}));
    if (body?.action !== "renew") return json({ error: "Unknown action" }, 400);
  }

  const { data: kept, error: readErr } = await sb.from("reception_tv_permission_code").select("code").eq("id", true).maybeSingle();
  if (readErr) {
    console.error(`tv permission: the code could not be read: ${readErr.message}`);
    return json({ error: "The TV's code could not be read" }, 500);
  }
  const code = cleanCode(kept?.code);
  if (!code) {
    // Nothing to renew with yet: the laptop has not been on the TV's Wi-Fi since this was built.
    console.log("tv permission: no code yet");
    return json({ ok: false, waiting: true });
  }

  const answer = await askLg(code);
  const now = new Date().toISOString();
  const { error: saveErr } = await sb.from("reception_tv_permission").upsert({ id: true, ...rowAfter(answer, now) });
  if (saveErr) console.error(`tv permission: outcome not saved: ${saveErr.message}`);
  console.log(answer.ok ? `tv permission: renewed (${timer ? "timer" : "admin"})` : `tv permission: not renewed: ${answer.why}`);
  return json(answer.ok ? { ok: true, at: now } : { ok: false, refused: answer.refused === true, why: answer.why ?? "The renewal did not go through" }, 200);
});
