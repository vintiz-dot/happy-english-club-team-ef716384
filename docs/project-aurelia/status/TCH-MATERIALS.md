Where I am / next step: package written, not run (no tsc, no vite, no tests on this machine). Next: the lead type-checks and renders Smart Upload (four steps), Resources (list and the add dialog), Language Support, the Vocabulary audit, the Journal (all three tabs and the editor) and Exam reports, then answers "Needs the lead".

# TCH-MATERIALS: teacher materials and records

Branch `aurelia/tch-materials`, base `b38d1a50`. Package P5 of `inventory/A4-teacher.md`.

## 1. Screens

| Screen / part | What was wrong | What I changed | Loading | Empty | Failed | Ready | Phone | Left |
|---|---|---|---|---|---|---|---|---|
| Smart Upload page (`pages/TeacherSmartUpload.tsx`, now about 610 lines; parts in `components/smart-upload/`) | 1,298 lines in one file; card-in-card; header with emoji tile; "Cloud Vision reads it" wording; the review queue read as empty when its read failed | Split first (commit `da7a853e`, no behaviour change), then restyled (`af3e48c7`): `Page` + `PageHeader`, four numbered steps: 1 class and child, 2 add the photos (what happens to each photo is said in words), 3 what is happening to your photos, 4 review and approve. `UnderlineTabs` for Student work / A vocabulary page | n/a (parts) | n/a | n/a | yes | yes | - |
| Step 1 `ContextPickers.tsx` | `<p>` labels, not tied to the selects; a failed classes read showed an empty picker | Labels above (`htmlFor`), "(required)", help text; failed read = `ErrorState` + Retry; the empty-classes sentence kept | yes (placeholder) | yes (sentence) | yes | yes | yes | roster read still toasts and returns [] (see 3d) |
| Step 2 `StudentWorkPanel.tsx`, `VocabScanPanel.tsx`, `Dropzone.tsx` | File input was `display:none`: a keyboard could not reach the upload area; link form had placeholders as labels | `Dropzone` with a focusable (sr-only) input, visible focus ring, the reason it is disabled in words; mode switch "One child / A team" in a labelled group; link fields have labels, button "Add the link" / "Adding..." | n/a | n/a | n/a | yes | yes | - |
| Step 3 `PipelineActivity.tsx` | Dots and `truncate max-w-[180px]` on file names; "Rescan" | Each upload one row: `StatusBadge` word (Uploading, Reading, Ready to review, Failed) + the full file name + the message. Vocab result words listed with the state in words. "Read this page again" (same `rescanVocab` handler). Entry animation and `InkCheck` / `LiveDot` removed (motion budget) | n/a | hidden when none | n/a | yes | yes | - |
| Step 4 `ReviewQueue.tsx`, `ReviewCard.tsx` | Failed read = "Nothing waiting for review"; 40-character cut of the error; icon-only AI button; Approve did not say what the child sees; AI draft in the note box not labelled | `SkeletonRows`, `ErrorState` + Retry (see 3a), empty none. Per item: file name, kind in words, state badge, the assistant's name guess worded as a guess with its percentage, "What the assistant read" in a `<details>`. Notes box labelled "Note for the child" with a badge "Assistant's draft, not yet your words" while the stored draft is untouched. "Draft a note with the assistant" is a text button. Approve says "When you approve, the child sees this work and your note on their profile." Vocab words: tick list with 44 px rows, button "Approve N words and add them to the word bank" | yes | yes | yes | yes | yes | - |
| My student works (`pages/TeacherStudentWorks.tsx`) | Hand-built header | `Page variant="wide"` + `PageHeader`; the shared `StaffWorkGallery` is mounted untouched (it has its own search, filters and states; see 5a) | n/a | n/a | n/a | yes | yes | gallery states are the admin package's |
| Resources list (`pages/TeacherResources.tsx`) | Spinner, emoji in the filter menus and as the type tile (`text-white` on a colour), colour-coded Bloom / PYP chips (raw palette), failed read = "No resources", native-style delete dialog | `Page` + `PageHeader` + `FilterBar` (search, then three labelled selects: Bloom's level, PYP theme, Who can see it) with a live "N resources" count and "Reset filters". Rows: lucide type icon + the type in WORDS (PDF, Video, Link, "PDF and link"), full title, Shared / Private badge, "For: classes", "Tags: ..." as text, Open / Download, Edit, Delete as labelled buttons. Delete behind `ConfirmDestructiveDialog` naming the resource. `Previous / Next` kept | yes | yes (none / filtered) | yes | yes | yes | see 5b |
| Resource add / edit dialog (`resources/ResourceUploadDialog.tsx`, handlers untouched, lines 112-345) | `*` labels, one long form, a keyboard could not use the drop area, `⏳` emoji spinner, Bloom / PYP chips in raw palette | Four steps: 1 What is it, 2 The file or the link, 3 Who will see it (share switch + classes, "Choose at least one class" shown while none is chosen), 4 Tags (optional). Drop area is a `role="button"` that opens on Enter / Space. Progress in words ("Uploading file 3 of 7. Keep this window open"), button text follows. Success is still the existing toast after the server answered | n/a | n/a | n/a | yes | yes | - |
| `resources/ResourceCard.tsx` | - | Not touched: nothing imports it (student page uses `ResourceRow`). Left as is | n/a | n/a | n/a | n/a | n/a | could be deleted later (5c) |
| Language Support page (`pages/TeacherLanguageSupport.tsx`) | `truncate` on a set title, a failed read said only "not switched on", "Not on for any class" badges | `Page` + `PageHeader`. Set list: full name, sentence count, `StatusBadge` "On for N classes" + the class names, or "Not switched on for any class"; if the activations read failed: "Classes could not be checked". `SkeletonRows`, `ErrorState` + Retry, `EmptyState`. Phone still shows list or editor. ARASAAC attribution shown with the editor and on the empty right-hand panel | yes | yes | yes | yes | yes | see 6a |
| Set editor (`language-support/SetEditor.tsx`, logic lines 1-209 untouched) | Cards in cards, `window.confirm` for delete, "Saved" only | Three steps: 1 Name the set, 2 Write the sentences and check the pictures, 3 Who will see it. A status line from what the code knows: Saving... / Not saved: reason / Unsaved changes / Saved. Per-class switch row says "On: children can read it" / "Off: children cannot see it" and the section says what children then see. Delete behind `ConfirmDestructiveDialog`. `PictureStrip`, `PictogramPicker`, the lexicon and the frozen cells untouched | n/a | yes | n/a | yes | yes | - |
| Vocabulary audit (`pages/TeacherVocabularyAudit.tsx`) | See 3f: it is a READ-ONLY monthly audit, not an approve / reject queue. Reads dropped errors; emoji flag; coloured stat tiles | `Page` + `PageHeader`; labelled class select and month control ("November 2026"); `UnderlineTabs` Whole class / One student; `StatRow`; the leaderboard as `Table` / `RowList` below `sm`; saved words as articles. Same three reads, same order; they now keep their error and "Try again" re-runs them | yes | yes | yes | yes | yes | 6b |
| Journal page + view (`pages/TeacherJournal.tsx`, `teacher/TeacherJournalViewEnhanced.tsx`) | Hand-built header; pickers without labels; failed picker reads only toasted; no way to start an entry (3b) | `Page variant="workspace"` + `PageHeader`; reading column (`max-w-3xl`); `UnderlineTabs`; labelled pickers; "New entry" restored; "Entry saved" shown after the save answered | yes | yes | yes | yes | yes | - |
| Journal list (`journal/JournalList.tsx`) | Failed read = toast then "No journal entries found"; emoji calendar; 3-line clamp; `AlertDialog` | Entries as dated `<article>`s (weekday, date, kind in words, "edited"), serif title, 150-character excerpt, Read / Edit / Delete / Leave with the entry named in the label. `FilterBar` with "N entries". `ErrorState` + Retry. Delete behind `ConfirmDestructiveDialog` naming the entry | yes | yes (none / filtered) | yes | yes | yes | - |
| Journal editor (`journal/JournalEditor.tsx`, `handleSave` write block untouched) | Card; toasts for missing fields; a failed load of an entry for editing left an empty form that Save would write over it (3c) | One surface, labels with "(required)", errors under the field, a status line: "Nothing written yet" / "Unsaved changes. Nothing is saved until you press Save entry." / "Saving..." / "Not saved: reason". NO autosave (brief C6). "Close" / "Close without saving" | n/a | n/a | yes | yes | yes | - |
| Journal viewer (`journal/JournalViewer.tsx`) | `text-muted-foreground`, `text-2xl`, "PPP" date | Token styling, `DialogDescription` with the date and "edited" date | n/a | n/a | n/a | yes | yes | - |
| Exam reports page + list (`pages/TeacherExamReports.tsx`, `exam-reports/TeacherExamReportsSection.tsx`, `ExamReportsManager.tsx`) | Spinner; a failed classes read passed `[]` and showed every report the RLS allows; failed list read = "No exam reports yet"; native delete dialog | `Page` + the manager's own `PageHeader` (new optional prop `pageHeading`; embedded use in StudentDetail / admin keeps the old heading). List: child's full name, the report title (serif), class, exam date, written date, "PDF attached". `FilterBar` + count. `ErrorState` for both reads. Delete behind `ConfirmDestructiveDialog` naming the report and the child | yes | yes | yes | yes | yes | see 5d |
| Exam report editor (`exam-reports/ExamReportEditor.tsx`, write block lines 154-218 untouched except validation) | Toasts for missing fields, "Cancel" | Labels "(required)", errors under the field, a description saying the student can read it once saved, "Saving...", "Close without saving" | n/a | n/a | n/a | yes | yes | - |
| Level Defence page (`pages/TeacherLevelDefense.tsx`) | - | `Page variant="workspace"` around the admin tab; nothing else | n/a | n/a | n/a | yes | n/a | the tab is the admin package's |

## 2. Motion

Nothing added. Removed from Smart Upload: the pipeline card's entry animation, the review cards' exit fade, `InkCheck` and `LiveDot` in the activity list (a state word replaces them). `showSeal("All reviewed")` stays in the page's effect (not touched). Page arrival comes from `Page`; the tab underline from `UnderlineTabs`; dialogs from the existing primitives.

## 3. Defect fixes

a. **Review queue: a failed read looked like an empty queue** (`pages/TeacherSmartUpload.tsx:127-134`). Before: `const { data } = await ...; const rows = data || [];`. After: `const { data, error: queueError } = ...; if (queueError) throw queueError;` so react-query reports `isError`; the screen shows `ErrorState` + Retry only when there is nothing earlier to show (`failed={queueFailed && reviewQueue.length === 0}`). Same table, filters, order, limit. This is the one read whose body I changed.
b. **No way to start a journal entry** (`teacher/TeacherJournalViewEnhanced.tsx:141`, buttons in each tab). The `isCreating` state and the editor existed; `git log -S"setIsCreating(true)"` shows the three "New" buttons were present until the staff release `35d6801c` and are gone from this file. I put a "New entry" button back on each tab; it calls the same `setIsCreating(true)`. Student tab: the editor still asks for the student when none is chosen.
c. **Editing an entry whose load failed** (`journal/JournalEditor.tsx:192`). Before: a failed `loadEntry` only toasted and left an empty form; typing a title and pressing Save would have overwritten the entry's content with the empty editor. After: `ErrorState` + Retry instead of the form.
d. **Failed classes read treated as "no classes" in exam reports** (`exam-reports/TeacherExamReportsSection.tsx:61`). Before: `staffClassIds || []` -> an unfiltered list. After: `ErrorState` + Retry until the classes are known.
e. **Failed class / class-member / month reads in the vocabulary audit** (`pages/TeacherVocabularyAudit.tsx:147-215`). Before: errors discarded, so "No classes assigned" or "No activity". After: `ErrorState` + "Try again" (re-runs the same three reads through a `reloadKey` in the effects' dependencies).
f. **Vocabulary audit is not an approval queue.** The direction asked for "words waiting for a teacher, approve / reject"; the page has none (inventory 6.2 says read-only). The approval of scanned words is in Smart Upload step 4 (`ReviewCard.tsx`, vocab block: tick list, approve, reject). I restyled the audit as it is and did not invent a queue. The "source in words" column is not possible: the page's read does not select a source column (see 6c).
g. **Keyboard**: Smart Upload's drop areas (`smart-upload/Dropzone.tsx:36`) and the resource dialog's drop area (`ResourceUploadDialog.tsx:419`) can now be reached and opened from the keyboard.
h. **Native confirms**: Language Support's `window.confirm` (`SetEditor.tsx:371`) is now `ConfirmDestructiveDialog`; the resource, exam report and journal deletes use it too. The delete handlers (`handleDelete`, `del`) are the same functions; the dialog only closes after they finish (`del.mutateAsync()` instead of `del.mutate()`; same mutation, same `onSuccess` / `onError`).
i. **Unsaved / saving / failed lines** in the journal and set editors are derived from state that already existed (`loading`, `dirty`, `save.isPending`, `save.isError`) plus `touched` / `saveFailed` set where the code already knew (typing, the existing `catch`).

## 4. Strings added

Teacher pages only, English only (the app's teacher pages carry no Vietnamese); nothing in `src/lib/copy/`.

## 5. Needs the lead

a. `components/gallery/StaffWorkGallery.tsx` (shared with the admin package, not edited): it still uses `Input` / `Badge` of the old kit and has its own search; if the admin package restyles it, My student works follows without a change here. Its loading and error states are that package's.
b. `src/lib/resourceConstants.ts` (read-only for me): `BLOOMS_LEVELS`, `PYP_THEMES` and `FILE_TYPE_MAP` carry raw palette classes (`bg-red-100 ... dark:`) and emoji. The Resources screens no longer use the `color` fields or the emoji, so the constants can drop them once nothing else reads them (the student `ResourceRow` may).
c. `src/components/resources/ResourceCard.tsx` is imported nowhere (Grep of `src/`, `scripts/`, `preview/` finds only its own file; `ResourceRow.tsx` mentions it in a comment). I left it. It could be deleted in a clean-up.
d. Exam reports: the data has no draft / published state (`exam_reports` has no status column; a saved report is readable by the student). I did not show a state badge or the word "published"; the editor and the list say "once it is saved the student can read it". The PDF buttons the direction mentions do not exist on this list (only a "PDF attached" badge); the report PDF generators are not here, so nothing was touched. If a "draft" state or a download is wanted, see 6d.
e. Preview fixtures: Smart Upload needs a `student_work` queue with one row each of `processing`, `failed` (with `error_message` and `storage_path`), `needs_review` general with `ai_draft`, `needs_review` vocab with `vocab_pending`, a team row and a link row; and one failing read to see `ErrorState`.
f. `TeacherLevelDefense` wraps the admin tab in `Page` and adds no `PageHeader`, because the tab draws its own heading in a card. If the admin package gives the tab a `PageHeader`, nothing else to do; if it does not, a header here is a one-line change.

## 6. Needs backend (not built)

a. Language Support sets have no draft / approved state; the only state is "saved" and per class on / off. The list shows exactly that.
b. Vocabulary audit: the three reads are hand-rolled effects (kept so requests and their order are identical). Moving them to React Query is safe only with the same keys and results; not done.
c. A "source" (typed, scanned from a page) per saved word: `student_vocabulary_entries` may carry it but the audit's select does not read it; adding it is a read change.
d. Exam reports: a draft state and a "published to the family" step would need a column; today saving is publishing to the student.

## 7. Writes and vendor calls untouched

Each line below is in the final file. `git diff -U0 b38d1a50 -- <file>` shows no hunk inside these ranges for any restyled file; for Smart Upload see the last paragraph.

| File | Writes and calls (final line numbers) |
|---|---|
| `pages/TeacherSmartUpload.tsx` | upload pipeline 195-285 (`shrinkPhoto` 201, `fileStore.upload` 207, `student_work` insert 211, `ocr-vocab-scan` / `ocr-student-work` invoke 229, failed-row update 271); rescan 287-315 (invoke 291); team photo 317-356 (shrink 323, upload 328, insert 332); link insert 369 (mutation 358); `generate-work-feedback` invoke 399 (mutation 394); review update 425 and `refresh-student-profile` 451 (mutation 417); `ocr-vocab-scan` approve invoke 465 (mutation 461); retry invoke 491 (mutation 488) |
| `components/resources/ResourceUploadDialog.tsx` | `handleSubmit` and every create / update call 258-340; lines 112-345 unchanged |
| `pages/TeacherResources.tsx` | `handleDelete` 124-134 and `handleDownload` (`getResourceSignedUrl`, `openHttpUrl`) 135-150, unchanged; `hooks/useResources.ts` not touched |
| `components/journal/JournalEditor.tsx` | update 120 / insert 146 / `journal_members` insert 159 (the whole `try` block 115-175); only the validation above it and the `catch` gained state |
| `components/journal/JournalList.tsx` | soft delete 128, leave 148 (`handleDelete`, `handleLeave`), read `loadEntries` unchanged apart from `setLoadFailed` |
| `components/exam-reports/ExamReportEditor.tsx` | storage remove 161 / 169, upload, update 195, insert 202 (lines 154-218 unchanged except the validation block above them) |
| `components/exam-reports/ExamReportsManager.tsx` | `handleDelete` 87-103 (storage remove 92, delete 94), unchanged; list read unchanged |
| `components/language-support/SetEditor.tsx` | override upsert 93, set update 139 / insert 145, class upsert 165, delete 177: all in lines 1-209, which are unchanged (`git diff` hunks start at line 15, imports, and 209) |
| `pages/TeacherVocabularyAudit.tsx` | read only; the three reads' requests are unchanged, error handling added |

**Smart Upload, how I checked.** The split commit `da7a853e` moved the markup into `components/smart-upload/` and left every query, mutation and handler in the page. `git diff -U0 da7a853e~1 da7a853e -- src/pages/TeacherSmartUpload.tsx` has hunks only in the import block (base lines 22-183, which moved the two picker components and the `UploadJob` type out) and from base line 689 (the JSX); base lines 185-688 (`useUploadClasses`, all queries, `runPipeline`, `rescanVocab`, `runTeamPhoto`, `submitLinkMutation`, `feedbackMutation`, `reviewMutation`, `approveVocabMutation`, `retryMutation`, the seal effect) have no hunk. `git diff -U0 b38d1a50 -- src/pages/TeacherSmartUpload.tsx` after the restyle adds exactly four hunks inside that region: base line 244 (`isError`, `refetch` added to the classes destructure), 274 and 279 (destructure and the `error` check of the review-queue read, 3a) and 284 (the `throw`). Nothing else in the region differs. Where things live now: `runPipeline` page lines 195-285, `rescanVocab` 287-315, `runTeamPhoto` 317-356, `submitLinkMutation` 358-390, `feedbackMutation` 394-414, `reviewMutation` 417-458, `approveVocabMutation` 461-483, `retryMutation` 488-504. The parts only call these through props (`onFiles`, `mutate`, `rescanVocab`); no part imports `supabase`, `fileStore` or `shrinkPhoto`.

## 8. Files deleted

- `src/components/teacher/TeacherJournalView.tsx` (135 lines). Proof: `Grep "TeacherJournalView\b"` over `src/`, `scripts/`, `preview/` found only its own definition; every other hit was `TeacherJournalViewEnhanced`, which is imported by `pages/TeacherJournal.tsx`.

## 9. Files added

`src/components/smart-upload/`: `types.ts`, `pickers.tsx` (the two pickers moved unchanged), `ContextPickers.tsx`, `Dropzone.tsx`, `StudentWorkPanel.tsx`, `VocabScanPanel.tsx`, `PipelineActivity.tsx`, `ReviewQueue.tsx`, `ReviewCard.tsx`.

---

# Round 2 (TCH-PAGES-R2, branch `aurelia/tch-pages-r2`, base `5c2aba9a`)

Written, not run (no tsc, vite, tests or dev server on this machine). Corrects `reviews/R1-TEACHER-PAGES.md` for materials and records, by the lead's rulings.

## R2.1 Rulings and findings

| Item | State | Where |
|---|---|---|
| M3 exam reports | done | `TeacherExamReportsSection.tsx`: all four class reads (`teachers`, `sessions`, `teaching_assistants`, `session_participants`) throw on `error`, so the existing `ErrorState` "Your classes could not be loaded" + Retry can fire (it could not before: section 3d of round 1 was inert). `ExamReportsManager.tsx`: a non-admin with `staffClassIds` an EMPTY array, no fixed student or class, lists nothing (`noStaffClasses`: the query returns `[]` without a request) and shows "No classes, so no exam reports" / "Exam reports are listed for the classes you teach. You have no classes yet; when you do, their reports appear here." Admin (`staffClassIds={null}`, `isAdmin`) and `StudentDetail` (`fixedStudentId`) are unaffected |
| M6 Smart Upload numbered 1-4 always | done | `PipelineActivity.tsx` renders step 3 with nothing running: "Nothing is uploading. Photos you add in step 2 appear here while they are uploaded and read." Step 4 already rendered its empty state |
| m10 Resources | done | `TeacherResources.tsx`: "Added d MMM yyyy" (date-fns `format`); the 112 px type column is gone: the tile is just the 44 px icon from `sm` (the type in words was already the first item of the line under the title; on a phone the icon sits in that line) |
| m11 journal column | done | `TeacherJournalViewEnhanced.tsx`: `max-w-3xl` without `mx-auto`, so the reading column starts on the page header's left edge |
| m12 vocabulary audit says "nothing" twice | done | `TeacherVocabularyAudit.tsx`: a month with no saves, answers, points or rows shows one `EmptyState` "No vocabulary activity this month yet" (no four zero figures); otherwise the section description is only the accuracy sentence, never "No practice answers yet" beside an empty state |
| m13 title case | done | "Exam reports" (manager default title; also the admin tab's heading, visual only), "Resources" |
| m14 Approve before a child is chosen | done | `ReviewCard.tsx`: Approve is disabled until a child is chosen, by the same rule `reviewMutation` applies (`reviewStudent[w.id] || w.student_id`); under the picker: "Choose the child first. Approve stays off until you do, so the work cannot go to the wrong profile." (tied by `aria-describedby`). Team rows carry their first member as `student_id`, so they pass |
| m15 journal editor while loading | done | `JournalEditor.tsx`: `entryLoading` (true from the first render when an `entryId` is given, set around `loadEntry`); while it is true the editor draws a skeleton and no form. Failed load: the round-1 `ErrorState` |
| m17 (video) | done | in TCH-GRADING Round 2 |
| Craft | done | the language-support set editor no longer says "You have no classes yet." when the class read failed (see R2.2); the Smart Upload steps read 1, 2, 3, 4 |

## R2.2 Reads changed (before -> after; what a failure shows)

1. Exam reports class ids (`TeacherExamReportsSection`): same four requests; before `const { data } = ...` (a failure gave a short or empty list, which then showed every report); after: throw -> "Your classes could not be loaded / Nothing was changed. The exam reports are not shown until your classes are known." + Retry.
2. Exam reports list (`ExamReportsManager`): unchanged request; for a teacher with no classes it is not sent and the list is empty (before: sent without the class filter).
3. Smart Upload classes for teachers go through `fetchAccessibleClasses`, which now throws (see TCH-CLASSROOM Round 2, R2.4): the existing step 1 `ErrorState` + Retry can fire.
4. `SetEditor` (language support) reads `useTeacherClasses()`'s `isError` / `refetch` (same query): failure -> "Your classes could not be loaded, so they cannot be switched here. Nothing was changed." + Try again.
5. `JournalEditor` entry read: unchanged request; only a loading flag around it.

## R2.3 Writes

From `git diff 5c2aba9a -- src`: no write call line changed in these files. Smart Upload's `reviewMutation.mutate({ work, decision: "approved" })` is the same call; the button is only disabled in the case where the mutation already threw "Assign a student before approving" before writing. The journal insert / update, the exam report delete and upload, the resource handlers and the set editor's writes are untouched.

## R2.4 Needs the lead

1. `TeacherLanguageSupport.tsx` reads `useTeacherClasses()` for class NAMES only; on a failure the list shows "On for N classes" without names. Fine to leave; say if you want a line there.
2. Preview fixtures for the new states: (a) the exam reports `teachers` read returning `{ error }`: "Your classes could not be loaded" + Retry; (b) a teacher whose `sessions` read returns `[]` and who is not a TA: "No classes, so no exam reports"; (c) Smart Upload with no jobs: step 3 resting line; (d) a `student_work` row `needs_review`, `workflow: "general"`, `student_id: null`, not teamwork: Approve disabled with the sentence under the picker; (e) `/teacher/journal` editing an entry whose read is held for 2 s: skeleton, no form; (f) a vocabulary month with no rows: one empty state; (g) a resource created 25 Nov 2026: "Added 25 Nov 2026".
