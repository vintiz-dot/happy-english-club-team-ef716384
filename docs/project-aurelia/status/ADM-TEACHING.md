Where I am / next step: Round 3 (aurelia/adm-sys-r3, base d6a3f30e) committed, see "Round 3" at the end; written, not run. Next: the lead type-checks and renders the states listed under Round 3 > Needs the lead. Earlier: round 2 committed on `aurelia/adm-teaching-r2` (base `59204c4f`), written, not run. Next: the lead type-checks and renders Level Defence at 1280 / 1440 / 1024 / 375, the Manage dialog with a draft, and Automation > Schedule. Round 2 is at the end of this file.

# ADM-TEACHING: assignments overview, journal, exam reports, Level Defence, student work, class sub-screens

Nothing here was type-checked, built or rendered (shared PC rule). Every import path and primitive prop was read in its file.

## 1. Screens, tabs and dialogs

| Screen / dialog | Was wrong | Changed | Four states | Phone | Left |
|---|---|---|---|---|---|
| `AssignmentsOverview.tsx` (`/admin?tab=assignments`) | A failed read rendered a blank tab (`if (!data) return null`); four icon tabs; no oversight view | `Page` + `PageHeader`; "Classes with homework" table from `data.byClass` (class links to `/admin/classes/:id?tab=homework`, teacher, homework set, handed in "x of y", waiting to be graded, oldest waiting with days) sorted most waiting first, `FilterBar` with live "N classes"; the four old views kept under "Details" in `UnderlineTabs` (Overall / By class / By teacher / By student, still React state, no new URL contract) | yes (`SkeletonRows`) / yes (none, filtered) / yes (`ErrorState` + Retry) / yes | yes (`RowList`) | The four views in `assignments/*` are not mine and keep their own cards and charts |
| `AdminJournalViewEnhanced.tsx` (`?tab=journal`) | Bare selects; a failed student/class read was a toast and an empty select | `Page` reading width + `PageHeader`; `UnderlineTabs` (state kept); per tab a `FilterBar` (search narrows the choices, the chosen child or class always stays in the list, live "N children / classes") with the select labelled above; skeleton, `ErrorState` + Retry for the two reads, "Choose a child / class" empty state; the editor also in `Page` | yes / yes / yes (two reads) / yes | yes | Entries (`JournalList`, `JournalViewer`) are in `components/journal/**`, not mine: dated articles and full author names need that folder (see 5) |
| `tabs/ExamReportsTab.tsx` | no frame | `Page` workspace around the manager and an `sr-only` h1 | the manager's own | the manager's own | The manager draws its own visible h2 "Exam Reports"; a visible `PageHeader` here would repeat it |
| `tabs/LevelDefenseTab.tsx` (admin and `scope="teacher"`) | Card-in-page, bare "Loading..."/raw error text, no phone form, 36 px controls, bulk actions ran at once with no confirmation | `Page` wide + `PageHeader`; `FilterBar` (name, class, defence state, live count, reset); `Table` with: child (full name wraps, classes under), level to defend select, latest standardized result (+ "N results recorded"), growth chart level "(approved)", defence state `StatusBadge` + word, defence switch with "Open / Closed" word, Manage; `RowList` on a phone; selection panel states "N children selected" (and how many are hidden by filters and not changed), labelled fields, "Clear selection"; bulk Open / Close now asks first: "Let N children defend their level?" with what is set, what the child can then do and that a level reaches the chart, child and family only when a teacher approves a draft; Manage dialog carries a line that estimates and drafts are the assistant's and staff-only until a teacher approves | yes / yes (none by scope, filtered) / yes / yes | yes | The draft and estimate labels, and the approve button's wording, live in `components/cefr/CefrDefensePanel` / `CefrDraftsCard` (not mine); see 5 |
| `pages/AdminStudentWork.tsx` + `gallery/StaffWorkGallery.tsx` | Frame by hand, spinner, raw error line, 160 px image box with `line-clamp-1` titles, icon-only filters | `Page` wide + `PageHeader`; `FilterBar` (search, group-by buttons, status, share requests, live "N pieces of work", reset); `Surface` cards with a fixed 4:3 image box, titles and names wrap; `SkeletonCard`s, `ErrorState` + Retry (shows the real message), "none" and "filtered" empty states. Teacher mode keeps every prop, group default and wording | yes / yes / yes / yes | yes | The teacher page `TeacherStudentWorks.tsx` is TCH-MATERIALS' and gets the same gallery |
| `class/ClassEnrollments.tsx` | Two cards, icon-only buttons, no loading or error state, a failed read looked like "No enrollments yet" | "Enrolled now" table (child link, enrolled since, "Change start date", "Modify enrolment"; the date edit has a labelled field and "Save the date" / "Keep the date") / `RowList` on a phone; "Enrol children" with the date, a search over the children who can be enrolled, 44 px rows, "Enrol N children" | yes / yes / yes (both reads) / yes | yes | Guard sentences are `MoneyInputDialog`'s, untouched |
| `class/ClassHomework.tsx` | Cards in cards, icon buttons, no states | "Post / Edit homework" section with labels, 44 px fields, verb buttons ("Publish homework", "Update homework", "Keep it as posted"); "Posted homework" as articles with hairlines, Edit and Delete as worded buttons naming the homework; the delete dialog names the homework in its title, its own sentence kept verbatim | yes / yes / yes / yes | yes | none |
| `class/ClassSettings.tsx` | A failed class read left an EMPTY form that Save would write over the class; two identical save buttons; emoji heading | Failed read: `ErrorState` + Retry instead of the form; skeleton while loading; `UnderlineTabs` (Settings / Past attendance); `Section`s (Class settings, Class information, Classroom economy, Public visibility, Save) with bound labels; ONE save button, with the sentence of what saving does (writes every setting, recalculates this month's tuition per child and payroll per teacher: from the handler) | yes / n/a / yes / yes | yes | none |
| `class/RecurringSessionsManager.tsx` | Cards in cards, delete had no confirmation, a failed read looked like "No recurring sessions configured" | "When changes start" (date, why, the code's own sentences), "Scheduled changes", "Weekly slots" table with day, time, length, teacher / `RowList`, edit fields labelled; Remove now asks: "Remove the Monday 17:00 to 18:30 slot?" with the effective date and the code's own sentence ("Applies straight away..." / "keeps its current pattern until..."); "Add a recurring session", "Schedule history"; `ErrorState` for the class read and an alert line when the history read fails | yes / yes / yes / yes | yes | Each edit field still saves on every change, as before (see 3) |
| `class/ClassFeeHistory.tsx` | Chips and cards in cards, small text | `Section` (h3) with the code's own explanation; fee table (from, until, fee per lesson tabular, "In force now" / "Not in force yet" with icon + word, note, "Remove this fee") / `RowList`; "Set a new fee" with labels above fields; message in a status panel; skeleton, `ErrorState` + Retry on a failed read | yes / yes / yes / yes | yes | Guard dialog, `CLASS_FEE_COPY` sentences unchanged |
| `class/SessionDrawer.tsx` | Icon rows, status chips by colour class, header buttons | Title = class name when the session carries it (else "Lesson details"), the date under it, facts as a `dl` (time, teacher, status `StatusBadge`, the student's own attendance), grouped actions after the facts ("Edit the lesson", "More actions" - cancel and delete stay inside `SessionActionsModal`'s guards), homework as a list with a skeleton | yes (homework) / n/a / n/a (its queries swallow errors; see 6) / yes | yes | none |
| `ScheduleStatusCard.tsx` (mounted on Automation) | A failed check showed nothing; counts in big raw figures | `Section`, `StatRow` (Created, Normalized, Conflicts, Attention needed), warn panel kept as words, teacher hours as table / `RowList` inside the existing collapsible, `ErrorState` + Retry, "Not checked yet" empty state; a line that running the check can create missing lessons (the report has a "Created" count) | yes / yes / yes / yes | yes | none |

New file: `src/components/admin/class/useIsPhone.ts` (a `matchMedia` flag for rows that hold state or dialogs and so must render once, not once per breakpoint).

## 2. Defect fixes

- `ClassSettings.tsx` ~203: a failed or slow read of the class rendered a blank form, and Save wrote blank values over the class (name kept, but teacher, length, description, visibility and economy fields reset). Now a skeleton, then an error with Retry; the form exists only with data.
- `AssignmentsOverview.tsx`: `if (!data) return null` rendered a blank tab on a failed read; now `ErrorState` + Retry.
- `LevelDefenseTab.tsx`: a failed read showed the raw message as a lone line; bulk Open/Close ran on one tap; now `ErrorState` and a confirmation naming the number of children.
- `StaffWorkGallery.tsx`: a failed read was one red line under the filters; now `ErrorState` + Retry. Titles were cut by `line-clamp-1`; now they wrap.
- `RecurringSessionsManager.tsx`: a failed class read read as "No recurring sessions configured" (and invited adding a slot to a timetable that was not loaded); now an error. Removing a slot had no confirmation.
- `ClassEnrollments.tsx`: a failed read read as "No enrollments yet".
- Read-shaping only, named by the brief: `LevelDefenseTab` counts the standardized results per child (`standardizedCount`) from the rows it already read.

## 3. Writes untouched

I changed no write, no guard call and no order of calls. Method: for every edited file I listed the final lines containing a write or guard call and read `git diff b38d1a50 -U0 --ignore-space-at-eol -- <file>` hunk by hunk; no hunk contains or alters a call line. Journal view: no write in the file. `git diff b38d1a50 -- <file>` shows no change inside these lines (new numbering):

| File | Write / guard lines in the final file | Changed ranges that never include them |
|---|---|---|
| `admin/tabs/LevelDefenseTab.tsx` | 73 `cefr-defense` invoke (`invokeDefense` unchanged), 140 `is_teacher_of_class` rpc (read), 182-183 `rowMutation`, 199 the bulk loop's `invokeDefense` (the whole `bulk` function 187-209 unchanged) | imports, 66-68, 83-92 (status map), 119-122, 151, 157-161, then render only from 211. The row select and switch call the same `rowMutation.mutate(...)` (228, 245); the two bulk buttons now open a confirmation whose confirm calls `bulk(open)` (476) |
| `admin/class/ClassEnrollments.tsx` | 76 and 459 `MoneyInputDialog`, 86 `money.run` set_start_date (`handleSave` unchanged), 281 `money.runMany` enrol (`handleBulkEnroll` unchanged) | 3-13 imports, 47-61 (link classes), 104-186 (row render), 186-246 (query destructures only), 312 onward (render) |
| `admin/class/ClassHomework.tsx` | 55 homeworks insert, 101 `files.upload`, 107 homework_files insert, 167 update, 192-195 delete mutation, 389 delete trigger | 4-28 (imports, one query destructure), 211 onward (render; the delete dialog's description and buttons keep their words) |
| `admin/class/ClassSettings.tsx` | 107 name check, 131 update, 140 audit_log insert, 165 calculate-tuition, 184 calculate-payroll (all of `handleSave` 100-201 unchanged) | 3-17 imports, 41 query destructure, 203 onward (render) |
| `admin/class/RecurringSessionsManager.tsx` | 103-150 `updateTemplateMutation` (upsert 116, update 137), 176/182/188 the three handlers (`handleAddSession`, `handleDeleteSession`, `handleSaveEdit`) | 3-9 imports, 56 and 82 (query destructures), 191 onward (render). The edit fields still call `handleSaveEdit` on every change (242, 267, 281) and Remove calls `handleDeleteSession` (569) after its new confirmation |
| `admin/class/ClassFeeHistory.tsx` | 128 preview, 139 confirm, 146 refresh, 157 `guard.open`, 321 `MoneyGuardDialog` (all logic 40-170 unchanged) | 26-42 imports, 187-210 helpers and `useIsPhone`, 211 onward (render) |
| `admin/class/SessionDrawer.tsx` | 209 `SessionActionsModal` (cancel/delete live inside it) | 1-14 imports, a removed colour map, 115 onward (render); queries and `downloadFile` unchanged except one added `isLoading` destructure |
| `admin/ScheduleStatusCard.tsx` | 61 `schedule-sessions` invoke | the query now also reads `isError` and `isFetching`; render only |
| `gallery/StaffWorkGallery.tsx` | 47 rpc read, 54-55 `decide_work_share`, 228/233 the Approve and Decline / Take down buttons | the query reads `refetch`/`isFetching`; render only |
| `admin/AdminJournalViewEnhanced.tsx` | reads only (students, classes) | the two reads set a `loading / ready / failed` state next to their toast; `handleSave` unchanged |

Two things kept on purpose: (1) `RecurringSessionsManager` edit mode still writes a new schedule version on every change of a field, as before; it is a quirk of the old code, not mine to change. (2) `ClassFeeHistory`'s Remove has no extra confirmation: the money guard's dialog already opens for every removal.

## 4. Strings added

Staff-facing, English only (the admin portal has no Vietnamese line today); no `src/lib/copy/` entry. Main ones: "Classes with homework", "Oldest waiting", "Choose a child / class to read their / its journal", "Let N children defend their level?", "Close the defence for N children?", "Not yet", "Open for N children", "Clear selection", "Latest standardized result", "Growth chart (approved)", "Estimates and level drafts below were made by the assistant and are for staff only. Nothing reaches the child or the family until a teacher approves a draft.", "Remove the {day time} slot?", "Keep the slot", "Remove the slot", "Remove this fee", "In force now", "Not in force yet", "Enrol N children", "Change start date", "Modify enrolment", "Save the date", "Keep the date", "Publish homework", "Keep it as posted", "Save settings", "Schedule status", "Not checked yet", "Lesson details", "More actions", "Edit the lesson".

## 5. Needs the lead

- `src/components/journal/**` (not in my list): entries as dated articles with the author's full name need `JournalList` / `JournalViewer` restyled. The admin view is framed and filtered, the entries still render as before.
- `src/components/cefr/CefrDefensePanel.tsx` and `CefrDraftsCard.tsx` (not mine): the AI estimate labels ("Draft by the assistant, not approved") and an approve button worded with what becomes visible to the child and family must be applied there. I added the one-sentence label above them in the Manage dialog, from AGENTS.md's Defend My Level rules.
- `src/components/exam-reports/ExamReportsManager.tsx` (teacher-materials package): its own h2 stays the visible heading; when that package lets the manager drop its header, `ExamReportsTab` can use a `PageHeader` (the sr-only h1 then goes).
- `src/hooks/useAssignmentAnalytics.ts`: it ignores the `error` of every one of its five reads (a failed `homeworks` read returns an empty list, no throw), so the new `ErrorState` shows only when the whole query throws. Needs the hook to throw when `homeworksRes.error` is set.
- `src/components/admin/assignments/*` still use cards, 11 px chart ticks and a fixed 80 px axis; they are the grading package's, mounted unchanged under "Details".
- `AdminJournalView.tsx` is deleted (below). `SessionDetailDrawer.tsx` is untouched (a money-write-paths test names it).
- The ScheduleStatusCard sentence "Running the check can create lessons that are missing" is my reading of the `Created` field of the `schedule-sessions` response; please confirm against the function.

## 6. Needs backend

- A count of standardized results is shown as "N results recorded", derived from the rows the tab already reads; no new field needed.
- `SessionDrawer`'s two queries return `[]`/null on error, so a failed read of the child's attendance or the class homework cannot be shown as failed without changing the query's error handling.
- The assignments table's "oldest waiting" is the oldest `submitted_at` among submissions still `submitted` in the loaded homework (all classes, as the hook reads them); a figure by class and teacher together would need the hook.

## 7. Files deleted

- `src/components/admin/AdminJournalView.tsx`: Grep of `src/`, `scripts/`, `preview/` for `AdminJournalView` outside `AdminJournalViewEnhanced` found only the file's own definition (`export function AdminJournalView`, line 29); `pages/Admin.tsx` imports only the Enhanced one.

---

# Round 2 (review R1-ADMIN-SYSTEM-OPS, interface 4: 55/100)

Branch `aurelia/adm-teaching-r2`, base `59204c4f`. Written, not run (no tsc, vite or tests on this machine).

## R2.1 Level Defence: what each label means (ruling 1, finding 7)

New file `src/components/cefr/levelDefenseLabels.tsx`: `ApprovedBadge` (success), `CaseBadge` (brass when the case reaches the claim, neutral when not, Scale icon), `AssistantBadge` (neutral, dashed outline, Sparkles icon, never green or red), `LevelKindsKey` (the three, explained once), `dayLabel` ("20 Oct 2026").

| Field | Meaning | Label now | Tone |
|---|---|---|---|
| `cefr_assessments` latest row (table "Growth chart (approved)") | a level a teacher approved or entered; the child and family see it | "A2 approved" + date | success (the only one) |
| `cefr_level_claims.status` = defended / not_defended (table, panel header) | written by cefr-defense from the combined case after a test; no teacher decided | "Case: defended" / "Case: not defended" (table); "Case outcome: defended" / "... not defended yet" (panel) | brass / neutral (were success / danger) |
| `case_summary.defended` + `combined_level` (`DefenseCaseSummary`) | the system's weighted-median calculation | "Case outcome: defended · B1" + "It is not an approved level: a teacher decides." | brass / neutral (were leaf / warn) |
| `cefr_level_claims.status` = supported / partially_supported / not_supported | the AI evidence audit's verdict | "Assistant: supports / partly / against" (table); "Assistant's audit: ..." (panel) | dashed neutral (were success / warn / danger) |
| `claim.evidence.recommended_level`, confidence | the AI audit's level | "Assistant's draft: B1", "% confidence (the assistant's own)"; box dashed, for/against boxes neutral (were leaf / warn tints) | dashed neutral |
| `cefr_defense_tests.result.defended` / `level_estimate` | the AI grader's result for the test alone | "Assistant's grading: reaches B1" / "Assistant's estimate: A2" (were green "Defended" / red "Estimate") | dashed neutral |
| `cefr_assessment_drafts.level`, confidence | an AI draft waiting for a teacher | "Assistant's draft: B1"; row outlined dashed; select marks it "(assistant's draft)" (was "(AI)") | dashed neutral |
| `claim.claimed_level` (panel header, brass serif) | the level staff set to defend | now captioned "Level to defend (not approved)" | brass (a level, not an approval) |
| test_assigned / unverified / none / open / test | process steps | "Defence test assigned", "Not weighed yet", "No level yet", "Open to defend" (was brass, now neutral), "Taking the test", "Level set" | neutral |

## R2.2 Approve asks first (ruling 2)

`CefrDraftsCard.tsx`: "Approve B1…" opens an AlertDialog. Title "Approve Level B1 for <full name>?"; body "<full name> and their family will see Level B1 on their pages. The growth chart will show it, dated <draft's date>." (approve_cefr_draft inserts the point with the DRAFT's `assessed_at`, not today, so "from today" would be false), plus "The assistant drafted X; Y is recorded as your choice." when the teacher changed the level, and that deleting the chart point later returns the draft (the `cefr_published_point_removed` trigger). Buttons "Not yet" (Radix focuses Cancel first) / "Approve B1 for <given name>" (`givenName`), "Approving…" while pending; a failure stays in the dialog (`role="alert"`, "It was not approved: ... Nothing was shared."). The `approve` mutation, its rpc and arguments are unchanged; only `approve.mutate(d)` moved from the row button to the dialog's confirm (with a per-call `onSuccess` that closes it). No bulk approve exists. Discard is unchanged (one click; nothing is published).

## R2.3 Level Defence table (ruling 3, finding 4)

Columns: checkbox, Child (min 12rem, name wraps with `NAME`, classes under it), Level to defend (select w-28), Test results (a figure, "latest A2" under it), Growth chart (approved), Defence (switch + Open/Closed, state badge under it, one line each), Manage (nowrap). Cells px-3.

Arithmetic, sidebar open (224 px) and shell + Page gutters (128 px): content is 672 px at 1024, 928 at 1280, 1,088 at 1440. The table needs about 910 px (60 + 216 + 136 + 84 + 138 + 181 + 111). It cannot fit at 1024, so the table shows from `xl` and `RowList` serves everything below (the ruling said `lg`; at `lg` the arithmetic fails). At 1280 the child column gets about 190 px (two lines for the longest name in the capture), at 1440 about 350.

RowList: the state badge moved from `trailing` (it squeezed the name to ~80 px at 375) into a "Defence" field with the switch, allowed to wrap there. Dates are "20 Oct 2026", never split ISO. The off switch has a visible track (`border-hec-ink-soft`, `bg-hec-line`). `LevelKindsKey` above the table and in the Manage dialog.

## R2.4 Schedule card (ruling 4, finding 5, minor 18)

Read `supabase/functions/schedule-sessions/index.ts`: no read-only or dry-run mode; with no `mode` it runs "future-only": for lessons dated today or later and not hand-added it CREATES missing timetable lessons (lines 525-589), CHANGES the teacher of Scheduled lessons (602-623) and DELETES Scheduled lessons no longer on the timetable (671-700); then calls calculate-payroll (248). So there is no "Check" step. The button is "Sync lessons…", behind `ConfirmDestructiveDialog` ("Sync this month's lessons with the timetable?", the three effects, what is never touched, the payroll recalculation, "How many lessons change is known only when it has run"), "Not now" / "Sync the lessons" / "Syncing…". The invoke is byte-identical.
Defect found: the function returns `created` as a NUMBER; the card read `report.created?.length`, so "Created" always showed 0. `countOf` reads a number or a list. Added "Teacher changed" and "Lessons removed" from the same response, a warning when `refresh.payroll` is not "ok", and an honest error ("It may have changed some lessons before it stopped"). Heading is a sans h3 inside the Automation group (minor 18). AutomationTab.tsx untouched.

## R2.5 Minors and self-review

- Minor 16 (assignments): waiting and oldest waiting both count `status === "submitted"`; ties sort by longest wait; one sentence answers first ("N hand-ins are waiting to be graded in M classes. The longest wait is in X: D days."); a line says what the page cannot know (the hook turns a refused read into an empty list, so a missing class or a 0 may be a failed read). "Details" renamed "Rates, grades and turnaround".
- Minor 17 (gallery): `StatusBadge` with worded statuses (an unknown value is shown capitalised, not guessed), share states worded ("Shared with the class", "Share requested" warn, "Not shared"), house dates, the source in the meta line, Approve / Decline / Take down name the work for screen readers, legacy `Badge` gone.
- Minor 18: R2.4.
- Journal: selects bound with `aria-labelledby`, 44 px, "Write an entry about this child / for this class / a private entry". Entries are already dated articles in `JournalList` (not mine); no author name is read there (Needs the lead).
- Class settings: the fee (`ClassFeeHistory`, saved on its own through the money guard) sat inside the form above fields that wait for Save; it is now its own part with "A fee is saved on its own... Save settings does not change it", and the Save sentence says "except the fee" (handleSave writes no fee: its comment at lines 113-114). The "Save" Section heading became a plain footer.
- Enrolments, homework, recurring sessions, fee history, session drawer: re-read for 375 px (no fixed widths over 14rem, no truncation, phone forms present); no change this round.

## Writes

`git diff 59204c4f -- src` adds or removes no write line except `approve.mutate(d)` moving into the confirmation (CefrDraftsCard) and `handleSave`'s button line re-indented in the new footer (ClassSettings). Per file: LevelDefenseTab (rowMutation, bulk, invokeDefense unchanged), CefrDefensePanel (set_level, mine_evidence, generate_test, set_defense unchanged), CefrDraftsCard (approve / discard mutation bodies unchanged), ScheduleStatusCard (invoke unchanged), StaffWorkGallery (decide_work_share unchanged), AdminJournalViewEnhanced and AssignmentsOverview (reads only), ClassSettings (handleSave unchanged).

## Needs the lead (round 2)

- `src/components/journal/JournalList.tsx` / `JournalViewer.tsx`: the author's full name on each entry (needs a read of the author; the list reads `journals.*` only).
- `src/hooks/useAssignmentAnalytics.ts`: throw when any of its five reads has an `error`; the overview then shows its ErrorState instead of a short list.
- `AutomationTab.tsx`: the "Schedule generation" description says "Creates a month's lessons... Safe to run again"; the card it holds also re-teachers and deletes scheduled lessons. Suggest "Creates, re-teachers and removes upcoming lessons to match each class's weekly timetable."
- Strings: staff-facing English only; no `src/lib/copy/` entry.

## Round 3 (ADM-SYS-R3, branch `aurelia/adm-sys-r3` from `d6a3f30e`; written, not run)

Against `docs/project-aurelia/reviews/R2-ADMIN-SYSTEM-OPS.md`, interface 4 (assignments overview, journal, Level Defence, gallery), plus the generator it shares with Automation (M3 / M4, see `OPS.md` Round 3).

| Finding | State | Where |
|---|---|---|
| M2 a failed read of claims, approved levels or running tests read as "No level yet" / "None yet" / not running | done | `LevelDefenseTab.tsx`: the enrolment read still fails the whole list; each other read is judged on its own (`ReadGaps`). A failed column says "Could not be loaded" (danger text, with what it is for a screen reader), and an ErrorState above the list names the parts that did not arrive, says that is not "none", and has Try again (`refetch`). "No level yet", "None yet", "None recorded" and "None" are said only when the read succeeded and found nothing. Standardised results: only the missing-table answer (`PGRST205` / `42P01`, before migration 20261128200000) reads "Not set up yet"; any other error is a failure |
| M2 what stays usable | done | Claims failed: no level Select, no switch (setting a level could overwrite a claim that exists), no bulk open / close (the note it keeps comes from the claim), the state filter disabled. Running tests failed: no switch, no bulk, the level Select stays (it does not depend on the tests). Manage stays usable in every case: it needs only the child and class from the enrolment read; the panel reads its own state and now fails visibly (`CefrDefensePanel.tsx`: ErrorState with Try again, and none of its controls, when `get_state` fails) |
| m3 Select too narrow, bare "0", no reason by a disabled switch, faint off track | done | `w-32 whitespace-nowrap`; the table column is "Standardised results" with "None", "1 result" / "N results" and "latest A2"; a disabled switch has its reason under it ("Set a level first" / "A test is under way", `aria-describedby`) and keeps a full-strength dashed track (`disabled:opacity-100`) |
| m3 one spelling | done | "standardised" in every visible string of Level Defence, `CefrDefensePanel`, `DefensePortfolio`, `StandardizedTestsCard` (code names and table names unchanged) |
| m4 discard is one click; approve failure said twice | done | `CefrDraftsCard.tsx`: Discard opens a `ConfirmDestructiveDialog` ("Discard the assistant's B1 draft for {name}?", "Keep the draft" focused, failure kept in the dialog); the approve and discard failure toasts are removed (each runs only from its dialog, which says the failure). The drafts read failure is an ErrorState with Try again |
| m5 assignments caption contradicts the hook | done | `AssignmentsOverview.tsx`: "If that read fails, the page says so. Rows you are not allowed to see are left out without an error, so open the class to be sure." |
| m7 eyebrows | done | Level defence "Learning" (admin) / "Class notes & reports" (teacher page, its menu group); Journal "Learning" |
| Captures of the Manage dialog, approve dialog, gallery, overview | not done | Needs the lead |

### Writes (read from `git diff d6a3f30e -- src`, 22 files; one note for the whole branch)

- No line that calls `.insert(`, `.update(`, `.upsert(`, `.delete(`, `.rpc(` or `functions.invoke` was added or removed, and no request body changed. The only diff lines touching a call: two `rowMutation.mutate(...)` lines in `LevelDefenseTab.tsx` re-indented with the same arguments; `discard.mutate(d)` moved from the row button into a `ConfirmDestructiveDialog` (`discard.mutateAsync(confirmDiscard)`, same rpc `discard_cefr_draft`, same argument) in `CefrDraftsCard.tsx`.
- Where a call is triggered changed in four places, all toward fewer writes: (1) Data > Import: a DRY run of a file that cannot be read is no longer sent (the same refusal as a real run); a sent run's body is unchanged (`{ ...data, dryRun }`). (2) Level Defence: while the claims or the running-tests read has failed, the row level Select, the defence switch and the bulk buttons are not offered; while `get_state` has failed, the Manage panel shows an ErrorState instead of its controls. (3) The month sync (`SessionGenerator.tsx`) asks through `ConfirmDestructiveDialog` instead of `SessionGeneratorConfirm`; it still calls `handleGenerate("future-only")`, which sends `{ month, mode }` to `schedule-sessions` unchanged. (4) Automation > Schedule no longer mounts `SessionGenerator`; the Schedule page still does.
- Reads: no query added, removed or re-filtered. Level Defence's five reads are the same; their errors are now kept instead of read as empty. `CefrDefensePanel` and `CefrDraftsCard` read `error` / `refetch` from the queries they already had. `AttendanceRepairTool` keeps the same read and adds a retrying flag.
- Outside `src`: `preview/visual-ux/EnrollmentRequestsPage.tsx` re-exports the real page (lead's ruling M5).

### Owner decisions
- "standardised" (British, like "enrolment" and "defence") is now the one spelling on these screens; the database and code keep `standardized`.

### Needs the lead (fixtures to see each new state)
- Level Defence (`/admin?tab=level-defense`), with enrolments as today and:
  - `cefr_level_claims` select failing `{ "code": "42501", "message": "permission denied for table cefr_level_claims" }` -> ErrorState naming "the level each child defends", "Could not be loaded" in the level and defence columns, bulk buttons disabled with their sentence (select a child to see it), state filter disabled, Manage still opens;
  - `cefr_defense_tests` failing `{ "code": "57014", "message": "canceling statement due to statement timeout" }` -> level Select present, switch "Could not be loaded";
  - `cefr_assessments` failing the same way -> "Could not be loaded" under Growth chart (approved);
  - `student_standardized_tests` answering `{ "code": "PGRST205", "message": "Could not find the table 'public.student_standardized_tests' in the schema cache" }` -> "Not set up yet", no error panel; with `{ "code": "42501", "message": "permission denied" }` instead -> "Could not be loaded" and the error panel;
  - a child with a claim `{ "claimed_level": "A2", "status": "unverified", "defense_open": false }` and a test row `{ "status": "assigned" }` -> switch disabled with "A test is under way"; a child with no claim -> "Set a level first".
- `cefr-defense` `get_state` answering 500 `{ "error": "boom" }` -> Manage dialog shows the panel's ErrorState and no controls.
- A draft in `cefr_assessment_drafts` `{ "status": "draft", "level": "B1", "source": "level_defense_evidence", "students": { "full_name": "An Nguyen Test" } }`, and `discard_cefr_draft` failing `{ "message": "not allowed" }` -> the discard confirm stays open with the failure; approve failing -> one failure, in the dialog, no toast.
- Captures at 375 / 1024 / 1280 of the list with each gap, the Manage dialog with a case, an audit and a draft, the approve and discard dialogs, the gallery and the overview.
