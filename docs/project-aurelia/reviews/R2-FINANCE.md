# R2-FINANCE: second independent review of every finance interface

Reviewer: independent; built nothing here. Read-only: no tsc, vite, tests, dev server or state-changing git. Read in full: `git diff 380ccfac^1 380ccfac -- src` (tuition and payments round 2, 31 files), `git diff ba64bcf6^1 ba64bcf6 -- src` (payroll and reports round 2, 15 files), and every finance file's call / money lines against the base `a553c4d7`. Since the two round-2 merges, the only finance changes on HEAD are `TuitionMonthConfirmation.tsx:49` (`basis-full`, the lead's R1 m8 fix) and a query key in `TuitionBulkDownload.tsx`. Screenshots: folder A `r4/` and folder B `r5/` (all five B files arrived and were read). Older `w/` shots predate round 2 and are used only where said. Motion judged from code, not seen.

## Verdicts

- Family tuition statement: **86/100 - NEEDS REFINEMENT**
- Finance overview and tuition lists: **68/100 - NEEDS REFINEMENT**
- Payment dialogs and the recorded-payments register: **75/100 - NEEDS REFINEMENT**
- Admin payroll and the month lock: **83/100 - NEEDS REFINEMENT**
- The teacher's own payroll page: **83/100 - NEEDS REFINEMENT**
- Reports > Checks: **79/100 - NEEDS REFINEMENT**
- Reports (executive, operational, forensic, audits): **76/100 - NEEDS REFINEMENT**

Money result first: **no call, argument, compare-and-set, month confirmation, guard, close, reversal or expenditure write changed** in either round, and no screen prices anything new. Round 2 fixed every R1 finding it took on (table below). What keeps Finance below the bar is truth on the Summary, not the rounds' code: **Finance > Summary still prints a Net Profit, now the largest figure on the page, when payroll could not be read** (the exact defect R1 fixed on the Executive report), and **a failed expenditures read is still 0 ₫ on both Summary and Executive**.

## Verified in code (money checks a-i)

**(a) No screen prices anything. Yes.** Every new expression is a comparison, a count or a copy of an existing display expression: `pages/Tuition.tsx:239` `showLessonsLine = totalDiscount !== 0 || baseAmount !== totalAmount` (which lines to show, no figure); `RecordedPaymentManager.tsx:462-466` phone rows repeat the table's own `monthPayable(invoice)`, `payable - recordedPayment` and `invoicePaidLabel` (table at :595-600, present at `a553c4d7`); `TeacherPayroll.tsx:271` `listMissing` adds two counts, not money; `StudentAuditPanel.tsx` `MonthCard` copies `MonthRow`'s `countsDisagree`; `AdminTuitionList.tsx` `reviewCount` is a count. Libraries that map function answers (`payrollRows.ts`, `teacherPayrollView.ts`, `invoiceStatus.ts`, `recordedPaymentWrite.ts`, `money.ts`, `sincePaidLine.ts`, `useStudentMonthFinance.ts`, `useLiveTuitionData.ts`, `lib/finance/*`) are unchanged since `a553c4d7`. The browser arithmetic on screen is what was there at the base: `useFinanceSummary` / `useFinanceOverview` sums and nets, `MonthMoneyTiles` rate and receipts, the RecordPayment balance preview (labelled "Worked out on this page"), the SmartFamily waterfall (labelled a preview).

**(b) `invoices.recorded_payment` writes. Unchanged.** `RecordedPaymentManager.tsx:159-232` (`handleSaveEdit`) and `:238-312` (`handleReversePayment`) still call `recordPayment` with `expectedRecorded` and the same `invoice.month !== selectedMonth` guards (:179, :254); round 2 added only `setReverseError(...)` after each existing `toast.error`. `editMonth` / `reverseMonth` (`useTuitionMonthConfirmation`, :78, :82) and `reverseMonth.confirmed` checked first (:241) are unchanged; the new phone edit form renders the same `editMonth.field` (:685), and only one of table or list is mounted (`isMobile`), so the field exists once. RecordPayment, Batch, QuickPay, SmartFamily, BatchFamily: payloads unchanged; the month confirmation hooks are untouched (`RecordPaymentDialog.tsx:30`, `BatchPaymentDialog.tsx:42`, `QuickPayPanel.tsx:51`).

**(c) Payment, reversal, close-month, expenditure writes: no argument, order or guard changed.** Compared with `git show a553c4d7:<file>` for RecordPaymentDialog, BatchPaymentDialog, SmartFamilyPaymentModal, BatchFamilyPaymentModal, CloseMonthDialog, QuickPayPanel, ReconciliationRegister, LedgerBalanceInspector, RecordedPaymentManager, ExpendituresManager, RecurringExpendituresManager, PayrollTab, PayrollMonthLock, ClosePayrollMonthDialog, PayRateHistory: the only non-presentational differences are (1) `onOpenChange` ignores a close while saving (all dialogs), (2) expenditure / template delete moved behind ConfirmDestructiveDialog with `mutateAsync` (round 1, R1-verified), (3) payroll close runs from its confirmation with the same `act.mutateAsync({ action: "close" })` (round 1), (4) `PayrollTab.tsx:215` `figuresUnsafe` added to the `disabled` of Add to Expenditures and Export CSV (:269, :275), (5) `PayRateHistory` Save disabled while the history loads or failed. All are the same call or safer. CloseMonthDialog's round-2 diff is wording, `grid-cols-[minmax(0,1fr)]`, footer wrap and the button label only.

**(d) "Unpaid" is a warning now.** `src/lib/tuitionStatus.tsx:64` `unpaid: { variant: "warning", Icon: AlertCircle }` (Underpaid is also warning but with `AlertTriangle` and its own word). The badge appears in: family `pages/Tuition.tsx:169`; per-student `StudentTuitionTab.tsx:134` (Ivory); `AdminTuitionList.tsx:223`; `TuitionStudentTable.tsx:181, :218`; `TuitionStudentCard.tsx:102`; `RecordPaymentDialog.tsx:61`; `BatchPaymentDialog.tsx:298`. Seen amber in family-tuition-due-375, family-tuition-overdue-1280 and r5 admin-finance-tuition-1280. No code reads the variant or relies on red (grep: no `danger` / `destructive` in the tuition list, cards, table, statement or per-student tab). Two places still disagree with it: the non-Ivory `getTuitionStatusBadge` keeps `destructive` (reached only outside Ivory), and the money for the same unpaid state is still red elsewhere: "Still owed 3.600.000 ₫ Owed" in `MonthMoneyTiles.tsx:46-48` (Recorded and Executive), while Recorded's own status badge says "unpaid" in neutral grey (`RecordedPaymentManager.tsx:474, :663`). See Minor 1.

**(e) Recorded list filtered to the selected month: it cannot hide a bill with money that the old screen showed for that month.** `loadInvoices` (`RecordedPaymentManager.tsx:119-144`) is unchanged: `.eq("month", selectedMonth)` then `billShownInMonth` (which keeps any bill with a charge or a payment). `invoices.month` is the same `YYYY-MM` text the query matches, so every row of a successful load passes `inv.month === selectedMonth` (:341-344). The filter removes only rows of another month: stale rows left by a failed reload, or by a slower earlier request landing after a month switch. While a new month loads, the old screen showed the previous month's rows under the new label; the new one shows the loader. On a failed load it shows the error and no rows (that is R1 M3's fix). Writes were already guarded by month (:179, :254).

**(f) Closed payroll month reads `live`. Yes.** `PayrollTab.tsx:320-321` passes `liveReady={!!payrollData}` and `live={(payrollData ?? []).map(...)}`; `payrollData = payrollRows(data?.payrollData)` (:91); `payrollRows.ts:141-147` `liveActuals` reads `row.live?.totalAmountActual ?? row.liveTotalAmountActual ?? row.totalAmountActual`. Unchanged; the wording now says the figures are worked out today. **"No profit from a missing payroll": fixed on the Executive report, NOT on Finance > Summary.** `ExecutiveReport.tsx` (round 2) withholds Payroll, Net, margin and every comparison when `payrollUnavailable` or `billsFailed`, with Retry. `FinanceSummary.tsx:182` shows "—" for Teacher Salary when `payrollUnavailable`, but `:243-264` still prints `formatVND(data?.netActual)` at `text-hec-display` and "Projected: netProjected", where `useFinanceOverview.ts:273-281` makes net = billed − booked payroll expenditures − operating (`salaryForNet` returns `split.payroll` on failure, usually 0 in an open month). Major 1.

**(g) A failed read never shows as 0 ₫, "all clear" or "nothing owed": mostly; two holes.** Holding: family failed read (`Tuition.tsx:149-159`, "does not mean nothing is owed"), Summary whole-read failure, Recorded (no rows under the error), tuition list (`AdminTuitionListEnhanced.tsx:339-342`), QuickPay, ReconciliationRegister, ProblemsList all-clear only when every check ran (`ProblemsList.tsx:237-279`), Executive bills / payroll, teacher page (ErrorState; "lesson list was not sent"), TeacherProfilePayroll. Holes: (1) Summary net when payroll failed (Major 1); (2) the expenditures read ignores its error in both hooks (`useFinanceSummary.ts:70-76`, `useFinanceOverview.ts:252-257` destructure only `data`), so a failed read is "Operating costs 0 ₫" / "Expenditures 0 đ" and a net overstated by every operating cost (Major 2). Smaller: `useFinanceOverview.ts:194-200` ignores the snapshot read's error, so a closed month whose snapshot read fails shows as open and live (Minor 15); the family page and Summary keep showing the last data silently when a background refetch fails (`isError && !data`), pre-existing.

**(h) No money figure animated, counted up, truncated or rounded differently. Yes.** No `CountTo`, `DataReveal` or framer on any money figure (grep over every finance file; framer is used only by the bulk-selection bar and the teacher calendar container). No `truncate` / `line-clamp` on money in any finance file. Size changed, not form: Net on the Summary went `text-hec-figure` to `text-hec-display`, the eight supporting figures to `text-hec-h1` (`FinanceSummary.tsx:16`). Rounding and `formatVND` untouched. One display regression: Recorded's table cells have no `whitespace-nowrap`, so at 1280 the figures break as "1.800.000 / ₫" (Major 3).

**(i) The family's "what changed since you paid" sentence is `sincePaid`. Yes.** `Tuition.tsx:234` `sincePaidLine(tuitionData.sincePaid)`, rendered as given (:316-327); `useStudentMonthFinance.ts:222` passes `data.sincePaid ?? null`; `sincePaidLine.ts` unchanged since the base and only words the function's `kind` / `lessons` / `difference`. It is not shown while the discount is unresolved (inside the resolved branch).

## Scoring

### 1. Family tuition statement: 86

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | family-tuition-overdue-1280: one display figure under the ink rule, lines as a calm list, Vietnamese months now "tháng 11/2026"; but the unresolved state keeps a whole "Bill for November 2026" section whose only content is "can be downloaded once..." (unresolved-375). |
| Information hierarchy | 15 | 5 | What is owed is the first and largest figure, with the word above and an amber "Unpaid" chip; the duplicate line is gone ("This month's tuition"; "Lessons" only when something sits between). |
| Animation (from code) | 15 | 4 | Nothing moves a figure; spinners motion-safe; static skeleton. Restraint is right here; nothing beyond it. |
| Functional completeness | 15 | 5 | Loading, failed (not "nothing owed"), none (with earlier debt, now with credit), unresolved (no total, no PDF, no "Received with thanks"), held, since-paid: every state the money can be in has its words. |
| Navigation | 10 | 4 | Month control, child, figure, lines, bill, lessons. |
| Responsive | 8 | 4 | due-375 and unresolved-375: no overflow, bilingual lines stack; the shell's floating button covers the last lesson amount ("300..." at Nov 25) (Minor 13, not this package). |
| Accessibility | 7 | 4 | h1 child, h2 total, `role="note"` / `status`, `lang="vi"`, badge icon + word. The unresolved panel has no heading of its own. |
| Performance | 5 | 4 | No new query. |
| Consistency | 5 | 4 | Lessons dated "Nov 2, 2026" while Checks says "5 Nov 2026" / "20 November 2026" (Minor 14). |

### 2. Finance overview and tuition lists: 68

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | admin-finance-1280: hairline StatRows with Net now the largest figure; r5 admin-finance-tuition-1280: counts as a StatRow, but the "This month's bill" surface still nests a bordered "Carried over" box (card in card). |
| Information hierarchy | 15 | 3 | "Outstanding" is 7.000.000 ₫ on Summary and 7.700.000 ₫ on Tuition for the same month (Minor 2); "Billed (this month)" sits under the heading "Costs"; Net has no line saying what it subtracts (Minor 3). |
| Animation (from code) | 15 | 3 | The bulk-selection bar animates 0.24 s from framer without `useMotionLevel` or a motion token, and "Carried over > View" smooth-scrolls regardless of reduced motion (Minor 4, 6). |
| Functional completeness | 15 | 3 | Summary prints a Net Profit when payroll failed, and 0 ₫ expenditures when that read failed (Majors 1, 2). Everything else has its failed state. |
| Navigation | 10 | 3 | Unknown `?sub=` fixed and the strip wraps at 375 (three rows, no grouping); "Carried over > View" now scrolls nowhere (Minor 4). |
| Responsive | 8 | 4 | admin-finance-375, r5 tuition-375: no overflow, 44 px buttons full width; the shell's floating button sits on the collection rate ("5..."). |
| Accessibility | 7 | 4 | Labelled density toggle, result count live, Net heading names the month. |
| Performance | 5 | 4 | No new query; two empty wrapper divs left (`AdminTuitionListEnhanced.tsx:304-305`). |
| Consistency | 5 | 3 | Finance > Tuition says "Nothing owed", the admin /tuition list behind the close dialog still says "Settled" and "Being calculated" (admin-dialogs-1280, Minor 11). |

### 3. Payment dialogs and the recorded-payments register: 75

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | admin-dialogs-1280: the close dialog is whole and clear; admin-finance-recorded-1280: the table breaks every figure across two lines ("1.800.000 / ₫"), names over three lines, "ACTION" against the edge (Major 3). |
| Information hierarchy | 15 | 4 | Close dialog says what pressing saves and for how many; reverse dialogs name child, month, amount and consequences. |
| Animation (from code) | 15 | 4 | Every spinner in these files is `motion-safe:`; nothing animates an amount. |
| Functional completeness | 15 | 4 | R1 M3 fixed (no other month's rows), failures inside both reverse dialogs and ConfirmDestructiveDialog, dismissal blocked mid-request, phone form added. |
| Navigation | 10 | 4 | Verb exits everywhere ("Keep the month open", "Close without saving"). |
| Responsive | 8 | 4 | Recorded has a RowList below 768 px (code); the phone edit form's method Select is 32 px high (`methodField`, :101) and it drops the carry and base lines (Minor 8). |
| Accessibility | 7 | 4 | `role="alert"` failure panels, labelled inputs, safe button focused. |
| Performance | 5 | 4 | One form mounted at a time; no new query. |
| Consistency | 5 | 3 | Recorded still on the shadcn Table, its "unpaid" badge grey while every other list shows it amber, and "Still owed" red (Minor 1). |

### 4. Admin payroll and the month lock: 83

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | admin-payroll-1280: serif title, Stat figures, headers now bottom-aligned and the last column padded; one amber callout. |
| Information hierarchy | 15 | 4 | Closed-month words now say the figures are worked out today and where the paid figures are (code; no closed screenshot after round 2). |
| Animation (from code) | 15 | 4 | Nothing new animates. |
| Functional completeness | 15 | 5 | Booking and CSV off while loading, refetching or failed; refusal inside the close dialog; drift lines name "paid at the close" and "worked out today"; pay-rate save blocked without its history. |
| Navigation | 10 | 4 | Month picker and actions in every state; breadcrumb "Home" is the shell or harness. |
| Responsive | 8 | 4 | Judged from code and the pre-round `w/admin-payroll-375`; nothing in round 2 touched the phone list. |
| Accessibility | 7 | 4 | 44 px on Reopen, Send for approval, Carry; carry icon hidden from readers. |
| Performance | 5 | 4 | One query as before. |
| Consistency | 5 | 4 | Aurelia parts throughout. |

### 5. The teacher's own payroll page: 83

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | r5 teacher-payroll-1280: the statement reads like a payslip, but at 1280 it sits in a `max-w-2xl` box with an empty right half, and with no lesson list the desktop calendar still draws five weeks of empty boxes under the note (Minor 7). |
| Information hierarchy | 15 | 4 | Earned under the ink rule, projected and lost income after; the misleading Rate line is gone. |
| Animation (from code) | 15 | 4 | Month slide unchanged and honours `level === "off"`. |
| Functional completeness | 15 | 5 | "The lesson list was not sent" with counts and "Ask payroll again"; CSV off until payroll answered; closed-month withholding unchanged. |
| Navigation | 10 | 4 | 44 px month arrows. |
| Responsive | 8 | 4 | r5 teacher-payroll-375: statement fits, the calendar note replaces the grid. |
| Accessibility | 7 | 4 | `role="status"` on the missing-list note, sr-only "Figure unavailable". |
| Performance | 5 | 4 | Unchanged query and channel. |
| Consistency | 5 | 4 | Same EmptyState and Statement recipe as admin. |

### 6. Reports > Checks: 79

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | admin-reports-checks-1280: each problem card is clear (kind, title, why, figures, what to do), but every card carries its own filled primary, so the screen has three primaries in view. |
| Information hierarchy | 15 | 5 | Problems first, each with why, the figures and the button that fixes it; an incomplete run now says "found so far" and lists what did not run instead of "Nothing needs you". |
| Animation (from code) | 15 | 3 | Nine spinners in Checks files are plain `animate-spin`, not `motion-safe:` (Minor 5). |
| Functional completeness | 15 | 4 | Every apply confirmed; months in words; incomplete state honest (code; not rendered in any shot). |
| Navigation | 10 | 4 | `?view=checks`, badge spaced from the word ("Checks 3"). |
| Responsive | 8 | 4 | admin-reports-checks-375: buttons full width, figures stack; the evidence section's heading fix is in code (`AttendanceEvidenceCheck.tsx:141-148`) but below the captured area. |
| Accessibility | 7 | 4 | Steps with sr-only numbers, named approve buttons. |
| Performance | 5 | 4 | No new queries. |
| Consistency | 5 | 3 | "during the lesson.. Both cannot be true" (double stop, `src/lib/checkProblems.ts:258`); dates "D MMM YYYY" here, "MMM D, YYYY" on the family page. |

### 7. Reports (executive, operational, forensic, audits): 76

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | admin-reports-1280: Stat ladder, comparisons as sentences ("Recorded: Down 1.800.000 ₫ vs last month"). |
| Information hierarchy | 15 | 4 | Profit withheld with the reason when payroll or bills failed (code). |
| Animation (from code) | 15 | 4 | None added. |
| Functional completeness | 15 | 3 | A failed expenditures read is "Operating costs 0 ₫" and feeds Net profit and margin (Major 2). |
| Navigation | 10 | 4 | Underline tabs, `?sub=` deep links. |
| Responsive | 8 | 4 | Code only: RowLists below sm / lg; no 375 shot of Executive or Forensic. |
| Accessibility | 7 | 4 | Table captions, labelled month select. |
| Performance | 5 | 4 | Unchanged queries. |
| Consistency | 5 | 3 | "Still owed" red with "Owed" while the same unpaid state is amber in every list (Minor 1). |

## R1 findings and their state

| R1 finding | State | Evidence |
|---|---|---|
| TUITION M1 red "Unpaid" | Fixed | `tuitionStatus.tsx:64`; amber in family-tuition-due-375, -overdue-1280, r5 tuition-1280. Leftovers: non-Ivory badge, red "Still owed" tile, grey Recorded badge (Minor 1). |
| TUITION M2 close dialog clipped | Fixed | r5 admin-dialogs-1280: title, counts, "To be snapshotted 6" and "Close November 2026" whole; new sentence says what pressing saves. |
| TUITION M3 stale rows under error | Fixed | `RecordedPaymentManager.tsx:341-344, :574-578`. |
| TUITION m1 unknown `?sub=` | Fixed | `FinanceTab.tsx:38-48`. |
| TUITION m2 "Outstanding" hero | Fixed | admin-student-tuition-1280 "Nothing outstanding", one badge. |
| TUITION m3 reverse failure toast only | Fixed | `reverseError` panels in both reverse dialogs. |
| TUITION m4 PDF while unresolved | Fixed | unresolved-375; `StudentTuitionTab.tsx:221-234`. |
| TUITION m5 duplicate line, English month in Vietnamese | Fixed | due-375 "This month's tuition", "Học phí tháng 11/2026"; every `{month}` key gets `viVars`. |
| TUITION m6 Net not largest | Fixed | admin-finance-1280. |
| TUITION m7 ConfirmDestructive tokens | Fixed | `ConfirmDestructiveDialog.tsx:84-98`. |
| TUITION m8 one word per line | Fixed (by the lead, not seen) | `TuitionMonthConfirmation.tsx:49` `basis-full`. |
| TUITION m9 strip cut at 375 | Fixed | admin-finance-375 wraps to three rows (no grouping yet). |
| TUITION "Recorded has no phone form" | Fixed | RowList below 768 px (code; the 375 shot ends above it). |
| PAYROLL-REPORTS Major 1 Executive profit from failed payroll | Fixed on Executive; **same defect remains on Finance > Summary** | `ExecutiveReport.tsx` round 2; Major 1 below. |
| Major 2 "Nothing needs you" when incomplete | Fixed (code, not rendered) | `ProblemsList.tsx:237-279`. |
| Major 3 closed-month header | Fixed (code, not rendered after round 2) | `PayrollTab.tsx:201-210`, `PayrollMonthLock.tsx:330, :367`. |
| Major 4 booking from the error state | Fixed | `PayrollTab.tsx:215, :269, :275`. |
| Major 5 teacher Rate line | Fixed (removed) | r5 teacher-payroll-1280 has no Rate line. |
| Major 6 Checks heading broken mid-word | Fixed in code, not seen | `AttendanceEvidenceCheck.tsx:141-148`. |
| Minor 1 empty list vs held count | Fixed | r5 teacher-payroll-1280 / -375. |
| Minor 2 teacher CSV of zeros | Fixed | `TeacherPayroll.tsx:204`. |
| Minor 3 "(-2 clear)" | Fixed | `OperationalReports.tsx` `describeGap`. |
| Minor 4 "Checks3" | Fixed | admin-reports-1280. |
| Minor 5 raw month, "Paid" vs "Recorded" | Fixed | TuitionBillCheck `monthLabel`; ClosedMonthChanges "Recorded". |
| Minor 6 audit card warn tone | Fixed | `StudentAuditPanel.tsx` MonthCard. |
| Minor 7 close dialog wording | Fixed | `ClosePayrollMonthDialog.tsx:66`. |
| Minor 8 save without history | Fixed | `PayRateHistory.tsx` round 2. |
| Minor 9 table polish | Partly | headings bottom-aligned, `pr-6`; 1024 px with the sidebar still unchecked by anyone. |

## Findings, most severe first

No Blocker: no write, argument or price moved.

**[Major] 1. Finance > Summary prints a Net Profit, its largest figure, when payroll could not be read.**
- Evidence: `FinanceSummary.tsx:243-264` renders `formatVND(data?.netActual ?? 0)` at `text-hec-display` and "Projected: netProjected" with no check of `payrollUnavailable`; `useFinanceOverview.ts:273-281` computes them with `salaryForNet` = the payroll booked to expenditures (0 in an open month until someone books it). The salary hint at `:188-192` says "Showing what was booked to expenditures" while the value beside it is "—", which is untrue on its own screen. Round 2 made this figure the biggest on the page (R1 m6).
- Why it matters: in an open month the owner reads a profit overstated by the whole wage bill, at display size, on the screen R1 already cleaned for this reason on the Executive report.
- Fix: in `FinanceSummary.tsx`, when `data?.payrollUnavailable`, render Net as "Unavailable" (the `Unavailable` component plus a visible sentence "Net profit needs payroll, which could not be calculated. Retry when it loads."), hide "Projected" and the Loss word, and give a Retry (`refetch`); change the salary hint to "Payroll could not be calculated. This is not zero." Mirror `ExecutiveReport.tsx`'s `netOut` branch. Display only; the hook is unchanged.
- File: `src/components/admin/FinanceSummary.tsx`.

**[Major] 2. A failed expenditures read is 0 ₫ on Summary and Executive, and is subtracted from net as 0.**
- Evidence: `useFinanceSummary.ts:70-76` and `useFinanceOverview.ts:252-257` destructure only `data` from the `expenditures` read; `splitExpenditures(expenditures || [])` turns a refusal into no costs. Screens: `FinanceSummary.tsx:216-230` "Expenditures", `ExecutiveReport.tsx` "Operating costs", and both nets.
- Why it matters: brief item (g); a profit overstated by every operating cost, with nothing on screen saying a read failed. Pre-existing, but it is the last place on these screens where "not read" looks like zero.
- Fix (the lead's hooks, additive like `payrollUnavailable`): read `error` and return `expendituresFailed: !!error`; screens show "Unavailable" for Expenditures / Operating costs and withhold Net, margin and comparisons with the same sentence pattern. No change to sums.
- Files: `src/hooks/useFinanceSummary.ts`, `src/hooks/useFinanceOverview.ts` (lead), then `FinanceSummary.tsx`, `ExecutiveReport.tsx`.

**[Major] 3. Recorded payments table at 1280 breaks every money figure across two lines.**
- Evidence: admin-finance-recorded-1280.png, table rows: Charged and Payable read "1.800.000 / ₫", "2.400.000 / ₫"; names wrap to three lines ("Hoàng / Khánh / Linh"); "ACTION" touches the right edge. `RecordedPaymentManager.tsx:609-626` cells are `text-right tabular-nums` with no `whitespace-nowrap`; the file still uses the shadcn `Table`.
- Why it matters: DS s.14 and the contract's Money rule (whole figure, `whitespace-nowrap`) on the screen whose only job is to read money; this file was changed in round 2 and the desktop table was left as it was.
- Fix: move the table to the Aurelia `Table` / `Th numeric` / `TdNum` (nowrap, tabular, right) and show the table only from `xl` (use the RowList below, as Finance > Tuition does), or at minimum add `whitespace-nowrap` to the Charged, Payable, Recorded and Left to pay cells and `pr-6` to the last column.
- File: `src/components/admin/RecordedPaymentManager.tsx`.

**[Minor] 1. The same unpaid money is amber in the lists, red as a tile and grey as a Recorded badge.** `MonthMoneyTiles.tsx:46-48` (Money tone "owed", red) on Recorded and Executive ("Still owed 3.600.000 ₫ Owed", admin-finance-recorded-1280, admin-reports-1280); Recorded's badge `variant="secondary"` for "unpaid" (`RecordedPaymentManager.tsx:474, :663`). Fix: decide one rule with the lead (contract s.4 allows Money "owed" red; DS s.14 reserves red for overdue): for a current month use ink or warn for "Still owed", and use the `warning` variant for Recorded's "unpaid" badge. Files: `MonthMoneyTiles.tsx` (FIN-PAY), `RecordedPaymentManager.tsx`.

**[Minor] 2. "Outstanding" is two different figures on two Finance tabs.** admin-finance-1280 "Total Outstanding 7.000.000 ₫ (Expected − Collected)" vs r5 admin-finance-tuition-1280 "Outstanding 7.700.000 ₫" (balances owed, credit not netted), same month. Fix: label them by what they are ("Outstanding, net of credit" / "Owed by children with a balance") with a one-line hint. Files: `FinanceSummary.tsx`, `tuition/TuitionSummaryCards.tsx`.

**[Minor] 3. "Billed (this month)" sits under the heading "Costs", and Net does not say what it is.** `FinanceSummary.tsx:167-178`. Fix: title the section "Billed and costs" (or move Billed to the first section) and add under Net "Billed less teacher salary and operating costs".

**[Minor] 4. "Carried over > View" scrolls nowhere since the summary stopped being sticky.** `AdminTuitionListEnhanced.tsx:211-215` still subtracts `summaryRef` bottom (now directly above the toolbar), so the target is the current position; `behavior: "smooth"` ignores reduced motion; empty wrappers at :304-305. Fix: `toolbarRef.current.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" })` with a `scroll-mt` for the app bar; drop `summaryRef` and the wrappers.

**[Minor] 5. Checks spinners ignore reduced motion.** Plain `animate-spin` at `ProblemsList.tsx:96, :137`, `AttendanceEvidenceCheck.tsx:208, :334, :388`, `TuitionBillCheck.tsx:234`, `ClosedMonthChanges.tsx:307`, `PendingChangeBills.tsx:188`, `SiblingSwaps.tsx:116, :143`. Fix: `motion-safe:animate-spin`, as the tuition side did.

**[Minor] 6. Bulk-selection bar.** `AdminTuitionListEnhanced.tsx:401-447`: framer `duration: 0.24` not from `motionDur` and not off under Calm / Off; "Stop selecting" and "Batch Pay" are `size="sm"` (under 44 px); the fixed bar covers the last rows with no bottom padding and overlaps the floating button. Fix: `useMotionLevel()` (duration 0 when off), `min-h-hec-target`, `pb-24` on the list while `selectionMode`.

**[Minor] 7. Teacher page: an empty month grid under "the list was not sent" at desktop.** r5 teacher-payroll-1280. Fix: in `TeacherPayrollCalendar.tsx` do not render the `grid-cols-7` block (:171) when `listMissing`. Also consider `max-w-3xl` or a Split with banking on the right so the statement does not leave half the width empty.

**[Minor] 8. Recorded phone form.** Method Select `h-8 w-40` (32 px, `methodField` :101) in the new phone edit form; the phone rows drop the "base" and "+debt / −credit" lines the table shows (:612-621). Fix: `min-h-hec-target w-full` on the trigger below md; put those lines in the RowItem field hints.

**[Minor] 9. Family, unresolved: prices per lesson listed under "the total is not shown yet".** family-tuition-unresolved-375: seven "300.000 ₫" lines a parent will add up, while the true total awaits the discount. Fix: in the unresolved state title the list "Lessons (price before the family discount)" or hide amounts; fold "The bill can be downloaded once..." into the warning panel instead of a separate section. File: `pages/Tuition.tsx`.

**[Minor] 10. Checks: three filled primaries in view, and a double stop.** `ProblemsList.tsx:130-132` makes the first action of every card `default`; admin-reports-checks-1280 shows three dark buttons. "...during the lesson.. Both cannot be true" (`src/lib/checkProblems.ts:258`, `${proof}` already ends in a stop). Fix: primary only on the first problem, `outline` after; strip the trailing stop from `proof` or drop the literal one.

**[Minor] 11. Same state, two words across admin tuition screens.** admin-dialogs-1280 (admin /tuition list) "Settled / Balance" and "Being calculated", Finance > Tuition "Nothing owed / Balance" (`TuitionStudentCard.tsx:130`). Fix: use "Nothing owed" in `AdminTuitionList.tsx` too.

**[Minor] 12. Close dialog counts "Active students with enrollments" but the sentence says "each billed student".** `CloseMonthDialog.tsx` Row label vs description. Fix: one name for the set ("Billed students").

**[Minor] 13. The shell's floating button covers the last figure on phone pages** (family-tuition-due-375 "300..."; r5 admin-finance-tuition-375 collection rate "5..."). Report to the shell owner: bottom padding equal to the button on `main`.

**[Minor] 14. Date formats differ across finance**: "Nov 2, 2026" (family lessons, `Tuition.tsx:348`), "5 Nov 2026" / "20 November 2026" (Checks), "MMM YYYY" (payroll carry button). Fix: "D MMM YYYY" for dates everywhere in finance.

**[Minor] 15. Summary on a closed month: "Show live" switches eight figures but not Net.** `FinanceSummary.tsx:32-35` toggles `displayed`, while `netActual` is always computed from the snapshot (`useFinanceOverview.ts:272`); also the snapshot read's error is ignored (:194-200), so a failed read shows a closed month as open. Fix: label Net "as closed" while live is shown (display only) and ask the lead for `netLive` and `snapshotFailed`.

## What is good and must not be lost

- The money discipline: across two rounds and ~45 files, not one call, argument, guard, compare-and-set or month confirmation moved, and the status files' "untouched" claims held under a line-by-line check.
- The family statement's state coverage: unresolved shows no total, no PDF and no thanks; credit with nothing charged is said; Vietnamese lines never carry an English month; `sincePaid` is worded, never worked out.
- The Executive report's refusal to show a profit, margin or comparison from a failed read, with the reason and Retry. Copy it to the Summary.
- The Checks page: problem, why, figures, fix; "found so far" plus the list of checks that did not run, never a false all-clear.
- Writes are unreachable from untrustworthy figures (`figuresUnsafe`, pay-rate save without history), and every failure is said inside its dialog.
- The teacher page saying "the lesson list was not sent" instead of "no lessons", and the Rate line removed rather than kept half-true.

## Could not judge

- Dark mode: no dark screenshots of any finance screen.
- Motion: judged from code, not seen.
- Admin payroll in a closed month, the ProblemsList incomplete state, the Executive failure states, Recorded's phone RowList and the Checks evidence section at 375: not in any post-round-2 screenshot; judged from code.
- 1024 px with the sidebar open (payroll's eight columns, Recorded's table).
- Vietnamese drafts (`draft: true`) are unread by a Vietnamese speaker.
- "(cls-a1)" and the class breakdown arithmetic on admin-student-tuition-1280 are the made-up data, not the page; Teacher Salary "0 ₫" on admin-finance-1280 is the fixture's payroll answer, not a failure.

## What it would take to reach the bar (90, no category under 4)

- **Finance overview (68):** Functional to 4+: Majors 1 and 2 (Net and expenditures withheld when unread). Hierarchy to 4: one meaning per "Outstanding", Billed out of "Costs", a formula line under Net. Animation to 4: Minor 4 and 6 (motion level and reduced motion). Navigation to 4: View scrolls to the list; group the nine views (Money in / Money out / Tools) or at least order them by use. Consistency to 4: one word for a 0 balance. Then lift Visual to 5 by removing the nested "Carried over" box (a row inside the surface, not a card) and giving Net its formula, not by decoration.
- **Payments and Recorded (75):** Visual to 4 with Major 3 (Aurelia table, nowrap, xl breakpoint); Consistency to 4 with Minor 1; then Functional to 5 by rendering the Recorded phone rows with the base / carry lines (Minor 8) and a failed-state for the ledger inspector reads (still ignores `error`, FIN-PAY's own note).
- **Family statement (86):** Visual 5 by folding the unresolved bill sentence into the panel and labelling lesson prices as before the discount (Minor 9); Consistency 5 with one date format; Responsive 5 once the shell's button stops covering amounts.
- **Admin payroll (83) and teacher page (83):** a rendered closed-month and 1024 px check (Responsive 5 if the table holds); teacher Visual 5 with Minor 7 and a fuller desktop composition; Hierarchy 5 on admin by putting the lock's "paid at the close" beside each row's Earned in a closed month (data already in the panel).
- **Checks (79):** Animation to 4+ (Minor 5), Consistency to 4 (Minor 10 copy, dates), Visual 5 with one primary per screen.
- **Reports (76):** Functional to 4 with Major 2; Consistency to 4 with Minor 1; a 375 render of Executive and Forensic to judge Responsive above 4.
