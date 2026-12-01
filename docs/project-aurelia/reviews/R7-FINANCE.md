# R7-FINANCE: independent review of finance, payroll and reports after corrective round C3 and the A35 / A38 fixes

Reviewer: independent; built nothing here; read-only. Worktree `aurelia-cont` at HEAD `fefafc49` (main, deployed). C3-FIN is merge `096cc759` (base `9a75093c`); after it `73c01218` (A38, teacher payroll totals), `0f12befd` (A35, smart-family-payment retry key) and `a8c665bc` (A35, both family dialogs). No finance file changed after `a8c665bc` (`git diff --stat a8c665bc HEAD` on the dialogs, the guard, the function, FinanceSummary, the hook, the tabs, the copy and PageHeader is empty). Read: the C3-FIN diff for FinanceSummary, useFinanceOverview, copy/finance, MonthMoneyTiles, RecordedPaymentManager, CloseMonthDialog, PayrollTab, PayrollMonthLock, copy/payrollReports, TeacherPayrollCalendar, ExecutiveReport, PaymentChecksPanel; the whole of SmartFamilyPaymentModal, BatchFamilyPaymentModal and familyPaymentGuard as they stand at HEAD; the A35 function diff and the `record_family_payment` migration it leans on (`20261121130000`, lines 150-240); the A38 diff; FinanceTab, PageHeader, ClassroomToolsLauncher (`4fdaded2`), `_lib/rate-limit.ts`; the builder's account `status/C3-FIN.md`, checked against code and images. Screenshots: every file in `r7/finance/` (31) and their `r6/finance/` twins. I ran nothing (brief: no test runner). Motion judged from code, not seen.

**About the r7 images (read this before the scores).** The re-renders taken on 1 Dec 2026 07:08-07:22 asked for `month=2026-10` but show **December 2026**: the preview fixture's months are relative to today, so on 1 Dec its earliest money month became November, and `FinanceTab.tsx:38-43` (correctly) drops an address month before the earliest one. So `fin-summary-oct-{1280,390}`, `fin-recorded-oct-{1280,390}`, **`fin-closed-1280`** (December, live, no Closed badge), `fin-snapfail-1280`, `fin-bulk-1280`, `w-fin-summary-oct-*` and `zoom200-fin-summary-oct-1280` are December, and `fin-summary-nov-1280` is November, open. **No r7 image shows a closed tuition month**, so C3's main change (R6 Major 1) is judged from code only, as are both family dialogs (`c3-batch-noanswer-1280` and `c3-close-lost-1280` show the Summary before any click). Five r7 files are byte-identical to r6 (md5): fin-checks-1280, fin-checks-cannot-run-1280, fin-payroll-1280, fin-payroll-months-1280, fin-payroll-unknown-1280. The c3-* files (30 Nov 22:2x) are taken before the date rolled and are valid.

## 1. Verdict

| Interface | R6 | R7 | Bar | Verdict |
|---|---|---|---|---|
| Finance overview and tuition lists | 76 | **73** | 90 | NEEDS REFINEMENT |
| Payment dialogs and recorded payments | 76 | **77** | 90 | NEEDS REFINEMENT |
| Admin payroll and the month lock | 79 | **79** | 90 | NEEDS REFINEMENT |
| The teacher's own payroll page | 78 | **80** | 90 | NEEDS REFINEMENT |
| Reports and Checks | 77 | **80** | 90 | NEEDS REFINEMENT |

- Finance overview and tuition lists: 73/100 - NEEDS REFINEMENT
- Payment dialogs and recorded payments: 77/100 - NEEDS REFINEMENT
- Admin payroll and the month lock: 79/100 - NEEDS REFINEMENT
- The teacher's own payroll page: 80/100 - NEEDS REFINEMENT
- Reports and Checks: 80/100 - NEEDS REFINEMENT

Money result first: C3 and A35 moved no price, sum, compare-and-set, close rule or booking write; the one write-path change is deliberate and good (smart-family-payment now records the screen's key as the payment id, so a resend is answered with the first answer and writes nothing; checked against `record_family_payment`'s `EXISTS` + `unique_violation` -> FP409 at `20261121130000:169-201`, which also makes two crossing sends safe). Both R6 Majors are fixed **in code**; neither is in an image. The overview drops three points because C3's rename of the header primary to "Record a family payment" broke the page title letter by letter at 1024 px. What still keeps the payment interface under 90 is not the lost-answer rule any more (it is now the best part of finance) but the **reads in front of it**: both family dialogs show a balance they failed to read as "Settled" / "No debt", and a payment in flight leaves no hold if the tab is lost before the answer comes back.

## 2. Scoring

### 2.1 Finance overview and tuition lists: 73 (R6 76)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | `w-fin-summary-oct-1024.png`: the H1 reads "Tuitio / n & / Mone / y" with the description in a ~115 px column beside a 630 px button row (new Major 1). At 1280 the description now ends on the orphan "time." (`fin-summary-oct-1280.png`, r6 was one line). Otherwise unchanged: hairline StatRows, one serif title; Bulk's "Load & Preview (7)" is now outline (`fin-bulk-1280.png`). |
| Information hierarchy | 15 | 4 | In code: a closed month opens with "Changed since the close on D MMM YYYY" listing each moved figure as closed / now / delta above the figures (`FinanceSummary.tsx:235-253, 350`), each figure carries its other value (`otherValue`, `:165-173`). `c3-closed-lacks-pricedfail-1280.png`: the "not known" panel leads, the unpriced child is named. |
| Animation (from code) | 15 | 4 | Nothing moves a figure; tabs per group; Calm still gets the full underline spring (`UnderlineTabs.tsx:51`, unchanged). |
| Functional completeness | 15 | 4 | R6 Major 1 fixed in code; "Closing not known" replaces a false "Closed" (`useFinanceOverview.ts:264-278`); Net and Teacher Salary say their sources. Residuals: the panel's sentence overclaims for Outstanding (Minor 1), the header still says "Re-close" for a month whose closing is not known (Minor 2). |
| Navigation | 10 | 4 | Month and view in the address; Recorded links back to "Summary for <Month>" (`RecordedPaymentManager.tsx:475-481`). Billed / Bulk still opens a screen with no figure (`fin-bulk-1280.png`). |
| Responsive | 8 | 3 | 1024: the title break. 768: the classroom-tools button sits on Total Collected's definition (`w-fin-summary-oct-768.png`, bottom right). 200 % zoom: the first screen holds the header, three buttons and two tab strips, no figure (`zoom200-fin-summary-oct-1280.png`). 390 is good (`fin-summary-oct-390.png`: Outstanding in the first screen, no floating button). |
| Accessibility | 7 | 4 | The Drift tooltip on a non-focusable badge is gone: badges are words ("Closed on 1 Nov 2026", "Changed since the close") and the difference is text in a `role="status"` panel. |
| Performance | 5 | 4 | No new request (Recorded reuses the cached `useMonthSnapshots`; the Close dialog reads the Summary's cache). |
| Consistency | 5 | 3 | "Record a family payment" now one name; but "Close Dec 2026" beside "December 2026", "Batch Payment" opens "Batch Family Payment", `Tuition.tsx:143` still "Smart Family Payment"; the month control still sits in three places. |

### 2.2 Payment dialogs and recorded payments: 77 (R6 76)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | `fin-recorded-oct-1280.png`: no "$" icon, tiles as StatRows with period and base. Still a shadcn Card shell; Batch results four Cards; the single dialog's labels in Title Case ("Select Family", "Sibling Balances (Sorted by Debt)", "Total Family Debt (post-discount):") and "waterfall allocation" (`SmartFamilyPaymentModal.tsx:473, 480, 516, 587`). |
| Information hierarchy | 15 | 4 | Recorded in a month with a closing copy: one line above the tiles and every period "<Month>, today" (`MonthMoneyTiles.tsx:37-38`). In the held state the same message is said four times (Minor 3). |
| Animation (from code) | 15 | 4 | Seal only after the server's yes, including after a Retry that found the payment already in (`SmartFamilyPaymentModal.tsx:360-377, 413-416`); spinners `motion-safe`. |
| Functional completeness | 15 | 3 | The guard (both dialogs, one module, one error reading) and the A35 key with Retry are right and well reasoned. But a failed balance read is shown as "Settled" / "No debt" / "✓" and fills Settle All with a smaller debt (Major 2), and a payment in flight when the tab is lost leaves no hold (Major 3). Batch over ten families is refused by the function's rate limit (Minor 4). |
| Navigation | 10 | 4 | Every hold carries "Check Recorded payments for <Month>", which opens that month; Recorded links to the Summary for the month. |
| Responsive | 8 | 4 | `fin-recorded-oct-390.png`: Total recorded in the first screen. Dialogs not rendered at 390 (from code: `whitespace-normal` on the long button labels). |
| Accessibility | 7 | 4 | Outcome words beside icons, `role="alert"` on outcomes, `aria-describedby` for why Record is off. Three live regions fire at once in the held state (`:733-773`). |
| Performance | 5 | 4 | One lookup per Retry; no new reads. |
| Consistency | 5 | 4 | R6's "two dialogs, one function, two rules" is resolved: `readFamilyPaymentError`, `holdsAfter`, the words and the key are shared (`familyPaymentGuard.ts`). |

### 2.3 Admin payroll and the month lock: 79 (R6 79)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | `c3-payroll-months-oct-1280.png`: calm lock panel, one warn panel with the moved line and "Carry into Nov 2026". Frame inset unchanged (title at x 288 / y 190 vs Finance 256 / 142); the header meta is a ~440 px column of five lines (`c3-payroll-months-apr-1280.png`). |
| Information hierarchy | 15 | 4 | Closed month on a phone now ends on "Paid at the close" under the ink rule at h2 (`PayrollTab.tsx:770-780`, code; no closed-month 390 image). |
| Animation (from code) | 15 | 4 | Nothing animates. |
| Functional completeness | 15 | 4 | Booking, Close, Reopen and Carry only for this month and the five before it (`PayrollTab.tsx:100-108`, `PayrollMonthLock.tsx:270-344, 419`), visible in `c3-payroll-months-apr-1280.png`; lines-failed panel worded for what failed (`fin-payroll-linesfailed-1280.png`). |
| Navigation | 10 | 4 | Any month from the address; "Lessons behind this line" still drops the month (R6 m8). |
| Responsive | 8 | 4 | `fin-payroll-months-390.png`: 44 px controls, lock panel then totals. |
| Accessibility | 7 | 4 | `role="note"` on the read-only sentence, `role="status"` period. |
| Performance | 5 | 4 | Unchanged reads. |
| Consistency | 5 | 3 | Frame inset differs from Finance and Reports; "Carry into Nov 2026" under "paid in November 2026"; the read-only sentence twice on one screen (header and panel, `c3-payroll-months-apr-1280.png`). |

### 2.4 The teacher's own payroll page: 80 (R6 78)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | `fin-teacher-payroll-390.png` reads as a payslip; Amount Earned under the ink rule. |
| Information hierarchy | 15 | 4 | Open / closed sentence first; Export CSV is still a full-width button above the statement. |
| Animation (from code) | 15 | 4 | Calendar: full motion slides 16 px with no fade, Calm and off do not move (`TeacherPayrollCalendar.tsx:109-113`). R6 Minor 7 fixed. |
| Functional completeness | 15 | 4 | A38: a total calculate-payroll did not send is "Figure unavailable" on the page, the CSV, the admin's view, the TA drawer and the teacher home (`teacherPayrollView.ts:233-327`, `TeacherPayroll.tsx:43-45, 416, 425-428`). |
| Navigation | 10 | 4 | `?month=` kept; arrows 44 px. |
| Responsive | 8 | 4 | The shell button no longer sits on the payslip's amounts at 390 (`fin-teacher-payroll-390.png`; `ClassroomToolsLauncher.tsx:211-219`). |
| Accessibility | 7 | 4 | Labelled arrows, sr-only "withheld" words. |
| Performance | 5 | 4 | Unchanged. |
| Consistency | 5 | 4 | Held badges still filled `variant="default"` (`TeacherPayroll.tsx:507, 529`, `TeacherPayrollCalendar.tsx:171, 235`). |

### 2.5 Reports and Checks: 80 (R6 77)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | `c3-admin-reports-oct-1280.png`: numbered cards, one filled button, counts in words. A "0 notes" chip still drawn beside "2 must fix · 3 to check". |
| Information hierarchy | 15 | 4 | "These checks cover October 2026 only. Reports > Checks is the separate list…" (`PaymentChecksPanel.tsx:75-79`). |
| Animation (from code) | 15 | 4 | Spinners only. |
| Functional completeness | 15 | 4 | Unchanged rules; could-not-run is warn. |
| Navigation | 10 | 4 | `?month=` read and written (`ExecutiveReport.tsx:96-111`); `c3-admin-reports-oct-1280.png` opens October. Still nothing in Finance links to Reports for the month. |
| Responsive | 8 | 4 | `fin-checks-390.png`: names whole, cards full width. At 1280 the shell button still covers "2.100.000 ₫" and "no bill" (`fin-checks-1280.png`, Minor 5). |
| Accessibility | 7 | 4 | Headline `role="status"`, `<ol>`. |
| Performance | 5 | 4 | No new query. |
| Consistency | 5 | 4 | Counts in words and the sentence relating the two lists; "bills for November and October" still without years (`fin-checks-390.png`; `useCheckProblems.ts:196`). |

## 3. R6 findings: state in R7

| R6 finding | State | Evidence |
|---|---|---|
| Major 1: closed month, Summary and Recorded disagree with no sentence | **Fixed in code, not rendered.** Residual: one sentence overclaims (new Minor 1) | `FinanceSummary.tsx:148-183, 235-253, 350, 425-462`; `copy/finance.ts` `SINCE_CLOSE`, `outstandingSnapshot`, `collectedSnapshot`, `expectedSnapshot`, `RECORDED_TILE.closedLine / todayPeriod`; `RecordedPaymentManager.tsx:93-100, 473-505`. `fin-closed-1280.png` (r7) shows December live, so none of it is seen. Drift needs > 1 ₫ (`useFinanceOverview.ts:201, 288-293`) and is withheld while a child is unpriced (correct). |
| Major 2: Single Family invites a second payment after a lost answer | **Fixed in code, not rendered**, and improved past the ask by A35 | `familyPaymentGuard.ts` (one hold store, `readFamilyPaymentError`, `KNOWN_REFUSALS`); Single: `:287, 303, 343-353, 781-790`; Batch: `:399-427, 525-528, 962`; Retry: `:386-436` / `:447-506`; function: `0f12befd`. New, adjacent: Majors 2 and 3 below. |
| Minor 1: "Closed, all 6 snapshotted" with 7 billed | **Fixed** | `c3-closed-lacks-pricedfail-1280.png`: "Closing not known", panel, live figures; `useFinanceOverview.ts:268-278`. Header still "Re-close" (new Minor 2). |
| Minor 2: lines failed vs Paid at the close | **Fixed** | `fin-payroll-linesfailed-1280.png`: "Each person's line from the close could not be read here … Paid at the close, below, is Payroll's own answer" |
| Minor 3: Net "from the snapshot"; salary source | **Fixed in code** | `FinanceSummary.tsx:129-139, 606-613`; `FIGURE.netClosed`, `salaryLocked/Open` |
| Minor 4: old Recorded tiles after a failed Re-check | **Fixed in code** (no fixture) | `RecordedPaymentManager.tsx:487-501` |
| Minor 5: close with no answer = "not closed"; unanswered students | **Fixed in code**; `c3-close-lost-1280.png` shows only the page before the click | `CloseMonthDialog.tsx:137-172, 187-204, 215-222, 400-424` |
| Minor 6: two names for one thing | **Partly**: one name for the family payment; "Close Dec 2026", "Batch Payment" / "Batch Family Payment", `Tuition.tsx:143` "Smart Family Payment" remain | `fin-summary-oct-1280.png`; `BatchFamilyPaymentModal.tsx:543` |
| Minor 7: calendar fades day amounts | **Fixed** | `TeacherPayrollCalendar.tsx:109-113` |
| Minor 8: payroll leftovers | **Partly**: phone totals end on Paid at the close, skeleton order fixed; frame inset, header meta column, red panel under a warn badge, month on "Lessons behind this line" open | `c3-payroll-months-apr-1280.png`; `PayrollTab.tsx:770-800` |
| Minor 9: shell button over money | **Partly** (fourth round): fixed below md only | `fin-teacher-payroll-390.png` clear; `fin-checks-1280.png` and `w-fin-summary-oct-768.png` still covered; `ClassroomToolsLauncher.tsx:211-219` ("From md it is always in place") |
| Minor 10: Reports | **Partly**: `?month=`, counts in words, the relating sentence; no years in "November and October"; not carried from Finance | `c3-admin-reports-oct-1280.png`, `fin-checks-390.png` |
| Minor 11: code leftovers | **Partly**: dead `Tile` removed, Bulk outline, "$" gone; `recordPayment.ts:163-164` "for 2026-11", "It WAS recorded"; `tuitionStatus.tsx:37-45` raw `green-*` / `amber-*` / `dark:` | files named |
| (R6 truth hole) teacher-view 0 for a missing total | **Fixed** (A38) | `73c01218`; KNOWN_ISSUES A38 row still says "Open" (Minor 9) |

The builder's account (`status/C3-FIN.md`) matches the code where I checked it (the line-by-line "near a money figure" table holds: no `value=` changed in FinanceSummary or MonthMoneyTiles). Two claims are now out of date: "the suite proves both family dialogs send the same seven fields and no retry key" (A35 added the key), and the recipe's step 1 can no longer be rendered as written after 1 Nov + 1 month (see the note on the images).

## 4. New findings, most severe first

No Blocker: no price, sum, compare-and-set, close rule or booking moved; the function's key is the payment id, refused twice by the database (`20261121130000:169-171, 195-201`), and every key path that cannot prove "recorded once" keeps the hold.

**[Major] 1. The Finance page title breaks letter by letter at 1024 px, and the description gains an orphan at 1280 (regression from C3's label rename).**
- Evidence: `w-fin-summary-oct-1024.png`: "Tuitio / n & / Mone / y", description "Bills, payments, / costs and / closing, one / month at a time." in a ~115 px column beside "Record a family payment · Batch Payment · Close Dec 2026". `fin-summary-oct-1280.png` (r7): description ends on "time." alone (r6: one line). Cause: `PageHeader.tsx:117` goes row at `lg` with the actions `lg:shrink-0` (`:146`), the title column is `min-w-0` with `break-words` (`shared.ts:63` NAME), and C3 lengthened the primary from "Single Family" to "Record a family payment" (`copy/finance.ts` `FINANCE_ACTIONS.single`), so at 1024 with the sidebar (736 px content) the title gets what the three buttons leave.
- Why it matters: 1024 is a small laptop or an iPad in landscape, the widths a finance admin at the front desk uses; the H1 of the money page broken into fragments reads as a broken app, on the screen the admin must trust.
- Fix: `FinanceTab.tsx:167` pass `actionsPlacement="below"` (the prop exists for exactly this, used by `ProfileHeader.tsx:318` and `ClassDetail.tsx:188`), or make PageHeader's "beside" layout start at `xl` and give the title column `min-w-[16rem]`. Check 1024, 1280 and 1440 after.
- Files: `src/components/admin/tabs/FinanceTab.tsx` (or `src/components/aurelia/PageHeader.tsx`, shared: lead).

**[Major] 2. Both family payment dialogs show a balance they failed to read as settled: "Settled", "No debt", "✓", a smaller family debt, and a smaller Settle All.**
- Evidence: `SmartFamilyPaymentModal.tsx:211-229` and `BatchFamilyPaymentModal.tsx:262-269` read `data?.carry?.carryOutDebt ?? 0`; `supabase.functions.invoke` resolves `{ data: null, error }` on a 4xx/5xx instead of throwing, so the `catch` (`:230-242`, `:270-272`) never runs and a failed read becomes debt 0. On screen: Single draws the leaf "Settled" badge (`:543-545`), leaves the child out of "Total Family Debt" (`:586-589`) and Settle All fills the smaller total (`:459-461`); Batch draws "No debt" (`:704-706`) and "✓" per child (`:713`), hides the amount field when the total is 0 (`:740`) and skips the family silently (`:352-355`). calculate-tuition allows 30 calls a minute per IP (`calculate-tuition/index.ts:92`), and Batch fires one call per child for every selected family at once (`Promise.all`, `:237-292`), so a batch of a dozen two- or three-child families can reach the limit by itself. The family list's own read error is ignored too: "No families with multiple active students found" (`Smart:493-497`), "Families with 2+ students (0)" (`Batch:572`). Pre-existing, not raised by R6; it is on exactly the flow this round rebuilt.
- Why it matters: the house rule is that a failed read never looks like 0. Here it looks like a paid child. The admin tells a parent "your younger one is settled", or records the smaller Settle All figure as the family's full payment, or a family who owes is dropped from a batch with no word. The server re-reads balances itself, so no money is misplaced, but what the admin says and collects is wrong.
- Fix: check `error` on every `invoke` and mark the child `debt: null, readFailed: true`. Single: the child's badge reads "Balance not read" (warn) with a "Read again" button; Total Family Debt and Settle All are withheld ("Unavailable: N child's balance could not be read") while any child is unread; Record stays available (the function decides the split) but the preview says it is incomplete. Batch: a family with an unread child shows "Balance not read for <child>" in warn, keeps its amount field, is never skipped silently, and the totals card says "N families not fully read". Read the balances with bounded concurrency (for example 4 at a time) so a batch does not trip the limit, and show the family list's read error with Retry instead of "none found".
- Files: `src/components/admin/SmartFamilyPaymentModal.tsx`, `src/components/admin/BatchFamilyPaymentModal.tsx`.

**[Major] 3. A payment in flight when the tab is lost leaves no hold: the hold is written only after an answer arrives.**
- Evidence: Single writes the hold in the `catch` (`SmartFamilyPaymentModal.tsx:351`); Batch after the whole loop (`BatchFamilyPaymentModal.tsx:422-427`). Nothing is written before the send, and there is no `beforeunload` guard (no match in `src/components/admin`). Batch runs families one after another, each call doing the RPC and then a calculate-tuition per sibling before it answers (`smart-family-payment/index.ts` after `recorded = answer`), and says only "Please don't close this dialog" (`:823`). A reload, Back, a crash, or a phone backgrounding the browser to open the banking app mid-run loses the results and sets no hold; the families already sent are recorded, and on return both dialogs let the admin send them again with new keys. The re-read debt pre-fills a smaller amount, which helps only when the admin uses the pre-fill rather than the amount on the bank slip.
- Why it matters: this is the remaining way to credit a family twice, and A35 has already built what closes it: the key is exactly what a returning screen needs to ask "was this recorded?".
- Fix: before each send, write the pending payment to sessionStorage (family id, month, key, amount, method, occurredAt; no memo, no names) under a second key in `familyPaymentGuard.ts` (`markInFlight` / `clearInFlight`), and hold the family and month at the same moment; clear both on a definite answer (recorded, or a known refusal). On open, either dialog finds in-flight entries and shows them as "No answer yet" with Retry (the existing lookup-then-resend path), so a lost tab resolves itself with the same key. Add a `beforeunload` prompt while `processing || loading || retrying`. Cases in `family-payment-guard.test.mjs`.
- Files: `src/lib/familyPaymentGuard.ts`, both dialogs, `scripts/pgtest/family-payment-guard.test.mjs`.

**[Minor] 1. "Changed since the close" says Recorded differs "by what is listed here", which is true for Collected only.** `copy/finance.ts` `SINCE_CLOSE.body`. In the builder's own recipe Outstanding is listed "700.000 ₫ as closed · 400.000 ₫ now (−300.000 ₫)" while Recorded's Still owed is 600.000 ₫ (it does not net credit). Say: "Recorded's Total recorded differs from the closing copy by the Collected line above; its Still owed adds bill balances without netting credit, so it does not match Outstanding."

**[Minor] 2. The header says "Re-close Oct 2026" for a month whose closing is "not known", and three "Read again" controls sit in one screen.** `c3-closed-lacks-pricedfail-1280.png`; `FinanceTab.tsx:103-104` labels by "a copy exists". Use "Close Oct 2026" with the dialog explaining, or the badge's words; keep one Read again (the header's). Also: the Close dialog learns "not known" only from the Summary's cache (`CloseMonthDialog.tsx:44-57`), so Close opened from Recorded before the Summary was read is offered; say "Read the Summary first" when the cache is empty for that month.

**[Minor] 3. The held state says one thing four times, and the safe action is the smallest control.** `SmartFamilyPaymentModal.tsx:733-790`: amber outcome panel ("No answer: it may have been recorded. Check Recorded payments before sending again."), hold panel ("An earlier payment … Retry sends the same payment with the same key…"), a separate warn line ("Record is off: …"), and the disabled primary "Record is off until Recorded is checked", which is no longer the only way out (Retry is). "Key" is system jargon to an admin. Fix: one panel (headline, one sentence, "Retry the 1.000.000 ₫ payment" as the footer's primary while it is retryable, the Recorded link second); drop the separate line (point `aria-describedby` at the panel); say "Retry sends the same payment again; the server records it at most once."

**[Minor] 4. A Batch over ten families is refused by the function's own limit.** `smart-family-payment/index.ts:166, 187` allow 10 calls a minute per IP and per user; Batch sends without pacing, so family 11 onward reads "Not recorded. Rate limit exceeded. Please try again later." (honest, nothing written), and a Retry's lookup spends a slot too. Pace the loop to the limit (read `Retry-After`), or keep the refused families selected with "Wait N seconds and record these again".

**[Minor] 5. The classroom-tools button still covers money from md up** (fourth round). `fin-checks-1280.png`: on "2.100.000 ₫" and "no bill"; `w-fin-summary-oct-768.png`: on Total Collected's definition. `4fdaded2` steps it aside on money pages below md only. Apply `moneyPage` at every width, or give `main` a bottom inset equal to the button. File: `src/components/classroom-tools/ClassroomToolsLauncher.tsx` (shell owner).

**[Minor] 6. Payroll read-only months.** `c3-payroll-months-apr-1280.png`: the read-only sentence appears in the header and again in the lock panel; an older month that is still Open can now be closed from nowhere, and the page does not say who closes it or that it stays open. One sentence, in the panel, with that answer.

**[Minor] 7. "Figure unavailable" is set as a money figure.** `TeacherProfilePayroll.tsx:173-174, 188-189` (`text-hec-figure`, `whitespace-nowrap`) and `TeacherPayroll.tsx:416, 428` (`text-hec-h1`, `whitespace-nowrap`): 18 characters of words at figure size will overflow a 375 px Surface (not rendered). Use the house `Unavailable` treatment at body size. Same commit touched `TAProfileDrawer.tsx:246`, which still prints earnings as "1620K": a money figure reformatted; use `formatVND`.

**[Minor] 8. Measure and zoom.** `w-fin-summary-oct-1920.png`: the figure definitions run ~165 characters a line (no `max-w-prose` on Stat hints). `zoom200-fin-summary-oct-1280.png`: at 640 CSS px the two tab strips and three buttons fill the first screen; use the phone select below `md`, not `sm`.

**[Minor] 9. Leftovers and stale docs.** "Close Dec 2026" (`FinanceTab.tsx:104`); "Batch Family Payment" title (`BatchFamilyPaymentModal.tsx:543`) under "Batch Payment"; "Smart Family Payment" (`Tuition.tsx:143`); the single dialog's "its 2026-11 bill" (`SmartFamilyPaymentModal.tsx:720`); "Carry into Nov 2026"; "0 notes" chip; "bills for November and October" (`useCheckProblems.ts:196`); `recordPayment.ts:163-164`; `tuitionStatus.tsx:37-45`; Held badges filled; Export CSV above the payslip on a phone; payroll frame inset and the danger ErrorState under a warn badge (R6 m5, m6); month on "Lessons behind this line" (m8). `KNOWN_ISSUES.md` A38 still "Open" though `73c01218` fixed it, and A35 still "Fixed on the branch".

## 5. What is genuinely good and must not be lost

- The retry key is done properly: the screen's key is the payment id; the function answers a recorded key with the stored first answer before re-reading balances, refuses the same key with other money fields, refuses a deleted key, looks the key up again after a failed RPC (so a lost commit is answered as recorded), and says `keyed` only when it truly keys. The screens send a payment again only after the function confirms it keys payments, and keep the hold otherwise. An older deploy is handled safely by design (it refuses the lookup as malformed).
- One module for the guard and for reading an answer (`familyPaymentGuard.ts`), pure, with the refusal list held to both source files by the suite.
- The closed-month story in words, with every number formatted from the hook's own figures and nothing added up in the page; "Closing not known" instead of a false "Closed".
- Payroll's read-only window, explained, with the reason (rows booked before `source_key`) in the copy.
- The money discipline held a fifth time: no `value=` changed near a figure, no figure animated, the calendar's last fade removed.

## 6. What I could not judge

- Any closed tuition month and both family dialogs in an image (see the note on the images); the A35 Retry in any state. Judged from code.
- Whether the A35 function is deployed (I made no remote call); the screens are safe either way.
- Dark mode: no dark image of any finance screen (fourth round).
- Motion: from code only.

## 7. What would raise each score to its bar (90, no category under 4)

All five now sit at or near 4 in every category, which is 80; 90 needs 5s where the weight is. Concretely:
- **Overview (73):** Major 1 (Craft and Responsive back to 4), Minor 1 and 2, one month-control position and one name per figure (Consistency 4). For 5s: render and check a closed month at 390 / 1024 / 1280 (Functional 5 once seen), Bulk showing the month's figure before Load (Navigation 5), a max measure on hints and a phone-style view picker below md (Responsive 5).
- **Payments (77):** Majors 2 and 3 (Functional 4, then 5 with the in-flight Retry rendered), Minor 3 (Hierarchy 5), Minor 4; Recorded on `Surface` / `Section` and the dialog labels in sentence case (Craft 5).
- **Admin payroll (79):** same frame as Finance, one read-only sentence, the header meta as a full-width line (Consistency 4, Craft 5), month on "Lessons behind this line", a rendered closed month at 390.
- **Teacher page (80):** Export CSV under the statement on a phone, outline Held badges, Minor 7 (then Hierarchy and Consistency 5).
- **Reports (80):** a link from Finance's Summary to Reports for the same month, years in the Checks scope line, no zero chips, the shell button off the money at 1280 (Minor 5).
