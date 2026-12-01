# Preview screens (Project Aurelia QA harness)

The preview harness (`preview/visual-ux/`) mounts the real pages over a fake Supabase client with made-up
people: no sign-in, no real data, no network. Open `http://localhost:8091/?screen=<id>&<parameters>`.

Every screen honours:

- `&state=ok` (default) the made-up data; `&state=error` every read of the page fails the way a dropped
  connection does (`TypeError: Failed to fetch`; an edge function answers `FunctionsFetchError`);
  `&state=empty` every read succeeds with nothing; `&state=loading` every read is left unanswered (writes still
  answer). The sign-in (`user_roles`), the profile name (`profiles`) and the bell (`notifications`) answer in every
  state, so the page's own state is what shows. The original screens (first table) keep their own, narrower
  error and empty lists; `loading` is new for them too.
- `&theme=light|dark`.

The fake fails loudly. Every line starts `[preview:<screen>]` and goes to `console.error` (also collected in
`window.__errs` by `index.html`): a table, column, rpc or edge function the project does not have
(`schema.generated.ts`, rebuilt with `node preview/visual-ux/build-schema.mjs` from `types.ts`, every migration and
`supabase/functions`); a fixture row with a scalar key the real table lacks (`FIXTURE BUG`); a real name the
screen has no fixture for (a table is answered empty, an rpc or function with an error; on an original screen
an unfixtured rpc or function still answers `{ data: null }` as it always did). Any fetch to another host is
refused and logged (ARASAAC lookups answer `[]`).

## Added screens

| Screen id | Role | Real path | Parameters | Page file | ok / error / empty / loading |
|---|---|---|---|---|---|
| `auth` | signed out | `/auth` | `&admins=1\|0`, `&login=ok\|`&claim=ok|bad|locked|refused|unknown|nonet|down`, `&login=bad` | `src/pages/ClaimAccess.tsx` | Code form; submit: ok signs in (returns to the form), bad = the uniform "code not valid" line, locked = the 429 rate-limit sentence, refused = password refused, unknown = a sentence the page does not know, nonet = the request never completed, down = a 503 with no readable body; claim=ok with login=bad = saved but not signed in |` | `src/pages/Auth.tsx` | Sign-in form (`admins=0` adds "System setup required"); error: form without the notice; empty: same; loading: form, admin check pending |
| `auth-reset` | signed out | `/auth/reset-password` | `&recovery=1\|0`, `&login=ok\|`&claim=ok|bad|locked|refused|unknown|nonet|down`, `&login=bad` | `src/pages/ClaimAccess.tsx` | Code form; submit: ok signs in (returns to the form), bad = the uniform "code not valid" line, locked = the 429 rate-limit sentence, refused = password refused, unknown = a sentence the page does not know, nonet = the request never completed, down = a 503 with no readable body; claim=ok with login=bad = saved but not signed in |` | `src/pages/ResetPassword.tsx` | "Checking your link" for 0.6 s, then the new-password form (`recovery=0` stays on checking); `login=bad` makes Save fail in place |
| `claim` | signed out | `/claim` | `&claim=ok|bad|locked|refused|unknown|nonet|down`, `&login=bad` | `src/pages/ClaimAccess.tsx` | Code form; submit: ok signs in (returns to the form), bad = the uniform "code not valid" line, locked = the 429 rate-limit sentence, refused = password refused, unknown = a sentence the page does not know, nonet = the request never completed, down = a 503 with no readable body; claim=ok with login=bad = saved but not signed in |\|bad\|locked` | `src/pages/ClaimAccess.tsx` | Code form; submit: ok signs in (returns to the form), bad = the uniform "code not valid" line, locked = the 429 rate-limit sentence |
| `parent-videos` | signed out | `/watch/preview-token-not-real` | `&link=ok\|`&claim=ok|bad|locked|refused|unknown|nonet|down`, `&login=bad` | `src/pages/ClaimAccess.tsx` | Code form; submit: ok signs in (returns to the form), bad = the uniform "code not valid" line, locked = the 429 rate-limit sentence, refused = password refused, unknown = a sentence the page does not know, nonet = the request never completed, down = a 503 with no readable body; claim=ok with login=bad = saved but not signed in |` | `src/pages/ParentVideos.tsx` | Two approved videos for Lê Minh Khôi; bad = "link wrong or expired"; error = ErrorState with Retry; empty = "no approved video yet"; loading = skeleton |
| `feedback` | signed out | `/feedback` | none | `src/pages/ReceptionFeedback.tsx` | Feedback form; submit answers after 250 ms (stored nowhere) |
| `not-found` | signed out | `/this-page-does-not-exist` | none | `src/pages/NotFound.tsx` | The app's not-found page |
| `family-tuition` | family | `/tuition` | `&bill=paid\|part\|due\|overdue\|held\|unresolved\|none` (default due) | `src/pages/Tuition.tsx` | Lê Minh Khôi's month: paid (sibling discount, settled), part (1,000,000 paid), due, overdue (600,000 carried in), held (closed-month sentence), unresolved (UnresolvedPanel), none (EmptyState); error: ErrorState; loading: statement skeleton |
| `c4fam-tuition` | family | `/tuition` | `&left=owing\|clear\|unknown\|none\|fail`, `&link=left`, `&marks=fail\|pending`, `&free=1`, `&bill=`, `&bill2=` (C4 FAM; ids `#left-children`, `#tuition-lessons`) | `src/pages/Tuition.tsx`, `family/tuition/*` | Khôi with three children who have left (still to pay / nothing left / could not be checked), a free place, the marks states; `screens/c4fam.ts` |
| `c4fam-reports` | family | `/student/lesson-reports` | `&roster=failnow` (the roster fails 0.6 s after load and is re-asked at once), `&link=left\|other` | `src/pages/StudentLessonReports.tsx` | as family-reports; `screens/c4fam.ts` |
| `c4stu-video` | student | `/student/assignments?homework=` | `&born=2009\|2018`, `&drive=send`, `&vupload=fail\|hang`, `&video=sent` (C4 STU) | `student/HomeworkSubmission.tsx`, `video-homework/*` | video homework in the sheet: the band's recorder, sending, failed with Try again, the saved result; `screens/c4stu.ts` |
| `c4stu-record` / `c4stu-catalog` / `c4stu-schedule-later` | student | `/student/record`, catalogue, schedule | `&born=`, `&req=failed` | `pages/StudentRecord.tsx`, catalogue, schedule | Record my video; the catalogue's request states; the next class two weeks ahead; `screens/c4stu.ts` |
| `fin-periods` (C4, C5) | admin | `/admin?tab=finance` | today held at 20 Nov 2026; `&open=family\|batch\|close`, `&family=nguyen`, `&read=fail\|missing\|limit`, `&families=fail`, `&pending=recorded\|notrecorded\|unknown\|deleted\|old\|aged\|legacy\|other`, `&ago=<minutes>` (C6), `&leftrun=mine\|other` (C6), `&keep=1`, `&batchrun=going`, `&step=configure\|results`, `&paylimit=1`, `&confirm=1` | `Smart/BatchFamilyPaymentModal.tsx`, `PendingFamilyPayments.tsx`, `CloseMonthDialog.tsx`, `FinanceSummary.tsx` | a closed October on any date; every family payment state with no click. `&pending=` seeds the payment in flight into **localStorage** (the store the dialogs read, `inFlightStorage()`), owned by the preview admin (`ME.userId`), sent 12 min ago (inside the 30-minute Send-again window); `aged` = sent 3 h ago (no Send again), `legacy` = no owner (aged form), `other` = another admin's entry (C6: shown, "Sent by another admin at HH:MM", holds Record, never Send again). `&ago=15` sets the age (past 10 min a "not recorded" offers "It was not recorded: forget it"). `&leftrun=mine\|other` seeds a Batch run whose results were not seen (Nguyễn recorded, Phạm sent with no answer seen, Trần not sent). Without `&pending` / `&leftrun` their stores are emptied on load unless `&keep=1`. URLs: `status/C6-FIN.md`. Until C5 the fixture wrote sessionStorage, so the r8 pending captures showed no panel (R8 Major 3). `screens/c4fin.ts` (URLs in `status/C4-FIN.md` and `status/C5-FIN.md`) |
| `c4adm-schedule-week-2` / `-week-3` / `c4adm-schedule-day-3` | admin | `/schedule` | - | `calendar/TimeGridView.tsx` | 2 and 3 lessons in one slot: numbered boxes and the class-name key; `screens/c4adm.ts` |
| `c4adm-home-register` | admin | `/admin` | - | `admin/TodayAgenda.tsx`, `aurelia/Split.tsx`, `aurelia/StatusBadge.tsx` | the home at 1024 with a long class name and the register badge |
| `c4adm-student-own-rate` / `-class-fee` / `-free-place` | admin | `/students/:id` | - | `admin/student/StudentOverviewTab.tsx` | the session rate: the child's own rate, the class fee, a free place |
| `c4li-report`, `-report-problems`, `-approve-busy`, `-approve-failed`, `-approve-failed-page`, `-classlist-loading`, `-classlist-failed`, `-record-failed`, `-recording-abandoned`, `-voices-stale` | teacher / admin | `/teacher/lesson-report/:id`, Voices | - (the preview presses and scrolls by itself) | `lessonWorkspace/*`, `ConfirmDestructiveDialog.tsx`, `admin/voice/*` | the Report region and every state R7 could not see; `screens/c4li.ts` |
| `c4li-reset-switch` / `-reset-signedout` / `-reset-failedlink` | signed out | `/auth/reset-password` | `&switch=1\|2` | `pages/ResetPassword.tsx` | the reset page's account switch, signed-out notice and failed link |
| `c4-register-slow` / `-saved` / `-failed` / `-saved-toast` | teacher | `/teacher/attendance` | `&reset=1` (first time in a tab), `&autosave=0` | `admin/class/AttendanceDrawer.tsx` | the register's save states with no click (a small autopilot presses Save); `screens/c4tch.ts` |
| `c4-class` / `c4-home-grading` / `c4-tools-bar` | teacher | class page, home, lesson report | use 390 for `c4-tools-bar` | `teacher/ClassLessonsBlock.tsx`, `TeacherDashboard.tsx`, `classroom-tools/ClassroomToolsLauncher.tsx` | the class page's lesson times; homework waiting to be graded; the tools tab over a page with a bottom bar |
| `teacher-books` | teacher | `/teacher/books` | `&view=decks\|book\|manage`, `&class=cls-t1\|cls-t2` | `src/pages/TeacherBooks.tsx`, `lessonDecks/LessonDecksPanel.tsx` | Lesson decks & books on the teacher's three classes, two class books and one shared book; opens on today's class (`materialsEntry.ts`); `screens/teacher.ts` |
| `admin-students` | admin | `/students` | none | `src/pages/Students.tsx` | Seven children incl. "Nguyễn Hoàng Phương Thảo Nguyên"; error / empty / skeleton |
| `admin-student` | admin | `/students/stu-han` | `&tab=overview\|enrollments\|tuition\|attendance\|reports\|discounts\|account`, `&who=missing` | `src/pages/StudentDetail.tsx` | Nguyễn Gia Hân's profile; `who=missing` = not found; error = ProfileLoadFailed; loading = ProfileSkeleton |
| `admin-teachers` | admin | `/teachers` | `&tab=teachers\|assistants\|transfer\|admins\|points\|leaderboard` | `src/pages/Teachers.tsx` | Two active teachers, one archived, one TA, three logins |
| `admin-teacher` | admin | `/teachers/tch-ha` | `&tab=overview\|schedule\|classes\|payroll\|profile\|files\|audit\|diagnostics` | `src/pages/TeacherProfile.tsx` | Cô Trần Thu Hà; payroll from the existing calculate-payroll fixture |
| `admin-families` | admin | `/families` | none | `src/pages/Families.tsx` | Two families |
| `admin-family` | admin | `/families/fam-1` | none | `src/pages/FamilyDetail.tsx` | Nguyễn family, two children |
| `admin-classes` | admin | `/admin?tab=classes` | none | `src/components/admin/tabs/ClassesTab.tsx` | Four active classes with counts |
| `admin-class` | admin | `/admin/classes/cls-a1` | `&tab=calendar\|enrollments\|homework\|leaderboard\|settings` | `src/pages/ClassDetail.tsx` | Starters Stars: two weeks of lessons back, one forward |
| `admin-schedule` | admin | `/schedule` | none | `src/pages/Schedule.tsx` | The school calendar |
| `admin-finance` | admin | `/admin?tab=finance` | `&sub=summary\|overview\|quickpay\|bulk\|recorded\|audit\|expenditures\|discounts\|sibling`, `&month=` | `src/components/admin/tabs/FinanceTab.tsx` | The six bills of adminFixtures plus the long-named child's; error: the views' ErrorStates |
| `admin-reports` | admin | `/admin?tab=reports` | `&view=checks` (else executive), `&problems=0` | `src/components/admin/tabs/ReportsTab.tsx` | Checks: three problems (a missing bill, a bill that differs, an Absent mark contradicted by proof); `problems=0` or empty = "nothing needs you" |
| `admin-account` | admin | `/admin?tab=account` | none | `src/components/admin/tabs/AccountInfoTab.tsx` | Profile card, security card, made-up bank details |
| `admin-data` | admin | `/admin?tab=data` | none | `src/components/admin/tabs/DataTab.tsx` | Export / import / scan tools (they act only on click) |
| `admin-activity` | admin | `/admin?tab=activity` | none | `src/components/admin/tabs/ActivityTab.tsx` | Three audit rows by two people |
| `admin-ai-actions` | admin | `/admin?tab=ai-actions` | none | `src/components/admin/tabs/AiActionsTab.tsx` | One applied, one undone action |
| `admin-automation` | admin | `/admin?tab=automation` | none | `src/components/admin/tabs/AutomationTab.tsx` | Every tool, folded; their own reads mostly answer empty (see the console) |
| `admin-reception` | admin | `/admin?tab=reception` | none | `src/components/admin/tabs/ReceptionTab.tsx` | One announcement, two feedback notes waiting, settings |
| `admin-requests` | admin | `/admin/enrollment-requests` | none | `src/components/admin/EnrollmentRequestsManager.tsx` (page frame as in `src/App.tsx`) | Two pending requests; empty = nothing listed |
| `admin-voices` | admin | `/admin?tab=voices` | none | `src/components/admin/tabs/VoicesTab.tsx` | Three consent records, accuracy of one model |
| `admin-level-defence` | admin | `/admin?tab=level-defense` | none | `src/components/admin/tabs/LevelDefenseTab.tsx` | Seven children: one level set, one open to defend, one taking the test |
| `teacher-assignments` | teacher | `/teacher/assignments` | `&tab=grade\|create\|calendar` (default create), `&waiting=N` (default 4, max 5; 0 = none) | `src/pages/TeacherAssignments.tsx` | Grade: work waiting, the oldest (3 weeks) first, one with a photo, one with extra instructions; two graded |
| `teacher-class` | teacher | `/teacher/classes/cls-t1` | `&tab=calendar\|roster\|leaderboard\|materials\|settings` (pressed after load: the page keeps its tab out of the URL) | `src/pages/TeacherClassDetail.tsx` | Movers Sparks console, a lesson in progress now |
| `teacher-lesson-report` | teacher (admin with `viewer=admin`) | `/teacher/lesson-report/ses-lr-1` | `&view=report\|recording\|noticed\|who\|processing` (`who` = the page's `speakers`), `&viewer=own\|admin\|other`, `&audio=present\|deleted`, `&draft=building` | `src/pages/TeacherLessonReportReview.tsx` | The LI-WORKSPACE monitor body (`preview/visual-ux/lessonMonitorSample.ts`) for the lesson's own teacher; admin and another teacher read no report row (the panels say so); a ready draft in the editor |
| `teacher-class-reports` | teacher | `/teacher/class-reports` | none | `src/pages/TeacherClassReports.tsx` | The last two weeks' lessons; the lesson above with a report |
| `teacher-resources` | teacher | `/teacher/resources` | none | `src/pages/TeacherResources.tsx` | A shared PDF and a private link |
| `teacher-journal` | teacher | `/teacher/journal` | none | `src/pages/TeacherJournal.tsx` | Two notes |
| `teacher-exam-reports` | teacher | `/teacher/exam-reports` | none | `src/pages/TeacherExamReports.tsx` | One report for the long-named child |
| `teacher-language-support` | teacher | `/teacher/language-support` | none | `src/pages/TeacherLanguageSupport.tsx` | One set, on for Flyers Comets |
| `teacher-vocab-audit` | teacher | `/teacher/vocabulary-audit` | none | `src/pages/TeacherVocabularyAudit.tsx` | Two activity rows, one word |
| `teacher-leaderboards` | teacher | `/teacher/leaderboards` | none | `src/pages/TeacherLeaderboards.tsx` | Boards of the three classes, one lesson running now |
| `student-achievements` | student | `/student/dashboard?tab=achievements` | `&points=ok\|null\|failed\|paused`, `&born=` | `src/pages/StudentDashboard.tsx` | Medallions and the profile card |
| `student-schedule` | student | `/student/dashboard?tab=schedule` | `&born=` | `src/pages/StudentDashboard.tsx` | A month of Mon/Wed lessons, one Absent, a past homework never handed in |
| `student-inactive` | student | `/student/dashboard` | `&born=` (teen and junior) | `src/pages/StudentDashboard.tsx` | InactiveStudentLanding with the class catalogue |
| `student-demo` | student | `/student/dashboard` | `&born=` | `src/pages/StudentDashboard.tsx` | DemoDashboard with the class catalogue |
| `voice-daily` (voice session, 1 Dec) | teacher | `/teacher/voice-roll-call/<lesson>?mode=daily` | `&band=picture\|junior\|teen` (the class's course: Look 1, Oxford Discover 3 by default, IELTS Y1), `&rec=off` (the recorder is not running: Start disabled, the warning), `&run=reading` (presses the first "Start reading"), `&mode=full` (the full roll call, the page's own parameter) | `src/pages/VoiceRollCall.tsx` | The lesson in progress now: 7 children with voiceprint consent and one without; Present, Late, Absent and one not marked; Lark mics 1-4 and none; prints none / some / usable / ready / renew; readings that learn by themselves, wait (1 of 2 confirmed) or are paused; 3 done today |
| `voice-now` (voice session, 1 Dec) | teacher | `/teacher/dashboard` | `&overlap=0` (one lesson only) | `src/pages/TeacherDashboard.tsx` (`teacher/day/LessonActions.tsx`) | The NOW card's "Daily voice reading · 3 of 7 done"; a second lesson at the same time shows the timeline's "Voice reading 1/5" |
| `voice-report` (voice session, 1 Dec) | teacher | `/teacher/lesson-report/ses-lr-1?view=speakers` | none | `src/pages/TeacherLessonReportReview.tsx` (`lessonMonitor/VoiceGroups.tsx`) | Five daily readings and one full roll call; groups learned by themselves, waiting for the first readings, sounding like another child, with no other print, a spot check, and the roll call to confirm |
| `voice-shell` (voice session, 1 Dec) | teacher | `/teacher/dashboard`, account menu open | `&menu=closed\|end` (closed: the header alone; end: scrolled to Sign out on a short phone), `&print=none\|ready\|outdated` (the voiceprint on this device; none = no pill; a made-up profile is written to this origin's IndexedDB) | `src/components/theme/UserMenu.tsx`, `Layout.tsx` (`VoiceStatusPill`) | The account menu's Voice points section and the header's voice pill |
| `c6-home-links`, `c6-class-materials`, `c6-class-next-failed`, `c6-class-between`, `c6-journal-class-note` (C6 TCH) | teacher | `/teacher/dashboard`, `/teacher/classes/<id>`, `/teacher/journal` | none (`c1-teacher-payroll` holds the quiet "Figure unavailable") | `teacher/day/NowNext.tsx`, `ClassLessonsBlock.tsx`, the class page's Materials, Live engagement, `TeacherJournalViewEnhanced.tsx` | R9-TEACHER: the NOW card's links in two columns (no orphan), Materials words, Next lessons with a failed save, between lessons, the Journal's note inside its tab. List: `status/C6-TCH.md` |
| `c6fam-home`, `c6fam-tuition`, `c6fam-homework` (C6 FAM) | family | `/family/dashboard`, `/tuition`, `/student/assignments` | `&current=none` with `&left=owing\|nobills\|nobody\|fail\|pending` (and `&known=1` on Tuition), `&left=owing`, `&link=left&nobill=1`, `&roster=fail`; any with `&theme=dark` | `FamilyDashboard.tsx`, `Tuition.tsx`, `AllLeftStates.tsx`, `childSelection.ts` | R9-FAMILY: an all-left family's home and Tuition from the TOP of the page (no `&at=`), the owing line in place, a left child's month with no bill, the switcher failing. List: `status/C6-FAM.md` |
| (flags on the student screens, C6 STU) | student | as the screen | `&camera=blocked\|fail\|ask`, `&record=no`, `&readback=fail`, `&thanks=fail`, `&drive=join` | `student/*`, `video-homework/VideoRecorder.tsx`, `hooks/useAgeBand.tsx` | R9-STUDENT: the camera's ask / blocked / failed states, no recorder, a failed read-back, a refused thank-you, the catalogue's join dialog. W1: every young or early sheet, dialog, menu and toast now carries the band's scale; re-shoot them all. List: `status/C6-STU.md` |
| `c6li-report-refused-approve`, `c6li-record-jump`, `c6li-processing-{saved,waiting,stopped,off,deleted}-privacy`, `c6li-processing-retry`, `c6li-phone-bar`, `c6li-phone-bar-problems`, `c6li-phone-bar-refused`, `c6li-go-to-approve`, `c6li-report-rebuilt` (C6 LI) | teacher | `/teacher/lesson-report/<id>` | `&lift=<id\|@attr\|h:heading\|scroll\|none>`, `&place=<0..1>` (any screen); the page never scrolls itself, `<html data-preview-ready>` marks the frame | `TeacherLessonReportReview.tsx`, `lessonReports/ReportReadiness.tsx`, `lessonWorkspace/*` | R9-LI-AUTH: states at first paint, the phone approval bar pinned mid-draft (shoot at 390 AND 768), Go to Approve, a draft rebuilt since approval, a stopped recording. List: `status/C6-LI.md` |
| `c6adm-schedule-week-2`, `c6adm-schedule-week-3`, `c6adm-schedule-day`, `c6adm-home-today`, `c6adm-student-weekly`, `c6adm-student-ended`, `c6adm-student-tabs`, `c6adm-class-tabs` (C6 ADM) | admin | `/schedule`, `/admin`, `/students/<id>`, `/admin/classes/<id>` | `&scroll=0` (no self-scroll: take a full-page shot and crop) | `calendar/lib/gridLayout.ts` (`openingPlan`), `TimeGridView.tsx`, `profileKit.tsx`, `classSlotsLine.ts` | R9-ADMIN: the week grid's opening with evening lessons at 1024 x 768 / 1280 x 800 / 1440 x 900, names in 1024 boxes, the admin home's Today, a profile's weekly lessons and Ended table, tab strips with an edge shade. List: `status/C6-ADM.md` |
| finance pending states (C6 FIN) | admin | the family payment dialogs | `&pending=recorded\|notrecorded\|unknown\|aged\|legacy\|other`, `&ago=<minutes>`, `&leftrun=mine\|other`, `&batchrun=going`, `&keep=1`, `&big=1` | `SmartFamilyPaymentModal.tsx`, `BatchFamilyPaymentModal.tsx`, `PendingFamilyPayments.tsx`, `familyPaymentGuard.ts` | R9-FINANCE: the safety panel in view at first paint (focus on its heading), another admin's payment, a cut-short Batch run, a wait (429) in amber. 18 URLs, each at 390 and 1280: `status/C6-FIN.md` |
| `c1-smart-link`, `teacher-smart` (Smart upload session, 2 Dec) | teacher | `/teacher/smart-upload` | none | `TeacherSmartUpload.tsx`, `smart-upload/ChildTiles.tsx`, `lib/smartUpload/rules.ts` | Child tiles with a camera each (present children first), the class picked by itself with its reason, a simulated photo whose page names another child ("Keep X / It is Y"), cards drafting their note when first in view. No `generate-work-feedback` fixture yet, so a draft shows its plain error line |

## Parameters added to the original screens

| Screen id | Parameters | What they show |
|---|---|---|
| `student-home` | `&hw=overdue\|today\|none\|failed\|paused` (and the older `late\|one\|empty\|grade1\|grade3`), `&points=ok\|null\|failed\|paused`, `&lesson=today` | overdue: the next thing is past due; today: one due today; none: no homework at all (no Homework hero); failed: the read fails; paused: never answered (offline). points null: answered with no row. lesson=today: a lesson later today (Class champion with its time) |
| `student-home`, `student-homework` (C1 STU-HW) | `&persist=1` | The fake keeps its writes in this tab's sessionStorage (`hec-preview-writes:v1:student-homework-journey`, one store for both screens: they share one fixture) and reads them back on the next load, so a hand-in survives F5. With it, the in-app links keep the preview's parameters (`born`, `hw`, `theme`, `upload`, ...) and `screen` follows the page (`/student/assignments` = `student-homework`), so F5 on `/student/assignments?homework=<id>` reloads that page. Without it nothing changes. A new tab starts from the fixture |
| `student-home`, `student-homework` (C1 STU-HW) | `&upload=fail-once\|fail`, `&save=fail-once\|fail` | upload: the file store's upload THROWS (as the real one does), once per page load or always; `window.__previewUploads` lists every path that did upload (a Retry after a failed SAVE adds none). save: a `homework_submissions` write answers with an error, once or always (the photo is already up) |
| `student-home`, `student-homework` (C1 STU-HW) | `&hw=late2\|grade-new`, `&level=up` | late2: a second piece of work past its date, 6 days ("Animal fact file"): the hero is that OLDER one. grade-new: one homework marked two hours ago that this device has not celebrated (cleared once per fresh tab): the homework page plays the grade moment; F5 in the same tab must NOT replay it. level=up: the device last saw level 3 (the made-up points are level 4), once per fresh tab: the home plays the level moment; F5 must not replay it |
| `student-homework` | `&homework=<id>` (the app's own parameter, not a preview one) | That homework open in its dialog, e.g. `hw-late`, `hw-soon`, `hw-done` (handed in: the saved result), `hw-video`; an id the list does not hold shows the "link doesn't match" line |
| `teacher` | `&lessons=mix` | Today on the Hanoi clock: Held, Canceled, finished and still Scheduled with no marks, in progress, starting within the hour |
| `teacher-drawer`, `teacher-attendance`, `teacher-attendance-page` | `&saved=0\|1` | The finished lesson's register with every child marked: 0 = not saved by a person (`marked_by` null), 1 = saved by this teacher |

## Original screens

`student-home`, `student-homework`, `student-srs`, `student-defend`, `student-lessons`, `student-lesson`,
`student-reports`, `student-mywork`, `student-gallery`, `student-videos`, `student-record`, `student-resources`,
`student-reader`, `family`, `teacher`, `teacher-grid`, `teacher-attendance`, `teacher-drawer`, `teacher-grading`,
`teacher-video`, `teacher-smart`, `teacher-payroll`, `admin-overview`, `admin-tuition`, `admin-payroll`,
`admin-dialogs`, `aurelia-kit`, `aurelia-motion`, `aurelia-lesson`, `teacher-attendance-page` (their parameters
are listed at the top of `preview/visual-ux/main.tsx` and `fixtures.ts`).

## How to take a screenshot

Start the preview (`node ./node_modules/vite/bin/vite.js --config preview/visual-ux/vite.config.ts`), then use
headless Chrome against it:

```
chrome --headless=new --disable-gpu --hide-scrollbars --window-size=1280,900 \
  --virtual-time-budget=4000 --screenshot=admin-reports-checks.png \
  "http://localhost:8091/?screen=admin-reports&view=checks"
```

At phone width (headless Chrome cannot narrow its window below about 500 px), frame the same query:

```
chrome --headless=new --disable-gpu --hide-scrollbars --window-size=375,812 \
  --virtual-time-budget=4000 --screenshot=family-tuition-375.png \
  "http://localhost:8091/phone.html?w=375&h=812&q=screen%3Dfamily-tuition%26bill%3Doverdue"
```

`q` is the preview's query, URL-encoded (`screen=family-tuition&bill=overdue` becomes
`screen%3Dfamily-tuition%26bill%3Doverdue`). Read `window.__errs` (or the console) after each load: every
`[preview:<screen>]` line names a fixture to extend or a name the project does not have. `&state=loading`
never settles, so give it a fixed `--virtual-time-budget`.
