Where I am / next step: every item of the C4 TCH brief is done and committed on `aurelia/c4-tch`; code review (medium) run and fixed; `register-draft` 95/95, `teacher-pages-c1` 81/81, `teacher-payroll-totals` 20/20, `navigation-reachability` 113/113. Not type-checked, not rendered (no tsc, vite or browser on this machine; every changed file was syntax-checked with an esbuild transform). Next: the lead type-checks, runs the URLs below at 390 and 1280 px with reduced motion, and answers "Needs the lead".

# C4 TCH: the teacher portal, R7-TEACHER's findings

Branch `aurelia/c4-tch`. Presentation and flow only: no rpc, write, argument, calculation, permission or edge function changed. The register keeps `mark-attendance`, the attendance-proof refusals and the TA restrictions.

## 1. N3: a register saved from a calendar or the classroom tools says so

- `AttendanceDrawer` takes `confirm?: "toast" | "row"` (default `"toast"`). In `onSuccess` (so only after the server answered) a save that took every mark and was not partly kept shows one quiet sonner toast, `Register saved · <class> <start>`. Failure is unchanged: the marks stay, the toast and the status line say it, the button reads Try again.
- `TeacherAttendance` passes `confirm="row"`: its rows say "Saved at HH:MM", so no second confirmation. The calendars (`GlobalCalendar`, `ClassCalendarEnhanced`) and `AttendanceTool` are unchanged files and get the default, the toast.
- R7 N8 done: `saveAndSeal` is now `save`, `saveAllAttendance` returns nothing, the Seal comments are corrected.
- `register-draft.test.mjs`: the case "no toast while the sheet is open" was replaced (intentional): it now asserts the toast text, that it fires only in `onSuccess`, that the attendance page is the one `confirm="row"`, and that a sheet closed mid-save still gets it. The text "Register saved" is a retired word in that suite for a ROW state, so the toast's fallback without a lesson says "Attendance saved".

## 2. The classroom-tools button (`ClassroomToolsLauncher.tsx`)

The rule (one sentence): **the button is a small edge tab, it rises above any bottom bar, slides up off any link or control, and peeks from the edge on money pages; it never moves while a dialog is open, and the keyboard always brings it fully back.**

- Shape: a 32 x 56 px tab flush to the right edge (was a 56 px round button 16 to 24 px in). The page keeps a 16 px side gutter, so the tab overlaps the page by about the gutter. Timer and noise badges sit to its left, as before in meaning.
- Bars: `measurePlace` hit-tests the bottom edge (centre and right) and takes any `position: fixed | sticky` ancestor hugging the bottom (at least half the screen wide, at most 40 % high) as a bar; the tab lifts by that bar's height. A page can also mark a bar `data-tools-clear`. This is the phone approval bar on the lesson report, a Save bar, or a family bottom bar.
- Controls: five points up the tab at two x positions are hit-tested for a link, button, field, summary or role=button/link/tab/menuitem/switch/checkbox/radio. If one is under the tab it tries four places 72 px higher in turn; if none is clear it peeks (14 px visible) rather than cover one.
- Money pages (`/teacher/payroll`, `/tuition`, `/admin?tab=finance|payroll|reports|tuition`): the tab peeks at EVERY width (it was phone only), and comes out on hover, focus, or while a timer, alarm or noise meter is live.
- Motion: transform only, 140 ms, none at reduced motion or Off. Measured on route change (150, 700 and 1600 ms after), resize, 160 ms after scrolling stops, and every 1.5 s. Never while a modal dialog is open. Below md the old scroll tuck stays.
- Reachable in class: the tab is visible at every width, never off-screen except during a phone scroll down (as before), and a ringing alarm still turns it into the stop button.
- Not run in a browser. Pages to check, by URL, are in section 6: teacher home (`c1-home`), attendance (`c1-attendance`), finance summary (`fin-periods`), the lesson report with its approval bar (`c4-tools-bar` at 390), teacher payroll (`c1-teacher-payroll`). Family tuition (`family-tuition`) is a family page: families never mount the launcher (only teacher and admin do), so there is nothing to cover there; the admin's own tuition screen (`admin-tuition`) is the money page of that kind.

## 3. Major 3: the class page's first screen shows each lesson's time

- New `src/components/teacher/ClassLessonsBlock.tsx`, first thing in the class page's Calendar tab: "Next lessons", up to six from today, each row `Today | 17:30 – 18:30 | state | Mark attendance`. Read only (one `sessions` read for this class; the state is the day's `lessonState`, the link the day's `registerHref`, shown only when the register can be opened). Loading, failed (Try again), none and rows are all drawn; a cancelled lesson stays, worded as cancelled. At 390 the rows are one column; the week grid sits below it.
- I did NOT touch `TimeGridView.tsx` / `PremiumCalendar.tsx` (the calendar's blocks, N6): they are the Schedule's, shared with the admin portal and owned elsewhere. N6's other half, the amber timer icon drawn for a teacher, is therefore left (see "Left").

## 4. The rest of R7-TEACHER's Minors in teacher files

| Finding | State | Where / reason |
|---|---|---|
| R6 Minor 1 / R7 N4 launcher covers content | fixed | section 2 |
| R6 Minor 2 failed read focuses a ringed title | fixed | the title never draws a ring; Try again takes the focus on open and when the read fails later (`AttendanceDrawer`) |
| R6 Minor 3 untouched first row drawn as current | fixed | `has-[:focus-visible]` replaces `focus-within` on the row |
| R6 Minor 4 home count | was fixed in C3 | |
| R6 Minor 5 "To grade 0" above a listed video | fixed | To grade lists written work first, then the videos under "For the video review (n)"; the chip counts exactly the cards above it (`HomeworkGradingList`) |
| R6 Minor 6 "Clear the link" | fixed | `PageContext` never says it; Journal "Show every class", Leaderboard "Use my usual class", Vocabulary audit "Use my first class" (those two show one class at a time, so "every class" would be false) |
| R6 Minor 7 crumb "Teacher > Classes" goes home | left | `src/lib/breadcrumbs.ts`: navigation and breadcrumbs are the lead's |
| R6 Minor 8 stale comment | fixed | `TeacherDashboard.tsx` |
| R6 Minor 9 Smart upload / Vocabulary audit linked from nowhere with a class | fixed | the class page's Materials tab links both with `?class=` |
| R6 Minor 10 leaderboard's class is page state | fixed | picked class written to `?class=` (lesson link dropped), Back and reload keep it |
| R6 Minor 11 proof lock breaks short names | fixed | the lock sits inline after the last word (`whitespace-nowrap`), no column |
| R6 Minor 12 outcome per tab | fixed | `bindOutcomesTo(userId)` in `registerDraft.ts` (additive), called from `useRegisterNotes`: a person leaving, or replaced by another, clears the outcomes; a person arriving (session still loading) keeps them. New cases in `register-draft.test.mjs` |
| R6 Minor 13 list says "oldest first" always | fixed | `orderWords` |
| R6 Minor 14 graded card exit animates layout | fixed | opacity and x only |
| R6 Minor 15 draft row; count vs server; two time formats | partly | the kept-marks row says one short sentence ("Kept on this device."); the day's rows write a range with a dash like the hero. LEFT: the row's count is still this device's, not checked against the server before the sheet opens (needs a read per row; the sheet already corrects it on open) |
| R7 N1 home "Projected" prints 0 | already fixed on this branch's base | the page reads `projectedTotal != null`; a source assertion is added to `teacher-pages-c1.test.mjs` (no `?? 0` on earned, projected or still-to-come) |
| R7 N7 "Figure unavailable" | home half fixed | the home says "Figure unavailable" like the payroll page. LEFT: the payroll page's h1-sized words and Lost Income's dash are `TeacherPayroll.tsx`, owned by the lead |
| R7 N9 wraps and orphans on the home | fixed (code) | hero buttons equal-width cells from sm (`LessonActions` stretch), the four links a 2 x 2 grid below 2xl, `text-pretty` on the Needs-you lines |
| R7 N10 two hairlines on a failed read | fixed | an empty list draws no hairlines |
| R7 N5 Install control | left | `PWAInstallButton.tsx`: the lead |
| R7 N6 timer icon on the class calendar's blocks | left | calendar files are not mine (see section 3) |
| R7 `journal_collaboration` bell lands on a bare Journal | left | `NotificationBell.tsx` is navigation (the lead) |

## 5. Fixture N2 (the home says "No homework waiting")

- `c1tchday.ts`: every `homework_submissions` row now carries its nested `homeworks` object (`id`, `title`, `class_id`, `submission_type`, `classes.name`) and `students.full_name`, as PostgREST nests them.
- `fakeSupabase.ts`: `.or(expr, { referencedTable | foreignTable })` used to be ignored. It now narrows the embedded row the fixture carries (array or object, keeping the parent only when the embed was declared `!inner`, or not declared). A row with NO such embed is left alone, as before, and the column check on the parent is skipped for it. Additive and minimal; the only caller in `src` is the home's counted read, so no other screen changes.
- Expected on `c1-home`: "3 homework submissions to grade" (three written, ungraded; one graded text and two videos excluded) and "2 video submissions" in the video line.

## 6. Capturable states: URLs (all in `preview/visual-ux/screens/c4tch.ts`, registered in `index.ts` by an import line and a spread line)

Base: `http://localhost:8091/?screen=<id>`. At 390: `http://localhost:8091/phone.html?w=390&h=844&q=screen%3D<id>`. Reduced motion. Add `&reset=1` the first time in a tab, `&autosave=0` to leave a register unpressed.

| URL | What it shows |
|---|---|
| `?screen=c4-register-slow&reset=1` | the finished register opens with two kept marks; the harness presses "Save the register" for you; the sheet shows "Saving", after 3 s "Still saving" (the fake answers at 6 s) |
| `?screen=c4-register-saved&reset=1` | the same, answered at once: the sheet closes and the queue row says "Saved at HH:MM" (confirm "row", no toast) |
| `?screen=c4-register-failed&reset=1` | the fake answers 503: the sheet stays, marks kept, "Not saved" with the reason, button "Try again", error toast |
| `?screen=c4-register-saved-toast&reset=1` | the class page's calendar; the harness opens the Sunflowers lesson and presses Save: the toast "Register saved · Sunflowers (Tue/Thu evening) HH:MM" (sonner is mounted by the screen: the preview only mounts the dialog toaster) |
| `?screen=c4-class` (and the 390 URL) | the class page with "Next lessons" and the times first |
| `?screen=c4-tools-bar` at 390 | the lesson report with its phone approval bar; the tools tab sits above it |
| `?screen=c4-home-grading` | the home with "3 homework submissions to grade" |
| existing: `c1-home`, `c1-attendance`, `fin-periods`, `c1-teacher-payroll`, `admin-tuition` | the other pages of the launcher check, at 390, 768 and 1280 |

The register at 1280 (`?screen=c1-register`), blank in R7's capture: I read `TeacherAttendance` (opens the drawer from `?session=` once today's read answers), `AttendanceDrawer` (title rendered unconditionally; no lazy boundary; first focus on a mark or the title) and `ui/sheet.tsx` (no opacity gate; the panel's size, 672 px, is exactly the x 608 to 1280 R7 saw). I found no code path that renders the panel and not its content, and nothing in the fixture explains it, so I could not name a cause by reading; I changed nothing for it. The one reading that fits the panel being at its final place but unpainted is a frame taken before the first paint of the sheet's content under the forced-reduced-motion stylesheet. Wait for the title "Mark attendance" before the shot (`c4-register-*` screens do press only after the Save button is on screen, so those shots are of a drawn sheet). If `c1-register` is blank again at 1280 after the wait, it is a real blocker and the lead should send me the console output (`window.__errs`).

## Needs the lead

1. Register `C4_TCH_SCREENS` (done in `index.ts`: two lines, an import and a spread) and add the seven screens to `docs/project-aurelia/PREVIEW_SCREENS.md` (I did not edit that shared file).
2. Type-check (`tsc -p tsconfig.app.json`) and run the URLs above. The launcher is the least certain part: it measures the real page, so check it at 390, 768 and 1280 on the home, the attendance page, the lesson report and a money page, and watch it for jitter. If it misbehaves the whole mechanism is `measurePlace` plus three lines (`place`, `peek`, `transform`).
3. Lead-owned items listed as left: breadcrumbs (R6 Minor 7), the Install control (N5), the bell's `journal_collaboration` link, `TeacherPayroll.tsx` N7, and the calendar's timer icon (N6).
4. `NotificationBell`, `breadcrumbs` and the payroll page were not touched.
