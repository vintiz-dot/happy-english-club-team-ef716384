# R14-STUDENT: independent review of the student portal after corrective round C10 STU

Reviewer: independent (built none of it, wrote none of R1-R13). Code read at HEAD `f20ac6f3` (main, deployed as Cloudflare `c59d6481`) in `E:\hec-work\aurelia-cont`. Diffs read: the C10 student merge `fab972a2` (`git diff fab972a2^1 fab972a2`, 22 files: `momentLayout.ts` new; RewardMoment, GradeMoment, VideoRecorder, HomeworkPdfDownload, LessonQuizPlayer, HomeworkDetailDialog, FileOpen, FailPanel, HomeworkCard, HomeworkView, homeworkLook, LevelGate, NextThing, HomeSections, HomeGreeting, StudentRecord, the copy); the family merge `5df21cbc` on every student-portal file it touched (useAgeBand, LookChoice, HomeworkCard, HomeworkView, StudentDashboard, StudentAssignments, StudentJournal, ClassWorkGallery, StudentResources, StudentVideos, StudentClassGallery, VideoProgressCard, ClassVideoWall); the lead's `7fbfc57a` (`nova/ivory.ts` BUTTON still at Off) and `f7081d63` (dialogs `hec-in` 280 ms / `hec-out` 180 ms, toast height at once, `ui/button.tsx` hover and press still at Off). Status `docs/project-aurelia/status/C10-STU.md` checked claim by claim (section 5), not trusted. Screenshots: the 27 in `aurelia-cont-shots/r14/student/` (new capture tool: real time, fonts awaited, the ready mark honoured) against `r13/student/` and `r12/student/`. Positions are image pixels (phone frame x 73-448 at 375, x 65-455 at 390, x 100-420 at 320; images 20 px taller than the frame). The ones that carry a finding were measured from the PNG's own pixels (System.Drawing helpers in my scratchpad), not by eye. Made-up data. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database; git read-only.

**What the r14 pictures show, and do not.** Every r14 student picture shows the state its name promises; none carries a red error band. The new tool awaited the fonts: the light young list now draws "Sắp tới" whole (`c9stu-list-young-375x812.png` y 213-228) where R13's run drew "Să ́p tới". Not in the r14 set although their ids exist (`preview/visual-ux/screens/c10stu.ts`): the young list's "To do", "Handed in" and "Graded" cards (`c10stu-list-young-todo / -handed / -graded`; the lead's `r14-shots.txt` lists only `c9stu-list-young`); the young list's sentence (the list capture is scrolled to its first card, so A5's and A6's list sentence is out of view); `c7stu-camera-fail-young` (A5's "Try the / camera again" in the sheet's foot); every teen and dark grade moment (`c8stu-grade-long-teen*`, `c9stu-grade-long-dark`, `-teen-dark`, `-early-open`, `-early-200`), although RewardMoment's new first-frame rule applies to every band. The 200 % camera box (`c10stu-no-recorder-box-young-text-200-375x812`) is taller than the sheet's scrolling window, so its top and bottom are out of view; what is in view is inside the dark box.

## 1. Verdict

| Interface | R13 | R14 | Bar | Result |
|---|---|---|---|---|
| (1) Student home, teen and junior | 93.4 | **93.4** | 95 | NEEDS REFINEMENT |
| (2) Student home, young and early | 90.0 | **91.0** | 95 | NEEDS REFINEMENT |
| (3) The homework journey (list, sheet, hand-in written and video, saved result, failure, retry, graded, the grade moment) | 87.8 | **92.4** | 95 | NEEDS REFINEMENT |
| (4) Lessons, a lesson, class reports | 79.0 | **79.0** | 90 | NEEDS REFINEMENT |
| (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, catalogue, not-in-a-class | 83.0 | **83.0** | 90 | NEEDS REFINEMENT |

- (1) Student home, teen and junior: 93.4/100 - NEEDS REFINEMENT
- (2) Student home, young and early: 91.0/100 - NEEDS REFINEMENT
- (3) The homework journey: 92.4/100 - NEEDS REFINEMENT
- (4) Lessons, a lesson, class reports: 79.0/100 - NEEDS REFINEMENT
- (5) The other student pages: 83.0/100 - NEEDS REFINEMENT

Nothing passes. No Blocker. No Major. Seven Minors (B1-B7), and the carried items.

What moved: both R13 Majors are fixed and seen. A1: the idle camera box has no aspect ratio, a zero-width 16:9 floor and its words in flow, and it grows: 229 px tall for a 343 px box at 375 and for a 288 px box at 320 (16:9 would be 193 and 162), the crossed-out mark and all six lines inside, in the sheet and on the Record page (measured). A2: at 375 x 667 the young and early moments are right: Pip 88 beside the medallion, three lines, "Read all / Đọc hết" whole, a fade over the box's foot (the box's colour rising from rgb 247,242,233 to 253,252,247 over y 525-550) and the strong hairline at y 557, Close alone; the early band's short comment at 812 has Pip 88 from the start. A3 (the level title in both languages), A4 (no toast from the sheet's PDF, the quiz's failure in place: code), A6 (one day line on the home, the sheet's Set line and the Record row) and A7 (the lead) are done; A5 is done wherever it is in a picture.

What holds the scores below their bars: in the journey, small craft and consistency left (an orphan in the rubric toggle at 320, B4; the file line's Try again 12 px off its columns, B5; "Graded 4 Dec" against "Graded Fri 4 Dec" and the card's English-only "Open", B6) and the sheet at 200 % text, whose foot takes half the sheet (B3); everywhere, the assistant's bubble at rest, now seen over two controls (S9, carried, the lead's shell); on the Record page, a browser that cannot record leaves the screen with no primary (B1); the young bottom bar at 320 (B2).

## 2. Scoring

### 2.1 Student home, teen and junior (93.4; R13 93.4)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | The teen level-up moment unchanged and calm: the Seal, "You reached Level 4", Close (`c9stu-level-up-teen-390x844.png` card y 318-526); behind it the home's rows write the day the list's way ("Starters Stars (Mon/Wed) · Due Mon 7 Dec", y 723-742). |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged: "The next thing" leads (same picture y 207-330). |
| Animation and interaction (from code) | 15 | 4 | 12 | A7 fixed by the lead: the kit's BUTTON is still at Off (`nova/ivory.ts:35`, `[[data-hec-motion=off]_&]:active:scale-100`, more specific than the `motion-safe:` rule). Left: the teen ring per page load. Not seen. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged: shell menu items are buttons. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 at rest (carried; seen again on every young page, section 3). |
| Accessibility | 7 | 5 | 7 | Unchanged; the teen moment focuses Close (gold ring). |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged. |
| **Total** | | | **93.4** | |

### 2.2 Student home, young and early (91.0; R13 90.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For, seen: the young home in dark (`c9stu-home-young-dark-375x812.png`), the level-up moments clean (`c9stu-level-up-young-375x812.png` card y 195-617, `-early` y 167-645). Against: S9 at rest beside Listen inside the next-thing card (dark picture x 385-430, y 668-713). |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged: "Open my homework" the one primary of the hero. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged; the level moment shares RewardMoment's entrance; the first-frame rule adds no motion. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 at rest; the bottom bar at 320 (B2, every young page). |
| Accessibility | 7 | 4 | 5.6 | Install 44 px against the young scale's 56 (carried). |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | A3 seen fixed: "Quiz Warrior / Chiến binh đố vui" under "You reached Level 4 / Con đã lên Cấp 4" (`c9stu-level-up-young-375x812.png` y 472-512; `-early` y 500-540), as the home's ribbon (`c9stu-home-young-dark` y 205-254). A6 seen fixed on the home: "Due Wed 2 Dec / Hạn nộp 2/12" (dark picture y 481-532), the list's and the sheet's form. |
| **Total** | | | **91.0** | |

### 2.3 The homework journey (92.4; R13 87.8)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For, seen and measured: the camera box grows (`c10stu-no-recorder-box-young-375x812.png` box y 279-507 for x 89-431; `-320x640` y 187-415), mark and words inside; the 667 moment (`c8stu-grade-long-375x667.png`: Pip and medallion y 40-135, Read all y 495-530, fade y 525-550, hairline y 557, Close y 569-626); 812 and 844 unchanged and right; the young header "Handed in / Đã nộp" (`c9stu-readback-fail-young-375x844.png` y 120-166); the file failure line without "again." alone. Against, seen: "What your teacher looks / for" at 320 (B4); the child's own file's Try again 12 px right of its line's columns (B5). |
| Information hierarchy and usability | 15 | 5 | 15 | A2 fixed: at 667 the teacher's words, Read all and Close are in the first view with a cue that more lies below (`c8stu-grade-long-375x667`, `-early-375x667`); "See it" waits at the end of the words. "Next homework" the one primary after a hand-in (`c9stu-own-file-fail-young-375x812.png` y 744-800). |
| Animation and interaction (from code) | 15 | 5 | 15 | No new motion: the layout is decided at the first render (`momentLayout.ts` `gradeMomentStart`, `rewardMomentStart`; RewardMoment.tsx:224, GradeMoment.tsx:89-95, 141); the correction is measured again one frame later and on `document.fonts.ready` under `flushSync` (RewardMoment.tsx:150-176, 297-311; GradeMoment.tsx:121-133), both stopped on unmount (`gone`, `cancelAnimationFrame`). A7 done by the lead. Not seen. |
| Functional completeness | 15 | 5 | 15 | A4 (code): HomeworkPdfDownload's `child` mode raises no toast and says a failure under the button with Try again (HomeworkPdfDownload.tsx:33-38, 75, 381, 400, 403, 417, 434, 441); staff screens keep every toast (no `child` at AssignmentUpload.tsx:418, HomeworkGradingList.tsx:1033). LessonQuizPlayer's send failure is a FailPanel under the buttons, the answers kept (LessonQuizPlayer.tsx:206-207). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | For: A1 at 320 and 375, A2 at 667, 812, 844, all seen. Against: at 200 % text the sheet's foot is 51 % of the sheet and its "never broken over two lines" labels break (B3). |
| Accessibility | 7 | 5 | 7 | The PDF's failure line is `role="alert"` (FileOpen.tsx:100); the child's PDF button is named by its own two-language words and `aria-busy` while making (HomeworkPdfDownload.tsx:485-487); the moment focuses Close (gold ring in every moment picture). |
| Performance | 5 | 4 | 4 | V8 unchanged (VideoHomeworkSubmission.tsx, a `Date.now()` folder per Try again). |
| Design consistency | 5 | 4 | 4 | A6 fixed for Set and Due ("Due Sat 5 Dec / Hạn nộp 5/12", "Set Sat 28 Nov / Giao ngày 28/11", `c9stu-sheet-young-375x812.png` y 218-262). Left: the moment and the result box say "Graded 4 Dec" where the list card says "Graded Fri 4 Dec"; the card's PDF button says "Open" in English only (B6). |
| **Total** | | | **92.4** | |

### 2.4 Lessons, a lesson, class reports (79.0; R13 79.0)

Not touched by C10 for a student login and not reshot. R11's table stands: visual 4, hierarchy 4, animation 4, functional 4, navigation 4, responsive 4, accessibility 4, performance 3 (m14), consistency 4. **79.0.**

### 2.5 The other student pages (83.0; R13 83.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For: A1 fixed on the Record page (`c10stu-record-no-recorder-young-320x640.png` box y 207-434; `-375x812` y 289-521). Against: the young bottom bar at 320, icons on two heights and "Trang / chủ", "Quay / video" (B2). |
| Information hierarchy and usability | 15 | 4 | 12 | For, seen now: after a failed camera the Record page leads with "Choose a video / Chọn video" in ink and "Try the camera again" soft (`c9stu-record-camera-fail-young-375x812.png` y 346-402, 410-466). Against, seen: where the browser cannot record, the Record page's only action is the soft secondary and nothing is primary (B1). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | The family merge leaves a child's login as it was (every change behind `role === "family"` / `audience.family` / `forParent`, section 5); the Record row's due date carries its Vietnamese (StudentRecord.tsx:174, 203-205). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 seen over two controls (the share switch at 375, the only hand-in button at 320); B2. |
| Accessibility | 7 | 4 | 5.6 | Unchanged: the page-level ErrorState's English-only Try again (carried). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | B1: one state, two button weights (the sheet's ink primary against the Record page's soft button). |
| **Total** | | | **83.0** | |

## 3. R13 findings: state at R14

| R13 | State | Evidence |
|---|---|---|
| **A1 (Major)** camera box spills its mark and words | **Fixed (seen, measured)** | VideoRecorder.tsx:645-654 (idle: `flex`, no `aspect-video`; the floor `w-0 shrink-0 pb-[56.25%]` at :654), :667 (words in flow, `w-full`). `c10stu-no-recorder-box-young-375x812.png` box y 279-507 (229 px; 16:9 would be 193); `-320x640` y 187-415 (229 px; 16:9 would be 162), mark y 205-245 inside, last line y 380-398 inside; `c10stu-record-no-recorder-young-320x640.png` y 207-434, `-375x812` y 289-521. At 200 % text the words stay on the dark box (the box is taller than the window: B3). |
| **A2 (Major)** the 375 x 667 moment shows none of Z1's rescue | **Fixed (seen, measured)** | `momentLayout.ts`; RewardMoment.tsx:224, 340-343, 469; GradeMoment.tsx:89-95, 141, 179. `c8stu-grade-long-375x667.png`: Pip 88 beside the medallion (y 40-135), three lines, Read all / Đọc hết y 495-530, fade y 525-550 (measured), hairline rgb 128,122,107 at y 557 (measured at x 98 and x 300), Close alone y 569-626 and focused; `-early-375x667` the same; `-open-375x667` the box at the top of the words, Show less y 487-525, hairline y 557; `c9stu-grade-early-375x812.png` Pip 88 beside the medallion (y 125-215) for a short comment; `-375x812`, `-375x844`, `-early-375x812` no inner scroll, See it and Close in the foot. A young capture that scrolls with the hairline: `c8stu-grade-long-200-375x667.png` y 449. |
| A3 the level title English only | **Fixed (seen)** | LevelGate.tsx:53, 66-74; `c9stu-level-up-young-375x812.png` y 472-512, `-early` y 500-540; teen unchanged (no title). |
| A4 the sheet's PDF button toasts; the staff sentence | **Fixed (code)** | HomeworkPdfDownload.tsx:33-38 (`child`), 381 (no Diagnostics sentence for a child), 400, 403, 417, 434 (no toast), 441, 485-487; HomeworkDetailDialog.tsx:448-459 (two-language words, the failure line); HomeworkCard.tsx:128-135. Not capturable (the status says so). The sheet's button in its child words is seen: "Homework sheet (PDF) / Phiếu bài tập (PDF)" (`c9stu-readback-fail-young-375x844.png` y 626-686). Residue: the card's chunky button (B6). |
| A5 single words alone | **Fixed where seen; partly unseen** | File line: "The file could not be opened." with its own Try again (`c9stu-file-fail-390x844.png` y 410-428; young y 355-420). Read-back note: "...chưa hiện / ra được." (`c10stu-readback-fail-young-note-375x844.png` y 553-592). Card head: `text-balance` added as R13 asked; the break is where it was ("Starters Stars / (Mon/Wed)", `c9stu-list-young-375x812.png` y 273-315), which now reads as name over days: accepted. Not in view: the list sentence, "Try the camera again" in the sheet's foot. A new orphan elsewhere: B4. |
| A6 two date forms | **Fixed for Due and Set (seen); residue** | homeworkLook.ts:54-59 (`dayLine`), 102; the home y 481-532, the sheet y 218-262, the list card y 430-470. Residue: "Graded 4 Dec" (date-fns) in the moment and the result box (B6), as the status itself names. |
| A7 the kit's BUTTON presses at Off | **Fixed (code, lead)** | nova/ivory.ts:35. |
| Nit: Newsreader's Vietnamese subset preloaded | **Not done** (lead line) | index.html has no preload. The r14 tool waits for fonts, so the pictures no longer show it; a real phone's first paint still can. |
| Nit: "Opening…" for a download | **Not fixed** (named in the status) | FileOpen.tsx; `c9stu-file-opening-young-375x812.png` y 400-437. |
| Nit: Pip at 200 % text | **Not fixed** | `c8stu-grade-long-200-375x667.png`: Pip y 85-165 over the 192 px medallion y 200-392 (the card is 310 px wide at 200 %, so they do not fit side by side); the first view is Pip, the grade and Close. |
| Nit: the young read-back Try again 10 px right | **Fixed (seen)** | `c10stu-readback-fail-young-note-375x844.png` y 600-645 (one edge); FailPanel.tsx:61-63. |
| Z2 young header (R13: out of view) | **Fixed (seen)** | `c9stu-readback-fail-young-375x844.png` badge y 120-166. |
| Z5 on the Record page (R13: off screen) | **Fixed (seen)** | `c9stu-record-camera-fail-young-375x812.png` y 346-466. But see B1 (no recorder). |
| Z6 young and "Opening…" (R13: cut) | **Fixed (seen)** | `c9stu-file-fail-young-375x812.png` y 355-420; `c9stu-file-opening-young-375x812.png` y 400-437. |
| Z7 own file (R13: below the foot) | **Fixed (seen)** | `c9stu-own-file-fail-young-375x812.png` y 437-532, `-390x844` y 575-597, no toast. Residue: B5. |
| Young list cards | **Two of five seen** | "Due today / Hạn hôm nay" y 269-317 and "Due tomorrow / Hạn ngày mai" y 588-636; the other three not shot. |
| V8 (R8) Try again re-uploads into a new folder | **Not fixed** (the lead's go) | VideoHomeworkSubmission.tsx. |
| S9 (R7) the assistant over content at rest | **Not fixed; seen five times, now over two controls** | `c9stu-record-camera-fail-young-375x812.png` x 385-431, y 668-713 over the share switch's knob (y 660-680; zoomed): the switch's state cannot be read; `c10stu-record-no-recorder-young-320x640.png` x 357-403, y 478-523 over the right end of "Choose a video", the page's only action (y 449-505); `c9stu-list-young-375x812.png` over "ready" (y 686-700); `c9stu-home-young-dark` beside Listen; `c10stu-record-no-recorder-young-375x812` beside the rubric. Shell (Layout), lead. |
| N9 Install 44 against the young 56 | **Not fixed** | Every young picture: Install y 14-57. |
| Carried | Not changed | m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak on the device day, shell nav as buttons, pill against underline tabs, the talk share in the child bands (owner), the five bilingual lesson components, the page-level ErrorState retry in English only, the video hand-in's missing early bonus (owner), sharing a child's video with the class on by default (owner). |

## 4. New findings, most severe first

No Blockers. No Majors.

### Minors

**B1. Where the browser cannot record, the Record page's only action is the soft secondary: the screen has no primary, while the sheet makes the same action the ink primary.**
- Evidence (seen): `c10stu-record-no-recorder-young-375x812.png` y 534-590: "Choose a video / Chọn video" in the beige secondary, the only button on the page; `-320x640.png` y 449-505, the same, its right end under the assistant's bubble (S9). The same state in the sheet: "Choose a video / Chọn video" is the full-width ink primary in the foot (`c10stu-no-recorder-box-young-375x812.png` y 739-800). After a failed camera the Record page does make it the ink primary (`c9stu-record-camera-fail-young-375x812.png` y 346-402).
- Code: VideoRecorder.tsx:754-765: in the inline branch (the Record page), `phase === "idle" && !cameraBroke` renders Record (primary) only when `canRecord`, and Choose a video always `variant={ivory ? "secondary" : "outline"}` (:761); the `cameraBroke` branch gives Choose the default (primary) variant (:769). The pinned branch (the sheet) already makes `vrec.choose` the primary when nothing can record (:524-528).
- Why it matters: Record is a bottom-bar tab of the young band ("Record / Quay video"), and a browser that cannot record is the common in-app browser case (Zalo, Facebook) the recorder itself warns about. A Grade 1-3 child sees a page whose one way forward looks like an aside; the house rule is one primary per screen (docs/DESIGN_SYSTEM.md:369). It is Z5's rule ("the way that works is the primary") left out of its first case.
- Fix (VideoRecorder.tsx): in the inline idle branch, when `!canRecord` render Choose a video as the cameraBroke branch does, `<Button size="lg" className={\`h-12 flex-1 text-base ${big}\`} onClick={chooseFile}>` with no `variant`, keeping the secondary only beside a working Record button. A case in `student-band-portals.test.mjs` (Record page, no recorder: Choose a video is the primary). Reshoot `c10stu-record-no-recorder-young` at 320 and 375.

**B2. At 320 the young bottom bar wraps two labels to three lines, so the five icons sit on two heights and "Trang chủ" and "Quay video" are split.**
- Evidence (seen, zoomed): `c10stu-record-no-recorder-young-320x640.png` y 540-640: the Home and Record icons at about y 560, Homework, Me and More at about y 570; "Home / Trang / chủ" and "Record / Quay / video" in three lines, the others in two. At 375 every label is two lines and the bar is even.
- Code: StudentNavBar.tsx:268-277: each item is `flex-col items-center justify-center`, so an item with more lines lifts its icon.
- Why it matters: the bar is on every young page; at 320 (docs/DESIGN_SYSTEM.md:372: check at 320, it may wrap more) a wrap is allowed, but an icon row that steps and a two-syllable word broken in half are craft faults in the one control a child uses on every screen.
- Fix (StudentNavBar.tsx): `justify-start` on the items (the icons on one line whatever the label), and keep a Vietnamese label whole: `whitespace-nowrap` on the Vietnamese span with a 12 px caption below 360 px (or a shorter label), so "Trang chủ" and "Quay video" never split. Shoot the young bar at 320.

**B3. At 200 % text the homework sheet's foot takes half the sheet and breaks the labels it promises never to break.**
- Evidence (measured): `c10stu-no-recorder-box-young-text-200-375x812.png`: sheet y 52-812; header y 52-185 (133 px: the handle and the close button), scrolling region y 186-421 (236 px, 31 %), foot y 422-812 (390 px, 51 %): "Back to my / homework", "Về danh sách bài / tập" ("bài tập" split), "Choose / a video".
- Code: HomeworkDetailDialog.tsx:558-581: the foot is always the way back above the primary; its own comment says "neither label is ever broken over two lines in any state", which holds at 100 % only. The grade moment solved the same problem at 150 % text (Z8: See it into the words, Close alone in the foot; `momentLayout.ts` `BIG_TEXT`).
- Why it matters: a child (or the parent beside them) who needs large text reads the task through a 236 px slot between two fixed bars. Precedent: R12 Z8, the moment's foot at 62 % at 200 %, a Minor.
- Fix (HomeworkDetailDialog.tsx): at `readTextScale() >= BIG_TEXT` (or on a short screen) render `homeLink` at the end of the scrolling body instead of in the foot, so the foot holds the one primary; `text-balance` on its Vietnamese so "bài tập" stays whole. Reshoot this id and a written-answer sheet at 200 %.

**B4. "What your teacher looks / for" at 320.** `c10stu-no-recorder-box-young-320x640.png` y 445-490 (zoomed): the rubric toggle's title leaves "for" alone on its line (its Vietnamese is under the sheet's foot). Code: VideoHomeworkSubmission.tsx:587, `<Bi k="vhw.lookingForToggle">` without balance. The young sheet's step 3 at 320 is where a child starts a video. Fix: `className="min-w-0 text-balance"` on that Bi (and `text-balance` in its `viClassName`), giving "What your teacher / looks for".

**B5. When the file line's Try again wraps under its sentence, it sits 12 px right of the line's icon and words.** `c9stu-own-file-fail-young-375x812.png` (zoomed, y 437-532): the alert icon starts at x 107 and the sentence at x 130; Try again's icon at x 118 and its words at x 142. FailPanel solved exactly this in C6 (R9 W10: `-ml-3` on its quiet Try again, FailPanel.tsx:54); FileOpenFailed did not take it (FileOpen.tsx:105, `px-3` and no negative margin). Fix: `-my-1 -ml-3` on FileOpenFailed's button, as the warn note has, so a wrapped Try again starts on the icon column.

**B6. The day and the PDF's words still differ between the card, the sheet and the moment.** (a) "Graded 4 Dec / Đã chấm 4/12" in the grade moment (`c9stu-grade-early-375x812.png` y 350-392; GradeMoment.tsx:75-79, date-fns `d MMM`) and in the sheet's result box (HomeworkSubmission.tsx:704), where the list card writes the same day "Graded Fri 4 Dec" through `dayLine` (homeworkLook.ts:102); the status names it as left. (b) The card's chunky PDF button still says "Open" in English only once the sheet is made, with English-only `aria-label`s "Open PDF" / "Download as PDF" (HomeworkPdfDownload.tsx:455-467), while the sheet's button says "Open homework sheet / Mở phiếu bài tập". Not seen (it needs a made PDF). Fix: `markedDate` and `gradedOn` through `shortDate` / `shortDateVi` (the `dayLine` pair); the chunky variant takes `child.open` / `child.label` (the card passes `<Bi k="hwd.pdfOpen" viClassName="text-hec-caption" />` for the ready state) and drops its English `aria-label` when `child` is given, as the pill does.

**B7 (nit-level). The list's tab counts float between the tab's two lines.** `c9stu-list-young-375x812.png` y 108-150 (zoomed): "3" beside "To do / Cần làm" and "2" beside "Done / Đã xong" sit halfway between the English and the Vietnamese, belonging to neither line (the same in R13's picture). UnderlineTabs (shared Aurelia primitive, lead). Fix: align the count with the first line (`self-start` with the English line's line-height), or set it after the English word.

Code nits, not scored:
- `PHONE_SCREEN` is `(max-height: 900px)` and is called "a phone", but it is also every laptop (a 1366 x 768 or 1280 x 800 viewport): the young and early grade moment's large Pip is now seen only on tablets in portrait and tall monitors. The behaviour is defensible; the name and comment (momentLayout.ts:25-34) should say "a screen 900 px tall or less".
- The idle box is as tall as its words; when the camera opens it becomes exactly 16:9, so where the words made it taller (young, the "asking" text) the box shrinks and the buttons below move up once. Not seen.
- HomeworkDetailDialog.tsx:482, the read-only sheet's "Handed in 4 Dec at 10:35 AM" (date-fns, 12-hour, English only), is a fourth form of the same kind of date.
- LessonQuizPlayer keeps its own one-line "English / Vietnamese" labels ("Check my answers / Kiểm tra", "Checking...") beside the new FailPanel, which follows the band's rule: one component, two bilingual rules.

## 5. Claims in C10-STU.md checked against the code and the pictures

| Claim | Holds? | Evidence |
|---|---|---|
| "Presentation and flow only. No rpc, write, storage path, upload, edge-function call ... changed" | **Yes** | `fab972a2` changes no query, rpc or write; HomeworkPdfDownload's generate path is the same with its toasts behind `quiet`; LessonQuizPlayer's mutation unchanged, only its `onError` toast removed. |
| A1: the idle box has no aspect ratio; a 16:9 floor; words in flow; taller where the words need it | **Yes (seen, measured)** | Section 3. |
| A2: the first frame decided from the screen, the text scale, the band, the comment; Pip small on any phone; See it in the words and the edge on a short screen or at 150 % text; measured again a frame later and on fonts.ready with flushSync | **Yes (code; 667, 812, 844, 200 % seen)** | momentLayout.ts; RewardMoment.tsx:150-176, 224, 297-311, 340-343; GradeMoment.tsx:89-95, 121-133, 141. The teen and dark moments were not reshot. |
| "Computed for 375 x 667 young ... Read all ends about 503" | **Close** | Seen: Read all / Đọc hết ends y 530 in the image (frame y 510), 27 px above the hairline. |
| A3 | **Yes (seen)** | Section 3. |
| A4: no toast with `child`; the pill's words; the failure under it; staff unchanged; the quiz's FailPanel | **Yes (code)** | Section 3; the staff callers pass no `child`. Residue: B6(b). |
| A5: openFail; recorder labels balanced; read-back note pretty; list sentence pretty; the card's class name balanced | **Yes in code; seen for the file line and the note** | Not in view: the list sentence, the foot's "Try the camera again". |
| A6: one day line on the sheet's Set, the home's badge and rows, the greeting, the list sentence (Vietnamese date), the Record row | **Yes (code; home, sheet, card seen)** | homeworkLook.ts:54-59; NextThing.tsx, HomeSections.tsx, HomeGreeting.tsx, HomeworkView.tsx:155-176, StudentRecord.tsx:174. The list sentence's Vietnamese date was a real bug (it carried the English date) and is fixed in code. |
| Nits taken: the quiet Try again lines on one edge; the read-back Vietnamese not 10 px right | **Yes (seen)** | `c10stu-readback-fail-young-note`. FileOpenFailed's wrapped case is B5. |
| URL table: each id shows its state | **Yes for every id shot** | 27 pictures, each in its state. Not shot by the lead: `c10stu-list-young-todo / -handed / -graded`, `c7stu-camera-fail-young`, the teen and dark moments. |
| Suites "student-band-portals 192/192" and the others | Not run here | |
| "No lead-only file" | **Yes** | None of AGENTS.md's shared files in `fab972a2`. |
| Lead lines: A7 in nova/ivory.ts; the font preload; the shoot rule | A7 done (`7fbfc57a`); the preload **not done**; the new tool honours the ready mark (every r14 picture in its state) | |

The family merge `5df21cbc` on student files, for a child's own login: unchanged. `useAgeBand.tsx:175` adds `|| role === "family"` only; `LookChoice.tsx` the same in `ageLocksLanguage`; HomeworkCard's `forParent` defaults to false and HomeworkView sets it from `useChildAudience().family`, which is `role === "family"` (familyAudience.ts:31); the early page is kept for a child (`band === "early" && !forParent`); the More pages' changes are each behind `family` / `forParent`. StudentDashboard and StudentAssignments now decide by `view` (childPageView): for a child's login the remembered id is set in the same effect that sets `isHydrated` (StudentProfileContext.tsx:20-24), so `view === "child"` is the old `studentId && isHydrated`, and the demo page's `view === "own"` is the old `isHydrated && !authLoading` with no remembered child. Nothing a child can see changed.

## 6. What is genuinely good and must not be lost

- The grade moment is now right at every phone height it was shot at: at 667 the grade, the teacher's first three lines, Read all whole, a fade that says there is more and an edge above a lone Close; at 812 and 844 everything in one view. Making the layout a function of what is known at the first render, and keeping the measurement as a correction only, is the right shape.
- The camera box holds its words at 320 and 375 in both places it lives, with a plain block-layout floor rather than a ratio trick.
- Failure lines say only what happened, beside their own Try again, in both languages for the young; the sheet's PDF failure no longer tells a child about a teacher's diagnostics page.
- One day line across the home, the list, the sheet and the Record page; the list sentence's Vietnamese no longer carries an English date.
- The level-up moment speaks to the young in both languages, like the ribbon it celebrates.
- The family merge touches the child's pages only behind the family role.
- From earlier rounds, still holding: one primary at the thumb in every sheet, "Next homework" after a hand-in, failures said in place, the young scale wherever a young child acts, dark mode where it was shot.

## 7. What I could not judge

- The teen grade moment (390 x 844, 195 x 422, 200 % at 390 and 1280) and every dark moment after the first-frame rule, which applies to all bands: not reshot.
- The young list's "To do", "Handed in" and "Graded" cards, the list sentence (A5, A6) and the sheet foot's "Try the camera again": not in the r14 set or not in view.
- A4 and B6(b) in a picture (a made or failed PDF is not capturable in the preview).
- Whether a real iPhone paints the corrected moment before a late font (the code makes the first frame right; the tool waited for fonts).
- Any motion as seen; the suites; a signed-in run against the deployed backend.

## 8. What would raise each score to its bar

- **Homework journey (92.4 to 95):** B3 (responsive to 5: 94.0); B6 (consistency to 5: 95.0); B4 and B5 (visual to 5: 99.0); V8 (performance to 5: 100). Shots: the teen and dark moments again, the three missing young cards, the list sentence in view, `c7stu-camera-fail-young`, a written-answer sheet at 200 % text.
- **Young and early home (91.0 to 95):** S9 at rest and B2 (visual and responsive to 5: 96.6); Install at 56 px in the young band (accessibility to 5).
- **Teen and junior home (93.4 to 95):** S9 at rest (responsive to 5: 95.0); the teen ring remembered per day (animation).
- **Lessons (79.0 to 90):** m14, the owner's ruling on the talk share, the five bilingual lesson components; a young-scale shot of a lesson's dialog.
- **The rest (83.0 to 90):** B1 (hierarchy, consistency), B2 and S9 (visual, responsive), the ErrorState's bilingual Try again (accessibility); 390 shots of the journal, resources, analytics and the catalogue's pending and loading states.
