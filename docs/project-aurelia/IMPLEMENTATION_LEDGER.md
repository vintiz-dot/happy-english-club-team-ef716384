In progress

## Continuation round C1 (Claude, from 30 Nov 2026): review entries for Codex

Lead: Claude (Opus 5.5) in worktree `.claude/worktrees/aurelia-cont`, branch `aurelia/cont`, pushed to `main` per checkpoint. Builders: background agents in their own worktrees (Opus for C1 STU-HW, FIN, ADM-PROFILES, ADM-CLASSES, LI, FAM, TCH-DAY, TCH-PAGES, AUTH-HOME, FIN-PAY-REP; Sonnet for STU-PAGES, OPS, ADM-SYS). No Fable supervisor was used: the lead session supervises and integrates. Builders edit and commit only; the lead merges, reads every changed line near a write, a money figure, an auth call or a route, and runs the checks. Each builder's status file is `status/C1-<UNIT>.md`.

Evidence labels used below: **deployed** (read from the immutable Cloudflare URL), **isolated authenticated (database)** (real migrations in pglite, fictional users, RLS on), **fixture-only** (the preview harness: real pages over a fake client with made-up data), **source-only** (read in the code).

### Aurelia review ready: C1 checkpoint 1, the student homework journey (plus student pages, admin profiles, lead navigation fixes)

- **Base SHA** `0cce513d` (live before this round). **Implementation SHA** `eb378077` (merge of `origin/main` 19659c4d into `aurelia/cont`; the units are the merges `e9c01400` STU-PAGES, `6f24dcc2` ADM-PROFILES, `28b08000` STU-HW, and lead commits `dff36325`, `7fe50e90`, `1addef3b`, `7f656df3`, `097b8e37`, `b3ea044a`; `git log --first-parent 0cce513d..eb378077`). **Immutable deployment** https://19a57cd4.happy-class-mate.pages.dev (Cloudflare Production, source `eb37807`). Baseline for comparison: https://c368b5c7.happy-class-mate.pages.dev (`0cce513`).
- **Portals:** student (home in four bands, homework, lesson page, analytics, record, videos, vocabulary deck, inactive landing), administrator (student / teacher / family profiles and their directories), shell (breadcrumbs, menu lighting, command palette).
- **Changed paths:** `src/components/student/{HomeworkSubmission,HomeworkDetailDialog,GradeCelebration,InactiveStudentLanding,SrsReviewDeck,StudentAnalyticsModal,StudentClassLeaderboard,StudentOverviewTab}.tsx`, `src/components/student/home/{NextThing,HomeSections,LevelGate}.tsx`, `src/components/student/homework/HomeworkView.tsx`, `src/components/student/analytics/*`, `src/components/video-homework/VideoProgressCard.tsx`, `src/pages/{StudentAssignments,StudentDashboard,StudentLessonDetail,StudentRecord,StudentDetail,TeacherProfile,FamilyDetail,Students}.tsx`, `src/components/admin/{profile/*,people/useDirectoryParams.ts,FamiliesList,FamilyMembersManager,StudentsList,StudentsPageFilters,TeachersList}.tsx`, `src/lib/{homeworkDraft,momentGate,studentHomework,breadcrumbs,navSections}.ts`, `src/hooks/useLoginChallenge.ts`, `src/lib/copy/{student,studentPages,studentWalls,studentLessons}.ts`, `src/components/AdminTopBar.tsx`, `preview/visual-ux/{fakeSupabase,fakeFiles,fixtures}.ts`, `preview/visual-ux/screens/{c1stupages,c1profiles,index}.ts`, `scripts/pgtest/{student-homework-journey (new),student-homework,family-learning-navigation,breadcrumbs,run}.mjs`.
- **What a person meets (student, from Home):**
  1. Sign in as a student (fixture: `?screen=student-home&born=2009&persist=1`, child "Nguyễn Hoàng Phương Quỳnh Trâm Anh", teen band). Home shows "The next thing": the earliest late homework ("Unit 5 reading log", class "Starters Stars (Mon/Wed)", "Due Sat 28 Nov") and one verb, "Open my homework".
  2. Press it. Expected and observed (fixture-only): the address becomes `/student/assignments?homework=hw-late`, the sheet opens on that homework; the PDF is a quiet secondary; the one filled button is pinned at the foot ("Write my answer", then "Send to my teacher"), beside "Back to Home".
  3. Type an answer, press Send. Observed: the hand-in moment, then the sheet stays on "Handed in Mon 30 Nov, 12:09" and "What you handed in: I read pages 42 and 43 aloud to my mum.", with "Change my answer", "Next homework", "Back to Home".
  4. Reload. Observed: the same homework reopens on the same saved result (the preview keeps its writes with `&persist=1`; on the real site the read-back is `get_student_homeworks`, proven against the real rules below).
  5. Failed upload: `?screen=student-homework&born=2009&homework=hw-soon&upload=fail-once`, type, choose a photo, Send. Observed: "The photo did not upload. / Ảnh chưa tải lên được." with both the text and the photo still there; Try again: handed in, one upload recorded (`window.__previewUploads` length 1). A failed SAVE after a good upload reuses the uploaded file (`&save=fail-once`, documented in `status/C1-STU-HW.md` B3).
  6. Earned moment: `?screen=student-homework&hw=grade-new` in a fresh tab: "Your teacher marked your homework. Grade: A" appears once; reload: no moment (it is marked seen as it is shown, `celebration_seen_<id>`); nothing is awarded from the browser.
  7. Return path: "Back to Home" in the sheet; closing the sheet removes `?homework=` (Back when this page added it).
- **What a person meets (admin, from Home > Students):** `?screen=c1-students-filtered` (search "Thảo", sort Z-A) -> "Nguyễn Hoàng Phương Thảo Nguyên" -> one header (full name, "Active · In 1 class now", one filled "Edit details") and "Needs a decision (2)" built only from rows the page read -> "Back to students (filtered)" returns to the same search. Teacher and family the same (`?screen=c1-teacher-new`, `c1-family-three`); full list of steps in `status/C1-ADM-PROFILES.md`.
- **Screenshots** (same fixture, same width, reduced motion forced; made-up data): before `screenshots/c1/before/` (base `0cce513d`), after `screenshots/c1/after/`: `stu-home-teen-390`, `stu-home-early-390`, `stu-homework-dialog-390` (before: "Download PDF" was the dark primary and Send below the fold; after: one pinned primary), `stu-homework-saved-390`, `stu-home-teen-1280`, `adm-student-profile-390/1280`. Normal-motion clips: not captured (open gap, B2).
- **Commands and results** (lead, on `aurelia/cont`):

| Command | Commit | Result |
|---|---|---|
| `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | `097b8e37` | exit 0 (6 min 47 s) |
| `ONLY="student homework journey,homework for present" node scripts/pgtest/run.mjs` | `097b8e37` | 29 + 28 passed, 0 failed (isolated authenticated, database: a fictional child hands in the form's exact row and reads it back through `get_student_homeworks`; another child can neither read it nor hand in homework not theirs) |
| `node scripts/pgtest/{student-homework,family-learning-navigation,breadcrumbs,nav-sections,navigation-reachability}.test.mjs` | `097b8e37` | 31, PASS, 27, 25, 113 passed; 0 failed |
| `node scripts/design-tokens-check.mjs` | `097b8e37` | PASS, 80 pairs x 2 themes |
| `node scripts/design-rollout-inventory.mjs` vs the base | `097b8e37` vs `0cce513d` | no file rose; totals palette 726 -> 726, hex 139 -> 139, `cut` 55 -> 54, files in scope 143 -> 142 |
| `node node_modules/eslint/bin/eslint.js` on the 44 changed `src` files | `b3ea044a` | 0 new non-`any` errors after two fixes (`b3ea044a`); 145 `no-explicit-any` errors and 4 `react-refresh` warnings remain, not compared line by line with the base (the repo has no lint baseline) |
| `node node_modules/vite/bin/vite.js build` | `097b8e37` | built in 6 min 33 s, no errors |
| Deployed bundle check | `eb378077` | `assets/StudentAssignments-DxNK1V9i.js` contains `hecHomeworkOpened`; `HomeworkSubmission-C9gZLP97.js` contains `hec-hw-draft:v1` |

- **Rules changed on purpose (brief §4):** the home's first task is now the OLDEST late homework within the existing 30-day window (was the most recently missed); `student-homework.test.mjs` locks the new rule. `?homework=<id>` now stays in the address while the sheet is open (was removed on open); `family-learning-navigation.test.mjs` locks it.
- **Writes:** the `homework_submissions` upsert and the `early_submission_rewards` insert have the same columns and arguments as before (lead read both; the new suite reads the upsert's columns out of the form and fails if they change). Reads per hand-in: 3-4 -> 2.

| Defect | Severity | Impact | Steps | Expected | Evidence | Owner | Retest |
|---|---|---|---|---|---|---|---|
| Signed-in run on the deploy not done | gate | the link, read and save together on the real backend are unproven in a browser | needs a fictional student login | journey 1-7 on `19a57cd4` | no test account exists | owner (create a test student, or say the lead may) | open |
| "Install" sits over the phone header | Minor | covers part of the header at 390 px | `stu-home-teen-390` after | no overlap | screenshot | lead (shell, `Layout`/`PWAInstallButton`) | open |
| The PDF button takes the first focus ring when the sheet opens | Minor | looks selected | `stu-homework-dialog-390` after | focus on the sheet's title or the answer | screenshot | C1 STU-HW follow-up | open |
| A photo uploaded before a failed save stays in storage if the child gives up | Minor | an unused file | `&save=fail` then close | nothing left behind | source-only | backend (a cleanup job) | open |
| The young band's WeekPath week still starts by the device's day | Minor | on a Sunday the path and the strip disagree | source | Hanoi ISO week | `status/C1-STU-HW.md` | lead | open |

- **Rollback:** Cloudflare Pages "Rollback" to deployment `c368b5c7` (production before this round), or `git revert -m 1 28b08000 6f24dcc2 e9c01400` plus the lead commits; no migration and no edge function changed in this checkpoint.

The inventories proposed packages portal by portal; several files appeared in two proposals. This table is the resolved ownership: one writer per file. States: Merged; awaiting independent review, Merged; awaiting independent review, Merged; awaiting independent review, Awaiting integration, Awaiting independent review, Needs refinement, Passed, Externally blocked.

## Foundations

| Id | Thread | Model | Branch | State | Evidence |
|---|---|---|---|---|---|
| T02 | Design system | Opus | `aurelia/design-system` | Awaiting independent review | merged ac073925; token check PASS (80 pairs x 2 themes); app type-check clean; kit showcase rendered and judged by the lead (`?screen=aurelia-kit`) |
| T03 | Motion | Opus | `aurelia/motion` | Awaiting independent review | merged 07040161; type-check clean; showcase rendered (`?screen=aurelia-motion`); `scripts/aureliaMotion.test.ts` not yet run |
| T11 | Navigation and reachability (the shell's only writer) | Opus | `aurelia/navigation` | Merged; awaiting independent review | - |

## Ownership rules that settle the overlaps

- **Shell (T11 only):** `App.tsx`, `Layout.tsx`, `navSections.ts`, `breadcrumbs.ts`, `CommandPalette.tsx`, `NotificationBell.tsx`, `StartupGuard.tsx`, `SectionTabs.tsx`, `StudentNavBar.tsx`, `AdminTopBar.tsx`, `theme/UserMenu.tsx`, `pages/Index.tsx`, `pages/Dashboard.tsx`, `navIcons.ts`, new `components/family/FamilyNav.tsx`.
- `admin/class/AttendanceDrawer.tsx` belongs to TCH-DAILY (the register is the teacher's daily tool; admin uses the same file).
- `AdminAlerts.tsx` belongs to ADM-HOME. The money checks (`TuitionBillCheck`, `PendingChangeBills`, `ClosedMonthChanges`, `SiblingSwaps`, `PaymentDetailsTable`, `reports/*`, `ReportsTab`) belong to FIN-REPORTS.
- `pages/Tuition.tsx` and `components/family/tuition/*` belong to FIN-TUITION (admin and family read the same page).
- Class economy (`StudentWallet`, `DepositModal`, `WithdrawModal`, `StudentLedger`, `shared/EconomyActions`, `teacher/ClassEconomySettings`), `ReceptionFeedback`, `EnrollmentRequestsManager`, `DemoAccessManager`, Stars Sync, `AutomationTab`, `AttendanceRepairTool` belong to OPS.
- `ClaimAccess.tsx` belongs to AUTH. `PastAttendanceEditor.tsx` belongs to ADM-CLASSES.
- Dead-file removal that touches money (`FamilyPaymentModal`, `FamilyPaymentEditModal`, `StudentTuitionOverview`, `PayrollManager`, `pages/Finance.tsx`) is done by the lead after the suites that mention them are updated.
- Excluded from every package: display boards, reception TV app, recorder capture screens (token swaps at most, by the recorder's own session), lesson decks and flipbooks (another session edits them daily).

## Portal packages

States as of 30 Nov 2026, after the second corrective wave. Scores are the independent reviewers' (bars: homes and flagship 95, others 90, sign-in 92); `QUALITY_SCORECARD.md` has every interface.

| Id | Scope (inventory section) | Model | State | Independent review |
|---|---|---|---|---|
| ADM-HOME | Admin home: overview, alerts, agenda, points, activity, AI actions (A2 P2) | Opus | merged, rounds 1-4 | R1 63, R2 75, R3 81; round 4 not yet re-reviewed |
| TCH-DAILY | Teacher home, attendance, register, class list hook (A4 P1) | Opus | merged, rounds 1-3; round 4 running | R1 67/64/62, R2 79/70/77, R3 83/70/80 (home / attendance page / register) |
| FAM-HOME | Family home, child portrait, parent videos (A5 F1 less the shell, plus ParentVideos) | Opus | merged, rounds 1-4 | R1 57/59, R2 77/74, R3 80/78 (home / portrait); round 4 not yet re-reviewed |
| STU-HOME | Student home in four bands, onboarding, achievements (A5 S2 plus S1 less the nav bar) | Opus | merged, rounds 1-4 | R1 70/67/74, R2 76/76/77, R3 76/77/81 (teen-junior / young-early / journey); round 4 not yet re-reviewed |
| FIN-PAY | Payments, ledgers, expenditures, discounts, documents (A3 P2) | Opus | merged, rounds 1-2 | R1 70; round 2 not yet re-reviewed |
| FIN-TUITION | Finance overview, tuition lists, the Tuition page for admin and family (A3 P1 + F2 tuition) | Opus | merged, rounds 1-2 | R1 80 (family statement), 68 (lists); round 2 not yet re-reviewed |
| FIN-PAYROLL | Payroll screens (A3 P4) | Opus | merged, rounds 1-2 | R1 77 / 77; round 2 not yet re-reviewed |
| FIN-REPORTS | Reports and Checks (A3 P3 less AdminAlerts) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 73 (checks), 76 (reports); round 2 not yet re-reviewed |
| ADM-PEOPLE | Students, teachers, families lists and create flows (A2 P3 less OPS files) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 64; round 2 not yet re-reviewed |
| ADM-PROFILES | Student, teacher, family profiles (A2 P4) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 62; round 2 not yet re-reviewed |
| ADM-CLASSES | Class detail, schedule, session dialogs (A2 P5 less AttendanceDrawer) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 61 (class), 62 (schedule); round 2 not yet re-reviewed |
| ADM-TEACHING | Assignments overview, journal, exam reports, level defence, student work (A2 P6 less the money checks) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 55; round 2 not yet re-reviewed |
| ADM-SYSTEM | Data, account, users, XP settings, announcements, approvals (A2 P7 less OPS files) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 75; round 2 not yet re-reviewed |
| OPS | Reception, admissions, access cards, Stars Sync, automation, class economy (A3 P5 less ClaimAccess) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 70 / 70; round 2 not yet re-reviewed |
| FAM-SHELL | Child picker, announcements, assistant labelling (A5 F3 less NotificationBell) | Sonnet, r2 Opus | merged, rounds 1-2 | R1 70; round 2 not yet re-reviewed |
| AUTH | Sign-in, reset, claim, loaders, offline, error screens (A5 A1 less the shell) | Opus | merged, rounds 1-2 | R1 72 / 63 / 77; round 2 not yet re-reviewed |
| TCH-GRADING | Assignments, grading, video review (A4 P2) | Opus | merged, round 1; round 2 running (TCH-PAGES-R2) | R1 69 |
| TCH-CLASSROOM | Class page, live grid, classroom tools, points dialogs (A4 P4 less economy) | Sonnet | merged, round 1; round 2 running (TCH-PAGES-R2) | R1 67 |
| TCH-MATERIALS | Smart Upload, student works, resources, language support, vocabulary audit, journal, exam reports (A4 P5) | Sonnet | merged, round 1; round 2 running (TCH-PAGES-R2) | R1 68 |
| STU-DOING | Homework, hand-in, record, defend, vocabulary (A5 S3) | Sonnet | merged, round 1; round 2 running (STU-PAGES-R2) | R1 71 (homework), 69 (defend, record, vocabulary) |
| STU-LOOKING | Lessons, reports, work, gallery, videos, journal, resources, reader, analytics (A5 S4 less economy) | Sonnet | merged, round 1; round 2 running (STU-PAGES-R2) | R1 69 (lessons), 58 (work, gallery and the rest), 73 (not in a class) |
| LI-WORKSPACE | Lesson workspace data and recording panels, new files only (A6 P1 + P2) | Opus | merged, round 1; round 2 running (LI-R2) | R1 67 |
| LI-INTEGRATION | Mount the workspace in the one lesson report page, retire the pilot reader to a redirect (A6 P3) | Opus | merged, round 1; round 2 running (LI-R2) | R1 62 (reports list) |
| VOICE | Voice Intelligence admin: curve, ground truth, privacy panel (A6 P4) | Opus | merged, round 1; round 2 running (LI-R2) | R1 77 |
| NAV-R2 | Shell round 2: admin sidebar regrouping, one name per page, offline never unmounts the app, review findings | Opus | merged | admin 83, family 77, student 80, teacher 80 (navigation sections of the R3 home reviews) |
| QA-HARNESS | Preview screens and fixtures for every rebuilt page and state; the fake fails loudly on unknown names | Opus | merged; extended by the lead as reviews ask | not scored (a tool) |
| QA-ENGINEERING-1 | Independent engineering review of the whole change against the base | Opus | done: 0 blockers, 2 majors, both acted on | `reviews/QA-ENGINEERING-1.md` |
| CLEANUP | Dead files and the consolidation register's approved merges | lead | not started | - |

## Integration log

| When | What | Checks |
|---|---|---|
| 29 Nov | merged `aurelia/motion`, `aurelia/design-system`; registered the two showcases in the preview | token check PASS; `tsc -p tsconfig.app.json` clean (12 min on a busy machine) |
| 29 Nov | merged `aurelia/navigation`; nav tests updated; reachability test registered | nav suites pass; `tsc` clean |
| 29 Nov | merged Wave C1: `fam-home`, `adm-home` (one conflict in AdminAlerts.tsx resolved: new layout, navigation thread's link), `tch-daily`, `stu-home`, `li-workspace`, `fin-pay` (the lead read every changed line around a write: same handlers and arguments) | one type error fixed (TeacherAttendance setter); `lesson-workspace.test.mjs` 136 passed; full type-check and suites of the batch: see TEST_MATRIX.md |
| 29 Nov | baseline before any change: `node scripts/pgtest/run.mjs` | 31,956 assertions across 129 suites, 0 failed |
| 29 Nov | merged C2 and part of C3: `adm-people`, `adm-profiles`, `adm-classes`, `stu-doing`, `tch-grading` (lead restored the old meaning of "not graded" in the new query), `fin-tuition`, `fin-payroll` (lead read the changed lines around every server call and calculation in both: moved, not altered), `adm-system`, `auth` | type-check clean through `tch-grading`; `signup-form.test.mjs` updated to the new picker and passing (4/4); full regression run on the combined code: see TEST_MATRIX.md |
| 29 Nov | reviews R1 (independent, Opus): admin home 63, admin navigation 64, teacher home 67, attendance page 64, register 62, family home 57, child portrait 59, family navigation 75, student home teen/junior 70, young/early 67, journey and ring 74, student navigation 73. None passes. Files in `reviews/` | corrective round 2 launched for the four homes; navigation findings batched for one navigation correction |
| 29-30 Nov | merged `stu-looking` (copy file conflict: both sides kept), `li-integration`, round 2 of the four homes (`adm-home-r2`, `fam-home-r2`, `tch-daily-r2`, `stu-home-r2`), `ops`, `tch-classroom`, `fin-reports` (lead read the changed money lines), `adm-teaching`; lead fixes: ConfirmDestructiveDialog stays open and says so when the action fails; a challenge's wording matched to its rule; the pinned RPC list lost one name whose only caller was a deleted dead component; preview family fixtures in the real table shape | type-check clean through `stu-home-r2` (e90cdd0f); `lesson-workspace` 147 passed, `navigation-reachability` 101, `signup-form` 4, `money-write-paths` 20; the long regression run reported one type-check failure with no text while files were mid-merge: to be rerun on a quiet tree |
| 30 Nov | full regression and unit suites on the combined code at `8714200e` (every first-round package merged) | 32,253 assertions across 131 suites, 0 failed; bun 286/286 |
| 30 Nov | merged third rounds of the four homes, `adm-home-r4`, `fin-payroll-reports-r2`; reviews R3 of admin, family and student homes filed | `tsc` clean at `51a79a6c`; navigation suites pass |
| 30 Nov | merged the second corrective wave: `auth-r2`, `adm-teaching-r2`, `fin-tuition-pay-r2` (lead read the changed read, write and figure lines: display only; `tuitionStatus` unpaid is a warning tone), `adm-sys-ops-r2`, `fam-home-r4`, `stu-home-r4`, `adm-people-classes-r2`. No conflicts | one type error fixed by the lead (DataTab narrowing); `tsc` clean at `849cd873`; navigation, sign-up and reachability suites pass; full regression run 4 started |
| 30 Nov | reviews filed: R3 teacher daily (83 / 70 / 80, navigation 80), R1 Lesson Intelligence (67 / 62 / 77), R1 teacher pages (69 / 67 / 68), R1 student pages (71 / 69 / 69 / 58 / 73), QA-ENGINEERING-1 (0 blockers, 2 majors). None passes | corrective rounds launched: LI-R2, STU-PAGES-R2, TCH-PAGES-R2, TCH-DAILY-R4 |
| 30 Nov | lead fixes: register sheet wide enough for one-line rows; teacher menu stays lit on an address with a query; calendar names wrap and a phone's week opens at today; assignment analytics fails on a failed read; check-in toast no longer promises a point; classes readers get their own cache keys; class page counts enrolled children by date; a password quoted in a review file redacted; preview fixtures for the claim page's failures and the attendance page's day | covered by the `tsc` and regression runs above |
| 30 Nov | lead approvals of changes the engineering review asked to be recorded: the early-bonus reversal stops at the first failed step (same two writes, same arguments; before, a failed mark was ignored and the minus 5 was still written); `ConfirmDestructiveDialog` stays open on failure; ADM-HOME r4's edit of `navSections.ts` and STU-HOME r3's edit of `fx/JourneyPath.tsx` (small, compatible, outside their packages) | read by the lead |
| 30 Nov | documents: `QUALITY_SCORECARD.md`, `TEST_MATRIX.md`, `KNOWN_ISSUES.md`, `SECURITY_REVIEW.md`, `FEATURE_REGISTRY.json` (generated by `registry/build-feature-registry.mjs`: 273 features, 217 touched by a merged package, 223 of 224 pages offered from a menu, a named control, another page that serves them, or public) | - |
