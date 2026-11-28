# Page consolidation register (Project Aurelia, agent A7)

Read-only investigation, 29 Nov 2026. Every claim cites file:line. Verdicts: CONSOLIDATE, KEEP BOTH (why),
DELETE DEAD CODE, NEEDS OWNER DECISION. No merge across a permission boundary is proposed without saying so.
Companion: `NAVIGATION_REACHABILITY.md`, `registry/A7-navigation.json`.

---

## 1. Lesson reports: TeacherLessonReports vs TeacherLessonReportReview vs TeacherClassReports (+ `/class-report/:id`)

| | `/teacher/lesson-reports` TeacherLessonReports | `/teacher/class-reports` TeacherClassReports | `/teacher/lesson-report/:id` TeacherLessonReportReview |
|---|---|---|---|
| Job | lesson-monitor pilot reader: overnight report, voice groups to name, transcript, room audio (`TeacherLessonReports.tsx:17-24`, `VoiceGroups` import `:15`) | list of the caller's lessons of the last 21 days with report state (`TeacherClassReports.tsx:9-17`) | build, edit and approve one lesson's report; read-only "What was recorded" below (`TeacherLessonReportReview.tsx:26-34`, `LessonRecord` `:14`) |
| Guard | teacher only (`App.tsx:187`); menu entry pilot-only (`navSections.ts:55`) | teacher, admin (`App.tsx:188`) | teacher, admin (`App.tsx:189`) |
| Data | `useMyReports`, `useVoiceGroups`, `useRoomChunks` (`:11-13`) | `sessions`, teachers, TAs, session_participants (`:21-40`) | `useLessonReport` hooks (`:21-24`) |
| Unique | naming voice groups (the only thing that teaches voiceprints, AGENTS.md "four Lark mics"), audio playback, delete report | the list | approval, quiz, photos |

Legacy links: `/class-report/:id` redirect (`App.tsx:72,190`), still linked from `AttendanceDrawer.tsx:316`; breadcrumb parent maps `/teacher/lesson-report` to the PILOT list (`breadcrumbs.ts:34`), which admins cannot open.
Both pages are titled "Lesson reports" (`TeacherLessonReports.tsx:35,42`).

**Verdict: KEEP list + detail (different jobs); NEEDS OWNER DECISION on the pilot reader.** Recommended: make the
pilot reader a "Lesson monitor" section inside `/teacher/lesson-report/:id` (per lesson) with the pilot list as a
filter of `/teacher/class-reports`; keep `/teacher/lesson-reports` as a redirect. Until then: rename its title to
"Lesson monitor", point `PARENT_PAGES["/teacher/lesson-report"]` to `/teacher/class-reports`, and link
`/teacher/lesson-report/:id` directly from AttendanceDrawer. Keep `/class-report/:id` redirect forever (shared links).
Risk: medium (voice-group naming is teacher-only by DB; an admin must not gain it by a merge).

## 2. `/class-report/:sessionId` redirect
Inline redirect to `/teacher/lesson-report/:id` (`App.tsx:71-72,190`). **KEEP (legacy link), stop linking it**
(`AttendanceDrawer.tsx:316`). Risk: none.

## 3. Home pages: Dashboard.tsx vs Index.tsx vs role dashboards

| Page | Does | Lands |
|---|---|---|
| `/dashboard` Dashboard.tsx | redirect only: admin `/schedule`, teacher `/teacher/dashboard`, student `/student/dashboard`, family `/family/dashboard` (`Dashboard.tsx:19-28`); every sign-in goes here (`Auth.tsx:67`) | |
| `/` Index.tsx | admin -> `/admin`, student -> `/dashboard`; renders a **teacher hub** (AttendanceMarking, AssignmentUpload, GlobalCalendar, `Index.tsx:67-92`) and a **family hub** (FamilyGreeting, NeedsYouCard, TuitionCard, ScheduleCalendar, AssignmentsList, `Index.tsx:50-55,94-105`) | |
| `/teacher/dashboard` TeacherDashboard | the real teacher home (quick actions `TeacherDashboard.tsx:366-391`, classes, leaderboard) | teacher landing |
| `/family/dashboard` FamilyDashboard | children cards, NeedsYouCard, assistant (`FamilyDashboard.tsx:305-498`) | family landing |

Unique on Index only: the family schedule calendar and homework list (`Index.tsx:96-104`) - the family dashboard has neither, and the family has no nav to `/schedule` or `/student/assignments`. Teacher hub has nothing the dashboard lacks.
Also: admin has two homes (`/schedule` on sign-in, `/admin` from `/` and the menu).

**Verdict: CONSOLIDATE.** Index becomes a pure redirect like Dashboard (teacher -> `/teacher/dashboard`, family ->
`/family/dashboard`, no role -> a "no access" page, not the family hub). Move TuitionCard, the schedule and the homework
list into `/family/dashboard` first. Pick one admin home (owner). Keep `/` and `/dashboard` as entry redirects.
Risk: low; it touches the family landing, so do it with the family nav (reachability report section 10).

## 4. Student record: StudentDetail (admin) vs student profile components vs the family child view

| | `/students/:id` StudentDetail | family child card `/family/dashboard` | student/family pages `/student/*` |
|---|---|---|---|
| Guard | admin only (`App.tsx:160`) | any signed-in family (`App.tsx:216`, no guard) | unguarded routes, scoped by RLS + selected child |
| Shows | tabs Overview, Enrollments, Tuition, Attendance, Reports, Discounts, Account (`StudentDetail.tsx:151-157`) built from shared `components/student/*` (`:7-29`) | latest lesson, journey, points (`FamilyDashboard.tsx:375-476`) | the child's own work |

Shared building blocks (StudentOverviewTab, StudentTuitionTab) are already reused, not copied.
StudentDetail tabs are not URL-addressable (`StudentDetail.tsx:149` `defaultValue`), which is why the checks link a
separate `/students/:id/tuition` route - and that route renders the whole-school list (`Tuition.tsx:44-66`).

**Verdict: KEEP BOTH (different permission boundaries: admin vs family).** Fix: drive StudentDetail tabs from
`?tab=`, redirect `/students/:id/tuition?month=` -> `/students/:id?tab=tuition&month=`. Risk: low.

## 5. Class pages: ClassDetail (admin) vs TeacherClassDetail vs `/classes` vs ClassesTab

| | `/admin/classes/:id` ClassDetail | `/teacher/classes/:id` TeacherClassDetail | `/classes` Classes.tsx | `/admin?tab=classes` ClassesTab |
|---|---|---|---|---|
| Guard | admin (`App.tsx:167`) | teacher, admin (`App.tsx:174`); no-access card if not their class (`TeacherClassDetail.tsx:200-208`) | admin (`App.tsx:163`) + own check (`Classes.tsx:25`) | admin |
| Tabs/parts | Calendar, Enrollments, Homework, Leaderboard, Settings; archive/delete (`ClassDetail.tsx:61-112`) | Calendar, Roster, Leaderboard, Materials, Settings; live HUD, CEFR drafts, monitor (`TeacherClassDetail.tsx:12-19,245-252`) | ClassForm, ClassesList, **EnrollmentManager** (`Classes.tsx:52-57`) | ClassForm, class cards, archived classes (`ClassesTab.tsx:6-10,111`) |
| Reached | Classes tab card | teacher dashboard | nothing an admin can see (only `TeacherClassDetail.tsx:213`, shown to teachers) | sidebar |

**Verdicts:** ClassDetail vs TeacherClassDetail: **KEEP BOTH** (permission boundary; the shared parts already are
shared components such as `ClassLeaderboardShared`, `ClassBoardSettings`). `/classes` vs ClassesTab:
**CONSOLIDATE** into `/admin?tab=classes`; first confirm EnrollmentManager is covered by ClassDetail > Enrollments
(`ClassEnrollments`) or move it there; then redirect `/classes` -> `/admin?tab=classes` and change the teacher link
(`TeacherClassDetail.tsx:213`) to `/teacher/dashboard`. Risk: low-medium (enrolment writes).

## 6. StudentJournal page vs components/student/StudentJournal
Page = Layout + empty state + the component (`pages/StudentJournal.tsx:3,29`). **KEEP BOTH** (page/component split, not a duplicate).

## 7. Vocabulary at `/vocabulary` and `/student/vocabulary`
Same component on two routes (`App.tsx:221-222`); only `/student/vocabulary` is linked (`StudentNavBar.tsx:48`).
**CONSOLIDATE:** `/vocabulary` -> `<Navigate to="/student/vocabulary" replace>`. Risk: none.

## 8. TeacherTranscripts vs the recorder tab; TeacherRecorder vs TeacherLessons
`/teacher/recorder` (TeacherLessons) mounts `RecorderView` from `TeacherRecorder.tsx:16` and `TeacherTranscripts`
embedded (`TeacherLessons.tsx:6-7,52-56`); `/teacher/transcripts` redirects to `?tab=transcripts` (`App.tsx:200`).
`TeacherRecorder.tsx:44` (default export, a full page) and TeacherTranscripts' non-embedded mode are routed nowhere.
**KEEP** the merged page and the redirect; **DELETE DEAD CODE**: the default export of `TeacherRecorder.tsx` (move
`RecorderView` to `components/recorder/`) after checking no test imports it. Missing from the merged page: buttons
for Phone microphone (`/teacher/recorder/phone`) and Who's speaking (`/teacher/speakers`). Risk: low; the recorder is
live in lessons, so touch only the wrapper.

## 9. StudentGames.tsx
Routed nowhere (`App.tsx` has no import), imported nowhere (grep), a "Coming soon" card that also renders its own
`StudentNavBar` inside Layout (`StudentGames.tsx:7-8`, a double bar if routed). **DELETE DEAD CODE.** Risk: none.

## 10. Finance.tsx (and PayrollManager)
Routed nowhere; old Finance page with `PayrollManager`, `DiscountManager`, `SiblingDiscountCompute`,
`GenerateTuition`, `TuitionBulkDownload` (`Finance.tsx:1-40`). All but `PayrollManager` live in FinanceTab /
AutomationTab (`FinanceTab.tsx:5-7`, `AutomationTab.tsx:18`). `PayrollManager` is imported only by Finance.tsx and
is a second payroll screen, which AGENTS.md forbids ("Payroll is computed in ONE place").
**DELETE DEAD CODE** (Finance.tsx, PayrollManager.tsx). Risk: none at runtime; check `scripts/` first (no reference found).

## 11. Two toasters (ui/toaster + sonner)
Both mounted (`App.tsx:1-2,125-126`). shadcn `useToast` in 58 files (e.g. `AccountInfoManager.tsx:8`), sonner in
145 files. Two stacks can show at once in different corners. **CONSOLIDATE** on sonner: migrate the 58 callers,
then unmount `<Toaster />`. Risk: low, mechanical; do it file-owner by file-owner.

## 12. Two leaderboard components
`ClassLeaderboardShared` (staff: award points, history, new window; `ClassLeaderboardShared.tsx:53,318`) and
`StudentClassLeaderboard` (student/teen home and StudentOverviewTab; `StudentClassLeaderboard.tsx:42`). Both render
one `StyledClassBoard` and one calculation (`leaderboard/StyledClassBoard.tsx:4-5`, AGENTS.md leaderboard engine).
**KEEP BOTH** (staff controls vs a child's view; permission boundary). Risk: n/a.

## 13. Recording a payment: dialogs

| Component | Used by | Job |
|---|---|---|
| `RecordPaymentDialog` | AdminTuitionList (`:14,316`), AdminTuitionListEnhanced (`:12`) | one child's bill |
| `BatchPaymentDialog` | AdminTuitionListEnhanced (`:13`) | several children |
| `SmartFamilyPaymentModal` | FinanceTab (`:18,36`), Tuition admin (`Tuition.tsx:15,63`) | one family, split by the server |
| `BatchFamilyPaymentModal` | FinanceTab (`:19,37`) | many families |
| `QuickPayPanel` | FinanceTab quickpay (`:20,95`) | inline quick pay |
| `RecordedPaymentManager` | FinanceTab recorded (`:11,103`) | edit/delete recorded |
| `FamilyPaymentModal` | **nothing** (only its own file); referenced by `scripts/functionError.test.ts:33`, `scripts/pgtest/owing-month.test.mjs:118,123,134` | old family payment |
| `FamilyPaymentEditModal` | **nothing** | old edit |

**Verdict: NEEDS OWNER DECISION** for the six live ones (money; each goes through `record_admin_payment` and the
compare-and-set rule - do not merge without the money gatekeeper). **DELETE DEAD CODE:** `FamilyPaymentModal`,
`FamilyPaymentEditModal` - update the two tests in the same change. Risk: low for the deletion; high for any merge.

## 14. Tuition lists: `/tuition` (admin) AdminTuitionList vs Finance > Tuition AdminTuitionListEnhanced vs `/students/:id/tuition`
`/tuition` for an admin renders `AdminTuitionList` with URL month/filters (`Tuition.tsx:43-66`); Finance > Tuition
renders `AdminTuitionListEnhanced` (`FinanceTab.tsx:88-91`). Neither the sidebar nor the palette opens `/tuition`
("Tuition" goes to Finance, `AdminTopBar.tsx:197`); `/students/:id/tuition` renders the same `/tuition` page and
ignores `:id`. Unique to AdminTuitionList: month and filters kept in the URL (`Tuition.tsx:24-35`).
**CONSOLIDATE** into Finance > Tuition (`/admin?tab=finance&sub=overview`), carrying `month`/`filter`/`confirmation`
as query params; redirect admin `/tuition` there; redirect `/students/:id/tuition` per section 4. Family/student
`/tuition` stays (different permission boundary). Risk: medium (money screen; gatekeeper review).

## 15. Student "analytics" / points modals
`StudentAnalyticsModal` is one component used by both boards (`ClassLeaderboardShared.tsx:19-20,457`,
`StudentClassLeaderboard.tsx:15,143`). Points history exists twice: `admin/PointHistoryDialog`
(`ClassLeaderboardShared.tsx:13`, staff) and `student/PointsHistoryDialog` (`FamilyDashboard.tsx:18`, family).
**KEEP BOTH** (staff vs family scope); a shared presentational core is optional. Risk: n/a.

## 16. Student work galleries: `/admin/student-work` vs `/teacher/my-student-works`
Same `StaffWorkGallery`, `mode="admin" rpc="admin_work_gallery"` vs `mode="teacher" rpc="teacher_work_gallery"`
(`AdminStudentWork.tsx:21`, `TeacherStudentWorks.tsx:25`); guards admin-only vs teacher-only (`App.tsx:197-198`).
**KEEP BOTH** for now (the RPC is the permission boundary). Optional later: one path `/student-work` guarded
[teacher, admin] choosing the RPC by role, old paths redirect. NEEDS OWNER DECISION if merged.

## 17. Students page vs StudentsTab (dead) - enrollment requests lost
`StudentsTab.tsx` (EnrollmentRequestsManager, FamilyForm, StudentForm, list) is imported nowhere; `/students`
(`Students.tsx:8-48`) has the list and StudentForm but no EnrollmentRequestsManager. The admin alert for "pending
enrollment requests" links `/admin?tab=students` (`AdminAlerts.tsx:261`), which falls to Overview (`Admin.tsx:71`).
Families can still send requests (`ClassCatalog`, `InactiveStudentLanding.tsx:198`, `DemoDashboard.tsx:258`).
**CONSOLIDATE:** mount `EnrollmentRequestsManager` on `/students` (or a Students tab), point the alert there, then
**DELETE DEAD CODE** `StudentsTab.tsx`. Risk: low; the feature is currently unreachable.

## 18. Other dead code (verified with Grep: exported, imported nowhere in `src/`)

| File | Evidence | Verdict |
|---|---|---|
| `src/components/admin/tabs/TeachersTab.tsx` | no import; `/teachers` is `pages/Teachers.tsx` | DELETE DEAD CODE |
| `src/components/admin/AdminJournalView.tsx` | Admin uses `AdminJournalViewEnhanced` (`Admin.tsx:12`) | DELETE DEAD CODE |
| `src/components/teacher/TeacherJournalView.tsx` | page uses `TeacherJournalViewEnhanced` (`TeacherJournal.tsx:2`) | DELETE DEAD CODE |
| `src/components/admin/class/ClassCalendar.tsx` + `SessionDetailDrawer.tsx` | ClassDetail imports `ClassCalendarEnhanced` (`ClassDetail.tsx:8`); SessionDetailDrawer used only by ClassCalendar (`ClassCalendar.tsx:8`) | DELETE DEAD CODE |
| `src/components/admin/StudentTuitionOverview.tsx` | no import | DELETE DEAD CODE |
| `src/pages/StudentGames.tsx`, `src/pages/Finance.tsx`, `src/components/admin/PayrollManager.tsx` | sections 9-10 | DELETE DEAD CODE |
| `src/components/admin/FamilyPaymentModal.tsx`, `FamilyPaymentEditModal.tsx` | section 13 (update tests) | DELETE DEAD CODE |
| `TeacherRecorder.tsx` default export | section 8 | DELETE DEAD CODE (keep `RecorderView`) |

Before deleting, each owner re-greps `scripts/` (only the payment modal is referenced there today).
