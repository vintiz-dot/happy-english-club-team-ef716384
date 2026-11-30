# R5-FAMILY: independent review of the family portal after C1 FAM

Reviewer: independent, read-only; did not build this. Code read in the `aurelia-cont` worktree at HEAD `52772d4b` (branch `aurelia/cont`). Round diff read with `git diff 0cce513d..HEAD` over `src/pages/{Tuition,FamilyDashboard,StudentLessonReports}.tsx`, `src/components/family/**`, `src/components/{ProfilePicker,ProfileSwitcher}.tsx`, `src/components/student/LessonReports.tsx`, `src/lib/copy/{family,familyTuition}.ts`. Also read: `useStudentMonthFinance.ts`, `useShellQueries.ts`, `StudentProfileContext.tsx`, `Layout.tsx` (family branch), `FamilyNav.tsx`, `aurelia/Section.tsx`, `calculate-tuition/index.ts` (caller check), `mark-attendance` / `auto-mark-attendance` (who writes `marked_by`), `AttendanceDrawer.tsx` (what a register save sends), migration `20261121131000` (the reports rpc), `scripts/pgtest/family-child-switch.test.mjs`. Nothing was run; no database was queried.

Screenshots (made-up data, reduced motion forced; 390 shots are a phone frame, x 65-455): `scratchpad/aurelia-cont-shots/r5/family/` fam-home-390, fam-home-1280, fam-home-dark-1280, fam-portrait-390, fam-tuition-390, fam-tuition-1280, fam-tuition-onechild-390, fam-tuition-otherlink-390, fam-reports-390, fam-reports-1280. Every capture is ONE viewport (no full-page shots), so nothing below the first screen was seen; those parts are judged from code. **Motion judged from code, not seen.**

## 1. Verdicts

- Family home: 80/100 - NEEDS REFINEMENT (R4 80)
- The child's learning portrait: 81/100 - NEEDS REFINEMENT (R4 79)
- Family tuition statement: 82/100 - NEEDS REFINEMENT (R2 86)
- Class reports and the sibling switch: 79/100 - NEEDS REFINEMENT (new; category floor not met: Design consistency 3)
- Family navigation (switcher, picker, menu): 81/100 - NEEDS REFINEMENT (R4 77; category floor not met: Design consistency 3)

The round's core claim holds in code: the child is in the address on Tuition and the class reports, a link naming another family's child is never fetched or shown on Tuition, a late answer for the previous child cannot paint (the finance query is keyed by child and month and `answerIsFor` guards the draw), Back and refresh return the child the address names, and an untouched seed no longer reads as "attended". It does not reach any bar because (a) one state shows a child's money and reports with no child named anywhere (Major 1), (b) the two pages built this round decide "which child" by two different rules and say different things for the same link, (c) every child page now carries two or three child-switch controls with different looks and behaviours, and (d) the carried shell defects (native Install element, English header titles, PeriodPicker) are still on every family screen. Tuition drops from R2's 86 because the page now spends its first screen on chrome before the name (header switcher, month, sibling links, eyebrow) and gained the unnamed state below.

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`, greeting, tabs, page states)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | fam-home-1280: calm paper, two-column band with one brass rule, lesson letter and aside on one line (y 540). Still the native `<install>` element, unstyled English "Install" off the icon line and a grey box in dark (fam-home-dark-1280 x 1098-1168, y 12-32; `PWAInstallButton.tsx:78-88`). |
| Information hierarchy and usability | 15 | 4 | 12 | First screen at 390: greeting, tabs, name, level, week sentence, then the lesson (fam-home-390 y 85-610); the repeated note sentence is gone from the band. No next lesson (carried R4 Minor 10). |
| Animation and interaction (from code) | 15 | 4 | 12 | One arrival (band Welcome), cross-fade only after a tab switch (`FamilyDashboard.tsx:641-645`). A switch made from the header switcher on the home gets neither the cross-fade nor the announcement (`switched` is set only in the tabs' `onValueChange`, `:631-634`; Minor 6). |
| Functional completeness | 15 | 4 | 12 | The seed rule is right (verified b) and every failure is shown as failure. Open: the unmarked line does not say which lesson (Minor 5); no next lesson; no test of `weekSentence` (R4 Minor 6, still no `scripts/familyWeekSentence.test.ts`). |
| Navigation and discoverability | 10 | 4 | 8 | Homework point fixed (`StudentAssignments.tsx:59` `recordVisit={role === "student"}`); reports and tuition rows carry `?student=` (`ChildPortrait.tsx:306-308`). Homework row does not (status: needs the lead). |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow at 390; skeleton holds the tab row (`expectTabs`, `:506`). On a phone the header switcher takes its own row above the tabs that do the same job (fam-portrait-390 y 60-103 and y 180-218; Minor 3). Three children's tabs at 375 still not captured. |
| Accessibility | 7 | 4 | 5.6 | Polite announcement after a tab switch (`:620-624`); one name per region (band `aria-label` removed, `ChildPortrait.tsx:350-352`). Header-switcher path not announced (Minor 6). |
| Performance (from code) | 5 | 4 | 4 | Level and points in parallel; two added columns only. The home still reads its own `students` list beside the shell's cached roster. |
| Design consistency | 5 | 4 | 4 | Home tabs show full names without the age the Tuition / reports links show (`FamilyDashboard.tsx:629`); bilingual pairs still mix inline ("Last 30 days · 30 ngày qua", "95 points · điểm") and stacked (fam-home-1280 y 540-715). |
| **Total** | | | **80.0** | Bar 95: not met. Floor (4) met. |

### (2) The child's learning portrait (`family/portrait/ChildPortrait.tsx`, `AttendanceStrip.tsx`, `weekSentence.ts`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Ladder: display name > lesson `lg` > attendance / aside `md` (`ChildPortrait.tsx:188-192`); practice well with its brass edge (fam-home-1280 y 767-883). Below-the-fold parts (attendance, aside rows) not captured, judged from code. |
| Information hierarchy and usability | 15 | 4 | 12 | Each part says its period ("Last 30 days", "Every point earned, all classes", "Tuition for November 2026"); count before marks; unmarked lessons said apart. |
| Animation and interaction (from code) | 15 | 4 | 12 | Nothing in the portrait moves on its own. The name carries to the reports page (`:369`) but the reports page, whose heading is now that same name, gives it no `viewTransitionName`, so the carry has a source and no target (Minor 7). |
| Functional completeness | 15 | 4 | 12 | Every count and caveat is now literally true (verified b, c). "1 held lesson has no mark from the teacher yet" names no date, so a parent cannot say which lesson to ask about (Minor 5). |
| Navigation and discoverability | 10 | 4 | 8 | R4's Navigation 3 is lifted: Homework no longer writes a point for a parent's visit. Tuition row now opens THIS child (`:308`, `:503-510`). |
| Responsive behaviour | 8 | 4 | 6.4 | Rows 44 px, date column 112 px; PeriodPicker in the points dialog still 36 px radios (carried). |
| Accessibility | 7 | 4 | 5.6 | Icon + tone + word on every mark, Absent red with its word, `<time>`, section `aria-labelledby` from the primitive. PeriodPicker English and small (carried). |
| Performance (from code) | 5 | 5 | 5 | Fetches nothing; the new counts are pure functions of rows already held. |
| Design consistency | 5 | 4 | 4 | `Part` is now an adapter over `Section` (`:182-207`), but the eyebrow still sits in a wrapper outside the primitive (no `eyebrow` slot); PeriodPicker English. |
| **Total** | | | **81.0** | Bar 95: not met. Floor met. |

### (3) Family tuition statement (`pages/Tuition.tsx` `ChildTuition`, `family/tuition/*`, `childSelection.ts`, `SiblingLinks.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The statement itself is still the best money page in the app (one display figure under the ink rule, calm lines; fam-tuition-1280 y 558-815). Above it, at 1280 the same name appears four times before the figure (switcher x 908-1085 y 12-56, "Viewing" x 1124-1264 y 80-118, sibling link y 310-350, h1 y 460-505; Minor 3). |
| Information hierarchy and usability | 15 | 4 | 12 | At 390 the first figure moved to y 500-530 behind switcher, month, sibling links and eyebrow (fam-tuition-390 y 60-380); the eyebrow repeats the picker's month. Still found in one screen. |
| Animation and interaction (from code) | 15 | 4 | 12 | Nothing moves a figure; name first, skeleton, then the whole statement at once (`Tuition.tsx:285-289`); skeleton pulse off under reduced motion and Off (`index.css:2222-2230`). |
| Functional completeness | 15 | 4 | 12 | Child in the address, other family never fetched, late answers never painted, month in the address, hooks-order fix (verified a). But a failed roster read shows a child's statement under the heading "Tuition" with no name anywhere on screen (Major 1); the "not on this account" sentence is false for the parent's own child who has left (Minor 1). |
| Navigation and discoverability | 10 | 5 | 10 | Sibling link and header switch are history steps, Back returns the child before, refresh keeps child and month, the portrait's tuition row opens the right child; one-child family sees no switcher (fam-tuition-onechild-390). |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow; long names wrap (`NAME`). The assistant button sits over the right-aligned amount column mid-scroll (fam-tuition-otherlink-390 x 392-440 y 698-745 covers "2.100.000 đ"); the end of the page now clears it (`Layout.tsx:246` padding = bar + 4rem). |
| Accessibility | 7 | 4 | 5.6 | Live region after a real switch only; `aria-current` on the child shown. Clicking a sibling link removes the focused element (link becomes a `span`), so focus falls to the document (Minor 4); skeleton label and the lesson status badges ("Held") are English only (`Tuition.tsx:288`, `:494`). |
| Performance (from code) | 5 | 4 | 4 | The roster is the shell's cached query (30 s), one request shared with switcher, picker and nav. |
| Design consistency | 5 | 4 | 4 | Dates now "D MMM YYYY" (R2 Minor 14 fixed). "Download Invoice" has no Vietnamese while every other line does (fam-tuition-onechild-390 y 648-690). |
| **Total** | | | **82.0** | Bar 90: not met. Floor met. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`, `student/LessonReports.tsx` skeleton)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Name as the display heading, eyebrow above, report as a reading column (fam-reports-1280 y 180-900). Same switcher / "Viewing" / sibling link / h1 repetition as Tuition. |
| Information hierarchy and usability | 15 | 4 | 12 | Whose reports first, then the date line, title, attendance chip, summary (fam-reports-390 y 140-630). |
| Animation and interaction (from code) | 15 | 4 | 12 | Report-shaped skeleton (`LessonReports.tsx:405-422`), keyed remount per child, no reveal. Carry from the portrait lands on nothing (Minor 7). |
| Functional completeness | 15 | 4 | 12 | Back, refresh, quiz-and-return keep the child (address-driven, verified a). Same unnamed state as Tuition when the roster fails (Major 1). While the roster is pending and the address equals the stored choice, the reports render under a name placeholder (`:46`, `:79`, `:120-128`) - "identity first" holds only when the two differ. |
| Navigation and discoverability | 10 | 4 | 8 | Sibling links above the heading; the review quiz opens a Homework page that does not name the child (status: needs the lead). |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow; assistant button over the "Achieved · Đã đạt" chip mid-scroll (fam-reports-390 x 392-440 y 700-745). |
| Accessibility | 7 | 4 | 5.6 | Name in the h1 with the page title for screen readers (`:108-113`); polite announcement after a switch; same focus loss on the sibling links (Minor 4). |
| Performance (from code) | 5 | 4 | 4 | Roster now always read for a family login, from the shared cache. |
| Design consistency | 5 | 3 | 3 | The page does not use `childSelection.resolveChild`, the rule this round wrote for exactly this, and behaves differently from Tuition for the same inputs (Minor 2); its eyebrow is an uppercase label while Tuition's is a sentence-case body line (fam-reports-390 y 228 vs fam-tuition-390 y 300-340). |
| **Total** | | | **79.0** | Bar 90: not met. Floor NOT met (Consistency 3). |

### (5) Family navigation (`ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `family/FamilyNav.tsx`, `Layout.tsx` family branch, `PWAInstallButton.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Bilingual bottom bar and md row with brass marks (fam-home-1280 y 70-127; fam-tuition-390 y 765-845). Native Install element still (all captures y 8-30). |
| Information hierarchy and usability | 15 | 4 | 12 | Switcher names the child in full with age in the menu; picker initial is now the given name's. On child pages the switcher duplicates the in-page control (Minor 3). |
| Animation and interaction (from code) | 15 | 4 | 12 | Colour transitions at hover duration; Radix menu and dialog. |
| Functional completeness | 15 | 4 | 12 | Address-first switching with a history step on the two child-addressed pages (`ProfileSwitcher.tsx:79-85`); picker writes `?student=` there (`ProfilePicker.tsx:162-167`). When the roster read fails the switcher and "Viewing" render nothing (`ProfileSwitcher.tsx:64-66`, `FamilyNav.tsx:57-69`), which is what makes Major 1 possible. |
| Navigation and discoverability | 10 | 5 | 10 | Child visible in the sticky header on every page, "Viewing:" on desktop, in-page links where switching matters, Back works. |
| Responsive behaviour | 8 | 4 | 6.4 | Switcher wraps long names on its own row at 390; 44 px items. |
| Accessibility | 7 | 4 | 5.6 | Labelled trigger, bilingual fallback (`:97-111`), word + tick for the current child. |
| Performance (from code) | 5 | 4 | 4 | One cached roster for switcher, picker, nav and both pages. |
| Design consistency | 5 | 3 | 3 | Three child controls with three looks and behaviours: header dropdown (history step on two pages, none elsewhere), home tabs (no age, no history), sibling links (age, history). Header titles "Tuition", "Class Reports", "Home" without Vietnamese (fam-tuition-1280 y 20). |
| **Total** | | | **81.0** | Bar 90: not met. Floor NOT met (Consistency 3). |

## 3. Verified in code

**(a) The child in the address, late answers, Back, other families.**
- `resolveChild` (`childSelection.ts:66-86`): roster pending -> `waiting` (nothing fetched: `useStudentMonthFinance` is disabled without a `studentId`, `useStudentMonthFinance.ts:228`); roster ready -> the address child only if listed, else the selected-and-listed child, else the only child; an unlisted id is never passed to calculate-tuition. calculate-tuition would refuse it anyway (`calculate-tuition/index.ts:133-137`, "Not your student").
- Late answer: the query key is `['student-month-finance', studentId, month]` with no `placeholderData` (`useStudentMonthFinance.ts:153-232`), so a switch drops to `data: undefined` and the skeleton; Khôi's late answer lands in Khôi's cache entry. `answerIsFor` (`Tuition.tsx:192`) checks the answer's own `studentId`/`month` (set at `useStudentMonthFinance.ts:170-171`) before drawing. The lead's `slow=first` observation is what the code does.
- Back: `SiblingLinks` are plain `Link`s (push, `SiblingLinks.tsx:74-79`); `ProfileSwitcher.switchTo` pushes `?student=` then selects (`:79-85`); Tuition then syncs the selection from the address (`Tuition.tsx:170-172`). Month changes replace (`:129-139`); sibling switches keep `month`.
- Reports: `LessonReports key={studentId}` and its query key includes the child (`LessonReports.tsx:431`), so one child's rows never sit under another's name.

**(b) The seed rule (`FamilyDashboard.tsx:166-191`).** `mark-attendance` stamps `marked_by: user.id` on every row it writes (`mark-attendance/index.ts:232-239`), and the register drawer sends the whole register, not only changed rows (`AttendanceDrawer.tsx:186-189`, `:278`), so a saved register leaves no Present with `marked_by` NULL. Rows with `marked_by` NULL and no note are the session seeds and the daily `auto-mark-attendance` fill (`auto-mark-attendance/index.ts:101-107`, no note). Evidence, repair and Stars rows carry a note and still count. No client writes `attendance` directly. A row read without the column keeps its old meaning (`marked_by !== null` is false only for an explicit null). `notes` is read but dropped inside `fetchChildren` (`registerRows` keeps date and status, `:178-185`); no column grant restricts `attendance.notes` in `supabase/migrations/` (live grants not checked).

**(c) Truth of the new lines.** "N of M marked lessons attended" excludes seeds; "1 held lesson has no mark from the teacher yet, so it is not counted here" is literally true for both seeds and the 10 PM fill. The band's "No lessons have been marked for Châu yet this week" stays true when this week's only lesson is a seed (fam-home-390 y 420-510). Whether the 10 PM fill should count as attended is the owner's (status s.5).

**(d) Money.** No figure is computed on the page: every amount is a field of the calculate-tuition answer, formatted by `formatVND` with a sign prefix where the line is a deduction or credit (`Tuition.tsx:302-310`, `:405-444`); `showLessonsLine` is a comparison only; `payable` is the function's or "unavailable". No money on the home (the tuition row reads no amount). Nothing animates a figure.

**(e) Nothing unapproved.** Home notes are `lesson_overviews` (teacher-approved since 20261117100100) and the fact line no longer claims approval (`family.ts:173`). The reports rpc reads `lesson_reports` (approved reports; drafts live in `lesson_report_drafts`) and strips objective evidence (`20261121131000:50-90`), so "Each report was checked by a teacher" (`student.ts:367`) is supported in code. No speaking seconds or voice data on any family page.

## 4. Findings (most severe first)

**[Major] 1. When the roster read fails, a child's money and reports are shown with no child named anywhere on the screen**
- Evidence: `childSelection.ts:75-78` returns the stored child when the roster failed and the address names nobody else (pinned by `family-child-switch.test.mjs:77-78`); Tuition's heading is then `childName ?? "Tuition"` with `childName` from the roster that failed (`Tuition.tsx:198`, `:223-225`); the sibling links need the roster (`:155-162`, `:209`); the header switcher renders nothing when its roster load fails (`ProfileSwitcher.tsx:53-66`) and so does "Viewing:" (`FamilyNav.tsx:57-69`). Reports: same path (`StudentLessonReports.tsx:79` renders `LessonReports` for the stored child; `:104` title falls back to "Daily class reports"). The status file records it as intended ("`&roster=fail` alone -> Khôi's statement under the heading 'Tuition'").
- Why it matters: this is the brief's own acceptance check ("a parent checking two siblings at pickup must always be able to tell whose record is open"). On a shared phone, with two children, a parent sees "To pay now 2.100.000 ₫ · Unpaid" and cannot tell whose bill it is; the stored choice may be the other child's from yesterday.
- Fix: in `resolveChild`, a failed roster with a stored child returns `{ kind: "unconfirmed" }` too (or a new `"unnamed"` kind) whenever the page cannot name the child; Tuition and reports then show the existing ErrorState "We could not check which child this page is for" + Try again (`link.unconfirmed` / a sibling key without "link"). Only a roster that answered may lead to figures. Update `family-child-switch.test.mjs:77-78`. Files: `src/components/family/childSelection.ts`, `src/pages/Tuition.tsx`, `src/pages/StudentLessonReports.tsx` (after Minor 2, through the same function).

**[Minor] 1. "Names a child who is not on this account" is false for the parent's own child who has left**
- Evidence: the roster lists active children only (`useShellQueries.ts:54-70`, `.eq("is_active", true)`); a link to the parent's own inactive child (an old bookmark of the Tuition page, the child with a last unpaid month) resolves as `linkIgnored` and shows `link.notThisAccount` (`family.ts:216`, `Tuition.tsx:232-236`; fam-tuition-otherlink-390 y 420-500). AGENTS.md: a child who left stays in that month's lists and a bill with money is never hidden.
- Why it matters: a parent who still owes for a child who left is told the child is not theirs and cannot see the bill.
- Fix now (copy): "The child in the link you opened cannot be shown on this page, so {name} is shown instead." / "Trang này không hiển thị được bé trong đường link bạn mở, nên đang hiển thị {name}." (say who IS shown). Needs backend / lead: a roster that includes children who left with a bill in the last months (status s.5 already lists it). Files: `src/lib/copy/family.ts`, `src/pages/Tuition.tsx`.

**[Minor] 2. The reports page decides "which child" by its own rule, not the one this round wrote**
- Evidence: `StudentLessonReports.tsx:45-46`, `:54-57`, `:79-88` re-implement the choice instead of calling `resolveChild`. Same inputs, different results: a link to another family's child is a blank "unavailable" state with no child and no sibling links on reports (`:84`) but the selected child plus a note on Tuition; a failed roster with a different child in the link says "We couldn't load the class reports" (`:82`, untrue: the reports were not asked) on reports and "We could not check which child this link is for" on Tuition; roster pending with the address equal to the stored child renders the reports before the name is confirmed (`:46`, `:79`, `:120-128`) where Tuition waits.
- Why it matters: two pages of one portal answer the same link differently, and the next change to the rule will be made in one place only.
- Fix: drive the family branch of `StudentLessonReports` from `resolveChild({ linked: named, selected, roster })` exactly as Tuition does (waiting -> name placeholder + `ReportsSkeleton`, unconfirmed -> the shared ErrorState, `linkIgnored` -> selected child + `link.notThisAccount`), keep the student-role branch as is, and add the reports cases to `family-child-switch.test.mjs`. File: `src/pages/StudentLessonReports.tsx`.

**[Minor] 3. Two (on the home, two; on Tuition and reports at 1280, three) child controls on one screen**
- Evidence: fam-portrait-390: header switcher row y 60-103 and the tabs y 180-218 above the name at y 292; fam-tuition-390: switcher y 60-103, sibling links y 210-262, h1 y 345-380; fam-tuition-1280 and fam-reports-1280: switcher, "Viewing:", sibling links, h1 all name Lê Minh Khôi before the first figure / report.
- Why it matters: the phone's first screen spends ~150 px on two controls that do the same job, and each behaves differently (header: history step on two pages only; tabs: no age; links: age).
- Fix: hide the header switcher (and "Viewing:") on the pages that draw their own child control - `/family/dashboard` and `CHILD_ADDRESSED_PATHS` - when the roster has 2+ children, e.g. `ProfileSwitcher` returns null when `pathname === "/family/dashboard" || addressesChild(pathname)`; keep it everywhere else. Give the home tabs the same age line as `SiblingLinks` (read `date_of_birth` from the shell roster by id, or render `SiblingLinks`-style labels in `UnderlineTabs`). Files: `src/components/ProfileSwitcher.tsx`, `src/components/family/FamilyNav.tsx`, `src/pages/FamilyDashboard.tsx` (lead: shell files).

**[Minor] 4. A sibling link drops keyboard focus**
- Evidence: the child on screen is a `span`, the others `Link`s (`SiblingLinks.tsx:64-79`); after activating "Lê Bảo Châu" the focused `<a>` is replaced by a `<span>`, so focus falls to `<body>`.
- Why it matters: a keyboard or switch user who changes child starts again from the top of the document; WCAG 2.4.3.
- Fix: keep every child a `Link` (the current one with `aria-current="page"` and `to` its own address), or move focus to the page `h1` (`tabIndex={-1}`) after a switch from the links. File: `src/components/family/SiblingLinks.tsx` (and the two pages' `h1` if focus moves there).

**[Minor] 5. The unmarked lessons are counted but not dated**
- Evidence: `AttendanceStrip.tsx:97-106` prints "1 held lesson has no mark from the teacher yet, so it is not counted here." with no date; `unmarkedHeld` (`FamilyDashboard.tsx:186-191`) keeps only a number.
- Why it matters: the next thing a parent does is ask the teacher about it, and the page knows the date but does not say it.
- Fix: carry the seed dates (`{ date }[]`, from `heldInWindow && isUnmarkedSeed`) on the portrait extra and say "Thu 26 Nov has no mark from the teacher yet." / "Buổi T5 26/11 giáo viên chưa điểm danh." for one, the dates listed for up to three, the count beyond. Files: `src/pages/FamilyDashboard.tsx`, `src/components/family/portrait/AttendanceStrip.tsx`, `src/lib/copy/family.ts`; update `scripts/familyDashboardBatch.test.ts` (lead).

**[Minor] 6. A switch from the header switcher on the home is neither announced nor cross-faded**
- Evidence: `switched` is set only in the tabs' `onValueChange` (`FamilyDashboard.tsx:631-634`); the live region (`:620-624`) and the cross-fade (`:642`) read it. Tuition and reports use `useChildSwitched`, which follows the child however it changed.
- Fix: `const switched = useChildSwitched(ready ? selected?.id : null)` and drop the local state. File: `src/pages/FamilyDashboard.tsx`.

**[Minor] 7. The portrait's name carries to a page that no longer has a target for it**
- Evidence: `ChildPortrait.tsx:369` sets `viewTransitionName: carry("child-<id>")` before `carryNavigate(reportsTo)`; the reports heading is now that same full name (`StudentLessonReports.tsx:106-113`) but carries no `viewTransitionName`, so the name fades out and a new one appears instead of moving (`fx/Carry.tsx` header: the name must exist on BOTH pages). Motion judged from code.
{% raw %}- Fix: on the reports page give the name span `style={{ viewTransitionName: carry(\`child-${shownChild.id}\`) }}` when it is the heading; Back then carries in reverse. This is the Family Learning Portrait signature (keep the child's identity visible across the change). File: `src/pages/StudentLessonReports.tsx`.{% endraw %}

**[Minor] 8. Smaller truth and wording points**
- Tuition with a roster of zero children says "Choose a child first, with the name at the top of the page." (`familyTuition.ts:15`, `Tuition.tsx:268-270`) where there is no name at the top; use the home's `home.noChildren` pair when `kids.length === 0`.
- An address month later than allowed is shown as this month but left in the address (`childSelection.ts:111-115`, `Tuition.tsx:128`); replace it like the missing `?student=`.
- The sibling links appear only once the roster answers, so the name and the skeleton jump ~52 px down on a cold load (`Tuition.tsx:209`, `StudentLessonReports.tsx:133`); reserve the row when the shell cache already holds 2+ children, as the home does (`FamilyDashboard.tsx:503-506`).
- English-only on the statement: skeleton label (`Tuition.tsx:288`), lesson status badges "Held"/"Scheduled" (`:494`), "Download Invoice" (fam-tuition-onechild-390 y 648-690).
- A shared link opened on a device with no stored choice may flash the "Who is this for?" picker before Tuition selects the linked child: `ProfilePicker` does not consult the address (`ProfilePicker.tsx:111-117`). Not seen; let the picker skip when `addressesChild(pathname) && params.has(CHILD_PARAM)` and the page has not answered `none`.

**[Minor] 9. Carried shell and copy items (not this unit's files)**
- Native `<install>` element in the family header: English, off the icon line, a grey box in dark (all captures y 8-30; `PWAInstallButton.tsx:78-88`).
- Header titles "Home", "Tuition", "Class Reports" without Vietnamese (fam-tuition-1280 y 20, fam-reports-1280 y 20).
- Points dialog `PeriodPicker`: English options, 36 px radios.
- The latest class note on Châu's portrait praises "Khôi" (fam-home-390 y 700-760): fixture text, but the class-notes policy that lets every family of a class read it is unchanged (R4 Minor 8).
- No `scripts/familyWeekSentence.test.ts` (R4 Minor 6); no next lesson (R4 Minor 10, needs a read).
- A failed BACKGROUND refetch of the statement leaves the last figures on screen with no note (`Tuition.tsx:273` shows the error only when nothing is held; R2 check g).
- Fixture: "Sun 29 Nov 2026 · 17:30 · Movers Comets (Tue/Thu)" (fam-reports-1280 y 468) is the preview's data, not the page's.

## 5. Earlier findings and their state

| Finding | State | Evidence |
|---|---|---|
| R4 Major 1 failure copy asserted "nothing is wrong" | Fixed | `family.ts:181-182` |
| R4 Major 2 Homework visit gives a point | Fixed | `StudentAssignments.tsx:59` |
| R4 Minor 1 "checked by the teacher" on every note | Fixed (claim removed) | `family.ts:173` |
| R4 Minor 2 caveat "list" / wrong cause | Fixed | `AttendanceStrip.tsx:88` (`where: "list"`, `cause`) |
| R4 Minor 3 seed counted as attended | Fixed this round | verified b |
| R4 Minor 4 "shown" over undrawn marks | Fixed | `AttendanceStrip.tsx:91-96` |
| R4 Minor 5 skeleton without tabs | Fixed | `FamilyDashboard.tsx:503-506`, `:576-581` |
| R4 Minor 6 weekSentence untested | Open | no test file |
| R4 Minor 7 repeated note sentence, "so far" | Fixed | `ThisWeek.tsx:53-56`; `family.ts:151` |
| R4 Minor 8 picker initial / switcher fallback / Install / "Home" / PeriodPicker | Partly: initial and fallback fixed; the rest open | `ProfilePicker.tsx:154`; `ProfileSwitcher.tsx:105-110` |
| R4 Minor 9 dead code, duplicate names, `Part` | Mostly: names and `lessonDay` fixed, `Part` adapted; eyebrow slot needs the lead | `ChildPortrait.tsx:182-207` |
| R4 Minor 10 next lesson, notes policy | Open | |
| R2 Minor 9 unresolved prices read as the bill | Fixed | `Tuition.tsx:478-485`, panel `:374-379` |
| R2 Minor 13 assistant button covers the last figure | End of page fixed (padding); mid-scroll overlap remains | `Layout.tsx:246`; fam-tuition-otherlink-390 |
| R2 Minor 14 date formats | Fixed on the statement | `Tuition.tsx:493` |

## 6. What is genuinely good and must not be lost

- `resolveChild` as a pure, tested rule: an unlisted child is never fetched, a pending roster shows no child, a failed roster with a contradicting link refuses to guess.
- The late-answer guard is belt and braces: per-child cache keys AND `answerIsFor` before drawing; the name changes first, then the whole statement at once; no figure ever moves.
- History semantics: a child switch is a step (Back returns the child), a month change is not; every other parameter survives a switch.
- The seed rule: one predicate, read for both paths, the note read and dropped inside `fetchChildren`, the unmarked count said in words beside the count it was taken out of.
- Ages from the roster's date of birth to tell alike names apart, the date itself never shown; full names never cut.
- The statement's money discipline (every figure the function's, `payable` "unavailable" rather than added up, unresolved shows no total).
- One arrival motion on the home; skeleton pulse off under reduced motion and Off.

## 7. Could not judge

- Anything below the first viewport: every capture is one screen tall (attendance part, aside rows, the lessons list, report bodies, the picker, the switcher menu).
- Motion: from code only.
- Dark mode of Tuition and reports (no dark capture); three or more children's tabs at 375; `&alike=1` and `&long=1` renders.
- The `slow=first`, Back and quiz-return journeys: checked in code, not watched.
- Live data: how many held lessons carry seeds or the 10 PM fill (status s.5 query), live column grants on `attendance.notes`.
- Vietnamese quality: every new key is `draft: true`.

## 8. What it would take to reach the bars

- Tuition (90) and reports (90): Major 1 and Minor 2 lift both Functional ratings to 5 and reports' Consistency to 4; Minor 3 (one child control per screen) and Minor 4 (focus) lift Visual / Hierarchy / Accessibility toward 5. Tuition then needs the English-only bits (Minor 8) for Consistency 5.
- Navigation (90): Minor 3 and the header titles in Vietnamese (Consistency 3 -> 4 or 5), the Install element gone from the family header (Visual 5).
- Home and portrait (95): the above, plus Minor 5 (dated unmarked lessons), Minor 6, a next-lesson line (needs the read the status lists), the weekSentence test, the `Section` eyebrow slot and one bilingual placement (stacked) across the portrait, and the carry landing on the reports name (Minor 7) as the portal's one narrative motion.
