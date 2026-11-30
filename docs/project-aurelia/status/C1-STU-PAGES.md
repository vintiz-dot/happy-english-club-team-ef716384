# C1 STU-PAGES status

Where I am / next step: all listed findings implemented and committed on `aurelia/c1-stu-pages`; waiting for the lead to integrate, run tsc and render the pages. Nothing was type-checked or run on this machine (shared; rules forbade it).

## What changed (one line per finding)
- m1 lesson page: `StudentLessonDetail.tsx` titles the notes "Notes your teacher edited" when `transcript_speaker_metrics.edited_by_teacher` is true, else "Notes from the lesson recording" (not checked). The counted figures stay "The computer's estimate". No model level shown. New copy `lesson.machine.titleChecked` / `bodyChecked` in `studentLessons.ts` (Vietnamese drafts).
- m13: stale comment rewritten; dead `lesson.machine.level` key deleted.
- m9: `StudentClassLeaderboard.tsx` board line uses `shownPoints(board, self, active)` (the board's own figure for the tab / per-lesson / total) and `BiText` (Vietnamese beneath). Read unchanged.
- m10: `QuestLogTab.tsx` says "Homework progress / Attendance / Homework list / Done / N% done / No homework yet" through new `an.hw.*` keys in `studentPages.ts` (bilingual). No "Mission" or "Quest" left. The modal's `exit` already sits inside AnimatePresence; the stagger now uses `stagger()` and `dur.reveal` (last item 80 ms, not 0.5 s).
- m16: `StudentRecord.tsx` statuses are a plain icon-and-words line (no pill, no wrap-in-pill); `studentWalls.ts` Vietnamese now says "con" and "Cô/thầy" throughout.
- m18: `InactiveStudentLanding.tsx` rebuilt: `Page` + `PageHeader` (welcome, what is kept), `Split` with the class catalogue as the one action and "what you can still open" as equal-height `SurfaceLink` rows; `Surface` not `Card`; same reads. `DemoDashboard.tsx` was already `Page` + `Split` + `Section` with its gate and no made-up ranks, so left as is.
- Videos: `VideoProgressCard.tsx` trend is calm and specific ("Your latest videos scored higher than your first ones."), no emoji; grade badges in sentence case ("Great job", "Good try"); "Needs Help" shows as "More practice". Stored grade values unchanged.
- SRS deck: `SrsReviewDeck.tsx` renders the "Fix-It deck" title and a state line in every state (loading, failed, no account, finished, cards) via one frame; empty/error headings drop to h3. On /student/vocabulary it already sits inside `Page`/`PageHeader`.
- Other: heatmap tab's teacher comment wraps (`break-words`) instead of `truncate`.
- Not done: m12 (five bilingual components), by instruction.

## Preview URLs and expected results (`?screen=...&state=ok|error|empty|loading&theme=light|dark&born=...`)
- `student-lesson` (default fixture, not edited): title "Notes from the lesson recording", body says not checked.
- `student-lesson-checked` (new, needs registration): title "Notes your teacher edited"; figures still headed "The computer's estimate"; no level.
- `student-record` at 1280: each row's status is a single line under the title, no pill; with `born=2020` Vietnamese says "Cô/thầy".
- `student-videos`, `student-defend` unchanged except the videos card: trend sentence has no emoji, badges "Great job".
- `student-srs`: heading "Fix-It deck" present in all four states (the harness page is a bare Layout, see below).
- `student-inactive`: header "Welcome back, Phương"; catalogue left, level ring and three rows right at 1280; on 390 the catalogue comes first, rows below; rows equal height.
- `student-demo`: unchanged.
- Class board (student-home > class board): the "N points" line equals the number on the child's board row; open a child's analytics pop-up, Homework tab: "Homework progress", "Homework list".

## Needs the lead
- Register the new screens: in `preview/visual-ux/main.tsx` / fixtures wherever `STUDENT_SCREENS` is merged add `...C1_STU_PAGES_SCREENS` from `./screens/c1stupages`, and add `"student-lesson-checked": "student"` / path `/student/lessons/les-1` to the role and path maps in `fixtures.ts` if they are keyed there.
- `preview/visual-ux/SrsPage.tsx` mounts the deck bare, so `student-srs` still looks like an island in the harness: point it at the Vocabulary page (`/student/vocabulary`, tab Fix-It) or wrap it in `Page`.
- m1 also wants the real fact: check how often `edited_by_teacher` is true on live rows (needs data).
- Suites: none of the pure suites in `scripts/` reference these files; nothing to run directly.

## Unfinished
- m12 and the schedule/m15 items belong elsewhere. 375 px was checked from the code only (grids are one column below sm; no fixed widths); the lead's render is the proof.

## Review note
- Code review pointed out that `edited_by_teacher` means a person changed the row, not that every line was approved, so the wording says "edited", not "checked / made right". Whether analyze-transcript clears the flag when it regenerates a row is for the lead to confirm; if it does not, the label can be stale.
