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

## 6. Page loads measured in a browser (1 Dec 2026, lead)

The deployed site, not the preview: only the public pages open without signing in, so these are the bare address (signed out), the sign-in page and the visitor feedback form. Headless Chrome is driven over its debugging port (`aurelia-cont-vitals.mjs`, in the lead's scratch folder on E:).

- **Each run:** a cold cache, a phone profile (390 x 844, DPR 3), CPU slowed 4x, a "Fast 3G"-like network (150 ms round trip, 1.6 Mb/s down), reduced motion.
- **Figures:** the median of 3 runs. One run differs from the next by up to about 30 %, and the PC was busy at the time, so compare rows with each other.
- **What is measured:** Web Vitals from the page's own observers, plus the JavaScript the page downloaded.
- **A correction:** a first table here measured the bare address under every label. Git Bash turned the argument `/auth` into a Windows path, so the page loaded was `/?C:/Program Files/Git/auth`. It is replaced by this one.

| Deployment | Page | FCP ms | LCP ms | CLS | TBT ms | JS loaded (kB compressed, files) |
|---|---|---|---|---|---|---|
| `c13b75c8` (https://0248473d.happy-class-mate.pages.dev) | `/` signed out | 2,324 | 4,940 | 0.000 | 2,204 | 1,784 (111) |
| | `/auth` | 2,532 | 4,740 | 0.000 | 2,403 | 957 (26) |
| | `/feedback` | 2,232 | 3,476 | 0.000 | 1,872 | 883 (15) |
| `0cce513d` (https://c368b5c7.happy-class-mate.pages.dev) | `/` signed out | 3,332 | 6,120 | 0.000 | 3,353 | 1,784 (111) |
| | `/auth` | 1,884 | 3,280 | 0.000 | 1,803 | 957 (26) |
| | `/feedback` | 2,028 | 3,804 | 0.000 | 1,873 | 883 (15) |
| main after `fefafc49` (https://happy-class-mate.pages.dev, 1 Dec) | `/` signed out | 2,368 | 5,400 | 0.000 | 2,237 | 1,892 (120) |
| | `/auth` | 2,580 | 4,236 | 0.000 | 2,176 | 1,008 (25) |
| | `/feedback` | 1,856 | 3,356 | 0.000 | 1,700 | 1,032 (26) |

Both older deployments already hold the earlier Aurelia rounds, so their shells are the same size. The comparison is with the start of this continuation, not with the site before the project.

Read plainly:

- **No layout shift anywhere.**
- **Sign-in and the feedback form show their content in 3.3 to 4.7 s** on this profile, against Google's "good" mark of 2.5 s. They download about 0.9 to 1 MB of compressed JavaScript first. Sign-in grew by about 5 % since `c13b75c8`; the feedback form by about 17 %, since it now carries the shared design primitives.
- **The bare address, signed out, was the worst page: 5 to 6 s and 1.8 to 1.9 MB in 110 to 120 files.** The home route's chunk (`pages/Index.tsx`) statically imported the old, unrouted teacher and family hubs: the calendar, the register, homework upload, the tuition card. A signed-out visitor downloaded all of it only to be sent on to sign-in, and a parent opening the school's address on a phone is exactly that visitor. **Fixed in round C4:** the hubs moved, still unrouted and kept, to `pages/legacyHubs.tsx`, and the page frame is loaded only for the role-less note. The home route's chunk went from 110 dependencies to 2 (the page and its spinner), checked in the build's preload map. The bare address should now cost about what `/auth` does; measure it again after the deploy.
- **Main-thread blocking (TBT about 2 s)** is the shell's JavaScript being parsed and run on a slowed CPU.
- **Not measured:** signed-in pages (there is no test login; this is the same gate as the signed-in run), INP (it needs real input), a real phone.
- **The preview harness's own production build is no guide:** it loads every screen's fixtures, so it measured 13 s LCP for the student home on the same profile.

**After the fix, deployed** (`b1a6ee8e`, https://abdbffd0.happy-class-mate.pages.dev, same profile, median of 3):

| Page | FCP ms | LCP ms | CLS | TBT ms | JS loaded (kB compressed, files) |
|---|---|---|---|---|---|
| `/` signed out | 2,952 | 5,484 | 0.000 | 3,008 | 1,016 (27) |
| `/auth` | 2,944 | 4,544 | 0.000 | 2,484 | 1,010 (25) |

The bare address now downloads what sign-in does: 46 % less JavaScript and 93 fewer files. In this run its paint times did not improve: the PC was running the full regression and a build at the same time, and every row here moved by up to 30 % between runs. Measure again on a quiet machine before claiming a time.

### 6.2 Checkpoint 8 (`194632c6`, local production builds, 1 Dec 2026)

R9 noted that the ledger quoted these without this file holding them. Same profile, local `vite preview` of a production build before and after the change, on a machine also running builds (so read them as a direction, not a time):

- framer-motion left the entry (it came only from one 240 ms fade in `useAgeBand`, now Web Animations); the profile picker, the announcements and the recorder's boot mount only after a first sign-in (`AfterSignIn`); the admin unlock gate loads only on an admin route. The entry went from 863 kB to 626 kB raw.
- The bare address: LCP 7.6 s to 4.2 s. Sign-in: FCP 3.6 s to 2.5 s. JavaScript before the page can run: 1,015 kB to 837 kB compressed.

### 6.3 Checkpoint 9: sign-in's own critical path (2 Dec 2026)

What changed (`KNOWN_ISSUES.md` A41):

- **No animation library on the sign-in path.** `UnderlineTabs` (every tab strip in the app, sign-in's included) moved its underline with framer-motion's shared `layoutId`; it is now a FLIP with the Web Animations API inside the same 200 ms budget, still under reduced motion and motion "off". Sign-in's one form fade is Web Animations too. The mascot on the wide brand panel (`AuthMark` -> `PipImage`, which uses framer-motion) is loaded lazily and only from `lg`, behind a box of his size, so a phone never downloads either. framer-motion now sits in its own chunk (`proxy-*.js`, 114 kB raw), off sign-in.
- **Sign-in's code downloads with the entry, not after it.** A build-only Vite plugin (`scripts/vite/preload-sign-in.mjs`) writes one inline ES5 script into `index.html`: on `/auth`, or on `/` with no saved session, it adds `<link rel="modulepreload">` for the Auth chunk and the chunks it imports that the entry does not already load (20 files in this build). Every other address is untouched. `preload-sign-in.test.mjs` (26) holds the file list, the address rule and the absence of framer-motion on the path.

Measured: the same profile (390 x 844, DPR 3, CPU 4x, 150 ms RTT, 1.6 Mb/s, reduced motion), local `vite preview` of two production builds of the same main (`641466b6`) without and with the change, served from 127.0.0.1, three runs per row, the two builds alternated twice so the machine's load falls on both (six builder agents were working at the time). Medians:

| Build | Page | FCP ms | LCP ms | CLS | TBT ms | JS loaded (kB compressed, files) |
|---|---|---|---|---|---|---|
| before, run 1 | `/auth` | 3,632 | 9,268 | 0.000 | 4,193 | 866 (24) |
| after, run 1 | `/auth` | 3,500 | 5,740 | 0.000 | 2,816 | 753 (21) |
| before, run 2 | `/auth` | 3,176 | 5,648 | 0.000 | 3,009 | 866 (24) |
| after, run 2 | `/auth` | 3,664 | 5,840 | 0.000 | 3,123 | 753 (21) |
| before, run 1 | `/` signed out | 2,604 | 5,564 | 0.000 | 2,945 | 872 (26) |
| after, run 1 | `/` signed out | 2,620 | 4,912 | 0.000 | 2,580 | 759 (23) |
| before, run 2 | `/` signed out | 3,192 | 5,784 | 0.000 | 3,603 | 872 (26) |
| after, run 2 | `/` signed out | 4,036 | 4,720 | 0.000 | 2,646 | 759 (23) |

Read plainly:

- **Certain:** 13 % less JavaScript before sign-in can run (866 -> 753 kB compressed, 24 -> 21 files), and no layout shift.
- **Likely:** the bare address paints its largest element about 0.7 to 1 s sooner. Sign-in's largest paint is no worse and once far better; the runs disagree by more than the change, so no figure is claimed.
- **Not met:** both gates (Lighthouse 90, LCP 2.5 s on a phone). The first paint itself (about 3.2 to 3.7 s here) waits for the entry (657 kB raw, about 200 kB compressed) to download and run on a slowed CPU; no preload changes that. The remaining step is the one A41 names: a sign-in that paints before the app's JavaScript (the form prerendered into `index.html` and replaced on load, held to the same copy by a test), or a much smaller entry. The entry grew from 626 to 657 kB raw since checkpoint 8 with other sessions' app-wide providers (voice points).
- **Not measured:** the deployed site with Lighthouse (no Lighthouse on this machine), a real phone.

### 6.4 Checkpoint 14: sign-in paints before the app's JavaScript (4 Dec 2026)

Why: the owner's review of checkpoint 13 measured mobile sign-in on the deployed revision at a median Lighthouse 84 and LCP 2.93 s (gates 90 and 2.5 s).

What changed (`KNOWN_ISSUES.md` A41):

- **The sign-in page is in `index.html` as HTML.** At build time `scripts/vite/prerender-sign-in.mjs` renders the real page (`src/pages/Auth.tsx`, signed out, in the Ivory scope, nothing fetched) with React's server renderer, so the first paint is the same markup, classes and words as the page. `preload-sign-in.mjs` puts it before `#root` as an inert, `aria-hidden` layer. The head script shows it only for a signed-out visitor on `/auth` or `/`, in the theme the page will choose (the stored choice, else System). The sign-in frame removes it in a layout effect, before the real page paints, so the two never show together; any other page, anyone signed in, the error and offline screens, and a 15-second safety timer also remove it. A render failure leaves the build as it was. CSP hash updated.
- **Less work at startup.** A CPU profile of `/auth` at 4x CPU found two costs in the entry that sign-in never needs: `soundManager` created a Web Audio context when it loaded (about 250 ms; now on the first sound, which only plays after a tap) and `useAgeBand` asked dayjs for Hanoi's date with `.tz()`, which loads the time-zone data (about 130 ms; Hanoi is UTC+7 all year, so it is the clock plus seven hours).
- **The school mark** on the front door and system screens is a 180 x 159 WebP (15 KB) instead of the 480 x 424 PNG (60 KB) fetched before the first paint.

`scripts/pgtest/sign-in-first-paint.test.mjs` (48) holds the render, the layer, the script's rule and theme, the removal, and the three startup items.

Visual check (`aurelia-cont-scratch/c15-shell-shot.mjs`: the HTML layer alone with every script blocked, then the real page): identical at 390 x 844 light and dark, and at 1280 x 800, where the wide panel's mascot box is empty in both until Pip's own chunk arrives.

Measured locally (production builds of `c1858bff` before and `852eac7b` after, `vite preview`, 127.0.0.1, the two builds alternated, the full regression suite running on the same PC):

| Build | Page | FCP ms | LCP ms | CLS | TBT ms |
|---|---|---|---|---|---|
| before, run 1 | `/auth` | 1,184 | 2,204 | 0.000 | 995 |
| after, run 1 | `/auth` | 1,284 | 1,284 | 0.000 | 555 |
| before, run 2 | `/auth` | 1,544 | 2,604 | 0.000 | 1,056 |
| after, run 2 | `/auth` | 908 | 908 | 0.000 | 523 |
| before, run 1 | `/` signed out | 1,288 | 2,588 | 0.000 | 1,115 |
| after, run 1 | `/` signed out | 784 | 992 | 0.000 | 748 |
| before, run 2 | `/` signed out | 1,068 | 2,108 | 0.000 | 923 |
| after, run 2 | `/` signed out | 708 | 904 | 0.000 | 599 |

(Same profile as 6.3: 390 x 844, DPR 3, CPU 4x, 150 ms RTT, 1.6 Mb/s; medians of three loads per row. These absolute figures are lower than 6.3's because the PC was less loaded; read the rows in pairs.)

Lighthouse 12.8.2, mobile, default simulated throttling, performance only, same two local builds alternated (3 runs each): before 60 / 57 / 59, after 82 / 82 / 82. TBT 1,044-1,207 ms before, 75-106 ms after. The simulated FCP and LCP stay near 3.1 and 3.8 s on this local server although the first paint is observed at 331 ms: Lighthouse's model counts every request that started before the first paint (the entry and sign-in's 20 preloaded chunks), and `vite preview` speaks HTTP/1.1, which it models as six connections with a round trip each. The deployed site speaks HTTP/2, so the gate is judged on the deployed revision below.

Deployed `5a2b1c8b` (https://e1305c9d.happy-class-mate.pages.dev/auth; Lighthouse 12.8.2 mobile, signed out, alternated with the revision live before it, `0da176e1`, on the same PC):

| Revision | Runs: score (LCP ms) | Median score | Median LCP |
|---|---|---|---|
| `0da176e1` (checkpoint 13) | 56 (4,131), 46 (5,711), 63 (3,555) | 56 | 4,131 ms |
| `5a2b1c8b` (checkpoint 14) | 80 (3,939), 90 (2,803), 89 (2,789), 100 (1,464), 79 (4,013) | 89 | 2,803 ms |

Read plainly:

- **Certain:** the first paint no longer waits for the app's JavaScript (observed 331 ms on the local server; the HTML layer alone is the whole sign-in page). No layout shift. The audio context and the time-zone lookup are gone from startup (CPU profile).
- **Not met:** the gates, on this PC (median 89, LCP 2.80 s). This PC also scores the revision the owner measured at 84 / 2.93 s as 56 / 4.13 s, so it is the harsher of the two. Section 6.5 is the next step.
- **Not certain:** a person who taps the form in the second or two before the app has run gets no response (the layer is inert); the real page takes its place the moment the app is running. Decision 23 in `HANDOFF.md`. (Checkpoint 15, 6.5: the copy can be typed in, and a press of Sign in is kept.)
- **Not measured:** a real phone; signed-in pages (no staging login).

### 6.5 Checkpoint 15: the app's code starts once the sign-in screen is on screen (4 Dec 2026)

Why the deployed runs of 6.4 spread from 1.46 to 4.01 s: Lighthouse's model (Lantern) estimates LCP from every request that FINISHED before the largest paint it observed in its own fast load, whatever the request's priority. In the runs where the app's entry (200 kB compressed) and sign-in's 20 chunks finished before the HTML layer was painted, the estimate waited for all of them (about 4 s); where the paint came first, it scored 100. A low fetch priority on the entry and the preloads (tried first) made no difference locally (83 to 85), for that reason.

What changed (`KNOWN_ISSUES.md` A41):

- **The entry is 4 kB.** `src/main.tsx` keeps only the stylesheet (so index.html links it and the layer is styled before any JavaScript) and imports the app itself; the app is `src/boot.tsx` (what the entry did before).
- **On the sign-in screen the app waits for it to be on screen.** `afterFirstPaint` (`src/lib/firstPaint.ts`) waits for the browser's own first-contentful-paint report (it comes once the frame is presented; a frame callback came about 100 ms too early and the files still finished first), then preloads the app's file, then sign-in's chunks (on the bare address also its Index page), and imports the app. Without paint timing: the next frame. A tab in the background: a 1-second timer.
- **The sign-in screen can be typed in before the app is there.** Measured first without this (the "first version" rows below): the screen painted 0.3 s sooner but the form worked 1.4 s later on the slowed profile, because the app's 200 kB file started last, behind sign-in's 20 small chunks and the icons. So the HTML copy is no longer inert: its fields, labels, links and Sign in take taps (`index.css`); its form is a plain block (with no JavaScript, Enter in a form would reload the page and lose what was typed); its other buttons are out of the tab order and marked unavailable (`prerender-sign-in.mjs`). The entry remembers a press of Sign in, or Enter in a field (not while an input method composes a word), and shows the button busy. When the real page mounts, the cursor moves to the same field, what was typed fills its fields in the same commit, and a remembered press sends the form once, through its own submit and its checks. Every other way the copy goes (another page, anyone signed in, the error and offline screens) keeps nothing. And the app's file is now preloaded before sign-in's chunks.
- **Everywhere else nothing waits.** The head script, now placed before the entry and the stylesheet (after a stylesheet a browser runs an inline script only once the sheet has arrived), preloads the app at once (`hec-app-preload`), as the old entry's own tag fetched it; on `/auth` with a saved session also sign-in's chunks. CSP hash updated.
- **The service worker** is registered on the load event as before; when the app arrives after that event (the sign-in screen), 5 seconds later, because its install downloads about 200 kB (the shell's icons and `index.html`) and on a 1.6 Mb/s line that slowed the bare address by about a second.

`sign-in-first-paint.test.mjs` (98; the typing cases run the real module against the real copy in jsdom) and `preload-sign-in.test.mjs` (53) hold the entry, the wait (paint report, frame, background tab, already painted), the order of the preloads, which parts of the copy work, what carries over and when, the lists the build writes and the script's rule for every address.

Lighthouse 12.8.2 mobile on local production builds (`vite preview`, 5 runs each):

| Build | Scores | Median | LCP ms (range) | TBT ms (range) |
|---|---|---|---|---|
| checkpoint 14 + the low-priority hint | 85, 83, 84 | 84 | 3,676 to 3,803 | about 50 |
| first version (`561ea11c`: the app after the paint) | 91, 92, 91, 98, 96 | 92 | 2,189 to 2,232 | 77 to 321 |
| this change (the copy can be typed in, the app's file first) | 98, 97, 95, 98, 97 | 97 | 2,171 to 2,245 | 72 to 179 |

The cost Lighthouse sees: the app's start-up work now runs after the first paint, so it counts as blocking time (it ran before the paint, uncounted, before).

A slowed phone profile (390 x 844, DPR 3, CPU 4x, 150 ms RTT, 1.6 Mb/s; one load per build, alternated, so both see the same load on the PC; medians of 5 loads). "Screen" is the first contentful paint; "app" is the moment the real page has replaced the copy. Before this change a field took typing only at "app"; now it does at "screen".

| Address | Build | Screen (FCP) ms | Real page ms | LCP ms |
|---|---|---|---|---|
| `/auth` | checkpoint 14 + the low-priority hint | 1,124 | 3,438 | 1,308 |
| `/auth` | this change | 1,180 | 5,110 | 1,180 |
| `/` signed out | checkpoint 14 + the low-priority hint | 1,328 | 3,670 | 1,328 |
| `/` signed out | this change | 1,032 | 4,471 | 1,032 |

(Local builds, measured 10 s after the load event; one load of `/` with this change had not been replaced by then and is counted as the longest.)

The same profile on Cloudflare, the bare address `/` signed out, alternated with checkpoint 14 (15 loads each, a timeline every 250 ms, 25 s after the load event; `c17-diag4.mjs`): every load of both builds reached sign-in. Median first paint 1,268 ms (checkpoint 14: 1,428); median real page 4,690 ms (checkpoint 14: 4,118). Three loads of each build took 12 to 18 s: in each, the connection to Cloudflare stalled for 11 to 14 s (with this change the app's file or every file waited; with checkpoint 14 its 200 kB entry, or an icon while its start-up check waited). An earlier probe that stopped 10 s after the load event read two such loads as "never replaced"; with 25 s they finish. The 15 s guard (the copy is taken away, keeping what was typed) is unchanged.

Typing on the copy, driven in headless Chrome on the same profile (`aurelia-cont-scratch/c17-typing.mjs`; every supabase.co request answered on the PC, so nothing reached the school's sign-in): the copy painted at 1.27 s; the email and password were typed into it by 1.34 s and Sign in pressed at 1.38 s (the button showed busy, the address stayed /auth); the real page arrived at 3.97 s with both fields filled, sent exactly one sign-in with them, and showed the wrong-password message with both fields kept. Enter instead of the press: the same, with the cursor kept in the password field. Typed with no press: both fields carried, the cursor in the password field, nothing sent.

Deployed `e8309358` (https://35a5d4ae.happy-class-mate.pages.dev, 4 Dec 2026; Lighthouse 12.8.2 mobile, default simulated throttling, performance only, signed out, each run alternated with checkpoint 14 `5a2b1c8b` on the same PC):

| Address | Revision | Runs: score (LCP ms) | Median score | Median LCP |
|---|---|---|---|---|
| `/auth` | `5a2b1c8b` (checkpoint 14) | 75 (3,913), 73 (4,202), 78 (4,189), 90 (2,777), 87 (2,823) | 78 | 3,913 ms |
| `/auth` | `e8309358` (checkpoint 15) | 96 (1,742), 93 (2,409), 96 (2,113), 89 (2,457), 93 (2,454) | **93** | **2,409 ms** |
| `/` signed out | `5a2b1c8b` | 74 (4,324), 75 (4,311), 79 (4,149) | 75 | 4,311 ms |
| `/` signed out | `e8309358` | 96 (1,471), 83 (2,590), 94 (2,279) | 94 | 2,279 ms |

Read plainly:

- **Met on the deploy:** the sign-in page, median 93 and LCP 2.41 s (every run 2.46 s or less; one run scored 89). The bare address: median 94, LCP 2.28 s (3 runs; one 83 / 2.59 s, with 500 ms of blocking time).
- **Compared at the same hour:** checkpoint 14 scored a median 78, LCP 3.91 s (89 / 2.80 s when measured alone on its own day), so this PC was harsher today and the pairs are the comparison.
- **The cost:** on a slow line the real page replaces the copy later than before (the table above); meanwhile the copy takes typing, the cursor and a press of Sign in.
- **Not measured:** a real phone; the owner's own Lighthouse; signed-in pages (no staging login).
