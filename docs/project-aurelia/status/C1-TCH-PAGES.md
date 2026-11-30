Where I am / next step: written and committed on `aurelia/c1-tch-pages`, not run (no tsc, vite or dev server on this machine; the one pure suite passes). Next: the lead registers the preview screens (Needs the lead 1), type-checks, renders the URLs below at 390 and 1280 px with reduced motion, and answers "Needs the lead".

# C1 TCH-PAGES: assignments and grading, class page and in-lesson tools, materials

Branch `aurelia/c1-tch-pages`, base `19659c4d`. Brief: `reviews/R2-TEACHER-PAGES.md` (N13 and "What would it take"), continuation brief s.4 Teacher row ("Carry class and session into grading, assignments, materials, assessments, lesson tools and reports... Open grading and return to its filter").

## What changed and why (one line per finding)

| Finding | Change | Files |
|---|---|---|
| R2 N13: "Review the video" marked every child with the same full name | Matched by `student_id` only (`childFirst`); the marked row says "This child" in words with a stronger edge; "No video from X is here yet" once the read answered and none is that child's. The queue's select gains `student_id` (one column of the same table, named read change) | `video-homework/VideoReviewQueue.tsx`, `teacher/HomeworkGradingList.tsx` |
| Brief s.4: grading returns to its filter | The list's filters live in the address: `view` (to-grade / graded / not-handed-in / latest), `q` (search: child, homework or class, accents not needed), `sort` (oldest / newest; default the view's own), `page`, and the page's `class`. The open piece of work is `submission=<id>`, a history entry of its own: browser Back, Escape, the panel's close and the new "Back to grading" button all return to the exact filtered list; "Grade the next one" replaces the entry (Back still goes to the list) and follows the search and order the teacher sees. A reload reopens the same list, and the same work while it is still waiting; a link to work no longer waiting says so and opens nothing; a video in the link opens the video review. Defaults are never written, so `/teacher/assignments?tab=grade` (the home's link) is the default list | `teacher/HomeworkGradingList.tsx`, `pages/TeacherAssignments.tsx`, `lib/teacherPageContext.ts` |
| Search and order (new controls) | One `FilterBar`: Search, Show class, Order, Reset filters; live "N of M match the search"; its own empty state "Nothing matches the search" + "Clear the search". Over the rows already read (no new request) | `teacher/HomeworkGradingList.tsx` |
| R2 N4 second half: two "Try again" for one failure | When the grading list's class read fails, the class picker (same `teachers` read) says nothing of its own; the list's one Retry also refreshes the picker | `assignments/ClassSelector.tsx`, `teacher/HomeworkGradingList.tsx` |
| Brief s.4: carry class and lesson into pages | One contract for every page: `?class=<id>` and `?session=<id>` (the name /teacher/attendance and the Schedule already read; `?lesson=` is read too, the name /teacher/lessons uses). The page preselects the class (from the lesson when only the lesson is given), says so in one line ("Showing Flyers Comets, the class of your lesson on Sat 29 Nov at 17:30."), and offers one way out ("Show every class" / "Clear the link"). A class that is not the teacher's, or a lesson not found / not readable, is said in words and the page shows its usual content | `teacher/PageContext.tsx` (new), `lib/teacherPageContext.ts` (new) |
| ... Assignments (both tabs) | Class in `?class=` (was page state); the set-homework form's Class starts on that class while the teacher has not picked one, says "Filled in from the class this page is showing" under the field, follows the page's class while only filled in, and is never replaced once the teacher chose; the insert is unchanged (it sends the class the form shows) | `pages/TeacherAssignments.tsx`, `teacher/AssignmentUpload.tsx` |
| ... Leaderboard | `?class=` opens that class; `?session=` opens the lesson's class, in Live when that lesson is running now (once; a switch to Standard stays). A class picked by hand drops the link | `pages/TeacherLeaderboards.tsx` |
| ... Smart upload | Step 1 starts on the link's class once (never over the teacher's choice) and says why under the picker ("Chosen for you: the class of your lesson on ..."); an unusable link is said above the pickers | `pages/TeacherSmartUpload.tsx`, `smart-upload/ContextPickers.tsx` |
| ... Vocabulary audit | Starts on the link's class (the first class otherwise, as before) and says so; picking another drops the link | `pages/TeacherVocabularyAudit.tsx` |
| ... Journal | Opens Class journals on the link's class and says so | `teacher/TeacherJournalViewEnhanced.tsx` |
| ... Resources | New "For class" filter over the class ids each resource already carries (no new read); a link starts it there; its own empty state "No resource is for X yet" + "Show every class" | `pages/TeacherResources.tsx` |
| R2 design consistency: one name per page | Layout title = page title = menu / breadcrumb: "Leaderboard" (was "Class Leaderboards" / "Class leaderboards"), "Journal" (was "Student Journals"), "Exam reports", "My student works", "Level defence", "Vocabulary audit" (Layout titles were title case), "Video homework" (header said "Video homework progress") | the seven pages |
| R2 craft: raw palette in my files | The 11 lines in the points dialogs and the team maker that still carried raw palette / `dark:` in the dead non-Ivory branch keep only the Ivory class (count 11 -> 0 in these files) | `shared/BulkPointsDialog.tsx`, `shared/ManualPointsDialog.tsx`, `shared/ReadingTheoryScoreEntry.tsx`, `classroom-tools/TeamMaker.tsx` |

Already done on main before this round and confirmed in code: N1-N12, the m14 edge case and the page names of tch-pages-r3 (`ed1db062`).

## Reads and writes

- Reads added: (1) `useLessonContext` (`teacher/PageContext.tsx`): `sessions.select("id, class_id, date, start_time, end_time, status").eq("id", <session>).maybeSingle()` through the caller's client, only when the address names a lesson; a failure or no row is said in words and changes nothing the page may do. (2) `video_submissions` select gains `student_id`.
- No read removed. Every write is byte-identical: the grade update and `award_homework_points`, the early-bonus reversal, the homework insert (it sends `formData.class_id`, the value the form shows, as before), Smart upload's uploads and inserts (`classId`, the picker's value), the points dialogs, the resource handlers. The only code near a write that changed is which value a picker STARTS on.
- Search, order and the resources class filter run in the browser over rows already read.

## Preview (fixtures in `preview/visual-ux/screens/c1tchpages.ts`, made-up names; registration is the lead's)

Base: `http://localhost:8091/?screen=<id>` plus the parameters below. Expected results in words.

1. `c1-grading` (`/teacher/assignments?tab=grade`, 24 waiting in two classes)
   - Type "nguyen" in Search: the list keeps the Nguyễn children (no accents typed), the bar says "N of 24 match the search", the address has `&q=nguyen`. Choose Order "Newest first": `&sort=newest`, newest first. Choose Show class "Movers Sparks (Tue/Thu)": `&class=cls-t1`, the note above the tabs says "Showing Movers Sparks (Tue/Thu) only." with "Show every class".
   - Press "Grade this work" on a card: the panel opens, the address gains `&submission=sub-c1-..`. Press browser Back: the panel closes and the list is exactly as before (same search, order, class, page). Open again and press "Back to grading": the same. Press Escape: the same.
   - `&page=2` (no filters): cards 21-24 and "21–24 of 24". Reload with `&submission=sub-c1-5&q=nguyen`: the list is filtered and the panel is open on that work.
   - `&submission=sub-gone`: the list, the line "The work in the link is not waiting for a grade any more (it may have been graded), so it was not opened.", no panel; the address loses `submission`.
   - `&view=graded`: the Graded chip is pressed, two graded cards, "From the latest 100 submissions, newest first."
   - Save a grade (any text, Enter): "Grade saved", the next waiting piece in the order shown; "Grade the next one" opens it; Back returns to the list, not to the graded work.
   - Reset filters: search, order and class return to the defaults in one step (the view stays).
2. `c1-grading-twins`: To grade has a "Video homework" card for Nguyễn Minh Anh with "Review the video". Press it: "Videos for this homework" lists two videos both named Nguyễn Minh Anh; only the first (submitted yesterday 18:00, AI draft 64) has "This child" and the stronger edge; the other (two days ago 08:00, AI draft 81) has neither. Screen reader: only that `li` has `aria-current`.
3. `c1-grading-fail`: Grade tab shows "The homework could not be loaded" with ONE "Try again"; the Show class picker shows "Every class" and no error line of its own.
4. `c1-assign-link` (`&session=ses-lr-1`, yesterday's Flyers Comets lesson): the note "Showing Flyers Comets, the class of your lesson on <yesterday> at 17:30." with "Show every class"; the list shows only Flyers Comets work. `&tab=create`: Show class is Flyers Comets and the form's Class is filled in with "Filled in from the class this page is showing..."; pick another class in the form, then change Show class: the form keeps the teacher's pick. `&session=ses-missing`: "The lesson in the link was not found, so the grading list shows every class." + "Clear the link". `&class=cls-elsewhere`: "The class in the link is not one of yours, ...".
5. `c1-board-link` (`?session=ses-t-now`, the lesson running now): Leaderboard opens Movers Sparks in Live, the note names the lesson; press Standard: it stays Standard. `?class=cls-t2`: Flyers Comets, Standard, "Showing Flyers Comets only." Pick another class in the header: the note goes and the address loses `class`. Note: "running now" uses the browser's clock (unchanged page logic, TCH-CLASSROOM R2.4 item 4), so the harness must run in Asia/Bangkok for Live.
6. `c1-smart-link` (`?session=ses-lr-1`): step 1's Class is Flyers Comets with "Chosen for you: the class of your lesson on ... Change it if the photos are from another class." Pick another class: the line goes. `&session=ses-missing` replaces it with the note above the pickers.
7. `c1-vocab-link` (`?class=cls-t2`): the audit opens on Flyers Comets with the note; pick Movers Sparks: the note goes.
8. `c1-journal-link` (`?class=cls-t2`): opens on Class journals, Flyers Comets chosen, the note above the tabs.
9. Existing `teacher-resources` with `&class=cls-t2`: "For class: Flyers Comets", one resource (Sea animals flashcards), the note; `&class=cls-t1`: "No resource is for Movers Sparks (Tue/Thu) yet" + "Show every class".
10. Page names: `teacher-leaderboards`, `teacher-journal`, `teacher-exam-reports`, `teacher-vocab-audit`, `teacher-video`: the browser tab title, the header and the breadcrumb say the same words.

Phone (390 px): the grading filter bar stacks Search, Show class, Order (each full width, 44 px); the note wraps with its button under the sentence; the panel's "Back to grading" and "Save grade" stack, Save on top.

## Tests

- New pure suite `scripts/pgtest/teacher-pages-c1.test.mjs` (62 cases, passing: `node scripts/pgtest/teacher-pages-c1.test.mjs`): the video match by id with two children of one name, the filter address round trip and the defaults, Back to grading = the exact filtered URL, the class / lesson note in every case, accent-free search, order, pages. Add it to `scripts/pgtest/run.mjs` (Needs the lead 2).
- No existing pure suite names these files (`grep -l "VideoReviewQueue\|HomeworkGradingList\|TeacherAssignments" scripts/pgtest/*.mjs`: none).

## Needs the lead

1. Register the preview screens: in `preview/visual-ux/screens/index.ts` add `import { C1_TCH_PAGES_SCREENS } from "./c1tchpages";` and `...C1_TCH_PAGES_SCREENS,` inside `SCREENS`; list them in `docs/project-aurelia/PREVIEW_SCREENS.md`.
2. Add `teacher-pages-c1.test.mjs` to `scripts/pgtest/run.mjs`.
3. For the teacher-day builder (C1 TCH-DAY): link a lesson's tools as `/teacher/assignments?tab=grade&class=<class>&session=<lesson>`, `/teacher/assignments?tab=create&class=..&session=..`, `/teacher/smart-upload?class=..&session=..`, `/teacher/leaderboards?class=..&session=..`, `/teacher/resources?class=..`, `/teacher/journal?class=..`, `/teacher/vocabulary-audit?class=..`. `class` alone works; `session` alone works too (one small read). The home's `Grade homework` link (`?tab=grade`) needs no change.
4. `src/lib/navSections.ts:190` "Homework calendar" still points at `?tab=calendar` (lands on Create): remove it (R2 m9, the lead's).
5. R1 m1 (the home's grading count vs the list), m6 (class calendar opening hours early, `GlobalCalendar`): not mine, unchanged.
6. The `teacher-classes` query key of the class picker has no user id (unchanged); a role switch in one tab could show the previous account's classes until it refetches. A key change is the lead's call.

## Needs backend / owner

- None for this round. (Homework and student work carry no lesson id, so a lesson link narrows those pages to the lesson's class, not to the lesson itself.)

## Not done

- Exam reports and Language support take no class context: Exam reports has no class filter of its own (adding one would change which reports a teacher sees, a list query), and Language support's per-class switch is per set, not a page filter.
- The class page (`/teacher/classes/:id`) is already one class; its `?session=` belongs to `GlobalCalendar` (not mine).
- The remaining dead non-Ivory ternaries in the points dialogs and tool bodies (only the lines that carried raw palette were simplified; the reading-theory header kept its switch so it lines up with its rows).
- Known limits, from the code review (all minor): Resources checks a link's class against every active class the teacher can read (`useClasses`, the page's existing read), so another teacher's class is accepted and filters to an empty list instead of "not one of yours". On Assignments, when the class list itself fails, a link's class falls back to every class with the failure shown (the picker's line, or the grading list's error) but no sentence about the link.

## Code review (medium) and what was fixed

Fixed: Back then Forward reopened the panel with the unsaved grade (now fresh, and only while the work waits); a link to work beyond the oldest 500 said "may have been graded" (now says it is not among the oldest 500); "1 of 10 match" plural; a non-uuid lesson id read as a failed read (22P02 is now "not found"); "Clear the link" on Journal and Vocabulary audit left the link's class selected; the reading-theory header no longer mixes grids outside Ivory. Left as limits: the two lines above.
