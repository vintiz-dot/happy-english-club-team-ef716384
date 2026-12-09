// zalo-reports: sends each approved lesson report to the child's parents as a Zalo template message (ZNS), with a
// button to the child's reports (owner, 9 Dec 2026). Migration 20261209200000_zalo_lesson_reports.sql; the pure rules
// are in _lib/zalo-zns.ts.
//
// WHO MAY CALL (verify_jwt = true):
//   - the timer (pg_cron, every 5 minutes when there is work) with the schedule_runner token: action "run" only;
//   - an admin: "run" (Send waiting now), "connect" (the Zalo permission address), "finish" (the code Zalo sent
//     back), "test" (one message to the admin's own test number).
//
// WHAT "run" DOES. Renews the OA token when it is due (one renewal at a time, zalo_claim_refresh: the refresh token
// works once), then claims up to 20 waiting messages (zalo_report_claim decides test/live, numbers, turned-off
// families) and sends each, writing Zalo's answer back (zalo_report_done). A connection problem stops the run and
// puts every claimed message back to wait.
//
// NEVER: sends while the mode is off; sends a parent anything in test mode (test messages go to the test number
// only); keeps a token anywhere but zalo_oa.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireRole } from "../_lib/auth.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";
import {
  type SendResult, SEND_URL, TOKEN_URL, makePkce, permissionUrl, readSendAnswer, readTokenAnswer, reportLink, safeRedirect, sendBody,
  type SendJob,
} from "../_lib/zalo-zns.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-schedule-runner-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function readOa(sb: SupabaseClient) {
  const { data, error } = await sb.from("zalo_oa").select("*").eq("id", 1).maybeSingle();
  if (error) throw error;
  return data as Record<string, any> | null;
}

async function noteError(sb: SupabaseClient, why: string | null) {
  await sb.from("zalo_oa").update({ last_error: why ? why.slice(0, 500) : null, last_error_at: why ? new Date().toISOString() : null }).eq("id", 1);
}

async function askToken(appId: string, secret: string, form: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", secret_key: secret },
    body: new URLSearchParams({ app_id: appId, ...form }).toString(),
  });
  const body = await res.json().catch(() => ({}));
  return readTokenAnswer(body);
}

/** A usable access token, renewed when it ends within 3 hours (or when `force`). Null with the reason noted. */
async function accessToken(sb: SupabaseClient, force = false): Promise<string | null> {
  const oa = await readOa(sb);
  if (!oa?.refresh_token) return null;
  const left = oa.access_expires_at ? Date.parse(oa.access_expires_at) - Date.now() : -1;
  if (!force && oa.access_token && left > 3 * 3600 * 1000) return oa.access_token;

  const { data: claim, error } = await sb.rpc("zalo_claim_refresh");
  if (error) throw error;
  if (!claim) {
    // Another run is renewing it right now; the current token still works unless it has run out.
    return oa.access_token && left > 0 ? oa.access_token : null;
  }
  const got = await askToken(String(claim.app_id ?? ""), String(claim.app_secret ?? ""), {
    grant_type: "refresh_token", refresh_token: String(claim.refresh_token),
  });
  if ("error" in got) {
    await sb.from("zalo_oa").update({ refresh_claimed_until: null }).eq("id", 1);
    await noteError(sb, `The Zalo connection could not be renewed. ${got.error}. Press Connect Zalo again.`);
    return oa.access_token && left > 0 ? oa.access_token : null;
  }
  await sb.from("zalo_oa").update({ ...got, refresh_claimed_until: null, updated_at: new Date().toISOString() }).eq("id", 1);
  return got.access_token;
}

async function sendOne(token: string, templateId: string, job: SendJob): Promise<SendResult> {
  try {
    const res = await fetch(SEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", access_token: token },
      body: JSON.stringify(sendBody(job, templateId)),
    });
    const body = await res.json().catch(() => ({}));
    return readSendAnswer(res.status, body);
  } catch (e) {
    return { ok: false, msgId: "", retry: true, tokenProblem: false, why: `Could not reach Zalo (${String((e as Error)?.message ?? e).slice(0, 120)}). It will try again.` };
  }
}

async function run(sb: SupabaseClient) {
  const oa = await readOa(sb);
  if (!oa || oa.mode === "off") {
    if (oa?.refresh_token) await accessToken(sb); // keep the connection alive while reports are off
    return { sent: 0, failed: 0, note: "Zalo reports are off" };
  }
  let token = await accessToken(sb);
  const { data: jobs, error } = await sb.rpc("zalo_report_claim", { p_limit: 20 });
  if (error) throw error;
  const list = (Array.isArray(jobs) ? jobs : []) as SendJob[];
  let sent = 0, failed = 0, renewed = false;
  for (const job of list) {
    if (!token) {
      await sb.rpc("zalo_report_done", { p_id: job.id, p_ok: false, p_msg_id: null, p_error: "The Zalo connection is not working. Open Fix it and press Connect Zalo.", p_retry: true });
      continue;
    }
    let r = await sendOne(token, String(oa.template_id), job);
    if (!r.ok && r.tokenProblem && !renewed) {
      renewed = true;
      token = await accessToken(sb, true);
      if (token) r = await sendOne(token, String(oa.template_id), job);
    }
    if (r.ok) sent++; else if (!r.retry) failed++;
    await sb.rpc("zalo_report_done", {
      p_id: job.id, p_ok: r.ok, p_msg_id: r.ok ? r.msgId : null, p_error: r.ok ? null : r.why, p_retry: r.ok ? false : r.retry,
    });
  }
  if (list.length && sent > 0) await noteError(sb, null);
  return { sent, failed, claimed: list.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action ?? "run");

  try {
    if (await runnerSecretMatches(req, sb)) {
      if (action !== "run") return json({ error: "The timer may only run the queue" }, 403);
      return json(await run(sb));
    }
    const gate = await requireRole(req, sb, ["admin"], cors, { allowServiceRole: false });
    if (gate instanceof Response) return gate;

    if (action === "run") return json(await run(sb));

    if (action === "connect") {
      const oa = await readOa(sb);
      if (!oa?.app_id || !oa?.app_secret) return json({ error: "Enter the Zalo app's ID and secret key first" }, 400);
      const redirect = safeRedirect(body?.redirect);
      if (!redirect) return json({ error: "Open this from the app's Fix it page" }, 400);
      const { verifier, challenge } = await makePkce();
      const state = crypto.randomUUID().replace(/-/g, "");
      await sb.from("zalo_oa").update({
        oauth_state: state, oauth_verifier: verifier, oauth_redirect: redirect, oauth_started_at: new Date().toISOString(),
      }).eq("id", 1);
      return json({ url: permissionUrl(String(oa.app_id), redirect, challenge, state) });
    }

    if (action === "finish") {
      const oa = await readOa(sb);
      const code = typeof body?.code === "string" ? body.code.trim() : "";
      const state = typeof body?.state === "string" ? body.state.trim() : "";
      if (!oa?.oauth_state || !code || state !== oa.oauth_state) {
        return json({ error: "This Zalo answer does not match the last Connect Zalo. Press Connect Zalo again." }, 400);
      }
      if (!oa.oauth_started_at || Date.now() - Date.parse(oa.oauth_started_at) > 15 * 60 * 1000) {
        return json({ error: "That took more than 15 minutes. Press Connect Zalo again." }, 400);
      }
      const got = await askToken(String(oa.app_id), String(oa.app_secret), {
        grant_type: "authorization_code", code, code_verifier: String(oa.oauth_verifier ?? ""),
      });
      await sb.from("zalo_oa").update({ oauth_state: null, oauth_verifier: null }).eq("id", 1);
      if ("error" in got) {
        await noteError(sb, `Connecting Zalo failed. ${got.error}`);
        return json({ error: `Connecting Zalo failed. ${got.error}` }, 400);
      }
      const oaId = typeof body?.oa_id === "string" ? body.oa_id.slice(0, 40) : null;
      await sb.from("zalo_oa").update({
        ...got, oa_id: oaId, connected_at: new Date().toISOString(), connected_by: gate.userId,
        refresh_claimed_until: null, updated_at: new Date().toISOString(),
      }).eq("id", 1);
      await noteError(sb, null);
      return json({ ok: true });
    }

    if (action === "test") {
      const oa = await readOa(sb);
      if (!oa?.test_phone) return json({ error: "Enter your own number for test messages first" }, 400);
      if (!oa?.template_id) return json({ error: "Enter the approved template ID first" }, 400);
      const token = await accessToken(sb);
      if (!token) return json({ error: "Zalo is not connected. Press Connect Zalo first." }, 400);
      // The latest approved report's first child, so the test shows a real report.
      const { data: rep } = await sb.from("lesson_reports")
        .select("id, class_part, sessions(date, classes(name))")
        .order("approved_at", { ascending: false }).limit(1).maybeSingle();
      const { data: kid } = rep
        ? await sb.from("lesson_report_students").select("student_id, students(full_name)").eq("report_id", (rep as any).id).limit(1).maybeSingle()
        : { data: null };
      if (!rep || !kid) return json({ error: "There is no approved lesson report to test with yet" }, 400);
      const l: any = { ...(kid as any), lesson_reports: rep };
      const { data: link } = await sb.rpc("report_parent_link_token", { p_student: l.student_id });
      const lesson = l.lesson_reports?.class_part?.lesson ?? {};
      const d = String(l.lesson_reports?.sessions?.date ?? "");
      const job: SendJob = {
        id: crypto.randomUUID(),
        student_name: String(l.students?.full_name ?? "Học sinh"),
        class_name: String(l.lesson_reports?.sessions?.classes?.name ?? ""),
        lesson_date: /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : d,
        lesson_title: String(lesson.title_vi || lesson.title || ""),
        phone: String(oa.test_phone),
        token: String(link ?? ""),
      };
      const r = await sendOne(token, String(oa.template_id), job);
      if (!r.ok) {
        await noteError(sb, `Test message: ${r.why}`);
        return json({ error: r.why }, 400);
      }
      await noteError(sb, null);
      return json({ ok: true, link: reportLink(String(oa.link_base), job.token), student: job.student_name });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    const why = String((e as Error)?.message ?? e).slice(0, 300);
    await noteError(sb, `The sender stopped: ${why}`).catch(() => {});
    return json({ error: why }, 500);
  }
});
