# R8-FAMILY: independent review of the family portal after C4 FAM

Reviewer: independent, read-only; built none of this and wrote none of the earlier reviews. Code read at HEAD `7fa2d612` (main; code `b1a6ee8e`, deployed abdbffd0). Round read with `git diff bcd9a8f0^1 bcd9a8f0` (the C4 FAM merge, commits `29b6f442..7f2f1fb6`: `FamilyNav.tsx`, `childSelection.ts`, NEW `family/familyTitle.ts`, `tuition/{LeftChildren,useLeftChildren}`, `tuitionLessonMarks.ts`, `InvoiceDownloadButton.tsx`, `leaderboard/PeriodPicker.tsx`, `lib/copy/{family,familyTuition}.ts`, `pages/Tuition.tsx`, `Layout.tsx` (one line), preview `screens/c4fam.ts`, `family-child-switch.test.mjs`), the lead's `e2a7d72f` (Tuition: a left child's link waits while the role loads), and the shell commits `4d6966a4` (Install themed) and `356659b1` (header and menu held to the 72rem page column; Install keeps its natural height in the header). Also read: `ChildPageStates.tsx`, `SiblingLinks.tsx`, `ProfileSwitcher.tsx`, `useFamilyRoster.ts`, `useShellQueries.ts`, `useAuth.tsx`, `lib/breadcrumbs.ts` (`pageTitle`), `navSections.ts` (`FAMILY_NAV`, `linkActive`), `calculate-tuition/index.ts:360-397` (`sessionDetails`), `index.css:1940-1954` (reduced motion), the preview fixtures (`screens/c4fam.ts`, `fixtures.ts:602-624`, `fakeSupabase.ts:162`) and the shot list `aurelia-cont-scratch/r8-shots.txt`. Nothing was run. The status file `status/C4-FAM.md` was checked claim by claim.

**Motion judged from code, not seen.**

## What the R8 screenshots can and cannot show

Every image below was opened. Made-up data, reduced motion forced, one viewport each; 390 = phone frame x 65-455.

- `c4fam-tuition-390`, `c4fam-tuition-owing-390` (`&left=owing`) and `c4fam-tuition-free-390` (`&free=1`) are **byte-identical** (md5 `c260096b...`). The left part and the lesson list are below the first viewport; the three shots show the same top of Khôi's statement.
- `c4fam-tuition-1280` and `c4fam-tuition-bills-1280` (`&bill=due&bill2=overdue`, the stand-in for R7's "two owing") are **byte-identical** (md5 `ac861d40...`): the page shows one child at a time, so the second child's overdue state is not on screen.
- `fam-home-1440` is **not a family screen**. It was shot with `screen=family-home`, which no preview screen defines (`grep -rn family-home preview/` finds nothing; the family home is `screen=family`). The image is a student home for "(admin)" with a tour dialog ("Welcome, (admin)", menu Home / Homework / Learn / Make / Class / Me / Grown-ups). The shell alignment on the family home is therefore unseen.
- `c4fam-reports-failnow-390` shows the ordinary live page (sibling links, no RetryNote). The status file says it shows "the RetryNote / the switcher's failed state". The second half cannot happen by the code: the header switcher's failed state requires `!drawsOwnChildControl(pathname, role)` (`ProfileSwitcher.tsx:83`), and `drawsOwnChildControl("/student/lesson-reports", "family")` is true (`childSelection.ts:58`). Why the RetryNote did not appear I could not determine from code (the fixture pushes `families` into the cached db's `fail` list and invalidates the shell root after 0.6 s); either way it is not rendered, for the third round running.
- `c4fam-tuition-linkleft-390` is the one new state rendered: Lê Gia Huy, but for **December** (the fixture's `&link=left` sets `student` and no month), "No tuition charged for December 2026 / There is no charge on the bill for this month". The status file's "Lê Gia Huy's bill under his name" is not what the shot shows; it does show the left child's name, note and tab.

So of the eight R8 family images, two show something new (linkleft, and the absence of "Viewing:" at 1280); FM2's rows, the free place, `&marks=fail`, the left part's failure state, the PeriodPicker, the family home and every dark state are judged from code only.

## 1. Verdict

| Interface | R7 | R8 | Bar | Result |
|---|---|---|---|---|
| Family home (`FamilyDashboard.tsx`) | 80.0 | **82.4** | 95 | NEEDS REFINEMENT (floor met) |
| The child's learning portrait (`ChildPortrait.tsx`, `AttendanceStrip.tsx`, its PeriodPicker) | 85.0 (its table sums to 86.0) | **89.0** | 95 | NEEDS REFINEMENT (floor met) |
| Family tuition statement (`Tuition.tsx` `ChildTuition` and its parts) | 83.0 | **83.0** | 90 | NEEDS REFINEMENT (floor met) |
| Class reports and the sibling switch (`StudentLessonReports.tsx`) | 87.4 | **87.4** | 90 | NEEDS REFINEMENT (floor met) |
| Family navigation (switcher, picker, menu, header, Install) | 79.0 | **88.0** | 90 | NEEDS REFINEMENT (floor now met) |

C4 FAM closed both R7 Majors in code, and the shell is the big winner: "Viewing:" steps aside wherever the page names its own child (seen at 1280), the header says the page's name in both languages with the menu's words, and the family's PeriodPicker is 44 px and bilingual. The neutral "Children who have left" part, the per-child "Still to pay / Nothing left to pay", the Vietnamese "Đã diễn ra", the free-place fix and the jump-to-top after following a left child are all correct in code.

Tuition does not move. Its R7 deductions were all at 4 and each category still holds a real problem, three of them found this round in the left-children path that C3 built and C4 reworked: a family whose children have ALL left is told "No children are linked to this account yet" and sent to the office, above the bill it still owes (new Major 1); following a left child moves the whole page to that child's old month and the tabs back keep it; a left child's month with no bill says "the bill" and offers it for download. None of Tuition's new states were rendered either, so nothing there could be confirmed on sight. No Blocker.

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`; no change to the file this round)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Unchanged page. The header at md+ is now three stacked lines: title, its Vietnamese and "Happy English Club" in the same caption style (`Layout.tsx:235-239`; seen on c4fam-tuition-1280 y 14-72), so the Vietnamese name and the brand read as one two-line subtitle. Install is themed now (`PWAInstallButton.tsx:94`). |
| Information hierarchy and usability | 15 | 4 | 12 | Still no next lesson (R4 Minor 10). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | Unchanged; no `weekSentence` test. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row still opens `/student/assignments` without the child. |
| Responsive behaviour | 8 | 4 | 6.4 | Age-line shrink (R7 Minor 6) not done. 3+ children at 375 not captured. |
| Accessibility | 7 | 5 | 7 | R7's cited item fixed in code: the family's PeriodPicker is 44 px with Vietnamese words and labels (`PeriodPicker.tsx:59`, `:93`, `:100`, `:108-111`). Not seen. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | R7's cited item fixed: the header says "Home / Trang chủ" with the menu's own words (`familyTitle.ts`, `Layout.tsx:141`). |
| **Total** | | | **82.4** | Bar 95: not met. The 1440 shot is a student screen, so nothing of this page was seen this round. |

### (2) The child's learning portrait (`portrait/ChildPortrait.tsx`, `AttendanceStrip.tsx`, the points dialog's PeriodPicker)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Unchanged. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged (carry warmed; nothing new moves). |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row without the child (carried). |
| Responsive behaviour | 8 | 5 | 8 | R7's only cited item, PeriodPicker 36 px, fixed for a family login (`PeriodPicker.tsx:93`). Four two-line buttons fit 327 px of a phone dialog by estimate; not seen. |
| Accessibility | 7 | 5 | 7 | PeriodPicker words and both labels bilingual for a family. |
| Performance (from code) | 5 | 4 | 4 | The reports chunk is still fetched on every home visit. |
| Design consistency | 5 | 4 | 4 | Eyebrow still outside `Section`; the picker's radios are bilingual but its month/week list stays English ("December 2026"), and its Vietnamese is hard-coded outside the copy files (Minor 6). |
| **Total** | | | **89.0** | Bar 95: not met. (R7's portrait table adds up to 86.0, not the 85.0 it printed; +3.0 this round is Responsive and Accessibility.) |

### (3) Family tuition statement (`pages/Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`, `tuition/{LeftChildren,useLeftChildren,useLessonMarks}`, `tuitionLessonMarks.ts`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | "Viewing:" gone from the row at 1280 (c4fam-tuition-1280 y 88-145; R7 x 1124-1264 y 80-118). But a left child's tab draws its brass "current" rule about 14 px above the row's line, because it has no age line and the link does not fill its row (c4fam-tuition-linkleft-390 x 314-390 y 195 against the line at y 209; Minor 3). |
| Information hierarchy and usability | 15 | 4 | 12 | A left child's "Still to pay" is now said (code), but only at the very bottom, below the whole statement and lesson list (R7 fix (c) not done; Minor 4). 200 % zoom unchanged (R7 Minor 4). |
| Animation and interaction (from code) | 15 | 5 | 15 | Following a left child jumps to the top instantly and focuses the h1 (`LeftChildren.tsx:36-45`; `index.css:1954` keeps scroll instant under reduced motion); nothing moves money. |
| Functional completeness | 15 | 4 | 12 | R7 Minors 1 and 2 and Major 2's wording fixed. New: a family whose children have all left is told no child is linked (Major 1); a left child's month with no bill reads "There is no charge on the bill" and offers its download (Minor 2); the left part's failure note is shown to every family whose read failed, most of whom never had a child leave (Minor 5). |
| Navigation and discoverability | 10 | 4 | 8 | Major 1 of R7 fixed (header no longer names another child) and R7 Minor 3 fixed. But following a left child moves the page to that child's month and the tabs back to a current child keep it (Minor 1). |
| Responsive behaviour | 8 | 4 | 6.4 | The assistant button still sits over the right-hand column on the phone (c4fam-tuition-390 x 392-440 y 698-745 beside the download button; R7 otherlink over "2.100.000 đ"). |
| Accessibility | 7 | 4 | 5.6 | Focus after a left-child switch fixed. Browser tab still "Tuition · Happy English Club" for every child (`Layout.tsx:148`). |
| Performance (from code) | 5 | 4 | 4 | Left read gated to a family login (`Tuition.tsx:217`), still three sequential reads per visit. |
| Design consistency | 5 | 4 | 4 | "Download invoice · Tải hóa đơn" (c4fam-tuition-390 y 737-781), but the flow's toasts stay English, title case, and the error toast prints the raw error (Minor 6). |
| **Total** | | | **83.0** | Bar 90: not met. Floor met. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | "Viewing:" gone (route rule; not shot at 1280 this round). The description leaves "đây." alone on its last line (c4fam-reports-failnow-390 y 354; same in R7 fam-reports-390), a widow the brief names. |
| Information hierarchy and usability | 15 | 4 | 12 | First report at y 405 on the phone. Two names on screen (header and menu "Reports · Báo cáo", lead "Daily class reports · Báo cáo buổi học hằng ngày") and a third in the browser tab ("Class reports", `StudentLessonReports.tsx:192`) (Minor 7). |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Quiz -> Homework names the child only through the header switcher (carried). |
| Responsive behaviour | 8 | 4 | 6.4 | Assistant over "Achieved · Đã đạt" (c4fam-reports-failnow-390 x 392-440 y 698-745). |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Header now bilingual and equal to the menu; the page's own lead still a different name. |
| **Total** | | | **87.4** | Bar 90: not met. Floor met. |

### (5) Family navigation (`FamilyNav.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `Layout.tsx` family branch, NEW `familyTitle.ts`, `PWAInstallButton.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Install now takes the theme (white surface, line border: c4fam-tuition-390 x 240-342 y 12-48; R7 grey slab). Header three lines at md+ with the Vietnamese name and the brand styled alike (Minor 8). |
| Information hierarchy and usability | 15 | 5 | 15 | R7's cited item fixed and seen: no "Viewing:" beside the page's own links at 1280 (c4fam-tuition-1280 nav row y 88-145). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | R7 Major 1 fixed by a route rule, not a page special case (`FamilyNav.tsx:73`), so the row (`:175`) and the More sheet with its switch hint (`:192-200`) both step aside. The switcher's failed state is correct in code but still never rendered. |
| Navigation and discoverability | 10 | 5 | 10 | Header and More sheet no longer contradict the page. |
| Responsive behaviour | 8 | 4 | 6.4 | Assistant over figures (carried). The header Install control is 36 px tall on the phone (c4fam-tuition-390 y 12-48; `356659b1` keeps the 44 px minimum for the sidebar only, `PWAInstallButton.tsx:94` vs `:100`). |
| Accessibility | 7 | 4 | 5.6 | Same 36 px Install target; browser tab titles stay English while the header is bilingual (`Layout.tsx:148`). |
| Performance (from code) | 5 | 4 | 4 | `useViewingName` still queries on pages where it now returns null (shared cache; no extra request). |
| Design consistency | 5 | 4 | 4 | Was 3: header titles now bilingual with the menu's words. Child controls still four designs (header dropdown, home tabs, sibling links, the left-children list). |
| **Total** | | | **88.0** | Bar 90: not met. Floor met (was not). |

## 3. R7 findings: status

| R7 finding | State | Evidence |
|---|---|---|
| Major 1 "Viewing:" names another child over a left child's bill | **Fixed** (code; seen at 1280 on the default state) | `FamilyNav.tsx:73` returns null where `drawsOwnChildControl` (home, Tuition, a family's reports); row `:175`, More sheet and hint `:192-200`. c4fam-tuition-1280 has no "Viewing:" (R7 x 1124-1264 y 80-118). The left state at 1280 and the More sheet were not shot, but the rule depends only on the route. |
| Major 2 "Children who have left" says a bill "still holds a charge" | **Fixed in code, not seen; fix (c) not done** | Neutral title line and "Why?" text (`family.ts:251`, `:261`); per child "Still to pay · Còn phải đóng" (warn, with its word) / "Nothing left to pay · Đã đóng đủ" / "Could not be checked just now", from the NEWEST bill's trigger-maintained `carry_out_debt` (`childSelection.ts:281-291`, `useLeftChildren.ts:49`), never an amount; owing first (`:293-295`); a null column is never "clear" (`owingFromCarry`, test cases). Rows below the first viewport in every R8 shot. R7's (c), the line above the current child's figure, is not done (new Minor 4). |
| Minor 1 "Đã học" | Fixed (code) | `familyTuition.ts:83` "Đã diễn ra", the note `:92` matches the home's word. |
| Minor 2 free place "could not be checked" | Fixed (code) | `tuitionLessonMarks.ts:75-77` `taught()` (billed or free) in `sentAsPresent`, `lessonsOf`; matches `calculate-tuition/index.ts:389` (free lessons with a mark are lines). Test case added. Not seen (`&free=1` shot identical to default). |
| Minor 3 left child leaves the parent at the bottom | Fixed (code) | `LeftChildren.tsx:36-45`: plain click -> `scrollTo(top, auto)`, then focus on `main h1` (`tabIndex=-1`). Instant under reduced motion (`index.css:1954`). Mutates a React-owned node's `tabIndex` from a sibling component (R7 asked for a ref through `ChildHeading`); works. |
| Minor 4 200 % zoom first screen holds no money | Open, slightly worse | Not done (status file). At 640 CSS px the `sm` header now adds the Vietnamese title line (`Layout.tsx:232-237`), so the identity block above the figure is ~16 px taller. Not captured. |
| Minor 5 three names on the reports page | Partly | Header = menu = "Reports · Báo cáo" (`familyTitle.ts`); lead "Daily class reports" and the browser tab "Class reports" differ (new Minor 7). |
| Minor 6 age line hold | Open | `FamilyDashboard.tsx` unchanged. |
| Minor 6 left read for a child's own login | Fixed | `Tuition.tsx:217` `leftEnabled = live && role === "family"`; others get `ready, []`. Lead `e2a7d72f` adds `pending` while auth loads (`:234-235`), correct: `useAuth` clears `loading` only with the role (`useAuth.tsx:70`, `:88`). |
| Minor 6 RetryNote `role="status"` around a button | Open | `ChildPageStates.tsx:104-105`. |
| Minor 6 PREVIEW_SCREENS lists `&marks=` / `&left=` | Fixed | `PREVIEW_SCREENS.md:35-36`. |
| Minor 6 R8 needs link=left at 390 and 1280 scrolled, marks=fail, failafter after 32 s | Mostly not met | Only `&link=left` at 390, top of page, current month. No scroll anchors used, no `&marks=fail`, no 1280 left state; failnow did not fail. |
| R6 carried: header titles English | Fixed (code; seen at 1280) | "Tuition / Học phí" under the logo (c4fam-tuition-1280 y 14-50). |
| R6 carried: "Download Invoice" English | Partly | Button bilingual, sentence case (c4fam-tuition-390 y 737-781); toasts and dialog close stay English (Minor 6). |
| R6 carried: PeriodPicker 36 px English | Fixed for a family (code) | `PeriodPicker.tsx:59`, `:93`, `:100`; not seen. |
| R6 carried: Install native slab | Partly | Themed (`PWAInstallButton.tsx:13-21`, `:94`); still the browser's English word and a 36 px target in the phone header (Minor 8). |
| R6 carried: assistant over figures | Open | Not in any C4 diff (`AssistantLauncher.tsx` untouched since R7). |
| R6 carried: cold-load name jump, weekSentence test, next lesson, class-notes policy | Open | Unchanged. |

The status file's code claims check out. Its preview claims do not: `&link=left` does not show "his bill" (it opens the current month, no bill), `&roster=failnow` cannot show the switcher's failed state on the reports page and did not show the RetryNote, and the two-owing stand-in shows one child.

## 4. New findings (most severe first)

**[Major] 1. A family whose children have all left is told "No children are linked to this account yet" and sent to the office, above the bill it still owes**
- Evidence: with no current child the roster answers `ready, []`; `resolveChild` returns `none`, and `ChildTuition` renders the home's empty state for an UNLINKED account: "No children are linked to this account yet" / "Tài khoản này chưa được liên kết với con nào", "The school office links your account to your child. Tell the office your child's full name ... When they have linked it, press Check again." with a Check again button (`Tuition.tsx:407-423`; copy `family.ts:43`, `:144`). The frame then appends "Children who have left" below it whenever the left read finds a child (`Tuition.tsx:378-385`), so the same screen says no child is linked and, underneath, "Lê Gia Huy · Bill for September 2026 · Still to pay". Nothing stops the family reaching the page: `ProfilePicker` steps aside for zero children (`ProfilePicker.tsx:106-107`) and Tuition stays in the menu. Present since C3; C4 reworked the part without catching it. From code; the preview has no screen with only left children.
- Why it matters: this is the family most likely to open Tuition: one settling a departed child's last bill. Its first sentence is false (the child is linked; they left), it tells the parent to contact the office for nothing, and the answer to "do I owe anything?" sits below that instruction. Brief s.3: a statement the data does not support, on the money page.
- Fix: in `Tuition.tsx`, when `live && kids.length === 0` and the left read is `ready` with children, do not show `home.noChildren`; show one line "Your children on this account have left the school. Their bills are below. · Các con trong tài khoản này đã nghỉ học. Hóa đơn của các con ở bên dưới." and, when exactly one left child is listed, open that child's newest money month directly (the same address the row builds). Keep `home.noChildren` for `left` ready with nobody, and hold the page as waiting while the left read is pending for a roster of zero (as `resolveChild` already does for a link). Copy in `src/lib/copy/family.ts`; a case in `family-child-switch.test.mjs` (roster `[]`, left `[huy]`); a preview flag `c4fam-tuition&current=none`.

**[Minor] 1. Following a left child moves the whole statement to that child's month, and the tabs back keep it**
- Evidence: the row's link sets `month` to the left child's newest money month (`LeftChildren.tsx:23-29`, `:91`); the sibling links keep every other parameter when they swap the child (`SiblingLinks.tsx:72`, `searchWithChild`). So: Khôi's December statement -> tap "Lê Gia Huy · Bill for September 2026" -> tap "Lê Minh Khôi" -> Khôi's SEPTEMBER statement. From code.
- Why it matters: a parent returning to a current child sees an old month's "To pay now" (or "Nothing to pay · Paid" for a settled month) on the money page, believing it is this month's. The month is printed in the picker and the lead, so nothing is false; it is a trap.
- Fix: let the left child's page choose its own month instead of writing one into the address: the row links `?student=<id>` only, and `ChildTuition` shows a left child's newest money month when the address names no month (`leftKid.months[0]`). Then the tabs back land on the current month, and an address naming a left child with no month (R8's `&link=left` shot) opens his bill rather than an empty December. Files: `LeftChildren.tsx`, `Tuition.tsx`; a test case for the month a left child opens on.

**[Minor] 2. A left child's month with no bill says "the bill" and offers to download it**
- Evidence: c4fam-tuition-linkleft-390 y 555-660: "No tuition charged for December 2026 / There is no charge on the bill for this month", and the `documents` section ("Bill for December 2026" + "Download invoice") follows in the same branch (`Tuition.tsx:503-529`). For a child with no enrolment in the month calculate-tuition saves no bill (AGENTS.md "Who is in a month's lists": `noBill`, `invoiceSaved: false`), and the page never reads either flag (`grep noBill|invoiceSaved src/` finds only admin and guard code). The month picker offers eleven such months on every left child's page.
- Why it matters: the page asserts a bill the school never made and offers a PDF of it.
- Fix: when the answer says `noBill` (or `invoiceSaved === false`) and the child is a left child, say "{name} had no lessons in {month}, so there is no bill. · ..." (keep the `openEarlier` line when `carryOutDebt > 0`) and drop the documents section. Pass `noBill` through `useStudentMonthFinance`. Files: `Tuition.tsx`, `src/lib/copy/familyTuition.ts`.

**[Minor] 3. A left child's tab draws its "current" rule above the row's line**
- Evidence: c4fam-tuition-linkleft-390: "Lê Gia Huy" sits at y 175 with its brass rule at y 195, while the row's line is at y 209 (Khôi's rule sits on the line in c4fam-tuition-390 y 207-209). The left child is given no date of birth (`Tuition.tsx:313`), so its link has one line; the `ul` stretches the `li` but the link inside is not full height (`SiblingLinks.tsx:64`, rule `absolute bottom-0` at `:61`). Same for any child without a date of birth beside one with.
- Fix: make the link fill its item (`li` `flex`, link `h-full` / `self-stretch`), and give the left child's tab its second line "Has left · Đã nghỉ học" instead of an age, so the row also says which child is not studying now. File: `SiblingLinks.tsx` (an optional `note` per kid), `Tuition.tsx:313`.

**[Minor] 4. A left child's "Still to pay" is only at the bottom of another child's statement** (R7 Major 2 fix (c), not done)
- Evidence: the part renders after the statement, the download and the lesson list (`Tuition.tsx:378-385`); on a phone that is two to three screens below "To pay now". Not captured.
- Fix: as R7 wrote: when any left child is `owing`, one line under the current child's name, "A bill for {name}, who has left, is still to pay · Xem hóa đơn", linking to the part (`#left-children`) or straight to the bill. Files: `Tuition.tsx`, `family.ts`.

**[Minor] 5. The left part's failure note appears for every family, including those that never had a child leave**
- Evidence: C4 shows the part whenever the read fails (`Tuition.tsx:378`, `LeftChildren.tsx:63-71`): heading "Children who have left · Các con đã nghỉ học" and "We could not check for children who have left, so nothing is said about them." (`family.ts:265`). R7 had accepted silence here; the change was not asked for.
- Why it matters: for the great majority of families the heading itself is news ("which child has left?"), at the bottom of their bill, on a read that failed.
- Fix: show the failure only when this session already knew of a left child (keep the last good answer as `useFamilyRoster` keeps the roster), else stay silent; and drop "so nothing is said about them". Files: `Tuition.tsx`, `useLeftChildren.ts`, `family.ts`.

**[Minor] 6. Bilingual by hand, outside the copy files**
- Evidence: the new Vietnamese in `PeriodPicker.tsx:35-40`, `:78`, `:108-111` and `InvoiceDownloadButton.tsx:94`, `:105`, `:108` is hard-coded, so it carries no `draft: true` and escapes the Vietnamese reviewer's list (the status file asks only for four `family.ts` words to be read). "Mọi lúc" for the "All time" filter reads as "at any time"; "Tất cả" is the usual word. The download flow's toasts stay English and title case ("Invoice downloaded", "Invoice Loaded" / "Ready to print or save as PDF", "Error loading invoice" with the raw `error.message`, `InvoiceDownloadButton.tsx:45`, `:50-51`, `:55-58`), and the picker's month list is English ("December 2026").
- Fix: move these strings to `src/lib/copy/*` with `draft: true`; give the toasts bilingual words through the same `bilingual` prop and a plain-language error ("The bill could not be made just now. · Chưa tạo được hóa đơn."); `vi: "Tất cả"`.

**[Minor] 7. The class reports page still has two names on screen and a third in the tab**
- Evidence: header and menu "Reports · Báo cáo" (`familyTitle.ts`), lead "Daily class reports · Báo cáo buổi học hằng ngày" (`StudentLessonReports.tsx:201`, `studentLessons.ts:47`), browser tab "Class reports · Happy English Club" (`StudentLessonReports.tsx:192`, `Layout.tsx:148`). The family's More menu also has "Exam reports", so a bare "Reports" is the less clear of the two.
- Fix: one name, "Class reports · Báo cáo buổi học", in `navCopy["family.reports"]`, the lead, and the Layout title. Files: `src/lib/copy/navigation.ts`, `studentLessons.ts`, `StudentLessonReports.tsx`.

**[Minor] 8. The family header: three lines and a 36 px Install**
- Evidence: c4fam-tuition-1280 y 14-72: "Tuition" / "Học phí" / "Happy English Club", the last two in the same caption size and colour (`Layout.tsx:237`, `:239`), header 68 -> 88 px, so the sticky block is 146 px of a 900 px window on every family page. The phone header's Install is 102 x 36 (c4fam-tuition-390 x 240-342 y 12-48): `356659b1` gave the 44 px minimum to the sidebar only (`PWAInstallButton.tsx:94` vs `:100`), and the 44 px wrapper is not the tap target.
- Fix: put the Vietnamese on the title's line ("Tuition · Học phí", caption weight for the Vietnamese) and drop the brand line for families (the logo says it); give the header `<install>` `minHeight: 44px` too. Files: `Layout.tsx`, `PWAInstallButton.tsx` (shell: lead).

**[Minor] 9. Smaller points**
- Tuition's left read is off for a login whose role read failed (`leftEnabled = live && role === "family"`, `Tuition.tsx:217`), while the reports page takes the family rule for `role === null` (`StudentLessonReports.tsx:68`); a token refresh whose role read fails (`useAuth.tsx:66-71`) makes an open left child's page fall back to a current child and rewrites the address. Use `role === "family" || (!authLoading && role == null)`.
- A left child whose last bill is older than twelve months is never listed, so a debt on it cannot be reached here. The line "Their bills from the last twelve months" is honest; the office is the route. Note only.
- The reports description leaves "đây." alone on its line at 390 (c4fam-reports-failnow-390 y 354): `text-pretty` on `ChildHeading`'s description wrapper (`ChildPageStates.tsx:50`), as the RetryNote already has.
- Preview: `screen=family-home` is not a screen (use `screen=family`); `&link=left` should name a month or follow Minor 1's fix; capture `#left-children` and `#tuition-lessons` (the fixtures have the anchors), `&left=fail`, `&marks=fail`, and the all-left state once Major 1 has a fixture; drop the "switcher's failed state" claim for the reports page and capture it on Homework (`/student/assignments`) instead.

## 5. What would raise each score to its bar

- **Tuition (90, now 83):** Major 1 and Minors 1-2 (Functional 5, Navigation 5); Minor 4 (the left child's "Still to pay" near the figure) and R7 Minor 4 (200 %) (Hierarchy 5); Minor 3 (Visual 5); the assistant given a right gutter or docked below `sm` (Responsive 5); bilingual toasts (Consistency 5). Then shots of `#left-children`, `#tuition-lessons`, `&link=left` at 1280 and the all-left family to confirm.
- **Reports (90, now 87.4):** the assistant overlap (Responsive 5), one bilingual name in all four places and the widow (Visual 5, Consistency 5).
- **Navigation (90, now 88):** a 44 px header Install and the header on two lines (Accessibility 5, Visual 5) gets it there; English browser tab titles and the four child controls remain for 95.
- **Home and portrait (95):** all of the above plus a next-lesson line (needs a read), the `weekSentence` test, the `Section` eyebrow slot, the age-line hold, the picker's month list in Vietnamese, the class-notes policy (owner), a carry seen landing in a real browser, and a family home shot at all.

## 6. What is genuinely good and must not be lost

- "Viewing:" is decided by the same route rule that hides the header switcher (`drawsOwnChildControl`), not by a Tuition special case: one rule says where the page names its own child, and both shell elements obey it.
- The left part says whether anything is owed from the trigger-maintained `carry_out_debt` of the NEWEST bill (read, never computed, no amount), a null column is "could not be checked" and never "nothing to pay", and owing children come first. The test holds the newest-bill rule.
- The free-place and "Đã diễn ra" fixes are minimal and tested; prices, order and the function's figures are untouched. Money discipline unchanged: every figure is calculate-tuition's through `formatVND`, nothing summed, nothing animated.
- The jump after following a left child is instant (no motion to switch off) and lands focus on the child's name; the lead's `e2a7d72f` closes the auth-loading race that would have replaced a left child's link.
- The header's family title is the menu's own copy (`familyTitle.ts`, pure), so the two can no longer drift.

## 7. Could not judge

- Every C4 state below the first viewport or outside the default: the left rows and badges, the failure note, the free place, `&marks=fail|pending`, the left child at 1280, the More sheet without "Viewing:", the PeriodPicker in a family dialog, the switcher's failed state, the reports' RosterFailedNote.
- The family home at any width (the 1440 shot is a student screen); dark mode of any family page (none captured); three or more children at 375; 200 % zoom (not re-shot).
- Whether live `invoices.carry_out_debt` is null on old rows (how often "Could not be checked" will show), and how many families have only children who have left (the reach of Major 1).
- Vietnamese quality: the new `family.ts` keys are `draft: true`; the PeriodPicker and invoice strings are not marked at all.
- Motion: from code only.
