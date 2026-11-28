# Quality scorecard

Scores are structured judgments by independent reviewer agents (never the builder), from rendered screenshots of the preview (made-up data, reduced motion forced) and from the code, on the owner's rubric (`REVIEW_BRIEF.md`). They are not measurements. Bars: homes and flagship areas 95, navigation and other interfaces 90 (auth 92), no rubric category under 4 of 5. Every review file is in `reviews/`. "Verified in code" sections of those files carry the technical findings.

Status words: PASS, NEEDS REFINEMENT, NOT YET REVIEWED, BLOCKED (cannot pass without an owner decision or a backend change; the item is named).

## Reviewed so far (30 Nov 2026)

| Interface | R1 | R2 | R3 | Status | Latest corrective round |
|---|---|---|---|---|---|
| Administrator home | 63 | 75 | 81 | NEEDS REFINEMENT; performance capped at 3 by the browser-side overdue read (backend) | round 4 merged, not yet re-reviewed |
| Admin navigation | 64 | - | 83 | NEEDS REFINEMENT | round 4 (labels, footer) merged, not yet re-reviewed |
| Teacher home | 67 | 79 | running | - | round 3 merged |
| Attendance page | 64 | 70 | running | - | round 3 merged |
| Register sheet | 62 | 77 | running | - | round 3 merged, plus a lead fix (name column) |
| Family home | 57 | 77 | 80 | NEEDS REFINEMENT | round 4 running |
| Child's learning portrait | 59 | 74 | 78 | NEEDS REFINEMENT | round 4 running |
| Family navigation | 75 | - | 77 | NEEDS REFINEMENT; 3 points wait on the owner's homework-point decision | - |
| Student home, teen and junior | 70 | 76 | 76 | NEEDS REFINEMENT | round 4 running |
| Student home, young and early | 67 | 76 | 77 | NEEDS REFINEMENT | round 4 running |
| Learning journey and progress ring | 74 | 77 | 81 | NEEDS REFINEMENT | round 4 running |
| Student navigation | 73 | - | 80 | NEEDS REFINEMENT | - |
| Sign-in and sign-up | 72 | | | NEEDS REFINEMENT | round 2 running |
| Password reset and claim access | 63 | | | NEEDS REFINEMENT | round 2 running |
| System screens (loader, offline, error, not found) | 77 | | | NEEDS REFINEMENT | round 2 running |
| Family tuition statement | 80 | | | NEEDS REFINEMENT | round 2 running |
| Finance overview and tuition lists | 68 | | | NEEDS REFINEMENT | round 2 running |
| Payment dialogs and registers | 70 | | | NEEDS REFINEMENT | round 2 running |
| Admin payroll and month lock | 77 | | | NEEDS REFINEMENT | round 2 merged, not yet re-reviewed |
| Teacher's own payroll page | 77 | | | NEEDS REFINEMENT | round 2 merged, not yet re-reviewed |
| Reports > Checks | 73 | | | NEEDS REFINEMENT | round 2 merged, not yet re-reviewed |
| Reports (executive, operational, forensic, audits) | 76 | | | NEEDS REFINEMENT | round 2 merged, not yet re-reviewed |
| Admin directories | 64 | | | NEEDS REFINEMENT | round 2 running |
| Admin profiles | 62 | | | NEEDS REFINEMENT | round 2 running |
| Class workspace | 61 | | | NEEDS REFINEMENT | round 2 running |
| Schedule and session dialogs | 62 | | | NEEDS REFINEMENT; the shared guard dialog is excluded by an earlier owner ruling | round 2 running |
| Account, admin users, data tools | 75 | | | NEEDS REFINEMENT | round 2 running |
| Reception, feedback form, enrolment requests, access cards | 70 | | | NEEDS REFINEMENT | round 2 running |
| Automation, attendance repair, Stars Sync | 70 | | | NEEDS REFINEMENT | round 2 running |
| Assignments overview, journal, Level Defence, student-work gallery | 55 | | | NEEDS REFINEMENT | round 2 running |
| Child picker, announcements, assistant panel | 70 | | | NEEDS REFINEMENT | round 2 running |

## Not yet reviewed (reviews running)

Teacher: assignments and grading; class page and in-lesson tools; materials and records. Student: homework; Defend My Level, record, vocabulary; lessons and class reports; work, gallery, videos, resources, journal, schedule, analytics; the not-in-a-class states. Lesson Intelligence: the lesson workspace; the lesson reports list; voice recognition administration. Shared design system and motion system (judged by the lead from the two showcases; no independent review yet). The whole change: engineering review `QA-ENGINEERING-1`.

## What the scores say, honestly

- No interface has passed. First drafts scored 55 to 80; each corrective round has added between 3 and 20 points; third rounds added 3 to 6. The reviewers are strict by design ("3 means ordinary").
- Every review so far has confirmed that no write, guard, security-sensitive call or money calculation changed, with the changes named in `IMPLEMENTATION_LEDGER.md` as the only read changes.
- The reviews have also found defects that predate this project and are live today (see `KNOWN_ISSUES.md`): the family attendance read, the claim page's wrong message on a failed connection, the daily check-in point that is never recorded, the test-admin shortcut.
- Items that cap a score and are not the builders' to resolve are listed as owner decisions in `HANDOFF.md`.
