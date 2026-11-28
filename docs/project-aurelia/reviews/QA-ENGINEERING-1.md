# QA-ENGINEERING-1: independent engineering review of the whole Aurelia branch

- Base: `a553c4d7`. Head: `ba64bcf6` (branch `aurelia/adm-people-classes-r2`, 560 commits in `a553c4d7..HEAD`).
- Read-only. I ran only git read commands and Grep/Read. I did NOT run tsc, vite, the suites, `scripts/design-rollout-inventory.mjs` or anything that touches a database or the network. Scratch extracts are in my session scratchpad (`qaeng-*`), not in the repo.
- Rule books read: `AGENTS.md` (whole), `DESIGN_CONTRACT.md` s.3-6, `IMPLEMENTATION_LEDGER.md`.

Summary: no Blocker. Two Majors (one a secret now sitting in a committed doc, one a known open read regression). The money, payroll, attendance-write and permission paths are mechanically unchanged; every changed write either has identical table/arguments/filters or only gained error checks.

---

## 1. Scope of the change

Command: `git diff --stat a553c4d7 HEAD` and `git diff --name-only a553c4d7 HEAD | awk -F/ '{print $1}' | sort | uniq -c`.

584 files, +55,876 / -23,635. By top-level folder: `src` 458 (111 added, 19 deleted, 328 modified), `docs` 84, `preview` 23, `scripts` 11, `public` 7, `tailwind.config.ts` 1.

Protected paths: `git diff --name-status a553c4d7 HEAD -- supabase drizzle hec-docs hec-files public/reception-tv src/integrations src/content src/components/leaderboard package.json package-lock.json bun.lock AGENTS.md` -> **0 files**. Confirmed untouched.

Outside `src/ preview/ scripts/ docs/` (8 files): `public/fonts/newsreader/*` (6 woff2 + OFL.txt; every `url(/fonts/...)` in `src/index.css` resolves to an existing file) and `tailwind.config.ts` (adds `hec-chart-*` colours, `hec-hero`/`hec-figure` sizes, `duration-hec-press..celebrate`; additive only).

`scripts/` (11):

| File | Change | Judgement |
|---|---|---|
| `aureliaMotion.test.ts`, `pgtest/lesson-workspace.test.mjs`, `pgtest/navigation-reachability.test.mjs` | new suites | additive |
| `pgtest/run.mjs` | registers the two new suites | additive (shared file: lead's edit) |
| `design-tokens-check.mjs` | new check 8 (Aurelia tokens, chart contrast >= 3:1, chart L* gap >= 5) | strengthens |
| `pgtest/voice-admin.test.mjs` | +76 lines of new cases (`gatedRate`, `reliabilityView`, `verificationView`) | additive |
| `pgtest/breadcrumbs.test.mjs` | lesson-report parent `/teacher/lesson-reports` -> `/teacher/class-reports`; `/admin` crumb "Admin" -> "Home"; 8 new cases | keeps the guarantee (the parent is AGENTS' "one Lesson reports entry"); adds coverage |
| `pgtest/nav-sections.test.mjs` | admin count 28 -> 36, six headings -> Home + seven; new cases (<= 8 per heading, sentence case, lighting) | keeps it: the `ADMIN_BEFORE every old route reachable` and "no route twice" assertions are still there |
| `pgtest/signup-form.test.mjs` | role options now read from a radio list literal; staff sentence read from `src/lib/copy/auth.ts` and the `k="role.staffHelp"` use | keeps it: still asserts exactly family+student, no teacher/admin value, metadata unchanged. Slightly weaker in that the regex is tied to the literal shape; if the list is refactored the test reads `[]` and FAILS (safe direction) |
| `pgtest/money-write-paths.test.mjs` | `get_student_weekly_stats` removed from the pinned RPC list | OK: its only caller `WeeklyProgressCard.tsx` had no importer at base (checked) and was deleted; the pin list still fails on any unpinned RPC |
| `familyDashboardBatch.test.ts` | rewritten: fake rows in the real `attendance` shape, held-lesson-only marks, learning profile no longer read, select names only real columns, failure is not 0/0 | strengthens (the old test passed against a column that does not exist) |

Findings: none.

## 2. Writes

Commands: multiset of every write token in `src` at both refs (`git grep -hoE '\.(insert|update|upsert|delete|rpc)\(|functions\.invoke\(|storage\.from|files\.(upload|remove)\('`: 602 at base, 604 at head); then per changed file, every data call plus its next 8 lines whitespace-normalised and compared (125 modified files hold a write; 29 differ, each read by hand); plus counts of wrapper writers (`manageSession` 4->2, `awardPoints` 9->9, `files.upload` 4->4, `record_admin_payment` 2->2, `.channel(` 23->23).

Result:
- Added write calls: **0**. The extra `.delete(` tokens are `Set.delete` / `URLSearchParams.delete` (`fx/DataReveal`, `JourneyPath`, `LivingRing`, `TranscriptPlayer`, `LevelDefenseTab.tsx:221`, `TeacherAttendance.tsx:62`, `Teachers.tsx:37`). The one new rpc is `lesson_speaker_roster` in the new `src/hooks/useLessonWorkspace.ts:178`, a staff-only read already used by three files and pinned as `read` in money-write-paths.
- Removed writes: only in files deleted with **no importer at base** (`git grep "[/']<basename>['\"]" a553c4d7 -- src` = 0 for all 19 deleted files): `teacher/HomeworkGrading.tsx` (2 insert, 2 update, `award_homework_points`), `admin/class/EditSessionModal.tsx` (2 `manageSession`; the live `admin/EditSessionModal.tsx:169` remains), `student/WeeklyProgressCard.tsx` (`get_student_weekly_stats`). The features stay reachable through the live files.
- Changed around a write (same table, keys, filters; only the surrounding control flow or toast text): `AccountInfoManager` upsert, `AttendanceEvidenceCheck` / `ProblemsList` / `LeaderboardResetControl` invokes (month wording only), `ReceptionTab` deletes/update (now behind a confirm), `EconomyActions`, `DepositModal`, `WithdrawModal`, `ClassCatalog`, `HomeworkSubmission`, `EditHomeworkDialog`, `ReceptionFeedback`, `ClaimAccess` (failure reading only), `DataTab`, `PointsCentre`.

Findings:
- **[Minor] Early-bonus reversal now stops on the first failure** - `src/components/teacher/HomeworkGradingList.tsx:316-345` (base 172-197). Base ignored the error of the `early_submission_rewards` update and of the `point_transactions` insert (-5). Head throws if the mark fails (so no -5 is written) and reports a half-done state if the insert fails. Same writes, same arguments, but a change of control flow on a points write path, which contract rule 1 forbids without a sign-off. It is the safer behaviour; the lead should record it as an approved fix.
- **[Minor] `ConfirmDestructiveDialog` now closes only after the handler resolves** - `src/components/ConfirmDestructiveDialog.tsx:60-74`. A rejecting handler keeps the dialog open with "It did not work.". Shared by every destructive confirm; handlers that pass a plain `mutate()` close at once as before (8 more `mutateAsync(` callers at head: 31 -> 39). Ledger names it as a lead fix; no write changed. Note the `failure ? ... : null` branch can never be empty (it is always set to a message), harmless.

## 3. Reads that changed

Command: same normalised-block comparison over `.from(`, `.rpc(`, `functions.invoke(` and `queryKey:` for all 328 modified files (84 files without writes: 27 differ; 125 with writes: see 2).

Approved / named in the ledger or a review:
- Family home register through `sessions!inner(date, status)` with the held filter; learning profile no longer read; enrolments now read `start_date, end_date` so a note from a class the child left is not "latest" (`src/pages/FamilyDashboard.tsx`, test rewritten).
- Teacher register: one `attendance` read `.in("student_id", ids)` instead of one `.maybeSingle()` per child, with the `!== 1 row -> null` fallback preserved (`src/components/admin/class/AttendanceDrawer.tsx:104-125`). Checked line by line: same filters, same "Present" default.
- Grading "To grade": `.not("submitted_at","is",null).or("grade.is.null,grade.eq.").order(submitted_at asc).limit(501)` (`HomeworkGradingList.tsx:148-161`); the "all" view keeps the old newest-100 read.
- Reads that now throw instead of returning empty: `AssignmentCalendar`, `StudentDashboard` badge figures, `TeacherDashboard` pending count, `TeacherSmartUpload`, `StudentWallet` cash, `ClassSelector`, `AttendanceTool` counts, `TodayAgenda`, `OverviewStats` (per-count `null`), `useFinanceSummary` (`billsFailed`, `payrollUnavailable`, figures unchanged), `TeacherVocabularyAudit`, the two journal views.
- Consolidations with identical queries: `AttendanceTool` and `TeacherDashboard` today's lessons -> `src/hooks/useTodayLessons.ts:88-108` (same columns, filters, order).
- Cache-only reads (`enabled:false` / `skipToken`): `ClassDetail.tsx:75`, `Tuition.tsx` shell key, `NeedsYouCard`.

Findings:
- **[Major, known and open] Teacher "My classes" and the grading count read a different set of classes, and a failed read looks like "no classes"** - `src/hooks/useTeacherClasses.ts:24-35` via `src/lib/teacherAccess.ts` `fetchAccessibleClasses`. Base: classes of sessions from today on (any status, archived included). Head: roster plus current cover. Reviewed in R1/R2-TEACHER-DAILY and listed in `status/TCH-DAILY.md` "needs the lead" item 1: `fetchAccessibleClasses` ignores `error` on all four reads, so a teacher can silently lose a class; the round-2 `missingToday` note only catches a class with a lesson today. Fix: `if (error) throw error` on each read in `teacherAccess.ts` (one owner, the lead), then the existing ErrorStates fire.
- **[Minor] "N children enrolled now" on the class page** - `src/pages/ClassDetail.tsx:75,153` borrows the `["class-enrolled-students", id]` cache, which two components fill with DIFFERENT shapes (`ClassCalendarEnhanced.tsx:75` maps `{id, full_name, enrolled_since}`; `ClassMonitorCard.tsx:23` maps the `students` embed and drops nulls). Both filter `end_date IS NULL`, so a child with a future end date is missed and one with a future start counted, against AGENTS' "who is in a month" rule. The key collision is pre-existing; the new header depends on it. Fix: give the header its own count with the dated rule, or say "open-ended enrolments".

## 4. Money arithmetic

Commands: `git diff -U0 a553c4d7 HEAD -- src` (2,937 added/removed lines mention a money word); then the ADDED lines whose whitespace-normalised text does not occur among the same file's REMOVED lines (722), filtered to lines with an operator, `.reduce(` or `Math.` on a money identifier, string literals stripped; then template-literal arithmetic.

- New money expressions: **0**.
- Moved and identical: `ExecutiveReport.tsx:67` `collected`, `:95` margin, and the four month-on-month differences (`deltaOf`, `:74-80`, same `now - before` as the base `Delta`; it now withholds the comparison when either month's bills or payroll could not be read). `StudentWallet.tsx:77` `Math.floor(points / pointsToCashRate)` (same as base :55, now guarded by `pointsKnown`).
- Display only: `Math.abs` in `ExecutiveReport.tsx:78`; `OverviewStats.tsx:216-220` shows `Money` with the full figure instead of base's `(x/1e6).toFixed(1)M` (same field, formatting only).
- No `CountTo` / `LivingRing` receives a money value (`git grep -nE '<CountTo|<LivingRing'` filtered for money words: 0).

Findings: none.

## 5. Permissions and routing

Command: `git diff a553c4d7 HEAD -- src/App.tsx src/components/ProtectedRoute.tsx src/components/StartupGuard.tsx src/hooks/useAuth.tsx src/lib/navSections.ts` (ProtectedRoute and useAuth: no change).

- Routes added: 1, `/admin/enrollment-requests` with `allowedRole="admin"` (so the unlock gate at `ProtectedRoute.tsx:69` applies). Routes removed or re-guarded: 0. Old deep links: all still routed (`/teacher/lesson-reports` and `/class-report/:sessionId` unchanged).
- Public path added: `/feedback` in `StartupGuard.tsx` PUBLIC_PATHS. Correct per AGENTS (reception QR; anonymous insert by migration 20261116090000); the route existed at base.
- App shell: offline no longer unmounts the app; the full offline screen only on a cold start, reloading once online (`App.tsx`).
- Admin menu: 8 entries added (`/admin/enrollment-requests`, `/admin?tab=account`, `/classes`, `/teacher/resources`, `/teacher/speakers`, `/teacher/videos`, `/teacher/vocabulary-audit`, `/tuition`); every route admits admin; every `/admin?tab=` value has a `case` in `Admin.tsx`. Family and student entries point to student/family routes only.

Findings:
- **[Minor] Admin menu now advertises four `["teacher","admin"]` pages that are outside the admin unlock gate** - `src/lib/navSections.ts:136-150`. Not a new hole (the URLs were already open to an admin), but the admin now reaches them from the menu without the unlock prompt that `/admin` pages ask for. Decide whether those pages should require the gate for admins.

## 6. Shared state and storage

Command: `git grep -hoE '(local|session)Storage\.(getItem|setItem|removeItem)\([^,)]{1,80}'` at both refs (66 -> 68 distinct call sites), plus `Storage` in added lines.

- Added: `hec-nav-last-tab` (`src/components/Layout.tsx:59-76`): `{section id: menu path}`, only strings starting with `/`, wrapped in try/catch. Ids and paths, no names.
- Removed or renamed: 0. `featured_badge_id`, `demo_tour_completed`, the motion and arrival keys unchanged (arrival stores a date and a scope).

Findings: none.

## 7. Cross-package breakage

(a) For each of the 19 deleted files: `git grep "[/']<basename>['\"]" HEAD -- src scripts preview` and a grep of their paths in `scripts/`, `hec-docs`, `vite.config.ts`: 0 live references (one comment in money-write-paths). No renames.

(b) Props on shared components: `ConfirmDestructiveDialog` props unchanged; `StudentWallet.totalPoints: number -> number | null` plus optional `pointsFailed` (widening, callers compile); `ExamReportsManager` optional `pageHeading`; `JourneyPath` optional `marker` (added by STU-HOME to a T03 file). No required prop added.

(c) Files edited by more than one package (`git log --no-merges --name-only --format='@@%s' a553c4d7..HEAD -- src`, grouped by package tag): 40, e.g. `StudentWallet` (OPS, STU-HOME), `fx/JourneyPath` (T03, STU-HOME), `LevelProgressRing` and `StudentAnalyticsModal` (STU-HOME, STU-LOOKING), `navSections.ts` (T11, ADM-HOME r4, lead), `useFinanceSummary` (ADM-HOME, FIN), `TeacherPayrollCalendar` (FIN-PAYROLL, T11). All sequential rounds; I found no file where two packages leave conflicting class recipes, but this cannot be judged without rendering.

(d) React Query keys: 20 new key roots; collisions checked for `session-students` (also in the orphan `SessionDetailDrawer`, not mounted), `class-enrolled-students` (see 3), `teacher-pending-grading`, `attendance-tool-counts`, `homework-submissions-waiting` / `all-homework-submissions` (invalidations match the new keys, `HomeworkGradingList.tsx:230-233`), `teacher-active-classes` (prefix kept on purpose for `TeacherClassDetail.tsx:202`).

Findings:
- **[Minor] Ownership rule broken twice** - `navSections.ts` (shell, T11 only) was edited by ADM-HOME r4 (`74182073`); `fx/JourneyPath.tsx` (T03) by STU-HOME r3 (`f4f9bcd0`). Both changes are small and compatible; record them as lead-approved.

## 8. Effects and resources

Command: added lines with `setInterval|setTimeout|IntersectionObserver|ResizeObserver|addEventListener|new Audio|requestAnimationFrame|.subscribe()|matchMedia` (24 files), then set-up vs clean-up counts per file and a read of every file where they differ.

All 24 clean up: listeners removed, intervals/timeouts cleared, observers disconnected, realtime channels removed (`OverviewStats`), `useLessonAudio.ts` cancels its rAF loop and revokes the object URL on unmount (`:269-273`) and resets on a new recording; `waitForMetadata` removes both listeners. `ResetPassword.tsx:130` redirect timeout is unchanged from base. `LivingRing`/`DataReveal`/`JourneyPath` remember shown ids in module Sets, so they do not replay on re-render.

Findings: none.

## 9. Design-contract mechanics

I did not run `scripts/design-rollout-inventory.mjs`. Grep count over the 458 changed `src` files (raw Tailwind palette classes / 6-digit hex / `dark:`): base 310 / 88 / 73, head 76 / 58 / 22. Per file: no file went up; no added file contains any. Dependencies: `package.json` unchanged; every bare import in added lines resolves to an existing dependency. Duplicated primitives: the old `nova/*`, `quest/*` stat/heading components were deleted rather than kept beside the Aurelia ones.

Findings: none.

## 10. Dead code and leftovers

- New files imported nowhere: 1, `src/lib/navGraph.ts`, imported by `navigation-reachability.test.mjs` on purpose.
- Added `TODO`/`FIXME`/`console.log`: 0 (one `placeholder="XXXXX-XXXXX"` is an access-code hint).
- Conflict markers: `git grep -nE '^(<<<<<<<|>>>>>>>|=======$)' HEAD -- . ':!*.md'` = 0.
- Copy modules: duplicate keys within a file 0 (11 files). Ten keys repeat across files (`greet.*` in family and student, `offline.*` in auth and navigation, ...) but the maps are never merged (`git grep '\.\.\.\w*Copy'` = 0), so no override.
- `admin/class/SessionDetailDrawer.tsx` is now an orphan kept only because a test names it.

Findings:
- **[Minor] Docs out of date** - `IMPLEMENTATION_LEDGER.md` still lists ADM-PEOPLE..VOICE as "Not started" although merged (`git log` shows ADM-PEOPLE, VOICE, OPS, SYS-OPS r2, FIN-TP r2 commits), and its last line leaves a failed type-check "to be rerun". `AGENTS.md` (lead only) still names the deleted `HomeworkGrading` as a staff screen that counts only named children.

## 11. Secrets and personal data

Command: added lines in `src preview scripts` scanned for e-mail addresses, VN phone numbers, `eyJ`/`sk-`/`sb_` tokens, `password: "..."`, 9-16 digit strings.

- E-mails: only `@example.com` / `@example.invalid`. Phone numbers, tokens, bank numbers: 0 (long digit runs are migration timestamps and fixture uuids).
- "Use Test Admin": `59204c4f` removed `handleCreateTestAdmin` and its button from `AdminUsersManager.tsx`; `git grep` for the handler, the label and `test@admin.com` in `src`/`preview`: 0.

Findings:
- **[Major] The removed test-admin password is written out in a committed review** - `docs/project-aurelia/reviews/R1-ADMIN-SYSTEM-OPS.md:110` quotes `test@admin.com` with the password in plain text (`status/ADM-SYSTEM.md:52` names the e-mail only). Migration `20251012052116_...sql:1` shows a `test@admin.com` account existed in production. Fix: replace the password in that review with "[removed]", and have the owner check whether `test@admin.com` exists; if it does, delete it or change its password (the value also stays in git history before `59204c4f`). The same 7-character string is used as a fixture password in `scripts/pgtest/d4-approvals-review-probe.test.mjs` (pre-existing, in-process Postgres only); a different fixture value would remove the coincidence.

---

## The five things most likely to hurt a real user if this shipped today

1. A teacher or TA loses a class from "My classes" and the grading count when one of `fetchAccessibleClasses`' reads fails, with nothing saying so (section 3, Major).
2. If `test@admin.com` still exists, its password is now in a committed doc as well as history (section 11, Major).
3. The combined tree has not been proven: the ledger's last full regression ended in a type-check failure "to be rerun on a quiet tree", and I could not run it.
4. Going offline no longer blocks the app: a teacher can press Save or a register button while offline and must rely on each screen's own failure message. Every write I read reports its error, but a screen that only toasts will look idle after reconnecting.
5. Visible figures moved for families and teachers by approved read fixes: family attendance counts only held lessons, the "To grade" list is now oldest-first up to 500, the class page shows an "enrolled now" count using the open-ended rule. These are correct or close to it, but staff will see different numbers than last week without being told why.

## What I could not check without running code

Type-check and the 129 suites on the combined tree; whether each changed screen renders (four states, 375-1440 px, both themes, 44 px targets); the real behaviour of `ConfirmDestructiveDialog` with each caller's handler; realtime and offline behaviour; react-query cache interaction between the two `class-enrolled-students` shapes at run time; the design-rollout inventory script's own count; whether the `hec-chart-*` contrast check passes; whether `test@admin.com` exists in the live database.
