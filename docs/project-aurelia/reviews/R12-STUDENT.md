# R12-STUDENT: independent review of the student portal after corrective round C8 STU

Reviewer: independent (built none of it, wrote none of R1-R11). Code read at HEAD `95c7d245` in `E:\hec-work\aurelia-cont`; the candidate is `20e68685` (checkpoint 11). Diffs read: the C8 student merge `e3b8cf9f` (`git diff e3b8cf9f^1 e3b8cf9f`, 15 files, 16 commits on `aurelia/c8-stu`), the family merge `a612e578` for its student files (`StudentAssignments.tsx`, `StudentDashboard.tsx`, `StudentLessonReports.tsx`), and the lead's `58633df9` for `src/components/ui/sonner.tsx` (toasts moved to the top). Status file `docs/project-aurelia/status/C8-STU.md` checked claim by claim against code and pictures, not trusted (section 5). Screenshots: the 12 in `aurelia-cont-shots/r12/student/` against `r11/student/` and `r10/student/`. Positions are image pixels (520 x 864 images, 520 x 687 for the 667 one; the phone is x 73-448 at 375 and x 65-455 at 390). The ones that matter were measured from the PNG's own pixels with a small decoder in my scratchpad, not by eye. Made-up data, reduced motion forced. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database; git read-only.

**What the r12 pictures show, and do not.** All 12 show the state they are named for. Note: `grade-long-375.png`, `grade-long-open-375.png` and `grade-long-early-375.png` are 375 x **844** (measured: the backdrop rgb(217,214,207) starts at y 844), not the 812 the status's URL table names; `grade-long-200-375x667.png` is 375 x 667. Not shot, though the status lists their URLs: the grade moment at 375 x 667 at 100 % text, the teen at 200 % text and at 200 % browser zoom, the laptop at 200 %, **dark** (again), the camera blocked in the young band, `camera-ask` ("Allow."), the catalogue's request dialog (Y5), the young list cards (Y4), "Graded / Đã chấm" in the young sheet header, the level-up moment.

## 1. Verdict

| Interface | R11 | R12 | Bar | Result |
|---|---|---|---|---|
| (1) Student home, teen and junior | 88.0 | **88.0** | 95 | NEEDS REFINEMENT |
| (2) Student home, young and early | 91.0 | **91.0** | 95 | NEEDS REFINEMENT |
| (3) The homework journey (list, sheet, hand-in written and video, saved result, failure, retry, graded, the grade moment) | 91.0 | **87.4** | 95 | NEEDS REFINEMENT |
| (4) Lessons, a lesson, class reports | 79.0 | **79.0** | 90 | NEEDS REFINEMENT |
| (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, catalogue, not-in-a-class | 83.0 | **83.0** | 90 | NEEDS REFINEMENT |

- (1) Student home, teen and junior: 88.0/100 - NEEDS REFINEMENT
- (2) Student home, young and early: 91.0/100 - NEEDS REFINEMENT
- (3) The homework journey: 87.4/100 - NEEDS REFINEMENT
- (4) Lessons, a lesson, class reports: 79.0/100 - NEEDS REFINEMENT
- (5) The other student pages: 83.0/100 - NEEDS REFINEMENT

Nothing passes. No Blocker.

What moved: every R11 finding is fixed in code, and four of five are seen. R11's Major Y1 is fixed for its harm: "Close / Đóng" is on the screen in every grade moment shot: the young (375 x 844), the early with Pip at 168 px, the teen with a 398-character comment, and the young at 200 % text on a 667 phone. Y2 is seen (the box says "The camera is off." over the red line), Y4 is seen in the sheet, Y5's "(Mon/Wed)" is gone. The builder also found and fixed a real app bug behind R11's unusable capture: after a hand-in whose list read failed, the sheet was rebuilt as an empty form; it now stays on "Handed in" (seen, `readback-fail-390.png`).

Why the journey still goes DOWN: the first pictures of the long-comment moment show that in the young and early bands the moment now depends on a scroll INSIDE the card on the tallest common phone. "Read all / Đọc hết", the control the fix added, is cut in half by the foot at 375 x 844, and pressing it changes nothing in view: the opened words land under the foot (new Major Z1; hierarchy and visual). States shot for the first time also show the sheet's header saying "Due tomorrow" over "Handed in" in the very state the app fix rescued (Z2), the young camera box squeezing out its own mark at 375 and on course to cut its words at 320 (Z3), the no-recorder box looking like an upload button that is not one (Z4), and a camera that failed on the device still offered as the primary (Z5). The functional drop also counts one defect no earlier round counted: a teacher's attached file that fails to open says nothing (Z6). None of these is a regression caused by C8; they are first seen or first counted now.

## 2. Scoring

### 2.1 Student home, teen and junior (88.0; R11 88.0)

Not touched by C8 and not reshot. R11's table stands: visual 4 (Install 38 px in a row of 44 px controls, measured again in `hw-sheet-teen-390.png` y 11-48), hierarchy 5, animation 4 (the teen ring per page load), functional 5, navigation 4 (menu items are `<button>`s), responsive 4 (S9: the bubble over content at rest), accessibility 4 (Install under 44 px), performance 5, consistency 5. The family merge makes the child's home wait for the sign-in to settle before its reads start (`useRememberedChildShown`, StudentDashboard.tsx:73; a named R11-FAMILY fix, negligible for a child's login, see the nits). The lead's toasts now sit at the top under the header, clear of the student bottom bar (sonner.tsx:24-26). **88.0.**

### 2.2 Student home, young and early (91.0; R11 91.0)

Not touched, not reshot. R11's table stands: visual 4 (S9 on the young hero at rest), hierarchy 5, animation 5, functional 5, navigation 4, responsive 4, accessibility 4 (Install 38 px where the young target is 56), performance 5, consistency 5. The level-up moment shares RewardMoment's new column (its content is Pip and two lines, so it never scrolls); not shot. **91.0.**

### 2.3 The homework journey (87.4; R11 91.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For, seen: the camera box truthful and calm when the camera is off (`camera-blocked-390.png` box y 387-588 with the CameraOff mark and "The camera is off.", the alert y 601-712; `camera-fail-young-375.png` box y 310-498 with "Máy quay đang tắt." beneath); the title-and-class line balanced, line 1 ending on the separator and "Starters Stars (Mon/Wed)" whole on line 2 (`grade-long-375.png` y 345-380); the teen moment with a 398-character comment folded to four lines with an ellipsis and "Read all", 581 px tall, centred (`grade-long-teen-390.png` y 131-712); the young header's two-line pill held whole (`hw-sheet-young-375.png` y 120-166). Against, seen: "Read all" cut through by the foot, its chevron clipped at y 666 and "Đọc hết" hidden (Z1); the young no-recorder box without the mark its code draws (Z3); a dark box with an upload arrow that is not a button (Z4); "Xem bài / này" at 200 % (Z8). |
| Information hierarchy and usability | 15 | 4 | 12 | For: one primary at the thumb in every r12 sheet ("Record my video" y 788-832, "Choose a video", "Next homework", "Write my answer"); "Listen to the task / Nghe đề bài" right under the task (`hw-sheet-young-375.png` y 469-524). Against, seen: in the young and early bands the teacher's words, the point of the moment, now sit behind a scroll inside the card with only a 1.3:1 hairline to say so, and "Read all" seems to do nothing when pressed (Z1: `grade-long-open-375.png` is the same picture as `grade-long-375.png` above y 615). |
| Animation and interaction (from code) | 15 | 5 | 15 | Nothing new animates: the moment's entrance, the Calm fade and the Off still card are unchanged (RewardMoment.tsx:188-194); "Read all" opens the text instantly; the foot's hairline changes colour only, the border is always 1 px, so nothing moves (:260-265). The ResizeObserver and the matchMedia listener are cleaned up (:70-84, :158-168). Small: the chevron's 200 ms rotation ignores the app's Motion Off (nit). Not seen. |
| Functional completeness | 15 | 4 | 12 | For: the sheet now survives a failed list read after a hand-in (HomeworkView.tsx:273 `key`; seen in `readback-fail-390.png`: "Handed in", the bonus line, "It is handed in, but it could not be shown yet." and Try again, y 590-717), a real bug the builder found; the voice stops on close and on Next homework (Y3, code). Against: the header in that same state says "Due tomorrow" (Z2, seen); after "We couldn't open the camera on this device" the primary still opens the camera (Z5, seen); a teacher's file that fails to open says nothing (Z6, code). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged: "Next homework" after a hand-in (`readback-fail-390.png` y 788-832), "Back to my homework" in every sheet foot, "See it" on the grade moment. |
| Responsive behaviour | 8 | 4 | 6.4 | For, seen: Close in view at 375 x 844 young (card y 16-827), early (y 18-825), 390 teen (y 131-712) and 200 % text at 375 x 667 (y 41-626). Against: the camera box is a fixed 16:9 frame with `overflow-hidden`; the young no-recorder words already squeeze its mark out at 375 (measured) and would be cut at 320 (Z3, computed). |
| Accessibility | 7 | 5 | 7 | For: at 200 % text the moment keeps Close on screen and the words scroll (seen); the scrolling words join the focus ring while they scroll (RewardMoment.tsx:131-133, 245); "Read all" has `aria-expanded` / `aria-controls` (GradeMoment.tsx:139-140) and the 56 px young / 44 px teen target (BUTTON); Listen 56 px (measured y 469-524); the camera lines stay `role="status"`. Small: the focusable words region has no role or name (nit). |
| Performance | 5 | 4 | 4 | Unchanged: V8 (a video Try again uploads into a new `${Date.now()}` folder). The new observers are one per moment and disconnected. |
| Design consistency | 5 | 5 | 5 | Y4 seen: the young sheet's header now carries its Vietnamese like every other line ("To do / Cần làm", "Due Mon 30 Nov / Hạn nộp 30/11", `hw-sheet-young-375.png` y 120-166 and 224-261), the teen's stays English (`hw-sheet-teen-390.png` y 109-137); the moment and the sheet name the teacher's words the same way. Small: "Set 26 Nov" (date-fns) beside "Due Mon 30 Nov" (dayjs) on the same line (nit). |
| **Total** | | | **87.4** | |

### 2.4 Lessons, a lesson, class reports (79.0; R11 79.0)

Not touched for a student login (the family merge's `StudentLessonReports.tsx:201-204` change is in the family branch) and not reshot. R11's table stands: visual 4, hierarchy 4, animation 4, functional 4, navigation 4, responsive 4, accessibility 4, performance 3 (m14), consistency 4. **79.0.**

### 2.5 The other student pages (83.0; R11 83.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Y5 in the request dialog fixed in code only (ClassCatalog.tsx:331, 336: description `text-pretty`, English in ink over the soft caption; label `text-balance`); not reshot. The Record page shares the camera box: Y2 holds there too (code), and so do Z3 and Z4. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged; Record not reshot. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged; Z5 (the failed camera offered again) applies to the Record page too, one Minor. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 unchanged at rest. |
| Accessibility | 7 | 4 | 5.6 | Unchanged: the page-level ErrorState's English-only Try again (carried, lead). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Unchanged (pill against underline tabs; ErrorState beside FailPanel). |
| **Total** | | | **83.0** | |

## 3. R11 findings: state at R12

| R11 | State | Evidence |
|---|---|---|
| **Y1 (Major)** the grade moment cannot scroll; Close pushed off screen | **Fixed for its harm (seen)**; residue Z1 | RewardMoment.tsx:209 (layer `max-h-[100dvh] flex-col overflow-y-auto`, safe-area padding), :222 (card `m-auto max-h-full flex-col`), :242-256 (words `min-h-0 flex-1 overflow-y-auto`), :260-291 (foot, never scrolls), :56-58 and :197 (Pip 88 px at 740 px tall or less); GradeMoment.tsx:49-56, 129-150 (fold over 160 characters or four lines, "Read all / Đọc hết"). Seen: Close in view in `grade-long-375.png` (y 747-803), `grade-long-early-375.png`, `grade-long-teen-390.png` (y 645-690), `grade-long-200-375x667.png` (y 470-588). Not shot: 375 x 667 at 100 %, teen 200 %, browser zoom, laptop. Residue: at 375 x 844 the young and early words need the inner scroll and "Read all" is cut (Z1). |
| Y2 the camera box promised practice over "blocked" | **Fixed (seen: teen blocked, young failed)** | VideoRecorder.tsx:92, 485-497 (`CAMERA_DOWN`, `cameraDown`, `vrec.cameraOff`, `BoxIcon`); `camera-blocked-390.png` box y 387-588 "The camera is off." over the alert y 601-712; `camera-fail-young-375.png` box y 310-498 with "Máy quay đang tắt." Young blocked not shot. |
| Y3 Listen kept reading | **Fixed in code, not seen** (a voice) | HomeworkDetailDialog.tsx:284 (`useEffect(() => () => stopSpeaking(), [homework.id])`), VideoRecorder.tsx:203-213 (`spoke` ref; stops on unmount only if it spoke), kidVideo.ts `stopSpeaking`. The sheet unmounts on close (rendered only while a homework is selected, HomeworkView.tsx:271). |
| Y4 young sheet header English only | **Fixed (seen in the sheet; list cards in code)** | StateWords.tsx (`BadgeWords`, `DateWords`), HomeworkDetailDialog.tsx:310-341, HomeworkCard.tsx:53-81; `hw-sheet-young-375.png` pill "To do / Cần làm" y 120-166, "Due Mon 30 Nov / Hạn nộp 30/11" y 224-261 (the Vietnamese under the English, not under the icon); `hw-sheet-teen-390.png` English only. Not shot: "Graded / Đã chấm", "Due tomorrow / Hạn ngày mai", the list cards. |
| Y5 single words alone | **Fixed for "(Mon/Wed)" (seen); the rest in code** | `grade-long-375.png` y 345-380 and `grade-long-teen-390.png` y 288-322: line 1 ends with the separator, the class name whole on line 2. "Allow.", "con.", "empty)": `text-balance` / `text-pretty` in code (VideoRecorder.tsx:629, ClassCatalog.tsx:331, 336), not reshot. A new one at 200 %: "Xem bài / này" (Z8). |
| R11 section 7: the written read-back failure never seen | **Fixed and seen; it was an app bug** | HomeworkView.tsx:273 `key="homework-sheet"`: the success branch (:364-375) and the failed branch (:353-361) both return a Fragment, so the keyed sheet is matched across their different sibling lists instead of rebuilt. `readback-fail-390.png`: the leaf box "Handed in" y 590-620, "Handed in early: 5 bonus points.", the bare note, Try again y 697-717, "Next homework" at the thumb. Residue: the header (Z2). |
| R11 section 7: X3 never seen | **Seen; the young box lacks its mark** | `no-recorder-390.png` box y 307-508: the Upload mark y 363-396 and the words; `no-recorder-young-375.png`: pills "1. Look / 2. Choose / 3. Send" with the Upload mark in the middle one (y 120-180), the box's words y 389-528, **no mark** (Z3). |
| R11 section 7: the young camera failure never shot | **Seen** | `camera-fail-young-375.png`: bilingual box and alert; its primary is Z5. |
| R11 section 7: the level-up moment, dark | **Still not shot** | |
| Nit: one store for "a moment is up" | Not changed (status: left; the launcher's side is the shell's) | `momentGate.ts` and `momentOnBody.ts` both still exist. |
| Nit: the Toaster's offset under the young bar | **Moot** (the lead moved toasts to the top) | sonner.tsx:24-26; the new place has its own cost in the sheet (Z7). |
| Nit: the no-recorder box is not a button | **Seen now; counted** | Z4. |
| Nit: the read-back capture | Explained: an app bug, fixed (above) | |
| V8 (R8) Try again re-uploads into a new folder | **Not fixed** (lead's go) | Upload path unchanged. |
| S9 (R7) assistant over content at rest | **Not fixed** | Layout.tsx, AssistantLauncher.tsx not in C8. |
| N9 (R6) Install under 44 px | **Not fixed** | 38 px: `hw-sheet-teen-390.png` y 11-48 (measured). |
| Carried | Not changed | m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak on the device day, shell nav as buttons, pill against underline tabs, the talk share in the child bands (owner), the five bilingual lesson components, the page-level ErrorState retry in English only, the video hand-in's missing early bonus (owner), sharing a child's video with the class on by default (owner). |

## 4. New findings, most severe first

No Blockers.

### Major

**[Major] Z1. In the young and early bands the grade moment hides the teacher's words behind a scroll inside the card on the tallest common phone; "Read all / Đọc hết" is cut in half by the foot, and pressing it changes nothing in view.**
- Evidence (measured): `grade-long-375.png`, the young moment at 375 x 844 with the preview's 398-character comment: the card fills the layer, y 16 to 827 (16 px of scrim above and below); the foot's hairline is at y 666 and the foot runs to y 827 (161 px), so the words get y 16-666. The comment's fourth line ("the last. I liked how you told us ...") is at y 610-623, "Read all" at y 647-658, and its chevron, centred on the two-line label, is clipped at y 661-666; "Đọc hết" lies wholly under the foot. `grade-long-open-375.png`, "Read all" pressed: everything above y 615 is the same picture; the opened text continues under the foot ("why you love football: you play it" cut at y 666) and "Show less" is out of view. `grade-long-early-375.png`: Pip 168 px, three comment lines, then the foot; the fourth line, "Read all" and "1 more homework was marked" are all below it, and no ellipsis is in view. The only sign that more is there is the hairline, `hec-line` rgb(226,218,203) on `hec-raised` rgb(255,254,250), about 1.3:1.
- Code: Pip shrinks by screen height only (`SHORT_SCREEN = "(max-height: 740px)"`, RewardMoment.tsx:56-58, 197), so from 741 to 844 px it stays 112 px (young) or 168 px (early) whatever the words need; the fold is four lines in every band (GradeMoment.tsx:49-50, 132); "Read all" only flips `open` (:141-144) and nothing brings the opened words into view. Computed for a real phone: 390 x 844 in Safari leaves about 750 px, still above 740, so Pip stays 112 and the words area is about 557 px; it ends about two lines into the comment, with neither the ellipsis nor "Read all" in view.
- The status says the 812 px URL shows "the same" as the short phone, i.e. "Read all / Đọc hết", See it and Close on the screen (C8-STU.md, URL table). The capture at 844, taller than 812, does not.
- Why it matters: the teacher's words are what a Grade 1-3 child (and the parent reading with them) waits for in this moment, and a video homework's comment is the approved feedback paragraph (R11 Y1). The fix moved the overflow from Close to the comment: on the common phone the words are mostly hidden behind a nested scroll the child is not told about, the one control added to open them is cut in half, and when the child presses it nothing they can see changes, so it reads as broken. Close and "See it" (the sheet with the whole comment) are always in reach, so this is not a Blocker.
- Fix (RewardMoment.tsx, GradeMoment.tsx):
  1. Fold at three lines in the young and early bands (`line-clamp-3`; four for junior and teen, whose card fits), and draw Pip at 88 px whenever the comment is folded or the words scroll, not only on a short screen (GradeMoment passes a `compact` prop to RewardMoment, or RewardMoment uses `short || scrolls`, measured once with the full Pip). Worked out at 375 x 812-844: Pip 88, the marked line, the medallion, the title, the date, three lines and "Read all" come to about 600 px, inside the 618-650 px words area, so the FOLDED card needs no inner scroll and "Read all / Đọc hết" is whole above the foot.
  2. On "Read all", scroll the words so the comment box's top is at the top of the words area (`const scroller = box.closest("[data-moment-words]"); scroller.scrollTop = box.offsetTop - 8`, instant, no smooth scroll under Calm or Off), so what the child sees after the press is the comment from its first line; "Show less" scrolls back to the top.
  3. While the words scroll, a visible cue at their foot rather than the hairline alone: a 24 px fade (`pointer-events-none sticky bottom-0 -mt-6 h-6 bg-gradient-to-t from-hec-raised`), or the hairline at `border-hec-line-strong`.
  - Reshoot `c8stu-grade-long` at 375 x 844 and 375 x 667 at 100 % text, `c8stu-grade-long-open` at both, and `c8stu-grade-long-early` at 375 x 844: folded, "Read all / Đọc hết" whole and above the foot; pressed, the comment's first line at the top of the words.

### Minors

**Z2. After a hand-in whose list read failed, the sheet's header still says "Due tomorrow" over "Handed in".** `readback-fail-390.png`: the amber badge with a clock, "Due tomorrow", and "Due Thu 3 Dec" (y 109-205), and under step 3 the leaf box "Handed in" (y 590-620) and "It is handed in, but it could not be shown yet." Code: the badge is `calmState({ ...homework, submission })` with `submission = homework.submission || null` (HomeworkDetailDialog.tsx:236-238), the list's item, which the failed read did not refresh; the sheet already knows the hand-in from `phase === "waiting"` (:205, :489). In R11 this state was never drawn (the sheet was rebuilt); the app fix makes it reachable, so it is new. Truth: a label the page itself contradicts, in the state where the child is least sure the work was sent. Fix: in HomeworkDetailDialog, `const submission = homework.submission || (phase === "waiting" ? { status: "submitted" } : null)` before `getHomeworkStatus` / `calmState`, so the badge reads "Handed in" (success tone; "Đã nộp" beneath for the young); the date line stays the due date. A case in `student-band-portals.test.mjs`: the header badge with the list read failing after a hand-in.

**Z3. The camera box is a fixed 16:9 frame that clips its message: in the young band at 375 the no-recorder words already squeeze out the box's mark, and at 320 they would be cut.** Measured: `no-recorder-young-375.png`, box y 357-545 (343 x 188), the six lines y 389-528, and no ink at all between the box's top and the first line, where C7's Upload mark should be; `no-recorder-390.png` draws it (y 363-396). Code: the box is `relative aspect-video ... overflow-hidden` (VideoRecorder.tsx:610), the message `absolute inset-0 flex flex-col items-center justify-center gap-3 p-4` (:622) and `BoxIcon` has no `shrink-0` (:625): mark 40 + gap 12 + six lines of 24.8 px is about 201 px against about 156 px inside, so the flex column shrinks the mark to nothing (the measured text position matches a mark of height 0 plus the 12 px gap). At 320 px (docs/DESIGN_SYSTEM.md:372: "Check at 320 too: nothing may be cut") the box is about 288 x 162, 130 px inside, and "Trình duyệt này không quay video" (275 px wide at 375) no longer fits a 256 px line: seven lines, about 174 px, so the first and last lines are cut by the frame, centred, with no scroll. The same box is on the Record page. Fix: in the idle phase draw the message in flow (not `absolute`) and leave `overflow-hidden` off (CSS `aspect-ratio` then grows the box to its content, because its automatic minimum height applies only while overflow is visible); keep `overflow-hidden` for the preview, recording and review phases, whose video needs the frame; `shrink-0` on `BoxIcon`. Reshoot `c7stu-no-recorder-young` at 320 x 640 and 375 x 812: the mark and every line inside the box.

**Z4. With no recorder, the box looks like the upload button and says "choose it here", but it is not a button.** `no-recorder-390.png`: the largest thing in step 3, a dark 358 x 201 box (y 307-508) with an Upload arrow, the same mark as the primary "Choose a video" at y 788-832, and the words "...then choose it here." Code: a `div` (VideoRecorder.tsx:622). R11 left this as a nit to check in the reshoot; seen now, a child's first tap lands on the box and nothing happens. Fix (keeping one primary): the mark shows the state, not the action (`VideoOff`), and `vrec.noRecorder` points at the button: "This browser cannot record. Make your video with the camera app, then press Choose a video." / "Trình duyệt này không quay video được. Con hãy quay bằng ứng dụng máy ảnh, rồi bấm Chọn video." (draft). Files: VideoRecorder.tsx, src/lib/copy/student.ts.

**Z5. After "We couldn't open the camera on this device", the primary is still "Record my video".** `camera-fail-young-375.png`: the alert (y 513-683) says the device could not open the camera and "You can also choose a video you already made"; the full-width primary "Record my video / Quay video" (y 771-831) is the thing that just failed, and the way that works is the quiet "Choose a video / Chọn video" at the right of the foot. Code: the idle primary is `vrec.record` -> `startCamera` whenever `canRecord`, whatever the notice (VideoRecorder.tsx:503-508); `vrec.cameraFailed` is every camera error but NotAllowedError (:268). A young child presses the big button again and gets the same red line. Fix: when the notice is `vrec.cameraFailed`, the primary becomes `{ icon: Upload, k: "vrec.choose", onClick: chooseFile }` and the quiet secondary "Try the camera again" / "Thử lại máy quay" (new `vrec.tryCamera`, draft) calls `startCamera`; for `vrec.cameraBlocked*` keep Record as now (its line says to allow and try again). File: VideoRecorder.tsx.

**Z6. A teacher's attached file that fails to open says nothing.** HomeworkDetailDialog.tsx:250-257: `downloadFile` awaits a signed URL, then `window.open`s it; a failed read or a null URL only reaches `console.error`. A `window.open` after an `await` is also commonly treated as a pop-up and blocked by iPhone Safari, so on a child's iPhone the tap can do nothing at all. The brief lists "a failed read that looks like nothing"; the child is left tapping the file in step 2. Pre-existing, not C8; not seen. Fix: download as the child's own file already does (HomeworkSubmission.tsx:578-589: `files.download` to a blob and an anchor, no pop-up), show "Opening…" on the row while it runs, and on failure an inline line under that row, `role="alert"`, with the copy's `hwd.downloadFail` (Vietnamese beneath for `beneath`) and Try again.

**Z7. Toasts now fall on the sheet's close button.** The lead put toasts at the top, `calc(var(--hec-sticky-top) + 8px)`, across the width on a phone (sonner.tsx:24-26): about y 69-135 under the 61 px teen header. The student sheet starts at y 51 with its close button at y 60-103 (teen) / 60-115 (young) in every r12 sheet shot, and sonner's layer is above the sheet. Two student toasts fire while the sheet is open: the child's own handed-in file failing to download (HomeworkSubmission.tsx:583) and the bonus line when the child is already changing the answer (:651). For about four seconds the close button and the title are covered. Not seen. Fix on the student side (no lead file): say both in place, the download failure as an inline line under the file (as in Z6), the bonus as the existing `bonusLine` in the form while editing; then no student toast fires while a sheet is up.

**Z8. At 200 % text the moment's foot takes 62 % of the card and leaves one word alone.** `grade-long-200-375x667.png`: card y 41-626, the foot y 264-626 (362 px), the words y 41-264 (Pip and "Your teacher", the next line cut); "See it" wraps its Vietnamese to "Xem bài" / "này". Fix: when the screen is short and the words scroll, put "See it" at the end of the words (it scrolls with them) and keep Close alone in the foot (RewardMoment.tsx:267-278); `text-balance` on the button's Vietnamese (`<Bi k="grade.see" viClassName="text-balance" />`, GradeMoment.tsx:87).

Code nits, not scored:
- The words region is focusable while it scrolls but has no role or name (RewardMoment.tsx:242-247): `role="region"` with `aria-label={label}`.
- The "Read all" chevron rotates over 200 ms under the app's Motion Off (`transition-transform duration-hec-tab`, GradeMoment.tsx:148; `--hec-motion-tab` is zeroed only for the device's reduced-motion request, index.css:2183-2196); MOTION_SYSTEM says every component reads the level. `[[data-hec-motion=off]_&]:transition-none`, as the Toaster does.
- `fits` (GradeMoment.tsx:77-81) is measured on mount and on Show less, not when the phone turns.
- The header's "Set" line is formatted by date-fns without the weekday ("Set 26 Nov", HomeworkDetailDialog.tsx:242-247) beside the due line from dayjs ("Due Mon 30 Nov").
- The family merge: a child's own home and homework now wait for the sign-in to settle, and may ask the family roster once while it settles (useRememberedChildShown.ts:27-30). Named (R11-FAMILY Major 1), right for families, negligible for a child.
- The moment's cap is 100dvh less 32 px (96 % of an 844 phone); docs/DESIGN_SYSTEM.md:371 says dialogs at 375 are at most 85dvh. Whether a reward moment is exempt is the lead's call; with Z1's fix the folded young card is about 760 px, so 85dvh (717 px) would bring the inner scroll back.

Carried, not re-argued: V8, S9 at rest, Install 38 px (both bands), m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak read, shell nav as buttons, pill against underline tabs, the talk share in the child bands, the five bilingual lesson components, the page-level ErrorState retry in English only, the preview's video homework body. For the owner, not scored: video sharing with the class on by default; no early bonus for a video hand-in.

## 5. Claims in C8-STU.md checked against the code and the pictures

| Claim | Holds? | Evidence |
|---|---|---|
| "Presentation and flow only. No rpc, write, storage path, upload, edge-function call ... changed" | Yes | Diff of `e3b8cf9f`: no line in a `mutationFn`, an insert, an upload or the analysis call; the behaviour changes are the sheet's `key` and `stopSpeaking`. |
| Y1: layer capped at 100dvh with safe areas, "a column that can scroll as a last resort"; card capped; words scroll; foot never scrolls; hairline only while scrolling; words in the focus ring; Pip 88 at 740 px or less | Code yes; seen yes; **"last resort" no** | RewardMoment.tsx:209-291. At 375 x 844 the young and early words scroll as the normal case for a long comment (Z1). |
| Y1: fold over 160 characters or four lines; "Read all / Đọc hết" 44 / 56 px with `aria-expanded`, `aria-controls`; a comment that fits loses the button | Yes (code) | GradeMoment.tsx:49-81, 136-150. Teen seen folded (`grade-long-teen-390.png`). |
| URL table: the 812 px phone shows "the same" as the short one, "Read all", See it and Close on the screen | **No** | `grade-long-375.png` is 844 px tall and "Read all" is cut by the foot, "Đọc hết" hidden (Z1). |
| Y2: CameraOff and "The camera is off." / "Máy quay đang tắt." when blocked or failed; a new request clears it | Yes (seen) | `camera-blocked-390.png`, `camera-fail-young-375.png`; `cameraDown` requires `!opening` (VideoRecorder.tsx:485-486). |
| Y3: the sheet and the recorder stop the voice | Yes (code) | As in section 3. |
| Y4: `BadgeWords`, `DateWords` for `beneath`; the teen unchanged | Yes (seen in the sheet) | List cards code only. |
| Y5: balanced / pretty on the five lines; English in ink over the soft Vietnamese in the request dialog | Yes for "(Mon/Wed)" (seen); code for the rest | Not reshot. |
| The sheet kept when the list read fails after a hand-in (an app bug) | Yes (code and seen) | The keyed child of the two Fragments; `readback-fail-390.png`. Residue Z2. |
| No recorder, young: "the pills ... (upload mark in the middle one), the words to use and the box, all in view" | Yes as worded | But the box's own mark, which C7 added and the teen shot shows, is not drawn (Z3). |
| Suites "student-band-portals 83/83 (47 new)" and the others | Not run here | |
| "No lead-only file" | Yes | `screens/index.ts` unchanged (c7stu.ts imports c8stu); none of AGENTS.md's shared files in the diff. |

## 6. What is genuinely good and must not be lost

- Close is on the screen in every grade moment shot, at both scales, with the early band's large Pip, a 398-character comment and 200 % text, and focus, Escape and the scrim behave as before. The mechanism (a capped column whose words scroll and whose foot does not) is the right one; Z1 is about what goes into it.
- The teen moment with a long comment is a model: four lines, an ellipsis, "Read all", "See it", Close, 581 px, centred.
- The camera box now tells the truth when the camera is off, in both languages for the young, with the red line below saying why and what to do.
- The builder went beyond the brief and found why the written read-back was never photographed: the sheet was rebuilt as an empty form after a failed list read. A child who had handed in now sees "Handed in" and Try again instead of a blank answer box.
- The young sheet's header now reads in both languages like the rest of the sheet, and the two-line pill keeps each word whole.
- The voice stops when the sheet closes or the next homework opens.
- From earlier rounds, still holding: one primary at the thumb in every sheet, "Next homework" after a hand-in, failures said in place, the young scale wherever a young child acts, no toast in the hand-in flow itself.

## 7. What I could not judge

- The grade moment at 375 x 667 at 100 % text (the case R11 asked for first), the teen at 200 % text, at 200 % browser zoom and on a laptop: listed by the status, not in the r12 set. Z1's real-phone figures are computed from the measured cards.
- **Dark mode** of anything; the portalled moment in dark especially.
- The young list cards and "Graded / Đã chấm", "Due tomorrow / Hạn ngày mai" in the young header (Y4 beyond "To do").
- The catalogue's request dialog after Y5, and "Allow." in `camera-ask`.
- The camera blocked in the young band.
- The level-up moment above the bubble (R10 X1 for LevelGate).
- Z3 at 320 and Z7 (code and arithmetic only).
- Any motion as seen; Y3 (a voice). The suites (not run) and a signed-in run against the deployed backend.

## 8. What would raise each score to its bar

- **Homework journey (87.4 to 95):** Z1 (hierarchy to 5: 90.4); Z1's cut control together with Z3's missing mark and Z4 (visual to 5: 94.4); Z2, Z5 and Z6 (functional to 5: 97.4); Z3 (responsive to 5: 99.0); V8 (performance to 5: 100). Shots needed to keep the 5s honest: `c8stu-grade-long` at 375 x 667 and 375 x 844 at 100 %, folded and with "Read all" pressed, the early band at 844, the teen at 200 %, dark; `c7stu-no-recorder-young` at 320 and 375; `c7stu-readback-fail` showing the header; `c7stu-camera-fail-young` after Z5.
- **Teen and junior home (88.0 to 95):** Install at 44 px (visual and accessibility to 5: 93.4), S9 at rest (responsive to 5: 95.0); the shell nav as links, the teen ring remembered per day.
- **Young and early home (91.0 to 95):** the assistant clear of the young hero at rest (S9; visual to 5: 95.0), Install at 56 px in the young band; shots of the young level-up moment and of both bands at 375.
- **Lessons (79.0 to 90):** m14, the owner's ruling on the talk share, the five bilingual lesson components; a young-scale shot of a lesson's dialog.
- **The rest (83.0 to 90):** S9 (responsive), the ErrorState's bilingual Try again (accessibility, consistency), Z3 / Z4 / Z5 on the Record page, the catalogue's Y5 lines and its failure state seen (visual), S4 in a picture and Record's action in reach (hierarchy); 390 shots of the journal, resources, analytics and the catalogue's pending and loading states.
