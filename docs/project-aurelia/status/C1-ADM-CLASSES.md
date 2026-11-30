Where I am / next step: all findings 1-8 and the code-review fixes committed on `aurelia/c1-adm-classes` (base `0cce513d`), written, not type-checked or rendered (shared-PC rule). Next: the lead applies "Needs the lead" 1 (ClassesDirectory query props: the branch type-checks without it, but the directory search reaches the address only with it) and 2 (preview registration), type-checks, and runs the e2e recipe below.

# C1 ADM-CLASSES: class workspace, School Schedule, session dialogs

Suites run here (pure, no migrations): `node scripts/pgtest/money-write-paths.test.mjs` 20/20, `node scripts/pgtest/navigation-reachability.test.mjs` 113/113. Nothing else was run (no tsc, vite, bun, run.mjs).

Code review (`code-review medium`) found five; all handled: (1) `ClassesList` passed props `ClassesDirectory` does not have yet -> now passed by a spread, so the file type-checks before and after the lead's edit; (2) a cancelled lesson opened on the Schedule showed "could not open" after a reload when the one-row read answered first -> that read now honours a lesson opened here; (3) the Schedule calendar read `view`/`date` only at mount -> on the Schedule the address is now the one truth for both (Back, Forward and the menu link can never disagree with it); (4) `showRegisterChip={false}` is not passed by TeacherAttendance -> Needs the lead 3 (not my file); (5) a class-page `?session=` link to a lesson outside the month vanished silently -> it now says "That lesson is not in {month} for this class, so it was not opened". Also: a double press on a lesson adds one history entry, not two.

## What changed, finding by finding

| # | Finding (confirmed in code first) | Change | Files |
|---|---|---|---|
| 1 | Past lessons dimmed as a whole: `statusTreatment` gave held `opacity-60 saturate-50`, cancelled `opacity-55`, holiday `opacity-70` on the whole chip, text included | A lesson that is over takes a `past` look instead: `bg-hec-sunken`, `border-hec-line`, name in `text-hec-ink-soft` (ink-soft on sunken is one of the text pairs `scripts/design-tokens-check.mjs` holds at 4.5:1 in both themes); no opacity anywhere. The class keeps its colour rail. The state is also an icon beside the name (the Schedule key's own: tick = Lesson held, ban = Cancelled, sun = Holiday, triangle = Register not marked) and a word in the accessible name; cancelled stays struck through (`decoration-hec-danger`), and a phone's time-only month chip strikes its time. Rings moved to hec tokens (`ring-hec-warn`, `ring-hec-brass/40`). A wrong-length lesson now shows the "wrong length" filter's own timer icon (the triangle is the register's). The list view (Agenda) lost its emoji: each lesson has a `StatusBadge` (icon + word) and the past surfaces at full ink-soft contrast | `src/lib/classColors.ts`, `calendar/TimeGridView.tsx`, `calendar/MonthView.tsx`, `calendar/AgendaView.tsx`, `calendar/lib/calendarStatus.ts` (`STATUS_ICON`, `STATUS_TONE`) |
| 2 | The time axis starts an hour before the earliest lesson of the WEEK (a Saturday 09:00 class), and the page scrolled, so weekday evening lessons were below the fold; the teacher class calendar the same (R1 m6) | The week/day grid is its own scroll box (`max-h-[max(26rem,70vh)]`, both ways on a phone) with the day row sticky on top and the hours sticky on the left. It opens 30 minutes above today's first lesson when today is on screen and has one, else above the first lesson shown (`openingMinutes`); a phone also opens at today's column (as before). Once per period and size: a refetch, a filter, the minute tick or the person's own scrolling never moves it. Instant, no animation. Applies wherever `GlobalCalendar` is used (Schedule, teacher class page, teacher attendance, teacher profile schedule) | `calendar/TimeGridView.tsx`, `calendar/lib/calendarStatus.ts` |
| 3 | Period, view, date (Schedule), month / view / status (class Calendar tab) and the directory search lived only in `useState`; a lesson was not a history entry, so Back from an open lesson left the page | Schedule: `?view=` and `?date=` (left out for today), written with replace; a clicked lesson is pushed as `?session=<id>` with history state, so Back closes it and keeps the period, Forward / a reload / Back from the lesson report reopens it, and the sheet's own close is that Back (unless a link in the sheet already moved on). The first read now asks for the dates actually shown (`openingState`, shared by calendar and fetcher). Class Calendar tab: `?month=YYYY-MM`, `?view=month`, `?status=`, `?session=` the same way (the child search stays off the address: no child's name in a URL). Directory: `?q=` (replace; local value so typing never waits for the router). Visible "← Back to Classes" above the class title goes to the list as it was last left in this tab (the list remembers its address in sessionStorage `hec.classes.directory`, guarded; fallback `/admin?tab=classes`; a `returnTo` history state wins when a link brings one). Archive / delete return there too. Old URLs open exactly as before | `pages/Schedule.tsx`, `schedule/GlobalCalendar.tsx`, `calendar/PremiumCalendar.tsx`, `calendar/lib/useCalendarView.ts`, `calendar/lib/searchState.ts` (new), `admin/class/ClassCalendarEnhanced.tsx`, `pages/ClassDetail.tsx`, `admin/ClassesList.tsx`, `admin/class/returnPath.ts` (new) |
| 4 | Roster and Enrolment changes: the class page gave no way to the school-wide workflow, and Enrolment changes gave no way back | The Enrolments tab opens with one sentence saying what it is (who is in this class now; enrol here or change one child from their row) and what Enrolment changes is for (one child with a discount or chosen days; see and end enrolments across every class), and an "Open Enrolment changes" button that carries the way back (history state). Enrolment changes shows "← Back to {class name}" (or "← Back to Classes" from the directory's own link), and "View classes" opens the list as last left. Its description now says where a class's roster is | `pages/ClassDetail.tsx`, `pages/Classes.tsx`, `admin/tabs/ClassesTab.tsx` |
| 5 | `admin/class/SessionDetailDrawer.tsx:269` linked `/class-report/:id` | Links `/teacher/lesson-report/:id` (the redirect's target; same route guard `["teacher","admin"]`, `App.tsx:206`), worded "Lesson report" | `admin/class/SessionDetailDrawer.tsx` |
| 6 | Legend "Needs attendance … started, attendance not taken", "Held … took place", chip "N need attendance": a third vocabulary beside the teacher day's | Calendar labels are the teacher day's: `HELD_WORD` ("Lesson held") imported from `teacher/day/lessonState.ts`; "Register not marked" repeated letter for letter (lessonState does not export it: Needs the lead 4). Legend notes rewritten to say what is known; chip "N registers not marked" / "No register waiting", `aria-pressed`; the class calendar's badges, filter and month key use the same words | `calendar/lib/calendarStatus.ts`, `schedule/GlobalCalendar.tsx`, `calendar/CalendarFilters.tsx`, `admin/class/ClassCalendarEnhanced.tsx` |
| 7 | Motion rated 3 | The kit's moving brass line (`TabIndicator`) on the Schedule's view switch and the class calendar's List / Month switch; the view change cross-fades over `motionDur.hover` by `useMotionLevel()` and not on first paint (`AnimatePresence initial={false}`); the class lesson list enters once per class and month per page load (`DataReveal` with an id, so a tab switch shows it at once); the list view's cards enter by motion level (none at "off"). Nothing on figures or money | `calendar/PremiumCalendar.tsx`, `admin/class/ClassCalendarEnhanced.tsx`, `calendar/AgendaView.tsx` |
| 8a | "Staff pay this month" ran `calculate-payroll` (the whole school) for every month viewed | Behind "Show": the same call, body and query key, `enabled` once the admin asks; then for each month viewed in that visit. Answers: amount (`Money`), "Figure unavailable" on any failure, "Asking payroll…" while it runs | `admin/class/ClassCalendarEnhanced.tsx` |
| 8b | An empty or fully filtered week/day drew an empty grid; loading was a bare "Loading sessions…" line; the count line read "0 sessions" while loading | `EmptyState` "No lessons this week" (with "Open the month") or "No lesson this week matches the filters" (with "Clear filters"); same for the list view; a shaped skeleton while loading; "N lessons", nothing while the first read runs; Previous / Next say week, day or month | `calendar/PremiumCalendar.tsx`, `calendar/AgendaView.tsx` |

### Reads changed (before -> after)
- `GlobalCalendar` first `sessions` read: always this week -> the range `PremiumCalendar` opens on (`openingState`: the address's view/date on the Schedule, else the remembered view and today). Same select and filters; it removes a wasted first read when the remembered view was a month or the address names another week.
- `GlobalCalendar` one-row deep-link read (`calendar-session-link`): now skipped when the lesson is already on screen (Schedule only) or already opened. Same select when it runs.
- `ClassCalendarEnhanced` `calculate-payroll`: only after "Show" (same body `{ month }`, same key).
- No other read changed. The class calendar's `sessions` read keeps its key and dates (`month` is now the 1st of the month instead of today; `format(month, "yyyy-MM")`, `startOfMonth`, `endOfMonth` give the same values).

### Writes
None changed. Every write and guard call in the touched files is where it was with the same arguments: `GlobalCalendar` `GuardDialog` / `PayGuardDialog` blocks and their `onDone` / `onPayCheck` unchanged; `ClassCalendarEnhanced` `AddSessionModal` props unchanged; `AttendanceDrawer` (its writes) untouched: only the `onClose` given to it changed (refetch as before, then the history step). `money-write-paths.test.mjs` 20/20.

## Preview (made-up data; register first, Needs the lead 2)

`/?screen=<name>&state=ok|error|empty|loading&theme=light|dark` (the harness lands on the real path and keeps the query).

| Screen | Shows |
|---|---|
| `c1-classes-search` | Classes list searched "Tiếng Anh": only the long class (after Needs the lead 1) |
| `c1-class` | Long class "Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)", teacher "Thầy Phạm Văn Sơn": list with Lesson held (tick), Holiday, Register not marked (amber), Cancelled + Today (struck); "← Back to Classes"; "Staff pay this month: Show" |
| `c1-class-month` | the month grid, the key in the new words, the List/Month brass line under Month |
| `c1-class-next-month` | next month's two lessons, the URL keeps `month=` |
| `c1-class-held` | Status "Lesson held" chosen, one row |
| `c1-class-lesson` | the register sheet open for the unmarked lesson from `?session=` |
| `c1-class-enrolments` | the roster tab's sentence and "Open Enrolment changes" |
| `c1-enrolment-changes` | /classes; "View classes" |
| `c1-schedule-week` / `-day` / `-month` / `-list` | the four views; week and day open at today's first lesson (about 17:00 on a weekday in this fixture), not at 08:00 |
| `c1-schedule-past` | last week: past lessons on the sunken surface, text legible, ticks / bans / suns |
| `c1-schedule-empty` | a week 10 weeks out: "No lessons this week" + "Open the month" |
| `c1-schedule-filtered` | `cls=Summer Camp 2026`: "No lesson this week matches the filters" + "Clear filters" |
| `c1-schedule-lesson` | deep link `?session=` to Saturday's unmarked lesson: the sheet opens, the week moves to it |

## E2E recipe (390 and 1280 px, reduced motion, then motion full)

1. `?screen=c1-classes-search` -> the list shows only the long class and the URL has `q=Tiếng Anh`. Click it -> class page, Calendar tab, "← Back to Classes" above the title.
2. Click the Enrolments tab -> URL `tab=enrollments`; the sentence and "Open Enrolment changes". Click it -> /classes with "← Back to Tiếng Anh Giao Tiếp …". Browser Back -> the class on Enrolments. (Or click "← Back to …": same class page, as a new entry.)
3. Click Calendar, then "Month", then the next-month arrow -> URL has `view=month&month=<next>`; the brass line slid to Month (not under reduced motion: it jumps).
4. Back to the list view and this month; click the Register not marked row -> URL gains `session=ses-c1-unmarked` (a new entry), the register opens. Browser Back -> the sheet closes, URL without `session`, same month and view. Open it again and close it with its X -> same result, and one more Back now leaves the class (no duplicate entry).
5. Browser Back (or "← Back to Classes") -> the Classes list still searched "Tiếng Anh".
6. Open the class, open a lesson, follow "Lesson report" in the sheet -> /teacher/lesson-report/<id>; Back -> the class page with the sheet open again for that lesson.
7. "Show" beside Staff pay -> "Asking payroll…" then the fixture's 900 000 dong, formatted by `formatVND`; with `&state=error` -> "Figure unavailable". Before Show, no `calculate-payroll` request in the network log.
8. `?screen=c1-schedule-week` -> the grid box is scrolled to about 17:00 (today's first lesson 17:30); the day row stays on top while scrolling inside it; at 390 the hours stay on the left and today's column is in view. Next week, then a lesson -> `date=` and `session=` in the URL; Back closes the lesson and keeps that week; reload keeps that week and view.
9. `?screen=c1-schedule-past` -> held lessons: grey box, tick icon, name readable (no faded text); cancelled: struck, ban icon. Check dark theme too.
10. Legend reads "Register not marked — the lesson has started and nobody has marked it yet, with an amber ring", "Lesson held — over, on a plain box"; the chip reads "N registers not marked".
11. `&state=loading` on the schedule screens -> a row skeleton, no "0 lessons"; `&state=error` -> the error with Retry.

## Needs the lead

1. **Needed for the directory search to reach the address** — `src/components/admin/people/ClassesDirectory.tsx` (ADM-PEOPLE's) must take the search as optional controlled props. `ClassesList.tsx` already hands them over by a spread (`{...searchInAddress}`), so the branch type-checks with or without this edit; once it is in, the spread can become plain `query={query} onQueryChange={setQuery}`. Exact edit:
   - in `interface ClassesDirectoryProps` add
     `/** The search, when the screen keeps it (the classes list keeps it in the address). */ query?: string; onQueryChange?: (next: string) => void;`
   - in the parameter list add `query: controlledQuery, onQueryChange,`
   - replace `const [query, setQuery] = useState("");` with
     `const [ownQuery, setOwnQuery] = useState(""); const query = controlledQuery ?? ownQuery; const setQuery = onQueryChange ?? setOwnQuery;`
   Nothing else in that file changes; without the props it behaves as today.
2. `preview/visual-ux/screens/index.ts`: `import { C1_CLASSES_SCREENS } from "./c1classes";` and `...C1_CLASSES_SCREENS,` in `SCREENS`.
3. `src/pages/TeacherAttendance.tsx` (R4-TEACHER-DAILY Minor 5, "drop the chip on this page where the queue already counts"): pass `showRegisterChip={false}` to its `<GlobalCalendar … />`.
4. `src/components/teacher/day/lessonState.ts`: export the unmarked word (`export const UNMARKED_WORD = "Register not marked";`, used at line 82), then `calendarStatus.ts` imports it instead of its letter-for-letter copy `REGISTER_NOT_MARKED`.
5. `scripts/pgtest/navigation-reachability.test.mjs:250` says "no /schedule?date= (nothing reads date)": the Schedule now reads `?date=` and `?view=`, so the payroll calendar may link a day (the assertion still passes; only its reason is stale).
6. The shell crumb "Classes" (`src/lib/breadcrumbs.ts`) goes to `/admin?tab=classes` and drops the search; the class page's own "← Back to Classes" keeps it. If wanted, the crumb can use `classesDirectoryHref()` from `admin/class/returnPath.ts`.

## Needs backend / owner

- Staff pay per class still costs a whole-school `calculate-payroll` run when asked; a per-class answer from the function would make "Show" unnecessary.
- Browser Back with changed marks in a register now closes the sheet without the "Close without saving?" question (before, the same Back left the page, also without asking). Asking needs a data router (`useBlocker`), carried from R4 Minor 12.
- `src/lib/classColors.ts` still holds the 12-hue class identity palette in raw Tailwind colours with `dark:` (untouched; count unchanged). Moving it to tokens needs a palette decision (the contract has five `hec-chart-*` series).

## Not done

- The register sheet (`AttendanceDrawer`, not mine) has no "Back to {class}" link of its own; its close and Back are the way back.
- The class header still has no teacher name (the page's class read has none; a read change).
