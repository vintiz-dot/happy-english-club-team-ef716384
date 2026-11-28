Where I am / next step: all seven owned files plus one new dialog done and committed (written, not run). Next: the lead type-checks, renders, and runs `node scripts/pgtest/run.mjs` (payroll-rows, payroll-sessions, app-typecheck) and `node scripts/run-bun-tests.mjs`.

# FIN-PAYROLL status (Package P4: payroll)

Branch `aurelia/fin-payroll`, base `3469247a`. Nothing was type-checked, rendered or tested (shared machine rule). Every path in the prompt exists as named. `src/components/admin/payroll/` held only `PayrollMonthLock.tsx` (imported only by `PayrollTab.tsx`); I added `ClosePayrollMonthDialog.tsx` there (imported only by `PayrollMonthLock.tsx`). `TeacherPayrollCalendar` is imported only by `TeacherPayroll.tsx`.

## 1. Screens, tabs and dialogs

| Screen / dialog | What was wrong | What I changed | Loading / empty / failed / ready | Phone form | Left |
|---|---|---|---|---|---|
| Admin > Payroll (`tabs/PayrollTab.tsx`) | Bare "Loading payroll data..." text; the error card replaced the whole tab (no month picker, so the admin could not leave the failing month); 9-column table scrolled sideways on a phone; PageHero/SectionHeader/cards in cards | `Page` + `PageHeader` (eyebrow People, title Payroll); header meta states the month and the Open/Closed sentence in words with a static lock glyph (`role="status"`); month picker, Add to Expenditures and Export CSV are header actions and stay in every state; totals as a `StatRow` of three `Stat`s; mismatch panel kept (same words) as a warning section; staff table on the Aurelia parts (sticky `Thead`, `Th numeric`, `TdNum` for every amount and count, name in `Td` never cut, type and "Archived" under the name, totals row under `border-t-2 border-hec-ink`); below `lg` a `RowList` (name, Earned as given, then rate, held, scheduled, projected, total projected, vs schedule) and a totals list ending in Total Earned under the 2 px rule; skeleton shaped like lock panel + three totals + rows with the waiting sentence; `ErrorState` with Retry (`refetch`) | yes / yes / yes / yes | yes (`RowList` below lg) | Add to Expenditures confirm (inventory idea, not in my prompt) |
| Month lock (`payroll/PayrollMonthLock.tsx`) | Close was one click with no confirmation; its explanation sat below the button | Named defect fix (s.2). The "Closing records X against N member(s)..." sentence is now above/before the button; the button is the quiet outline "Close <Month>…" and only opens the dialog; Reopen button 44 px | n/a (reads its own queries as before) | stacks | lock glyph motion (D3 420 ms) not built: the prompt says it stays still |
| Close confirm (`payroll/ClosePayrollMonthDialog.tsx`, new) | - | DS s.14: title "Close payroll for <Month>?"; description with the same amount and staff count as the panel sentence; danger panel "What will change" (figures frozen as shown and the database refuses to overwrite them; sessions and attendance stay editable, a later correction is carried into <next open month>; an administrator can reopen from this panel with a reason kept on the record, and reopening rewrites the record of what was paid); "Keep <Month> open" (AlertDialogCancel, first, so focused, Escape) / "Close <Month>" (destructive) / "Closing…"; not dismissible while running; a refusal is shown inside in `text-hec-danger` ("<Month> was not closed. <function's sentence>") and the dialog stays open | n/a | buttons stack, safe one under the thumb | - |
| Teacher payroll (`pages/TeacherPayroll.tsx`) | `PageLoading` only; a thrown query read as "Unable to load" with no retry; five equal cards; session table scrolled on a phone | `Page` + `PageHeader` (eyebrow Payroll, month as the serif title, month arrows and CSV as actions); closed-month sentences with the static lock glyph kept word for word, right under the header; a Statement `Surface`: Held Sessions, Total Hours, Rate (only when the function sends one), then Amount Earned under the 2 px ink rule; under a hairline Projected Total with "+X from N scheduled" and Lost Income (warn tint, icon and word; "Figure unavailable" when absent); calendar; Session Details on Aurelia table parts, `RowList` below sm; banking card moved to the bottom; skeleton; `ErrorState` + Retry for a failed query and for a response with no list; `EmptyState` "No paid lessons for you in <Month>" when the function answered with nothing for this person | yes / yes / yes / yes | yes | no privacy toggle on this page (see s.5) |
| Teacher payroll calendar (`teacher/TeacherPayrollCalendar.tsx`) | 7-column grid unreadable at 375 | Card replaced by a `Section`; the grid is shown from sm; below sm a list of the days that have lessons, built from the same `sessions` and `earnedByDate` with the same per-day rules (a number above 0 shown, null = "—" + sr-only "Figure unavailable", undefined = nothing); each lesson in the list is a 44 px button going to the same attendance link; the month slide is untouched | n/a (parent owns states) / "No lessons this month." in the phone list / n/a / yes | yes | - |
| Admin view of one teacher (`admin/teacher/TeacherProfilePayroll.tsx`) | No loading or error state: `0 ₫`, "Based on 0 scheduled sessions" and "From 0 held sessions" while loading and after a failure | Skeleton; `ErrorState` + Retry on failure; `ErrorState` "Figures unavailable for <Month>" when the function answered without a list (`answered === false`); figures only once it answered; cards to `Surface`; static lock glyph beside the closed sentences (same words); Session Details on Aurelia table parts + `RowList` below sm; empty states via `EmptyState` | yes / yes / yes / yes | yes | absent figures inside a found row (s.5) |
| Pay rate history (`admin/staff/PayRateHistory.tsx`) | History read had no loading or failed state (a failure showed "Nothing recorded yet.") | `SkeletonRows` while loading, `ErrorState` + Retry when it fails, and a note under "On right now" that the figure is from the staff record when the history failed; heading as `h3` with "For this teacher/assistant only. Payroll prices every session at the rate in force on its own date."; history as an `ol`; labels above fields, 16 px inputs (`text-base`), tabular date. The backdating warning and its months list are untouched | yes / yes / yes / yes | stacks | - |
| Pay rate fields (`admin/staff/PayRateFields.tsx`) | Raw palette classes; radio group without a group label; small targets | Tokens (`rounded-hec-md border-hec-line`, `text-hec-caption`, `text-hec-danger` / `text-hec-ink-soft`); "How they are paid" is a `p` that labels the radiogroup (`aria-labelledby`); each choice 44 px high; rate input 16 px, tabular; preview line tabular | n/a | stacks | - |

## 2. Defect fixes

- `PayrollMonthLock.tsx` close (was :242-257, now :251-288). Before: one click on "Close <Month>" ran `act.mutateAsync({ action: "close" })`; the explanation was below the button. After: the explanation is before the button; the button sets `confirmClose`; `act.mutateAsync({ action: "close" })` (same mutation, same argument) runs only from the dialog's "Close <Month>", and on success the dialog closes (the period then reads locked and the dialog unmounts); on a refusal the dialog stays open and shows the message. `act`'s own `onSuccess` / `onError` (toasts, invalidation) are unchanged, so a refusal shows both the toast (as before) and the sentence in the dialog. Not found confirmed anywhere else before this.
- `PayrollTab.tsx`: a failed calculate-payroll read keeps the header (month picker, actions) on screen and offers Retry; before, the error card replaced the whole tab.
- `TeacherProfilePayroll.tsx`: no `0 ₫` before the function answers or after it fails.

## 3. Strings added

Staff screens only, English only (none of these pages shows Vietnamese today); none in `src/lib/copy/`.
- PayrollTab: "Waiting for the payroll function to work out <Month>…"; "Could not check whether this month is closed"; "Ask the payroll function again" / "Asking again…"; EmptyState body "The payroll function returned no staff for <Month>."; RowList "Earned"; phone totals labels Held, Scheduled, Projected, Total Projected, vs schedule, Total Earned.
- Close dialog: "Close payroll for <Month>?"; "Closing records <X> against <N> member(s) of staff and books it to expenditures once."; "What will change" and its three sentences (s.1); "<Month> was not closed. <reason>"; "Keep <Month> open" / "Close <Month>" / "Closing…"; panel button "Close <Month>…".
- TeacherPayroll: header description "Every figure on this page is worked out by the school's payroll, at the rate in force on each lesson's own date."; "Loading payroll for <Month>…"; "Statement" / "What payroll has for you in <Month>."; "Rate" + "As payroll reports the month; each lesson is paid at the rate on its own date."; "<N> per hour|per session"; empty body "Payroll answered for this month and has no lessons of yours in it."; no-list ErrorState body "Payroll did not send figures for this month. No figures are shown rather than figures that might be wrong."; sessions empty body "Lessons on your timetable for this month appear here."
- Calendar: "What each day's paid lessons come to."; "No lessons this month."
- TeacherProfilePayroll: "Waiting for the payroll function to work out <Month>…"; "Payroll could not be calculated for <Month>"; "Figures unavailable for <Month>" + "The payroll function answered without a list of staff, so there is nothing to show for this teacher. No figures are shown rather than zeros."; empty bodies "Payroll has no lessons for this teacher in <Month>."
- PayRateHistory: "From the staff record: the rate history could not be read."; "For this teacher|assistant only. Payroll prices every session at the rate in force on its own date."; "The rate history could not be loaded" / "Nothing is shown rather than a history that may be incomplete."

## 4. Needs the lead

- `src/lib/teacherPayrollView.ts` (not mine): inside a row the function did send, `num()` turns a missing `totalAmountActual`, `totalAmountProjected`, `sessionsCountActual`, `sessionsCountProjected` into 0, so the screens cannot tell an absent figure from a real 0 there. To show "figure unavailable" for those, the mapper would return `figure(...)` (`number | null`) for `earned` and `projectedTotal`; every reader then handles null. I did not change any `|| 0` / `?? 0` in my files.
- How I distinguish absent from zero in `TeacherProfilePayroll` without changing any calculation: `isLoading` -> skeleton; `isError` -> ErrorState; `!payrollData || (!found && !answered)` (no list in the response, `Array.isArray(response.payrollData)` false) -> "Figures unavailable"; `!found && answered` (a list without this teacher) is a real zero and still shows `0 ₫`, as the teacher page already treats it ("No paid lessons").
- The staff table is shown from `lg`; the Aurelia `Table` wrapper clips (`overflow-clip`) so its header can stick. Look at 1024 px with the admin sidebar open: if the eight columns do not fit, move the breakpoint to `xl`.
- `ConfirmDestructiveDialog` closes on failure (FIN-PAY flagged it). I did not use it; `ClosePayrollMonthDialog` is the DS s.14 recipe with the failure inside. If the shared dialog is fixed, this one could become a use of it.
- The C7 brief names `FinancialPrivacy.tsx`, but it is mounted only in `pages/TeacherDashboard.tsx`; `TeacherPayroll.tsx` has no privacy toggle at base `3469247a`, so there was nothing to keep.
- Previews to look at: admin Payroll with calculate-payroll loading, erroring (Retry), returning `[]`, an open month and a locked month (close button -> dialog; a refused close showing its sentence in the dialog); 375 px RowList and totals; teacher payroll at 375 (statement, day list, session rows), a closed month with `perSessionAvailable` false (dashes per lesson and per day), `lostIncome` null, a response with no `payrollData` array; TeacherProfilePayroll loading / failed.

## 5. Needs backend

- The statement cannot list adjustments (corrections carried into the month): `teacherPayrollView` has no field for `payroll_adjustments`, so none is shown. It would need calculate-payroll to return them per person.

## 6. Files deleted

None.

## Money lines untouched

For every file I edited I ran `git diff 3469247a -- <file>` (and the combined `git diff 3469247a -- src`) and read it, and searched the removed lines for `supabase`, `invoke`, `.from(`, `mutationFn`, `mutateAsync`, `reduce`, `Math.`, `payrollRows(`, `teacherPayrollView(`, `payrollDrift`, `money.run`, `csv`, `toFixed`, `|| 0`, `?? 0`, `Number(`, `sessionPayVnd`, `payRateError`, `rateOnDate`, `monthsRepricedBy`. Every match is a JSX expression that reappears character for character in the new render (moved, not changed), except the close call site listed below. Inside the ranges below (current line numbers) the diff shows no change apart from the destructured names noted.

| File | Server calls, comparisons, fallbacks, calculations (current lines) |
|---|---|
| PayrollTab.tsx | 69-79 period read + `canBookPayroll` (only `isError: periodFailed` added to the destructuring); 81-93 calculate-payroll read and `payrollRows` (only `refetch`, `isFetching` added to the destructuring); 95-136 booking mutation (upsert); 138-175 CSV builder; 177-195 month options, grand totals, variance, mismatches; 261 Add to Expenditures call (same text, one class added); 310-319 `PayrollMonthLock` `live` / `liveReady` mapping (identical); 465, 468, 525, 531 the held / scheduled count reducers (the first two moved from the old totals row; the last two the same expressions in the phone totals) |
| PayrollMonthLock.tsx | 58-66 `vnd`, `signed`, `nextOpenMonth`; 77-132 the three reads and `payrollDrift`; 134-217 `invalidate`, `act` (close-payroll-month), `carry` (insert), `askApproval`; 219 `earned`; 313 reopen call; 349, 355 approval and carry calls |
| TeacherPayroll.tsx | 36-37 `vnd`; 50-95 the read (teachers / teaching_assistants / calculate-payroll / `teacherPayrollView`; only `isError`, `error: loadError`, `refetch`, `isFetching` added to the destructuring); 97-121 realtime channel; 123-143 month navigation; 145-180 CSV builder; 260-271 the `view.* ?? 0` / `?? null` reads |
| TeacherPayrollCalendar.tsx | 37-44 mapping; 56-88 date grouping, status, navigation; 176 and 220-231 the grid's per-day figure rules (unchanged); 112-130 the same rules repeated for the phone list |
| TeacherProfilePayroll.tsx | 43-52 calculate-payroll read + `teacherPayrollView` (only the destructured names added); 54-56 class counts; 128, 132, 136, 145, 149 the `|| 0` expressions (identical text, now drawn only in the ready state) |
| PayRateHistory.tsx | 75-86 rate read (only `isLoading`, `isError`, `refetch`, `isFetching` added to the destructuring); 92-103 months read; 105-110 `sorted`, `upcoming`, `inForce`, `isBackdated`, `reprices`, `error`; 118-159 `saved`, `money`, the save mutation (`money.run` args); 239-241 save button |
| PayRateFields.tsx | 50-57 `amount`, `staff`, `sessionPayVnd`, `payRateError` |

The one call site that changed around (not inside) a write: `act.mutateAsync({ action: "close" })` moved from the panel button's `onClick` to the dialog's confirm (PayrollMonthLock.tsx:283), with `.then(() => setConfirmClose(false))` and a `.catch` that stores the message for the dialog (it used to be `.catch(() => {})`).

### Where a figure's on-screen text could differ

- None of the amounts changes text: every one still prints through the same `formatVND(...)` or `vnd(...)` call; `Money` is not used. Sizes change (admin totals `text-hec-h1` -> `Stat`'s `text-hec-figure`; teacher Amount Earned `text-3xl` -> `text-hec-h1`; others `text-3xl` -> body).
- Admin Payroll, Held and Scheduled per row: before inside a filled `Badge`; after plain digits in `TdNum` (same digits).
- Admin Payroll, type and archived: before badges "Teacher" / "TA" / "Archived"; after the caption "Teacher" / "TA" and " · Archived" under the name.
- TeacherProfilePayroll while loading or after a failure: before "0 ₫", "Based on 0 scheduled sessions", "From 0 held sessions"; after a skeleton or an ErrorState (no figure). With no list in the response: before the same zeros; after "Figures unavailable for <Month>".
- TeacherPayroll, Rate: NEW line, `formatVND(view.rateVnd)` + "per hour" / "per session", shown only when the function sends both `hourlyRate` and a pay basis (`view.rateVnd !== null && view.payBasis !== null`). The figure is the function's (in force on the month's last day, the frozen line's when closed); the caption says each lesson is paid at the rate on its own date. Remove it if the lead thinks one rate for a month with a mid-month change misleads.
- TeacherPayroll, a failed read: before "Unable to load payroll data for <Month>" in a card with nothing else; after the same title in an ErrorState with the error's own message and Retry. Export CSV is disabled while loading or failed (before it was absent while loading and wrote a file of zeros after a failure).
- Admin Payroll, Export CSV is disabled while loading and after a failure (it did not exist in those states before). The CSV's contents are unchanged.
- Calendar phone list: the day is printed as "EEE d MMM" (new; the grid prints "d" as before).

## Round 2 (branch `aurelia/fin-payroll-reports-r2`, base `59204c4f`; written, not run)

Answers R1-FINANCE-PAYROLL-REPORTS (Majors 3, 4, 5; Minors 1, 2, 7, 8, 9).

- Major 3, closed month. WHICH FIGURES ARE ON SCREEN: `payrollRows` (`liveActuals`) takes Earned and Held from the function's `live` block, i.e. worked out today; Rate takes `live.payRateType` / `live.hourlyRate`; Projected, Total Projected, "at scheduled lengths" and vs schedule are `totalAmountProjected` / `totalAmountExpectedProjected` / `varianceAmountProjected`, which calculate-payroll never freezes (it only overwrites the actual fields, index.ts 1105-1128). So EVERY figure in the totals row, the table, the phone list and the CSV is today's calculation. The frozen figures appear only in the month-close panel's drift lines ("paid at the close X, worked out today Y"). No data flow changed. Words now: header "Closed on <D MMMM YYYY>. The figures below are worked out today; what was paid at the close, and any difference, is in the month-close panel"; "This month" description "<Month>, worked out today (not the figures as closed)"; Staff Payroll Summary description "Payroll for <Month>, worked out today. What each person was paid at the close is in the month-close panel above."; the lock panel's no-drift line was "The figures below are what this month was closed at" (false over live figures), now "Nothing has moved since the close: what payroll works out today, shown below, matches what each person was paid."
- Major 4: `figuresUnsafe = isLoading || payrollFetching || !!payrollError` added to the `disabled` of Add to Expenditures and Export CSV. Month picker and Retry untouched. The mutation and the CSV builder are unchanged.
- Major 5: the Statement's Rate line is removed. Nothing else in the statement changed.
- Minor 1: `listMissing` (found, no sessions, held + scheduled > 0): the calendar shows "Payroll sent the month's totals but not the list of lessons, so no day can be shown here. The totals above stand." (new optional prop `listMissing` on TeacherPayrollCalendar) and Session Details shows "The lesson list was not sent" with the counts and an "Ask payroll again" button (refetch).
- Minor 2: teacher Export CSV also disabled when `!view.found && !view.answered`.
- Minor 7: close dialog "The figures are frozen as payroll works them out at the moment you close."
- Minor 8: PayRateHistory: "Record rate change" disabled while the history loads or failed, with "Load the history before changing the rate."; 44 px button.
- Minor 9: table headings bottom-aligned (a two-line heading now sits on the line of the others), last column `pr-6` in head, rows and total. Left: the lead should look at 1024 px with the sidebar open; if the eight columns do not fit, move the table breakpoint from `lg` to `xl`.
- Craft: 44 px targets on Reopen, Send for approval and Carry; the carry icon `aria-hidden`.
- `git diff 59204c4f -- <file>` read for PayrollTab, PayrollMonthLock, ClosePayrollMonthDialog, TeacherPayroll, TeacherPayrollCalendar, PayRateHistory: no server call, argument, query key, mutation, reduce, rounding, fallback or CSV line changed; the changed lines carrying `mutateAsync` differ only in `className` / `disabled`.

## Round 3 (FIN-R3, branch `aurelia/fin-r3`, base `d6a3f30e`; written, not run)

| Finding | State | Where |
|---|---|---|
| Minor 7 empty month grid when the list is missing | done | `TeacherPayrollCalendar.tsx`: the `grid-cols-7` block gets no `sm:block` while `listMissing`, so only the note shows; the statement surface on `pages/TeacherPayroll.tsx` is `max-w-3xl` (was `2xl`). A Split with banking on the right not done (speculative) |
| Minor 14 dates | done | teacher session list and phone rows "D MMM YYYY" |
| M3 figures never wrap | done | `PayrollTab.tsx`: the variance comparison and the phone row's Earned in nowrap; `PayrollMonthLock.tsx`: the close sentence and drift lines' figures in nowrap spans; teacher page projected line; calendar day amount nowrap (look at 640 px: a seven-column cell is narrow) |

### Money (from `git diff d6a3f30e -- src`, every hunk read)

| File | State |
|---|---|
| `admin/tabs/PayrollTab.tsx` | two class changes and a span; `figuresUnsafe`, booking, CSV, `payrollRows` unchanged |
| `admin/payroll/PayrollMonthLock.tsx` | spans around the existing `vnd(...)` / `signed(...)`; the close action and `live` comparison unchanged |
| `pages/TeacherPayroll.tsx`, `teacher/TeacherPayrollCalendar.tsx` | a width, a date format, a span, a class; `teacherPayrollView` and the CSV unchanged |

No write, argument or calculation changed.

### Needs the lead (round 3)

- Fixture: calculate-payroll for the teacher with `sessionDetailsActual: []` and six held sessions -> at 1280 the note only, no grid of empty days.
