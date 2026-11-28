# R1-STUDENT-PAGES: independent review of STU-DOING and STU-LOOKING (student pages other than the home)

Reviewed: `aurelia/stu-doing` (diff from `dbb49f55`) and `aurelia/stu-looking` (diff from `3469247a`), both merged into the current head (`ba64bcf6`); files read as they are at the tip. Eighteen screenshots in `scratchpad/aurelia/review/w/` and the baselines `student-homework-1280.png`, `student-lessons-1280.png` and `student-defend-1280.png`. Motion is judged from code, not seen (the screenshots force reduced motion). No database or network service was queried.

## 1. Verdicts

- (1) Homework: list, detail and hand-in, graded moment: **70.6/100 - NEEDS REFINEMENT**
- (2) Defend My Level, Record my video, vocabulary review: **69/100 - NEEDS REFINEMENT**
- (3) Lessons, a lesson, class reports: **69/100 - NEEDS REFINEMENT**
- (4) My work, class gallery, videos, resources, journal, schedule tab, analytics pop-up: **58/100 - NEEDS REFINEMENT**
- (5) Not in a class (inactive landing, not-yet-enrolled demo): **73.4/100 - NEEDS REFINEMENT**

None reaches 90, and every interface has categories under 4.

## 2. Scoring

### 2.1 Homework

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Calmer than the baseline (no "Late" pill, no stat strip), but the layout is the baseline's almost card for card. A single "Waiting for you" card leaves half the row empty (s-homework-1280.png, y 410-630). The streak card at the foot still shows the 💤 emoji in every band. |
| Information hierarchy and usability | 15 | 4 | 12 | One header sentence, tabs with counts, the first open item gets the one brass button. When the first item is overdue, the sentence drops the due phrase and the child is not told that something is due tomorrow ("7 things are open.", s-homework-1280.png y 229). |
| Animation and interaction (from code) | 15 | 4 | 12 | Page entrance once, `pressClass`, `Disclosure` for older work. The hand-in moment fires only from `onSuccess` (HomeworkSubmission.tsx:214). The grade moment's gate is unchanged. |
| Functional completeness | 15 | 3 | 9 | The page's own Calendar tab still says red "Late" (AssignmentCalendar.tsx:126,150,251,352-364). The failed hand-in is handled well. |
| Navigation and discoverability | 10 | 4 | 8 | To do / Done / Calendar tabs. Older work sits behind a disclosure. Early: one card plus "Grown-ups". |
| Responsive behaviour | 8 | 4 | 6.4 | 375 px stacks cleanly with no overflow (s-homework-375.png). The early phone is clean, with a large empty lower half (s-homework-early-375.png). |
| Accessibility | 7 | 3 | 4.2 | A status live region on send and `role="alert"` on failure are good. "Due tomorrow" carries a warning-triangle icon. The failed-read panel is the page's only red. |
| Performance | 5 | 4 | 4 | No new queries. The hand-in still calls `get_student_homeworks` twice (lines 109 and 146), as before. |
| Design consistency | 5 | 3 | 3 | Two button recipes (`SECONDARY` in HomeworkSubmission.tsx:32, `BUTTON_SECONDARY` in HomeworkView). The streak card is in the old voice ("Legendary streak! You're unstoppable!"). |
| **Total** | | | **70.6** | |

### 2.2 Defend My Level, Record my video, vocabulary review

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | The medal hero is handsome. On the record page, the "With your teacher / Đã gửi cô giáo" pill wraps to two lines inside a pill (s-record-1280.png, y 740-797). The SRS card is a small island on an empty page (s-srs-1280.png). |
| Information hierarchy and usability | 15 | 3 | 9 | The hero says "Your teacher hasn't recorded a level for you yet" while the next line says "Level you're defending: B1" (s-defend-1280.png, y 388-552): two answers to "what is my level". |
| Animation and interaction (from code) | 15 | 4 | 12 | The stage entrance follows `useMotionLevel` (StudentDefendLevel.tsx:394). The SRS turn has Calm and Off branches. |
| Functional completeness | 15 | 3 | 9 | Defend has an honest failed state and bounded sends. The SRS deck's failed read still reads as "nothing to review", and a failed account lookup reads as "no account" (SrsReviewDeck.tsx:122-143). |
| Navigation and discoverability | 10 | 4 | 8 | One video to record still opens the recorder directly. The vocabulary tabs are unchanged in function. |
| Responsive behaviour | 8 | 4 | 6.4 | Not shown at 375. Judged from code: `flex-col sm:flex-row` hero, sheet dialogs. |
| Accessibility | 7 | 4 | 5.6 | The send status is in a live region, the medal is `aria-hidden` with the text beside it, and the stage count is in words. |
| Performance | 5 | 4 | 4 | Nothing new. |
| Design consistency | 5 | 3 | 3 | "defense" and "defence" on one screen ("A defense test is waiting", "Start my defence"). |
| **Total** | | | **69** | |

### 2.3 Lessons, a lesson, class reports

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The timeline and the reading-width lesson article are the best pages in this set (s-lessons-1280.png, s-lesson-1280.png). |
| Information hierarchy and usability | 15 | 3 | 9 | The class report, on the child's own page, speaks to a parent: "YOUR CHILD TODAY", "Ask your child", "Tips for home" (s-reports-1280.png y 1125, 1617, 1744). The homework due date is raw ISO ("due 2026-12-01", y 1920). |
| Animation and interaction (from code) | 15 | 4 | 12 | `Carry` kept on the lesson title, and the lightbox only cross-fades. |
| Functional completeness | 15 | 2 | 6 | The new ErrorStates are mostly unreachable: the reads drop `error` and return `[]` (StudentLessons.tsx:46-64, StudentLessonDetail.tsx:48-120). A model-written line is shown as "Your teacher says" (finding 1). |
| Navigation and discoverability | 10 | 4 | 8 | "Daily class reports →" from the lessons page; "All lessons" back link. |
| Responsive behaviour | 8 | 4 | 6.4 | s-lesson-375.png reads well. The stat row stacks. The eyebrow wraps over two lines. |
| Accessibility | 7 | 4 | 5.6 | sr-only "You said:" / "Better:" on corrections. Attendance chip in icon plus word plus Vietnamese. |
| Performance | 5 | 3 | 3 | The lesson page does a student lookup, the overview and five reads sequentially before a signed URL per resource; signed URLs are re-requested on every refetch. |
| Design consistency | 5 | 3 | 3 | "p.pp. 42-43" and "p.set 4": the code always prefixes "p." to a value that may already say "pp." (StudentLessons.tsx:128, LessonOverviewsCard.tsx:113, StudentLessonDetail.tsx:226). This is partly the fixture's fault, but the code should not assume. |
| **Total** | | | **69** | |

### 2.4 My work, gallery, videos, resources, journal, schedule tab, analytics pop-up

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | My Work: the Share buttons sit at three different heights in one row, and the badges mix "GENERAL" / "LINK" capitals with "Homework" (s-mywork-1280.png y 681-760). Resources: a full-strength navy button on every row, three primaries (s-resources-1280.png). Schedule: a boxed card with its own h1 instead of the PageHeader every other page uses, and a smoothed line that invents values between days (s-schedule-1280.png y 1500-1660). |
| Information hierarchy and usability | 15 | 3 | 9 | The gallery and the videos are clear. The schedule's two most prominent figures are streak counts, not the next class. |
| Animation and interaction (from code) | 15 | 3 | 9 | The analytics pop-up still staggers five framer entrances from 0.2 to 0.5 s with no Calm / Off handling (StudentAnalyticsModal.tsx:131-195). Only the OS reduced-motion setting is respected, through Layout's `MotionConfig`. |
| Functional completeness | 15 | 2 | 6 | The rank badge "#1 CHAMPION / #2 ELITE / #3 WARRIOR / #N" sits on every classmate's pop-up (StudentAnalyticsModal.tsx:50-56). My Work and the schedule drop read errors, so the new ErrorStates never show. Absent is invisible on the schedule (only Present is read). |
| Navigation and discoverability | 10 | 4 | 8 | The resources search has a live count, and class chips appear only when useful. |
| Responsive behaviour | 8 | 3 | 4.8 | No 375 px shots for these pages. The schedule's seven 150 px cells and the analytics tab bar of icons only below `sm` cannot be verified. |
| Accessibility | 7 | 3 | 4.2 | The lightbox is right (Radix, arrows, focus return). The analytics tabs are icon-only below `sm` with no aria-label on the triggers (StudentAnalyticsModal.tsx:236-251). |
| Performance | 5 | 3 | 3 | The schedule fires seven queries per month change, including an unfiltered `homework_submissions` for the student (all time). |
| Design consistency | 5 | 2 | 2 | Four bilingual-line components now do the same job: `band/Bi`, `looking/LkText`, `lessons/BiText`, `walls/BiText`. The analytics header still uses shadcn `Badge`, and the inactive and demo pages use shadcn `Card`. |
| **Total** | | | **58** | |

### 2.5 Not in a class (inactive landing and demo)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Inactive: the two class cards have different heights, so the "Request to Join" buttons sit at different heights, and the third column is empty (s-inactive-1280.png y 960-1027). The demo's join cards are squeezed into half the width, so the book pills wrap to two lines (s-demo-1280.png). |
| Information hierarchy and usability | 15 | 4 | 12 | Each page says plainly what will happen and offers one path ("Choose a class", "Request to Join"). |
| Animation and interaction (from code) | 15 | 4 | 12 | The entrance follows the motion level (InactiveStudentLanding.tsx:48-53). |
| Functional completeness | 15 | 4 | 12 | Level and XP come only from an answered read. Money sits behind Grown-ups for the younger bands; teens get Payments. |
| Navigation and discoverability | 10 | 4 | 8 | Three tiles plus the catalogue. |
| Responsive behaviour | 8 | 3 | 4.8 | Not shown at 375. |
| Accessibility | 7 | 4 | 5.6 | h1 and h2 order is right, the tiles are links with focus rings, and the tour has Skip. |
| Performance | 5 | 4 | 4 | Unchanged reads. |
| Design consistency | 5 | 3 | 3 | shadcn `Card` here and `Surface` elsewhere. The teen sees the XP ring and an "LV 4" pill, where G5 asks for CEFR and trend for teens. |
| **Total** | | | **73.4** | |

## 3. Findings (most severe first)

1. **[Blocker] A model-written line is shown to the child as "Your teacher says", beside a machine-made "share of class talk"** - StudentLessonDetail.tsx:254-270 renders `transcript_speaker_metrics.teacher_feedback`, `contribution`, `recommendation`, `utterance_count`, `questions_asked` and `participation_share`.
   - **Where they come from.** analyze-transcript writes all of them from the model's answer (supabase/functions/analyze-transcript/index.ts:404-408 and 762-774: `teacher_feedback: keep?.teacher_feedback ?? ai.teacher_feedback`).
   - **Who sees it.** Only the child's own login: the page looks the student up by `linked_user_id`, and the RLS policy is `students_read_own_tsm`. A teacher's link of the speaker row gates it (migration 20261117100000).
   - **History.** It existed before this project (`git show a553c4d7:src/pages/StudentLessonDetail.tsx` lines 254-276, which had "of class talk" and "Your teacher says"). STU-LOOKING carried it forward and made it bigger (a StatRow hero figure). Only the early band hides the share.
   - **Why it matters.** It breaks brief E8 and I1 #6 ("no generic or machine-made praise presented as a teacher's"). A per-child talk share derived from a machine transcript is the kind of figure AGENTS.md keeps from children and families in the Lark and class-report rules.
   - **Fix.** Relabel the block "From the lesson recording, checked by your teacher", or show `teacher_feedback` only when a teacher-edited flag exists. Hide "Share of class talk" (and, pending the owner, "Times you spoke") for every band until the owner rules.
   - **File:** `src/pages/StudentLessonDetail.tsx`.

2. **[Blocker] The child's homework Calendar tab says red "Late"** - AssignmentCalendar.tsx:126 (`return "late"` for a student), :150 `bg-hec-danger` dot, :251 legend "Late", :352-364 `StatusBadge tone="danger"` "Late".
   - **Where it shows.** HomeworkView.tsx:230 renders it as the third tab of the rebuilt page.
   - **Why it matters.** It breaks the owner's ruling (G2, J1) on the very page whose fix was "no red, no late in any band". Verification (b) fails.
   - **Fix.** For `role === "student"`, map the overdue state to neutral "To do", drop the danger dot and the "Late" legend entry, and keep "Due today" as warn. Staff roles stay as they are.
   - **File:** `src/components/assignments/AssignmentCalendar.tsx` (owner of that file, or the lead).

3. **[Major] "Failed read" is still indistinguishable from "empty" on most "looking" pages, contrary to the status file** - supabase-js returns `{ data: null, error }` and does not throw, yet these queryFns destructure only `data`:
   - StudentLessons.tsx:46-64
   - LessonOverviewsCard.tsx:35-50
   - StudentLessonDetail.tsx:48-120 (all six sub-reads)
   - MyWorkGallery.tsx:201-221 (student, work, shares, homework)
   - StudentScheduleCalendar.tsx:31-90 (enrollments and seven sub-reads)
   - QuestLogTab.tsx:105-125 (attendance becomes 0 / 0 / 0)
   - SrsReviewDeck.tsx:122-143

   The new ErrorStates therefore appear only on a thrown exception. A failed read draws "No lessons yet", "nothing yet", an empty calendar, or "0 Absent". The fix: in each queryFn, `const { data, error } = ...; if (error) throw error;` for the main read and every sub-read whose absence would change what is drawn. Files as listed.

4. **[Major] Rank titles and school ranks reach children** - StudentAnalyticsModal.tsx:50-56 prints "#1 CHAMPION", "#2 ELITE", "#3 WARRIOR" or "#17" on the avatar of any classmate (and of the child) in every band. StudentClassLeaderboard.tsx:88-92 prints "38th of 40 in the whole school" for the child's own row in every band.
   - **Why it matters.** G1 forbids ranks for early, allows no rank number outside the top three for young, and says a last-place junior sees only themselves and the one above. Teens get no child titles. I4 forbids showing a child as last.
   - **Fix.** Remove `getRankBadge` and `getRankGlow` from the pop-up. Show the school line only for teen and junior, and only when `rank <= of / 2`, or reword it as their own gain.
   - **Files:** `src/components/student/StudentAnalyticsModal.tsx`, `src/components/student/StudentClassLeaderboard.tsx`.

5. **[Major] The class report on the child's page is addressed to a parent** - LessonReports.tsx:282, 327 and 336 ("Your child today", "Tips for home", "Ask your child"), plus "Your child's work" alt text at :294-295, rendered at `/student/lesson-reports` (s-reports-1280.png).
   - **Fix.** Add an `audience: "child" | "family"` prop. For the child: "You today" / "Em hôm nay", "Practise at home", "Questions to talk about". Keep the family wording for family logins.
   - **File:** `src/components/student/LessonReports.tsx`.

6. **[Major] The Defend hero contradicts the line beneath it** - s-defend-1280.png: "Your teacher hasn't recorded a level for you yet" above "Level you're defending: B1". The hero reads only `current_level` (`cefr_assessments`), while the level the admin set lives on the claim.
   - **Why it matters.** A child cannot tell what their level is.
   - **Fix.** When `currentLevel` is null and `claim` exists, the hero shows `claim.claimed_level` with "Your teacher set this level for you to defend" (no invented date). Keep "not recorded" only when there is no claim either.
   - **File:** `src/pages/StudentDefendLevel.tsx` (hero block after line 330).

7. **[Major] The homework streak card on the rebuilt page keeps emoji, exclamation marks and "on time" pressure in every band, teen included** - HomeworkStreakCard.tsx:80-95 (💤 🔥 💎 🏆, "Legendary streak! You're unstoppable!", "Submit on time to start a streak!"). It is rendered by HomeworkView.tsx:241 and visible in s-homework-1280.png y 1580-1700.
   - **Fix.** Lucide icon or none, one plain sentence ("Best: 4 in a row"), no emoji for any band (the teen rule), at most one exclamation per screen. Hide it for early (G2 forbids streak numbers).
   - **File:** `src/components/student/HomeworkStreakCard.tsx`.

8. **[Major] Vocabulary: a failed read still says "nothing to review" or "no account"** - SrsReviewDeck.tsx:122-126 (student lookup drops `error`, so `null` becomes the no-account line) and :132-143 (cards read drops `error`, so `[]` becomes the finish state). The builder reported this.
   - **Fix.** Throw on `error` in both queryFns, and before the no-account branch add `if (idError || cardsError) return <ErrorState ... onRetry={refetch} />` in the child's words.
   - **File:** `src/components/student/SrsReviewDeck.tsx`.

9. **[Major] Vietnamese is missing on the lesson page for the two younger bands** - StudentLessonDetail.tsx section titles are hard-coded English ("What we did", "How you did", "Points this lesson", "Practice these", "Your work from this lesson"; Bi count 2 in the whole file). The analytics tabs and the schedule popover are the same.
   - **Fix.** Route them through `studentCopy` with `Bi`.
   - **Files:** `src/pages/StudentLessonDetail.tsx`, `src/components/student/StudentScheduleCalendar.tsx`.

10. **[Minor] Absent is invisible on the schedule** - StudentScheduleCalendar.tsx:58-62 reads only `status = 'Present'`. An absent lesson and an unmarked one both look like a plain sunken cell with no word (s-schedule-1280.png cell 11).
    - **Fix.** Read all marks. Show Absent in danger with its word, and Excused neutral.

11. **[Minor] Streak numbers on the schedule in every band** - StudentScheduleCalendar.tsx:263-270. G2 forbids streak numbers for early.
    - **Fix.** Hide them for early.

12. **[Minor] The per-day XP chart uses `type="monotone"`** - StudentScheduleCalendar.tsx:445. It draws curves through days with no XP.
    - **Fix.** Use bars, or `type="linear"`.

13. **[Minor] Resources: every row's action is a full primary button** - ResourceRow.tsx:32.
    - **Fix.** Make them secondary.

14. **[Minor] My Work: action buttons float at content height and the badge casing is mixed** - The buttons should align to the card foot (`mt-auto` in a flex column), and the workflow labels need one casing (MyWorkGallery.tsx).

15. **[Minor] After a first successful hand-in, the form stays enabled with the same text until the refetch lands** - A second tap upserts without `id` and hits `UNIQUE(homework_id, student_id)`, showing "We couldn't send" for work that was sent (HomeworkSubmission.tsx:152, 214-224).
    - **Fix.** Clear `submissionText` in `onSuccess`, or keep the button disabled while `isSuccess` and not yet refetched.

16. **[Minor] The early-bird toast still carries 🌅 for teens** - HomeworkSubmission.tsx:210.
    - **Fix.** Drop the emoji.

17. **[Minor] Analytics motion ignores Calm and Off** - StudentAnalyticsModal.tsx:131-195.
    - **Fix.** Use `useMotionLevel` as the inactive landing does.

18. **[Minor] Analytics tab triggers have no accessible name below `sm`** - StudentAnalyticsModal.tsx:236-251.
    - **Fix.** Add `aria-label`s.

19. **[Minor] "p." prefix doubled** - The code shows "p.pp. 42-43". Prefix "p." only when `pages` starts with a digit (three files listed in 2.3).

20. **[Minor] Raw ISO due date in class reports** - LessonReports.tsx:354.
    - **Fix.** Format it with `shortDate`.

21. **[Minor] "Due tomorrow" uses a warning-triangle icon** - A heads-up should not look like an alert.
    - **Fix.** Use the clock or calendar icon with the warn tint.

22. **[Minor] Four parallel bilingual components** - `Bi`, `LkText`, `lessons/BiText`, `walls/BiText`.
    - **Fix.** Fold them into `Bi` with an `always` prop. Also delete the orphan `src/components/student/lessons/Rise.tsx`.

23. **[Minor] A gallery with no child selected loads forever** - ClassWorkGallery.tsx:115 renders the skeleton while `!studentId`.
    - **Fix.** Show the "pick a child" EmptyState, as StudentVideos does.

## 4. Verified in code (a-j)

**a. Hand-in: YES, with one caveat.**
- The mutation body (`files.upload("homework", submissions/<hw>/<student>/<ts>-<name>)`, the 5 MB checks, the upsert columns, the `early_submission_rewards` + `point_transactions` points call) is unchanged except the removal of a whitespace line (`git diff dbb49f55 aurelia/stu-doing -- HomeworkSubmission.tsx`).
- `HandInMoment` shows only from `onSuccess` (line 214-216).
- A failure keeps `submissionText` and `file` (cleared only on success), shows `role="alert"` with Try again, which calls the same `uploadMutation.mutate()`.
- The send button is disabled while pending, and the retry button is hidden while sending.
- Caveat: finding 15. After success, a second tap is possible until the refetch lands (the database's unique key prevents a second row, but the child sees a false failure).

**b. Homework list: PARTLY.**
- The groups are used exactly as `groupHomework` returns them (StudentAssignments.tsx:48-56 to HomeworkView.tsx:182-226, no re-sort).
- A failed read cannot show "All done": `isError` returns before tabs, and `fetchStudentHomework` throws.
- The card and dialog have no red or "late".
- BUT the Calendar tab of the same page says red "Late" (finding 2).
- The grep of the student tree for late / missed / missing / overdue finds only code identifiers and attendance, apart from AssignmentCalendar.
- Attendance keeps Absent red with its word in LessonReports.tsx:157-158 and QuestLogTab.tsx:161. On the schedule tab, Absent is not shown at all (finding 10).

**c. Graded work: YES for homework.**
- The grade and words come from `homework_submissions.grade / teacher_feedback / graded_at` (a teacher's grading).
- No `student_work_ai_drafts`, `video_analyses` or draft table is read.
- No teacher name is shown; the date only when `graded_at` exists.
- The class-teacher read in HomeworkDetailDialog.tsx:78-87 feeds only the PDF (falls back to "Unknown"; document content).
- The lesson page is the exception (finding 1).

**d. Defend My Level: YES.**
- The page reads only `get_state` for a child. The server sends `current_level` / `approved_level` / `teacher_level` from approved `cefr_assessments` only, `childTest` with `result: null`, counted `summary`, and `childStandardized` (cefr-defense/index.ts:355-390, 750-806).
- `case` and the audit are staff-only.
- "Start" conditions are identical (`!activeTest && defense?.open`; disabled while pending; the server's conditional update stops a double start).
- Every send goes through `within()` (15 s auth, 180 s invoke), so nothing spins forever.

**e. Classmates: PARTLY.**
- The gallery (`class_work_gallery` RPC) shows name, title and date. The video wall is unchanged (`get_class_video_wall`): name, title, date and hearts.
- The pop-up's tabs hide for a classmate when the `students` row is unreadable (`detailsPrivate`).
- BUT the pop-up header gives every classmate a rank badge "#N" / "CHAMPION" (finding 4). If the access check errors, the tabs open (`if (error) return true`) and rely on RLS and the RPC guards (get_student_homeworks checks the caller; pre-existing).
- No scores or notes of another child were found.

**f. Lesson page speaking figure.** Exactly what the page shows, and to whom:
- **Fields.** "Times you spoke" (`utterance_count`), "Questions asked" (`questions_asked`), and "Share of class talk" (`participation_share` × 100 %, hidden for early). Under them: `contribution`, then `teacher_feedback` under the label "Your teacher says", then `recommendation` as "Try next".
- **Source.** All from `transcript_speaker_metrics`, the child's own row (`student_id` = the child, `transcript_id` = the overview's), written by analyze-transcript from the model's answer.
- **Who sees it.** Only a login with `students.linked_user_id`, so the child, not a parent.
- **History.** It existed before this project (`a553c4d7` lines 254-276).
- **Lark seconds.** None on any page here.
- **Class reports.** `LessonReportView` carries no per-child speaking figure. The "+8 points" chip is points.
- Owner to rule; see finding 1.

**g. Vocabulary.**
- Teacher behaviours are kept: `ClassSelectorModal`, `WordExplorer`, `VocabularyIndex`, `VocabularyPractice`, `SrsReviewDeck` and the same `useVocabularyStore` calls (diff of pages/Vocabulary.tsx).
- The deck's lookup is still `students.linked_user_id = user.id` (SrsReviewDeck.tsx:122-126), unchanged.
- Confirmed: a failed cards read returns `data || []` with `error` dropped, so the child sees the "nothing today" finish. A failed lookup reads as "no account".
- Fix: finding 8.

**h. Reads that changed or now throw.**

| Read | Throws now? | Failed tells from empty? |
|---|---|---|
| `class_work_gallery` RPC | Yes | Yes |
| `get_lesson_reports_for_student` | Yes | Yes |
| StudentVideos `enrollments` | Yes | Yes |
| StudentExamReportsTab | Yes | Yes |
| Radar / Heatmap / PointHistory tabs | Yes | Yes |
| QuestLog missions | Yes | Yes |
| StudentRecord (`fetchStudentHomework` + video RPC) | Yes | Yes |
| Homework list | Yes | Yes |
| Defend `get_state` | Yes | Yes |
| Resources hook | Not verified | Not verified |
| StudentLessons | No | No |
| LessonOverviewsCard | No | No |
| StudentLessonDetail (all sub-reads) | No | No |
| MyWorkGallery | No | No |
| StudentScheduleCalendar | No | No |
| QuestLog attendance | No | No (0 / 0 / 0) |
| SrsReviewDeck (both) | No | No |

The resources hook is in `useStudentResources`, which was not changed. No query's columns or filters changed except added error checks.

**i. Bands, keyboard and image boxes: PARTLY.**
- Vietnamese beneath for early and young: page headers yes (Bi / BiText / LkText), the homework list and dialog yes, the record page yes, Defend through `ViBeneath`. The lesson page sections, the analytics pop-up and the schedule popover are English only (finding 9).
- Teens: no emoji in the rebuilt components, but the streak card (finding 7) and the early-bird toast (finding 16) carry emoji. No confetti added. Child titles: "CHAMPION / ELITE / WARRIOR" in the pop-up (finding 4); level titles follow `levelTitleFor`.
- The lightbox (Radix: trap, Escape, focus return, arrow keys) and the homework dialog / sheet (Radix) are keyboard operable.
- Picture tiles keep a 4:3 `MediaBox` while loading, and a broken image says so in words.
- The ARASAAC `ATTRIBUTION` line is kept (StudentPictureReader.tsx:78).

**j. Inactive and demo: YES.**
- No made-up number, rank or medal: level and XP only from an answered `student_points_summary`, and DemoDashboard draws no table.
- No guilt or competition wording.
- Tuition: a "Payments" tile only for teen, "Grown-ups" for the younger bands (InactiveStudentLanding.tsx:67-72), as the owner ruled.

## 5. Visual review across bands

- **Same product as the home?** Mostly. The serif titles, ivory surfaces, brass single action and timeline belong together. The schedule tab (boxed card, own h1), the analytics pop-up (shadcn tabs and badge, sparkles) and the inactive and demo cards (shadcn `Card`) look like the previous product.
- **Is the homework list calm and motivating?** Calm, yes. Motivating, barely: it is the baseline's grid with softer badges, and the old streak card closes it.
- **Is a lesson a pleasure to read?** Yes, the best page here. One flaw: the summary paragraph is limited to about 480 px while every other block runs the full article width (s-lesson-1280.png y 380-410), so the measure jumps.
- **Galleries:** tidy tiles with fixed ratios. My Work's action rows are ragged.
- **Empty and failed states:** worded for a child where they can appear ("Check the internet and try again. Your homework is still safe."). Many cannot appear (finding 3).
- **375 px:** homework and lesson are clean, with no overflow. The other pages were not shown at 375.

## 6. Genuinely good, keep it

- The hand-in flow: the moment only after the server, the failure block in words with the same send as Try again, the work kept, the live region.
- `homeworkLook.ts`'s calm state model, and the early band's one-card homework with Listen and Vietnamese.
- Defend My Level's bounded sends, answers kept on the device, server-filtered child view, and a failed read that no longer says "no level".
- The lesson page as one reading-width article. The lessons timeline with `Carry`.
- The lightbox and `MediaBox` / `FadeImage`.
- The attendance chip in icon plus English plus Vietnamese, with Absent red and named.

## 7. Could not judge

- Motion as seen. Motion was judged from code only.
- Dark mode: no dark screenshots.
- 375 px for Defend, Record, Vocabulary, My Work, Gallery, Videos, Resources, Journal, Schedule, the analytics pop-up, Inactive and Demo.
- Which band each 1280 shot used. I inferred it from the menu (Tuition means teen; Grown-ups means a younger band).
- The journal and picture reader: no screenshots.
- Whether `participation_share` and the model-written lines were ever edited by a teacher: that needs data, which this review does not read.
