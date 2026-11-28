# R2-TEACHER-PAGES: second independent review (TCH-GRADING, TCH-CLASSROOM, TCH-MATERIALS, round 2)

Assignments and grading: 77/100 - NEEDS REFINEMENT
Class page and in-lesson tools: 74/100 - NEEDS REFINEMENT
Materials and records: 77/100 - NEEDS REFINEMENT

Reviewer: independent, read-only. Code read at HEAD `d6a3f30e` (integration branch): the round's merge `98ebedf6` against its first parent, the lead's `6bfab7b8` on the early bonus, and the packages against the base `a553c4d7` (excluding `src/components/teacher/day`). Screenshots in `scratchpad/aurelia/review/r5/` (made-up data, reduced motion forced). Motion judged from code, not seen. Dialogs, the failed-award strip, the refusal view and the video-review focus are not in any screenshot: judged from code only. No tsc, vite, tests, dev server or database were run.

The round did most of what R1 asked, and the safety-critical ones (video work never in the text panel, no blind award retry, no awardable grid on a failed read, honest access errors) are done properly. What keeps all three interfaces under the bar is (1) three truth problems the round either left or introduced, one of them a repeat of R1's "inert fix" pattern, and (2) the rubric itself: with every category at 4 an interface scores 80, so 90 needs several 5s, and nothing here is yet exceptional.

## 2. Scores

### Assignments and grading

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | `t-grade-1280.png`: one filled "Grade this work", the rest outline, no warn badge on waiting rows, "Homework sheet (PDF)" says what it is; but `t-grade-error-1280.png` y 520-600 shows the class-filter alert broken over three lines (icon alone, text, button) and two stacked "Try again" for one failure. |
| Information hierarchy and usability | 15 | 4 | 12 | Oldest-first queue, a count line that says how many are videos, "Show class" no longer mistaken for the form's Class; the Calendar dead end is gone. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged and correct: one 180 ms exit gated on motion level, chevron rotate on `duration-hec-tab`, nothing replays. |
| Functional completeness | 15 | 3 | 9 | Video refusal is complete on every path and the failed state now renders (`t-grade-error-1280.png`); but the early-bonus disclosure and named confirm still promise "5 points come off" when the data says no points will (Major N3), and the reversal is offered for every submission, reward or not. |
| Navigation and discoverability | 10 | 4 | 8 | `?tab=` contract kept, Calendar folds to Create; the quick-jump entry "Homework calendar" (`src/lib/navSections.ts:189`) now lands on Create without saying so. |
| Responsive behaviour | 8 | 4 | 6.4 | `t-grade-375.png`: no overflow, full names, full-width actions, chips wrap to two rows cleanly. |
| Accessibility | 7 | 4 | 5.6 | Points field no longer submits on Enter, refusal view focuses the safe "Review the video", `aria-current` on the focused child's video, `aria-describedby` on the class filter error. |
| Performance | 5 | 4 | 4 | One extra column on the existing read; `waitingById` rebuilt per render over at most 501 rows, negligible. |
| Design consistency | 5 | 4 | 4 | "Draft, not approved", "d MMM yyyy" read-back under the native date field; the class filter alert is the only place an error line is laid out this way. |
| **Total** | | | **77** | |

### Class page and in-lesson tools

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | `t-class-1280.png`: the engagement card is now one sentence, one meter, one list; one filled primary ("Give points"); `t-grid-1280.png` Absent in words on a muted card. On the phone (`t-class-375.png` y 430-480) the meter sits under the "Show the children" toggle, detached from the sentence it illustrates. |
| Information hierarchy and usability | 15 | 3 | 9 | On a desktop the HUD still owns the first screen above the tabs, and the week calendar still opens hours before the lesson (`t-class-1280.png` y 915: 02:00, lesson at 03:26 low in the fold; `GlobalCalendar`, not the package's file, but this interface). |
| Animation and interaction (code) | 15 | 4 | 12 | Press tokens, the HUD chevron on `duration-hec-tab`, the Checking spinner `motion-reduce:animate-none`; voice card timings untouched. |
| Functional completeness | 15 | 3 | 9 | The card no longer re-sends an award and the grid never draws cards on a failed read; but the toast fired with the same failure still says "Failed to award skill" (Major N2), the card's "could not be read either" line can never be seen (Minor N6), and the in-lesson Leaderboard and Teams tools say "No classes yet" on a failed read (Minor N7). |
| Navigation and discoverability | 10 | 4 | 8 | `?tab=` contract unchanged; "Board" below `sm`; "Back to my classes" / "Ask the office for access" say where they go. |
| Responsive behaviour | 8 | 4 | 6.4 | `t-class-375.png`: the HUD folds to one line and the tab strip fades at its edge ("Materials" visibly fading), so the tabs rise into the first screen; the calendar's controls below them wrap into five rows (not this package). |
| Accessibility | 7 | 4 | 5.6 | `aria-expanded`/`aria-controls` on the fold, each chip's state in `sr-only` words, the failure strip in `role="alert"`, the HUD a `section` with an `h2`. |
| Performance | 5 | 4 | 4 | Refs for the onError snapshot and the check; the check re-uses the grid's own query instead of a new one. |
| Design consistency | 5 | 4 | 4 | "Bulk mode", "Select all", "No access" sentence case; breadcrumb still "Cls T1" (shell). |
| **Total** | | | **74** | |

### Materials and records

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | `t-resources-1280.png`: dead column gone, "Added 25 Nov 2026"; `t-journal-1280.png`: reading column on the header's edge; but the resource search box cuts its own placeholder ("file nar", x 337-556) and three stacked actions make each row 200 px tall for two lines of content. |
| Information hierarchy and usability | 15 | 4 | 12 | `t-vocab-1280.png` says "nothing" once; Smart Upload reads as four numbered steps; exam reports for a teacher with no classes say why the list is empty. |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing new animates; skeletons pulse only where motion is allowed. |
| Functional completeness | 15 | 3 | 9 | Exam reports' fix is real now; the journal editor shows no form until the entry has loaded; Approve waits for a child. But the language-support set editor's new "Your classes could not be loaded" state cannot fire (Major N1), the same inert-fix pattern R1 found in M3. |
| Navigation and discoverability | 10 | 4 | 8 | Each page has eyebrow, title, one primary; the audit points to Smart Upload. |
| Responsive behaviour | 8 | 4 | 6.4 | `t-smart-375.png` stacks cleanly with 44 px targets; no 375 shots of the other pages, so not higher. |
| Accessibility | 7 | 4 | 5.6 | Approve's reason tied by `aria-describedby`; icon buttons named after the item (`ExamReportsManager` "Edit {title}"/"Delete {title}"); ARASAAC credit visible (`t-language-1280.png` y 576). |
| Performance | 5 | 4 | 4 | Exam reports skip the request entirely when a teacher has no classes. |
| Design consistency | 5 | 4 | 4 | "Exam reports", "Resources" fixed; "Language Support" (title, `TeacherLanguageSupport.tsx:97` and the page header) against "Language support" in the breadcrumb; "Smart Upload" against "Smart upload" in the breadcrumb. |
| **Total** | | | **77** | |

## R1 findings and their state

| R1 | State | Evidence |
|---|---|---|
| M1 video work graded in the text panel | Fixed | `HomeworkGradingList.tsx:76-87` (`WAITING_SELECT` adds `submission_type`), `:239-243` `kindOf`, `:265-278` open refuses, `:476-479` submit refuses, `:343-346` "next" skips video, `:824-848` refusal view, `:709-725` "Review the video" button. See safety check (a). |
| M2 Retry could double-award; "points are unchanged" | Partly | Card fixed: no Retry, "may or may not have been saved", "Check the points" re-reads (`AssessmentStudentCard.tsx:236-272`, `LiveAssessmentGrid.tsx:302-333`). Not fixed: the toast in the same `onError` still says "Failed to award skill" (`LiveAssessmentGrid.tsx:239`), and the dialogs' toasts say "Failed to add points" / "Failed to update scores" (`ManualPointsDialog.tsx:184`, `BulkPointsDialog.tsx:173`, `ReadingTheoryScoreEntry.tsx:221`) under an inline line that says the opposite. New N2. |
| M3 exam reports fix inert | Fixed | All four reads throw (`TeacherExamReportsSection.tsx`), and an empty list sends no request and shows its own empty state (`ExamReportsManager.tsx:56-59, 63, 128-135`). |
| M4 failed reads read as "nothing" | Fixed | `fetchGradingClassIds` throws (`HomeworkGradingList.tsx:95-117`); the failed state is now on screen (`t-grade-error-1280.png`: "The homework could not be loaded ... This is not the same as having nothing to grade."). Class page: `AccessCheckFailed` (`TeacherClassDetail.tsx:38-39, 122-176, 246-262`). |
| M5 grid awardable on a failed attendance read | Fixed | Both reads throw (`LiveAssessmentGrid.tsx:99-117`); `isError` returns the ErrorState with no cards (`:364-373`). |
| M6 Smart Upload steps 1, 2, 4 | Fixed (code) | `PipelineActivity.tsx:29-37` always renders step 3; step 4 always rendered (`ReviewQueue.tsx:48-55`). Step 3's resting line is below the fold of `t-smart-1280.png`, so not seen. |
| m1 home count differs from the list | Not fixed (TCH-DAILY's file, raised to the lead) | `TeacherDashboard.tsx:190` still `.eq("status","submitted")`; it now also counts video work the list sends to the video review. |
| m2 Enter in Points | Fixed | `HomeworkGradingList.tsx` Points `onKeyDown` prevents Enter. |
| m3 confirm dialogs close on failure | Fixed (code) | The early-bonus and redraft confirms `await mutateAsync` without catching, so `ConfirmDestructiveDialog` stays open. Not seen. |
| m4 "AI draft" for a hand-saved draft | Fixed | `VideoRubricEditor.tsx:109-112` "Draft, not approved". |
| m5 class filter over 500 | Fixed | "+" kept; "At least N in this class (the oldest 500 across your classes were checked)". |
| m6 engagement card repeats itself; calendar at 01:00 | Partly | Repetition gone (`t-class-1280.png`); calendar still opens hours early (`GlobalCalendar`, raised to the lead). |
| m7 phone tabs cut with no cue | Fixed | `TeacherClassDetail.tsx` mask; `t-class-375.png` "Materials" fades at the edge. See Minor N10 on the mask. |
| m8 four primaries, warn icon, "PDF" | Fixed | `t-grade-1280.png`. |
| m9 Calendar tab dead end | Partly | Tab removed; the quick-jump entry "Homework calendar" still points at it (`navSections.ts:189`, lead's file) and now lands on Create. |
| m10 resources US date, hollow column | Fixed | `t-resources-1280.png`. |
| m11 journal misaligned | Fixed | `t-journal-1280.png`: tabs and picker at x 288 with the header. |
| m12 vocabulary says "nothing" twice | Fixed | `t-vocab-1280.png`. |
| m13 title case | Fixed for the three named | "Exam reports", "Resources", "Bulk mode". "Language Support" remains (see consistency). |
| m14 Approve before a child is chosen | Fixed | `ReviewCard.tsx:45-47, 196-201, 240-244`. Edge: a team row whose `student_id` is null gets a disabled Approve with no reason drawn (the reason lives only in the single-child branch). |
| m15 journal editor editable while loading | Fixed | `JournalEditor.tsx:40, 75-83, 208-215`. |
| m16 "removed for the whole class" | Fixed | `EditHomeworkDialog.tsx`. |
| m17 empty attention box | Fixed | `VideoReviewPanel.tsx:319-320`; `t-video-1280.png` shows no empty box. |

## 3. New findings, most severe first

No Blockers.

**[Major] N1 The set editor's new "Your classes could not be loaded" state can never fire: it reads a different hook that swallows every error.** Evidence: `src/components/language-support/SetEditor.tsx:19` imports `useTeacherClasses` from `@/hooks/useLanguageSupport`, not from `@/hooks/useTeacherClasses`; that hook (`src/hooks/useLanguageSupport.ts:27-56`) does `const { data: teacher } = ...`, `const { data: sessions } = ...`, `const { data } = ...` and returns `[]` on any failure; it never calls `fetchAccessibleClasses`. So `classesFailed` (`SetEditor.tsx:56`) is never true and a failed read still shows "You have no classes yet." (`:353`). The comment at `:339` ("fetchAccessibleClasses now throws") and TCH-MATERIALS R2.2 item 4 / TCH-CLASSROOM R2.4 claim otherwise. This is the same shape as R1's M3 (a fix that cannot fire), on a screen whose switch decides which children see a set. Why it matters: a teacher whose read failed is told she has no classes and cannot switch the set on, with no Retry; contract rule 3. Fix: in `useLanguageSupport.ts` `useTeacherClasses`, destructure and throw `error` on every read (`classes` for admin, `teachers`, `sessions`, `teaching_assistants`, `session_participants`, `classes`); keep the requests as they are (or, better, have the teacher branch call `fetchAccessibleClasses` like Smart Upload does, named as a query change in the status file). Then `TeacherLanguageSupport.tsx:26` should read `isError` too and say "class names could not be loaded" instead of "On for N classes" without names. Files: `src/hooks/useLanguageSupport.ts` (shared hook: one writer), `src/pages/TeacherLanguageSupport.tsx`; correct the two status files.

**[Major] N2 After a failed award the toast still says it failed, contradicting the card.** Evidence: `LiveAssessmentGrid.tsx:237-240` fires `toast.error("Failed to award skill")` and the error sound in the same `onError` that writes the card's "This award may or may not have been saved"; `ManualPointsDialog.tsx:183-186` and `BulkPointsDialog.tsx:173-175` toast "Failed to add points", `ReadingTheoryScoreEntry.tsx:221` "Failed to update scores", each above an inline line saying "may or may not have been saved". Why it matters: the toast is what a teacher at the board reads first; "Failed" invites exactly the re-award M2 exists to prevent, and an individual award is attendance proof. Fix: one sentence in all four toasts, e.g. `toast.error("No answer for this award", { description: "It may or may not have been saved. Check the points before you give it again." })`. Files: those four.

**[Major] N3 The early-bonus reversal promises "5 points come off" when the data says none will.** Evidence: `6bfab7b8` made the write take 5 points off only when `reward.point_transaction_id` is set (`HomeworkGradingList.tsx:387-390`; its own comment: live, 12 of 12 rewards have none). The disclosure still says "take back the early-submission bonus (5 points)" (`:1005`) and the named confirm still says "5 points come off {name}'s points for this homework, as a minus 5 points line on the class board" (`:1041`); only the toast afterwards says no points were taken. The control is also offered on every submission, so for most it ends in "There is no early bonus to reverse" after the confirm. Why it matters: a destructive confirm must describe what will happen (rule 9; truth). Fix: when the panel opens (or when "More actions" opens), read the reward with the same select the mutation uses (`early_submission_rewards` by homework, student, `reversed_at is null`); offer "Reverse the early bonus" only when a row exists; word the confirm from it: with `point_transaction_id`, the current sentence; without, "The bonus is marked as reversed. No points come off: the 5 bonus points were never added." Keep the mutation's own check as the authority. File: `src/components/teacher/HomeworkGradingList.tsx`. (A read added for wording; name it in the status file.)

**[Minor] N4 The class filter's error line breaks into three lines.** `t-grade-error-1280.png` y 520-600: icon alone, then the sentence, then "Try again". `ClassSelector.tsx:110-117` puts the icon, a `min-w-0` span and the button in one `flex-wrap` row inside `max-w-sm`. Fix: icon and text in their own `flex items-start gap-2` row, the button below; or show only the list's ErrorState when both fail from the same `teachers` read (two "Try again" for one failure).

**[Minor] N5 Paper grading is still offered on video homework.** `AssignmentUpload.tsx:379-382` shows "Grade work handed in on paper" for every homework; `GradeOfflineDialog` writes a grade and `award_homework_points` for a child with no submission row. Not a bypass of a recorded video (that child has none), but for a video homework the button suggests a text grade is the way. Fix: hide it when `hw.submission_type === "video"`, or rename it there "Grade without a video (no recording)".

**[Minor] N6 "Check the points" failing hides the card it is reporting on.** `checkAward` calls the grid's own `refetch()` (`LiveAssessmentGrid.tsx:326`); a failed refetch puts the query in error, so the whole grid becomes the ErrorState (`:364-373`) and the card line "The points could not be read either" (`AssessmentStudentCard.tsx:249-250`) is never seen; after Retry succeeds the card comes back still saying the read failed. Safe (no cards = no award), but the wording is dead. Fix: either remove that branch and say in the ErrorState body "If you gave points just before this, check them once the class is back", or run the check as a `queryClient.fetchQuery` on a separate key so the grid stays. Also: the check makes the teacher subtract ("has +25 today. It showed +15 before"); say it outright: "The +10 is there" / "The +10 is not there".

**[Minor] N7 In-lesson Leaderboard and Teams say "No classes yet" on a failed read.** `LeaderboardTool.tsx:48-52, 147`, `TeamMaker.tsx:184, 270` default `data` to `[]` with no `isError`. Not a regression (the same before), but these are this interface's tools and the round's lib change now makes the error visible to them. Fix: read `isError` and show "Your classes could not be loaded" + Try again. Files not in the package: the lead assigns.

**[Minor] N8 The HUD still reads no attendance when a class has two lessons in one day.** `LiveEngagementHUD.tsx:96-98` keeps PGRST116 as "no attendance", so an Absent child's chip opens the points popover as if present; an award there is attendance proof. Rare and acknowledged (TCH-CLASSROOM R2.4 item 3), but the HUD's own comment now says a failed attendance read "must never show an Absent child as present". Fix: read today's lesson by the running time window (or take `sessionId` from the page like the grid), not `maybeSingle()` on the date.

**[Minor] N9 HUD on a phone: the meter sits under the toggle.** `t-class-375.png` y 430-480; `LiveEngagementHUD.tsx:205-235`. Put the meter directly under the sentence, the toggle last.

**[Minor] N10 The tab-strip fade never lifts.** The mask is on the scrolling list itself (`TeacherClassDetail.tsx` `listClassName`), so after scrolling to the end "Settings" stays faded. Fix: apply the fade on a wrapper and drop it when `scrollLeft + clientWidth >= scrollWidth` (or keep "Board"-style short labels so all five fit at 375).

**[Minor] N11 Resource search cuts its own placeholder.** `t-resources-1280.png` x 337-556 "file nar". Shorten the placeholder ("Search title, tag or file") or let the search field take the free width of the row.

**[Minor] N12 Stale comments now say the opposite of the code.** `src/hooks/useTeacherClasses.ts:15-16` and `TeacherDashboard.tsx:147-155` say `fetchAccessibleClasses` never reports a failed read; it now throws. Correct both (lead / TCH-DAILY files).

**[Minor] N13 Focusing the child's video by full name.** `VideoReviewQueue.tsx:182-184` matches `students.full_name`; two children with the same name in a class are both marked. Pass `studentId` and match `student_id` (the read already returns it, if so; otherwise keep the name and accept it).

## 4. What is genuinely good and must not be lost

- The video refusal is defence in depth, not one `if`: the button, `openSubmission`, the panel's own view, `submitGrade` and "next" each refuse, a Latest row whose kind is unknown gets "Grade it under To grade" instead of the panel, and the refusal view focuses the safe action.
- No award is ever re-sent by the page: the old `retryAward` and its `mutate(failed.args)` are gone, and the check is a read of the grid's own query, no write.
- The grid shows no cards while attendance or today's points are unknown, with a title that says what it means ("Points are paused").
- `AccessCheckFailed` distinguishes "we could not check" from "no access", and the access-request button exists only on the second.
- Exam reports: an empty class list makes no request at all.
- Every write in these pages is the same call with the same arguments and order as at the base (safety check h), apart from the lead's deliberate early-bonus condition.
- One filled primary per view, Absent in words, names never cut in any screenshot.

## 5. What I could not judge

- Motion: from code only; every screenshot has reduced motion forced.
- Dark mode: no dark screenshots.
- The failed-award strip, the check's three states, the refusal view, the video dialog's focus line, the confirm dialogs staying open, the journal skeleton, Approve's disabled reason, Smart Upload step 3's resting line (below the fold): no screenshot; judged from code.
- No screenshot holds a video row in To grade, so "Review the video" and the count line's video sentence were not seen.
- Whether any live `early_submission_rewards` row has points that were added without being linked through `point_transaction_id` (then "never added" would be false): needs a live query.
- The PostgREST `grade.eq.` question from R1 is still unrun.
- Phone width for journal, resources, exam reports, language support, vocabulary audit, the grid and video review: no 375 shots.

## Verified in code (a-j)

a. **Video work never graded through the text panel.** Yes, by every path. Open: `openSubmission` sends video to `openVideoReview` and returns for unknown (`HomeworkGradingList.tsx:265-272`). Panel's own view: a non-text `selectedSubmission` renders the refusal, never the form (`:824-848`). Submit: `submitGrade` returns unless `kindOf === "text"` (`:476-479`), and the form exists only in the text branch. "Grade the next one": `next` excludes `isVideoWork` (`:343-346`) and its click goes through `openSubmission` (`:818`). Latest list: rows carry no `submission_type`, so `kindOf` looks them up in the To grade rows (`:237-243`); a row it cannot find is "unknown" and offers only "Grade it under To grade" (switches the view). The selected row is kept as the To grade object (`:277`), so a refetch cannot flip it. `approve_video_feedback`: `VideoReviewPanel.tsx:169` unchanged; the round's only hunks in that file are the m17 guard and the button's pending label; no migration touched.

b. **No re-send after a failed award.** On the grid card, yes: `retryAward` is gone; the card says "This award may or may not have been saved" and offers "Check the points" (a `refetch` of the grid's own query, no write) and Dismiss (`AssessmentStudentCard.tsx:236-272`, `LiveAssessmentGrid.tsx:302-333`). But the toast in the same `onError` says "Failed to award skill" (`:239`), N2; and the three points dialogs keep their own submit live with the same values (`ManualPointsDialog.tsx:539`), which is the teacher's own tap, worded "Check the class board before you add them again". `awardPoints` (`src/lib/pointsHelper.ts`): no commit since the base.

c. **Grid draws no awardable child on a failed or pending read.** Yes. Attendance and points reads throw (`LiveAssessmentGrid.tsx:99-117`); `isLoading` draws skeleton cards with no handlers (`:354-362`); `isError` returns only the ErrorState (`:364-373`), so neither the cards nor the `SmartSkillPanel` render. A failed background refetch also sets `isError` (React Query v5), so stale cards are not left awardable. Global `retry: 1` (`App.tsx:115`), not 3 as TCH-CLASSROOM says.

d. **`fetchAccessibleClasses` callers.** `useTeacherClasses.ts` -> `TeacherDashboard.tsx` (its `isError` branches at 407, 505, 646 can now fire: correct); `TeacherLeaderboards.tsx:25` (existing ErrorState can now fire: correct); `TeacherSmartUpload.tsx:67` (step 1 ErrorState for teachers: correct; the admin branch above it still ignores its error); `LeaderboardTool.tsx:51` and `TeamMaker.tsx:184` (no `isError`: "No classes yet", misleading, N7, same as before the change). None crashes: every caller is inside `useQuery`. `SetEditor` and `TeacherLanguageSupport` do NOT call it (they use `useLanguageSupport.ts`'s own hook), so the status files' claims about them are wrong (N1).

e. **"No access" only after every access read succeeded.** Yes. All five reads throw `AccessCheckFailed` (`TeacherClassDetail.tsx:122-176`); `classFailed` shows "We could not check your access to this class" with Retry only (`:246-262`); "No access" and "Ask the office for access" render only for `!classData` after success (`:264-290`). `ProtectedRoute` waits for the user, so the disabled-query case cannot reach "No access".

f. **Exam reports, empty class list.** Yes. `noStaffClasses` returns `[]` without a request and shows "No classes, so no exam reports" (`ExamReportsManager.tsx:56-63, 128-135`); the filter is no longer droppable for a teacher. Admin and `StudentDetail` pass `isAdmin` and are unaffected. While the class ids load, the section shows a skeleton; a disabled query (no user) gives `[]` and the empty state, never the unfiltered list.

g. **Early-bonus reversal.** Yes in the write: the reward read and the "reversed" update are the base's (same table, select, filters, fields), now with errors read; the `point_transactions` insert (same columns, -5) runs only `if (reward.point_transaction_id)` (`HomeworkGradingList.tsx:387-417`), returning `{ pointsTaken }`; the toast says which happened (`:422-426`). No other write in the file changed: `gradeMutation` (select, update `{grade, teacher_feedback, status, graded_at}`, `award_homework_points` with the same four arguments) is identical to `a553c4d7`. The words before the write did not follow the change (N3).

h. **Every other write unchanged.** Yes. `git diff a553c4d7 HEAD` across the package files has no changed insert/update/upsert/delete/rpc/invoke line except: the deleted dead files `HomeworkGrading.tsx` and `TeacherJournalView.tsx` (no importer at base or HEAD), JSX that moved into Smart Upload's parts with identical calls (`retryMutation.mutate(w)`, `approveVocabMutation.mutate(w)`, `reviewMutation.mutate({ work: w, decision })`, `feedbackMutation.mutate(w)`, `submitLinkMutation.mutate()`), `EconomyActions`' `processMutation.mutate` rendered twice for phone/desktop, and `window.confirm` replaced by a named confirm around the same `del.mutate`. Journal update/insert/members insert, rubric `save.mutate(false|true)`, resource handlers, `SetMonitorControl` update/insert/delete, `request_class_access`: no hunks in their write blocks. Approve is now disabled exactly where the mutation used to throw before writing.

i. **Smart Upload 1-2-3-4.** Yes in every state: step 1 renders its pickers or its ErrorState under the same heading (`ContextPickers.tsx:24-35`), step 2 unconditionally (`TeacherSmartUpload.tsx:545-580`), step 3 with or without jobs (`PipelineActivity.tsx:29-40`), step 4 in loading, failed, empty and full (`ReviewQueue.tsx:48-55`).

j. **Voice points.** Untouched in behaviour. `git diff --stat a553c4d7 HEAD -- src/lib/voiceAward src/components/voiceAward` lists only `VoiceAwardCard.tsx`, `VoiceAwardStatusPill.tsx`, `VoiceEnrolDialog.tsx` (plus `VoiceAwardTool.tsx`): hex constants replaced by `hec-*` tokens and class names; no file under `src/lib/voiceAward` changed, so the wake word, voiceprint, listener, the 3 s cancel and the 100 cap are as they were; `VOICEPRINT_MODEL_CREDIT` still renders (`VoiceEnrolDialog.tsx:368`).

## What would it take to reach the bar

With every category at 4 an interface scores 80. Reaching 90 needs the Majors gone (back to 4 everywhere) and then about +10 points from 5s, which the rubric gives only for exceptional work. Concretely:

- **Functional completeness (all three, 3 -> 4, then 5):** fix N1, N2, N3; then N6 (a check that survives its own failure and says "is there / is not there"), N7, N5. A 5 would be every failure path seen in a preview fixture (the round's R2.4 fixture lists, all of them) and each one honest.
- **Information hierarchy (class page, 3 -> 4):** below the page header, show the lesson first: either put the HUD inside the Calendar tab or collapse it to its one sentence on desktop too, and have the lead open the week view at the first lesson hour (`GlobalCalendar`). A 5 would be "what needs me in this lesson" answered in the first screen at 1280 and 375.
- **Visual craftsmanship (all three, 4 -> 5, +4 each):** grading: N4 and a single error surface per failure; class page: N9, N10, and a HUD that does not look like a disabled form when nobody has engaged yet (the dashed chips read as empty inputs); materials: N11, resource rows with actions in one line, and the language-support empty pane aligned with the set list instead of floating in the right column.
- **Design consistency (4 -> 5):** one name per page across title, breadcrumb and Layout title ("Language support", "Smart upload" or both capitalised, but the same), and the quick-jump "Homework calendar" removed (lead).
- **Responsive (4 -> 5):** 375 px screenshots of every materials page, the grid and the video review, each with no overflow and actions in thumb reach.
- **Accessibility (4 -> 5):** a keyboard walk of the grading panel, the refusal view and the award card (not provable from code alone), plus the team-row Approve reason (m14 edge).
