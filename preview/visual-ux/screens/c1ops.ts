// C1 OPS preview screens (reception desk, enrolment requests). Made-up names only; one long Vietnamese name.
//   c1ops-reception           /admin?tab=reception            the desk queue on top (4 rows) over the "On the screen" tab
//                             &rtab=Feedback | The screen     presses that tab (Feedback: the waiting messages; The screen: form link row)
//                             &state=error                    the queue's enrolment row says "Could not be counted"
//                             &seen=now|recent|yesterday|week|never   when the TV last checked in (C2 R2, the header chip)
//   c1ops-requests-decided    /admin/enrollment-requests      two waiting requests and "Recently decided" (approved, declined,
//                             and one with no decision date); &state=empty empties every table: "No request is waiting"
//   student home wallet: use the original screen `student-home&economy=1`; to see the offline state, open it, then set the
//   browser offline (devtools > Network > Offline) before it loads: "Cash not loaded yet", never 0.
import { ME } from "../fixtures";
import { iso, nowIso, param } from "../helpers";
import { LONG, adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";

const decided = (id: string, status: "approved" | "declined", name: string, cls: string, daysAgo: number, withDate = true) => ({
  id,
  student_id: "stu-" + id,
  class_id: "cls-" + id,
  status,
  message: null,
  created_at: iso(-daysAgo - 2),
  resolved_at: withDate ? iso(-daysAgo) : null,
  resolved_by: ME.userId,
  students: { full_name: name },
  classes: { name: cls },
});

function world(extra: Record<string, any[]> = {}): DbPart {
  const w = adminWorld();
  return {
    tables: {
      ...w.tables,
      profiles: [{ id: ME.userId, display_name: ADMIN, avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" }],
      ...extra,
    },
    rpcs: w.rpcs,
    functions: w.functions,
  };
}

export const C1OPS_SCREENS: Record<string, ScreenDef> = {
  "c1ops-reception": {
    role: "admin",
    path: "/admin",
    query: { tab: "reception" },
    name: ADMIN,
    pressTab: "rtab",
    build: () => {
      // C2 ADM (R5 Major R2): &seen=now|recent|yesterday|week|never sets when the TV last checked in, so the header
      // chip can be judged in each wording ("Screen on now", "... 25 min ago", "... yesterday at 18:00",
      // "... on <date> at 18:00", "has not checked in yet"; the default is today 10:00: "... at 10:00 today").
      const base = world();
      const seen = param("seen");
      if (!seen) return base;
      const at: Record<string, string | null> = {
        now: nowIso(),
        recent: new Date(Date.now() - 25 * 60_000).toISOString(),
        yesterday: iso(-1, 18),
        week: iso(-6, 18),
        never: null,
      };
      if (!(seen in at)) return base;
      const settings = ((base.tables?.reception_settings ?? []) as any[]).map((s) => ({ ...s, last_seen_at: at[seen] }));
      return world({ reception_settings: settings });
    },
  },
  "c1ops-requests-decided": {
    role: "admin",
    path: "/admin/enrollment-requests",
    name: ADMIN,
    build: () => {
      const base = world();
      const waiting = (base.tables?.enrollment_requests ?? []) as any[];
      return world({
        enrollment_requests: [
          ...waiting,
          decided("d1", "approved", "Trần Minh Anh", "Starters Stars (Mon/Wed)", 3),
          decided("d2", "declined", LONG.full_name, "Flyers Comets", 6),
          decided("d3", "approved", "Lê Bảo Ngọc", "Movers Sparks (Tue/Thu)", 9, false),
        ],
      });
    },
  },
};
