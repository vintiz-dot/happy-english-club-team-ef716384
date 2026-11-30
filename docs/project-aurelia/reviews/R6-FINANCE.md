# R6-FINANCE: independent review of finance, payroll and reports after corrective round C2

Reviewer: independent; built nothing here; read-only. Worktree `aurelia-cont` at `16398b7a` (= main `800907af` + docs). C2-FIN is merge `952e6fef` (base `b37387f6`); no finance file changed after it (`git diff --stat 952e6fef HEAD` touches none). Read: the whole C2-FIN diff hunk by hunk (FinanceSummary, useFinanceOverview, copy/finance, MonthMoneyTiles, FinanceTab, RecordedPaymentManager, CloseMonthDialog, BatchFamilyPaymentModal, BatchPaymentDialog, QuickPayPanel, LedgerBalanceInspector, PayrollTab, payrollRows, copy/payrollReports, PayrollMonthLock, TeacherProfilePayroll, TeacherPayroll, ExecutiveReport, ProblemsList) plus the readers and functions they lean on (SmartFamilyPaymentModal, useMonthSnapshots, paymentChecks `monthTotals`, teacherPayrollView, calculate-payroll's closed-month override at `index.ts:1103-1149`, smart-family-payment's error paths, snapshot-monthly-finance's failed/supersede order, UnderlineTabs, TeacherPayrollCalendar, the `c1fin.ts` / `c1finpayrep.ts` fixtures). Screenshots: all 19 files in `r6/finance/`, compared with `r5/finance/`. Ran: `node scripts/pgtest/payroll-rows.test.mjs` **79 passed, 0 failed**; `node scripts/pgtest/money-write-paths.test.mjs` **20 passed, 0 failed**. Motion judged from code, not seen.

## Verdicts

- Finance overview and tuition lists: **76/100 - NEEDS REFINEMENT** (R5 72 -> R6 76)
- Payment dialogs and recorded payments: **76/100 - NEEDS REFINEMENT** (R5 71 -> R6 76)
- Admin payroll and the month lock: **79/100 - NEEDS REFINEMENT** (R5 74 -> R6 79)
- The teacher's own payroll page: **78/100 - NEEDS REFINEMENT** (R5 80 -> R6 78; no regression in the page: the shell button over the payslip's money is now scored under Responsive, see Minor 9)
- Reports and Checks: **77/100 - NEEDS REFINEMENT** (R5 74 -> R6 77)

Money result first: C2 moved no call, argument, compare-and-set, key, month confirmation, close rule or booking (checked hunk by hunk; both pure suites pass; no raw palette class, hex or `dark:` in the diff). All ten R5 Majors are addressed in code and six are visible in the r6 shots. What still holds finance under 90 is again **reconciliation and the lost-answer rule at the edges the round did not touch**: in a CLOSED month the Summary's "as closed" figures and Recorded's figures for the same month disagree with no sentence on either side (the Summary's own definition even promises the opposite direction), and the no-answer guard built for Batch Payment does not exist on Single Family, the header's primary, which calls the same unkeyed function.

## R5 finding -> state

| R5 finding | State in R6 | Evidence |
|---|---|---|
| M1 Summary / Recorded: two owed figures, two rates, "Unpaid" beside a partial bill, no month on tiles | **Fixed for an open month; open for a closed month** (new Major 1) | fin-summary-oct-1280 / fin-recorded-oct-1280: both rates named by base and cross-referenced, "Still owed 600.000 ₫ October 2026 on 1 partial bill", Credit ahead, Payable "Charged …"; but fin-closed-1280 vs Recorded, below |
| M2 "Payroll for <Month>" opened another month | **Fixed** | `PayrollTab.tsx:86-105` accepts 2000-01 .. +2 months and adds it to the picker; `FinanceSummary.tsx:138-141`; `TeacherProfilePayroll.tsx:85-88` same range |
| M3 "The month is open" when unknown | **Fixed** | fin-payroll-unknown-1280: "Whether November 2026 is closed could not be checked…", every period "closing not checked"; `PayrollTab.tsx:256-267` |
| M4 No paid total in a closed payroll month | **Fixed in code, not rendered**; new Minor 2 (contradiction when lines fail) | `payrollRows.ts:207-210`, `PayrollTab.tsx:277-285, 447-463, 657-661, 701-707, 757-762`; suite 79/79; no r6 shot shows the Stat |
| M5 Batch Payment showed a lost answer as red "Failed" | **Fixed in Batch; the same hole remains on Single Family** (new Major 2) | `BatchFamilyPaymentModal.tsx:378-397, 434-447, 637-655, 856`; `SmartFamilyPaymentModal.tsx:284-288, 605-607` |
| M6 Partial close was a green toast and closed | **Fixed** (not rendered); residual Minor 1 (Summary may badge it Closed) and Minor 5 (no-answer close said "not closed") | `CloseMonthDialog.tsx:139-160, 325-385` |
| M7 Unpriced child silently left out | **Fixed** (not rendered); residual Minor 1 | `useFinanceOverview.ts:295-300`, `FinanceSummary.tsx:82-108, 291-321, 498-513`, `copy/finance.ts:106-122` |
| M8 Executive claimed the Summary's figures | **Fixed by labelling**; the second net still exists by design until Executive reads `useFinanceOverview` | fin-reports-1280; `ExecutiveReport.tsx:7-13, 192, 203, 206-211, 240` |
| M9 Phone: three actions before any figure | **Fixed** | fin-summary-oct-390 (Outstanding 400.000 ₫ in the first screen; R5's showed none), fin-recorded-oct-390 (Total recorded in the first screen) |
| M10 Admin teacher view opened on an empty bank form | **Fixed** | fin-teacher-profile-payroll-1280: Payroll Summary, the closed sentence, "Paid at the close" first; `<details>` at the end (`TeacherProfilePayroll.tsx:364-379`) |
| m1 "Close Oct 2026" on a closed month | **Fixed** ("Re-close Oct 2026", fin-closed-1280); month still abbreviated beside "October 2026" | `FinanceTab.tsx:103-104` |
| m2 Summary labels | **Fixed** ("Still owing over 50.000 ₫", "Billed", "The invoices for <Month>") | fin-summary-oct-1280 |
| m3 Weak record paths (Billed -> Bulk shows no figure; Lost -> unfiltered Tuition) | **Open** | fin-bulk-1280: no figure, only "Load & Preview (7)" |
| m4 Back after a view tab left Finance | **Fixed** | `FinanceTab.tsx:74-82` (push for `sub`, replace for `month`) |
| m5 Payroll frame and eyebrow | **Partly**: eyebrow "Money"; the frame is still `Page` inside the shell (title at x 288 / y 190 vs Finance and Reports 256 / 142) | fin-payroll-months-1280 vs fin-summary-oct-1280 |
| m6 Payroll not-known / failed panels | **Partly**: plurals, body, one date form, icon top-aligned, one Check again; the panel is still danger red under a warn "Not known" badge, and the header meta is still a ~420 px column | fin-payroll-unknown-1280, fin-payroll-linesfailed-1280 |
| m7 Only Total Earned said "worked out today" | **Fixed** | `copy/payrollReports.ts:59-67` |
| m8 "Lessons behind this line" drops the month | **Open** (needs `TeacherProfile.tsx` to read `?month=`; C2 "Needs the lead" 4) | `PayrollTab.tsx:335-340, 589` |
| m9 Admin teacher wording | **Fixed** ("Based on N lessons (H held, S scheduled)", paid first) | `TeacherProfilePayroll.tsx:168-203` |
| m10 Teacher's own page: month in state, browser clock, filled Held badges | **Partly**: month in the address, Hanoi month; every Held badge still `variant="default"` | `TeacherPayroll.tsx:46-70, 503, 525`; `TeacherPayrollCalendar.tsx:168, 232` |
| m11 Outcome wording | **Partly**: Quick Pay counts each outcome apart; `waitingDuplicateMessage` still prints "for 2026-11" and "It WAS recorded" | `QuickPayPanel.tsx:300-314`; `recordPayment.ts:163-165` |
| m12 Checks | **Partly**: could-not-run is warn, headline `role="status"`; "bills for November and October" still has no years; "0 note"; no sentence relating Executive's "Discrepancy checks · 2 must fix" to the tab "Checks 3" | fin-checks-1280, fin-reports-1280; `useCheckProblems.ts:202` |
| m13 Shell floating button over right-aligned money | **Open** (third round) | fin-teacher-payroll-390 (covers "2.160.000 ₫" and "270.000 ₫"), fin-checks-1280 (covers "2.100.000 ₫" and "no bill") |
| m14 Leftovers | **Partly**: Ledger race fixed (`LedgerBalanceInspector.tsx:86-91, 128-183, 406`), BatchPaymentDialog stays open with a note (`BatchPaymentDialog.tsx:184-202, 365-381`); `tuitionStatus.tsx:40, 45` still raw `green-*` / `amber-*` and `dark:` | `src/lib/tuitionStatus.tsx` |

## Verified in code (the brief's checks)

- **Same named figure, same month, across screens.** Open month October: Total Collected 13.760.000 = Total recorded 13.760.000; Total Expected Revenue 14.160.000 = Payable 14.160.000; Outstanding 400.000 = Still owed 600.000 less Credit ahead 200.000, both said (holds). Closed payroll month: Summary Teacher Salary = `grandTotalActual` (`calculate-payroll/index.ts:1145`) = Payroll's Paid at the close summed from the same `totalAmountActual` when everyone has a line, and the hint says the difference when someone has none (holds, from code). Executive Net vs Summary Net: two figures, now declared (labelled). **Closed tuition month: fails** (Major 1).
- **A failed read is never 0 ₫.** Summary (whole read, payroll, expenditures, excused, unpriced, stale re-read, snapshot unknown), Payroll (period, lines, paid-at-close `FigureMissing`), Close dialog counts: hold. Holes: `TeacherProfilePayroll.tsx:172, 187` `formatVND(payrollData?.earned || 0)` and the teacher CSV's `view?.earned ?? 0` (`TeacherPayroll.tsx:193`) still turn a row without a total into 0 (teacherPayrollView's `num()`; known since PAY-REP); Recorded keeps the previous tiles with no stale notice after a failed Re-check (Minor 4).
- **Nothing invites a second payment after a lost answer.** Record payment, Recorded edit, Quick Pay, Batch record: keyed. Batch family: guarded (Recorded / Not recorded / No answer; Record off until Recorded is opened; kept in sessionStorage). **Single Family: Record stays enabled with the same family and amount under an amber note, a red `toast.error` fires, and neither the Batch guard nor its own no-answer is honoured** (Major 2).
- **Closed months show frozen figures.** Summary: snapshot by default, "as closed" on each figure (fin-closed-1280). Payroll: Paid at the close first, every other total "worked out today". Teacher views: frozen earned. Holds, except that Summary can call a month Closed whose copy lacks a billed child (Minor 1).
- **Money never animated or recomputed.** No `CountTo` / `DataReveal` / framer on a figure in any admin finance file; spinners `motion-safe:`; no `truncate` near money. New browser arithmetic in C2: `paidAtCloseTotal` (a sum of function figures, as `grandTotalActual` is) and id sets for the unpriced panel; nothing priced. Pre-existing and unchanged: `aggregateLive` re-adds `totalAmount + carryInDebt - carryInCredit` per row (`useFinanceOverview.ts:140`) where AGENTS.md says to show `carry.payable`, and `monthTotals` re-derives each bill's payable; both flagged before, both out of C2's brief. The one moving money is the teacher calendar's per-day amounts (Minor 7).

## Scoring

### 1. Finance overview and tuition lists: 76

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-summary-oct-1280 / -390: hairline StatRows, one serif title, Net under the ink rule; the phone now leads with the figures. Bulk Download puts a second filled primary ("Load & Preview (7)") under the header's filled "Single Family" (fin-bulk-1280). |
| Information hierarchy | 15 | 4 | Owed and collected first, each with period, base and a link; supporting figures one step down; warn panels (unpriced, unknown, stale) above the figures they qualify. |
| Animation (from code) | 15 | 4 | Nothing moves a figure; tabs per group; Calm still gets the full `snappy` spring (`UnderlineTabs.tsx:47-50`, `still` covers only off / OS reduced). |
| Functional completeness | 15 | 3 | Unpriced, partial close, stale, snapshot-unknown and Net-withheld states are right in code. A closed month's Summary -> Recorded path shows different collected and owed figures with no word (Major 1), and a month whose copy lacks a billed child is badged Closed "All 6 students snapshotted" (Minor 1). |
| Navigation | 10 | 4 | Month and view in the address, Back returns from a tab, every figure links to its records for the same month, Payroll opens any month. Billed still lands on a screen with no figure (m3). |
| Responsive | 8 | 4 | fin-summary-oct-390: one row of actions, figures in the first screen, notes after the first StatRow. Month picker still on its own row under the heading. |
| Accessibility | 7 | 4 | Labelled tablists, manual activation, `role="status"` panels, `Unavailable` with sr-only words. The Drift amounts still live only in a tooltip on a non-focusable `<div>` Badge (`FinanceSummary.tsx:204-227`), and that is now the only place the closed-month difference is stated. |
| Performance | 5 | 4 | One new read (names, only when someone is unpriced); only the active panel renders. |
| Consistency | 5 | 3 | Month control in three places (Summary right, Tuition / Bulk top-left, Recorded inside its card); one figure, two names (Expected / Payable, Billed / Charged / Tuition charged); one action, two names ("Single Family" desktop, "Record a family payment" phone). |

### 2. Payment dialogs and recorded payments: 76

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-recorded-oct-1280: tiles as StatRow with period and base. Still a shadcn Card titled with a `DollarSign` icon on a VND screen, checks as a card inside it (`RecordedPaymentManager.tsx:425-430`); Batch results are four Cards. |
| Information hierarchy | 15 | 4 | Every Recorded tile says month and base and points at the Summary's; "on 1 partial bill" replaces "Unpaid"; filters moved under the figures. |
| Animation (from code) | 15 | 4 | Seal only after the server; spinners `motion-safe`; Batch progress bar is `ui/progress` `transition-all` (not money). |
| Functional completeness | 15 | 3 | Batch family's three outcomes and guard are the right model, and BatchPaymentDialog now stays open with what was and was not recorded. Single Family keeps Record live after a lost answer and ignores the Batch guard (Major 2); Recorded calls today's figures just "<Month>" in a closed month (Major 1); a failed Re-check leaves old tiles unmarked (Minor 4). |
| Navigation | 10 | 4 | Summary -> Recorded same month, Back returns; Batch's "Check Recorded payments for <Month>" opens the right view and month. |
| Responsive | 8 | 4 | fin-recorded-oct-390: Total recorded inside the first screen (R5: none). |
| Accessibility | 7 | 4 | Outcome icons `aria-hidden` with words beside them; `role="alert"` on the no-answer note; `rpm-filter` now labelled. |
| Performance | 5 | 4 | No new money read. |
| Consistency | 5 | 3 | Two dialogs, one function, two rules: Batch calls every 4xx "Not recorded" and blocks a no-answer family; Single calls only "Nothing was recorded" refused, toasts red, and blocks nothing. |

### 3. Admin payroll and the month lock: 79

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-payroll-months-1280: serif title, three Stats, calm lock panel. The header meta wraps in a ~420 px column beside the actions (fin-payroll-linesfailed-1280, five lines). |
| Information hierarchy | 15 | 4 | Closed month opens on "Paid at the close" with its date, then today's figures, each said so (code). On a phone the totals box ends on "Total Earned, worked out today" at h2 under the ink rule, with the paid figure one plain line above it (`PayrollTab.tsx:757-772`). |
| Animation (from code) | 15 | 4 | Nothing animates. |
| Functional completeness | 15 | 4 | Four month states, booking off with a reason, paid-at-close with the no-line case worded; the lines-failed panel says "What was paid … could not be read" above a Paid at the close figure (Minor 2). |
| Navigation | 10 | 4 | Any month from the address, kept on reload; "Lessons behind this line" still drops the month (m8). |
| Responsive | 8 | 4 | fin-payroll-months-390: rows, 44 px controls; the first figure is the lock sentence's "6.600.000 ₫", the totals start below the first screen. |
| Accessibility | 7 | 4 | Period state `role="status"`, StatusBadge icon + word, sr-only names on links. |
| Performance | 5 | 4 | Reads unchanged. |
| Consistency | 5 | 3 | Frame inset differs from Finance and Reports (m5); danger panel under a warn badge (m6); "Earned today" (Payroll) vs "Current (Actual)" (teacher view) vs "Total Earned, worked out today" (phone box). |

### 4. The teacher's own payroll page: 78

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-teacher-payroll-390 reads as a payslip; Amount Earned under the ink rule. |
| Information hierarchy | 15 | 4 | Open / closed sentence before the statement; Export CSV is still a full-width button above it. |
| Animation (from code) | 15 | 4 | No figure moves on its own, but the calendar container (with every day's money) fades in over 240 ms at full and Calm (Minor 7). |
| Functional completeness | 15 | 4 | Withheld amounts explained; own row only; month in the address, Hanoi month, future months refused. |
| Navigation | 10 | 4 | `?month=` survives refresh; 44 px arrows; the admin's link opens the right month. |
| Responsive | 8 | 3 | The shell's floating button sits on "2.160.000 ₫" (Projected Total) and "270.000 ₫" (Lost Income) at 390, the third round running; on a payslip a covered amount is a cut money figure. |
| Accessibility | 7 | 4 | Labelled arrows, sr-only "Figure withheld for this closed month". |
| Performance | 5 | 4 | Unchanged query and channel. |
| Consistency | 5 | 4 | Same statement recipe as the admin view; filled Held badges (m10). |

### 5. Reports and Checks: 77

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-checks-1280: numbered cards, one filled button; could-not-run notice now warn (fin-checks-cannot-run-1280). |
| Information hierarchy | 15 | 4 | Order sentence, period on every Executive figure, the Executive net now says it is the saved bills'. |
| Animation (from code) | 15 | 4 | Spinners `motion-safe`; nothing else moves. |
| Functional completeness | 15 | 4 | Executive's claim removed and both nets defined; Check again on an incomplete run. |
| Navigation | 10 | 3 | Reports' month is still component state (`ExecutiveReport.tsx:90`): Summary for October -> Reports opens November (fin-reports-1280). |
| Responsive | 8 | 4 | fin-checks-390: full-width cards, names whole. |
| Accessibility | 7 | 4 | Headline `role="status"`, `<ol>` with its count. |
| Performance | 5 | 4 | No new query. |
| Consistency | 5 | 3 | "Discrepancy checks · 2 must fix · 5 check · 0 note" beside the tab "Checks 3", two lists called checks with no sentence; "bills for November and October" without years. |

## Findings, most severe first

No Blocker: no write, argument, key, guard or price moved, and both pure suites pass.

**[Major] 1. In a closed month, the Summary's figures and Recorded's figures for the same month disagree, and neither screen says why; the Summary's own definition promises the opposite direction.**
- Evidence: fixture `c1fin.ts:26-33, 83-84` with `&closed=1`: the closing copy holds ngoc's payment as 1.200.000 (300.000 came later). fin-closed-1280 shows "Total Collected 13.460.000 ₫ · October 2026, as closed" and "Outstanding, net of credit 700.000 ₫ … Recorded's 'Still owed' adds up each bill's balance without that, so it can be higher" (`copy/finance.ts:70`), and links "The recorded payments" to Recorded, whose tiles read the saved bills of today (`MonthMoneyTiles.tsx:41-118`, `period` = month only): Total recorded 13.760.000 ₫ "October 2026", Still owed 600.000 ₫ "October 2026". So 13.460.000 vs 13.760.000 collected, and Recorded's owed (600.000) is LOWER than the Summary's net (700.000) where the sentence says it can only be higher. "Still owing over 50.000 ₫: 2 students, 900.000 ₫" sits beside it too. The only statement of the difference is the Drift tooltip, hover-only on a non-focusable `<div>` (`FinanceSummary.tsx:204-227`). Recorded does not know a closing copy exists. The same gap applies in an open month to Total Expected Revenue (live calculator) vs Payable (saved bills, refreshed hourly): one definition word for word (`copy/finance.ts:74` and `:97`), two names, two sources, no sentence.
- Why it matters: late payments for last month arrive after the close in practice every month, so this is the normal case, on the exact path the brief names (Summary -> its records). The admin reconciling October finds two collected figures and an owed figure moving the wrong way against the definition, and cannot tell which one was paid into the books.
- Fix (display only, no new request): (a) Summary, snapshot mode: under the header, in text, "Since the close on D MMM YYYY: collected +300.000 ₫, owed −300.000 ₫ (recorded after the close; Recorded shows today's figures)" from `data.drift` (already computed); give the Collected and Outstanding hints a snapshot variant: "As closed. Recorded shows what is recorded today, so it differs by what came in after the close." and keep the "can be higher" clause only for live figures. (b) Recorded: read `useMonthSnapshots(selectedMonth)` (the same cached query FinanceTab already runs, `FinanceTab.tsx:103`); when it has rows, tile periods read "<Month>, today" and one line above the tiles says "<Month> was closed on D MMM YYYY. These are today's figures from the saved bills; Finance > Summary shows the closing copy." (c) Payable / Expected: name the source on each ("from the saved bills" / "worked out now") or use one name. Make the Drift badge a focusable trigger or replace the tooltip with the text in (a).
- Files: `src/components/admin/FinanceSummary.tsx`, `src/lib/copy/finance.ts`, `src/components/admin/finance/MonthMoneyTiles.tsx`, `src/components/admin/RecordedPaymentManager.tsx`.

**[Major] 2. Single Family, the header's primary, still invites a second family payment after a lost answer, and does not honour the guard Batch Payment set for the same family and month.**
- Evidence: `SmartFamilyPaymentModal.tsx:284-288`: any throw fires `toast.error(...)` (red) and sets `submitError` with `refused` only when the message says "Nothing was recorded"; the form is not reset and Record stays enabled (`:605-607`, disabled only on loading / no siblings / amount 0), the family and amount still filled, under an amber "not confirmed" note. The C2 guard (`BatchFamilyPaymentModal.tsx:79-107`, sessionStorage `hec.batch-family-payment.unconfirmed`) is read by no other file (`grep` finds it only there). smart-family-payment takes no idempotency key (C2 "Needs backend"). The two dialogs also classify the same answer differently: Batch calls every 4xx "Not recorded" (`:388-395`; correct, since the function's only 4xx paths are refusals before or at the one RPC), Single calls a 4xx without that sentence (the rate limit, an auth error) "not confirmed".
- Why it matters: Batch reports "No answer" for the Nguyễn family; the admin closes it, presses the big "Single Family" / "Record a family payment" button, picks the family and records again. If the first press was saved, the family is credited twice. Inside Single Family itself, the same happens with one more press of a live Record button. This is the brief's check "nothing invites a second payment after a lost answer", and C2 fixed it in one of the two places.
- Fix: move the guard into one shared module (new file, e.g. `src/lib/familyPaymentGuard.ts`: `markUnconfirmed(familyId, month, name)`, `isUnconfirmed`, `clearMonth(month)`, same sessionStorage key and try/catch) and use it from both dialogs. In Single Family: on a non-refused error mark the family and month, keep the amber panel with the "Check Recorded payments for <Month>" link (which clears the month, as in Batch), disable Record while the selected family and month is marked with the sentence why, drop the red toast for that case (warn toast or none), and classify 4xx as refused exactly as Batch does. Until the backend takes a key, this is the only safety.
- Files: `src/components/admin/SmartFamilyPaymentModal.tsx`, `src/components/admin/BatchFamilyPaymentModal.tsx`, a new `src/lib/familyPaymentGuard.ts`.

**[Minor] 1. The Summary can badge a month "Closed, all 6 students snapshotted" while 7 were billed.** `useFinanceOverview.ts:242-245` compares the copy with the PRICED live rows; after a partial close (or any month with an unpriced child missing from the copy) `isClosed` is true, the header reads "Re-close", the badge tooltip says "All {displayed.studentCount} students snapshotted" (`FinanceSummary.tsx:182-196`). The unpriced panel below does say the copy lacks the child, so nothing is hidden, but the badge states completeness that is false. Fix (lead, display decision): `isClosed` against `billedCount`, or keep it and make the badge "Closed for 6 of 7" with the tooltip from `billedCount` whenever `unpricedOutsideSnapshot.length > 0`. Files: `src/hooks/useFinanceOverview.ts` (lead), `src/components/admin/FinanceSummary.tsx`. (C2 "Needs the lead" item 2, not taken.)

**[Minor] 2. Payroll says "What was paid at the close could not be read" above a "Paid at the close" figure.** fixture `c1-payroll-lines-failed`: the panel's own `payroll_lines` read fails (fin-payroll-linesfailed-1280, `copy/payrollReports.ts:111-112`) while calculate-payroll's answer carries the frozen lines, so the Totals open on "Paid at the close 9.280.000 ₫", and the header says "Paid at the close is the first total below". Fix: word the panel for what failed, "Each person's line from the close could not be read here, so no difference per person is shown and nothing can be carried. Paid at the close below is Payroll's own total." File: `src/lib/copy/payrollReports.ts` (`PAYROLL_LOCK.linesFailed`).

**[Minor] 3. "As closed: this figure is from the month's snapshot" overstates Net.** `FinanceSummary.tsx:516-521`: Net is the copy's tuition less Payroll's salary (frozen only if payroll is closed) less expenditures read now (`useFinanceOverview.ts:307-316`). Say "The tuition in this figure is the closing copy; teacher salary is Payroll's and the costs are read now." Same file: Teacher Salary never says whether it is paid-at-close or today's when only payroll is closed (period plain "<Month>", `FIGURE.salary` "worked out now, or …"); the hook drops calculate-payroll's `locked` (lead: pass it through, then "<Month>, paid at the close").

**[Minor] 4. Recorded shows the previous tiles as current after a failed Re-check.** `RecordedPaymentManager.tsx:464-482` tests `checks.data?.month === selectedMonth` before `checks.isError`, so react-query's kept answer wins with no notice, where the Summary has its "Shown as read at HH:MM; the latest read failed" panel. Fix: when `checks.isError && checks.data`, keep the tiles and add the same warn panel with Retry.

**[Minor] 5. A close with no answer is said to be "not closed".** `CloseMonthDialog.tsx:155-157, 316-323`: every error, network loss included, shows "The month was not closed." and the counts are not re-read (no invalidation on error). The retry is safe (snapshot-monthly-finance skips closed students), so this is wording: "No answer: the month may have been closed. The counts are read again before you press Close again", and invalidate `["monthly-snapshots", month]` in `onError`. Also: a student the bulk function returns no row for at all is not in `failed` and not compared with `targetStudentIds`, so such a close would still be a success; compare `allResults` ids with the targets and treat the missing ones as not saved.

**[Minor] 6. Two names for one thing.** "Single Family" (desktop) vs "Record a family payment" (phone) for the same button (`copy/finance.ts:126, 130`); Expected / Payable and Billed / Charged / Tuition charged for one figure each (see Major 1); "Close Oct 2026" beside "October 2026". Pick one name per thing; the month in words.

{% raw %}**[Minor] 7. The teacher calendar fades every day's money on a month change, also under Calm.** `TeacherPayrollCalendar.tsx:106-110`: `initial={{ opacity: 0, x: … }}` for full and calm, 240 ms; the contract says money is never animated and finance is restrained. Fix: no entrance under Calm; under full, slide only (transform) without the opacity, or animate the month heading and leave the grid of amounts still.{% endraw %}

**[Minor] 8. Payroll leftovers.** Frame inset (m5), red panel under the warn badge and the squeezed header meta (m6), "Lessons behind this line" without the month (m8, needs `TeacherProfile.tsx` to read `?month=`), and on the phone totals box the paid figure is a plain line while today's figure carries the h2 and the ink rule in a closed month (`PayrollTab.tsx:757-772`): put "Paid at the close" last and largest when the month is closed. Skeleton order in `TeacherProfilePayroll.tsx:107-110` still says projected first.

**[Minor] 9. The shell's floating button covers money** (R5 m13, R2 m13; third round). fin-teacher-payroll-390 ("2.160.000 ₫", "270.000 ₫"), fin-checks-1280 ("2.100.000 ₫", "no bill"), fin-recorded-oct-390 (hint text). Shell owner: bottom padding on `main` equal to the button, and a right inset at `lg`. File: `src/components/Layout.tsx`. Escalate: this is now scored under the teacher page's Responsive.

**[Minor] 10. Reports.** Month not in the address and not carried from Finance (`ExecutiveReport.tsx:90`); "0 note"; no sentence relating "Discrepancy checks" to the Checks tab; "bills for November and October" (`useCheckProblems.ts:202`, `monthWord` -> "MMMM YYYY").

**[Minor] 11. Code leftovers.** `MonthMoneyTiles.tsx:18-31` exports `Tile` "kept for ExecutiveReport", which no file imports (dead code with its own type ladder); `tuitionStatus.tsx:40, 45` raw `green-*` / `amber-*` and `dark:`; `recordPayment.ts:163-165` "for 2026-11", "It WAS recorded"; Bulk Download's second filled primary.

## What is genuinely good and must not be lost

- The money discipline held a fourth time: ~1,200 changed lines in 22 files and every change near a figure is a label, a state, a `disabled` or a read of names. C2's own "lines near a money figure" table matches the diff.
- Batch family payment's three outcomes with the guard that survives closing the dialog and leaving Finance, and the 4xx reasoning checked against the function's real error paths. Copy this to Single Family, do not loosen it.
- The partial-close panel: it names who was not saved, says what that means for an earlier copy (true: `snapshot-monthly-finance` skips failed rows before superseding), and explains a disabled Try again.
- The unpriced panel chooses its sentence by what is on screen AND where Net comes from, so it never contradicts the Net section.
- Payroll's four month states, decided once, worded per state everywhere (header, totals, periods, column, phone box).
- `paidAtClose` with its fall-backs and ten cases in the suite; Summary's Teacher Salary and Payroll's paid total now meet, and the no-line case says by how much they differ.
- The phone first screen of Finance: one action row, the month's two figures in view.

## What I could not judge

- **None of C2's new states is in the r6 set.** The 19 shots are R5's views again; the recipe's steps 2, 3 (paid at the close), 5 (unpriced), 6 (partial close), 7 (batch no answer), 9 below the fold and 10 were not rendered. Those fixes are judged from code and the fixture only. Render them before R7.
- Dark mode: no dark shots of any finance screen (third round).
- Motion: judged from code, not seen.
- 640-1024 px with the sidebar, and the teacher page at 1280 (its Split).
- Whether smart-family-payment can answer 400 "Nothing was recorded" after the RPC committed (a PostgREST answer lost between the function and the database): if so, both dialogs' "refused" is wrong in that case; backend.
- Whether one collection rate should replace the two (owner's call; both are now named, which is what the finding asked).

## What it would take to reach 90 (no category under 4)

- **Overview (76):** Major 1 and Minor 1 (Functional to 4); one month-control position and one name per figure (Consistency to 4); Drift in text, not a tooltip.
- **Payments and Recorded (76):** Majors 1 and 2 (Functional and Consistency to 4); Minor 4; Recorded's shell to `Surface` / `Section` with no `$` icon and the checks as a section.
- **Admin payroll (79):** Minors 2 and 8 and the same frame as Finance (Consistency to 4); render a closed month with Paid at the close at 390 and 1280.
- **Teacher page (78):** the shell button off the figures (Minor 9), Export CSV below the statement on a phone, Minor 7.
- **Reports and Checks (77):** `?month=` on Reports carried from Finance (Navigation to 4), Minor 10 (Consistency to 4).
