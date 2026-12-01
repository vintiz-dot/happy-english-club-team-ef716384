# R9-STUDENT: independent review of the student portal after corrective round C5 STU

Reviewer: independent (built none of it, wrote none of R1-R8). Code read at HEAD `16b17292` in `E:\hec-work\aurelia-cont`; the Aurelia candidate is `194632c6` (checkpoint 8). Later commits (`194632c6..16b17292`) touch no student file except a staff-only `VoiceStatusPill` in the shell header, which renders nothing for a child. Diff read: the C5 student merge `ad339bfa` (`git diff ad339bfa^1 ad339bfa`, 12 files, 14 commits on `aurelia/c5-stu`), the lead's `aurelia/c6-lead` merge `08257796` (homework draft flush, `useAgeBand` on Web Animations, the Hanoi month in `PointsBreakdownChart`) and `11a57f75` (`.hec-page-enter` fill `backwards`). Every upload, upsert, rpc and function call in both hand-ins was compared with the pre-C5 file: none changed. Status file `docs/project-aurelia/status/C5-STU.md` checked claim by claim against the code and the pictures, not trusted (section 5). Screenshots: the 13 in `aurelia-cont-shots/r9/student/` (list `r9-shots.txt`) against `r8/student/` and `r7/student/`; positions are image pixels, and a few were measured from the PNG's own pixels (a small decoder in my scratchpad), not by eye. Made-up data, reduced motion forced; a 390 / 375 image is a phone frame. **Motion is judged from code, not seen.** Nothing was run: no tsc, vite, suite, server or database; git read-only.

The r9 set reshoots only what C5 built or touched. Lessons, reports, gallery, SRS, Defend, Record, the schedule, the young and early homes and every dark-mode view were not reshot: those are judged as in R8 unless the code changed.

## 1. Verdict

| Interface | R8 | R9 | Bar | Result |
|---|---|---|---|---|
| (1) Student home, teen and junior | 88.0 | **88.0** | 95 | NEEDS REFINEMENT |
| (2) Student home, young and early | 91.0 | **91.0** | 95 | NEEDS REFINEMENT |
| (3) The homework journey (list, sheet, hand-in written and video, saved result, failure, retry, graded) | 88.0 | **92.6** | 95 | NEEDS REFINEMENT |
| (4) Lessons, a lesson, class reports | 79.0 | **79.0** | 90 | NEEDS REFINEMENT |
| (5) My work, gallery, videos, resources, journal, schedule, analytics, Defend, Record, vocabulary, not-in-a-class | 83.0 | **83.0** | 90 | NEEDS REFINEMENT |

- (1) Student home, teen and junior: 88.0/100 - NEEDS REFINEMENT
- (2) Student home, young and early: 91.0/100 - NEEDS REFINEMENT
- (3) The homework journey: 92.6/100 - NEEDS REFINEMENT
- (4) Lessons, a lesson, class reports: 79.0/100 - NEEDS REFINEMENT
- (5) The other student pages: 83.0/100 - NEEDS REFINEMENT

Nothing passes. No category is under 4 except lessons' performance (3, untouched since R6).

What moved: C5 did R8's Major and it holds in three widths. The video sheet now has one primary at the thumb that follows the recorder ("Record my video", c4stu-video-teen-390.png y 788-832; "Record my video / Quay video", c4stu-video-young-375.png y 777-831; one foot row at 1280, c4stu-video-teen-1280.png y 794-838), the task comes first and the teacher's criteria are folded under it. A failed send has one way to send again, the primary "Try again" (c4stu-video-fail-390.png y 777-831; hw-uploadfail-390.png y 788-832), and the panel above only says what happened. On a phone the close button lives in a bar that does not scroll, so nothing slides under a floating X (c4stu-video-camera-390.png and -fail-390.png: content passes under the bar's hairline at y 107). No failure is said twice. A PDF is a file, not a photo. The recorder's refusals are one line under the camera, not a toast (c4stu-video-bigvideo-390.png y 643-713). The menu's words start on the logo's edge (stu-home-1024.png x 17 / 18, -1440.png x 145 / 146). The catalogue's note is one quiet sentence (catalog-failed-390.png y 306-407). The young written foot R7 and R8 asked for is finally seen (hw-young-foot-390.png).

What holds the portal down now: the young scale (56 px targets, larger type, bold headings) never reaches the homework sheet or the hand-in moment, because both are portalled outside the element that carries `data-hec-scale` (new Major W1, measured: the young child's close button and title are pixel-identical to the teen's). In production a video homework prints its task twice (W2; the fixture hides it). The thank-you toast repeats the in-place line and covers the sheet's only control (W3). The graded result still has no Vietnamese for the bands that read it (W5). And the shell items the package does not own are unchanged: the assistant button over content (S9, now over the catalogue's "Request to join"), Install at 38 px.

## 2. Scoring

### 2.1 Student home, teen and junior (88.0; R8 88.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | V9 fixed and measured: the menu's "Home" starts at x 17 under a title at x 18 (stu-home-1024.png y 86-95 / 188-215) and at x 145 / 146 at 1440. Against, unchanged: Install is 38 px tall in a row of 44 px controls (1024 x 808-911, y 15-52; PWAInstallButton.tsx:91-96 sizes only the wrapper, the browser's `<install>` keeps its natural height). Junior not reshot. |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged and right at 1024 and 1440: date, greeting, one sentence, the next thing with one ink verb, an overdue hero "Due Sun 29 Nov" neutral, Also open with a neutral "Due tomorrow" (HomeSections.tsx:64-70, deliberate since C3). |
| Animation and interaction (from code) | 15 | 4 | 12 | The band fade is now Web Animations, same 240 ms and easing, none when motion is Off (useAgeBand.tsx:193-217). The teen LivingRing still remembers per page load (carried). |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | The desktop menu items are still `<button>`s with `onClick={() => go(item)}`, not links (StudentNavBar.tsx:355-365; carried): no open-in-new-tab, no link semantics. |
| Responsive behaviour | 8 | 4 | 6.4 | 1024 and 1440 clean; the rail reaching 12 px past the edge (`-mx-3`, StudentNavBar.tsx:347) creates no overflow. S9 unchanged (Layout.tsx:276; seen again over a button on the catalogue, 2.5). |
| Accessibility | 7 | 4 | 5.6 | Install under 44 px in the header (carried). |
| Performance | 5 | 5 | 5 | Better: framer-motion left the entry with the band fade (ledger: entry 863 to 627 kB). |
| Design consistency | 5 | 5 | 5 | The toast surface is now seen on the Aurelia paper (c5stu-thanks-390.png y 773-827: raised paper, hairline, radius, shadow, ink words, a check icon). |
| **Total** | | | **88.0** | |

### 2.2 Student home, young and early (91.0; R8 91.0)

Not touched by C5 and not reshot. R8's table stands: visual 4 (the assistant button rests on the young hero card at 390, Layout.tsx:276 unchanged), hierarchy 5, animation 5, functional 5, navigation 4 (shell nav as buttons), responsive 4 (no 375 shot of either band), accessibility 4, performance 5, consistency 5. One thing found here belongs to this band but is scored in 2.3: the young scale does not reach the homework sheet or the hand-in moment a young child opens from this home (W1). **91.0.**

### 2.3 The homework journey (92.6; R8 88.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | For: V3 fixed and seen (the bar: handle centred, X at the right, hairline only once content is under it, c4stu-video-teen-390.png has none at rest, -camera-390.png has it at y 107); the failure panel without its own button (c4stu-video-fail-390.png y 450-621); the 1280 foot in one row (c4stu-video-teen-1280.png). Against: the young sheet is drawn at the teen scale (W1, measured: X 44 px and title 247 px wide, regular weight, in both c4stu-video-young-375.png and -teen-390.png); in production the task text twice (W2); "Graded" twice in 230 px (W4); emoji as the young step icons (W7); a toast over the foot (W3). |
| Information hierarchy and usability | 15 | 5 | 15 | V1 fixed and seen in three widths: the one primary at the thumb from the first screen, the task (the cue card) before the camera, the criteria folded behind "What your teacher looks for" (c4stu-video-teen-390.png y 580-832; -young-375.png; -teen-1280.png). V2: one Try again (video and written). V4: no failure toast in code (VideoHomeworkSubmission.tsx:278-284, HomeworkSubmission.tsx:476-490). W2 and W3 are counted under craft and consistency. |
| Animation and interaction (from code) | 15 | 5 | 15 | Every new scroll (`scrollIntoView` of the camera box, a notice, the failure panel) is smooth only at full motion (VideoRecorder.tsx:130, 156, 195; VideoHomeworkSubmission.tsx:340-343); the criteria open through `fx/Disclosure`; the chevron does not animate; the press is `pressClass`. The moment and Pip are unchanged from R8 (two hops, 0.9 s). Not seen. |
| Functional completeness | 15 | 5 | 15 | One primary per recorder state, including the countdown (kept, disabled, so the foot does not jump) and sending (VideoRecorder.tsx:390-407); one camera request at a time (165-191); a short take says why even when the camera cannot reopen (305-313); removing a file clears its failure (HomeworkSubmission.tsx:533). V8 still open (lead). W9 (the camera request says nothing) is small. |
| Navigation and discoverability | 10 | 5 | 10 | "Next homework" after both hand-ins (hw-moment-390.png y 788-832). |
| Responsive behaviour | 8 | 5 | 8 | The foot is a two-row grid on a phone, the way back and "Choose a video" on row one with their words on the content's left and right edges (c4stu-video-teen-390.png x 81 / 439), one row from `sm` (HomeworkDetailDialog.tsx:461-475). The young written foot is seen at 390 (hw-young-foot-390.png y 718-832: the way back in two lines on the edge, "Write my answer / Viết bài làm" full width) and the young video sheet at 375. No overflow anywhere. Early (born 2020) and a 375 written shot still not taken. |
| Accessibility | 7 | 4 | 5.6 | For: each failure is announced once (panel `role="alert"`, no toast); "Try again" carries its Vietnamese everywhere (`Bi`, FailPanel.tsx:50, VideoRecorder.tsx:405); the criteria toggle has `aria-expanded` / `aria-controls`. Against: a young child's targets in the sheet are 44 px, not the 56 px the young scale promises (W1). |
| Performance | 5 | 4 | 4 | Unchanged: the answer box still waits for the video AND quiz lookups (HomeworkSubmission.tsx:167, 178), and a video Try again still uploads the whole take into a new folder (V8, not changed: the status file hands it to the lead, and the ledger does not mention it). |
| Design consistency | 5 | 4 | 4 | For: `vrec.*` in the copy file with one address, "con"; the panels, the read-back failures and every Try again follow the band. Against: the graded result is English only for every band beside a bilingual "Say thank you" (W5); "Cảm ơn cô" for every teacher (W5); the step words and emoji hard-coded in `kidVideo.ts` (W7); two read-back failures still hand-made beside FailPanel (W10). |
| **Total** | | | **92.6** | |

### 2.4 Lessons, a lesson, class reports (79.0; R8 79.0)

Not touched by C5 or the lead's fixes and not reshot. R8's table stands: visual 4, hierarchy 4, animation 4, functional 4, navigation 4, responsive 4, accessibility 4, performance 3 (m14: sequential reads and a signed URL per item on every refetch, StudentLessonDetail.tsx; "not attempted"), consistency 4 (the five bilingual components; `LessonReports` still passes `always`, C5-STU.md "carried"). **79.0.**

### 2.5 The other student pages (83.0; R8 83.0)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | V10 fixed and seen: one sentence, warn tint, icon beside it, a text "Try again", 100 px instead of 206 (catalog-failed-390.png y 306-407). Against: its Try again sits 12 px off both columns (W10); the catalogue's serif still looks like a fallback face ("Welcome back, Anh.", "Choose a class", "Flyers Comets"; could not judge, section 7). |
| Information hierarchy and usability | 15 | 4 | 12 | The catalogue now leads with the classes. Record not reshot (its action below the fold in R8); S4 still not shown in a picture. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged; the request buttons still wait for the requests read (ClassCatalog.tsx). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | S9 seen again: the assistant button (x 392-438, y 720-765) sits on the right end of the first card's "Request to join" (x 98-422, y 732-776) at 390 (catalog-failed-390.png). |
| Accessibility | 7 | 4 | 5.6 | The note is still `role="alert"`. Page-level `ErrorState` "Try again" is English only for every band (the primitive takes a string; carried, the lead's). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Fixed: Record follows the band rule (StudentRecord.tsx:102-103, 107, 136-147, 190-199: `BiText` without `always`), and the catalogue's note is the hand-in's FailPanel. Left: pill tabs beside underline tabs; the page-level ErrorState (icon on its own row, English retry) beside FailPanel (carried). |
| **Total** | | | **83.0** | |

## 3. R8 findings: state at R9

| R8 | State | Evidence |
|---|---|---|
| **V1 (Major)** the video sheet has no primary; criteria before the task | **Fixed (seen at 390, 375 and 1280)** | c4stu-video-teen-390.png: foot y 745-832, "Back to my homework" (x 81) and "Choose a video" (words end x 439) on one row, "Record my video" full width; the cue card "Your video is about" directly under "3 Your answer" (y 580). -young-375.png: the same with Vietnamese beneath, the 1-2-3 pills first. -teen-1280.png: one foot row, way back left, "Choose a video" and the ink "Record my video" right. Code: VideoRecorder.tsx:386-426, 549-564 (portal into `primarySlot` / `secondarySlot`); VideoHomeworkSubmission.tsx:509-521; HomeworkSubmission.tsx:176, 192-193 (`form` reported as `form`); HomeworkDetailDialog.tsx:461-475. Not seen: preview, recording, review and sending at the foot (code only). New in the same place: W1, W2. |
| V2 one failure, two sends | **Fixed (seen, video and written)** | c4stu-video-fail-390.png: the panel y 450-621 has no button; the foot primary "Try again / Thử lại" with a turn icon (y 777-831). hw-uploadfail-390.png: panel y 578-685 without a button, primary "Try again" (y 788-832). Code: VideoRecorder.tsx:404-406; HomeworkSubmission.tsx:561-568, 889. A new take clears the failure (VideoHomeworkSubmission.tsx:315-319). |
| V3 the floating close button | **Fixed (seen)** | The bar: HomeworkDetailDialog.tsx:488-497; content scrolls under its hairline (c4stu-video-camera-390.png y 107, -fail-390.png: the step pills pass under it at y 95-142, the X at x 399-442 is in the bar, not over the pills). Its "56 px in the young scale" is not true (W1). |
| V4 every failure said twice | **Fixed for failures (code; no toast in either failure shot)**, one residue | No `toast.error` in either send's `onError` (VideoHomeworkSubmission.tsx:278-284; HomeworkSubmission.tsx:476-490) or for a too-big file (514-518); the recorder imports no toast. Residue: the thank-you toast repeats the in-place line and covers the foot (W3, seen). |
| V5 three Vietnamese rules; Try again without Vietnamese; Record bilingual for a teen | **Mostly fixed**, one residue | `Bi` in the written panels, read-back failures, "Remove", "ready to send", "Handed in before", every Try again (HomeworkSubmission.tsx:724-739, 835-880; FailPanel.tsx:50, 86-91); the recorder takes the band (`viBeneath`, VideoRecorder.tsx:126); Record follows the band (StudentRecord.tsx diff). Seen: hw-uploadfail-390.png (junior) has no Vietnamese, c4stu-video-fail-390.png (young) has it on every line and on "Try again". Residue: the graded result (W5). |
| V6 the recorder's Vietnamese hard-coded, three forms of address | **Fixed (code)**, one residue | `vrec.*` with `draft: true` (student.ts:556-579), "Con xong rồi", "Con cũng có thể". Residue: the step words and emoji in `kidVideo.ts:18-21` (W7). |
| V7 "The photo did not upload." for a PDF | **Fixed (seen)** | hw-uploadfail-390.png y 600-615 "Your file did not upload." for my-answer.pdf; HomeworkSubmission.tsx:137-150 (`isPhoto` by type or name, .heic included). New in the same panel: W6. |
| V8 Try again re-uploads into a new folder | **Not fixed** (needs the lead's go; not in the ledger) | VideoHomeworkSubmission.tsx:167-168 still makes `${studentId}/${homeworkId}/${Date.now()}` per send; the tidy-up (252-262) still removes only the previously saved take. `homework-videos` is still on Supabase Storage (AGENTS.md, R2 move). |
| V9 the menu's first item 12 px inside the edge | **Fixed (seen at 1024 and 1440)** | stu-home-1024.png "Home" x 17, title x 18, logo x 16; -1440.png 145 / 146 / 144. StudentNavBar.tsx:347 (`-mx-3` on the rail; fades at `left-1` / `right-1`). 1280 and 1920 not shot. |
| V10 the catalogue's note louder than the classes | **Fixed (seen)**, one nit | catalog-failed-390.png y 306-407: one warn sentence, icon beside it, a text "Try again". The nit: W10. |
| S9 (R7) assistant button over content | **Not fixed** (shell, lead) | Layout.tsx:276 unchanged. New evidence: catalog-failed-390.png, over the "Request to join" button's right end. |
| N9 (R6) Install under 44 px in the header | **Not fixed** (shell) | 38 px (stu-home-1024.png x 808-911, y 15-52); PWAInstallButton.tsx:91-96. |
| R8 "could not judge": the young and early written foot at 375/390 | **Young at 390 now seen** | hw-young-foot-390.png. Early and 375 still not shot. |
| R8 "could not judge": any toast | **Now seen** | c5stu-thanks-390.png: the Aurelia surface holds; where it lands does not (W3). |
| R8 "could not judge": sending, returned, approved, the video moment | **Still not seen** | The status file gives the URLs (4, 6, 7, 10); r9 has none of them. |
| Carried | Not changed | m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak on the device day (lead's go), shell nav as buttons, pill against underline tabs, the talk share in the child bands (owner), the five bilingual lesson components, the video hand-in's missing early bonus (owner). |

The lead's checkpoint 7 fixes, as far as they touch this portal:

| Fix | Holds? | Evidence |
|---|---|---|
| Draft flushed on `pagehide` / `beforeunload` / `visibilitychange` (hidden) | Yes (code) | homeworkDraft.ts:255-274: the listeners flush only a pending debounce, through the same `flush` (stable, reads `latest`), and are removed on unmount. The new case covers `pagehide`, `beforeunload` and the removal (student-homework.test.mjs:184-200); the `visibilitychange` branch is not exercised (the harness has no `document`). |
| framer-motion out of the entry | Yes (code) | useAgeBand.tsx:193-217: `box.current?.animate?.(...)` with `dur.reveal * 1000` and the same cubic-bezier, skipped when Off. |
| `.hec-page-enter` fill `backwards` | Yes (code) | index.css:2209-2211; Off still `animation: none`. |
| `PointsBreakdownChart` opens on the Hanoi month | Yes (code) | `useState(() => monthKey())`. |

## 4. New findings, most severe first

No Blockers.

### Major

**[Major] W1. The young scale never reaches the homework sheet or the hand-in moment: a Grade 1-3 child gets the teen's type and 44 px targets in the one place they act.**
- Evidence (measured from the PNGs): the close button is 44 x 44 px in c4stu-video-young-375.png (x 392-435, y 59-102), exactly as in c4stu-video-teen-390.png (x 399-442, y 59-102); the sheet's title "Say hello to your class (video)" is 247 px wide and 19 px tall in both (young x 91-338, teen x 83-330, y 153-171), at the same regular weight, although that title carries `[[data-hec-scale=young]_&]:font-bold` (HomeworkDetailDialog.tsx:265, 269; the step headings too, 136). The body copy wraps at the same size in both. Cause: `data-hec-scale="young"` is set only on BandScope's wrapper `div` (useAgeBand.tsx:211-214; the only place in `src` that sets it); the sheet and the dialog are Radix portals into `document.body` (ui/sheet.tsx:64-72), and HandInMoment portals Pip's card there too (HandInMoment.tsx:84-112), so `[data-hec-theme="ivory"] [data-hec-scale="young"]` (index.css:1880-1893: 18 px body, 22 px h2, 56 px `--hec-target`) never matches inside them. The status file says the bar's X is "56 px in the young scale"; the picture says 44.
- Why it matters: the young scale exists for exactly these children (DESIGN_SYSTEM.md section 11: "56 px in the young scale"), and the homework sheet is where they record, choose, send and retry. The rest of their portal is drawn large; the moment they act, the type shrinks, the headings lose their weight and the targets drop to the teen's size, and Pip's "Sent to your teacher!" card is drawn at the teen's h2. The foot's own comment (HomeworkDetailDialog.tsx, `FOOT_PRIMARY`: "Send to my teacher in the young scale needs about 220 px") shows the authors believed the scale was there.
- Fix: carry the band's two attributes onto every portalled student surface. Add one helper next to `BandScope`, e.g. `useBandAttrs()` returning `{ "data-hec-band": banded ? band : undefined, "data-hec-scale": banded && youngScale ? "young" : undefined }`, and spread it on `SheetContent` and `DialogContent` in HomeworkDetailDialog, on HandInMoment's portalled `motion.div`, and on the other student portals (the catalogue's request dialog, the menu's dropdowns, the grade moment if it portals). `<html>` already carries `data-hec-theme`, so the descendant selector then matches. Reshoot c4stu-video at 375 and 390 for born 2018 and 2020 and hw-young-foot: X 56 px, title bold at 22 px, body 18 px, the foot still two rows. Files: `src/hooks/useAgeBand.tsx`, `src/components/student/HomeworkDetailDialog.tsx`, `src/components/student/HandInMoment.tsx`, `src/components/student/ClassCatalog.tsx`.

### Minors

**W2. In production a video homework prints its task twice, and the fixture hides it.** The RPC's `prompt` IS the homework's body (`'prompt', h.body`, supabase/migrations/20261109090000_video_homework.sql:508). The sheet draws `homework.body` as "1 What to do" (HomeworkDetailDialog.tsx:297) and the recorder draws `strip(state.prompt)` as "Your video is about" (VideoHomeworkSubmission.tsx:377, VideoRecorder.tsx:458-475), now the first thing under "3 Your answer". The preview gives the two different words (c4stu.ts:74 against fixtures.ts:148), so c4stu-video-teen-390.png shows "Do the pages in your book…" then "Say hello to your class…"; a real child reads one paragraph twice, and the camera moves another card-height down. Fix: when the sheet has already shown the body, the cue card keeps its vocabulary chips and (young and early) its Listen button but not the text: HomeworkSubmission passes `taskShown` (true when the dialog drew `homework.body`) to VideoHomeworkSubmission, which passes `cueCard={taskShown ? null : cue}` plus a new optional `listenText` so Listen still reads the task; the Record page, which shows no "What to do", keeps the cue card as it is. Make the fixture's prompt equal its body so the shot shows the real case. Files: `VideoHomeworkSubmission.tsx`, `VideoRecorder.tsx`, `HomeworkSubmission.tsx`, `preview/visual-ux/screens/c4stu.ts`.

**W3. The thank-you toast repeats what the page already says and covers the sheet's only control.** c5stu-thanks-390.png: "Say thank you" has become "You said thank you" in place (y 566), and the toast "Thank you sent to your teacher." (y 773-827, its shadow to 843) lies over the foot (hairline y 779, foot to y 844), where "Back to my homework", the graded sheet's only control, is hidden for sonner's 4 seconds (App.tsx:157 mounts `Sonner` with no position: full width at the foot of a phone). Code: HomeworkSubmission.tsx:338-345, 659-672. C5-STU.md keeps this toast as one "where nothing else says it"; the line says it. R8 V4's class. Fix: no success toast; the in-place line becomes `role="status"` (so it is still announced) with its Vietnamese through `Bi`; a failed thank-you is one line under the button (`role="alert"`, `Bi k="hwd.thankFail"`) with the button still there. File: `HomeworkSubmission.tsx`.

**W4. "Graded" is said twice within 230 px.** c5stu-thanks-390.png: the header's brass "Graded" badge (y 110-136) and the result card's "Graded" badge (y 318-344) beside "Graded 1 Dec". HomeworkDetailDialog.tsx:262 and HomeworkSubmission.tsx:643. R5 m4 removed the same double for "Handed in" ("said once ... no badge beside it", HomeworkSubmission.tsx:697-700). Fix: the result card keeps the medallion and "Graded 1 Dec" and drops its badge. File: `HomeworkSubmission.tsx`.

**W5. The graded result has no Vietnamese for the bands that read it, and "Say thank you" thanks only a female teacher.** English only for every band: `hwl.badge.graded` (HomeworkSubmission.tsx:643), `hwl.gradedOn` / `hwd.markedNoDate` (645-647), `hwd.teacherSays` (655), `hwd.thanked` (671), `hwd.youSent` (680; and VideoHomeworkSubmission.tsx:479), beside a bilingual "Say thank you" (667). This is the result a young child waits for; C5-STU.md says "viBeneath by band everywhere in the flow". And `hwd.thanks` reads "Cảm ơn cô" (student.ts:287) while the rest of the copy says "cô/thầy" or "thầy cô" and the preview's own teacher is "Thầy Phạm Văn Sơn". Fix: `Bi` (or `beneath &&`) for those six; `hwd.thanks` vi "Cảm ơn cô/thầy" (draft). Files: `HomeworkSubmission.tsx`, `VideoHomeworkSubmission.tsx`, `src/lib/copy/student.ts`.

**W6. A failed written hand-in contradicts itself.** hw-uploadfail-390.png: the editor is empty ("Write your answer here...", y 340-370), yet the panel says "Your writing and the file you chose are still here." (y 625-640); and the file chip right above the danger panel is the leaf success look, "0 KB · ready to send" with a leaf icon on a leaf tint (y 491-561). Copy: student.ts:312, 553 (and `hwd.failSaveBody` / `FileBody`); a hand-in with only a file is allowed (`canSend`, HomeworkSubmission.tsx:549). Leaf is "only for success and growth" (DESIGN_SYSTEM.md); the upload just failed. Pre-existing (R8's shot is the same) and newly visible now that the noun is right. Fix: choose the body by what exists (`hasAnswerText(submissionText)`): "The file you chose is still here." when there is no writing; the chip neutral (`border-hec-line bg-hec-sunken`, the icon ink-soft), at least while a send has failed. Files: `HomeworkSubmission.tsx`, `src/lib/copy/student.ts`.

**W7. Emoji are the young recorder's step icons, and the step words are still hard-coded.** c4stu-video-young-375.png y 619-673 (👀 at x 116, 🎥 at 228, 📤 at 350) and -fail-390.png y 95-142. kidVideo.ts:18-21 (`emoji`, `en`, `vi` inline), VideoRecorder.tsx:446-447. DESIGN_SYSTEM.md:566 allows emoji "only inside the child's own content or a reward moment in the young scale", never "as icons in navigation, buttons or headings"; this is a step indicator (`aria-current="step"`). The V6 fix moved every other recorder word into the copy file. Fix: lucide `Eye`, `Video`, `Send` at `h-5 w-5` (ink for the current step, ink-soft for the others) and `vrec.step.look / record / send` keys with `draft: true`. Files: `src/lib/video/kidVideo.ts`, `VideoRecorder.tsx`, `src/lib/copy/student.ts`.

**W8. Words written for six-year-olds reach teenagers, and one advises what the device cannot do.** `vrec.cameraBlocked` tells every band to "Ask a grown-up to allow the camera…" (student.ts:563), a 17-year-old included (the English is the same for every band; only the Vietnamese follows `viBeneath`). `vrec.tooBig` ends "or record it here" (567) also where `canRecordHere()` is false and the primary is "Choose a video" (VideoRecorder.tsx:391-394). Fix: a teen/junior wording ("Allow the camera and microphone for this site in your browser, then try again.") and the grown-up line for young and early; `tooBig` without the second sentence when the browser cannot record. Files: `VideoRecorder.tsx`, `src/lib/copy/student.ts`.

**W9. While the browser is asked for the camera, the sheet says nothing.** c4stu-video-camera-390.png: after "Record my video", the camera box is in view with its idle words (y 512-713) and the primary is greyed (y 788-832); no line says what is happening (VideoRecorder.tsx:165-191, `disabled: opening` at 393). On a desktop browser the permission request is a small bubble by the address bar that a child can miss; the page then shows a dead button. The status file says this URL shows the refusal line under the camera; the picture shows the waiting state instead (the capture browser never answered). Fix: while `opening`, the box's words become "Your browser is asking to use the camera. Choose Allow." (`vrec.asking`, `role="status"`, Vietnamese by the band) and the primary reads "Opening the camera…" (disabled). Files: `VideoRecorder.tsx`, `src/lib/copy/student.ts`.

**W10. FailPanel's quiet Try again sits off both columns, and two failures still use the old hand-made panel.** catalog-failed-390.png: the note's icon at x 95 and its sentence at x 118, its Try again icon at x 107 and words at x 130 (y 373-387): 12 px right of each (FailPanel.tsx:41-44, the button's `px-3` inside the panel's `px-3`). The "waiting" read-back failures in both hand-ins are still hand-made (no icon, a secondary button: HomeworkSubmission.tsx:723-739, VideoHomeworkSubmission.tsx:443-457), while C5-STU.md calls FailPanel "the one failure look". Fix: `-ml-3` on the warn retry so its icon and words land on the note's columns; the two read-back failures use `<FailPanel title="hwd.readbackFailTitle" body="hwd.readbackFailBody" onRetry=… retrying=… />` inside the leaf box. Files: `src/components/student/homework/FailPanel.tsx`, `HomeworkSubmission.tsx`, `VideoHomeworkSubmission.tsx`.

Carried, not re-argued: V8 (lead's go), S9 (assistant button over content, now over a button), Install 38 px in the header, the assistant button on the young hero card, m14, the answer box waiting on two lookups, the teen ring per load, the 90-day streak read, shell nav as buttons, pill against underline tabs, the talk share in the child bands, the five bilingual lesson components, the page-level ErrorState retry in English only.

For the owner, not scored: a child's video is shared with the class by default (`useState(true)`, VideoHomeworkSubmission.tsx:143; "Show my video to my class after my teacher checks it" is on unless the child turns it off). The wall shows only approved, shared videos and never scores, as AGENTS.md requires; whether sharing should start on or off is a decision about children's images, not a design one. And, from R8: a video hand-in still writes no early bonus while a written one does.

## 5. Claims in C5-STU.md checked against the code and the pictures

| Claim | Holds? | Evidence |
|---|---|---|
| "No rpc, write, storage path, upload or edge-function call changed" | Yes | Both diffs: no +/- line in either mutation; the only behaviour change in a send is the removed `toast.error` and a `reset()` when the file is removed. |
| V1: one primary per state at the foot, "Choose a video" beside it, `form` reported | Yes (seen at rest; the later states in code) | Section 3. |
| V1: "Record my video brings the camera box into view, then asks for the camera" | Yes | VideoRecorder.tsx:193-197; c4stu-video-camera-390.png has the box in view. |
| URL 8: "with no camera in the capture browser, the line under it" | Not in the picture | The shot shows the request still pending (W9). The line's code path is the one `notice` the big-video shot does show. |
| V2: one Try again; another take or removing the file clears the panel | Yes | Section 3. |
| V3: the bar; "the X at its right (44 px, 56 px in the young scale)" | 44 px yes; 56 px in the young scale **no** | W1 (measured). |
| V4: no failure toast; "toasts stay only where nothing else says it: the share switch, thank you, the download…" | Failures yes; thank you **no** | W3. |
| V5 / S3: "viBeneath by band everywhere in the flow" | Not in the graded result | W5. |
| V6: the recorder's words in `src/lib/copy/student.ts`, one form of address | Yes, except the step pills | W7. |
| V7: file or photo by the file | Yes (seen) | hw-uploadfail-390.png. |
| V9: words on the logo's edge, "please check 1024, 1280, 1440, 1920" | Yes at 1024 and 1440 (measured) | 1280 and 1920 not shot. |
| V10 and "one failure look" | V10 yes; one look, not quite | W10. |
| Code review fixes: one camera request at a time; short take with a failed reopen; hairline reset on Next homework; .heic a photo | Yes (code) | VideoRecorder.tsx:165-170, 305-313; HomeworkDetailDialog.tsx:233-234; HomeworkSubmission.tsx:137-138. |
| "Shared files touched: StudentNavBar.tsx (the brief gave it to me)" | Yes, as stated | One class on the rail, two fade positions. |

## 6. What is genuinely good and must not be lost

- The video sheet now works like the written one: one primary at the thumb that follows the recorder through every state, "Choose a video" beside it while nothing is recorded, the task before the camera, the teacher's criteria folded, and the one primary turning into "Try again" after a failure.
- A failure is said once, in the school's words, where the child is looking; the recorder's own refusals are a line under the camera, not a toast.
- On a phone nothing scrolls under a floating button any more; the bar's hairline appears only when something is under it.
- File or photo named from the file; the band's Vietnamese rule in the panels and every Try again; the recorder's words in the copy file with one form of address.
- The writes untouched: both hand-ins send byte for byte what they sent before.
- From the lead: the draft survives a reload inside the debounce, and the student entry no longer carries framer-motion.
- From earlier rounds, still holding in the pictures: the hand-in moment only after the server, the saved result with its Hanoi time and "Next homework", the quiet early-bonus line (hw-moment-390.png y 580-715), overdue work never red.

## 7. What I could not judge

- Any motion as seen: the recorder's scrolls, the Disclosure, the moment, Pip's hops, the band fade on Web Animations. Judged from code.
- The video sheet's preview, countdown, recording, review and sending states at the foot; returned; approved; the video hand-in moment and the teen's Seal: not in r9 though the status file gives the URLs.
- The camera's refusal line (W9: the capture shows the request pending).
- The early band (born 2020) anywhere, and any 375 written shot.
- Dark mode of anything C5 built (the warn and danger tints, the bar, the toast); `&theme=dark` was offered and not shot.
- Record and the schedule after C5 (not reshot); S4 still needs a capture in a month's last two weeks.
- Whether the catalogue's serif is Newsreader not yet loaded at capture; it still looks like a fallback face on that page only.
- 1280 and 1920 for V9.
- The `visibilitychange` flush (the suite has no `document`).
- A signed-in run against the deployed backend.

## 8. What would raise each score to its bar

- **Homework journey (92.6 to 95):** W1 (visual and accessibility to 5: +5.4, 98.0 with nothing else), or W2, W4 and W7 with W1 for visual alone. Then W5, W7's words and W10 (consistency to 5), the answer box drawing the written form without waiting for the video and quiz lookups and V8 (performance to 5). W3, W6, W8, W9 as they come. Shots: early at 375 and 390, the sending, review and returned states, dark.
- **Teen and junior home (88.0 to 95):** Install at 44 px in the header (visual and accessibility to 5: 93.4), S9 (responsive to 5: 95.0), the shell nav as links (navigation), the teen ring remembered per day (animation).
- **Young and early home (91.0 to 95):** the assistant button clear of the young hero at rest (visual to 5: 95.0, and responsive), a 375 shot of both bands, the shell nav as links. W1 for the moments a young child opens from here.
- **Lessons (79.0 to 90):** m14 (parallel reads, signed URLs only for what is on screen), the owner's ruling on the talk share, the five bilingual lesson components.
- **The rest (83.0 to 90):** S9 (responsive), the catalogue's font checked and W10 (visual), S4 shown in a picture and Record's action in reach (hierarchy), one look for page-level failures with a bilingual retry (consistency, accessibility; the ErrorState primitive is the lead's), and 390 shots of the journal, resources, analytics and the catalogue's pending and loading states.
