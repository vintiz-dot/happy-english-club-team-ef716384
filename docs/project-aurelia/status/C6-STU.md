Where I am / next step: done and committed on `aurelia/c6-stu`: W1 (Major), W2 to W10, the draft's visibilitychange case, the capturable URLs below. Code review ran at medium on `641466b6..HEAD`: five nits; three fixed in my files ("Choose Allow" only once the request has run 0.7 s, so a camera allowed before is not met with an Allow that never appears; one `CAPTION_VI` for both hand-ins; the portal's no-fade on a profile switch documented), two are not mine to edit (run.mjs, and the family hub's `AssignmentsList.tsx`: lines below). Suites rerun after the fixes, all green. Next, for the lead: register the new suite, type-check (watch list), shoot the URLs, integrate.

# C6 STU: the student portal, corrective round 6 (brief: R9-STUDENT.md)

Base: `641466b6` (main). Presentation and flow only. No rpc, write, storage path, upload, edge-function call, migration, calculation or permission changed: the written upload, upsert and early-bonus row, the video's uploads, writes, analysis call and tidy-up, and the thank-you insert are byte for byte as they were. Every new prop is optional; not given, a component draws as before.

## One line per finding

- **W1 (Major), the young scale in what the band's pages portal.** `BandScope` (`src/hooks/useAgeBand.tsx`) now puts the band's two attributes (`data-hec-band`, `data-hec-scale="young"`) on `<body>` as well as on its wrapper: `<body>` is the container every portal renders into (the homework sheet and dialog, the hand-in moment, the catalogue's request dialog, menus, toasts). Layout effects, so a sheet opened on the first frame is never drawn at the teen's size first; one entry per mounted scope (the newest wins) and the attributes go when the last scope unmounts (sign out, a staff page) or off the child's own pages (`banded` false: a parent's screen, /tuition, /schedule). `<html>` already carries `data-hec-theme`, so `[data-hec-theme="ivory"] [data-hec-scale="young"]` (56 px `--hec-target`, 18 px body, 22 px h2) and the `young:` / `[[data-hec-scale=young]_&]:font-bold` variants now match inside the portals with no change to their classes. A `bandAttributes()` helper gives the attributes; nothing else sets them on `<body>`. Proved by a new jsdom suite, `scripts/pgtest/student-band-portals.test.mjs` (the real AgeBandProvider, the real shadcn Sheet and Dialog, the real HandInMoment): 17 cases; on the old `useAgeBand.tsx` 7 of them fail. C5-STU.md's "56 px in the young scale" corrected (false at C5, true now).
- **W2, the task printed twice.** The rpc's `prompt` is the homework's body. `HomeworkSubmission` tells `VideoHomeworkSubmission` the task the sheet printed (`taskShown` = `homework.body`, null when it printed none); in a sheet the cue card prints the prompt only when it differs from that, and never the sheet's own title. The card keeps the words to use (headed "Words to use" when the task's words are not on it) and, for the young and early bands, Listen ("Listen to the task"), which still reads the task (`VideoRecorder` `listenText`). The Record page (no "What to do") passes nothing and is unchanged. The preview's video prompt is now the homework's body word for word, as production answers it (`c4stu.ts`).
- **W3, the thank-you toast.** No toast either way. The line that replaces the button ("You said thank you", Vietnamese through `Bi`) is in a status region that is always there, so it is announced; a refused thank-you is one line under the button (`role="alert"`, `hwd.thankFail`), and the button stays for another go (it reads "Sending…" while it is sent). Nothing covers the sheet's foot.
- **W4, "Graded" twice.** The result card keeps the medallion and the date; the badge is gone (the sheet's header badge says it).
- **W5, the graded result's Vietnamese; "Cảm ơn cô".** "Graded 1 Dec" / "Đã chấm 1/12" (or "Your teacher marked this"), "Your teacher says", "You said thank you", "What you handed in" (written result, graded result and the video's result) carry their Vietnamese for the bands that read it; a small-capitals label's Vietnamese is in its own case. `hwd.thanks` vi is "Cảm ơn thầy cô".
- **W6, a failure that contradicts itself.** The failure's body is chosen by what is there: with no writing, "The photo / file you chose is still here." (upload) and "Your photo / file is uploaded. Try again to hand it in." (save). The chosen file's chip is neutral (`border-hec-line bg-hec-sunken`, the icon ink-soft) always: "ready to send" is not a success, and leaf is for success.
- **W7, emoji as step icons.** `KID_STEPS` is ids only (`kidVideo.ts`); the recorder draws lucide `Eye`, `Video`, `Send` at 20 px in the step's own ink (ink for the current step, ink-soft for the others) and the words from `vrec.step.look / record / send`.
- **W8, words for six-year-olds reaching teenagers.** A blocked camera says "Ask a grown-up ..." only in the easy layout (the young and early bands); everyone else (and a teacher's highlight recorder) reads "Allow the camera and microphone for this site in your browser, then try again." (`vrec.cameraBlockedSelf`). The too-big line is "This video is too big (over 100 MB). Try a shorter one." and adds "You can also record it here." only where this browser can record.
- **W9, the camera request with no words.** While the camera opens, the primary reads "Opening the camera…", disabled (the Record page's "Open camera" too), and the camera box's line (now a status line) says the same; once the request has run 0.7 s (the browser is asking) the line reads "Your browser is asking to use the camera. Choose Allow." A camera allowed before opens sooner, so its child is never told to press an Allow that does not appear (code review).
- **W10, one failure look.** FailPanel's quiet "Try again" takes back its 12 px inner space (`-ml-3`), so wrapped under the note its icon and words sit on the note's icon and sentence columns. Both hand-ins' "handed in but not shown yet" read-back failures are now `FailPanel` (tone warn, inside the leaf box: the work IS handed in, so not a danger panel).
- **Draft flush suite.** `student-homework.test.mjs` stands in a `document` and covers the `visibilitychange` branch: still visible writes nothing early, hidden inside the 400 ms writes the last sentence at once, hidden with nothing pending writes nothing, unmount removes the listener.

## For the lead

- **Register the new suite** in `scripts/pgtest/run.mjs` (lead-only), next to "student homework":
  `  { name: "student band portals", file: "student-band-portals.test.mjs", migrations: [] },`
  It bundles real components with esbuild and runs them in jsdom, like `family-learning-navigation.test.mjs`.
- **Type-check watch list:** `useAgeBand.tsx` (`BandAttributes` spread on the wrapper, `useLayoutEffect`), `VideoRecorder.tsx` (`STEP_LOOK: Record<KidStep, ...>`, `Video as VideoIcon`, `KID_STEPS` now a tuple of ids), `VideoHomeworkSubmission.tsx` (`taskShown`), `HomeworkSubmission.tsx` (`failWords` third argument, `gradedOn`), `preview/visual-ux/screens/c6stu.ts` (`delete window.MediaRecorder`, `Object.defineProperty` on `navigator.mediaDevices`, `buildDb().fail`).
- **Reshoot** every student portal state that opens a dialog, sheet, menu or toast in the young and early bands: they now take the young scale (this is the fix, but it reaches beyond the homework sheet: the lessons', gallery's and catalogue's dialogs, the profile menu, any toast on a child's page).
- **PREVIEW_SCREENS.md:** add the flags `&camera=blocked|fail|ask`, `&record=no`, `&readback=fail`, `&thanks=fail`, `&drive=join` (c6stu.ts).
- **Shared files touched:** `preview/visual-ux/screens/index.ts` (one import, one spread); `src/hooks/useAgeBand.tsx` (named in the brief for W1; BandScope only, the band's rules untouched); `src/components/student/homework/homeworkLook.ts` (one exported class string, `CAPTION_VI`). No lead-only file.
- **For the family hub's owner (code review, not my file):** `src/components/student/AssignmentsList.tsx` (Aurelia FAM-HOME, the hub at `/`) prints `assignment.body` and then renders `<HomeworkSubmission>` without the task, so a video homework there still prints its task twice. `HomeworkSubmission` now takes `taskShown`; the fix is one prop on line 114's element: `taskShown={assignment.body ?? null}`. (Passing `homework={assignment}` instead would also change the early-bonus row's due-date fallback, a write path: do not.)
- **Not done, carried:** V8 (a video Try again uploads into a new folder; needs your go), S9 (the assistant button over content) and Install at 38 px (shell), the page-level `ErrorState`'s English-only Try again (the primitive is yours), m14, the answer box waiting on the video and quiz lookups.

## Capturable states (lead's preview; phone frame `phone.html?w=<w>&h=<h>&q=<url-encoded query>`)

Reduced motion forced; shoot each twice (the first cold run can be early). `drive=` presses by itself.

**W1, the young scale in the portals** (compare each with `born%3D2009`, which is unchanged)
1. `phone.html?w=375&h=812&q=screen%3Dc4stu-video%26born%3D2018` and `w=390&h=844`: the bar's X 56 x 56 px, the title bold at 22 px, the body 18 px, the step headings bold, the foot still two rows. Early: `%26born%3D2020`.
2. `phone.html?w=390&h=844&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26born%3D2018` (and `%26born%3D2020`, and `w=375&h=812`): the written sheet the same way.
3. `?screen=c4stu-video&born=2018` at 1280: the dialog at the young scale.
4. `phone.html?w=390&h=844&q=screen%3Dc4stu-video%26born%3D2018%26drive%3Dsend%26moment%3Dhold`: Pip's card, its line at the young h2.
5. `phone.html?w=390&h=844&q=screen%3Dc4stu-catalog%26born%3D2018%26drive%3Djoin`: the catalogue's request dialog at the young scale.

**W2, the task once**
6. `phone.html?w=390&h=844&q=screen%3Dc4stu-video%26born%3D2009`: "1 What to do" prints the task; under "3 Your answer" the card has no "Your video is about", only "Words to use" and the chips. `%26born%3D2018`: plus "Listen to the task / Nghe đề bài".
7. `phone.html?w=390&h=844&q=screen%3Dc4stu-record`: the Record page keeps "Your video is about" with the task (it prints no "What to do").

**W3, W4, W5, the graded result**
8. `phone.html?w=390&h=844&q=screen%3Dc5stu-thanks` (also `%26toast%3Dhold`): "Say thank you" pressed by itself; "You said thank you" in place and no toast over the foot. One "Graded" (the header); the card holds the medallion and "Graded <d MMM>".
9. `…screen%3Dc5stu-thanks%26born%3D2018`: the Vietnamese beneath every line: "Đã chấm <d/M>", "Cô/thầy nói", "Con đã nói cảm ơn", "Bài con đã nộp".
10. `…screen%3Dc5stu-thanks%26thanks%3Dfail` (and `%26born%3D2018`): "The thank you was not sent. Try again." under the button, which stays ("Say thank you / Cảm ơn thầy cô").

**W6, a failed hand-in with only a file**
11. `phone.html?w=390&h=844&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26drive%3Dsend%26upload%3Dfail`: "Your file did not upload." / "The file you chose is still here. Check the internet and try again." (the editor is empty); the file chip neutral, no leaf.

**W7, W8, W9, the recorder**
12. `phone.html?w=375&h=812&q=screen%3Dc4stu-video%26born%3D2018`: the step pills with line icons (eye, video, send), "1. Look / Xem".
13. `…screen%3Dc4stu-video%26born%3D2009%26drive%3Dcamera%26camera%3Dblocked`: "The camera is blocked. Allow the camera and microphone for this site in your browser, then try again. You can also choose a video you already made." With `%26born%3D2018`: "Ask a grown-up ..." and its Vietnamese.
14. `…screen%3Dc4stu-video%26born%3D2009%26drive%3Dcamera%26camera%3Dask`: the foot's primary "Opening the camera…", disabled; after 0.7 s the box says "Your browser is asking to use the camera. Choose Allow." (shoot after a second).
15. `…screen%3Dc4stu-video%26born%3D2009%26drive%3Dcamera%26camera%3Dfail`: "We couldn't open the camera on this device. You can also choose a video you already made."
16. `…screen%3Dc4stu-video%26drive%3Dbigvideo`: "This video is too big (over 100 MB). Try a shorter one. You can also record it here." With `%26record%3Dno`: the primary is "Choose a video" and the line stops after "Try a shorter one."

**W10, one failure look**
17. `phone.html?w=390&h=844&q=screen%3Dc4stu-catalog%26req%3Dfailed`: the note's "Try again" icon and words on the note's icon and sentence columns.
18. `phone.html?w=390&h=844&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26drive%3Dsend%26readback%3Dfail`: after the moment, the leaf "Handed in" box with the quiet note "It is handed in, but it could not be shown yet." and "Try again".
19. `phone.html?w=390&h=844&q=screen%3Dc4stu-video%26born%3D2009%26drive%3Dsend%26readback%3Dfail`: the same for a video.

## Vietnamese drafts to read (all `draft: true` in `src/lib/copy/student.ts`)

- Changed: `hwd.thanks` ("Cảm ơn thầy cô"), `vrec.tooBig`.
- New: `vrec.step.look`, `vrec.step.record`, `vrec.step.send`, `vrec.cameraBlockedSelf`, `vrec.orRecord`, `vrec.asking`, `vrec.opening`, `vrec.words`, `vrec.listenTask`, `hwd.failUploadOnlyBody`, `hwd.failUploadFileOnlyBody`, `hwd.failSaveOnlyBody`, `hwd.failSaveFileOnlyBody`.

## Suites (run directly)

- After the code review's fixes: `student-homework` 57/57 (four of them the new visibilitychange cases), `student-band-portals` 17/17 (new; 7 of its cases fail on main's `useAgeBand.tsx`, checked), `student-homework-journey` 29/29 (with its two migrations), `family-learning-navigation` PASS, `language-support-lib` 49/49 (reads `kidVideo.ts`), `navigation-reachability` 113/113 (reads the copy). Nothing was type-checked or rendered in a browser here (the brief forbids a dev server); an esbuild syntax pass of every changed file is clean.
