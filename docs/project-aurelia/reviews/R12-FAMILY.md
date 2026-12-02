# R12-FAMILY: independent review of the family portal after C8 FAM

Reviewer: independent, read-only; built none of this and wrote none of the earlier reviews. Code read at HEAD `95c7d245` (main); the candidate is `20e68685` (checkpoint 11, deployed at `85532396.happy-class-mate.pages.dev`, not opened: the review is from the repo and the preview frames). Round read from `git log --first-parent 4677a6ca..20e68685`: the family merge `a612e578` (`aurelia/c8-fam`: `childSelection.ts` `rememberedChildShown`, `useRememberedChildShown.ts` (new), `StudentAssignments.tsx`, `StudentDashboard.tsx`, `FamilyNoChildShown.tsx`, `AllLeftStates.tsx`, `StudentLessonReports.tsx`, `FamilyDashboard.tsx` (comment), `copy/family.ts`, preview `main.tsx` `&remember=`, `screens/c7fam.ts` `&current=`, `family-child-switch.test.mjs`), and the lead's commits where they touch families: `58633df9` (`lib/rememberedChild.ts`, `ProfilePicker.tsx`, `useShellQueries.ts` `loadMyStudentsAnswer`, `ui/sonner.tsx`, `remembered-child.test.mjs`) and `ed4e8d57` (`ProfileSwitcher.tsx` follows the shared query, `aurelia/EmptyState.tsx` `icon`). Also read, unchanged this round, because the new paths run through them: `StudentProfileContext.tsx`, `useFamilyRoster.ts`, `rosterView`, `useEmptyRoster.ts`, `student/familyAudience.ts`, `ErrorState.tsx`, `App.tsx` (where the picker is mounted), `navSections.ts` (the family menu), the four More pages (`StudentJournal`, `StudentVideos`, `StudentClassGallery`, `StudentResources`), `Tuition.tsx` (no-lessons month), `Layout.tsx` (titles), the shot list `aurelia-cont-scratch/r12-shots.txt` and `c11-r12-shots.log`. `status/C8-FAM.md` was checked claim by claim (section 3 below). Nothing was run.

**Motion judged from code, not seen.**

## What the R12 screenshots can and cannot show

Every image below was opened. Made-up data, reduced motion forced, from the top of the page; 390 = phone frame x 65-455 in a 520 px image. Taken (`r12-shots.txt`): `c7fam-homework&left=owing&remember=kid-left` (light and dark), `c7fam-schedule&left=owing&remember=kid-left`, `c7fam-homework&current=two`, `c7fam-homework&roster=fail`, `c7fam-reports&left=owing` (390, 1280), `c6fam-tuition&current=none&left=owing`, `c6fam-home&current=none&left=owing`.

- New and useful: R11 Major 1 is now SEEN on both pages it named, with a departed child remembered on the device and a homework given to his class by the fixture, so a page that drew his list would show "Review quiz: last class" (`homework-remember-left-390`, `schedule-remember-left-390`, and in dark `homework-remember-dark-390`); the has-left order (money, where, the rule as a caption, the button) at 390 and 1280; the Tuition badge "Part paid"; the one-wording roster failure; "Choose a child at the top of the page".
- Not seen: one child studying beside a remembered departed child (`&current=one&remember=kid-left`, "Khôi's homework"), two studying beside him (`&current=two&remember=kid-left`), `&remember=kid-left&roster=fail`, any frame with SEVERAL children who have left, every `pending` state, the portrait in dark (`family-portrait&theme=dark` was offered in C8-FAM section 3 and not taken; the portrait has now never been seen in dark), the reports list, the bar's More sheet and its pages.
- Not representative: the preview never mounts `ProfilePicker` (it is mounted by `App.tsx:167`; nothing under `preview/` renders it). So `homework-two-390` shows a state a real family sees under the "Who is this for?" dialog, and the shell's half of Major 1 (the picker forgetting a departed child) has no frame; it rests on `remembered-child.test.mjs` (9) alone.
- A capture artefact, not a page fault: `schedule-remember-left-390` draws "Schedule" and the state title in a lighter serif than every other frame (Georgia-like "S" and "d"); the Schedule's no-child branch sits in the same Ivory scope (`StudentDashboard.tsx:431` `data-hec-theme="ivory"`, `index.css:2158` Newsreader first), so this is Newsreader not yet swapped in at capture.

## 1. Verdict

| Interface | R10 | R11 | R12 | Bar | Result |
|---|---|---|---|---|---|
| Family home (`FamilyDashboard.tsx`) | 84.0 | 84.0 | **84.0** | 95 | NEEDS REFINEMENT (floor met) |
| The child's learning portrait (`ChildPortrait.tsx`, `AttendanceStrip.tsx`, PeriodPicker) | 89.0 | 89.0 | **89.0** | 95 | NEEDS REFINEMENT (floor met) |
| Family tuition statement (`Tuition.tsx` `ChildTuition` and its parts) | 91.0 | 92.0 | **92.0** | 90 | **PASS** (floor met; C8 did not take it below) |
| Class reports and the sibling switch (`StudentLessonReports.tsx`) | 85.4 | 89.4 | **92.4** | 90 | **PASS** (floor met) |
| Family navigation (bottom bar and row, switcher, picker, header, Install; the bar's destinations) | 85.0 | 82.0 | **85.0** | 90 | NEEDS REFINEMENT (floor met again: Functional 3 -> 4) |

C8 fixed R11's Major and it is seen. A family whose device remembers a child who has since left now reads "Lê Gia Huy has left the school / A bill is still to pay" on Homework and on the Schedule, exactly as on the home and Class reports, in light and dark, and the departed child's homework (which the fixture plants) is not drawn (`homework-remember-left-390`, `schedule-remember-left-390`, `homework-remember-dark-390`). It is done twice, as R11 asked: the shell forgets a remembered child that a COMPLETE read no longer lists, an empty list included (`rememberedChild.ts`, `ProfilePicker.tsx:67-72`), and the two pages do not wait for that (`rememberedChildShown`, one hook, a source test that both pages take their child through it). R11 Minor 3 is fixed and seen (what to do now comes before the page's rule, which is a caption), the 1280 rag is gone, the reports' layout jump is reduced to the one shift the title change already causes, and the toasts are clear of the bar (top, under the header). That moves Class reports over its bar (Hierarchy 4 -> 5: 92.4), and the navigation back to its floor (Functional 3 -> 4: 85.0).

No Blocker and no Major. Four Minors (and smaller points in Minor 5), three of them found by following the new rule further than the round did: the roster failure is now said twice word for word with two Try again buttons (R11 Minor 2 in a new form, seen); the More sheet's four pages are still outside the rule and say "Choose a child" to a family with no child to choose (code); with the list failing mid-visit Homework draws a confirmed child's homework under a bare title, which the status file says the rule prevents (code); and `StateFrame` now duplicates a primitive that does exactly what it does, with a comment that has become false (code).

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`; with nobody studying now: `useEmptyRoster.ts`, `AllLeftStates.tsx` `NobodyStudying`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Unchanged and seen again (`home-owing-390`: icon y 172-218, title y 246, money line y 310, one-line "where" y 360, button y 415-477). Not 5: the shell header is still three lines at 1280 on every family page (`reports-owing-1280` y 12-72); the home has never been seen in dark. |
| Information hierarchy and usability | 15 | 4 | 12 | The all-left home says what is owed under the title (seen). Not 5: the home with a child studying still gives no next lesson (carried). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged; the states carry no motion; the skeleton pulse stops under reduced motion and Motion Off (`index.css:2225-2233`). |
| Functional completeness | 15 | 4 | 12 | R11's Major on the bar's Homework and Schedule is fixed (seen). Not 5: the More sheet's pages still say "Choose a child" to the same family (new Minor 2); no `weekSentence` test (carried; `scripts/` has none). |
| Navigation and discoverability | 10 | 4 | 8 | One left child -> his own bill (seen). Homework row still opens without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | Bar 82 px (y 763-845); the state fits 343 px; no assistant on the home. |
| Accessibility | 7 | 5 | 7 | h1 greeting -> h2 state title; icon `aria-hidden`; the link names the child in both languages. |
| Performance (from code) | 5 | 4 | 4 | Same reads as R11 (shared hook, same cache key as Tuition). The reports chunk still fetched on every home visit (carried). |
| Design consistency | 5 | 5 | 5 | The home, Reports, Homework and the Schedule draw the same states from the same component (seen side by side this round). The component is a copy of `EmptyState` (new Minor 4), invisible to the parent. |
| **Total** | | | **84.0** | Bar 95: not met. Floor met. |

### (2) The child's learning portrait

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Not re-shot; code unchanged this round. |
| Information hierarchy and usability | 15 | 4 | 12 | No next lesson (carried). |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | Unchanged (R11 `bar-390`). |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 4 | 4 | Reports chunk on every home visit (carried). |
| Design consistency | 5 | 4 | 4 | Month list in English, eyebrow outside `Section` (carried). |
| **Total** | | | **89.0** | Bar 95: not met. Dark mode of the portrait still never seen: offered by the builder, not taken. |

### (3) Family tuition statement (`Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`, `tuition/*`, `AllLeftStates.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The 44 px month trigger is now seen (`tuition-partpaid-390` x 81-301 y 77-121). Not 5: a no-lessons month still draws the inbox (`EmptyState kind="none"`, `Tuition.tsx:607`) though `EmptyState` now takes `icon`; the date column still not seen. |
| Information hierarchy and usability | 15 | 5 | 15 | Seen again (`tuition-partpaid-390`): eyebrow y 167, name y 202, the left child's line y 265-330, "To pay now" y 405, the figure y 471, the two rows y 526-608 and the payment sentence y 674-750, all in the first phone screen. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged; no figure animates. |
| Functional completeness | 15 | 5 | 15 | Unchanged. The sentence agrees with the figures ("You paid 1.000.000 ₫ of 2.100.000 ₫. 1.100.000 ₫ is still to pay." beside To pay now 1.100.000 ₫). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged; More is the active bar item at 390 (y 763-845). |
| Responsive behaviour | 8 | 4 | 6.4 | The assistant (x 392-440 y 698-746) sits on the payment-sentence card (x 81-439): it covers the card's right edge, and its Vietnamese line "Quý phụ huynh đã thanh toán 1.000.000 ₫ trên" ends about 7 px from the button (y 727). A larger amount wraps differently and would run under it. Carried. |
| Accessibility | 7 | 4 | 5.6 | Browser tab still "Tuition · Happy English Club" for every child (`Layout.tsx:222`). |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | R10 Minor 3 is now SEEN: "Part paid" with its warning icon over "Đã thanh toán một phần" (x 343-438 y 393-445), both saying the same. |
| **Total** | | | **92.0** | Bar 90: **met**. Floor met. C8 changed nothing in the statement; the shared `EmptyState` body change (`space-y-2 text-pretty`) does not move the no-lessons month (its two parts are one `FamilyBi` / one block span). |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Seen at 390 and 1280 (`reports-owing-390`, `-1280`): title, door icon, the has-left title, the money line, where, the rule as a quieter caption, one action. The 1280 rag of R11 is gone: the caption is one line in each language, nearly equal widths (x 426-854 and x 423-857, y 603 and 622). |
| Information hierarchy and usability | 15 | 5 | 15 | Was 4. R11 Minor 3 fixed and seen: "A bill is still to pay." comes right under the title (390 y 358), then where (y 410), then the page's rule as a caption (y 459-519), then the button (y 551-611); at R11 the rule came first (R11 `reports-owing-390` y 358-422). |
| Animation and interaction (from code) | 15 | 5 | 15 | Nothing new animates. R11 Minor 4's jump: the description now leaves in the render the roster answers with nobody (`quietState = empty.state !== null`, `StudentLessonReports.tsx:204`, `:223`), the same render that replaces the placeholder title and drops the lead (`:180-201`, `:217-221`), so one shift instead of two (code, not seen). |
| Functional completeness | 15 | 4 | 12 | Not 5: a departed child's approved reports still have no way back (R11 Minor 1, an owner decision, put to the owner in `C8-FAM.md` section 6, not decided). |
| Navigation and discoverability | 10 | 4 | 8 | Quiz -> Homework names the child only through the header (carried). |
| Responsive behaviour | 8 | 4 | 6.4 | The list (assistant over the first report) not re-shot (carried). In the has-left frames the assistant covers nothing (x 392-440 y 698-746). |
| Accessibility | 7 | 5 | 7 | h1 "Class reports" -> h2 state title; icon `aria-hidden`. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Same state, same order, on Reports, Homework, the Schedule (seen side by side). |
| **Total** | | | **92.4** | Bar 90: **met**. Floor met. |

### (5) Family navigation (`FamilyNav.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `Layout.tsx` family branch, `familyTitle.ts`, `PWAInstallButton.tsx`, `ui/sonner.tsx`; the bar's destinations as reached from it)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Bar one line per label in every 390 frame (y 763-845). Header still three lines at 1280 (`reports-owing-1280` y 12-72: "Class reports / Báo cáo buổi học / Happy English Club"). |
| Information hierarchy and usability | 15 | 5 | 15 | "Viewing:" rule intact; "Choose a child" in the header and "Choose a child at the top of the page" on the page agree (`homework-two-390` y 60-123 and y 367). |
| Animation and interaction (from code) | 15 | 4 | 12 | Toasts now enter from the top under the header with sonner's own entrance, still under reduced motion and Motion Off (`ui/sonner.tsx:24-31`). Not 5: the new page-level retry spins its icon under `motion-safe:` only, so the app's own Motion Off does not still it (`ErrorState.tsx:74`, also the header's `ProfileSwitcher.tsx:110`; Minor 5). |
| Functional completeness | 15 | 4 | 12 | Was 3. R11 Major 1 fixed in both halves and seen on both pages. Not 5: the More sheet's four pages are outside the rule (Minor 2); a mid-visit roster failure draws a child's homework under no name (Minor 3); a roster failure offers two Try agains (Minor 1). |
| Navigation and discoverability | 10 | 5 | 10 | The long name where there is room, the short word on the bar. |
| Responsive behaviour | 8 | 4 | 6.4 | R11 Minor 5 fixed in code: toasts sit at the top, offset by the measured header (`--hec-sticky-top`), clear of the bar and the safe area. Not 5: Install still 102 x 36 in every 390 frame (x 240-342 y 12-48). |
| Accessibility | 7 | 4 | 5.6 | Install 36 px target; English browser tab titles (`Layout.tsx:222`). |
| Performance (from code) | 5 | 4 | 4 | The hook observes the shell's cached roster (no new request). Cost, disclosed by the builder: on a cold load Homework and the Schedule now wait for the role read or the roster before reading the child (two sequential requests, families then students, `useShellQueries.ts:45-74`), where they read at once before. Right for correctness; noted. |
| Design consistency | 5 | 4 | 4 | Child controls still four designs (header dropdown, home tabs, sibling links, the left list); and on a failed roster two identical failure controls on one screen (Minor 1). |
| **Total** | | | **85.0** | Bar 90: not met. Floor met. |

## 3. R11 findings: status

| R11 finding | State | Evidence |
|---|---|---|
| **Major 1** On a device that remembers a child, Homework and the Schedule show a departed child's pages to an all-left family | **Fixed and seen** (the pages' half); **fixed in code** (the shell's half, no frame: the preview does not mount the picker) | Pages: `rememberedChildShown` (`childSelection.ts:219-237`): nothing remembered -> none; listed -> show; settling -> wait; not a family login -> show (unchanged for a child's own login and staff); family: list out -> wait, list failed -> show only a child the last complete answer named, a complete list without him (an empty one included) -> none. Wired once (`useRememberedChildShown.ts:24-31`) and taken by both pages (`StudentAssignments.tsx:37`, `:65`, `:79`; `StudentDashboard.tsx:73`, `:426-432`), so on the Schedule no read below the guard runs with the departed id. `FamilyNoChildShown.tsx:58-65` now picks the one child studying now when the remembered one is unlisted. Shell: `keepRememberedChild` (`rememberedChild.ts:18-22`) in `ProfilePicker.tsx:67-72` with the answer's completeness (`useShellQueries.ts:95-99`); a failed or partial answer keeps the choice. The home's comment now says what is true (`FamilyDashboard.tsx:604-611`). Seen: `homework-remember-left-390` and `schedule-remember-left-390` ("Lê Gia Huy has left the school", "A bill is still to pay.", "See Lê Gia Huy's bill"; no "Review quiz: last class", which the fixture gives his class, `c7fam.ts`), `homework-remember-dark-390`. Tests: `family-child-switch` 55 incl. agreement with `keepRememberedChild` on every complete list (test `:769-770`) and a source check on both pages (`:777-781`); `remembered-child` 9. Not seen: one or two children studying beside the remembered one; the failed-roster path with him (see new Minor 3). |
| Minor 1 A departed child's reports have no way back | **Not fixed (owner's decision pending)** | `C8-FAM.md` section 6 puts the question to the owner with both answers' work. Seen unchanged: `reports-owing-390` offers only the bill. |
| Minor 2 The roster failure said twice in two wordings | **Partly fixed, seen** | One wording now ("Children could not be loaded · Chưa tải được danh sách các con", `FamilyNoChildShown.tsx:78-86`, the header's `switcher.failed`), in the failed-read primitive (`ErrorState`), and the page no longer points at a button the header may not draw. But the screen now says the same failure twice word for word, with two Try again buttons 330 px apart (`homework-roster-fail-390`: header y 60-123, page card y 244-512 with its button y 452-495). New Minor 1. |
| Minor 3 What to do comes third | **Fixed and seen** | `AllLeftStates.tsx:149-164`: money line, where, then `OnlyStudying` as a caption (`:85`). `reports-owing-390` y 358 / 410 / 459-519 / 551; same on Homework and the Schedule. |
| Minor 4 the reports' layout jump | **Fixed in code, not seen** | `StudentLessonReports.tsx:204`: the description leaves when the roster answers with nobody, in the same render as the title and lead change, so one shift, not two. No `&left=pending` frame. |
| Minor 4 `StateFrame` duplicates `EmptyState` | **Not fixed; now pure leftover** | The lead added `icon` and the `space-y-2 text-pretty` body to `EmptyState` in `ed4e8d57` (after the family merge `a612e578`), so the fold-back the builder wrote is possible, but nobody did it: `AllLeftStates.tsx:51-67` still holds the copy with a comment that is now false ("The shared primitive takes no icon of its own yet"), used at `:106`, `:144` and `FamilyNoChildShown.tsx:95`; Tuition's no-lessons month still draws the inbox (`Tuition.tsx:607`). New Minor 4. |
| Minor 4 1280 rag | **Fixed and seen** | `reports-owing-1280` y 603 / 622, one line each. |
| Minor 4 preview / shot list | **Partly** | The fixtures exist (`&remember=`, `&current=`; `PREVIEW_SCREENS.md:94` row added by the lead) and the Major's two pages were shot, in dark too. Not shot though offered (`C8-FAM.md` section 3): `&current=one|two&remember=kid-left`, `&remember=kid-left&roster=fail`, several children, every `pending`, `family-portrait&theme=dark`. The picker is not in the preview at all. |
| Minor 5 The toast lift ends inside the family bar | **Fixed in code (lead), not seen** | `ui/sonner.tsx:24-26`: top-right, `top: calc(var(--hec-sticky-top) + 8px)`, across the width with 16 px sides on a phone; `--hec-sticky-top` is measured from the family header (`Layout.tsx:154-170`, `:301`). Nothing at the bottom now. |
| Carried: header three lines at 1280, Install 36 px | **Not fixed** (lead's) | `reports-owing-1280` y 12-72; every 390 frame x 240-342 y 12-48. |
| Carried: assistant over content | **Open, seen** | `tuition-partpaid-390` x 392-440 y 698-746 on the payment-sentence card. |
| Carried: English tab titles, next lesson, `weekSentence` test, class-notes policy, cold-load name jump, four child-control designs, Homework row without the child | Open | `Layout.tsx:222`; no `weekSentence` in `scripts/`. |

The status file's claims check out against the code, with four corrections:
1. "the list failed: only a child this login's last complete answer named (`known`, the R5 Major 1 rule the reports and Tuition already keep)": the rule decides WHETHER to draw him by `known`, but Homework names its child from another source that does not hold `known`, so the page draws him under the bare title "Homework" (new Minor 3). True for the Schedule, which names the child from its own read.
2. "Homework, the list of children failed: the header and the page in ONE wording": one wording, yes; but twice, with two buttons (new Minor 1).
3. "Minor 4 `StateFrame` ... Kept for now (the primitive is the lead's)": correct at the time of the family merge; the lead has since done his half and the fold-back was not done at integration (new Minor 4).
4. The jsdom runs (9 of 9, and the negative control) were in the builder's scratchpad, outside the repo, and could not be checked. The 55 / 9 suite counts were not run here (rules of the round).

## 4. New findings (most severe first)

No Blocker. No Major.

**[Minor] 1. A failed list of children is now said twice word for word, with two Try again buttons for the same read**
- Evidence: `homework-roster-fail-390`. The header: "Children could not be loaded · Try again / Chưa tải được danh sách các con · Thử lại" (button, y 60-123). The page, 120 px under it: a danger panel titled "Children could not be loaded / Chưa tải được danh sách các con" (y 244-512) with its own "Try again · Thử lại" (y 452-495). Code: the header draws its failure when the failed answer has no rows (`ProfileSwitcher.tsx:60`, `:97-120`); the page draws its own whenever the answer is incomplete (`FamilyNoChildShown.tsx:74-87`, from `rosterView`). Both re-ask the same query; the lead's subscription keeps the header in step when the PAGE's retry succeeds (`ProfileSwitcher.tsx:83-93`), and each button shows its own "Trying again" state only for its own press.
- Why it matters to the parent: one problem, two identical messages and two identical buttons one thumb apart; a parent reasonably wonders whether they are two problems, and which to press. R11's complaint was "said twice"; C8 removed the second wording but kept the second saying and added a second button.
- Fix: keep the page's (it is the one drawn in every failed case, a partial answer with rows included) and let the header step aside where the page says it, as it already does on the pages that draw their own child control: in `ProfileSwitcher.tsx:97`, do not draw the failure button for a family login on `/student/assignments` and `/student/dashboard` (any tab), the two routes whose no-child branch is `FamilyNoChildShown`; put the route test beside `drawsOwnChildControl` in `childSelection.ts` (e.g. `drawsOwnRosterFailure(pathname, role)`) with a case in `family-child-switch.test.mjs`. Lead's file. Then re-shoot `c7fam-homework&roster=fail`.

**[Minor] 2. The More sheet's four pages are still outside the rule: "Choose a child" to a family with no child to choose, and the remembered child drawn without the check**
- Evidence (code; the More sheet and its pages are not in any frame):
  - The family's More sheet lists Journal, Videos, Class gallery and Resources (`navSections.ts:317-320`). All four take the device's child straight from the context: `StudentJournal.tsx:10`, `StudentVideos.tsx:22`, `StudentClassGallery.tsx:15`, `StudentResources.tsx:27`; none goes through `useRememberedChildShown` or `FamilyNoChildShown`.
  - With nobody studying now (after the shell has forgotten the departed child), they say: "Choose a student profile to open the journal." (`studentReading.ts:37`, `StudentJournal.tsx:13-20`), "Choose a child at the top of the page to see their videos." (`student.ts:377`, `StudentVideos.tsx:49-51`); the header draws nothing to choose from (`ProfileSwitcher.tsx:123-125`, an empty list). This is R10 Minor 1's sentence, fixed on Homework and the Schedule, one tap further.
  - Before the shell's clear lands (`ProfilePicker`'s effect, after its own read), they read and draw the remembered departed child: his journal under the title "Journal" with no name. `StudentResources.tsx:35-48` goes further: with no child chosen it resolves one from `students.linked_user_id = user.id` with no `is_active` test, so for a family reached through that link (no `families` row) it opens the departed child's resources even after the shell has forgotten him.
- Why it matters to the parent: the home, Reports, Homework, the Schedule and Tuition now all say "Lê Gia Huy has left the school" with the way to the bill; More > Journal says "Choose a student profile", which this family cannot do. The round's subject is consistent on the bar and inconsistent one sheet away.
- Fix: give the four pages the bar pages' treatment (they are the student portal's files: coordinate with the STU owner, as C8-FAM section 5 did for Homework): take the child from `useRememberedChildShown()`; for a family login (`asksLeftChildren`) with no child shown draw `FamilyNoChildShown` with four new page kinds and their `page.what.*` words ("the journal", "videos", "class work", "resources", Vietnamese drafts); in `StudentResources` skip the `linked_user_id` fallback for a family login (the rule decides). Extend the source check in `family-child-switch.test.mjs` ("Homework and the Schedule take their child through the hook") to the four pages, and add `c7fam-journal&remember=kid-left` style fixtures.

**[Minor] 3. When the list of children fails mid-visit, Homework draws a confirmed child's homework under the bare title "Homework", beside a header that says the children could not be loaded**
- Evidence (code; the preview cannot reach this path, because `known` is empty on a cold load):
  - `rememberedChildShown` returns "show" on a failed list when the last complete answer of this visit named the child (`childSelection.ts:235`). That is reachable on an ordinary flaky phone network: the roster's query function never throws, it resolves `{ complete: false }` (`useShellQueries.ts:74`), so a refetch after the 30 s stale time REPLACES the earlier complete answer and `rosterView` reports `failed` with `known` from memory (`useFamilyRoster.ts:47-48`).
  - Homework then draws the child (`StudentAssignments.tsx:66-74`), but its family title takes the name from `useChildAudience`, which reads only the live answer (`familyAudience.ts:28-38`, `loadMyStudents`): an incomplete answer's rows are `null` when the students read failed, and usually none when the families read failed (the code then falls back to `students.linked_user_id = user`, which a family-row family's children do not normally carry; `useShellQueries.ts:45-74`), so the name is null and the title is `hw.titleFamilyNoName`, "Homework" (`HomeworkView.tsx:329`, `studentPages.ts:95`). The header, remounted with the page, says "Children could not be loaded · Try again" when the failed answer had no rows (`ProfileSwitcher.tsx:60`).
  - The Schedule is not affected: it names the child from its own read of the child (`StudentDashboard.tsx` `student-profile`).
- Why it matters: it is the R5 Major 1 shape the status file says the rule keeps out ("never ... under no name"): a list of homework on screen, no child's name anywhere on the page, and the only line about children saying they could not be loaded. The child is the right one (confirmed this visit), so this is a Minor, not a wrong-child leak.
- Fix: name from the same list the rule trusts. In `familyAudience.ts`, when the live answer is incomplete, fall back to this login's confirmed roster (`queryClient.getQueryData(confirmedRosterKey(user.id))`, as `useFamilyRoster` does) for the name; or have the hook return the name with `shown` and pass it to `HomeworkView`. A case in `family-child-switch.test.mjs`: failed roster, `known` holds the child -> the page's title names him.

**[Minor] 4. `StateFrame` now duplicates a primitive that does what it does, and says it does not**
- Evidence: `EmptyState` takes `icon?: LucideIcon | null` and the `min-w-0 space-y-2 text-pretty` body since `ed4e8d57` (`EmptyState.tsx:35-39`, `:46`, `:58-68`, `:79`). `StateFrame` (`AllLeftStates.tsx:56-67`) is the same container, heading and action classes one for one, under a comment that is now false (`:51-55`, "The shared primitive takes no icon of its own yet ... fold this back into it when it does"). Used by the has-left states (`:106`, `:144`) and "Choose a child at the top" (`FamilyNoChildShown.tsx:95`). Tuition's no-lessons month still draws the "nothing here yet" inbox (`Tuition.tsx:607`).
- Why it matters: invisible to the parent today; the next change to the shared empty state (spacing, dark tone, heading size) will reach four family pages' "has left" and "choose a child" states only by someone remembering this copy (brief, section 10: a component that duplicates an Aurelia primitive).
- Fix: replace `StateFrame` with `<EmptyState as="h2" icon={DoorOpen | User} title body action />` and delete it and its comment. One detail: `EmptyState` draws its kind's default body when `body` is null or undefined (`body ?? spec.body`), so the "Choose a child" state for the child's own page (no `what`) passes `body={false}`. Give Tuition's no-lessons month an icon that says what is true (e.g. `CalendarX2`, "no lessons this month"). Family files; `family-child-switch.test.mjs` source checks stay as they are (they look for `NoChildrenLinked` and the states, not `StateFrame`).

**[Minor] 5. Smaller points**
- Motion Off is not honoured by the new retry: `ErrorState`'s icon spins under `motion-safe:animate-spin` only (`ErrorState.tsx:74`), which follows the device's request, not the app's own Off (`data-hec-motion="off"` has rules only for the page entrance and the skeleton, `index.css:2212`, `:2225`); the header's retry is the same (`ProfileSwitcher.tsx:110`). DESIGN_CONTRACT section 3: "respect `useMotionLevel()` (full / calm / off)". Add `[[data-hec-motion=off]_&]:animate-none` to both spinners. Lead's primitive and file.
- Dark: the state icon's disc (`bg-hec-sunken`) all but disappears on the dark paper (`homework-remember-dark-390` x 236-284 y 218-268); the door icon itself stays readable. Nothing lost, but the light frame's grouping (disc + icon) does not carry over. A token question for the lead (`--hec-sunken` in dark one step lighter than paper, as `raised` is), not a family file.
- Preview: mount `ProfilePicker` in the preview's family shell (or add a frame of it) so the shell's half of the remembered-child fix and the "Who is this for?" dialog over `c7fam-homework&current=two` can be seen; take the frames C8-FAM section 3 offered and the shot list skipped (above), above all `family-portrait&theme=dark`.

## 5. What would raise each score to its bar

- **Tuition (90, now 92.0, PASS):** keep it. Further: an icon of its own for the no-lessons month via `EmptyState icon` (Visual 5, with the date column seen), a gutter for the assistant below `sm` (Responsive 5), per-child bilingual tab titles (Accessibility 5).
- **Reports (90, now 92.4, PASS):** keep it. Further: R11 Minor 1 decided by the owner and done (Functional 5: 95.4); the assistant clear of the first report (Responsive 5).
- **Navigation (90, now 85.0):** Minors 1-3 (Functional 5: 88.0; with Minor 1 also Consistency 5: 89.0), a 44 px Install (Responsive 5: 90.6), Install plus per-page bilingual tab titles (Accessibility 5: 92.0), the header on two lines at 1280 (Visual 5: 96.0). The shortest way over the bar: Minors 1-3 and a 44 px Install (90.6).
- **Home (95, now 84.0):** Minor 2 and a `weekSentence` test (Functional 5), a next-lesson line (Hierarchy 5), the header and a dark frame (Visual 5), the Homework row carrying the child (Navigation 5), the reports chunk on demand (Performance 5). All are needed for 95.
- **Portrait (95, now 89.0):** unchanged list: the `Section` eyebrow slot and the month list in Vietnamese (Consistency 5), a next-lesson line (Hierarchy 5), the Homework row with the child (Navigation 5), the reports chunk on demand (Performance 5), and a dark frame at last.

## 6. What is genuinely good and must not be lost

- The remembered-child fix is done at both layers and they agree: the shell forgets a departed child only on a COMPLETE answer (a failed or partial read proves nothing), the pages refuse to draw him without waiting for the shell, and a test holds the two rules to the same answer on every complete list. The pages also never read him while they wait (no flash of his page, nothing of his fetched), which is better than hiding a drawn page.
- The fixture is honest: it gives the departed child's class a homework, so the frame proves the page did not draw it rather than merely that the list was empty.
- The has-left state now answers "what should I do" right under "has left": the money line, where, then the page's rule as a quiet caption, the same on four pages, in light and dark.
- Toasts out of the bottom, where the bar, the assistant and every sheet's footer live; offset from the measured header rather than a guessed number.
- The builder declined to edit the lead's files and wrote the exact lines instead; the lead took up two of the three.

## 7. Could not judge

- Everything under "Not seen" and "Not representative" at the top: one or two children studying beside a remembered departed child, the failed roster with him remembered, several children, every pending state, the portrait in dark, the picker dialog.
- Whether the header's own Try again, when it succeeds, moves the page's failed state at once: the page's observer may still hold the query object `ProfileSwitcher` removed when the answer was incomplete (`ProfileSwitcher.tsx:57`, `useShellQueries.ts:98`), and only a render re-attaches it. Not provable without running it; Minor 1's fix (one button) removes the question.
- Whether `get_student_homeworks` and the timetable reads still return anything for a child whose enrolments have ended (decides how visible Minor 2's flash before the shell's clear is).
- Whether RLS returns `lesson_reports` for an inactive child (decides R11 Minor 1's first answer).
- How many live family logins reach their children only through `students.linked_user_id` with no `families` row: for them the read of children who have left returns nobody, every page says "No children are linked" when all have left (R10's open question), and Resources opens the departed child (Minor 2).
- The deployed candidate (`85532396.happy-class-mate.pages.dev`) was not opened; the judgement is of the repo at `95c7d245` and the preview frames.
- Vietnamese quality of the changed draft ("Trang chưa hiển thị thông tin của con nào cho đến khi tải được danh sách.").
- Motion: from code only.
