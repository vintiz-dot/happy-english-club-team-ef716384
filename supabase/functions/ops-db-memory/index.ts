/**
 * ops-db-memory: the database server's memory, for Admin > Fix it (owner, 8 Dec 2026).
 *
 * Reads Supabase's own metrics endpoint (Prometheus text, basic auth service_role + the service key). Two callers:
 *   - an admin (the Fix it page, once a minute while it is open): gets the figures and when they were read. Writes
 *     nothing. The words are made in the page (src/lib/ops/dbMemoryCheck.ts).
 *   - the timer (pg_cron 'ops-db-memory-sample', twice an hour, with the schedule runner token) with
 *     {"action":"sample"}: the figures are added to public.ops_db_memory_samples (20261210140000), which keeps 30
 *     days. Supabase's own charts keep one day on the free plan, so without this nobody can see how the memory
 *     filled up before a freeze (owner, 10 Dec 2026).
 * Every reading also leaves one line in the function's log (megabytes only).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireRole } from "../_lib/auth.ts";
import { memoryFigures, memoryLogLine, type MemoryFigures } from "../_lib/db-memory.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function read(url: string, key: string): Promise<MemoryFigures | string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(`${url}/customer/v1/privileged/metrics`, {
      headers: { Authorization: `Basic ${btoa(`service_role:${key}`)}` },
      signal: ctl.signal,
    });
    if (!r.ok) return `Supabase metrics answered ${r.status}`;
    return memoryFigures(await r.text()) ?? "Supabase metrics had no memory figures";
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(url, key);

  // The timer: keep one reading.
  if (req.headers.get("x-schedule-runner-secret")) {
    if (!(await runnerSecretMatches(req, sb))) return json({ error: "Unauthorized" }, 401);
    const m = await read(url, key);
    if (typeof m === "string") {
      console.error(`db-memory sample failed: ${m}`);
      return json({ error: m }, 502);
    }
    console.log(memoryLogLine(m));
    const { error } = await sb.rpc("ops_db_memory_note", {
      p_mem_total: Math.round(m.memTotal), p_mem_available: Math.round(m.memAvailable),
      p_swap_total: Math.round(m.swapTotal), p_swap_free: Math.round(m.swapFree),
      p_committed: m.committed == null ? null : Math.round(m.committed),
      p_commit_limit: m.commitLimit == null ? null : Math.round(m.commitLimit),
    });
    if (error) {
      console.error(`db-memory sample not saved: ${error.message}`);
      return json({ error: "The reading could not be saved" }, 500);
    }
    return json({ ok: true });
  }

  const gate = await requireRole(req, sb, ["admin"], corsHeaders, { allowServiceRole: false });
  if (gate instanceof Response) return gate;
  const m = await read(url, key);
  if (typeof m === "string") return json({ error: m }, 502);
  console.log(memoryLogLine(m));
  return json({ memory: m, at: new Date().toISOString() });
});
