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
