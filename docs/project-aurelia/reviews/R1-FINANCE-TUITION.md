# R1-FINANCE-TUITION: independent review of FIN-PAY and FIN-TUITION

Reviewer: independent, built nothing here. Read-only: no database, network, tsc, vite or tests. Diffs read in full: `git diff 5cf480a9 aurelia/fin-pay -- src/` (14 files) and `git diff dbb49f55 aurelia/fin-tuition -- src/` (18 files). Both branches are merged into the current HEAD unchanged (`git diff aurelia/fin-pay HEAD` / `aurelia/fin-tuition HEAD` over their files is empty). The shared `ConfirmDestructiveDialog` change is commit `c6b86049` on HEAD.

## Verdicts

- Family tuition statement (/tuition as a family): **80/100 - NEEDS REFINEMENT**
- Finance overview and tuition lists (admin): **68/100 - NEEDS REFINEMENT**
- Payment dialogs and registers (record, batch, family, reverse, recorded, audit register, expenditures): **70/100 - NEEDS REFINEMENT**

**Money result first: no server call, argument, filter, order of operations, compare-and-set condition, month confirmation or money calculation changed in either package.** The only changes near writes are call sites (listed under "Verified in code" a and d), each running the same function with the same arguments, and each the same or safer. No new arithmetic on money was introduced and none was altered (b).

## Scoring

### 1. Family tuition statement

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | family-tuition-due-375.png: one hero figure under the 2 px ink rule, lines as a `<dl>`, amounts right and whole; but the line "Tuition for November 2026" repeats the eyebrow above the name and, with no discount, repeats "Lessons" figure for figure. |
| Information hierarchy | 15 | 4 | What is owed is the first figure after the name and the largest; "Unpaid" is a red badge on a bill that is not overdue (finding M1). |
| Animation (from code) | 15 | 4 | Nothing animates a figure; spinners `motion-safe:`; skeleton is static shape. Motion judged from code, not seen. |
| Functional completeness | 15 | 4 | Loading / failed (with Retry, "does not mean nothing is owed") / none (with earlier debt) / unresolved (no total) / held all present; the unresolved state still offers the PDF bill with a total (m4). |
| Navigation | 10 | 4 | Month control first, then the child; bill and lessons as sections. |
| Responsive | 8 | 4 | 375 shots: no overflow, bilingual lines stack, lesson rows are list rows; the Vietnamese month stays English ("Học phí: November 2026"). |
| Accessibility | 7 | 4 | h1 child name, h2 total, sr-only h3, `role="status"`/`note`, `lang="vi"`; status badge colour + icon + word. |
| Performance | 5 | 4 | Name read from the shell cache with `skipToken` (no request); no new query. |
| Consistency | 5 | 4 | Same statement recipe as the admin per-student tab. |

Points: 16+12+12+12+8+6.4+5.6+4+4 = **80**.

### 2. Finance overview and tuition lists (admin)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | admin-finance-1280.png: calm hairline StatRows, but Net Profit (the one figure under the 2 px rule) is the same size as eight other figures; admin-student-tuition-1280.png: the hero is "Outstanding 0 ₫" while Final Payable 1.995.000 ₫ is body size, and "Settled" appears twice. |
| Information hierarchy | 15 | 3 | Summary reads well; per-student tab puts a 0 in the hero; "Outstanding" heads a credit amount (m2). |
| Animation (from code) | 15 | 4 | framer `motion.div` empty state removed; filter chips `duration-hec-hover`; spinners motion-safe. Not seen. |
| Functional completeness | 15 | 4 | Failed reads now ErrorState everywhere it was 0 / "No students found" / "All tuition reviewed!"; payroll failure no longer prints 0 ₫ salary. |
| Navigation | 10 | 3 | Nine views in one UnderlineTabs strip, ungrouped; on a phone the strip is cut mid-word ("Bulk Downlo"); an unknown `?sub=` renders a blank page with no tab selected (m1). |
| Responsive | 8 | 3 | The Finance > Tuition list could not be seen (both shots blank, see "Could not judge"); code gives a RowList below `xl`. |
| Accessibility | 7 | 4 | `aria-pressed` chips, labelled sort/refresh, names as links, live result count. |
| Performance | 5 | 4 | No new queries; `visibleRows` memo filters in memory. |
| Consistency | 5 | 3 | Review queue still uses stat cards beside StatRows elsewhere; `getIvoryTuitionStatusBadge` now everywhere (good). |

Points: 12+9+12+12+6+4.8+5.6+4+3 = **68.4**.

### 3. Payment dialogs and registers

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | admin-dialog-close-1280.png: the close dialog's content is clipped on the right, the destructive label reads "Close tuition for Novemb" and the three counts are off-screen (M2). |
| Information hierarchy | 15 | 4 | Reverse dialogs name child, month, amount, "What will change"; Record button carries the amount. |
| Animation (from code) | 15 | 4 | Spinners motion-safe; no animated amounts. Not seen. |
| Functional completeness | 15 | 3 | Dialogs stay open until the server answers; but Recorded shows the previous month's bills under a "could not be loaded" panel (M3); reverse failures are a toast only, not in the dialog (m3). |
| Navigation | 10 | 4 | Verb-labelled exits ("Close without recording", "Keep the payment"). |
| Responsive | 8 | 3 | Expenditures and the audit register have RowLists; Recorded (8 columns, inline edit) still has no phone form (status file says so). |
| Accessibility | 7 | 4 | Labels tied with `htmlFor`, amount help via `aria-describedby`, `aria-invalid`, icon buttons named with child and amount, safe button focused. |
| Performance | 5 | 4 | No change to queries. |
| Consistency | 5 | 3 | Failure panel in ConfirmDestructiveDialog uses shadcn `destructive` tokens, not `hec-danger`; Recorded still on the old Table. |

Points: 12+12+12+9+8+4.8+5.6+4+3 = **70.4**.

## Findings (most severe first)

No Blocker: no figure, call or write moved.

**[Major] M1 Red "Unpaid" on bills that are not overdue (family statement and every admin list).** Evidence: family-tuition-due-375.png and family-tuition-overdue-1280.png (top right of the total: red "Unpaid" chip on a November bill seen in November); `src/lib/tuitionStatus.tsx:64` `unpaid: { variant: "destructive" }`, now used by `pages/Tuition.tsx:166`, `TuitionStudentTable.tsx`, `TuitionStudentCard.tsx`, `AdminTuitionList.tsx`. Why: DS s.14 "Red on an amount means exactly one thing: overdue or owed after a failure, and the word says so". A parent sees an alarm on a bill issued this month; there is no overdue date in the data (FIN-TUITION status, "Needs backend"), so the page cannot know it is overdue. Fix: in `ivoryTuitionStatus` make `unpaid` `variant: "warning"` (or neutral) with the same word, until an overdue date exists; keep red for a future "Overdue since ..." state only. File: `src/lib/tuitionStatus.tsx` (shared, lead's file; one-line change, same words, no logic).

**[Major] M2 Close-month dialog clipped: destructive label cut, the count to be snapshotted invisible.** Evidence: admin-dialog-close-1280.png (description cut at "int", "ex", "tui"; summary panel values off the right edge; button "Close tuition for Novemb"). Cause: the new label `Close tuition for ${formatMonthLabel(month)}` (`CloseMonthDialog.tsx:218`) in a non-wrapping `DialogFooter` row inside `max-w-md` (`:121`, `:196`) widens the grid column past the box, so everything is clipped. Why: the admin confirms an immutable snapshot without seeing how many students it writes; a cut verb on a destructive button. Fix: `DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap"`, both buttons `w-full sm:w-auto`, and `min-w-0 break-words` on the description; or shorten the label to `Close ${formatMonthLabel(month)}` (title already says "tuition"). Verify at 1280 and 375 that "To be snapshotted N" is visible. File: `src/components/admin/CloseMonthDialog.tsx`.

**[Major] M3 Finance > Recorded: a failed reload shows the previous month's bills under the new month's error panel.** Evidence: `RecordedPaymentManager.tsx` `loadInvoices` (catch sets `loadFailed` but leaves `invoices`), `rows` (`:324`) filters `invoices` with no month check, panel at `:417` says "The list below is not empty; it did not arrive", and the table at `:447` renders `rows` whenever there are any. Switch month, the read fails: October's figures, labels, "Left to pay" and edit/reverse buttons sit under "The bills for November 2026 could not be loaded". The writes are protected (both handlers throw when `invoice.month !== selectedMonth`), but the figures read as November's. Pre-existing stale state, made misleading by the new sentence. Fix: when `loadFailed` is set, render only the error row (`loadFailed ? <error row> : rows...`), or filter `rows` by `inv.month === selectedMonth`. Display only; do not touch `loadInvoices`' query. File: `src/components/admin/RecordedPaymentManager.tsx`.

**[Minor] m1 Unknown `?sub=` renders an empty Finance page with no tab selected.** Evidence: admin-finance-tuition-1280.png and -375.png (blank under the strip, no underline). `FinanceTab.tsx:38` `searchParams.get("sub") || "summary"` accepts any value. Fix: `const raw = searchParams.get("sub"); const sub = FINANCE_VIEWS.some(v => v.value === raw) ? raw! : "summary";`. File: `src/components/admin/tabs/FinanceTab.tsx`.

**[Minor] m2 Admin per-student tab: hero is "Outstanding" even for a credit or 0.** Evidence: admin-student-tuition-1280.png (0 ₫ display size, Final Payable at body size, "Settled" badge twice); `StudentTuitionTab.tsx:275-279` heading fixed "Outstanding" over `carryOutDebt > 0 ? carryOutDebt : carryOutCredit`. A 700.000 ₫ credit reads "Outstanding 700.000 ₫" in display size with "Overpaid - Credit" in small text under it. Fix: heading follows the same three branches as the caption ("Amount due" / "Credit" / "Fully settled"), drop the second status badge (the status bar at `:200` already has it). Same figure. File: `src/components/student/StudentTuitionTab.tsx`.

**[Minor] m3 Reverse-payment failures are shown only as a toast.** `RecordedPaymentManager.tsx` and `LedgerBalanceInspector.tsx` reverse dialogs stay open on failure (good) but the reason is a toast; DS s.14: "a failure is shown inside the dialog in `text-hec-danger`, in words". Fix: keep a `reverseError` state set where the handlers call `toast.error` (display only), render it `role="alert"` under the panel, clear on open. Files: the two above.

**[Minor] m4 Unresolved sibling state still offers "Download Invoice" and "Received with thanks".** family-tuition-unresolved-375.png; `pages/Tuition.tsx:190, :315`. The page hides the total but the PDF one tap below prints one. Fix: when `unresolved`, hide `documents` (or label it "available once the family discount is worked out"). File: `src/pages/Tuition.tsx`.

**[Minor] m5 Duplicate line and label on the statement.** `pages/Tuition.tsx:118` and `:272` both use `tuition.forMonth`; with no discount "Lessons" and "Tuition for November 2026" print the same figure (due-375). Fix: label the line `tuition.monthTotal` ("This month's tuition"), and show the Lessons line only when a discount sits between them. Vietnamese month names ("Học phí: November 2026") are English inside the Vietnamese line: format the month with a `vi` dayjs locale or "tháng 11/2026" for the `vi` variable. File: `src/pages/Tuition.tsx`, `src/lib/copy/familyTuition.ts`.

**[Minor] m6 Net Profit is not the largest number on the Summary.** admin-finance-1280.png; `FinanceSummary.tsx:241` uses `text-hec-figure`, the same as the StatRow figures. Fix: `text-hec-display` for Net (DS s.14: the total is the largest number). File: `src/components/admin/FinanceSummary.tsx`.

**[Minor] m7 ConfirmDestructiveDialog failure panel uses shadcn tokens and raw DB text.** `ConfirmDestructiveDialog.tsx:81` `border-destructive/30 bg-destructive/10 text-sm text-destructive`; for a template with booked costs it prints "It did not work: update or delete on table ... violates foreign key constraint" while the toast says it in words. Fix: `border-hec-danger/30 bg-hec-danger-tint text-hec-small text-hec-danger`; optionally accept a `describeError` prop so callers pass their friendly sentence. File: lead's shared file.

**[Minor] m8 (outside both packages) Month-owing suggestion wraps one word per line in Record payment.** admin-dialog-payment-1280.png ("Still / owes / 600.000 / ₫ ..."). `TuitionMonthConfirmation.tsx:44` `min-w-0 flex-1` sentence beside a non-shrinking caption span. Fix: make the caption `basis-full` (or put it in the same span). Owner: whoever owns `TuitionMonthConfirmation.tsx`.

**[Minor] m9 Phone strip of nine Finance views has no grouping and is cut mid-word at 375** (admin-finance-tuition-375.png "Bulk Downlo"). Builder flagged grouping as a navigation decision; at least add an edge fade or scroll hint. File: `FinanceTab.tsx` / `UnderlineTabs`.

## Verified in code (a-g)

**a. Calls before and after, every changed file.** No difference in any `supabase.from(...)`, `.rpc(...)`, `functions.invoke(...)`, argument, filter, order, compare-and-set or month confirmation.
- FIN-PAY: `ExpendituresManager` delete `from("expenditures").delete().eq("id", id)` unchanged; call site `mutate(exp.id)` on the row became `mutateAsync(pendingDelete.id)` from the confirm. `RecurringExpendituresManager` delete `from("recurring_expenditures").delete().eq("id", id)` unchanged; `confirm()`+`mutate` became confirm dialog + `mutateAsync`; apply mutation unchanged (banner now only renders after both reads). `RecordedPaymentManager` `from("invoices").select(...).eq("month").order(...)` and `fetchEnrolledStudentIds` unchanged; `handleSaveEdit` / `handleReversePayment` (`recordPayment` with `expectedRecorded`, `paymentKeys`, `reverseMonth.confirmed` check) unchanged; `AlertDialogAction` -> `Button` (same handler). `LedgerBalanceInspector` `functions.invoke("delete-payment", { paymentId, deleteReason })` unchanged; now awaited inside `setReversing`. `QuickPayPanel` `useLiveTuitionData`, `recordPayment`, `tuitionMonth` unchanged (destructuring adds `isError`, `isFetching`). `ReconciliationRegister` `useRegister` and rpc `decide_tuition_reconciliation_item` / `buildLegs` / `legsProblem` unchanged. `RecordPaymentDialog`, `BatchPaymentDialog`, `SmartFamilyPaymentModal`, `BatchFamilyPaymentModal`, `CloseMonthDialog`: handlers, payloads and invokes unchanged; only `onOpenChange` now ignores a close while the request runs. `DiscountManager`, `SiblingDiscountCompute`, `FamilyPaymentActivityLog`: text and states only.
- FIN-TUITION: `Tuition.tsx` adds one `useQuery({ queryKey: shellStudentsKey(...), queryFn: skipToken })` (reads cache, makes no request); `useStudentMonthFinance` unchanged. `AdminTuitionList` query and `refetchInterval` unchanged; `visibleRows` filters names in memory. `AdminTuitionListEnhanced`, `FinanceSummary`, `StudentTuitionTab`, `TuitionReviewQueue`: destructuring only (`isError`, `refetch`, `isFetching`). `TuitionReviewQueue` `confirmMutation.mutate(ids)` and `StudentTuitionReviewCard` `confirm-tuition` / `calculate-tuition` mutations unchanged. `FinanceTab` `setSearchParams(next, { replace: true })` and the nine `sub` values unchanged.

**b. Arithmetic on money.** None introduced, none altered. Unchanged in place: `MonthMoneyTiles` `rate`, `receipts`; `TuitionStudentTable` `getPaymentStatus({...})` (moved from row loop into `rows` map, same five arguments) and `balanceText` (verbatim old expression, `Math.abs`); `RecordedPaymentManager` `left = payable - recordedPayment`; `QuickPayPanel` `getOutstanding`, `totalToCollect` (pre-existing, now also printed on the button); `SiblingDiscountCompute` `recalculatedDiscount` (now labelled "Estimated"); `SmartFamilyPaymentModal` waterfall (now labelled preview); `PriorBalanceBreakdown` running balance; `ExpendituresManager` `Math.round(parseFloat())`. Fallbacks unchanged (`?? 0` in `FinanceSummary` figures, `recorded_payment ?? 0`, `|| 0` in review card). New expressions are display choices only: `RecordedPaymentManager` dialog amount `invoices.find(...)?.recorded_payment ?? currentValue` (the same figure the handler reverses), `LedgerBalanceInspector` label `debit > 0 ? debit : credit`, sign prefixes `-${formatVND(...)}` on discounts and carry-in credit, `totalDiscount !== 0` to hide a "-0 ₫" line.

**c. What a person reads.** Family: headline = `getBalanceDisplay()` (calculate-tuition `carry.carryOutDebt` / `carryOutCredit`), lines `baseAmount`, `totalDiscount` and `discounts[]`, `totalAmount`, `carryInDebt`/`carryInCredit`, `payable` = `payableFrom(data.carry)` i.e. `carry.payable` shown, never re-added (null -> "Figure unavailable"), `monthPayments`. Held: the calculator answers the SAVED figures and the page prints them; it shows a family-worded bilingual sentence instead of the server's `held.message` (that sentence names today's alternative price and "an admin can approve", so not showing it to a parent is right; the admin tab shows the server's sentence). Unresolved: warning panel, no total (yes), PDF still offered (m4). Failed read: ErrorState "does not mean nothing is owed" (yes). Admin lists: `finalPayable`, `recorded_payment`, `balance`, carry fields from `useLiveTuitionData`, unchanged; failed read is ErrorState, not "No students found" / "All tuition reviewed!" / "All caught up" (yes); FinanceSummary failure shows ErrorState and payroll failure "figure unavailable" instead of 0 ₫ (yes); Recorded failure: see M3. On-screen text differences are exactly the builders' tables: "-0 ₫" discount line now hidden, review-card discount gains a minus, `MonthMoneyTiles` no longer truncated, "Still owed" adds the word "Owed", badges gain icons. No figure's digits, rounding or currency format changed.

**d. Success and failure.** Every dialog shows success only after the server answered (toasts/seals sit after the awaited calls, unchanged). Dismissal mid-request is now blocked in all nine dialogs; double submit is blocked by `disabled` on `saving` / `loading` / `processing` / `isPending` / `busy` / `reversing`. The four changed call sites:
1. Expenditure delete: before, one click deleted; now confirm -> `mutateAsync`. Success: closes, toast. Failure: rejection caught by the dialog, stays open with the message, plus the mutation's toast. Second click: disabled while busy. Safer.
2. Recurring template delete: before `window.confirm` + `mutate`; now the same as 1. Safer.
3. Recorded reverse (`AlertDialogAction` -> `Button`): before, the dialog closed on click, even when the month was not confirmed. Now: guard toasts keep it open; success closes it via `setReversingInvoice(null)`; a refusal keeps it open, reloads the bills, and a retry reverses the fresh `recorded_payment` with `expectedRecorded` = that value (compare-and-set intact). `handleReversePayment` catches everything: no unhandled rejection. Safer; failure only as toast (m3).
4. Ledger reverse: same; `handleReversePayment` catches internally, the new `try/finally` only resets `reversing`. Safer.

**e. ConfirmDestructiveDialog (lead's change).** Money callers: `ExpendituresManager`, `RecurringExpendituresManager` (reject on a real failure only: right), `FamilyDetail` `removeFromFamily` (resolves on "refused", so it still closes with a toast: no regression, failure not shown inside), `AttendanceRepairTool` `callRepair` (catches internally; resolves). No caller rejects for a non-failure. The new state resets on open; Escape is ignored while busy. Token use: m7.

**f. DS s.14.** Amounts ink, tabular, `whitespace-nowrap` in every changed file; `truncate` removed from `MonthMoneyTiles`. Green-on-amount removed ("Total recorded", Outstanding), red-on-amount removed (Recorded "Left to pay", register difference, ledger badge, debt badges) except "Still owed" (red with its word) and Net "Loss" (red with its word). Discounts ink with a minus (family, admin tab, review card). Verb buttons and no "Cancel" exits in every changed dialog. Remaining violation: red "Unpaid" (M1).

**g. Historical payments and month confirmation.** No changed file lists or re-labels `payments` rows; `MonthMoneyTiles` keeps opening balances out of "Received this month" (shown as "opening"). `useTuitionMonthConfirmation` usage in QuickPay, Recorded (reverse), RecordPaymentDialog, BatchPaymentDialog is untouched; `reverseMonth.confirmed` is still checked first in `handleReversePayment`. Required exactly as before: yes.

## What is good and must not be lost

- Every "failed read looks like nothing owed / all done" path the inventory listed is now an ErrorState with Retry, and the family wording "This does not mean nothing is owed" is exactly right.
- The family statement: one hero figure, `carry.payable` printed as given, unresolved as words, held figures as saved, `sincePaid` sentence bilingual.
- Reverse dialogs that name child, month and amount, list consequences that match the server's real rules (delete-payment refusal, FK restrict, closed payroll trigger), and stay open until the server answers.
- Browser previews (sibling estimate, family waterfall, balance preview) are now labelled as previews, not facts.
- The "Money lines untouched" discipline in both status files held up under check.

## Could not judge

- Finance > Tuition list (`AdminTuitionListEnhanced`, table and RowList, sticky `Thead` under the sticky summary strip): both screenshots are blank under the tab strip, almost certainly a harness `?sub=` value the page does not know (m1); judged from code only.
- Dark mode: no dark screenshots of these screens.
- Motion: judged from code, not seen.
- Recorded, Audit register, Expenditures, Quick Pay, batch dialogs and the reverse dialogs: no screenshots; judged from code.
- Vietnamese drafts are marked `draft: true`; not read by a Vietnamese speaker.
- The admin student tab's class breakdown shows 1.995.000 -105.000 = 1.890.000 beside Current Charges 1.995.000, and "(cls-a1)" as a class name: made-up data, not the page.
