# R8-STUDENT: independent review of the student portal after corrective round C4 STU

Reviewer: independent (built none of it, wrote none of R1-R7). Code read at HEAD `7fa2d612` (main, deployed at abdbffd0; code commit `b1a6ee8e`) in `E:\hec-work\aurelia-cont`. Diff read: the C4 student merge `527a760e` (`git diff 527a760e^1 527a760e`, 21 files, 25 commits on `aurelia/c4-stu`), and the lead's shell commits `4d6966a4` (breadcrumbs, themed Install) and `356659b1` (shell rows held to the page column; Install's minimum height dropped in the header). The video mutation was compared line by line with the pre-C4 file: every upload, upsert, rpc and function call is unchanged; only the tidy-up is now wrapped in try/catch. Status file `docs/project-aurelia/status/C4-STU.md` checked claim by claim against the code and the pictures, not trusted. Screenshots: the 14 in `aurelia-cont-shots/r8/student/` (list `r8-shots.txt`), against `r7/student/` and `r6/student/`. All viewport-only, made-up data, reduced motion forced; a 390 shot is a phone frame. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database; git read-only.

The r8 set reshoots only what C4 built or touched. Lessons, reports, gallery, SRS, Defend, the young and early homes, the early homework list and every dark-mode view were not reshot: those are judged as in R7 unless the code changed.

## 1. Verdict

| Interface | R7 | R8 | Bar | Result |
|---|---|---|---|---|
| (1) Student home, teen and junior | 87.0 | **88.0** | 95 | NEEDS REFINEMENT |
| (2) Student home, young and early | 88.0 | **91.0** | 95 | NEEDS REFINEMENT |
| (3) The homework journey (list, sheet, hand-in written and video, saved result, failure, retry) | 82.0 | **88.0** | 95 | NEEDS REFINEMENT |
| (4) Lessons, a lesson, class reports | 79.0 | **79.0** | 90 | NEEDS REFINEMENT |
| (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, not-in-a-class | 79.0 | **83.0** | 90 | NEEDS REFINEMENT |

- (1) Student home, teen and junior: 88.0/100 - NEEDS REFINEMENT
- (2) Student home, young and early: 91.0/100 - NEEDS REFINEMENT
- (3) The homework journey: 88.0/100 - NEEDS REFINEMENT
- (4) Lessons, a lesson, class reports: 79.0/100 - NEEDS REFINEMENT
- (5) The other student pages: 83.0/100 - NEEDS REFINEMENT

Nothing passes; every interface moved up or held, and no category is under 4 any more except lessons' performance (3, untouched since R6).

What moved: C4 did R7's Major. Video homework now hands in through the same journey as written work, and it holds in the pictures: the band's recorder (plain for a teen, c4stu-video-teen-390.png; the easy one only for young, c4stu-video-young-fail-390.png), a calm failure in the school's words with Try again on the same recording, the hand-in moment instead of an emoji toast, a saved result with its Hanoi time and "Next homework" at the foot (c4stu-video-teen-send-390.png, -saved-390.png). The early bonus is a quiet line in the saved result, not a toast over the foot (hw-soon-send-390.png). The desktop dialog R7 could not see is there, with a one-row foot (hw-dialog-1280.png). The shell and the page now share one left edge and the greeting draws no second school mark (stu-home-teen-1280.png, -1440.png). The videos print "Sun 29 Nov".

What holds the portal down now: in the video sheet the foot keeps only the way back while the child fills the answer, so the one action is off screen at 390 and at 1280 (new Major V1); the failure states say things twice (two sends, a toast on top of a panel, V2 and V4); the Vietnamese still follows three rules inside one sheet (V5, S3 only half done); the phone sheet's floating close button sits over the young recorder's current step (V3); and the shell items the package does not own (the assistant button over content, S9; Install at 36 px; the menu's first item 12 px off the edge, V9).

## 2. Scoring

### 2.1 Student home, teen and junior (88.0; R7 87.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R7's three visual complaints are fixed and seen: one left edge for logo, eyebrow and title (stu-home-teen-1280.png x 64, -1440.png x 144); one school mark in the first 100 px (the eyebrow logo is gone, HomeGreeting.tsx); Install is a paper control with a hairline, no longer the grey slab (1280 x 1016-1120, y 15-52). Against: the menu's first item still starts 12 px inside that edge, its text and brass underline at x 76 / 156 (V9); Install is 37 px tall in a row of 44 px targets. Junior (Pip beside the greeting) not reshot. |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged and right: date, greeting, one sentence, the next thing with one ink verb, then Also open with a neutral "Due tomorrow" (stu-home-teen-1280.png y 160-760). An overdue hero ("Due Sun 29 Nov" on 1 Dec) stays neutral, never "late". |
| Animation and interaction (from code) | 15 | 4 | 12 | Welcome now brings in the lines alone. The teen LivingRing still remembers per page load (carried). |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | The shell title now says "My classes" / "Reports" like the pill (breadcrumbs.ts:87). The desktop menu items are still `<button>`s, not links (StudentNavBar.tsx:327-403; carried). |
| Responsive behaviour | 8 | 4 | 6.4 | 1280 and 1440 clean. 768 not reshot, and S9 is unchanged in code (Layout.tsx:268): the assistant button still floats over content at the right edge, now seen covering words at 390 on Record (c4stu-record-390.png x 392-438, y 720-765). |
| Accessibility | 7 | 4 | 5.6 | Install is under 44 px in the header: `356659b1` moved its `minHeight` to the sidebar form only (PWAInstallButton.tsx:94-100). |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Toasts are on the Aurelia surface (ui/sonner.tsx:24-29: raised paper, hairline, `rounded-hec-lg`, `shadow-hec-3`, ink words, no glass or extra slide, still when motion is Off, 44 px action buttons); the desktop title and the pill name one screen once. Toasts appear in no r8 shot. |
| **Total** | | | **88.0** | |

### 2.2 Student home, young and early (91.0; R7 88.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Not reshot. In code the greeting's mark is gone for every band, so Pip and the shell logo are the only marks. The assistant button still rests on the young hero card at 390 (R7 x 392-438, y 700-745; the shell is unchanged, Layout.tsx:268-273). |
| Information hierarchy and usability | 15 | 5 | 15 | One card, one verb, Listen; bilingual. |
| Animation and interaction (from code) | 15 | 5 | 15 | N11 fixed: Pip's cheer is two hops of 0.45 s (`CHEER_HOPS`, `CHEER_HOP_S`, PipImage.tsx:58-59, 77-80), ending at 0.9 s, inside the 1.2 s young and early card (HandInMoment.tsx `SHOW_MS`); the grade moment on Home inherits it. InkRing once a day, StarJar once, Pip's loop only with a loop slot. Not seen. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged (doors; Me and More; shell nav as buttons). |
| Responsive behaviour | 8 | 4 | 6.4 | Still no 375 shot of either band; the button over the young hero card. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged; the sonner surface (2.1). |
| **Total** | | | **91.0** | |

### 2.3 The homework journey (88.0; R7 82.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The video hand-in is on the house's surfaces now: "Your teacher is looking for" on sunken paper with a star, no emoji (c4stu-video-teen-390.png y 552-680), the leaf "Handed in Tue 1 Dec, 09:32" box (-send-390.png y 552-684). S7 and S10 fixed and seen: the header line is the date ("Due Wed 2 Dec", hw-soon-send-390.png y 168) and the way back starts on the content edge (x 81 = x 81, every 390 shot). The 1280 dialog: one row, way back left, "Write my answer" right (hw-dialog-1280.png y 795-838). Against: once the phone sheet scrolls, the floating close button covers the young recorder's current step, "3. Send / Gửi" (c4stu-video-young-fail-390.png x 400-442, y 76-118; V3); the failure state stacks an ink "Send this one" right above a red panel with its own "Try again" (same shot y 394-666; V2). |
| Information hierarchy and usability | 15 | 4 | 12 | S2 fixed and seen: no toast at the foot at the hand-in; "Handed in early: 5 bonus points." is one quiet line in the saved result (hw-soon-send-390.png y 655-672). Against: while a video homework is being answered, the foot holds only "Back to my homework" (c4stu-video-teen-390.png y 790-830; c4stu-video-1280.png y 782-852): the camera and "Choose a video" are below the cue card, out of view at both widths, and the teacher's criteria come before the task itself (V1, Major); a failure says it with a panel AND a toast that lands on the foot (V4). |
| Animation and interaction (from code) | 15 | 5 | 15 | A video hand-in now plays HandInMoment inside the sheet, only after the server answered (VideoHomeworkSubmission.tsx:244-256, 330-340), with the teen's Seal region hidden as in C3; Pip ends inside the card; with motion Off the sheet and dialog open painted finished (`!animate-none`, HomeworkDetailDialog.tsx:91-92), which is also why the 1280 dialog now shows; the failure panel scrolls smoothly only at full motion (VideoHomeworkSubmission.tsx:318-321); toasts have no transition when motion is Off. No moment was captured. |
| Functional completeness | 15 | 5 | 15 | R7 S1 done: one flow for both kinds. Sending, failed with Try again on the SAME take and never an older one (VideoHomeworkSubmission.tsx:280-297, VideoRecorder.tsx `onTakeChange`), the moment, waiting with its own read-back failure, the saved result with its Hanoi time (shared `handedWhen.ts`), Record again, graded; a failed first read is an ErrorState; a video hand-in no longer closes the sheet. Seen: form, saved, just sent, young failed. Sending, returned and approved exist in code and preview only. |
| Navigation and discoverability | 10 | 5 | 10 | "Next homework" after a video hand-in as after a written one (c4stu-video-teen-send-390.png y 788-832). |
| Responsive behaviour | 8 | 4 | 6.4 | The desktop dialog is now seen right. Still unseen after two rounds: the young and early WRITTEN foot at 375/390 (status file URL 16, not in r8), the young and early video form before sending, any 375 video shot. The close button over scrolled content (V3). |
| Accessibility | 7 | 4 | 5.6 | The video path no longer speaks from outside the modal; the "Handed in" line takes focus after a hand-in (VideoHomeworkSubmission.tsx:323-328, 367-372). Against: every failure is announced twice, by a `role="alert"` panel and a sonner toast (V4); "Try again" has no Vietnamese for the young child whose every other control in the shot has it (V5). |
| Performance | 5 | 4 | 4 | Unchanged: the answer box still waits for the video AND quiz lookups before drawing anything (HomeworkSubmission.tsx:141). A video Try again uploads the whole take again into a new folder (V8). |
| Design consistency | 5 | 4 | 4 | Toasts follow `viBeneath` and sit on the Aurelia surface. Against: the written answer box's own panels still print Vietnamese for every band, beside toasts that now do not and a video panel that uses `Bi` (V5; seen: hw-soon-uploadfail-390.png against hw-soon-send-390.png, same default band); the recorder's new Vietnamese is hard-coded, in a third way of addressing the child (V6). |
| **Total** | | | **88.0** | |

### 2.4 Lessons, a lesson, class reports (79.0; R7 79.0)

Not touched by C4 and not reshot. R7's table stands: visual 4, hierarchy 4, animation 4, functional 4, navigation 4, responsive 4, accessibility 4, performance 3 (m14: sequential reads and a signed URL per item on every refetch, StudentLessonDetail.tsx, "not attempted" in the status file), consistency 4. The sonner surface helps consistency but the five bilingual components are still deferred. **79.0.**

### 2.5 The other student pages (83.0; R7 79.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Videos' dates fixed and seen ("Sun 29 Nov", stu-videos-390.png y 371-444). The catalogue's request note is a full danger panel, 206 px with the icon alone on its first row and a full-width "Try again", above the classes the child came to choose (c4stu-catalog-failed-390.png y 306-512; V10). The catalogue's serif still looks like a fallback face (could not judge, section 7). |
| Information hierarchy and usability | 15 | 4 | 12 | S4 fixed in code (StudentScheduleCalendar.tsx:371-420) but not demonstrable in r8: the shot was taken on 1 Dec, when the fixture has no December lesson and the look-ahead does not run, so "No more classes this month." over an empty December is true and proves nothing (c4stu-schedule-later-390.png y 290-330; fixture c4stu.ts:208-215). Record opens straight on the recorder, but its action is below the fold and the assistant button sits on its line (c4stu-record-390.png). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | S6 fixed: the requests read throws, every "Request to join" waits until it has answered once, a failed first read is said with Retry, a failed background refetch keeps its answer (ClassCatalog.tsx:108-136, 201-213, 291). Record and video homework no longer print server words (VideoHomeworkSubmission.tsx:257-263; the failure shot shows only the school's words). The schedule's look-ahead handles loading, empty and failed. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | The assistant button covers "s as" of the recorder's line on Record at 390 (S9 class, shell). Catalogue, schedule and videos otherwise clean at 390. |
| Accessibility | 7 | 4 | 5.6 | The catalogue's note is a `role="alert"` ErrorState; disabled request buttons carry `disabled` and opacity. |
| Performance | 5 | 4 | 4 | One extra small read, only after the month's last lesson, keyed by the enrolments it filters by. |
| Design consistency | 5 | 4 | 4 | Fixed: the desktop title, the videos' dates, Record's emoji toast. Left: the Record page is bilingual "always" (StudentRecord.tsx:100-101) while the recorder on it follows the band, so a teen reads "Quay video của con" over an English-only answer (c4stu-record-390.png y 80-190 against y 285-600; V5); two failure looks in one portal (the ErrorState primitive here, hand-made panels in the sheet; V10); pill tabs beside underline tabs (carried). |
| **Total** | | | **83.0** | |

## 3. R7 findings: state at R8

| R7 | State | Evidence |
|---|---|---|
| **S1 (Major)** video homework through the old flow | **Fixed (seen in four states, the rest in code)**, with new defects in the new flow (V1-V6, V8) | c4stu-video-teen-390.png (plain recorder for a teen, star not emoji, way back on the edge); -teen-send-390.png (no toast, "Handed in" with time, "Next homework"); -teen-saved-390.png (saved result on open); -young-fail-390.png (easy recorder, "Your video was not sent." with Vietnamese, Try again, no server words); c4stu-record-390.png (Record gives a teen the plain recorder). Code: `kid` dropped from both callers, the component's own rule `kidProp \|\| early \|\| young` (VideoHomeworkSubmission.tsx:118-119); no `toast.success`/`showSeal` of its own; `console.error` for the server (261). Not seen: sending, the moment, returned, approved, Record's saved result. |
| S2 early bonus toast over the foot | **Fixed (seen)** | hw-soon-send-390.png y 655-672, no toast; HomeworkSubmission.tsx:423-424, 568-588 (toast only when the result will not be seen, after the moment). "on time" on the due day uses the same device clock as the rule (397). |
| S3 toasts give Vietnamese to every band | **Partly** | Toasts: `sayLine` everywhere (HomeworkSubmission.tsx:259-260, 315, 318, 465, 494, 514). The panels beside them were not touched: 697, 701, 807, 845, 865, 870 print `vi(...)` unconditionally (V5). |
| S4 "No more classes this month" two days before the next | **Fixed in code, not seen** | StudentScheduleCalendar.tsx:371-420 (one read, next month's 1st to today + 14, keyed by enrolments; skeleton, "No class is planned in the next two weeks.", failure keeps the month's sentence). The r8 shot cannot show it (taken on 1 Dec). |
| S5 shell and page on two left edges | **Fixed (seen)**, one residue | stu-home-teen-1280.png and -1440.png: logo, eyebrow and title on x 64 / 144 (Layout.tsx:222-227). The menu's first item text is 12 px in (V9). |
| S6 catalogue swallows the requests read | **Fixed (seen: the note; the disabled buttons are below the fold)** | c4stu-catalog-failed-390.png y 306-512; ClassCatalog.tsx:108-136, 291; "Sending…" through `Bi` (cat.sending). Weight of the note: V10. |
| S7 "Due tomorrow" twice | **Fixed (seen)** | hw-soon-send-390.png y 168 "Due Wed 2 Dec"; hw-dialog-1280.png y 880 the Spelling list card "Due Wed 2 Dec"; homeworkLook.ts:73-76. |
| S8 school mark twice | **Fixed (seen at teen)** | stu-home-teen-1280.png y 160: the date eyebrow alone; HomeGreeting.tsx no `MARK`. Junior and young not reshot. |
| S9 assistant button over a row at 768 | **Not fixed** (shell, lead) | Layout.tsx:268 unchanged; new evidence at 390: c4stu-record-390.png x 392-438, y 720-765 hides "s as" of "as many times as you like". |
| S10 way back 12 px inside the edge | **Fixed (seen)** | Every r8 390 sheet: "Back to my homework" at x 81 with the content (R7: x 93). HomeworkDetailDialog.tsx:100-104. |
| N4 (R6) server words in the video flow | **Fixed (code; the failure shot holds no server words)** | VideoHomeworkSubmission.tsx:155 keeps "Upload failed: ..." only for `console.error` (261). |
| N6 shell title "Schedule" / "Exam reports" | **Fixed (code; no desktop shot of the schedule)** | breadcrumbs.ts:85-87 (`4d6966a4`). |
| N9 install control is the browser's | **Partly** | Themed and seen (stu-home-teen-1280.png x 1016-1120; every 390 shot x 240-342). 36-37 px tall in the header: `356659b1` dropped the 44 px minimum there (PWAInstallButton.tsx:94-100). Dark not reshot. |
| N11 Pip outlasts the moment | **Fixed (code)** | PipImage.tsx:58-59, 77-80. |
| Sonner surface | **Fixed (code; no toast in any r8 shot)** | ui/sonner.tsx:6-29. |
| Videos' "Nov 28" | **Fixed (seen)** | stu-videos-390.png y 371-444 "Sun 29 Nov / Sun 22 Nov / Wed 11 Nov"; ClassVideoWall on the school's day. |
| R7 "could not judge": the 1280 dialog | **Now seen** | hw-dialog-1280.png: the dialog over the scrim, one-row foot. |
| R7 "could not judge": young and early foot at 375/390 | **Still not seen** | Status file URL 16 was not shot. Only the young way back is seen (c4stu-video-young-fail-390.png y 792-828, two lines, on the edge). |
| Carried | Not changed | m14 (lesson reads), the answer box waiting on two lookups, the teen ring per load, the 90-day streak on the device day (needs the lead's go), shell nav as buttons, pill tabs against underline tabs, the talk share in the child bands (owner). |

## 4. New findings, most severe first

No Blockers.

### Major

**[Major] V1. While a video homework is being answered, the sheet has no primary action: the foot holds only the way back, the camera is out of view at 390 and at 1280, and the criteria come before the task.**
- Evidence: c4stu-video-teen-390.png: the foot (y 780-845) holds "Back to my homework" alone; the visible content ends inside "Your video is about" (y 700-780); "Open camera" and "Choose a video" sit under the cue card, the vocabulary chips and a 16:9 camera box, roughly one screen further down. c4stu-video-1280.png: the foot (y 782-852) has the way back at the left and nothing at the right; no action is visible in the dialog. Code: HomeworkSubmission.tsx:150-152 maps the video's `form` to `"other"`, which HomeworkDetailDialog.tsx:438-453 turns into a foot with no primary; the video component takes no `sendSlot` (VideoHomeworkSubmission.tsx:99-114) and its buttons live under the camera box (VideoRecorder.tsx:400-432); "Your teacher is looking for" is drawn first and the task (the cue card, "Your video is about") after it (VideoHomeworkSubmission.tsx:483-514; the cue is inside the recorder, VideoRecorder.tsx:328-345).
- Why it matters: the student's question is "what do I do next". For written homework the sheet answers it at the thumb ("Write my answer", then "Send to my teacher", hw-dialog-1280.png y 795-838, and R7's 390 shots). For video homework, the kind the youngest children get with the easy recorder, the same sheet answers it nowhere on the first screen, and a child reads the teacher's marking points before being told what the video is about. Two kinds of homework, two hierarchies, in the flagship journey.
- Fix:
  1. Give `VideoHomeworkSubmission` the sheet's `sendSlot` (HomeworkSubmission passes `props.sendSlot` through) and portal ONE foot primary, in the same `FOOT_PRIMARY` recipe as the written form: in the recorder's idle state "Record my video" / "Quay video" (scrolls the recorder into view and opens the camera when `canRecordHere()`, else opens the file chooser); in review "Send this one" / "Gửi video này" (the recorder's own send button hidden inside a sheet by a new optional prop, "Record again" stays beside the player); while sending, the same button disabled with "Sending…"; after a failure, the same button reads "Try again" (see V2). Keep the recorder's in-place buttons on the Record page, where there is no foot.
  2. Report `form` as `form` (not `other`) once the foot carries that primary.
  3. Draw the cue card (the task) first and "Your teacher is looking for" under it.
  4. Shoot c4stu-video at 375 and 390 for teen, young and early, idle and review, and the 1280 dialog.
  - Files: `src/components/video-homework/VideoHomeworkSubmission.tsx`, `src/components/video-homework/VideoRecorder.tsx` (one optional prop), `src/components/student/HomeworkSubmission.tsx`.

### Minors

**V2. A failed send offers the same send twice, the louder button not the one beside the message.** c4stu-video-young-fail-390.png: the ink "Send this one / Gửi video này" (y 394-438) is enabled right above the red panel whose outline "Try again" (y 622-666) does the same thing with the same take (VideoRecorder.tsx:428 is disabled only while `busy`; VideoHomeworkSubmission.tsx:543-548 calls the same `startSend`). The written form does it too: the panel's "Try again" (hw-soon-uploadfail-390.png y 622-668) and the foot's "Send to my teacher" (y 788-832) both call `send` (HomeworkSubmission.tsx:875-882). A six-year-old sees two answers to one question. Fix: one retry control. Either the primary reads "Try again / Thử lại" while the send has failed and the panel drops its button (fits V1), or the panel keeps "Try again" and the primary is hidden until the take changes. Files: `VideoHomeworkSubmission.tsx`, `VideoRecorder.tsx`, `HomeworkSubmission.tsx`.

**V3. On a phone the sheet's floating close button covers whatever scrolls under it, here the young recorder's current step.** c4stu-video-young-fail-390.png: the X (x 400-442, y 76-118) sits on the third step pill "3. Send / Gửi" (x 326-438), the one marked current with the brass border, so its label reads "3. Sen"; the failure panel's own `scrollIntoView` put the pills there. Cause: the header scrolls with the body but the X is `absolute right-3 top-6 z-20` over the sheet (HomeworkDetailDialog.tsx:478), with a spacer only in the header (274-275). Fix: on a phone, a non-scrolling top bar (`shrink-0`, raised paper, the drag handle centred and the X at its right, about 56 px) above the scroller, so content scrolls beneath the bar instead of under a floating button; the header then drops its spacer. File: `HomeworkDetailDialog.tsx`.

**V4. Every failure in the sheet is said twice: a `role="alert"` panel and a toast that lands on the sheet's foot.** VideoHomeworkSubmission.tsx:262 (`toast.error`) beside the panel at 526-550; HomeworkSubmission.tsx:465 beside the panel at 858-884, and 494 beside the too-big line at 840-847. The Toaster has no position (App.tsx:143, ui/sonner.tsx), so on a phone sonner draws it full width at the bottom, over "Back to my homework" and the primary, for its four seconds; a screen reader hears the panel's alert and the toast's live region. This is R6 N3 / R7 S2's class (a toast on the foot at the moment the child needs it), left for failures. No toast was captured in either r8 failure shot, so this is from code. Fix: inside the sheet (the panel is on screen) send no toast for these three; keep toasts only where no panel says it (the share switch, the download). Files: `VideoHomeworkSubmission.tsx`, `HomeworkSubmission.tsx`.

**V5. The Vietnamese follows three rules in one sheet (S3 half done), "Try again" has none for the young, and the Record page is bilingual for a teen.**
- hw-soon-uploadfail-390.png and hw-soon-send-390.png are the same default band: the saved result has no Vietnamese, but the failure panel prints "Ảnh chưa tải lên được." and its body in Vietnamese. Cause: HomeworkSubmission.tsx:697, 701, 807, 845, 865, 870 print `vi(...)` unconditionally, while the toasts beside them now use `sayLine` and the video's failure panel uses `Bi` (VideoHomeworkSubmission.tsx:536-539).
- Every retry button is `en(...)` only: VideoHomeworkSubmission.tsx:441, 546; HomeworkSubmission.tsx:707, 881. Seen: c4stu-video-young-fail-390.png y 622-666 "Try again" alone, beside "Record again / Quay lại" and "Send this one / Gửi video này".
- StudentRecord.tsx:100-101 `BiText always`: the teen's Record page reads "Quay video của con" and "Cô/thầy sẽ xem video..." (c4stu-record-390.png y 80-190) above a recorder and criteria in English only (y 285-600).
- Fix: `Bi` (or `beneath &&`) for those six spans; `<Bi k="hwd.retry" />` in the four buttons (and `retryLabel` through the same rule); Record's header and list on the band rule like every other student page, unless the owner wants Record bilingual for everyone, in which case the recorder should be too. Files: `HomeworkSubmission.tsx`, `VideoHomeworkSubmission.tsx`, `src/pages/StudentRecord.tsx`.

**V6. The recorder's new Vietnamese is hard-coded and calls the child three different things.** VideoRecorder.tsx:219, 250, 265, 330, 361 write C4's new Vietnamese inline, against the contract's rule 7 ("new student / family strings go in `src/lib/copy/` ... never hard-coded", DESIGN_CONTRACT.md:111); the status file lists them for review but they are not in the copy file the owner reviews. The same recorder says "con" (the new lines), "em" ("Em xong rồi", 420) and "bạn" (325, 396). "{time} left" is English only in the easy layout (377). Fix: `rec.*` keys with `draft: true` in `src/lib/copy/student.ts`, read through `useCopy` with the `kid` rule; one form of address ("con") in all of them. File: `VideoRecorder.tsx`, `src/lib/copy/student.ts`.

**V7. "The photo did not upload." when the child chose a file that is not a photo.** hw-soon-uploadfail-390.png y 380-610: the file is "my-answer.pdf", the panel says "The photo did not upload." and "Your writing and the photo you chose are still here." (student.ts:311-312; `FAIL_WORDS.upload`, HomeworkSubmission.tsx:118), and the save-stage body says "Your photo is uploaded" (314). The drop zone offers "Add a photo or file". Fix: choose the noun from the file, as `IMAGE_FILE` (HomeworkSubmission.tsx:124) already allows: the photo words for an image, "Your file did not upload." / "Tệp của con chưa tải lên được." and "the file you chose" otherwise. Files: `HomeworkSubmission.tsx`, `src/lib/copy/student.ts`.

**V8. A video Try again uploads the whole take again into a new folder; files of the failed attempt stay in Supabase Storage.** VideoHomeworkSubmission.tsx:146-147 makes a new `stamp` folder per send; `retry` (286-288) starts a new send; the tidy-up (228-241) removes only the previously SAVED take's folder. A send that fails after the video reached the bucket (a frame upload, or the row write) leaves up to 100 MB that nothing points to; `homework-videos` is still on Supabase Storage (AGENTS.md, "Other private buckets ... still call supabase.storage directly"), which is capped at the free 1 GB. Pre-existing in the old send; C4's one-tap Try again makes it the habit on a weak connection. Fix (it changes an upload path, so it needs the lead's go): keep the folder with the take (`lastTake` holds `{ take, folder }`) so a Try again reuses it and the existing "already exists = success" rule (155) skips what is already there; or, in `onError`, remove the attempt's folder when no row points at it. File: `VideoHomeworkSubmission.tsx`.

**V9. The shell menu's first item still starts 12 px inside the page edge.** stu-home-teen-1280.png: logo and eyebrow at x 64, "Home" and its brass underline from x 76; -1440.png: x 144 against x 156. The lead's `356659b1` says "logo, menu, title at x 144": the item's box is, its words are not (StudentNavBar.tsx:312 `px-3` inside the container's `px-4`, 323). Fix: `-ml-3` on the row's first item (as S10 did for the way back), keeping its 44 px target; check 1024, 1280, 1440, 1920. Shell, lead.

**V10. The catalogue's "We couldn't check your requests." is the loudest thing on the page.** c4stu-catalog-failed-390.png y 306-512: a full ErrorState (danger tint, icon alone on its first row, a full-width "Try again") above the classes, which loaded fine; the first card's request button is below the fold. R7 asked for a one-line note; the classes are what the child came for. The ErrorState primitive's phone layout (ErrorState.tsx:48-55: icon on its own row) also differs from the sheet's failure panels, which put the icon beside the title. Fix: a compact note above the cards (neutral or warn tone, icon beside one sentence, "Try again" as a text button), keeping `role="alert"`; for the portal, one failure look (either the panels adopt ErrorState or ErrorState gains an inline-icon layout; the primitive is the lead's). File: `ClassCatalog.tsx`.

Carried, not re-argued: S9 (assistant button over content), Install 36-37 px in the header, the assistant button on the young hero card, m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak read, shell nav as buttons, pill against underline tabs, the talk share in the child bands, the five bilingual lesson components.

For the owner, not a presentation finding: a written hand-in before the due day writes the +5 early bonus, a video hand-in never does (the video send has no bonus step, before or after C4). Now that both end on the same saved result, a child who records early sees no "Handed in early" line where a classmate who wrote does.

## 5. Claims in C4-STU.md checked against the code and the pictures

| Claim | Holds? | Evidence |
|---|---|---|
| S1: band recorder, sending, failed with Try again on the same take, moment, waiting, result, graded; no emoji, "!", "cô giáo" or own Seal | Yes | VideoHomeworkSubmission.tsx:99-556; the four shots in section 3. Defects of the new flow: V1-V6, V8. |
| S1: "A toast with the same first line" on failure | In code, not seen | No toast in c4stu-video-young-fail-390.png; and it should not be there (V4). |
| S1: "Every hand-in line has its Vietnamese beneath" (young) | No | "Try again" English only (V5). |
| S1 / N4: no server words | Yes | 155 only reaches `console.error` (261). |
| "Every write and rpc keeps its arguments byte for byte" | Yes | Old and new mutations compared; only the tidy-up is wrapped in try/catch, as stated. |
| S2: bonus in the saved result; "on time" on the due day; toast only when the result is not seen | Yes (seen) | hw-soon-send-390.png; HomeworkSubmission.tsx:423-424, 568-588. |
| S3: "Every toast in the written answer box" follows `viBeneath` | Yes for toasts; the panels beside them do not | V5. |
| S4: one read after the month's last lesson; skeleton, empty and failed lines | Yes (code) | StudentScheduleCalendar.tsx:371-420; the shot cannot show it on 1 Dec. |
| S6: throws; buttons wait until answered once; note with Retry; "Sending…" bilingual | Yes | ClassCatalog.tsx:108-136, 201-213, 291, 337. |
| S7, S8, S10 | Yes (seen) | Section 3. |
| R7's 1280 dialog was a cold frame; `!animate-none` with motion Off | Plausible, and the r8 shot shows the dialog | hw-dialog-1280.png; HomeworkDetailDialog.tsx:91-92. |
| N11: two hops, 0.9 s | Yes (code) | PipImage.tsx:58-59, 77-80. |
| Sonner on the Aurelia surface | Yes (code) | ui/sonner.tsx:24-29. |
| Videos' dates | Yes (seen) | stu-videos-390.png. |
| Lead `356659b1`: "logo, menu, title at x 144" | Logo and title yes; the menu's words start at x 156 | V9. |

## 6. What is genuinely good and must not be lost

- One hand-in journey for both kinds of homework: the moment after the server answers, the saved result with its Hanoi time, "Next homework", the same words; and the teen no longer gets the six-year-olds' recorder.
- A failed video send that keeps the recording and sends that same take again, and refuses to send an older take after a retake; the server's words only in the console.
- The early bonus said once, quietly, inside the result, never over the foot, and "on time" on the due day.
- A catalogue that will not offer "Request to join" again for a class already asked for, and says when it cannot tell.
- The schedule's next class found across the month boundary, with "nothing in two weeks" said only after a read that answered.
- The shell and the page on one left edge; one school mark; toasts on the house's paper.
- From R7, still holding in the pictures: the one-line full-width primary at the thumb, the way back on its own row, Absent in red with its word above the month.

## 7. What I could not judge

- Any motion as seen (the hand-in moment for a video, the Seal, Pip's two hops, the toasts' entrance). Judged from code.
- Any toast, including the restyled sonner surface: none appears in an r8 shot (the failure shots were taken after the toast had gone, or it never rose).
- The video sheet's sending state (`vupload=hang`), returned, approved, the moment, Record's saved result, the young and early video form before sending, and anything at 375: not in the r8 set though the status file gives the URLs.
- The young and early WRITTEN foot at 375/390: asked for by R7, still not shot.
- S4 in a picture: needs a capture in the last 14 days of a month (or a fixture that is not tied to today's date).
- Dark mode of anything C4 built (danger and leaf tints, the themed Install, the toasts).
- The focus ring around "Handed in ..." in c4stu-video-teen-send-390.png and hw-soon-send-390.png (y 562-594): the preview's `drive=send` presses the button from script, which makes Chrome show focus-visible on the programmatic focus; after a real tap it should not show. Not counted.
- c4stu-video-teen-saved-390.png says "To do" in the header and "Handed in" in the body. The fixture's fault: `homework_submissions: []` (c4stu.ts:100) while the video row says sent. In production the header reads `homework_submissions` and the body `video_submissions`; they agree because the send writes both, except if the best-effort `homework_submissions` upsert is refused, whose error the send ignores (VideoHomeworkSubmission.tsx:172-194). Not counted; worth one fixture row.
- Whether the catalogue page's serif ("Welcome back, Anh.", "Choose a class", c4stu-catalog-failed-390.png) is Newsreader not yet loaded at capture: it looks like a fallback face in R7's and R8's shots of that page only, while the schedule's "My classes" from the same PageHeader does not. Worth one check in a browser.
- A signed-in run against the deployed backend.

## 8. What would raise each score to its bar

- **Homework journey (88.0 to 95):** V1 (hierarchy to 5), V2 and V4 (hierarchy, accessibility), V5 and V6 (consistency to 5, accessibility to 5), V3 and shots of the young and early written foot and the video sheet at 375/390 in every band (visual and responsive to 5), the answer box drawing the written form without waiting for the video and quiz lookups (performance). V7, V8.
- **Teen and junior home (88.0 to 95):** V9 and Install at 44 px in the header (visual and accessibility to 5), S9 (responsive), the shell nav as links (navigation), the teen ring remembered per day (animation).
- **Young and early home (91.0 to 95):** the assistant button clear of the young hero at rest (visual, responsive), a 375 shot of both bands, the shell nav as links.
- **Lessons (79.0 to 90):** m14 (parallel reads, signed URLs only for what is on screen), the owner's ruling on the talk share, the five bilingual components.
- **The rest (83.0 to 90):** V10 and the catalogue's font checked (visual), S4 shown in a picture and Record's action in reach (hierarchy), V5 for Record (consistency), S9 (responsive), and 390 shots of the journal, resources, analytics and the catalogue's pending and loading states.
