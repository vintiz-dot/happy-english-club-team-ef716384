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
// NEW HOMEWORK (owner, 17 Dec 2026, migration 20261217004500_zalo_homework_notices.sql): "run" also sends what waits
// in zalo_homework_sends: one message per child with every homework set for that child since the last one (title, due
// date, the instructions when there is one homework, the link where the family hands it in). Words: homeworkMessage.
// Before that migration is in, zalo_homework_claim is not there: the error is passed over and nothing else changes.
//
// A LESSON CANCELLED, PUT BACK OR MOVED (2 Jan 2027, migration 20270102061000_lesson_change_alerts.sql): "run" also sends
// what waits in lesson_notice_sends for Zalo, one message per child. It starts Off and has its own Off / Test / On.
//
// NEVER: writes to a chat that did not write to the bot first (Zalo refuses it anyway); hands a token or a secret
// back to the browser; sends to parents while the mode is not "on".

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { keysMatch, requireRole } from "../_lib/auth.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";
import {
  connectText,
  customBroadcastMessage,
  homeworkMessage,
  preclassReminderMessage,
  reportMessage,
  replyText,
  sendOutcome,
  teacherAlertMessage,
  testMessage,
  type PreclassHomeworkStatus,
  type ReplyKind,
  type TeacherAlertKind,
} from "../_lib/zalo-bot-text.ts";
import {
  filterBroadcastAudience,
  normalizeBroadcastFilter,
  type BroadcastChatLink,
  type BroadcastFilter,
  type BroadcastStudentCandidate,
} from "../_lib/zalo-broadcast-filter.ts";
import {
  buildRunSheet, packLink, printNoteText, runSheetText, staffReplyText, suggestDeck,
  type DeckOutline, type PackCatalog, type PackData, type Suggestion,
} from "../_lib/lesson-pack-run-sheet.ts";
import { buildPile, runSheetDoc } from "../_lib/lesson-pack-paper.ts";
import { buildLessonPackPdf, type BuiltPackPdf } from "../_lib/lesson-pack-pdf.ts";
import { lessonNoticeMessage, type LessonNoticeItem } from "../_lib/lesson-notice-text.ts";
import { noteSent } from "../_lib/note-sent.ts";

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

/** Upload and send a document (such as a ready-to-print lesson pack PDF) via Zalo Bot Platform sendFile. */
async function zaloFile(
  token: string,
  chatId: string,
  fileBytes: Uint8Array,
  fileName: string,
  caption: string,
): Promise<ZaloAnswer> {
  try {
    const form = new FormData();
    form.append("chat_id", chatId);
    form.append("file", new Blob([fileBytes], { type: "application/pdf" }), fileName);
    form.append("file_name", fileName.slice(0, 250));
    if (caption) form.append("caption", caption.slice(0, 2000));
    const res = await fetch(`${API}${token}/sendFile`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(25000),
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

/** Send one text; counts it against the month when Zalo took it. */
async function say(sb: SupabaseClient, bot: Bot, chatId: string, text: string) {
  const a = await zalo(bot.token!, "sendMessage", { chat_id: chatId, text });
  const outcome = sendOutcome(a.status, a.ok, a.code);
  if (outcome === "ok") await sb.rpc("zalo_bot_count", { p_bot: bot.id, p_n: 1 });
  else if (outcome === "quota") await noteError(sb, bot.id, "Zalo refused a message: this month's free messages are used up, or too many were sent at once.");
  else if (outcome === "token") await noteError(sb, bot.id, "Zalo no longer accepts this bot's token. Connect the bot again with a new token.");
  return { outcome, why: a.why };
}

/**
 * Send a printable PDF directly in Zalo with a caption; counts 1 message when accepted. If Zalo rejects the file call
 * for a format/feature error (outcome === "bad", not blocked/quota/token), falls back to plain text so the teacher
 * never misses the notification.
 */
async function sayPdf(sb: SupabaseClient, bot: Bot, chatId: string, pdf: BuiltPackPdf, caption: string) {
  const a = await zaloFile(bot.token!, chatId, pdf.bytes, pdf.fileName, caption);
  const outcome = sendOutcome(a.status, a.ok, a.code);
  if (outcome === "ok") {
    await sb.rpc("zalo_bot_count", { p_bot: bot.id, p_n: 1 });
    return { outcome, why: "" };
  }
  if (outcome === "quota") {
    await noteError(sb, bot.id, "Zalo refused a message: this month's free messages are used up, or too many were sent at once.");
    return { outcome, why: a.why };
  }
  if (outcome === "token") {
    await noteError(sb, bot.id, "Zalo no longer accepts this bot's token. Connect the bot again with a new token.");
    return { outcome, why: a.why };
  }
  if (outcome === "gone") return { outcome, why: a.why };
  return await say(sb, bot, chatId, caption);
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
    // Somebody who began on a child's page and wrote anything: a one-time link, to this Zalo only (20270101020000).
    // An error (the migration is not in yet) answers as before.
    if (r.reply === "help" || r.reply === "help_linked") {
      const invite = await sb.rpc("zalo_bot_invite", { p_bot: mine.id, p_chat: chatId, p_reply: r.reply });
      if (!invite.error && typeof invite.data === "string" && /^[0-9a-f]{32}$/.test(invite.data)) {
        const { data: set } = await sb.from("zalo_bot_settings").select("link_base").eq("id", 1).maybeSingle();
        const base = String(set?.link_base || "https://user.hanoienglish.com").replace(/\/+$/, "");
        await say(sb, mine, chatId, connectText(`${base}/z/${invite.data}`));
        return json({ ok: true });
      }
    }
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

interface PreparedStaffSend {
  text: string;
  pdf: BuiltPackPdf | null;
}

async function prepareStaffSend(j: StaffJob, catalogs: Map<string, PackCatalog | null>): Promise<PreparedStaffSend> {
  const d = j.data!;
  const base = String(d.settings?.site_base || "https://user.hanoienglish.com").replace(/\/+$/, "");
  const link = packLink(base, j.session_id);

  if (!catalogs.has(base)) catalogs.set(base, await siteJson<PackCatalog>(base, "/lesson-pack/catalog.json"));
  const catalog = catalogs.get(base) ?? null;
  const suggestion: Suggestion = suggestDeck(d.deck, catalog);
  const outline = suggestion.deckId && /^[a-z0-9-]{1,80}$/.test(suggestion.deckId)
    ? await siteJson<DeckOutline>(base, `/lesson-pack/decks/${suggestion.deckId}.json`) : null;
  const usable = outline && outline.id === suggestion.deckId && Array.isArray(outline.steps) ? outline : null;
  const unread = !usable && (!catalog || !!suggestion.deckId);
  const shown: Suggestion = usable ? suggestion : { deckId: null, why: suggestion.why === "book_end" ? "book_end" : "none", after: suggestion.after };
  const sheet = buildRunSheet(d, usable, shown);
  if (unread) sheet.lessonNote = "The lesson's plan could not be read just now. It is on the page.";

  const wantPdf =
    j.kind === "evening" ||
    (j.kind === "print" && (d.print?.state === "missed" || d.print?.state === "failed"));

  let pdf: BuiltPackPdf | null = null;
  if (wantPdf) {
    try {
      // On Zalo, always include the 1-sheet run sheet in the printable pack PDF so the teacher can print everything
      // in one tap without visiting the web app. When there are no student papers to print, send the 1-sheet run sheet PDF.
      const pile = buildPile(d, sheet, { spare: d.settings?.spare_copies ?? 0, runSheetOnPaper: true });
      const docs = pile ? pile.docs : j.kind === "evening" ? [runSheetDoc(sheet)] : [];
      if (docs.length > 0) {
        pdf = await buildLessonPackPdf(
          docs,
          { className: d.session.class_name, date: d.session.date, kind: pile ? "pack" : "run-sheet" },
          { twoSided: d.settings?.two_sided !== false, siteBase: base },
        );
      }
    } catch {
      pdf = null;
    }
  }

  const text = j.kind === "print"
    ? printNoteText(d, link)
    : runSheetText(sheet, { link, printMode: d.settings.print_mode, printMinutesBefore: d.settings.print_minutes_before });
  return { text, pdf };
}

/** What waits for teachers. Before the lesson packs migration is in there is nothing to do. */
async function runStaff(sb: SupabaseClient, byId: Map<number, Bot>) {
  const { data, error } = await sb.rpc("lesson_pack_claim_sends", { p_limit: 20 });
  if (error) return { claimed: 0, sent: 0, failed: 0 };
  const jobs = (data ?? []) as StaffJob[];
  const catalogs = new Map<string, PackCatalog | null>();
  const preparedCache = new Map<string, PreparedStaffSend>();
  let sent = 0, failed = 0;
  for (const j of jobs) {
    let outcome = "bad", why: string | null = null;
    try {
      const bot = byId.get(j.bot);
      if (!bot?.token) why = "The bot is not connected";
      else if (!j.data?.session) why = "The lesson is not in the timetable any more";
      else {
        const cacheKey = `${j.session_id}:${j.kind}`;
        let prep = preparedCache.get(cacheKey);
        if (!prep) {
          prep = await prepareStaffSend(j, catalogs);
          preparedCache.set(cacheKey, prep);
        }
        const r = prep.pdf
          ? await sayPdf(sb, bot, String(j.chat_id), prep.pdf, prep.text)
          : await say(sb, bot, String(j.chat_id), prep.text);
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

interface TeacherAlertRow {
  id: string;
  kind: TeacherAlertKind;
  session_id: string;
  bot: number;
  chat: string;
  chat_id: string;
  class_name: string;
  lesson_date: string;
  start_time: string | null;
  site_base: string | null;
  recording_complete: boolean;
  has_students_mic: boolean;
  all_mics: string[];
  voice_questions: number;
  detail: {
    mics?: string[];
    minutes?: number | null;
    lesson_title?: string | null;
    rebuild?: boolean;
  } | null;
}

/** Sends waiting teacher alerts for lesson uploads arriving on the server and ready lesson reports. */
async function runTeacherAlerts(sb: SupabaseClient, byId: Map<number, Bot>) {
  const { data, error } = await sb.rpc("zalo_teacher_alerts_claim", { p_limit: 20 });
  if (error) return { claimed: 0, sent: 0, failed: 0 };
  const jobs = (data ?? []) as TeacherAlertRow[];
  let sent = 0, failed = 0;
  for (const j of jobs) {
    let outcome = "bad", why: string | null = null;
    try {
      const bot = byId.get(Number(j.bot));
      if (!bot?.token) why = "The bot is not connected";
      else {
        const text = teacherAlertMessage({
          kind: j.kind,
          className: j.class_name,
          lessonDate: j.lesson_date,
          startTime: j.start_time,
          sessionId: j.session_id,
          siteBase: j.site_base,
          recordingComplete: j.recording_complete === true,
          hasStudentsMic: j.has_students_mic === true,
          arrivedMics: Array.isArray(j.detail?.mics) ? j.detail.mics : [],
          allMics: Array.isArray(j.all_mics) ? j.all_mics : [],
          minutes: typeof j.detail?.minutes === "number" ? j.detail.minutes : null,
          lessonTitle: j.detail?.lesson_title ?? null,
          rebuild: j.detail?.rebuild === true,
          voiceQuestions: Number(j.voice_questions) || 0,
        });
        const r = await say(sb, bot, String(j.chat_id), text);
        outcome = r.outcome === "ok" ? "ok" : r.outcome === "gone" ? "gone" : r.outcome === "retry" || r.outcome === "quota" ? "retry" : "bad";
        why = r.outcome === "ok" ? null : r.outcome === "gone" ? "Zalo will not deliver: the teacher removed or blocked the bot"
          : r.outcome === "quota" ? "This month's free messages are used up, or too many at once" : r.why;
      }
    } catch (e) {
      outcome = "retry";
      why = String((e as Error)?.message ?? e).slice(0, 300);
    }
    await sb.rpc("zalo_teacher_alerts_done", { p_id: j.id, p_outcome: outcome, p_error: why });
    outcome === "ok" ? sent++ : failed++;
  }
  return { claimed: jobs.length, sent, failed };
}

async function run(sb: SupabaseClient) {
  const byId = new Map((await bots(sb)).map((b) => [b.id, b]));
  const parents = await runParents(sb);
  const preclass = await runPreclass(sb, byId);
  const staff = await runStaff(sb, byId);
  const teacherAlerts = await runTeacherAlerts(sb, byId);
  const lessons = await runLessonNotices(sb, byId);
  const homework = await runHomework(sb, byId);
  return { ...parents, preclass, staff, teacherAlerts, lessons, homework };
}

interface HomeworkJobRow {
  ids: string[];
  student_name: string;
  items: { title: string; body: string | null; due_date: string | null; class_name: string | null; kind: string | null }[];
  link: string;
  mode: string;
  chats: Chat[];
}

/** Sends waiting new-homework notices, one message per child. Before the migration is in there is nothing to do. */
async function runHomework(sb: SupabaseClient, byId: Map<number, Bot>) {
  const { data, error } = await sb.rpc("zalo_homework_claim", { p_limit: 20 });
  if (error) return { claimed: 0, sent: 0, failed: 0 };
  const jobs = (data ?? []) as HomeworkJobRow[];
  let sent = 0, failed = 0;
  for (const j of jobs) {
    const ok: string[] = [], gone: string[] = [], bad: string[] = [];
    let retry = false;
    const why: string[] = [];
    try {
      const text = homeworkMessage({
        studentName: j.student_name,
        items: (j.items ?? []).map((i) => ({ title: i.title, body: i.body, dueDate: i.due_date, className: i.class_name, kind: i.kind })),
        link: j.link,
      });
      if (!text) why.push("The homework has no title");
      else {
        for (const c of j.chats ?? []) {
          const bot = byId.get(Number(c.bot));
          if (!bot?.token) { bad.push(c.id); why.push("The bot is not connected"); continue; }
          const r = await say(sb, bot, String(c.chat_id), text);
          if (r.outcome === "ok") ok.push(c.id);
          else if (r.outcome === "gone") { gone.push(c.id); why.push("The parent removed or blocked the bot"); }
          else {
            bad.push(c.id);
            if (r.outcome === "retry" || r.outcome === "quota") retry = true;
            why.push(r.outcome === "quota" ? "This month's free messages are used up, or too many at once" : r.why);
          }
        }
      }
    } catch (e) {
      retry = true;
      why.push(String((e as Error)?.message ?? e).slice(0, 300));
    }
    // Retry only when no chat took it: a retry would write again to the chats that already did.
    await sb.rpc("zalo_homework_done", {
      p_ids: j.ids, p_ok: ok, p_gone: gone, p_bad: bad,
      p_error: [...new Set(why)].join("; ").slice(0, 500) || null, p_retry: ok.length === 0 && retry,
    });
    ok.length ? sent++ : failed++;
  }
  return { claimed: jobs.length, sent, failed };
}

interface LessonNoticeJob { id: string; student_name: string; items: LessonNoticeItem[]; token: string; link_base: string | null; to: Chat[] }

/** A lesson cancelled, put back or moved: one message per child. Before the migration is in there is nothing to do. */
async function runLessonNotices(sb: SupabaseClient, byId: Map<number, Bot>) {
  const { data, error } = await sb.rpc("lesson_notice_claim", { p_channel: "zalo", p_limit: 20 });
  const jobs = (error ? [] : data ?? []) as LessonNoticeJob[];
  let sent = 0, failed = 0;
  for (const j of jobs) {
    const ok: string[] = [], gone: string[] = [], bad: string[] = [];
    let retry = false;
    const why: string[] = [];
    try {
      const text = lessonNoticeMessage({
        studentName: j.student_name, items: j.items,
        link: j.link_base && j.token ? `${j.link_base.replace(/\/+$/, "")}/r/${j.token}` : "",
      });
      if (!text) why.push("There is nothing to say");
      else {
        for (const c of j.to ?? []) {
          const bot = byId.get(Number(c.bot));
          if (!bot?.token) { bad.push(c.id); why.push("The bot is not connected"); continue; }
          const r = await say(sb, bot, String(c.chat_id), text);
          if (r.outcome === "ok") ok.push(c.id);
          else if (r.outcome === "gone") { gone.push(c.id); why.push("The parent removed or blocked the bot"); }
          else {
            bad.push(c.id);
            if (r.outcome === "retry" || r.outcome === "quota") retry = true;
            why.push(r.outcome === "quota" ? "This month's free messages are used up, or too many at once" : r.why);
          }
        }
      }
    } catch (e) {
      retry = true;
      why.push(String((e as Error)?.message ?? e).slice(0, 300));
    }
    await noteSent(() => sb.rpc("lesson_notice_done", {
      p_id: j.id, p_ok: ok, p_gone: gone, p_bad: bad,
      p_error: [...new Set(why)].join("; ").slice(0, 500) || null, p_retry: ok.length === 0 && retry,
    }), `lesson message ${j.id}`);
    ok.length ? sent++ : failed++;
  }
  return { claimed: jobs.length, sent, failed };
}

/** Sends waiting 2-hour pre-class reminders queued in zalo_preclass_sends. */
async function runPreclass(sb: SupabaseClient, byId: Map<number, Bot>, onlySessionId?: string) {
  let q = sb
    .from("zalo_preclass_sends")
    .select("id, session_id, student_id, homework_status, needs_parent_help, parent_help_note")
    .eq("state", "waiting")
    .order("created_at", { ascending: true })
    .limit(40);
  if (onlySessionId) q = q.eq("session_id", onlySessionId);

  const { data: waiting, error } = await q;
  if (error || !waiting?.length) return { claimed: 0, sent: 0, failed: 0 };

  const [{ data: preSet }, { data: botSet }] = await Promise.all([
    sb.from("zalo_preclass_settings").select("hours_before").eq("id", 1).maybeSingle(),
    sb.from("zalo_bot_settings").select("link_base").eq("id", 1).maybeSingle(),
  ]);
  const hoursBefore = Number(preSet?.hours_before ?? 2);
  const linkBase = String(botSet?.link_base || "https://user.hanoienglish.com").replace(/\/+$/, "");

  const sessionIds = [...new Set(waiting.map((w: any) => w.session_id))];
  const studentIds = [...new Set(waiting.map((w: any) => w.student_id))];
  const [{ data: sessions }, { data: students }, { data: links }, { data: rLinks }] = await Promise.all([
    sb.from("sessions").select("id, date, start_time, class_id, classes(name)").in("id", sessionIds),
    sb.from("students").select("id, full_name").in("id", studentIds),
    sb.from("zalo_bot_links").select("student_id, chat, zalo_bot_chats(id, bot, chat_id, blocked_at)").in("student_id", studentIds),
    sb.from("report_parent_links").select("student_id, token").in("student_id", studentIds),
  ]);

  const sessById = new Map((sessions ?? []).map((s: any) => [s.id, s]));
  const stuById = new Map((students ?? []).map((s: any) => [s.id, s]));
  const tokByStu = new Map((rLinks ?? []).map((r: any) => [r.student_id, r.token]));
  const chatsByStu = new Map<string, Chat[]>();
  for (const l of (links ?? []) as any[]) {
    const c = Array.isArray(l.zalo_bot_chats) ? l.zalo_bot_chats[0] : l.zalo_bot_chats;
    if (!c || c.blocked_at) continue;
    const arr = chatsByStu.get(l.student_id) ?? [];
    arr.push({ id: c.id, bot: Number(c.bot), chat_id: String(c.chat_id) });
    chatsByStu.set(l.student_id, arr);
  }

  let sent = 0, failed = 0;
  for (const w of waiting as any[]) {
    // Atomic claim so two runners never double-send the same reminder
    const { data: claimedRow } = await sb
      .from("zalo_preclass_sends")
      .update({ state: "sending" })
      .eq("id", w.id)
      .eq("state", "waiting")
      .select("id")
      .maybeSingle();
    if (!claimedRow) continue;

    const sess: any = sessById.get(w.session_id);
    const stu: any = stuById.get(w.student_id);
    const chats = chatsByStu.get(w.student_id) ?? [];
    if (!sess || !stu || !chats.length) {
      await sb.from("zalo_preclass_sends").update({ state: "skipped", last_error: "No connected Zalo chat" }).eq("id", w.id);
      continue;
    }

    const clsObj = Array.isArray(sess.classes) ? sess.classes[0] : sess.classes;
    const tok = tokByStu.get(w.student_id);
    const text = preclassReminderMessage({
      studentName: String(stu.full_name || "con"),
      className: String(clsObj?.name || "HEC"),
      startTime: String(sess.start_time || ""),
      hoursBefore,
      homeworkStatus: (w.homework_status || "unknown") as PreclassHomeworkStatus,
      needsParentHelp: w.needs_parent_help === true,
      parentHelpNote: w.parent_help_note ?? null,
      link: tok ? `${linkBase}/r/${tok}` : null,
    });

    let okN = 0;
    const errs: string[] = [];
    for (const c of chats) {
      const bot = byId.get(c.bot);
      if (!bot?.token) { errs.push("Bot not connected"); continue; }
      const r = await say(sb, bot, c.chat_id, text);
      if (r.outcome === "ok") {
        okN++;
        await sb.from("zalo_bot_chats").update({ last_ok_at: new Date().toISOString(), fails: 0 }).eq("id", c.id);
      } else if (r.outcome === "gone") {
        await sb.from("zalo_bot_chats").update({ blocked_at: new Date().toISOString() }).eq("id", c.id);
        errs.push("Parent blocked or removed the bot");
      } else {
        errs.push(r.why || r.outcome);
      }
    }

    await sb.from("zalo_preclass_sends").update({
      state: okN > 0 ? "sent" : "failed",
      message_text: text,
      sent_count: okN,
      sent_at: okN > 0 ? new Date().toISOString() : null,
      last_error: okN > 0 ? null : [...new Set(errs)].join("; ").slice(0, 500),
    }).eq("id", w.id);

    if (okN > 0) sent++;
    else failed++;
  }
  return { claimed: waiting.length, sent, failed };
}

/** Resolves matched students and unique active parent Zalo chats for an admin broadcast using composable filters. */
async function resolveBroadcastAudience(sb: SupabaseClient, body: any) {
  const hanoiNow = new Date(Date.now() + 7 * 3600 * 1000);
  const today = hanoiNow.toISOString().slice(0, 10);
  const tomorrow = new Date(hanoiNow.getTime() + 24 * 3600 * 1000).toISOString().slice(0, 10);
  const weekEnd = new Date(hanoiNow.getTime() + 6 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const defaultMonth = today.slice(0, 7);
  const weekAgoIso = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

  const filter: BroadcastFilter = normalizeBroadcastFilter(body, defaultMonth);

  const [
    { data: stuRows },
    { data: enrRows },
    { data: invRows },
    { data: sessRows },
    { data: hwSubRows },
    { data: parentLinkRows },
    { data: zaloLinkRows },
  ] = await Promise.all([
    sb.from("students").select("id, full_name, is_active, family_id, families(id, name)"),
    sb
      .from("enrollments")
      .select("student_id, class_id, start_date, end_date, classes(name)")
      .lte("start_date", today)
      .or(`end_date.is.null,end_date.gte.${today}`),
    sb
      .from("invoices")
      .select("student_id, status, total_amount, recorded_payment")
      .eq("month", filter.tuition_month),
    sb
      .from("sessions")
      .select("id, class_id, date, status")
      .gte("date", today)
      .lte("date", weekEnd)
      .neq("status", "Canceled"),
    sb.from("homework_submissions").select("student_id, submitted_at").gte("submitted_at", weekAgoIso),
    sb.from("report_parent_links").select("student_id, last_seen_at"),
    sb.from("zalo_bot_links").select("student_id, zalo_bot_chats(id, bot, chat_id, display_name, blocked_at)"),
  ]);

  const upcomingSessions = (sessRows ?? []) as any[];
  const upcomingSessionIds = upcomingSessions.map((s) => s.id);
  const { data: hwCheckRows } = upcomingSessionIds.length
    ? await sb
        .from("preclass_homework_checks")
        .select("session_id, student_id, homework_status, needs_parent_help")
        .in("session_id", upcomingSessionIds)
    : { data: [] as any[] };

  const classesByStu = new Map<string, { ids: string[]; names: string[] }>();
  for (const e of (enrRows ?? []) as any[]) {
    const sid = String(e.student_id);
    const entry = classesByStu.get(sid) ?? { ids: [], names: [] };
    if (e.class_id && !entry.ids.includes(e.class_id)) entry.ids.push(String(e.class_id));
    const cObj = Array.isArray(e.classes) ? e.classes[0] : e.classes;
    if (cObj?.name && !entry.names.includes(cObj.name)) entry.names.push(String(cObj.name));
    classesByStu.set(sid, entry);
  }

  const invoiceByStu = new Map<string, { status: string | null; total: number; paid: number }>();
  for (const inv of (invRows ?? []) as any[]) {
    invoiceByStu.set(String(inv.student_id), {
      status: inv.status ? String(inv.status) : null,
      total: Number(inv.total_amount || 0),
      paid: Number(inv.recorded_payment || 0),
    });
  }

  const todayClasses = new Set<string>();
  const tomorrowClasses = new Set<string>();
  const weekClasses = new Set<string>();
  for (const s of upcomingSessions) {
    weekClasses.add(String(s.class_id));
    if (s.date === today) todayClasses.add(String(s.class_id));
    if (s.date === tomorrow) tomorrowClasses.add(String(s.class_id));
  }

  const hwSubmittedSet = new Set((hwSubRows ?? []).map((h: any) => String(h.student_id)));
  const checkByStu = new Map<string, { status: "done" | "partial" | "not_done" | "unknown"; help: boolean }>();
  for (const chk of (hwCheckRows ?? []) as any[]) {
    const sid = String(chk.student_id);
    const prev = checkByStu.get(sid);
    const help = Boolean(prev?.help || chk.needs_parent_help === true);
    const status = (chk.homework_status || prev?.status || "unknown") as "done" | "partial" | "not_done" | "unknown";
    checkByStu.set(sid, { status, help });
  }

  const linkByStu = new Map<string, { ever: boolean; recent: boolean }>();
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 3600 * 1000;
  for (const pl of (parentLinkRows ?? []) as any[]) {
    const sid = String(pl.student_id);
    const seen = pl.last_seen_at ? Date.parse(String(pl.last_seen_at)) : NaN;
    const ever = Number.isFinite(seen);
    const recent = ever && seen >= sevenDaysAgoMs;
    const prev = linkByStu.get(sid);
    linkByStu.set(sid, { ever: Boolean(prev?.ever || ever), recent: Boolean(prev?.recent || recent) });
  }

  const familyCounts = new Map<string, number>();
  for (const s of (stuRows ?? []) as any[]) {
    if (!filter.include_inactive && s.is_active !== true) continue;
    if (s.family_id) familyCounts.set(String(s.family_id), (familyCounts.get(String(s.family_id)) ?? 0) + 1);
  }

  const candidates: BroadcastStudentCandidate[] = ((stuRows ?? []) as any[]).map((s) => {
    const sid = String(s.id);
    const famObj = Array.isArray(s.families) ? s.families[0] : s.families;
    const cls = classesByStu.get(sid) ?? { ids: [], names: [] };
    const inv = invoiceByStu.get(sid);
    const chk = checkByStu.get(sid);
    const hwStatus = chk?.status ?? (hwSubmittedSet.has(sid) ? "done" : "unknown");
    const lnk = linkByStu.get(sid);
    return {
      id: sid,
      full_name: String(s.full_name || "Student"),
      is_active: s.is_active === true,
      family_id: s.family_id ? String(s.family_id) : null,
      family_name: famObj?.name ? String(famObj.name) : null,
      sibling_count: s.family_id ? (familyCounts.get(String(s.family_id)) ?? 1) : 1,
      class_ids: cls.ids,
      class_names: cls.names,
      invoice_status: inv?.status ?? null,
      invoice_total: inv?.total ?? 0,
      invoice_paid: inv?.paid ?? 0,
      has_class_today: cls.ids.some((cid) => todayClasses.has(cid)),
      has_class_tomorrow: cls.ids.some((cid) => tomorrowClasses.has(cid)),
      has_class_week: cls.ids.some((cid) => weekClasses.has(cid)),
      homework_status: hwStatus,
      needs_parent_help: chk?.help === true,
      link_opened_ever: lnk?.ever === true,
      link_opened_7d: lnk?.recent === true,
    };
  });

  const links: BroadcastChatLink[] = [];
  for (const r of (zaloLinkRows ?? []) as any[]) {
    const c = Array.isArray(r.zalo_bot_chats) ? r.zalo_bot_chats[0] : r.zalo_bot_chats;
    if (!c) continue;
    links.push({
      student_id: String(r.student_id),
      chat_pk: String(c.id),
      bot: Number(c.bot),
      chat_id: String(c.chat_id),
      display_name: c.display_name ? String(c.display_name) : null,
      blocked_at: c.blocked_at ? String(c.blocked_at) : null,
    });
  }

  return { filter, ...filterBroadcastAudience(candidates, links, filter) };
}

async function preclassPreview(sb: SupabaseClient) {
  const hanoiNow = new Date(Date.now() + 7 * 3600 * 1000);
  const today = hanoiNow.toISOString().slice(0, 10);
  const weekAhead = new Date(hanoiNow.getTime() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  const [{ data: preSet }, { data: sessions }] = await Promise.all([
    sb.from("zalo_preclass_settings").select("enabled, hours_before, updated_at").eq("id", 1).maybeSingle(),
    sb
      .from("sessions")
      .select("id, class_id, date, start_time, end_time, status, classes(name, is_active)")
      .gte("date", today)
      .lte("date", weekAhead)
      .neq("status", "Canceled")
      .order("date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(120),
  ]);

  const sessList = ((sessions ?? []) as any[]).filter((s) => {
    const cls = Array.isArray(s.classes) ? s.classes[0] : s.classes;
    return cls?.is_active !== false;
  });
  const classIds = [...new Set(sessList.map((s) => s.class_id))];
  const sessionIds = sessList.map((s) => s.id);

  if (!sessList.length) {
    return json({
      ok: true,
      settings: preSet ?? { enabled: false, hours_before: 2 },
      sessions: [],
    });
  }

  const [{ data: enr }, { data: checks }, { data: sends }] = await Promise.all([
    sb
      .from("enrollments")
      .select("class_id, student_id, start_date, end_date, students!inner(id, full_name, is_active)")
      .in("class_id", classIds),
    sb.from("preclass_homework_checks").select("*").in("session_id", sessionIds),
    sb.from("zalo_preclass_sends").select("session_id, student_id, state, sent_at, last_error").in("session_id", sessionIds),
  ]);

  const activeEnr = (enr ?? []).filter((e: any) => e.students?.is_active === true);
  const studentIds = [...new Set(activeEnr.map((e: any) => String(e.student_id)))];
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

  const [{ data: hwSubs }, { data: zLinks }] = studentIds.length
    ? await Promise.all([
        sb.from("homework_submissions").select("student_id, submitted_at").in("student_id", studentIds).gte("submitted_at", weekAgo),
        sb.from("zalo_bot_links").select("student_id, zalo_bot_chats(id, blocked_at)").in("student_id", studentIds),
      ])
    : [{ data: [] as any[] }, { data: [] as any[] }];

  const hwSubmittedSet = new Set((hwSubs ?? []).map((h: any) => String(h.student_id)));
  const zaloCountByStu = new Map<string, number>();
  for (const l of (zLinks ?? []) as any[]) {
    const c = Array.isArray(l.zalo_bot_chats) ? l.zalo_bot_chats[0] : l.zalo_bot_chats;
    if (!c || c.blocked_at) continue;
    zaloCountByStu.set(l.student_id, (zaloCountByStu.get(l.student_id) ?? 0) + 1);
  }
  const checkByKey = new Map((checks ?? []).map((c: any) => [`${c.session_id}:${c.student_id}`, c]));
  const sendByKey = new Map((sends ?? []).map((s: any) => [`${s.session_id}:${s.student_id}`, s]));

  const out = sessList.map((s) => {
    const clsObj = Array.isArray(s.classes) ? s.classes[0] : s.classes;
    const kids = activeEnr
      .filter((e: any) => e.class_id === s.class_id && e.start_date <= s.date && (!e.end_date || e.end_date >= s.date))
      .map((e: any) => {
        const sid = String(e.student_id);
        const chk: any = checkByKey.get(`${s.id}:${sid}`);
        const snd: any = sendByKey.get(`${s.id}:${sid}`);
        const autoHwDone = hwSubmittedSet.has(sid);
        return {
          student_id: sid,
          full_name: String(e.students?.full_name || "Student"),
          homework_status: chk?.homework_status ?? (autoHwDone ? "done" : "unknown"),
          auto_submitted_hw: autoHwDone,
          needs_parent_help: chk?.needs_parent_help === true,
          parent_help_note: chk?.parent_help_note ?? "",
          zalo_chats: zaloCountByStu.get(sid) ?? 0,
          send_state: snd?.state ?? null,
          sent_at: snd?.sent_at ?? null,
          send_error: snd?.last_error ?? null,
        };
      })
      .sort((a: any, b: any) => a.full_name.localeCompare(b.full_name));

    return {
      session_id: s.id,
      class_id: s.class_id,
      class_name: String(clsObj?.name || "Class"),
      date: s.date,
      start_time: s.start_time,
      end_time: s.end_time,
      students: kids,
    };
  });

  return json({
    ok: true,
    settings: preSet ?? { enabled: false, hours_before: 2 },
    sessions: out,
  });
}

async function preclassSendNow(sb: SupabaseClient, body: any) {
  const byId = new Map((await bots(sb)).map((b) => [b.id, b]));
  if (body?.test_only === true) {
    const { data: s } = await sb.from("zalo_bot_settings").select("test_chat").eq("id", 1).maybeSingle();
    if (!s?.test_chat) return json({ error: 'Write to the bot from your own Zalo, then press "This is me" in Fix it first.' }, 400);
    const { data: chat } = await sb.from("zalo_bot_chats").select("bot, chat_id").eq("id", s.test_chat).maybeSingle();
    const bot = byId.get(Number(chat?.bot));
    if (!chat || !bot?.token) return json({ error: "Your test Zalo bot is not connected." }, 400);
    const text = preclassReminderMessage({
      studentName: String(body?.sample_student || "Bé Minh"),
      className: String(body?.sample_class || "Venus"),
      startTime: String(body?.sample_time || "17:30"),
      hoursBefore: Number(body?.hours_before || 2),
      homeworkStatus: (body?.sample_homework || "not_done") as PreclassHomeworkStatus,
      needsParentHelp: body?.sample_help !== false,
      parentHelpNote: typeof body?.sample_note === "string" ? body.sample_note : null,
    });
    const r = await say(sb, bot, String(chat.chat_id), text);
    return r.outcome === "ok" ? json({ ok: true, test: true }) : json({ ok: false, error: r.why || r.outcome }, 400);
  }

  const sessionId = String(body?.session_id || "");
  if (!sessionId) return json({ error: "session_id is required" }, 400);
  const { error: qErr } = await sb.rpc("zalo_preclass_queue_due", { p_session_id: sessionId });
  if (qErr) return json({ error: qErr.message }, 400);
  const res = await runPreclass(sb, byId, sessionId);
  return json({ ok: true, ...res });
}

async function broadcastPreview(sb: SupabaseClient, body: any) {
  const audience = await resolveBroadcastAudience(sb, body);

  const month = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 7) + "-01";
  const [{ data: usage }, botList] = await Promise.all([
    sb.from("zalo_bot_usage").select("bot, messages").eq("month", month),
    bots(sb),
  ]);
  const activeBots = botList.filter((b) => !!b.token).length;
  const usedThisMonth = (usage ?? []).reduce((sum: number, u: any) => sum + Number(u.messages || 0), 0);

  return json({
    ok: true,
    active_bots: activeBots,
    student_count: audience.matched_students.length,
    recipient_chats: audience.active_chats.length,
    total_matched_chats: audience.all_chats.length,
    excluded_chats: audience.all_chats.length - audience.active_chats.length,
    filter_summary: audience.filter_summary,
    recipients: audience.all_chats.map((c) => ({
      id: c.id,
      name: c.display_name || "Parent",
      family_names: c.family_names,
      excluded: c.excluded,
      students: c.students,
    })),
    sample_recipients: audience.active_chats.slice(0, 8).map((c) => ({
      name: c.display_name || "Parent",
      students: c.students.map((s) => s.name),
    })),
    unconnected_count: audience.unconnected_students.length,
    unconnected_students: audience.unconnected_students.slice(0, 50),
    used_this_month: usedThisMonth,
    monthly_quota: activeBots * 3000,
  });
}

async function broadcastSend(sb: SupabaseClient, body: any, actorId: string) {
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 140) : "";
  const rawBody = typeof body?.message === "string" ? body.message.trim() : "";
  const text = customBroadcastMessage(title, rawBody);
  if (!text) return json({ error: "Please write a message first." }, 400);

  const byId = new Map((await bots(sb)).map((b) => [b.id, b]));

  if (body?.test_only === true) {
    const { data: s } = await sb.from("zalo_bot_settings").select("test_chat").eq("id", 1).maybeSingle();
    if (!s?.test_chat) return json({ error: 'Write to the bot from your own Zalo, then press "This is me" in Fix it first.' }, 400);
    const { data: chat } = await sb.from("zalo_bot_chats").select("bot, chat_id").eq("id", s.test_chat).maybeSingle();
    const bot = byId.get(Number(chat?.bot));
    if (!chat || !bot?.token) return json({ error: "Your test Zalo bot is not connected." }, 400);
    const r = await say(sb, bot, String(chat.chat_id), text);
    await sb.from("zalo_custom_broadcasts").insert({
      title: title || null,
      message_text: text,
      target_scope: "all",
      filter_summary: "Test to admin Zalo",
      recipient_chats: 1,
      sent_count: r.outcome === "ok" ? 1 : 0,
      failed_count: r.outcome === "ok" ? 0 : 1,
      is_test: true,
      status: r.outcome === "ok" ? "sent" : "failed",
      last_error: r.outcome === "ok" ? null : (r.why || r.outcome).slice(0, 500),
      created_by: actorId,
      sent_at: r.outcome === "ok" ? new Date().toISOString() : null,
    });
    return r.outcome === "ok" ? json({ ok: true, test: true, sent: 1, failed: 0 }) : json({ ok: false, error: r.why || r.outcome }, 400);
  }

  const audience = await resolveBroadcastAudience(sb, body);
  const chats = audience.active_chats;
  if (!chats.length) return json({ error: "No connected parent Zalo chats match those filters." }, 400);

  let sent = 0, failed = 0;
  const errs: string[] = [];
  for (const c of chats) {
    const bot = byId.get(c.bot);
    if (!bot?.token) { failed++; errs.push("Bot not connected"); continue; }
    const r = await say(sb, bot, c.chat_id, text);
    if (r.outcome === "ok") {
      sent++;
      await sb.from("zalo_bot_chats").update({ last_ok_at: new Date().toISOString(), fails: 0 }).eq("id", c.id);
    } else {
      failed++;
      if (r.outcome === "gone") {
        await sb.from("zalo_bot_chats").update({ blocked_at: new Date().toISOString() }).eq("id", c.id);
      }
      errs.push(r.why || r.outcome);
    }
  }

  const status = sent === chats.length ? "sent" : sent > 0 ? "partial" : "failed";
  const hasExtraFilter =
    audience.filter.tuition_status !== "any" ||
    audience.filter.schedule !== "any" ||
    audience.filter.homework !== "any" ||
    audience.filter.engagement !== "any" ||
    audience.filter.family_size !== "any" ||
    audience.filter.include_inactive ||
    audience.filter.exclude_chat_ids.length > 0;

  await sb.from("zalo_custom_broadcasts").insert({
    title: title || null,
    message_text: text,
    target_scope: hasExtraFilter && audience.filter.scope === "all" ? "filtered" : audience.filter.scope,
    target_class_ids: audience.filter.class_ids,
    target_family_ids: audience.filter.family_ids,
    target_student_ids: audience.filter.student_ids,
    filter_config: audience.filter,
    filter_summary: audience.filter_summary,
    recipient_chats: chats.length,
    sent_count: sent,
    failed_count: failed,
    is_test: false,
    status,
    last_error: errs.length ? [...new Set(errs)].join("; ").slice(0, 500) : null,
    created_by: actorId,
    sent_at: sent > 0 ? new Date().toISOString() : null,
  });

  return json({ ok: sent > 0, recipients: chats.length, sent, failed, status, filter_summary: audience.filter_summary, error: sent === 0 ? errs[0] : undefined });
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
    await noteSent(() => sb.rpc("zalo_bot_done", {
      p_id: j.id, p_ok: ok, p_gone: gone, p_bad: bad,
      p_error: [...new Set(why)].join("; ").slice(0, 500) || null, p_retry: ok.length === 0 && retry,
    }), `zalo-bot ${j.id}`);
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

  // Zalo calls from outside: on our own server SUPABASE_URL is an address only the server itself can reach.
  const url = `${Deno.env.get("SUPABASE_PUBLIC_URL") || Deno.env.get("SUPABASE_URL")}/functions/v1/zalo-bot`;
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
    if (action === "preclass_preview") return await preclassPreview(sb);
    if (action === "preclass_send_now") return await preclassSendNow(sb, body);
    if (action === "broadcast_preview") return await broadcastPreview(sb, body);
    if (action === "broadcast_send") return await broadcastSend(sb, body, gate.userId);
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e).slice(0, 300) }, 500);
  }
});
