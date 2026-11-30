# R6-STUDENT: independent review of the student portal after the corrective round C2 STU

Reviewed: the working tree of `.claude/worktrees/aurelia-cont` (= main `800907af` plus docs, HEAD `16398b7a`). Diff read: the C2 STU merge `cffd1f89` (`git diff a9920a2f cffd1f89`, 30 files), the lead's shell commit `bb75675c` (install control), and what later merges changed in student files (`StudentLessonReports.tsx` from C2 FAM). Status file `C2-STU.md` checked against the code, not trusted. Screenshots: the 24 in `scratchpad/aurelia-cont-shots/r6/student/` against the 23 in `r5/student/`; viewport-only (900 px tall at 1280, a 390 phone frame), made-up data, reduced motion forced. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database.

## 1. Verdicts

- (1) Student home, teen and junior: **84.0/100 - NEEDS REFINEMENT** (R5 81)
- (2) Student home, young and early: **87.0/100 - NEEDS REFINEMENT** (R5 84)
- (3) The homework journey (list, sheet, hand-in, saved result, failure and retry): **83.4/100 - NEEDS REFINEMENT** (R5 76)
- (4) Lessons, a lesson, class reports: **79.0/100 - NEEDS REFINEMENT** (R5 78)
- (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, not-in-a-class: **76.0/100 - NEEDS REFINEMENT** (R5 73.4)

Bars: homes and the homework journey 95, other student pages 90, no category under 4. Nothing passes. (3) and (5) each have a category at 3.

What moved: C2 did what R5 asked, file by file, and the code for the three Majors is careful. The hand-in moment is now drawn above the sheet and never blocks a tap. A grade moment waits while a sheet is open and is recorded as seen only when it is on screen. The schedule's cells hold at 390 px. The way back names its destination, focus opens on the title and follows "Next homework", "Handed in" is said once, the check-in is celebrated only when both writes were kept, and drafts expire and are never written back after a hand-in. What holds the journey down now is mostly new, and most of it was caused by the fixes. The longer "Back to my homework" squeezes the pinned primary, so on a phone "Write my answer" and "Next homework" break over two lines. The check-in toast still lands on the sheet's primary. The moments the round was about were not captured. In group (5), the class catalogue, which is the inactive child's only task, has no failed or empty state, and its r6 shot is blank.

## 2. Scoring

### 2.1 Student home, teen and junior (84.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The page is unchanged and calm at 1280, light and dark (stu-home-teen-1280.png, -dark-1280.png). The install control now sits on the header line (stu-home-teen-390.png y 12-46), but it is the browser's own grey control, a mid-grey slab in dark (x 1066-1168, y 16-51). |
| Information hierarchy and usability | 15 | 4 | 12 | "7 things are open." then one hero with one verb. The most saturated mark on the page is still the amber "Due tomorrow" in Also open (y 625 at 390), not the hero. |
| Animation and interaction (from code) | 15 | 4 | 12 | Draw-once-per-day ring, ticks and Seal. The teen LivingRing still remembers per page load only (carried). |
| Functional completeness | 15 | 5 | 15 | Also open now uses the hero's own order (StudentDashboard.tsx:229-233, `actionOrder`; m5). Every link carries FROM_HOME, so the sheet offers the right way back (NextThing.tsx:155-158, HomeSections.tsx:41-44, StudentDashboard.tsx:536). The figures wait for their read. |
| Navigation and discoverability | 10 | 4 | 8 | Real links. The shell nav is still buttons (carried from R4). |
| Responsive behaviour | 8 | 4 | 6.4 | 390 is clean. The install control is about 34 px tall in a 61 px bar (shell). No 1024 shot. |
| Accessibility | 7 | 4 | 5.6 | 56 px row links with rings; loading shapes are `role="status"`. |
| Performance | 5 | 5 | 5 | One homework read, which seeds the homework page's cache. |
| Design consistency | 5 | 4 | 4 | The clock is now on every "Due today / tomorrow" (m7, seen at y 625). The list's primary "Start" is still brass while the home's and the sheet's primaries are ink (stu-homework-list-390.png y 473-517). |
| **Total** | | | **84.0** | |

### 2.2 Student home, young and early (87.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The early door and Listen sit above the fold (stu-home-early-390.png). The assistant button still rests on the young hero card's lower edge, beside Listen (stu-home-young-390.png x 392-438, y 700-745). |
| Information hierarchy and usability | 15 | 5 | 15 | One card, one verb, Listen; bilingual throughout. |
| Animation and interaction (from code) | 15 | 4 | 12 | The InkRing ribbon draws once a day; StarJar drops once; Pip loops only with a slot. |
| Functional completeness | 15 | 5 | 15 | WeekPath now uses the Hanoi week, as the strip does (WeekPath.tsx:32-36, `nowBangkok`; m15). The links carry FROM_HOME. |
| Navigation and discoverability | 10 | 4 | 8 | Four big doors (early); Me and More (young). |
| Responsive behaviour | 8 | 4 | 6.4 | Clean at 390 apart from the shell button over the card. |
| Accessibility | 7 | 4 | 5.6 | 72 px early targets, Listen, `lang="vi"`. |
| Performance | 5 | 5 | 5 | As 2.1. |
| Design consistency | 5 | 4 | 4 | Clock badges now match the homework screens; the brass versus ink primary as in 2.1. |
| **Total** | | | **87.0** | |

### 2.3 The homework journey (83.4)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The saved result now says "Handed in" once, as a leaf tick and the sentence with its time (stu-homework-saved-390.png y 560-640). The PDF no longer opens wearing a ring (stu-homework-dialog-390.png y 432-476). The text read-back is now captured (stu-homework-saved-text-390.png). Against this, the pinned primary breaks over two lines (N1). |
| Information hierarchy and usability | 15 | 4 | 12 | The way back says where it goes ("Back to my homework" from the list; "Back to Home" only from Home, HomeworkDetailDialog.tsx:392-407). The verb follows the state. On the day's first visit the check-in toast covers that verb for about 4 s (N3). |
| Animation and interaction (from code) | 15 | 4 | 12 | Hand-in card and Seal are at `z-[110]`, above the `z-[100]` overlays, `pointer-events-none`, and never close a dialog the child is editing in (HandInMoment.tsx:79, showSeal.tsx:17, HomeworkSubmission.tsx:532-536). The grade moment is held while a sheet is open and comes up 320 ms after it has left (GradeCelebration.tsx:76-97). The sheet enters in `--hec-motion-overlay`, instantly at Off (HomeworkDetailDialog.tsx:77-79, 135). Residue: Pip's three 0.5 s hops still outlast the 1.2 s moment and are cut mid-air (PipImage.tsx:68-79). None of this was captured. |
| Functional completeness | 15 | 5 | 15 | URL = sheet. The grade moment is no longer lost (M2). The check-in reads both errors and stays silent on failure (useLoginChallenge.ts:160-182). A draft is never written back after a hand-in, expires after 14 days, and is pruned only after a successful list read (homeworkDraft.ts, StudentAssignments.tsx:128-131). The writes are byte-identical. Residue: the grade moment lives only on the bare list (N5). |
| Navigation and discoverability | 10 | 5 | 10 | Back closes, reload reopens, "Next homework" keeps the history state (StudentAssignments.tsx:181-193). Focus lands on the title when the sheet opens and after Next (HomeworkDetailDialog.tsx:136-139, 185-194). |
| Responsive behaviour | 8 | 3 | 4.8 | The foot does not fit a phone. "Write my / answer" and "Next / homework" each take two lines at 390 (stu-homework-dialog-390.png y 775-830; stu-homework-saved-390.png and -saved-text-390.png y 783-830). It is narrower at 375, and in the young and early bands both buttons add a Vietnamese line. No 375 shot. |
| Accessibility | 7 | 4 | 5.6 | m2 and m3 are fixed, and the moment's words come from a status line inside the sheet. The teen's words are spoken only from outside the modal (N7). The grade moment is an `aria-modal` dialog with no focus trap (N8). |
| Performance | 5 | 4 | 4 | Unchanged: the answer box waits on two lookups, and every homework visit runs the streak read and the check-in writes. |
| Design consistency | 5 | 4 | 4 | The journey now uses one toast system and one button recipe, and says "cô/thầy". Residue: the check-in toast shows Vietnamese to the teen and junior bands, which see it nowhere else. Sonner's toasts are styled `glass-premium shadow-2xl` (ui/sonner.tsx:15), not the Aurelia surface. The list's "Start" is brass. |
| **Total** | | | **83.4** | |

### 2.4 Lessons, a lesson, class reports (79.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Timeline and reading width hold (stu-lessons-1280.png). The lesson eyebrow is now two plain lines, class then date (stu-lesson-checked-390.png y 140-170; m14). |
| Information hierarchy and usability | 15 | 4 | 12 | "Notes your teacher edited" versus "The computer's estimate" holds. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged; nothing replays. |
| Functional completeness | 15 | 4 | 12 | Every read fails visibly. The child's own login now waits for the role before reading (StudentLessonReports.tsx `authLoading`, from C2 FAM). The talk share still reaches the young, junior and teen bands, pending the owner's ruling (carried). |
| Navigation and discoverability | 10 | 4 | 8 | "Daily class reports", "All lessons". |
| Responsive behaviour | 8 | 4 | 6.4 | Clean at 390 and 1280. Nothing else seen. |
| Accessibility | 7 | 4 | 5.6 | Heading order; the attendance chip has icon, word and Vietnamese. |
| Performance | 5 | 3 | 3 | Not done (m14): reads still run one after another, with a signed URL per resource and per work item on every refetch (StudentLessonDetail.tsx:116-132). |
| Design consistency | 5 | 4 | 4 | The subtitle no longer promises feedback (stu-lessons-1280.png y 229). The title "My Lessons" is in title case while the neighbouring pages use sentence case (N6). The five bilingual components are still deferred. |
| **Total** | | | **79.0** | |

### 2.5 The other student pages (76.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The schedule's days stay inside their cells. The absent day keeps its tint and icon, and today has an inset ring and an underline (stu-schedule-390.png y 590-780; M3). My classes is no longer a box around boxes (m9). The inactive shot shows nothing under "Choose a class" (N2). |
| Information hierarchy and usability | 15 | 4 | 12 | Schedule leads with "Your next class". Defend says what is defended and which stage. |
| Animation and interaction (from code) | 15 | 4 | 12 | The analytics stagger respects the levels. The catalogue's card entrance does not: it uses fixed framer values with only the OS setting (ClassCatalog.tsx:128-133; Layout's `MotionConfig reducedMotion="user"`), so Calm and Off still fade from 0. |
| Functional completeness | 15 | 3 | 9 | "Absent" is said in full under the month on a phone (StudentScheduleCalendar.tsx:619-638). Defend's toasts no longer print the server's words (StudentDefendLevel.tsx:262-273). But the class catalogue turns a failed or empty read into a blank region (N2), and six other student components still show the server's message (N4). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged and sound. |
| Responsive behaviour | 8 | 4 | 6.4 | The schedule is whole at 390 (M3). My Work, Videos, Defend and SRS are clean. |
| Accessibility | 7 | 4 | 5.6 | A day button's name now carries "Today" and the day's marks (StudentScheduleCalendar.tsx:454-460, 519). The catalogue's icons have no `aria-hidden` (ClassCatalog.tsx:140, 165, 180). |
| Performance | 5 | 4 | 4 | Month-scoped reads on the schedule. |
| Design consistency | 5 | 3 | 3 | The videos still say "Nov 28" (stu-videos-390.png y 371-444; VideoProgressCard.tsx:84, ClassVideoWall.tsx:112). One screen says "My Classes" (pill) and then "My classes" (title), each with its own Vietnamese (N6). The catalogue uses the radix toaster, English only, and Title Case buttons. Pill tabs (Me) sit beside underline tabs (Homework). |
| **Total** | | | **76.0** | |

## 3. R5 finding -> state

| R5 | State | Evidence |
|---|---|---|
| M1 hand-in moment under the sheet | **Fixed (code; not seen)** | HandInMoment.tsx:79 `z-[110] pointer-events-none`, showSeal.tsx:17 `z-[110]`; the words are in a status line inside the sheet (62-66). No frame of the moment over the sheet in r6. The teen announcement is still outside the modal (N7). |
| M2 grade moment lost behind the sheet | **Fixed (code; not seen)** | GradeCelebration.tsx:76-97, 141-147; HomeworkView.tsx:290-297, 362. `selectedHomework` is derived in the same render as the list (StudentAssignments.tsx:139-142), so there is no first frame where it is unpaused. RewardMoment ignores an earlier or held Escape (RewardMoment.tsx:66-79). Residue N5. |
| M3 schedule breaks at 390 | **Fixed (cells seen; absent list not seen)** | stu-schedule-390.png: 16 has tint, icon and star inside the cell, and 30 has an inset ring and underline. The "Absent · Mon 16 Nov" line is below the fold. |
| m1 Back to Home from the list | **Fixed** (seen from the list) | stu-homework-dialog-390/1280.png "Back to my homework". The Home path was not shot. This fix caused N1. |
| m2 PDF focused with a ring | **Fixed** | No ring in stu-homework-dialog-390.png; `onOpenAutoFocus` -> title. |
| m3 focus lost after Next | **Fixed (code)** | HomeworkDetailDialog.tsx:192. |
| m4 "Handed in" three times | **Fixed** | stu-homework-saved-390.png: header badge + one sentence. |
| m5 Also open order | **Fixed (code)** | `actionOrder` in StudentDashboard.tsx:233. |
| m6 check-in toast | **Partly** | Both errors are now checked, through sonner, with no emoji. It still lands over the sheet's pinned primary on the first visit, and shows Vietnamese to every band (N3). |
| m7 triangle versus clock | **Fixed** | stu-home-teen-390.png y 625. |
| m8 sheet 500 ms, Calm / Off ignored | **Fixed for this sheet only (code)** | HomeworkDetailDialog.tsx:77-79, 135. ui/sheet.tsx:39 still has `duration-500` for every other sheet. Whether `animation-duration` wins in CSS order was not verified. |
| m9 My Classes box | **Fixed** | stu-schedule-390.png. A new naming clash came with it (N6). |
| m10 dates and words | **Partly** | Schedule popover, analytics, Today/Tomorrow bilingual, "cô/thầy" fixed. The videos still say "Nov 28", as do StudentLedger, PointsBreakdownChart and AssignmentsList (left by C2 as outside its files). |
| m11 Defend prints server text | **Fixed for Defend**; class open elsewhere | StudentDefendLevel.tsx:262-273; see N4. |
| m12 duplicate button recipes | **Fixed** | HomeworkSubmission.tsx:84-87. |
| m13 read-back not evidenced | **Partly** | stu-homework-saved-text-390.png shows "What you handed in" with the text. The photo is below the fold, and the waiting state, failure alert, restored draft and both moments are still uncaptured. |
| m14 lessons residue | **Partly** | Subtitle and eyebrow fixed (seen). Signed URLs per item not done. |
| m15 WeekPath device week | **Fixed (code)** | WeekPath.tsx:35-36. |
| m16 shell Install and assistant button | **Partly** | Install is on the header line (bb75675c). It is still the browser's 34 px grey control (N9). The page already pads its end for the assistant button (Layout.tsx:246), so the overlap at rest is the floating button's nature. |
| m17 no continuation; Pip outlasts the range | **Partly** | "See it" added (GradeMoment.tsx:45). Pip still makes three 0.5 s hops (PipImage.tsx:68-79). |
| m18 four primaries in the catalogue | **Fixed (code)** | ClassCatalog.tsx:190-197 `variant="outline"`. The r6 shot shows no cards at all (N2). |

## 4. Findings, most severe first

No Blockers.

### Majors

**[Major] N1. On a phone, the homework sheet's primary breaks over two lines in every state.**
- Evidence: stu-homework-dialog-390.png y 765-830 shows "Write my / answer" with the pencil stranded on the left. stu-homework-saved-390.png and stu-homework-saved-text-390.png y 781-830 show "Next / homework". In R5 (`r5/student/stu-homework-dialog-390.png`) the same button was one line beside "Back to Home". Code: the way back is `max-w-[48%] shrink` (HomeworkDetailDialog.tsx:82). The primary and the answer box's slot are `min-w-0 flex-1` (HomeworkDetailDialog.tsx:376, 414). `BUTTON` adds `px-6` (nova/ivory.ts:35). The new "Back to my homework" (m1) takes about 165 px of the 358 px row, which leaves the primary about 180 px for a label of about 200 px.
- Why it matters: this is the owner's first checkpoint, and on the phone it is the one action pinned in thumb reach. At 375 it is narrower still. In the young and early bands both buttons carry a Vietnamese line, so the foot grows to four lines and eats the sheet.
- Fix: keep the primary on one line and let the quiet way back give way. Below `sm`, make the foot `flex-col-reverse gap-2`: the primary goes full width on its own row, and "Back to my homework" / "Back to Home" becomes a quiet text link (`min-h-hec-target`, left-aligned) above it. Alternatively, keep one row, give the primary `shrink-0 whitespace-nowrap` and the back link `min-w-0 flex-1` so it wraps instead. The answer box's `PRIMARY` (HomeworkSubmission.tsx:87, used at 505 and 515) is portalled into the same slot, so it needs the same treatment. Re-shoot at 375 and 390 for junior (`born` unset) and young (`born=2018`), in the form, sending and saved states. Files: `src/components/student/HomeworkDetailDialog.tsx`, `src/components/student/HomeworkSubmission.tsx`.

**[Major] N2. The class catalogue, the inactive child's only task, shows nothing when its read fails or returns no classes.**
- Evidence: stu-inactive-390.png. Under "Choose a class / Send a request to join" the page is empty from y 300 to the bar. R5's shot had the cards. The headings are in the fallback serif, so this frame was probably captured early, possibly while the cards were still at opacity 0. Whatever the cause in this frame, the code draws exactly this blank in two real cases:
  - A failed read: `const { data } = await supabase...; if (!data) return [];` swallows the error (ClassCatalog.tsx:29-35).
  - Zero open classes: the grid maps an empty array (122-123), and there is no empty state.
- Also in this file:
  - Loading is a centred spinner, not a shaped skeleton (112-118).
  - The request's failure toast prints `err.message` to the child (108). That is the class R5 m11 fixed in Defend.
  - Its toasts go through the radix toaster in English only (102, 108).
  - Its strings are English and Title Case ("Request to Join", "Request Pending", "Send Request", 185-200, 218-238).
  - The card entrance fades from opacity 0 even at Off (128-133).
- Why it matters: for a child whose classes ended, this list is the page. A failed read looks like "the school has no classes", with no Retry and no next step. The contract says a failed read never looks like "nothing to show".
- Fix:
  - Return `{ data, error }` and throw the error.
  - Failed read: `ErrorState` with `onRetry={refetch}`.
  - Empty list: `EmptyState kind="none"` ("No classes are open for joining right now. Ask at the front desk.", with Vietnamese beneath, new `studentCopy` keys).
  - Loading: two `SkeletonCard`s.
  - Toasts: sonner with student copy; `console.error` the server's message instead of showing it.
  - Entrance: gated by `useMotionLevel()` (none at Off), or dropped.
  - Icons: `aria-hidden`.
  - Strings: through `Bi`, in sentence case.
  - Re-shoot the inactive and demo screens after the font has loaded.
  - File: `src/components/student/ClassCatalog.tsx`.

### Minors

**N3. The check-in toast lands on the sheet's primary, on the journey's own landing (m6 residue).** On the day's first homework visit, which is the Home -> exact homework landing, `toast.success(...)` fires once the check-in writes answer (useLoginChallenge.ts:168-174). On a phone, sonner puts it full width at the bottom, above every layer, for about 4 s: over "Write my answer". It carries the Vietnamese line for every band. Fix: hold it until no sheet is open (StudentAssignments knows `wantedHomework`; pass a `quiet` flag or fire it from the page when `selectedHomework` is null), or place student toasts at the top. Show the Vietnamese description only when `viBeneath`. Files: `src/hooks/useLoginChallenge.ts`, `src/pages/StudentAssignments.tsx`.

**N4. The server's words still reach the child in six student components.** `toast.error(..., { description: e.message })` or `err.message` appears in:
- MyWorkGallery.tsx:51 and 59 (share and unshare, on stu-mywork-390.png's "Stop sharing")
- SrsReviewDeck.tsx:178 (vocabulary review)
- LearningJourneyCard.tsx:47
- StudentProfileEdit.tsx:77 and 123
- ProfilePictureUpload.tsx:91
- ClassCatalog.tsx:108 (N2)

All are English only. Fix: the Defend pattern (`console.error`, plus a `studentCopy` line saying what to do, with Vietnamese). Files as listed.

**N5. The grade moment lives only on the bare homework list.** It is mounted only by HomeworkView (HomeworkView.tsx:290, 362) and only for grades from the last 48 h (GradeCelebration.tsx:98-101). The journey C1 built (Home -> exact homework -> "Back to Home") never shows the list without a sheet, so a child who always works from Home lets a grade expire uncelebrated. That is zero times, not once. Fix: also mount `GradeCelebration` on Home (BandHome, after LevelGate's claim; `claimMoment` already keeps it to one moment a visit), or drop the 48 h cutoff for the newest unseen grade. Files: `src/components/student/home/BandHome.tsx`, `src/components/student/GradeCelebration.tsx`.

**N6. One screen, two names, and mixed title case.** stu-schedule-390.png shows the pill "My Classes" (y 99) above the title "My classes" (y 167). The sources are `nav.schedule` "My Classes / Lớp của con" (student.ts:39) and `sched.title` "My classes / Lớp học của con" (studentPages.ts:35); Schedule.tsx:36 says "My Classes" too. The page titles mix "My Lessons", "My Work", "My Videos", "Class Gallery" and "Defend My Level" with "My homework", "My classes", "Record my video" and "Daily class reports". Fix: one name and one Vietnamese for the schedule, and sentence case for every student page title (copy files only).

**N7. The teen's hand-in words are spoken from outside the modal sheet.** The inner status line is filled only for the card bands (`show && card`, HandInMoment.tsx:62-66). The teen relies on the Seal's own `role="status"`, which is appended to `<body>` outside the sheet (showSeal.tsx:15-20). The package's own reasoning (HandInMoment.tsx:15-16) says a modal may keep a reader out of that. Fix: fill the inner line for the teen too (`en("handin.teen")`), and make the Seal's label `aria-hidden` when called from here (an option on `showSeal`). Files: `HandInMoment.tsx`, `fx/showSeal.tsx` (lead).

**N8. The grade moment is an `aria-modal` dialog that does not keep focus, and a tap on its card closes it.** The layer is `role="dialog" aria-modal="true"` with `onClick={onClose}` on the whole layer, and the card does not stop the click (RewardMoment.tsx:111-121). Tab leaves Close for the page behind the scrim. A child who taps the grade or the teacher's words, which is the natural "see it" gesture, closes the moment instead. Fix: contain focus (the Radix Dialog primitive already in `ui/dialog`, or a `FocusScope`), and `stopPropagation` on the card so only the scrim and the buttons dismiss. File: `src/components/student/RewardMoment.tsx`.

**N9. The install control is the browser's own (m16 residue).** The `<install>` element now sits on the phone header's line (PWAInstallButton.tsx:79-86). It keeps the UA's look: about 34 px tall (stu-home-teen-390.png y 12-46, under the 44 px target), and a mid-grey slab in dark (stu-home-teen-dark-1280.png x 1066-1168). Fix: below `sm`, put it inside the account menu; elsewhere, wrap it in a 44 px container on `hec-sunken`. Shell file, lead.

**N10. The schedule's "today" is the device's day.** StudentScheduleCalendar.tsx:91, 284, 288, 447 and 560 use `dayjs()`, while WeekPath and the week strip now use Hanoi (m15). This only matters on a phone set to another time zone, but it is the same "one Hanoi rule" R5 asked for. Fix: `nowBangkok()` for `today`, `markShown`, `isFuture` and "Tomorrow". File: `StudentScheduleCalendar.tsx`.

**N11. Pip outlasts the hand-in moment (m17 residue).** `cheer` runs three 0.5 s hops (PipImage.tsx:68-79), so 1.5 s, while the young and early card leaves at 1.2 s (HandInMoment.tsx:31). The third hop is cut in the air as the card fades. Fix: two hops of 0.45 s. File: `fx/PipImage.tsx` (lead).

Carried, not re-argued: lesson reads run one after another, with signed URLs per item (m14); the talk share in the child bands (owner); the five bilingual components (deferred); the shell nav as buttons; the teen ring remembered per load; the brass "Start" on the list against ink primaries elsewhere; pill tabs against underline tabs; the shared `ui/sheet` and `ui/dialog` timings for every other screen (m8).

## 5. Claims in C2-STU.md checked against the code

| Claim | Holds? | Evidence |
|---|---|---|
| Moment above the sheet, never blocks input, words inside the sheet | Yes for junior, young and early; teen only by the Seal outside (N7) | HandInMoment.tsx:62-99 |
| End of the moment does not close a dialog the child is editing in | Yes | HomeworkSubmission.tsx:532-536 with HandInMoment keeping the latest `onComplete` (37-38) |
| Grade moment paused while a sheet is open, recorded only when on screen, comes back after | Yes | GradeCelebration.tsx:76-97, 141-147, 158 |
| Escape that closed the sheet does not dismiss the moment | Yes | It is not mounted for 320 ms; `madeBefore` and `e.repeat` (RewardMoment.tsx:36-41, 70-71) |
| Absent said in full under the month below `sm`; Today inside the cell | Yes (code); the cell part is seen | StudentScheduleCalendar.tsx:466-503, 619-638 |
| No draft written back after a hand-in; 14-day expiry; prune only after a successful read | Yes | homeworkDraft.ts `sent`, `draftExpired`, `pruneDrafts`; StudentAssignments.tsx:128-131 |
| Check-in writes unchanged, order unchanged, celebrated only when both were kept | Yes | useLoginChallenge.ts:121-166 |
| Sheet and dialog at 280 ms, instant at Off | Plausible, unverified | Depends on tailwindcss-animate's `animation-duration` coming after the core rule (the lead's open item) |
| m10 "Today/Tomorrow bilingual" | Yes in the popover; the cell's `aria-label` says "Today" in English only (fine for its purpose) | StudentScheduleCalendar.tsx:454-460, 528-535 |

## 6. What is genuinely good and must not be lost

- The URL as the single source of the open homework, now with the way back read from history state, so Back, reload and "Next homework" all keep it.
- "Seen as shown", now held while a sheet covers the page: a grade is recorded only when the child can actually see it.
- A moment layer that is above everything, takes no pointer events and no focus, and speaks from inside the modal.
- The draft rules: per child and homework, never resurrected after the server answered, expiring, and pruned only after a successful read. The suite now fails on the old module.
- A check-in that says nothing unless both writes were kept, with the writes in the same order.
- Absent on the phone: tint and icon in the cell, the word in full beneath, the day's marks in the button's name.
- Defend's failure toasts: the school's next step, never the server's words.

## 7. What I could not judge

- Any motion as seen, including the hand-in moment over the sheet (every band), the grade moment after the sheet closes, "See it", and the 280 ms sheet. All of it is judged from code.
- Whether the C2 sheet timing class actually wins over `animate-in` / `animate-hec-in` in the built CSS.
- The "Absent · Mon 16 Nov" line, the legend and the page's lower half on the schedule (below the fold).
- The Home -> sheet path ("Back to Home" in the foot), the young and early sheet foot, 375 px anywhere, the failure alert, the waiting state, the restored draft, and the photo read-back.
- Whether the blank catalogue in stu-inactive-390.png is the capture's timing (fallback serif) or an empty read in the preview. N2 stands on the code either way.
- Whether Radix's `hideOthers` hides the Seal's host appended after the sheet opened (N7 is argued from the package's own rule).
- A signed-in run against the deployed backend.

## 8. What it would take to reach the bar

- **Homework journey (83.4 to 95):**
  - N1, re-shot at 375 and 390 in three bands (responsive to 5, visual to 5).
  - N3, so nothing covers the primary (hierarchy to 5).
  - N7 and N8 (accessibility to 5).
  - Captures of the hand-in moment over the sheet and the grade moment after it, with N11 (animation to 5).
  - The sonner surface on Aurelia tokens, and the list's primary in ink (consistency to 5).
  - Performance to 5 by not waiting on the video and quiz lookups before drawing the answer box.
- **Teen and junior home (84 to 95):**
  - The hero as the most salient mark: the Also open "Due tomorrow" in the neutral clock badge, with the warn tone kept for the hero (hierarchy).
  - N9 and the shell nav as links (visual, navigation, responsive).
  - The teen ring remembered per day (animation).
  - One primary colour (consistency).
  - A 1024 render.
- **Young and early home (87 to 95):** the assistant button clear of the hero card at rest (an end inset for the card stack or a smaller button above the bar), N9, and the same colour and nav points.
- **Lessons (79 to 90):** the m14 performance residue, N6, and the owner's ruling on the talk share.
- **The rest (76 to 90):** N2 and N4 (functional to 4), N6 and the video dates (consistency to 4), and 390 shots of the journal, resources, gallery and analytics.
