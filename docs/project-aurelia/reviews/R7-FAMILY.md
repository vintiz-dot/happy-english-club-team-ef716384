# R7-FAMILY: independent review of the family portal after C3 FAM

Reviewer: independent, read-only; did not build this and wrote none of the earlier reviews. Code read at HEAD `fefafc49` (main, deployed). Round read with `git diff 944f2a16^1 944f2a16` (the C3 FAM merge: `Tuition.tsx`, `StudentLessonReports.tsx`, `FamilyDashboard.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `family/{childSelection,ChildPageStates,tuitionLessonMarks}.ts(x)`, NEW `family/tuition/{useLessonMarks,useLeftChildren,LeftChildren}.ts(x)`, `portrait/ChildPortrait.tsx`, `lib/copy/{family,familyTuition}.ts`, `scripts/pgtest/family-child-switch.test.mjs`) and `git diff 944f2a16 e332df72` / `e332df72 fefafc49` for later lead commits. Also read: `FamilyNav.tsx` (`useViewingName`), `SiblingLinks.tsx`, `useFamilyRoster.ts`, `NeedsYouCard.tsx` (header), `lib/finance/monthRoster.ts` (`billShownInMonth`), `calculate-tuition/index.ts:360-400`, `_lib/tuition-pricing.ts` (`held`), `mark-attendance/index.ts:238`, migrations `20260515144649` (`can_view_student`, no `is_active` test) and `20261113130000`, `invoices` Row in `types.ts`, the preview fixtures (`preview/visual-ux/fixtures.ts:268-296`, `screens/family.ts`), the shot lists in `aurelia-cont-scratch/aurelia-cont-r7-shots-{a,b}.txt` and `-r7-redo.txt`. Nothing was run. The status file `status/C3-FAM.md` was checked claim by claim against code and screenshots.

Later commits: no family file changed in `e332df72..fefafc49` (`UnderlineTabs.tsx` gained an optional `countSuffix`, unused here). Between the C3 FAM merge and `e332df72` the reports page's header title became "Class reports" (`1e92bb0d`, sentence case; still English only). The `/` change the coordinator mentioned (`Index.tsx`, old family hub kept unrouted in `legacyHubs.tsx`) is commit `8d5770f1`, already an ancestor of R6's base `800907af`: `/` sends a family to `/family/dashboard` (`Index.tsx:50`), the hub is unreachable; nothing to score.

Screenshots (made-up data, reduced motion forced, ONE viewport each; 390 = phone frame x 65-455): BEFORE `aurelia-cont-shots/r6/family/`, AFTER `r7/family/`. Every image used below was opened. What the R7 set can and cannot show:
- `fam-tuition-390`, `fam-tuition-1280`, `fam-tuition-onechild-390`, `fam-reports-390` are byte-identical to R6 (md5). C3's work on Tuition is below the first viewport (lesson words, the "Children who have left" part) or in states nobody captured (`&marks=fail|pending`, `&link=left`, `&left=none|fail`).
- `c3-family-reports-failafter-390` is byte-identical to `fam-reports-390`: the shot was taken before the 32 s failure, so the RetryNote and the switcher's failed state were never rendered.
- `c3-family-two-owing-390` and `c3-student-leaving-390` are ADMIN screens (a family profile, a student profile: "Back to families", "Edit details", "Connect to user"), filed under family. They are not family states and are not scored here.
- `fam-home-*` is `screen=family`, whose fixture children carry no `date_of_birth` (`fixtures.ts:269-271`): no ages there is the fixture's doing, not the page's. `fam-portrait-390` (with dates) shows them.
- New: `w-fam-tuition-{768,1024,1440,1920}`, `zoom200-fam-tuition-1280` (200 % of a 1280 window = a 640 x 450 CSS viewport, phone layout).

So the two Majors C3 was built to close are judged from code only. **Motion judged from code, not seen.**

## 1. Verdict

| Interface | R6 | R7 | Bar | Result |
|---|---|---|---|---|
| Family home (`FamilyDashboard.tsx`) | 80 | **80.0** | 95 | NEEDS REFINEMENT (floor met) |
| The child's learning portrait (`ChildPortrait.tsx`, `AttendanceStrip.tsx`) | 84 | **85.0** | 95 | NEEDS REFINEMENT (floor met) |
| Family tuition statement (`Tuition.tsx` `ChildTuition` and its parts) | 85 | **83.0** | 90 | NEEDS REFINEMENT (floor met) |
| Class reports and the sibling switch (`StudentLessonReports.tsx`) | 81.4 | **87.4** | 90 | NEEDS REFINEMENT (floor met) |
| Family navigation (switcher, picker, menu, install) | 81 | **79.0** | 90 | NEEDS REFINEMENT (floor NOT met: Design consistency 3) |

The round did real work and most of it holds in code: the statement no longer calls the untouched seed "Present" (R6 Major 1, default path), a child who has left can have their bill opened by the family (R6 Major 2), the reports page takes the family rule for a login whose role read failed, both pages say "choose a child" one way, the link note is two lines with "Why?", and the address follows the child shown. The class reports rise six points.

Tuition falls two, because the way it opens a left child's bill creates two new truth problems on the money page: the shell still says "Viewing: <another child>" above that bill (the R6 "Viewing:" item, now naming the wrong child), and the new "Children who have left" part tells every such family, in Vietnamese most plainly, that a bill "still holds a charge", whether or not anything is owed. The carried shell items (English header titles, the native Install slab, the assistant button over amounts, "Download Invoice", PeriodPicker) are untouched for a fourth round.

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Same calm band and two columns (fam-home-1280 y 298-880). Install is still a native English slab, a light grey slab in dark (fam-home-dark-1280 x 1066-1168 y 16-52). |
| Information hierarchy and usability | 15 | 4 | 12 | Child's name at y 245 on the phone (fam-home-390). Still no next lesson (R4 Minor 10). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged: Welcome once a day, opacity cross-fade at `motionDur.tab` after a switch, nothing when Off. |
| Functional completeness | 15 | 4 | 12 | Ages now come from a subscribed roster (`FamilyDashboard.tsx:565-568`, `useFamilyRoster`, same cached question). No `weekSentence` test, no next lesson. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row still opens `/student/assignments` without the child (`C3-FAM.md` s.4, lead). |
| Responsive behaviour | 8 | 4 | 6.4 | The age line's place is held while the roster is out (`:568`, `:708-711`), so the row no longer grows; but for children with no date of birth the held blank line is removed when the roster answers, so the row shrinks once (Minor 6). 3+ children at 375 not captured. |
| Accessibility | 7 | 4 | 5.6 | PeriodPicker still 36 px English radios (`leaderboard/PeriodPicker.tsx`, no commit since R6). |
| Performance (from code) | 5 | 4 | 4 | No new request for the ages; the seed read stays. |
| Design consistency | 5 | 4 | 4 | Header "Home" English only (fam-home-1280 y 20). |
| **Total** | | | **80.0** | Bar 95: not met. |

### (2) The child's learning portrait (`portrait/ChildPortrait.tsx`, `AttendanceStrip.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Unchanged (fam-portrait-390, fam-home-1280 y 330-880). |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged. |
| Animation and interaction (from code) | 15 | 5 | 15 | R6 Minor 2 closed: the comment no longer claims Back carries (`StudentLessonReports.tsx:177-179`), and the portrait warms the reports chunk on mount (`ChildPortrait.tsx:306-311`, the same module as App.tsx's lazy route), so the first carry has a target inside Carry's 300 ms wait. Not seen. |
| Functional completeness | 15 | 5 | 15 | Unchanged; dated unmarked lessons. |
| Navigation and discoverability | 10 | 4 | 8 | Homework row without the child (carried). |
| Responsive behaviour | 8 | 4 | 6.4 | PeriodPicker 36 px (carried). |
| Accessibility | 7 | 4 | 5.6 | PeriodPicker English (carried). |
| Performance (from code) | 5 | 4 | 4 | The reports chunk is now fetched on every home visit, used or not (a few KB; acceptable, but it was 5 for "fetches nothing"). |
| Design consistency | 5 | 4 | 4 | Eyebrow still outside `Section`; PeriodPicker English. |
| **Total** | | | **85.0** | Bar 95: not met. |

### (3) Family tuition statement (`pages/Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`, NEW `tuition/{LeftChildren,useLeftChildren,useLessonMarks}`, `tuitionLessonMarks.ts`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Still the app's best money page, clean at 768-1920 (w-fam-tuition-* : reading column, no overflow). At md+ the name is still said beside the page's own links ("Viewing:" fam-tuition-1280 x 1124-1264 y 80-118). The unconfirmed state now reads cleanly (fam-tuition-rosterfail-390 y 150-205, title balanced y 305-350). |
| Information hierarchy and usability | 15 | 4 | 12 | Link note now two lines + "Why?" (fam-tuition-otherlink-390 y 368-490; R6 y 368-535). At 200 % zoom the whole first screen is identity: picker, links, lead, name, no figure (zoom200-fam-tuition-1280 y 170-680 device px). A left child's part says nothing about whether anything is owed (Major 2). |
| Animation and interaction (from code) | 15 | 5 | 15 | Nothing moves money; the lesson list waits as a labelled skeleton for the marks read, then is drawn whole (`:657-664`); Retry spins only `motion-safe` (`ChildPageStates.tsx:110`). |
| Functional completeness | 15 | 4 | 12 | R6 Major 1 closed on the default path (`tuitionLessonMarks.ts:98-159`, test cases `family-child-switch.test.mjs:319-383`). R6 Major 2 reachable. But the "Held" fallback says "Đã học" in Vietnamese (Minor 1), a free place's lines falsely say the marks "could not be checked" (Minor 2), and the left part's wording (Major 2). |
| Navigation and discoverability | 10 | 4 | 8 | History semantics intact. But the left child is reachable only from a part below the whole statement, following it leaves the parent at the bottom of the page (no scroll or focus move exists anywhere in `src`; Minor 3), and the shell names another child above that bill (Major 1). |
| Responsive behaviour | 8 | 4 | 6.4 | The assistant button still covers the amount column (fam-tuition-otherlink-390 x 392-440 y 698-745 over "2.100.000 đ"; at 200 % beside the h1, zoom200 x 1152-1246 y 612-704). |
| Accessibility | 7 | 4 | 5.6 | h1 now "name · Tuition for {month}" for a screen reader (`:333-337`, R6 Minor 4 closed); RetryNote `role="status"`. Page title still "Tuition" for every child; focus stays at the bottom after a left-child switch (Minor 3). |
| Performance (from code) | 5 | 4 | 4 | Two `attendance` reads per child-month (`useLessonMarks.ts:30-40`) and three sequential reads per visit for left children (`useLeftChildren.ts:34-52`), including for a child's own login, which can have none. |
| Design consistency | 5 | 4 | 4 | "Download Invoice" English (fam-tuition-390 y 735-780; w-fam-tuition-768 y 828-871); one RetryNote recipe now (R6 Minor 5 closed); the neutral word is "Đã học" here and "đã diễn ra" on the home (`family.ts` `att.unmarkedMany`). |
| **Total** | | | **83.0** | Bar 90: not met. Floor met. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Same anchor as Tuition (fam-reports-1280 y 170-440). "Viewing:" still repeats the name at md+ (x 1124-1264 y 80-118). |
| Information hierarchy and usability | 15 | 4 | 12 | First report at y 405 on the phone (fam-reports-390). One page, three names: nav "Reports", header "Class reports", lead "Daily class reports" (fam-reports-1280 y 20, y 88, y 285). |
| Animation and interaction (from code) | 15 | 5 | 15 | Keyed remount, report-shaped skeleton, focus kept on the links, carry comment true and its target warmed (see portrait). |
| Functional completeness | 15 | 5 | 15 | R6 Minor 6 closed: family rule for `role === null` once auth loaded (`:68`), so the stored child is never shown unnamed; the address follows the child shown (`:90-110`); "choose a child" is the parent's sentence (`:165`). |
| Navigation and discoverability | 10 | 4 | 8 | The review quiz opens Homework, which names the child only through the header switcher (now with a failed state; not rendered). |
| Responsive behaviour | 8 | 4 | 6.4 | Assistant button over "Achieved · Đã đạt" (fam-reports-390 x 392-440 y 698-745; c3-family-reports-failafter-390 same). |
| Accessibility | 7 | 5 | 7 | Name + " · Daily class reports" in the h1, polite switch announcement, focus kept. |
| Performance (from code) | 5 | 4 | 4 | Shared cached roster; rpc only for a named child. |
| Design consistency | 5 | 4 | 4 | Header title English only; the three names above. |
| **Total** | | | **87.4** | Bar 90: not met. Floor met. |

### (5) Family navigation (`ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `FamilyNav.tsx`, `Layout.tsx` family branch, `PWAInstallButton.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Bilingual row and bar (fam-home-1280 y 70-127; fam-tuition-390 y 765-845). Install: native, English, grey slab in dark (no commit to `PWAInstallButton.tsx` since `bb75675c`). |
| Information hierarchy and usability | 15 | 4 | 12 | At md+ "Viewing:" still sits beside the page's own links (fam-tuition-1280, fam-reports-1280, w-fam-tuition-1920 x 1504-1644 y 80-118). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | The switcher now says a failed list with Try again where it is the page's only child control (`ProfileSwitcher.tsx:81-107`; not rendered: the failafter shot missed it). But "Viewing:" names the selected child while Tuition shows a left child's bill (Major 1). |
| Navigation and discoverability | 10 | 4 | 8 | Was 5; the header and the More sheet now name a different child from the page in one state (Major 1). |
| Responsive behaviour | 8 | 4 | 6.4 | The floating assistant still covers figures and chips mid-scroll on two family pages. |
| Accessibility | 7 | 4 | 5.6 | Labelled trigger, word + tick; the failure button is a real `Button` with bilingual words; PeriodPicker carried. |
| Performance (from code) | 5 | 4 | 4 | ProfileSwitcher reads the shell options through `fetchQuery` (no new request); FamilyNav keeps its own `family-nav-students` entry. |
| Design consistency | 5 | 3 | 3 | Header titles "Home", "Tuition", "Class reports" English only for a fourth round (fam-home-1280, fam-tuition-1280, fam-reports-1280 y 20); child controls now four designs (dropdown, home tabs, sibling links, the left-children list). |
| **Total** | | | **79.0** | Bar 90: not met. Floor NOT met (Consistency 3). |

## 3. R6 findings: status

| R6 finding | State | Evidence |
|---|---|---|
| Major 1 statement calls an unmarked lesson "Present" | **Fixed in code, default path; not seen.** Two residuals: the fallback word's Vietnamese (R7 Minor 1) and free places (R7 Minor 2) | `tuitionLessonMarks.ts:98-159`: Late/Absent/Excused as marked; seed only -> "No mark yet"; a person's mark or a reasoned system mark -> "Present"; cannot check -> neutral "Held" with a note. The seed read filters `status=Present, marked_by is null, notes is null` and selects `session_id` only (`useLessonMarks.ts:32-39`), the home's rule, no note text. Price and order untouched (`Tuition.tsx:526-533`). No shot reaches the lesson list. |
| Major 2 a left child's bill unreachable | **Partly.** Reachable; but it introduces R7 Major 1 and Major 2 and Minor 3 | `useLeftChildren.ts` (families -> students `is_active=false` -> invoices in the offered window), `leftChildrenWithBills` with the real `billShownInMonth`, `resolveChild` `left` (`childSelection.ts:121-149`), `ChildLeftNote`, `LeftChildren.tsx`. RLS allows it: `can_view_student` has no `is_active` test (`20260515144649:11-29`). Selection is never set to a left child (`Tuition.tsx:253-255`). Not seen (no `&link=left` shot). |
| Minor 1 home ages by chance | Fixed (code) | `FamilyDashboard.tsx:565-568`, `:708-711`; fam-portrait-390 shows ages; fam-home's fixture has no dates. Residual: R7 Minor 6 |
| Minor 2 carry claim / first carry | Fixed (code) | `StudentLessonReports.tsx:177-179`; `ChildPortrait.tsx:306-311` |
| Minor 3 "Tuition" twice, orphaned "for" | Fixed (seen) | fam-tuition-rosterfail-390 y 150-205, title y 305-350 (R6 y 155-262, y 372-397) |
| Minor 4 bare h1 | Fixed for the h1; the browser tab title is still "Tuition" for every child | `Tuition.tsx:333-337` |
| Minor 5 two Retry recipes | Fixed (code) | `ChildPageStates.tsx:102-123`, used at `Tuition.tsx:483`, `:670` |
| Minor 6 role read failed -> unnamed reports | Fixed (code) | `StudentLessonReports.tsx:68`; `childSelection.ts` `drawsOwnChildControl` role null |
| Minor 7 "choose a child" two ways | Fixed (code) | `family.ts` `child.chooseAbove`; both pages |
| Minor 8 switcher on a failed roster | Fixed (code; not rendered) | `ProfileSwitcher.tsx:81-107` |
| Minor 8 "Viewing:" beside the page's control | **Open, now worse** (R7 Major 1) | fam-tuition-1280 x 1124-1264 y 80-118; `FamilyNav.tsx:60-69`, `:170`, `:187-190` |
| Minor 8 Install element | Open | fam-home-dark-1280 x 1066-1168 y 16-52 |
| Minor 8 header titles English | Open (sentence case only) | fam-reports-1280 y 20 "Class reports" |
| Minor 8 PeriodPicker 36 px English | Open | no commit to `PeriodPicker.tsx` |
| Minor 8 assistant over figures | Open | fam-tuition-otherlink-390, fam-reports-390 x 392-440 y 698-745 |
| Minor 8 "Download Invoice" English | Open | fam-tuition-390 y 735-780 |
| Minor 9 link note nine lines | Fixed (seen) | fam-tuition-otherlink-390 y 368-490 |
| Minor 9 foreign `?student=` kept | Fixed (code) | `Tuition.tsx:264-282` (after the left read answered), `StudentLessonReports.tsx:90-105` |
| Minor 9 cold-load name jump | Open (as the status file says) | `Tuition.tsx:318-321` (placeholder needs a held answer) |
| Minor 9 weekSentence test, next lesson, class-notes policy | Open | no test file; fixture note on Châu's page names "Khôi" (fam-home-390 y 678-760; owner) |

The status file's claims check out against the code, with two exceptions it does not mention: it says the left child's page "keeps `localStorage.selected_student_id` = kid-khoi" as a virtue, without noticing that the shell then labels that page "Viewing: Lê Minh Khôi"; and it says the fixture shows "Lê Gia Huy / Bill for September 2026" as the part's row without noticing what the part's sentence tells a family whose bills are paid. Its section 3 renders were not captured by the lead.

## 4. New findings (most severe first)

**[Major] 1. On a left child's bill, the shell says "Viewing:" another child** (new with C3 FAM; the R6 "Viewing:" item, carried four rounds, now states something false)
- Evidence: Tuition deliberately leaves the app's selection on a child studying now when it shows a child who has left (`Tuition.tsx:252-255`: `if (... && !shownLeft) setStudentId(...)`). `useViewingName` prints the SELECTED child's name from the active-only roster (`FamilyNav.tsx:60-69`), at md+ in the row (`:170`) and on the phone inside the More sheet, where Tuition lives (`:187-190`, with the "switch child" hint). So after "Lê Gia Huy / Bill for September 2026" the page's h1 is "Lê Gia Huy" with his statement, and the header (and the More sheet on a phone) says "Viewing: Lê Minh Khôi / Đang xem: Lê Minh Khôi". Reproduce: `?screen=family-tuition`, follow the left-children row (status file s.3 item 6) at 1280 px. Not captured.
- Why it matters: the owner's own test for this portal is that a parent can tell whose record is open; on the money page the shell and the page name two different children over one bill. Brief s.3: a label the data does not support.
- Fix: `FamilyNav.tsx`: `useViewingName` returns null where `drawsOwnChildControl(location.pathname, role)` (the page names its child itself: home, Tuition, a family's reports), in the row and in the More sheet. That also closes R6 Minor 8's first item. If the lead prefers to keep it, it must read the page's child, not the selection: then Tuition has to publish the shown child (a context value), which is more work for the same result. Add the case to `family-child-switch.test.mjs` (`drawsOwnChildControl` already covers the routes).

**[Major] 2. "Children who have left" tells every such family a bill "still holds a charge", paid or not, and says nothing about what is owed**
- Evidence: the part lists every left child with ANY charge or payment in the last twelve months (`billShownInMonth`: `recorded_payment`, `total_amount` or `base_amount` non-zero, `monthRoster.ts:76-79`), so a child who left in March with every bill paid is listed until next March. Its sentence: "A bill of theirs still holds a charge or a payment." / "Hóa đơn của các con vẫn còn khoản phí hoặc khoản thanh toán." (`family.ts` `left.body`); "vẫn còn khoản phí" reads as "a fee is still outstanding". Each row shows only "Bill for September 2026 and 1 more" (`LeftChildren.tsx:53-75`), no paid / unpaid word. The read selects `total_amount, base_amount, recorded_payment` but not the trigger-maintained `carry_out_debt` (`useLeftChildren.ts:46-51`; the column exists, `types.ts` invoices Row). Not captured (below the fold).
- Why it matters: the parent's money question is "do I owe anything?". For the common case (a child who left with everything paid) the page now suggests money is still due, in the family's first language, at the bottom of another child's bill; for the case R6 raised (a left child who does owe) it gives no signal that this row is the one that matters.
- Fix: (a) word the part neutrally: title "Children who have left · Các con đã nghỉ học", line "Their bills from the last twelve months. · Hóa đơn của các con trong 12 tháng qua."; (b) read `carry_out_debt` with the bills and, per child, say from the NEWEST bill whether anything is left to pay, without an amount (the amount stays calculate-tuition's on the statement): "Still to pay · Còn phải đóng" (warn tone, with its word) or "Nothing left to pay · Đã đóng đủ" (neutral); list children with something still to pay first; (c) when one does, say so above the current child's figure in one line ("A bill for Lê Gia Huy is still to pay · Xem hóa đơn") so it is found without scrolling. Files: `src/components/family/tuition/useLeftChildren.ts`, `LeftChildren.tsx`, `childSelection.ts` (`LeftChild` gains `owing`), `src/lib/copy/family.ts`, `src/pages/Tuition.tsx`; cases in `family-child-switch.test.mjs`.

**[Minor] 1. The neutral fallback word says "the child studied" in Vietnamese**
- Evidence: C3 makes `tuition.session.Held` the word for every held lesson whose mark could not be checked (`Tuition.tsx:88-89`; `tuitionLessonMarks.ts:122`, `:158`), described as "saying nothing about attendance"; its Vietnamese is "Đã học" (`familyTuition.ts` `tuition.session.Held`), which a Vietnamese parent reads as "(the child) studied / attended". The note then says these lessons read "Đã học", not "Có mặt". The home calls the same thing "buổi học đã diễn ra" (`family.ts` `att.unmarkedMany`). It also shows, without the note, for a line holding two lessons where one is marked and one is only the seed (`:157-158`).
- Why it matters: R6 Major 1 was about not asserting attendance nobody recorded; the English is now neutral, the Vietnamese still asserts it. Only in failure and edge paths.
- Fix: `tuition.session.Held` vi "Đã diễn ra"; the `tuition.marksUnchecked` vi to match ("...nên các buổi đó ghi "Đã diễn ra", không ghi "Có mặt"..."). File: `src/lib/copy/familyTuition.ts`.

**[Minor] 2. A free place's lessons claim the marks "could not be checked just now"**
- Evidence: calculate-tuition lists a free-place lesson (state `free`, price 0) in `sessionDetails` with its mark (`calculate-tuition/index.ts:388-390`); `lineWord` looks only at `billed` lessons behind a line (`tuitionLessonMarks.ts:94`), finds none, and returns `{ key: "held", unchecked: true }` (`:127`), so a child with a free class beside a paid one gets "Held · Đã học" on every free lesson and the note "The teacher's marks for some lessons could not be checked just now" although nothing was tried (marks status `none` or `ready`). No test covers `free` (`family-child-switch.test.mjs:319-383`).
- Why it matters: a false failure sentence on the money page; rare (free places are few), but untrue every time it shows.
- Fix: in `lessonsOf` accept `state === "free"` as well (and `lessonsToCheck` the same, so its mark is read), or give a `free` line its mark word directly; add a case. File: `src/components/family/tuitionLessonMarks.ts`, test.

**[Minor] 3. Following a left child from the bottom part leaves the parent at the bottom of the page**
- Evidence: the part sits after the whole statement and lesson list (`Tuition.tsx:364-371`); its row is a same-route `Link` (`LeftChildren.tsx:57-58`); nothing in `src` resets scroll or moves focus on a search change (no `scrollTo` / `scrollIntoView` / `ScrollRestoration` anywhere in `src`). The statement above is replaced (skeleton, then the left child's figures) while focus and the viewport stay at the part; the live region announces the switch for a screen reader only. From code; not rendered.
- Why it matters: a sighted parent taps "Lê Gia Huy / Bill for September 2026" and sees the same list with a mark moved, not his name and "To pay now".
- Fix: on that link's click, move focus to the h1 (`tabIndex={-1}`, `focus({ preventScroll: true })`) and scroll it to the top (instant when reduced motion or Off). Files: `LeftChildren.tsx` (an `onOpen` prop), `ChildPageStates.tsx` (`ChildHeading` takes a ref or id), `Tuition.tsx`.

**[Minor] 4. At 200 % zoom the money page's first screen holds no money**
- Evidence: zoom200-fam-tuition-1280: header y 0-135, picker y 170-258, links y 335-435, lead y 510-590, h1 y 615-680, bottom bar y 740-900 (device px); "To pay now" is off screen, and the assistant button sits beside the name (x 1152-1246 y 612-704). The month is said twice in that screen (picker, lead).
- Why it matters: DS s.14, what is owed is found at once; a parent who reads with large text scrolls before seeing any figure.
- Fix: drop the month from the lead when the picker is right above it (the lead becomes "Tuition · Học phí", or the picker sits on the lead's line), and tighten the gap above and below the links at short viewports (`max-height` media). Files: `src/pages/Tuition.tsx`, `src/lib/copy/familyTuition.ts`.

**[Minor] 5. The class reports page has three names**
- Evidence: nav "Reports · Báo cáo", header "Class reports" (English only), lead "Daily class reports · Báo cáo buổi học hằng ngày" (fam-reports-1280 y 88, y 20, y 285).
- Fix: one name, bilingual, in all three places (header title from `lib/breadcrumbs.ts` pageTitle with Vietnamese, as R6 Minor 8 asked). Files: `src/lib/breadcrumbs.ts`, `src/components/Layout.tsx`, `src/pages/StudentLessonReports.tsx`.

**[Minor] 6. Smaller points**
- The home holds a blank age line while the roster is out (`FamilyDashboard.tsx:568`), then removes it when the roster answers with no dates of birth, so the tab row shrinks once for such families: hold it only when the last complete answer (`family.expected`) had a date.
- The left read runs for every Tuition visit, including a child's own login (families read returns nothing): gate it on `role === "family"`.
- `RetryNote` is `role="status"` around a button; harmless, but the note text alone could be the status and the button sit outside it.
- The status file asks for `PREVIEW_SCREENS.md` to list `&marks=` and `&left=`; it does not yet (`docs/project-aurelia/PREVIEW_SCREENS.md`).
- The R7 shot set filed two admin screens under family and captured the failafter state before it happened; R8 needs `family-tuition&link=left` at 390 and 1280 (scrolled to the part and to the lesson list), `&marks=fail`, and a failafter shot after 32 s.

## 5. What would raise each score to its bar

- **Tuition (90, now 83):** Major 1 (Viewing steps aside: Navigation 5, Functional toward 5), Major 2 (left part neutral and saying whether anything is left to pay: Functional 5, Hierarchy 5), Minors 1-4; the assistant given a right gutter or docked below `sm` (Responsive 5); "Download Invoice · Tải hóa đơn" (Consistency 5). Then shots of the lesson list and the left child at 390 and 1280 to confirm it.
- **Reports (90, now 87.4):** the shell's "Viewing:" stepping aside and the assistant overlap (Visual 5, Responsive 5), one bilingual page name (Consistency 5). The quiz's Homework page naming the child would lift Navigation.
- **Navigation (90, now 79):** Major 1; bilingual header titles and the Install element replaced by a styled bilingual control (Consistency 4+, Visual 5); a render of the switcher's failed state.
- **Home and portrait (95):** all of the above plus a next-lesson line (needs a read), the `weekSentence` test, the `Section` eyebrow slot, PeriodPicker 44 px with Vietnamese, the class-notes policy decision (owner), and a carry seen landing in a real browser.

## 6. What is genuinely good and must not be lost

- "Named or nothing" still holds on every path, now including a login whose role read failed and a child who has left; another family's child is still never fetched (calculate-tuition and the reports rpc are asked only for a roster-listed or this family's left id; RLS `can_view_student`).
- The lesson words are decided by one pure, tested function that never touches a price, and the seeds are found by a database filter that reads no note text: the home's rule, now on both pages.
- One RetryNote, one "choose a child" sentence, one link note with "Why?", the address following the child shown: the two child pages now read as one design.
- Money discipline unchanged: every figure calculate-tuition's through `formatVND`, nothing summed, nothing animated, the left part shows no amount.

## 7. Could not judge

- Anything C3 FAM built below the first viewport or in uncaptured states: the lesson words, the marks skeleton and note, the left child's page and part, the switcher's failed state, the RetryNote on the reports.
- Motion: from code only (the first carry's landing depends on chunk timing).
- Dark mode of Tuition and reports (no capture); three or more children at 375.
- Live data: how many held lessons carry only the seed; whether live column grants allow the `notes is null` filter for a family (if not, every held lesson reads "Held" with the note, never a wrong "Present"); how many families have a left child with a bill in the last twelve months (the reach of Major 2).
- Vietnamese quality: every new key is `draft: true`.
