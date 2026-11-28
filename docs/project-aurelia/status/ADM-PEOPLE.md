Where I am / next step: The five directories (Students, Teachers + Assistants, Families, Classes tab, Classes page) and the five create forms are written and committed on aurelia/adm-people; nothing has been run. Next: the lead type-checks and looks at each page at 375 / 768 / 1280 px.

# ADM-PEOPLE status (written, not run)

## Screens, tabs and dialogs

| Screen | What was wrong | What I changed | 4 states | Phone form | Left |
|---|---|---|---|---|---|
| `/students` (`pages/Students.tsx`, `StudentsList`, `StudentsPageFilters`) | Create form under the list; bare "Loading..." text; a failed read showed an empty card; emoji icons; search refetched on every key | `Page` + `PageHeader` (count line when unfiltered, one "New student"), `FilterBar` with live "N results" + Reset, sort / class / show-inactive / no-date-of-birth beside it, `Table` + `RowList`, name = link (carry kept), `StatusBadge`; New student in a dialog | yes / yes (none, filtered with Clear filters, inactive-none) / yes (ErrorState + Retry) / yes | yes | Deactivate / Reactivate keep their old dialogs and money guard untouched |
| New student dialog (`StudentForm embedded`) | Card below list | Same component, same fields, validation, submit, money guard; inline name error beside the toast; button says "Saving..." while pending | n/a | yes | Typed input is lost on close, as it was when leaving the page (no new unsaved-changes system) |
| `/teachers` (`pages/Teachers.tsx`, `TeachersList`) | Form above the list; tabs not in URL; plain list | `Page` + `PageHeader`; `UnderlineTabs` with `?tab=` (teachers is the default and leaves the URL clean); New teacher / New assistant by tab; `TeachersList`: search over loaded rows, "Show archived (N)", table / row list, name = link | yes / yes / yes / yes | yes | The four other tabs' bodies (Schedule transfer, Admins, Points, Leaderboard) are unchanged |
| New teacher dialog (`TeacherForm embedded`) | as above | as above; inline name and email errors | n/a | yes | The temporary password still arrives in the success toast, which outlives the dialog |
| Teaching assistants (`TeachingAssistantsList`, `TeachingAssistantForm`) | "Loading..." text; whole-row click; icon-only toggle | Table / row list; name opens the same profile drawer as a real button; Activate / Deactivate is a worded button (same write, same no-confirm as before); search | yes / yes / yes / yes | yes | `ta/*` drawers untouched |
| `/families` (`pages/Families.tsx`, `FamiliesList`, `FamilyForm`) | Form above the list; no error state | `Page` + `PageHeader`; table / row list; name = link; Delete (still "mark inactive" via the money guard) keeps its confirm; search; New family dialog; inline family-name error | yes / yes / yes / yes | yes | The students-inside-the-form cards are still cards inside the form |
| Classes tab (`tabs/ClassesTab.tsx`) | `PageHero`, form above, a failed read read as "No active classes" | `Page` + `PageHeader` (count, New class), `ClassesDirectory` (table / row list; class name links to `/admin/classes/:id`; students, schedule slots, rate with `Money`; `ClassAdminActions` unchanged), New class dialog | yes / yes / yes / yes | yes | Same query, same realtime channel |
| Classes page (`pages/Classes.tsx`, `ClassesList`) | Cards, form above | Same directory (with a Teacher column), forbidden state uses `EmptyState`, Enrollment management in a `Section` | yes / yes / yes / yes | yes | `EnrollmentManager` itself is not restyled |
| New class dialog (`ClassForm embedded`) | Card | as above; a single "Still needed: ..." line when name, teacher or sessions are missing | n/a | yes | |
| `EnrollmentManager`, `ManualPointAdjustment`, `TeacherScheduleTransfer`, `ta/*` | Large old-style components with their own state | NOT touched (time; no instruction named a defect in them) | no | no | Next pass if the lead wants them |

New shared files in my folder: `src/components/admin/people/CreateDialog.tsx` (the dialog frame), `FormShell.tsx` (card around a form, or nothing when `embedded`), `ClassesDirectory.tsx`.

## Defect fixes
- a. Student search: `pages/Students.tsx` holds `searchInput` (what is typed) and `searchQuery`; the second follows the first after 300 ms (`SEARCH_PAUSE_MS`). Before: the query key held the typed text and the whole table was read on every key. After: one read per pause; `StudentsList` also keeps the previous rows on screen while the next read runs (`placeholderData: keepPreviousData`), so the list does not flash. The query and its client-side filtering are the same.
- b. Failed read: `StudentsList.tsx` reads `isError` and shows `ErrorState` with Retry. Before: the card showed "All Students (0)" with an empty body.

## Not a rule change, but note
- Teachers, assistants, families and classes gained a client-side search over the rows already loaded (no query changed, default rows identical). The student list's rows, `is_active` rule and month-roster rule are unchanged.
- Classes now link to `/admin/classes/:id` from the name on both class screens.

## Strings added (English / Vietnamese draft)
All screens in this package are English-only today and the strings are staff-facing; no `src/lib/copy/` file was appended. Drafts if wanted: "New student" / "Học sinh mới", "New teacher" / "Giáo viên mới", "New family" / "Gia đình mới", "New class" / "Lớp mới", "Saving..." / "Đang lưu...", "Clear filters" / "Xóa bộ lọc", "Try again" / "Thử lại".

## Needs the lead
- `/classes` is still routed to `pages/Classes.tsx` (the inventory says retire it); I kept it working. Menu "Enrolments" points there.
- `EnrollmentRequestsManager` (another package) is not mounted on Students; nothing here blocks that.
- Preview fixtures: a Supabase fake that returns an error for `students` shows the failed state; an empty `students` list shows the none state.
- Check by eye: `/students` and `/teachers?tab=assistants`, `/families`, `/admin?tab=classes` at 375 px (row list, 44 px targets, badges not crowding the name), then open each "New ..." dialog on a short screen (it scrolls inside itself) and open a Select inside it.

## Needs backend
- None.

## Files deleted
- `src/components/admin/tabs/StudentsTab.tsx`, `src/components/admin/tabs/TeachersTab.tsx`. Grep of `src/`, `scripts/`, `preview/` for `StudentsTab|TeachersTab|tabs/Students|tabs/Teachers` found only a comment in `src/App.tsx:94` and the two files themselves (no import anywhere).

# Round 2 (branch aurelia/adm-people-classes-r2, base 2c24c2d7; written, not run)

Where I am / next step: rulings 1-6 and the directory craft pass are committed; the lead type-checks and looks at /students, /teachers, /families and /admin?tab=classes at 375 and 1280.

## Rulings
- 1 Stale rows (`StudentsList.tsx`, `Students.tsx`, `StudentsPageFilters.tsx`, new `people/StaleRows.tsx`). `keepPreviousData` is kept, made airtight: `stale = isPlaceholderData || pending` (pending = typed text not yet asked for). While stale the rows sit in `StaleRows`: `aria-busy`, `inert` (set on the element), pointer events off, dimmed; every row action is also `disabled`. The list reports `{shown, noDob, stale, forKey}`; the page shows a count only when `forKey` equals the search and filters asked now and nothing is stale, else the FilterBar line reads "Searching..." (the header count was removed). An empty previous answer shows a skeleton, not "No student matches". A failed newer read reports no summary. No other list in these packages uses `keepPreviousData` (Grep).
- 2 Row action from the row (`StudentsList.tsx`): `student.is_active ? More > Deactivate... : Reactivate`, never the switch. `savingId` comes from the running mutation's `variables`: only that row says "Saving..." and is disabled. Same on the assistants list (`toggleActive.variables.id`) and families (`deleteMutation.variables`). The "Show inactive" switch is now a plain checkbox like its neighbour (its off state was nearly invisible).
- 3 Cache keys: `["classes","tab"]` (ClassesTab), `["classes","list"]` (ClassesList), `["classes","active-names"]` (BulkRebuildSessions and BulkSessionDelete: the same select). Prefix invalidations that still refresh them: `ClassAdminActions.tsx:140`, `ClassFeeHistory.tsx:102`, `ClassSettings.tsx:192`, `StudentForm.tsx:63,126`, `ClassesTab.tsx:28,124`, `Classes.tsx:72`. `ClassesDirectory` prints an unknown count / teacher as "-" with `aria-label="Not loaded"`, never 0 / "No teacher".
- 4 Create dialogs (`people/CreateDialog.tsx`): an outside click never closes; Escape / X closes at once when nothing was typed, else asks "Discard what you typed?" ("Keep editing" focused / "Discard"); `useCreateDialogLock` makes it unclosable while a save runs (all five forms) or a reason dialog is open or about to open (StudentForm: `money.guard.request`, `money.running`; FamilyForm: `ackPlan`). A partial create keeps the dialog open with a sentence of what was made and what was not (StudentForm: refused enrolments, or reasons not given; FamilyForm: `data.partial` with `enrollment_errors`), refreshes the list, and marks the form clean. The call sequence of every create is unchanged; only `onSuccess` (close) is withheld in those cases.
- 5 One row recipe: name = link; at most one visible secondary action (Reactivate / Activate, outline); the rest in `people/RowMoreMenu.tsx` ("More actions for {name}"). Families: "Mark inactive..." (what the write does), offered only on an active family. Classes: More > "Rename..." / "Archive or delete..." (`ClassAdminActions layout="menu"`); the dialog title says "Archive {name}?" or "Delete {name}?" by what it will do. Teachers: name only (no actions existed). Shared classes in `people/directoryStyles.ts`; the actions cell is top-aligned with less padding so labels sit on the name's line.
- 6 `ConfirmDestructiveDialog` for Deactivate ("Deactivate {name}?": enrolments end today, sibling discount, a reason first if a signed-off bill is reached, records kept; "Keep {name} active" / "Deactivate" / "Deactivating...") and for families ("Mark {name} inactive?"). `onConfirm` returns `mutateAsync`, so a failure stays in the dialog. The target is captured when the dialog opens.

## Craft
- Headers identical on the four directories: title, description, one primary; no eyebrow, no count meta (the FilterBar line is the count). Families' description no longer promises children; Classes' no longer promises teachers.
- Family form: child cards became fieldsets (no card inside the dialog), remove buttons named. ClassForm "Still needed" follows the fields (review minor 15). Teacher pay-rate error beside the field.

## Needs the lead
- Other `["classes"]` readers with other shapes: `PointsResetControl.tsx:46` (active id,name), `TuitionBulkDownload.tsx:54` (ALL classes, inactive included), `session-guard/CancelOverridesReview.tsx:124`. Give each its own key (TuitionBulkDownload first: it is the one whose rows differ in which classes).
- `DataTable.tsx:229` missing space before `focus-visible:after:outline-hec-ring` (review minor 19).
- Concurrency note: Reactivate on two rows within one preview's latency shares one money guard; the dialog always names the request it confirms, so no wrong row, but the first preview is dropped.

# Round 3 (ADM-PC-R3, branch aurelia/adm-pc-r3, base d6a3f30e; written, not run)

Where I am / next step: committed; the lead renders /students, /students?inactive (Show inactive), /admin?tab=classes, /families, /teachers (staff and archived) and the assistants tab at 375 and 1280.

| Finding | State | Where |
|---|---|---|
| Check (b) / finding 10 assistants deactivate with no confirm | done: "Deactivate..." in the More menu opens `ConfirmDestructiveDialog` "Deactivate {name}?" / "Keep {name} active" / "Deactivating...", target captured at open, `toggleActive.mutateAsync({id, isActive})` (the same write as before) | `TeachingAssistantsList.tsx` |
| Finding 11 "Active" on every row | done: students list shows the Status column only with "Show inactive" (phone: "Inactive" only on an inactive row); teachers only on the archived list; families mark only an inactive family ("Inactive" under the name); assistants keep their column (that list mixes both states) | `StudentsList.tsx`, `TeachersList.tsx`, `FamiliesList.tsx` |
| M1c classes count label | done: "Open enrolments" | `people/ClassesDirectory.tsx`, `tabs/ClassesTab.tsx` |
| Finding 16 locked create dialog silent | done: a close pressed while locked is answered in the header's live line ("This form is saving, or waiting for a reason. It can be closed when that has finished.") | `people/CreateDialog.tsx` |
| Finding 17 focus after a More-menu dialog | done: `RowMoreMenu` takes `rowId` (`data-row-more`), `focusRowMore(id)` puts focus back on the visible row button two frames after the dialog closes; used by students, families, assistants | `people/RowMoreMenu.tsx` and the three lists |
| Finding 18 reason dialog loses the child's name | done: the list keeps every name it has been given (a ref, display only) and the reason dialog reads its subject from that | `StudentsList.tsx` |
| Check (h) students' class filter | done: failed read is said under the picker, with Try again | `StudentsPageFilters.tsx` |
| Phone: lone "..." under the fields | not done: `RowItem` places actions; moving them to the trailing slot changes the shared primitive (foundation) | - |
| Filters push the first child down at 375 | not done (no named change) | - |

## Reads changed
None in this package (the students' class filter query is the same; only its `isError` / `refetch` are now read).

## Writes
`git diff d6a3f30e -- src` read: assistants' toggle now runs from the confirm with `mutateAsync` and the same `{id, isActive}`; students and families unchanged. No table, argument or order changed.

## Needs the lead
- Fixtures: assistants list with one active assistant (open More > Deactivate..., then Keep: focus must land on that row's More button); students list with Show inactive on and off; families list with one inactive family; teachers with Show archived; a create dialog held locked (StudentForm with `money.guard.request` set) and Escape pressed.
- The phone row's actions placement (review "what it would take": More beside the name) is `aurelia/DataTable.tsx` `RowItem` (foundation).
