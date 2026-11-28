Where I am / next step: 14 of the package's files done and committed (written, not run). Next, if the lead wants it: the Automation repair tools, discount/* modals and invoice/* (untouched), and a phone RowList for Finance > Recorded.

# FIN-PAY status (Package P2: payments, ledgers, expenditures, discounts, documents)

Branch `aurelia/fin-pay`, base `5cf480a9`. Nothing was type-checked, rendered or tested (shared machine rule). Every path in the prompt was found at `src/components/admin/<name>.tsx` (none lives in a subfolder); `discount/*` = AssignDiscountModal, EditDiscountModal, EditEnrollmentDiscountModal, SiblingDiscountCard, StudentDiscountsTab; `invoice/*` = InvoiceDownloadButton, InvoicePrintView.

## 1. Screens, tabs and dialogs

| Screen / dialog | What was wrong | What I changed | Loading / empty / failed / ready | Phone form | Left |
|---|---|---|---|---|---|
| Finance > Expenditures (`ExpendituresManager`) | One-click delete; failed read looked like "No expenditures"; unlabelled icon buttons; inputs without labels tied | Delete behind `ConfirmDestructiveDialog` (title names category + amount; date, memo, "cannot be undone", what will change, payroll-row note); Aurelia table parts with `TdNum` + `Money`; `RowList` below sm; `ErrorState` with Retry; `EmptyState`; labels `htmlFor`, amount help via `aria-describedby`; verb buttons ("Add expenditure" / "Save changes" / "Close without saving") | yes / yes / yes / yes | yes | Payroll-sourced rows still show edit/delete (hiding them is a behaviour change: lead's call) |
| Recurring templates (`RecurringExpendituresManager`) | `window.confirm` delete; failed read looked like "No templates"; "All applied" banner shown while loading or after a failed read | Delete behind `ConfirmDestructiveDialog` (names category + monthly amount, says the database refuses a template with booked costs); `ErrorState` + Retry; `SkeletonRows`; banner only after both reads answered; "Apply all N to <Month>" / "Applying..." | yes / yes / yes / yes | list already stacks | - |
| Finance > Recorded (`RecordedPaymentManager`) | Reverse dialog closed on click before the answer, no danger panel, "Cancel"; failed bill read showed "No bills for this month"; red/green "Left to pay"; icon buttons unlabelled | Reverse dialog per DS s.14 (title names the child, amount from the bill as it is now, what will change, "Keep the payment" focused / "Reverse the payment" / "Reversing...", stays open until record-payment answers, not dismissible while running); `ErrorState` for the bills read and for the checks (Retry = `checks.refetch`); "Left to pay" in ink; every row button has an `aria-label` naming the child | yes / yes / yes / yes | no (8-column table with inline edit; needs a RowList with the edit form) | phone form |
| Finance > Audit (`ReconciliationRegister`) | Failed read was a grey sentence; horizontal scroll on phone; negative difference red; a final decision with no closing sentence | `ErrorState` + Retry (`EmptyState kind=failed` for the not-installed case); `SkeletonRows`; `RowList` below sm; `EmptyState kind=filtered`; live result count; filter labels tied; per-child inputs labelled; "You are settling X, month, as Y; once recorded it is not changed here" before the button; "Record the decision" / "Recording..." / "Close without deciding" | yes / yes / yes / yes | yes (item table) | pattern summary table still scrolls on phone (4 columns) |
| Activity log (`FamilyPaymentActivityLog`) | No error branch (failure = "No activity") | `ErrorState` + Retry, `SkeletonRows`, `EmptyState` | yes / yes / yes / yes | already a list | - |
| Record payment (`RecordPaymentDialog`) | Browser balance preview not labelled; red/green "Outstanding"; save disabled with no reason; Escape closed mid-save | Preview labelled "Preview ... Worked out on this page. The bill shows record-payment's figure once it has saved", neutral panel; "Outstanding" ink; amount help / error tied by `aria-describedby` (`aria-invalid` with the exact disable condition); labels tied; "Record 1.200.000 ₫" / "Deduct ..." / "Recording..."; no close while saving | n/a (dialog) | stacks at 400 px | - |
| Batch payment (`BatchPaymentDialog`) | Escape closed mid-save; "Cancel" | No close while saving; "Close without recording"; "Recording..." | n/a | unchanged | per-row labels not reviewed |
| Single family payment (`SmartFamilyPaymentModal`) | Allocation preview not labelled as such; red "Owes" badge; could close mid-request | Caption "A preview worked out on this page ... smart-family-payment decides the real split"; "Total applied (preview)"; neutral debt badge; "Record <amount>" / "Recording..." / "Close without recording"; no close while recording; labels tied | n/a | already stacks | - |
| Batch family payment (`BatchFamilyPaymentModal`) | Could be dismissed during processing ("Please don't close"); red debt badge | No dismiss while processing; neutral badge; "Record <total>" ; "Close without recording" | n/a | unchanged | settle-all preview not labelled (see Needs the lead) |
| Quick Pay (`QuickPayPanel`) | Failed bill read showed "All caught up" (a failure read as success) | `ErrorState` + Retry before the empty state; `SkeletonRows`; search labelled; amount on the record button | yes / yes / yes / yes | unchanged | - |
| Tuition close (`CloseMonthDialog`) | Same wording as payroll close; "Cancel"; could close mid-run | "Close tuition for <Month>?", sentence that payroll closes separately; "Keep the month open" / "Close tuition for <Month>" / "Closing..."; no dismiss mid-run | n/a | unchanged | - |
| Discounts (`DiscountManager`) | Confirm titles did not name the child | Titles name the child; end-now says a discount still counts for a month it was in force on any day; row menu `aria-label` names the child | unchanged | unchanged | phone card layout; error branches for the three reads |
| Siblings (`SiblingDiscountCompute`) | Browser-computed discount shown as if final; emoji; red/green status words | "Estimated discount" + caption that the function decides on Apply; icon instead of emoji; ink status words; "Apply the discounts for <Month>" / "Applying..." / "Close without applying"; "Save setting" / "Saving..." | unchanged | unchanged | - |
| Ledger inspector (`LedgerBalanceInspector`) | Reverse dialog did not name amount, date or child, closed before the answer; balance as a red/green badge called "Current Balance" while it sums only the 50 rows shown | Reverse dialog per DS s.14 (title with amount and date, child and month, what will change incl. the refusal case, "Keep the payment" / "Reverse the payment" / "Reversing...", stays open until delete-payment answers); balance in ink, labelled "Balance of the last N entries shown"; labels tied; tabular amounts | partly (no error branch) | selects stack | error states (reads ignore `error`) |
| ManualTuitionRecalc, InvoiceStatusManager, PaymentIntegrityRepair, GenerateTuition, TuitionBulkDownload, FamilyTuitionExplainer, discount/*, invoice/* | - | Not touched (time; no destructive one-click or `confirm()` found in them) | - | - | all of item 2-4 |

## 2. Defect fixes

- `ExpendituresManager.tsx` (delete button, was :335-338): before, one click deleted the row. After, the click opens a confirm; `deleteMutation.mutateAsync(id)` (same `mutationFn`) runs only on "Delete the expenditure".
- `RecurringExpendituresManager.tsx` (was :716): before, `window.confirm`; after, `ConfirmDestructiveDialog`, same `deleteMutation` via `mutateAsync`.
- `RecordedPaymentManager.tsx` reverse dialog: before, `AlertDialogAction` closed the dialog on click while `handleReversePayment` was still running; after, a plain `Button` runs the same handler and the handler's own `setReversingInvoice(null)` closes it on success. A failure now leaves the dialog open (toast as before).
- `LedgerBalanceInspector.tsx` reverse dialog: same change; the handler is awaited inside a `reversing` flag for the "Reversing..." label.
- `QuickPayPanel.tsx`: a failed `useLiveTuitionData` read now shows `ErrorState`, no longer "All caught up".
- `RecurringExpendituresManager.tsx`: the "All recurring expenses applied" banner waits for both reads.
- `RecordedPaymentManager.tsx`: a failed bills read shows `ErrorState` (new display-only `loadFailed` state set in the existing catch) instead of "No bills for this month".

## 3. Strings added
Admin screens only, English only (no Vietnamese on these screens today). All listed in section 1; none in `src/lib/copy/`.

## 4. Needs the lead
- `src/components/ConfirmDestructiveDialog.tsx` (not mine): it closes after `onConfirm` even when it throws, so a failed delete shows only the toast. DS s.14 wants the failure inside the dialog. Suggested change: catch the error, keep the dialog open and render `error.message` in `text-hec-danger` under the description; close only on success.
- Payroll-sourced expenditure rows (`source_kind = "payroll"`) still offer edit and delete; the inventory suggests a lock glyph. That hides an action, so it is your call.
- Previews to watch with fixtures: Recorded with a failed `invoices` read; Quick Pay with `useLiveTuitionData` erroring; Expenditures and Recurring with an erroring query; the register at 375 px.

## 5. Needs the lead / backend: browser arithmetic left exactly as it was
| File:line (current) | What | Labelled now | Risk, my view |
|---|---|---|---|
| `SiblingDiscountCompute.tsx:277-282` | `Math.round(winner_base * percent / 100)` | yes, "Estimated discount" + caption | highest: a second discount rule; it ignores the discount order and caps in `_lib/tuition-pricing.ts`, so it can differ from the bill. Better: the function returns the figure for the override |
| `SmartFamilyPaymentModal.tsx:200-229` | waterfall `Math.min(debt, remaining)`, leftover, total applied | yes, "preview" caption and label | medium: mirrors smart-family-payment; if the function's order changes the preview lies silently. Better: a dry-run mode on the function |
| `BatchFamilyPaymentModal.tsx:249-268, 324, 347` | grand totals, settle-all fill, progress %, total processed | no (they are typed amounts and sums) | low; "settle all" fills each family's browser-summed debt |
| `RecordPaymentDialog.tsx:43-50` and the cache patch in `handleSave` (inventory :128-148) | outstanding, new balance preview; optimistic `debt/credit/balance/status` | preview yes; patch untouched | medium: the patch writes a status label computed in the browser into the list's cache until the refetch |
| `QuickPayPanel.tsx:86-99` | outstanding = finalPayable - recorded_payment, totals | n/a | low |
| `RecordedPaymentManager.tsx:461-464` | `left = payable - recorded`, label by `invoicePaidLabel` | n/a | low (uses the mirrored rule) |
| `LedgerBalanceInspector.tsx:126` | running balance over the 50 rows shown | label now says so | low, but the old "Current Balance" was wrong for accounts with more than 50 rows |
| `ReconciliationRegister.tsx` `buildLegs` / `legsProblem` / `totals` | money legs sent to the RPC | n/a | server validates |
| `ExpendituresManager.tsx:150` | `Math.round(parseFloat(amount))` | n/a | low |

## 6. Needs backend
- A dry-run answer from `smart-family-payment` and an override figure from `compute-sibling-discounts`, so neither preview has to be worked out in the browser.

## 7. Files deleted
None.

## Money lines untouched

For every file I changed I ran `git diff 5cf480a9 -- <file>` and read it, and grepped its changed lines for `supabase.`, `db.`, `.from(`, `.rpc(`, `invoke(`, `recordPayment(`, `Math.`, `parseInt`, `parseFloat`, `parseCash`, `reduce(`, `expectedRecorded`, `paymentKeys`, `mutationFn`, `.insert/.update/.delete/.upsert(`, `showSeal(`, `setQueryData`, `buildLegs`, `legsProblem`, `monthPayable(`, `invoicePaidLabel(`, `mutate(`. The diff shows no change inside the line ranges below (current line numbers of those calls and calculations); the only matches were the two delete call sites listed after the table.

| File | Lines holding writes / calculations (current numbering) |
|---|---|
| BatchFamilyPaymentModal.tsx | 109-110, 142, 162-169, 187, 202, 232, 249-268, 278-289, 324, 331, 347, 492, 580 |
| BatchPaymentDialog.tsx | 21-24, 55, 69-73, 87, 97, 105-110, 118-121, 141, 149-151, 160, 175, 256 |
| CloseMonthDialog.tsx | 53-55, 57-117 (snapshot mutation, chunking, `willActuallyWrite`) |
| DiscountManager.tsx | 106-107, 129-130, 147-148, 202, 219, 233 and the three mutation calls in the dialogs |
| ExpendituresManager.tsx | 47-49, 66-79 (read), 84-128 (save and delete mutations), 130-159 (`handleSave` incl. `Math.round(parseFloat())`) |
| FamilyPaymentActivityLog.tsx | 57-58, 90, 107, 115, 124 |
| LedgerBalanceInspector.tsx | 83-84, 93-94, 101-128 (incl. the running balance at 126), 138-139, 172, 179-200 (`handleReversePayment` and its `delete-payment` invoke) |
| QuickPayPanel.tsx | 9, 28, 72, 86-99, 104-222 (`handleRecord`: `recordPayment`, `paymentKeys`, `showSeal`), 339 |
| ReconciliationRegister.tsx | 24-26, 39-64 (read), 85-86 (`totals`), 306-345 (`holds`, `amounts`, `buildLegs`, `legsProblem`, rpc `decide_tuition_reconciliation_item`) |
| RecordPaymentDialog.tsx | 16, 43-50, 75-176 (`handleSave`: `recordPayment`, `expectedRecorded`, cache patch, `showSeal`), 278 |
| RecordedPaymentManager.tsx | 115-140 (read), 155-233 (`handleSaveEdit`), 234-299 (`handleReversePayment`), 328-332, 458-468 (`monthPayable`, `left`, `invoicePaidLabel`) |
| RecurringExpendituresManager.tsx | 110-111, 142-146, 171-172, 188-190, 252-339 (save / delete mutations, `dueThisMonth`), 341-385 (apply mutation), 486, 650 (`dueThisMonth.reduce`) |
| SiblingDiscountCompute.tsx | 72, 90-91, 167, 277-282 (`recalculatedDiscount`), 349 (percent parse) |
| SmartFamilyPaymentModal.tsx | 105-106, 140-141, 155, 199-229 (preview, totals), 231-283 (`handleSubmit`, payload, invoke, `showSeal`) |

Call sites that changed around (not inside) a write, each running the same function with the same arguments:
- `ExpendituresManager`: `deleteMutation.mutate(exp.id)` on the row button became `deleteMutation.mutateAsync(pendingDelete.id)` on the confirm button.
- `RecurringExpendituresManager`: `if (confirm(...)) deleteMutation.mutate(t.id)` became `deleteMutation.mutateAsync(pendingDelete.id)` on the confirm button.
- `RecordedPaymentManager`: `onClick={handleReversePayment}` moved from `AlertDialogAction` to `Button` (the dialog no longer auto-closes first); the dialog's `onOpenChange` now ignores a close while `loading`.
- `LedgerBalanceInspector`: `handleReversePayment(reversingPayment)` is now awaited between `setReversing(true/false)`; moved from `AlertDialogAction` to `Button`.
- `RecordPaymentDialog`, `BatchPaymentDialog`, `SmartFamilyPaymentModal`, `BatchFamilyPaymentModal`, `CloseMonthDialog`: `onOpenChange` ignores a close while the request runs.

`Money` was used only in `ExpendituresManager`, where the page already printed `formatVND(exp.amount)`; `Money` calls `formatVND(amount, { signed: false, fallback: undefined })`, which resolves to the same defaults, so the text is identical. Every other amount keeps its existing `formatVND(...)` call.

## Round 2 (branch `aurelia/fin-tuition-pay-r2`, base `2c24c2d7`; written, not run)

| Item | File | Before | After |
|---|---|---|---|
| M2 | `CloseMonthDialog.tsx` | label "Close tuition for November 2026" in a non-wrapping row widened the grid; counts and description clipped at 1280 | one shrinkable column (`grid-cols-[minmax(0,1fr)]`, `max-w-lg`); footer stacks full width below `sm` and wraps above; label "Close November 2026"; a sentence says what pressing it saves and for how many students; title and description wrap |
| M2, every dialog | Record, Batch, Smart family, Batch family, Reconciliation, Expenditures, Sibling compute, Bulk download, Assign / Edit / Edit-enrollment discount, Discounts x3, StudentDiscountsTab x2, Ledger, Recorded | the same grid could be widened by a nowrap button | the one-column class on every `DialogContent` / `AlertDialogContent`; every footer `sm:flex-wrap` |
| M3 | `RecordedPaymentManager.tsx` | a failed reload left the previous month's rows (with edit / reverse) under the error | the table and the phone list show only bills whose `month` is the selected one, and none while that month's read failed; the filter counts follow; `invoices`, `loadInvoices` and both handlers unchanged |
| m3 | `RecordedPaymentManager.tsx`, `LedgerBalanceInspector.tsx` | reverse failure only a toast | the same failure inside the dialog (`role="alert"`, hec-danger panel): "It did not work." then the server's message beneath; cleared on open; the toasts stay |
| m7 (lead's named edit) | `ConfirmDestructiveDialog.tsx` | shadcn `destructive` panel, "It did not work: <raw message>" | inside Ivory a `hec-danger` panel, "It did not work." first, the message beneath in `text-hec-ink-soft`; outside Ivory the old tokens; logic unchanged (the state now holds the message only) |
| phone | `RecordedPaymentManager.tsx` | 8-column table only | below 768 px (`useIsMobile`; only one form is mounted) a `RowList`: name, label badge, Charged / Payable / Recorded / Left to pay, checks, Change / Reverse and the same edit form; the recorded amount on a flagged row is ink (was red with no word) |
| minor | Batch family, Smart family, Recurring, Sibling compute | spinners always spinning; "Cancel" on the template drawer | `motion-safe:animate-spin`; "Close without saving" |

The phone list repeats the table row's display expressions verbatim (`monthPayable(invoice)`, `payable - recordedPayment`, `invoicePaidLabel`); nothing new is priced.

Needs the lead (round 2):
- m8: `src/components/admin/TuitionMonthConfirmation.tsx:49` (not mine): the caption span `"text-hec-caption text-hec-ink-soft"` ("If so, switch the tuition month ...") sits beside the `min-w-0 flex-1` sentence and squeezes it to one word per line. Fix: `className="basis-full text-hec-caption text-hec-ink-soft"`.
- `ConfirmDestructiveDialog`'s own `AlertDialogContent` lacks `grid-cols-[minmax(0,1fr)]`; its labels are short today, the class would make it unclippable too.
- Ledger inspector reads still ignore `error` (no failed state); Batch family "Settle All Debts" fills a browser-summed debt and is not labelled a preview (round 1 note stands).

## Round 3 (FIN-R3, branch `aurelia/fin-r3`, base `d6a3f30e`; written, not run)

Corrections from `reviews/R2-FINANCE.md` for Payment dialogs and the recorded-payments register (75). Nothing was type-checked, rendered or tested.

| Finding | State | Where |
|---|---|---|
| M3 Recorded table breaks figures | done | `RecordedPaymentManager.tsx`: the table is the Aurelia `Table / Thead / Tbody / Th (numeric) / Tr / Td / TdNum` with a caption; Charged, Payable and Left to pay in `TdNum` (right, tabular, nowrap); the Recorded cell is `Td` right-aligned because in edit mode it holds the month confirmation, whose words must wrap, and its figure sits in a nowrap span; name cell `min-w-[10rem]`; last column `pr-6`; headings bottom-aligned. The table shows from 1280 px (`useBelowXl`, a local width hook, not data); below it the round-2 RowList (unchanged rows, buttons and edit form). Only one of the two is mounted, as before, so the edit fields and the month confirmation exist once |
| Minor 1 unpaid tone | done | Recorded's badge for "unpaid" (label `issued`) is the `warning` variant in table and list (`labelVariant`); `MonthMoneyTiles.tsx` "Still owed" is an ink figure with the warning word "Unpaid" and its icon (was red `Money tone="owed"`), used by Recorded and Executive. The non-Ivory `getTuitionStatusBadge` in `src/lib/tuitionStatus.tsx` still says `destructive` (lib, not mine) |
| Minor 8 Recorded phone form | done | method select `min-h-hec-target w-full sm:w-56` (also the reverse dialog's); the list rows show the table's "base ..." and "+... debt / −... credit" lines under Charged and Payable; Change / Reverse / Save / Close buttons and Re-check 44 px; table icon buttons `min-h-hec-target min-w-hec-target` |
| M3 elsewhere | done | figures in sentences wrapped in nowrap spans (the expression inside unchanged): RecordPaymentDialog (the typed amount), BatchPaymentDialog (New balance), SmartFamilyPaymentModal (leftover), BatchFamilyPaymentModal (extra credit, results, Record button), ExpendituresManager (delete consequence), ReconciliationRegister (table cells, sentences, legs), MonthMoneyTiles hints via `Money` |

### Money (from `git diff d6a3f30e -- src`, every hunk read)

| File | State |
|---|---|
| `admin/RecordedPaymentManager.tsx` | table parts, classes, badge variant, a width hook in place of `useIsMobile`; the RowList fields repeat the table's own expressions (`formatVND(invoice.total_amount)`, `base_amount`, `payable`, `carry_in_debt`, `carry_in_credit`). `loadInvoices`, `handleSaveEdit`, `handleReversePayment`, `recordPayment`, `expectedRecorded`, month guards, `editMonth` / `reverseMonth`, `methodField`'s value and onChange unchanged |
| `admin/finance/MonthMoneyTiles.tsx` | `rate` and `receipts` unchanged; figures through `Money` (same `formatVND`); the tone word |
| `admin/RecordPaymentDialog.tsx`, `BatchPaymentDialog.tsx`, `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `ExpendituresManager.tsx`, `ReconciliationRegister.tsx` | a `<span className="whitespace-nowrap">` around an existing `{formatVND(...)}` / `{vnd(...)}` / `{signed(...)}`; the expression inside is byte-for-byte the old one |

No write, argument, filter, month confirmation, compare-and-set or calculation changed.

### Needs the lead (round 3)

- Look by eye at 1279 and 1280 px with the sidebar open: list below, table from 1280; at 1280 the eight columns must hold whole figures (if not, the breakpoint goes to 1440 in `XL_BREAKPOINT`).
- Fixture: a Recorded month with "Hoàng Khánh Linh" `total_amount: 1800000`, `base_amount: 2000000`, `discount_amount: 200000`, `carry_in_debt: 600000`, `recorded_payment: 0` -> badge "unpaid" amber, "base 2.000.000 ₫" and "+600.000 ₫ debt" under the figures, Still owed with "Unpaid".
- Ledger inspector reads still ignore `error` (round 1 note stands; not in this round's list).
