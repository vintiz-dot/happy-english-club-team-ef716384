# R10-FINANCE: independent review of finance, payroll and reports after round C6

Reviewer: independent; built nothing here; wrote none of the earlier reviews; read-only. Worktree `aurelia-cont` at HEAD `208b345d` (main; it contains the candidate `ecd01f44`, which HANDOFF says is on main and live). C6 is `git log --first-parent 194632c6..ecd01f44`; the finance merge is `561a231f` (`aurelia/c6-fin`, base `641466b6`, 11 commits `bb288630..0506f14d`). No finance file differs between the `c6-fin` tip and HEAD. Other finance-adjacent commits in range: `641466b6` (month stamps on Hanoi time: `ParticipationPoints`, `ClassSettings`, `EnrollmentRateEditor`, suite `school-month-stamps`), `6a42e76f` / `5842a987` (TeacherPayroll's unavailable Amount Earned). `pages/Tuition.tsx` changed in range only for the family portal (C6 FAM), not reviewed here.

Read in full: `PendingFamilyPayments.tsx` (898 lines), `smart-family-payment/index.ts` 80-591, `_lib/rate-limit.ts`, the C6 diffs of `familyPaymentGuard.ts` (all 453 changed lines), `SmartFamilyPaymentModal.tsx`, `CloseMonthDialog.tsx`, `copy/finance.ts`; `BatchFamilyPaymentModal.tsx` 120-360 and 560-1457; `preview/visual-ux/screens/c4fin.ts` 1-340; `status/C6-FIN.md`; `641466b6`, `6a42e76f`, `5842a987` whole; `TeacherPayroll.tsx` 280-470; `familyPaymentGuard.ts` 195-365; `paymentChecks.ts` 165-168 and 270-310; calculate-tuition's rate limit (85-96); `family-payment-retry-key.test.mjs` section 11 (stubs). Screenshots: all 19 in `r10/finance/` and `r10/teacher/payroll-unavailable-1280.png` (md5 checked: all 20 different), against `r9/finance/batch-pending-1280.png` and `own-row-1280.png` as the before. I ran nothing (brief). **Motion judged from code, not seen.**

## 1. Verdict

| Interface | R6 | R7 | R8 | R9 | R10 | Bar | Verdict |
|---|---|---|---|---|---|---|---|
| Finance overview and tuition lists | 76 | 73 | 79 | 79 | **79** | 90 | NEEDS REFINEMENT |
| Payment dialogs and recorded payments | 76 | 77 | 73 | 77 | **81** | 90 | NEEDS REFINEMENT |
| Admin payroll and the month lock | 79 | 79 | 79 | 79 | **79** | 90 | NEEDS REFINEMENT |
| The teacher's own payroll page | 78 | 80 | 80 | 80 | **80** | 90 | NEEDS REFINEMENT |
| Reports and Checks | 77 | 80 | 80 | 80 | **80** | 90 | NEEDS REFINEMENT |

- Finance overview and tuition lists: 79/100 - NEEDS REFINEMENT
- Payment dialogs and recorded payments: 81/100 - NEEDS REFINEMENT
- Admin payroll and the month lock: 79/100 - NEEDS REFINEMENT
- The teacher's own payroll page: 80/100 - NEEDS REFINEMENT
- Reports and Checks: 80/100 - NEEDS REFINEMENT

Money result first: C6 moved no price, sum, compare-and-set, rpc, close rule, booking or payload field. Both dialogs still send the same seven fields and the key; the new writes are browser storage only (`hec.family-payment.batch-runs`, `lastSentAt` on an in-flight entry). The holds only grew: another admin's kept payment and every family a cut Batch run sent now hold Record, and both dialogs re-read both stores at the press (`SmartFamilyPaymentModal.tsx` handleSubmit, `BatchFamilyPaymentModal.tsx:588-598`). The new forget ("It was not recorded: forget it") is offered only after 10 minutes from the last send AND a fresh "not recorded" for that key, asked again at the press (`PendingFamilyPayments.tsx:431-477`). No Blocker and no Major. The one money-adjacent defect found is old and small: both family dialogs pre-fill the receipt date with the UTC day (Minor 1).

**smart-family-payment (built, not deployed; live is v11): safe to deploy.** The 429 is answered after the reads and before the audit rows, the split and `record_family_payment` (`index.ts:389-400` vs `:446-549`); the key is read but never used, so the same key sent after the wait records once; a real read failure still wins (`:385-388` before `:392`). Every screen reads a 429 as `refused` by status (`readFamilyPaymentError`, `familyPaymentGuard.ts:258`), and the sentence is also in `KNOWN_REFUSALS` (`:219`) for a lost status; a refusal forgets the in-flight entry (`settlesInFlight`, `:730`) and holds nothing. Batch and the panel's Send again wait `retryAfter` from the body (`retryAfterSeconds`, capped 120 s) up to three times and resend the same body and key; Record a family payment says it in amber and the admin presses again with a new key (nothing was written under the old one). Against live v11 the same C6 screens read a calculate-tuition 429 as the 400 "could not be read": a red "Not recorded." for a bill that is fine, safe but alarming; deploying ends that. `supabase-js@2.75.0` keeps the Response on `FunctionsHttpError.context`, so `context.status` / `headers.get('Retry-After')` are real (the suite stubs exactly that, section 11). Deploy from HEAD with `../_lib/rate-limit.ts`, `verify_jwt = true`; then the version goes to 12, a POST without a token answers 401, and `KNOWN_ISSUES` gets the row it lacks (A39 still reads as if v11 were the end of it; only HANDOFF records the pending deploy).

## 2. Scoring

### 2.1 Finance overview and tuition lists: 79 (R9 79)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | Not re-rendered except the Close dialog (`close-copy-1280.png`): blocker first, figures in a sunken block, the Re-close box neutral while blocked. "Total Collected" Title Case beside sentence case still stands (R9). |
| Information hierarchy | 15 | 4 | Unchanged; the section's own large figures still start low on a closed month (R9). |
| Animation (from code) | 15 | 4 | No change; nothing moves a figure. Not seen. |
| Functional completeness | 15 | 4 | Close dialog: reason, Re-close and supersede disabled while blocked (`CloseMonthDialog.tsx`, `disabled={closeBlocked}`), toast "N earlier copies replaced". |
| Navigation | 10 | 4 | Unchanged. |
| Responsive | 8 | 4 | Not rendered at 390 or 768 this round. |
| Accessibility | 7 | 4 | The Re-close triangle now `aria-hidden` (`CloseMonthDialog.tsx:413`). The disabled Re-close label is still full ink (Minor 7). |
| Performance | 5 | 4 | No new request. |
| Consistency | 5 | 3 | Summary and Close words fixed (`copy/finance.ts:80, 157, 168, 210, 213`; `close-copy-1280.png`), but the admin Tuition page still opens the same dialog as "Smart Family Payment" (`pages/Tuition.tsx:151`), and "Skipped unless re-close is enabled" / "no row in the month's closing copy" remain (Minor 7). Half of R9's Consistency item. |

### 2.2 Payment dialogs and recorded payments: 81 (R9 77)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | One filled action per panel, Send again outline, forget as ghost (`single-notrec-1280.png`); a settled panel is neutral and titled "Checked: payments sent before" (`single-recorded-1280.png`, R9 Minor 3 fixed); the cut run lists each family with icon, amount and answer (`leftrun-mine-1280.png`). Against: the panel is long (intro, the Send-again truth, the settle sentence: six sentences before the actions, about half the dialog at 1280 in `single-notrec-1280.png`, three quarters at 390), and Batch's amount fields show "1000000" ungrouped beside "Debt: 1.000.000 ₫" (`batch-config-going-1280.png`, Minor 8). |
| Information hierarchy | 15 | 4 | R9 Major 1 fixed where it mattered: every dialog opens with the warning at the top and its heading focused (`single-*-1280`, `batch-notrec-1280`, `batch-going-1280`, `batch-config-*-1280`; compare `r9/finance/batch-pending-1280.png`, where the panel was scrolled away and the month field focused); the phone puts title, family, amount and the server's answer first and the general sentence last (`single-notrec-390`, `single-other-390`, `batch-notrec-390`). Residual: the reason Record is off is still out of view at 1280 in Batch Configure and on the Single own row (Minor 3). |
| Animation (from code) | 15 | 4 | No new motion: the reveal scrolls with `scrollTop = 0` and `focus({ preventScroll: true })` (`PendingFamilyPayments.tsx:121-133`), instant under every setting; spinners `motion-safe`; the Seal only after a server yes. Not seen. |
| Functional completeness | 15 | 4 | R9 Minors 1, 4, 5 done in code: forget after 10 minutes from the last send with a fresh "not recorded" (`mayForgetInFlight`), another admin's entry shown and holding (`readShownInFlight`, `whoseInFlight`), a kept run with heartbeat and end mark (`keepBatchRun`, `touchBatchRun`, `isLiveBatchRun`). New gaps: a cut payment listed twice with two different answers (Minor 2), the forget clock blind to 429 waits (Minor 5), the wait answer not live (v11), and the receipt date's UTC default (Minor 1). |
| Navigation | 10 | 4 | Every item and every run links "Check Recorded payments for <Month>"; opening it from a dialog also counts the month's kept runs as looked at, never a live one (`forgetBatchRunsOfMonth`). |
| Responsive | 8 | 4 | Head-first at 390 in the four phone images; buttons wrap, nothing clipped. Not rendered at 390: unknown, aged, legacy, recorded, the cut run, Batch Configure, Batch results (claimed "at 390 too", `C6-FIN.md` URL 17). |
| Accessibility | 7 | 5 | The focus path now starts at the warning heading (`tabIndex={-1}`, outline ring only), the next Tab is the safe action "Check Recorded payments"; a warning that appears later is revealed and focused unless a field is in use (`IN_USE`); each item's state is its own `role="status"`; the disabled Record is `aria-describedby` its reason in both dialogs; every repeated button carries the family and month in `sr-only`. This is R9's path to 5. |
| Performance | 5 | 4 | Lookups one at a time and paced; every admin's kept entry is now asked about on open, each spending one of the signed-in admin's 10 calls a minute (bounded by the 3-day life). |
| Consistency | 5 | 4 | One guard, one panel, one wording set for both dialogs; the run's words reuse the panel's. |

Weighted: 16 + 12 + 12 + 12 + 8 + 6.4 + 7 + 4 + 4 = 81.4.

### 2.3 Admin payroll and the month lock: 79 (R9 79)

No file touched and no image this round. "Carry into Nov 2026" (`payroll/PayrollMonthLock.tsx:439`), the Finance frame inset, the month on "Lessons behind this line" and a closed month at 390 stay open. Craft 4, Hierarchy 4, Animation 4, Functional 4, Navigation 4, Responsive 4, Accessibility 4, Performance 4, Consistency 3.

### 2.4 The teacher's own payroll page: 80 (R9 80)

Fixed in code: an unsent Amount Earned is now a quiet body-size line (`TeacherPayroll.tsx:415-421`, `earnedText === FIGURE_UNAVAILABLE`, `text-hec-body font-normal text-hec-ink-soft`); `formatVND(null, { fallback })` returns the fallback (`money.ts:33`), so the branch is right. **Not seen:** `teacher/payroll-unavailable-1280.png` shows "1.620.000 ₫" (Minor 6). The one image (R9 had none of this page) is clean: one display line, the statement beside its definitions, Lost Income in its own tint. Still open: Held badges filled (`TeacherPayroll.tsx:513, 535`, `TeacherPayrollCalendar.tsx:171, 235`), Lost Income's "0 h" fallback (`lostIncome.quantityLabel || "0 h"`), Title Case labels ("Held Sessions", "Amount Earned"), Export CSV order on a phone (no 390 image). All categories 4.

### 2.5 Reports and Checks: 80 (R9 80)

No change: the Checks scope line still names months without years (`useCheckProblems.ts:196, 202`), no link from the Summary to Reports for the same month, no image. One finding lands here: payment checks group receipts by `occurred_at` (`paymentChecks.ts:284, 301`), so the receipt-date default in Minor 1 can put a payment, and half of a duplicate pair, in the previous month's checks. All categories 4.

## 3. R9 findings: state in R10

| R9 finding | State | Evidence |
|---|---|---|
| Major 1: panel and "run still finishing" out of view; focus on the month field | **Fixed, rendered**, two residuals | `onOpenAutoFocus` prevented, first `[data-reveal-heading]` else the title, every scrolled box put back at the top (`PendingFamilyPayments.tsx:147-168`); the store read in a layout effect (`:342-379`); `[overflow-anchor:none]` on both scroll bodies; phone order (`order-last sm:order-none`). Seen: the panel's heading focused at the top in all ten Single images other than the own row, `batch-notrec-1280/390`, `batch-going-1280`, `batch-config-going-1280`, `batch-config-notrec-1280`, `batch-leftrun-config-1280`. Residuals (Minor 3): Batch Configure's reason sits at the end of the list, not beside Record; the Single own-row sentence is below the fold at 1280 (`ownrow-notrec-1280.png`; at 390 it shows because the preview focuses the Family select, `c4fin.ts:277`). |
| Minor 1: "not recorded" held 30 min; two untrue sentences | **Fixed** | `mayForgetInFlight` (`familyPaymentGuard.ts`, 10 minutes from `lastSendOf`, own young entry only on "not-recorded"), re-asked at the press; Record's words by cause (`recordOffListed`), Batch's `recordOffPending` no longer promises Recorded lifts it. Seen in `single-notrec-1280.png`. Residual: Minor 5. |
| Minor 2: aged entry dropped the server's answer; legacy "too long ago" | **Fixed, rendered** | `single-aged-1280.png`: "Not recorded under its own reference." / "Sent at 23:24, 1 Dec 2026." / the aged words; `single-legacy-1280.png` no longer says "too long ago". |
| Minor 3: confirmed payment in an amber "no confirmed answer" panel | **Fixed, rendered** | `single-recorded-1280.png`: neutral frame, "Checked: payments sent before". |
| Minor 4: another admin's kept payment invisible; stale sign-out text | **Fixed, rendered** | `single-other-1280/390.png`: "Sent by another admin at 02:13.", no Send again, holds Record (`holdsRecordOther`); `forgetSignedOutPayments` / `forgetInFlightOf` gone (no match in `src/`), suite section 20 retitled (`family-payment-guard.test.mjs:636`), `C5-FIN.md:11, 45` struck through. |
| Minor 5: a cut Batch run left no trace | **Fixed in code, rendered at 1280** | Run kept before its first send, each family marked `sending` then its answer (`BatchFamilyPaymentModal.tsx:600-726`); listed in both dialogs (`leftrun-mine-1280.png`, `batch-leftrun-config-1280.png`). New problem: the same payment is listed twice with two answers (Minor 2), and the run's words (Minor 4). |
| Minor 6: Results pointed at Read again | **Fixed in code, not rendered** | `resultReason` (`BatchFamilyPaymentModal.tsx:541-546, 622`); no results image in r10. |
| Minor 7: system words; Re-close box lit while blocked | **Mostly fixed, rendered** | `close-copy-1280.png`: "To be saved in the closing copy", "6 students already in the closing copy", "earlier copies are kept and marked replaced", box neutral. Left: Minor 7 below. |
| Minor 8: calculate-tuition's wait read as a broken bill | **Fixed in code, NOT deployed, not rendered** | Section 1 above; `isWaitAnswer`, `FAMILY_PAYMENT_WAIT` amber in both dialogs (`SmartFamilyPaymentModal.tsx:466-470, 987-993`; `BatchFamilyPaymentModal.tsx:689, 1363-1379`). No image of the amber wait (`&paylimit=1` exists in the preview). |
| Minor 9: holdNow; two filled primaries | **Fixed** | `holdNow` builds from `prev` (`BatchFamilyPaymentModal.tsx:251-255`); `quietLink` (`:939`, Single's `quietLink`); seen as one filled action per screen. |
| Carried (other portals' files) | **Not fixed** | `pages/Tuition.tsx:151`, `useCheckProblems.ts:196-202`, Held badges, "0 h", `PayrollMonthLock.tsx:439`. Listed as "Not mine" in `C6-FIN.md:91`. |

The builder's account (`status/C6-FIN.md`) matches the code where I checked it (payload unchanged; forget rule and its re-ask; kept run, heartbeat and end mark; first focus; function change and its suite), with four exceptions: URL 1 is said to show no forget, but the fixture's default age is 12 minutes (`c4fin.ts:127`), past the 10-minute mark, so it does (`single-notrec-1280.png`); Batch Configure "says so beside the disabled Record" is true for `aria-describedby` only (Minor 3); URL 14's "listed under 'A Batch Payment run whose results were not seen'" has no such list in `batch-going-1280.png` (the fixture starts the run without a record, `c4fin.ts:157`), so the panel's sentence points at nothing on screen; URL 17 "at 390 too" has no image.

## 4. New findings, most severe first

No Blocker and no Major: nothing in C6 can record money twice or put it on the wrong bill; every new path adds a hold or offers a forget only after the server has said "not recorded" for that key with no send of it still possible.

**[Minor] 1. Both family dialogs pre-fill the receipt date with the UTC day, so between 00:00 and 07:00 Hanoi a payment is booked on yesterday (on the 1st, in last month), and the month-stamps round's suite cannot see it.**
- Evidence: `SmartFamilyPaymentModal.tsx:174` and `:572` (the reset after a payment), `BatchFamilyPaymentModal.tsx:298`: `occurredAt: new Date().toISOString().slice(0, 10)`; sent as `occurredAt: new Date(...).toISOString()` (`:644`), it becomes `payments.occurred_at` and the cash / bank legs' date. Reports > Checks groups receipts by that month (`paymentChecks.ts:284, 301`, `monthOf` in Hanoi time): a payment typed at 00:30 on 1 Dec is a November receipt, and a duplicate pair typed either side of 07:00 on the 1st is split across two months and never compared. `school-month-stamps.test.mjs:50-63` looks only for `slice(0, 7)` month stamps; this is the same bug class as A40, in the two forms that take money. Pre-existing, visible and editable (`r9/finance/batch-pending-1280.png` shows the Receipt date field), which is why it is not Major.
- Why it matters: the admin who enters bank slips late at night gets the wrong receipt day by default; the cash book and the duplicate check then disagree with the bank statement.
- Fix: default both to `todayKey()` (`src/lib/date.ts:17`); extend `school-month-stamps` to `toISOString().slice(0, 10)` and `.split("T")[0]` in `src/`, with an allow-list for the places that mean UTC on purpose. Files: the two dialogs, the suite.

**[Minor] 2. A payment cut mid-run is listed twice, with two different answers, and the run's line never learns the server's.**
- Evidence: Batch writes the in-flight entry, then marks the run's family `sending`, both before the send (`BatchFamilyPaymentModal.tsx:656-658`). A tab closed during that send leaves both; the hook lists both (`PendingFamilyPayments.tsx:347-351`). The lookup settles the in-flight item by its key (`ask`, `settle`, `:321-332, 294-298`), but `KeptRunFamily` has no key (`familyPaymentGuard.ts`, `familyId`, `amount`, `state` only), so the run keeps "Sent, and the run was cut before its answer was seen: it may have been recorded." and its hold. The preview seeds the run without the matching entry (`c4fin.ts:142-152`), so `leftrun-mine-1280.png` never shows the pair.
- Why it matters: in the one panel the admin must trust, Gia đình Phạm's 1.000.000 ₫ reads "Recorded. Nothing more to do" (or "Not recorded… forget it") and, a few lines down, "it may have been recorded". Forgetting the first answers "Record stays off… something else for it is still listed above", so the only way on is to clear the whole run, which lifts its other families' holds too. Safe (it holds more, not less), but it contradicts itself.
- Fix: keep the key on the run's family (`KeptRunFamily.key`, written with `markBatchRunFamily(..., "sending")`); when a lookup, Send again or forget settles a key, write that answer to the run's family as well (`recorded`, or `refused` for a forgotten "not recorded"); in the panel, a run family whose key is also listed above says "See this payment above" and holds nothing of its own. A guard-suite case, and a preview `&leftrun=mine&pending=notrecorded` whose entry is Phạm's. Files: `familyPaymentGuard.ts`, `PendingFamilyPayments.tsx`, `BatchFamilyPaymentModal.tsx`, `c4fin.ts`.

**[Minor] 3. Why Record is off is still out of view at 1280 in two places (R9 Major 1's residual).**
- Evidence: Batch Configure: `#batch-family-record-off` is rendered after the family rows, the totals card and the skipped list, inside the scroll area (`BatchFamilyPaymentModal.tsx:1256-1263`), not in the footer; neither `batch-config-going-1280.png` nor `batch-config-notrec-1280.png` shows it, and the disabled footer button still reads "Record 3 families · 3.300.000 ₫ (1 not sent)" (`:1433-1444`), an offer that cannot be taken, Nguyễn's held 1.000.000 ₫ included. Single own row: the hold sentence moved under the month confirmation (`SmartFamilyPaymentModal.tsx:674`, `data-family-held`), but `ownrow-notrec-1280.png` ends at "What month is this tuition payment for?"; the sentence and the disabled Record are below the fold.
- Why it matters: the panel at the top says why in both cases, so the admin is not lost; but next to the button they press, there is a figure and no reason.
- Fix: render the Batch reason inside `DialogFooter` above the buttons (`basis-full`, `role="status"`), and while Record is off for a hold or a run say "Record is off" on the button without the figure; in Single put the hold sentence straight under the Family select (before the two month fields). Re-capture both at 1280 and check the sentence is beside Record.

**[Minor] 4. The kept run's words say things the code knows are not so.**
- Evidence: the intro always ends "…or the run is still going in another tab" (`FAMILY_PAYMENT_LEFT_RUN.intro`), also for an ended run: `leftrun-mine-1280.png`, a run started 20 minutes earlier and silent since (`aliveAt` = start, so not live), says it. And for 2 minutes after the running tab is reloaded, its own run reads "It is still going in another tab… it can be cleared once it has ended" (`isLiveBatchRun`, `BATCH_RUN_ALIVE_MS`).
- Why it matters: the admin is told to wait for a tab that does not exist.
- Fix: intro by state: not live → "The dialog was closed or left before it showed what each payment came to."; live elsewhere → "It is still going in another tab of this browser, or that tab was closed in the last 2 minutes."; keep `liveHere` as is.

**[Minor] 5. "10 minutes from the last send" does not see the waits on a 429.**
- Evidence: `touchInFlight` is called once before Send again (`PendingFamilyPayments.tsx:501-503`) and before each Batch Retry (`BatchFamilyPaymentModal.tsx:777`), but not before the resend that follows a 429 wait inside `sendWithPace` (`:279-294`, used by every Batch family's first send and by Retry) or `paced` (`PendingFamilyPayments.tsx:305-318`, used by Send again). With the new function every calculate-tuition 429 becomes such a wait. Bounded today (waits at most 3 × `retryAfter`, about 60 s each from either limit; a Batch family is also held by its run's `sending` state), so not unsafe; but the rule's stated basis is wrong for exactly the case the deploy makes common.
- Fix: in both helpers, `touchInFlight(inFlightStorage(), key, Date.now())` before every attempt after the first (the key is in the body), and a guard-suite case "a paced resend restarts the 10 minutes".

**[Minor] 6. Three states the round says it showed were not seen.**
- Evidence: (a) `single-notrec-1280.png` and `single-notrec15-1280.png` are the same state (sent 12 and 15 minutes before capture, both past 10 minutes, both offering "It was not recorded: forget it"); the commonest real case, a lost tab reopened within 10 minutes (Send again, no forget, "it can be forgotten here from HH:MM" for other entries), was not rendered. (b) `teacher/payroll-unavailable-1280.png` shows Amount Earned "1.620.000 ₫"; the fixture's unavailable figure is Lost Income four months back (`c1finpayrep.ts:24`), so the C6 TCH fix was never on screen. (c) No image of the amber wait in either dialog, of Batch's results at 390, or of unknown / aged / legacy / the cut run at 390.
- Fix: capture `&pending=notrecorded&ago=5` and `&pending=other&ago=5`; give the teacher-payroll fixture a month with `totalAmountActual` missing and capture it at 390 and 1280; `&paylimit=1` and `&read=limit` with Record pressed; `&step=results&big=1` at 390.

**[Minor] 7. Words left in the system's voice, and a disabled option that still reads as live.**
- Evidence: `single-legacy-1280.png` "Sent before payments in flight were kept per admin, so it is shown without Send again."; the wait and could-not-read sentences name the month as "2026-11" (the function's own text, shown under "Not recorded yet"); `close-copy-1280.png` "Skipped unless re-close is enabled", "with no row in the month's closing copy"; the blocked Re-close option keeps its label in full ink and its warning triangle (`CloseMonthDialog.tsx:409-427`).
- Fix: "Sent from this browser before payments were kept per admin, so Send again is not offered."; on screen, put the month in words before showing a function sentence (the match in `KNOWN_REFUSALS` is unaffected); "Left as they are unless you tick Re-close"; "is not in the month's closing copy"; while `closeBlocked`, label `text-hec-ink-soft` and no triangle.

**[Minor] 8. Batch's amount fields show ungrouped digits.**
- Evidence: `batch-config-going-1280.png`, Gia đình Phạm: "1000000" beside "Debt: 1.000.000 ₫" (`BatchFamilyPaymentModal.tsx:1188-1198`, `type="number"`). A missing zero shows nowhere but the footer total; an extra one only as "The extra … will show as credit". Single echoes the amount in Record's label. Pre-existing.
- Fix: a grouped echo under each field ("= 1.000.000 ₫", `Money`), or a text field with `inputMode="numeric"` that groups as typed.

**[Minor] 9. Carried items in files outside finance's ownership (unchanged since R8).** `pages/Tuition.tsx:151` "Smart Family Payment"; `useCheckProblems.ts:196, 202` months without years; filled Held badges (`TeacherPayroll.tsx:513, 535`, `TeacherPayrollCalendar.tsx:171, 235`); "0 h" fallback on Lost Income; "Carry into Nov 2026" (`PayrollMonthLock.tsx:439`). The lead owns the routing of these.

## 5. What is genuinely good and must not be lost

- The dialogs now open on the warning: the panel the last three rounds were about is the first thing seen and the first thing focused, at 1280 and on a phone (compare `r9/finance/batch-pending-1280.png` with `r10/finance/batch-notrec-1280.png`).
- The forget rule is careful: never before 10 minutes from the last send, the sender's young entry only on "not recorded", and the server is asked again at the press; another admin's and ownerless entries are shown, hold, and never offer Send again.
- A cut Batch run finally leaves a trace in the browser, written before its first send, heartbeat-protected while running, and never cleared while live.
- The function change is the right size: one status, one sentence, before any write, the real failure still wins, a suite that stubs the real `FunctionsHttpError.context`.
- The money discipline held an eighth time: no figure animated, `Money` / `formatVND` for every amount, no price or split in the browser, the payload unchanged.

## 6. What I could not judge

- Whether the focus lands on the heading for a real mouse user without the preview's synthetic click (the outline is `focus-visible`, so a mouse user may see no ring; the position is the same).
- Batch results at 390, the amber wait, the young "not recorded", unknown / aged / legacy / cut run at 390, Finance at 768, any closed payroll month: not rendered.
- Dark mode: no dark image of any finance screen (seventh round).
- Admin payroll and Reports: no image; scored from code.
- The edge runtime's wall-clock limit on this project (150 s or 400 s): the 10-minute bound holds either way with waits of 60 s, but its margin depends on it.
- Motion: from code only.

## 7. What would raise each score to its bar (90, no category under 4)

- **Overview (79):** "Smart Family Payment" renamed on the Tuition page and Minor 7's words (Consistency 4 → 80); the section's own figures in the first screen of a closed month at 1280, renders at 768 and 1024 (Hierarchy and Responsive 5 → 84.6); Bulk with the month's figure before Load (Navigation 5 → 86.6); the first screen at 1280 using its width, one case style for figure labels (Craft 5 → 90.6).
- **Payments (81.4):** Minors 1, 2 and 5 (Functional 5 → 84.4); Minor 3 and the panel's copy cut to what the state needs (one intro sentence, the Send-again truth only while Send again is offered) (Hierarchy 5 → 87.4); every state at 390 rendered, Batch results included (Responsive 5 → 89); Minor 8 and the copy cut seen in the images (Craft 5 → 93, which clears the bar with no category under 4); then deploy the function and capture the amber wait.
- **Admin payroll (79):** "Carry into November 2026", the frame inset, the month on "Lessons behind this line" (Consistency 4 → 80), a closed month at 390 (Responsive 5 → 81.6); 90 needs Craft, Hierarchy and Functional judged at 5, which needs images of the lock, the differences panel and a closed month.
- **Teacher page (80):** the unavailable state actually rendered at 390 and 1280, outline Held badges, no "0 h", sentence-case labels, Export CSV under the statement on a phone; 90 needs three categories at 5, which only a render can show.
- **Reports (80):** years in the Checks scope line, a link from the Summary to Reports for the same month, Minor 1 (receipts in the right month's checks), a render of Checks at 1280 and 390.
