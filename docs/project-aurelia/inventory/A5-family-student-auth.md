# A5 - Family, student and authentication inventory

Agent A5, Project Aurelia. Read-only investigation of the worktree at `claude/project-aurelia-hec-transformation-6d741d`, 29 Nov 2026. Nothing was run and no database or network was touched: every statement comes from reading source files. Where a number is an estimate it says so. Registry: `docs/project-aurelia/registry/A5-family-student-auth.json` (57 records: 27 student, 18 family, 12 auth).

File references are `path:line` relative to `src/` unless they start with `docs/`.

---

## 0. What the previous premium pass already shipped (do not redo)

Source: `docs/EXPERIENCE_DESIGN_BRIEF.md` K1a plus the code.

| Done | Where |
|---|---|
| Ivory is on for every route and role (`ROLLOUT_COMPLETE = true`, `OUTSIDE_ROUTES` empty) so the `ivory ? ... : legacy` ternaries in shared components always take the Ivory branch | `lib/ivoryScope.ts:23,138` |
| Age engine: `ageProfile()`, four bands, one provider above the routes (`AgeBandRoot`), `data-hec-band` / `data-hec-scale`, Look (Playful/Classic), Pip toggle, per-device Vietnamese switch | `lib/ageBand.ts`, `hooks/useAgeBand.tsx`, `App.tsx:139` |
| Band is applied only on `/student/*` paths; parent screens, `/tuition`, `/schedule` are never banded | `hooks/useAgeBand.tsx` (`isChildPath`) |
| Four band homes plus `NextThing`, `FinishState`, `WeekStrip`, `WeekPath`, `StarJar`, `Classmates` (podium rules per band), `ClassWallets` | `components/student/home/*` |
| Band-specific student nav: early 3 doors + Grown-ups, young 4+More, junior 5+More, teen 4+More; Me and Grown-ups tabs keep old URLs alive | `components/student/StudentNavBar.tsx:64-69` |
| Banded Homework (early one-at-a-time), Lessons, Lesson Detail, Record, Videos, My Work, Class Gallery, Picture Reader, Defend My Level, Fix-It cards | `pages/Student*.tsx`, `components/student/homework/*`, `walls/*`, `lessons/*` |
| Moments: level reached, birthday, moving up, hand-in, grade; one per visit (`momentGate.ts`); Seal, InkCheck, Carry | `lib/momentGate.ts`, `components/fx/*` |
| Pip wired as `<img>` poses; one Pip per screen rule | `components/student/MascotCompanion.tsx`, `docs/MASCOT.md` |
| Parent home: greeting, "Does anything need you?" (truthful, reads the bell cache only), "This week" (one fact), "More about {name}", Carry to lesson reports, retry on a failed lookup, Received with thanks on tuition | `components/family/*`, `pages/FamilyDashboard.tsx`, `pages/Tuition.tsx:179` |
| Family and student copy dictionaries `{en, vi, draft}`; all 266 draft lines are listed in `docs/VIETNAMESE_DRAFTS.md` | `lib/copy/*.ts` |
| Account menu with Appearance, Motion, Sound; sound default by role | `components/theme/UserMenu.tsx` |
| Auth rewrite (package D of `docs/VISUAL_UX_PLAN.md`): school-wide welcome, helper text by role, demo behind a disclosure, remember-me removed | `pages/Auth.tsx` |
| Family lookup failure is not "no children" | `pages/FamilyDashboard.tsx:337-350` |
| Student homework failure is not "all done" (shared `lib/studentHomework.ts`) | `pages/StudentAssignments.tsx`, `pages/StudentDashboard.tsx:153-168` |

Documented as NOT built (the brief says each needs a read-only server answer): approved-feedback letter, family anniversary, monthly recap (I3); teen briefing's approved feedback, approved CEFR skills panel, weekly points trend (`home/TeenHome.tsx:9-11`); junior "one homework would do it", streak freeze, custom quests (`home/JuniorHome.tsx:7-9`); parent home "schedule for the week" (H1 item 5), "This week" three facts (only one is possible), H3 "Teacher's notes" and "Work" sections (`family/ChildMore.tsx:3-14`); Phase 10 (real Android phone inside Zalo, screen-reader pass) not done.

---

## 1. The four questions

### 1.1 What can a parent see about one child today, by source

A parent (role `family`) has no navigation bar. Everything below is reached through the family home card, the one tuition link on `NeedsYouCard`, or a typed URL. All reads go through the parent's own session, so RLS decides.

| Source | What a parent can see | Where | Reached by | Time series an honest chart could draw (no new data) |
|---|---|---|---|---|
| Attendance | Badge "present/total classes (30d)": numerator Present+Late, denominator EVERY attendance row in 30 days including Absent and Excused (`FamilyDashboard.tsx:101,411`). Per lesson, an attendance chip inside each approved daily report. Calendar view with attendance exists on `/student/dashboard?tab=schedule` | home card; `/student/lesson-reports?student=` | visible link for the badge and the reports; schedule tab by URL | YES. `attendance` rows are dated and the report rows carry date + attendance per lesson (`lib/lessonReportView.ts` `ChildPart.attendance`). The home reads the status only and throws the date away (`select("student_id, status")`). A weekly attended-of-held strip needs no new query beyond adding `date` to a select the page already makes |
| Homework | Home shows only the free text "Practice at home" from the latest lesson overview. Full list, grades and hand-in state exist on `/student/assignments` for the SELECTED child | `/student/assignments` | no visible link for a parent; reachable only from a notification of type homework_assigned / homework_graded (`NotificationBell.tsx:129`) | YES. `get_student_homeworks` returns due date, submission status, grade. Handed-in out of set per week is derivable. The family home reads no homework (`ThisWeek.tsx:12` says so) |
| Lesson reports | The approved daily report: goals met, what we learned, words with Vietnamese, structures, tips, "ask your child", homework, photos, the child's own highlight, focus next, points, teacher comment. Bilingual stored text | `/student/lesson-reports?student=<id>` | visible link on every child card (`FamilyDashboard.tsx:422`) | YES per lesson (date, attendance, points, objectives met/partly/next as chips). Honest as a lesson-by-lesson strip, not as a score |
| Exam reports | Title, date, rich text or PDF per report | `/student/dashboard?tab=reports` | NO VISIBLE ENTRY for family; selected child only | NO. No structured score; content is HTML or PDF |
| Levels (CEFR) | One brass badge with the LATEST APPROVED level on the card; "Progress" line inside "More about" (`ChildMore.tsx`). No date, no "approved by" | home card | visible | PARTLY. `cefr_assessments` holds approved points with `assessed_at`; the page fetches up to 1000 rows then keeps only the newest (`FamilyDashboard.tsx:219-231`). A step line of approved levels is possible but sparse and must be labelled "approved level, teacher" |
| Videos | Approved videos with grade and the teacher's final words, on the public secret page; the child's own videos page for the selected child | `/watch/:token`, `/student/videos` | NO VISIBLE ENTRY (a teacher sends the link) | NO (few items; grade is text) |
| Points | Total points and level on the card; dialog with every award, period picker, total and count | home card, `PointsHistoryDialog` | visible | YES. `student_points_history` is dated and per award; `student_points` per class per month. Weekly points is the most reliable series available |
| Tuition | One month at a time: balance, base, discounts, payable, recorded payment, session rows, invoice download | `/tuition` | one plain link on `NeedsYouCard` (`NeedsYouCard.tsx:74`) | Monthly series exists in `useStudentMonthFinance` but figures belong to agent A3; do not chart without A3 |
| AI progress report (family PDF) | Nothing in the app. `get_my_published_reports` is read only by staff `AIReportDialog.tsx` and `lib/reports/familyReportContext.ts` | none | staff produce a PDF | n/a |
| Assistant | Plain-language answers about the child | floating bubble and embedded panel | visible | n/a (AI, never chart it) |

### 1.2 Is there a child profile page for a parent?

No. There is the card on `/family/dashboard` and, inside it, an expandable "More about {name}" (`components/family/ChildMore.tsx`, whose header states "There is no parent-facing page for one child, so no route is added"). Every other child-specific parent view is a student page that reads the SELECTED child from `StudentProfileContext`, except `/student/lesson-reports`, which also accepts `?student=<uuid>`. A parent with two children therefore cannot open one child's homework or exam reports from the family home without first changing the header switcher, and cannot reach them at all without typing the URL.

### 1.3 Reachable only by URL (or by a rare automatic path)

Family: `/schedule`, `/student/assignments`, `/student/dashboard?tab=reports` (exam reports), `/student/dashboard?tab=schedule`, `/student/videos`, `/student/my-work`, `/student/journal`, the family hub `/` (StartupGuard turns a signed-in cold load of `/` into `/dashboard`, `StartupGuard.tsx:44`, so the hub's tuition card, timetable and assignments are effectively unreachable), `/watch/:token` (secret link by design), `/feedback` (QR on the TV), `/auth/reset-password` (email link).

Student: none of the 17 destinations is URL-only; Picture Reader is deliberately hidden until a teacher switches a set on. `StudentGames.tsx` has NO entry at all: not routed in `App.tsx`, imported nowhere.

Auth: `/.lovable/oauth/consent` (external redirect), `*` NotFound, `/student` appears in the Ivory route list but has no route.

Absent features (not URL-only, simply not built): a parent consent or privacy screen; an in-app reader for the published AI progress report; a notification page.

### 1.4 Student top nav per band

Items: `studentNavItems` has 17 entries (`StudentNavBar.tsx:36-54`); Picture Reader is dropped unless a set is on (line 136), so 16 normally.

Phone (below 768 px, `use-mobile.tsx`): a fixed bottom bar.

| Band | Bar slots at 375 px | Everything else | Overflow |
|---|---|---|---|
| early | Home, Homework, Record, Grown-ups (4; Grown-ups smaller, flex 0.8). No More button (`BAR.early` has no "more") | only through the Grown-ups page (`?tab=grownups`), a 15-link list | 0 on the bar; 15 destinations one tap deeper. A 5-year-old who cannot read has no route to anything but three doors, by design |
| young | Home, Homework, Record, Me, More (5) | More sheet holds 10 (Lessons, Class Reports, Journal, Resources, Vocabulary, My Work, Class Gallery, My Videos, Defend My Level, Grown-ups); Achievements, Reports, My Classes sit under Me | 10 in a sheet capped at `max-h-[70dvh]`, scrolls |
| junior | Home, Homework, Lessons, Record, Me, More (6) | More sheet holds 9 | 9 |
| teen | Home, Homework, Lessons, Record, More (5; no Me, no Grown-ups) | More sheet holds 12 (Class Reports, My Classes, Reports, Journal, Tuition, Achievements, Resources, Vocabulary, My Work, Class Gallery, My Videos, Defend My Level) | 12 at 44 px each is about 530 px against 70 dvh of a 667 px phone (467 px): the sheet scrolls |

At 375 px six slots leave about 62 px each; the junior bar's six labels at caption size are tight, and with Vietnamese beneath ("Bài tập") they wrap to two lines. The assistant bubble sits at `bottom-[calc(4.75rem+...)]` over the right end of the bar's content area.

Desktop (768 px and up): one sticky flat rail of every destination, identical in structure for all four bands (`StudentNavBar.tsx:273-321`); only the tuition/Me/Grown-ups swap differs. Labels only, no Vietnamese (`viClassName="hidden"`), scrollbar hidden, chevron buttons appear when overflowing. At 1280 px the scroller has about 1200 px of room (container padding is `px-4`; `pr-12`). By character-count estimate (not measured) the 16 labels need about 1,500 px, so roughly 3 to 4 items (Class Gallery, My Videos, Defend My Level, perhaps My Work) sit off-screen and a child must scroll a rail with arrow buttons. At 768 to 1024 px (tablets, the family iPad) about half the rail is hidden. The family role gets NO rail at all (`Layout.tsx:165` renders it only for `student`).

---

## 2. Screen by screen

Legend. Ivory: full = hec-token classes only; partial = raw palette, legacy shadcn tokens, backdrop blur or emoji remain; none = old look. States: L loading, E empty, X error. Band: which bands have their own form. Bi = bilingual. AI/approved = how a model judgement and a teacher-approved fact look on screen.

### 2.1 Student

**STU-001 Student home** (`pages/StudentDashboard.tsx`, `home/BandHome.tsx`, `home/{Early,Young,Junior,Teen}Home.tsx`)
- Does: the next thing, week, level, class standing, wallets, finish line, by band. Entry: nav Home (`StudentNavBar.tsx:37`), login redirect (`Dashboard.tsx:23`).
- Data: `students`, `student_points_summary`, `get_student_homeworks`, `sessions` (7 days, limit 5), `enrollments`, `attendance` count, login-streak tables, class board.
- States: L yes (profile skeleton text), E yes (FinishState / demo), X yes for homework (kept apart from "all done"). Profile error is not handled: `if (!studentId || !studentProfile)` shows "Loading your profile..." forever on a failed profile read (`StudentDashboard.tsx:295-312`).
- Ivory: full. Band: all four own forms. Bi: band copy dictionary; tab headings and dynamic challenges are English only with emoji (`:253-277`).
- Phone: single column, bottom bar. AI/approved: nothing AI-made; level is the server's `student_points_summary`.
- Improvements, no new data: (1) a retry button on the profile read failure instead of an endless "Loading your profile"; (2) drop the second `get_student_homeworks` call that `achievementData` makes (`:217`) and count graded from the shared homework query already in cache; (3) `Royal Monitor` card and Daily Challenge copy through `useCopy` so Vietnamese appears.

**STU-002 Me / Achievements** (tab `achievements`)
- Does: badges, share card, how to earn XP. Entry: Me (younger), Achievements in More (teen). Data: homework graded count, Present count, streak. States: none (no loading or error handling; zeros render). Ivory: partial (`AchievementBadges.tsx:195` backdrop blur; emoji in "Tap an earned badge to feature it!"). Band: not banded though `MeLinks` frames it. Bi: English only.
- Improvements: (1) show earned badges and at most three nearest, as brief G3 says, instead of the whole catalogue; (2) a loading skeleton so zeros are not shown while loading; (3) copy through the dictionary.

**STU-003 Exam reports tab** (`components/exam-reports/StudentExamReportsTab.tsx`)
- Does: reports posted by teachers, read online or PDF. Data: `exam_reports`, `supabase.storage` signed URL (direct, not `lib/files.ts`). States: L yes, E yes ("No exam reports yet...", `:82`), X no (a failed read shows the empty sentence). Ivory: partial (text-sm, text-muted-foreground). Bi: English only. AI/approved: teacher-posted, no marking of who or when beyond title and date.
- Improvements: (1) error branch with retry; (2) show the teacher's name and posted date on every card; (3) one tap from the family home per child (parents cannot reach it).

**STU-004 My Classes / schedule tab** (`StudentScheduleCalendar.tsx`): calendar of lessons, attendance, points and homework due. L yes, E yes, X no. Ivory partial. Not banded. English. Improvement: expose it to a parent as "This week" (same data, a read-only view per child).

**STU-005 For grown-ups** (`home/GrownUps.tsx`): list of 15 links, tuition on top. Only way to tuition for early, young, junior. L/E/X n/a. Ivory full. Bi: yes (`grownups.*` keys). Improvement: add one line under each link saying what a grown-up finds there; put the Look, Pip and Vietnamese switches here (they are buried, see STU-006).

**STU-006 Edit profile dialog** (`StudentProfileEdit.tsx`, `band/LookChoice.tsx`). Entry: a quiet text button as the last element of every home (`BandHome.tsx:46`). Holds avatar, status message, Look, Pip, Vietnamese beneath. Ivory partial (shadcn dialog body, `max-w-4xl`). Dialog title English only. A teenager who wants Vietnamese or Pip must find it there. Improvement: surface "Look and language" in Me/Grown-ups; title through the dictionary.

**STU-007 Homework** (`pages/StudentAssignments.tsx`, `homework/*`, `HomeworkDetailDialog.tsx`, `HomeworkSubmission.tsx`)
- Does: to-do (late first), done, older misses folded; detail dialog; hand-in (text, photo, video). Entry: nav, NextThing, lesson report link, bell. Data: `get_student_homeworks`; video RPC.
- States: L placeholder card, E yes, X "Try again" and kept apart from all done. No profile: "Please select a student profile" with no action (`StudentAssignments.tsx:57`).
- Ivory: list full; dialog and form partial (14 and 21 raw/legacy hits: bg-card, bg-primary, bg-emerald, bg-sky). Band: early gets `EarlyHomework`; others by band copy. Bi: yes in the list; dialog partly.
- Phone: dialog is a sheet on phone (useIsMobile). AI/approved: grade shown only when graded; marks line has an emoji ("Marked") and no teacher name; teacher name loaded only for the PDF and falls back to "Unknown" (`HomeworkDetailDialog.tsx:73`).
- Improvements: (1) bring the dialog and hand-in form to hec tokens; (2) show the teacher's name and date on a graded item with the real name or nothing (never "Unknown"); (3) action on the no-profile state.

**STU-008 Journal** (`pages/StudentJournal.tsx` + `components/student/StudentJournal.tsx` + `components/journal/*`): shared editor with the teacher; no autosave (brief C6). E yes. Ivory full. Reading band via `useReadingCopy`. Improvement: a visible "saved on this device / not saved" line, matching the recorder language (VISUAL_UX_PLAN F), as a draft guard needs no server change.

**STU-009 Resources** (`pages/StudentResources.tsx`): search, class chips, paged cards. L yes, E yes, X no. Ivory full; copy through `useReadingCopy`. Resolves the child by `linked_user_id` when none selected, which a family login cannot satisfy. Improvement: error branch; open resources with `safeHttpUrl`.

**STU-010 / STU-011 My Work, Class Gallery** (`MyWorkGallery.tsx`, `ClassWorkGallery.tsx`): approved work only; share state per piece. L yes, E yes, X no (a failed read says "nothing yet"). Ivory full. Band: kid titles through `useWallBand`. Bi yes. AI/approved: only `status = approved`; teacher notes shown without teacher name. Improvement: error sentence, teacher name on notes.

**STU-012 My Videos** (`StudentVideos.tsx`, `ClassVideoWall.tsx`, `VideoProgressCard.tsx`): L yes, E yes, X yes. No `studentId` guard (header with nothing beneath). Walls show videos never scores. Improvement: guard and "pick a child" line.

**STU-013 Record** (`StudentRecord.tsx`): lists the child's video homework; one task opens straight into the kid recorder. Risk: biometric (face and voice). Makes up to 20 `get_video_homework_for_student` RPCs in parallel (`:44-56`), one per recent homework, to find which are video: heavy on a slow phone. Only the recorder warns about the Zalo browser (`lib/video/kidVideo.ts:14`). Improvement: surface the Zalo/Facebook in-app warning on this list page too, before the child starts, and render the already-cached homework rows first.

**STU-014 Picture Reader**: gated by teacher switch (correct). ARASAAC attribution must stay. L yes, E yes. Ivory full. No improvement needed except a plain "ask your teacher" empty state (it is hidden from the nav anyway).

**STU-015 / STU-016 Lessons and lesson detail**: timeline of published overviews and a per-lesson page (the child's own part, points, error log, work). L/E/X yes. Ivory full. Band own forms. Bi yes. AI/approved: speaker metrics and overviews arrive only after a teacher approves (migration `20261117100000`), yet the screen labels none of it; `teacher_feedback` shows with no name. Improvement: a small "Written by {teacher}, {date}" line only where the row carries it, else nothing.

**STU-017 Class Reports** (`pages/StudentLessonReports.tsx`, `components/student/LessonReports.tsx`): the richest parent evidence, shared by child and parent. L spinner, E bilingual copy, X bilingual copy. Ivory full. Band: little vs older empty copy. Bi: stored `{en, vi}` per field, rendered English then Vietnamese. AI/approved: rows are the teacher-approved report only (`get_lesson_reports_for_student`) but nothing on screen says "approved by a teacher". A parent from `?student=` gets the band of the SELECTED child. Improvements: (1) a header "Approved by {teacher} on {date}" if the RPC row has it, else the plain phrase "Checked by your teacher"; (2) a lessons strip (date, attendance, points, goal chips) above the list using the rows already loaded; (3) band the page by the child named in `?student=`.

**STU-018 Defend My Level**: formal test, answers saved on device, nothing AI shown to the child. L/E/X all present (8/9/4 matches). Ivory full. Band: gravity per band, Vietnamese beneath where asked. AI/approved: child sees only "submitted, your teacher will review it" and the teacher-approved level: the cleanest example in the product. No change needed.

**STU-019 Vocabulary** (`pages/Vocabulary.tsx`, route twice: `/vocabulary` and `/student/vocabulary`): Explore, Word Bank, Practice, Fix-It. Page title, subtitle, tab labels, counters are English only and unbanded; only Fix-It (`SrsReviewDeck`) is banded and bilingual. `SrsReviewDeck.tsx:91` finds the child by `students.linked_user_id`, ignoring the selected child, so a shared or parent login sees no cards. Ivory partial. Improvements: (1) read `studentId` from `StudentProfileContext` in the deck; (2) band the page title and tab labels; (3) one route.

**STU-020 StudentGames**: dead file, no entry. Delete after owner agrees.

**STU-021 / STU-022 Demo dashboard, Inactive landing**: automatic. `DemoDashboard.tsx:24-28` hard-codes a class table with ranks and medals and shows it to a REAL unenrolled child, behind a small "Demo Mode" badge, with a tour (`WelcomeTour.tsx`) that says "Compete with classmates for the top spot!" and uses emoji. This conflicts with Part E rules 4 and 7 and I4. Only the class-request action is real. `InactiveStudentLanding` has an emoji greeting and an English-only landing. Ivory partial. Improvements: (1) a "Join a class" first screen with the real class catalogue and none of the fake ranking; (2) tour copy without competition or emoji; (3) Vietnamese beneath.

**STU-023 Student nav**: see 1.4. Improvements: (1) on desktop group the rail by band (primary eight then "More" menu, as the phone does); (2) Vietnamese labels beneath for early and young on desktop; (3) hide tuition from the rail for under-Grade-7 as the phone does (already) but keep Grown-ups visible.

**STU-024 Moments**: working. Stale README says none built. Approved-feedback letter and anniversary not buildable.

**STU-025 Analytics pop-up** (`StudentAnalyticsModal.tsx` and four tabs): the most legacy-styled student surface (raw text-green-500, text-red-500, from-yellow-500 to-amber-500; shadcn muted/primary tokens ~100 hits). Opened by clicking a row of the class leaderboard. Shows a child their own skills (radar), heatmap, quest log, history. Red text for low performance conflicts with E4/E7. Improvement: recolour to leaf/warn/brass tokens and put the child's own trend first.

**STU-026 Class wallet**: money-adjacent but the child's game. Modals legacy tokens. Leave behaviour; align tokens.

**STU-027 Orphans**: `nova/HeroCommandDeck`, `NovaStatCard`, `QuickActionDock`, `SectionHeading`, `DailyStreakCard`, `WeeklyProgressCard`, `QuestCard`, `CelebrationOverlay`, `quest/ActionCard`, `quest/StatTile` have no importer. Keep `nova/ivory.ts` (live kit).

### 2.2 Family

**FAM-001 Family home** (`pages/FamilyDashboard.tsx`, 506 lines)
- Does: greeting, one "needs you" card, a card per child, assistant column. Entry: login redirect only; NO link back to it inside the app (the header logo is not a link, no nav).
- Data: `students`, learning profile (queried, then discarded), points rpc, attendance (30 d, status only), enrollments, `lesson_overviews` (3 newest per class set), approved `cefr_assessments`.
- States: L "Loading your children...", E "No children are linked...", X retry button. All three present.
- Ivory: page file has no raw palette class; it composes shadcn `Card`/`Badge` that the Ivory attribute bridges (full in effect). Band: none (adult presentation, correct). Bi: heading, greeting, reports link, needs card, "more" through `FamilyBi` (18 dictionary keys); everything else is English: "Latest lesson", "Practice at home", "Learning journey", "Read lesson note", "Loading your children...", "Try again", "Ask about your child", the attendance and points badges.
- Phone: single column, `lg:grid-cols-5`; at 375 the assistant card (height `min(72vh,640px)`) sits BELOW all children and duplicates the floating assistant bubble (`Layout.tsx:175`).
- AI vs approved: lesson notes come from `lesson_overviews` (teacher-approved since the transcript approval migration) but are labelled "Latest lesson" with no teacher name or approval line; the level badge says only "B1". The assistant card beside them is AI and is distinguished only by a sparkle icon and a 12 px footer line. A dead block renders `kid.journey` ("Learning journey"): `withApprovedLevels` sets it to null (`:217`), so it never shows, yet `student_learning_profiles` is still queried (an AI table the parent can no longer read).
- Improvements, no new data: (1) one primary navigation for parents (Home, Reports, Homework, Schedule, Tuition) mounted in the family shell, using routes that exist, and a Home link; (2) a lessons-attended-this-week strip per child from rows already loaded (add `date` to the attendance select); (3) a per-child "evidence" section ordering: approved note with teacher name, approved level with date, then the assistant, moved behind a "Ask a question" button instead of an always-open AI panel beside the facts.

**FAM-002 Does anything need you?**: reads the bell's react-query cache (no request). Says "N unread" or "No new messages" or nothing. Carries the only `/tuition` link. Ivory full. Bi yes. Never states an amount (correct, brief H1). Improvement: when the bell has not loaded, still show the tuition link with the one neutral line (it does) and add "Class reports" and "Schedule" links beneath it so the card is a true entry.

**FAM-003 Child card**: see FAM-001. Level without date, "More about" lists earlier lessons in full with the Practice-at-home text. No teacher name anywhere.

**FAM-004 Points history**: the one dated series a parent can open. Default shadcn dialog, English, list only, "the newest N are listed" when truncated. Improvement: a weekly bar of `rows` already returned; keep the list.

**FAM-005 Tuition as a family sees it** (`pages/Tuition.tsx`, reading only; figures are A3's)
- Does: month picker, balance, base, discounts, payable, recorded pay, "Received with thanks", session table, invoice download. States: L (`PageLoading "Loading tuition"`), E ("No tuition record found for {month}" when total is 0), X NONE: a failed read becomes `tuitionData` undefined and the same "No tuition record" sentence, i.e. a failure reads as "nothing owed". Ivory full for the family branch (one text-muted-foreground in the teacher branch).
- Bi: only the "for month" line and the thanks line are bilingual; Current Balance, Base Amount, Discounts, Total Payable, Recorded Pay, Session Details, Date, Rate, Status and "Held" are English only on the screen where Vietnamese matters most.
- Phone: figures `whitespace-nowrap` with `text-hec-display` balance: a 9-digit VND amount plus the status badge at 375 px needs checking; the session table has three columns with tightened padding.
- Improvements: (1) separate "could not load" from "no record" (the data hook already exposes loading; add its error); (2) put all five figure labels through `TuitionBi`; (3) show the payable in the same sentence form as the brief's "Tuition for November: paid. Received with thanks." Owner of figures: A3.

**FAM-006 Parent video page** (`pages/ParentVideos.tsx`): public. L spinner, E "No approved videos yet", X "This link is not valid any more". Ivory full. English only; child's full name in the title; video `src` is a signed URL cached for one hour. "Teacher's note" has no teacher name. Improvement: Vietnamese beneath headings and states; "Checked by the teacher" line.

**FAM-007..FAM-010 Reports, exam reports, homework, schedule as a parent**: see 1.1 and 1.3. The parent shell gives no way onward from `/student/lesson-reports`.

**FAM-011 Profile picker / switcher** (`components/ProfilePicker.tsx`, `ProfileSwitcher.tsx`): the picker is mounted globally (`App.tsx:139`) and shows a blocking full-screen dialog "Select Student Profile" for any account with two or more children and no stored choice, including on `/family/dashboard`, which already lists every child. It prints each child's date of birth ("DOB: ...", `ProfilePicker.tsx:125`) on a screen a shared tablet may show to anyone; the switcher prints it in the menu. English only; the `ProfilePicker` card uses `Card`/`Button` defaults. Improvement: do not show the picker on `/family/dashboard`; show the child's first name and class instead of the birth date.

**FAM-012 Notification bell**: popover, 20 rows, mark-read on click, routing for homework, journal, class and staff types only. Disabled until a child is selected. L none, E yes ("No notifications yet"), X no. Ivory: partial (legacy ternary branches). English only. AI/approved: no marking. Improvement: route a family notification to the report it announces (lesson report, exam report) and show the child's first name on each row for multi-child families.

**FAM-013 Announcements**: six display types, one per type by priority. Popup and splash use bg-card, backdrop-blur, text-white. A splash or popup can interrupt a child's session with no band awareness. Improvement: recolour to Ivory; limit splash and popup to adult roles or to `calm`.

**FAM-014 Assistant** (`components/chat/*`): bubble on every student and family page, plus the embedded panel on the family home. Read-only for family and student, writes only the person's own history. L "Loading your conversation...", E intro plus four to five suggestions, X present. English only (the family card says "English or Tieng Viet" but the intro and suggestions are English). Suggestions for family include "Explain this month's invoice" (money, through the model) and "How is my child doing this month?". Shown also to early-band children. AI vs approved: assistant bubbles are plain surface cards; the only AI wording is the footer "AI can make mistakes". Improvement: a small persistent "Assistant (AI)" label on each answer bubble, and for the early and young bands, hide the bubble (age decides form, but a child who cannot read English gets nothing from it).

**FAM-015 AI progress report (family PDF)**: no parent-facing screen. The pipeline (`generate-student-report`, `AIReportDialog`) produces a Family PDF for staff to hand over. Parents therefore see only "the approved level" badge. Improvement without new data: none that is safe; flag for the owner (needs a read screen over `get_my_published_reports`, a server answer that already exists).

**FAM-016 Reception feedback**: QR only. Public, bilingual errors. Never linked from the family app.

**FAM-017 Family hub `/`** (`pages/Index.tsx`): effectively dead for signed-in cold loads. Retire or make the home.

**FAM-018 Consent and privacy controls**: absent. A search of `src` finds "consent" only in staff recorder, voices, audit-clip files and the OAuth page. A parent cannot see or change lesson-recording, voiceprint, photo or video-sharing consent. Flag for the owner; do not invent.

**Notification of change by a parent**: there is no way for a parent to change a name, phone, language or notification preference anywhere (no family settings page).

### 2.3 Auth and account

**AUTH-001 Auth**: sign in, sign up (Student or Family only), forgot, access-card link, student demo behind a disclosure. L yes: the whole form waits behind a full-screen "Loading..." until the `manage-admin-users` `checkAdmins` function answers (`Auth.tsx:193`): on a slow connection a parent sees a spinner before the email field. E n/a, X toasts only (not `role="alert"`). Ivory full. English only, "Join the club", "Start your learning quest today.", "Secure authentication powered by Supabase" on a school page. Password minimum 6. "System setup required / Create First Admin" can render on the public page. Phone: single column, 44 px targets, no Zalo-specific handling. Improvements: (1) paint the form immediately, check admins in the background; (2) Vietnamese beneath headline, labels, buttons; (3) inline errors with `role="alert"`.

**AUTH-002 Reset password**: recovery hash; strength meter; minimum 6; English; Ivory full. **AUTH-003 Claim access**: the parent rescue path; minimum 8; English only; signs in on success. **Password rules differ: 6 (Auth, Reset, ChangePassword) vs 8 (Claim)**; a parent who claims with 8 chars can later change to 6.

**AUTH-004 `/dashboard` router**: redirect by role; a role-less account sees a blank page (a teacher sign-up awaiting roles). Improvement: a "Your account is waiting for the school to set it up" state.

**AUTH-005 OAuth consent**: external agent consent; route name still carries the retired vendor path `/.lovable/oauth/consent`. Ivory full.

**AUTH-006 Account menu**: Appearance, Motion, Sound, Sign out. English only; no language, no password entry, no profile link; identical for a six-year-old and an admin. **AUTH-007 Change password**: a separate labelled button in the header (`Layout.tsx:160`), a shadcn default dialog; holds an unused `currentPassword` state (`ChangePassword.tsx:12`); minimum 6. Improvement: move it into the account menu, remove the dead state, share the password rules with Claim and Reset.

**AUTH-008 Startup guard / loader / route fallback**: `AppLoader` uses `bg-background` and the single word "Loading"; no brand or Vietnamese. **AUTH-009 NotFound**: English; hard reload to `/`. **AUTH-010 OfflineFallback**: replaces the whole app when the browser reports offline, including mid-homework or mid-recording; uses bg-muted, text-xl, shadcn button; English. **AUTH-011 PWA install button**: shown in every family and student header; inside the Zalo in-app browser there is no install prompt and no instruction. **AUTH-012 ErrorBoundary**: bg-background/bg-primary, 40 px buttons (below the 44 px target), English, mentions recorder state to a family user.

---

## 3. Cross-cutting findings

1. **The parent has no navigation** (`Layout.tsx:165` renders `StudentNavBar` for `role === "student"` only; the family header has title, switcher, install, bell, change-password, account menu). Eleven parent-relevant screens depend on typed URLs or on a shared-login child selection.
2. **Two navigation systems, neither complete**: the student rail is a flat 16-label strip on every band at desktop; the family shell has none.
3. **Bilingual coverage is thin where parents live**: Auth, Claim, Reset, Tuition labels, family card, Vocabulary page, UserMenu, ChangePassword, Offline, Error, NotFound are English only. 266 Vietnamese strings exist and ALL are flagged `draft: true`.
4. **AI vs approved is not shown on screen**. The approved parts (daily reports, lesson overviews, approved level, approved work) carry no teacher name, date or "approved" mark. The AI assistant carries a sparkle and a footer. The rule in the brief (praise carries a teacher's name and approved words) is unmet on every screen reviewed.
5. **Dead and orphan code**: `StudentGames.tsx`, ten orphan components (STU-027), the "Learning journey" block, `student_learning_profiles` query, `ChangePassword.currentPassword`, legacy `ivory ? a : b` branches, stale `fx/moments/README.md`, `/student` Ivory entry.
6. **Failure shown as emptiness** (remaining instances): exam reports, tuition, my work, class gallery, resources, student profile ("Loading your profile..." forever).
7. **Demo content shown to real children** (DemoDashboard with fake ranks, WelcomeTour copy "Compete...").
8. **Shared login assumption**: `SrsReviewDeck`, `StudentResources` fall back to `students.linked_user_id`; a family login or shared tablet gets nothing.
9. **Phone**: only the kid recorder knows about the Zalo browser. No other screen has an in-app-browser note (install, camera, file upload for homework photos are the risky ones). `OfflineFallback` can destroy work in progress.
10. **Legacy colour** (raw palette or legacy shadcn tokens) remains in: analytics modal and its four tabs (about 100 hits), HomeworkDetailDialog, HomeworkSubmission, Wallet modals, announcements, ErrorBoundary, OfflineFallback, AppLoader, PWAInstallButton, NotificationBell/AssistantChat dead branches, Layout staff sidebar branches (not student/family).

---

## 4. Proposed implementation packages (disjoint file lists, ordered by value)

Order by value to children and parents. Package IDs: S = student, F = family, A = auth.

### F1 (highest value). Parent navigation and the child's evidence page
Owns: `pages/FamilyDashboard.tsx`, `components/family/*` (new `FamilyNavBar.tsx`, new `ChildEvidence.tsx` if a per-child view is made from `ChildMore`), `components/student/PointsHistoryDialog.tsx`, `pages/Index.tsx` (retire the hub or point to the home), `components/student/TuitionCard.tsx`, `components/student/AssignmentsList.tsx`.
Does: a parent nav (Home, Class reports, Homework, Schedule, Tuition) over routes that exist; per-child attendance and points strips; approved notes with name and date; the assistant behind a button. No new queries except adding a column to selects the page already makes.
Needs lead: mount in `Layout.tsx`, route in `App.tsx`.

### S1. Student shell and nav
Owns: `components/student/StudentNavBar.tsx`, `home/GrownUps.tsx`, `home/MeLinks.tsx`, `band/LookChoice.tsx`, `band/Bi.tsx`.
Does: desktop rail grouped (primary + More), Look/Pip/Vietnamese moved into Me and Grown-ups, per-band overflow check at 375 and 1280, picture labels for early.

### S2. Student home, onboarding and clean-up
Owns: `pages/StudentDashboard.tsx`, `home/BandHome.tsx`, `home/{Early,Young,Junior,Teen}Home.tsx`, `home/NextThing.tsx`, `home/FinishState.tsx`, `DemoDashboard.tsx`, `WelcomeTour.tsx`, `InactiveStudentLanding.tsx`, `ClassCatalog.tsx`, `AchievementBadges.tsx`, `ProfileShareCard.tsx`, `HowToEarnXP.tsx`, `MonitorStatusCard.tsx`, `DailyChallengesCard.tsx`, and the deletions (`StudentGames.tsx`, `nova/HeroCommandDeck.tsx`, `NovaStatCard.tsx`, `QuickActionDock.tsx`, `SectionHeading.tsx`, `DailyStreakCard.tsx`, `WeeklyProgressCard.tsx`, `QuestCard.tsx`, `CelebrationOverlay.tsx`, `components/quest/ActionCard.tsx`, `StatTile.tsx`).
Does: profile-failure retry, demo without ranks, tour without competition, band-aware badges shelf, one homework call.

### S3. Student "doing" pages
Owns: `pages/StudentAssignments.tsx`, `components/student/homework/*`, `HomeworkDetailDialog.tsx`, `HomeworkSubmission.tsx`, `HandInMoment.tsx`, `GradeMoment.tsx`, `GradeCelebration.tsx`, `SubmitCheckmark.tsx`, `pages/StudentRecord.tsx`, `pages/StudentDefendLevel.tsx`, `pages/Vocabulary.tsx`, `components/vocabulary/*`, `SrsReviewDeck.tsx`, `lib/studentHomework.ts`.
Does: Ivory tokens for the dialog and form, teacher name on graded work, SRS by selected child, vocabulary page bands and Vietnamese, Record page Zalo note and one-pass loading. `components/video-homework/*` stays with its owning agent.

### S4. Student "looking" pages and analytics
Owns: `pages/StudentLessons.tsx`, `StudentLessonDetail.tsx`, `StudentLessonReports.tsx`, `components/student/LessonReports.tsx`, `components/student/lessons/*`, `pages/StudentMyWork.tsx`, `StudentClassGallery.tsx`, `StudentVideos.tsx`, `StudentJournal.tsx`, `StudentResources.tsx`, `StudentPictureReader.tsx`, `components/student/walls/*`, `MyWorkGallery.tsx`, `ClassWorkGallery.tsx`, `StudentAnalyticsModal.tsx`, `analytics/*`, `StudentScheduleCalendar.tsx`, `StudentClassLeaderboard.tsx`, `LevelProgressRing.tsx`, `StudentWallet.tsx`, `DepositModal.tsx`, `WithdrawModal.tsx`, `StudentLedger.tsx`, `components/exam-reports/StudentExamReportsTab.tsx`.
Does: error states, teacher name and date on approved content, lesson strip above reports (also read by parents), band by `?student=`, analytics recolour to Ivory.

### F2. Family reading surfaces
Owns: `pages/Tuition.tsx` (reading view only, coordinate with A3 for figures and hooks `useStudentMonthFinance`, `tuitionStatus`), `components/family/tuition/*`, `pages/ParentVideos.tsx`, `pages/ReceptionFeedback.tsx`, `lib/copy/familyTuition.ts`.
Does: tuition error vs empty, labels through `TuitionBi`, Vietnamese beneath on the parent video page, invitation link to feedback after a milestone.

### F3. Family shell: child selection, notifications, announcements, assistant
Owns: `components/ProfilePicker.tsx`, `ProfileSwitcher.tsx`, `NotificationBell.tsx`, `components/announcements/*`, `hooks/useAnnouncements.ts`, `components/chat/AssistantChat.tsx`, `AssistantLauncher.tsx`, `ProposalCard.tsx` (the chat is also used by teacher and admin; its owner must agree), `hooks/useShellQueries.ts`.
Does: no blocking picker on the family home, no DOB on the picker, family notification routing, AI label on assistant answers, announcement recolour.

### A1. Auth and account
Owns: `pages/Auth.tsx`, `ResetPassword.tsx`, `ClaimAccess.tsx`, `OAuthConsent.tsx`, `Dashboard.tsx`, `NotFound.tsx`, `components/auth/ChangePassword.tsx`, `StartupGuard.tsx`, `AppLoader.tsx`, `RouteFallback.tsx`, `OfflineFallback.tsx`, `ErrorBoundary.tsx`, `PWAInstallButton.tsx`, `lib/oauth-return-path.ts`.
Does: instant form paint, Vietnamese beneath, one password rule, in-app-browser notice (Zalo, Facebook) with an "open in browser" line, branded loader and offline screens that do not discard work, role-less account state.

### Shared files several packages would touch (lead edits only)
`components/Layout.tsx` (F1 family nav, S1 student nav mount, A1 header buttons), `App.tsx` (new routes, picker mount), `components/theme/UserMenu.tsx` (A1 language and password, F3 sound/notification prefs), `lib/copy/student.ts` and `lib/copy/family.ts` (S1-S4, F1-F3, A1), `components/student/nova/ivory.ts` (S2-S4), `hooks/useAgeBand.tsx` and `lib/ageBand.ts` (S1, S4, F1 for `?student=`), `lib/ivoryScope.ts`, `components/ui/{card,dialog,button,badge}.tsx` (every package), `tailwind.config.ts` and `index.css` tokens, `contexts/StudentProfileContext.tsx` (S3, F3), `components/fx/*` (every package; owned by the motion agent).
