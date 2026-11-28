# R1-FINANCE-PAYROLL-REPORTS (independent review, packages FIN-PAYROLL and FIN-REPORTS)

Admin payroll and the month lock: 77/100 - NEEDS REFINEMENT
The teacher's own payroll page: 77/100 - NEEDS REFINEMENT
Reports > Checks (problems list and repair tools): 73/100 - NEEDS REFINEMENT
Reports (executive, operational, class finance, payment trail, audits): 76/100 - NEEDS REFINEMENT

Headline for the money: **no server call, argument, dry-run flag, sum, rounding or CSV column changed in either diff.** The one call site that moved is `close-payroll-month { action: "close" }`, which now runs from a confirmation dialog with the same mutation and the same argument (details in "Verified in code" c). New visible arithmetic is limited to display: `deltaOf` replaces `Delta` (same subtraction, same `formatVND(Math.abs(d))`), and the breakeven gap is reworded. The serious problems are about **truth on screen** (a failed payroll read shown as 0 ₫ with a profit and margin worked out from it, "Nothing needs you" shown when checks could not run, a closed month labelled "figures are as closed" over recomputed figures), **one write path that is now reachable from the error state**, and **a new rate line that can mislead in a month with a rate change**.

Method: I read `git diff 3469247a aurelia/fin-payroll -- src/` and `git diff b881ee85 aurelia/fin-reports -- src/` in full for every file with a server call. I also compared, file by file, the sorted set of lines matching `invoke( / .rpc( / .from( / dryRun / p_dry_run / swapByPayments / body: / mutateAsync / queryFn / queryKey / reduce( / Math. / || 0 / ?? 0 / localStorage / .eq( / .in( / .select( / csv` before and after. Both branches are ancestors of HEAD. I ran no build, no tests and no database query. Motion is judged from code, not seen.

---

## Verified in code

**a. Calls and arguments, every changed file. Yes, unchanged. Dry run, then apply, is preserved, and no apply can run without its dry run where it had one before.**
- `PayrollTab.tsx`: the `payroll_periods` read, `calculate-payroll { month }`, the `expenditures` upsert (`onConflict: "source_kind,source_key"`, same rows, same `canBookPayroll` re-read on click) are character for character the same. Only `isError`, `refetch` and `isFetching` were added to the destructuring.
- `PayrollMonthLock.tsx`: the three reads (`payroll_periods`, `payroll_lines`, `payroll_adjustments`), `close-payroll-month { month, action, reason }`, the `payroll_adjustments` insert (`carry`) and `requestApproval` are unchanged. Only the place the close is triggered from moved (c).
- `TeacherPayroll.tsx`, `TeacherProfilePayroll.tsx`: the `teachers` / `teaching_assistants` id reads and `calculate-payroll { month, teacherId }` are unchanged. `PayRateHistory.tsx` and `PayRateFields.tsx` have unchanged reads, `money.run` save and `sessionPayVnd` / `payRateError`.
- `TuitionBillCheck.tsx`: `refresh-month-bills { month }` is unchanged and gated by the same `canRecalculate`. It now runs from `ConfirmApply`, and the button exists only in the "wrong bills" branch, as before.
- `PendingChangeBills.tsx`: `guarded-change-refresh` and `manageSession("refresh-tuition", { override_id })` are unchanged and now confirmed first.
- `AttendanceEvidenceCheck.tsx`: `attendance_apply_evidence { p_from, p_to, p_dry_run }` is unchanged. `preview` (dry run true) is the only way to set `plan`, and the apply button and its `ConfirmApply` render only inside `{plan && ...}` (fin-reports :340-362). `mark-attendance` and `calculate-tuition` per row, and `refresh-month-bills`, are unchanged. A range switch still clears `plan`.
- `SiblingSwaps.tsx`: `compute-sibling-discounts { month, swapByPayments: true, dryRun }` is unchanged. Step 2 renders only when `wouldMove > 0 && checked?.month === month` (`wouldMove` counts only a `dryRun` result), as before, and then goes through `ConfirmApply`.
- `ClosedMonthChanges.tsx`: the `invoices` and `students` reads, `calculate-tuition-bulk` in `BULK_CHUNK`, and `approveClosedBill(row, why)` with the same `why.length < 3` guard are unchanged. Approve now goes through `ConfirmApply`.
- `ProblemsList.tsx`: every branch of `run` (`calculate-tuition`, `approveClosedBill`, `keepAsCharged`, `guarded-change-refresh`, `manageSession`, `mark-attendance`, then `calculate-tuition` for an Excused mark) is unchanged. The only change is `toast.*` to `say.*`, which calls the same toast first. "Keep as charged" still runs with one click, as before.
- `ExecutiveReport.tsx` (`invoices` trend read, `usePaymentChecks`, `useFinanceSummary`), `OperationalReports.tsx` (three overhead rpcs, `tuitionFor`, `payrollFor`, `splitPayrollByClass`, `sumKnown`, `breakEven`), `ForensicPaymentTrail.tsx`, `StudentAuditRoster.tsx`, `PaymentDetailsTable.tsx` (`invoices.recorded_payment > 0`) and `ReportsTab.tsx` have no call or argument difference. `student-audit` is reached only through the unchanged `useStudentAudit`.
- New: `ReportsTab` writes `?sub=trail|students` with `replace: true`. This is navigation, not data.

**b. Closed month: PayrollMonthLock still receives the `live` figures. Yes.** `PayrollTab.tsx` (fin-payroll) passes `live={(payrollData ?? []).map(p => ({ id, staffType, name, totalEarned: p.totalEarned }))}` and `liveReady={!!payrollData}`, the same text as the base. `payrollData` is `payrollRows(data?.payrollData)`, and `payrollRows.ts:141-147` (`liveActuals`) takes `row.live?.totalAmountActual ?? row.liveTotalAmountActual ?? row.totalAmountActual`. So the drift comparison still compares live figures against the stored `payroll_lines`. The lock is now rendered only in the ready branch. Before, the loading and error states returned early, so the lock was not rendered there either. No change.

**c. Close through a confirmation. The call is identical, runs only on confirm, and the dialog stays open on a refusal. Yes.** The panel button now only does `setCloseError(null); setConfirmClose(true)` (PayrollMonthLock :262). The dialog's confirm runs `act.mutateAsync({ action: "close" })`, the same mutation with the same argument (body `{ month, action: "close", reason: undefined }`), then `.then(() => setConfirmClose(false))`. On a refusal, `.catch` stores the message, which the dialog shows as `role="alert"`: "<Month> was not closed. <function's sentence>". The `act.onError` 20 s toast still fires as well. While running, the confirm and cancel are disabled and `onOpenChange` ignores Escape and the scrim (`if (!busy)`). Cancel ("Keep <Month> open") is first in the markup, so Radix focuses it. A fast double-click before `isPending` re-renders could in theory fire twice, as the old one-click button could. It is not a regression. Close is still disabled at `earned <= 0`.

**d. Arithmetic: the numbers a person reads are identical. Yes, with two wording changes.**
- Admin payroll: `grandTotalEarned`, `grandTotalProjected`, `grandTotalExpected`, `grandVariance`, the per-row and total `reduce` of `heldSessions` and `scheduledSessions`, `+formatVND(grandTotalProjected - grandTotalEarned)`, and the `+` / `−` sign tests are character for character the same. The phone totals repeat the same expressions. The CSV builder is unchanged.
- `sessionsCountStored`: `const stored = month.classes.reduce((s, c) => s + c.sessionsCountStored, 0)` existed in the base `MonthRow`. It is now also in the new `MonthDetail`, the same expression feeding the same `countsDisagree` (stored > 0 && stored !== billed). It is not a new figure on screen, but the phone `MonthCard` does not apply the warn colour to the sessions count when it disagrees. It shows only inside the opened detail (Minor 6).
- `Delta` to `deltaOf`: the same `now - before`, `null` when `before == null`, "same as last month" at 0, `formatVND(Math.abs(d))`. The direction is now the word "Up" / "Down" plus an ink arrow, where before it was an arrow plus green or red. `invert` was dropped, so the cost lines lost their good or bad colour. That is correct under the "colour never alone" rule. The digits are identical.
- `ClosedMonthChanges.diffText`: the same `difference > 0 ? "+" : "-"` and `formatVND(Math.abs(...))`.
- Breakeven gap: before `(+3)` / `(-2)` / `(=)`, after `(+3 short)` / `(-2 clear)` / `(=)`. The number is the same, but "-2 clear" contradicts `describeGap` on the same page ("2 clear") (Minor 3).
- `TeacherProfilePayroll`: the `|| 0` expressions are identical but are now drawn only when `figuresState === "ready"`. Before, they printed `0 ₫` while loading and after a failure. A list with no row for this teacher still reads 0, which is a real zero.

**e. The teacher's page.** Every figure comes from `teacherPayrollView` (unchanged): held sessions, hours, `earned`, `stillToCome`, `projectedTotal`, `lostIncome` (null shows "—" plus "Figure unavailable"), per lesson `amount` (null shows "—" plus sr-only "Figure unavailable"). The closed-month sentences are word for word the same, including "Lessons were corrected after it closed, so per-lesson amounts are not shown." Per-lesson amounts are withheld by the mapper (`perSessionAvailable`). The calendar's phone list repeats the grid's per-day rules exactly (number > 0 shown, null shows "—", undefined shows nothing). **The new Rate line is the function's number** (`rateVnd: payBasis === null ? null : figure(row.hourlyRate)`, teacherPayrollView.ts:313-318), documented at :131-136 as "in force on the month's last day; the frozen line's when closed". **It can mislead.** In a month whose rate changed on the 20th, the teacher sees one rate (the later one). Hours times that rate does not equal Amount Earned, and if the basis changed mid-month the unit is the last day's too. The caption softens this but does not stop it (Major 5).

**f. The problems list. The length is unchanged, the buttons are unchanged and the "Keep as charged" contract is unchanged. But a failed check can still read "Nothing needs you".** The component renders `checks.problems.slice(0, shown)` with the same "Show more", and branches on `checks.total === 0` exactly as before. There is no counting or filtering. The badge is still `CheckBadge total={checks.total}`. The buttons are `p.actions.map` exactly as `buildProblems` supplies them. Only approve is now confirmed, and `keep_closed` still calls `keepAsCharged(a.keepKey)` (the lib's localStorage, untouched). In the zero state with `notes` (a check that could not run is always a note, `useCheckProblems.ts:190-193`), the section title becomes "No problems are listed" and the sentence adds "may be incomplete". But the display line in `font-display text-hec-h2` is still **"Nothing needs you"** beside a green `CircleCheck` (Major 2).

**g. `held.changes`. Rendered as given. Yes.** The diff of `WhatChanged` changes class names only: `muted-foreground` to tokens, the raw `amber-*` chip to warn tokens, and the grid gap. Every figure is `formatVND` of a field of `row.changes`. The "the bill saved the names and the total, not each amount" and "does not name its discounts" sentences are kept. Nothing is priced or inferred.

**h. Historical rows and "Paid" relabelled "Recorded". Correct.** In the payment trail a `source === "historical"` row reads "Opening balance" plus "not cash received", "before 17 Nov 2026" instead of a time, the ledger state is "opening balance (no legs by design)", and it is left out of the "Receipts shown" sum (`total` is the same expression as before). In the student audit, `month.paid` is the bill's `recorded_payment` (student-audit `index.ts:431`), which includes opening balances. So "Recorded" plus the sentence "opening balances included; it is not a count of cash received" is accurate. "Adjustment: not cash received" is shown on `kind === "adjustment"` events. `ClosedMonthChanges` still calls the same `recorded_payment` figure "Paid" (Minor 5).

**i. Nothing printed or exported changed. Yes.** `StudentStatementPrint.tsx` is not in either diff. CSVs: the admin payroll `exportPayroll`, the teacher `exportPayroll`, `ForensicPaymentTrail.exportCsv` and `OperationalReports.exportClassFinanceCSV` are textually unchanged. The only label change is the trail button, "CSV" to "Export CSV". The Export buttons are now disabled while loading or failed. One gap remains: the teacher CSV is still enabled when the function answered without a list and writes zeros (Minor 2).

---

## Scores

### 1. Admin payroll and the month lock: 77

| Category | Rating | Evidence |
|---|---|---|
| Visual craftsmanship (20) | 4 | admin-payroll-1280: one serif title, figures in the Stat ladder, the table on TdNum with the total under a 2 px ink rule. The two-line headers "TOTAL PROJECTED" and "VS SCHEDULE" and a last column flush to the edge are small blemishes. |
| Information hierarchy (15) | 3 | The closed state's header sentence "figures are as closed" sits over recomputed figures (Major 3). |
| Animation (15) | 4 | Nothing new animates. The lock glyph is static. Judged from code, not seen. |
| Functional completeness (15) | 4 | Skeleton, ErrorState with Retry, empty state, confirmation with the refusal inside. Booking is reachable in the error state (Major 4). |
| Navigation (10) | 4 | The month picker and actions stay in every state. The breadcrumb reads "Home" in the screenshot (shell or harness, not this package). |
| Responsive (8) | 4 | admin-payroll-375: RowList and totals list with no overflow. The rows' figures are left-aligned in the two-column field grid. |
| Accessibility (7) | 4 | `role="status"` on the month state, table caption, `aria-hidden` icons, dialog focuses the safe action. |
| Performance (5) | 4 | One query as before. |
| Consistency (5) | 4 | Aurelia parts throughout. The dialog is a bespoke copy of the s.14 recipe (justified: ConfirmDestructiveDialog closes on failure). |

### 2. The teacher's own payroll page: 77

| Category | Rating | Evidence |
|---|---|---|
| Visual (20) | 4 | teacher-payroll-1280: the Statement surface reads like a payslip, Amount Earned under the ink rule. |
| Hierarchy (15) | 4 | Earned first, projected and lost income second. Banking moved to the bottom. |
| Animation (15) | 4 | The month slide is unchanged (240 ms, `level === "off"` gives duration 0). Judged from code. |
| Functional (15) | 3 | The Rate line can mislead (Major 5). An empty lesson list contradicts "8 held sessions" without saying details are missing. The CSV is enabled in the no-list state. |
| Navigation (10) | 4 | Month arrows are 44 px in the header. |
| Responsive (8) | 4 | teacher-payroll-375: the statement fits. The phone day list replaces the 7-column grid. |
| Accessibility (7) | 4 | sr-only "Figure unavailable", labelled arrows, a 44 px button per lesson. |
| Performance (5) | 4 | Unchanged query and realtime channel. |
| Consistency (5) | 4 | Same table and RowList as admin. |

### 3. Reports > Checks: 73

| Category | Rating | Evidence |
|---|---|---|
| Visual (20) | 3 | admin-reports-checks-375, bottom: the section title wraps mid-word as "Attenda / nce and / evidenc / e" (Major 6). The rest is calm and well spaced. |
| Hierarchy (15) | 4 | Problems first, each with why, figures and what to do, then "Each check in full" in steps. A false clean headline when incomplete (Major 2). |
| Animation (15) | 4 | No motion beyond the spinners. Judged from code. |
| Functional (15) | 4 | Every apply is now confirmed and dry runs are labelled "changes nothing". PendingChangeBills finally shows failures. |
| Navigation (10) | 4 | `?view=checks` is preserved. The badge sits on the tab. |
| Responsive (8) | 3 | Buttons stack at 44 px and tables become RowLists, but the heading collapse (Major 6). |
| Accessibility (7) | 4 | Steps carry sr-only "Step n:", approve buttons name the child, Notice uses status or alert. |
| Performance (5) | 4 | No new queries. |
| Consistency (5) | 3 | The bill check says "2026-11" beside "November 2026" everywhere else. The same money is "Paid" here and "Recorded" in the audit. |

### 4. Reports (executive, operational, forensic, audits): 76

| Category | Rating | Evidence |
|---|---|---|
| Visual (20) | 4 | admin-reports-1280: Stat ladder, Net profit alone under the ink rule, red only with "Owed" / "Loss". |
| Hierarchy (15) | 3 | Payroll "0 ₫ — same as last month" and "80% margin" are shown as real figures when the payroll read failed (Major 1). |
| Animation (15) | 4 | None added. Judged from code. |
| Functional (15) | 4 | ErrorState and Retry for every query, "unavailable, not zero". |
| Navigation (10) | 4 | Underline tabs, `?sub=` deep links for forensic. |
| Responsive (8) | 4 | Judged from code only: RowList below sm or lg for trend, class finance and trail. No 375 screenshot of these. |
| Accessibility (7) | 4 | Labelled month selects, `aria-expanded` row toggles in the audit. |
| Performance (5) | 4 | Unchanged queries. |
| Consistency (5) | 3 | "(-2 clear)" vs "2 clear". The tab badge is glued to "Checks". |

---

## Findings

**[Major] 1. Executive: a failed payroll read is shown as "0 ₫" and turned into a profit and a margin.**
- Evidence: admin-reports-1280, Profit and margin, shows "Payroll 0 ₫ — same as last month", "Net profit 4.800.000 ₫", "80% margin". The section description says "If payroll could not be read, it shows 0 ₫ here." The cause is `useFinanceSummary` (`payrollError ? 0 : ...`, named in FIN-REPORTS "Needs the lead").
- Why it matters: the owner reads a profit that is overstated by the whole payroll, with nothing on the figure saying so. A caption is not a guard.
- Fix: have `useFinanceSummary` return `payrollUnavailable` (as `useFinanceOverview` does). In `ExecutiveReport.tsx`, render Payroll as "Figure unavailable", and withhold Net profit, margin and the payroll and net deltas ("Unavailable: payroll could not be read") when it is true. Then delete the caption sentence.
- Files: `src/hooks/useFinanceSummary.ts` (lead), `src/components/admin/reports/ExecutiveReport.tsx`.

**[Major] 2. Problems list: "Nothing needs you" with a green tick when checks could not run.**
- Evidence: `ProblemsList.tsx` zero state (fin-reports, the `checks.total === 0` branch). The `incomplete` flag changes only the section title and the small sentence. The display line and the `CircleCheck text-hec-leaf` stay.
- Why it matters: brief item f. The largest words on the page tell the admin the books are clean when the bill or attendance check did not run.
- Fix: when `incomplete`, use a warn `Notice` (TriangleAlert) whose display line is "Some checks could not run", followed by the notes, then "No other problem was found." Keep "Nothing needs you" and the green tick only when `notes.length === 0`.
- File: `src/components/admin/reports/ProblemsList.tsx`.

**[Major] 3. Admin payroll, closed month: the header says "figures are as closed" over recomputed figures.**
- Evidence: admin-payroll-closed-1280. The header reads "Closed - figures are as closed; recomputed values are shown for comparison", but Cô Trần Thu Hà's Earned is 3.870.000 ₫ while the lock panel says she was paid 3.780.000 ₫. The screen reads `live` (`payrollRows.ts:141-147`), as AGENTS requires. The sentence was in the base, but this package promoted it into the page header.
- Why it matters: an admin will pay or report from the figure they believe was frozen.
- Fix: in `periodState`, change the closed text to "Closed: the figures below are worked out now. What was paid, and any difference, is in the panel below."
- File: `src/components/admin/tabs/PayrollTab.tsx`.

**[Major] 4. Admin payroll: "Add to Expenditures" and "Export CSV" are live in the error state.**
- Evidence: `PayrollTab.tsx` header actions are rendered in every state. They are disabled only by `!payrollData` and `!payrollData?.some(...)`. React Query keeps the last `data` when a later refetch of the same month fails, so the ErrorState shows "No figures are shown rather than figures that might be wrong" while the booking button can upsert the stale figures. In the base, the error branch returned early, so neither button was reachable.
- Why it matters: it is a money write reachable from a screen that says its figures cannot be trusted.
- Fix: add `|| !!payrollError || isLoading` to both buttons' `disabled`.
- File: `src/components/admin/tabs/PayrollTab.tsx`.

**[Major] 5. Teacher page: the new Rate line misleads in a month with a rate or basis change.**
- Evidence: `TeacherPayroll.tsx` Statement, `view.rateVnd`, which is the last day's rate (`teacherPayrollView.ts:131-136`). teacher-payroll-1280 shows "180.000 ₫ per hour".
- Why it matters: with a raise on the 20th, hours times the shown rate does not equal Amount Earned, and teachers will check their pay against it. It is pay, so a figure that does not add up starts a dispute.
- Fix (pick one): show the line only when every held session's `rateVnd` and `payRateType` equal `view.rateVnd` and `view.payBasis` (a comparison, not pricing), otherwise show "Rate changed during the month: see each lesson". Or remove the line until calculate-payroll reports a rate per period.
- File: `src/pages/TeacherPayroll.tsx`.

**[Major] 6. Checks at 375 px: a section title breaks mid-word.**
- Evidence: admin-reports-checks-375, last section, shows "Attenda / nce and / evidenc / e". `Section` gives `action` `shrink-0` (Section.tsx:60), and `AttendanceEvidenceCheck` passes `rangeControl` (a span plus a ghost button) as `action`.
- Why it matters: it breaks the "names and headings never cut" rule on the page whose job is to be read in one pass.
- Fix: render `rangeControl` as the first line of the body below `sm` (or always), not as `action`. Or make the Section header stack (`flex-col sm:flex-row`) when an action is wider than a link.
- File: `src/components/admin/AttendanceEvidenceCheck.tsx`.

**[Minor] 1. Teacher page: an empty lesson list contradicts the statement.**
- Evidence: teacher-payroll-1280 shows "Held Sessions 8", the calendar empty, and "No sessions scheduled for this month". The made-up data sent totals without lesson details, but a real older deploy can do the same.
- Fix: when `view.sessions.length === 0` and `heldSessions + scheduledSessions > 0`, say "Payroll sent the totals but not the lesson list for this month" in both the calendar and Session Details.
- Files: `src/pages/TeacherPayroll.tsx`, `src/components/teacher/TeacherPayrollCalendar.tsx`.

**[Minor] 2. Teacher CSV is still enabled when the function answered without a list, and writes "Held Total 0".**
- Fix: disable when `!view?.found && !view?.answered`.
- File: `src/pages/TeacherPayroll.tsx`.

**[Minor] 3. Breakeven cell "(-2 clear)" vs the detail's "2 clear".**
- Evidence: `OperationalReports.tsx` `gapText`.
- Fix: use `describeGap(be)` from `@/lib/finance/breakEven`.

**[Minor] 4. The Checks tab badge is glued to the word.**
- Evidence: admin-reports-1280 and -checks-1280 show "Checks3".
- Fix: `className="ml-1.5"` on `CheckBadge`.
- File: `src/components/admin/tabs/ReportsTab.tsx`.

**[Minor] 5. Inconsistent labels for the same thing.**
- The bill check prints `month` raw ("2026-11") where the rest of the page says "November 2026" (`TuitionBillCheck.tsx`). Format it with `dayjs(...).format("MMMM YYYY")`.
- `ClosedMonthChanges` labels `recorded_payment` "Paid" while the audit now says "Recorded". Pick "Recorded" (or "Paid on this bill", as `buildProblems` does) everywhere on Checks.

**[Minor] 6. Student audit phone card loses the "counts disagree" warning tone on Sessions.**
- Evidence: `StudentAuditPanel.tsx` `MonthCard`.
- Fix: apply `countsDisagree && "text-hec-warn"` there too (compute it as `MonthRow` does).

**[Minor] 7. Close dialog wording overstates what is frozen.**
- Evidence: "The figures are frozen as they are shown on this page". close-payroll-month works the figures out on the server at the moment of closing.
- Fix: "The figures are frozen as payroll works them out at the moment you close."
- File: `src/components/admin/payroll/ClosePayrollMonthDialog.tsx`.

**[Minor] 8. Pay rate history: saving is still allowed when the history failed to load.**
- Evidence: `PayRateHistory.tsx`. The backdating warning and the "months repriced" list are computed from an empty history, so a backdated save looks harmless.
- Fix: disable Save while `recordsFailed`, with the sentence "Load the history before changing the rate." This is pre-existing, but the package added the failed state and should finish it.

**[Minor] 9. Admin payroll table polish.** The last column's figures touch the table edge, and "TOTAL PROJECTED" / "VS SCHEDULE" wrap to two lines at 1280 with the sidebar open (admin-payroll-1280). Give the last column right padding. The lead should also look at 1024, as the builder asked.

---

## Genuinely good, keep it

- No money line moved. Every apply in Checks now sits behind a named confirmation. The safe button is first and focused, and each dry run says "changes nothing" in its step title.
- The payroll close refusal is shown inside the dialog in the function's own words, and the dialog stays open.
- "Unavailable, not zero" everywhere a read can fail: PendingChangeBills, PaymentDetailsTable, the operational cancelled-lessons count, and TeacherProfilePayroll no longer printing `0 ₫` while loading.
- Opening balances are said in words ("Opening balance · not cash received") and left out of the receipts sum. "Recorded" is used for recorded money in the audit.
- Profit is ink, red only with "Loss". Changes against last month are sentences, not colours.
- The teacher statement reads like a payslip, and its phone day list is built from the same per-day rules as the grid.

## Could not judge

- Motion: there is no new motion in code, and the existing calendar slide honours `level === "off"`. Nothing was seen.
- Dark mode: no dark screenshots were provided. The code uses tokens throughout except the existing payroll calendar classes.
- Reports Executive, Top level and Forensic at 375 px: no screenshots. Responsive was judged from code.
- The closed-month and attendance dry run to apply sequences, and the close dialog's refused state, were not rendered.
- Whether `?sub=` survives a switch to the Finance tab (which also reads `sub`) depends on how the admin tab switch copies parameters. I did not trace it.
- The breadcrumb reading "Home" and the menu highlighting Home on admin Payroll (admin-payroll-1280) belong to the shell or the harness, not to this package.
