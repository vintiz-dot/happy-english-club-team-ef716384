Where I am / next step: R11-FINANCE Majors 1 and 2 and the Minors in my files are done and committed on `aurelia/c8-fin` (base `58633df9`); self-review of the whole diff done; every suite that reads these files passes; every changed .ts/.tsx parses. Not type-checked and not rendered (brief). Next: the lead type-checks, renders the URLs below at 1280 and 390, routes the three enrolment lines (Minor 5) to their owner, and sends "For the money gate" to the gate before pushing.

# C8-FIN status (finance: corrective round 8, R11-FINANCE)

Branch `aurelia/c8-fin`, cut from main `58633df9`. No price, sum, rpc, migration, close rule, booking, payload field or edge function changed. No hold was relaxed: every change below adds a hold, keeps one, or refuses a send.

## One line per item

| Item (R11) | Change | Files |
|---|---|---|
| **Major 1**: a live run's families not reached yet held nothing and read "the run stopped before this family" | (a) `runFamilyHolds(state, live)` **changed on purpose** (`familyPaymentGuard.ts`, was line 1137; suite case at old line 939 changed and marked): "queued" holds while its run is live (`live === true`). `runGoingNow(run, now)`: heard from within 2 minutes, or this tab's own run (`startBatchRun`'s runId), never once ended. `familiesHeldByRuns(runs, ids, month, now)` takes the time, and every caller passes it: the panel (`pendingFor`, `holdOf`, the forget toast), Record a family payment's press-time re-read, Batch's start check. `runHoldOf` says why (going / recorded / sent) for the words. (b) Words by life: while the run goes, queued reads "Not sent yet: the run will send it unless it is stopped." and sending "On its way now: its answer is added here."; the cut-run words only once it has ended (or this tab's own run was told to stop: its dialog closed, so it sends no family it has not reached). The intro says every family holds while it goes. The held family's sentence: "...a Batch Payment run still going in this browser has this family in it and no answer for it yet." (c) Batch reads the holds again before EACH family (`keptMeanwhile`: a payment kept in flight for that family and month by anyone, another kept run holding it, this tab's hold); such a family is not sent, is listed in Results ("not sent: a payment for it was started elsewhere while this run went ..."), its line in the run's record becomes "refused" (the run provably wrote nothing, so no tab reads it as about to be sent), and no Seal shows. (d) A run whose own page was paused 1:45 or more (a frozen tab, a sleeping laptop; other tabs stop counting it live at 2:00) sends no further family, keeps its record (ended) and says why ("not sent: this page was paused for about 2 minutes ..."). | `familyPaymentGuard.ts`, `PendingFamilyPayments.tsx`, `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `copy/finance.ts`, `family-payment-guard.test.mjs` |
| **Major 2**: a payment forgotten in one tab could be sent again from another tab's open dialog | `isKeptInFlight` / `forgottenSinceSent(storage, key, keptAtSend)`. Each resend touches the entry, then re-reads the store, and sends nothing when the key is no longer kept: the panel's Send again (item becomes "gone": "This payment was checked and forgotten in another tab: look in Recorded payments before sending it again.", only Recorded payments offered, still holding Record), Record a family payment's Retry (checked before the lookup and again just before the send; Retry goes, this tab's hold stays, the sentence in the held box and a toast), Batch's Retry (checked before the lookup and before each family's send; that family's Retry goes, its hold stays, its line says why). A payment never kept (storage refused at the send) keeps today's behaviour (`kept` false). The panel also listens for the in-flight store: a payment another tab forgets turns "gone" on its own, and a lookup about a key no longer kept does too. | `familyPaymentGuard.ts`, `PendingFamilyPayments.tsx`, `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, suite |
| Minor 3: bold "To be saved in the closing copy: 1" while closing is unavailable | While Close is blocked, the row is soft words, no figure: "None until every billed child is priced" (or "None until the Summary has read this month"). Unchanged when Close is offered. VI drafts. | `CloseMonthDialog.tsx`, `copy/finance.ts` (`CLOSE_DIALOG_WORDS`) |
| Minor 4: two identical filled "Check Recorded payments" buttons; "Record is off" three times | One filled Recorded link per month in the panel (the first drawn; later ones for that month are outline). Batch's reason is one "Record is off:" lead and one line per cause (the cause lines no longer start "Record is off:"). | `PendingFamilyPayments.tsx`, `BatchFamilyPaymentModal.tsx`, `copy/finance.ts` |
| Minor 5: the UTC-day suite scoped by file name | `school-month-stamps` now also reads every file in `src/` for a UTC day on a line that writes a money date (start_date, end_date, effective_*, occurred_at / occurredAt, due_date, paid_at) or in a file that writes through `money.run`. It finds exactly R11's three lines (admin's files, not mine): listed as ROUTED (no stale check, so the fix can land in either order); any new one fails. | `school-month-stamps.test.mjs` |
| Minor 6: "Figure unavailable from 2 scheduled lessons"; two styles | "2 lessons still scheduled; their amount is unavailable"; Projected's unavailable figure in Earned's quiet style; Held badges outline; Lost income's bracket left out when payroll sent no hours (no made-up "0 h"). | `pages/TeacherPayroll.tsx` |
| Minor 7: Nguyễn "Recorded." among "listed at the top ... said there" | Batch names a family a run RECORDED apart ("... was recorded by the run listed at the top of this dialog: check Recorded payments for November 2026, or set its amount to 0.") and one a live run has apart; the dialogs' held sentence for a run-recorded family says to check Recorded. | `BatchFamilyPaymentModal.tsx`, `copy/finance.ts`, `familyPaymentGuard.ts` |
| Minor 8 / brief item 4: captures showed the wrong state | Each state needs one parameter; what it depends on is implied (below). `&leftrun` with `&pending` defaults to 19 minutes ago (the run started 20 minutes ago). Batch's dialog carries `data-step`. | `preview/visual-ux/screens/c4fin.ts` |

## Preview: exact URLs, each at 1280 and 390 (no click needed)

Base `?screen=fin-periods&sub=summary&month=2026-11`. The step scripts finish within the shooter's 30 s virtual-time budget (Batch with `&paylimit=hard`: about 10 s).

R11 captures that showed the wrong state
1. `…&open=family&press=record`: amber "Not recorded yet: the server asked to wait." in the dialog and the toast (implies `&family=nguyen&confirm=1&paylimit=1`).
2. `…&open=batch&paylimit=hard`: Results, each family's line amber "Not recorded yet" (implies `&step=results`).
3. `…&open=batch&echo=1`: Configure, scrolled to the first family's "= 1.000.000 ₫" echo under its amount.

Major 1, a live run held
4. `…&open=family&leftrun=going&family=tran`: Gia đình Trần chosen, Record off: "Record is off for Gia đình Trần, November 2026: a Batch Payment run still going in this browser has this family in it and no answer for it yet."; the run lists Trần "Not sent yet: the run will send it unless it is stopped." and Phạm "On its way now: its answer is added here."; one filled Recorded link.
5. `…&open=batch&step=configure&leftrun=going`: one "Record is off:" lead; "Gia đình Phạm and Gia đình Trần are in a Batch Payment run for November 2026 still going in this browser, with no answer for them yet ..."; "Nguyễn family was recorded by the run listed at the top ..." (Minor 7); each held row says why under its name.
6. `…&open=batch&midrun=1`: Results; Trần under "Not sent in this run": "not sent: a payment for it was started elsewhere while this run went ..."; and no Seal.

Major 2, forgotten in another tab
7. `…&open=family&pending=notrecorded&forgotten=1`: the panel's Send again pressed after another tab forgot the payment: the item reads "This payment was checked and forgotten in another tab: look in Recorded payments before sending it again.", no Send again, Recorded link; the same sentence as a toast.
8. `…&open=family&press=record&answer=none&forgotten=1`: Record a family payment's Retry refused: the held box shows the sentence, Record "Record is off until Recorded is checked", no Retry.
9. `…&open=batch&answer=none&forgotten=1`: Batch Results: three "No answer" lines, each with the sentence; no Retry button.

Minors
10. `…&open=family&leftrun=mine&pending=notrecorded`: one filled "Check Recorded payments for November 2026" (the payments panel's), the run's link outline; the payment "sent at" 19 minutes ago, after the run's 20 (Minor 8's fixture fix).
11. `…&open=batch&step=configure&batchrun=going`: one "Record is off:" lead, one line per cause; Nguyễn named as recorded by the run.
12. `?screen=fin-periods&sub=summary&month=2026-10&closed=1&copy=lacks&priced=fail&open=close`: "To be saved in the closing copy" with "None until every billed child is priced", soft, no figure.
13. `?screen=c1-teacher-payroll&earned=none`: Projected caption "N lessons still scheduled; their amount is unavailable" (when the function sent no projected amount), both unavailable figures quiet; Held badges outline.

## For the money gate (client side; nothing server side)

Holds only grow. A Batch run's not-yet-answered families now hold Record in every tab of the browser while the run's heartbeat is fresh (2 minutes), and Batch re-reads the in-flight store, the other kept runs and this tab's holds before each family, sending nothing for one held meanwhile. A run whose own page was paused for 1:45 or more stops before its next family. Every resend of an existing key (the panel's Send again, both Retries) now re-reads the store just before it goes and sends nothing when the key was forgotten in another tab; a payment never kept (storage refused) behaves as before. What is sent is unchanged (the seven fields and the key; the new `kept` flag lives beside the body, never in it). One new write to the kept-run store: a family left out mid-run is marked "refused" (an existing state; older builds read it). No hold is lifted anywhere new: a payment found forgotten stays listed as "gone" and keeps holding Record in that dialog until Recorded is checked or the dialog is opened again.

## Self-review (the whole diff `58633df9..HEAD`, read hunk by hunk for anything that could record, hold or forget a payment wrongly)

- Record / send: no payload change (suite section 44 asserts no `kept` in either body); every new path returns before a send, none adds one.
- Holds: `runFamilyHolds` adds "queued while live"; `familiesHeldByRuns` without a time would read as not live (the old answer), and every caller passes one. A stopping run of this tab still holds its queued families until it ends (only its words change). "gone" items are not settled, so they hold.
- Forget: nothing new forgets. The forget button is refused on a "gone" item; `touchInFlight` never re-creates a forgotten key (suite).
- Order of the Major 2 check: touch first, then read, so a forget in another tab after the read sees a fresh send and is refused as "still on its way".
- Batch's skip marks the run's family "refused" (holds nothing by itself); what holds the family is the payment or run found, which holds in its own right.
- Known limits: localStorage has no lock, so a forget and a resend in two tabs within the same few milliseconds can still cross (as C6/C7 noted for the run store). A family recorded by hand in another tab AND answered before Batch's start check leaves no trace in the browser; the server's leftover refusal ("is more than the family owes ... the screen did not say where it goes") is what stops a stale amount then.

## Suites run here

`family-payment-guard` 533 passed (C7: 472; new sections 42-46; the C6/C7 assertions C8 changes, each marked "C8 (changed on purpose)"); `family-payment-retry-key` 81; `family-payment-tx` 26; `money-write-paths` 20; `money-format` 40; `school-month-stamps` 34; `teacher-payroll-totals` 20; `month-roster` 42; `owing-month` 53; `teacher-pages-c1` 117; `payroll-rows` 79; `approvals-lib` 50; `node scripts/finance-reception-navigation.test.mjs` 2 passed (it bundles the real Finance tab, so a missing export in these files would fail it). Every changed .ts/.tsx passes `c10-parse-check`. Not run (brief): tsc, vite, bun (`scripts/functionError.test.ts` reads both dialogs' invoke lines, unchanged), `run.mjs`.

## Needs the lead

1. Type-check and render the URLs above at 1280 and 390.
2. R11 Minor 5, admin's files (not edited here): replace each with `todayKey()` from `@/lib/date`, then delete its line from `ROUTED` in `scripts/pgtest/school-month-stamps.test.mjs`:
   - `src/components/admin/EnrollmentManager.tsx:150` `start_date: startDate || new Date().toISOString().split("T")[0],` -> `start_date: startDate || todayKey(),`
   - `src/components/admin/EnrollmentManager.tsx:220` `end_date: new Date().toISOString().split("T")[0]` -> `end_date: todayKey()`
   - `src/components/admin/EnrollmentRequestsManager.tsx:164` `start_date: new Date().toISOString().split("T")[0]` -> `start_date: todayKey()`
3. Not done, other portals' files (R11 Minor 9, unchanged): `pages/Tuition.tsx` "Smart Family Payment"; `useCheckProblems.ts` months without years; `TeacherPayrollCalendar.tsx` filled Held badges. Also left: Finance Summary's Title Case labels ("Total Collected", "Total Expected Revenue", "Teacher Salary", "Excused Loss"): the same words are quoted in sentences in `copy/finance.ts` and `copy/payrollReports.ts`, so they should change together in one pass.
4. Not done on purpose (R11 Minor 6, last part): showing the function's own `totalAmountProjected` in an open month when Earned is missing. It changes which figure the teacher sees (`teacherPayrollView.ts`, the TCH mapping and its suite), so it is for the money gate and the TCH owner, not a wording fix.
5. `PREVIEW_SCREENS.md` (shared): the new parameters are listed in `c4fin.ts`'s header and above; add rows if wanted.
6. No lead-only file was edited.
