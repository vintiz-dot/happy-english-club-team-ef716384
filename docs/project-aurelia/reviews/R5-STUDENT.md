# R5-STUDENT: independent review of the student portal after C1 (STU-HW, STU-PAGES) and the earlier STU-HOME r5 / STU-PAGES-R3

Reviewed: the working tree of `.claude/worktrees/aurelia-cont` (branch `aurelia/cont`, HEAD `52772d4b`, = `origin/main` `9650495d` plus one finance commit). Diff read: `git diff 0cce513d..HEAD` over the student files (43 files), plus the student commits between R4's head `4da6537d` and the base (STU-HOME r5 `2daedbc3`, `0bc7078c`, `49ebf2be`; STU-PAGES-R3 `b097bf69`, `66562221`, `3687d829`, `b521d748`, ...), because R4-STUDENT-HOME and R2-STUDENT-PAGES predate them. Status files `C1-STU-HW.md`, `C1-STU-PAGES.md`; the ledger entry "Aurelia review ready: C1 checkpoint 1". Screenshots: the 23 in `scratchpad/aurelia-cont-shots/r5/student/` and `docs/project-aurelia/screenshots/c1/{before,after}/`. All shots are viewport-only (900 px tall at 1280; a 390 phone frame), made-up data, reduced motion forced. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database.

## 1. Verdicts

- (1) Student home, teen and junior: **81/100 - NEEDS REFINEMENT** (R4 77)
- (2) Student home, young and early: **84/100 - NEEDS REFINEMENT** (R4 77)
- (3) The homework journey (list, the sheet, hand-in, saved result, failure and retry): **76/100 - NEEDS REFINEMENT** (R2 "Homework" 70.6)
- (4) Lessons, a lesson, class reports: **78/100 - NEEDS REFINEMENT** (R2 78)
- (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary review, not-in-a-class: **73.4/100 - NEEDS REFINEMENT** (R2: 68.4 / 73.4 / 73.4 for the three groups now merged)

Bars: homes and the learning journey 95 (I hold the homework journey to 95 as the owner's first checkpoint; it fails 90 as well), other student pages 90, no category under 4. Nothing passes.

What moved: the homework journey is now a real journey. The URL is the open sheet, Home links to the exact homework, the saved answer is read back from the server's list, a failed upload or save says which step failed and keeps the text and the photo, and a retry after a failed save does not upload twice. The code for this is careful and the writes are unchanged. The homes are visually identical to the base (before/after shots match pixel for pixel apart from "morning/afternoon"); they rise because STU-HOME r5 closed R4's three Majors and most Minors. Two things hold the journey down, both found in code. First, its signature moment, the hand-in moment, is drawn UNDER the sheet. Second, a grade moment can now be shown behind the sheet and recorded as seen, so it is lost. The schedule's new Absent word breaks on the phone.

## 2. Scoring

### 2.1 Student home, teen and junior (81)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Calm and balanced at 1280 in light and dark: one hero card, a hairline list, a quiet right column (stu-home-teen-1280.png, stu-home-teen-dark-1280.png). Nothing changed visually since the base (c1/before vs r5 teen-390 identical). At 390 the shell's native "Install" element sits across the header (y 8-28) and the assistant button covers row ends (x 392-438, y 720-768). |
| Information hierarchy and usability | 15 | 4 | 12 | "7 things are open." then one hero with one verb, then "Also open" whose last row names the rest (HomeSections.tsx:99-114, R4 F6 closed). The most saturated thing on the page is the amber "Due tomorrow" with a warning triangle on the second row (y 765), not the hero, whose past-due date is neutral. |
| Animation and interaction (from code) | 15 | 4 | 12 | Ring, ticks and Seal now draw once per Hanoi day per child (DrawOncePerDay.tsx, `useFirstArrival`), press 100 ms, page entrance once. Teen LivingRing still remembers per page load only. |
| Functional completeness | 15 | 4 | 12 | The hero and every "Also open" row are now `<Link>`s to `/student/assignments?homework=<id>` (NextThing.tsx:152-165, HomeSections.tsx:41-71). R4 F1-F5 fixed: Hanoi week, no unpaid "+5", the chosen badge drawn on the card (ProfileShareCard.tsx:173-187), the check-in challenge waits for its read (StudentDashboard.tsx:347), and the cache write is guarded (StudentDashboard.tsx:191-214). Residue: "Also open" and "Next homework" order late work differently (m5). |
| Navigation and discoverability | 10 | 4 | 8 | Real links (open in a new tab, survive reload and Back). The shell nav is still buttons, not links (carried from R4 2.4). |
| Responsive behaviour | 8 | 4 | 6.4 | 390 clean apart from the shell overlaps above (m16). No 1024 or 1440. |
| Accessibility | 7 | 4 | 5.6 | Whole-row links of 56 px with focus rings; `role="status"` loading shapes; the "N more" row is a link with its count. |
| Performance | 5 | 5 | 5 | One `get_student_homeworks` read, written into the homework page's cache only when it is the newest answer (R4 F5), so the link opens instantly. |
| Design consistency | 5 | 4 | 4 | "Due tomorrow" carries a triangle here and a clock on the next screen (m7). The list's primary "Start" is brass, while the home's and the sheet's primaries are ink. |
| **Total** | | | **81** | |

### 2.2 Student home, young and early (84)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The early first screen is the door and Listen above y 625 (stu-home-early-390.png). The young ribbon is bilingual (stu-home-young-390.png y 205-300). On the young phone, the assistant button sits on the hero card's corner (y 700-745). Install overlaps the header, as in 2.1. |
| Information hierarchy and usability | 15 | 5 | 15 | Early: one card, one verb, Listen, nothing else to weigh. Young: greeting, level, the hero with "6 other things are open / Còn 6 việc khác", one primary. Both answer "what do I do next" in the first viewport. |
| Animation and interaction (from code) | 15 | 4 | 12 | The InkRing ribbon is wrapped in DrawOncePerDay (YoungHome.tsx:41-45; R4 F7 closed). StarJar drops once; Pip loops only with a loop slot. |
| Functional completeness | 15 | 4 | 12 | The links work in every band. STU-HOME r5 shows three badges as "could not check" on a failed streak read instead of hiding the shelf (R4 F9). WeekPath still builds its week from the device clock while the strip uses Hanoi (WeekPath.tsx:32-36, m15). |
| Navigation and discoverability | 10 | 4 | 8 | Early: four big doors; young: Me and More. |
| Responsive behaviour | 8 | 4 | 6.4 | 390 clean; the overlaps are shell (m16). |
| Accessibility | 7 | 4 | 5.6 | 72 px early targets, Listen, `lang="vi"` lines. |
| Performance | 5 | 5 | 5 | As 2.1. |
| Design consistency | 5 | 4 | 4 | Vietnamese now under the share toasts and the path words (r5). The triangle versus clock difference from 2.1 also applies here. |
| **Total** | | | **84** | |

### 2.3 The homework journey (76)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One pinned primary at the sheet's foot, the PDF a quiet outline (stu-homework-dialog-390.png against c1/before/stu-homework-dialog-390.png, where "Download PDF" was the dark primary and Send was below the fold). Faults: "Handed in" is said three times on the saved result (m4), and the PDF opens wearing a brass focus ring on the phone (m2). |
| Information hierarchy and usability | 15 | 4 | 12 | The verb changes with the state: "Write my answer", then "Send to my teacher", then "Next homework" / "See what's next". The failure alert names the step that failed. "Back to Home" is offered even when the child came from the list (m1). |
| Animation and interaction (from code) | 15 | 3 | 9 | The hand-in moment is portalled at `z-[70]` (HandInMoment.tsx:58) and the teen Seal at `z-[80]` (showSeal.tsx:17), both UNDER the sheet and dialog at `z-[100]` (ui/sheet.tsx:27,39; ui/dialog.tsx:27,54). Junior, young and early never see it; the teen sees a Seal dimmed by the scrim (M1). A grade moment can play behind the sheet (M2). The sheet slides for 500 ms and does not follow Calm / Off (m8). Scroll-to-answer and the alert scroll are smooth only at "full". |
| Functional completeness | 15 | 4 | 12 | URL = sheet (push from the list, replace from a link, Back closes, reload reopens, a sibling switch drops it: StudentAssignments.tsx:95-182). The saved result is read back from the live list with its Hanoi time (HomeworkSubmission.tsx:111-118, 656-684). The draft is per child and homework and cleared only after the upsert answered (homeworkDraft.ts, HomeworkSubmission.tsx:355-357). A retry after a failed save reuses the stored photo (HomeworkSubmission.tsx:298-303). The writes are byte-identical. Against that: a grade moment is lost (M2), and the check-in toast claims success unchecked (m6). |
| Navigation and discoverability | 10 | 4 | 8 | Return paths are right for X and Back. "Back to Home" is right from Home and wrong from the list (m1). Focus is dropped after "Next homework" (m3). |
| Responsive behaviour | 8 | 4 | 6.4 | 94 dvh sheet, header scrolls, foot above the safe area at 44 px, thumb-side primary (stu-homework-dialog-390.png, stu-homework-saved-390.png). No 375 or 768 shot. |
| Accessibility | 7 | 4 | 5.6 | `role="alert"` on the failure, scrolled into view; focus moves to the "Handed in" line (HomeworkSubmission.tsx:441-445, 611-612); `lang="vi"`; a polite live region while sending. Initial focus on the phone lands on the PDF (m2); focus is lost after Next (m3). |
| Performance | 5 | 4 | 4 | Reads per hand-in fell from 3-4 to 2 (the send-time read feeds `assignment_instructions`, so keeping it is right). The answer box still waits on two lookups (video, quiz) before it draws, and every homework visit runs the streak read and the check-in writes. |
| Design consistency | 5 | 3 | 3 | Two toast systems in one journey: sonner for the hand-in, the radix `useToast` with an emoji title for the check-in (m6). Two button recipes sit in one foot (HomeworkSubmission.tsx:80-85 against nova/ivory `BUTTON`). The list's primary is brass and the sheet's is ink. The clock versus triangle difference (m7). "Cô" alone in `hwd.handedLine` and "cô giáo" in `hwd.thankSent`, where the house word is "Cô/thầy". |
| **Total** | | | **76** | |

### 2.4 Lessons, a lesson, class reports (78)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The timeline and reading-width pages hold (stu-lessons-1280.png). The class reports read well bilingually at 390 (stu-reports-390.png). |
| Information hierarchy and usability | 15 | 4 | 12 | Rows a teacher edited are now titled "Notes your teacher edited", and the figures stay "The computer's estimate" (StudentLessonDetail.tsx:273-274; stu-lesson-checked-390.png y 630-716). That is truthful: analyze-transcript keeps the flag (index.ts:775). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged; nothing replays. |
| Functional completeness | 15 | 4 | 12 | Every read fails visibly (R2 check c). The talk share still reaches young, junior and teen, pending the owner (R2 m2). |
| Navigation and discoverability | 10 | 4 | 8 | "Daily class reports →", "All lessons". |
| Responsive behaviour | 8 | 4 | 6.4 | The eyebrow still wraps over two uppercase lines at 390 (stu-lesson-checked-390.png y 140-178). |
| Accessibility | 7 | 4 | 5.6 | Heading order; the attendance chip has its icon, word and Vietnamese. |
| Performance | 5 | 3 | 3 | Reads are still sequential, with a signed URL per resource and per work item on every refetch (StudentLessonDetail.tsx:116-132). |
| Design consistency | 5 | 3 | 3 | The subtitle still promises "your feedback" (studentLessons.ts:11; stu-lessons-1280.png y 229). Five bilingual components remain (R2 m12, deferred by instruction). |
| **Total** | | | **78** | |

### 2.5 My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, not-in-a-class (73.4)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Better: the inactive landing is rebuilt in the shared frame (stu-inactive-390.png); Record has a line instead of a pill (stu-record-1280.png y 668-718); Defend no longer repeats itself (stu-defend-390.png). But the schedule breaks on the phone (M3), and My Classes is still a box around the calendar's own boxes, with a hard-coded heading (m9). |
| Information hierarchy and usability | 15 | 4 | 12 | Schedule leads with "Your next class"; Defend says what is being defended and that it is the last stage; inactive puts the catalogue first. |
| Animation and interaction (from code) | 15 | 4 | 12 | Analytics stagger via `stagger()` and `dur.reveal`; the motion levels are respected. |
| Functional completeness | 15 | 4 | 12 | Absent is now read and shown with its word (66562221: one read of the child's marks, `CircleAlert`, danger tone). Defend speaks Vietnamese beneath for the younger bands (b521d748). Defend toasts print the server's message (m11). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged and sound; the inactive landing offers three rows and the catalogue. |
| Responsive behaviour | 8 | 3 | 4.8 | The schedule overflows its cells at 390 (M3). My Work, videos, Defend, SRS and inactive are clean at 390. |
| Accessibility | 7 | 4 | 5.6 | Day buttons are named, with sr-only marks; the legend has icon and word. |
| Performance | 5 | 4 | 4 | Schedule: one attendance read and month-scoped hand-ins (R2 m11 closed). |
| Design consistency | 5 | 3 | 3 | US date order on the schedule popover and videos ("Nov 28") against "30 Nov" everywhere else; "Today" in English only; pill tabs (Me) against underline tabs (Homework); five bilingual components. |
| **Total** | | | **73.4** | |

## 3. Findings, most severe first

No Blockers.

### Majors

**[Major] M1. The hand-in moment is drawn under the homework sheet, so three bands never see it.**
- Evidence (code; motion judged from code, not seen): `HandInMoment` portals a `fixed inset-0 z-[70]` layer into `document.body` (HandInMoment.tsx:53-58). The teen's Seal host is `fixed ... z-[80]` (showSeal.tsx:17). The sheet and dialog that contain the form are portalled to `body` at `z-[100]`: overlay and content (ui/sheet.tsx:27, 39; ui/dialog.tsx:27, 54). In the root stacking context, 100 is on top. Junior's InkCheck card and young and early Pip are centred behind the opaque sheet or dialog. The teen's Seal at `top-4` sits under the 60% scrim. The ledger says "Observed: the hand-in moment", and C1-STU-HW A3 says "then the Seal (teen) ~0.9 s". At most a dimmed Seal can have been seen.
- Why it matters: this is the moment that tells a child the work reached the teacher. It is the brief's "celebrate an actual award once" for the first checkpoint. For 1.0-1.2 s the child sees a skeleton under "Handed in" instead.
- Fix: put both layers above the overlays: `z-[110]` on the HandInMoment layer and on the showSeal host, ideally as one token (`z-hec-moment`) used by every student moment. Add `pointer-events-auto` to the HandInMoment layer, because Radix sets `pointer-events: none` on `body` while a modal is open and the layer must still block taps. Keep it portalled to `body`. Then render at 390 with `born=2018` and `born=2009`, and capture the frame. Files: `src/components/student/HandInMoment.tsx` (STU-HW); `src/components/fx/showSeal.tsx` (fx, lead).

**[Major] M2. A grade moment can play behind the homework sheet and be recorded as seen, so it is never shown.**
- Evidence: the hero now links to `/student/assignments?homework=<id>`, and the sheet opens as the list loads (StudentAssignments.tsx:102-131). In the same commit, `GradeCelebration` mounts (HomeworkView.tsx:279 early, :343 others), claims the visit's slot and, new in C1, records every selected grade as seen at that moment (GradeCelebration.tsx:111-113: `markMomentShown`, `writeSeen`). Its `RewardMoment` is `fixed z-50` (RewardMoment.tsx:96), under the sheet's `z-[100]`. Its focus effect tries to focus Close behind Radix's focus trap. A single Escape closes both the sheet (Radix) and the moment (window listener, RewardMoment.tsx:53). If the child leaves through "Back to Home" or "See what's next", the moment unmounts unseen, and the seen record means it never returns. Before C1 the seen record was written on close, so a hidden moment came back.
- Why it matters: a teacher grades on Monday; on Tuesday the child taps "Open my homework" on Home. That is the most common path, and it is exactly the one that loses the grade moment. The brief asks that an earned moment is celebrated once, not zero times.
- Fix: give `GradeCelebration` a `paused` prop, passed from HomeworkView as `!!p.selectedHomework`. The early band already tracks this as `dialogOpen`. While paused, it neither claims the slot nor marks anything; it runs once the sheet closes. Add a fixture `&homework=hw-soon&hw=grade-new` to the preview and check that the moment appears after closing the sheet, once. Files: `src/components/student/GradeCelebration.tsx`, `src/components/student/homework/HomeworkView.tsx`.

**[Major] M3. On a phone, the schedule breaks the Absent word mid-word and spills the day out of its cell.**
- Evidence: stu-schedule-390.png. In cell 16 (x 100-145, y 600-648), "16" sits above the cell's top edge, "Absen" is cut at the right edge, and a red "t" falls below the cell. In cell 30, "Today" sits on top of the row above (y 695-705). Code: each cell is `aspect-square min-h-hec-target` (about 49 px at 390) holding the number, an icon row and the word (StudentScheduleCalendar.tsx:440); the word has `break-words` (465-466); "Today" is placed at `-top-2` (447).
- Why it matters: "Absent stays red with its word" is a house rule, and this is the one place a child or parent sees it. On a phone, which is how families use the app, the word is cut and the day collides with its neighbours. At 375 it is worse.
- Fix: below `sm`, keep the danger tint and the `CircleAlert` with its sr-only word in the cell, and do not print the word there. Under the grid, add one line per absent day this month ("Absent · Vắng: Mon 16 Nov"), so the word is printed in full and in reach. Draw "Today" inside the cell (the brass ring alone, or a brass underline under the number, with `sched.today` and its Vietnamese for the screen reader). From `sm` the 64 px cells keep the word. File: `src/components/student/StudentScheduleCalendar.tsx`.

### Minors

**m1. "Back to Home" in the sheet when the child came from the homework list.** `homeHref` is passed for every student (StudentAssignments.tsx:212), so a sheet opened from the list's "Start" offers "Back to Home" (stu-homework-dialog-1280.png: the list behind, "Back to Home" at the foot). Fix: when `openedHere` is true (the page pushed the param), show "Back to my homework" (`hw.title` wording, Vietnamese beneath) wired to `onClose`. Keep "Back to Home" only when the sheet was reached by a link. Files: `src/pages/StudentAssignments.tsx`, `src/components/student/HomeworkDetailDialog.tsx`.

**m2. On the phone the sheet opens with focus, and a brass ring, on the PDF button.** stu-homework-dialog-390.png and stu-homework-saved-390.png (y 432-476). Radix focuses the first tabbable element, and on the phone the X is last in the DOM (HomeworkDetailDialog.tsx:396). The ledger lists this as open. Fix: `onOpenAutoFocus={(e) => { e.preventDefault(); titleRef.current?.focus(); }}` on both `SheetContent` and `DialogContent`, with `tabIndex={-1}` on the title. File: `HomeworkDetailDialog.tsx`.

**m3. "Next homework" drops focus.** The button unmounts as the answer box remounts under a new key (HomeworkDetailDialog.tsx:341-357), and focus falls to the body. Fix: in the `homework.id` effect (155-162), focus the title as well as scrolling to the top.

**m4. "Handed in" three times on the saved result.** stu-homework-saved-390.png: the header badge (y 96), the box's badge, and the line "Handed in Mon 30 Nov, 13:11" (y 580). Fix: in `handedLine` (HomeworkSubmission.tsx:611-620), drop the `StatusBadge` and keep the sentence with a leaf `CheckCircle2`; the header badge already gives the state.

**m5. "Also open" and "Next homework" disagree on which late item comes next.** The hero uses `actionOrder` (oldest late first). The rows use `pendingHomework = [...late, ...next]`, with late most recent first (StudentDashboard.tsx:230). With three late items, the first row is not the one "Next homework" opens. Fix: `pendingHomework = actionOrder(homeworkGroups)`. The homework page's own late list can keep its order.

**m6. The check-in toast appears on top of the just-opened sheet, celebrates unchecked, and breaks the no-emoji ruling.** On the day's first homework visit (the journey's landing), `useLoginChallenge` shows "🎉 Daily Check-In Complete!" in English, every band, through the radix toaster. It does this even when the `daily_login_rewards` insert or the streak upsert answered with an error: neither `{ error }` is read (useLoginChallenge.ts:121-127, 149-158, 164-170). The comment at 167-168 still describes an insert that was removed in 1f187cb0. Fix: throw on either error; toast through sonner with a `studentCopy` key, e.g. "Today's sticker is on your week." with Vietnamese, and no emoji; delete the stale comment. File: `src/hooks/useLoginChallenge.ts` (STU-HW edited it this round).

**m7. "Due tomorrow" has a triangle on Home and a clock on the next screen.** NextThing.tsx:66-67 and HomeSections.tsx:63 use the default warn icon (stu-home-teen-1280.png y 765); HomeworkCard.tsx:48 and HomeworkDetailDialog.tsx:187 pass `Clock`. Fix: `icon={Clock}` on the three home badges.

**m8. Sheet and dialog entrances are 500 ms and 420 ms and ignore Calm / Off** (motion judged from code). ui/sheet.tsx:39 `data-[state=open]:duration-500`; tailwind.config.ts:365 `hec-in` uses `--hec-dur-3` (420 ms). The contract's overlay is 280 ms. Only the OS reduced-motion block zeroes them (index.css:1940-1963); `html[data-hec-motion="off"]` does not. Fix: `duration-hec-overlay` for both, open and close; zero them under `[data-hec-motion="off"]`. These are the lead's shared files.

**m9. The My Classes tab is a box with a hard-coded English heading.** StudentDashboard.tsx:711-718: `<section className={CARD}>` with `<h1>My Classes</h1>` and an English description (no Vietnamese for young or early). The calendar inside has its own surfaces (stu-schedule-390.png y 155-240), while the Achievements tab uses a serif page title (stu-achievements-1280.png). This is R2 M4's remainder; C1-STU-PAGES left it to the lead. Fix: `PageHeader` with `Bi` keys, no CARD wrapper, and the calendar's optional header off.

**m10. Words and dates.** The schedule popover uses US order, "ddd, MMM D" (StudentScheduleCalendar.tsx:491), as do videos, "MMM D" (VideoProgressCard.tsx:84, ClassVideoWall.tsx:112; stu-videos-390.png "Nov 28"), against "Mon 30 Nov" everywhere else. "Today" is English only (StudentScheduleCalendar.tsx:448, 491). `hwd.handedLine` says "Cô" and `hwd.thankSent` says "cô giáo", where the house word is "Cô/thầy" (student.ts). Fix: "ddd D MMM" / "D MMM"; Bi for "Today"; "Cô/thầy".

**m11. Defend's error toasts print the server's message to the child** (StudentDefendLevel.tsx:244-245, 253, 279 pass `e.message` as `detail`). This is the class R2 m17 fixed for homework. Fix: drop `detail` from the toast and `console.error` it.

**m12. Duplicated recipes.** HomeworkSubmission.tsx:80-85 defines its own PRIMARY and SECONDARY beside nova/ivory's `BUTTON` / `BUTTON_SECONDARY`, which the dialog uses for the button next to it in the same foot. Five bilingual components remain (R2 m12, deferred by instruction). Fix: import the shared recipes.

**m13. The ledger's evidence does not show the read-back it describes.** Ledger step 3 says the sheet shows "What you handed in: I read pages 42 and 43 aloud to my mum." Both "saved" shots (c1/after and r5 `stu-homework-saved-390.png`) are the `hw-done` fixture, which has no text and no file (preview/visual-ux/fixtures.ts:164), so the read-back block is absent. The waiting state, the failure alert, "We kept what you wrote last time" and "Please choose the photo again" are in no image either. This is the data's fault, not the page's, but the first checkpoint's main claim is unevidenced. Fix: capture C1-STU-HW A3 (typed text), B1 (alert), B2 (photo read back) and B4 at 390.

**m14. Lessons residue (carried).** The subtitle promises "your feedback" (studentLessons.ts:11). The eyebrow wraps over two uppercase lines at 390 (stu-lesson-checked-390.png y 140-178). Reads are sequential, with signed URLs per item (StudentLessonDetail.tsx:116-132). Fix as in R2: subtitle "what we covered, notes and your work"; eyebrow as two plain lines (class, then date) in sentence case; sign URLs once per path.

**m15. WeekPath's week is the device's, and its comment names a rule the strip no longer uses** (WeekPath.tsx:32-36). Fix: `nowBangkok().startOf("isoWeek")` / `endOf`, as the status file asked. The ledger lists this as open.

**m16. The shell on every student phone page.** The native "Install" element sits across the header (stu-home-teen-390.png y 8-28, every 390 shot; in dark it is a grey box, stu-home-teen-dark-1280.png). The assistant button covers row ends and card text (stu-home-teen-390.png x 392-438 y 720-768 over a chevron; stu-homework-list-390.png "read aloud" cut). Fix: move Install into the account menu below `sm`; give student pages a bottom padding equal to the button plus a gap, so the last row can always scroll clear.

**m17. The grade moment has no continuation, and Pip outlasts the achievement range.** RewardMoment offers only Close (RewardMoment.tsx:128-137). The continuation brief §6 asks for "an immediate continuation action". PipImage `cheer` makes three 0.5 s hops (PipImage.tsx:70-80), so 1.5 s, beyond the 700-1200 ms range. Fix: a quiet second action "See it" opening `?homework=<id>`; two hops.

**m18. Inactive landing: one filled "Request to Join" per class card** (stu-inactive-390.png y 615-658, repeated). On a catalogue of four classes that is four primaries. Fix: outline buttons, with the filled one only on a class the school suggests (if any).

## 4. Claims checked against the code (ledger checkpoint 1, C1-STU-HW, C1-STU-PAGES)

| Claim | Holds? | Evidence |
|---|---|---|
| Home links to the exact homework | Yes | NextThing.tsx:152-165, HomeSections.tsx:41-71, `homeworkHref` (studentHomework.ts:30); WeekPath stops navigate to the same URL (StudentDashboard.tsx:531-532) |
| The sheet is the URL; Back closes, reload reopens, sibling switch drops it | Yes | StudentAssignments.tsx:31-51, 95-182 |
| After Send it stays on the saved result, read back from the list | Yes (code); not shown with text in any shot (m13) | HomeworkSubmission.tsx:229-238, 656-684; HomeworkView.tsx:258-272 |
| "Observed: the hand-in moment" | **Doubtful** | Drawn under the sheet (M1) |
| Draft survives close, reload, failure; cleared only after the upsert answered | Yes | homeworkDraft.ts:113-190; HomeworkSubmission.tsx:340-357 |
| Failure says which step; Try again after a failed save does not upload again | Yes | HomeworkSubmission.tsx:89-106, 297-324, 794-820 |
| Earliest late homework first | Yes | studentHomework.ts:115-131 (`actionOrder`); the "Also open" order differs (m5) |
| Moments marked seen as shown, never twice | Yes, and they can now be lost (M2) | GradeCelebration.tsx:111-113; LevelGate.tsx:76-83; momentGate.ts:25-39 |
| Writes unchanged | Yes | Upsert columns as before (HomeworkSubmission.tsx:340-351); early-reward insert unchanged; the +5 is paid by `20261130090000` once the owner pastes it (HANDOFF.md:79), and no screen promises it meanwhile (HowToEarnXP.tsx:28-29) |
| Reads per hand-in 3-4 to 2 | Yes | The `homework-details` read is gone; the send-time read is kept because it feeds a written column |
| Hanoi "today" for the check-in and the week | Yes | useLoginChallenge.ts:25, 65, 140 |
| STU-PAGES m1, m9, m10, m13, m16, m18, videos, SRS frame | Yes (code); m18 and m16 seen in shots | StudentLessonDetail.tsx:273-274; StudentRecord / studentWalls; InactiveStudentLanding.tsx |

## 5. What is genuinely good and must not be lost

- The URL as the single source of the open homework. Push from the list, replace from a link, Back as close, reload as reopen, a sibling switch that never mounts the other child's homework for a frame (`switchedAway`), and the item looked up in the LIVE list so a refetch updates the sheet.
- The failure design. The step that failed is named in both languages in an alert that scrolls into view; the text and the photo stay; a retry after a failed save reuses the stored path, so no second copy. An over-5 MB phone photo is shrunk before it is judged.
- The draft. It is per child and homework, debounced, flushed on close, keeps only a photo's name (never the file), is dropped when older than the saved hand-in, and is cleared only after the server answered.
- One primary whose verb follows the state, pinned in thumb reach above the safe area.
- "Seen as shown", plus a page-load memory: no moment can play twice. Keep it, and pause it while a sheet is open (M2).
- The writes untouched, with a suite that reads the form's upsert columns and runs them against the real rules for two fictional children.
- STU-HOME r5's honesty fixes: no unpaid XP anywhere, figures that wait for their read, the chosen badge actually drawn on the card.
- The lesson page's two honest titles: the computer's notes versus notes a teacher edited, with the counts always labelled as the computer's estimate.

## 6. What I could not judge

- Any motion as seen. M1 is from z-index arithmetic in code; confirm with one capture in the preview.
- A signed-in run on the deployed backend (the ledger's own open gate).
- 375, 768, 1024 and 1440 widths; the lower parts of every 1280 page (the shots are viewport-only); dark mode anywhere but the teen home.
- The saved text and photo read-back, the waiting state, the failure alert, the restored draft, and a grade moment over the sheet: none rendered (m13).
- stu-lesson-checked-390.png sets its headings in the fallback serif (Georgia-like), unlike every other shot. It was most likely captured before Newsreader finished loading (`font-display: swap`), so it is not the page's fault.
- The real vocabulary page: the harness mounts the SRS deck bare (preview/visual-ux/SrsPage.tsx, per C1-STU-PAGES), so the "island" in stu-srs-390.png is the harness, not `/student/vocabulary`.
- The journal, resources, the analytics pop-up and the class gallery at 390: no shots.
- Whether migration `20261130090000` (early and check-in points) is live: the owner pastes it.

## 7. What it would take to reach the bar

**Homework journey (76 to 95):** M1 and M2 fixed and captured (animation 3 to 5). m1-m4 fixed (navigation and accessibility to 5). m6, m7 and m12 for one toast system, one button recipe and one due icon (consistency 3 to 5). The read-back, failure and retry captured at 390 and 375 (responsive and functional to 5). The sheet at 280 ms with Calm / Off honoured (m8).

**Teen and junior home (81 to 95):** m5 and m7; the shell overlaps gone (m16); nav items as links (shell, carried); a 1024 render and the page's lower half in dark; the teen ring remembered per day like the young ribbon. Hierarchy reaches 5 once the hero is the most salient element (the clock badge in ink-soft tone rather than an amber triangle beside a neutral hero).

**Young and early home (84 to 95):** m15 (one week rule); the assistant button off the hero card; the same m7 fix; renders of the finish card, the failed streak and the class board states.

**Lessons (78 to 90):** m14 (performance to 4, consistency to 4) and the owner's ruling on the talk share.

**The rest (73.4 to 90):** M3 and m9 (visual and responsive to 4); m10 and m11 (consistency to 4); 390 shots of the journal, resources, gallery and analytics.
