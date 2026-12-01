Where I am / next step: done. Every R7-FINANCE item in my files is written and committed on `aurelia/c4-fin` (base `1bc496e1`); code-review (medium) ran and its 7 findings are fixed. Suites pass (see the end). Not type-checked and not rendered in a browser (shared machine); the preview addresses were rendered in JSDOM over the preview's fake client (scratch check, outside the repo) and each reached its state. Next: the lead type-checks, renders the URLs below at 390 / 768 / 1024 / 1280 with reduced motion, and passes the money-gate note on.

Correction (C5, R8-FINANCE section 3): after this round the lead moved the in-flight record from sessionStorage to **localStorage** (`04363938`, `inFlightStorage()`); "this tab's sessionStorage" below (Major F3 and the money-gate note) describes the C4 build, not what shipped. Since C5 each entry also has an owner (the admin who sent it), Send again is offered for 30 minutes only, and entries are dropped after 3 days: see `status/C5-FIN.md`.

# C4-FIN status (finance: corrective round 4, R7-FINANCE)

## One line per finding

| Finding | Change | Files |
|---|---|---|
| Major F1: the title broke letter by letter at 1024 | The Finance header's actions sit on their own row under the title at every width (`actionsPlacement="below"`, the prop PageHeader already has). The title and its one-line description get the full measure at 768, 1024 and 1280. The shared `PageHeader.tsx` is untouched. | `tabs/FinanceTab.tsx` |
| Major F2: a failed balance read shown as settled | `supabase.functions.invoke` resolves `{ error }`; both dialogs now read every child through one reader (`readFamilyBalances.ts` over the pure `src/lib/familyBalanceRead.ts`): `{ error }`, an answer without a finite `carry.carryOutDebt`, or a 429 after every wait is a FAILED read with its reason, never 0. Record a family payment: the child says "Balance not read" (warn badge, why, the function's sentence, Read again for that child); no family total ("Unavailable: one child's balance could not be read"), no Settle All, no preview, and Record is off with the reason (`aria-describedby`) until every child is read. Batch Payment: an unread child is named on its family's row with Read again; the family keeps its amount field (empty, never pre-filled) but is not sent; "Total debt across families" says how many families are not fully read; every selected family left out is listed with its reason before Record ("Not sent with this batch (N)": balance not read, amount 0, no active children, children not loaded) and again in the results. Reads go 3 at a time with one shared pause: a 429 from calculate-tuition waits its `retryAfter` (body, else header, else 30 s) and tries again, up to 4 times, while the dialog says "Waiting N s before reading more: … Nothing is skipped." Both family lists say a failed read with Retry (never "none found" / "(0)"). | `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `readFamilyBalances.ts` (new), `src/lib/familyBalanceRead.ts` (new), `copy/finance.ts` (`FAMILY_BALANCES` + Vietnamese drafts) |
| Major F3: a payment in flight when the tab is lost leaves no hold | Each payment is written to this tab's sessionStorage BEFORE it is sent (`rememberInFlight`: family id, month, amount, method, receipt date, leftover flag, the retry key, sent-at; no memo, no name) under a new key `hec.family-payment.in-flight`, and forgotten only on a definite answer (recorded, refused, already recorded) or when settled later (Retry, the lookup, the Recorded link for its month). A payment still there makes Record off for its family and month in both dialogs. When either dialog opens, a shared panel ("Payments sent before this page was left") asks the function about each with its own key (`{ lookup: true, idempotencyKey }`, writes nothing): recorded → "Recorded. Nothing more to do", entry and hold gone; recorded-then-deleted → said, gone; not recorded, or a keyed 503 "could not say" → "Send 1.000.000 ₫ again", which sends the SAME payment with the SAME key and says it cannot be recorded twice; no answer or an older deploy (not confirmed) → nothing sent, the hold stays, "Ask again" and the Recorded link. A typed memo is not kept, so a resend says it goes without one; Batch's default memo is made again from the family's name (`batchDefaultMemo`). `beforeunload` asks while a payment, a Retry or a Send again is on its way. The C3 hold (a function that does not confirm keys) is unchanged. | `src/lib/familyPaymentGuard.ts`, `PendingFamilyPayments.tsx` (new), both dialogs, `scripts/pgtest/family-payment-guard.test.mjs` (sections 11-16) |
| Item 4: the admin home did not refresh after a payment | Every recorded payment (first press, Retry, Send again, a lookup that finds it recorded) invalidates `["admin-balances-to-check"]` (AdminAlerts `useBalancesToCheck`, read only) and `["finance-overview"]` with the lists they already invalidated (`invalidateAfterFamilyPayment`). | `PendingFamilyPayments.tsx`, both dialogs |
| R7 Minor 1: "Changed since the close" overclaimed for Outstanding | The sentence now says Recorded's Total recorded differs as the Total Collected line does (only when that line is listed), and that Recorded's Still owed adds bill balances without netting credit, so it is not the same figure as Outstanding. | `copy/finance.ts` (`SINCE_CLOSE.body`), `FinanceSummary.tsx` |
| R7 Minor 2: Re-close while not known; three Read again; Close before the Summary read | The header says Close (not Re-close) while closing is "not known" (`useClosingKnown`, exported from the Close dialog, the same cache read, no fetch). The not-known and unpriced panels lost their own Read again: the header's is the one. The Close dialog, opened before the Summary has read the month in this visit (from Recorded, say), says "Read the Summary for <Month> first", links to it, and keeps Close off until the read is there. | `tabs/FinanceTab.tsx`, `CloseMonthDialog.tsx`, `FinanceSummary.tsx`, `copy/finance.ts` (`CLOSING_NOT_KNOWN.summaryFirst*`) |
| R7 Minor 3: the held state said one thing four times | One panel (`id="smart-family-held-reason"`, the button's description): what happened, one sentence of what to do, the function's own sentence, the Recorded link. While the press is still in memory, "Retry the 1.000.000 ₫ payment" is the footer's primary; otherwise Record stays off. No separate warn line; no amber outcome panel beside the hold; "key" dropped from the words ("the server records it at most once"). | `SmartFamilyPaymentModal.tsx`, `familyPaymentGuard.ts` (`retryHow`) |
| R7 Minor 4: a Batch over ten families tripped the payment limit | A 429 from smart-family-payment (answered before anything is read) waits its `retryAfter` and sends the SAME body, key included, again (up to 3 waits), with "Waiting N s before sending <family>: the payment service takes 10 payments a minute. Nothing has been recorded for <family> yet." on the processing step. | `BatchFamilyPaymentModal.tsx` |
| R7 Minor 8: measure and zoom | The phone view picker and the phone action row now apply below `md` (also a 1280 screen at 200 %); the Summary's figure definitions keep `max-w-prose`. | `tabs/FinanceTab.tsx`, `FinanceSummary.tsx` |
| R7 Minor 9 (mine) | "Close December 2026" (month in words; the navigation suite follows, changed on purpose); Batch's dialog title is "Batch Payment", the button's name; "its November 2026 bill"; sentence-case labels in both dialogs ("Family", "Each child's balance, highest debt first", "Family's debt, after discounts", "Amount (VND)", "Receipt date"; "waterfall allocation" gone); every button 44 px; tuition status badges without raw `bg-blue-500` / `green-*` / `amber-*` / `dark:` (the same words through the Badge variants, with an icon); no "0 notes" chip on Recorded's checks card. | `FinanceTab.tsx`, both dialogs, `tuitionStatus.tsx`, `finance/PaymentChecksPanel.tsx`, `scripts/finance-reception-navigation.test.mjs` |
| Item 6: capturable states | `preview/visual-ux/screens/c4fin.ts` registers `fin-periods` again (after C1's), building C1's world with "today" held at 20 Nov 2026, so month A is always October 2026 and B November 2026; every C1-C3 parameter still works. New parameters press the header buttons and the dialog controls by themselves. | `preview/visual-ux/screens/c4fin.ts` (new), `screens/index.ts` (import + one spread line) |

## Lines near a money figure or a call, and why the money is unchanged

No price, sum of the function's, rpc, edge function, migration, close rule or booking changed. smart-family-payment is called with the same seven fields and the key (the suite holds the payload), through the one helper per dialog.
- `SmartFamilyPaymentModal.tsx` `handleSubmit`: `rememberInFlight(...)` before `sendSmartFamilyPayment(payload)` (a storage write, not a send); `forgetInFlight` after the yes; `if (sent && settlesInFlight(outcome)) forgetInFlight(...)` after an error. The payload is unchanged; `leftoverHandling` is still `leftoverAmount > 0 ? ... : undefined`, and Record is now off unless every child's balance was read, so the leftover is never worked out from a failed read.
- `BatchFamilyPaymentModal.tsx` `processAllPayments`: the body is unchanged except `memo` comes from `batchDefaultMemo(family.familyName)` (the same string, `Batch payment – <name>`); `sendWithPace` resends the SAME body only after a 429 (refused before anything is read); families not fully read are not sent (before: sent with a debt read as 0, so `leftoverHandling` could be set wrongly).
- `PendingFamilyPayments.tsx` `sendAgain`: `resendBody(entry, memo)` = the entry's own family, amount, method, date, month, leftover flag and KEY. Offered only after a lookup that confirms the function keys payments.
- calculate-tuition is called with the same body (`studentId`, `month`); only how its answer is read changed.
- The family debt shown and "Fill in each family's debt" are still the page's sum of the function's `carryOutDebt` (as before), now withheld while any child is unread.
- `CloseMonthDialog.tsx`: Close also `disabled` while the Summary has not read the month; the close itself, its body and its answer are unchanged.

## Preview: exact URLs (no click needed)

Base: `?screen=fin-periods`. Month A = 2026-10 (October 2026), B = 2026-11 (November 2026), whatever today is. Made-up families: Nguyễn family (Gia Hân 500.000 ₫, Thảo My 500.000 ₫), Gia đình Phạm (700.000 / 300.000), Gia đình Lê (0 / 0), Gia đình Trần (900.000 / 400.000), and C1's Gia đình Hoàng (one child: not offered).

Closed month and header
1. `?screen=fin-periods&sub=summary&month=2026-10&closed=1`: CLOSED October 2026 ("Closed on 1 Nov 2026", "Changed since the close"); the panel's sentence now names Total recorded and Still owed separately. Header: title whole, "Record a family payment · Batch Payment · Re-close October 2026" on the row under it. Check at 768, 1024, 1280.
2. `?screen=fin-periods&sub=summary&month=2026-10&closed=1&copy=lacks&priced=fail`: "Closing not known", one Read again (the header's), header says "Close October 2026".
3. `...&copy=lacks&priced=fail&open=close`: Close dialog, not known, Close off.
4. `?screen=fin-periods&sub=recorded&month=2026-10&closed=1&open=close`: Close opened before the Summary read October: "Read the Summary for October 2026 first", Close off.
5. `?screen=fin-periods&sub=summary&month=2026-11&close=lost&open=close`: the C3 no-answer close (press Close once).

Record a family payment
6. `?screen=fin-periods&sub=summary&month=2026-11&open=family&family=nguyen&read=fail`: Gia Hân "Owes 500.000 ₫"; Thảo My "Balance not read", why, the made-up sentence, Read again; "Family's debt, after discounts: Unavailable: one child's balance could not be read"; Settle All off; "Record is off: the balance of Nguyễn Thảo My could not be read…".
7. `...&open=family&family=nguyen&read=missing`: the same for an answer without the figure ("answered without this child's balance").
8. `...&open=family&family=nguyen&read=limit`: "Waiting 40 s before reading more…" over the skeleton, then both children read.
9. `...&open=family&families=fail`: "The families could not be loaded" with Try again.
10. `...&open=family&pending=recorded`: "Payments sent before this page was left": Nguyễn family 1.000.000 ₫ for November 2026, sent at HH:MM → "Recorded. Nothing more to do".
11. `...&open=family&pending=notrecorded`: "Not recorded. Send again sends the same payment with the same key: it cannot be recorded twice." + "Send 1.000.000 ₫ again"; pressing it: toast + Seal, the item says Recorded.
12. `...&open=family&pending=unknown`: could not say, Send again offered. `&pending=deleted`: recorded and deleted since. `&pending=old`: not confirmed, Ask again + "Check Recorded payments for November 2026", nothing sent.
13. `...&open=family&family=nguyen&pending=notrecorded&month=2026-11`: the family's own row: "Record is off for Nguyễn family, November 2026: a payment sent before this page was left is listed above."
14. C3's no-answer hold, now one panel with Retry as the primary: `...&month=2026-11&batch=noanswer&open=family&family=nguyen&confirm=1`, then Settle All and Record (two clicks; the press must be sent from this page to be in memory).

Batch Payment
15. `?screen=fin-periods&sub=summary&month=2026-11&open=batch&step=configure&read=fail`: Gia đình Phạm "Balance not read", "Phạm Minh Châu: could not be read", Read again; Nguyễn family the same for Thảo My; totals "Unavailable: 2 families are not fully read"; "Not sent with this batch (3)": Gia đình Lê (amount 0), Gia đình Phạm and Nguyễn family (balance not read).
16. `...&open=batch&step=configure&read=limit`: "Reading balances: 0 of 8 children" and "Waiting 40 s before reading more: … Nothing is skipped."
17. `...&open=batch&step=results&paylimit=1`: the processing step says "Waiting 20 s before sending <family>…", then the results with the Lê family under "Not sent with this batch (1)".
18. `...&open=batch&step=results&read=fail`: results plus the three families not sent, with reasons.
19. `...&open=batch&pending=notrecorded` (and `recorded`, `old`): the same panel at the top of the first step.
20. `...&open=batch&families=fail`: "The families could not be loaded" with Try again.

Lost tab, for real: open 14 or a Batch run, press Record, reload while it is on its way: the browser asks first; after the reload the dialog shows the payment under "Payments sent before this page was left" (the preview leaves the tab's storage alone unless `&pending=` is given).

## Needs the lead

1. `scripts/finance-reception-navigation.test.mjs`: "Close Feb 2022" / "Close Mar 2022" became "Close February 2022" / "Close March 2022" (changed on purpose, R7 Minor 9; passes).
2. `preview/visual-ux/screens/index.ts`: registration is two lines (the import and one spread entry), after `C1_FIN_PAY_REP_SCREENS` so it replaces C1's `fin-periods`.
3. `preview/visual-ux/AdminDialogs.tsx` (`?screen=admin-dialogs&dialog=close`) mounts the Close dialog over Tuition, where no Summary read fills the cache: it now shows "Read the Summary first" with Close off. Expected; only that preview page is affected.
4. Not mine, still open from R7: `pages/Tuition.tsx` titles the dialog "Smart Family Payment"; `useCheckProblems.ts` "bills for November and October" (no years); `recordPayment.ts:163-164`; the classroom-tools button over money from md (shell owner); Payroll's read-only sentence twice (Minor 6: `PayrollMonthLock.tsx` + `copy/payrollReports.ts`, payroll owner); Minor 7 (`TeacherProfilePayroll`, `TeacherPayroll`, `TAProfileDrawer` "1620K"); KNOWN_ISSUES A35/A38 rows.

## Note for the money-gate session (client-side only)

Both family payment dialogs, client side only; smart-family-payment v10 unchanged and not redeployed.
- A payment is now kept in the tab's sessionStorage (`hec.family-payment.in-flight`: family id, month, amount, method, receipt date, leftover flag, retry key, sent-at) BEFORE the send and cleared on recorded / refused / already. On reopen the dialogs send `{ lookup: true, idempotencyKey }` for it (v10 answers it, writing nothing; an older deploy refuses it as malformed) and offer "Send again" only when the answer is keyed: the same body with the SAME key, which v10 and `record_family_payment` record once (FP409 + the key lookup).
- After a 429 from smart-family-payment (refused before anything is read), Batch sends the same body with the same key again after `retryAfter`.
- A family whose children's balances could not all be read is no longer sent by Batch (before, the failed read became debt 0, which could set `leftoverHandling` and pre-fill a smaller amount); Record a family payment is off until every child is read. The payload's fields are unchanged (the suite holds them).
- Each recorded payment also invalidates `admin-balances-to-check` and `finance-overview`.

## Code review (medium) and what changed after it

1. Record a family payment showed the previous family's balances (and kept Record live) while the next family was read, a window the paced reads make long: the list is cleared at the start of each read.
2. A 429 on a lookup read as "not confirmed": lookups and Send again now wait on a 429 and ask again (`paced`), saying "The server asked to wait N s…".
3. "Close without recording" stayed live during a Send again: now off, as the dialog's own close already was.
4. Batch's Retry was not paced: it now resends through `sendWithPace` too (the suite's regex for that line changed on purpose).
5. Close said "Read the Summary first" after a failed Summary read: it now says the read failed.
6. A double press on Send again could send twice (same key, harmless on the server): a per-key guard.
7. Pending families were named from the 2+-children list only, so Batch's default memo could read "Batch payment – A family": names are read by id, and the default memo is made only from a known name.

## Suites run here

`node scripts/pgtest/family-payment-guard.test.mjs` 248 passed (97 new: sections 11-16); `family-payment-retry-key` 53; `money-write-paths` 20; `owing-month` 53; `money-format` 40; `month-roster` 42; `tuition-prior-balance` 267; `node --test scripts/finance-reception-navigation.test.mjs` 2 passed. Not run (bun, which this brief rules out): `scripts/functionError.test.ts` (its check on both dialogs, `functionErrorMessage(error)` within 700 characters of the invoke, is unchanged code) and `scripts/tuitionRows.test.ts`. Every changed file parses (esbuild, syntax only).

The preview logs `FIXTURE BUG: rows of "students" carry "families", "family"` on fin-periods: adminWorld's own rows set `families: null` for a child with no family (C1's world, before this change); not fixed here.
