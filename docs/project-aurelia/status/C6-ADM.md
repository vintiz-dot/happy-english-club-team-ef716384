Where I am / next step: done. Every item of the R9-ADMIN brief that lives in my files is written and committed on `aurelia/c6-adm`; code review (medium) run on `641466b6..HEAD` and its findings fixed (below). Suites run here: schedule-grid-c6adm 68/68 (new), schedule-grid-c5adm 38/38 (updated), navigation-reachability 115/115 (one new case), admin-balances 60/60, money-write-paths 20/20. Nothing type-checked, built or rendered (shared PC). Next: the lead registers the new suite in `run.mjs`, applies the Layout lines below if wanted, type-checks, captures the URLs below and integrates.

# C6 ADM: the administrator portal, corrective round 6

Brief: `aurelia-cont-reviews/R9-ADMIN.md` (Major S9, Minors S3b, S10, H8, P5, the carried items, the capture gaps). Presentation and flow only: no rpc, write, calculation, permission, migration or edge-function change.

## Major S9: the Schedule opens where its box can scroll (`calendar/lib/gridLayout.ts`, `calendar/TimeGridView.tsx`)

- **The opening knows the box.** `openingPlan(lessons, first, axis, view, firstDay)` replaces `openingScrollTop`. `view` is the height of the hours in view under the day row (`el.clientHeight - dayRow.offsetHeight`). It takes the lowest scroll position at which (1) today's first lesson is at least 8 px under the day row and whole on screen, (2) no box is cut by the top edge, (3) no day that shows its "↑ earlier" cue has a box inside the cue's 28 px band. Where the box can scroll that far, that is the opening (C5's rule). Where it cannot (the axis ends an hour after the last lesson, so with evening lessons the box stops short, and the browser clamped C5's opening into the weekend's 15:00 boxes), the lowest such place the box CAN reach is taken: higher, so the earlier lessons are whole on screen too. Only when there is none (a short box) does the axis run on by whole empty hours (`extendMin`, drawn as ordinary hours) so the opening can be reached.
- **The cue never sits on a box.** `boxUnderCue`: a day's pill is not drawn while one of that day's boxes is inside its band (at any scroll position, not only the opening). The "above" set is read in a layout effect before the first paint, and again after every fit of the box (R9 (c): it was read at a scroll position the later fit no longer had).
- **The opening follows the box until the person moves the grid.** Each fit of the box (the key of numbered boxes arriving, the later `requestAnimationFrame` fit, a resize, the Filters) opens it again for the new height, until a wheel, touch, press, key or focus inside the grid; after that nothing moves it but a new period. The first lesson's day is passed, so a long lesson on another day starting at the same minute does not count as "today's lesson".
- **The cue's press** brings the earlier lesson in by the same rule (`openingPlan` with that lesson first): two back-to-back lessons both come in whole, no 8 px sliver.
- Worked on the preview's week-2 (`c5adm-schedule-week-2`, today a Tuesday; axis 08:00-20:00), heights modelled from R9's captures (in the suite): 1024 x 768 opens about 17:12 (today's 17:30 near the top, the 15:00 boxes above with their cues); 1024 x 900 opens 17:23 with the axis run on to 22:00; 1280 x 800 opens at the furthest the box scrolls, 16:58; 1280 x 900 and 1440 x 900 open at 14:34, the weekend's 15:00 boxes whole under Saturday's free cue band, today's 17:30-19:00 whole at the bottom. The suite also sweeps every view height 60-800 px for three openings (weekday 17:30, Saturday 09:00, Sunday 15:00): reachable, nothing cut, no pill on a box, the first lesson whole, everywhere.

## Minors in the grid

- **S3b** a name gets one more try before the key: `compact` (the narrow steps' side padding, `tracking-tight`; about 7 px more for a word), and its width is measured on the text itself (a Range's rectangles), not `scrollWidth` + 1 px. At 1024 a one-lane box (78 px) gives 64 px at full padding, 68 compact; "(Mon/Wed)" (about 64-65 px) now fits, so a 1024 week shows class names. `BOX_PADDING` holds each step's classes and pixels side by side (the suite checks they agree).
- **S10** at step 3 every part of the row (marker, start time, glyphs) is measured against the box's content edge with no tolerance (`rowFits`); a start time that does not fit goes to step 4 (a 37 px lane: case in the suite).
- **Performance** (R9 2.3): a box measures only when something that changes its fit changed (its text, size, state, marker number), and again when a font finishes loading.

## H8: the admin home's Today after a change

`["today-agenda"]` is invalidated after: the Schedule's drag move and its Undo (`schedule/GlobalCalendar.tsx`, GuardDialog `onDone`), the pay check (PayGuardDialog `onDone`), Add a lesson and the month's sync (`pages/Schedule.tsx`), a teacher's schedule transfer (`admin/TeacherScheduleTransfer.tsx`). The register sheet already did (C5).

## P5: "Pattern" (`student/StudentOverviewTab.tsx`, new `src/lib/classSlotsLine.ts`)

The profile's class facts say "Weekly lessons: Mon 17:30-19:00, Wed 17:30-19:00", the class page header's own line (`describeSlots`, moved out of `pages/ClassDetail.tsx` so the two say the same thing; Monday first, a day's slots by time, "9:00:00" written "09:00"). A class with no weekly slots says "Lesson length" instead. Each slot stays on one line, wrapping between them.

## Carried items

- **Tab strip edge cue**: the student, teacher and class pages' strips shade the end that has more tabs (`TAB_STRIP_EDGE_CUE` in `admin/profile/profileKit.tsx`, passed as `listClassName`): backgrounds only (two shades fixed to the ends, two page-coloured covers that travel with the tabs), so nothing measures or animates and a strip that fits shows nothing.
- **`listUsers`**: the three profiles find the linked e-mail through `admin/profile/linkedAccountEmail.ts`: the same call, held for a minute under Sign-in accounts' key (`["admin-users", ...]`, so its every change marks it stale), no retry, read again on a miss only when the list held is older than 5 s. **Needs backend** for the real fix: a one-account lookup (a `getUser` action in manage-admin-users or an rpc).
- **Reachability `sub=users`**: `navigation-reachability.test.mjs` now checks Reception's "Open access cards" (`/admin?tab=data&sub=users`) opens a route the admin may open and that Data reads `?sub=users` as Sign-in accounts.
- **Family phone rows** (`pages/FamilyDetail.tsx`): the child rows carry the way back to the family, as the table's links do (the title is the row's own stretched link; RowItem's `to` takes no state).
- **Not mine, left**: payroll on every home visit (`src/hooks/useFinanceSummary.ts` is shared with Reports > Executive; the fix is a bills-only read for the home's "Collected", or an option on that hook, for its owner); N6 and the phone top bar (`Layout.tsx`, lines below); N7 (`ClassroomToolsLauncher.tsx`, the teacher builder's this round); `StatusBadge`'s 18-character rule (primitive); `whenOf` page-local; `hec.directory.*` kept after sign-out (sign-out is `useAuth`).

## Lead-only lines

1. `scripts/pgtest/run.mjs`: `{ name: "schedule grid c6adm", file: "schedule-grid-c6adm.test.mjs", migrations: [] },` (beside "schedule grid c5adm").
2. `src/components/Layout.tsx`, the phone top bar repeating the record's name (R9 carried): after `const shownTitle = pageTitle(location.pathname, location.search, title);` add
   ```tsx
   // A record's page (a child, a class, a family, a teacher) names itself in its h1 just below: on a phone the top bar
   // names the section it belongs to instead ("Students"), so the name is not said twice (R9-ADMIN, carried).
   const phoneCrumbs = buildCrumbs(location.pathname, new URLSearchParams(location.search).get("tab"), location.search, title, role);
   const nameAt = title ? phoneCrumbs.findIndex((crumb) => crumb.label === title) : -1;
   const phoneTitle = nameAt > 0 ? phoneCrumbs[nameAt - 1].label : shownTitle;
   ```
   (import `buildCrumbs` from `@/lib/breadcrumbs`), and in the mobile header's title span (`{shownTitle}` beside the menu button) write `{phoneTitle}`. The browser tab and the desktop crumbs keep the name.
3. Optional: `TAB_STRIP_EDGE_CUE` could move into `UnderlineTabs` for every strip; `RowItem` could take a `state` for its `to` link (FamilyDetail works round it now).

## Capture URLs (no click; `preview/visual-ux/screens/c6adm.ts`, registered in `screens/index.ts`)

Base `http://localhost:8091/?screen=<id>`, reduced motion, light. The harness scrolls the WINDOW (`window.scrollTo`, never `scrollIntoView`) once the page has settled; `&scroll=0` stops it (take a fullPage capture and crop). Capture a scrolled screen with `captureBeyondViewport: false`. The c5adm screens' scroll follows the same rule now.

| Screen | Sizes | What it shows |
|---|---|---|
| `c6adm-schedule-week-2` | 1024 x 768, 1024 x 900, 1280 x 800, 1280 x 900, 1440 x 900 | S9: no box cut under the day row, no pill on a box, today's 17:30 lessons whole; S3b names in one-lane boxes at 1024; S10 two-lane boxes a number and one glyph, nothing clipped |
| `c6adm-schedule-week-3` | 1024 x 768, 1440 x 900 | S3b/S10 with Saturday's three lanes |
| `c6adm-schedule-day` | 1280 x 900, 1024 x 768 | S9 in the day view (R9: "17:00" cut under the day row) |
| `c6adm-home-today` | 1024 x 768, 1024 x 900, 1440 x 900 | the home brought to Today (two lessons over, "Register not taken"); `&scroll=0` for the top of the home |
| `c6adm-student-weekly` | 1280 x 900, 390 | P5: "Weekly lessons Tue 17:30-19:00, Thu 17:30-19:00" (Movers) beside the session rate |
| `c6adm-student-ended` | 1280 x 900, 390 | P3: the Ended table, "280.000 ₫" / "this child's own rate; class fee now …" |
| `c6adm-student-tabs` | 390 | the profile's tab strip with the shade at its right edge |
| `c6adm-class-tabs` | 390 | the class page's tab strip with its shade |

## Code review (medium) findings

- Fixed: a box is measured again for a new marker number and on a font load (the measure guard skipped them); the opening's first lesson is matched on its own day; the cue's press uses the opening's rule (back-to-back lessons left an 8 px sliver); focus moving into the grid counts as the person's move; the axis drops its run-on hours whenever there is nothing to open at; `linkedAccountEmail` has no retry and reads again on a miss only for an older list; the slot line sorts a day's slots by time (pre-existing: "9:00" sorted after "10:00").
- Restated, not dropped: C5's S4 (column from the top), S5 (two-digit marker) and float checks are now class-set checks in the c6 suite (R9 asked for the exact class strings to go).
- For the lead: register the new suite (line 1 above).

## New strings (admin pages are English only; Vietnamese drafts for review)

| English | Vietnamese draft |
|---|---|
| Weekly lessons | Lịch học hằng tuần |
| Lesson length | Thời lượng buổi học |
