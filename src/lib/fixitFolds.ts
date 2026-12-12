/**
 * Admin > Fix it: what each parent-report part says while it is folded (owner, 12 Dec 2026: "in admin>fix it i need the
 * zalo list collapsible. it's too long"). Three parts fold to one line each: Parent report pages
 * (src/components/admin/fixit/ParentLinks.tsx), Lesson reports on Zalo by the free bot (ZaloBot.tsx) and by the paid
 * template messages (ZaloReports.tsx). The fold itself is src/components/admin/fixit/Fold.tsx.
 *
 * Pure: the one line saying what is inside (counts), and every problem the owner must act on. A problem stays in sight
 * while the part is closed, with the button that fixes it named, so folding never hides something that needs the owner.
 * scripts/fixitFolds.test.ts holds it.
 */
import { BOT_MONTH_LIMIT, BOT_PEOPLE_LIMIT, monthLevel, roomLevel, type BotStatus } from "./zaloBot";
import { namesList, type LinkGroup, type LinkRow } from "./parentLinkGroups";

/** danger: something is broken or refused; warn: it will be soon, or someone is waiting on the owner. */
export type FoldTone = "danger" | "warn";
export interface FoldProblem { key: string; tone: FoldTone; text: string }
export interface FoldWords { summary: string; problems: FoldProblem[] }

const count = (v: unknown): number => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "Anna", "Anna and Ben", "Anna, Ben and 3 more": a problem line stays one or two lines long. */
function someNames(names: string[], max = 3): string {
  const n = [...new Set(names.map((x) => x.trim()).filter(Boolean))];
  if (n.length <= max) return namesList(n);
  return `${n.slice(0, max).join(", ")} and ${n.length - max} more`;
}

// ------------------------------------------------------------------ Parent report pages

/** A family is its id, else its name, else the child alone (as parentLinkGroups groups them). */
function familyOf(r: LinkRow): string {
  if (r.family_id) return `f:${r.family_id}`;
  const n = (r.family_name ?? "").trim().toLowerCase();
  return n ? `n:${n}` : `s:${r.student_id}`;
}

export function linksFoldWords(rows: LinkRow[]): FoldWords {
  const n = rows.length;
  const opened = rows.filter((r) => r.last_seen_at).length;
  const alerted = rows.filter((r) => count(r.phones) > 0).length;
  const summary = n === 0
    ? "No child on the list yet"
    : `${opened} of ${plural(n, "child's page", "children's pages")} opened by a parent · ${alerted} with phone alerts on`;
  const problems: FoldProblem[] = [];

  // A PIN belongs to the family's account: brothers and sisters share it, so it is counted once per family.
  const locked = new Map<string, string[]>();
  for (const r of rows) if (r.pin_locked) locked.set(familyOf(r), [...(locked.get(familyOf(r)) ?? []), r.full_name]);
  if (locked.size) {
    const names = someNames([...locked.values()].map((kids) => kids[0]));
    problems.push({
      key: "pin-locked",
      tone: "danger",
      text: locked.size === 1
        ? `${names}'s family PIN is locked after 5 wrong tries. Open this and press Reset PIN.`
        : `${locked.size} families' PINs are locked after 5 wrong tries (${names}). Open this and press Reset PIN.`,
    });
  }
  const full = rows.filter((r) => r.link_full);
  if (full.length) {
    const names = someNames(full.map((r) => r.full_name));
    problems.push({
      key: "link-full",
      tone: "warn",
      text: full.length === 1
        ? `${names}'s link is full: no more phones can sign in with it. Open this and press Allow 2 more phones.`
        : `${full.length} children's links are full (${names}). Open this and press Allow 2 more phones.`,
    });
  }
  return { summary, problems };
}

/** A family's or a class's own line in the list, and what must show on it while it is folded. */
export interface GroupWords { line: string; locked: boolean; full: boolean }

export function groupWords(g: LinkGroup, by: "family" | "class"): GroupWords {
  const n = g.rows.length;
  const opened = g.rows.filter((r) => r.last_seen_at).length;
  const state = n === 1 ? (opened ? "opened" : "not opened yet") : opened === n ? "all opened" : `${opened} of ${n} opened`;
  // A family is known by its children's names (the owner looks for the child); a class by its size.
  const who = by === "family" ? namesList(g.rows.map((r) => r.full_name)) : plural(n, "child", "children");
  return {
    line: `${who} · ${state}`,
    locked: g.rows.some((r) => !!r.pin_locked),
    full: g.rows.some((r) => !!r.link_full),
  };
}

// ------------------------------------------------------------------ Lesson reports on Zalo (free bot)

const BOT_MODE: Record<BotStatus["mode"], string> = { off: "Off", test: "Test: your Zalo only", on: "Sending to parents" };

export function botFoldWords(s: BotStatus): FoldWords {
  const connected = (s.bots ?? []).filter((b) => b.connected);
  const parts = [BOT_MODE[s.mode] ?? "Off"];
  if (!connected.length) {
    parts.push("No bot connected");
  } else {
    const kids = count(s.children);
    parts.push(`${count(s.children_connected)} of ${kids} ${kids === 1 ? "child has" : "children have"} a parent connected`);
  }
  const sent = count(s.sent_7d), waiting = count(s.waiting);
  if (sent || waiting) parts.push(`last 7 days: ${sent} sent${waiting ? `, ${waiting} waiting` : ""}`);

  const problems: FoldProblem[] = [];
  for (const b of connected) {
    const name = (b.name || b.account_name || `Bot ${b.id}`).trim();
    if (b.webhook_ok === false) {
      problems.push({ key: `bot-${b.id}-hook`, tone: "danger", text: `${name}: Zalo cannot reach the app. Open this and press Check the connection.` });
    }
    if (b.last_error) problems.push({ key: `bot-${b.id}-error`, tone: "danger", text: `${name}: ${b.last_error}` });
    const people = count(b.people), room = roomLevel(people);
    if (room === "full") {
      problems.push({ key: `bot-${b.id}-room`, tone: "danger", text: `${name} is full: Zalo's free plan allows ${BOT_PEOPLE_LIMIT} people a bot. Open this and add the next bot.` });
    } else if (room === "near") {
      problems.push({ key: `bot-${b.id}-room`, tone: "warn", text: `${name} has ${people} of ${BOT_PEOPLE_LIMIT} people. Open this and add the next bot before it fills.` });
    }
    const used = count(b.month_messages), month = monthLevel(used);
    const limit = BOT_MONTH_LIMIT.toLocaleString("en-GB");
    if (month === "full") {
      problems.push({ key: `bot-${b.id}-month`, tone: "danger", text: `${name} has used this month's ${limit} free messages: nothing more goes until next month.` });
    } else if (month === "near") {
      problems.push({ key: `bot-${b.id}-month`, tone: "warn", text: `${name} has used ${used.toLocaleString("en-GB")} of this month's ${limit} free messages.` });
    }
  }
  const failed = count(s.failed_7d);
  if (failed) {
    problems.push({ key: "failed", tone: "danger", text: `${plural(failed, "message", "messages")} not sent in the last 7 days. Open this, then Show recent messages, and press Send again.` });
  }
  const locked = (s.chats ?? []).filter((c) => c.locked).length;
  if (locked) {
    problems.push({ key: "locked", tone: "warn", text: `${locked === 1 ? "A parent is" : `${locked} parents are`} locked out after 5 wrong codes. Open this, then Show who is connected, and press Unlock.` });
  }
  return { summary: parts.join(" · "), problems };
}

// ------------------------------------------------------------------ Lesson reports on Zalo (paid template messages)

/** The parts of zalo_reports_status (20261209200000) the line needs. */
export interface ReportsFoldStatus {
  mode: "off" | "test" | "live";
  connected: boolean;
  families: number;
  families_with_number: number;
  sent_7d: number;
  failed_7d: number;
  waiting: number;
  last_error: string | null;
  last_error_at: string | null;
}

const REPORTS_MODE: Record<ReportsFoldStatus["mode"], string> = { off: "Off", test: "Test: your phone only", live: "Sending to parents" };

/** `when` writes a time as the page does (Hanoi time). */
export function reportsFoldWords(s: ReportsFoldStatus, when: (iso: string | null) => string): FoldWords {
  const families = count(s.families);
  const parts = [
    REPORTS_MODE[s.mode] ?? "Off",
    s.connected ? "Zalo connected" : "Zalo not connected",
    `${count(s.families_with_number)} of ${plural(families, "family has", "families have")} a Zalo number`,
  ];
  const sent = count(s.sent_7d), waiting = count(s.waiting);
  if (sent || waiting) parts.push(`last 7 days: ${sent} sent${waiting ? `, ${waiting} waiting` : ""}`);

  const problems: FoldProblem[] = [];
  if (s.mode !== "off" && !s.connected) {
    problems.push({ key: "not-connected", tone: "danger", text: "Switched on, but Zalo is not connected, so nothing can be sent. Open this, then Show Zalo settings, and press Connect Zalo." });
  }
  if (s.last_error) problems.push({ key: "error", tone: "danger", text: `${when(s.last_error_at)}: ${s.last_error}` });
  const failed = count(s.failed_7d);
  if (failed) {
    problems.push({ key: "failed", tone: "danger", text: `${plural(failed, "message", "messages")} not sent in the last 7 days. Open this, then Show recent messages, and press Send again.` });
  }
  return { summary: parts.join(" · "), problems };
}
