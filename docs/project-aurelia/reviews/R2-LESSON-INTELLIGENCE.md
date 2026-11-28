# R2-LESSON-INTELLIGENCE: independent review, round 2

Round code `dc216c93` (merge of `aurelia/li-r2`), packages against base `a553c4d7`, HEAD as found (`d6a3f30e`). Reviewer built nothing here. Read-only: code, git diffs, the migrations named below and the screenshots in `scratchpad/aurelia/review/r5/`. No test, type-check, dev server or database was run. Motion judged from code, not seen (reduced motion forced in every capture). No dark-mode screenshot was supplied.

## 1. Verdicts

- Lesson workspace (`/teacher/lesson-report/:sessionId`, five regions): **75/100 - NEEDS REFINEMENT** (flagship bar 95)
- Lesson reports list (`/teacher/class-reports`): **70/100 - NEEDS REFINEMENT** (bar 90)
- Voice recognition administration (`/admin?tab=voices`): **78/100 - NEEDS REFINEMENT** (bar 90)

The round fixed every R1 Blocker and most Majors honestly and carefully: the TA no longer hears "nothing was recorded", the ranking is gone, failed voice-group and report reads now fail with Retry, the phone has a Pause in reach. What keeps all three below the bar is the same rule as last time, now in narrower places: the page still states, in four paths, something it does not know (findings 1-4), and several categories are competent rather than excellent.

## 2. Scoring

### Lesson workspace

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Calm, editorial regions with serif headings and hairlines (`li-recording-1280.png`, `li-processing-1280.png`); held back by Who spoke, where VoiceGroups keeps a sans heading and bordered per-group boxes inside the region (`li-who-1280.png` y 750-2000) and the processing EmptyState for another teacher is still a centred icon block (`li-other-1280.png` y 580-680). |
| Information hierarchy and usability | 15 | 4 | 12 | Report first; Who spoke now opens on the groups to name, speaking time closed with a summary; Processing says "Next: approve the report for families." (`li-processing-1280.png` y 567). |
| Animation and interaction (from code) | 15 | 4 | 12 | One opacity cross-fade at `duration-hec-tab`, off at level "off" (OS reduced motion locks to off, `fx/motion.ts:164-171`), Disclosure for speaking time, chevron rotate at `tab`; nothing decorative. Not seen. |
| Functional completeness | 15 | 3 | 9 | Four truth paths remain: "The transcript remains" beside "deleted before a transcript was made", "Waiting to be transcribed" to a login that cannot see the report, the 30-day assumption, failed draft/approval reads shown as "no draft" / "not approved" (findings 1-4). |
| Navigation and discoverability | 10 | 4 | 8 | `?view=` deep links, breadcrumb sub-label, back link, pilot link; an admin's breadcrumb still reads "Teacher > Lesson report" (`li-admin-1280.png` top). |
| Responsive behaviour | 8 | 4 | 6.4 | Compact player below lg, tabs wrap instead of cutting "Who s" (`li-recording-375.png` y 445-520); the wrapped second tab row carries no underline continuity and looks like a second menu. |
| Accessibility | 7 | 4 | 5.6 | `aria-current="step"`, labelled player group, scrubber keeps its own arrows, `aria-expanded`/`aria-controls` on Show/Hide, `role="alert"` via ErrorState; tiny `text-hec-caption` in soft ink on sunken not verifiable for contrast. |
| Performance | 5 | 3 | 3 | The report body is still read twice (`useLessonWorkspace.ts:143` `select("*")` and `useReport`), the header chip mounts the whole workspace query on the Report view, and three extra sequential reads were added before the main batch (`useLessonWorkspace.ts:118-125`). |
| Design consistency | 5 | 3 | 3 | "Several voices" fill `bg-hec-ink-soft` (33 % L) and "Others" `bg-hec-ink-faint` (40 % L) read as the same slate one chart apart (`index.css:1680-1681`, `li-recording-1280.png` y 968 vs 1113); VoiceGroups' button-styled seat chips beside Aurelia buttons. |
| **Total** | | | **75.0** | |

### Lesson reports list

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Clean SurfaceLink rows, but "Your other lessons" is still a column of identical cards each saying only "No report yet" (`li-list-1280.png` y 660-1300). |
| Information hierarchy and usability | 15 | 4 | 12 | "Ready for you to review (1)" leads, brass not warning (`TeacherClassReports.tsx:73-81,107-134`); a held lesson with no report at all, which also needs the teacher, sits unlifted among them. |
| Animation and interaction | 15 | 3 | 9 | None; static list, no hover/press character beyond SurfaceLink's. Judged from code. |
| Functional completeness | 15 | 3 | 9 | Skeleton, ErrorState, EmptyState present, but the failed reads of `teachers`, `teaching_assistants`, `session_participants`, drafts and reports are ignored (`TeacherClassReports.tsx:36-60`), so a failure reads as "No lessons of yours" or "No report yet" (finding 4). |
| Navigation and discoverability | 10 | 4 | 8 | Title, crumb, menu and back link all "Lesson reports" now. |
| Responsive behaviour | 8 | 4 | 6.4 | Badges wrap, names wrap, download stacks (`li-list-375.png`). |
| Accessibility | 7 | 4 | 5.6 | Named lists, sr-only "Recording:", status words beside tone, h2 groups. |
| Performance | 5 | 4 | 4 | Up to six sequential reads in `useRecordingRows`, acceptable at 21 days. |
| Design consistency | 5 | 4 | 4 | Same StatusBadge, Section, PageHeader as the workspace; the duplicate "The transcript was saved." is gone. |
| **Total** | | | **70.0** | |

### Voice administration

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Instrument-panel composition, stat rows with definitions, tables (`voices-1280.png`). |
| Information hierarchy and usability | 15 | 4 | 12 | Region 1 now points to the Models verdict (`ReliabilitySection.tsx`; `voices-1280.png` y 560-600); "Not reported" is said twice (badge and EmptyState title) and a migration id is printed to the admin. |
| Animation and interaction | 15 | 4 | 12 | `DataReveal` once per chart id, Refresh relabels. From code. |
| Functional completeness | 15 | 4 | 12 | No-sweep sentence, named-denominator gate, 60 s band gate, filled weeks all present (`voiceAdmin.ts`, `ModelsSection.tsx`). |
| Navigation and discoverability | 10 | 4 | 8 | One tab, regions titled as questions. |
| Responsive behaviour | 8 | 3 | 4.8 | At 375 the Region 1 title and description are squeezed into half the width by the badge action (`voices-375.png` y 350-530); the week chart's bars are slivers. |
| Accessibility | 7 | 4 | 5.6 | Tables/RowLists twin every chart, legends in words. |
| Performance | 5 | 4 | 4 | One rpc, `retry:false`. |
| Design consistency | 5 | 4 | 4 | Aurelia primitives throughout. |
| **Total** | | | **78.4** | |

## 3. R1 findings, state now

| # | R1 finding | State | Evidence |
|---|---|---|---|
| 1 | TA told nothing was recorded | **Fixed** | `lessonWorkspace.ts:174-191` ("none" only when `canListen === "yes"`); `canPaste` only for "none" (`:272`); MonitorAbsent `LessonWorkspace.tsx:116-125`; Processing audio line suppressed unless ok/none (`:400`). |
| 2 | "Deleted before a transcript was made" when one was made | **Partly** | Gated on `reportReadable === "yes"` (`lessonWorkspace.ts:223-225`), but the client assumes `report_days` = 30 (finding 3), a report the teacher deleted still reads "before a transcript was made", and Processing adds "The transcript remains" beneath it (finding 1). |
| 3 | Admin sees "Nothing recorded for this lesson." | **Fixed** | `quietWhenEmpty` (`LessonRecord.tsx`), description names what is absent (`li-admin-1280.png` y 610-690). |
| 4 | Failed voice-group read shown as none | **Fixed** | `voiceGroupsReadFailed` (`useLessonMonitor.ts`), ErrorState + Retry (`LessonWorkspace.tsx:367-371`). |
| 5 | Speaking seconds ranked | **Fixed** | `readSpeaking` by id (`lessonWorkspace.ts:663`), rows by name (`:847`), one lesson-length scale, neutral `h-1` (`ChildSpeaking.tsx:91-104`). |
| 6 | Naming task below the fold | **Fixed** | Groups first, speaking time collapsed (`LessonWorkspace.tsx:351-385`); first group at y 865 (`li-who-1280.png`), below the player. |
| 7 | Bar-shaped indeterminate marker | **Fixed** | Hourglass + words (`ProcessingLifecycle.tsx:79-85`). |
| 8 | No Pause on the phone while following | **Fixed** | `CompactPlayer` (`RecordingPanel.tsx:48-80`), shown per `LessonWorkspace.tsx:223-224`. Not seen in a screenshot. |
| 9 | Sweep empty message false | **Fixed** | `ModelsSection.tsx` `enoughButNoSweep`. |
| 10 | "You can delete it" | **Fixed** | "This is the computer's draft; it cannot be edited here." (`li-recording-1280.png` y 1257). |
| 11 | "Tapped by you" | **Fixed** | "Tapped in class". |
| 12 | "Now: Approved... Not approved." | **Fixed** | `nextWord`, chip not duplicated (`li-processing-1280.png` y 567). |
| 13 | Machine codes and raw floats | **Partly** | Reasons in words, rounded figures; still "lined up by gcc-phat / envelope / claps" (`li-processing-1280.png` y 1353-1492). |
| 14 | Failed report read looks like "not your report" | **Fixed** | `read_failed` access + ErrorState on all four regions. |
| 15 | Colour reuse across strips | **Partly** | `several` and Others now differ in token but not visibly (ink-soft 33 % vs ink-faint 40 % L). |
| 16 | List name and "needs me" | **Fixed** | Title "Lesson reports", "Ready for you to review (n)" brass. |
| 17 | Small denominators | **Fixed** | `gatedRate(wrong, named)` after 30 answers, `BUCKET_MIN_NAMED_S`. |
| 18 | Weekly chart omits empty weeks | **Fixed, with an edge** | `fillWeeks` (`voiceAdmin.ts:299-311`). The 14 uneven bars in `voices-1280.png` (15/16 Nov, 22/23 Nov) are the fixture's fault (`preview/visual-ux/screens/admin.ts:85` keys weeks on Sundays; the real rpc uses `date_trunc('week')`, Mondays, `20261126090000_voice_admin_overview.sql:116`). Remaining edge in finding 13. |
| 19 | Absent not red | **Fixed** | `LessonRecord.tsx` danger tint with the word (`li-admin-1280.png` y 1145). |

## 4. Verified in code

**(a) `canListenFor` vs `recorder_can_listen`** (`lessonWorkspace.ts:323-331`; `20261112100000_class_recorder.sql:179-204, 210-224, 278-290`).
- Admin: client `role === "admin"` -> yes; DB `has_role(admin)` -> yes. Agree. A user holding admin whose app `role` is "teacher" gets the teacher rule: the client may say "no" where the DB says yes, which errs to "not visible".
- Standing teacher (default teacher or a weekly slot's `teacherId`, active): client lowercases both sides; DB `t.id::text = lower(slot->>'teacherId')`. Agree.
- Session teacher (active): client `sessionTeacherId` in the caller's active rows -> yes; DB `recorder__teaches_session`. Agree.
- Cover teacher of another session of the class: client no; DB no. Agree.
- Teaching assistant: no `teachers` row -> "no" -> "No recording is visible to this login" (`:187`). Agree.
- Inactive teacher: client keeps `is_active !== false` (`useLessonWorkspace.ts:128`), DB `is_active IS NOT FALSE`. Agree, including NULL.
- Failed `teachers` or `classes` read, or a class row RLS hides (maybeSingle -> null -> `classTeacherIdsOf(null)` = null): "unknown" -> "This page cannot tell whether this lesson was recorded". Every disagreement errs to "not visible" / "cannot tell", never to "nothing was recorded". The rule is used only when the recordings read is empty; when a row is read, the row wins.

**(b) `reportReadableFor` vs `lesson_monitor_can_read_report`** (`lessonWorkspace.ts:345-365`; `20261117090000_lesson_monitor_pilot.sql:240-247, 321-328`).
- The DB rule is `teacher_user_id = auth.uid()` AND may listen AND `session_date >= today - report_days`. The client: may listen, inside the window (`days > reportDays` -> no, matching `>=`), and the caller is the session's teacher, else the class default when the session names none.
- Admin who does not teach it: no. Agree. TA: no. Agree. Standing teacher on a cover's lesson: no. Agree. Session teacher archived and caller the class default: DB yes (`lesson_monitor__lesson_teacher` falls back), client no: errs to saying less.
- Disagreement that errs the WRONG way: the window. The hook never passes `reportDays` (`useLessonWorkspace.ts:126-134`, `recordingRows.ts` facts), so the client assumes 30. `lesson_monitor_settings.report_days` is 1-30 (`:75`), readable by every teacher (`:895-896`), and `lesson_monitor__purge_expired` DELETES reports past it (`:305-307`). With report_days below 30, a lesson between that and 30 days old reads `reportReadable: "yes"`, the empty read becomes "The audio was deleted before a transcript was made." False (finding 3).
- Also wrong-way: a report the teacher deleted in the pilot still yields "before a transcript was made" (the builder says so, R2.4 14b), and the report's stored `teacher_user_id` can differ from today's session teacher if the session was reassigned after the report was made.

**(c) The three new reads** - `teachers.select("id, is_active").eq("user_id", <caller>)`, `classes.select("default_teacher_id, schedule_template").eq("id", <class>)`, `sessions.teacher_id` (`useLessonWorkspace.ts:103-125`; `recordingRows.ts` same `teachers`, `sessions.select("id, teacher_id, date")`): all through the browser client as the caller, under RLS, each `soft`. No service key. Nothing they return is rendered (ids feed only `canListenFor`/`reportReadableFor`). The same columns are already read by teacher screens (sessions with `classes(schedule_template)`). They add nothing a caller could not already read.

**(d) The two sentences cannot reach a login that could not have seen the thing** - walked:
- "No recording was made for this lesson." / "No recording for this lesson" / "Audio: no recording for this lesson.": only `recordingSeen === "none"`, which needs `canListen === "yes"` and a successful empty read (`lessonWorkspace.ts:174-185`; `LessonWorkspace.tsx:117-120, 400`). Holds.
- "The audio was deleted before a transcript was made.": only `r.key === "gone"` and `reportReadable === "yes"`, which needs a successful report read (`useLessonWorkspace.ts:192`). It needs a recording row, so the login can listen. Holds for "could not have seen", but NOT for "is true": the window assumption (finding 3) and Processing's "Audio: deleted. The transcript remains." on the same screen (finding 1).
- List: `recordingRowState` returns null without a readable recording, so neither sentence appears for an unrecorded lesson; "gone" uses the same `reportReadable`.

**(e) Failed reads** - report read: `monitorAccess: "read_failed"` from `reports.ok` (`useLessonWorkspace.ts:233`) -> ErrorState "The lesson monitor's report could not be read" with Retry in Recording (`MonitorAbsent :111`), Noticed (`:338`), Who spoke (`:350`) and Processing (`:396`). Voice groups: ErrorState with `groupsQ.refetch()` (`:367-371`) and with `opened.refetch()` when the body read fails (`:365-366`). Both hold. Not covered: the draft and approval reads (finding 4).

**(f) Speaking time** - ordered by name (`lessonWorkspace.ts:847`), one fixed scale = lesson length, neutral thin line, no bar when length unknown (`ChildSpeaking.tsx:96-101`), no ranking, collapsed by default. Staff only: `ChildSpeakingForRole` renders nothing unless admin/teacher (`ChildSpeaking.tsx:39-48`, `isStaffRole` `lessonWorkspace.ts:820-822`), the data needs the own teacher's report row, and the only routes mounting it are `/teacher/lesson-report/:sessionId` and its redirect, both `ProtectedRoute allowedRole={["teacher","admin"]}` (`App.tsx:217-218`). Grep finds no family or student import. Holds.

**(g) No child id as text, log or URL** - ids appear only as React keys (`ChildSpeaking.tsx:94`, `TeacherLessonReportReview.tsx:285,334`); no `console.` in the package files; the only built URL is `/teacher/recorder?tab=transcripts&lesson=<session>&class=<class>` (`LessonWorkspace.tsx:245`). Unknown ids render "a child". Holds.

**(h) Privacy wording** - every sentence R1 listed is byte-identical: `lessonWorkspace.ts` ("The audio reached the server.", "The import finishes on the computer that started it.", "The audio was deleted before a transcript was made.", both approval lines), `ProcessingLifecycle.tsx` `AUDIO_WORD` (three), `useLessonAudio.ts` `AUDIO_WORDS` (four; file unchanged since base), `lessonMonitorVoices.ts` and `lessonMonitor.ts` unchanged since base, Admin > Voices `EnrolmentSection.tsx`, `VoiceObservatory.tsx`, `PrivacySection.tsx`, `voiceAdmin.ts` nextSteps unchanged in the round. `WORDING.readOnly` is no longer shown on the workspace (replaced by a non-privacy sentence). NEW sentences for the owner to rule on: `REPORTS_OPEN_FOR` "A report opens only for the lesson's own teacher, for up to 30 days after the lesson." (`lessonWorkspace.ts:149`, a time claim about reports, true per `report_days <= 30`), and "The audio has been deleted, and no lesson monitor report is visible to this login." (`:225`). Unchanged but now on the canonical page: VoiceGroups' "Your answers also teach the laptop each child's voice" (`li-who-1280.png` y 789), which AGENTS.md ("runs on an Oracle Always Free ARM VM") suggests is stale. Separately, the CONDITION under which "Audio: deleted. The transcript remains." shows is wrong (finding 1); the words are the owner's, the condition is the page's.

**(i) Voice rules** - `git diff a553c4d7 HEAD --stat -- scripts/lesson-monitor src/lib/lessonMonitorVoices.ts` is empty. `VOICE_RULES` unchanged; `BUCKET_MIN_NAMED_S` is display gating. Holds.

**(j) Phone player bar** (`RecordingPanel.tsx:48-80`, `LessonWorkspace.tsx:208-224, 290, 409`): appears only below lg, only on Recording/Noticed/Who spoke, only when the caller sees the monitor, the audio can seek, a position exists (`position` is null until something is loaded, `useLessonAudio.ts:84,283`), the status is playing/loading/paused, AND the full player has left the viewport (IntersectionObserver). It covers the bottom strip left of the assistant button; a 96 px spacer prevents it hiding the last line. Pause is reachable whenever audio plays: either the full player is visible or the bar is. With nothing loaded it renders nothing (double guard). It pauses on leaving to Report/Processing. Not seen rendered (no screenshot of it).

## 5. New findings (most severe first)

No Blocker.

1. **[Major] Processing says "The transcript remains" when it does not know, and once directly beneath "deleted before a transcript was made".** Evidence: `LessonWorkspace.tsx:400` passes `d.audio` whenever `recordingSeen === "ok"`; `ProcessingLifecycle.tsx:36` renders `deleted: "Audio: deleted. The transcript remains."`. For `gone` + `reportReadable "yes"` the transcribe step says "The audio was deleted before a transcript was made." (`lessonWorkspace.ts:224`) and the line below says the transcript remains; for `gone` + not readable it asserts a transcript this login cannot see. Why: a contradiction on the one screen a teacher uses to decide whether to paste a transcript. Fix (wording untouched, condition only): pass `audio="deleted"` only when `d.monitorAccess === "visible"` (a transcript is on screen); otherwise pass `undefined` (the transcribe step already says what is known). Files: `LessonWorkspace.tsx`; case in `scripts/pgtest/lesson-workspace.test.mjs`.

2. **[Major] "Waiting to be transcribed" and the header chip "Transcribed: in progress" are asserted to a login that cannot see the report.** Evidence: `li-other-1280.png` y 370 and 580-680. The screenshot's viewer is the fixture's fault (`preview/visual-ux/screens/teacher.ts:149-165` hands an unrelated teacher the recording row, which RLS would refuse), but the same path is real for a class's standing teacher when a cover taught: they read the recording, not the cover's report, so `hasReport` is false and the state is `queued` (`useLessonWorkspace.ts:183-189`). The caveat that says so exists (`lessonWorkspace.ts:265-269`) but only as a caption at the foot of Processing; MonitorAbsent (`LessonWorkspace.tsx:131-140`), the header chip (`:89-95`) and the list row (`recordingRows.ts`, no caveat) state "Waiting" flatly. Fix: in `lessonLifecycle`, when `r.key === "queued"`, `!runsVisible` and `reportReadable !== "yes"`, emit the transcribe step as `hidden` ("Not visible to you") with the caveat as its `detail`; the chip and list then follow automatically. Files: `src/lib/lessonWorkspace.ts`, test cases.

3. **[Major] The report window is assumed to be 30 days though the real value is readable.** Evidence: `AccessFacts.reportDays` exists (`lessonWorkspace.ts:301`) but neither caller fills it (`useLessonWorkspace.ts:126-134`, `recordingRows.ts` facts); `lesson_monitor_settings` is readable by teachers (`20261117090000_lesson_monitor_pilot.sql:895-896`) and reports older than `report_days` are deleted (`:305-307`). Why: with the owner's setting below 30, a lesson in that gap reads "The audio was deleted before a transcript was made." - false; the builder named it (LI-INTEGRATION R2.4 14a) and left it. Fix: one soft read `lesson_monitor_settings.select("report_days").eq("id", 1).maybeSingle()` in both hooks; pass `reportDays`; when that read fails, make `reportReadableFor` return "unknown" (add `reportDays: null` meaning unknown). Files: `useLessonWorkspace.ts`, `recordingRows.ts`, `lessonWorkspace.ts`, cases.

4. **[Major] Failed draft, approval and lesson reads still look like "none".** Evidence: workspace `soft()` reads of `lesson_report_drafts` and `lesson_reports` drop `ok` (`useLessonWorkspace.ts:144-145, 190, 202-203`), so a failure reads "No draft yet." and "Not approved. Families see nothing of this lesson's report yet."; list `myLessons` destructures only `data` from `teachers`, `teaching_assistants`, `session_participants`, drafts and reports (`TeacherClassReports.tsx:36-60`), so a failure reads "No lessons of yours in the last 21 days" or every row "No report yet", including approved ones. Contract rule 3. Fix: workspace - carry `draft.ok` / `approved.ok`; when false, emit those steps as `hidden` with "This page could not read the draft / the approval." List - `throw` on any of those errors (the query already has ErrorState + Retry); no filter or column changes. Files: `useLessonWorkspace.ts`, `lessonWorkspace.ts`, `TeacherClassReports.tsx`.

5. **[Minor] An admin who is the lesson's teacher is told "The office cannot, by design."** Evidence: `useLessonWorkspace.ts:233` maps any empty read for `isAdmin` to `not_own_teacher` before consulting `reportReadable`. Fix: `isAdmin && reportReadable !== "yes" ? "not_own_teacher" : "none_readable"`. File: `useLessonWorkspace.ts`.

6. **[Minor] "Several voices" and "Others" are still the same slate.** Evidence: `index.css:1680-1681` (33 % vs 40 % L), `li-recording-1280.png` y 968 and y 1113. Fix: Others as an outline or hatched `bg-hec-chart-track` with a `border-hec-line-strong`, so it reads as "not known", not as a voice kind. Files: `SpeakerStrip.tsx`.

7. **[Minor] Who spoke is visually a different page.** Evidence: `li-who-1280.png` y 753 "Voices in this lesson" in sans semibold while every other region heading is serif; per-group bordered boxes; seat names styled like buttons (y 963-1005). Fix: the VoiceGroups owner gives it an `as`/`headingClassName` prop and a flat variant (hairline rows), and seat names become plain text or neutral chips. File: `src/components/lessonMonitor/VoiceGroups.tsx` (its owner).

8. **[Minor] Centred EmptyState for a recording's state.** Evidence: `li-other-1280.png` y 575-685, `LessonWorkspace.tsx:136-137`. R1 asked for left-aligned lines; the deleted state was fixed, this one was not. Fix: the same `Note` line as `RecordingPanel.tsx:32-39`.

9. **[Minor] "What was recorded" can be a heading with nothing under it.** Evidence: `quietWhenEmpty` is passed always (`LessonWorkspace.tsx:438`), so the own teacher with no taps, no children and no transcript gets the title and description only. Fix: when all three parts are empty, one line "Nothing from these sources for this lesson yet." (LessonRecord owner, behind the same prop).

10. **[Minor] Engine words to teachers.** Evidence: "lined up by gcc-phat / envelope / claps" (`li-processing-1280.png` y 1353-1492). Fix: "matched by sound pattern / by loudness / by claps" in `fitFigures`. File: `lessonWorkspace.ts`.

11. **[Minor] Tabs wrap into a second unanchored row at 375.** Evidence: `li-recording-375.png` y 445-520. Fix: keep one row with `overflow-x-auto` and a right-edge fade plus `scrollIntoView` of the active tab, or shorten labels ("Who spoke" -> "Voices"). File: `LessonWorkspace.tsx:283`.

12. **[Minor] Admin breadcrumb says "Teacher".** Evidence: `li-admin-1280.png` top. Fix: crumb root from role. File: the page's breadcrumb config.

13. **[Minor] Voice admin details.** (a) `mondayOf(now)` uses the UTC day (`voiceAdmin.ts:289-292`): for 7 hours after Monday 00:00 in Hanoi the current week is missing and the DB's week appears as an extra bar; use Hanoi time (`now + 7h`). (b) Region 1 at 375: badge action squeezes title and description to half width (`voices-375.png` y 350-530); put the badge under the title below `sm`. (c) "Not reported" twice, and "migration 20261128190000" printed to the admin (`voices-1280.png` y 360-520); keep the migration id out of the UI. Files: `voiceAdmin.ts`, `ReliabilitySection.tsx`.

14. **[Minor] List hierarchy.** A held lesson with no report needs the teacher as much as a ready draft but sits among "Your other lessons", each card "No report yet" (`li-list-1280.png`); for an admin the description says "Your lessons" over every lesson. Fix: a second needs-me reason "Held, no report yet" for past lessons with state `none` (today's unstarted lessons excluded); admin description "Lessons of the last 21 days". File: `TeacherClassReports.tsx`.

## 6. What is good and must not be lost

- The access model is now explicit and tested: `canListenFor` / `reportReadableFor` with a Tri that errs to "not visible" / "cannot tell", and wording that names who can see what instead of "nothing".
- Failed reads fail: report read and voice groups each have their own ErrorState with Retry; the `voiceGroupsReadFailed` WeakSet keeps every other caller's contract unchanged.
- Speaking time: by name, one lesson-length scale, closed by default, "not a measure of ability or effort", unattributed seconds never under a name.
- The compact phone player: shown only when a moment is loaded and the full player is off screen, 44 px, clear of the assistant button and safe area.
- Processing's "Next: ..." line and the hourglass with "No progress figure is recorded".
- LessonRecord's `quietWhenEmpty` default-off, so no other caller changed; Absent red with its word.
- Voice admin's gates on the real denominators and "Not reported" instead of zero.

## 7. What I could not judge

- Dark mode: no dark capture.
- Motion: code only; the CrossFade two-frame opacity step under level "full"/"calm" not seen.
- The compact player rendered (no screenshot), and its overlap with a family/student bottom bar (only relevant if staff ever see one).
- Contrast of `text-hec-caption` soft ink on `bg-hec-sunken` (MonitorNotice) at real size.
- Whether `useAuth().role` can be "teacher" for an account that also holds admin (affects only the cautious side of (a)).
- The li-other screenshot's "Waiting to be transcribed" for an unrelated teacher is a fixture artefact; I judged the real path (standing teacher, cover's report) from code.

## 8. What it would take to reach the bar

- **Functional completeness (workspace 3 -> 5, list 3 -> 5):** findings 1-4: audio line only when a transcript is on screen; queued -> hidden with the caveat for a login without the report; read `report_days`; failed draft/approval/list reads are errors or "cannot tell". Add a test case for each.
- **Visual craftsmanship (workspace 4 -> 5, list 3 -> 4+):** findings 7, 8, 9; for the list, group "Held, no report yet" and collapse the run of "No report yet" cards into compact rows.
- **Design consistency (workspace 3 -> 4+):** finding 6 and VoiceGroups' headings/buttons in the Aurelia ladder.
- **Performance (workspace 3 -> 4):** read the report body once (let the workspace hook select the light columns and take the body from `useReport`, or share the cache key), and run the teachers/classes reads in parallel with the main batch.
- **Responsive (workspace, voices 3/4 -> 5):** findings 11 and 13b; a screenshot of the compact bar at 375.
- **Animation (all 4 -> 5):** a purposeful, token-timed feedback on naming a voice group (the row settling into "named") and on the list's state change; nothing decorative.
- **Hierarchy (list 4 -> 5, voices 4 -> 5):** finding 14; one "Not reported" in Region 1.
