Where I am / next step: done. Every R12-ADMIN item that lives in my files is written and committed on `aurelia/c9-adm` (cut from main `ac9a0740`); the diff was read hunk by hunk. Suites run here: schedule-grid-c9adm 85/85 (new), schedule-grid-c8adm 75/75 (one check follows the points retry), schedule-grid-c7adm 43/43 (one check follows the grid's header), schedule-grid-c6adm 63/63, schedule-grid-c5adm 38/38, navigation-reachability 115/115, admin-balances 60/60, money-write-paths 20/20, school-month-stamps 38/38; the parse check passes on every changed file. Nothing type-checked, built or rendered (shared PC). Next: the lead registers the new suite in `run.mjs` (line below), type-checks, shoots the list below and integrates.

# C9 ADM: the administrator portal, corrective round 9

Brief: `docs/project-aurelia/reviews/R12-ADMIN.md`. Presentation and flow only: no rpc, write, calculation, permission, migration or edge-function change. Admin navigation is untouched (it passed at 92).

## Major S18: the key of numbered boxes is in the grid's sticky header (`calendar/TimeGridView.tsx`, `calendar/lib/gridLayout.ts`)

- The key ("Numbered boxes: 1 Starters Stars (Mon/Wed) / 2 ...") was drawn ABOVE the grid's scroll box. With the box sized to the window (C8, S15), the page scroll that brings the box under the shell's bar always put the key above the window: half the week read "1" and "2".
- Now the key is the first part of the box's **sticky header**, with the day row under it: one `sticky top-0` block inside the grid's own scroll box (`data-grid-header`, the element the fit measures as `dayRowRef`). The key stays with the day names at every scroll of the grid and of the page: wherever the days are on screen, the numbers are explained.
- Its height is counted in `dayRow` (the header less its cue line), so the four-hour floor, `windowBoxHeight` and the opening rule all hold with the key in view. Modelled with R11's measures (suite section 1): after the page scroll, 1024 x 768 shows **8.1 hours under the key and the days** (C8: 9 hours with the key off screen), 1280 x 720 7.7 h, 1280 x 800 9 h, 1366 x 650 6.6 h, 390 x 844 10.2 h; the opening keeps today's 17:30 whole with nothing cut and no empty hours added. The 900 px windows still fit the first screen with as many hours as C8 gave (273 / 298 / 313 px, C8 269 / 294 / 309).
- Wide screens: the names wrap between words, as before (never cut). **Phone**: one line under its title that scrolls sideways (keyboard-reachable, focus ring), held at the box's left edge at the box's visible width (`--grid-box-w`, set by the fit) while the days scroll sideways under it.

## Minor S17: "↓ Today 17:30" (`gridLayout.belowWindowCue`, `TimeGridView.tsx`)

- While a box sized to the window runs past the window's bottom edge with the grid's opening lesson below it (less than 32 px of it, `CUE_PEEK`, above the edge), a pill **"↓ Today 17:30"** shows in that day's column, the same 44 px button and pill as "↑ 09:00". At 1024 x 768, 1280 x 720, 1280 x 800 and on the phone's first screen it shows; once the page is scrolled to the box it goes (suite section 2). Never for a box fitted to the first screen (the 900 px windows).
- The day is the opening's: today's first lesson, else the next day's ("↓ Thu 17:30"). In a column too narrow for the word (a week at 1024), the pill reads "↓ 17:30" under the day's highlighted date; the button's name always says it: "Show today's first lesson, below the window: 17:30, Movers Sparks".
- **Press**: the page scrolls so the box sits under the shell's bar (`window.scrollTo`, smooth only at motion "full" without the OS's reduced-motion request, at once otherwise); if the admin had moved the grid since it opened, the lesson is first brought back into the box's view by the opening's own rule; the lesson then takes focus, as the "↑" cue's lesson does. **The page never scrolls on its own**: that press is the file's one `window.scrollTo`.
- It takes no room: in the cue line when the "↑" cues draw it, otherwise in a line of the same height just under the header that is laid over the top of its own column (absolute). So it never adds the empty band under every day (it would have stayed after the page scroll, on the phone too, where R12 kept "no cue band"), and showing or hiding it never moves the grid. While it shows, that day's first lesson is below the window, so nothing of that day is under it.
- It follows the page's scroll and the grid's own scroll with one listener each that only READS where the box is (a state set only when it changes); nothing fits the box or opens the grid on a scroll.

## Process P-1: the after-scroll capture is what a real scroll shows (`preview/visual-ux/screens/c8adm.ts`)

- Cause (R12): the preview's lift moved the box's `getBoundingClientRect().top` while `window.scrollY` stayed 0, so the grid's next fit (it measures the box's top from the document's top, `rect.top + scrollY`) saw a box near the top with four hours of room and took the first-screen branch (547 px), where production keeps the window box (691 px). Suite section 3 reproduces both numbers.
- Fix, for `c8adm-schedule-week-scrolled` and `c8adm-schedule-phone-scrolled` (`realScroll`): the page is lifted by exactly the distance a real window scroll goes (the box's top under the shell's bar, `--hec-sticky-top`; never past the page's end, where the browser would stop), and **`window.scrollY` / `pageYOffset` answer that distance** while it holds. Every fit then measures what it measures after a real scroll, so the box keeps production's mode and height. A real `window.scrollTo` was not used: the capture tool (`chrome --screenshot`) shoots with `captureBeyondViewport`, and R10's window-scrolled captures came out before the scroll or under a blank band.
- Before `<html data-preview-ready>` the screen checks that the box's mode and height are what they were before the lift and that its top is under the bar; if not, it sets `<html data-preview-error="...">` and logs `[preview:<id>] not what a real scroll shows: ...` instead.
- P-4 in passing: the made-up points (`c8adm-points*`) are never dated after today (before the 15th they are spread over the month so far).

## The Minors in my files

- **P9** (`student/PointsBreakdownChart.tsx`, `lib/pointsBreakdown.ts`):
  - the running total on a **day-of-month axis** (numeric, ticks on the 1st and every seventh day, "8 Dec"), from 0 on the 1st when the first points came later, and the last level **run on to today** (this month) or the month's end, so the fill ends at the total; a dot only on days with points (`chartLastDay`, `chartPoints`, `dayTicks`, `monthDayLabel`);
  - **no orphan figure**: five figures are three and two (`statColumns`; 4 + 1 left "Penalty −2" alone);
  - **one failure, one retry**: the ErrorState's Try again reads the months list again too, and "Other months could not be listed" is hidden beside it;
  - "Running total" in the h3 size, a step under the class's name (a descendant class on the frame: see the lead-only line 2).
- **P10** (`shared/ClassLeaderboardShared.tsx`, `student/StudentOverviewTab.tsx`): the board takes `headingAs` (default `h2`, so the teacher pages are unchanged); the profile passes `h4`, drawn in the h3 size. The outline is now Points and rankings (h2) > class (h3) > Running total / Leaderboard (h4). `src/components/leaderboard/AGENTS.md` read first (it is about the display boards' paging; nothing here touches them).
- **D1** (new pure `src/lib/schoolDateTime.ts`; `admin/tabs/DataTab.tsx`, `admin/EnrollmentRequestsManager.tsx`): `dateText` "2 Dec 2026" and `dateTimeText` "2 Dec 2026, 07:27" (`{ seconds: true }`: "07:27:34"), on Hanoi's clock (Asia/Ho_Chi_Minh), day first, 24-hour, the portal's month names ("Sep", never "Sept"), whatever the device. The raw log's two cells use it with seconds (they order entries made in the same minute); the requests' "Decided on" and "Asked on" use `dateText`. The log's "View" sits on the row's line (`items-start`), its 44 px target reaching up into the cell's padding (`-mt-3 pt-3`). A new file rather than `src/lib/date.ts`, which other sessions edit; it imports nothing, so the suites load it.
- **Thead's scroll-box case** (the primitive is the lead's; tested from my side): suite section 6 runs `insideScrollBox`, taken from `DataTable.tsx`, in jsdom against the two boxes as the screens write them (the audit log's `max-h-[600px] overflow-auto`, FamilyMembersManager's `max-h-[28rem] overflow-y-auto`) and a Table on the page: inside a box the head gets `top-0`, on the page the shell's variable.
- Not mine, left: N7 (classroom tools tab), N9 and N12 (Layout), the edge shade in `UnderlineTabs`, `whenOf` in `ForensicPaymentTrail.tsx` (finance: it can call `dateTimeText`, lead-only line 3), payroll on every home arrival, the `formatVND` strings in RowItem `numeric` fields, S16's band (the "↑" line still runs under every day when one day needs it; unchanged), P-4's board fixture (the board is fed separately from `point_transactions`, so the empty-points capture still shows a board with points).

## Capturable states (P-2, P-3): exact URLs

Base: `http://localhost:8091/?screen=<id>` (the lead's harness serves the same on :8094). Phone: `http://localhost:8091/phone.html?w=390&h=844&q=screen%3D<id>` (shot in a 520 x 864 window). Dark: add `&theme=dark` (phone: `%26theme%3Ddark` inside `q`).

**P-2, Today on the home**: new `c9adm-home-today` (`preview/visual-ux/screens/c9adm.ts`). From 1280, where Today sits beside the decisions, it lifts to the top of that pair ("Needs a decision" and "Today" side by side, the 7-5 split); below 1280 to Today itself. It waits until nothing above the pair is still loading, and then holds the lift for six seconds after `data-preview-ready`: if anything above moves Today off the first screen, the lift is worked out again (the capture tool shoots at the end of its time budget, not at ready). Use it instead of `c7adm-home-today` at 1280.

Ready to paste into the lead's shot list (`area name width query`):

```
admin c9-schedule-first-1024x768 1024x768 screen=c8adm-schedule-week
admin c9-schedule-first-1280x720 1280x720 screen=c8adm-schedule-week
admin c9-schedule-first-1280x800 1280x800 screen=c8adm-schedule-week
admin c9-schedule-390-first 390 screen=c8adm-schedule-week
admin c9-schedule-scrolled-1024x768 1024x768 screen=c8adm-schedule-week-scrolled
admin c9-schedule-scrolled-1280x720 1280x720 screen=c8adm-schedule-week-scrolled
admin c9-schedule-scrolled-1280x800 1280x800 screen=c8adm-schedule-week-scrolled
admin c9-schedule-scrolled-1366x650 1366x650 screen=c8adm-schedule-week-scrolled
admin c9-schedule-390-scrolled 390 screen=c8adm-schedule-phone-scrolled
admin c9-week2-1440 1440 screen=c7adm-schedule-week-2
admin c9-week2-1024x900 1024x900 screen=c7adm-schedule-week-2
admin c9-home-today-1280 1280 screen=c9adm-home-today
admin c9-home-today-1024x768 1024x768 screen=c9adm-home-today
admin c9-home-1440 1440 screen=c7adm-home
admin c9-home-1024x900 1024x900 screen=c7adm-home
admin c9-student-ended-1280 1280 screen=c7adm-student-ended
admin c9-points-1280 1280 screen=c8adm-points
admin c9-points-390 390 screen=c8adm-points
admin c9-points-failed-1280 1280 screen=c8adm-points-failed
admin c9-points-failed-390 390 screen=c8adm-points-failed
admin c9-audit-log-1280 1280 screen=c8adm-audit-log
admin c9-reception-1280 1280 screen=admin-reception
admin c9-reception-390 390 screen=admin-reception
admin c9-schedule-first-dark-1024x768 1024x768 screen=c8adm-schedule-week&theme=dark
admin c9-points-dark-1280 1280 screen=c8adm-points&theme=dark
```

| Screen | Size | What it shows |
|---|---|---|
| `c8adm-schedule-week` | 1024 x 768, 1280 x 720, 1280 x 800; phone 390 | S17 + S18 on the first screen: the key and the day row at the top of the window-sized box, **"↓ Today 17:30"** (or "↓ 17:30") in Tuesday's column; on the phone the key on one line and the cue under the header (no cue line there) |
| `c8adm-schedule-week-scrolled` | 1024 x 768, 1280 x 720, 1280 x 800, 1366 x 650 | S18 after a page scroll, now faithful (P-1): the box under the bar at production's height (691 px at 1024 x 768), **the key on screen above the days**, every numbered box's class readable on the same screen, today's 17:30 whole, no "↓" cue |
| `c8adm-schedule-phone-scrolled` | phone 390 | the same on a phone: the key one line under the phone's header, about ten hours, no cue band |
| `c7adm-schedule-week-2` | 1440 x 900, 1024 x 900 | the 900 px windows fitted to the first screen, the key now inside the box's header |
| `c9adm-home-today` | 1280 x 900, 1024 x 768 | P-2: Today on the first screen (beside "Needs a decision" from 1280; after it below) |
| `c7adm-home` | 1440 x 900, 1024 x 900 | the 7-5 split at 1440 (a long class name wraps once in Today); H9's line spacing at 1024 |
| `c7adm-student-ended` | 1280 x 900 | P7: "15 Jun 2026 / to 15 Aug 2026" in the Ended table |
| `c8adm-points` | 1280 x 900; phone 390 | P9: three and two figures, the day axis, the fill to the total; P10: the board's "Leaderboard" an h4 a size under the class's name |
| `c8adm-points-failed` | 1280 x 900; phone 390 | P9: one failure, one Try again |
| `c8adm-audit-log` | 1280 x 900 | D1: "2 Dec 2026, 07:27:34", "View" on the row's line, the head pinned in its box |
| `admin-reception` | 1280 x 900; phone 390 | Reception's strip, one count grammar ("On the screen 1 item") |
| `...&theme=dark` | as above | one dark frame of the Schedule's first screen and of the points block |

## Lead-only lines

1. `scripts/pgtest/run.mjs`, after "schedule grid c8adm":
   `{ name: "schedule grid c9adm", file: "schedule-grid-c9adm.test.mjs", migrations: [] },`
   (section 6 imports `jsdom`, already a devDependency.)
2. `src/components/aurelia/ChartFrame.tsx` (optional): a title size prop, for example `titleSize?: "h2" | "h3"` drawing `text-hec-h3` for "h3". `PointsBreakdownChart.tsx` then passes `titleSize="h3"` instead of its `className="[&_h4]:text-hec-h3"` (and `schedule-grid-c9adm` section 4's last check follows).
3. `src/components/admin/reports/ForensicPaymentTrail.tsx:72` (finance's file, not mine): `whenOf` writes `dayjs(..).tz().format("DD MMM HH:mm")` (no year); it can return `dateTimeText(r.p.occurred_at)` from `@/lib/schoolDateTime`, so the area writes a moment one way (R12 D1, consistency).

## New strings (admin pages are English only; Vietnamese drafts for review)

| English | Vietnamese draft |
|---|---|
| ↓ Today 17:30 | ↓ Hôm nay 17:30 |
| ↓ Thu 17:30 | ↓ Th 5 17:30 |
| Show today's first lesson, below the window: 17:30, Movers Sparks | Xem buổi học đầu tiên hôm nay, ở phía dưới: 17:30, Movers Sparks |
| Show the first lesson on Thursday 4 December, below the window: ... | Xem buổi học đầu tiên vào thứ Năm 4 tháng 12, ở phía dưới: ... |
| 2 Dec 2026, 07:27:34 | 02/12/2026, 07:27:34 |
| 8 Dec (the chart's day axis) | 8/12 |
