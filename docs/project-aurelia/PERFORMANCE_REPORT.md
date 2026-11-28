# Performance report

What was measured: the production build's output, before and after this project, on the same machine with the same command. What was not: anything in a running browser. No Lighthouse, no Web Vitals, no frame rates, no real phone, no slow network. So this report can say how much code a page must download, and cannot say how the pages feel.

## 1. The build

`node node_modules/vite/bin/vite.js build` (the site's own config), 30 Nov 2026:

| | Before (`a553c4d7`) | After (`d6a3f30e`) |
|---|---|---|
| Result | built in 1 min 48 s | built in 1 min 51 s, 6,318 modules |
| JavaScript files | 312 | 341 |
| All JavaScript | 19,670 kB | 20,192 kB (+2.7 %) |
| Main stylesheet | 236 kB (39 kB gzipped) | 236 kB (40 kB gzipped) |
| Fonts added | - | six Newsreader files, 217 kB in all; a browser fetches only the ones a page's text needs |

This is the first production build of the branch. It finished without errors. It gave one new warning, an ambiguous Tailwind class in `fx/Pressable.tsx`, which is fixed (commit `b948e73e`). Vite's standing warning about chunks over 500 kB is the same before and after (the flipbook lesson decks, the document engine, the admin page, the entry).

Most of the 20 MB is `TeacherBooks` (the lesson decks, 12 MB), which only a teacher opening Flipbooks downloads. It is unchanged by this project.

## 2. What a page must download before it can run

For each page: its own chunk plus everything that chunk imports statically, not counting what the app shell already loaded. Dynamic imports (dialogs, charts opened later) are not counted. Sizes in kB, gzipped in brackets. Measured by a script over both builds' output.

| | Before | After | Change (gzipped) |
|---|---|---|---|
| App shell (every visit, every role) | 730 (228) | 845 (260) | +32 kB, +14 % |
| Sign-in | 55 (20) | 27 (11) | -9 kB |
| Claim access | 5 (3) | 13 (5) | +2 kB |
| Student home | 1,094 (333) | 1,122 (344) | +11 kB, +3 % |
| Family home | 336 (108) | 370 (116) | +8 kB, +7 % |
| Teacher home | 734 (241) | 810 (267) | +26 kB, +11 % |
| Admin (home and its tabs) | 1,927 (573) | 2,110 (630) | +57 kB, +10 % |
| Teacher attendance page | 545 (174) | 630 (202) | +28 kB, +16 % |
| Student homework | 415 (138) | 464 (155) | +17 kB, +12 % |
| Tuition | 420 (137) | 483 (158) | +21 kB, +15 % |
| Students list | 402 (128) | 463 (149) | +21 kB, +16 % |
| Student profile (admin) | 1,338 (416) | 1,375 (434) | +18 kB, +4 % |
| Class workspace | 726 (243) | 813 (270) | +27 kB, +11 % |
| Schedule | 557 (179) | 631 (203) | +24 kB, +13 % |
| Lesson report page | 530 (173) | 667 (218) | +45 kB, +26 % |
| Teacher assignments | 470 (155) | 534 (176) | +21 kB, +13 % |

Read plainly: **the project made every signed-in page a little heavier, typically 10 to 15 % more JavaScript, and the shell 14 % heavier.** It did not make any page lighter except sign-in. On a phone on a slow connection that is a cost, and it was not a goal of the redesign to add it.

Where the growth comes from (read from the source, not profiled):

- The shell now carries the bilingual text of the sign-in screens, the family pages and the student pages (`src/lib/copy/auth.ts`, `family.ts`, `student.ts`: about 96 kB of source), because the loader, the offline and error screens and the child picker, which are part of the shell, import those whole modules for a few lines each.
- Every rebuilt page now imports the shared primitives (`src/components/aurelia`), the motion kit and its own bilingual text. The chart library is NOT part of that: checked on both builds, a page without a chart does not load it, before or after (the primitives' chart frame is dropped by the bundler where it is unused).
- The lesson report page gained the workspace (recording, transcript, who spoke, processing): new function, +45 kB.

One cheap reduction is known and not yet done: give the shell's own strings (loader, offline, error, child picker) a small module of their own, so the shell stops carrying the sign-in, family and student text. It is the lead's to do after the last corrective round merges, and the table will be re-measured then.

## 3. Reads (from code, by the reviewers)

Each review rates Performance from the code. What they found:

- Several pages read the same thing twice (today's lessons on the teacher home and the attendance page; the lesson report body). The teacher pair now share one cache entry; the report body is still read twice.
- The student home made the same homework request twice; it now makes it once.
- The admin home works out overdue balances in the browser from every past bill, and three of its reads had no paging (`KNOWN_ISSUES.md` A15, A26). Paging is being added; a correct overdue figure needs one server read.
- No review found a new unbounded loop, a polling timer or an effect without cleanup.

## 4. Motion cost

Motion uses `transform` and `opacity` only, by rule of the motion system, and every animated component has a reduced path. That is read from code and from the builders' and reviewers' notes. No frame rate was measured and no animation was watched in a browser.

## 5. Not done

- No Lighthouse or Web Vitals run on any page.
- No measurement on a phone, on a slow network or with a cold cache.
- No profile of rendering or memory.
- No check of how long the preview's pages take to load beyond noticing that, on this PC under heavy load, a home page took over 15 seconds to appear in a phone-sized view. That says more about the machine at that moment than about the pages, and is not a measurement.
