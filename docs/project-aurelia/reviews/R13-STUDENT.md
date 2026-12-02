# R13-STUDENT: independent review of the student portal after corrective round C9 STU

Reviewer: independent (built none of it, wrote none of R1-R12). Code read at HEAD `49a3cd82` in `E:\hec-work\aurelia-cont`; the candidate is `d8889138` (no student file changed between the C9 student merge `119b8194` and HEAD: `git log 119b8194..49a3cd82` on the student, video-homework, copy, index.css, button, PWAInstallButton and More-page files is empty). Diffs read: the C9 student merge `119b8194` (`git diff 119b8194^1 119b8194`, 12 files, 12 commits on `aurelia/c9-stu`), the family merge `3901781f` for `StudentJournal.tsx`, `StudentResources.tsx` (and its hook `useRememberedChildShown.ts`), and the lead's `0a9d5ada`, `a374c20b` (Motion Off in CSS, `ui/button.tsx` press), `b1667563` (Install 44 px), `bffc5361` (TextLink), `5b1d5808` (DESIGN_SYSTEM: a reward moment may use 100dvh). Status file `docs/project-aurelia/status/C9-STU.md` checked claim by claim against code and pictures, not trusted (section 5). Screenshots: the 49 in `aurelia-cont-shots/r13/student/` against `r12/student/` and `r11/student/`. Positions are image pixels (phone frame at x 73-448 for 375, x 65-455 for 390, x 100-420 for 320; images are 20 px taller than the frame). The ones that matter were measured from the PNG's own pixels (System.Drawing in my scratchpad), not by eye. Made-up data, reduced motion forced. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database; git read-only.

**What the r13 pictures show, and do not.** Most show their state. These do NOT show what their name promises: `c9stu-readback-fail-young-375x844` (the sheet is scrolled to step 2: the header badge, Z2's point, is out of view); `c9stu-file-fail-young-375x812` and `c9stu-file-opening-young-375x812` (the teacher's file row is cut by the sheet's foot at y 660: neither the failure line nor "Opening… / Đang mở…" is in view); `c9stu-own-file-fail-390x844` and `-young-375x812` (the child's own file is below the foot in both: Z7 not seen); `c9stu-record-camera-fail-young-375x812` (the Record page's buttons are below the bottom bar: Z5 on the Record page not seen); `c9stu-list-young-375x812` (one card, "Due today", is in view: the other four states are not). Two light young captures were taken before the display font's Vietnamese subset had arrived: `c9stu-catalog-young-375x812` draws its serif lines in the Georgia fallback, and `c9stu-list-young-375x812` draws "Sắp tới" as "Să ́p tới" (y 397-413, the acute detached; the source string is the precomposed U+1EAF, `src/lib/copy/student.ts:137`); the dark twins of both draw Newsreader correctly. So the capture run does not wait for fonts, which matters for A2 below. The grade moment's long-comment early band was shot at 844 and 667, not 812.

## 1. Verdict

| Interface | R12 | R13 | Bar | Result |
|---|---|---|---|---|
| (1) Student home, teen and junior | 88.0 | **93.4** | 95 | NEEDS REFINEMENT |
| (2) Student home, young and early | 91.0 | **90.0** | 95 | NEEDS REFINEMENT |
| (3) The homework journey (list, sheet, hand-in written and video, saved result, failure, retry, graded, the grade moment) | 87.4 | **87.8** | 95 | NEEDS REFINEMENT |
| (4) Lessons, a lesson, class reports | 79.0 | **79.0** | 90 | NEEDS REFINEMENT |
| (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, catalogue, not-in-a-class | 83.0 | **83.0** | 90 | NEEDS REFINEMENT |

- (1) Student home, teen and junior: 93.4/100 - NEEDS REFINEMENT
- (2) Student home, young and early: 90.0/100 - NEEDS REFINEMENT
- (3) The homework journey: 87.8/100 - NEEDS REFINEMENT
- (4) Lessons, a lesson, class reports: 79.0/100 - NEEDS REFINEMENT
- (5) The other student pages: 83.0/100 - NEEDS REFINEMENT

Nothing passes. No Blocker. Two Majors.

What moved: R12's Major Z1 is fixed where the status said it was measured: at 375 x 844 and 375 x 812 the young and early cards fold at three lines, Pip stands at 88 px beside the medallion, and "Read all / Đọc hết" sits whole inside the comment box above the foot with no inner scroll (seen). Z2 (the header says "Handed in", teen), Z4 (a crossed-out video mark and words that point at the button), Z5 (after a camera that failed, "Choose a video" is the primary) and Z6 (the teacher's file failure in place, teen) are seen fixed; Z8 is seen at 200 % in every band, on a laptop and at 200 % zoom. Install is now 44 px (measured). Dark mode is seen for the first time and holds.

Why the journey barely moves: Z3's fix did not do what it says. The camera box stays 16:9, and with its clipping removed its words now spill out of it: the mark hangs over the box's top edge at 375 and onto the panel above at 320 (A1, Major, a regression). And at 375 x 667, the real viewport of most iPhones in Safari, none of Z1's rescue is in the pictures: "Read all" is wholly under the foot, there is no fade and no hairline, and "See it" has not moved (A2, Major). The scroll cue is decided by a measurement after paint, and the captures disagree with themselves about it.

## 2. Scoring

### 2.1 Student home, teen and junior (93.4; R12 88.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | R12's one deduction is gone: Install is 44 px in the row of 44 px controls (measured: `c9stu-catalog-teen-390x844.png` x 245, border y 8-51; the teen sheets the same). The teen level-up moment is calm and centred: the Seal, "You reached Level 4", Close, 190 px (`c9stu-level-up-teen-390x844.png` y 318-526). |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged; the home behind the teen moment still leads with "The next thing" (same picture, y 207-330). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged: the teen ring per page load. The app's Motion Off now stills CSS transitions and spinners app-wide (index.css:2198-2224); the student kit's own button recipe still compresses on press at Off (nit, A7). Not seen. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged: shell menu items are buttons. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 at rest, seen again: the assistant's bubble over the catalogue card's right edge (`c9stu-catalog-teen-390x844.png` x 392-438, y 720-765). |
| Accessibility | 7 | 5 | 7 | Install at 44 px; the teen moment focuses Close (gold ring, same picture y 457-503). |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged. |
| **Total** | | | **93.4** | |

### 2.2 Student home, young and early (90.0; R12 91.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For, seen: the young home in dark keeps every line and the ring readable (`c9stu-home-young-dark-375x812.png`); the level-up moment is a clean column (`c9stu-level-up-young-375x812.png` card y 205-606). Against: S9 at rest, seen: the bubble beside Listen inside the next-thing card (same dark picture x 385-430, y 668-713). |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged: "Open my homework" is the one primary of the hero. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged; the level moment shares RewardMoment's entrance (Calm a fade, Off still). |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 at rest (above). |
| Accessibility | 7 | 4 | 5.6 | Install is now 44 px (measured `c9stu-list-young-375x812.png` x 214, y 14-57) against the young scale's 56 px target (index.css:1893). |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 4 | 4 | First seen now: the level-up moment's title "Quiz Warrior" is English only under a bilingual heading in the young and early bands, while the home's own ribbon says "Quiz Warrior / Chiến binh đố vui" (A3); the home's due line reads "Hạn nộp T2 30/11" where the list and the sheet read "Hạn nộp 2/12" (A6). |
| **Total** | | | **90.0** | |

### 2.3 The homework journey (87.8; R12 87.4)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For, seen: the folded young moment at 844 and 812, Pip 88 beside the medallion, three lines, "Read all / Đọc hết" whole inside the box (`c8stu-grade-long-375x844.png` card y 69-774, box y 382-602, Read all y 545-583; `-375x812` card y 53-758); the early band with "1 more homework was marked" whole at 844 (`-early-375x844` card y 37-806); dark moments hold (`c9stu-grade-long-dark-375x844`, `-teen-dark-390x844`); the no-recorder box's crossed-out mark and words (`c7stu-no-recorder-390x844.png` y 307-508). Against, seen: the young camera box's mark hangs off its top edge and its words run to its bottom edge (A1); "Try the camera / again" and "Try / again." leave words alone (A5). |
| Information hierarchy and usability | 15 | 4 | 12 | For: after a camera that failed, the primary is the way that works, "Choose a video / Chọn video" (`c7stu-camera-fail-young-375x844.png` y 771-831), and "Try the camera again" is quiet beside "Back to my homework". Against, seen: at 375 x 667 the teacher's words still sit behind an unannounced inner scroll with "Read all" wholly hidden (A2). |
| Animation and interaction (from code) | 15 | 5 | 15 | "Read all" scrolls smoothly only at Full, instantly at Calm and Off (GradeMoment.tsx:129); the chevron is still at Off (:215 and index.css:2201-2211); Pip's size and "See it"'s place change once per showing at most (RewardMoment.tsx:156-159, 217-221). Not seen. |
| Functional completeness | 15 | 5 | 15 | Z2, Z5, Z6 fixed: the header says "Handed in" while the answer box reads back (`c7stu-readback-fail-390x844.png` badge y 109-137; HomeworkDetailDialog.tsx:249); a teacher's file is read and handed over without a pop-up, with "Opening…" and a failure line (FileOpen.tsx:28-73; `c9stu-file-fail-390x844.png` y 535-575); the share switch goes back to the saved value on failure (VideoHomeworkSubmission.tsx:322-327). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged: "Next homework" after a hand-in, "Back to my homework" in every foot. |
| Responsive behaviour | 8 | 3 | 4.8 | Against, seen: the camera box does not grow; at 320 its mark sits on the panel above it and its last line falls past its edge (A1); at 375 x 667 the moment's control is under the foot (A2). For: 200 % text at 375 x 667 and 844, 390 x 844, 195 x 422 and 1280 keep Close alone in view with the words scrolling under a fade. |
| Accessibility | 7 | 5 | 7 | The scrolling words are a named region in the focus ring (RewardMoment.tsx:339-344); a file's failure is `role="alert"`, "Opening…" `aria-busy` plus a polite status (HomeworkDetailDialog.tsx:411, 442-446); Read all `aria-expanded`. |
| Performance | 5 | 4 | 4 | V8 unchanged (VideoHomeworkSubmission.tsx:194, `Date.now()` folder per Try again). |
| Design consistency | 5 | 4 | 4 | The sheet's own PDF button still speaks in English toasts over the sheet, and its failure toast is staff words (A4); "Set 26 Nov" beside "Due Thu 3 Dec" (A6). |
| **Total** | | | **87.8** | |

### 2.4 Lessons, a lesson, class reports (79.0; R12 79.0)

Not touched by C9 for a student login and not reshot. R11's table stands: visual 4, hierarchy 4, animation 4, functional 4, navigation 4, responsive 4, accessibility 4, performance 3 (m14), consistency 4. **79.0.**

### 2.5 The other student pages (83.0; R12 83.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For, seen: the catalogue's request dialog without a lone word, English in ink over the soft Vietnamese (`c7stu-catalog-join-young-375x812.png` y 230-340); the catalogue in dark (`c9stu-catalog-young-dark-375x812`). Against: the Record page shares the camera box, so A1 applies there (code). |
| Information hierarchy and usability | 15 | 4 | 12 | Record's Z5 order in code (VideoRecorder.tsx:759-768); not in the picture. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged; the lead's Motion Off CSS helps every page (spinners still at Off). |
| Functional completeness | 15 | 5 | 15 | The More pages' family branch does not touch a child's login (`asksLeftChildren` is false for `student`, childSelection.ts:385-387); Resources' lookup now waits for the sign-in (StudentResources.tsx:44). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 seen: the bubble over the Record page's red line, "choose a video y[ou]" (`c9stu-record-camera-fail-young-375x812.png` x 385-430, y 668-713). |
| Accessibility | 7 | 4 | 5.6 | Unchanged: the page-level ErrorState's English-only Try again (carried). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Unchanged. |
| **Total** | | | **83.0** | |

## 3. R12 findings: state at R13

| R12 | State | Evidence |
|---|---|---|
| **Z1 (Major)** young/early words behind an inner scroll at 844; Read all cut | **Fixed at 844 and 812 (seen); not shown at 667** (A2) | GradeMoment.tsx:61-62, 85, 194 (three lines), RewardMoment.tsx:256-277, 347-357 (Pip 88 beside the hero), GradeMoment.tsx:120-131 (Read all scrolls). Seen: `c8stu-grade-long-375x844` and `-375x812` (Read all whole, no inner scroll); `-early-375x844`; `c9stu-grade-long-early-open-375x844` (the whole comment, Show less, hairline y 666). Not as claimed: `-375x667`, `-early-375x667`, `-open-375x667`, `c9stu-grade-early-375x812` (A2). |
| Z2 header "Due tomorrow" over "Handed in" | **Fixed (seen, teen)** | HomeworkDetailDialog.tsx:246-250; `c7stu-readback-fail-390x844.png` green "Handed in" badge y 109-137 over the body's "Handed in" y 590-620. The young twin is scrolled past its header. |
| Z3 camera box clips its mark and words | **Not fixed; regressed** (A1) | VideoRecorder.tsx:638-646, 658-663; `c7stu-no-recorder-young-375x812.png` and `-320x640.png`. |
| Z4 no-recorder box looks like the upload button | **Fixed (seen)** | VideoRecorder.tsx:513-514; copy student.ts:598; `c7stu-no-recorder-390x844.png`: crossed-out video, "...then press Choose a video." |
| Z5 failed camera still the primary | **Fixed in the sheet (seen); Record page in code** | VideoRecorder.tsx:498-526, 554-566, 758-768; `c7stu-camera-fail-young-375x844.png` primary "Choose a video / Chọn video" y 771-831, "Try the camera again / Thử lại máy quay" y 705-765; `c7stu-camera-fail-390x844.png` the same; a blocked camera keeps Record (`c7stu-camera-blocked-young-375x812.png` y 739-799). Residue: the young label wraps "again" alone (A5). |
| Z6 a teacher's file that fails says nothing | **Fixed (seen, teen)** | FileOpen.tsx; HomeworkDetailDialog.tsx:403-445; `c9stu-file-fail-390x844.png`: the row, the alert line y 535-575 with Try again. Residue: the sentence ends "Try again." beside a Try again button, "again." alone (A5). Young captures cut. |
| Z7 toasts on the sheet's close button | **Fixed for the student files (code); residue** (A4) | HomeworkSubmission.tsx:619-625, 682-688, 901-909; VideoHomeworkSubmission.tsx:322-327, 453-458. No student-file toast fires with a sheet up. The sheet's PDF button (HomeworkPdfDownload, shared) still toasts on every phone tap. Not seen. |
| Z8 200 %: foot 62 % of the card, "này" alone | **Fixed (seen)** | RewardMoment.tsx:217-221, 362-363, 387; `c8stu-grade-long-200-375x667` / `-375x844`, `c9stu-grade-long-early-200-375x667`, `c8stu-grade-long-teen-200-390x844`, `-teen-195x422`, `-teen-200-1280`: Close alone in the foot, the words under a fade. "Xem bài này" balanced: code (GradeMoment.tsx:152), the button is scrolled out of view in every shot. |
| Nit: the words region unnamed | **Fixed (code)** | RewardMoment.tsx:340-342. |
| Nit: chevron under Motion Off | **Fixed (code)** | GradeMoment.tsx:215; index.css:2201-2211. |
| Nit: `fits` not measured on resize | **Fixed (code)** | GradeMoment.tsx:96-115. |
| Nit: "Set 26 Nov" (date-fns) beside "Due Mon 30 Nov" (dayjs) | **Not fixed** (A6) | `c9stu-sheet-young-375x812.png` y 220-260. |
| Nit: the moment's cap against 85dvh | **Ruled by the lead** | docs/DESIGN_SYSTEM.md:371 (a reward moment may use 100dvh less 32 px). |
| Nit: the family merge's sign-in wait | Named (R11-FAMILY); unchanged | useRememberedChildShown.ts:37-47. |
| V8 (R8) Try again re-uploads into a new folder | **Not fixed** (lead's go) | VideoHomeworkSubmission.tsx:194. |
| S9 (R7) assistant over content at rest | **Not fixed; seen three times** | `c9stu-list-young-375x812.png` (over the card's PDF button, x 385-430, y 668-713: "Pi"); `c9stu-record-camera-fail-young-375x812.png` (over the red line's words); `c9stu-home-young-dark-375x812.png` (beside Listen). |
| N9 (R6) Install under 44 px | **Fixed to 44 px (measured)**; 56 for the young not | `c9stu-list-young-375x812.png` y 14-57; `c9stu-catalog-teen-390x844.png` y 8-51. |
| R12 section 7: dark | **Seen; holds** | the moments, the young home, list, sheet and catalogue in dark: no vanishing line, the Close action in cream on navy, the amber "Due today" pill readable. |
| R12 section 7: level-up moment | **Seen**; A3 | `c9stu-level-up-young/-early-375x812`, `-teen-390x844`, `-young-dark`. Above the bubble in every one. |
| R12 section 7: young list cards, "Graded / Đã chấm", "Due tomorrow / Hạn ngày mai" | **Partly seen** | Sheet headers seen (`c9stu-sheet-young`, `-sheet-graded-young`); of the list cards only "Due today / Hạn hôm nay". |
| R12 section 7: catalogue request dialog, "Allow." | **Seen fixed** | `c7stu-catalog-join-*`; `c7stu-camera-ask-390x844.png` "...use / the camera. Choose Allow." |
| R12 section 7: 375 x 667 at 100 % text | **Seen; A2** | |
| Carried | Not changed | m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak on the device day, shell nav as buttons, pill against underline tabs, the talk share in the child bands (owner), the five bilingual lesson components, the page-level ErrorState retry in English only, the video hand-in's missing early bonus (owner), sharing a child's video with the class on by default (owner). |

## 4. New findings, most severe first

No Blockers.

### Major

**[Major] A1. Z3's fix made the young camera box's words spill out of it: the box still does not grow, and with its clip removed the mark hangs over its top edge (375) and onto the panel above (320).**
- Evidence (measured): `c7stu-no-recorder-young-375x812.png`: the box is still 16:9, y 352-546 (343 x 193; its left edge at x 95 runs y 358-540); the VideoOff mark's strokes start at about y 350, on and above the box's top edge, so its top is light grey on the ivory sheet; the six lines run to "dụng máy ảnh, rồi bấm Chọn video." at y 530-545, its descenders on the box's rounded bottom edge. `c7stu-no-recorder-young-320x640.png`: the box starts at y 293-297 (x 122: y 298); the mark's strokes run y 275-312, so most of it is drawn over the white gap and the bottom edge of the "Words to use" panel (zoomed, scratchpad `r13stu-norec320-top.png`). The content is centred in a fixed frame, so it overflows by the same amount below: computed from the measured mark (top 277) and the box's centre (y 374), the content ends about y 471 against the box's end at about y 455, so the last Vietnamese line's lower half lies on the ivory sheet in near-white text (`text-hec-on-action`) and cannot be read. That part is under the sheet's foot in the capture (computed, not seen).
- Code: VideoRecorder.tsx:642-645, the idle box is `relative aspect-video ... flex` (overflow now visible), its words a centred column in flow (:659). The status's premise, "aspect-video is its least height and it grows to its words", is the CSS automatic minimum of an aspect-ratio box; the pictures show it does not happen here (the box is exactly 16:9 at both widths). Whatever the engine's reason, the box's height is still the ratio's.
- Why it matters: this is the young band's one hand-in step on a device that cannot record (the in-app browsers families open links in, which the recorder itself warns about). The status says the box grows; instead the fix turned R12's missing mark into a mark drawn outside the box, over another panel, and at 320 a cut instruction in the language the parent reads. DESIGN_SYSTEM.md:372: "nothing may be cut". It is a regression introduced by the corrective round, so it is not a Minor any more.
- Fix (VideoRecorder.tsx): in the idle phase give the box an explicit content floor so the ratio is its least height, not its only one: `phase === "idle" ? "flex min-h-min" : "overflow-hidden"` (`min-height: min-content` makes an aspect-ratio box take the larger of the two), or drop `aspect-video` in idle and use `min-h-[11rem]` with the words in flow. Keep `shrink-0` on the mark. Reshoot `c7stu-no-recorder-young` at 320 x 640 and 375 x 812 scrolled so the whole box is in view, and `c9stu-record-camera-fail-young` / a Record no-recorder capture: the mark and every line inside the dark box, the box taller than 16:9 where the words need it.

**[Major] A2. At 375 x 667 (the real viewport of most iPhones in Safari) the grade moment shows none of Z1's rescue: "Read all" is wholly under the foot, there is no fade and no hairline, and "See it" has not moved; the scroll cue is decided after paint and the captures disagree with themselves about it.**
- Evidence (measured): `c8stu-grade-long-375x667.png`: card y 16-650; the comment box from y 329 is cut flat at y 488 (`rgb(247,242,233)` at x 260 from y 331 to 488, then the card's surface); "See it" y 504-555 and Close y 569-626 in the foot; no fade (rows 457-488 of the box are one constant colour) and no hairline (x 98 shows the card's colour from y 300 to the card's edge at 646). "Read all / Đọc hết", whose whole point is to say there is more, is entirely under the foot. `c8stu-grade-long-early-375x667.png`: the same, and "1 more homework was marked" hidden too. `c8stu-grade-long-open-375x667.png`: "Read all" pressed, the box at the top of the words (good), "Show less"'s top peeking under the foot at y 488-492, no fade, no hairline. `c9stu-grade-early-375x812.png` (the early band's short comment): the card fills the layer (y 16-795) and the box is cut at y 633 by the foot, yet Pip is still 168 px (y 40-205) and there is no fade or hairline, so the status's "Pip steps down beside the medallion instead of pushing the comment under the foot" is not seen.
- The captures also contradict one another: the strong hairline is drawn in the early and teen captures that scroll (`c9stu-grade-long-early-open-375x844` y 666, `c9stu-grade-long-early-200-375x667` y 449, the teen at 200 % and 195 x 422, the laptop) but in no young capture that scrolls (`c8stu-grade-long-open-375x844`, `c8stu-grade-long-200-375x667` and `-375x844`, x 112 and x 260 measured), although `-200-375x667` does show the fade and "See it" moved, which in the code are set by the same measurement as the hairline (RewardMoment.tsx:212-221).
- Code: whether the words scroll, the fade, the strong line, Pip's size (`crowded`) and "See it"'s place (`seeInWords`) are all state set by `check()` in a layout effect at mount and then from a ResizeObserver (RewardMoment.tsx:209-230); anything that changes size after mount (the display font's Vietnamese subset arriving, which this capture run shows happening late; the band resolving; Safari's bars) is picked up only by the observer, whose state update is painted a frame later. So the moment can be painted in exactly these pictures' state first and then jump (Pip 168 to 88, the medallion into his row, "See it" from the foot into the words), or stay so if the measurement misses. I cannot tell from here which the captures show; either way the state the status promises for 667 is not in any picture.
- Why it matters: R12 computed that 390 x 844 in Safari leaves about 750 px and 375 x 812 about 650-720 px; an installed app on a 375 x 812 iPhone leaves 734 px (both under the 740 px "short" line). So the 667 capture is the common real case, not an edge case. A Grade 1-3 child, and the parent reading with them, see three lines of the teacher's words, a box cut in the middle, and nothing that says more is there.
- Fix (RewardMoment.tsx, GradeMoment.tsx): make the layout a function of inputs known at the first render, and keep the measurement only for the cue:
  1. "See it" sits at the end of the words whenever the screen is short (`short`, the media query, known at first render) or the root text is 150 % or more (`parseFloat(getComputedStyle(document.documentElement).fontSize) >= 24`), not when a measurement says the words scroll.
  2. In the young and early bands Pip is small beside the medallion whenever the comment folds OR the screen is under about 900 px tall (`(max-height: 900px)`), so the early band's short comment never needs the measured `crowded`.
  3. On a short screen the foot always draws the strong hairline (it is an edge, not a state).
  4. Run `check()` again on `document.fonts.ready` and in one `requestAnimationFrame` after mount, so a late font or band is measured before the child reads.
  - Reshoot after `await document.fonts.ready` plus 500 ms: `c8stu-grade-long` at 375 x 667 (folded: "Read all / Đọc hết" whole above Close, "See it" at the end of the words, the fade over the words' foot), `-early` at 375 x 667 and 375 x 812, `-open` at 375 x 667, `c9stu-grade-early` at 375 x 812, and one young capture that scrolls showing the hairline.

### Minors

**A3. The level-up moment's title is English only in the young and early bands.** `c9stu-level-up-young-375x812.png` y 482-502 and `-early-375x812` y 510-530: "Quiz Warrior" alone under "You reached Level 4 / Con đã lên Cấp 4"; the young home's own ribbon says "Quiz Warrior / Chiến binh đố vui" (`c9stu-home-young-dark-375x812.png` y 205-254). Code: LevelGate.tsx:50, 62 uses `levelTitleFor` and prints `{title}` only; `levelTitleViFor` (levelTitle.ts:39-42) exists for exactly this and is not used. The house rule: Vietnamese beneath English where the page already does it. Fix (LevelGate.tsx): `const titleVi = levelTitleViFor(level, band)` and, when `beneath` (useCopy), `<span lang="vi" className="block text-hec-caption">{titleVi}</span>` under the title.

**A4. The sheet's own PDF button still raises toasts over the sheet's close button, in English, and its failure toast is staff words.** HomeworkPdfDownload.tsx:393: on every phone tap of "Homework sheet (PDF)" (step 2 of every sheet) a success toast, "PDF ready (1 page) - tap Open PDF", English only even for the young, at the top of the screen where the sheet's close button and title are (R12 Z7); :360, the failure: "Failed to generate PDF — check Teacher Profile → PDF Diagnostics for details", shown to a child; :377, :380 two English warnings. The status names these as left (shared with staff screens). Not seen. Why: the sheet is where a child acts; a toast covers its close button for four seconds on the commonest tap, and a failure tells a seven-year-old to visit a teacher's diagnostics page. Fix: an optional `quiet` (or `audience="student"`) prop on HomeworkPdfDownload that raises no toast, lets the button's own "Open PDF" state say "ready" (it already does), and puts a failure under the button in the student copy (`hwd.pdfFail`, Vietnamese beneath by the band's rule, Try again); the student sheet passes it (HomeworkDetailDialog.tsx:449). Staff screens unchanged.

**A5. New lines leave single words alone.** `c9stu-file-fail-390x844.png` y 537-565: "The file could not be opened. Try / again." beside a "Try again" button (the sentence also repeats the button; FileOpen.tsx:86-99 uses `hwd.downloadFail`); `c7stu-camera-fail-young-375x844.png` y 705-765: "Try the camera / again / Thử lại máy quay" in the foot's right column; `c9stu-readback-fail-young-375x844.png` y 568-597: "Bài đã được nộp nhưng chưa hiện ra / được."; `c9stu-list-young-375x812.png` y 205-247: "...có hạn hôm / nay." and the card head "Starters Stars / (Mon/Wed)" (y 457-497), the R11 Y5 case in a new place. Fix: a sentence without "Try again" for the line beside the button (new `hwd.openFail`: "The file could not be opened." / "Không mở được tệp."); `text-balance` on the foot's secondary label (VideoRecorder.tsx:564) or the shorter "Try the camera" / "Thử lại máy quay"; `text-pretty` on the read-back note and the list's intro line; `text-balance` on the card head's class name (HomeworkCard).

**A6. Two date forms for one thing.** The sheet header: "Set 26 Nov" (date-fns, no weekday) beside "Due Thu 3 Dec" (`c9stu-sheet-young-375x812.png` y 220-260; R12 nit, unchanged); the Vietnamese due line: "Hạn nộp T2 30/11" on the young home (`c9stu-home-young-dark-375x812.png` y 492-526) against "Hạn nộp 2/12" on the list card and "Hạn nộp 3/12" in the sheet. A child moving from the home to the sheet reads the same deadline two ways. Fix: one helper for the due line (the sheet's `dateLine` / `DateWords`) on the home too, and the "Set" line through the same dayjs formatter ("Set Thu 26 Nov").

**A7 (nit-level).** The student kit's `BUTTON` recipe still compresses on press at the app's Motion Off (`motion-safe:active:scale-[0.98]`, nova/ivory.ts:35): Close, See it and Read all in the moment. The lead fixed `ui/button.tsx` only (a374c20b). Add `[[data-hec-motion=off]_&]:active:scale-100` there, as `pressClass` already has (Pressable.tsx:29).

Code nits, not scored:
- The display font's Vietnamese subset is fetched only when a Vietnamese letter is first drawn (index.css:2036-2045); until then the fallback face (Georgia, "Newsreader Fallback", which has no `unicode-range`) draws stacked marks apart, as the light list capture shows ("Să ́p tới"). Every young page has a serif Vietnamese caption, so `<link rel="preload" as="font" type="font/woff2" href="/fonts/newsreader/newsreader-vietnamese-wght-normal.woff2" crossorigin>` in index.html is cheap. The capture run should also wait for `document.fonts.ready`.
- FileOpen says "Opening… / Đang mở…" but hands the file over as a download (FileOpen.tsx:28-39): on a phone the child sees a download prompt, not the worksheet. "Getting the file… / Đang tải tệp…" says what happens.
- At 200 % text the young and early words region at 667 holds Pip (88 px) above a 192 px medallion and little else (`c8stu-grade-long-200-375x667.png` y 85-447); Pip could step out at 150 % text and above.
- "Try again / Thử lại" in the young read-back note: the Vietnamese sits about 10 px right of the English (`c9stu-readback-fail-young-375x844.png` y 615-655).

Carried, not re-argued: V8, S9 at rest (seen three times), Install 44 px against the young 56, m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak read, shell nav as buttons, pill against underline tabs, the talk share in the child bands, the five bilingual lesson components, the page-level ErrorState retry in English only. For the owner, not scored: video sharing with the class on by default; no early bonus for a video hand-in.

## 5. Claims in C9-STU.md checked against the code and the pictures

| Claim | Holds? | Evidence |
|---|---|---|
| "Presentation and flow only ... The one read whose call changed is a teacher's attached file" | Yes | Diff of `119b8194`: the teacher's file moves from `files.signedUrl` + `window.open` to `files.download` (FileOpen.tsx:28); the child's own file keeps `files.download`. One behaviour beyond presentation, named: the share switch returns to the saved value on failure (VideoHomeworkSubmission.tsx:326). |
| Z1: folded at three lines, Pip 88 beside the medallion, the young folded card fits 375 x 812-844 with Read all whole above the foot | **Yes (seen)** | `c8stu-grade-long-375x844`, `-375x812`, `-early-375x844`. |
| Z1: at 375 x 667 "the words scroll; there 'See it' moves into the words (Z8), Close is alone in the foot, and Read all ends about 20 px above it" | **No (not seen)** | `c8stu-grade-long-375x667`, `-early-375x667`: See it in the foot, Read all under it, no fade, no hairline (A2). |
| Z1: Pip stays 88 once the words were seen to scroll; the early band's short comment steps down beside the medallion | **Not seen** | `c9stu-grade-early-375x812`: Pip 168, the box cut by the foot (A2). |
| Z1: Read all scrolls the comment's box to the top of the words; Show less to the top | Yes (seen at 667 open; at 844 the words reach their end first) | `c8stu-grade-long-open-375x667` box at y 25; `-open-375x844`. |
| Z1: a fade while more lies below; the foot's hairline is the strong line | **Partly** | Fade seen at 200 % in every band; hairline seen in early and teen captures only, in no young capture that scrolls (A2). |
| Z8: See it into the words and Close alone at 200 % text or a short screen | **At 200 % yes (seen); on a short screen at 100 % no** | A2. |
| Z2: header "Handed in" while the answer box waits | Yes (seen, teen; young capture scrolled past) | `c7stu-readback-fail-390x844`. |
| Z3: the idle box "grows to its words; its mark is never squeezed out and no line is cut (320 px)" | **No** | A1: the box is still 16:9 and its words spill out. |
| Z4: VideoOff and "...then press Choose a video." | Yes (seen) | `c7stu-no-recorder-390x844`. |
| Z5: Choose a video primary after a failed camera, in the sheet's foot and on the Record page; blocked keeps Record | Sheet yes (seen); Record page code only | `c7stu-camera-fail-*`, `c7stu-camera-blocked-*`; the Record capture's buttons are off screen. |
| Z6: "Opening…", busy, a polite status, a failure line with Try again, no `window.open` | Yes (code; failure line seen, teen) | FileOpen.tsx; HomeworkDetailDialog.tsx:403-445; `c9stu-file-fail-390x844`. Young captures and the opening state are cut by the foot. |
| Z7: no toast from the sheet's files or the video hand-in while a sheet is up; the bonus line in the form | Yes (code) | Residue A4 (HomeworkPdfDownload, named by the status as left). |
| URL table: each id shows the state in its "Shows" column | **No for six** | Section "What the r13 pictures show": readback-fail-young, file-fail-young, file-opening-young, own-file-fail (both), record-camera-fail-young. |
| Suites "student-band-portals 136/136" and the others | Not run here | |
| "No lead-only file" | Yes | None of AGENTS.md's shared files in the diff; `screens/index.ts` unchanged. |

## 6. What is genuinely good and must not be lost

- On the tall phones the grade moment is now right: three lines, "Read all / Đọc hết" whole, Pip small beside the grade so the grade and the teacher's words share the first view, no inner scroll, Close and See it in a foot that never moves. The teen moment remains a model.
- At 200 % text, at 200 % zoom and on a laptop the moment keeps Close alone and in view and lets the words scroll under a fade: Z8 is solved properly, not with a smaller font.
- A camera that failed now leads with the way that works, and a blocked camera still asks the child to allow it: two different truths, two different primaries.
- A teacher's file that fails says so where it was pressed, with Try again, in both languages for the young, and no longer depends on a pop-up iPhone Safari blocks.
- The header no longer contradicts the body after a hand-in whose read-back failed.
- Dark mode holds everywhere it was shot: the moments, the young home, list, sheet and catalogue.
- From earlier rounds, still holding: one primary at the thumb in every sheet, "Next homework" after a hand-in, failures said in place, the young scale wherever a young child acts, no toast in the hand-in flow itself.

## 7. What I could not judge

- Whether a real phone shows A2's pictures or a corrected moment a frame later: the captures are the only evidence, and the run did not wait for fonts.
- Z2's young header, Z6's young line and "Opening…", Z7's own-file line, Z5 on the Record page, four of the five young list cards: their captures do not show them.
- A1's last line at 320 (computed: the capture's foot covers it).
- The early band's long comment at 375 x 812 (not shot).
- Any motion as seen; the suites (not run); a signed-in run against the deployed backend.

## 8. What would raise each score to its bar

- **Homework journey (87.8 to 95):** A2 with the reshoots (hierarchy to 5: 90.8); A1 (responsive to 5 together with A2: 94.0); A4 and A6 (consistency to 5: 95.0); A1, A5 and A2's cut control (visual to 5: 99.0); V8 (performance to 5: 100). Shots needed: the A2 list above after `document.fonts.ready`; `c7stu-no-recorder-young` at 320 and 375 with the whole box in view; `c9stu-readback-fail-young` at the header; the file and own-file failures scrolled to the file.
- **Teen and junior home (93.4 to 95):** S9 at rest (responsive to 5: 95.0); the teen ring remembered per day; A7.
- **Young and early home (90.0 to 95):** A3 and A6 (consistency to 5: 91.0); S9 at rest (visual and responsive to 5: 96.6); Install at 56 px in the young band (accessibility to 5).
- **Lessons (79.0 to 90):** m14, the owner's ruling on the talk share, the five bilingual lesson components; a young-scale shot of a lesson's dialog.
- **The rest (83.0 to 90):** S9 (responsive), the ErrorState's bilingual Try again (accessibility, consistency), A1 on the Record page, Record's Z5 buttons in a picture (hierarchy); 390 shots of the journal, resources, analytics and the catalogue's pending and loading states.
