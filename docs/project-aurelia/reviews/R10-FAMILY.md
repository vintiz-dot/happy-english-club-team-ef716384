# R10-FAMILY: independent review of the family portal after C6 FAM

Reviewer: independent, read-only; built none of this and wrote none of the earlier reviews. Code read at HEAD `208b345d` (main); the candidate is `ecd01f44` (checkpoint 9). Round read with `git diff 4d5ad459^1 4d5ad459` (the C6 FAM merge, commits `8bfb77da..7c095d1a`: `childSelection.ts`, `AllLeftStates.tsx` (new), `FamilyDashboard.tsx`, `Tuition.tsx`, `tuition/LeftChildren.tsx`, `tuition/TuitionCopy.tsx`, `leaderboard/PeriodPicker.tsx`, `copy/{family,familyTuition}.ts`, preview `screens/c6fam.ts`, `family-child-switch.test.mjs`), and the lead's `e6aa6000` for the family (`navSections.ts` `barCopy`, `copy/navigation.ts` `family.reports.bar`, `FamilyNav.tsx` `justify-start`, `nav-sections.test.mjs`, `useAuth.tsx` + `publicPaths.ts`). Also read, unchanged this round: `StudentLessonReports.tsx` (empty-roster branch), `StudentAssignments.tsx`, `StudentDashboard.tsx` (no-child branch), `student/band/Bi.tsx`, `useAgeBand` (`viBeneath`), `ProfileSwitcher.tsx` (failed state), `aurelia/{EmptyState,Section}.tsx`, `ui/select.tsx` (trigger height), `useLeftChildren.ts`, `monthRoster.ts` `billShownInMonth`, `lib/tuitionStatus.tsx`, `lib/date.ts`, `Layout.tsx:175-183` (tab title), the shot list `aurelia-cont-scratch/r10-shots.txt`. `status/C6-FAM.md` was checked claim by claim. Nothing was run.

**Motion judged from code, not seen.**

## What the R10 screenshots can and cannot show

Every image below was opened. Made-up data, reduced motion forced, all from the top of the page; 390 = phone frame x 65-455.

- New and useful: the home with nobody studying now in four of its six states (`home-allleft-owing-390`, `-1280`, `-nobills-390`, `-nobody-390`, `-fail-390`) and one dark frame (`home-dark-390`, the owing state); Tuition's all-left first screen for one child (`tuition-allleft-owing-390`, `-1280`), no bills (`-nobills-390`) and the failed read (`-fail-390`); `LeftOwingNote` in place under Khôi's name (`tuition-owing-inplace-390`); the no-bill month (`tuition-left-nobill-390`); the header switcher's failed state on Homework (`homework-roster-fail-390`, first time in four rounds); the bar (`shell/family-bar-390`, the two-child home).
- Still not seen: the all-left state with SEVERAL children (`c6fam-tuition&current=none` and `c6fam-home&current=none` without `&left=` were not in the shot list), either page's `&left=pending`, the lesson list's new date column, the portrait in dark mode (the one dark frame is the all-left empty state), 200 % zoom, the class reports page this round.

## 1. Verdict

| Interface | R8 | R9 | R10 | Bar | Result |
|---|---|---|---|---|---|
| Family home (`FamilyDashboard.tsx`) | 82.4 | 79.4 | **84.0** | 95 | NEEDS REFINEMENT (floor met) |
| The child's learning portrait (`ChildPortrait.tsx`, `AttendanceStrip.tsx`, PeriodPicker) | 89.0 | 89.0 | **89.0** | 95 | NEEDS REFINEMENT (floor met) |
| Family tuition statement (`Tuition.tsx` `ChildTuition` and its parts) | 83.0 | 86.0 | **91.0** | 90 | **PASS** (floor met) |
| Class reports and the sibling switch (`StudentLessonReports.tsx`) | 87.4 | 87.4 | **85.4** | 90 | NEEDS REFINEMENT (floor NOT met: Functional 3) |
| Family navigation (bottom bar and row, switcher, picker, header, Install) | 88.0 | 84.0 | **85.0** | 90 | NEEDS REFINEMENT (floor met) |

C6 FAM did the round well, and most of it is seen. The home no longer tells a family whose children have all left that nobody is linked: it says who has left and gives one way to the bills (`home-allleft-owing-390`: "Lê Gia Huy has left the school", "See Lê Gia Huy's bills"), or the office sentence when there is no bill in twelve months (`-nobills-390`), or "could not check" with Try again (`-fail-390`), from ONE tested rule shared with Tuition. Every R9 Tuition finding is fixed (Minors 1, 2, 4, 5 seen; 3, 6, 7 in code). The lead's one-word bar label fixed R9 Major 2 on every family page (the bar is 82 px again, icons on one line). Tuition passes its bar.

One Major stops the round, and it is the same false sentence for the third time: the **class reports** page, one of the four bar items, still tells a family whose children have all left "No children are linked to this account yet" and sends it to the office (new Major 1), one tap from a home that now says the child has left. C6 made the decision "one rule for Tuition and the home, so the two never contradict each other" and left out the third page that says the same words. No Blocker.

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`; with nobody studying now: `AllLeftStates.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The all-left states are calm and centred at 390 and 1280 (`home-allleft-owing-*`), the button wraps a long name inside it, dark holds (`home-dark-390`). An orphan "page." on its own line (y 330, `-owing-390` and `-dark-390`), the Vietnamese of the button splits "Lê Gia Huy" from "của" (y 409-433), the "nothing here" inbox icon on a state that has an action (Minor 4). Header still three lines at 1280 (y 14-72, carried). |
| Information hierarchy and usability | 15 | 4 | 12 | Who has left and where the bills are is the first thing read. It does not say whether anything is still owed, though the read it already made knows (`kid.owing`; Minor 2). Still no next lesson (carried). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. The new states arrive with no motion of their own; the skeleton pulse stops under reduced motion and Motion Off (`index.css:2225-2233`). |
| Functional completeness | 15 | 4 | 12 | Was 3. R9 Major 1 fixed and seen in four states, decided by `emptyRosterState` with `leftOnRecord` (tested); Check again asks both reads. Not 5: the bar from this page leads an all-left family to Reports' false "No children are linked" (Major 1) and to Homework / Schedule's "choose a child at the top" with nothing at the top (Minor 1); no `weekSentence` test (carried). |
| Navigation and discoverability | 10 | 4 | 8 | The all-left family now has its route: one child -> `/tuition?student=<id>` (his own newest bill), several -> `/tuition` (`leftBillsPath`, tested). Homework row still opens without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | Was 4 (bar 116 px). Bar 82 px (y 763-845) in every 390 frame; the all-left states fit 343 px with nothing cut; the assistant is not on the home. |
| Accessibility | 7 | 5 | 7 | The states keep h1 (greeting) -> h2; the failure is a `RetryNote`; the link names the child. |
| Performance (from code) | 5 | 4 | 4 | Three sequential reads, only when nobody studies now, sharing Tuition's cache entry for the default window. |
| Design consistency | 5 | 5 | 5 | The home and Tuition now say the same thing with the same component and copy (`AllLeftNoBills`, `left.*`). |
| **Total** | | | **84.0** | Bar 95: not met. Floor met. |

### (2) The child's learning portrait

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen again at 390 (`shell/family-bar-390`): card, week line, "From the classroom" hold their measure. Unchanged code. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | Card fits 343 px (x 81-439). |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 4 | 4 | The reports chunk still fetched on every home visit (carried). |
| Design consistency | 5 | 4 | 4 | The picker's words now live in the family copy file (`PeriodPicker.tsx:38-47`, `family.ts` `period.*`): R9's point fixed. Still: the month list in English, the eyebrow outside `Section`. |
| **Total** | | | **89.0** | Bar 95: not met. Dark mode of the portrait still not seen. |

### (3) Family tuition statement (`Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`, `tuition/*`, `AllLeftStates.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R9 Minor 4 fixed and seen (`tuition-left-nobill-390` y 597-688: "No lessons in August 2026, so there is no bill"); the lead on one line (`tuition-owing-inplace-390` y 255). Not 5: the date column (R9 Minor 6) is not seen; the picker's placeholder is 40 px for a 44 px picker, so the name still moves when it arrives (Minor 4); the no-bill and has-left states use the "nothing here" inbox icon. |
| Information hierarchy and usability | 15 | 5 | 15 | Was 4. The figure is in the first phone screen with the owing line in place (`tuition-owing-inplace-390`: note y 352-388, "To pay now" y 457, figure y 520); the all-left pages open on their title with no month picker (`-nobills-390`, `-fail-390`). 200 % not re-shot. |
| Animation and interaction (from code) | 15 | 5 | 15 | "See the list" lands under the header (`scroll-mt-20 md:scroll-mt-44`, on the same `<section>` as the id, `Section.tsx:35-39`) and moves focus to the heading, removing its `tabindex` on blur (`LeftChildren.tsx:59-71`); instant, so nothing to switch off. |
| Functional completeness | 15 | 5 | 15 | Was 4. R9 Minor 1 fixed and seen (`tuition-allleft-nobills-390`: "The children on this account have left the school ... ask the school office"); R9 Minor 2 fixed and seen (`-fail-390`: one note, one Try again). |
| Navigation and discoverability | 10 | 5 | 10 | One left child opens directly (`tuition-allleft-owing-390`: October 2026 statement first); the part below no longer lists the child already on screen (`leftPartView`, tested). |
| Responsive behaviour | 8 | 4 | 6.4 | Bar fixed. The assistant still floats over the statement: over the "You paid" box's right edge (`tuition-allleft-owing-390` x 392-440 y 700-746) and the "Bill for December 2026" row (`tuition-owing-inplace-390` same place). No text covered in these frames; content is. |
| Accessibility | 7 | 4 | 5.6 | R9 Minor 3 fixed in code. Still: browser tab "Tuition · Happy English Club" in English for every child (`Layout.tsx:182`). |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Was 5. The statement's state badge says "Underpaid" over "Đã thanh toán một phần" (partly paid): the two languages say different things, and only the English blames (Minor 3; `tuition-allleft-owing-390` x 333-438 y 393-443, `-1280` y 562-612). |
| **Total** | | | **91.0** | Bar 90: **met**. Floor met. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Was 4 for the four-line bar item only; the bar is fixed (one word, icons on one line in 13 frames). The page itself was not re-shot; R9's `c5fam-reports-failnow-390` is well composed. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 3 | 9 | Was 5. New Major 1: with every child gone, `family.kids.length === 0` -> "No children are linked to this account yet" with the office steps (`StudentLessonReports.tsx:151-162`): the false sentence R8 and R9 rated Major on Tuition and the home. R9 rated the home 3 for the same thing; so is this. |
| Navigation and discoverability | 10 | 4 | 8 | Quiz -> Homework names the child only through the header switcher (carried). |
| Responsive behaviour | 8 | 4 | 6.4 | Assistant over the first report (carried; not re-shot). |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Now three names: bar "Reports · Báo cáo", menu / header / tab "Class reports · Báo cáo buổi học", lead "Daily class reports · Báo cáo buổi học hằng ngày" (`studentLessons.ts:47`), and the lead is two lines here while Tuition's is now one (`TuitionBi inline`). |
| **Total** | | | **85.4** | Bar 90: not met. Floor NOT met (Functional 3). |

### (5) Family navigation (`FamilyNav.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `Layout.tsx` family branch, `familyTitle.ts`, `PWAInstallButton.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Was 3. "Reports / Báo cáo" on one line, icons level at y ~785, labels at y 808 / 827 (`shell/family-bar-390`; same in every R10 390 frame); items anchored to the top (`FamilyNav.tsx:246`, `:266`). Header still three lines at 1280 (`home-allleft-owing-1280` y 14-72). |
| Information hierarchy and usability | 15 | 5 | 15 | "Viewing:" rule intact. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | Was 5. The switcher's failed state is finally seen and is right ("Children could not be loaded · Try again", bilingual, 44 px, `homework-roster-fail-390` y 61-122), but the page under it says "Choose a child at the top of the page" in English only (Minor 1), and for an all-left family three of the four bar destinations dead-end (Major 1, Minor 1). |
| Navigation and discoverability | 10 | 5 | 10 | The long name stays where there is room (row, header, More, tab); the bar has the short word (`barCopy`, tested by `nav-sections.test.mjs`). |
| Responsive behaviour | 8 | 4 | 6.4 | Bar 82 px again. Install still 102 x 36 in the phone header (every 390 frame, x 240-342 y 12-48). |
| Accessibility | 7 | 4 | 5.6 | Install 36 px target; English browser tab titles (`Layout.tsx:182` uses `shownTitle`). |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Child controls still four designs (header dropdown, home tabs, sibling links, the left list). |
| **Total** | | | **85.0** | Bar 90: not met. Floor met. |

## 3. R9 findings: status

| R9 finding | State | Evidence |
|---|---|---|
| Major 1 the home tells an all-left family "No children are linked" | **Fixed and seen (4 of 6 states); not done on Class reports (new Major 1)** | `FamilyDashboard.tsx:598-634` asks `useLeftChildren` for the logins Tuition asks (`asksLeftChildren`) and decides with `emptyRosterState` (`childSelection.ts:340-347`, tested); `:723-761` renders allLeft / allLeftNoBills / unchecked / noChildren. Seen: `home-allleft-owing-390`, `-1280`, `-nobills-390`, `-nobody-390` (still "No children are linked" with Check again, correctly: nobody on record), `-fail-390`, `home-dark-390`. Not seen: several children (plural link "See their bills"), pending. The same false sentence remains on `StudentLessonReports.tsx:151-162`. |
| Major 2 "Class reports" broke the phone bar | **Fixed and seen** | `navigation.ts:19` `family.reports.bar` "Reports / Báo cáo"; `navSections.ts:314` `barCopy`; `FamilyNav.tsx:253` `item.barCopy ?? item.copy`; `justify-start` `:246`, `:266`; `nav-sections.test.mjs` (one word, at most two Vietnamese words, the long name kept off the bar). Every R10 390 frame: bar y 763-845, one line per label. |
| Minor 1 Tuition "No children are linked" when left children have no bill with money | **Fixed and seen** | `leftOnRecord` = `students.length` (`Tuition.tsx:272-274`); `AllLeftNoBills` (`AllLeftStates.tsx:34-43`); `tuition-allleft-nobills-390`, `home-allleft-nobills-390`. Dead end by design: the app holds no office contact, so no action. |
| Minor 2 two failure notes | **Fixed and seen** | `leftPartView(... bodySaysUnchecked)` (`childSelection.ts:386-398`, tested); `tuition-allleft-fail-390`: one note, one Try again. |
| Minor 3 "See the list" under the header, focus left on the link | **Fixed in code, not capturable** | `LeftChildren.tsx:59-71` (`goToLeftList`), `:125` `ANCHORED`. The fixture has no family with two owing. |
| Minor 4 no-bill month names the child four times | **Fixed and seen** | `familyTuition.ts:20`; `tuition-left-nobill-390` y 597-688. Now tab, heading and the "has left" line: three, which is right. |
| Minor 5 all-left page keeps a month picker | **Fixed and seen** | `Tuition.tsx:349-355`; no picker on `tuition-allleft-nobills-390` or `-fail-390`. Its placeholder is 4 px short (Minor 4). |
| Minor 6 the lesson list's state words do not line up | **Fixed in code, not seen** | `Tuition.tsx:786` `min-w-[6.5em] shrink-0 whitespace-nowrap`; 6.5em = 104 px at body size holds "28 Nov 2026". No R10 shot of the list. |
| Minor 7 200 % zoom, no money in the first screen | **Partly (code and 390 seen; 200 % not re-shot)** | The lead is one line (`TuitionCopy.tsx:28-37`; seen y 255); `LeftOwingNote` is one link of one line per language (seen y 352-388, two lines in place of four plus a 44 px link). |
| Minor 8 render-time ref write | Fixed | `FamilyDashboard.tsx:586-592`, state set in an effect, only turns on. |
| Minor 8 `soleLeftId` / `allLeft` untested | Fixed | `soleLeftChild`, `saysAllLeft`, `leftReadOf` in `childSelection.ts`, cases in `family-child-switch.test.mjs`. The pages' wiring of them is not tested (only the pure rules). |
| Minor 8 picker words in the tuition file | Fixed | `family.ts` `period.*`; `PeriodPicker.tsx:38-47`. |
| Minor 8 `owingMany` counted bills in Vietnamese | Fixed | `left.owingLineMany` "{n} con đã nghỉ học" (children in both). |
| Minor 8 "See the bill" names no child | Fixed | The link's text is the line naming the child (`LeftChildren.tsx:80-117`). |
| Minor 8 the part lists the child on screen | Fixed in code | `leftPartView` returns "none" (tested); below the first screen of `tuition-allleft-owing-390`. |
| Minor 8 preview | **Mostly** | `c6fam.ts`, every state from the top. Not in the shot list: several children all left (both pages), pending, the lesson list, the portrait in dark. |
| R7 Minor 4 200 % | Partly | As Minor 7. |
| Carried: header three lines, Install 36 px | **Not fixed** (lead's) | `home-allleft-owing-1280` / `tuition-allleft-owing-1280` y 14-72; every 390 frame x 240-342 y 12-48. |
| Carried: assistant over content | **Open** | Over the statement's boxes in `tuition-allleft-owing-390` and `tuition-owing-inplace-390` (x 392-440 y 700-746), no text covered in these frames. |
| Carried: English browser tab titles, next lesson, `weekSentence` test, class-notes policy, cold-load name jump, four child-control designs, the reports lead | Open | `Layout.tsx:182`; no `weekSentence` in `scripts/`; `studentLessons.ts:47`. |

The status file's claims check out against the code, with two corrections: the picker's placeholder is not "of its size" (40 px against the trigger's `min-h-hec-target`, 44 px; Minor 4), and "one decision ... so the two pages never contradict each other" is true for two pages of the three that make it (Major 1).

## 4. New findings (most severe first)

**[Major] 1. Class reports still tells a family whose children have all left "No children are linked to this account yet"**
- Evidence: `StudentLessonReports.tsx:149-162`: with no child chosen and `family.live && family.kids.length === 0` (the shell roster, `is_active = true` only, `useShellQueries.ts:54-60`), the page shows `home.noChildren` "No children are linked to this account yet · Tài khoản này chưa được liên kết với con nào" and `home.noChildrenSteps` (tell the office your child's name, press Check again). It never asks `useLeftChildren` and never calls `emptyRosterState`. Class reports is one of the four bar items (`navSections.ts:314`, `place: "bar"`). From code; no fixture renders it (`c6fam.ts` has no reports screen).
- Why it matters to the parent: this is R8 Major 1 (Tuition) and R9 Major 1 (home) a third time. After this round the home says "Lê Gia Huy has left the school" (`home-allleft-owing-390`), and one tap on "Reports" in the bar says no child is linked and sends the parent to the office for nothing. The parent settling a departed child's last month, or wanting the last reports, meets a false statement and a contradiction between two pages of the same app.
- Fix: in `StudentLessonReports.tsx`, when `family.live && family.kids.length === 0`, ask the same question as the home (`useLeftChildren` with `monthsOffered(currentMonth)`, `enabled` by `asksLeftChildren(role, authLoading)`) and decide with `emptyRosterState({ left: leftReadOf(...), leftCount, leftOnRecord })`: `pending` -> the page skeleton; `allLeft` -> the `left.allLeftTitle` / `left.oneLeftTitle` title, a body such as "Class reports are shown for children studying now. Their bills are on the Tuition page. · Báo cáo buổi học chỉ hiển thị cho các con đang học. Hóa đơn ở trang Học phí." (new key in `family.ts`, `draft: true`) and the `leftBillsPath` link (reuse `AllLeftHome` with a `body` prop, or a small `AllLeftElsewhere`); `allLeftNoBills` -> `AllLeftNoBills`; `unchecked` -> `RetryNote` with `left.allLeftUnchecked`; `noChildren` -> today's state, its Check again asking both reads. Add a source assertion to `family-child-switch.test.mjs` (or `family-learning-navigation.test.mjs`) that every page drawing `home.noChildren` goes through `emptyRosterState`, so a fourth page cannot regress, and a `c6fam-reports&current=none` preview row.

**[Minor] 1. Homework and Schedule tell a parent with no child on screen to "Choose a child at the top of the page", in English, when there is nothing to choose**
- Evidence: `homework-roster-fail-390`: the header says "Children could not be loaded · Try again / Chưa tải được danh sách các con · Thử lại" (y 61-122, correct), and the page below says "My homework" / "Choose a child at the top of the page to see their homework." (y 255-340) with no Vietnamese. Code: `StudentAssignments.tsx:66-70` renders `hw.title` / `hwl.pick` through the student `Bi`, which shows the Vietnamese only when the CHILD's band asks for it (`Bi.tsx:20-29`, `useAgeBand` `viBeneath`, `:171`); with no child there is no band, so a family gets English only. `StudentDashboard.tsx:413-423` (the family's Schedule) does the same with `profile.pick` "Choose a child at the top of the page to open their home." For a family whose children have all left the switcher draws nothing (`ProfileSwitcher.tsx:109`, `students.length === 0`), so both pages point at an empty header. The class reports page does this correctly (`child.chooseAbove` through `FamilyBi`; `LessonReports.tsx:456` `always`).
- Why it matters: the parent is told to do something the page has just said cannot be done, in a language many Vietnamese parents do not read, under a heading in the child's voice ("My homework"). A failed read reads like "nothing chosen".
- Fix: for a family login with no child shown, both pages draw one shared family state (e.g. `FamilyNoChildShown` in `components/family/`), always bilingual (`FamilyBi`), addressed to the parent: when the roster failed, "The list of your children could not be loaded. Use Try again at the top. · ..." (no second Try again: the header has it); when nobody studies now, the Major 1 decision (has left + the way to the bills, or no children linked); otherwise `child.chooseAbove`. Files: `StudentAssignments.tsx`, `StudentDashboard.tsx`, new component, `family.ts`.

**[Minor] 2. The all-left home does not say whether anything is still to pay**
- Evidence: `home-allleft-owing-390` (the fixture's Huy owes 1.100.000 đ on October, `tuition-allleft-owing-390` y 470) reads "Lê Gia Huy has left the school / The bills from the last twelve months are on the Tuition page." and a filled primary button. A family whose left children's bills are all paid gets the same words and the same filled button. `AllLeftHome` (`AllLeftStates.tsx:46-66`) receives `kids` that already carry `owing` ("owing" / "clear" / "unknown", from the newest bill's trigger-kept `carry_out_debt`) and ignores it; Tuition's `LeftOwingNote` uses exactly that field.
- Why it matters: for this family the home's one job is "what should I do": pay, or nothing. The page knows and does not say, and it pushes the paid-up family to a bill as if something were due.
- Fix: in `AllLeftHome`, when any kid is `owing`, put the existing line under the title ("Lê Gia Huy, who has left: a bill is still to pay" / the `left.owingLineMany` form; no amount, as on Tuition) and keep the filled button; when every kid is `clear`, say "Nothing is left to pay on the newest bill. · ..." (new key, `draft: true`) and make the link `variant="outline"`; `unknown` keeps today's words. "The bills" when one bill is listed reads as plural; use "{name}'s bills from the last twelve months" only when `months.length > 1`. Case in `family-child-switch.test.mjs` if the choice moves into `childSelection.ts`.

**[Minor] 3. "Underpaid" in English, "partly paid" in Vietnamese**
- Evidence: the statement's badge for a bill with a payment and something left: `familyTuition.ts:122` `{ en: "Underpaid", vi: "Đã thanh toán một phần" }` with a warning triangle (`tuitionStatus.tsx:51`); seen first-screen on the all-left statement (`tuition-allleft-owing-390` x 333-438 y 393-443, `-1280` y 562-612). The comment above it says the Vietnamese sits under "the existing English word", the admin lists' word. Also `tuition.state.open` "Open" / "Chưa phát sinh" (not yet incurred).
- Why it matters: the two languages tell the parent different things, and only the English, with a warning icon, says they got it wrong; a parent who paid half on purpose, as many do, is told off in one language and not the other. House rule: no shame.
- Fix: the family's English follows the Vietnamese: "Part paid" for `underpaid` (and "Nothing charged yet" for `open`), in `familyTuition.ts` only, so the admin lists keep "Underpaid". The state decision (`getPaymentStatus`) does not change. Note for the Vietnamese reader with the other drafts.

**[Minor] 4. Smaller points**
- The picker's placeholder is `h-10` (40 px) for a trigger that is `min-h-hec-target` (44 px) (`Tuition.tsx:354`, `ui/select.tsx:26`), so the name moves 4 px when the picker arrives, which the comment above it says cannot happen; and on an all-left page with several children the placeholder shows while the left read is out and then goes, moving the title and the list up by the picker's row (from code; `&left=pending` was not shot). Use `h-11` (or `min-h-hec-target`), and hold it only while `choice.kind === "waiting"` for a login expected to have a current child (`family.expected > 0`).
- An orphan word: "The bills from the last twelve months are on the Tuition / page." (`home-allleft-owing-390` and `home-dark-390` y 310-330). `EmptyState`'s body has no `text-pretty` (`EmptyState.tsx:72`); add it there (shared primitive, the lead's) or on the `FamilyBi` body. In the button the Vietnamese wraps "Lê Gia Huy" alone onto a second line (y 409-433): at `max-sm` put the Vietnamese beneath (not `inline`), or keep the name together with `whitespace-nowrap` on it.
- The "has left" and "no bill" states use `kind="none"` and its inbox icon, whose default meaning is "Nothing here yet" (`EmptyState.tsx:15`); the has-left home has a primary action. An icon that says what happened (a person-leaving or receipt icon) or none.
- The new home line takes the month from the device clock, `monthsOffered(dayjs().format("YYYY-MM"))` (`FamilyDashboard.tsx:605`), the same week the lead moved staff month stamps to the school clock (`monthKey()`, A40, `641466b6`). Tuition does the same (`Tuition.tsx:141`, `:202`), so the two share a cache key; move both to `monthKey()` together.
- The class reports' lead is still two lines and still "Daily class reports" (`studentLessons.ts:47`), while Tuition's is now one line: the two child pages built on `ChildHeading` now differ in form as well as name. Rename it to the menu's "Class reports" and pass the same `inline` form.
- Preview: add the several-children all-left frames for both pages (`c6fam-tuition&current=none`, `c6fam-home&current=none`), `&left=pending` on both, `c5fam-tuition&at=lessons` (the date column), `family-portrait&theme=dark`, a reports all-left row once Major 1 is done, and a 640 px frame of `c6fam-tuition&left=owing`.

## 5. What would raise each score to its bar

- **Tuition (90, now 91.0, PASS):** keep it. To go further: Minor 3 (Consistency 5), the date column seen and the 44 px placeholder (Visual 5), the assistant given a gutter below `sm` (Responsive 5), per-child bilingual tab titles (Accessibility 5).
- **Reports (90, now 85.4):** Major 1 (Functional back to 5: 91.4), then the lead renamed and one line (Consistency 5), the assistant (Responsive 5).
- **Navigation (90, now 85.0):** Major 1 and Minor 1 (Functional 5: 88.0), a 44 px Install (Responsive 5, Accessibility toward 5: 89.6), the header on two lines (Visual 5: 93.6).
- **Home (95, now 84.0):** Major 1 and Minor 1 (Functional 5, the bar's destinations no longer dead-end), Minor 2 (Hierarchy toward 5), a next-lesson line, the `weekSentence` test, Minor 4's orphan and button wrap (Visual 5), the Homework row carrying the child (Navigation 5). All of these are needed for 95.
- **Portrait (95, now 89.0):** the `Section` eyebrow slot and the picker's month list in Vietnamese (Consistency 5), a next-lesson line (Hierarchy 5), the Homework row with the child (Navigation 5), the reports chunk loaded on demand (Performance 5), and a dark-mode shot.

## 6. What is genuinely good and must not be lost

- "Who is linked" is one pure, tested rule for both pages (`emptyRosterState` with `leftOnRecord`, `leftReadOf`, `asksLeftChildren`), with an honest state for every answer: has left with bills, has left without, could not check, nobody. A failed read is never "nobody". Extend it; do not copy it.
- The home sends one left child straight to that child's own bill (`/tuition?student=<id>`), and Tuition opens it on the child's newest month with money: two taps from sign-in to the figure. Seen.
- No amount is shown anywhere outside the statement: the home and the owing line say "a bill is still to pay" from the trigger-kept carry, never a sum; every figure is calculate-tuition's through `formatVND`.
- One failed read, one note, one Try again (`leftPartView`), seen.
- The bar fix kept the long name where there is room and put a short word where there is not, with a test that holds every bar label to one word.
- Check again on "nobody linked" now asks both reads that the sentence rests on, on both pages.

## 7. Could not judge

- The all-left state with several children on either page, the pending states, the date column, the portrait in dark mode and 200 % zoom (not in the shot list).
- Major 1 is from code: no preview fixture renders the reports page with nobody studying now.
- How many live families have only children who have left, and how many family logins reach their children through `students.linked_user_id` with no `families.primary_user_id` row: for those, `useLeftChildren` returns nobody (`useLeftChildren.ts:48`), so the home and Tuition still say "No children are linked" if every child has left. Worth a count before deciding whether it matters.
- "Has left" rests on `students.is_active = false`; AGENTS.md says `is_active` decides nothing for a MONTH's list. For "who studies now" it is the shell's existing rule and this round did not change it, but a child deactivated before the last enrolment ends will read "has left" on the home while still in this month's bill.
- Vietnamese quality of the new drafts (all `draft: true`).
- Motion: from code only.
