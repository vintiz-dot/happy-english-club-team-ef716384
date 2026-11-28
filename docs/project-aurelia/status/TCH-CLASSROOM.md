Where I am / next step: package written, not run (no tsc, no vite, no tests on this machine). Next: the lead type-checks, then looks by eye at the class page, the live grid on a tablet width, the tools panel and the points dialogs, and answers "Needs the lead".

# TCH-CLASSROOM: The teacher's class page and the tools used during a lesson

Branch `aurelia/tch-classroom`, base `b881ee85`. Twelve commits, one per file or small group.

## 1. Screens

| Screen / part | What was wrong | What I changed | Loading | Empty | Failed | Ready | Phone | Left |
|---|---|---|---|---|---|---|---|---|
| Class page `/teacher/classes/:id` (`pages/TeacherClassDetail.tsx`) | Bare serif title, a card-in-card tab strip, no URL for the tab, a Materials tab that listed nothing, a failed class read looked like "No access", roster failure had no UI, "Add Points" hidden inside the Leaderboard tab | `Page` + `PageHeader` (class name in the serif, wraps, Carry kept; fact: "N children enrolled"; ONE primary "Give points" = the same `ManualPointsDialog`, moved up from the Leaderboard tab; secondary "Open attendance" link). `UnderlineTabs` mirrored in the URL as `?tab=` (see 1a). Roster: skeleton, `ErrorState` + Retry, empty, names wrap (`ul`). Class read failure is its own `ErrorState` (before: read as "No access"). No-access screen is an `EmptyState kind="forbidden"`, same two buttons, same admin-only link rule. Materials: honest empty state (see 1b) | yes | yes (roster, materials) | yes (class, roster) | yes | yes (header actions full width, tabs scroll without a bar) | the "moment" primary (see 6) |
| Live engagement HUD (`teacher/LiveEngagementHUD.tsx`) | Silent on failure, colour-only meter, last-word-only chips | Skeleton, `ErrorState` + Retry, "X of Y children engaged in the last 10 minutes" in words, full names (wrap), "Absent" word on an absent chip | yes | (renders nothing with no children, as before) | yes | yes | yes | - |
| Class monitor (`teacher/SetMonitorControl.tsx`) | Raw `muted` / `warning` classes, emoji, label-less select, English "Failed" only as toast | Tokens, label above the select, verb buttons ("Make monitor", "Remove monitor"), "Saving..." / "Removing...", full name wraps | yes (text skeleton) | yes | not applicable (its read swallows the error; see 5) | yes | yes | - |
| Live assessment grid (`teacher/LiveAssessmentGrid.tsx`) | Text "Loading...", no error UI, awards waited silently, failures only a toast, panel could sit on the child's own card, no tap-away | Skeleton cards, `ErrorState` + Retry, `EmptyState`; per-card "Sending +N" and "Just awarded +N" in words; failed award shown ON the card with Retry / Dismiss (see 2); panel avoids the child's own card (placement test), closes on Escape, on the Close button and on a tap away (not on another child's card or in the points popover / dialogs), returns focus to the card; Bulk Mode `aria-pressed`, "N selected" status; 44 px controls; columns 2 / 3 / 4 / 5 (was up to 6) | yes | yes | yes | yes | yes | - |
| Student card (`teacher/AssessmentStudentCard.tsx`) | A clickable `div` (no keyboard), name at 14 px, present = a green dot only, bulk checkbox double-toggled (Radix box inside a card with its own click) | One real `button` (Enter / Space, focus ring, `aria-pressed` in bulk), name 16 px (17 px from `sm`) wraps, Absent / Excused / Present as words, bulk box drawn (one toggle per tap), press state at 100 ms, still "Just awarded +N" mark at every motion level, failure strip with Retry | n/a | n/a | yes (on the card) | yes | yes | - |
| Radial skill menu, skill button, point token (`RadialSkillMenu`, `SkillButton`, `PointFeedbackAnimation`) | Dead non-Ivory branches; 9-10 px labels in the dead branch | Ivory only (see 7); 100 ms press tokens; token finds the avatar by `data-card-avatar` (falls back to the old `h-14` selector); the token itself is unchanged | n/a | n/a | n/a | yes | yes | - |
| Points sheet (`shared/ManualPointsDialog.tsx`) | "Submit Points", "Processing...", unit missing, no named child, failure only a toast, class-list failure silent | Labels above fields (child, category, ...), points field tabular with the unit "points" and a hint, a sentence "Adds 10 points to <full name>.", confirm button names verb + points + child ("Add 10 points to Nguyen Van An"), "Saving..." while pending, failure also in the sheet in words, class-list `isError` with "Try again". Success is still only `onSuccess` | yes | n/a | yes | yes | yes (bottom sheet) | - |
| Bulk points dialog (`shared/BulkPointsDialog.tsx`) | Same | Same pattern: "Children getting these points (N)" (full names listed), unit, confirm "Add 10 points to 5 children", "Saving...", in-dialog failure. It is mounted by `ClassLeaderboardShared` (shared with the boards, read-only to me), so it shows on every class board page | n/a | n/a | yes | yes | yes | - |
| Reading Theory entry (`shared/ReadingTheoryScoreEntry.tsx`) | Spinner only, load failure read as empty, summary "N students will be updated" | Skeleton rows, `ErrorState` + Retry (either read), `EmptyState`, column units "(points)", summary lists each child by full name with the change, confirm "Save scores for 3 children", "Saving...", in-dialog failure | yes | yes | yes | yes | yes | - |
| Classroom tools panel (`classroom-tools/ClassroomToolsLauncher.tsx`) | Two looks behind `useIvory()`; no labelled way to close (corner icon only); chips "Voice" (traffic light) vs "Voice points", "Number", "Noise", "Teams" | Ivory only; a visible **Close** button in the header (SheetClose); chips named like the cards (see 1c); sentence says closing the panel does not stop the timer or the noise meter; 100 ms press; loading placeholder still under reduced motion | yes | n/a | n/a | yes | yes | - |
| Studio kit (`classroom-tools/studio/StudioKit.tsx`) | A whole second look behind `useIvory()` being false | Ivory only; the proof it was unreachable is in the file header (see 7); tool frame is a labelled `section`; buttons 100 ms press; `Hint` text `ink-soft` (was `ink-faint`, 2.7:1) | n/a | n/a | n/a | yes | yes | - |
| Class screen (`studio/ClassScreen.tsx`) | Same dead branch; 240 ms fade | Ivory only, fade 200 ms (`duration-hec-tab`); title wraps; Exit button and Escape as before | n/a | n/a | n/a | yes | yes | - |
| Timer (`classroom-tools/VisualTimer.tsx`) | Last minute shown only by the ring's colour; presets read "1m"; custom link small | Caption says "Last minute"; presets have spoken names ("1 minute"); custom link 44 px; caption text at least 13 px; the alarm pulse is off under reduced motion | n/a | n/a | n/a | yes | yes | other tools: see 6 |
| Voice points panel (`classroom-tools/VoiceAwardTool.tsx`) | Raw `destructive` / `muted` / `emerald`, 8 px-high targets | Tokens, 44 px select, errors in the command list read "Problem: ...". Logic untouched | n/a | n/a | n/a | yes | yes | - |
| Voice status pill, floating card, enrolment dialog (`voiceAward/*`) | Hex colours; the card cut names with `truncate`; raw palette in the dialog | Tokens; the card's name and heard line wrap; sign + word say plus / minus, colour only helps; ring, 3 s cancel, "unsure -> Confirm", 100 cap, listening and the credit line are untouched (credit line `VOICEPRINT_MODEL_CREDIT` still renders in the enrolment dialog) | n/a | n/a | n/a | yes | yes | `VoiceAwardOverlay.tsx` left as is (see 6) |
| Leaderboards page `/teacher/leaderboards` (`pages/TeacherLeaderboards.tsx`) | Hand-built header, bare "Loading classes..." text, cards around boards | `Page` + `PageHeader` (title, class select and Standard / Live group as actions, a meta line: "A lesson is running for this class: 32 min left" or "No lesson is running"), skeleton, `ErrorState` + Retry, `EmptyState`, `Section` instead of cards. Boards, awarding grid and every query unchanged | yes | yes | yes | yes | yes | - |

### 1a. Class page tab ids (for the navigation thread)

`?tab=calendar` (default), `?tab=roster`, `?tab=leaderboard`, `?tab=materials`, `?tab=settings`. Exported as `CLASS_TAB_IDS` from `pages/TeacherClassDetail.tsx`. An unknown value falls back to Calendar. The page did not use a `tab` parameter before; `GlobalCalendar` uses `?session=` only and the shell's `breadcrumbs.ts` `TAB_LABELS` has none of these five names. Changing tab uses `replace`, so Back leaves the class page.

### 1b. Materials tab (question for the lead)

The tab still exists and now says: "Materials are not kept on the class page. Homework for this class is set and graded in Assignments. Shared teaching files and links are in Resources." with links to `/teacher/assignments` and `/teacher/resources` (both in `navSections`). Question: should this tab be removed, or filled with the class's homework list (data `Assignments` already reads)? Neither is mine to decide.

### 1c. Tool names (old names discoverable)

| Chip before | Chip now (matches the card title) |
|---|---|
| Voice | **Voice level** (the traffic light: Silent / Whisper / Talk). "Voice points" is the assistant and keeps its name |
| Number | **Pick a number** |
| Noise | **Noise meter** |
| Teams | **Team maker** |

The tool ids used by the jump chips (`voice`, `number`, `noise`, `teams`, `voiceaward`) are unchanged, so `OPEN_VOICE_TOOL_EVENT` and `jumpTo("voiceaward")` / `jumpTo("timer")` still land.

## 2. Failed award on the card (how it works, nothing written differently)

`LiveAssessmentGrid` keeps two small maps next to the existing mutation: `pending` and `failures`. `onMutate` / `onSettled` / `onError` on the SAME `awardSkillMutation` fill them (they run for every call, including the bulk bar's own `mutate`). The card shows "Sending +10 Speaking" while a write is out, "Just awarded +10" for 2.5 s after it is saved, and on failure "Not saved: +10 Speaking. <full name>'s points are unchanged." with Retry and Dismiss. Retry calls `awardSkillMutation.mutate` with the exact arguments of the failed award (`studentIds`, `skill`, `points`, `subTag`), i.e. the same thing a second tap would do. The existing toast and error sound stay. Known small limit: two awards to one child in quick succession share one "Sending" line, which clears when the first answer arrives.

## 3. Defect fixes made

| Where | Before | After |
|---|---|---|
| `AssessmentStudentCard.tsx` (bulk box) | The Radix checkbox inside a card that also toggled on click: a click on the box could toggle twice (functional updates cancel) | The box is drawn, the whole card is the one button: one toggle per tap |
| `AssessmentStudentCard.tsx` (keyboard) | Card was a `div onClick`: unreachable by keyboard | A real `button` with focus ring |
| `TeacherClassDetail.tsx` | A failed class read rendered "No Access to This Class" | `ErrorState` with Retry; only a successful read that returns nothing says "No access" |
| `VoiceAwardCard.tsx` | `truncate` on the child's name and the heard text | They wrap |
| `LiveEngagementHUD.tsx` | Chips showed the last word of the name only | Full name |

## 4. Strings added (staff, English only)

Class page: "Give points", "Open attendance", "N children enrolled", "Number of children unavailable", "Class views", "Children in this class", "Everyone currently enrolled.", "The class could not be loaded", "Nothing was changed. Check your connection and try again.", "The roster could not be loaded", "No children enrolled", "Children appear here once they are enrolled in this class.", "Materials are not kept on the class page", "Homework for this class is set and graded in Assignments. Shared teaching files and links are in Resources.", "Open Assignments", "Open Resources", "No access to this class", "You are not assigned to teach this class. If you think this is a mistake, ask the office to check.".
Grid and card: "Loading the class", "The class could not be loaded", "Nothing was changed and no points were sent.", "No children in this class today", "Sending +N <skill>", "Just awarded +N", "Not saved: +N <skill>. <name>'s points are unchanged.", "Retry", "Dismiss", "Present", "Absent", "Excused", "Award points to <name>" (dialog label).
HUD: "Live engagement could not be loaded", "X of Y children engaged in the last 10 minutes", "Absent".
Monitor: "Class monitor", "Choose a monitor", "Choose a different monitor", "Make monitor", "Remove monitor", "is the monitor", "Name not available", "No monitor assigned yet.".
Points dialogs: "Add or deduct points", "Choose a child, a reason and a number of points. The board updates once the points are saved.", "Child", "points" (unit), "A whole number in points. A minus sign takes points away.", "Or type your own number", "Adds / Takes away N points to / from <name>.", "Add / Deduct N points to <name>", "Add points", "Saving...", "Not saved: <reason>. Nothing was added.", "Try again"; bulk: "Children getting these points (N)", "Each child listed below gets the same points. ...", "Add / Deduct N points to / from M children"; reading theory: "The scores could not be loaded", "N children will be updated (points)", "Save scores for N children", "Save scores".
Tools: "Close", "Everything on one page. Closing this panel does not stop the timer or the noise meter.", chips "Pick a number", "Voice level", "Noise meter", "Team maker", timer "Last minute", preset names "1 minute" ..., "Problem: " prefix.
Leaderboards: "Class leaderboards", "Points and awards for the classes you teach.", "A lesson is running for this class: N left.", "No lesson is running for this class right now.", "Live assessment", "Tap a child to give points. A child who is absent or excused is marked in words and cannot be selected.", "No classes yet", "Your classes could not be loaded".

## 5. Needs the lead

1. `src/lib/teacherAccess.ts` `fetchAccessibleClasses` ignores `error`, so `TeacherLeaderboards`' new `ErrorState` can never fire (same as TCH-DAILY item 1).
2. `TeacherDashboard.tsx` (TCH-DAILY): its "My classes" rows can now deep-link `?tab=calendar|roster|leaderboard` (TCH-DAILY item 3 is done on this side).
3. `SetMonitorControl` swallows its read error inside `queryFn` (`const { data } = ...`); showing a failed read needs that read to throw, which is a query change and not mine.
4. `TeacherLeaderboards` poll of today's sessions also swallows errors and uses the browser's local clock (`new Date().toTimeString()`, `setHours`) for "running now" and "N min left"; Bangkok time would be correct on a laptop on another time zone. I changed nothing about time (a display-only fix is not provable: the same value decides whether Live is allowed).
5. `LiveAssessmentGrid`'s enrolment filter (`end_date is null or > today`) ignores `start_date`; unchanged (a read filter).
6. Duplicate leaderboard mounts (recorded, not removed): `ClassLeaderboardShared` is mounted by the class page Leaderboard tab, `TeacherLeaderboards`, the dashboard's board tab (P1), `ClassDetail` and `StudentDetail` (admin), `TeacherSmartUpload`, and `LeaderboardTool` in the classroom tools.
7. Radix `Popover` inside the points panel: the tap-away test ignores `[data-radix-popper-content-wrapper]`, `role=dialog`, `alertdialog`, `menu`, `listbox`. If a new floating element is added inside the panel it must carry one of these.
8. Preview fixtures to see the states: a failing `point_transactions` / `awardPoints` call (failed award on a card), a child marked Absent and one Excused, a class with 12 long Vietnamese names, a failing `enrollments` read on the class page and in the grid, a lesson running in Live mode.

## 6. Needs backend / not done

- **"The moment" primary action on the class page.** The page loads no lesson data, so it cannot know whether a lesson is running or the register is open; adding that read is a new query. The page therefore keeps "Give points" as its one primary.
- **Tool bodies.** Timer, dice, number, coin, wheel, traffic light, chime, noise meter, team maker, leaderboard tool and music already carried the full name, a text state and 44 px targets from the earlier pass; they were not restyled. They still read the warm `--studio-*` variables (the tools' own tone colours, and `ink` colours that are close to the Ivory ones) and several still hold `useIvory()` ternaries whose old branch is unreachable by the same proof as in 7. I did not remove those: it is a large, visual-risk change to eleven files with no way to render them here. Recommended next pass, by eye.
- **`VoiceAwardOverlay.tsx`** (the app-wide award celebration, with its own indigo / teal palette) is a projected display scene like the boards; left as is.
- **Per-card "Sending" with two awards in flight** (see 2).
- No Vietnamese drafts: these are staff-only screens, English only, as TCH-DAILY.

## 7. Dead branch removal and how I proved it

Removed: the non-Ivory branch of `StudioKit.tsx`, `ClassScreen.tsx`, `ClassroomToolsLauncher.tsx`, `LiveAssessmentGrid.tsx`, `AssessmentStudentCard.tsx`, `RadialSkillMenu.tsx`, `SkillButton.tsx`, `PointFeedbackAnimation.tsx`.
Proof the branch cannot run: (a) `useIvory()` reads `IvoryContext`, whose only provider on the app tree is `IvoryScope` (`App.tsx:158`, wraps every route); `IvoryScope` computes `isIvoryRoute(...)`, which is `true` whenever `ROLLOUT_COMPLETE` (true, `lib/ivoryScope.ts:23`) and the route is not in `OUTSIDE_ROUTES` (`[]`, `:138`). (b) The only other provider in `src` is `IvoryContext.Provider value={false}` in `AIReportDialog.tsx:223`, the print copy of a report, which mounts none of these components. (c) Grep for importers: the tools are reached only through `ClassroomToolsLauncher` (mounted by `Layout.tsx:564` and `TeacherBooks.tsx:656`); `LiveAssessmentGrid` by `TeacherLeaderboards` and `preview/visual-ux/GridPage.tsx`; no `scripts/` or test mounts them with a false context (`scripts/a11y-teacher/teacher-stability.mjs` only looks at the sheet in a real page). (d) The `studio-*` CSS classes stay in `index.css` (not mine); nothing in the files above uses them any more except the tool bodies listed in 6.

## 8. Files deleted

None.

## 9. Writes untouched

I checked every file with `git diff -w --ignore-cr-at-eol b881ee85 -- <file>`: no hunk touches a line inside the ranges below (line numbers are in the files as committed).

| File | Writes and settings (post-edit lines) | Diff touches them? |
|---|---|---|
| `src/components/teacher/LiveAssessmentGrid.tsx` | `awardSkillMutation` `mutationFn` 148-172 (`getTodaySession`, `awardPoints`), `onSuccess` 173-211, `handleSkillTap` 249-256, bulk bar `mutate` 427. Added beside them, outside them: `onMutate` 214, `onError` signature `(error, vars)` 228 (its `console.error`, `toast.error`, `soundManager.play` lines are the old ones), `onSettled` 239, `retryAward` 285-289 (a `mutate` with the failed award's own arguments) | No change inside 148-211 and 249-256; additions only around them |
| `src/components/shared/ManualPointsDialog.tsx` | `addPointsMutation` 105-188 (`awardPoints` at 146, `onSuccess` 159, `onError` 183), `handleSubmit` 201-203 | No hunk inside 105-203 except the new lines added after `handleSubmit` (205-212, label and name only) |
| `src/components/shared/BulkPointsDialog.tsx` | `addPointsMutation` 90-177 (`awardPoints` 135, `onSuccess` 148, `onError` 172), `handleSubmit` 189-191 | No hunk inside 90-191 |
| `src/components/shared/ReadingTheoryScoreEntry.tsx` | `submitMutation` 152-222 (confirm dialog 173, `awardPoints` 188, `onSuccess` 203, `onError` 220) | No hunk inside 152-222 (hunks are the two reads' destructuring at 68 and 106 and JSX from 235) |
| `src/components/teacher/SetMonitorControl.tsx` | `assignMutation` 31-53 (`update` 37, `insert` 43), `removeMutation` 55-68 (`delete` 59) | No hunk inside 31-68 (import at 7, JSX from 72) |
| `src/components/shared/ManualPointsDialog.tsx` / `ReadingTheoryScoreEntry.tsx` | Reads: class list `useQuery` destructuring now also takes `isError` / `refetch`; the `queryFn`s and keys are unchanged | n/a (read side, same queries) |
| `src/pages/TeacherClassDetail.tsx` | `contactAdmin` rpc `request_class_access` 59-77; the access `queryFn` and the roster `queryFn` | Unchanged (hunks only add `isError` / `refetch` destructuring and the render from `if (classLoading)`) |
| `src/components/voiceAward/*`, `classroom-tools/VoiceAwardTool.tsx` | No write is in these files; `confirm`, `cancel`, `undo`, `setEnabled` are called as before | Class names, wrapping of two text lines, and the colour constants only |
| `src/pages/TeacherLeaderboards.tsx` | No write; queries and the live-mode effects unchanged | Only the `useQuery` destructuring and the render |

Also unchanged: `awardPoints`, `getTodaySession` and `pointsHelper` (not mine), the Voice points wake word / voiceprint / enrolment code, the 3-second cancel, the unsure confirmation, the 100-point cap, and the sounds (`soundManager.play(..., { classroom: true })` calls are all in place).

---

# Round 2 (TCH-PAGES-R2, branch `aurelia/tch-pages-r2`, base `5c2aba9a`)

Written, not run (no tsc, vite, tests or dev server on this machine). Corrects `reviews/R1-TEACHER-PAGES.md` for the class page and in-lesson tools, by the lead's rulings.

## R2.1 Rulings and findings

| Item | State | Where |
|---|---|---|
| M2 no blind Retry after a failed award | done | `AssessmentStudentCard.tsx` failure strip: "This award may or may not have been saved: +10 Speaking[ for N children]." then "Check {name}'s points before you give these points again."; button "Check the points" (no Retry). `LiveAssessmentGrid.tsx` `checkAward`: re-runs the grid's own read (`refetch` of `live-assessment-students`: attendance + today's points; no write) and writes on each card of that failed award "Checked: {name} has +N today. It showed +M before this award. Give points again only if it is not there." (M = the figure the grid showed when the award failed; read failed: "The points could not be read either. Try the check again in a moment."). "Check again" after a check; Dismiss as before. Bulk: the strip says "for N children", each card shows its own figure; no "Retry all". `retryAward` and its `awardSkillMutation.mutate(failed.args)` are gone. The sentence "points are unchanged" is gone. Same change of wording in `ManualPointsDialog`, `BulkPointsDialog` ("for some or all of these children") and `ReadingTheoryScoreEntry`: "These points / scores may or may not have been saved (reason). Check the class board before you add them again." (they said "Nothing was added") |
| M4 class page access check | done | `TeacherClassDetail.tsx`: the `teachers`, `classes`, `sessions`, `teaching_assistants`, `session_participants` access reads throw `AccessCheckFailed` on `error`; the page then shows `ErrorState` "We could not check your access to this class" + Retry, with no "No access" and no access-request button. "No access" (and "Ask the office for access", which calls the unchanged `request_class_access`) only when every read succeeded and found none. A failed `classes(id, name)` read after access was confirmed stays "The class could not be loaded" |
| M4 `fetchAccessibleClasses` | done | `src/lib/teacherAccess.ts`: each of the five reads throws on `error` (requests unchanged). Callers: R2.4 |
| M5 grid never awardable on a failed read | done | `LiveAssessmentGrid.tsx`: the attendance read and today's points read throw on `error`. While either has failed (or not answered: the skeleton), no card is drawn, so no child can be tapped; the grid shows "Points are paused: today's register could not be read" / "...so no child can be given points from here yet. Nothing was changed and no points were sent." + Retry. Never "everyone is present" |
| m6 engagement card repeats itself | done | `LiveEngagementHUD.tsx`: one sentence ("X of Y children engaged in the last 10 minutes"), the meter and one list (the chips). Removed: the "N active / N quiet" badges and the line naming every quiet child again. Each chip carries its state in words for a screen reader (`sr-only` hint). Below `sm` the chips fold behind "Show the children (N)" (44 px, `aria-expanded`), so the tabs and calendar rise into the first phone screen. `Card` replaced by `Surface as="section"` with an `h2`. The HUD's own reads now throw on `error` too (they open the points popover, so a failed attendance read must not show an Absent child as present); the one exception is `sessions ... maybeSingle()` returning PGRST116 (two lessons today), which keeps the old "no attendance read" path: see R2.4 |
| m7 phone tabs cut | done | `TeacherClassDetail.tsx`: the tab strip fades at the right edge below `sm` (`listClassName` mask) and "Leaderboard" reads "Board" below `sm` |
| m13 "Bulk Mode" | done | "Bulk mode", "Select all" |
| Week calendar starting at 01:00 (m6, second half) | not done | `GlobalCalendar` is not my file: R2.4 |
| Craft | done | one filled primary on the class page ("Give points"): "Make monitor" is now outline; "View My Classes" -> "Back to my classes", "Contact Admin" -> "Ask the office for access", Layout title "No access"; the class monitor's read failure is shown ("The class monitor could not be loaded. Nothing was changed." + Try again) and its picker waits for the read, because which write it uses (update or insert) depends on that answer |

## R2.2 Reads changed (before -> after; what a failure shows)

All are the same requests (table, columns, filters, order); only `error` is now read.
1. `LiveAssessmentGrid` attendance (`attendance` by `session_id`, `student_id in`) and today's points (`point_transactions` by class, date, `student_id in`): before `const { data } = ...`, a failure = no marks and "0 today", Absent lock off. After: throw -> the grid's `ErrorState` above.
2. `TeacherClassDetail` access check (five reads): before, a failure = `hasAccess` false = "No access to this class" + "Contact Admin". After: "We could not check your access to this class" + Retry.
3. `LiveEngagementHUD` (`enrollments`, `point_transactions`, `sessions`, `attendance`): before, failures ignored. After: throw -> the existing "Live engagement could not be loaded" + Retry (except PGRST116 on `sessions`, as before).
4. `SetMonitorControl` (`class_monitors` by class): before, a failure = "No monitor assigned yet." and the picker would try an insert. After: the error line + Try again, picker hidden until the read answers.
5. `fetchAccessibleClasses` (lib): see R2.4 for each caller.

## R2.3 Writes

From `git diff 5c2aba9a -- src`: the only write-call line in these files that changed is the removal of `awardSkillMutation.mutate(failed.args)` (the old Retry). `awardSkillMutation` (`getTodaySession` + `awardPoints`), its `onSuccess`, `handleSkillTap`, the bulk bar `mutate`, `ManualPointsDialog` / `BulkPointsDialog` / `ReadingTheoryScoreEntry` mutations, `SetMonitorControl`'s update / insert / delete and `request_class_access` are untouched. `awardPoints` itself is untouched. The new `onError` code builds the card from a ref of the grid's own data; `onMutate` / `onSettled` as before. Voice points: no file under `voiceAward/**` or `VoiceAwardTool.tsx` touched.

## R2.4 Needs the lead

1. Callers of `fetchAccessibleClasses` outside my files, and what each now shows when it rejects (`src/lib/teacherAccess.ts`):
   - `src/hooks/useTeacherClasses.ts` (wrapper, not mine): passes the rejection on as `isError`. Its header still says the helper "does not report a failed read": stale, please update. Its consumers: `src/pages/TeacherDashboard.tsx` (TCH-DAILY) already has `classesQuery.isError` branches (lines ~407, ~504, ~646: "Homework to grade: your classes did not load...", an `ErrorState` with Retry), which can now fire; `TeacherLanguageSupport.tsx` (mine) still reads `data = []` only, so on a failure the set list shows "On for N classes" without the class names (no write depends on it); `SetEditor.tsx` (mine) now says "Your classes could not be loaded, so they cannot be switched here." + Try again instead of "You have no classes yet."
   - `src/components/classroom-tools/LeaderboardTool.tsx` (not mine): `data: classes = []`, no `isError`, so a rejection shows "No classes yet — boards appear once you teach one." That is now a wrong sentence on a failure: add `isError` + Try again.
   - `src/components/classroom-tools/TeamMaker.tsx` (not mine): same, "No classes yet — teams appear once you teach one."
   - `src/pages/TeacherLeaderboards.tsx`: its existing `classesFailed` `ErrorState` ("Your classes could not be loaded") can now fire.
   - `src/pages/TeacherSmartUpload.tsx` (mine): the existing step 1 `ErrorState` + Retry can now fire for teachers.
   - `supabase/functions/chat/index.ts` mentions it in a comment only (no call).
   All callers use React Query, whose default retries a rejected query 3 times before `isError`, so a brief failure costs a few seconds of skeleton.
2. `GlobalCalendar` (week view opens at 01:00, so the lesson is below the fold on a projector): start the visible range at the first lesson hour. Not my file.
3. `LiveEngagementHUD` reads today's lesson with `maybeSingle()`; with two lessons for the class on one day it gets PGRST116 and reads no attendance (as before), so Absent chips read as present there. A fix needs a different read (by the running lesson), which is not mine to make.
4. `LiveAssessmentGrid`: two awards to one child in quick succession share one "Sending" line (round 1 note 2, unchanged).
5. Preview fixtures for the new states: (a) `awardPoints` rejecting for one child, then the points read returning that child with `todayPoints` +10 higher: the card reads "This award may or may not have been saved ...", then after "Check the points" "Checked: ... has +N today. It showed +M before this award."; (b) the same in Bulk mode with three children selected: "for 3 children" on each card; (c) the `attendance` read returning `{ error }`: the grid shows "Points are paused ..." and no cards; (d) the `teachers` read on `/teacher/classes/:id` returning `{ error }`: "We could not check your access to this class", no access-request button; (e) the same reads succeeding with no roster and no cover lesson: "No access to this class" + "Ask the office for access"; (f) a class of 12 children at 375 px: the HUD shows "Show the children (12)" and the tab strip fades at the right; (g) `class_monitors` read returning `{ error }`.
