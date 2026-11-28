# A3 - Finance, payroll, reception, admissions and operations inventory

Project Aurelia, agent A3. Investigation only: nothing was edited, run or queried. All paths are relative to the repo root. Line numbers are from the worktree as read on 29 Nov 2026.

Method note. Ivory is switched on for every route (`ROLLOUT_COMPLETE = true`, `src/lib/ivoryScope.ts:23`, `OUTSIDE_ROUTES` empty), so the shadcn semantic tokens (`text-muted-foreground`, `bg-muted`, `text-destructive`) are remapped to hec tokens (`src/index.css:1832-1837`). "Ivory coverage" below therefore means the class vocabulary a file uses:
- full = hec utilities (`text-hec-*`, `bg-hec-*`, `rounded-hec-*`), no raw palette;
- partial = mostly shadcn semantic tokens (renders in Ivory through the remap, but not the system's own classes, and `text-xs/text-sm` instead of `text-hec-caption/small`);
- none = raw palette (`bg-white`, `text-red-500`, `amber-*`) that Ivory cannot remap.
A grep of raw palette classes (`bg-white`, `text-(gray|green|red|blue|...)-N`, `bg-<colour>-N`, `border-<colour>-N`) over the whole scope found only: `components/shared/EconomyActions.tsx:71,81,154` (non-Ivory fallback branch), `components/admin/ClosedMonthChanges.tsx:108`, `components/admin/TuitionBulkDownload.tsx:554` (A4 print node), `components/admin/reports/StudentStatementPrint.tsx:40` (print), `components/invoice/InvoicePrintView.tsx` (31, print), `components/access/AccessCardDocument.tsx` (11, print). The print files are paper documents and intentionally outside the palette.

Every figure source is stated as SERVER (edge function / rpc / SQL view) or BROWSER (arithmetic in the page). Section 9 lists all browser arithmetic on money in one place.

---------------------------------------------------------------------
## 1. How a person reaches each area (visible UI)

| Area | Entry | Cite |
|---|---|---|
| Finance (9 sub-views) | Admin menu > Money > Finance (`/admin?tab=finance`, `?sub=`) | `src/lib/navSections.ts:104`, `src/pages/Admin.tsx:44`, `src/components/admin/tabs/FinanceTab.tsx:25,53-61` |
| Payroll (admin) | Admin menu > Money > Payroll (`/admin?tab=payroll`) | `navSections.ts:105`, `Admin.tsx:46` |
| Reports (4 depths + Checks) | Admin menu > Money > Reports; red badge opens `&view=checks` | `navSections.ts:106`, `Layout.tsx:123-127`, `tabs/ReportsTab.tsx:73-85` |
| Reception TV admin | Menu > Front desk > Reception TV (`?tab=reception`) | `navSections.ts:110` |
| Stars Sync | Menu > System > Stars Sync (`?tab=stars-sync`) | `navSections.ts:117` |
| Automation (bulk + repair tools) | Menu > System > Automation (`?tab=automation`) | `navSections.ts:113`, `tabs/AutomationTab.tsx:81-83` |
| Data > Account Management / Users / Demo Access | Menu > System > Data | `navSections.ts:116`, `tabs/DataTab.tsx:152-158,350` |
| Enrolment requests | Students page top block | `tabs/StudentsTab.tsx:15`; route `/students` |
| Teacher payroll | Teacher menu > Payroll; Teacher dashboard card | `navSections.ts:78`, `pages/TeacherDashboard.tsx:386` |
| Family / student tuition | Student bottom nav "Tuition"; parent "Needs you" card | `components/student/StudentNavBar.tsx:45`, `components/family/NeedsYouCard.tsx:74` |
| Admin tuition review queue | Link buttons inside Tuition toolbar, Generate Tuition, admin alert queue | `components/admin/tuition/TuitionToolbar.tsx:102`, `AdminTuitionList.tsx:246`, `GenerateTuition.tsx:158`, `AdminAlerts.tsx:258` |
| Command palette | Admin top bar palette items for Finance, Payroll, Close Month | `components/AdminTopBar.tsx:196-221` |

NO VISIBLE ENTRY (route exists, nothing links a person there by name):
- `/tuition` for an ADMIN (`App.tsx:220`, `pages/Tuition.tsx:44`): no admin menu item; reachable only by typing the URL.
- `/students/:id/tuition` (`App.tsx:169`): only target is `href` in `src/lib/checkProblems.ts:158` (a "fix" link in the problems list). The page never reads `:id` (`Tuition.tsx` has no `useParams`), so the link opens the school-wide older list for the month, not the child.
- `src/pages/Finance.tsx`: not routed and not imported anywhere (dead page).
- Orphan components with no importer: `components/admin/FamilyPaymentModal.tsx`, `FamilyPaymentEditModal.tsx`, `StudentTuitionOverview.tsx`, `PayrollManager.tsx` (only Finance.tsx imports it).
- Admin use of `/teacher/payroll` (`App.tsx:175` allows admin): no admin link; an admin without a teacher record gets "Not a teacher or teaching assistant" (`TeacherPayroll.tsx:~57`), shown as "Unable to load payroll data".

---------------------------------------------------------------------
## 2. Finance (`/admin?tab=finance`, `src/components/admin/tabs/FinanceTab.tsx`)

Shell: `PageHero` then a horizontally scrolling `TabsList` (`FinanceTab.tsx:48-63`, nine triggers: Summary, Tuition, Quick Pay, Bulk Download, Recorded, Audit, Expenditures, Discounts, Siblings) and three action buttons (Single Family, Batch Payment, Close Month, `:65-81`). `?sub=` is written with `replace`. Month is one `useState` shared by Tuition, Quick Pay, Bulk, Expenditures (`:30`), NOT in the URL for Finance (only the admin `/tuition` page keeps month in the URL). States: none of its own (children own theirs). Ivory: partial (the file has zero hec classes; tab strip uses stock tabs). Phone: tab strip scrolls (`-mx-4 overflow-x-auto`), buttons collapse labels to "Single / Batch / Close".

DO NOT TOUCH: nothing computes money here; keep `sub` param names (deep links `?tab=finance&sub=audit` in `AdminAlerts.tsx:259`), the shared `currentMonth` state wiring into `AdminTuitionListEnhanced`, `QuickPayPanel`, `TuitionBulkDownload`, `ExpendituresManager`.

Presentation ideas: (1) group nine tabs into "Bills / Money in / Money out / Rules" and put the three action buttons in the page header; (2) put the month in the URL like `/tuition` does so Back and refresh keep it; (3) PageHero heading and the tab strip should use the Ivory display recipe.

### 2.1 Finance > Summary - `components/admin/FinanceSummary.tsx` (342 lines)
- Does: month cards for expected revenue, collected, outstanding, lost revenue, tuition, salary, operating costs, excused loss, net actual/projected; a live-vs-snapshot drift view for closed months.
- Data: `useFinanceOverview` (`hooks/useFinanceOverview.ts`): `calculate-tuition-bulk` chunks of 200 (live), `monthly_finance_snapshots` (closed), `calculate-payroll`, `expenditures`; realtime invalidation.
- Figures: tuition = SERVER (calculate-tuition-bulk, only summed in the hook, hook header says so); salary = SERVER; net = BROWSER (`totalTuition - salaryForNet(...) - operating`, `lib/finance/expenditureSplit`).
- States: loading = dash/"..." placeholders per card (`FinanceSummary.tsx:147-294`, not skeletons, no waiting text); `data?.totalSalaryActual ?? 0` prints 0 when absent (`:207`); payroll failure has a notice (`:212`, `payrollUnavailable`); no isError branch for the whole card.
- Money pattern: tabular-nums 11 uses; Ivory full.
- DO NOT TOUCH: `useFinanceOverview.ts` (all of it), `salaryForNet`/`splitExpenditures` calls, `LOST_REVENUE_THRESHOLD_VND`, the `displayed` live/snapshot selection and drift deltas.
- Improvements: replace "..." with fixed-shape skeleton tiles; show "figure unavailable" instead of `?? 0`; make Net the only 2px-rule figure.

### 2.2 Finance > Tuition - `AdminTuitionListEnhanced.tsx` (454) + `components/admin/tuition/*`
- Does: month list of every child's live bill, summary cards, toolbar (search, filter chips, sort, density), card or table rows, per-row Record Pay / invoice download, selection mode for batch payment.
- Data: `useLiveTuitionData(month)` -> calculate-tuition-bulk (SERVER, never saves). Status label `getPaymentStatus` from `lib/tuitionStatus` (label only).
- Figures: all per-child = SERVER. BROWSER sums at `:71-81` (`totalBilled`, `monthCharges`, `carryInDebt/Credit`, `totalCollected`, `totalOutstanding`) and `collectionRate` (`:82`, shown `TuitionSummaryCards.tsx:205`).
- States: loading and error with Retry (`:52,285-293`), empty list handled in table/cards; density kept in localStorage `admin-tuition-density` (`:20`).
- Table pattern: card list on phone by default, `TuitionStudentTable` wrapped in `overflow-x-auto` (`TuitionStudentTable.tsx:50`) inside the shared Ivory `Table`.
- Ivory: full (0 raw, hec-heavy), except `TuitionToolbar.tsx` partial (2 legacy / 1 hec).
- Destructive: none; payment opens `RecordPaymentDialog` (2.11).
- DO NOT TOUCH: `useLiveTuitionData` call and its query key `["admin-tuition-live", month]` (the payment dialog patches that exact cache key), the `stats` and `filterChips` memo bodies, `getStatus` mappers, `finalPayable`/`balance` fields.
- Improvements: sticky month and totals bar on phone; unify "Balance" wording with the family page (Current Balance); `totalCollected`/outstanding tile order to match DS s.14 (total largest).

### 2.3 Finance > Quick Pay - `QuickPayPanel.tsx` (438)
- Does: list of children who owe this month with an amount box each; "collect" many at once.
- Data: `useLiveTuitionData`, `useOwingMonths` (earlier-month debt marker), `recordPayment` (`lib/recordPayment.ts` -> edge `record-payment`, idempotency keys via `paymentKeys`).
- Figures: SERVER bills; BROWSER `getOutstanding = finalPayable - recorded_payment` clamped (`:86`), `totalToCollect` sum (`:98`), unpaid total (`:325`).
- States: loading, empty (nobody owes), per-row failures; success = `showSeal("Recorded")` after all answered (`:193`) plus toast (`:192`); waits for server.
- Ivory: full. Tabular-nums 6; `₫` literal beside input (`:402`, label only).
- DO NOT TOUCH: `recordPayment` call block (`:~110-190`), `paymentKeys` use, `parseCash` entry reading, `getOutstanding`, `completedIds`.
- Improvements: per-row inline "Recorded" tick instead of toast list; pin the "Collect N payments, total X" bar to the bottom on phone; confirm sheet listing the rows before send.

### 2.4 Finance > Bulk Download - `TuitionBulkDownload.tsx` (576) (also in Automation > Bulk, `AutomationTab.tsx:74`: duplicate)
- Does: pick month and students, build invoices PDF (HEC Docs `makeDocument("invoice", ..., {bulk:true})` first, html2canvas+jsPDF fallback, `:267-315`).
- Data: `fetchInvoiceData` (`lib/invoice/fetchInvoiceData`), `invoiceDocData`. Figures = SERVER via fetch; no arithmetic.
- States: loading 11 refs, progress; error toasts. Ivory: partial; print node raw (`:554`).
- DO NOT TOUCH: `fetchInvoiceData`, `invoiceDocData`, `makeDocument` calls, A4 constants (`:28-29`), the print node's content.
- Improvements: remove the Automation duplicate or label it "same tool"; progress as one calm bar with text.

### 2.5 Finance > Recorded - `RecordedPaymentManager.tsx` (607)
- Does: a month's recorded payment per bill; edit the recorded amount, reverse it (correction), `MonthMoneyTiles` and `PaymentChecksPanel` (discrepancy checks).
- Data: `invoices`, `payments`, `lib/finance/paymentChecks`, `lib/finance/studentsInMonth`, `monthRoster.billShownInMonth`; writes through `lib/recordedPaymentWrite` (compare-and-set), `useTuitionMonthConfirmation` for the target month.
- Figures: BROWSER `monthTotals`/checks from `paymentChecks.ts` (reads saved bill columns, no pricing; tile footer says "nothing is worked out here"). Rate % in `MonthMoneyTiles.tsx:23`.
- States: loading/empty/error present (16 error refs); success = toast + `showSeal("Recorded")` only for payments (`:209-211`), waits for answer; conflict message + reload.
- Destructive: AlertDialog "Reverse Recorded Payment" (`:575`): states what resets, current value in tabular-nums, requires a reason AND a method, Cancel autoFocused, button "Reverse payment" (`:596-601`). Good wording; not styled as danger (no danger tint panel, no "cannot be undone / what will change" list per DS s.14).
- Ivory: full. Tile: see problem 7.
- DO NOT TOUCH: the compare-and-set writer (`recordedPaymentWrite`), the `a_invoice_recorded_payment_guard` path (`record_admin_payment` rpc use), `paymentChecks` calls, `reverseMonth`/`methodField` logic, `fetchEnrolledStudentIds`.
- Improvements: danger-tinted "what will change" box in the reverse dialog; brass underline on the changed row after success (brief D3); stack the five tiles 2x3 on phone with `shrink-0` amounts.

### 2.6 Finance > Audit (reconciliation register) - `ReconciliationRegister.tsx` (405)
- Does: the 16 Nov audit's disputed family-months; admin decides each once.
- Data: `tuition_reconciliation_items` select, `invoices` (current holdings), rpc `decide_tuition_reconciliation_item`.
- Figures: BROWSER `buildLegs(...)`, `legsProblem`, `totals` in `lib/reconciliation.ts` build the money legs the RPC then validates; amounts typed via `parseCash`.
- States: `<Loading />`, error panel (`:88-90`), toast on success/failure; success is toast only (no Seal, correct per D3 "audit decisions: words and a static glyph"); `saving` blocks close; waits for RPC.
- Destructive: a decision is final ("settled once") but there is no AlertDialog; the Dialog has a required note and a computed problem line (`:247-253`).
- Table: `overflow-x-auto` (`:119,161`), tabular 9. Ivory: full.
- DO NOT TOUCH: `buildLegs`/`allowedDecisions`/`legsProblem` imports, `decide_tuition_reconciliation_item` call and its argument shape (`:280-284`), the `holds` bill read, `AUDIT_DIFFERENCE`.
- Improvements: a closing summary line "You are settling X as Y; this cannot be changed" above the button; static glyph column for decided/undecided; phone: item card instead of horizontal scroll.

### 2.7 Finance > Expenditures - `ExpendituresManager.tsx` (355) + `RecurringExpendituresManager.tsx` (752)
- Does: one-off and recurring costs for a month, with allocation to class or staff.
- Data: direct `supabase.from("expenditures")` insert/update/delete (BROWSER writes, no edge function); recurring templates; `lib/finance/allocationTarget`.
- Figures: BROWSER `Math.round(parseFloat(amount))` (`ExpendituresManager.tsx:147`); `dueThisMonth` sum (`RecurringExpendituresManager.tsx:635`).
- States: loading/error toasts; delete success toast.
- Destructive: ONE-CLICK DELETE with no confirmation (`ExpendituresManager.tsx:335-338` calls `deleteMutation.mutate(exp.id)`). Recurring template delete uses native `window.confirm` (`RecurringExpendituresManager.tsx:716`).
- Ivory: partial (Expenditures 4 legacy tokens, 0 hec).
- DO NOT TOUCH: both mutations' payloads, `source_kind/source_key` columns (payroll rows are protected by a DB trigger; the UI must keep not editing them), `allocation_*` field mapping, `Math.round(parseFloat())`.
- Improvements: AlertDialog per DS s.14 for delete naming category, amount, date; hide edit/delete on payroll-sourced rows with a lock glyph and words; amounts right-aligned tabular in the table.

### 2.8 Finance > Discounts - `DiscountManager.tsx` (636)
- Does: assignments list, bulk end, remove. AlertDialogs "End Discount Now?", "Remove Discount Assignment?", "End N Discounts?" (`:546,578,606`). Money-guard reason dialogs (4.1) wrap changes. Ivory: full. Loading/error present.
- DO NOT TOUCH: guarded-change calls and `MoneyInputDialog` wiring, assignment date semantics (a discount counts when in force on at least one day).
- Improvements: show the months/children affected in the confirm copy; phone card layout.

### 2.9 Finance > Siblings - `SiblingDiscountCompute.tsx` (468)
- Does: preview and run `compute-sibling-discounts`; per-family override percent or disable.
- Data: edge function (SERVER decides the winner class). BROWSER: `recalculatedDiscount = Math.round(result.winner_base * (effectivePercent / 100))` (`:278-282`) - a second discount calculation shown for the override preview. Default percent literal `5` (`:277`, AGENTS says never `|| 5`; here it is an object default).
- States: loading 13 refs, empty ("No families found", `:273`). Ivory: full.
- DO NOT TOUCH: the two `compute-sibling-discounts` invocations, `familyOverrides`, `chooseSiblingClass` payload, the percent default semantics (0 = off).
- Improvements: label the recalculated figure "estimate, the function decides on Apply"; warning panel (not a number) while unresolved.

### 2.10 Single Family / Batch Family payment - `SmartFamilyPaymentModal.tsx` (578), `BatchFamilyPaymentModal.tsx` (696)
- Does: pay several siblings' debt with one amount (single), or many families at once with progress (batch).
- Data: `calculate-tuition` (debt per child), edge `smart-family-payment`; month confirmation via `useTuitionMonthConfirmation`.
- Figures: BROWSER allocation preview `Math.min(sibling.debt, remaining)`, `afterDebt`, `totalFamilyDebt`, leftover, `totalApplied` (`SmartFamilyPaymentModal.tsx:205-228`); batch `grandTotalDebt`, `grandTotalPayment`, "settle all" fills each family's debt (`BatchFamilyPaymentModal.tsx:249-268`). The server allocates for real; the preview is a second implementation of the rule.
- States: loading 14/10 refs; errors via `functionErrorMessage`; success: toast and `showSeal("Recorded")` after the function answers (`Smart:262-267`; batch only when every row succeeded, `:331`); batch has a processing step with progress (`Math.round(completed/total*100)`, `:324`).
- Ivory: full, tabular 12/16.
- DO NOT TOUCH: both payload objects (`smart-family-payment` body), idempotency/month fields, `tuitionMonth.confirmed` gates (`:~240`), the sibling debt reader, the allocation preview math (it must keep matching the function).
- Improvements: show "preview" caption on the allocation table; make batch results a table with per-row state glyphs; phone: stepper.

### 2.11 Record payment per bill - `RecordPaymentDialog.tsx` (333) and `BatchPaymentDialog.tsx` (353)
- Does: one child's payment or correction (mode toggle), or selected children in batch from the Tuition list.
- Data: `lib/recordPayment.ts` -> `record-payment`; `lib/invoiceStatus.ts` `labelForPayment`.
- Figures: BROWSER optimistic cache patch after the server answers: `debt = max(0, fp - recordedAfter)`, `credit`, `balance`, `status` (`RecordPaymentDialog.tsx:128-148`), then invalidation refetch.
- States: saving; duplicate/unanswered-attempt toast with "different payment" action (`:118-128`); description states "It is saved as soon as you confirm" (`:195`). Success waits for the answer: toast then `showSeal("Recorded")` (not for corrections, `:166`).
- Destructive: correction mode deducts; no separate confirm.
- Ivory: full.
- DO NOT TOUCH: `paymentKeys` use, `recordPayment(...)` argument object including `expectedRecorded`, `waitingDuplicateMessage`, `settle`, the cache key `["admin-tuition-live", month]` write.
- Improvements: render the post-record balance from the refetch (no optimistic arithmetic) and show a static "Recorded" line in the row; correction mode gets the danger-tint "what will change" box.

### 2.12 Close Month (tuition snapshots) - `CloseMonthDialog.tsx` (240)
- Does: snapshot every billed child for the month into `monthly_finance_snapshots` (audit-grade), with optional supersede.
- Data: `fetchBilledStudentIds`, `calculate-tuition-bulk` in chunks of 200, `useMonthSnapshots`. Figures SERVER.
- States: `loadingTargets`, progress, success toast (`:101`), error toast. Reason fields (close reason, supersede reason). Ivory: full.
- Note: separate from payroll close (4.2); two different "Close month" actions with the same wording.
- DO NOT TOUCH: the chunking and the snapshot write, `allowSupersede` semantics, `alreadyClosedIds` diff.
- Improvements: name it "Close tuition month" to distinguish from payroll; summary line "N new, M already closed".

### 2.13 Reverse payment (ledger) - `LedgerBalanceInspector.tsx` (393), in Automation > Repair & Debug
- Does: inspect one student's ledger entries and reverse a payment via `delete-payment`.
- Figures: BROWSER running balance `reduce(sum + debit - credit)` (`:122`) for display.
- Destructive: AlertDialog "Reverse Payment" (`:362`): "This will reverse the payment and all related ledger entries. Invoice statuses will be updated accordingly.", reason required, button "Reverse Payment". Not named amount/child in the body; no danger panel.
- Ivory: partial (5 legacy tokens, 0 hec). Admin-only repair tool, no visible entry beyond Automation > Repair & Debug (`AutomationTab.tsx:82`).
- DO NOT TOUCH: `delete-payment` invoke and its body, `reversingPayment` state, the ledger running balance.

### 2.14 Other Automation money tools (all in `AutomationTab.tsx`, `Repair & Debug`)
`ManualTuitionRecalc.tsx` (calculate-tuition), `InvoiceStatusManager.tsx` (label repair via `lib/invoiceStatus`), `PaymentIntegrityRepair.tsx`, `GenerateTuition.tsx` (calculate-tuition per child, also duplicated in dead `Finance.tsx`), `MoneyChangesReview` (4.1). All partial Ivory (0-5 legacy tokens, 0 hec). DO NOT TOUCH their invoke bodies. Improvements: put a "who may use this" warning panel at the top of the tab, and use the DS destructive dialog on every write.

---------------------------------------------------------------------
## 3. Tuition pages (`src/pages/Tuition.tsx`, 226 lines)

### 3.1 Family / student view (`/tuition`, roles student and family)
- Does: month picker, current balance (largest figure), base, discounts, total payable, recorded pay, "received with thanks" line, session table (date, rate, status), invoice download.
- Data: `useStudentMonthFinance(studentId, month)` (hook re-exports `formatVND` from `lib/money`, `:236`), `getPaymentStatus`/`getIvoryTuitionStatusBadge`, `InvoiceDownloadButton` (HEC Docs invoice, print preview fallback).
- Figures: SERVER (calculate-tuition via the hook). BROWSER: none beyond choosing which to display (`getBalanceDisplay`, `:115-124`).
- States: `PageLoading` (`:97`), empty "No tuition record found" (`:135`), no student picked (`:85`), NO error branch: a failed hook reads as `!tuitionData`, i.e. "No tuition record found" (a failure shown as empty).
- Money pattern: closest to DS s.14: sans, ink, tabular, nowrap, display size, discount as `-` ink. Missing: the 2px ink rule under the total, an "Overdue since" line, the "unresolved" warning panel for an unresolved sibling discount. Session status chip uses leaf tint (OK) with words.
- Ivory: full. Phone: 1 column grid, table in shared scroll wrapper.
- Hook-order smell: `useStudentMonthFinance` is called after role-based early returns (`:83` vs `:44,69`); safe only because a role cannot change in a session. Do not "fix" without care.
- DO NOT TOUCH: `useStudentMonthFinance`, `getPaymentStatus` arguments, `getBalanceDisplay` rules (debt shown plain, credit with `+`), `formatVND` sources, `TuitionBi`/`ReceivedWithThanks` copy components.
- Improvements: error panel with retry; DS total rule and overdue line; the `sincePaid` sentence (`src/lib/sincePaidLine.ts`) is not shown here, check `StudentTuitionTab.tsx` (adjacent component, not read).

### 3.2 Admin view of `/tuition` and `/students/:id/tuition`
- Renders `AdminTuitionList` (426 lines), a SECOND, older admin tuition list (month and filters in the URL: `month`, `filter`, `confirmation`) with `RecordPaymentDialog`, a "Smart Family Payment" button and the review-queue link. Duplicate of Finance > Tuition (`AdminTuitionListEnhanced`).
- `:id` is ignored (see section 1). Canonical should be `AdminTuitionListEnhanced`.
- Teacher on `/tuition` sees "Access denied" (`:68-80`) in a legacy card.
- DO NOT TOUCH: `AdminTuitionList` data hook, URL param handling in `setParam` (`:30-39`), `maxMonth`.
- Improvements: make `/students/:id/tuition` open the child's bill (search filter preselected) or remove the broken link; retire the older list.

### 3.3 Tuition review queue - `/admin/tuition-review` (`TuitionReviewQueue.tsx` 326, `StudentTuitionReviewCard.tsx` 268)
- Does: invoices flagged `needs_review`; confirm one or many (`confirm-tuition`), per-flag groups, adjusted notes.
- Data: direct `invoices` select with `*`, `confirm-tuition`, `calculate-tuition` (re-run on a card). BROWSER: `totalVND`, `totalDifference` sums (`:105-113`), `discountPercent = round(discount/base*100)` (`StudentTuitionReviewCard.tsx:100-102`).
- States: `isLoading` only, no error branch (a failed select renders as empty); success toasts; bulk "confirm selected" has no confirmation dialog (`handleConfirmSelected`).
- Entry: only via buttons/alerts listed in section 1; not in the menu.
- Ivory: full. DO NOT TOUCH: `confirm-tuition` bodies (`{invoiceIds, adjustedStatus}`), `confirmation_status` groupings, `review_flags` reading.
- Improvements: confirmation sentence "Confirm N bills totalling X"; add error state; sticky action bar on phone.

---------------------------------------------------------------------
## 4. Money guards and approvals

### 4.1 `components/admin/money-guard/*` (MoneyGuardDialog 84, MoneyInputDialog 130, MoneyChangesReview 104, ReachTable 30)
Shared reason dialogs for any change that touches bills (attendance repair, class fee history, enrolments, discounts, create family). Server preview (`guarded-change-refresh`, `useMoneyChange`) decides what is required (reason, tick, correction reason, second-admin approval). Ivory: partial/none-ish (13 legacy tokens, 0 hec; `text-sm`, `border-destructive/50`). Loading = "Checking..." text; error `role="alert"`. Buttons "Keep as it was" / submit. Used from other areas (ClassSettings, ClassEnrollments, discounts), so it is a SHARED file.
DO NOT TOUCH: `moneyRequirements`, `useMoneyChange`/`useMoneyInput`, `payReachLines`, `ReachTable` data, the plan/approval flow, `onSubmit` handlers.
Improvement: one restyle to DS s.14 destructive-dialog recipe (what will change panel in danger tint); presentation only.

### 4.2 Payroll lock, see 5.2.

---------------------------------------------------------------------
## 5. Payroll

### 5.1 Admin Payroll tab - `tabs/PayrollTab.tsx` (475)
- Does: month select (last 6 months only, `:168-171`), open/closed badge, Add to Expenditures, Export CSV, three total cards, mismatch panel, staff table, `PayrollMonthLock`.
- Data: `calculate-payroll {month}` mapped by `lib/payrollRows` (SERVER; `live` block used for closed months, AGENTS rule), `payroll_periods` select, `expenditures` upsert (BROWSER write) with `source_kind:"payroll"`, `source_key` (`:101-117`), re-checks period status on click (`:89-94`).
- BROWSER arithmetic over the function's figures: `grandTotalEarned/Projected/Expected`, `grandVariance` (`:173-176`), CSV totals (`:149-155`), table totals row (`:446-466`), `Math.abs` for display. Per-row amounts are the function's.
- States: loading is bare text "Loading payroll data..." (`:188`, not even `PageLoading`); error card with a clear "No figures are shown" sentence (`:193-207`, good); empty "No payroll data available" (`:372`); period check badge "Checking whether this month is closed...".
- Money pattern: card values `font-sans tabular-nums whitespace-nowrap text-hec-h1` (good); warnings amber with icon and words; totals row has `border-t-2 border-hec-ink` (good). Badges for counts (Held/Scheduled) are filled `Badge` variants.
- Table: shared Ivory Table, 9 columns, no phone card variant (horizontal scroll), name cell `min-w-40`.
- Destructive: none direct; "Add to Expenditures" is a write without confirm (upsert, idempotent by key).
- Ivory: full (0 legacy, 27 hec).
- DO NOT TOUCH: both queries and their keys, `payrollRows(data?.payrollData)`, the `live={...}` prop mapping to `PayrollMonthLock` (`:258-263`), the booking mutation (`:86-127`), `canBookPayroll`, CSV builder (`:129-166`), grand total reducers, `describeRate`/`effectiveRateVnd`.
- Improvements: skeleton shaped like cards + table with the "waiting for the payroll function" text; a phone card per staff row; confirm dialog stating "Book N lines totalling X to expenditures (idempotent)".

### 5.2 Month close/reopen - `payroll/PayrollMonthLock.tsx` (343)
- Does: close the month (`close-payroll-month`, snapshots payroll_lines, books costs, locks), reopen with reason, show drift after close, carry a correction into the next open month (needs a second admin when thresholds say so).
- BROWSER: `earned = live.reduce(...)` (`:214`) displayed in the "Closing records X" sentence; drift from `lib/payrollDrift`.
- States: `act.isPending` label swaps ("Closing...", `:248`), toasts; approval sent state; closed note when no drift.
- Destructive: CLOSE has NO confirmation: single click `act.mutateAsync({action:"close"})` (`:242-250`) while the explanatory sentence sits below the button (`:253-257`). Reopen is an inline panel with reason (min 3 chars) in warning tint and a `destructive` button (`:259-289`), reasonable.
- Brief D3 motion (lock glyph closing once, 420 ms): not built; glyph swaps statically.
- Ivory: full.
- DO NOT TOUCH: the three mutations (close, reopen, carry, approval request), `payrollDrift` call, `nextOpenMonth`, `approvals` helpers, the `live` contract (`LiveStaffTotal`).
- Improvements: put the sentence before the button and make Close a confirm dialog naming month and total; add the lock-glyph motion per D3; sentence "Closed on <date> by <person>" in the header.

### 5.3 Teacher payroll page - `pages/TeacherPayroll.tsx` (374) + `teacher/TeacherPayrollCalendar.tsx` (199)
- Does: own month navigation (prev/next, calendar), cards (held sessions, hours, amount earned, projected, Lost Income), calendar with earned-by-day, session table (date, class, time, status, amount), CSV export, banking info card, duration-variance notice.
- Data: `calculate-payroll {month, teacherId}` mapped by `lib/teacherPayrollView.ts` (SERVER; own row from JWT); realtime on `sessions` / `session_participants` invalidates the query (`:84-105`).
- Figures: SERVER; "figure unavailable" for a missing amount (`:339-341`, `TeacherPayrollCalendar.tsx:171-173`) - good; `(minutes/60).toFixed` hours only for CSV (`:146`); `view.totalHours` shown with `.toFixed(1)` (`:271`).
- States: `PageLoading` (`:200`), not-found/empty ("No paid lessons for you in <month>" vs "Unable to load"), closed-month notes (`:225-240`). No distinct error state (a thrown query becomes "Unable to load payroll data").
- Money pattern: DS compliant (sans, tabular, nowrap, ink); Lost Income card warn-tint with icon (words, not colour only). Min touch size on arrows.
- Ivory: full. Phone: cards `sm:grid-cols-2 lg:grid-cols-3`, table scroll inside shared Table.
- DO NOT TOUCH: the invoke and `teacherPayrollView` mapping, all `view.*` reads, the CSV builder (`:136-166`), the realtime channel, `lostIncome` shape.
- Improvements: error panel with retry distinct from "no lessons"; per-day amounts on the calendar as chips with text; sticky totals strip on phone.

### 5.4 Admin view of one teacher - `admin/teacher/TeacherProfilePayroll.tsx` (229)
- Same function and mapper (`:35-45`). Cards for Projected and Current (`:70-100`) with `payrollData?.x || 0` and NO loading or error state: while loading or after failure it shows `0 ₫` (violates D3 "a figure is there or figure unavailable"). `totalSessions` is a count reduce (`:48`). Per-session table `(minutes/60).toFixed(1)h` (`:205`).
- Ivory: full. DO NOT TOUCH: the invoke + mapper, class breakdown grouping (comes from the same response), the closed-month sentences.
- Improvement (highest value): skeleton + "figure unavailable" instead of `|| 0`.

### 5.5 Pay rate editors - `admin/staff/PayRateHistory.tsx` (280), `PayRateFields.tsx` (106)
Effective-dated rate history on teacher/TA drawers (`TeacherEditDrawer`, `TAProfileDrawer`). Not read in depth. DO NOT TOUCH: effective-date save logic, `payRate`/`payHistory` mirrors (pairs with `_lib`). Ivory: PayRateHistory full, PayRateFields partial.

---------------------------------------------------------------------
## 6. Reports (`tabs/ReportsTab.tsx`, depths at `:73-85`)

| Screen | File | Source | Browser money arithmetic | States | Ivory |
|---|---|---|---|---|---|
| Executive | `reports/ExecutiveReport.tsx` (227) | `useFinanceSummary(month)` (INVOICES table sums, NOT calculate-tuition-bulk), `paymentChecks` | `collected %` (`:66`), `margin %` (`:95`), prior-month deltas | loading/error refs present | full |
| Top level / Class Finance | `reports/OperationalReports.tsx` (858) | calculate-tuition-bulk `classNet`, calculate-payroll, SQL overhead split, `FamilyPaymentActivityLog` | `net = t.net - payroll - overhead`, `Math.round` per cell, `sumKnown`, totals, break-even (`:340-402,799`) | unavailable handled per cell (`null` = Unavailable component); 25 tabular-nums | full |
| Forensic > Payment trail | `reports/ForensicPaymentTrail.tsx` (153) | payments + ledger | sum skipping historical rows (`:67`) | loading/error | full |
| Forensic > Student accounts | `StudentAuditRoster.tsx`(324), `StudentAuditPanel.tsx`(502), `StudentStatementPrint.tsx`(155) | edge `student-audit` via `useStudentAudit`; statement via HEC Docs `tryMakeDocument("statement")` (`ReportsTab.tsx:51`) else print portal | `totalOwed` sum (`Roster:162`), `sessionsCountStored` sum | loading/empty | full; print raw (intentional) |
| Checks | `reports/ChecksPanel.tsx` (43) + `ProblemsList.tsx` (248) | `useCheckProblems` -> `calculate-tuition-bulk`, `tuition_bill_gaps`, etc., `buildProblems` | none (the badge is `problems.length`) | loading/error/notes | full |

Money pattern note: `MonthMoneyTiles.tsx` / `Tile` (`finance/MonthMoneyTiles.tsx:9-17`) uses `truncate` on the amount and `tone="leaf"` (green) on "Total recorded" (`:34`): DS s.14 allows green only for "fully paid" and forbids truncating a number. Tiles use raw `text-xs`, `text-xl` instead of hec type tokens.

DO NOT TOUCH (Reports): `useFinanceSummary`/`useFinanceOverview`, `splitPayrollByClass`, `classNet` use, `sumKnown`, `breakEven`, `monthTotals`/`paymentChecks`, `buildProblems`/`problemLines`, `student-audit` invoke, `tryMakeDocument("statement", ...)` payload, the single-print-portal rule (`ReportsTab.tsx:33-35`).

Duplicate-source problem: Finance > Summary (calculate-tuition-bulk) and Executive/Overview (`useFinanceSummary`, summing saved invoices) report similarly named figures from different sources; the Executive header claims "the same figures as Finance > Summary" (`ExecutiveReport.tsx:7`). Presentation work must not merge them, but should label the source or reconcile in a later brief.

### 6.1 Checks sub-views (all in Reports > Checks, `ChecksPanel.tsx:30-40`)
| Component | Does | Data | States | Ivory | Do not touch |
|---|---|---|---|---|---|
| `ProblemsList` | one entry per problem with why, figures, fix buttons | `buildProblems` (`lib/checkProblems.ts`), invokes `calculate-tuition`, `guarded-change-refresh` | loading/error/notes | full | the fix handlers, "Keep as charged" localStorage per-figures key, `approveClosedBill.ts` |
| `TuitionBillCheck` (211) | bills missing/zero/not matching register; run `refresh-month-bills` | rpc `tuition_bill_gaps`, `tuition_bill_check_runs` | loading + future month disabled, toast results | full | `fetchBillGaps/fetchBillRun`, `refresh-month-bills` body, `canRecalculate` rule (current + previous month) |
| `PendingChangeBills` (137) | money/lesson changes whose repricing is pending; finish via `guarded-change-refresh` | pending tables | 1 loading ref, 3 error refs | no raw palette; token mix not measured | pairs `refresh_pairs`, invoke body |
| `AttendanceEvidenceCheck` (335) | attendance vs proof; `attendance_apply_evidence` dry-run first, then `mark-attendance`, `calculate-tuition`, `refresh-month-bills` | rpc + functions | partial | full | dry-run-first sequence, p_from/p_to |
| `ClosedMonthChanges` (387) | closed-month bills held as charged; admin checks and approves with a reason | calculate-tuition-bulk (read only), `approveClosedBill` -> calculate-tuition `force` | NO loading ref (load on press); legacy classes 20 + raw amber at `:108` | PARTIAL, only raw palette in scope | the bulk call, `held.changes` rendering data, `force:true` + `reason` body |
| `SiblingSwaps` (164) | dry-run then apply of swap-by-payments | compute-sibling-discounts `swapByPayments` | 2 load refs | partial (9 legacy, 0 hec) | dry-run flag semantics, body |
Improvements: bring `ClosedMonthChanges` and `SiblingSwaps` to hec classes (highest-value token cleanup in this tab); put every "approve/force" behind the DS s.14 dialog; phone: collapse each check card by default.

---------------------------------------------------------------------
## 7. Invoices, statements, documents
- `components/invoice/InvoiceDownloadButton.tsx` (120): HEC Docs invoice first (`:39`), else a Dialog with `InvoicePrintView` (225, print, raw palette, own `lib/invoice/formatter` for VND, intentional). Success: toast "Invoice downloaded" with filename; waits for the Worker; error toast. Ivory: button none (0/0 hec), print raw.
- DO NOT TOUCH: `fetchInvoiceData`, `invoiceDocData`, `tryMakeDocument("invoice", ...)`, `InvoicePrintView` figures (`:107` sums `net_amount_vnd ?? amount_vnd` for display of lines), print CSS, `lib/invoice/formatter`.
- Entry: per-child buttons (`TuitionStudentCard.tsx:158`, family `Tuition.tsx:132`, `StudentTuitionTab`, `TuitionCard`).
- Improvement: loading label "Preparing invoice..." with the filename afterwards; keep the print path untouched.

## 8. Student discounts, family explainer, activity
- `admin/discount/*` (StudentDiscountsTab 446, SiblingDiscountCard 243, Assign/Edit/EditEnrollment modals): on the student detail page (`pages/StudentDetail.tsx`). Money-guard reasons; `SiblingDiscountCard` shows the winner class and amount as returned. Ivory: StudentDiscountsTab/SiblingDiscountCard full; the three modals partial/none (0-2 legacy, 0 hec). DO NOT TOUCH the guarded submit, percent/amount fields, `effective_from` handling.
- `FamilyTuitionExplainer.tsx` (110): admin AI explanation (`explain-family-tuition`); refuses while unresolved (409). DO NOT TOUCH invoke, no browser pricing.
- `FamilyPaymentActivityLog.tsx` (295): in Reports > Top level; read-only log; loading 2.
- `AdminAlerts.tsx` (433): queue chips that deep-link to review (`:258-260`).

---------------------------------------------------------------------
## 9. Browser arithmetic on money: complete list (flag for the lead)

| # | File:line | What is computed | Status |
|---|---|---|---|
| 1 | `SiblingDiscountCompute.tsx:278-282` | `round(winner_base * percent/100)` override preview | second discount rule in the browser; highest risk |
| 2 | `SmartFamilyPaymentModal.tsx:205-228` | per-child applied/remaining/afterDebt/leftover | mirrors `smart-family-payment`; server authoritative |
| 3 | `BatchFamilyPaymentModal.tsx:249-268,324` | grand debt/payment totals, settle-all fill, progress % | sums + fills |
| 4 | `RecordPaymentDialog.tsx:128-148` | optimistic `debt/credit/balance/status` from `recordedAfter` and `finalPayable` | patches cache after server answer, then refetch |
| 5 | `QuickPayPanel.tsx:86,98,325` | outstanding = finalPayable - recorded_payment; totals | sums |
| 6 | `AdminTuitionListEnhanced.tsx:71-82` | bill totals, collected, outstanding, collection rate | sums/ratio of server figures |
| 7 | `hooks/useFinanceSummary.ts:37-47,88-91` | sums of saved `invoices` rows, collection rate, net actual/projected; `payrollError ? 0` silent zeros | second source; zero on failure |
| 8 | `hooks/useFinanceOverview.ts` | sums of calculate-tuition-bulk; net | documented as sums only |
| 9 | `reports/OperationalReports.tsx:340-402,799` | class net = tuition - payroll - overhead, rounding, totals, break-even | composes server pieces |
| 10 | `reports/ExecutiveReport.tsx:66,95`, `finance/MonthMoneyTiles.tsx:23` | collected %, margin % | ratios |
| 11 | `tabs/PayrollTab.tsx:149-155,173-176,446-466` | grand totals, variance, CSV total row | sums over function rows |
| 12 | `payroll/PayrollMonthLock.tsx:214` | `earned` sum in the close sentence | display only |
| 13 | `TuitionReviewQueue.tsx:105-113`, `StudentTuitionReviewCard.tsx:100-102` | review totals, discount % | display only |
| 14 | `ReconciliationRegister.tsx` via `lib/reconciliation.ts` `buildLegs` | money legs sent to the RPC | server validates (`decide_tuition_reconciliation_item`) |
| 15 | `LedgerBalanceInspector.tsx:122` | running balance | display only |
| 16 | `ExpendituresManager.tsx:147`, direct table insert/update/delete | amount rounding and a browser-side write to `expenditures` | payroll rows protected by DB trigger |
| 17 | `PayrollTab.tsx:86-127` | `expenditures` upsert of `totalEarned` per staff | idempotent by key, period re-checked |
| 18 | `FamilyPaymentModal.tsx:172-217` (DEAD) | `total_amount - paid_amount` (cumulative `paid_amount`, which AGENTS says reads as overpayment) and manual allocation sums | orphan file, delete candidate |
| 19 | class economy: `student/WithdrawModal.tsx:24-25,121`, `DepositModal.tsx:47-60`, `StudentWallet.tsx:56`, `shared/EconomyActions.tsx:113-135` | play-money cash: `floor(points/rate)`, `pointsCost`, max depositable from summed transactions, and `cash_on_hand = max(0, cashOnHand - amount)` written directly after a transaction insert (read-modify-write) | class points economy, not tuition; the write is race-prone |

No browser pricing of tuition (lesson rules, discounts) or payroll (rates, hours) was found in the live screens, only sums and ratios of server figures, the sibling override preview (1), the allocation previews (2, 3) and the optimistic patch (4).

---------------------------------------------------------------------
## 10. Reception

### 10.1 Admin Reception - `tabs/ReceptionTab.tsx` (770), `/admin?tab=reception`
- Does: tabs Content (items: news, events, albums, videos with Drive import), Feedback (read, approve, show on screen, delete), Screen (TV power card, timing, sections, QR codes, display token, preview).
- Data: direct `db.from("reception_items"|"reception_feedback"|"reception_settings"|"students")` (`:93-98`), edge `reception-drive-import` (`:455`), TV power queue (`TvPowerCard`, `:615`). No money.
- States: loading spinner with text (`:116`), error card with a migration hint (`:117-125`), empty per panel.
- Ivory: NONE-ish: 25 shadcn-token classes, 5 hec; `text-2xl font-bold` title; `Badge variant="destructive"` as the pending-feedback count on the tab (`:140`) (DS: red only for danger, no red "new" counts); `Loader2` loading; heading not display font.
- Destructive: four native `window.confirm()` calls (delete item `:227`, delete feedback `:600`, TV off `:664`, new display token `:750`). The token one warns "The TV stops updating until the app is reinstalled": strong consequence in a browser confirm.
- Ivory scope: `public/reception-tv/` is out of scope (ES5). Only this admin screen and `/feedback` are web code.
- DO NOT TOUCH: the `db` queries and `KEY`, `display_token` generation/save (`newToken(`, `:750`), `reception-drive-import` invoke, `youtube_every_minutes` / `play_seconds` semantics, feedback `approved_at`/`may_show` logic, the QR URL defaults (`defaultFeedbackUrl`, `:691`), `TvPowerCard` command queue (`on|off|show`).
- Improvements: replace the 4 `confirm()` with the DS s.14 dialog (esp. token + TV off); swap destructive badge for a warn tone count; token-align Cards and headings.

### 10.2 Public feedback form - `pages/ReceptionFeedback.tsx` (116), `/feedback`
- Does: star rating, message, relation, optional name/contact, consent to show; bilingual labels.
- Data: `reception_feedback` insert only (no select; sender cannot read back), rate-limit message handled (`:44`).
- States: busy spinner, error line (danger tint text), sent thank-you with leaf check. Bilingual (EN · VI). Ivory full (hec tokens, `bg-hec-paper`). Target size `min-h-hec-target` on chips; star buttons `p-1` around `h-9 w-9` icons (about 44 px, ok); rating has `aria-label`.
- DO NOT TOUCH: the insert payload keys (`name, relation, rating, message, contact, may_show`), `slice(0,1000)`, the "no `.select()`" rule, copy about phone numbers never shown.
- Improvement: show a field-level hint when the message is under 2 characters; announce success with `role="status"`.

---------------------------------------------------------------------
## 11. Admissions, registration and access

### 11.1 Claim access - `pages/ClaimAccess.tsx` (186), `/claim` (public, `StartupGuard.tsx:19`)
- Does: family enters a one-time code and chooses a password; function signs in and navigates to `/dashboard`.
- Data: edge `redeem-access-code` (hashed, single-use, rate-limited server side), `supabase.auth.signInWithPassword` after success (`:69`).
- States: busy label, error alert (danger tint, `role="alert"`), no loading screen needed. Bilingual only in the description. Ivory full. The password is typed in a browser field: this is the real family flow, not a test.
- DO NOT TOUCH: the invoke body `{code, new_password}`, uniform error handling (`:57-65`), the post-success sign-in and navigate, `MIN_PASSWORD`, "reveal nothing before a valid code" rule.
- Improvements: Vietnamese labels under the English ones on every field; large code input with paste support; a visible "need a new card? ask the front desk" line.
- Risk: auth.

### 11.2 Front-desk access - `access/StudentAccessManager.tsx` (413) in Data > Account Management (`DataTab.tsx:350`)
- Does: search a child, "Issue" a one-time code (account created if missing), print the access card (HEC Docs `access-card` first, `html -> pdf` fallback), copy login text; plaintext code held only in component state.
- Data: edge `manage-student-access` (search, load, issue), `AccessCardDocument.tsx` (108, print, 11 raw palette classes by design).
- States: search spinner, toasts for every failure; "Account created and card ready" success (`:139`).
- DO NOT TOUCH: invoke bodies, the "code lives only in state, cleared on move" rule, card layout and text, `tryMakeDocument("access-card", ...)` payload (`:152`), `claimUrl` (`:159,180,389`).
- Improvements: a confirm sentence before re-issue ("the old code stops working"); success shown inline beside the card, not only by toast; Ivory full. Risk: auth.

### 11.3 Enrolment requests - `EnrollmentRequestsManager.tsx` (175), top of Students tab
- Does: pending requests; approve enrols through the checked money path (`useMoneyInput` + `MoneyInputDialog`) and then marks approved; decline marks declined.
- Data: `enrollment_requests` select (error not handled, empty on failure) and update from the browser (`markResolved`).
- States: loading; toast with an emoji (`"Student Enrolled ✅"`, `:42`): off-system; no error branch for the select.
- DO NOT TOUCH: the "mark approved only AFTER the child is enrolled" order (comment `:55-58`), `approving` ref, money-guard wiring.
- Improvement: DS state words with icon (no emoji), an error state.

### 11.4 Other account creation (not inspected in depth)
`AdminUsersManager.tsx` (388), `UsersManager.tsx` (644, 25 error refs), `DemoAccessManager.tsx` (186), `FamilyForm.tsx` (473, edge `create-family`), `StudentForm.tsx`, `StudentLinkDialog.tsx`, `TeacherLinkDialog.tsx`, `FamilyLinkDialog.tsx`. Listed for completeness; the 4 link dialogs and DemoAccess are partial Ivory (0 hec). All touch auth: do not touch role/permission code or any `invoke` body in a restyle. Account creation path `handle_new_user` is server-side (AGENTS).

---------------------------------------------------------------------
## 12. Operations

### 12.1 Stars Sync - `tabs/StarsSyncTab.tsx` (1255), `stars/StarsRecordsCenter.tsx` (1076), `stars/StarsTools.tsx` (995), `stars/useStarsData.ts`
- Sections (localStorage `hec.stars.section.v1`): Records, Tools, Settle, Setup (`:58,680-692`).
- Data: `stars_sync_connection/cursor/conflicts`, `stars_class_map`, `stars_student_map`, rpc `stars_sync_status`, `stars_sync_readiness`, `stars_sync_resolve_conflict`, edge `stars-sync`, `stars-roster` (names stay in memory only).
- States: loading/error per query; four AlertDialogs for risky actions with the right wording ("Unmap {class}?", "Unmatch this child?", `:1219-1249`) styled `bg-hec-danger-fill` (good); `StarsTools` "Link anyway" dialog (`:851-865`). Filters in localStorage hold numbers not names (AGENTS).
- Ivory: full (49 hec in the tab). Largest files in scope: cost of restyle is size, not risk. `.toLocaleString()` counts (`StarsRecordsCenter.tsx:770-991`) not money.
- DO NOT TOUCH: no auto-link ever (AGENTS: "the link tool suggests, an admin decides"), `lib/starsRecords.ts`/`starsLink.ts` calls, the mapping writes, localStorage keys, Pixel Pal names never saved.
- Improvements: sticky section nav with counts; table-to-card on phone for the records table; "stuck" count as warning panel with words.

### 12.2 Attendance tools (admin)
- `AttendanceRepairTool.tsx` (274, Automation > Repair): `repair-attendance` edge call, wrapped by `MoneyGuardDialog`. Ivory partial (0 hec).
- `AttendanceEvidenceCheck.tsx`: see 6.1.
- `PastAttendanceEditor.tsx` (300): in class settings, money-guard wrapped.
- DO NOT TOUCH: the `repair-attendance` body, the guard's `set_marks` op, proof rules (`attendance_proof_*`).

### 12.3 Automation shell - `tabs/AutomationTab.tsx` (213)
Three tabs: Bulk Operations (SessionGenerator, GenerateTuition, BulkEnrollmentDateSetter, BulkRebuildSessions, BulkSessionDelete, CancelOverridesReview, Approvals, MoneyChangesReview, TuitionBulkDownload), Repair & Debug (5 tools), Gamification (`XPSettingsManager`). Money tools sit beside scheduling tools; no confirm dialog at tab level.

### 12.4 Class economy (play-money)
- `student/StudentWallet.tsx` (167): "My Bank - {class}", points, cash on hand, withdraw/deposit/history (rendered from `ClassWallets` on the student home pages). Figures: `students.cash_on_hand` and pending count direct (BROWSER potentialCash `floor(points/rate)` `:56`). No loading/error state (defaults to 0). Ivory full. A framer-motion fade/slide of 420 ms on mount (`:62-65`).
- `WithdrawModal`/`DepositModal`/`StudentLedger`: inserts `economy_transactions` and notifications from the browser (items 19).
- `shared/EconomyActions.tsx` (190): teacher approve/reject via rpc `economy_process` (`:38`), `LogSpendButton` direct writes; has an `ivory ? hec : raw-palette` dual branch (`:71,81,154`).
- `teacher/ClassEconomySettings.tsx` (160): class settings, loading present.
- DO NOT TOUCH: `economy_process` rpc, transaction inserts and the cash_on_hand update, the points-to-cash rate math, notification inserts.

---------------------------------------------------------------------
## 13. Highest-value presentation-only changes (ranked)
1. Destructive actions to the DS s.14 dialog: expenditure delete (none today), payroll Close (none), reconciliation decision, 4 native confirms in Reception, token/TV-off.
2. Money tiles and cards: remove `truncate` and the green tone from `Tile`, add the 2px ink rule under totals; "figure unavailable" instead of `|| 0` / `?? 0` (TeacherProfilePayroll, FinanceSummary, useFinanceSummary consumers).
3. Loading and error states: PayrollTab bare text, Tuition family view (error shown as empty), TuitionReviewQueue and EnrollmentRequests (error shown as empty), ClosedMonthChanges.
4. Token cleanup of the legacy-class files: ReceptionTab, ClosedMonthChanges, SiblingSwaps, money-guard dialogs, LedgerBalanceInspector, FamilyPaymentEditModal(dead), PayrollManager(dead).
5. Phone: card variants for the Payroll table, Reconciliation register, Recorded list; Finance tabs as grouped select.
6. Remove or redirect dead/duplicate entries (Finance.tsx, FamilyPaymentModal, StudentTuitionOverview, older AdminTuitionList, Automation's TuitionBulkDownload) only in a package that owns routing.

---------------------------------------------------------------------
## 14. Proposed implementation packages (disjoint file lists)

### Package P1 - Tuition and finance overview
Files: `src/components/admin/tabs/FinanceTab.tsx`, `src/components/admin/FinanceSummary.tsx`, `src/components/admin/finance/MonthMoneyTiles.tsx`, `src/components/admin/finance/PaymentChecksPanel.tsx`, `src/components/admin/AdminTuitionListEnhanced.tsx`, `src/components/admin/AdminTuitionList.tsx`, `src/components/admin/tuition/*.tsx`, `src/components/admin/TuitionPageFilters.tsx`, `src/components/admin/TuitionReviewQueue.tsx`, `src/components/admin/StudentTuitionReviewCard.tsx`, `src/pages/Tuition.tsx`.
(Note: `MonthMoneyTiles` is also imported by `reports/ExecutiveReport.tsx` and `RecordedPaymentManager.tsx`: P1 owns it; P2 and P3 only consume it.)

### Package P2 - Payments, ledgers, expenditures, discounts, documents
Files: `RecordPaymentDialog.tsx`, `BatchPaymentDialog.tsx`, `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `QuickPayPanel.tsx`, `RecordedPaymentManager.tsx`, `ReconciliationRegister.tsx`, `FamilyPaymentActivityLog.tsx`, `CloseMonthDialog.tsx`, `ExpendituresManager.tsx`, `RecurringExpendituresManager.tsx`, `DiscountManager.tsx`, `SiblingDiscountCompute.tsx`, `discount/*.tsx`, `LedgerBalanceInspector.tsx`, `ManualTuitionRecalc.tsx`, `InvoiceStatusManager.tsx`, `PaymentIntegrityRepair.tsx`, `GenerateTuition.tsx`, `TuitionBulkDownload.tsx`, `src/components/invoice/*`, `FamilyTuitionExplainer.tsx` (all under `src/components/admin/` unless shown). Dead files (`FamilyPaymentModal.tsx`, `FamilyPaymentEditModal.tsx`, `StudentTuitionOverview.tsx`, `PayrollManager.tsx`, `src/pages/Finance.tsx`) go here for removal, by the session lead only.

### Package P3 - Reports and Checks
Files: `src/components/admin/tabs/ReportsTab.tsx`, `reports/*.tsx` (ExecutiveReport, OperationalReports, ForensicPaymentTrail, StudentAuditRoster, StudentAuditPanel, StudentStatementPrint, ChecksPanel, ProblemsList), `TuitionBillCheck.tsx`, `PendingChangeBills.tsx`, `AttendanceEvidenceCheck.tsx`, `ClosedMonthChanges.tsx`, `SiblingSwaps.tsx`, `tabs/PaymentDetailsTable.tsx`, `CheckBadge.tsx`, `AdminAlerts.tsx`.

### Package P4 - Payroll
Files: `src/components/admin/tabs/PayrollTab.tsx`, `src/components/admin/payroll/PayrollMonthLock.tsx`, `src/pages/TeacherPayroll.tsx`, `src/components/teacher/TeacherPayrollCalendar.tsx`, `src/components/admin/teacher/TeacherProfilePayroll.tsx`, `src/components/admin/staff/PayRateHistory.tsx`, `src/components/admin/staff/PayRateFields.tsx`.

### Package P5 - Reception, admissions, access, operations, economy
Files: `src/components/admin/tabs/ReceptionTab.tsx`, `src/pages/ReceptionFeedback.tsx`, `src/pages/ClaimAccess.tsx`, `src/components/access/*.tsx`, `src/components/admin/EnrollmentRequestsManager.tsx`, `DemoAccessManager.tsx`, `tabs/StarsSyncTab.tsx`, `stars/*`, `tabs/AutomationTab.tsx`, `AttendanceRepairTool.tsx`, `PastAttendanceEditor.tsx`, `src/components/student/StudentWallet.tsx`, `WithdrawModal.tsx`, `DepositModal.tsx`, `StudentLedger.tsx`, `src/components/shared/EconomyActions.tsx`, `src/components/teacher/ClassEconomySettings.tsx`.

### (b) Regression suites per package (scripts/pgtest unless noted)
- P1: `tuition-pricing.test.mjs`, `tuition-bill-check.test.mjs`, `month-roster.test.mjs`, `class-tuition.test.mjs`, `invoice-status.test.mjs`, `money-format.test.mjs`, `owing-month.test.mjs`, `tuition-prior-balance.test.mjs`, `ivory-scope.test.mjs`, `app-typecheck.test.mjs`; bun: `scripts/tuitionRows.test.ts`, `scripts/siblingRetry.test.ts`, `scripts/siblingDiscount.test.ts`.
- P2: `money-write-paths.test.mjs`, `recorded-payment-guard.test.mjs`, `family-payment-month.test.mjs`, `family-payment-tx.test.mjs`, `historical-payments.test.mjs`, `reverse-deleted-payments.test.mjs`, `ledger-append-only.test.mjs`, `reconciliation-lib.test.mjs`, `reconciliation-register.test.mjs`, `reconciliation-loader.test.mjs`, `recurring-expenditures.test.mjs`, `sibling-swap.test.mjs`, `sibling-hold.test.mjs`, `enrollment-discounts.test.mjs`, `d4-approvals.test.mjs`, `approvals-lib.test.mjs`, `ai-actions.test.mjs`; bun: `scripts/paymentMonth.test.ts`.
- P3: `payment-checks.test.mjs`, `closed-month-changes.test.mjs`, `tuition-bill-check.test.mjs`, `attendance-proof.test.mjs`, `past-cancellations-check.test.mjs`, `sibling-swap.test.mjs`, `money-invariants-check.test.mjs`, `class-tuition.test.mjs`; bun: `scripts/checkProblems.test.ts`, `scripts/attendanceProof.test.ts`. No dedicated suite for `student-audit` or the Executive/Operational screens was found by name.
- P4: `payroll-rows.test.mjs`, `payroll-sessions.test.mjs`; bun: `scripts/payrollCalculation.test.ts`; helper `paylock.mjs`. AGENTS.md names `teacher-payroll.test.mjs` and `teacher-payroll-view.test.mjs`, but neither exists in this worktree's `scripts/pgtest` (141 files); treat the teacher payroll mapping as untested here until they are located.
- P5: `reception-display.test.mjs`, `stars-link.test.mjs`, `stars-records.test.mjs`, `stars-sync*.test.mjs` (core, engine, homework, upgrade), `class-access-request.test.mjs`, `ivory-scope.test.mjs`. No suite found for the access/claim flow, economy wallet or enrolment-requests UI. Also run `scripts/design-tokens-check.mjs` and `scripts/design-rollout-inventory.mjs` for token coverage.
- All packages: `node scripts/pgtest/run.mjs` (AGENTS), `tsc --noEmit -p tsconfig.app.json` (via `app-typecheck.test.mjs`), and `node scripts/run-bun-tests.mjs` for bun suites. A restyle changes classes only; none of these should change.

### (c) Shared files several packages would touch (single writer: the session lead)
- `src/lib/money.ts` (formatVND), `src/lib/invoiceStatus.ts`, `src/lib/payrollRows.ts`, `src/lib/teacherPayrollView.ts`, `src/lib/checkProblems.ts`, `src/lib/reconciliation.ts`, `src/lib/recordPayment.ts`, `src/lib/recordedPaymentWrite.ts` (all money logic: read-only for every package).
- `src/components/ui/table.tsx`, `badge.tsx`, `dialog.tsx`, `alert-dialog.tsx`, `tabs.tsx`, `card.tsx`, `button.tsx`, `loading.tsx` (a confirm-dialog or skeleton recipe change here hits all five packages).
- `src/components/admin/money-guard/*` (used by P1, P2, P5 and by class/enrolment screens outside A3), `src/components/admin/TuitionMonthConfirmation.tsx` (P2 forms), `src/components/MonthPicker.tsx`, `src/components/quest/PageHero.tsx`, `SectionHeader.tsx`, `src/components/fx/showSeal.tsx`, `Seal.tsx`.
- `src/lib/navSections.ts`, `src/components/Layout.tsx`, `src/components/AdminTopBar.tsx`, `src/pages/Admin.tsx`, `src/App.tsx` (entry points, removal of dead routes).
- `src/hooks/useLiveTuitionData.ts`, `useStudentMonthFinance.ts`, `useFinanceSummary.ts`, `useFinanceOverview.ts`, `useCheckProblems.ts` (P1 + P2 + P3 read them; the Summary-vs-Executive source mismatch lives here).
- `src/index.css`, tailwind config, `docs/DESIGN_SYSTEM.md`, `AGENTS.md` (global).
- `supabase/functions/**` and migrations: out of scope for presentation work.
