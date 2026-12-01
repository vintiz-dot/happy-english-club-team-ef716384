Where I am / next step: done and committed on `aurelia/c8-stu` (base `58633df9`). Y1 (Major) and Y2 to Y5 fixed; R11 section 7's three missing states made capturable, one of them by fixing a real app bug (the homework sheet was rebuilt when the list read failed after a hand-in). Diff reviewed; suites run directly, all green; parse check clean on every changed file. Next, for the lead: type-check (watch list below), shoot the URLs below, add the PREVIEW_SCREENS row, integrate. No lead-only file was touched and none needs a change.

# C8 STU: the student portal, corrective round 8 (brief: R11-STUDENT.md)

Presentation and flow only. No rpc, write, storage path, upload, edge-function call, migration, calculation or permission changed. Every new prop or field is optional.

## One line per finding

- **Y1 (Major), the grade moment could push Close off the screen.** `RewardMoment` (the grade and level moments): the layer is `fixed inset-0` capped at `max-h-[100dvh]` (the screen as it is now, browser bars taken off), padded clear of the notch and the home bar (`pt/pb-[max(1rem,env(safe-area-inset-*))]`), a column that can scroll as a last resort (the card centred by `m-auto`, so its top is never cut off above the screen). The card is a column capped at the layer (`max-h-full`): its words (Pip or the Seal, the grade, the teacher's comment, "1 more homework was marked") are a `min-h-0 flex-1 overflow-y-auto` part, and its buttons ("See it", "Close / Đóng") sit in a foot that never scrolls, so Close is always on the screen and keeps the focus as before. The foot shows a hairline only while the words scroll (the border is always 1 px; only its colour changes), and then the words take a place in the focus ring so a keyboard can read to the end. On a screen 740 px tall or less Pip is 88 px (else 168 early, 112 young). `GradeMoment`: a comment of more than 160 characters or four lines starts folded to four lines (`line-clamp-4`) with "Read all / Đọc hết" (44 / 56 px, `aria-expanded`, `aria-controls`), which opens it in place ("Show less / Thu gọn"); a folded comment that turns out to fit once drawn loses the button. "See it" still opens the homework with the whole comment. Close's Vietnamese is now in the on-action ink (it was ink-soft on the dark button).
- **Y2, the camera box promised practice over a red "blocked".** When the line under the camera is the camera's own (`vrec.cameraBlocked`, `vrec.cameraBlockedSelf`, `vrec.cameraFailed`, also as the second sentence of a too-short take), the idle box shows the `CameraOff` mark and "The camera is off." / "Máy quay đang tắt." (new `vrec.cameraOff`, still the `role="status"` line); a new request clears it and the box says "Opening the camera…" again.
- **Y3, Listen went on reading.** `HomeworkDetailDialog` stops the voice when its homework goes (`useEffect(() => () => stopSpeaking(), [homework.id])`: the sheet closes, or "Next homework" swaps it). The recorder stops it when it goes, only if its own Listen spoke. New `stopSpeaking()` in `src/lib/video/kidVideo.ts`.
- **Y4, the young sheet's header was English only.** New `src/components/student/homework/StateWords.tsx`: `BadgeWords` (the badge's Vietnamese under its English inside the pill: "To do / Cần làm", "Graded / Đã chấm", "Due tomorrow / Hạn ngày mai") and `DateWords` (the date line's Vietnamese beneath in the caption, the date in the result card's own form: "Due Sun 29 Nov / Hạn nộp 29/11", "Set 26 Nov / Giao ngày 26/11"). Only for the bands that read Vietnamese (`beneath`); otherwise exactly the English words as before. Used by the sheet's header and the list's card (`HomeworkCard`). `dateLine` (homeworkLook.ts) carries an optional `viVars`; new `shortDateVi`. The badge passes `nowrap` explicitly (every state word is short, so each line is kept whole, as the plain English label always was).
- **Y5, single words alone on a last line.** `text-balance` on the grade moment's title-and-class line ("(Mon/Wed)") and the camera box's line ("Allow."), `text-pretty` on the teacher's comment and the camera's alert lines, the catalogue's request description `text-pretty` ("con.") and its label `text-balance` ("empty)"). The request description is now English in ink over the soft Vietnamese caption (R11 2.5: the two read as one block).
- **R11 section 7, readback-fail-390 showed the sheet before the hand-in: an app bug, not the capture.** When the hand-in's refetch of the list failed, `HomeworkView` drew its failed page, a shorter list of siblings (no grade moment, no tabs), and React met the sheet at another place: it took it down and built a new one. The hand-in's state was gone, so the child saw an empty form and "Write my answer", as if nothing had been handed in, instead of "It is handed in, but it could not be shown yet." with Try again. The sheet now has a key (`key="homework-sheet"`), so it is the same sheet in every state of the page (suite-checked, and the case fails on main's HomeworkView). The video read-back worked because only the video read failed, not the list.

## Capturable states: the exact URLs

Phone frame: `phone.html?w=<w>&h=<h>&q=<url-encoded query>`. Reduced motion forced as usual. Every id below brings its own flags (`preview/visual-ux/screens/c8stu.ts`, imported FIRST by `c7stu.ts`, so `screens/index.ts` is unchanged); a flag in the link wins (`&born=`, `&theme=dark`). Checked with a scratch esbuild + jsdom load of the preview's fake client in the app's import order: born, the long comment (398 characters), the second marked homework, `&text=200` (root font 200 %), `&drive=recorder` with `&record=no` all land for these ids.

| What | URL | Shows |
|---|---|---|
| Y1, young, short phone | `phone.html?w=375&h=667&q=screen%3Dc8stu-grade-long` | the young moment, Pip 88 px, the comment folded to four lines with "Read all / Đọc hết", "See it" and "Close / Đóng" in the foot, on the screen |
| Y1, young, tall phone | `phone.html?w=375&h=812&q=screen%3Dc8stu-grade-long` | the same with Pip 112 px |
| Y1, comment opened | `phone.html?w=375&h=667&q=screen%3Dc8stu-grade-long-open` | "Read all" pressed by the page: the whole comment, the words scrolling under the foot's hairline, Close still in view |
| Y1, early band, two marked | `phone.html?w=375&h=812&q=screen%3Dc8stu-grade-long-early` and `...w=375&h=667...` | Pip 168 px (88 px on the short phone), the long comment, "1 more homework was marked." |
| Y1, teen | `phone.html?w=390&h=844&q=screen%3Dc8stu-grade-long-teen` | the Seal moment with the long comment |
| Y1, 200 % text | `phone.html?w=375&h=812&q=screen%3Dc8stu-grade-long-200`, `phone.html?w=390&h=844&q=screen%3Dc8stu-grade-long-teen-200` | every rem doubled (WCAG 1.4.4): the words scroll, Close in the foot |
| Y1, 200 % browser zoom | `phone.html?w=195&h=422&q=screen%3Dc8stu-grade-long-teen` | the CSS viewport a 390 x 844 phone has at 200 % zoom (shoot with a device scale factor of 2 if the tool has one) |
| Y1, laptop at 200 % text | `/?screen=c8stu-grade-long-teen-200` at 1280 x 800 | the teen card on a laptop at 200 % text |
| Y1, dark | `phone.html?w=375&h=667&q=screen%3Dc8stu-grade-long%26theme%3Ddark` | the moment portalled to `<body>` in the dark tokens (R11 section 7: dark never checked) |
| Y2, blocked | `phone.html?w=390&h=844&q=screen%3Dc7stu-camera-blocked`, `phone.html?w=375&h=812&q=screen%3Dc7stu-camera-blocked-young` | the box: camera-off mark, "The camera is off." (young: with "Máy quay đang tắt."); the red line under it says why |
| Y2, failed (young was never shot) | `phone.html?w=390&h=844&q=screen%3Dc7stu-camera-fail`, `phone.html?w=375&h=812&q=screen%3Dc7stu-camera-fail-young` | the same for "We couldn't open the camera on this device." |
| Y5, "Allow." | `phone.html?w=390&h=844&q=screen%3Dc7stu-camera-ask` | the box's asking line balanced |
| Y5, "(Mon/Wed)" | `phone.html?w=375&h=812&q=screen%3Dc7stu-grade-young` | the title-and-class line balanced |
| Y5, catalogue | `phone.html?w=390&h=844&q=screen%3Dc7stu-catalog-join`, `phone.html?w=375&h=812&q=screen%3Dc7stu-catalog-join-young` | the description and the label without a lone last word; English in ink over the soft Vietnamese |
| Y4, young sheet header | `phone.html?w=375&h=812&q=screen%3Dc7stu-thanks-fail-young` (Graded / Đã chấm), `phone.html?w=375&h=812&q=screen%3Dstudent-homework%26homework%3Dhw-soon%26born%3D2018` (Due tomorrow / Hạn ngày mai, "Due <day>" / "Hạn nộp d/M") | the badge and the date line in both languages (the preview's homework has no `created_at`, so its "Set" line is not drawn; the suite holds "Set 26 Nov / Giao ngày 26/11") |
| Y4, young list cards | `phone.html?w=375&h=812&q=screen%3Dstudent-homework%26born%3D2018` | each card's badge and date line with their Vietnamese |
| read-back failed, written | `phone.html?w=390&h=844&q=screen%3Dc7stu-readback-fail` | the hand-in (the page presses it), then the list read fails: the leaf "Handed in" box with the bare note "It is handed in, but it could not be shown yet." and Try again (no longer the empty form: see the app fix above) |
| no recorder (X3), teen | `phone.html?w=390&h=844&q=screen%3Dc7stu-no-recorder` | the page scrolls the recorder to the top of the sheet: the box's upload mark and "This browser cannot record. ..." |
| no recorder (X3), young | `phone.html?w=375&h=812&q=screen%3Dc7stu-no-recorder-young` | the pills "1. Look / 2. Choose / 3. Send" (upload mark in the middle one), the words to use and the box, all in view |

Y3 is a voice: not capturable; the suite holds it.

New preview flags (any screen): `&text=<percent>` (root font size), `&drive=readall` (presses the grade moment's "Read all"), `&drive=recorder` (scrolls the sheet's recorder to its top on six ticks, about 2 s). `c7stu-no-recorder[-young]` now imply `&drive=recorder`.

For `docs/project-aurelia/PREVIEW_SCREENS.md` (a shared doc, not edited here), one row:

```
| `c8stu-*` (6 ids, C8 STU) | student | /student/assignments | none needed (each id implies its flags; `&born=`, `&theme=` still win) | `student/RewardMoment.tsx`, `student/GradeMoment.tsx` | R11-STUDENT Y1: the grade moment with a 400-character comment (young, opened, early with two marked, teen, 200 % text young and teen). Flags `&text=`, `&drive=readall`, `&drive=recorder`. List: `status/C8-STU.md`; `screens/c8stu.ts` |
```

## Type-check watch list (lead)

- `src/components/student/RewardMoment.tsx`: `useShortScreen()` (matchMedia, `found` narrowed from `MediaQueryList | null`); the layout effect with a `ResizeObserver` (guarded); `tabIndex={scrolls ? 0 : undefined}`.
- `src/components/student/GradeMoment.tsx`: `useLayoutEffect` returning nothing in one branch; `useId` for `aria-controls`.
- `src/components/student/HomeworkDetailDialog.tsx`: `const setOn = ((): LineSpec | null => {...})()`; `useEffect(() => () => stopSpeaking(), [homework.id])`; `StatusBadge` children a component (`BadgeWords`) with `nowrap`.
- `src/components/student/homework/homeworkLook.ts`: `LineSpec.viVars?` (optional, every caller compiles).
- `src/components/video-homework/VideoRecorder.tsx`: `CAMERA_DOWN: Set<StudentCopyKey>`; `const BoxIcon = ... ? Upload : ... ? CameraOff : Camera` rendered as `<BoxIcon />`.
- `preview/visual-ux/screens/c8stu.ts`: imports `STUDENT_ID` from `../fixtures` (a cycle, read only inside `build`).

## Vietnamese drafts to read (`draft: true` in `src/lib/copy/student.ts`)

- New: `grade.readAll` "Đọc hết", `grade.readLess` "Thu gọn", `vrec.cameraOff` "Máy quay đang tắt."
- Reused for the first time in the sheet's header and the cards: `hwl.badge.todo` / `.handed` / `.graded`, `next.dueToday`, `next.dueTomorrow`, `next.due` ("Hạn nộp {date}"), `hwd.set` ("Giao ngày {date}"), `hwl.handedOn`, `hwl.gradedOn`, each with a `d/M` date.

## Suites (run directly)

- `student-band-portals` 83/83 (47 new): Y1 (the layer's cap and safe areas, the card a capped column, the words the scrolling part, Close and See it in the foot outside it, Close focused, the fold and Read all / Show less with their Vietnamese and `aria-*`, no fold for a short comment, the hairline and the focus ring when the words overflow, Tab from Close to the words, Pip 112 / 168 / 88 by band and screen height); Y2 (the real VideoRecorder refused the camera: the camera-off mark and line, no "practise", the line balanced); Y3 (the real sheet's Listen reads the task's words; Next homework and closing stop the voice; the recorder stops it only if it spoke); Y4 (the young header's badge, due date and set date with their Vietnamese; the teen's English only); the sheet kept when the list read fails (the real HomeworkView: one build of the sheet through success, failure and Try again). Put main's five files back for one run: 31 of the new cases fail there, including "the SAME sheet stays".
- `student-homework` 57/57, `student-homework-journey` 29/29 (with its two migrations), `family-learning-navigation` PASS, `navigation-reachability` 115/115, `language-support-lib` 49/49 (reads kidVideo.ts), `schedule-grid-c6adm` 63/63 (reads screens/index.ts), `finance-reception-navigation` 2/2 (`node --test`; bundles the whole preview fake, so it loads c8stu through c7stu).
- Parse check (`c10-parse-check.mjs`) clean on every changed .ts/.tsx/.mjs. Nothing type-checked or rendered in a browser here (the brief forbids it).

## Not done, or for others

- Code nits from R11, not scored: one store for "a moment is up" (momentGate and momentOnBody) left as it is (AssistantLauncher's side is the shell's); the no-recorder box is still not a button itself (the foot's primary is "Choose a video"); the toaster nit is moot (the lead moved toasts to the top in `58633df9`).
- Carried, not touched: V8, S9 at rest, Install at 38 px, m14 and the rest of R11's carried list.

## Files

New: `src/components/student/homework/StateWords.tsx`, `preview/visual-ux/screens/c8stu.ts`, this file. Changed: `src/components/student/{RewardMoment,GradeMoment,HomeworkDetailDialog,ClassCatalog}.tsx`, `src/components/student/homework/{HomeworkView,HomeworkCard}.tsx`, `src/components/student/homework/homeworkLook.ts`, `src/components/video-homework/VideoRecorder.tsx`, `src/lib/video/kidVideo.ts`, `src/lib/copy/student.ts`, `preview/visual-ux/screens/c7stu.ts` (one import, one spread), `scripts/pgtest/student-band-portals.test.mjs`. No lead-only file.
