# R13-FAMILY: independent review of the family portal after C9 FAM

Reviewer: independent, read-only; built none of this and wrote none of the earlier reviews. Code read at HEAD `49a3cd82` (main); the candidate is `d8889138` (checkpoint 12, deployed at `2aff4651.happy-class-mate.pages.dev`, not opened: the review is from the repo and the preview frames). Round read from `git log --first-parent ac9a0740..d8889138`: the family merge `3901781f` (`aurelia/c9-fam`: `childSelection.ts` `childPageView` / `rosterChildName`, `useRememberedChildShown.ts` (`view`), `FamilyNoChildShown.tsx`, `AllLeftStates.tsx` (StateFrame removed), `familyAudience.ts`, `copy/family.ts`, the four More pages `StudentJournal` / `StudentVideos` / `StudentClassGallery` / `StudentResources`, `Tuition.tsx` (icon), preview `c7fam.ts` / `main.tsx`, `family-child-switch.test.mjs`), and the lead's commits in the family's area: `3424d728` + `8b03927f` (`drawsOwnRosterFailure` / `ROSTER_FAILURE_PATHS`, six routes, read by `ProfileSwitcher.tsx`), `b1667563` (`PWAInstallButton.tsx` 26 px content floor, `Layout.tsx` two-line family header and bilingual tab title), `0a9d5ada` + `a374c20b` (`index.css` Motion Off for spinners, semantic durations and every transition; `EmptyState` disc `dark:bg-hec-raised`; the button's press), `f65b7386` (toasts on the `tab` token). Also read because the new paths run through them: `ProfilePicker.tsx`, `useFamilyRoster.ts`, `useShellQueries.ts`, `rosterView`, `StudentAssignments.tsx`, `StudentDashboard.tsx` (no-child branch), `homework/HomeworkView.tsx`, `useCopy.ts`, `useAgeBand.ts`, `navSections.ts` (FAMILY_NAV), `familyTitle.ts`, `aurelia/EmptyState.tsx`, `tuition/TuitionCopy.tsx`, `portrait/ChildPortrait.tsx`, `copy/{student,studentWalls,studentReading,studentPages,navigation}.ts`, `MOTION_SYSTEM.md`. `status/C9-FAM.md` was checked claim by claim (section 3). Nothing was run except a pixel reader of my own over the PNGs (scratchpad, read-only) to measure heights and colours.

**Motion judged from code, not seen.**

## What the R13 screenshots can and cannot show

Every image named below was opened. Made-up data, reduced motion forced, from the top of the page; 390 = phone frame x 65-455 in a 520 px image. Taken (`r13/family`): the portrait in dark; the "Who is this for?" picker (two children, at 390 and 1280; two children with the departed child remembered; one child with him remembered); the four More pages with the departed child remembered (all four at 390, Journal also at 1280 and in dark), two children (Journal, Resources), the list failing (all four); Homework with the list failing, with it failing mid-visit, with the departed child remembered (light and dark); Class reports at 1280; Tuition's no-lessons month at 390 and 1280.

- New and useful: the portrait in dark at last (`family-portrait-theme-dark-390`); the shell's picker, mounted in the preview as `App.tsx` mounts it (`&picker=1`); the four More pages under the rule; R12 Minor 1 gone on all six routes; the dark disc; the 44 px Install (measured y 8-51 at 390, y 12-55 at 1280; R12 y 11-48); the two-line header (bottom border at y 68 at 1280; R12 y 87).
- The has-left state after the fold-back into `EmptyState` has the same rows as R12's (same y positions, read off both frames): `c7fam-homework-left-owing-remember-kid-left-theme-dark-390` against R12 `homework-remember-dark-390` (icon y 220-268, title y 296, money line y 358, where y 410, caption y 459-519, button y 551-611), except the disc, which now shows.
- Does not show its state: `c7fam-homework-current-one-roster-failnow-390`. It draws "Khôi's homework / Bài tập của Khôi" over "Spelling list 12", and nothing anywhere says the list failed: no header line, no note. The fixture sets the shell's query data to a failed answer without remounting the header (`c7fam.ts` `scheduleRosterFailsMidVisit`), and `ProfileSwitcher` keeps the answer it read on mount (its effect runs on `[user, attempt]` only, `ProfileSwitcher.tsx:44-83`; its cache subscription follows only complete answers, `:87-97`). So the frame is indistinguishable from a list that never failed; the fix is proven by the code and the suite (section 3), not by this frame. C9-FAM says the frame shows the title "beside the header's 'Children could not be loaded'": it does not.
- Proves less than it seems: `c7fam-homework-current-two-remember-kid-left-picker-1-390` is byte-for-byte the same file as `c7fam-homework-current-two-picker-1-390` (same checksum). The fixture plants no homework for him when a child studying now may be drawn (`c7fam.ts`, comment above `allLeft`'s return), so the page behind the dialog would look the same either way. What the frame does prove is the shell's half: the picker draws only when no child is chosen (`ProfilePicker.tsx:111`, `students.length < 2 || studentId`), so the dialog being there means the remembered departed child was cleared.
- Not seen: Videos and Class gallery with two children; the default (three children who have left) on any More page; `&remember=kid-left&roster=fail`; every `pending` state; the list failing in dark; any More page with a child shown; Tuition's "a bill that charges nothing" (`Receipt`; no fixture, said by the builder); the home at 1280; the reports list; the More sheet itself; any toast.
- Capture artefacts, not page faults: "Khôi's homework" and "No homework yet" in `c7fam-homework-current-one-remember-kid-left-picker-1-390`, and "Journal" in `c7fam-journal-current-two-390`, are drawn in a Georgia-like serif (wider "w", "k"), every other title in Newsreader; the same late swap R12 saw on the Schedule.

## 1. Verdict

| Interface | R11 | R12 | R13 | Bar | Result |
|---|---|---|---|---|---|
| Family home (`FamilyDashboard.tsx`) | 84.0 | 84.0 | **88.0** | 95 | NEEDS REFINEMENT (floor met) |
| The child's learning portrait (`ChildPortrait.tsx`, `AttendanceStrip.tsx`, PeriodPicker) | 89.0 | 89.0 | **89.0** | 95 | NEEDS REFINEMENT (floor met) |
| Family tuition statement (`Tuition.tsx` `ChildTuition` and its parts) | 92.0 | 92.0 | **92.0** | 90 | **PASS** (floor met) |
| Class reports and the sibling switch (`StudentLessonReports.tsx`) | 89.4 | 92.4 | **92.4** | 90 | **PASS** (floor met) |
| Family navigation (bar and row, switcher, picker, header, Install; the bar's destinations) | 82.0 | 85.0 | **93.0** | 90 | **PASS** (floor met) |

C9 fixed every R12 finding that was in the round, and most are seen. A failed list of children is said once, with one Try again, on all six routes that draw their own (`homework-roster-fail` R12 vs R13; the four More pages). The More sheet's four pages are under the remembered-child rule: a family whose children have all left reads "Lê Gia Huy has left the school / A bill is still to pay" with the way to the bill on Journal, Videos, Class gallery and Resources, as on the bar's pages, and "Choose a child at the top of the page" only when there is one to choose. The family's copy of `EmptyState` is gone and nothing moved. The lead's carried items landed: a 44 px Install, a two-line header at 1280, the tab titled in both languages, Motion Off stilling spinners and transitions, the disc visible in dark. That takes the navigation over its bar (85.0 -> 93.0) and the home up four points (Visual 5).

No Blocker and no Major. Four Minors and smaller points, most of them visible only now that the frames reach further: with a child shown, the family's Homework and the More pages still speak to the child (English only for a child of 9 and over, "your teacher", "My videos"), seen on Homework; the picker's first child looks already chosen and its way out reads as a caption (seen); the portrait's class note loses its box in dark (code, and the 12 px the frame shows); Tuition's no-lessons title breaks the month from its year at 390 and sets its Vietnamese in the serif (seen).

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`; with nobody studying now: `useEmptyRoster.ts`, `AllLeftStates.tsx` `NobodyStudying`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Was 4. Both of R12's reasons are gone: the family header is two lines at 1280 (`Layout.tsx:320-325`; seen on five family pages at 1280, header border y 68 vs R12's y 87; the home itself not re-shot at 1280), and the home is seen in dark (`family-portrait-theme-dark-390`: greeting y 88, child tabs y 130-171 with the brass line, card y 197-519). The all-left home's state is the same `AllLeftWithBills` as Homework's, seen in dark with its disc (`c7fam-homework-left-owing-remember-kid-left-theme-dark-390` y 220-268). |
| Information hierarchy and usability | 15 | 4 | 12 | Carried: the home with a child studying gives no next lesson. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged; the states carry no motion; Off now also zeroes every transition (`index.css:2218-2223`). R12 named no path to 5 here and I found none in this round's code. |
| Functional completeness | 15 | 4 | 12 | R12 Minor 2 (the More sheet's pages) fixed and seen. Not 5: still no `weekSentence` test (`scripts/` has none; the module is `family/weekSentence.ts`). |
| Navigation and discoverability | 10 | 4 | 8 | Carried: the Homework row opens without the child. |
| Responsive behaviour | 8 | 5 | 8 | Bar 82 px (y 763-845); Install 44 x 104 (x 239-342, y 8-51). |
| Accessibility | 7 | 5 | 7 | Unchanged; the tab now says the page in both languages (`Layout.tsx:229-233`). |
| Performance (from code) | 5 | 4 | 4 | Carried: the reports chunk on every home visit. |
| Design consistency | 5 | 5 | 5 | The has-left state is now the shared `EmptyState` on seven pages, one component. |
| **Total** | | | **88.0** | Bar 95: not met. Floor met. |

### (2) The child's learning portrait

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen in dark for the first time and it holds: brass top line, avatar disc (sunken (7,12,23) on the card's raised (24,35,58), a visible hole with its ring), the name, level line, rule, the week sentence (y 197-519). Not 5: the class note's quote box is `bg-hec-sunken` with no dark tone (`ChildPortrait.tsx:427`), (6,11,22) on paper (10,17,30) in the 12 px the frame shows (y 750-762): its box vanishes in dark, the same fault the lead just fixed in `EmptyState` (new Minor 3). |
| Information hierarchy and usability | 15 | 4 | 12 | No next lesson (carried). |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged (`Welcome` once a day). |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | Card x 81-439 at 390, in dark too. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 4 | 4 | Reports chunk on every home visit (carried). |
| Design consistency | 5 | 4 | 4 | Month list in English, eyebrow outside `Section` (carried). |
| **Total** | | | **89.0** | Bar 95: not met. |

### (3) Family tuition statement (`Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`, `tuition/*`, `AllLeftStates.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R12's reason fixed and seen: the no-lessons month draws a crossed-out calendar (`Tuition.tsx:612`, `c4fam-tuition-bill-none-390` x 236-284 y 473-521; 1280 x 616-664 y 680-728). Not 5: at 390 the title breaks "No lessons in December / 2026, so there is no bill" and the Vietnamese "trong tháng / 12/2026" (y 538-628), and that Vietnamese line is set in the serif, unlike every other family state (new Minor 4); the date column still not seen. |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged: eyebrow, the child's name, the left child's bill link, then what is true of the month. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged; no figure animates. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | More active on the bar at 390 (y 763-845); Tuition active in the row at 1280. |
| Responsive behaviour | 8 | 4 | 6.4 | Carried: the assistant (x 392-440 y 698-746) sits on the "Children who have left" rule (y 726) in `c4fam-tuition-bill-none-390`; R12 saw it on the payment sentence. |
| Accessibility | 7 | 4 | 5.6 | The tab now says "Tuition · Học phí · Happy English Club" (`Layout.tsx:231`), but still the same for every child: two children's statements in two tabs cannot be told apart. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged; the serif Vietnamese is counted under Visual. |
| **Total** | | | **92.0** | Bar 90: **met**. Floor met. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | `c7fam-reports-left-owing-1280`: the state unchanged by the fold-back (title y 420, money line y 484, caption one line per language y 584 / 603, button y 637-697); the header now two lines (y 12-55). |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | Not 5: a departed child's approved reports still have no way back (R11 Minor 1, the owner's decision, still pending per C9-FAM section 5). |
| Navigation and discoverability | 10 | 4 | 8 | Quiz -> Homework names the child only through the header (carried). |
| Responsive behaviour | 8 | 4 | 6.4 | The list (assistant over the first report) not re-shot (carried). |
| Accessibility | 7 | 5 | 7 | h1 -> h2 state; the tab in both languages. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | The same state, same order, now on seven family pages. |
| **Total** | | | **92.4** | Bar 90: **met**. |

### (5) Family navigation (`FamilyNav.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `Layout.tsx` family branch, `familyTitle.ts`, `PWAInstallButton.tsx`, `ui/sonner.tsx`; the bar's and the More sheet's destinations as reached from it)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Was 4. The header is two lines at 1280 ("Journal / Nhật ký", border y 68; R12 three lines to y 87); the bar one line per label in every 390 frame; the picker seen at last: serif title with sans Vietnamese, two 72 px cards with initial and age, at 390 (x 81-439 y 213-631) and 1280 (x 416-863 y 241-659). |
| Information hierarchy and usability | 15 | 4 | 12 | Was 5. Not 5, now that the frames reach the pages with a child: a family's Homework puts the parent's title over a page that speaks to the child in English only ("Your teachers have not set any homework yet.", "One thing is open. The next is due Sun 27 Dec.", tabs "To do / Done / Calendar"; new Minor 1, seen twice); the picker opens with the first child ringed in brass as if chosen (new Minor 2, seen at 390 and 1280). |
| Animation and interaction (from code) | 15 | 5 | 15 | Was 4. R12's reason fixed: the app's Off stills every `animate-spin` (`index.css:2212-2214`) and zeroes every transition and keyframe (`:2218-2223`), so the header's and `ErrorState`'s retry icons stand still. Toasts arrive on `tab` (200 ms, `:2228-2230`), still zeroed by Off and reduced motion (the `!important` blocks win). The picker enters on the older `dur-3` (420 ms, `tailwind.config.ts:365`), which MOTION_SYSTEM s.3 allows for components that already used it. |
| Functional completeness | 15 | 5 | 15 | Was 4. All three of R12's reasons fixed: one failure, one button, on six routes (seen); the four More pages under the rule (seen); a mid-visit failure keeps the child's name (code and suite; the frame cannot show the failure). Every family destination now either names its child or says why it does not. |
| Navigation and discoverability | 10 | 4 | 8 | Was 5. Not 5: the picker's only way out, "Back to the family home", is quiet grey text with no underline, arrow or border on a phone (`ProfilePicker.tsx:209-215`; 390 y 565-605), and the dialog refuses a tap outside (`onInteractOutside` prevented, `:152`). New Minor 2. |
| Responsive behaviour | 8 | 5 | 8 | Was 4. Install 44 px seen (390 y 8-51, 1280 y 12-55; R12 y 11-48); toasts at the top under the measured header (code). |
| Accessibility | 7 | 5 | 7 | Was 4. Install 44 px; the tab says the page in both languages (`Layout.tsx:229-233`; tabs are not in the frames). |
| Performance (from code) | 5 | 4 | 4 | Carried: on a cold load Homework, the Schedule and now the four More pages wait for the role and the roster before reading the child. One observer fewer (`familyAudience` joins the shell's key), but each `useFamilyRoster` instance (header, page, title, `FamilyNoChildShown`: up to four on Homework) rewrites the confirmed roster on every live answer (`useFamilyRoster.ts:53-60`); harmless, not free. |
| Design consistency | 5 | 4 | 4 | Carried: four child-control designs. New: one route, two names: Videos is "Videos" in the menu, the header and its no-child states, "My videos" once a child is shown (Minor 1). |
| **Total** | | | **93.0** | Bar 90: **met**. Floor met. |

## 3. R12 findings: status, and the status file checked

| R12 finding | State | Evidence |
|---|---|---|
| **Minor 1** A failed list said twice, two Try agains | **Fixed and seen** (six routes) | `drawsOwnRosterFailure` (`childSelection.ts:551-555`) over `ROSTER_FAILURE_PATHS` (`:542-549`: Homework, `/student/dashboard`, Journal, Videos, Class gallery, Resources), read by the header with the page's own child (`ProfileSwitcher.tsx:42`, `:103-110`). With a child shown the header keeps its line (the only way to learn why the switcher is short). Seen: `c7fam-homework-roster-fail-390` has one panel (y 172-441) and no header line, where R12's frame had both (y 60-123 and y 244-512); the same on `c7fam-journal`, `-videos`, `-gallery`, `-resources-roster-fail-390`. Suite: every listed route is held to a page that draws `<FamilyNoChildShown` (test `:298-314`). |
| **Minor 2** The More sheet's four pages outside the rule | **Fixed and seen** | All four take their child from `useRememberedChildShown()` and draw by `view` (`childPageView`, `childSelection.ts:252-261`): child / wait (skeleton) / family (`FamilyNoChildShown` with four new page kinds) / own (their old words). Resources' `linked_user_id` lookup now never runs for a family and waits for the role (`StudentResources.tsx:42-56`). Hooks stay above every early return (Resources `:33-93`, Videos `:26-47`). Seen: the has-left state on all four (`*-left-owing-remember-kid-left-390`), Journal at 1280 and in dark, "Choose a child at the top" on Journal and Resources (`*-current-two-390`), the failure on all four. Not seen: Videos and Gallery with two, the default three-left, the `linked_user_id` path (code only). |
| **Minor 3** A mid-visit failure loses the child's name | **Fixed in code; the frame does not show the state** | `useChildAudience` names the child through `useFamilyRoster` (`familyAudience.ts:33-35`), whose `kids` fall back to this login's last complete answer when the read failed (`rosterView`, `childSelection.ts:179-181`), via `rosterChildName` (`:269-275`). Suite: for every view, a shown child has a name. `c7fam-homework-current-one-roster-failnow-390` says "Khôi's homework" but shows no sign that anything failed (see the top). |
| **Minor 4** `StateFrame` duplicates `EmptyState` | **Fixed, seen** | `StateFrame` is gone from `src` (grep); the states are `<EmptyState as="h2" icon={DoorOpen \| User}>` (`AllLeftStates.tsx:107`, `:146`; `FamilyNoChildShown.tsx:107`); the child's own page passes `body={false}`. The has-left geometry is unchanged row for row (top of this file). Tuition's no-lessons month draws `CalendarX2` (seen); `Receipt` for a zero bill not seen. One small difference from the old frame: `EmptyState` always draws its body `div` (`EmptyState.tsx:79`), so `body={false}` leaves an empty flex child; nothing follows it in "choose at the top", so nothing moves. |
| **Minor 5** Off and spinners; the dark disc; the preview | **Fixed** (spinners in code; disc seen; preview) | `index.css:2212-2214` and `:2218-2223`; `ChildPageStates.tsx:108` and `ErrorState.tsx:74` keep `motion-safe:` for the device, the CSS covers the app's Off. Disc: `EmptyState.tsx:62` `dark:bg-hec-raised`, measured (24,35,58) on (10,17,30) in `c7fam-journal-left-owing-remember-kid-left-theme-dark-390`; R12's frame had (7,12,23). Preview: `&picker=1` mounts `ProfilePicker` (`preview/visual-ux/main.tsx:94-97`), and the portrait in dark was taken. |
| Carried: header three lines at 1280 | **Fixed and seen** | `Layout.tsx:325`; header border y 68 at 1280 (R12 y 87). The logo keeps the school's name as its `alt`. |
| Carried: Install 36 px | **Fixed and seen** | `PWAInstallButton.tsx:96`, measured 44 px. The 26 px figure relies on Chrome drawing `<install>` content-box with 8 px padding and a 1 px border (comment `:91-92`); see smaller points. |
| Carried: English tab titles | **Fixed in code** (tabs not in frames); per child **not fixed** | `Layout.tsx:229-233`. Tuition and Class reports still title every child's page alike. |
| Carried: assistant over content | **Open, seen** | `c4fam-tuition-bill-none-390` x 392-440 y 698-746 over the rule at y 726. |
| R11 Minor 1 (a departed child's reports) | **Owner's decision, pending** | C9-FAM section 5. |
| Carried: next lesson, `weekSentence` test, Homework row without the child, four child-control designs, cold-load name jump, reports chunk | Open | no `weekSentence` in `scripts/`. |

The status file checks out against the code, with these corrections:
1. Section 3, `&roster=failnow`: "the title still says 'Khôi's homework' ... beside the header's 'Children could not be loaded'". The frame has no header line: the header keeps the answer it read on mount and follows only complete answers (`ProfileSwitcher.tsx:44-97`); the fixture does not remount it. True in the app only after the next page (each page renders its own `Layout`, so the header remounts). The fix itself is right.
2. Section 3, two children with Huy remembered: "the shell clears him and asks (never his homework)". The dialog proves he was cleared; the frame cannot prove "never his homework", because the fixture gives his class no homework in this case.
3. Section 1, Minor 4: "one for one (same container, heading, body and action classes)". True for what is drawn; the shared component always draws the body `div`, the copy did not (no visible effect).
4. The jsdom runs (28 cases) were in the builder's scratchpad and could not be checked; the suite counts (61, then 63 with the lead's) were not run here (rules of the round). The test file has 63 top-level `check(` cases, which agrees with the lead's count.

## 4. New findings (most severe first)

No Blocker. No Major.

**[Minor] 1. With a child shown, the family's Homework and the More sheet's pages still speak to the child: English only for a child of 9 and over, "your teacher", "My videos"**
- Evidence, seen: `c7fam-homework-current-one-roster-failnow-390`: the title is the parent's, in both languages ("Khôi's homework / Bài tập của Khôi", y 76-128), and everything under it is English only and in the child's voice: "One thing is open. The next is due Sun 27 Dec." (y 152-170), the tabs "To do 1 / Done 0 / Calendar" (y 220-240), "Coming up 1", the "To do" badge, "Due Sun 27 Dec"; only the streak card's body has Vietnamese (y 620-650), under an English-only title. `c7fam-homework-current-one-remember-kid-left-picker-1-390`: "Your teachers have not set any homework yet." (y 152-170) then "No homework yet / When your teacher sets homework, it appears here." (y 320-370), English only, the same fact twice.
- Code: the title takes the family audience (`HomeworkView.tsx:323-336`, `always`), the rest uses `useCopy`'s `beneath`, which is the CHILD's band (`useAgeBand.ts:171`: Vietnamese beneath only for early and young, or a per-device switch that lives in the child's profile dialog, `StudentDashboard.tsx:761`). Khôi (10) is junior, so his parent gets English. The words are the child's: `hwl.sub.none` "Your teachers ...", `hwl.empty.body` "When your teacher ..." (`copy/student.ts:249`, `:257`). The More pages, code only (no frame has one with a child shown): "My journals / Your own notes, and the journals you write with your teacher and class" (`StudentJournal.tsx` component `:62-64`, `copy/student.ts:378-379`), "My videos / How your speaking is growing" (`StudentVideos.tsx:62`, `studentWalls.ts:41-44`), "My resources" (`StudentResources.tsx:122`, `studentReading.ts:13`), while the menu, the header and their no-child states say "Journal", "Videos", "Resources" (`navigation.ts:22-25`): the page's name changes when the parent picks a child.
- Why it matters to the parent: "what should I do" is the sentence under the title, and for the parent of any child of 9 or over it is in English only; the family portal is bilingual everywhere else, and DESIGN_CONTRACT rule 7 asks for Vietnamese beneath where the page already does it (this page does, in its title and the streak card). It is the rest of R2-STUDENT-PAGES m15 ("at least the page titles"), which C-rounds took only as far as the titles of Homework and the Schedule.
- Fix: (a) language: in `useCopy` (and `Bi`) treat a family login as "beneath" (`beneath: viBeneath || role === "family"`), so every `Bi` on a family's page shows the Vietnamese, whatever the child's age; (b) voice: a family variant for the sentences that address the reader on these pages (`hwl.sub.none` -> "Khôi's teachers have not set any homework yet." / "Thầy cô chưa giao bài tập nào cho Khôi.", `hwl.empty.body` without "your"), and family titles through `useChildAudience` on the four More pages, as Homework has ("{name}'s journal / Nhật ký của {name}", "{name}'s videos", "{name}'s resources"; the gallery is the class's, "Class gallery" is right). Drop the description when the list is empty (it says the empty state's sentence first). Student-portal files: coordinate with the STU owner. Add the Homework and Journal frames with `&current=one` to the shot list.

**[Minor] 2. The picker opens with the first child ringed as if chosen, and its only way out reads as a caption**
- Evidence: `c7fam-homework-current-two-picker-1-390` and `-1280`: the first card ("Lê Bảo Châu", 390 y 396-468) carries a double brass ring, the second does not (y 476-546); nothing is chosen. Code: Radix focuses the first focusable element on open by design (`ProfilePicker.tsx:140-142` comment), and the card's ring is its `focus-visible` outline (`:173`). Chrome matches `:focus-visible` for script focus when there has been no pointer input, which is how a family arrives from a Zalo link or the home-screen icon. The way out: "Back to the family home / Về trang chủ của gia đình" (390 y 565-605) is `text-hec-ink-soft`, no border, no icon, underline on hover only (`:209-215`), so on a phone it reads like the description above it; tapping the dim page does nothing (`onInteractOutside` prevented, `:152`).
- Why it matters: a parent sees "Châu" marked and may think the app already chose; one who wants neither child (the R3 "never trapped" case) has to recognise grey text as the exit.
- Fix: `onOpenAutoFocus={(e) => { e.preventDefault(); contentRef.current?.focus(); }}` with `tabIndex={-1}` on the content (or focus the title), so no card is ringed until the parent moves; keyboard users Tab into the list as before. Draw the way out as the kit's link with its arrow (the `TextLink` that commit `bffc5361` made the app's one arrow form, here pointing back, or a ghost `Button` with a Home icon). `ProfilePicker.tsx` (shell, the lead's).

**[Minor] 3. The portrait's class note loses its box in dark**
- Evidence: `ChildPortrait.tsx:427`: `rounded-r-hec-md border-l-2 border-hec-brass bg-hec-sunken` with no dark tone. In `family-portrait-theme-dark-390` only its top 12 px are in frame (y 750-762, behind the bar's edge): (6,11,22) against the paper (10,17,30), a contrast ratio of about 1.05. Only the brass left bar marks it.
- Why it matters: the home's "From the classroom" quote is the one piece of the lesson a parent reads; in dark it floats as loose text beside a bar, while in light it is a card. It is the same fault as the `EmptyState` disc that the lead fixed this round (`dark:bg-hec-raised`).
- Fix: `dark:bg-hec-raised` on that box (as `EmptyState.tsx:62`), or a token: `--hec-sunken` in dark one step lighter than paper. Take a dark frame scrolled to the note (`family-portrait&theme=dark&at=...`) to see the whole card.

**[Minor] 4. Tuition's no-lessons month: the month broken from its year at 390, and its Vietnamese in the serif**
- Evidence: `c4fam-tuition-bill-none-390`: "No lessons in December / 2026, so there is no bill" (y 538-586) and "Không có buổi học nào trong tháng / 12/2026, nên không có hóa đơn" (y 591-628): `text-balance` on the heading (`EmptyState.tsx:73`) splits the date in both languages. At 1280 it is one line. The Vietnamese line sits inside the `font-display` h2 and `TuitionBi`'s block span sets no family (`TuitionCopy.tsx:42`), so it is Newsreader; every other family state sets the Vietnamese under a serif title in the sans (`FamilyBi viClassName="font-sans ..."`: `AllLeftStates.tsx`, `FamilyNoChildShown.tsx:110`, Tuition's own "choose above" `Tuition.tsx:513`, the picker).
- Why it matters: a date read across a line break ("December" ... "2026,") is the one fact in that title; the two type treatments for the same pattern on one page look unfinished next to the has-left states.
- Fix: keep month and year together: a no-break space between month and year in `monthLabel` for this title, and one after "tháng" in the Vietnamese (or wrap `{month}` in `whitespace-nowrap`); give `TuitionBi` a `viClassName` and pass `font-sans text-hec-small` where its parent is a heading (the no-lessons title, `tuition.failed.title` at `:521`, the documents `Section` title at `:581`). Family files.

**[Minor] 5. Smaller points**
- Two ways to say one decision: the four More pages draw by `view` (`childPageView`), Homework and the Schedule still decide by `shown` with their own copy of the same conditions (`StudentAssignments.tsx:79-82`, `StudentDashboard.tsx:428-434`; the hook's comment admits it, `useRememberedChildShown.ts`). Move both onto `view` so one tested function decides for all six pages.
- Install's 26 px floor (`PWAInstallButton.tsx:96`) is a target only while Chrome keeps `<install>` content-box with 8 px padding and a 1 px border; the sidebar branch beside it says `minHeight: "44px"` (`:102`). Say 44 px with `box-sizing: border-box` if the element accepts it, or keep the 26 px with a test that measures the rendered height.
- MOTION_SYSTEM s.3/s.5 has no row for the toast's arrival (now `tab`, 200 ms, `index.css:2228-2230`); add one, as the round did for sign-in's fade.
- Vietnamese drafts: "bài làm của lớp" makes "Trang này chỉ hiển thị bài làm của lớp của các con ..." and "... bài làm của lớp của con bạn chọn" (`c7fam-gallery-left-owing-remember-kid-left-390` y 497-519), two "của" in a row; for the owner's reader ("bài làm chung của lớp"?).
- Preview: make `&roster=failnow` show its state (remount the header after the flip, or draw what the app draws on the next page), and plant the departed child's homework in `&current=two&remember=kid-left` too (his title would name nobody, so the list is the proof).

## 5. What would raise each score to its bar

- **Navigation (90, now 93.0, PASS):** keep it. Further: Minor 1 and the picker's ring, Minor 2 (Hierarchy 5: 96.0), the picker's way out, Minor 2 (Navigation 5: 98.0).
- **Tuition (90, now 92.0, PASS):** keep it. Further: Minor 4 and a frame of the date column (Visual 5), a gutter for the assistant below `sm` (Responsive 5), the child's name in the tab title (Accessibility 5).
- **Reports (90, now 92.4, PASS):** keep it. Further: R11 Minor 1 decided and done (Functional 5: 95.4).
- **Home (95, now 88.0):** a `weekSentence` test (Functional 5: 91.0), a next-lesson line (Hierarchy 5: 94.0), the Homework row carrying the child (Navigation 5: 96.0), the reports chunk on demand (Performance 5: 97.0). The first three reach 96.0; the fourth makes 97.0.
- **Portrait (95, now 89.0):** Minor 3 (Visual 5: 93.0), a next-lesson line (Hierarchy 5: 96.0), plus the `Section` eyebrow and the month list in Vietnamese (Consistency 5), the Homework row with the child, the reports chunk on demand.

## 6. What is genuinely good and must not be lost

- One failure, one button, on every route that draws its own; and the header still speaks when the page shows a child, the one case where it is the only way to learn why a child is missing. The rule lives in one pure function with a test that holds every listed route to a page that says the failure.
- The More pages read nothing of a child for a family with no child shown (no departed child's journal or videos fetched and hidden), and Resources' unguarded `linked_user_id` lookup is closed for families.
- The fold-back into `EmptyState` changed nothing a parent can see, which is what a fold-back should do; and the lead's dark disc then reached all seven pages at once.
- A child's name on a page comes from the same list that decides whether the page may draw the child.
- Motion Off now means off in CSS as well as in JS, without touching Calm.

## 7. Could not judge

- Everything under "Not seen" at the top: Videos and Gallery with two children; several children who have left; the failed list with a remembered child; every pending state; any More page with a child shown; the failure panel in dark; the home at 1280; the More sheet; toasts.
- Whether `:focus-visible` shows on the picker's first card on a real phone after a tap from the bar (I expect not) as it does on a cold open (I expect so): not provable without a device.
- Whether a parent signed in as a family can write in the child's journal from Journal (the write actions in the `StudentJournal` component, `:67-80`) and how that is recorded: out of this review's reach, worth the lead's look.
- The deployed candidate (`2aff4651.happy-class-mate.pages.dev`) was not opened; the judgement is of the repo at `49a3cd82` and the preview frames.
- Vietnamese quality of the new drafts beyond the double "của".
- Motion: from code only.
