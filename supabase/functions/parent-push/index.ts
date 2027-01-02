// parent-push: each approved lesson report pings the phones of the child's parents who turned alerts on, free
// (owner, 9 Dec 2026, card "Free: family page + phone alerts"). Migration 20261209230000_parent_push_alerts.sql;
// the encryption and VAPID signing are in _lib/web-push.ts, the alert's words in _lib/parent-alert.ts.
//
// WHO MAY CALL (verify_jwt = true, so the app's public key at least):
//   - anyone (the parent page): "key" - the school's public VAPID key, made the first time it is asked;
//   - the timer (pg_cron, every minute when an alert waits) with the schedule_runner token: "run" only;
//   - an admin: "run" (Send waiting now) and "test" (one alert to the phones of one child, to check a parent's setup
//     or the owner's own phone).
//
// LESSON MESSAGES (2 Jan 2027, 20270102061000_lesson_change_alerts.sql, 20270102062000_lesson_reminder.sql): "run" also
// sends what waits in lesson_notice_sends for phones: a lesson cancelled, put back or moved, and the evening reminder.
// Both start Off. Before that migration is in, lesson_notice_claim is not there: nothing else changes.
//
// NEVER: posts to an address that is not a push service (the table refuses others, and allowedEndpoint checks again);
// hands out the private key.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireRole } from "../_lib/auth.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";
import { allowedEndpoint, makeVapidKeys, sendPush, type VapidKeys } from "../_lib/web-push.ts";
import { pushPayload, type AlertPayload } from "../_lib/parent-alert.ts";
import { lessonNoticeAlert, type LessonNoticeItem } from "../_lib/lesson-notice-text.ts";
import { noteSent } from "../_lib/note-sent.ts";

const SUBJECT = "https://hanoienglish.com";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-schedule-runner-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** The school's key pair, made once. Two first callers at once: one insert wins, both read it back. */
async function keys(sb: SupabaseClient): Promise<VapidKeys> {
  const read = async () => {
    const { data, error } = await sb.from("parent_push_keys").select("public_key, private_jwk").eq("id", 1).maybeSingle();
    if (error) throw error;
    return data ? { publicKey: String(data.public_key), privateJwk: data.private_jwk as JsonWebKey } : null;
  };
  const have = await read();
  if (have) return have;
  const made = await makeVapidKeys();
  await sb.from("parent_push_keys").upsert({ id: 1, public_key: made.publicKey, private_jwk: made.privateJwk },
    { onConflict: "id", ignoreDuplicates: true });
  const now = await read();
  if (!now) throw new Error("The alert key could not be saved");
  return now;
}

interface Sub { id: string; endpoint: string; p256dh: string; auth: string }
interface Job { id: string; report_id: string; student_name: string; class_name: string; lesson_date: string; token: string; subs: Sub[] }

/** One alert to every phone of one child. */
async function deliver(k: VapidKeys, subs: Sub[], payload: AlertPayload) {
  const ok: string[] = [], gone: string[] = [], bad: string[] = [];
  let retry = false;
  const why: string[] = [];
  await Promise.all(subs.map(async (s) => {
    if (!allowedEndpoint(s.endpoint)) { gone.push(s.id); return; }
    const r = await sendPush(s, payload, k, SUBJECT);
    if (r.outcome === "ok") ok.push(s.id);
    else if (r.outcome === "gone") gone.push(s.id);
    else {
      bad.push(s.id);
      if (r.outcome === "retry") retry = true;
      why.push(`${new URL(s.endpoint).hostname} ${r.status || "network"}${r.detail ? `: ${r.detail}` : ""}`);
    }
  }));
  return { ok, gone, bad, retry, error: why.join("; ").slice(0, 500) || null };
}

async function run(sb: SupabaseClient) {
  const { data, error } = await sb.rpc("parent_push_claim", { p_limit: 20 });
  if (error) throw error;
  const jobs = (data ?? []) as Job[];
  if (!jobs.length) return { claimed: 0, sent: 0, failed: 0 };
  const k = await keys(sb);
  let sent = 0, failed = 0;
  for (const j of jobs) {
    const payload = pushPayload({ studentName: j.student_name, className: j.class_name, lessonDate: j.lesson_date, token: j.token, reportId: j.report_id });
    const r = await deliver(k, j.subs, payload);
    // Retry only when no phone took it: a retry would ping the phones that already did.
    await noteSent(() => sb.rpc("parent_push_done", {
      p_id: j.id, p_ok: r.ok, p_gone: r.gone, p_bad: r.bad, p_error: r.error, p_retry: r.ok.length === 0 && r.retry,
    }), `parent-push ${j.id}`);
    r.ok.length ? sent++ : failed++;
  }
  return { claimed: jobs.length, sent, failed };
}

interface NoticeJob { id: string; kind: "change" | "reminder"; student_name: string; items: LessonNoticeItem[]; token: string; to: Sub[] }

async function runLessonNotices(sb: SupabaseClient) {
  const { data, error } = await sb.rpc("lesson_notice_claim", { p_channel: "phone", p_limit: 40 });
  const jobs = (error ? [] : data ?? []) as NoticeJob[];
  let sent = 0, failed = 0;
  const k = jobs.length ? await keys(sb) : null;
  for (const j of jobs) {
    const r = await deliver(k!, j.to, lessonNoticeAlert({ id: j.id, kind: j.kind, studentName: j.student_name, items: j.items, token: j.token }));
    await noteSent(() => sb.rpc("lesson_notice_done", {
      p_id: j.id, p_ok: r.ok, p_gone: r.gone, p_bad: r.bad, p_error: r.error, p_retry: r.ok.length === 0 && r.retry,
    }), `lesson message ${j.id}`);
    r.ok.length ? sent++ : failed++;
  }
  return { claimed: jobs.length, sent, failed };
}

/** Reports first; a fault there does not hold back a cancelled lesson. */
async function runAll(sb: SupabaseClient) {
  let reports: Awaited<ReturnType<typeof run>> | null = null, fault: unknown = null;
  try { reports = await run(sb); } catch (e) { fault = e; }
  const lessons = await runLessonNotices(sb);
  if (!reports) throw fault;
  return { ...reports, lessons };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action ?? "");

  try {
    if (action === "key") return json({ key: (await keys(sb)).publicKey });

    if (await runnerSecretMatches(req, sb)) {
      if (action !== "run") return json({ error: "The timer may only run the queue" }, 403);
      return json(await runAll(sb));
    }
    const gate = await requireRole(req, sb, ["admin"], cors, { allowServiceRole: false });
    if (gate instanceof Response) return gate;

    if (action === "run") return json(await runAll(sb));

    if (action === "test") {
      const student = typeof body?.student_id === "string" ? body.student_id : "";
      if (!/^[0-9a-f-]{36}$/i.test(student)) return json({ error: "Pick a child" }, 400);
      const { data: kid } = await sb.from("students").select("full_name").eq("id", student).maybeSingle();
      const { data: subs } = await sb.from("parent_push_subs").select("id, endpoint, p256dh, auth").eq("student_id", student);
      const { data: link } = await sb.from("report_parent_links").select("token").eq("student_id", student).maybeSingle();
      if (!kid || !link?.token) return json({ error: "This child has no page yet" }, 400);
      if (!subs?.length) return json({ error: "No phone has turned on alerts for this child yet" }, 400);
      const name = String(kid.full_name ?? "");
      const r = await deliver(await keys(sb), subs as Sub[], {
        title: `Thử thông báo · ${name}`,
        body: "Happy English Club: thông báo đã bật. Khi có báo cáo buổi học mới, phụ huynh sẽ nhận tin như thế này.",
        url: `/r/${link.token}`,
        tag: `test-${student}`,
      });
      if (r.gone.length) await sb.from("parent_push_subs").delete().in("id", r.gone);
      return json({ ok: r.ok.length > 0, phones: subs.length, reached: r.ok.length, dropped: r.gone.length, error: r.error });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e).slice(0, 300) }, 500);
  }
});
