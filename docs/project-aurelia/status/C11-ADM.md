Where I am / next step: done. Every R14-ADMIN item in the lead's C11 list is written and committed on `aurelia/c11-adm` (cut from main `acb2f5a6`); the diff was read hunk by hunk. Suites run here, all green: schedule-grid-c11adm 60/60 (new), -c10adm 66/66, -c9adm 81/81, -c8adm 75/75, -c7adm 43/43, -c6adm 63/63, -c5adm 38/38, navigation-reachability 120/120, admin-balances 60/60, money-write-paths 20/20, school-month-stamps 40/40, approvals-lib 50/50, aurelia-thead-sticky 7/7; the parse check passes on every changed file; the app type-check is clean (foot of this note). Nothing built or rendered (shared PC). Next: the lead registers the new suite in `run.mjs` (line below), shoots the list below with `c14-shoot.mjs` and integrates.

# C11 ADM: the administrator portal, corrective round 11

Brief: `docs/project-aurelia/reviews/R14-ADMIN.md`. Presentation and flow only: no rpc, write, calculation, permission, migration or edge-function change (one read of names added for D4, below). The Schedule (91) and admin navigation (92) passed: kept.

## Not mine: R1 (Major) and R2

"Now on the TV" (`reception/NowOnTv.tsx`, `lib/receptionNow.ts`) is session `c40b8b10`'s. **Fixed by the lead** on main at `85d896b2`. Not edited here (this branch predates that fix).

## The Minors

- **H11** (`admin/AdminAlerts.tsx`, `RowBody`): a decision row's detail is the row grid's SECOND row, from the words' column to the row's end (`col-start-2 col-end-5 row-start-2`), with `text-pretty`. The title, the figure and the action keep the first row. At 1280 a detail had about 280 px between two fixed columns ("waiting for a / person", "before / December 2026" beside 184 px of empty cells); now about 490 px, so R14's details are one line each. Every cell is placed explicitly, so the detail stays after the title in the reading order (a row without a link is read title, detail, figure, action, as before).
- **P13, the Class column** (`student/StudentOverviewTab.tsx`, Ended table): the class's `Td` gets `min-w-[8rem] text-balance`, like the teacher's beside it. "Summer Camp 2026" takes at most two lines ("Summer / Camp 2026"), not three; the room comes from the session rate's column (about 60 px over its narrowest in R14's frame).
- **P13, the phone chart** (`lib/pointsBreakdown.ts` `chartAxis`, `NARROW_CHART_PX` 440, `HALF_MONTH_END` 15; `student/PointsBreakdownChart.tsx`): on a frame under 440 px the axis is the month's first half (the 1st to the end of the 14th) while the last day drawn is in it, then the whole month. On the 4th at 390 the month so far is about 77 px of the plot (C10: 35 px); today is still a tick and no tick falls past the axis (swept for every month length and day). The frame's width is measured before paint (a `ResizeObserver` on `ChartFrame`'s figure, through its forwarded ref); not yet measured, or 440 px and wider: the whole month, as C10 drew it.
- **P14** (`lib/pointsBreakdown.ts` `splitByMonth`, `outsideNote`, `runningTotalByDay(rows, start)`, `chartPoints(series, lastDay, { month, opening })`; the chart): the line is drawn from the rows dated IN the month, in date order (stable); rows dated outside it are counted in the figures (the total is still what the month column says) and start the line from the 1st, so the line ends at that same total and its days only go forward. A quiet line under the chart says so: "1 entry dated outside December 2026 (10 points) is in the total; the line counts it from the 1st." Every row outside the month: the opening level, flat. `chartPoints` without the month (C10's callers) is unchanged. **The fixture** (`preview/visual-ux/screens/adminWorld.ts`): each point row is dated inside the month it is filed under, from Hanoi's day read from `Date` (homework 6 days back, else the month's 1st; participation 3 days back, else today): on the capture's Wed 2 Dec, the 1st and the 2nd.
- **S21** (`calendar/TimeGridView.tsx` `BelowCue`; `gridLayout.belowCueCancelled`, `belowCueLabel({ word })`): when every lesson the "↓" pill points at is cancelled (a cancelled one is chosen only when nothing at that time runs), the pill's time is struck through and carries the cancelled glyph the box itself uses (`STATUS_ICON.canceled`): "↓ Today ~~17:30~~ ⦸". The name now STARTS with the pill's words: "Today 17:30: show today's first lesson, below the window: Tiếng Anh ... (cancelled)", so "click Today 17:30" (and "click 17:30" when the pill drops its word) matches it (WCAG 2.5.3). `data-cue-cancelled` marks it for the preview's check.
- **S22** (`TimeGridView.tsx`; `gridLayout.keyChangeScroll`): (1) after the person has moved the grid, the days in view are taken up only once the box's scroll has stopped for `KEY_SETTLE_MS` (160 ms), never in the middle of a swipe; before any touch, at once (the opening and the captures are unchanged). (2) When the key then changes ONLY with the days in view (the period's entries the same) and the grid was moved, the box is not fitted again: its height stays, and its scroll moves by the key's change in the same commit, so every hour stays where it was on screen. The key's arrival, a box turning short or long, and an untouched grid are fitted as before. Modelled in the suite: a swipe from Monday to Sunday over the crowded week leaves 17:30 under the finger to the pixel while the key changes on the way.
- **S23** (`gridLayout.growNumbers`, `TimeGridView.tsx`): only the classes with a numbered box get a number, 1, 2, 3 in the order of their first lesson (classNumbers' order), with no gap. Grow-only for the mounted period: a narrower window numbers a new class after the others; a wider one never takes a number back, so a class keeps its number within a visit (R8 S8). A box is fitted for its number's width (its digits), so "·" before the number arrives and "1" after are one fit; a key entry waits for its number (never "0"). On the captured week the key reads "1 Starters Stars (Mon/Wed)", "2 Tiếng Anh ..." (Movers Sparks, never short, has no number).
- **D4** (`admin/teacher/TeacherProfileAudit.tsx`): the column is "Changed by" and names the account: its `profiles.display_name`, read for the distinct actor ids with the caller's own client (RLS decides), as ApprovalInbox, MoneyChangesReview and CancelOverridesReview read them. "System" for no account; "Unknown account" when no name is found (the id stays in the cell's `title`); "…" while the names load; "Name could not be read" when that read fails. The phone rows say "Changed by: <name>". **This is the round's one data change** (a read of names: no write, no rpc). If the lead rules it out, drop the `actorNames` query and the cells become a plain label.
- **D5** (the house toast; the 20 admin files below): `import { toast } from "sonner"`, as the rest of the app does (151 files; the same `toast` `@/components/ui/sonner` re-exports), never `@/hooks/use-toast`'s glass toast with its overshoot spring at the bottom right over the tools tab. Each `toast({ title, description, variant: "destructive" })` is `toast.error(title, { description })`, the others `toast.success(...)`; a dry run and a scan's count are plain `toast(...)`. DataTab's raw-log read raises no toast now: "Logs loaded / 30 log entries retrieved" and "Failed to load logs" repeated the live "30 entries" line and the ErrorState. A temporary password (TeacherForm, TeachingAssistantForm) stays until "Done" (`duration: Infinity`, sonner's cancel button, a 44 px target in `ui/sonner`): it is shown only there, and 4 s (the old toast's 5 s) were too short to copy it.
  Files (under `src/components/admin/`): `AccountInfoManager`, `AdminJournalViewEnhanced`, `AdminUsersManager`, `AnnouncementManager`, `ClassForm`, `EnrollmentManager`, `EnrollmentRequestsManager`, `FamilyForm`, `LeaderboardResetControl`, `ManualPointAdjustment`, `PointHistoryDialog`, `PointsResetControl`, `SessionGenerator`, `StudentForm`, `StudentLinkDialog`, `TeacherForm`, `TeachingAssistantForm`, `XPSettingsManager`, `tabs/DataTab`, `teacher/TeacherProfileFilesNotes`.
  Not mine, still on the old toast (for the lead and the finance builder): finance's `admin/DiscountManager`, `admin/PayrollManager`, `admin/SiblingDiscountCompute`, `admin/TuitionBulkDownload`, `admin/discount/AssignDiscountModal`, `admin/discount/EditDiscountModal`, `admin/discount/StudentDiscountsTab`, `admin/money-guard/useMoneyChange.ts`, `admin/money-guard/useMoneyInput.ts`, `student/BillFreezePanel`, `student/FreeTrialPanel`, `student/TuitionCard`; the student's `student/AvatarPicker`; the teacher's `pages/TeacherBooks`, `pages/TeacherVideoDashboard`. Once they move, the shell's old `<Toaster />` can go.

## Process (P-7): the pinned clock

- The capture pins the page's clock to Wed 2 Dec 2026, 15:00 Hanoi (`c14-shoot.mjs` `SHOT_NOW` 2026-12-02T08:00:00Z; `Date` shifted before the page loads). Checked: every admin preview reads today from `Date` (`helpers.ts` `day`, `hanoiToday`, `hanoiDay`, `hanoiMonth`, `iso`); none hard-codes it (c7adm, c8adm, c9adm, adminWorld; the new suite checks). So the captures show the Wednesday the grid suites model (`schedule-grid-c10adm`'s week; `-c11adm`'s `TODAY`). Wednesday's 17:30 has Starters Stars running beside the cancelled lesson, so the ordinary first screens point at a running lesson; S21's state has its own screen (below). The c7adm point rows no longer cross into November (adminWorld fixed, P14).
- **R14's three untrue claims, corrected:**
  1. *The key's numbers.* C10's note said "1 Starters Stars" and "2 Tiếng Anh ..."; the frames read 1 and 3. With S23 the key numbers only the classes it lists, so on this week it reads 1 and 2. Every whole-period key is now checked by the screen itself: a skipped number sets `data-preview-error` ("the key's numbers read 1, 3: a number is skipped").
  2. *1024 x 900.* No claim of the box's mode at 1024 x 900 any more (C9's and C10's are both withdrawn). The mode follows the day and the fit (`gridBoxHeight`, `BOX_MODE_BAND`); with the clock pinned it has one answer, and this round changes nothing there. The frame is in the list only to show nothing moved.
  3. *The Class column.* C10 said the Class and Teacher columns got the room back; only the teacher did. Now the class's cell has 8rem and balanced lines (P13 above): at most two lines for "Summer Camp 2026".
- C10's note named "Wednesday to Friday" for the crowded phone frame from the suite's Wednesday; with the clock pinned the frame opens on that same Wednesday.

## New preview screens (in `c8adm.ts`, so no new registration; `c8adm-` ids are planned screens for `c14-shoot.mjs`)

- `c8adm-schedule-cancelled-first`: the Schedule's week with today's lessons that run taken out (by the page's own today), so today's first lesson is the cancelled 17:30 one. Its check: the "↓" pill is drawn cancelled (marked, struck through), its name contains what it shows and says "(cancelled)"; and the key check of the other Schedule screens.
- `c8adm-points-outside`: `c8adm-points` with one more row filed under this month but dated the last day of the month before. Its check: the line under the chart says the entry is in the total.
- `c8adm-teacher-audit`: the teacher profile's Audit tab lifted to its rows (R14's 390 frame ended at the tab strip), ready once the names are read. Its check: no id fragment, "Changed by" present.

## Shots (lead's `c14-shoot.mjs`, `area name WxH query [wait=ms]`; a bare width as in C10's lines, 390 the phone frame)

```
admin c11-home-today-1280 1280 screen=c9adm-home-today
admin c11-home-today-1024x768 1024x768 screen=c9adm-home-today
admin c11-home-1440 1440 screen=c7adm-home
admin c11-home-390 390 screen=c7adm-home
admin c11-student-ended-1280 1280 screen=c7adm-student-ended
admin c11-points-1280 1280 screen=c8adm-points
admin c11-points-390 390 screen=c8adm-points
admin c11-points-dark-1280 1280 screen=c8adm-points&theme=dark
admin c11-points-outside-1280 1280 screen=c8adm-points-outside
admin c11-points-outside-390 390 screen=c8adm-points-outside
admin c11-schedule-cancelled-390 390 screen=c8adm-schedule-cancelled-first
admin c11-schedule-cancelled-1024x768 1024x768 screen=c8adm-schedule-cancelled-first
admin c11-schedule-390-first 390 screen=c8adm-schedule-week
admin c11-schedule-390-scrolled 390 screen=c8adm-schedule-phone-scrolled
admin c11-schedule-390-crowded 390 screen=c8adm-schedule-phone-crowded
admin c11-schedule-first-1024x768 1024x768 screen=c8adm-schedule-week
admin c11-schedule-scrolled-1024x768 1024x768 screen=c8adm-schedule-week-scrolled
admin c11-schedule-scrolled-1280x720 1280x720 screen=c8adm-schedule-week-scrolled
admin c11-week2-1024x900 1024x900 screen=c7adm-schedule-week-2
admin c11-teacher-audit-1280 1280 screen=c8adm-teacher-audit
admin c11-teacher-audit-390 390 screen=c8adm-teacher-audit
admin c11-audit-log-1280 1280 screen=c8adm-audit-log
```

| Shot | What it should show (Wed 2 Dec 2026, 15:00 Hanoi) |
|---|---|
| c11-home-today-1280 / -1024x768 / -1440 / -390 | H11: each decision's detail under its title, running under the figure and action columns ("Bills, changes and lessons waiting for a person" and "1.350.000 ₫ owed from bills before December 2026" on one line each at 1280); Today as C10 |
| c11-student-ended-1280 | P13: the Class cell on two lines ("Summer / Camp 2026"), not three; the teacher as C10. Below, the chart's line only going forward (P14) |
| c11-points-1280 / -dark-1280 | the whole month's axis, "Today" at the 2nd, the last step a day wide at the total (C10's P11 kept) |
| c11-points-390 | P13: the axis the 1st to the 14th, the month so far a seventh of the plot, not a sliver; ticks "Today" and "8 Dec" |
| c11-points-outside-1280 / -390 | P14: no backwards line; under the chart "1 entry dated outside December 2026 (6 points) is in the total; the line counts it from the 1st." |
| c11-schedule-cancelled-390 / -1024x768 | S21: "↓ Today ~~17:30~~ ⦸" at 390; "↓ ~~17:30~~ ⦸" at 1024 where the column drops the word; a red band if not |
| c11-schedule-390-first / -scrolled / -first-1024x768 / -scrolled-1024x768 / -1280x720 | S23: the key reads "1 Starters Stars (Mon/Wed)", "2 Tiếng Anh ..." (no 3); a pill names the running 17:30 (not struck) |
| c11-schedule-390-crowded | "Numbered boxes on the days in view:", Wednesday opened, its numbers from the whole period's order |
| c11-week2-1024x900 | unchanged by this round (no mode claimed) |
| c11-teacher-audit-1280 / -390 | D4: "CHANGED BY Cô Nguyễn Thị Lan (admin)" beside "20 Nov 2026, 10:00:00"; at 390 the row with "Changed by: Cô Nguyễn Thị Lan (admin)" |
| c11-audit-log-1280 | D5: no "Logs loaded" toast over the tools tab; the "30 entries" line (P-5's lift carried, not this round) |

S22 is a swipe and cannot be shot: judged from the code and the suite's model. D5's toasts appear on a save; no planned screen saves.

## Lead-only lines

1. `scripts/pgtest/run.mjs`, after "schedule grid c10adm":
   `{ name: "schedule grid c11adm", file: "schedule-grid-c11adm.test.mjs", migrations: [] },`
2. `src/App.tsx` (D5, once the files under "Not mine, still on the old toast" have moved): remove the old Radix `<Toaster />`; then `docs/DESIGN_SYSTEM.md` can name sonner's `toast` as the one toast.
3. Carried from C10, still open: a `ChartFrame` `titleSize` prop (so `PointsBreakdownChart` drops `[&_h4]:text-hec-h3`); `ForensicPaymentTrail.tsx:72` `whenOf` (finance's).

## Older suites that follow C11

C11 changed shapes that older suites read as source text; their checks now follow (as C10 did for c9adm), and the C11 cases are in `schedule-grid-c11adm`:
- `-c5adm`: the numbers rule (classNumbers' order, given by `growNumbers`); the key's re-fit effect (`[keySig, allKeySig]`).
- `-c6adm`: a box's fit signature carries its number's digits.
- `-c9adm`: the cue button's `data-cue-cancelled`; the pill's time as its own span; the chart's `chartAxis`.
- `-c10adm`: the chart's `chartAxis`.

## Not done, and why

- R14's alternative for S21 (point at a later running lesson that day instead): not taken; the struck pill says what is there.
- D4's role beside the name ("(admin)"): a second read (`user_roles`). The preview's name carries "(admin)" only because the fixture's display name does.
- Carried, not in this round's list: S16's cue band, B8 / N7, N9, N12, the edge shade in `UnderlineTabs`, payroll on every home arrival, `formatVND` strings in RowItem `numeric`, `CUE_TARGET_OVERLAP`'s 44, P-5 (the audit-log capture's lift).

## New strings (admin pages are English only; Vietnamese drafts for review)

| English | Vietnamese draft |
|---|---|
| Today 17:30: show today's first lesson, below the window: A (cancelled) | Hôm nay 17:30: xem buổi học đầu tiên hôm nay, ở phía dưới: A (đã hủy) |
| Thu 17:30: show the first lesson on Thursday 3 December, below the window: A | Th 5 17:30: xem buổi học đầu tiên vào thứ Năm 3 tháng 12, ở phía dưới: A |
| 1 entry dated outside December 2026 (10 points) is in the total; the line counts it from the 1st. | 1 mục ghi ngày ngoài tháng 12/2026 (10 điểm) đã được tính vào tổng; đường biểu đồ tính mục này từ ngày 1. |
| Changed by / Changed by: | Người thay đổi / Người thay đổi: |
| Unknown account | Tài khoản không xác định |
| Name could not be read | Không đọc được tên |
| Done (the temporary password's toast) | Xong |

## Type-check

`node E:/hec-work/node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json`, run once from this folder after the last source change but a comment's wrap: exit 0, no diagnostics; `--listFilesOnly` shows it loaded 1549 files under `src/`. The preview files (`preview/visual-ux/**`) are not in that project; they passed the parse check.
