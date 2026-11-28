# R1-TEACHER-DAILY: The Teacher's Day (package TCH-DAILY, branch `aurelia/tch-daily`, base `5cf480a9`)

Reviewer: independent, read-only. Code read at `aurelia/tch-daily` (`git show`), diff `git diff 5cf480a9 aurelia/tch-daily -- src/`. Screenshots in the c1 review folder. Motion was judged from code, not seen.

## 1. Verdict

- Teacher home: 67/100 - NEEDS REFINEMENT
- Attendance page: 64/100 - NEEDS REFINEMENT (the screenshots supplied do not show this package's page; scored from code)
- Register sheet: 62/100 - NEEDS REFINEMENT

The data-safety fixes in the register (one read, a failed read can no longer be saved as "everyone Present", the && precedence bug) are right. What stops a pass: the register tells a teacher "Nothing changed" on a register that has never been saved; after the home's main "Mark attendance" path, the attendance page still shows the lesson unmarked; a failed home read sits above a calendar that says "Attendance up to date"; admins now get a points dialog that writes UTC-today dates onto past lessons; the sheet's two header buttons overflow at 375 px; and the home shows the same lesson and the same filled button twice.

## 2. Verified in code (a-g)

**a. The register's single read returns the same rows: YES.**
- Old (`5cf480a9` AttendanceDrawer.tsx:89-104): for each valid enrolment, `from("attendance").select("status").eq("session_id", session.id).eq("student_id", id).maybeSingle()`; status = `session.status === 'Canceled' ? 'Excused' : attendanceRecord?.status || "Present"`.
- New (tch-daily AttendanceDrawer.tsx:94-118): one `from("attendance").select("student_id, status").eq("session_id", session.id).in("student_id", ids)`, grouped by child; a child with exactly 1 row uses it, any other count falls to `null`, then the same expression. Same table, same session filter, same `status` column (plus `student_id` for grouping), same enrolment filter left untouched.
- No row: `"Present"` before and after. More than one row: `.maybeSingle()` returned an error and `data: null` -> Present; the new code also gives Present. The case cannot occur anyway: `attendance` has a unique `(session_id, student_id)` (checked by `20261027090000` and `20261114091000`). Cancelled lesson: `Excused` before and after.
- The only difference is the intended one: a failed read of the marks used to produce null for that child, so Present; it now throws. No child can now be shown with a different default mark from a successful read. Note that the `.in()` list is the class's enrolments (tens of ids), well under URL and 1000-row limits.

**b. A failed read can no longer be saved as "everyone Present": YES, traced.**
- Enrolments error -> `throw` (line 83); marks error -> `throw` (line 101). React Query v5 (`package.json` `^5.83.0`) puts the query in `isError` after its retries; `studentsLoading` covers the retries.
- The child list renders only when `!studentsFailed` (line 515), and the whole Save block, its status line and the points button are inside `canEdit && !studentsLoading && !studentsFailed` (line 559). So with no successful read there is no Save, and with a failed refetch over cached data (`isError` true, `data` kept) Save is hidden too.
- `onError` of the save calls `showSavedMarks` (refetch then reset local marks); if that refetch fails, the query goes to error and Save disappears again. The one theoretical gap is the single render between data arriving and the `useEffect` that copies it into `attendance` (chips read "No mark" for a frame); not reachable by a person.
- Before: the enrolment error gave an empty list (Save would save an empty batch); a per-child marks error gave Present for that child and Save would send it. The builder's claim is accurate.

**c. "Add Participation Points" for admins: the parse fix is right; teachers are unchanged. The behaviour change for admins needs an owner decision (see Major 4).**
- Before (`5cf480a9` line 518): `role === "admin" || role === "teacher" && <Button>` = `admin || (teacher && Button)`. admin -> `true` (React renders nothing); teacher -> Button; any other role -> `false` (nothing).
- After (line 593): `(role === "admin" || role === "teacher") && <Button>`. admin -> Button; teacher -> Button; other -> nothing. Both still inside `canEdit && !studentsLoading && !studentsFailed`.
- Teachers: identical. Admins: newly see it, and for an admin `canEdit` is true for ANY lesson date (line 283), so they can now award participation points to a lesson weeks old. `ParticipationPoints.tsx:28-29` writes `date` and `month` from `new Date().toISOString()` (UTC today), not from the lesson, so those points land in the current month's board. That writer existed before, but no admin could reach it from here.

**d. One register-opening rule: YES, the same function, and it is the old rule unchanged. Time zone: Asia/Bangkok (UTC+7, the same clock as Hanoi).**
- `registerWindow.ts:36-47` is the old inline code (`5cf480a9` AttendanceDrawer.tsx:238-246) line for line: opens 5 min after start, closes 24 h after end, `isAfter`/`isBefore`, default `now = dayjs.tz(undefined, "Asia/Bangkok")`.
- The sheet calls it at line 276 (`canMarkAttendance = window_.isOpen`, `isFutureSession = window_.notYet`). The home reaches it through `lessonState()` -> `registerWindow(lesson, now)` (lessonState.ts:39) for NowNext, DayTimeline, LessonActions and TodayRegisterList. No second copy.
- One difference in effect: the home passes a clock that ticks every 30 s (TeacherDashboard.tsx:98-102), so its button can open up to 30 s after the sheet would allow (and the sheet itself does not tick: open at 17:34 and it stays read-only until it re-renders). Same rule, different sampling; minor.

**e. Writes byte-identical and the proof pre-check in place: YES.**
- `git diff 5cf480a9 aurelia/tch-daily -- supabase src/lib src/hooks/useAttendanceProof.ts` is empty. No added or removed line in the src diff contains `invoke`, `.insert`, `.update`, `.upsert`, `.delete` or `.rpc`.
- `saveAllMutation` (mark-attendance, `{ sessionId, batch }`), the swap-teacher write, PayGuardDialog and `ParticipationPoints` are untouched. The only change at the call site is the `try/catch` around `saveAllAttendance()` (no more unhandled rejection; the Seal still only follows a successful save).
- There is no repair-attendance call in these files (before or after).
- Proof: the server pre-check `attendance_proof_for_session` is still in `mark-attendance/index.ts:192`, unchanged; the client lock (`useAttendanceProof`, `proof.locked` in `toggleAttendance`, `ProofLock` beside the name) is unchanged, and the new `setMark` applies the same `statusIsLockedOut` test.

**f. Keyboard marking: it cannot mark from a text field or a dialog; it respects the lock; it is shown but not well announced.**
- The handler is the chip's own `onKeyDown` (AttendanceDrawer.tsx:529-543), not a document listener, so a key reaches it only while a mark chip has focus. Typing "1" in the search box types "1". The Participation Points dialog is a modal Radix Dialog that traps focus, so the chips behind it cannot receive keys.
- Lock: `setMark` refuses Absent/Excused for a locked child (line 241), the same rule `nextStatus` uses. A read-only register (`!canEdit`) swallows the key and changes nothing.
- Gaps: `markForKey` ignores modifiers, so Ctrl+1 / Alt+1 on a chip set Present and `preventDefault` (MarkChip.tsx:23-28); the hint (`REGISTER_KEYS_HINT`, line 512) is visible text, shown on phones too where there is no keyboard; after a key press the change is announced only as "N changes not saved yet" by the polite status line, not which child became what (the chip's `aria-label` changes on the focused element, which most screen readers do not re-read).

**g. Could a teacher see FEWER classes on the home? YES, in these cases.**
Old "My classes" (`5cf480a9` TeacherDashboard.tsx:173-211): any session row with `teacher_id = me` (or TA participation) dated today or later, any status, any class (archived included), no upper bound. New (`fetchAccessibleClasses`, teacherAccess.ts:87-161): active classes where I am `default_teacher_id` or a slot teacher, plus non-cancelled sessions of active classes dated today-7 .. today+60.
1. A class the teacher covers only more than 60 days ahead (not on the roster) - lost. Same for a TA.
2. A TA's class whose only upcoming sessions are more than 60 days away - lost (TAs have no roster tier).
3. A class whose only future sessions for me are Cancelled - lost (arguably right).
4. A class archived (`is_active = false`) that still has future sessions for me - lost (arguably right).
5. Any read failing inside `fetchAccessibleClasses` (it never checks `error`, lines 96-150) silently drops that tier: e.g. the `classes` read fails and a rostered teacher sees only cover classes, or "No classes yet". The old code also ignored errors, so this is not new, but the page's new `ErrorState` for classes can never fire (the builder says so).
The grading count also narrows: it used every class the teacher ever had a session in; it now counts only the classes above. That matches what RLS lets the teacher read (`is_teacher_of_class`), so it is honest, but a teacher who covered a class 8+ days ago no longer sees that class's ungraded work counted.
Cases that now show MORE: rostered classes with no sessions generated yet, and cover in the last 7 days.

## 3. Scores

### Teacher home - 67/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Calm and well spaced (teacher-home-1280.png), but the NOW card and the first timeline row show the same lesson with two filled "Mark attendance" buttons; disabled "Register opens at" buttons are heavy filled grey blocks; the date appears twice (eyebrow and "Today / Sunday 29 November"). |
| Information hierarchy and usability | 15 | 3 | 9 | NOW answers "what needs me" fast at 1280; at 375 "Needs you" sits under the whole 4-lesson timeline (teacher-home-375.png), and the empty day says "Every finished lesson today has its register marked" about zero lessons. |
| Animation and interaction (from code) | 15 | 4 | 12 | Nothing money-adjacent animates (static scaleX bar), Seal only on a real drop to 0, LiveDot/NowLine only on a live lesson, Carry scoped to the pressed row. Motion judged from code, not seen. |
| Functional completeness | 15 | 3 | 9 | Every region has loading/empty/failed states, but the failed state is contradicted by the calendar's "0 sessions / Attendance up to date" (teacher-home-error-1280.png); the grading link lands on Create; the pending count can skeleton forever if the classes query errors. |
| Navigation and discoverability | 10 | 3 | 6 | Quick actions removed with each target still one tap away, but "Grade homework" and the class rows do not deep-link to the tab they name ("Calendar · Roster · Leaderboard" all open the default tab). |
| Responsive behaviour | 8 | 4 | 6.4 | Stacks cleanly at 375, buttons full width, names wrap; "Earnings this month" heading breaks onto two lines beside the toggle. |
| Accessibility | 7 | 4 | 5.6 | One h1, state as icon + word, labelled timeline, aria-labelled NOW surface; a disabled button carries its reason only as visible text in the NOW card, not on the timeline rows. |
| Performance | 5 | 4 | 4 | Fewer reads (one class read, one day read shared with the attendance page and tools, boards mount on demand); the 30 s clock re-renders the whole page including the week calendar. |
| Design consistency | 5 | 3 | 3 | "Cancelled" here, "Canceled" in the calendar legend below it; date formats differ between page and sheet. |

### Attendance page - 64/100 (from code; see section 6)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Not seen: teacher-attendance-1280/375.png show the old "Today's Sessions" card (AttendanceMarking.tsx, 12-hour times, breadcrumb "Attendance Hub"), not TeacherAttendance.tsx. Code is a plain list + calendar; rated ordinary until seen. |
| Information hierarchy and usability | 15 | 4 | 12 | Today's registers first as large rows with state and "what a tap does" (TodayRegisterList.tsx:34-44), other days below. |
| Animation and interaction (from code) | 15 | 4 | 12 | `enter={false}`, no motion between marks; the sheet's 280 ms open is outside the package (noted by the builder). |
| Functional completeness | 15 | 2 | 6 | After a save through `?session=` (the home's path) the Today list keeps saying "Register not marked" (GlobalCalendar closeDrawer refetches only the calendar). |
| Navigation and discoverability | 10 | 3 | 6 | Deep link kept; both a list and a calendar can open the same lesson, with no sign which one opened it. |
| Responsive behaviour | 8 | 3 | 4.8 | Not seen at 375; code uses a fixed `w-28` time column beside a wrapping name, probably fine. |
| Accessibility | 7 | 4 | 5.6 | Real buttons, cancelled row is not a button, focus ring present. |
| Performance | 5 | 3 | 3 | Today's sessions read twice (useTodayLessons and GlobalCalendar's own query) for the same day. |
| Design consistency | 5 | 3 | 3 | Two ways to open the same register on one page. |

### Register sheet - 62/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | MarkChip is clear (icon + word, teacher-register-1280.png), but a filled "Who's speaking" button sits above the register, competing with Save as a second primary. |
| Information hierarchy and usability | 15 | 3 | 9 | Save is at the very bottom of the list and not sticky; the status line says "Nothing changed since the register was loaded" on a register that has never been saved (Major 1). |
| Animation and interaction (from code) | 15 | 4 | 12 | InkCheck draw removed; only a `duration-hec-1` colour transition on the chip; nothing replays. |
| Functional completeness | 15 | 3 | 9 | Single read, skeleton, empty, filtered, ErrorState with retry, Save gated: good. Misleading "Nothing changed" line and the newly reachable admin points path pull it down. |
| Navigation and discoverability | 10 | 3 | 6 | Keyboard path exists but only once a chip is focused; focus opens elsewhere (the search box is focused in the screenshot). |
| Responsive behaviour | 8 | 2 | 3.2 | At 375 the two header buttons overflow: "Class report: plan, talk time, each child, transcrip", "Who's speaking (tap during the recording" and their icons cut (teacher-register-375.png, top). |
| Accessibility | 7 | 3 | 4.2 | Chips labelled with name and mark; live status line; but per-child changes are not announced and modifier keys are not excluded. |
| Performance | 5 | 4 | 4 | N+1 reads replaced by one. |
| Design consistency | 5 | 3 | 3 | Header date "Nov 29, 2026" (AttendanceDrawer.tsx:341) against "Sunday 29 November" on the pages that open it. |

## 4. Findings, most severe first

**[Major] 1. The register says "Nothing changed" on a register that still has to be saved** - `AttendanceDrawer.tsx:563-568` (`unsavedCount` lines 251-253). New lessons get attendance rows seeded as `'Present'` by `trg_attendance_after_session_ins` (`20251012065759`, line 11-12), so a fresh register loads with every child Present and `unsavedCount === 0`. The line reads "Nothing changed since the register was loaded." A teacher whose whole class came reads that as "nothing to do" and closes the sheet; the lesson stays Scheduled, never becomes Held, and is missing from her pay and from the "Register not marked" list's resolution. Before this package there was no line, only Save. Fix: when `session.status !== 'Held'`, the line says "Not saved yet. Save records the register and marks the lesson held." regardless of `unsavedCount`; keep "N changes not saved yet." for edits and the "Nothing changed" wording only for a Held lesson.

**[Major] 2. After the home's "Mark attendance", the attendance page still shows the lesson unmarked** - `LessonActions.tsx:27-29` links to `/teacher/attendance?session=<id>`; that sheet is opened by GlobalCalendar, whose `closeDrawer` (`GlobalCalendar.tsx:225-229`) refetches only the calendar; `saveAllMutation.onSuccess` (`AttendanceDrawer.tsx:174-180`) invalidates `session-students`, `attendance-proof` and `calendar-sessions`, never `teacher-lessons-on`. The Today list above (TeacherAttendance.tsx:52-65) keeps "Register not marked / Open to mark attendance" for the lesson just saved. The same staleness hits the classroom-tools Attendance card (AttendanceTool.tsx:206 closes without refetch; its counts key is not invalidated either). This is the teacher's most repeated path, and the page then contradicts the save. Fix: in `saveAllMutation.onSuccess` also `invalidateQueries({ queryKey: [DAY_LESSONS_KEY] })` and `["attendance-tool-counts"]` (import the key from `useTodayLessons`). Shared admin file: the lead makes it.

**[Major] 3. A failed home read sits above a calendar that says "Attendance up to date"** - teacher-home-error-1280.png: the ErrorState says "This is not an empty day: the read failed", and further down the Schedule tab shows "0 sessions" and the "Attendance up to date" chip. GlobalCalendar turns its own failed session read into an empty grid (builder's "Needs the lead" 5). On this page the two statements contradict each other, and the false one is the reassuring one. Fix: in `GlobalCalendar.tsx` surface the sessions query's `isError` as an ErrorState with retry and suppress the "Attendance up to date" chip and the session count while it is failed. Shared file: the lead.

**[Major] 4. Admins can now award participation points to any past lesson, dated today in UTC** - `AttendanceDrawer.tsx:593` (the && fix) + `ParticipationPoints.tsx:28-29,41-51`. The fix is syntactically right and teachers are unaffected, but it opens a write path admins never had from here, for any lesson date (admin `canEdit` ignores the window), and the writer stamps `date`/`month` from `new Date().toISOString()` - points for an October lesson land in November's board, and between 00:00 and 07:00 Hanoi time in the previous UTC day. It also passes `filteredStudents` (only the children matching the search box). This was presented as a bug fix; it is a behaviour change on a points write. Fix: ask the owner whether admins should award participation points from the register. Until then either keep the old visible behaviour for admins (`role === "teacher" &&`), or show it to admins only while `window_.isOpen`. Separately (owner ruling, it is a write change): stamp `date`/`month` from `session.date` and pass `students`, not `filteredStudents`.

**[Major] 5. The register's header buttons overflow at 375 px** - teacher-register-375.png, top: "Class report: plan, talk time, each child, transcrip" and "Who's speaking (tap during the recording" run past the sheet edge, their icons cut on the left. `AttendanceDrawer.tsx:347-357` uses `Button ... w-full min-h-12` whose base class is `whitespace-nowrap`. The status file marks the sheet "Phone: yes". Fix: add `h-auto whitespace-normal text-left py-3` to both, or shorten to "Class report" and "Who's speaking" with the detail as a caption under the button.

**[Major] 6. The home shows the focus lesson twice, with two filled primaries** - teacher-home-1280.png: NOW "Movers Sparks 00:46-02:01 [Mark attendance] [Open lesson report]" and directly under it the first timeline row with the same time, class and the same filled "Mark attendance". The disabled "Register opens at 03:21 / 22:51" buttons are filled grey blocks that read heavier than the live action. On a phone (teacher-home-375.png) the duplication costs a full screen before "Needs you". The duplication is not acceptable as built: the brief asks for one primary. Fix: `DayTimeline` takes `focusId` (from `pickFocus`) and renders that row's state and time only, with a quiet "Shown above" or no actions; `LessonActions` renders the not-yet-open register as `variant="outline"` (or a plain caption "Register opens at 03:21") and never as the filled variant.

**[Minor] 7. "Needs you" is below the whole day on a phone** - teacher-home-375.png: with four lessons it starts ~1.6 screens down. `Split phoneOrder="main-first"` (TeacherDashboard.tsx:391). Fix: on phones show a one-line summary under the header ("2 registers to mark · 3 to grade") linking to the aside, or put the aside first when it has anything to report.

**[Minor] 8. Empty day says every register is marked** - teacher-home-empty-1280.png, "Every finished lesson today has its register marked." with no lessons; and "No lessons today" appears twice (header meta and card). TeacherDashboard.tsx:308-312. Fix: `lessons.length === 0` -> "No registers today."; drop the meta line when the card says the same.

**[Minor] 9. Pending-grading count can show its skeleton forever** - TeacherDashboard.tsx:152 `enabled: !!user && teacherClasses !== undefined` and :318 `pendingQuery.isPending ||`. If the classes query ever errors (it will once `fetchAccessibleClasses` checks `error`, as the builder asks), the query never runs and stays pending. Fix: render the classes failure in that row when `classesQuery.isError`.

**[Minor] 10. "Grade homework" and class rows do not land where they say** - TeacherDashboard.tsx:332 (`?tab=grade` not read by TeacherAssignments) and :425 ("Calendar · Roster · Leaderboard" is one link to the default tab). Known to the builder; until P2/P4 add the params, word the row as "Open class".

**[Minor] 11. "Open lesson report" is offered on lessons that have not started** - teacher-home-1280.png rows 2 and 4; LessonActions.tsx:60-67. Fix: omit it for `kind === "upcoming"`, or label it "Lesson plan" if that is what the page shows before a lesson.

**[Minor] 12. Keyboard marking details** - MarkChip.tsx:23-28 ignores modifiers (Ctrl/Alt/Meta+1 set Present and swallow the shortcut); the hint (AttendanceDrawer.tsx:511-513) is shown on touch devices; a change is not announced per child. Fix: return null from `markForKey` when any modifier is down (pass the event); hide the hint under `(pointer: coarse)`; put "{name}: {mark}" into the existing status line after a key press.

**[Minor] 13. "Register marked" can overstate** - lessonState.ts:51-52 maps every `Held` to "Register marked"; the Stars sync sets a lesson Held after marking a single child (`20261104090000_stars_sync_homework.sql:860`). Fix: word it "Held" (with the tick) or check that marks exist.

**[Minor] 14. The 30-second clock re-renders the whole home** - TeacherDashboard.tsx:98-102 holds `now` at page level, so every 30 s the timeline, earnings, video queue and the week calendar re-render. Fix: move the clock into a small hook used by `NowNext`, `DayTimeline` and the needs-you count, or memoize the lower sections.

**[Minor] 15. Date formats and spellings differ** - sheet header `dayjs(session.date).format("MMM D, YYYY")` (AttendanceDrawer.tsx:341) vs "Sunday 29 November" on both pages; "Cancelled" (new) vs "Canceled" (calendar legend, old status badge). Fix: `format("dddd D MMMM")` in the sheet; the calendar legend is a shared file for the lead.

## 5. What is genuinely good and must not be lost

- The register read: one query, same rows, and a failure is an ErrorState with Retry and no Save. This closes a real "everyone Present" data hazard. Keep it exactly.
- `registerWindow.ts`: the old rule moved verbatim and used by both the home and the sheet; the home no longer offers a button the sheet will refuse. The new sentence "The register opens at 22:52, 5 minutes after the lesson starts..." replaces an emoji warning with a reason and a time.
- `MarkChip`: icon + word, Absent red with its word, a stored Late shown as Late, no draw-on animation for the repeated task.
- The try/catch around Save: no unhandled rejection, sheet stays open, failure said in the sheet and by toast, Seal only after success.
- Every home region distinguishes loading, failed and empty; earnings never animate and say "figure unavailable" instead of 0; the "Mark All" that marked nothing is gone.
- `useTodayLessons`: one hook for the home, the attendance page and classroom tools, failure reported; classroom tools' "Now" moved from the browser clock to Bangkok's.

## 6. What I could not judge and why

- The attendance page visually: teacher-attendance-1280.png and -375.png render `AttendanceMarking` ("Today's Sessions", 12-hour times, breadcrumb "Attendance Hub"), which is not `TeacherAttendance.tsx` on this branch (no "Attendance Hub" string exists in `src/`). The lead should re-render `/teacher/attendance` from `aurelia/tch-daily` before this interface is re-scored.
- The register in its editable state, its loading, failed and empty states, the save line, a proof-locked child and the admin view: only the not-yet-open teacher state was rendered.
- Dark mode: no dark screenshot was supplied for any of the three interfaces.
- Motion: judged from code only; NowLine and LiveDot are shared fx components whose reduced-motion handling I did not re-audit here.
- Earnings figures: "figure unavailable" in every screenshot is the preview's (calculate-payroll not stubbed), not the page's.
- Odd lesson times (00:46, 03:16) are the preview data's.
