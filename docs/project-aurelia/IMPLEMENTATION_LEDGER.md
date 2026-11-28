In progress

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

| Id | Scope (inventory section) | Model | Wave | State |
|---|---|---|---|---|
| ADM-HOME | Admin home: overview, alerts, agenda, points, activity, AI actions (A2 P2) | Opus | C1 | Merged; awaiting independent review |
| TCH-DAILY | Teacher home, attendance, register, class list hook (A4 P1) | Opus | C1 | Merged; awaiting independent review |
| FAM-HOME | Family home, child portrait, parent videos (A5 F1 less the shell, plus ParentVideos) | Opus | C1 | In progress |
| STU-HOME | Student home in four bands, onboarding, achievements (A5 S2 plus S1 less the nav bar) | Opus | C1 | Assigned |
| FIN-PAY | Payments, ledgers, expenditures, discounts, documents (A3 P2) | Opus | C1 | Assigned |
| LI-WORKSPACE | Lesson workspace data and recording panels, new files only (A6 P1 + P2) | Opus | C1 | Assigned |
| ADM-PEOPLE | Students, teachers, families lists and create flows (A2 P3 less OPS files) | Sonnet | C2 | Not started |
| ADM-PROFILES | Student, teacher, family profiles (A2 P4) | Sonnet | C2 | Not started |
| ADM-CLASSES | Class detail, schedule, session dialogs (A2 P5 less AttendanceDrawer) | Sonnet | C2 | Not started |
| TCH-GRADING | Assignments, grading, video review (A4 P2) | Opus | C2 | Not started |
| STU-DOING | Homework, hand-in, record, defend, vocabulary (A5 S3) | Sonnet | C2 | Not started |
| FIN-TUITION | Finance overview, tuition lists, the Tuition page for admin and family (A3 P1 + F2 tuition) | Opus | C2 | Not started |
| ADM-TEACHING | Assignments overview, journal, exam reports, level defence, student work (A2 P6 less the money checks) | Sonnet | C3 | Not started |
| ADM-SYSTEM | Data, account, users, XP settings, announcements, approvals (A2 P7 less OPS files) | Sonnet | C3 | Not started |
| TCH-CLASSROOM | Class page, live grid, classroom tools, points dialogs (A4 P4 less economy) | Sonnet | C3 | Not started |
| TCH-MATERIALS | Smart Upload, student works, resources, language support, vocabulary audit, journal, exam reports (A4 P5) | Sonnet | C3 | Not started |
| STU-LOOKING | Lessons, reports, work, gallery, videos, journal, resources, reader, analytics (A5 S4 less economy) | Sonnet | C3 | Not started |
| FIN-REPORTS | Reports and Checks (A3 P3 less AdminAlerts) | Sonnet | C3 | Not started |
| FIN-PAYROLL | Payroll screens (A3 P4) | Opus | C3 | Not started |
| OPS | Reception, admissions, access cards, Stars Sync, automation, class economy (A3 P5 less ClaimAccess) | Sonnet | C3 | Not started |
| FAM-SHELL | Child picker, announcements, assistant labelling (A5 F3 less NotificationBell) | Sonnet | C3 | Not started |
| AUTH | Sign-in, reset, claim, loaders, offline, error screens (A5 A1 less the shell) | Opus | D | Not started |
| LI-INTEGRATION | Mount the workspace in the one lesson report page, retire the pilot reader to a redirect (A6 P3) | Opus | D | Awaiting dependency (T11, LI-WORKSPACE) |
| VOICE | Voice Intelligence admin: curve, ground truth, privacy panel (A6 P4) | Opus | D | Not started |
| NAV-R2 | Shell round 2: admin sidebar regrouping, one name per page, offline never unmounts the app, review findings | Opus | F | In progress |
| QA-HARNESS | Preview screens and fixtures for every rebuilt page and state; the fake fails loudly on unknown names | Opus | E | In progress |
| CLEANUP | Dead files and the consolidation register's approved merges | lead + Sonnet | D | Not started |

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
