# R3-FAMILY-HOME: independent third review of the family home, the child's learning portrait and the family navigation

Reviewer: independent, read-only; did not build any of this and did not write R1 or R2. Code read on HEAD `f457b799`, which contains `aurelia/fam-home-r3` (dd9055fd), `aurelia/fam-shell` and the navigation round; the in-scope family files are identical to `aurelia/fam-home-r3` (`git diff HEAD aurelia/fam-home-r3` touches only `src/lib/copy/student.ts`). Corrective diff read: `git diff fcd3a550 aurelia/fam-home-r3 -- src/ scripts/` (9 files). Schema and policies from `src/integrations/supabase/types.ts` and `supabase/migrations/` only; no database or network service was queried. Screenshots: `scratchpad/aurelia/review/w/h-family-{375,1280,dark-375,onechild-1280,error-375,empty-375,loading-375}.png` (375 captures are 520 px wide with the 375 px column at x 73-448, 1:1; y below is image px). Motion judged from code, not seen.

## 1. Verdicts

- Family home: 80/100 - NEEDS REFINEMENT (57 -> 77 -> 80)
- The child's learning portrait: 78/100 - NEEDS REFINEMENT (59 -> 74 -> 78)
- Family navigation: 77/100 - NEEDS REFINEMENT (R1 75 -> 77)

Every R2 Major the builders could fix is fixed, and the register now tells the truth about lessons that were not held. Nothing on the home is broken any more. What stands between these scores and 95 is no longer correctness; it is that almost every category is "excellent" (4) and none is "exceptional" (5), plus two categories held at 3 by the owner's open Homework-point decision. With that decision made, the three are 80 / 80 / 80: still well short of 95, and not because of anything blocked (section 7).

## 2. Scores

### Family home (`src/pages/FamilyDashboard.tsx`, `NeedsYouCard.tsx` UnreadAlert / TuitionRow, `FamilyAssistant.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One greeting line, then a raised band with one brass rule as the page's peak (h-family-375.png y 205-505); calm paper, one display line. At 1280 the band is a 1150 px card holding a name and one sentence, its right 60 % empty (h-family-1280.png y 320-605); the header's native "Install" control sits 12 px above the bell's centre line, in English (375 y 8-28, every capture). |
| Information hierarchy and usability | 15 | 4 | 12 | At 375 x 812 the first screen is greeting, tabs, the child's name, level line, "This week", tuition row, and "The latest lesson" with its date and badge (375 y 0-812): it belongs to the child. The one week fact is clerical ("This week's register: 1 of 1 marked lesson attended") where the brief's register is "Minh attended both lessons this week" (I6); no next lesson (H1.5). |
| Animation and interaction (from code) | 15 | 4 | 12 | Tab cross-fade opacity only at `motionDur.tab`, none at "off" (`FamilyDashboard.tsx:540-544`); Welcome once a day; nothing replays on refetch; band and strip static. Not seen. |
| Functional completeness | 15 | 4 | 12 | Register counts only held lessons in both paths (verified a); a possibly short register is disclosed under the register (verified b); the empty family has an action; failures are honest. Residuals: the band's week fact carries no caveat when lessons may be hidden (Major 1); the home never stores the child it shows, so the next child page asks "Who is this for?" (Major 2). |
| Navigation and discoverability | 10 | 4 | 8 | One assistant door (`Layout.tsx:231`); the bottom bar clears the last card (375 y 4280+); Homework one tap away still writes a point for the child (owner, R1 Major 4). |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow at 375, names wrap, the note badge is one line with its Vietnamese as a caption (375 y 735-785); tuition row square. |
| Accessibility | 7 | 4 | 5.6 | h1 greeting (+ sr-only "Family home") > h2 child > h3 parts > h4 earlier notes; `role="status"` unread alert; 44 px targets; bilingual retry labels. |
| Performance (from code) | 5 | 4 | 4 | Batched reads, profile request removed, dialog and recharts lazy; but `withApprovedLevels` and `withPoints` run one after another after `fetchChildren` (`:402`), a 4-step waterfall where the last two are independent. |
| Design consistency | 5 | 4 | 4 | Aurelia states, Section, Surface throughout; Homework is a heading plus a quiet card while Daily class reports is a raised card with no heading, side by side (375 y 840-1120 of crop 2; 1280 aside). |
| **Total** | | | **80.0** | Home bar 95, no category under 4: score not met; category floor met. |

### The child's learning portrait (`family/portrait/*`, `ThisWeek.tsx`, `ChildMore.tsx`, `familyDates.ts`, `PointsHistoryDialog.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Band as a cover, given-name initial ("C", "K"), level badge with dated approval (onechild-1280 y 250-535); the strip with Absent over "Vắng mặt" under its red mark and the key right below (onechild-1280 crop 2 y 375-540) is the best part of the page. Homework / reports cards in two styles; band's empty right half at 1280. |
| Information hierarchy and usability | 15 | 4 | 12 | Phone order lesson, attendance, points, homework, reports, earlier notes; one heading, one fact, one action per part. The rows read newest first and the strip oldest first: two directions for the same list. |
| Animation and interaction (from code) | 15 | 4 | 12 | Disclosure with `motion-reduce:transition-none` on the chevron (`ChildMore.tsx`); carry only on the reports link; DataReveal in the dialog. |
| Functional completeness | 15 | 4 | 12 | Truthful register, "may be missing" line under it, points dialog bilingual with a date-built Vietnamese period. Residuals: Major 1 (band), Minor 3 (untouched placeholder rows on a held lesson). |
| Navigation and discoverability | 10 | 3 | 6 | The Homework link (`ChildPortrait.tsx:307`) still awards the child a daily point and streak when a parent opens it (`StudentAssignments.tsx:20-23`, owner decision); and for a two-child family with no stored choice it first opens the picker (Major 2). |
| Responsive behaviour | 8 | 4 | 6.4 | Rows and strip fit 375; the rows' date column now hugs the mark (375 crop 1 y 380-470). In the dialog the period radios are 36 px tall (`PeriodPicker.tsx` `min-h-[2.25rem]`), under the 44 px target. |
| Accessibility | 7 | 4 | 5.6 | Each mark: icon, tone and word (visible in rows, sr-only English and Vietnamese in the strip); `<time>` on dates; Absent keeps its word. |
| Performance (from code) | 5 | 4 | 4 | Fetches nothing itself; inactive tab panels unmounted; dialog lazy. |
| Design consistency | 5 | 4 | 4 | Dates bilingual and numeric in Vietnamese everywhere on the page; the points dialog's period picker is still English only (Week / Month / Term / All time, "November 2026"; Minor 1). |
| **Total** | | | **78.0** | |

### Family navigation (`FamilyNav.tsx`, `navSections.ts` FAMILY_NAV, `Layout.tsx` family branch, `ProfilePicker.tsx`, `ProfileSwitcher.tsx`, `AssistantLauncher.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Bar of five labelled bilingual items with one brass mark (empty-375 y 1420-1500); md row Home .. Tuition + More with a brass underline (1280 y 70-127). Header: the browser's `<install>` element renders unstyled English "Install" off the row's centre line, and as a grey box in dark (dark-375 y 8-28): `PWAInstallButton.tsx:77-88`. |
| Information hierarchy and usability | 15 | 4 | 12 | Home / Schedule / Homework / Reports / More is the right phone set; Tuition in the row from md and in More on a phone. |
| Animation and interaction (from code) | 15 | 4 | 12 | Colour transitions only; Sheet uses Radix's own slide; picker `animate-hec-in`; nothing loops. |
| Functional completeness | 15 | 3 | 9 | The picker no longer blocks the home and shows no date of birth; the More sheet is modal. Still: Homework writes a point for the child (owner); the home does not store the child it shows, so the next tap from the home opens "Who is this for?" (Major 2); switcher trigger falls back to English "Choose a child" with no Vietnamese (`ProfileSwitcher.tsx:84`). |
| Navigation and discoverability | 10 | 4 | 8 | Every item opens a page that works for a family login (R1 f); `aria-current` on items and on More; "Viewing: {name}" when 2+ children. |
| Responsive behaviour | 8 | 4 | 6.4 | Safe-area padding; 44 px items; main padded by `--hec-bottom-bar` + 4rem; bubble and announcement toast sit above the bar. |
| Accessibility | 7 | 4 | 5.6 | More sheet is a Radix Sheet (focus trap, Escape, focus back); picker is a labelled dialog focusing the first child; switcher items 44 px with the word "Viewing" beside the tick. |
| Performance (from code) | 5 | 4 | 4 | One cached roster (`loadMyStudents`) shared by switcher, picker and nav. |
| Design consistency | 5 | 4 | 4 | The picker's initial is the first letter of the full name ("L" for both Lê children, `ProfilePicker.tsx:139`) while the portrait uses the given name's ("C", "K"); the header title "Home" has no Vietnamese while every nav label has it. |
| **Total** | | | **77.0** | |

## 3. Earlier findings: status

### R2 findings

| R2 finding | Status | Evidence |
|---|---|---|
| Major 1 today's lesson counted before it is held | **Fixed** (by a stronger rule) | `.eq("sessions.status", "Held")` in both paths (`FamilyDashboard.tsx:199`, `:256`) and `registerRows` drops any non-Held lesson (`:139`). The 375 capture shows Bảo Châu's two held marks only; Khôi's strip (onechild-1280) shows 7 marks 7-28 Nov, without the seeded "Present" of today's scheduled lesson or the cancelled 4 Nov one. Test `familyDashboardBatch.test.ts:232-269`. |
| Major 2 register silently short under the sessions policy | **Partly fixed (page side); policy open (lead/owner)** | `registerMayBeShort` (`:164-173`) flags it in both paths and the register says so (onechild-1280 crop 2 y 612-640); empty wording no longer claims completeness (`att.noneMaybe`, `week.nothingMaybe`). Not covered: the band's "This week" fact when marks exist (Major 1 below). The policy (`is_student_enrolled_in_class` needs `end_date IS NULL`, `20260515144649:32-50`) is unchanged; no migration. |
| Major 3 points history English | **Partly fixed** | Title, total, truncation, chart title / unit / period / tooltip / summary, categories, row dates and the failure are bilingual (`PointsHistoryDialog.tsx:144-335`); the Vietnamese period is built from `from_date`/`to_date` (`periodVi`, `:82-92`), so no English month enters a Vietnamese line. Left: the shared `PeriodPicker` (English labels and month names, 36 px radios), Minor 1. |
| Major 4 Homework awards a point | **Not fixed (owner decision, noted only)** | `StudentAssignments.tsx:20-23` unchanged; reachable from the bar and the portrait. |
| Minor 1 test ignored the select string | **Fixed** | Fake records `select` (`test:70`); test `:312-333` parses types.ts and checks every attendance select, in both paths. |
| Minor 2 This week on the device clock | **Fixed** | `inHanoiWeek` from `todayKey()` = `dayjs().tz()` (`ThisWeek.tsx:27-32`, `src/lib/date.ts:17-19`). |
| Minor 3 level date a day off | **Fixed** | `familyDates.ts` `calendarDay` moves a zoned timestamp to UTC+7 before slicing; the regex accepts `+00:00` and microseconds. |
| Minor 4 strip Vietnamese | **Fixed** | Date English over numeric Vietnamese, Absent over "Vắng mặt", bilingual key (`AttendanceStrip.tsx:136-178`; onechild-1280 crop 2). |
| Minor 5 craft (row hairlines, aside, pill, initials) | **Fixed** | `rounded-none` (`NeedsYouCard.tsx:84`); `stickyAside` (`Split.tsx:57` `lg:sticky lg:top-24`); one-line badge with caption (375 y 735-785); given-name initial. New craft issues below (Minor 4). |
| Minor 6 empty family has no next step | **Fixed** | Steps in both languages and "Check again · Kiểm tra lại" refetching (empty-375 y 180-575; `FamilyDashboard.tsx:506-526`). No invented phone number. |
| Minor 7 class notes may name other children | **Open (not this package; lead)** | Fixture note naming "Khôi" still appears on Bảo Châu's portrait (375 y 855-905). Approval screen unchanged. |
| Minor 8 dead learning-profile request | **Fixed** | No `student_learning_profiles` request in either path; test `:177`. |

### R1 findings still relevant

| R1 finding | Status | Evidence |
|---|---|---|
| Major 2 policy `family_read_children_lesson_overviews` has no date | **Open (lead)**; page filters correctly | `currentClassIds` / `notesInEnrolment` (`:152-180`); no migration. |
| Major 4 Homework point | Open, owner | as above |
| Minor 13 two assistant doors | **Fixed** | `Layout.tsx:231`; no bubble in any r3 capture. |
| Minor 14 More sheet not modal | **Fixed** | Radix `Sheet` (`FamilyNav.tsx:183-229`). |
| Minor 15 Install button in dark | **Not fixed** | dark-375 y 8-28 grey box; it is the `<install>` element branch (`PWAInstallButton.tsx:77-88`), which the navigation round's "icon only" change does not reach. |
| Nav: switch hint points at a switcher not seen | **Could not judge** | The switcher renders for 2+ children (`ProfileSwitcher.tsx:63-120`), but the preview's shell roster is empty, so no capture shows it. |
| Nav: header "Family Dashboard" / "Change Password" English and heavy | **Partly fixed** | Header shows "Home" (1280 y 20); Change password moved to the account menu (NAVIGATION_STATUS item 11). Title has no Vietnamese. |
| Nav: child pages address the child ("My Classes") | Not re-checked | outside these files. |

## 4. Verified in code

**(a) Attendance counts a mark only when its lesson is stored as Held: yes, in all three places.**
- Batched read: `.select("student_id, status, sessions!inner(date, status)").in("student_id", ids).gte("sessions.date", since).lte("sessions.date", today).eq("sessions.status", "Held")` (`FamilyDashboard.tsx:250-256`). Per-child fallback: the same chain with `.eq("student_id", kid.id)` (`:193-199`). Row filter: `registerRows` drops a row with no lesson, a status other than `HELD`, or a date outside `since..today` (`:135-144`); both paths map through it (`:219`, `:309`).
- Syntax: `attendance` has one FK to `sessions` (types.ts `attendance_session_id_fkey`), `sessions.Row` has `date` and `status`, enum `session_status` = `"Scheduled" | "Held" | "Canceled"`; supabase-js sends `sessions.status=eq.Held`, the documented embedded-filter form, and with `!inner` it removes the parent rows. Valid.
- Traces (what the parent sees):
  - held lesson, Present, last week: returned, kept; counted present and total; a green tick with "Present / Có mặt" in rows or strip; in "This week" if Monday-Sunday Hanoi.
  - held lesson, Absent: returned, kept; total +1, present +0; red X with "Absent / Vắng mặt" under the mark; the count sentence "5 of 7 marked lessons attended".
  - scheduled lesson later today with its seeded Present (`marked_by NULL`): removed by the DB filter (and by `registerRows` if it came back): nothing shown, nothing counted. Fixture `mark(11, ..., 0, "Scheduled")`; onechild-1280 shows no 29 Nov mark.
  - past lesson never marked (still Scheduled): removed; nothing shown. The count says "marked lessons", so it does not claim the lesson was attended or missed.
  - cancelled lesson: removed (`Canceled` is not `Held`); fixture `mark(10, ..., 25, "Canceled")` absent from the strip.
  - future lesson: removed twice (`lte today` and not Held; a wrongly Held future row is removed by `lte`, test `:241`).
- Residual (Minor 3): a lesson becomes Held when ONE child's mark is written (`mark-attendance/index.ts:310-314`, the Stars sync `20261028090000:944`), so on such a lesson another child's untouched seeded "Present" (`marked_by NULL`) counts as attended.

**(b) The "may be incomplete" note: shown exactly when it should, but the band can still claim completeness.**
- Condition: an enrolment with an `end_date >= since` that started by today and no open-ended enrolment in the same class, or the enrolments read failed (`:164-173`; per-child passes `null` on error, `:233`; the batched path falls back on any error, `:259-261`). This matches the policy: `is_student_enrolled_in_class` requires `e.end_date IS NULL` (`20260515144649:32-50`), so ANY end date, past or planned, hides that class's sessions. Missing-extras default is `true` (`:411`).
- Shown: under the register in every non-failed state (`AttendanceStrip.tsx:71-75`, `:83`, `:191`); empty wording switches to "No register marks to show..." (`att.noneMaybe`) and the band's empty line to `week.nothingMaybe`.
- Gap: when the week HAS marks, `ThisWeek` states "This week's register: N of M marked lessons attended" with no caveat (`ThisWeek.tsx:47-59`; `mayBeShort` only picks the empty wording, `:62`). For a child whose enrolment in one class has a planned end date (a transfer at month end), every lesson of that class this week is hidden, and the first-screen sentence presents the rest as the week's register. Major 1.
- Could the note mislead? Mildly: it is conservative (a sibling's open enrolment in the same class makes the lessons readable, and the note still shows) and gives the parent nothing to do. It never states a false fact.

**(c) The tests would fail if either bug came back: yes, for the read; no test for the UI wording.**
- Held: `test:232-258` puts a held, a scheduled-today-Present, a scheduled-past-Present, a cancelled, a future and an old row through BOTH paths and expects `{present: 2, total: 3}` and the exact rows; `:260-269` flips one lesson Scheduled -> Held (0 of 0 -> 1 of 1). Reverting both the DB filter and `registerRows` to the R2 rule makes total 5: fails. Reverting only one still passes, but the behaviour is then still right (the other enforces it).
- Short register: `:339-370` six enrolment shapes in both paths, a failed enrolments read, and the ordinary family. If `registerMayBeShort` returned `false` always, "left ten days ago" and "due to end next week" fail; `true` always, "open-ended only" fails.
- Select columns: `:312-333` (both paths). Not tested: `ThisWeek` / `AttendanceStrip` choosing the "maybe" wording (no component test; Major 1 is exactly there).

**(d) The home calls no tuition function: yes.** `FamilyDashboard.tsx` and `components/family/**` outside `tuition/` contain no `functions.invoke`, `calculate-tuition` or tuition hook; reads are `students`, `student_points`, `attendance` + `sessions`, `enrollments`, `lesson_overviews`, `cefr_assessments`, rpc `student_points_summary`; the dialog adds rpcs `leaderboard_period`, `student_points_history`. `TuitionRow` is a link with no amount.

**(e) Nothing staff-only, AI-draft or unapproved: yes; the profile request is gone from both paths.** No `student_learning_profiles` in either path (`:186-236`, `:246-325`; test `:177`); `cefr`/`journey` arrive null and only `withApprovedLevels` sets the published `cefr_assessments` level. Notes are `lesson_overviews` (teacher-written or approved). No `video_analyses`, drafts, `teacher_notes`, speaking seconds. The assistant opens only behind its button, labelled AI in words. `enrollments.class_id` is stripped before the portrait (test `:286-287`).

**(f) Vietnamese: yes on the home and portrait; one English control left in the dialog.** Every visible home/portrait string goes through `FamilyBi`/`biText` or an explicit `lang="vi"` line; Vietnamese dates are numeric (`dayVi`, `longVi`, `shortVi`); no Vietnamese line takes an English month (the only English-label source, the server period label, is replaced by `periodVi` built from `from_date`/`to_date`). Exceptions: `PeriodPicker` (English kinds, English month names in the select, English aria-labels) and the switcher's empty-state "Choose a child"; the native "Install" control.

**(g) Picker, assistant doors, bottom bar: yes, with one friction.**
- The picker returns null on `/family/dashboard` (`ProfilePicker.tsx:106`) and waits for `isHydrated`; it shows names and a letter, never a date of birth (`:113-150`); the switcher's menu shows no date of birth either.
- The floating launcher is not rendered on `/family/dashboard` (`Layout.tsx:231`), so "Ask a question" is the only door there (no bubble in any capture).
- At 375 nothing collides: main pads `var(--hec-bottom-bar)+4rem` (`Layout.tsx:226`); the last element ends ~3,700 px above the bar in the 4,400 px capture and 850 px above it in the error/empty captures.
- Friction: the home shows `children[0]` when nothing is stored but never calls `setStudentId` (`FamilyDashboard.tsx:440`), so a first-time two-child family that taps the portrait's Homework link or the bar's Schedule / Homework / Reports gets "Who is this for?" for a child they were just looking at. Major 2.

## 5. Findings (most severe first)

**[Major] 1. The band's "This week" sentence presents a possibly short register as complete**
- Evidence: `ThisWeek.tsx:47-59` builds "This week's register: {present} of {total} marked lessons attended." whenever the week has marks; `mayBeShort` is used only for the empty wording (`:62`). `registerMayBeShort` is true for any end date in the window, including a planned one, and the sessions policy then hides all that class's lessons, this week's included.
- Why it matters: it is the first fact on the parent's first screen. A child moving class at the end of the month, absent in the old class on Tuesday, reads "2 of 2 attended" with no hint; the caveat is a scroll lower under the strip.
- Fix: when `mayBeShort` and there are marks, add the same caption line under the fact ("Lessons of a class your child has left, or is due to leave, may be missing." / Vietnamese), or append "shown" to the sentence ("2 of 2 marked lessons shown were attended"). Add a render test (or a pure helper with a test) for the three ThisWeek outputs. Files: `src/components/family/ThisWeek.tsx`, `src/lib/copy/family.ts`. The policy migration (section 7) removes the cause.

**[Major] 2. The home shows one child but does not select it, so the next tap asks "Who is this for?"**
- Evidence: `FamilyDashboard.tsx:440` `selected = ... ?? children[0]` with no `setStudentId`; `ProfilePicker.tsx:96-106` opens on every other page while `studentId` is unset for 2+ children. The portrait's Homework link (`ChildPortrait.tsx:307`, no `?student=`) and the bar's Schedule / Homework / Reports all hit it. The nav's "Viewing: {name}" is also empty until a tab is tapped (`FamilyNav.tsx:67-68`).
- Why it matters: the parent was reading Bảo Châu's portrait, taps "What is due and what was handed in", and is asked to choose a child; on a phone that is a modal they cannot dismiss.
- Fix: in `FamilyDashboard`, once `children` arrive and `studentId` is unset or not among them, call `setStudentId(children[0].id)` in an effect (the same id the tabs show). Files: `src/pages/FamilyDashboard.tsx`.

**[Major] 3. (owner, carried) Opening Homework gives the child a point and a streak day** - `src/pages/StudentAssignments.tsx:20-23`. Unchanged. It holds the portrait's Navigation and the navigation's Functional at 3.

**[Minor] 1. The points dialog's period picker is English only, with 36 px radios**
- Evidence: `PointsHistoryDialog.tsx:247` uses `PeriodPicker` unchanged: "Week / Month / Term / All time", months "November 2026", aria-labels "Period", "Which month"; radios `min-h-[2.25rem]`. The bilingual caption above it ("Period · Khoảng thời gian") does not translate the options.
- Fix: give `PeriodPicker` an optional `labels` prop (kind labels with Vietnamese beneath, a month formatter) and pass Vietnamese from the dialog ("Tuần / Tháng / Học kỳ / Từ trước đến nay", "tháng 11/2026"); raise the radios to `min-h-hec-target` when used there. Files: `src/components/leaderboard/PeriodPicker.tsx` (its owner), `PointsHistoryDialog.tsx`.

**[Minor] 2. The week's fact reads like a register, not a report**
- Evidence: "This week's register: 1 of 1 marked lesson attended." (375 y 395-430); the brief's register is "Minh attended both lessons this week." (I6). The tuition row on the first screen and the band's fact are the only sentences a parent reads without scrolling.
- Fix: word it about the child with the given name and the count in words: "Châu attended her lesson this week (Fri 27 Nov)." / "Khôi attended 2 of the 2 lessons marked this week." with Vietnamese ("Tuần này Châu đã đi học buổi thứ Sáu 27/11."). Keep "marked" where the count is partial. File: `src/lib/copy/family.ts`, `ThisWeek.tsx`.

**[Minor] 3. A held lesson's untouched placeholder still counts as Present**
- Evidence: one child's mark marks the whole lesson Held (`mark-attendance/index.ts:310-314`; Stars sync `20261028090000_stars_sync_review_fixes.sql:944`); other children's seeded rows keep `status 'Present', marked_by NULL`. `ATT_COLUMNS` does not read `marked_by`.
- Fix (lead decision, as R2 offered): read `marked_by` and show a row with `marked_by` NULL as "Not marked yet" (not counted), or confirm that every register save writes `marked_by` for every row. File: `FamilyDashboard.tsx`.

**[Minor] 4. Craft**
- At 1280 the band is a full-width card with a name and one sentence; its right 60 % is empty (h-family-1280.png y 320-605). From lg put the points figure (moved from the aside) on the band's right, or cap the band at the main column's width.
- Homework is a Section heading over a quiet sunken card; Daily class reports, beside it, is a raised card with no heading (375 crop 2 y 0-220; 1280 crop 1 x 864-1216). Use one form for both (two quiet link rows under one "For this child" heading).
- The rows list newest first, the strip oldest first (`AttendanceStrip.tsx:93` vs `:121`); pick one (oldest first, left to right, matches "Last 30 days").
- Loading skeleton is a card and rows, not the band (loading-375): give the first skeleton an avatar circle and a display-size line so the page does not jump.
- Header: the `<install>` element is unstyled English, off-centre, a grey box in dark (all 375 captures y 8-28; `PWAInstallButton.tsx:77-88`); render nothing or the icon-only button in the student/family header.

**[Minor] 5. The lesson note can be dated today while the register shows no lesson today**
- Evidence: fixture note dated 29 Nov above a register whose 29 Nov lesson is still Scheduled (375 y 705-720 vs the attendance rows). In live data a note is normally written after the register, so this is mostly the fixture's; but nothing ties the two. No change needed unless the owner wants notes held until the lesson is Held.

**[Minor] 6. Inconsistent child initials and an English fallback in the shell**
- `ProfilePicker.tsx:139` uses the first letter of the full name ("L" for both Lê children); use the last word, as the portrait does. `ProfileSwitcher.tsx:84` "Choose a child" has no Vietnamese; use `biText("home.chooseChild")`. The header title "Home" has no Vietnamese.

**[Minor] 7. No schedule or next lesson on the home (brief H1.5)**
- The page could read the child's next sessions through the current enrolments (readable under the existing policy). A single line "Next lesson: Tue 1 Dec, 17:30" in the band answers "when" without a new backend. Not asked by R1/R2; listed so it is decided, not forgotten.

**[Minor] 8. (carried) Class notes reach every family of the class; the policy on `lesson_overviews` has no date condition** - lead (R2 Minor 7, R1 Major 2).

## 6. What is genuinely good and must not be lost

- The register through its lesson, held lessons only, the same rule in the query and in `registerRows`, and a test that runs every row kind through both paths.
- Saying "may be missing" instead of showing a short register as complete; never "No register marks in the last 30 days" when that cannot be known.
- The strip: icon, tone and word for every mark, Absent red with "Absent / Vắng mặt" under it, a bilingual key right under the strip.
- `periodVi` built from the period's own dates; `familyDates.ts` moving zoned timestamps to the Hanoi day.
- The empty family: what to tell the office and a "Check again" that really rechecks.
- One assistant door on the home, labelled AI in words; no tuition function anywhere; tuition as a quiet row with no amount.
- The picker that never blocks the home and shows no date of birth; the modal More sheet.

## 7. What is blocked, and the scores with it resolved

- **Homework point for parents (owner, R1 Major 4).** Costs one rating step in the portrait's Navigation (3 -> 4: +2.0) and in the navigation's Functional completeness (3 -> 4: +3.0). With it resolved: portrait 80.0, navigation 80.0; the home is unchanged (80.0; its Navigation is already 4).
- **Lessons of a left class (sessions policy, a new migration).** Costs no rating step on its own: the page now discloses the gap, and Major 1 is fixable in the page. With the policy, `registerMayBeShort` and its caveats go, and Functional completeness on the home and portrait has one less residual; it would not move either above 4 alone.
- **Scores with both resolved: home 80, portrait 80, navigation 80.** None reaches 95, and none would: the remaining distance (15 points each) is the gap between 4 and 5 across the board, i.e. design and copy work the builders can do: Majors 1-2 and Minors 1, 2, 4, 6, 7 above, which would lift Hierarchy, Functional, Visual and Consistency toward 5. No category is held under 4 by anything except the owner's Homework decision.

## 8. Could not judge

- Motion (reduced motion forced): from code only.
- The header child switcher and "Viewing: {name}": the preview's shell roster is empty, so no capture shows them; the picker dialog and the More sheet were not captured either.
- The unread alert, per-part error states (register, notes, points, level) and the points dialog: no capture.
- How many live lessons are Held with untouched placeholder rows (Minor 3), and how often enrolments carry a planned end date (Major 1): no database was queried.
- Vietnamese quality: every family key is `draft: true`.
