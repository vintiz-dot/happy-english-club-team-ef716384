Where I am / next step: done. Every R13-ADMIN item in the lead's C10 list is written and committed on `aurelia/c10-adm` (cut from main `d038e267`); the diff was read hunk by hunk. Suites run here: schedule-grid-c10adm 66/66 (new), schedule-grid-c9adm 81/81 (its C9-shaped checks follow C10; section 6 dropped, see below), schedule-grid-c8adm 75/75, -c7adm 43/43, -c6adm 63/63, -c5adm 38/38, navigation-reachability 120/120, admin-balances 60/60, money-write-paths 20/20, school-month-stamps 40/40, aurelia-thead-sticky 7/7; the parse check passes on every changed file. Nothing type-checked, built or rendered (shared PC). Next: the lead registers the new suite in `run.mjs` (line below), type-checks, shoots the list below with `c14-shoot.mjs` and integrates.

# C10 ADM: the administrator portal, corrective round 10

Brief: `docs/project-aurelia/reviews/R13-ADMIN.md`. Presentation and flow only: no rpc, write, calculation, permission, migration or edge-function change. Reception / tools and admin navigation (both PASS at 92) are untouched, apart from D3's names in the raw log.

## Major S19: the phone's key of numbered boxes, every entry readable (`calendar/TimeGridView.tsx`, `calendar/lib/gridLayout.ts`)

- **Wrapped, as on a wide screen.** On a phone the key was one line that scrolled sideways (`flex-nowrap overflow-x-auto`, each entry `shrink-0 whitespace-nowrap`): at 390 it showed "1 Starters Stars (Mon/Wed)" and nothing else, with nothing to say there was more. Now the title sits on its own line and the entries wrap under it (`flex-wrap`, names `whitespace-normal break-words`, each entry `max-w-full`), still held at the box's left edge at the box's width (`sticky left-0`, `--grid-box-w`) while the days scroll sideways under it. No sideways scroll anywhere in the key.
- **Counted in the box's height.** The key is in the box's sticky header (C9), so its lines are in `dayRow`. The fit now sets `--grid-box-w` BEFORE it measures the header (it was set after), so the phone key's wrapped lines are measured at the width they are drawn at. Modelled (c10adm section 1): at 390 x 844 the key on four lines (title, entry 1, entry 2 on two lines) leaves **8.9 hours** in view after the page scroll (C9: 10.2 with the one line that hid entry 2), and the opening rule holds (today's 17:30 whole, no hours added).
- **A long period (R13's "if a long week makes that more than three lines").** With more than `KEY_PHONE_ALL` (3) numbered classes, the phone's key lists the classes numbered on the day columns in view (`daysInView`: the columns between the sticky hour gutter and the box's right edge, a part counted), read on the box's own scroll, a state set only when the days in view change. Its title says so: "Numbered boxes on the days in view:" (and the list's name). Every number on screen is still named on screen; swiping to other days names theirs. Up to three classes, every entry. On a wide screen, every entry as before.
- Pure: `daysInView`, `phoneKeyEntries`, `KEY_PHONE_ALL` (gridLayout.ts). The boxes' and the key's markers carry `data-class-marker` for the preview's own check (below).

## The Minors

- **P11** (`lib/pointsBreakdown.ts`, `student/PointsBreakdownChart.tsx`): a day is an interval. `chartPoints` always ends with a closing point at the END of the last day drawn (`lastDay + 1`), so the last day's step has a day's width and is filled at the total, points given today included (C9 added a run-on point only when the last points were before the last day: an edge to 31 with the fill at 25 at the chart's right side). The axis is the whole month (`chartDomain`: the 1st to the end of the last day): this month reads "so far", the line stopping at the end of today, and the 1st or the 2nd is never one day stretched across the chart. `dayTicks(daysIn, lastDay)` always labels the last day drawn ("Today" in this month), and drops a seventh-day tick within four days of it so two labels never meet (swept for every month length and every day). The tooltip names the closing point as the last day drawn, never the day after. Below `sm` (and from `sm` to `lg` for 2 or 4 columns) an odd count makes Total span the row (`totalSpans`; `max-sm:[&>*:first-child]:col-span-2` on the StatRow): five figures are 1 + 2 + 2 at 390, "Penalty −2" no longer alone.
- **H10** (`admin/TodayAgenda.tsx`): the row puts the time beside the name only from a 26rem (416 px) container, not 20rem. At 1280 Today's column is about 360 px, so the time now sits above the name and the long class name has about 330 px: two lines (C9: about 240 px, three). 1440 (about 425 px) and 1024 (one column) keep the time beside the name. A phone stacks too (more room for the name).
- **P12** (`student/StudentOverviewTab.tsx`, new pure `src/lib/personTitle.ts`): the Ended table's Teacher cell joins a leading title to the next word with a no-break space (`keepTitleWithName`: Thầy, Cô, Mr, Ms, Mrs, Miss, Mx, Dr, Teacher, Anh, Chị, Ông, Bà; NFC or NFD) and balances its lines, so "Thầy Hoàng / Minh Tuấn", never "Thầy" alone. The session rate's stacked note is held to 11rem (`inline-block max-w-[11rem]`), so its one-line width no longer claims the table and the Class and Teacher columns get the room back.
- **S20** (`TimeGridView.tsx`, `gridLayout.belowCueChoice` / `belowCueLabel`): of the lessons at the opening's minute, the "↓" cue names and focuses the ones that run; cancelled ones only when nothing at that time runs, each said "(cancelled)"; "today's first lessons" for two or more, joined with "and". The captured Wednesday now reads "Show today's first lesson, below the window: 17:30, Starters Stars (Mon/Wed)" (it named the cancelled lesson too, as one lesson). The grid's opening keeps its rule.
- **D2** (`admin/teacher/TeacherProfileAudit.tsx`): the profile's audit log writes its times with `dateTimeText(.., { seconds: true })`, on Hanoi's clock, in the table and the phone rows, as the Data log does ("2 Dec 2026, 07:27:34"). Also moved to `schoolDateTime.ts`, as R13 listed: `assignments/AssignmentByStudentView.tsx` (the submitted date), `tabs/AuditClipsTab.tsx` (the consent date), `DemoAccessManager.tsx` ("Last set 2 Dec 2026, 07:27.").
- **D3** (`admin/tabs/DataTab.tsx`): every raw-log "View" is named for its row with a visually hidden tail: "View the change: update enrollment, 2 Dec 2026, 07:27:34" (the visible word first, so label-in-name holds). The phone rows' "View details" too, and it gets the focus ring the table's View has (it had none).

## Process: the screens say when their state is not in place

The lead's capture tool now shoots at `data-preview-ready` and draws `data-preview-error` into the frame. My screens were checked against that:

- **P-6** (`c8adm-schedule-week-scrolled` at 1024 x 768): the lead's C14 test frame (`aurelia-cont-shots/c14test/admin/c9-schedule-scrolled-1024x768.png`) shows the box under the bar (the key at y 65-110, the card's foot at y 762 of 768): R13's frame was the old tool's. To make sure it cannot pass silently again, `unfaithful` (c8adm.ts) no longer exempts a lift capped by the page's end: a box not under the bar is an error whatever stopped the scroll (the reason names the cap when there is one), and a window-sized box running past the window's bottom is one too.
- **S19's own check**: the three Schedule screens (`c8adm-schedule-week`, `-week-scrolled`, `-phone-scrolled`) check before ready that every class number drawn in the box's view is named by the key, its entry wholly on screen (inside the window, the box's width, under the bar, its name not running past its line); else `data-preview-error` ("the number 2 is drawn in view and the key does not name it"). New `c8adm-schedule-phone-crowded` (five numbered classes: Flyers Comets and Movers Sparks beside Sunday's 15:00 Kindy Sunbeams) also checks its key is the filtered one. It lives in c8adm.ts so it needs no new registration, and its `c8adm-` id matches c14-shoot's planned-screen pattern.
- **P-2** (`c9adm-home-today`): ready is set only once Today's heading and its first row are on the first screen (`notOnFirstScreen`), the lift retried for two seconds; else `data-preview-error` with the heading's y and the lift. The six-second hold after ready stays.
- Every c7adm / c8adm / c9adm plan that never settles sets `data-preview-error` ("the part to show never settled in 20 s"), not only a console line; a lifted c7adm part not on the first screen is an error too.
- **The 1024 x 900 claim (C9) is withdrawn.** R13's `c9-week2-1024x900` shows the box sized to the window ("↓ 17:30", the box past the window's bottom). By that frame's measures (the box's top about 482, its header about 128 px) the room is 402 px against a floor of 384: inside `BOX_MODE_BAND` (24), so once an earlier fit chose the window (before the key's second line and the chips settled) the box keeps it. Behaviour unchanged: R13 calls it acceptable with the cue, and one page scroll shows about ten hours. 1440 x 900 is fitted to the first screen (seen in `c9-week2-1440`). No screen claims a mode now.

## Shots (lead's `c14-shoot.mjs`, lines as `area name WxH query`)

All my screens are planned (`c7adm-`, `c8adm-`, `c9adm-`): the tool waits for ready or error. Phone lines are 390 (a 520 x 864 frame). The teacher audit tab is not a planned screen (7 s settle).

```
admin c10-schedule-390-first 390 screen=c8adm-schedule-week
admin c10-schedule-390-scrolled 390 screen=c8adm-schedule-phone-scrolled
admin c10-schedule-390-crowded 390 screen=c8adm-schedule-phone-crowded
admin c10-schedule-first-1024x768 1024x768 screen=c8adm-schedule-week
admin c10-schedule-scrolled-1024x768 1024x768 screen=c8adm-schedule-week-scrolled
admin c10-schedule-scrolled-1280x720 1280x720 screen=c8adm-schedule-week-scrolled
admin c10-schedule-scrolled-1366x650 1366x650 screen=c8adm-schedule-week-scrolled
admin c10-week2-1440 1440 screen=c7adm-schedule-week-2
admin c10-week2-1024x900 1024x900 screen=c7adm-schedule-week-2
admin c10-home-today-1280 1280 screen=c9adm-home-today
admin c10-home-today-1024x768 1024x768 screen=c9adm-home-today
admin c10-home-1440 1440 screen=c7adm-home
admin c10-points-1280 1280 screen=c8adm-points
admin c10-points-390 390 screen=c8adm-points
admin c10-points-dark-1280 1280 screen=c8adm-points&theme=dark
admin c10-student-ended-1280 1280 screen=c7adm-student-ended
admin c10-audit-log-1280 1280 screen=c8adm-audit-log
admin c10-teacher-audit-1280 1280 screen=admin-teacher&tab=audit
admin c10-teacher-audit-390 390 screen=admin-teacher&tab=audit
admin c10-reception-1280 1280 screen=admin-reception
admin c10-reception-390 390 screen=admin-reception
```

| Shot | What it should show |
|---|---|
| c10-schedule-390-first / -scrolled | S19: "Numbered boxes:" on its own line, then "1 Starters Stars (Mon/Wed)" and "2 Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)" wrapped, both whole; every "1" and "2" in view named; about nine hours after the scroll |
| c10-schedule-390-crowded | S19's long period: "Numbered boxes on the days in view:" with the classes numbered on Wednesday to Friday only; no red band |
| c10-schedule-*-1024x768 / 1280x720 / 1366x650 | as C9 (the key over the days), the box under the bar; a red band if not (P-6) |
| c10-week2-1440 / -1024x900 | 1440 fitted to the first screen; 1024 x 900 window-sized with "↓ 17:30" (the corrected claim) |
| c10-home-today-1280 | P-2 and H10: Today beside "Needs a decision", the time ABOVE each class name, the long name on two lines |
| c10-points-1280 / -390 / -dark | P11: the last step a day wide at the total, the axis the whole month with "Today" labelled; at 390 Total alone on the first row, then 2 + 2 |
| c10-student-ended-1280 | P12: "Thầy Hoàng / Minh Tuấn" (never "Thầy" alone), the rate's note narrower |
| c10-teacher-audit-1280 / -390 | D2: "<d> Dec 2026, hh:mm:ss" on Hanoi's clock |
| c10-audit-log-1280, c10-reception-* | unchanged look (D3's names are spoken only); keep the 92 |

## Lead-only lines

1. `scripts/pgtest/run.mjs`, after "schedule grid c9adm":
   `{ name: "schedule grid c10adm", file: "schedule-grid-c10adm.test.mjs", migrations: [] },`
2. `src/components/aurelia/ChartFrame.tsx` (carried from C9, optional): a `titleSize?: "h2" | "h3"` prop, so `PointsBreakdownChart` can drop `className="[&_h4]:text-hec-h3"` (R13 code quality).
3. `docs/DESIGN_SYSTEM.md` (R13 code quality): one line naming `src/lib/schoolDateTime.ts` (`dateText`, `dateTimeText`) as the writer of a moment on admin screens, so the next screen adds no formatter of its own.
4. `src/components/admin/reports/ForensicPaymentTrail.tsx:72` (finance's file, carried): `whenOf` can return `dateTimeText(r.p.occurred_at)`.

## Not done, and why

- R13's further D2 suggestions: the three local en-GB helpers (`tabs/ReceptionTab.tsx:112`, `profile/profileKit.tsx:190`, `AttendanceRepairTool.tsx:31`) are left. They already write day first ("2 Dec 2026"); only a moment near midnight on a device outside UTC+7 differs. Reception passed at 92 and profileKit is shared by every profile, so I did not touch them in this round. I did not extend the `school-month-stamps` scan as R13 suggests: it would fail on finance's files and on those three helpers until they move; `schedule-grid-c10adm` section 6 holds the four admin files moved here instead.
- Not in this round's list, carried: S16's cue band, N7 / B8, N9 and N12 (Layout, the lead's), the edge shade in `UnderlineTabs` (the kit), payroll on every home arrival, `formatVND` strings in RowItem `numeric` fields, `CUE_TARGET_OVERLAP`'s 44, P-7 (the preview's "today" follows the real date).
- `schedule-grid-c9adm.test.mjs` section 6 (Thead's `insideScrollBox` cut from its source and run with `new Function`) is dropped, as R13 asked: the lead's `aurelia-thead-sticky.test.mjs` renders the real component. That suite's other checks that described C9's shape (the phone's one-line key, the cue's name, the chart's last step and ticks, the raw log's `dateTimeText` count) now follow C10.

## New strings (admin pages are English only; Vietnamese drafts for review)

| English | Vietnamese draft |
|---|---|
| Numbered boxes on the days in view: | Các ô đánh số trong những ngày đang xem: |
| Class names for the numbered boxes on the days in view | Tên lớp của các ô đánh số trong những ngày đang xem |
| Show today's first lessons, below the window: 17:30, A and B | Xem các buổi học đầu tiên hôm nay, ở phía dưới: 17:30, A và B |
| ... A (cancelled) | ... A (đã hủy) |
| Today (the chart's tick) | Hôm nay |
| View the change: update enrollment, 2 Dec 2026, 07:27:34 | Xem thay đổi: update enrollment, 02/12/2026, 07:27:34 |
| View details of the change: ... | Xem chi tiết thay đổi: ... |
| Last set 2 Dec 2026, 07:27. | Đặt lần cuối 02/12/2026, 07:27. |
