# C5-TCH: teacher portal minors (R8-TEACHER)

## Where I am / next step
All assigned minors done and committed on `aurelia/c5-tch`. Remaining: code-review of the diff, then lead integrates. Suites run: register-draft, teacher-pages-c1, navigation-reachability (all pass).

## R8 Minors
| Id | State | What |
|---|---|---|
| N2 | Fixed | `ClassroomToolsLauncher.tsx`: tab is 44 x 56 (`w-11`), flush to the edge, so the extra 12 px is the page gutter; `clearAt` probes `vw-48`, `vw-41`, `vw-3` (4 px clear margin left of it). Peek is 24 px (was 14). While peeking only 24 px is on screen, and a touch or hover brings it fully out first. The 1.5 s interval is gone: measure on route change (150/700/1600 ms settle), resize, scroll end and a MutationObserver on the body (one measure per 400 ms, ignoring the tab's own badge and toasts/dialogs). Lift above bars, dodge off controls and money-page peek unchanged. |
| N4 | Fixed | `NowNext.tsx`: links are `grid-cols-2` only below `sm`, a wrapping flex row from `sm` (one line where it fits). 1024 px still to be captured by the lead's harness. |
| N5 | Fixed | `DayTimeline.tsx` says "to 11:04" like the attendance list (no line starting with a dash). Did not move `timeRange()` (it lives in `ClassLessonsBlock.tsx`, not mine). |
| N6 | Fixed | See URLs below. |
| N8 | Fixed | Journal clear button reads "Choose another class". |
| N3 | Left | `AttendanceDrawer.tsx` is in `admin/class`, not in my files. |
| N7 | Left | `ui/sonner.tsx` is a shell file (lead). |
| R6 Minor 7 (crumb), bell test / `journal_collaboration`, payroll h1, timer icon, menu | Left | Lead-owned. |
| R6 Minor 15 (device draft count) | Left | Lives in the register drawer / notes, not my files. |

## N6 captures (no click needed)
- `c4-register-saved-toast`: lesson picked by `[data-event-id="ses-c1-done"]`; the toast is held (`Toaster duration: Infinity`; `&holdtoast=0` lets it time out).
- `c4-register-slow`: preset `slowms=60000`, so the save stays "Still saving" (`&slowms=6000` for the old 6 s). `c1tchday.ts` reads `slowms` (2 lines).
- `c4-tools-bar`: scrolls the report to the editor on arrival so the phone approval bar is fixed to the first screen (use 390 px).
- No new screens file, so no index.ts change. URLs (preview): `?screen=c4-register-saved-toast`, `?screen=c4-register-slow`, `?screen=c4-tools-bar` (390 px: `phone.html?w=390&h=844&q=screen%3Dc4-tools-bar`).

## Tests
`teacher-pages-c1.test.mjs`: tab width and no timer, Journal label, home links.
