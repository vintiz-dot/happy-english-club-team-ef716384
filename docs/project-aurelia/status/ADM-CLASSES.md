Where I am / next step: all planned work is committed on `aurelia/adm-classes` (base `a5af2820`), written, not run. Next: the lead type-checks and renders; the "Left" column below lists what I did not restyle.

# ADM-CLASSES: class workspace, schedule, session dialogs

Nothing here was type-checked, built or rendered (shared PC rule). Every import path and every primitive prop was read in its file.

## 1. Screens, tabs and dialogs

| Screen / dialog | Was wrong | Changed | Four states | Phone | Left |
|---|---|---|---|---|---|
| `pages/ClassDetail.tsx` | No loading, error or not-found state; plain button header | `Page` workspace + `PageHeader` (breadcrumb, serif name never cut, meta: weekly slots from `schedule_template`, children enrolled now, curriculum, ages); `ClassAdminActions` kept as the actions group (Rename quiet-outline, Delete destructive-quiet); `UnderlineTabs` with the same `?tab=` read and the same `navigate()` push; `SkeletonText`/`SkeletonCard`, `ErrorState` + Retry, "not found" `EmptyState` with a link back (PGRST116) | yes | yes (tabs scroll inside their strip, actions stack) | Teacher name is not in the page's data (see section 5) |
| Tabs of ClassDetail (Enrollments, Homework, Leaderboard, Settings contents) | unchanged | Only their wrapper changed (`UnderlineTabsContent`); content components untouched | their own | their own | `ClassEnrollments`, `ClassHomework`, `ClassSettings`, `RecurringSessionsManager`, `ClassFeeHistory`, `SessionDrawer` are NOT restyled (time) |
| `class/ClassCalendarEnhanced.tsx` (Calendar tab) | A failed read looked like "No sessions found" | `ErrorState` + Retry, `SkeletonRows` while loading; the rest untouched | yes | already responsive | header cards/legend left as they were |
| `pages/Schedule.tsx` | bespoke header | `Page` wide + `PageHeader`; the role-dependent title and description strings kept | via calendar | yes | none |
| `schedule/GlobalCalendar.tsx` | A failed read showed an empty week | `ErrorState` + Retry above a still-mounted calendar (`hidden` while failed so view, week and URL filters survive); state legend under the calendar: rail colour + icon + word + note for Today, Scheduled, Needs attendance, Held, Canceled, Holiday | yes | yes | the calendar's own header/filters live in `components/calendar/**` (shared, not mine; they already carry multi-select filters, today in brass, cancelled struck through); not touched |
| `SessionGenerator.tsx` | Full form card above the calendar on every visit | A secondary outline button "Generate sessions for a month" opens the existing month field; its "Generate Schedule" button still opens the existing confirmation; report as hairline sections with a `dl` of figures | n/a (report appears after run) | yes | none |
| `SessionGeneratorConfirm.tsx` | "Cancel" as the way out | "Keep the schedule as it is" (autofocus, safe) / "Generate sessions"; full-width stacked on a phone (the Ivory `DialogFooter` already reverses order) | n/a | yes | text of the consequence unchanged |
| `AddSessionModal.tsx` | title with no time; "Cancel" | title "Add a lesson on {date} at {start}" + one sentence (a lesson that already started is checked first, billed to every child enrolled that day: from the code comments); labels bound to controls; 16 px inputs; "Do not add the lesson" (autofocus) / "Create Session" | n/a | yes | the class name is not in the title (query does not read it) |
| `EditSessionModal.tsx` | title without class/time; "Cancel" | title names class, date, time; sentence that a time change is checked first; labels; "Keep the lesson as it is" (autofocus) / "Save Changes" | n/a | yes | failures still arrive as a toast (they come from inside the save function; see section 3) |
| `SessionActionsModal.tsx` (menu + change-status) | generic titles; both destructive entries looked like any other | titles name class, date, time; "Cancel the lesson" and "Delete the lesson" are destructive-quiet; status error in `text-hec-danger`; safe "Keep status" first and focused, stacked reversed | n/a | yes | the cancel / delete / un-cancel dialogs are `GuardDialog` in `session-guard/**` (not mine, untouched) |
| `CancelSessionDialog.tsx`, `DeleteSessionDialog.tsx` | thin wrappers around `GuardDialog` | unchanged (nothing of theirs is presentation) | n/a | n/a | the recipe for these two lives in `session-guard/GuardDialog.tsx`, which is read-only to me; see section 5 |
| `BulkSessionDelete.tsx` | Safe button was the filled ink button, the cancel was an outline | "Keep all lessons" outline (safe, bottom on a phone); "Cancel N lessons" is the red fill; "Cancelling..." while it runs; `text-sm/xs` mapped to the hec sizes | yes (existing skeleton, error and result) | yes | none |
| `BulkRebuildSessions.tsx` | two-column grid forced on a phone | one column on a phone, bound labels, 16 px inputs, secondary button, result panel | n/a | yes | has no confirmation today; none added (that would be logic) |
| `SessionTimeFields.tsx`, `SessionTASelector.tsx` | tiny text, raw colours (`warning`, `muted`) | hec tokens, `text-base` tabular time inputs, 44 px assistant rows, names wrap | n/a | yes | none |
| `PastAttendanceEditor.tsx` | loading was bare text, a failed read looked like "no sessions", cards in cards | `SkeletonRows`, `ErrorState` + Retry (reads `isError`/`refetch`), hairline sections per lesson, `EmptyState`, Save All says "Saving..." and is disabled while saving; the `ATTENDANCE_PROOF` and other refusal texts still reach the admin as the same toasts (unchanged code path) | yes | yes | none |
| `ParticipationPoints.tsx` | title generic; failure only a toast | title names class, date, time where the passed session has them; bound labels; 16 px tabular inputs; the failure is also shown inside the dialog in words ("Not saved: ...") | n/a | yes | none |
| `class/ClassAdminActions.tsx` (Rename / Delete class dialogs) | "Cancel" in the rename dialog | "Keep the current name"; "Keep the class" focused; stacked full width | yes (already had the dependants check) | yes | the file is also used by the Classes list (P3): export names and props unchanged |
| `ScheduleStatusCard.tsx` | not touched | - | - | - | not restyled (time) |

## 2. Defect fixes

- `ClassDetail.tsx`: a missing class or failed read used to render a header with the fallback title "Class" and tabs for a class that does not exist; now a not-found state or an error with Retry. The `?tab=` contract and the history push are unchanged.
- `GlobalCalendar.tsx` ~377: a failed schedule read rendered an empty week; now an error with Retry.
- `PastAttendanceEditor.tsx` ~254: a failed read rendered "No sessions found for this month"; now an error with Retry.
- `ClassCalendarEnhanced.tsx` ~270: a failed read rendered "No sessions found for this month"; now an error with Retry.

## 3. Writes untouched

I changed no write, no guard call and no order of calls. Method: after the last commit I listed, per edited file, every line of the final file that contains a write or guard call (`functions.invoke`, `.insert(`, `.update(`, `.delete(`, `.upsert(`, `.rpc(`, `manageSession`, `callFn`, `requestApproval`, `<GuardDialog`, `<PayGuardDialog`, `<MoneyGuardDialog`, `useMoneyChange`, `mutationFn`, `mutateAsync`, `.mutate(`) and the changed line ranges from `git diff a5af2820 -U0 -- <file>`, and checked that no call line sits inside a changed range (a script, `writes_report`, in my scratchpad). `git diff a5af2820 -- <file>` shows no change inside these lines:

| File | Write / guard call lines in the final file | Changed ranges (new numbering) never include them |
|---|---|---|
| `schedule/GlobalCalendar.tsx` | 247 (`query` read), 404 `GuardDialog`, 440 `PayGuardDialog` (the `handleReschedule` and `onDone` handlers between them are as before) | 23-25, 90-112 (imports, legend component), 143, 377-389, 400-401 |
| `admin/SessionGenerator.tsx` | 45 `schedule-sessions` invoke (whole `handleGenerate` 37-82 unchanged except the added `panelOpen` state at 37) | 2, 7, 37, 83-223 (JSX only) |
| `admin/SessionGeneratorConfirm.tsx` | `onConfirm("future-only")` wiring | 62-66 (button text and classes) |
| `admin/SessionActionsModal.tsx` | 60 `GuardDialog`, 82 `PayGuardDialog`, 123 `manageSession("change-status")` | 147-315 (titles, classes, button order; `handleChangeStatus` 112-142 untouched) |
| `admin/EditSessionModal.tsx` | 169, 199 (manageSession / participants writes), 222, 234, 266, 285 (`GuardDialog`/`PayGuardDialog`) | 314-390 (render only) |
| `admin/AddSessionModal.tsx` | 119 `manageSession("create")`, 138 `session_participants` insert, 166 `PayGuardDialog` | 7, 185-270 (render only) |
| `admin/BulkSessionDelete.tsx` | 118, 146 `callFn("bulk-cancel-sessions")`, 486-487 `manageSession`, 593 `requestApproval` | 238-622 (class strings and the two footer buttons' variant / label) |
| `admin/BulkRebuildSessions.tsx` | 41 `schedule-sessions` invoke | 79-128 |
| `admin/PastAttendanceEditor.tsx` | 109 `useMoneyChange`, 127-128 `mutationFn` / `mark-attendance` invoke, 148 `guard.open`, 179 `mutateAsync`, 302 `MoneyGuardDialog` | 14, 70 (one destructure), 245-299 (render) |
| `admin/ParticipationPoints.tsx` | 28 `mutationFn`, 43 `point_transactions` insert, 74 `.mutate()` | 24, 67 (one `setFailure` line in `onError`), 73 (`setFailure(null)` before `.mutate()`), 81-118 (render) |
| `admin/class/ClassAdminActions.tsx` | 130, 171, 178, 208, 269, 273, 290, 306, 403-441, 595 (rename, archive, delete, restore, audit) | 224-227, 398 (two button labels / classes) |
| `pages/Schedule.tsx` | `invalidateQueries` calls and the `AddSessionModal` props | 5, 26-36, 47 (header only) |

Two additions sit next to, not inside, a write path and are the only non-JSX statements added: `ParticipationPoints.tsx` sets a local `failure` string in `onError` and clears it before `.mutate()`, and `PastAttendanceEditor.tsx` reads `isError`/`refetch`/`isFetching` from its existing query. The save paths of `EditSessionModal` and `AddSessionModal` still report failures through their original toast; adding an in-dialog message there would mean editing the save function's `catch`, which the brief forbids.

`scripts/pgtest/money-write-paths.test.mjs` counts writes per file path: no write was added or removed in any listed file.

## 4. Strings added

All strings are admin-facing, English only (the admin portal has no Vietnamese line today); no `src/lib/copy/` entry.

- ClassDetail: "This class was not found" / "It may have been deleted, or the link is not right." / "The class could not be loaded" / "Nothing was changed. Try again, or go back to the list of classes." / "Back to Classes" / "{n} children enrolled now".
- GlobalCalendar: "The schedule could not be loaded" / "This is not an empty week: the lessons did not arrive. Nothing was changed." and the legend notes (marked with a brass rail / still to come / started, attendance not taken / took place / struck through / no lesson).
- Dialog verbs: "Keep the schedule as it is", "Generate sessions", "Do not add the lesson", "Keep the lesson as it is", "Cancel the lesson", "Delete the lesson", "Keep the current name", "Generate sessions for a month".
- Errors: "The lessons of this month could not be loaded" and "This month's lessons could not be loaded" (the same "not an empty month" sentence), "Not saved: {reason}".

## 5. Needs the lead

- `ClassDetail` meta cannot show the teacher: `classes` holds `default_teacher_id` only, and the page loads no teacher row. If you want it, add `teachers(full_name)` to the page's class read (a one-line read change that is mine to make only if you name it).
- The enrolled-now count reads the calendar tab's cached query (`["class-enrolled-students", id]`, `enabled: false`), so it appears once the Calendar tab has loaded (the default tab) and stays out of the line when the page opens straight on another tab.
- `session-guard/GuardDialog.tsx` (read-only to me) renders `CancelSessionDialog`, `DeleteSessionDialog` and the move check; the dialog recipe (verb labels, safe focus, one red fill, "Cancelling...") for those has to be applied there.
- `components/calendar/**` (PremiumCalendar, CalendarFilters, views) is shared with the teacher and student pages and untouched.
- `scripts/design-rollout-inventory.mjs` line 24 still holds the "after the D release is live" mark for the five session dialogs; the lead can lift it now that these are restyled.

## 6. Needs backend

Nothing.

## 7. Files deleted

- `src/components/admin/class/ClassCalendar.tsx`: Grep of `src/`, `scripts/`, `preview/` for `ClassCalendar` followed by a quote (an import path), and for `class/ClassCalendar`: only its own definition and the unrelated `ClassCalendarEnhanced`. No test names it.
- `src/components/admin/class/EditSessionModal.tsx`: Grep for `class/EditSessionModal` and for `./EditSessionModal` inside `admin/class/`: no importer (`SessionActionsModal` imports `admin/EditSessionModal`, a different file). `money-write-paths.test.mjs` names only `src/components/admin/EditSessionModal.tsx`.
- NOT deleted: `src/components/admin/class/SessionDetailDrawer.tsx`. Only the now-deleted `ClassCalendar` imported it, but `scripts/pgtest/money-write-paths.test.mjs:103` names it by path (`'src/components/admin/class/SessionDetailDrawer.tsx sessions update': 1`), so it stays and is reported. It now has no importer: removing it needs that test line updated first (the lead's call).
- The `CancelSessionDialog` / `DeleteSessionDialog` pair is not dead: `SessionDetailDrawer` imports both and `session-guard-functions.test.mjs` names them.

# Round 2 (branch aurelia/adm-people-classes-r2, base 2c24c2d7; written, not run)

Where I am / next step: committed; the lead renders /admin/classes/:id (Calendar, list and month), /admin/classes/:id?tab=nonsense and /schedule at 375 and 1280.

- Ruling 8 `ClassDetail.tsx`: the page's own breadcrumb is removed (the shell draws "Home > Classes > ..." for this route); the tab is read with `useTabParam` (same ids; an unknown value falls back to Calendar and leaves the URL; other params kept; replace instead of a history push per tab). The generic description is dropped; the meta keeps slots, children, curriculum, ages. Tab "Enrolments".
- Header actions: Rename / "Archive or delete" (the dialog archives a class with history and deletes only an empty one; its title now says which).
- Calendar tab (`ClassCalendarEnhanced.tsx`): no boxed card; one header row (month, List / Month, "Add a lesson"); the month's figures as facts; labelled filters; lessons as hairline rows with a worded StatusBadge; full teacher names (the month grid used to cut them to the first word); "Cancelled" for the stored "Canceled" (value unchanged, minor 12); filtered vs none empty states; the legend only under the month grid. Reads, drawer and add-lesson unchanged.
- Schedule: legend moved above the grid; the admin description says what a lesson opens to.

## Ruling 9: calendar chips (for the lead; `src/components/calendar/**` not edited)
- `TimeGridView.tsx:120` class name and `:149` teacher name: replace `truncate` with `whitespace-normal break-words [hyphens:none]`; `:135` (time line) may keep `truncate`. The event box is `absolute overflow-hidden` with a fixed height (`:96-103`), so also give the button `aria-label` and `title` with class, time and teacher in full, so a clipped short lesson still names everything.
- `MonthView.tsx:150` class name: `truncate` -> `min-w-0 whitespace-normal break-words [hyphens:none]`, and the chip row `items-start` instead of a one-line row.
- `AgendaView.tsx:192` truncates notes (`max-w-[150px] truncate`), not a name: `max-w-prose whitespace-normal break-words`.
- Past events washed out (reviewer): the past treatment's opacity lives in the calendar's status treatment, not in my files.

## Needs the owner
- Guard dialogs (`session-guard/GuardDialog.tsx:297-331`, `PayGuardDialog`) keep the safe button filled ink, the destructive one outline and "Working...", while BulkSessionDelete has an outline keep, a red fill and "Cancelling...". Kept as they are under the earlier ruling; one recipe needs the separate release.

## Needs the lead
- `ScheduleStatusCard.tsx` (read-only here): label "Run the schedule check" / Retry "Run it again" (minor 17).
- Not mine this round (another agent): ClassEnrollments hidden ticks (11), RecurringSessions remove by index (16), SessionDrawer "Canceled" (12), useIsPhone remounts (18).

# Round 3 (ADM-PC-R3, branch aurelia/adm-pc-r3, base d6a3f30e; written, not run)

Where I am / next step: committed; the lead type-checks and renders /admin/classes/:id (Calendar list and month, Enrolments, Settings), /admin?tab=classes and /schedule (week, month, list) at 375 and 1280, with the fixtures below.

| Finding | State | Where |
|---|---|---|
| M1a header "enrolled today" counts children, refreshed after enrolment changes | done | `ClassDetail.tsx` query; invalidations in `ClassEnrollments.tsx` (money onDone, start-date save, bulk enrol, realtime), `ClassAdminActions.tsx` `invalidateClassQueries`, `ClassFeeHistory.tsx` `afterChange`, `ClassSettings.tsx` save |
| M1b lesson row shows no roster count | done: the "· N children" (today's open-ended roster) is gone; the row shows "· N marked" from the lesson's own `attendance` rows, nothing when 0. The month figure "Children enrolled now" is dropped (the header answers it) | `ClassCalendarEnhanced.tsx` |
| M1c classes list says what it counts | done: column and phone field "Open enrolments", header description says "open enrolments (not yet ended, later starts included)" | `people/ClassesDirectory.tsx`, `tabs/ClassesTab.tsx` |
| M2 cancelled today reads Cancelled first | done: state from the Schedule's own `getStatusKey` (Cancelled, Holiday, Held, Needs attendance, Today, Scheduled in that order); "Today" is a separate brass word beside the badge and "(today)" in the month chip's name; struck date unchanged | `ClassCalendarEnhanced.tsx` |
| Finding 15 past unmarked lesson "Scheduled" | done: "Needs attendance", warn tone, warn chip; legend gains it | `ClassCalendarEnhanced.tsx` |
| M3 week grid names never cut | done: each block measures itself before paint: all lines; then without the time line; then without the teacher line; and if the class name alone is taller than the box, the box grows to the name (z-10, shadow) instead of clipping. Only a width change restarts it. Hover title is the whole label (variance after the name, never instead) | `calendar/TimeGridView.tsx` |
| M3 month chips | done: chip is two lines (40 px), "17:30 Class name" wraps at word boundaries; if not enough, the time goes; if still not, the chip grows and reports its extra height to its day, which counts chips by real heights and shows "+N more". Phone (compact) chips show the time and the class colour only, the name in the accessible name and on opening | `calendar/MonthView.tsx` |
| Finding 5 phone week loses hour labels | done: gutter and its header corner `sticky left-0 z-30 bg-hec-surface` on a phone | `TimeGridView.tsx` |
| Finding 6 / R1 #12 "Canceled" shown | done (display only, stored value unchanged) | `class/SessionDrawer.tsx`, `class/SessionDetailDrawer.tsx` |
| R1 #11 hidden ticks | done: "N ticked children are hidden by the search. Show them" beside the button (clears the search) | `ClassEnrollments.tsx` |
| R1 #16 remove slot by index | done: the slot is captured at Remove, found again at confirm time by day, start, end and teacher; if gone, the dialog says so and removes nothing; the dialog stays open with "Removing..." until the save answers; failure in the dialog. The write is the same `updateTemplateMutation.mutate(slots without that index)` | `RecurringSessionsManager.tsx` |
| R1 #18 rows remount across 640 px | done where it lost something: `EnrollmentRow` is now stateless; the start-date editor (which row, typed date, saving) and its reason dialog live in the list, rendered once. One row edits at a time. `ClassFeeHistory` and `RecurringSessionsManager` rows hold no state (their dialogs were already at list level), so their remount loses nothing; left as is | `ClassEnrollments.tsx` |
| Check (h) class pickers | done: BulkRebuild, BulkSessionDelete and the students' class filter say "The classes could not be loaded" with Try again under the picker | `BulkRebuildSessions.tsx`, `BulkSessionDelete.tsx`, `StudentsPageFilters.tsx` |
| Schedule craft: labelled view switch at 375 | done: word under the icon on a phone | `calendar/PremiumCalendar.tsx` |
| Schedule craft: legend item splits | done: label and note are one wrapping sentence | `schedule/GlobalCalendar.tsx` |
| Agenda "N students" | done: "N marked" (the Schedule fills `enrolled_count` with attendance rows) | `calendar/AgendaView.tsx` |
| Schedule: open at the first lesson, needs-attendance first | not done: the grid has no vertical scroll container of its own (the page scrolls); the "N need attendance" chip already sits above the grid | - |
| Past-lesson contrast | not done: the opacity is in `src/lib/classColors.ts` `statusTreatment` (not mine) | Needs the lead |
| Staff pay invokes calculate-payroll per month | not done (needs backend) | - |

## Reads changed (before -> after)
- `ClassDetail.tsx` "enrolled today": `enrollments.select("id", { count: "exact", head: true })` with `class_id = id`, `start_date <= today`, `end_date is null or >= today` -> `enrollments.select("student_id")` with the same three filters, counted as distinct non-null `student_id`s in the browser. Same table, same filters, same key `["class-enrolled-today", id, today]`.
- No other read changed in this package. New invalidations only (reads refetched): `["class-enrolled-today", classId]` and `["class-enrolled-students", classId]`.

## Writes
From `git diff d6a3f30e -- src` (read in full): no insert, update, delete, upsert, rpc or function call changed its table, arguments or order. Changes in how a write is triggered only: the enrolment start date (`enrollment / set_start_date / {enrollment_id, start_date}`) is now run from the list's `dateMoney` instead of the row's own hook, same request; remove-slot calls `updateTemplateMutation.mutate(updatedSlots, { onSuccess, onError })` with the same slots array the old `handleDeleteSession(index)` built. Session cancel, move and delete flows, `AttendanceDrawer.tsx` and `session-guard/**` untouched.

## Needs the lead
- Preview fixtures:
  - "enrolled today" distinct: class `cls-a1` with enrolments `{student_id: "stu-1", start_date: "2026-09-01", end_date: "2026-11-30"}` and `{student_id: "stu-1", start_date: "2026-11-15", end_date: null}` plus `{student_id: "stu-2", start_date: "2026-09-01", end_date: null}`: header must read "2 children enrolled today".
  - Cancelled today: a session `{date: <today>, start_time: "17:30:00", end_time: "19:00:00", status: "Canceled"}`: list row "Cancelled" badge, struck date, brass "Today" beside it.
  - Needs attendance: a session last week `{status: "Scheduled", attendance: []}`.
  - Marked count: a held session with 3 `attendance` rows: "· 3 marked"; one with none: no count.
  - Long names: class "Starters Stars (Saturday morning, Room 2)", teacher "Thầy Phạm Văn Sơn", a 60-minute and a 30-minute session on the same day; week grid at 1280 and 375, month grid at 1280 (two chips plus a third that grows) and 375 (time-only chips).
  - Remove slot after a refetch: open Remove on Monday 17:30, make the fixture's `schedule_template.weeklySlots` lose that slot, confirm: dialog must say it is no longer there.
  - Failed class picker: make `classes?select=id,name&is_active=eq.true` answer 500 on the Students page and the Bulk tools.
  - Hidden ticks: tick two children, type a name matching neither.
- `src/lib/classColors.ts` `statusTreatment` (past lessons `opacity-55/60/70`): text on past events needs 4.5:1; suggest dimming the tint and rail only, not the text.
