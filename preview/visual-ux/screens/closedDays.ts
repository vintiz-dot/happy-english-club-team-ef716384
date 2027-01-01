// Closed days (2 Jan 2027), all made up:
//   closed-days-schedule   the staff calendar with two closed days this week and next week wholly closed (&view=month|week|list)
//   closed-days-family     the same days in a child's own calendar (Vietnamese name first)
//   closed-days-card       Admin > Automation: the card that closes a day (the check answers with lessons to cancel and to leave)
import { day } from "../helpers";
import { C1_CLASSES_SCREENS } from "./c1classes";
import type { DbPart, ScreenDef } from "./types";

const closed = (id: string, d: number, vi: string, en: string) => ({
  id, date: day(d), name_vi: vi, name_en: en, opened_at: null, lessons_again: false, updated_by: null,
  created_at: "2027-01-01T00:00:00Z", updated_at: "2027-01-01T00:00:00Z",
});

function withClosed(): DbPart {
  const base = C1_CLASSES_SCREENS["c1-schedule-week"].build();
  const tables = { ...(base.tables ?? {}) } as Record<string, any[]>;
  tables.closed_days = [
    closed("cd-1", 1, "Nghỉ lễ thành lập trung tâm", "School anniversary"),
    ...[14, 15, 16, 17, 18, 19, 20].map((d) => closed(`cd-${d}`, d, "Tết Nguyên đán", "Lunar New Year")),
  ];
  return { ...base, tables };
}

/** fixtures.ts STUDENT_ID (that file imports this one). */
const STUDENT_ID = "stu-quynh-tram-anh";
const ADMIN = "Cô Nguyễn Thị Lan (admin)";

export const CLOSED_DAYS_SCREENS: Record<string, ScreenDef> = {
  "closed-days-schedule": { role: "admin", path: "/schedule", name: ADMIN, build: withClosed },
  "closed-days-family": {
    role: "student", path: "/schedule", name: "Ruby",
    build: () => {
      const part = withClosed();
      const tables = part.tables as Record<string, any[]>;
      const ids = [...new Set((tables.sessions ?? []).map((s) => s.class_id))].slice(0, 2);
      tables.enrollments = ids.map((class_id, i) => ({ id: `enr-cd-${i}`, student_id: STUDENT_ID, class_id, start_date: "2026-01-01", end_date: null }));
      return part;
    },
  },
  "closed-days-card": {
    role: "admin", path: "/admin", query: { tab: "automation" }, name: ADMIN,
    build: () => {
      const part = withClosed();
      const lessons = ((part.tables?.sessions ?? []) as any[]).slice(0, 5);
      const row = (s: any, over = {}) => ({ id: s.id, date: day(7), start_time: s.start_time, end_time: s.end_time, status: "Scheduled", class_id: s.class_id, teacher_id: s.teacher_id, tier: 0, token: "t", ...over });
      return {
        ...part,
        rpcs: { ...(part.rpcs ?? {}), closed_days_set: () => ({ data: { ok: true, changed: 1 } }), closed_days_open: () => ({ data: { ok: true, changed: 1 } }) },
        functions: {
          ...(part.functions ?? {}),
          "bulk-cancel-sessions": (b: any) => b?.step === "preview"
            ? { data: { ok: true, batch_id: "b-1", plain: lessons.slice(0, 3).map((s) => row(s)), needs_ack: lessons.slice(3, 4).map((s) => row(s, { tier: 1, level: "WEAK", settled_any: true, requires: {}, evidence: { items: [] } })), refused: [], preview_failed: [] } }
            : { data: { ok: true, canceled: (b.items ?? []).map((i: any) => ({ id: i.id, tier: 0 })), refused: [], not_attempted: [], needs_ack: [], tuition: { failed: [], per_session: [] } } },
        },
      };
    },
  },
  // The parents' report page with its calendar button (2 Jan 2027).
  "parent-link-calendar": {
    role: "none", path: `/r/${"a".repeat(32)}`, name: "Phụ huynh",
    build: () => ({
      tables: {},
      rpcs: {
        parent_link_summary: () => ({ name: "Ruby", signup: "off" }), parent_link_child: () => ({ name: "Ruby", signup: "off" }),
        parent_link_report_state: () => (null), parent_link_zalo: () => ({ on: false }), parent_link_seen: () => ({ ok: true, alerts_on: false }),
        parent_link_reports: () => ([]), parent_link_calendar: () => ("b".repeat(32)),
      },
    }),
  },
};
