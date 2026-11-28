Where I am / next step: package written, not run (no tsc, no vite, no tests on this machine). Next: the lead type-checks, renders the Assignments page (all three tabs, `?tab=grade`), the grading panel, the video homework page and the dialogs, and answers "Needs the lead".

# TCH-GRADING: Grading and assignments

Branch `aurelia/tch-grading`, base `a5af2820`.

Two interactions from the teacher home to the oldest ungraded work: "Grade homework" (`/teacher/assignments?tab=grade`) opens the Grade tab on "To grade", oldest first; "Grade this work" on the first card opens the panel. After a save the panel offers the next one ("Grade the next one", focused, so Enter continues).

## 1. Screens

| Screen / part | What was wrong | What I changed | Loading | Empty | Failed | Ready | Phone | Left |
|---|---|---|---|---|---|---|---|---|
| Assignments page (`pages/TeacherAssignments.tsx`) | Hand-built header, grid tabs, tab not in the URL; the home's `?tab=grade` landed on Create; filter chips in a card inside a card | `Page` + `PageHeader` + `UnderlineTabs` (Create / Calendar / Grade). Tab mirrored as `?tab=` (see 3a). Class filter above each tab, no card. Status chips moved into the grading list (it knows the counts) | n/a (tabs' own) | n/a | n/a | yes | yes | - |
| Grade tab list (`teacher/HomeworkGradingList.tsx`) | Newest 100 graded + ungraded, filtered in the browser, 20 per page: old ungraded work fell out of view. Plain "Loading submissions...". Failed read = "No submissions yet". Emoji as icons (book, calendar, speech, tick, hourglass). InkRing over a capped list | Views: **To grade** (count, default; its own query, oldest first, 3b), Graded, Not handed in, Latest 100 (the old read, labelled as such). Count line ("N pieces of work waiting for a grade, oldest first"; "More than 500 ... the oldest 500 are shown"). Cards: `Surface`, child name first (never cut), title, class, "Handed in d MMM yyyy", `StatusBadge` with a word, one primary "Grade this work". lucide icons only. Exit of a graded card 180 ms (was a spring). InkRing removed: its figures came from the capped 100 and were not true of the class | yes (`SkeletonRows`) | yes ("Nothing is waiting for a grade", designed; filtered: "Nothing waiting in this class" + "Show every class") | yes (`ErrorState` + Retry; "not the same as having nothing to grade") | yes | yes (buttons full width, wrap) | - |
| Grading panel (dialog in the same file) | Dialog closed on save; no next; Enter did nothing; validation by toast; "Reverse Early Bonus (-5 XP)" one tap under Submit, no confirm, unchecked writes | Labels above fields, 16 px inputs, "Grade (required)", errors under the field (`aria-invalid` + `aria-describedby`). Enter in the grade field saves a valid form; Escape closes without saving (Radix). "Save grade" / "Saving...". After the server answers: "Grade saved" (InkCheck), the next waiting piece (name, title, class, date) and "Grade the next one" (focused) / "Back to the list". Attachment download also in the panel. Reverse moved into a closed "More actions" disclosure with a sentence, behind `ConfirmDestructiveDialog` (3c, 3d) | n/a | "Nothing else is waiting for a grade" | write errors: toast + in-panel line for the reversal | yes | yes (dialog inset, scrolls, stacked buttons) | - |
| Create: set-homework form (`teacher/AssignmentUpload.tsx`) | `*` labels, emoji in the Type options, missing fields by toast, button "Upload Assignment" with a spinner | `Section` + one `Surface`. Labels above, "(required)", errors under Class and Title tied to the field, lucide icons in Type, help line on the attachment, "Set the homework" / "Saving..." (disabled while pending). Insert, upload, `video-rubric` call and `student_ids` (never sent: NULL = the whole class) exactly as before | n/a | n/a | n/a | yes | yes | - |
| Create: your homework list (same file) | "Failed to load teacher data. Please refresh." only for one of the two reads; the homework read's error read as "No assignments yet"; class name as a badge | `Section` "Your homework", `SkeletonRows`, `ErrorState` + Retry for each read, empty none / filtered, rows as `Surface`, class name as text (wraps), Video as `StatusBadge`, "Grade work handed in on paper" (the old "Grade" button: it opens the offline dialog) | yes | yes | yes | yes | yes | - |
| Edit homework (`teacher/EditHomeworkDialog.tsx`) | Native `confirm()` for delete; a failed load left an empty form that Save would write; "Cancel" | Failed load = `ErrorState` + Retry, form hidden. Delete behind `ConfirmDestructiveDialog` ("Keep the homework" / "Delete the homework"). "Save the changes" / "Saving...", "Close without saving". Title error under the field | yes | n/a | yes | yes | yes | - |
| Paper grading (`teacher/GradeOfflineDialog.tsx`) | Failed read said "All students have submitted online! (emoji)"; child rows were clickable cards (no keyboard) | `ErrorState` + Retry; empty "Everyone has handed in through the app"; rows are buttons with a `StatusBadge`; grade error under the field; Enter saves; "Save grade" / "Saving..."; "Back to the class". Upsert and `award_homework_points` unchanged | yes | yes | yes | yes | yes | - |
| Class filter (`assignments/ClassSelector.tsx`) | Bare "Loading classes..." (`text-muted-foreground`); a failed read offered only "All Classes" silently | `SkeletonText`; failed read: alert line + Try again; label "Class", "Every class" | yes | n/a | yes | yes | yes | - |
| Calendar tab (`assignments/AssignmentCalendar.tsx`, also the student's) | For a teacher the query returns `[]` by design, so the month is always empty while the page says "Click on any date to view assignment details"; RPC error read as empty | Teacher: a plain note that due dates are not drawn here yet and are listed under Create (see 5.2). Both roles: a failed read is `ErrorState`; skeleton; day dialog rows are buttons; state as `StatusBadge` | yes | yes (student) | yes | yes | yes | teacher read (5.2) |
| Video review queue (`video-homework/VideoReviewQueue.tsx`) | Empty or failed = render nothing (also on the video page); emoji-free but Badge colours; "Draft 72" | Opt-in `showStates` (the video page uses it; the home keeps the old "nothing" because it says the state itself). States as words: "AI draft 72, to check", "AI drafting", "Needs you", "Approved, sent", "Sent back", "Needs your attention". `Section` heading `h3` by default, `h2` on the video page | yes | yes | yes | yes | yes | - |
| Homework videos dialog (same file) | Failed read = "No videos yet." | Skeleton, `ErrorState` + Retry, empty | yes | yes | yes | yes | yes | - |
| Video review panel (`video-homework/VideoReviewPanel.tsx`) | Failed read = "This child has not sent a video yet."; Badge colours | `ErrorState` + Retry ("nothing was sent to the family"); skeleton; state words. AI-made text labelled while not approved: "AI draft, not sent" badge, "AI draft note:" before each criterion comment, "(AI draft - edit before you approve)" on the child and parent notes, "(suggested by the AI draft)" on gaps; the existing "(AI draft - adjust freely)" on scores kept. "Approving..." / "Sending back..." while pending. `approve_video_feedback`, the criteria upsert and every score untouched | yes | yes | yes | yes | yes (unchanged layout) | - |
| Rubric editor (`video-homework/VideoRubricEditor.tsx`) | A failed read filled the form with the default criteria, which Approve would write over the real rubric; `window.confirm` for a redraft | `ErrorState` + Retry instead of the form; redraft over an approved rubric behind `ConfirmDestructiveDialog`; "Approved" / "AI draft, not approved" badges; "Save as draft" / "Approve the rubric" with "Saving..." / "Approving..." | yes | n/a | yes | yes | yes | - |
| Video homework page (`pages/TeacherVideoDashboard.tsx`) | Hand-built header; failed read = "No video homework yet."; "AI" / "Final" unexplained | `Page` + `PageHeader`, the queue with states, `Section` "Students" with `FilterBar` (live count), skeleton, `ErrorState`, empty none / filtered with "Clear the search", rows as `StatusBadge` words, "AI draft 72" / "Approved 80", "Copy parent link" / "Making the link..." | yes | yes | yes | yes | yes | nav entry (5.3) |
| Staff PDF button (`homework/HomeworkPdfDownload.tsx`, `pill-compact` only) | 32 px raw `bg-primary` pill | 44 px outline button with a spoken label; used only by the two lists above | n/a | n/a | n/a | yes | yes | - |

`homework/LessonQuizPlayer.tsx`, `QuizResultReadOnly.tsx`, `RichText.tsx`: student side, not touched.

## 2. Motion

Nothing new above 200 ms: the graded card's exit is a 180 ms tween (was the `soft` spring for its height); the "More actions" disclosure uses `Disclosure` (`tab`, 200 ms). InkCheck (existing) on "Grade saved" and on a just-graded card in the Graded / Latest views. The existing "All graded" Seal is kept, now when the waiting list (all classes) goes from one or more to none after a grade saved here. No celebration added.

## 3. Defect fixes

a. **Tab in the URL** (`pages/TeacherAssignments.tsx:19-41`). Before: `<Tabs defaultValue="create">`, the URL ignored. After: `?tab=create | calendar | grade` read on load; missing or unknown -> `create` (today's default); a tab change writes it with `replace: true`, every other parameter kept. The grading tab's id is **`grade`**, so the home's `/teacher/assignments?tab=grade` opens it.

b. **Ungraded work, oldest first, in the query** (`teacher/HomeworkGradingList.tsx:146-163`). Same table, columns, client, class scoping (`fetchGradingClassIds`, the same reads as before).
   Before (the only read, all views):
   ```
   supabase.from("homework_submissions")
     .select(`*, students!inner(full_name), homeworks!inner(title, class_id, classes!inner(name))`)
     .in("homeworks.class_id", classIds)
     .order("submitted_at", { ascending: false })
     .limit(100)
   ```
   then in the browser, "Submitted" = `submitted_at && !grade`, 20 per page.
   After, the default "To grade" view:
   ```
   supabase.from("homework_submissions")
     .select(`*, students!inner(full_name), homeworks!inner(title, class_id, classes!inner(name))`)
     .in("homeworks.class_id", classIds)
     .not("submitted_at", "is", null)
     .is("grade", null)
     .order("submitted_at", { ascending: true })
     .limit(501)        // 500 shown; the 501st only says "more than 500"
   ```
   The other views keep the "before" read exactly (`:166-180`, key `["all-homework-submissions", user, classIds]`, fetched only when one of them is open). Status values checked: `homework_submissions.status` is `submitted` / `graded`; the list never read `status` and still does not (it reads `submitted_at` and `grade`). Two differences to know: (1) a row with `grade = ''` (empty string) counted as "Submitted" in the browser and is not in "To grade" now (it is in Graded, as before); the grading panel never writes an empty grade. (2) The teacher home counts `status = 'submitted'` (`TeacherDashboard.tsx`, not mine), so a re-submission over a graded row, or a row with `status` and `grade` out of step, can make the home's number and this list differ. The class filter stays in the browser (as before), so with more than 500 waiting the oldest 500 across classes are the ones filtered.
   Also: the class-id reads and both submission reads now throw on `error` (an `ErrorState`) instead of reading as "no classes" / `[]`.

c. **Reverse Early Bonus behind a confirm** (`HomeworkGradingList.tsx`: More actions `:842-889`, confirm `:892`). Before: a `destructive-quiet` button directly under "Submit Grade", one tap, no confirm. After: inside "More actions" (closed by default), opens `ConfirmDestructiveDialog`: "Reverse {child}'s early bonus?", "{homework}. 5 points come off {child}'s points for this homework, as a minus 5 points line on the class board. This cannot be undone from this screen.", "Keep the bonus" (focused) / "Reverse the bonus" / "Reversing...".

d. **Reverse Early Bonus: writes checked** (`HomeworkGradingList.tsx:300-361`). Before: the reward read, the `early_submission_rewards` update and the `point_transactions` insert ignored `error`, so a failed insert left the reward marked reversed with no -5 row and said "reversed". After: each step's error is read and thrown in words: read failed / nothing to reverse ("Nothing was changed"), mark failed ("Nothing was changed"), insert failed after the mark ("The bonus was marked as reversed, but the 5 points were not taken off (...). Ask an admin to check this child's points."). Shown in the panel (`role="alert"`) and as a toast. What is written is unchanged.

e. Failed reads that looked like "nothing": the rubric editor (filled the default criteria; Approve would overwrite the rubric), the edit dialog (empty form; Save would blank the homework), the paper-grading dialog, the video panel, queue dialog and video page, the calendar, the class filter. Each now shows the failure.

## 4. Strings added (staff, English only; no Vietnamese on these pages)

Page: "Homework", "Set homework for your classes, see when it is due, and grade what children hand in.". Grading: "To grade", "Graded", "Not handed in", "Latest 100", "{n} piece(s) of work waiting for a grade[ in this class], oldest first.", "More than 500 pieces of work are waiting for a grade. The oldest 500 are shown, oldest first.", "The latest 100 submissions, newest first.", "Nothing is waiting for a grade", "Every piece of homework handed in has been graded. New work appears here, oldest first.", "Nothing waiting in this class", "Show every class", "Waiting for a grade", "Handed in {date}", "Grade this work", "Grade (required)", "Press Enter to save. Escape closes without saving.", "Enter a grade first.", "Points must be between 0 and 100.", "Save grade", "Saving...", "Grade saved", "Next waiting", "Grade the next one", "Back to the list", "Nothing else is waiting for a grade", "More actions", the reversal sentences in 3c / 3d, "The homework could not be loaded". Forms and dialogs: "Set new homework", "Set the homework", "Your homework", "Grade work handed in on paper", "Choose the class this homework is for.", "Give the homework a title.", "Edit homework", "Save the changes", "Close without saving", "Delete the homework", "Keep the homework", "Everyone has handed in through the app", "Nothing handed in". Video: "AI draft {n}, to check", "AI drafting", "Approved, sent", "AI draft, not sent", "AI draft note:", "(AI draft - edit before you approve)", "(suggested by the AI draft)", "No videos waiting for you", "Copy parent link", "Replace the approved rubric?", "Replace with a new draft", "Keep the approved rubric".

Student-facing: `AssignmentCalendar` (student role) now shows "The homework calendar could not be loaded" / "Nothing was changed." on a failed read (English only; it had no Vietnamese before). Vietnamese draft for `src/lib/copy/` if the lead wants it there: "Không tải được lịch bài tập" / "Không có gì bị thay đổi."

## 5. Needs the lead

1. **AGENTS.md line about `HomeworkGrading`** ("Staff screens count only the named children (`HomeworkGrading`, `useAssignmentAnalytics`)"): that file is deleted (it was imported nowhere). The live grading screen, `HomeworkGradingList`, lists submission rows, so it never counted unsubmitted children. Change the parenthesis to `useAssignmentAnalytics` only, or name the screen that should hold the rule.
2. **Teacher calendar has no data**: `AssignmentCalendar`'s query returns `[]` for any role but student (`AssignmentCalendar.tsx`, the `return [];` after the student branch). I did not add a read. Proposal: the page passes the `teacher-homeworks` rows it already reads in `AssignmentUpload` (`fetchTeacherData` + `fetchHomeworks`, same keys, cached) as an `assignments` prop; statuses would need submissions (a new read), so first version shows due dates only. Until then the tab says so.
3. **Nav entry for `/teacher/videos`** (shell, P3): still reachable only from the teacher home.
4. **Class scoping**: `fetchGradingClassIds` (grading) and `ClassSelector` still derive classes from every session the teacher ever had (no limit; PostgREST caps at 1000 rows). Kept as instructed ("the same class scoping"). Switch both to `useTeacherClasses` (TCH-DAILY 4.4) when the lead decides; that changes which classes count, so it is not a styling change.
5. `ConfirmDestructiveDialog` swallows the handler's error and closes; the grading panel and the rubric editor report the failure themselves (in-panel line / toast). If the dialog should keep itself open on failure (DESIGN_SYSTEM s.14: "a failure is shown inside the dialog"), that is a change to `src/components/ConfirmDestructiveDialog.tsx` (not mine): catch, keep open, render the message in `text-hec-danger`.
6. Preview fixtures to see the states: submissions waiting (more than 20, one from weeks ago, one with an attachment, one with assignment instructions), more than 500 waiting, a class filter with none waiting while others are; a failing `homework_submissions` read; an `early_submission_rewards` row (and a failing `point_transactions` insert); video submissions in each status with one `teacher_attention`; a failing `video_homework_rubrics` read; an empty and a failing class list.

## 6. Needs backend

- A count of work waiting per class (the list only knows the 500 it read). Not built.
- "Late" in the teacher calendar needs submissions per homework for staff (see 5.2). Not built.

## 7. Files deleted

- `src/components/teacher/HomeworkGrading.tsx` (572 lines). Proof: `grep -rnw "HomeworkGrading" src scripts preview` returns only `src/components/teacher/HomeworkGrading.tsx:34` (its own export). Mentions elsewhere are prose only (AGENTS.md, two migration comments, docs).

---

# Round 2 (TCH-PAGES-R2, branch `aurelia/tch-pages-r2`, base `5c2aba9a`)

Written, not run (no tsc, vite, tests or dev server on this machine). Corrects `reviews/R1-TEACHER-PAGES.md` for assignments and grading, by the lead's rulings.

## R2.1 Rulings and findings

| Item | State | Where |
|---|---|---|
| M1 video work never graded in the text panel | done | `HomeworkGradingList.tsx`: `WAITING_SELECT` (+`submission_type` on the joined `homeworks`), `isVideoWork`, `kindOf`, `openSubmission` refuses, refusal view in the dialog, `submitGrade` refuses, "next" skips video; `VideoReviewQueue.tsx` `HomeworkVideosDialog` gains `focusStudentName` (display only: that child's videos first, `aria-current`) |
| M4 failed `teachers` / `teaching_assistants` reads | done | `HomeworkGradingList.tsx` `fetchGradingClassIds`; also `assignments/ClassSelector.tsx` (the same two reads on this page) |
| m2 Enter in Points | done | Points input `onKeyDown` prevents Enter (Enter saves only from the grade field) |
| m3 confirm dialogs close on failure | done | early-bonus confirm and the rubric redraft confirm now let the rejection reach `ConfirmDestructiveDialog`, which stays open and says "It did not work." (the mutation's own `onError` still writes the panel line / toast) |
| m4 "AI draft" for a hand-saved draft | done | `VideoRubricEditor.tsx`: "Draft, not approved" |
| m5 class filter with more than 500 waiting | done | chip count keeps "+" with a class filter; the line says "At least N in this class (the oldest 500 across your classes were checked), oldest first." |
| m8 four primaries, warn icon, "PDF" | done | only the first gradable card on the page has the filled button, the rest outline; no badge on To grade rows (every row there is waiting; other views say "Waiting for a grade" in neutral); `HomeworkPdfDownload` `pill-compact` reads "Homework sheet (PDF)" / "Open homework sheet" |
| m9 Calendar tab dead end | done | `TeacherAssignments.tsx`: tabs are Create / Grade; `?tab=calendar` now falls back to Create like any unknown value |
| m16 delete wording | done | `EditHomeworkDialog.tsx`: "The homework is removed for every child it was set for." |
| m17 empty attention box | done | `VideoReviewPanel.tsx`: the box renders only for a non-empty string |
| m1 home count | not done (not my file) | see Needs the lead |
| Craft | done | one filled primary per view (above); the page filter is labelled "Show class" so it is not taken for the form's own Class field; the set-homework due date is read back under the native field as "Due 4 Dec 2026" (the field itself may show mm/dd/yyyy); an empty grade now reads as not graded on a card too (`isGraded` was true for `""`, which hid "Grade this work" on rows the To grade read returns) |

Also fixed while there: a video row in To grade shows a neutral "Video homework" badge and "Review the video"; the count line adds "N of them are videos, reviewed in the video review." when any are waiting.

## R2.2 Reads changed (before -> after; what a failure shows)

1. To grade read (`HomeworkGradingList.tsx`, `waitingQuery`). Before: select `*, students!inner(full_name), homeworks!inner(title, class_id, classes!inner(name))`. After: the same plus `submission_type` inside `homeworks!inner(...)`. Table, `.in("homeworks.class_id")`, `.not("submitted_at","is",null)`, `.or("grade.is.null,grade.eq.")`, order, limit 501 unchanged. Failure: unchanged `ErrorState` "The homework could not be loaded" + Retry.
2. `fetchGradingClassIds`: the `teachers` and `teaching_assistants` reads now throw on `error` (requests unchanged). Before: a failure fell through to `[]` = "Nothing is waiting for a grade". After: `ErrorState` "The homework could not be loaded ... This is not the same as having nothing to grade." + Retry.
3. `ClassSelector.tsx`: the same two reads now throw. Failure: the existing alert line "Your classes could not be loaded, so only "Every class" is offered." + Try again (before: silently "Every class" only).
4. Latest 100 read: unchanged. Its rows do not carry `submission_type`; a row is matched to the To grade row by id. A row the To grade read does not hold offers "Grade it under To grade" (switches the view) instead of opening the panel.
5. `HomeworkVideosDialog`: same read (`useVideoQueue({ homeworkId })`), reordered on screen only.

## R2.3 Writes

From `git diff 5c2aba9a -- src`, every `+`/`-` line that holds a write call: (a) `reverseEarlyBonusMutation.mutateAsync({ homeworkId, studentId })` same call and arguments, now outside a `try/catch` so the dialog sees the rejection; (b) `draft.mutateAsync()` in the rubric redraft confirm, same, ditto; (c) `awardSkillMutation.mutate(failed.args)` REMOVED (the live grid's Retry, see TCH-CLASSROOM Round 2). No insert / update / upsert / delete / rpc / function call was added or changed in its table, arguments or order. Behaviour on purpose: the grade update and `award_homework_points` are no longer sent for a video row from this panel (M1); `approve_video_feedback` is untouched.

## R2.4 Needs the lead

1. `src/lib/navSections.ts:189` "Homework calendar" -> `/teacher/assignments?tab=calendar` now lands on Create. Remove the entry (or point it at Create) until the calendar has teacher data.
2. m1: `TeacherDashboard.tsx` (TCH-DAILY) counts `status = 'submitted'` over `useTeacherClasses`; the list counts `submitted_at` set and grade null or empty over `fetchGradingClassIds`. Give the home the list's predicate (`.not("submitted_at","is",null).or("grade.is.null,grade.eq.")`) or show the list's count. It now also includes video work, which the list reviews in the video review.
3. The review's open question stands: one live check that PostgREST accepts `grade.eq.` (empty value) inside `or()`.
4. Preview fixtures for the new states: (a) a `homework_submissions` row, `submitted_at` set, `grade` null, whose homework has `submission_type: "video"`, plus a `video_submissions` row for the same homework and child (full_name equal) and one for another child: To grade shows "Video homework" + "Review the video", the dialog lists that child first; (b) the `teachers` read returning `{ error: { message: "boom" } }`: the Grade tab shows "The homework could not be loaded"; (c) 501 waiting rows across two classes with the filter on one class: "At least N in this class ..."; (d) a row with `grade: ""`: shows "Grade this work"; (e) the early-bonus `point_transactions` insert returning an error: the confirm dialog stays open with "It did not work." and the sentence from the mutation.
