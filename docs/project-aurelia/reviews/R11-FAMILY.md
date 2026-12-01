# R11-FAMILY: independent review of the family portal after C7 FAM

Reviewer: independent, read-only; built none of this and wrote none of the earlier reviews. Code read at HEAD `6108df03` (main); the candidate is `4677a6ca` (checkpoint 10). Round read from `git log --first-parent ecd01f44..4677a6ca`: the family merge `32396628` (`aurelia/c7-fam`: `useEmptyRoster.ts` (new), `FamilyNoChildShown.tsx` (new), `AllLeftStates.tsx`, `childSelection.ts` `leftMoneyView`, `FamilyDashboard.tsx`, `StudentLessonReports.tsx`, `StudentAssignments.tsx`, `StudentDashboard.tsx`, `Tuition.tsx`, `copy/{family,familyTuition}.ts`, preview `screens/c7fam.ts`, `family-child-switch.test.mjs`) and the lead's `18605fb7` where it touches families (`ui/sonner.tsx` offsets, `Layout.tsx` `--hec-sticky-top`, `DataTable.tsx`, `StartupGuard.tsx` + `useAuth.tsx` reading `lib/publicPaths.ts`). Also read, unchanged this round, because the new states depend on them: `ProfilePicker.tsx`, `ProfileSwitcher.tsx`, `StudentProfileContext.tsx`, `useFamilyRoster.ts`, `student/familyAudience.ts`, `student/homework/HomeworkView.tsx` (family title), `lib/tuitionStatus.tsx`, `Tuition.tsx` zero-total branch, the shot list `aurelia-cont-scratch/r11-shots.txt` and `c10-r11-shots.log`. `status/C7-FAM.md` was checked claim by claim. Nothing was run.

**Motion judged from code, not seen.**

## What the R11 screenshots can and cannot show

Every image below was opened. Made-up data, reduced motion forced, from the top of the page; 390 = phone frame x 65-455 in a 520 px image.

- New and useful: Class reports with nobody studying now in four states (`reports-owing-390`, `-clear-390`, `-nobody-390`, `-fail-390`) and at 1280 (`reports-owing-1280`); Homework all-left (`homework-owing-390`) and with the roster failing (`homework-roster-fail-390`); the Schedule with nobody linked (`schedule-nobody-390`); the all-left home owing and paid up (`home-owing-390`, `home-clear-390`); Tuition with a current child and a left child owing (`tuition-owing-390`); the bar on the two-child home (`bar-390`).
- Not seen: any state with SEVERAL children who have left (the default `c7fam-*` and `c6fam-home&current=none` were not in the shot list), `&left=pending` / `unknown` / `nobills` on the new pages, Homework / Schedule "choose at the top", the Schedule all-left with bills, the Tuition badge "Part paid" (the list used `c6fam-tuition&left=owing`, a current child whose bill is Unpaid, not `c6fam-tuition&current=none&left=owing`, which the status file names for it), the placeholder, the lesson list's date column, dark mode (no dark frame at all this round), 200 % zoom, the portrait at 1280. And no fixture renders the path most real families will take (new Major 1): every preview starts with nothing remembered on the device.

## 1. Verdict

| Interface | R9 | R10 | R11 | Bar | Result |
|---|---|---|---|---|---|
| Family home (`FamilyDashboard.tsx`) | 79.4 | 84.0 | **84.0** | 95 | NEEDS REFINEMENT (floor met) |
| The child's learning portrait (`ChildPortrait.tsx`, `AttendanceStrip.tsx`, PeriodPicker) | 89.0 | 89.0 | **89.0** | 95 | NEEDS REFINEMENT (floor met) |
| Family tuition statement (`Tuition.tsx` `ChildTuition` and its parts) | 86.0 | 91.0 | **92.0** | 90 | **PASS** (floor met) |
| Class reports and the sibling switch (`StudentLessonReports.tsx`) | 87.4 | 85.4 | **89.4** | 90 | NEEDS REFINEMENT (floor met) |
| Family navigation (bottom bar and row, switcher, picker, header, Install) | 84.0 | 85.0 | **82.0** | 90 | NEEDS REFINEMENT (floor NOT met: Functional 3) |

C7 FAM fixed R10 Major 1 and it is seen: Class reports no longer tells a family whose children have all left that nobody is linked; it says who has left, whether a bill is still to pay and the way to it (`reports-owing-390`, `-clear-390`), "No children are linked" only when nobody is on record (`-nobody-390`), and "could not check" with one Try again (`-fail-390`), all from ONE hook (`useEmptyRoster`) and ONE switch (`NobodyStudying`) now shared by the home, the reports, Homework and the Schedule, with a source test that a fifth page cannot draw the sentence on its own. Every R10 Minor is done in code and most are seen (the money line on the home, the orphan, the button's Vietnamese, the door icon, Homework / Schedule addressed to the parent in both languages). Tuition holds its pass and gains Consistency from code ("Part paid", not seen).

One new Major, found in code, stops the navigation from passing, and it is the round's own subject: the has-left states on **Homework and the Schedule are unreachable for any family whose device remembers a child**, which is every family that has opened the home (it selects and stores the first child). The picker clears a remembered child only when the list still has someone in it (`ProfilePicker.tsx:65-72`), so when the last child leaves, Homework draws that child's homework under the bare title "Homework" with no name, and the Schedule draws that child's page, while the home and Reports say "has left" (new Major 1). It is not a regression of C7: it predates it, and R10 missed it too; but C7's claim "a family whose children have all left reads 'has left' here too" holds only on a device that never chose a child, which is the case the preview shows and real families are not. No Blocker.

The score changes are small on purpose: the integer ratings of the home moved by fixes that were each one reason among several (carried items keep them at 4), and Reports' Functional comes back from 3 to 4, not 5 (new Minor 1: a departed child's reports have no way back).

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`; with nobody studying now: `useEmptyRoster.ts`, `AllLeftStates.tsx` `NobodyStudying`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R10 Minor 4 fixed and seen: no orphan ("The bill for October 2026 is on the Tuition page." one line, `home-owing-390` y 360), the button's Vietnamese beneath its English (y 415-477), an open-door icon in place of the inbox (y 172-218), the paid-up link quieter (outline, `home-clear-390` y 415-478). Not 5: the shell header is still three lines at 1280 on every family page (seen on `reports-owing-1280` y 14-72; the home at 1280 not re-shot) and no dark frame this round. |
| Information hierarchy and usability | 15 | 4 | 12 | R10 Minor 2 fixed and seen: "A bill is still to pay." in medium ink right under the title (`home-owing-390` y 310), "Nothing is left to pay on the newest bill." (`home-clear-390` y 310). Not 5: the home with a child studying still gives no next lesson (carried). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. The new states (`StateFrame`) carry no motion; the skeleton pulse stops under reduced motion and Motion Off. |
| Functional completeness | 15 | 4 | 12 | The bar's Reports now agrees with the home (seen). Not 5: for a family whose device remembers a child, the bar's Homework and Schedule still show the departed child's pages (new Major 1); no `weekSentence` test (carried, `scripts/` has none). |
| Navigation and discoverability | 10 | 4 | 8 | One left child -> his own bill (`leftBillsPath`, seen as "See Lê Gia Huy's bill"). Homework row still opens without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | Bar 82 px (y 763-845); the states fit 343 px; the assistant is not on the home. |
| Accessibility | 7 | 5 | 7 | h1 (greeting) -> h2 (state title); icon `aria-hidden`; the link names the child in both languages. |
| Performance (from code) | 5 | 4 | 4 | Same three reads as R10, now through the shared hook and the same cache key as Tuition (`monthsOffered(monthKey())` on both). |
| Design consistency | 5 | 5 | 5 | The home, Reports, Homework and the Schedule draw the same states from the same component. (`StateFrame` restates `EmptyState`; see Minor 4.) |
| **Total** | | | **84.0** | Bar 95: not met. Floor met. |

### (2) The child's learning portrait

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen again at 390 (`bar-390`): card, week line, "From the classroom" hold their measure. Code unchanged. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged: no next lesson. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | Card x 81-439 at 390. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 4 | 4 | The reports chunk still fetched on every home visit (carried). |
| Design consistency | 5 | 4 | 4 | Month list in English, eyebrow outside `Section` (carried). |
| **Total** | | | **89.0** | Bar 95: not met. Dark mode of the portrait still never seen. |

### (3) Family tuition statement (`Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`, `tuition/*`, `AllLeftStates.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The placeholder is now `h-11` for the 44 px trigger (`Tuition.tsx:377`, code, not seen). Not 5: the date column and the placeholder are still not seen; a no-lessons month still draws the inbox icon (`EmptyState kind="none"`, `Tuition.tsx:608`). |
| Information hierarchy and usability | 15 | 5 | 15 | Seen again (`tuition-owing-390`): name y 291, the left child's owing line in place y 359-379, "To pay now" y 457 and the figure y 522 in the first phone screen. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged; "No children are linked" now drawn by the shared `NoChildrenLinked` after Tuition's own `emptyRosterState` (`Tuition.tsx:503-510`), Check again still asks both reads. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | The assistant (x 392-440 y 698-746) still sits on the "Bill for December 2026" row (`tuition-owing-390`); no text covered in this frame. |
| Accessibility | 7 | 4 | 5.6 | Browser tab still "Tuition · Happy English Club" for every child (`Layout.tsx:222`). |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Was 4. R10 Minor 3 fixed in code: the family statement draws its own badge from the same state, icon and tone, with the family's words, English and Vietnamese now saying the same thing ("Part paid" / "Đã thanh toán một phần", `familyTuition.ts:128`; `familyStateWords`, `Tuition.tsx:68-80`, `:552-557`); the admin lists keep "Underpaid"; held by `family-child-switch.test.mjs`. Not seen: the shot list's Tuition frame is Unpaid (`tuition-owing-390` x 353-438 y 444-472). "Nothing charged yet" for `open` cannot mislead: a zero total never reaches the badge (`Tuition.tsx:601`). |
| **Total** | | | **92.0** | Bar 90: **met**. Floor met. C7 did not take it back below. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | The new states are calm and centred at 390 and 1280 (`reports-owing-390`, `-1280`): title, icon, the "has left" title, a short body, one action; the page title says "Class reports · Báo cáo buổi học" (y 92 / 124), the menu's name. |
| Information hierarchy and usability | 15 | 4 | 12 | The parent reads who has left, then why the page is empty, then money, then where (`reports-owing-390` y 296-530): what to do is the third paragraph (Minor 3). |
| Animation and interaction (from code) | 15 | 5 | 15 | Nothing new animates. The description line is drawn while the left read is out and removed when it answers, so the state moves up one block once (Minor 4, not seen). |
| Functional completeness | 15 | 4 | 12 | Was 3. R10 Major 1 fixed and seen in four of seven states (owing, clear, nobody, fail) through the shared rule. Not 5: a departed child's approved reports have no way back (new Minor 1). |
| Navigation and discoverability | 10 | 4 | 8 | Quiz -> Homework names the child only through the header switcher (carried). |
| Responsive behaviour | 8 | 4 | 6.4 | Assistant over the first report (carried; the list was not re-shot; in the new states it covers nothing, x 392-440 y 698-746). |
| Accessibility | 7 | 5 | 7 | h1 "Class reports" -> h2 state title; the Retry note is the shared one. |
| Performance (from code) | 5 | 4 | 4 | The left read only when the roster is empty (`enabled`), same cache entry as the home. |
| Design consistency | 5 | 5 | 5 | Was 4. The family page's name is now the menu's ("Class reports", `family.ts` `reports.lead`), its lead one line with the Vietnamese after a dot like Tuition's (`StudentLessonReports.tsx:213-218`, code); the bar keeps its short word by design. |
| **Total** | | | **89.4** | Bar 90: not met (0.6 short). Floor met. |

### (5) Family navigation (`FamilyNav.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `Layout.tsx` family branch, `familyTitle.ts`, `PWAInstallButton.tsx`; the bar's destinations as reached from it)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Bar one line per label in every 390 frame (y 763-845). Header still three lines at 1280 (`reports-owing-1280` y 14-72: "Class reports / Báo cáo buổi học / Happy English Club"). |
| Information hierarchy and usability | 15 | 5 | 15 | "Viewing:" rule intact. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 3 | 9 | Was 4. R10 Minor 1 fixed and seen where the device remembers nothing (`homework-owing-390`, `homework-roster-fail-390`, `schedule-nobody-390`). But the picker keeps a departed child remembered when the list is empty (`ProfilePicker.tsx:65-72`), so on a real family's device Homework and the Schedule open that child's pages, Homework under no name (new Major 1). |
| Navigation and discoverability | 10 | 5 | 10 | The long name where there is room, the short word on the bar. |
| Responsive behaviour | 8 | 4 | 6.4 | Install still 102 x 36 in every 390 frame (x 240-342 y 12-48). The lead's toast lift (72 px) still ends inside the 82 px bar (Minor 5). |
| Accessibility | 7 | 4 | 5.6 | Install 36 px target; English browser tab titles (`Layout.tsx:222`). |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Child controls still four designs (header dropdown, home tabs, sibling links, the left list). |
| **Total** | | | **82.0** | Bar 90: not met. Floor NOT met (Functional 3). |

## 3. R10 findings: status

| R10 finding | State | Evidence |
|---|---|---|
| Major 1 Class reports says "No children are linked" to an all-left family | **Fixed and seen** (4 of 7 states) | `StudentLessonReports.tsx:81`, `:163-171`: `useEmptyRoster(isFamily && family.live && family.kids.length === 0)` and `NobodyStudying`; `useEmptyRoster.ts:47-85` runs `asksLeftChildren`, `useLeftChildren`, `leftReadOf`, `emptyRosterState`. Seen: `reports-owing-390` ("Lê Gia Huy has left the school", "A bill is still to pay.", "See Lê Gia Huy's bill"), `-clear-390`, `-nobody-390` (correctly "No children are linked": nobody on record), `-fail-390` (one note, Try again), `-owing-1280`. Not seen: several children, `nobills`, `pending`, `unknown`. The source test (`family-child-switch.test.mjs`, "drawn by ONE component" and "decides with the one rule first") holds the sentence to `NoChildrenLinked` inside the `noChildren` branch. |
| Minor 1 Homework / Schedule "Choose a child at the top", English only | **Fixed and seen where nothing is remembered; unreachable otherwise (new Major 1)** | `FamilyNoChildShown.tsx`; `StudentAssignments.tsx:74-81`, `StudentDashboard.tsx:418-433`. Seen: `homework-owing-390` (page title "Homework / Bài tập", the has-left state), `homework-roster-fail-390` (header y 61-122 and the page's failure, no second button), `schedule-nobody-390`. Not seen: "Choose a child at the top" (several, none chosen), the Schedule all-left with bills, `examReports` / "Your child's page". |
| Minor 2 the all-left home does not say whether anything is owed | **Fixed and seen** | `leftMoneyView` (`childSelection.ts:417-426`, tested); `AllLeftStates.tsx:126-137`; `home-owing-390` y 310, `home-clear-390` y 310 with the outline link. One child with one month: "The bill for October 2026 ..." and "See ... bill" (singular), seen. Several: not seen. |
| Minor 3 "Underpaid" over "Đã thanh toán một phần" | **Fixed in code, not seen** | `familyTuition.ts:128` "Part paid", `:130` "Nothing charged yet"; `Tuition.tsx:68-80`, `:552-557`; test. The R11 Tuition frame shows "Unpaid" (another state). |
| Minor 4 placeholder 40 px | Fixed in code | `Tuition.tsx:377` `h-11`, held only while `choice.kind === "waiting"`. The builder's reason for not adding `family.expected > 0` (0 on every cold load) is right. Not seen. |
| Minor 4 orphan "page." | **Fixed and seen** | `StateFrame` body `text-pretty` (`AllLeftStates.tsx:62`); `home-owing-390` y 360 one line. |
| Minor 4 button's Vietnamese splits the name | **Fixed and seen** | `AllLeftStates.tsx:166-181`; `home-owing-390` y 415-477, `reports-owing-390` y 557-617: "See Lê Gia Huy's bill" over "Xem hóa đơn của Lê Gia Huy". |
| Minor 4 inbox icon on states with an action | **Fixed and seen** | `StateFrame` with `DoorOpen`; seen on every has-left frame. By a second component (Minor 4 below). |
| Minor 4 device-clock month | Fixed in code | `useEmptyRoster.ts:51`, `Tuition.tsx:223` `monthKey()`; same `monthsOffered` result so the same cache key. |
| Minor 4 the reports' lead | **Fixed; partly seen** | `reports.lead` "Class reports" (`family.ts`), one line `inline` (`StudentLessonReports.tsx:213-218`). Seen as the title with no child; the lead above a child's name not re-shot. |
| Minor 4 preview | **Partly** | `c7fam.ts` covers every state, but the shot list took 12 of them; several-children, pending, dark, the date column, 640 px, the Part paid badge not taken. No fixture has a remembered child (Major 1). |
| Carried: header three lines, Install 36 px | **Not fixed** (lead's) | `reports-owing-1280` y 14-72; every 390 frame x 240-342 y 12-48. |
| Carried: assistant over content | **Open** | `tuition-owing-390` x 392-440 y 698-746 on the "Bill for December 2026" row. |
| Carried: English tab titles, next lesson, `weekSentence` test, class-notes policy, cold-load name jump, four child-control designs | Open | `Layout.tsx:222`; no `weekSentence` in `scripts/`. |

The status file's claims check out against the code, with three corrections: (1) "Class reports, Homework and the Schedule ... a family whose children have all left reads 'has left' here too" is true for Reports, and for Homework and the Schedule only on a device that never chose a child (Major 1); (2) the "Part paid" badge is listed as capturable but was not captured; (3) the scratch jsdom run (9 of 9) is outside the repo and could not be checked.

## 4. New findings (most severe first)

**[Major] 1. On a device that remembers a child, Homework and the Schedule show a departed child's pages to an all-left family, Homework under no name, while the home and Reports say the child has left**
- Evidence (code; no fixture has a remembered child, so no screenshot can show it):
  - The choice is stored on the device (`StudentProfileContext.tsx:21-30`, `localStorage "selected_student_id"`) and set for every family that opens the home: the home selects its first child when none is chosen (`FamilyDashboard.tsx:604-620`), and the switcher and picker auto-select a single child (`ProfileSwitcher.tsx:64-66`, `ProfilePicker.tsx:59-64`). Only sign-out clears it (`useAuth.tsx:119`).
  - The picker clears a remembered child the list no longer holds only when the list still has someone: `else if (studentData && studentData.length > 0)` (`ProfilePicker.tsx:65-72`). When the last child leaves, the list is empty and the departed child stays remembered. The home's own comment counts on that clearing ("ProfilePicker clears a stale one itself", `FamilyDashboard.tsx:608`); it does not happen in exactly this case.
  - Homework draws the remembered child whenever there is one: `studentId && isHydrated ? <ChildHomework studentId={studentId} .../>` (`StudentAssignments.tsx:60-68`); the new `FamilyNoChildShown` is only the `else`. Its family title names the child from the shell's list of children studying now (`familyAudience.ts:34-38`), which no longer holds him, so the page reads "Homework" with no name (`HomeworkView.tsx:322-325`, `studentPages.ts:95` `hw.titleFamilyNoName`). The header names nobody either (`ProfileSwitcher.tsx:109`, empty list).
  - The Schedule does the same: `if (!studentId)` is the only way to `FamilyNoChildShown` (`StudentDashboard.tsx:418`); otherwise it reads and draws that child's page (`:105-125`).
  - Reports and Tuition are not affected: they resolve the child against the live list (`resolveChild`, `childSelection.ts:105-150`).
- Why it matters to the parent: this is the family the round was for. The home says "Lê Gia Huy has left the school / A bill is still to pay"; one tap on Homework shows a homework list with no child's name on it (the family pages' rule since R5 Major 1 is that a child's records are drawn only under the child's full name), and one tap on Schedule shows Huy's page as if he still studied. Two of the four bar items contradict the other two, which is the R10 Major's harm in a different form. Every parent who used the app before the child left gets this path; the preview and the jsdom run both start with nothing remembered, so neither could see it.
- Fix:
  - `ProfilePicker.tsx` (the shell's, so the lead's): when the roster answer is COMPLETE and lists no child, clear a remembered `studentId` (`setStudentId(undefined)`), exactly as it already clears an id a non-empty list does not hold. Read `complete` as `ProfileSwitcher` does (`shellStudentsQuery` + `fetchQuery`), so a failed read never clears a good choice. Put the decision in a pure rule in `childSelection.ts` (e.g. `staleChoice({ complete, ids, selected }) -> "keep" | "clear"`) with cases in `family-child-switch.test.mjs`: empty complete list clears, empty incomplete keeps, listed keeps, unlisted clears.
  - Belt and braces in the two pages (family login only): treat a `studentId` the live roster does not list as no child shown, so `FamilyNoChildShown` decides (`StudentAssignments.tsx`, `StudentDashboard.tsx`; `useFamilyRoster` is already imported by `FamilyNoChildShown`). Correct the home's comment at `FamilyDashboard.tsx:608`.
  - Preview: a `&stored=<id>` flag on `c7fam-homework` / `c7fam-schedule` that writes the remembered child before the page loads, and the two frames in the shot list.

**[Minor] 1. A departed child's class reports have no way back; the state says the page is only for children studying now and offers only the bills**
- Evidence: `reports-owing-390` y 358-422 "This page shows class reports only for children studying at the school now." and one action, "See Lê Gia Huy's bill" (y 557-617). In code the reports page resolves the child against the list of children studying now only (`resolveChild` without `left`, `StudentLessonReports.tsx:77`), so `/student/lesson-reports?student=<leftId>` falls to the same state. Tuition, by contrast, opens a departed child's bills from the same read of children who have left (`Tuition.tsx:262`, `left` passed to `resolveChild`).
- Why it matters: approved reports a parent could read the day before the office's Deactivate click (which AGENTS.md says often comes weeks after the last lesson) disappear from the family's view, and the page offers no way to them. R10 named "wanting the last reports" as one of the needs of this family; C7 made the page honest about it but not useful for it.
- Fix (an owner decision first: may a family keep reading a departed child's approved reports?). If yes: pass the left read into the reports page's `resolveChild` as Tuition does, list the departed children in the has-left state as links ("Lê Gia Huy's class reports") beside the bills link, and show his reports read-only under his full name with the existing `ChildLeftNote` ("has left the school"). If no: say where they are instead ("Ask the school office for Huy's reports", `draft: true`). Either way a case in `family-child-switch.test.mjs`. Check RLS returns `lesson_reports` for an inactive child before building the first.

**[Minor] 2. The roster failure is said twice on one screen in two wordings, and the page's sentence reads oddly**
- Evidence: `homework-roster-fail-390`: the header says "Children could not be loaded · Try again" (y 61-122); the page under it says "The list of your children could not be loaded" (y 367-394) and "Nothing about a child is shown until it is. Use Try again at the top of the page." (y 458-482). In code the page and the header decide "failed" differently: the page from `rosterView` (any `complete: false`, `childSelection.ts:179`), the header only when that answer also has no rows (`ProfileSwitcher.tsx:60`), so with a partial answer of two or more rows the page points at a Try again the header does not draw.
- Why it matters: one failure, two sentences and two names for it; "until it is" is hard to parse in English (the Vietnamese is clear).
- Fix: one wording, the header's ("Children could not be loaded · Chưa tải được danh sách các con") as the page's title; body "Use Try again at the top of the page to load them. · ..."; or, simpler and robust, give the page its own Try again (`family.retry`) and drop the pointer, so it never depends on the header's own condition. `FamilyNoChildShown.tsx:67-76`, `family.ts` `noChild.*`.

**[Minor] 3. On the pages about one child, what to do comes third**
- Evidence: `reports-owing-390` and `homework-owing-390`: title (y 296), then "This page shows class reports only for children studying at the school now." with its Vietnamese (y 358-422, four lines), then "A bill is still to pay." (y 450), then where (y 500), then the button (y 557). Ten lines of text before the action at 390. `AllLeftStates.tsx:143-160` puts `OnlyStudying` first.
- Why it matters: the parent's question on any family page is "what should I do"; here the answer (a bill to pay, the button) sits under a paragraph about the page's rule.
- Fix: order the body money line -> where -> the page's rule, and draw the rule as the last, quieter line (caption, `text-hec-ink-soft`), or fold it into one short line under the title ("Class reports are for children studying now."). `AllLeftStates.tsx` `AllLeftWithBills` / `AllLeftNoBills`.

**[Minor] 4. Smaller points**
- A layout jump on Reports (from code, `&left=pending` not shot): while the left read is out, the page draws the teacher-checked description and the skeleton; when it answers, `quietState` removes the description (`StudentLessonReports.tsx:201`, `:220`) and the state moves up by its height. Keep the description's line (or a same-height spacer) for the pending state too, or hide it from the first render whenever `family.live && family.kids.length === 0`.
- `StateFrame` restates `EmptyState`'s recipe in a second component (`AllLeftStates.tsx:55-66`), now used by four pages: a duplicate of an Aurelia primitive (brief, section 10). The builder wrote the fold-back for the lead (`C7-FAM.md` section 5: an `icon` prop and `text-pretty` on `EmptyState`'s body); do it and delete `StateFrame`. The no-lessons month on Tuition would then also lose the inbox (`Tuition.tsx:608`).
- At 1280 the page rule wraps "... studying at the / school now." while its Vietnamese runs one line wider than the English above it (`reports-owing-1280` y 503-545). With the order fix above this line becomes a caption and the rag goes.
- Preview: add to the shot list the several-children frames (`c7fam-reports`, `c7fam-homework`, `c6fam-home&current=none`, `c6fam-tuition&current=none`), `&left=pending` on Reports and the home, "choose at the top" (a family with two current children and none chosen on `/student/assignments`), `c6fam-tuition&current=none&left=owing` (the Part paid badge), one dark frame of the has-left state and of the portrait, and Major 1's `&stored=` frames.

**[Minor] 5. The lead's toast lift still ends inside the family bar on a phone**
- Evidence: `ui/sonner.tsx:22-23` `mobileOffset={{ bottom: 72 }}`; sonner 1.7.4 places a phone toast at exactly that offset with no safe-area term (its `max-width: 600px` rule: `bottom: var(--mobile-offset-bottom)`). The family bar is 82 px (`bar-390` y 763-845) plus `env(safe-area-inset-bottom)` (`FamilyNav.tsx:232`), about 116 px on a home-indicator iPhone in the installed app the header keeps offering. Family-reachable sonner toasts exist (`HomeworkSubmission.tsx`, `VideoHomeworkSubmission.tsx`, `ShareVideoButton.tsx`, `ProfileShareCard.tsx`).
- Why it matters: a toast covers the bar's top edge in a browser and its icons in the installed app for its few seconds. Better than before (16 px covered the whole bar), not clear of it.
- Fix: `mobileOffset={{ bottom: "calc(92px + env(safe-area-inset-bottom))" }}` on the student and family shells (or measure the bar into a `--hec-bottom-bar` variable as `--hec-sticky-top` is measured, and use it). Lead's file.

## 5. What would raise each score to its bar

- **Tuition (90, now 92.0, PASS):** keep it. Further: the date column and the Part paid badge seen, `EmptyState` with an icon prop for the no-lessons month (Visual 5), a gutter for the assistant below `sm` (Responsive 5), per-child bilingual tab titles (Accessibility 5).
- **Reports (90, now 89.4):** new Minor 1 decided and done (Functional 5: 92.4). Then Minor 3 (Hierarchy toward 5) and the assistant (Responsive 5).
- **Navigation (90, now 82.0):** new Major 1 (Functional back to 4: 85.0; to 5 with a preview frame of the remembered-child path: 88.0), a 44 px Install and Minor 5 (Responsive 5, Accessibility toward 5: 89.6), the header on two lines at 1280 (Visual 5: 93.6).
- **Home (95, now 84.0):** Major 1 (Functional 5), a next-lesson line (Hierarchy 5), the `weekSentence` test, the header and a dark frame (Visual 5), the Homework row carrying the child (Navigation 5), the reports chunk on demand (Performance 5). All of these are needed for 95.
- **Portrait (95, now 89.0):** unchanged list: the `Section` eyebrow slot and the month list in Vietnamese (Consistency 5), a next-lesson line (Hierarchy 5), the Homework row with the child (Navigation 5), the reports chunk on demand (Performance 5), and a dark-mode shot.

## 6. What is genuinely good and must not be lost

- One hook and one switch for "nobody studies now" (`useEmptyRoster`, `NobodyStudying`), with a source test that every page drawing "No children are linked" goes through the rule: the right way to stop a fourth and fifth page from regressing. Extend it to the remembered-child path rather than adding a page-local check.
- The money line says what the page knows and no more: "A bill is still to pay" / "Nothing is left to pay on the newest bill", from the trigger-kept carry, never an amount, and silent when the carry is unreadable (`leftMoneyView` "unknown"). The paid-up family gets a quieter link. Seen.
- The family statement's badge now says the same thing in both languages without touching which state is chosen (`getPaymentStatus` unchanged; the admin lists keep their words).
- Homework and the Schedule speak to the parent, in both languages, under the page's own name, and a failed list is said as a failure, never as "nothing chosen" (seen).
- The builder declined a review suggestion with a correct reason (`family.expected` is 0 on every cold load) instead of applying it blindly.

## 7. Could not judge

- Everything in "What the R11 screenshots can and cannot show" under "Not seen", including any dark frame this round.
- Major 1 is from code; what a departed child's Homework list and Schedule page contain depends on data the preview does not hold (whether `get_student_homeworks` still returns his class's homework after his enrolments end).
- Whether RLS lets a family read an inactive child's lesson reports (decides the cost of Minor 1's first fix).
- How many live family logins reach their children only through `students.linked_user_id` with no `families` row: for those the read of children who have left returns nobody (`useLeftChildren`), so every page still says "No children are linked" when all have left (R10's open question, unchanged).
- "Has left" rests on `students.is_active = false`, now on four pages; AGENTS.md says `is_active` decides nothing for a month's list. For "who studies now" it is the shell's long-standing rule and C7 did not change it.
- The lead's `--hec-sticky-top` and the one list of public pages: no family page has a sticky table head, and `/watch/:token` and `/feedback` stay public (`publicPaths.ts:8`, matching `App.tsx:185-186`); nothing to judge on the family screens.
- Vietnamese quality of the new drafts (all `draft: true`).
- Motion: from code only.
