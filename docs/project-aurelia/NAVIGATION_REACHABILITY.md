# Navigation reachability (Project Aurelia, agent A7)

Read-only investigation of `src/` on branch `claude/project-aurelia-hec-transformation-6d741d` (29 Nov 2026).
Rule being measured (owner): every supported user-facing feature is reachable from the role's landing page
through visible, authorized UI, without typing an address and without depending only on the command palette.

Machine-readable twin: `docs/project-aurelia/registry/A7-navigation.json`. Duplicates: `PAGE_CONSOLIDATION_REGISTER.md`.

## 1. Sources read

| Source | What it gives | Where |
|---|---|---|
| Routes | 65 paths + catch-all | `src/App.tsx:144-225` |
| Guard | single role per user (admin > teacher > first); TA = `teacher` role | `src/hooks/useAuth.tsx:23-32`, `src/components/ProtectedRoute.tsx:21-73` |
| Landing after sign-in | `/dashboard` -> admin `/schedule`, teacher `/teacher/dashboard`, student `/student/dashboard`, family `/family/dashboard` | `src/pages/Auth.tsx:67`, `src/pages/Dashboard.tsx:19-28` |
| Bare domain `/` | admin -> `/admin`, student -> `/dashboard`, teacher and family get a separate "hub" | `src/pages/Index.tsx:38-110` |
| Staff sidebar / phone menu | `TEACHER_GROUPS`, `ADMIN_GROUPS` | `src/lib/navSections.ts:37-121`, `src/components/Layout.tsx:246-357, 449-481` |
| Section tab strip | member pages of a multi-page teacher section | `src/components/SectionTabs.tsx:12-46` |
| Top bar + breadcrumbs + admin palette | crumbs, "Quick jump", admin Ctrl+K | `src/components/AdminTopBar.tsx:84-227`, `src/lib/breadcrumbs.ts:31-88` |
| General palette (Ctrl+K, staff) | nav members + student/class search | `src/components/CommandPalette.tsx:86-175` |
| Student nav (per age band) | bottom bar / More / desktop rail | `src/components/student/StudentNavBar.tsx:36-69, 136-150, 273` |
| Family / student header | ProfileSwitcher, bell, password, user menu; NO nav links | `src/components/Layout.tsx:137-180`, `src/components/theme/UserMenu.tsx` (theme, motion, sound, sign out only) |
| Notification bell | per-type targets | `src/components/NotificationBell.tsx:114-146` |
| In-page destinations (query params) | `?tab=` Admin (19 values), `?sub=` Finance (9), `?view=checks` Reports, `?tab=` ClassDetail (5), `?tab=` StudentDashboard (4), `?tab=transcripts&class=&lesson=` recorder, `?session=` attendance/schedule, `?month=` tuition-review/tuition, `?homework=` student assignments, `?student=` lesson reports, `?cls/tch/st/todo/len` calendar filters | `src/pages/Admin.tsx:28-73`, `src/components/admin/tabs/FinanceTab.tsx:26,53-61`, `src/components/admin/tabs/ReportsTab.tsx:40`, `src/pages/ClassDetail.tsx:23,75-79`, `src/pages/StudentDashboard.tsx:72-78`, `src/pages/TeacherLessons.tsx:26-30`, `src/pages/TeacherAttendance.tsx:22`, `src/components/schedule/GlobalCalendar.tsx:196-223`, `src/components/admin/TuitionReviewQueue.tsx:20`, `src/pages/Tuition.tsx:28-59`, `src/pages/StudentAssignments.tsx:27`, `src/pages/StudentLessonReports.tsx:21`, `src/components/calendar/PremiumCalendar.tsx:100-104` |

Public entry points that are reached from outside the app by design and are excluded from the metrics:
`/auth`, `/auth/reset-password` (email link), `/claim` (printed card; also linked from `Auth.tsx:435`), `/watch/:token`
(parent secret link, built at `TeacherVideoDashboard.tsx:72`), `/feedback` (reception QR, `ReceptionTab.tsx:691`),
`/.lovable/oauth/consent` (OAuth flow).

Interaction count = number of clicks/taps from the landing page, counting the sidebar entry, a tab, a row and a
button each as 1. "Sidebar X" means the section entry; it opens the section's FIRST member (`Layout.tsx:119-128`).

## 2. Admin (landing `/schedule` after sign-in; `/admin` from the bare domain)

The sidebar is on every page, so chains start at the sidebar.

| Destination | Chain (file:line of each control) | Clicks |
|---|---|---|
| `/admin` (Overview) | Sidebar Overview > Dashboard (`navSections.ts:83`) | 1 |
| `/admin?tab=classes, assignments, journal, exam-reports, level-defense, finance, payroll, reports, announcements, reception, automation, activity, ai-actions, data, stars-sync, audit-clips, voices` | Sidebar entry each (`navSections.ts:88-119`) | 1 |
| `/admin?tab=reports&view=checks` | Sidebar Reports when problems > 0 (`Layout.tsx:123`); else Reports > Checks | 1-2 |
| `/admin?tab=finance&sub=<9 values>` | Sidebar Finance > sub tab (`FinanceTab.tsx:53-61`) | 2 |
| **`/admin?tab=account`** (admin profile, passkeys/devices, org bank + VietQR) | none: no sidebar, palette, crumb or link names it (`Admin.tsx:49`, `AccountInfoTab.tsx:10-12`) | **UNREACHABLE** |
| `/students` | Sidebar Students (`navSections.ts:85`) | 1 |
| `/students/:id` | Students > row (`StudentsList.tsx:264`) | 2 |
| `/students/:id/tuition` | Reports > Checks > "Open the bill" (`checkProblems.ts:156-160`, `ProblemsList.tsx:97`) | 3 (shows the wrong page, see broken links) |
| `/teachers`, `/teachers/:id` | Sidebar Teachers (`navSections.ts:86`) > row (`TeachersList.tsx:89,94`) | 1 / 2 |
| `/families`, `/families/:id` | Sidebar Families (`navSections.ts:87`) > row (`FamiliesList.tsx:108`) | 1 / 2 |
| **`/classes`** (page with EnrollmentManager) | only link is on a TEACHER page (`TeacherClassDetail.tsx:213`) | **UNREACHABLE** for admin |
| `/admin/classes/:id` (+ `?tab=` 5 values) | Sidebar Classes > card (`ClassesTab.tsx:111`) > tab (`ClassDetail.tsx:75-79`) | 2 / 3 |
| `/admin/tuition-review?month=` | Overview > alert queue row (`AdminAlerts.tsx:258`); or Finance > Tuition > toolbar (`TuitionToolbar.tsx:102`) | 2 / 3 |
| `/tuition` (admin whole-month list, AdminTuitionList) | no link by name; only rendered by the mislabeled `/students/:id/tuition` | **UNREACHABLE by name** |
| `/schedule` | Sidebar Schedule (`navSections.ts:91`) | 1 (landing) |
| `/teacher/class-reports` | Sidebar Lesson reports (`navSections.ts:96`) | 1 |
| `/teacher/lesson-report/:id` | Lesson reports > row (`TeacherClassReports.tsx:105`); or Schedule > lesson > "Class report" (`AttendanceDrawer.tsx:316`, via `/class-report/:id` redirect `App.tsx:72,190`) | 2 / 3 |
| `/transcript-matching` | ... lesson report > "Match transcripts" (`LessonRecord.tsx:61`) | 3 |
| `/admin/student-work`, `/teacher/smart-upload`, `/teacher/recorder`, `/teacher/language-support` | Sidebar each (`navSections.ts:97-101`) | 1 |
| `/teacher/recorder?tab=transcripts` | Record & transcripts > tab (`TeacherLessons.tsx:44-49`) | 2 |
| `/teacher/speakers/:id` | Schedule > TODAY's lesson > "Who's speaking" (`AttendanceDrawer.tsx:321-325`) | 2 (today only) |
| **`/teacher/speakers`** (pick today's lesson) | nothing links the bare path | **UNREACHABLE** |
| **`/teacher/recorder/phone`** | only typed: text tells the user to "open /teacher/recorder/phone" (`SetupWizard.tsx:218`, `PhoneLinkStatus.tsx:15`, `deviceLink.ts:430-431`) | **UNREACHABLE (URL only)** |
| `/board-window/:classId` | Classes > class > Leaderboard tab > "New window" (`ClassLeaderboardShared.tsx:318`) | 4 |
| `/teacher/dashboard` | any `/teacher/*` page > breadcrumb "Teacher" (`breadcrumbs.ts:32`, desktop only `AdminTopBar.tsx:122`) | 2, desktop only |
| `/teacher/videos` (video homework progress) | ... teacher dashboard > "Video homework progress" (`TeacherDashboard.tsx:548`) | 3, desktop only, via a crumb |
| **`/teacher/resources`**, **`/teacher/vocabulary-audit`** | in TEACHER_GROUPS only (`navSections.ts:65,71`); no admin entry, no admin palette item | **UNREACHABLE** for admin |
| `/teacher/leaderboards`, `/teacher/attendance`, `/teacher/assignments`, `/teacher/journal`, `/teacher/payroll`, `/teacher/exam-reports`, `/teacher/level-defense` | admin has its own equivalents (admin tabs, ClassDetail leaderboard); not counted as admin features | n/a |
| Enrollment requests (approve a family's class request; `EnrollmentRequestsManager`) | mounted only in `StudentsTab.tsx:17`, which nothing imports; the alert row links `/admin?tab=students` (`AdminAlerts.tsx:261`), a tab `Admin.tsx` does not have | **UNREACHABLE (dead mount)** |

Admin metric: **39 of 46** supported destinations reachable (85 %); 1 of those (`/teacher/videos`) only through a desktop breadcrumb.

## 3. Teacher, incl. teaching assistant (landing `/teacher/dashboard`)

TAs hold the `teacher` role (`ProtectedRoute.tsx:13-16`, `Index.tsx:78-86`) and see the same menu.

| Destination | Chain | Clicks |
|---|---|---|
| `/dashboard` -> `/teacher/dashboard` | Sidebar Dashboard (`navSections.ts:40`) | 1 (its active marker never lights: the item path is `/dashboard`, the page is `/teacher/dashboard`, `navSections.ts:140-141`) |
| `/schedule` | Sidebar Schedule & attendance (`navSections.ts:42-46`); dashboard link (`TeacherDashboard.tsx:453,802`) | 1 |
| `/teacher/attendance` (+`?session=`) | dashboard quick action (`TeacherDashboard.tsx:368,714`) or lesson row (`:773`); section tab (`SectionTabs.tsx:25`) | 1 |
| `/teacher/assignments` | Sidebar Assignments (`navSections.ts:48`) | 1 |
| `/teacher/journal` | Sidebar Class notes & reports (`navSections.ts:50-52`) | 1 |
| `/teacher/class-reports` | Class notes & reports > tab Lesson reports (`navSections.ts:53`) | 2 |
| `/teacher/lesson-report/:id` | ... > row (`TeacherClassReports.tsx:105`); bell `lesson_report_ready` (`NotificationBell.tsx:120-122`); recorder cue (`LessonReportCue.tsx:23`) | 2-3 |
| `/teacher/lesson-reports` (lesson monitor) | Class notes > tab "Lesson monitor", pilot classes only (`navSections.ts:55`, `Layout.tsx:67,117`) | 2 (pilot) / hidden by design |
| `/teacher/exam-reports`, `/teacher/level-defense` | Class notes > tab (`navSections.ts:56-57`) | 2 |
| `/teacher/my-student-works` | Sidebar Student work (`navSections.ts:63`) | 1 |
| `/teacher/smart-upload`, `/teacher/vocabulary-audit` | Student work > tab (`navSections.ts:64-65`) | 2 |
| `/teacher/resources` | Sidebar Teaching materials (`navSections.ts:71`) | 1 |
| `/teacher/resources`, `/teacher/language-support` | Teaching materials > tab (`navSections.ts`) | 2 |
| `/teacher/books` (Lesson decks & books) | Sidebar "Teaching materials" opens on it (1 Dec 2026: first tab, the section's entry); also the home's "Lesson deck" link, the lesson pop-up's "Deck" link and the class page's Materials tab, each with `?class=` | 1 |
| `/teacher/recorder`, `?tab=transcripts` | Sidebar Record & transcripts (`navSections.ts:76`) > tab (`TeacherLessons.tsx:44-49`) | 1 / 2 |
| `/teacher/leaderboards` | Sidebar Leaderboard (`navSections.ts:77`) | 1 |
| `/board-window/:classId` | Leaderboard > "New window" (`ClassLeaderboardShared.tsx:318`) or Classroom tools > Leaderboard (`LeaderboardTool.tsx:133`) | 2 |
| `/teacher/payroll` | Sidebar Payroll (`navSections.ts:78`) | 1 |
| `/teacher/classes/:id` | dashboard class card (`TeacherDashboard.tsx:676,730`) | 1 |
| `/teacher/videos` | dashboard "Video homework progress" (`TeacherDashboard.tsx:548`) | 1 |
| `/teacher/speakers/:id` | Schedule > today's lesson > "Who's speaking" (`AttendanceDrawer.tsx:324`); recorder (`DailyRecorder.tsx:501`) | 2-3 |
| `/transcript-matching` | lesson report > "Match transcripts" (`LessonRecord.tsx:61`) | 4 |
| **`/teacher/speakers`** | nothing links it | **UNREACHABLE** |
| **`/teacher/recorder/phone`** (phone as teacher mic) | typed only (`SetupWizard.tsx:218`, `PhoneLinkStatus.tsx:15`, `deviceLink.ts:430-431`) | **UNREACHABLE (URL only)** |
| **`/` teacher hub** (AttendanceMarking + AssignmentUpload + calendar) | bare domain only; nothing links `/` except NotFound (`NotFound.tsx:16`) | **UNREACHABLE** (duplicate of the dashboard, see register) |

Teacher metric: **27 of 30** reachable (90 %).

## 4. Student (landing `/student/dashboard`)

Nav by age band (`StudentNavBar.tsx:64-69`): teen and all bands on desktop get a rail of every destination
(`:273`); phone bands get a bottom bar plus More (`:146-150`); money sits behind Grown-ups for the younger bands
(`:139`, `GrownUps.tsx`). Picture Reader shows only when a set is switched on (`:136`) - intended.

| Destination | Clicks |
|---|---|
| Home, Homework, Lessons, Record (bar, `StudentNavBar.tsx:37-41,64-69`) | 1 |
| Class reports, Journal, Resources, Vocabulary (`/student/vocabulary`), My work, Class gallery, Videos, Picture reader, Defend level | 1 (rail) / 2 (More) |
| `?tab=schedule`, `?tab=reports`, `?tab=achievements` | 1 (teen rail) / 2 (Me, `MeLinks.tsx:24`) |
| `?tab=grownups` | 1 (younger bands) |
| `/tuition` | 1 (teen) / 2 (Grown-ups) |
| `/student/lessons/:id` | Lessons > row (`StudentLessons.tsx:73`) = 2 |
| `/student/assignments?homework=` | Class reports > review quiz (`LessonReports.tsx:307`) = 2-3 |
| `/schedule`, `/vocabulary` | not linked; aliases of `?tab=schedule` and `/student/vocabulary` (same component `App.tsx:221-222`) - not counted |

Student metric: **20 of 20** reachable. Quality issue: the desktop rail holds 17 items in one horizontal scroller.

## 5. Family (landing `/family/dashboard`)

The family shell has NO navigation: the header holds only ProfileSwitcher, bell, change password and the user menu
(`Layout.tsx:143-163`); `StudentNavBar` renders only for `role === "student"` (`Layout.tsx:165`). The only links on
the family dashboard are Tuition (`NeedsYouCard.tsx:73-74`) and each child's lesson reports
(`FamilyDashboard.tsx:422-428`). The student pages are written for "a student (or a parent viewing a child)"
(`ivoryScope.ts:47-49`) and their routes are unguarded (`App.tsx:203-215`).

| Destination | Chain | Clicks |
|---|---|---|
| `/tuition` | "Tuition" row (`NeedsYouCard.tsx:73`) | 1 |
| `/student/lesson-reports?student=` | child card > Reports (`FamilyDashboard.tsx:422-428`) | 1 |
| `/student/assignments`, `/student/journal` | bell only, when a matching notification exists (`NotificationBell.tsx:128-137`) | 2, conditional |
| **`/` family hub** (TuitionCard, schedule calendar, homework list; `Index.tsx:94-105`) | bare domain only | **UNREACHABLE** |
| **`/schedule`** | none | **UNREACHABLE** |
| **`/student/dashboard`, `/student/lessons`, `/student/lessons/:id`, `/student/resources`, `/student/my-work`, `/student/videos`, `/student/vocabulary`** | none | **UNREACHABLE** |

Family metric: **3 of 14** reachable without depending on a notification (21 %); 5 of 14 counting the bell.
Which child pages a parent should have is an owner decision (see IA below), but the schedule and homework list
are family features today (they are on the `/` family hub).

## 6. Palette-only destinations

None strictly: both palettes list only what the sidebar already lists (`CommandPalette.tsx:86-89`,
`AdminTopBar.tsx:195-216`). Palette items that do not do what they say:
- "New student" `/students?new=1` and "New family" `/families?new=1` (`AdminTopBar.tsx:222-223`): no page reads `new`
  (`Students.tsx:8-48`, nothing in `src/pages` reads it), so they only open the list.
- "Tuition" goes to Finance (`AdminTopBar.tsx:197`), not to `/tuition`.

## 7. Unauthorized links (shown to a role the guard then refuses)

| Link | Shown to | Guard | Effect |
|---|---|---|---|
| "View My Classes" -> `/classes` (`TeacherClassDetail.tsx:212-216`) | teacher (no-access card) | admin only (`App.tsx:163`) | "Access denied" toast, bounced to `/teacher/dashboard` (`ProtectedRoute.tsx:39-44`) |
| Breadcrumb "Lesson report" -> `/teacher/lesson-reports` (`breadcrumbs.ts:34`) on `/teacher/lesson-report/:id` | admin (desktop) | teacher only (`App.tsx:187`) | toast, bounced to `/dashboard` -> `/schedule`; for a non-pilot teacher it opens the pilot reader that is hidden from their menu. Parent should be `/teacher/class-reports`. |
| Teacher palette class search -> `/teacher/classes/:id` for any active class (`CommandPalette.tsx:102,147-148`) | teacher | page shows "No Access to This Class" for a class they do not teach (`TeacherClassDetail.tsx:200-208`) | soft refusal (RLS may already limit the list) |

## 8. Broken internal links

| Link | File:line | Problem |
|---|---|---|
| `/classes/${class_id}` (bell, `economy_request`) | `NotificationBell.tsx:126-127` | no such route: NotFound (`App.tsx:225`). Should be `/teacher/classes/:id` or `/admin/classes/:id` by role. |
| `/journal` (bell fallback) | `NotificationBell.tsx:140-141` | no such route: NotFound. |
| `/admin?tab=students` (alert "pending enrollment requests") | `AdminAlerts.tsx:261` | Admin has no `students` tab; falls to Overview (`Admin.tsx:71-72`). The manager it should open is unmounted (`StudentsTab.tsx:17`). |
| `/students/:id/tuition?month=` ("Open the bill") | `checkProblems.ts:156-160` | `Tuition.tsx:44-66` ignores `:id` for an admin and shows the whole-school month list. |
| `/schedule?date=` | `TeacherPayrollCalendar.tsx:82,87` | no reader of `date` (`GlobalCalendar.tsx:196-223` reads only `session`); also a full page reload (`window.location.href`). |
| `/students?new=1`, `/families?new=1` | `AdminTopBar.tsx:222-223` | parameter ignored. |
| `/class-report/:id` | `AttendanceDrawer.tsx:316` | works through a redirect (`App.tsx:72,190`); link the canonical `/teacher/lesson-report/:id` directly. (`SessionDetailDrawer.tsx:268` too, but that file is dead.) |
| Typed path `/teacher/recorder/phone` in UI text | `SetupWizard.tsx:218`, `PhoneLinkStatus.tsx:15`, `src/lib/recorder/deviceLink.ts:430-431` | a manual-URL dependency; needs a button and a QR/short link. |

`/teacher/transcripts` (`App.tsx:200`) is a redirect kept for old links; nothing in `src` links it. Keep.

## 9. Top-level navigation quality

| Role | Top-level items | 1280 px | 375 px | Notes |
|---|---|---|---|---|
| Admin | 6 groups, 28 entries (1+4+11+3+2+7, `navSections.ts:82-121`) | sidebar w-56 (`Layout.tsx:207`); 28 x 44 px + 6 headings is about 1.5k px, so the rail scrolls (`Layout.tsx:246` `overflow-y-auto`) unless groups are folded (`Layout.tsx:252-253`). Teaching alone has 11 entries. | phone menu drops down from the header, `max-h-[calc(100dvh-4rem)]` scroll (`Layout.tsx:448`); breadcrumbs and Quick jump are hidden below md (`AdminTopBar.tsx:122`) | two different homes: sign-in lands on `/schedule` (`Dashboard.tsx:20`), the bare domain and "Dashboard" go to `/admin` (`Index.tsx:42-43`, `navSections.ts:83`) |
| Teacher | 9 entries, 19 member pages (`navSections.ts:37-80`) | fits | phone menu, fits | "Dashboard" points at a redirect (`/dashboard`); the section entry opens its first tab, so "Class notes & reports" opens Journal, not reports |
| Student | 17 destinations (`StudentNavBar.tsx:36-54`) | one horizontal rail with scroll arrows (`StudentNavBar.tsx:297-321`) - 17 labels do not fit 1280 | 4-6 bottom buttons + More (`StudentNavBar.tsx:64-69`) | good grouping on phone; flat on desktop |
| Family | 0 | none | none | everything except Tuition and Reports is unreachable |

Naming inconsistencies (file:line):
- "Dashboard" (staff, `navSections.ts:40,83`) vs "Home" (student, `StudentNavBar.tsx:37`) vs "Family Dashboard" (`FamilyDashboard.tsx:305`) vs "Family hub"/"Teacher hub" (`Index.tsx:57`).
- Two pages titled "Lesson reports": `TeacherLessonReports.tsx:35,42` (menu label "Lesson monitor") and `/teacher/class-reports` (menu label "Lesson reports"); the route names are swapped relative to the labels (`lesson-reports` = monitor, `class-reports` = reports).
- "Record & transcripts" (menu) vs crumb "Recorder" (`breadcrumbs.ts:46`) vs page "Class recorder".
- "Leaderboard" (menu, `navSections.ts:77`) vs crumb "Leaderboards" (`breadcrumbs.ts:45`).
- "Student Work" (admin) vs "My student works" (teacher) vs "My work" (student).
- "Lesson decks & books" (menu, renamed from "Flipbooks" on 1 Dec 2026) at `/teacher/books`: views `?view=decks|book|manage`, opens on today's class (`src/lib/materialsEntry.ts`).
- "Level Defence" (menu) vs `level-defense` (routes and tab).
- "Smart Upload" vs "Smart Vocabulary" (`Vocabulary.tsx:25`) vs "Vocabulary audit".

## 10. Proposed information architecture (every existing deep link keeps working)

### Admin: 6 groups (was 6 groups / 28 entries; Teaching split)
1. **Today**: Overview (`/admin`), Schedule, Checks (`/admin?tab=reports&view=checks`, with the badge). One home: make `/dashboard` send admins to `/admin` (or the owner picks Schedule; one of them, not both).
2. **People**: Students (tabs: List, **Enrollment requests** - mount `EnrollmentRequestsManager`; make `/admin?tab=students` redirect to it), Families, Teachers & TAs, Classes (fold `/classes`' EnrollmentManager into ClassDetail > Enrollments or a Classes tab; redirect `/classes` -> `/admin?tab=classes`).
3. **Teaching**: Lesson reports (tabs: Reports, Match transcripts), Assignments, Video homework (`/teacher/videos`, new entry), Journal, Exam reports, Level Defence, Student work, Smart Upload, Vocabulary audit (new entry).
4. **Lessons & recording**: Record & transcripts (tabs: Record, Transcripts, **Phone microphone** `/teacher/recorder/phone`, **Who's speaking** `/teacher/speakers`), Flipbooks & decks, Resources (new admin entry), Language Support.
5. **Money**: Finance, Payroll, Reports. Per-child bill: `/students/:id?tab=tuition&month=` (make StudentDetail tabs URL-driven) and redirect `/students/:id/tuition` there.
6. **Front desk & system**: Announcements, Reception TV, Automation, Activity, AI actions, Data, Stars Sync, Audit clips, Voices, **Account & security** (`/admin?tab=account`, also as an item in the user menu).

### Teacher: 7 entries
Today (`/teacher/dashboard` directly, not `/dashboard`) | Schedule & attendance (Schedule, Attendance, Who's speaking) | My classes (Assignments, Video homework, Leaderboard; class pages from here) | Reports (Lesson reports, Lesson monitor [pilot], Journal, Exam reports, Level Defence, Match transcripts) | Student work (My student works, Smart Upload, Vocabulary audit) | Materials (Resources, Flipbooks, Language support) | Record (Record, Transcripts, Phone microphone) - and Payroll in the user menu or as an 8th entry if the owner prefers.
Redirect `/` for a teacher to `/teacher/dashboard` (retire the teacher hub).

### Student: keep the band bars; group the desktop rail
Home | Learn (Homework, Lessons, Class reports, Vocabulary, Resources, Picture reader) | Make (Record, My work, Videos, Class gallery, Journal) | Me (Achievements, Reports, Schedule, Defend my level) | Grown-ups (Tuition, wallet). Five groups, every URL unchanged.

### Family: add navigation (it has none)
Phone bottom bar / desktop tabs: Home (`/family/dashboard`) | Schedule | Homework | Reports | Tuition, with More for Journal, Lessons, Work and Videos of the selected child (owner decides which). Redirect `/` for a family to `/family/dashboard` and move the hub's TuitionCard, calendar and homework list into the family dashboard.

## 11. Metrics summary

| Role | Reachable / supported | Unreachable |
|---|---|---|
| Admin | 39 / 46 | account tab, `/classes`, `/tuition` (by name), `/teacher/resources`, `/teacher/vocabulary-audit`, `/teacher/speakers`, `/teacher/recorder/phone`; feature: enrollment requests |
| Teacher (incl. TA) | 27 / 30 | `/teacher/recorder/phone`, `/teacher/speakers`, `/` teacher hub |
| Student | 20 / 20 | none (aliases `/schedule`, `/vocabulary` not counted) |
| Family | 3 / 14 (5 with the bell) | `/` hub, `/schedule`, `/student/dashboard`, assignments, journal, lessons, lesson detail, resources, my-work, videos, vocabulary |
