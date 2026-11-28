# R1-ADMIN-PEOPLE-CLASSES - independent review

Packages: ADM-PEOPLE (`aurelia/adm-people`, base 16c38248), ADM-PROFILES (`aurelia/adm-profiles`, base 16c38248), ADM-CLASSES (`aurelia/adm-classes`, base a5af2820), ADM-TEACHING class sub-screens (`aurelia/adm-teaching`, base b38d1a50). All four branches are merged into the reviewed HEAD. Screenshots: `scratchpad/aurelia/review/w/admin-*.png` (preview, made-up data, reduced motion forced). No database or network service was queried.

## 1. Verdicts

- Directories (students, teachers, families, classes) and their create dialogs: **64/100 - NEEDS REFINEMENT**
- Profiles (student, teacher, family): **62/100 - NEEDS REFINEMENT**
- Class workspace and its tabs: **61/100 - NEEDS REFINEMENT**
- School schedule and session dialogs: **62/100 - NEEDS REFINEMENT**

No write, guard call or call order was found changed (section "Verified in code", c). Two list behaviours changed in ways that can show the wrong rows or the wrong action (findings 1 and 2), and one pre-existing cache-key collision now prints a false "0" / "No teacher" (finding 3).

## 2. Scoring

### Directories

| Category | Weight | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | Same header and FilterBar on all four, but row actions differ per directory: bare bold text "Deactivate"/"Delete" sitting below the row's baseline (`admin-students-1280.png` right column, `admin-families-1280.png`), none on Teachers, outlined Rename + red-outlined Delete with icons four times on Classes (`admin-classes-1280.png`). |
| Information hierarchy and usability | 15 | 3 | Families header promises "which children belong to them" and the table has no children column; Classes tab description promises "its teacher's timetable slots" and the table has no teacher column. |
| Animation and interaction (from code) | 15 | 3 | Only `Page` enter and the existing carry; no replay risk found; motion judged from code, not seen. The 300 ms debounce keeps old rows with no busy sign (finding 1). |
| Functional completeness | 15 | 3 | Four states present (error screenshot is right), but stale rows answer a new search, row actions follow the new filter while showing old rows (finding 2), half-typed create forms close on a stray click/Escape. |
| Navigation and discoverability | 10 | 4 | Names are links (with carry), `?tab=` on Teachers with replace and default left clean. |
| Responsive | 8 | 4 | `admin-students-375.png`: table becomes rows, names wrap, no sideways scroll. |
| Accessibility | 7 | 3 | Captions, `aria-label` on row actions and `role="alert"` field errors are good; "Show inactive" switch off-state is nearly invisible (`admin-students-1280.png` x~750,y~469); ClassForm's "Still needed" line never clears as fields are filled. |
| Performance | 5 | 4 | Debounced search is one read per pause; the rest search client-side over held rows. |
| Design consistency | 5 | 2 | Header variants (Classes has eyebrow "CURRICULUM" + shell breadcrumb, others none), count meta on Students/Classes only, three action styles. |
| **Score** | | **64** | 12 + 9 + 9 + 9 + 8 + 6.4 + 4.2 + 4 + 2 |

### Profiles

| Category | Weight | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | Teacher header and facts read as a workspace (`admin-teacher-1280.png`); the student Overview is still a stack of tiles, two empty charts and a gold podium under the new header (`admin-student-1280.png` y 760-2000). |
| Information hierarchy and usability | 15 | 3 | Student page leads with "Classes now" and points; nothing on attendance, bills or what needs a decision. Family page lists "Add to family" as a filled primary on every candidate row (`admin-family-1280.png` y 1300-1560). |
| Animation and interaction (from code) | 15 | 3 | Nothing new animates; motion judged from code, not seen. |
| Functional completeness | 15 | 3 | Three distinct states on all three profiles (verified); but teacher Overview prints "NaN min" and "0" hours when the payroll response lacks a field (`admin-teacher-1280.png` y 572, 832; `TeacherProfileOverview.tsx:84,90,104-108`). |
| Navigation and discoverability | 10 | 4 | `useTabParam` is additive, replace, keeps other params, falls back. |
| Responsive | 8 | 3 | `admin-student-375.png`: tab strip cut mid-word ("Atter") with no scroll cue; the floating tools button covers "Change family" (y~1945). |
| Accessibility | 7 | 3 | Link dialogs labelled consistently; the leaderboard on an admin page labels the child "(you)" (`admin-student-375.png` y~1770). |
| Performance | 5 | 3 | Each profile still pulls `listUsers` (every account) to find one e-mail (acknowledged as backend). |
| Design consistency | 5 | 3 | Breadcrumb says "Enrolments" (`src/lib/breadcrumbs.ts:72`) where the tab strip says "Enrollments". |
| **Score** | | **62** | 12 + 9 + 9 + 9 + 8 + 4.8 + 4.2 + 3 + 3 |

### Class workspace

| Category | Weight | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | Header is clean, but the default Calendar tab is still the old boxed "Monthly Sessions" card with tinted session cards and a chip legend (`admin-class-1280.png` y 590-1055). |
| Information hierarchy and usability | 15 | 3 | Two breadcrumbs stacked (shell "Home > Classes > Cls A1", page "Classes > Starters Stars"); description "Manage class details, enrollments, and homework" is generic. |
| Animation and interaction (from code) | 15 | 3 | Nothing new; motion judged from code, not seen. |
| Functional completeness | 15 | 3 | ClassSettings blank-form hazard truly fixed; RecurringSessions remove now confirmed; but `?tab=` unknown values render a blank body and a child ticked then hidden by the new enrol search is still enrolled unseen. |
| Navigation and discoverability | 10 | 3 | Tab push drops other parameters; Settings hides "Past attendance" as a tab inside a tab, not in the URL. |
| Responsive | 8 | 4 | `admin-class-375.png`: actions and tabs fit; session cards wrap. |
| Accessibility | 7 | 3 | Bound labels and 44 px rows throughout the sub-screens; three different destructive dialog behaviours. |
| Performance | 5 | 3 | `useIsPhone` swaps Tr/RowItem, remounting rows (and any open money dialog) when the viewport crosses 640 px. |
| Design consistency | 5 | 2 | "Canceled" on the class page vs "Cancelled" on the Schedule legend; destructive buttons styled three ways. |
| **Score** | | **61** | 12 + 9 + 9 + 9 + 6 + 6.4 + 4.2 + 3 + 2 |

### School schedule and session dialogs

| Category | Weight | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | `admin-schedule-1280.png`: tidy header and legend, but week events truncate class and teacher names ("Starters Stars (...", "Thầy Phạm Văn ...") and past events are washed out. |
| Information hierarchy and usability | 15 | 3 | Description "View and manage class schedules" says nothing; the legend sits below a 1,000 px grid, out of sight when reading the top. |
| Animation and interaction (from code) | 15 | 3 | No motion added; motion judged from code, not seen. |
| Functional completeness | 15 | 3 | Failed read is now an error, not an empty week (good); session dialog recipe applied to Bulk cancel and the menu but not to GuardDialog, which inverts it. |
| Navigation and discoverability | 10 | 4 | Filters and view switch kept; error state keeps the calendar mounted so URL filters survive. |
| Responsive | 8 | 3 | No 375 screenshot of the schedule; judged from code only (stacked dialog footers, one-column rebuild form). |
| Accessibility | 7 | 3 | Names truncated in event chips; faint text on past events; legend uses rail + icon + word (good). |
| Performance | 5 | 4 | No new reads. |
| Design consistency | 5 | 2 | Bulk cancel: safe outline + red fill + "Cancelling..."; single cancel (GuardDialog): safe FILLED ink + destructive outline + "Working...". |
| **Score** | | **62** | 12 + 9 + 9 + 9 + 8 + 4.8 + 4.2 + 4 + 2 |

## 3. Findings (most severe first)

1. **[Major] Student search shows the previous answer as the answer to a new search, with no sign** - `src/components/admin/StudentsList.tsx` (adm-people) `placeholderData: keepPreviousData` (query at ~line 75) and `src/pages/Students.tsx` (summary/`resultCount`). While a new key loads (and for 300 ms before it is even asked) the table, the "N results" line and the header count all describe the OLD search; `isFetching` is read but only passed to Retry. An admin who types a name and glances sees a list that does not match what they typed. Fix: while `isFetching && isPlaceholderData` (or `searchInput !== searchQuery`), set `aria-busy` on the list, dim the rows (`opacity-60`), replace "N results" with "Searching..." (FilterBar `resultCount={undefined}` plus a status line), and drop the header count until the new rows arrive. Files: `StudentsList.tsx`, `Students.tsx`, `StudentsPageFilters.tsx`.

2. **[Major] Toggling "Show inactive" shows the old rows with the new row action** - `StudentsList.tsx` `rowAction` picks Reactivate/Deactivate from the `showInactive` PROP while `keepPreviousData` still renders the other set. For the duration of the read, active children carry "Reactivate" and inactive children carry "Deactivate" (which runs `previewMoneyChange('enrollment','end_all')` then `set_active false` on a child already inactive). Same for the table caption. Fix: derive the action from each row (`student.is_active ? Deactivate : Reactivate`), or do not keep previous data when `showInactive` changes (put `showInactive` outside `keepPreviousData`, e.g. `placeholderData: (prev, prevQuery) => prevQuery?.queryKey[4] === showInactive ? prev : undefined`). Also `reactivateMutation.isPending` turns EVERY row's button into "Saving..."; key it to the row id. File: `StudentsList.tsx`.

3. **[Major] Two class screens share the `["classes"]` cache with different shapes, and now print a false "0" / "No teacher"** - `src/components/admin/tabs/ClassesTab.tsx` (rows with `activeEnrollmentCount`, no teacher) and `src/components/admin/ClassesList.tsx` (rows with `teachers(full_name)`, no count) both use `queryKey: ["classes"]`; `staleTime` is 60 s (`src/App.tsx:117`). Opening one within a minute of the other renders the cached shape: ClassesTab's Students column shows `cls.students ?? 0` = "0" for every class (`people/ClassesDirectory.tsx` TdNum), and ClassesList's Teacher column says "No teacher" for every class. Before, the old card printed "undefined students" - visibly broken; now it is a believable lie. Fix: give each its own key (`["classes", "directory-tab"]`, `["classes", "with-teacher"]`; `invalidateQueries(["classes"])` still matches both by prefix), and in `ClassesDirectory` render an unknown count/teacher as "-" with `aria-label="Not loaded"`, never 0 / "No teacher". Files: `ClassesTab.tsx`, `ClassesList.tsx`, `people/ClassesDirectory.tsx`.

4. **[Major] The single-lesson guard dialog inverts the destructive recipe the bulk dialog now follows** - `src/components/admin/session-guard/GuardDialog.tsx:297-331` (not restyled, owner: session-guard) uses a filled ink "Keep" button and an outline destructive button with "Working..."; `src/components/admin/BulkSessionDelete.tsx` (adm-classes) now uses outline "Keep all lessons" and a red fill "Cancel N lessons" with "Cancelling...". The same admin cancelling one lesson and then a week of lessons meets opposite button weights for the same act. DESIGN_SYSTEM s.14 says the safe button is the secondary and the destructive one the only red fill. Fix (session lead, one writer): in GuardDialog and PayGuardDialog, `keepRef` button `variant="outline"`, the go button `variant="destructive"` for cancel/delete ops, label "Cancelling..." / "Deleting..." from `COPY`, footer `flex-col-reverse` with keep first in markup; keep the initial focus on keepRef.

5. **[Major] Create dialogs lose a half-typed form, and can orphan an enrolment, on a stray click or Escape** - `src/components/admin/people/CreateDialog.tsx` passes no `onInteractOutside` / `onEscapeKeyDown`; Radix unmounts the content on close. The family form (several children with enrolments) and the class form are long. Worse, `StudentForm` keeps the dialog open while a reason dialog (`MoneyInputDialog`) is pending for an enrolment in a taught month ("give the reason to finish"); closing the outer dialog unmounts the guard, so the child exists and the enrolment is silently never made. Fix: in `CreateDialog`, take a `dirty`/`busy` flag from the form (or check `form.querySelector` values) and `preventDefault` outside-click/Escape when dirty; when the X is pressed on a dirty form ask "Discard this new student?" with "Keep editing" / "Discard"; never allow close while `isSubmitting` or a guard dialog is open. Files: `CreateDialog.tsx`, `StudentForm.tsx`, `FamilyForm.tsx`, `ClassForm.tsx`, `TeacherForm.tsx`.

6. **[Major] Teacher profile shows "NaN min" and "0 hours" for figures it did not receive** - `admin-teacher-1280.png` (Scheduled hours 0, Held hours 0 beside 20 / 14 sessions; "Average session duration NaN min"); `src/components/admin/teacher/TeacherProfileOverview.tsx:84,90,104-108`. The preview fixture omits the hours fields, but the code is what turns "absent" into 0 and NaN; AGENTS.md: "A missing field shows 'figure unavailable', never a browser price". Fix: `typeof x === "number" && Number.isFinite(x) ? x.toFixed(1) : "Figure unavailable"` for each figure, and compute the average only when both operands are finite. File: `TeacherProfileOverview.tsx`.

7. **[Major] Directory row actions are three different things** - `admin-students-1280.png` / `admin-families-1280.png`: a quiet text button that sits ~10 px below the name baseline (cell is vertically centred while name cell is top-aligned) and has no visible affordance; `admin-classes-1280.png`: outline Rename + red-outlined Delete with icons on every row (four red controls on one screen); Teachers: none. Families "Delete" actually marks inactive (dialog says so) - the verb is wrong. Fix: one pattern for all four: `RowActions` top-aligned (`align-top` on the actions `Td`), `variant="outline" size="sm"` for the safe action and `destructive-quiet` (text red, no border) for the destructive one, words "Deactivate"/"Mark inactive"/"Rename"/"Delete class"; rename the families action and its dialog to "Mark {name} inactive?" / "Keep the family" / "Mark inactive". Files: `StudentsList.tsx`, `FamiliesList.tsx`, `people/ClassesDirectory.tsx` (pass a compact variant to `ClassAdminActions`).

8. **[Major] Old destructive dialogs on the new directory screens break s.14** - `StudentsList.tsx` Deactivate (`AlertDialogTitle` "Deactivate Student", "Cancel" / "Deactivate", default ink action, closes before the server answers, failure only as a toast; the deactivation also ends open enrolments, which the dialog does not say), `FamiliesList.tsx` "Delete Family" (same). Fix: use the `ConfirmDestructiveDialog` already used for "Remove from family" (`FamilyDetail.tsx` ~343): title "Deactivate {name}?", body "Their open enrolments end today; they can be reactivated later.", "Keep {name} active" / "Deactivate", busy "Deactivating...", failure in the dialog. Files: `StudentsList.tsx`, `FamiliesList.tsx`.

9. **[Major] Class page shows two breadcrumbs and an unknown `?tab=` renders nothing** - `admin-class-1280.png` y 30 and y 155; `src/pages/ClassDetail.tsx:51` `searchParams.get("tab") || "calendar"` (an unknown value matches no `UnderlineTabsContent`, body blank) and `:81` `navigate(...?tab=${value})` drops every other parameter and pushes a history entry per tab. Fix: validate against `TAB_ITEMS` with fallback "calendar" (reuse `useTabParam` from `profile/profileKit.tsx`, which also keeps other params and uses replace); drop the in-page `breadcrumb` prop (the shell already has one) or teach `breadcrumbs.ts` the class name so the shell crumb is "Classes > Starters Stars" not "Cls A1"/"Detail". Files: `ClassDetail.tsx`, `src/lib/breadcrumbs.ts`.

10. **[Major] Schedule and class calendar truncate names** - `admin-schedule-1280.png` week grid: "Starters Stars (...", "Movers Sparks ...", "Thầy Phạm Văn ..."; `src/components/calendar/TimeGridView.tsx:120,135,149`, `MonthView.tsx:150`, `AgendaView.tsx:192` use `truncate`. House rule: names are never truncated (DESIGN_SYSTEM s.13). Fix (owner of `components/calendar/**`): `whitespace-normal break-words [hyphens:none]` with `line-clamp` removed; let the event grow or show the full name in the event's accessible name and a hover/focus card; at minimum never cut the teacher's name.

11. **[Minor] Enrol search can hide children who are still ticked** - `src/components/admin/class/ClassEnrollments.tsx` `visibleStudents` filters the list but `selected` keeps hidden ticks; the button says "Enrol 2 children" while only one is visible. Fix: show "N ticked are hidden by the search" with "Show them" beside the button (LevelDefenseTab already does this). File: `ClassEnrollments.tsx`.

12. **[Minor] "Canceled" vs "Cancelled"** - `admin-class-1280.png` (card badge and chip legend "Canceled"), `SessionDrawer.tsx` status badge prints the stored `Canceled`; Schedule legend says "Cancelled" (commit f37fb22f made the calendar read "Cancelled" to a person). Fix: map the stored value to "Cancelled" for display in `ClassCalendarEnhanced.tsx` and `SessionDrawer.tsx` (stored value unchanged).

13. **[Minor] Leaderboard on the admin's student profile calls the child "(you)"** - `admin-student-375.png` y~1770. The shared leaderboard component marks the profile's student as the viewer. Fix: pass a `viewer="staff"` (or omit the self id) from `StudentDetail.tsx`'s class rankings mount.

14. **[Minor] Floating tools button covers "Change family" on the phone** - `admin-student-375.png` y~1945. Fix: give `main` bottom padding at least the FAB height + 16 px on profile pages (or move the FAB above the safe area of the last control).

15. **[Minor] ClassForm's "Still needed" line is never cleared while fixing** - `src/components/admin/ClassForm.tsx` `formError` set on submit, cleared only on the next submit. Fix: recompute on change of name / teacher / slots, or clear in each setter.

16. **[Minor] Remove-slot confirmation removes by index and closes before the write answers** - `RecurringSessionsManager.tsx` ~553-575: `handleDeleteSession(removeIndex)` after a refetch could hit a different slot; the dialog closes at once and failure arrives as a toast. Fix: store the slot (day/start/end) and find its index at confirm time; keep the dialog open with "Removing..." until `updateTemplateMutation` settles and show `error.message` inside it.

17. **[Minor] "Check status" runs `schedule-sessions`, which can create lessons; the new Retry re-runs it** - `ScheduleStatusCard.tsx` (adm-teaching) ErrorState `onRetry={refetch}`. The description now says so (good), but a "check" button and a "Try again" that write are surprising. Fix: label the button "Run the schedule check" and Retry "Run it again"; confirm the sentence against the function, as the builder asked.

18. **[Minor] Rows remount across 640 px** - `class/useIsPhone.ts` swaps `Tr` and `RowItem`; a money reason dialog rendered inside `EnrollmentRow` is unmounted on rotation/resize mid-dialog. Fix: render `MoneyInputDialog` once at the list level keyed by enrollment id, not inside the row.

19. **[Minor] Shared row focus ring class is malformed** - `src/components/aurelia/DataTable.tsx:229` `outline-offset-[-2px]focus-visible:after:outline-hec-ring` (missing space), so the ring colour class never applies on every `RowItem` link used by these phone lists. Fix: insert the space (design-system owner).

## 4. Genuinely good, keep it

- ClassSettings no longer renders an empty form on a failed read (`ErrorState` "Nothing is shown to edit, so nothing can be overwritten by mistake"); RecurringSessionsManager, ClassEnrollments, PastAttendanceEditor, ClassCalendarEnhanced and GlobalCalendar now say "this is not an empty ... : it did not arrive". This is exactly the truth rule.
- Profiles separate loading / failed / not-found with PGRST116, on all three, and the class page does the same.
- Write paths untouched across ~70 files, with the builders' own line-by-line method; my hunk reading agrees.
- `useTabParam` (replace, fallback, keeps params) is the right contract; reuse it on ClassDetail.
- Family "Remove from family" dialog states the money consequence in sentences, with verb labels and a busy label.
- Students error state (`admin-students-error-1280.png`) and the 375 row list are well made; names wrap rather than cut in all directory tables.
- Schedule legend under the calendar: rail + icon + word + note.

## 5. Could not judge

- Motion: judged from code only (Page enter, no new animation); nothing seen.
- Dark mode: no dark screenshots supplied.
- Schedule, teacher, family and class-tab sub-screens at 375 px except `admin-class-375.png` and `admin-student-375.png`.
- The create dialogs, guard dialogs, Remove-slot and enrol flows were not rendered; judged from code.
- Whether `schedule-sessions` really creates lessons on the status check (builder's reading; no network allowed).
- Empty charts on the student Overview (`admin-student-1280.png`, 15 points but blank "Points Over Time"/"Points by Type"): likely the fixture's dates or the chart component under reduced motion; not this package's code, not blamed.
- "Stu Han", "Tch Ha", "Fam 1", "Cls A1" in the shell breadcrumb are the preview ids prettified by `breadcrumbs.ts` (real UUIDs read "Detail"); the page itself is right.

## Verified in code

**a. Directory queries unchanged - yes, with one behaviour change.** Students: the `queryFn` (table `students`, joins, `enrollments.classes.is_active = true`, `enrollments.end_date IS NULL`, `is_active` by `showInactive`, class filter, client-side search and sort) is byte-identical (diff touches only the `useQuery` destructure and adds `placeholderData`); the "no date of birth" filter moved to the page but filters the same held rows. Teachers (`teachers`, `is_active = !showArchived`, `order full_name`, archived count), assistants, families and both class lists: `queryFn` bodies unchanged; new searches are client-side over held rows. Stale rows: **yes, they can be shown as the answer to a new search without any sign** (finding 1), and the inactive toggle shows old rows with new actions (finding 2). The `["classes"]` key collision is pre-existing but now yields a plausible "0"/"No teacher" (finding 3).

**b. Create forms in dialogs - fields, validation, submit handlers identical: yes** (StudentForm, TeacherForm, TeachingAssistantForm, FamilyForm, ClassForm: only the card wrapper became `FormShell`, an inline error state was added beside the existing toast, and "Creating..." became "Saving..."). Errors beside fields AND still toasted: yes (name / email; ClassForm one summary line; TeacherForm pay-rate error is toast only). Success only after the server: yes, `onSuccess` (which closes the dialog) runs after the insert / function / enrolments; StudentForm defers it until reason dialogs are answered. **A half-typed form can be lost by a stray outside click or Escape: yes** (`CreateDialog` has no guard), and closing during a pending reason dialog orphans the enrolment (finding 5). Teacher temp password still only in a toast (`TOAST_REMOVE_DELAY` 1,000,000 ms, so it persists), as before.

**c. Writes byte-identical - yes, no write, guard call, argument or order changed.** Read hunk by hunk: SessionDrawer (imports, removed colour maps, one `isLoading` destructure, render; `SessionActionsModal` mounted with the same props and `onSuccess`), ScheduleStatusCard (query adds `isError`/`isFetching`; `schedule-sessions` invoke body `{ month }` and `enabled: false` unchanged; the new Retry calls the same `refetch`), StaffWorkGallery (`decide.mutate({shareId, approve})` lines identical, only classes added), AdminJournalViewEnhanced (two reads gain `setXState` calls next to the existing toast; `handleSave`, editor props unchanged). Also checked: StudentsList `deleteMutation`/`reactivateMutation`/`setActive`/money-guard unchanged; FamilyDetail remove path unchanged (only the opener moved); ClassEnrollments `handleSave` (`set_start_date`) and `handleBulkEnroll` (`runMany enroll`) unchanged; ClassSettings `handleSave` 100-201 unchanged; RecurringSessionsManager mutation and three handlers unchanged (Remove now behind a confirmation, edit fields still save on every change); ClassFeeHistory logic 40-170 unchanged; BulkSessionDelete only footer variants/labels; SessionActionsModal/SessionGeneratorConfirm only labels, variants, `autoFocus`. Guards run where they ran. Differences: none in calls; behavioural differences are only the added Remove-slot and bulk Level Defence confirmations.

**d. Destructive dialogs vs s.14 - partly.** Meets it: BulkSessionDelete (verb labels, red fill only, "Cancelling...", safe outline), SessionActionsModal entries (destructive-quiet, safe "Keep status" focused), SessionGeneratorConfirm, Remove-from-family. Misses it: GuardDialog/PayGuardDialog (safe filled ink, destructive outline, "Working..."), RecurringSessions remove (closes immediately, failure as toast), Students Deactivate and Families Delete ("Cancel", non-question title, default ink action, no in-dialog failure), ClassHomework delete kept its words. Result: four visibly different destructive patterns in one area; the GuardDialog one is inverted relative to the bulk one (finding 4).

**e. Tabs in the URL - mostly.** StudentDetail and TeacherProfile (`useTabParam`): additive, unknown falls back, other params kept, `replace`. Teachers page: same, default deletes the param, `replace`. ClassDetail: **unknown value does not fall back** (blank body), other params dropped, `push` per tab (unchanged from before, not fixed) (finding 9).

**f. Loading / failed / not-found distinct - yes on StudentDetail, TeacherProfile, FamilyDetail and ClassDetail** (`.single()` + PGRST116 -> not found; other errors -> ErrorState + Retry; skeleton while loading; react-query `retry: 1` delays not-found by one retry). ClassSettings fix verified: with `classError || !classData` the form is not rendered at all. Same hazard elsewhere: RecurringSessionsManager now gates on the class read (good); teacher Overview still turns absent fields into 0 / NaN (finding 6); ClassesDirectory turns an absent count into 0 (finding 3); `SessionDrawer` queries still swallow errors (builder reported). No other blank-form-over-real-data case found in these files.

**g. Deleted files - confirmed unreferenced.** `tabs/StudentsTab.tsx`, `tabs/TeachersTab.tsx` (adm-people): only a comment at `src/App.tsx:94`. `class/ClassCalendar.tsx`, `class/EditSessionModal.tsx` (adm-classes): no importer in `src/`, `scripts/`, `preview/`; `scripts/design-rollout-inventory.mjs:24` and `money-write-paths.test.mjs:88-89` name the surviving `admin/EditSessionModal.tsx`. (adm-teaching also deleted `AdminJournalView.tsx`: no reference.) `class/SessionDetailDrawer.tsx` is now an orphan kept only because `money-write-paths.test.mjs:103` names it.

**h. Names / phone rows / keyboard - mostly.** Directory tables and RowItems wrap names (`break-words`, `[hyphens:none]`); session drawer title wraps. **Calendar event chips truncate names** (finding 10). Tables become `RowList` below `sm` on all four directories and the class sub-screens. Row links are real `<Link>`s; actions are buttons with accessible names naming the person (`Deactivate {name}`, `Remove {slot}`); the RowItem stretched link has a malformed focus-ring class (finding 19).
