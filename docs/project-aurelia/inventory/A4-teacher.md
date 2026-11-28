# A4 Teacher portal inventory (Project Aurelia)

Investigation only. Nothing was edited, run or queried. Every claim cites a file; line numbers are from this worktree (branch `claude/project-aurelia-hec-transformation-6d741d`, 29 Nov 2026). Registry: `docs/project-aurelia/registry/A4-teacher.json` (ids TCH-001 to TCH-052; TCH-044 to TCH-051 are A6-owned and TCH-052 is A3-owned, recorded as stubs only).

Scope reminder: recorder, lesson reports, speakers, transcripts, voice-groups screens are **owned by A6** (listed in section 8, not analysed). Teacher payroll is **owned by A3**. The three display boards are excluded from restyling by DESIGN_SYSTEM s.17.

---

## 0. What a teacher meets (summary)

- Shell: sidebar of 9 entries and 17 member pages (`src/lib/navSections.ts:37-80`), shown on `md+`; below `md` a hamburger header (`Layout.tsx:412-494`). A floating Classroom Tools button sits on every page (`Layout.tsx:528`). Ctrl+K palette lists the same 17 pages plus class search (`CommandPalette.tsx:86-175`).
- Home is `/teacher/dashboard` (`Dashboard.tsx:21-22` sends role teacher there; `Auth.tsx:67` lands on `/dashboard`).
- `ROLLOUT_COMPLETE = true` and `OUTSIDE_ROUTES = []` (`src/lib/ivoryScope.ts:23,138`): **every teacher route is under `data-hec-theme="ivory"`**. So "Ivory coverage" below means: does the file still carry raw palette classes or the old non-ivory branch that bypass the tokens. The previous premium pass (brief Part C, K1a) left the page files almost clean: 0 raw-palette hits in TeacherDashboard, TeacherClassDetail, TeacherAttendance, TeacherAssignments, TeacherJournal, TeacherExamReports, TeacherLevelDefense, TeacherLeaderboards, TeacherVocabularyAudit, Vocabulary, Schedule, TeacherVideoDashboard, TeacherStudentWorks.

### Already done by the previous premium pass (do not redo)

| Area | Shipped | Where |
|---|---|---|
| Dashboard C2 | `Arrive` stagger, `Tick` counts, `Seal` "All graded", `NowLine` + `LiveDot` on today's class, countdown in words, `Carry` of class name to class page, `BrassEdge` cards, leaf progress bar, tab marker glide | `pages/TeacherDashboard.tsx` |
| Sidebar C1 | shared `layoutId` marker (`snappy`), 140 ms hover wash, paper-slides-down mobile menu, `NavProgress` | `Layout.tsx:274-306,441-448` |
| Attendance C3 (partial) | `InkCheck` on Present, dash on others, `Seal` "Register complete" via `showSeal`; deliberately NOT built: optimistic marking, Late status, ring (brief C3 "Facts") | `AttendanceDrawer.tsx:482-487,509`, `AttendanceMarking.tsx` |
| Grading C5 | `InkCheck` on just-graded card, graded card exits left, `InkRing` graded/handed-in, `Seal` "All graded" on the last one | `HomeworkGradingList.tsx:249-259,295-303,329-348` |
| In-class C4 | flying point token, radial menu, 6-token cap (see `fx/flight`, `PointFeedbackAnimation`) | `components/teacher/*` |
| Smart Upload C6 | tokens for motion, `LiveDot` / `InkCheck` / `Seal` "All reviewed" | `TeacherSmartUpload.tsx` imports at 40-43 |
| Ivory tokens in pages | Almost all page files and the Layout ivory branch | see counts in section 6 |
| ON HOLD / not buildable | C8 lesson-deck transitions (another session edits daily); C9 teacher milestones (no read-only server answer); journal autosave | brief C6, C8, C9, K1a |

---

## 1. The two questions

### 1.1 Interaction counts from the teacher home (`/teacher/dashboard`)

| Task | Best path | Taps | Evidence / caveats |
|---|---|---|---|
| **Mark attendance for the class happening now** | Dashboard card "Today's class" > **Mark attendance** (opens the register sheet via `?session=<id>`) > **Save All Attendance** | **2** if everybody is present; +1 per Absent child, +2 per Excused (cycle Present > Absent > Excused, `lib/attendanceProof.ts:74-80`) | `TeacherDashboard.tsx:436-444`, `TeacherAttendance.tsx:21-25`, `GlobalCalendar.tsx:195-216`, `AttendanceDrawer.tsx:502-516`. Card shows only a Scheduled lesson today (`:330-334`). The register is read-only until 5 minutes after the lesson STARTS (`AttendanceDrawer.tsx:242-245`) so the card's button works but the sheet says "Attendance can be marked 5 minutes after session starts". No Late status. From any other page: sidebar "Schedule & attendance" lands on **Schedule** not Attendance (`navSections.ts:42-46`, entry opens `members[0]`, `Layout.tsx:123`), so: entry (1) > Attendance tab (2) > tap lesson in week grid (3) > Save (4). Alternate: Classroom Tools button > Attendance card > lesson (`AttendanceTool.tsx`) > Save = 3-4. |
| **Grade the oldest ungraded homework** | Dashboard > Assignments (Quick Actions) (1) > **Grade** tab (2, default tab is Create, `TeacherAssignments.tsx:25`) > **Submitted** chip (3) > go to the **last page** (list is newest-first, 20 per page, `HomeworkGradingList.tsx:94`, `PagedListControls.tsx:6`; up to 4 more taps) > **Grade Submission** > type grade (required) > **Submit Grade** | **6 minimum, about 10 realistic**, and **the oldest may not exist on screen at all**: query is `.order("submitted_at", desc).limit(100)` over graded and ungraded rows together (`:86-95`), so on a busy account an old ungraded submission is cut off silently | Pending Grading tile on the dashboard is not a link (`TeacherDashboard.tsx:591-607`). There is no "grade next" after Submit; the dialog closes (`:147`). |
| **Open today's lesson report** | Dashboard "Mark attendance" (1) > sheet > scroll to **Open lesson report** (2) (also a "Class report" link at the top of the sheet, `AttendanceDrawer.tsx:314-317,532-541`) | **2** for a lesson that is "Scheduled" today. For a lesson already Held (no focus card): sidebar **Class notes & reports** (1, **lands on Journal**, `navSections.ts:50-53`) > tab **Lesson reports** (2) > tap the row (3) | The dashboard agenda rows go to the class page, not the report (`TeacherDashboard.tsx:730`). No report state (draft ready / approved) is shown anywhere on the dashboard. |

### 1.2 Reachable only by URL, command palette, or a buried link

The palette lists only `navSections` members (`CommandPalette.tsx:86-89`), so it adds **nothing** the sidebar lacks apart from class search (`:98-106`).

| Feature | Route | How a teacher gets there today |
|---|---|---|
| Video homework progress (per-student AI vs final scores, parent link) | `/teacher/videos` | **Only** a ghost button "Video homework progress →" under the review queue on the dashboard (`TeacherDashboard.tsx:548`). In no menu, no palette. The queue itself renders `null` when empty (`VideoReviewQueue.tsx:70`) but the link under it always shows. |
| Teacher's own Smart Vocabulary (explore, word bank, practice, fix-it) | `/vocabulary`, `/student/vocabulary` | **NO VISIBLE ENTRY for a teacher.** Route is open to all (`App.tsx:221-222`), shows the student experience and `ClassSelectorModal`. Likely unintended; the teacher's vocab view is "Vocabulary audit". |
| Teacher hub (old home with `AttendanceMarking` + `AssignmentUpload` + week calendar) | `/` | **NO VISIBLE ENTRY.** `Index.tsx:46-92` renders it for a teacher and family; `ivoryScope.ts:129` lists it. Duplicates the dashboard; still uses `PageHero variant="glacier"` (old look). |
| Class page | `/teacher/classes/:id` | Only the dashboard's "My Classes" cards, an agenda row, or palette class search. No menu entry, no class list for teachers (`/classes` is admin-only, `Classes.tsx:25`; the "No Access" page links to `/classes`, `TeacherClassDetail.tsx:213`, which then refuses a teacher). |
| Class board in its own window | `/board-window/:classId` | Buttons "New window" in the leaderboard (`ClassLeaderboardShared.tsx:318`) and classroom tools (`LeaderboardTool.tsx:133`); window opened by `openClassBoardWindow`. No direct menu. Fine by design. |
| Match transcripts / speakers / phone mic | `/transcript-matching`, `/teacher/speakers/:id`, `/teacher/recorder/phone` | A6 owned. Only links inside other screens (`LessonRecord.tsx:61`, `AttendanceDrawer.tsx:324`). |
| Lesson monitor | `/teacher/lesson-reports` | Pilot class teachers only (`navSections.ts:55`, `pilotOnly`); A6. |
| `/class-report/:sessionId` | redirect | `App.tsx:72,190`: a legacy link target, kept alive by `AttendanceDrawer.tsx:316`. |
| Level Defence page | `/teacher/level-defense` | In the sidebar section "Class notes & reports" tab strip only (no own sidebar row). Fine. |
| Voice points | none (a panel) | Only inside Classroom Tools (`ClassroomToolsLauncher.tsx:85`) or the status pill event. |
| Reading Theory score entry, bulk points, economy settings | dialogs | Only inside other screens. |

Not by URL only but note: **"Edit profile"** is a dialog on the dashboard (`TeacherDashboard.tsx:529-537,929-938`); there is no teacher profile page (`/teachers/:id` is admin, `App.tsx:161-162`). Banking info is in A3's payroll page.

---

## 2. Teacher shell

### 2.1 Layout sidebar branch (TCH-040), `src/components/Layout.tsx` (533 lines)
- Does: ivory sidebar (collapsible 56/16, one entry per section), mobile hamburger menu, desktop top bar, `SectionTabs` above each page, Classroom Tools FAB.
- Reach: automatic. Collapse state `localStorage "sidebar-collapsed"` (`:44,99-102`).
- Data: `useAuth`, `useIdentity`, `useMyPilotClasses` (a query on every teacher page, `:67`), `useCheckProblems(role==="admin")` (disabled for teachers).
- States: no loading state; `if (!user) return children` (`:105`).
- Phone: sidebar `hidden md:flex` (`:204`); mobile header shows page title, bell, change-password, user menu; menu items are `Button`s, targets fine. No bottom navigation, so the daily trio (Attendance, Assignments, Reports) is two taps deep on a phone (hamburger, entry).
- Ivory: partial. 18 raw-palette hits, **all in the non-ivory branch** (`:219-226,308-336,384-405`: conic gradient logo, `bg-gradient-to-r from-blue-600/15`, `glass-sm`, `backdrop-blur-xl`, `icon-glow`). That branch is unreachable under `ROLLOUT_COMPLETE` (only tests, the offline screen and print copies use it). Dead code worth deleting in one pass.
- Problem: sidebar entry opens the section's **first member** (`:123`): "Schedule & attendance" opens Schedule, "Class notes & reports" opens **Journal**, "Student work" opens My student works, "Teaching materials" opens Resources. Nothing remembers the last tab.
- Shared by every role. A shared file.

### 2.2 `navSections.ts` + `SectionTabs.tsx` (TCH-041)
- Does: one definition for sidebar, tab strip and palette. Strip is `<nav><ul><Link>` with `aria-current`, `min-h-[44px]`, `overflow-x-auto` (`SectionTabs.tsx:20-46`), shown only when a section has 2+ members.
- Ivory: full for ivory; one legacy `border-blue-600` branch (`:35`), dead.
- Gap: the strip is the only way to move between "Lesson reports", "Level Defence", "Exam reports" and "Journal"; on a phone it scrolls sideways with no cue (no fade, no chevron).
- Shared (admin uses the same file). `ADMIN_GROUPS` is also here: edits to `TEACHER_GROUPS` conflict with whoever edits admin nav.

### 2.3 Command palette (TCH-042), `CommandPalette.tsx`
- Does: Ctrl/Cmd+K; pages, class search for teachers (students search is admin-only, `:99-101`). Hint text "Press Ctrl+K anywhere" is the only discovery (`:178-183`); there is **no visible button** to open it on a phone, but `AdminTopBar` has one (`OPEN_GENERAL_PALETTE_EVENT`).
- Class search query `queryKey ["palette-search", query, role]` runs for **every active class in the school** (`classes.ilike(name)`, `:102`), not just the teacher's; RLS probably filters but a teacher can be offered a class page that says "No access".
- Ivory: partial: 3 legacy icon colours in the non-ivory branch (`:134,152,180`).

---

## 3. Dashboard and class surfaces

### 3.1 Teacher dashboard (TCH-001), `pages/TeacherDashboard.tsx` (941 lines)
- Does: today's class card with Mark attendance, profile hero, video review queue, privacy toggle, 5 stat tiles (Sessions, Active Classes, Pending Grading, Earned, Projected), My Classes cards, Today's Agenda, Quick Actions (Attendance, Assignments, Journal, Payroll: the same four sidebar items), a Schedule/Leaderboards tab pair.
- Reach: sidebar "Dashboard", `/dashboard` redirect, logo path.
- Data (all in the browser, as the signed-in user): `teachers`/`teaching_assistants` (`:113-139`), `sessions` today (`:145-171`), `sessions` future for class list (`:173-211`), **three chained reads for Pending Grading** (`sessions` all-time > `homeworks` by class > `homework_submissions` count, `:213-250`), edge function `calculate-payroll` on every load (`:279-290`), realtime channel on `sessions` (`:295-317`).
- States: loading none (tiles show `0` while loading: `todaySessions ? ... : 0`, `:569,584,603`: a loading teacher sees "0 Pending Grading", then the number); empty yes ("No sessions today", "No active classes"); **error missing**: no query reads `error`; failures read as 0 / "No sessions today". Payroll failure shows "figure unavailable" correctly (`:293`).
- Speed: slowest page a teacher opens first. Queries run in series per hook; `sessions.select("class_id").eq("teacher_id")` is **all time with no limit** at `:226-229`, which PostgREST caps at 1000 rows by default, so for a long-serving teacher some classes silently drop out of "Pending Grading". The Leaderboards tab mounts a full `ClassLeaderboardShared` per class at once (`:887-908`).
- Save feedback: n/a (read), Edit Profile dialog saves in `TeacherProfileEdit`.
- Keyboard: Today's Agenda rows are `div onClick` (`:728-731`), not focusable; inner buttons are. Pending tile not interactive.
- Ivory: full (0 raw hits). Uses `pressable`, `Arrive`, tokens.
- Phone: 2-column stat grid, cards stack, buttons `w-full sm:w-auto`.
- Duplicates: Quick Actions vs sidebar; Leaderboards tab vs `/teacher/leaderboards` vs class page tab vs Classroom Tools Board; profile hero vs `TeacherProfileEdit`.
- Improvements (no new data): (1) make Pending Grading a link that opens Assignments on the Grade tab with the Submitted filter pre-set and oldest first; (2) replace the four Quick Actions with what the teacher needs now: "Open lesson report" for the lesson just held and "Grade next" (both are known from data the page already reads); (3) use `fetchAccessibleClasses` / a shared hook for the class list so the page makes one class read, not three, and stops hitting the 1000-row cap.
- Risk: money (Earned/Projected via `FinancialPrivacy`).

### 3.2 Today's class card + Today's Agenda (TCH-002)
- Embedded in 3.1. Card picks the ongoing Scheduled lesson, else next, else a cancelled notice (`:328-341`). "Mark All" button in the Agenda header goes to `/teacher/attendance` and **marks nothing** (`:714-718`): wrong label.
- Improvement: rename "Mark All" to "Open attendance", or remove it (the card does the job).

### 3.3 Edit Profile dialog (TCH-003), `TeacherProfileEdit.tsx`, `TeacherProfilePictureUpload.tsx`
- Reach: dashboard hero "Edit Profile". `DialogContent` has no `data-hec-theme` (not needed: attribute is on `<html>`).
- Not analysed in depth (188 + 153 lines). Ivory: full (0 hits).

### 3.4 Video review queue widget (TCH-004), `video-homework/VideoReviewQueue.tsx`
- Does: videos waiting for review, oldest first (`order submitted_at ascending`, `:19`), refetch every 30 s, opens `VideoReviewDialog` > `VideoReviewPanel` (508 lines).
- States: loading yes (spinner), empty = render nothing, error = render nothing (`:70`, and `retry:false`). A teacher cannot tell "none waiting" from "failed to load".
- Ivory: queue full; `VideoRecorder.tsx` (13), `VideoReport.tsx` (4), `VideoHomeworkSubmission.tsx` (4) are the student side and carry raw classes (not teacher scope; note for the student agent).
- Improvement: show an error line instead of nothing.

### 3.5 Teacher class page (TCH-005), `pages/TeacherClassDetail.tsx` (323 lines), route `/teacher/classes/:id`
- Does: tabs Calendar (`GlobalCalendar` for the class), Roster (monitor, names, `BulkReportExport`, `CefrDraftsCard`), Leaderboard (`ManualPointsDialog` + `ClassLeaderboardShared`), Materials (a static "No materials yet, go to Assignments" card), Settings (`ClassBoardSettings`, `ClassEconomySettings`). `LiveEngagementHUD` always on top.
- Reach: see 1.2.
- Data: access test in the browser (`:75-150`) mirrors `is_teacher_of_class` (3 sequential queries before anything renders); roster; realtime on enrollments.
- States: loading yes (`PageLoading` with cached class name for Carry, `:184-197`), empty roster implicit, no-access screen with Contact Admin (`:200-227`, server-worded), **error: `roster` error is thrown but no error UI**.
- Weak: **Materials tab is a dead end**: it never lists anything, it only points elsewhere (`:298-312`). Roster is a plain list of names, not a link to anything (no attendance history, no per-child page for teachers).
- Ivory: full. Phone: `TabsList h-auto flex-wrap` fine.
- Improvement: replace Materials with the class's homework list (data already used by Assignments) or delete the tab; add a "Today" strip at the top: Mark attendance, Open report, Award points.
- Duplicates: `GlobalCalendar` appears here, on `/schedule`, on `/teacher/attendance`, in the dashboard tab, and on `/`.

### 3.6 LiveEngagementHUD (TCH-006), `components/teacher/LiveEngagementHUD.tsx` (271 lines)
- Shown on every class page, "always visible during class" (`TeacherClassDetail.tsx:239-242`), not only when a lesson runs. Not analysed in depth; check it renders a calm state when no lesson is live.

---

## 4. Daily-task screens

### 4.1 Schedule as a teacher sees it (TCH-007), `pages/Schedule.tsx`
- Heading "My Schedule", `GlobalCalendar role="teacher"` (week default). Sidebar "Schedule & attendance" > first tab.
- Calendar read: sessions by visible range, teacher resolved in the browser by `teachers` then `teaching_assistants` > all session ids (`GlobalCalendar.tsx:135-162`), so a TA's query ships a list of every session id they ever had into an `.in("id", ...)` URL (can exceed URL limits for a long-serving TA).
- States: loading yes (`isLoading` prop), empty yes, error **missing** (a failed query shows an empty grid).
- Interaction: click a lesson > `AttendanceDrawer`. Drag-to-reschedule is admin-only (`:356`).
- Ivory: full for Schedule.tsx; `components/calendar/**` has 11 hits in `lib/calendarStatus.ts` (category colours, allowed by DS s.18 end note until a category palette exists).
- Phone: `PremiumCalendar` uses `useIsMobile` (icon-only view buttons, `:375`).
- Duplicate: `/teacher/attendance` is the same component (4.2).

### 4.2 Attendance page (TCH-008), `pages/TeacherAttendance.tsx` (28 lines)
- It is `GlobalCalendar role="teacher" initialSessionId`. The page title is Attendance but it is a calendar; the real task happens in the sheet. The list view of `PremiumCalendar` is the nearest thing to "today's classes". Reach: sidebar tab; dashboard buttons with `?session=`.
- Improvement: default this page to **today's list** (the register queue), not the week grid.

### 4.3 The register sheet (TCH-009), `components/admin/class/AttendanceDrawer.tsx` (588 lines; admin-shared)
- Does: one row per enrolled child with a status chip, search, Save All, participation points, link to class report, Who's speaking (today only), photo capture for the report, admin-only swap teacher / TA presence.
- Data: enrollments, then **one `attendance` query per child in `Promise.all`** (`:89-103`: 25 children = 25 round trips before the list shows), TAs, active teachers list (all teachers, even for a teacher), `useAttendanceProof`.
- States: loading **missing** (the list is empty until all queries return; no spinner, no skeleton), empty missing (no "no children enrolled"), error: save error toasts and resets marks to what the register holds (`:167-172`, good).
- Save feedback: waits for server (`mark-attendance` edge function, `:147`), closes the sheet on success (`:211-214`), Seal via `showSeal`. Proof-locked children keep Present with a lock note (`ProofLock`). Brief C3 says do not make it optimistic: respect.
- Keyboard: chips are real `button`s with the focus ring (`:471-489`); no shortcuts, no "all present / next child" key, cycle needs 1-2 taps per child.
- Bug: `{role === "admin" || role === "teacher" && (<Button>Add Participation Points</Button>)}` (`:518-527`): operator precedence makes the admin case evaluate to `true` and render nothing, so **admins never see the button**; teachers do. (Admin-owned file; report to the admin agent.)
- Ivory: full ivory branch; non-ivory branch is dead code. Raw hits 0 in the ivory branch.
- Phone: `SheetContent w-full sm:max-w-lg`. The class-report and speaker buttons are `min-h-12`; the Lesson report section sits below the full register, so on a phone "Open lesson report" is a long scroll away from the top.
- Improvements: (1) one query for all marks (`attendance` `.eq(session_id)`), not N; (2) loading skeleton + empty state; (3) put the "Lesson report" button directly under the Save button.
- Risk: money (attendance drives billing and payroll holds per AGENTS.md).

### 4.4 `AttendanceMarking.tsx` (TCH-010), legacy register
- Imported only by `pages/Index.tsx:6` (the `/` hub). Older toggle-and-save register with a "Cannot mark until 5 minutes after the lesson ENDS" rule (`:247-260`), which **contradicts** the live rule (5 minutes after START, `AttendanceDrawer.tsx:242-245`). Teachers who land on `/` get different rules from the dashboard path. Retire together with `/` (TCH-011).

### 4.5 Teacher hub `/` (TCH-011), `pages/Index.tsx`
- No visible entry (see 1.2). Legacy `PageHero variant="glacier"`, welcome copy, AttendanceMarking, AssignmentUpload, GlobalCalendar. Family uses the same file. Candidate: redirect teacher role from `/` to `/dashboard` and delete the teacher branch.

### 4.6 Classroom Tools Attendance card (TCH-012), `classroom-tools/AttendanceTool.tsx`
- Day-stepper list of lessons with present/absent tallies, opens `AttendanceDrawer`. Fine; it already fixed N+1 for tallies (header comment). The drawer's own N+1 remains.

### 4.7 Assignments (TCH-013), `pages/TeacherAssignments.tsx`
- Tabs Create / Calendar / Grade, class selector shared across tabs, status chips on Grade.
- Reach: sidebar "Assignments", dashboard Quick Action.
- Defaults to **Create**, though grading is the repeated task (`:25`).
- Ivory full (0 hits). Phone: tabs `grid-cols-3`, chips `min-h-hec-target flex-1`.
- The status filter state (`statusFilter`) resets on navigation; nothing persists.

### 4.8 Assignment creation (TCH-014), `components/teacher/AssignmentUpload.tsx` (564 lines)
- Form + list of existing homeworks with edit dialog (`EditHomeworkDialog`, 198) and offline grade (`GradeOfflineDialog`, 316). States: loading yes, empty yes, error: `isError` read for teacher lookup; file limit 5 MB with toast (`:245`). Save is toast-after-server. Large; not read line by line.
- Duplicates: also rendered on `/` (Index).

### 4.9 Assignment calendar (TCH-015), `components/assignments/AssignmentCalendar.tsx` (372)
- Read-only calendar of due dates; the page copy says "Click on any date to view assignment details" (`TeacherAssignments.tsx:63`). Class selector `components/assignments/ClassSelector.tsx` (94) vs `components/schedule/ClassSelector.tsx` (128): two class pickers with the same name.

### 4.10 Grade tab + grade dialog (TCH-016), `components/teacher/HomeworkGradingList.tsx` (561)
- Does: paged cards (20), status filter and class filter from the page, "Grade Submission" dialog (free-text grade, points 0-100, feedback), "Reverse Early Bonus (-5 XP)".
- Data: teacher class ids from **all-time sessions** (`:58-63`, same 1000-row cap), then `homework_submissions` with `limit(100)` newest first.
- States: loading = plain text "Loading submissions..." (`:270`), empty yes with distinct copy, **error swallowed**: `const { data } = await ...; return data || [];` (`:86-97`) so a failed read says "No submissions yet".
- Save: waits for server; success closes the dialog, toasts, invalidates board caches; error toasts and keeps the dialog (`:139-155`). Not optimistic (brief C5 says no Save button that stays: fine).
- Weak: **Reverse Early Bonus** sits directly under Submit in the same dialog, styled `destructive-quiet`, **no confirmation**, writes a -5 point row, and its three writes ignore `error` (`:172-198`): a partial failure leaves the reward marked reversed with no compensating point row. Money-adjacent (points on boards), not tuition.
- Missing for a daily task: sort oldest first, "Grade next", Enter to submit, remembering the last grade scale, count of ungraded per class, a way to see the child's work without the dialog (the text shows `line-clamp-3`, `:383`).
- Keyboard: Radix dialog; the grade `Input` has focus order Grade > Points > Feedback > Submit; no Enter-to-submit on a single-line input.
- Ivory: 0 hits; but uses emoji as icons in the card (`📚 📅 💬`, `:355,362,406`) which DS s.16 forbids (emoji only in child content). A "✓ Graded" and "⏳ Submitted" glyph in the badges (`:283,286`).
- Improvements: (1) oldest-first with "Grade next" jump; (2) fetch only ungraded for the main view, no 100-cap; (3) confirm + error-check on Reverse.

### 4.11 `components/teacher/HomeworkGrading.tsx` (TCH-017), DEAD
- 572 lines, imported by nothing (Grep for `teacher/HomeworkGrading` and `from "…/HomeworkGrading"` is empty). Brief C5 says "leave it"; it is the superseded grading UI. Safe to delete in a cleanup package.

### 4.12 Journal (TCH-018), `pages/TeacherJournal.tsx` > `TeacherJournalViewEnhanced.tsx` (219)
- Tabs Student Journals / Class Journals / Private Journals with a student and class picker; reads through `JournalViewer`/`JournalList`. Autosave absent (brief C6, not changed). Sidebar default landing of the "Class notes & reports" section.
- `components/teacher/TeacherJournalView.tsx` (135 lines): **DEAD**, superseded by Enhanced; imported nowhere (TCH-019).
- States: loading/empty partly; error toast on the two pickers.

### 4.13 Exam reports (TCH-020), `pages/TeacherExamReports.tsx` > `exam-reports/TeacherExamReportsSection.tsx` > `ExamReportsManager.tsx` + `ExamReportEditor.tsx` (322)
- Does: a list of exam reports per class, new/edit/delete. Wrapper re-derives teacher class ids from **all-time sessions** (`TeacherExamReportsSection.tsx:19-47`), 3 reads, again with the 1000-row risk. States: loading spinner (`text-muted-foreground`, not ivory token, `:62`), empty ("No exam reports yet"), error toast on delete only.
- Ivory: 2 raw hits in `StudentExamReportsTab.tsx` (student side) and `text-muted-foreground` bridge usage. Delete flow: toast; confirm not checked.

### 4.14 Level Defence (TCH-021), `pages/TeacherLevelDefense.tsx` (15 lines) > `admin/tabs/LevelDefenseTab.tsx scope="teacher"`
- Thin wrapper over the admin tab. Teacher tab strip entry only. The tab file is admin-owned; do not edit from the teacher package.

---

## 5. In-class tools and points

### 5.1 Leaderboards page (TCH-022), `pages/TeacherLeaderboards.tsx` (268)
- Standard (class board + `ManualPointsDialog` + `ClassLeaderboardShared`) and Live (auto-selects when a lesson is running, polls active sessions every 30 s, `:52`). Class list `fetchAccessibleClasses` (good, shared helper).
- States: loading yes (text), empty yes, error missing for the session poll.
- Live-mode toggle is disabled outside a lesson with a keyboard-reachable tooltip wrapper (`:174-206`, good). Live mode auto-flips on load (`:64-68`) and back with a toast when the lesson ends (`:115-126`).
- Time calc uses the **browser's** local time (`new Date().toTimeString()`, `:41`; `endDate.setHours`, `:87`) not Asia/Bangkok like the register (`dayjs.tz` in the drawer): wrong if the laptop is not on Vietnam time.
- Ivory: full.

### 5.2 Live assessment grid (TCH-023), `components/teacher/LiveAssessmentGrid.tsx` (739) + `AssessmentStudentCard.tsx` (350) + `RadialSkillMenu.tsx` (214) + `SkillButton.tsx` (129) + `PointFeedbackAnimation.tsx` (172)
- Does: tap a child, radial/panel of skills, award +/- points; bulk mode selects many; Escape closes (`:523-531`).
- Data: enrollments (end_date open), attendance for the session, today's `point_transactions`.
- States: loading text "Loading students..." (`:251-257`), empty yes, error: query error thrown, no UI; award error toasts "Failed to award skill" with an error sound (`:200-204`).
- Save feedback: waits for the server (`awardPoints`) then plays the token flight and sound; not optimistic, so on a slow network the child sees nothing for the length of the round trip. Brief C4 wants "travels from the tapped skill ... inside 420 ms" and still waits.
- Keyboard: Escape only; cards are click targets.
- Ivory: `cn(... ivory ? ... : ...)` dual branches throughout (old branch dead); 1 raw hit per file.
- Phone: grid 2 columns up; panel position helper `pickAutoPosition(isMobile)`.
- Weak: enrollments filter is `end_date.is.null or > today`, which ignores `start_date` (a future-dated enrolment appears) unlike the register.

### 5.3 Points dialogs (TCH-024), `shared/ManualPointsDialog.tsx`, `BulkPointsDialog.tsx`, `EconomyActions.tsx`, `ReadingTheoryScoreEntry.tsx`
- ManualPointsDialog: a Sheet with category (skill, behaviour, homework, correction, reading theory), student, points, notes; used on the dashboard, class page, leaderboards page. States: students loading flag, toast results. Raw hits 2-3 each (small).
- Points writes go through `lib/pointsHelper.ts` `awardPoints`. Not read; money-adjacent only for school economy.

### 5.4 Display boards (TCH-025), excluded
- `leaderboard/StarBoard.tsx` (1675), `HighScores.tsx` (1924), `NightLeague.tsx` (1525), `StyledClassBoard`, `BoardFrame`, `BoardStylePicker`, `ProjectedBoard`, `restPaging`. Entry: `ClassLeaderboardShared.tsx` (toggle between the awarding view and class view, "New window"). DS s.17: not restyled; no `data-hec-theme` on the board root.
- Observation only: `BoardErrorBoundary.tsx` exists; boards take a loading state (`ClassLeaderboardShared.tsx:253`). Readability/accessibility notes: (1) check body text sizes at 3 m viewing distance (not measured here), (2) never rely on colour alone for rank, (3) `prefers-reduced-motion` handling is the boards' own (not audited). No restyling proposed.
- `shared/PodiumBoard.tsx` has 45 raw-palette hits (the podium is used by the boards; treat as board canvas, not restylable).

### 5.5 Class board window (TCH-026), `pages/ClassBoardWindow.tsx` (38)
- Pop-up route `/board-window/:classId`, `fixed inset-0 bg-background` with `ProjectedBoard` and `VoiceAwardOverlay remote`. `bg-background` is bridged by the ivory attribute on `<html>`: **it changes colour with the app theme and dark mode** while the board has its own palette; DS s.17 asks that the board root opts out (decision deferred "with the pixel diff as the gate"). Flag for the owner, not for restyle.

### 5.6 Classroom tools launcher (TCH-027), `classroom-tools/ClassroomToolsLauncher.tsx` (336)
- Does: floating button on every staff page; a sheet with 14 tool cards (Timer, Dice, Number, Music, Spinner, Coin, Voice (traffic light), Chime, Noise, Voice points, Teams, Attendance, Board, Ask AI), jump chips at the top, lazy chunks, deferred data tools.
- Keyboard: none for opening (the FAB only). A ringing timer turns the FAB into a stop button (`:181-192`) and opens the panel.
- Ivory: **partial**: `studio-*` classes and a full non-ivory branch (11 hits in the launcher, 17 in `studio/tokens.ts`, 14 in `StudioKit.tsx`, 10 in `WheelSpinner`, 10 in `BackgroundMusic`). Under `ROLLOUT_COMPLETE` the ivory branch always runs, so those are dead branches, but `StudioKit`/`tokens` define the cards the tools use.
- Weak: the label "Voice" on the traffic-light tool (`:82`) collides with "Voice points" (`:85`); a teacher scanning chips sees two voices. `Number` for random-number picker is vague.
- Phone: `w-full` sheet, chips scroll.
- The FAB sits bottom-right at `z-40`; on the lesson deck it jumps to `z-60` (`:198`).

### 5.7 Individual tools (TCH-028): `VisualTimer` (260), `DiceRoller` (258), `RandomPicker`+`CoinFlip` (208), `BackgroundMusic` (321) + `generativeMusic.ts` (471), `WheelSpinner` (312), `TrafficLight` (136), `FocusChime` (78), `NoiseMeter` (167), `TeamMaker` (395), `LeaderboardTool` (230), `AttendanceTool`, `VoiceAwardTool`, `AssistantTool`
- Context-based (`TimerContext`, `NoiseMeterContext`, `VoiceAwardContext`) so timer and noise keep running when the panel closes; the FAB badges show remaining time / noise level (`:219-246`).
- States: tools are self-contained; data tools show a pulse skeleton while `Deferred`. Error states: minimal.
- Ivory: tools use studio kit (see above). Sounds go through `soundManager` (J3: classroom chords play unless switched off).

### 5.8 Voice points (TCH-029), `classroom-tools/VoiceAwardTool.tsx` + `voiceAward/*` (VoiceAwardOverlay 384, VoiceEnrolDialog 373, VoiceAwardCard 137, StatusPill 51)
- Does: "HEC add 30 stars to Potato" (AGENTS.md): on-device wake word (5 enrolment samples) + voiceprint; Gemini parse server-side; teacher confirms after a 3 s cancel window. Status pill opens the panel (`OPEN_VOICE_TOOL_EVENT`, `ClassroomToolsLauncher.tsx:162-169`).
- Entry: Classroom Tools sheet only, and only when `voiceAllowed` (`:160-161`). Unproven in a real class (memory note).
- Risk: **biometric** (voiceprint in the browser's IndexedDB; never uploaded). Do not alter enrolment flows in restyle work; touch only tokens.
- Ivory: 2 raw hits in `VoiceEnrolDialog`/`VoiceAwardCard`.

### 5.9 Teacher monitor / economy settings (TCH-030), `SetMonitorControl.tsx` (120), `ClassEconomySettings.tsx` (160)
- On the class page Roster/Settings tabs. `SetMonitorControl` upserts `class_monitors` with an update-or-insert pair (race possible). Raw palette 0. Loading flag present.

---

## 6. Teaching materials and student work

### 6.1 Resources (TCH-031), `pages/TeacherResources.tsx` (407) + `resources/ResourceUploadDialog.tsx` (752) + `ResourceCard.tsx` (225)
- Library with search, Bloom/PYP filters, upload dialog, delete confirm (`AlertDialog`), download/open through `getResourceSignedUrl`, `openHttpUrl`. States: loading yes (`:206`), empty yes with two copies, error toasts. Ivory: 1 hit (`text-white` on a coloured file tile, `:236`). `usePagination` exists.

### 6.2 Vocabulary audit (TCH-032), `pages/TeacherVocabularyAudit.tsx` (499)
- Read-only monthly audit by class and month, class totals and per-student drill-down. Loading yes (`Loader2`), empty yes, error: states handled in the loader (not fully verified). Month nav with `disabled` on future. Ivory 0. **Query is fetched with `useEffect` + local state, not React Query** (`:161-192`): no caching, refetch on every month flip.

### 6.3 Teacher's Smart Vocabulary page (TCH-033), `pages/Vocabulary.tsx` at `/vocabulary`
- Student-oriented page; teacher has no entry (see 1.2). Mark "legacy / reachable by URL".

### 6.4 Flipbooks (TCH-034), `pages/TeacherBooks.tsx` (916) - HIGH CONFLICT RISK
- Tabs Present / Lesson Decks / Manage. Present = the class flipbook in an iframe (`bg-black` frame by design, `:627-639`; page-box and decks' buttons move the `#p=` index, AGENTS.md). Manage = paste URLs and offsets. Loading yes (`hasLoadedRef`), empty "No books added yet." Raw hits: 5, all the black frame and overlay (intended).
- Brief C8: ON HOLD. Another session edits these files daily.

### 6.5 Lesson decks (TCH-035), `components/lessonDecks/**` (3019 lines) + `src/content/lessonDecks/**` - HIGH CONFLICT RISK
- `LessonDecksPanel` (571), `DeckPlayer` (516), `SlideView` (809), `PlaysTab` (281), `MediaBar` (169), `LabParts`, `WeekHomework`, `HomeworkGuide`. 117 raw-palette hits (SlideView 56, DeckPlayer 21) because slides are a projected display surface with their own tints. Deck shared writer rule: `src/content/lessonDecks/index.ts` and `src/lib/lessonDecks/types.ts` are session-lead only (AGENTS.md). **Do not touch** in any package until the owning session agrees; at most a read-only readability note (slide text size at the back of the room).
- "Set in app" homework and talk go only to Present/Late children (AGENTS.md); do not change.

### 6.6 Plays (TCH-036), `PlaysTab.tsx` + `content/lessonDecks/plays/**` - HIGH CONFLICT RISK. Same rule.

### 6.7 Language support (TCH-037), `pages/TeacherLanguageSupport.tsx` (100) + `language-support/SetEditor.tsx` (353), `PictogramPicker`, `PictureStrip`
- Set list + editor; phone shows list or editor, not both (`hidden md:block`). Loading, empty and a "not switched on yet" error state exist (`:46-57`). Uses `truncate` on a set title (`:63`: DS s.13 concerns names; a title is allowed). ARASAAC licence open question stays (AGENTS.md).

### 6.8 Smart Upload (TCH-038), `pages/TeacherSmartUpload.tsx` (1298)
- OCR cockpit: Student Work and Vocab Scan tabs, upload to class and student, review queue with approve/reject, team work, link add, AI feedback draft (staff only), rescan. Many toast-after-server steps; loading for classes and roster; empty text present; errors toast with a description. 1300 lines in one file: hard to restyle safely; split before any visual change. 2 raw hits.

### 6.9 My student works (TCH-039), `pages/TeacherStudentWorks.tsx` + `gallery/StaffWorkGallery.tsx`
- RPC `teacher_work_gallery`; approve children's shares. Page 0 hits; role `teacher` only (admin has its own route).

### 6.10 Video homework progress (TCH-043) see 1.2 and 3.4: `pages/TeacherVideoDashboard.tsx` (141)
- Students with videos grouped, search, parent link button (creates and copies a `/watch/<token>` URL, `:59-80`), opens the review dialog. Loading yes, empty yes ("No video homework yet."), **error shown as empty** (`data=[]` on error). Query pulls **1000 rows** of submissions then groups in the browser (`:40`). Ivory 0.
- Video rubric editor `VideoRubricEditor.tsx` (180) reached from the assignment create flow (not verified); `ShareVideoButton`, `ClassVideoWall` are student-side.

---

## 7. Duplicated and dead

### Duplicates
| What | Where | Canonical |
|---|---|---|
| "Which classes does this teacher teach" re-derived from all-time sessions | `TeacherDashboard.tsx:226,196`, `HomeworkGradingList.tsx:59`, `TeacherExamReportsSection.tsx:19-47`, `AssignmentUpload.tsx:~125`, `GlobalCalendar.tsx:135`, `AttendanceTool`, `TeacherVocabularyAudit.tsx` | `lib/teacherAccess.ts` `fetchAccessibleClasses` (roster + current cover, matches `is_teacher_of_class`); a shared hook is missing |
| Class leaderboard | Dashboard tab, class page tab, `/teacher/leaderboards`, Classroom Tools Board, board window | `ClassLeaderboardShared` (the 5 mounts are one component; the duplication is the entry points) |
| Week/day calendar | `/schedule`, `/teacher/attendance`, class page, dashboard tab (`TeacherScheduleCalendar`), `/` | `GlobalCalendar` |
| Attendance register | `AttendanceDrawer` (live) vs `AttendanceMarking` (legacy, other rules) | `AttendanceDrawer` |
| Quick Actions on dashboard | vs sidebar entries | sidebar |
| Class selectors | `assignments/ClassSelector.tsx`, `schedule/ClassSelector.tsx`, `vocabulary/ClassSelectorModal.tsx` | not decided |
| Teacher home | `/teacher/dashboard` vs `/` | dashboard |

### Dead or near-dead (verified with Grep on imports)
| File | Lines | Evidence |
|---|---|---|
| `components/teacher/HomeworkGrading.tsx` | 572 | imported nowhere |
| `components/teacher/TeacherJournalView.tsx` | 135 | only `TeacherJournalViewEnhanced` is imported (`TeacherJournal.tsx`) |
| `components/teacher/AttendanceMarking.tsx` | 399 | only used by the hidden `/` hub |
| Non-ivory branches in `Layout.tsx`, `SectionTabs.tsx`, `CommandPalette.tsx`, `ClassroomToolsLauncher.tsx`, `LiveAssessmentGrid.tsx`, `AttendanceDrawer.tsx` | many | unreachable since `ROLLOUT_COMPLETE` and empty `OUTSIDE_ROUTES` |
| `decideHoles` etc. are not teacher scope | | |

---

## 8. Owned by other agents (listed, not analysed)

**A6 (recorder, lesson reports, voice):** `/teacher/recorder` (`TeacherLessons`), `/teacher/recorder/phone` (`TeacherPhoneMic`), `/teacher/transcripts` (redirect) and `TeacherTranscripts.tsx` (1804), `/teacher/lesson-reports` (`TeacherLessonReports`, pilot), `/teacher/lesson-report/:sessionId` (`TeacherLessonReportReview`, 523), `/teacher/class-reports` (`TeacherClassReports`, 125), `/class-report/:sessionId` redirect, `/transcript-matching`, `/teacher/speakers[/:sessionId]`, `components/lessonReports/**`, `lessonMonitor/**`, `speakers/**`, `recorder/**`.
- Two observations for A6 from reading `TeacherClassReports.tsx`: it is the page a teacher opens for "today's lesson report" and carries **6 raw-palette hits** (`bg-emerald-100 text-emerald-900`, `bg-amber-100`, `bg-sky-100`, `bg-rose-100`, `text-rose-700`, `:64-67,97`), a `truncate` on the class name (`:108`, DS s.13), and a 21-day / 200-lesson window; its state pills duplicate the state vocabulary of `recordedLessonState`.
- Sidebar problem to coordinate with A6: "Class notes & reports" lands on Journal, not Lesson reports.

**A3 (payroll):** `/teacher/payroll` (`TeacherPayroll.tsx`), `TeacherPayrollCalendar`, `FinancialPrivacy` (also used by the dashboard), `TeacherBankingInfo`.

---

## 9. Ivory coverage table (raw palette / legacy-branch hits)

Pattern: `bg|text|border|ring|from|via|to|fill|stroke|divide` + a raw colour family, plus `backdrop-blur`, `bg-gradient`, `glass`, `dark:`, `hover:scale`, `studio-`. Counts from this worktree.

| Surface | Hits | Verdict |
|---|---|---|
| `TeacherDashboard`, `TeacherClassDetail`, `TeacherAttendance`, `TeacherAssignments`, `TeacherJournal`, `TeacherExamReports`, `TeacherLevelDefense`, `TeacherLeaderboards`, `TeacherVocabularyAudit`, `Vocabulary`, `Schedule`, `TeacherStudentWorks`, `TeacherVideoDashboard`, `ClassBoardWindow`, `Index`, `TeacherPayroll` | 0 | full (emoji in grading cards and in Index hero copy are separate issues) |
| `TeacherResources` | 1 | full (a `text-white` on a user-colour tile) |
| `TeacherLanguageSupport` | 1 (truncate) | full |
| `TeacherSmartUpload` | 2 | full |
| `TeacherBooks` | 5 | partial: black flipbook frame, intended |
| `TeacherClassReports` (A6) | 6 | partial: status pills and error text |
| `Layout.tsx` | 18 | full in ivory branch; legacy branch dead |
| `SectionTabs`, `CommandPalette` | 1, 3 | full (dead legacy branches) |
| `components/teacher/**` | 10 total (3 in the live grid files, rest in `components/teacher` helpers) | full |
| `components/classroom-tools/**` | 13 + `studio/*` 31 | partial: studio kit dual look; ivory branch always runs |
| `components/calendar/**` | 11 | calendar class colours (category palette not designed, DS s.18) |
| `components/homework/**` 3, `exam-reports/**` 2, `voiceAward/**` 7, `journal/**` 1, `resources/**` 4, `vocabulary/**` 4 | small | full |
| `components/video-homework/**` | 24 | teacher part (`VideoReviewPanel` 1) full; `VideoRecorder` 13 is the child's recorder |
| `components/shared/**` (points, boards) | 13 + `PodiumBoard` 45 | PodiumBoard belongs to the excluded boards |
| `components/lessonDecks/**` | 117 | projected slides; ON HOLD |
| `components/leaderboard/**` | 1 + hex literals | EXCLUDED (DS s.17) |

Non-token issues that a grep does not find: emoji as icons in grading cards (`HomeworkGradingList.tsx:355,362,406`) and the dashboard agenda uses a clickable `div` row; `animate-spin` loaders in many lists (the loading indicator is the one allowed loop).

---

## 10. The worst problems for a teacher (ordered)

1. **Grading cannot find the oldest ungraded work**: newest-first, 100-row cap shared with graded rows, client filter, 20 per page (`HomeworkGradingList.tsx:86-95`). Silent data loss from the view.
2. **Errors read as emptiness** on the daily screens: grading list (`:86-97`), dashboard tiles ("0 Pending Grading", "No sessions today"), video dashboard and queue, calendar. A teacher cannot tell a failed load from nothing to do.
3. **Class list re-derived 6+ times from all-time sessions with no limit**: 1000-row cap silently drops classes for long-serving teachers (dashboard, grading, exam reports, assignments, calendar), and each re-derivation is 2-3 sequential round trips on every page.
4. **Register opens after N+1 queries** (one `attendance` read per child, `AttendanceDrawer.tsx:89-103`) with no loading state; the first thing a teacher does every class.
5. **Dashboard offers "Mark attendance" before the register allows it** (5 minutes after start), and the legacy register on `/` uses a conflicting rule (5 minutes after END).
6. **Lesson report is two taps away only while the lesson is "Scheduled"**; afterwards it is Class notes & reports > (lands on Journal) > Lesson reports. No state of the report anywhere on the dashboard.
7. **Sidebar section entries open the wrong first tab** (Journal for "Class notes & reports", Schedule for "Schedule & attendance"); no memory of the last tab; tab strip scrolls sideways on a phone with no cue.
8. **Reverse Early Bonus (-5 XP)** one tap from Submit Grade with no confirmation and unchecked writes (`:172-198`).
9. Dead weight and traps: `HomeworkGrading.tsx` (572), `TeacherJournalView.tsx` (135), `/` hub with a different attendance rule, "Mark All" button that marks nothing, a Materials tab that lists nothing, `/teacher/videos` and `/vocabulary` with no menu entry, admin-hidden "Add Participation Points" precedence bug (`AttendanceDrawer.tsx:518`).

---

## 11. Proposed implementation packages

Ordered by value to a teacher. File lists are disjoint. "Shared" files (section 11.2) are touched by the session lead only, or by one named package.

### P1 Daily speed: dashboard, attendance, class list data (highest value)
- Files: `src/pages/TeacherDashboard.tsx`, `src/pages/TeacherAttendance.tsx`, `src/components/teacher/TeacherScheduleCalendar.tsx`, `src/components/classroom-tools/AttendanceTool.tsx`, NEW `src/hooks/useTeacherClasses.ts` (wraps `fetchAccessibleClasses`; replaces 6 re-derivations), NEW `src/hooks/useTodayLessons.ts`.
- Work: one class read; error states; Pending Grading as a link to the Grade tab pre-filtered; "Open lesson report" and "Grade next" on the dashboard; attendance page defaults to today's list; retire "Mark All" wording; honour the 5-minute rule in the card (disable with the reason).
- Needs from shared: `AttendanceDrawer.tsx` (N+1, loading, report button position, precedence bug) is admin-shared: lead coordinates with the admin package.
- No new data; no new server endpoint.

### P2 Grading and assignments
- Files: `src/pages/TeacherAssignments.tsx`, `src/components/teacher/HomeworkGradingList.tsx`, `AssignmentUpload.tsx`, `EditHomeworkDialog.tsx`, `GradeOfflineDialog.tsx`, `src/components/assignments/**`, `src/components/homework/**`, `src/components/video-homework/VideoReviewQueue.tsx`, `VideoReviewPanel.tsx`, `VideoRubricEditor.tsx`, `src/pages/TeacherVideoDashboard.tsx`; delete `components/teacher/HomeworkGrading.tsx` (dead).
- Work: oldest-first, ungraded-only main view, "Grade next", Enter to submit, confirm + checked writes on Reverse Early Bonus, default tab by context (Grade when arriving from the dashboard), error states, remove emoji icons, add `/teacher/videos` to the nav (needs P3).
- Respect: points through `award_homework_points`; approval rules for video (AGENTS.md).

### P3 Teacher shell and navigation
- Files: `src/lib/navSections.ts` (teacher groups only), `src/components/SectionTabs.tsx`, `src/components/CommandPalette.tsx` (teacher branch), teacher parts of `src/components/Layout.tsx`.
- Work: section entry opens the right tab (or remembers last), add Video homework, Lesson reports first inside the reports section (coordinate with A6), scroll cue on the tab strip, class list in palette for teachers' own classes, delete unreachable non-ivory branches, mobile menu keeps the daily trio close.
- Shared with admin and A6: see 11.2. One writer.

### P4 In-class tools and points
- Files: `src/pages/TeacherClassDetail.tsx`, `src/pages/TeacherLeaderboards.tsx`, `src/components/teacher/{LiveAssessmentGrid,AssessmentStudentCard,RadialSkillMenu,SkillButton,PointFeedbackAnimation,LiveEngagementHUD,SetMonitorControl,ClassEconomySettings}.tsx`, `src/components/classroom-tools/**` (except `AttendanceTool.tsx`, owned by P1), `src/components/voiceAward/**`, `src/components/shared/{ManualPointsDialog,BulkPointsDialog,EconomyActions,ReadingTheoryScoreEntry}.tsx`.
- Work: Materials tab replaced by homework list or removed, Today strip on the class page, optimistic point feedback while the write is pending (keep waiting for server for the number), Bangkok time in Live mode, rename "Voice" tool, studio kit to ivory only (delete the dead branch), enrolment date filter parity with the register. Voice enrolment flow untouched (biometric).

### P5 Student work, materials and reports of learning
- Files: `src/pages/TeacherSmartUpload.tsx` (split into parts), `src/pages/TeacherStudentWorks.tsx`, `src/components/gallery/StaffWorkGallery.tsx`, `src/pages/TeacherResources.tsx`, `src/components/resources/**`, `src/pages/TeacherLanguageSupport.tsx`, `src/components/language-support/**`, `src/pages/TeacherVocabularyAudit.tsx`, `src/pages/Vocabulary.tsx` (teacher decision), `src/pages/TeacherJournal.tsx`, `src/components/teacher/TeacherJournalViewEnhanced.tsx`, `src/components/journal/**`, `src/pages/TeacherExamReports.tsx`, `src/components/exam-reports/**`, `src/pages/TeacherLevelDefense.tsx`; delete `TeacherJournalView.tsx` (dead).
- Work: React Query for the vocabulary audit, error states, journal autosave only after the owner lifts the C6 note, split SmartUpload before restyle.

### P6 Display boards: readability and accessibility only
- Files (read-only unless the owner decides): `src/components/leaderboard/**`, `src/pages/ClassBoardWindow.tsx`, `src/components/shared/{PodiumBoard,ClassLeaderboardShared}.tsx`.
- Work: notes only per DS s.17: root theme opt-out decision for `ClassBoardWindow`, type size at distance, colour-not-alone for rank, reduced-motion check. Gate: 0 changed pixels.

### P7 Flipbooks, decks, plays (HIGH CONFLICT; schedule last)
- Files: `src/pages/TeacherBooks.tsx`, `src/components/lessonDecks/**`, `src/content/lessonDecks/**`, `src/lib/lessonDecks/**`.
- Work: none until the owning session agrees (brief C8). If agreed: token-only pass on the panel and tabs, never remount slides; slide text size for projection.

### 11.2 Shared files several packages would touch (one writer each)
- `src/components/admin/class/AttendanceDrawer.tsx` (P1 + admin package): the register used by admin and teacher.
- `src/components/schedule/GlobalCalendar.tsx`, `src/components/calendar/**` (P1, P3 via Schedule page, admin).
- `src/components/Layout.tsx`, `src/lib/navSections.ts` (P3 + admin + A6 + every student/family package that touches Layout).
- `src/App.tsx` (route removal of `/` hub or aliasing; session lead).
- `src/lib/teacherAccess.ts` (P1 hook relies on it; any change is session lead).
- `src/components/shared/ClassLeaderboardShared.tsx`, `ManualPointsDialog.tsx` (P1 dashboard tab, P4, P6).
- `src/components/ui/**`, `src/components/fx/**`, `src/index.css`, `tailwind.config.ts` (design system; read-only for packages).
- `AGENTS.md`, `package.json`, lockfiles, `src/lib/lessonDecks/types.ts`, `src/content/lessonDecks/index.ts`, `scripts/pgtest/run.mjs` (session lead only, per AGENTS.md).
