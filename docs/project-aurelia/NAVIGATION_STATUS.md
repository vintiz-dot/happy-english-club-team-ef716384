# Navigation status (Project Aurelia, thread T11)

**Where I am / next step:** items 1-8 done and committed on `aurelia/navigation` (from `df1bb894`). Nothing was
type-checked, rendered or run on this machine (lead's rule). Next step is the lead's: the checks in section 7.

## 1. Reachability, before and after

Counted as in `NAVIGATION_REACHABILITY.md` (visible UI from the role's landing page, palette not counted).

| Role | Before | After | What changed |
|---|---|---|---|
| Admin | 39 / 46 | 46 / 46 | Account & security, Enrolments (`/classes`), Enrolment requests (new page), Tuition by month (`/tuition`), Resources, Vocabulary audit, Who's speaking, Video homework in the menu; phone microphone a link |
| Teacher (incl. TA) | 27 / 30 | 30 / 30 | Who's speaking and Video homework as tabs; phone microphone a link; `/` hub resolved (redirect) |
| Student | 20 / 20 (desktop rail clipped 3-4 items at 1280 px) | 20 / 20, nothing clipped | desktop rail grouped into 7 top-level items |
| Family | 3 / 14 | 10 / 10 that work for a parent's login | new family navigation; 4 pages cannot work for a parent and 1 is unsafe (section 4) |

`scripts/pgtest/navigation-reachability.test.mjs` holds every route of `App.tsx` per role: in the role's
navigation, or named with its entry point (contextual), or explained as not for that role.

## 2. Chains to each formerly unreachable feature

Line numbers are on the branch head.

| Feature | Chain of visible controls |
|---|---|
| Admin account, passkeys, bank details `/admin?tab=account` | sidebar System > Account & security (`src/lib/navSections.ts:160`); or account menu > Account & security (`src/components/theme/UserMenu.tsx:146-151`) |
| Enrolment requests (`EnrollmentRequestsManager`) | sidebar People > Enrolment requests (`navSections.ts:119`) -> `/admin/enrollment-requests` (`src/App.tsx:97-118` page, route `:194`); Home > alert "pending enrollment requests" (`src/components/admin/AdminAlerts.tsx:261`) |
| `/classes` (EnrollmentManager) | sidebar People > Enrolments (`navSections.ts:117`) |
| `/tuition` admin month list | sidebar Money > Tuition by month (`navSections.ts:143`); palette "Tuition by month" (`src/components/AdminTopBar.tsx:197`) |
| `/teacher/resources`, `/teacher/vocabulary-audit` (admin) | sidebar Lessons & materials > Resources (`navSections.ts:137`); Teaching > Vocabulary audit (`:131`) |
| `/teacher/speakers` | admin: Lessons & materials > Who's speaking (`navSections.ts:135`); teacher: Schedule & attendance > tab Who's speaking (`:63`) |
| `/teacher/videos` | admin: Teaching > Video homework (`navSections.ts:125`); teacher: Assignments > tab Video homework (`:70`) |
| `/teacher/recorder/phone` | Record & transcripts > set-up wizard, the address is now a link opening a new tab (`src/components/recorder/SetupWizard.tsx:218`) |
| Family: everything | phone bottom bar Home / Schedule / Homework / Reports / More; from md a row under the header (`src/components/family/FamilyNav.tsx`, data `navSections.ts` FAMILY_NAV, mounted `src/components/Layout.tsx:201`) |

## 3. Links fixed

| Link | Was | Now |
|---|---|---|
| Bell `economy_request` (`NotificationBell.tsx:128`) | `/classes/:id` (404) | `/admin/classes/:id` for an admin, `/teacher/classes/:id` otherwise |
| Bell journal fallback (`NotificationBell.tsx:143`) | `/journal` (404) | the journal of the person's own area |
| Admin alert enrolment requests (`AdminAlerts.tsx:261`) | `/admin?tab=students` (fell to Overview) | `/admin/enrollment-requests` |
| "Open the bill" (`src/lib/checkProblems.ts:158`) | `/students/:id/tuition?month=` (showed the whole-school list) | `/students/:id`. Lost: the month; StudentDetail tabs are not URL-driven, so the admin presses Tuition and picks the month. `scripts/checkProblems.test.ts` does not assert this href (checked), so it stays consistent unchanged |
| Payroll calendar (`TeacherPayrollCalendar.tsx:82,87`) | `/schedule?date=` (nothing reads `date`) | `/teacher/attendance?session=<id>`: the lesson's register opens (the calendar's existing `?session=` deep link). A cancelled lesson shows the calendar's "could not open" note. Still a full reload (`window.location.href`, untouched) |
| Palette "New student" / "New family" (`AdminTopBar.tsx:223-224`) | `?new=1`, read by nothing | "Add a student (Students page)" -> `/students`, "Add a family (Families page)" -> `/families` (the add forms are on those pages) |
| Palette "Tuition" | Finance | "Tuition by month" -> `/tuition` |
| Breadcrumb parent of `/teacher/lesson-report/:id` (`src/lib/breadcrumbs.ts:36`) | pilot list `/teacher/lesson-reports` (admin refused) | `/teacher/class-reports` |
| Teacher no-access card "View My Classes" (`TeacherClassDetail.tsx:213`) | `/classes` (admin only; teacher bounced) | `/classes` for an admin, `/teacher/dashboard` for a teacher |
| `/feedback` (StartupGuard) | signed-out visitor sent to sign-in | public (lead's item, own commit) |

## 4. Family pages that cannot work for a family login (not linked; for the family / student threads)

| Page | Why |
|---|---|
| `/student/lessons`, `/student/lessons/:id` | find the child only by `students.linked_user_id = auth user` (`StudentLessons.tsx:49`, `StudentLessonDetail.tsx:47`): empty for a parent |
| `/student/my-work` | `MyWorkGallery.tsx:173`, same lookup |
| `/student/vocabulary`, `/vocabulary` | the word bank is keyed by the signed-in user (`useVocabularyStore` `user_id`; `SrsReviewDeck.tsx:92` linked_user_id): a parent sees their own empty bank |
| `/schedule` | `GlobalCalendar` has no family branch (`GlobalCalendar.tsx:133-186`): for a family the sessions query runs with no filter of its own, so only RLS decides what it shows. Not linked; the family Schedule item is the child's own timetable `/student/dashboard?tab=schedule` |

Notes for the family threads: the child pages a parent now reaches are banded by the child's age (`useAgeBand` on `/student/*`) and some headings speak to the child ("My Exam Reports", "My Classes").

## 5. Other changes

- Teacher sections open their most-used tab (Schedule & attendance -> Attendance, Class notes & reports -> Lesson reports) or the person's last tab there (`localStorage` `hec-nav-last-tab`, section id -> menu path, no names).
- Tab strip: a fade at a clipped edge on a phone, current tab scrolled into view (`SectionTabs.tsx`).
- "Home" in every role (admin and teacher menus, breadcrumb); routes unchanged. Teacher Home now lights on `/teacher/dashboard`.
- Student: the desktop rail is Home, Homework, Learn, My work, Class, Me (menus) and Tuition (teen) or Grown-ups. Junior's phone bar had six buttons; it now has five and Lessons moved into More (a band-rule change: revert `STUDENT_BAR.junior` in `navSections.ts` if the owner wants Lessons on the bar and Me in More instead).
- `/`: teacher -> `/teacher/dashboard`, family -> `/family/dashboard` explicitly (StartupGuard already did this on a cold load, so the hubs were never seen); a role-less account gets a short "being set up" note. Unique to the hubs: AttendanceMarking (teacher), TuitionCard, ScheduleCalendar, AssignmentsList (family). All their content is reachable elsewhere; the hub components are kept unrouted (`TeacherHub`, `FamilyHub` in `pages/Index.tsx`).
- Admin breadcrumb labels match the menu (Lesson monitor, Record & transcripts, Leaderboard, Who's speaking, Video homework).

## 6. Vietnamese drafts added (`src/lib/copy/navigation.ts`, all `draft: true`)

| Key | English | Vietnamese draft |
|---|---|---|
| family.nav | Family | Gia đình |
| family.home | Home | Trang chủ |
| family.schedule | Schedule | Lịch học |
| family.homework | Homework | Bài tập |
| family.reports | Reports | Báo cáo |
| family.tuition | Tuition | Học phí |
| family.examReports | Exam reports | Kết quả kiểm tra |
| family.journal | Journal | Nhật ký |
| family.videos | Videos | Video của con |
| family.classGallery | Class gallery | Góc của lớp |
| family.resources | Resources | Tài liệu |
| family.more | More | Thêm |
| family.close | Close | Đóng |
| family.viewing | Viewing: {name} | Đang xem: {name} |
| family.switchHint | To see another child, choose the name at the top of the page. | Để xem con khác, hãy chọn tên ở phía trên trang. |
| student.group.learn | Learn | Học |
| student.group.make | My work | Bài của con |
| student.group.class | Class | Lớp |
| student.group.me | Me | Của con |

Also in `pages/Index.tsx` (role-less note): "Bạn đã đăng nhập, nhưng nhà trường chưa cấp quyền cho tài khoản này. Vui lòng liên hệ văn phòng nhà trường, rồi đăng nhập lại." (draft, inline: Index is not a family/student surface).

## 7. For the lead (I could not do these inside my files)

1. Register `scripts/pgtest/navigation-reachability.test.mjs` in `scripts/pgtest/run.mjs`; alone: `node scripts/pgtest/navigation-reachability.test.mjs` (needs esbuild, already a dev dependency).
2. `scripts/pgtest/nav-sections.test.mjs` will fail on purpose-changed counts: admin entries 28 -> 36 (line 42) and headings now `['Overview','People','Teaching','Lessons & materials','Money','Front desk','System']` (line 43). Everything else in it still holds.
3. `scripts/pgtest/breadcrumbs.test.mjs:53` expects the lesson-report parent `/teacher/lesson-reports`; it is now `/teacher/class-reports` (the fix the audit asked for). `/admin/enrollment-requests` is in `APP_ROUTES`.
4. `src/components/chat/AssistantLauncher.tsx:22`: `aboveBar = role === "student"` must include `"family"`, or the assistant bubble sits on the family bar's More button on a phone.
5. Not mine, still typed addresses: `PhoneLinkStatus.tsx:15` and `src/lib/recorder/deviceLink.ts:430-431` (plain strings). `AttendanceDrawer.tsx:316` still links `/class-report/:id` (works through the redirect).
6. Admin thread: StudentDetail tabs from `?tab=` (so "Open the bill" can carry the month); `EnrollmentRequestsManager` returns nothing on a failed read (failure looks like "no requests").
7. Owner decision: the admin's home is `/schedule` after sign-in (`Dashboard.tsx:20`) but `/admin` from `/` and the menu's Home.
8. A1 thread: a role-less account still gets a blank `/dashboard` (a redirect there would flash a wrong page right after sign-in, because the role arrives after the user in `useAuth`).

What to check by eye (preview harness `preview/visual-ux`): `?screen=family` at 375 px (bar, More sheet, safe area, the bubble overlap of item 4) and at 768 / 1280 px (row, More menu below xl, "Viewing:" with two children); `?screen=teacher` (Home lit, tab strip fade on a phone); `?screen=admin-overview` (new entries, 7 headings, account menu item); `?screen=student-home&born=2020`, `&born=2016`, `&born=2013`, `&born=2009` at 1280 px (grouped rail, menus) and 375 px (junior bar of five).

# Round 2 (corrective, branch `aurelia/navigation-r2`, base `b38d1a50`)

Written, not run: nothing type-checked, tested or rendered on this machine.

| # | Item | State | Where |
|---|---|---|---|
| 1 | Admin regrouping | done | `navSections.ts` ADMIN_GROUPS: Home (no heading), People 4, Classes & lessons 8, Learning 8, Materials 3, Money 4, Front desk 2, System 6 = 36, none twice. "Enrolments" is "Move or end enrolments". Sentence case. Home lit on `/admin` with any query but `tab` (`currentWithout`) and on `?tab=overview`; detail pages light their list (`alsoOn` "/x/*", new "/x?*" = any query). Mobile menu has the brass mark |
| 2 | One name per page | done in the shell | `breadcrumbs.ts` `pageTitle` / `isHomePage`: header, breadcrumb and `document.title` say "Home" on the four homes, the tab's name on a home's tab; the recorder's "● RECORDING - " prefix is kept, `/teacher/recorder` keeps its own title |
| 3 | Admin landing after sign-in | unchanged | `Dashboard.tsx` still `/schedule` (owner) |
| 4 | One arrival | done | Layout's `motion.main` fade removed; pages arrive via `Page` or Admin's tab fade. Student/family header and desktop nav are one sticky block (no fixed 57/65 px offsets) |
| 5 | Offline | done | `App.tsx` never unmounts the app when the connection drops; `OfflineNotice.tsx` (new) is a fixed status panel (Hide; "Back online" for 4 s); no reload on reconnect (`useNetworkStatus`, which reloaded, is no longer used). `OfflineFallback` only on a cold start offline, reloading once online |
| 6 | Pilot reader link | done | `TeacherLessonReports.tsx` "Open this lesson's report" -> `/teacher/lesson-report/:session?view=recording` |
| 7 | Deep links | done | breadcrumb tabs per page (`TAB_LABELS_BY_PAGE`) and views (`?sub=` Finance, `?view=` Reports / lesson report); `PALETTE_SHORTCUTS` (Grade homework, Homework calendar, Transcripts; Checks, Tuition audit, Teaching assistants, Transcripts); Assignments and Record lit on any of their `?tab=` |
| 8 | Family nav | done | desktop row Home, Schedule, Homework, Reports, Tuition, More at every width (no ten-item wall at xl); phone More is a Radix Sheet (modal, focus trap, Escape, focus back); assistant bubble hidden on `/family/dashboard` |
| 9 | Student nav | done | group names bilingual per band; "My work" -> "Make"; My Classes under Me on both forms, Class Reports under Class; More = Radix Sheet with the rail's headings (`studentMoreGroups`); smooth scroll only at motion "full"; bar height in `--hec-bottom-bar` on `<html>` (`src/components/bottomBar.ts`, measured, removed when no bar) |
| 10 | Shortcut key | done | `shortcutLabel()`: "⌘K" on Apple, "Ctrl K" elsewhere; `aria-keyshortcuts` |
| 11 | 375 px header | done | 44 px menu button, title wraps, bell + account menu; Change password gone from every Ivory header, now "Change password" in the account menu (opens ChangePassword's own dialog; focus returns to the menu button); the old look keeps its button (it has no account menu); Install icon-only in the student/family header, ghost 44 px rows in the sidebar |
| - | Enrolment requests wrapper | done | `App.tsx`: Layout + manager only |

Test expectations changed: `nav-sections.test.mjs` headings now `['People','Classes & lessons','Learning','Materials','Money','Front desk','System']` with Home unlabelled (asserted apart), plus new checks (8 max, monitor tools together, sentence case, Home lit, detail pages lit, Assignments on `?tab=grade`). `breadcrumbs.test.mjs`: `/admin?tab=finance` -> `[["Home","/admin"],["Finance",null]]` (was "Admin"), plus home pages, Finance > Audit, Reports > Checks, profile tab, unknown tab, teacher Grade, `pageTitle`. `navigation-reachability.test.mjs`: More groups = More, Me holds the schedule, no group named like its item, palette shortcuts open allowed routes.

Needs the lead:
- Page titles the shell now maps (one-word change if wanted): `TeacherDashboard.tsx:430` "Dashboard", `FamilyDashboard.tsx:434` "Family Dashboard", `StudentDashboard.tsx:299,311,334,363,369,441` "Dashboard" -> "Home".
- `AssistantLauncher.tsx`: the student/family bubble (`bottom-[calc(4.75rem+...)]`) sits on the early band's taller bar; use `bottom-[calc(var(--hec-bottom-bar,4.75rem)+0.5rem)]`.
- `PWAInstallButton.tsx` (auth): the native `<install>` branch is browser-drawn (the grey bar in dark).
- `src/hooks/useNetworkStatus.tsx` is unused now; its owner may delete it.
- Offline + lazy chunk: opening a page not loaded yet while offline fails its import and `chunkReload` reloads once (the recorder-busy guard still holds); an offline branch there would be safer.

## Teaching materials opens on the decks (1 Dec 2026)
- Measured before: today's deck from the menu 6 clicks (Teaching materials, opens Resources, Flipbooks tab, Lesson Decks tab, class dropdown, class, Present); class book 4+ (opened on the first book in the list); the page hid the menu and its only exit went to the dashboard.
- Now: the "Teaching materials" entry opens `/teacher/books` ("Lesson decks & books", first tab; Resources and Language support follow, same order for the admin's "Materials"). The page keeps `?view=decks|book|manage` (old "present" = book) and the shared `?class=` / `?session=`; it picks the class by `src/lib/materialsEntry.ts` (address, lesson on now or next today, last used on this device as an id, the only class, none; held by `materials-entry.test.mjs`). The normal menu is back (no `hideNavigation`); the classroom-tools button is the layout's, and the page mounts its own only while full screen.
- Direct links: the home's "Lesson deck" (beside Materials), the Schedule lesson pop-up's "Deck" (`AttendanceDrawer`, not for a cancelled lesson), the class page's Materials tab (Lesson decks, Class book, Resources, Picture sets), palette "Lesson decks" and "Class book". Every old URL still works.
