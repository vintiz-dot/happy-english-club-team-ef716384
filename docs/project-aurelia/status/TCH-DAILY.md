Where I am / next step: round 2 written, not run (see "Round 2" at the end). Next: the lead type-checks, renders ?screen=teacher, teacher-attendance-page, teacher-drawer (each with &state=error|empty) and answers "Needs the lead" (round 2).

# TCH-DAILY: The Teacher's Day

Branch `aurelia/tch-daily`, base `5cf480a9`.

## 1. Screens

| Screen / part | What was wrong | What I changed | Loading | Empty | Failed | Ready | Phone | Left |
|---|---|---|---|---|---|---|---|---|
| Teacher home `/teacher/dashboard` (`pages/TeacherDashboard.tsx`) | Today card, then a profile hero with a money dash, 5 stat tiles (2 VND dashes), My classes, agenda with "Mark All" that marked nothing, 4 Quick actions repeating the sidebar, then a calendar. Tiles read 0 while loading and on failure; "No sessions today" on a failed read. Class list and the grading count re-derived from session rows (grading: every session ever, 1000-row cap) | `Page` + `PageHeader` (date eyebrow, serif greeting with the name, lesson count, Edit profile). `Split` from lg: NOW/NEXT + the day `Timeline` / "Needs you" aside. My classes as compact rows. Earnings lower down. Schedule / class boards last as `UnderlineTabs` (a board mounts only when its tab is open) | yes (skeletons per region) | yes (no lessons, no classes, nothing to grade, all marked) | yes (lessons, classes, grading count, video queue each say so; retry where a refetch exists) | yes | yes (Split stacks main-first, actions full width) | see 5 |
| NOW / NEXT (`day/NowNext.tsx`) | The card offered "Mark attendance" before the register opens; held lessons had no card | Picks: in progress > finished but unmarked (latest) > next > last held (`day/lessonState.ts pickFocus`). One filled action: "Mark attendance" only when `registerWindow` is open, otherwise disabled "Register opens at HH:mm" with the sentence; a marked lesson's primary is "Open lesson report" | n/a (page) | yes (no lessons / all cancelled / end of day, with "See the schedule") | n/a (page) | yes | yes | - |
| The day (`day/DayTimeline.tsx`, `day/LessonActions.tsx`) | Agenda rows were `div onClick` to the class page; status as a grey badge; "Mark All" | aurelia `Timeline`: time, class (never cut), state as icon + word (Cancelled / Register marked / In progress / Upcoming / Register not marked), Register + Open lesson report; cancelled: no action and a sentence. "Mark All" renamed **Open attendance** (it only ever linked to `/teacher/attendance`) | n/a | hidden when no lessons (NOW/NEXT says so) | n/a | yes | yes | - |
| Needs you (aside) | Pending Grading tile not a link, 0 on failure; video queue silent on failure | Registers not marked today (from today's lessons), homework to grade (link), video review queue count + the queue itself + "Video homework progress". Each line has its own loading and failed text; the "All graded" Seal kept | yes | yes | yes | yes | yes | grading link lands on Create until P2 reads `?tab=grade` (5) |
| My classes | Cards in a 3-column grid | Rows, name wraps, one link per class to `/teacher/classes/:id` (its Calendar, Roster, Leaderboard tabs), Carry kept | yes | yes | yes (never fires: see 5) | yes | yes | tab deep links (5) |
| Earnings | Top of the page; K-rounded figures in tiles; progress bar animated | Quiet section: rate, earned, projected as `Money` (full figure, same value), held % with a static bar, `DurationVarianceNotice`, the same `FinancialPrivacyToggle` / `PrivateValue`, "figure unavailable" when missing, "Open payroll". Nothing animates | yes | n/a | "figure unavailable" | yes | yes (StatRow 1 column) | - |
| Attendance `/teacher/attendance` (`pages/TeacherAttendance.tsx`, `day/TodayRegisterList.tsx`) | A week grid; the task lives in the sheet | Today's registers first as large rows (time, class, state icon + word, what a tap does; cancelled visible, not a button), then "Other days" = the same `GlobalCalendar` with the same `?session=` deep link. No page entrance | yes | yes | yes | yes | yes | - |
| Register sheet (`admin/class/AttendanceDrawer.tsx`, admin-shared) | N+1 reads, no loading/empty/failed state (a failed read showed everyone Present and Save would save that), emoji warning, InkCheck 240 ms draw, only tap-cycle, unhandled rejection on a failed save | One read (b); skeleton, empty, filtered, `ErrorState` with retry; Save hidden while loading/failed; marks as `MarkChip` (icon + word, Present / Absent / Excused, a stored Late shown as Late); 1/2/3 keys set a mark locally (proof lock respected), arrows move; line "N changes not saved yet" / "Saving the register…"; a failed save also said in the sheet; window message says when it opens. Admin-only panels untouched | yes | yes | yes | yes | yes (sheet is full width) | Late not offered (6) |
| Classroom tools > Attendance (`classroom-tools/AttendanceTool.tsx`) | Its own lessons query, errors read as "Nothing scheduled" / "Not marked"; "Now" by the browser clock | Uses `useTodayLessons(viewDate)`; failed lessons read and failed counts each say so; "Cancelled" instead of "Not marked" on a cancelled tile; "Now" on the Bangkok clock | yes (text, studio kit) | yes | yes | yes | yes | studio look (P4) |
| `TeacherScheduleCalendar` | A card inside a card | Plain wrapper | (calendar's) | (calendar's) | (calendar's: none) | yes | yes | - |

Quick actions deleted. Each destination stays one visible tap away: Attendance: "Open attendance" in Needs you (always shown) and in the Today section, plus the register buttons. Assignments: sidebar "Assignments" and "Grade homework" in Needs you. Journal: sidebar "Class notes & reports" (it opens Journal first). Payroll: sidebar "Payroll" and "Open payroll" under Earnings. (On a phone the sidebar is behind the hamburger, as for every page.)

Profile hero removed: name is in the greeting; email, phone, avatar and Active are in the Edit profile dialog (header action).

## 2. Defect fixes

a. **One class list** (`src/hooks/useTeacherClasses.ts`, used in `TeacherDashboard.tsx`). Before: "My classes" = classes of sessions from today on (`sessions` / `session_participants`), and the grading count = classes of EVERY session the teacher ever had, no limit (PostgREST 1000-row cap dropped classes). After: one React Query read through `fetchAccessibleClasses` (roster + current cover, mirrors `is_teacher_of_class`), key `["teacher-active-classes","accessible",userId]` so the class page's cached-name lookup still finds it. Difference to note: a class taught long ago and no longer on the roster or covered no longer counts towards "to grade" (RLS scopes those reads the same way).

b. **Register: one read** (`AttendanceDrawer.tsx`, `queryFn` of `["session-students", id]`). Before: `Promise.all` of one `attendance ... .eq(student_id).maybeSingle()` per child; any error swallowed (child shown Present). After: `.from("attendance").select("student_id, status").eq("session_id", id).in("student_id", ids)`; a child with != 1 row falls back to "Present" exactly as `maybeSingle` did; a failed enrolment or marks read now throws (ErrorState + retry) instead of producing rows. Rows on success identical; no write touched.

c. **Add Participation Points hidden from admins** (`AttendanceDrawer.tsx`, was line 518). `role === "admin" || role === "teacher" && (<Button/>)` parses as `admin || (teacher && Button)`.
   Before: admin -> `true` (renders nothing); teacher -> button; other -> nothing.
   After `(role === "admin" || role === "teacher") && (<Button/>)`: admin -> button; teacher -> button; other -> nothing. (Still only inside `canEdit`.)

d. **Errors are not "no sessions" / "0 pending"** (dashboard): every region reads `isPending` / `isError`; the grading reads now check `error`.

Also: the 5-minute rule moved unchanged from the sheet into `src/components/teacher/day/registerWindow.ts` (opens 5 min after START, closes 24 h after END, Bangkok); the sheet and the dashboard both call it.

## 3. Strings added (staff, English only; no Vietnamese on these pages)

"Good morning / afternoon / evening, {name}", "Now", "Still to mark", "Next", "Last lesson", "Register opens at {HH:mm}", "The register opens at {HH:mm}, 5 minutes after the lesson starts.", "Register marked", "Register not marked", "In progress", "Upcoming", "Happening now", "Open lesson report", "Open register", "Open attendance", "Needs you", "{n} registers not marked today", "{n} homework submissions to grade", "Grade homework", "{n} videos in your review queue", "Earnings this month", "figure unavailable", "Open payroll", "Other days", "No children enrolled on this date", "{n} changes not saved yet.", "Saving the register…", "Not saved: {reason}. The marks shown are the ones the register holds.", the keyboard hint, "Count unavailable".

## 4. Needs the lead

1. `src/lib/teacherAccess.ts` `fetchAccessibleClasses` ignores `error` on all four reads, so `useTeacherClasses` can never report a failure (a failed read looks like "No classes yet"). Change: `const { data, error } = ...; if (error) throw error;` on each.
2. `src/pages/TeacherAssignments.tsx` (P2): read `?tab=grade` (and optionally `&status=submitted`) as the Tabs' initial value; the dashboard links to `/teacher/assignments?tab=grade`, which lands on Create until then.
3. `src/pages/TeacherClassDetail.tsx` (P4): accept `?tab=calendar|roster|leaderboard` so My classes rows can deep-link each tab.
4. Files that still re-derive the teacher's classes from session rows (switch them to `useTeacherClasses`): `components/teacher/HomeworkGradingList.tsx:58-63` (all-time sessions, 1000-row cap), `components/exam-reports/TeacherExamReportsSection.tsx:19-47`, `components/teacher/AssignmentUpload.tsx` (~125), `components/schedule/GlobalCalendar.tsx:135-162` (TA branch ships every session id in `.in("id")`), `pages/TeacherVocabularyAudit.tsx`.
5. `GlobalCalendar` reads a failed session query as an empty grid (no `isError` surfaced) - shared file.
6. `ui/sheet` opens at the overlay duration (280 ms), above the 200 ms budget for the attendance page; not mine to change.
7. `VideoReviewQueue` (P2) renders nothing on error; the dashboard now says it failed beside it.
8. Preview fixtures to see states: today's lessons with one in progress, one finished still "Scheduled", one "Held", one "Canceled", one upcoming within the hour; a failing `sessions` read; `calculate-payroll` failing; an attendance read failing in the sheet; a child with a proof lock.

## 5. Needs backend

- Late: the register's cycle (`nextStatus`) offers Present / Absent / Excused only and mark-attendance's handling of "Late" is not confirmed here; brief C3 deliberately left it out. A stored Late mark is displayed as Late. Not built.
- Lesson report state (draft ready / approved) for each lesson of the day: not read by this page; the timeline offers "Open lesson report" without a state.

## 6. Files deleted

None.

## Round 2 (branch `aurelia/tch-daily-r2`, base `15bcf479`; corrective, from R1-TEACHER-DAILY.md). Written, not run.

### Majors

1. **Register said "Nothing changed" on a register never saved: fixed.** `AttendanceDrawer.tsx` read: the marks read now also selects `marked_by` (same rows, same filters, one more column). The database seeds a new lesson's rows as 'Present' with `marked_by` NULL (`_attendance_seed_for_class_dates`, 20251012065759, still live), so "no stored marks" = no row a person wrote. Saved = `session.status === 'Held'` or any child's row has `marked_by` (mark-attendance always writes it). Not saved: the status line says "Not saved yet. Nothing has been recorded for this lesson: the marks shown are the starting values [plus N changes of yours]. Save records them and marks the lesson held." (the "held" clause is left out for an admin on a lesson not started). Saved registers keep: unchanged ("Saved. Nothing changed since the register was loaded.") / N changes not saved / saving / failed. Save ("Save the register") is the sheet's one filled button and sticks to the bottom of the sheet while the list scrolls. Closing (X, Escape, overlay) with a never-saved register OR unsaved changes opens one dialog (project `Dialog`, verb labels "Save the register" / "Close without saving", focus on Save; Escape or X return to the register). The save call is untouched (`saveAllAttendance`, `saveAllMutation` unchanged; the Seal path moved into `saveAndSeal`, same try/catch). A cached list from `SessionDetailDrawer` (same query key, older shape, no `stored`) counts as not saved: the safe side.
2. **Lists stale after a save: fixed.** `saveAllMutation.onSuccess` also invalidates `[DAY_LESSONS_KEY]` (home, attendance page, classroom tools) and `["attendance-tool-counts"]`; `SessionActionsModal` success invalidates `[DAY_LESSONS_KEY]` too. Cache only.
3. **GlobalCalendar failed read under the home's error: already fixed at the base; nothing needed.** `GlobalCalendar.tsx:377-401` at `15bcf479` renders an `ErrorState` with Retry on `isError` and hides the whole `PremiumCalendar` (which holds `CalendarFilters`' "Attendance up to date" chip and the session count) with `hidden={isError}`. The reviewer's screenshot predates that change. Not edited.
4. **Participation points for admins: restored.** `{role === "teacher" && (...)}` with a comment stating the old parse (`admin || (teacher && button)`), why round 1's change was a behaviour change, and that the owner decides. Admins see nothing, teachers see what they saw (still only inside the editable, loaded register).
5. **Header buttons cut at 375: fixed.** "Class report" and "Who's speaking" are short labels with the detail as a caption, both outline (Who's speaking was a second filled primary), `h-auto whitespace-normal text-left`, min 44 px, stacked on a phone and side by side from sm. Child rows: the name wraps beside a 44 px chip.
6. **Focus lesson twice / two filled primaries: fixed.** `LessonActions` takes `emphasis`: "primary" (NOW card only: the report once held, else an open register; nothing filled when neither applies) and "secondary" (timeline: all outline). `DayTimeline` takes `focusId` / `focusLabel`: that row shows its state and "Now · shown in the card above", no buttons, `aria-current`. The timeline is left out when its only lesson is the card's. A register not open yet is a quiet disabled ghost control with a dashed edge and "Register opens at 03:21" as text beside it (`aria-describedby`). "Open lesson report" is not offered for an upcoming lesson (`reportOffered`); from its start (in progress, unmarked, held, other) it is.
7. **Keyboard marking: fixed.** `markForKey` / new `stepForKey` take the event and answer null with Ctrl, Alt or Meta held (`MarkChip.tsx`). Each change by tap or key puts "<name>: <mark>" (or "<name>: stays Present. There is proof they were in this lesson." for a refused key on a locked child) in an sr-only span inside the status line, the sheet's one polite live region. Help is one quiet line: "Tap a mark to change it." for everyone; the key list only under `(pointer: fine)`.
8. **Class list shorter than before, presented as complete: partly (the detectable case).** `useTeacherClasses` and `fetchAccessibleClasses` unchanged. Detectable: a non-cancelled lesson of today always lies in the cover window, so its class must be in the list when every read succeeded; when one is missing, "My classes" lists today's classes too and says the full list could not be confirmed (a read failed, or the class was archived), with "Check again"; the grading row says it counted only the classes that loaded and the "All graded" Seal is held back; the class boards tab uses the same list. NOT detectable: a failed roster or cover read for classes with no lesson today, or any failed read on a day with no lessons (fewer classes, no error). Only `fetchAccessibleClasses` checking `error` closes that (round 1, Needs the lead 1).

### Minors
- 7 Needs you below the day on phones: one line under the header on phones (`lg:hidden`) with the counts from reads that succeeded and "See what needs you" (scrolls to the aside). Nothing when there is nothing to report.
- 8 Empty day: Needs you says "No registers today."; "No lesson has finished yet today, so no register is waiting." before any lesson ends; the header meta is left out on a day with no lessons.
- 9 Grading skeleton forever: a failed classes read says so in that row with Try again.
- 10 Links: `?tab=grade` IS read by TeacherAssignments at this base, so "Grade homework" lands on Grade. Class rows say "Open class" (the class page has no tab param).
- 11 Report on lessons not started: removed (Major 6).
- 12 Keys: Major 7.
- 13 "Register marked" overstated: the word is now "Lesson held" (`LessonState.held`); every comparison reads `state.held`.
- 14 30 s clock: `TeacherScheduleCalendar` is `memo`'d (no props), so the week grid no longer re-renders with the clock. The sheet has its own 30 s clock, so a register opened at 17:34 opens at 17:35 without reopening (same `registerWindow`).
- 15 Dates: the sheet header uses "dddd D MMMM"; its title is "Mark attendance". "Canceled" in the calendar legend is GlobalCalendar's (shared).
- Home: the "Today" section no longer repeats the date; "Earnings this month" is "Earnings" with "This month, ..." as description (no two-line heading beside the toggle at 375).
- Attendance page (own review against REVIEW_BRIEF): the Today section's description answers first ("2 finished lessons still to mark · 1 open now", "No register is waiting for you right now"), only from a successful read; narrower time column on phones (w-20); hover clipped to the rounded list; the cancelled row no longer uses opacity. Not changed: two ways to open the same register (list and calendar) and today's lessons read twice (the calendar's own query, shared file).
- Classroom tools: "N in · M out" only for a register someone saved or a Held lesson (`marked_by` read beside status); seeded rows read "Not marked".

### Needs the lead (round 2)
1. Owner decision: should admins add participation points from the register, and on which date should they be recorded? `ParticipationPoints.tsx:28-29` stamps `date` / `month` from `new Date().toISOString()` (UTC today; the previous day before 07:00 Hanoi), not the lesson's `session.date`, and the sheet passes `filteredStudents` (only children matching the search). Suggested if yes: show it to admins, stamp from `session.date`, pass `students`. A write change: not made here.
2. `fetchAccessibleClasses` should throw on `error` for each read (round 1, item 1); until then the home detects only the case in Major 8.
3. Preview fixtures (`preview/visual-ux/fixtures.ts`): attendance rows have no `marked_by`, so `?screen=teacher-drawer` always shows "Not saved yet" and the close dialog. To see the saved state, give the fixture rows `marked_by` (or make the lesson Held).
4. `SessionDetailDrawer.tsx` shares the `["session-students", id]` key with a different row shape; worth its own key.
