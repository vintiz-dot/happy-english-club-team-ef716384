// Family screens. The family login (families.primary_user_id) has two children; the tuition page shows the
// one selected in the shell (selected_student_id, set by main.tsx).
//   family-tuition  &bill=paid|part|due|overdue|held|unresolved|none  (calculate-tuition's answer, money.ts)
import { ME } from "../fixtures";
import { param } from "../helpers";
import { BILL_KINDS, tuitionAnswer, type BillKind } from "./money";
import type { ScreenDef } from "./types";

export const FAMILY_ID = "fam-preview-le";
export const FAMILY_CHILD_ID = "kid-khoi";

/** What the shell reads for a family login: the family row and its children (useShellQueries). */
export const familyShell = () => ({
  families: [{ id: FAMILY_ID, name: "Gia đình Lê", primary_user_id: ME.userId, is_active: true, email: null, phone: null, address: null, sibling_percent_override: null, created_at: "2025-08-01T00:00:00Z" }],
  students: [
    { id: FAMILY_CHILD_ID, full_name: "Lê Minh Khôi", date_of_birth: "2016-04-12", family_id: FAMILY_ID, is_active: true, linked_user_id: null, avatar_url: null },
    { id: "kid-chau", full_name: "Lê Bảo Châu", date_of_birth: "2019-09-30", family_id: FAMILY_ID, is_active: true, linked_user_id: null, avatar_url: null },
  ],
});

export const FAMILY_SCREENS: Record<string, ScreenDef> = {
  "family-tuition": {
    role: "family",
    path: "/tuition",
    name: "Phụ huynh Lê",
    build: () => {
      const asked = param("bill") as BillKind | null;
      const kind: BillKind = asked && BILL_KINDS.includes(asked) ? asked : "due";
      return {
        tables: { ...familyShell() },
        keep: ["families", "students"],
        functions: {
          "calculate-tuition": (body: any) => ({ data: tuitionAnswer({ studentId: body?.studentId ?? FAMILY_CHILD_ID, month: body?.month, kind }), error: null }),
        },
      };
    },
  },
};
