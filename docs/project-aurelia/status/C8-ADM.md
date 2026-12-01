Where I am / next step: done. Every R11-ADMIN item that lives in my files is written and committed on `aurelia/c8-adm` (cut from main `58633df9`); diff read hunk by hunk. Suites run here: schedule-grid-c8adm 75/75 (new), schedule-grid-c7adm 43/43, schedule-grid-c6adm 63/63 (one case updated), schedule-grid-c5adm 38/38 (one case updated), school-month-stamps 36/36 (section 4 extended), navigation-reachability, admin-balances 60/60, money-write-paths 20/20; the parse check passes on every changed file. Nothing type-checked, built or rendered (shared PC). Next: the lead registers the new suite in `run.mjs` (line below), type-checks, captures the URLs below and integrates.

# C8 ADM: the administrator portal, corrective round 8

Brief: `docs/project-aurelia/reviews/R11-ADMIN.md`, and R11-FINANCE Minor 5 (the enrolment dates). Presentation and flow only: no rpc, write, calculation, permission, migration or edge-function change. The enrolment dates are form defaults / the "today" a button stamps; the fields sent are the same fields.

## Major S15: the Schedule's week grid on short windows and phones (`calendar/lib/gridLayout.ts`, `calendar/TimeGridView.tsx`)

- **The rule, pure: `gridBoxHeight`.** While the room left on the first screen below the grid's top holds the day row and four hours (`USEFUL_HOURS`), the box fits that room as C3-C7 had it (so 1024 x 900, 1280 x 900 and 1440 x 900 are unchanged: the suite checks they get C7's own view heights, 270 / 294 / 309 px, so C7's openings stand). When it does not, and when the grid's top is not on the first screen at all, the box is **the window under the shell's sticky bar** (`innerHeight - --hec-sticky-top - 16`). The first screen shows the day row and the top of the box; one page scroll brings the whole box under the bar.
- Visible hours once scrolled (the preview's week 2, R11's measures): **1024 x 768: 9 h** (was 2), **1280 x 720: 8.3 h** (was 2), **1280 x 800: 9.1 h** (was 2.6), 1366 x 650: 7.2 h (was 2), **390 x 844: 10.8 h** (was 2.1). Never under `MIN_BOX` (240, moved here from TimeGridView).
- The day row's height in the rule is measured WITHOUT the cue line (it comes and goes with the box), and a box sized to the window goes back to fitting the first screen only once the room is `BOX_MODE_BAND` (24 px) past the floor, so a scrollbar or a wrapped count cannot make the box flip (suite: a day row that grows with the fitted box changes the mode at most once).
- **`windowBoxHeight`:** a view nearly as tall as the axis leaves the opening one hour of room (the axis ends an hour after the last lesson). At 1280 x 800 the weekend's 09:00-10:30 box lay across all of it, so the opening rule's last resort added four empty evening hours. A window box is now made a little shorter (30 px there) when that is what lets the opening need no added hours; the C6/C7 opening rule itself (`openingPlan`) is unchanged. The suite opens every window box from 380 to 900 px three ways: reachable, nothing cut, the first lesson whole, no added hours.
- The bar's height is Layout's `--hec-sticky-top`, read from the root; before Layout sets it, the same measure Layout makes. The box carries `data-grid-box` and `data-box-mode` ("first-screen" / "window") for the captures.
- Other lessons or a new period re-size a window box before the opening runs (`lessonsSig`); a refetch of the same lessons changes nothing.
- **Trade-off to note:** a box the window's height opens for its whole view, by the same rule, so its first rows are earlier in the day. At 1024 x 768 the preview's week opens at about 10:57 (Saturday's 09:00 above with its cue, the weekend's 15:00 and today's 17:30 lessons whole lower in the box): the two hours of the box on the first screen are late morning, and today's lessons come into view with the first page scroll. C3's "today's lesson on the first screen" held only because the box was the 240 px porthole; it cannot hold with a taller box on these windows without adding empty hours (S9, S12). The 900 px windows keep it.
- Not done: R11's "on a phone make the cue line follow the columns in view". With the box the window's height the phone shows about eleven hours, so on the preview's week the cue line is not drawn at all at 390; a week spanning more than that still draws the line under every column.

## Minor S16: the cue's target (`TimeGridView.tsx`, `gridLayout.ts`)

- The line stays 28 px; the cue's button is `absolute bottom-0 min-h-hec-target` from the line's bottom up, so its press area is 44 px (`CUE_TARGET_OVERLAP` = 16 px into the bottom of its own day's button), never down over a lesson. The day's count is raised above it (`relative z-[1]`), so a press on "2 lessons" still opens the day. The focus ring is drawn round the pill.
- Code quality: the stale "leaves the cue's band free" clause in the opening's comment is gone.

## Major P8: "Points and rankings" (`student/PointsBreakdownChart.tsx`, new `lib/pointsBreakdown.ts`)

- Four states: a skeleton shaped like the figures and the chart (one spoken "Loading points", no spinner); "No points in December 2026" (`EmptyState`); **a failed read is an `ErrorState` with Try again** ("The points could not be loaded / No total is shown for <month> until they load"), never "0 points"; the figures.
- The month as `Stat`s in a `StatRow`: Total (with the month and its entries), then **every kind** (the old block showed the first two), in the school's order, sentence case, a penalty with its minus sign.
- The running total in `ChartFrame` ("Running total", points, the month, a spoken summary of the figures drawn) with `chartTheme()` tokens, one point per day (the old chart drew one per entry, two ticks with one date), drawn as a step. **No recharts animation** (`isAnimationActive={false}`); the chart is revealed once as it comes into view by `DataReveal` (full: clip and fade; calm: fade; off and reduced motion: at once), and a month change simply shows the new month.
- The "Points by Type" bar chart is gone: it drew the figures the Stats now give, one per kind.
- The month picker has a visible "Month" label, sizes to its value, which stays on one line (`w-auto min-w-[11rem]`), and always lists the month shown and this month (a month with no points read "Select month"). If the months read fails: "Other months could not be listed. Try again".
- The reads are unchanged: same tables, filters and query keys (`point-breakdown`, `available-months`, which the points dialogs invalidate).
- On the profile (`StudentOverviewTab.tsx`) the class names over each block are headed as "In class now" heads them (serif, h2 size), above the chart frame's own title.

## Enrolment dates (R11-FINANCE Minor 5): `admin/EnrollmentManager.tsx`, `admin/EnrollmentRequestsManager.tsx`

- A new enrolment with no date picked starts on `todayKey()` (Hanoi), ending an enrolment ends it on `todayKey()`, approving a request starts the enrolment on `todayKey()`. They were `new Date().toISOString().split("T")[0]`: yesterday between 00:00 and 07:00 Hanoi. Still sent through the money guard exactly as before.
- `school-month-stamps.test.mjs` section 4 now scans enrolment files too (`enrol` in its name pattern) and checks the three. No allow-list entry was needed: no other enrolment file stamps a UTC day. (Five enrolment forms pre-fill with `format(new Date(), "yyyy-MM-dd")`, the device's day, which is Hanoi's on the school's machines; the scan is for UTC, so they are not flagged. Moving them to `todayKey()` is a one-line change each if wanted.)

## The other Minors in my files

- **P7** (`StudentOverviewTab.tsx`): each Ended date stays on one line; the range breaks only before "to" ("15 Jun 2026 / to 15 Aug 2026").
- **Consistency** (`pages/FamilyDetail.tsx`): the family's phone child rows go through RowItem's own `to` and `state`; `ROW_LINK_STRETCH` and `ROW_HOVER` are deleted.
- **Home** (`admin/tabs/OverviewTab.tsx`): Today has seven-five from 1280 (`ratio="7-5"`), so at 1440 a long class name wraps once and the chips sit side by side; the h1 says the page's job to a screen reader ("Good morning. The school today", the second sentence `sr-only`).
- **Reception** (`admin/tabs/ReceptionTab.tsx`): one count grammar in the strip, "On the screen 1 item" beside "Feedback 2 unread".
- Not mine, left: N7 (classroom tools tab), N9 and N12 (Layout), the edge shade in `UnderlineTabs`, `whenOf` (ForensicPaymentTrail), the `formatVND` strings in RowItem `numeric` fields (finance files), payroll on every home arrival (`useFinanceSummary`, and a payroll-free "Collected" needs a backend figure).

## Capturable states (`preview/visual-ux/screens/c8adm.ts`, registered in `screens/index.ts`)

As c7adm: the window never scrolls; a part is lifted (a negative top margin on `#root`) and `<html data-preview-ready>` is set when it is in place. New: a part's own scroll box may be scrolled (a table head pinned over its rows), and the raw log's Load is pressed once.

Base `http://localhost:8091/?screen=<id>`; phone: `http://localhost:8091/phone.html?w=390&h=844&q=screen%3D<id>`; dark: add `&theme=dark`.

| Screen | Size | What it shows |
|---|---|---|
| `c8adm-schedule-week` | 1024 x 768, 1280 x 720, 1280 x 800 | S15 on the first screen: the day row and the window-sized box's first hours (the box carries `data-box-mode="window"`) |
| `c8adm-schedule-week-scrolled` | 1024 x 768, 1280 x 720, 1280 x 800, 1366 x 650 | S15 after one page scroll: the box under the shell's bar, about nine hours of the week, today's 17:30 lessons and the weekend's 15:00 whole; the cue pills' 44 px area |
| `c8adm-schedule-phone-scrolled` | phone frame 390 x 844 | S15 on a phone after one page scroll: the box under the phone's header, about eleven hours |
| `c7adm-schedule-week-2` | 1024 x 900, 1280 x 900, 1440 x 900 | the 900 px windows unchanged (first-screen fit, C7's openings) |
| `c8adm-points` | 1280 x 900; phone 390 | P8 filled: Month picker, Total 31 points / Homework 18 / Participation 12 / Bonus 3 / Penalty −2, the running total |
| `c8adm-points-loading` | 1280 x 900 | P8 loading: the skeleton, no spinner |
| `c8adm-points-failed` | 1280 x 900; phone 390 | P8 failed: "The points could not be loaded", Try again, no 0 |
| `c8adm-points-empty` | 1280 x 900 | P8 empty: "No points in <month>" |
| `c8adm-audit-log` | 1280 x 900 | N11 (lead's fix): Data tools > Raw log, 30 entries, the 600 px box scrolled 160 px, its head pinned at the box's top |
| `c8adm-family-add-child` | 1280 x 900 | N11: the family's "Add a child" list (17 children), its 28rem box scrolled 160 px, its head pinned at the box's top |
| `c7adm-student-ended` | 1280 x 900 | P7: "15 Jun 2026 / to 15 Aug 2026" |
| `c7adm-home` | 1440 x 900; 1024 x 900 | the 7-5 split (Today's names wrap once); H9 at 1024 |
| `admin-reception` | 1280 x 900 | the strip's one count grammar |

The ledger (StudentLedger, the third scroll box R11 names) is the student portal's dialog: not captured here.

## Lead-only lines

1. `scripts/pgtest/run.mjs`, beside "schedule grid c7adm":
   `{ name: "schedule grid c8adm", file: "schedule-grid-c8adm.test.mjs", migrations: [] },`

## New strings (admin pages are English only; Vietnamese drafts for review)

| English | Vietnamese draft |
|---|---|
| Month | Tháng |
| Total | Tổng |
| points | điểm |
| 1 entry / 2 entries | 1 lần ghi / 2 lần ghi |
| Running total | Tổng cộng dồn |
| Loading points | Đang tải điểm |
| The points could not be loaded | Không tải được điểm |
| No total is shown for December 2026 until they load. | Chưa hiện tổng tháng 12/2026 cho đến khi tải xong. |
| No points in December 2026 | Không có điểm trong tháng 12/2026 |
| No points were given in this class that month. | Lớp này không có điểm nào trong tháng đó. |
| Other months could not be listed. | Không liệt kê được các tháng khác. |
| Try again | Thử lại |
| On the screen 1 item / 2 items | Trên màn hình: 1 mục / 2 mục |
