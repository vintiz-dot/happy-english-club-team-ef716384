# R10-STUDENT: independent review of the student portal after corrective round C6 STU

Reviewer: independent (built none of it, wrote none of R1-R9). Code read at HEAD `208b345d` in `E:\hec-work\aurelia-cont`; the candidate is `ecd01f44` (checkpoint 9). Diff read: the C6 student merge `8d35b418` (`git diff 8d35b418^1 8d35b418`, 17 files, 17 commits on `aurelia/c6-stu`) and the lead's `4c310a7a` (`taskShown={assignment.body ?? null}` in `AssignmentsList.tsx:118`, the band-portals suite registered in `run.mjs:95`). Every other student-facing file in `194632c6..ecd01f44` was listed: `Layout.tsx` changed only for staff (the sidebar's reveal, the phone crumb, `VoiceStatusPill`, the staff `<main>`), the student/family `<main>` is unchanged; `StudentOverviewTab.tsx` is the admin's StudentDetail tab; `UnderlineTabs.tsx` is now a Web Animations FLIP. Status file `docs/project-aurelia/status/C6-STU.md` checked claim by claim against code and pictures, not trusted (section 5). Screenshots: the 12 in `aurelia-cont-shots/r10/student/` against `r9/student/` and `r8/student/`; positions are image pixels (520 x 864 frames; the phone is x 73-448 at 375, x 65-455 at 390), and the ones that matter were measured from the PNG's own pixels with a small decoder in my scratchpad, not by eye. Made-up data, reduced motion forced. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database; git read-only.

**Five of the twelve r10 images do not show the state their names say** (measured, section 7): `camera-ask-390.png` and `camera-blocked-390.png` are byte-identical to `teen-video-390.png` (md5 `84e811d8...`), `camera-blocked-young-375.png` is byte-identical to `young-video-375.png` (md5 `bdf6a244...`), `readback-fail-390.png` shows a read-back that worked, and `graded-thanks-fail-390.png` and `hw-moment-young-375.png` show the GRADE moment (`GradeMoment`), not the graded sheet's refused thank-you nor the hand-in moment. So W3, W4, W6, W8, W9 and W10 are judged from code only, and the young hand-in moment is still unseen. Two of those images are useful anyway: they are the first pictures of the grade moment at the teen and young scales, and one of them shows a new Major (X1).

## 1. Verdict

| Interface | R9 | R10 | Bar | Result |
|---|---|---|---|---|
| (1) Student home, teen and junior | 88.0 | **88.0** | 95 | NEEDS REFINEMENT |
| (2) Student home, young and early | 91.0 | **91.0** | 95 | NEEDS REFINEMENT |
| (3) The homework journey (list, sheet, hand-in written and video, saved result, failure, retry, graded) | 92.6 | **94.0** | 95 | NEEDS REFINEMENT |
| (4) Lessons, a lesson, class reports | 79.0 | **79.0** | 90 | NEEDS REFINEMENT |
| (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, catalogue, not-in-a-class | 83.0 | **83.0** | 90 | NEEDS REFINEMENT |

- (1) Student home, teen and junior: 88.0/100 - NEEDS REFINEMENT
- (2) Student home, young and early: 91.0/100 - NEEDS REFINEMENT
- (3) The homework journey: 94.0/100 - NEEDS REFINEMENT
- (4) Lessons, a lesson, class reports: 79.0/100 - NEEDS REFINEMENT
- (5) The other student pages: 83.0/100 - NEEDS REFINEMENT

Nothing passes. No category is under 4 except lessons' performance (3, untouched since R6).

What moved: R9's Major W1 is fixed and seen. `BandScope` now puts `data-hec-band` / `data-hec-scale` on `<body>` as well (useAgeBand.tsx:197-268), so everything a band's page portals takes the band's scale. Measured: the young sheet's close button is 56 x 56 px (young-video-375.png x 380-435, y 59-114; the teen's stays 44 at x 399-442), the title and the step headings are bold and larger, the body is the young 18 px, the foot's primary is 60 px tall with its Vietnamese (y 771-831), and the young written sheet the same (young-hw-sheet-375.png). The catalogue's request dialog is at the young scale with its Vietnamese (catalog-join-young-375.png). The shell was already inside `BandScope`, so nothing in the tree changed size; I checked that no `teen:` / `junior:` variant in a student component now newly matches inside a portal (there is none). W2 is fixed and seen: in a sheet the video's card no longer repeats the task, it says "Words to use" over the chips (teen-video-390.png y 580-694), and the Record page and the family hub are handled (the latter by the lead's one line). W7 is fixed and seen: line icons in the young step pills (young-video-375.png y 672-700). W3, W4, W5, W6, W8, W9, W10 are done in code (section 3).

What holds the journey under 95: the grade and level moments (`RewardMoment`) are drawn at `z-50` inline, below the assistant bubble, which floats undimmed above their scrim and, at the young scale on a 375 phone, sits on the moment's only primary, "Close / Đóng" (new Major X1, measured). The grade moment still says "Graded 1 Dec" in English only, on a line that begins with its separator (X2). And six of the round's states have never been photographed.

## 2. Scoring

### 2.1 Student home, teen and junior (88.0; R9 88.0)

Not touched by C6 and not reshot; nothing in the home, the nav or the student `<main>` changed. R9's table stands: visual 4 (Install 38 px in a row of 44 px controls), hierarchy 5, animation 4 (the teen ring per page load), functional 5, navigation 4 (menu items are `<button>`s, StudentNavBar.tsx unchanged), responsive 4 (S9), accessibility 4 (Install under 44 px), performance 5, consistency 5. The new `UnderlineTabs` FLIP (UnderlineTabs.tsx:57-80) runs only on a change of `active`, records its start from the strip's own coordinates, skips when motion is Off or the device asks for reduced motion (`useMotionLocked`), and moves at `motionDur.tab`; MOTION_SYSTEM.md section 5 has the tab indicator moving in Calm, so that is right. **88.0.**

### 2.2 Student home, young and early (91.0; R9 91.0)

Not reshot. R9's table stands: visual 4 (the assistant button on the young hero card), hierarchy 5, animation 5, functional 5, navigation 4, responsive 4, accessibility 4, performance 5, consistency 5. Two things seen elsewhere in r10 belong here and keep it where it is: the header's Install is 38 px tall in the young band, where the target is 56 (catalog-join-young-375.png x 208-320, y 17-54; carried N9, shell), and the young level-up moment (`LevelGate.tsx:55` uses the same `RewardMoment`) sits under the assistant bubble exactly as the grade moment does (X1). **91.0.**

### 2.3 The homework journey (94.0; R9 92.6)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For, seen: the young sheet drawn at its scale (young-video-375.png, young-hw-sheet-375.png: X 56 px measured, bold serif title and step headings, 18 px body, the foot's two rows with Vietnamese under each); the task once (teen-video-390.png: "1 What to do" holds the task, the card under "3 Your answer" holds only "Words to use" and the chips); line icons in the pills (young-video-375.png y 672-700). For, code: one "Graded" (HomeworkSubmission.tsx:676-686), the chosen file's chip neutral (:884-885). Against, seen: the assistant bubble drawn undimmed over the grade moment, at the young scale on the right end of its only primary (X1; hw-moment-young-375.png x 384-431 over Close x 113-407); "· Graded 1 Dec" orphaned at the start of a line (X2; graded-thanks-fail-390.png y 371-387). Against, code: the read-back note is a warn box inside the leaf box (X5). |
| Information hierarchy and usability | 15 | 5 | 15 | W2 seen: the task is said once, where the sheet says "What to do"; the card's heading tells the child what the chips are. The one primary at the thumb in every sheet shot (teen-video-390.png y 788-832, young-video-375.png y 771-831, record-no-390.png "Choose a video" as the primary when nothing can record). Small against: in the young bands "Listen to the task" now sits in step 3, apart from the task it reads in step 1 (X4). |
| Animation and interaction (from code) | 15 | 5 | 15 | Nothing new animates. The "Choose Allow" line waits 700 ms so a camera allowed before never shows it (VideoRecorder.tsx:61, 204-205), its timer is cleared on settle and on unmount (:174, 228-230). No emoji left in the steps. The moment's motion is unchanged from R9 (a fade in Calm, none in Off, RewardMoment.tsx:111-117). The portal takes a new band at once while the wrapper fades (useAgeBand.tsx:214-217, documented and reasonable: a modal keeps the switcher out of reach). Not seen. |
| Functional completeness | 15 | 5 | 15 | A refused thank-you keeps its button and says why under it (`role="alert"`, HomeworkSubmission.tsx:705-725); the camera request says what is happening and the primary reads "Opening the camera…" (VideoRecorder.tsx:432-434, 442-443); a blocked camera is told by reader (:221-223); "record it here" only where it can (:383); failure bodies by what exists (:158-177). No write moved: both mutations' `mutationFn`s are untouched in the diff; only `onError` lost its toast. None of these states seen. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged; readback-fail-390.png shows "Next homework" as the saved result's primary (y 788-832). |
| Responsive behaviour | 8 | 5 | 8 | The young sheet at 375 holds with no overflow and the foot in two rows (young-video-375.png y 700-843: "Back to my homework / Về danh sách bài tập" on the left edge x 89, "Choose a video / Chọn video" on the right, the primary full width); the young written foot the same (young-hw-sheet-375.png); the teen at 390 unchanged. X1's collision is phone-height dependent but counted once, under craft. |
| Accessibility | 7 | 5 | 7 | W1 fixed and measured: a young child's close button 56 px, the foot's primary 60 px, Listen `min-h-hec-target` (VideoRecorder.tsx:526). The thank-you line is a status region that is always mounted (:712), its failure `role="alert"`; the camera box's line is `role="status"` (:561); step icons `aria-hidden` beside their words. Not judged: screen-reader order in the moment (X1 leaves a live control above an `aria-modal` layer for touch). |
| Performance | 5 | 4 | 4 | Unchanged: V8 (a video Try again still uploads into a new `${Date.now()}` folder, VideoHomeworkSubmission.tsx:182-183) and the answer box waiting on the video and quiz lookups. The body attributes cost two layout effects per scope and repaint only when the band or scale changes (useAgeBand.tsx:238-251). |
| Design consistency | 5 | 4 | 4 | For: the sheet's graded lines bilingual by band (HomeworkSubmission.tsx:680-686, 693, 723, 734, 805), "Cảm ơn thầy cô", both read-back failures in FailPanel, step words in the copy file. Against, seen: the grade moment, the same graded result told a second way: "Graded 1 Dec" English only beside bilingual lines, "Your teacher wrote: / CÔ/THẦY VIẾT:" (uppercase, spaced) where the sheet says "Your teacher says / Cô/thầy nói" in its own case (X2). |
| **Total** | | | **94.0** | |

### 2.4 Lessons, a lesson, class reports (79.0; R9 79.0)

Not touched by C6 and not reshot. A lesson's dialogs now take the young scale for a young child (the body attributes), not seen. R9's table stands: visual 4, hierarchy 4, animation 4, functional 4, navigation 4, responsive 4, accessibility 4, performance 3 (m14), consistency 4. **79.0.**

### 2.5 The other student pages (83.0; R9 83.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | W10 fixed in code (FailPanel.tsx:47, `-ml-3`), not reshot. The catalogue's request dialog at the young scale (catalog-join-young-375.png): bilingual title, label and buttons, 56 px buttons. Against: its description's English and Vietnamese are one undivided five-line block in one size and colour (y 236-356; X6). Font of the catalogue: could not judge (section 7). |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged; Record not reshot. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Record's "Open camera" now reads "Opening the camera…" while asked (VideoRecorder.tsx:644). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 unchanged (Layout.tsx:308, the launcher after `<main>`). |
| Accessibility | 7 | 4 | 5.6 | The request dialog focuses its OPTIONAL message box on open (catalog-join-young-375.png: brass ring on the textarea, y 455-538; ClassCatalog.tsx:308-327 has no `onOpenAutoFocus`), which on a phone raises the keyboard over "Send request" (X6). The page-level ErrorState's English-only Try again (carried, lead). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Unchanged (pill against underline tabs; ErrorState beside FailPanel). |
| **Total** | | | **83.0** | |

## 3. R9 findings: state at R10

| R9 | State | Evidence |
|---|---|---|
| **W1 (Major)** the young scale never reaches the sheet, the dialog or the hand-in moment | **Fixed (seen for the sheet and the catalogue's dialog; the hand-in moment in code only)** | useAgeBand.tsx:197-268 (`paintPortalContainer`, layout effects, one entry per scope, removed with the last scope or when `banded` is false); index.css:1880-1881 then matches inside the portals. Measured: young-video-375.png X x 380-435 / y 59-114 (56 px; R9's young shot 44 px), the teen's still 44 (teen-video-390.png x 399-442). Title and step headings bold. young-hw-sheet-375.png the same. catalog-join-young-375.png: the dialog's buttons 56 px with Vietnamese. Not seen: HandInMoment's Pip card (C6-STU URL 4 was not shot; hw-moment-young-375.png is GradeMoment, which is inline and had the young scale already). |
| W2 the task printed twice in production | **Fixed (seen)** | teen-video-390.png: "Words to use" + chips under "3 Your answer", no "Your video is about" (R9's had it). VideoHomeworkSubmission.tsx:392-398 (`promptShown` compares the stripped prompt with the stripped body), HomeworkSubmission.tsx:221-223, AssignmentsList.tsx:118 (lead). The Record page passes no `taskShown` and keeps the card (code; c4stu-record not reshot). New in the same place: X4. |
| W3 the thank-you toast over the foot | **Fixed (code only)** | No toast in `thankMutation` (HomeworkSubmission.tsx:368-377); status line :712-719; failure line :720-725; the button stays and reads "Sending…" while pending (:709). graded-thanks-fail-390.png shows the grade moment instead (section 7). |
| W4 "Graded" twice | **Fixed (code only)** | The card keeps the medallion and the date line, no badge (HomeworkSubmission.tsx:678-686). |
| W5 graded result without Vietnamese; "Cảm ơn cô" | **Fixed in the sheet (code)**, residue in the grade moment (seen) | HomeworkSubmission.tsx:680-686 ("Đã chấm 1/12", `d/M`), 693, 716, 734, 805; VideoHomeworkSubmission.tsx:489; student.ts:288 "Cảm ơn thầy cô". Residue: X2 (GradeMoment.tsx:68). |
| W6 a failure that contradicts itself; leaf chip | **Fixed (code only)** | `failWords(stage, photo, writing)` (HomeworkSubmission.tsx:158-177, four new bodies in student.ts:593-596); chip `border-hec-line bg-hec-sunken`, icon ink-soft (:884-885). No upload-failure shot in r10. |
| W7 emoji as step icons; step words hard-coded | **Fixed (seen)** | young-video-375.png y 672-700: eye, video and send line icons in the three pills (R9's had 👀 🎥 📤). kidVideo.ts:17-23 ids only; VideoRecorder.tsx:63-68, 482-506; `vrec.step.*` in student.ts:584-586. |
| W8 grown-up words for teenagers; "record it here" where it cannot | **Fixed (code)**, one residue | VideoRecorder.tsx:221-223 (`kid ? cameraBlocked : cameraBlockedSelf`), :383 (`orRecord` only when `canRecordHere()`). Residue: the camera box itself still promises "practise and record again" with a camera icon where nothing can record (X3; record-no-390.png box at y 707). |
| W9 the camera request says nothing | **Fixed (code only)** | VideoRecorder.tsx:148-157, 204-205, 433, 443, 556-565. camera-ask-390.png is byte-identical to teen-video-390.png: the press never happened in the capture. |
| W10 Try again off the columns; two hand-made read-back failures | **Fixed (code only)**, one side effect | FailPanel.tsx:47 (`-ml-3`); both read-back failures are `FailPanel tone="warn"` (HomeworkSubmission.tsx:780, VideoHomeworkSubmission.tsx:466). Side effect: a warn box inside the leaf box (X5). readback-fail-390.png shows a successful read-back; catalog-failed not reshot. |
| R9 could-not-judge: the draft's `visibilitychange` flush | **Now covered by a case (code)** | student-homework.test.mjs:144-217 stands in a `document` (visible: nothing early; hidden inside 400 ms: written at once; nothing pending: nothing; removal). Not run here. |
| V8 (R8) Try again re-uploads into a new folder | **Not fixed** (lead's go) | VideoHomeworkSubmission.tsx:182-183. |
| S9 (R7) assistant button over content | **Not fixed, and now seen over a modal moment** | Layout.tsx:308; X1. |
| N9 (R6) Install under 44 px | **Not fixed** | 38 px also in the young band, where the target is 56 (catalog-join-young-375.png y 17-54). |
| Carried | Not changed | m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak on the device day, shell nav as buttons, pill against underline tabs, the talk share in the child bands (owner), the five bilingual lesson components, the page-level ErrorState retry in English only, the video hand-in's missing early bonus (owner), sharing a child's video with the class on by default (`useState(true)`, VideoHomeworkSubmission.tsx:158; owner). |

## 4. New findings, most severe first

No Blockers.

### Major

**[Major] X1. The grade and level moments sit under the assistant bubble: at the young scale it lies on the moment's only primary, "Close / Đóng", and stays live above the scrim.**
- Evidence (measured): hw-moment-young-375.png, the young grade moment: the bubble x 384-431, y 698-747 over the ink "Close / Đóng" button x 113-407, y 682-745 and its brass focus ring; it is drawn at full brightness on top of the card (crop in my scratchpad). graded-thanks-fail-390.png, the teen moment: the scrim dims the page to rgb(107,112,120) at (100,700) but the bubble at (400,742) and (430,742) is rgb(253,251,247), undimmed, so it is ABOVE the moment's scrim. In catalog-join-young-375.png, a Radix dialog at `z-[100]`, the same bubble is dimmed (rgb(100,104,115) at (395,720)): only the moments are wrong. Cause: `RewardMoment` is an inline `fixed inset-0 z-50` layer (RewardMoment.tsx:127), the launcher is `fixed right-4 z-50` (AssistantLauncher.tsx:115) and is rendered after `<main>` (Layout.tsx:308), so at equal `z` the later one wins. HandInMoment had the same class of bug and was moved to `z-[110]` in an earlier round (HandInMoment.tsx:11-12, 90); RewardMoment was not. It is used by GradeMoment (via GradeCelebration.tsx:174) and the level-up moment (LevelGate.tsx:55).
- Why it matters: this is the moment a Grade 1-3 child waits for, their teacher's mark, drawn as a modal (`aria-modal="true"`, focus trapped to the card, RewardMoment.tsx:67-86). The young scale that C6 rightly brought everywhere makes the card tall enough on a 375 x 812 phone to reach the bubble's corner, and the one bright thing on a dimmed screen is a sparkle sitting on the button the child has to press. A tap on it opens the assistant's chat over the moment, which the moment's own keyboard trap says cannot be reached. Not caused by C6 (the moment was already inline at the young scale); first seen now.
- Fix: draw the moment above the shell's floating controls, as HandInMoment does: `createPortal` the `RewardMoment` layer to `document.body` at `z-[110]` (body now carries the band attributes, so the young scale still applies), and hide the assistant while any moment is up, the way `hidePagePip()` hides the page's Pip (a `hideAssistant()` in `src/lib/momentGate.ts` that `AssistantLauncher` subscribes to; the launcher is the lead's file, so the portal and z-index alone are enough for this package). Reshoot `hw-moment-young-375` and the teen moment at 390: the bubble dimmed under the scrim or absent, nothing on "Close / Đóng". Files: `src/components/student/RewardMoment.tsx` (and, for the lead, `src/components/chat/AssistantLauncher.tsx`, `src/lib/momentGate.ts`).

### Minors

**X2. The grade moment is the graded result's second voice, and it still says "Graded" the old way.** hw-moment-young-375.png y 400-441: every line of the young card is bilingual except "(Mon/Wed) · Graded 1 Dec"; graded-thanks-fail-390.png y 371-387: the line wraps so that "· Graded 1 Dec" starts with its separator. The teacher's words are headed "Your teacher wrote: / CÔ/THẦY VIẾT:" (uppercase, letter-spaced Vietnamese; GradeMoment.tsx:73) while the sheet heads the same words "Your teacher says / Cô/thầy nói" with the Vietnamese in its own case through `CAPTION_VI` (HomeworkSubmission.tsx:693), the class C6 made "so the two labels never drift". Code: GradeMoment.tsx:66-69 (`en("hwl.gradedOn")`, inline `·` span). Fix: the title and class on one line, the date on its own line below with its Vietnamese for the bands that read it, built like the sheet's (`{ en: format(d, "d MMM"), vi: format(d, "d/M") }`, `vi("hwl.gradedOn", ...)` under `beneath`); the label `<Bi k="hwd.teacherSays" viClassName={CAPTION_VI} />`, so a child reads one name for the teacher's words in both places. File: `src/components/student/GradeMoment.tsx`.

**X3. Where nothing can record, the camera box still says "practise and record again".** record-no-390.png: with `MediaRecorder` taken away the primary is rightly "Choose a video" (y 788-832) and the foot offers nothing else, but the black 16:9 camera box is still drawn under the card (top at y 707), and in the idle phase it always shows a camera icon and `vrec.practise`, "You can practise and record again as many times as you like." (VideoRecorder.tsx:556-565: no `canRecord` check; `boxWords` :433 only knows opening and asking). In the easy layout the pills still say "2. Record" (:482-506). This is R9 W8's class (advice the device cannot follow) left in the box after the too-big line was fixed. Fix: when `!canRecord`, the idle box shows `Upload` and a new `vrec.noRecorder` ("This browser cannot record. Make your video with the camera app, then choose it here.", Vietnamese draft, `role="status"`), and the young pills read Look / Choose / Send (`vrec.step.choose`, draft). Files: `src/components/video-homework/VideoRecorder.tsx`, `src/lib/copy/student.ts`.

**X4. For the young bands, "Listen to the task" now sits two steps away from the task it reads.** W2 took the task's words out of the recorder's card and kept its Listen (VideoRecorder.tsx:524-528, label `vrec.listenTask`), so on the young sheet the task is printed under "1 What to do" (young-video-375.png y 330-420) and the button that reads it aloud is inside "3 Your answer", below "Keep a copy" and the step pills (below the fold at 375). A child who cannot read the step-1 text has to find a button further down to hear it; a written homework has no Listen at all. Fix: in the young and early bands, `HomeworkDetailDialog`'s "What to do" carries the Listen button (`speak(strip(homework.body))`, `min-h-hec-target`, `Bi k="vrec.listenTask"`) for every homework, and the recorder's card drops its Listen when `taskShown` is given. Files: `src/components/student/HomeworkDetailDialog.tsx`, `src/components/video-homework/VideoRecorder.tsx`.

**X5. The read-back note is a box inside a box.** W10 put `FailPanel tone="warn"` (its own border, warn tint and padding, FailPanel.tsx:58-74) inside the leaf "Handed in" box (border, leaf tint, padding): HomeworkSubmission.tsx:775-780, VideoHomeworkSubmission.tsx:462-466. Two semantic tints nest, warn inside leaf, in the one place that must read "it IS handed in". REVIEW_BRIEF lists cards inside cards. Not seen (readback-fail-390.png shows the success). Fix: a `bare` prop on FailPanel for use inside another panel (no border, no tint, no padding: the warn icon, the sentence and the quiet Try again on the same columns), used at those two places. Files: `src/components/student/homework/FailPanel.tsx`, `HomeworkSubmission.tsx`, `VideoHomeworkSubmission.tsx`.

**X6. The catalogue's request dialog focuses the optional message, and its description runs English into Vietnamese.** catalog-join-young-375.png: the brass focus ring is on the textarea (y 455-538) as the dialog opens: Radix focuses the first tabbable element and ClassCatalog.tsx:308-327 gives no `onOpenAutoFocus`. On an Android phone that raises the keyboard over "Send request" for a message the label says can be left empty. And the description is five lines of one size and colour (y 236-356), the Vietnamese indistinguishable from the English, while the label and buttons below put theirs in the small caption (`<Bi k="cat.dialogBody" />` with no `viClassName`, :315). Fix: `onOpenAutoFocus={(e) => { e.preventDefault(); sendRef.current?.focus(); }}` on `DialogContent` (or focus Cancel, the safe action; either keeps the keyboard down); `viClassName="mt-1 text-hec-caption"` on the description. File: `src/components/student/ClassCatalog.tsx`.

**X7. The right-hand foot control centres its Vietnamese.** young-video-375.png: "Choose a video" ends on the content's right edge (x 432) but "Chọn video" is centred under it (x 339-414), while "Back to my homework / Về danh sách bài tập" on the left keeps both lines on the edge. `label()` is `items-center` for every recorder button (VideoRecorder.tsx:419), right for the full-width primary, wrong for the pinned secondary (:471-476). Fix: an `align` argument to `label()` ("end" for the pinned secondary: `items-end text-right`). File: `VideoRecorder.tsx`.

Code nits, not scored: `hwd.thankSent` is now unused (student.ts:316); the preview's video homework now has the generic body "Do the pages in your book and be ready to read aloud." under the title "Say hello to your class (video)" and the words "hello / my name is / I am ... years old" (c4stu.ts): the shot is truthful to production's shape but the made-up task contradicts its title; give it a body that matches.

Carried, not re-argued: V8, S9, Install 38 px (now also in the young band), m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak read, shell nav as buttons, pill against underline tabs, the talk share in the child bands, the five bilingual lesson components, the page-level ErrorState retry in English only. For the owner, not scored: video sharing with the class on by default; no early bonus for a video hand-in.

## 5. Claims in C6-STU.md checked against the code and the pictures

| Claim | Holds? | Evidence |
|---|---|---|
| "No rpc, write, storage path, upload, edge-function call ... changed" | Yes | Diff: no +/- line in either `mutationFn`, the thank-you insert, the uploads or the analysis call; only `onError` (toast removed, `console.error` added). |
| W1: the attributes on `<body>`, layout effects, removed with the last scope or off the child's pages | Yes (code and seen) | useAgeBand.tsx:197-268; young-video-375.png measured 56 px. The shell was already in the scope, so no in-tree change. |
| W1: "the hand-in moment" takes the young scale | Code yes, not seen | HandInMoment portals to body; URL 4 not in r10. |
| W1: suite "17 cases; on the old useAgeBand.tsx 7 fail" | Not run here | `run.mjs:95` registers it. |
| W2: cue card without the task in a sheet; Record page unchanged; prompt = body in the preview | Yes (seen for the sheet) | teen-video-390.png; c4stu.ts. Side effect X4. |
| W3: no toast either way; status line; failure line; button stays | Yes (code) | Not in any picture (graded-thanks-fail-390.png is the grade moment). |
| W4, W6 | Yes (code) | Section 3. |
| W5: "viBeneath ... the graded result" | In the sheet yes; the grade moment no | X2. |
| W7 | Yes (seen) | young-video-375.png pills. |
| W8: grown-up words only in the easy layout; record-it-here only where it can | Yes (code) | Residue X3 in the box itself. |
| W9: "Opening the camera…", then "Choose Allow" after 0.7 s | Yes (code) | camera-ask-390.png is the rest state (md5 identical to teen-video-390.png). |
| W10: Try again on the note's columns; read-back failures in FailPanel | Yes (code) | Side effect X5. |
| "Shared files touched: index.ts, useAgeBand.tsx, homeworkLook.ts. No lead-only file." | Yes | Diff stat of `8d35b418`. |
| For the lead: the family hub's one prop | Done by the lead | AssignmentsList.tsx:118 (4c310a7a); no write path changed. |

## 6. What is genuinely good and must not be lost

- The young scale now reaches every place a young child acts: the sheet, its foot, its dialogs, menus and toasts, with one mechanism and no change to their classes, and it leaves the teen's sheet exactly as it was (44 px X at 390).
- The video sheet says the task once; the card tells the child the chips are "Words to use".
- No toast anywhere in the hand-in flow now: a success or a failure is said once, in place, and announced.
- The recorder's words are chosen by who reads them (a grown-up for Grade 1-3, the browser for everyone else; "record it here" only where it can).
- The camera request is never a dead button: the primary says "Opening the camera…" and the box says what to press only when the browser is really asking.
- From earlier rounds, still holding in the pictures: one primary at the thumb in every sheet, the way back on the content's left edge, "Next homework" after a hand-in (readback-fail-390.png), the young foot in two rows with Vietnamese under each.

## 7. What I could not judge

- **Six states the round built, because their pictures do not show them**: the camera asking (W9) and blocked (W8) at 390 and 375 (byte-identical to the rest shots), the refused thank-you, one "Graded", the bilingual graded lines (W3, W4, W5: the capture shows the grade moment over the list, which `momentGate` puts up first), the read-back failure (W10: the capture's read-back worked), an upload failure with only a file (W6: not shot), the young hand-in moment (W1's HandInMoment: the "hw-moment-young" capture is the grade moment). For the lead: close the grade moment (or mark it seen in the preview's storage) before shooting c5stu-thanks, and press "Record my video" with `&drive=camera` and wait a second.
- Any motion as seen; the moment's entrance, the tab FLIP, the band fade. Judged from code.
- Dark mode of anything (not shot).
- The early band (born 2020) anywhere.
- The profile menu, the lessons' and gallery's dialogs and any toast at the young scale (the builder asked for them to be reshot; not in r10).
- Whether the catalogue's serif is Newsreader (the heading is under the dialog's scrim in the only catalogue shot).
- The new band-portals suite and the draft suite (not run).
- A signed-in run against the deployed backend.

## 8. What would raise each score to its bar

- **Homework journey (94.0 to 95):** X1 (the moment above the bubble) and X2's orphaned separator bring visual to 5: **98.0**. Then X2's Vietnamese and label with X4 for consistency (5: 99.0), V8 and the answer box not waiting on the video and quiz lookups for performance (5: 100). Shots needed to keep the 5s honest: the six states in section 7, the early band at 375 and 390, dark.
- **Teen and junior home (88.0 to 95):** Install at 44 px (visual and accessibility to 5: 93.4), S9 (responsive to 5: 95.0), the shell nav as links, the teen ring remembered per day.
- **Young and early home (91.0 to 95):** the assistant bubble clear of the young hero at rest and under every moment (X1 for the level-up moment; visual to 5: 95.0), Install at 56 px in the young band (accessibility), a 375 shot of both bands, the shell nav as links.
- **Lessons (79.0 to 90):** m14, the owner's ruling on the talk share, the five bilingual lesson components; a young-scale shot of a lesson's dialog.
- **The rest (83.0 to 90):** S9 (responsive), X6 and the ErrorState's bilingual retry (accessibility, consistency), the catalogue's font checked with W10 seen (visual), S4 shown in a picture and Record's action in reach (hierarchy), and 390 shots of the journal, resources, analytics and the catalogue's pending and loading states.
