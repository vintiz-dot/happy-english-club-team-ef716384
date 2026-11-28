Where I am / next step: written, not run (no tsc, vite or tests on this machine). Next: the lead type-checks, runs `node scripts/pgtest/lesson-workspace.test.mjs` (new section "recordingRowState"), previews `/teacher/lesson-report/:id?view=recording` as the lesson's own teacher, as an admin and as a TA, and `/teacher/class-reports` as a monitor teacher.

Package LI-INTEGRATION (Project Aurelia), inventory `docs/project-aurelia/inventory/A6-lesson-intelligence.md` package P3, limited as the prompt says (the pilot reader is NOT redirected or edited; no shell, App, nav or breadcrumb edit). Branch `aurelia/li-integration` from `6aacc205`.

## 1. Files

| File | What |
|---|---|
| `src/components/lessonWorkspace/LessonWorkspace.tsx` (new) | The composition: five regions in `UnderlineTabs`, `?view=`, persistent player, cross-fade, `LessonLifecycleChip`, `MonitorAbsent`, `WhatWasRecorded` |
| `src/components/lessonWorkspace/recordingRows.ts` (new) | `useRecordingRows`: the recorder's state per row of the list, reads only, own lessons only; count of monitor reports with no lesson |
| `src/components/lessonWorkspace/MonitorStrip.tsx` (new) | The "Lesson monitor" strip on the list: names what lives only in the pilot reader, links there |
| `src/pages/TeacherLessonReportReview.tsx` | Page + PageHeader; the editor JSX moved unchanged into `editor` and passed as the Report region; LessonRecord moved into the Recording region |
| `src/pages/TeacherClassReports.tsx` | Page, PageHeader, SurfaceLink rows, StatusBadge, skeleton / empty / ErrorState; the recording line per own lesson; the strip. `myLessons` and its query unchanged |
| `src/lib/lessonWorkspace.ts` | ADDED `recordingRowState(lifecycle)` + `RecordingRowState` (pure). Nothing existing changed |
| `scripts/pgtest/lesson-workspace.test.mjs` | ADDED section "recordingRowState" (11 cases) |
| `src/components/lessonWorkspace/TranscriptPlayer.tsx` | Small presentational edit, see 3 |

## 2. Screens

Regions, and why tabs rather than a `Split`: the editor is long and is the main task, the transcript needs width; side by side would squeeze both at 1024-1280 and a phone stacks them anyway. Tabs keep the editor the first thing met (default region), and `?view=` makes every region linkable.

| Screen / region | What was wrong | What I changed | Loading / empty / failed / ready | Phone | Left |
|---|---|---|---|---|---|
| Lesson report page header | back link to `/teacher/attendance` "Lessons"; bare h1 | PageHeader; back link "All lesson reports" to `/teacher/class-reports`; lifecycle chip (`lifecycle.headline`) and Approved badge in meta; Build / Rebuild first, Download beside | n/a (editor's own) | yes (actions full width) | - |
| Report (`?view=report`, default) | - | The editor unchanged (every input, confirm, toast, approve, download). Kept mounted when another region is open (`forceMount`, hidden), so no edit, upload or quiz change is lost | as before | as before | editor itself not restyled (out of scope: "keep exactly") |
| Recording (`recording`) | the pilot's player/transcript were only in the pilot reader | Own teacher: RecordingPanel (persistent, above recording / noticed / speakers), SpeakerStrip, TranscriptPlayer (highlighted line, click time = seek). Others: ONE line in place of the monitor (`MonitorAbsent`). Then "What was recorded" (LessonRecord, mounted unchanged) | yes / yes (no recording; saved not processed with the lifecycle's words; audio deleted: RecordingPanel's state, transcript kept) / ErrorState + Retry / yes | yes | see Needs the lead 2 |
| Noticed (`noticed`) | - | MonitorFlags, TargetWordsPanel; count of flags on the tab | yes / yes ("Nothing noted"; refused body; no report) / yes / yes | yes | - |
| Who spoke (`speakers`) | voice groups only in the pilot | ChildSpeaking (staff only, "not a measure of ability or effort"); VoiceGroups mounted as the pilot mounts it (6.4); count of groups to name on the tab | yes / yes / yes (useReport failure: ErrorState + Retry) / yes | yes | - |
| Processing (`processing`) | - | ProcessingLifecycle (Paste a transcript -> `/teacher/recorder?tab=transcripts&lesson=..&class=..`, LessonRecord's link), MicHealth | yes / yes / yes / yes | yes | - |
| Lesson reports list | raw amber / emerald / sky / rose badges; error text only "reload"; class name truncated; no recording state | StatusBadge tones (same words), SkeletonRows, EmptyState, ErrorState with Retry, names wrap; per own lesson a "Recording" badge + sentence from `recordingRowState`; MonitorStrip | yes / yes / yes / yes | yes | - |

Region switch: the incoming region fades in at `duration-hec-tab` (opacity only, `CrossFade`), off at motion level "off" and under reduced motion. Nothing else moves except the playhead and the highlighted line. Leaving for Report or Processing pauses the audio (no sound without visible controls).

Duplication, one kept each:
- Monitor transcript: TranscriptPlayer kept; LessonRecord's monitor transcript is superseded. Because LessonRecord cannot be edited, when the monitor transcript is on screen LessonRecord waits behind a "Show" button with a sentence that it repeats it. Without the monitor (pasted transcript, taps, admin, TA) it shows open, as before.
- Monitor talk range: SpeakerStrip's kept; LessonRecord's "From the lesson monitor" range is behind the same button.
- Lifecycle: ProcessingLifecycle kept; the header chip is its headline only.

The opened mark (work item 2): the pilot reader's mark is `useReport(id)` in `src/hooks/useLessonMonitor.ts:47-58` (rpc `lesson_monitor_report_feedback` with only `p_report`, when `first_opened_at` is null). It is one exported hook, so the workspace calls that hook itself (`LessonWorkspace.tsx`, `useReport(monitorSeen ? reportId : null)`) once the lesson's own teacher opens any non-Report region: same rpc, same row, same caller, same condition. It also supplies the body VoiceGroups needs. An admin, a TA or a cover teacher never reads the row, so the hook stays disabled for them.

Who sees what: no policy, query filter or route changed. Monitor panels render only when the workspace's own read returned the report (`monitorAccess === "visible"`). The player plays only for that same teacher, as in the pilot reader: an admin (whom the recorder's listen rule would allow) is NOT given playback here, since Recorder admin says "No playback in this version"; that is the owner's call (Needs the lead 4).

### Pilot reader capability -> where it now lives

| Capability (inventory s.2.1 / 2.2) | Where it lives now | How to reach it |
|---|---|---|
| Report list, "New" badge, minutes noted | still only in the pilot reader | "Open the lesson monitor" (list page strip, workspace footer for a teacher) |
| Fixed uncertainty notes (`view.notes`) | workspace, Noticed (MonitorFlags) | `?view=noticed` |
| Flags with jump-to-time | workspace, Noticed | `?view=noticed` |
| Talk time range + 10 s strip (`teacher_worn`) | workspace, Recording (SpeakerStrip) | `?view=recording` |
| Target words heard / not, times, mic split | workspace, Noticed (TargetWordsPanel) | `?view=noticed` |
| Structures counts | workspace, Noticed (TargetWordsPanel) | `?view=noticed` |
| Unwritten-speech bands | workspace, Recording (TranscriptPlayer) | `?view=recording` |
| Transcript with per-line speaker chips, grey / faded | workspace, Recording (TranscriptPlayer) | `?view=recording` |
| Audio playback (click a time) | workspace, Recording (RecordingPanel, chunk after chunk) | `?view=recording`; times in Noticed and Who spoke seek too |
| "Audio deleted" state | workspace (RecordingPanel "Recording deleted"; times become plain text) | any player region |
| Unknown report shape warning | workspace (TranscriptPlayer) | `?view=recording` |
| Voice groups (teach voiceprints) | workspace, Who spoke (VoiceGroups unchanged, same props, same save path) | `?view=speakers` |
| Opening marks `first_opened_at` | workspace too (same hook) | opening any non-Report region as the lesson's teacher |
| Pilot feedback (minutes, used?) | still only in the pilot reader | workspace footer link names it |
| Delete the report now | still only in the pilot reader | workspace footer link names it |
| Target words for coming lessons | still only in the pilot reader | list page strip and workspace footer name it |
| Stop the pilot (kill switch) | still only in the pilot reader | list page strip and workspace footer name it |
| Reports with no lesson attached | still only in the pilot reader | list page strip, with their count |

So before the pilot reader can be retired, four writes (feedback, delete, coming-lesson target words, stop) and the orphan list need a home; the owner decides.

## 3. Defect fixes

- `src/pages/TeacherLessonReportReview.tsx` (header): back link went to `/teacher/attendance` labelled "Lessons" (inventory finding 3); now "All lesson reports" to `/teacher/class-reports`, which teachers and admins can open.
- `src/pages/TeacherClassReports.tsx`: a failed read was a raw `text-rose-700` sentence asking for a reload; now `ErrorState` with Retry (`lessons.refetch`). Raw palette state badges -> `StatusBadge` tones with the same words. A long class name was truncated; it wraps.
- `src/components/lessonWorkspace/TranscriptPlayer.tsx`: below `lg` the transcript was a 32rem box scrolling inside the page; now the page scrolls it (box only from `lg`). The follow-the-playing-line code falls back to `scrollIntoView({block: "center"})` when the box does not scroll, and a wheel / touchmove anywhere on the page counts as the person's own scroll (4 s pause, as before). Why: the prompt's phone rule ("the transcript scrolls inside the page not inside a tiny box"). Consequence on a phone: while following, the player can scroll out of view; the person's first touch pauses the following.

## 4. Strings added

English only (staff screens). No audio-location or retention claim.
- "All lesson reports"; region tabs "Report", "Recording", "Noticed", "Who spoke", "Processing".
- "Still only in the lesson monitor: pilot feedback on this report, deleting this report, target words for coming lessons, and stopping the monitor for a class." / without a report: "Still only in the lesson monitor: target words for coming lessons, and stopping the monitor for a class." + "Open the lesson monitor".
- "No recording for this lesson" / "Nothing was recorded in class for this lesson, so the lesson monitor has nothing to show. A pasted transcript can still feed the report."
- "<step title>: <state word>" + the step's sentence (the lifecycle's words).
- "What was recorded" descriptions; "Show" / "Hide".
- "What was recorded for this lesson could not be loaded" / "The lesson report itself is not affected."
- "No voice groups to name" / "The computer grouped no voices for this lesson's report."; "The voice groups could not be loaded".
- List: "Lesson monitor: <classes>", "Target words for coming lessons, and stopping the monitor for a class, are set in the lesson monitor.", "N lesson monitor reports have no lesson attached, so no row below opens them. They are read in the lesson monitor."; "Your lessons could not be loaded" / "Nothing was changed."; "A lesson you teach or assist appears here on its day, with its report's state."

## 5. Needs the lead

1. Back link from the pilot reader to the workspace (file not mine): in `TeacherLessonReports.tsx` `ReportDetail`, beside "All reports", when `(q.data as any).session_id` is set: `<Link to={`/teacher/lesson-report/${(q.data as any).session_id}?view=recording`}>Open this lesson's report</Link>`.
2. `LessonRecord.tsx` (not mine): a prop such as `monitorShownAbove?: boolean` that leaves out its monitor transcript and its "From the lesson monitor" talk range, so the workspace can show it open with nothing repeated (then drop the Show/Hide in `WhatWasRecorded`). Also its `EMPTY` line "Nothing recorded for this lesson." is shown to an admin or TA for the transcript part even when a recording exists that they cannot read; suggest "Nothing from these sources for this lesson." The workspace puts its honest line above it.
3. Run `node scripts/pgtest/lesson-workspace.test.mjs` and register it in `run.mjs` (still not registered since LI-WORKSPACE).
4. Owner decision: admin playback on this page (the database's listen rule allows admins; I did not enable it).
5. Optional deep links: `AttendanceDrawer.tsx:316` / `SessionDetailDrawer.tsx:268` could open `?view=recording`.
6. AGENTS.md "One lesson report page" could note the regions and that the workspace marks the report opened like the pilot reader.
7. Preview: the page needs fixtures for `lesson_monitor_reports` (own teacher), `class_recordings`, `lesson_monitor_voice_groups` and the roster rpc to show the visible states; as admin, everything shows the notice.

## 6. Needs backend (not built)

As LI-WORKSPACE s.7 (waveform, word timings, live processing state, progress figures, gapless playback). Plus: a per-report URL in the pilot reader (client only, but its file).

## 7. Files deleted

None.

---

# Round 2 (LI-R2, branch `aurelia/li-r2` from `90c3af78`): corrections to R1-LESSON-INTELLIGENCE

Where I am / next step: every ruling written and committed. Run: `node scripts/pgtest/lesson-workspace.test.mjs` (233 passed, 0 failed) and `node scripts/pgtest/voice-admin.test.mjs` (102 passed, 0 failed). NOT run: tsc, vite, eslint, bun, the pgtest runner, any preview. Next: the lead type-checks and previews with the fixtures under "Needs the lead".

## R2.1 Rulings

| Ruling | State | Where |
|---|---|---|
| 1. "Nothing was recorded" only to a login that may see recordings | done | `lib/lessonWorkspace.ts` `canListenFor`, `classTeacherIdsOf`, `LifecycleInput.canListen`, `Lifecycle.recordingSeen`, step state `hidden`; `useLessonWorkspace.ts` (caller's `teachers` rows, the class's standing teachers, `sessions.teacher_id`); `LessonWorkspace.tsx` `MonitorAbsent`; Processing gets no audio line unless the state is known; `recordingRows.ts`; cases in `lesson-workspace.test.mjs` "round 2: who may see recordings" |
| 2. "Deleted before a transcript was made" only when the report could have been read | done | `reportReadableFor` (lesson teacher = session teacher, else class default; may listen; inside 30 days), `LifecycleInput.reportReadable`; a failed report read makes it "unknown"; list rows too; cases: standing teacher with a cover's report, own teacher after 30 days, admin, admin who teaches, TA, unreadable |
| 3. No "Nothing recorded for this lesson." under the workspace's honest line | done | `LessonRecord.tsx` optional `quietWhenEmpty` (default false; every other caller unchanged); the workspace passes it, and says for a login without the monitor that its transcript and talk time are not among these sources |
| 4. A failed voice-group read is an error with Retry; finding 14 | done | `useLessonMonitor.ts`: `voiceGroupsReadFailed(rows)` (added export) + `structuralSharing: false`; `useVoiceGroups` returns the same query result and data to every caller. Workspace: ErrorState + `groupsQ.refetch()`. Report read: `MonitorAccess` gains `read_failed` (from `reports.ok`), ErrorState "The lesson monitor's report could not be read" with Retry in Recording, Noticed, Who spoke, Processing |
| 5. Speaking time not a ranking | done | `readSpeaking` sorts by id; `childSpeakingRows` by name; `ChildSpeaking.tsx`: m:ss tabular, one scale = lesson length, `h-1` `bg-hec-ink-faint`, no bar when the length is unknown; staff-only note kept |
| 6. Voice groups first; speaking time closed, summary in header | done | `LessonWorkspace.tsx` speakers region; `ChildSpeaking` `collapsible` (Show/Hide + `Disclosure`, `childSpeakingSummary` in the description) |
| 7. No bar-shaped marker | done | `ProcessingLifecycle.tsx`: Hourglass icon + "No progress figure is recorded for this step." |
| 8. Compact sticky player below lg | done | `RecordingPanel.tsx` `CompactPlayer` (back 5 s, play/pause, time; 44 px; `left-4 right-20` clear of the assistant button; `bottom: calc(var(--hec-bottom-bar,0px)+1rem+env(safe-area-inset-bottom))`; `lg:hidden`); shown only while a moment is loaded (playing / loading / paused with a position) AND the full player is out of view (IntersectionObserver); a spacer under the last region while shown |
| 9. Voice admin: no sweep, findings 17, 18, Region 1 note | done | see VOICE.md Round 2 |
| 10. Minors 10-16, 19 | done | 10 `TranscriptPlayer.tsx` (exact ruling sentence); 11 `KIND_WORD.tapped`; 12 `nextWord` + `showChip={false}`; 13 `alignReasonWord`, `fitFigures`, `MicHealth.tsx`; 14 (ruling 4); 15 `several` = `bg-hec-ink-soft`, Others = `bg-hec-ink-faint`, chips carry the kind's swatch; 16 `TeacherClassReports.tsx`; 19 `LessonRecord.tsx` Absent red with its word |
| 11. Craft pass | done, with one part for another owner | VoiceGroups' outer card flattened by the workspace's wrapper (`[&>section]:border-0 ...`); its per-group bordered boxes are inside `src/components/lessonMonitor/VoiceGroups.tsx` (the pilot's file, not mine): left. Tabs wrap at 375 (`listClassName="flex-wrap gap-x-4 overflow-x-visible sm:gap-x-6"`). Deleted / no-audio states are a left-aligned line with a 16 px icon. Header: Approved is `StatusBadge` (edit in `TeacherLessonReportReview.tsx`, the page the workspace lives in), and the lifecycle chip hides when every step is done. List: no sentence under a "done" recording badge. Also: the scrubber keeps its own arrow keys |

## R2.2 Sentences that state a fact (before -> after)

- Record step, empty read, login that may not listen: "No recording was made for this lesson." -> "No recording of this lesson is visible to this login. Recordings open for the lesson's teacher and administrators." (state word "Not visible to you").
- Same, page cannot tell: -> "This page cannot tell whether this lesson was recorded: no recording is visible to this login, and the page could not check whether this login may see one. Recordings open for the lesson's teacher and administrators." The old sentence stays for a login that may listen.
- Transcribe step, audio gone, report not readable: "The audio was deleted before a transcript was made." -> "The audio has been deleted, and no lesson monitor report is visible to this login. A report opens only for the lesson's own teacher, for up to 30 days after the lesson." (old sentence unchanged, shown only when `reportReadable === "yes"`).
- Queued caveat, report not readable: "This account cannot see the processing log, so a lesson that will not be transcribed still reads as waiting." -> "This login cannot see the processing log or this lesson's monitor report, so a lesson already transcribed for another teacher, or one that will not be transcribed, still reads as waiting. A report opens only for the lesson's own teacher, for up to 30 days after the lesson." (old one kept when the report is readable).
- MonitorNotice (no report): "...A report opens only for the lesson's own teacher." -> "...A report opens only for the lesson's own teacher, for up to 30 days after the lesson." ("up to": `report_days` is at most 30, default 30.) New for a failed read: "The lesson monitor's report could not be read, so its <part> cannot be shown."
- Processing, a step not started: "Now: Approved for families. Not approved. Families see nothing..." -> "Next: approve the report for families." (also "Next: build the lesson report draft.", and for upload / Lark / transcribe). The step list below is unchanged.
- Transcript description: "The report is the computer's draft. You cannot edit it; you can delete it." -> "This is the computer's draft; it cannot be edited here."
- Speaker kind: "Tapped by you" -> "Tapped in class"; "The child you tapped on \"Who's speaking\"..." -> "The child a teacher or assistant tapped on \"Who's speaking\"...".
- Mics: "Reason: too_few_windows." -> "Left out because too few moments were heard on both this mic and the room." (every align.py code has words; an unknown code reads "another reason the report names"); "by gcc, residual 4.236 ms, drift 3.1 ppm, offset 2.4113 s, 28 of 30 windows agreed" -> "lined up by gcc, timing within 4.2 ms, clock drift 3 ppm, offset 2.4 s, 28 of 30 moments agreed".
- Who spoke: seconds "21 s" -> "0:21"; new header summary "N children matched by voice, m:ss in all; m:ss not attributed"; new note "The thin line under each name is that child's seconds against the whole lesson (m:ss), the same scale for every child."
- Voice groups: "No voice groups to name / The computer grouped no voices for this lesson's report." now only when the body has no voice groups. New: "The voice groups could not be loaded / The report lists voice groups for this lesson; the list to name them from could not be read." and "No voice groups to name yet / The report lists voice groups for this lesson, but none has reached the list to name them from yet."
- Workspace, no monitor for this login: new titles "No recording is visible to this login" / "This page cannot tell whether this lesson was recorded"; "The recorder's rows for this lesson could not be read / Whether this lesson was recorded is not known. The lesson report itself is not affected."; "What was recorded" description adds "The lesson monitor's transcript and talk time are not among these sources for this login."
- List: page title "Class reports" -> "Lesson reports"; new group "Ready for you to review (n)" ("Drafts written and waiting for you, and drafts that failed and need building again."), then "Your other lessons"; "Draft ready to review" tone warn -> brass; a "done" recording badge no longer repeats "The transcript was saved."

## R2.3 Writes and reads (from `git diff 90c3af78 -- src`, read)

- Writes: none added, none changed. The only `.rpc(`/write in the touched files is the existing `useReport` opened mark and VoiceGroups' save, both untouched.
- Reads changed (rulings 1 and 2):
  - `useLessonWorkspace.ts`: `sessions` select gains `teacher_id`; NEW soft reads `teachers.select("id, is_active").eq("user_id", <caller>)` and `classes.select("default_teacher_id, schedule_template").eq("id", <class>).maybeSingle()`. Query key gains the user id. Used only to decide "none" vs "not visible" vs "cannot tell".
  - `recordingRows.ts`: `teachers` select `id` -> `id, is_active`; `sessions` select `id` -> `id, teacher_id, date`. Same filters.
  - `useLessonMonitor.ts` `useVoiceGroups`: same table, columns and filter; `structuralSharing: false` added; failed reads still return `[]`, now recognisable with `voiceGroupsReadFailed`.
- Everything is read as the caller; no service role.

## R2.4 Needs the lead

Fixtures (made up) to see each new state, with the preview's fake client:
1. TA, nothing visible: role `teacher`; `teachers` where user_id = caller -> `[]`; `class_recordings` -> `[]`. Expect "No recording is visible to this login" in Recording / Noticed, no Paste button, no audio line in Processing.
2. Cannot tell: `teachers` answers `{ error: { message: "x" } }`, `class_recordings` -> `[]`. Expect "This page cannot tell whether this lesson was recorded".
3. Standing teacher, a cover's lesson: `teachers` -> `[{ id: "t1", is_active: true }]`; `sessions.teacher_id = "t2"`; `classes` -> `{ default_teacher_id: "t1", schedule_template: {} }`; `class_recordings` -> one row `status: "deleted"`; `lesson_monitor_reports` -> `[]`. Expect Processing "The audio has been deleted, and no lesson monitor report is visible to this login..." (neutral, "Not visible to you").
4. Own teacher after 30 days: as 3 but `sessions.teacher_id = "t1"`, `sessions.date` 40 days back. Same sentence. Within 30 days: "The audio was deleted before a transcript was made."
5. Report read fails: `lesson_monitor_reports` answers an error. Expect "The lesson monitor's report could not be read" + Retry on Recording, Noticed, Who spoke, Processing.
6. Voice groups read fails: own teacher, body with `voice.groups`, `lesson_monitor_voice_groups` answers an error. Expect ErrorState + Retry, never "grouped no voices".
7. Admin: `useSessionClassReport` with no talk, no children, no transcript: no "Nothing recorded for this lesson." under the notice.
8. Phone: 375 px, own teacher, audio playing, scroll the transcript until the full player leaves the screen: the compact bar appears, above the bottom bar / safe area, left of the assistant button; gone at >= lg and when nothing is loaded.
9. List: `lesson_report_drafts` with a `ready` and a `failed` row: they sit under "Ready for you to review (2)".
10. `preview/visual-ux/AureliaLessonWorkspacePage.tsx` (not mine) calls `lessonLifecycle` without `canListen` / `reportReadable`, so its "gone" state now shows the not-visible wording. Pass `canListen: "yes", reportReadable: "yes"` there for the own-teacher view.

Other:
11. Register `scripts/pgtest/lesson-workspace.test.mjs` in `run.mjs` (still not registered).
12. `TeacherLessonReportReview.tsx` header edit (Approved -> StatusBadge): I treated it as the page the workspace lives in; confirm.
13. VoiceGroups' per-group bordered boxes (`src/components/lessonMonitor/VoiceGroups.tsx`) are its owner's to restyle.
14. Residual truth limits, said plainly: (a) the client assumes `report_days` = 30; if the owner sets it lower, a lesson between that and 30 days could still read "deleted before a transcript was made"; (b) a teacher who deleted their own report in the pilot ("Delete the report now") still gets that sentence inside 30 days (the page cannot see the deletion; the ruling allows the sentence there). (c) A cover teacher archived since is treated as the report's owner ("not visible" wording, the cautious side).
15. `useVoiceGroups` now has `structuralSharing: false`: the pilot reader's list gets a fresh array on every refetch (no visible change expected).

## R2.5 Privacy sentences left exactly as they were

- `src/lib/lessonWorkspace.ts`: "The audio reached the server."; "The import finishes on the computer that started it."; "The audio was deleted before a transcript was made." (words unchanged; now shown only when the report was readable); "Approved. Families can see the class part and their own child's part."; "Not approved. Families see nothing of this lesson's report yet."
- `ProcessingLifecycle.tsx` `AUDIO_WORD`: "Audio: still kept for this lesson." / "Audio: deleted. The transcript remains." / "Audio: no recording for this lesson." (unchanged; the workspace now passes no audio state when it cannot tell, so the last one is not shown to a login that cannot see recordings).
- `useLessonAudio.ts` `AUDIO_WORDS` (all four), shown verbatim; "Recording deleted" now a line, same sentence.
- `lessonMonitorVoices.ts` `VOICE_WORDING.intro` ("...teach the laptop each child's voice..."), rendered by VoiceGroups: unchanged.
- `lessonMonitor.ts` `WORDING.readOnly`: unchanged in its file; the workspace no longer shows it (ruling 10).
- `LessonWorkspace.tsx` "Nothing was recorded in class for this lesson, so the lesson monitor has nothing to show. A pasted transcript can still feed the report.": unchanged, now only for `recordingSeen === "none"`.
- Admin > Voices: `EnrolmentSection.tsx` :91 and :123, `VoiceObservatory.tsx` :98, `voiceAdmin.ts` `nextSteps` (the laptop lines), `PrivacySection.tsx`: unchanged.
- The one new sentence touching time is the report reading window, "for up to 30 days after the lesson", which ruling 2 asked for; it says who can open a report and for how long, not how long audio is kept.
