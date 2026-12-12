// UX audit, 12 Dec 2026 (made-up names only).
//   uxaudit-parent-links   /admin?tab=fix-it&links=cls-t2   Fix it opened from a lesson report's "Send families their page":
//                          Parent report pages first, by class, on Flyers Comets alone ("Show every class" goes back).
//                          &links= (empty) opens the page as before, with the list lower down, by family.
import { iso, param } from "../helpers";
import { adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";
const COMETS = { id: "cls-t2", name: "Flyers Comets" };
const STARS = { id: "cls-t1", name: "Starters Stars" };

function world(): DbPart {
  const w = adminWorld();
  const kid = (id: string, full_name: string, family: string, classes: { id: string; name: string }[], opened: boolean, phones = 0) => ({
    student_id: id, full_name, family_id: `fam-${family}`, family_name: `Gia đình ${family}`, classes, class_names: classes.map((c) => c.name).join(", "),
    token: opened ? `tok-${id}` : null, last_seen_at: opened ? iso(-3) : null, phones, last_alert_at: null,
    has_account: false, signed_phones: 0, last_signup_at: null, link_full: false, pin_set: false, pin_locked: false,
  });
  return {
    tables: w.tables,
    rpcs: {
      ...w.rpcs,
      parent_links_overview: () => [
        kid("k1", "Trần Minh Anh", "Trần", [COMETS], true, 1),
        kid("k2", "Lê Bảo Châu", "Lê", [COMETS], true),
        kid("k3", "Phạm Gia Huy", "Phạm", [COMETS], false),
        kid("k4", "Phạm Gia Hân", "Phạm", [STARS], false),
        kid("k5", "Vũ Khánh Linh", "Vũ", [COMETS], false),
        kid("k6", "Đỗ Nhật Nam", "Đỗ", [STARS], false),
      ],
      parent_signup_status: () => ({ mode: "pin", max_phones: 4 }),
    },
    functions: w.functions,
  };
}

export const UXAUDIT_SCREENS: Record<string, ScreenDef> = {
  "uxaudit-parent-links": {
    role: "admin",
    path: "/admin",
    query: { tab: "fix-it", links: param("links") ?? COMETS.id },
    name: ADMIN,
    build: world,
  },
};
