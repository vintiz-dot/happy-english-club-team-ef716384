// zalo-bot: approved lesson reports reach parents on Zalo through the school's free Zalo Bot (owner, 10 Dec 2026).
// Migration 20261210180000_zalo_bot_reports.sql keeps the state; the words are in _lib/zalo-bot-text.ts.
// Zalo Bot Platform: https://docs.zaloplatforms.com/docs/BOT (read 10 Dec 2026). Calls are
// POST https://bot-api.zaloplatforms.com/bot<TOKEN>/<method> with a JSON body, answered {ok, result | error_code,
// description}.
//
// WHO MAY CALL (verify_jwt = false, because Zalo sends no session):
//   - ZALO, when a person writes to a bot: it sends the secret we gave it at setWebhook in the header
//     X-Bot-Api-Secret-Token. The secret must equal one bot's (compared without stopping early); anything else is
//     403 and nothing is kept. An 8-digit code connects that chat to a child (zalo_bot_message decides, in SQL).
//   - the timer (pg_cron, every minute when a message waits) with the schedule_runner token: "run" only;
//   - an admin (a real session, checked here): "connect" (token typed on Fix it: checked with getMe, then the
//     webhook is set), "disconnect", "check" (Zalo calls our address and says what it got), "test" (one message to
//     the admin's own chat), "run" (Send waiting now).
//
// TEACHERS TOO (lesson packs, owner 10 Dec 2026, migration 20261210200000_lesson_packs.sql): a teacher connects their
// own Zalo with their own 8-digit code (asked of lesson_pack_zalo_message BEFORE the parents' function, so a teacher's
// code is never counted as a parent's wrong try), and "run" also sends what waits for teachers: each lesson's run
// sheet the evening before and a note when its papers were printed or were not (_lib/lesson-pack-run-sheet.ts, the
// same file the page runs). The lesson's slides are read from the website's own static files (/lesson-pack/*.json,
// written at build); when they cannot be read the message still goes, with the link. These go to teachers whatever
// the parents' mode is: the switch for them is lesson_pack_settings.teacher_zalo.
//
// NEVER: writes to a chat that did not write to the bot first (Zalo refuses it anyway); hands a token or a secret
// back to the browser; sends to parents while the mode is not "on".

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { keysMatch, requireRole } from "../_lib/auth.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";
import { reportMessage, replyText, sendOutcome, testMessage, type ReplyKind } from "../_lib/zalo-bot-text.ts";
import {
  buildRunSheet, packLink, printNoteText, runSheetText, staffReplyText, suggestDeck,
  type DeckOutline, type PackCatalog, type PackData, type Suggestion,
} from "../_lib/lesson-pack-run-sheet.ts";

const API = "https://bot-api.zaloplatforms.com/bot";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-schedule-runner-secret",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

interface ZaloAnswer { status: number; ok: boolean; result: any; code: number | null; why: string }

/** One call to Zalo. Never throws: a network fault is status 0. The token is never put in an error text. */
async function zalo(token: string, method: string, params: Record<string, unknown> = {}): Promise<ZaloAnswer> {
  try {
    const res = await fetch(`${API}${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null);
    const ok = res.ok && body?.ok === true;
    return {
      status: res.status, ok, result: body?.result ?? null,
      code: typeof body?.error_code === "number" ? body.error_code : null,
      why: ok ? "" : String(body?.description ?? `Zalo answered ${res.status}`).slice(0, 200),
    };
  } catch (e) {
    return { status: 0, ok: false, result: null, code: null, why: `Zalo could not be reached (${String((e as Error)?.name ?? "network")})` };
  }
}

interface Bot { id: number; token: string | null; secret: string | null }

async function bots(sb: SupabaseClient): Promise<Bot[]> {
  const { data, error } = await sb.from("zalo_bots").select("id, token, secret").order("id");
  if (error) throw error;
  return (data ?? []) as Bot[];
}

async function noteError(sb: SupabaseClient, bot: number, why: string | null) {
  await sb.from("zalo_bots").update(why
    ? { last_error: why.slice(0, 500), last_error_at: new Date().toISOString() }
    : { last_error: null, last_error_at: null }).eq("id", bot);
}

/** Send one text; counts it against the month when Zalo took it. */
async function say(sb: SupabaseClient, bot: Bot, chatId: string, text: string) {
  const a = await zalo(bot.token!, "sendMessage", { chat_id: chatId, text });
  const outcome = sendOutcome(a.status, a.ok, a.code);
  if (outcome === "ok") await sb.rpc("zalo_bot_count", { p_bot: bot.id, p_n: 1 });
  else if (outcome === "quota") await noteError(sb, bot.id, "Zalo refused a message: this month's free messages are used up, or too many were sent at once.");
  else if (outcome === "token") await noteError(sb, bot.id, "Zalo no longer accepts this bot's token. Connect the bot again with a new token.");
  return { outcome, why: a.why };
}

// ------------------------------------------------------------------ Zalo -> us

async function webhook(req: Request, sb: SupabaseClient, presented: string): Promise<Response> {
  let mine: Bot | null = null;
  for (const b of await bots(sb)) {
    // every bot is compared, so the time taken does not say which one matched
    if (b.token && b.secret && keysMatch(presented, b.secret) && !mine) mine = b;
  }
  if (!mine) return json({ ok: false }, 403);

  // From here on Zalo always gets 200: a fault of ours must not make it send the same message again and again.
  try {
    const body = await req.json().catch(() => null);
    const u = body?.result ?? body ?? {};
    const m = u?.message;
    const chatId = typeof m?.chat?.id === "string" || typeof m?.chat?.id === "number" ? String(m.chat.id) : "";
    const chatType = String(m?.chat?.chat_type ?? "PRIVATE").toUpperCase();
    // Zalo's own check of the address, a group, another bot: nothing to do.
    if (!m || !chatId || chatType !== "PRIVATE" || m?.from?.is_bot === true) return json({ ok: true });

    const text = String(u?.event_name ?? "") === "message.text.received" ? String(m?.text ?? "").slice(0, 500) : "";
    const who = String(m?.from?.display_name ?? "").slice(0, 120);
    // A teacher's own code, or a connected teacher saying stop? (Before the lesson packs migration is in, the
    // function is not there: the error is passed over and the parents' function decides as before.)
    if (text) {
      const staff = await sb.rpc("lesson_pack_zalo_message", { p_bot: mine.id, p_chat: chatId, p_name: who, p_text: text });
      const s = (staff.error ? null : staff.data) as { handled?: boolean; reply?: string; name?: string | null } | null;
      if (s?.handled === true && (s.reply === "staff_linked" || s.reply === "staff_stopped")) {
        await say(sb, mine, chatId, staffReplyText(s.reply, s.name));
        return json({ ok: true });
      }
    }
    const { data, error } = await sb.rpc("zalo_bot_message", {
      p_bot: mine.id, p_chat: chatId, p_name: who, p_text: text,
    });
    if (error) throw error;
    const r = (data ?? {}) as { reply?: ReplyKind; send?: boolean; names?: string[]; left?: number };
    const words = r.send === true ? replyText(r.reply ?? "none", r.names ?? [], Number(r.left ?? 0)) : "";
    if (words) await say(sb, mine, chatId, words);
  } catch (e) {
    await noteError(sb, mine.id, `A message to the bot could not be handled: ${String((e as Error)?.message ?? e)}`.slice(0, 500)).catch(() => {});
  }
  return json({ ok: true });
}

// ------------------------------------------------------------------ the queue

interface Chat { id: string; bot: number; chat_id: string }
interface Job {
  id: string; student_name: string; class_name: string; lesson_date: string; lesson_title: string;
  points: number; clips: number; link: string; mode: string; chats: Chat[];
}

// ------------------------------------------------------------------ teachers: run sheets and printing notes

/** One of the website's own lesson files; null when it cannot be read (the address answers a page, a fault, late). */
async function siteJson<T>(base: string, path: string): Promise<T | null> {
  try {
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(base)) return null;
    const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!res.ok || !/json/i.test(res.headers.get("content-type") ?? "")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface StaffJob { id: string; kind: "evening" | "print"; session_id: string; bot: number; chat: string; chat_id: string; data: PackData | null }

async function staffText(j: StaffJob, catalogs: Map<string, PackCatalog | null>): Promise<string> {
  const d = j.data!;
  const base = String(d.settings?.site_base || "https://user.hanoienglish.com").replace(/\/+$/, "");
  const link = packLink(base, j.session_id);
  if (j.kind === "print") return printNoteText(d, link);
  if (!catalogs.has(base)) catalogs.set(base, await siteJson<PackCatalog>(base, "/lesson-pack/catalog.json"));
  const catalog = catalogs.get(base) ?? null;
  const suggestion: Suggestion = suggestDeck(d.deck, catalog);
  const outline = suggestion.deckId && /^[a-z0-9-]{1,80}$/.test(suggestion.deckId)
    ? await siteJson<DeckOutline>(base, `/lesson-pack/decks/${suggestion.deckId}.json`) : null;
  const usable = outline && outline.id === suggestion.deckId && Array.isArray(outline.steps) ? outline : null;
  // No outline: the sheet has no plan. Its reason is the rule's own (end of the book, nothing known) unless the site's
  // files simply could not be read, which is said as that and not as "the app cannot tell which lesson comes next".
  const unread = !usable && (!catalog || !!suggestion.deckId);
  const shown: Suggestion = usable ? suggestion : { deckId: null, why: suggestion.why === "book_end" ? "book_end" : "none", after: suggestion.after };
  const sheet = buildRunSheet(d, usable, shown);
  if (unread) sheet.lessonNote = "The lesson's plan could not be read just now. It is on the page.";
  return runSheetText(sheet, { link, printMode: d.settings.print_mode, printMinutesBefore: d.settings.print_minutes_before });
}

/** What waits for teachers. Before the lesson packs migration is in there is nothing to do. */
async function runStaff(sb: SupabaseClient, byId: Map<number, Bot>) {
  const { data, error } = await sb.rpc("lesson_pack_claim_sends", { p_limit: 20 });
  if (error) return { claimed: 0, sent: 0, failed: 0 };
  const jobs = (data ?? []) as StaffJob[];
  const catalogs = new Map<string, PackCatalog | null>();
  let sent = 0, failed = 0;
  for (const j of jobs) {
    let outcome = "bad", why: string | null = null;
    try {
      const bot = byId.get(j.bot);
      if (!bot?.token) why = "The bot is not connected";
      else if (!j.data?.session) why = "The lesson is not in the timetable any more";
      else {
        const r = await say(sb, bot, String(j.chat_id), await staffText(j, catalogs));
        outcome = r.outcome === "ok" ? "ok" : r.outcome === "gone" ? "gone" : r.outcome === "retry" || r.outcome === "quota" ? "retry" : "bad";
        why = r.outcome === "ok" ? null : r.outcome === "gone" ? "Zalo will not deliver: the teacher removed or blocked the bot"
          : r.outcome === "quota" ? "This month's free messages are used up, or too many at once" : r.why;
      }
    } catch (e) {
      outcome = "retry";
      why = String((e as Error)?.message ?? e).slice(0, 300);
    }
    await sb.rpc("lesson_pack_send_done", { p_id: j.id, p_outcome: outcome, p_error: why });
    outcome === "ok" ? sent++ : failed++;
  }
  return { claimed: jobs.length, sent, failed };
}

async function run(sb: SupabaseClient) {
  const parents = await runParents(sb);
  const staff = await runStaff(sb, new Map((await bots(sb)).map((b) => [b.id, b])));
  return { ...parents, staff };
}

async function runParents(sb: SupabaseClient) {
  const { data, error } = await sb.rpc("zalo_bot_claim", { p_limit: 20 });
  if (error) throw error;
  const jobs = (data ?? []) as Job[];
  if (!jobs.length) return { claimed: 0, sent: 0, failed: 0 };
  const byId = new Map((await bots(sb)).map((b) => [b.id, b]));
  let sent = 0, failed = 0;
  for (const j of jobs) {
    const text = reportMessage({
      studentName: j.student_name, className: j.class_name, lessonDate: j.lesson_date, lessonTitle: j.lesson_title,
      points: Number(j.points) || 0, clips: Number(j.clips) || 0, link: j.link,
    });
    const ok: string[] = [], gone: string[] = [], bad: string[] = [];
    let retry = false;
    const why: string[] = [];
    for (const c of j.chats) {
      const bot = byId.get(c.bot);
      if (!bot?.token) { bad.push(c.id); why.push("The bot is not connected"); continue; }
      const r = await say(sb, bot, c.chat_id, text);
      if (r.outcome === "ok") ok.push(c.id);
      else if (r.outcome === "gone") { gone.push(c.id); why.push("The parent removed or blocked the bot"); }
      else {
        bad.push(c.id);
        if (r.outcome === "retry" || r.outcome === "quota") retry = true;
        why.push(r.outcome === "quota" ? "This month's free messages are used up, or too many at once" : r.why);
      }
    }
    // Retry only when no chat took it: a retry would write again to the chats that already did.
    const { error: e } = await sb.rpc("zalo_bot_done", {
      p_id: j.id, p_ok: ok, p_gone: gone, p_bad: bad,
      p_error: [...new Set(why)].join("; ").slice(0, 500) || null, p_retry: ok.length === 0 && retry,
    });
    if (e) throw e;
    ok.length ? sent++ : failed++;
  }
  return { claimed: jobs.length, sent, failed };
}

// ------------------------------------------------------------------ admin

function randomSecret(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const botNo = (v: unknown): number | null => (v === 1 || v === 2 || v === 3 ? v : null);

async function connect(sb: SupabaseClient, body: any) {
  const id = botNo(body?.bot);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!id) return json({ error: "Pick bot 1, 2 or 3" }, 400);
  if (token.length < 10 || token.length > 400 || /\s/.test(token)) return json({ error: "Paste the Bot Token exactly as Zalo sent it" }, 400);

  const me = await zalo(token, "getMe");
  if (!me.ok) {
    return json({ error: me.status === 0 ? me.why : `Zalo did not accept this token (${me.why}). Copy it again from the message Zalo sent you.` }, 400);
  }
  const others = (await bots(sb)).filter((b) => b.id !== id && b.token === token);
  if (others.length) return json({ error: `This token is already connected as bot ${others[0].id}` }, 400);

  // A DIFFERENT bot in this place: the people who wrote to the old bot never wrote to this one, so Zalo would refuse
  // every message to them. They are forgotten (their children's connections with them) and connect again by code.
  const newBotId = String(me.result?.id ?? "").slice(0, 60) || null;
  const { data: before } = await sb.from("zalo_bots").select("bot_id").eq("id", id).maybeSingle();
  if (before?.bot_id && newBotId && before.bot_id !== newBotId) {
    const { error: wipeErr } = await sb.from("zalo_bot_chats").delete().eq("bot", id);
    if (wipeErr) throw wipeErr;
  }

  // The secret is saved BEFORE Zalo is told the address: Zalo checks the address at once, with the secret.
  const secret = randomSecret();
  const name = typeof body?.name === "string" && body.name.trim() ? body.name.trim().slice(0, 80)
    : String(me.result?.display_name ?? me.result?.account_name ?? "").slice(0, 80) || null;
  const { error: saveErr } = await sb.from("zalo_bots").update({
    token, secret, bot_id: newBotId,
    account_name: String(me.result?.account_name ?? "").slice(0, 120) || null,
    display_name: name, connected_at: new Date().toISOString(), webhook_ok: null, webhook_hint: null,
    last_error: null, last_error_at: null, updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (saveErr) throw saveErr;

  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/zalo-bot`;
  const hook = await zalo(token, "setWebhook", { url, secret_token: secret });
  const v = hook.result?.verification;
  const okHook = hook.ok && (v ? v.ok === true : true);
  await sb.from("zalo_bots").update({
    webhook_ok: okHook, checked_at: new Date().toISOString(),
    webhook_hint: (hook.ok ? String(v?.hint ?? v?.outcome ?? "") : hook.why).slice(0, 300) || null,
  }).eq("id", id);
  return json({ ok: true, webhook_ok: okHook, hint: hook.ok ? String(v?.hint ?? "") : hook.why, name });
}

async function disconnect(sb: SupabaseClient, body: any) {
  const id = botNo(body?.bot);
  if (!id) return json({ error: "Pick bot 1, 2 or 3" }, 400);
  const bot = (await bots(sb)).find((b) => b.id === id);
  if (bot?.token) await zalo(bot.token, "deleteWebhook");
  const { error } = await sb.from("zalo_bots").update({
    token: null, secret: null, connected_at: null, webhook_ok: null, webhook_hint: null, checked_at: null,
    last_error: null, last_error_at: null, updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw error;
  // No bot left: nothing can be sent, so the switch goes off (and what waited is not sent later by surprise).
  if (!(await bots(sb)).some((b) => b.token)) {
    await sb.from("zalo_bot_settings").update({ mode: "off", updated_at: new Date().toISOString() }).eq("id", 1);
    await sb.from("zalo_bot_sends").update({ state: "expired", last_error: "The bot was disconnected" }).eq("state", "waiting");
  }
  return json({ ok: true });
}

async function check(sb: SupabaseClient, body: any) {
  const id = botNo(body?.bot);
  const bot = (await bots(sb)).find((b) => b.id === id);
  if (!bot?.token) return json({ error: "This bot is not connected" }, 400);
  const t = await zalo(bot.token, "testWebhook");
  const okHook = t.ok && t.result?.ok === true;
  const hint = (t.ok ? String(t.result?.hint ?? t.result?.outcome ?? "") : t.why).slice(0, 300);
  await sb.from("zalo_bots").update({ webhook_ok: okHook, webhook_hint: hint || null, checked_at: new Date().toISOString() }).eq("id", bot.id);
  return json({ ok: okHook, hint });
}

async function test(sb: SupabaseClient) {
  const { data: s, error } = await sb.from("zalo_bot_settings").select("test_chat").eq("id", 1).maybeSingle();
  if (error) throw error;
  if (!s?.test_chat) return json({ error: "Write to the bot from your own Zalo, then press \"This is me\" first" }, 400);
  const { data: chat } = await sb.from("zalo_bot_chats").select("bot, chat_id").eq("id", s.test_chat).maybeSingle();
  const bot = (await bots(sb)).find((b) => b.id === chat?.bot);
  if (!chat || !bot?.token) return json({ error: "The bot your Zalo wrote to is not connected any more" }, 400);
  const r = await say(sb, bot, String(chat.chat_id), testMessage());
  if (r.outcome === "ok") return json({ ok: true });
  return json({
    ok: false,
    error: r.outcome === "gone" ? "Zalo will not deliver to your chat. Write to the bot again from your Zalo, then try once more."
      : r.outcome === "quota" ? "Zalo refused: this month's free messages are used up, or too many were sent at once."
      : r.outcome === "token" ? "Zalo no longer accepts this bot's token. Connect the bot again."
      : r.why,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const presented = req.headers.get("x-bot-api-secret-token");
    if (presented !== null) return await webhook(req, sb, presented);

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");

    if (await runnerSecretMatches(req, sb)) {
      if (action !== "run") return json({ error: "The timer may only run the queue" }, 403);
      return json(await run(sb));
    }
    const gate = await requireRole(req, sb, ["admin"], cors, { allowServiceRole: false });
    if (gate instanceof Response) return gate;

    if (action === "run") return json(await run(sb));
    if (action === "connect") return await connect(sb, body);
    if (action === "disconnect") return await disconnect(sb, body);
    if (action === "check") return await check(sb, body);
    if (action === "test") return await test(sb);
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e).slice(0, 300) }, 500);
  }
});
