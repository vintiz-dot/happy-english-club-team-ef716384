// Aurelia C1 ADM-SYS: system tools and admin teaching in the states the unit has to show
// (docs/project-aurelia/status/C1-ADM-SYS.md lists the URLs, clicks and what to expect).
// Built over the admin world of adminWorld.ts; made-up people only. Every screen honours &state=ok|error|empty|loading.
//   c1-admsys-approvals          Automation > Approvals (&sub=approvals): one pending request from another admin, one of mine,
//                                one done alone and not read. Reject / Do it alone / Withdraw each open a named confirmation.
//   c1-admsys-approvals-refused  the same, but the server refuses every decision: the confirmation stays open and says why
//   c1-admsys-data-import        Data > Export and import: pick any small JSON file with Dry run off; the server answers
//                                "students" failed, the others written (a partial import, never "Import successful")
//   c1-admsys-level-defence      Level defence with a case waiting for a teacher, an open defence and a test under way
//   c1-admsys-level-claims-failed the claims read fails: "could not be loaded" in the column, never "No level yet"
import { STUDENTS } from "../adminFixtures";
import { ME } from "../fixtures";
import { iso } from "../helpers";
import { adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";
const OTHER_ADMIN = "user-admin-2";

type World = ReturnType<typeof adminWorld>;

/** The admin world, edited in place by `edit`, plus the signed-in admin's profile row. */
function sysWorld(edit: (w: World) => void = () => {}, extra: Partial<DbPart> = {}): DbPart {
  const w = adminWorld();
  edit(w);
  return {
    ...extra,
    tables: {
      ...w.tables,
      profiles: [
        { id: ME.userId, display_name: ADMIN, avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" },
        { id: OTHER_ADMIN, display_name: "Thầy Lê Quốc Bảo (admin)", avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" },
      ],
      ...(extra.tables ?? {}),
    },
    rpcs: { ...w.rpcs, ...(extra.rpcs ?? {}) },
    functions: { ...w.functions, ...(extra.functions ?? {}) },
  };
}

// ---- approvals ------------------------------------------------------------------------------------------------
// A function, not a constant: ME is read from ../fixtures, which imports this file (module order).
const QUEUE = () => [
  {
    request_id: "apr-1", created_at: iso(-1, 9), requested_by: OTHER_ADMIN, kind: "money", rpc: "money_change_checked", target_keys: ["enrollment:enr-a-7"], batch: false,
    impact: null, reasons: ["paid"], preview: { items: [{ target_key: "enrollment:enr-a-7", tier: 3, plan: { refresh_pairs: [1, 2] } }], approval: { totals: { families: 1, paid_vnd: 6400000 } } },
    expires_at: iso(2), status: "pending", decided_by: null, decided_at: null, decision: null, decision_note: null, released_alone: false, acknowledged: false, override_ids: null,
  },
  {
    request_id: "apr-2", created_at: iso(-2, 15), requested_by: ME.userId, kind: "session", rpc: "cancel_session_checked", target_keys: ["session:ses-9"], batch: false,
    impact: null, reasons: ["tier3"], preview: { items: [{ target_key: "session:ses-9", tier: 3, plan: {} }], approval: null },
    expires_at: iso(1), status: "pending", decided_by: null, decided_at: null, decision: null, decision_note: null, released_alone: false, acknowledged: false, override_ids: null,
  },
  {
    request_id: "apr-3", created_at: iso(-5, 11), requested_by: OTHER_ADMIN, kind: "money", rpc: "money_change_checked", target_keys: ["enrollment:enr-b-2"], batch: false,
    impact: null, reasons: ["families"], preview: null, expires_at: iso(-1), status: "applied", decided_by: OTHER_ADMIN, decided_at: iso(-4), decision: "released_alone", decision_note: null,
    released_alone: true, acknowledged: false, override_ids: null,
  },
];

const approvalRpcs = (refuse: boolean): NonNullable<DbPart["rpcs"]> => {
  const refusal = { message: "The request is no longer waiting (made up).", code: "HC062", details: "" };
  return {
    approval_status: () => ({ pending: 2, released_unread: 1 }),
    approval_request_preview: (a: any) => ({
      stale: false,
      token: "tok-made-up",
      can_approve: a?.p_request_id === "apr-1",
      can_reject: true,
      can_release: a?.p_request_id === "apr-2",
      can_withdraw: a?.p_request_id === "apr-2",
      needs_acknowledgement: false,
      now: { items: [{ target_key: "enrollment:enr-a-7", tier: 3, plan: { refresh_pairs: [1, 2] } }], approval: { totals: { families: 1, paid_vnd: 6400000 } } },
    }),
    ...(refuse
      ? {
          reject_change_request: () => ({ __error: refusal }),
          withdraw_change_request: () => ({ __error: refusal }),
        }
      : {}),
  };
};

// ---- Level Defence ---------------------------------------------------------------------------------------------
function caseWaiting(w: World) {
  const c = w.tables.cefr_level_claims.find((r: any) => r.student_id === STUDENTS.han.id);
  if (c) c.status = "defended";
}

export const C1_ADMSYS_SCREENS: Record<string, ScreenDef> = {
  "c1-admsys-approvals": {
    role: "admin", path: "/admin", query: { tab: "automation", sub: "approvals" }, name: ADMIN, pressTab: "sub",
    build: () => sysWorld(() => {}, { tables: { change_approval_queue: QUEUE() }, rpcs: approvalRpcs(false) }),
  },
  "c1-admsys-approvals-refused": {
    role: "admin", path: "/admin", query: { tab: "automation", sub: "approvals" }, name: ADMIN, pressTab: "sub",
    build: () => sysWorld(() => {}, { tables: { change_approval_queue: QUEUE() }, rpcs: approvalRpcs(true) }),
  },
  // C2 ADM (R5 Major R1): where Reception's "Open access cards" lands: Data > Sign-in accounts, "Student access and
  // recovery" first. Data's tab is in the address (?sub=); ?sub=bogus shows Export and import and drops the parameter.
  "c2-data-access-cards": {
    role: "admin", path: "/admin", query: { tab: "data", sub: "users" }, name: ADMIN,
    build: () => sysWorld(() => {}),
  },
  "c1-admsys-data-import": {
    role: "admin", path: "/admin", query: { tab: "data" }, name: ADMIN,
    build: () => sysWorld(() => {}, {
      functions: {
        "admin-data-import": (body: any) => ({
          data: {
            ok: true,
            dryRun: !!body?.dryRun,
            results: {
              families: { imported: 3 },
              students: { error: "duplicate key value violates unique constraint (made up)" },
              teachers: { imported: 2 },
            },
          },
          error: null,
        }),
      },
    }),
  },
  "c1-admsys-level-defence": {
    role: "admin", path: "/admin", query: { tab: "level-defense" }, name: ADMIN, build: () => sysWorld(caseWaiting),
  },
  "c1-admsys-level-claims-failed": {
    role: "admin", path: "/admin", query: { tab: "level-defense" }, name: ADMIN, build: () => sysWorld(() => {}, { fail: ["cefr_level_claims"] }),
  },
};
