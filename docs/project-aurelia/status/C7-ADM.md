Where I am / next step: done. Every item of the R10-ADMIN brief that lives in my files is written and committed on `aurelia/c7-adm` (cut from main `208b345d`); diff read hunk by hunk. Suites run here: schedule-grid-c7adm 43/43 (new), schedule-grid-c6adm 63/63 (updated), schedule-grid-c5adm 38/38 (updated), navigation-reachability 115/115, admin-balances 60/60, money-write-paths 20/20, teacher-pages-c1 84/84; the parse check passes on every changed file. Nothing type-checked, built or rendered (shared PC). Next: the lead registers the new suite in `run.mjs` (line below), sets `--hec-sticky-top` in Layout, type-checks, captures the URLs below and integrates.

# C7 ADM: the administrator portal, corrective round 7

Brief: `aurelia-cont-reviews/R10-ADMIN.md`. Presentation and flow only: no rpc, write, calculation, permission, migration or edge-function change.

## Major P6: the Ended row on a phone (`student/StudentOverviewTab.tsx`)

- The phone row's dates are two fields, **From** and **To** ("Now" with no end date), as the Enrolments tab writes them. Neither is wider than its half of the row, so nothing is printed over the session rate.
- **Session rate** is no longer `numeric` in that row: Money keeps the amount whole by itself, and its note ("this child's own rate; class fee now 300.000 ₫") wraps under it inside its own half instead of running into Discount.
- Same risk, Data's audit log (`admin/tabs/DataTab.tsx`): its phone row's "When" (`toLocaleString()`) is no longer a one-line `numeric` field; it wraps at its spaces.
- The lead's RowItem guard (a numeric value can never spill) is still wanted: these fixes are per row.

## The Schedule (`calendar/TimeGridView.tsx`, `calendar/lib/gridLayout.ts`)

- **S12 and S13 together: the "↑ earlier" cue moved into the day row.** Each day's header is its button over a **cue line** (`CUE_LINE`, 28 px), and the cue is a button filling that line (the column's width × 28 px), so its press area covers no lesson (S13). The line is drawn only while some lesson can be scrolled wholly above the view (`cueLineNeeded`, measured as the grid would scroll WITHOUT the line, so drawing it never flips the answer; a grid that does not scroll keeps no empty line). The opening keeps no band for the cue any more (`openingPlan` lost its third rule and `boxUnderCue`), so at 1024 x 900 the week no longer runs the axis on by two empty evening hours (S12). When the line comes or goes the grid opens again for the new view, before the paint.
- **S11: hour labels sit just under their lines** (`hourLabelTop`), not centred on them, so the day view opened at its top shows its first hour whole, and so does any hour line the grid opens on. The opening also prefers a place where no label straddles the top edge (`labelCut`, a preference only: never at the price of a box or of the first lesson). Labels are one line with no leading (`HOUR_LABEL_H` 16).
- **S14:** the class name and the teacher's name in a box are `text-balance` ("Thầy Phạm / Văn Sơn").
- **Performance (R10 2.3):** one `document.fonts` listener for the grid (`fontTick`, part of each box's fit signature) instead of one per box.
- Openings, worked in the suite on the preview's week-2 with the cue line taken from R9's view heights: 1024 x 768 and 1280 x 800 open at 17:23 (today's 17:30 near the top); **1024 x 900 at 16:02** (the weekend's 15:00 lessons above with their cues, today's whole, no hours added); 1280 x 900 and 1440 x 900 at 14:53 (the 15:00 lessons whole 8 px under the day row, today's whole below them). No size runs the axis on.
- **Trade-off to note:** the cue's target is the column's width by 28 px, not 44 px tall. A 44 px line would cost 16 px more of every first screen (and move 1280 x 900's opening to 16:02, pushing the 15:00 lessons above). R10's own S13 fix accepted ending the press area at the band. If 44 is required: set `CUE_LINE = 44` (one constant) and update the c7 suite's 1280/1440 expectation.
- 1280 x 900, Information hierarchy: today's lessons are whole but low (the box cannot scroll to 17:22 without adding an hour, which S12 rejects). Not changed further.

## N8: sticky headings under the shell's bar

- The List view's date headings (`calendar/AgendaView.tsx`) are `sticky top-[var(--hec-sticky-top,0px)]`: they pin under the shell's top bar once Layout sets the variable (0 without it, as today).
- The grid's day row stays `sticky top-0`: it sticks to the grid's own scroll box, not the window, so it must not take the bar's offset (comment in place). No other `sticky top-0` in my calendar / schedule files. Table heads (`Thead`) are the primitive's (lead).

## The home (`admin/tabs/OverviewTab.tsx`, `admin/class/ClassCalendarEnhanced.tsx`)

- **H8b:** the class page's Add a lesson now also invalidates `["today-agenda"]`.
- **H9:** "3 lessons today" is `inline-block -my-2.5 py-2.5`: the 44 px press area stays, its padding no longer grows the sentence's line.
- `schedule/GlobalCalendar.tsx`: the Today refresh's comment now says it duplicates the guarded change's own (R10 code quality); kept so Today does not depend on that hook's key list.

## Consistency

- **One dash for a time range, the en dash**, as the Schedule's boxes: `src/lib/classSlotsLine.ts` (`TIME_RANGE_DASH`; the profile's "Weekly lessons" and the class header), the class page's lesson list (`ClassCalendarEnhanced`), the lesson sheet (`SessionDrawer`, `SessionDetailDrawer`), the weekly slots table and phone rows (`RecurringSessionsManager`).
- `slotParts` returns the slots as parts; the profile renders them instead of splitting the joined line (R10 code quality).
- **The copied link style** (`ROW_LINK_STRETCH` in `pages/FamilyDetail.tsx`) needs RowItem to take a `state` (lead-only, line 2 below); FamilyDetail is left as it is until then.
- `StatusBadge`'s 18-character rule: in the primitive (lead's); none of my files passes it a composed label that needed a change.

## Capturable states (`preview/visual-ux/screens/c7adm.ts`, registered in `screens/index.ts`)

Nothing scrolls. Each screen waits until its part is drawn and has not moved for three ticks, then LIFTS the page (a negative top margin on `#root`; the window and `<main>` stay at 0) so the part is 16 px under the shell's top bar, and sets `<html data-preview-ready>`. The capture tool waits for that attribute; `captureBeyondViewport` no longer matters. Do not add C6 LI's `&lift=` to these screens.

Base `http://localhost:8091/?screen=<id>`; phone: `http://localhost:8091/phone.html?w=390&h=844&q=screen%3D<id>`; dark: add `&theme=dark` (in the phone frame: `q=screen%3D<id>%26theme%3Ddark`).

| Screen | Size | What it shows |
|---|---|---|
| `c7adm-home-today` | 1024 x 768, 1024 x 900 | Today at the top of the first screen (two lessons over, "Register not taken") |
| `c7adm-home` | 1440 x 900; 1024 x 900; 1440 x 900 `&theme=dark` | the home from its top once settled: Today beside the decisions at 1440; H9's even line spacing at 1024; **dark mode** |
| `c7adm-student-ended` | 1280 x 900, and the phone frame at 390 | the Ended table at the top: at 1280 the table; at 390 (P6) "From 15 Jun 2026 / To 15 Aug 2026", then "Session rate 280.000 ₫ / this child's own rate; class fee now ..." whole in its half |
| `c7adm-student-weekly` | 1280 x 900 | the Movers class block at the top: "Weekly lessons Tue 17:30–19:00, Thu 17:30–19:00" beside the session rate |
| `c7adm-schedule-week-2` | 1024 x 768, 1024 x 900, 1280 x 800, 1280 x 900, 1440 x 900; 1280 x 900 `&theme=dark` | the cue line in the day row ("↑ 09:00", "↑ 2 earlier"), no empty evening hours at 1024 x 900, hour labels whole, balanced teacher names |
| `c7adm-schedule-phone` | phone frame at 390 | **the Schedule at 390**: the calendar lifted to the top, the grid's columns at today |
| `c6adm-schedule-day` | 1280 x 900, 1024 x 768 | S11: the day view's first hour label whole ("16:00" was half under the day row) |

## Lead-only lines

1. `scripts/pgtest/run.mjs`, beside "schedule grid c6adm":
   `{ name: "schedule grid c7adm", file: "schedule-grid-c7adm.test.mjs", migrations: [] },`
2. `src/components/aurelia/DataTable.tsx`, RowItem (so FamilyDetail can drop its copied stretch classes): in `RowItemProps` add
   ```ts
   /** History state for the `to` link (where "Back" leads from the page it opens), as react-router's Link takes it. */
   state?: unknown;
   ```
   take `state` in the destructuring (`({ title, description, leading, trailing, fields, actions, to, state, href, selected = false, className, ...rest }, ref)`) and write `<Link to={to} state={state} className={stretch}>`. Then in `src/pages/FamilyDetail.tsx` the phone row becomes `to={`/students/${student.id}`} state={familyReturn} title={student.full_name}` without `className={ROW_HOVER}`, and `ROW_LINK_STRETCH` / `ROW_HOVER` are deleted (I can do that edit next round, or the lead with the prop).
3. Layout's `--hec-sticky-top` (the lead's own task): AgendaView already reads it.

## Not mine, left

N7 (classroom tools tab), N9 and N10 (Layout), the edge shade in `UnderlineTabs` (primitive), `whenOf` in `ForensicPaymentTrail.tsx` and Reception's count grammar (reports / reception owners), payroll on every home visit (`useFinanceSummary`, shared), `listUsers` one-account lookup (needs backend).

## New strings (admin pages are English only; Vietnamese drafts for review)

| English | Vietnamese draft |
|---|---|
| From | Từ |
| To | Đến |
| Now | Hiện tại |
