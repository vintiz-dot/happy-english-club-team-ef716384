// Fix it's Zalo parts folded (owner, 12 Dec 2026: "the zalo list collapsible. it's too long"). Made-up names only.
//   zalofold   /admin?tab=fix-it   the three parts closed; &problems=1 puts a locked PIN, a bot Zalo cannot reach and
//              two unsent messages on them, which must show while closed.
import { day, iso, param } from "../helpers";
import { adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const P = param("problems") === "1";
const COMETS = { id: "cls-t2", name: "Flyers Comets" };
const STARS = { id: "cls-t1", name: "Starters Stars" };

function world(): DbPart {
  const w = adminWorld();
  const kid = (id: string, full_name: string, family: string, classes: { id: string; name: string }[], opened: boolean, extra: Record<string, unknown> = {}) => ({
    student_id: id, full_name, family_id: `fam-${family}`, family_name: `Gia đình ${family}`, classes, class_names: classes.map((c) => c.name).join(", "),
    token: opened ? `tok-${id}` : null, last_seen_at: opened ? iso(-3) : null, phones: 0, last_alert_at: null,
    has_account: false, signed_phones: 0, last_signup_at: null, link_full: false, pin_set: false, pin_locked: false, ...extra,
  });
  const bot = (id: number, connected: boolean) => ({
    id, connected, name: connected ? "Bot Happy English Club" : null, account_name: null, share_link: null, connected_at: connected ? iso(-1) : null,
    webhook_ok: connected ? !P : null, webhook_hint: null, checked_at: null, last_error: null, last_error_at: null, people: connected ? 1 : 0, month_messages: connected ? 3 : 0,
  });
  return {
    tables: w.tables,
    rpcs: {
      ...w.rpcs,
      parent_links_overview: () => [
        kid("k1", "Trần Minh Anh", "Trần", [COMETS], true, { phones: 1 }),
        kid("k2", "Lê Bảo Châu", "Lê", [COMETS], true),
        kid("k3", "Phạm Gia Huy", "Phạm", [COMETS], false, { pin_set: true, pin_locked: P }),
        kid("k4", "Phạm Gia Hân", "Phạm", [STARS], false, { pin_set: true, pin_locked: P }),
        kid("k5", "Vũ Khánh Linh", "Vũ", [COMETS], false),
        kid("k6", "Đỗ Nhật Nam", "Đỗ", [STARS], false),
      ],
      // Lesson changes and reminders (2 Jan 2027)
      lesson_notice_status: () => {
        const item = { what: "cancelled", class: COMETS.name, date: day(2), start: "18:00", end: "19:30", closed_en: "Lunar New Year", closed_vi: "Tết Nguyên đán" };
        const row = (id: string, child: string, over = {}) => ({ id, kind: "change", channel: "phone", mode: "test", state: "sent", queued_at: iso(0), sent_at: iso(0), last_error: null, items: [item], child, ...over });
        return {
          change_mode: "test", reminder_mode: "off", test_phone: "ph-1", timers_ready: !P, zalo_mode: "test", zalo_test_ready: true, changes_waiting: 0,
          phones: [{ id: "ph-1", device: "iPhone", since: iso(-2), child: "Ruby" }],
          recent: [row("n1", "Ruby"), row("n2", "Ruby", { channel: "zalo", state: "failed", last_error: "This month's free messages are used up, or too many at once" }),
            row("n3", "Leo", { kind: "reminder", items: [{ ...item, what: "tomorrow", date: day(1) }] })],
        };
      },
      parent_signup_status: () => ({ mode: "pin", max_phones: 4 }),
      zalo_bot_status: () => ({
        mode: "test", link_base: "", last_run_at: null, test_chat: { id: "chat-1", name: "Victor", bot: 1 },
        bots: [bot(1, true), bot(2, false), bot(3, false)], waiting: 0, sent_7d: 2, failed_7d: P ? 2 : 0, children: 59, children_connected: 0,
        chats: [{ id: "chat-1", bot: 1, name: "Victor", last_in_at: iso(-1), blocked: false, locked: false, children: [] }],
      }),
      zalo_bot_pilot: () => ({
        only: true, children: 14, connected: 3,
        classes: [{ id: COMETS.id, name: COMETS.name, children: 14, connected: 3 }],
      }),
      zalo_reports_status: () => ({
        app_id: "1", has_secret: true, connected: false, oa_id: null, connected_at: null, refresh_expires_at: null, template_id: null, mode: "off",
        test_phone: null, link_base: "https://user.hanoienglish.com", last_error: null, last_error_at: null, last_run_at: null,
        waiting: 0, sent_7d: 0, failed_7d: 0, families: 33, families_with_number: 0,
      }),
    },
    functions: w.functions,
  };
}

export const ZALOFOLD_SCREENS: Record<string, ScreenDef> = {
  zalofold: { role: "admin", path: "/admin", query: { tab: "fix-it" }, name: "Cô Nguyễn Thị Lan (admin)", build: world },
};
