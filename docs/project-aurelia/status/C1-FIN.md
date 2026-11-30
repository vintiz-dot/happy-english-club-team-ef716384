Where I am / next step: all ten items written and committed on `aurelia/c1-fin` (base `0cce513d`); the owner's navigation suite and money-write-paths pass; a scratch JSDOM run of the new fixture passes. Next: the lead registers `fin-periods` (one line, below), renders it and runs the e2e recipe.

# C1-FIN status (finance overview, tuition lists, payments)

Nothing was type-checked or rendered with Vite (shared-machine rule). Run directly: `node --test scripts/finance-reception-navigation.test.mjs` (2/2 pass), `node scripts/pgtest/money-write-paths.test.mjs` (20/20 pass), and a scratch copy of the navigation harness over the new fixture (6/6 pass, outside the repo).

## What changed, per finding

| # | Finding (confirmed in code first) | Change | File |
|---|---|---|---|
| 1 | Period in `useState` (`FinanceTab.tsx:55`): refresh / Back lost it | `?month=YYYY-MM` beside `?sub=`; no value = this month (Hanoi); a value that is not a month, before 2000-01, before the first month with money (`useEarliestFinanceMonth`, once read) or past the pickers' last month falls back and the address drops it (replace). Every other parameter kept. Close, Recorded, Bulk Download, Tuition, Quick Pay, Expenditures read it as before (same `period` / `month` props). The writer starts from `window.location.search`, not the rendered params: the router re-renders in a transition, so "pick a month, then open a view" put the old month back (caught by the owner's navigation suite) | `tabs/FinanceTab.tsx` |
| 2 | Summary figures had no period, definition or source path | Every Stat has `period` in words (`November 2026`, `, as closed` for a snapshot, `, live` for a closed or unchecked month), a one-line definition from the code that sums it (`src/lib/copy/finance.ts` FIGURE, each worded from `useFinanceOverview` / `expenditureSplit` / `lostLessonsView`), and a link to the records for the same month: Outstanding, Expected, Lost, Excused -> Tuition; Collected -> Recorded; Billed -> Bulk Download; Expenditures -> Expenditures; Teacher Salary -> Payroll (its own tab, which does not read the address: the label says "choose <month> there" when the month is not this one) | `FinanceSummary.tsx`, `lib/copy/finance.ts` |
| 3 | `isError && !data` only (`FinanceSummary.tsx:148`) | "Read at HH:MM" + Read again on every ready view; a failed re-read after a success keeps the figures under a warn panel "Shown as read at HH:MM; the latest read failed ... may be out of date" with Retry (`role="alert"`) | `FinanceSummary.tsx` |
| 4 | Snapshot read error ignored (`useFinanceOverview.ts:200`) | Hook: `snapshotFailed?: boolean` from the existing read's `error` (nothing else read or computed). Summary: no Closed badge, a "Closing not checked" warn badge, the open/live sentence withheld, a panel "Could not check whether <month> is closed" with Check again, net labelled "worked out from the live figures". Close dialog: its own snapshot read (`useMonthSnapshots`) and the billed-student read now say their failure with Check again, and Close stays disabled until both are known (a state; the mutation is unchanged) | `useFinanceOverview.ts`, `FinanceSummary.tsx`, `CloseMonthDialog.tsx` |
| 5 | Ledger inspector reads `data` only (`:85, :95, :106, :140`) | Each read keeps its `error` in display state; ErrorState + Retry (the same load function) for students, accounts, entries (no balance, no table: never the last account's or 0) and contributions; skeletons while entries / contributions load. Choosing another student now clears the account choice and entries (before, the last student's entries and reverse buttons stayed under the new name) | `LedgerBalanceInspector.tsx` |
| 6 | "Settle All Debts" fills a browser sum, unlabelled (`BatchFamilyPaymentModal.tsx:485`) | Button "Fill in each family's debt" + caption "Each family's debt is its children's debts for this month, added up here on this page. Check every amount before recording..." (`aria-describedby`). Label only | `BatchFamilyPaymentModal.tsx` |
| 7 | Non-Ivory badge Unpaid = `destructive` (`tuitionStatus.tsx:47`) | `variant="warning"` with the AlertCircle icon and the word, as the Ivory map; no raw palette class added. Its one caller is the admin per-student tab (`StudentTuitionTab`) outside the Ivory scope; the family page already uses the Ivory badge, which is the warning tone | `lib/tuitionStatus.tsx` |
| 8 | Nine views ungrouped | Five groups by job, same views, same `sub` keys: Overview (Summary) / Bills (Tuition, Bulk Download, Discounts, Siblings) / Money in (Recorded, Quick Pay) / Money out (Expenditures) / Checks (Audit). From `sm`: one labelled UnderlineTabs strip per group (caption above, `aria-label "<group> views"`), `activationMode="manual"` so tabbing from one group to the next never switches the view; the panels are portalled into one host under the nav, so the open view always sits below all groups and Radix keeps the tab/panel wiring. Below `sm`: one labelled grouped Select ("Finance view") instead of three rows of wrapped tabs | `tabs/FinanceTab.tsx`, `lib/copy/finance.ts` |
| 9 | Payment states | Pending: the existing "Recording..." / "Saving..." labels. Recorded: only after record-payment answered (unchanged). Failed, said inside the form: Record payment dialog, Recorded's edit form (table and phone list) - red "Not recorded." + the function's reason; amber "No answer from the server." + NO_ANSWER_MESSAGE (retrying the same entry reuses its key, so at most once); amber "Already recorded by an earlier try, so not recorded again." for a duplicate; Quick Pay keeps the last press on screen child by child (recorded / not recorded + reason); Single family says "not confirmed as recorded" and to check Recorded before pressing again (that function gets no retry key from this form). Stale: Recorded says "Bills as read at HH:MM"; Quick Pay says when a re-read failed and the rows are the earlier answer. Closed / unknown: Close month (above). The compare-and-set writes, keys and handlers are unchanged: every new line is a display `set...Error` beside an existing toast | `RecordPaymentDialog.tsx`, `RecordedPaymentManager.tsx`, `QuickPayPanel.tsx`, `SmartFamilyPaymentModal.tsx` |
| 10 | R2 leftovers, presentation-only | Close dialog: a refused close is said inside the dialog (reset on reopen). Bulk Download: month in words (file names keep `YYYY-MM`), a failed scope read is ErrorState not "(0)" / "No students found", a failed load is said in the card, spinner `motion-safe`. Record payment: "November 2026 tuition" instead of "2026-11 tuition" | `CloseMonthDialog.tsx`, `TuitionBulkDownload.tsx`, `RecordPaymentDialog.tsx` |

## Lines near a money figure or a write, and why the figure is unchanged

- `useFinanceOverview.ts:207` destructures `error: snapError` from the same snapshot select; `:312` returns `snapshotFailed`. Sums, `isClosed`, `displayed`, nets untouched.
- `FinanceSummary.tsx:268-394` every `value={formatVND(...)}` expression is byte-identical to before; only `period`, `hint` and `action` props were added. `:277`, `:286` hints read `collectionRate` / `studentCount` (counts already shown). Net `:451-464` unchanged; a "worked out from the live figures" line is added when `snapshotFailed`.
- `CloseMonthDialog.tsx:135-142, :290-291` add `countsUnknown` / `counting` to the Close button's `disabled` only; `closeMutation`, its payload and `fetchBilledStudentIds` are unchanged; `resetClose` clears mutation state on close (display).
- `RecordPaymentDialog.tsx:82-97, :142, :187` and `RecordedPaymentManager.tsx:197-204, :255, :276`: `setSaveError` / `setEditError` next to each existing `toast.error`; `recordPayment`, `expectedRecorded`, `paymentKeys`, month guards unchanged. `RecordedPaymentManager.tsx:170` `setLoadedAt` after the unchanged read.
- `QuickPayPanel.tsx:131-186, :237`: display arrays filled beside the handler's own lists, set before the unchanged `setAmounts({})`; `totalToCollect`, keys, optimistic patch unchanged.
- `SmartFamilyPaymentModal.tsx:249, :284, :305`: display state only; payload and invoke unchanged.
- `LedgerBalanceInspector.tsx:98-192`: `error` destructured from the same four selects; the running balance at the same place, not recomputed.
- `TuitionBulkDownload.tsx:79, :479`: the scope query's `isError` also disables "Load & Preview" (a read, not a write).
- No redundant read removed; no new read added.

## Preview: exact URLs, clicks and expected figures (fixture `fin-periods`, needs the lead's registration line)

Month A = last month in Hanoi (2026-10 today), month B = this month (2026-11). Only A and B have bills.

| Month | Expected | Collected | Outstanding | Billed (gross / discounts) | Lost | Salary | Expenditures (payroll booked) | Excused | Net |
|---|---|---|---|---|---|---|---|---|---|
| A | 14.160.000 | 13.760.000 (97.2%) | 400.000 | 14.160.000 (14.400.000 / 240.000) | 1 student, 600.000 | 6.500.000 | 6.000.000 (+6.500.000) | 300.000 | 1.660.000, projected 1.660.000 |
| A, `&closed=1` | 14.160.000 | 13.460.000 (95.1%) | 700.000 | 14.160.000 | 2 students, 900.000 | same | same | same | 1.660.000; Drift: Collected +300.000 |
| B | 14.860.000 | 7.860.000 (52.9%) | 7.000.000 | 14.460.000 (14.700.000 / 240.000) | 4 students, 7.700.000 | 10.890.000 (proj. 12.000.000) | 7.200.000 | 600.000 | −3.630.000 Loss, projected −4.740.000 |

1. `?screen=fin-periods&sub=summary&month=2026-10` at 390 and 1280: the A row above; "Summary, October 2026"; each figure shows "October 2026" and a link. Header button "Close Oct 2026".
2. Press "The recorded payments" (Collected): address `sub=recorded&month=2026-10`; Recorded's month shows October 2026; its "Total recorded" tile is 13.760.000 (= Collected); seven bills incl. "Nguyễn Hoàng Phương Thảo Nguyên". Back: Summary, October 2026.
3. Press "This month's invoices" (Billed): `sub=bulk&month=2026-10`, "Invoices for October 2026 · files named 2026-10". Back.
4. Press "Close Oct 2026": dialog "Close tuition for October 2026?", Billed students 7, To be snapshotted 7. "Keep the month open".
5. Pick November 2026 in the Summary picker: the B row; "Close Nov 2026"; Net "−3.630.000 ₫" in red with the word "Loss". Reload: still November. Open Recorded: November 2026, total recorded 7.860.000.
6. `&closed=1&month=2026-10`: Closed + Drift badges, periods "October 2026, as closed", Collected 13.460.000; "Show live" -> 13.760.000 and "As closed: this figure is from the month's snapshot" under Net.
7. `&snap=fail&month=2026-10`: no Closed badge, "Closing not checked" badge, panel "Could not check whether October 2026 is closed"; no "Showing live values — every session..." line; press Close: "Could not check whether October 2026 is already closed", Close button disabled; "Check again" retries (still fails here).
8. `&refetch=fail&month=2026-11`: figures load; press "Read again": warn panel "Shown as read at HH:MM; the latest read failed", B figures still shown. (Every later bulk read fails too, so Tuition / Quick Pay then show their own failed states.)
9. `&pay=flaky&sub=overview&month=2026-11`: Record payment on Lê Bảo Ngọc (1.800.000 owed), enter 500000, confirm the month, Record: in-dialog "No answer from the server." + the same-entry message; press Record again with the same amount: recorded once (toast + seal, dialog closes); Recorded then shows 500.000 for her, not 1.000.000.
10. `&pay=lost&sub=overview&month=2026-11`: the same steps: the first press IS recorded but its answer is lost ("No answer from the server.", amber); press Record again with the same amount: amber "Already recorded by an earlier try, so not recorded again." + "An identical payment of 500.000 ₫ for 2026-11 (Lê Bảo Ngọc) was sent earlier and got no answer at the time. It WAS recorded..."; Recorded shows 500.000 once. Quick Pay shows the same three outcomes apart in its "Last save" panel: "Not recorded" (red), "Already recorded by an earlier try, not again" and "No answer, may have been recorded" (amber).
11. `&pay=refuse&sub=recorded&month=2026-11`: Change on any row (confirm month, Cash, a reason, Save): under the form "Not recorded." + "This bill changed since the screen was loaded ..."; the list re-reads, nothing changed.
12. `&payroll=fail` / `&costs=fail`: Teacher Salary / Expenditures "—" with "This is not zero.", Net "Cannot be worked out yet".
13. `?screen=fin-periods&sub=recorded&month=2026-13`: Recorded for this month, `month` dropped from the address, `sub` kept. Five labelled groups from `sm`; at 390 the "Finance view" select lists the same nine views under the five group names.
14. Ledger inspector failures need an automation screen: `?screen=admin-automation&state=error` if the lead has one (not added here).

## Needs the lead

- Register the fixture: in `preview/visual-ux/screens/index.ts` add `import { C1FIN_SCREENS } from "./c1fin";` and `...C1FIN_SCREENS,` inside `SCREENS`; add a `fin-periods` row to `docs/project-aurelia/PREVIEW_SCREENS.md` (parameters are in the header of `c1fin.ts`).
- Look by eye: the five group strips at 640 / 768 / 1024 (with the sidebar) wrap whole; the portal host keeps `mt-6` under the nav.
- Optional cleaner grouping: an optional `group?: string` on `UnderlineTabItem` in `src/components/aurelia/UnderlineTabs.tsx` would let FinanceTab use one tablist; the portal composition then goes away. Not needed for function.
- `src/components/admin/tabs/PayrollTab.tsx` (not mine): read `?month=` like Finance does, so Summary's Payroll link can carry the month; then drop "(choose <month> there)" in `FinanceSummary.tsx` `payrollLink`.
- Not mine, from the brief: the floating button covering the last figure on phones (`Layout.tsx`, bottom padding on `main` equal to the button), and the double full stop in `src/lib/checkProblems.ts:258`.

## Needs backend / owner

- `smart-family-payment` makes its payment id on the server per request, so a retry after "no answer" can record twice; the dialog now says to check Recorded first. A client key (like record-payment's `idempotencyKey`) would make retry safe.
- `BatchFamilyPaymentModal.tsx:187-197` (label-only file this round): a failed `calculate-tuition` read for a child counts as a debt of 0, so "Fill in each family's debt" can under-fill. Showing that child as "figure unavailable" changes the file beyond a label.
- `BatchPaymentDialog` closes 600 ms after a run even when some rows failed (toasts only). Keeping it open would let the successful rows be recorded again on a second press (their keys are settled), so it was left; the safe fix is to drop completed rows from the entries before staying open.
- Close month closes the dialog on success even when `failedCount > 0` (the toast says how many failed).

## Unfinished

- Recorded, Ledger and Bulk Download keep their shadcn Card shells; only states were changed this round.
- Quick Pay's list rows are unchanged apart from the new panels.
