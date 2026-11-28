# R1-TEACHER-PAGES: independent review (TCH-GRADING, TCH-CLASSROOM, TCH-MATERIALS)

Assignments and grading: 69/100 - NEEDS REFINEMENT
Class page and in-lesson tools: 67/100 - NEEDS REFINEMENT
Materials and records: 68/100 - NEEDS REFINEMENT

Reviewer: independent, read-only. Code read on the current branch (which carries the three packages and the lead's `6aacc205`) and the three package diffs against their bases. Screenshots in the scratchpad `review/w/` folder. Motion judged from code, not seen. No database, network, tsc, vite or tests were run.

## 2. Scores

### Assignments and grading

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | `t-grade-1280.png`: four identical dark "Grade this work" primaries on one screen, a warn triangle on every card for the normal state, three stacked navigation layers (shell tabs, page tabs, view chips); `t-create-1280.png` shows two "Class" pickers on one form. |
| Information hierarchy and usability | 15 | 3 | 9 | Oldest-first queue and the count line answer "what needs me", but video homework sits in the same queue as text work and is graded through the wrong panel (finding M1). |
| Animation and interaction (code) | 15 | 4 | 12 | One 180 ms exit, gated on the motion level, only on the card graded this session (`HomeworkGradingList.tsx:540-557`); InkCheck reused; nothing replays on re-render. |
| Functional completeness | 15 | 3 | 9 | Grade-next works and waits for the server; but the failed state did not render in the preview (`t-grade-error-1280.png` = empty state), the Calendar tab is a dead end for teachers, video rows are open to the text panel. |
| Navigation and discoverability | 10 | 4 | 8 | `?tab=grade` lands on the queue; home to the oldest work is two interactions. |
| Responsive behaviour | 8 | 4 | 6.4 | `t-grade-375.png`: no overflow, full names, full-width primary; the PDF pill sits alone on its own row. |
| Accessibility | 7 | 4 | 5.6 | Labels above fields, `aria-invalid`/`aria-describedby`, `aria-pressed` on view chips, a polite count line; Enter also submits from the Points field (finding m2). |
| Performance | 5 | 4 | 4 | One extra read (501 rows, `*` with joins) only on the default view; the Latest-100 read is lazy. |
| Design consistency | 5 | 3 | 3 | Rubric badge says "AI draft" for a teacher-saved draft; dates `d MMM yyyy` here, `mm/dd/yyyy` input on the same page. |
| **Total** | | | **69** | |

### Class page and in-lesson tools

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | `t-class-1280.png`: the engagement card says the same thing three times (badges "0 active / 8 quiet", the sentence "0 of 8", eight dashed chips, then a sentence listing all eight names again). Grid cards are clean. |
| Information hierarchy and usability | 15 | 3 | 9 | The HUD occupies the first screen above the tabs; the calendar opens at 01:00 so the lesson is below the fold on a projector. One primary "Give points" is right. |
| Animation and interaction (code) | 15 | 4 | 12 | 100 ms press tokens, 200 ms Class Screen fade, alarm pulse off under reduced motion; panel placement avoids the child's card. |
| Functional completeness | 15 | 3 | 9 | Failed award on the card is new and useful, but Retry can double-award and the card asserts "points are unchanged" without knowing (M2); failed attendance read makes Absent children awardable (M5); failed access reads still say "No access" (M4). |
| Navigation and discoverability | 10 | 4 | 8 | `?tab=` with `CLASS_TAB_IDS`, tool chips renamed to the card titles, ids unchanged. |
| Responsive behaviour | 8 | 3 | 4.8 | `t-class-375.png`: class tabs cut at "Ma" with no scroll cue; the week calendar shows two days; HUD fills the first phone screen. |
| Accessibility | 7 | 4 | 5.6 | Card is a real button with `aria-pressed`, Absent in words, focus returns to the card, `role="alert"` on the failure strip. |
| Performance | 5 | 4 | 4 | Card memo compares the new props; maps keep reference equality when unchanged. |
| Design consistency | 5 | 3 | 3 | "Bulk Mode" title case; VoiceAwardCard keeps raw `text-3xl/4xl`; breadcrumb reads "Cls T1" instead of the class name (shell, not this package). |
| **Total** | | | **67.4** | |

### Materials and records

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | `t-smart-1280.png` and `t-smart-375.png` number the steps 1, 2, 4; `t-resources-1280.png` leaves a 120 px dead gap between the type tile and the title; `t-journal-1280.png` tabs start 80 px right of the page header. |
| Information hierarchy and usability | 15 | 3 | 9 | Smart Upload reads as a sequence and says what the child will see; Vocabulary audit shows four zero tiles, "No practice answers yet", then an empty state saying the same (`t-vocab-1280.png`). |
| Animation and interaction (code) | 15 | 4 | 12 | Motion removed, not added; nothing auto-runs. |
| Functional completeness | 15 | 3 | 9 | The exam-reports "failed classes read" fix cannot fire (M3); journal "New entry" restored correctly; Approve enabled with no child chosen (toast only). |
| Navigation and discoverability | 10 | 4 | 8 | Each page has a header, eyebrow and one primary; the audit points to Smart Upload for approvals. |
| Responsive behaviour | 8 | 4 | 6.4 | Smart Upload at 375 stacks cleanly, 44 px targets. |
| Accessibility | 7 | 4 | 5.6 | Dropzone input focusable, labelled pickers, labelled delete buttons naming the item. |
| Performance | 5 | 4 | 4 | Smart Upload split into nine presentational parts with no queries of their own. |
| Design consistency | 5 | 2 | 2 | "Exam Reports" / "Resource Hub" title case beside "Student journals" / "Vocabulary audit"; Resources show `11/25/2026` while every other list uses `d MMM yyyy`. |
| **Total** | | | **68** | |

None of the three reaches 90, and every one has categories under 4.

## 3. Findings (most severe first)

**[Major] M1 Video homework sits in "To grade" and can be graded through the text panel, bypassing video review.** Evidence: `VideoHomeworkSubmission.tsx:124-134` writes a `homework_submissions` row with `status: "submitted"`, `submitted_at`, no grade; `HomeworkGradingList.tsx:150-163` selects every such row (no `submission_type` filter) and `:619-624` offers "Grade this work", whose save (`:246-271`) writes the grade, `status: "graded"` and `award_homework_points`. Why: the home now sends teachers straight here, oldest first. A teacher who grades a video this way skips `approve_video_feedback` (error log, SRS cards, the speaking score, the CEFR point), and the family gets a grade with the AI analysis left behind. This was possible before in the "Submitted" filter, but it is now the default path. Fix: add `submission_type` to the `homeworks!inner(...)` select; in the To grade view, render video rows with a "Review the video" button linking to `/teacher/videos` (or the review panel) instead of "Grade this work", and never open the text panel for them. Call it a named query/behaviour fix in the status file. File: `src/components/teacher/HomeworkGradingList.tsx`.

**[Major] M2 Retry on a failed award can double-award, and the card says "points are unchanged" without knowing.** Evidence: `AssessmentStudentCard.tsx:226` "Not saved: ... {name}'s points are unchanged."; `LiveAssessmentGrid.tsx:285-289` Retry re-sends `failed.args`; `pointsHelper.ts:95-106` makes two separate inserts (`skill_assessments`, then `point_transactions`) with no idempotency key. If the answer is lost after the insert committed, or the second insert fails after the first succeeded, the claim is false and Retry writes a second award (or a second skill score). In bulk mode the failure is shown on every child's card and Retry on one card re-awards all of them (`:288`), which the card does not say. Why: points are public on the class board, and an individual award is attendance proof. Fix: (a) word it as "The app did not get an answer for +10 Speaking. Check {name}'s points today before you try again."; (b) before Retry, re-read `point_transactions` for this class, date, `created_by` = me, the same points and notes within the last 2 minutes, and if found, mark the award as saved instead of re-sending; (c) for a bulk failure, say "for N children" on the strip and label Retry "Retry for N children". Files: `src/components/teacher/AssessmentStudentCard.tsx`, `src/components/teacher/LiveAssessmentGrid.tsx`.

**[Major] M3 Exam reports: the "failed classes read" fix is inert.** Evidence: `TeacherExamReportsSection.tsx:16-51`, the queryFn uses `const { data } = ...` for all four reads and never throws, so `isError` (`:59`) is never true; a failed read still returns `[]`; `ExamReportsManager.tsx:65` applies the class filter only when `staffClassIds.length > 0`, so the list is unfiltered (everything RLS allows). Status 3d claims this is fixed. Fix: read `error` on each of the four reads and throw; and in the manager, when not admin and `staffClassIds` is an empty array, return `[]` instead of dropping the filter. Files: `src/components/exam-reports/TeacherExamReportsSection.tsx`, `src/components/exam-reports/ExamReportsManager.tsx`.

**[Major] M4 Failed reads still read as "nothing" on the grading list and the class page.** Evidence: `t-grade-error-1280.png` is pixel-identical to `t-grade-empty-1280.png` ("To grade 0", "Nothing is waiting for a grade"), so the advertised failed state was never seen. In code, `HomeworkGradingList.tsx:69-73` and `:85-91` ignore the `error` of the `teachers` and `teaching_assistants` reads: a failure falls through to `return []` and the page says nothing is waiting. `TeacherClassDetail.tsx` access check (`teachers`, `classes`, `sessions`, `session_participants` reads) ignores errors too, so a failed read still lands on "No access to this class" with a "Contact admin" button that files a real access request. Fix: destructure and throw `error` on every one of those reads; then re-shoot the preview with a failing `teachers` read and a failing `homework_submissions` read and confirm the `ErrorState`. Files: `src/components/teacher/HomeworkGradingList.tsx`, `src/pages/TeacherClassDetail.tsx`.

**[Major] M5 The live grid's attendance read ignores its error, so an Absent child becomes awardable.** Evidence: `LiveAssessmentGrid.tsx:96-100` (`const { data: attendanceData } = ...`) and `:107-112` (today's points). On failure every child shows no mark and "0 today", and the Absent/Excused lock (`:140-144`, card `disabled`) is off. Why: AGENTS.md: an individual in-class award is attendance PROOF, and `zz_attendance_proof_guard` then refuses marking that child Absent. A read failure can therefore lead to a wrong proof that blocks the register. This was already true before the package, but the package claims the grid's failed state is handled and only covers the enrolment read. Fix: throw on both reads so the grid shows its `ErrorState` ("Nothing was changed and no points were sent") instead of a grid whose locks are silently off. File: `src/components/teacher/LiveAssessmentGrid.tsx`.

**[Major] M6 Smart Upload is not "four clear steps" on screen.** Evidence: `t-smart-1280.png` and `t-smart-375.png` show "1. Choose...", "2. Add the photos", "4. Review and approve (2)". Step 3 (`PipelineActivity`) is hidden when no upload is running. Fix: either always render step 3 with an idle line ("Nothing is uploading. Photos you add appear here while they are read."), or number only the visible sections. File: `src/components/smart-upload/PipelineActivity.tsx` (and the headings in `src/pages/TeacherSmartUpload.tsx`).

**[Minor] m1 The home's "to grade" number and this list count different things.** `TeacherDashboard.tsx:186-190` counts `status = 'submitted'` over `useTeacherClasses` classes; the list counts `submitted_at` set and grade null or empty over every class the teacher ever had a session in. They differ for a row with `status='graded'` and an empty grade (in the list, not the home), and wherever the class sets differ. The list's rule is the right one for "work I can grade". Fix: give the home the same predicate (`.not("submitted_at","is",null).or("grade.is.null,grade.eq.")`) and the same class source, or show the list's count. File: `src/pages/TeacherDashboard.tsx` (TCH-DAILY's).

**[Minor] m2 Enter saves from the Points field too.** The form is a real `<form>` with a submit button (`HomeworkGradingList.tsx:728-840`), so the browser submits on Enter in any input. Validation still runs, so this is not a hazard, but it is not "only from the grade field" as promised. Fix: `onKeyDown` on the Points input that `preventDefault`s Enter, or accept it and correct the status file.

**[Minor] m3 Confirm dialogs close on failure.** `ConfirmDestructiveDialog.tsx:61-69` now keeps itself open on a rejected promise, but the reversal (`HomeworkGradingList.tsx:906-916`) and the redraft (`VideoRubricEditor.tsx` confirm) catch the rejection, so the dialog closes and the failure lives only in the panel or a toast. Fix: rethrow after `mutateAsync` fails so the dialog shows "It did not work: ..." (s.14).

**[Minor] m4 "AI draft, not approved" is shown for a draft the teacher saved by hand.** `VideoRubricEditor.tsx` title badge: any `status !== "approved"` rubric is labelled AI draft, including one saved with "Save as draft". Fix: "Draft, not approved".

**[Minor] m5 Class filter with more than 500 waiting under-reports.** `HomeworkGradingList.tsx:464` drops the "+" when a class is filtered; the filtered count is of the oldest 500 across all classes only. Fix: when `moreWaiting && classFiltered`, say "At least N in this class (the oldest 500 across your classes were checked)".

**[Minor] m6 The class-page engagement card repeats itself and pushes the lesson down.** `t-class-1280.png` y 290-560: badges, sentence, eight dashed chips and a sentence naming all eight again. Fix: keep the sentence and one list (chips or the names line, not both); collapse the card on phones; start the week calendar at the first lesson hour. File: `src/components/teacher/LiveEngagementHUD.tsx`.

**[Minor] m7 Class tabs cut on a phone with no affordance.** `t-class-375.png` y~695: "Ma" clipped at the right edge. Fix: a fade edge or a visible scroll hint, or shorter labels below `sm`.

**[Minor] m8 Grading list: four primaries and a warn icon for the normal state.** `t-grade-1280.png`: give only the first (oldest) card the solid primary, the rest outline; drop the warning triangle from "Waiting for a grade" in the To grade view (every row is waiting; the badge says nothing). Label the "PDF" pill "Homework sheet (PDF)" so it is not taken for the child's work.

**[Minor] m9 Calendar tab is a dead end for teachers.** `AssignmentCalendar.tsx` returns `[]` for staff; the tab now says so honestly, but it still occupies one of three tabs. Fix: hide the tab for teachers until 5.2 is decided.

**[Minor] m10 Resources: US dates and a hollow row grid.** `t-resources-1280.png`: "Added 11/25/2026" (every other list uses `d MMM yyyy`); a 120 px gap between the type tile column and the title. Fix: `format(date, "d MMM yyyy")`; tighten the grid's first column. File: `src/pages/TeacherResources.tsx`.

**[Minor] m11 Journal column misaligned with its header.** `t-journal-1280.png`: header at x=288, the `max-w-3xl mx-auto` column (tabs, picker) at x=368. Fix: left-align the reading column with the header, or put the header inside it. File: `src/components/teacher/TeacherJournalViewEnhanced.tsx`.

**[Minor] m12 Vocabulary audit says "nothing" twice.** `t-vocab-1280.png` y 680-870: "No practice answers yet this month." then an EmptyState with the same message. Keep one.

**[Minor] m13 Title case drift.** "Exam Reports" (manager default `title`), "Resource Hub", "Bulk Mode" beside sentence-case pages. Fix: "Exam reports", "Resources", "Bulk mode".

**[Minor] m14 Smart Upload Approve is enabled before a child is chosen.** `ReviewCard.tsx` Approve button; the mutation throws "Assign a student before approving" as a toast. Fix: disable it with the reason in words under the picker.

**[Minor] m15 Journal editor shows an editable empty form while an entry loads.** `JournalEditor.tsx`: no loading state between `loadEntry()` start and its answer; a fast Save would write the typed title over the entry with empty content. Fix: a skeleton until the entry has loaded.

**[Minor] m16 Edit-homework delete says "removed for the whole class".** `EditHomeworkDialog.tsx` confirm description; a deck homework may be for named children only (`homeworks.student_ids`). Fix: "The homework is removed for every child it was set for."

**[Minor] m17 Video review: an empty warning box.** `t-video-1280.png` y~650: the `teacher_attention` banner renders with no text. This is probably the fixture (a non-string value), but `VideoReviewPanel.tsx:319-324` should render only for a non-empty string.

## 4. Genuinely good, keep it

- The To grade query is a real fix: same table, select, client and class scoping, ordered oldest first in the query, with an honest "more than 500" line; the lead's `6aacc205` correctly restored "empty grade = not graded".
- Grade-next is built right: offered only from `onSuccess`, guarded by `openId` so a closed panel stays closed, `gradedHere` keeps just-graded work out of "next", and Save is disabled while pending.
- Early-bonus reversal: behind a named confirm with the safe button focused, in a closed disclosure, each write's error read and worded (including the half-done case).
- Edit dialog and rubric editor no longer show a saveable form after a failed read: both hazards were real (the edit dialog kept the previous homework's fields).
- Video review labels every AI-written field as a draft until approval; `approve_video_feedback` untouched.
- Smart Upload split: the logic region is unchanged apart from the review-queue error throw; the parts only call handlers through props; no part imports `supabase`.
- Student card as one real button with Absent in words; panel focus return; voice points logic, cap, cancel window and credit line untouched.

## 5. Could not judge

- Motion: judged from code, not seen (reduced motion forced in every screenshot).
- Dark mode: no dark screenshots supplied.
- The failed-award strip, the grading panel, the saved/"next" state, the points sheet, the tools launcher, the resource dialog, the set editor and the journal editor: no screenshots, so judged from code only.
- Tablet width and the projector: inferred from the 1280 shots (five columns, wrapping names), not seen.
- Whether PostgREST accepts `grade.eq.` (empty value) inside `or()`: I believe it does, but I could not run it; worth one live check.

## Verified in code (a-j)

a. **To grade query.** Yes, with one gap. Same table, same `SUBMISSION_SELECT`, same `.in("homeworks.class_id", classIds)` via `!inner`, same RLS client, same class-id reads (`HomeworkGradingList.tsx:67-101`). It returns rows with `submitted_at` not null and grade null or empty (`:156-158`, after `6aacc205`), ordered by `submitted_at` ascending, limit 501 (500 shown). The old read (newest 100, then `submitted_at && !grade` in the browser) is a strict subset when fewer than 500 are waiting, so no work a teacher could grade before is now missing, and no new class can appear (scoping unchanged). The count shown is `waiting.length` of the list shown, so it matches (except m5 with a class filter and more than 500). Gap: a failed `teachers` / `teaching_assistants` read is still read as "no classes" and so "nothing waiting" (M4). The home counts `status = 'submitted'` over a different class set: they can differ (m1). The list's rule is the right one for "work I can grade".

b. **Saving a grade.** Yes. `mutationFn` (`:237-272`) is byte-identical to base: the select, the update `{grade, teacher_feedback, status: "graded", graded_at}`, then `award_homework_points` with the same four arguments, same order, same error throws. "Grade the next one" renders only when `saved` is set, which only `onSuccess` sets (`:286`); it opens the next submission and does not submit; `submitGrade` returns while `isPending` and the button is disabled while pending. Enter in the grade field saves a valid form, but Enter in the Points field also submits through the form (m2).

c. **Reverse the early bonus.** Yes. Behind `ConfirmDestructiveDialog` naming the child and homework, inside a closed "More actions" disclosure; the writes (reward read, mark update, `point_transactions` insert with the same columns, -5) are the same as before, and each error is now thrown in words. Keyboard: Radix AlertDialog focuses "Keep the bonus" first and Escape keeps; Enter on the focused button keeps; there is no keyboard path that confirms without tabbing to and activating "Reverse the bonus". The dialog closes on failure because the handler swallows the rejection (m3).

d. **Failed reads behind a saveable form.** Hazards existed and are closed: the edit dialog (before, a failed load kept the previous homework's title/body in state and Save would have written them over this one) now shows `ErrorState` with no form; the rubric editor no longer seeds defaults on `isError`; the journal editor shows `ErrorState` for a failed entry load. Remaining in these packages: the journal editor's load-in-progress window (m15); `SetMonitorControl` reads "No monitor" on a failed read and would try an insert (harmless, refused by the table, toast); the live grid's attendance/points reads (M5).

e. **Video review.** Yes. Approval path unchanged (`approve.mutate`, label text only); families read only `final_*` fields through the RPC, untouched; AI text labelled "AI draft, not sent", "AI draft note:", "(AI draft - edit before you approve)" while `!a.approved_at`. Not this panel's issue but related: M1, where a video row can be graded outside this panel.

f. **In-lesson awards.** Writes yes: `awardSkillMutation.mutationFn` (`getTodaySession` then `awardPoints`), `onSuccess`, `handleSkillTap` and the bulk `mutate` are unchanged; `ManualPointsDialog`, `BulkPointsDialog`, `ReadingTheoryScoreEntry`, `SetMonitorControl` write blocks show no hunks; nothing batched, debounced or delayed; attribution is `awardPoints`' own `created_by`. Retry: yes it can double-award when the first request committed and its answer was lost, or when the first of the two inserts succeeded (M2); in bulk it re-awards every child. Remounts: none found. Tools live in the same `ToolCard`s with unchanged ids; timer and noise meter are contexts; the launcher change is class names, a `SheetClose` button and chip labels. Background music lives in the sheet as before (behaviour unchanged).

g. **Voice points.** Yes. The diffs in `voiceAward/*` and `VoiceAwardTool.tsx` are colour/class/wrapping and a "Problem: " prefix only; wake word, voiceprint, listener, the 3 s cancel, the unsure confirmation and the 100 cap are not in any hunk; `VOICEPRINT_MODEL_CREDIT` still renders in the enrolment dialog.

h. **Smart Upload split.** Yes. `git diff -U0 b38d1a50 aurelia/tch-materials -- src/pages/TeacherSmartUpload.tsx` has hunks inside the logic region only at base lines 244, 274, 279, 284 (classes `isError`/`refetch`, review-queue error throw); `runPipeline`, `rescanVocab`, `runTeamPhoto`, `submitLinkMutation`, `feedbackMutation`, `reviewMutation`, `approveVocabMutation`, `retryMutation` bodies are untouched. The parts' calls (`retryMutation.mutate(w)`, `approveVocabMutation.mutate(w)`, `reviewMutation.mutate({ work: w, decision })`, `feedbackMutation.mutate(w)`, `submitLinkMutation.mutate()`, `runPipeline(files, "general"|"vocab")`, `runTeamPhoto(files)`, `rescanVocab(j)`) match the base JSX one for one; the file input keeps `accept`, `multiple`, `capture` and the value reset. No part has an effect or a supabase import; no vendor call runs on mount or in a loop. Assistant text is labelled ("Assistant's draft, not yet your words", "What the assistant read", the name guess as a guess), and Approve says what the child will see.

i. **Materials.** Journal "New entry" calls the same `setIsCreating(true)`; the editor's insert is untouched: yes. Resources: `handleDownload` uses `getResourceSignedUrl` + `openHttpUrl` (unchanged); the Smart Upload link tile uses `safeHttpUrl`: yes. ARASAAC attribution on the empty panel and with the editor: yes (`t-language-1280.png`). Exam report PDFs: this list has no PDF generation; nothing in the document pipeline touched: yes. `ExamReportsManager.pageHeading` is optional, default false; `ExamReportsTab.tsx:15` and `StudentDetail.tsx:293` keep their heading level and behaviour, but they do get the restyled list (visual change only). The section's error fix is inert (M3).

j. **Tabs in the URL.** Yes for both. `TeacherAssignments.tsx:19-42` and `TeacherClassDetail.tsx` read `?tab=`, fall back on unknown or missing values (create / calendar), write with a functional `setSearchParams` that copies every other parameter, `replace: true`.

Interactions from the teacher home to the oldest waiting work: two ("Grade homework" to `?tab=grade`, then "Grade this work" on the first card).
