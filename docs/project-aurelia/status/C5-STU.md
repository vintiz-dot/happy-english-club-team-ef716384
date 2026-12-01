Where I am / next step: built and committed on `aurelia/c5-stu`: V1 (Major), V2, V3, V4, V5, V6, V7, V9, V10 and R8's S3 leftover; the capturable states below. Next: code review of my diff, then the named suites, then the hand-back. Nothing was type-checked or rendered here; an esbuild syntax pass of every changed file is clean.

# C5 STU: the student portal, corrective round 5 (brief: R8-STUDENT.md)

Base: `9b4b961c` (aurelia/cont). Presentation and flow only. No rpc, write, storage path, upload or edge-function call changed: the video's uploads, the `homework_submissions` and `video_submissions` writes, the `analyze-video-submission` call and the tidy-up are byte for byte as they were (the mutation function is untouched); so are the written upload, upsert and early-bonus row. Every prop is backward compatible (new props are optional; not given, a component draws as before).

## One line per finding

- **V1 (Major), the video sheet's primary.**
  - `VideoRecorder` takes three optional props: `primarySlot` (its ONE primary goes there: "Record my video", then "Start recording", "I'm finished" (disabled through the 3-2-1), "Send this one", "Sending…", and "Try again" after a failed send), `secondarySlot` ("Choose a video" beside it while nothing is recorded), `sendFailed`. "Record my video" brings the camera box into view, then asks for the camera; where the browser cannot record, the primary is "Choose a video". "Record again" stays beside the player. Not given (the Record page, a teacher's highlights), every button is under the camera as before.
  - `VideoHomeworkSubmission` and `HomeworkSubmission` pass the sheet's `sendSlot` and a new `asideSlot` through. The video's form reports `form` (not `other`), so the foot shows.
  - `HomeworkDetailDialog`'s foot: on a phone a grid, the way back and "Choose a video" on the first row (the way back's words on the left content edge, the secondary's on the right), the one primary under them across the width; from `sm` one row, the way back left, the rest right (a spacer, so no two auto margins split the row).
  - Order in the form: a teacher's note on a video sent back (it is why the child is recording again), then the recorder with the task first (its cue card; the young bands keep their 1-2-3 step pills above it), the sending line or the failure panel, then "What your teacher looks for" folded (a button with `aria-expanded`, the list in `fx/Disclosure`), then the share switch.
- **V2, one Try again.** A failed send has one way to send again: the primary reads "Try again / Thử lại" (with a turn icon) and sends the same take (video) or re-runs the send (written; an uploaded photo is not uploaded twice, as before). The failure panel only says what happened. Choosing another take, or removing the written file, clears the panel and the primary goes back to "Send…".
- **V3, the floating close button.** On a phone the sheet has a bar that does not scroll above the page: the drag handle centred, the X at its right (44 px, 56 px in the young scale). The page scrolls beneath it; the bar's hairline shows once something has scrolled under it. The header lost its spacer and its own handle.
- **V4, said twice.** No toast for a failed video send, a failed written send, or a too-big file: the panel (or the too-big line under the photo box) is the only thing that says it. The recorder's own refusals (a take under the minimum, a video over 100 MB or too long) and the camera's errors are one line under the camera (`role="alert"`, warn or danger tint), never a toast, brought into view when they appear. Toasts stay only where nothing else says it: the share switch, thank you, the download, and the bonus line when the saved result is not seen.
- **V5 / V6 / S3, one Vietnamese rule.** `viBeneath` by band everywhere in the flow: the written panels, the read-back failures, the photo-again and too-big lines, "ready to send", "Remove", "Handed in before", every Try again and "Trying…", "Sending…" (`Bi`). The recorder takes an optional `viBeneath` (the video hand-in passes the band's; not given, the easy layout's as before, so a teacher's recorder never shows Vietnamese). Its words moved to `src/lib/copy/student.ts` (`vrec.*`, `draft: true`) with one form of address, "con" ("Con xong rồi", not "Em"; "Con cũng có thể…", not "Bạn"). "{time} left" and "Listen" carry theirs. Record my video's page follows the band rule (it was bilingual for everyone).
- **V7, photo or file.** The failure words are chosen from the file: an image (by type or name) is "The photo did not upload.", anything else "Your file did not upload." / "Tệp của con chưa tải lên được.", "the file you chose", "Your file is uploaded"; the restored-draft line says "choose the file again" for a non-image.
- **V9, the menu's edge.** The desktop rail reaches 12 px past the page edge on each side (`-mx-3`), so the first item's words start on the logo's edge while the item keeps its 12 px inner space and 44 px target; the scroll fades follow the rail's new edges. (A negative margin on the first item would be clipped by the scroller.) Please check 1024, 1280, 1440, 1920.
- **V10, the catalogue's note.** One sentence, "We couldn't check your requests, so asking to join waits until they load.", warn tint, icon beside it, "Try again" a text button, still `role="alert"`. The request buttons still wait.
- **One failure look.** `src/components/student/homework/FailPanel.tsx` (new): the tinted panel with its icon beside the words, `role="alert"`, the words through `Bi`, an optional Try again. Used by both hand-in failures, the video's first read and the catalogue note. Page-level read failures keep the `ErrorState` primitive (its `retryLabel` is a string, so its Try again cannot carry Vietnamese beneath: the primitive is the lead's).

## For the lead

- **V8, not changed (it changes an upload path).** A video Try again uploads the whole take again into a NEW folder: `VideoHomeworkSubmission`'s mutation makes `${studentId}/${homeworkId}/${Date.now()}` per send, and the tidy-up removes only the previously SAVED take's folder. A send that fails after the video reached `homework-videos` (a frame upload, or the `video_submissions` write) leaves up to 100 MB that nothing points to, on Supabase Storage (capped at 1 GB). Two fixes, either needs your go: (a) remember the folder with the take (`lastTake = { take, folder }`) so a retry of the same take reuses it and the existing "already exists = success" rule skips what is there; or (b) in `onError`, list and remove the attempt's folder when no row points at it.
- **Type-check watch list:** `VideoRecorder` (`primary` union, `LucideIcon`, `ScrollBehavior`, `createPortal` into `HTMLElement | null`), `FailPanel` (`forwardRef`), `HomeworkSubmission` (`failWords`, `againKey`, the removed `FAIL_WORDS`), `HomeworkDetailDialog` (`asideSlot`, `onScroll`), `preview/visual-ux/screens/c5stu.ts` (the `window.setTimeout` wrapper, `delete input.files`, `createElement(Toaster, …)`).
- **Shared files touched:** `preview/visual-ux/screens/index.ts` (one import, one spread). `StudentNavBar.tsx` (R8 calls V9 "shell, lead"; the brief gave it to me: one class on the rail and the two fade positions). No other shared file.
- **PREVIEW_SCREENS.md:** add `c5stu-thanks` and the flags `&toast=show|hold`, `&moment=hold`, `&drive=camera|bigvideo`.
- **Not done, carried:** the Record page's and the catalogue's page-level `ErrorState` Try again is English only (the primitive takes a string); the lesson pages' five bilingual components (`LessonReports` still passes `always`); m14; the answer box waiting on the video and quiz lookups; S9 and Install at 36 px (shell); the video hand-in's missing early bonus (owner).

## Capturable states (lead's preview; phone frame `phone.html?w=<w>&h=<h>&q=<url-encoded query>`)

Reduced motion forced; shoot each twice (the first cold run can be early). `drive=` presses by itself.

**The video sheet (V1, V2, V3, V4)**
1. Form, 375: `phone.html?w=375&h=812&q=screen%3Dc4stu-video%26born%3D2009`. The task first (the cue card "Your video is about"), the camera box, "What your teacher looks for" folded, the share switch. Foot: "Back to my homework" at the left and "Choose a video" at the right of one row, "Record my video" full width under them. No floating X: the X is in the bar with the handle.
2. Young and early, 375 and 390: the same with `%26born%3D2018` and `%26born%3D2020`. The 1-2-3 step pills, then the task; the foot buttons with Vietnamese beneath ("Quay video", "Chọn video", "Về danh sách bài tập").
3. Desktop 1280: `?screen=c4stu-video&born=2009`. One foot row: way back left; "Choose a video" and "Record my video" right.
4. Sending: `…screen%3Dc4stu-video%26born%3D2009%26drive%3Dsend%26vupload%3Dhang`. The review player, "Record again" disabled beside it, the progress line, and the foot primary "Sending…" disabled.
5. Failed: `…%26born%3D2018%26drive%3Dsend%26vupload%3Dfail`. The panel "Your video was not sent." with no button, the foot primary "Try again / Thử lại". No toast (add `%26toast%3Dshow`: still none).
6. Returned: `…%26video%3Dreturned`. "A note from your teacher" above the recorder, the recorder, the foot primary.
7. Approved: `…%26video%3Dapproved`. The teacher's report; the foot holds only the way back.
8. The camera line: `…%26drive%3Dcamera`. "Record my video" pressed: the camera box in view and, with no camera in the capture browser, the line under it.
9. Too big: `…%26drive%3Dbigvideo`. "This video is too big (over 100 MB). Try a shorter one, or record it here." under the camera (Vietnamese beneath with `born=2018`), no toast.

**The hand-in moment (held)**
10. `…screen%3Dc4stu-video%26born%3D2018%26drive%3Dsend%26moment%3Dhold`: Pip's card "Sent to your teacher!" stays. `born=2009`: the Seal stays at the top. Written: `phone.html?w=390&h=844&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26drive%3Dsend%26moment%3Dhold` (junior: the ink tick).

**The written sheet**
11. Failed upload of a PDF (V7, V2, V4): `…screen%3Dstudent-homework%26homework%3Dhw-soon%26drive%3Dsend%26upload%3Dfail`. "Your file did not upload." / "Your writing and the file you chose are still here…", no button in the panel, the foot primary "Try again". At the default (junior) band no Vietnamese; with `%26born%3D2018` it is beneath every line.
12. The young and early written foot, 375 and 390: `phone.html?w=375&h=812&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26born%3D2018` and `%26born%3D2020` (and `w=390&h=844`). "Back to my homework" (two lines, on the content edge) above "Write my answer / Viết bài làm" full width.

**A toast**
13. `phone.html?w=390&h=844&q=screen%3Dc5stu-thanks%26toast%3Dhold` and `?screen=c5stu-thanks&toast=hold` at 1280: the marked homework, "Say thank you" pressed by itself, the app's toast "Thank you sent to your teacher." held on screen, on the Aurelia surface, where the app draws it (bottom right; full width at the bottom of a phone). `%26born%3D2018`: its Vietnamese beneath. `%26theme%3Ddark` for the dark surface.

**Catalogue and menu**
14. `phone.html?w=390&h=844&q=screen%3Dc4stu-catalog%26req%3Dfailed`: the one-line warn note above the cards with a text "Try again".
15. `?screen=student-home&born=2009` at 1024, 1280, 1440, 1920: the menu's "Home" starts on the logo's left edge.

## Vietnamese drafts to read (all `draft: true` in `src/lib/copy/student.ts`)

- `vrec.*` (the recorder): `vrec.steps`, `vrec.about`, `vrec.listen`, `vrec.practise`, `vrec.inApp`, `vrec.cameraBlocked`, `vrec.cameraFailed`, `vrec.orChoose`, `vrec.short`, `vrec.tooBig`, `vrec.tooLong`, `vrec.record`, `vrec.openCamera`, `vrec.choose`, `vrec.start`, `vrec.recording`, `vrec.left`, `vrec.finished`, `vrec.again`, `vrec.send`, `vrec.sending`, `vrec.switchCamera`.
- `vhw.lookingForToggle`; `hwd.failUploadFileTitle`, `hwd.failUploadFileBody`, `hwd.failSaveFileBody`, `hwd.fileAgain`; `cat.requestsNote`.
