// Project Aurelia C4-FIN: the Finance preview with its months PINNED, and the states R7-FINANCE asked for,
// each reachable from its address alone (no click). Made-up people only.
//
// fin-periods is registered again here (after C1's in screens/index.ts), so every C1/C2/C3 parameter of
// screens/c1fin.ts still works, but month A is always October 2026 and month B November 2026, whatever
// today is (R7: on 1 Dec the shots asked for October and showed December, and no closed month was seen).
// c1fin.ts reads "today" once when it builds; it is built here with today held at 20 Nov 2026.
//
//   ?screen=fin-periods&sub=summary&month=2026-10&closed=1        a CLOSED October (Closed on 1 Nov 2026)
//
// Added parameters (docs/project-aurelia/status/C4-FIN.md lists the exact URLs):
//   &open=family|batch|close   presses that header button once the page is drawn
//   &month=YYYY-MM             also put in the open dialog's own month field (default November 2026)
//   &family=nguyen             Record a family payment: picks the Nguyễn family
//   &confirm=1                 also confirms the tuition month in the open dialog
//   &step=configure|results    Batch Payment: Select all, then Next (configure); results also confirms the
//                              month and presses Record
//   &read=fail                 calculate-tuition answers 500 for Nguyễn Thảo My and Phạm Minh Châu
//   &read=missing              calculate-tuition answers 200 WITHOUT carry for Nguyễn Thảo My
//   &read=limit                the first three calculate-tuition reads answer 429 (retryAfter 40)
//   &families=fail             the students read fails (both dialogs: "The families could not be loaded")
//   &pending=recorded|notrecorded|unknown|deleted|old|aged|legacy|other
//                              a payment for the Nguyễn family, November 2026, 1.000.000 ₫, was on its way
//                              when the tab was lost. C5 (R8-FINANCE Major 3): seeded into the store the
//                              dialogs read (inFlightStorage() = localStorage), owned by the preview's admin
//                              (ME.userId), sent 12 minutes ago (inside the 30-minute window). The lookup with
//                              its key answers recorded / not recorded / 503 could-not-say / recorded-then-
//                              deleted / an older deploy's refusal (not confirmed). Send again records it (same
//                              key). aged: sent 3 hours ago (no Send again: "Sent at ..., not confirmed");
//                              legacy: written before owners (no userId: aged form, whoever opens it);
//                              other: another admin's entry (C6, R9 Minor 4: shown, "Sent by another admin at
//                              HH:MM", holds Record, never Send again).
//                              Without &pending the store is EMPTIED on load (localStorage outlives a capture),
//                              unless &keep=1 (a reload in the middle of a send, the real lost-tab case).
//   &ago=<minutes>             C6: how long ago the &pending payment was sent. C7 (R10 Minor 6): default 5 (aged
//                              180), so the commonest real case, a lost tab reopened within 10 minutes, is the
//                              default: Send again, no forget, "it can be forgotten here from HH:MM". With
//                              &ago=15: past the 10 minutes no send can live, so the panel offers "It was not
//                              recorded: forget it" (R9 Minor 1). C6's captures used 12.
//   &leftrun=mine|other        C6 (R8 Major 2 / R9 Minor 5): a Batch Payment run for November 2026 whose results
//                              were not seen, started 20 minutes ago (by the preview admin, or another admin):
//                              Nguyễn family recorded, Gia đình Phạm sent with no answer seen, Gia đình Trần not
//                              sent. Kept through the guard's own writer; emptied on load without it (unless &keep=1).
//                              C7 (R10 Minor 2): Phạm's family carries its payment's key; with &pending=... too, the
//                              kept payment IS Phạm's (same key, 1.000.000 ₫), as a run cut mid-send leaves it: listed
//                              once, above, and the run's line says so ("Sent, and listed with the payments above").
//                              &leftrun=going: the same run, still heard from in another tab (its intro says so).
//   &press=record              C7 (R10 Minor 6): Record a family payment also presses Settle All and then Record
//                              (with &family=nguyen&confirm=1): with &paylimit=1 the amber "Not recorded yet".
//   &paylimit=hard             C7: EVERY smart-family-payment payment answers 429 (retryAfter 1): Batch's three
//                              waits run out in seconds and each family's result is the amber wait.
//   &batchrun=going            Batch Payment: a run from an earlier opening still finishing in this tab
//                              (1 of 2 families answered, told to stop): "A Batch Payment run is still
//                              finishing" and Record off. Made up: nothing is being sent. C7: with its kept record
//                              (Nguyễn recorded, Phạm on its way), listed as "still going in this tab".
//   &big=1                     every child's debt ten times larger: Batch's "Recorded in all" is eight digits
//   &paylimit=1                the first smart-family-payment payment answers 429 (retryAfter 20)
// Three more families with two children each are added for Batch Payment (no enrolments, so no
// Summary figure moves): Gia đình Phạm (one child fails under &read=fail), Gia đình Lê (no debt) and
// Gia đình Trần.
import {
  FAMILY_PAYMENT_BATCH_RUN_STORE,
  FAMILY_PAYMENT_IN_FLIGHT_STORE,
  inFlightStorage,
  keepBatchRun,
  startBatchRun,
  updateBatchRun,
  writeInFlight,
  type InFlightPayment,
} from "@/lib/familyPaymentGuard";
import { ME } from "../fixtures";
import { param } from "../helpers";
import { c1finWorld } from "./c1fin";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";
/** The pinned "today" (Hanoi): month A = October 2026, month B = November 2026. */
const PINNED_NOW = "2026-11-20T05:00:00Z";
const MONTH_A = "2026-10";
const MONTH_B = "2026-11";

/** Runs `fn` with `new Date()` and `Date.now()` held at `iso`; every other use of Date is the real one. */
function withToday<T>(iso: string, fn: () => T): T {
  const Real = Date;
  const fixed = Real.parse(iso);
  const Pinned = function (this: unknown, ...args: unknown[]) {
    if (!(this instanceof Pinned)) return Real();
    return args.length === 0 ? new Real(fixed) : new (Real as any)(...args);
  } as any;
  Pinned.prototype = Real.prototype;
  Pinned.now = () => fixed;
  Pinned.parse = Real.parse;
  Pinned.UTC = Real.UTC;
  (globalThis as any).Date = Pinned;
  try {
    return fn();
  } finally {
    (globalThis as any).Date = Real;
  }
}

// ---- the extra families (Batch Payment) -------------------------------------------------------------
const EXTRA = [
  { id: "fam-c4-pham", name: "Gia đình Phạm", kids: [["stu-c4-pham-a", "Phạm Gia Bảo"], ["stu-c4-pham-b", "Phạm Minh Châu"]] },
  { id: "fam-c4-le", name: "Gia đình Lê", kids: [["stu-c4-le-a", "Lê Hoàng Anh"], ["stu-c4-le-b", "Lê Khánh Vy"]] },
  { id: "fam-c4-tran", name: "Gia đình Trần", kids: [["stu-c4-tran-a", "Trần Đức Minh"], ["stu-c4-tran-b", "Trần Ngọc Hà"]] },
] as const;
/** What each child still owes after November (carry.carryOutDebt), made up. */
const DEBT: Record<string, number> = {
  "stu-han": 500_000,
  "stu-my": 500_000,
  "stu-c4-pham-a": 700_000,
  "stu-c4-pham-b": 300_000,
  "stu-c4-le-a": 0,
  "stu-c4-le-b": 0,
  "stu-c4-tran-a": 900_000,
  "stu-c4-tran-b": 400_000,
};
const FAILS_UNDER_READ_FAIL = new Set(["stu-my", "stu-c4-pham-b"]);

const PENDING_KEY = "c4c4c4c4-0000-4000-8000-000000000001";

export function c4finWorld(): DbPart {
  const base = withToday(PINNED_NOW, () => c1finWorld());
  const read = param("read");
  const pendingMode = param("pending");
  const payLimitMode = param("paylimit");
  const payLimit = payLimitMode === "1" || payLimitMode === "hard";
  const c4Active = !!(param("open") || read || pendingMode || payLimit || param("families") || param("leftrun"));
  const leftRun = param("leftrun");
  const withRun = leftRun === "mine" || leftRun === "other" || leftRun === "going";

  // A payment on its way when the tab was lost: written as the dialogs write it, before the send, into
  // the SAME store the dialogs read (C5, R8-FINANCE Major 3: C4 wrote sessionStorage while the code read
  // localStorage, so no capture ever showed the panel).
  const store = typeof window === "undefined" ? null : inFlightStorage();
  if (pendingMode) {
    // &ago=<minutes> (C6): any age; else 5 minutes (C7: under the 10 minutes, the young case), or 3 hours for &pending=aged.
    const agoParam = param("ago");
    const ago = agoParam ? Number(agoParam) : Number.NaN;
    const minutesAgo = Number.isFinite(ago) && ago >= 0 && ago <= 3 * 24 * 60 ? ago : pendingMode === "aged" ? 3 * 60 : 5;
    const entry: InFlightPayment = {
      // With a kept run (C7, R10 Minor 2): the payment the run was sending for Gia đình Phạm when it was cut.
      key: PENDING_KEY, familyId: withRun ? "fam-c4-pham" : "fam-1", month: MONTH_B, amount: 1_000_000, method: "Bank Transfer",
      occurredAt: `${MONTH_B}-28T00:00:00.000Z`, memo: "none", sentAt: Date.now() - minutesAgo * 60 * 1000,
      ...(pendingMode === "legacy" ? {} : { userId: pendingMode === "other" ? "user-preview-other-admin" : ME.userId }),
    };
    writeInFlight(store, [entry]);
  } else if (param("keep") !== "1") {
    // localStorage outlives a capture: a stale entry must not show up in the next screen's shot.
    try { store?.removeItem(FAMILY_PAYMENT_IN_FLIGHT_STORE); } catch { /* storage refused: nothing kept anyway */ }
  }
  // A Batch Payment run whose results were not seen (C6): written as the dialog writes it, into the same store.
  if (withRun) {
    const startedAt = Date.now() - 20 * 60 * 1000;
    keepBatchRun(store, {
      runId: "c6c6c6c6-0000-4000-8000-000000000001",
      userId: leftRun === "other" ? "user-preview-other-admin" : ME.userId,
      month: MONTH_B,
      startedAt,
      // &leftrun=going (C7, R10 Minor 4): heard from a minute ago by another tab, so it is live there.
      ...(leftRun === "going" ? { aliveAt: Date.now() - 60 * 1000 } : {}),
      families: [
        { familyId: "fam-1", amount: 1_000_000, state: "recorded" },
        // C7 (R10 Minor 2): the key of the payment it was sending, as the dialog now keeps it.
        { familyId: "fam-c4-pham", amount: 1_000_000, state: "sending", key: PENDING_KEY },
        { familyId: "fam-c4-tran", amount: 1_300_000, state: "queued" },
      ],
    }, startedAt);
  } else if (param("keep") !== "1") {
    try { store?.removeItem(FAMILY_PAYMENT_BATCH_RUN_STORE); } catch { /* storage refused: nothing kept anyway */ }
  }
  // A Batch Payment run from an earlier opening, still finishing in this tab (made up: nothing is sent).
  // C7 (R10 section 3): with its kept record, as a real run has from before its first send, so the
  // sentence that points to "A Batch Payment run whose results were not seen" points at something.
  const GOING_RUN = "c7c7c7c7-0000-4000-8000-000000000001";
  if (param("batchrun") === "going" && startBatchRun(MONTH_B, ["fam-1", "fam-c4-pham"], GOING_RUN)) {
    const startedAt = Date.now() - 2 * 60 * 1000;
    keepBatchRun(store, {
      runId: GOING_RUN, userId: ME.userId, month: MONTH_B, startedAt, aliveAt: Date.now(),
      families: [
        { familyId: "fam-1", amount: 1_000_000, state: "recorded" },
        { familyId: "fam-c4-pham", amount: 1_000_000, state: "sending" },
      ],
    }, Date.now());
    updateBatchRun({ done: 1, stopping: true });
  }

  const students = [
    ...((base.tables?.students as any[]) ?? []),
    ...EXTRA.flatMap((f) => f.kids.map(([id, full_name]) => ({
      id, full_name, family_id: f.id, is_active: true, deactivated_at: null, avatar_url: null, email: null, phone: null,
      date_of_birth: null, linked_user_id: null, secondary_user_id: null, notes: null, status_message: null, cash_on_hand: 0,
      sibling_discount_from: null, has_synthetic_login: false, migration_completed_at: null,
      created_at: "2026-02-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null,
      families: { name: f.name }, family: { id: f.id, name: f.name, email: null, phone: null, address: null }, enrollments: [],
    }))),
  ];
  const families = [
    ...((base.tables?.families as any[]) ?? []),
    ...EXTRA.map((f) => ({
      id: f.id, name: f.name, primary_user_id: null, email: null, phone: null, address: null, is_active: true, sibling_percent_override: null,
      created_at: "2026-02-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null,
      students: f.kids.map(([id, full_name]) => ({ id, full_name, email: null, phone: null, is_active: true })),
    })),
  ];

  // calculate-tuition for the family dialogs: each child's balance, or the failure asked for.
  const c1Batch = ["noanswer", "refuse", "lost400"].includes(param("batch") ?? "");
  let tuitionCalls = 0;
  const calculateTuition = (body: any) => {
    tuitionCalls += 1;
    const studentId = String(body?.studentId ?? "");
    const month = String(body?.month ?? MONTH_B);
    if (read === "limit" && tuitionCalls <= 3) {
      return { httpError: [429, { error: "Rate limit exceeded. Please try again later.", retryAfter: 40 }] };
    }
    if (read === "fail" && FAILS_UNDER_READ_FAIL.has(studentId)) {
      return { httpError: [500, { error: "Made-up failure: the tuition function could not read this child's bill. Nothing was changed." }] };
    }
    if (read === "missing" && studentId === "stu-my") {
      return { data: { studentId, month, error: "Made-up answer without a balance" }, error: null };
    }
    if (!(studentId in DEBT)) return base.functions?.["calculate-tuition"]?.(body) ?? { data: null, error: null };
    // &big=1 (C5, R8 Major 4): every debt ten times larger, so a Batch total is eight digits (33.000.000 ₫).
    const debt = DEBT[studentId] * (param("big") === "1" ? 10 : 1);
    const charge = 1_800_000;
    return {
      data: {
        studentId, month, baseAmount: charge, totalDiscount: 0, totalAmount: charge, discounts: [],
        payments: { priorPayments: 0, monthPayments: charge - debt, cumulativePaidAmount: charge - debt },
        carry: {
          carryInCredit: 0, carryInDebt: 0, carryOutCredit: 0, carryOutDebt: debt, payable: charge,
          settledInMonth: null, status: debt > 0 ? "debt" : "settled", message: "",
        },
      },
      error: null,
    };
  };

  // smart-family-payment, as the live function (v10) answers a keyed request: a payment is recorded
  // once under its key; `{ lookup: true, idempotencyKey }` says whether it was, writing nothing.
  const recordedKeys = new Set<string>(pendingMode === "recorded" ? [PENDING_KEY] : []);
  let paymentCalls = 0;
  const smartFamilyPayment = (body: any) => {
    const key = typeof body?.idempotencyKey === "string" ? body.idempotencyKey.toLowerCase() : null;
    const keyed = (o: Record<string, unknown>) => (key ? { ...o, keyed: true, retryKey: key } : o);
    if (body?.lookup === true) {
      if (pendingMode === "old" && key === PENDING_KEY) {
        // A deploy from before the key: the lookup is refused as malformed (no family, amount or month).
        return { httpError: [400, { error: '[\n  {\n    "code": "invalid_type",\n    "expected": "string",\n    "received": "undefined",\n    "path": ["familyId"],\n    "message": "Required"\n  }\n]' }] };
      }
      if (pendingMode === "unknown" && key === PENDING_KEY) {
        return { httpError: [503, keyed({ error: "This payment's key could not be looked up (made up). Nothing was recorded by this check: try again.", unknown: true })] };
      }
      if (pendingMode === "deleted" && key === PENDING_KEY) return { data: keyed({ recorded: false, deleted: true }), error: null };
      return { data: keyed({ recorded: !!key && recordedKeys.has(key) }), error: null };
    }
    paymentCalls += 1;
    if ((payLimitMode === "1" && paymentCalls === 1) || payLimitMode === "hard") {
      // The rate limit answers before anything is read: nothing recorded, no key on the answer.
      return { httpError: [429, { error: "Rate limit exceeded. Please try again later.", retryAfter: payLimitMode === "hard" ? 1 : 20 }] };
    }
    const familyId = String(body?.familyId ?? "");
    const kids = familyId === "fam-1" ? ["stu-han", "stu-my"] : (EXTRA.find((f) => f.id === familyId)?.kids.map(([id]) => id) ?? []);
    if (key && recordedKeys.has(key)) {
      return { data: keyed({ success: true, repeat: true, parentPaymentId: key, totalPayment: body?.amount, allocations: kids.map((id) => ({ studentId: id })), message: "Recorded once: this payment was sent again with the same key, and nothing more was recorded." }), error: null };
    }
    if (key) recordedKeys.add(key);
    return {
      data: keyed({ success: true, parentPaymentId: key ?? "preview-unkeyed", totalPayment: body?.amount, allocations: kids.map((id) => ({ studentId: id })) }),
      error: null,
    };
  };

  pressFromAddress();

  return {
    ...base,
    tables: { ...base.tables, students, families },
    functions: {
      ...base.functions,
      // Only for this file's states; C1's batch modes (&batch=noanswer|refuse|lost400) keep their own
      // answers, and without any of these parameters the fixture answers exactly as C1 built it.
      ...(c4Active && !c1Batch ? { "calculate-tuition": calculateTuition, "smart-family-payment": smartFamilyPayment } : {}),
    },
    fail: [...(base.fail ?? []), ...(param("families") === "fail" ? ["students"] : [])],
  };
}

// ---- pressing what a person would press, so each state has an address -------------------------------
type Step = { what: string; ready: () => HTMLElement | null; run: (el: HTMLElement) => void };

const words = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
const enabled = (el: HTMLElement | null) => (el && !(el as HTMLButtonElement).disabled && el.getAttribute("data-disabled") === null ? el : null);
const buttonWhere = (match: (t: string) => boolean, inDialog = false): HTMLElement | null => {
  const root: ParentNode = inDialog ? document.querySelector('[role="dialog"]') ?? document : document;
  return enabled(Array.from(root.querySelectorAll<HTMLElement>("button")).find((b) => match(words(b))) ?? null);
};
const click: Step["run"] = (el) => el.click();
const choose = (trigger: () => HTMLElement | null, option: (t: string) => boolean, what: string): Step[] => [
  {
    what: `open ${what}`,
    ready: () => enabled(trigger()),
    run: (el) => { el.focus(); el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); },
  },
  {
    what: `pick ${what}`,
    ready: () => Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find((o) => option(words(o))) ?? null,
    run: (el) => { el.focus(); el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); },
  },
];
const setMonth = (selector: string, month: string): Step => ({
  what: `month ${month}`,
  ready: () => document.querySelector<HTMLElement>(selector),
  run: (el) => {
    const input = el as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, month);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  },
});
const monthWords = (m: string) =>
  new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const confirmMonth = (m: string): Step[] =>
  choose(
    () => Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"] button[role="combobox"]')).find((b) => words(b) === "Confirm tuition month") ?? null,
    (t) => t === monthWords(m),
    "the tuition month",
  );

let pressed = false;
function pressFromAddress() {
  if (pressed || typeof window === "undefined") return;
  pressed = true;
  const open = param("open");
  if (!open) return;
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(param("month") ?? "") ? param("month")! : MONTH_B;
  const steps: Step[] = [];
  if (open === "family") {
    steps.push({ what: "Record a family payment", ready: () => buttonWhere((t) => t === "Record a family payment"), run: click });
    steps.push(setMonth("#smart-family-month", m));
    if (param("family") === "nguyen" || param("read")) {
      steps.push(...choose(() => document.querySelector<HTMLElement>("#smart-family-family"), (t) => t === "Nguyễn family", "the Nguyễn family"));
    }
    if (param("confirm") === "1") steps.push(...confirmMonth(m));
    // C7 (R10 Minor 6): the amount filled from the family's debt, then Record pressed (with &confirm=1).
    if (param("press") === "record") {
      steps.push({ what: "Settle All", ready: () => buttonWhere((t) => t === "Settle All", true), run: click });
      steps.push({ what: "Record", ready: () => buttonWhere((t) => /^Record \d/.test(t), true), run: click });
    }
  } else if (open === "batch") {
    steps.push({ what: "Batch Payment", ready: () => buttonWhere((t) => t === "Batch Payment"), run: click });
    steps.push(setMonth("#batch-family-month", m));
    const step = param("step");
    if (step === "configure" || step === "results") {
      steps.push({ what: "Select all", ready: () => buttonWhere((t) => t === "Select all", true), run: click });
      if (step === "results" || param("confirm") === "1") steps.push(...confirmMonth(m));
      steps.push({ what: "Next", ready: () => buttonWhere((t) => t === "Next", true), run: click });
      if (step === "results") {
        steps.push({ what: "Record", ready: () => buttonWhere((t) => /^Record \d/.test(t), true), run: click });
      }
    } else if (param("confirm") === "1") {
      steps.push(...confirmMonth(m));
    }
  } else if (open === "close") {
    steps.push({ what: "Close", ready: () => buttonWhere((t) => /^(Re-close|Close) [A-Z][a-z]+ \d{4}$/.test(t)), run: click });
  }
  let at = 0;
  const started = Date.now();
  const timer = window.setInterval(() => {
    if (at >= steps.length) { window.clearInterval(timer); return; }
    const el = steps[at].ready();
    if (el) {
      steps[at].run(el);
      at += 1;
    } else if (Date.now() - started > 150_000) {
      window.clearInterval(timer);
      console.error(`[preview:c4fin] could not press "${steps[at].what}"`);
    }
  }, 250);
}

export const C4_FIN_SCREENS: Record<string, ScreenDef> = {
  // Replaces C1's entry of the same id (registered later in screens/index.ts): the same world, months pinned.
  "fin-periods": { role: "admin", path: "/admin", query: { tab: "finance" }, name: ADMIN, build: c4finWorld },
};

/** For the status file's recipe. */
export const C4_FIN_MONTHS = { A: MONTH_A, B: MONTH_B } as const;
