Where I am / next step: built and committed on `aurelia/c5-fin` (base `9b4b961c`); code review (medium) done, findings fixed; suites pass (end of this file). Not type-checked and not rendered (brief). Next: the lead type-checks, renders the URLs below at 390 / 768 / 1024 / 1280 with reduced motion, and sends the smart-family-payment change to the money gate. **smart-family-payment is NOT deployed.**

# C5-FIN status (finance: corrective round 5, R8-FINANCE)

## One line per item

| Item | Change | Files |
|---|---|---|
| Major 1: a kept payment invited a second credit | **Owner:** every in-flight entry records the signed-in admin (`userId`); `readInFlight(storage, userId, now)` returns only that admin's entries. **Sign-out:** `useAuth` `signOut` makes ONE call, `forgetSignedOutPayments(authState.user?.id)`, before signing out (shared file: one import, one line). **Age:** Send again only while the entry is under 30 minutes old (`IN_FLIGHT_SEND_AGAIN_MS`), checked at render (the clock moves every 15 s while a young entry is listed) and again at the press. After that: "Sent at 16:42, 30 Nov 2026, not confirmed." + "It is too long ago to send again from here: the money may have been entered another way since. Check Recorded payments for <family>, <month>. If it is there, or you have entered it, forget this one." No Send again. Entries older than 3 days (`IN_FLIGHT_MAX_AGE_MS`) are dropped on read, and removed from storage on the next write. **Words:** no "cannot be recorded twice"; under a young not-recorded / could-not-say entry: "Sending it again sends this exact payment, which the server records at most once. A payment for this family entered separately since (on the Tuition page, or by another admin) would not be detected: check Recorded payments for <month> first." **Primary:** "Check Recorded payments for <month>" is the filled button, first; Send again is an outline button after it; an aged entry has "I have checked: forget this" (ghost). Not a young one: it may still be on its way in another tab (code review). **Recorded link:** forgets no in-flight entry any more (`forgetMonthInFlight` / `releaseMonthInFlight` are gone); it lifts this tab's holds for the month only, as before. An entry goes only when its own key is answered (recorded, refused, already, recorded-then-deleted) or by "I have checked" (by its key, and it lifts that family's hold). Holds stay per tab, unchanged. **Before sending,** both dialogs read the store again: an entry another tab of this admin kept since the dialog opened holds the family too (the panel is read again). | `src/lib/familyPaymentGuard.ts`, `PendingFamilyPayments.tsx`, `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `src/hooks/useAuth.tsx` (one call), `copy` in the guard (English + Vietnamese drafts) |
| Major 2: an interrupted Batch could record families twice | The run goes through `runInOrder` with the run's own stop flag, asked before each family. Closing the dialog (`open` false) or unmounting it (Back, a route change) sets the flag: the family on its way finishes, keeps its in-flight entry until its answer, and that answer is still written to storage; no next family is started. A 429 wait stops at once (`waitUnlessStopped`), the 429 being that family's answer (nothing recorded). The hold after an unclear answer is written to storage as each answer comes (`holdNow`), so a run cut short keeps it. Families not reached are listed "not sent: the run was stopped before this family". **One run per tab:** `startBatchRun` refuses while one is still going (module state, `useSyncExternalStore`); a dialog opened again meanwhile shows "A Batch Payment run is still finishing in this tab: N of M families have an answer…" and Record is off. **No run while kept entries exist** for families in the batch: Record off (as before) and, at the press, the store is read again; those families are listed by why (a tab hold: "Check Recorded payments from the link on its row"; a kept payment: "listed at the top of this dialog") and checked in the panel at the top (Recorded / Send again if young / I have checked). Retry stops the same way. | `BatchFamilyPaymentModal.tsx`, `src/lib/familyPaymentGuard.ts` (`runInOrder`, `startBatchRun`, `updateBatchRun`, `endBatchRun`, `currentBatchRun`, `subscribeBatchRun`, `waitUnlessStopped`, `familiesWithKeptPayments`), `copy/finance.ts` (`FAMILY_BATCH_RUN`) |
| Major 3: the pending panel was never captured | The fixture now seeds through `inFlightStorage()` (localStorage), owned by the preview admin (`ME.userId`), sent 12 minutes ago. New modes: `aged` (3 hours ago), `legacy` (no owner), `other` (another admin: nothing shown). Without `&pending` the store is emptied on load (localStorage outlives a capture) unless `&keep=1` (the real reload-mid-send case). `&batchrun=going` shows the still-finishing run. `&big=1` makes Batch's total eight digits. A suite section checks the fixture seeds the store the hook reads. `PREVIEW_SCREENS.md` corrected. | `preview/visual-ux/screens/c4fin.ts` (no new screens file), `docs/project-aurelia/PREVIEW_SCREENS.md` |
| Major 4: Batch's total was cut | "Recorded in all" is its own full-width row, label left, the figure through `Money` (nowrap, `text-hec-h3`) right, wrapping under the label when narrow: an eight-digit total fits whole at 390 and 1280. The three counts are three tiles in one row (`grid-cols-3`); a 0 is drawn in ink, its colour only when above 0. | `BatchFamilyPaymentModal.tsx` |
| Minor 8 (server): a failed sibling read | See "The function change" below. `KNOWN_REFUSALS` holds the new sentence. | `supabase/functions/smart-family-payment/index.ts`, `src/lib/familyPaymentGuard.ts` |
| H7 (R8-ADMIN): single payments left the home stale | `invalidateAdminHomeAfterPayment(queryClient)` (`src/lib/paymentRefresh.ts`: `["admin-balances-to-check"]`, `["finance-overview"]`) after: Recorded's edit and reverse, Record payment (recorded, and an answer that may have recorded), Quick pay, the student Batch dialog, the family payment dialog. The two family dialogs already did (C4). | `paymentRefresh.ts` (new), `RecordedPaymentManager.tsx`, `RecordPaymentDialog.tsx`, `QuickPayPanel.tsx`, `BatchPaymentDialog.tsx`, `FamilyPaymentModal.tsx` |
| R8 Minor 1: since-close panel | Each figure and change drawn by `Money` (the change `signed`), so "(−300.000 ₫)" never splits; only the first sentence shows, the rest behind "Why Recorded shows other figures" (`Disclosure`, `aria-expanded`). The title is the live region, not the panel. | `FinanceSummary.tsx`, `copy/finance.ts` (`SINCE_CLOSE.lead/more/why/whyHide/asClosedWord/nowWord`; `body` kept, now lead + more) |
| R8 Minor 2: Close dialog | The blocking panels (Summary not read / read failed / closing not known) come first; the "Pressing Close…" sentence is not said while blocked; the close reason, the Re-close checkbox and the supersede reason are disabled with Close. | `CloseMonthDialog.tsx` |
| R8 Minor 3: Batch footer | "Record" with no figure while balances are read; then "Record 1 family · 1.300.000 ₫ (3 not sent)" (`Money`). | `BatchFamilyPaymentModal.tsx` |
| R8 Minor 5: words | "The tuition function…" → "No answer came back for this child's balance." etc.; "the payment service" → "the server"; "kept in this tab" → "kept in this browser"; "Payments sent before this page was left" → "Payments you sent with no confirmed answer"; "asked about with its own key" → "by its own reference"; not-confirmed now true of both causes ("Whether it was recorded could not be confirmed…"); Batch's Record-off sentence points to the row's link or to the panel, by why; "smart-family-payment decides the real split" → "The server decides…". | guard, `copy/finance.ts`, both dialogs |
| R8 Minor 6: month controls | Batch: the month first, its confirmation directly under it (the Single dialog's order). Single's skeleton draws two rows. | both dialogs |
| R8 Minor 7: live regions | The pending section is no longer a live region; each item's state line is. Waits: a screen reader hears one sentence at the start and one at the end (`useWaitAnnouncement`), the visible countdown is `aria-hidden`. | `PendingFamilyPayments.tsx`, `readFamilyBalances.ts`, both dialogs |
| R8 Minor 9: 768 | Finance's one-row actions and view picker apply below `lg` (were below `md`). | `tabs/FinanceTab.tsx` |
| R8 Minor 10 (carried R7 6, 7, 9), mine | Payroll's read-only sentence said once (the differences panel points to it); the admin's teacher payroll says "Figure unavailable" at body size; the TA drawer shows the whole earnings figure (`Money`, full-width card), not "1620K"; record-payment's sentences say the month in words and no "It WAS recorded". | `payroll/PayrollMonthLock.tsx`, `copy/payrollReports.ts`, `teacher/TeacherProfilePayroll.tsx`, `ta/TAProfileDrawer.tsx`, `src/lib/recordPayment.ts` |

### Why 30 minutes and 3 days
- **30 minutes (Send again):** a send's longest life is a few minutes (the function's own limit, plus at most three 429 waits of up to 2 minutes each). Thirty minutes covers a reload, a crash or a closed tab reopened in the same sitting, when the person at the desk is the one who pressed Record and nothing else has been done for that family. After that, the money may have been entered by hand (the Tuition page) or by another admin, which the key cannot detect, so the panel stops offering it.
- **3 days (dropped on read):** covers a Friday press seen on Monday (and a Saturday school day). By then Recorded payments and the month's checks are where it is looked at; an entry that old adds nothing the Recorded list does not show.
- **Entries from the build before owners (04363938, no `userId`):** shown to whoever opens a dialog, in the aged form only (never Send again), with one line saying so, until "I have checked" or 3 days. Not showing them would drop a hold silently; showing them without an owner never offers a resend.

## The function change, for the money gate (built and tested, NOT deployed)

`supabase/functions/smart-family-payment/index.ts`, Step 2 only (reading each child's balance):
- Before: a child whose `calculate-tuition` call answered an error or threw was dropped (`return null`, then skipped), and a missing `carry.carryOutDebt` was read as 0 (`?? 0`). With no leftover the payment was split over the other children only, which the screen (which refuses that state since C4) never showed.
- Now: a child's balance is read only when `carry.carryOutDebt` is a finite number ≥ 0; an error, a throw or anything else is a failed read. If ANY child's read failed, the function throws `The balance of N of the family's M children for YYYY-MM could not be read. Nothing was recorded.` right after the reads, before the audit rows, the split and `record_family_payment`: nothing is written, the answer is 400 (keyed when the request had a key), and the screens read it as a refusal (no hold). The key is not used, so the same payment sent once the balances read records it once.
- Unchanged: the payload, the key handling, the lookup, the split, the leftover rule (its own "could not be worked out" check is now unreachable and kept), `record_family_payment`, the recalculation after.
- Suite: `scripts/pgtest/family-payment-retry-key.test.mjs` section 10 (error, figure missing, figure as text, throw; both children; a request with no key; the normal path), 72 pass; the guard suite's section 7 reads the new thrown sentence as a known refusal.
- Deploy (after the gate's yes): `npx supabase functions deploy smart-family-payment --project-ref aswgmbefikhsnhogtryv` (it imports only `../_lib/rate-limit.ts`; `verify_jwt` as in `supabase/config.toml`). A screen from before it still works: the new refusal reads as `refused` only on clients with this branch's `KNOWN_REFUSALS`; an older client reads it as "unknown" (holds the family; safe, nothing was written).

## Note for the money-gate session (client side)

- The in-flight record now carries `userId` (the admin's auth id) beside the family id, month, amount, method, receipt date, leftover flag, memo kind, sent-at and key. No name, no memo. The payload to smart-family-payment is unchanged (the suite holds the seven fields and the key; the resend body has no `userId`).
- Send again (same body, same key) is offered only within 30 minutes and only to the admin who sent it; it is never the primary action.
- Opening Recorded no longer clears in-flight entries; "I have checked: forget this" clears one entry, by its key.
- Sign-out clears the signing-out admin's entries (one call in `useAuth`).
- Batch stops before the next family when its dialog closes or unmounts; one run per tab; no run while a family in it has a kept entry or a hold.
- No price, sum, rpc, migration, close rule or booking changed.

## Preview: exact URLs (no click needed)

Base `?screen=fin-periods`; month A = 2026-10, B = 2026-11. Made-up families as in C4-FIN. Every `&pending=` entry is the Nguyễn family, November 2026, 1.000.000 ₫, owned by the preview admin, sent 12 minutes ago unless said.

Record a family payment, payments in flight (Major 1 and 3)
1. `?screen=fin-periods&sub=summary&month=2026-11&open=family&pending=recorded`: "Recorded. Nothing more to do: it is on the bills."
2. `…&open=family&pending=notrecorded`: "Not recorded under its own reference." + the Send-again truth; buttons: **Check Recorded payments for November 2026** (filled, first), "Send 1.000.000 ₫ again" (outline). No "I have checked" while it is young.
3. `…&open=family&pending=unknown`: "The server could not say whether it was recorded." + the same truth and buttons.
4. `…&open=family&pending=deleted`: recorded and deleted since.
5. `…&open=family&pending=old`: "Whether it was recorded could not be confirmed…"; Recorded, Ask again.
6. `…&open=family&pending=aged`: "Sent at HH:MM, D MMM YYYY, not confirmed." + "It is too long ago to send again from here…"; Recorded and I have checked only.
7. `…&open=family&pending=legacy`: the aged form + "Sent before payments in flight were kept per admin…".
8. `…&open=family&pending=other`: another admin's entry: no panel at all.
9. `…&open=family&family=nguyen&pending=notrecorded`: the own row: "Record is off for Nguyễn family, November 2026: a payment you sent for it has no confirmed answer yet. It is listed at the top of this dialog."

Batch Payment (Majors 2 and 4, Minor 3)
10. `…&open=batch&pending=notrecorded` (also `recorded`, `old`, `aged`): the panel at the top of Select; the month field, then its confirmation.
11. `…&open=batch&step=configure&pending=notrecorded`: Nguyễn family's row holds; "Record is off: Nguyễn family has a payment for November 2026 you sent with no confirmed answer. Each is listed at the top…"; Record off.
12. `…&open=batch&batchrun=going` and `…&open=batch&step=configure&batchrun=going`: "A Batch Payment run is still finishing in this tab", "1 of 2 families have an answer. It was stopped…"; Record off.
13. `…&open=batch&step=configure&read=limit`: footer "Record" (no figure) while reading. `…&step=configure&read=fail`: footer "Record 1 family · 1.300.000 ₫ (3 not sent)".
14. `…&open=batch&step=results`: three count tiles (0 in ink) and "Recorded in all … 3.300.000 ₫" on its own row. `…&step=results&big=1`: "33.000.000 ₫", whole, at 390 and 1280.

Finance (Minors 1, 2, 9)
15. `?screen=fin-periods&sub=summary&month=2026-10&closed=1`: the since-close lines with whole figures ("(−300.000 ₫)"), one sentence and "Why Recorded shows other figures". At 768: one action row (Record a family payment + More) and the view picker.
16. `…&month=2026-10&closed=1&copy=lacks&priced=fail&open=close` and `?screen=fin-periods&sub=recorded&month=2026-10&closed=1&open=close`: the blocking panel first, no "Pressing…" sentence, reason and Re-close off.

Not capturable without waiting: an entry turning aged while the dialog stays open (30 minutes).

## Needs the lead

1. `src/hooks/useAuth.tsx` (shared): one import and one call in `signOut` (`forgetSignedOutPayments(authState.user?.id)`), before the Supabase sign-out.
2. Deploy `smart-family-payment` only after the money gate's yes (above).
3. Not mine, still open from R8: `pages/Tuition.tsx:143` "Smart Family Payment" (family portal's file); `useCheckProblems.ts:202` years (admin's); `TeacherPayroll.tsx` "Figure unavailable" and its Held badges, Export CSV order (teacher portal's); "Carry into Nov 2026", payroll frame and "Lessons behind this line" (not touched this round).
4. Not done, by decision: R8 Minor 4 (keep an "already" as a short-lived in-flight entry) conflicts with this brief's rule that an entry goes when its own key is resolved, "already" included; the per-tab hold after "already" stays. R8's suggested read of the family's payments made since `sentAt` before offering Send again is a new query (not in this brief): the 30-minute window and the wording carry that risk instead.

## Code review (medium) and what changed after it

Fixed:
1. "I have checked: forget this" was offered on a young entry, which the panel itself says may still be on its way in another tab: forgetting it lifted the hold while the first send could still commit. Now only an aged entry offers it, and the hook refuses it for a young one.
2. A Batch run stopped by Back still showed the global Seal when every family it reached was recorded: no Seal once a run is stopped early.
3. Singular / plural in the Batch sentences was read from " and " in the joined names (a family named "… and …" read as two): the count is passed.
4. The function's comment said "whole" carryOutDebt; the check (like the screens' `readBalanceAnswer`) is finite and non-negative: the comment says so.

Not changed, and why:
- "Entries are dropped after 3 days" and "sign-out forgets the admin's entries" can drop an unresolved entry, and with it the hold: both are this brief's explicit rules (R8 Major 1's fix). Until then the entry shows on every dialog open, and the 30-minute rule means it is shown aged (Recorded first) long before it goes.
- Another admin's entries do not hold Record in this browser: the brief says only the signed-in admin's entries are read. On one browser a second admin can only sign in after the first signed out, which forgets the first admin's entries by design; the per-tab holds are unchanged.
- The function now refuses a payment while any child's balance cannot be read, a 429 from calculate-tuition included: that is the item (a refusal that wrote nothing, "Nothing was recorded", tried again later), and the screens already refuse the same state before sending.
- Ownerless entries (from 04363938) shown to whoever opens a dialog: a deliberate, bounded choice (above), never with Send again.
- The finding on TeacherProfilePayroll showing 0 ₫ while `payrollData` is missing is not reachable: the figures render only in its `ready` state (loading, failed and unavailable each have their own panel).

## Suites run here

`node scripts/pgtest/family-payment-guard.test.mjs` 341 passed (C4: 248; new sections 17-27 and the C5 changes to 8-14); `family-payment-retry-key` 72 (new section 10); `money-write-paths` 20; `money-format` 40; `owing-month` 53; `month-roster` 42; `payroll-rows` 79; `approvals-lib` 50; `teacher-payroll-totals` 20; `node --test scripts/finance-reception-navigation.test.mjs` 2 passed. Every changed file parses (esbuild). Not run here (brief): tsc, vite, bun (`scripts/functionError.test.ts`: its check on both dialogs is unchanged code), `run.mjs`, `invoice-status` (it takes migration arguments from `run.mjs`; its checks on these files are the `recordPayment` import and call in RecordedPaymentManager, unchanged), `edge-functions.test.mjs` (tsc).
