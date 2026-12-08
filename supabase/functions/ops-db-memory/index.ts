/**
 * ops-db-memory: the database server's memory, for Admin > Fix it (owner, 8 Dec 2026). Admins only.
 *
 * Reads Supabase's own metrics endpoint (Prometheus text, basic auth service_role + the service key) and returns
 * the four memory figures. Writes nothing. The words are made in the page (src/lib/ops/dbMemoryCheck.ts).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireRole } from "../_lib/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function pick(text: string, name: string): number | null {
  const hit = new RegExp(`^${name}(?:\\{[^}]*\\})?\\s+([0-9.eE+-]+)`, "m").exec(text);
  const n = hit ? Number(hit[1]) : NaN;
  return Number.isFinite(n) ? n : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(url, key);
  const gate = await requireRole(req, sb, ["admin"], corsHeaders, { allowServiceRole: false });
  if (gate instanceof Response) return gate;

  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15_000);
    const r = await fetch(`${url}/customer/v1/privileged/metrics`, {
      headers: { Authorization: `Basic ${btoa(`service_role:${key}`)}` },
      signal: ctl.signal,
    }).finally(() => clearTimeout(timer));
    if (!r.ok) return json({ error: `Supabase metrics answered ${r.status}` }, 502);
    const text = await r.text();
    const m = {
      memTotal: pick(text, "node_memory_MemTotal_bytes"),
      memAvailable: pick(text, "node_memory_MemAvailable_bytes"),
      swapTotal: pick(text, "node_memory_SwapTotal_bytes"),
      swapFree: pick(text, "node_memory_SwapFree_bytes"),
    };
    if (Object.values(m).some((v) => v == null)) return json({ error: "Supabase metrics had no memory figures" }, 502);
    return json({ memory: m, at: new Date().toISOString() });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 502);
  }
});
