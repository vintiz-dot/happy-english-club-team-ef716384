# R1-LESSON-INTELLIGENCE: independent review

Packages LI-WORKSPACE (`5cf480a9..aurelia/li-workspace`), LI-INTEGRATION (`6aacc205..aurelia/li-integration`), VOICE (`431c410d..aurelia/voice`). Reviewer built nothing here. Read-only: code, git diffs and the screenshots in `scratchpad/aurelia/review/w/` and `.../c1/`. No database, storage or network was touched; no test or type-check was run.

## 1. Verdicts

- Lesson workspace (`/teacher/lesson-report/:sessionId`, five regions): **67/100 - NEEDS REFINEMENT** (flagship bar 95)
- Lesson reports list (`/teacher/class-reports`): **62/100 - NEEDS REFINEMENT** (bar 90)
- Voice recognition administration (`/admin?tab=voices`): **77/100 - NEEDS REFINEMENT** (bar 90)

No permission leak was found: every read is the caller's own, nothing writes beyond the pilot's own opened mark and VoiceGroups' unchanged save. The failures are TRUTH failures: three paths tell a staff member something false about whether a lesson was recorded or transcribed (findings 1-3), and one tells the teacher a failed read means "the computer grouped no voices" (finding 4).

## 2. Scoring

### Lesson workspace

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Calm tokens and clear type (`li-recording-1280.png`), but the Who-spoke region drops into the old bordered card-inside-card VoiceGroups (`li-who-1280.png` y 1075-2000), the speaker strip reads as a barcode, the deleted state spends ~150 px on a centred icon (`li-recording-deleted-1280.png` y 480-570). |
| Information hierarchy and usability | 15 | 3 | 9 | Report first is right; but on Who spoke the task the tab count promises (4 groups to name) sits below a ranked seconds chart, and Processing opens "Now: Approved for families. Not approved." (`li-processing-1280.png` y 570). |
| Animation and interaction (from code) | 15 | 4 | 12 | One opacity cross-fade at `duration-hec-tab`, off at "off" and `motion-reduce`; scroll-follow smooth only at "full"; no replay on re-render. Motion judged from code, not seen. |
| Functional completeness | 15 | 3 | 9 | Player, seek, follow, flags, targets, mics, voice naming all present; but false "no recording" for TAs, false "deleted before a transcript", a failed voice-group read shown as "none", and a "you can delete it" the page cannot do. |
| Navigation and discoverability | 10 | 4 | 8 | `?view=` deep links, breadcrumb sub-label, "All lesson reports" back link, pilot back link; at 375 px the fifth tab is cut ("Who s", `li-recording-375.png` top) with no overflow cue. |
| Responsive behaviour | 8 | 3 | 4.8 | Stacks cleanly, transcript scrolls with the page; but the player is not sticky, so following a line scrolls the only Pause button off screen (builder's own note, LI-INTEGRATION s.3). |
| Accessibility | 7 | 4 | 5.6 | `aria-current` on the playing line, labelled time buttons, `role=img` + text summary for both strips, words beside every colour; Space/arrow keys hijack the range input's own keys. |
| Performance | 5 | 4 | 4 | Playhead re-renders are bounded (memoised rows, 50 ms threshold); the report body (`select *`) is fetched twice (workspace hook and `useReport`), and the header chip triggers the whole workspace read on the Report view. |
| Design consistency | 5 | 3 | 3 | shadcn `Badge` for Approved beside an Aurelia `StatusBadge` chip in the same header; transcript chip colours (both named and tapped `text-hec-leaf`) do not match the strip swatches (named chart-3, tapped chart-5); "Tapped by you" slate equals "Others" slate in the bar beneath it. |
| **Total** | | | **67.4** | |

### Lesson reports list

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Clean SurfaceLink rows, but eight near-identical white cards, most saying only "No report yet" (`li-list-1280.png`). |
| Information hierarchy and usability | 15 | 2 | 6 | A teacher's question is "which report needs me"; the one "Draft ready to review" row is not lifted, grouped or counted, and wears a warning triangle (`TeacherClassReports.tsx:74`). |
| Animation and interaction | 15 | 3 | 9 | None added; static list is acceptable but nothing confirms row state changes. Judged from code. |
| Functional completeness | 15 | 4 | 12 | Skeleton, ErrorState with Retry, EmptyState, recording line per own lesson; strip names what stays in the pilot. |
| Navigation and discoverability | 10 | 3 | 6 | Page heading "Class reports" (`:98`, `Layout title` `:95`) while breadcrumb, menu and the workspace's back link all say "Lesson reports". |
| Responsive behaviour | 8 | 3 | 4.8 | No 375 px screenshot of the list; code wraps names and stacks the download button (`:116`). Not seen. |
| Accessibility | 7 | 4 | 5.6 | Status words always beside tone, sr-only "Recording:" prefix, named list. |
| Performance | 5 | 4 | 4 | `useRecordingRows` makes up to five sequential reads plus a count per load; acceptable. |
| Design consistency | 5 | 3 | 3 | "Transcribed: done" green badge plus the sentence "The transcript was saved." repeats itself (`li-list-1280.png` y 664-692). |
| **Total** | | | **62.4** | |

### Voice administration

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Reads as an instrument panel: eyebrow, freshness meta, stat rows with definitions, tables with samples (`voices-1280.png`). |
| Information hierarchy and usability | 15 | 3 | 9 | Region 1 says "Not reported" while Region 4 shows the shown model failing in red; the two verdicts are not reconciled on screen. The weekly chart drops empty weeks, so its x-axis is not time. |
| Animation and interaction | 15 | 4 | 12 | `DataReveal` once per chart id, Refresh relabels rather than spins. Judged from code (status file), not seen. |
| Functional completeness | 15 | 4 | 12 | Every region has four states; but the sweep's empty message is false when a model has 30+ answers and no sweep (finding 9). |
| Navigation and discoverability | 10 | 4 | 8 | One tab, one read, regions titled as questions. |
| Responsive behaviour | 8 | 4 | 6.4 | Tables become RowLists at 375 px (`voices-375.png`), long Vietnamese names wrap. |
| Accessibility | 7 | 4 | 5.6 | Table + RowList twin for every chart, legends in words. Contrast of the caption text at 375 px could not be judged (image scaled). |
| Performance | 5 | 4 | 4 | One rpc, `retry:false`, same key and staleTime as before. |
| Design consistency | 5 | 4 | 4 | Consistent Aurelia primitives across all six regions. |
| **Total** | | | **77** | |

## 3. Findings (most severe first)

1. **[Blocker] A teaching assistant is told nothing was recorded when a recording exists.** Evidence: `class_recordings_read` admits only `recorder_can_listen` (admin, standing teacher, session teacher; `20261112100000_class_recorder.sql:1999-2002`, `:277-289`). For a TA the read succeeds with zero rows, so `useLessonWorkspace.ts:160` sets `recordingRead: "none"`, `lessonLifecycle` writes "No recording was made for this lesson." (`lessonWorkspace.ts:134`), `MonitorAbsent` shows "No recording for this lesson / Nothing was recorded in class..." (`LessonWorkspace.tsx:101-104`) and Processing says "Audio: no recording for this lesson." (`ProcessingLifecycle.tsx:38`). This is exactly the "nothing was recorded" the brief forbade for a reader the database refuses. Fix: an empty `class_recordings` read is "none" only when the caller may listen; otherwise "unreadable". Minimal client rule: treat "none" as "unreadable" unless `isAdmin` or the caller is the session's or class's teacher (read `sessions.teacher_id` against the caller's `teachers.id`, as `recordingRows.ts:48-52` already does). For "unreadable", render `MonitorNotice` plus "Recordings of this lesson are visible only to its teacher and the office." and hide "Paste a transcript" (`lessonLifecycle` currently returns `canPaste: true` for "none"). Files: `src/hooks/useLessonWorkspace.ts`, `src/lib/lessonWorkspace.ts`, `src/components/lessonWorkspace/LessonWorkspace.tsx`, case in `scripts/pgtest/lesson-workspace.test.mjs`.

2. **[Major] "The audio was deleted before a transcript was made" is shown when a transcript WAS made.** Evidence: `hasReport` is `!!reportRow` (`useLessonWorkspace.ts:150`), and the report is readable only by its own teacher for 30 days (`20261117090000_lesson_monitor_pilot.sql:321-327`). So for the class's standing teacher when a cover teacher's report exists, for the own teacher after 30 days, and for a teacher who used "Delete the report now" in the pilot, a transcribed lesson whose audio was then deleted reaches the `gone` key and the step reads "The audio was deleted before a transcript was made." (`lessonWorkspace.ts:165`), the row tone is warn, and the list row repeats it (`recordingRows.ts:85-93`). The same blind spot makes such a lesson read "Waiting to be transcribed" while audio remains; the `caveat` (`lessonWorkspace.ts:203-205`) covers only refusals. Fix: when `monitorAccess !== "visible"` and runs are not visible, word `gone` as "The audio has been deleted. Whether a transcript was made is visible only to the teacher who owns the report." and `queued` with a caveat that also names "already transcribed for another teacher"; never assert "before a transcript was made" without a readable report or run. Files: `src/lib/lessonWorkspace.ts` (`lessonLifecycle` gets `reportVisible`), `useLessonWorkspace.ts`, `recordingRows.ts`, test cases.

3. **[Major] An admin still meets "Nothing recorded for this lesson." under the honest line.** Evidence: `li-admin-1280.png` y 790-830 and 1320-1360: "Share of talk time - Nothing recorded for this lesson." and "Transcript - Nothing recorded for this lesson." from `LessonRecord` (mounted open for admins, `LessonWorkspace.tsx:262`, `WhatWasRecorded` `:347-365`), directly below "Only the lesson's own teacher can open...". LI-INTEGRATION flagged it (status s.5.2) but shipped the page with it. Fix: LessonRecord owner adds the suggested `EMPTY` wording ("Nothing from these sources for this lesson.") or a `monitorHidden` prop; until then, when `monitorAccess !== "visible"` and a recording exists, `WhatWasRecorded` shows a one-line note above LessonRecord: "The lesson monitor's transcript and talk time are not among these sources for you." Files: `src/components/lessonReports/LessonRecord.tsx` (its owner), `LessonWorkspace.tsx`.

4. **[Major] A failed voice-group read is shown as "The computer grouped no voices".** Evidence: `useVoiceGroups` returns `[]` on error (`useLessonMonitor.ts:161`), so when `hasVoices(body)` is true but the read failed, `LessonWorkspace.tsx:301-316` falls to the EmptyState "No voice groups to name / The computer grouped no voices for this lesson's report." The body says groups exist. This is the only screen besides the pilot that teaches voiceprints, so the teacher is told there is nothing to do. Fix: if `hasVoices(body)` and `groupsQ.data` is empty, render `ErrorState` "The voice groups could not be loaded" with `onRetry={() => groupsQ.refetch()}`; keep "grouped no voices" only for `!hasVoices(body)`. File: `LessonWorkspace.tsx`.

5. **[Major] Per-child speaking seconds are drawn as a ranked bar chart.** Evidence: `readSpeaking` sorts `childrenS` by seconds descending (`lessonWorkspace.ts:505`); `ChildSpeaking.tsx:72-79` draws a bar per child scaled to the top child, so the top child is a full green bar (`li-who-1280.png` y 735-785: Pip 21 s full, Tam 10 s half). The VOICE package removed the same pattern from the admin page as "reads as a ranking" (VOICE.md s.3); here it is the ENGINE's unchecked match, about children, in front of their teacher. Fix: sort by name (`localeCompare`), drop the bars (or scale to lesson length with no "full" end), keep the seconds as text. Files: `src/lib/lessonWorkspace.ts:505`, `ChildSpeaking.tsx`.

6. **[Major] The task on "Who spoke" is below the fold.** Evidence: the tab count "4" is groups to name (`LessonWorkspace.tsx:203,210`), yet the region opens with the player and the speaking-seconds panel; the first group appears at y ~1100 (`li-who-1280.png`). Naming is the only thing that teaches voiceprints (AGENTS.md, Lark). Fix: in the `speakers` region put VoiceGroups first and ChildSpeaking after it, collapsed under "Speaking time by child (staff only)". File: `LessonWorkspace.tsx:295-324`.

7. **[Major] The "indeterminate" processing marker is a still bar a third full.** Evidence: `ProcessingLifecycle.tsx:76-82` draws a track with a 1/3-width fill and a second segment at 1/2: at a glance a progress bar at about 33-50 %, contradicting the sentence beside it ("No progress figure is recorded"). Fix: replace with a non-bar marker (the existing `Hourglass` icon plus the words), or an empty track with a dashed outline and no fill. File: `ProcessingLifecycle.tsx`.

8. **[Major] Player not reachable on a phone while following.** Evidence: below `lg` the transcript scrolls with the page and the follower calls `scrollIntoView` (`TranscriptPlayer.tsx:120-125`); the only controls are at the top (`li-recording-375.png`). A teacher who taps 4:32 cannot pause without scrolling back. Fix: below `lg`, a sticky compact bar (play/pause, time, back 5 s) at the bottom of the viewport while `audio.status` is playing or paused with a position, `pb-[safe-area]`, 44 px targets. Files: `RecordingPanel.tsx` (a `compact` variant), `LessonWorkspace.tsx`.

9. **[Major] Voice admin: the sweep's empty message contradicts the table.** Evidence: `sweepChart` drops models with `n >= 30` but an empty `sweep` (`voiceAdmin.ts:363`); `ModelsSection.tsx:73,87` then says "No model has 30 answers yet (the most is 48 of 30)" (`voices-375.png`, Models region end), while the table shows 48 answers. Fix: when `most >= fewAnswers`, say "The lesson monitor published no threshold sweep for these models." File: `ModelsSection.tsx`.

10. **[Minor] "You can delete it" on a page that cannot.** Evidence: `TranscriptPlayer.tsx:185` appends `WORDING.readOnly` ("You cannot edit it; you can delete it.", `lessonMonitor.ts:28`); deletion lives only in the pilot (`li-recording-1280.png` y 967). Fix: use "The report is the computer's draft; it cannot be edited here." File: `TranscriptPlayer.tsx`.

11. **[Minor] "Tapped by you" may be someone else's tap.** Evidence: `lesson_speaker_marks` are written by any staff of the lesson (A6 s.1 #7), `KIND_WORD.tapped` says "Tapped by you" (`lessonWorkspace.ts:284`, `:295`). Fix: "Tapped in class" / "The child tapped on Who's speaking at that moment." File: `lessonWorkspace.ts`.

12. **[Minor] Processing reads as a contradiction.** Evidence: "Now: Approved for families. Not approved. Families see nothing..." (`li-processing-1280.png` y 570; `ProcessingLifecycle.tsx:54`), and the same chip appears twice (header and section action). Fix: for a `later` current step say "Next: approve the report for families." and drop the section's duplicate chip. Files: `ProcessingLifecycle.tsx`, `lessonWorkspace.ts` (a `nextWord`).

13. **[Minor] Machine codes and raw floats to teachers.** Evidence: "Reason: too_few_windows.", "offset 2.4113 s" (`li-processing-1280.png` y 1355-1450; `MicHealth.tsx:30-33,88`). Fix: map known reason codes to words, round offsets to 0.1 s and drift to whole ppm. File: `MicHealth.tsx`.

14. **[Minor] A failed report read looks like "not your report".** Evidence: `soft()` turns any error on `lesson_monitor_reports` into an empty read (`useLessonWorkspace.ts:110,196`), so the own teacher sees "No lesson monitor report you can open... A report opens only for the lesson's own teacher." Fix: carry `reports.ok` and show "The lesson monitor's report could not be read" with Retry when it is false. Same notice also misleads the own teacher after 30 days; add "Reports can be opened for 30 days after the lesson." only if the owner confirms the wording. Files: `useLessonWorkspace.ts`, `speakerKinds.tsx:68-79`.

15. **[Minor] Colour reuse across the two strips.** Evidence: `KIND_FILL.several` and `.mic` both chart-4 (`speakerKinds.tsx:33-34`); tapped = chart-5 = "Others" in the talk bar directly below (`SpeakerStrip.tsx:102`). Fix: give "Others" a neutral fill (`bg-hec-ink-faint`) and "several" its own token. Files: `speakerKinds.tsx`, `SpeakerStrip.tsx`.

16. **[Minor] List: wrong page name and no "needs me".** Evidence: heading "Class reports" vs crumb "Lesson reports" (`li-list-1280.png`); "Draft ready to review" is `tone: "warn"` with a triangle (`TeacherClassReports.tsx:74`). Fix: title "Lesson reports"; a top group "Ready for you to review (n)" for `ready` and `failed`, neutral/brass tone for ready. File: `TeacherClassReports.tsx`.

17. **[Minor] Voice admin rates over small denominators.** Evidence: `wrongAmongNamed` gates on answered `n` but divides by `named` (`voiceAdmin.ts:342`), and reliability buckets give a percentage for any `named_s > 0` (`voiceAdmin.ts:250-254`). Fix: gate `wrongAmongNamed` on `named >= fewAnswers` too, and buckets on a minimum named seconds (the engine's 60 s). File: `voiceAdmin.ts`, cases in `voice-admin.test.mjs`.

18. **[Minor] Weekly chart omits empty weeks.** Evidence: `voices-1280.png` y 845-980 shows two bars for "Last 12 weeks". Fix: fill missing weeks with 0 groups so the x-axis is time. File: `VerificationSection.tsx` / `verificationView`.

19. **[Minor, pre-existing, now inside an Aurelia region] Absent is not red.** Evidence: `li-admin-1280.png` y 1230, "Tam Okoro Absent" in a neutral pill (LessonRecord). House rule: Absent stays red with its word. File: `LessonRecord.tsx` (its owner).

## 4. Verified in code (a-j)

**a. Who can read what is unchanged - YES for permissions, NO for the honest line.** All reads use the browser client as the caller (`useLessonWorkspace.ts:24`, `recordingRows.ts:19`, `VoicesTab.tsx:14,23`); no service key anywhere in the diffs; `git diff --name-only` of all three branches touches no `supabase/` file. Monitor panels render only when `monitorAccess === "visible"`, i.e. the caller's own `lesson_monitor_reports` read returned a row (`useLessonWorkspace.ts:196`; every panel returns `MonitorNotice` otherwise). The player is fed a recording id only when visible (`LessonWorkspace.tsx:175`). No path shows monitor content the database would refuse. An admin sees one honest line (`li-admin-1280.png`), BUT followed by LessonRecord's "Nothing recorded for this lesson" (finding 3); a TA is told "No recording for this lesson" (finding 1, false). Hidden from the own teacher: only when the read fails (finding 14) or for a report with `session_id` NULL, which the list strip counts and links to the pilot (`recordingRows.ts:44`, `MonitorStrip.tsx:30-33`).

**b. Privacy - YES, with one ranking issue.** `suggested_score` is read (`useLessonWorkspace.ts:177`) but never rendered (grep of `components/lessonWorkspace` finds no use). No voiceprint, embedding or enrolment audio is read anywhere. `ChildSpeaking` renders only for role admin/teacher (`ChildSpeaking.tsx:34-43`) and only from the T-only body. Grep of `src/` for `lessonWorkspace|ChildSpeaking|useLessonAudio|admin/voice|voiceAdmin` finds only the workspace, the two teacher pages and the admin tab; nothing under family or student pages. "Probably one of" seconds are per mic, the `seatedHint` ids are never rendered (`ChildSpeaking.tsx:90-94`), counted for nobody. The ranked bars are finding 5.

**c. Truth of identity - YES.** `lineSpeaker` (`lessonWorkspace.ts:423-444`) keeps `speakerOf`'s precedence and adds mic/unknown. Traced: teacher (`who:"T"` + `teacher_worn`) -> chip "Teacher", strip chart-1; named (`answer:"child"`) -> name + UserCheck, sr "named by you", chart-3; tapped (`m`) -> name + Hand, chart-5; suggested (no answer, `suggested_student`) -> "Name?" + CircleHelp, dashed border, striped chart-2; mic (Lark hint, no suggestion: blind or none) -> "A child at mic 2", dashed, striped chart-4, seated names never on the chip; several -> "Several voices", chart-4 solid; unknown -> "Not known". A suggestion is never shown as confirmed (`li-recording-1280.png` "Tam Okoro?" vs "Tam Okoro"). "Unsure" and "may not be speech" come only from `u` / `f` (`lessonWorkspace.ts:579`). Caveats: "Tapped by you" (finding 11); "A child at mic N" asserts a child.

**d. No fake capability - PARTLY.** No waveform: SpeakerStrip uses equal-height blocks, says "not silence" and "Line time is not exact speaking time" (`SpeakerStrip.tsx:53`); the screenshot reads as a block band, not audio. No percentage (`percent: null` always, `lessonWorkspace.ts:124`), but the "indeterminate" marker is a partly-filled bar (finding 7). States come from `recordedLessonState` keys; wording false in the cases of findings 1-2. Deleted audio is a calm EmptyState, `kind="none"`, "The recording has been deleted; the transcript remains." (`li-recording-deleted-1280.png`), times become plain text with "Times cannot be played".

**e. Editor unchanged and mounted - YES.** The diff of `TeacherLessonReportReview.tsx` only wraps the editor JSX in `const editor` (inner hunks unchanged) and moves the header into `PageHeader`; Report region is `forceMount` + `data-[state=inactive]:hidden` (`LessonWorkspace.tsx:243-245`), so an unsaved edit survives. Approval code untouched. One `<audio>` element, inside the single always-mounted `RecordingPanel` (`:236-240`); leaving for Report or Processing pauses (`:184-188`); VoiceGroups' play buttons call the same `audio.seek`, so no double play. Unmount removes the element (the browser pauses it). Note: VoiceGroups is inside a non-forceMount region, so a half-made "Someone else..." choice is lost on switching regions (not an edit of the report).

**f. Opened mark - YES, same write.** `LessonWorkspace.tsx:148-152` calls `useReport(monitorSeen ? reportId : null)`, the exported hook the pilot uses (`TeacherLessonReports.tsx:103`), same query key, same rpc `lesson_monitor_report_feedback({p_report})`, same `!first_opened_at` condition (`useLessonMonitor.ts:47-58`). `reportId` is null unless visible, so an admin, TA or cover teacher never fires it. It fires once: after the rpc `first_opened_at` is set, refetches skip it. It fires on arriving at any non-Report `?view=` (the pilot's own back link opens `?view=recording`), which matches "opening the report".

**g. Voice-group naming mount - YES, equivalent.** Pilot: `rows=groups.data` (`useVoiceGroups(id)`), `voices=lineVoices(body)`, `lines=toReportView(body).lines`, `kids=useLessonRoster` (rpc `lesson_speaker_roster`, same mapping), `nameOf` from it, `play` unless audio gone, `hints=groupHints(body)` (`TeacherLessonReports.tsx:105-109,174-175`). Workspace: same hook and key, same three body readers, roster from the same rpc and mapping (`useLessonWorkspace.ts:178-181`), `play` when `canSeek` (`LessonWorkspace.tsx:304-305`). Save path is VoiceGroups' own, unchanged. Difference: the workspace mounts only after the teacher opened a monitor region (body comes from `useReport`), and finding 4 on failure.

**h. Privacy and retention wording - sentences on screen today, for the owner to rule on:**
- `src/lib/lessonWorkspace.ts:150` "The audio reached the server."
- `src/lib/lessonWorkspace.ts:156` "The import finishes on the computer that started it."
- `src/lib/lessonWorkspace.ts:165` "The audio was deleted before a transcript was made." (sometimes false, finding 2)
- `src/lib/lessonWorkspace.ts:184-185` "Approved. Families can see the class part and their own child's part." / "Not approved. Families see nothing of this lesson's report yet."
- `src/components/lessonWorkspace/ProcessingLifecycle.tsx:36-38` "Audio: still kept for this lesson." / "Audio: deleted. The transcript remains." / "Audio: no recording for this lesson."
- `src/hooks/useLessonAudio.ts:57-59` "The recording has been deleted; the transcript remains." / "The recording of this moment is not kept." / "...Its audio may already have been deleted."
- `src/lib/lessonMonitorVoices.ts:35` (VOICE_WORDING.intro, rendered by VoiceGroups on the workspace, `li-who-1280.png` y 1128): "Your answers also teach the laptop each child's voice (only children whose parents agreed to voiceprints)." - the laptop claim A6 finding 4 says may be stale, now shown on the canonical page.
- `src/lib/lessonMonitor.ts:28` (WORDING.readOnly via `TranscriptPlayer.tsx:185`) "...you can delete it." (false here, finding 10)
- `src/components/admin/voice/EnrolmentSection.tsx:91` "Consent is recorded on the lesson monitor's computer (voice_admin.py consent); this page only reads it." and `:123` "Consent is recorded class by class on the lesson monitor's computer (voice_admin.py consent-all)."
- `src/components/admin/voice/VoiceObservatory.tsx:98` "run voice_admin.py publish on the lesson monitor's computer (each processing run also does it)."
- `src/lib/voiceAdmin.ts:190-193` (nextSteps, rendered by `HealthSection.tsx:163`): "The laptop publishes its numbers...", "Teach the laptop each child's voice...", "Run the overnight job...".
- `src/components/admin/voice/PrivacySection.tsx:21-31` "Never shown here: Voiceprints, voice embeddings, audio, transcripts... None of these is part of this page's data." and "Published figures may hold accuracy, enrolment, settings and health only. The database refuses anything else..." (claims about the page and the DB, not location; true per the migrations named).
The old header claim "no voiceprint leaves the school laptop" is gone (no match for "leaves" in the voice files).

**i. Voice admin - MOSTLY.** One read only: `lesson_monitor_voice_overview` (`VoicesTab.tsx:23`), no writes; nothing else queries. Rates go through `gatedRate` with "n of 30" below the minimum; two leaks of the spirit (finding 17). Synthetic figures absent and said so; nothing called "accurate" on screen. Absent data reads "Not reported" (`voices-1280.png` region 1). Children in name order with no bars (`childTableRows`). The sweep empty message is false in one state (finding 9).

**j. Recorder and phone mic untouched - YES.** None of the three diffs lists a recorder, `TeacherPhoneMic`, `DailyRecorder`, `session.ts` or `LessonRecord` file. The workspace's only navigations are "Paste a transcript" to `/teacher/recorder?tab=transcripts...` (the recorder's own page, which keeps capture alive) and "Open the lesson monitor"; neither is on the phone-mic page, and the recorder engine lives above the router.

## 5. What is genuinely good and must not be lost

- The access model: panels gated on the caller's own read, the admin line "The office cannot, by design.", the opened mark reusing the pilot's own hook, the player withheld from admins pending the owner.
- Seven speaker kinds kept distinct from data to chip to strip, with words and icons beside colour, stripes for the computer's kinds, and "probably one of" never under a name.
- "Line time is not exact speaking time", "A gap is a moment with no line, not silence", "Speaking time is not a measure of ability or effort", "No progress figure is recorded": honest copy.
- The calm deleted state; times becoming plain text instead of dead buttons.
- The editor kept mounted under tabs; `?view=` deep links; the pilot back link.
- Voice admin: `Gate` with its sample everywhere, blind-only reliability, "Not reported" instead of zero, children unranked, the removed laptop claim.

## 6. What I could not judge

- Dark mode: no dark screenshot was provided; tokens and `hsl(var(--hec-chart-*))` stripes suggest it holds, not seen.
- Motion: judged from code only (reduced motion was forced in the captures). Under `motion-reduce`, `CrossFade` still sets opacity 0 for two frames before 1 (`LessonWorkspace.tsx:73-76`): a possible one-frame blank, unverified.
- The list at 375 px (no screenshot); the MonitorStrip in the list (the preview's pilot data did not produce it).
- Real audio: chunk-boundary gaps, R2 download latency, and whether `simulate` is unreachable in production beyond the preview import.
- Whether a TA's `useAuth().role` is "teacher"; finding 1 holds either way because the recordings read is empty for them.
