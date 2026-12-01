# R7-STUDENT: independent review of the student portal after corrective round C3 STU

Reviewer: independent (built none of it, wrote none of R1-R6). Code read at HEAD `fefafc49` (main, deployed), in `E:\hec-work\aurelia-cont`. Diff read: the C3 STU merge `c9579812` (`git diff c9579812^1 c9579812`, 35 files, 38 commits on `aurelia/c3-stu`), the lead's `1e92bb0d` (Schedule.tsx sentence case), and every later commit on top of `e332df72` that touches a student surface (none does beyond `breadcrumbs.ts` route lines and `Schedule.tsx`'s admin button; `src/pages/Index.tsx` / `legacyHubs.tsx`, changed by the lead after HEAD, were not reviewed). Status file `docs/project-aurelia/status/C3-STU.md` checked claim by claim against the code, not trusted. Screenshots: the 24 in `aurelia-cont-shots/r6/student/` against the same 24 names in `r7/student/`, plus `c3-homework-soon-375.png`, `c3-student-later-390.png` (an ADMIN page, not this portal), `w-stu-home-{768,1024,1440,1920}.png` and `zoom200-stu-home-1280.png`. All viewport-only, made-up data, reduced motion forced; 375/390 are a phone frame. The capture list (`aurelia-cont-r7-shots-a/b.txt`) and script (`aurelia-cont-shoot.sh`) were read to know what each shot asked for. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database; git read-only.

Eight r7 shots are byte-identical in size to r6 (home young/early 390, homework-early 390, lesson-checked, reports, srs, record, gallery within 30 bytes): those screens did not change and were judged as in R6.

## 1. Verdict

| Interface | R6 | R7 | Bar | Result |
|---|---|---|---|---|
| (1) Student home, teen and junior | 84.0 | **87.0** | 95 | NEEDS REFINEMENT |
| (2) Student home, young and early | 87.0 | **88.0** | 95 | NEEDS REFINEMENT |
| (3) The homework journey (list, sheet, hand-in, saved result, failure, retry) | 83.4 | **82.0** | 95 | NEEDS REFINEMENT |
| (4) Lessons, a lesson, class reports | 79.0 | **79.0** | 90 | NEEDS REFINEMENT |
| (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, not-in-a-class | 76.0 | **79.0** | 90 | NEEDS REFINEMENT |

- (1) Student home, teen and junior: 87.0/100 - NEEDS REFINEMENT
- (2) Student home, young and early: 88.0/100 - NEEDS REFINEMENT
- (3) The homework journey: 82.0/100 - NEEDS REFINEMENT
- (4) Lessons, a lesson, class reports: 79.0/100 - NEEDS REFINEMENT
- (5) The other student pages: 79.0/100 - NEEDS REFINEMENT

Nothing passes. (3) is lower than R6 although C3 fixed what R6 asked: the drop is a path R6 did not look at (video homework's hand-in inside the same sheet, new Major S1), not a regression. (5) still has a category at 3.

What moved: C3 did both R6 Majors and they hold in the pictures. On a 375 and 390 phone the sheet's primary is one line, full width, in thumb reach, with the way back on its own row (stu-homework-dialog-390.png, -saved-390.png, -saved-text-390.png, c3-homework-soon-375.png, all y 730-845). The class catalogue now draws its cards, and has a shaped loading, a failed state with Retry and an empty state in code (stu-inactive-390.png). The check-in line waits for the sheet; the grade moment reaches a child who works from Home; focus stays inside the reward card; one name "My classes" on the schedule's pill and title; Also open's badge is neutral and the list's Start is ink. What holds the portal down now: the homework journey still has a hand-in that ignores everything C1-C3 built (video homework), a second toast that lands on the sheet's foot at the moment of hand-in (early-bird), states C3 built that were never captured (young/early foot, the catalogue's states, the check-in, the grade on Home, the desktop dialog, which the r7 1280 shot does not show at all), and the shell items the package does not own (install control, nav edge, shell title).

## 2. Scoring

### 2.1 Student home, teen and junior (87.0; R6 84.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Calm and unchanged at 1280, light and dark (stu-home-teen-1280.png, -dark-1280.png). Against it: the install control is still the browser's grey slab (dark: x 1066-1168, y 16-51); the shell's left edge and the page's left edge are two different lines at every desktop width (N-S5); the school mark is drawn twice in the first 100 px (shell header and the page eyebrow), three marks with junior's Pip (stu-home-junior-390.png y 75-150). |
| Information hierarchy and usability | 15 | 5 | 15 | Fixed: Also open's "Due tomorrow" is now the neutral clock badge (stu-home-teen-390.png y 610-640; HomeSections.tsx), so the hero and its one ink verb are the most salient marks on the page at every width (w-stu-home-768/1024/1440/1920.png). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged: draw-once ring, ticks, Seal. The teen LivingRing still remembers per page load only (carried). |
| Functional completeness | 15 | 5 | 15 | The grade moment is now mounted on Home with the same seen record and one-moment-per-visit claim (BandHome.tsx:76-86, GradeCelebration.tsx:142-151), held while Edit profile is open (`sheetOpen`, StudentDashboard.tsx:608). Not captured. |
| Navigation and discoverability | 10 | 4 | 8 | Real links with FROM_HOME. Shell nav still buttons (carried). |
| Responsive behaviour | 8 | 4 | 6.4 | New widths seen: 768 single column, 1024-1920 two columns, 200 % zoom reflows with no horizontal scroll (zoom200-stu-home-1280.png). Against it: at 768 the floating assistant button covers the third Also open row's "Open" (w-stu-home-768.png x 690-745, y 828-876); install control about 34 px tall (N9). |
| Accessibility | 7 | 4 | 5.6 | 56 px rows with rings; the reward card now keeps Tab inside (RewardMoment.tsx:73-82). The install control stays under 44 px. |
| Performance | 5 | 5 | 5 | One homework read that seeds the homework page; GradeCelebration reads nothing new. |
| Design consistency | 5 | 4 | 4 | Fixed: one ink primary on Home, the list and the sheet (stu-homework-list-390.png y 473-517). Left: sonner toasts (now also on Home: the held check-in can be said there) still styled `glass-premium shadow-2xl` (ui/sonner.tsx:15), not the Aurelia surface. |
| **Total** | | | **87.0** | |

### 2.2 Student home, young and early (88.0; R6 87.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Shots identical to R6 (stu-home-young-390.png, -early-390.png, same bytes). The assistant button still rests on the young hero card's lower edge (x 392-438, y 700-745). |
| Information hierarchy and usability | 15 | 5 | 15 | One card, one verb, Listen; bilingual. |
| Animation and interaction (from code) | 15 | 4 | 12 | InkRing once a day; StarJar once. The grade moment, now possible on Home, brings Pip's three 0.5 s hops (PipImage.tsx:68-79; N11 not fixed). |
| Functional completeness | 15 | 5 | 15 | WeekPath on Hanoi; the grade moment on Home (as 2.1). |
| Navigation and discoverability | 10 | 4 | 8 | Four big doors (early); Me and More (young). |
| Responsive behaviour | 8 | 4 | 6.4 | Clean at 390 apart from the shell button over the card. No 375 shot of either band. |
| Accessibility | 7 | 4 | 5.6 | 72 px early targets, Listen, `lang="vi"`. |
| Performance | 5 | 5 | 5 | As 2.1. |
| Design consistency | 5 | 5 | 5 | Fixed: brass versus ink is gone (the list's Start and the early list's "Open my homework" are ink, stu-homework-early-390.png y 589-660); the check-in line now carries Vietnamese exactly for these bands (`viBeneath`, useLoginChallenge.ts:22-25). |
| **Total** | | | **88.0** | |

### 2.3 The homework journey (82.0; R6 83.4)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | N1 fixed and seen: one-line full-width primary, the way back on its own row (stu-homework-dialog-390.png y 745-830; c3-homework-soon-375.png y 745-830). Left: the hw-soon header says "Due tomorrow" twice, as the badge and as the date line (c3-homework-soon-375.png y 112-205); the way back's text starts 12 px inside the content's left edge (x 93 against x 81, `px-3` on a text button); the desktop dialog was not captured in r7 (stu-homework-dialog-1280.png shows the bare list, same URL as R6's, whose shot shows the dialog), so the desktop foot after the N1 change is unseen. |
| Information hierarchy and usability | 15 | 4 | 12 | The check-in line no longer covers the primary (N3 fixed in code). But a hand-in still puts a toast on the sheet's foot at the moment of the hand-in: "Handed in early" fires on nearly every first on-time hand-in (HomeworkSubmission.tsx:369-393; S2). |
| Animation and interaction (from code) | 15 | 4 | 12 | The moment layers are right (z-[110], no pointer events). Pip's three 0.5 s hops still outlast the 1.2 s card (N11 not fixed). The video hand-in skips the moment entirely (S1). Nothing of the moments was captured. |
| Functional completeness | 15 | 4 | 12 | Drafts, URL = sheet, seen-as-shown, held check-in all hold. But one kind of homework, video, hands in through the pre-Aurelia flow: it closes the sheet at once (no saved result, no "Next homework"), shows an emoji toast, and prints the server's words on failure (S1). R6 rated this 5 without looking at that path; it is not a regression. |
| Navigation and discoverability | 10 | 5 | 10 | Back closes, reload reopens, Next keeps history state, "See it" from Home's grade opens the homework with "Back to Home". |
| Responsive behaviour | 8 | 4 | 6.4 | Fixed for junior and teen at 375 and 390 (shots above). Not seen: young and early, where both foot buttons carry a Vietnamese line, so the foot is about 145 px; the desktop dialog. |
| Accessibility | 7 | 4 | 5.6 | N7 (teen words inside the sheet) and N8 (focus kept in the reward card, a tap on the card does not close it) are fixed in code. The video path still calls `showSeal("Sent to your teacher")` with its live region outside the modal, English only (VideoHomeworkSubmission.tsx:184), which is exactly N7. |
| Performance | 5 | 4 | 4 | Unchanged: the answer box waits for the video and quiz lookups (HomeworkSubmission.tsx:131-141). |
| Design consistency | 5 | 4 | 4 | One ink primary now. Left: sonner's `glass-premium` surface; every toast in the written answer box gives Vietnamese to every band (`{ description: vi(...) }`, HomeworkSubmission.tsx:288, 291, 393, 433, 462, 482), while the check-in now follows `viBeneath`; the video path speaks a third voice (emoji, "!", "cô giáo"). |
| **Total** | | | **82.0** | |

### 2.4 Lessons, a lesson, class reports (79.0; R6 79.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Timeline and reading width hold (stu-lessons-1280.png). |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | Unchanged; the talk share in the child bands still waits for the owner. |
| Navigation and discoverability | 10 | 4 | 8 | "Daily class reports", "All lessons". |
| Responsive behaviour | 8 | 4 | 6.4 | Shots identical to R6 at 390. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. |
| Performance | 5 | 3 | 3 | m14 still not done: sequential reads and a signed URL per item on every refetch (StudentLessonDetail.tsx). |
| Design consistency | 5 | 4 | 4 | N6 part fixed: "My lessons" and "Class reports" in sentence case (stu-lessons-1280.png y 175; studentLessons.ts). The five bilingual components still deferred. |
| **Total** | | | **79.0** | |

### 2.5 The other student pages (79.0; R6 76.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The catalogue's cards on `Surface`, outline "Request to join", sentence case, chips for curriculum, ages and day (stu-inactive-390.png y 306-675). The schedule's absent line now sits above the grid (stu-schedule-390.png y 425-447). |
| Information hierarchy and usability | 15 | 4 | 12 | Schedule leads with "Your next class", but on 30 Nov after the day's lesson it answers "No more classes this month." while the next class is Wed 2 Dec (stu-schedule-390.png y 290-330; S4). |
| Animation and interaction (from code) | 15 | 4 | 12 | Fixed: the catalogue's own framer entrance is gone; the Page's entrance follows the motion level (ClassCatalog.tsx header). Other pages unchanged. |
| Functional completeness | 15 | 4 | 12 | N2 fixed (ClassCatalog.tsx:63, 147-176). N4 fixed in the student files listed by R6, plus Deposit/Withdraw. Left: Record my video (and video homework) still prints the server's words (S1); the catalogue's pending-requests read swallows its error, so a class already asked for offers "Request to join" again (ClassCatalog.tsx:104-115; S6). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged and sound. |
| Responsive behaviour | 8 | 4 | 6.4 | Schedule, catalogue, Defend, My work, Videos clean at 390. |
| Accessibility | 7 | 4 | 5.6 | Catalogue icons `aria-hidden`, the request dialog's message has a visible label (ClassCatalog.tsx:276-285). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 3 | 3 | Fixed: one "My classes" / "Lớp học của con" on pill and title (stu-schedule-390.png y 99, 167), sentence-case titles. Left: at a desktop width the shell's title still names the same screen "Schedule", and the Reports tab "Exam reports" (breadcrumbs.ts:85 through Layout.tsx:126); the videos still print "Nov 28" and use emoji as headings' icons (stu-videos-390.png y 228-444); the Record page's success toast has an emoji and "!" (S1); pill tabs (Me) beside underline tabs (Homework). |
| **Total** | | | **79.0** | |

## 3. R6 findings: state at R7

| R6 | State | Evidence |
|---|---|---|
| **N1 (Major)** primary breaks over two lines on a phone | **Fixed for junior and teen (seen); young and early not seen** | stu-homework-dialog-390.png y 788-830 "Write my answer" one line; stu-homework-saved-390.png and -saved-text-390.png y 788-830 "Next homework"; c3-homework-soon-375.png at 375. Code: `FOOT_PRIMARY` `w-full ... sm:w-auto`, foot `flex-col ... sm:flex-row`, slot `w-full` (HomeworkDetailDialog.tsx:89-100, 432-441). The status file's young/early URLs were never shot; nor the desktop dialog (r7 1280 shot shows no dialog). |
| **N2 (Major)** catalogue blank on a failed or empty read | **Fixed (ready state seen; the other three in code)** | stu-inactive-390.png shows two cards where R6 showed nothing. ClassCatalog.tsx:63 throws the error; 147-157 two `SkeletonCard`s in a `role="status"`; 159-172 `ErrorState` with Retry; 174-176 `EmptyState kind="none"`; toasts through sonner with student copy (136, 143); `console.error` for the server. `&catalog=failed/empty/loading` exists in the preview (preview/visual-ux/screens/student.ts) but no r7 shot uses it. Residue S6. |
| N3 check-in toast on the sheet's primary | **Fixed for the check-in (code)** | useLoginChallenge.ts:21-52, 199-204 holds it; StudentAssignments.tsx:156-172 says it 320 ms after no sheet covers the page, or on unmount onto a `/student` page. Vietnamese only for `viBeneath`. Not captured. The same class remains for the early-bird toast (S2). |
| N4 server words to a child | **Partly** | Gone from MyWorkGallery, SrsReviewDeck, StudentProfileEdit, ProfilePictureUpload (own checks only, `ownWords`), LearningJourneyCard, ClassCatalog, Deposit/WithdrawModal, Defend (grep of `src/components/student` finds `.message` only in the staff panels BillFreezePanel, FreeTrialPanel, TuitionCard). Still in the child's Record and video homework: VideoHomeworkSubmission.tsx:99 and 193 (S1). |
| N5 grade moment only on the bare list | **Fixed (code; not seen)** | BandHome.tsx:76-86; same `celebration_seen_<child>` and `claimMoment` (GradeCelebration.tsx:142-151). |
| N6 one screen, two names; title case | **Partly** | Pill and title both "My classes" (stu-schedule-390.png); sentence case across student titles (stu-lessons-1280.png, stu-gallery-1280.png, stu-defend-390.png, stu-mywork-390.png, stu-videos-390.png); Schedule.tsx fixed by the lead (1e92bb0d). Not fixed: `TAB_LABELS` `"/student/dashboard": { schedule: "Schedule", reports: "Exam reports" }` (breadcrumbs.ts:85) is the shell title at a desktop width (Layout.tsx:125-126, `pageTitle`), so the same screen is "Schedule" in the header and "My classes" on the pill and the title; the pill "Reports" is "Exam reports" in the header. |
| N7 teen hand-in words outside the modal | **Fixed (code)** | HandInMoment.tsx:44-52, 71-75. DOM-level `aria-hidden` on the last `[data-hec-seal]`; works because `showSeal` appends synchronously (showSeal.tsx:13-18). The video path still has it (S1). |
| N8 reward moment keeps no focus; tap on card closes | **Fixed (code)** | RewardMoment.tsx:73-82 (Tab cycles the card's buttons), 136-139 (`stopPropagation`, `cursor-default`). |
| N9 install control is the browser's | **Not fixed** (shell, lead) | stu-home-teen-dark-1280.png x 1066-1168, y 16-51 grey slab; zoom200-stu-home-1280.png x 853-1056, y 32-104. |
| N10 schedule "today" on the device | **Fixed (code)**, one read left | StudentScheduleCalendar.tsx:95-98, 291, 331, 348, 476, 589 use `todayKey()` / `nowBangkok()`. The 90-day streak read still uses `dayjs()` (the builder asked for a go; a read argument). |
| N11 Pip outlasts the moment | **Not fixed** (fx, lead) | PipImage.tsx:68-79 three hops of 0.5 s. |
| R6 2.1 hierarchy: Also open amber | **Fixed (seen)** | stu-home-teen-390.png y 610-640 neutral clock badge. |
| R6 consistency: brass "Start" | **Fixed (seen)** | stu-homework-list-390.png y 473-517, stu-homework-dialog-1280.png y 568-612 ink. |
| m10 residue: dates | **Partly** | StudentLedger, PointsBreakdownChart, AssignmentsList now day-month (code). Videos still "Nov 28 / Nov 21 / Nov 10" (stu-videos-390.png y 371-444; VideoProgressCard.tsx, ClassVideoWall.tsx: not the package's files). |
| M3 residue: absent list below the fold | **Fixed (seen)** | stu-schedule-390.png y 425-447 "Absent · Mon 16 Nov" in red with its icon, above the grid. |
| Sonner surface on Aurelia tokens | **Not fixed** (ui/sonner.tsx:15, lead) | |

## 4. New findings, most severe first

No Blockers.

### Majors

**[Major] S1. Video homework hands in through the old flow, inside the same homework sheet: an emoji toast, an English Seal outside the modal, the server's words on failure, a Grade 1-3 recorder for every band, and the sheet closes with no saved result.**
- Evidence (code; no video homework was captured in r6 or r7):
  - HomeworkSubmission.tsx:146-148: when the homework is `submission_type = 'video'`, the sheet's answer step is `<VideoHomeworkSubmission ... onSuccess={props.onSuccess} kid />`. `kid` is passed for every band, teens included; AGENTS.md says `kid` is the Grade 1-3 form (three steps, big buttons, Vietnamese under English). `onSuccess` is the sheet's `closeAndRefresh` (HomeworkDetailDialog.tsx:372), and the phase is reported as `"other"` (HomeworkSubmission.tsx:137-139), so the foot has no primary, the saved result and "Next homework" never come, and `HandInMoment` is never shown.
  - VideoHomeworkSubmission.tsx:183-185, on success: `toast.success(kid ? "🎉 Great job! Your video is on its way to your teacher! · Video đã được gửi cho cô giáo!" : ...)` and `showSeal("Sent to your teacher")`. An emoji and "!" in every band (the owner's ruling, STU-PAGES-R2 ruling 7, quoted at HomeworkSubmission.tsx:389: "no emoji and no exclamation in any band"); Vietnamese glued on with "·" for teens too; "cô giáo" where the journey says "cô/thầy"; the Seal's own live region appended to `<body>` outside the modal sheet, which is the N7 defect C3 just fixed for written homework; the Seal's words in English only.
  - VideoHomeworkSubmission.tsx:99 throws `Upload failed: ${error.message}` and 192-193 shows `toast.error(e?.message || ...)`: the storage API's own words reach the child, the class R6 N4 and C3 closed everywhere else. The same component is the child's "Record my video" page (StudentRecord.tsx:112).
- Why it matters: video homework is live (9 Nov) and is reached from Home's hero like any other homework. For that kind, the flagship journey's hand-in, the moment, the one primary, the saved result, the way to the next homework and the house's voice are all absent; a teen gets the six-year-olds' recorder and copy; a failed upload shows a technical English sentence to a child.
- Fix (the video component is not the student package's file; the lead assigns it):
  1. Pass `kid` only for the young and early bands: `kid={band === "early" || band === "young"}` from `useAgeBand()` in HomeworkSubmission.tsx:147 (and the same rule in StudentRecord.tsx:112).
  2. Give `VideoHomeworkSubmission` an `onSent` callback and let `HomeworkSubmission` own the moment: on success show `HandInMoment` (it already speaks from inside the sheet), then report phase `"result"` so the foot shows "Next homework" / "See what's next" with `stayOnResult={live}`, as the written form does. Drop the component's own `toast.success` and `showSeal` when it is inside the sheet (a prop such as `quietSuccess`), and on the Record page replace them with the student copy (`handin.sent` / `handin.sentExcl` with `Bi`, no emoji, no "!").
  3. Failure: `console.error(e)` and a `studentCopy` line with Vietnamese for `viBeneath` ("Your video was not sent. Check the internet and try again." / Vietnamese), never `e.message`; keep the retry the component already has.
  4. Add a video homework to the preview (`screen=student-homework&homework=<a video id>`) and shoot it at 375 in the teen and young bands, before and after Send.
  - Files: `src/components/student/HomeworkSubmission.tsx` (student), `src/components/video-homework/VideoHomeworkSubmission.tsx`, `src/pages/StudentRecord.tsx`.

### Minors

**S2. "Handed in early" lands on the sheet's foot at the moment of almost every hand-in, in Vietnamese for every band, and says "early" on the due day.** HomeworkSubmission.tsx:369 treats any first hand-in before 23:59 of the due date as early, and 391-393 fires `toast.success("Handed in early", { description: vi })` inside the mutation, before `onSuccess`, so on a phone it rises full width at the bottom, over the foot where "Next homework" is about to appear, while the hand-in moment plays. This is R6 N3's class, fixed only for the check-in. Fix: return the bonus result from the mutation and say it after the moment (as a line in the saved result, "+5 for handing in on time", or held like the check-in until no sheet covers the page); show the Vietnamese only for `viBeneath`; word it "Handed in on time" unless the hand-in is before the due DAY. File: `HomeworkSubmission.tsx`. (The +5 itself is the server's trigger; only the words change.)

**S3. The answer box's toasts give Vietnamese to every band.** HomeworkSubmission.tsx:288, 291, 433, 462, 482 pass `{ description: vi(k) }` unconditionally, while the check-in (useLoginChallenge.ts:22-25) and the catalogue (ClassCatalog.tsx:50) now follow `viBeneath`. Fix: a `sayLine(k)` helper as in ClassCatalog. File: `HomeworkSubmission.tsx`.

**S4. The schedule's "Your next class" says "No more classes this month." when the next class is two days away.** stu-schedule-390.png (shot on Mon 30 Nov in the evening, after the 17:30-19:00 lesson): "Your next class / No more classes this month." while the class meets Mon/Wed and Wed 2 Dec is in the grid (greyed, empty, because the read is month-scoped). StudentScheduleCalendar.tsx:344-357 searches only the month's read ("nothing is guessed beyond the month"). After the month's last lesson, every day until the 1st the page's lead line answers nothing; R6's shot was taken in the afternoon and did not show it. Fix: when `nextClass` is null and `isThisMonth`, run one small read of the child's sessions from tomorrow to +14 days (same columns and filters as the month read, `limit(1)`), and show it as today; only when that read answers empty say "No class is planned in the next two weeks." A failed read keeps today's sentence. File: `StudentScheduleCalendar.tsx`.

**S5. The shell and the page start on two different left edges at desktop widths.** w-stu-home-1440.png: nav "Home" at x 48, logo at x 36, page content at x 144; w-stu-home-1920.png: nav at x 288, page at x 384; stu-home-teen-1280.png: nav at x 28, page at x 64. Every student page shows it (stu-lessons-1280.png, stu-gallery-1280.png). Cause: the header and nav use the shell's `container mx-auto px-4` (Layout.tsx:211), while the page sits in that container's `<main>` (246) and then in the Page's own `max-w-6xl` centred column (aurelia/Page.tsx:11), so from about 1200 px the two edges part by (container - 1152) / 2. Fix: one edge for both: either the header's and nav's inner row also take `max-w-6xl mx-auto` on the student and family shell, or the workspace Page drops its own max-width inside that shell. Check at 1024, 1280, 1440, 1920 that the logo, the first nav item and the page title start on one line. Shell file (Layout), lead.

**S6. The catalogue's pending-requests read swallows its error.** ClassCatalog.tsx:104-115 reads `enrollment_requests` with `const { data } = await ...` and treats a failure as "none pending", so a class the child already asked for shows "Request to join" again and a second request can be sent (or fails with the generic toast). Fix: throw the error; while that read is failed, show the cards with the button disabled and a one-line `ErrorState`-style note with Retry above them ("We couldn't check your requests."). The insert is unchanged. File: `ClassCatalog.tsx`. Also: "Sending…" in the dialog's button is English only (298); use `Bi k="cat.sending"`.

**S7. A homework due today or tomorrow says so twice, on the sheet and on its list card.** c3-homework-soon-375.png y 112-140 (badge) and y 190-205 (the date line); stu-homework-dialog-1280.png, "Spelling list 12": badge "Due tomorrow" (y 777) and line "Due tomorrow" (y 880). The cause is `dateLine` returning `next.dueToday` / `next.dueTomorrow` (homework/homeworkLook.ts:75-76) where `calmState` already put the same words in the badge (49-50). Fix: for days 0 and 1 the date line gives the date itself ("Due Tue 1 Dec"), as it does for every other day ("Due Sat 28 Nov", stu-homework-dialog-390.png y 168), and the relative word stays in the badge. File: `src/components/student/homework/homeworkLook.ts`.

**S8. The school mark is drawn twice at the top of Home, three marks with Pip.** stu-home-teen-390.png: the shell logo (y 12-48) and the eyebrow's logo (y 78-115); stu-home-junior-390.png adds Pip beside them (y 75-150); also at 1280-1920. Fix: drop the eyebrow's logo where the shell header shows the mark (every width here), keeping the date line; or keep it only on the early band's door. File: the home greeting (`home/*Home.tsx` header), student package.

**S9. On a 768 tablet the assistant button covers a row's "Open".** w-stu-home-768.png x 690-745, y 828-876 over the third Also open row ("O" of "Open" visible at x 690). The student `<main>` keeps room BELOW for the button (Layout.tsx:243-246, `pb-[calc(var(--hec-bottom-bar)+4rem)] md:pb-24`), not beside it, and from `md` the rows' actions sit at the right edge, where the button floats. At rest this covers a link label, not just a border as at 390. Fix: an end inset (`md:pr-16 lg:pr-0` or the button's width) on the student `<main>` between `md` and the width where the page's own margin clears it (about 1280: stu-home-teen-1280.png shows it clear), or move the button above the bottom bar's line. Shell, lead.

**S10. The foot's quiet way back starts 12 px inside the sheet's content edge.** stu-homework-dialog-390.png: "Back to my homework" text at x 93, the primary and every step at x 81 (`px-3` on BACK, HomeworkDetailDialog.tsx:89-93). Fix: `-ml-3` on BACK below `sm` (the target keeps its 44 px height). File: `HomeworkDetailDialog.tsx`.

Carried, not re-argued: N9 install control, N11 Pip hops, the sonner surface, lesson reads in sequence with signed URLs per item (m14), the talk share in the child bands (owner), the five bilingual components, the shell nav as buttons, the teen ring remembered per load, pill tabs against underline tabs, the 90-day streak read on the device day, the videos' "Nov 28".

## 5. Claims in C3-STU.md checked against the code

| Claim | Holds? | Evidence |
|---|---|---|
| N1: two rows below `sm`, primary full width, no label broken at 375 | Yes for junior/teen (seen at 375, 390) | HomeworkDetailDialog.tsx:89-100, 432-441; c3-homework-soon-375.png. Young/early "English on one line with Vietnamese beneath" not shot. |
| N2: four states, sentence case, Bi, aria-hidden icons, sonner, no fixed entrance | Yes (ready seen; others code) | ClassCatalog.tsx:53-176, 186-257. One read still swallows errors (S6). |
| N3: held, said 320 ms after no sheet covers, on unmount onto a student page, `viBeneath` | Yes | useLoginChallenge.ts:21-52, 199-204; StudentAssignments.tsx:151-172. |
| N4: "No server words reach a child in student files" | True for `src/components/student` and `src/pages/Student*`; false for what a child sees | VideoHomeworkSubmission.tsx:99, 193 (S1). |
| N5: Home mounts the grade moment with the same seen record | Yes | BandHome.tsx:76-86. |
| N6: one name on pill and title, sentence case | Yes on the page; the shell title differs at desktop | breadcrumbs.ts:85 (flagged by the builder as not theirs; still open at HEAD). |
| Absent lines above the month on a phone | Yes (seen) | stu-schedule-390.png y 425-447. |
| N7: teen words inside the sheet, Seal region hidden | Yes (code) | HandInMoment.tsx:44-52, 71-75. |
| N8: Tab kept in the card, card tap does not close | Yes (code) | RewardMoment.tsx:73-82, 136-139. |
| N10: school day for today/tomorrow/past/future/next class | Yes, except the 90-day read (declared) | StudentScheduleCalendar.tsx:95-98, 348. |
| Also open neutral; list Start ink; day-month dates in ledger/chart/list | Yes (first two seen) | stu-home-teen-390.png; stu-homework-list-390.png. |
| "Every write and rpc keeps its arguments byte for byte" | Yes in the diff read | Only the catalogue's `classes` read changed (it now throws). |

## 6. What is genuinely good and must not be lost

- The phone foot: one full-width ink primary at the thumb, the way back on its own row, nothing broken over two lines (keep it when S1 brings the video flow into it).
- A catalogue that can no longer say "the school has no classes" when it simply failed to read.
- The check-in held while a sheet covers the page, and never lost when the page goes.
- One seen record for the grade moment across Home and the homework page, so it plays once, wherever the child is.
- A reward card that keeps focus and does not vanish when tapped.
- Absent said in full above the month on a phone, in red with its icon and its word.

## 7. What I could not judge

- Any motion as seen (hand-in moment, grade moment on Home and after a sheet, Seal, Pip). Judged from code.
- The desktop homework dialog after the N1 change: stu-homework-dialog-1280.png (same URL as R6's, `screen=student-homework&born=2009&homework=hw-late`) shows the list with no dialog. The code that opens it did not change in a way I can see (StudentAssignments.tsx:141-144; HomeworkDetailDialog.tsx:472-486), so this is most likely a capture failure, but it must be re-shot before anyone calls the desktop foot fine.
- The young and early sheet foot at 375/390, the catalogue's failed, empty and loading states, the check-in toast's timing, the grade moment on Home, "See it", and any video homework: none was captured though the status file gave the URLs.
- Whether the fallback-looking serif on stu-inactive-390.png ("Welcome back, Anh.", "Choose a class") is Newsreader not yet loaded in that capture (`--hec-font-display` lists "Newsreader Fallback"); the same component's headings use `font-display` like Home's.
- A signed-in run against the deployed backend.

## 8. What would raise each score to its bar

- **Homework journey (82.0 to 95):**
  - S1 (functional to 5, accessibility and consistency up), S2 and S3 (hierarchy to 5, consistency).
  - Shots of the young and early foot at 375 and 390, the desktop dialog at 1280, and a video homework before and after Send (responsive and visual to 5).
  - N11 and a capture of the hand-in and grade moments (animation to 5).
  - The sonner surface on Aurelia tokens (lead), and the answer box not waiting on the video and quiz lookups before drawing the written form (performance).
  - S7, S10.
- **Teen and junior home (87.0 to 95):** N9 and S5 in the shell (visual, responsive, accessibility), S8, S9, the shell nav as links (navigation), the teen ring per day (animation), the sonner surface (consistency).
- **Young and early home (88.0 to 95):** the assistant button clear of the young hero at rest, N9, S8, N11 (Pip now also plays in the grade moment on Home), a 375 shot of both bands, the shell nav as links.
- **Lessons (79.0 to 90):** m14 (parallel reads, signed URLs only for what is on screen), the owner's ruling on the talk share, the five bilingual components.
- **The rest (79.0 to 90):** S4 (hierarchy), S6 and the video path's server words (functional to 5), breadcrumbs.ts:85 "My classes" / "Reports" and the videos' dates and emoji (consistency to 4), and 390 shots of the journal, resources, analytics and the catalogue's states.
