# Known issues

## A. Defects that predate this project and are on the live site today

Found by the investigations and reviews. "Fixed on the branch" means fixed in the integration branch only: nothing here reaches the site until the owner ships it.

| # | What a person meets | Where | State |
|---|---|---|---|
| A1 | The create-administrator form had a "Use Test Admin" button filling a fixed e-mail and a password kept in the source, so the password is readable in the shipped site. A migration of Oct 2025 refers to that account. | `AdminUsersManager.tsx` | Button and credentials removed on the branch. **The account itself must be checked and removed or its password changed by the owner.** |
| A2 | A parent sees 0 of 0 lessons attended for every child: the family home filtered attendance on a `date` column the table does not have, and a silent fallback showed zeros. | `FamilyDashboard.tsx` | Fixed on the branch: the date is the lesson's, only held lessons count, a failed read says so. |
| A3 | A signed-out visitor who scans the reception QR code is sent to sign-in instead of the feedback form. | `StartupGuard.tsx` | Fixed on the branch (`/feedback` is public). |
| A4 | A parent whose connection drops while claiming access is told their code is invalid. When a claim succeeds but the automatic sign-in fails, they land on sign-in with an English failure message and no hint of which e-mail to use. | `ClaimAccess.tsx`, `Auth.tsx` | Being fixed in the sign-in corrective round (the call is unchanged; the answer is read correctly). |
| A5 | The daily check-in promises "+1 XP" that is never recorded: the insert uses a point type the table's check constraint rejects, and the error is ignored. | `useLoginChallenge.ts`, migration 20261023090000 | The promise is being removed from the screens. Paying the point needs a migration: owner's decision. The failing insert still runs every day. |
| A6 | Daily challenges promised "+20 XP" and "+15 XP" that no code awards. | `StudentDashboard.tsx`, `DailyChallengesCard.tsx` | Fixed on the branch: no XP figure without an award behind it. |
| A7 | Old ungraded homework can drop out of the teacher's grading list (newest 100 submissions, graded ones included, filtered in the browser). | `HomeworkGradingList.tsx` | Fixed on the branch: "to grade" is asked of the database, oldest first. |
| A8 | A failed register read showed every child as Present, and Save would have saved that. | `AttendanceDrawer.tsx` | Fixed on the branch: an error with Retry; Save hidden until a read succeeds. |
| A9 | Going offline replaced the whole app with an offline screen and reloaded on reconnect: a running lesson recording or unsaved work was lost. | `App.tsx` | Fixed on the branch: a notice over the still-running app. |
| A10 | Not-yet-enrolled children were shown made-up ranks and medals. | `DemoDashboard.tsx` | Fixed on the branch. |
| A11 | Several forms showed blank fields when their read failed, and Save would have written blanks over real data (class settings, the homework edit dialog, the video rubric editor, school bank details). | named files | Fixed on the branch where found; reported by builders, the class-settings one confirmed by a reviewer. |
| A12 | Closing a payroll month, deleting an expenditure and several reception actions happened on one click or behind the browser's plain confirm box. | finance and reception files | Fixed on the branch: named confirmations that stay open until the server answers. |
| A13 | The teacher profile's notes box said "Notes saved successfully" and saved nothing. | `TeacherProfileFilesNotes.tsx` | The message now tells the truth. Saving notes needs a table: owner's decision. |
| A14 | The journal had no way to start a new entry since the 16 Nov staff release. | journal views | Restored on the branch; the owner should confirm the removal was not deliberate. |
| A15 | The overdue balances on the admin home are worked out in the browser from every past invoice and ignore the carried balances, so a family in credit can read as overdue. | `AdminAlerts.tsx` | Wording changed to "may be overdue" on the branch. A correct figure needs one server function (spec in `status/ADM-HOME.md`). |
| A16 | A family can read a lesson only while the child's enrolment in that class is current, so the family register loses lessons of a class the child left; the same rule lets a lesson note of a class the child left be read through the notes table. | sessions and lesson-notes policies | The page says the list may be incomplete. The real fix is a dated policy (migration): owner's decision. |
| A17 | Password rules differ between screens (6 characters and 8). | `Auth.tsx`, `ResetPassword.tsx`, `ChangePassword` | Each screen states its own rule. Unifying them is the owner's decision. |
| A18 | Screens say audio "never leaves" the school laptop and is "kept 3 hours", while the server pipeline sends audio to transcription services and a migration keeps it up to 7 days. | recorder and transcript screens | Not touched: privacy wording is the owner's. |
| A19 | A child's lesson page shows text a model wrote under the heading "Your teacher says", a model-made "Your level this lesson" badge, and machine-counted speaking figures (share of class talk, times spoken, questions asked). The school's own rule is that a model-made level is staff-only until a teacher approves it. | `StudentLessonDetail.tsx`; rows of `transcript_speaker_metrics` written by `analyze-transcript` | On the branch: the level badge is no longer shown to a child; the texts and figures are under one heading that says they are the computer's notes from the recording, not checked by the teacher. The child's login can still read the row: closing that is a policy change. **Owner decides whether a child should see any of it.** |
| A20 | A teaching assistant, or a teacher who cannot see a recording, is told "nothing was recorded"; a teacher whose colleague holds the report is told the audio was "deleted before a transcript was made". Both are guesses from an empty read. | lesson report pages | Fixed on the branch: the page says a recording or report is not visible to this login, and says "nothing was recorded" only to a login that could have seen one. |
| A21 | A failed read of the teacher's classes looks like "no classes": a class can vanish from My classes and from the grading count with nothing said. | `src/lib/teacherAccess.ts` | Fixed on the branch: the read fails visibly. |
| A22 | The class board tells a child "38th of 40 in the whole school" and the analytics pop-up labels classmates CHAMPION / ELITE / WARRIOR. | student leaderboard and pop-up | On the branch: no titles; the whole-school position only for the top ten. A display rule set by the lead; the owner may prefer another. |
| A23 | The "+1 XP" daily check-in insert also names a `reason` column the points table does not have, so it has never been recorded. | `useLoginChallenge.ts` | The screens and the toast no longer promise the point. The insert itself is unchanged (it fails as before). Paying the point is the owner's decision (see A5). |

## B. Introduced by this project and still open

| # | What | State |
|---|---|---|
| B1 | No interface has passed its quality bar yet (`QUALITY_SCORECARD.md`). | Corrective rounds running. |
| B2 | Motion has not been watched in a browser by anyone; every render so far forces reduced motion. | Open. |
| B3 | The register's marking changed from tap-to-cycle to choosing Present / Absent / Excused directly. | Awaiting the third review and the owner's view. |
| B4 | The admin menu has seven headings where six were agreed earlier; the junior phone bar has five buttons where it had six. | Awaiting the owner's view. |
| B5 | The old admin Voices header's sentence about voiceprints not leaving the laptop is no longer shown. | Awaiting the owner's wording. |
| B6 | About 500 new strings have Vietnamese drafts that no native reader has checked. | A list for a reader is still to be compiled into `docs/VIETNAMESE_DRAFTS.md`. |
| B7 | Not restyled, by decision: the display boards, the reception TV app, the recorder's capture screens, lesson decks and flipbooks, the two large Stars Sync files, the shared session-guard dialog. | Recorded in the ledger. |

## C. Not verified

See `TEST_MATRIX.md`: no production build, no lint run, no real device, no screen reader, no performance measurement, no workflow against a real backend.
