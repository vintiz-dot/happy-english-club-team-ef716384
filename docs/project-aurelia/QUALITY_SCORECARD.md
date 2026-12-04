# Quality scorecard

Scores are structured judgments by independent reviewer agents (never the builder), from rendered screenshots of the preview (made-up data, reduced motion forced) and from the code, on the owner's rubric (`REVIEW_BRIEF.md`). They are not measurements, and two reviewers can differ by a few points on the same screen. Bars: homes and flagship areas 95, navigation and other interfaces 90, sign-in 92, and no rubric category under 4 of 5. Every review file is in `reviews/`; their "Verified in code" sections carry the technical findings.

**No interface has reached its bar.** That is the honest headline. What the numbers do show is in the last section.

## Round C10: R14 independent re-reviews (4 Dec 2026, of checkpoint 13 at `f20ac6f3`)

Fresh reviewer agents (Opus), none of them a builder, from the r14 screenshots (`E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r14`, 204 shots taken with the new capture tool `c14-shoot.mjs`: real time, fonts awaited, each screen's own ready / error marks honoured) beside r13 and r12, and the code at `f20ac6f3`. Files: `reviews/R14-*.md`. **No Blocker. Fourteen interfaces at their bars** (from twelve). Three Majors: one money-safety, one a family login acting as the child in the Journal, one in another session's new Reception card.

| Interface | Bar | R13 | R14 | New Majors at R14 |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 93.4 | 93.4 | - |
| Student home, young and early | 95 | 90 | 91 | - |
| Homework journey | 95 | 87.8 | 92.4 | - (A1 and A2 fixed and measured) |
| Lessons and reports (student) | 90 | 79 | 79 | - |
| Other student pages | 90 | 83 | 83 | - |
| Family home | 95 | 88 | 94 | - (the next-lesson line, the owner's decision, is what is short) |
| Child's portrait | 95 | 89 | 89 | - |
| **Family tuition** | 90 | 92 | **92 (PASS)** | - |
| **Class reports (family)** | 90 | 92.4 | **92.4 (PASS)** | - |
| Family navigation | 90 | 93 | 86.4 | M1: the Journal, titled for the child, shows the parent's own notes and every class's, and "Collaborate" writes as the parent with no child; the More pages seen with a child for the first time |
| **Teacher home** | 95 | 98.6 | **98.6 (PASS)** | - |
| Attendance page | 95 | 91 | 92 | - |
| **Register sheet** | 95 | 94 | **96 (PASS)** | - |
| **Assignments and grading** | 90 | 90.4 | **92 (PASS)** | - |
| **Class page, tools, materials** | 90 | 90.4 | **93.6 (PASS)** | - |
| Teacher navigation | 90 | 86 | 87 | - (the section strip now jumps sideways between sibling pages of different widths) |
| **Teacher payroll page** | 90 | 94 | **94 (PASS)** | - |
| Admin home | 95 | 91 | 91 | - |
| Directories and profiles | 90 | 89 | 89 | - |
| **Class workspace and Schedule** | 90 | 88 | **91 (PASS)** | - (S19 fixed and seen) |
| Reception, requests, approvals, data | 90 | 92 | 88 | R1: the new "Now on the TV" card (another session's `c40b8b10`, `NowOnTv.tsx`) is a polite live region whose "on for 12 s" changes every second |
| **Admin navigation** | 90 | 92 | **92 (PASS)** | - |
| Finance overview and tuition lists | 90 | 79 | 79 | - |
| Payment dialogs and recorded payments | 90 | 83 | 86 | M1: after "the balance changed", nothing holds the family; Record stays the filled button with the old amount, so a second press records it (the R13 scenario's double) |
| Admin payroll and the month lock | 90 | 79 | 75 | - (seen for the first time: a clipped close dialog at 1280) |
| Teacher's payroll page (finance view) | 90 | 80 | 82 | - |
| Reports and Checks | 90 | 80 | 82 | - |
| **Lesson workspace** | 95 | 92.4 | **96.4 (PASS)** | - |
| **Lesson reports list and pilot reader** | 90 | 92 | **96 (PASS)** | - |
| **Voices admin** | 95 | 96 | **96 (PASS)** | - |
| **Sign-in, reset, claim, the bare address** | 92 | 92.6 | **92.6 (PASS)** | - |
| **System screens and feedback** | 92 | 90.4 | **94 (PASS)** | - |

**Read plainly:**

- Fourteen pass. Lesson Intelligence and sign-in pass in every interface; the teacher in five of seven.
- New passes: the register sheet, the Schedule, the lesson workspace, the system screens. Lost: family navigation (the More pages with a child shown, seen for the first time) and Reception (another session's card).
- The lesson report approval: no path approves over an approval the page did not just read; `20261202160000` is live (4 Dec, production's catalog).
- Process: the capture tool now also pins the page's clock to Wed 2 Dec 2026 15:00 Hanoi (R14-ADMIN P-7) and reports a near-empty page or an uncaught exception (the family home's crash before `f20ac6f3` was shot blank and reported "ok").

## Round C9: R13 independent re-reviews (2 Dec 2026, of checkpoint 12 at `d8889138`)

Fresh reviewer agents (Opus), none of them a builder, from the r13 screenshots (`E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r13`, 172 shots of the C9 states) beside r12 and r11, and the code at `49a3cd82`. Files: `reviews/R13-*.md`. **No Blocker. Twelve interfaces now at their bars** (from eight). Four Majors, two of them new defects from this round's own fixes (the student camera box, the young grade moment on a short phone).

| Interface | Bar | R12 | R13 | New Majors at R13 |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 88 | 93.4 | - |
| Student home, young and early | 95 | 91 | 90 | - (the level-up moment photographed for the first time: its title English only) |
| Homework journey | 95 | 87.4 | 87.8 | A1: the idle camera box keeps 16:9 without its clip, so its mark and words spill out at 375 and 320 (made by C9's Z3); A2: Z1 is fixed at 844 and 812 but not at 375 x 667 ("Read all" under the foot, no fade) |
| Lessons and reports (student) | 90 | 79 | 79 | - |
| Other student pages | 90 | 83 | 83 | - |
| Family home | 95 | 84 | 88 | - |
| Child's portrait | 95 | 89 | 89 | - |
| **Family tuition** | 90 | 92 | **92 (PASS)** | - |
| **Class reports (family)** | 90 | 92.4 | **92.4 (PASS)** | - |
| **Family navigation** | 90 | 85 | **93 (PASS)** | - |
| **Teacher home** | 95 | 97 | **98.6 (PASS)** | - |
| Attendance page | 95 | 91 | 91 | - |
| Register sheet | 95 | 93 | 94 | - |
| **Assignments and grading** | 90 | 87.4 | **90.4 (PASS)** | - |
| **Class page, tools, materials** | 90 | 93.4 | **90.4 (PASS)** | - |
| Teacher navigation | 90 | 86 | 86 | - |
| **Teacher payroll page** | 90 | 91 | **94 (PASS)** | - |
| Admin home | 95 | 91 | 91 | - |
| Directories and profiles | 90 | 88 | 89 | - |
| Class workspace and Schedule | 90 | 88 | 88 | S19: on a phone the key of numbered boxes shows only its first entry and scrolls sideways with nothing to say there is more |
| **Reception, requests, approvals, data** | 90 | 88 | **92 (PASS)** | - |
| **Admin navigation** | 90 | 92 | **92 (PASS)** | - |
| Finance overview and tuition lists | 90 | 79 | 79 | - |
| Payment dialogs and recorded payments | 90 | 80 | 83 | Major 1: Record a family payment does not read the balance again before it sends (C9 added the check to Batch only), so a partial payment recorded in another tab can be recorded twice |
| Admin payroll and the month lock | 90 | 79 | 79 | - |
| Teacher's payroll page (finance view) | 90 | 80 | 80 | - |
| Reports and Checks | 90 | 80 | 80 | - |
| Lesson workspace | 95 | 86.4 | 92.4 | - |
| **Lesson reports list and pilot reader** | 90 | 93.4 | **92 (PASS)** | - |
| **Voices admin** | 95 | 92 | **96 (PASS)** | - |
| **Sign-in, reset, claim, the bare address** | 92 | 92.6 | **92.6 (PASS)** | - |
| System screens and feedback | 92 | 90.4 | 90.4 | - |

**Read plainly:**

- Twelve pass (new: family navigation, assignments and grading, Reception and the admin tools, Voices). Seventeen rose or held; two fell (the young home by 1, the class page by 3, still passing).
- Four Majors: one money-safety (the single family payment's balance re-read) and three presentation (the camera box, the short-phone grade moment, the phone Schedule key).
- The lesson report approval: no path from the page approves over an approval it did not just read; until `20261202160000` is pasted, the old unguarded function stays open to a hand-made call or an old tab, and can race the guard (it takes no lock). The paste closes both.
- Process: the capture tool shot frames whose preview had failed its own check, and did not wait for fonts (`c14-shoot.mjs` replaces it for R14: CDP, the virtual-time budget, then fonts, then the screen's check drawn into the frame).

## Round C8: R12 independent re-reviews (2 Dec 2026, of checkpoint 11 at `20e68685`)

Fresh reviewer agents (Opus), none of them a builder, from the r12 screenshots (`E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r12`, 75 shots of the C8 states) beside r11 and r10, and the code at `95c7d245`. Files: `reviews/R12-*.md`. **No Blocker. Eight interfaces now at their bars** (from three): the family tuition statement, family class reports, the teacher home, the class page, the teacher's payroll page, admin navigation, the lesson reports list and sign-in. Both R11 money-safety Majors are closed and seen. The owner pasted both migrations of 2 Dec (`20261202130000`, `20261202130100`); both checked live.

| Interface | Bar | R11 | R12 | New Majors at R12 |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 88 | 88 | - |
| Student home, young and early | 95 | 91 | 91 | - |
| Homework journey | 95 | 91 | 87.4 | in the young and early bands the grade moment's "Read all" is half under the card's foot and its opened comment stays hidden below it (seen for the first time; older than C8) |
| Lessons and reports (student) | 90 | 79 | 79 | - |
| Other student pages | 90 | 83 | 83 | - |
| Family home | 95 | 84 | 84 | - |
| Child's portrait | 95 | 89 | 89 | - |
| **Family tuition** | 90 | 92 | **92 (PASS)** | - |
| **Class reports (family)** | 90 | 89.4 | **92.4 (PASS)** | - |
| Family navigation | 90 | 82 | 85 | - (R11's Major fixed and seen in light and dark) |
| **Teacher home** | 95 | 97 | **97 (PASS)** | - |
| Attendance page | 95 | 91 | 91 | - |
| Register sheet | 95 | 88.4 | 93 | - (R11's Major fixed and seen: a dropped connection keeps the marks) |
| Assignments and grading | 90 | 87.4 | 87.4 | - |
| **Class page, tools, materials** | 90 | 93.4 | **93.4 (PASS)** | - |
| Teacher navigation | 90 | 84.4 | 86 | - |
| **Teacher payroll page** | 90 | 87 | **91 (PASS)** | - |
| Admin home | 95 | 90 | 91 | - |
| Directories and profiles | 90 | 80 | 88 | - (Points and rankings fixed and seen in four states) |
| Class workspace and Schedule | 90 | 82 | 88 | after the page scroll the new week box needs, the key of numbered boxes is always off screen (caused by C8's box) |
| Reception, requests, approvals, data | 90 | 85 | 88 | - |
| **Admin navigation** | 90 | 89 | **92 (PASS)** | - |
| Finance overview and tuition lists | 90 | 79 | 79 | - |
| Payment dialogs and recorded payments | 90 | 78 | 80 | - (both R11 Majors closed and seen; no new way to record a payment twice found) |
| Admin payroll and the month lock | 90 | 79 | 79 | - |
| Teacher's payroll page (finance view) | 90 | 80 | 80 | - |
| Reports and Checks | 90 | 80 | 80 | - |
| Lesson workspace | 95 | 83.4 | 86.4 | - (the page can no longer approve over an approval it did not just read; hardening left: revoke the unguarded approval) |
| **Lesson reports list and pilot reader** | 90 | 89.4 | **93.4 (PASS)** | - |
| Voices admin | 95 | 90.4 | 92 | - |
| **Sign-in, reset, claim, the bare address** | 92 | 89.6 | **92.6 (PASS)** | - |
| System screens and feedback | 92 | 90.4 | 90.4 | - |

**Read plainly:**

- Eight pass. Fifteen rose, fifteen held, one fell (the homework journey, from defects photographed for the first time).
- Two Majors remain, both presentation: the young grade moment's "Read all", and the Schedule's key after its new scroll.
- Closest to their bars: the register sheet 93 (95), Voices 92 (95), the young home 91 (95), the admin home 91 (95), the attendance page 91 (95), system screens 90.4 (92).

## Round C7: R11 independent re-reviews (2 Dec 2026, of checkpoint 10 at `4677a6ca`)

Fresh reviewer agents (Opus), none of them a builder, from the r11 screenshots (`E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r11`, 96 shots of the C7 states) beside r10 and r9, and the code at `6108df03`. Files: `reviews/R11-*.md`. **No Blocker. Three interfaces now at their bars: the family tuition statement (92/90), the teacher home (97/95) and the class page with its tools and materials (93.4/90).** The R11 Majors are the corrective round C8's brief; the lead's own (a sticky head pushed down inside its own scroll box, the toasts' place, the remembered child) are fixed in the lead's commit after these reviews.

| Interface | Bar | R10 | R11 | New Majors at R11 |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 88 | 88 | - |
| Student home, young and early | 95 | 91 | 91 | - |
| Homework journey | 95 | 94 | 91 | the grade moment cannot scroll: the young card is 737 px in an 844 px screen, so a longer comment or larger text puts Close out of reach |
| Lessons and reports (student) | 90 | 79 | 79 | - |
| Other student pages | 90 | 83 | 83 | - |
| Family home | 95 | 84 | 84 | - |
| Child's portrait | 95 | 89 | 89 | - |
| **Family tuition** | 90 | 91 | **92 (PASS)** | - |
| Class reports (family) | 90 | 85.4 | 89.4 | - (R10's Major fixed and seen) |
| Family navigation | 90 | 85 | 82 | a device that remembers a child keeps showing that child's Homework and Schedule after every child has left (the picker cleared a remembered child only while the list had somebody; lead's file, fixed) |
| **Teacher home** | 95 | 93 | **97 (PASS)** | - |
| Attendance page | 95 | 91 | 91 | - |
| Register sheet | 95 | 85 | 88.4 | on a classroom Wi-Fi with no internet the failed save AND the failed re-read replace every mark, the search and the Save bar with an error that never says the marks are kept |
| Assignments and grading | 90 | 87.4 | 87.4 | - |
| **Class page, tools, materials** | 90 | 87 | **93.4 (PASS)** | - |
| Teacher navigation | 90 | 83 | 84.4 | - |
| Teacher payroll page | 90 | 86 | 87 | - |
| Admin home | 95 | 87 | 90 | - |
| Directories and profiles | 90 | 83 | 80 | the profile's "Points and rankings" never came onto the design system and shows a failed read as "Total Points 0" |
| Class workspace and Schedule | 90 | 82 | 82 | below about 900 px tall and on a phone the week grid is a 240 px box showing two hours |
| Reception, requests, approvals, data | 90 | 88 | 85 | the lead's `--hec-sticky-top` pushed a sticky table head 61 px down over its rows inside its own scroll box (fixed by the lead) |
| Admin navigation | 90 | 88 | 89 | - |
| Finance overview and tuition lists | 90 | 79 | 79 | - |
| Payment dialogs and recorded payments | 90 | 81.4 | 78 | (older than C7, two tabs of one browser) a family a live Batch run has not reached yet holds nothing and reads "Not sent", so it can be recorded by hand and by the run; a payment forgotten in one tab can still be sent again from another tab's open dialog |
| Admin payroll and the month lock | 90 | 79 | 79 | - |
| Teacher's payroll page (finance view) | 90 | 80 | 80 | - |
| Reports and Checks | 90 | 80 | 80 | - |
| Lesson workspace | 95 | 83.4 | 83.4 | a page opened before someone else approved still says "No family sees any of it", and its Approve overwrites that approval without warning (the approval is read once) |
| Lesson reports list and pilot reader | 90 | 87.4 | 89.4 | - |
| Voices admin | 95 | 89.4 | 90.4 | - |
| Sign-in, reset, claim, the bare address | 92 | 86.6 | 89.6 | - (the CSP fix confirmed on the live candidate) |
| System screens and feedback | 92 | 90.4 | 90.4 | - |

**Read plainly:**

- Three interfaces pass. Twelve rose, fourteen held, five fell.
- Two of the falls are money safety found for the first time in the multi-tab paths (finance), both older than the redesign: they are C8's first priority.
- The finance review again judged the undeployed smart-family-payment wait answer safe, noting it lengthens Batch runs and so widens the first finance Major's window: a reason to fix that Major, not to hold the deploy.

## Round C6: R10 independent re-reviews (2 Dec 2026, of checkpoint 9 at `ecd01f44`)

Fresh reviewer agents (Opus), none of them a builder, from the r10 screenshots (`E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r10`, 79 shots of the C6 states) beside r9 and r8, and the code at `208b345d`. Files: `reviews/R10-*.md`. **No Blocker. The first interface reaches its bar: the family tuition statement, 91 against 90.** Every R10 Major below was fixed in corrective round C7 (checkpoint 10, `4677a6ca`) or by the lead's shell fixes (`18605fb7`); C7 has not been re-reviewed yet.

| Interface | Bar | R9 | R10 | New Majors at R10 (all fixed in C7 / the lead's shell fixes) |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 88 | 88 | - |
| Student home, young and early | 95 | 91 | 91 | - |
| Homework journey | 95 | 92.6 | 94 | the grade and level-up moments drawn under the floating assistant button (it stayed bright and tappable over the moment's only button); older than C6, first photographed now |
| Lessons and reports (student) | 90 | 79 | 79 | - |
| Other student pages | 90 | 83 | 83 | - |
| Family home | 95 | 79.4 | 84 | - (R9's Major fixed and seen) |
| Child's portrait | 95 | 89 | 89 | - |
| **Family tuition** | 90 | 86 | **91 (PASS)** | - |
| Class reports (family) | 90 | 87.4 | 85.4 | Class reports still told an all-left family "No children are linked" |
| Family navigation | 90 | 84 | 85 | - (the phone bar fixed and seen) |
| Teacher home | 95 | 92 | 93 | - |
| Attendance page | 95 | 91 | 91 | - |
| Register sheet | 95 | 92.4 | 85 | a failed save: the error toast sat on Try again and cut the failure line, and the failure was said twice |
| Assignments and grading | 90 | 87.4 | 87.4 | - |
| Class page, tools, materials | 90 | 87.4 | 87 | - |
| Teacher navigation | 90 | 84 | 83 | - (the lead's plain "Classes" crumb was announced as a second current page; fixed) |
| Teacher payroll page | 90 | 86 | 86 | - |
| Admin home | 95 | 87 | 87 | - |
| Directories and profiles | 90 | 87 | 83 | on a phone an ended class's dates were drawn over its session rate (older than C6) |
| Class workspace and Schedule | 90 | 78 | 82 | - (R9's opening Major fixed and seen in all five week captures) |
| Reception, requests, approvals, data | 90 | 85 | 88 | - |
| Admin navigation | 90 | 85 | 88 | - |
| Finance overview and tuition lists | 90 | 79 | 79 | - |
| Payment dialogs and recorded payments | 90 | 77 | 81.4 | - (no Major; the receipt date pre-filled in UTC was a Minor, fixed) |
| Admin payroll and the month lock | 90 | 79 | 79 | - |
| Teacher's payroll page (finance view) | 90 | 80 | 80 | - |
| Reports and Checks | 90 | 80 | 80 | - |
| Lesson workspace | 95 | 81.8 | 83.4 | on a phone an approved report pinned a filled "Approve again" that would replace what families see, the teacher's corrections included, with the unedited AI draft |
| Lesson reports list and pilot reader | 90 | 86.4 | 87.4 | - |
| Voices admin | 95 | 86.4 | 89.4 | - |
| Sign-in, reset, claim, the bare address | 92 | 87.6 | 86.6 | the sign-in preload's inline script was missing from the Content-Security-Policy (a report on every page load; blocked once enforced). The lead's own; fixed and checked live (the served script's hash equals the pinned one) |
| System screens and feedback | 92 | 88.4 | 90.4 | - |

**Read plainly:**

- The first PASS: the family tuition statement (91, bar 90), with no category under 4.
- Thirteen of thirty-one rose, twelve held, six fell. The falls come from things seen for the first time (a failed save's toast, the Class reports page with nobody studying, an ended class on a phone, the class page by half a point), one from a lead change (the plain crumb announced as current), and sign-in's performance still rated 4.
- Closest to their bars: homework journey 94 (95), teacher home 93 (95), the young home 91 (95), system screens 90.4 (92), Voices 89.4 (95).
- The finance review judged the undeployed smart-family-payment wait answer safe to deploy (KNOWN_ISSUES A43).

## Round C5: R9 independent re-reviews (2 Dec 2026, of checkpoint 8 at `194632c6`)

Fresh reviewer agents (Opus), none of them a builder, from the r9 screenshots (`E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r9`, 85 shots of the C5 states, made-up data, reduced motion forced) beside r8 and r7, and the code at `16b17292`. Files: `reviews/R9-*.md`. **No Blocker anywhere; no interface at its bar.** Every R9 Major below was fixed in corrective round C6 (checkpoint 9, `ecd01f44`), which has not been re-reviewed yet.

| Interface | Bar | R8 | R9 | New Majors at R9 (all fixed in C6) |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 88 | 88 | - |
| Student home, young and early | 95 | 91 | 91 | - |
| Homework journey | 95 | 88 | 92.6 | the young scale (56 px targets, larger type) never reached the homework sheet or the hand-in moment: both are portalled outside the band's scope |
| Lessons and reports (student) | 90 | 79 | 79 | - (not touched) |
| Other student pages | 90 | 83 | 83 | - |
| Family home | 95 | 82.4 | 79.4 | a family whose children have all left reads "No children are linked" on the home, with no way to their bills (R8 never saw this page) |
| Child's portrait | 95 | 89 | 89 | - |
| Family tuition | 90 | 83 | 86 | - |
| Class reports | 90 | 87.4 | 87.4 | - |
| Family navigation | 90 | 88 | 84 | "Class reports · Báo cáo buổi học" wrapped to four lines in the phone bottom bar on every family page |
| Teacher home | 95 | 92 | 92 | - |
| Attendance page | 95 | 90 | 91 | - |
| Register sheet | 95 | 89.4 | 92.4 | - |
| Assignments and grading | 90 | 87.4 | 87.4 | - |
| Class page, tools, materials | 90 | 82 | 87.4 | - (R8's Major fixed and seen) |
| Teacher navigation | 90 | 84 | 84 | - |
| Teacher payroll page | 90 | 86 | 86 | - |
| Admin home | 95 | 85 | 87 | - |
| Directories and profiles | 90 | 84 | 87 | - |
| Class workspace and Schedule | 90 | 80 | 78 | the week grid opened cut across the weekend's afternoon lessons, the "earlier" cue over them: the opening scroll was clamped by the browser and C5's rules never ran |
| Reception, requests, approvals, data | 90 | 85 | 85 | - |
| Admin navigation | 90 | 85 | 85 | - |
| Finance overview and tuition lists | 90 | 79 | 79 | - |
| Payment dialogs and recorded payments | 90 | 73 | 77 | the safety panel and "Batch run still finishing" opened out of view, focus on the month field |
| Admin payroll and the month lock | 90 | 79 | 79 | - |
| Teacher's payroll page (finance view) | 90 | 80 | 80 | - |
| Reports and Checks | 90 | 80 | 80 | - |
| Lesson workspace | 95 | 79 | 81.8 | on a phone or tablet the approval bar never pinned: the shell's <main> was a scroll container that never scrolls |
| Lesson reports list and pilot reader | 90 | 82 | 86.4 | "teach the laptop" still on both lesson pages (the voice session's file; fixed there, 539537d0) |
| Voices admin | 95 | 83.4 | 86.4 | - |
| Sign-in, reset, claim, the bare address | 92 | 88.6 | 87.6 | - (performance rated 4: the phone gates are still missed, A41) |
| System screens and feedback | 92 | 88.4 | 88.4 | - |

**Read plainly:**

- Eleven of thirty-one interfaces rose, sixteen held, four fell.
- Most drops come from something seen for the first time: the family home with nobody studying now, the Schedule at real evening hours, and the phone bar after a rename. Sign-in fell one point because its performance gates are still missed.
- The highest scores: homework journey 92.6, register sheet 92.4 and teacher home 92 (bar 95), young home 91 (bar 95), attendance 91 (bar 95).
- The reviews found one shell fault behind three pages: the staff <main> made every `sticky` inside a page inert. The lead fixed it in the shell (81ca7578).

## Round C4: R8 independent re-reviews (1 Dec 2026, of checkpoint 7 at `b1a6ee8e`)

Fresh reviewer agents (Opus), none of them a builder, from the r8 screenshots (`E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r8`, 80 shots of the C4 states, made-up data, reduced motion forced) beside r7 and r6, and the code at `7fa2d612`. Files: `reviews/R8-*.md`. **No Blocker anywhere; no interface at its bar.** Every R7 Major is fixed or fixed in part (finance's lost-tab payment only in part). The corrective round C5 works from these files.

| Interface | Bar | R7 | R8 | New Majors at R8 |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 87 | 88 | - |
| Student home, young and early | 95 | 88 | 91 | - |
| Homework journey | 95 | 82 | 88 | while a child answers video homework the sheet has no primary action in view; the criteria come before the task |
| Lessons and reports (student) | 90 | 79 | 79 | - (not touched in C4) |
| Other student pages | 90 | 79 | 83 | - |
| Family home | 95 | 80 | 82.4 | - |
| Child's portrait | 95 | 85 | 89 | - |
| Family tuition | 90 | 83 | 83 | a family whose children have all left reads "No children are linked" above the bill still to pay |
| Class reports | 90 | 87.4 | 87.4 | - |
| Family navigation | 90 | 79 | 88 | - (no category under 4 now) |
| Teacher home | 95 | 89 | 92 | - |
| Attendance page | 95 | 89.4 | 90 | - |
| Register sheet | 95 | 88 | 89.4 | - |
| Assignments and grading | 90 | 82 | 87.4 | - |
| Class page, tools, materials | 90 | 83 | 82 | the class page's "Next lessons" says "Register not marked" for up to 60 s after a save beside the "Register saved" toast; its Mark attendance leaves the page |
| Teacher navigation | 90 | 80 | 84 | - |
| Teacher payroll page | 90 | 86 | 86 | - |
| Admin home | 95 | 83 | 85 | - |
| Directories and profiles | 90 | 84 | 84 | - |
| Class workspace and Schedule | 90 | 78 | 80 | at 1024 the week grid pushes today's lessons to the bottom edge (no lesson on the first screen at 1024 x 768) |
| Reception, requests, approvals, data | 90 | 83 | 85 | - |
| Admin navigation | 90 | 83 | 85 | - |
| Finance overview and tuition lists | 90 | 73 | 79 | - |
| Payment dialogs and recorded payments | 90 | 77 | 73 | a payment kept across a closed tab never expires, has no owner and survives sign-out, so "Send again" could credit a family twice after the money was entered another way; an interrupted Batch can send families twice; the pending panel was never captured (the preview wrote the old storage); Batch's total is cut off |
| Admin payroll and the month lock | 90 | 79 | 79 | - |
| Teacher's payroll page (finance view) | 90 | 80 | 80 | - |
| Reports and Checks | 90 | 80 | 80 | - |
| Lesson workspace | 95 | 81 | 79 | the Report region's first screen says nothing about readiness (a draft with problems looks the same as a ready one; Approve and the count to fix are below the photos) |
| Lesson reports list and pilot reader | 90 | 75 | 82 | - (the voice-groups intro "teaches the laptop": another session's file, reported) |
| Voices admin | 95 | 82 | 83.4 | - |
| Sign-in, reset, claim, the bare address | 92 | 89.6 | 88.6 | - (the bare address's Back trap and the reset page's unreachable notice: fixed by the lead after R8) |
| System screens and feedback | 92 | 86 | 88.4 | - |

**Read plainly:**

- Fourteen of thirty-one interfaces rose.
- The drops are the payment dialogs, the lesson workspace and the class page. All three come from things seen for the first time (the Report region, the pending panel's code, the new lessons block), not from a C4 regression.
- One finance drop is the lead's own: the in-flight record moved to localStorage without an owner or an age.
- The highest scores: teacher home 92 (bar 95), young home 91 (bar 95), attendance 90 (bar 95), portrait 89 (bar 95).

## Round C3: R7 independent re-reviews (1 Dec 2026, of the integrated candidate on main at `fefafc49`)

Fresh reviewer agents (Opus), none of them a builder. They worked from 166 screenshots of `fefafc49` (`E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r7`) and the code. The shots are made-up data with reduced motion forced; for the first time they include 768, 1024, 1440 and 1920 px widths and 200 % zoom of each portal's key screen. Files: `reviews/R7-*.md`. **No Blocker anywhere, and no interface at its bar.** Corrective round C4 works from these files.

| Interface | Bar | R6 | R7 | New Majors at R7 |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 84 | 87 | - |
| Student home, young and early | 95 | 87 | 88 | - |
| Homework journey | 95 | 83.4 | 82 | video homework still hands in through the old flow (kid recorder for every band, sheet closes, server words, English-only Seal) |
| Lessons and reports (student) | 90 | 79 | 79 | - |
| Other student pages | 90 | 76 | 79 | - |
| Family home | 95 | 80 | 80 | - |
| Child's learning portrait | 95 | 84 | 85 | - |
| Family tuition statement | 90 | 85 | 83 | a left child's bill says "Viewing:" another child; "still holds a charge" reads as owed (Vietnamese) with no paid / to-pay state |
| Class reports and the sibling switch | 90 | 81.4 | 87.4 | - |
| Family navigation | 90 | 81 | 79 | (Design consistency 3: header titles English only) |
| Teacher home | 95 | 89 | 89 | "Projected" printed 0 for a missing total (fixed by the lead in `50dafda4`) |
| Attendance page | 95 | 89.4 | 89.4 | - |
| Register sheet | 95 | 85 | 88 | - |
| Assignments and grading | 90 | 82 | 82 | - |
| Class page, tools, materials | 90 | 80 | 83 | - |
| Teacher navigation | 90 | 80 | 80 | - |
| Teacher payroll page (first scored) | 90 | - | 86 | - |
| Admin home | 95 | 85 | 83 | at 1024 px the Today column breaks names mid-word and the "Register not taken" badge becomes a three-line circle |
| Directories and profiles | 90 | 79 | 84 | the student Overview's "Session rate" shows the class fee, never the enrolment's own rate |
| Class workspace and Schedule | 90 | 77 | 78 | the week grid cuts names with "…" (the lead's `0f46f44c`; the house rule forbids it) and a long name stretches its box past the lesson's end |
| Reception, requests, approvals, Level Defence, data | 90 | 77 | 83 | - |
| Admin navigation | 90 | 83 | 83 | - |
| Finance overview and tuition lists | 90 | 76 | 73 | the Finance title breaks letter by letter at 1024 px (C3's longer header button) |
| Payment dialogs and recorded payments | 90 | 76 | 77 | a failed balance read shows as "Settled / No debt"; a payment in flight when the tab is lost leaves no hold |
| Admin payroll and the month lock | 90 | 79 | 79 | - |
| Teacher's payroll page (finance view) | 90 | 78 | 80 | - |
| Reports and Checks | 90 | 77 | 80 | - |
| Lesson workspace | 95 | 79 | 81 | - |
| Lesson reports list and pilot reader | 90 | 82 | 75 | the pilot reader's privacy line ("overnight", "the school laptop", "30 days") is no longer true |
| Voices admin | 95 | 85 | 82 | - |
| Sign-in, reset, claim | 92 | 85 | 89.6 | - |
| System screens and feedback | 92 | 83 | 86 | - |

**What R7 says about the evidence:**

- Several C3 states were not visible in the r7 shots. Some states need a click. Others the fixture dates move past: the finance "October" shots showed December, because the made-up months follow today's date. Several r7 files are byte-identical to r6.
- Reviewers judged those states from code, and named each one. C4 makes every state it builds reachable by its address, so it can be photographed.
- Score drops (admin home, the lesson reports list, Voices, tuition) mostly come from first-time captures (1024 px) or paths R6 never checked, not from C3 regressions.

## Round C2: R6 independent re-reviews (30 Nov 2026, of checkpoint 6 at `800907af`)

Fresh reviewer agents (never a builder) from 113 screenshots of `800907af` (`scratchpad/aurelia-cont-shots/r6`) and the code; files `reviews/R6-*.md` and the engineering review `QA-ENGINEERING-3.md` (C2: **0 Blockers, 0 Majors**, 7 Minors, all routed or recorded). After R6 a third corrective round (C3, one builder per portal) fixed every R6 Major and most Minors; **C3 was checked by the suites, the type-check and the lead's reading, not re-reviewed**, so the R6 scores below are the latest independent judgment and C3's effect on them is not scored.

| Interface | Bar | R5 | R6 | R6 Majors (all addressed in C3 unless said) |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 81 | 84 | - |
| Student home, young and early | 95 | 84 | 87 | - |
| Homework journey | 90 | 76 | 83.4 | sheet buttons wrapped at 375 px (C3: two rows below `sm`) |
| Lessons, a lesson, class reports (student) | 90 | 78 | 79 | - |
| Student other pages | 90 | 73.4 | 76 | class catalogue had no states (C3: skeleton, failed, empty) |
| Family home | 95 | 80 | 80 | - |
| Child's learning portrait | 95 | 81 | 84 | - |
| Family tuition statement | 90 | 82 | 85 | an unmarked lesson read "Present" (C3: "No mark yet"); a child who left could not be opened (C3: "Children who have left") |
| Family class reports and switch | 90 | 79 | 81 | - |
| Family navigation | 90 | 81 | 81 | - |
| Teacher home | 95 | 86 | 89 | - |
| Attendance page | 95 | 86 | 89.4 | - |
| Register sheet | 95 | 80 | 85 | a 700 ms Seal after every save (lead removed it, `4fdaded2`) |
| Assignments and grading | 90 | 80 | 82 | the bell opened the wrong tab (lead, `4fdaded2`) |
| Class page, tools, materials | 90 | 74 | 80 | first lesson at the fold (C3-ADM: single-class calendar) |
| Teacher navigation | 90 | 83 | 80 | (a defect R5 missed; not a regression) |
| Administrator home | 95 | 79 | 85 | - |
| Directories and profiles | 90 | 75 | 79 | "In class now" empty for a child in a class (C3) |
| Class workspace, Schedule, session dialogs | 90 | 70 | 77 | Schedule's first screen without a lesson (C3) |
| Reception, requests, approvals, Level Defence, data | 90 | 70 | 77 | Feedback tab off screen (C3); Voices hidden until scrolled (C3) |
| Admin navigation | 90 | 83 | 83 | - |
| Finance overview and tuition lists | 90 | 72 | 76 | closed month: Summary vs Recorded explained only in a tooltip (C3: in words) |
| Payment dialogs and recorded payments | 90 | 71 | 76 | Single Family ignored the no-answer guard (C3: one guard for both) |
| Admin payroll and month lock | 90 | 74 | 79 | - |
| Teacher's own payroll page | 90 | 80 | 78 | the floating tools button over amounts (lead, `4fdaded2`) |
| Reports and Checks | 90 | 74 | 77 | - |
| Lesson workspace | 95 | 77 | 79 | the Report editor was the old one (C3: rebuilt) |
| Lesson reports list and pilot reader | 90 | 77 | 82 | - |
| Voice recognition administration | 95 | 82 | 85 | - |
| Sign-in, reset, claim | 92 | 86.6 | 85 | reset page's submit below the fold at 390 (C3) |
| System screens and public feedback form | 92 | 79 | 83 | - |

**Honest headline:** across three rounds every portal rose (lowest R5 70 -> R6 77; highest 87), with no Blocker and no engineering Major left; **no interface has reached its bar** in an independent review. What separates the R6 scores from the bars, in the reviewers' words: visual craft and motion judged "excellent but not exceptional" and never watched in motion on a real device; states built by C2/C3 not yet captured in screenshots (the reviewers judged several from code); Vietnamese drafts without a native reader; and owner decisions (`HANDOFF.md`, `KNOWN_ISSUES.md` A34-A38).

## Continuation round C1: R5 independent reviews (30 Nov 2026, of the candidate on main after checkpoints 1-4)

Fresh reviewer agents (Opus), none of them a builder, from 123 rendered screenshots (`scratchpad/aurelia-cont-shots/r5`, made-up data, reduced motion forced) and the code at `9650495d`+. Files: `reviews/R5-STUDENT.md`, `R5-FAMILY.md`, `R5-TEACHER.md`, `R5-ADMIN.md`, `R5-FINANCE.md`, `R5-LI-AUTH.md`, and the engineering review `QA-ENGINEERING-2.md` (0 Blockers, 1 Major fixed by the lead in `acb94164`, 8 Minors routed). **No interface reached its bar; no Blocker anywhere.** Corrective round C2 (one builder per portal) is working from these files.

| Interface | Bar | Before C1 (latest) | R5 | Majors open at R5 |
|---|---|---|---|---|
| Student home, teen and junior | 95 | 77 (R4) | 81 | hand-in moment under the sheet; grade moment behind the sheet |
| Student home, young and early | 95 | 77 (R4) | 84 | as above |
| Homework journey (list, sheet, hand-in, saved result, retry) | 90 | 70.6 (R2) | 76 | as above |
| Lessons, a lesson, class reports (student) | 90 | 78 (R2) | 78 | - |
| Student other pages (work, gallery, videos, schedule, Defend, Record, vocabulary, not in a class) | 90 | 68 / 73 (R2) | 73.4 | schedule breaks at 390 px |
| Family home | 95 | 80 (R4) | 80 | - |
| Child's learning portrait | 95 | 79 (R4) | 81 | - |
| Family tuition statement | 90 | 86 (R2) | 82 | no child named when the roster read fails |
| Family class reports and sibling switch | 90 | - | 79 | as above |
| Family navigation | 90 | 77 (R4) | 81 | - |
| Teacher home | 95 | 83 (R4) | 86 | - |
| Attendance page | 95 | 81 (R4) | 86 | - |
| Register sheet | 95 | 75 (R4) | 80 | focus in the search box; 2.5 children per phone screen |
| Assignments and grading | 90 | 77 (R2) | 80 | grading shows no work in a phone's first screen |
| Class page, in-lesson tools, materials | 90 | 74 / 77 (R2) | 74 | class context passed by one link only |
| Teacher navigation | 90 | 80 (R4) | 83 | - |
| Administrator home | 95 | 81 (R4) | 79 | "unpaid in N months" can name a paid debt; stale balances after a payment; family link lands without a balance |
| Directories and profiles | 90 | 80 / 66 (R2) | 75 | long names squeezed beside actions at 1280 |
| Class workspace, Schedule, session dialogs | 90 | 70 / 66 (R2) | 70 | lesson list hidden until scrolled; Schedule's first screen shows no lesson |
| Reception, requests, approvals, Level Defence, data | 90 | 71 / 74 (R2) | 70 | access-card link to a missing tab; "… ago" date in US order |
| Admin navigation | 90 | 81 (R4) | 83 | - |
| Finance overview and tuition lists | 90 | 68 (R2) | 72 | Summary and Recorded name different figures alike; a child priced in error left out silently; phone first screen without figures |
| Payment dialogs and recorded payments | 90 | 75 (R2) | 71 | batch "Failed" after no answer invites a double payment; close with failures shows success |
| Admin payroll and month lock | 90 | 83 (R2) | 74 | Payroll link drops months outside its window; "open" said when not known; frozen total not shown |
| Teacher's own payroll page | 90 | 83 (R2) | 80 | - |
| Reports and Checks | 90 | 76 / 79 (R2) | 74 | Executive and Summary net profit from different sources, said to be the same |
| Lesson workspace | 95 | 75 (R2) | 77 | the player stops after the first part on a reload; a voice guess printed like a name; failed reads said as "none" |
| Lesson reports list and pilot reader | 90 | 70 (R2) | 77 | menu highlight lost on a filtered list (fixed by the lead, `4ddd7818`) |
| Voice recognition administration | 95 | 78 (R2) | 82 | - |
| Sign-in, reset, claim | 92 | 82 / 80 (R2) | 86.6 | the reset page never says which account it changes |
| System screens and the public feedback form | 92 | 80 (R2) | 79 | - |

Where scores went down (payments 75 -> 71, payroll 83 -> 74, family statement 86 -> 82, admin home 81 -> 79), the reviews name new truth findings in what C1 added (more figures now carry definitions and links, so mismatches between them became visible) rather than regressions of existing behaviour; each is in the C2 builders' briefs.

## Every interface, as last reviewed before C1 (30 Nov 2026)

"Rounds" is how many build-and-correct rounds the area has had. A dash means not reviewed in that pass.

| Interface | Bar | First review | Latest review | Rounds | State of the latest findings |
|---|---|---|---|---|---|
| Administrator home | 95 | 63 | 81 (R4) | 4 | lead fixed two Majors (register link, page names); round 5 running for the rest; the overdue figure needs a server read |
| Admin navigation | 90 | 64 | 81 (R4) | 2 + lead | page names fixed by the lead after R4 |
| Teacher home | 95 | 67 | 83 (R4) | 4 + lead | lead fixed the hero and row layout after R4; round 5 running for Minors |
| Attendance page | 95 | 64 | 81 (R4) | 4 | round 5 running for Minors |
| Register sheet | 95 | 62 | 75 (R4; 80 at R3) | 4 + lead | R4 marked it down for two things round 4 added beside Save (a "Register saved" label that the lead had ruled, and a count of rows "not looked at"); the lead removed both after R4; round 5 running for the phone layout |
| Teacher navigation | 90 | - | 80 (R4) | 2 + lead | - |
| Family home | 95 | 57 | 80 (R4) | 4 | round 5 running; two categories wait on the owner's homework-point decision |
| Child's learning portrait | 95 | 59 | 79 (R4) | 4 | round 5 running |
| Family navigation | 90 | 75 | 77 (R4) | 2 | waits on the same owner decision |
| Student home, teen and junior | 95 | 70 | 77 (R4) | 4 | lead fixed two Majors (the week on a Sunday, an unrecorded bonus promised); round 5 running |
| Student home, young and early | 95 | 67 | 77 (R4) | 4 | round 5 running |
| Learning journey and progress ring | 95 | 74 | 84 (R4) | 4 | round 5 running |
| Student navigation | 90 | 73 | 80 (R4) | 2 | - |
| Sign-in and sign-up | 92 | 72 | 82 (R2) | 2 | every category 4 or better; lead fixed the one new Major (text from the link's address); round 3 running for Minors |
| Password reset and claim access | 92 | 63 | 80 (R2) | 2 | as above |
| System screens (loader, offline, error, not found) | 92 | 77 | 80 (R2) | 2 | as above |
| Family tuition statement | 90 | 80 | 86 (R2) | 2 | round 3 running |
| Finance overview and tuition lists | 90 | 68 | 68 (R2) | 2 | round 3 running (two truth Majors on the Summary) |
| Payment dialogs and recorded payments | 90 | 70 | 75 (R2) | 2 | round 3 running |
| Admin payroll and month lock | 90 | 77 | 83 (R2) | 2 | round 3 running |
| Teacher's own payroll page | 90 | 77 | 83 (R2) | 2 | round 3 running |
| Reports > Checks | 90 | 73 | 79 (R2) | 2 | round 3 running |
| Reports (executive, operational, forensic, audits) | 90 | 76 | 76 (R2) | 2 | round 3 running |
| Admin directories and create dialogs | 90 | 64 | 80 (R2) | 2 | round 3 running |
| Admin profiles | 90 | 62 | 66 (R2) | 2 | round 3 running |
| Class workspace | 90 | 61 | 70 (R2) | 2 | round 3 running |
| Schedule and session dialogs | 90 | 62 | 66 (R2) | 2 | round 3 running; the shared guard dialogs are excluded by an earlier owner ruling |
| Account, admin users, data tools | 90 | 65 (*) | 74 (R2) | 2 | round 3 running |
| Reception, feedback form, enrolment requests, access cards | 90 | 70 | 71 (R2) | 2 | round 3 running |
| Automation, attendance repair, Stars Sync | 90 | 70 | 71 (R2) | 2 | round 3 running |
| Assignments overview, journal, Level Defence, student-work gallery | 90 | 55 | 72 (R2) | 2 | round 3 running |
| Child picker, announcements, assistant panel | 90 | 70 | 71 (R2) | 2 | round 3 running |
| Teacher assignments and grading | 90 | 69 | 77 (R2) | 2 + lead | round 3 running |
| Teacher class page and in-lesson tools | 90 | 67 | 74 (R2) | 2 | round 3 running |
| Teacher materials and records | 90 | 68 | 77 (R2) | 2 | round 3 running |
| Student homework | 90 | 71 | 71 (R2) | 2 | round 3 running (a streak bonus promised and never recorded; layout) |
| Defend My Level, record, vocabulary review | 90 | 69 | 73 (R2) | 2 | round 3 running |
| Student lessons, a lesson, class reports | 90 | 69 | 78 (R2) | 2 + lead | round 3 running |
| Student work, gallery, videos, resources, journal, schedule, analytics | 90 | 58 | 68 (R2) | 2 | round 3 running |
| Not in a class (inactive landing, demo) | 90 | 73 | 73 (R2) | 1 | not changed since the first review |
| Lesson workspace (flagship) | 95 | 67 | 75 (R2) | 2 | round 3 running (four places still state what the page cannot know) |
| Lesson reports list | 90 | 62 | 70 (R2) | 2 | round 3 running |
| Voice recognition administration | 90 | 77 | 78 (R2) | 2 | round 3 running |

(*) The first review of this interface printed 75; its own category ratings add up to 65 (found by the second reviewer).

Not reviewed by an independent agent: the shared design system and motion system as such (judged by the lead from the two showcase pages), and motion in a browser on any page.

## What the numbers say

- **Every area improved or held, none passed.** First reviews ran 55 to 80. Every area has now been reviewed at least twice; the latest scores run 66 to 86. One score went down between reviews (the register sheet, 80 to 75) because a corrective round added two untrue things beside Save; both were removed afterwards.
- **The homes have levelled off around 80.** Four rounds each: admin 63, 75, 81, 81; family 57, 77, 80, 80; student 70, 76, 76, 77; teacher 67, 79, 83, 83. The third and fourth rounds added 0 to 5 points. More rounds of the same kind will not reach 95.
- **What separates 80 from 95, in the reviewers' words:** the screens are now correct, calm and consistent, and rated "excellent but not exceptional" on craft, hierarchy and motion. Motion in particular cannot score high: it has only ever been judged from code, never watched. Several categories are held under 4 by things outside a redesign: an owner decision (what a parent's visit to Homework records; where an admin lands after sign-in), or a figure that needs a server function (overdue balances).
- **The reviews earned their keep on truth, not on polish.** Each one found real defects, several of them live today and older than this project: a parent seeing 0 of 0 lessons, a failed read drawn as zeros or "all present", a profit shown without payroll, an "Import successful" after a failed import, a model's words shown to a child as the teacher's, bonuses promised that have never once been recorded, a password in the shipped site. Those are fixed on the branch or listed in `KNOWN_ISSUES.md`.
- **No review found a changed write, price, permission or auth call** beyond the ones the lead approved and listed in `IMPLEMENTATION_LEDGER.md` and `SECURITY_REVIEW.md`.

## The lead's stopping rule

One last corrective round is running in every area, limited to the defects the latest reviews named (truth, safety, accessibility, layout breaks), not open-ended polish. After it merges and passes the type-check, the suites and a build, the work stops for the owner's review. That last round will not have been independently re-reviewed: its changes are checked by the lead's reading of each diff and by the automated checks only, and this file says so rather than carry a score nobody gave. Reaching the 95 and 90 bars would need things this loop cannot supply by itself: the owner's decisions listed in `HANDOFF.md`, a few small server changes (`KNOWN_ISSUES.md`), a person watching the motion on a real phone, and a native reader for the Vietnamese.
