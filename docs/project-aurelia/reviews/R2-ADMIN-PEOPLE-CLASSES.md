# R2-ADMIN-PEOPLE-CLASSES - independent review, round 2

Scope: the round-2 merge `3ce4585a` (branch `aurelia/adm-people-classes-r2`, ADM-PEOPLE / ADM-PROFILES / ADM-CLASSES) and the lead's follow-ups `f79f2b58` (three more classes cache keys, DataTable focus ring), `24f2ab6c` (calendar names wrap, month chip title, phone week opens at today), `767ba55c` (class page's dated "enrolled today" count, monitor card cache key), judged at HEAD `4da6537d` against the base `a553c4d7`. Screenshots: `scratchpad/aurelia/review/r4/admin-*.png` (preview, made-up data, reduced motion forced). Read-only: no tsc, vite, tests, dev server or service was run.

Note on the calendar screenshots: the brief says the class and schedule shots predate `24f2ab6c`, but `admin-schedule-1280.png` shows wrapped teacher names ("Thầy Phạm Văn / Sơn") and `admin-schedule-375.png` opens the week at Fri-Sun with today in view, which is what `24f2ab6c` does. I judged the calendar from the code first and used the images only where they agree with it. Dialogs are not in any screenshot (the preview cannot press a button): every dialog is judged from code.

## 1. Verdicts

- Directories (Students, Teachers, Families, Classes) and their create dialogs: **80/100 - NEEDS REFINEMENT**
- Profiles (student, teacher, family): **66/100 - NEEDS REFINEMENT**
- Class workspace: **70/100 - NEEDS REFINEMENT**
- School Schedule and session dialogs: **66/100 - NEEDS REFINEMENT**

The round's safety work is real and good: the wrong-row hazard is closed, the row action follows the row, the class cache keys hold one shape each, create dialogs keep typed work, and no write changed. What holds the scores down is no longer safety but truth in the class figures (three different "enrolled" numbers on one class, a cancelled lesson that reads "Today"), names still cut in the calendar, and profiles that are tidy but not yet composed.

## 2. Scoring

### Directories and create dialogs

| Category | Weight | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | One header recipe on all four, one row recipe (name link, one "More", actions top-aligned on the name's line: `admin-students-1280.png` x1177, `admin-classes-1280.png`); but a green "Active" badge on every row of a list that only shows active rows is badge noise (`admin-students-1280.png` x1028-1108, `admin-families-1280.png`, `admin-teachers-1280.png`). |
| Information hierarchy and usability | 15 | 4 | Descriptions now promise only what the tables show; the Classes header still says "how many children are enrolled now" while the column counts open-ended enrolment rows (`ClassesTab.tsx:51-68`, finding 1). |
| Animation and interaction (from code) | 15 | 4 | Stale rows dim over `duration-hec-hover` and turn inert; nothing replays; menus non-modal; motion judged from code, not seen. Interaction quality (stale handling, held dialogs, one saving row) is the strongest part of the round. |
| Functional completeness | 15 | 4 | All four states, stale rows inert with "Searching...", row action from the row, partial creates explained in the dialog; the assistants list still deactivates with no confirmation (`TeachingAssistantsList.tsx:100`). |
| Navigation and discoverability | 10 | 4 | Names are links on every directory and on the family's children; `?tab=` on Teachers kept; the "More" button is named per row. |
| Responsive | 8 | 4 | `admin-students-375.png`: rows, wrapped names, no sideways scroll; but four stacked filters push the first child to y~740 and the lone "..." sits stranded under the fields (x~143, y~888). |
| Accessibility | 7 | 4 | `aria-busy` + `inert` on stale rows, "More actions for {name}", plain checkbox replaces the invisible switch, `role="alert"` field errors; focus return after a menu-opened dialog is not guaranteed (finding 17). |
| Performance | 5 | 4 | One debounced read per pause; client-side search elsewhere; one extra count query on the class page only. |
| Design consistency | 5 | 4 | Same header, same action menu, same checkbox class across four lists; the family page's children table says "State" where every directory says "Status" (`FamilyDetail.tsx:272`). |
| **Score** | | **80** | 16 + 12 + 12 + 12 + 8 + 6.4 + 5.6 + 4 + 4 |

### Profiles

| Category | Weight | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | `admin-student-1280.png`: the aside's heaviest control on the page is a full-width filled "Edit Profile Picture" (y~698) under a second 128 px avatar; the main column ends at y~960 leaving a 500 px hole beside the aside; the two columns start at different heights ("Classes now" y444, "Profile" y490). |
| Information hierarchy and usability | 15 | 3 | The student's name, status and classes are each said three times (header, Classes now / Full name, Enrolments); still nothing on attendance, bills or a decision. Family page says the e-mail three times (`admin-family-1280.png` y279, y305, y490) and "billing settings" that it does not show. |
| Animation and interaction (from code) | 15 | 3 | Nothing new moves; tabs use the shared underline; motion judged from code, not seen. Ordinary. |
| Functional completeness | 15 | 4 | "Figure unavailable" instead of 0 / NaN (`admin-teacher-1280.png` y579, y832; `TeacherProfileOverview.tsx:49-63`), no "(you)", unknown `?tab=` dropped; one regression: desktop bottom padding removed (finding 9). |
| Navigation and discoverability | 10 | 4 | `useTabParam` replace + fallback + URL clean-up (`profileKit.tsx:28-36`); family children now link to their profiles; the phone top bar will read "Detail" for real ids (finding 14). |
| Responsive | 8 | 3 | `admin-student-375.png`: tab strip still cut mid-word ("Atten", y537) with no cue; the aside's 128 px avatar repeats the header's at the foot; FAB clearance fixed. |
| Accessibility | 7 | 4 | Distinct loading / failed / not-found; named remove and add buttons; "Adding..." on the running row only. |
| Performance | 5 | 3 | Each profile still pulls `listUsers` for one e-mail (backend, acknowledged). |
| Design consistency | 5 | 3 | Teacher header has a filled "Edit teacher" primary, the student's and family's have none (`admin-teacher-1280.png` y294 vs `admin-student-1280.png`); candidate rows on the family page are tall phone-style blocks with the button under the name, unlike the directory rows above them (`admin-family-1280.png` y1185-1400). |
| **Score** | | **66** | 12 + 9 + 9 + 12 + 8 + 4.8 + 5.6 + 3 + 3 |

### Class workspace

| Category | Weight | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | `admin-class-1280.png`: the boxed card is gone; one header row, figures as facts, hairline lesson rows with worded badges, struck-through cancelled date. Clean. |
| Information hierarchy and usability | 15 | 3 | "2 children enrolled today" (header), "Children enrolled now 2" (facts) and "· 2 children" on every lesson row say one thing three times by three different rules (finding 1). |
| Animation and interaction (from code) | 15 | 3 | Nothing animates beyond hover colour; motion judged from code, not seen. |
| Functional completeness | 15 | 3 | Tab fallback fixed; but a cancelled lesson today reads "Today" (finding 2), past lessons show today's roster size (finding 1), the header count does not refresh after an enrolment on the next tab (finding 1), and R1 minors 11, 16, 18 are untouched. |
| Navigation and discoverability | 10 | 4 | `useTabParam` on the class page (`ClassDetail.tsx:57`), one breadcrumb; shell crumb "Detail" for real ids. |
| Responsive | 8 | 4 | `admin-class-375.png`: header actions, month nav and rows fit; tab strip cut ("Le", y340). |
| Accessibility | 7 | 4 | Labelled filters, `aria-pressed` view toggle, month-grid buttons with full spoken names (`ClassCalendarEnhanced.tsx:378`), 44 px targets. |
| Performance | 5 | 3 | The month figure "Staff pay" invokes `calculate-payroll` for the whole school per month viewed (`ClassCalendarEnhanced.tsx:120-128`, pre-existing); `useIsPhone` remounts rows across 640 px. |
| Design consistency | 5 | 4 | "Cancelled" on the class page now; past un-held lessons still say "Scheduled" where the Schedule says "Needs attendance" (finding 15). |
| **Score** | | **70** | 16 + 9 + 9 + 9 + 8 + 6.4 + 5.6 + 3 + 4 |

### School Schedule and session dialogs

| Category | Weight | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | `admin-schedule-1280.png`: legend above the grid (good), but the wrapped teacher name is clipped by a one-hour box ("Sơn" cut at x1095-1200, y1170), past lessons are washed out (Sat 28 "Flyers Comets"), and the grid opens on an empty 08:00-15:00 with the evening lessons below the fold (y>1270). |
| Information hierarchy and usability | 15 | 3 | Better description and legend first; the first screen is legend + empty morning, not the lessons that need attention. |
| Animation and interaction (from code) | 15 | 3 | No new motion; the phone week's jump to today is an instant scroll, once per week (`TimeGridView.tsx:229-237`); motion judged from code, not seen. |
| Functional completeness | 15 | 4 | A failed read is an `ErrorState` with the calendar kept mounted (`GlobalCalendar.tsx:377-402`); guards, moves and cancels untouched. |
| Navigation and discoverability | 10 | 4 | View, week, filters kept; phone opens at today. |
| Responsive | 8 | 3 | `admin-schedule-375.png`: the week opens at today but scrolls the hour labels away (no time axis, y920-1290); icon-only view switch; "Needs attendance" legend item breaks into two columns (y383-410). |
| Accessibility | 7 | 3 | Month chips still cut the class name with only a hover `title` (no touch, `MonthView.tsx:152`); low-contrast past events. |
| Performance | 5 | 4 | No new reads. |
| Design consistency | 5 | 3 | The Schedule's session drawer still prints the stored "Canceled" (`SessionDrawer.tsx:138`) next to a legend that says "Cancelled". GuardDialog / PayGuardDialog not counted (owner ruling, see g). |
| **Score** | | **66** | 12 + 9 + 9 + 12 + 8 + 4.8 + 4.2 + 4 + 3 |

## 3. R1 findings and their state

| # | R1 finding | State | Evidence |
|---|---|---|---|
| 1 | Stale search rows shown as the new answer | **Fixed** | `StudentsList.tsx:245` `stale = pending \|\| isPlaceholderData`; rows in `StaleRows` (`people/StaleRows.tsx:25-40`: `inert`, `aria-busy`, `pointer-events-none`, dimmed); every action `disabled={stale \|\| saving}` (`:298`, `:308`); count only when `forKey` matches what is asked (`Students.tsx:40-42`); empty previous answer shows a skeleton (`StudentsList.tsx:325-327`); header count removed. |
| 2 | Show-inactive: old rows with the new action; every row "Saving..." | **Fixed** | Action from `student.is_active` (`StudentsList.tsx:290-319`); `savingId` from the mutation's `variables` (`:284-288`); same on assistants (`TeachingAssistantsList.tsx` `savingId`) and families; switch replaced by a checkbox (`StudentsPageFilters.tsx:112-121`). |
| 3 | `["classes"]` shared by two shapes, false "0" / "No teacher" | **Fixed** | Seven readers, seven keys (section e); `ClassesDirectory.tsx:42-53, 153, 182` renders a missing figure as "-" labelled "Not loaded". |
| 4 | GuardDialog inverts the destructive recipe | **Excluded by owner ruling (not scored)** | Untouched since `a553c4d7` (section g). |
| 5 | Create dialogs lose typed work; enrolment orphaned on close | **Fixed** | `CreateDialog.tsx:185-191` outside click never closes, Escape/X asks when dirty, `useCreateDialogLock` while saving or a reason dialog is open (`StudentForm.tsx:93-94`, `FamilyForm.tsx:59`); partial creates kept open with a sentence (section d). |
| 6 | Teacher "NaN min" / "0 hours" | **Fixed** | `TeacherProfileOverview.tsx:8-9, 52-63`; `admin-teacher-1280.png` shows "Figure unavailable". |
| 7 | Three directory row-action styles; "Delete" family is inactive | **Fixed** | `RowMoreMenu.tsx`; `DIRECTORY_ACTIONS_CELL` top-aligned; families "Mark inactive..."; classes "Rename..." / "Archive or delete..." and a dialog title that says which (`ClassAdminActions.tsx:337-342`). |
| 8 | Old destructive dialogs on Deactivate / family Delete | **Fixed** | `ConfirmDestructiveDialog` with named title, keep label, busy label and in-dialog failure (`StudentsList.tsx:441-459`, `FamiliesList.tsx` end of file); target captured at open. |
| 9 | Class page: two breadcrumbs, unknown `?tab=` blank, push per tab | **Fixed** | `ClassDetail.tsx:57` `useTabParam`; no in-page crumb (`:162`). |
| 10 | Calendar names truncated | **Partly fixed** | Week grid and agenda wrap (`TimeGridView.tsx:121, 150`, `AgendaView.tsx:192`), but the wrapped name is clipped by the fixed-height box (screenshot), and the month chip still `truncate`s with a hover-only title (`MonthView.tsx:126-128, 152`). Finding 3. |
| 11 | Enrol search hides ticked children | **Not fixed** | `ClassEnrollments.tsx:313-315, 455`: button says "Enrol N children" with no word about hidden ticks. |
| 12 | "Canceled" vs "Cancelled" | **Partly fixed** | Class calendar fixed (`ClassCalendarEnhanced.tsx:149, 260`); Schedule's `SessionDrawer.tsx:138` prints the stored value. |
| 13 | "(you)" on the admin's student page | **Fixed** | `StudentDetail.tsx:272-273`. |
| 14 | FAB covers "Change family" on a phone | **Fixed, with a desktop regression** | `StudentDetail.tsx:161` `pb-24 sm:pb-0` (finding 9). |
| 15 | ClassForm "Still needed" never clears | **Fixed** | `ClassForm.tsx:78-85, 297-301`. |
| 16 | Remove-slot by index, closes before the write | **Not fixed** | `RecurringSessionsManager.tsx:180-183, 195-196, 553-575`. |
| 17 | "Check status" runs a writing function | **Fixed** | Now "Sync lessons..." behind a confirmation, Retry "Run the sync again..." (`ScheduleStatusCard.tsx:118-147`). |
| 18 | Rows remount across 640 px | **Not fixed** | `useIsPhone` still swaps `Tr` / `RowItem` (`ClassEnrollments.tsx:187`, `ClassFeeHistory.tsx:187`, `RecurringSessionsManager.tsx`). |
| 19 | Malformed RowItem focus-ring class | **Fixed** | `aurelia/DataTable.tsx:229` (f79f2b58). |

## 4. New findings, most severe first

1. **[Major] One class, three "enrolled" numbers by three rules, and every past lesson shows today's roster** - `ClassDetail.tsx:83-95` counts enrolments started on or before today and not ended before today ("2 children enrolled today"); `ClassCalendarEnhanced.tsx:73-93, 233-234` counts open-ended rows (`end_date IS NULL`, future starts included, children leaving at month end excluded) as "Children enrolled now"; `ClassCalendarEnhanced.tsx:308, 325` prints that same current figure as "· 2 children" on every lesson row, including lessons in earlier months (`admin-class-1280.png` y604-822, `admin-class-375.png`); `ClassesTab.tsx:51-68` uses the open-ended rule for the directory's Students column under a header promising "enrolled now". Also the header's count (`["class-enrolled-today", id, day]`) is never invalidated by the Enrolments tab (`ClassEnrollments.tsx:193-194, 210-211` invalidate only `class-enrollments` / `available-students`), so it is wrong right after the admin enrols a child. Why: the same page answers "how many children" two ways, and a lesson in September claims the November roster; an admin checking a past lesson's size gets a number the data never said. Fix (presentation only, no new read): drop the calendar's "Children enrolled now" fact (the header already says it); on each lesson row replace "· N children" with the lesson's own marks from the `attendance` it already reads (`session.attendance?.length` -> "N marked", nothing when 0, never the roster); in `ClassEnrollments` also invalidate `["class-enrolled-today", classId]` after enrol / end / date change; and either change the Classes header to "open enrolments" or move the directory count to the dated rule in a named fix. Files: `ClassCalendarEnhanced.tsx`, `ClassEnrollments.tsx`, `ClassesTab.tsx` (copy), optionally `ClassDetail.tsx`.

2. **[Major] A lesson cancelled today reads "Today", in brass, not struck through** - `ClassCalendarEnhanced.tsx:147-149`: `isToday` is tested before `status === "Canceled"`, so on the day a lesson is cancelled the list badge says "Today" (brass) and the date is not struck (`:317` strikes only when the label is "Cancelled"); the month grid does the same (`:379`). Why: the day a cancellation matters most, the class page tells the admin the lesson is on. Fix: test `Canceled` and `Holiday` first; show "Today" as a separate marker (brass rail or a second "Today" word) beside the status, never instead of it. File: `ClassCalendarEnhanced.tsx`.

3. **[Major] Calendar names are still cut** - (a) Week grid: names now wrap, but the event box keeps `absolute overflow-hidden` with a height from the duration (`TimeGridView.tsx:96-108`), so a one-hour lesson clips the wrapped teacher name: `admin-schedule-1280.png` x1095-1200, y1160-1178 ("Thầy Phạm Văn" then half of "Sơn"), also Sat 15:00. (b) Month grid: the class name keeps `truncate` (`MonthView.tsx:152`); the full name is only the `title` (`:126-128`), which no touch device and no keyboard user sees, and when the lesson has a variance the title shows the variance instead of the name. House rule: names are never truncated. Fix: in the week grid, when the text needs more height than the box, drop the time line first (it is in the label), then shorten the class to its first line and give the teacher a second line, and grow `min-height` of a short lesson to its content when there is no overlap; in the month view let the class name wrap (`whitespace-normal break-words [hyphens:none]`, `items-start`, `height: auto` with `min-height: CHIP_H`) and count rows by measured height, or show "+N more" rather than cut; put the variance in the title after the label, not instead of it. Files: `src/components/calendar/TimeGridView.tsx`, `MonthView.tsx` (calendar owner).

4. **[Major] The student Overview repeats its header and puts the page's heaviest button on the photo** - `admin-student-1280.png`: name (header y190, aside "Full name" y849), status (y246, y1163) and classes (header y279, "Classes now" y498, Enrolments y913) each appear two or three times; the aside opens with a second, 128 px avatar and a full-width filled ink "Edit Profile Picture" (y676-720) - the only filled button on the page, for the least important task; the main column ends at y~960 beside an aside that runs to y~1470. Why: the admin's eye goes to the photo button and to repeated facts instead of to what needs a decision; it is the main reason Profiles score 66. Fix: in `StudentOverviewTab.tsx` drop the aside's avatar and full-name/status facts (the header has them), render the picture upload as a quiet "Change photo" link-button beside the header avatar (outline or quiet variant, `ProfilePictureUpload` takes a `variant` or a compact mode), start both columns at the same rule, and move "Points and rankings" up into the main column's empty space so the columns end together. Files: `StudentOverviewTab.tsx`, `ProfilePictureUpload.tsx` (owner of that component).

5. **[Minor] Phone week opens at today but loses the hour labels** - `TimeGridView.tsx:229-237` sets `scrollLeft = todayIndex * 112`; the hour gutter is not sticky (`:276-288`), so it scrolls away and the grid has no time axis (`admin-schedule-375.png` y920-1290). Fix: make the gutter `sticky left-0 z-10 bg-hec-surface` (header row's first cell too) so the times stay while the days scroll. File: `TimeGridView.tsx`.

6. **[Minor] Schedule's session drawer still says "Canceled"** - `SessionDrawer.tsx:138` `{session.status}`. Fix: display "Cancelled" for the stored "Canceled", as `ClassCalendarEnhanced.tsx:149` does. (R1 minor 12.)

7. **[Minor] Enrol search still hides ticked children** - `ClassEnrollments.tsx:313-315, 455`. Fix as R1 minor 11: "N ticked are hidden by the search - Show them" beside the button.

8. **[Minor] Remove-slot still by index and closes before the write** - `RecurringSessionsManager.tsx:180-183, 553-575`. Fix as R1 minor 16.

9. **[Minor] Student profile lost its desktop bottom padding** - `StudentDetail.tsx:161` `className="pb-24 sm:pb-0"` overrides `Page`'s `pb-16` (`aurelia/Page.tsx:46`) at every width from 640 px, so the page ends flush at the bottom on desktop. Fix: `pb-24 sm:pb-16`. Teacher and family profiles have the same floating button and got no clearance; give them the same.

10. **[Minor] Assistants are deactivated with no confirmation** - `TeachingAssistantsList.tsx:100` runs `toggleActive.mutate` straight from the red "Deactivate" menu item. House rule: destructive actions behind a named confirmation. Fix: `ConfirmDestructiveDialog` "Deactivate {name}?" / "Keep {name} active" / "Deactivating...", target captured at open, `mutateAsync` (same write).

11. **[Minor] Active-only lists badge every row "Active"** - `admin-students-1280.png`, `admin-families-1280.png`, `admin-teachers-1280.png`. On a list that shows only active rows the column says nothing. Fix: show the Status column only when "Show inactive" / "Show archived" is on (or only mark the exceptions), keep the word in the phone row's trailing slot only when it differs from the list's filter.

12. **[Minor] Family page says the e-mail three times and promises billing settings it does not show** - `admin-family-1280.png` y279 (Email), y305 (Login, same address), y490 (Family information); description "Contact details and billing settings" (y405). Children table says "State" (`FamilyDetail.tsx:272`) where directories say "Status". Fix: show Login only when it differs from the contact e-mail, drop "billing settings" from the description, "Status".

13. **[Minor] "Add to family" candidates: capped list, unnamed move** - `FamilyMembersManager.tsx:20-35`: `.limit(20)` while the line says "N results" (at 20 it means "at least 20"); a candidate "Currently in: X family" is moved out of X by the same one-press "Add to family" (`:92-106`), with no confirmation unless a bill is reached. Fix: "Showing the first 20 - type a name to narrow" when 20 come back; for a child already in another family, label the button "Move to this family" and confirm "Move {child} from {X}?".

14. **[Minor] The phone's top bar and the last crumb will read "Detail" on real pages** - `src/lib/breadcrumbs.ts:125` turns any id into "Detail"; with the in-page crumb removed this is the only crumb, and on a phone it is the top-bar title (`admin-class-375.png` y28 shows "Cls A1" only because preview ids are not UUIDs). Needs the name in the shell (a route handle or a context the page sets). Owner of `breadcrumbs.ts` / the shell.

15. **[Minor] Past lessons never marked still say "Scheduled" on the class page** - `ClassCalendarEnhanced.tsx:152-153` returns "Scheduled" for past and future alike; the Schedule calls a started lesson without attendance "Needs attendance" (`GlobalCalendar.tsx` legend). Fix: for a past date with status Scheduled, the label "Needs attendance" with the warn tone, as the Schedule's status treatment does.

16. **[Minor] A locked create dialog ignores Escape and X silently** - `CreateDialog.tsx:163-165`. While a save or a reason dialog runs, pressing X does nothing and says nothing. Fix: disable the X with an `aria-disabled` and a visible "Saving..." in the dialog header, or a one-line status "Wait for the save to finish" in an `aria-live` region.

17. **[Minor] Focus after a dialog opened from a row's More menu probably lands on the page, not the row** - `RowMoreMenu.tsx:63` (`modal={false}`): the menu item that opened the confirm unmounts, so the dialog's focus return has nowhere to go. Could not run it; likely. Fix: keep a ref to the row's "More" trigger and pass `onCloseAutoFocus={(e) => { e.preventDefault(); trigger.focus(); }}` to the confirm, or restore focus in the list when `confirmDeactivate` goes back to null.

18. **[Minor] A reason dialog can lose its child's name after the search changes** - `StudentsList.tsx:462` (`subject={students?.find(...)}`): the rows are looked up again, so a reason dialog for a child no longer in the current rows shows no subject. Fix: keep the target captured at open (as `confirmDeactivate` does) and pass its name.

19. **[Minor] Teacher Overview is thin and repeats the month** - `admin-teacher-1280.png`: "November 2026" five times (select, four stat periods, section description) for six figures; half the page empty. Fix: one period line under the month select; drop each Stat's `period`; fold the two summary facts into the StatRow.

## 5. What is genuinely good and must not be lost

- `StaleRows` and the keyed summary (`studentsSummaryKey`): a count is shown only beside the search it answers, rows that belong to an older answer cannot be pressed, focused or read, and an empty older answer is a skeleton, not "No student matches". This is the right pattern for any list that keeps previous data.
- Row action from the row's own state, and only the running row says "Saving..." (students, assistants, families, family candidates).
- `CreateDialog`: outside click never closes, a typed form asks once with "Keep editing" focused, a save or a reason dialog locks it, and a partial create keeps the dialog open with a sentence saying what exists and "Do not create {name} again" (`StudentForm.tsx:181-202`, `FamilyForm.tsx:161-196`). The call sequence of every create is unchanged.
- The confirm dialogs name the row captured at open and keep failures inside the dialog.
- One key per classes reader, with prefix invalidation still reaching all of them, and "-" labelled "Not loaded" instead of a believable 0.
- "Figure unavailable" on the teacher Overview; the class page's dated count is a correct rule and its own read.
- The class calendar without its boxed card; worded status badges; month-grid buttons with full spoken names.
- Session guard dialogs untouched, as ruled.

## 6. What I could not judge

- Any dialog as rendered (create dialogs, discard question, confirms, menus, guard dialogs, add/edit lesson): code only.
- Motion: judged from code only (`StaleRows` opacity at `duration-hec-hover`, Page enter, Radix menu defaults); nothing seen.
- Dark mode: no dark screenshots.
- Whether the dirty check catches every picker: `onInputCapture` / `onChangeCapture` (`CreateDialog.tsx:198`) should see Radix Select and Checkbox, which dispatch native events on their hidden form inputs inside a `<form>`; a date chosen only from a popover calendar (no input event) might not mark the form typed. Not run.
- Teacher, family and schedule list/day views at 375; schedule month view at any width.
- `admin-student-tuition-1280.png` "Tuition by Class" shows 1.995.000 đ - 105.000 đ = 1.890.000 đ while the statement above says the total is 1.995.000 đ. `StudentTuitionTab.tsx:399-442` subtracts the sibling discount from `amount_vnd`; whether the preview fixture's `amount_vnd` is already net or the code double-subtracts against real calculate-tuition output I cannot tell without running it. It is not this review's package (FIN-TP); flag it to that owner.
- Whether two enrolment rows of one child can both cover today (which would make "children enrolled today" count a child twice): depends on how enrolment changes are dated in live data.

## 7. What it would take to reach the bar (90, no category under 4)

Directories (80):
- Visual 4->5: drop the redundant "Active" column on active-only lists (finding 11); on a phone put the "More" button in the row's trailing slot beside the name instead of under the fields.
- Information 4->5 / Functional 4->5: confirmation for assistant deactivation (10); the Classes header copy or count rule (1); candidates cap and move wording (13).
- Accessibility 4->5: focus back to the row's More button after its dialog (17); locked dialog says why (16).

Profiles (66):
- Visual and Information 3->4: finding 4 (one statement of each fact, photo control demoted, columns aligned); finding 12 on the family page; finding 19 on the teacher Overview; a top "needs a decision" line needs a read (backend).
- Animation 3->4: at least the shared `PageEnter` and a `Disclosure` for the long aside sections; nothing decorative.
- Responsive 3->4: a scroll cue or the active tab scrolled into view on `UnderlineTabs` at 375 (design-system owner), no second avatar on the phone.
- Consistency 3->4: one header-action weight on all three profiles (outline secondaries, at most one filled), "Status" everywhere.
- Performance 3->4: a server read for the linked login instead of `listUsers` (backend).
- Finding 9 (padding).

Class workspace (70):
- Information and Functional 3->4: findings 1 and 2, plus R1 minors 11, 16, 18 (findings 7, 8).
- Animation 3->4: the list/month switch and the drawer on the shared motion tokens; no replay.
- Performance 3->4: read the class's pay from a lighter source or only when the Settings/finance fact is opened (needs backend), fix the `useIsPhone` remount.

Schedule (66):
- Visual and Accessibility 3->4: finding 3 (no cut or clipped names), past-lesson contrast to at least 4.5:1 for text, open the grid scrolled to the first lesson of the day (the `deriveTimeWindow` start or the earliest event) instead of 08:00.
- Information 3->4: show what needs attendance first (the filter chip "Needs attendance" on by default when any exist, or a one-line count above the grid).
- Responsive 3->4: finding 5 (sticky hour gutter), labelled view switch at 375 (word under or beside each icon), legend items that do not split.
- Consistency 3->4: finding 6.
- Animation 3->4: event and drawer motion on the semantic tokens, judged again from code.

## Verified in code

**a. Wrong-row hazard while a newer search or filter loads - closed.** The only list in these packages that keeps previous data is the student directory (`StudentsList.tsx:98`, `placeholderData: keepPreviousData`; grep over `src/pages`, `src/components/admin`, `schedule`, `calendar` finds only it and `stars/useStarsData.ts`, which is not in scope). `stale = pending || isPlaceholderData` (`:245`), where `pending` is typed text not yet asked for (`Students.tsx:39`). While stale: rows wrapped in `StaleRows` (`people/StaleRows.tsx:25-40`: `inert` attribute set in an effect, plus `pointer-events-none select-none opacity-50` applied in the same render, so there is no frame where a click lands), every row action also `disabled={stale || saving}` (`StudentsList.tsx:298, 308`), caption "Students (updating)", FilterBar says "Searching..." and the no-DOB count is hidden (`Students.tsx:41-42, 76-78`), and a figure is shown only when its `forKey` equals the asked key. A failed newer read replaces the rows with `ErrorState` and reports no summary (`StudentsList.tsx:250, 257-266`). Dialogs opened before a change keep the target captured at open (`:94, :314`), so they act on the row they name, which is correct; the reason dialog's display name is looked up again (finding 18, display only). Families, teachers, assistants and classes search client-side over held rows (no placeholder). GlobalCalendar and the class calendar show a skeleton on a new range (no placeholder).

**b. Row action from the row; confirm names its row - yes.** Students: `student.is_active ? More > "Deactivate..." : "Reactivate"` (`StudentsList.tsx:290-319`), confirm title / body / keep label from `confirmDeactivate` captured at open (`:441-459`), `onConfirm` runs `deleteMutation.mutateAsync(confirmDeactivate.id)`. Families: "Mark inactive..." only when `family.is_active`, confirm "Mark {name} inactive?" from the captured target. Assistants: Activate / Deactivate from `ta.is_active` (no confirmation, as before: finding 10). Family children: "Remove from family..." opens the existing confirm with the captured `{id, full_name}`. Classes: menu opens the same Rename / Archive-or-delete dialogs with the row's `classId` / `classLabel` props.

**c. Writes unchanged since `a553c4d7` - yes, no write, guard, argument or order changed.** Method: every `insert / update / delete / upsert / rpc / functions.invoke / money.run / previewMoneyChange / runMany / mutate / mutateAsync / .from(` line in the in-scope files compared between `a553c4d7` and HEAD, plus argument-object keys inside every handler and `mutationFn` of ClassSettings, RecurringSessionsManager, ClassEnrollments, BulkSessionDelete and SessionActionsModal, plus a reading of every round-2 hunk. Differences found are only in how a write is triggered, never in what it sends: Deactivate (`previewMoneyChange('enrollment','end_all',{student_id})` then `money.run family_link/set_active`), family mark-inactive, reactivate, assistant toggle (`{id, isActive}`), family link (`family_link/set_family`) are called from a menu item or confirm with the same arguments; the confirms use `mutateAsync` where `mutate` was used, so a rejection now also reaches the dialog (the `onError` toast still fires as well). Create forms (student, family, teacher, assistant, class): same insert / function / enrolment sequence; only `onSuccess` (close) is withheld after a partial create, and `["students-list"]` / `["families-list"]` are invalidated instead. Session cancel / move / delete (GuardDialog, PayGuardDialog, SessionActionsModal, Add/EditSessionModal), bulk rebuild and bulk delete: no write line changed; Bulk* changed only their read key (`["classes","active-names"]`, same select). Class settings, recurring slots, enrolments: no payload key changed. `ClassAdminActions` in menu layout opens the same dialogs without the `guard` click wrapper, which only mattered inside a Link card.

**d. Create dialogs - typed work is safe; partial creates are explained.** An outside click never closes (`CreateDialog.tsx:187`). Escape and X go through `requestClose` (`:163-170, 188-191`): closed at once when nothing was typed, otherwise "Discard what you typed?" with "Keep editing" focused (`:213`). While `locked` nothing closes: every form locks while saving; StudentForm also while a reason dialog is open or about to open (`StudentForm.tsx:93-94`: `money.guard.request !== null || money.running`); FamilyForm while its acknowledgement plan is open (`FamilyForm.tsx:59`). Child created, enrolment refused: the dialog stays open with "{name} was created and enrolled in N classes, but not enrolled in every class ticked ({message}). Add the missing class from the class's Enrollments tab. Do not create {name} again." (`StudentForm.tsx:186-192`), the list refreshes and the form is marked clean. Enrolment waiting for a reason: a neutral note; if the reason dialog is then closed or the change goes for approval, the note turns warn and says "{N} enrolment(s) were not made here ... Enrol {name} from the class's Enrollments tab" (`:243-261`). Family created with enrolment errors: the same pattern from `data.partial` / `enrollment_errors` (`FamilyForm.tsx:161-196, 246-253`). The dirty check is event-based (see "could not judge").

**e. Classes cache keys - one shape each, prefix invalidation reaches all.** `["classes","tab"]` ClassesTab (`*` + `activeEnrollmentCount`, `ClassesTab.tsx:41`); `["classes","list"]` ClassesList (`*` + `teachers:default_teacher_id(full_name)`, `ClassesList.tsx:10`); `["classes","active-names"]` BulkRebuildSessions `:22` and BulkSessionDelete `:76`, both `select("id, name").eq("is_active", true).order("name")` - identical, so sharing is safe; `["classes","points-reset"]` (`PointsResetControl.tsx:46`), `["classes","cancel-overrides"]` (`CancelOverridesReview.tsx:124`), `["classes","bulk-download"]` (`TuitionBulkDownload.tsx:54`, archived included). No reader uses bare `["classes"]` any more (grep `queryKey: \["classes"`). Every `invalidateQueries({ queryKey: ["classes"] })` (`StudentForm.tsx:82, 152`, `ClassAdminActions.tsx:141`, `ClassFeeHistory.tsx:102`, `ClassSettings.tsx:192`, `ClassesTab.tsx:28, 116`, `Classes.tsx:72`) matches all seven by prefix (react-query default, not `exact`). Not reached by it (pre-existing, other keys): `["classes-active"]` (FamilyForm) and `["active-classes-filter"]` (students' class filter), so a new class appears there only after 60 s.

**f. "Enrolled today" - the rule is right and it is the caller's own read; it is not refreshed and not the page's only count.** `ClassDetail.tsx:82-95`: `nowBangkok()` day, `enrollments` for the class with `start_date <= today` and `end_date IS NULL OR end_date >= today` (started on or before today, not ended before today), `count: "exact", head: true`, through the signed-in browser client (RLS as the admin). A failed read omits the phrase rather than showing 0. It counts enrolment rows, not distinct children (see "could not judge"). It is not invalidated by enrolment changes on the next tab, and the calendar tab prints a different "enrolled now" by another rule (finding 1).

**g. Session guard dialogs - untouched.** `git diff --stat a553c4d7 HEAD -- src/components/admin/session-guard` lists only `CancelOverridesReview.tsx` (one cache-key line); `GuardDialog.tsx` (which exports `PayGuardDialog`) is unchanged, last touched by `cf90b49e` before the base. Not scored down.

**h. A failed read never shows as empty, 0 or "No teacher" - holds on the screens in scope, with two pre-existing exceptions outside the main path.** Students, families, teachers, assistants, classes (both), family candidates, profiles (loading / failed / not-found), class page, class calendar, enrolments, Schedule: `ErrorState` with Retry. Missing figures: "-" "Not loaded" (classes), "Figure unavailable" (teacher Overview, class staff pay). Exceptions (pre-existing, not in this round's diff): the class pickers in BulkRebuildSessions / BulkSessionDelete and the students' class filter read `data` only, so a failed read shows an empty picker; each should say "Classes could not be loaded - Retry" in the select.
