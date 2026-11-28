# R3-TEACHER-DAILY: The Teacher's Day, round 3 (branch `aurelia/tch-daily-r3`, base `fcd3a550`, plus the lead's `f457b799`)

Reviewer: independent, read-only; not the R1 or R2 reviewer. Code read at the worktree HEAD (`aurelia/tch-daily-r3` is merged; `git diff aurelia/tch-daily-r3 HEAD` touches only `AttendanceDrawer.tsx` (f457b799) and `TeacherPayrollCalendar.tsx` among the files in scope). Corrective diff `git diff fcd3a550 aurelia/tch-daily-r3 -- src/`; before-state `5cf480a9`. Screenshots: `scratchpad\aurelia\review\w\h-*.png`. No database or network service was queried. Motion judged from code, not seen.

## 1. Verdict

- Teacher home: 83/100 - NEEDS REFINEMENT (R1 67, R2 79)
- Attendance page: 70/100 - NEEDS REFINEMENT (R1 64, R2 70)
- Register sheet: 80/100 - NEEDS REFINEMENT (R1 62, R2 77)
- Teacher navigation (sidebar, section tabs): 80/100 - NEEDS REFINEMENT (first score in this review)

Round 3 fixed what R2 asked for: closing can no longer save, the close question focuses "Keep editing", "Needs you" names the open register, "saved" is decided by one sound rule, the sheet opens in 200 ms, "Cancelled" is one spelling. The data path is still byte-identical. None passes: the home has no exceptional category in craft or motion; the attendance page has now gone three rounds without its populated list ever being rendered (both "mixed day" and "empty day" captures show the empty day); the lead's layout fix makes every register row stack on a tablet and desktop, roughly doubling the scrolling of the teacher's most repeated task; the sidebar lights nothing on any URL with a query, including the home's own `/teacher/attendance?session=<id>`.

## 2. Earlier findings: status

### R2

| R2 | Status | Evidence |
|---|---|---|
| Major 1 close question focused Save | **Fixed** | `AttendanceDrawer.tsx:371-372` asks only when `unsavedCount > 0`; dialog `:798-820` has "Close without saving" (outline) and "Keep editing" (filled, focused by `onOpenAutoFocus` `:800-803`; Escape and X = `keepEditing`). No button saves. Not seen rendered (no capture after a change). |
| Major 2 Needs you silent on the open register | **Fixed** | h-teacher-1280.png aside: "2 registers waiting · Movers Sparks (Tue/Thu), finished 01:11, not saved · Mark attendance → · Movers Sparks (Tue/Thu), in progress, open now, not saved · Mark attendance →". h-teacher-375.png: "Needs you: 2 registers waiting · See them" right under the NOW card. `TeacherDashboard.tsx:281-303`, `lessonState.ts:82-86`. |
| Minor 3 pause rows read "Saved." | **Fixed** (by the new rule) | `AttendanceDrawer.tsx:311` saved = `session.status === 'Held'`; rows no longer consulted. `AttendanceTool.tsx` likewise (`status === "Held"`). |
| Minor 4 two links to one page | **Fixed** | One "Lesson report" link in the header (`:479-487`); the photo part no longer repeats it. h-register-unsaved-1280.png top. |
| Minor 5 second filled primary (Take photo) | **Fixed** | Photos folded into `<details>` (`:782-793`); h-register-unsaved-375.png shows "Photos for the lesson report" closed below Save. |
| Minor 6 live region re-reads a long sentence | **Fixed** | Own `aria-live="polite"` span (`:718`), cleared then set after 60 ms (`:252-256`); status line no longer live; failed save `role="alert"`. |
| Minor 7 "Saved." after a Stars partial or a Held set without marks | **Partly** | Accepted by the rule; the line now reads "Saved: the lesson is held. Nothing changed since the register was loaded." (`:740`). Still says "Saved" for a lesson an admin set Held by hand (`manage-session` change-status, `index.ts:243`) or the Stars sync held after one child. |
| Minor 8 phone calendar hides today | **Not fixed** | h-teacher-375.png and h-attendance-375.png: week grid shows MON 23, TUE 24 only; today (SUN 29) is off-screen. GlobalCalendar (lead). |
| Minor 9 "now" three times; function name shown | **Fixed** | h-teacher-1280.png row 4 "In progress · Shown in the card above"; Earnings "This month, from payroll." |
| Minor 10 "Canceled" / "Cancelled" | **Fixed** | h-teacher-1280.png filter chip "Cancelled", h-attendance-1280.png legend "Cancelled struck through", timeline "Cancelled". |

### R1 items still open after R2

| R1 | Status | Evidence |
|---|---|---|
| g / Needs the lead 1: class list cannot report a failed read | **Not fixed** (outside the package) | `src/lib/teacherAccess.ts` has no `error` check at all; the home still detects only "a class of today is missing" (`TeacherDashboard.tsx:155-165`). |
| Attendance page never seen populated | **Not fixed** | h-attendance-1280.png and h-attendance-empty-1280.png are the same empty day ("No lessons today", user "Preview"); the made-up day exists only for the home's user. Third round unseen. |
| Sheet open duration over budget | **Fixed** | `:465` `data-[state=open]:duration-200 data-[state=closed]:duration-200`. |
| Today's lessons read twice on the attendance page | **Not fixed** | `TeacherAttendance.tsx:31` and GlobalCalendar's own query (lead). |
| Owner question: admins and participation points, UTC date stamp | **Open, correctly** | Still `role === "teacher"` only (`:765`); `ParticipationPoints` still receives `filteredStudents` (`:825`). Owner's decision. |

Nothing that R2 passed was made worse, except the register's row layout (Finding 2), which the lead's `f457b799` changed after the corrective round.

## 3. Verified in code

**a. Saving happens only from the sheet's Save button: YES.**
- The only call of `saveAllMutation` is `saveAllAttendance` (`:242-245`), called only by `saveAndSeal` (`:347-355`), called only by the Save button's `onClick` (`:749`).
- X (`SheetPrimitive.Close`, `ui/sheet.tsx:86`), Escape and the scrim go through Sheet `onOpenChange` -> `requestClose` (`:462`, `:373-378`): no changes -> `onClose()`; changes -> the question. Neither saves.
- In-sheet links (Lesson report, Who's speaking) use `leaveTo` (`:381-387`): with changes, the question first, then `closeWithoutSaving` closes and navigates. `LessonPhotoCapture` and `ProofLock` contain no links.
- Reload / tab close: `beforeunload` while `closeNeedsAsk` (`:400-408`), with cleanup. 
- Browser Back, the command palette, or any route change: the sheet unmounts; nothing saves (no effect or cleanup calls the mutation). Changes are lost WITHOUT a question (no data router, so no `useBlocker`); the builder says so. Safe for data, a small loss for the teacher (Finding 9).
- The question: rendered only when `confirmClose`, set only when `closeNeedsAsk` (`unsavedCount > 0` plus editable, loaded, not failed, not saving). A mark changed and changed back gives `unsavedCount === 0` and no question: correct. Focus goes to "Keep editing" (`:800-803`); Escape and the dialog X call `keepEditing`; the Sheet's own Escape and outside-click are ignored while the modal dialog is the top Radix layer. Its two buttons are "Close without saving" and "Keep editing". No button saves.

**b. "Saved" = the lesson's stored status is Held: SOUND, errs to the safe side for teachers, with two "saved but not by a person" cases.**
- Every opener passes the stored status: `useTodayLessons` (`status` column), GlobalCalendar (raw session row), ClassCalendarEnhanced (row `status`), AttendanceTool (`useTodayLessons`).
- Writers of `Held` (grep of `supabase/`): `mark-attendance` after the upsert (`index.ts:309-313`, `.eq('status','Scheduled')`); the Stars sync after writing marks (`20261104090000:860`); the checked D4 paths (`20261114093000:644`, after a pay check); `manage-session` change-status Scheduled -> Held by an admin with a reason (`index.ts:243`, no marks); the 2025 backfills of lessons that had attendance (`20251016044302`, `20251017022007`); `schedule-sessions` only keeps or reverts Held (`:654-664` is an audit diff). The legacy `AttendanceMarking.tsx:220` (Held only 5 min after END) is unrouted (`Index.tsx` TeacherHub).
- Saved but reads "not saved": (1) the Held flip refused (closed payroll month; `heldRefusedText` toasts it); (2) a stale snapshot: `TeacherAttendance` keeps the opened lesson in state and rereads only on close, GlobalCalendar likewise, so reopening within the refetch's few hundred ms shows "Not saved yet" on a saved register. Both ask for a Save that changes nothing. Safe side.
- Not saved but reads "Saved": an admin's manual Held override, and the Stars sync holding the lesson after one child. The teacher then sees "Saved: the lesson is held." over seeded Present rows, no close question, and the lesson leaves "Needs you". The billing effect is nil (Present and no mark bill alike; pay follows Held), so this is a wording overstatement, not a money risk (R2 Minor 7, Finding 7).

**c. The three- (four-) way choice: SAME marks, lock respected, same state shape, fewer taps.**
- Before (`5cf480a9`): tap cycled Present -> Absent -> Excused (`nextStatus`, `attendanceProof.ts`); Late was not choosable; a stored Late (index -1) tapped once became Present and could not come back.
- Now: `MarkPicker` (`MarkChip.tsx:128-211`) offers Present / Absent / Excused, plus Late only while the child's current mark IS Late (`:129`). Late is still not choosable; once changed away it cannot be restored except by closing without saving: identical to before. Keys 1/2/3 never give Late.
- Lock: a locked option is `aria-disabled` and its click returns (`:150-165`); `setMark` refuses Absent/Excused for a locked child again (`AttendanceDrawer.tsx:276-279`). Same rule as `nextStatus`.
- State: `attendance: Record<studentId, status>`, set by `setMark` with the same keys and string values; Save still sends `Object.entries(attendance)` (unchanged block). A stored Late is sent back as Late, as before.
- Taps for a full class (rows seeded Present): Absent 1 tap before and now; Excused 2 taps before, 1 now. At least as fast.
- Gap: clicking a locked option gives no visible and no spoken feedback (the "stays Present" announcement is reached only by keys) (Finding 5).

**d. Save call and proof pre-check byte-identical to `5cf480a9`: YES.** The `saveAllMutation` block extracted from `5cf480a9` and HEAD differs only by four added lines in `onSuccess` (two comments, `invalidateQueries([DAY_LESSONS_KEY])`, `invalidateQueries(["attendance-tool-counts"])`). `saveAllAttendance` identical. `git diff 5cf480a9 HEAD -- supabase/functions/mark-attendance src/hooks/useAttendanceProof.ts src/lib/attendanceProof.ts` is empty. No `.insert/.update/.upsert/.delete/.rpc/invoke` in any added line of the r3 diff.

**e. "Needs you" names an open, unsaved register and nothing else: YES.** `registerWaiting` (`lessonState.ts:82-86`): not Held AND (finished and still Scheduled, OR in progress with `registerWindow` open). Not listed: cancelled, upcoming, in progress before the window opens, Held, unknown statuses. The phone line counts the same `waiting` array.

**f. Participation points: SAME people as at `5cf480a9`: YES.** Before: `admin || (teacher && Button)` inside `canEdit` -> admin nothing, teacher button, others nothing. Now `role === "teacher" &&` inside `canEdit && !loading && !failed` (`:713`, `:765`).

**g. One register-opening rule: YES.** `registerWindow` (`day/registerWindow.ts`, unchanged since r2) is called by the sheet (`AttendanceDrawer.tsx:337`) and by `lessonState` (`:54`), through which the home (NowNext, DayTimeline, LessonActions, Needs you), the attendance page's list and its summary decide. AttendanceTool decides nothing (it opens the sheet). The only other copy is the unrouted legacy `AttendanceMarking.tsx:251-255`.

## 4. Scores

### Teacher home - 83/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One filled button, aligned tabular time column, quiet "Register opens at 03:26" (h-teacher-1280.png); timeline actions sit beneath each row, so five lessons take ~530 px where a right-hand action column (as on the attendance list) would not. |
| Information hierarchy and usability | 15 | 5 | 15 | Within three seconds at 1280 and 375: NOW card with the one action, aside "2 registers waiting" naming each; the phone line sits right under the card. |
| Animation and interaction (from code) | 15 | 4 | 12 | Nothing money-adjacent moves, NowLine only on a live lesson, Seal only on a real drop; competent, not exceptional. Motion judged from code. |
| Functional completeness | 15 | 4 | 12 | Loading / failed / empty in every region (h-teacher-error-1280.png, h-teacher-empty-1280.png); a failed class read still looks like a shorter list (`teacherAccess.ts`, outside). |
| Navigation and discoverability | 10 | 4 | 8 | Links land where they say; "See them" moves focus; "Mark attendance" lands on a URL the sidebar does not light (Finding 3). |
| Responsive behaviour | 8 | 4 | 6.4 | Stacks cleanly; the week calendar at 375 shows Mon and Tue only (R2 Minor 8). |
| Accessibility | 7 | 4 | 5.6 | `aria-current` on the focus row, labelled list, icon + word states, one h1. |
| Performance | 5 | 4 | 4 | No query changed; `lessonState` recomputed several times per 30 s render (cheap). |
| Design consistency | 5 | 4 | 4 | "Lesson held" here, "Saved" on the attendance page for the same lesson state (Finding 4). |

### Attendance page - 70/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Only the empty day rendered again (both captures identical); the rebuilt list (`TodayRegisterList.tsx`) is unseen in a third round. |
| Information hierarchy and usability | 15 | 4 | 12 | Code: waiting first, then running, upcoming, "Done today"; summary sentence answers first (`TeacherAttendance.tsx:68-87`). |
| Animation and interaction (from code) | 15 | 4 | 12 | No entrance; the sheet now opens in 200 ms. |
| Functional completeness | 15 | 4 | 12 | `?session` opened once from today's list, list reread on close, error / empty / loading present. |
| Navigation and discoverability | 10 | 3 | 6 | Upcoming rows say "View class" but open the register sheet (Finding 6); the page lights no sidebar entry and draws no tab strip while `?session=` is in the URL (Finding 3). |
| Responsive behaviour | 8 | 3 | 4.8 | h-attendance-375.png: calendar shows Mon and Tue only; populated rows unseen at 375. |
| Accessibility | 7 | 4 | 5.6 | Whole row one button with a full `aria-label`; cancelled row not a button. |
| Performance | 5 | 3 | 3 | Today read twice (hook and GlobalCalendar). |
| Design consistency | 5 | 3 | 3 | "Saved" vs the home's "Lesson held"; the calendar's own "Attendance up to date / 2 need attendance" chip summarises the same day a second way under the page's own sentence. |

### Register sheet - 80/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The three-way picker is clear (icon + word, chosen raised and ringed), one filled Save; but every row stacks at 1280 with the picker left-aligned and ~140 px dead on its right (h-register-unsaved-1280.png), and the four-way Late row at 375 runs its words together (Finding 8). |
| Information hierarchy and usability | 15 | 4 | 12 | "Not saved yet. Save records these marks and marks the lesson held." above a sticky Save (both captures); only ~8 children per 1500 px screen at 1280 (Finding 2). |
| Animation and interaction (from code) | 15 | 4 | 12 | 140 ms colour change, 200 ms sheet, nothing replays, timers cleaned up. |
| Functional completeness | 15 | 4 | 12 | Saved rule sound; close never saves; states complete; "Saved:" over a lesson held without a person's register; Back loses changes silently. |
| Navigation and discoverability | 10 | 4 | 8 | One "Lesson report" link; links ask first when marks changed. |
| Responsive behaviour | 8 | 4 | 6.4 | 375: name over 44 px marks, "Excused" readable on three-way rows; four-way row cramped. |
| Accessibility | 7 | 4 | 5.6 | Radio group with roving tab stop, `aria-checked`, own live region, dialog focuses the safe action; a click on a locked option is silent (Finding 5). |
| Performance | 5 | 4 | 4 | One read; no extra column. |
| Design consistency | 5 | 4 | 4 | Date and labels match the pages that open it. |

### Teacher navigation - 80/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Nine calm entries, sentence case, icons with words (h-teacher-1280.png); the lit state is not visible in any capture (the harness adds `?screen=`, see section 7). |
| Information hierarchy and usability | 15 | 4 | 12 | "Schedule & attendance" opens Attendance first; Assignments holds Video homework; 9 top entries. |
| Animation and interaction (from code) | 15 | 4 | 12 | Marker glides with `snappy`, `MotionConfig reducedMotion="user"`, zero duration at Off. |
| Functional completeness | 15 | 4 | 12 | Every route lights when it has no query; any query not listed in `alsoOn` lights nothing (Finding 3). |
| Navigation and discoverability | 10 | 4 | 8 | Section tabs with scroll fade, current tab scrolled into view (`SectionTabs.tsx:26-44`). |
| Responsive behaviour | 8 | 4 | 6.4 | 375 header: 44 px menu, title, bell, account (h-teacher-375.png); tab strip scrolls (code). |
| Accessibility | 7 | 4 | 5.6 | `aria-current="page"` in sidebar and tabs, `nav aria-label`, 44 px targets. |
| Performance | 5 | 4 | 4 | Pure matching per render. |
| Design consistency | 5 | 4 | 4 | Breadcrumb "Teacher > Attendance" (h-attendance-1280.png) names no menu entry ("Schedule & attendance"). |

## 5. Findings, most severe first

**[Major] 1. The attendance page's populated list has never been rendered (three rounds)** - h-attendance-1280.png and h-attendance-empty-1280.png are the same empty day, signed in as "Preview"; the made-up five-lesson day exists only for the home's user. Why it matters: the page's whole reason (today's registers in the order they need you, "Done today", one filled label) cannot be judged by eye, so Visual craftsmanship cannot be rated above 3. Fix: in `preview/visual-ux/fixtures.ts` give the `teacher-attendance-page` screen the same teacher and today's five lessons as `teacher` (and keep an empty-day variant); capture at 1280 and 375, light and dark. File: `preview/visual-ux/fixtures.ts` (lead).

**[Major] 2. Every register row now stacks on a tablet and desktop, roughly doubling the scroll of the daily task** - h-register-unsaved-1280.png: each child is ~125 px tall (name line, then the picker), the picker left-aligned with ~140 px empty to its right; eight children fill the screen. `AttendanceDrawer.tsx:673,678` (`f457b799`): name `min-w-[9rem]` + gap + a ~330 px picker = ~490 px, wider than the ~432 px inside a row of a `sm:max-w-lg` sheet, so it always wraps; before, rows were one line. Why it matters: a teacher marks 10-20 children at arm's length on a tablet every lesson. Fix: widen this sheet (`SheetContent` `sm:max-w-xl` or `sm:max-w-2xl`, `:465`) so the name and three marks share one row from sm (Late still wraps); when the picker does wrap, give it `basis-full` so it spans the row instead of hanging left. File: `AttendanceDrawer.tsx` (lead).

**[Minor] 3. The sidebar and the section tabs light nothing on a URL with a query** - `navSections.ts:226-227` `navPathActive` requires `!search` for an item without "?"; Attendance and Home have no `"?*"` in `alsoOn` (`:60`, `:67`). So `/teacher/attendance?session=<id>`, the home's main link (`LessonActions.tsx:33-35`), lights no section and draws no tab strip until the sheet closes and the parameter is dropped. Fix: add `"/teacher/attendance?*"` to Attendance's and `"/teacher/dashboard?*"` to Home's `alsoOn` (or let `navPathActive` ignore query keys an item does not name). File: `src/lib/navSections.ts` (shared: lead).

**[Minor] 4. One state, two words** - the home says "Lesson held" (`lessonState.ts:67`, DayTimeline), the attendance page says "Saved" (`TodayRegisterList.tsx:107`) for the same Held lesson. Fix: one word in both; "Saved" fits the register rule ("Register saved"), so make `lessonState`'s held word "Register saved" and keep the badge text identical.

**[Minor] 5. Tapping a locked mark does nothing visible or audible** - `MarkChip.tsx:162-165` returns before `onPick` when the option is unavailable, so `setMark`'s "stays Present" announcement (`AttendanceDrawer.tsx:277`) is reached only from the keyboard. Fix: call `onPick(mark)` for a locked option too (the register already refuses it and announces), and show the ProofLock's reason inline under that child for a few seconds after such a tap.

**[Minor] 6. "View class" opens the register, not the class** - `TodayRegisterList.tsx:66` labels upcoming and unknown-status rows "View class"; the row's `onOpen` opens the read-only register sheet. Fix: "View register" (or "See who is enrolled").

**[Minor] 7. "Saved:" over a lesson nobody registered** - `AttendanceDrawer.tsx:740` for an admin's manual Held or a Stars-held lesson. Fix: no rule change; word it "The lesson is held. Nothing changed since the register was loaded." (drop "Saved").

**[Minor] 8. The four-way Late row at 375 runs together** - h-register-unsaved-375.png, Bùi Ngọc Khánh: "Present [Late] × Absent ⊖ Excused" with no gap between "Absent" and the Excused icon, "Excused" touching the group's edge. `MarkChip.tsx:144,195` (`px-1.5`, `whitespace-nowrap`, four equal columns). Fix: for four marks below sm use a 2 x 2 grid (`grid-cols-2`), or drop the icons of unchosen options at that width.

**[Minor] 9. Back or the command palette discards changed marks without asking** - known (no data router). Fix when the router allows `useBlocker`; until then nothing.

**[Minor] 10. Phone calendar hides today; today read twice** - R2 Minor 8 and R1 performance, carried; GlobalCalendar (lead): Day or List view under sm, or scroll to today; skip today's rows on the attendance page.

**[Minor] 11. Dead prop** - `DayTimeline.tsx:46` `focusLabel` is accepted and ignored; `TeacherDashboard.tsx:352` still passes it. Remove both.

**[Minor] 12. Home timeline rows are tall** - h-teacher-1280.png: actions sit under the badge in every row. Fix: the attendance list's grid (`sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]`) with actions in the third column from sm, so the day reads in one glance. File: `DayTimeline.tsx`.

## 6. What is genuinely good and must not be lost

- Save is the only write, the close question protects edits without ever saving, and it focuses the action that changes nothing.
- "Saved" decided by the lesson's stored status: one rule, explained in the code, erring toward asking for a Save.
- Needs you lists each waiting register by name with its one action, and the phone gets the same count right under the NOW card.
- The three-way choice: fewer taps than the cycle, icon and word on every option, chosen state readable without colour, keys that respect modifiers and the proof lock, Late neither added nor lost.
- Every region's failure says so (h-teacher-error-1280.png), empty days say what is true.
- The sheet's own 200 ms timing, the photo tool folded out of Save's way, one lesson-report link.

## 7. What I could not judge and why

- The attendance page populated (Finding 1), and the register after a change (the close question), saved, failed, proof-locked or read-only: not captured; judged from code.
- Sidebar and section-tab lit states: the preview adds `?screen=...` to every URL, which by Finding 3's rule lights nothing, so no capture shows them; judged from code.
- The keyboard hint visible at 375 (h-register-unsaved-375.png) is the capture's pointer emulation; the code hides it under `(pointer:fine)`.
- Dark mode of the register and the attendance page: only the home was captured dark (it holds up).
- Motion: from code only.
- Earnings "figure unavailable" and the lessons' odd times are the preview's.

## 8. Blocked outside these files, and the scores with them resolved

- Attendance Visual craftsmanship (3): needs the fixture render (Finding 1, `preview/visual-ux/fixtures.ts`). +4 points if it renders as the code reads.
- Attendance Responsive (3): GlobalCalendar's phone week (lead). +1.6.
- Attendance Performance (3): GlobalCalendar reading today again (lead). +2.
- Attendance Navigation (3): half outside (`navSections.ts`, Finding 3), half inside ("View class", Finding 6). +2.
- Home Functional completeness stays at 4 until `fetchAccessibleClasses` throws on `error` (`src/lib/teacherAccess.ts`, lead).

With those resolved: Teacher home 83, Attendance page 80 (consistency still 3 until Finding 4 is fixed in the package), Register sheet 80, Teacher navigation 80. None reaches its threshold on outside changes alone: the home needs 5s in craft and motion, the register needs Finding 2.
