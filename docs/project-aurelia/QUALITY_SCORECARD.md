# Quality scorecard

Scores are structured judgments by independent reviewer agents (never the builder), from rendered screenshots of the preview (made-up data, reduced motion forced) and from the code, on the owner's rubric (`REVIEW_BRIEF.md`). They are not measurements, and two reviewers can differ by a few points on the same screen. Bars: homes and flagship areas 95, navigation and other interfaces 90, sign-in 92, and no rubric category under 4 of 5. Every review file is in `reviews/`; their "Verified in code" sections carry the technical findings.

**No interface has reached its bar.** That is the honest headline. What the numbers do show is in the last section.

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
