import { describe, expect, test } from "bun:test";
import {
  filterBroadcastAudience,
  matchesTuitionFilter,
  normalizeBroadcastFilter,
  summarizeBroadcastFilter,
  type BroadcastChatLink,
  type BroadcastStudentCandidate,
} from "../supabase/functions/_lib/zalo-broadcast-filter";
import {
  BROADCAST_PRESETS,
  countActiveBroadcastFilters,
  createDefaultBroadcastFilter,
  recentBillingMonths,
  tuitionStatusBadge,
} from "../src/lib/zaloBroadcastFilter";

const CLS_VENUS = "11111111-1111-1111-1111-111111111111";
const CLS_MARS = "22222222-2222-2222-2222-222222222222";
const FAM_NGUYEN = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const FAM_TRAN = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const STU_MINH = "00000001-0001-0001-0001-000000000001";
const STU_AN = "00000002-0002-0002-0002-000000000002";
const STU_LINH = "00000003-0003-0003-0003-000000000003";
const STU_INACTIVE = "00000004-0004-0004-0004-000000000004";
const STU_UNCONNECTED = "00000005-0005-0005-0005-000000000005";
const CHAT_NGUYEN = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const CHAT_TRAN = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const CHAT_BLOCKED = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";

const STUDENTS: BroadcastStudentCandidate[] = [
  {
    id: STU_MINH,
    full_name: "Minh Nguyen",
    is_active: true,
    family_id: FAM_NGUYEN,
    family_name: "Nguyen Family",
    sibling_count: 2,
    class_ids: [CLS_VENUS],
    class_names: ["Venus"],
    invoice_status: "issued", // unpaid
    invoice_total: 2_000_000,
    invoice_paid: 0,
    has_class_today: true,
    has_class_tomorrow: false,
    has_class_week: true,
    homework_status: "not_done",
    needs_parent_help: true,
    link_opened_ever: true,
    link_opened_7d: true,
  },
  {
    id: STU_AN,
    full_name: "An Nguyen",
    is_active: true,
    family_id: FAM_NGUYEN,
    family_name: "Nguyen Family",
    sibling_count: 2,
    class_ids: [CLS_MARS],
    class_names: ["Mars"],
    invoice_status: "partial",
    invoice_total: 2_000_000,
    invoice_paid: 1_000_000,
    has_class_today: false,
    has_class_tomorrow: true,
    has_class_week: true,
    homework_status: "partial",
    needs_parent_help: false,
    link_opened_ever: true,
    link_opened_7d: false,
  },
  {
    id: STU_LINH,
    full_name: "Linh Tran",
    is_active: true,
    family_id: FAM_TRAN,
    family_name: "Tran Family",
    sibling_count: 1,
    class_ids: [CLS_VENUS],
    class_names: ["Venus"],
    invoice_status: "paid",
    invoice_total: 2_000_000,
    invoice_paid: 2_000_000,
    has_class_today: true,
    has_class_tomorrow: false,
    has_class_week: true,
    homework_status: "done",
    needs_parent_help: false,
    link_opened_ever: false,
    link_opened_7d: false,
  },
  {
    id: STU_INACTIVE,
    full_name: "Old Student",
    is_active: false,
    family_id: FAM_TRAN,
    family_name: "Tran Family",
    sibling_count: 1,
    class_ids: [],
    class_names: [],
    invoice_status: "credit",
    invoice_total: 0,
    invoice_paid: 500_000,
    has_class_today: false,
    has_class_tomorrow: false,
    has_class_week: false,
    homework_status: "unknown",
    needs_parent_help: false,
    link_opened_ever: false,
    link_opened_7d: false,
  },
  {
    id: STU_UNCONNECTED,
    full_name: "No Zalo Kid",
    is_active: true,
    family_id: null,
    family_name: null,
    sibling_count: 1,
    class_ids: [CLS_MARS],
    class_names: ["Mars"],
    invoice_status: null, // no bill
    invoice_total: 0,
    invoice_paid: 0,
    has_class_today: false,
    has_class_tomorrow: true,
    has_class_week: true,
    homework_status: "unknown",
    needs_parent_help: false,
    link_opened_ever: false,
    link_opened_7d: false,
  },
];

const LINKS: BroadcastChatLink[] = [
  // Both Nguyen siblings share one parent Zalo chat (deduplication test)
  { student_id: STU_MINH, chat_pk: CHAT_NGUYEN, bot: 1, chat_id: "z-ng", display_name: "Ms. Hoa", blocked_at: null },
  { student_id: STU_AN, chat_pk: CHAT_NGUYEN, bot: 1, chat_id: "z-ng", display_name: "Ms. Hoa", blocked_at: null },
  { student_id: STU_LINH, chat_pk: CHAT_TRAN, bot: 1, chat_id: "z-tr", display_name: "Mr. Nam", blocked_at: null },
  { student_id: STU_INACTIVE, chat_pk: CHAT_TRAN, bot: 1, chat_id: "z-tr", display_name: "Mr. Nam", blocked_at: null },
  // Blocked chat must never be included
  { student_id: STU_UNCONNECTED, chat_pk: CHAT_BLOCKED, bot: 1, chat_id: "z-blk", display_name: "Blocked", blocked_at: "2026-12-01T00:00:00Z" },
];

describe("Zalo broadcast comprehensive filters", () => {
  test("default all-parents filter deduplicates siblings, skips inactive & blocked chats, and reports unconnected kids", () => {
    const f = normalizeBroadcastFilter({}, "2026-12");
    const res = filterBroadcastAudience(STUDENTS, LINKS, f);
    expect(res.matched_students.map((s) => s.id)).toEqual([STU_MINH, STU_AN, STU_LINH, STU_UNCONNECTED]);
    expect(res.active_chats.map((c) => c.id)).toEqual([CHAT_TRAN, CHAT_NGUYEN]);
    const nguyenChat = res.active_chats.find((c) => c.id === CHAT_NGUYEN)!;
    expect(nguyenChat.students.map((s) => s.name)).toEqual(["Minh Nguyen", "An Nguyen"]);
    expect(res.unconnected_students.map((s) => s.id)).toEqual([STU_UNCONNECTED]);
  });

  test("tuition filters accurately separate paid, unpaid_any, unpaid_only, partial, credit, and no_invoice", () => {
    expect(matchesTuitionFilter("paid", "paid")).toBe(true);
    expect(matchesTuitionFilter("credit", "paid")).toBe(true);
    expect(matchesTuitionFilter("issued", "unpaid_any")).toBe(true);
    expect(matchesTuitionFilter("partial", "unpaid_any")).toBe(true);
    expect(matchesTuitionFilter("partial", "unpaid_only")).toBe(false);
    expect(matchesTuitionFilter("issued", "unpaid_only")).toBe(true);
    expect(matchesTuitionFilter("partial", "partial")).toBe(true);
    expect(matchesTuitionFilter(null, "no_invoice")).toBe(true);

    const unpaid = filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ tuition_status: "unpaid_any" }, "2026-12"));
    expect(unpaid.matched_students.map((s) => s.id)).toEqual([STU_MINH, STU_AN]);
    expect(unpaid.active_chats.map((c) => c.id)).toEqual([CHAT_NGUYEN]);

    const paid = filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ tuition_status: "paid" }, "2026-12"));
    expect(paid.matched_students.map((s) => s.id)).toEqual([STU_LINH]);
    expect(paid.active_chats.map((c) => c.id)).toEqual([CHAT_TRAN]);

    const noInv = filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ tuition_status: "no_invoice" }, "2026-12"));
    expect(noInv.matched_students.map((s) => s.id)).toEqual([STU_UNCONNECTED]);
    expect(noInv.active_chats).toHaveLength(0);
    expect(noInv.unconnected_students).toHaveLength(1);
  });

  test("class, family, and student scopes fail closed when empty and match accurately when populated", () => {
    expect(filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ scope: "classes" }, "2026-12")).matched_students).toHaveLength(0);
    expect(filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ scope: "families" }, "2026-12")).matched_students).toHaveLength(0);
    expect(filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ scope: "students" }, "2026-12")).matched_students).toHaveLength(0);

    const byClass = filterBroadcastAudience(
      STUDENTS,
      LINKS,
      normalizeBroadcastFilter({ scope: "classes", class_ids: [CLS_VENUS], tuition_status: "unpaid_any" }, "2026-12"),
    );
    expect(byClass.matched_students.map((s) => s.id)).toEqual([STU_MINH]);
    expect(byClass.active_chats.map((c) => c.id)).toEqual([CHAT_NGUYEN]);

    const byFam = filterBroadcastAudience(
      STUDENTS,
      LINKS,
      normalizeBroadcastFilter({ scope: "families", family_ids: [FAM_TRAN] }, "2026-12"),
    );
    expect(byFam.matched_students.map((s) => s.id)).toEqual([STU_LINH]);
  });

  test("schedule, homework/parent-help, engagement, family size, inactive, and exclude_chat_ids all compose cleanly", () => {
    const needHelp = filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ homework: "needs_parent_help" }, "2026-12"));
    expect(needHelp.matched_students.map((s) => s.id)).toEqual([STU_MINH]);

    const neverOpened = filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ engagement: "never_opened" }, "2026-12"));
    expect(neverOpened.matched_students.map((s) => s.id)).toEqual([STU_LINH, STU_UNCONNECTED]);

    const siblings = filterBroadcastAudience(STUDENTS, LINKS, normalizeBroadcastFilter({ family_size: "multi_child" }, "2026-12"));
    expect(siblings.matched_students.map((s) => s.id)).toEqual([STU_MINH, STU_AN]);

    const withInactiveCredit = filterBroadcastAudience(
      STUDENTS,
      LINKS,
      normalizeBroadcastFilter({ include_inactive: true, tuition_status: "credit" }, "2026-12"),
    );
    expect(withInactiveCredit.matched_students.map((s) => s.id)).toEqual([STU_INACTIVE]);

    const withExclude = filterBroadcastAudience(
      STUDENTS,
      LINKS,
      normalizeBroadcastFilter({ exclude_chat_ids: [CHAT_NGUYEN] }, "2026-12"),
    );
    expect(withExclude.all_chats).toHaveLength(2);
    expect(withExclude.active_chats.map((c) => c.id)).toEqual([CHAT_TRAN]);
  });

  test("summary builder and client helpers stay clean and informative", () => {
    const f = normalizeBroadcastFilter(
      { scope: "classes", class_ids: [CLS_VENUS], tuition_status: "unpaid_any", tuition_month: "2026-12", homework: "needs_parent_help" },
      "2026-12",
    );
    const summary = summarizeBroadcastFilter(f);
    expect(summary).toContain("1 class");
    expect(summary).toContain("Tuition unpaid or partial (2026-12)");
    expect(summary).toContain("Needs parent help");

    const def = createDefaultBroadcastFilter("2026-12");
    expect(countActiveBroadcastFilters(def)).toBe(0);
    expect(BROADCAST_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(recentBillingMonths(6)).toHaveLength(6);
    expect(tuitionStatusBadge("issued")).toEqual({ label: "Unpaid", tone: "danger" });
    expect(tuitionStatusBadge("paid")).toEqual({ label: "Paid", tone: "success" });
  });
});
