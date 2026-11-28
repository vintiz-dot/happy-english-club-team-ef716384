Where I am / next step: P1 + P2 written, not run (no tsc, vite or tests on this machine). Next: the lead type-checks, runs `node scripts/pgtest/lesson-workspace.test.mjs`, registers it in run.mjs, previews `AureliaLessonWorkspacePage`, and P3 mounts the panels in `/teacher/lesson-report/:sessionId`.

Package LI-WORKSPACE (Project Aurelia), inventory `docs/project-aurelia/inventory/A6-lesson-intelligence.md` packages P1 and P2. Branch `aurelia/li-workspace` from `5cf480a9`. New files only; no existing file edited.

## 1. Files created

| File | What |
|---|---|
| `src/lib/lessonWorkspace.ts` | Pure, imports nothing. `lessonLifecycle` (steps over `recordedLessonState`'s output + draft, approval, Lark), `monitorView` (report body -> lines with speaker kind, bands, flags, talk, targets, coverage, `mics`, `speaking`, strip, line seconds per kind), `childPointingKey`, `lineSpeaker`, `stripSegments`, `activeLineIndex`, `chunkIndexAt`, `lessonTimeOf`, `isStaffRole`, `micLabel`, `KIND_WORD`, `KIND_MEANING`, `SPEAKER_KINDS` |
| `src/hooks/useLessonWorkspace.ts` | Reads only, as the caller; every source soft (like `useSessionClassReport`) except the `sessions` row |
| `src/hooks/useLessonAudio.ts` | Copy of `usePlayer` (TeacherLessonReports.tsx), extended to play chunk after chunk; `deleted` is a state, not an error; preview-only `simulate` timer |
| `src/components/lessonWorkspace/*.tsx` | `RecordingPanel`, `TranscriptPlayer`, `SpeakerStrip`, `ProcessingLifecycle`, `MonitorFlags` (+ `TimeLink`), `TargetWordsPanel`, `MicHealth`, `ChildSpeaking` (+ `ChildSpeakingForRole`), `speakerKinds.tsx` (chips, swatches, `MonitorNotice`), `index.ts` |
| `scripts/pgtest/lesson-workspace.test.mjs` | Node suite, house style (esbuild transform, "N passed, M failed", exit 1 on failure). NOT registered in run.mjs |
| `preview/visual-ux/AureliaLessonWorkspacePage.tsx` | Showcase, default export, made-up data, switches for viewer / audio / lifecycle |

## 2. Screens and panels

| Panel | What it shows | Loading | Empty | Failed | Ready | Phone | Left |
|---|---|---|---|---|---|---|---|
| RecordingPanel | play/pause, back/forward 5 s, range scrubber, time / duration, speed 0.75-2x; Space and arrows inside the player group; "Recording deleted" state; "No audio to play" | "Loading this part of the recording…" (status) | yes (none / deleted) | `role=alert` line with the reason | yes | yes (wraps) | one chunk is downloaded at a time: a short gap at each chunk boundary |
| TranscriptPlayer | lines, the playing line highlighted (brass edge + sunken, `aria-current`), kept in view inside its own scroll box (no focus move; pauses 4 s after the person scrolls; instant scroll unless motion level "full"); time = button that seeks when audio can play, plain text otherwise; speaker chip icon + word; "(unsure)" / "(may not be speech)" in words; "not written" bands; first 400 items then "Show the whole transcript" (auto-expands if the playing line is beyond) | page-level (the hook) | yes | refused body = "This report cannot be shown" | yes | yes | |
| SpeakerStrip | flat band of line runs per kind (equal height, NOT a waveform), playhead, legend with line seconds, sentence summary, and the 10 s mic talk split when `teacher_worn` | page-level | yes | n/a | yes | yes | |
| ProcessingLifecycle | steps record / upload / (Lark) / transcribe / draft / approve, each with state word and detail; "Now: ..." sentence; still indeterminate marker + "No progress figure is recorded"; audio fact; caveat; optional "Paste a transcript" | page-level | "no recording" / "cannot read" steps | failed and refused explained with what happens next | yes | yes | |
| MonitorFlags | report notes and flags, known kinds named, jump-to-time | page-level | yes | n/a | yes | yes | |
| TargetWordsPanel | written / not written with times, teacher mic vs room counts (only when `teacher_worn`), structures, patterns | page-level | yes | n/a | yes | yes | |
| MicHealth | lapel statement, engine, tracks kept, per-mic alignment (method, residual ms, drift ppm, offset, windows) or "Left out: reason", swaps, seat suggestions, coverage, mic flags. No overall verdict | page-level | yes | n/a | yes | yes | |
| ChildSpeaking | staff only (role admin/teacher, else renders nothing); seconds per child labelled as the computer's voice match; unknown seconds; per-mic seconds "not attributed ... counted for none of them" (no names); teacher, overlap, short share; "Speaking time is not a measure of ability or effort." | page-level | yes | n/a | yes | yes | |

Every monitor panel shows `MonitorNotice` instead of data when `monitorAccess !== "visible"`: admin = "Only the lesson's own teacher can open the lesson monitor's ... The office cannot, by design."; others = "No lesson monitor report you can open for this lesson. A report opens only for the lesson's own teacher." Never "nothing recorded".

Loading and failure of the whole query are the page's (P3): `useLessonWorkspace` returns a react-query result (`isLoading`, `isError`, `refetch`); only the `sessions` read throws. Suggested: `SkeletonCard` x3 while loading, `ErrorState onRetry={q.refetch}` on error.

## 3. Props for the integration package (exact)

```ts
const ws = useLessonWorkspace(sessionId);            // UseQueryResult<LessonWorkspaceData>
const d = ws.data;
const nameOf = (id: string) => d.roster.find((k) => k.id === id)?.name ?? "a child";
const audio = useLessonAudio({
  // The recorder's own listen policy decides (admin, standing teacher, session teacher); an admin hears
  // recording time (no report offset), a teacher with the report hears lesson time.
  recordingId: d.report?.recordingId ?? d.recording?.id ?? null,
  offsetS: d.monitor?.offsetS ?? 0,
  durationS: d.monitor?.durationS ?? null,
  deleted: d.audio === "deleted",
});
const seek = (t: number) => audio.seek(t, true);
```

| Component | Props |
|---|---|
| `RecordingPanel` | `audio: LessonAudio; title?: string = "Recording"; headingAs?: HeadingLevel = "h3"; divided?: boolean = true; className?: string`. Must be mounted whenever `useLessonAudio` is used (it renders the `<audio>` element) |
| `TranscriptPlayer` | `view: MonitorView \| null; access: MonitorAccess; position: number \| null; playing: boolean; canSeek: boolean; onSeek: (t: number) => void; title? = "Transcript"; headingAs?; divided?; initialLimit?: number = 400; className?` |
| `SpeakerStrip` | `view; access; position: number \| null; title? = "Who spoke when"; headingAs?; divided?; className?` |
| `ProcessingLifecycle` | `lifecycle: Lifecycle; audio?: "present" \| "deleted" \| "none"; onPaste?: () => void; title? = "Processing"; headingAs?; divided?; className?` |
| `MonitorFlags` | `view; access; canSeek: boolean; onSeek; title? = "What the monitor noticed"; headingAs?; divided?; className?` |
| `TargetWordsPanel` | `view; access; canSeek; onSeek; title? = "Target words"; headingAs?; divided?; className?` |
| `MicHealth` | `view; access; nameOf: (id: string) => string; title? = "Microphones"; headingAs?; divided?; className?` |
| `ChildSpeaking` | `view; access; nameOf; title? = "Speaking time by child"; headingAs?; divided?; className?` (gated by `useAuth().role`). `ChildSpeakingForRole` adds `role` (preview only) |

`playing = audio.status === "playing"`, `canSeek = audio.canSeek`, `position = audio.position`. `onPaste` can open `/teacher/recorder?tab=transcripts&class=<classId>&lesson=<sessionId>` (the link LessonRecord already uses; P3 to confirm).

## 4. Defect fixes

None (new files only).

## 5. Strings added

English only; these are staff screens (no student or family string). No consent, retention or "where audio goes" wording was copied: the recordedLessonState texts that carry the flagged laptop / "few hours" claims are NOT displayed; the lifecycle uses its own neutral words keyed on `state.key`. Wording reused verbatim from `WORDING` (lessonMonitor.ts): `uncertainLine`, `fadedLine`, `unwritten()`, `notWritten`, `notWrittenMeaning`, `others`, `talkRange()`, `readOnly`, `sourceOf`. Not reused: `forYouOnly` (laptop claim), `deleted30`, `noTargets` ("below" does not apply here). New sentences of note:
- "The recording has been deleted; the transcript remains."
- "Only the lesson's own teacher can open the lesson monitor's <part>. The office cannot, by design."
- "Speaking time is not a measure of ability or effort. Seconds under a name are the computer's voice match, not checked by a person."
- "<mic>: <s>, not attributed. The computer could only say it was probably one of the children seated there; it is counted for none of them."
- "Built from the transcript lines' start and end times. A gap is a moment with no line, not silence. Line time is not exact speaking time."
- "No progress figure is recorded for this step."
- "This account cannot see the processing log, so a lesson that will not be transcribed still reads as waiting."

## 6. Needs the lead

1. Register `scripts/pgtest/lesson-workspace.test.mjs` in `scripts/pgtest/run.mjs`.
2. Preview: add to `preview/visual-ux/main.tsx` `const AureliaLessonWorkspacePage = lazy(() => import("./AureliaLessonWorkspacePage"));` and `<Route path="/aurelia/lesson-workspace" element={<AureliaLessonWorkspacePage />} />`; to `fixtures.ts` a screen `"aurelia-lesson-workspace"` (role `teacher`, path `/aurelia/lesson-workspace`). The page imports `useLessonAudio` -> `useLessonMonitor` -> supabase client and `@/lib/files`, both aliased to fakes in the preview config; with `recordingId: null` no query runs.
3. P3 decides whether opening the workspace marks the report opened (`lesson_monitor_report_feedback` with only `p_report`, as `useReport` does). This package writes nothing, so `first_opened_at` is NOT set by it; the pilot's status report reads it.
4. Voice groups: mount the existing `VoiceGroups` (unchanged) beside the transcript with `reportId = d.report.id`, `rows = d.groups as GroupRow[]`, `voices = lineVoices(body)`, `lines = toReportView(body).lines`, `kids = d.roster`, `nameOf`, `play = audio.canSeek ? (t) => audio.seek(t, true) : undefined`, `hints = groupHints(body)`. The workspace hook does not return the raw body; P3 can read it with `useReport(d.report.id)` or I can add `body` to `LessonWorkspaceData` (one line) on request.
5. The breadcrumb fix and the `/teacher/lesson-reports` fold-in are P3 (inventory s.2.4).

## 7. Needs backend (not built)

| Wanted | Minimum data it would need |
|---|---|
| A real audio waveform | per-second (or per-100 ms) levels for the room / teacher tracks saved in the report (`report.py` already computes per-second dB and drops it), e.g. `body.levels: { step_s, room: number[], teacher: number[] }`, allowed by `lesson_monitor_save_report` |
| Word-level highlight ("karaoke") and word confidence | `lines[].w: [{ w, t, e, p? }]` (the providers return words with start/end; Groq gives no probability) |
| A segment-level speaker timeline with scores | the Lark `{a, e, named, score, mics}` segments, kept on the VM today; would need a body part and a decision that showing a score next to blind groups does not undo the blind design (inventory s.4) |
| A live "being transcribed now" state for teachers | a teacher-readable status row per recording (e.g. `lesson_monitor_runs` with `started_at` / `outcome = 'running'` and a teacher policy), and the refusal reason readable by the lesson's teacher |
| A real progress percentage for upload or processing | upload progress lives only in the recording browser; processing has no progress field |
| Monitor panels for an admin | a policy change on `lesson_monitor_reports`: an owner decision, deliberately not asked for |
| Gapless playback across chunks | none (client work): prefetch the next chunk, or a MediaSource pipeline |

## 8. Exports I depend on (at 5cf480a9; re-check after a rebase)

| File | Export | Shape assumed |
|---|---|---|
| `src/lib/recordedLessonState.ts` | `recordedLessonState(i: RecordedLessonInput): RecordedLessonState` | input `{status, abandonReason?, audioDeleted, hasReport, run: {outcome, reason} \| null, recordedS, lessonS}`; output `{key: "recording"\|"uploading"\|"failed"\|"queued"\|"retry"\|"refused"\|"ready"\|"gone", tone, text, canPaste, lessonMin}` (only key, canPaste, lessonMin are used; `text` is deliberately not shown) |
| `src/lib/lessonMonitor.ts` | `WORDING`, `mmss`, `duration` | `WORDING.uncertainLine/fadedLine/unwritten(dur)/notWritten/notWrittenMeaning/others/talkRange(t,o)/readOnly/sourceOf` |
| `src/lib/lessonMonitor.ts` | `toReportView`, `chunkAt` | used by the suite only, to prove the workspace reads the body the same way |
| `src/lib/lessonMonitorVoices.ts` | `lineVoices`, `speakerOf` | suite only: same kinds for teacher / named / tapped / several / suggested |
| `src/hooks/useLessonMonitor.ts` | `useRoomChunks(recordingId)`, `downloadChunk(path)` | `ChunkRow[] {storage_path, t_start_ms, t_end_ms}` of the room track ordered by seq; `Promise<Blob>` through `files.download("class-recorder-audio", path)` |
| `src/hooks/useAuth.tsx` | `useAuth()` | `.role: "admin" \| "teacher" \| "family" \| "student" \| null` (read as `any`, as LessonRecord does) |
| `src/components/aurelia` | `Section`, `EmptyState`, `StatusBadge`, `Page`, `PageHeader`, `Split`, `HeadingLevel`; `aurelia/shared` `FOCUS` | props as in their files at 5cf480a9 |
| `src/components/fx` | `useMotionLevel()` | `"full" \| "calm" \| "off"` |
| tables / rpc read | `sessions`, `class_recordings` (`id, status, scheduled_start, scheduled_end, started_at, abandon_reason, audio_deleted_at, session_id, purpose`), `class_recording_chunks` (`t_end_ms, track, confirmed_at`), `class_recording_tracks` (`track, import_state`), `lesson_monitor_reports` (`*`, `session_id, made_at, recording_id, body`), `lesson_monitor_runs` (`outcome, reason`; queried only for an admin), `lesson_monitor_voice_groups`, `lesson_report_drafts.status`, `lesson_reports.approved_at`, rpc `lesson_speaker_roster(p_session)` (STABLE) | |

Report body fields read: `schema, lesson.{duration_s, offset_s, unwritten_seconds}, notes, lines[].{t,e,text,u,f,who,g,m,src}, unwritten, flags[].{kind,text,t,e}, targets.{source, words[].{word,heard,times,teacher_mic,room}, structures}, patterns, talk_time, coverage, voice.groups[].{key,mic,seated}, mics.{teacher_worn, engine, tracks, alignment.{reference, tracks{mic: fit}, rejected}, speaking.{teacher_s, children_s, named_s, unknown_s, overlap_s, by_mic{mic: {seconds, probably}}, short_s, short_share}, map_suggestions[], swaps.{by_voice, by_device, unnamed_segments}, enrol.groups}`.

## 9. Files deleted

None.
