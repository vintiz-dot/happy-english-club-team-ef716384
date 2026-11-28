# A2 - Administrator portal inventory (Project Aurelia)

Investigated read-only on branch `claude/project-aurelia-hec-transformation-6d741d` (29 Nov 2026). Evidence is file paths read or grepped; nothing was run. Where a state (loading / empty / error) is marked "[grep]" it was inferred from counts, not read line by line. Finance, Payroll, tuition screens, Reception and the voice / lesson-intelligence tabs belong to other agents: they are listed as "owned by A3" or "owned by A6" and only their admin entry is recorded.

Registry: `docs/project-aurelia/registry/A2-admin.json` (ids ADM-001 ...). Ids are quoted below as [ADM-nnn].

## 0. Ground truth the next agents need

- **Ivory is global.** `ROLLOUT_COMPLETE = true` and `OUTSIDE_ROUTES = []` (`src/lib/ivoryScope.ts:23,138`), `data-hec-theme="ivory"` is set on `<html>` (`index.html:22`). Every admin route is Ivory. The grep of `src/components/admin/**`, the nine pages and the shell finds raw palette classes (`bg-white`, `text-gray-`, `bg-blue-`, `from-`, `backdrop-blur`, `shadow-lg`) in only three files: `CheckBadge.tsx` (1), `ClosedMonthChanges.tsx` (1), `TuitionBulkDownload.tsx` (a deliberate `#ffffff` for PDF capture, lines 304/318). No `dark:` class in the admin folder. So "token work" is finished; what is left is pattern, wayfinding, states, duplicates and phone form.
- **What "full / partial" means in the registry.** `full` = no raw palette and hec tokens or the bridged shadcn primitives. `partial` = the file still carries dead non-Ivory branches, non-token type sizes (`text-xs`, `text-sm`, `text-base`, `text-[10px]`), emoji as icons, or a hard-coded hex. `none` does not occur in scope.
- **Dead non-Ivory branches.** Because `useIvory()` is always true on a real route, the `!ivory` halves of `Layout.tsx` (sidebar glass, conic-gradient logo, `AmbientBackground`, blue active pill), `AdminTopBar.tsx` (`hairline-gradient`, `shadow-q1`), `SectionTabs.tsx` and `StudentTuitionTab.tsx` (`bg-red-50 dark:...`, 6 `dark:` classes) are unreachable. Safe to delete in one pass by the lead (shared files).
- **Sub-tabs live in React state, not the URL**, in: Reports depth (only `?view=checks` is read, `ReportsTab.tsx:36`), Automation (`AutomationTab.tsx:79`), Data (`DataTab.tsx:150`), Teachers (`pages/Teachers.tsx:24`), Assignments (`AssignmentsOverview.tsx:40`), Points (`PointsCentre.tsx:250`), StudentDetail (`StudentDetail.tsx:149`), TeacherProfile (`TeacherProfile.tsx:155`). Only Finance (`?sub=`), ClassDetail (`?tab=`, via `navigate()` which pushes history, `ClassDetail.tsx:39`) and Stars (localStorage) remember. Back from a profile loses the tab.

## 1. Already shipped: do not redo (EXPERIENCE_DESIGN_BRIEF Part D, K1a, DESIGN_SYSTEM s.15-18)

Verified in code:
- D1 tab change cross-fade 140 ms out / 240 ms in, no movement: `Admin.tsx:76-90`. Sidebar: one shared brass marker (`layoutId="hec-nav-marker"`, `Layout.tsx:293-302`), headings fold and the open one is pinned (`Layout.tsx:252-261`), red count on Reports (`Layout.tsx:123-127`). Mobile menu slides 240 ms / 140 ms (`Layout.tsx:441-448`). Top bar is the s.15 paper bar (`AdminTopBar.tsx:121`).
- D2 "No date of birth (n)" chip on Students (`StudentsList.tsx:201-213`). Carry (avatar/name travels to the profile) on Students, Teachers, Families lists and their profiles (`StudentsList.tsx:241`, `TeachersList.tsx`, `FamiliesList.tsx:28-30`, `StudentDetail.tsx:113`, `FamilyDetail.tsx:141`).
- D3 payment forms: Seal only after the server says yes (A3). Frozen / historical states in words.
- D4 AI actions: undo strike-through transition (`AiActionsTab.tsx:90-93`).
- D5 `Tick` only on non-money KPIs (`OverviewStats.tsx:160`; the revenue tile passes `displayValue`, no count-up).
- Tokens: PageHero, SectionHeader, ui/table, ui/card are Ivory-only now (PageHero's `variant` prop does nothing since R24, `PageHero.tsx:8`, so `variant="aurora|glacier|mint|night|citrus"` in 8 call sites is noise).
- Fixed: the Students page used to ignore its own filters (comment `Students.tsx:11-14`); the nav, the breadcrumbs (no 404 crumbs, `breadcrumbs.ts`), the Reports red badge, ProblemsList.

Explicitly NOT built (K1a): command palette 140 ms opening (needs the `ui/command` primitive), D2 brass underline on a changed value, row add / remove motion, charts "draw once" (no chart in overview/reports), the student edit drawer slide (it is a `Sheet`, `StudentEditDrawer.tsx:185`, default Radix motion, unverified).

## 2. Cross-cutting findings (highest value first)

### 2.1 Features with NO VISIBLE ENTRY
| What | Why unreachable | Evidence |
|---|---|---|
| `/admin?tab=account` Account tab: `AdminProfileCard`, `AdminSecurityCard` (add a device, passkey, passcode, remove a device = the admin sign-in gate), `AccountInfoManager` (organisation name, address, bank, VietQR) | Not in `ADMIN_GROUPS` (`navSections.ts:82-121`), not in the palette, not in `UserMenu`, no `tab=account` link anywhere (grep). Breadcrumb label exists (`breadcrumbs.ts` TAB_LABELS) | `Admin.tsx:49` |
| Enrolment requests queue (`EnrollmentRequestsManager`) | Only rendered by `tabs/StudentsTab.tsx`, which is imported nowhere. `AdminAlerts` links the pending count to `/admin?tab=students`, a tab that does not exist in `Admin.tsx`, so the click lands on Overview | `AdminAlerts.tsx:261`, `Admin.tsx:34-73` |
| `/classes` page (`Classes.tsx` + `ClassesList` + `EnrollmentManager` "Enrollment Management") | Menu "Classes" goes to `/admin?tab=classes` (`navSections.ts:88`); nothing links `/classes` (only a PARENT_PAGES-style crumb and the route) | `App.tsx:163` |
| Palette quick actions "New student" / "New family" | They navigate to `/students?new=1` and `/families?new=1`; no component reads `new` (grep), so they just open the list | `AdminTopBar.tsx:222-223` |
| Front-desk account recovery (`StudentAccessManager`) | Exists, but is the first card inside System > Data > Users > (sub-tab) | `DataTab.tsx:156,277-281` |
| `/transcript-matching`, `/teacher/speakers` | A6 | n/a |

### 2.2 Dead or duplicate components (verified by import grep)
Unimported anywhere: `tabs/StudentsTab.tsx`, `tabs/TeachersTab.tsx`, `AdminJournalView.tsx` (the Enhanced one is live), `class/ClassCalendar.tsx` (live one is `ClassCalendarEnhanced`) and, through it, `class/SessionDetailDrawer.tsx`, `CancelSessionDialog.tsx`, `DeleteSessionDialog.tsx` (only SessionDetailDrawer imports them), `class/EditSessionModal.tsx` (live one is `admin/EditSessionModal.tsx`, imported by `SessionActionsModal.tsx:25`), and (A3) `FamilyPaymentModal.tsx`, `FamilyPaymentEditModal.tsx`, `StudentTuitionOverview.tsx`. Two components share basenames `ClassSelector` (assignments/ vs schedule/, both live) and `StudentJournal` (pages vs components).

(Registry ids: dead list pages/journal [ADM-140], dead class calendar chain [ADM-141], dead money components [ADM-142]; no-entry items [ADM-063], [ADM-127], [ADM-129], [ADM-130], [ADM-131].)

Duplicate jobs:
- Leaderboard reset: `LeaderboardResetControl` on Overview (`OverviewTab.tsx:81`) AND on Teachers > Leaderboard (`Teachers.tsx:58`); `PointsResetControl` (destructive: resets student points) sits on the dashboard landing page.
- Manual points: `ManualPointAdjustment` (Teachers > Points) vs `PointsCentre` audit vs `ManualPointsDialog` on the class Leaderboard tab vs classroom tools.
- Activity log twice: `ActivityTab` (good) and `DataTab` > Activity Logs (weaker: raw `JSON.stringify` diff, same edge function `admin-activity-logs`).
- Admin accounts twice: `AdminUsersManager` in Teachers > Admins and in Data > Account Management (+ `AccountInfoTab`'s own admin profile).
- Class lists three times: `ClassesTab` (live), `ClassesList` (legacy page), `ClassEnrollments` + `EnrollmentManager` + `StudentEnrollmentsTab` for enrolment.
- Class leaderboard shown twice on a student's Overview: `StudentClassLeaderboard` inside each class card (`StudentOverviewTab.tsx:154`) and again under "Class Rankings" with `ClassLeaderboardShared` (`StudentDetail.tsx:178-199`).
- Two edit surfaces per person: student `StudentEditDrawer` (Profile card) and `StudentProfileEdit` (Account tab); teacher `TeacherEditDrawer` (header Edit) and the Profile tab `TeacherProfileEdit`.
- `TuitionBulkDownload` in Finance > Bulk Download and Automation > Tuition Bulk Download (A3).
- Two Cmd+K palettes by design (`paletteOwner.ts`): the admin one (`AdminTopBar.tsx:189-226`) is hand-listed ("Finance", "Tuition", "Finance Summary" all go to the same tab, lines 196-205) and has NO student/class live search, while the general one (`CommandPalette.tsx:92-109`) does. An admin on `/students`, `/admin`, `/families` loses the search.

### 2.3 Weak or misleading states (quoted)
- `StudentsList.tsx:184-186` "Loading students..." (text only); a failed query leaves `students` undefined so neither "No students found" nor an error shows: an empty card.
- `AssignmentsOverview.tsx:35` `if (!data) return null;` - an error renders a blank tab.
- `ClassesTab.tsx:99` "Loading classes…" then, on error, the empty state "No active classes / Create your first class" (misleading).
- `ClassDetail.tsx`: no loading or error state; heading falls back to "Class" (`:58`).
- `StudentDetail.tsx:91`, `TeacherProfile.tsx:75`, `FamilyDetail.tsx:126` "... not found" also covers a network error.
- `AiActionsTab.tsx:73-76` any error is blamed on a migration: "The AI actions log isn't available yet. Its database change needs to be applied first."
- `TodayAgenda.tsx:15` ignores the query error; rows are not links (no way to the class or its attendance).
- `OverviewStats.tsx:119-122` revenue tile prints `0.0M` and `0% collected of 0.0M billed` while the summary is loading or failed (brief D3: "a figure is either there or 'figure unavailable'"). Non-money tiles show `|| 0` the same way.
- `AdminAlerts.tsx:365` "All clear - no issues! ✅" (emoji; and an all-clear message when `alerts` is empty but is correct only because errors have their own branch: that part is good).

### 2.4 Performance visible in code
- `StudentsList.tsx:47` queryKey includes `searchQuery`, `sortBy`: every keystroke refetches the whole student table (filtering is client-side). No pagination.
- `AdminAlerts.tsx:32-40` reads EVERY historical invoice and every family on each dashboard load and computes overdue balances in the browser (a second money rule beside the pricing module; it ignores carry fields). `OverviewStats` and `TodayAgenda` each run their own multi-query fetches.
- `StudentDetail.tsx:63`, `TeacherProfile.tsx:47`, `FamilyDetail.tsx:95` call `manage-admin-users {action:'listUsers'}` (all users) to find one e-mail.
- `ActivityTab.tsx:276-278` search is not debounced; each keystroke calls an edge function.
- Realtime channels on 4 tables in `OverviewStats.tsx:16-25` and on `enrollments` in `ClassesTab.tsx:21`.

### 2.5 Phone form (DESIGN_SYSTEM s.12, s.15: "Below sm a table is rendered as list rows")
`ui/table.tsx` only wraps a table in `overflow-auto`, so every admin `<Table>` scrolls sideways on a phone. Only `StarsRecordsCenter.tsx` and the Tuition list (`TuitionStudentCard`, A3) have a phone form. Tables with none: `LevelDefenseTab`, `StarsSyncTab` (36 table elements, fixed `w-[140..280px]` columns), `DataTab` (logs), `PaymentDetailsTable`, `ExecutiveReport`, `OperationalReports`, `LedgerBalanceInspector`, `DiscountManager`, `TeacherProfilePayroll`, `TeacherProfileAudit`, `AssignmentBy*View`, `XPSettingsManager` (11 fixed widths). Tab strips: `TeacherProfile.tsx:156` uses `TabsList className="w-full"` with 8 triggers (no wrap, no scroll); `Teachers.tsx:25` / `StudentDetail.tsx:150` use `flex-wrap` (OK). Charts: `AssignmentGlobalView.tsx:52` `YAxis width={80} fontSize 11` cuts class names (s.13: names are never truncated; s.4: nothing under 13 px).

### 2.6 Wayfinding and shell
- `breadcrumbs.ts` TAB_LABELS lacks `ai-actions`, `audit-clips`, `level-defense`, `reception`, `voices`: those five tabs show only "Admin" as the trail.
- `pages/Dashboard.tsx:25` sends an admin to `/schedule`, not `/admin`: the menu's "Dashboard" and the post-login landing disagree.
- `SectionTabs` is wired in `Layout.tsx:521` but every admin section is a single member (`one()`), so it never renders for admin.
- Page headers are inconsistent across tabs: `PageHero` on 8 tabs; plain `h1` on the people pages; `CardTitle` only (no h1) on Activity, AI actions, Level Defence; `h2` inside Assignments.
- Automation (`AutomationTab.tsx`) is a junk drawer: 9 "bulk" and 5 "repair" accordions that mix schedule generation with money repairs (`ManualTuitionRecalc`, `InvoiceStatusManager`, `PaymentIntegrityRepair`, `GenerateTuition`) and governance queues (Approvals, Money changes, Cancellation overrides) that belong with Reports > Checks.
- Creating a student means scrolling past the whole list: `StudentForm` is the last block of `Students.tsx:42`. Families put `FamilyForm` above the list (`Families.tsx:19`), Teachers put `TeacherForm` first inside the first tab.
- Family page (`FamilyDetail.tsx`) shows no money at all (no balance, no latest bill, no link to tuition) though the family is the unit of billing; "View Details" uses `window.location.href` (`:247`, full reload, kills Carry); emoji `✉️ 📱` as icons (`:237,240`).
- Emoji as icons in admin lists (DESIGN_SYSTEM s.16): 15 hits in 10 files (`StudentsList.tsx` 3, `XPSettingsManager` 3, `ClassSettings` "🏦 Classroom Economy", `TodayAgenda` "🎉", `AdminAlerts` "✅", `TeachersList`, `TeachingAssistantsList`, `PointsResetControl`, `SiblingDiscountCompute`, `AttendanceDrawer`, `EnrollmentRequestsManager`, `FamilyDetail` 2).
- Non-token type sizes are concentrated in `StudentTuitionTab` (37), `BulkSessionDelete` (27), `StudentOverviewTab` (22), `GuardDialog` (21, excluded), `ReconciliationRegister` (16, A3), `RecurringSessionsManager` (15), `SessionGenerator` (13), `ClosedMonthChanges` (12), `ApprovalInbox` (11).

## 3. Inventory

Format per item: *what it does* / **entry** / data / states (L loading, E empty, X error) / Ivory + pattern + charts + responsive / dup-dead / improvements (no new data).

### 3.1 Shell

**[ADM-001] Admin shell: sidebar, mobile menu, main frame** (`src/components/Layout.tsx`, `src/lib/navSections.ts`). Seven groups, 27 entries (`navSections.ts:82-121`): Overview 1, People 4, Teaching 11, Money 3, Front desk 2, System 7. Data: `useCheckProblems`, `useIdentity`, `useMyPilotClasses`. States n/a. Ivory: full on the live branch, ~110 lines of dead `!ivory` branch (`Layout.tsx:187-405`). Duplicates: none. Improvements: (1) delete the dead old-look branch; (2) Teaching has 11 entries of which 5 are teacher pages (Lesson reports, Smart Upload, Recorder, Flipbooks, Language Support) beside 6 admin ones: split into "Teaching" and "Teacher tools" headings; (3) the red count only exists on Reports (`Layout.tsx:127`); the Overview alerts and pending enrolments deserve the same dot on People/Overview.

**[ADM-002] Top bar, breadcrumbs, admin palette** (`AdminTopBar.tsx`, `lib/breadcrumbs.ts`, `lib/paletteOwner.ts`). Ctrl/Cmd+K and "Quick jump…" (`AdminTopBar.tsx:172-183`). Data: none (static lists). Ivory full. See 2.2 (palette), 2.6 (crumbs), 2.1 (`?new=1`). Improvements: (1) drive the palette list from `allMembers(ADMIN_GROUPS)` only (delete lines 196-215's hand list and its `SHOWN_ABOVE` set); (2) add the live student/class search that `CommandPalette` has; (3) add the 5 missing TAB_LABELS.

**[ADM-003] General command palette** (`CommandPalette.tsx`, mounted by Layout). Used on non-admin-only routes by admins and always by teachers. Data: `students`, `classes` ilike search (2+ chars). X missing (a failed search shows "No results."). Fine; its search could carry families (data exists: `families.name`).

**[ADM-004] SectionTabs** (`components/SectionTabs.tsx`). Never renders for admin (all sections single-member). Teacher use only.

**[ADM-005] AdminUnlockGate** (`components/admin/AdminUnlockGate.tsx`, wraps all admin routes at `ProtectedRoute.tsx:70`). Passkey / passcode once per browser session; fails open on a server error. Risk: auth. Own Ivory tokens (16 hec refs). Do not restyle its logic; management of devices is [ADM-127], which has no entry.

**[ADM-006] AiActionBanner** (`AiActionBanner.tsx`, mounted by Layout, `Layout.tsx:519`). Shows what the assistant set up until checked; link to `?tab=ai-actions` (`:113`). Ivory full.

**[ADM-007] Dashboard redirect** (`pages/Dashboard.tsx`). `/dashboard`: admin goes to `/schedule`. L: `PageLoading`. See 2.6.

### 3.2 Overview (`/admin`, default tab) [ADM-010..017]

**[ADM-010] Overview tab** (`tabs/OverviewTab.tsx`). Sections: hero ("Good morning - Command Center"), Quick Stats, Today's Agenda + Alerts, Points and leaderboards, Quick Actions (leaderboard control, points control). **Entry:** menu "Dashboard" (`navSections.ts:83`). Pattern: card grid. Dup: hero text promises "Press Ctrl+K" in a subtitle (fine). Improvements: (1) put Alerts first (it is the only thing needing action) and agenda second, stats third; (2) move the two "Quick Actions" (reset points = destructive) off the landing page into Points > Setup / Automation; (3) drop `PageHero variant="aurora"` (no effect) and the "Command Center" copy.

**[ADM-011] OverviewStats** (`OverviewStats.tsx`). 5 tiles: active students (+% vs last month), teachers, classes, upcoming sessions, revenue this month. Data: `enrollments`, `teachers`, `classes`, `sessions` counts + `useFinanceSummary` (A3). L skeleton (good). E n/a. X **missing**: failures show 0 (see 2.3). Realtime on 4 tables. Tiles are not links: each should open its list (Students, Teachers, Classes, Schedule, Finance). Charts: none (no sparkline; the delta is text). Money tile needs "figure unavailable".

**[ADM-012] TodayAgenda** (`TodayAgenda.tsx`). Today's sessions with teacher, done/upcoming and marks `n/m`, `nP nA`. Data: `sessions`, `attendance`, `enrollments`. L skeleton; E "No classes today 🎉"; X missing. Rows are not clickable. Improvement: make a row open the lesson (the Schedule `SessionDrawer` / attendance) and flag "not marked" lessons that are Held with `n<m` in brass.

**[ADM-013] AdminAlerts** (`AdminAlerts.tsx`). Overdue family balances, ungraded homework > 3 days, low attendance, plus four queue counts (bills needing review, open audit items, reception feedback, pending enrolment requests). L skeleton; E "All clear - no issues! ✅"; X present and good ("This is not an all-clear" + retry, `:295`). Defects: the enrolment queue link is dead (2.1); computes money in the browser (2.4). Improvement: group by "needs money decision / needs teacher / needs front desk" and link each row to its fix screen; remove the emoji.

**[ADM-014] PointsCentre** (`PointsCentre.tsx`). Three sub-tabs: Whole centre (`leaderboard_centre` rpc), Points audit (`points_manual_changes`), Terms (`school_terms` CRUD). State in React only. X: `NOT_PASTED` message when the migration is missing. Pattern: tabs + lists; no chart. Improvement: URL-sync the sub-tab.

**[ADM-015] LeaderboardResetControl** (`LeaderboardResetControl.tsx`; "Save a month's final standings", `reset-monthly-leaderboard`, `AlertDialog`). Rendered twice (Overview and Teachers > Leaderboard). **[ADM-016] PointsResetControl** (`PointsResetControl.tsx`; resets points by scope all/class/student, `unlockHeaders`, `AlertDialog`; risk money? no, points; destructive). Improvement: DESIGN_SYSTEM s.14 destructive confirm wording ("Reset points" not "Reset"), and move off the landing page.

**[ADM-017] ManualPointAdjustment** (Teachers > Points). Award / remove points by category, uses `awardPoints`, `ReadingTheoryScoreEntry`. Form. Fine; belongs with PointsCentre as an "Adjust" sub-tab, not on the Teachers page.

### 3.3 People

**[ADM-020] Students list** (`pages/Students.tsx` + `StudentsList`, `StudentsPageFilters`). Search, sort, class filter, Show Inactive switch, "No date of birth" chip. **Entry:** menu People > Students (`navSections.ts:85`); palette. Data: `students` + `families` + `enrollments(classes)`. L text; E "No students found"; X missing. Pattern: list rows with avatar, name wraps (good, s.13), "View" button, trash icon opens AlertDialog "Deactivate Student" (then `previewMoneyChange` money-guard). `StudentsPageFilters.tsx:39` `sticky top-0 ... bg-background border-b` (bridged, not hec tokens). Emoji in rows. Improvements: (1) a "New student" button that opens `StudentForm` in a sheet (the `?new=1` the palette already sends); (2) make the whole row the link (not a "View" button) with the trash icon behind a "..." menu so the destructive control is not on every row; (3) search without refetch (filter client-side from one query), count chips (Active / Inactive / No DOB / No family / No class) using fields already loaded.

**[ADM-021] StudentForm / FamilyForm / TeacherForm / TeachingAssistantForm / ClassForm** (create forms, always-open cards; `StudentForm.tsx`, `FamilyForm.tsx`, `TeacherForm.tsx`, `TeachingAssistantForm.tsx`, `ClassForm.tsx`). Pattern: permanently open form card above or below the list. Improvement: one "New ..." sheet pattern, same for the five.

**[ADM-022] Student deactivate / reactivate** (`StudentsList.tsx:122-182`, `MoneyInputDialog`). Risk money (family discount counts active children). Keep logic; relabel buttons per s.14.

**[ADM-025] Teachers & Admins page** (`pages/Teachers.tsx`). 6 sub-tabs: Teachers, Teaching Assistants, Schedule Transfer, Admins, Points, Leaderboard (state only). **Entry:** People > Teachers. Pattern: tabs. Duplicates: 2.2. Improvements: Teachers + Assistants as one "Staff" list with a role filter; Admins belongs next to Account; Points and Leaderboard move to the Overview points area.

**[ADM-026] TeachersList** (`TeachersList.tsx`; link at `:89` to `/teachers/:id`, Carry). L/E present. Emoji.
**[ADM-027] TeachingAssistantsList + TAProfileDrawer + TAClassAssignment** (`TeachingAssistantsList.tsx:101` opens `ta/TAProfileDrawer.tsx`, 14 non-token type sizes). Data: `teaching_assistants`, class assignments.
**[ADM-028] TeacherScheduleTransfer** (`TeacherScheduleTransfer.tsx`, 530 lines). Move a teacher's lessons to another teacher; money-guard confirm. Form, 3 fixed widths. Risk money (payroll effect).
**[ADM-029] AdminUsersManager** (`AdminUsersManager.tsx`, 388 lines; `manage-admin-users`). Create / manage administrator accounts. Risk auth. Rendered in Teachers > Admins and Data > Account Management.

**[ADM-030] Families list** (`pages/Families.tsx`, `FamiliesList`, `FamilyForm`). **Entry:** People > Families. Table via `ui/table` (1 `<Table>`), "View" at `FamiliesList.tsx:111`. L/E present. Improvement: show per-family children count, balance chip and sibling-discount state (data: `families`, `students`; balance would need A3 data - use only what is loaded).

**[ADM-031] FamilyDetail** (`pages/FamilyDetail.tsx`). Contact card, members list with sibling-discount hold badge, `FamilyMembersManager`, remove-from-family `ConfirmDestructiveDialog` + `MoneyInputDialog`, `FamilyLinkDialog`. **Entry:** Families > View. Data: `families(students)`, `students.sibling_discount_from`, `manage-admin-users listUsers`. L skeleton; E "No students in this family"; X conflated with not-found. Dialog button labels follow s.14 ("Keep them in the family"). Missing: a money summary and a link to each child's tuition (the 'Tuition' tab is under the student). Improvement: add "Tuition" and "Payments" links per child (`/students/:id/tuition`, exists) and a 3-line bill status per member from the already-computed `invoices` queries other screens use (A3 to supply the hook).

**[ADM-032] FamilyLinkDialog / StudentLinkDialog / TeacherLinkDialog** (connect a profile to a login). Risk auth. Three near-identical 209-425-line dialogs; merge into one `LinkAccountDialog` (no data change).

### 3.4 Student profile (`/students/:id`) [ADM-040..]

**[ADM-040] StudentDetail** (`pages/StudentDetail.tsx`). Header (avatar, family, linked e-mail), `AIReportDialog`, Manage Link; 7 tabs: Overview, Enrollments, Tuition (A3), Attendance, Reports, Discounts (A3), Account. **Entry:** Students > View; palette search; AdminAlerts; AI actions "Open the student". L skeleton; X conflated. Improvements: (1) sticky header with the 3 facts staff ask first (active class(es), balance state, last attendance) - all already loaded elsewhere; (2) URL-sync the tab; (3) remove the duplicated leaderboard (2.2); (4) Overview stacks 8 cards: move CEFR cards (`CefrGrowthChart`, `CefrDraftsCard`, `CefrDefensePanel`, `LearningJourneyCard`) into their own "Progress" tab.

**[ADM-041] StudentOverviewTab** (`components/student/StudentOverviewTab.tsx`; its copy is student-voiced, "My Classes"; uses `text-sm text-muted-foreground`, 22 non-token sizes). Per-class cards with `PointsBreakdownChart` (recharts) and leaderboard; family card; profile card with `ProfilePictureUpload` and `StudentEditDrawer`. Siblings are a non-link `Badge` (`:200`): make them links.
**[ADM-042] StudentEnrollmentsTab** (+ `EnrollStudentDialog`, `ModifyEnrollmentModal`, Pause History). Money-guarded.
**[ADM-043] StudentAttendanceTab** (`AttendanceHeatmap`, calendar, legend).
**[ADM-044] Reports tab** = `ExamReportsManager fixedStudentId` (`components/exam-reports`).
**[ADM-045] Account tab** = `StudentProfileEdit` + `StudentAccountInfo`. `StudentProfileEdit` is also used by the student's own dashboard: shared file.
**[ADM-046] StudentEditDrawer** (`Sheet`; family link, DOB, etc.). Duplicates the Account tab's edit.
**[ADM-047] FreeTrialPanel / BillFreezePanel** (A3, admin tuition page).

### 3.5 Teacher profile (`/teachers/:id`) [ADM-050..]

**[ADM-050] TeacherProfile** (`pages/TeacherProfile.tsx`). Header card (contact, rate via `describeRate`, link, Edit), 8 tabs: Overview (monthly summary), Schedule (`GlobalCalendar` per teacher), Classes (default / adhoc cover), Payroll (A3: `TeacherProfilePayroll`), Profile (`TeacherProfileEdit` from `components/teacher/`), Files & Notes, Audit, Diagnostics (`PdfExportLogCard`, not per teacher: it is the global PDF log). **Entry:** Teachers > teacher link (`TeachersList.tsx:89`). L skeleton; X conflated; tabs `w-full` unscrollable at 375 px. Reload after link: `window.location.reload()` (`:213`). Improvements: tab strip scroll/wrap; URL-sync; move Diagnostics to Data; drop the Profile-tab/Edit-drawer double.

### 3.6 Classes [ADM-060..]

**[ADM-060] ClassesTab** (`tabs/ClassesTab.tsx`). Cards per active class with count, weekly pattern, session rate; link to class; `ClassAdminActions` (Rename / Archive / Delete AlertDialogs) outside the link; `ArchivedClassesSection`. **Entry:** menu People > Classes → `/admin?tab=classes` (`navSections.ts:88`). L text; E EmptyState (good); X missing. Grid 1/2/3 columns. Realtime on `enrollments`. Improvements: group by teacher/curriculum or day (fields loaded), show next lesson, add a filter row.

**[ADM-061] ClassDetail** (`pages/ClassDetail.tsx`). 5 tabs: Calendar (`ClassCalendarEnhanced`), Enrollments (`ClassEnrollments`: current + bulk enrol), Homework (`ClassHomework`, editor), Leaderboard (`ClassLeaderboardShared` + `ManualPointsDialog`), Settings (`ClassBoardSettings`, `ClassSettings` incl. "🏦 Classroom Economy", `RecurringSessionsManager`, `ClassMonitorCard` = A6). **Entry:** class card / palette class search. States: none (see 2.3). Tab change = `navigate()` push. Improvements: header facts strip (teacher, rate, students, next lesson); loading/error; `replace: true`.

**[ADM-062] Class calendar & session drawers** (`ClassCalendarEnhanced.tsx`, `SessionDrawer.tsx`, `AttendanceDrawer.tsx` 588 lines, `AddSessionModal.tsx`, `SessionActionsModal.tsx`, `EditSessionModal.tsx`, `PastAttendanceEditor.tsx`, `ParticipationPoints.tsx`; guard dialogs in `session-guard/` are excluded by the brief). Shared with the Schedule page and the teacher's attendance (`AttendanceDrawer` is also imported by `classroom-tools/AttendanceTool.tsx` and `teacher/AttendanceMarking.tsx`).

**[ADM-063] Legacy `/classes` page** (`pages/Classes.tsx`, `ClassesList.tsx`, `EnrollmentManager.tsx`). No entry. `EnrollmentManager` is the only bulk enrolment manager and nothing shows it.

**[ADM-064] Enrolment helpers**: `EnrollStudentDialog`, `ModifyEnrollmentModal` (535 lines), `EnrollmentRateEditor` (A3), `BulkEnrollmentDateSetter` (Automation).

### 3.7 Schedule [ADM-070..]

**[ADM-070] Schedule** (`pages/Schedule.tsx`). Admin sees `SessionGenerator` (idempotent generation) above `GlobalCalendar` (shared `PremiumCalendar`, month/week/day, drag-reschedule through `GuardDialog`); click a session: `SessionDrawer`; add: `AddSessionModal`. **Entry:** Teaching > Schedule; post-login landing. Data: `sessions`, `classes`, `teachers`, rpc via drawers. L/X partial. Improvements: collapse `SessionGenerator` into a "Generate" button (it is a full form card above the calendar on every visit); class/teacher filter chips above the calendar; "Today" jump.

### 3.8 Teaching group

**[ADM-080] Assignments overview** (`AssignmentsOverview.tsx` + `assignments/*`). 4 sub-tabs Global / By Class / By Teacher / By Student. recharts bar charts (`AssignmentGlobalView.tsx:52`, `AssignmentByClassView`, `AssignmentByStudentView`). L skeleton; E 1/4 views; X **blank**. Charts: `fontSize 11`, `width 80` (truncation), no phone form for tables. Improvements: error state; make a student/class row open the profile; chart y-axis labels wrap.

**[ADM-081] Journal** (`AdminJournalViewEnhanced.tsx`, `components/journal/*`). Entry types student / class / private; select student or class; editor, list, viewer. Plain `useState`+`useEffect` loads; `AdminJournalView.tsx` (older) is dead.
**[ADM-082] Exam reports** (`tabs/ExamReportsTab.tsx` -> `components/exam-reports/ExamReportsManager`, shared with teachers).
**[ADM-083] Level Defence** (`tabs/LevelDefenseTab.tsx`, `scope="admin"`, shared with `TeacherLevelDefense`): table of children, set level, open defence, standardized results, `CefrDefensePanel`, `CefrDraftsCard`; functions `cefr-defense`. L/E/X present; tables, no phone form; `text-base` raw. Risk: none (levels reach families only after teacher approval).
**[ADM-084] Student Work** (`pages/AdminStudentWork.tsx` -> `components/gallery/StaffWorkGallery` rpc `admin_work_gallery`). `max-w-7xl` frame. Fine.
**[ADM-085..089] Shared teacher pages in the admin menu** (owned by the teacher / A6 agents): Lesson reports `/teacher/class-reports`, Smart Upload `/teacher/smart-upload`, Record & transcripts `/teacher/recorder`, Flipbooks `/teacher/books`, Language Support `/teacher/language-support` (`navSections.ts:96-101`).

### 3.9 Money group (admin entry only)

Finance `/admin?tab=finance` (9 sub-tabs, `?sub=`) and Payroll `/admin?tab=payroll`: owned by A3. `/admin/tuition-review`, `/students/:id/tuition`: A3.

**Reports** `/admin?tab=reports` (in A2 scope):
- **[ADM-100] ReportsTab** (`tabs/ReportsTab.tsx`): 4 depths Executive / Top level / Forensic (2 sub-views) / Checks (red count). `?view=checks` honoured only on mount. Tabs with `rounded-xl bg-muted/60` classes (`:70`) instead of the shared Tabs look.
- **[ADM-101] ExecutiveReport**: red flags, cash vs billed (`MonthMoneyTiles`), profit (from `useFinanceSummary`), trend as a TABLE of the last 6 months (`useTrend`). Charts: none: this is the one place a bar/line is worth drawing, with data in hand. Risk money.
- **[ADM-102] OperationalReports** (`OperationalReports.tsx`, ~650 lines): classes, cancellations, excused absences, family payment activity, payment details; rpc `class_overhead_*`, `calculate-payroll`, `calculate-tuition-bulk`. L: none at top (X present). Long single page of tables.
- **[ADM-103] ForensicPaymentTrail**, **[ADM-104] StudentAuditRoster / StudentAuditPanel / StudentStatementPrint** (print portal + HEC Docs PDF `tryMakeDocument("statement")`).
- **[ADM-105] ChecksPanel** with `ProblemsList`, `PendingChangeBills`, `TuitionBillCheck`, `AttendanceEvidenceCheck`, `ClosedMonthChanges`, `SiblingSwaps`. Every card has its own month/range control; the page header says "Each check in full". `ChecksPanel.tsx` itself has no states (children do). Risk money.

### 3.10 Front desk

**[ADM-110] Announcements** (`AnnouncementManager.tsx`, 548 lines). CRUD list + Dialog; 6 display types, 6 audiences, 3 placements, schedule, image upload, colour pickers (`<input type="color">`, hex defaults `#7c3aed`, `#ffffff`, lines 503/510: the only deliberate hex). Uses `PlaceholderCard`, `ConfirmDestructiveDialog`, framer-motion. Improvement: show a live preview of the chosen display type (data in the form).
**[ADM-111] Reception TV** (`tabs/ReceptionTab.tsx`, 770 lines): owned by A6.

### 3.11 System

- **[ADM-120] Automation** (`tabs/AutomationTab.tsx`): sub-tabs Bulk Operations (9 accordions), Repair & Debug (5), Gamification (`XPSettingsManager`). State in React. Accordion pattern (`AdvancedSection`) is good but lacks a "last run / needs doing" hint. Improvement: re-sort by job (Schedule, Enrolment, Money repairs, Governance).
- **[ADM-121] Activity** (`tabs/ActivityTab.tsx`): fully Ivory, loading/empty/error present, expandable diff table, paging 50. Improvements: show the record's NAME (the diff has it for students/classes) beside the 8-char id and link to the record; date-range filter; debounce search.
- **[ADM-122] AI actions** (`tabs/AiActionsTab.tsx`): list of assistant actions with Undo; `ai_actions` via `listAiActions`/`undoAiAction`. See 2.3. Risk money.
- **[ADM-123] Data** (`tabs/DataTab.tsx`): Export, Import (dry-run switch sent in the request), Integrity, Activity Logs (duplicate), Users (`StudentAccessManager` + `UsersManager`), Account Management (`AdminUsersManager`), Demo Access. `hec=` classes present but state handling is toasts only (`useToast`): errors vanish. Risk auth + data.
- **[ADM-124] Stars Sync** (`tabs/StarsSyncTab.tsx`, 1255 lines; `stars/StarsRecordsCenter.tsx`, `stars/StarsTools.tsx`, `stars/useStarsData.ts`): 4 sections Records / Tools / To settle / Setup; edge function `stars-sync`; rpc `stars_sync_status|readiness|resolve_conflict`. Has loading, empty, error. Phone form only for the records list. Largest file in scope: candidate to split per section (no data change).
- **[ADM-125] Audit clips, [ADM-126] Voices**: owned by A6.
- **[ADM-127] Account tab (NO ENTRY)**: see 2.1.
- **[ADM-128] Approvals** (`approvals/*`, rendered inside Automation > Approvals; `PendingApprovalBadge`): second-administrator approval queue, switched off by default. Risk money.

## 4. Proposed implementation packages (disjoint files, ordered by value)

Each package owns only the files listed; a file in 5 is never edited by another package. "Shared" files are in section 5 (lead).

**P1 - Wayfinding and shell (high value, small).** Owns: `src/components/AdminTopBar.tsx`, `src/components/CommandPalette.tsx`, `src/lib/paletteOwner.ts`, `src/components/SectionTabs.tsx`, `src/components/admin/CheckBadge.tsx`, `src/pages/Dashboard.tsx`. Work: one palette list from `allMembers`, live student/class/family search on admin pages, honour `?new=1`, fix `/admin?tab=students`. Lead does the `Layout.tsx` / `navSections.ts` / `breadcrumbs.ts` / `Admin.tsx` edits that go with it.

**P2 - Home: overview, alerts, activity, AI actions, points.** Owns: `tabs/OverviewTab.tsx`, `OverviewStats.tsx`, `TodayAgenda.tsx`, `AdminAlerts.tsx`, `PointsCentre.tsx`, `LeaderboardResetControl.tsx`, `PointsResetControl.tsx`, `tabs/ActivityTab.tsx`, `tabs/AiActionsTab.tsx`, `AiActionBanner.tsx`, `src/hooks/useCheckProblems.ts` consumers only read. Work: states, "figure unavailable", linked tiles, alert grouping, move destructive controls, activity record names.

**P3 - People lists and create flows.** Owns: `pages/Students.tsx`, `Teachers.tsx`, `Families.tsx`, `Classes.tsx` (retire), `StudentsList.tsx`, `StudentsPageFilters.tsx`, `StudentForm.tsx`, `TeachersList.tsx`, `TeacherForm.tsx`, `TeachingAssistantsList.tsx`, `TeachingAssistantForm.tsx`, `FamiliesList.tsx`, `FamilyForm.tsx`, `ClassesList.tsx`, `EnrollmentManager.tsx`, `EnrollmentRequestsManager.tsx`, `ManualPointAdjustment.tsx`, `TeacherScheduleTransfer.tsx`, `tabs/StudentsTab.tsx`, `tabs/TeachersTab.tsx` (delete), `tabs/ClassesTab.tsx`, `ClassForm.tsx`, `ta/*`. Work: row-as-link, "New ..." sheets, one-query search, error states, enrolment requests entry, Staff list.

**P4 - Profiles: student, teacher, family.** Owns: `pages/StudentDetail.tsx`, `pages/TeacherProfile.tsx`, `pages/FamilyDetail.tsx`, `student/StudentOverviewTab.tsx`, `student/StudentEnrollmentsTab.tsx`, `student/StudentAttendanceTab.tsx`, `student/StudentAccountInfo.tsx`, `admin/teacher/*` (except `TeacherProfilePayroll`, A3), `TeacherEditDrawer.tsx`, `TeacherLinkDialog.tsx`, `StudentEditDrawer.tsx`, `StudentLinkDialog.tsx`, `FamilyLinkDialog.tsx`, `FamilyMembersManager.tsx`, `EnrollStudentDialog.tsx`, `ModifyEnrollmentModal.tsx`, `student/ProfilePictureUpload`-type admin pieces only if not student-owned. Work: sticky header facts, URL tab, loading/error vs not found, one `listUsers`-free e-mail lookup, merge the three link dialogs, family money links.

**P5 - Classes and schedule.** Owns: `pages/ClassDetail.tsx`, `pages/Schedule.tsx`, `components/schedule/*`, `admin/class/*` (except `ClassMonitorCard`, A6), `AddSessionModal.tsx`, `EditSessionModal.tsx`, `SessionActionsModal.tsx`, `SessionGenerator.tsx`, `SessionGeneratorConfirm.tsx`, `SessionTASelector.tsx`, `SessionTimeFields.tsx`, `ScheduleStatusCard.tsx`, `PastAttendanceEditor.tsx`, `ParticipationPoints.tsx`, `BulkSessionDelete.tsx`, `BulkRebuildSessions.tsx`, `CancelSessionDialog.tsx`, `DeleteSessionDialog.tsx` (delete with `class/ClassCalendar`, `class/SessionDetailDrawer`, `class/EditSessionModal`). Work: header facts, calendar filters, generate button, dead-file deletion.

**P6 - Teaching and reports.** Owns: `AssignmentsOverview.tsx`, `assignments/*`, `AdminJournalViewEnhanced.tsx` (+ delete `AdminJournalView.tsx`), `tabs/ExamReportsTab.tsx`, `tabs/LevelDefenseTab.tsx`, `pages/AdminStudentWork.tsx`, `tabs/ReportsTab.tsx`, `reports/*`, `tabs/PaymentDetailsTable.tsx`, `PendingChangeBills.tsx`, `TuitionBillCheck.tsx`, `AttendanceEvidenceCheck.tsx`, `ClosedMonthChanges.tsx`, `SiblingSwaps.tsx`. (Coordinate with A3 for the money tables.) Work: error states, executive trend chart, phone form for report tables, charts' axis labels.

**P7 - System.** Owns: `tabs/AutomationTab.tsx`, `tabs/DataTab.tsx`, `tabs/AccountInfoTab.tsx`, `AccountInfoManager.tsx`, `AdminProfileCard.tsx`, `AdminSecurityCard.tsx`, `AdminUsersManager.tsx`, `UsersManager.tsx`, `DemoAccessManager.tsx`, `XPSettingsManager.tsx`, `AnnouncementManager.tsx`, `tabs/StarsSyncTab.tsx`, `stars/*`, `approvals/*`, `BulkEnrollmentDateSetter.tsx`, `AttendanceRepairTool.tsx`, `AdminUnlockGate.tsx`. Work: give Account a menu home (settings group), regroup Automation by job, drop the duplicate Activity Logs, front-desk recovery visible, split `StarsSyncTab`.

## 5. Shared files (lead owns; no package edits these)

`src/components/Layout.tsx` (admin branch, dead `!ivory` code, group headings), `src/lib/navSections.ts`, `src/pages/Admin.tsx` (tab switch; add `account` entry, remove dead branches), `src/lib/breadcrumbs.ts` (TAB_LABELS), `src/App.tsx` (retire `/classes`, new redirects), `src/lib/ivoryScope.ts` (clean the stale list), `src/components/ui/table.tsx` / `tabs.tsx` / `command.tsx` / `sheet.tsx` (phone table form, 140 ms palette), `src/components/quest/PageHero.tsx` / `SectionHeader.tsx` / `EmptyState.tsx` (a page-header contract and a shared `ErrorState`), `src/components/admin/money-guard/*` and `session-guard/*` (A3 / excluded), `src/components/student/StudentProfileEdit.tsx` and `StudentAttendanceTab.tsx` if used by the student portal, `src/components/admin/AttendanceDrawer`'s consumers in teacher and classroom-tools code, `src/integrations/supabase/types.ts`, `AGENTS.md`, `package.json`. Cross-package contracts to keep stable while packages run in parallel: the export names `AdminUsersManager` (P7, imported by P3's `Teachers.tsx` until it is retired), `LeaderboardResetControl` (P2, imported by P3), `ClassAdminActions` (P5, imported by P3's `ClassesTab`), `EnrollmentRequestsManager` (P3, to be mounted on Students), `TuitionBulkDownload` (A3, imported by P7's Automation).
