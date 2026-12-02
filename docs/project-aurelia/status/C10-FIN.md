Where I am / next step: R13-FINANCE Major 1 and Minors 2, 3, 4, 5, 6, 7 (except the TextLink arrow), 8 and two carried Minor 9 lines are done and committed on `aurelia/c10-fin` (base `d038e267`), with suite sections 54-58 of `family-payment-guard` (the Record check fails on the old file, shown below) and an address for every state changed. Self-review of the whole diff done; every named suite passes; every changed .ts/.tsx parses. Not type-checked and not rendered (brief). Next: the lead type-checks, renders the shot lines below, and sends "For the money gate" to the gate before pushing.

# C10-FIN status (finance: corrective round 10, R13-FINANCE)

Branch `aurelia/c10-fin`, cut from main `d038e267`. No price, sum, rpc, migration, close rule, booking, payload field or edge function changed. No hold was relaxed: Record a family payment now refuses a send it used to make (a balance that moved), and Record and both Retries wait out a time the server named; every new hold lifts by itself (a fresh read, the server's time) or by a person (Recorded, Read again).

## One line per item

| Item (R13) | Change | Files |
|---|---|---|
| **Major 1** (money): Record a family payment sent against the balance read when the family was chosen | At Record, after the synchronous checks, the dialog reads the family again exactly as it did when the family was chosen (`readFamilyAgain`: the `students` read, then calculate-tuition through `readChildBalances` with the shared pause; no new call, `functions.invoke` still appears once). That read is the ONE await before the send. Then, synchronously and in C8's order: the stop (dialog gone; the family, the month or the form changed during the read: "Nothing was sent ... Press Record again."), the holds read again (this tab's guard, a payment kept in flight, a Batch run), then `familyBalanceSince(shown, fresh)`. Anything but "same": nothing is sent, the amount typed stays, the shown balances become the ones just read, and an amber box (`data-family-balance-moved`) says "Nothing was sent: the balance changed" / "The family's balance changed after it was chosen (2.600.000 ₫ then, 1.600.000 ₫ now). A payment recorded elsewhere may have changed it, or a lesson or discount change; the balances below are as they are now. If this payment is already in Recorded payments, do not record it again." with the Recorded link (with the family's name for a screen reader) and **Read the balances again**; "unread" says so in its own words. The toast says check Recorded once. The body is the old literal, field for field (the suite's seven-field check is unchanged), built after the check from the press's own values; `fresh` and `since` never reach it. A press-at-a-time ref stops a second press (Enter) during the read. The button says "Reading the balance again…" then "Recording...". | `SmartFamilyPaymentModal.tsx`, `copy/finance.ts` |
| Minor 2: tiles left out "Not sent by this run"; "Not recorded" / "Not recorded yet" alike | A tile "Not sent by this run" (only when there is one); the wait tile is "Asked to wait" with its clock; "No answer" is the strongest (its icon, a tinted card). 3 tiles: three across; 4: 2 x 2 / 4; 5: 2 per row / 5. | `BatchFamilyPaymentModal.tsx`, `copy/finance.ts` |
| Minor 3: Retry and Done both filled | Done is the outline whenever Retry or the resend is offered (one filled primary: Retry, else the resend, else Done). | `BatchFamilyPaymentModal.tsx` |
| Minor 4: a balance that moved blamed on a payment | Batch's rows and Record's box: "A payment recorded elsewhere may have changed it, or a lesson or discount change." Not done (needs the gate): reading calculate-tuition's `siblingState: "unresolved"` answer as not read. | `copy/finance.ts` |
| Minor 5: waits never said when they end | Record a family payment keeps the 429's `retryAfter`: the amber box counts down "You can record it again in 18 s." then "You can record it again now."; Record (and Enter) waits for it; start and end said once. Both Retries' lookup asked to wait: the sentence no longer says "Retry once the wait is over"; under it "You can retry in N s." then "You can retry now."; Retry waits for it; said once. Single's held box says it in amber, not a grey caption. Batch's waiting block words its reason from the rows (`isLimitWait`: the payment limit, a balance still being calculated, or both); a waiting row says only "Asked to wait." beside its clock, plus the function's sentence only when it says more than the block. | `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `familyPaymentGuard.ts`, `copy/finance.ts` |
| Minor 6: "until Recorded payments is checked" untrue; the clock said twice | The kept run's intro (unsure): "This computer's clock was changed while it went, so whether it is still going cannot be told. Its families hold Record until Recorded payments for November 2026 is checked; the ones it has not sent are let go at 15:54, when it is clearly over." (15:54 = its heartbeat + 2 minutes, from the panel). The held sentence no longer explains the clock: "Record is off for Gia đình Trần, November 2026: the Batch Payment run listed at the top of this dialog has it in it with no answer, and may still send it. Check Recorded payments for November 2026." The guard's comment on `runBeatAhead` corrected. C9-FIN.md's "Nothing is let go until a person checks" is wrong for the queued families of an ahead run (left as C9 wrote it; corrected here). | `familyPaymentGuard.ts`, `PendingFamilyPayments.tsx` |
| Minor 7: phone craft in Batch Results | Below `sm` the amount sits under the family's name (results and left-out rows); short labels "Send 3 again" / "Retry 3 with no answer". Not done: the Recorded link's arrow as an inline icon (`components/aurelia/TextLink`, lead-only). | `BatchFamilyPaymentModal.tsx`, `copy/finance.ts`, `familyPaymentGuard.ts` |
| Minor 8: Batch's no-answer block promised a send | The block is a lead ("3 payments got no answer and may have been recorded.") and one of three: Retry offered (the old words, "before sending them again ... or a Retry below has settled them"), no Retry ("If a payment is in Recorded payments for November 2026, do not enter it again. This dialog will not send ..."), every one forgotten in another tab ("Another tab has checked and forgotten them, so none was sent again. Check Recorded payments for November 2026 from each row."). | `BatchFamilyPaymentModal.tsx`, `copy/finance.ts` |
| Minor 9 (captures) | Payroll screens from the address alone: `c1-payroll-closed`, `-refused`, `-readonly` (relative to today, like `c1-payroll-months`), `&open=close` / `&open=reopen` press the lock's buttons; Record's balance state `&open=family&balance=moved`. Shot lines below. | `c1finpayrep.ts`, `c4fin.ts` |
| Minor 10 / carried Minor 9 lines in finance files | The Checks scope line names years ("bills for December 2026 and November 2026"); the Summary's labels in one case style ("Total collected", "Total expected revenue", as "Outstanding, net of credit"), copy references updated. | `useCheckProblems.ts`, `FinanceSummary.tsx`, `copy/finance.ts` |

## Shot lines (for `c14-shoot.mjs`; `area name WxH query [zoom] [wait=ms]`)

```
finance c10-family-balance-moved-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=family&balance=moved 1 wait=12000
finance c10-family-balance-moved-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=family&balance=moved 1 wait=12000
finance c10-family-balance-moved-dark-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=family&balance=moved&theme=dark 1 wait=12000
finance c10-family-press-record-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=family&press=record
finance c10-family-press-record-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=family&press=record
finance c10-family-lookuplimit-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=family&press=record&answer=none&lookuplimit=1 1 wait=12000
finance c10-family-lookuplimit-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=family&press=record&answer=none&lookuplimit=1 1 wait=12000
finance c10-family-leftrun-ahead-tran-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=family&leftrun=ahead&family=tran
finance c10-family-leftrun-ahead-tran-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=family&leftrun=ahead&family=tran
finance c10-batch-configure-leftrun-ahead-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=batch&step=configure&leftrun=ahead 1 wait=10000
finance c10-batch-configure-leftrun-ahead-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=batch&step=configure&leftrun=ahead 1 wait=10000
finance c10-batch-paylimit-hard-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=batch&paylimit=hard 1 wait=25000
finance c10-batch-paylimit-hard-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=batch&paylimit=hard 1 wait=25000
finance c10-batch-paylimit-hard-dark-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=batch&paylimit=hard&theme=dark 1 wait=25000
finance c10-batch-balance-moved-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=batch&balance=moved 1 wait=15000
finance c10-batch-balance-moved-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=batch&balance=moved 1 wait=15000
finance c10-batch-midrun-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=batch&midrun=1 1 wait=15000
finance c10-batch-midrun-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=batch&midrun=1 1 wait=15000
finance c10-batch-lookuplimit-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=batch&answer=none&lookuplimit=1 1 wait=15000
finance c10-batch-lookuplimit-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=batch&answer=none&lookuplimit=1 1 wait=15000
finance c10-batch-forgotten-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=batch&answer=none&forgotten=1 1 wait=15000
finance c10-batch-forgotten-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=batch&answer=none&forgotten=1 1 wait=15000
finance c10-summary-768 768x1024 screen=fin-periods&sub=summary&month=2026-11
finance c10-close-dialog-1280 1280x900 screen=fin-periods&sub=summary&month=2026-11&open=close
finance c10-close-dialog-390 390x844 screen=fin-periods&sub=summary&month=2026-11&open=close
finance c10-summary-closed-1280 1280x900 screen=fin-periods&sub=summary&month=2026-10&closed=1
finance c10-payroll-open-1280 1280x900 screen=c1-payroll-months
finance c10-payroll-open-390 390x844 screen=c1-payroll-months
finance c10-payroll-closed-1280 1280x900 screen=c1-payroll-closed
finance c10-payroll-closed-768 768x1024 screen=c1-payroll-closed
finance c10-payroll-closed-390 390x844 screen=c1-payroll-closed
finance c10-payroll-closed-dark-1280 1280x900 screen=c1-payroll-closed&theme=dark
finance c10-payroll-close-dialog-1280 1280x900 screen=c1-payroll-months&open=close
finance c10-payroll-close-dialog-390 390x844 screen=c1-payroll-months&open=close
finance c10-payroll-reopen-1280 1280x900 screen=c1-payroll-closed&open=reopen
finance c10-payroll-refused-1280 1280x900 screen=c1-payroll-refused
finance c10-payroll-readonly-1280 1280x900 screen=c1-payroll-readonly
finance c10-payroll-period-unknown-1280 1280x900 screen=c1-payroll-period-unknown
finance c10-payroll-lines-failed-1280 1280x900 screen=c1-payroll-lines-failed
finance c10-payroll-failed-1280 1280x900 screen=c1-payroll-failed
finance c10-checks-three-1280 1280x900 screen=admin-reports&view=checks
finance c10-checks-three-390 390x844 screen=admin-reports&view=checks
finance c10-checks-three-dark-1280 1280x900 screen=admin-reports&view=checks&theme=dark
finance c10-checks-none-1280 1280x900 screen=admin-reports&view=checks&problems=0
finance c10-checks-cannot-run-1280 1280x900 screen=c1-checks-cannot-run
finance c10-checks-cannot-run-390 390x844 screen=c1-checks-cannot-run
finance c10-checks-incomplete-none-1280 1280x900 screen=c1-checks-incomplete-none
finance c10-teacher-payroll-390 390x844 screen=c1-teacher-payroll
finance c10-teacher-payroll-dark-1280 1280x900 screen=c1-teacher-payroll&theme=dark
finance c10-teacher-profile-payroll-1280 1280x900 screen=c1-teacher-profile-payroll
```

What each shows (expected): balance-moved: Gia đình Trần, both children at 400.000 ₫ (as read now), amount 1.300.000 ₫ as typed, the box "(1.300.000 ₫ then, 800.000 ₫ now)" in view, Record live again. press-record: the amber "Not recorded yet" box with "You can record it again in N s." (about 13 s left at 7 s), Record off. lookuplimit (family): the held box, the amber lookup sentence, "You can retry now." (the server's time is 1 s). leftrun-ahead: the intro "... let go at HH:MM, when it is clearly over." (an hour and 2 minutes from the capture) and the short held sentence. batch-configure-leftrun-ahead: the same panel in Batch Configure with "Record is off" lines (the state R13 asked for). paylimit-hard: tiles Recorded / Not recorded / Asked to wait (with its clock) / No answer, 2 x 2 at 390; rows "Asked to wait." only; Done outline; "Send 3 again" at 390. balance-moved and midrun (Batch): a fifth tile "Not sent by this run" = 1. lookuplimit (Batch): Retry filled, Done outline, the note "You can retry now.". forgotten: the block "3 payments got no answer ... Another tab has checked and forgotten them, so none was sent again." The payroll and Checks screens: the states listed in `c1finpayrep.ts`'s header. The payroll screens count months from the capture's own today (Hanoi), as `c1-payroll-months` always has.

## For the money gate (client side; nothing server side)

Record a family payment now reads the chosen family's balance from the server again at the press (the same students read and calculate-tuition read it made when the family was chosen, no new call) and sends nothing when the family's children or any child's debt or credit differ from what it showed, or cannot be read again: the rule and the function Batch Payment has used since C9 (`familyBalanceSince`). Between that read and the send there is exactly one await, the read itself; after it, synchronously, the dialog stops if it was closed or the family, month or payment was changed meanwhile, re-reads this tab's holds, the payments kept in flight and the Batch runs, and only then compares the balance. It never changes an amount or the body: what is sent is the same seven fields and the key, built from the press's own values after the check. When the balance moved, the shown balances become the ones just read and the dialog says then and now with the Recorded link; a second press is the admin's choice and goes against the new balance (as reopening Batch does). What remains is a payment recorded in the second between the read and the send, where the server's leftover refusal stays the backstop. Separately, Record and both Retries now wait out the server's own `retryAfter` before they can be pressed again (nothing is sent during it), and Batch's Results, words and tiles changed only in what they say.

## Self-review (the whole diff `d038e267..HEAD`, hunk by hunk, for anything that could record, hold or forget a payment wrongly)

- Record / send: the only send path changed is Record a family payment's first press. Its payload literal is unchanged and built after the new checks from the same closure values as before; `leftoverHandling` comes from the balances shown, which "same" proves equal to the server's now. The fresh read feeds only `familyBalanceSince`, the shown list and the words (suite: `fresh`/`since` absent from the payload). No new call to smart-family-payment; calculate-tuition is read through the existing reader (its saves are Configure's own, as R13 judged for Batch).
- Order: one await between the read and the send (suite counts it, and the check fails on `d038e267`'s file: 7 of 8 cases, below). Everything after the read is synchronous: stop, holds, balance, keep, send.
- Holds: none relaxed. New refusals: a moved or unread balance (no hold is written for it: nothing was sent, so nothing is in doubt; a person reads the words); Record during the server's wait; Retry during the lookup's wait. The heldMeanwhile path refreshes this tab's holds from storage (it can only add). Minor 6 changed words only; `runQueuedHolds` / `runHoldOf` are untouched.
- Forget: nothing new forgets. The Recorded link in the new box is the existing `checkRecorded` (the same release every Recorded link in the dialog makes).
- The press-at-a-time ref is cleared in `finally`, so a thrown read or send cannot leave Record dead.
- Batch: Results only (tiles, words, a Retry countdown that disables Retry, phone layout). `retryUnclear` gains one early return while the countdown runs; the resend and the run are unchanged.
- Known limits: (a) the second between the read and the send; (b) a balance that moved for another reason also stops the press (safe; the words say "may" and name the causes); (c) a press now costs one calculate-tuition read per child (the desk's shared 30 a minute); (d) calculate-tuition's `unresolved` sibling answers are still compared as figures (R13 Minor 4's gate question, not done); (e) localStorage has no lock (C6-C9).

Old-file check (`scratchpad c10fin-oldfile-check.mjs`, the suite's own `recordReadsBalanceAgain` over `git show d038e267:src/components/admin/SmartFamilyPaymentModal.tsx`): FAIL read-in-press, FAIL one await, FAIL order, FAIL nothing-sent branch, PASS payload-untouched (trivially), FAIL same read, FAIL press values, FAIL one press at a time. The suite also asserts the check fails on the current file with the read cut out.

## Suites run here

`family-payment-guard` 641 passed (C9: 607; new sections 54-58; every earlier assertion this round changes is marked "C10 (changed on purpose)"); `family-payment-retry-key` 81; `family-payment-tx` 26; `money-write-paths` 20; `money-format` 40; `school-month-stamps` 40; `teacher-payroll-totals` 20; `owing-month` 53; `month-roster` 42; `node --test scripts/finance-reception-navigation.test.mjs` 2 passed (twice; its first run, straight after the other suites on a loaded machine, timed out in `openTab` and passed on both reruns). No other suite reads the changed files (`grep` over `scripts/`). Every changed .ts/.tsx passes `c10-parse-check`. Not run (brief): tsc, vite, bun (`scripts/functionError.test.ts` reads both dialogs' invoke lines, unchanged), `run.mjs`.

## Needs the lead

1. Type-check and render the shot lines above.
2. Lead-only or other portals' files, not done here: the Recorded link's arrow as an inline icon (`components/aurelia/TextLink`, R13 Minor 7); "Smart Family Payment" on the Tuition page (`pages/Tuition.tsx`, shared with Family); the teacher page's "its" for one lesson and the calendar's filled Held badge (`TeacherPayroll.tsx`, `TeacherPayrollCalendar.tsx`, teacher portal); "Lessons behind this line" opening the selected month needs `TeacherProfile.tsx` to read `?month=` (admin people portal; the link would then add `&month=`).
3. Not done (finance, needs the gate or larger than a Minor): reading an `unresolved` calculate-tuition answer as not read (R13 Minor 4's second half); `stopping` written into the kept run; the live run's four-sentence intro; the Close row in one column; a Summary link to Reports for the same month.
4. `PREVIEW_SCREENS.md` (shared): the new parameters and screens (`&open=family&balance=moved`, `c1-payroll-closed|refused|readonly`, `&open=close|reopen` on payroll) are in the fixtures' headers and above.
5. No lead-only file was edited.
