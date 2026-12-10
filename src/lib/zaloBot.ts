/**
 * Lesson reports on Zalo through the school's free Zalo Bot (owner, 10 Dec 2026). Migration
 * 20261210180000_zalo_bot_reports.sql, edge function zalo-bot. The pure parts of the parent's card (ParentZalo) and
 * of Admin > Fix it (ZaloBot): reading what the database hands back, and the words for each state.
 *
 * Zalo's free plan, as its pages said on 10 Dec 2026: 3 bots, 50 people per bot, 3,000 messages a month.
 */

export const BOT_PEOPLE_LIMIT = 50;
export const BOT_MONTH_LIMIT = 3000;

/** What the parent's card needs. on = false: draw nothing. */
export interface ZaloCard { on: boolean; code: string; botName: string; botLink: string | null; connected: number }

const OFF: ZaloCard = { on: false, code: "", botName: "", botLink: null, connected: 0 };

/**
 * Only one of Zalo's own addresses is ever made into a button. A bot's real link (Zalo Bot Manager > Thông tin >
 * Chia sẻ > Deeplink) starts with https://bot.zaloplatforms.com/bots/; zalo.me stays allowed. The same rule is in
 * the database (zalo_bot__link_ok, 20261210190000).
 */
export function zaloLink(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return /^https:\/\/(zalo\.me|bot\.zaloplatforms\.com)\/[A-Za-z0-9/_.?=&%-]{1,200}$/.test(s) ? s : null;
}

export function toZaloCard(v: unknown): ZaloCard {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const code = typeof o.code === "string" && /^[0-9]{8}$/.test(o.code) ? o.code : "";
  if (o.on !== true || !code) return OFF;
  return {
    on: true,
    code,
    botName: typeof o.bot_name === "string" && o.bot_name.trim() ? o.bot_name.trim().slice(0, 80) : "Bot Happy English Club",
    botLink: zaloLink(o.bot_link),
    connected: Number.isFinite(Number(o.connected)) ? Math.max(0, Math.floor(Number(o.connected))) : 0,
  };
}

/** "4829 1357": two groups of four are easier to read out and to type. */
export function codeShown(code: string): string {
  return /^[0-9]{8}$/.test(code) ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

// ------------------------------------------------------------------ Fix it

export interface BotRow {
  id: number; connected: boolean; name: string | null; account_name: string | null; share_link: string | null;
  connected_at: string | null; webhook_ok: boolean | null; webhook_hint: string | null; checked_at: string | null;
  last_error: string | null; last_error_at: string | null; people: number; month_messages: number;
}
export interface ChatRow { id: string; bot: number; name: string; last_in_at: string; blocked: boolean; locked: boolean; children: string[] }
export interface BotStatus {
  mode: "off" | "test" | "on"; link_base: string; last_run_at: string | null;
  test_chat: { id: string; name: string; bot: number } | null;
  bots: BotRow[]; waiting: number; sent_7d: number; failed_7d: number; children: number; children_connected: number;
  chats: ChatRow[];
}

/** The bots to draw: every connected one, plus the first free slot (so there is always one place to connect). */
export function botsToShow(bots: BotRow[]): BotRow[] {
  const sorted = [...bots].sort((a, b) => a.id - b.id);
  const firstFree = sorted.find((b) => !b.connected);
  return sorted.filter((b) => b.connected || b === firstFree);
}

export type RoomLevel = "ok" | "near" | "full";
/** How close a bot is to Zalo's 50 people. near: time to add the next bot. */
export function roomLevel(people: number): RoomLevel {
  if (people >= BOT_PEOPLE_LIMIT - 2) return "full";
  if (people >= BOT_PEOPLE_LIMIT - 10) return "near";
  return "ok";
}

/** How close the month is to Zalo's 3,000 messages. */
export function monthLevel(messages: number): RoomLevel {
  if (messages >= BOT_MONTH_LIMIT) return "full";
  if (messages >= BOT_MONTH_LIMIT * 0.8) return "near";
  return "ok";
}

/** What one row of the queue means, in plain words (the tones are StatusBadge's). */
export type BotTone = "success" | "brass" | "neutral" | "danger";
export function botSendWords(state: string): { label: string; tone: BotTone } {
  switch (state) {
    case "sent": return { label: "Sent to parent", tone: "success" };
    case "test_sent": return { label: "Test sent to you", tone: "success" };
    case "waiting": return { label: "Waiting", tone: "brass" };
    case "sending": return { label: "Sending", tone: "brass" };
    case "test_skipped": return { label: "Test: not sent (one per lesson)", tone: "neutral" };
    case "expired": return { label: "Not sent in time", tone: "danger" };
    case "failed": return { label: "Not sent", tone: "danger" };
    default: return { label: state, tone: "neutral" };
  }
}

export const MODE_WORDS: Record<BotStatus["mode"], { label: string; says: string }> = {
  off: { label: "Off", says: "Nothing is sent, and parents see no Zalo card on the report page." },
  test: { label: "Test: only to me", says: "Each approved lesson sends one message to your own Zalo. Parents get nothing and see no card." },
  on: { label: "On: to parents", says: "Parents see the Zalo card on the report page. Each approved report goes to every parent who connected." },
};

/** The token Zalo sends looks like "1234567890:AbC-xyz..."; anything with a space or too short was not copied whole. */
export function tokenLooksWhole(v: string): boolean {
  const s = v.trim();
  return s.length >= 10 && s.length <= 400 && !/\s/.test(s);
}
