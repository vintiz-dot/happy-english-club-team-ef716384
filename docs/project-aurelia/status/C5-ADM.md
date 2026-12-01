Where I am / next step: done. Every item of the C5 ADM brief is written and committed on `aurelia/c5-adm`; code review (medium, on this branch's diff) run and its findings fixed or explained (below). Suites run here: schedule-grid-c5adm 39/39 (new), register-draft 96/96, teacher-pages-c1 81/81, admin-balances 60/60, navigation-reachability 113/113, money-write-paths 20/20, reception-music 64/64. Not run: `scripts/finance-reception-navigation.test.mjs` (bundles with esbuild; its tablist name changed with R3). Nothing type-checked or rendered (shared PC). Next: the lead type-checks, registers the new suite in `run.mjs`, captures the URLs below and integrates.

## Code review (medium) findings

- Fixed: the Next lessons sheet now follows the refreshed row (it kept the row as pressed); a request with no date is listed last (it sorted first and took the filled button); the suite's path in `gridLayout.ts`'s header; the Today button's motion comment now says what the code does (smooth only at "full", as the Schedule's "Go to Sync lessons").
- Explained, not changed: `openingScrollTop` judges the cue at the 8 px opening on purpose (a lesson ending in the 20 px between the two openings would get a cue over a box at 8 px; the 28 px gap never covers one, at a cost of at most 20 px), and counts every day shown (a phone scrolls sideways to the others).
- For the lead: register `schedule-grid-c5adm.test.mjs` in `scripts/pgtest/run.mjs`.

# C5 ADM: the administrator portal and the class page's lesson block, corrective round 5

Brief: `docs/project-aurelia/reviews/R8-ADMIN.md` (Major S3, Minors S4-S8, H5, H6, P3, P4, R2, R3, the capture gaps) and `R8-TEACHER.md` (Major N1, and R7 N6's timer, which lives in the grid). Presentation and flow only: no rpc, write, calculation, permission or edge-function change. One read widened: the class page's Next lessons selects the columns the register sheet needs (`notes, class_id, teacher_id, classes(id, name)`, the day lists' own, same table and rows).

## Major S3: today's lessons on the Schedule's first screen at 1024 (`calendar/TimeGridView.tsx`, `PremiumCalendar.tsx`, `CalendarFilters.tsx`, `lib/gridLayout.ts`, `lib/lessonCount.ts`)

What moved, from the top, at 1024 (content 672 px wide):
- **Dates and view switch share one row** below 1280: the period's label is a size smaller (`text-hec-h3`, h2 from 1280) and each view button 10 px narrower (`px-2 gap-1.5`). Worked from R8's capture: dates group 377 px became about 352, the switch 335 about 295, together about 655 of 672. The words stay on the buttons (S7: an icon alone means another view on the class page). The day view's long label ("Wednesday 30 September 2026") still wraps to two rows there.
- **The filters are one row** below 1280: the four state chips fold into one "State" list beside Class and Teacher (the same popover, each state's dot), and the quiet disabled "No register waiting" is drawn from 1280 only (a folded calendar already left it out). A waiting register's chip and the wrong-length chip stay in the open. From 1280 everything is as before.
- **The drag hint joins the count line**: "Drag a lesson to move it" below 1280, the rest of the sentence from 1280.
- **The key is one line where it fits**: "Numbered boxes:" beside the names (it was a title line, then the names), wrapping between entries; the list keeps its name "Class names for the numbered boxes" and each entry says its number to a screen reader.
- **The day row is about 20 to 36 px shorter**: the day and the date share a line ("TUE 1", wrapping under each other only in a column too narrow for both), then the count.
- **The grid opens AT the first lesson**, 8 px under the day row, not 30 minutes above it (`openingScrollTop`). A lesson on another day already running at that time, started up to 30 minutes earlier, pulls the opening up to its start (so it does not open cut across its name); when some day will show its "↑ earlier" cue, the gap is 28 px so the cue does not cover a box at the top.
- **The box's floor is 240 px** (was 288, which alone ran the box past a 768 px window); the key's arrival re-fits the box in the same commit (it was a frame later).
- **Fewer numbers**: the state icons float in the box's top-right corner and the name flows round them, so it has the whole width on every line but the first (it shared a row with the icons: a one-lane "Starters" at 1024 had 46 of its 52 px and went to a number).

Expected at 1024 x 768 on `c5adm-schedule-week-2` (from the code, not rendered): controls end about y 435, the grid card's top about 447, key about 459-519, day row about 519-600, today's first lesson (17:30-19:00) about y 628-724. At 1280 x 800 the lesson is about y 600-700.

Kept from C4: names whole or numbered (no truncate, no ellipsis; the suite checks), each box exactly as tall as its lesson, the accessible name starting with what the box shows.

## Minors in the grid

- **S4** a box's content starts at its top (`flex flex-col justify-start` on the button: a button centres its content).
- **S5** at the tightest step ONE glyph, the most urgent (cancelled, then wrong length, then the state's own: `tightGlyph`), the rest in the accessible name; the marker packs a two-digit number (`px-0.5 tracking-tighter`). Worked: a 24 px lane leaves about 17 px; "12" is now about 15 px, the glyph wraps under it, 16 + 1 + 12 = 29 px in a 30 px box.
- **S6** the day row's count is two parts kept whole while they fit ("2 lessons" / "(1 cancelled)", each an inline block, `dayCountParts`); the dot of "· 2 marked" ends the part before it, so a wrapped line starts "2 marked".
- **S7** the class page's view buttons use the Schedule's icons (List = `List`, Month = `Grid3X3`; `admin/class/ClassCalendarEnhanced.tsx`).
- **S8** every class of the period has its number, in the order of its first lesson (`classNumbers`), whether or not its box is short; the key lists only those shown as numbers, so a key may read ②, ③. "1" is the same class at every width.
- **R7-TEACHER N6** (carried in R8-TEACHER, in the grid): where the calendar offers no "wrong length" chip (a teacher on a class page), the box says no wrong length either (no timer, amber time or "+15 min"); on a class page a short box keeps the times line before the teacher's name.

## Major N1: the class page's Next lessons (`teacher/ClassLessonsBlock.tsx`)

- Its read is keyed `[DAY_LESSONS_KEY, "class-next", classId, today]`, so the register's save (and its teacher swap, cancel and move) refresh it: the row says "Lesson held" with the toast.
- "Mark attendance" / "Check marks" open the same register sheet in place (`AttendanceDrawer`, default toast), not the attendance page; focus returns to the button. The read selects the day lists' columns for the sheet (above).

## H6 and H5: the admin home

- `AttendanceDrawer.tsx` (invalidations only): the save, the teacher swap (and its pay check) and a cancelled or moved lesson invalidate `["today-agenda"]`.
- `admin/tabs/OverviewTab.tsx`: below 1280 the header's "3 lessons today" is a button that brings Today into view (at once at reduced motion or "off") and focuses its heading; from 1280, where Today is beside the decisions, plain text. Today's section has `id="today"`.

## P2, P3, P4: the student profile (`student/StudentOverviewTab.tsx`)

- P2: in each class, this child's terms come first (session rate, discount, dates), then the class's facts, so the rate is on the profile's first screen.
- P4: three columns from 1280 (four of about 127 px broke a teacher's name); the label is "Session rate" in every case and "(class fee)" sits after the amount, as the Ended table says it.
- P3: an ended enrolment's fee says "class fee now" (with an own rate: "this child's own rate; class fee now …"): `classes.session_rate_vnd` is today's fee. The profile holds no fee history to show the fee charged then (`class_fee_history` is read only by the class page's fee history, outside `types.ts`); left as words.

## Other R8-ADMIN Minors in my files

- **R2** Enrolment requests are shown longest-waiting first, so the one filled "Approve and enrol" is that request's; the count line says "the one waiting longest first" (`admin/EnrollmentRequestsManager.tsx`, sorted on screen; the read is unchanged).
- **R3** Reception's tablist is named "Reception TV", as its title; `scripts/finance-reception-navigation.test.mjs` reads the new name (intentional change; that test bundles with esbuild and was not run here).
- **Not mine, left:** H7 (single payment dialogs), N6 and the phone top bar (shell), `StatusBadge`'s 18-character rule (shared primitive), the reachability `sub=users` case, `RowItem` state, `listUsers`, payroll on every home arrival, `src/lib/date.ts`.

## Capture URLs (no click; `preview/visual-ux/screens/c5adm.ts`, registered in `screens/index.ts`)

Base `http://localhost:8091/?screen=<id>`, reduced motion, light.

| Screen | Sizes | What it shows |
|---|---|---|
| `c5adm-schedule-week-2` | 1024 x 768, 1024 x 900, 1280 x 800, 1440 x 900 | S3: dates and view switch on one row, filters one row, today's 17:30 lessons on the first screen; S4 numbers at a box's top; S6 "2 lessons" / "(1 cancelled)" |
| `c5adm-schedule-week-3` | 1024 x 768, 1440 x 900 (and 1280) | S5: Saturday 18:00 three lanes, at 1024 a number and one glyph each, nothing clipped; S8 the same class keeps its number at both widths |
| `c5adm-schedule-day-3` | 1280 x 900 (and 1024) | the three overlapping 18:00 lessons in the day view, opening at 18:00 (only those three on that Saturday) |
| `c5adm-home-today` | 1024 x 768, 1024 x 900 | H4/H5: the home scrolled (by the harness, once the page settles) to Today under the decisions: time column, the long Vietnamese name wrapping, "Register not taken" on one line |
| `c5adm-student-own-rate` | 1280 x 900, 1024 x 768, 390 | P2: "Session rate 250.000 ₫ (this child's own rate; class fee …)", brought to the middle of the screen |
| `c5adm-student-class-fee` | 1280 x 900; `&to=ended` | P2 "Session rate 300.000 ₫ (class fee)"; with `&to=ended` the Ended table, "class fee now" under the amount (P3) |
| `c5adm-student-free-place` | 1280 x 900, 390; `&to=ended` | "Free place (this child's own rate; class fee …)"; Ended: "280.000 ₫" / "this child's own rate; class fee now …" |
| `c5adm-class-next-saved` | 1280 x 900, 390 | N1: the teacher's class page; the harness presses Next lessons' "Mark attendance" (the sheet opens in place), then "Save the register": toast "Register saved · Sunflowers (Tue/Thu evening) …" and the row above reads "Lesson held". `&autosave=0` stops with the sheet open |

## Suites

- New: `scripts/pgtest/schedule-grid-c5adm.test.mjs` (38 cases: the grid rules, pure, and this round's source checks). Needs a line in `scripts/pgtest/run.mjs` (lead's file): `{ name: "schedule grid c5adm", file: "schedule-grid-c5adm.test.mjs", migrations: [] }`.

## New strings (admin pages are English only; Vietnamese drafts for review)

| English | Vietnamese draft |
|---|---|
| Numbered boxes: | Các ô đánh số: |
| State (filter) | Trạng thái |
| Drag a lesson to move it | Kéo buổi học để dời |
| class fee now | học phí lớp hiện nay |
| …, the one waiting longest first. | …, yêu cầu chờ lâu nhất ở đầu. |
