Where I am / next step: all seven items done and committed on `aurelia/c7-fin` (base `208b345d`); self-review of the whole diff done; every suite that reads these files passes; every changed .ts/.tsx parses. Not type-checked and not rendered (brief). Next: the lead type-checks, renders the URLs below at 390 and 1280, and sends the money-adjacent lines ("For the money gate") to the gate before pushing.

# C7-FIN status (finance: corrective round 7, R10-FINANCE Minors)

Branch `aurelia/c7-fin`, cut from main `208b345d`. No price, sum, rpc, migration, close rule, booking, payload field or edge function changed. `smart-family-payment` was not touched (its wait answer still waits for the owner's deploy).

## One line per item

| Item (R10) | Change | Files |
|---|---|---|
| 1. Receipt date was the UTC day (Minor 1) | Both family dialogs default the receipt date to `todayKey()` (Hanoi), and move an UNTOUCHED date on when opened on a later day (a tab left open overnight kept yesterday: Single reset it only at close, Batch never). Same fix in every finance file that stamped "today" in UTC: the unused `FamilyPaymentModal` (2), `AssignDiscountModal` effective-from default (2), `EditEnrollmentDiscountModal` (device day -> `todayKey()`), `StudentDiscountsTab` (End discount's "yesterday" -> Hanoi yesterday via `nowBangkok()`; the status label's "today"). What is sent is still the field as shown (`new Date(field).toISOString()`, unchanged). Suite: `school-month-stamps` section 4 scans every payment/finance file (by name and folder: 60+ files, asserted not empty) for `toISOString().slice(0, 10)` / `.substring(0, 10)` / `.split("T")[0]`; allow-list with reasons, which fails if an allowed line disappears (`monthRoster.ts` month end built with `Date.UTC`; `payHistory.ts` `addDays`, UTC on purpose and a Deno mirror pair); plus both dialogs' `todayKey` wiring and unchanged payload. | `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `FamilyPaymentModal.tsx`, `discount/AssignDiscountModal.tsx`, `discount/EditEnrollmentDiscountModal.tsx`, `discount/StudentDiscountsTab.tsx`, `scripts/pgtest/school-month-stamps.test.mjs` |
| 2. A cut payment listed twice with two answers (Minor 2) | A run's family keeps the key of the payment it sent (`KeptRunFamily.key`, written with "sending"; optional, lower case, a malformed one is dropped and never drops the run). The panel lists that payment once: the run's line says "Sent, and listed with the payments above: its answer is there." while the same key is listed above. The answer reaches the run (`answerRunFamilyByKey`, only for a family still "sending"/"unknown", never overwriting an answer, never touching the heartbeat): a lookup or Send again that says **recorded** writes "recorded" (still holds until Recorded is checked, as every run-recorded family does); a **forget** writes "not recorded" (no hold) ONLY on the server's answer asked at the press, 10+ minutes after the last send. So a forget of an entry a run awaits now asks the server first, like the sender's young entry (a lookup, writes nothing). "Recorded and deleted since" leaves the run's line as it is. The forget toast says "Record stays off" from the runs as kept now. The run's "refused" words are now true of both cases: "Not recorded: nothing was written for it." | `familyPaymentGuard.ts`, `PendingFamilyPayments.tsx`, `BatchFamilyPaymentModal.tsx` |
| 3. Why Record is off was out of view at 1280 (Minor 3) | Batch Configure: the reason moved out of the scrolled list to right above the footer (`#batch-family-record-off`, `role="status"`, still `aria-describedby` from Record), and Record reads "Record is off" with no figure while a hold or a run keeps it off. Record a family payment: the held family's sentence sits straight under the Family select, before the two month fields. | `BatchFamilyPaymentModal.tsx`, `SmartFamilyPaymentModal.tsx`, `copy/finance.ts` (`recordOff` + VI) |
| 4. The kept run's words (Minor 4) | `FAMILY_PAYMENT_LEFT_RUN.intro(month, at, byOther, life)`: ended -> "The dialog was closed or left before it showed what each payment came to."; heard from elsewhere within 2 minutes -> "It is still going in another tab of this browser, or that tab was closed in the last 2 minutes."; this tab's own run keeps `liveHere`. `liveElsewhere` no longer repeats "still going in another tab". VI drafts for each. | `familyPaymentGuard.ts`, `PendingFamilyPayments.tsx` |
| 5. The 10-minute clock ignored 429 waits (Minor 5) | Every attempt after a 429 wait records itself first: Batch's `sendWithPace(..., key)` (first sends and Retry) and the panel's `paced(..., resend = true)` for Send again (`touchSent`: the store and the panel's own copy). A lookup records nothing. | `BatchFamilyPaymentModal.tsx`, `PendingFamilyPayments.tsx` |
| 6. Capturable states (Minor 6) | `&ago` defaults to 5 minutes (the young case: Send again, no forget); `&leftrun` + `&pending` makes the kept payment Phạm's, under the key the run kept; `&leftrun=going`; `&press=record`; `&paylimit=hard`; `&batchrun=going` now keeps its run record (R10 section 3: the sentence pointing to the run list pointed at nothing); `c1-teacher-payroll&earned=none`. URLs below. | `preview/visual-ux/screens/c4fin.ts`, `c1finpayrep.ts` |
| 7a. System words (Minor 7) | Ownerless entry: "Sent from this browser before payments were kept per admin, so Send again is not offered." A function's sentence is SHOWN with its months in words (`monthsInWords`: "for 2026-11" -> "for November 2026"; a full date untouched) in both dialogs' boxes and toasts, Batch's results and the panel's notes; it is still READ raw (`readFamilyPaymentError`, `KNOWN_REFUSALS`). Close dialog: "Left as they are unless you tick Re-close"; "could not be priced and is not in the month's closing copy" (and the Summary's two sentences); the blocked Re-close option has no warning sign and a soft label. | `familyPaymentGuard.ts`, both dialogs, `PendingFamilyPayments.tsx`, `CloseMonthDialog.tsx`, `copy/finance.ts` |
| 7b. Batch amounts ungrouped (Minor 8) | Under each amount field, "= 1.000.000 ₫" (`Money`, from the same `amountIn` Record sends), tied to the field by `aria-describedby`. Display only. | `BatchFamilyPaymentModal.tsx` |
| 7c. "Carry into Nov 2026" (Minor 9, the finance part) | "Carry into November 2026" (button label only; the reason it writes is unchanged). | `payroll/PayrollMonthLock.tsx` |

## For the money gate (client side; nothing server side)

- Default dates that end up in writes, all now Hanoi's day instead of UTC's: the family dialogs' receipt date (`payments.occurred_at`), Assign discount's effective-from, Edit enrolment discount's from-date (was the device's day), and End discount's effective-to (Hanoi yesterday; it was the UTC slice of the device's yesterday, i.e. the day before that between 00:00 and 07:00 Hanoi). Same fields, same shape; only the pre-filled value. Every one stays visible and editable except End discount's, which the confirm dialog words as "yesterday".
- `hec.family-payment.batch-runs`: each run family may now carry `key` (the payment's retry key, which the in-flight entry already holds). An older build ignores it (and drops it on its next write); a malformed one is ignored, never dropping a run.
- A second writer of that store from other tabs: `answerRunFamilyByKey` (recorded, or not recorded after a fresh "not recorded" at a forget). It only changes "sending"/"unknown". The read-modify-write race on the shared key is the one C6 recorded; its worst case is a reverted mark, and every family it could un-hold is still held by its own in-flight entry.
- A forget of an entry a kept run awaits now asks the server first (a lookup, writes nothing).
- Every resend after a 429 wait writes `lastSentAt` (no new field).

## Preview: exact URLs (no click needed); each at 390 and 1280

Base `?screen=fin-periods&sub=summary&month=2026-11`.

Record a family payment
1. `…&open=family&pending=notrecorded`: the young case (sent 5 minutes ago): "Not recorded under its own reference." + the Send-again truth; Check Recorded and Send again; no forget.
2. `…&open=family&pending=other`: "Sent by another admin at HH:MM.", "it can be forgotten here from HH:MM"; `…&pending=other&ago=15`: "I have checked: forget this".
3. `…&open=family&pending=notrecorded&ago=15`: "It was not recorded: forget it".
4. `…&open=family&pending=legacy`: "Sent from this browser before payments were kept per admin, so Send again is not offered."
5. `…&open=family&family=nguyen&pending=notrecorded` (and `&pending=other`): the hold sentence straight under the Family select, in the first screen at 1280; Record "Record is off: a payment for this family is listed above".
6. `…&open=family&family=nguyen&confirm=1&press=record&paylimit=1`: amber "Not recorded yet: the server asked to wait." in the dialog and the toast.
7. `…&open=family&leftrun=mine&pending=notrecorded`: Gia đình Phạm's 1.000.000 ₫ listed once (in the payments, with the server's answer); the run's Phạm line "Sent, and listed with the payments above: its answer is there."; the intro ends "…before it showed what each payment came to." (no "still going").
8. `…&open=family&leftrun=going`: "It is still going in another tab of this browser, or that tab was closed in the last 2 minutes." and no "clear".
9. `…&open=family&leftrun=mine`, `&leftrun=other`, `…&pending=unknown`, `&pending=aged`, `&pending=recorded`: unchanged states, wanted at 390 (R10 section 6).

Batch Payment
10. `…&open=batch&step=configure&pending=notrecorded`: the reason right above Back / "Record is off" (no figure), in view at 1280; under each amount "= 1.000.000 ₫".
11. `…&open=batch&step=configure&batchrun=going`: "A Batch Payment run is still finishing in this tab" at the top, the run listed as "still going in this tab", the run's reason above Record.
12. `…&open=batch&step=configure&leftrun=mine`: Nguyễn and Phạm held, Trần not; the reason above Record.
13. `…&open=batch&step=results&big=1` at 390: "33.000.000 ₫" whole.
14. `…&open=batch&step=results&paylimit=hard`: each family's result amber "Not recorded yet" after three 1-second waits (about 12 s).
15. `…&open=batch&step=results&read=fail`: unchanged.

Close dialog
16. `?screen=fin-periods&sub=summary&month=2026-10&closed=1&copy=lacks&priced=fail&open=close`: "Left as they are unless you tick Re-close", "…could not be priced and is not in the month's closing copy…", the blocked Re-close option soft, no warning sign.

Teacher and payroll
17. `?screen=c1-teacher-payroll&earned=none`: Amount Earned "Figure unavailable" (quiet, body size) on the first screen, this month.
18. `?screen=c1-payroll-months`, last month (closed, corrected after the close): "Carry into <Month YYYY>" in full.

## Self-review (the whole diff, read hunk by hunk for anything that could record, hold or forget a payment wrongly)

- Payload: both dialogs still send the same seven fields and the key (suite section 9); the date is the field as shown.
- Holds only grew or were made true: the run's hold is lifted only by a fresh "not recorded" at a forget, 10+ minutes after the last send (final for that key); "recorded" keeps holding; "deleted" changes nothing; a malformed key never drops a run.
- Forget: the existing gates (`mayForgetInFlight` before and after the fresh answer) are unchanged; the sender's young entry still needs a fresh "not recorded".
- 429: the resend after a wait records `lastSentAt` BEFORE it goes; a lookup does not.
- Display only: the reason's position, "Record is off", the amount echo, `monthsInWords`, the Close words, the Carry label.

## Suites run here

`family-payment-guard` 472 passed (C6: 427; new sections 35-41, and the C6 assertions this changed, each marked "C7 (changed on purpose)"); `school-month-stamps` 32 (new section 4); `family-payment-retry-key` 81; `family-payment-tx` 26; `money-write-paths` 20; `money-format` 40; `owing-month` 53; `month-roster` 42; `payroll-rows` 79; `teacher-payroll-totals` 20; `approvals-lib` 50; `node scripts/finance-reception-navigation.test.mjs` 2 passed. Every changed .ts/.tsx passes `c10-parse-check`. Not run (brief): tsc, vite, bun (`scripts/functionError.test.ts` reads both dialogs; its parts are unchanged code), `run.mjs`.

## Needs the lead

1. Type-check and render the URLs above.
2. `KNOWN_ISSUES.md` (lead's file): R10 asks for a row for `smart-family-payment`'s pending deploy (built in C6, live is v11; A39 reads as if v11 were the end of it). Suggested (the next free number on main is A43): "A43 (open): smart-family-payment's calculate-tuition wait answer (C6) is built and tested, not deployed (live v11): until it is, a calculate-tuition 429 reads as the red 'could not be read'. Deploy after the money gate's yes: version 12, POST without a token answers 401."
3. `PREVIEW_SCREENS.md` (shared): the URLs above are listed here only; add the rows if wanted (`&ago` default now 5, `&press=record`, `&paylimit=hard`, `&leftrun=going`, `c1-teacher-payroll&earned=none`).
4. Not mine, still open from R10 Minor 9 (other portals' files): `pages/Tuition.tsx:151` "Smart Family Payment"; `useCheckProblems.ts:196, 202` months without years; filled Held badges (`TeacherPayroll.tsx:513, 535`, `TeacherPayrollCalendar.tsx:171, 235`); Lost Income's "0 h" fallback; Title Case labels on the teacher page.
5. No lead-only file was edited.
