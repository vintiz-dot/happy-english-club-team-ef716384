# R11-FINANCE: independent review of finance, payroll and reports after round C7

Reviewer: independent; built nothing here; wrote none of the earlier reviews; read-only. Worktree `aurelia-cont` at HEAD `6108df03` (main; it contains the candidate `4677a6ca`). C7 is `git log --first-parent ecd01f44..4677a6ca`; the finance merge is `ec09310f` (`aurelia/c7-fin`, base `208b345d`, 15 commits `609423de..e77d7c6c`, 16 files). Other finance-adjacent commits in range: `314456b2` (C7 TCH: the teacher's payroll statement in sentence case, Lost income as a plain row), `4ba8817d` (integration: `copy/payrollReports.ts` says "Earned"), `2ab92a2c` (C7 FAM, family Tuition page, not reviewed here). No file under `supabase/functions/` changed between `ecd01f44` and HEAD.

Read in full: the whole C7-FIN diff (`familyPaymentGuard.ts`, `PendingFamilyPayments.tsx`, `BatchFamilyPaymentModal.tsx`, `SmartFamilyPaymentModal.tsx`, `CloseMonthDialog.tsx`, `PayrollMonthLock.tsx`, `copy/finance.ts`, the three discount files, `FamilyPaymentModal.tsx`, `school-month-stamps.test.mjs`, `c4fin.ts`, `c1finpayrep.ts`); `PendingFamilyPayments.tsx` 280-580 at HEAD (lookups, forget, Send again, holds); `BatchFamilyPaymentModal.tsx` 560-880 at HEAD (the run, Retry, the reason); `SmartFamilyPaymentModal.tsx` 395-485 and 523-565 and 1020-1060; `familyPaymentGuard.ts` 560-790 and 930-1145; `smart-family-payment/index.ts` 276-405; `teacherPayrollView.ts` 236-262 and 320-330; `TeacherPayroll.tsx` 295-470 and `314456b2`; `status/C7-FIN.md`; `KNOWN_ISSUES.md` A39 and A43. Grepped `src/` for every UTC day stamp. Screenshots: all 14 in `r11/finance/` (md5 checked: all 14 different), against `r10/finance/batch-config-notrec-1280.png` as the before. I ran nothing (brief). **Motion judged from code, not seen.**

## 1. Verdict

| Interface | R6 | R7 | R8 | R9 | R10 | R11 | Bar | Verdict |
|---|---|---|---|---|---|---|---|---|
| Finance overview and tuition lists | 76 | 73 | 79 | 79 | 79 | **79** | 90 | NEEDS REFINEMENT |
| Payment dialogs and recorded payments | 76 | 77 | 73 | 77 | 81 | **78** | 90 | NEEDS REFINEMENT |
| Admin payroll and the month lock | 79 | 79 | 79 | 79 | 79 | **79** | 90 | NEEDS REFINEMENT |
| The teacher's own payroll page | 78 | 80 | 80 | 80 | 80 | **80** | 90 | NEEDS REFINEMENT |
| Reports and Checks | 77 | 80 | 80 | 80 | 80 | **80** | 90 | NEEDS REFINEMENT |

- Finance overview and tuition lists: 79/100 - NEEDS REFINEMENT
- Payment dialogs and recorded payments: 78/100 - NEEDS REFINEMENT
- Admin payroll and the month lock: 79/100 - NEEDS REFINEMENT
- The teacher's own payroll page: 80/100 - NEEDS REFINEMENT
- Reports and Checks: 80/100 - NEEDS REFINEMENT

Money result first. C7 itself moved no price, sum, rpc, close rule, booking or payload field: both dialogs still send the same seven fields and the key, and the receipt date is still sent as the field shows it (`new Date(field).toISOString()`). Its writes are the pre-filled dates (now Hanoi's day, which is right) and browser storage (`KeptRunFamily.key`, `answerRunFamilyByKey`, `lastSentAt` before each paced resend). I checked each new path for a hold that could be lifted wrongly and found none: a run's family is marked "refused" (no hold) only after a fresh "not recorded" at the press, 10 minutes or more after the last send, and every paced resend now restarts those 10 minutes.

The score for the payment dialogs falls anyway, because this round's own capture shows a gap that R10 and C6 missed (Major 1). While a Batch run is still going in another tab, its families not reached yet read "Not sent: the run stopped before this family. Nothing was recorded for it.", and they do not hold Record. So the admin can record one of them by hand while the run is about to send it too. A second, older gap (Major 2): a payment forgotten in one tab can still be sent again from another tab's open dialog, because Send again and both Retries never check that the key is still kept. Both are pre-existing (C5/C6), both need two tabs of one browser, and both can record one family's payment twice. Neither is caused by C7, but neither may stay.

**smart-family-payment's wait answer (built in C6, live v11, A43): still safe to deploy.** Nothing in the function changed since R10. Its 429 is answered after the reads and before any audit row, split or `record_family_payment` (`index.ts:389-400`); the key is checked before the reads (`:290-298`) and not used by the wait, so the same key sent after the wait records once; a real read failure still wins (`:385-388`). C7's screens read that answer as R10 described: `readFamilyPaymentError` gives "refused" by status 429 (`familyPaymentGuard.ts:275`), the wait is amber (`isWaitAnswer`), a refusal forgets the in-flight entry and holds nothing (`settlesInFlight`), and a Batch family's run line becomes "refused" (`BatchFamilyPaymentModal.tsx:707`, no hold). New in C7, and an improvement: every resend after a wait records `lastSentAt` first (`BatchFamilyPaymentModal.tsx:284`, `PendingFamilyPayments.tsx:332`), so no tab offers "forget" while a resend may still be on its way. `monthsInWords` changes only what is shown; the reading uses the raw sentence. One interaction to know about: with the wait answer live, Batch runs pause more often and last longer, so the window for Major 1 grows. That is a reason to fix Major 1 soon. It is not a reason to keep the deploy back: the deploy writes nothing that v11 would not, and Major 1 exists on v11 today. After deploying: version 12, a POST without a token answers 401, and A43 is closed.

## 2. Scoring

### 2.1 Finance overview and tuition lists: 79 (R10 79)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | Close dialog (`close-copy-1280.png`): blocker first, figures in a sunken block, the blocked Re-close option now soft with no warning sign (`CloseMonthDialog.tsx:414-418`). "Total Collected" Title Case beside sentence case still stands. |
| Information hierarchy | 15 | 4 | Unchanged. New: "To be saved in the closing copy: 1" in bold while closing is unavailable (Minor 3). |
| Animation (from code) | 15 | 4 | No change; nothing moves a figure. Not seen. |
| Functional completeness | 15 | 4 | Close words fixed ("Left as they are unless you tick Re-close", "is not in the month's closing copy"); receipt date defaults to Hanoi's day. |
| Navigation | 10 | 4 | Unchanged. |
| Responsive | 8 | 4 | Not rendered at 390 or 768 this round. |
| Accessibility | 7 | 4 | The disabled Re-close label is now `text-hec-ink-soft` with `cursor-not-allowed` (R10 Minor 7 done). |
| Performance | 5 | 4 | No new request. |
| Consistency | 5 | 3 | The admin Tuition page still opens the dialog as "Smart Family Payment" (`pages/Tuition.tsx:170`, was :151). |

Weighted: 16 + 12 + 12 + 12 + 8 + 6.4 + 5.6 + 4 + 3 = 79.

### 2.2 Payment dialogs and recorded payments: 78 (R10 81)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | Fixed: the Batch reason sits right above Back and Record reads "Record is off" with no figure (`batch-config-notrec-1280.png` against `r10/finance/batch-config-notrec-1280.png`, where Record read "Record 3 families · 3.300.000 ₫ (1 not sent)" and gave no reason); a cut run's payment is listed once, with an up arrow and "listed with the payments above" (`leftrun-pending-1280.png`). Against: that image has two identical filled "Check Recorded payments for November 2026" buttons (payments panel and run panel), and `batch-config-going-1280.png` says "Record is off" three times (two reason lines plus the button) (Minor 4). The panel is still about six sentences before its actions. |
| Information hierarchy | 15 | 4 | R10 Minor 3 fixed and seen at 1280 in both places (`batch-config-notrec-1280.png`, `ownrow-notrec-1280.png`: the hold sentence straight under the Family select). Against: a live run's family lines contradict its own intro (Major 1). |
| Animation (from code) | 15 | 4 | No new motion: the up-arrow icon and the amount echo are static; spinners stay `motion-safe`; the Seal only after a server yes. Not seen. |
| Functional completeness | 15 | 3 | R10 Minors 1, 2, 4 (intro), 5, 7, 8 done in code. But two paths can record one family's payment twice in two tabs of one browser: a live run's not-yet-sent families hold nothing and are described as abandoned (Major 1); a forgotten key can still be sent from a stale tab (Major 2). A money screen with either cannot score 4 on completeness. |
| Navigation | 10 | 4 | Every item and run links "Check Recorded payments for <Month>"; unchanged. |
| Responsive | 8 | 4 | Two phone images, both head-first and unclipped (`single-young-notrec-390.png`, `batch-notrec-390.png`). Still not rendered at 390: Batch Configure, Batch results, the cut run, unknown, aged, legacy, other. |
| Accessibility | 7 | 5 | Held: first focus on the warning heading, `role="status"` per item, `aria-describedby` from the disabled Record to its reason, which is now outside the scroll area too (`BatchFamilyPaymentModal.tsx:1427-1434`, `:1462`); each amount echo is tied to its field (`aria-describedby`, `:1214`). |
| Performance | 5 | 4 | One more lookup per forget when a kept run awaits the key (one of the 10 calls a minute); negligible. |
| Consistency | 5 | 4 | One guard and one wording set for both dialogs; the run's words now reuse the panel's state. |

Weighted: 16 + 12 + 12 + 9 + 8 + 6.4 + 7 + 4 + 4 = 78.4.

### 2.3 Admin payroll and the month lock: 79 (R10 79)

"Carry into November 2026" is fixed in code (`PayrollMonthLock.tsx:440`, `MMMM YYYY`, label only; the reason it writes is unchanged); no image. The Finance frame inset, the month on "Lessons behind this line" and a closed month at 390 stay open, so Consistency stays 3. Craft 4, Hierarchy 4, Animation 4, Functional 4, Navigation 4, Responsive 4, Accessibility 4, Performance 4, Consistency 3.

### 2.4 The teacher's own payroll page: 80 (R10 80)

Now seen (`teacher-payroll-unavailable-1280.png`): Earned "Figure unavailable" quiet at body size, the labels in sentence case ("Lessons held", "Hours", "Earned", "Projected for the month", "Lost income"; `314456b2`), and Lost income a plain soft row, not a warn card. That is R10 Minor 6(b) and the case part of Minor 9. New on the same image: "Figure unavailable from 2 scheduled lessons", and Projected's "Figure unavailable" in full ink beside Earned's soft one (Minor 6). Still open: filled Held badges (`TeacherPayroll.tsx:527, 549`), Lost income's "0 h" fallback (`:458`), and no 390 image. All categories 4.

### 2.5 Reports and Checks: 80 (R10 80)

The receipt date now defaults to Hanoi's day, so Reports > Checks (`paymentChecks.ts`, grouping by `occurred_at` in Hanoi time) gets a payment typed after midnight in the right month: R10's link to Minor 1 is closed. The Checks scope line still names months without years (`useCheckProblems.ts:196, 202`); there is no link from the Summary to Reports for the same month and no image. All categories 4.

## 3. R10 findings: state in R11

| R10 finding | State | Evidence |
|---|---|---|
| Minor 1: receipt date pre-filled with the UTC day | **Fixed in code**, with one residual | Both dialogs `useRef(todayKey())`, moved on at open when untouched (`SmartFamilyPaymentModal.tsx:174, 227-232, 581`; `BatchFamilyPaymentModal.tsx:303, 353-358`); same in `FamilyPaymentModal`, `AssignDiscountModal`, `EditEnrollmentDiscountModal`, `StudentDiscountsTab` (Hanoi yesterday via `nowBangkok()`). `school-month-stamps` section 4 scans files by NAME and folder, so it misses enrolment start and end dates written in UTC through the money guard (Minor 5). Not rendered: no r11 image shows the Receipt date field's value. |
| Minor 2: a cut payment listed twice | **Fixed, rendered** | `leftrun-pending-1280.png`: Gia đình Phạm's 1.000.000 ₫ is listed once in the payments panel with the server's answer, and the run's line reads "Sent, and listed with the payments above: its answer is there." `answerRunFamilyByKey` writes "recorded" on a confirmed key, or "refused" only after a fresh "not recorded" at a forget 10+ minutes after the last send (`PendingFamilyPayments.tsx:309-314, 465-503`); a malformed key never drops a run (`runFamilyFields`). |
| Minor 3: why Record is off out of view at 1280 | **Fixed, rendered** | `batch-config-notrec-1280.png`: the reason above Back, Record "Record is off" (before: `r10/finance/batch-config-notrec-1280.png`, no reason, Record with a figure). `ownrow-notrec-1280.png`: the hold sentence under the Family select, in the first screen. Residual: three "Record is off" in `batch-config-going-1280.png` (Minor 4). |
| Minor 4: the kept run's words | **Partly**: intro fixed, family lines not | Intro by life (`FAMILY_PAYMENT_LEFT_RUN.intro`, `KeptRunLife`): `leftrun-pending-1280.png` uses the ended words, `leftrun-going-1280.png` the "another tab" words. But the family lines still use the words for a cut run while the run is going: `leftrun-going-1280.png` "Gia đình Trần … Not sent: the run stopped before this family. Nothing was recorded for it." and Phạm "the run was cut before its answer was seen". This is Major 1. |
| Minor 5: the 10-minute clock ignored 429 waits | **Fixed in code** | `sendWithPace(..., key)` touches before every attempt after a wait (`BatchFamilyPaymentModal.tsx:284`), used by first sends (`:674`) and Retry (`:796`); `paced(..., resend = true)` for Send again (`PendingFamilyPayments.tsx:332, 540`); lookups touch nothing. Not visible. |
| Minor 6: states not seen | **Partly** | Seen: the young "not recorded" with Send again and no forget at 1280 and 390 (`single-young-notrec-*.png`); the 15-minute case with the forget (`single-old-notrec-1280.png`); another admin's entry with "from 05:02" (`single-other-1280.png`); the teacher's Earned unavailable (`teacher-payroll-unavailable-1280.png`). **Not seen although captured for it:** `press-record-wait-1280.png` is the empty dialog (no family chosen, Record grey), not the amber wait; `batch-paylimit-1280.png` is Batch's Select step, not the hard rate limit's results. Not captured: Batch results at 390, unknown / aged / legacy / cut run / other at 390, the amount echo (rows below the fold in both Configure images). |
| Minor 7: system words; blocked Re-close lit | **Fixed**, partly rendered | Ownerless words in code (`FAMILY_PAYMENT_PENDING.ownerless`, no r11 legacy image); `monthsInWords` on every function sentence shown, never on the one read (`familyPaymentGuard.ts:249-251`; regex leaves full dates alone); Close words and the soft blocked option seen in `close-copy-1280.png`. |
| Minor 8: Batch amounts ungrouped | **Fixed in code, not rendered** | "= 1.000.000 ₫" under each field, from the same `amountIn` Record sends (`BatchFamilyPaymentModal.tsx:1232-1240`). Note `amountIn` is `parseInt`, so "1e6" echoes "= 1 ₫": the echo is truthful and shows the truncation, which is right. |
| Minor 9: carried items in others' files | **Partly** | Done: "Carry into November 2026" (`PayrollMonthLock.tsx:440`); teacher page sentence case (`314456b2`). Open: "Smart Family Payment" (`pages/Tuition.tsx:170`); Checks months without years (`useCheckProblems.ts:196, 202`); filled Held badges (`TeacherPayroll.tsx:527, 549`); "0 h" (`:458`). |
| R10 section 3: `&batchrun=going` pointed at no run list | **Fixed, rendered** | `batch-config-going-1280.png`: "listed under 'A Batch Payment run whose results were not seen'" and the run is there. |

The builder's account (`status/C7-FIN.md`) matches the code where I checked it (payload unchanged, every date default, the key on the run, the forget's fresh ask, paced resends touching, the reason's position, the echo, the words), with these exceptions: URL 6 and URL 14 are said to show the amber wait and the hard rate limit, and the images of them do not (R10 Minor 6 row above; Minor 8 below); URL 10's "under each amount '= 1.000.000 ₫'" is not in either Configure image; URL 5's Record label "Record is off: a payment for this family is listed above" is below the fold in `ownrow-notrec-1280.png`; "Same fix in every finance file that stamped 'today' in UTC" is true only of files the scan calls finance (Minor 5); and "Holds only grew or were made true" is true of C7's changes but not of the run's model as a whole (Major 1).

## 4. New findings, most severe first

No Blocker. Two Majors, both money and both older than C7. C7's own changes add no way to record twice.

**[Major] 1. While a Batch run is still going in another tab, its families not reached yet are described as abandoned and hold nothing, so one of them can be recorded by hand and then sent by the run as well.**
- Evidence: `leftrun-going-1280.png` (Record a family payment, a run "still going in another tab of this browser"): Gia đình Trần 1.300.000 ₫ reads "Not sent: the run stopped before this family. Nothing was recorded for it." and Phạm "Sent, and the run was cut before its answer was seen". Neither is true of a live run. `batch-config-going-1280.png` shows the same contradiction inside one tab: the top panel says Phạm is "on its way now", and the run's line says the run "was cut". Code: the family words are `FAMILY_PAYMENT_LEFT_RUN.state[f.state]` whatever the run's life (`PendingFamilyPayments.tsx:921`). `runFamilyHolds("queued") === false` (`familyPaymentGuard.ts:1137-1138`), and the guard suite asserts it (`family-payment-guard.test.mjs:939`). Record a family payment re-reads holds at the press with `familiesHeldByRuns` (`SmartFamilyPaymentModal.tsx:432-433`), so a queued family of a live run passes. A Batch run checks holds once, before its first family (`BatchFamilyPaymentModal.tsx:601-611`), and `runInOrder` sends each later family with no fresh check (`familyPaymentGuard.ts:851-863`; `BatchFamilyPaymentModal.tsx:647-674`). So: tab A runs Batch for ten families, paced by the function's limit and taking minutes; in tab B the admin opens Record a family payment, reads "the run stopped … Nothing was recorded" for Trần, and records Trần; tab A then reaches Trần and records it again under its own key. A second Batch run in tab B gets through the same way.
- Why it matters: Trần's family is charged twice in the books, and the screen invited it with a sentence the code knows may be false. Batch runs are exactly when an admin opens another tab, and the wait answer (A43, once deployed) makes runs longer.
- Fix: (a) while a kept run is live (`isLiveBatchRun`, or this tab's own `liveRunId`), every family without an answer holds Record, "queued" included: `runFamilyHolds(state, live)`, used by `familiesHeldByRuns`, `holdOf` and both dialogs' press-time re-reads. An ended run's queued family keeps holding nothing, because that is then true. (b) Family words by life: while live, queued reads "Not sent yet: the run will send it unless it is stopped." and sending reads "On its way now: its answer is added here."; the cut-run words only once the run has ended. (c) In Batch, before each family's send, re-read the in-flight store and the other kept runs for that family and month. If something was kept since this run began, skip the family and say so in the results ("Not sent: a payment for it was started elsewhere while this run went."). (d) Guard-suite cases: a live run's queued family holds and an ended run's does not (change line 939 deliberately); Batch skips a family kept mid-run; a preview `&leftrun=going` with Trần held. Files: `familyPaymentGuard.ts`, `PendingFamilyPayments.tsx`, `BatchFamilyPaymentModal.tsx`, `family-payment-guard.test.mjs`, `c4fin.ts`.

**[Major] 2. A payment forgotten in one tab can still be sent again from another tab's dialog: Send again and both Retries never check that its key is still kept.**
- Evidence: `forget` removes the entry from the shared store and lifts the hold (`PendingFamilyPayments.tsx:500-510`); after a fresh "not recorded", or "I have checked" on another admin's or an aged entry, the family can then be recorded with a new amount. But: the panel's Send again checks only its own `items`, ownership and age (`:514-537`); `touchInFlight` silently does nothing for a missing key (`familyPaymentGuard.ts:734-740`); the panel listens to storage events for the runs store only, never the in-flight store (`PendingFamilyPayments.tsx:408-410`); Record a family payment's Retry (`SmartFamilyPaymentModal.tsx:523-552`) and Batch's Retry (`BatchFamilyPaymentModal.tsx:763-797`, no age limit at all) resend `unclear` / `unclearSent` from memory. The server has never recorded that key, so the resend is recorded as a new payment. Two admins at one desk make this easy. Admin 1's Batch results stay open in tab A with "No answer: it may have been recorded" and Retry. Admin 2, in tab B, sees "Sent by another admin", checks Recorded, forgets the payment, and records it. Admin 1 comes back to tab A and presses Retry.
- Why it matters: the family is charged twice, from a button the stale tab still offers as the safe way on.
- Fix: before every resend (panel Send again, Single Retry, Batch Retry), re-read the store. If the payment was kept when it was sent (`rememberInFlight` returned an entry) and its key is no longer there, send nothing, drop it from the screen, and say "This payment was settled or forgotten in another tab, so it was not sent again. Check Recorded payments for <Month>." Add a `storage` listener for `FAMILY_PAYMENT_IN_FLIGHT_STORE` in the panel so a forgotten item leaves the stale tab on its own. A payment never kept (storage refused) keeps today's behaviour. Add guard-suite cases for each of the three resend paths. Files: `PendingFamilyPayments.tsx`, `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `family-payment-guard.test.mjs`.

**[Minor] 3. The Close dialog shows "To be saved in the closing copy: 1" in bold while closing is unavailable, and that 1 is the child that cannot be priced.**
- Evidence: `close-copy-1280.png`: the blocker says a billed child "could not be priced and is not in the month's closing copy", and the bold row below says 1 to be saved. `willActuallyWrite = allowSupersede ? totalTargets : newCloseCount` (`CloseMonthDialog.tsx:243`) counts that child; the sentence that explains the count is hidden while blocked (`:386`), but the row is not (`:383`).
- Why it matters: a bold figure promises a save the dialog will not make, next to the sentence that says it cannot.
- Fix: while `closeBlocked`, show the row soft as "To be saved: none until every child is priced" (or "—"), not bold; keep the count when unblocked.

**[Minor] 4. Two identical filled primaries in one view, and "Record is off" three times.**
- Evidence: `leftrun-pending-1280.png`: "Check Recorded payments for November 2026", filled, in the payments panel and again, filled, in the run panel below it. `quiet` is true only when a family is selected (`SmartFamilyPaymentModal.tsx:633`, `PendingFamilyPayments.tsx:881`), so with none chosen both are primary. `batch-config-going-1280.png`: two reason lines each begin "Record is off:", above a button that says "Record is off".
- Why it matters: two same-label primaries make the admin wonder whether they do different things; the triple "off" is noise right where the reason should be read.
- Fix: one filled link per month per dialog. The run's link is outline when the payments panel above already offers that month's link. Batch's reason is one block with one lead "Record is off:" and one line per cause.

**[Minor] 5. The UTC-day suite is scoped by file name, and misses enrolment dates that decide bills.**
- Evidence: `school-month-stamps.test.mjs` section 4 picks files by `FINANCE_NAME` / `FINANCE_DIRS`. Outside it: `EnrollmentManager.tsx:150` (`start_date: startDate || new Date().toISOString().split("T")[0]`), `:220` (end an enrolment, `end_date` the UTC day, through `money.run`), and `EnrollmentRequestsManager.tsx:164` (approve a request, `start_date` the UTC day, through `money.run`). Between 00:00 and 07:00 Hanoi these write yesterday. An enrolment that starts yesterday bills yesterday's lesson in that class (calculate-tuition bills a lesson with no mark), and on the 1st it puts the child into last month's roster (`monthRoster.ts`).
- Why it matters: this is the same bug class as R10 Minor 1, in the writes that decide who is billed. C7's "every finance file" claim stops at file names.
- Fix: those three to `todayKey()` (admin's files, routed by the lead), and widen section 4 to every file that writes a date through `money.run` or to `start_date` / `end_date` / `effective_*` / `occurred_at`. Simplest: scan all of `src/` with the allow-list, since the remaining hits (the Hanoi `+7h` helpers, export file names, report periods) can each carry a reason.

**[Minor] 6. The teacher's statement: "Figure unavailable from 2 scheduled lessons", and two styles for one missing figure.**
- Evidence: `teacher-payroll-unavailable-1280.png`, Projected for the month. The template puts the fallback where an amount goes (`TeacherPayroll.tsx:445`). Earned's unavailable is soft body text (`:433`); Projected's is full ink (`:448`). In an open month the projected total is the function's own `totalAmountProjected`, which was sent; it is withheld only because it is rebuilt as earned + still-to-come (`teacherPayrollView.ts:256, 327`).
- Why it matters: the sentence reads as broken, and the page treats the same missing figure two ways.
- Fix: "2 lessons still scheduled; their amount is unavailable"; both unavailable figures in the quiet style; in an open month with earned missing, show the function's projected total if it was sent (closed months keep today's rule). Plus the carried Held badges as outline and no "0 h".

**[Minor] 7. Words of the run that still overstate (beyond Major 1).** `batch-config-going-1280.png`: Nguyễn family "Recorded." is listed among the families "with a payment for November 2026 listed at the top … What can be done about each is said there". What can be done for Nguyễn is to check Recorded, and that is said in the run's intro, not per family. Fix: in `recordOffPending`, name families held by a run's recorded answer apart: "Nguyễn family was recorded by the run: check Recorded payments for November 2026."

**[Minor] 8. Two of the round's captures do not show their state; the money states still unseen.** `press-record-wait-1280.png` shows the empty Record dialog, not the amber "Not recorded yet". The step script in `c4fin.ts` (`pressFromAddress`) did not get as far as choosing the family. `batch-paylimit-1280.png` shows the Select step, not each family's amber result. Also not captured: the amount echo (scroll down in Configure), Batch results at 390, the cut run / unknown / aged / legacy / other at 390, the Close dialog and the teacher page at 390, and any dark-mode finance screen (eighth round). Fix: wait for `#smart-family-family` to hold "Nguyễn family" and for the Record button's label before pressing; capture Batch results only after `[data-step="results"]`; scroll the Configure list to the first row for the echo. Also the fixture's own inconsistency: `leftrun-pending-1280.png` has a run "Started at 04:40" whose Phạm payment was "sent at 04:55" (`c4fin.ts`: run 20 minutes ago, `&ago` default 5). That is the fixture's fault, not the page's, but set `&ago=19` with `&leftrun` so the picture is one a real run can make.

**[Minor] 9. Carried, other portals' files (unchanged).** `pages/Tuition.tsx:170` "Smart Family Payment"; `useCheckProblems.ts:196, 202` months without years; filled Held badges; Lost income "0 h"; "Total Collected" Title Case. The lead routes them.

## 5. What is genuinely good and must not be lost

- The reason Record is off now sits beside Record in both dialogs and the button stops showing a figure it cannot send (`batch-config-notrec-1280.png` against R10's). This is what R9 Major 1 and R10 Minor 3 asked for.
- A cut payment is listed once, and an answer about its key now reaches the run, with the hold lifted only on the strongest evidence the browser can have (fresh "not recorded", 10+ minutes after the last real send).
- The forget rule's basis is now true for 429 waits too: every paced resend records itself before it goes.
- Hanoi's day for every pre-filled money date in the finance files, with a suite that fails if a UTC day comes back and an allow-list that cannot go stale.
- The function's sentences are shown with months in words, read raw. Display and reading stay apart, which is the right separation.
- Money discipline held a ninth time: no figure animated, `Money` / `formatVND` everywhere, the payload unchanged, the amount echo built from the same parse Record sends.

## 6. What I could not judge

- The amber wait and the hard rate limit, rendered (their captures show other states); the amount echo; anything at 390 except the two images; Finance at 768; dark mode.
- Admin payroll and Reports: no image again; scored from code.
- How often admins actually run Batch in one tab while recording in another, which sets the real-world weight of Major 1. The code allows it, and the words invite it.
- The browser's handling of two tabs writing the same localStorage key at once (the read-modify-write races C6 and C7 note). I did not count them as findings; every family they could un-hold also has its own in-flight entry, except in the cases of Majors 1 and 2.
- Motion: from code only.

## 7. What would raise each score to its bar (90, no category under 4)

- **Overview (79):** "Smart Family Payment" renamed (Consistency 4 → 80); Minor 3; the section's own figures in the first screen of a closed month at 1280, renders at 768 and 1024 (Hierarchy and Responsive 5 → 84.6); Bulk with the month's figure before Load (Navigation 5 → 86.6); one case style for figure labels and the first screen using its width (Craft 5 → 90.6).
- **Payments (78.4):** Majors 1 and 2 with their suite cases (Functional back to 4 → 81.4; to 5 with Minor 5's enrolment dates and every resend path tested → 84.4); Minor 4 and the panel cut to what each state needs (one intro sentence; the Send-again truth only while Send again is offered) (Hierarchy 5 → 87.4); every state at 390 rendered, Batch results included (Responsive 5 → 89); Minor 4 fixed and the states listed in Minor 8 seen in images (Craft 5 → 93). Then deploy the function and capture the amber wait.
- **Admin payroll (79):** the frame inset and the month on "Lessons behind this line" (Consistency 4 → 80); a closed month at 390 (Responsive 5 → 81.6); 90 needs Craft, Hierarchy and Functional judged at 5, which needs images of the lock, the differences panel and a closed month.
- **Teacher page (80):** Minor 6, outline Held badges, no "0 h", Export CSV under the statement on a phone, and the page rendered at 390; 90 needs three categories at 5, which only renders can show.
- **Reports (80):** years in the Checks scope line, a link from the Summary to Reports for the same month, a render of Checks at 1280 and 390.
