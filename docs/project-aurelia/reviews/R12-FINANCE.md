# R12-FINANCE: independent review of finance, payroll and reports after round C8

Reviewer: independent; built nothing here; wrote none of the earlier reviews; read-only. Worktree `aurelia-cont` at HEAD `95c7d245` (main; it contains the candidate `20e68685`). C8 is `git log --first-parent 4677a6ca..20e68685`; the finance merge is `bf9c7dae` (`aurelia/c8-fin`, base `58633df9`, 12 commits `6276aef4..00d221bb`, 11 files). Other finance-adjacent commits in range: `58633df9` (lead: toasts at the top, `sonner.tsx`), `34cb585b` (C8 ADM: the three enrolment dates on Hanoi's day, R11 Minor 5), `7f5dc180` (smart-family-payment v12 deployed, docs only). No file under `supabase/functions/` changed between `58633df9` (the v12 source) and `20e68685`.

Read in full: the whole C8-FIN diff (`familyPaymentGuard.ts`, `PendingFamilyPayments.tsx`, `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `CloseMonthDialog.tsx`, `copy/finance.ts`, `TeacherPayroll.tsx`, `school-month-stamps.test.mjs`, the guard suite's changed and new sections 42-46); at HEAD `familyPaymentGuard.ts` 455-1255, `PendingFamilyPayments.tsx` 280-680, `BatchFamilyPaymentModal.tsx` 270-380 and 560-1607, `SmartFamilyPaymentModal.tsx` 420-600, `TeacherPayroll.tsx` 296-500; `smart-family-payment/index.ts` 60-90, 168-310, 330-405; `_lib/rate-limit.ts` `rateLimitResponse`; `status/C8-FIN.md`; KNOWN_ISSUES A43. Screenshots: all 12 in `r12/finance/` (md5 checked: all 12 different), against `r11/finance/` and `r10/finance/`. I ran nothing (brief). **Motion judged from code, not seen.**

## 1. Verdict

| Interface | R7 | R8 | R9 | R10 | R11 | R12 | Bar | Verdict |
|---|---|---|---|---|---|---|---|---|
| Finance overview and tuition lists | 73 | 79 | 79 | 79 | 79 | **79** | 90 | NEEDS REFINEMENT |
| Payment dialogs and recorded payments | 77 | 73 | 77 | 81 | 78 | **80** | 90 | NEEDS REFINEMENT |
| Admin payroll and the month lock | 79 | 79 | 79 | 79 | 79 | **79** | 90 | NEEDS REFINEMENT |
| The teacher's own payroll page | 80 | 80 | 80 | 80 | 80 | **80** | 90 | NEEDS REFINEMENT |
| Reports and Checks | 80 | 80 | 80 | 80 | 80 | **80** | 90 | NEEDS REFINEMENT |

- Finance overview and tuition lists: 79/100 - NEEDS REFINEMENT
- Payment dialogs and recorded payments: 80/100 - NEEDS REFINEMENT
- Admin payroll and the month lock: 79/100 - NEEDS REFINEMENT
- The teacher's own payroll page: 80/100 - NEEDS REFINEMENT
- Reports and Checks: 80/100 - NEEDS REFINEMENT

Money result first. **Both R11 Majors are closed in code, and I found no new way to record one family's payment twice and no hold that cannot lift.** C8 moved no price, sum, rpc, close rule, booking or payload field: both dialogs still send the seven fields and the key (`kept` lives beside the body, never in it: `SmartFamilyPaymentModal.tsx:452-467`, `BatchFamilyPaymentModal.tsx:703-720`). Every new path returns before a send or adds a hold; none adds a send and none lifts a hold.

- **R11 Major 1 (a live run's unreached families held nothing): fixed.** `runFamilyHolds(state, live)` holds "queued" only when `live === true` (`familyPaymentGuard.ts:1151-1152`); `runGoingNow` is "heard from within 2:00, or this tab's own run, never once ended" (`:1158-1161`); `familiesHeldByRuns` takes the time and every caller passes it (Batch start `:614`, Single press `SmartFamilyPaymentModal.tsx:437`, the panel `PendingFamilyPayments.tsx:560, 630`; the parameter is required, so a caller without it does not type-check). Batch re-reads the in-flight store (any owner), the other kept runs and this tab's holds before EACH family, synchronously and before `rememberInFlight` / `markBatchRunFamily("sending")` (`BatchFamilyPaymentModal.tsx:691-700`); a family found held is marked "refused" (holds nothing by itself; what holds it is the thing found) and listed, and no Seal shows (`:818`). Seen: `live-run-held-1280.png` (Trần "Not sent yet: the run will send it unless it is stopped.", Phạm "On its way now", Record off with the "still going" sentence under the Family select), `live-run-config-1280.png`, `midrun-1280.png`.
- **The paused-page stop (1:45) against the 2:00 live window: sound.** `lastBeat` is taken before each write and the written `aliveAt` is never earlier (`beat()` then `markBatchRunFamily(..., Date.now())`, `touchBatchRun(..., lastBeat)`: `:644-659, 725-731`), so the running tab always judges itself lapsed before any other tab judges it silent. The check sits in `runInOrder`'s `shouldStop` (`:779`) and nothing awaits between it and the "sending" mark, so a page frozen after the check cannot send a family another tab has freed. A frozen send of family N wakes, `beat()` sees the gap and makes `lapsed` sticky, N's own answer is kept (N was "sending" and held everywhere), and N+1 is never sent (`pausedMidRun`, record kept as ended). A clock moved forward stops the run (safe); moved back keeps it going and its next write corrects `aliveAt` (but see Minor 6 for a run whose tab is gone).
- **R11 Major 2 (a forgotten payment re-sent from a stale tab): fixed.** `forgottenSinceSent(storage, key, keptAtSend)` (`:1251-1252`). Each resend touches first, then re-reads, then sends nothing when the key is gone: the panel's Send again (`PendingFamilyPayments.tsx:586-597`), Single Retry (before the lookup and again after the touch, `SmartFamilyPaymentModal.tsx:549, 567-570`), Batch Retry (before the lookup and before each family, `BatchFamilyPaymentModal.tsx:854-858, 887-893`). The other side holds too: `forget` re-reads the stored entry after its fresh lookup (`PendingFamilyPayments.tsx:546`), so a touch in another tab during that lookup refuses the forget. The order (touch, then read) closes the window except for two writes in the same few milliseconds across processes, which localStorage cannot lock and C6/C7/C8 all name. A payment never kept keeps today's behaviour; storage unreadable at the Retry refuses (safe). Seen: `forgotten-sendagain-1280.png`, `forgotten-retry-1280.png`, `forgotten-batch-retry-1280.png`.
- **Holds that lift.** "gone" items hold Record only in the open dialog and are gone on reopen (the store no longer has them); a live run's queued families stop holding at its end (`endKeptBatchRun` in `finally`, `:802-805`) or 2:00 after its tab falls silent; a Batch Retry refused as forgotten keeps its tab hold until Recorded is opened from its row, as every no-answer family does. One edge (Minor 6): a heartbeat written under a clock later moved back reads as live until the clock catches up.
- **Residual, not C8's and named by the builder (Minor 7):** a family recorded and *answered* in another tab before Batch's Record press leaves no trace in the browser, and Batch then sends its stale amount; the server refuses it only when that amount exceeds what is now owed.

**smart-family-payment v12 (A43): the screens read it as the reviews assumed, with one gap.** v12 equals the code at `58633df9` and at HEAD. Its calculate-tuition wait answers 429 with `retryAfter` (body and header), after the key check and before any write (`index.ts:290-298, 389-400`); its own limiter answers 429 the same way (`rate-limit.ts:81-95`). `readFamilyPaymentError` reads any 429 as "refused" (`familyPaymentGuard.ts:281`), `isWaitAnswer` makes it amber; Batch and Send again wait `retryAfter` (capped 120 s, at most 3 waits) and resend the same body and key, touching the entry first (`BatchFamilyPaymentModal.tsx:290-305`, `PendingFamilyPayments.tsx:354-368`); Single says "Not recorded yet" and keeps nothing held (`SmartFamilyPaymentModal.tsx:483-497`). The gap (Minor 4): neither Retry paces its key **lookup** (`SmartFamilyPaymentModal.tsx:555`, `BatchFamilyPaymentModal.tsx:869`), so a 429 there (the 10-a-minute limit, most likely right after a Batch run) reads as "could not be confirmed", the older-deploy sentence. Safe (nothing is sent), wrong words.

The payment dialogs rise to 80 (Functional back to 4) but stay under the bar: the hard-limit Results are a dead end (Minor 1), a family left out mid-run is buried at the bottom (Minor 2), Results take no focus (Minor 3), the amber wait is still not in any image (third round), and phone / dark renders are almost absent.

## 2. Scoring

### 2.1 Finance overview and tuition lists: 79 (R11 79)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | `close-copy-1280.png`: blocker first, the counts in a sunken block, the closing-copy row now soft words. Against: that row wraps both columns ("To be saved in the closing / copy" beside "None until every billed child is / priced", Minor 9); "Total Collected" Title Case beside sentence case still stands (`FinanceSummary.tsx:460`). |
| Information hierarchy | 15 | 4 | R11 Minor 3 fixed and seen: no bold "1" while Close is unavailable (`CloseMonthDialog.tsx:385-393`). |
| Animation (from code) | 15 | 4 | Nothing changed; no figure moves. Not seen. |
| Functional completeness | 15 | 4 | Enrolment start and end on Hanoi's day (`EnrollmentManager.tsx:153, 224`, `EnrollmentRequestsManager.tsx:166`, ADM `34cb585b`): R11 Minor 5 closed, so a roster made after midnight no longer pulls a child into yesterday or last month. |
| Navigation | 10 | 4 | Unchanged. |
| Responsive | 8 | 4 | Not rendered at 390 or 768 again. |
| Accessibility | 7 | 4 | Unchanged. |
| Performance | 5 | 4 | No new request. |
| Consistency | 5 | 3 | "Smart Family Payment" still opens the dialog from the Tuition page (`pages/Tuition.tsx:170`). |

Weighted: 16 + 12 + 12 + 12 + 8 + 6.4 + 5.6 + 4 + 3 = 79.

### 2.2 Payment dialogs and recorded payments: 80 (R11 78.4)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | Fixed and seen: one "Record is off:" lead with one line per cause (`live-run-config-1280.png`, against R11's three); one filled Recorded link (`live-run-held-1280.png`); a clock icon for "not sent yet" and a send icon for "on its way" (static). Against: the refused-as-forgotten states say "check Recorded" two or three times each (`forgotten-batch-retry-1280.png` rows, `forgotten-retry-1280.png` box; Minor 5); the live run's intro is four sentences (nine lines at 390, `live-run-held-390.png`). |
| Information hierarchy | 15 | 4 | The hold sentence sits under the Family select at 1280 and 390. Against: the hard-limit Results count three waits in a red "Not recorded" tile under amber rows and offer only Done (Minor 1); the one family left out mid-run sits at the bottom beside a zero-amount skip (Minor 2). |
| Animation (from code) | 15 | 4 | No new motion; spinners stay `motion-safe`; the Seal only after every family's server yes and no mid-run skip (`BatchFamilyPaymentModal.tsx:818`). Not seen. |
| Functional completeness | 15 | 4 | Both Majors closed (section 1), each resend path and the per-family check have suite cases (sections 42-44). Not 5: the hard-limit dead end (Minor 1), the unpaced Retry lookup (Minor 4), the stale-balance gap (Minor 7). |
| Navigation | 10 | 4 | Every hold and result links "Check Recorded payments for <Month>", except the mid-run line (Minor 2). |
| Responsive | 8 | 4 | One phone image, legible and unclipped (`live-run-held-390.png`); everything else unseen at 390. |
| Accessibility | 7 | 4 | Was 5. Now seen: at Results the focus falls to the dialog container (a ring round the whole dialog in `midrun-1280.png`, `paylimit-results-1280.png`, `forgotten-batch-retry-1280.png`) and nothing announces the outcome except the no-answer and already lines (Minor 3). Held: first focus on the warning heading, `aria-describedby` from Record to its reason. |
| Performance | 5 | 4 | Per family three small JSON reads of localStorage; the panel's clock ticks every 15 s only while a run is live. Negligible. |
| Consistency | 5 | 4 | One guard and one wording set across both dialogs and the panel. |

Weighted: 16 + 12 + 12 + 12 + 8 + 6.4 + 5.6 + 4 + 4 = 80.

### 2.3 Admin payroll and the month lock: 79 (R11 79)

Nothing changed in C8 (`PayrollTab.tsx`, `PayrollMonthLock.tsx` untouched); still no image. The Finance frame inset, the month on "Lessons behind this line" and a closed month at 390 stay open, so Consistency stays 3. Craft 4, Hierarchy 4, Animation 4, Functional 4, Navigation 4, Responsive 4, Accessibility 4, Performance 4, Consistency 3.

### 2.4 The teacher's own payroll page: 80 (R11 80)

Seen (`teacher-payroll-unavailable-1280.png`): R11 Minor 6 fixed. "2 lessons still scheduled; their amount is unavailable", both unavailable figures in the same quiet style, Lost income "(1.5 h)" and no made-up "0 h" (`TeacherPayroll.tsx:311-316, 459-487`); the statement's Held badges are outline (`:552, 574`). Still open: the calendar's filled Held badge (`TeacherPayrollCalendar.tsx:171`); the merge kept the teacher round's caption, which says "their" for one lesson ("1 lesson still scheduled; their amount is unavailable", Minor 9); no 390. All categories 4.

### 2.5 Reports and Checks: 80 (R11 80)

No change. The Checks scope line still names months without years (`useCheckProblems.ts:196`); no link from the Summary to Reports for the same month; no image. All categories 4.

## 3. R11 findings: state in R12

| R11 finding | State | Evidence |
|---|---|---|
| Major 1: a live run's unreached families hold nothing and read "the run stopped" | **Fixed, rendered** | Section 1. `live-run-held-1280.png` / `-390.png`: Trần held with "a Batch Payment run still going in this browser has this family in it and no answer for it yet"; the run reads "Not sent yet" / "On its way now". `live-run-config-1280.png`: Batch names the live run's families apart. `midrun-1280.png`: Trần left out mid-run, no Seal. Suite: `family-payment-guard` 42-43 (old line 939 changed on purpose). |
| Major 2: a forgotten payment re-sent from another tab | **Fixed, rendered** | Section 1. `forgotten-sendagain-1280.png` (item "gone": no Send again, no forget, Recorded only), `forgotten-retry-1280.png` (no Retry, the sentence in the held box), `forgotten-batch-retry-1280.png` (three rows, no Retry button). Suite: section 44. |
| Minor 3: bold "To be saved in the closing copy: 1" while blocked | **Fixed, rendered** | `close-copy-1280.png`: soft "None until every billed child is priced". Residual wrap (Minor 9). |
| Minor 4: two filled Recorded links; "Record is off" three times | **Fixed, rendered** | One filled link per month (`PendingFamilyPayments.tsx:749-753`), seen in `live-run-held-1280.png`; one lead in `live-run-config-1280.png`. The two-link case itself (`&leftrun=mine&pending=notrecorded`) was not captured. |
| Minor 5: UTC-day suite scoped by name; three enrolment dates | **Fixed** (by ADM `34cb585b` and C8-FIN's wider scan) | `EnrollmentManager.tsx:153, 224`, `EnrollmentRequestsManager.tsx:166` use `todayKey()`; `school-month-stamps` scans every `src` file for a money date. Residual: its `ROUTED` list still names the three fixed lines (Minor 8). |
| Minor 6: "Figure unavailable from 2 scheduled lessons"; two styles | **Fixed, rendered** | `teacher-payroll-unavailable-1280.png`. Not done on purpose: the function's own projected total in an open month with Earned missing (a money-gate change, rightly deferred). |
| Minor 7: Nguyễn "Recorded." among "said there" | **Fixed, rendered** | `live-run-config-1280.png`: "Nguyễn family was recorded by the run listed at the top of this dialog: check Recorded payments for November 2026, or set its amount to 0." |
| Minor 8: captures that did not show their state | **Partly** | Now shown: the hard-limit Results (`paylimit-results-1280.png`), the amount echo "= 1.000.000 ₫" under each field (`echo-1280.png`). **Still not shown:** `amber-wait-1280.png` has the Nguyễn family chosen and the month confirmed, but neither the amber line (drawn at `SmartFamilyPaymentModal.tsx:1022`, below the Amount field, out of view) nor a toast: third round without the amber wait in an image. Not captured: Batch results at 390, the cut run / unknown / aged / legacy / other at 390, the Close dialog and the teacher page at 390, any dark-mode finance screen (ninth round), and the `&ago=19` fixture case. |
| Minor 9: carried, other portals' files | **Partly** | Done: the statement's Held badges outline, no "0 h". Open: "Smart Family Payment" (`pages/Tuition.tsx:170`); months without years (`useCheckProblems.ts:196`); the calendar's filled Held badge (`TeacherPayrollCalendar.tsx:171`); "Total Collected" Title Case. |

The builder's account (`status/C8-FIN.md`) matches the code where I checked it: the hold rule, every caller passing the time, the per-family check and its place before the send, the 1:45 stop and the kept ended record, the three resend refusals in the order touch-then-read, the storage listener, one lead, one filled link, the Close row, the teacher captions, the payload unchanged. Exceptions: URL 1 is said to show the amber wait "in the dialog and the toast", and the image shows neither; "render the URLs at 1280 and 390" was done at 390 for one URL only; "Holds only grow" is true, and it has the cost named in Minor 6.

## 4. New findings, most severe first

No Blocker and no Major. Every finding below is a Minor; 4, 6 and 7 touch the money paths, and none of them can record a payment twice except 7, which is older than C8 and backstopped by the server for most amounts.

**[Minor] 1. The hard rate-limit Results are a dead end, and they count three waits as red failures.**
- Evidence: `paylimit-results-1280.png`: the tile "3 Not recorded" is red (`BatchFamilyPaymentModal.tsx:1426`, `text-hec-danger` for every refusal) above three amber rows "Not recorded yet: the server asked to wait." Under each, the function's raw "Rate limit exceeded. Please try again later." (`rate-limit.ts:85`). The footer offers only Done (`:1598-1602`): no "send these again", no time to wait. The families hold nothing (a refusal), so the only way on is to close, reopen, reselect and retype every amount.
- Why it matters: the admin reads "3 Not recorded" in red after a run that did nothing wrong, and must redo the whole batch by hand at the moment the server asked to wait a minute; retyping amounts is where slips happen.
- Fix: count waits in their own amber tile ("Waiting") or in amber inside "Not recorded"; replace the raw sentence with "Too many payments in a minute: nothing was recorded. Send these again in N seconds." (N from `retryAfter`); add "Send the N waiting again", which sends the same bodies with the SAME keys (a 429 is answered before anything is written, and a key is recorded at most once, so this is the safest resend) as a new kept run, through the same start check and per-family check. File: `BatchFamilyPaymentModal.tsx`, `copy/finance.ts`.

**[Minor] 2. A family left out mid-run is buried at the bottom, beside a zero-amount skip, with no link.**
- Evidence: `midrun-1280.png`: the tiles say 2 / 0 / 0 and "Recorded in all 2.000.000 ₫"; Trần's "not sent: a payment for it was started elsewhere while this run went ... see the top of a family payment dialog, or Recorded payments" is the last line of the sunken "Not sent with this batch (2)" box, under "Gia đình Lê: the amount is 0", whose intro says "Each family below is left out of Record" (it was not left out of Record; it was left out by the run). No link (`skippedList`, `:984-997`), no `role`.
- Why it matters: it is the one family on that screen whose money may be on its way through another path; it reads like a configured skip.
- Fix: list mid-run skips as their own result row (amber, "Not sent by this run") with the `TextLink` to Recorded for the month, above the configured skips, and announce them with the results (Minor 3). File: `BatchFamilyPaymentModal.tsx`.

**[Minor] 3. Results take no focus and announce nothing.**
- Evidence: the ring round the whole dialog in `midrun-1280.png`, `paylimit-results-1280.png` and `forgotten-batch-retry-1280.png` (not in the Configure images): when Record (focused) unmounts, Radix returns focus to the dialog container. No code moves focus at `setStep("results")` (`:814`); the only live text at Results is the no-answer and already alerts and the wait countdown (`:1415, 1444, 1473`).
- Why it matters: a keyboard or screen-reader admin hears nothing when a run of payments ends, whatever it recorded or refused.
- Fix: a Results heading ("What each payment came to") with `tabIndex={-1}` focused at the step change, and one `role="status"` sentence: "2 recorded, 1 not sent by this run, 0 with no answer." File: `BatchFamilyPaymentModal.tsx`.

**[Minor] 4. Neither Retry paces its key lookup, so a rate-limit answer reads as "could not be confirmed".**
- Evidence: `SmartFamilyPaymentModal.tsx:555` and `BatchFamilyPaymentModal.tsx:869` call the lookup raw; a 429 body has no `keyed`, so `afterLookup` answers "not-confirmed" (`familyPaymentGuard.ts:385-388`) and the admin reads "Not sent: whether the server records this payment only once could not be confirmed" (`:434-435`). The function allows 10 calls a minute per admin (`index.ts:187, 208`); a Batch run of ten families uses them all, so Retry pressed at once is the likely case. The panel's lookups are paced (`PendingFamilyPayments.tsx:374`).
- Why it matters: safe (nothing is sent), but it tells the admin the server cannot be trusted with a key, the scariest sentence in the set, when it only asked to wait.
- Fix: send both lookups through the same pacing as the payment (`sendWithPace` in Batch; a `paced`-like loop in Single), and word a 429 that outlasts the waits as the amber wait. Add suite cases. Files: both dialogs, `family-payment-guard.test.mjs`.

**[Minor] 5. The refused-as-forgotten states repeat "check Recorded" two and three times.**
- Evidence: `forgotten-batch-retry-1280.png`: each of three rows says "No answer: it may have been recorded. Check Recorded payments before sending again." and then "This payment was checked and forgotten in another tab: look in Recorded payments before sending it again.", then the link (six sentences for three families). `forgotten-retry-1280.png`: "It cannot be sent again from here until you have checked Recorded payments ..." then "look in Recorded payments before sending it again", then the link. "before sending it again" also promises a send that this screen no longer offers.
- Why it matters: the sentence that explains what changed (another tab forgot it) is lost among copies of the instruction.
- Fix: when a row or the held box is "gone", show the outcome line and then "Another tab checked and forgot this payment, so it was not sent again." with the link; drop the second "check Recorded". Files: `BatchFamilyPaymentModal.tsx` (`dropGone`), `SmartFamilyPaymentModal.tsx` (`refuseForgotten` / held box), `familyPaymentGuard.ts` (`forgottenElsewhere`).

**[Minor] 6. A run whose heartbeat was written under a clock later moved back holds its queued families, unclearable, until the clock catches up.**
- Evidence: `isLiveBatchRun` accepts any `aliveAt` in the future (`familyPaymentGuard.ts:947-948`: `now - run.aliveAt <= BATCH_RUN_ALIVE_MS` is true for a negative difference); `forgetBatchRun` and `forgetBatchRunsOfMonth` refuse a live run (`:1127, 1136`). Since C8 a live run's queued families hold Record (`:1151-1152`). In-flight entries already bound skew (`isYoungInFlight`, `CLOCK_SKEW_MS`, `:572-575`).
- Why it matters: a laptop whose clock was an hour ahead (a wrong zone, a dead clock battery) and is then corrected, with the run's tab closed, shows "still going in another tab" and holds those families for that hour, with no way to clear it. Rare, but it is the one hold I found that only time lifts.
- Fix: live only when `-CLOCK_SKEW_MS <= now - aliveAt <= BATCH_RUN_ALIVE_MS`. A running tab rewrites `aliveAt` within 30 s, so a live run is never cut off by the bound. Suite case for an `aliveAt` an hour ahead. File: `familyPaymentGuard.ts`, `family-payment-guard.test.mjs`.

**[Minor] 7. (Older than C8, named by the builder.) A payment recorded and answered in another tab before Batch's Record leaves no trace; Batch then sends its stale amount.**
- Evidence: a definite "recorded" forgets the in-flight entry (`SmartFamilyPaymentModal.tsx:472`), so neither Batch's start check (`BatchFamilyPaymentModal.tsx:612-615`) nor `keptMeanwhile` sees it; Batch's debts were read when Configure opened and are not read again. `leftoverHandling` is derived from that stale debt (`:711`), so the server refuses only when the amount exceeds what is now owed. Two partial slips of the same amount (family owes 2.6M; 1.0M entered by hand in tab B, the same 1.0M slip typed into Batch in tab A) are both recorded. `status/C8-FIN.md` "Known limits" says so.
- Why it matters: one family's payment recorded twice, from a Configure screen showing a debt that is no longer true.
- Fix (either): keep a short-lived "recorded here" note (key, family, month, at; 30 minutes) when a dialog sees "recorded", and have Batch's start and per-family checks hold a family recorded in this browser after its balances were read ("recorded in another tab at 10:42, after this list was read: read the balances again"); or, server-side, send the time the balances were read and refuse a family with a payment for that month recorded after it. The second also covers two browsers. Files: `familyPaymentGuard.ts`, `BatchFamilyPaymentModal.tsx` (or `smart-family-payment`, through the money gate).

**[Minor] 8. `school-month-stamps` still lists the three fixed enrolment lines as ROUTED.**
- Evidence: `scripts/pgtest/school-month-stamps.test.mjs:131-138` exempts the exact UTC lines that `34cb585b` replaced; the suite has no stale check by design ("so the fix can land in either order").
- Why it matters: an agent who restores one of those lines exactly (a revert, a bad merge) passes the suite.
- Fix: delete the three ROUTED entries now that the fix is on main, and fail on a ROUTED entry no file contains. File: `school-month-stamps.test.mjs` (lead-routed: the test file was edited by both FIN and ADM this round).

**[Minor] 9. Small craft and words.**
- `close-copy-1280.png`: the quiet row wraps label and value into two ragged two-line columns. Fix: put the words under the label as its hint (one column) when quiet. `CloseMonthDialog.tsx:385-393`.
- `teacher-payroll-unavailable-1280.png` code path: "1 lesson still scheduled; their amount is unavailable" (`TeacherPayroll.tsx:316`; the merge dropped C8-FIN's its/their). Fix: "its" for one.
- A run told to stop in tab A still reads "Not sent yet: the run will send it unless it is stopped" in tab B until its current family answers (`stopping` lives in tab A's memory only). Holds correctly; words wrong for seconds to minutes. Fix: write `stopping` into the kept run and use the ended words for queued families of a stopping run in every tab.
- The live run's intro: four sentences, nine lines at 390 (`live-run-held-390.png`), ending "It can be cleared once it has ended" where no clear is offered. Fix: two sentences while live ("Still going in another tab. Every family in it holds Record until it ends; the families it sent hold until Recorded payments for November 2026 is checked.").

## 5. What is genuinely good and must not be lost

- A live run now holds every family it has not answered, in every tab and at every press, and says so truly ("Not sent yet", "On its way now"). The cut-run words appear only once it has ended.
- The per-family re-check before each send, and a run that stops itself 15 seconds before any other tab can count it as silent: the order of beats and writes makes that margin real, not nominal.
- Every resend of an existing key re-reads the store after touching it, and the forget side re-reads after its lookup, so a forget and a resend refuse each other instead of passing.
- Holds only grow: a family left out mid-run is marked "refused" (it holds nothing by itself) because what holds it is the payment or run found, which holds in its own right. That is the right separation.
- The Close dialog no longer shows a figure it will not save, and the teacher's statement says a missing figure once, quietly.
- Money discipline held a tenth time: no figure animated, `Money` / `formatVND` everywhere, the payload unchanged, no Seal unless every family was recorded and none was left out.

## 6. What I could not judge

- The amber wait in Record a family payment (its image shows the dialog above it), any toast (none is in an image), Batch results at 390, every other state at 390, Finance at 768, dark mode.
- Admin payroll and Reports: no image again; scored from code.
- Real browser timer behaviour for the 30-second heartbeat in a hidden tab (Chrome's intensive throttling aligns chained timers to one minute; still under 1:45, so it should only ever stop a run early, never late). Not measured.
- A run whose current send never answers (a half-open connection): the heartbeat keeps it live and its dialog cannot be closed while processing, so its queued families hold in every tab until the fetch fails or the tab is reloaded. The function's own time limit should end it; I did not count it as a finding.
- Two tabs writing localStorage in the same few milliseconds (no lock): named by C6, C7 and C8; not counted.
- Motion: from code only.

## 7. What would raise each score to its bar (90, no category under 4)

- **Overview (79):** "Smart Family Payment" renamed (Consistency 4 -> 80); the section's own figures in the first screen of a closed month at 1280, renders at 768 and 1024 (Hierarchy and Responsive 5 -> 84.6); Bulk with the month's figure before Load (Navigation 5 -> 86.6); one case style for figure labels and the Close row in one column (Craft 5 -> 90.6).
- **Payments (80):** Minors 1 and 2 (Hierarchy 5 -> 83); Minor 3 (Accessibility 5 -> 84.4); Minors 4, 6 and 7 with suite cases (Functional 5 -> 87.4); every state at 390 rendered, Batch results included, and the amber wait seen at last (Responsive 5 -> 89); Minor 5 and the live intro cut to two sentences (Craft 5 -> 93).
- **Admin payroll (79):** the frame inset and the month on "Lessons behind this line" (Consistency 4 -> 80); a closed month at 390 (Responsive 5 -> 81.6); 90 needs Craft, Hierarchy and Functional judged at 5, which needs images of the lock, the differences panel and a closed month.
- **Teacher page (80):** the calendar's Held badge outline, "its" for one lesson, Export CSV under the statement on a phone, the page rendered at 390 and in dark mode; 90 needs three categories at 5, which only renders can show.
- **Reports (80):** years in the Checks scope line, a link from the Summary to Reports for the same month, a render of Checks at 1280 and 390.
