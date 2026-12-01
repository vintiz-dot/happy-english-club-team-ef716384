# R8-FINANCE: independent review of finance, payroll and reports after round C4 and the lead's in-flight record (04363938)

Reviewer: independent; built nothing here; read-only. Worktree `aurelia-cont` at HEAD `7fa2d612` (main; code `b1a6ee8e`, deployed abdbffd0). C4 is `git log --first-parent 60ace62e..b1a6ee8e`; the finance merge is `e0464b88` (`aurelia/c4-fin`, base `1bc496e1`), then the lead's `04363938` (in-flight record to localStorage) and `114c0384` (its suite), then `e2a7d72f` (launcher, Tuition). No payroll, teacher-payroll or Reports file changed in C4 (`git log 1bc496e1..b1a6ee8e` on PayrollTab, PayrollMonthLock, copy/payrollReports, TeacherPayroll, TeacherPayrollCalendar, TeacherProfilePayroll, TAProfileDrawer, useCheckProblems, recordPayment, ExecutiveReport is empty apart from the launcher and PaymentChecksPanel). Read in full: `familyPaymentGuard.ts`, `familyBalanceRead.ts`, `readFamilyBalances.ts`, `PendingFamilyPayments.tsx`, `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx` (100-1232), `smart-family-payment/index.ts` (130-529, v10); the C4 diffs of FinanceTab, FinanceSummary (140-470), CloseMonthDialog (`useClosingKnown`, panel order), PaymentChecksPanel, tuitionStatus, Tuition.tsx; `useAuth.tsx` sign-out; `preview/visual-ux/screens/c4fin.ts` (seeding); `_lib/rate-limit.ts`; `status/C4-FIN.md`, checked against code and images. Screenshots: all 18 files in `r8/finance/`, and `r7/finance/w-fin-summary-oct-1024.png` as the before. I ran nothing (brief). Motion judged from code, not seen.

**About the r8 images (read this before the scores).** `fin-family-pending-rec-1280.png`, `fin-family-pending-notrec-1280.png` and `fin-family-pending-old-1280.png` are byte-identical (md5 `a6591634…`) and show the dialog with **no pending panel at all**; `fin-family-own-row-1280.png` shows the family read with no hold, and `fin-batch-pending-1280.png` shows Batch's first step with no panel. Cause, from code: the preview seeds the in-flight record with `writeInFlight(window.sessionStorage, …)` (`preview/visual-ux/screens/c4fin.ts:91-97`), but since `04363938` both dialogs read it from `inFlightStorage()` = localStorage (`familyPaymentGuard.ts:66-73`, `PendingFamilyPayments.tsx:192`). So **no image shows the in-flight panel, Send again, Ask again or the own-row hold**: the remedy for R7 Major 3 is judged from code only (new Major 3). The closed October is rendered at last (390 / 768 / 1024 / 1280), and so are both read-failure states, both limit waits, Batch results and both family lists failing.

## 1. Verdict

| Interface | R6 | R7 | R8 | Bar | Verdict |
|---|---|---|---|---|---|
| Finance overview and tuition lists | 76 | 73 | **79** | 90 | NEEDS REFINEMENT |
| Payment dialogs and recorded payments | 76 | 77 | **73** | 90 | NEEDS REFINEMENT |
| Admin payroll and the month lock | 79 | 79 | **79** | 90 | NEEDS REFINEMENT |
| The teacher's own payroll page | 78 | 80 | **80** | 90 | NEEDS REFINEMENT |
| Reports and Checks | 77 | 80 | **80** | 90 | NEEDS REFINEMENT |

- Finance overview and tuition lists: 79/100 - NEEDS REFINEMENT
- Payment dialogs and recorded payments: 73/100 - NEEDS REFINEMENT
- Admin payroll and the month lock: 79/100 - NEEDS REFINEMENT
- The teacher's own payroll page: 80/100 - NEEDS REFINEMENT
- Reports and Checks: 80/100 - NEEDS REFINEMENT

Money result first: C4 moved no price, sum, compare-and-set, close rule or booking; the payload to smart-family-payment is the same seven fields and the key; calculate-tuition is called with the same body; the Close write is unchanged (it is only `disabled` more often). R7 Major 2 is fixed properly and is visible (`fin-family-readfail-1280/390`, `fin-batch-readfail-1280`, `fin-batch-results-1280`). R7 Major 1 is fixed (`fin-closed-oct-1024.png` against r7's "Tuitio / n & / Mone / y").

The lead's question, answered: keeping the in-flight record in localStorage is right **in principle** (a closed tab is exactly the case R7 Major 3 named, and the key is what makes a resend idempotent), and what is kept is small (family uuid, month, amount, method, receipt date, leftover flag, memo kind, sent-at, key; no name, no memo: `familyPaymentGuard.ts:464-476`). But as built it widens one double-payment path instead of closing it: an entry never expires, is not tied to who sent it, survives sign-out (`useAuth.tsx:113-135` clears nothing), and when the lookup says "not recorded" the panel offers **Send again** as the filled primary with "it cannot be recorded twice", which is true of the key and false of the money if the payment was entered another way since (new Major 1). Batch still loses what an interrupted run recorded, and an in-app Back leaves the run going unseen (new Major 2). The payment interface drops four points on those two, on the evidence gap (Major 3) and on a clipped money total that r8 renders for the first time (Major 4, pre-existing code).

## 2. Scoring

### 2.1 Finance overview and tuition lists: 79 (R7 73)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | `fin-closed-oct-1024.png` / `-1280.png`: the title is whole, the actions sit on their own row (`FinanceTab.tsx` `actionsPlacement="below"`), one filled primary. The since-close lines break a figure from its sign: "400.000 ₫ now (−300.000 / ₫)" at 1280, 1024 and 768 (Minor 1). At 768 "Re-close October 2026" sits alone on a second action row (`fin-closed-oct-768.png`). |
| Information hierarchy | 15 | 4 | Closed month: "Closed on 1 Nov 2026" and "Changed since the close" badges, each moved figure as "as closed · now (delta)", the body now separates Total recorded from Still owed. But at 1280 the first screen of a closed month with drift holds no figure: the six-line panel pushes "Owed and collected" below 900 px (`fin-closed-oct-1280.png`); the phone gets the figure first (`fin-closed-oct-390.png`). |
| Animation (from code) | 15 | 4 | Nothing moves a figure; tabs per group; Calm still gets the underline spring (unchanged). |
| Functional completeness | 15 | 4 | Closed month seen and right; header says Close, not Re-close, while closing is not known (`useClosingKnown`, `FinanceTab.tsx`); Close waits for the Summary's read (`fin-recorded-close-1280.png`). The Close dialog states the blocker last (Minor 2). |
| Navigation | 10 | 4 | Month and view in the address; Bulk still opens with no figure (not re-rendered). |
| Responsive | 8 | 4 | 1024 fixed; 390 good (`fin-closed-oct-390.png`: badges wrap, Outstanding "700.000 ₫ … 400.000 ₫ now" in the first screen). 768: two action rows and two tab rows, no figure in the first screen (`fin-closed-oct-768.png`). |
| Accessibility | 7 | 4 | Words for every badge, `role="status"` panel, the launcher no longer covers money (it peeks 14 px on money routes, `ClassroomToolsLauncher.tsx:296-301, 336`; seen at the edge in every r8 image). |
| Performance | 5 | 4 | No new request; `useClosingKnown` subscribes to the whole query cache but compares before setting state (`CloseMonthDialog.tsx:63-70`). |
| Consistency | 5 | 3 | "Close October 2026" and "Batch Payment" now match the page; but the admin Tuition page still opens this dialog from "Smart Family Payment" (`pages/Tuition.tsx:143`) and the month control still sits in three places. |

### 2.2 Payment dialogs and recorded payments: 73 (R7 77)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | Single dialog is clean now: sentence-case labels, "Owes 500.000 ₫" / "Balance not read" badges with icons (`fin-family-readfail-1280.png`). But Batch's result total is clipped: "1.300.000 ₫" loses its "₫" at 1280 (`fin-batch-results-1280.png`, fourth tile; Major 4); the "0 Not recorded" count is drawn in danger red; two month controls stack in both dialogs, in opposite order (Minor 6). |
| Information hierarchy | 15 | 4 | Read failures say why, name the child and offer Read again; Batch lists every family it will not send, with the reason (`fin-batch-results-1280.png`). In Configure that list is below the fold while the footer says only "Record 1.300.000 ₫" (`fin-batch-readfail-1280.png`, Minor 3). Held state is one panel with Retry as primary (code only). |
| Animation (from code) | 15 | 4 | Seal only after a server yes, Send again included (`PendingFamilyPayments.tsx:253-259`); spinners `motion-safe`. |
| Functional completeness | 15 | 3 | R7 Major 2 fixed (failed read never 0, bounded reads, waits on 429, families list failure with Try again: `fin-families-fail-1280.png`). R7 Major 3 only partly: Major 1 (lingering entries offer Send again) and Major 2 (interrupted Batch) leave ways to credit a family twice. |
| Navigation | 10 | 4 | Every hold and pending item links "Check Recorded payments for <Month>". |
| Responsive | 8 | 4 | `fin-family-readfail-390.png`: badges drop under the names, Read again full size, nothing cut. From code, the result tiles at 390 are two per row and clip the total the same way. |
| Accessibility | 7 | 4 | Read again and Send again carry the child / family in sr-only text; but the pending panel is one `role="status"` wrapping buttons, and the "Waiting N s" countdown ticks once a second inside a live region (Minor 7). |
| Performance | 5 | 4 | Three reads at a time with one shared pause (`familyBalanceRead.ts:85-160`); every dialog open looks up every lingering entry against the payment function's 10-a-minute limit. |
| Consistency | 5 | 4 | One guard module, one balance reader for both dialogs; system words remain ("the tuition function", "the payment service", "asked about with its own key"; Minor 5). |

### 2.3 Admin payroll and the month lock: 79 (R7 79)

No code change in C4 and no new image. Ratings as R7 (Craft 4, Hierarchy 4, Animation 4, Functional 4, Navigation 4, Responsive 4, Accessibility 4, Performance 4, Consistency 3); R7 Minor 6 (read-only sentence twice) and the m5 / m6 / m8 leftovers are open. The launcher change helps here too (payroll is a money route), not seen.

### 2.4 The teacher's own payroll page: 80 (R7 80)

No code change in C4 and no new image. R7 Minor 7 is open: "Figure unavailable" set at figure size with `whitespace-nowrap` (`TeacherProfilePayroll.tsx:172-174, 188-189`, `TeacherPayroll.tsx:416`) and the TA drawer's "1620K" (`admin/ta/TAProfileDrawer.tsx:246`). Held badges still filled `variant="default"` (`TeacherPayroll.tsx:507, 529`, `TeacherPayrollCalendar.tsx:171`).

### 2.5 Reports and Checks: 80 (R7 80)

Two fixes in code, neither rendered: the "0 notes" chip is gone (`PaymentChecksPanel.tsx`, only kinds found are drawn) and the launcher peeks on `tab=reports`. Still open: "bills for November and October" without years (`useCheckProblems.ts:202`), and nothing in Finance links to Reports for the same month. Ratings as R7.

## 3. R7 findings: state in R8

| R7 finding | State | Evidence |
|---|---|---|
| Major 1: title broke letter by letter at 1024 | **Fixed, rendered** | `r7/w-fin-summary-oct-1024.png` "Tuitio / n &" vs `r8/fin-closed-oct-1024.png` whole title, actions below. |
| Major 2: failed balance read shown as settled | **Fixed, rendered** | `readBalanceAnswer` (`familyBalanceRead.ts:48-69`): `{error}` or no finite `carry.carryOutDebt` is a failed read. Single: "Balance not read", why, the function's sentence, Read again, "Unavailable: one child's balance could not be read", Settle All off (`fin-family-readfail-1280.png`). Batch: unread child named, amount empty, family not sent and listed (`fin-batch-readfail-1280.png`, `fin-batch-results-1280.png`). Limit waits shown (`fin-family-limit-1280.png`, `fin-batch-limit-1280.png`). Family lists fail with Try again (`fin-families-fail-1280.png`). Residual on the server: Minor 8. |
| Major 3: payment in flight when the tab is lost leaves no hold | **Partly fixed, not rendered** | Written before the send (`SmartFamilyPaymentModal.tsx:413`, `BatchFamilyPaymentModal.tsx:527`), looked up by key on open, Send again with the same key, `beforeunload` while sending. Not seen in any image (note above). New problems: Majors 1 and 2 below. |
| Minor 1: since-close sentence overclaimed for Outstanding | **Fixed** | `copy/finance.ts:116-121`; rendered in `fin-closed-oct-1280.png`. It is now six lines long (Minor 1 below). |
| Minor 2: Re-close while not known; three Read again; Close before the Summary read | **Fixed** | Header label from `useClosingKnown`; one Read again; "Read the Summary for October 2026 first" (`fin-recorded-close-1280.png`), "Whether October 2026 is closed is not known" (`fin-closed-lacks-close-1280.png`). Order inside the dialog: Minor 2 below. |
| Minor 3: held state said four times | **Fixed in code, not rendered** | One panel `smart-family-held-reason`, Retry as the footer's primary (`SmartFamilyPaymentModal.tsx:919-971`). No r8 image of it. |
| Minor 4: Batch over ten families tripped the limit | **Fixed in code** | `sendWithPace` (`BatchFamilyPaymentModal.tsx:211-223`), also on Retry (`:623`). Only the read limit is rendered (`fin-batch-limit-1280.png`); the payment wait is not. |
| Minor 5: launcher over money from md | **Fixed in code**; at the edge in every r8 image | `ClassroomToolsLauncher.tsx:296-301, 336`. R7's own case (`fin-checks-1280`) not re-rendered. |
| Minor 6: payroll read-only sentence twice | **Not fixed** (not in C4) | `PayrollMonthLock.tsx`, `copy/payrollReports.ts` unchanged. |
| Minor 7: "Figure unavailable" at figure size; "1620K" | **Not fixed** | files above. |
| Minor 8: measure and zoom | **Fixed in code** | phone picker and action row below `md` (`FinanceTab.tsx`), `HINT_MEASURE`; zoom not re-rendered. |
| Minor 9: leftovers and stale docs | **Partly** | Fixed: "Close October 2026", dialog title "Batch Payment", "its November 2026 bill" (`SmartFamilyPaymentModal.tsx:882`), "0 notes" chip, `tuitionStatus.tsx` raw palette, KNOWN_ISSUES A35/A38 (`87a20827`). Open: `Tuition.tsx:143`, `useCheckProblems.ts:202`, `recordPayment.ts:163-164` ("for 2026-11", "It WAS recorded"), Held badges, Export CSV above the payslip, payroll frame / danger panel / month on "Lessons behind this line", "Carry into Nov 2026". |

The builder's account (`status/C4-FIN.md`) matches the code where I checked it (payload unchanged, reads bounded, every listed copy change present), with two exceptions that matter: it says the in-flight record is kept in "this tab's sessionStorage" (`:11`) and its **note for the money-gate session** says the same (`:73`); the lead moved it to localStorage afterwards (`04363938`), so the gatekeeper was told a different design from the one shipped. And `PREVIEW_SCREENS.md:39` still promises "every family payment state with no click", which the in-flight states no longer render.

## 4. New findings, most severe first

No Blocker: no price, sum, compare-and-set, close rule or booking moved, and every new path sends the same body with a key the database refuses twice (`record_family_payment` FP409; the function answers a recorded key before reading balances, `smart-family-payment/index.ts:269-277, 495-501`).

**[Major] 1. A payment left in flight lingers in localStorage with no expiry and no owner, and "Send again" is offered as the primary with "it cannot be recorded twice", even when the money has been entered another way since.**
- Evidence (code; not rendered, see Major 3): the store is localStorage (`familyPaymentGuard.ts:66-73`); an entry is dropped only on a definite answer, a settled lookup, or the Recorded link (`:530-540`), never by age; `isEntry` checks shape, not age (`:436-448`). On every open the hook reads every entry, whatever its age, and asks the function (`PendingFamilyPayments.tsx:189-222`). A lookup that answers `recorded: false` becomes "Not recorded. Send again sends the same payment with the same key: it cannot be recorded twice." with a filled "Send 1.000.000 ₫ again" (`familyPaymentGuard.ts:599-600`, `PendingFamilyPayments.tsx:363-374`). The lookup knows only this key (`index.ts:228-235`); it cannot know that the family's money was recorded since through the Tuition page's record-payment, by another admin on another PC, or by a new press after the Recorded link. Sign-out clears nothing (`useAuth.tsx:113-135`), entries carry no user id, and a Send again is recorded under whoever presses it (`p_actor: user.id`, `index.ts:476`). While an entry stands, Record is off for that family and month in every tab, and the panel calls it "sent before this page was left" even to an admin who never left a page. The Recorded link, meanwhile, forgets every key of the month in every tab (`SmartFamilyPaymentModal.tsx:365-369`, `BatchFamilyPaymentModal.tsx:184-187`), discarding the one idempotent way back for a payment another tab may still be sending.
- Why it matters: on the shared front-desk PC, Monday's lost press reappears on Thursday to whoever opens the dialog, as a reassuring primary button. If the parent's money was entered by hand in between (the obvious thing to do when the screen said "it may have been recorded"), one click credits the family twice, attributed to the wrong admin. With sessionStorage this window closed with the tab; with localStorage it is open forever.
- Fix, concretely: (1) keep localStorage, but add `userId` to each entry (from the session at `rememberInFlight`) and show and act only on the signed-in admin's own entries; drop them on sign-out. (2) Offer Send again directly only while the entry is young (for example under 15 minutes, well past any request timeout). An older entry shows "Sent on 30 Nov 2026 at 16:42 and not recorded under its own key. It may have been entered another way since." with the Recorded link as the action and Send again as a secondary button behind a one-line confirmation. (3) Before offering Send again at any age, read the family's children's payments for that month created after `sentAt` (one read through the caller's client) and show them under the item; when any exist, do not offer Send again as the primary. (4) Change the words to "This exact payment cannot be recorded twice; a payment entered another way since is not known here." (5) The Recorded link should lift the holds but keep a looked-up-and-unsettled entry's key. Cases in `family-payment-guard.test.mjs` for age, owner and sign-out; and send the change to the money-gate session.
- Files: `src/lib/familyPaymentGuard.ts`, `src/components/admin/PendingFamilyPayments.tsx`, both dialogs, `src/hooks/useAuth.tsx` (shared: lead).

**[Major] 2. Batch Payment still loses what an interrupted run recorded, and an in-app Back leaves the run going unseen: the families can be sent twice by the next run.**
- Evidence (code): each family's entry is written just before its send and dropped on its answer (`BatchFamilyPaymentModal.tsx:527-531`); nothing records the run itself. If the tab is lost after family 7 of 12, the reopened dialog lists at most the one in flight; the seven recorded leave no trace beyond a smaller re-read debt, which protects only an admin who uses the pre-fill rather than the bank-slip amounts (R7 Major 3's own words). The leave guard is `beforeunload` only (`PendingFamilyPayments.tsx:63-75`, `:487`): the browser's Back button, a mouse back button or a swipe changes the route without it (no `useBlocker` anywhere in `src`), FinanceTab unmounts the dialog (`FinanceTab.tsx:168-169`), and `processAllPayments`'s loop keeps sending with nothing on screen and its holds never written (state setters on an unmounted component). An admin who comes back and runs the batch again while that loop is still working (minutes with 10 payments a minute) sends the families it has not reached yet twice, with different keys.
- Why it matters: Batch is the flow used at month end for many families at once, exactly when a run takes minutes and the admin is tempted to step away; a double credit across several families is the costliest mistake this screen can make.
- Fix: before the loop, make every family's key and write the WHOLE run to the in-flight store as queued entries (same shape, plus `runId`), so a reopened dialog looks up every family of the left run and shows each as Recorded / Not sent yet (Send again with its key) / Not confirmed; a family with any entry stays out of a new run. Stop the loop when the dialog unmounts (an abort ref checked before each family), and block in-app navigation while `processing` (react-router `useBlocker`, or mount the dialogs above the routes). Cases in the suite.
- Files: `src/components/admin/BatchFamilyPaymentModal.tsx`, `src/lib/familyPaymentGuard.ts`, `src/components/admin/PendingFamilyPayments.tsx`.

**[Major] 3. The in-flight states were never rendered after the lead's change: the preview writes sessionStorage, the code reads localStorage, and three "different" captures are the same image.**
- Evidence: `fin-family-pending-rec-1280.png`, `-notrec-` and `-old-` share md5 `a6591634862d5cfd9b8ef6b624f716aa` and show no panel; `fin-family-own-row-1280.png` shows no hold; `fin-batch-pending-1280.png` shows no panel. `preview/visual-ux/screens/c4fin.ts:91-97` seeds `window.sessionStorage`; the hook reads `inFlightStorage()` (localStorage) since `04363938`. `PREVIEW_SCREENS.md:39` still lists `&pending=…` as working; `114c0384` updated only the regex source checks, which cannot see this.
- Why it matters: the panel is the safety net for a double payment, and nobody has seen it render with its real storage: its order beside the hold panel, which button is primary, what Batch shows at the top of Select. The owner would read the screenshot list as proof that it was checked.
- Fix: seed through `inFlightStorage()` in `c4fin.ts` (and clear the key on load when `&pending` is absent so a stale entry does not leak between captures), add a suite check that the preview seeds the same store the hook reads, re-capture pending recorded / notrecorded / unknown / deleted / old, own-row and Batch pending at 1280 and 390, and correct `PREVIEW_SCREENS.md` and `status/C4-FIN.md`.
- Files: `preview/visual-ux/screens/c4fin.ts`, `scripts/pgtest/family-payment-guard.test.mjs`, the two docs.

**[Major] 4. Batch's result total is clipped: "Recorded in all" cuts the money figure (pre-existing code, first rendered in r8).**
- Evidence: `fin-batch-results-1280.png`, fourth tile: "1.300.000 ₫" with the "₫" cut at the tile's right edge. `BatchFamilyPaymentModal.tsx:1079, 1098-1103`: four tiles in a `max-w-2xl` dialog (about 143 px each, about 95 px of content) holding `whitespace-nowrap text-hec-h1` money. A real month-end batch is eight digits ("12.400.000 ₫"), which would show as "12.400.0…"; at 390 the tiles are two a row and clip the same way.
- Why it matters: it is the line the admin reads to check the batch against the bank statement, and the house rule says a money figure is never truncated.
- Fix: put "Recorded in all" on its own full-width row (StatRow, label left, `Money` right at h3), or at least `text-hec-h3` with the tile spanning two columns; keep the three counts as small tiles. Draw a 0 count in ink, not red.
- File: `src/components/admin/BatchFamilyPaymentModal.tsx`.

**[Minor] 1. The since-close panel splits a figure and pushes every figure below the first screen at 1280.** `fin-closed-oct-1280/1024/768.png`: "(−300.000 / ₫)". `FinanceSummary.tsx:244-247` renders `SINCE_CLOSE.line` as one string with `break-words`; wrap each figure and delta in `Money` (`signed`) or `whitespace-nowrap` spans. Shorten the body to its first sentence plus a "Why Recorded differs" disclosure, so Outstanding is in the first 900 px as it is on the phone.

**[Minor] 2. The Close dialog says why it cannot close last.** `fin-closed-lacks-close-1280.png` and `fin-recorded-close-1280.png`: "Pressing 'Close October 2026' saves the copy for the 1 student counted above", the reason field and the Re-close checkbox all come before "Closing is unavailable…" / "Read the Summary first" (`CloseMonthDialog.tsx:340-342, 372, 401-424`). Put the blocking panel first, replace the "Pressing…" sentence while blocked, and disable the reason and Re-close fields with it.

**[Minor] 3. Batch footer: "Record 0 ₫" while balances are read, and no word that families are left out.** `fin-batch-limit-1280.png` (disabled "Record 0 ₫" during the read: a figure not yet known shown as 0); `fin-batch-readfail-1280.png` (footer "Record 1.300.000 ₫" while three of four selected families will not be sent, the list below the fold). Say "Record" with no figure until read, and "Record 1 family · 1.300.000 ₫ (3 not sent)" (`BatchFamilyPaymentModal.tsx:1213-1220`).

**[Minor] 4. "Already recorded" is held in this tab only.** After an `already` answer the entry is dropped (`settlesInFlight`) and the hold is sessionStorage (`familyPaymentGuard.ts:76-83, 547`), so another tab can record the same family and month again with a new key. Keep an `already` as a short-lived in-flight entry (state `already`) so every tab shows it.

**[Minor] 5. Words.** "The tuition function did not answer", "the tuition function answers 30 reads a minute", "the payment service takes 10 payments a minute", "asked about with its own key" (`copy/finance.ts:232-263`, `familyPaymentGuard.ts:593`) are system words at a front desk; Batch's processing step still says "kept in this tab" (`BatchFamilyPaymentModal.tsx:1059-1060`, now the browser); "Payments sent before this page was left" is shown for one still on its way in another tab; "The server did not confirm that it records this payment only once" is said when the lookup simply got no answer (`readPendingLookup`); Batch's "Check Recorded payments from its row" (`:1039-1046`) points at a row that has no link when the hold is a pending entry.

**[Minor] 6. Two month controls, stacked, in opposite order.** `fin-family-readfail-1280.png`: "Tuition month" then "What month is this tuition payment for? *"; `fin-batch-pending-1280.png`: the confirmation first, then "Tuition month". The confirmation is a house rule (AGENTS.md "Payment month"), but one order in both dialogs, with the confirmation directly under the month it confirms. The Single skeleton draws three rows for a two-child family (`SmartFamilyPaymentModal.tsx:631`, `fin-family-limit-1280.png`).

**[Minor] 7. Live regions.** The pending panel is one `role="status"` section wrapping the list and its buttons (`PendingFamilyPayments.tsx:307-311`), so each state change re-reads the panel; the "Waiting N s" countdown ticks once a second inside a live region (`SmartFamilyPaymentModal.tsx:619-621`, `BatchFamilyPaymentModal.tsx:848-858`). Announce the start and end of a wait, not every second; make each item's state line the live region, not the section.

**[Minor] 8. The function that decides the split still reads a failed balance as absent and a missing figure as 0.** `smart-family-payment/index.ts:307-336`: a sibling whose calculate-tuition read errors is dropped (`return null`), and `carryOutDebt ?? 0` reads a missing figure as 0; with no leftover the payment is put on the other children. The screens now refuse that state, so the split recorded can differ from the preview the admin saw, with no word. Refuse with a fixed sentence ("The balance of N of the family's M children for YYYY-MM could not be read. Nothing was recorded.") and add it to `KNOWN_REFUSALS`. Pre-existing; redeploy needed.

**[Minor] 9. 768 px.** `fin-closed-oct-768.png`: two action rows (one lone button) and two tab rows before the Summary; no figure in the first screen. Use the phone action row and view picker below `lg`, or the "More" menu for Batch and Close below `lg`.

**[Minor] 10. Carried leftovers** (R7 Minors 6, 7, 9): listed in section 3.

## 5. What is genuinely good and must not be lost

- The balance reader: one pure rule (`readBalanceAnswer`) for both dialogs, a failed or figure-less answer is a failed read with its reason, reads bounded at three with one shared pause, and every wait is said on screen. The Batch "Not sent with this batch" list is exactly right: nothing is skipped in silence (`fin-batch-results-1280.png`).
- Writing the payment before the send, with its key, and asking the function about it by key before anything else is sent: the right design; Major 1 is about its lifetime and its words, not its idea.
- A closed month, finally rendered, says what changed in words, with both values beside each figure, and the phone puts the figure first (`fin-closed-oct-390.png`).
- The Close dialog refuses to close without the Summary's read, and says so.
- The money discipline held a sixth time: no figure animated, no `value=` changed near a figure, no price in the browser beyond the disclosed preview.

## 6. What I could not judge

- The in-flight panel, Send again, Ask again, the own-row hold and Batch's pending panel in any image (Major 3); the Single held state with Retry; the payment-limit wait in Batch's processing step. Judged from code.
- Whether the in-memory rate limiter (`_lib/rate-limit.ts`, per instance) ever refuses smart-family-payment's own calculate-tuition calls (Minor 8's likelihood).
- Dark mode: no dark image of any finance screen (fifth round).
- Payroll, the teacher's page and Reports: no C4 change and no new image; scores carried from R7.
- Motion: from code only.

## 7. What would raise each score to its bar (90, no category under 4)

- **Overview (79):** Tuition page's "Smart Family Payment" renamed and one month-control position (Consistency 4 → 83); Minors 1, 2 and 9 (Hierarchy and Responsive 5); a closed month with drift showing Outstanding in the first screen at 1280 and 1024; Bulk showing the month's figure before Load (Navigation 5).
- **Payments (73):** Majors 1-4 (Functional 4, Craft 4 → 81); then render every in-flight state at 1280 and 390, Minors 3, 5, 6 and 7 (Hierarchy, Accessibility and Consistency 5), and the server refusal in Minor 8 (Functional 5). Consider giving smart-family-payment the near-duplicate check record-payment already has (same family, month and amount within minutes asks "different payment?"), which is the only guard against two admins on two machines.
- **Admin payroll (79):** R7 section 7 unchanged: one read-only sentence, the Finance frame inset, month on "Lessons behind this line", a closed month rendered at 390.
- **Teacher page (80):** R7 Minor 7, outline Held badges, Export CSV under the statement on a phone.
- **Reports (80):** years in the Checks scope line, a link from Finance's Summary to Reports for the same month, and a re-render of Checks at 1280 to confirm the launcher fix.
