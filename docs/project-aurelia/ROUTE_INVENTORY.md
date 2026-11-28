# Project Aurelia - A1 Route inventory

Source: `src/App.tsx` (66 `<Route>` elements, lines 144-225). Every page is `React.lazy`. Guard column = `ProtectedRoute allowedRole` in App.tsx; "none" = no `ProtectedRoute`. "Really reachable by" combines the guard, `StartupGuard` (no session on a cold load goes to `/auth` except the public paths `/`, `/auth`, `/auth/reset-password`, `/claim`, `/watch/*`; `src/components/StartupGuard.tsx` l.17-22), and in-page checks found by grep (`role ===`, `useSearchParams`, `useParams`). Where a page has no role check and I did not read it in full, it says "no in-page role check found (grep)". Database RLS is the real boundary for data on every page (see ROLE_PERMISSION_MATRIX.md).

`ProtectedRoute` behaviour (`src/components/ProtectedRoute.tsx`): no user goes to `/auth`; wrong role shows a toast and goes to `/teacher/dashboard` (teacher) or `/dashboard` (any other role). `allowedRole` that is exactly `"admin"` also wraps the page in `AdminUnlockGate` (once-per-session passkey/passcode). A teacher route that lists `["teacher","admin"]` has NO unlock gate for the admin.

Abbreviations: T = teacher (a teaching assistant also holds the `teacher` role), A = admin, F = family, S = student.

## 1. Every route

| # | Path | Page file (`src/pages/`) | Guard | Really reachable by | Route params | Query params the page reads | Redirects |
|---|---|---|---|---|---|---|---|
| 1 | `/` | `Index.tsx` | none | Any signed-in user. S -> `/dashboard`, A -> `/admin` (redirect inside page); T and F see the hub (`PageHero`, `FamilyGreeting`, `NeedsYouCard` for F with a child). Signed out: public path, then page sends to `/auth` | - | none | `StartupGuard`: session on `/` goes to `/dashboard` |
| 2 | `/auth` | `Auth.tsx` | none | Public | - | `next` (only an OAuth return path via `oauthReturnPath`) | signed-in user goes to `next` or `/dashboard`. Sign-up offers "I am a" Student / Family only |
| 3 | `/.lovable/oauth/consent` | `OAuthConsent.tsx` | none | Signed-in user approving an MCP agent connection | - | `authorization_id` | page redirects a signed-out user to `/auth?next=...`, BUT `StartupGuard` does not list this path as public, so a signed-out cold load is bounced to `/auth` first and the `next` is lost (code reading; not run) |
| 4 | `/auth/reset-password` | `ResetPassword.tsx` | none | Public (recovery link) | - | none read via router (reads the auth hash, unverified) | success goes to `/dashboard`; buttons to `/auth` |
| 5 | `/claim` | `ClaimAccess.tsx` | none | Public (printed access card; family locked out) | - | none | success to `/auth` or `/dashboard` |
| 6 | `/dashboard` | `Dashboard.tsx` | none | Any signed-in role (renders nothing; pure redirect) | - | none | A -> `/schedule`, T -> `/teacher/dashboard`, S -> `/student/dashboard`, F -> `/family/dashboard`; no user -> `/auth` |
| 7 | `/watch/:token` | `ParentVideos.tsx` | none | Public by secret link token (edge function `parent-video-page`, no JWT) | `token` | none | - |
| 8 | `/feedback` | `ReceptionFeedback.tsx` | none | Intended public (QR code on reception TV; page header says "No sign-in"). Not in `StartupGuard` `PUBLIC_PATHS`, so a signed-out cold load is redirected to `/auth` by code reading (not run). Flag for A5/A3: verify live. | - | none | - |
| 9 | `/teacher/videos` | `TeacherVideoDashboard.tsx` | T, A | T, A | - | none | - |
| 10 | `/students` | `Students.tsx` | A | A | - | none | - |
| 11 | `/students/:id` | `StudentDetail.tsx` | A | A | `id` (student) | none (local tabs: overview, enrollments, tuition, attendance, reports, discounts, account, `defaultValue`, not in URL) | - |
| 12 | `/teachers` | `Teachers.tsx` | A | A | - | none (local tabs: teachers, assistants, transfer, admins, points, leaderboard) | - |
| 13 | `/teachers/:id` | `TeacherProfile.tsx` | A | A | `id` (teacher) | none (local tabs: overview, schedule, classes, payroll, profile, files, audit, diagnostics) | - |
| 14 | `/classes` | `Classes.tsx` | A | A (in-page `role !== "admin"` check at l.25 as well) | - | none | - |
| 15 | `/families` | `Families.tsx` | A | A | - | none | - |
| 16 | `/families/:id` | `FamilyDetail.tsx` | A | A | `id` (family) | none | - |
| 17 | `/admin` | `Admin.tsx` | A | A | - | `tab` (see section 2.1) | - |
| 18 | `/admin/classes/:id` | `ClassDetail.tsx` | A | A | `id` (class) | `tab` (calendar default, enrollments, homework, leaderboard, settings) | tab change does `navigate(...?tab=)` (a history push, not replace) |
| 19 | `/admin/tuition-review` | `components/admin/TuitionReviewQueue` (not in `pages/`) | A | A | - | `month` (YYYY-MM, defaults to current) | - |
| 20 | `/students/:id/tuition` | `Tuition.tsx` | A | A at this path; the page branches on role (admin list vs child view) | `id` (student; admin) | `month`, `filter`, `confirmation` (admin branch only) | - |
| 21 | `/teacher/dashboard` | `TeacherDashboard.tsx` | T, A | T, A | - | none (local tab state) | - |
| 22 | `/board-window/:classId` | `ClassBoardWindow.tsx` | T, A | T, A (class scope by RLS; `is_teacher_of_class`) | `classId` | none | - |
| 23 | `/teacher/classes/:id` | `TeacherClassDetail.tsx` | T, A | T, A | `id` (class) | none (local tabs: calendar, roster, leaderboard, materials, settings) | - |
| 24 | `/teacher/payroll` | `TeacherPayroll.tsx` | T, A | T (own row from JWT), A (not read in full: what an admin sees here is unverified) | - | none | - |
| 25 | `/teacher/attendance` | `TeacherAttendance.tsx` | T, A | T, A | - | `session` (lesson id; also read and removed by `GlobalCalendar`) | - |
| 26 | `/teacher/assignments` | `TeacherAssignments.tsx` | T, A | T, A | - | none (local tabs: create, calendar, grade) | - |
| 27 | `/teacher/journal` | `TeacherJournal.tsx` | T, A | T, A | - | none | - |
| 28 | `/teacher/exam-reports` | `TeacherExamReports.tsx` | T, A | T, A | - | none | - |
| 29 | `/teacher/level-defense` | `TeacherLevelDefense.tsx` | T, A | T, A | - | none | - |
| 30 | `/teacher/leaderboards` | `TeacherLeaderboards.tsx` | T, A | T, A | - | none | - |
| 31 | `/teacher/resources` | `TeacherResources.tsx` | T, A | T, A | - | none | - |
| 32 | `/teacher/vocabulary-audit` | `TeacherVocabularyAudit.tsx` | T, A | T, A (in-page `role !== teacher && !== admin` at l.238) | - | none (local tabs: macro, micro) | - |
| 33 | `/teacher/books` | `TeacherBooks.tsx` | T, A | T, A | - | none (local tabs: present, decks, manage) | - |
| 34 | `/teacher/language-support` | `TeacherLanguageSupport.tsx` | T, A | T, A | - | none | - |
| 35 | `/teacher/lesson-reports` | `TeacherLessonReports.tsx` | T only | T only (an admin is redirected away); in the menu only for teachers of a lesson-monitor pilot class (`pilotOnly`, `navSections.ts` l.55) | - | none | - |
| 36 | `/teacher/class-reports` | `TeacherClassReports.tsx` | T, A | T (own lessons), A (all; `myLessons(userId, isAdmin)`) | - | none | - |
| 37 | `/teacher/lesson-report/:sessionId` | `TeacherLessonReportReview.tsx` | T, A | T of that lesson, A (RLS) | `sessionId` | none | - |
| 38 | `/class-report/:sessionId` | inline `ClassReportRedirect` in App.tsx | T, A | T, A | `sessionId` | none | `Navigate` to `/teacher/lesson-report/:sessionId` (replace) |
| 39 | `/transcript-matching` | `TranscriptMatching.tsx` | T, A | T, A | - | none | - |
| 40 | `/teacher/speakers` | `LessonSpeakers.tsx` | T, A | T, A (in-page admin branch at l.39) | - | none | - |
| 41 | `/teacher/speakers/:sessionId` | `LessonSpeakers.tsx` | T, A | same | `sessionId` | none | - |
| 42 | `/teacher/recorder` | `TeacherLessons.tsx` | T, A | T, A | - | `tab` (`transcripts` or default record), `class`, `lesson` (focus a lesson for "Paste a transcript") | - |
| 43 | `/teacher/recorder/phone` | `TeacherPhoneMic.tsx` | T, A | T, A | - | none | - |
| 44 | `/admin/student-work` | `AdminStudentWork.tsx` | A | A | - | none | - |
| 45 | `/teacher/my-student-works` | `TeacherStudentWorks.tsx` | T only | T only | - | none | - |
| 46 | `/teacher/smart-upload` | `TeacherSmartUpload.tsx` | T, A | T, A (admin branch l.214) | - | none (local tabs: general, vocab) | - |
| 47 | `/teacher/transcripts` | (none) | none | Any signed-in user, then redirected | - | - | `Navigate` to `/teacher/recorder?tab=transcripts` (replace) |
| 48 | `/student/dashboard` | `StudentDashboard.tsx` | none | Any signed-in user; real use is S and F with a selected child. No selected child and role student shows `DemoDashboard` (l.283). Admin or teacher opening it gets their own sidebar shell around a student page (not tested) | - | `tab` (dashboard default, achievements, schedule, reports, grownups) | - |
| 49 | `/student/assignments` | `StudentAssignments.tsx` | none | no in-page role check found (grep); needs a selected child | - | `homework` (opens one homework) | - |
| 50 | `/student/journal` | `StudentJournal.tsx` | none | same; empty state "choose a profile" without a child | - | none | - |
| 51 | `/student/resources` | `StudentResources.tsx` | none | same | - | none | - |
| 52 | `/student/my-work` | `StudentMyWork.tsx` | none | same | - | none | - |
| 53 | `/student/class-gallery` | `StudentClassGallery.tsx` | none | same | - | none | - |
| 54 | `/student/videos` | `StudentVideos.tsx` | none | same | - | none | - |
| 55 | `/student/record` | `StudentRecord.tsx` | none | same; opens the video homework directly when only one | - | none | - |
| 56 | `/student/language-support` | `StudentPictureReader.tsx` | none | same ("Picture Reader") | - | none | - |
| 57 | `/student/lessons` | `StudentLessons.tsx` | none | same | - | none | - |
| 58 | `/student/lessons/:id` | `StudentLessonDetail.tsx` | none | same | `id` (lesson) | none | - |
| 59 | `/student/lesson-reports` | `StudentLessonReports.tsx` | none | same (a family reaches it from `FamilyDashboard`) | - | `student` (child id to show) | - |
| 60 | `/student/defend-level` | `StudentDefendLevel.tsx` | none | same | - | none | - |
| 61 | `/family/dashboard` | `FamilyDashboard.tsx` | none | F (landing for family role); other roles: no in-page check found (grep) | - | none | - |
| 62 | `/schedule` | `Schedule.tsx` | none | All four roles; page branches on role (A can add/edit sessions, T "My Schedule", S "My Classes") | - | `cls`, `tch`, `st`, `todo`, `len` (calendar filters in the URL, via `PremiumCalendar` / `GlobalCalendar`; `GlobalCalendar` also consumes `session`) | - |
| 63 | `/tuition` | `Tuition.tsx` | none | S and F (child view); A (admin list; `month` honoured only for admin); T sees "Access denied" card in-page | - | `month`, `filter`, `confirmation` (admin only) | - |
| 64 | `/vocabulary` | `Vocabulary.tsx` | none | no in-page role check found (grep); per-user store `useVocabularyStore(user.id)` | - | none (local tabs: explore, bank, practice, fixit) | - |
| 65 | `/student/vocabulary` | `Vocabulary.tsx` | none | same page, student alias | - | none | - |
| 66 | `*` | `NotFound.tsx` | none | everyone | - | - | - |

Notes on the table
- The student routes (48-60) have no `ProtectedRoute` in App.tsx (l.203-216). On a cold load without a session `StartupGuard` bounces them to `/auth`; with a session any role can open them. The sidebar/nav of A and T does not link to them; the student nav (`StudentNavBar`) is rendered only for role `student`, not for family (Layout l.162).
- Orphan pages (exist in `src/pages/`, no `<Route>`): `Finance.tsx`, `StudentGames.tsx`. `TeacherRecorder.tsx` and `TeacherTranscripts.tsx` are not routed but are rendered inside `/teacher/recorder` (`TeacherLessons.tsx`).
- `src/lib/breadcrumbs.ts` `APP_ROUTES` must match this list exactly (`breadcrumbs.test.mjs`).

## 2. In-page sub-routes (URL-driven views)

### 2.1 `/admin?tab=` - `src/pages/Admin.tsx` (switch at l.30-67; default `overview`)
| `tab` value | Component | In admin sidebar? (`navSections.ts` `ADMIN_GROUPS`) |
|---|---|---|
| (none) / `overview` / any unknown | `OverviewTab` | "Dashboard" `/admin` |
| `classes` | `ClassesTab` | Classes |
| `assignments` | `AssignmentsOverview` | Assignments |
| `journal` | `AdminJournalViewEnhanced` | Journal |
| `exam-reports` | `ExamReportsTab` | Exam Reports |
| `finance` | `FinanceTab` | Finance |
| `payroll` | `PayrollTab` | Payroll |
| `reports` | `ReportsTab` | Reports |
| `account` | `AccountInfoTab` | NOT in sidebar; no `tab=account` link found by grep in `src/` (unverified how reached) |
| `automation` | `AutomationTab` | Automation |
| `data` | `DataTab` | Data |
| `activity` | `ActivityTab` | Activity |
| `announcements` | `AnnouncementManager` | Announcements |
| `stars-sync` | `StarsSyncTab` | Stars Sync |
| `ai-actions` | `AiActionsTab` | AI actions |
| `audit-clips` | `AuditClipsTab` | Audit clips |
| `level-defense` | `LevelDefenseTab` | Level Defence |
| `reception` | `ReceptionTab` | Reception TV |
| `voices` | `VoicesTab` | Voices |
`Admin` also accepts a `defaultTab` prop that overrides the query (not used by App.tsx). Tab change cross-fades via `AnimatePresence` keyed on `tab`.

Second level inside admin tabs (local React state unless stated):
- `FinanceTab` (`components/admin/tabs/FinanceTab.tsx` l.26): `?sub=` is written to the URL with `replace`; values `summary` (default), `overview` (labelled "Tuition"), `quickpay`, `bulk`, `recorded`, `audit`, `expenditures`, `discounts`, `sibling`. Month is local state (`currentMonth`), not in the URL. Buttons open modals: Single Family payment, Batch payment, Close Month.
- `ReportsTab` (`components/admin/tabs/ReportsTab.tsx`): depth `executive` / `top` / `forensic` / `checks` is local state; `?view=checks` is READ ONLY at first render (l.40), never written. Inside forensic: `trail` / `students`. The red menu badge links to `/admin?tab=reports&view=checks` (`Layout.tsx` entryOf).
- `DataTab`: local tabs export, import, integrity, logs, users, account, demo (`DataTab.tsx` l.152-158).
- `AutomationTab`: local tabs bulk, repair, gamification.
- `StarsSyncTab`: section choice stored in `localStorage["hec.stars.section.v1"]`.
- `ClassDetail` `/admin/classes/:id?tab=`: calendar, enrollments, homework, leaderboard, settings.
- `TuitionReviewQueue`: `?month=`.

### 2.2 `/student/dashboard?tab=` - `StudentDashboard.tsx`
Values: (none) = `dashboard`, `achievements`, `schedule`, `reports`, `grownups` (l.72-77 sync; panels at l.405-471). `StudentNavBar` links to `?tab=schedule|reports|achievements|grownups` and treats `/student` and `/student/` as the dashboard (l.119-130). `/student` has no route: it falls to `*` (NotFound) despite being listed in `IVORY_ROUTES` and `StudentNavBar` (unverified; no `<Route path="/student">` exists in App.tsx).

### 2.3 `/teacher/recorder` - `TeacherLessons.tsx`
`?tab=transcripts` (else record). `?class=<id>&lesson=<id>` focuses a lesson in the Transcripts panel. Both panels stay mounted and one is hidden so a recording is never interrupted (l.15-17, 55-56). `pick(t)` writes `{}` for record or `{tab}` with `replace`.

### 2.4 Other query-driven pages
| Page | Params | Behaviour |
|---|---|---|
| `/schedule` and `/teacher/attendance` (via `GlobalCalendar.tsx`, `PremiumCalendar.tsx`) | `cls`, `tch`, `st`, `todo=1`, `len=1`; `session=<id>` | filters persist in URL (`replace`); `session` opens a lesson's attendance drawer then is removed (`GlobalCalendar.tsx` l.219-223) |
| `/tuition`, `/students/:id/tuition` (admin) | `month`, `filter`, `confirmation` | admin month and list filters |
| `/student/assignments` | `homework` | open a homework |
| `/student/lesson-reports` | `student` | which child |
| `/auth` | `next` | OAuth return path only |
| `/.lovable/oauth/consent` | `authorization_id` | MCP connection consent |
| `/admin/tuition-review` | `month` | month of the queue |
| `/teacher/recorder` | see 2.3 | |

### 2.5 Local-state tab sets (NOT in the URL: not linkable, lost on refresh)
`StudentDetail` (7 tabs), `TeacherProfile` (8), `Teachers` (6), `TeacherClassDetail` (5), `TeacherAssignments` (3), `TeacherBooks` (3), `TeacherSmartUpload` (2), `TeacherVocabularyAudit` (2), `Vocabulary` (4), `TeacherDashboard` (1 trigger plus `tab` state), Reports depth, Data/Automation tabs. A navigation redesign that wants deep links must add URL params for these.

## 3. Shell navigation vs routes (for the redesign)
- Admin sidebar (`navSections.ts` l.82-121): 6 groups (Overview, People, Teaching, Money, Front desk, System), 28 single-member entries. 11 are real paths (`/admin`, `/students`, `/teachers`, `/families`, `/schedule`, `/teacher/class-reports`, `/admin/student-work`, `/teacher/smart-upload`, `/teacher/recorder`, `/teacher/books`, `/teacher/language-support`); the other 17 are `/admin?tab=...`.
- Teacher menu (l.37-80): one headless group; 4 multi-member sections use `SectionTabs` (Schedule & attendance, Class notes & reports, Student work, Teaching materials); the rest are single entries. The "Dashboard" entry points to `/dashboard` (a redirect page), not `/teacher/dashboard`. "Lesson monitor" (`/teacher/lesson-reports`) shows only for teachers of a pilot class.
- Routes in NO admin or teacher menu list (from `navSections.ts` against App.tsx only; A7 owns the full reachability graph): `/teacher/dashboard` (reached via `/dashboard`), `/teacher/videos`, `/teacher/speakers`, `/teacher/speakers/:sessionId`, `/teacher/recorder/phone`, `/transcript-matching`, `/teacher/classes/:id`, `/board-window/:classId`, `/admin/classes/:id`, `/admin/tuition-review`, `/students/:id/tuition`, `/teacher/lesson-report/:sessionId`, `/admin?tab=account`. An admin has no entry for `/teacher/payroll`, `/teacher/leaderboards`, `/teacher/resources` although the guard admits them.
- Student bar (`StudentNavBar.tsx` `NAV`, l.37-53): home, homework, lessons, class reports, record, schedule (tab), reports (tab), journal, tuition, achievements (tab), resources, vocabulary, my work, class gallery, videos, picture reader, defend level; age-band variants `ME` and `GROWNUPS` (l.57-58). Drawn only for role `student`; a family login sees no such bar. `FamilyDashboard` links to `/student/lesson-reports?student=<id>` (l.428).
