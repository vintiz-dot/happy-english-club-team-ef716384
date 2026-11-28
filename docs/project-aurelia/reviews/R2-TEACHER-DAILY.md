# R2-TEACHER-DAILY: The Teacher's Day, round 2 (branch `aurelia/tch-daily-r2`, base `15bcf479`)

Reviewer: independent, read-only; not the R1 reviewer. Code read at `aurelia/tch-daily-r2` (merged into the worktree HEAD) with `git show` / `git diff 15bcf479 aurelia/tch-daily-r2 -- src/` and, for the before-state, `5cf480a9`. Screenshots in the `review\r2\` scratch folder. No database or network service was queried. Motion judged from code, not seen.

## 1. Verdict

- Teacher home: 79/100 - NEEDS REFINEMENT (R1: 67)
- Attendance page: 70/100 - NEEDS REFINEMENT (R1: 64)
- Register sheet: 77/100 - NEEDS REFINEMENT (R1: 62)

The corrective round is real work: every R1 Major is fixed or honestly answered, the save path and the proof pre-check are untouched, and the home now answers "what needs me" in one glance at 1280. None passes. The home has no exceptional category and still says "no register is waiting" while a register is open for the lesson running now; the attendance page could not be seen populated (the preview user has no lessons) and its phone calendar hides today; the register's new close question focuses a write (Save, which flips the lesson to Held and runs tuition and streak effects) instead of the action that changes nothing, and two of its links go to the same page.

## 2. R1 findings: status

| R1 | Status | Evidence |
|---|---|---|
| Major 1 "Nothing changed" on a never-saved register | **Fixed** (with two edge cases, see Verified a) | `AttendanceDrawer.tsx:294-300` `registerEverSaved = Held || some(stored)`; status line `:660-674` says "Not saved yet. Nothing has been recorded ..."; "Saved. Nothing changed" only once saved. Not seen rendered: both register screenshots show the not-yet-open state (no Save, no line). |
| Major 2 lists stale after a save | **Fixed** | `saveAllMutation.onSuccess` (`:198-201`) invalidates `[DAY_LESSONS_KEY]` (prefix of `[key, userId, day]`, `useTodayLessons.ts:82`) and `["attendance-tool-counts"]`; `SessionActionsModal` success too (`:802-803`). Cache only. |
| Major 3 failed read above "Attendance up to date" | **Fixed** (at base, confirmed) | teacher-home-error-1280.png: the Schedule tab now shows "The schedule could not be loaded" with Try again; no "Attendance up to date" chip, no "0 sessions". |
| Major 4 admins awarding participation points | **Fixed** (reverted to the old visible behaviour) | `:692-707` `role === "teacher" &&`; truth table in Verified e. The UTC date stamp and `filteredStudents` remain, correctly left as an owner question. |
| Major 5 header buttons cut at 375 | **Fixed** | teacher-register-375.png top: "Class report / Plan, talk time, each child, transcript" and "Who's speaking / Tap who talks during the recording" stack, wrap, both outline. |
| Major 6 focus lesson twice, two filled primaries | **Fixed** | teacher-home-1280.png: one filled "Mark attendance" (NOW card); timeline row 1 reads "Now · shown in the card above" with no buttons; not-yet-open rows are a dashed ghost control with "Register opens at 04:12" beside it. |
| Minor 7 Needs you below the day on phones | **Partly** | `TeacherDashboard.tsx:454-466` one-line summary, `lg:hidden`. It counts only finished-unmarked registers, grading and videos, so an open register for the lesson in progress is never in it (see Finding 2). Not visible in teacher-home-375.png because nothing qualified. |
| Minor 8 empty day says every register is marked | **Fixed** | teacher-home-empty-1280.png: "No registers today."; header meta dropped. |
| Minor 9 grading skeleton forever | **Fixed** | `:364-371` `classesQuery.isError` branch with Try again before the skeleton branch. |
| Minor 10 links not landing where they say | **Fixed** | `TeacherAssignments.tsx:13-29` reads `?tab=grade`; class rows say "Open class". |
| Minor 11 report offered before a lesson starts | **Fixed** | `LessonActions.tsx` `reportOffered` excludes `upcoming`; screenshot rows 2 and 4 have no report button. |
| Minor 12 keyboard details | **Fixed**, with a verbosity cost (Finding 6) | `MarkChip.tsx` `hasCommandModifier`; hint split, keys under `(pointer:fine)`; sr-only announcement in the status region. |
| Minor 13 "Register marked" overstated | **Fixed** | `lessonState.ts` word "Lesson held", `held` flag used everywhere. |
| Minor 14 30 s clock re-renders the week grid | **Fixed** | `TeacherScheduleCalendar` wrapped in `memo` (no props). The rest of the page still re-renders every 30 s (cheap). |
| Minor 15 date formats / spellings | **Partly** | Sheet header now "Sunday 29 November" (both register screenshots). "Canceled" still beside "Cancelled" on the same home screen (teacher-home-1280.png calendar chip at y~1640 vs timeline "Cancelled"); shared GlobalCalendar. |
| R1 g: class list can be shorter | **Partly** | `missingToday` heuristic (`TeacherDashboard.tsx:146-164`) lists today's classes the list omitted and says so; `fetchAccessibleClasses` still ignores `error`, so the undetectable cases remain (builder says so). An archived class with a lesson today will raise the warning every day. |

Nothing made worse that R1 had passed, except the new close question (Finding 1), which is new behaviour.

## 3. Verified in code

**a. "Never saved" is decided soundly for almost every writer: YES, with two edge cases.**
Writers of `attendance` and what they put in `marked_by`:
- `mark-attendance` (the register's Save): every upserted row `marked_by: user.id` (`index.ts:233-240`), then `sessions.status = 'Held'` where Scheduled (`:295-299`); a future lesson is reverted to Scheduled by the 20251016045745 trigger, which is exactly why `marked_by` is needed for the admin's future save. Proof-refused children are left out of the upsert, never written with NULL. Saved -> shown saved. Correct.
- Seeding `_attendance_seed_for_class_dates` (20251012065759, 20260906024727), transfer seed (20261106100001:82), `auto-mark-attendance` (`marked_by: null`, no Held), `attendance_apply_evidence` (20261123100000:765, NULL, no Held), the proof guard's kept insert (`NEW.marked_by := NULL`, :537), the checked `repair` op (20261114091000:802, NULL): all NULL -> correctly "not saved".
- Person writers: old `AttendanceMarking.tsx:196-200` (`marked_by: user?.id`), the D4 `set_marks` exec (20261114091000:794, `p_uid`), Stars sync (`marked_by = auth.uid()` + Held, 20261104090000:857-860): saved. The codebase's own convention matches: the cancel guard counts `a.marked_by IS NOT NULL` as "a person marked" (20261112091000:350).
- Edge 1 (false "saved"): `pause_enrollment` (20261113120000:91-106) writes Excused with `marked_by = admin` on every lesson in the pause window, future ones included. A class with one paused child therefore shows "Saved. Nothing changed since the register was loaded." on a lesson nobody has marked, and the close question never appears: R1 Major 1's failure, for those lessons. No `src/` caller remains (only `types.ts`), so new pauses come only from SQL; rows from older pauses may still sit on future lessons (not checkable without the database). Same effect in `AttendanceTool.tsx:144` (`counted.saved`).
- Edge 2: a lesson made Held by the Stars sync after one child (or reverted/edited by an admin) reads "Saved." though most rows are seeds. Defensible (the lesson was held), but "Saved." overstates.
- Reverse (saved shown as never saved): not found. `marked_by` FKs were dropped without SET NULL (20261127120000), so deleting a teacher's account keeps their marks "saved". A cached list from `SessionDetailDrawer` (no `stored`) reads not-saved: the safe side.

**b. Close question only for a never-saved (or changed) register, no trap: YES, but it focuses the write.**
`closeNeedsAsk` (`:348-351`) requires `canEdit && loaded && !failed && !saving && (notSavedYet || unsavedCount > 0)`. Sheet X, Escape and overlay all go through `onOpenChange -> requestClose` (`:409`). In the dialog, Escape and its X call `setConfirmClose(false)` (back to the register); "Close without saving" always closes: no trap. Same z-index layer as the sheet, portalled later, so it sits on top; Radix's layer stack keeps Escape and outside clicks on the dialog only. However `onOpenAutoFocus` focuses **Save the register** (`:727-731`): for a never-saved register with no changes, closing loses nothing (the database rows are what is on screen), while Save writes every mark, flips the lesson to Held, and runs `afterAttendanceMarked` (tuition, streak bonuses). Escape-then-Enter saves. See Finding 1. Links inside the sheet (Class report, Who's speaking, Open lesson report) navigate away without asking, so edits are lost there silently.

**c. Save call and proof pre-check byte-identical: YES.**
The `saveAllMutation` block and `saveAllAttendance` extracted from `5cf480a9`, `15bcf479` and r2 differ only by the four added `onSuccess` lines (two comments, two invalidations). `mark-attendance` and everything under `supabase/` is unchanged in `15bcf479..aurelia/tch-daily-r2`. Client lock (`useAttendanceProof`, `proof.locked` in `toggleAttendance` and `setMark`) unchanged; the Seal moved into `saveAndSeal` with the same try/catch.

**d. After a save: invalidations only, nothing else written: YES.**
`onSuccess` adds `invalidateQueries([DAY_LESSONS_KEY])` and `(["attendance-tool-counts"])`; no write call added anywhere in the diff (no `.insert/.update/.upsert/.delete/.rpc/invoke` in added lines). `AttendanceTool` adds `marked_by` to its read only.

**e. Participation points button: YES, same people as at `5cf480a9`.**
At `5cf480a9:518`: `role === "admin" || role === "teacher" && <Button>` = admin -> `true` (nothing), teacher -> button, other -> nothing; inside `canEdit` (`:502`). Now (`:692`): `role === "teacher" && <Button>`, inside `canEdit && !studentsLoading && !studentsFailed` (`:654`). Admin: no / no. Teacher with an open, editable register: yes / yes (now also hidden while loading or failed, which R1 accepted). Other roles: no / no.

**f. Keyboard marking: YES on every point.**
Handler is the chip's own `onKeyDown` (`:626-639`), not a document listener: typing in the search box types; the confirm dialog and ParticipationPoints are modal Radix dialogs that trap focus. `markForKey` / `stepForKey` return null when Ctrl, Alt or Meta is held (`MarkChip.tsx`), so the browser keeps Ctrl+1. `setMark` refuses Absent/Excused for a proof-locked child and announces "stays Present. There is proof ...". Each change puts "<name>: <mark>" in an sr-only span inside the `role="status"` region. Weaknesses: the same child set to the same mark twice produces an identical string and is not re-announced; the region also holds the long "Not saved yet ..." sentence, which is re-read with every count change (Finding 6).

**g. The read that also selects `marked_by` returns the same rows: YES.**
`.select("student_id, status, marked_by").eq("session_id", id).in("student_id", ids)` (`:115-118`): same table, filters and enrolment list; one more column. `attendance.marked_by` exists since 20251012062405:8 and in `types.ts:282`; no column-level grant or revoke on `attendance` exists in the migrations, so PostgREST will not reject it.

## 4. Scores

### Teacher home - 79/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One filled primary, quiet dashed "not yet" controls, calm rhythm (teacher-home-1280.png); "In progress · Happening now · Now · shown in the card above" says "now" three times on one row. |
| Information hierarchy and usability | 15 | 4 | 12 | The NOW card answers in under three seconds at 1280 and 375, but Needs you says "No lesson has finished yet today, so no register is waiting" while the card offers an open register (Finding 2). |
| Animation and interaction (from code) | 15 | 4 | 12 | Nothing money-adjacent animates, Seal held back on an incomplete count, NowLine only live; motion judged from code, not seen. |
| Functional completeness | 15 | 4 | 12 | Every region has loading / failed / empty, the schedule failure is now an ErrorState (teacher-home-error-1280.png); the class list still cannot detect most failed reads. |
| Navigation and discoverability | 10 | 4 | 8 | Grade homework lands on Grade; class rows honest ("Open class"); "See what needs you" scrolls but does not move focus. |
| Responsive behaviour | 8 | 4 | 6.4 | Stacks cleanly at 375; the week calendar there shows Mon and Tue only, so today's (Sunday's) lessons in the Schedule tab are off-screen; Earnings description wraps to three lines beside the toggle. |
| Accessibility | 7 | 4 | 5.6 | `aria-current` on the focus row, `aria-describedby` on the disabled register, one h1, icon + word states. |
| Performance | 5 | 4 | 4 | Calendar memoised; `lessonState` recomputed several times per 30 s render over a handful of lessons (cheap). |
| Design consistency | 5 | 3 | 3 | "Cancelled" in the timeline and "Canceled" in the calendar chip and legend on the same screen; "calculate-payroll" (a function name) shown to a teacher. |

### Attendance page - 70/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Only the empty day was rendered (teacher-attendance-page-1280.png, "No lessons today"; the preview user has no lessons, the data's fault); the populated Today list is unseen and rated from code as ordinary. |
| Information hierarchy and usability | 15 | 4 | 12 | Today first, the section's description now answers first ("2 finished lessons still to mark · 1 open now", `TeacherAttendance.tsx:43-57`). |
| Animation and interaction (from code) | 15 | 4 | 12 | `enter={false}`; the sheet's 500 ms open (`ui/sheet.tsx:39`) is outside the package and over budget. |
| Functional completeness | 15 | 4 | 12 | Save now refreshes the Today list (Major 2 fixed); failure, empty and loading present. |
| Navigation and discoverability | 10 | 3 | 6 | Two ways to open today's registers (list and calendar); "Other days" titles a calendar whose current week includes today. |
| Responsive behaviour | 8 | 3 | 4.8 | teacher-attendance-page-375.png: the week grid shows MON and TUE only; today is not visible without a sideways scroll inside the card. |
| Accessibility | 7 | 4 | 5.6 | Real buttons, cancelled row not a button and no longer dimmed by opacity. |
| Performance | 5 | 3 | 3 | Today's lessons still read twice (useTodayLessons and GlobalCalendar). |
| Design consistency | 5 | 3 | 3 | Legend "Canceled" against the list's "Cancelled". |

### Register sheet - 77/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Header actions fixed and quiet (teacher-register-1280/375.png); but the photo block's filled "Take photo" (`LessonPhotoCapture.tsx:68`) is a second filled primary next to Save once the register is open. |
| Information hierarchy and usability | 15 | 4 | 12 | Never-saved line and sticky Save are the right answer (code; not seen rendered). |
| Animation and interaction (from code) | 15 | 4 | 12 | No mark animation; the 30 s clock has cleanup; dialog uses the shared hec-in animation. |
| Functional completeness | 15 | 4 | 12 | Saved/never-saved is sound for every live writer; pause rows and "Held after one child" read "Saved." (Verified a). |
| Navigation and discoverability | 10 | 3 | 6 | "Class report" and "Open lesson report" go to the same page (`/class-report/:id` redirects to `/teacher/lesson-report/:id`, App.tsx:218, AGENTS.md); links leave without the unsaved question. |
| Responsive behaviour | 8 | 4 | 6.4 | 375 header fixed, names wrap beside a 44 px chip; the sticky bar with a four-line sentence is unseen at 375. |
| Accessibility | 7 | 3 | 4.2 | Per-child announcements added, but the confirm dialog focuses the write, not the action that changes nothing; the live region re-reads a long sentence on each mark. |
| Performance | 5 | 4 | 4 | One read; one extra column. |
| Design consistency | 5 | 4 | 4 | Date format and sentence-case labels aligned with the pages that open it. |

## 5. Findings, most severe first

**[Major] 1. The close question focuses "Save the register", a write with money effects, even when closing would change nothing** - `AttendanceDrawer.tsx:724-764` (`onOpenAutoFocus` -> `confirmSaveRef`). For a never-saved register with no changes, the database already holds exactly what is on screen, so "Close without saving" loses nothing; Save upserts every mark, flips the lesson to Held (pay) and runs `afterAttendanceMarked` (tuition for Absent/Excused, streak bonuses). A teacher who opens the register at minute 6 to check names and presses Escape, then Enter, has held and marked the lesson. It also asks on every close of an untouched open register, which a teacher meets daily. Why it matters: the brief's rule is that a dialog focuses the safe action, and this one turns an exit into a write. Fix: ask only when `unsavedCount > 0` (changes would be lost); for a never-saved, unchanged register close without asking (the sticky line already says "Not saved yet"). When asking, focus "Keep editing" (a third, outline button, or the dialog's own X) and keep Save as the filled button, not focused. File: `src/components/admin/class/AttendanceDrawer.tsx` (shared admin file: the lead).

**[Major] 2. The home says no register is waiting while the register for the lesson in progress is open** - teacher-home-1280.png: Needs you "No lesson has finished yet today, so no register is waiting." directly beside a NOW card whose filled button is "Mark attendance", and the calendar below shows "1 need attendance". `TeacherDashboard.tsx:276-283` counts only `kind === "unmarked"` (finished); `needsYouSummary` (`:287-297`) likewise, so the phone summary line says nothing in exactly the case where the teacher has something to do now. Why it matters: "what needs me today" is the page's one question, and the aside and the calendar disagree with the card. Fix: count `registerOpen && !held` lessons as "1 register open now (Movers Sparks, in progress)" in Needs you and in the phone summary, and reserve "no register is waiting" for when none is open or unmarked. File: `src/pages/TeacherDashboard.tsx`.

**[Minor] 3. A paused child makes an unmarked register read "Saved."** - Verified a, edge 1: `pause_enrollment` writes `marked_by = admin` on future lessons (20261113120000:91-106). Fix: count a row as a person's register mark only when `marked_by` is set AND its `notes` do not start with "Pause:" (or: saved = Held, or a `stored` row on a child whose mark is not Excused-by-pause); mirror in `AttendanceTool.tsx:144`. Files: `AttendanceDrawer.tsx` (lead), `AttendanceTool.tsx`.

**[Minor] 4. Two buttons in the sheet open the same page** - `AttendanceDrawer.tsx:423-431` "Class report" (`/class-report/:id`, a redirect) and `:716-718` "Open lesson report" (`/teacher/lesson-report/:id`). Fix: keep one, "Lesson report", with the caption "Plan, talk time, each child, transcript", in the header row; drop the duplicate in the photo section.

**[Minor] 5. A second filled primary in the open register** - `LessonPhotoCapture` "Take photo" (teacher-register-1280.png, bottom) is filled beside the sticky filled Save. Fix: pass a `quiet` prop so the sheet renders it outline (`LessonPhotoCapture.tsx`, owned elsewhere: ask its owner or the lead).

**[Minor] 6. The live region re-reads a long sentence on every mark** - `:660-675`: the "Not saved yet ..." sentence and the per-child announcement share one `role="status"`; each count change rewrites the sentence, so a screen reader hears ~30 words per tap; an identical repeat ("An: Present" twice) is not re-announced. Fix: move the per-child announcement into its own sr-only `aria-live="polite"` span outside the status line, append a counter or clear-then-set to re-announce repeats, and keep the status sentence's changing part (the count) in a separate node.

**[Minor] 7. "Saved." after a Stars-sync partial or a Held set without marks** - Verified a, edge 2. Fix: when `Held` and no `stored` row, say "Lesson held. No register saved from this screen yet." instead of "Saved. Nothing changed".

**[Minor] 8. Phone calendar hides today** - teacher-home-375.png and teacher-attendance-page-375.png: Week view shows Mon and Tue only. Fix (shared GlobalCalendar, lead): default to Day or List view under `sm`, or scroll the grid to today's column on mount.

**[Minor] 9. "Now" said three times on the focus row; function name shown to teachers** - teacher-home-1280.png row 1 "In progress · Happening now · Now · shown in the card above"; Earnings description "as calculate-payroll reports them". Fix: on the focus row show only the badge and "Shown in the card above"; Earnings description "This month, from payroll."

**[Minor] 10. "Canceled" and "Cancelled" on one screen** - carried from R1 Minor 15; GlobalCalendar legend and chip (shared file, lead).

## 6. What is genuinely good and must not be lost

- The save path untouched byte for byte, the proof pre-check untouched, and the participation button back to exactly its old audience with the reason written beside it.
- `registerEverSaved` built on the same `marked_by IS NOT NULL` convention the cancel guard and Stars sync already use; a stale cache errs on the "not saved" side.
- One filled primary on the home; the focus lesson named, not repeated; the not-yet-open register as quiet text with the opening time.
- Day lists now follow a save; failures everywhere say so (the schedule ErrorState on the home); the incomplete-class-list warning withholds the "All graded" Seal.
- Keyboard marking that ignores modifiers and refuses with a spoken reason on a proof-locked child; the key hint only where a keyboard is likely.
- Header actions at 375 short, outline, wrapping, 44 px.

## 7. What I could not judge and why

- The register in its editable state: both screenshots show a lesson whose register opens at 23:43 (not-yet-open), so the "Not saved yet" line, the sticky Save bar (and how tall it is at 375), the close question, a proof-locked child and the failed/empty states were judged from code only.
- The attendance page populated: the preview user had no lessons today, so the Today list rows and their summary line are unseen.
- Dark mode: no dark screenshot for any of the three.
- Motion: from code only (reduced motion forced in all screenshots).
- Whether any `pause_enrollment` rows sit on future lessons today: that needs the database, which this review does not query.
- Earnings figures: "figure unavailable" is the preview's (calculate-payroll not stubbed).
