Where I am / next step: round 4 written, not run (see "Round 4" at the end). Next: the lead type-checks, adds the Round 4 preview fixtures and renders teacher, teacher-attendance-page and teacher-drawer at 375 and 1280, light and dark.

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

## Round 3 (branch `aurelia/tch-daily-r3`, base `fcd3a550`; corrective, from R2-TEACHER-DAILY.md and the lead's decisions). Written, not run.

### The "saved" rule and its proof
A register is SAVED when its lesson's stored status is `Held`. `marked_by` is no longer read in these files (the register's read is back to `student_id, status`, as at `15bcf479`; the classroom-tools counts back to `session_id, status`).
- Every successful Save sets it: `mark-attendance` upserts the marks, then `update sessions set status='Held' where id=... and status='Scheduled'` (index.ts, right after the upsert). A teacher can only save inside the open window (5 min after start), so the 20251016045745 future-lesson revert never applies to a teacher's save.
- Nothing a teacher does sets Held without saving marks. Writers of `Held` (grep of `supabase/`): mark-attendance (after marks), the Stars sync and its conflict resolver (after writing marks), the D4 checked paths (set_marks; an admin's `hold` with a reason), the one-time 20251012 backfill (lessons that had attendance). `schedule-sessions` only reverts future Held.
- Safe side only: a refused Held flip (closed payroll month, earlier un-hold) or an admin saving before the lesson starts leaves it Scheduled, so the register reads "not saved" though marks are stored; it asks for a Save it does not need, never the reverse. The sheet words the not-started case.
- R2 Minor 3 (pause rows reading "Saved.") is gone with it; R2 Minor 7 (Held after one Stars child) is accepted by the rule, and the line says "Saved: the lesson is held."

### Lead's decisions
1. **Close never saves: done.** `closeNeedsAsk` = editable, loaded, not failed, not saving AND `unsavedCount > 0`. No changes: X / Escape / scrim close at once, never-saved or not. Changes: one dialog, "You changed marks and have not saved them", buttons "Close without saving" (outline) and "Keep editing" (filled, focused via `onOpenAutoFocus`; Escape and the dialog X = `keepEditing`). No button there saves. Paths: Sheet `onOpenChange` -> `requestClose` (X, Escape, scrim); in-sheet links (Lesson report, Who's speaking) -> `leaveTo(to)` (asks, then closes and navigates); reload / tab close -> `beforeunload` while changes exist. NOT covered: the browser Back button inside the app (no data router, so no `useBlocker`); as before.
2. **Saved = Held: done** (above).
3. **Needs you names the open register: done.** `registerWaiting(state)` (`lessonState.ts`) = not held AND (finished unmarked OR in progress with the register open by `registerWindow`). Needs you lists each ("Movers Sparks, in progress, open now, not saved" + "Mark attendance" to `?session=`); otherwise "No registers today." / "Every register today is saved." / "No register is waiting. The next opens at 17:35." Phone line "Needs you: 1 register waiting · 3 to grade" now sits right after the NOW card.
4. **Attendance page: done.** `TodayRegisterList` rewritten: one grid per row (time 4.75 / 5.5 rem, tabular; class; state badge + sentence; one action label); order unmarked > in progress > upcoming > other, then "Done today" (saved: check + "Saved"; cancelled: not a button, "No register"). Whole row is one button (one thumb target; the label sits under the class on a phone); only the first waiting row's label is filled. Saved time not shown: not in today's read. Summary: "2 finished lessons not saved · 1 register open now" / "Every register today is saved." / "No register is waiting. The next opens at ...". Calendar is a second region "Calendar" with its own sentence. `?session=<id>` for a lesson of today is opened by the page from today's list (one sheet; list rereads on close; param dropped); another day's goes to the calendar as before.
5. **"Cancelled": done** in my files (`statusWord`, display only). Still "Canceled": GlobalCalendar legend and chips (lead).
6. **Announcements: done.** Own sr-only `aria-live="polite"` span; exactly "<name>: <state>" (a refused proof-locked change says the mark kept); cleared then set after 60 ms so a repeat is re-said. Status line no longer live; failed save stays `role="alert"`.
7. **Class list note: done.** "This list may be incomplete: it missed a class you teach today. Check again" (one line); grading "Counted in the classes that loaded; the list may be incomplete." `useTeacherClasses` unchanged.
8. **R2 Minors:** 3, 7 by rule 2. 4: one "Lesson report" link (header, to `/teacher/lesson-report/:id`); the photo part no longer repeats it. 5: photos folded under "Photos for the lesson report" (`<details>`), so `LessonPhotoCapture`'s filled Take photo is not beside Save (file not touched). 6: item 6. 9: focus row = badge + "Shown in the card above"; Earnings "This month, from payroll." 8, 10 and the double read of today: GlobalCalendar (lead). Also: this sheet opens / closes in 200 ms (`data-[state=*]:duration-200`, replacing the shared 500 / 300 ms via tailwind-merge); "See them" moves focus to Needs you.

### Craft pass
- Home: day rows on one grid (fixed tabular time column, class, state, actions beneath); no disabled buttons: a register not open is quiet text with its icon; the NOW card says it in its sentence only; Edit profile is ghost, so the one filled button is the lesson's.
- Register: `MarkPicker` (MarkChip.tsx): Present / Absent / Excused side by side, icon + word each; the chosen one raised, outlined, bold, inset ring, `aria-checked` (radio group, roving tab stop; 1/2/3 set, left/right change, up/down move between children). A stored Late is a fourth, chosen option. Proof-locked options shown, `aria-disabled`. Name over marks on a phone, side by side from sm; 44 px options. A tap now sets the mark directly (was a cycle): same `setMark`, same lock, nothing saved before Save.
- Classroom tools: cancelled tile sunken with "Cancelled", no opacity.
- Dark mode: only `hec-*` tokens (tints, sunken, raised, action); no raw palette class added.

### Strings added (staff, English only)
"You changed marks and have not saved them", "... will be lost if you close now. Nothing is saved until you press Save the register.", "Keep editing", "Not saved yet. Save records these marks and marks the lesson held.", "Not saved yet, with {n} change(s) of yours. ...", "Saved: the lesson is held. Nothing changed since the register was loaded.", "The lesson has not started, so saving records the marks but does not mark it held.", "{n} register(s) waiting", "{class}, in progress, open now, not saved", "{class}, finished {HH:mm}, not saved", "Every register today is saved.", "No register is waiting. The next opens at {HH:mm}.", "Needs you: ...", "See them", "This list may be incomplete: it missed a class you teach today.", "Lesson report", "Photos for the lesson report", "Tap Present, Absent or Excused beside each child.", the keys hint, "Done today", "Saved", "Check marks", "View marks", "View class", "Finished at {HH:mm}. Not saved yet.", "Register open now. Not saved yet.", "No register for a cancelled lesson.", "No register", "Calendar", "This month, from payroll.", "Shown in the card above".

### Needs the lead (round 3)
1. Preview fixtures (`preview/visual-ux/fixtures.ts`): today's lessons for the preview teacher at offsets from now: finished 1 h ago `Scheduled`; in progress (started 20 min ago) `Scheduled`; later today `Scheduled`; earlier today `Held`; one `Canceled`; plus an empty day. Register: editable = a lesson started more than 5 min ago, `Scheduled` ("Not saved yet" + Save); saved = the same lesson `Held`; one child proof-locked (`attendance_proof_for_session` row, strength 'proof'); one child stored `Late`. The close question appears only after a mark is changed.
2. `GlobalCalendar.tsx`: "Cancelled" in legend and chips (display only); Day or List view under `sm` (or scroll the week to today); optionally skip rereading today on the attendance page.
3. From round 2: `fetchAccessibleClasses` should throw on `error`; the participation-points owner question; `SessionDetailDrawer` sharing `["session-students", id]` (this sheet's rows are `{ id, full_name, status }` again).
4. `LessonPhotoCapture.tsx`: a `quiet` prop (outline Take photo) would let the photo part stay open by default.

## Round 4 (branch `aurelia/tch-daily-r4`, base `5c2aba9a`; corrective and design, from R3-TEACHER-DAILY.md and the lead's rulings). Written, not run.

No write, query, filter, permission, route or time rule changed. No new read. New presentational parts in the package folder: `day/StateChange.tsx` (a state fades in once when it changes on screen, `motionDur.tab`, opacity only, nothing at motion level off) and `day/DaySection.tsx` (a region with a SANS heading, same layout as `Section`).

### Findings
| R3 finding | Status | Where |
|---|---|---|
| 1 attendance page never rendered populated | not mine (preview fixtures) | see Needs the lead 1 |
| 2 register rows stack | lead did `sm:max-w-2xl`; added: the picker sits on the row's right edge (`sm:ml-auto`) and spans the row when it wraps | `AttendanceDrawer.tsx` row |
| 3 sidebar on `?session=` | lead did (`navSections.ts`) | - |
| 4 one word for Held | done: `HELD_WORD = "Register saved"` in `lessonState.ts`; the home's card and timeline, the attendance list and the register sheet's badge all use it | `lessonState.ts`, `TodayRegisterList.tsx`, `AttendanceDrawer.tsx` |
| 5 tap on a locked mark silent | done: `MarkPicker`'s click now calls `onPick` for a locked option (read-only and the chosen mark still do nothing); the register shows the reason in words under that child for 5 s ("Stays Present. <proof reason>") and then calls the UNCHANGED `setMark`, which refuses (`proof.locked && statusIsLockedOut`: announce the kept mark, return) exactly as for the keys. The option stays `aria-disabled` and is never set | `MarkChip.tsx` onClick, `AttendanceDrawer.tsx` onPick |
| 6 "View class" opens the register | done: "View register" (upcoming, unknown status, and a held register whose window closed) | `TodayRegisterList.tsx actionFor` |
| 7 "Saved:" over a lesson nobody registered | done: "The lesson is held. Nothing changed since the register was loaded." | `AttendanceDrawer.tsx` status line |
| 8 four-way Late row at 375 | done: four marks `grid-cols-2 sm:grid-cols-4`; three stay `grid-cols-3` (the inline grid style is gone) | `MarkChip.tsx` |
| 9 Back loses changes | not done (needs a data router, as R3 says) | - |
| 10 phone calendar, today read twice | not mine (GlobalCalendar); see ruling 3 | - |
| 11 dead `focusLabel` | done: prop and the caller's argument removed | `DayTimeline.tsx`, `TeacherDashboard.tsx` |
| 12 home timeline rows tall | done: `grid-cols-[4.25rem_minmax(0,1fr)]` on a phone, `sm:grid-cols-[5.5rem_minmax(10rem,1fr)_auto]` from sm, actions in the third column, right-aligned; the class column keeps 10rem so two quiet buttons wrap inside the action column. The quiet report button reads "Lesson report" there ("Open lesson report" stays on the card) | `DayTimeline.tsx`, `LessonActions.tsx` |

### Lead's rulings
- 2 "Home": `TeacherDashboard.tsx` passes `title="Home"` (the shell already mapped "Dashboard" to Home through `pageTitle`, but `AdminTopBar` receives the raw title).
- 3 one query key: NOTHING TO MERGE in my files. The home and the attendance page both call `useTodayLessons()`, key `[DAY_LESSONS_KEY, userId, todayKey()]`, same select, so the second mount is already served from the cache. The other read of today on the attendance page is GlobalCalendar's and it differs, so it is not merged: key `["calendar-sessions", role, classId, teacherId, studentId, range.start, range.end, user.id]`, select `SESSION_SELECT`, filter `date` between `range.start` and `range.end` (the visible range, not one day), a teacher by `teacher_id`, a TA by `.in("id", every session id of the TA)`. `useTodayLessons` reads `classes!inner(id, name)` with `date = today`, a TA through `session_participants` with `sessions!inner`. The home's `TeacherScheduleCalendar` is a third, week-ranged read (not mine).
- 5 not changed: what "Needs you" counts (`registerWaiting`), which registers open (`registerWindow`), any time rule. The attendance queue's groups are `registerWaiting` (Needs you), not held / not cancelled / not waiting (Later today), held or cancelled (Done today): the same sets as round 3's todo / done.

### Design moves by category (each answers a 3 or a 4 in R3)
**Teacher home** (craft 4, motion 4, functional 4, nav 4, responsive 4, a11y 4, perf 4, consistency 4)
- Craft: the NOW card is the hero: label, serif class name, the time in large sans tabular figures (`text-hec-h2`), state badge, and the one filled action on the card's right edge from sm (full width under the lesson on a phone) (`NowNext.tsx`). The day on three edges (finding 12). Region headings in the sans (`DaySection`), so the serif is only the greeting and the hero class; the class boards' headings are sans too.
- Motion: a state that changes while the page is open (a lesson starting, a register opening, a register saved) fades in once, 200 ms, in the card and in the timeline (`StateChange`); nothing on arrival, nothing on a re-render, nothing at reduced motion.
- Functional: the card says that change once to a screen reader (its own polite region, empty on arrival). The incomplete class list stays as it was (`teacherAccess.ts`, lead).
- Navigation: one action vocabulary (Mark attendance, Open register, Lesson report / Open lesson report); "Shown above" on the card's own row.
- Responsive: at 375 the first screen is the date, greeting, lesson count and the hero: "Edit profile" no longer takes a full-width row above the card (hidden below sm; a quiet "Edit your profile" link at the foot of the page on phones).
- Accessibility: the card is a `section` labelled by its class-name heading; end times are `<time>` elements too.
- Performance: no query added or changed.
- Consistency: "Register saved" everywhere (finding 4).

**Attendance page** (craft 3, hierarchy 4, motion 4, functional 4, nav 3, responsive 3, a11y 4, perf 3, consistency 3)
- Craft and hierarchy: a work queue (`TodayRegisterList.tsx`): "Two registers need you" (count in words up to ten) with "1 finished, not saved · 1 open now", large rows on a stronger edge, the first one's label the page's one filled action; "Later today" calm rows; "Done today" one line each (time, class and badge, the action word on the right, also at 375). The calendar is a quieter "Other days" region with a sans heading (`TeacherAttendance.tsx`).
- Motion: a row's state fades once when it changes on screen (a saved register's row arrives in Done today with its badge faded in).
- Functional: the row whose register sheet is open is marked (`aria-current`, sunken background).
- Navigation: "View register" (finding 6); one count on the page (the Today line is left out while the queue's heading gives the count).
- Responsive: done rows stay one line at 375; waiting rows keep a full-width thumb target.
- Accessibility: each group is a `section` labelled by its heading; every row keeps one spoken name (class, time, state, action).
- Performance: see ruling 3 (nothing to merge here; GlobalCalendar's read is the lead's).
- Consistency: "Register saved" on the badge, as on the home and in the sheet.

**Register sheet** (all 4)
- Craft: marks on the row's right edge, spanning the row when wrapped; 2 x 2 for four marks below sm.
- Hierarchy: beside Save, always, a state badge, the count of each mark in words ("14 present, 1 absent, 1 excused") and "N not looked at yet" (a child is looked at once their row has been on screen above the Save bar, by IntersectionObserver, or their marks were tapped or focused; not shown where IntersectionObserver is missing). Save sits at the right of that block from sm, full width on a phone.
- Motion: the current row's edge changes with `duration-hec-hover`; nothing else.
- Functional: saved, failed, saving, not saved yet, changes not saved and lesson not started each have their own icon and word (CircleCheck "Register saved", CircleAlert "Not saved", Hourglass "Saving", CircleDashed "Not saved yet" / "Changes not saved" / "Lesson not started"); the failed alert carries its icon. An empty class not held no longer reads "Saved": "No child is enrolled on this date, so there are no marks to record."
- Navigation: the title is "Register" when the sheet cannot change marks ("Mark attendance" when it can).
- Responsive: see craft.
- Accessibility: the row the keyboard or a tap is on has a ring-coloured edge, a ring and a raised surface (`focus-within` and `data-current`), not colour alone; the locked-tap reason is visible text (the spoken "stays Present" is the existing announcement).
- Performance: the tally is one pass over the children per render.
- Consistency: the badge says "Register saved" as the lists do.

### Register diff check (`git diff 5c2aba9a -- src/components/admin/class/AttendanceDrawer.tsx src/components/teacher/day/MarkChip.tsx`, every hunk read)
- Save call and its arguments: untouched (`saveAllMutation`, `saveAllAttendance`, `saveAndSeal` are not in the diff). The Save button's `onClick` and `disabled` unchanged; only its `className`.
- When it may run: only the Save button; the one new effect only observes rows, nothing new calls the mutation.
- Which marks can be chosen: `REGISTER_MARKS` and the Late rule (`status === "Late"` adds it as shown, never offered) unchanged; keys unchanged.
- Proof lock: `setMark` unchanged and still refuses Absent / Excused for a locked child; `isLockedOut` unchanged. The one change: a click on a locked option now reaches `onPick` (the keys already did); the drawer's `onPick` checks `canEdit` first as before, shows the reason, then calls `setMark`, which refuses. Read-only still returns before `onPick`.
- Saved = Held: `registerSaved = session.status === 'Held'` and `notSavedYet` unchanged; only the words of the held line (Finding 7), the badge and the not-held empty-class line.
- Close question: `closeNeedsAsk`, `requestClose`, `leaveTo`, the dialog and its focus are not in the diff.
- Read-failure guard: the footer's `canEdit && !studentsLoading && !studentsFailed` unchanged; the list is still hidden on `studentsFailed`.
- New state (`currentId`, `refusedId`, `seen`) and the tally are display only.

### Strings added (staff, English only)
"Register saved", "Register" (sheet title, read-only), "Shown above", "No register", "Lesson report" (timeline button), "Edit your profile", "{One..Ten | n} register(s) need(s) you", "{n} finished, not saved", "{n} open now", "Open now. Not saved yet.", "You can still check or change the marks.", "Later today", "Other days", "View register", "The registers that need you come first; the rest of today and other days follow.", "{n} present, {n} late, {n} absent, {n} excused", "{n} not looked at yet", "Saving", "Not saved", "Lesson not started", "Not saved yet", "Changes not saved", "Stays {mark}. {proof reason}", "The lesson is held. Nothing changed since the register was loaded.", "No child is enrolled on this date, so there are no marks to record.", "{n} change(s) of yours. Save records the register and marks the lesson held.", "Save records these marks and marks the lesson held."

### Needs the lead (round 4)
1. Preview fixtures to see each state. Home: (a) a lesson in progress whose register opened (hero "Now", filled Mark attendance), (b) a finished Scheduled lesson (hero "Still to mark"), (c) only upcoming lessons (hero "Next", no filled button), (d) all Held ("Last lesson"). Attendance page: two waiting, one later, two done (one Held, one Canceled), plus the empty day. Register sheet: editable (Scheduled, started over 5 min ago) with 16 children so some start below the Save bar ("not looked at yet"), one proof-locked child (tap Absent on them), one stored Late at 375, then the same lesson Held, and a failing `mark-attendance` for the failed state. The StateChange fade needs a clock step across a start time, or a save, while watching.
2. Decide whether "N not looked at yet" stays: it counts rows seen on screen or touched, not children marked (a teacher who only taps absentees sees 0 once she has scrolled the whole list). Without it, delete the `notLookedAt` span (one line).
3. Unchanged from round 3: `fetchAccessibleClasses` should throw on `error`; GlobalCalendar's phone week and its own read of today; participation points (owner); `SessionDetailDrawer` key sharing.

### Files deleted
None.
