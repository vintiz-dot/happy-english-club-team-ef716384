Where I am / next step: every file of the package done and committed (written, not run). Next, if the lead wants it: a phone RowList for the card list of Finance > Tuition (it already stacks), and the review queue's stat cards as a StatRow.

# FIN-TUITION status (Package P1: tuition and finance overview)

Branch `aurelia/fin-tuition`, base `dbb49f55`. Nothing was type-checked, rendered or tested (shared machine rule). All paths in the prompt were found where the prompt said; `src/components/family/tuition/` held only `TuitionCopy.tsx`, and I added `TuitionStatement.tsx` beside it (presentational: `TuitionLine`, `TuitionStatementSkeleton`, `UnresolvedPanel`).

## 1. Screens, tabs and dialogs

| Screen | What was wrong | What I changed | Loading / empty / failed / ready | Phone form | Left |
|---|---|---|---|---|---|
| Family / student Tuition (`pages/Tuition.tsx`, non-admin roles) | A failed `calculate-tuition` read showed "No tuition record found" (a parent reads: nothing owed); no 2 px rule; balance called "Current Balance" with no words for what it means; `sincePaid` never shown; unresolved sibling discount shown as plain numbers; labels English only | Order: month control, child's full name (from the shell's cached student list, `skipToken`, no request), then the figure to pay now as the largest figure under the 2 px ink rule, with its words ("To pay now" / "Credit for next month" / "Nothing to pay now", same three branches as `getBalanceDisplay`) and the existing state badge plus its Vietnamese word; the lines as a `<dl>` in the data's order (lessons, discounts with a minus and each discount's name, tuition for the month, carried in debt or credit, `carry.payable` when something was carried in, paid this month); the `sincePaidLine` sentence, English with Vietnamese under it; the closed-month sentence when `heldMessage` is set; "Received with thanks"; the bill button the page already had; the lessons as a list with a state badge | yes (statement-shaped skeleton) / yes ("No tuition charged for <month>", plus "<amount> is still open from earlier months" when `carryOutDebt > 0`) / yes (`ErrorState`, Retry = the hook's `refetch`) / yes; unresolved: a warning panel in words, no total | yes (one column, lessons as a list) | "Overdue since" line (no date in the data) |
| Finance page (`tabs/FinanceTab.tsx`) | PageHero card; stock tab strip; the three actions with phone labels "Single / Batch / Close" | `PageHeader` with the three actions (full words, 44 px, full width on a phone); `UnderlineTabs` with the same nine `sub` values, same `setSearchParams(..., { replace: true })` | children own theirs | yes (actions stack; tab strip scrolls inside itself) | grouping the nine views (inventory idea 1): not done, a navigation decision |
| Finance > Summary (`FinanceSummary.tsx`) | "—" / "..." while loading; a failed read showed a page of 0 ₫; Teacher Salary showed 0 ₫ when calculate-payroll failed; red net with no word; KPI cards | Header kept (Closed / Drift badges and tooltips unchanged); `SkeletonRows` while loading; `ErrorState` + Retry when the read failed; two `Section`s of `StatRow phoneColumns={1}`; Teacher Salary and its projection read "figure unavailable" when `payrollUnavailable`; Net Profit alone under the 2 px ink rule, red only with the word "Loss" | yes / n.a. / yes / yes | yes | - |
| Month money tiles (`finance/MonthMoneyTiles.tsx`, used by Recorded and Executive) | `truncate` cut amounts; "Total recorded" green | `StatRow columns={3} phoneColumns={1}`; no truncation; "Total recorded" ink; "Still owed" red only through `Money tone="owed"` (word "Owed" beside it). `Tile` kept for ExecutiveReport with `truncate` removed | n.a. (render only) | yes | - |
| Checks panel (`finance/PaymentChecksPanel.tsx`) | group toggles and name buttons under 44 px, no focus ring; `text-sm` | 44 px targets, `FOCUS`, names wrap in their column, hec type sizes | n.a. | already stacks | - |
| Finance > Tuition (`AdminTuitionListEnhanced.tsx`, `tuition/*`) | Under a failed read the list said "No students found"; the summary strip pulsed forever after a failure; count at the bottom; toolbar unlabelled icon button and badge chips with `onClick`; table scrolled sideways and had no phone form; status badges in raw palette | `ErrorState` (Retry) in place of the old panel; list region: skeleton / nothing extra under the error / `EmptyState none` (no bills) / `EmptyState filtered` with "Show every bill" / rows; summary strip shows nothing after a failure; toolbar on `FilterBar` with a live "N of M children"; refresh, sort and confirmation labelled; filter chips are 44 px buttons with `aria-pressed`; table on the Aurelia parts (sticky `Thead`, `TdNum`, name as the row link) from `xl`, `RowList` below (name, class, balance, then state / payable / paid / carried in, then Record payment); Ivory status badges (same words, icon + word); "Disc" / "Sib" written out | yes / yes / yes / yes | yes | the card list still uses its own collapsible card (already one column) |
| `/tuition` for an admin (`AdminTuitionList.tsx`, `TuitionPageFilters.tsx`) | "Loading tuition data..." text; "No tuition records found" for both no rows and no match; chips as clickable badges | `SkeletonRows`; `ErrorState` (same words, Retry); `Section`; `FilterBar` with a name/class search (local state, not in the URL), live count, reset; `?month`, `?filter`, `?confirmation` handled by the page exactly as before; chips as 44 px toggle buttons; empty and filtered states | yes / yes / yes / yes | rows already stack | - |
| Review queue (`TuitionReviewQueue.tsx`) | A failed `invoices` read showed "All tuition reviewed!" (failure as success); spinner only; "Confirm All" / "Confirm Selected" did not say how many | Skeleton; `ErrorState` + Retry with the month picker still there; `EmptyState` for each tab; "Confirm all N bills" / "Confirm N selected bills" / "Confirming..."; footer buttons stack on a phone, 44 px | yes / yes / yes / yes | footer yes | stat cards left as cards (change less) |
| Review card (`StudentTuitionReviewCard.tsx`) | "Paid:" showed cumulative `paid_amount` next to one month's total; discount without a minus; 40 px icon buttons named only "Confirm tuition" | Label "Paid, all months to date:" (same figure); discount "-X ₫" when above 0; 44 px buttons whose names include the child; notes field labelled | n.a. | yes | which column to show: see Needs the lead |
| Admin per-student tab (`student/StudentTuitionTab.tsx`, `PriorBalanceBreakdown.tsx`) | Failed read said "No tuition data available"; eight equal cards; red/green tints on balances; ✓ / ⚠ glyphs | Same statement recipe: Outstanding as the largest figure under the 2 px rule with the state badge and its words, then the lines (sessions, base, discounts with detail, current charges, prior balance with its words, history, final payable `carry.payable`, recorded payment); warning panel when the sibling state is `unresolved`; `ErrorState` + Retry; skeleton. Status bar, sincePaid note, class breakdown, session details, `FreeTrialPanel`, `BillFreezePanel`, realtime channels and the dev parity check mounted exactly as before. History toggle says "Show / Hide the earlier months"; lock and drift icons named | yes / yes / yes / yes | yes (one column) | - |

## 2. Defect fixes

- `pages/Tuition.tsx` (failed read, was `:135`): before, `isError` fell into `!tuitionData` and showed "No tuition record found for <month>". After: `ErrorState` "The bill for <month> could not be loaded. This does not mean nothing is owed." with Retry (`refetch`).
- `pages/Tuition.tsx` unresolved sibling state: before, figures shown with no word; after, a warning panel and no total (the hook's own bounded retry is unchanged).
- `finance/MonthMoneyTiles.tsx:15` (was): `truncate` on every amount removed; "Total recorded" `tone="leaf"` removed (ink).
- `FinanceSummary.tsx` (was `:207, :210`): `formatVND(data?.totalSalaryActual ?? 0)` printed 0 ₫ when calculate-payroll failed (the hook sets 0 and `payrollUnavailable`). Now "figure unavailable" in that case; figures otherwise identical. A failed overview read now shows `ErrorState` instead of 0 ₫ everywhere.
- `AdminTuitionListEnhanced.tsx`: a failed read now shows only the error panel, not also "No students found"; `TuitionSummaryCards` no longer shows an endless loading pulse when `stats` is null after a failure.
- `TuitionReviewQueue.tsx`: a failed read now shows `ErrorState`, not "All tuition reviewed!".
- `StudentTuitionTab.tsx`: a failed read now shows `ErrorState`, not "No tuition data available for this month".

## 3. Strings added

Family / student page, in `src/lib/copy/familyTuition.ts` (all `draft: true`, Vietnamese drafted by me, not yet read by a Vietnamese speaker):

| Key | English | Vietnamese draft |
|---|---|---|
| tuition.title | Tuition | Học phí |
| tuition.chooseChild | Choose a child first, with the name at the top of the page. | Vui lòng chọn tên con ở đầu trang trước. |
| tuition.loading | Loading the bill for {month} | Đang tải hóa đơn tháng {month} |
| tuition.failed.title | The bill for {month} could not be loaded | Chưa tải được hóa đơn tháng {month} |
| tuition.failed.body | This does not mean nothing is owed. Try again, or ask the school office. | Điều này không có nghĩa là không có khoản cần thanh toán. Vui lòng thử lại hoặc hỏi văn phòng trung tâm. |
| tuition.none.title | No tuition charged for {month} | Không có học phí tháng {month} |
| tuition.none.body | There is no charge on the bill for this month. | Hóa đơn tháng này không có khoản phí nào. |
| tuition.none.openEarlier | {amount} is still open from earlier months. | Còn {amount} chưa thanh toán từ các tháng trước. |
| tuition.unresolved.title | The family discount for {month} is still being worked out | Ưu đãi anh chị em tháng {month} đang được tính |
| tuition.unresolved.body | So the total is not shown yet. This page asks again by itself. If this message stays, open the page again later or ask the school office. | Vì vậy tổng số tiền chưa được hiển thị. Trang sẽ tự kiểm tra lại. Nếu thông báo này vẫn còn, vui lòng mở lại trang sau hoặc hỏi văn phòng trung tâm. |
| tuition.toPay / credit / nothingToPay | To pay now / Credit for next month / Nothing to pay now | Cần thanh toán / Số dư chuyển sang tháng sau / Hiện không có khoản cần thanh toán |
| tuition.lines (screen readers) | How this is made up | Chi tiết |
| tuition.lessons / discounts | Lessons / Discounts | Các buổi học / Ưu đãi |
| tuition.carryInDebt / carryInCredit | Still open from earlier months / Credit from earlier months | Chưa thanh toán từ các tháng trước / Số dư từ các tháng trước |
| tuition.payable | To pay for {month}, with earlier months | Cần thanh toán tháng {month}, gồm các tháng trước |
| tuition.paid | Paid this month | Đã thanh toán trong tháng |
| tuition.unavailable | Figure unavailable | Chưa có số liệu |
| tuition.held | This month is closed, so the bill stays as it was charged. | Tháng này đã chốt, nên hóa đơn giữ nguyên như đã tính. |
| tuition.lessonsTitle | Lessons in {month} | Các buổi học tháng {month} |
| tuition.col.date / price / status | Date / Price / Status (kept for a table form; unused now) | Ngày / Học phí / Trạng thái |
| tuition.documents | Bill for {month} | Hóa đơn tháng {month} |
| tuition.state.* (Vietnamese under the existing English word) | Settled / Overpaid / Settled later / Underpaid / Unpaid / Open | Đã thanh toán / Trả dư / Đã thanh toán sau / Đã thanh toán một phần / Chưa thanh toán / Chưa phát sinh |

Admin screens: English only, as today; every new admin string is in section 1.

## 4. Needs the lead

- Look by eye: the Finance > Tuition table's sticky `Thead` (top 0) under the page's own sticky summary strip (`top-[72px]`); it may slide under the strip. If so, pass `sticky={false}` on that `Thead` or give it the strip's offset.
- `StudentTuitionReviewCard` shows `invoices.paid_amount` (cumulative, AGENTS "Money"). I only renamed it ("Paid, all months to date"). Showing `recorded_payment` ("Paid this month") instead is a choice of column, so it is yours.
- `useFinanceOverview` (not mine) still turns a payroll failure into 0 inside the hook; the screen now hides those zeros using `payrollUnavailable`. Net is still the hook's figure (it uses booked expenditures when payroll failed, as its notice says).
- The family page's name comes from the shell cache (`shellStudentsKey`); when the cache is empty (first paint before ProfileSwitcher loads), the heading reads "Tuition" until it fills.
- `TuitionStudentCard` keeps a checkbox inside its collapsible trigger button (nested interactive, pre-existing). Splitting it changes the click behaviour, so I left it.
- Preview fixtures needed to see the states: `calculate-tuition` erroring, answering `siblingState.status = "unresolved"`, answering `totalAmount = 0` with `carry.carryOutDebt > 0`, and one with `sincePaid` + `held`; `useFinanceOverview` erroring and with `payrollUnavailable: true`; the review queue's `invoices` select erroring; `useLiveTuitionData` erroring.

## 5. Needs backend

- An "overdue since" date for a bill (DS s.14 wants "Overdue since 5 November" under an overdue total). Nothing in the data says when a bill became overdue, so nothing is shown.
- Payment instructions (bank account, reference): the page never had them and there is no source; not built.

## 6. Files deleted

None.

## Money lines untouched

For every file I changed I ran `git diff dbb49f55 -- <file>` and read every hunk. No hunk falls inside the ranges below (current line numbers). Where a call's destructuring changed, only the names read from the hook's result were added (`isError`, `refetch`, `isFetching`); the call, its arguments and the hook are unchanged.

| File | Server calls, retries and calculations (current lines) | Notes |
|---|---|---|
| `src/pages/Tuition.tsx` | 105 `useStudentMonthFinance(studentId, month)` (destructuring only); 159-165 `getPaymentStatus({...})` same five arguments, then `getIvoryTuitionStatusBadge(status, settledInMonth)` (was one nested expression); 168-178 `getBalanceDisplay` unchanged; 60-63 a `skipToken` read of the shell cache (makes no request) | no new call on the family page |
| `src/components/admin/FinanceSummary.tsx` | 24 `useFinanceOverview(selectedMonth)` (destructuring only); 29-50 `displayed` / `showingMode` unchanged; drift deltas 87-92 unchanged | |
| `src/components/admin/finance/MonthMoneyTiles.tsx` | 28 `rate`, 29 `receipts` unchanged | |
| `src/components/admin/finance/PaymentChecksPanel.tsx` | 39-46 grouping and counts, 107 `total` unchanged | |
| `src/components/admin/AdminTuitionListEnhanced.tsx` | 53 `useLiveTuitionData(month)` and key untouched; 56-246 `stats`, `filterChips`, `filteredAndSortedData`, `getStatus` mappers, selection memos unchanged | first hunk is at line 287 |
| `src/components/admin/AdminTuitionList.tsx` | 62-142 query (`fetchStudentsInMonth`, enrollments, discounts, `fetchBulkTuition`, `liveTuitionItem`, `refetchInterval` with `siblingRetryDelayMs`) unchanged; 144-205 chips, filter and sort memos unchanged; 401 `tuitionRowCells(...)` unchanged | new `visibleRows` search memo (207-217) filters names only, after the existing memo |
| `src/components/admin/tuition/TuitionStudentTable.tsx` | 49-55 `getPaymentStatus` with the same five arguments (moved from the row loop into a `rows` map); `balanceText` holds the cell's previous expression verbatim | |
| `src/components/admin/tuition/TuitionStudentCard.tsx` | 43-54 `getPaymentStatus`, `balance`, `priorNet`; `TuitionFlags` unchanged | |
| `src/components/admin/tuition/TuitionSummaryCards.tsx` | no calculation; every figure line unchanged | |
| `src/components/admin/TuitionReviewQueue.tsx` | 31-48 `invoices` select (destructuring only); 50-67 `confirm-tuition` mutation; 69-122 groupings and `stats` sums; 124-130 `handleConfirmSelected` unchanged | bulk confirm has no confirmation dialog today; none added |
| `src/components/admin/StudentTuitionReviewCard.tsx` | 34-54 `confirm-tuition`, 56-71 `calculate-tuition` mutations; 100-102 `discountPercent` unchanged | |
| `src/components/student/StudentTuitionTab.tsx` | 41-60 months query; 75 `useStudentMonthFinance` (destructuring only); 76-77 `useBillFreeze`; 80-117 realtime channels; 120-130 parity check; 134-140 status badge; 396-404 class breakdown with `siblingDiscountFor` and `finalAmount` unchanged | |
| `src/components/student/PriorBalanceBreakdown.tsx` | 59 snapshot timeline; 64-102 merge and drift; 114-123 summary and `netCarryIn`; 157-159 running balance unchanged | |
| `src/components/admin/tabs/FinanceTab.tsx`, `TuitionToolbar.tsx`, `TuitionPageFilters.tsx` | no money; `sub` values and `setSearchParams(next, { replace: true })` unchanged | |

### Where a figure's on-screen form could differ from before

| Place | Before | After |
|---|---|---|
| Tuition (family), Discounts line | always shown, `-{formatVND(totalDiscount)}` (also "-0 ₫") | shown only when `totalDiscount !== 0`, same string |
| Tuition (family), new lines | not shown | `formatVND(carryInDebt)`; `-` + `formatVND(carryInCredit)` (ASCII hyphen, as the page's discount); `formatVND(payable)` or "Figure unavailable"; per discount `-` + `formatVND(d.amount)` |
| Tuition (family), lesson status | coloured chip, word only | `StatusBadge` (icon + same word, same tones) |
| Tuition (family), empty month | "No tuition record found" | adds `formatVND(carryOutDebt)` "is still open" when above 0 |
| MonthMoneyTiles | `text-xl`, truncated | `text-hec-figure`, whole; "Still owed" above 0 through `Money` (same `formatVND` string) with the word "Owed" |
| FinanceSummary | "—" / "..." while loading; "0 ₫" salary on payroll failure | skeleton; "—" + "Figure unavailable" (screen reader) and "figure unavailable" in the projection; size `text-hec-figure` (was `text-2xl`) |
| Finance > Tuition table, review badges | review count "N" | "N to review" |
| StudentTuitionReviewCard discount | `formatVND(discount_amount)` | `-` + `formatVND(discount_amount)` when above 0 |
| StudentTuitionTab | prior balance and outstanding red/green; ✓ / ⚠ glyphs | same strings, ink; icons instead of glyphs; Outstanding at `text-hec-display` |
| Status badges in AdminTuitionList, TuitionStudentTable, TuitionStudentCard | `getTuitionStatusBadge` (raw palette) | `getIvoryTuitionStatusBadge` (same words, icon + word) |

## Round 2 (branch `aurelia/fin-tuition-pay-r2`, base `2c24c2d7`; written, not run)

Answers R1-FINANCE-TUITION. No call, argument, filter, compare-and-set, month confirmation, rounding or status rule changed; every hunk of `git diff 2c24c2d7 -- <file>` was read.

| Item | File | Before | After |
|---|---|---|---|
| M1 | `src/lib/tuitionStatus.tsx:64` (lead's named edit, one line) | `unpaid: { variant: "destructive" }` | `unpaid: { variant: "warning" }`; same word, icon, rule and order. Screens: family `/tuition`, admin `/tuition` (`AdminTuitionList`), Finance > Tuition table and cards, Record payment and Batch payment dialogs, per-student tab |
| m1 | `tabs/FinanceTab.tsx` | unknown `?sub=` = blank page | unknown or empty `sub` shows Summary and the address drops it (`replace`) |
| m9 | `tabs/FinanceTab.tsx` | nine views cut mid-word at 375 | below `sm` the strip wraps onto rows |
| m6 | `FinanceSummary.tsx` | Net at figure size like the eight others | Net at `text-hec-display` (sans, tabular) with the month in its heading; the eight supporting figures one step down (`[&_.text-hec-figure]:text-hec-h1`); red only with "Loss" |
| list | `AdminTuitionListEnhanced.tsx`, `tuition/*` | two-row summary `sticky` (a whole screen at 375; covered the list and the table header); four boxed stat cards; "Cancel" exits; caption `2026-11`; balance 0 read "Settled" even for an open bill | summary in the flow; counts as a `StatRow`; `Thead sticky={false}` (the app's top bar is sticky); "Stop selecting"; month named; balance 0 reads "Nothing owed"; "Record payment" |
| review queue | `TuitionReviewQueue.tsx` | four stat cards | `StatRow`, same figures and words |
| m5 / ruling 5 | `pages/Tuition.tsx`, `lib/copy/familyTuition.ts`, `family/tuition/TuitionCopy.tsx`, `TuitionStatement.tsx` | "Tuition for November 2026" twice; "Lessons" repeated the same figure; Vietnamese lines said "November 2026" | the line is "This month's tuition"; "Lessons" only when a discount or another difference sits between; `TuitionBi` takes `viVars`, every Vietnamese line carries "tháng 11/2026" |
| m4 / ruling 5 | `pages/Tuition.tsx` | unresolved still offered the PDF and "Received with thanks" | neither; "The bill can be downloaded once the family discount is worked out." |
| ruling 5 | `pages/Tuition.tsx` | nothing charged with a credit: the credit was not mentioned | "{amount} credit goes to next month." (`carryOutCredit`, as given) |
| m2 / ruling 5 | `student/StudentTuitionTab.tsx` | hero "Outstanding" over 0 or a credit; badge twice; repeating label lines | heading "Amount due" / "Credit carried to next month" / "Nothing outstanding" (the figure's own three branches); badge once (status bar); repeating lines removed; no bill button while unresolved |

Strings added (family, `draft: true`): `tuition.monthTotal` This month's tuition / Học phí tháng này; `tuition.documents.later` The bill can be downloaded once the family discount is worked out. / Có thể tải hóa đơn khi ưu đãi anh chị em đã được tính xong.; `tuition.none.credit` {amount} credit goes to next month. / {amount} số dư được chuyển sang tháng sau. `tuition.forMonth` vi is now "Học phí tháng {month}".

Needs the lead (round 2):
- `src/lib/tuitionStatus.tsx`: the old `getTuitionStatusBadge` (non-Ivory fallback, reached only by `StudentTuitionTab` outside the scope) still draws Unpaid as `destructive`; left (one-line rule). No test under `scripts/` names the variant (Grep `tuitionStatus`: only `getPaymentStatus` / `tuitionStatusInput`).
- `StudentTuitionTab` prior-balance line prints debt as `-X` and credit as `+X` (pre-existing signs; a sign is part of the figure's form, so not changed). Words instead of signs is your call.
- Fixtures to see round 2: `?sub=tuition` (now Summary), `calculate-tuition` with `siblingState.status = "unresolved"` and `monthPayments > 0`, `totalAmount = 0` with `carryOutCredit > 0`.

## Round 3 (FIN-R3, branch `aurelia/fin-r3`, base `d6a3f30e`; written, not run)

Corrections from `reviews/R2-FINANCE.md` for Finance overview and tuition lists (68), the family statement (86) and the lead's rulings M1, M2. Nothing was type-checked, rendered or tested.

| Finding | State | Where |
|---|---|---|
| M1 Summary prints a Net Profit without payroll | done | `FinanceSummary.tsx`: when `payrollUnavailable` (or `expendituresFailed`) the net section draws no figure, no Projected and no Loss word: "Cannot be worked out yet" and "Net profit needs payroll [and the operating costs], which could not be read. Retry when it loads." with a Retry (`refetch`). The Executive report's condition and sentence, reused. Salary hint now "Payroll could not be calculated. This is not zero." (was "Showing what was booked to expenditures", untrue beside a dash). Net is the display-size figure only when every part was read |
| M2 failed expenditures read is 0 | done | hooks: `expendituresFailed?: boolean` added in `useFinanceSummary.ts` and `useFinanceOverview.ts` (the `error` of the existing read; nothing else read or returned differs). `FinanceSummary.tsx`: Expenditures shows "—" (screen reader "Figure unavailable"), "The month's expenditures could not be loaded. This is not zero." and a Retry action; net withheld as above. Executive: see FIN-REPORTS |
| Minor 2 two "Outstanding" figures | done | Summary: "Outstanding, net of credit" with "Expected − Collected, so credit and overpayments are already taken off". Tuition: "Owed by children with a balance" with "Each balance still owed, added up; a credit is not taken off"; the count tile that was also "Outstanding" is now "Not fully paid" |
| Minor 3 Billed under "Costs", Net unexplained | done | section "Billed and costs"; under the Net heading "Billed this month less teacher salary and operating costs." |
| Minor 4 View scrolls nowhere | done | `AdminTuitionListEnhanced.tsx`: `toolbarRef.scrollIntoView({ block: "start" })`, smooth only at motion level `full`, `scroll-mt-24` on the toolbar; `summaryRef` and the two empty wrappers removed |
| Minor 6 bulk bar | done | framer transition from `motionDur.overlay` and `ease` (fx); Calm drops the rise, Off (and the OS request, via `useMotionLevel`) shows it at once; "Select", "Stop selecting", "Batch Pay" `min-h-hec-target`; `pb-28` on the list while selecting |
| Minor 9 family, unresolved | done | `pages/Tuition.tsx`: the "bill can be downloaded once..." sentence is inside the warning panel (`UnresolvedPanel` takes `children`; its title is now an `h2`), no separate Bill section while unresolved; the lesson list is titled "Lessons in {month}, priced before the family discount" while unresolved |
| Minor 11 "Settled" vs "Nothing owed" | done | `AdminTuitionList.tsx`: the header balance shows "Nothing owed" where `tuitionRowCells` says "Settled" (display mapping in the screen; `src/lib/tuitionRows.ts` and its test untouched). "Being calculated" kept: it is a different state (figure not there yet) |
| Minor 12 close dialog set name | done | `CloseMonthDialog.tsx`: "Billed students" (the count is `fetchBilledStudentIds`, unchanged) |
| Minor 13 shell button covers figures | not done | shell file (`Layout.tsx`), not mine: see Needs the lead |
| Minor 14 date formats | done here | family lessons, Summary closed date: "D MMM YYYY" |
| Minor 15 closed month, Show live vs Net | partly | while a closed month shows live values, under Net: "As closed: this figure is from the month's snapshot, not the live values shown above." `netLive` and `snapshotFailed` need the hook (one additive change per hook this round went to M2) |
| Craft: hierarchy | done | Summary: "Owed and collected" first (Outstanding, Collected at figure size), Expected and Lost one step down, then "Billed and costs", then Net. Tuition summary: money panel first (Owed, Collected at h1 under the ink rule; this month's bill, carry-over and payable after; collection rate), counts after it |
| Craft: nested Carried over box | done | `TuitionSummaryCards.tsx`: a row with a hairline above inside the panel, no border box |
| Craft: one page title system | done | each Finance view under the serif PageHeader opens with "<view>, <month>" (serif h2, as before): "Summary, November 2026", "Tuition, November 2026" |
| Craft: one filled action per view | done | Record payment is outline in the tuition cards (Finance > Tuition) and the admin /tuition rows; the page keeps its one filled "Single Family" |
| Navigation: views by use | done | `FinanceTab.tsx`: Summary, Tuition, Recorded, Quick Pay, Expenditures, Audit, Discounts, Siblings, Bulk Download; `sub` values unchanged. Grouping (Money in / out / Tools) not done: UnderlineTabs has no groups |
| M3 figures never wrap | done | tuition card carry badges, phone row balance, per-student tab discount and rate lines (`student/StudentTuitionTab.tsx`), inline figures via `Money` on the Summary |

Strings added: `src/lib/copy/familyTuition.ts` "tuition.lessonsTitle.beforeDiscount": "Lessons in {month}, priced before the family discount" / "Các buổi học tháng {month}, giá trước ưu đãi anh chị em" (draft).

### Money (from `git diff d6a3f30e -- src`, every hunk read)

| File | State |
|---|---|
| `hooks/useFinanceSummary.ts`, `hooks/useFinanceOverview.ts` | `error: expendituresError` added to the existing destructure; `expendituresFailed: !!expendituresError` added to the result and the type (optional). Same query, filters, sums, nets, fallbacks |
| `admin/FinanceSummary.tsx` | display only: order, labels, hints, when Net and Expenditures are drawn; `formatVND` inside `Money` (same function); `displayed`, `showingMode`, drift unchanged; closed date now `dayjs(iso).format("D MMM YYYY")` (a date, not money). Retry = the query's `refetch` |
| `admin/AdminTuitionListEnhanced.tsx` | scroll and motion only; `stats`, filters, sort, selection, dialogs unchanged |
| `admin/tuition/TuitionSummaryCards.tsx` | layout and labels; every figure the same `stats` field through `formatVND` |
| `admin/tuition/TuitionStudentCard.tsx`, `TuitionStudentTable.tsx`, `admin/AdminTuitionList.tsx` | classes, button variant, one label mapping ("Settled" -> "Nothing owed" as text); `onRecordPay` and `canRecordPay` unchanged |
| `admin/tabs/FinanceTab.tsx` | array order only |
| `admin/CloseMonthDialog.tsx` | one label |
| `pages/Tuition.tsx`, `family/tuition/TuitionStatement.tsx`, `lib/copy/familyTuition.ts` | where a sentence sits, a title key, a date format, one string |
| `student/StudentTuitionTab.tsx` | figures wrapped in nowrap spans, the sign moved inside the span; expressions unchanged |

No write, argument, filter or calculation changed in any of them.

### Needs the lead (round 3)

- Minor 13 (`src/components/Layout.tsx`, shell): bottom padding on `main` equal to the floating button so it stops covering the last figure on phone pages.
- Minor 15: `useFinanceOverview` could return `netLive` (the same net over `live`) and `snapshotFailed: !!snapError` for the snapshot read (:194-200), additive; then the Summary can show the live net beside the closed one and say when a closed month's snapshot could not be read.
- Fixtures to see round 3 (preview with the fake client):
  - Summary, payroll failed: `functions.invoke("calculate-payroll")` -> `{ data: null, error: { message: "Edge Function returned a non-2xx status code" } }`, calculate-tuition-bulk normal -> Teacher Salary "—", hint "This is not zero.", Net "Cannot be worked out yet ... needs payroll".
  - Summary, expenditures failed: `from("expenditures").select("amount, category, source_kind")` -> `{ data: null, error: { code: "42501", message: "permission denied for table expenditures" } }` -> Expenditures "—" + Retry, Net "needs the operating costs"; both failed -> "needs payroll and the operating costs".
  - Summary, closed month: `monthly_finance_snapshots` rows for 2026-10 covering every billed student (for example three rows, `closed_at: "2026-10-31T17:00:00Z"`, `superseded_at: null`) -> press "Show live" -> the "As closed" line under Net.
  - Tuition summary: one bill with `carry_in_debt: 600000`, one with `carry_in_credit: 200000` -> Carried over row; press View (scrolls to the toolbar); press Select (bar at the bottom, list padded).
  - Family unresolved: calculate-tuition `siblingState: { status: "unresolved" }` with seven `sessionDetails` at `rate: 300000` -> panel holds the bill sentence, list titled "priced before the family discount".
