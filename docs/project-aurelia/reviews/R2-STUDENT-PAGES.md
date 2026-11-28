# R2-STUDENT-PAGES: second independent review of the student pages other than the home

Reviewed at HEAD `d6a3f30e` (integration branch). Code read: the corrective round `51889cfa..4cb5ba2e` (merged as `8036647b`), the lead's `4da6537d` (level estimate removed from the lesson page) and `6bfab7b8` (early-submission bonus no longer promised), and the packages against `a553c4d7`. Nineteen screenshots in `scratchpad/aurelia/review/r5/` (made-up data, reduced motion forced). Motion is judged from code, not seen. No database, network service, type-check or test run was used. The band of each 1280 shot is inferred from the menu: "Tuition" means teen, "Grown-ups" means a younger band.

## 1. Verdicts

- (1) Homework: list, detail and hand-in, calendar tab: **70.6/100 - NEEDS REFINEMENT**
- (2) Defend My Level, Record my video, vocabulary review: **73.4/100 - NEEDS REFINEMENT**
- (3) Lessons, a lesson, class reports: **78/100 - NEEDS REFINEMENT**
- (4) My work, class gallery, videos, resources, journal, schedule tab, analytics pop-up: **68.4/100 - NEEDS REFINEMENT**
- (5) Not in a class (inactive landing, not-yet-enrolled demo): **73.4/100 - NEEDS REFINEMENT**

None reaches 90, and every interface has categories under 4. The round fixed most of what R1 named, and fixed it well: the R1 blocker on the lesson page, the red "Late" on the calendar tab, the silent failed reads, the rank titles, the child-addressed class report and the Defend hero contradiction. It did not touch layout, so craft scores mostly stand still. It also left one untrue reward on screen: the homework streak card still promises "+N XP".

## 2. Scoring

### 2.1 Homework

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | The layout is unchanged since R1. One "Waiting for you" card still leaves half the row empty (s-homework-1280.png y 410-630). The streak card is now calm, with no emoji. |
| Information hierarchy and usability | 15 | 4 | 12 | One header sentence, tabs with counts, one brass action. When the first item is past due, the sentence still drops "due tomorrow" ("7 things are open.", y 229). |
| Animation and interaction (from code) | 15 | 4 | 12 | Hand-in moment only on `onSuccess` (HomeworkSubmission.tsx:221-232). Press and disclosure come from the shared kit. |
| Functional completeness | 15 | 3 | 9 | The red Late is gone and the double send is locked. But the streak card prints "+5/+7/+10/+15 XP" that no code ever records (finding M1). |
| Navigation and discoverability | 10 | 4 | 8 | To do / Done / Calendar. The early band gets one card plus "Grown-ups" (s-homework-early-375.png). |
| Responsive behaviour | 8 | 4 | 6.4 | 375 px stacks cleanly with no overflow (s-homework-375.png, s-homework-early-375.png). |
| Accessibility | 7 | 3 | 4.2 | Live region and `role="alert"` on the hand-in are good. "Due tomorrow" still wears the warning triangle (StatusBadge.tsx:22). The calendar tab is English only for the younger bands. |
| Performance | 5 | 4 | 4 | No new reads. `get_student_homeworks` is still called twice per hand-in (HomeworkSubmission.tsx:115, 152), as before. |
| Design consistency | 5 | 3 | 3 | Two button recipes remain. The calendar tab's empty state is in staff words ("No assignments found for the selected student", AssignmentCalendar.tsx:104) inside a shadcn `Card`. |
| **Total** | | | **70.6** | |

### 2.2 Defend My Level, Record my video, vocabulary review

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | The hero now says "B1" twice (the medal and an h1 beside it), and "test is waiting for you below" is said twice (s-defend-1280.png y 360-620). The record pill still wraps inside its pill (s-record-1280.png y 740-797). The SRS card is still an island on an empty page (s-srs-1280.png). |
| Information hierarchy and usability | 15 | 4 | 12 | The hero no longer contradicts the level line: it shows the level being defended and whether the defence is open (StudentDefendLevel.tsx:353-368). |
| Animation and interaction (from code) | 15 | 4 | 12 | The stage stagger follows `useMotionLevel` (StudentDefendLevel.tsx:431-433). The SRS turn has Calm / Off branches. |
| Functional completeness | 15 | 4 | 12 | Both SRS reads stop on error, and "no account" / "nothing to review" come only after a successful read (SrsReviewDeck.tsx:122-205). Two edges remain (findings m4, m5). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged and sound. One video to record opens the recorder directly. |
| Responsive behaviour | 8 | 3 | 4.8 | No 375 px shot of any of the three pages. Judged from code only; the record pill already wraps at 1280. |
| Accessibility | 7 | 4 | 5.6 | Live regions on start and send, the medal is `aria-hidden` with the text beside it, and the stage count is in words. |
| Performance | 5 | 4 | 4 | Nothing new. Every send is bounded (`within`). |
| Design consistency | 5 | 3 | 3 | "defence" is now one spelling. But Record says "em" and "Cô giáo" while Defend and the lesson pages say "con" and "Cô/thầy" (s-record-1280.png y 237, 314). Many Defend sentences have no Vietnamese (finding M2). |
| **Total** | | | **73.4** | |

### 2.3 Lessons, a lesson, class reports

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The timeline and the reading-width article remain the best pages here (s-lessons-1280.png, s-lesson-1280.png). At 375 the third machine tile sits alone on a row (s-lesson-375.png y 1205-1300). |
| Information hierarchy and usability | 15 | 4 | 12 | The computer's figures are small tiles under an honest heading, not the lead. The child's class report says "You today" and "Try at home" (s-reports-1280.png y 1125). |
| Animation and interaction (from code) | 15 | 4 | 12 | `Carry` on the title, the lightbox only cross-fades, nothing replays. |
| Functional completeness | 15 | 4 | 12 | Every read listed in R1 now throws (StudentLessons.tsx:47-70, LessonOverviewsCard.tsx:36-53, StudentLessonDetail.tsx:59-113). The heading "Your teacher has not checked them" is untrue for teacher-edited rows (finding m1). |
| Navigation and discoverability | 10 | 4 | 8 | "Daily class reports →", "All lessons" back link with its Vietnamese for the younger bands. |
| Responsive behaviour | 8 | 4 | 6.4 | s-lesson-375.png reads cleanly. The eyebrow still wraps over two uppercase lines (y 165-200). |
| Accessibility | 7 | 4 | 5.6 | sr-only "You said:" / "Better:", headings in order, and the attendance chip in icon, word and Vietnamese. |
| Performance | 5 | 3 | 3 | Still sequential reads (student, overview, five more), then a signed URL per resource and per work item on every refetch (StudentLessonDetail.tsx:116-132). |
| Design consistency | 5 | 3 | 3 | Five bilingual components now (finding m12). A stale comment and a dead copy key (m13). The lessons subtitle promises "your feedback" where the page shows computer notes (s-lessons-1280.png y 229). |
| **Total** | | | **78** | |

### 2.4 My work, gallery, videos, resources, journal, schedule tab, analytics pop-up

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | My Work's actions now sit at the card foot, and the resources are one quiet weight (fixed). The schedule is still a boxed card with its own heading, and `aspect-square` cells grow to about 150 px at 1280, so the month fills about 950 px to show a dozen small icons (s-schedule-1280.png y 440-1400). |
| Information hierarchy and usability | 15 | 4 | 12 | The schedule now leads with "Your next class" (s-schedule-1280.png y 254-310). The streak figures are small and hidden for early. |
| Animation and interaction (from code) | 15 | 4 | 12 | The analytics pop-up follows Full / Calm / Off (StudentAnalyticsModal.tsx:76-83). Under Full it still staggers to 0.5 s, and its `exit` can never play (no AnimatePresence). |
| Functional completeness | 15 | 3 | 9 | Reads fail visibly now and the rank titles are gone. Absent is still invisible on the schedule (finding M3, R1 #10 not fixed). The board's "N points" line can disagree with the board (m9). |
| Navigation and discoverability | 10 | 4 | 8 | The resources search has its live count. The gallery with no child now asks for one (ClassWorkGallery.tsx:118-124). |
| Responsive behaviour | 8 | 3 | 4.8 | The schedule at 375 works, with targets about 44 px (s-schedule-375.png). There are no 375 shots of My Work, the gallery, videos, resources, the journal or the pop-up. |
| Accessibility | 7 | 4 | 5.6 | Tab triggers carry `aria-label` (StudentAnalyticsModal.tsx:258-273). Day buttons are named, with sr-only words for the icons (StudentScheduleCalendar.tsx:376, 392). |
| Performance | 5 | 3 | 3 | The schedule fires the same attendance query twice and still reads every homework submission the child ever made (StudentScheduleCalendar.tsx:70-74, 87-90, 98-102). |
| Design consistency | 5 | 2 | 2 | Five bilingual components. The pop-up's tab says "Homework" while its body says "Mission Progress" and "Quest" (QuestLogTab.tsx:151). The schedule's own card header is unlike every other page. "Great Job / Good Try" title-case badges and "You're getting better and better!" on videos (s-videos-1280.png y 393-508). |
| **Total** | | | **68.4** | |

### 2.5 Not in a class (inactive landing and demo)

Nothing in these files changed since R1 (`git log ba64bcf6..HEAD` shows no commit on InactiveStudentLanding.tsx or DemoDashboard.tsx). The screenshots show the same faults.

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | The class cards have unequal heights, so "Request to Join" sits at y 982 and y 1005, and the third column is empty (s-inactive-1280.png). The demo's join cards are squeezed into half the width, with pills wrapping (s-demo-1280.png y 458-925). |
| Information hierarchy and usability | 15 | 4 | 12 | Each page says what will happen and offers one path. |
| Animation and interaction (from code) | 15 | 4 | 12 | The entrance follows the motion level. |
| Functional completeness | 15 | 4 | 12 | Level and XP come only from an answered read. Money sits behind Grown-ups for the younger bands. |
| Navigation and discoverability | 10 | 4 | 8 | Three tiles plus the catalogue. |
| Responsive behaviour | 8 | 3 | 4.8 | Not shown at 375. |
| Accessibility | 7 | 4 | 5.6 | Heading order is right, the tiles are links, and the tour has Skip. |
| Performance | 5 | 4 | 4 | Unchanged reads. |
| Design consistency | 5 | 3 | 3 | shadcn `Card` (InactiveStudentLanding.tsx:17) where every other page uses `Surface`. The teen still sees the XP ring and "LV 4". |
| **Total** | | | **73.4** | |

## 3. R1 findings and their state

| # | R1 finding | State | Evidence |
|---|---|---|---|
| 1 | Model text shown as "Your teacher says"; talk share as hero | **Fixed** (share kept for non-early, pending the owner) | One heading, "Notes from the lesson recording", says a computer wrote them (StudentLessonDetail.tsx:271-305; studentLessons.ts "lesson.machine.body"). Small sunken tiles. `cefr_estimate` no longer rendered (4da6537d, lines 288-291). New edge: m1. |
| 2 | Calendar tab red "Late" | **Fixed** | The student branch has no "late" (AssignmentCalendar.tsx:116-133). The legend shows "To do" with a faint dot (:251-261). The badge reads To do (:380-381). The staff branch is unchanged (:135-144, 152-153, 258-259, 361-373). |
| 3 | Failed reads drawn as empty | **Fixed** for every read listed | See check (c). Only signed-URL sub-reads remain silent; they draw a broken-picture tile in words. |
| 4 | Rank titles; school rank for everyone | **Fixed** | `childView` drops the badge and the glow (StudentAnalyticsModal.tsx:165-166, 151). The school line appears only when rank ≤ 10 (StudentClassLeaderboard.tsx:40, 101-106). |
| 5 | Class report addressed to a parent on the child's page | **Fixed** | `audience` prop (LessonReports.tsx:47-50, 181-186); "child" only for a student login with no `?student=` (StudentLessonReports.tsx:28-29). Residue: m14. |
| 6 | Defend hero contradicts the level line | **Fixed** | Hero branch for `claim` without `currentLevel` (StudentDefendLevel.tsx:353-368). Edges: m3, m4. |
| 7 | Streak card emoji, exclamations, pressure | **Partly** | Words, icons and early hiding are fixed (HomeworkStreakCard.tsx:81-91). The "+N XP" bonus remains, and it is untrue (M1). |
| 8 | SRS failed read reads "no account" / "nothing" | **Fixed** | SrsReviewDeck.tsx:122-148, 191-205. |
| 9 | No Vietnamese on the lesson page, schedule popover, analytics tabs | **Fixed** for those three | `BiText` on every section title (StudentLessonDetail.tsx:233-343). The popover uses `P[...]` with BiText (StudentScheduleCalendar.tsx:405-466). The tabs use `tabName` (StudentAnalyticsModal.tsx:83-84). Defend is still short: M2. |
| 10 | Absent invisible on the schedule | **Not fixed** | Still reads only `status = 'Present'` (StudentScheduleCalendar.tsx:70-74, 98-102). It now says "Not marked present" for absent, excused and unmarked alike (:415). M3. |
| 11 | Streak numbers for early on the schedule | **Fixed** | `{!early && ...}` (:325-338). |
| 12 | Monotone line invents values | **Fixed** | `BarChart` (:500-510). |
| 13 | A primary button on every resource row | **Fixed** | ResourceRow.tsx:32-35. A leftover alias, `ACTION_PRIMARY = ACTION_SECONDARY`, could be deleted. |
| 14 | My Work actions ragged; badge casing | **Fixed** | MyWorkGallery.tsx:89-96, 144, 162-164, 189, 196-198; s-mywork-1280.png. |
| 15 | Second tap after hand-in gives a false failure | **Fixed** | `lockedAt` / `handedLock` (HomeworkSubmission.tsx:70, 74, 222, 448, 457). |
| 16 | 🌅 in the early-bird toast | **Fixed** | Toast "Handed in early", no XP (HomeworkSubmission.tsx:217; studentPages.ts:53 after 6bfab7b8). |
| 17 | Analytics motion ignores Calm / Off | **Fixed** | StudentAnalyticsModal.tsx:76-83. |
| 18 | Analytics tabs unnamed below `sm` | **Fixed** | :258-273. |
| 19 | "p.pp. 42-43" | **Fixed** | `pageRef` (looking/pageRef.ts) used in three files; s-lessons-1280.png shows "pp. 42-43" and "set 4". |
| 20 | Raw ISO due date in class reports | **Fixed** | `dueText` → `shortDate` (LessonReports.tsx:52-55, 371). |
| 21 | "Due tomorrow" warning triangle | **Not fixed** | s-homework-1280.png y 777; StatusBadge.tsx:22 default icon for `warn`. |
| 22 | Four parallel bilingual components; orphan Rise.tsx | **Not fixed (worse)** | `band/Bi`, `band/BiText`, `lessons/BiText`, `walls/BiText`, `looking/LkText`; new code added more callers of `walls/BiText`. `lessons/Rise.tsx` is still there. |
| 23 | Gallery with no child loads forever | **Fixed** | ClassWorkGallery.tsx:118-124. |

## 4. New findings (most severe first)

No Blockers this round.

**[Major] M1. The homework streak card promises XP that is never recorded.**
- **Evidence.** HomeworkStreakCard.tsx:73-79 (`getStreakXPBonus`: 3 in a row = 5, 5 = 7, 7 = 10, 10 = 15), :95, and :127 prints `+{bonus} XP` in brass beside "Best: N in a row". It shows for young, junior and teen whenever the current run is 3 or more.
- **Why it is untrue.** No code writes a homework-streak bonus. A search of `supabase/functions` and `supabase/migrations` finds only the attendance streak (`_lib/attendance-effects.ts:97-108`). The card's own header (:85) admits the counting is display-only.
- **Why it matters.** A child is shown a reward that never reaches their total: the same class of untruth the lead removed for the early-submission bonus in 6bfab7b8 (KNOWN_ISSUES A24). Check (g) fails.
- **Fix.** Delete the `bonus` span (:127). Stop exporting `getStreakXPBonus` unless a caller needs it. If the owner wants a streak reward, it needs a backend writer first (status file: "needs backend").
- **File:** `src/components/student/HomeworkStreakCard.tsx`.

**[Major] M2. Defend My Level: most sentences a child must act on have no Vietnamese for the younger bands.**
- **Evidence.** English only, with no `ViBeneath`, in `src/pages/StudentDefendLevel.tsx`:
  - the claim status line (:393-400: "Show what you can do to prove it.", "Test submitted — your teacher will review it.")
  - "Reviewed by your teacher" (:402)
  - "Read carefully and answer every question…" (:423-425)
  - "Writing {i}" and the placeholder "Write your answer in English…" (:463, 467)
  - the result titles and descriptions (:512-531)
  - per-stage lines (:543-546)
  - the evidence description (:612)
  - every toast (:214, 217, 236, 239, 243)
  - "Level you're defending: {level}" when a current level exists (:386)
- **Why it matters.** For young and junior children (`viBeneath`), these are the instructions and outcomes of a 30-minute test. Check (h) fails on this page.
- **Fix.** Move each string into `studentDefendCopy` with a Vietnamese draft and render `<ViBeneath k=... show={viBeneath} />` under it, as lines 356-366 already do. Toasts take the English plus Vietnamese as `description` when `viBeneath`.
- **File:** `src/pages/StudentDefendLevel.tsx`, `src/lib/copy/studentDefend.ts`.

**[Major] M3. The schedule still cannot show Absent (R1 #10, not fixed).**
- **Evidence.** StudentScheduleCalendar.tsx:70-74 and :98-102 read attendance with `.eq("status", "Present")`. A lesson the child missed and one nobody marked both become a plain sunken cell (:226) and the popover word "Not marked present" (:415). s-schedule-1280.png, Wed 11: a past lesson with only a star.
- **Why it matters.** The house rule is "Absent stays red with its word". A parent opening the family "Schedule" entry cannot tell a missed lesson from an unmarked one. "Not marked present" also reads as a reproach on an Excused day.
- **Fix.** Read `status` without the filter (a named fix, same table). Map Present / Late to "In class", Absent to a danger `StatusBadge` "Absent · Vắng", Excused to a neutral "Excused · Có phép", and no row to "Not marked yet". Give the cell an Absent tone with its sr-only word. Use one attendance query instead of two (:70-74 and :98-102 are identical).
- **File:** `src/components/student/StudentScheduleCalendar.tsx`.

**[Major] M4. The schedule tab's desktop form is oversized and unlike every other page.**
- **Evidence.** s-schedule-1280.png: a boxed card with its own icon heading "My Classes" instead of a `PageHeader`. `aspect-square` cells (:359) are about 150 px each, so six weeks take y 440-1400 to show a few 12 px icons, and the chart starts below the fold.
- **Why it matters.** The page that answers "when is my next class" is the only student page that still looks like the previous product. On a laptop the month is a wall of beige.
- **Fix.** At `sm:` and up, drop `aspect-square` for a fixed `h-16 lg:h-20` and cap the grid at `max-w-3xl`. Render the tab inside the same `Page` / `PageHeader` frame the other student pages use (the caller in the dashboard's schedule tab). Put the chart beside the grid in a `Split` at `lg`.
- **File:** `src/components/student/StudentScheduleCalendar.tsx` and its dashboard wrapper.

**[Minor] m1. "Your teacher has not checked them" is untrue for rows a teacher edited.**
- **Evidence.** `transcript_speaker_metrics.edited_by_teacher` exists. analyze-transcript keeps the teacher's text (supabase/functions/analyze-transcript/index.ts:750-775). The page reads `select("*")` but always prints `lesson.machine.body` (StudentLessonDetail.tsx:273-275).
- **Fix.** When `m.edited_by_teacher`, title the text lines "Notes your teacher checked" (contribution, feedback, next step), and keep the counted figures under "The computer's estimate".

**[Minor] m2. "22% of class talk" still reaches young, junior and teen.**
- **Evidence.** StudentLessonDetail.tsx:282-287 (s-lesson-375.png y 1230).
- **Status.** This was labelled and shrunk as R1 asked. R1's fix also said to hide it pending the owner's ruling; the builder left that to the owner.
- **Fix.** Record the ruling. Until it is made, hide it for every band, as for early.

**[Minor] m3. The Defend hero repeats itself.**
- **Evidence.** The medal "B1" and an h1 "B1" side by side. "Your defence test is waiting for you below." in the hero and "A defence test is waiting for you below." in the section under it (s-defend-1280.png y 360-620).
- **Fix.** When the hero shows the claim, drop the section's status sentence for `test_assigned`, or drop the hero's state line when the section says the same.

**[Minor] m4. Defend: the hero says "with your teacher" while the section says "reviewed".**
- **Evidence.** For `claim.status === "reviewed"` with no approved level and no current level (a discarded draft), `heroStateKey` gives "Your test is with your teacher." (:203-209), while the section says "Your teacher has reviewed your test." (:395).
- **Fix.** Add a "reviewed" branch to `heroStateKey`.

**[Minor] m5. Stage 3 of 3 says "The next stage adapts to how you do here."**
- **Evidence.** :423-425; s-defend-1280.png y 773.
- **Fix.** On the last stage, say "This is the last stage."

**[Minor] m6. "Due tomorrow" keeps the warning triangle (R1 #21).**
- **Fix.** Pass `icon={Clock}` on the homework card's warn badge.

**[Minor] m7. The homework header sentence omits "due tomorrow" when the first item is past due.**
- **Evidence.** s-homework-1280.png y 229 says "7 things are open." while Spelling list 12 is due tomorrow.
- **Fix.** In HomeworkView.tsx:114-125, fall back to the next item with a future date for the date phrase.

**[Minor] m8. The calendar tab speaks staff English to a child.**
- **Evidence.** "No assignments for this month / No assignments found for the selected student" (AssignmentCalendar.tsx:101-105; also wrong, since the read is not by month), "Due Today", "Graded", "Submitted", and the error "The homework calendar could not be loaded" (:92). No Vietnamese.
- **Fix.** For `role === "student"`, use `studentCopy` keys with `Bi`.

**[Minor] m9. The board line "{n} points" can disagree with the board beside it.**
- **Evidence.** StudentClassLeaderboard.tsx:104 prints `self.total ?? self.points`. On a tab, or on a per-lesson board, the board shows `points` (board.ts:97-104), not `total`. The line is also English only.
- **Fix.** Use the same `shownPoints` helper the rows use, and BiText.

**[Minor] m10. The analytics pop-up names the tab "Homework" but its body still says "Mission Progress", "Quest" and "% completion rate".**
- **Evidence.** QuestLogTab.tsx:151-166. All English only for a young child.
- **Fix.** Same words as the tab, through `studentPagesCopy`. Drop the dead `exit` prop or wrap the dialog content in `AnimatePresence`.

**[Minor] m11. Schedule performance.**
- **Evidence.** The two attendance reads are identical (:70-74, :98-102). `homework_submissions` is read for all time (:87-90).
- **Fix.** One attendance read. Filter submissions to the month's homework ids.

**[Minor] m12. Five bilingual components (R1 #22, worse).**
- **Evidence.** `band/Bi`, `band/BiText`, `lessons/BiText`, `walls/BiText`, `looking/LkText`.
- **Fix.** Fold them into `band/Bi` with `entry` / `k` / `always`. Delete `lessons/Rise.tsx`.

**[Minor] m13. A stale comment and a dead copy key on the lesson page.**
- **Evidence.** StudentLessonDetail.tsx:269 says "The level estimate moved here", but 4da6537d removed it. `lesson.machine.level` (studentLessons.ts) is now unused.
- **Fix.** Delete both.

**[Minor] m14. Class report for the child: the questions do not fit their new heading.**
- **Evidence.** The `askYourChild` items are questions written for a parent to ask, now under "Tell your family about...". The teacher's line still names the child in the third person ("Phương Anh is growing in confidence", s-reports-1280.png y 1290-1340). That second line is data and acceptable.
- **Fix.** Use the heading "Questions your family might ask you" / "Câu hỏi gia đình có thể hỏi con".

**[Minor] m15. A family login on Homework and Schedule is addressed as the child.**
- **Evidence.** "My homework", "Your next class" and the streak card are all in the second person to a parent (FAMILY_NAV in navSections.ts:297-307 sends families to both).
- **Fix.** An `audience` switch, as LessonReports now has. At least the page titles: "{child}'s homework".

**[Minor] m16. Record page.**
- **Evidence.** The "With your teacher / Đã gửi cô giáo" pill wraps to two lines inside a pill. The page says "em" and "Cô giáo" where the rest of the student pages say "con" and "Cô/thầy" (s-record-1280.png y 237, 314, 740-797).
- **Fix.** Render the status as a plain line under the title. Use the house pronoun.

**[Minor] m17. Hand-in failure toasts show raw server text, in English, to a child.**
- **Evidence.** HomeworkSubmission.tsx:233-242 (`toast.error(errorMessage)`, "Permission denied. Please make sure you're logged in as a student.").
- **Why it is minor.** The in-form alert already says it well.
- **Fix.** Drop the toast, or use `hwd.failTitle`.

**[Minor] m18. Inactive and demo: nothing from R1's category notes was addressed.**
- **Evidence.** Unequal card heights, an empty third column, cards squeezed on the demo, shadcn `Card` (section 2.5).
- **Fix.** Equal-height class cards (`flex flex-col` with the button `mt-auto`). A full-width card grid on the demo. `Surface` instead of `Card`.

## 5. Verified in code (a-j)

**a. Lesson page: PASS, with m1 and m2.**
- **No teacher label on model text.** Nothing a model wrote carries a teacher label. All participation text sits under "Notes from the lesson recording", whose description says a computer wrote it and the teacher has not checked it (StudentLessonDetail.tsx:271-275).
- **Level estimate.** `cefr_estimate` is not rendered in any band (:288-291). The child's login can still read the row (KNOWN_ISSUES A19, owner).
- **Figures.** The counted figures are small `text-hec-h3` tiles under "The computer's estimate" (:278-287, 366-374). The page's lead is the lesson title.
- **`transcript_speaker_metrics` fields still shown:**
  - `utterance_count` ("times you spoke")
  - `questions_asked` ("questions asked")
  - `participation_share` (as %, not for early)
  - `contribution`
  - `teacher_feedback` (no label of its own)
  - `recommendation` ("Try next:")

  `select("*")` reads every column; none else is drawn.
- **Family.** The page is not in FAMILY_NAV, and a family login has no `linked_user_id`, so it sees "This lesson isn't available."

**b. No red Late for a child: PASS.**
- **Calendar tab.** The student branch has no late state, its legend reads "To do" with a faint dot, and its badge reads To do (AssignmentCalendar.tsx:116-133, 251-261, 380-381).
- **List and card.** Never red (homeworkLook calm states, unchanged).
- **Schedule popover.** "To do" in ink (StudentScheduleCalendar.tsx:250-255). A homework-due cell is warn-tint with the word "Homework due", not danger.
- **Toasts.** None mention lateness.
- **Staff calendar logic.** Unchanged (:135-144, 152-153, 258-259, 361-373). Its only caller is the student HomeworkView; staff do not mount it today.
- **Old family hub.** `AssignmentsList` still has a red "Past due" badge (AssignmentsList.tsx:61, 85-86), but its only caller is the old family hub, which is unrouted (Index.tsx:103-131). It is dead code; delete it or apply the rule if it is ever re-routed.

**c. Failed reads: PASS for every read R1 listed.**

| Read | On failure |
|---|---|
| StudentLessons (student, enrollments, overviews) | ErrorState with Retry, "lessons" title (StudentLessons.tsx:47-70, 95-104) |
| LessonOverviewsCard (both reads) | small ErrorState with Retry (:36-53, 67-75) |
| StudentLessonDetail (student, overview, five sub-reads) | ErrorState "We couldn't open this lesson" with Retry (:59-113, 168-174). "This lesson isn't available" only when the overview read succeeded and found none |
| MyWorkGallery (student, work, shares, homework) | ErrorState with Retry (:214-241, 293-303) |
| StudentScheduleCalendar (enrolments and seven sub-reads) | ErrorState "We couldn't load your classes." with Retry (:40-105, 285-293) |
| QuestLog attendance | ErrorState with Retry; the mission figures say "could not be loaded" instead of 0 / 0 (QuestLogTab.tsx:150-199) |
| SrsReviewDeck (lookup, cards) | ErrorState "Your review cards didn't load." with Retry, before both "no account" and "nothing today" (:122-205) |

- "No account" and "nothing to review" appear only after a successful read.
- Still silent, and acceptable: signed-URL reads (broken tile in words), the hand-in's `homework` lookup (it only gates the early-bird write), and `feedback_reactions`.

**d. Ranks: PASS.**
- **Titles and badges.** No rank title or rank badge on the child's pop-up (StudentAnalyticsModal.tsx:151, 165-166).
- **School position.** The whole-school position only for rank ≤ 10 (StudentClassLeaderboard.tsx:40, 101-106); otherwise own points with no position.
- **Level titles.** Level titles follow `levelTitleFor` (teen sees "Level N").
- **Comparisons.** No shaming comparison found in these pages.
- **Not reviewed here.** The class board rows themselves are under `src/components/leaderboard` (excluded).

**e. Class report wording: PASS.**
- The child's own login sees "You today", "Try at home", "Tell your family about..." and "Your work" (LessonReports.tsx:181-186).
- A family login, a link with `?student=`, and staff keep "Your child today", "Tips for home" and "Ask your child" exactly (StudentLessonReports.tsx:28-29).
- Residue: m14.

**f. Defend My Level: PASS, with m4.**
- **Hero against the level line.** The hero now never says "no level" above a claimed level (:342-374); the section title switches to "Where your defence stands" when there is no current level (:386-388).
- **What the child receives.** The child receives only `childTest` (`result: null`, a counted `summary`: right answers by key and words written, no level) and the portfolio facts (cefr-defense/index.ts:359-377, 795-807).
- **What the page renders.** Counts and approved or teacher-set levels only (:509-553).
- **Never sent.** No case, audit or estimate is sent or drawn.

**g. Hand-in and promises: PARTLY.**
- **The write.** Unchanged (upload path, 5 MB checks, upsert columns, the early-bonus insert attempt).
- **No double send.** A second tap cannot send twice: the button is disabled while pending and locked as "Handed in" until the refetched `submitted_at` differs (HomeworkSubmission.tsx:70-74, 222, 448).
- **Early bird.** The toast says "Handed in early" with no XP.
- **The daily check-in.** It has no XP figure on these pages; it lives on the home, out of scope.
- **Fails.** The streak card's "+N XP" (M1) is a promise no code records. The early-bird code still inserts `early_submission_rewards` with `points_awarded: 5` even when the points row is refused (:207-214, pre-existing, a data issue for the owner).

**h. Age bands: PARTLY.**
- **Early band, streaks and pressure.** The early band sees no streak numbers on the homework card (HomeworkStreakCard.tsx:89) or the schedule (:325), and no talk share (:282).
- **Early band, wording.** No "on time" pressure anywhere.
- **Vietnamese beneath for the younger bands, present.** Homework list and dialog, lesson page titles, schedule popover and legend, record page, analytics tab names, class reports (always).
- **Vietnamese beneath, missing.** Most of Defend My Level (M2), the calendar tab (m8), the analytics pop-up's body (m10), the schedule streak labels and chart title, and the board line (m9).

**i. Gallery: PASS.**
- The ClassWorkGallery diff is presentation only (the no-child state). `class_work_gallery` and `get_class_video_wall` are called exactly as before.
- Names, titles and dates only. No scores or notes of another child.

**j. Family logins: PARTLY.**
- **Routes.** A family reaches Schedule, Homework, Class reports, Journal, Videos, Class gallery and Resources (navSections.ts:297-307). Lessons, My Work, Vocabulary and Defend are not in its menu, and those pages look the child up by `linked_user_id`, so a family typing the URL sees "not available" / "no account". That is right.
- **Class reports.** These correctly keep the parent's wording.
- **Homework and Schedule.** These speak to the parent as if they were the child (m15).
- **Schedule homework rows.** The schedule reads `homeworks` by class, not through `homework_is_for` (StudentScheduleCalendar.tsx:81-86). AGENTS.md already names this view as not covered for a family with two children in one class. So a family may see homework set only for the children present: a known gap, not introduced here.

## 6. Genuinely good, keep it

- The lesson page's honest block: one heading that says a computer wrote it and may be wrong, small tiles, and no level estimate. This is how every model-made line in the product should be shown.
- The hand-in lock: no false "We couldn't send" after a successful send. The write is untouched.
- The `audience` split on class reports, decided from the role and the link, with the read unchanged.
- The Defend hero now telling one story, using only fields the server already filters.
- The schedule leading with "Your next class", bars instead of a smoothed line, and no streak numbers for early.
- `pageRef`, `workflowWord` and `dueText`: small, pure presentation helpers that fix the data's quirks without touching it.
- Every listed read now failing visibly, with Retry, in the child's words.

## 7. Could not judge

- Motion as seen (judged from code only).
- Dark mode: no dark screenshots.
- 375 px for Defend, Record, Vocabulary, My Work, Gallery, Videos, Resources, Journal, the analytics pop-up, Inactive and Demo.
- The journal and the picture reader: no screenshots, and unchanged this round.
- How often `edited_by_teacher` is true on live rows (m1), and whether `participation_share` is ever meaningful for a child: that needs data.
- The early band on the lesson page and on Defend: no early shot of either.

## 8. What it would take to reach the bar (90, no category under 4)

**Homework (needs about +20):**
- **Functional, to 4.** Remove the "+N XP" (M1).
- **Visual, to 4.** Give "Waiting for you" a full-width single card, or a two-column hero card with the due line, so no half row is empty.
- **Hierarchy, toward 5.** Make the sentence carry the next date (m7).
- **Accessibility, to 4.** Clock icon on "Due tomorrow" (m6); child words and Vietnamese on the calendar tab (m8).
- **Consistency, to 4.** One secondary button recipe, and `Surface` instead of `Card` in the calendar.

**Defend / Record / Vocab (needs about +17):**
- **Consistency, to 4.** Vietnamese beneath every Defend instruction and status (M2); one pronoun and one teacher word across Record and Defend.
- **Visual, to 4.** No repeated level or sentence (m3); the record status as a line, not a wrapping pill; the SRS deck inside a `Page` with a header and the day's count, not floating.
- **Responsive, to 4.** 375 shots of all three.
- **Functional, toward 5.** Fix m4 and m5.

**Lessons (needs about +12):**
- **Performance, to 4.** Read the five sub-reads after one combined lookup, and sign URLs once per session (cache by path).
- **Consistency, to 4.** One bilingual component (m12); remove dead code (m13); a subtitle that matches what the page holds.
- **Toward 5.** Label teacher-edited notes as checked (m1), and take the owner's ruling on talk share (m2).

**My work and the rest (needs about +22):**
- **Visual and consistency, to 4.** Schedule in the shared frame with sane cell sizes (M4); the pop-up body in the same words as its tabs (m10); one bilingual component.
- **Functional, to 4.** Absent shown with its word (M3); the board line using the board's own number (m9).
- **Performance, to 4.** One attendance read, and month-scoped submissions (m11).
- **Responsive, to 4.** 375 shots of every page in this group.

**Not in a class (needs about +17):**
- **Visual, to 4.** Equal-height class cards with the action at the foot, no empty column (cards fill the row or the grid caps at two), and the demo's join cards at full width.
- **Consistency, to 4.** `Surface`, not `Card`; for teens, CEFR and trend instead of the XP ring.
- **Responsive, to 4.** 375 shots.
