# R5-FINANCE: independent review of the finance, payroll and reports interfaces (C1 round)

Reviewer: independent; built nothing here. Read-only. Branch `aurelia/cont` at `15202f8b`. Read: `git diff 0cce513d..HEAD` for every finance file (FinanceTab, FinanceSummary, copy/finance, useFinanceOverview, CloseMonthDialog, RecordPaymentDialog, RecordedPaymentManager, QuickPayPanel, SmartFamilyPaymentModal, BatchFamilyPaymentModal, TuitionBulkDownload, LedgerBalanceInspector, tuitionStatus, PayrollTab, PayrollMonthLock, copy/payrollReports, TeacherPayroll, TeacherPayrollCalendar, TeacherProfilePayroll, ProblemsList, ReportFrame, ReportsTab, ExecutiveReport, OperationalReports, PaymentDetailsTable), plus the unchanged readers they depend on (MonthMoneyTiles, paymentChecks `monthTotals`, useFinanceSummary, calculate-payroll's closed-month override, calculate-tuition-bulk's per-student error, BatchPaymentDialog, TuitionSummaryCards). Screenshots: all 20 files in `r5/finance/`. Ran: `node scripts/pgtest/payroll-rows.test.mjs` (69/69) and `node scripts/pgtest/money-write-paths.test.mjs` (20/20). Motion judged from code, not seen.

## Verdicts

- Finance overview and tuition lists: **72/100 - NEEDS REFINEMENT**
- Payment dialogs and recorded payments: **71/100 - NEEDS REFINEMENT**
- Admin payroll and the month lock: **74/100 - NEEDS REFINEMENT**
- The teacher's own payroll page: **80/100 - NEEDS REFINEMENT**
- Reports and Checks: **74/100 - NEEDS REFINEMENT**

Money result first: no call, argument, compare-and-set, idempotency key, month confirmation, close, carry or booking write moved in this round (checked hunk by hunk; both pure suites pass). Every R2 Major is fixed (Summary Net withheld when payroll or expenditures fail; Recorded table on Aurelia parts from `xl`). What holds finance under the bar is **reconciliation**: the round put a period, a definition and a link on every Summary figure, and following those links shows figures that do not agree (owed, collection rate, teacher salary in a closed month), one link that opens the wrong month, a payroll screen that calls an unknown month "open", and two places where an unknown or partial outcome reads as failure or success.

## Verified in code (the brief's checks)

- **Every figure has a period, a definition and a path.** Summary: yes for all eight figures and Net (`FinanceSummary.tsx:270-402`, `copy/finance.ts:61-74`), with "as closed" / "live" / "from Payroll" after the month. Payroll totals: yes (`PayrollTab.tsx:396-421`). Teacher statement: yes (definitions beside it). Recorded tiles (`MonthMoneyTiles.tsx:34-71`): **no period and no definition on any tile** (Major 1). Executive / Top level: period on each Stat (round's change). Paths: Collected -> Recorded and Billed -> Bulk carry the month (`FinanceTab.tsx:82-90`, push links, Back returns); Teacher Salary -> Payroll carries it but lands on the wrong month outside Payroll's window (Major 2); Payroll line -> teacher profile drops it (Minor 8).
- **Same figure across screens, same month.** Total collected October 13.760.000 = Recorded total recorded 13.760.000 (fin-summary-oct-1280, fin-recorded-oct-1280): holds. Collection rate 97.2% vs 96%, owed 400.000 vs 600.000 "Unpaid": do not (Major 1). Teacher Salary for a closed payroll month is the frozen total; Payroll shows only today's total (Major 4). Executive Net and Summary Net come from different sources (Major 8).
- **A failed read is never 0 ₫.** Holds for: Summary whole read, payroll, expenditures, snapshot (new "Closing not checked"), a failed re-read (new stale panel), Bulk scope, Ledger inspector's four reads, Payroll period and lines, teacher page. Hole: a child whose calculate-tuition-bulk answer is an error is silently left out of every Summary total (Major 7).
- **Money never animated, truncated or recomputed.** No `CountTo` / `DataReveal` / framer on a figure in any finance file; no `truncate` / `line-clamp` near money; every spinner now `motion-safe:` (R2 m5 fixed); bulk bar uses `useMotionLevel` and `motionDur.overlay` (R2 m6 fixed); "View" scroll respects motion (R2 m4 fixed). Browser arithmetic is the pre-existing sums of function figures (payroll totals, monthTotals, Summary aggregates); nothing new is priced. One caveat: `Progress` on the Tuition collection rate has `transition-all` (pre-existing, `ui/progress.tsx:16`).
- **Closed months show the frozen figures.** Summary: snapshot by default, Net always the snapshot's, said when live is shown (fin-closed-1280). Teacher page and admin teacher view: frozen Amount Earned / "Paid at the close". Admin Payroll: today's figures by design (AGENTS.md), but no frozen total anywhere on the page (Major 4).
- **Nothing invites a second payment after a lost answer without saying so.** Record payment dialog, Recorded edit, Quick Pay: three outcomes said in place, same entry reuses its key (correct). Single family: amber "not confirmed as recorded ... check Recorded before pressing again" (no key; said). **Batch Payment (the header's second button) shows a lost answer from the same unkeyed function as a red "Failed"** (Major 5).

## Scoring

### 1. Finance overview and tuition lists: 72

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-summary-oct-1280: hairline StatRows, one primary, grouped view strips with eyebrows, Net under the ink rule; but "Lost Revenues 1 student / 600.000 ₫ • debt > 50.000 ₫" reads like code, and the header line "audit-grade closes" is filler. |
| Information hierarchy | 15 | 4 | Owed and collected first, each with month and definition; "Billed and costs" fixed (R2 m3). Lost: "Lost Revenues" names unpaid debt as lost, and "Billed (this month)" / "This month's invoices" on October. |
| Animation (from code) | 15 | 4 | Nothing moves a figure; tabs underline per group (`LayoutGroup` per strip), bulk bar and scroll follow the motion level. Calm still gets the full tab spring (`UnderlineTabs.tsx:50`). |
| Functional completeness | 15 | 3 | Stale, snapshot-unknown, closed and Net-withheld states are right (fin-snapfail-1280, fin-closed-1280). But a child with an error answer vanishes from every total (Major 7), a partial close is a green toast (Major 6), the Payroll link lies outside six months (Major 2). |
| Navigation | 10 | 3 | Period in the address and carried to Recorded / Bulk / Close: real progress. View tabs write with `replace` (`FinanceTab.tsx:74`), so Back from a tab-opened view leaves Finance; Payroll link wrong month; Reports does not take the month. |
| Responsive | 8 | 3 | No overflow; grouped select at 390. But fin-summary-oct-390 and fin-recorded-oct-390: the first viewport is header, three full-width actions and selects; no figure is readable (Major 9). |
| Accessibility | 7 | 4 | Labelled tablists per group, manual activation, `role="status"` / `alert` panels, `Unavailable` with sr-only words. The Drift amounts live only in a tooltip on a non-focusable badge (`FinanceSummary.tsx:141-163`). |
| Performance | 5 | 4 | No new read; panels portalled but only the active one renders. |
| Consistency | 5 | 3 | Month control in three places (Summary right, Tuition / Bulk top-left, Recorded inside its card); "Close Oct 2026" vs "October 2026"; Summary "Teacher Salary" = Executive "Payroll". |

### 2. Payment dialogs and recorded payments: 71

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-recorded-oct-1280: tiles as StatRow, table now Aurelia from `xl` (R2 M3 fixed); still a shadcn Card with a "$" icon title, and "Discrepancy checks" is a bordered card inside it. |
| Information hierarchy | 15 | 3 | "Still owed 600.000 ₫ (!) Unpaid" beside "Bills (7): 6 paid, 1 partial · 0 unpaid"; "96% of payable collected" where Summary says 97.2% for the same money; no tile says its month or what it counts (Major 1). |
| Animation (from code) | 15 | 4 | Seal only after the server said yes; spinners `motion-safe`. |
| Functional completeness | 15 | 3 | In-form outcomes (refused / no answer / already recorded) in Record payment, Recorded edit, Quick Pay and Single family are the best in the app; Batch Payment calls a lost answer "Failed" in red (Major 5); BatchPaymentDialog still closes 600 ms after a run with failures in toasts only. |
| Navigation | 10 | 4 | Summary -> Recorded same month, Back returns; Recorded keeps an out-of-range month in its list (`RecordedPaymentManager.tsx:369`). |
| Responsive | 8 | 3 | Phone rows below `xl` (code); fin-recorded-oct-390 shows no figure in the first viewport (Major 9). |
| Accessibility | 7 | 4 | `role="alert"` panels, safe button focused, labelled fields. |
| Performance | 5 | 4 | No new query. |
| Consistency | 5 | 3 | One state, three words: Summary "Outstanding, net of credit", Tuition "Owed by children with a balance", Recorded "Still owed ... Unpaid". |

### 3. Admin payroll and the month lock: 74

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-payroll-months-1280: serif title, three Stats with month and definition, a calm lock panel. fin-payroll-linesfailed-1280: header meta squeezed to a 400 px column, lock icon centred on a three-line sentence. |
| Information hierarchy | 15 | 3 | Not known says "The month is open" under Totals (Major 3); a closed month has no paid total (Major 4); the admin view of one teacher opens on an empty bank form (Major 10). |
| Animation (from code) | 15 | 4 | Nothing animates. |
| Functional completeness | 15 | 4 | Month in the address with fallback; Not known: no Close / Reopen / Carry (fin-payroll-unknown-1280); lines failed: no drift, no Carry, "This does not mean nothing has moved" (fin-payroll-linesfailed-1280); each disabled action has its sentence. |
| Navigation | 10 | 3 | Reload and Back keep the month; inbound link from Summary wrong outside six months (Major 2); "Lessons behind this line" opens the profile on its own month and asks the admin to re-pick (`PayrollTab.tsx:515`). |
| Responsive | 8 | 4 | fin-payroll-months-390: rows, 44 px controls, nothing cut; first figure below the first viewport. |
| Accessibility | 7 | 4 | StatusBadge icon + word, region label, sr-only teacher names on links. |
| Performance | 5 | 4 | Reads unchanged. |
| Consistency | 5 | 3 | Eyebrow "People" while the menu puts Payroll under Money; page inset 288 / 151 px vs Finance and Reports 256 / 103 px (`Page` inside the admin shell); "28 November 2026" and "28 Nov 2026" on one screen. |

### 4. The teacher's own payroll page: 80

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-teacher-payroll-390: reads as a payslip, Amount Earned under the ink rule in the first viewport. Desktop Split not rendered this round. |
| Information hierarchy | 15 | 4 | Open / closed sentence before the statement; only Amount Earned called "as paid"; definitions after the figures on a phone. Export CSV is a full-width button above the statement. |
| Animation (from code) | 15 | 4 | Calendar container slide 240 ms, opacity only under Calm, none under Off (`TeacherPayrollCalendar.tsx:106-110`); no figure moves on its own. |
| Functional completeness | 15 | 4 | Withheld amounts explained three times with the right word for a screen reader; list-missing and error states; own row only. `teacherPayrollView` still turns a missing total inside a sent row into 0 (PAY-REP's own note). |
| Navigation | 10 | 4 | 44 px arrows; "See the lessons" anchor. Month is component state (refresh returns to this month). |
| Responsive | 8 | 4 | Fits 390; the shell's floating button sits on "2.160.000 ₫" and "270.000 ₫" (Minor 13). |
| Accessibility | 7 | 4 | Labelled arrows, sr-only "Figure withheld for this closed month". |
| Performance | 5 | 4 | Unchanged query and channel. |
| Consistency | 5 | 4 | Same statement recipe as the admin view. |

### 5. Reports and Checks: 74

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | fin-checks-1280: numbered cards, one filled button, the frame sentence; fin-reports-1280: ReportFrame with Month on the right. The could-not-run notice is a neutral info box (fin-checks-cannot-run-1280). |
| Information hierarchy | 15 | 4 | "Listed in the order to work them... the first is the one to start with"; periods on every Executive and Top level figure; "Total, <Month>" rows. |
| Animation (from code) | 15 | 4 | Spinners `motion-safe`; nothing else moves. |
| Functional completeness | 15 | 3 | Check again on an incomplete run; incomplete never "Nothing needs you". But Executive's Net is worked from saved bills while Summary's is from calculate-tuition-bulk, and the file claims they are the same figures (Major 8). |
| Navigation | 10 | 3 | `?view=checks` deep link; Reports' month is component state, so Summary October -> Reports opens November (fin-reports-1280). |
| Responsive | 8 | 4 | fin-checks-390: full-width cards, names wrap whole. |
| Accessibility | 7 | 4 | `<ol>` labelled with its count, number badge `aria-hidden`. The headline sits in `role="alert"` and is re-announced on each refresh (`ProblemsList.tsx:313`). |
| Performance | 5 | 4 | No new query. |
| Consistency | 5 | 3 | "Discrepancy checks: 2 must fix" on Executive beside the tab "Checks 3" (two meanings of "checks"); "bills for November and October" with no year; "0 note". |

## Findings, most severe first

No Blocker: no write, argument, key, guard or price moved, and both pure suites pass.

**[Major] 1. Summary and Recorded disagree on what is owed and on the collection rate for the same month, and Recorded's tiles do not say what they count.**
- Evidence: fin-summary-oct-1280 "Outstanding, net of credit 400.000 ₫" and "97.2% of expected"; fin-recorded-oct-1280 (opened from that Summary's "The recorded payments") "Still owed 600.000 ₫ (!) Unpaid", "Credit ahead 200.000 ₫", "96% of payable collected", "Bills (7) 6 paid · 1 partial · 0 unpaid". `MonthMoneyTiles.tsx:29` works the rate bill by bill with credit dropped ((payable − Σ positive balances) / payable = 13.560.000 / 14.160.000), `FinanceSummary`'s comes from `useFinanceOverview.ts:143-145` (collected / expected). `MonthMoneyTiles.tsx:46-64` puts the word "Unpaid" beside a total made of one partial bill. No tile has `period` or a definition; "Payable" says "Charged 14.160.000 ₫ + carry" with no carry amount (:45).
- Why it matters: this is the exact reconciliation path the round built (figure -> its records). The admin checks the Summary against Recorded and finds two percentages and two owed figures for the same money, and a red-amber "Unpaid" where the bill count says none are unpaid.
- Fix (display only, MonthMoneyTiles is FIN-PAY's): give every tile `period={monthLabel}` and a one-line hint: Still owed "Each bill's balance still owed, added up; credit on other bills is not taken off (Summary's Outstanding nets it: <net figure>)"; rate hint "<rate>% of payable, bill by bill: an overpaid bill counts as fully paid, not more"; replace the "Unpaid" word with the label count it really is ("on 1 partial bill"); Payable hint "Charged X, carried in +debt / −credit" from `totals` (both are there). If the owner wants one rate, ask the lead to choose which; until then never print two unlabelled rates.
- Files: `src/components/admin/finance/MonthMoneyTiles.tsx`; copy in `src/lib/copy/finance.ts`.

**[Major] 2. "Payroll for <Month>" on the Summary opens a different month for any month outside Payroll's six.**
- Evidence: `FinanceSummary.tsx:106-109` (commit 52772d4b) always labels and links `Payroll for ${monthLabel}` / `&month=`; Finance's picker runs from the first month with money to two months ahead (`FinanceTab.tsx:35, :97`), while `PayrollTab.tsx:79-91` accepts only this month and the five before (local time) and silently drops anything else. Summary for March 2026 or December 2026 -> "Payroll for March 2026" -> Payroll for November 2026, month gone from the address. `TeacherProfilePayroll.tsx:84-87` already guards the same case; PAY-REP's status asked for that guard (item 5: "the label 'Payroll' for any of the last six months").
- Why it matters: a figure's "path to its records" lands on another month's figures under a label that promises the right one.
- Fix: in `FinanceSummary.tsx` build the six-month list the way TeacherProfilePayroll does (same `dayjs()` window as PayrollTab) and, outside it, show no link and the hint "Payroll offers the last six months; <Month> is not among them". Better (PayrollTab owner): let Payroll accept any month back to the first payroll month, keeping the address.
- Files: `src/components/admin/FinanceSummary.tsx` (and optionally `src/components/admin/tabs/PayrollTab.tsx`).

**[Major] 3. Payroll says "The month is open" when it could not check whether the month is closed.**
- Evidence: fin-payroll-unknown-1280: header "Could not check whether this month is closed", panel "Not known", then "Totals for November 2026 / The month is open: these figures move as lessons are held, cancelled or corrected." `PayrollTab.tsx:233` `isClosed = periodLoaded && ...`; `:389-391` falls to the open sentence for every not-closed state, including failed and loading; `:399` and `:539` label the figures as an open month's ("Earned", no "worked out today"). If the month is in fact closed, calculate-payroll's `live` figures are on screen under open-month words.
- Why it matters: the round's own goal for the lock was Open / Closed / Not known; the totals contradict the panel two inches above, and the figures may be today's recomputation of a paid month.
- Fix: derive a three-way state once in PayrollTab (`open` / `closed` / `unknown`) as PayrollMonthLock does; for `unknown` the Totals description reads "Whether <Month> is closed could not be checked: if it was, these are worked out today, not what was paid", the Earned period "<Month>, closing not checked", the column "Earned (not checked)". Same for the loading state ("Checking whether <Month> is closed…").
- File: `src/components/admin/tabs/PayrollTab.tsx`.

**[Major] 4. In a closed payroll month the Summary's Teacher Salary cannot be found on the Payroll page it links to.**
- Evidence: calculate-payroll overwrites each row's `totalAmountActual` with the frozen line and keeps the recomputation in `live` (`supabase/functions/calculate-payroll/index.ts:1104-1126`); `grandTotalActual` (:1149) is therefore the frozen total, which the Summary shows as Teacher Salary "<Month>, from Payroll" (`useFinanceOverview.ts:256`). Payroll reads `live` (AGENTS.md) and its only totals are "worked out today" (fin-payroll-linesfailed-1280; PAY-REP fixture: 9.550.000 today vs 9.280.000 paid). The paid total appears nowhere on Payroll; the lock panel lists only people who moved.
- Why it matters: the owner follows Summary -> Payroll for October to check the wage bill and finds a different number, with no figure on the page equal to the one they came from.
- Fix (no new query): the lead adds `paidAtClose` to `payrollRows` exactly as PAY-REP's "Needs the lead" item 2 specifies (from the function's top-level `totalAmountActual` when `live` is present), and PayrollTab shows, in a closed month, a first Stat "Paid at the close, <Month>" (the sum the function already sent as `grandTotalActual`, or the rows' `paidAtClose` summed) beside "Earned, worked out today", plus a "Paid at the close" column from `xl`.
- Files: `src/lib/payrollRows.ts` (lead), `src/components/admin/tabs/PayrollTab.tsx`.

**[Major] 5. Batch Payment shows a lost answer as a red "Failed", inviting the same family payment again with no key.**
- Evidence: `BatchFamilyPaymentModal.tsx:289-321` calls `smart-family-payment` without an idempotency key; any throw, including a network failure with no answer, becomes `success: false` and renders a red `XCircle` "Failed" with the message (`:644-656`) and counts under "Failed". C1-FIN fixed exactly this for the Single family dialog (`SmartFamilyPaymentModal.tsx`, amber "not confirmed as recorded ... check Recorded first") and named the missing key under "Needs backend", but this dialog is the header's second action.
- Why it matters: the admin sees "Failed", reopens Batch Payment and records the family again; if the first request was saved, the family is credited twice.
- Fix (display only): classify each result as SmartFamily does: `refused` when the message matches `/Nothing (more )?was recorded/`, else "not confirmed" in warn tone with "Check <Family>'s payments for <Month> in Finance > Recorded before recording them again: if the payment is there, do not enter it again"; the counts become "Recorded / Not recorded / Not confirmed".
- File: `src/components/admin/BatchFamilyPaymentModal.tsx`.

**[Major] 6. A close that failed for some students is a green success toast, and the dialog closes.**
- Evidence: `CloseMonthDialog.tsx:116-127`: `toast.success(\`Closed ${month}: ... ${res.failedCount} failed.\`)` then `onClose()`, whatever `failedCount` is; the month is raw "2026-10". The file's own comment (:62-64) says a student missing from the close "is permanent — the frozen record is what audits read years later". C1-FIN lists it under "Needs backend", but the dialog is presentation.
- Why it matters: success is shown before the whole job succeeded; the admin walks away believing the month is frozen for everyone.
- Fix: when `failedCount > 0`, keep the dialog open with a warn panel "<Month> was closed for N students; M could not be saved. Their figures are not frozen yet. Re-close with 'Re-close anyway' unticked to save only the missing ones" and use `toast.warning`; month in words.
- File: `src/components/admin/CloseMonthDialog.tsx`.

**[Major] 7. A child whose tuition answer is an error is silently left out of every Summary total.**
- Evidence: calculate-tuition-bulk answers `{ studentId, error: true }` for a child it could not price (`supabase/functions/calculate-tuition-bulk/index.ts:599-602`); `aggregateLive` skips it (`useFinanceOverview.ts:120` `if (!r || r.error) continue;`), so Expected, Collected, Outstanding, Billed and Net shrink and `studentCount` drops, and the new definitions then say "For each of the 6 billed students" while the Close dialog counts 7. The same read makes Excused Loss "Figure unavailable" (`lostLessonsView.ts:85-87`), so the page is honest about one figure and silent about the other eight.
- Why it matters: the brief's first truth rule: a failed read must not look like a smaller real figure; the net is overstated or understated by a whole child.
- Fix (lead's hook, additive like `snapshotFailed`): return `unansweredCount = enrolledIds.length − answered`; the Summary then shows a warn panel "N of M billed students could not be worked out; every figure below leaves them out" with Read again, and withholds Net as it does for payroll.
- Files: `src/hooks/useFinanceOverview.ts` (lead), `src/components/admin/FinanceSummary.tsx`.

**[Major] 8. Executive's Net profit is worked from saved bills, the Summary's from calculate-tuition-bulk, and the Executive file says they are the same figures.**
- Evidence: `ExecutiveReport.tsx:7-8` "useFinanceSummary, the same figures as Finance > Summary"; `useFinanceSummary.ts:53-61, :94-97` sums `invoices.total_amount` for the month (any saved bill, refreshed hourly; a held closed bill); `useFinanceOverview.ts:283-293` uses the live calculator, or the snapshot for a closed month, over the billed roster. Both now carry the same definition ("tuition charged / Billed this month less payroll / teacher salary and operating costs") and the same period, so a reader expects one number. They differ for up to an hour after any change in an open month, and whenever a bill exists for a child outside the roster.
- Why it matters: two net profits for one month on two finance screens; AGENTS.md records how a second calculation drifted three times in payroll.
- Fix (lead): Executive's profit block reads `useFinanceOverview(month)` (displayed revenue, the same `salaryForNet` and operating split), keeping its own trend from bills; until then, label Executive's figure "from the saved bills (refreshed hourly)" and drop the "same figures" claim. Rename Executive "Payroll" to "Teacher salary".
- Files: `src/components/admin/reports/ExecutiveReport.tsx`, `src/hooks/useFinanceSummary.ts` (lead).

**[Major] 9. On a phone the Finance header pushes every figure below the first viewport.**
- Evidence: fin-summary-oct-390: title, description, three full-width buttons ("Single Family", "Batch Payment", "Close Oct 2026"), the view select, the month heading, "Read at", the month picker, then "Outstanding, net of credit" at the very bottom with its figure cut; fin-recorded-oct-390: no figure at all. `FinanceTab.tsx:162-177` renders all three actions full width on every view.
- Why it matters: the brief puts the answer ("what is owed") in the first phone viewport; here the first thing under the thumb is "Close Oct 2026".
- Fix: below `sm`, keep one primary ("Record a family payment") and put Batch Payment and Close <Month> in a "More" menu (DropdownMenu, 44 px items); put the Summary's month picker on the same row as its heading and drop the "Showing live values" sentence to after the first StatRow on phones.
- Files: `src/components/admin/tabs/FinanceTab.tsx`, `src/components/admin/FinanceSummary.tsx`.

**[Major] 10. The admin's view of one teacher's pay opens on an empty bank-details form addressed to the teacher.**
- Evidence: fin-teacher-profile-payroll-1280: under "Payroll Summary" the first viewport is "Banking Information / Add your banking details for payroll" with empty Bank Name and Account Holder fields; the month state and the figures are below the fold. `TeacherProfilePayroll.tsx:100` renders `TeacherBankingInfo` (wording at `TeacherBankingInfo.tsx:139`) before the figures; PAY-REP's item 4 ("open/closed in a sentence before the figures") is true only after the form.
- Why it matters: the admin came for what the teacher is owed for a month; an editable form in second person invites typing someone else's bank details on the wrong screen.
- Fix: move `<TeacherBankingInfo>` to the end of the tab (as on the teacher's own page) or into a collapsed "Bank details for payroll" disclosure; the figures and the month sentence come first.
- File: `src/components/admin/teacher/TeacherProfilePayroll.tsx`.

**[Minor] 1. "Close Oct 2026" is offered on a closed month and while closing is not checked.** fin-closed-1280, fin-snapfail-1280: same outline button. The dialog guards it, but the header reads as "this month is open". Fix: "Re-close October 2026…" when `isClosed`, "Close October 2026…" otherwise (month in words). `FinanceTab.tsx:172-175` (needs the overview's `isClosed`; pass it up or read `useMonthSnapshots`).

**[Minor] 2. Summary labels.** "Lost Revenues" counts unpaid debt (`FIGURE.lost`): call it "Still owing over 50.000 ₫"; "Billed (this month)" and "This month's invoices" on October: "Billed" and "The invoices for <Month>"; "debt > 50.000 ₫" in words. `FinanceSummary.tsx:293-306, :315, :325`.

**[Minor] 3. Weak record paths.** Billed -> Bulk Download shows no figure until PDFs are built; Lost -> Tuition unfiltered; Excused -> Tuition, which has no excused view. Point Billed at Tuition ("This month's bill" is there), pass a filter to the Tuition list for Lost (`&filter=owing` if the list supports it, else say "sort by balance"). `FinanceSummary.tsx:291-305, :325, :401`.

**[Minor] 4. Back after a view tab leaves Finance.** `FinanceTab.tsx:74` writes `sub` with `replace`; only the figure links push. Use `replace` for the month only and push for a view change.

**[Minor] 5. Payroll's frame and eyebrow.** Eyebrow "People" while the menu lists Payroll under Money (`navSections.ts:165`); page inset 288 / 151 px vs Finance and Reports 256 / 103 px. Use eyebrow "Money" and the same frame the Finance and Reports tabs use. `PayrollTab.tsx:292-296`.

**[Minor] 6. Payroll's not-known and failed panels.** Header and panel both say "Could not check…" with two Check again controls; the panel is danger red while its badge is warn "Not known"; each ErrorState body repeats its title ("Could not check whether November 2026 is closed. Could not check whether…"); "member(s)", "line(s)"; "28 November 2026" and "28 Nov 2026" on one screen; the header lock icon is centred on a three-line sentence (fin-payroll-linesfailed-1280, `PayrollTab.tsx:300`: `items-start`). `PayrollTab.tsx`, `PayrollMonthLock.tsx:218-227, :235`, `copy/payrollReports.ts:64-68`.

**[Minor] 7. Closed payroll month: only Total Earned says "worked out today".** Total Projected and Projected at scheduled lengths show "<Month>" only, though they are today's too. `PayrollTab.tsx:405-421`.

**[Minor] 8. "Lessons behind this line" drops the month.** The profile opens on its own (UTC) month and the sentence asks the admin to re-pick (`PayrollTab.tsx:515`). The fix is PAY-REP's "Needs the lead" item 4 (`TeacherProfile.tsx` reads `?month=` and the local month), then link with `&month=`.

**[Minor] 9. Admin teacher view wording.** "Based on 8 scheduled sessions" counts held + scheduled (`TeacherProfilePayroll.tsx:173`; the teacher's own page says "from 0 scheduled" for the same month); the paid figure sits second, after Projected (:165-197). Say "Based on N lessons (H held, S scheduled)" and put "Paid at the close" / "Current" first.

**[Minor] 10. Teacher's own page.** Month in component state (`TeacherPayroll.tsx:44`), so a refresh returns to this month; `dayjs()` without `.tz()` here and in PayrollTab while Finance uses Hanoi; every "Held" badge is a filled primary.

**[Minor] 11. Outcome wording.** Quick Pay's summary "N not confirmed" counts "already recorded by an earlier try" (money that IS recorded) among the unconfirmed (`QuickPayPanel.tsx:299-302`); `waitingDuplicateMessage` prints "for 2026-11" and "It WAS recorded" in the new in-dialog panels (`src/lib/recordPayment.ts:163-165`); the in-dialog duplicate panel lacks the toast's "This is a different payment - record it too" action, which disappears after 30 s.

**[Minor] 12. Checks.** The could-not-run notice is `tone="neutral"` with an info icon (`ProblemsList.tsx:262`, fin-checks-cannot-run-1280): use the warn tone; "Checked: bills for November and October" needs years; Executive's "Discrepancy checks · 2 must fix" beside the tab "Checks 3" needs a sentence saying they are different lists; "0 note".

**[Minor] 13. The shell's floating button still covers right-aligned money** (R2 m13, open): fin-checks-1280 at desktop ("2.100.000 ₫", "no bill"), fin-teacher-payroll-390 ("2.160.000 ₫", "270.000 ₫"), fin-summary-oct-1280 (Lost Revenues hint). Shell owner: bottom padding on `main` equal to the button, and an inset on the right at `lg` (`Layout.tsx`).

**[Minor] 14. Leftovers in touched files.** `tuitionStatus.tsx:45` "Underpaid" still `border-amber-500 text-amber-700` (raw palette in a file edited this round); `LedgerBalanceInspector` clears state on a student change but a slow `loadAccounts` for the previous student can still land under the new one (no request guard); BatchPaymentDialog closes 600 ms after a run with failures in toasts only.

## What is genuinely good and must not be lost

- The money discipline held again: no write, key, compare-and-set, month confirmation or guard moved in ~25 files; every change near a figure is a label, a state or a `disabled`.
- Summary states: "Read at HH:MM / Read again", the stale panel after a failed re-read, "Closing not checked" with no Closed badge and no "live" claim, Net withheld with the reason, "As closed" under Net when live is shown. These are the states the brief asked for, and they read well (fin-snapfail-1280, fin-closed-1280).
- The period in the address with fallback and the push links from figures, so Summary -> Recorded -> Back keeps October; Recorded's total equals Collected.
- The payment outcome panels in Record payment, Recorded edit, Quick Pay and Single family: refused, no answer and already recorded are three different sentences, kept on screen, and the retry is safe by key. Copy this to Batch Payment.
- Payroll's lock: Not known offers nothing; lines failed offers no Carry and says "This does not mean nothing has moved"; every disabled header action says why.
- The teacher's withholding explained once in full and once short, with "withheld" (not "unavailable") for a screen reader.
- Checks as one numbered list with one filled button and "Check again" when a check could not run.

## What I could not judge

- Dark mode: no dark screenshots of any finance screen.
- Motion: judged from code, not seen.
- The teacher page at 1280 (the new Split) and the admin teacher view below its fold: no screenshot; judged from code.
- The payment outcome panels, the Close dialog's failure states, Batch Payment results and the Ledger inspector: no screenshot; from code and C1-FIN's recipe.
- 640-1024 px with the sidebar (the five group strips and Payroll's rows / table switch at `xl`).
- Whether Recorded's 96% is the rate the owner wants: both definitions are defensible; the finding is that two unlabelled ones appear on the reconciliation path.
- fin-payroll-1280 (breadcrumb "Home", user "Preview") is an older fixture than fin-payroll-months; its 16.310.000 projected is not comparable with the Summary's 12.000.000 and is not reported as a disagreement.

## What it would take to reach 90 (no category under 4)

- **Overview (72):** Majors 2, 6, 7, 9 and Minors 1-4. Functional, Navigation and Responsive to 4; Consistency to 4 with one month-control position and one name per figure.
- **Payments and Recorded (71):** Majors 1 and 5; Recorded's shell to `Surface` / `Section` with the checks as a section, not a card in a card.
- **Admin payroll (74):** Majors 3, 4, 10 and Minors 5-8; then render a closed month with a paid total and a 1024 px check.
- **Teacher page (80):** month in the address, the 1280 Split rendered and checked, the shell button off the figures, Export CSV below the statement on phones.
- **Reports and Checks (74):** Major 8, the month carried from Finance (`?month=` on Reports), Minor 12.
