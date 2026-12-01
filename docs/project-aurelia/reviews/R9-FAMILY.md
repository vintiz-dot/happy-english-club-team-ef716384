# R9-FAMILY: independent review of the family portal after C5 FAM

Reviewer: independent, read-only; built none of this and wrote none of the earlier reviews. Code read at HEAD `16b17292` (main); the candidate is `194632c6` (checkpoint 8). Round read with `git diff b1841462^1 b1841462` (the C5 FAM merge, commits `636ef3b7..a616e815`: `Tuition.tsx`, `childSelection.ts`, `tuition/{LeftChildren,useLeftChildren}`, `SiblingLinks.tsx`, `ChildPageStates.tsx`, `InvoiceDownloadButton.tsx`, `leaderboard/PeriodPicker.tsx`, `useStudentMonthFinance.ts` (one optional field), `copy/{family,familyTuition,navigation}.ts`, `FamilyDashboard.tsx`, preview `screens/{c4fam,c5fam,index}.ts`, `family-child-switch.test.mjs`). Also read: `Layout.tsx` (family branch, unchanged in C5 except the later voice pill `b026baaa`), `FamilyNav.tsx` (bottom bar), `PWAInstallButton.tsx`, `AssistantLauncher` placement, `aurelia/Section.tsx`, `tuitionLessonMarks.ts`, `calculate-tuition/index.ts:360-397` and `:712-725`, `_lib/month-enrolment.ts` (`withoutBill`, `noBillAnswer`), the lead's `11a57f75` (Page arrival fill `backwards`), `docs/DESIGN_SYSTEM.md` s.11, s.12, s.15, and the shot list `aurelia-cont-scratch/r9-shots.txt`. Nothing was run. `status/C5-FAM.md` was checked claim by claim.

**Motion judged from code, not seen.**

## What the R9 screenshots can and cannot show

Every image below was opened. Made-up data, reduced motion forced; 390 = phone frame x 65-455.

- The preview now scrolls each state to the top of the window (`c5fam.ts:42-62`), so for the first time the left part (`c5fam-tuition-left-390`), the lesson list (`c5fam-lessons-390`), the failure note (`c5fam-leftfail-390`), a left child's own month (`c5fam-linkleft-390`), the no-bill month (`c5fam-linkleft-nobill-390`), the reports' failed-roster note (`c5fam-reports-failnow-390`) and the family home (`c5fam-home-390`, `-1440`) are rendered. Good.
- The same scrolling hides the point of the two all-left shots: `c5fam-allleft-390` shows only the last line of the new sentence (y 55-85) above the list, and `c5fam-allleft-owing-390` (one left child, opened directly) is scrolled down to the lesson list and the part. **The first screen an all-left family sees is not in any image.**
- `c5fam-tuition-left-1280` is blank paper. Even scrolled, the sticky header would show, so this is a capture failure, not the page; the left part at desktop width is judged from code only.
- No dark-mode image; no `LeftOwingNote` at its place under a current child's name (the default shot `&at=left` scrolls past it); no `&current=none&left=fail`.

## 1. Verdict

| Interface | R7 | R8 | R9 | Bar | Result |
|---|---|---|---|---|---|
| Family home (`FamilyDashboard.tsx`) | 80.0 | 82.4 | **79.4** | 95 | NEEDS REFINEMENT (floor NOT met: Functional 3) |
| The child's learning portrait (`ChildPortrait.tsx`, `AttendanceStrip.tsx`, PeriodPicker) | 85.0 | 89.0 | **89.0** | 95 | NEEDS REFINEMENT (floor met) |
| Family tuition statement (`Tuition.tsx` `ChildTuition` and its parts) | 83.0 | 83.0 | **86.0** | 90 | NEEDS REFINEMENT (floor met) |
| Class reports and the sibling switch (`StudentLessonReports.tsx`) | 87.4 | 87.4 | **87.4** | 90 | NEEDS REFINEMENT (floor met) |
| Family navigation (bottom bar and row, switcher, picker, header, Install) | 79.0 | 88.0 | **84.0** | 90 | NEEDS REFINEMENT (floor NOT met: Visual 3) |

C5 FAM did what R8 asked on the Tuition page, and most of it is now seen: a left child's tab carries "Has left · Đã nghỉ học" with its brass rule on the row's line; a left child opens on its own newest money month with no month in the address (October 2026, `c5fam-linkleft-390`), so the tabs back land on the current month; a left child's month with no bill says so and offers no download; the left part's failure note is kept for families known to have a child who left; the invoice toasts are bilingual with a plain failure sentence; the reports' failed-roster note is finally rendered, three rounds after it was first claimed. R8 Major 1 is fixed on Tuition in code.

Two Majors stop the round. (1) The fix for R8 Major 1 stopped at Tuition: the family HOME, where every family lands after sign-in, still reads active children only and tells a family whose children have all left "No children are linked to this account yet" and to see the office, while Tuition, one menu tap away, now says the opposite (new Major 1). (2) Renaming the family menu's "Reports" to "Class reports · Báo cáo buổi học" broke the phone's bottom bar on every family page: that one label now wraps over four lines, the bar grows from 80 to 116 px, and its icon sits 18 px above its neighbours' (new Major 2; seen in 10 of the 11 phone images). No Blocker.

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`; one change: the age line's place held once held)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen for the first time in three rounds. At 1440 the greeting, tabs and portrait card start on the header's column (x 144, c5fam-home-1440), the card's name and "This week" read as one object, points sit in their own column. The header is still three lines ("Home / Trang chủ / Happy English Club", y 14-72; R8 Minor 8). |
| Information hierarchy and usability | 15 | 4 | 12 | The week line answers "how is my child doing" in the first phone screen (c5fam-home-390 y 395-515). Still no next lesson (R4 Minor 10). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged; cross-fade only after a switch, at once when Motion is Off (`FamilyDashboard.tsx:729-733`). |
| Functional completeness | 15 | 3 | 9 | Was 4. New Major 1: a family whose children have all left is told no child is linked, sent to the office, and given no way to the bill that Tuition now leads with (`:437-439` active only; `:666-686`). R8 never saw this page, so its 4 did not price this in. No `weekSentence` test (carried). |
| Navigation and discoverability | 10 | 4 | 8 | Homework row still opens `/student/assignments` without the child (carried); the all-left family has no route from here to its bills. |
| Responsive behaviour | 8 | 4 | 6.4 | Age-line hold done (`:568-573`). The bottom bar is now 116 px of an 864 px frame (y 729-845; R8 80 px, y 765-845; Major 2). |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Header = menu = "Home · Trang chủ" (seen at 1440 y 14-50, row y 100-135). |
| **Total** | | | **79.4** | Bar 95: not met; floor not met (Functional 3). |

### (2) The child's learning portrait

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen at 390 and 1440: card, week line, "From the classroom" and the To-do well hold their measure. Unchanged code. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | Card fits 343 px without overflow (c5fam-home-390 x 81-439). |
| Accessibility | 7 | 5 | 7 | PeriodPicker labels unchanged in effect. |
| Performance (from code) | 5 | 4 | 4 | The reports chunk still fetched on every home visit (carried). |
| Design consistency | 5 | 4 | 4 | "All time" is now "Tất cả" (`familyTuition.ts` `period.all`), but the points picker's words now live in the TUITION copy file (`PeriodPicker.tsx:30`, `familyTuition.ts` `period.*`), the month list stays English, the eyebrow is still outside `Section`. |
| **Total** | | | **89.0** | Bar 95: not met. |

### (3) Family tuition statement (`Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`, `tuition/*`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R8 Minor 3 fixed and seen: Huy's rule sits on the row's line (c5fam-linkleft-390 y 268-270) under a two-line tab "Lê Gia Huy / Has left · Đã nghỉ học". New: the no-bill state names the child four times in one screen (Minor 4); the lesson list's state words do not form a column (Minor 6). |
| Information hierarchy and usability | 15 | 4 | 12 | A left child's "still to pay" now sits under the current child's name (`LeftOwingNote`, `Tuition.tsx:385`; not seen). R7 Minor 4 (200 %) is not fixed: the lead changed words but is still two lines (Minor 7). The all-left page keeps a month picker that changes nothing on screen (Minor 5). |
| Animation and interaction (from code) | 15 | 5 | 15 | Every jump is instant (`LeftChildren.tsx:41`, `:80`); "See the bill" lands focus on the child's name. The lead's `11a57f75` stops an arrived Page keeping `translate: 0 0`. "See the list" lands its heading under the sticky header (Minor 3, scored under Accessibility). |
| Functional completeness | 15 | 4 | 12 | R8 Major 1 fixed for a family whose left children have a bill with money in the last twelve months; R8 Minors 1 and 2 fixed and seen. Still: the same false "No children are linked" for an all-left family with no such bill (Minor 1), and two failure notes with two Try again buttons for one read (Minor 2). |
| Navigation and discoverability | 10 | 5 | 10 | Was 4. A left child opens on its own month and the tabs back land on the current one (seen: October 2026 with no month in the address, c5fam-linkleft-390 y 77-121). One left child of an all-left family opens directly (c5fam-allleft-owing-390, statement above the part). |
| Responsive behaviour | 8 | 4 | 6.4 | The assistant still sits over figures and words: over "2.100.000 đ" (c5fam-linkleft-390 x 392-440 y 663-711 against the figure at y 712-728) and over "hóa đơn" of the no-bill title (c5fam-linkleft-nobill-390 y 680-705). Bottom bar 116 px (Major 2). |
| Accessibility | 7 | 4 | 5.6 | `role="status"` now on the words only (`ChildPageStates.tsx:106`). Still: browser tab "Tuition · Happy English Club" for every child (`Layout.tsx:150`); "See the bill" names no child; "See the list" moves no focus (Minor 3). |
| Performance (from code) | 5 | 4 | 4 | Still three sequential reads for the left part; now also for a login whose role could not be read (intended, R8 Minor 9). |
| Design consistency | 5 | 5 | 5 | Was 4. Toasts, dialog buttons and the failure are bilingual for a family, in the copy file, `draft: true`; staff keep their English and the raw error (`InvoiceDownloadButton.tsx:48-66`). |
| **Total** | | | **86.0** | Bar 90: not met. Floor met. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The "đây." widow is gone ("ở đây." together, c5fam-reports-failnow-390 y 247-265; `text-pretty`, `ChildPageStates.tsx:50`). But this page's own item in the bottom bar is the four-line one (y 729-845, icon at y 742 against y 760 for its neighbours; Major 2). |
| Information hierarchy and usability | 15 | 4 | 12 | Failed roster: the note says why there are no sibling links and that the page still shows Lê Minh Khôi from the earlier list (y 309-548), above the reports. Name: lead "Daily class reports" against menu, header and tab "Class reports". |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | The failed-roster RetryNote is rendered for the first time (c5fam-reports-failnow-390), confirming four rounds of code claims. |
| Navigation and discoverability | 10 | 4 | 8 | Quiz -> Homework names the child only through the header switcher (carried). |
| Responsive behaviour | 8 | 4 | 6.4 | Assistant over the first report's text (x 392-440 y 663-711 against y 716); bottom bar 116 px. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Three of four names agree now ("Class reports · Báo cáo buổi học": `navigation.ts:16`, header, tab); the lead "Daily class reports · Báo cáo buổi học hằng ngày" (`studentLessons.ts:47`) is the fourth. |
| **Total** | | | **87.4** | Bar 90: not met. Floor met. |

### (5) Family navigation (`FamilyNav.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `Layout.tsx` family branch, `familyTitle.ts`, `PWAInstallButton.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Was 4. The bottom bar breaks DESIGN_SYSTEM s.15 ("labels are one short word", `docs/DESIGN_SYSTEM.md:516`): "Class / reports / Báo cáo / buổi học" over four lines, and because each item is `justify-center` (`FamilyNav.tsx:245`) its icon rises above the row of icons (every R9 390 image, y 729-845; R8 `c4fam-tuition-390` y 765-845, one line each). Header still three lines (c5fam-home-1440 y 14-72). |
| Information hierarchy and usability | 15 | 5 | 15 | "Viewing:" rule intact. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. The switcher's own failed state is still never rendered (Homework with `&roster=failafter` was not shot). |
| Navigation and discoverability | 10 | 5 | 10 | "Class reports" now tells the menu's two reports apart ("Exam reports" in More): the right words, in the wrong place (Major 2). |
| Responsive behaviour | 8 | 4 | 6.4 | The bar takes 36 px more of every phone page; Install still 102 x 36 in the phone header (every 390 image x 240-342 y 12-48); assistant over content (carried). |
| Accessibility | 7 | 4 | 5.6 | Install 36 px target; browser tab titles English while the header is bilingual (`Layout.tsx:150` uses `shownTitle`, not `familyTitle`). |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Child controls still four designs (header dropdown, home tabs, sibling links, the left list). |
| **Total** | | | **84.0** | Bar 90: not met. Floor NOT met (Visual 3). |

## 3. R8 findings: status

| R8 finding | State | Evidence |
|---|---|---|
| Major 1 all children left: "No children are linked" above a bill still owed | **Fixed on Tuition in code; first screen not seen; residual (new Minor 1); not done on the home (new Major 1)** | `emptyRosterState` (`childSelection.ts:307-313`, tested) and `Tuition.tsx:435-448`: pending -> skeleton, failed -> "We could not check this account's children just now" with Try again, children listed -> the sentence "The children on this account have left the school. Their bills are below." (`family.ts` `left.allLeft`, its last line seen in c5fam-allleft-390 y 55-85) above the list; one left child opens directly (`Tuition.tsx:240`; seen c5fam-allleft-owing-390: Huy's October statement above the part). But the decision counts only children with a bill holding money (`leftKids.length`), and the home was not touched. |
| Minor 1 left child moves the page to the old month | **Fixed and seen** | `leftChildSearch` drops `month` (`LeftChildren.tsx:27-32`); `leftChildMonth` (`childSelection.ts:320-323`, tested); c5fam-linkleft-390 opens October 2026 from an address that names no month (`r9-shots.txt:16`). A month the parent picks on a left child is written and then carried to the siblings, as for any child: consistent, not a finding. |
| Minor 2 a left child's month with no bill offers the bill | **Fixed and seen** | `noBill` passed through as given (`useStudentMonthFinance.ts:225`; the function sends an object, `month-enrolment.ts:61-66`, read as truthy); "Lê Gia Huy had no lessons in August 2026, so there is no bill" and no documents section (c5fam-linkleft-nobill-390 y 620-705; `Tuition.tsx:544-574`). "No lessons" is true: `withoutBill` needs no enrolment, no saved bill, nothing charged. |
| Minor 3 left tab's rule above the line | **Fixed and seen** | `li` flex, link `self-stretch` (`SiblingLinks.tsx:69`, `:76`); rule on the line, c5fam-linkleft-390 y 268-270; second line "Has left · Đã nghỉ học" (`Tuition.tsx:329`). |
| Minor 4 left child's "Still to pay" only at the bottom | **Fixed in code, not seen** | `LeftOwingNote` under the name (`Tuition.tsx:385`, `LeftChildren.tsx:55-89`), no amount, from the newest bill's carry. No image shows it in place. See Minor 3 (its "See the list" link) and Minor 8 (link text). |
| Minor 5 failure note for every family | **Fixed** (seen with `&known=1`) | `leftKnownFor` (`useLeftChildren.ts:28-32`, `Tuition.tsx:398`); c5fam-leftfail-390 y 355-600, wording without "so nothing is said about them". Silence for an unknown family is not capturable. |
| Minor 6 bilingual by hand | **Mostly fixed** | Strings moved to `familyTuition.ts` with `draft: true`; "Tất cả"; toasts bilingual and a plain failure. Left: the picker's month list in English; the points picker's words now live in the tuition copy file (Minor 8). |
| Minor 7 two names for the class reports | **Partly** | Menu, header and tab say "Class reports · Báo cáo buổi học" (`navigation.ts:16`); the lead still "Daily class reports". The rename caused Major 2. |
| Minor 8 header three lines, Install 36 px | **Not fixed** (lead's) | c5fam-home-1440 y 14-72 (three lines); every 390 image x 240-342 y 12-48 (36 px). `PWAInstallButton.tsx:91-96` unchanged. |
| Minor 9 role-null left read | Fixed | `Tuition.tsx:209`. |
| Minor 9 left bill older than twelve months | Open (note) | Still unreachable here; now also feeds new Minor 1. |
| Minor 9 "đây." widow | Fixed and seen | c5fam-reports-failnow-390 y 247-265. |
| Minor 9 preview | Mostly fixed | Home id, anchors, failnow fixed and rendered. New gaps: the all-left first screen, `LeftOwingNote` in place, 1280 blank, no dark mode. |
| R7 Minor 4 200 % zoom: no money in the first screen | **Not fixed** (status file renames it) | The status file calls it "shows the month twice" and changes the lead's words; the lead is still two lines (c5fam-linkleft-390 y 316-342), and `LeftOwingNote` adds three to four lines and a 44 px link above the figure for owing families (Minor 7). |
| R7 RetryNote `role="status"` around a button | Fixed | `ChildPageStates.tsx:104-106`. |
| R7 age line hold | Fixed (code) | `FamilyDashboard.tsx:568-573`; a ref written during render (Minor 8). Not capturable with the fixture (both children have a date of birth). |
| Carried: assistant over figures | **Open, seen three times** | c5fam-linkleft-390 (over the figure), c5fam-linkleft-nobill-390 (over the no-bill title's Vietnamese), c5fam-reports-failnow-390 (over a report line). `AssistantLauncher` untouched. |
| Carried: English browser tab titles, next lesson, `weekSentence` test, class-notes policy, cold-load name jump, four child-control designs | Open | Unchanged. |

The status file's code claims check out. Its preview claim "the state is in the first screen" is true for parts below the statement and false for the all-left states, whose point is the top of the page; its "R7 Minor 4" line describes a different problem from the one R7 raised.

## 4. New findings (most severe first)

**[Major] 1. The family home still tells a family whose children have all left that no child is linked, and offers no way to their bills**
- Evidence: the home reads only active children (`FamilyDashboard.tsx:437-439`, `.eq("is_active", true)`) and, with none, shows "No children are linked to this account yet · Tài khoản này chưa được liên kết với con nào" / "The school office links your account to your child. Tell the office your child's full name ... press Check again." (`:666-686`, `family.ts:43`, `:144`). Every family lands here after sign-in (`Index.tsx:51`, `Dashboard.tsx:27`). C5 taught Tuition to say "The children on this account have left the school. Their bills are below." (`Tuition.tsx:378-383`), so the two pages now contradict each other, and the home, the one the parent sees first, is the wrong one. From code; the preview has no all-left home.
- Why it matters: this is R8 Major 1's family (one settling a departed child's last bill), and the home is where it arrives. It reads a false statement, is sent to the office for nothing, and has no link to the bill; it must guess that "Tuition" in the menu holds what the home says does not exist.
- Fix: in `FamilyDashboard.tsx`, when `ready && children.length === 0`, ask the same question as Tuition (`useLeftChildren` with `monthsOffered(currentMonth)`, family login only) and decide with the same `emptyRosterState`: `pending` -> keep the skeleton; `allLeft` -> the `left.allLeft` sentence with one link "See their bills · Xem hóa đơn" to `/tuition` (or, for one child, `/tuition?student=<id>`, which already opens his bill); `unchecked` -> `left.allLeftUnchecked` with Try again; `noChildren` -> today's empty state. Count every child who has left for the "anyone linked" question (see Minor 1). A preview flag `c5fam-home&current=none`, and a case in `family-child-switch.test.mjs` if the decision moves into `childSelection.ts`.

**[Major] 2. "Class reports · Báo cáo buổi học" broke the phone's bottom bar on every family page**
- Evidence: C5 renamed `navCopy["family.reports"]` from "Reports / Báo cáo" to "Class reports / Báo cáo buổi học" (`navigation.ts:16`), and that key is also the bottom bar's label (`navSections.ts:312`, `place: "bar"`; `FamilyNav.tsx:252`). At 390 the item is about 78 px wide, so it wraps to "Class / reports / Báo cáo / buổi học"; the bar grows from 80 px (R8 `c4fam-tuition-390` y 765-845) to 116 px (every R9 390 image, y 729-845), and because every item is `flex-col justify-center` (`FamilyNav.tsx:245`) that item's icon sits about 18 px above the other four (y ~742-750 against ~760-768). On the reports page it is the current, bold item (c5fam-reports-failnow-390). DESIGN_SYSTEM s.15: "At most five items; labels are one short word and are always shown." (`docs/DESIGN_SYSTEM.md:516`). The status file lists the rename and not its effect.
- Why it matters: the bottom bar is on every family page on the phone, the device parents use (inside Zalo). It now costs 36 px of every screen (on a 667 px phone the bar is about a sixth of it) and looks broken where it was tidy.
- Fix: give the bar its own short label and keep the long name elsewhere: e.g. `"family.reports.bar": { en: "Reports", vi: "Báo cáo" }` used by `FamilyNav`'s phone bar only, while the desktop row, the header (`familyTitle.ts`), the More sheet and the tab keep "Class reports · Báo cáo buổi học". Also anchor the items to the top (`justify-start`) so a label that ever wraps cannot lift its icon. Files: `src/lib/copy/navigation.ts`, `src/lib/navSections.ts` (an optional `barCopy`), `src/components/family/FamilyNav.tsx`.

**[Minor] 1. Tuition still says "No children are linked" to an all-left family whose children have no bill with money in the last twelve months**
- Evidence: `emptyRosterState({ left, leftCount: leftKids.length })` (`Tuition.tsx:437`) counts only children kept by `leftChildrenWithBills` (a bill holding a charge or payment in the window), while the read already returns every child who has left (`useLeftChildren.ts:49-57`, `students`). A family whose children left over a year ago, or left without a charged month, gets `noChildren`: the office instructions. R8 Minor 9 (an older debt cannot be reached here) makes this the family that most needs the office, but not for the reason given.
- Fix: decide "is anyone linked" from `leftQuery.data.students.length`; a new state `allLeftNoBills`: "The children on this account have left the school. There is no bill from the last twelve months here; for an older bill, ask the school office. · ..." (copy in `family.ts`, `draft: true`); a test case with `students: [huy]`, `bills: []`.

**[Minor] 2. One failed read, two failure notes and two Try again buttons**
- Evidence: with an empty roster, a failed left read and a session that knew a left child (`leftKnownFor`), the body is the `unchecked` RetryNote ("We could not check this account's children just now ...", `Tuition.tsx:442-447`) and the frame adds the left part's own RetryNote ("We could not check the bills of children who have left just now.", `:405-410`, `LeftChildren.tsx:105-112`). Both retry the same query. From code (`&current=none&left=fail&known=1` was not shot).
- Fix: in `frame`, do not render the left part's failure when the body already says it (`!(emptyRoster && leftReadFailedKnown)`), or pass `readFailed` only when a child is on screen.

**[Minor] 3. "See the list" hides the part's heading under the sticky header and leaves focus on the link**
- Evidence: `LeftChildren.tsx:74-85` calls `target.scrollIntoView({ block: "start" })`; `Section` sets no scroll margin (`aurelia/Section.tsx:35-39`), and the sticky header is about 61 px on a phone and about 146 px from md (`Layout.tsx:229`). The preview had to add `scrollMarginTop = "96px"; // under the sticky header` to its own anchors (`c5fam.ts:49`). Focus stays on the link, so a keyboard or screen-reader user is not taken to the list.
- Fix: give the part `scroll-mt-[calc(var(--hec-sticky-top,9rem)+1rem)]` (or a shared `scroll-mt` token for anchored sections), and after the jump focus its heading (`tabIndex={-1}`, as `goToPageTop` does for the h1). File: `LeftChildren.tsx` (and `Section` if the token goes there).

**[Minor] 4. The no-bill month names the child four times in one screen**
- Evidence: c5fam-linkleft-nobill-390: tab "Lê Gia Huy" (y 233), h1 (y 375), "Lê Gia Huy has left the school." (y 438), "Lê Gia Huy had no lessons in August 2026, so there is no bill" (y 620-665), and the Vietnamese repeats it twice more.
- Fix: the empty state's title without the name ("No lessons in {month}, so there is no bill · Không có buổi học nào trong tháng {month}, nên không có hóa đơn"); the h1 already names the child. File: `familyTuition.ts` `tuition.noBill.title`, `Tuition.tsx:553`.

**[Minor] 5. The all-left page keeps a month picker that changes nothing on screen**
- Evidence: the header always renders `MonthPicker` (`Tuition.tsx:338-340`); with no child shown (`allLeft`, several left children) the page has no statement, and a month only widens the left read's window when it is older than twelve months (`monthsOffered`, `childSelection.ts:229-235`). From code; the top of this state was scrolled out of the shot.
- Fix: render the picker only when a child is shown (`studentId`), so the all-left page opens on the title, the sentence and the list.

**[Minor] 6. The lesson list's state words do not line up**
- Evidence: c5fam-lessons-390: the badge starts at x 172 after "2 Dec 2026" and at x 181 after "11 Dec 2026"; the dates are of different widths and the badge follows them (`Tuition.tsx:745-751`, `flex-wrap ... gap-x-3`). First time the list was rendered.
- Fix: put the date in a fixed-width cell (`w-[6.5rem] shrink-0 tabular-nums`, or a `grid grid-cols-[6.5rem_1fr_auto]` row) so the states form a column, wrapping under the date only when the row cannot hold them.

**[Minor] 7. 200 % zoom: the first screen still holds no money** (R7 Minor 4, still open)
- Evidence: the lead now says "Tuition statement · Bảng kê học phí" but is still two lines (c5fam-linkleft-390 y 316-342); at 640 CSS px the sticky header, menu row, picker, tabs (now possibly two rows with a left child, y 160-270 at 390), lead and h1 come before "To pay now", and for a family with a left child owing, `LeftOwingNote` adds its two-language sentence and a 44 px link above the figure.
- Fix: one line for the lead (Vietnamese on the same line in caption weight, or no lead when the header says "Tuition"), and `LeftOwingNote` on one line plus the link at `sm` and below. Re-shoot at 640 px.

**[Minor] 8. Smaller points**
- `FamilyDashboard.tsx:572` writes a ref during render (`reserveHeld.current = true`); harmless here (it only ever becomes true) but against React's render purity. Set it in an effect, or derive it with `useState` once the tabs have rendered with the line held.
- The new test "the only child who has left is chosen on its own when the roster is empty" passes the id explicitly to `resolveChild` (`family-child-switch.test.mjs`, last case); the page's own choice (`soleLeftId`, `Tuition.tsx:240`) and `allLeft` (`:269`) are untested. Move both into `childSelection.ts` and test them.
- The points picker's words live in `familyTuition.ts` as `period.*` (`PeriodPicker.tsx:30`): a leaderboard component reading the tuition copy file. Put them in `family.ts` or a `leaderboard` copy file.
- `left.owingMany` says "Bills for {n} children ..." in English and "Còn {n} hóa đơn ..." (n bills) in Vietnamese; `n` counts children (`LeftChildren.tsx:66`). For the Vietnamese reader with the other drafts.
- "See the bill · Xem hóa đơn" names no child (`LeftChildren.tsx:71`); in a screen reader's list of links it says nothing. Add the name for screen readers (`sr-only` "{name}'s").
- In the all-left case with one child the part below repeats the child on screen as a link to itself, with only `aria-current` to say so (c5fam-allleft-owing-390 y 380-600). Leave it out when it would list only the child shown, or mark it "Shown above · Đang xem" visibly.
- Preview: shoot the all-left states at the top (`&at=` unset, no scroll), `LeftOwingNote` in place (`&left=owing&at=` none), the home with no current child, the switcher's failed state on Homework, and any dark-mode frame; the 1280 left frame must be re-shot.

## 5. What would raise each score to its bar

- **Tuition (90, now 86.0):** Minors 1 and 2 (Functional 5); Minor 7 and Minor 5 (Hierarchy 5); Minors 4 and 6 (Visual 5); the assistant given a gutter or docked below `sm` and Major 2 (Responsive 5); Minor 3 and per-child browser tab titles (Accessibility 5). Any two of these groups reach 90.
- **Reports (90, now 87.4):** Major 2 (Visual 5), the assistant (Responsive 5), the lead renamed to the menu's name (Consistency 5).
- **Navigation (90, now 84.0):** Major 2 (Visual back to 4, Responsive 5 with a 44 px Install), then the header on two lines and bilingual tab titles (Visual 5, Accessibility 5).
- **Home (95, now 79.4) and portrait (95, now 89.0):** Major 1 (Functional 4, Navigation 5), Major 2 (Responsive 5), a next-lesson line, the `weekSentence` test, the `Section` eyebrow slot, the picker's month list in Vietnamese, the class-notes policy (owner), and a dark-mode shot.

## 6. What is genuinely good and must not be lost

- "Who is linked" for Tuition is one pure, tested rule (`emptyRosterState`) with an honest state for each answer, including "could not check" instead of "no children".
- A left child's link names the child only, and the page chooses that child's own newest money month: the address stays truthful and the siblings' month is not dragged along. Seen.
- The no-bill month reads calculate-tuition's own `noBill` (as given, never inferred) and drops the download: the page no longer offers a PDF of a bill that does not exist. Seen.
- The left child's tab says "Has left" in both languages, in the place a current child's age sits, so the row itself says who is not studying now. Seen.
- Money discipline unchanged: every figure is calculate-tuition's through `formatVND`; "still to pay" for a left child is words from the newest bill's trigger-kept `carry_out_debt`, never an amount.
- The failure-note rule (only for a family known to have a child who left) keeps an alarming heading away from the many families it would mean nothing to.

## 7. Could not judge

- The first screen of every all-left state (both shots scrolled past it), `LeftOwingNote` in place, the all-left failed state, the left part at 1280 (blank capture), and the Major 1 home state (no fixture).
- Dark mode of any family page; three or more children at 375; 200 % zoom (not re-shot).
- "Scheduled · Đã lên lịch" on 16-25 Oct 2026 in Huy's October statement (c5fam-allleft-owing-390 y 129-293) is the made-up data: the fixture reuses December's lessons for October with `held: false`; calculate-tuition never sends "Scheduled" in `sessionDetails` (`index.ts:389-395`).
- How many live families have only children who have left, and how many of those have no bill with money in twelve months (the reach of Major 1 and Minor 1).
- Vietnamese quality of the new drafts (all `draft: true`; one mismatch noted in Minor 8).
- Motion: from code only.
