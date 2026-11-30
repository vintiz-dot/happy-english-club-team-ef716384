Where I am / next step: every item written and committed on `aurelia/c1-fin-pay-rep` (base origin/main `eb378077`); code-review (medium) findings fixed; `payroll-rows` 69/69, `money-write-paths` 19/20 (the one failure is on base, not this unit: see Needs the lead). Written, not type-checked or rendered (shared machine). Next: the lead registers the preview screens (one line below), type-checks, renders the URLs below at 390 and 1280 px with reduced motion, and sends corrections.

# C1 FIN-PAY-REP: payroll (admin and the teacher's own) and Reports / Checks

## What changed, and why (one line per finding)

| # | Brief item / finding | What I did | Files |
|---|---|---|---|
| 1 | Payroll month only in component state | `?month=YYYY-MM` is the month: no parameter = this month; a value that is not one of the picker's six months falls back and is dropped from the address (`replace`); the picker writes it (`replace`, every other parameter kept). Refresh, a shared link and Back from a teacher's profile reopen the same month. Every query receives the month exactly as before | `tabs/PayrollTab.tsx` |
| 2 | Figures had no period or definition | Each total is a `Stat` with its month (`period`; a closed month says "worked out today") and what it counts (`hint`, worded from calculate-payroll's fields in `copy/payrollReports.ts`); the section above the table says what each column is; the totals section is "Totals for <Month>" (it said "This month" on a past month) | `PayrollTab.tsx`, `copy/payrollReports.ts` |
| 2 | Path to the source | "Each person's line" on Total Earned jumps to the staff table; under every teacher's name "Lessons behind this line" opens their own payroll (`/teachers/:id?tab=payroll`). Assistants have no address of their own (drawer), so no link | `PayrollTab.tsx` |
| 2 | Table clipped at 1024 px beside the menu (Aurelia `Table` is `overflow: clip`) | Table from `xl`, rows below; the Rate column moved under the name ("Teacher · 180.000 ₫ / hour", same `describeRate`), so seven columns | `PayrollTab.tsx` |
| 3 | Unavailable actions did not say why | One sentence under the month state: waiting for payroll / payroll failed / re-reading / month state not known / month closed / nothing earned yet (`payrollActionsNote`); the buttons' `disabled` rules are unchanged | `PayrollTab.tsx`, copy |
| 3 | Month state "unknown" read as Open (the panel ignored a failed `payroll_periods` read and offered Close) | The panel says Open / Closed / Not known / Checking with `StatusBadge` (icon + word). Not known: ErrorState "Could not check whether <Month> is closed ... closing, reopening and carrying a correction are unavailable" with Check again, and no Close, Reopen or Carry. The header has a Check again too | `payroll/PayrollMonthLock.tsx`, `PayrollTab.tsx` |
| 3 | A failed or loading `payroll_lines` read showed EVERY person as moved by their whole pay and offered Carry (payrollDrift with no lines = paid 0) | The drift list, "Nothing has moved" and Carry appear only when both the lines and the carried corrections have been read; while reading "Reading what was paid when <Month> closed…"; on failure ErrorState with Read it again: "no difference is shown and nothing can be carried. This does not mean nothing has moved." `payrollDrift` and the carry mutation are unchanged | `PayrollMonthLock.tsx` |
| 3 | Drift list unexplained | One sentence before it: what is compared (paid at the close vs worked out today), where a difference comes from, and that nothing changes until it is carried | `PayrollMonthLock.tsx` |
| 4 | Teacher statement: definitions, period, desktop half empty (R2 m7) | "Statement for <Month>" with open/closed in a sentence before the figures; at `lg` a Split: statement left, "What these figures are" (one definition per line) right; on a phone the definitions follow the figures. "See the lessons behind these figures" jumps to Session Details | `pages/TeacherPayroll.tsx` |
| 4 | Closed-month withholding said only "per-lesson amounts are not shown" | Said in full (why, and that Amount Earned is what was paid) under the header, again above the lesson list and above the calendar; a dash's screen-reader text and tooltip say "Figure withheld for this closed month" (not "unavailable"); only Amount Earned is called "as paid" (the projection and Lost Income are worked out today) | `TeacherPayroll.tsx`, `teacher/TeacherPayrollCalendar.tsx` |
| 4 | Admin view of one teacher | Open/closed in a sentence before the figures; each total names its month and what it counts; a closed month's earned figure is labelled "Paid at the close"; the withholding sentence (it was missing here); "Payroll for <Month>" opens the admin Payroll on the same month (when it is one of its six); lessons show their class; dates `D MMM YYYY` (was `new Date("YYYY-MM-DD").toLocaleDateString()`, a UTC midnight that shows the previous day west of UTC); raw `text-3xl` / `2xl` / `lg` sizes to tokens | `admin/teacher/TeacherProfilePayroll.tsx` |
| 5 | Checks list did not read as one prioritised list | Each problem carries its position (1, 2, 3, on an `<ol>` labelled "N problems, in the order to work them"); the sentence above says the order `buildProblems` gives (bills oldest month first, then changes not finished, then attendance) and that the first is the one to start with; only the first card's first action is filled (round 3, kept). `buildProblems` and the hook untouched | `reports/ProblemsList.tsx`, copy |
| 5 | Checks: a check that could not run had no retry (R2 / FIN-REPORTS) | "Check again" inside the could-not-run notice: the list's own `refresh()` (the hook's query keys, the same invalidation every fix runs) | `ProblemsList.tsx` |
| 5 | Reports: no shared frame; Top level's month picker sat under the progress-report export | `ReportFrame` opens all four views the same way: what the view answers, the period its figures cover, the month control. Top level's month is first; the export (not tied to the month) moved to the end | `reports/ReportFrame.tsx` (new), `ExecutiveReport.tsx`, `OperationalReports.tsx`, `tabs/ReportsTab.tsx` |
| 5 | Reports: period on every figure | Executive's four profit figures and the four lost-lesson figures carry `period` = the month; Net profit says what it subtracts; lost-lesson figures say what they count; every TOTAL row says "Total, <Month>"; Payment details names its month in its sentence, caption and total and dates `d MMM yyyy` (was `PP`) | `ExecutiveReport.tsx`, `OperationalReports.tsx`, `tabs/PaymentDetailsTable.tsx` |
| 5 | Failed state per part | Checked, no gaps found in my files: Executive (checks, cash, profit, trend), Top level (cancelled, excused, class finance, payment details), Forensic (trail, payments list, student accounts) each have an `ErrorState` with Retry. `FamilyPaymentActivityLog` and `BulkReportExport` are not mine | - |

## Review fixes (code-review, medium)

- Important: a "Paid at the close" column I had added to the closed-month table read `payroll_lines` a second time. AGENTS.md: a new column on that screen is a new field in calculate-payroll's response. Removed; the panel's own query is back inline and unchanged; the field is under Needs the lead.
- Only Amount Earned is called "as paid" in a closed month (teacher page, admin view, copy).
- The calendar's dash tooltip matches its screen-reader text.
- The teacher-link sentence no longer guesses which month the profile opens on (it uses a UTC month); the month comment no longer says Finance reads `?month=` on main.

## Preview: URLs, clicks, what to expect

Register the screens first (Needs the lead 1). Base: the harness root, e.g. `http://localhost:<port>/?screen=<id>`; the harness moves to the page's real path and adds `tab` / `view` / `month`. Months below are relative to the browser's month ("this month", "last month").

**`?screen=c1-payroll-months`** (lands on `/admin?tab=payroll&month=<this month>`)
- This month, open: header "<Month>", "Open - figures can still change", no actions sentence. Panel: badge "Open", "Closing records 6.600.000 ₫ against 3 member(s) of staff…". Totals: Total Earned 6.600.000 ₫ (period "<Month>", definition, link "Each person's line"), Total Projected 10.420.000 ₫, at scheduled lengths 10.420.000 ₫. 1280: table of three; "Nguyễn Hoàng Phương Thảo Nguyên Anh" whole, "TA · 250.000 ₫ / session", no link under her; "Lessons behind this line" under the two teachers. 390 / 1024: rows, Earned on the right, the link under each teacher's fields.
- Reload: same month, same figures (address unchanged).
- Month picker → last month: address `month=<last month>`. Header "Closed on <D MMMM YYYY>. The figures below are worked out today…" and "Booking is off: the month is closed… The CSV is available."; Add to Expenditures disabled, Export CSV enabled. Panel: "Closed", "closed <D MMM YYYY>", Reopen; the comparison sentence; "1 figure has moved since this month was closed." "Cô Trần Thu Hà — paid at the close 3.780.000 ₫, worked out today 4.050.000 ₫ (+270.000 ₫)"; "Carry into <this month, MMM YYYY>". Totals 9.550.000 ₫ "<Last month>, worked out today"; table heading "Earned today". Reload keeps last month.
- Month picker → two months back: ErrorState "Payroll could not be calculated for <Month>" with "Made-up refusal: the lessons of YYYY-MM could not be read…" and "Ask the payroll function again"; month picker still there; sentence "Booking and the CSV are off: payroll could not be calculated for this month."
- On this month press "Lessons behind this line" (Cô Trần Thu Hà) → `/teachers/tch-ha?tab=payroll`; browser Back → `/admin?tab=payroll&month=<the month you were on>`, same month.
- `&month=2020-13` or `&month=garbage` in the link: this month shows and `month` is dropped from the address.

**`?screen=c1-payroll-period-unknown`**: header "Could not check whether this month is closed" + Check again; "Booking is off until it is known whether this month is closed. The CSV is available."; panel badge "Not known", ErrorState with "Check again", no Close button; totals still shown (they are calculate-payroll's).

**`?screen=c1-payroll-lines-failed`** (last month): panel "Closed" + sentence + ErrorState "What was paid at the close could not be read" / "Read it again"; no drift line, no Carry, no "Nothing has moved".

**`?screen=c1-payroll-failed`**: ErrorState, Retry keeps failing; no figure anywhere; month picker usable.

**`?screen=c1-teacher-payroll`** (as Cô Trần Thu Hà, `/teacher/payroll`)
- This month: "This month is open…"; Statement for <Month>: Held 6, Total Hours 9.0, Amount Earned 1.620.000 ₫; Projected Total 2.160.000 ₫ "+540.000 ₫ from 2 scheduled"; Lost Income 270.000 ₫ "1 cancelled (1.5 h)". The answer also holds another teacher's row of 99.000.000 ₫: it must appear nowhere (own payslip only). 1280: definitions on the right; 390: under the statement.
- "Previous month" (arrow, 44 px) → last month, closed and corrected: "This month is closed: Amount Earned is what it was paid at; the projection and Lost Income are worked out today. Lessons were corrected after this month closed…"; Held 8, 12.0 h, Amount Earned 2.160.000 ₫, Projected Total 2.160.000 ₫ "+0 ₫ from 0 scheduled"; calendar note "Per-day amounts are not shown…"; Session Details note and 9 lessons with "—" (screen reader: "Figure withheld for this closed month").
- Previous → two back, closed, nothing changed: 8 lessons at 270.000 ₫, day totals in the calendar, Amount Earned 2.160.000 ₫, no withholding note.
- Previous → three back: "No paid lessons for you in <Month>" (an EmptyState, not an error); CSV enabled.
- Previous → four back: Lost Income "Figure unavailable" and "—"; calendar "Payroll sent the month's totals but not the list of lessons…" (no grid at 1280); Session Details "The lesson list was not sent" (6 held, 0 scheduled) + "Ask payroll again".
- `&state=error`: "Unable to load payroll data for <Month>" + Retry; CSV disabled.

**`?screen=c1-teacher-profile-payroll`** (`/teachers/tch-ha?tab=payroll`): "<Month> is closed: the earned total is what this teacher was paid at; the projected total is worked out today. Lessons were corrected after…"; link "Payroll for <Month>" → `/admin?tab=payroll&month=<month>`; Projected Total 2.160.000 ₫ "<Month> · Based on 8 scheduled sessions"; "Paid at the close" 2.160.000 ₫ "<Month> · From 8 held sessions"; the short withheld note; 9 lessons with class, `D MMM YYYY`, "—".

**Checks** (`/admin?tab=reports&view=checks`)
- `?screen=c1-checks-cannot-run`: frame "What is wrong now and the button that fixes it…" / "Checked: bills for <Month> and <Prev>, …"; heading "2 problems found so far"; notice "One check could not run, so this is not a full answer: The attendance check could not run…" + "Check again"; card 1 (Nguyễn Hoàng Phương Thảo Nguyên, no bill) with the only filled button "Save the <Month> bill"; card 2 (Lê Bảo Ngọc, does not match) outline; the attendance card further down shows its own error.
- `?screen=c1-checks-incomplete-none`: "No problems found so far" + the notice + Check again; never "Nothing needs you".
- Existing `?screen=admin-reports&view=checks`: three problems numbered 1-3, one filled button; `&problems=0`: "No problems" / "Nothing needs you".

**Reports** (`?screen=admin-reports`): Executive opens with the frame (sentence, "Every figure below is for <Month>, in VND…", Month); each profit figure shows "<Month>". Top level tab: frame and Month first, lost-lesson figures with "<Month>" and definitions, "Total, <Month>" rows, the progress-report export last. Forensic tab: frame sentence above the two views. Checks tab: frame above the list.

## Needs the lead

1. Register the screens: in `preview/visual-ux/screens/index.ts` add `import { C1_FIN_PAY_REP_SCREENS } from "./c1finpayrep";` and `...C1_FIN_PAY_REP_SCREENS,` in `SCREENS`.
2. `src/lib/payrollRows.ts` (for a "Paid at the close" column, R2's Hierarchy 5): in `StaffPayroll` add `/** Closed month: the frozen line the function reports (null when open). */ paidAtClose: number | null;` and in `toStaffPayroll` return `paidAtClose: row.live != null || row.liveTotalAmountActual != null ? num(row.totalAmountActual) : null,` plus a case in `payroll-rows.test.mjs` (closed row -> the top-level figure; open row -> null). Then PayrollTab renders it per row in a closed month (about six lines; I can do it next round). No new query.
3. `src/pages/TeacherPayroll.tsx` is fine; `src/lib/teacherPayrollView.ts` still turns a missing `totalAmountActual` / `totalAmountProjected` / counts into 0 inside a row the function did send (FIN-PAYROLL's note stands): to show "figure unavailable" there, return `figure(...)` (`number | null`) for `earned` / `projectedTotal`.
4. `src/pages/TeacherProfile.tsx` (C1-ADM-PROFILES): read `?month=YYYY-MM` for `selectedMonth`, and take the default from the local month (`dayjs().format("YYYY-MM")`) instead of `new Date().toISOString().slice(0, 7)` (a UTC month: the previous month until 07:00 on the 1st in Hanoi). Then PayrollTab's "Lessons behind this line" can link `/teachers/<id>?tab=payroll&month=<month>` and its sentence "It has its own month picker…" can go.
5. C1-FIN's Finance Summary payroll link (`to: "/admin?tab=payroll"`, label "Payroll (choose <Month> there)"): once both branches are in, `to: "/admin?tab=payroll&month=" + selectedMonth` and the label "Payroll" for any of the last six months.
6. `node scripts/pgtest/money-write-paths.test.mjs`: 1 failure on base `eb378077`, not this unit: three RPCs in `src/components/lessons/RecordedInClass.tsx` (`lesson_monitor_recording_states`, `lesson_monitor_hold`, `lesson_monitor_start_now`) are not pinned.
7. `scripts/pgtest/teacher-payroll-view.test.mjs`, named in AGENTS.md and in my brief, does not exist in this tree; I ran `payroll-rows` (69/69) instead.
8. Look at 1024 px with the sidebar: the payroll table is now from `xl` (rows below); check 1280 with the sidebar holds seven columns without clipping.

## Needs backend / owner

- Corrections carried into a month (`payroll_adjustments`) are still not listed on the teacher's statement: calculate-payroll would have to return them per person (FIN-PAYROLL's note).

## Money lines (every changed line near a figure or a call)

No rpc, edge-function call or body, table write, calculation, sum, rounding, counting filter, permission check, closed-month rule or confirmation changed. `git diff eb378077 -- src` read hunk by hunk.
- `PayrollTab.tsx:79-98` month from the address; `:85` `selectedMonth` is what the picker's state was, so `:103-112` (period read), `:115-127` (calculate-payroll), `:129-170` (the booking mutation), `:172-209` (CSV) and `:211-224` (sums) are the same text with the same month. `:103` adds `refetch` / `isFetching` to the period read's destructuring only. `:247-255` `actionsNote` reads the same flags the buttons' `disabled` already read; the `disabled` expressions are unchanged. `:396-420` the three `Stat` values are the same `formatVND(grandTotal*)`. `:554` / `:617` the same `describeRate(payroll.staff)` (moved under the name). Table and phone cells: same expressions.
- `PayrollMonthLock.tsx:78, :92, :105` the three reads gain `isSuccess` / `isError` / `refetch` / `isFetching` in the destructuring; the queries are byte-identical. `:236-237` `driftReady` / `driftFailed` decide only whether the drift block and Carry are DRAWN (`:387`, `:432`); `payrollDrift` (`:130-133`) and `carry` are unchanged. `:290, :314, :333, :365` Close, the dialog, Reopen and the explanation are drawn only when the period read succeeded (Open / Closed); `act.mutateAsync` (`:326`, `:357`) and `carry.mutateAsync` (`:422`) unchanged.
- `TeacherPayroll.tsx:390, :402` the same `formatVND(totalEarned / totalProjected)` inside a `Split`; `:282` `withheld` = `view.closed && !view.perSessionAvailable` (the mapper's own flag), words only; `:485, :498` same `lessonAmount`.
- `TeacherProfilePayroll.tsx:169, :187` the same `formatVND(payrollData?.projectedTotal || 0)` / `earned || 0`; `:77` `withheld` as above; `:311, :329` same amount or the dash.
- `ExecutiveReport.tsx`, `OperationalReports.tsx`: `period` / `hint` props and labels only; `PaymentDetailsTable.tsx` the label of the same `formatVND(totalPayments)`.
- `ProblemsList.tsx`: "Check again" calls the existing `refresh()` (invalidations only); `run`, the confirm and `buildProblems` unchanged.

## Unfinished

- Nothing rendered or type-checked (shared machine).
- No "Paid at the close" column (needs item 2).
- The teacher link cannot carry the month yet (needs item 4).
- Reports' months are still component state, not in the address (not asked in this unit).
