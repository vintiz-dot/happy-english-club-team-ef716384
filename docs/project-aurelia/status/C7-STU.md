Where I am / next step: done and committed on `aurelia/c7-stu` (base `208b345d`). X1 (Major) and X2 to X7 fixed; section 7's states each have their own `?screen=` id with every flag implied (`preview/visual-ux/screens/c7stu.ts`). Diff reviewed hunk by hunk; suites run directly, all green; parse check clean on every changed file. Next, for the lead: type-check (watch list below), shoot the URLs below, add the PREVIEW_SCREENS row, integrate. No lead-only file was touched and none needs a change.

# C7 STU: the student portal, corrective round 7 (brief: R10-STUDENT.md)

Presentation and flow only. No rpc, write, storage path, upload, edge-function call, migration, calculation or permission changed; nothing is awarded from the browser. Every new prop is optional; not given, a component draws as before.

## One line per finding

- **X1 (Major), the moments under the assistant's bubble.** `RewardMoment` (the grade moment and the level-up moment) is portalled to `<body>` at `z-[110]`, like the hand-in moment, instead of an inline `fixed z-50` layer that the bubble (z-50, later in the page) sat on. `<body>` carries the band's attributes since C6, so the young scale still applies (suite-checked). While a moment is up it marks `<body>` with `data-hec-moment="open"` (new `src/lib/momentOnBody.ts`: one count per open moment, a layout effect, removed on close and on unmount; never the value "hand-in", so the hand-in card's own selectors still find the card); `HandInMoment` marks it too while `show`. `AssistantLauncher` (edited for this one purpose, as the brief allows) reads the attribute (`useMomentOnBody`: its own notify plus a MutationObserver on `<body>`) and hides the bubble and an open panel (class `hidden`, not unmounted, so a conversation is kept); Escape is the moment's while one is up. Focus, keys, scrim and card are unchanged.
- **X2, the grade moment's second voice.** Title and class one line, the "·" bound to the title by a no-break space (never starts a line); the date a line of its own: "Graded 1 Dec", and "Đã chấm 1/12" beneath for the bands that read Vietnamese (the sheet's own `d MMM` / `d/M`); the teacher's words headed "Your teacher says" / "Cô/thầy nói" with `CAPTION_VI` (the sheet's label), no longer "Your teacher wrote: / CÔ/THẦY VIẾT:".
- **X3, "practise and record" with no recorder.** Where `canRecordHere()` is false the idle camera box shows the upload mark and `vrec.noRecorder` ("This browser cannot record. Make your video with the camera app, then choose it here.", a status line), and the easy layout's middle pill reads "2. Choose" with the upload mark (`vrec.step.choose`).
- **X4, Listen two steps below the task.** For the young and early bands (the recorder's own rule: `band` early or young), `HomeworkDetailDialog`'s "What to do" carries "Listen to the task / Nghe đề bài" right under the task, for every homework (written or video), 56 px in the young scale, shown only where the browser can speak and folded away with the task once graded; it reads the task's text (HTML decoded by DOMParser). The sheet tells the answer box (`taskListen`, new optional prop on `HomeworkSubmission` and `VideoHomeworkSubmission`), and the recorder then has no Listen when its cue card does not print the task either (a cue card that prints a different prompt keeps its "Listen", which reads that card). The family hub (`AssignmentsList`) passes nothing and is unchanged.
- **X5, a box inside a box.** `FailPanel` has `bare` (warn tone only): no border, tint or padding; its icon sits in a 20 px column so the sentence starts where the leaf box's "Handed in" line does; Try again stays the quiet text button; still `role="alert"`. Used for both read-back notes (written and video).
- **X6, the catalogue's request dialog.** It opens with focus on Cancel (the safe action; `onOpenAutoFocus` prevented), so no keyboard rises over "Send request" for the optional message; the description's Vietnamese is beneath in the small caption (`viClassName="mt-1 text-hec-caption"`).
- **X7, the centred Vietnamese under "Choose a video".** The recorder's `label()` takes an `align`; the pinned secondary is `end` (`items-end text-right`), so "Chọn video" ends on the same right edge as "Choose a video". Every other recorder label stays centred.
- **Nits.** `hwd.thankSent` and `grade.wrote` (now unused) removed from the copy. Not done: the preview's video homework body ("Do the pages in your book ...") under the title "Say hello to your class (video)": it is `fixtures.ts`' shared default body and c4stu's prompt is pinned to it word for word (R9 W2), so changing it means editing the shared fixture; left for the lead.

## Capturable states (section 7): one id each, no flag to add, nothing pressed by hand

`preview/visual-ux/screens/c7stu.ts`, registered FIRST in `screens/index.ts` (on purpose: for its own ids it writes the flags into the preview's `params` before c4stu, c5stu and c6stu read theirs as they load; a flag given in the link still wins, e.g. `&born=2020` for the early band). The one flag read before it can run (fakeFiles' `&upload`) is stood in for in c7stu itself. Checked with a scratch esbuild + jsdom load of the preview's fake client as the app loads it: born, camera stand-in, MediaRecorder removed, the upload stand-in, the grade-new fixture and the thank-you's seen record all land for these ids. The pages press what a child would within the first seconds (C5's drivers, 300 ms polls), so the lead's 30 s virtual-time budget is ample; reduced motion forced as usual.

Phone frame: `phone.html?w=<w>&h=<h>&q=<url-encoded query>`; teen ids at 390 x 844, `-young` ids at 375 x 812 (either works at both).

| What | `?screen=` | Shows |
|---|---|---|
| camera asking, teen | `c7stu-camera-ask` | the foot's primary "Opening the camera…", disabled; the box "Your browser is asking to use the camera. Choose Allow." (after 0.7 s) |
| camera asking, young | `c7stu-camera-ask-young` | the same with the Vietnamese beneath (the pills stay on "1. Look" until the camera is on) |
| camera blocked, teen | `c7stu-camera-blocked` | the danger line under the camera: "The camera is blocked. Allow the camera and microphone for this site in your browser, then try again. You can also choose a video you already made." |
| camera blocked, young | `c7stu-camera-blocked-young` | "... Ask a grown-up to allow ..." with the Vietnamese beneath |
| camera failed, teen | `c7stu-camera-fail` | "We couldn't open the camera on this device. You can also choose a video you already made." |
| camera failed, young | `c7stu-camera-fail-young` | the same with the Vietnamese |
| no recorder, teen | `c7stu-no-recorder` | primary "Choose a video"; the box's upload mark and "This browser cannot record. Make your video with the camera app, then choose it here." (X3) |
| no recorder, young | `c7stu-no-recorder-young` | the same, the pills "1. Look / 2. Choose / 3. Send" (X3) |
| read-back failed, written | `c7stu-readback-fail` | after the hand-in moment: the leaf "Handed in" box with the BARE note "It is handed in, but it could not be shown yet." and Try again (X5) |
| read-back failed, video | `c7stu-readback-fail-video` | the same for a video |
| refused thank-you, teen | `c7stu-thanks-fail` | the graded sheet: "Say thank you" pressed and refused, "The thank you was not sent. Try again." under the button, which stays; one "Graded"; the app's toaster mounted and empty (no grade moment: the screen marks it seen) |
| refused thank-you, young | `c7stu-thanks-fail-young` | the same with every Vietnamese line ("Đã chấm d/M", "Cô/thầy nói", "Cảm ơn thầy cô") |
| young hand-in moment | `c7stu-handin-young` | Pip's card "Sent to your teacher! / Đã gửi cho cô/thầy!" held up at the young scale, over the written sheet |
| grade moment, young | `c7stu-grade-young` | the moment above everything, no assistant bubble on "Close / Đóng" (X1); the date line "Graded <d MMM>" / "Đã chấm <d/M>", "Your teacher says / Cô/thầy nói" (X2) |
| grade moment, teen | `c7stu-grade-teen` | the teen's Seal moment, no bubble, the date on its own line |
| upload failure, written (a file only) | `c7stu-upload-fail` | "Your file did not upload." / "The file you chose is still here. Check the internet and try again."; the chip neutral; the primary "Try again" |
| upload failure, video | `c7stu-upload-fail-video` | the calm failure panel, "Try again" at the foot |
| catalogue's request dialog | `c7stu-catalog-join`, `c7stu-catalog-join-young` | focus ring on Cancel, not on the message box (X6); the description's Vietnamese in the caption beneath |

Also, with existing ids (first paint, no flag beyond these): the level-up moment over the young home `screen=student-home&level=up&born=2018` (X1: no bubble on it); X4's Listen under "What to do" `screen=c4stu-video&born=2018` and `screen=student-homework&homework=hw-soon&born=2018`; X7 at the foot `screen=c4stu-video&born=2018` at 375.

For `docs/project-aurelia/PREVIEW_SCREENS.md` (a shared doc, not edited here), one row:

```
| `c7stu-*` (19 ids, C7 STU) | student | as the base screen | none needed (each id implies its flags; `&born=` still wins) | `student/*`, `video-homework/*`, `chat/AssistantLauncher.tsx` | R10-STUDENT section 7: camera ask / blocked / failed (teen, young), no recorder, read-back failed (written, video), refused thank-you, young hand-in moment, grade moment (young, teen), upload failure (written, video), the catalogue's dialog. List: `status/C7-STU.md`; `screens/c7stu.ts` |
```

## Type-check watch list (lead)

- `src/components/student/RewardMoment.tsx`: `return createPortal(<motion.div ...>, document.body)` from a component typed by inference (ReactPortal is a ReactNode); `useLayoutEffect(() => markMomentOnBody(), [])` returns the cleanup.
- `src/components/student/HandInMoment.tsx`: `useLayoutEffect(() => (show ? markMomentOnBody() : undefined), [show])`.
- `src/components/chat/AssistantLauncher.tsx`: `useMomentOnBody()` before the early returns.
- `src/components/student/HomeworkDetailDialog.tsx`: `taskWords()` (DOMParser), `useAgeBand().band`, `taskListen` prop.
- `src/components/video-homework/VideoRecorder.tsx`: `label(k, vars, viClass, align)`; `STEP_CHOOSE`.
- `preview/visual-ux/screens/c7stu.ts`: `files.upload = async (_bucket: string, path: string) => { throw ... }` (fewer parameters than the fake's method, returns `Promise<never>`); `import { SCREENS } from "./index"` (a cycle on purpose: read only inside `build`).

## Vietnamese drafts to read (`draft: true` in `src/lib/copy/student.ts`)

- New: `vrec.noRecorder` ("Trình duyệt này không quay video được. Con hãy quay bằng ứng dụng máy ảnh, rồi chọn video ở đây."), `vrec.step.choose` ("Chọn").
- Removed (unused): `hwd.thankSent`, `grade.wrote`.

## Suites (run directly)

- `student-band-portals` 36/36: 19 new cases for X1 (the moment on `<body>` at `z-[110]`, still at the young scale, `<body>` marked, the real AssistantLauncher's bubble hidden while up and back after, Close focused inside; the hand-in moment marks it too and its card stays what `[data-hec-moment="hand-in"]` finds; nothing left after an unmount) and X2 (title and class one line with the bound separator, the date line with "1/12", "Your teacher says"). Six of them fail on main's RewardMoment / HandInMoment / AssistantLauncher (checked by putting the old files back for one run).
- `student-homework` 57/57, `student-homework-journey` 29/29 (with its two migrations), `family-learning-navigation` PASS, `navigation-reachability` 115/115, `language-support-lib` 49/49, `schedule-grid-c6adm` 68/68 (reads screens/index.ts), `finance-reception-navigation` 2/2 (`node --test`; bundles the whole preview fake, so it loads c7stu with another screen: no effect).
- Parse check (`c10-parse-check.mjs`) clean on every changed .ts/.tsx/.mjs. Nothing type-checked or rendered in a browser here (the brief forbids it).

## Files

New: `src/lib/momentOnBody.ts`, `preview/visual-ux/screens/c7stu.ts`, this file. Changed: `src/components/student/{RewardMoment,HandInMoment,GradeMoment,HomeworkDetailDialog,HomeworkSubmission,ClassCatalog}.tsx`, `src/components/student/homework/FailPanel.tsx`, `src/components/video-homework/{VideoRecorder,VideoHomeworkSubmission}.tsx`, `src/components/chat/AssistantLauncher.tsx` (X1 only), `src/lib/copy/student.ts`, `preview/visual-ux/screens/index.ts` (one import, one spread), `scripts/pgtest/student-band-portals.test.mjs`. No lead-only file.
